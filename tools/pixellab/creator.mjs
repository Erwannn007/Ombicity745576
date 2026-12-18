#!/usr/bin/env node
// Pipeline du créateur d'Ombis avec PixelLab (système d'équipement : un calque par objet, aligné au pixel).
//
//   node tools/pixellab/creator.mjs --status        # état + crédits (gratuit)
//   node tools/pixellab/creator.mjs --items         # génère les objets du catalogue qui manquent (≈ 6 générations chacun)
//   node tools/pixellab/creator.mjs --walk          # marche (squelette) sur les 8 directions si elle manque
//   node tools/pixellab/creator.mjs --dress         # met tous les objets sur la marche
//   node tools/pixellab/creator.mjs --build         # export + planches du jeu dans assets/ombis/ (gratuit)
//   ajouter --hd pour le grand format (creator-state-hd.json -> assets/ombis-hd/)
//
// Clé : variable PIXELLAB_API_KEY. Les identifiants PixelLab sont gardés dans tools/pixellab/creator-state.json.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { api, waitJob } from './pl.mjs';
import { decodePNG, encodePNG } from '../png.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const HD = process.argv.includes('--hd'); // grand format (base tirée de l'image du policier)
const STATE_FILE = path.join(HERE, HD ? 'creator-state-hd.json' : 'creator-state.json');
const OUT = path.join(ROOT, HD ? 'assets/ombis-hd' : 'assets/ombis');
const DIRS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'];
const args = process.argv.slice(2), flag = f => args.includes(f);

const state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
const catalog = JSON.parse(fs.readFileSync(path.join(HERE, 'catalog.json'), 'utf8'));
if (state.only) catalog.items = catalog.items.filter(i => state.only.includes(i.key));
const C = `/characters/${state.characterId}`;
const save = () => fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n');

async function equipment() { return api('GET', `${C}/equipment`); }

async function takeAllOff() {
  const eq = await equipment();
  for (const it of eq.items) if (it.worn) await api('POST', `${C}/equipment/items/${it.item_id}/wear`, { worn: false });
}

async function makeItems() {
  const only = args.filter(a => !a.startsWith('--'));
  for (const it of catalog.items) {
    if (state.items[it.key]) continue;
    if (only.length && !only.includes(it.key)) continue;
    await takeAllOff();
    console.log(`▶ ${it.cat} « ${it.name} » (${it.slot})`);
    const r = await api('POST', `${C}/equipment/items`, { slot: it.slot, description: it.desc, name: it.key, use_palette: false });
    await waitJob(r.job_id, it.key);
    state.items[it.key] = r.item_id; save();
    console.log(`  ✓ ${r.generations} générations`);
  }
  await takeAllOff();
}

async function walk() {
  const ch = await api('GET', C);
  const a = ch.animations.find(x => x.animation_group_id === state.walkGroup);
  const have = new Set((a?.directions || []).map(d => d.direction));
  const missing = DIRS.filter(d => !have.has(d));
  if (!missing.length) { console.log('marche : 8 directions déjà faites'); return; }
  const r = await api('POST', '/animate-character', { character_id: state.characterId, template_animation_id: 'walk', animation_group_id: state.walkGroup || undefined, directions: missing });
  state.walkGroup = r.animation_group_id; save();
  for (const [i, j] of r.background_job_ids.entries()) await waitJob(j, `marche ${r.directions[i]}`);
}

async function dress() {
  const ids = Object.values(state.items);
  const est = await api('POST', `${C}/equipment/animations/${state.walkGroup}`, { item_ids: ids, estimate: true });
  console.log('habillage de la marche :', JSON.stringify(est));
  if (flag('--estimate')) return;
  const r = await api('POST', `${C}/equipment/animations/${state.walkGroup}`, { item_ids: ids });
  if (r.job_id) await waitJob(r.job_id, 'habillage');
  else console.log(JSON.stringify(r).slice(0, 400));
}

// ---------- Export et planches ----------
function unzipTo(zipBuf, dir) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const z = path.join(dir, 'export.zip'); fs.writeFileSync(z, zipBuf);
  execFileSync('unzip', ['-q', '-o', z, '-d', dir]); fs.rmSync(z);
}

async function build() {
  const KEY = process.env.PIXELLAB_API_KEY;
  const r = await fetch(`https://api.pixellab.ai/v2${C}/equipment/export`, { headers: { Authorization: `Bearer ${KEY}` } });
  if (!r.ok) throw new Error('export ' + r.status);
  const tmp = path.join(ROOT, 'tools/pixellab/.export' + (HD ? '-hd' : ''));
  unzipTo(Buffer.from(await r.arrayBuffer()), tmp);
  const outfit = JSON.parse(fs.readFileSync(path.join(tmp, 'outfit.json'), 'utf8'));
  const animDir = base => {
    const d = path.join(base, 'animations');
    if (!fs.existsSync(d)) return null;
    const names = fs.readdirSync(d); return names.length ? path.join(d, names.find(n => /walk/i.test(n)) || names[0]) : null;
  };
  // Images d'une couche : [dir][frame] (frame 0 = repos, 1.. = marche)
  const loadLayer = base => {
    const walkD = animDir(base);
    return DIRS.map(d => {
      const frames = [];
      const rp = path.join(base, 'rotations', d + '.png');
      frames.push(fs.existsSync(rp) ? decodePNG(fs.readFileSync(rp)) : null);
      const wd = walkD && path.join(walkD, d);
      if (wd && fs.existsSync(wd)) for (const f of fs.readdirSync(wd).filter(f => f.endsWith('.png')).sort()) frames.push(decodePNG(fs.readFileSync(path.join(wd, f))));
      return frames;
    });
  };
  const byKey = {};
  for (const it of outfit.items) {
    const key = Object.entries(state.items).find(([, id]) => id === it.item_id)?.[0];
    if (key) byKey[key] = loadLayer(path.join(tmp, it.folder));
  }
  const bare = loadLayer(path.join(tmp, 'bare'));
  // Sprints (grand format) : images de la base seule, ajoutées après la marche. Les calques n'en ont pas :
  // cheveux, barbes et chapeaux y sont recopiés depuis le repos et suivent la tête (voir plus bas).
  const sprints = [];
  if (state.sprints) {
    const ch = await api('GET', C);
    const walkLen = Math.min(...bare.map(f => f.length));
    for (const fr of bare) fr.length = walkLen;
    for (const [key, gid] of Object.entries(state.sprints)) {
      const a = ch.animations.find(x => x.animation_group_id === gid);
      if (!a || a.directions.length < 8) { console.warn(`⚠ sprint ${key} incomplet`); continue; }
      const imgs = {};
      for (const d of a.directions) imgs[d.direction] = await Promise.all(d.frames.map(async u => decodePNG(Buffer.from(await (await fetch(u)).arrayBuffer()))));
      // les 2 premières images partent de la pose debout : la boucle de course commence après
      const n = Math.min(...Object.values(imgs).map(f => f.length)), skip = n > 4 ? 2 : 0, count = n - skip;
      DIRS.forEach((d, i) => bare[i].push(...imgs[d].slice(skip, skip + count)));
      sprints.push({ key, start: walkLen + sprints.reduce((t, s) => t + s.count, 0), count });
    }
  }
  // Repos et marche n'ont pas le même canevas (la marche a plus de place) : on recentre tout sur le plus grand
  const MAXS = Math.max(...[bare, ...Object.values(byKey)].flat(2).filter(Boolean).map(im => Math.max(im.w, im.h)));
  for (const L of [bare, ...Object.values(byKey)]) for (const fr of L) fr.forEach((im, k) => { if (im && (im.w !== MAXS || im.h !== MAXS)) fr[k] = padTo(im, MAXS); });
  const nSprint = sprints.reduce((t, s) => t + s.count, 0);
  const nWalk = Math.min(...bare.map(f => f.length - 1)) - nSprint;
  if (nWalk < 1) console.warn('⚠ pas de marche dans l\'export');
  const cols = 1 + nWalk + nSprint;

  // Toutes les images ont la même taille de canevas : on cherche la boîte commune
  const all = [bare, ...Object.values(byKey)];
  const cw = bare[0][0].w, chh = bare[0][0].h;
  let x0 = cw, y0 = chh, x1 = -1, y1 = -1;
  for (const L of all) for (const fr of L) for (const im of fr.slice(0, cols)) {
    if (!im) continue;
    if (im.w !== cw || im.h !== chh) throw new Error(`taille différente ${im.w}x${im.h} ≠ ${cw}x${chh}`);
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (im.data[(y * im.w + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  // boîte symétrique autour du centre du canevas (pour pouvoir retourner une direction en miroir)
  x0 = Math.min(x0, cw - 1 - x1); x1 = cw - 1 - x0;
  const W = x1 - x0 + 1, H = y1 - y0 + 1;
  // Grand format : la référence était de 3/4, donc les vues PixelLab sont décalées d'un demi-cran à droite.
  // Ligne du jeu -> [direction source, miroir] : bas = vraie face (« south-east »), bas-droite = 3/4 (« east »),
  // droite = profil gauche retourné.
  const ROWS = HD ? [[1, 0], [2, 0], [6, 1], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0]] : DIRS.map((_, i) => [i, 0]);
  // Pied : bas des pieds de la base au repos, face sud, centre horizontal du canevas
  const s0 = bare[0][0]; let foot = 0;
  for (let y = 0; y < s0.h; y++) for (let x = 0; x < s0.w; x++) if (s0.data[(y * s0.w + x) * 4 + 3] > 0) foot = y;

  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const writeSheet = (L, file, pick) => {
    const buf = new Uint8ClampedArray(W * cols * H * 8 * 4);
    ROWS.forEach(([src, flip], di) => { const fr = L[src]; for (let c = 0; c < cols; c++) { const im = fr[c]; if (!im) continue;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const s = ((y + y0) * im.w + (flip ? W - 1 - x : x) + x0) * 4; if (!im.data[s + 3]) continue;
        if (pick && !pick(im.data, s, x + x0, y + y0)) continue;
        const d = ((di * H + y) * W * cols + c * W + x) * 4;
        buf[d] = im.data[s]; buf[d + 1] = im.data[s + 1]; buf[d + 2] = im.data[s + 2]; buf[d + 3] = im.data[s + 3];
      } } });
    return buf;
  };
  const save = (buf, file) => fs.writeFileSync(path.join(OUT, file), encodePNG(buf, W * cols, H * 8));
  const baseBuf = writeSheet(bare, 'base.png'); save(baseBuf, 'base.png');
  // Position de la tête (haut du crâne, centre) dans chaque case, d'après la peau du haut de la figurine
  const SW = W * cols;
  const headOf = (row, col) => {
    let top = 1e9;
    const skin = (x, y) => { const i = ((row * H + y) * SW + col * W + x) * 4, r = baseBuf[i], g = baseBuf[i + 1], b = baseBuf[i + 2];
      return baseBuf[i + 3] > 127 && r >= 140 && r - b >= 50 && g - b < 60; };
    let tx = 0;
    for (let y = 0; y < H && top > 1e8; y++) for (let x = 0; x < W; x++) if (skin(x, y)) { top = y; tx = x; break; }
    if (top > 1e8) return [W / 2, 0];
    // seulement la tache de peau reliée au sommet du crâne (pas une main levée à la même hauteur)
    const seen = new Set([top * W + tx]), st = [[tx, top]]; let sx = 0, n = 0;
    while (st.length) { const [x, y] = st.pop(); if (y < top + 18) { sx += x; n++; }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = ny * W + nx;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || ny > top + 40 || seen.has(k) || !skin(nx, ny)) continue; seen.add(k); st.push([nx, ny]); } }
    return [n ? sx / n : tx, top];
  };
  const headOff = sprints.length ? ROWS.map((_, row) => { const [hx, hy] = headOf(row, 0); return Array.from({ length: nSprint }, (_, k) => { const [x, y] = headOf(row, 1 + nWalk + k); return [Math.round(x - hx), y - hy]; }); }) : null;
  const HEAD_CATS = ['hair', 'beard', 'hat', 'extra'];
  const shiftHead = buf => { for (let row = 0; row < 8; row++) for (let k = 0; k < nSprint; k++) {
    const [dx, dy] = headOff[row][k], c = 1 + nWalk + k;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const s = ((row * H + y) * SW + x) * 4; if (!buf[s + 3]) continue;
      const tx = x + dx, ty = y + dy; if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
      const d = ((row * H + ty) * SW + c * W + tx) * 4; buf[d] = buf[s]; buf[d + 1] = buf[s + 1]; buf[d + 2] = buf[s + 2]; buf[d + 3] = buf[s + 3];
    } } };
  const layers = [];
  for (const it of catalog.items) {
    if (!byKey[it.key]) continue;
    // nettoyage : retire les petits îlots (≤ 2 px) laissés par la découpe
    for (const fr of byKey[it.key]) for (const im of fr) if (im) despeckle(im);
    const buf = writeSheet(byKey[it.key]);
    if (headOff && HEAD_CATS.includes(it.cat)) shiftHead(buf);
    save(buf, it.key + '.png');
    layers.push({ key: it.key, cat: it.cat, name: it.name });
  }
  const manifest = { version: Date.now(), density: HD ? 3 : 1, cell: { w: W, h: H }, cols, walk: nWalk,
    sprints: sprints.map(s => ({ key: s.key, start: s.start, count: s.count })), anchor: { x: cw / 2 - x0, y: foot - y0 + 1 }, dirs: DIRS, layers };
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
  console.log(`✓ ${layers.length} calques + base, cellule ${W}×${H}, ${cols} colonnes → ${path.relative(ROOT, OUT)}/`);
}

function padTo(im, S) {
  const ox = (S - im.w) >> 1, oy = (S - im.h) >> 1, data = new Uint8ClampedArray(S * S * 4);
  for (let y = 0; y < im.h; y++) data.set(im.data.subarray(y * im.w * 4, (y + 1) * im.w * 4), ((y + oy) * S + ox) * 4);
  return { w: S, h: S, data };
}

function despeckle(im) {
  const { w, h, data } = im, seen = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || !data[i * 4 + 3]) continue;
    const st = [i], blob = []; seen[i] = 1;
    while (st.length) { const p = st.pop(); blob.push(p); const x = p % w, y = p / w | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const q = ny * w + nx; if (!seen[q] && data[q * 4 + 3]) { seen[q] = 1; st.push(q); } } }
    if (blob.length <= 2) for (const p of blob) data[p * 4 + 3] = 0;
  }
}

if (flag('--status')) {
  console.log(JSON.stringify(await api('GET', '/balance')));
  const eq = await equipment();
  console.log(eq.items.map(i => `${i.name}:${i.status}${i.worn ? '*' : ''}`).join(' '));
  console.log('animations :', eq.animations?.length, 'manquants :', catalog.items.filter(i => !state.items[i.key]).map(i => i.key).join(' '));
}
if (flag('--items')) await makeItems();
if (flag('--walk')) await walk();
if (flag('--dress')) await dress();
if (flag('--build')) await build();

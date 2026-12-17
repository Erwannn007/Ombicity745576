#!/usr/bin/env node
// Génère des Ombis avec PixelLab (8 directions + marche), à partir d'une image de référence rendue par le jeu.
//
//   node tools/pixellab/generate.mjs --balance            # affiche les crédits restants
//   node tools/pixellab/generate.mjs pompier chef         # génère ces Ombis (voir ombis.json)
//   node tools/pixellab/generate.mjs --all                # génère tous les Ombis de ombis.json
//   node tools/pixellab/generate.mjs --ref-only --all     # écrit seulement les images de référence (gratuit)
//
// Clé API : variable PIXELLAB_API_KEY. Résultats : assets/pixellab/<id>/ + manifest.json (lu par le jeu).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePNG, blit } from '../png.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'assets/pixellab');
const API = 'https://api.pixellab.ai/v2';
const DIRS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'];
const SIZE = 48;

const args = process.argv.slice(2);
const flag = f => args.includes(f);
const KEY = process.env.PIXELLAB_API_KEY;

const STYLE = 'original chunky toy figurine character, oversized round head, two black dot eyes, small curved smile, '
  + 'simple molded hair piece, short blocky body, straight arms with C-shaped hands, one-piece block legs, '
  + 'glossy plastic look, clean pixel art, top-down 3/4 RPG view';

async function api(method, p, body) {
  const r = await fetch(API + p, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
  if (!r.ok) throw new Error(`${method} ${p} -> ${r.status} ${text.slice(0, 400)}`);
  return json;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Cherche une clé dans un objet JSON imbriqué
function find(obj, pred, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 6) return undefined;
  for (const [k, v] of Object.entries(obj)) {
    if (pred(k, v)) return v;
    const r = find(v, pred, depth + 1);
    if (r !== undefined) return r;
  }
}

async function waitJob(id, label) {
  for (let i = 0; i < 180; i++) {
    const j = await api('GET', `/background-jobs/${id}`);
    if (j.status === 'completed') return j;
    if (j.status === 'failed') throw new Error(`${label} : échec ${JSON.stringify(j.last_response?.detail || j).slice(0, 300)}`);
    process.stdout.write(`\r  ${label} … ${j.last_response?.queue_position != null ? 'file ' + j.last_response.queue_position : 'en cours'}   `);
    await sleep(6000);
  }
  throw new Error(`${label} : délai dépassé`);
}

async function download(url, file) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`téléchargement ${url} -> ${r.status}`);
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}
function saveB64(b64, file) { fs.writeFileSync(file, Buffer.from(String(b64).replace(/^data:image\/\w+;base64,/, ''), 'base64')); }

async function referencePNG(cfg) {
  const { renderFigureFrame, FRAME_W, FRAME_H } = await import('../../src/figure.js');
  const img = renderFigureFrame(cfg, 0, 'idle', 0);
  const buf = new Uint8ClampedArray(SIZE * SIZE * 4);
  blit(buf, SIZE, img.data, FRAME_W, FRAME_H, Math.floor((SIZE - FRAME_W) / 2), SIZE - FRAME_H - 2, 1);
  return encodePNG(buf, SIZE, SIZE);
}

async function generate(o) {
  const dir = path.join(OUT, o.id);
  fs.mkdirSync(dir, { recursive: true });
  const ref = await referencePNG(o.config);
  fs.writeFileSync(path.join(dir, 'reference.png'), ref);
  if (flag('--ref-only')) { console.log(`✓ ${o.id} : référence écrite`); return null; }

  console.log(`\n▶ ${o.name} (${o.id})`);
  const description = `${o.role}. ${STYLE}`;
  const created = await api('POST', '/create-character-v3', {
    description,
    reference_image: { type: 'base64', base64: ref.toString('base64'), format: 'png' },
    image_size: { width: SIZE, height: SIZE },
    view: 'low top-down',
    n_directions: 8,
    no_background: true,
    outline: 'single color black outline',
    name: `ombi-${o.id}`,
  });
  fs.writeFileSync(path.join(dir, 'create-response.json'), JSON.stringify(created, null, 2));
  const jobId = created.background_job_id || find(created, k => k === 'background_job_id');
  let charId = created.character_id || find(created, k => k === 'character_id');
  if (jobId) {
    const job = await waitJob(jobId, 'personnage 8 directions');
    charId ||= find(job, k => k === 'character_id') || find(job.last_response, k => k === 'id');
  }
  if (!charId) throw new Error('character_id introuvable : voir create-response.json');
  console.log(`\n  personnage ${charId}`);

  // Animation de marche (toutes les directions)
  const anim = await api('POST', '/animate-character', { character_id: charId, template_action: 'walking', mode: 'v3', frame_count: 4, animation_name: 'walk' });
  const jobs = anim.background_job_ids || [];
  for (let i = 0; i < jobs.length; i++) await waitJob(jobs[i], `marche ${anim.directions?.[i] || i + 1}/${jobs.length}`);

  const ch = await api('GET', `/characters/${charId}`);
  fs.writeFileSync(path.join(dir, 'character.json'), JSON.stringify(ch, null, 2));
  const rot = ch.rotation_urls || find(ch, k => k === 'rotation_urls') || {};
  for (const d of DIRS) if (rot[d]) await download(rot[d], path.join(dir, `${d}.png`));

  // Images de marche : listes d'URL par direction (structure tolérante)
  const walkFrames = {};
  const anims = ch.animations || find(ch, k => k === 'animations') || [];
  const list = Array.isArray(anims) ? anims : Object.values(anims);
  for (const a of list) {
    const groups = a.directions || (a.direction ? [a] : []);
    for (const g of groups) {
      const d = g.direction; const frames = g.frames || g.frame_urls || [];
      if (!DIRS.includes(d) || !frames.length) continue;
      walkFrames[d] = frames.length;
      for (let i = 0; i < frames.length; i++) {
        const f = frames[i];
        const file = path.join(dir, `walk_${d}_${i}.png`);
        if (typeof f === 'string' && f.startsWith('http')) await download(f, file);
        else if (f?.url) await download(f.url, file);
        else if (f?.base64) saveB64(f.base64, file);
      }
    }
  }
  console.log(`  ✓ ${Object.keys(rot).length} directions, marche : ${Object.keys(walkFrames).length} directions`);
  return { id: o.id, name: o.name, characterId: charId, walkFrames };
}

async function main() {
  const all = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/pixellab/ombis.json'), 'utf8'));
  if (!flag('--ref-only') && !KEY) { console.error('Définis PIXELLAB_API_KEY (clé sur https://pixellab.ai/account).'); process.exit(1); }
  if (flag('--balance')) { console.log(JSON.stringify(await api('GET', '/balance'), null, 2)); return; }
  const ids = args.filter(a => !a.startsWith('--'));
  const todo = flag('--all') ? all : all.filter(o => ids.includes(o.id));
  if (!todo.length) { console.log('Rien à générer. Ids disponibles :', all.map(o => o.id).join(', ')); return; }
  fs.mkdirSync(OUT, { recursive: true });
  const manFile = path.join(OUT, 'manifest.json');
  const man = fs.existsSync(manFile) ? JSON.parse(fs.readFileSync(manFile, 'utf8')) : { figures: [] };
  for (const o of todo) {
    try {
      const r = await generate(o);
      if (!r) continue;
      man.figures = man.figures.filter(f => f.id !== r.id).concat(r);
      fs.writeFileSync(manFile, JSON.stringify(man, null, 2));
    } catch (e) { console.error(`\n✗ ${o.id} : ${e.message}`); }
  }
  console.log('\nTerminé. Manifest :', path.relative(ROOT, manFile));
}
main();

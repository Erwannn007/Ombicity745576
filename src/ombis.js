// Ombis dessinés par PixelLab : une base (8 directions × repos + marche) et des calques d'équipement
// alignés au pixel (cheveux, barbes, chapeaux, hauts…), empilés et recolorés ici.
// Les planches sont produites par tools/pixellab/creator.mjs dans assets/ombis/.

export const DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NO', 'O', 'SO'];
export let FRAME_W = 40, FRAME_H = 48, ANCHOR_X = 20, ANCHOR_Y = 41, COLS = 7, WALK_N = 6, DENSITY = 1;

export const SKINS = ['#f7d2ad', '#f3c39a', '#e8b48a', '#d99a6c', '#b5714f', '#8a5236', '#5e3a26', '#ffe0b8'];
export const HAIR_COLORS = ['#2a1a12', '#5a3420', '#8a5a32', '#b8803e', '#e0c060', '#f0dc98', '#1c1a24', '#8a8a92', '#e8e8ee', '#b4522a', '#d86aa0', '#4c72d0', '#46a060', '#7b4cc9'];
export const CLOTH_COLORS = ['#c83444', '#e0762c', '#e8c040', '#4a923d', '#2a8a78', '#3d62a0', '#1f2f6e', '#6a4488', '#d0608e', '#f4f1ea', '#9aa3b4', '#3a3f4a', '#6e4a2e', '#b88a52', '#22222e', '#7cc0e0'];
export const SHOE_COLORS = ['#2a2a33', '#4a2e1a', '#7a4a26', '#f4f1ea', '#c83444', '#3d62a0', '#e8c040'];

// Catalogue rempli au chargement : cat -> [{ key, name }]
export const CATALOG = { hair: [], beard: [], hat: [], top: [], extra: [] };
// Styles de sprint (animations de la base, cheveux/chapeaux recopiés sur la tête)
export const SPRINT_NAMES = { naruto: 'Naruto run', rush: 'Rush sprint', pro: 'Sprint pro' };
export const SPRINTS = []; // [{ key, name, start, count }]
export const NONE = { hair: 'Chauve', beard: 'Aucune', hat: 'Aucun', top: 'Veste', extra: 'Aucun' };
let man = null, base = null, baseZone = null;
const layers = {}; // key -> { cat, data: ImageData, main: Uint8Array, lref }

// Par défaut : le policier de l'image de référence (veste bleu marine, casquette, cheveux blonds)
export const DEFAULT_CONFIG = {
  skin: '#fdbe9c', hair: 'court', hairColor: '#e0c060', beard: '', beardColor: '', hat: 'police', hatColor: '',
  top: '', topColor: '', shirt: '#1f2f6e', pants: '#1f2f6e', shoes: '#2a2a33', extra: '', sprint: 'naruto',
};

// Remet d'aplomb une config (anciennes sauvegardes, objets disparus du catalogue)
export function normalize(cfg) {
  const c = { ...DEFAULT_CONFIG, ...cfg };
  const has = (cat, k) => !k || CATALOG[cat].some(o => o.key === k);
  if (c.beard === 'aucune') c.beard = '';
  if (c.hat === 'aucun') c.hat = '';
  if (!man) return c;
  for (const cat of ['hair', 'beard', 'hat', 'top', 'extra']) if (!has(cat, c[cat])) c[cat] = DEFAULT_CONFIG[cat];
  if (!/^#/.test(c.pants)) c.pants = DEFAULT_CONFIG.pants;
  if (SPRINTS.length && !SPRINTS.some(sp => sp.key === c.sprint)) c.sprint = SPRINTS[0].key;
  return c;
}

export function randomConfig(rng = Math.random) {
  const pick = a => a[Math.floor(rng() * a.length)];
  const keys = cat => CATALOG[cat].map(o => o.key);
  const hairC = pick(HAIR_COLORS.slice(0, 10));
  const fem = rng() < 0.5;
  const hairs = keys('hair'), femH = hairs.filter(k => ['longs', 'queue', 'couettes', 'chignon', 'frises', 'bol'].includes(k));
  return {
    skin: pick(SKINS), hair: rng() < 0.06 ? '' : pick(fem && femH.length ? femH : hairs), hairColor: hairC,
    beard: !fem && rng() < 0.4 && CATALOG.beard.length ? pick(keys('beard')) : '', beardColor: '',
    hat: rng() < 0.3 && CATALOG.hat.length ? pick(keys('hat')) : '', hatColor: rng() < 0.6 ? '' : pick(CLOTH_COLORS),
    top: rng() < 0.2 ? '' : pick(keys('top').filter(k => fem || k !== 'robe')), topColor: rng() < 0.5 ? '' : pick(CLOTH_COLORS),
    shirt: pick(CLOTH_COLORS), pants: pick(CLOTH_COLORS), shoes: pick(SHOE_COLORS), sprint: SPRINTS.length ? pick(SPRINTS).key : '', extra: rng() < 0.12 && CATALOG.extra.length ? pick(keys('extra')) : '',
  };
}

// ---------- Couleurs ----------
const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
function hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
// Teinte « target » à la luminosité relative f (1 = ton de base) : ombres légèrement froides, lumières vers le blanc chaud
function shade(t, f, out, o) {
  let r, g, b;
  if (f <= 1) { r = t[0] * f; g = t[1] * f; b = t[2] * (f + (1 - f) * 0.18); }
  else { const k = Math.min(1, (f - 1) * 1.5); r = t[0] + (255 - t[0]) * k; g = t[1] + (250 - t[1]) * k; b = t[2] + (235 - t[2]) * k; }
  out[o] = r; out[o + 1] = g; out[o + 2] = b;
}

// Zones de la base (palette fixe de la référence) : 0 garder, 1 peau, 2 veste / t-shirt, 3 pantalon, 4 chaussures
let ZONE_REF = [null, [247, 210, 173], [233, 231, 226], [141, 146, 156], [42, 42, 51]];
const ZONE_REF_HD = [null, [253, 190, 156], [33, 45, 83], [150, 152, 160], [27, 27, 27]];
// Base grand format (tirée de l'image du policier) : veste bleu marine, pantalon gris, chaussures noires
function zoneOfHD(r, g, b) {
  const l = lum(r, g, b), mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (r >= 140 && r - b >= 50 && g - b < 60 && l > 100) return 1;   // peau (pas l'or des insignes)
  if (b > r + 15 && b >= g && b >= 30) return 2;                    // veste (et chemise bleue)
  if (b - r >= 6 && b - r <= 12 && g - r >= 1 && g - r <= 3 && l >= 60) return 3;
  if (mx - mn <= 6 && l >= 12 && l < 66) return 4;                  // chaussures, étui
  return 0;
}
function zoneOf(r, g, b) {
  if (DENSITY > 1) return zoneOfHD(r, g, b);
  const l = lum(r, g, b);
  if (r - g > 60 && l < 120) return 0;            // bouche
  if (r - b > 25 && l > 110) return 1;            // peau
  if (Math.abs(r - b) < 20 && l >= 172) return 2; // t-shirt
  if (Math.abs(r - b) < 25 && l >= 95 && l < 172) return 3;
  if (l >= 36 && l < 52 && b >= r) return 4;      // chaussures
  return 0;                                       // contours, yeux
}

function imageData(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, c.width, c.height);
}
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

// Couleur principale d'un calque (la teinte dominante, hors contours) : c'est elle qu'on recolore
function analyse(d) {
  const n = d.data.length / 4, main = new Uint8Array(n);
  const bins = new Float32Array(13); // 12 teintes + neutre
  for (let i = 0; i < n; i++) {
    const o = i * 4; if (d.data[o + 3] < 128) continue;
    const [h, s, l] = hsl(d.data[o], d.data[o + 1], d.data[o + 2]);
    if (l < 0.16) continue;
    bins[s < 0.18 ? 12 : Math.floor(h / 30) % 12] += 1;
  }
  let best = 12; for (let k = 0; k < 13; k++) if (bins[k] > bins[best]) best = k;
  let sum = 0, cnt = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4; if (d.data[o + 3] < 128) continue;
    const [h, s, l] = hsl(d.data[o], d.data[o + 1], d.data[o + 2]);
    if (l < 0.16) continue;
    const ok = best === 12 ? s < 0.22 : s >= 0.15 && Math.min(Math.abs(h - (best * 30 + 15)), 360 - Math.abs(h - (best * 30 + 15))) < 40;
    if (ok) { main[i] = 1; sum += lum(d.data[o], d.data[o + 1], d.data[o + 2]); cnt++; }
  }
  // référence = luminosité médiane approchée par la moyenne
  return { main, lref: cnt ? sum / cnt : 128 };
}

export async function loadOmbis(root = 'assets/ombis-hd/') {
  try {
    const r = await fetch(root + 'manifest.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    man = await r.json();
  } catch (e) { console.warn('Ombis PixelLab absents', e); return false; }
  FRAME_W = man.cell.w; FRAME_H = man.cell.h; ANCHOR_X = Math.round(man.anchor.x); ANCHOR_Y = man.anchor.y; COLS = man.cols; WALK_N = man.walk; DENSITY = man.density || 1;
  if (DENSITY > 1) ZONE_REF = ZONE_REF_HD;
  for (const sp of man.sprints || []) SPRINTS.push({ ...sp, name: SPRINT_NAMES[sp.key] || sp.key });
  const v = '?v=' + man.version;
  const imgs = await Promise.all([loadImg(root + 'base.png' + v), ...man.layers.map(l => loadImg(root + l.key + '.png' + v).catch(() => null))]);
  base = imageData(imgs[0]);
  const n = base.width * base.height; baseZone = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (base.data[i * 4 + 3]) baseZone[i] = zoneOf(base.data[i * 4], base.data[i * 4 + 1], base.data[i * 4 + 2]);
  man.layers.forEach((l, i) => {
    if (!imgs[i + 1]) return;
    const d = imageData(imgs[i + 1]);
    layers[l.key] = { cat: l.cat, data: d, ...analyse(d) };
    CATALOG[l.cat]?.push({ key: l.key, name: l.name });
  });
  return true;
}
export const ombisReady = () => !!man;

// Ordre d'empilement (du bas vers le haut)
const ORDER = ['top', 'beard', 'hair', 'extra', 'hat'];

function compose(cfg) {
  const W = base.width, H = base.height, out = new ImageData(W, H), o = out.data, b = base.data;
  const zc = [null, rgb(cfg.skin), rgb(cfg.shirt), rgb(cfg.pants), rgb(cfg.shoes)];
  for (let i = 0, n = W * H; i < n; i++) {
    const p = i * 4; if (!b[p + 3]) continue;
    const z = baseZone[i];
    if (z) {
      const ref = ZONE_REF[z], lr = lum(ref[0], ref[1], ref[2]), l = lum(b[p], b[p + 1], b[p + 2]);
      if (lr < 60) { const t = zc[z], dl = (l - lr) * 0.9; o[p] = t[0] + dl; o[p + 1] = t[1] + dl; o[p + 2] = t[2] + dl; } // ton sombre : écart additif
      else shade(zc[z], l / lr, o, p);
    }
    else { o[p] = b[p]; o[p + 1] = b[p + 1]; o[p + 2] = b[p + 2]; }
    o[p + 3] = b[p + 3];
  }
  const colorOf = { hair: cfg.hairColor, beard: cfg.beardColor || cfg.hairColor, hat: cfg.hatColor, top: cfg.topColor, extra: '' };
  const hat = cfg.hat && layers[cfg.hat];
  // bas du chapeau dans chaque case : les cheveux plus hauts que le bord (sur les côtés) disparaissent aussi
  const hatBottom = hat ? hatBottoms(hat, W, H) : null;
  for (const cat of ORDER) {
    const L = cfg[cat] && layers[cfg[cat]]; if (!L) continue;
    const d = L.data.data, col = colorOf[cat] ? rgb(colorOf[cat]) : null;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, p = i * 4; if (d[p + 3] < 128) continue;
      // sous un chapeau : les cheveux au-dessus du bord du chapeau disparaissent
      if (cat === 'hair' && hat && (hatBelow(hat, x, y, W) || y < hatBottom[Math.floor(y / FRAME_H) * COLS + Math.floor(x / FRAME_W)] - 2 * DENSITY)) continue;
      if (col && L.main[i]) shade(col, lum(d[p], d[p + 1], d[p + 2]) / L.lref, o, p);
      else { o[p] = d[p]; o[p + 1] = d[p + 1]; o[p + 2] = d[p + 2]; }
      o[p + 3] = 255;
    }
  }
  return out;
}
function hatBottoms(hat, W, H) {
  const d = hat.data.data, out = new Int32Array(8 * COLS).fill(-1e9);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] >= 128) {
    const c = Math.floor(y / FRAME_H) * COLS + Math.floor(x / FRAME_W); if (y > out[c]) out[c] = y;
  }
  return out;
}
// Vrai si le chapeau a un pixel plus bas dans la même colonne de la même case (donc ce cheveu est sous le chapeau)
function hatBelow(hat, x, y, W) {
  const d = hat.data.data, y1 = (Math.floor(y / FRAME_H) + 1) * FRAME_H;
  for (let yy = y; yy < y1; yy++) if (d[(yy * W + x) * 4 + 3] >= 128) return true;
  return false;
}

// ---------- Planches ----------
export function configKey(cfg) {
  return ['skin', 'hair', 'hairColor', 'beard', 'beardColor', 'hat', 'hatColor', 'top', 'topColor', 'shirt', 'pants', 'shoes', 'extra'].map(k => cfg[k] || '').join('|');
}
const cache = new Map();
class Sheet {
  constructor(cfg) { this.cfg = normalize(cfg); this.canvas = document.createElement('canvas'); this.ready = false; }
  build() {
    if (this.ready || !man) return;
    this.canvas.width = base.width; this.canvas.height = base.height;
    this.canvas.getContext('2d').putImageData(compose(this.cfg), 0, 0);
    this.ready = true;
  }
  ensure() { this.build(); }
}
export function getSheet(cfg) {
  const k = configKey(cfg);
  let s = cache.get(k);
  if (!s) { s = new Sheet(cfg); cache.set(k, s); }
  return s;
}
// Construit quelques planches par image (évite un gros à-coup au démarrage)
export function pumpSheets(budgetMs = 4) {
  if (!man) return;
  const t0 = performance.now();
  for (const s of cache.values()) { if (s.ready) continue; s.build(); if (performance.now() - t0 > budgetMs) break; }
}
// Colonne : 0 = repos, 1.. = marche
export function frameCol(moving, t, sprint) {
  const sp = sprint && moving && SPRINTS.find(s => s.key === sprint);
  if (sp) return sp.start + (Math.floor(t * 13) % sp.count);
  return moving && WALK_N ? 1 + (Math.floor(t * 9) % WALK_N) : 0;
}

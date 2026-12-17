// Ombis : figurines-jouets originales, construites comme les personnages du style « Brainless » :
// un petit squelette de capsules et de sphères projeté en isométrique 2:1, ombré en 4 tons tramés,
// détouré en sel-out, puis cuit en planche (8 directions x repos + marche).
// Look jouet : grosse tête ronde, yeux points, sourire, cheveux « casque », mains en C, jambes rigides
// qui pivotent à la hanche.

import { renderModel, rotZ, add, hash } from './raster.js';
import { rampOf } from './color.js';

export const FRAME_W = 40;
export const FRAME_H = 48;
export const ANCHOR_X = 20;   // pieds au sol, au centre
export const ANCHOR_Y = 41;
export const DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NO', 'O', 'SO'];
// index de direction écran (0 = S, sens horaire) -> regard dans le plan caméra (k x 45°, k = 2 : face caméra)
const DIR_K = [2, 1, 0, 7, 6, 5, 4, 3];
const facingOf = (d) => { const a = DIR_K[d] * Math.PI / 4; return [Math.cos(a), Math.sin(a)]; };

// ---------- Catalogue ----------
export const SKINS = ['#f6c9a0', '#e8b48a', '#d99a6c', '#b5714f', '#8a5236', '#5e3a26', '#ffd8a8'];
export const HAIR_COLORS = ['#3e2414', '#6b4128', '#a0642f', '#d8b44e', '#f0d77a', '#1c1a24', '#8a8a92', '#e2e2e8', '#b4522a', '#d86aa0', '#4c72d0', '#46a060'];
export const CLOTH_COLORS = ['#c83444', '#e0762c', '#e8c040', '#4a923d', '#2a8a78', '#3d62a0', '#24407e', '#6a4488', '#d0608e', '#ece2c8', '#9aa3b4', '#3a3f4a', '#6e4a2e', '#b88a52', '#22222e', '#7cc0e0'];
export const SHOE_COLORS = ['#22222e', '#4a2e1a', '#ece2c8', '#c83444', '#3d62a0', '#e8c040', '#4a923d'];

export const HAIRS = {
  chauve: 'Chauve', court: 'Court', raie: 'Raie sur le côté', casque: 'Casque classique', frange: 'Frange au bol',
  carre: 'Carré', longs: 'Longs', longsFrange: 'Longs + frange', queue: 'Queue de cheval', chignon: 'Chignon',
  couettes: 'Couettes', tresses: 'Tresses', boucles: 'Afro bouclé', crete: 'Crête', herisse: 'Hérissé', couronne: 'Dégarni',
};
export const BEARDS = {
  aucune: 'Aucune', moustache: 'Moustache', guidon: 'Moustache guidon', bouc: 'Bouc', moustacheBouc: 'Moustache + bouc',
  courte: 'Barbe courte', collier: 'Collier', grande: 'Grande barbe', favoris: 'Favoris',
};
export const HATS = {
  aucun: 'Aucun', casquette: 'Casquette', hautForme: 'Haut-de-forme', chantier: 'Casque de chantier', cowboy: 'Chapeau de cowboy',
  bonnet: 'Bonnet', couronne: 'Couronne', toque: 'Toque de chef', kepi: 'Képi', pompier: 'Casque pompier', pirate: 'Tricorne', melon: 'Chapeau melon',
};
export const FACES = {
  classique: 'Classique', cils: 'Cils', lunettes: 'Lunettes', rousseur: 'Taches de rousseur', joyeux: 'Grand sourire', sourcils: 'Sourcils épais',
};
export const TOPS = {
  uni: 'Uni', cravate: 'Chemise + cravate', boutons: 'Boutons', rayures: 'Marinière', gilet: 'Gilet', salopette: 'Salopette',
  tablier: 'Tablier', bretelles: 'Bretelles', col: 'Col en V', insigne: 'Insigne', robe: 'Robe',
};

export function randomConfig(rng = Math.random) {
  const pick = a => a[Math.floor(rng() * a.length)];
  const keys = o => Object.keys(o);
  const hat = rng() < 0.3 ? pick(keys(HATS).slice(1)) : 'aucun';
  const beard = rng() < 0.35 ? pick(keys(BEARDS).slice(1)) : 'aucune';
  return {
    skin: pick(SKINS), hair: pick(keys(HAIRS)), hairColor: pick(HAIR_COLORS), beard, face: pick(keys(FACES)),
    hat, hatColor: pick(CLOTH_COLORS), top: pick(keys(TOPS)), shirt: pick(CLOTH_COLORS), detail: pick(CLOTH_COLORS),
    pants: pick(CLOTH_COLORS), shoes: pick(SHOE_COLORS),
  };
}

export const DEFAULT_CONFIG = {
  skin: '#f6c9a0', hair: 'casque', hairColor: '#6b4128', beard: 'aucune', face: 'classique',
  hat: 'aucun', hatColor: '#c83444', top: 'uni', shirt: '#3d62a0', detail: '#e8c040', pants: '#3a3f4a', shoes: '#22222e',
};

// ---------- Couleurs fixes ----------
const INK = [[26, 18, 18], [26, 18, 18], [26, 18, 18], [26, 18, 18]];
const MOUTH = [70, 24, 24];
const LIPS = [168, 52, 52];
const WHITE = rampOf('#ece2c8');
const GOLD = rampOf('#e0b23a');
const GLASS = [40, 44, 60];
const TAU = Math.PI * 2;
const WALK_N = 6;

// ---------- Pose ----------
function poseFor(anim, frame) {
  const p = { legL: 0, legR: 0, armL: 0, armR: 0, bob: 0, twist: 0, breathe: 0 };
  if (anim === 'walk') {
    const ph = (frame / WALK_N) * TAU, s = Math.sin(ph);
    p.legL = s * 0.55; p.legR = -s * 0.55;        // jambes rigides : elles pivotent à la hanche
    p.armL = -s * 0.6; p.armR = s * 0.6;
    p.bob = Math.abs(Math.cos(ph)) * 0.7 - 0.2;
    p.twist = s * 0.1;
  } else {
    p.breathe = frame % 2 ? 0.35 : 0;              // respiration : le buste monte d'un rien
  }
  return p;
}

// ---------- Modèle ----------
// x = droite du modèle, f = avant, z = haut ; unités = pixels.
const HIP_Z = 9.4;
const HEAD_R = 5.0;

// Repère local d'un point de sphère/capsule, à partir de la normale écran et du regard fc :
// lx = vers la droite du modèle, ly = vers l'avant, lz = vers le haut.
function local(p) {
  const fx = p.fc[0], ft = p.fc[1] * 2;
  const ly = p.nx * p.fc[0] + p.ny * p.fc[1] + p.nz * p.fc[2];
  const lx = p.nx * -ft + p.ny * fx * 0.5 + p.nz * fx * 0.866;
  const lz = -p.ny * 0.866 + p.nz * 0.5;
  return [lx, ly, lz];
}

export function buildParts(cfg, P) {
  const parts = [];
  const skin = rampOf(cfg.skin), hairR = rampOf(cfg.hairColor), shirt = rampOf(cfg.shirt), detail = rampOf(cfg.detail);
  const pants = rampOf(cfg.pants), shoes = rampOf(cfg.shoes), hatR = rampOf(cfg.hatColor);
  const dress = cfg.top === 'robe';
  const bob = P.bob;
  const U = (p) => { const r = rotZ(p, P.twist); return [r[0], r[1], r[2] + bob + (r[2] > 12 ? P.breathe : 0)]; };

  // --- jambes (rigides, pivot à la hanche) et chaussures ---
  for (const side of [-1, 1]) {
    const a = side < 0 ? P.legL : P.legR, g = side < 0 ? 8 : 9;
    const hip = [side * 1.55, 0, HIP_Z + bob];
    const L = HIP_Z - 1.3;
    const ankle = [side * 1.6, Math.sin(a) * L, HIP_Z + bob - Math.cos(a) * L];
    parts.push({ a: hip, b: ankle, r1: 1.7, r2: 1.6, ramp: dress ? skin : pants, group: g });
    const toe = add(ankle, [0, 1.6 * Math.cos(a), 1.6 * Math.sin(a) - 0.25]);
    parts.push({ a: add(ankle, [0, -0.5, -0.2]), b: toe, r1: 1.35, r2: 1.25, ramp: shoes, group: g });
  }

  // --- bassin (bloc de hanches) ---
  parts.push({ a: [-1.6, 0, HIP_Z + 0.6 + bob], b: [1.6, 0, HIP_Z + 0.6 + bob], r1: 2.05, ramp: dress ? shirt : pants, group: 1 });

  // --- buste : plus large aux épaules ---
  const topTex = (p) => {
    const [lx, ly] = local(p);
    const front = ly > 0.35;
    const t = p.t; // 0 = taille, 1 = épaules
    const D = (k = 0) => detail[Math.max(0, Math.min(3, p.shade + k))];
    switch (cfg.top) {
      case 'cravate':
        if (front && t > 0.78 && Math.abs(lx) < 0.45) return WHITE[Math.min(3, p.shade + 1)];
        if (front && Math.abs(lx) < 0.13 + (t < 0.4 ? 0.06 : 0) && t > 0.12) return D();
        break;
      case 'boutons':
        if (front && Math.abs(lx) < 0.1 && ((t * 10) | 0) % 3 === 1) return D(1);
        break;
      case 'rayures':
        if (p.y % 3 === 0) return WHITE[Math.min(3, p.shade)];
        break;
      case 'gilet':
        if (Math.abs(lx) > 0.16 || ly < 0.2) return D();
        break;
      case 'salopette':
        if (t < 0.55 && ly > -0.2) return D();
        if (front && Math.abs(Math.abs(lx) - 0.42) < 0.12) return D();
        break;
      case 'tablier':
        if (front && Math.abs(lx) < 0.6 && t < 0.82) return D(1);
        break;
      case 'bretelles':
        if (Math.abs(Math.abs(lx) - 0.4) < 0.11 && (front || ly < -0.35)) return D();
        break;
      case 'col':
        if (front && t > 0.6 && Math.abs(lx) < (t - 0.6) * 1.6) return skin[Math.min(3, p.shade)];
        break;
      case 'insigne':
        if (front && t > 0.55 && t < 0.8 && lx < -0.2 && lx > -0.6) return GOLD[Math.min(3, p.shade + 1)];
        break;
    }
    if (t < 0.08 && !dress) return pants[Math.max(1, p.shade)]; // ceinture
    return p.shade;
  };
  parts.push({ a: U([0, 0, HIP_Z + 1.2]), b: U([0, 0, 16.4]), r1: 2.6, r2: 3.15, ramp: shirt, group: 1, tex: topTex });
  for (const side of [-1, 1]) parts.push({ a: U([side * 2.0, 0, 16.3]), r1: 1.65, ramp: shirt, group: 1 }); // épaules carrées

  if (dress) {
    // robe : un cône des hanches aux genoux
    parts.push({ a: U([0, 0, HIP_Z + 2.5]), b: [(P.legL - P.legR) * 0.6, 0.2, 3.8 + bob], r1: 2.8, r2: 4.1, ramp: shirt, group: 1,
      tex: (p) => (p.t > 0.86 ? detail[Math.min(3, p.shade + 1)] : p.shade) });
  }
  if (cfg.top === 'tablier') {
    parts.push({ a: U([0, 1.9, HIP_Z + 1.5]), b: [0, 2.0 + Math.max(P.legL, P.legR) * 1.2, 4.6 + bob], r1: 2.1, r2: 2.4, ramp: detail, group: 1,
      tex: (p) => { const [, ly] = local(p); return ly > 0.25 ? Math.min(3, p.shade + 1) : null; } });
  }

  // --- bras (rigides, un peu écartés) + mains en C ---
  for (const side of [-1, 1]) {
    const a = side < 0 ? P.armL : P.armR, g = side < 0 ? 6 : 7;
    const sh = U([side * 3.3, 0, 16.2]);
    const L = 6.2;
    const hand = U([side * 4.5, Math.sin(a) * L * 0.9 + 0.5, 16.2 - Math.cos(a) * L]);
    parts.push({ a: sh, b: hand, r1: 1.35, r2: 1.2, ramp: shirt, group: g,
      tex: cfg.top === 'rayures' ? (p) => (p.y % 3 === 0 ? WHITE[Math.min(3, p.shade)] : p.shade) : undefined });
    const hc = add(hand, [0, 0.35, -1.0]);
    parts.push({ a: hc, r1: 1.2, ramp: skin, group: g,
      // main en C : une encoche sombre côté intérieur, à l'avant
      tex: (p) => { const [lx, ly] = local(p); return ly > 0.45 && lx * side < -0.1 && p.ny > -0.2 ? Math.max(0, p.shade - 2) : p.shade; } });
  }

  // --- cou + tête ---
  parts.push({ a: U([0, 0, 16.8]), b: U([0, 0, 18.2]), r1: 1.25, ramp: skin, group: 3 });
  const H = U([0, 0.2, 17.6 + HEAD_R * 0.95]);
  const face = cfg.face;
  parts.push({ a: H, r1: HEAD_R, ramp: skin, group: 4, tex: (p) => {
    const [lx, ly, lz] = local(p);
    if (ly > 0.35) {
      const wide = face === 'joyeux';
      const mw = wide ? 0.4 : 0.3;
      const curve = -0.36 + lx * lx * 0.9;
      if (Math.abs(lx) < mw && Math.abs(lz - curve) < 0.09) return MOUTH;
      if (wide && Math.abs(lx) < mw * 0.75 && lz < curve && lz > curve - 0.16) return LIPS;
      if (face === 'rousseur' && Math.abs(Math.abs(lx) - 0.52) < 0.14 && lz > -0.25 && lz < -0.02 && hash(p.x, p.y, 3) < 0.45) return [190, 104, 60];
      if (face === 'sourcils' && Math.abs(Math.abs(lx) - 0.34) < 0.17 && Math.abs(lz - 0.36) < 0.07) return hairR[0];
      if (face === 'lunettes' && ly > 0.55 && Math.abs(lz - 0.1) < 0.2 && Math.abs(Math.abs(lx) - 0.32) < 0.24) {
        const e = Math.max(Math.abs(Math.abs(lx) - 0.32) / 0.24, Math.abs(lz - 0.1) / 0.2);
        if (e > 0.62) return GLASS;
      }
      if (face === 'lunettes' && Math.abs(lx) < 0.1 && Math.abs(lz - 0.16) < 0.06) return GLASS;
    }
    return p.shade;
  } });
  for (const side of [-1, 1]) {
    parts.push({ a: add(H, rotZ([side * 1.7, HEAD_R * 0.9, 0.2], P.twist)), r1: 0.66, ramp: INK, group: 5 });
    if (face === 'cils') parts.push({ a: add(H, rotZ([side * 2.5, HEAD_R * 0.78, 1.0], P.twist)), r1: 0.42, ramp: INK, group: 5 });
  }

  hairParts(parts, cfg, H, hairR, P);
  beardParts(parts, cfg, H, hairR, P);
  hatParts(parts, cfg, H, hatR, P);
  return parts;
}

// Seuil « casque » : il y a des cheveux là où lz > seuil(ly). Valeurs devant / côté / derrière.
const lerp = (a, b, u) => a + (b - a) * u;
const helmet = (front, side, back) => (ly) => (ly > 0 ? lerp(side, front, ly) : lerp(side, back, -ly));
const grain = (p, s) => (hash(p.x, p.y, s) < 0.12 ? Math.max(0, p.shade - 1) : p.shade);

function hairParts(parts, cfg, H, R, P) {
  const k = cfg.hair;
  if (!k || k === 'chauve') return;
  const shell = (thr, dr, extra) => parts.push({ a: H, r1: HEAD_R + dr, ramp: R, group: 10, tex: (p) => {
    const [lx, ly, lz] = local(p);
    if (!(lz > thr(ly, lx))) return null;
    return extra ? extra(p, lx, ly, lz) : grain(p, 21);
  } });
  const at = (v) => add(H, rotZ(v, P.twist));
  switch (k) {
    case 'court': shell(helmet(0.62, 0.1, -0.35), 0.3); break;
    case 'raie': shell((ly, lx) => helmet(0.55 + lx * 0.2, 0.0, -0.4)(ly), 0.35, (p, lx, ly, lz) => (Math.abs(lx + 0.3) < 0.07 && lz > 0.55 ? Math.max(0, p.shade - 2) : p.shade)); break;
    case 'casque': shell(helmet(0.5, -0.3, -0.78), 0.45, (p, lx, ly, lz) => (lz > 0.8 && hash(p.x, p.y, 4) < 0.3 ? Math.min(3, p.shade + 1) : p.shade)); break;
    case 'frange': shell(helmet(0.36, 0.0, -0.32), 0.45); break;
    case 'carre':
      shell(helmet(0.5, -0.7, -0.85), 0.55);
      parts.push({ a: at([0, -0.8, -0.6]), b: at([0, -0.6, -3.2]), r1: HEAD_R + 0.3, r2: HEAD_R + 0.1, ramp: R, group: 10,
        tex: (p) => { const [, ly] = local(p); return ly > 0.2 ? null : p.shade; } });
      break;
    case 'longs': case 'longsFrange':
      shell(helmet(k === 'longs' ? 0.58 : 0.4, -0.5, -0.85), 0.45);
      parts.push({ a: at([0, -1.6, -0.5]), b: at([0, -2.1, -6.8]), r1: 3.9, r2: 3.3, ramp: R, group: 11,
        tex: (p) => { const [, ly] = local(p); return ly > 0.15 ? null : (p.x % 2 === 0 && p.shade > 0 ? p.shade - 1 : p.shade); } });
      break;
    case 'queue':
      shell(helmet(0.58, 0.05, -0.45), 0.35);
      parts.push({ a: at([0, -HEAD_R * 0.8, 1.6]), r1: 1.3, ramp: R, group: 11 });
      parts.push({ a: at([0, -HEAD_R - 0.8, 1.0]), b: at([0, -HEAD_R - 1.9, -4.6]), r1: 1.45, r2: 0.9, ramp: R, group: 11 });
      break;
    case 'chignon':
      shell(helmet(0.58, 0.05, -0.45), 0.35);
      parts.push({ a: at([0, -1.6, HEAD_R + 0.6]), r1: 2.1, ramp: R, group: 11, tex: (p) => grain(p, 5) });
      break;
    case 'couettes':
      shell(helmet(0.58, 0.05, -0.45), 0.35);
      for (const s of [-1, 1]) parts.push({ a: at([s * (HEAD_R + 0.6), -0.6, 0.4]), b: at([s * (HEAD_R + 1.6), -0.8, -2.6]), r1: 1.6, r2: 1.1, ramp: R, group: 11 });
      break;
    case 'tresses':
      shell(helmet(0.58, -0.15, -0.5), 0.35);
      for (const s of [-1, 1]) parts.push({ a: at([s * (HEAD_R - 0.6), 0.6, -1.6]), b: at([s * (HEAD_R - 1.2), 1.6, -8.2]), r1: 1.05, r2: 0.8, ramp: R, group: 11,
        tex: (p) => ((p.y + (s > 0 ? 1 : 0)) % 2 === 0 ? Math.max(0, p.shade - 1) : p.shade) });
      break;
    case 'boucles':
      parts.push({ a: add(H, [0, -0.6, 1.0]), r1: HEAD_R + 2.0, ramp: R, group: 10, tex: (p) => {
        const [, ly, lz] = local(p);
        if (ly > 0.42 && lz < 0.3) return null;
        const r = hash(p.x >> 1, p.y >> 1, 9);
        return r < 0.3 ? Math.max(0, p.shade - 1) : r > 0.85 ? Math.min(3, p.shade + 1) : p.shade;
      } });
      break;
    case 'crete':
      shell((ly, lx) => (Math.abs(lx) < 0.25 ? -0.2 : 9), 0.3);
      for (let i = 0; i < 4; i++) parts.push({ a: at([0, 2.2 - i * 1.7, HEAD_R - 0.4]), b: at([0, 2.8 - i * 2.0, HEAD_R + 2.6 - Math.abs(i - 1.5) * 0.4]), r1: 1.0, r2: 0.45, ramp: R, group: 11 });
      break;
    case 'herisse':
      shell(helmet(0.6, 0.1, -0.35), 0.3);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.4, r = 2.0;
        parts.push({ a: at([Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8 - 0.4, HEAD_R - 0.6]), b: at([Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.4 - 0.6, HEAD_R + 2.0]), r1: 1.05, r2: 0.35, ramp: R, group: 11 });
      }
      break;
    case 'couronne':
      // dégarni : une couronne de cheveux sur les côtés et derrière, le dessus chauve
      shell((ly) => (ly < 0.35 ? helmet(9, -0.4, -0.6)(ly) : 9), 0.4, (p, lx, ly, lz) => (lz > 0.42 ? null : p.shade));
      break;
  }
}

function beardParts(parts, cfg, H, R, P) {
  const k = cfg.beard;
  if (!k || k === 'aucune') return;
  const at = (v) => add(H, rotZ(v, P.twist));
  const r = HEAD_R;
  const mous = () => parts.push({ a: at([-1.3, r * 0.92, -0.55]), b: at([1.3, r * 0.92, -0.55]), r1: 0.7, ramp: R, group: 12 });
  const goat = () => parts.push({ a: at([0, r * 0.78, -r * 0.72]), r1: 0.95, ramp: R, group: 12 });
  const shell = (fn) => parts.push({ a: H, r1: r + 0.45, ramp: R, group: 12, tex: (p) => { const [lx, ly, lz] = local(p); return fn(lx, ly, lz) ? p.shade : null; } });
  switch (k) {
    case 'moustache': mous(); break;
    case 'guidon':
      mous();
      for (const s of [-1, 1]) parts.push({ a: at([s * 1.4, r * 0.9, -0.55]), b: at([s * 2.6, r * 0.75, 0.3]), r1: 0.55, r2: 0.4, ramp: R, group: 12 });
      break;
    case 'bouc': goat(); break;
    case 'moustacheBouc': mous(); goat(); break;
    case 'courte': shell((lx, ly, lz) => ly > -0.25 && lz < -0.12 && !(Math.abs(lx) < 0.25 && lz > -0.42 && ly > 0.6)); mous(); break;
    case 'collier': shell((lx, ly, lz) => ly > -0.2 && lz < -0.45); break;
    case 'grande':
      shell((lx, ly, lz) => ly > -0.25 && lz < -0.1 && !(Math.abs(lx) < 0.22 && lz > -0.4 && ly > 0.6));
      mous();
      parts.push({ a: at([0, r * 0.55, -r * 0.75]), b: at([0, r * 0.6, -r * 1.6]), r1: 2.3, r2: 1.2, ramp: R, group: 12,
        tex: (p) => (p.y % 2 === 0 && hash(p.x, p.y, 6) < 0.5 ? Math.max(0, p.shade - 1) : p.shade) });
      break;
    case 'favoris': shell((lx, ly, lz) => Math.abs(lx) > 0.72 && ly > -0.3 && lz < 0.2 && lz > -0.55); break;
  }
}

function hatParts(parts, cfg, H, R, P) {
  const k = cfg.hat;
  if (!k || k === 'aucun') return;
  const at = (v) => add(H, rotZ(v, P.twist));
  const r = HEAD_R;
  const det = rampOf(cfg.detail), dark = rampOf('#22222e');
  // couvre-chef en coque : au-dessus de la ligne
  const dome = (thr, dr, ramp = R, tex) => parts.push({ a: H, r1: r + dr, ramp, group: 13, tex: (p) => {
    const [lx, ly, lz] = local(p);
    if (!(lz > thr(ly, lx))) return null;
    return tex ? tex(p, lx, ly, lz) : p.shade;
  } });
  // bord : un disque de petites sphères (comme le chapeau de paille du guide)
  const brim = (z, rad, ramp = R, pred = () => true, rr = 1.1, curl = 0) => {
    const n = Math.max(1, Math.round(rad / 1.3));
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const d = Math.hypot(i, j) / n;
      if (d > 1.02 || !pred(i / n, j / n)) continue;
      parts.push({ a: at([i * rad / n, j * rad / n, z + curl * d * d * Math.abs(i / n)]), r1: rr, ramp, group: 14, tex: (p) => (p.ny < -0.3 ? Math.min(3, p.shade + 1) : p.shade) });
    }
  };
  switch (k) {
    case 'casquette':
      dome(() => 0.15, 0.7);
      brim(r * 0.45, 3.4, R, (x, y) => y > 0.15, 0.9);
      parts.push({ a: at([0, 0, r + 0.6]), r1: 0.6, ramp: R, group: 13 });
      break;
    case 'hautForme':
      parts.push({ a: at([0, 0, r * 0.55]), b: at([0, 0, r + 4.6]), r1: 3.3, ramp: R, group: 13,
        tex: (p) => (p.t > 0.05 && p.t < 0.22 ? det[Math.min(3, p.shade)] : p.shade) });
      brim(r * 0.5, 5.2, R, () => true, 0.95);
      break;
    case 'chantier':
      dome(() => 0.05, 0.85, R, (p, lx) => (Math.abs(lx) < 0.12 ? Math.min(3, p.shade + 1) : p.shade));
      brim(r * 0.18, 5.0, R, () => true, 0.75);
      break;
    case 'cowboy':
      parts.push({ a: at([0, 0, r * 0.45]), b: at([0, 0, r + 2.4]), r1: 3.4, r2: 2.8, ramp: R, group: 13,
        tex: (p) => { const [lx] = local(p); return (p.t > 0.85 && Math.abs(lx) < 0.25) ? Math.max(0, p.shade - 1) : p.shade; } });
      brim(r * 0.5, 5.8, R, () => true, 1.0, 2.0);
      break;
    case 'bonnet':
      dome(() => -0.05, 0.8, R, (p, lx, ly, lz) => (lz < 0.12 ? det[Math.min(3, p.shade + 1)] : (p.x % 2 ? p.shade : Math.max(0, p.shade - 1))));
      parts.push({ a: at([0, -0.3, r + 1.7]), r1: 1.5, ramp: WHITE, group: 15 });
      break;
    case 'couronne':
      parts.push({ a: at([0, 0, r * 0.55]), b: at([0, 0, r * 0.95]), r1: 3.3, ramp: GOLD, group: 13 });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + Math.PI / 2;
        parts.push({ a: at([Math.cos(a) * 2.9, Math.sin(a) * 2.9, r * 0.9]), b: at([Math.cos(a) * 3.0, Math.sin(a) * 3.0, r + 2.0]), r1: 0.9, r2: 0.5, ramp: GOLD, group: 13 });
      }
      parts.push({ a: at([0, 3.2, r * 0.78]), r1: 0.75, ramp: rampOf('#c83444'), group: 15 });
      break;
    case 'toque':
      parts.push({ a: at([0, 0, r * 0.55]), b: at([0, 0, r * 1.1]), r1: 3.6, ramp: WHITE, group: 13 });
      parts.push({ a: at([0, 0, r + 2.6]), r1: 4.2, ramp: WHITE, group: 15, tex: (p) => (hash(p.x >> 1, p.y, 4) < 0.25 ? Math.max(0, p.shade - 1) : p.shade) });
      break;
    case 'kepi':
      parts.push({ a: at([0, 0, r * 0.45]), b: at([0, -0.3, r + 1.8]), r1: 3.6, r2: 3.9, ramp: R, group: 13,
        tex: (p) => (p.t < 0.25 ? dark[Math.min(3, p.shade)] : p.t > 0.92 ? Math.min(3, p.shade + 1) : p.shade) });
      brim(r * 0.42, 3.0, dark, (x, y) => y > 0.3, 0.8);
      break;
    case 'pompier':
      dome(() => -0.1, 0.9, R, (p, lx) => (Math.abs(lx) < 0.15 ? Math.min(3, p.shade + 1) : p.shade));
      brim(0, 5.0, R, (x, y) => y < 0.2, 0.9);
      parts.push({ a: at([0, 1.8, r + 0.8]), b: at([0, -2.4, r + 0.9]), r1: 0.8, ramp: GOLD, group: 15 });
      break;
    case 'pirate':
      parts.push({ a: at([0, 0, r * 0.5]), b: at([0, 0, r + 1.7]), r1: 3.4, r2: 3.1, ramp: R, group: 13 });
      for (let i = 0; i < 3; i++) {
        const a0 = (i / 3) * TAU + Math.PI / 2, a1 = ((i + 1) / 3) * TAU + Math.PI / 2;
        parts.push({ a: at([Math.cos(a0) * 5, Math.sin(a0) * 5, r + 1.6]), b: at([Math.cos(a1) * 5, Math.sin(a1) * 5, r + 1.6]), r1: 1.25, ramp: R, group: 14,
          tex: (p) => (p.ny < -0.5 ? GOLD[Math.min(3, p.shade + 1)] : p.shade) });
      }
      parts.push({ a: at([0, 3.4, r + 0.9]), r1: 0.8, ramp: WHITE, group: 15 });
      break;
    case 'melon':
      dome(() => 0.2, 1.0, R, (p, lx, ly, lz) => (lz < 0.36 ? Math.max(0, p.shade - 1) : p.shade));
      brim(r * 0.5, 4.6, R, () => true, 0.8, 0.8);
      break;
  }
}

export function renderFigureFrame(cfg, dirIndex, anim = 'idle', frame = 0) {
  return renderModel(buildParts(cfg, poseFor(anim, frame)), { w: FRAME_W, h: FRAME_H, ox: ANCHOR_X, oy: ANCHOR_Y, facing: facingOf(dirIndex), scale: 1 });
}

// ---------- Planche de sprites (8 directions x [repos 2 + marche 6]) ----------
export const ANIMS = { idle: { start: 0, count: 2 }, walk: { start: 2, count: WALK_N } };
export const COLS = 2 + WALK_N;

// Colonne de la planche pour un état et un temps donnés.
export function frameCol(moving, t) {
  return moving ? 2 + (Math.floor(t * 9) % WALK_N) : Math.floor(t * 1.6) % 2;
}

export function configKey(cfg) {
  return ['skin', 'hair', 'hairColor', 'beard', 'face', 'hat', 'hatColor', 'top', 'shirt', 'detail', 'pants', 'shoes', 'pixellab'].map(k => cfg[k]).join('|');
}

const sheetCache = new Map();

// Rendu progressif : une planche se remplit direction par direction, sans bloquer le jeu.
export class FigureSheet {
  constructor(cfg) {
    this.cfg = { ...cfg };
    this.canvas = document.createElement('canvas');
    this.canvas.width = FRAME_W * COLS;
    this.canvas.height = FRAME_H * 8;
    this.ctx = this.canvas.getContext('2d');
    this.done = new Array(8 * COLS).fill(false);
    this.todo = [];
    for (const d of [0, 1, 7, 2, 6, 3, 5, 4]) for (let c = 0; c < COLS; c++) this.todo.push([d, c]);
  }
  renderCell(d, c) {
    const idx = d * COLS + c;
    if (this.done[idx]) return;
    const anim = c < 2 ? 'idle' : 'walk';
    const f = c < 2 ? c : c - 2;
    const b = renderFigureFrame(this.cfg, d, anim, f);
    this.ctx.putImageData(new ImageData(b.data, b.w, b.h), c * FRAME_W, d * FRAME_H);
    this.done[idx] = true;
  }
  work(budgetMs) {
    const t0 = performance.now();
    while (this.todo.length && performance.now() - t0 < budgetMs) {
      const [d, c] = this.todo.shift();
      this.renderCell(d, c);
    }
    return this.todo.length === 0;
  }
  ensure(d, c) { if (!this.done[d * COLS + c]) this.renderCell(d, c); }
  renderAll() { while (this.todo.length) { const [d, c] = this.todo.shift(); this.renderCell(d, c); } }
}

export function getSheet(cfg) {
  const k = configKey(cfg);
  let s = sheetCache.get(k);
  if (!s) { s = new FigureSheet(cfg); sheetCache.set(k, s); }
  return s;
}

export function pumpSheets(budgetMs = 4) {
  const t0 = performance.now();
  for (const s of sheetCache.values()) {
    if (s.todo.length === 0) continue;
    s.work(budgetMs - (performance.now() - t0));
    if (performance.now() - t0 >= budgetMs) break;
  }
}

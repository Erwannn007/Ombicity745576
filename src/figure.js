// Ombis : figurines-jouets originales rendues en pixel art par un mini moteur 3D (champs de distance signée).
// Chaque pièce (cheveux, barbe, chapeau, haut, bas...) est un volume 3D : les 8 directions restent cohérentes
// et toutes les combinaisons sont possibles.

import { ramp } from './color.js';

export const FRAME_W = 30;
export const FRAME_H = 44;
export const ANCHOR_X = 15;   // pieds au centre
export const ANCHOR_Y = 40;
export const DIRS = ['S', 'SE', 'E', 'NE', 'N', 'NO', 'O', 'SO'];
// 0 = face caméra (sud), sens horaire vu du dessus
const DIR_YAW = [0, 45, 90, 135, 180, 225, 270, 315].map(d => d * Math.PI / 180);
const PITCH = 0.27; // caméra 3/4 vue du haut

// ---------- Catalogue ----------
export const SKINS = ['#ffd9b8', '#f6c79c', '#e8b48a', '#c98c5e', '#a06a42', '#6e4a2e', '#ffe2a8'];
export const HAIR_COLORS = ['#3a2a20', '#6b4128', '#a0642f', '#d9a441', '#f0d27a', '#1c1c24', '#8f8f99', '#e8e8ee', '#c4472d', '#e06aa6', '#4c7de0', '#46b06a'];
export const CLOTH_COLORS = ['#d8352a', '#e8762c', '#f2c43a', '#4caf50', '#2a8f7a', '#2f6fd6', '#1f3d8a', '#7b4cc9', '#e05a9a', '#f4f1ea', '#9aa0a8', '#3a3d46', '#6b4a32', '#b88a52', '#1d1d22', '#8fd3f0'];

export const HAIRS = {
  chauve: 'Chauve',
  court: 'Court',
  raie: 'Raie sur le côté',
  casque: 'Casque classique',
  frange: 'Frange au bol',
  carre: 'Carré',
  longs: 'Longs',
  longsFrange: 'Longs + frange',
  queue: 'Queue de cheval',
  chignon: 'Chignon',
  couettes: 'Couettes',
  tresses: 'Tresses',
  boucles: 'Afro bouclé',
  crete: 'Crête',
  herisse: 'Hérissé',
  couronne: 'Dégarni',
};
export const BEARDS = {
  aucune: 'Aucune',
  moustache: 'Moustache',
  guidon: 'Moustache guidon',
  bouc: 'Bouc',
  moustacheBouc: 'Moustache + bouc',
  courte: 'Barbe courte',
  collier: 'Collier',
  grande: 'Grande barbe',
  favoris: 'Favoris',
};
export const HATS = {
  aucun: 'Aucun',
  casquette: 'Casquette',
  hautForme: 'Haut-de-forme',
  chantier: 'Casque de chantier',
  cowboy: 'Chapeau de cowboy',
  bonnet: 'Bonnet',
  couronne: 'Couronne',
  toque: 'Toque de chef',
  kepi: 'Képi',
  pompier: 'Casque pompier',
  pirate: 'Tricorne',
  melon: 'Chapeau melon',
};
export const FACES = {
  classique: 'Classique',
  cils: 'Cils',
  lunettes: 'Lunettes',
  rousseur: 'Taches de rousseur',
  joyeux: 'Grand sourire',
  sourcils: 'Sourcils épais',
};
export const TOPS = {
  uni: 'Uni',
  cravate: 'Chemise + cravate',
  boutons: 'Boutons',
  rayures: 'Marinière',
  gilet: 'Gilet',
  salopette: 'Salopette',
  tablier: 'Tablier',
  bretelles: 'Bretelles',
  col: 'Col en V',
  insigne: 'Insigne',
  robe: 'Robe',
};

export function randomConfig(rng = Math.random) {
  const pick = a => a[Math.floor(rng() * a.length)];
  const keys = o => Object.keys(o);
  const hat = rng() < 0.3 ? pick(keys(HATS).slice(1)) : 'aucun';
  const beard = rng() < 0.35 ? pick(keys(BEARDS).slice(1)) : 'aucune';
  return {
    skin: pick(SKINS),
    hair: pick(keys(HAIRS)),
    hairColor: pick(HAIR_COLORS),
    beard,
    face: pick(keys(FACES)),
    hat,
    hatColor: pick(CLOTH_COLORS),
    top: pick(keys(TOPS)),
    shirt: pick(CLOTH_COLORS),
    detail: pick(CLOTH_COLORS),
    pants: pick(CLOTH_COLORS),
    shoes: pick(['#1d1d22', '#5a3a22', '#f4f1ea', '#d8352a', '#2f6fd6']),
  };
}

export const DEFAULT_CONFIG = {
  skin: '#ffd9b8', hair: 'casque', hairColor: '#6b4128', beard: 'aucune', face: 'classique',
  hat: 'aucun', hatColor: '#d8352a', top: 'uni', shirt: '#2f6fd6', detail: '#f2c43a', pants: '#3a3d46', shoes: '#1d1d22',
};

// ---------- SDF ----------
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
function sdSphere(x, y, z, r) { return len3(x, y, z) - r; }
function sdEllipsoid(x, y, z, rx, ry, rz) {
  const k0 = len3(x / rx, y / ry, z / rz);
  const k1 = len3(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 === 0 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}
function sdBox(x, y, z, bx, by, bz, r = 0) {
  const qx = Math.abs(x) - bx + r, qy = Math.abs(y) - by + r, qz = Math.abs(z) - bz + r;
  return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}
function sdCyl(x, y, z, r, h) { // cylindre vertical centré
  const dx = Math.sqrt(x * x + z * z) - r, dy = Math.abs(y) - h;
  return Math.min(Math.max(dx, dy), 0) + Math.sqrt(Math.max(dx, 0) ** 2 + Math.max(dy, 0) ** 2);
}
// plan : garde la partie où y > y0 + k*z (renvoie distance signée du côté "dehors")
function cutBelow(y, z, y0, k) { return -(y - (y0 + k * z)) / Math.sqrt(1 + k * k); }

// Construit la liste des pièces pour une pose donnée.
// Chaque pièce : { d(x,y,z) -> distance, m: matériau }
function buildParts(cfg, pose) {
  const P = [];
  const add = (m, d) => P.push({ m, d });
  const bob = pose.bob;
  const legA = pose.leg, armA = pose.arm;
  const HC = [0, 25.2 + bob, 0]; // centre de la tête
  const R = 6.2;

  // Jambes (pivot à la hanche, y = 9.5)
  for (const side of [-1, 1]) {
    const a = side * legA;
    const ca = Math.cos(a), sa = Math.sin(a);
    add('pants', (x, y, z) => {
      let py = y - 9.5 - bob, pz = z;
      const ry = py * ca - pz * sa, rz = py * sa + pz * ca;
      return sdBox(x - side * 2.05, ry + 4.6, rz, 1.95, 4.7, 2.3, 0.5);
    });
    add('shoes', (x, y, z) => {
      let py = y - 9.5 - bob, pz = z;
      const ry = py * ca - pz * sa, rz = py * sa + pz * ca;
      return sdBox(x - side * 2.05, ry + 8.6, rz - 0.6, 2.0, 1.0, 2.9, 0.6);
    });
  }
  // Bassin
  add('pants', (x, y, z) => sdBox(x, y - 10.6 - bob, z, 4.3, 1.5, 2.5, 0.6));
  // Torse légèrement trapézoïdal (plus large aux épaules)
  add('torso', (x, y, z) => {
    const ty = y - 15.6 - bob;
    const w = 4.1 + (ty + 4) * 0.13;
    return sdBox(x * (4.6 / w), ty, z, 4.6, 4.1, 2.6, 0.9);
  });
  if (cfg.top === 'robe') {
    add('torso', (x, y, z) => {
      const ty = y - 8.2 - bob;
      const w = 5.6 - (ty + 3.5) * 0.18;
      return sdBox(x * (5 / w), ty, z, 5.0, 3.6, 3.1, 0.8);
    });
  }
  // Bras (pivot épaule), mains en C
  for (const side of [-1, 1]) {
    const a = -side * armA;
    const ca = Math.cos(a), sa = Math.sin(a);
    const sx = side * 5.9, sy = 18.4 + bob;
    const tilt = side * 0.1;
    add('arm', (x, y, z) => {
      let px = x - sx, py = y - sy, pz = z;
      let ry = py * ca - pz * sa, rz = py * sa + pz * ca;
      const rx = px + ry * tilt;
      return sdBox(rx, ry + 3.6, rz, 1.35, 3.9, 1.45, 0.7);
    });
    add('skin', (x, y, z) => {
      let px = x - sx, py = y - sy, pz = z;
      let ry = py * ca - pz * sa, rz = py * sa + pz * ca;
      const rx = px + ry * tilt;
      const d = sdSphere(rx, ry + 8.4, rz - 0.3, 1.65);
      // creux de la main en C
      return Math.max(d, -sdCyl(rx, ry + 8.4, rz - 0.9, 0.55, 3));
    });
  }
  // Cou
  add('skin', (x, y, z) => sdCyl(x, y - 19.6 - bob, z, 1.6, 0.8));
  // Tête
  add('head', (x, y, z) => sdSphere(x - HC[0], y - HC[1], z - HC[2], R));

  const H = (fn) => (x, y, z) => fn(x - HC[0], y - HC[1], z - HC[2]);
  // ---- Cheveux ----
  const shell = (t, y0, k) => H((x, y, z) => Math.max(sdSphere(x, y, z, R + t), cutBelow(y, z, y0, k)));
  switch (cfg.hair) {
    case 'court': add('hair', shell(0.55, 0.9, 0.42)); break;
    case 'raie':
      add('hair', shell(0.6, 0.8, 0.42));
      add('hair', H((x, y, z) => sdEllipsoid(x - 2.2, y - 4.4, z - 3.3, 3.4, 1.6, 2.6)));
      break;
    case 'casque': // coupe "casque" : frange droite, couvre les oreilles, descend derrière
      add('hair', H((x, y, z) => Math.max(sdSphere(x, y + 0.3, z + 0.3, R + 1.1), cutBelow(y, z, -1.7, 0.58))));
      break;
    case 'frange': add('hair', shell(0.95, -0.9, 0.4)); break;
    case 'carre':
      add('hair', shell(0.9, -1.2, 0.5));
      add('hair', H((x, y, z) => Math.max(sdEllipsoid(x, y + 1.6, z + 0.6, R + 1.2, 4.4, R + 0.9), cutBelow(y, z, -9, 1.2), z - 2.6)));
      break;
    case 'longs':
    case 'longsFrange':
      add('hair', cfg.hair === 'longs' ? shell(0.8, 1.6, 0.62) : shell(0.95, -0.9, 0.42));
      add('hair', H((x, y, z) => sdBox(x, y + 6.0, z + 3.1, 5.6, 4.8, 1.9, 1.2)));
      add('hair', H((x, y, z) => Math.max(sdBox(Math.abs(x) - 5.7, y + 3.4, z + 0.2, 1.0, 4.0, 2.6, 0.8), -(Math.abs(x) - 4.6))));
      break;
    case 'queue':
      add('hair', shell(0.6, 1.0, 0.45));
      add('hair', H((x, y, z) => sdSphere(x, y - 1.2, z + 7.0, 1.9)));
      add('hair', H((x, y, z) => sdEllipsoid(x, y + 3.2, z + 7.6, 1.6, 4.0, 1.6)));
      break;
    case 'chignon':
      add('hair', shell(0.6, 0.9, 0.45));
      add('hair', H((x, y, z) => sdSphere(x, y - 5.8, z + 3.0, 2.9)));
      break;
    case 'couettes':
      add('hair', shell(0.7, 0.4, 0.42));
      add('hair', H((x, y, z) => sdSphere(Math.abs(x) - 7.0, y + 0.8, z + 1.0, 2.3)));
      break;
    case 'tresses':
      add('hair', shell(0.7, 0.4, 0.42));
      add('hair', H((x, y, z) => sdEllipsoid(Math.abs(x) - 6.0, y + 5.2, z + 0.6, 1.4, 4.6, 1.4)));
      break;
    case 'boucles':
      add('hair', H((x, y, z) => Math.max(sdSphere(x, y - 1.6, z + 1.4, R + 2.4), cutBelow(y, z, 0.2, 0.42))));
      break;
    case 'crete':
      add('hair', H((x, y, z) => sdBox(x, y - 5.8, z + 0.6, 0.85, 2.4, 5.4, 0.7)));
      break;
    case 'herisse':
      add('hair', shell(0.55, 0.9, 0.42));
      add('hair', H((x, y, z) => {
        let d = 1e9;
        for (const [sx, sy, sz] of [[-2.8, 5.7, 1.5], [2.8, 5.7, 1.5], [0, 6.6, -0.6], [-3.1, 5.1, -2.9], [3.1, 5.1, -2.9], [0, 5.4, 3.1]])
          d = Math.min(d, sdEllipsoid(x - sx, y - sy, z - sz, 1.3, 2.1, 1.3));
        return d;
      }));
      break;
    case 'couronne':
      add('hair', H((x, y, z) => Math.max(sdSphere(x, y, z, R + 0.6), y - 1.6, -(y + 3.6), z - 1.6)));
      break;
    default: break;
  }
  // ---- Barbes ----
  const moust = H((x, y, z) => sdEllipsoid(x, y + 1.75, z - 5.7, 2.2, 0.7, 0.9));
  switch (cfg.beard) {
    case 'moustache': add('beard', moust); break;
    case 'guidon':
      add('beard', moust);
      add('beard', H((x, y, z) => sdSphere(Math.abs(x) - 2.9, y + 1.2, z - 5.0, 0.9)));
      break;
    case 'bouc': add('beard', H((x, y, z) => sdEllipsoid(x, y + 5.0, z - 4.6, 1.7, 1.6, 1.3))); break;
    case 'moustacheBouc':
      add('beard', moust);
      add('beard', H((x, y, z) => sdEllipsoid(x, y + 5.0, z - 4.6, 1.6, 1.5, 1.3)));
      break;
    case 'courte':
      add('beard', H((x, y, z) => Math.max(sdSphere(x, y, z, R + 0.6), y + 1.3, -(z + 1.0))));
      add('beard', moust);
      break;
    case 'collier': add('beard', H((x, y, z) => Math.max(sdSphere(x, y, z, R + 0.55), y + 3.4, -(z + 1.0)))); break;
    case 'grande':
      add('beard', H((x, y, z) => Math.max(sdSphere(x, y, z, R + 0.7), y + 1.3, -(z + 1.0))));
      add('beard', H((x, y, z) => sdEllipsoid(x, y + 7.2, z - 3.8, 3.8, 3.6, 2.2)));
      add('beard', moust);
      break;
    case 'favoris': add('beard', H((x, y, z) => sdBox(Math.abs(x) - 5.9, y + 0.8, z - 0.6, 0.8, 2.0, 1.4, 0.4))); break;
    default: break;
  }
  // ---- Chapeaux ----
  switch (cfg.hat) {
    case 'casquette':
      add('hat', H((x, y, z) => Math.max(sdSphere(x, y, z, R + 1.0), -(y - 1.6))));
      add('hat2', H((x, y, z) => sdBox(x, y - 2.5, z - 6.2, 3.4, 0.4, 2.2, 0.35)));
      break;
    case 'hautForme':
      add('hat', H((x, y, z) => sdCyl(x, y - 8.3, z, 4.4, 4.0)));
      add('hat2', H((x, y, z) => sdCyl(x, y - 4.9, z, 4.5, 0.9)));
      add('hat', H((x, y, z) => sdCyl(x, y - 4.0, z, 7.4, 0.45)));
      break;
    case 'chantier':
      add('hat', H((x, y, z) => Math.max(sdSphere(x, y - 0.6, z, R + 1.2), -(y - 1.4))));
      add('hat', H((x, y, z) => sdCyl(x, y - 1.6, z - 0.4, R + 2.2, 0.4)));
      add('hat2', H((x, y, z) => sdBox(x, y - 6.0, z, 0.9, 1.4, 5.2, 0.6)));
      break;
    case 'cowboy':
      add('hat', H((x, y, z) => sdCyl(x, y - 7.0, z, 4.6, 2.6)));
      add('hat', H((x, y, z) => sdEllipsoid(x, y - 4.4, z, 9.4, 0.8, 8.2)));
      add('hat2', H((x, y, z) => sdCyl(x, y - 5.3, z, 4.7, 0.6)));
      break;
    case 'bonnet':
      add('hat', H((x, y, z) => Math.max(sdSphere(x, y, z, R + 0.9), -(y - 1.0))));
      add('hat2', H((x, y, z) => sdCyl(x, y - 1.6, z, R + 0.8, 0.9)));
      add('hat2', H((x, y, z) => sdSphere(x, y - 7.6, z, 1.9)));
      break;
    case 'couronne':
      add('hat', H((x, y, z) => Math.max(sdCyl(x, y - 5.2, z, 5.2, 1.6), -sdCyl(x, y - 5.2, z, 4.3, 3))));
      add('hat', H((x, y, z) => {
        let d = 1e9;
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          d = Math.min(d, sdSphere(x - Math.sin(a) * 4.8, y - 7.4, z - Math.cos(a) * 4.8, 0.95));
        }
        return d;
      }));
      add('hat2', H((x, y, z) => sdSphere(x, y - 5.2, z - 5.2, 0.8)));
      break;
    case 'toque':
      add('hat', H((x, y, z) => sdCyl(x, y - 5.6, z, 5.0, 2.4)));
      add('hat', H((x, y, z) => sdEllipsoid(x, y - 10.0, z, 6.4, 3.4, 6.4)));
      break;
    case 'kepi':
      add('hat', H((x, y, z) => sdCyl(x, y - 5.0, z + 0.3, 6.0, 2.2)));
      add('hat2', H((x, y, z) => sdCyl(x, y - 3.4, z + 0.3, 6.1, 0.6)));
      add('hat2', H((x, y, z) => sdBox(x, y - 2.7, z - 6.4, 3.4, 0.4, 1.8, 0.35)));
      break;
    case 'pompier':
      add('hat', H((x, y, z) => Math.max(sdSphere(x, y - 0.4, z, R + 1.3), -(y - 0.6))));
      add('hat', H((x, y, z) => Math.max(sdEllipsoid(x, y - 0.4, z + 2.4, R + 2.0, 1.0, R + 2.6), z - 0.5)));
      add('hat2', H((x, y, z) => sdBox(x, y - 6.4, z, 0.8, 1.2, 5.6, 0.6)));
      add('hat2', H((x, y, z) => sdBox(x, y - 3.6, z - 6.8, 1.7, 1.6, 0.5, 0.4)));
      break;
    case 'pirate':
      add('hat', H((x, y, z) => sdEllipsoid(x, y - 4.6, z, 9.0, 2.2, 7.0)));
      add('hat', H((x, y, z) => sdEllipsoid(x, y - 6.4, z, 5.0, 2.8, 5.0)));
      add('hat2', H((x, y, z) => sdSphere(x, y - 5.2, z - 6.6, 1.1)));
      break;
    case 'melon':
      add('hat', H((x, y, z) => Math.max(sdSphere(x, y - 2.8, z, R - 0.4), -(y - 2.8))));
      add('hat', H((x, y, z) => sdCyl(x, y - 3.0, z, R + 0.8, 0.45)));
      add('hat2', H((x, y, z) => sdCyl(x, y - 3.7, z, R - 0.2, 0.45)));
      break;
    default: break;
  }
  return { parts: P, HC, R };
}

// Matériau final selon le point touché (coordonnées locales du perso)
function materialColor(m, cfg, x, y, z, ctx) {
  switch (m) {
    case 'head':
    case 'skin': return cfg.skin;
    case 'hair': return cfg.hairColor;
    case 'beard': return cfg.hairColor;
    case 'hat': return cfg.hatColor;
    case 'hat2': {
      if (cfg.hat === 'couronne') return '#e03a5a';
      if (cfg.hat === 'pompier' || cfg.hat === 'kepi') return '#f2c43a';
      if (cfg.hat === 'chantier') return cfg.hatColor;
      if (cfg.hat === 'pirate') return '#f4f1ea';
      return cfg.detail;
    }
    case 'shoes': return cfg.shoes;
    case 'pants': {
      const yy = y - ctx.bob;
      if (yy > 9.6 && yy < 10.8 && !['salopette', 'robe'].includes(cfg.top)) return '#2a2420';
      if (cfg.top === 'salopette') return cfg.detail;
      if (cfg.top === 'tablier' && z > 1.6 && Math.abs(x) < 4.2 && yy > 5.5) return '#f4f1ea';
      return cfg.pants;
    }
    case 'arm': return cfg.top === 'salopette' || cfg.top === 'robe' ? cfg.shirt : cfg.shirt;
    case 'torso': {
      const yy = y - ctx.bob, ax = Math.abs(x);
      const front = z > 1.2;
      switch (cfg.top) {
        case 'cravate':
          if (front && yy > 17.4 && ax < 2.6 && ax > 0.8) return '#f4f1ea';
          if (front && ax < 0.95 && yy > 12.4 && yy < 18.8) return cfg.detail;
          break;
        case 'boutons':
          if (front && ax < 0.5 && (Math.floor(yy) % 3 === 0) && yy > 12 && yy < 19) return cfg.detail;
          break;
        case 'rayures':
          if (Math.floor(yy / 1.5) % 2 === 0) return cfg.detail;
          break;
        case 'gilet':
          if (ax > 1.1 || z < 0) return cfg.detail;
          break;
        case 'salopette':
          if (yy < 11.5) return cfg.detail;
          if (front && ax < 3.0 && yy < 17.0) return cfg.detail;
          if (ax > 2.0 && ax < 3.1 && (front || z < -1.2)) return cfg.detail;
          break;
        case 'tablier':
          if (front && ax < 3.8 && yy < 16.5) return '#f4f1ea';
          if (front && ax < 2.4 && yy >= 16.5) return '#f4f1ea';
          break;
        case 'bretelles':
          if (ax > 1.7 && ax < 2.8 && (front || z < -1.2)) return cfg.detail;
          break;
        case 'col':
          if (front && yy > 19.4 - (2.6 - ax) * 1.4 && ax < 2.6) return cfg.detail;
          break;
        case 'insigne':
          if (front && x > 1.2 && x < 3.2 && yy > 15.6 && yy < 17.8) return '#f2c43a';
          if (yy < 11.6) return cfg.detail;
          break;
        case 'robe':
          if (yy < 12.2 && yy > 11.2) return cfg.detail;
          break;
        default: break;
      }
      return cfg.shirt;
    }
    default: return '#ff00ff';
  }
}

// ---------- Rendu ----------
function poseFor(anim, frame) {
  if (anim === 'walk') {
    const ph = (frame / 4) * Math.PI * 2;
    const s = Math.sin(ph);
    return { leg: s * 0.55, arm: s * 0.6, bob: (frame % 2 === 1) ? 0.9 : 0 };
  }
  // repos : légère respiration
  return { leg: 0, arm: 0, bob: frame === 1 ? 0.5 : 0 };
}

const LIGHT = (() => { const l = [-0.55, 0.65, 0.55]; const n = Math.hypot(...l); return l.map(v => v / n); })();

export function renderFigureFrame(cfg, dirIndex, anim = 'idle', frame = 0) {
  const pose = poseFor(anim, frame);
  const { parts, HC, R } = buildParts(cfg, pose);
  const yaw = DIR_YAW[dirIndex];
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
  const W = FRAME_W, Hh = FRAME_H;
  const N = W * Hh;
  const matIdx = new Int16Array(N).fill(-1);
  const depth = new Float32Array(N).fill(-1e9);
  const col = new Array(N);
  const lvl = new Int8Array(N);
  const matName = new Array(N);

  // vue -> local
  const toLocal = (vx, vy, vz) => {
    const y = vy * cp + vz * sp;
    const zp = -vy * sp + vz * cp;
    const x = vx * cy - zp * sy;
    const z = vx * sy + zp * cy;
    return [x, y, z];
  };
  const toView = (x, y, z) => {
    const xv = x * cy + z * sy;
    const zp = -x * sy + z * cy;
    const yv = y * cp - zp * sp;
    const zv = y * sp + zp * cp;
    return [xv, yv, zv];
  };
  const sdf = (x, y, z) => {
    let best = 1e9, bi = -1;
    for (let i = 0; i < parts.length; i++) {
      const d = parts[i].d(x, y, z);
      if (d < best) { best = d; bi = i; }
    }
    return [best, bi];
  };
  const dirL = toLocal(0, 0, -1);

  for (let py = 0; py < Hh; py++) {
    for (let px = 0; px < W; px++) {
      const vx = px + 0.5 - ANCHOR_X;
      const vy = ANCHOR_Y - (py + 0.5);
      let [ox, oy, oz] = toLocal(vx, vy, 24);
      let t = 0, hit = -1;
      for (let s = 0; s < 48 && t < 50; s++) {
        const x = ox + dirL[0] * t, y = oy + dirL[1] * t, z = oz + dirL[2] * t;
        const [d, bi] = sdf(x, y, z);
        if (d < 0.05) { hit = bi; break; }
        t += Math.max(d, 0.05);
      }
      if (hit < 0) continue;
      const i = py * W + px;
      const x = ox + dirL[0] * t, y = oy + dirL[1] * t, z = oz + dirL[2] * t;
      // normale
      const e = 0.12;
      const nx = sdf(x + e, y, z)[0] - sdf(x - e, y, z)[0];
      const ny = sdf(x, y + e, z)[0] - sdf(x, y - e, z)[0];
      const nz = sdf(x, y, z + e)[0] - sdf(x, y, z - e)[0];
      const nl = Math.hypot(nx, ny, nz) || 1;
      const [vnx, vny, vnz] = toView(nx / nl, ny / nl, nz / nl);
      const dif = vnx * LIGHT[0] + vny * LIGHT[1] + vnz * LIGHT[2];
      const m = parts[hit].m;
      matIdx[i] = hit;
      depth[i] = 24 - t;
      col[i] = materialColor(m, cfg, x, y, z, pose);
      lvl[i] = dif > 0.62 ? 3 : dif > -0.05 ? 2 : 1;
      matName[i] = m;
    }
  }

  // Lignes internes : pixel plus loin qu'un voisin d'une autre pièce -> ombre
  const out = new Uint8ClampedArray(N * 4);
  const finalLvl = Int8Array.from(lvl);
  for (let py = 0; py < Hh; py++) for (let px = 0; px < W; px++) {
    const i = py * W + px;
    if (matIdx[i] < 0) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const qx = px + dx, qy = py + dy;
      if (qx < 0 || qy < 0 || qx >= W || qy >= Hh) continue;
      const j = qy * W + qx;
      if (matIdx[j] >= 0 && depth[j] - depth[i] > 1.6 && col[j] !== col[i]) { finalLvl[i] = col[i] === cfg.skin ? 1 : 0; break; }
      if (matIdx[j] >= 0 && depth[j] - depth[i] > 2.4) { finalLvl[i] = Math.min(finalLvl[i], 1); }
    }
  }
  for (let i = 0; i < N; i++) {
    if (matIdx[i] < 0) continue;
    const c = ramp(col[i])[finalLvl[i]];
    out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = 255;
  }

  // ---- Visage (traits dessinés pixel par pixel, cachés s'ils sont derrière) ----
  const plot = (lx, ly, lz, rgb, onlyMats) => {
    const [vx, vy, vz] = toView(lx, ly, lz);
    const px = Math.floor(vx + ANCHOR_X), py = Math.floor(ANCHOR_Y - vy);
    if (px < 0 || py < 0 || px >= W || py >= Hh) return;
    const i = py * W + px;
    if (matIdx[i] < 0) return;
    const m = matName[i];
    if (onlyMats && !onlyMats.includes(m)) return;
    if (Math.abs(depth[i] - vz) > 1.4) return;
    out[i * 4] = rgb[0]; out[i * 4 + 1] = rgb[1]; out[i * 4 + 2] = rgb[2]; out[i * 4 + 3] = 255;
  };
  const onHead = (dx, dy, dz, r = R) => {
    const n = Math.hypot(dx, dy, dz);
    return [HC[0] + dx / n * r, HC[1] + dy / n * r, HC[2] + dz / n * r];
  };
  const black = [28, 22, 30];
  const faceMats = ['head'];
  for (const s of [-1, 1]) {
    const [ex, ey, ez] = onHead(s * 0.36, 0.1, 0.93);
    plot(ex, ey, ez, black, faceMats);
    plot(ex, ey - 1, ez, black, faceMats);
    if (cfg.face === 'cils') {
      const [lx, ly, lz] = onHead(s * 0.52, 0.26, 0.82);
      plot(lx, ly, lz, black, faceMats);
    }
    if (cfg.face === 'sourcils' || cfg.face === 'classique') {
      const hc = ramp(cfg.hairColor)[cfg.face === 'sourcils' ? 0 : 1];
      for (const off of cfg.face === 'sourcils' ? [0.24, 0.42, 0.56] : [0.28, 0.44]) {
        const [bx, by, bz] = onHead(s * off, 0.36, 0.9);
        plot(bx, by, bz, hc, faceMats);
      }
    }
    if (cfg.face === 'lunettes') {
      const frame = [30, 30, 40];
      for (const [ax, ay] of [[0.22, 0.1], [0.5, 0.1], [0.36, 0.27], [0.36, -0.08]]) {
        const [gx, gy, gz] = onHead(s * ax, ay, 0.92, R + 0.3);
        plot(gx, gy, gz, frame, ['head', 'hair', 'beard']);
      }
      const [bx, by, bz] = onHead(0, 0.12, 1, R + 0.3);
      plot(bx, by, bz, frame, ['head']);
    }
    if (cfg.face === 'rousseur') {
      const [fx, fy, fz] = onHead(s * 0.46, -0.18, 0.87);
      plot(fx, fy, fz, ramp(cfg.skin)[0].map((v, k) => Math.round((v + ramp(cfg.skin)[1][k]) / 2)), faceMats);
    }
  }
  // Sourire
  const mouth = [120, 42, 40];
  const wide = cfg.face === 'joyeux' ? 0.34 : 0.24;
  for (let a = -wide; a <= wide + 1e-6; a += 0.06) {
    const [mx, my, mz] = onHead(a, -0.4 + 1.5 * a * a, 0.9);
    plot(mx, my, mz, mouth, ['head', 'beard']);
  }

  // ---- Contour extérieur (sélectif : couleur sombre du voisin) ----
  const final = new Uint8ClampedArray(out);
  for (let py = 0; py < Hh; py++) for (let px = 0; px < W; px++) {
    const i = py * W + px;
    if (out[i * 4 + 3]) continue;
    let nb = -1;
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
      const qx = px + dx, qy = py + dy;
      if (qx < 0 || qy < 0 || qx >= W || qy >= Hh) continue;
      const j = qy * W + qx;
      if (out[j * 4 + 3]) { nb = j; break; }
    }
    if (nb >= 0) {
      const c = ramp(col[nb] || '#333333')[0];
      final[i * 4] = Math.round(c[0] * 0.55); final[i * 4 + 1] = Math.round(c[1] * 0.55); final[i * 4 + 2] = Math.round(c[2] * 0.6); final[i * 4 + 3] = 255;
    }
  }
  return new ImageData(final, W, Hh);
}

// ---------- Planche de sprites (8 directions x [repos 2 + marche 4]) ----------
export const ANIMS = { idle: { start: 0, count: 2 }, walk: { start: 2, count: 4 } };
export const COLS = 6;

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
    // ordre : directions vues le plus souvent d'abord
    for (const d of [0, 2, 6, 4, 1, 7, 3, 5]) for (let c = 0; c < COLS; c++) this.todo.push([d, c]);
  }
  renderCell(d, c) {
    const idx = d * COLS + c;
    if (this.done[idx]) return;
    const anim = c < 2 ? 'idle' : 'walk';
    const f = c < 2 ? c : c - 2;
    const img = renderFigureFrame(this.cfg, d, anim, f);
    this.ctx.putImageData(img, c * FRAME_W, d * FRAME_H);
    this.done[idx] = true;
  }
  // Fait au plus `budgetMs` de travail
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

// File de rendu en tâche de fond partagée
export function pumpSheets(budgetMs = 4) {
  const t0 = performance.now();
  for (const s of sheetCache.values()) {
    if (s.todo.length === 0) continue;
    s.work(budgetMs - (performance.now() - t0));
    if (performance.now() - t0 >= budgetMs) break;
  }
}

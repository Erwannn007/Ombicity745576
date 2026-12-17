// Ville générée par code : plan des rues, pâtés, bâtiments et décor. Rendu isométrique 2:1 (style « Brainless »)
// dans sprites.js. Coordonnées monde : u = x des tuiles x 16, v = y des tuiles x 16.
import { renderGround, buildingSprite, propSprite, vehicleSprite } from './sprites.js';

export const TILE = 16;
export const T = { GRASS: 0, ROAD: 1, WALK: 2, PLAZA: 3, WATER: 4, SAND: 5, PATH: 6, CROSS: 7, FLOWERS: 8, LOT: 9 };
const WALKABLE = new Set([T.GRASS, T.WALK, T.PLAZA, T.SAND, T.PATH, T.CROSS, T.FLOWERS, T.LOT, T.ROAD]);

export function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const BX = 6, BY = 4;
export const CELL = 18;
export const MAP_W = BX * CELL + 2;
export const MAP_H = BY * CELL + 2 + 9; // + plage et mer

// Tampon RGBA -> canvas (avec son ancre)
export function toCanvas(buf) {
  if (!buf || buf.w <= 0 || buf.h <= 0) return null;
  const c = document.createElement('canvas');
  c.width = buf.w; c.height = buf.h;
  c.getContext('2d').putImageData(new ImageData(buf.data, buf.w, buf.h), 0, 0);
  c.ox = buf.ox; c.oy = buf.oy;
  return c;
}
const spriteCache = new Map();
function cached(key, make) {
  let s = spriteCache.get(key);
  if (!s) { const r = make(); s = { img: toCanvas(r.img), glow: toCanvas(r.glow) }; spriteCache.set(key, s); }
  return s;
}
// demi-tailles d'emprise au sol (unités) pour le tri de profondeur
const FOOT = { fontaine: [15, 15], kiosque: [14, 14], camionPompier: [28, 8], voiturePolice: [17, 8], ambulance: [17, 8], etal: [13, 6], bac: [13, 13], balancoire: [11, 4], toboggan: [10, 4], banc: [8, 3] };
const SWAYING = new Set(['arbre', 'sapin', 'palmier', 'buisson']);

export class World {
  constructor(seed = 745576) {
    this.rng = mulberry32(seed);
    this.w = MAP_W; this.h = MAP_H;
    this.tiles = new Uint8Array(this.w * this.h);
    this.block = new Uint8Array(this.w * this.h); // collision
    this.buildings = [];
    this.props = [];
    this.lights = [];
    this.spawnPoints = [];
    this.rects = [];
    this.generate();
    const g = renderGround(this, T, CELL);
    this.ground = toCanvas(g);
    this.groundOX = g.ox; this.groundOY = g.oy;
  }
  t(x, y) { return (x < 0 || y < 0 || x >= this.w || y >= this.h) ? T.WATER : this.tiles[y * this.w + x]; }
  set(x, y, v) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.tiles[y * this.w + x] = v; }
  blockRect(x, y, w, h) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.block[j * this.w + i] = 1; }
  isBlocked(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return true;
    return this.block[ty * this.w + tx] === 1 || this.tiles[ty * this.w + tx] === T.WATER;
  }
  // collision en pixels (pieds)
  solidAt(x, y) {
    if (this.isBlocked(Math.floor(x / TILE), Math.floor(y / TILE))) return true;
    for (const r of this.rects) if (x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3]) return true;
    return false;
  }

  generate() {
    const R = this.rng;
    // tout en herbe
    this.tiles.fill(T.GRASS);
    const cityH = BY * CELL + 2;
    // routes
    for (let k = 0; k <= BX; k++) for (let y = 0; y < cityH; y++) for (let d = 0; d < 2; d++) this.set(k * CELL + d, y, T.ROAD);
    for (let k = 0; k <= BY; k++) for (let x = 0; x < this.w; x++) for (let d = 0; d < 2; d++) this.set(x, k * CELL + d, T.ROAD);
    // trottoirs autour des pâtés
    for (let by = 0; by < BY; by++) for (let bx = 0; bx < BX; bx++) {
      const x0 = bx * CELL + 2, y0 = by * CELL + 2;
      for (let i = 0; i < 16; i++) {
        this.set(x0 + i, y0, T.WALK); this.set(x0 + i, y0 + 15, T.WALK);
        this.set(x0, y0 + i, T.WALK); this.set(x0 + 15, y0 + i, T.WALK);
      }
    }
    // passages piétons près des carrefours
    this.crossings = [];
    for (let kx = 0; kx <= BX; kx++) for (let ky = 0; ky <= BY; ky++) {
      const cx = kx * CELL, cy = ky * CELL;
      for (let d = 0; d < 2; d++) {
        if (cy + 3 < cityH) { this.set(cx + d, cy + 3, T.CROSS); }
        if (cx + 3 < this.w) { this.set(cx + 3, cy + d, T.CROSS); }
      }
    }
    // plage + mer
    for (let y = cityH; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const shore = cityH + 3 + Math.round(Math.sin(x * 0.35) * 0.8 + Math.sin(x * 0.11) * 0.7);
      this.set(x, y, y < shore ? T.SAND : T.WATER);
    }

    // Attribution des pâtés
    const specials = ['mairie', 'parc', 'pompiers', 'police', 'ecole', 'hopital', 'atelier', 'parc2', 'marche'];
    const blocks = [];
    for (let by = 0; by < BY; by++) for (let bx = 0; bx < BX; bx++) blocks.push([bx, by]);
    const assign = new Map();
    const fixed = { '2,1': 'mairie', '3,1': 'parc', '1,1': 'atelier', '4,2': 'pompiers', '1,2': 'police', '0,0': 'ecole', '5,0': 'hopital', '2,3': 'parc2', '3,2': 'marche' };
    for (const [bx, by] of blocks) {
      const k = `${bx},${by}`;
      if (fixed[k]) assign.set(k, fixed[k]);
      else assign.set(k, ['maisons', 'commerces', 'immeubles', 'maisons', 'commerces'][Math.floor(R() * 5)]);
    }
    const shopNames = ['BOULANGERIE', 'CAFÉ', 'PIZZA', 'GLACES', 'FLEURS', 'LIBRAIRIE', 'CINÉ', 'JOUETS', 'BOUCHERIE', 'FROMAGES', 'COIFFEUR', 'PHARMACIE', 'BAZAR', 'SUSHI', 'GARAGE', 'MUSIQUE', 'SPORT', 'BIJOUX', 'CRÊPES', 'BURGER'];
    let shopI = 0;
    for (const [bx, by] of blocks) {
      const kind = assign.get(`${bx},${by}`);
      const x0 = bx * CELL + 3, y0 = by * CELL + 3; // intérieur 14x14
      this.fillBlock(kind, x0, y0, () => shopNames[shopI++ % shopNames.length]);
    }
    // lampadaires sur les trottoirs
    for (let by = 0; by < BY; by++) for (let bx = 0; bx < BX; bx++) {
      const x0 = bx * CELL + 2, y0 = by * CELL + 2;
      for (const [lx, ly] of [[x0 + 4, y0 + 15], [x0 + 11, y0 + 15], [x0, y0 + 8], [x0 + 15, y0 + 8], [x0 + 7, y0]]) this.addProp('lampe', lx, ly, false);
      if (R() < 0.6) this.addProp(R() < 0.5 ? 'borne' : 'poubelle', x0 + 2 + Math.floor(R() * 12), y0 + 15, false);
    }
    // voitures garées le long des routes
    for (let i = 0; i < 26; i++) {
      const horiz = R() < 0.5;
      if (horiz) {
        const ky = Math.floor(R() * (BY + 1)), x = 4 + Math.floor(R() * (this.w - 8));
        if (x % CELL < 4) continue;
        this.addCar(x * TILE, ky * CELL * TILE + (R() < 0.5 ? 2 : 18), horiz);
      } else {
        const kx = Math.floor(R() * (BX + 1)), y = 4 + Math.floor(R() * (BY * CELL - 8));
        if (y % CELL < 4) continue;
        this.addCar(kx * CELL * TILE + (R() < 0.5 ? 1 : 17), y * TILE, horiz);
      }
    }
    // plage : parasols, serviettes, palmiers
    for (let i = 0; i < 18; i++) {
      const x = 2 + Math.floor(R() * (this.w - 4));
      const y = cityH + Math.floor(R() * 2);
      if (this.t(x, y) !== T.SAND) continue;
      { const k = ['parasol', 'serviette', 'palmier', 'chateau'][Math.floor(R() * 4)]; this.addProp(k, x, y, k !== 'serviette', { color: ['#c83444', '#3d62a0', '#e8c040', '#4a923d', '#d0608e'][Math.floor(R() * 5)] }); }
    }
    // points d'apparition (trottoirs/places)
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const t = this.t(x, y);
      if ((t === T.WALK || t === T.PLAZA || t === T.PATH) && !this.isBlocked(x, y)) this.spawnPoints.push([x, y]);
    }
  }

  addProp(kind, tx, ty, solid = true, extra = {}) {
    const p = { kind, u: tx * TILE + 8, v: ty * TILE + 8, ...extra };
    if (extra.cu !== undefined) { p.u = extra.cu; p.v = extra.cv; }
    const [hu, hv] = FOOT[kind] || [5, 5];
    p.fp = [p.u - hu, p.u + hu, p.v - hv, p.v + hv];
    p.flat = kind === 'marelle' || kind === 'serviette';
    const variant = SWAYING.has(kind) ? Math.floor(this.rng() * 3) : 0;
    if (SWAYING.has(kind)) {
      p.frames = [0, 1, 2, 3].map(f => cached(`${kind}|${variant}|${f}`, () => propSprite(kind, variant, f)));
      p.phase = this.rng() * 4;
    } else {
      const s = cached(`${kind}|${p.color || ''}`, () => propSprite(kind, 0, 0, p));
      p.frames = [s];
    }
    this.props.push(p);
    if (solid) this.blockRect(tx, ty, 1, 1);
    if (kind === 'lampe') this.lights.push({ u: p.u, v: p.v, z: 28, r: 30 });
    return p;
  }
  addCar(x, y, horiz) {
    const colors = ['#c83444', '#3d62a0', '#e8c040', '#4a923d', '#ece2c8', '#3a3f4a', '#e0762c', '#7cc0e0'];
    const c = colors[Math.floor(this.rng() * colors.length)];
    const cu = horiz ? x + 15 : x + 8, cv = horiz ? y + 12 : y + 15;
    const s = cached(`car|${c}|${horiz}`, () => vehicleSprite('voiture', c, horiz ? 'u' : 'v'));
    const fp = horiz ? [cu - 14, cu + 14, cv - 7, cv + 7] : [cu - 7, cu + 7, cv - 14, cv + 14];
    this.props.push({ kind: 'voiture', u: cu, v: cv, fp, frames: [s] });
    this.rects.push([fp[0], fp[2], fp[1] - fp[0], fp[3] - fp[2]]);
  }

  addBuilding(b) {
    // b : {x,y,w,d (tuiles), floors, style, roof, color, sign, kind}
    b.wallH = 6 + b.floors * 20;
    const r = buildingSprite(b, this.rng);
    b.img = toCanvas(r.img); b.glow = toCanvas(r.glow);
    b.u = b.x * TILE; b.v = b.y * TILE;
    b.fp = [b.x * TILE, (b.x + b.w) * TILE, b.y * TILE, (b.y + b.d) * TILE];
    b.doorTile = [b.x + Math.floor(b.w / 2), b.y + b.d];
    this.buildings.push(b);
    this.blockRect(b.x, b.y, b.w, b.d);
    return b;
  }

  fillBlock(kind, x0, y0, nextShop) {
    const R = this.rng;
    const lot = (x, y, w, h, t) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, t); };
    const tree = (x, y) => this.addProp(R() < 0.25 ? 'sapin' : 'arbre', x, y, true);
    const scatterFlowers = (x, y, w, h, n) => { for (let i = 0; i < n; i++) { const fx = x + Math.floor(R() * w), fy = y + Math.floor(R() * h); if (this.t(fx, fy) === T.GRASS && !this.isBlocked(fx, fy)) this.set(fx, fy, T.FLOWERS); } };
    const palette = ['#e9d8b4', '#f2b27a', '#c9e0f0', '#f4c7c3', '#d7e8b0', '#f6e27a', '#cfc3e8', '#e8a87c', '#b9d6c2'];
    const roofs = ['#b8452f', '#7a4a3a', '#3f5f8f', '#5b6b4a', '#8a3b52', '#4a4a55'];
    const pick = a => a[Math.floor(R() * a.length)];

    switch (kind) {
      case 'maisons': {
        lot(x0, y0, 14, 14, T.GRASS);
        const spots = [[x0 + 1, y0 + 1], [x0 + 8, y0 + 1], [x0 + 1, y0 + 8], [x0 + 8, y0 + 8]];
        for (const [hx, hy] of spots) {
          const w = 5, d = 3;
          this.addBuilding({ x: hx, y: hy, w, d, floors: 1 + (R() < 0.4 ? 1 : 0), style: pick(['plaster', 'siding', 'brick']), roof: 'pitched', color: pick(palette), roofColor: pick(roofs), kind: 'maison', chimney: R() < 0.6 });
          // allée devant la porte
          this.set(hx + 2, hy + 3, T.PATH); this.set(hx + 2, hy + 4, T.PATH);
          if (R() < 0.7) tree(hx + (R() < 0.5 ? 0 : 4), hy + 4);
          if (R() < 0.4) this.addProp('boiteLettres', hx + 3, hy + 4, true);
        }
        scatterFlowers(x0, y0, 14, 14, 14);
        // haies sur le côté
        for (let i = 0; i < 14; i += 2) if (R() < 0.5) this.addProp('buisson', x0 + 13, y0 + i, true);
        break;
      }
      case 'commerces': {
        lot(x0, y0, 14, 14, T.PLAZA);
        lot(x0, y0, 14, 6, T.GRASS);
        let x = x0;
        while (x < x0 + 14) {
          const w = Math.min(x0 + 14 - x, 4 + Math.floor(R() * 2));
          if (w < 3) break;
          this.addBuilding({ x, y: y0 + 6, w, d: 4, floors: 1 + Math.floor(R() * 2), style: pick(['brick', 'plaster', 'stone']), roof: R() < 0.6 ? 'flat' : 'pitched', color: pick(palette), roofColor: pick(roofs), kind: 'shop', sign: nextShop(), awning: pick(['#d8352a', '#2f6fd6', '#4caf50', '#e8762c', '#7b4cc9', '#e05a9a']) });
          x += w;
        }
        for (let i = 0; i < 5; i++) tree(x0 + 1 + i * 3, y0 + 1 + Math.floor(R() * 3));
        this.addProp('banc', x0 + 2, y0 + 12, true);
        this.addProp('banc', x0 + 10, y0 + 12, true);
        scatterFlowers(x0, y0, 14, 5, 8);
        break;
      }
      case 'immeubles': {
        lot(x0, y0, 14, 14, T.GRASS);
        this.addBuilding({ x: x0 + 1, y: y0 + 1, w: 6, d: 5, floors: 4, style: pick(['brick', 'plaster']), roof: 'flat', color: pick(palette), roofColor: '#9aa0a8', kind: 'immeuble' });
        this.addBuilding({ x: x0 + 8, y: y0 + 2, w: 5, d: 4, floors: 3, style: pick(['brick', 'plaster', 'siding']), roof: 'flat', color: pick(palette), roofColor: '#9aa0a8', kind: 'immeuble' });
        lot(x0, y0 + 9, 14, 5, T.PLAZA);
        tree(x0 + 1, y0 + 8); tree(x0 + 12, y0 + 8);
        this.addProp('banc', x0 + 6, y0 + 11, true);
        this.addProp('velo', x0 + 9, y0 + 10, true);
        break;
      }
      case 'mairie': {
        lot(x0, y0, 14, 14, T.PLAZA);
        this.addBuilding({ x: x0 + 2, y: y0 + 1, w: 10, d: 5, floors: 2, style: 'stone', roof: 'pitched', color: '#efe2c4', roofColor: '#4a5a7a', kind: 'mairie', sign: 'MAIRIE', columns: true, flag: true });
        this.addProp('fontaine', x0 + 6, y0 + 10, false, { cu: (x0 + 7) * TILE, cv: (y0 + 10) * TILE });
        this.blockRect(x0 + 6, y0 + 9, 2, 2);
        for (const [fx, fy] of [[x0 + 1, y0 + 8], [x0 + 12, y0 + 8], [x0 + 1, y0 + 12], [x0 + 12, y0 + 12]]) tree(fx, fy);
        this.addProp('banc', x0 + 3, y0 + 12, true); this.addProp('banc', x0 + 10, y0 + 12, true);
        break;
      }
      case 'parc':
      case 'parc2': {
        lot(x0, y0, 14, 14, T.GRASS);
        for (let i = 0; i < 14; i++) { this.set(x0 + 7, y0 + i, T.PATH); this.set(x0 + i, y0 + 7, T.PATH); }
        if (kind === 'parc') {
          // étang
          for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) if (!((i === 0 || i === 4) && (j === 0 || j === 3))) this.set(x0 + 1 + i, y0 + 1 + j, T.WATER);
          this.addProp('kiosque', x0 + 10, y0 + 3, true, { cu: (x0 + 10.5) * TILE, cv: (y0 + 3) * TILE });
          this.blockRect(x0 + 9, y0 + 2, 3, 2);
        } else {
          this.addProp('toboggan', x0 + 2, y0 + 3, true);
          this.addProp('balancoire', x0 + 10, y0 + 3, true);
          this.blockRect(x0 + 9, y0 + 3, 3, 1);
          this.addProp('bac', x0 + 3, y0 + 10, true);
        }
        for (let i = 0; i < 9; i++) {
          const tx = x0 + Math.floor(R() * 14), ty = y0 + Math.floor(R() * 14);
          if (this.t(tx, ty) === T.GRASS && !this.isBlocked(tx, ty) && Math.abs(tx - (x0 + 7)) > 1 && Math.abs(ty - (y0 + 7)) > 1) tree(tx, ty);
        }
        this.addProp('banc', x0 + 5, y0 + 8, true); this.addProp('banc', x0 + 9, y0 + 6, true);
        scatterFlowers(x0, y0, 14, 14, 26);
        break;
      }
      case 'pompiers':
        lot(x0, y0, 14, 14, T.PLAZA);
        this.addBuilding({ x: x0 + 1, y: y0 + 1, w: 12, d: 5, floors: 2, style: 'brick', roof: 'flat', color: '#c8402f', roofColor: '#8a8f98', kind: 'pompiers', sign: 'POMPIERS', garages: 3 });
        this.addProp('camionPompier', x0 + 3, y0 + 9, false, { cu: (x0 + 4) * TILE, cv: (y0 + 9) * TILE });
        this.blockRect(x0 + 2, y0 + 8, 4, 2);
        this.addProp('borne', x0 + 9, y0 + 10, true);
        tree(x0 + 12, y0 + 12); tree(x0 + 1, y0 + 12);
        break;
      case 'police':
        lot(x0, y0, 14, 14, T.PLAZA);
        this.addBuilding({ x: x0 + 2, y: y0 + 1, w: 10, d: 5, floors: 2, style: 'plaster', roof: 'flat', color: '#e8eef6', roofColor: '#7c8aa0', kind: 'police', sign: 'POLICE', stripe: '#2f6fd6' });
        this.addProp('voiturePolice', x0 + 3, y0 + 10, false, { cu: (x0 + 3.5) * TILE, cv: (y0 + 10) * TILE });
        this.blockRect(x0 + 2, y0 + 9, 3, 2);
        tree(x0 + 11, y0 + 11); tree(x0 + 12, y0 + 8);
        break;
      case 'ecole':
        lot(x0, y0, 14, 14, T.PLAZA);
        this.addBuilding({ x: x0 + 1, y: y0 + 1, w: 12, d: 5, floors: 2, style: 'plaster', roof: 'pitched', color: '#f6d77a', roofColor: '#b8452f', kind: 'ecole', sign: 'ÉCOLE', clock: true });
        // marelle + terrain
        this.addProp('marelle', x0 + 3, y0 + 9, false);
        this.addProp('panier', x0 + 11, y0 + 8, true);
        tree(x0 + 1, y0 + 12); tree(x0 + 12, y0 + 12);
        break;
      case 'hopital':
        lot(x0, y0, 14, 14, T.PLAZA);
        this.addBuilding({ x: x0 + 1, y: y0 + 1, w: 12, d: 6, floors: 3, style: 'plaster', roof: 'flat', color: '#f4f1ea', roofColor: '#b8c0c8', kind: 'hopital', sign: 'HÔPITAL', cross: true });
        this.addProp('ambulance', x0 + 9, y0 + 10, false, { cu: (x0 + 9.5) * TILE, cv: (y0 + 10) * TILE });
        this.blockRect(x0 + 8, y0 + 9, 3, 2);
        tree(x0 + 1, y0 + 11); tree(x0 + 4, y0 + 12);
        break;
      case 'atelier':
        lot(x0, y0, 14, 14, T.PLAZA);
        lot(x0, y0, 14, 3, T.GRASS);
        this.addBuilding({ x: x0 + 3, y: y0 + 3, w: 8, d: 4, floors: 2, style: 'brick', roof: 'pitched', color: '#f2a65a', roofColor: '#7b4cc9', kind: 'atelier', sign: "L'ATELIER", awning: '#7b4cc9' });
        this.addProp('statue', x0 + 7, y0 + 10, true);
        this.addProp('banc', x0 + 2, y0 + 11, true); this.addProp('banc', x0 + 11, y0 + 11, true);
        for (let i = 0; i < 4; i++) tree(x0 + 1 + i * 4, y0 + 1);
        break;
      case 'marche':
        lot(x0, y0, 14, 14, T.PLAZA);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
          this.addProp('etal', x0 + 2 + i * 3, y0 + 3 + j * 6, true, { cu: (x0 + 2 + i * 3) * TILE, cv: (y0 + 3 + j * 6) * TILE + 8, color: pick(['#c83444', '#3d62a0', '#4a923d', '#e8c040', '#e0762c']) });
          this.blockRect(x0 + 1 + i * 3, y0 + 3 + j * 6, 2, 1);
        }
        tree(x0, y0); tree(x0 + 13, y0); tree(x0, y0 + 13); tree(x0 + 13, y0 + 13);
        break;
    }
  }

}

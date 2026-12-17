// Ville générée par code : sol, routes, bâtiments et décor en pixel art (vue de dessus 3/4).
import { drawPixelText, textWidth } from './pixfont.js';
import { ramp, rgbStr, hexToRgb, shade } from './color.js';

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

const BX = 6, BY = 4, CELL = 18;
export const MAP_W = BX * CELL + 2;
export const MAP_H = BY * CELL + 2 + 9; // + plage et mer

const px = (ctx, x, y, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); };
const rect = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
const C = (hex, lvl) => rgbStr(ramp(hex)[lvl]);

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
    this.ground = this.renderGround();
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
      this.addProp(['parasol', 'serviette', 'palmier', 'chateau'][Math.floor(R() * 4)], x, y, true);
    }
    // points d'apparition (trottoirs/places)
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const t = this.t(x, y);
      if ((t === T.WALK || t === T.PLAZA || t === T.PATH) && !this.isBlocked(x, y)) this.spawnPoints.push([x, y]);
    }
  }

  addProp(kind, tx, ty, solid = true, extra = {}) {
    const p = { kind, x: tx * TILE + 8, y: ty * TILE + 14, ...extra };
    p.sprite = propSprite(kind, this.rng, p);
    this.props.push(p);
    if (solid) this.blockRect(tx, ty, 1, 1);
    if (kind === 'lampe') this.lights.push({ x: p.x, y: p.y - 30, r: 34, c: 'rgba(255,214,140,' });
    return p;
  }
  addCar(x, y, horiz) {
    const colors = ['#d8352a', '#2f6fd6', '#f2c43a', '#4caf50', '#f4f1ea', '#3a3d46', '#e8762c', '#8fd3f0'];
    const c = colors[Math.floor(this.rng() * colors.length)];
    const p = horiz ? { kind: 'voiture', x: x + 15, y: y + 18, ox: 15, oy: 18 } : { kind: 'voiture', x: x + 8, y: y + 29, ox: 8, oy: 29 };
    p.sprite = carSprite(c, horiz);
    this.props.push(p);
    this.rects.push(horiz ? [x + 1, y + 7, 28, 10] : [x + 1, y + 3, 14, 25]);
  }

  addBuilding(b) {
    // b : {x,y,w,d (tuiles), floors, style, roof, color, sign, kind}
    b.wallH = 10 + b.floors * 15;
    b.sprite = buildingSprite(b, this.rng);
    b.px = b.x * TILE; b.py = (b.y + b.d) * TILE; // base (bas du bâtiment)
    b.doorTile = [b.x + Math.floor(b.w / 2), b.y + b.d];
    this.buildings.push(b);
    this.blockRect(b.x, b.y, b.w, b.d);
    for (const w of b.windows) this.lights.push({ x: b.px + w[0] + w[2] / 2, y: b.py - b.sprite.height + w[1] + w[3] / 2, r: 12, c: 'rgba(255,220,130,', win: true });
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
        this.addProp('fontaine', x0 + 6, y0 + 10, false, { big: true });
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
          this.addProp('kiosque', x0 + 10, y0 + 3, true);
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
        this.addProp('camionPompier', x0 + 3, y0 + 9, false);
        this.blockRect(x0 + 2, y0 + 8, 4, 2);
        this.addProp('borne', x0 + 9, y0 + 10, true);
        tree(x0 + 12, y0 + 12); tree(x0 + 1, y0 + 12);
        break;
      case 'police':
        lot(x0, y0, 14, 14, T.PLAZA);
        this.addBuilding({ x: x0 + 2, y: y0 + 1, w: 10, d: 5, floors: 2, style: 'plaster', roof: 'flat', color: '#e8eef6', roofColor: '#7c8aa0', kind: 'police', sign: 'POLICE', stripe: '#2f6fd6' });
        this.addProp('voiturePolice', x0 + 3, y0 + 10, false);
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
        this.addProp('ambulance', x0 + 9, y0 + 10, false);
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
          this.addProp('etal', x0 + 2 + i * 3, y0 + 3 + j * 6, true, { color: pick(['#d8352a', '#2f6fd6', '#4caf50', '#f2c43a', '#e8762c']) });
          this.blockRect(x0 + 1 + i * 3, y0 + 3 + j * 6, 2, 1);
        }
        tree(x0, y0); tree(x0 + 13, y0); tree(x0, y0 + 13); tree(x0 + 13, y0 + 13);
        break;
    }
  }

  // ---------- Rendu du sol (une fois) ----------
  renderGround() {
    const cv = document.createElement('canvas');
    cv.width = this.w * TILE; cv.height = this.h * TILE;
    const g = cv.getContext('2d');
    const R = mulberry32(99);
    for (let ty = 0; ty < this.h; ty++) for (let tx = 0; tx < this.w; tx++) {
      const t = this.t(tx, ty), X = tx * TILE, Y = ty * TILE;
      switch (t) {
        case T.GRASS: case T.FLOWERS: {
          rect(g, X, Y, 16, 16, '#7cb85a');
          for (let i = 0; i < 10; i++) { const a = R(); px(g, X + Math.floor(R() * 16), Y + Math.floor(R() * 16), a < 0.5 ? '#6aa64c' : '#8fca68'); }
          for (let i = 0; i < 3; i++) { const gx = X + Math.floor(R() * 15), gy = Y + 2 + Math.floor(R() * 13); px(g, gx, gy, '#5c9640'); px(g, gx + 1, gy - 1, '#5c9640'); }
          if (t === T.FLOWERS) {
            const fc = ['#f4f1ea', '#f2c43a', '#e05a9a', '#d8352a', '#8fd3f0', '#cfa0f0'];
            for (let i = 0; i < 5; i++) { const fx = X + 1 + Math.floor(R() * 13), fy = Y + 1 + Math.floor(R() * 13), c = fc[Math.floor(R() * fc.length)]; px(g, fx, fy, c); px(g, fx + 1, fy, c); px(g, fx, fy + 1, c); px(g, fx + 1, fy + 1, '#f2c43a'); px(g, fx, fy + 2, '#4f8a38'); }
          }
          break;
        }
        case T.ROAD: case T.CROSS: {
          rect(g, X, Y, 16, 16, '#5b5e66');
          for (let i = 0; i < 8; i++) px(g, X + Math.floor(R() * 16), Y + Math.floor(R() * 16), R() < 0.5 ? '#53565e' : '#64676f');
          const roadV = tx % CELL < 2, roadH = ty % CELL < 2;
          if (t === T.CROSS) {
            if (roadV && !roadH) for (let i = 1; i < 16; i += 4) rect(g, X + i, Y + 3, 2, 10, '#e9e9ef');
            else if (roadH && !roadV) for (let i = 1; i < 16; i += 4) rect(g, X + 3, Y + i, 10, 2, '#e9e9ef');
          } else if (roadV && !roadH && tx % CELL === 1 && ty % 2 === 0) rect(g, X - 1, Y + 3, 2, 8, '#f2d45a');
          else if (roadH && !roadV && ty % CELL === 1 && tx % 2 === 0) rect(g, X + 3, Y - 1, 8, 2, '#f2d45a');
          break;
        }
        case T.WALK: {
          rect(g, X, Y, 16, 16, '#c9c3b6');
          rect(g, X, Y + 7, 16, 1, '#b3ad9f'); rect(g, X + 7, Y, 1, 7, '#b3ad9f'); rect(g, X + 3, Y + 8, 1, 8, '#b3ad9f'); rect(g, X + 11, Y + 8, 1, 8, '#b3ad9f');
          px(g, X + Math.floor(R() * 16), Y + Math.floor(R() * 16), '#d6d1c5');
          // bordure côté route
          if (this.t(tx, ty - 1) === T.ROAD || this.t(tx, ty - 1) === T.CROSS) rect(g, X, Y, 16, 2, '#8f8a80');
          if (this.t(tx, ty + 1) === T.ROAD || this.t(tx, ty + 1) === T.CROSS) { rect(g, X, Y + 14, 16, 2, '#e3ded2'); rect(g, X, Y + 15, 16, 1, '#8f8a80'); }
          if (this.t(tx - 1, ty) === T.ROAD || this.t(tx - 1, ty) === T.CROSS) rect(g, X, Y, 2, 16, '#8f8a80');
          if (this.t(tx + 1, ty) === T.ROAD || this.t(tx + 1, ty) === T.CROSS) rect(g, X + 14, Y, 2, 16, '#8f8a80');
          break;
        }
        case T.PLAZA: {
          rect(g, X, Y, 16, 16, '#d8c9a8');
          const off = (ty % 2) * 4;
          for (let j = 0; j < 16; j += 4) rect(g, X, Y + j, 16, 1, '#c4b493');
          for (let j = 0; j < 16; j += 4) for (let i = (off + (j / 4 % 2) * 4) % 8; i < 16; i += 8) rect(g, X + i, Y + j, 1, 4, '#c4b493');
          if (R() < 0.3) px(g, X + Math.floor(R() * 16), Y + Math.floor(R() * 16), '#e6d9bc');
          break;
        }
        case T.PATH: {
          rect(g, X, Y, 16, 16, '#d9b97e');
          for (let i = 0; i < 9; i++) px(g, X + Math.floor(R() * 16), Y + Math.floor(R() * 16), R() < 0.5 ? '#c9a86c' : '#e6c992');
          break;
        }
        case T.SAND: {
          rect(g, X, Y, 16, 16, '#efd9a0');
          for (let i = 0; i < 9; i++) px(g, X + Math.floor(R() * 16), Y + Math.floor(R() * 16), R() < 0.5 ? '#e3c98a' : '#f8e7ba');
          break;
        }
        case T.WATER: {
          rect(g, X, Y, 16, 16, '#3f8fd0');
          // bord d'écume
          if (this.t(tx, ty - 1) !== T.WATER && ty > 0) { rect(g, X, Y, 16, 2, '#cfeaf8'); rect(g, X, Y + 2, 16, 1, '#7fc0ea'); }
          if (this.t(tx - 1, ty) !== T.WATER && tx > 0) rect(g, X, Y, 1, 16, '#cfeaf8');
          if (this.t(tx + 1, ty) !== T.WATER && tx < this.w - 1) rect(g, X + 15, Y, 1, 16, '#cfeaf8');
          if (this.t(tx, ty + 1) !== T.WATER && ty < this.h - 1) rect(g, X, Y + 15, 16, 1, '#2f6fa8');
          break;
        }
        default: rect(g, X, Y, 16, 16, '#7cb85a');
      }
    }
    // ombres d'herbe sous les bordures de trottoir
    return cv;
  }
}

// ---------- Bâtiments ----------
function buildingSprite(b, R) {
  const W = b.w * TILE, footH = b.d * TILE;
  const up = Math.round(b.wallH * 0.7);
  const H = footH + up;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const wallTop = H - b.wallH;
  const base = b.color;
  const wl = ramp(base);
  b.windows = [];
  // ----- Mur de façade -----
  rect(g, 0, wallTop, W, b.wallH, rgbStr(wl[2]));
  if (b.style === 'brick') {
    for (let y = wallTop; y < H; y += 4) {
      rect(g, 0, y, W, 1, rgbStr(wl[1]));
      for (let x = ((y - wallTop) / 4) % 2 ? 0 : 4; x < W; x += 8) rect(g, x, y, 1, 4, rgbStr(wl[1]));
    }
  } else if (b.style === 'siding') {
    for (let y = wallTop + 2; y < H; y += 3) rect(g, 0, y, W, 1, rgbStr(wl[1]));
  } else if (b.style === 'stone') {
    for (let y = wallTop; y < H; y += 6) { rect(g, 0, y, W, 1, rgbStr(wl[1])); for (let x = ((y - wallTop) / 6) % 2 ? 2 : 8; x < W; x += 12) rect(g, x, y, 1, 6, rgbStr(wl[1])); }
  } else {
    for (let i = 0; i < W * b.wallH / 14; i++) px(g, Math.floor(R() * W), wallTop + Math.floor(R() * b.wallH), rgbStr(R() < 0.5 ? wl[1] : wl[3]));
  }
  if (b.stripe) rect(g, 0, wallTop + 14, W, 3, b.stripe);
  // ombre de toit sur le mur + soubassement
  rect(g, 0, wallTop, W, 2, rgbStr(wl[0]));
  rect(g, 0, H - 3, W, 3, rgbStr(wl[0]));
  rect(g, 0, wallTop, 1, b.wallH, rgbStr(wl[1])); rect(g, W - 1, wallTop, 1, b.wallH, rgbStr(wl[0]));

  // ----- Fenêtres -----
  const drawWindow = (x, y, w = 8, h = 9, shutter) => {
    rect(g, x - 1, y - 1, w + 2, h + 2, '#f4f1ea');
    rect(g, x, y, w, h, '#4b7fb8');
    rect(g, x, y, w, 3, '#7fb3e0');
    px(g, x + 1, y + 1, '#d8eef9'); px(g, x + 2, y + 1, '#d8eef9'); px(g, x + 1, y + 2, '#d8eef9');
    rect(g, x + Math.floor(w / 2), y, 1, h, '#f4f1ea');
    rect(g, x - 1, y + h + 1, w + 2, 1, rgbStr(wl[0]));
    if (shutter) { rect(g, x - 4, y - 1, 3, h + 2, shutter); rect(g, x + w + 1, y - 1, 3, h + 2, shutter); for (let k = y; k < y + h; k += 2) { px(g, x - 3, k, 'rgba(0,0,0,.2)'); px(g, x + w + 2, k, 'rgba(0,0,0,.2)'); } }
    b.windows.push([x, y, w, h]);
  };
  const shutter = b.kind === 'maison' && R() < 0.6 ? ['#3f7a4a', '#2f6fd6', '#b8452f', '#7a5a3a'][Math.floor(R() * 4)] : null;
  const groundFloorY = H - 3 - 16;
  const isShop = b.kind === 'shop' || b.kind === 'atelier';
  for (let f = 0; f < b.floors; f++) {
    const y = H - 3 - (f + 1) * 15 + 2;
    if (f === 0 && (isShop || b.garages)) continue;
    const n = Math.max(1, Math.floor((W - 6) / (shutter ? 18 : 14)));
    const step = (W - 0) / n;
    for (let i = 0; i < n; i++) {
      const x = Math.round(i * step + step / 2 - 4);
      if (f === 0 && Math.abs(x + 4 - W / 2) < 9) continue; // place pour la porte
      drawWindow(x, y, 8, 9, shutter);
    }
  }
  // ----- Rez-de-chaussée -----
  const doorX = Math.floor(W / 2) - 5;
  if (b.garages) {
    const gw = Math.floor((W - 8) / b.garages) - 4;
    for (let i = 0; i < b.garages; i++) {
      const gx = 6 + i * (gw + 4);
      rect(g, gx - 1, groundFloorY - 3, gw + 2, 18, '#f4f1ea');
      rect(g, gx, groundFloorY - 2, gw, 17, '#e85a48');
      for (let y = groundFloorY; y < H - 3; y += 3) rect(g, gx, y, gw, 1, '#b8352a');
      rect(g, gx + 2, groundFloorY + 1, gw - 4, 3, '#8fd3f0');
    }
  } else if (isShop) {
    // vitrine
    rect(g, 2, groundFloorY - 1, W - 4, 17, rgbStr(wl[0]));
    rect(g, 3, groundFloorY, W - 6, 15, '#5b8fc4');
    rect(g, 3, groundFloorY, W - 6, 4, '#8fc4ea');
    for (let x = 6; x < W - 6; x += 9) { px(g, x, groundFloorY + 1, '#e0f2fb'); px(g, x + 1, groundFloorY + 1, '#e0f2fb'); px(g, x, groundFloorY + 2, '#e0f2fb'); }
    // marchandises dans la vitrine
    for (let x = 5; x < W - 6; x += 3) rect(g, x, groundFloorY + 10, 2, 3, ['#f2c43a', '#e05a9a', '#4caf50', '#f4f1ea', '#e8762c'][Math.floor(R() * 5)]);
    rect(g, doorX + 1, groundFloorY + 1, 8, 14, '#3a3d46');
    rect(g, doorX + 2, groundFloorY + 2, 6, 6, '#8fc4ea');
    // auvent à rayures festonné
    const ac = b.awning || '#d8352a';
    for (let x = 0; x < W; x++) {
      const c = Math.floor(x / 4) % 2 ? '#f4f1ea' : ac;
      rect(g, x, groundFloorY - 6, 1, 5, c);
      if (x % 4 !== 3) px(g, x, groundFloorY - 1, c);
    }
    rect(g, 0, groundFloorY - 7, W, 1, rgbStr(ramp(ac)[0]));
  } else {
    // porte
    const dc = b.kind === 'mairie' ? '#5a3a22' : ['#7a4a2a', '#2f6fd6', '#b8452f', '#3f7a4a', '#3a3d46'][Math.floor(R() * 5)];
    rect(g, doorX - 1, groundFloorY - 1, 12, 17, rgbStr(wl[0]));
    rect(g, doorX, groundFloorY, 10, 15, dc);
    rect(g, doorX + 1, groundFloorY + 1, 8, 13, rgbStr(ramp(dc)[3]));
    rect(g, doorX + 2, groundFloorY + 2, 6, 11, dc);
    px(g, doorX + 7, groundFloorY + 8, '#f2c43a');
    rect(g, doorX - 2, H - 3, 14, 3, '#b3ad9f');
  }
  if (b.columns) {
    for (let x = 4; x < W - 4; x += 14) {
      if (Math.abs(x - W / 2) < 10) continue;
      rect(g, x, wallTop + 4, 5, b.wallH - 7, '#f8f2e2'); rect(g, x + 4, wallTop + 4, 1, b.wallH - 7, '#d9cdb0'); rect(g, x - 1, wallTop + 3, 7, 2, '#e0d4b6');
    }
  }
  if (b.clock) {
    const cx = Math.floor(W / 2), cy = wallTop + 9;
    g.fillStyle = '#f4f1ea'; g.beginPath(); g.arc(cx, cy, 5, 0, Math.PI * 2); g.fill();
    rect(g, cx, cy - 4, 1, 4, '#1d1d22'); rect(g, cx, cy, 3, 1, '#1d1d22');
  }
  // ----- Enseigne -----
  if (b.sign) {
    const tw = textWidth(b.sign);
    const sw = tw + 6, sh = 9;
    const sx = Math.floor((W - sw) / 2);
    const sy = isShop ? groundFloorY - 16 : (b.clock ? wallTop + 16 : wallTop + 4);
    const sc = b.kind === 'police' ? '#1f3d8a' : b.kind === 'pompiers' ? '#f4f1ea' : b.kind === 'hopital' ? '#d8352a' : '#2a2a33';
    rect(g, sx, sy, sw, sh, sc);
    rect(g, sx, sy + sh, sw, 1, 'rgba(0,0,0,.35)');
    drawPixelText(g, b.sign, sx + 3, sy + 2, b.kind === 'pompiers' ? '#c8402f' : '#f8f2e2');
  }
  // ----- Toit -----
  const roofH = wallTop;
  const rc = ramp(b.roofColor || '#b8452f');
  if (b.roof === 'pitched') {
    // pan avant vu du dessus 3/4 : rangées de tuiles, faîtage en haut
    const ridge = Math.round(roofH * 0.3);
    for (let y = 0; y < roofH; y++) {
      const front = y >= ridge;
      const c = front ? rc[2] : rc[1];
      rect(g, 0, y, W, 1, rgbStr(c));
    }
    for (let y = ridge + 3; y < roofH; y += 4) {
      rect(g, 0, y, W, 1, rgbStr(rc[1]));
      for (let x = (y / 4) % 2 ? 2 : 6; x < W; x += 8) rect(g, x, y - 3, 1, 3, rgbStr(rc[1]));
    }
    for (let y = 2; y < ridge; y += 4) rect(g, 0, y, W, 1, rgbStr(rc[0]));
    rect(g, 0, ridge - 1, W, 2, rgbStr(rc[3]));
    rect(g, 0, roofH - 2, W, 2, rgbStr(rc[0]));
    rect(g, 0, 0, W, 1, rgbStr(rc[0])); rect(g, 0, 0, 1, roofH, rgbStr(rc[0])); rect(g, W - 1, 0, 1, roofH, rgbStr(rc[0]));
    if (b.chimney) { const cx = Math.floor(W * 0.72); rect(g, cx, 1, 6, ridge + 2, '#9a6a52'); rect(g, cx, 1, 6, 2, '#5a3a2e'); rect(g, cx + 5, 3, 1, ridge, '#7a4a3a'); }
    if (b.kind === 'mairie') {
      // fronton triangulaire
      const cx = Math.floor(W / 2);
      for (let i = 0; i < 12; i++) rect(g, cx - 24 + i * 2, roofH - 2 - i, 48 - i * 4, 1, '#f8f2e2');
      rect(g, cx - 1, roofH - 12, 3, 3, '#f2c43a');
    }
  } else {
    rect(g, 0, 0, W, roofH, rgbStr(rc[2]));
    rect(g, 0, 0, W, 3, rgbStr(rc[3])); rect(g, 0, 0, 3, roofH, rgbStr(rc[3]));
    rect(g, W - 3, 0, 3, roofH, rgbStr(rc[1])); rect(g, 0, roofH - 3, W, 3, rgbStr(rc[1]));
    rect(g, 0, roofH - 1, W, 1, rgbStr(rc[0])); rect(g, 0, 0, W, 1, rgbStr(rc[0]));
    for (let i = 0; i < 6; i++) px(g, 4 + Math.floor(R() * (W - 8)), 4 + Math.floor(R() * (roofH - 8)), rgbStr(rc[1]));
    // clims / aérations
    const n = 1 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const ax = 6 + Math.floor(R() * (W - 18)), ay = 5 + Math.floor(R() * Math.max(1, roofH - 16));
      rect(g, ax, ay, 9, 7, '#c9ced6'); rect(g, ax, ay + 6, 9, 1, '#7c8490'); rect(g, ax + 2, ay + 2, 5, 3, '#9aa0a8');
    }
    if (b.cross) {
      const cx = Math.floor(W / 2) - 7, cy = Math.floor(roofH / 2) - 7;
      g.fillStyle = '#f4f1ea'; g.beginPath(); g.arc(cx + 7, cy + 7, 9, 0, Math.PI * 2); g.fill();
      rect(g, cx + 5, cy + 1, 4, 12, '#d8352a'); rect(g, cx + 1, cy + 5, 12, 4, '#d8352a');
    }
    if (b.kind === 'police') { rect(g, Math.floor(W / 2) - 2, 4, 4, 3, '#4c7de0'); }
  }
  if (b.flag) {
    const fx = W - 10;
    rect(g, fx, 0, 1, 16, '#5a5a66');
    rect(g, fx + 1, 1, 3, 6, '#2f6fd6'); rect(g, fx + 4, 1, 3, 6, '#f4f1ea'); rect(g, fx + 7, 1, 3, 6, '#d8352a');
  }
  return cv;
}

// ---------- Décor ----------
function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function blob(g, cx, cy, r, colors) {
  // disque pixel ombré (lumière en haut à gauche)
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d = (x * x + y * y) / (r * r);
    if (d > 1) continue;
    const l = (-x - y) / r;
    const c = d > 0.82 ? colors[0] : l > 0.55 ? colors[3] : l > -0.35 ? colors[2] : colors[1];
    px(g, cx + x, cy + y, c);
  }
}
function propSprite(kind, R, p) {
  switch (kind) {
    case 'arbre': {
      const [c, g] = mk(30, 40);
      rect(g, 13, 26, 4, 12, '#7a4a2e'); rect(g, 16, 26, 1, 12, '#5a3420');
      const greens = [['#2f5a2a', '#3f7a35', '#55a044', '#7cc45c'], ['#2f5a3a', '#3a7a4a', '#4f9a5a', '#78c27a'], ['#4a5a20', '#6a7a2a', '#8aa03a', '#b0c860']][Math.floor(R() * 3)];
      blob(g, 15, 16, 12, greens);
      blob(g, 9, 19, 6, greens); blob(g, 21, 19, 6, greens);
      for (let i = 0; i < 8; i++) px(g, 6 + Math.floor(R() * 18), 8 + Math.floor(R() * 14), greens[3]);
      if (R() < 0.3) for (let i = 0; i < 5; i++) { const x = 7 + Math.floor(R() * 16), y = 9 + Math.floor(R() * 12); px(g, x, y, '#e8423a'); }
      p.ox = 15; p.oy = 38; return c;
    }
    case 'sapin': {
      const [c, g] = mk(22, 40);
      rect(g, 10, 32, 3, 6, '#6a3e24');
      for (let i = 0; i < 4; i++) {
        const y0 = 3 + i * 7, w = 4 + i * 3;
        for (let y = 0; y < 10; y++) {
          const ww = Math.round(w * (y / 10)) + 1;
          rect(g, 11 - ww, y0 + y, ww * 2, 1, y > 7 ? '#1f4a2e' : '#2f6a3e');
          px(g, 11 - ww, y0 + y, '#1a3a24'); px(g, 11 + ww - 1, y0 + y, '#1a3a24');
          if (y < 6) px(g, 11 - Math.floor(ww / 2), y0 + y, '#4f8a5a');
        }
      }
      p.ox = 11; p.oy = 38; return c;
    }
    case 'palmier': {
      const [c, g] = mk(30, 40);
      for (let y = 10; y < 38; y++) rect(g, 13 + Math.round(Math.sin(y / 9) * 2), y, 4, 1, y % 3 ? '#a8763e' : '#8a5a2e');
      for (const [dx, dy] of [[-1, 0], [1, 0], [-1, 1], [1, 1], [0, -1]]) for (let i = 0; i < 11; i++) { const x = 15 + dx * i, y = 10 + dy * i * 0.5 + (i * i) / 18; rect(g, x, y, 2, 2, i % 2 ? '#3f8a3a' : '#57a844'); }
      rect(g, 13, 9, 5, 4, '#6a4a2a');
      p.ox = 15; p.oy = 38; return c;
    }
    case 'buisson': {
      const [c, g] = mk(18, 14);
      const gr = ['#2f5a2a', '#3f7a35', '#55a044', '#7cc45c'];
      blob(g, 6, 7, 5, gr); blob(g, 11, 7, 6, gr);
      p.ox = 9; p.oy = 13; return c;
    }
    case 'lampe': {
      const [c, g] = mk(10, 36);
      rect(g, 4, 6, 2, 28, '#3a3d46'); rect(g, 5, 6, 1, 28, '#5a5e6a');
      rect(g, 2, 32, 6, 3, '#2a2c33');
      rect(g, 1, 1, 8, 6, '#2a2c33'); rect(g, 2, 3, 6, 3, '#ffe9a8'); rect(g, 3, 0, 4, 1, '#2a2c33');
      p.ox = 5; p.oy = 34; return c;
    }
    case 'banc': {
      const [c, g] = mk(22, 14);
      rect(g, 1, 2, 20, 3, '#8a5a32'); rect(g, 1, 2, 20, 1, '#b07a46');
      rect(g, 1, 7, 20, 3, '#9a6a3a'); rect(g, 1, 7, 20, 1, '#c08a52');
      rect(g, 3, 10, 2, 4, '#2a2c33'); rect(g, 17, 10, 2, 4, '#2a2c33'); rect(g, 3, 4, 1, 4, '#2a2c33'); rect(g, 18, 4, 1, 4, '#2a2c33');
      p.ox = 11; p.oy = 13; return c;
    }
    case 'poubelle': {
      const [c, g] = mk(10, 14);
      rect(g, 1, 2, 8, 11, '#3f7a4a'); rect(g, 1, 2, 2, 11, '#55a060'); rect(g, 0, 1, 10, 2, '#2f5a36'); rect(g, 3, 5, 4, 1, '#2f5a36');
      p.ox = 5; p.oy = 13; return c;
    }
    case 'borne': {
      const [c, g] = mk(10, 14);
      rect(g, 2, 3, 6, 10, '#d8352a'); rect(g, 2, 3, 2, 10, '#f06a5a'); rect(g, 1, 2, 8, 2, '#a8251a'); rect(g, 0, 6, 10, 2, '#a8251a'); rect(g, 3, 0, 4, 2, '#d8352a');
      p.ox = 5; p.oy = 13; return c;
    }
    case 'boiteLettres': {
      const [c, g] = mk(10, 18);
      rect(g, 4, 8, 2, 10, '#5a3a22'); rect(g, 1, 2, 8, 7, '#f2c43a'); rect(g, 1, 2, 8, 2, '#f8dc7a'); rect(g, 3, 5, 4, 1, '#8a6a1a');
      p.ox = 5; p.oy = 17; return c;
    }
    case 'velo': {
      const [c, g] = mk(18, 12);
      g.strokeStyle = '#2a2c33'; g.lineWidth = 1;
      for (const x of [4, 13]) { g.beginPath(); g.arc(x + 0.5, 7.5, 3.5, 0, 7); g.stroke(); }
      rect(g, 4, 4, 9, 1, '#d8352a'); rect(g, 8, 4, 1, 4, '#d8352a'); rect(g, 12, 2, 1, 3, '#2a2c33'); rect(g, 3, 3, 3, 1, '#2a2c33');
      p.ox = 9; p.oy = 11; return c;
    }
    case 'fontaine': {
      const [c, g] = mk(36, 30);
      g.fillStyle = '#b3ad9f'; g.beginPath(); g.ellipse(18, 19, 17, 10, 0, 0, 7); g.fill();
      g.fillStyle = '#8f8a80'; g.beginPath(); g.ellipse(18, 21, 17, 9, 0, 0, Math.PI); g.fill();
      g.fillStyle = '#4f9fe0'; g.beginPath(); g.ellipse(18, 18, 14, 7, 0, 0, 7); g.fill();
      g.fillStyle = '#7fc0ea'; g.beginPath(); g.ellipse(15, 16, 8, 3, 0, 0, 7); g.fill();
      rect(g, 16, 6, 4, 12, '#c9c3b6'); rect(g, 13, 6, 10, 2, '#b3ad9f');
      rect(g, 17, 1, 2, 5, '#cfeaf8'); px(g, 15, 3, '#cfeaf8'); px(g, 20, 3, '#cfeaf8'); px(g, 14, 5, '#cfeaf8'); px(g, 21, 5, '#cfeaf8');
      p.ox = 18; p.oy = 28; p.anim = 'fountain'; return c;
    }
    case 'kiosque': {
      const [c, g] = mk(46, 44);
      rect(g, 4, 22, 38, 18, '#f4f1ea');
      for (let x = 6; x < 42; x += 8) rect(g, x, 22, 2, 18, '#d9d4c8');
      rect(g, 2, 39, 42, 3, '#b3ad9f');
      for (let y = 0; y < 22; y++) { const w = Math.round(4 + y * 1.9); rect(g, 23 - w, y + 2, w * 2, 1, y % 3 ? '#3f7a4a' : '#2f5a36'); }
      rect(g, 21, 0, 4, 3, '#f2c43a');
      p.ox = 23; p.oy = 41; return c;
    }
    case 'toboggan': {
      const [c, g] = mk(30, 30);
      rect(g, 4, 6, 2, 22, '#d8352a'); rect(g, 10, 6, 2, 22, '#d8352a');
      for (let y = 9; y < 27; y += 4) rect(g, 4, y, 8, 1, '#d8352a');
      rect(g, 3, 4, 10, 3, '#f2c43a');
      for (let i = 0; i < 16; i++) rect(g, 12 + i, 6 + i * 1.3, 2, 3, '#2f6fd6');
      p.ox = 15; p.oy = 28; return c;
    }
    case 'balancoire': {
      const [c, g] = mk(40, 30);
      rect(g, 2, 2, 36, 2, '#7a4a2e'); rect(g, 2, 2, 2, 27, '#7a4a2e'); rect(g, 36, 2, 2, 27, '#7a4a2e');
      for (const x of [10, 26]) { rect(g, x, 4, 1, 16, '#9aa0a8'); rect(g, x + 4, 4, 1, 16, '#9aa0a8'); rect(g, x - 1, 20, 7, 2, '#d8352a'); }
      p.ox = 20; p.oy = 28; return c;
    }
    case 'bac': {
      const [c, g] = mk(36, 24);
      rect(g, 0, 4, 36, 20, '#9a6a3a'); rect(g, 2, 6, 32, 16, '#efd9a0');
      for (let i = 0; i < 20; i++) px(g, 2 + Math.floor(R() * 32), 6 + Math.floor(R() * 16), '#e3c98a');
      rect(g, 8, 12, 5, 3, '#d8352a'); rect(g, 22, 14, 4, 4, '#2f6fd6');
      p.ox = 18; p.oy = 23; return c;
    }
    case 'statue': {
      const [c, g] = mk(20, 36);
      rect(g, 2, 26, 16, 9, '#b3ad9f'); rect(g, 2, 26, 16, 2, '#d0cbbf');
      blob(g, 10, 7, 5, ['#6a6a3a', '#9a8a3a', '#c8a83a', '#f0d27a']);
      rect(g, 6, 12, 8, 9, '#c8a83a'); rect(g, 6, 12, 2, 9, '#f0d27a'); rect(g, 7, 21, 6, 5, '#9a8a3a');
      p.ox = 10; p.oy = 34; return c;
    }
    case 'etal': {
      const [c, g] = mk(34, 28);
      const col = p.color || '#d8352a';
      for (let x = 0; x < 34; x++) rect(g, x, 0, 1, 8, Math.floor(x / 4) % 2 ? '#f4f1ea' : col);
      rect(g, 2, 8, 1, 14, '#7a4a2e'); rect(g, 31, 8, 1, 14, '#7a4a2e');
      rect(g, 1, 16, 32, 8, '#9a6a3a'); rect(g, 1, 16, 32, 2, '#c08a52');
      for (let x = 3; x < 31; x += 3) blob(g, x + 1, 15, 1, ['#2a2a2a', ['#d8352a', '#f2c43a', '#4caf50', '#e8762c'][Math.floor(R() * 4)], ['#d8352a', '#f2c43a', '#4caf50', '#e8762c'][Math.floor(R() * 4)], '#fff']);
      p.ox = 17; p.oy = 26; return c;
    }
    case 'marelle': {
      const [c, g] = mk(16, 40);
      g.strokeStyle = '#f4f1ea';
      for (let i = 0; i < 4; i++) g.strokeRect(4.5, 2.5 + i * 9, 8, 8);
      p.ox = 8; p.oy = 38; p.flat = true; return c;
    }
    case 'panier': {
      const [c, g] = mk(16, 40);
      rect(g, 7, 10, 2, 28, '#5a5e6a'); rect(g, 2, 2, 12, 9, '#f4f1ea'); rect(g, 5, 5, 6, 4, '#d8352a'); rect(g, 5, 10, 6, 2, '#e8762c');
      p.ox = 8; p.oy = 38; return c;
    }
    case 'parasol': {
      const [c, g] = mk(30, 34);
      rect(g, 14, 10, 2, 22, '#f4f1ea');
      const col = ['#d8352a', '#2f6fd6', '#f2c43a', '#4caf50'][Math.floor(R() * 4)];
      for (let y = 0; y < 10; y++) { const w = 3 + y * 1.3; for (let x = -w; x < w; x++) px(g, 15 + Math.round(x), 2 + y, Math.floor((x + 15) / 4) % 2 ? '#f4f1ea' : col); }
      p.ox = 15; p.oy = 32; return c;
    }
    case 'serviette': {
      const [c, g] = mk(14, 22);
      const col = ['#e05a9a', '#2f6fd6', '#f2c43a', '#4caf50'][Math.floor(R() * 4)];
      rect(g, 1, 1, 12, 20, col); for (let y = 3; y < 20; y += 4) rect(g, 1, y, 12, 1, '#f4f1ea');
      p.ox = 7; p.oy = 20; p.flat = true; return c;
    }
    case 'chateau': {
      const [c, g] = mk(18, 16);
      rect(g, 2, 6, 14, 9, '#e3c98a'); rect(g, 2, 6, 14, 2, '#f8e7ba');
      for (const x of [2, 7, 12]) rect(g, x, 3, 4, 4, '#d9bd7a');
      rect(g, 8, 10, 2, 5, '#b89a5a');
      p.ox = 9; p.oy = 15; return c;
    }
    case 'camionPompier': return vehicleSprite(p, '#d8352a', 60, 'pompier');
    case 'voiturePolice': return vehicleSprite(p, '#f4f1ea', 40, 'police');
    case 'ambulance': return vehicleSprite(p, '#f4f1ea', 44, 'ambulance');
    default: {
      const [c, g] = mk(8, 8); rect(g, 0, 0, 8, 8, '#f0f'); p.ox = 4; p.oy = 8; return c;
    }
  }
}

function vehicleSprite(p, color, len, kind) {
  const H = 30;
  const [c, g] = mk(len, H);
  const rc = ramp(color);
  // ombre
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(2, H - 5, len - 2, 4);
  rect(g, 1, 8, len - 2, 17, rgbStr(rc[2]));
  rect(g, 1, 8, len - 2, 3, rgbStr(rc[3]));
  rect(g, 1, 22, len - 2, 3, rgbStr(rc[1]));
  rect(g, 0, 8, 1, 17, rgbStr(rc[0])); rect(g, len - 1, 8, 1, 17, rgbStr(rc[0])); rect(g, 1, 7, len - 2, 1, rgbStr(rc[0])); rect(g, 1, 25, len - 2, 1, rgbStr(rc[0]));
  // cabine / vitres
  rect(g, len - 16, 3, 13, 6, rgbStr(rc[2])); rect(g, len - 15, 4, 11, 4, '#8fc4ea'); px(g, len - 14, 4, '#e0f2fb');
  rect(g, len - 14, 12, 9, 6, '#6aa8d8'); rect(g, len - 14, 12, 9, 1, '#b0dcf4');
  for (const x of [8, len - 10]) { rect(g, x - 3, 21, 8, 6, '#1d1d22'); rect(g, x - 1, 23, 4, 2, '#9aa0a8'); }
  if (kind === 'pompier') {
    rect(g, 4, 2, len - 24, 3, '#c9ced6'); for (let x = 6; x < len - 22; x += 4) rect(g, x, 2, 1, 3, '#7c8490');
    rect(g, 3, 13, len - 22, 6, '#f4f1ea'); rect(g, 3, 15, len - 22, 2, '#d8352a');
    rect(g, len - 12, 1, 4, 2, '#4c7de0');
  } else if (kind === 'police') {
    rect(g, 2, 14, len - 18, 4, '#1f3d8a'); drawPixelText(g, 'POLICE', 3, 15 - 1, '#f4f1ea');
    rect(g, len - 11, 1, 2, 2, '#4c7de0'); rect(g, len - 9, 1, 2, 2, '#d8352a');
  } else if (kind === 'ambulance') {
    rect(g, 4, 11, len - 22, 2, '#d8352a'); rect(g, 10, 13, 6, 8, '#d8352a'); rect(g, 8, 15, 10, 4, '#d8352a');
    rect(g, len - 11, 1, 3, 2, '#4c7de0');
  }
  p.ox = len / 2; p.oy = H - 2; return c;
}

function carSprite(color, horiz) {
  const rc = ramp(color);
  if (horiz) {
    const [c, g] = mk(30, 20);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(2, 15, 28, 4);
    rect(g, 1, 6, 28, 10, rgbStr(rc[2])); rect(g, 1, 6, 28, 2, rgbStr(rc[3])); rect(g, 1, 14, 28, 2, rgbStr(rc[1]));
    rect(g, 7, 1, 15, 7, rgbStr(rc[2])); rect(g, 8, 2, 6, 4, '#8fc4ea'); rect(g, 15, 2, 6, 4, '#8fc4ea'); px(g, 9, 2, '#e0f2fb');
    rect(g, 0, 6, 1, 10, rgbStr(rc[0])); rect(g, 29, 6, 1, 10, rgbStr(rc[0])); rect(g, 1, 16, 28, 1, rgbStr(rc[0])); rect(g, 7, 0, 15, 1, rgbStr(rc[0]));
    for (const x of [6, 23]) { rect(g, x - 3, 14, 7, 5, '#1d1d22'); rect(g, x - 1, 15, 3, 2, '#9aa0a8'); }
    rect(g, 27, 9, 2, 2, '#fff3b0'); rect(g, 1, 9, 1, 2, '#d8352a');
    return c;
  }
  const [c, g] = mk(16, 30);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(2, 4, 14, 26);
  rect(g, 1, 2, 14, 26, rgbStr(rc[2])); rect(g, 1, 2, 3, 26, rgbStr(rc[3])); rect(g, 12, 2, 3, 26, rgbStr(rc[1]));
  rect(g, 3, 7, 10, 5, '#8fc4ea'); rect(g, 3, 19, 10, 3, '#6aa8d8'); rect(g, 3, 12, 10, 7, rgbStr(rc[3]));
  rect(g, 0, 2, 1, 26, rgbStr(rc[0])); rect(g, 15, 2, 1, 26, rgbStr(rc[0])); rect(g, 1, 1, 14, 1, rgbStr(rc[0])); rect(g, 1, 28, 14, 1, rgbStr(rc[0]));
  rect(g, 3, 2, 2, 1, '#fff3b0'); rect(g, 11, 2, 2, 1, '#fff3b0');
  return c;
}

export function isWalkableType(t) { return WALKABLE.has(t); }

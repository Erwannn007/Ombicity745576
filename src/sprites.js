// Sprites de la ville dans le style « Brainless » : sol isométrique 2:1 texturé en 4 tons, bâtiments et
// décor en volumes éclairés en haut à gauche, contour sel-out, grain. Tout est généré par code.
// Coordonnées monde : u (= x des tuiles, vers le bas à droite), v (= y, vers le bas à gauche), z (haut).
// 16 unités = 1 tuile. Écran : sx = u - v, sy = (u + v) / 2 - z.

import { renderModel, ramp, hash, makeBuffer, outlineBuffer, hex } from './raster.js';
import { box, convex, roof, cylinder, capsule, ellipsoid, renderSolids } from './solids.js';
import { rampOf } from './color.js';
import { glyphMask } from './pixfont.js';

// ---------- Palettes (guide de style) ----------
export const P = {
  grass: ramp('#4b8a35', '#5c9e3f', '#73b84d', '#8fd162'),
  sand: ramp('#c9b06c', '#dfc98a', '#ecdca2', '#f6ebbf'),
  sandSide: ramp('#8a7440', '#a88d52', '#c4a866', '#d9c07e'),
  stoneFloor: ramp('#6f747f', '#878c96', '#9ea3ac', '#b8bcc4'),
  path: ramp('#7a5a3a', '#94704a', '#ab875a', '#c29e6e'),
  cobble: ramp('#5f5a52', '#7f786c', '#9d9586', '#bdb4a2'),
  asphalt: ramp('#34373f', '#43474f', '#50545d', '#5f636c'),
  water: ramp('#1f4f86', '#2a66a6', '#3f86c6', '#8cc6ee'),
  deep: ramp('#163a6a', '#1d4b82', '#2c64a3', '#6fa9dc'),
  earth: ramp('#4a2f1c', '#62402a', '#7a5233', '#8e6440'),
  bark: ramp('#2e1c10', '#553620', '#7a5233', '#9a6d45'),
  leaf: ramp('#1d4728', '#2d6a33', '#4a923d', '#7dc257'),
  leafB: ramp('#183d24', '#255a2d', '#3b7c37', '#62a64c'),
  pine: ramp('#123327', '#1c4c35', '#2a6843', '#448a52'),
  bush: ramp('#1a4424', '#28622f', '#3f8a3a', '#69b14f'),
  palm: ramp('#1f4a22', '#2f6e2c', '#4c9a3a', '#7cc455'),
  plaster: ramp('#8f7f62', '#c2b08a', '#e3d4ae', '#f6ecd0'),
  wood: ramp('#3d2614', '#5e3d22', '#86593a', '#a87a52'),
  stone: ramp('#3f434b', '#5e636e', '#808590', '#a7acb5'),
  brick: ramp('#5a2418', '#84392a', '#a8513a', '#c46e52'),
  door: ramp('#24160c', '#3b2414', '#5a3a20', '#7a5233'),
  inside: ramp('#0c0806', '#17100b', '#221810', '#2e2116'),
  metal: ramp('#23262e', '#3a3f4a', '#5a606e', '#8a91a0'),
  iron: ramp('#2a2e36', '#5a606e', '#9aa2b2', '#dfe5ee'),
  red: ramp('#5e0c1c', '#981c30', '#c83444', '#ec5a5e'),
  cream: ramp('#9c917a', '#cfc4a8', '#ece2c8', '#fffaea'),
  gold: ramp('#6b4a10', '#b0851e', '#e0b23a', '#ffe07a'),
  tire: ramp('#0e0e12', '#18181e', '#26262e', '#3a3a44'),
  green: ramp('#1c3a26', '#2a5636', '#3c7448', '#5a9462'),
  blue: ramp('#18284a', '#24406e', '#355a94', '#5078b4'),
  white: ramp('#7a8296', '#b4bccc', '#dfe4ee', '#ffffff'),
  yellow: ramp('#6e5410', '#b8901c', '#eec43a', '#fff07a'),
};
const GLASS = hex('#1b2438'), GLASS2 = hex('#2b3a58'), GLINT = hex('#9fb6d8');
const LAMP = hex('#ffe9a8');
const clamp3 = (s) => (s < 0 ? 0 : s > 3 ? 3 : s);

// ---------- Sol ----------
// Rend tout le sol de la carte en un seul tampon (pixel par pixel, en coordonnées monde).
export function renderGround(W, T, CELL) {
  const w = W.w, h = W.h, M = 8, SIDE = 30;
  const cw = (w + h) * 16 + 2 * M, ch = (w + h) * 8 + SIDE + 2 * M;
  const ox = h * 16 + M, oy = M;
  const data = new Uint8ClampedArray(cw * ch * 4);
  const UW = w * 16, VH = h * 16;
  const isRoad = (t) => t === T.ROAD || t === T.CROSS;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const X = x + 0.5 - ox, Y = y + 0.5 - oy;
      let u = Y + X / 2, v = Y - X / 2;
      let col = null;
      if (u >= 0 && v >= 0 && u < UW && v < VH) col = groundColor(W, T, CELL, u, v, x, y, isRoad);
      else if (u > 0 && v > 0) {
        // flancs du « diorama » sous les bords avant de la carte
        for (let d = 1; d <= SIDE; d++) {
          const u2 = u - d, v2 = v - d; // remonter de d pixels = reculer de d en u et en v
          if (u2 >= 0 && v2 >= 0 && u2 < UW && v2 < VH) {
            const right = u >= UW && (v < VH || u - UW > v - VH);
            const t = W.t(Math.floor(u2 / 16), Math.floor(v2 / 16));
            const r = hash(x, y, 77);
            let s = right ? 1 : 2;
            if (d % 8 === 0) s--;
            if (r < 0.12) s--; else if (r > 0.94) s++;
            let rmp = P.earth;
            if (t === T.WATER) rmp = d < 3 ? P.water : P.deep, s = right ? 0 : 1;
            else if (t === T.SAND) rmp = P.sandSide;
            else if ((t === T.GRASS || t === T.FLOWERS || t === T.LOT) && (d <= 2 || (d === 3 && hash(x, 0, 5) < 0.5))) rmp = P.grass;
            else if (d <= 2) rmp = P.stoneFloor;
            col = rmp[clamp3(s)];
            break;
          }
        }
      }
      if (!col) continue;
      const o = (y * cw + x) * 4;
      data[o] = col[0]; data[o + 1] = col[1]; data[o + 2] = col[2]; data[o + 3] = 255;
    }
  }
  return { w: cw, h: ch, data, ox, oy };
}

const FLOWER_COLS = ['#fff3a0', '#ffffff', '#ff9ec0', '#e85a5a', '#9ec8ff', '#d7a0f0'].map(hex);

function groundColor(W, T, CELL, u, v, x, y, isRoad) {
  const tx = Math.floor(u / 16), ty = Math.floor(v / 16), lu = u - tx * 16, lv = v - ty * 16;
  const t = W.t(tx, ty);
  const h = hash(x, y, 11);
  const grassy = () => {
    let s = 1;
    if (h < 0.13) s = 0; else if (h > 0.88) s = 2;
    if (h > 0.975) s = 3;
    return P.grass[s];
  };
  switch (t) {
    case T.GRASS: case T.LOT: return grassy();
    case T.FLOWERS: {
      const cu = Math.floor(u / 4), cv = Math.floor(v / 4);
      const k = hash(cu, cv, 31);
      if (k < 0.4) {
        const du = u - (cu * 4 + 2), dv = v - (cv * 4 + 2);
        if (du * du + dv * dv < 1.1) return FLOWER_COLS[Math.floor(hash(cu, cv, 32) * FLOWER_COLS.length)];
        if (Math.abs(du) < 0.6 && dv > 0.9 && dv < 2) return P.grass[0];
      }
      return grassy();
    }
    case T.ROAD: case T.CROSS: {
      const roadV = tx % CELL < 2, roadH = ty % CELL < 2;
      let s = 1;
      if (h < 0.16) s = 0; else if (h > 0.9) s = 2;
      if (t === T.CROSS) {
        if (roadV && !roadH && Math.floor(u / 3) % 2 === 0 && lv > 2 && lv < 14) return P.white[h < 0.1 ? 1 : 2];
        if (roadH && !roadV && Math.floor(v / 3) % 2 === 0 && lu > 2 && lu < 14) return P.white[h < 0.1 ? 1 : 2];
      } else {
        if (roadV && !roadH && Math.abs(u - (Math.floor(tx / CELL) * CELL + 1) * 16) < 0.8 && Math.floor(v / 8) % 2 === 0) return P.yellow[2];
        if (roadH && !roadV && Math.abs(v - (Math.floor(ty / CELL) * CELL + 1) * 16) < 0.8 && Math.floor(u / 8) % 2 === 0) return P.yellow[2];
      }
      // ombre portée par la bordure du trottoir
      if ((lu < 1.4 && W.t(tx - 1, ty) === T.WALK) || (lv < 1.4 && W.t(tx, ty - 1) === T.WALK)) s = 0;
      return P.asphalt[s];
    }
    case T.WALK: {
      // bordure claire côté route
      if ((lu > 14.6 && isRoad(W.t(tx + 1, ty))) || (lv > 14.6 && isRoad(W.t(tx, ty + 1)))) return P.stoneFloor[3];
      if ((lu < 1.2 && isRoad(W.t(tx - 1, ty))) || (lv < 1.2 && isRoad(W.t(tx, ty - 1)))) return P.stoneFloor[1];
      let s = 2;
      if (lu % 8 < 0.8 || lv % 8 < 0.8) s = 1;
      else if (h < 0.1) s = 1; else if (h > 0.95) s = 3;
      return P.stoneFloor[s];
    }
    case T.PLAZA: {
      const row = Math.floor(v / 4), off = row % 2 ? 3 : 0, cell = Math.floor((u + off) / 6);
      let s = hash(cell, row, 3) < 0.3 ? 1 : 2;
      if (v % 4 < 0.75 || (u + off) % 6 < 0.75) s = 0;
      else if (h > 0.95) s = 3; else if (h < 0.06) s--;
      return P.cobble[clamp3(s)];
    }
    case T.PATH: {
      let s = 1;
      if (h < 0.15) s = 0; else if (h > 0.85) s = 2;
      if (h > 0.975) s = 3;
      return P.path[s];
    }
    case T.SAND: {
      let s = 2;
      if (h < 0.12) s = 1; else if (h > 0.93) s = 3;
      if (W.t(tx, ty + 1) === T.WATER && lv > 12) s = Math.max(0, s - 1); // sable mouillé
      return P.sand[s];
    }
    case T.WATER: return waterColor(W, T, tx, ty, lu, lv, h, 0);
  }
  return grassy();
}

export function waterColor(W, T, tx, ty, lu, lv, h, f) {
  // écume sur les berges
  const near = (dx, dy) => W.t(tx + dx, ty + dy) !== T.WATER && tx + dx >= 0 && ty + dy >= 0 && tx + dx < W.w && ty + dy < W.h;
  const edge = (near(0, -1) && lv < 1.6) || (near(-1, 0) && lu < 1.6) || (near(1, 0) && lu > 14.4) || (near(0, 1) && lv > 14.4);
  if (edge) return h < 0.3 ? P.water[3] : [234, 247, 255];
  const deep = ty > W.h - 4;
  const rmp = deep ? P.deep : P.water;
  let s = 1;
  if (h < 0.1) s = 0; else if (h > 0.9) s = 2;
  return rmp[s];
}

// ---------- Bâtiments ----------
// Renvoie { img, glow } (tampons recadrés, ancre = coin (0, 0) du terrain du bâtiment).
export function buildingSprite(b, R) {
  const W = b.w * 16, D = b.d * 16, H = b.wallH;
  const wall = b.style === 'brick' ? brickRamp(b.color) : rampOf(b.color);
  const roofR = rampOf(b.roofColor);
  const pitched = b.roof === 'pitched';
  const axis = W >= D ? 'u' : 'v';
  const rh = pitched ? Math.round(Math.min(W, D) / 2 * 0.72) : 0;
  const isShop = b.kind === 'shop' || b.kind === 'atelier';
  const shutter = b.kind === 'maison' && R() < 0.6 ? rampOf(['#3c7448', '#355a94', '#a8513a', '#7a5233'][Math.floor(R() * 4)]) : null;
  const doorR = rampOf(b.kind === 'mairie' ? '#5a3a20' : ['#6b4426', '#355a94', '#a8513a', '#3c7448', '#3a3f4a'][Math.floor(R() * 5)]);
  const sign = b.sign ? glyphMask(b.sign) : null;
  const signBoard = rampOf(b.kind === 'police' ? '#24407e' : b.kind === 'pompiers' ? '#ece2c8' : b.kind === 'hopital' ? '#c83444' : b.kind === 'atelier' ? '#6a4488' : '#2c2c36');
  const signInk = b.kind === 'pompiers' ? P.red[2] : P.cream[3];
  const awn = b.awning ? rampOf(b.awning) : null;
  const FLOOR = 20, BASE = 4;

  // Matière des murs : q.face 'l' = façade avant (+v, à gauche), 'r' = côté (+u, à droite), 't' = dessus.
  const wallMat = (q) => {
    if (q.face === 't') return roofR[clamp3(hash(Math.floor(q.u / 2), Math.floor(q.v / 2), 4) < 0.25 ? 1 : 2)];
    const front = q.face === 'l';
    const a = front ? q.u : q.v, L = front ? W : D, z = q.z;
    if (z < 2.2) return P.stone[clamp3(q.shade - 1)]; // soubassement
    const fl = Math.floor((z - BASE) / FLOOR), zz = z - BASE - fl * FLOOR;
    const ground = fl === 0;
    // enseigne au-dessus du rez-de-chaussée, sur la façade
    if (front && sign && z > 16.5 && z < 24.5 && fl <= 1) {
      const x0 = L / 2 - sign.w / 2;
      if (a > x0 - 2 && a < x0 + sign.w + 2) {
        const gx = Math.floor(a - x0), gy = Math.floor(23.5 - z);
        if (sign.at(gx, gy)) return signInk;
        return signBoard[clamp3(q.shade - (z < 17.5 || z > 23.5 ? 1 : 0))];
      }
    }
    if (b.stripe && z > H - 9 && z < H - 5) return rampOf(b.stripe)[q.shade];
    if (b.cross && front && Math.abs(a - L / 2) < 6 && z > H - 15 && z < H - 3) {
      const dx = Math.abs(a - L / 2), dz = Math.abs(z - (H - 9));
      if ((dx < 1.6 && dz < 5) || (dz < 1.6 && dx < 5)) return P.red[clamp3(q.shade + 1)];
      return P.white[clamp3(q.shade)];
    }
    if (b.clock && front && Math.hypot(a - L / 2, z - (H - 8)) < 5) {
      const d = Math.hypot(a - L / 2, z - (H - 8));
      if (d > 4) return P.gold[clamp3(q.shade)];
      const dx = a - L / 2, dz = z - (H - 8);
      if ((Math.abs(dx) < 0.6 && dz > 0 && dz < 3.5) || (Math.abs(dz) < 0.6 && dx > 0 && dx < 2.5)) return P.inside[0];
      return P.cream[3];
    }
    // portes et vitrines du rez-de-chaussée
    if (front && ground) {
      const dc = Math.abs(a - L / 2);
      if (b.garages) {
        const n = b.garages, gw = L / n;
        const k = Math.floor(a / gw), ga = a - k * gw;
        if (ga > 3 && ga < gw - 3 && zz < 15) return P.red[clamp3((Math.floor(z) % 3 === 0 ? 0 : 2) + (q.shade > 1 ? 0 : -1))];
      }
      if (dc < 4 && z < 17) {
        if (dc > 3.2 || z > 16.2) return P.cream[clamp3(q.shade)];
        if (Math.abs(dc - 1.8) < 0.4 && Math.abs(z - 9) < 0.6) return P.gold[3];
        return isShop ? (z > 9 ? (q.glow = 1, GLASS2) : doorR[q.shade]) : doorR[clamp3(q.shade - (dc < 0.5 ? 1 : 0))];
      }
      if (isShop && zz > 2 && zz < 13 && dc > 5) {
        const cell = a % 16;
        if (cell < 1.2 || zz < 3.2 || zz > 12) return P.cream[clamp3(q.shade)];
        q.glow = 1;
        return (cell + zz) % 9 < 1.2 ? GLINT : GLASS;
      }
    }
    // fenêtres
    if (zz > 6 && zz < 16 && !(ground && (isShop || b.garages))) {
      const cell = a % 16, ci = Math.floor(a / 16);
      const isDoorCol = front && ground && Math.abs(a - L / 2) < 7;
      if (cell > 4 && cell < 12 && !isDoorCol && a > 4 && a < L - 4) {
        if (cell < 5.2 || cell > 10.8 || zz < 7.2 || zz > 14.8) return P.cream[clamp3(q.shade)];
        if (Math.abs(cell - 8) < 0.45) return P.cream[clamp3(q.shade - 1)];
        q.glow = hash(ci, fl, b.x * 7 + b.y) < 0.75 ? 1 : 0;
        return cell - 5 + (zz - 7) < 2.2 ? GLINT : (zz > 12 ? GLASS2 : GLASS);
      }
      if (shutter && ((cell > 2.4 && cell < 4.6) || (cell > 11.4 && cell < 13.6)) && !isDoorCol && zz > 6.6 && zz < 15.4 && a > 2 && a < L - 2) {
        return shutter[clamp3(q.shade - (Math.floor(zz) % 2 ? 0 : 1))];
      }
    }
    // texture du mur
    let s = q.shade;
    if (b.style === 'brick') {
      const row = Math.floor(z / 3), off = row % 2 ? 4 : 0;
      if (z % 3 < 0.6 || (a + off) % 8 < 0.6) s--;
      else if (hash(Math.floor((a + off) / 8), row, 9) < 0.2) s--;
    } else if (b.style === 'siding') {
      if (z % 4 < 0.7) s--;
    } else if (b.style === 'stone') {
      const row = Math.floor(z / 5), off = row % 2 ? 5 : 0;
      if (z % 5 < 0.7 || (a + off) % 10 < 0.7) s--;
    }
    if (zz > 18.6 && !ground) s--; // ligne d'étage
    return wall[clamp3(s)];
  };

  const prims = [];
  prims.push(box(0, W, 0, D, 0, H, wall, wallMat));
  if (pitched) {
    const ov = 2.5;
    const roofMat = (q) => {
      const n = q.n;
      if (n[2] === 0 && (axis === 'u' ? Math.abs(n[0]) > 0.9 : Math.abs(n[1]) > 0.9)) {
        // pignon : le mur continue jusqu'au faîte
        const r2 = wallMat(q);
        return r2;
      }
      if (n[2] === 0) return roofR[0];
      const d = axis === 'u' ? Math.abs(q.v - D / 2) : Math.abs(q.u - W / 2);
      const along = axis === 'u' ? q.u : q.v;
      const row = Math.floor(d / 3);
      let s = q.shade;
      if (d % 3 < 0.8) s--;
      else if ((along + row * 2) % 5 < 0.6) s--;
      if (hash(Math.floor(along / 2), row, 3) < 0.1) s--;
      if (d < 1.2) s = Math.min(s, 1); // faîtage
      return roofR[clamp3(s)];
    };
    if (axis === 'u') prims.push(roof(0, W, -ov, D + ov, H - 2, H + rh, 'u', roofR, roofMat));
    else prims.push(roof(-ov, W + ov, 0, D, H - 2, H + rh, 'v', roofR, roofMat));
    if (b.chimney) {
      const cu = W * (0.25 + R() * 0.5), cv = D * 0.35;
      prims.push(box(cu - 3, cu + 3, cv - 3, cv + 3, H, H + rh + 6, P.brick, (q) => (q.face === 't' ? 0 : (q.z % 3 < 0.6 ? clamp3(q.shade - 1) : q.shade))));
    }
  } else {
    // toit plat : acrotère tout autour, gravier dessus
    const pr = rampOf(b.color);
    prims.push(box(0, W, 0, 2, H, H + 3, pr), box(0, W, D - 2, D, H, H + 3, pr), box(0, 2, 0, D, H, H + 3, pr), box(W - 2, W, 0, D, H, H + 3, pr));
    if (b.kind === 'immeuble' || b.kind === 'hopital') prims.push(box(W * 0.6, W * 0.6 + 10, D * 0.3, D * 0.3 + 8, H, H + 6, P.metal, (q) => (q.face !== 't' && q.z % 2 < 0.7 ? clamp3(q.shade - 1) : q.shade)));
  }
  if (awn) {
    // auvent rayé qui sort de la façade
    const z1 = 16, z0 = 11.5, depth = 7;
    const a0 = 2, a1 = W - 2;
    const k = (z1 - z0) / depth;
    prims.push(convex([[1, 0, 0, a1], [-1, 0, 0, -a0], [0, 1, 0, D + depth], [0, -1, 0, -D], [0, k, 1, z1 + k * D], [0, -k, -1, -(z1 - 1.5) - k * D]], awn,
      (q) => (Math.floor(q.u / 4) % 2 ? awn[clamp3(q.shade)] : P.cream[clamp3(q.shade)])));
  }
  if (b.columns) {
    for (let i = 0; i < 4; i++) {
      const cu = W * (0.2 + i * 0.2);
      prims.push(cylinder(cu, D + 4, 1.8, 0, 30, P.cream, (q) => (q.z > 28 ? 3 : q.shade)));
    }
    prims.push(box(W * 0.12, W * 0.88, D, D + 7, 30, 33, P.cream));
    prims.push(roof(W * 0.12, W * 0.88, D, D + 7, 33, 37, 'u', P.cream, (q) => (q.n[2] === 0 ? P.cream[2] : q.shade)));
  }
  if (b.flag) {
    const fu = W / 2, fv = D / 2, fz = H + rh;
    prims.push(cylinder(fu, fv, 0.7, fz - 2, fz + 18, P.iron));
    prims.push(box(fu + 0.5, fu + 9, fv - 0.5, fv + 0.5, fz + 11, fz + 18, P.blue, (q) => {
      const k = Math.floor((q.u - fu) / 3);
      return k <= 0 ? P.blue[clamp3(q.shade)] : k === 1 ? P.white[clamp3(q.shade)] : P.red[clamp3(q.shade)];
    }));
  }
  const maxZ = H + rh + 30;
  const Wc = W + D + 30, Hc = Math.ceil((W + D) / 2 + maxZ + 30);
  const OX = D + 15, OY = maxZ + 10;
  return renderSolids(prims, Wc, Hc, OX, OY);
}

function brickRamp(hexc) {
  // la brique garde la teinte choisie, plus sombre et chaude
  const r = rampOf(hexc);
  return r;
}

// ---------- Végétation (moteur des volumes ronds) ----------
const SWAY = 4;
const leafTex = (seed, ramp2) => (p) => {
  const r = hash(p.x, p.y, seed);
  let s = p.shade;
  if (r < 0.18) s--; else if (r > 0.92) s++;
  return clamp3(s);
};

function treeParts(kind, f, seed) {
  const sway = Math.sin(f / SWAY * Math.PI * 2);
  const sw = (z) => sway * 0.06 * Math.max(0, z - 10);
  const parts = [];
  if (kind === 'arbre') {
    const leaves = seed & 1 ? P.leaf : P.leafB;
    parts.push({ a: [0, 0, 0], b: [sw(16), 0, 17], r1: 3.4, r2: 2.4, ramp: P.bark, group: 1,
      tex: (p) => ((p.x + 1) % 3 === 0 && p.shade > 0 ? p.shade - 1 : p.shade) });
    parts.push({ a: [-2.5, 1, 0.5], r1: 2, ramp: P.bark, group: 1 });
    parts.push({ a: [2.5, -1, 0.5], r1: 2, ramp: P.bark, group: 1 });
    const blobs = [[0, 0, 25, 10], [-7, 2, 21, 7], [7, 1, 21, 7.5], [-2, -6, 27, 8], [4, 5, 28, 7], [-4, 2, 32, 6.5], [3, -2, 33, 6]];
    blobs.forEach(([x, y, z, r], i) => parts.push({ a: [x + sw(z), y, z], r1: r, ramp: leaves, group: 2 + (i > 3 ? 1 : 0), tex: leafTex(seed + i) }));
  } else if (kind === 'sapin') {
    const rnd = (k) => hash(k, seed, 41);
    const needles = (i, core) => (p) => {
      const r = hash(p.x, p.y, seed + i * 13);
      if (!core && r > 0.988 && p.t > 0.35 && p.ny > -0.2) return hex('#5a3a1e');
      let sh = p.shade;
      if (core) sh--; else if (p.t > 0.72) sh++;
      if (p.ny > 0.5) sh--;
      if (r < 0.17) sh--; else if (r > 0.95) sh++;
      return clamp3(sh);
    };
    parts.push({ a: [0, 0, 0], b: [sw(12), 0, 12], r1: 2.3, r2: 1.3, ramp: P.bark, group: 1 });
    for (const [x, y] of [[-2.8, 1.3], [2.6, -1.2], [0.8, 2.8]]) parts.push({ a: [x, y, 0.3], b: [0, 0, 2.6], r1: 1.25, r2: 1, ramp: P.bark, group: 1 });
    const tiers = [[9.5, 11, 8], [14.5, 9.3, 8], [19.5, 7.5, 7], [24.2, 5.7, 6], [28.5, 4, 5]];
    tiers.forEach(([z, R, n], i) => {
      const g = 2 + i;
      parts.push({ a: [sw(z - 1), 0, z - 1], b: [sw(z + 6), 0, z + 6], r1: R * 0.6, r2: 0.9, ramp: P.pine, group: g, tex: needles(i, true) });
      for (let k = 0; k < n; k++) {
        const a = (k / n + rnd(i * 17 + k) * 0.1 + i * 0.29) * Math.PI * 2, rr = R * (0.82 + rnd(i * 17 + k + 7) * 0.26);
        const ez = z - 2 - rnd(i * 31 + k) * 1.4, sz = z + 1.2;
        parts.push({ a: [sw(sz) + Math.cos(a) * 1.2, Math.sin(a) * 1.2, sz], b: [sw(ez) + Math.cos(a) * rr, Math.sin(a) * rr, ez], r1: 2.5 - i * 0.22, r2: 1.05, ramp: P.pine, group: g, tex: needles(i, false) });
      }
    });
    parts.push({ a: [sw(31), 0, 31], b: [sw(38), 0, 38], r1: 1.7, r2: 0.35, ramp: P.pine, group: 8, tex: needles(6, true) });
  } else if (kind === 'palmier') {
    // tronc courbe en anneaux, couronne de palmes qui retombent
    let prev = [0, 0, 0];
    for (let i = 1; i <= 6; i++) {
      const z = i * 5.2, x = Math.sin(i * 0.35) * 3 + sw(z) * 0.6;
      const pt = [x, 0, z];
      parts.push({ a: prev, b: pt, r1: 2.2 - i * 0.12, r2: 2.0 - i * 0.12, ramp: P.bark, group: 1, tex: (p) => (p.t > 0.75 ? clamp3(p.shade - 1) : p.shade) });
      prev = pt;
    }
    const top = prev;
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + 0.3, mid = [top[0] + Math.cos(a) * 6 + sw(34), top[1] + Math.sin(a) * 6, top[2] + 2.5];
      const end = [top[0] + Math.cos(a) * 11 + sw(34) * 1.4, top[1] + Math.sin(a) * 11, top[2] - 4];
      parts.push({ a: top, b: mid, r1: 1.6, r2: 1.9, ramp: P.palm, group: 2 + (k % 2), tex: leafTex(seed + k) });
      parts.push({ a: mid, b: end, r1: 1.9, r2: 0.6, ramp: P.palm, group: 2 + (k % 2), tex: leafTex(seed + k + 9) });
    }
    parts.push({ a: [top[0], top[1] + 1, top[2] - 1], r1: 1.3, ramp: P.bark, group: 4 });
    parts.push({ a: [top[0] + 1.2, top[1] - 0.6, top[2] - 1.4], r1: 1.2, ramp: P.bark, group: 4 });
  } else if (kind === 'buisson') {
    const s2 = Math.sin(f / SWAY * Math.PI * 2) * 0.3;
    for (const [x, y, z, r] of [[0, 0, 4.5, 5.5], [-4, 1.5, 3.5, 4], [4, -1, 3.8, 4.2]]) {
      parts.push({ a: [x + s2, y, z], r1: r, ramp: P.bush, group: 1, tex: (p) => {
        const h2 = hash(p.x, p.y, seed + 5);
        if (h2 < 0.06 && p.shade >= 2 && seed % 3 === 0) return hex('#d23a3a');
        return clamp3(p.shade + (h2 < 0.16 ? -1 : h2 > 0.94 ? 1 : 0));
      } });
    }
  }
  return parts;
}

// ---------- Décor (volumes droits) ----------
function propPrims(kind, p, R) {
  const pr = [];
  const c = (h2) => rampOf(h2);
  switch (kind) {
    case 'lampe':
      pr.push(cylinder(0, 0, 2.3, 0, 2, P.metal));
      pr.push(cylinder(0, 0, 0.9, 0, 31, P.green));
      pr.push({ ...box(-2.4, 2.4, -2.4, 2.4, 26, 31, P.cream, (q) => { q.glow = 1; return q.face === 't' ? P.green[2] : LAMP; }), smooth: true });
      pr.push(roof(-3.4, 3.4, -3.4, 3.4, 31, 34, 'u', P.green, null, true));
      break;
    case 'banc':
      pr.push(box(-7, -6, -2, 2, 0, 4, P.metal), box(6, 7, -2, 2, 0, 4, P.metal));
      pr.push(box(-8, 8, -2.5, 2.5, 4, 5.5, P.wood, (q) => (q.face === 't' && q.v % 2 < 0.6 ? 1 : q.shade)));
      pr.push(box(-8, 8, -3, -1.6, 5.5, 10, P.wood, (q) => (q.z % 2 < 0.6 ? 1 : q.shade)));
      break;
    case 'poubelle':
      pr.push(cylinder(0, 0, 3, 0, 8, P.green, (q) => (q.face !== 't' && Math.abs(q.z - 6) < 0.7 ? 1 : q.shade)));
      pr.push(cylinder(0, 0, 3.4, 8, 9, P.metal));
      break;
    case 'borne':
      pr.push(cylinder(0, 0, 2.2, 0, 7, P.red));
      pr.push(ellipsoid(0, 0, 7, 2.6, 2.6, 2, P.red, null, 7));
      pr.push(cylinder(0, 2.2, 1, 4, 5.6, P.iron));
      break;
    case 'boiteLettres':
      pr.push(box(-0.8, 0.8, -0.8, 0.8, 0, 9, P.wood));
      pr.push(box(-2.5, 2.5, -3.5, 3.5, 9, 14, P.yellow, (q) => (q.face === 'l' && Math.abs(q.z - 12.5) < 0.5 && Math.abs(q.u) < 1.6 ? 0 : q.shade)));
      break;
    case 'fontaine':
      pr.push(cylinder(0, 0, 14, 0, 5, P.stone, (q) => (q.face === 't' ? (Math.hypot(q.u, q.v) < 12 ? hex('#3f86c6') : 3) : (q.z % 2.5 < 0.6 ? clamp3(q.shade - 1) : q.shade))));
      pr.push(cylinder(0, 0, 2.5, 5, 13, P.stone));
      pr.push(cylinder(0, 0, 6.5, 13, 15.5, P.stone, (q) => (q.face === 't' ? (Math.hypot(q.u, q.v) < 5 ? hex('#5fa0d8') : 3) : q.shade)));
      pr.push(cylinder(0, 0, 1.2, 15.5, 20, P.stone));
      pr.push(ellipsoid(0, 0, 20.5, 2, 2, 1.6, P.gold));
      break;
    case 'kiosque':
      pr.push(cylinder(0, 0, 13, 0, 3, P.cream, (q) => (q.face === 't' ? (Math.floor(q.u / 3 + q.v / 3) % 2 ? 2 : 3) : q.shade)));
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; pr.push(cylinder(Math.cos(a) * 11, Math.sin(a) * 11, 0.9, 3, 22, P.white)); }
      pr.push(roof(-14, 14, -14, 14, 22, 33, 'u', P.red, (q) => (Math.floor((Math.atan2(q.v, q.u) + 4) * 2.5) % 2 ? P.red[q.shade] : P.cream[q.shade]), true));
      break;
    case 'toboggan':
      pr.push(box(-8, -2, -3, 3, 0, 16, P.yellow, (q) => (q.face !== 't' && q.z % 4 < 1 ? 1 : q.shade)));
      pr.push(box(-8, -2, -3, 3, 16, 17, P.red));
      { const k = 15 / 14; pr.push(convex([[1, 0, 0, 12], [-1, 0, 0, 2], [0, 1, 0, 2.5], [0, -1, 0, 2.5], [k, 0, 1, 16.5 - 2 * k], [-k, 0, -1, -(15 - 2 * k)], [0, 0, -1, 0]], P.blue)); }
      break;
    case 'balancoire':
      for (const s of [-1, 1]) { pr.push(capsule([s * 10, -3, 0], [s * 10, 0, 20], 0.9, P.red), capsule([s * 10, 3, 0], [s * 10, 0, 20], 0.9, P.red)); }
      pr.push(capsule([-10, 0, 20], [10, 0, 20], 1, P.red));
      for (const s of [-1, 1]) { pr.push(capsule([s * 5 - 2, 0, 20], [s * 5 - 2, 0.5, 6], 0.35, P.iron), capsule([s * 5 + 2, 0, 20], [s * 5 + 2, 0.5, 6], 0.35, P.iron)); pr.push(box(s * 5 - 2.6, s * 5 + 2.6, -1.2, 2.2, 5, 6.2, P.wood)); }
      break;
    case 'bac':
      pr.push(box(-12, 12, -12, 12, 0, 1.5, P.sand, (q) => (q.face === 't' ? (hash(Math.floor(q.u), Math.floor(q.v), 3) < 0.2 ? 1 : 2) : q.shade)));
      pr.push(box(-13, 13, -13, -11, 0, 3, P.wood), box(-13, 13, 11, 13, 0, 3, P.wood), box(-13, -11, -11, 11, 0, 3, P.wood), box(11, 13, -11, 11, 0, 3, P.wood));
      pr.push(box(2, 6, 0, 3, 1.5, 4, P.red));
      break;
    case 'statue': {
      pr.push(box(-6, 6, -6, 6, 0, 4, P.stone), box(-4.5, 4.5, -4.5, 4.5, 4, 12, P.stone, (q) => (q.face === 'l' && Math.abs(q.z - 8) < 1.6 && Math.abs(q.u) < 3 ? P.gold[2] : q.shade)));
      const G2 = P.gold;
      pr.push(capsule([-1.4, 0, 12], [-1.5, 0, 18], 1.6, G2), capsule([1.4, 0, 12], [1.5, 0, 18], 1.6, G2));
      pr.push(capsule([0, 0, 19], [0, 0, 24], 2.9, G2));
      pr.push(capsule([3.2, 0, 24], [5, 1, 30], 1.1, G2), capsule([-3.2, 0, 24], [-4.2, 1, 19.5], 1.1, G2));
      pr.push(ellipsoid(0, 0.3, 28.8, 3.8, 3.8, 3.8, G2));
      pr.push(ellipsoid(0, 0, 30.4, 4.3, 4.3, 3, G2, null, 29.6));
      break;
    }
    case 'etal': {
      const cr = c(p.color || '#c83444');
      pr.push(box(-12, 12, -5, 5, 0, 8, P.wood, (q) => (q.face === 'l' && q.u % 6 < 0.8 ? 1 : q.shade)));
      for (const s of [-1, 1]) for (const t of [-1, 1]) pr.push(box(s * 11 - 0.7, s * 11 + 0.7, t * 4 - 0.7, t * 4 + 0.7, 8, 19, P.wood));
      pr.push(roof(-14, 14, -7, 7, 19, 24, 'u', cr, (q) => (q.n[2] === 0 ? cr[0] : Math.floor(q.u / 4) % 2 ? cr[q.shade] : P.cream[q.shade])));
      const fruits = [p.color === '#4a923d' ? '#d23a3a' : '#e0762c', '#e8c040', '#4a923d', '#c83444'];
      for (let i = 0; i < 6; i++) pr.push(ellipsoid(-9 + i * 3.6, (i % 2) * 2 - 1, 9, 1.8, 1.8, 1.6, c(fruits[i % 4])));
      break;
    }
    case 'marelle':
      pr.push(box(-10, 10, -4, 4, 0, 0.3, P.cobble, (q) => {
        const k = Math.floor((q.u + 10) / 4);
        const e = (q.u + 10) % 4 < 0.7 || Math.abs(q.v) > 3.3 || (k % 2 && Math.abs(q.v) < 0.35);
        return e ? P.white[3] : 2;
      }));
      break;
    case 'panier':
      pr.push(cylinder(0, -4, 1, 0, 26, P.iron));
      pr.push(box(-6, 6, -4, -3, 22, 30, P.white, (q) => (q.face === 'l' && Math.abs(q.u) < 2.5 && q.z > 23 && q.z < 26.5 && (Math.abs(q.u) > 1.9 || q.z < 23.6 || q.z > 25.9) ? P.red[2] : q.shade)));
      pr.push(cylinder(0, -0.5, 2.8, 23, 23.8, P.red, null, { inner: 2 }));
      break;
    case 'parasol': {
      const cr = c(p.color || '#c83444');
      pr.push(cylinder(0, 0, 0.6, 0, 18, P.white));
      pr.push(roof(-11, 11, -11, 11, 15, 21, 'u', cr, (q) => (Math.floor((Math.atan2(q.v, q.u) + 4) * 2.55) % 2 ? cr[q.shade] : P.white[q.shade]), true));
      break;
    }
    case 'serviette': {
      const cr = c(p.color || '#3d62a0');
      pr.push(box(-5, 5, -9, 9, 0, 0.4, cr, (q) => (Math.floor(q.v / 3) % 2 ? cr[2] : P.white[3])));
      break;
    }
    case 'velo': {
      // deux roues en anneaux de capsules, cadre et guidon
      for (const cu of [-5.5, 5.5]) {
        const n = 10;
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
          pr.push(capsule([cu + Math.cos(a0) * 3.6, 0, 3.8 + Math.sin(a0) * 3.6], [cu + Math.cos(a1) * 3.6, 0, 3.8 + Math.sin(a1) * 3.6], 0.6, P.tire));
        }
      }
      const fr = rampOf(p.color || '#3d62a0');
      pr.push(capsule([-5.5, 0, 3.8], [0, 0, 4.2], 0.6, fr), capsule([0, 0, 4.2], [4.2, 0, 8.5], 0.6, fr), capsule([-5.5, 0, 3.8], [-2, 0, 8.5], 0.6, fr));
      pr.push(capsule([-2, 0, 8.5], [4.2, 0, 8.5], 0.6, fr), capsule([5.5, 0, 3.8], [4.4, 0, 10], 0.55, fr));
      pr.push(capsule([4.4, -2.2, 10.2], [4.4, 2.2, 10.2], 0.55, P.metal), box(-3.6, -0.8, -1, 1, 9, 10, P.tire));
      break;
    }
    case 'chateau': {
      const S = P.sand;
      pr.push(box(-7, 7, -7, 7, 0, 5, S, (q) => (q.face === 't' ? 3 : q.shade)));
      for (const [x, y] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) pr.push(cylinder(x, y, 2.6, 0, 9, S, (q) => (q.face === 't' ? 3 : q.shade)));
      pr.push(cylinder(0, 0, 3.4, 5, 12, S, (q) => (q.face === 't' ? 3 : q.shade)));
      pr.push(cylinder(0, 0, 0.3, 12, 17, P.wood), box(0.2, 4, -0.2, 0.2, 14.5, 17, P.red));
      break;
    }
  }
  return pr;
}

// Véhicules : le long de u (axis 'u') ou de v.
export function vehicleSprite(kind, color, axis) {
  const body = rampOf(color);
  const len = kind === 'camionPompier' ? 26 : kind === 'voiture' ? 13 : 15, wid = 6.5;
  const pr = [];
  const B = (a0, a1, b0, b1, z0, z1, rmp, mat) => (axis === 'u' ? box(a0, a1, b0, b1, z0, z1, rmp, mat) : box(-b1, -b0, a0, a1, z0, z1, rmp, mat));
  const frontFace = axis === 'u' ? 'r' : 'l';
  const along = (q) => (axis === 'u' ? q.u : q.v);
  const winMat = (q) => {
    if (q.face === 't') return q.shade;
    if (q.z > 9.5 && q.z < 13.6) return along(q) > 0 ? GLASS2 : GLASS;
    return q.shade;
  };
  // roues
  for (const s of [-1, 1]) for (const k of (kind === 'camionPompier' ? [-0.65, 0, 0.65] : [-0.6, 0.6])) {
    const a = k * len, A = axis === 'u' ? [a, s * (wid - 0.5), 2.6] : [s * (wid - 0.5), a, 2.6];
    const Bp = axis === 'u' ? [a, s * (wid + 0.4), 2.6] : [s * (wid + 0.4), a, 2.6];
    pr.push(capsule(A, Bp, 2.6, P.tire));
  }
  pr.push(B(-len, len, -wid, wid, 2, 8.5, body, (q) => {
    if (q.face === frontFace && along(q) > len - 0.6 && Math.abs(axis === 'u' ? q.v : q.u) > wid - 2.2 && q.z > 5.5) return (q.glow = 1, P.yellow[3]);
    if (q.face !== 't' && q.z < 3.2) return P.metal[clamp3(q.shade)];
    if (kind === 'voiturePolice' && q.face !== 't' && q.z > 4.5 && q.z < 6.5) return P.blue[clamp3(q.shade)];
    if (kind === 'ambulance' && q.face !== 't' && q.z > 4 && q.z < 6) return P.red[clamp3(q.shade)];
    if (kind === 'camionPompier' && q.face !== 't' && q.z > 4 && q.z < 5.4) return P.white[clamp3(q.shade)];
    return q.shade;
  }));
  if (kind === 'camionPompier') {
    pr.push(B(len * 0.45, len, -wid + 0.5, wid - 0.5, 8.5, 15, body, winMat));
    pr.push(B(-len + 2, len * 0.4, -2.5, 2.5, 9, 11, P.iron, (q) => (along(q) % 3 < 0.7 ? 1 : q.shade)));
    pr.push(B(len * 0.6, len * 0.8, -1.5, 1.5, 15, 16.5, P.blue, (q) => (q.glow = 1, q.shade + 1)));
  } else if (kind === 'ambulance') {
    pr.push(B(-len, len * 0.55, -wid, wid, 8.5, 16, body, (q) => {
      if (q.face !== 't' && Math.abs(along(q) + len * 0.25) < 3 && Math.abs(q.z - 12.2) < 3) {
        const da = Math.abs(along(q) + len * 0.25), dz = Math.abs(q.z - 12.2);
        if ((da < 0.9 && dz < 2.8) || (dz < 0.9 && da < 2.8)) return P.red[2];
      }
      return q.shade;
    }));
    pr.push(B(len * 0.55, len * 0.95, -wid + 0.5, wid - 0.5, 8.5, 13.5, body, winMat));
    pr.push(B(-2, 2, -1.5, 1.5, 16, 17.5, P.red, (q) => (q.glow = 1, q.shade + 1)));
  } else {
    pr.push(B(-len * 0.55, len * 0.45, -wid + 0.7, wid - 0.7, 8.5, 14, body, winMat));
    if (kind === 'voiturePolice') pr.push(B(-2, 2, -2.5, 2.5, 14, 15.5, P.blue, (q) => (q.glow = 1, clamp3(q.shade + 1))));
  }
  return renderSolids(pr, 90, 80, 45, 50);
}

// Rend un objet du décor : { img, glow } avec l'ancre au centre de sa tuile, au sol.
export function propSprite(kind, variant = 0, frame = 0, p = {}) {
  if (kind === 'arbre' || kind === 'sapin' || kind === 'palmier' || kind === 'buisson') {
    const buf = renderModel(treeParts(kind, frame, 17 + variant * 7), { w: 64, h: 82, ox: 32, oy: 72, facing: [0, 1], scale: kind === 'buisson' ? 0.9 : 0.8 + (variant % 3) * 0.08 });
    return { img: buf, glow: null };
  }
  if (kind === 'camionPompier' || kind === 'voiturePolice' || kind === 'ambulance') {
    return vehicleSprite(kind, kind === 'camionPompier' ? '#c83444' : '#ece2c8', 'u');
  }
  return renderSolids(propPrims(kind, p), 72, 90, 36, 64);
}

// Ombre ronde au sol sous les personnages et les arbres.
export function shadowBuffer(rw, rh) {
  const w = rw * 2 + 2, h = rh * 2 + 2;
  const b = makeBuffer(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (x + 0.5 - w / 2) / rw, dy = (y + 0.5 - h / 2) / rh;
    if (dx * dx + dy * dy <= 1) b.set(x, y, [10, 20, 18], 70);
  }
  return Object.assign(b, { ox: w / 2, oy: h / 2 });
}

// Pièce qui tourne (4 images), pixel par pixel.
export function coinFrames() {
  const out = [];
  for (let f = 0; f < 4; f++) {
    const wd = [3, 2, 1, 2][f];
    const b = makeBuffer(10, 12);
    for (let y = 0; y < 8; y++) for (let x = -wd; x <= wd; x++) {
      const e = Math.hypot(x / (wd + 0.5), (y - 3.5) / 4);
      if (e > 1) continue;
      const s = x < -wd + 1 ? 3 : x > wd - 1 ? 1 : (y < 3 ? 3 : 2);
      b.set(5 + x, 2 + y, P.gold[f === 2 ? 1 : s]);
    }
    out.push(Object.assign(outlineBuffer(b, 0.35), { ox: 5, oy: 11 }));
  }
  return out;
}

// Armes tenues en main, façon accessoires du jouet : pistolet gris clair à crosse quadrillée (comme celui des policiers)
// et épée de chevalier (lame argentée, garde et pommeau dorés). Elles sont dessinées en code : petits modèles 3D
// (pavés, cylindres, sphères, pointe) éclairés en 3 tons et cernés de noir, rendus pour chaque direction et chaque
// image de marche, puis posés dans la main de l'Ombi ; le poing est redessiné par-dessus la poignée.

export const WEAPONS = [{ key: 'pistolet', name: 'Pistolet' }, { key: 'epee', name: 'Épée' }];

const R2 = Math.SQRT1_2;
// Avant de chaque ligne de la planche (X = droite de l'écran, Y = vers nous) : S, SE, E, NE, N, NO, O, SO
const FWD = [[0, 1], [R2, R2], [1, 0], [R2, -R2], [0, -1], [-R2, -R2], [-1, 0], [-R2, R2]];
// Main qui tient l'arme : côté de l'écran ('l' / 'r') ou la main la plus visible ('big')
const HOLD = ['l', 'l', 'big', 'big', 'r', 'l', 'big', 'r'];
// L'arme part loin de nous : on la dessine sous la figurine (la main et le corps la cachent)
const BEHIND = [false, false, false, true, true, true, false, false];
const ELEV = 25 * Math.PI / 180, SN = Math.sin(ELEV), CS = Math.cos(ELEV);
const ARM = 40; // longueur du bras (épaule → main), pour retrouver le balancement
const FIST = 4.5; // demi-épaisseur du poing : ce qui dépasse devant reste visible par-dessus la main
const LIGHT = norm([-0.55, 0.5, 0.67]);
const OUTLINE = [20, 20, 28];

// Matières : [ombre, moyen, clair, reflet]
const MAT = {
  metal: [[108, 115, 125], [167, 174, 184], [221, 226, 232], [255, 255, 255]],
  grip: [[62, 67, 75], [92, 98, 107], [125, 132, 142], [154, 161, 170]],
  dark: [[29, 32, 38], [44, 48, 56], [61, 66, 75], [85, 91, 101]],
  blade: [[123, 133, 147], [194, 201, 210], [238, 242, 246], [255, 255, 255]],
  gold: [[138, 90, 20], [211, 154, 42], [243, 207, 106], [255, 243, 196]],
  leather: [[59, 36, 20], [94, 58, 32], [130, 85, 47], [160, 109, 62]],
};

function norm(v) { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------- Modèles (repère de l'arme : a = vers l'avant, u = vers le haut, s = côté) ----------
const box = (mat, a0, a1, u0, u1, s0, s1, tex) => ({ k: 'box', mat, c: [(a0 + a1) / 2, (u0 + u1) / 2, (s0 + s1) / 2], h: [(a1 - a0) / 2, (u1 - u0) / 2, (s1 - s0) / 2], rot: 0, tex });
const obb = (mat, ca, cu, rot, ha, hu, hs, tex) => ({ k: 'box', mat, c: [ca, cu, 0], h: [ha, hu, hs], rot, tex });
const cyl = (mat, a0, a1, r, tex) => ({ k: 'cyl', mat, a0, a1, r, tex });
const sph = (mat, a, u, s, r) => ({ k: 'sph', mat, c: [a, u, s], r });

function pistol() {
  const parts = [
    box('metal', -4, 13, 0, 4.6, -1.6, 1.6),            // culasse
    box('dark', 13, 13.7, 1.2, 3.4, -0.9, 0.9),         // bouche du canon
    box('grip', -2, 9, -1.4, 0, -1.4, 1.4),             // carcasse
    box('metal', 2, 7, -4.2, -3.2, -0.9, 0.9),          // pontet (bas)
    box('metal', 6, 7, -4.2, -1.4, -0.9, 0.9),          // pontet (avant)
    box('dark', 3.2, 4.2, -3, -1.4, -0.5, 0.5),         // détente
    obb('grip', -1.85, -6, -15 * Math.PI / 180, 2.3, 5.2, 1.5, 'checker'), // crosse quadrillée, penchée vers l'arrière
  ];
  // canon vers le sol quand on ne vise pas ; l'arme suit un peu le balancement du bras
  return { parts, grip: [-1.85, -6], pitch: -70, swing: 0.35, yaw: 15, yawFrontBack: 15, scale: 1.35 };
}
function sword() {
  const tip0 = 42, tip1 = 48, w = 2.5, th = 0.7, k = w / (tip1 - tip0), n = Math.hypot(k, 1);
  const parts = [
    sph('gold', -12, 0, 0, 2.4),                        // pommeau (dépasse derrière le poing)
    cyl('leather', -10.4, -0.6, 1.6, 'wrap'),            // poignée
    box('gold', -0.6, 1.8, -7, 7, -1.4, 1.4),            // garde (devant le poing)
    sph('gold', 0.6, -7.2, 0, 1.7), sph('gold', 0.6, 7.2, 0, 1.7),
    box('blade', 1.6, tip0, -w, w, -th, th, 'fuller'),   // lame
    { k: 'poly', mat: 'blade', planes: [[[-1, 0, 0], -tip0], [[0, 0, 1], th], [[0, 0, -1], th], [[k / n, 1 / n, 0], (w + k * tip0) / n], [[k / n, -1 / n, 0], (w + k * tip0) / n]],
      pts: [[tip0, w, th], [tip0, -w, th], [tip0, w, -th], [tip0, -w, -th], [tip1, 0, th], [tip1, 0, -th]] },
  ];
  // tenue comme le jouet : bien droite vers l'avant, perpendiculaire au bras, sans suivre le balancement ;
  // de face et de dos on l'écarte un peu du corps (sinon elle pointe droit sur la caméra et disparaît)
  return { parts, grip: [-5.6, 0], pitch: 0, swing: 0, yaw: 0, yawFrontBack: 18, scale: 1, fullerEnd: tip0 - 6, faceCamera: true };
}
const MODELS = { pistolet: pistol(), epee: sword() };

// ---------- Lancer de rayons (vue orthographique de la figurine, un peu plongeante) ----------
function boxFrame(p) { const c = Math.cos(p.rot), s = Math.sin(p.rot); return [[c, s, 0], [-s, c, 0], [0, 0, 1]]; }
function hitBox(p, o, d) {
  const E = boxFrame(p), oc = [o[0] - p.c[0], o[1] - p.c[1], o[2] - p.c[2]];
  const ob = [dot(oc, E[0]), dot(oc, E[1]), dot(oc, E[2])], db = [dot(d, E[0]), dot(d, E[1]), dot(d, E[2])];
  let t0 = -1e9, t1 = 1e9, ax = 0, sg = 1;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(db[k]) < 1e-9) { if (Math.abs(ob[k]) > p.h[k]) return null; continue; }
    let ta = (-p.h[k] - ob[k]) / db[k], tb = (p.h[k] - ob[k]) / db[k], s = -1;
    if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; s = 1; }
    if (ta > t0) { t0 = ta; ax = k; sg = s; }
    if (tb < t1) t1 = tb;
    if (t0 > t1) return null;
  }
  const n = E[ax].map(v => v * sg), q = [ob[0] + db[0] * t0, ob[1] + db[1] * t0, ob[2] + db[2] * t0];
  return { t: t0, n, q };
}
function hitCyl(p, o, d) {
  let best = null;
  const A = d[1] * d[1] + d[2] * d[2], B = 2 * (o[1] * d[1] + o[2] * d[2]), C = o[1] * o[1] + o[2] * o[2] - p.r * p.r;
  if (A > 1e-9) {
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const t = (-B - Math.sqrt(disc)) / (2 * A), a = o[0] + d[0] * t;
      if (a >= p.a0 && a <= p.a1) best = { t, n: [0, (o[1] + d[1] * t) / p.r, (o[2] + d[2] * t) / p.r], q: [a, 0, 0] };
    }
  }
  if (Math.abs(d[0]) > 1e-9) for (const [a, s] of [[p.a0, -1], [p.a1, 1]]) {
    if (Math.sign(d[0]) === s) continue; // on n'entre que par la face tournée vers nous
    const t = (a - o[0]) / d[0], u = o[1] + d[1] * t, w = o[2] + d[2] * t;
    if (u * u + w * w <= p.r * p.r && (!best || t < best.t)) best = { t, n: [s, 0, 0], q: [a, 0, 0] };
  }
  return best;
}
function hitSph(p, o, d) {
  const oc = [o[0] - p.c[0], o[1] - p.c[1], o[2] - p.c[2]], b = dot(oc, d), c = dot(oc, oc) - p.r * p.r, disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return { t, n: [(oc[0] + d[0] * t) / p.r, (oc[1] + d[1] * t) / p.r, (oc[2] + d[2] * t) / p.r], q: p.c };
}
function hitPoly(p, o, d) {
  let t0 = -1e9, t1 = 1e9, nb = null;
  for (const [n, dd] of p.planes) {
    const nd = dot(n, d), no = dot(n, o);
    if (Math.abs(nd) < 1e-9) { if (no > dd) return null; continue; }
    const t = (dd - no) / nd;
    if (nd < 0) { if (t > t0) { t0 = t; nb = n; } } else if (t < t1) t1 = t;
    if (t0 > t1) return null;
  }
  return nb ? { t: t0, n: nb, q: [o[0] + d[0] * t0, o[1] + d[1] * t0, o[2] + d[2] * t0] } : null;
}
const HIT = { box: hitBox, cyl: hitCyl, sph: hitSph, poly: hitPoly };

// points extrêmes d'une pièce (pour cadrer l'image)
function corners(p) {
  if (p.k === 'box') { const E = boxFrame(p), out = []; for (const i of [-1, 1]) for (const j of [-1, 1]) for (const l of [-1, 1]) out.push([0, 1, 2].map(k => p.c[k] + E[0][k] * p.h[0] * i + E[1][k] * p.h[1] * j + E[2][k] * p.h[2] * l)); return out; }
  if (p.k === 'cyl') { const out = []; for (const a of [p.a0, p.a1]) for (const u of [-p.r, p.r]) for (const s of [-p.r, p.r]) out.push([a, u, s]); return out; }
  if (p.k === 'sph') { const out = []; for (const k of [0, 1, 2]) for (const s of [-1, 1]) { const q = [...p.c]; q[k] += s * p.r; out.push(q); } return out; }
  return p.pts;
}

// Rendu d'une arme : avant horizontal h (vecteur X,Y), inclinaison pitch (degrés, négatif = pointe vers le bas)
function render(model, h, pitchDeg) {
  const p = pitchDeg * Math.PI / 180, cp = Math.cos(p), sp = Math.sin(p);
  const A = [h[0] * cp, h[1] * cp, sp];
  let U = [-h[0] * sp, -h[1] * sp, cp], S = [h[1], -h[0], 0];
  // épée : on tourne la lame sur elle-même pour qu'elle montre toujours son plat (et sa croix) à la caméra
  const W = cross([0, -CS, -SN], A);
  if (model.faceCamera && Math.hypot(...W) > 0.2) { U = norm(W); S = cross(A, U); }
  const [ga, gu] = model.grip, sc = model.scale; // la poignée (là où est la main) devient l'origine
  const toWorld = q => { const a = (q[0] - ga) * sc, u = (q[1] - gu) * sc, s = q[2] * sc; return [a * A[0] + u * U[0] + s * S[0], a * A[1] + u * U[1] + s * S[1], a * A[2] + u * U[2] + s * S[2]]; };
  const scr = w => [w[0], w[1] * SN - w[2] * CS];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const part of model.parts) for (const q of corners(part)) { const [sx, sy] = scr(toWorld(q)); x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
  const ox = Math.ceil(-x0) + 2, oy = Math.ceil(-y0) + 2, w = Math.ceil(x1 - x0) + 5, hgt = Math.ceil(y1 - y0) + 5;
  const D = [0, -CS, -SN], Dl = [dot(D, A), dot(D, U), dot(D, S)];
  const data = new Uint8ClampedArray(w * hgt * 4), filled = new Uint8Array(w * hgt), front = new Uint8Array(w * hgt);
  for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) {
    const sx = x + 0.5 - ox, sy = y + 0.5 - oy, P = [sx, sy * SN, -sy * CS];
    const o = [dot(P, A) / sc + ga, dot(P, U) / sc + gu, dot(P, S) / sc];
    let best = null, part = null;
    for (const pt of model.parts) { const r = HIT[pt.k](pt, o, Dl); if (r && (!best || r.t < best.t)) { best = r; part = pt; } }
    if (!best) continue;
    const n = best.n, nw = [n[0] * A[0] + n[1] * U[0] + n[2] * S[0], n[0] * A[1] + n[1] * U[1] + n[2] * S[1], n[0] * A[2] + n[1] * U[2] + n[2] * S[2]];
    const l = dot(nw, LIGHT);
    let tone = l > 0.93 && part.mat !== 'leather' ? 3 : l > 0.62 ? 2 : l > 0.2 ? 1 : 0;
    const hp = [o[0] + Dl[0] * best.t, o[1] + Dl[1] * best.t, o[2] + Dl[2] * best.t];
    if (part.tex === 'checker') { const q = best.q; if ((Math.floor(q[0] + q[1] + 50) + Math.floor(q[0] - q[1] + 50)) % 2) tone = Math.max(0, Math.min(tone, 2) - 1); }
    if (part.tex === 'wrap' && Math.floor((hp[0] + 50) * 0.9) % 2) tone = Math.max(0, tone - 1);
    if (part.tex === 'fuller' && Math.abs(hp[1]) < 0.6 && hp[0] < model.fullerEnd && Math.abs(n[2]) > 0.5) tone = Math.max(0, tone - 1);
    const c = MAT[part.mat][tone], i = y * w + x;
    data.set([c[0], c[1], c[2], 255], i * 4); filled[i] = 1;
    if (best.t * sc < -FIST) front[i] = 1;
  }
  // contour noir d'un pixel autour de la silhouette
  for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (filled[i]) continue;
    if ((x > 0 && filled[i - 1]) || (x < w - 1 && filled[i + 1]) || (y > 0 && filled[i - w]) || (y < hgt - 1 && filled[i + w])) data.set([...OUTLINE, 255], i * 4);
  }
  // partie avant (plus près de nous que le poing) avec son contour : redessinée après la main
  let nf = 0; const fdata = new Uint8ClampedArray(w * hgt * 4);
  for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const near = front[i] || (!filled[i] && ((x > 0 && front[i - 1]) || (x < w - 1 && front[i + 1]) || (y > 0 && front[i - w]) || (y < hgt - 1 && front[i + w])));
    if (near && data[i * 4 + 3]) { fdata.set(data.subarray(i * 4, i * 4 + 4), i * 4); nf += front[i]; }
  }
  return { data, fdata: nf ? fdata : null, w, h: hgt, ox, oy };
}

// ---------- Mains de la figurine (repérées sur la base nue) ----------
const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
const isSkin = (r, g, b) => r >= 140 && r - b >= 50 && g - b < 60 && lum(r, g, b) > 100;
let FW = 0, FH = 0, NC = 0, hands = [];

function findHand(base, row, col) {
  const { data } = base, BW = base.width, ox = col * FW, oy = row * FH;
  const at = (x, y) => ((oy + y) * BW + ox + x) * 4;
  const sk = (x, y) => { const i = at(x, y); return data[i + 3] > 127 && isSkin(data[i], data[i + 1], data[i + 2]); };
  const seen = new Uint8Array(FW * FH), blobs = [];
  let x0 = FW, x1 = 0;
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    if (data[at(x, y) + 3] > 127) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    if (seen[y * FW + x] || !sk(x, y)) continue;
    const st = [[x, y]], b = { x0: x, x1: x, y0: y, y1: y, px: [] }; seen[y * FW + x] = 1;
    while (st.length) {
      const [cx, cy] = st.pop(); b.px.push(cy * FW + cx);
      b.x0 = Math.min(b.x0, cx); b.x1 = Math.max(b.x1, cx); b.y0 = Math.min(b.y0, cy); b.y1 = Math.max(b.y1, cy);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= FW || ny >= FH || seen[ny * FW + nx] || !sk(nx, ny)) continue;
        seen[ny * FW + nx] = 1; st.push([nx, ny]);
      }
    }
    blobs.push(b);
  }
  blobs.sort((a, b) => a.y0 - b.y0);
  const head = blobs.find(b => b.px.length >= 30);
  if (!head) return null;
  const all = blobs.filter(b => b !== head && b.y0 > head.y1), big = all.filter(b => b.px.length >= 15);
  if (!big.length) return null;
  const cx = b => (b.x0 + b.x1) / 2, rule = HOLD[row];
  let hand = rule === 'l' ? big.reduce((m, b) => cx(b) < cx(m) ? b : m) : rule === 'r' ? big.reduce((m, b) => cx(b) > cx(m) ? b : m) : big.reduce((m, b) => b.px.length > m.px.length ? b : m);
  // doigts séparés par un trait : petites taches collées à la main
  const px = [...hand.px];
  for (const b of all) if (b !== hand && b.x0 <= hand.x1 + 3 && b.x1 >= hand.x0 - 3 && b.y0 <= hand.y1 + 3 && b.y1 >= hand.y0 - 3) px.push(...b.px);
  // + le contour sombre qui borde la main (pour le redessiner par-dessus la poignée)
  const inMask = new Uint8Array(FW * FH); for (const i of px) inMask[i] = 1;
  const mask = [...px];
  for (const i of px) {
    const x = i % FW, y = (i / FW) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= FW || ny >= FH) continue;
      const j = ny * FW + nx; if (inMask[j]) continue;
      const q = at(nx, ny); if (data[q + 3] > 127 && lum(data[q], data[q + 1], data[q + 2]) < 60) { inMask[j] = 1; mask.push(j); }
    }
  }
  let sx = 0, sy = 0; for (const i of hand.px) { sx += i % FW; sy += (i / FW) | 0; }
  return { cx: sx / hand.px.length, cy: sy / hand.px.length, mask: Int32Array.from(mask), bodyX: (x0 + x1) / 2 };
}

// À appeler une fois la base chargée (ImageData de base.png, taille d'une case, nombre de colonnes)
export function prepareWeapons(base, fw, fh, cols) {
  FW = fw; FH = fh; NC = cols; hands = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < cols; c++) hands.push(findHand(base, r, c));
  // image sans main visible : on reprend la plus proche
  for (let r = 0; r < 8; r++) for (let c = 0; c < cols; c++) if (!hands[r * cols + c]) {
    for (let k = 1; k < cols && !hands[r * cols + c]; k++) hands[r * cols + c] = hands[r * cols + (c + k) % cols];
  }
  frames.clear();
}
export const handOf = (row, col) => hands[row * NC + col];

const frames = new Map();
// Image de l'arme pour une case : { canvas, front (partie devant le poing, ou null), x, y (coin haut-gauche dans la case), behind }
export function weaponFrame(key, row, col) {
  const model = MODELS[key], hd = hands[row * NC + col]; if (!model || !hd) return null;
  const id = key + row + ':' + col;
  let f = frames.get(id);
  if (f) return f;
  const [fx, fy] = FWD[row];
  // balancement du bras (par rapport à la pose debout) : la pointe monte quand la main part en avant
  const h0 = hands[row * NC], ddx = hd.cx - h0.cx, ddy = hd.cy - h0.cy;
  const den = ARM * (fx * fx + (fy * SN) ** 2);
  const swing = Math.asin(Math.max(-0.8, Math.min(0.8, (ddx * fx + ddy * fy * SN) / den)));
  // l'arme s'écarte un peu du corps, du côté de la main
  const sx = fy, sy = -fx; // côté de l'arme (horizontal)
  let side = Math.abs(sx) > 0.3 ? Math.sign(sx) * Math.sign(hd.cx - hd.bodyX || 1) : Math.sign(sy) || 1;
  if (row === 2 || row === 6) side = Math.sign(sy); // de profil : main côté caméra
  const yaw = (row === 0 || row === 4 ? model.yawFrontBack : model.yaw) * Math.PI / 180, hx = fx * Math.cos(yaw) + sx * side * Math.sin(yaw), hy = fy * Math.cos(yaw) + sy * side * Math.sin(yaw);
  const img = render(model, [hx, hy], model.pitch + swing * 180 / Math.PI * model.swing);
  const toCanvas = d => { const c = document.createElement('canvas'); c.width = img.w; c.height = img.h; c.getContext('2d').putImageData(new ImageData(d, img.w, img.h), 0, 0); return c; };
  f = { canvas: toCanvas(img.data), front: img.fdata && !BEHIND[row] ? toCanvas(img.fdata) : null, x: Math.round(hd.cx - img.ox + 0.5), y: Math.round(hd.cy - img.oy + 0.5), behind: BEHIND[row] };
  frames.set(id, f);
  return f;
}

// Poings d'une planche (seulement les pixels des mains qui tiennent l'arme), pour les repasser sur la poignée
function fists(sheet) {
  if (sheet._fists) return sheet._fists;
  const W = sheet.canvas.width, H = sheet.canvas.height;
  const src = sheet.canvas.getContext('2d').getImageData(0, 0, W, H).data;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'), out = ctx.createImageData(W, H);
  for (let r = 0; r < 8; r++) for (let k = 0; k < NC; k++) {
    const hd = hands[r * NC + k]; if (!hd) continue;
    for (const i of hd.mask) {
      const o = ((r * FH + ((i / FW) | 0)) * W + k * FW + (i % FW)) * 4;
      if (src[o + 3] < 128) continue;
      out.data[o] = src[o]; out.data[o + 1] = src[o + 1]; out.data[o + 2] = src[o + 2]; out.data[o + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return (sheet._fists = c);
}

// Dessine une case de la planche (coin haut-gauche x, y) avec l'arme en main : derrière la figurine quand elle part
// loin de nous, sinon devant, le poing repassé sur la poignée et ce qui dépasse devant le poing par-dessus.
export function drawArmed(g, sheet, key, row, col, x, y) {
  const wf = key && weaponFrame(key, row, col);
  if (wf && wf.behind) g.drawImage(wf.canvas, x + wf.x, y + wf.y);
  g.drawImage(sheet.canvas, col * FW, row * FH, FW, FH, x, y, FW, FH);
  if (!wf || wf.behind) return;
  g.drawImage(wf.canvas, x + wf.x, y + wf.y);
  g.drawImage(fists(sheet), col * FW, row * FH, FW, FH, x, y, FW, FH);
  if (wf.front) g.drawImage(wf.front, x + wf.x, y + wf.y);
}

// Planche de contrôle : bâtiments, décor, véhicules (tools/sprites/out/city.png).
import { encodePNG, blit } from '../png.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { buildingSprite, propSprite, vehicleSprite } from '../../src/sprites.js';
import { renderFigureFrame, DEFAULT_CONFIG } from '../../src/figure.js';
let seed = 3; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const W = 1400, H = 760, img = new Uint8ClampedArray(W * H * 4);
for (let i = 0; i < W * H; i++) { img[i * 4] = 122; img[i * 4 + 1] = 170; img[i * 4 + 2] = 92; img[i * 4 + 3] = 255; }
const put = (buf, x, y) => blit(img, W, buf.data, buf.w, buf.h, Math.round(x - buf.ox), Math.round(y - buf.oy));
const B = (o) => { o.wallH = 6 + o.floors * 20; return buildingSprite(o, R).img; };
const blds = [
  { x: 0, y: 0, w: 5, d: 3, floors: 1, style: 'plaster', roof: 'pitched', color: '#e9d8b4', roofColor: '#b84d32', kind: 'maison', chimney: true },
  { x: 0, y: 0, w: 5, d: 3, floors: 2, style: 'brick', roof: 'pitched', color: '#a8513a', roofColor: '#526079', kind: 'maison' },
  { x: 0, y: 0, w: 5, d: 4, floors: 2, style: 'plaster', roof: 'flat', color: '#f2b27a', roofColor: '#9aa0a8', kind: 'shop', sign: 'BOULANGERIE', awning: '#c83444' },
  { x: 0, y: 0, w: 6, d: 5, floors: 4, style: 'brick', roof: 'flat', color: '#c9e0f0', roofColor: '#9aa0a8', kind: 'immeuble' },
  { x: 0, y: 0, w: 10, d: 5, floors: 2, style: 'stone', roof: 'pitched', color: '#efe2c4', roofColor: '#4a5a7a', kind: 'mairie', sign: 'MAIRIE', columns: true, flag: true },
];
let x = 120;
const ys = [250, 250, 250, 250, 600];
const xs = [110, 300, 520, 760, 330];
blds.forEach((b, i) => { const s = B(b); put(s, xs[i], ys[i]); });
const props = ['arbre', 'sapin', 'palmier', 'buisson', 'lampe', 'banc', 'poubelle', 'borne', 'boiteLettres', 'fontaine', 'kiosque', 'toboggan', 'balancoire', 'bac', 'statue', 'etal', 'marelle', 'panier', 'parasol', 'serviette', 'chateau'];
props.forEach((k, i) => { const s = propSprite(k, i, 0, { color: '#e8c040' }).img; put(s, 700 + (i % 7) * 95, 420 + Math.floor(i / 7) * 110); });
put(vehicleSprite('voiture', '#3d62a0', 'u').img, 1000, 250);
put(vehicleSprite('voiture', '#c83444', 'v').img, 1100, 250);
put(propSprite('camionPompier').img, 1250, 250);
put(propSprite('ambulance').img, 1000, 330);
put(propSprite('voiturePolice').img, 1150, 330);
for (let d = 0; d < 3; d++) put(renderFigureFrame(DEFAULT_CONFIG, d, 'idle', 0), 60 + d * 20, 330);
mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
const S = +(process.argv[2] || 2);
const big = new Uint8ClampedArray(W * S * H * S * 4);
for (let y = 0; y < H * S; y++) for (let x2 = 0; x2 < W * S; x2++) { const s = ((y / S | 0) * W + (x2 / S | 0)) * 4, o = (y * W * S + x2) * 4; big[o] = img[s]; big[o + 1] = img[s + 1]; big[o + 2] = img[s + 2]; big[o + 3] = 255; }
writeFileSync(new URL('./out/city.png', import.meta.url), encodePNG(big, W * S, H * S));
console.log('ok');

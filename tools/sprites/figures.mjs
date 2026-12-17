// Planche de contrôle des Ombis : PNG x1 et x6 (tools/sprites/out/).
import { encodePNG, blit } from '../png.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { renderFigureFrame, FRAME_W, FRAME_H, randomConfig, DEFAULT_CONFIG, HAIRS, BEARDS, HATS, TOPS, FACES } from '../../src/figure.js';
const hairs = Object.keys(HAIRS), beards = Object.keys(BEARDS), hats = Object.keys(HATS), tops = Object.keys(TOPS), faces = Object.keys(FACES);
let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const only = process.argv[4] ? process.argv[4].split(",").map(Number) : null;
const rows0 = [{ cfg: DEFAULT_CONFIG, anim: "idle" }, { cfg: DEFAULT_CONFIG, anim: "walk" }];
for (let i = 0; i < 16; i++) rows0.push({ cfg: { ...randomConfig(rng), hair: hairs[i], beard: beards[i % beards.length], hat: i < 12 ? hats[i] : 'aucun', top: tops[i % tops.length], face: faces[i % faces.length] }, anim: 'idle' });
const rows = only ? only.map(i => rows0[i]) : rows0;
const cols = 8, W = cols * FRAME_W, H = rows.length * FRAME_H;
const img = new Uint8ClampedArray(W * H * 4);
for (let i = 0; i < W * H; i++) { img[i * 4] = 122; img[i * 4 + 1] = 170; img[i * 4 + 2] = 92; img[i * 4 + 3] = 255; }
rows.forEach((r, ri) => { for (let d = 0; d < 8; d++) {
  const b = r.anim === 'walk' ? renderFigureFrame(r.cfg, 0, 'walk', d % 6) : renderFigureFrame(r.cfg, d, 'idle', 0);
  blit(img, W, b.data, b.w, b.h, d * FRAME_W, ri * FRAME_H);
}});
mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
const S = +(process.argv[3] || 4);
const big = new Uint8ClampedArray(W * S * H * S * 4);
for (let y = 0; y < H * S; y++) for (let x = 0; x < W * S; x++) { const s = ((y / S | 0) * W + (x / S | 0)) * 4, o = (y * W * S + x) * 4; big[o] = img[s]; big[o + 1] = img[s + 1]; big[o + 2] = img[s + 2]; big[o + 3] = 255; }
writeFileSync(new URL('./out/figures.png', import.meta.url), encodePNG(big, W * S, H * S));
writeFileSync(new URL('./out/figures1.png', import.meta.url), encodePNG(img, W, H));
console.log('ok', W, H);

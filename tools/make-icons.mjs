// Génère les icônes de l'app à partir d'un Ombi rendu par le moteur du jeu
import fs from 'node:fs';
import { encodePNG, blit } from './png.mjs';
const { renderFigureFrame, FRAME_W, FRAME_H, DEFAULT_CONFIG } = await import('../src/figure.js');
const img = renderFigureFrame({ ...DEFAULT_CONFIG, shirt: '#e8762c', hair: 'casque', hairColor: '#3a2a20' }, 0, 'idle', 0);
for (const size of [180, 192, 512]) {
  const buf = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) { const y = Math.floor(i / size); const t = y / size; buf[i * 4] = 124 - t * 40; buf[i * 4 + 1] = 184 - t * 40; buf[i * 4 + 2] = 90 - t * 20; buf[i * 4 + 3] = 255; }
  const scale = Math.floor((size * 0.8) / FRAME_H);
  blit(buf, size, img.data, FRAME_W, FRAME_H, Math.floor((size - FRAME_W * scale) / 2), Math.floor((size - FRAME_H * scale) / 2) + scale, scale);
  fs.writeFileSync(new URL(`../icons/icon-${size}.png`, import.meta.url), encodePNG(buf, size, size));
}
console.log('icônes OK');

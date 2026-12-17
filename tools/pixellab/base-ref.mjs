#!/usr/bin/env node
// Dessine la référence « de face » du Ombi de base (proportions de la figurine-jouet en photo),
// envoyée à PixelLab qui en tire les 8 directions. Gratuit : aucun appel réseau.
//   node tools/pixellab/base-ref.mjs [sortie.png]
import fs from 'node:fs';
import { encodePNG } from '../png.mjs';

const W = 48, H = 48, px = new Uint8ClampedArray(W * H * 4);
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const set = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; [px[i], px[i + 1], px[i + 2]] = hex(c); px[i + 3] = 255; };
const rect = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, c); };
const ell = (cx, cy, rx, ry, c) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1) set(x, y, c); };

const SK = '#f7d2ad', SKd = '#dca57c', SKl = '#ffe6cc';
const TOP = '#e9e7e2', TOPd = '#bdb8b0', TOPl = '#ffffff';
const PAN = '#8d929c', PANd = '#6a6e78';
const SHO = '#2a2a33';

// Jambes : bloc d'une pièce, fente au milieu, pieds plats
rect(17, 31, 30, 42, PAN); rect(17, 31, 18, 42, PANd); rect(23, 33, 24, 42, PANd); rect(29, 31, 30, 42, PANd);
rect(16, 43, 22, 45, SHO); rect(25, 43, 31, 45, SHO);
// Hanches
rect(16, 29, 31, 31, PAN); rect(16, 31, 31, 31, PANd);
// Torse : rectangle à épaules carrées, légèrement évasé en bas
rect(17, 17, 30, 29, TOP); rect(16, 24, 31, 29, TOP); rect(17, 17, 30, 17, TOPl); rect(29, 18, 30, 28, TOPd); rect(16, 27, 31, 29, TOPd);
// Col
rect(21, 17, 26, 17, SKd);
// Bras droits raides, collés au corps, mains en C
rect(13, 18, 16, 27, TOP); rect(31, 18, 34, 27, TOP); rect(13, 18, 13, 27, TOPd); rect(34, 18, 34, 27, TOPd); rect(14, 18, 15, 18, TOPl); rect(32, 18, 33, 18, TOPl);
rect(13, 28, 16, 31, SK); rect(31, 28, 34, 31, SK); set(14, 30, SKd); set(15, 30, SKd); set(32, 30, SKd); set(33, 30, SKd); set(14, 31, SKd); set(33, 31, SKd);
// Tête ronde et large, chauve et lisse (le moule des cheveux viendra en équipement)
ell(23.5, 10.5, 6.6, 6.3, SK); ell(20.5, 6.5, 2.5, 1.5, SKl); for (let y = 12; y <= 16; y++) set(29, y, SKd); rect(21, 16, 26, 16, SKd);
// Visage : deux points, petit sourire
set(21, 9, '#1c1a20'); set(26, 9, '#1c1a20'); set(21, 10, '#1c1a20'); set(26, 10, '#1c1a20');
rect(22, 14, 25, 14, '#8a3a2a');

// Contour noir (1 px, extérieur)
const alpha = (x, y) => x >= 0 && y >= 0 && x < W && y < H && px[(y * W + x) * 4 + 3] > 0;
const edge = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!alpha(x, y) && (alpha(x - 1, y) || alpha(x + 1, y) || alpha(x, y - 1) || alpha(x, y + 1))) edge.push([x, y]);
for (const [x, y] of edge) set(x, y, '#141218');
// Séparations internes
for (let x = 17; x <= 30; x++) set(x, 30, '#141218');
set(16, 29, '#141218'); set(31, 29, '#141218');
for (let y = 19; y <= 27; y++) { set(16, y, '#3a3640'); set(31, y, '#3a3640'); }
set(14, 29, '#141218'); set(15, 29, SKd); set(32, 29, SKd); set(33, 29, '#141218');

const out = process.argv[2] || new URL('../../assets/pixellab/base-ref.png', import.meta.url).pathname;
fs.mkdirSync(out.replace(/\/[^/]*$/, ''), { recursive: true });
fs.writeFileSync(out, encodePNG(px, W, H));
console.log('référence :', out);

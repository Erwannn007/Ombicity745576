// Encodeur PNG minimal (RGBA) + polyfill ImageData pour exécuter le moteur des Ombis dans Node.
import zlib from 'node:zlib';
if (!globalThis.ImageData) globalThis.ImageData = class { constructor(data, w, h) { this.data = data; this.width = w; this.height = h; } };
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
}
export function encodePNG(rgba, w, h) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
// Copie une image (ImageData) dans un tampon plus grand, avec mise à l'échelle entière
export function blit(dst, dw, src, sw, sh, ox, oy, scale = 1) {
  for (let y = 0; y < sh * scale; y++) for (let x = 0; x < sw * scale; x++) {
    const si = (Math.floor(y / scale) * sw + Math.floor(x / scale)) * 4;
    if (!src[si + 3]) continue;
    const di = ((oy + y) * dw + ox + x) * 4;
    dst[di] = src[si]; dst[di + 1] = src[si + 1]; dst[di + 2] = src[si + 2]; dst[di + 3] = src[si + 3];
  }
}

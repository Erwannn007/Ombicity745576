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

// Décodeur PNG minimal (8 bits, RGBA/RGB/palette/gris, non entrelacé) -> { w, h, data: Uint8ClampedArray RGBA }
import zlibD from 'node:zlib';
export function decodePNG(buf) {
  let p = 8, w = 0, h = 0, bd = 8, ct = 6, pal = null, trns = null; const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; if (d[12]) throw new Error('PNG entrelacé non géré'); }
    else if (type === 'PLTE') pal = d; else if (type === 'tRNS') trns = d; else if (type === 'IDAT') idat.push(d); else if (type === 'IEND') break;
    p += 12 + len;
  }
  if (bd !== 8) throw new Error('PNG ' + bd + ' bits non géré');
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct], stride = w * ch;
  const raw = zlibD.inflateSync(Buffer.concat(idat)), px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), o = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? px[o + x - ch] : 0, b = y ? px[o - stride + x] : 0, c = x >= ch && y ? px[o - stride + x - ch] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[o + x] = v;
    }
  }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const q = i * ch, o = i * 4;
    if (ct === 6) { out[o] = px[q]; out[o + 1] = px[q + 1]; out[o + 2] = px[q + 2]; out[o + 3] = px[q + 3]; }
    else if (ct === 2) { out[o] = px[q]; out[o + 1] = px[q + 1]; out[o + 2] = px[q + 2]; out[o + 3] = 255; }
    else if (ct === 3) { const k = px[q]; out[o] = pal[k * 3]; out[o + 1] = pal[k * 3 + 1]; out[o + 2] = pal[k * 3 + 2]; out[o + 3] = trns && k < trns.length ? trns[k] : 255; }
    else if (ct === 0) { out[o] = out[o + 1] = out[o + 2] = px[q]; out[o + 3] = 255; }
    else { out[o] = out[o + 1] = out[o + 2] = px[q]; out[o + 3] = px[q + 1]; }
  }
  return { w, h, data: out };
}

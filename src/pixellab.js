// Sprites générés avec PixelLab (optionnels). Si assets/pixellab/manifest.json existe, les Ombis
// dont la config contient `pixellab: "<id>"` utilisent ces images au lieu du rendu par code.
const DIR_ORDER = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'];
export const pixelLabModels = {}; // id -> { name, idle: [img x8], walk: [[img...] x8], ax, ay }

function loadImg(src) {
  return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}

export async function loadPixelLab() {
  let man;
  try {
    const r = await fetch('assets/pixellab/manifest.json', { cache: 'no-cache' });
    if (!r.ok) return 0;
    man = await r.json();
  } catch { return 0; }
  let count = 0;
  for (const f of man.figures || []) {
    const base = `assets/pixellab/${f.id}/`;
    const idle = await Promise.all(DIR_ORDER.map(d => loadImg(base + `${d}.png`)));
    const walk = await Promise.all(DIR_ORDER.map(d => Promise.all(Array.from({ length: f.walkFrames?.[d] || 0 }, (_, i) => loadImg(base + `walk_${d}_${i}.png`)))));
    if (!idle[0]) continue;
    // pieds = dernière ligne opaque de l'image de face
    const c = document.createElement('canvas'); c.width = idle[0].width; c.height = idle[0].height;
    const g = c.getContext('2d'); g.drawImage(idle[0], 0, 0);
    const data = g.getImageData(0, 0, c.width, c.height).data;
    let ay = c.height;
    for (let y = c.height - 1; y >= 0; y--) { let any = false; for (let x = 0; x < c.width; x++) if (data[(y * c.width + x) * 4 + 3] > 20) { any = true; break; } if (any) { ay = y + 1; break; } }
    pixelLabModels[f.id] = { name: f.name || f.id, idle, walk, ax: Math.floor(c.width / 2), ay: ay - 1, w: c.width, h: c.height };
    count++;
  }
  return count;
}

export function pixelLabFrame(cfg, dir, anim, t) {
  const m = cfg.pixellab && pixelLabModels[cfg.pixellab];
  if (!m) return null;
  let img = m.idle[dir] || m.idle[0];
  if (anim === 'walk') {
    const frames = m.walk[dir];
    if (frames && frames.length) img = frames[Math.floor(t * 8) % frames.length] || img;
  }
  if (!img) return null;
  return { img, sx: 0, sy: 0, w: img.width, h: img.height, ax: m.ax, ay: m.ay };
}

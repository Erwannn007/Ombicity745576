// Outils couleur : rampes de couleurs avec décalage de teinte (ombres froides, lumières chaudes).

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}

export function hslToRgb([h, s, l]) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

// Déplace la teinte vers une cible (ombres -> bleu/violet 250, lumières -> jaune 50)
function shiftHue(h, target, amt) {
  let d = ((target - h + 540) % 360) - 180;
  return h + Math.sign(d) * Math.min(Math.abs(d), amt);
}

const rampCache = new Map();
// Renvoie [contour, ombre, base, lumière] en tableaux RGB
export function ramp(hex) {
  if (rampCache.has(hex)) return rampCache.get(hex);
  const base = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(base);
  const warm = h < 50 || h > 330;
  const shadow = hslToRgb([shiftHue(h, 250, warm ? 4 : 14), Math.min(1, warm ? s * 0.85 : s * 1.05 + 0.04), Math.max(0, l * (warm ? 0.8 : 0.74))]);
  const outline = hslToRgb([shiftHue(h, 250, 24), Math.min(1, s * 0.9 + 0.1), Math.max(0.04, l * 0.38)]);
  const light = hslToRgb([shiftHue(h, 50, 10), s * 0.92, Math.min(0.96, l + (1 - l) * 0.32)]);
  const r = [outline, shadow, base, light];
  rampCache.set(hex, r);
  return r;
}

export function rgbStr([r, g, b], a = 1) {
  return a === 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
}

export function mix(a, b, t) {
  return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
}

export function shade(hex, f) {
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  return hslToRgb([h, s, Math.max(0, Math.min(1, l * f))]);
}

// Rampe 4 tons dans l'esprit du guide de style : [ombre froide, sombre, base, lumière chaude].
const R4 = new Map();
export function rampOf(hex) {
  let r = R4.get(hex);
  if (r) return r;
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  const warm = h < 50 || h > 330;
  const gray = s < 0.12;
  const toward = (a, t, k) => { let d = ((t - a + 540) % 360) - 180; return a + Math.sign(d) * Math.min(Math.abs(d), k); };
  const light = hslToRgb([gray ? h : toward(h, 55, warm ? 6 : 10), Math.min(1, s * 1.02), Math.min(0.97, l + 0.12 + (1 - l) * 0.08)]);
  const base = hexToRgb(hex);
  const dark = hslToRgb([gray ? toward(h, 230, 20) : toward(h, 235, warm ? 5 : 10), gray ? Math.max(s, 0.08) : s * 0.95, Math.max(0.06, l - 0.15)]);
  const shadow = hslToRgb([gray ? toward(h, 235, 30) : toward(h, 240, warm ? 10 : 22), gray ? Math.max(s, 0.12) : s * 0.85, Math.max(0.04, l * 0.42)]);
  r = [shadow, dark, base, light];
  R4.set(hex, r);
  return r;
}

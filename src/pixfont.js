// Petite police pixel 3x5 pour les enseignes des bâtiments
const G = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110',
  '4': '101101111001001', '5': '111100110001110', '6': '011100111101111', '7': '111001010010010', '8': '111101111101111',
  '9': '111101111001110', ' ': '000000000000000', '-': '000000111000000', '!': '010010010000010', "'": '010010000000000',
  '.': '000000000000010', ':': '000010000010000', '&': '010101010101011', '+': '000010111010000',
};
const ACC = { 'É': 'E', 'È': 'E', 'Ê': 'E', 'À': 'A', 'Â': 'A', 'Ô': 'O', 'Û': 'U', 'Ç': 'C', 'Î': 'I' };

export function textWidth(str) { return str.length * 4 - 1; }

export function drawPixelText(ctx, str, x, y, color) {
  ctx.fillStyle = color;
  str = str.toUpperCase();
  for (let i = 0; i < str.length; i++) {
    let ch = str[i];
    const accent = ACC[ch] !== undefined && 'ÉÈÊ'.includes(ch);
    if (ACC[ch]) ch = ACC[ch];
    const g = G[ch] || G[' '];
    for (let k = 0; k < 15; k++) if (g[k] === '1') ctx.fillRect(x + i * 4 + (k % 3), y + Math.floor(k / 3), 1, 1);
    if (accent) ctx.fillRect(x + i * 4 + 1, y - 2, 1, 1);
  }
}

// Masque d'un texte (pour peindre une enseigne directement sur une façade en volume) :
// renvoie { w, h: 5, at(x, y) } avec x, y en pixels de police.
export function glyphMask(str) {
  str = str.toUpperCase();
  const w = textWidth(str);
  return {
    w, h: 5,
    at(x, y) {
      if (x < 0 || y < 0 || x >= w || y >= 5) return false;
      const i = Math.floor(x / 4), k = x % 4;
      if (k === 3) return false;
      let ch = str[i];
      if (ACC[ch]) ch = ACC[ch];
      const g = G[ch] || G[' '];
      return g[y * 3 + k] === '1';
    },
  };
}

// Atelier des Ombis : créateur de personnage (calques PixelLab), aperçu qui tourne dans les 8 directions
import { CATALOG, NONE, SKINS, HAIR_COLORS, CLOTH_COLORS, SHOE_COLORS, getSheet, randomConfig, normalize, FRAME_W, FRAME_H, ANCHOR_X, ANCHOR_Y, DIRS, frameCol, DENSITY } from './ombis.js';
import { WEAPONS, drawArmed, handOf, weaponFrame } from './weapons.js';

const PAD = 32; // marge de l'aperçu de chaque côté : l'épée dépasse de la case

// zone de vignette : 'head' (tête et chapeau) ou 'body' (buste)
const TABS = [
  { id: 'tete', label: 'Tête', rows: [
    { key: 'skin', label: 'Peau', colors: SKINS },
    { key: 'extra', label: 'Accessoire', cat: 'extra', zone: 'head' },
  ] },
  { id: 'cheveux', label: 'Cheveux', rows: [
    { key: 'hair', label: 'Coiffure', cat: 'hair', zone: 'head', dir: 1 },
    { key: 'hairColor', label: 'Couleur', colors: HAIR_COLORS },
  ] },
  { id: 'barbe', label: 'Barbe', rows: [
    { key: 'beard', label: 'Barbe', cat: 'beard', zone: 'head' },
    { key: 'beardColor', label: 'Couleur', colors: HAIR_COLORS, auto: 'Comme les cheveux' },
  ] },
  { id: 'chapeau', label: 'Chapeau', rows: [
    { key: 'hat', label: 'Chapeau', cat: 'hat', zone: 'head' },
    { key: 'hatColor', label: 'Couleur', colors: CLOTH_COLORS, auto: "D'origine" },
  ] },
  { id: 'tenue', label: 'Tenue', rows: [
    { key: 'top', label: 'Haut', cat: 'top', zone: 'body' },
    { key: 'topColor', label: 'Couleur du haut', colors: CLOTH_COLORS, auto: "D'origine" },
    { key: 'shirt', label: 'Veste', colors: CLOTH_COLORS },
    { key: 'pants', label: 'Pantalon', colors: CLOTH_COLORS },
    { key: 'shoes', label: 'Chaussures', colors: SHOE_COLORS },
  ] },
  { id: 'arme', label: 'Arme', rows: [
    { key: 'weapon', label: 'Arme', weapons: true },
  ] },
];

export class Creator {
  constructor(game) {
    this.game = game;
    this.el = document.getElementById('creator');
    this.preview = this.el.querySelector('canvas');
    this.pctx = this.preview.getContext('2d');
    this.isOpen = false;
    this.tab = 'cheveux';
    this.dir = 0; this.walk = false; this.t = 0; this.autoRot = true;
    this.el.querySelector('.ok').onclick = () => this.close(true);
    this.el.querySelector('.cancel').onclick = () => this.close(false);
    this.el.querySelector('.rnd').onclick = () => { this.cfg = randomConfig(); this.renderPanel(); };
    this.el.querySelector('.rotl').onclick = () => { this.autoRot = false; this.dir = (this.dir + 1) % 8; };
    this.el.querySelector('.rotr').onclick = () => { this.autoRot = false; this.dir = (this.dir + 7) % 8; };
    this.el.querySelector('.walk').onclick = () => { this.walk = !this.walk; };
    this.el.querySelector('.save').onclick = () => {
      const name = prompt('Nom de ce Ombi ?', `Ombi ${this.game.save.collection.length + 1}`);
      if (!name) return;
      this.game.save.collection.push({ cfg: { ...this.cfg }, name }); this.game.persist(); this.game.toast(`${name} ajouté à la collection`);
    };
  }
  open(cfg, cb) {
    this.cfg = normalize(cfg); this.cb = cb; this.isOpen = true; this.game.paused = true;
    this.el.classList.add('on');
    this.renderPanel();
  }
  close(ok) {
    this.el.classList.remove('on'); this.isOpen = false; this.game.paused = false;
    if (ok && this.cb) this.cb({ ...this.cfg });
  }
  set(key, v) { this.cfg = { ...this.cfg, [key]: v }; this.renderPanel(); }
  thumb(cfg, row) {
    const D = DENSITY, W = 30 * D, H = (row.zone === 'body' ? 30 : 26) * D;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const sh = getSheet(cfg); sh.ensure();
    const d = row.dir || 0;
    const sy = ANCHOR_Y - (row.zone === 'body' ? 34 : 58) * D;
    const y0 = Math.max(0, sy), sx = ANCHOR_X - W / 2;
    cv.getContext('2d').drawImage(sh.canvas, sx, d * FRAME_H + y0, W, H, 0, y0 - sy, W, H);
    return cv;
  }
  // vignette d'arme : la figurine de profil, cadrée sur l'arme (ou sur la main vide)
  weaponThumb(cfg, key) {
    const D = DENSITY, S = 24 * D, row = 2;
    const tmp = document.createElement('canvas'); tmp.width = FRAME_W + 2 * PAD; tmp.height = FRAME_H;
    const sh = getSheet(cfg); sh.ensure();
    drawArmed(tmp.getContext('2d'), sh, key, row, 0, PAD, 0);
    const hd = handOf(row, 0), wf = key && weaponFrame(key, row, 0);
    let cx = PAD + (hd ? hd.cx : ANCHOR_X), cy = hd ? hd.cy : ANCHOR_Y - 50 * D;
    if (wf) { cx = cx * 0.3 + (PAD + wf.x + wf.canvas.width / 2) * 0.7; cy = (cy + wf.y + wf.canvas.height / 2) / 2; }
    const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
    cv.getContext('2d').drawImage(tmp, Math.round(cx - S / 2), Math.round(cy - S / 2), S, S, 0, 0, S, S);
    return cv;
  }
  renderPanel() {
    const tabs = this.el.querySelector('.tabs');
    tabs.innerHTML = '';
    for (const t of TABS) {
      const b = document.createElement('button'); b.textContent = t.label; b.className = t.id === this.tab ? 'sel' : '';
      b.onclick = () => { this.tab = t.id; this.renderPanel(); };
      tabs.appendChild(b);
    }
    const body = this.el.querySelector('.opts');
    body.innerHTML = '';
    const tab = TABS.find(t => t.id === this.tab);
    for (const row of tab.rows) {
      const h = document.createElement('h4'); h.textContent = row.label; body.appendChild(h);
      const wrap = document.createElement('div'); wrap.className = row.colors ? 'swatches' : 'chips';
      if (row.colors) {
        if (row.auto) {
          const s = document.createElement('button'); s.className = 'auto' + (!this.cfg[row.key] ? ' sel' : ''); s.title = row.auto; s.textContent = '↺';
          s.onclick = () => this.set(row.key, ''); wrap.appendChild(s);
        }
        for (const c of row.colors) {
          const s = document.createElement('button'); s.style.background = c; s.className = this.cfg[row.key] === c ? 'sel' : '';
          s.onclick = () => this.set(row.key, c);
          wrap.appendChild(s);
        }
      } else if (row.weapons) {
        for (const o of [{ key: '', name: 'Aucune' }, ...WEAPONS]) {
          const s = document.createElement('button'); s.className = (this.cfg.weapon || '') === o.key ? 'sel' : '';
          s.appendChild(this.weaponThumb(this.cfg, o.key));
          const l = document.createElement('span'); l.textContent = o.name; s.appendChild(l);
          s.onclick = () => this.set('weapon', o.key);
          wrap.appendChild(s);
        }
      } else {
        for (const o of [{ key: '', name: NONE[row.cat] }, ...CATALOG[row.cat]]) {
          const s = document.createElement('button'); s.className = (this.cfg[row.key] || '') === o.key ? 'sel' : '';
          s.appendChild(this.thumb({ ...this.cfg, [row.key]: o.key }, row));
          const l = document.createElement('span'); l.textContent = o.name; s.appendChild(l);
          s.onclick = () => this.set(row.key, o.key);
          wrap.appendChild(s);
        }
      }
      body.appendChild(wrap);
    }
    this.sheet = getSheet(this.cfg);
  }
  tick(dt) {
    this.t += dt;
    if (this.autoRot && Math.floor(this.t / 0.9) !== this.lastRot) { this.lastRot = Math.floor(this.t / 0.9); this.dir = this.lastRot % 8; }
    const col = frameCol(this.walk, this.t);
    if (this.preview.width !== FRAME_W + 2 * PAD) { this.preview.width = FRAME_W + 2 * PAD; this.preview.height = FRAME_H; }
    this.sheet.ensure();
    this.pctx.clearRect(0, 0, this.preview.width, FRAME_H);
    drawArmed(this.pctx, this.sheet, this.cfg.weapon, this.dir, col, PAD, 0);
    this.el.querySelector('.dirlbl').textContent = DIRS[this.dir];
  }
}

// Atelier des Ombis : créateur de personnage avec aperçu qui tourne dans les 8 directions
import { pixelLabModels } from './pixellab.js';
import { HAIRS, BEARDS, HATS, FACES, TOPS, SKINS, HAIR_COLORS, CLOTH_COLORS, getSheet, randomConfig, FRAME_W, FRAME_H, DIRS } from './figure.js';

const TABS = [
  { id: 'tete', label: 'Tête', rows: [
    { key: 'skin', label: 'Peau', colors: SKINS },
    { key: 'face', label: 'Visage', opts: FACES },
  ] },
  { id: 'cheveux', label: 'Cheveux', rows: [
    { key: 'hair', label: 'Coiffure', opts: HAIRS },
    { key: 'hairColor', label: 'Couleur', colors: HAIR_COLORS },
    { key: 'beard', label: 'Barbe', opts: BEARDS },
  ] },
  { id: 'chapeau', label: 'Chapeau', rows: [
    { key: 'hat', label: 'Chapeau', opts: HATS },
    { key: 'hatColor', label: 'Couleur', colors: CLOTH_COLORS },
  ] },
  { id: 'tenue', label: 'Tenue', rows: [
    { key: 'top', label: 'Haut', opts: TOPS },
    { key: 'shirt', label: 'Couleur haut', colors: CLOTH_COLORS },
    { key: 'detail', label: 'Détail', colors: CLOTH_COLORS },
    { key: 'pants', label: 'Bas', colors: CLOTH_COLORS },
    { key: 'shoes', label: 'Chaussures', colors: ['#1d1d22', '#5a3a22', '#f4f1ea', '#d8352a', '#2f6fd6', '#f2c43a', '#4caf50'] },
  ] },
];

export class Creator {
  constructor(game) {
    this.game = game;
    this.el = document.getElementById('creator');
    this.preview = this.el.querySelector('canvas');
    this.pctx = this.preview.getContext('2d');
    this.preview.width = FRAME_W; this.preview.height = FRAME_H;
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
    this.cfg = { ...cfg }; this.cb = cb; this.isOpen = true; this.game.paused = true;
    this.el.classList.add('on');
    this.renderPanel();
  }
  close(ok) {
    this.el.classList.remove('on'); this.isOpen = false; this.game.paused = false;
    if (ok && this.cb) this.cb({ ...this.cfg });
  }
  renderPanel() {
    const tabs = this.el.querySelector('.tabs');
    tabs.innerHTML = '';
    const tabsList = Object.keys(pixelLabModels).length ? [...TABS, { id: 'pixellab', label: 'PixelLab', rows: [] }] : TABS;
    for (const t of tabsList) {
      const b = document.createElement('button'); b.textContent = t.label; b.className = t.id === this.tab ? 'sel' : '';
      b.onclick = () => { this.tab = t.id; this.renderPanel(); };
      tabs.appendChild(b);
    }
    const body = this.el.querySelector('.opts');
    body.innerHTML = '';
    if (this.tab === 'pixellab') { this.renderPixelLab(body); return; }
    const tab = TABS.find(t => t.id === this.tab);
    for (const row of tab.rows) {
      const h = document.createElement('h4'); h.textContent = row.label; body.appendChild(h);
      const wrap = document.createElement('div'); wrap.className = row.colors ? 'swatches' : 'chips';
      if (row.colors) for (const c of row.colors) {
        const s = document.createElement('button'); s.style.background = c; s.className = this.cfg[row.key] === c ? 'sel' : '';
        s.onclick = () => { this.cfg[row.key] = c; delete this.cfg.pixellab; this.renderPanel(); };
        wrap.appendChild(s);
      } else for (const [k, label] of Object.entries(row.opts)) {
        const s = document.createElement('button'); s.className = this.cfg[row.key] === k ? 'sel' : '';
        // vignette : rendu de face avec cette option
        const cv = document.createElement('canvas'); cv.width = FRAME_W; cv.height = 22;
        const cfg = { ...this.cfg, [row.key]: k };
        const sh = getSheet(cfg); sh.ensure(this.tab === 'cheveux' && row.key === 'hair' ? 1 : 0, 0);
        const d = this.tab === 'cheveux' && row.key === 'hair' ? 1 : 0;
        cv.getContext('2d').drawImage(sh.canvas, 0, d * FRAME_H, FRAME_W, 22, 0, 0, FRAME_W, 22);
        if (row.key === 'top') { cv.height = 26; cv.getContext('2d').drawImage(sh.canvas, 0, 14, FRAME_W, 26, 0, 0, FRAME_W, 26); }
        s.appendChild(cv);
        const l = document.createElement('span'); l.textContent = label; s.appendChild(l);
        s.onclick = () => { this.cfg[row.key] = k; delete this.cfg.pixellab; this.renderPanel(); };
        wrap.appendChild(s);
      }
      body.appendChild(wrap);
    }
    this.sheet = getSheet(this.cfg);
  }
  renderPixelLab(body) {
    const h = document.createElement('h4'); h.textContent = 'Modèles générés avec PixelLab'; body.appendChild(h);
    const wrap = document.createElement('div'); wrap.className = 'chips';
    const none = document.createElement('button'); none.className = this.cfg.pixellab ? '' : 'sel';
    none.innerHTML = '<span>Rendu du jeu</span>'; none.onclick = () => { delete this.cfg.pixellab; this.renderPanel(); };
    wrap.appendChild(none);
    for (const [id, m] of Object.entries(pixelLabModels)) {
      const b = document.createElement('button'); b.className = this.cfg.pixellab === id ? 'sel' : '';
      const img = m.idle[0].cloneNode(); img.style.cssText = 'width:60px;image-rendering:pixelated';
      const l = document.createElement('span'); l.textContent = m.name;
      b.append(img, l);
      b.onclick = () => { this.cfg.pixellab = id; this.renderPanel(); };
      wrap.appendChild(b);
    }
    body.appendChild(wrap);
    this.sheet = getSheet(this.cfg);
  }
  tick(dt) {
    this.t += dt;
    if (this.autoRot && Math.floor(this.t / 0.9) !== this.lastRot) { this.lastRot = Math.floor(this.t / 0.9); this.dir = this.lastRot % 8; }
    const col = this.walk ? 2 + (Math.floor(this.t * 8) % 4) : Math.floor(this.t * 1.5) % 2;
    const m = this.cfg.pixellab && pixelLabModels[this.cfg.pixellab];
    if (m) {
      const img = this.walk && m.walk[this.dir]?.length ? m.walk[this.dir][Math.floor(this.t * 8) % m.walk[this.dir].length] : m.idle[this.dir];
      if (this.preview.width !== m.w) { this.preview.width = m.w; this.preview.height = m.h; }
      this.pctx.clearRect(0, 0, m.w, m.h); if (img) this.pctx.drawImage(img, 0, 0);
      this.el.querySelector('.dirlbl').textContent = DIRS[this.dir];
      return;
    }
    if (this.preview.width !== FRAME_W) { this.preview.width = FRAME_W; this.preview.height = FRAME_H; }
    this.sheet.ensure(this.dir, col);
    this.pctx.clearRect(0, 0, FRAME_W, FRAME_H);
    this.pctx.drawImage(this.sheet.canvas, col * FRAME_W, this.dir * FRAME_H, FRAME_W, FRAME_H, 0, 0, FRAME_W, FRAME_H);
    this.el.querySelector('.dirlbl').textContent = DIRS[this.dir];
  }
}

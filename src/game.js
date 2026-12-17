import { World, TILE, mulberry32, T } from './world.js';
import { getSheet, pumpSheets, FRAME_W, FRAME_H, ANCHOR_X, ANCHOR_Y, COLS, randomConfig, DEFAULT_CONFIG } from './figure.js';
import { Creator } from './creator.js';
import { loadPixelLab, pixelLabFrame } from './pixellab.js';
import { Input } from './input.js';

const SAVE_KEY = 'ombicity-save-v1';
const LINES = [
  'Belle journée à Ombicity !', "Tu as vu la fontaine de la mairie ?", "J'adore les croissants de la boulangerie.",
  "On dit qu'il y a des pièces cachées sur la plage.", "Les pompiers lavent leur camion tous les mardis.",
  "Mon chapeau ? Fait main, à L'Atelier !", "Attention en traversant, regarde bien !", "Le parc est magnifique au coucher du soleil.",
  "Je cherche mon chat… tu l'as vu ?", "Il paraît que le marché a des tomates géantes.", "Bonjour voisin !", "Quelle belle coupe de cheveux !",
  "La nuit, les lampadaires font briller la ville.", "Je vais à la plage, tu viens ?", "J'ai perdu mes clés quelque part…",
  "L'école finit à 16h30.", "Tu devrais passer à L'Atelier pour changer de look !", "Ombicity, c'est la plus belle ville du monde.",
];

const DIR_FROM_VEC = (dx, dy) => {
  // 0=S,1=SE,2=E,3=NE,4=N,5=NO,6=O,7=SO
  const a = Math.atan2(dx, dy); // 0 = vers le bas
  let i = Math.round(a / (Math.PI / 4));
  i = ((i % 8) + 8) % 8;
  return i;
};

class Ombi {
  constructor(cfg, x, y, name) {
    this.cfg = cfg; this.x = x; this.y = y; this.dir = 0; this.moving = false; this.t = Math.random() * 10;
    this.name = name; this.sheet = getSheet(cfg); this.say = null; this.sayT = 0;
    this.speed = 52;
    this.ai = { t: 0, vx: 0, vy: 0 };
  }
  setConfig(cfg) { this.cfg = cfg; this.sheet = getSheet(cfg); }
}

export class Game {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = new World(745576);
    this.input = new Input(this);
    this.cam = { x: 0, y: 0 };
    this.time = 0.3; // 0..1 (0.25 = matin, 0.5 midi, 0.8 soir)
    this.load();
    const sp = this.findSpawn(19 * TILE + 120, 22 * TILE);
    this.player = new Ombi(this.save.player, sp[0], sp[1], 'Moi');
    this.player.speed = 78;
    const Q = new URLSearchParams(location.search);
    if (Q.has('x')) { const s2 = this.findSpawn(+Q.get('x') * TILE, +Q.get('y') * TILE); this.player.x = s2[0]; this.player.y = s2[1]; }
    if (Q.has('t')) this.time = +Q.get('t');
    this.npcs = [];
    const R = mulberry32(2024);
    const names = ['Léa', 'Hugo', 'Nina', 'Tom', 'Jade', 'Lucas', 'Zoé', 'Malo', 'Inès', 'Noah', 'Lina', 'Sacha', 'Rose', 'Gabin', 'Alma', 'Paul', 'Mila', 'Adam', 'Iris', 'Jules', 'Elsa', 'Nils', 'Yara', 'Oscar', 'Lou', 'Basile', 'Anna', 'Marius'];
    for (let i = 0; i < 40; i++) {
      const [tx, ty] = this.world.spawnPoints[Math.floor(R() * this.world.spawnPoints.length)];
      this.npcs.push(new Ombi(randomConfig(R), tx * TILE + 8, ty * TILE + 10, names[i % names.length]));
    }
    // pièces
    this.coins = [];
    const CR = mulberry32(7);
    for (let i = 0; i < 60; i++) {
      const [tx, ty] = this.world.spawnPoints[Math.floor(CR() * this.world.spawnPoints.length)];
      const id = `c${i}`;
      if (!this.save.coinsTaken.includes(id)) this.coins.push({ id, x: tx * TILE + 8, y: ty * TILE + 10 });
    }
    // pièces sur la plage (bonus)
    for (let i = 0; i < 15; i++) {
      const x = 2 + Math.floor(CR() * (this.world.w - 4)), y = this.world.h - 8 + Math.floor(CR() * 3);
      if (this.world.t(x, y) !== T.SAND) continue;
      const id = `p${i}`;
      if (!this.save.coinsTaken.includes(id)) this.coins.push({ id, x: x * TILE + 8, y: y * TILE + 10 });
    }
    this.totalCoins = 75;
    this.creator = new Creator(this);
    this.ui();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.last = performance.now();
    loadPixelLab().then(n => { if (n) this.toast(`${n} sprites PixelLab chargés`); });
    requestAnimationFrame(t => this.loop(t));
    const Q2 = new URLSearchParams(location.search);
    if (Q2.get('ui') === 'creator') this.creator.open(this.player.cfg, () => {});
    if (Q2.get('ui') === 'menu') this.openMenu();
  }

  // ---------- Sauvegarde ----------
  load() {
    try { this.save = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { this.save = null; }
    if (!this.save) this.save = { player: { ...DEFAULT_CONFIG }, collection: [], coins: 0, coinsTaken: [], talked: [] };
    this.save.collection ||= []; this.save.coinsTaken ||= []; this.save.talked ||= [];
  }
  persist() { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); this.updateHud(); }

  findSpawn(x, y) {
    let best = null, bd = 1e18;
    for (const [tx, ty] of this.world.spawnPoints) {
      const d = (tx * TILE - x) ** 2 + (ty * TILE - y) ** 2;
      if (d < bd) { bd = d; best = [tx * TILE + 8, ty * TILE + 10]; }
    }
    return best;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const W = innerWidth, H = innerHeight;
    // échelle entière : ~220 pixels d'art en hauteur
    const target = 220;
    this.scale = Math.max(2, Math.round((H * dpr) / target));
    this.vw = Math.ceil((W * dpr) / this.scale);
    this.vh = Math.ceil((H * dpr) / this.scale);
    this.cv.width = this.vw; this.cv.height = this.vh;
    this.cv.style.width = W + 'px'; this.cv.style.height = H + 'px';
    this.ctx.imageSmoothingEnabled = false;
    this.portrait = H > W;
    document.body.classList.toggle('portrait', this.portrait);
  }

  // ---------- Interface ----------
  ui() {
    this.hud = document.getElementById('hud');
    this.bubble = document.getElementById('bubble');
    this.toastEl = document.getElementById('toast');
    document.getElementById('btn-menu').onclick = () => this.openMenu();
    document.getElementById('btn-act').addEventListener('pointerdown', e => { e.preventDefault(); this.action(); });
    this.menu = document.getElementById('menu');
    this.menu.querySelector('[data-a=creer]').onclick = () => { this.closeMenu(); this.creator.open(this.player.cfg, cfg => { this.player.setConfig(cfg); this.save.player = cfg; this.persist(); }); };
    this.menu.querySelector('[data-a=collection]').onclick = () => { this.closeMenu(); this.openCollection(); };
    this.menu.querySelector('[data-a=fermer]').onclick = () => this.closeMenu();
    this.menu.querySelector('[data-a=plein]').onclick = () => { document.documentElement.requestFullscreen?.().catch(() => {}); screen.orientation?.lock?.('landscape').catch(() => {}); this.closeMenu(); };
    this.updateHud();
  }
  updateHud() {
    const hours = Math.floor(this.time * 24), mins = Math.floor((this.time * 24 % 1) * 60);
    this.hud.innerHTML = `<span>🪙 ${this.save.coins}/${this.totalCoins}</span><span>👥 ${this.save.talked.length}/${this.npcs?.length || 0}</span><span>🧸 ${this.save.collection.length}</span><span>🕐 ${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}</span>`;
  }
  toast(msg) {
    this.toastEl.textContent = msg; this.toastEl.classList.add('on');
    clearTimeout(this.toastT); this.toastT = setTimeout(() => this.toastEl.classList.remove('on'), 2200);
  }
  openMenu() { this.menu.classList.add('on'); this.paused = true; }
  closeMenu() { this.menu.classList.remove('on'); this.paused = false; }

  openCollection() {
    const el = document.getElementById('collection');
    const list = el.querySelector('.grid');
    list.innerHTML = '';
    const all = [{ cfg: this.save.player, name: 'Moi', me: true }, ...this.save.collection];
    all.forEach((it, idx) => {
      const card = document.createElement('div');
      card.className = 'card';
      const cv = document.createElement('canvas');
      cv.width = FRAME_W; cv.height = FRAME_H;
      const sheet = getSheet(it.cfg); sheet.ensure(0, 0);
      cv.getContext('2d').drawImage(sheet.canvas, 0, 0, FRAME_W, FRAME_H, 0, 0, FRAME_W, FRAME_H);
      card.appendChild(cv);
      const lbl = document.createElement('div'); lbl.textContent = it.name; card.appendChild(lbl);
      if (!it.me) {
        const b1 = document.createElement('button'); b1.textContent = 'Jouer'; b1.onclick = () => {
          this.save.player = { ...it.cfg }; this.player.setConfig(this.save.player); this.persist(); el.classList.remove('on'); this.paused = false; this.toast(`Tu joues ${it.name} !`);
        };
        const b2 = document.createElement('button'); b2.textContent = '✕'; b2.className = 'del'; b2.onclick = () => {
          this.save.collection.splice(idx - 1, 1); this.persist(); this.openCollection();
        };
        card.append(b1, b2);
      } else {
        const b1 = document.createElement('button'); b1.textContent = 'Sauver'; b1.onclick = () => {
          this.save.collection.push({ cfg: { ...this.save.player }, name: `Ombi ${this.save.collection.length + 1}` }); this.persist(); this.openCollection(); this.toast('Ajouté à la collection');
        };
        card.append(b1);
      }
      list.appendChild(card);
    });
    el.querySelector('.close').onclick = () => { el.classList.remove('on'); this.paused = false; };
    el.classList.add('on'); this.paused = true;
  }

  action() {
    if (this.paused) return;
    const p = this.player;
    // devant L'Atelier -> créateur
    for (const b of this.world.buildings) {
      if (b.kind !== 'atelier') continue;
      const dx = (b.doorTile[0] * TILE + 8) - p.x, dy = (b.doorTile[1] * TILE + 4) - p.y;
      if (dx * dx + dy * dy < 30 * 30) {
        this.creator.open(p.cfg, cfg => { p.setConfig(cfg); this.save.player = cfg; this.persist(); });
        return;
      }
    }
    // habitant le plus proche
    let best = null, bd = 34 * 34;
    for (const n of this.npcs) {
      const d = (n.x - p.x) ** 2 + (n.y - p.y) ** 2;
      if (d < bd) { bd = d; best = n; }
    }
    if (best) this.talkTo(best);
    else this.toast("Personne à qui parler ici");
  }

  talkTo(n) {
    const p = this.player;
    n.dir = DIR_FROM_VEC(p.x - n.x, p.y - n.y);
    n.ai.t = 3; n.ai.vx = 0; n.ai.vy = 0; n.moving = false;
    n.say = LINES[Math.floor(Math.random() * LINES.length)]; n.sayT = 4;
    if (!this.save.talked.includes(n.name + this.npcs.indexOf(n))) { this.save.talked.push(n.name + this.npcs.indexOf(n)); this.persist(); }
    // bulle avec actions
    this.bubble.innerHTML = '';
    const t = document.createElement('div'); t.className = 'txt'; t.innerHTML = `<b>${n.name}</b> : ${n.say}`;
    const b1 = document.createElement('button'); b1.textContent = '🧸 Ajouter à ma collection';
    b1.onclick = () => { this.save.collection.push({ cfg: { ...n.cfg }, name: n.name }); this.persist(); this.toast(`${n.name} rejoint ta collection !`); this.bubble.classList.remove('on'); };
    const b2 = document.createElement('button'); b2.textContent = '👕 Copier son look';
    b2.onclick = () => { p.setConfig({ ...n.cfg }); this.save.player = { ...n.cfg }; this.persist(); this.bubble.classList.remove('on'); this.toast('Nouveau look !'); };
    const b3 = document.createElement('button'); b3.textContent = 'OK'; b3.onclick = () => this.bubble.classList.remove('on');
    this.bubble.append(t, b1, b2, b3);
    this.bubble.classList.add('on');
    clearTimeout(this.bubbleT); this.bubbleT = setTimeout(() => this.bubble.classList.remove('on'), 7000);
  }

  // ---------- Mise à jour ----------
  moveEntity(e, vx, vy, dt) {
    const W = this.world;
    const nx = e.x + vx * dt, ny = e.y + vy * dt;
    const r = 4;
    const free = (x, y) => !W.solidAt(x - r, y) && !W.solidAt(x + r, y) && !W.solidAt(x - r, y - 3) && !W.solidAt(x + r, y - 3);
    let moved = false;
    if (free(nx, e.y)) { e.x = nx; moved = true; }
    if (free(e.x, ny)) { e.y = ny; moved = true; }
    return moved;
  }

  update(dt) {
    this.time = (this.time + dt / 480) % 1; // une journée = 8 minutes
    this.t = (this.t || 0) + dt;
    const p = this.player;
    const { x: ix, y: iy } = this.input.vector();
    const mag = Math.hypot(ix, iy);
    if (mag > 0.15 && !this.paused) {
      const sp = p.speed * Math.min(1, mag) * (this.input.run ? 1.6 : 1);
      this.moveEntity(p, ix / mag * sp, iy / mag * sp, dt);
      p.dir = DIR_FROM_VEC(ix, iy);
      p.moving = true;
      p.t += dt * sp / 52;
    } else { p.moving = false; p.t += dt; }

    for (const n of this.npcs) {
      n.ai.t -= dt; n.sayT -= dt;
      if (n.ai.t <= 0) {
        if (Math.random() < 0.4) { n.ai.vx = 0; n.ai.vy = 0; n.ai.t = 1 + Math.random() * 3; }
        else {
          const d = Math.floor(Math.random() * 8), a = d * Math.PI / 4;
          n.ai.vx = Math.sin(a); n.ai.vy = Math.cos(a); n.ai.t = 1 + Math.random() * 3;
        }
      }
      if (n.ai.vx || n.ai.vy) {
        // reste sur les zones piétonnes
        const tx = Math.floor((n.x + n.ai.vx * 10) / TILE), ty = Math.floor((n.y + n.ai.vy * 10) / TILE);
        const t = this.world.t(tx, ty);
        if (t === T.ROAD || t === T.WATER || !this.moveEntity(n, n.ai.vx * 32, n.ai.vy * 32, dt)) { n.ai.t = 0; n.moving = false; }
        else { n.moving = true; n.dir = DIR_FROM_VEC(n.ai.vx, n.ai.vy); }
      } else n.moving = false;
      n.t += dt;
    }
    // pièces
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      if ((c.x - p.x) ** 2 + (c.y - p.y) ** 2 < 11 * 11) {
        this.coins.splice(i, 1);
        this.save.coins++; this.save.coinsTaken.push(c.id); this.persist();
        this.sparks.push({ x: c.x, y: c.y - 8, t: 0.5 });
        if (this.save.coins === this.totalCoins) this.toast('🏆 Toutes les pièces trouvées !');
      }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) { this.sparks[i].t -= dt; if (this.sparks[i].t <= 0) this.sparks.splice(i, 1); }
    // caméra
    this.cam.x = Math.round(Math.max(0, Math.min(this.world.w * TILE - this.vw, p.x - this.vw / 2)));
    this.cam.y = Math.round(Math.max(0, Math.min(this.world.h * TILE - this.vh, p.y - 20 - this.vh / 2)));
    if (Math.floor(this.t * 2) !== this.hudTick) { this.hudTick = Math.floor(this.t * 2); this.updateHud(); }
  }

  // ---------- Rendu ----------
  drawOmbi(g, e) {
    const col = e.moving ? 2 + (Math.floor(e.t * 8) % 4) : Math.floor(e.t * 1.5) % 2;
    const x = Math.round(e.x - this.cam.x), y = Math.round(e.y - this.cam.y);
    // ombre
    g.fillStyle = 'rgba(20,30,40,.28)';
    g.fillRect(x - 6, y - 1, 12, 3); g.fillRect(x - 4, y - 2, 8, 5);
    const pl = pixelLabFrame(e.cfg, e.dir, e.moving ? 'walk' : 'idle', e.t);
    if (pl) { g.drawImage(pl.img, pl.sx, pl.sy, pl.w, pl.h, x - pl.ax, y - pl.ay, pl.w, pl.h); return; }
    e.sheet.ensure(e.dir, col);
    g.drawImage(e.sheet.canvas, col * FRAME_W, e.dir * FRAME_H, FRAME_W, FRAME_H, x - ANCHOR_X, y - ANCHOR_Y, FRAME_W, FRAME_H);
  }

  render() {
    const g = this.ctx, W = this.world, cx = this.cam.x, cy = this.cam.y;
    g.drawImage(W.ground, cx, cy, this.vw, this.vh, 0, 0, this.vw, this.vh);
    // reflets animés de l'eau
    const t = this.t;
    g.fillStyle = 'rgba(220,240,255,.55)';
    const tx0 = Math.floor(cx / TILE), ty0 = Math.floor(cy / TILE);
    for (let ty = ty0; ty < ty0 + this.vh / TILE + 2; ty++) for (let tx = tx0; tx < tx0 + this.vw / TILE + 2; tx++) {
      if (W.t(tx, ty) !== T.WATER || ty >= W.h || tx >= W.w) continue;
      const ph = Math.sin(t * 1.6 + tx * 0.9 + ty * 1.7);
      if (ph > 0.3) g.fillRect(tx * TILE - cx + 3 + Math.round(ph * 3), ty * TILE - cy + 6 + ((tx + ty) % 3) * 3, 4, 1);
    }
    // objets triés par profondeur
    const vis = [];
    const inView = (x, y, m = 80) => x > cx - m && x < cx + this.vw + m && y > cy - m && y < cy + this.vh + 160;
    for (const b of W.buildings) if (inView(b.px + b.w * 8, b.py, b.w * 16)) vis.push({ y: b.py, b });
    for (const p of W.props) if (inView(p.x, p.y)) vis.push({ y: p.flat ? p.y - 1000 : p.y, p });
    for (const n of this.npcs) if (inView(n.x, n.y)) vis.push({ y: n.y, e: n });
    vis.push({ y: this.player.y, e: this.player });
    for (const c of this.coins) if (inView(c.x, c.y)) vis.push({ y: c.y, c });
    vis.sort((a, b) => a.y - b.y);
    for (const v of vis) {
      if (v.b) g.drawImage(v.b.sprite, v.b.px - cx, v.b.py - v.b.sprite.height - cy);
      else if (v.p) {
        const p = v.p;
        g.drawImage(p.sprite, Math.round(p.x - p.ox - cx), Math.round(p.y - p.oy - cy));
        if (p.anim === 'fountain') {
          g.fillStyle = '#e0f4ff';
          for (let i = 0; i < 4; i++) { const a = t * 3 + i * 1.6; g.fillRect(Math.round(p.x - cx + Math.sin(a) * 6), Math.round(p.y - p.oy - cy + 4 + ((t * 20 + i * 5) % 10)), 1, 1); }
        }
      } else if (v.e) this.drawOmbi(g, v.e);
      else if (v.c) {
        const c = v.c, x = Math.round(c.x - cx), y = Math.round(c.y - cy - 6 + Math.sin(t * 4 + c.x) * 1.5);
        const w = Math.max(1, Math.round(Math.abs(Math.cos(t * 3 + c.x)) * 4));
        g.fillStyle = 'rgba(20,30,40,.25)'; g.fillRect(x - 3, Math.round(c.y - cy), 6, 2);
        g.fillStyle = '#a8731a'; g.fillRect(x - w - 1, y - 4, w * 2 + 2, 9);
        g.fillStyle = '#f2c43a'; g.fillRect(x - w, y - 3, w * 2, 7);
        g.fillStyle = '#fff3b0'; g.fillRect(x - w, y - 3, 1, 3);
      }
    }
    for (const s of this.sparks) {
      g.fillStyle = '#fff3b0';
      const k = (0.5 - s.t) * 30;
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.fillRect(Math.round(s.x - cx + Math.cos(a) * k), Math.round(s.y - cy + Math.sin(a) * k), 1, 1); }
    }
    // bulles de dialogue au-dessus des habitants
    for (const n of this.npcs) if (n.sayT > 0 && inView(n.x, n.y)) {
      const x = Math.round(n.x - cx), y = Math.round(n.y - cy - 46);
      g.fillStyle = '#fff'; g.fillRect(x - 5, y - 4, 11, 7); g.fillRect(x - 1, y + 3, 2, 2);
      g.fillStyle = '#333'; for (let i = -1; i <= 1; i++) g.fillRect(x + i * 3, y - 1, 1, 1);
    }
    // indicateur "action" près de L'Atelier
    for (const b of W.buildings) if (b.kind === 'atelier') {
      const dx = b.doorTile[0] * TILE + 8, dy = b.doorTile[1] * TILE + 4;
      if ((dx - this.player.x) ** 2 + (dy - this.player.y) ** 2 < 40 * 40) {
        const y = dy - cy - 30 + Math.sin(t * 5) * 2;
        g.fillStyle = '#7b4cc9'; g.fillRect(dx - cx - 4, y - 5, 9, 9); g.fillStyle = '#fff'; g.fillRect(dx - cx - 1, y - 3, 3, 1); g.fillRect(dx - cx, y - 3, 1, 5);
      }
    }
    this.renderLighting(g);
  }

  renderLighting(g) {
    // nuit : 0.0-0.22 et 0.8-1 ; crépuscule entre deux
    const tt = this.time;
    let dark = 0;
    if (tt < 0.2 || tt > 0.85) dark = 1;
    else if (tt < 0.3) dark = 1 - (tt - 0.2) / 0.1;
    else if (tt > 0.75) dark = (tt - 0.75) / 0.1;
    if (dark <= 0) return;
    const warm = tt > 0.7 && tt < 0.85 ? 1 - Math.abs(tt - 0.78) / 0.07 : 0;
    g.save();
    g.globalCompositeOperation = 'multiply';
    const r = Math.round(255 - dark * 175 + warm * 40), gg = Math.round(255 - dark * 165), b = Math.round(255 - dark * 95);
    g.fillStyle = `rgb(${Math.min(255, r)},${gg},${b})`;
    g.fillRect(0, 0, this.vw, this.vh);
    g.globalCompositeOperation = 'lighter';
    const cx = this.cam.x, cy = this.cam.y;
    for (const L of this.world.lights) {
      const x = L.x - cx, y = L.y - cy;
      if (x < -40 || y < -40 || x > this.vw + 40 || y > this.vh + 40) continue;
      if (L.win) { g.fillStyle = `rgba(255,200,90,${0.55 * dark})`; continue; }
      const grd = g.createRadialGradient(x, y + 22, 2, x, y + 22, L.r);
      grd.addColorStop(0, `rgba(255,200,120,${0.45 * dark})`); grd.addColorStop(1, 'rgba(255,200,120,0)');
      g.fillStyle = grd; g.fillRect(x - L.r, y + 22 - L.r, L.r * 2, L.r * 2);
      g.fillStyle = `rgba(255,240,180,${0.9 * dark})`; g.fillRect(x - 2, y + 3, 4, 2);
    }
    // fenêtres allumées
    for (const bd of this.world.buildings) {
      const top = bd.py - bd.sprite.height;
      if (bd.px - cx > this.vw || bd.px + bd.w * 16 - cx < 0 || top - cy > this.vh || bd.py - cy < 0) continue;
      for (const w of bd.windows) {
        g.fillStyle = `rgba(255,190,80,${0.75 * dark})`;
        g.fillRect(bd.px + w[0] - cx, top + w[1] - cy, w[2], w[3]);
      }
    }
    g.restore();
  }

  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.sparks ||= [];
    if (!this.paused) this.update(dt);
    pumpSheets(6);
    this.render();
    if (this.creator.isOpen) this.creator.tick(dt);
    requestAnimationFrame(t => this.loop(t));
  }
}

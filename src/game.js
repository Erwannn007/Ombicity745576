import { World, TILE, mulberry32, T, toCanvas } from './world.js';
import { getSheet, pumpSheets, FRAME_W, FRAME_H, ANCHOR_X, ANCHOR_Y, frameCol, randomConfig, DEFAULT_CONFIG, normalize, DENSITY } from './ombis.js';
import { shadowBuffer, coinFrames } from './sprites.js';
import { hash } from './raster.js';
import { Creator } from './creator.js';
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

// Direction (0=S,1=SE,2=E,3=NE,4=N,5=NO,6=O,7=SO) d'un vecteur dans le plan caméra (dx = droite, dy = vers la caméra).
const DIR_FROM_VEC = (dx, dy) => {
  const a = Math.atan2(dx, dy);
  let i = Math.round(a / (Math.PI / 4));
  return ((i % 8) + 8) % 8;
};
// vecteur monde (du, dv) -> plan caméra
const DIR_FROM_WORLD = (du, dv) => DIR_FROM_VEC(du - dv, du + dv);
// Monde -> écran (isométrique 2:1)
const isoX = (u, v) => u - v;
const isoY = (u, v) => (u + v) / 2;
// A doit-il être dessiné avant B ? (emprises au sol [u0, u1, v0, v1])
function behind(A, B) {
  const a = A.fp, b = B.fp;
  if (a[1] <= b[0]) return true; if (b[1] <= a[0]) return false;
  if (a[3] <= b[2]) return true; if (b[3] <= a[2]) return false;
  return a[0] + a[1] + a[2] + a[3] < b[0] + b[1] + b[2] + b[3];
}

class Ombi {
  constructor(cfg, x, y, name) {
    this.cfg = cfg; this.x = x; this.y = y; this.dir = 0; this.moving = false; this.t = Math.random() * 10;
    this.name = name; this.sheet = getSheet(cfg); this.say = null; this.sayT = 0;
    this.speed = 34;
    this.ai = { t: 0, vx: 0, vy: 0 };
  }
  setConfig(cfg) { this.cfg = cfg; this.sheet = getSheet(cfg); }
}

function overlap(a, b) { return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]; }

export class Game {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = new World(745576);
    this.input = new Input(this);
    this.cam = { x: 0, y: 0 };
    this.time = 0.3; // 0..1 (0.25 = matin, 0.5 midi, 0.8 soir)
    this.load();
    const sp = this.findSpawn(26 * TILE, 22 * TILE);
    this.player = new Ombi(this.save.player, sp[0], sp[1], 'Moi');
    this.player.speed = 56;
    const Q = new URLSearchParams(location.search);
    if (Q.has('x')) { const s2 = this.findSpawn(+Q.get('x') * TILE, +Q.get('y') * TILE); this.player.x = s2[0]; this.player.y = s2[1]; }
    if (Q.has('t')) this.time = +Q.get('t');
    this.npcs = [];
    const R = mulberry32(2024);
    const names = ['Léa', 'Hugo', 'Nina', 'Tom', 'Jade', 'Lucas', 'Zoé', 'Malo', 'Inès', 'Noah', 'Lina', 'Sacha', 'Rose', 'Gabin', 'Alma', 'Paul', 'Mila', 'Adam', 'Iris', 'Jules', 'Elsa', 'Nils', 'Yara', 'Oscar', 'Lou', 'Basile', 'Anna', 'Marius'];
    for (let i = 0; i < 40; i++) {
      const [tx, ty] = this.world.spawnPoints[Math.floor(R() * this.world.spawnPoints.length)];
      this.npcs.push(new Ombi(randomConfig(R), tx * TILE + 8, ty * TILE + 8, names[i % names.length]));
    }
    // pièces
    this.coins = [];
    const CR = mulberry32(7);
    for (let i = 0; i < 60; i++) {
      const [tx, ty] = this.world.spawnPoints[Math.floor(CR() * this.world.spawnPoints.length)];
      const id = `c${i}`;
      if (!this.save.coinsTaken.includes(id)) this.coins.push({ id, x: tx * TILE + 8, y: ty * TILE + 8 });
    }
    // pièces sur la plage (bonus)
    for (let i = 0; i < 15; i++) {
      const x = 2 + Math.floor(CR() * (this.world.w - 4)), y = this.world.h - 8 + Math.floor(CR() * 3);
      if (this.world.t(x, y) !== T.SAND) continue;
      const id = `p${i}`;
      if (!this.save.coinsTaken.includes(id)) this.coins.push({ id, x: x * TILE + 8, y: y * TILE + 8 });
    }
    this.totalCoins = 75;
    this.shadow = toCanvas(shadowBuffer(6, 3));
    this.coinImgs = coinFrames().map(toCanvas);
    this.creator = new Creator(this);
    this.ui();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.last = performance.now();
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
    this.save.player = normalize(this.save.player); for (const c of this.save.collection) c.cfg = normalize(c.cfg);
  }
  persist() { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); this.updateHud(); }

  findSpawn(x, y) {
    let best = null, bd = 1e18;
    for (const [tx, ty] of this.world.spawnPoints) {
      const d = (tx * TILE - x) ** 2 + (ty * TILE - y) ** 2;
      if (d < bd) { bd = d; best = [tx * TILE + 8, ty * TILE + 8]; }
    }
    return best;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const W = innerWidth, H = innerHeight;
    // échelle entière : la plus petite dimension de l'écran ≈ 240 pixels de jeu
    // Les Ombis sont dessinés DENSITY fois plus fin que la ville : le canevas a DENSITY pixels par pixel de ville.
    const D = DENSITY;
    let s = Math.max(1, Math.round((Math.min(W, H) * dpr) / 240));
    if (D > 1) s = Math.max(D, D * Math.round(s / D));
    this.scale = s; this.D = D;
    const cs = s / D; // pixels écran par pixel de canevas
    this.cv.width = Math.ceil((W * dpr) / cs); this.cv.height = Math.ceil((H * dpr) / cs);
    this.vw = Math.ceil(this.cv.width / D); this.vh = Math.ceil(this.cv.height / D);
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
      const sheet = getSheet(it.cfg); sheet.ensure();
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
      if (dx * dx + dy * dy < 26 * 26) {
        this.creator.open(p.cfg, cfg => { p.setConfig(cfg); this.save.player = cfg; this.persist(); });
        return;
      }
    }
    // habitant le plus proche
    let best = null, bd = 26 * 26;
    for (const n of this.npcs) {
      const d = (n.x - p.x) ** 2 + (n.y - p.y) ** 2;
      if (d < bd) { bd = d; best = n; }
    }
    if (best) this.talkTo(best);
    else this.toast("Personne à qui parler ici");
  }

  talkTo(n) {
    const p = this.player;
    n.dir = DIR_FROM_WORLD(p.x - n.x, p.y - n.y);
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
      const sp = p.speed * Math.min(1, mag) * (this.input.run ? 1.9 : 1);
      p.sprinting = this.input.run;
      // le joystick est dans le plan caméra : droite écran = (+u, -v), haut écran = (-u, -v)
      let du = (iy + ix) / 2, dv = (iy - ix) / 2;
      const dl = Math.hypot(du, dv) || 1; du /= dl; dv /= dl;
      this.moveEntity(p, du * sp, dv * sp, dt);
      p.dir = DIR_FROM_VEC(ix, iy);
      p.moving = true;
      p.t += dt * sp / 56;
    } else { p.moving = false; p.sprinting = false; p.t += dt; }

    for (const n of this.npcs) {
      n.ai.t -= dt; n.sayT -= dt;
      if (n.ai.t <= 0) {
        if (Math.random() < 0.4) { n.ai.vx = 0; n.ai.vy = 0; n.ai.t = 1 + Math.random() * 3; }
        else {
          const a = Math.floor(Math.random() * 8) * Math.PI / 4;
          n.ai.vx = Math.cos(a); n.ai.vy = Math.sin(a); n.ai.t = 1 + Math.random() * 3;
        }
      }
      if (n.ai.vx || n.ai.vy) {
        // reste sur les zones piétonnes
        const tx = Math.floor((n.x + n.ai.vx * 10) / TILE), ty = Math.floor((n.y + n.ai.vy * 10) / TILE);
        const t = this.world.t(tx, ty);
        if (t === T.ROAD || t === T.WATER || !this.moveEntity(n, n.ai.vx * n.speed, n.ai.vy * n.speed, dt)) { n.ai.t = 0; n.moving = false; }
        else { n.moving = true; n.dir = DIR_FROM_WORLD(n.ai.vx, n.ai.vy); }
      } else n.moving = false;
      n.t += dt;
    }
    // pièces
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      if ((c.x - p.x) ** 2 + (c.y - p.y) ** 2 < 9 * 9) {
        this.coins.splice(i, 1);
        this.save.coins++; this.save.coinsTaken.push(c.id); this.persist();
        this.sparks.push({ x: c.x, y: c.y, t: 0.5 });
        if (this.save.coins === this.totalCoins) this.toast('🏆 Toutes les pièces trouvées !');
      }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) { this.sparks[i].t -= dt; if (this.sparks[i].t <= 0) this.sparks.splice(i, 1); }
    // caméra
    const W = this.world, gx0 = -W.groundOX, gy0 = -W.groundOY;
    const cx = isoX(p.x, p.y) - this.vw / 2, cy = isoY(p.x, p.y) - 14 - this.vh / 2;
    this.cam.x = Math.round(Math.max(gx0, Math.min(gx0 + W.ground.width - this.vw, cx)));
    this.cam.y = Math.round(Math.max(gy0 - 40, Math.min(gy0 + W.ground.height - this.vh, cy)));
    if (Math.floor(this.t * 2) !== this.hudTick) { this.hudTick = Math.floor(this.t * 2); this.updateHud(); }
  }

  // ---------- Rendu ----------
  drawOmbi(g, e, alpha = 1) {
    const sx = Math.round(isoX(e.x, e.y) - this.cam.x), sy = Math.round(isoY(e.x, e.y) - this.cam.y);
    if (alpha === 1) g.drawImage(this.shadow, sx - this.shadow.ox, sy - this.shadow.oy);
    if (alpha !== 1) g.globalAlpha = alpha;
    const col = frameCol(e.moving, e.t, e.sprinting && e.cfg.sprint), D = this.D;
    e.sheet.ensure();
    // pixels fins : on dessine la figurine 1:1 dans le canevas (sans l'agrandissement de la ville)
    const hx = Math.round((isoX(e.x, e.y) - this.cam.x) * D), hy = Math.round((isoY(e.x, e.y) - this.cam.y) * D);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(e.sheet.canvas, col * FRAME_W, e.dir * FRAME_H, FRAME_W, FRAME_H, hx - ANCHOR_X, hy - ANCHOR_Y, FRAME_W, FRAME_H);
    g.restore();
    g.globalAlpha = 1;
  }

  // Dessine une image (canvas avec ancre ox/oy) à la position monde (u, v).
  blitAt(g, img, u, v) {
    g.drawImage(img, Math.round(isoX(u, v) - this.cam.x - img.ox), Math.round(isoY(u, v) - this.cam.y - img.oy));
  }

  visibleTiles(fn) {
    // tuiles dont le centre est à l'écran (marge d'une tuile)
    const W = this.world, cx = this.cam.x, cy = this.cam.y;
    const corners = [[cx - 32, cy - 32], [cx + this.vw + 32, cy - 32], [cx - 32, cy + this.vh + 32], [cx + this.vw + 32, cy + this.vh + 32]];
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [X, Y] of corners) { const u = Y + X / 2, v = Y - X / 2; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    for (let ty = Math.max(0, Math.floor(v0 / TILE)); ty <= Math.min(W.h - 1, Math.floor(v1 / TILE)); ty++)
      for (let tx = Math.max(0, Math.floor(u0 / TILE)); tx <= Math.min(W.w - 1, Math.floor(u1 / TILE)); tx++) {
        const sx = isoX(tx * TILE + 8, ty * TILE + 8) - cx, sy = isoY(tx * TILE + 8, ty * TILE + 8) - cy;
        if (sx < -24 || sx > this.vw + 24 || sy < -16 || sy > this.vh + 16) continue;
        fn(tx, ty, sx, sy);
      }
  }

  render() {
    const g = this.ctx, W = this.world, cx = this.cam.x, cy = this.cam.y, t = this.t || 0;
    g.setTransform(this.D, 0, 0, this.D, 0, 0);
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#10202e';
    g.fillRect(0, 0, this.vw, this.vh);
    g.drawImage(W.ground, -W.groundOX - cx, -W.groundOY - cy);
    // eau : reflets qui scintillent (pixels nets, 4 images par seconde environ)
    const wf = Math.floor(t * 3);
    this.visibleTiles((tx, ty, sx, sy) => {
      if (W.t(tx, ty) !== T.WATER) return;
      for (let k = 0; k < 3; k++) {
        const ph = hash(tx * 3 + k, ty, wf + k * 7);
        if (ph > 0.42) continue;
        const lu = 2 + hash(tx, ty * 5 + k, 3) * 12, lv = 2 + hash(tx * 7 + k, ty, 4) * 12;
        const x = Math.round(sx + lu - lv), y = Math.round(sy - 8 + (lu + lv) / 2);
        g.fillStyle = ph < 0.12 ? '#e8f6ff' : '#8cc6ee';
        g.fillRect(x, y, ph < 0.2 ? 3 : 2, 1);
      }
    });
    const inView = (sx, sy, w, h) => sx + w > -8 && sx < this.vw + 8 && sy + h > -8 && sy < this.vh + 8;
    // décor plat (marelle, serviettes) : au sol, sous tout le reste
    for (const p of W.props) if (p.flat) {
      const img = p.frames[0].img, sx = isoX(p.u, p.v) - cx - img.ox, sy = isoY(p.u, p.v) - cy - img.oy;
      if (inView(sx, sy, img.width, img.height)) g.drawImage(img, Math.round(sx), Math.round(sy));
    }
    // objets à trier
    const list = [];
    const swayT = t * 1.3;
    for (const b of W.buildings) {
      const sx = isoX(b.u, b.v) - cx - b.img.ox, sy = isoY(b.u, b.v) - cy - b.img.oy;
      if (inView(sx, sy, b.img.width, b.img.height)) list.push({ fp: b.fp, box: [sx, sy, sx + b.img.width, sy + b.img.height], draw: () => g.drawImage(b.img, Math.round(sx), Math.round(sy)), b });
    }
    for (const p of W.props) {
      if (p.flat) continue;
      const fr = p.frames.length > 1 ? p.frames[Math.floor(swayT + p.phase + Math.sin(t * 0.4 + p.u * 0.01) * 0.3) & 3] : p.frames[0];
      const img = fr.img, sx = isoX(p.u, p.v) - cx - img.ox, sy = isoY(p.u, p.v) - cy - img.oy;
      if (!inView(sx, sy, img.width, img.height)) continue;
      list.push({ fp: p.fp, box: [sx, sy, sx + img.width, sy + img.height], draw: () => {
        if (p.frames.length > 1) g.drawImage(this.shadow, Math.round(sx + img.ox - this.shadow.ox), Math.round(sy + img.oy - this.shadow.oy));
        g.drawImage(img, Math.round(sx), Math.round(sy));
        if (p.kind === 'fontaine') {
          g.fillStyle = '#e0f4ff';
          const fx = Math.round(sx + img.ox), fy = Math.round(sy + img.oy - 21);
          for (let i = 0; i < 6; i++) { const a = t * 2.4 + i * 1.05, r = ((t * 9 + i * 3) % 9); g.fillRect(fx + Math.round(Math.cos(a) * r), fy + Math.round(r * r * 0.12 - r * 0.4) + 4, 1, 1); }
        }
      } });
    }
    const ents = [...this.npcs, this.player];
    for (const e of ents) {
      const sx = isoX(e.x, e.y) - cx, sy = isoY(e.x, e.y) - cy;
      const ax = ANCHOR_X / this.D, ay = ANCHOR_Y / this.D, fw = FRAME_W / this.D, fh = FRAME_H / this.D;
      if (!inView(sx - ax, sy - ay, fw, fh)) continue;
      list.push({ fp: [e.x - 3, e.x + 3, e.y - 3, e.y + 3], box: [sx - ax, sy - ay, sx - ax + fw, sy - ay + fh], draw: () => this.drawOmbi(g, e), e });
    }
    for (const c of this.coins) {
      const sx = isoX(c.x, c.y) - cx, sy = isoY(c.x, c.y) - cy;
      if (!inView(sx - 6, sy - 16, 12, 18)) continue;
      list.push({ fp: [c.x - 2, c.x + 2, c.y - 2, c.y + 2], box: [sx - 6, sy - 16, sx + 6, sy + 2], draw: () => {
        const img = this.coinImgs[Math.floor(t * 6 + c.x * 0.1) & 3];
        g.fillStyle = 'rgba(10,20,18,.27)'; g.fillRect(Math.round(sx) - 2, Math.round(sy), 5, 1);
        g.drawImage(img, Math.round(sx - img.ox), Math.round(sy - img.oy - 2 + Math.sin(t * 4 + c.x) * 1.5));
      } });
    }
    for (const it of this.sortDepth(list)) it.draw();
    // joueur caché derrière un bâtiment : sa silhouette reste visible
    const pl = list.find(it => it.e === this.player);
    if (pl) for (const it of list) if (it.b && behind(pl, it) && overlap(pl.box, it.box)) { this.drawOmbi(g, this.player, 0.32); break; }

    for (const s of this.sparks) {
      g.fillStyle = '#fff3b0';
      const k = (0.5 - s.t) * 24, X = isoX(s.x, s.y) - cx, Y = isoY(s.x, s.y) - cy - 10;
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.fillRect(Math.round(X + Math.cos(a) * k), Math.round(Y + Math.sin(a) * k * 0.7), 1, 1); }
    }
    // bulles au-dessus des habitants qui parlent
    for (const n of this.npcs) if (n.sayT > 0) {
      const x = Math.round(isoX(n.x, n.y) - cx), y = Math.round(isoY(n.x, n.y) - cy - 40);
      if (x < -10 || y < -10 || x > this.vw + 10 || y > this.vh + 10) continue;
      g.fillStyle = '#1a1a22'; g.fillRect(x - 6, y - 5, 13, 9); g.fillRect(x - 1, y + 4, 3, 2);
      g.fillStyle = '#fffaea'; g.fillRect(x - 5, y - 4, 11, 7); g.fillRect(x, y + 3, 1, 2);
      g.fillStyle = '#1a1a22'; for (let i = -1; i <= 1; i++) g.fillRect(x + i * 3, y - 1, 1, 1);
    }
    // indicateur « action » devant L'Atelier
    for (const b of W.buildings) if (b.kind === 'atelier') {
      const du = b.doorTile[0] * TILE + 8, dv = b.doorTile[1] * TILE + 4;
      if ((du - this.player.x) ** 2 + (dv - this.player.y) ** 2 < 40 * 40) {
        const x = Math.round(isoX(du, dv) - cx), y = Math.round(isoY(du, dv) - cy - 34 + Math.sin(t * 5) * 2);
        g.fillStyle = '#2e1a3e'; g.fillRect(x - 5, y - 6, 11, 11);
        g.fillStyle = '#8f66ae'; g.fillRect(x - 4, y - 5, 9, 9);
        g.fillStyle = '#fffaea'; g.fillRect(x - 1, y - 3, 3, 1); g.fillRect(x, y - 3, 1, 5);
      }
    }
    this.renderLighting(g);
  }

  // Tri de profondeur : ordre topologique entre objets qui se chevauchent à l'écran.
  sortDepth(list) {
    const n = list.length, adj = Array.from({ length: n }, () => []);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (!overlap(list[i].box, list[j].box)) continue;
      if (behind(list[i], list[j])) adj[j].push(i); else adj[i].push(j);
    }
    const out = [], state = new Uint8Array(n);
    const visit = (i) => {
      if (state[i]) return;
      state[i] = 1;
      for (const k of adj[i]) visit(k);
      out.push(list[i]);
    };
    // d'abord du fond vers l'avant, pour un ordre stable
    const order = [...list.keys()].sort((a, b) => (list[a].fp[0] + list[a].fp[2]) - (list[b].fp[0] + list[b].fp[2]));
    for (const i of order) visit(i);
    return out;
  }

  renderLighting(g) {
    const tt = this.time;
    let dark = 0;
    if (tt < 0.2 || tt > 0.85) dark = 1;
    else if (tt < 0.3) dark = 1 - (tt - 0.2) / 0.1;
    else if (tt > 0.75) dark = (tt - 0.75) / 0.1;
    if (dark <= 0) return;
    const warm = tt > 0.7 && tt < 0.85 ? 1 - Math.abs(tt - 0.78) / 0.07 : 0;
    g.save();
    g.globalCompositeOperation = 'multiply';
    const r = Math.round(255 - dark * 180 + warm * 45), gg = Math.round(255 - dark * 165 - warm * 20), b = Math.round(255 - dark * 90 - warm * 60);
    g.fillStyle = `rgb(${Math.min(255, r)},${gg},${b})`;
    g.fillRect(0, 0, this.vw, this.vh);
    g.globalCompositeOperation = 'lighter';
    const cx = this.cam.x, cy = this.cam.y;
    // fenêtres, vitrines et phares rallumés
    g.globalAlpha = 0.85 * dark;
    for (const bd of this.world.buildings) if (bd.glow) {
      const sx = isoX(bd.u, bd.v) - cx - bd.glow.ox, sy = isoY(bd.u, bd.v) - cy - bd.glow.oy;
      if (sx > this.vw || sy > this.vh || sx + bd.glow.width < 0 || sy + bd.glow.height < 0) continue;
      g.drawImage(bd.glow, Math.round(sx), Math.round(sy));
    }
    for (const p of this.world.props) { const gl = p.frames[0].glow; if (gl) {
      const sx = isoX(p.u, p.v) - cx - gl.ox, sy = isoY(p.u, p.v) - cy - gl.oy;
      if (sx > this.vw || sy > this.vh || sx + gl.width < 0 || sy + gl.height < 0) continue;
      g.drawImage(gl, Math.round(sx), Math.round(sy));
    } }
    g.globalAlpha = 1;
    // flaques de lumière des lampadaires : ellipses pleines en paliers (pas de flou)
    for (const L of this.world.lights) {
      const x = Math.round(isoX(L.u, L.v) - cx), y = Math.round(isoY(L.u, L.v) - cy);
      if (x < -50 || y < -40 || x > this.vw + 50 || y > this.vh + 40) continue;
      for (const [rx, a] of [[26, 0.10], [18, 0.12], [10, 0.14]]) {
        g.fillStyle = `rgba(255,190,110,${a * dark})`;
        g.beginPath(); g.ellipse(x, y, rx, rx / 2, 0, 0, Math.PI * 2); g.fill();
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

// Clavier + joystick tactile (moitié gauche de l'écran)
export class Input {
  constructor(game) {
    this.game = game;
    this.keys = new Set();
    this.stick = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.run = false;
    addEventListener('keydown', e => {
      this.keys.add(e.key.toLowerCase());
      if (['e', ' ', 'enter'].includes(e.key.toLowerCase())) { e.preventDefault(); game.action(); }
      if (e.key === 'Escape') game.openMenu();
      if (e.key === 'Shift') this.run = true;
    });
    addEventListener('keyup', e => { this.keys.delete(e.key.toLowerCase()); if (e.key === 'Shift') this.run = false; });
    const zone = document.getElementById('stick-zone');
    const knob = document.getElementById('stick');
    const base = document.getElementById('stick-base');
    zone.addEventListener('pointerdown', e => {
      if (this.stick.active) return;
      zone.setPointerCapture(e.pointerId);
      this.stick = { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
      base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px';
      base.classList.add('on');
      knob.style.transform = 'translate(-50%,-50%)';
    });
    zone.addEventListener('pointermove', e => {
      if (!this.stick.active || e.pointerId !== this.stick.id) return;
      let dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy;
      const max = 48, d = Math.hypot(dx, dy);
      if (d > max) { dx = dx / d * max; dy = dy / d * max; }
      this.stick.x = dx / max; this.stick.y = dy / max;
      this.run = d > max * 1.35; // pousser le joystick au-delà du bord = sprint
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    });
    const end = e => {
      if (e.pointerId !== this.stick.id) return;
      this.stick = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
      this.run = false;
      base.classList.remove('on');
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  }
  vector() {
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has('arrowleft') || k.has('a') || k.has('q')) x -= 1;
    if (k.has('arrowright') || k.has('d')) x += 1;
    if (k.has('arrowup') || k.has('w') || k.has('z')) y -= 1;
    if (k.has('arrowdown') || k.has('s')) y += 1;
    if (x || y) return { x, y };
    return { x: this.stick.x, y: this.stick.y };
  }
}

// Maç içi arayüz: sayaçlar, eleme akışı, mini harita, yetenek düğmeleri.
import { T } from '../map/tiles.js';
import { h, icon } from './dom.js';

const MINI = { [T.ROCK]: '#5b6c82', [T.RUIN]: '#c08a5d', [T.BUSH]: '#3f9a80', [T.WATER]: '#5aa3b8', [T.PILLAR]: '#e6e0cf', [T.CRATE]: '#ffb43a' };

export class Hud {
  constructor(session, input, { onPause }) {
    this.s = session;
    this.input = input;
    const util = session.me.def.utility;
    this.alive = h('b', {}, '10');
    this.zoneText = h('span', {}, '');
    this.zoneBox = h('div.pill.zone', {}, this.zoneText);
    this.mini = h('canvas.mini', { width: 180, height: 180 });
    this.feed = h('div.feed');
    this.center = h('div.center-msg');
    this.kills = h('b', {}, '0');
    this.utilBtn = h('button.abl.util', { 'aria-label': util.name, onpointerdown: (e) => { e.preventDefault(); input.edge.util = true; } }, icon(util.kind), h('span.key', {}, 'E'));
    this.superBtn = h('div.abl.super', {}, icon('star'), h('span.key', {}, 'Q'));
    this.hurt = h('div.hurt');
    this.spec = h('div.spec', { hidden: true });
    this.root = h('div.hud', {},
      this.hurt,
      h('div.hud-top', {}, h('div.pill', {}, icon('roster'), this.alive), this.zoneBox, h('div.pill', {}, icon('skull'), this.kills)),
      h('button.icon-btn.pause', { 'aria-label': 'Duraklat', onclick: onPause }, icon('pause')),
      this.mini, this.feed, this.center, this.spec, h('div.abilities', {}, this.superBtn, this.utilBtn));
    this.touchUi = h('div.touch');
    this.root.append(this.touchUi);
    const m = input.mountTouch(this.touchUi);
    this.superStick = m.superEl;
    this.setTouch();
    this.#drawBase();
    this.count = null;
    this.miniT = 0;
  }
  setTouch() { this.root.classList.toggle('is-touch', this.input.touch); }
  #drawBase() {
    const { map } = this.s, cv = (this.base = document.createElement('canvas'));
    cv.width = cv.height = 180;
    const c = cv.getContext('2d');
    c.fillStyle = '#a9b8a4'; c.fillRect(0, 0, 180, 180);
    map.tiles.forEach((t, i) => { if (t) { c.fillStyle = MINI[t]; c.fillRect((i % 60) * 3, Math.floor(i / 60) * 3, 3, 3); } });
    this.baseV = map.version;
  }
  message(text, cls = '', ms = 1500) {
    const el = h(`div.msg${cls ? `.${cls}` : ''}`, {}, text);
    this.center.replaceChildren(el);
    clearTimeout(this.msgT);
    this.msgT = setTimeout(() => el.remove(), ms);
  }
  event(e) {
    const { s } = this;
    if (e.e === 'death') {
      const v = s.byId(e.id), k = s.byId(e.s), me = s.me;
      const row = h(`div.kill${v === me || k === me ? '.mine' : ''}`, {}, h('b', {}, k ? k.name : 'Kara Sis'), h('span', {}, 'eledi'), h('b', {}, v.name));
      this.feed.prepend(row);
      while (this.feed.children.length > 4) this.feed.lastChild.remove();
      setTimeout(() => row.remove(), 6000);
      if (k === me && v !== me) this.message(`${v.name} elendi!`, 'good');
    }
    if (e.e === 'zone') this.message('Sis yaklaşıyor!', 'warn', 2000);
    if (e.e === 'hit' && e.id === s.me.id) { this.hurt.classList.remove('on'); void this.hurt.offsetWidth; this.hurt.classList.add('on'); }
  }
  /** Geri sayımda yeni rakama geçildiyse onu döndürür. */
  update(dt) {
    const { s } = this, { me, zone } = s;
    let tick = null;
    if (s.t < 0) { const n = Math.ceil(-s.t); if (n !== this.count && n <= 3) { this.count = tick = n; this.message(String(n), 'count', 950); } }
    this.alive.textContent = s.aliveCount;
    this.kills.textContent = me.kills;
    const out = s.t > 0 && Math.hypot(s.focus.rx - zone.x, s.focus.ry - zone.y) > zone.r;
    this.zoneBox.classList.toggle('hot', zone.shrinking || out);
    const left = Math.max(0, Math.ceil(zone.timeLeft));
    this.zoneText.textContent = out ? 'Sistesin, güvenli alana dön!' : zone.nr <= 0 && zone.shrinking ? 'Son daire kapanıyor' : zone.shrinking ? `Sis daralıyor · ${left}` : `Sis bekliyor · ${left}`;
    this.superBtn.style.setProperty('--k', me.superCharge); this.superStick.style.setProperty('--k', me.superCharge);
    this.superBtn.classList.toggle('ready', me.superCharge >= 1); this.superStick.classList.toggle('ready', me.superCharge >= 1);
    this.utilBtn.style.setProperty('--k', 1 - me.utilCd / me.def.utility.cooldown);
    this.utilBtn.classList.toggle('ready', me.utilCd <= 0);
    this.root.classList.toggle('low', me.alive && me.hp < me.maxHp * 0.3);
    this.root.classList.toggle('dead', !me.alive);
    this.spec.hidden = me.alive || s.state === 'over';
    if (!this.spec.hidden && this.specId !== s.focus.id) {
      this.specId = s.focus.id;
      this.spec.replaceChildren(h('button.icon-btn', { onclick: () => s.spectate(-1), 'aria-label': 'Önceki' }, icon('back')), h('span', {}, 'İzleniyor: ', h('b', {}, s.focus.name)), h('button.icon-btn.flip', { onclick: () => s.spectate(1), 'aria-label': 'Sonraki' }, icon('back')));
    }
    this.miniT -= dt;
    if (this.miniT <= 0) { this.miniT = 0.08; this.#mini(); }
    return tick;
  }
  #mini() {
    const { s } = this, c = this.mini.getContext('2d'), z = s.zone;
    if (this.baseV !== s.map.version) this.#drawBase();
    c.drawImage(this.base, 0, 0);
    c.fillStyle = 'rgba(84,48,128,.62)';
    c.beginPath(); c.rect(0, 0, 180, 180); c.moveTo((z.x + Math.max(0, z.r)) * 3, z.y * 3); c.arc(z.x * 3, z.y * 3, Math.max(0, z.r * 3), 0, 7, true); c.fill();
    if (z.nr > 0) { c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.setLineDash([5, 4]); c.beginPath(); c.arc(z.nx * 3, z.ny * 3, z.nr * 3, 0, 7); c.stroke(); c.setLineDash([]); }
    const dot = (f, col, r) => { c.beginPath(); c.arc(f.rx * 3, f.ry * 3, r, 0, 7); c.fillStyle = col; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#101a22'; c.stroke(); };
    for (const f of s.fighters) if (f.alive && f !== s.focus && s.visible(f) && Math.hypot(f.rx - s.focus.rx, f.ry - s.focus.ry) < 14) dot(f, '#ff5347', 4);
    dot(s.focus, '#3dd9ff', 5);
  }
}

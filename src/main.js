// Uygulama: ekran yönlendirme, ana döngü ve maç yaşam döngüsü.
import '@fontsource-variable/grandstander';
import '@fontsource-variable/rubik';
import './ui/style.css';
import { audio, playEvent } from './audio/audio.js';
import { cleanName, load, randomCode, save } from './core/storage.js';
import { createNetService } from './net/index.js';
import { createBotMatch } from './net/localNet.js';
import { renderPortraits } from './render/portraits.js';
import { GameRenderer } from './render/renderer.js';
import { lineClear } from './map/collision.js';
import { h, toast } from './ui/dom.js';
import { Hud } from './ui/hud.js';
import { Input } from './ui/input.js';
import { btn, lobbyScreen, menuScreen, resultScreen, rosterScreen, settingsFields, settingsScreen, wheelScreen } from './ui/screens.js';

const SCREENS = { menu: menuScreen, roster: rosterScreen, wheel: wheelScreen, lobby: lobbyScreen, settings: settingsScreen };

class App {
  ui = document.getElementById('ui');
  debug = new URLSearchParams(location.search).get('debug') === '1';
  status = { mode: 'local', connected: false };
  wheel = { charId: null, nextAt: 0 };
  settings = { difficulty: 'mixed', volume: 0.7, music: 0.5, shake: true, quality: 'auto', ...load('settings', {}) };
  stats = { games: 0, wins: 0, kills: 0, best: 10, ...load('stats', {}) };

  async start() {
    const p = load('profile', null);
    this.profile = p?.id && p.secret ? p : { id: `SB-${randomCode(6)}`, secret: randomCode(32), name: `Gezgin${Math.floor(Math.random() * 900 + 100)}` };
    save('profile', this.profile);
    await Promise.all(['800 20px "Grandstander Variable"', '700 14px "Rubik Variable"'].map((f) => document.fonts.load(f, 'Şğı')));
    this.renderer = new GameRenderer(document.getElementById('scene'), document.getElementById('overlay'));
    renderPortraits();
    this.input = new Input();
    this.input.onTouchMode = () => this.hud?.setTouch();
    this.input.autoAim = (sup) => this.#autoAim(sup);
    this.#applySettings();
    this.net = await createNetService(this.profile, (n) => this.#wire(n));
    await this.#loadWheel();
    this.go('menu');
    const unlock = () => audio.unlock();
    for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, unlock);
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.session && !this.result) this.togglePause();
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyY' && this.debug) this.net.debugWheel().then(() => toast('Çark sıfırlandı.'));
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.session && !this.session.online && !this.result && !this.pausePanel) this.togglePause(); });
    this.last = performance.now();
    requestAnimationFrame((t) => this.#frame(t));
  }

  #wire(net) {
    net.on('status', (s) => { const was = this.status; this.status = s; if (s.note && s.note !== was.note) toast(s.note, 'bad'); if (s.connected && was.connected === false && this.net) this.#loadWheel(); this.refresh(); });
    net.on('friends', () => this.refresh('menu', 'lobby'));
    net.on('room', () => this.refresh('lobby'));
    net.on('wheel', (w) => { this.setWheel(w); this.refresh(); });
    net.on('match', (s) => this.startMatch(s));
    net.on('matchlost', () => { if (this.session?.online && !this.result) { toast('Bağlantı yokken maç bitti.', 'bad'); this.leaveMatch(); } });
    net.on('invite', (i) => this.#invite(i));
  }
  async #loadWheel() { try { this.setWheel(await this.net.getWheel()); } catch (e) { toast(e.message, 'bad'); } }
  setWheel(w) { this.wheel = w; this.renderer.menu.setCharacter(w.charId); }
  wheelLeft() { return this.wheel.charId ? Math.max(0, this.wheel.nextAt - this.net.now()) : 0; }

  #invite({ from, code }) {
    if (this.session) return;
    audio.play('superready');
    const el = h('div.toast.invite', {}, h('span', {}, h('b', {}, from), ' seni odasına çağırıyor.'), btn('small.go', 'Katıl', async () => { el.remove(); try { await this.net.joinRoom(code); this.go('lobby'); } catch (e) { toast(e.message, 'bad'); } }), btn('small', 'Geç', () => el.remove()));
    document.getElementById('toasts').append(el);
    setTimeout(() => el.remove(), 15000);
  }

  // ---- ekranlar ----
  go(name) {
    if (this.session) return;
    this.screen?.dispose?.();
    this.screenName = name;
    this.screen = SCREENS[name](this);
    this.ui.replaceChildren(this.screen.root);
    document.body.dataset.screen = name;
    this.renderer.menu.offset = 0;
  }
  /** Veri değişince ekranı yeniler; yazılmakta olan girdiyi ve dönen çarkı bozmaz. */
  refresh(...only) {
    if (this.session || !this.screen || (only.length && !only.includes(this.screenName))) return;
    if (this.screen.busy?.()) return;
    const act = document.activeElement, keep = act?.matches?.('#ui input:not([type])') ? { label: act.getAttribute('aria-label'), v: act.value, s: act.selectionStart } : null;
    const scroll = [...this.ui.querySelectorAll('.lobby,.settings,.roster,.grid')].map((e) => [e.className, e.scrollTop]);
    this.go(this.screenName);
    for (const [c, t] of scroll) { const e = this.ui.querySelector(`.${c}`); if (e) e.scrollTop = t; }
    if (keep) { const e = this.ui.querySelector(`input[aria-label="${keep.label}"]`); if (e) { e.value = keep.v; e.focus(); e.setSelectionRange(keep.s, keep.s); } }
  }
  setSetting(k, v) { this.settings[k] = v; save('settings', this.settings); save('difficulty', this.settings.difficulty); this.#applySettings(k); }
  #applySettings(k) {
    audio.setVolumes(this.settings.volume, this.settings.music);
    this.renderer.noShake = !this.settings.shake;
    if (!k || k === 'quality') { const q = this.settings.quality; this.renderer.setQuality(q === 'auto' ? (this.input.touch ? 'medium' : 'high') : q, q === 'auto'); }
  }
  async setName(n) { await this.net.setName(n); this.profile.name = cleanName(n); save('profile', this.profile); }
  async copy(text) { try { await navigator.clipboard.writeText(text); toast(`${text} kopyalandı.`); } catch { toast(text); } }

  // ---- maç ----
  playBots() {
    if (!this.wheel.charId) { this.session = null; this.go('roster'); return; }
    this.startMatch(createBotMatch(this.profile, this.wheel.charId, this.settings.difficulty));
  }
  startMatch(session) {
    this.#clearMatch();
    this.screen?.dispose?.();
    this.screen = null;
    this.session = session;
    this.renderer.startMatch(session);
    this.hud = new Hud(session, this.input, { onPause: () => this.togglePause() });
    this.ui.replaceChildren(this.hud.root);
    document.body.dataset.screen = 'match';
    this.input.reset();
    this.input.active = true;
    this.counted = false;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (this.input.touch && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  }
  #clearMatch() {
    clearTimeout(this.endT);
    this.session = null; this.hud = null; this.result = null; this.pausePanel = null; this.endT = null;
    this.input.active = false;
    this.renderer.endMatch();
  }
  leaveMatch() {
    this.session?.leave();
    this.#clearMatch();
    this.go(this.net.room ? 'lobby' : 'menu');
  }
  togglePause() {
    if (this.pausePanel) { this.pausePanel.remove(); this.pausePanel = null; this.session.paused = false; this.input.active = true; return; }
    this.session.paused = !this.session.online; // çevrimiçi maç durmaz
    this.input.reset();
    this.input.active = false;
    this.pausePanel = h('div.screen.result', {}, h('div.panel.pause-panel', {}, h('h2', {}, this.session.online ? 'Maç sürüyor' : 'Duraklatıldı'), settingsFields(this), btn('play', 'Devam et', () => this.togglePause()), btn('', 'Maçtan çık', () => this.leaveMatch())));
    this.ui.append(this.pausePanel);
  }
  #count() {
    if (this.counted) return;
    this.counted = true;
    const { me } = this.session, st = this.stats;
    st.games++; st.kills += me.kills; st.best = Math.min(st.best, me.rank);
    if (me.rank === 1) st.wins++;
    save('stats', st);
  }
  showResult(over) {
    this.input.active = false;
    this.result?.root.remove();
    this.result = resultScreen(this, this.session, { over });
    this.ui.append(this.result.root);
  }
  watch() { this.result.root.remove(); this.result = null; this.input.reset(); }

  #matchEvent(e) {
    const s = this.session;
    this.renderer.event(e, s);
    playEvent(e, s);
    this.hud.event(e);
    if (e.e === 'go') this.hud.message('Başla!', 'good', 900);
    if (e.e === 'death' && e.id === s.me.id && s.state !== 'over') { audio.play('lose'); this.input.reset(); this.endT = setTimeout(() => { this.#count(); this.showResult(false); }, 1700); }
    if (e.e === 'over') {
      clearTimeout(this.endT);
      const win = e.id === s.me.id;
      if (win) { audio.play('win'); this.hud.message('Zafer!', 'win', 2600); }
      if (this.pausePanel) this.togglePause();
      this.endT = setTimeout(() => { this.#count(); this.showResult(true); }, win ? 2600 : 1500);
    }
  }
  #autoAim(isSuper) {
    const s = this.session, me = s?.me;
    if (!me) return null;
    const reach = ((isSuper && me.def.super.range) || me.def.range) * 1.15;
    let best = null, bd = reach;
    for (const f of s.fighters) {
      if (f === me || !f.alive || !s.visible(f)) continue;
      const d = Math.hypot(f.rx - me.rx, f.ry - me.ry) + (lineClear(s.map, me.rx, me.ry, f.rx, f.ry) ? 0 : 3);
      if (d < bd) { bd = d; best = f; }
    }
    if (!best) return { angle: this.input.aim, dist: reach * 0.7 };
    const d = Math.hypot(best.rx - me.rx, best.ry - me.ry), lead = (d / (me.def.attack.speed ?? 13)) * 0.7;
    const x = best.rx + best.vx * lead - me.rx, y = best.ry + best.vy * lead - me.ry;
    return { angle: Math.atan2(y, x), dist: Math.hypot(x, y) };
  }

  #frame(now) {
    requestAnimationFrame((t) => this.#frame(t));
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const s = this.session;
    let guide = null;
    if (s) {
      const me = s.me, inp = this.input.read(me, (x, y) => this.renderer.screenToGround(x, y), (sup) => (sup ? me.def.super.range : me.def.range));
      if (!this.input.active || !me.alive) Object.assign(inp, { mx: 0, my: 0, fire: false, super: false, util: false });
      else guide = inp.guide;
      delete inp.guide;
      s.update(dt, inp);
      for (const e of s.drainEvents()) { if (this.session !== s) break; this.#matchEvent(e); }
      if (this.session === s && this.hud.update(dt)) audio.play('count');
    } else this.screen?.tick?.();
    this.renderer.render(s?.paused ? 0 : dt, guide);
  }
}

const app = new App();
// Geliştirici kısayolu (?debug=1): konsolda SonsuzBattle.resetWheel()
if (app.debug) globalThis.SonsuzBattle = { app, resetWheel: () => app.net.debugWheel(), pick: (id) => app.net.debugWheel(id) };
app.start().catch((e) => {
  console.error(e);
  document.getElementById('ui').replaceChildren(h('div.fatal', {}, h('h2', {}, 'Oyun açılamadı'), h('p', {}, 'Tarayıcında WebGL 2 kapalı olabilir. Donanım hızlandırmayı açıp sayfayı yenile.')));
});

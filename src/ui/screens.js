// Menü ekranları. Her ekran bir kök öğe ve isteğe bağlı dispose/tick döndürür.
import { CHARACTERS, getCharacter } from '../characters/registry.js';
import { DIFFICULTY } from '../ai/bot.js';
import { MAX_PLAYERS } from '../core/constants.js';
import { standings } from '../core/localSession.js';
import { cleanName } from '../core/storage.js';
import { portrait } from '../render/portraits.js';
import { audio } from '../audio/audio.js';
import { formatLeft } from '../wheel/wheel.js';
import { WheelView } from '../wheel/wheelView.js';
import { h, icon, toast } from './dom.js';

export const btn = (cls, label, onclick, props = {}) => h(`button.btn${cls ? `.${cls}` : ''}`, { onclick: (e) => { audio.play('click'); onclick(e); }, ...props }, ...[label].flat());
const guard = (fn) => async (...a) => { try { const r = await fn(...a); if (typeof r === 'string') toast(r); } catch (e) { audio.play('deny'); toast(e.message, 'bad'); } };
const head = (app, title, ...extra) => h('header.bar', {}, h('button.icon-btn', { 'aria-label': 'Geri', onclick: () => { audio.play('click'); app.go('menu'); } }, icon('back')), h('h2', {}, title), h('div.grow'), ...extra);
const face = (id, cls = '') => (id ? h(`span.face${cls}`, { style: { '--c': getCharacter(id).color } }, h('img', { src: portrait(id), alt: '' })) : h(`span.face.none${cls}`, {}, '?'));
const DIFFS = [['mixed', 'Karışık'], ...Object.entries(DIFFICULTY).map(([k, v]) => [k, v.label])];
const diffPicker = (value, onPick, disabled = false) => h('div.seg', { role: 'group', 'aria-label': 'Bot zorluğu' }, DIFFS.map(([k, l]) => h(`button${k === value ? '.on' : ''}`, { disabled, onclick: () => { audio.play('click'); onPick(k); } }, l)));

/** 'geri sayım' metnini canlı tutar. */
const wheelLabel = (app) => (app.wheelLeft() <= 0 ? 'Çark hazır!' : formatLeft(app.wheelLeft()));

export function menuScreen(app) {
  const c = app.wheel.charId && getCharacter(app.wheel.charId);
  const timer = h('small', {}, wheelLabel(app));
  const wheelBtn = h('button.nav', { onclick: () => { audio.play('click'); app.go('wheel'); } }, icon('wheel'), h('span', {}, 'Karakter Çarkı', timer));
  const nav = (ic, label, sub, to) => h('button.nav', { onclick: () => { audio.play('click'); app.go(to); } }, icon(ic), h('span', {}, label, h('small', {}, sub)));
  const onlineFriends = app.net.friends.filter((f) => f.online).length, req = app.net.requests.length;
  const st = app.stats;
  const root = h('div.screen.menu', {},
    h('header.menu-top', {},
      h('button.plate', { onclick: () => app.go('settings'), title: 'Profil ve ayarlar' }, face(app.wheel.charId), h('span', {}, h('b', {}, app.profile.name), h('small', {}, app.profile.id))),
      h(`div.pill.net${app.status.connected ? '.on' : ''}`, { title: app.status.note ?? '' }, h('i.dot'), app.status.mode === 'online' ? (app.status.connected ? 'Çevrimiçi' : 'Bağlanıyor…') : 'Yerel bot modu'),
      h('div.grow'),
      st.games > 0 && h('div.pill.stats', {}, h('b', {}, st.wins), ' zafer', h('i.sep'), h('b', {}, st.kills), ' eleme', h('i.sep'), 'en iyi ', h('b', {}, `#${st.best}`)),
      h('button.icon-btn', { 'aria-label': 'Ayarlar', onclick: () => { audio.play('click'); app.go('settings'); } }, icon('gear'))),
    h('div.logo', {}, h('span', {}, 'Sonsuz'), h('span', {}, 'Battle')),
    h('nav.side', {}, wheelBtn, nav('roster', 'Karakterler', `${CHARACTERS.length} dövüşçü`, 'roster'),
      nav('room', 'Oda ve Arkadaşlar', req ? `${req} yeni istek` : onlineFriends ? `${onlineFriends} arkadaş çevrimiçi` : 'Oda kur, kodla katıl', 'lobby')),
    h('div.hero-name', {}, c ? [h('h1', {}, c.name), h('p', {}, `${c.title} · ${c.role}`)] : [h('h1', {}, 'Karakterin yok'), h('p', {}, 'İstediğin dövüşçüyü seç ya da çarkı çevir.')]),
    h('div.play-box', {}, h('label', {}, 'Bot zorluğu'), diffPicker(app.settings.difficulty, (d) => { app.setSetting('difficulty', d); app.refresh(); }),
      c ? btn('play', ['Oyna', h('small', {}, 'Yalnızlık Haritası · 10 kişi')], () => app.playBots()) : btn('play', ['Karakter seç', h('small', {}, `${CHARACTERS.length} dövüşçü seni bekliyor`)], () => app.go('roster'))));
  // Sahneyi sürükleyerek karakteri döndür
  let px = null;
  root.addEventListener('pointerdown', (e) => { if (e.target === root) px = e.clientX; });
  root.addEventListener('pointermove', (e) => { if (px !== null) { app.renderer.menu.drag(e.clientX - px); px = e.clientX; } });
  root.addEventListener('pointerup', () => { px = null; });
  root.addEventListener('pointerleave', () => { px = null; });
  return { root, tick() { timer.textContent = wheelLabel(app); wheelBtn.classList.toggle('ready', app.wheelLeft() <= 0); } };
}

const statBar = (label, v, max, text) => h('div.stat', {}, h('span', {}, label), h('div.track', {}, h('i', { style: { width: `${Math.min(100, (v / max) * 100)}%` } })), h('b', {}, text));
function charDetail(c) {
  return h('div.detail', { style: { '--c': c.color } },
    h('div.detail-head', {}, h('img', { src: portrait(c.id), alt: c.name }), h('div', {}, h('span.role', {}, c.role), h('h3', {}, c.name), h('p.title', {}, c.title), h('p.lore', {}, c.lore))),
    h('div.stats-grid', {}, statBar('Can', c.hp, 6600, c.hp), statBar('Hız', c.speed - 3, 2.4, c.speed.toFixed(1)), statBar('Menzil', c.range, 12.5, c.range.toFixed(1)), statBar('Doldurma', 2.2 - c.reload, 1.2, `${c.reload} sn`)),
    h('dl', {}, [['Saldırı', c.attack], ['Pasif', c.passive], ['Süper', c.super], [c.utility.kind === 'dash' ? 'Kaçış' : 'Kalkan', { name: c.utility.name, desc: c.utility.kind === 'dash' ? `Hızla kayar. ${c.utility.cooldown} sn bekleme.` : `${c.utility.amount} hasar emer. ${c.utility.cooldown} sn bekleme.` }]]
      .map(([k, a]) => h(`div.skill${k === 'Süper' ? '.sup' : ''}`, {}, h('dt', {}, h('em', {}, k), a.name), h('dd', {}, a.desc)))));
}

export function rosterScreen(app) {
  let sel = app.rosterSel ?? app.wheel.charId ?? CHARACTERS[0].id;
  const detail = h('div.detail-wrap'), grid = h('div.grid');
  const draw = () => {
    app.rosterSel = sel;
    grid.replaceChildren(...CHARACTERS.map((c) => h(`button.card${c.id === sel ? '.sel' : ''}${c.id === app.wheel.charId ? '.mine' : ''}`, { style: { '--c': c.color }, onclick: () => { audio.play('click'); sel = c.id; draw(); } },
      h('img', { src: portrait(c.id), alt: '' }), h('b', {}, c.name), h('small', {}, c.role), c.id === app.wheel.charId && h('span.tag', {}, 'Senin'))));
    detail.replaceChildren(sel === app.wheel.charId ? btn('play', 'Hemen oyna', () => app.playBots())
      : btn('play', 'Bu karakteri seç', guard(async () => { await app.net.pickCharacter(sel); return `${getCharacter(sel).name} seçildi!`; })), charDetail(getCharacter(sel)));
  };
  draw();
  return { root: h('div.screen.sheet', {}, head(app, 'Karakterler'), h('div.roster', {}, grid, detail)) };
}

export function wheelScreen(app) {
  const cv = h('canvas.wheel-cv'), view = new WheelView(cv);
  const timer = h('div.timer', {}, ''), sub = h('p', {}, ''), result = h('div.result-slot');
  const spinBtn = btn('play', 'Çevir', guard(async () => {
    if (view.spinning) return;
    spinBtn.disabled = true;
    result.replaceChildren();
    const next = await app.net.spinWheel();
    await view.spinTo(next.charId);
    app.setWheel(next);
    audio.play('prize');
    reveal(next.charId, true);
  }));
  const reveal = (id, fresh) => {
    const c = getCharacter(id);
    result.replaceChildren(h(`div.prize${fresh ? '.fresh' : ''}`, { style: { '--c': c.color } }, h('img', { src: portrait(id), alt: '' }),
      h('div', {}, h('small', {}, fresh ? 'Çarktan çıktı!' : 'Şu anki karakterin'), h('h3', {}, c.name), h('p', {}, `${c.title} · ${c.role}`), h('p.lore', {}, c.lore))));
    if (fresh) result.append(btn('go', 'Hemen oyna', () => app.playBots()));
  };
  if (app.wheel.charId) reveal(app.wheel.charId, false);
  const tick = () => {
    const left = app.wheelLeft(), ready = left <= 0;
    if (view.spinning) return;
    timer.textContent = ready ? 'Hazır!' : formatLeft(left);
    sub.textContent = ready ? 'Bir çevirme hakkın var.' : 'Sonraki çevirme hakkına kalan süre';
    spinBtn.disabled = !ready;
  };
  tick();
  const onResize = () => view.draw();
  addEventListener('resize', onResize);
  requestAnimationFrame(onResize);
  return {
    root: h('div.screen.sheet', {}, head(app, 'Karakter Çarkı'), h('div.wheel-layout', {}, h('div.wheel-box', {}, cv), h('div.wheel-side', {}, h('div.timer-box', {}, sub, timer), spinBtn, h('p.hint', {}, 'Kararsız mısın? Çark senin yerine seçsin. Hak 48 saatte bir yenilenir; Karakterler ekranından istediğin an değiştirebilirsin.'), result,
      app.debug && btn('small', 'Debug: çark hakkını sıfırla', guard(async () => { await app.net.debugWheel(); app.refresh(); }))))),
    tick, busy: () => view.spinning, dispose: () => removeEventListener('resize', onResize),
  };
}

export function lobbyScreen(app) {
  const { net } = app, online = net.mode === 'online', room = net.room;
  const code = h('input', { placeholder: 'Oda kodu', maxLength: 5, autocomplete: 'off', 'aria-label': 'Oda kodu', oninput: (e) => { e.target.value = e.target.value.toUpperCase(); } });
  const join = guard(() => net.joinRoom(code.value));
  let main;
  if (!room) {
    main = h('section.panel.room-empty', {}, h('h3', {}, 'Oda kur'), h('p', {}, online ? 'Kodu paylaş, 10 kişiye kadar birlikte oynayın. Boş yerleri botlar doldurur.' : 'Yerel bot modundasın: odadaki dokuz yeri botlar doldurur. Gerçek oyuncular için oyunu sunucuyla başlat.'),
      btn('play', 'Oda kur', guard(() => net.createRoom())),
      h('h3', {}, 'Koda katıl'), h('form.row', { onsubmit: (e) => { e.preventDefault(); join(); } }, code, h('button.btn', {}, 'Katıl')));
  } else {
    const host = room.hostId === app.profile.id, me = room.members.find((m) => m.id === app.profile.id);
    const waiting = room.members.filter((m) => m.id !== room.hostId && !m.ready).length;
    const slots = Array.from({ length: MAX_PLAYERS }, (_, i) => {
      const m = room.members[i];
      if (!m) return h('div.slot.empty', {}, room.fill ? 'Bot' : 'Boş');
      const isHost = m.id === room.hostId;
      return h(`div.slot${m.ready || isHost ? '.ready' : ''}${m === me ? '.me' : ''}`, {}, face(m.charId), h('b', {}, m.name), h('small', {}, isHost ? 'Oda sahibi' : m.ready ? 'Hazır' : 'Bekleniyor'));
    });
    main = h('section.panel.room', {},
      h('div.room-head', {}, h('div', {}, h('small', {}, 'Oda kodu'), h('button.code', { title: 'Kopyala', onclick: () => app.copy(room.code) }, room.code, icon('copy'))), h('div.grow'), h('div.count', {}, `${room.members.length}/10`)),
      h('div.slots', {}, slots),
      h('div.opts', {}, h('label', {}, 'Bot zorluğu'), diffPicker(room.difficulty, guard((d) => net.setRoomOptions({ difficulty: d })), !host),
        online && h('label.check', {}, h('input', { type: 'checkbox', checked: room.fill, disabled: !host, onchange: guard((e) => net.setRoomOptions({ fill: e.target.checked })) }), 'Boş yerleri botlarla doldur')),
      h('div.row', {}, btn('', 'Odadan ayrıl', guard(() => net.leaveRoom())), h('div.grow'),
        !app.wheel.charId ? btn('play', 'Önce karakter seç', () => app.go('roster'))
          : host ? btn('play', room.playing ? 'Maç sürüyor' : waiting ? `${waiting} oyuncu bekleniyor` : 'Maçı başlat', guard(() => net.startRoom()), { disabled: waiting > 0 || room.playing })
            : btn(me?.ready ? '' : 'play', me?.ready ? 'Hazır değilim' : 'Hazırım', guard(() => net.setReady(!me?.ready)), { disabled: room.playing })));
  }
  const add = h('input', { placeholder: 'Kullanıcı adı veya ID', maxLength: 20, autocomplete: 'off', 'aria-label': 'Arkadaş ekle' });
  const STATE = { match: 'Maçta', room: 'Odada', menu: 'Çevrimiçi' };
  const friends = h('section.panel.friends', {}, h('h3', {}, 'Arkadaşlar'),
    h('form.row', { onsubmit: (e) => { e.preventDefault(); guard(async () => { const r = await net.addFriend(add.value); add.value = ''; return r; })(); } }, add, h('button.btn', {}, 'Ekle')),
    h('button.my-id', { onclick: () => app.copy(app.profile.id), title: 'Kopyala' }, 'Senin ID’n: ', h('b', {}, app.profile.id), icon('copy')),
    net.requests.map((f) => h('div.friend.req', {}, h('span', {}, h('b', {}, f.name), h('small', {}, 'Arkadaş olmak istiyor')), btn('small.go', 'Kabul', guard(() => net.acceptFriend(f.id))), btn('small', 'Sil', guard(() => net.removeFriend(f.id))))),
    net.friends.length || net.requests.length ? [...net.friends].sort((a, b) => b.online - a.online).map((f) => h(`div.friend${f.online ? '.on' : ''}`, {}, h('i.dot'), h('span', {}, h('b', {}, f.name), h('small', {}, f.online ? STATE[f.state] ?? 'Çevrimiçi' : 'Çevrimdışı')),
      room && f.online && f.state !== 'match' && !room.members.some((m) => m.id === f.id) && btn('small.go', 'Davet et', guard(async () => { await net.inviteFriend(f.id); return `${f.name} davet edildi.`; })),
      h('button.icon-btn.tiny', { 'aria-label': `${f.name} adlı arkadaşı sil`, onclick: guard(() => net.removeFriend(f.id)) }, icon('close')))) : h('p.hint', {}, online ? 'Henüz arkadaşın yok. ID’ni paylaş ya da bir isim ekle.' : 'Yerel modda liste yalnızca bu cihazda tutulur; durum bilgisi sunucuyla gelir.'));
  return { root: h('div.screen.sheet', {}, head(app, 'Oda ve Arkadaşlar', h(`div.pill.net${online && app.status.connected ? '.on' : ''}`, {}, h('i.dot'), online ? (app.status.connected ? 'Çevrimiçi' : 'Bağlanıyor…') : 'Yerel bot modu')), h('div.lobby', {}, main, friends)) };
}

const slider = (label, value, on) => h('label.field', {}, h('span', {}, label), h('input', { type: 'range', min: 0, max: 1, step: 0.05, value, oninput: (e) => on(Number(e.target.value)) }));
export function settingsFields(app) {
  const s = app.settings;
  return [
    slider('Ses', s.volume, (v) => app.setSetting('volume', v)), slider('Ortam müziği', s.music, (v) => app.setSetting('music', v)),
    h('label.field', {}, h('span', {}, 'Ekran sarsıntısı'), h('input', { type: 'checkbox', checked: s.shake, onchange: (e) => app.setSetting('shake', e.target.checked) })),
  ];
}
export function settingsScreen(app) {
  const name = h('input', { value: app.profile.name, maxLength: 14, 'aria-label': 'Kullanıcı adı' });
  const saveName = guard(async () => { const n = cleanName(name.value); if (n.length < 2) throw new Error('İsim en az 2 karakter olmalı.'); await app.setName(n); name.value = n; return 'İsim kaydedildi.'; });
  const q = h('div.seg', {}, [['auto', 'Otomatik'], ['low', 'Düşük'], ['medium', 'Orta'], ['high', 'Yüksek']].map(([k, l]) => h(`button${app.settings.quality === k ? '.on' : ''}`, { onclick: () => { audio.play('click'); app.setSetting('quality', k); app.refresh(); } }, l)));
  const keys = [['WASD', 'Hareket'], ['Fare + sol tık', 'Nişan ve ateş (basılı tut)'], ['Sağ tık / Q', 'Süper (basılı tut: nişan, bırak: kullan)'], ['E / Boşluk', 'Kaçış ya da kalkan'], ['Esc', 'Duraklat'], ['Mobil', 'Sol çubuk hareket; sağ çubuk sürükle-bırak ateş, dokun otomatik nişan']];
  return { root: h('div.screen.sheet', {}, head(app, 'Ayarlar'), h('div.settings', {},
    h('section.panel', {}, h('h3', {}, 'Profil'), h('form.row', { onsubmit: (e) => { e.preventDefault(); saveName(); } }, name, h('button.btn', {}, 'Kaydet')), h('button.my-id', { onclick: () => app.copy(app.profile.id) }, 'ID: ', h('b', {}, app.profile.id), icon('copy')), h('h3', {}, 'Ses ve görüntü'), settingsFields(app), h('div.field', {}, h('span', {}, 'Grafik'), q)),
    h('section.panel', {}, h('h3', {}, 'Kontroller'), h('dl.keys', {}, keys.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))))))) };
}

export function resultScreen(app, s, { over }) {
  const me = s.me, rank = me.rank, win = rank === 1;
  const rows = standings(s.fighters).map((f) => h(`tr${f === me ? '.me' : ''}`, {}, h('td', {}, f.rank ? `#${f.rank}` : '–'), h('td.who', {}, face(f.charId), h('span', {}, f.name, h('small', {}, f.def.name))), h('td', {}, f.kills), h('td', {}, Math.round(f.damage).toLocaleString('tr')), h('td', {}, f.cubes)));
  return { root: h(`div.screen.result${win ? '.win' : ''}`, {}, h('div.panel.result-panel', {},
    h('div.rank', {}, h('b', {}, `#${rank}`), h('div', {}, h('h2', {}, win ? 'Son ayakta kalan sensin!' : rank <= 3 ? 'Az kalmıştı!' : 'Elendin'), h('p', {}, win ? 'Harita artık gerçekten yalnız.' : `${me.kills} eleme · ${Math.round(me.damage).toLocaleString('tr')} hasar · ${me.cubes} güç küpü`))),
    h('div.table-wrap', {}, h('table', {}, h('thead', {}, h('tr', {}, ['Sıra', 'Oyuncu', 'Eleme', 'Hasar', 'Küp'].map((t) => h('th', {}, t)))), h('tbody', {}, rows))),
    h('div.row', {}, btn('', app.net.room ? 'Odaya dön' : 'Menü', () => app.leaveMatch()), !over && btn('', 'Maçı izle', () => app.watch()), h('div.grow'), !s.online && btn('play', 'Tekrar oyna', () => app.playBots())))) };
}

// Oturumlar, arkadaşlık, odalar ve çark. Taşıyıcıdan bağımsızdır: send(obj) yeter.
import { randomInt } from 'node:crypto';
import { MAX_PLAYERS } from '../src/core/constants.js';
import { makeRng } from '../src/core/math.js';
import { cleanName } from '../src/core/storage.js';
import { makeBots } from '../src/ai/names.js';
import { DIFFICULTY } from '../src/ai/bot.js';
import { isCharacter } from '../src/characters/registry.js';
import { emptyWheel, pick, spin, wheelStatus } from '../src/wheel/wheel.js';
import { Match } from './match.js';

const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_FRIENDS = 100;
class UserError extends Error {}
const need = (ok, msg) => { if (!ok) throw new UserError(msg); };

export class Lobby {
  constructor(store, { debug = false, now = Date.now } = {}) {
    this.store = store; this.debug = debug; this.now = now;
    this.online = new Map(); // id -> { id, user, send, room, match }
    this.rooms = new Map();
  }

  /** Bir bağlantı için mesaj işleyici oluşturur. */
  connection(send, close) {
    let me = null;
    return {
      message: (m) => {
        if (!m || typeof m !== 'object') return;
        if (me && m.t === 'i') { me.match?.input(me.id, m); return; }
        if (me && m.t === 'spec') { me.match?.spectate(me.id, m.d); return; }
        if (me && m.t === 'match.leave') { me.match?.leave(me.id); me.match = null; this.#presence(me); return; }
        try {
          let data;
          if (m.t === 'hello') { need(!me, 'Zaten bağlısın.'); [me, data] = this.#hello(m, send, close); } else {
            need(me, 'Önce giriş yap.');
            const fn = Object.hasOwn(this.api, m.t) ? this.api[m.t] : null;
            need(fn, 'Bilinmeyen istek.');
            data = fn.call(this, me, m);
          }
          send({ t: 're', rid: m.rid, data: data ?? null });
          if (m.t === 'hello') this.#afterHello(me);
        } catch (e) {
          if (!(e instanceof UserError)) console.error(e);
          send({ t: 're', rid: m.rid, err: e instanceof UserError ? e.message : 'Sunucu hatası.' });
        }
      },
      close: () => { if (me && this.online.get(me.id) === me) this.#drop(me); },
    };
  }

  #hello(m, send, close) {
    need(typeof m.id === 'string' && /^SB-[2-9A-HJ-NP-Z]{6}$/.test(m.id), 'Geçersiz ID.');
    need(typeof m.secret === 'string' && m.secret.length >= 16 && m.secret.length <= 64, 'Geçersiz anahtar.');
    const user = this.store.auth(m.id, m.secret, cleanName(m.name) || 'Oyuncu');
    need(user, 'Bu ID başka bir cihaza ait.');
    const old = this.online.get(user.id);
    const s = { id: user.id, user, send, close, room: old?.room ?? null, match: old?.match ?? null };
    this.online.set(user.id, s);
    if (old) old.close(); // aynı hesap iki sekmede: eskisi kapanır
    // Kopma sonrası: süren maça geri dön
    if (!s.match) for (const r of this.rooms.values()) if (r.match?.players.some((p) => p.pid === user.id)) s.match = r.match;
    return [s, { now: this.now(), id: user.id }];
  }
  #afterHello(s) {
    if (s.match && !s.match.join(s.id, s.send)) s.match = null;
    s.send({ t: 'room', room: s.room ? this.#roomView(s.room) : null });
    this.#sendFriends(s);
    this.#presence(s);
  }
  #drop(s) {
    this.online.delete(s.id);
    s.match?.leave(s.id);
    this.#leaveRoom(s);
    this.#presence(s);
  }

  // ---- arkadaşlar ----
  #sendFriends(s) {
    const view = (id) => { const u = this.store.get(id), o = this.online.get(id); return { id, name: u?.name ?? id, online: !!o, state: o?.match ? 'match' : o?.room ? 'room' : 'menu' }; };
    s.send({ t: 'friends', friends: s.user.friends.map(view), requests: s.user.requests.map(view) });
  }
  #presence(s) { for (const id of [s.id, ...s.user.friends]) { const o = this.online.get(id); if (o) this.#sendFriends(o); } }
  #befriend(a, b) {
    for (const [x, y] of [[a, b], [b, a]]) {
      if (!x.friends.includes(y.id)) x.friends.push(y.id);
      x.requests = x.requests.filter((r) => r !== y.id);
    }
    this.store.save();
    for (const u of [a, b]) { const o = this.online.get(u.id); if (o) this.#sendFriends(o); }
  }

  // ---- odalar ----
  #roomView(r) {
    return { code: r.code, hostId: r.hostId, difficulty: r.difficulty, fill: r.fill, playing: !!r.match, members: r.members.map((s) => ({ id: s.id, name: s.user.name, charId: s.user.wheel.charId, ready: r.ready.has(s.id) })) };
  }
  #pushRoom(r) { const v = this.#roomView(r); for (const s of r.members) s.send({ t: 'room', room: v }); }
  #enter(s, r) {
    this.#leaveRoom(s);
    r.members.push(s);
    s.room = r;
    this.#pushRoom(r);
    this.#presence(s);
  }
  #leaveRoom(s) {
    const r = s.room;
    if (!r) return;
    s.room = null;
    // Yeniden bağlanan oturumda üye nesnesi değişmiş olabilir; kimliğe göre çıkar.
    r.members = r.members.filter((q) => q.id !== s.id);
    r.ready.delete(s.id);
    if (!r.members.length) { if (!r.match) this.rooms.delete(r.code); return; }
    if (r.hostId === s.id) r.hostId = r.members[0].id;
    this.#pushRoom(r);
  }

  api = {
    'wheel.get': (s) => wheelStatus(s.user.wheel, this.now()),
    'wheel.spin': (s) => {
      const next = spin(s.user.wheel, this.now(), () => randomInt(1 << 30) / (1 << 30));
      need(next, 'Çark henüz dolmadı.');
      s.user.wheel = next;
      this.store.save();
      if (s.room) this.#pushRoom(s.room);
      return wheelStatus(next, this.now());
    },
    'char.pick': (s, m) => {
      const next = pick(s.user.wheel, m.charId);
      need(next, 'Böyle bir karakter yok.');
      s.user.wheel = next;
      this.store.save();
      if (s.room) this.#pushRoom(s.room);
      return wheelStatus(next, this.now());
    },
    'wheel.debug': (s, m) => {
      need(this.debug, 'Sunucuda debug kapalı (SB_DEBUG=1 ile başlat).');
      s.user.wheel = isCharacter(m.charId) ? { charId: m.charId, spunAt: this.now() } : emptyWheel();
      this.store.save();
      if (s.room) this.#pushRoom(s.room);
      return wheelStatus(s.user.wheel, this.now());
    },
    name: (s, m) => {
      const n = cleanName(m.name);
      need(n.length >= 2, 'İsim en az 2 karakter olmalı.');
      s.user.name = n;
      this.store.save();
      if (s.room) this.#pushRoom(s.room);
      this.#presence(s);
      return n;
    },
    'friend.add': (s, m) => {
      const q = String(m.q ?? '').trim().slice(0, 20);
      need(q, 'Bir kullanıcı adı ya da ID yaz.');
      const hits = this.store.find(q).filter((u) => u.id !== s.id);
      need(hits.length, 'Böyle bir oyuncu bulunamadı.');
      need(hits.length === 1, 'Bu isimde birden çok oyuncu var; ID ile ekle.');
      const u = hits[0];
      need(!s.user.friends.includes(u.id), 'Zaten arkadaşsınız.');
      need(s.user.friends.length < MAX_FRIENDS && u.requests.length < MAX_FRIENDS, 'Liste dolu.');
      if (s.user.requests.includes(u.id)) { this.#befriend(s.user, u); return `${u.name} artık arkadaşın.`; }
      if (!u.requests.includes(s.id)) u.requests.push(s.id);
      this.store.save();
      const o = this.online.get(u.id);
      if (o) this.#sendFriends(o);
      return `${u.name} adlı oyuncuya istek gönderildi.`;
    },
    'friend.accept': (s, m) => { need(s.user.requests.includes(m.id) && this.store.get(m.id), 'İstek bulunamadı.'); this.#befriend(s.user, this.store.get(m.id)); },
    'friend.remove': (s, m) => {
      const u = this.store.get(m.id);
      s.user.friends = s.user.friends.filter((i) => i !== m.id);
      s.user.requests = s.user.requests.filter((i) => i !== m.id);
      if (u) u.friends = u.friends.filter((i) => i !== s.id);
      this.store.save();
      this.#sendFriends(s);
      const o = this.online.get(m.id);
      if (o) this.#sendFriends(o);
    },
    'room.create': (s) => {
      let code;
      do code = Array.from({ length: 5 }, () => ABC[randomInt(ABC.length)]).join(''); while (this.rooms.has(code));
      const r = { code, hostId: s.id, difficulty: 'mixed', fill: true, members: [], ready: new Set(), match: null };
      this.rooms.set(code, r);
      this.#enter(s, r);
      return code;
    },
    'room.join': (s, m) => {
      const r = this.rooms.get(String(m.code ?? '').trim().toUpperCase());
      need(r, 'Bu kodla açık oda yok.');
      if (s.room === r) return;
      need(!r.match, 'Odada maç sürüyor; bitince katılabilirsin.');
      need(r.members.length < MAX_PLAYERS, 'Oda dolu (10/10).');
      this.#enter(s, r);
    },
    'room.leave': (s) => { this.#leaveRoom(s); s.send({ t: 'room', room: null }); this.#presence(s); },
    'room.ready': (s, m) => {
      need(s.room, 'Odada değilsin.');
      need(!m.v || s.user.wheel.charId, 'Önce karakterini seç.');
      if (m.v) s.room.ready.add(s.id); else s.room.ready.delete(s.id);
      this.#pushRoom(s.room);
    },
    'room.opts': (s, m) => {
      need(s.room?.hostId === s.id, 'Ayarları yalnızca oda sahibi değiştirir.');
      if (m.difficulty === 'mixed' || Object.hasOwn(DIFFICULTY, m.difficulty)) s.room.difficulty = m.difficulty;
      if (typeof m.fill === 'boolean') s.room.fill = m.fill;
      this.#pushRoom(s.room);
    },
    'room.invite': (s, m) => {
      need(s.room, 'Önce oda kur.');
      need(s.user.friends.includes(m.id), 'Arkadaş listende değil.');
      const o = this.online.get(m.id);
      need(o, 'Arkadaşın çevrimdışı.');
      need(!o.match, 'Arkadaşın şu an maçta.');
      o.send({ t: 'invite', from: s.user.name, code: s.room.code });
    },
    'room.start': (s) => {
      const r = s.room;
      need(r?.hostId === s.id, 'Maçı yalnızca oda sahibi başlatır.');
      need(!r.match, 'Maç zaten sürüyor.');
      need(s.user.wheel.charId, 'Önce karakterini seç.');
      need(r.members.every((q) => q.id === s.id || r.ready.has(q.id)), 'Herkes hazır değil.');
      need(r.fill || r.members.length > 1, 'Botlar kapalıyken en az 2 oyuncu gerekir.');
      const seed = randomInt(2 ** 32 - 1);
      const players = r.members.map((q) => ({ pid: q.id, name: q.user.name, charId: q.user.wheel.charId, isBot: false }));
      if (r.fill) players.push(...makeBots(MAX_PLAYERS - players.length, r.difficulty, makeRng(seed ^ 77), players.map((p) => p.name)));
      r.match = new Match({ seed, players, onEnd: (match) => this.#endMatch(r, match) });
      r.ready.clear();
      for (const q of r.members) { q.match = r.match; r.match.join(q.id, q.send); this.#presence(q); }
      this.#pushRoom(r);
    },
  };

  #endMatch(r, match) {
    r.match = null;
    for (const s of this.online.values()) if (s.match === match) { s.match = null; this.#presence(s); }
    if (r.members.length) this.#pushRoom(r); else this.rooms.delete(r.code);
  }
  stop() { for (const r of this.rooms.values()) r.match?.stop(); }
}

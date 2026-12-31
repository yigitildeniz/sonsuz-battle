// Sunucusuz mod: çark localStorage'da, oda yalnızca sen + botlar.
import { MAX_PLAYERS } from '../core/constants.js';
import { LocalSession } from '../core/localSession.js';
import { makeRng } from '../core/math.js';
import { load, randomCode, save } from '../core/storage.js';
import { makeBots } from '../ai/names.js';
import { emptyWheel, pick, sanitizeWheel, spin, wheelStatus } from '../wheel/wheel.js';
import { NetService } from './netService.js';

export class LocalNet extends NetService {
  mode = 'local';
  #offset = 0;
  constructor(note = '') { super(); this.note = note; }

  async connect(profile) {
    this.profile = profile;
    this.friends = load('friends', []).map((f) => ({ ...f, online: false }));
    await this.#syncTime();
    this.emit('status', { mode: 'local', connected: false, note: this.note });
    this.emit('friends', { friends: this.friends, requests: [] });
  }
  /** Sayfayı sunan web sunucusunun Date başlığını saat kaynağı olarak dener. */
  async #syncTime() {
    try {
      const r = await fetch(location.href, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(1500) });
      const d = Date.parse(r.headers.get('date'));
      if (Number.isFinite(d)) this.#offset = Math.abs(d - Date.now()) > 5000 ? d - Date.now() : 0;
    } catch { /* çevrimdışı: cihaz saati kullanılır */ }
  }
  now() {
    // Saat geri alınarak hak kazanılamasın diye görülen en ileri zaman saklanır.
    const t = Math.max(Date.now() + this.#offset, load('lastSeen', 0));
    save('lastSeen', t);
    return t;
  }

  #wheel() { return sanitizeWheel(load('wheel', null)); }
  async getWheel() { return wheelStatus(this.#wheel(), this.now()); }
  async spinWheel() {
    const now = this.now(), next = spin(this.#wheel(), now);
    if (!next) throw new Error('Çark henüz dolmadı.');
    save('wheel', next);
    return wheelStatus(next, now);
  }
  async pickCharacter(charId) {
    const next = pick(this.#wheel(), charId);
    if (!next) throw new Error('Böyle bir karakter yok.');
    save('wheel', next);
    const s = await this.getWheel();
    if (this.room) { this.room.members[0].charId = s.charId; this.emit('room', this.room); }
    this.emit('wheel', s);
    return s;
  }
  async debugWheel(charId) {
    save('lastSeen', 0);
    save('wheel', charId ? { charId, spunAt: this.now() } : emptyWheel());
    const s = await this.getWheel();
    this.emit('wheel', s);
    if (this.room) { this.room.members[0].charId = s.charId; this.emit('room', this.room); }
    return s;
  }
  async setName(name) { this.profile.name = name; if (this.room) { this.room.members[0].name = name; this.emit('room', this.room); } }

  async addFriend(q) {
    q = q.trim();
    if (!q) throw new Error('Bir kullanıcı adı ya da ID yaz.');
    if (q.toUpperCase() === this.profile.id) throw new Error('Bu senin ID’n.');
    if (this.friends.some((f) => f.id === q)) throw new Error('Zaten listende.');
    this.friends.push({ id: q, name: q, online: false });
    this.#saveFriends();
    return 'Listeye kaydedildi. Sunucuya bağlanınca istek gönderebilirsin.';
  }
  async removeFriend(id) { this.friends = this.friends.filter((f) => f.id !== id); this.#saveFriends(); }
  #saveFriends() { save('friends', this.friends.map(({ id, name }) => ({ id, name }))); this.emit('friends', { friends: this.friends, requests: [] }); }
  async inviteFriend() { throw new Error('Davet için çevrimiçi sunucu gerekiyor.'); }

  async createRoom() {
    const { charId } = await this.getWheel();
    this.room = { code: randomCode(5), hostId: this.profile.id, difficulty: load('difficulty', 'mixed'), fill: true, members: [{ id: this.profile.id, name: this.profile.name, charId, ready: false }] };
    this.emit('room', this.room);
  }
  async joinRoom() { throw new Error('Yerel moddasın: başka odalara katılmak için sunucu gerekiyor.'); }
  async leaveRoom() { this.room = null; this.emit('room', null); }
  async setReady(v) { this.room.members[0].ready = v; this.emit('room', this.room); }
  async setRoomOptions(o) { Object.assign(this.room, o); this.emit('room', this.room); }
  async startRoom() { this.playLocal(this.room.members[0].charId, this.room.difficulty); this.room.members[0].ready = false; }

  playLocal(charId, difficulty) { this.emit('match', createBotMatch(this.profile, charId, difficulty)); }
}

export function createBotMatch(profile, charId, difficulty) {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const bots = makeBots(MAX_PLAYERS - 1, difficulty, makeRng(seed ^ 77), [profile.name]);
  return new LocalSession({ seed, players: [{ pid: profile.id, name: profile.name, charId, isBot: false }, ...bots] });
}

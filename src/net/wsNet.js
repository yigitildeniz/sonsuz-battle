// WebSocket taşıyıcısı: istek/yanıt (rid) + sunucu itmeleri, otomatik yeniden bağlanma.
import { NetService } from './netService.js';
import { RemoteSession } from './remoteSession.js';

export class WebSocketNet extends NetService {
  mode = 'online';
  #ws = null; #rid = 0; #wait = new Map(); #offset = 0; #closed = false; #retry = 0; #session = null; #fresh = false;
  constructor(cfg) { super(); this.cfg = cfg; }

  async connect(profile) {
    this.profile = profile;
    await this.#open();
  }
  #open() {
    return new Promise((ok, fail) => {
      const ws = (this.#ws = new WebSocket(this.cfg.wsUrl));
      const timer = setTimeout(() => ws.close(), this.cfg.connectTimeoutMs);
      let ready = false;
      ws.onopen = async () => {
        this.#fresh = !!this.#session; // yanıtla aynı pakette 'room' gelebilir; önceden ayarla
        try {
          const { id, secret, name } = this.profile;
          const r = await this.#req('hello', { id, secret, name });
          clearTimeout(timer);
          this.#offset = r.now - Date.now();
          ready = true;
          this.#retry = 0;
          this.emit('status', { mode: 'online', connected: true });
          ok();
        } catch (e) { fail(e); ws.close(); }
      };
      ws.onmessage = (m) => this.#onMessage(JSON.parse(m.data));
      ws.onclose = () => {
        clearTimeout(timer);
        for (const w of this.#wait.values()) w.fail(new Error('Bağlantı koptu.'));
        this.#wait.clear();
        if (!ready) { fail(new Error('Sunucuya ulaşılamadı.')); return; }
        if (this.#closed) return;
        this.emit('status', { mode: 'online', connected: false, note: 'Bağlantı koptu, yeniden deneniyor…' });
        this.#reconnect();
      };
    });
  }
  #reconnect() {
    setTimeout(() => { if (!this.#closed) this.#open().catch(() => this.#reconnect()); }, Math.min(8000, 700 * 2 ** this.#retry++));
  }
  #send(o) { if (this.#ws?.readyState === 1) this.#ws.send(JSON.stringify(o)); }
  #req(t, data = {}) {
    if (this.#ws?.readyState !== 1) return Promise.reject(new Error('Sunucuya bağlı değilsin.'));
    return new Promise((ok, fail) => {
      const rid = ++this.#rid;
      const to = setTimeout(() => { this.#wait.delete(rid); fail(new Error('Sunucu yanıt vermedi.')); }, 6000);
      this.#wait.set(rid, { ok: (v) => { clearTimeout(to); ok(v); }, fail: (e) => { clearTimeout(to); fail(e); } });
      this.#send({ t, rid, ...data });
    });
  }
  #onMessage(m) {
    switch (m.t) {
      case 're': { const w = this.#wait.get(m.rid); this.#wait.delete(m.rid); if (m.err) w?.fail(new Error(m.err)); else w?.ok(m.data); break; }
      case 's': this.#session?.onSnapshot(m); break;
      case 'friends': this.friends = m.friends; this.requests = m.requests; this.emit('friends', m); break;
      case 'room':
        // Yeniden bağlandık ama sunucu 'start' yollamadı: maç biz yokken bitmiş.
        if (this.#fresh) { this.#fresh = false; this.#session = null; this.emit('matchlost'); }
        this.room = m.room; this.emit('room', m.room); break;
      case 'invite': this.emit('invite', m); break;
      case 'start': this.#fresh = false; this.#session = new RemoteSession(m, (o) => this.#send(o)); this.emit('match', this.#session); break;
    }
  }
  now() { return Date.now() + this.#offset; }
  getWheel() { return this.#req('wheel.get'); }
  spinWheel() { return this.#req('wheel.spin'); }
  async pickCharacter(charId) { const s = await this.#req('char.pick', { charId }); this.emit('wheel', s); return s; }
  async debugWheel(charId) { const s = await this.#req('wheel.debug', { charId }); this.emit('wheel', s); return s; }
  setName(name) { return this.#req('name', { name }); }
  addFriend(q) { return this.#req('friend.add', { q }); }
  acceptFriend(id) { return this.#req('friend.accept', { id }); }
  removeFriend(id) { return this.#req('friend.remove', { id }); }
  inviteFriend(id) { return this.#req('room.invite', { id }); }
  createRoom() { return this.#req('room.create'); }
  joinRoom(code) { return this.#req('room.join', { code }); }
  leaveRoom() { return this.#req('room.leave'); }
  setReady(v) { return this.#req('room.ready', { v }); }
  setRoomOptions(o) { return this.#req('room.opts', o); }
  startRoom() { return this.#req('room.start'); }
  close() { this.#closed = true; this.#ws?.close(); }
}

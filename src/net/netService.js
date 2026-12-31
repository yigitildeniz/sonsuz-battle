// AĞ SERVİSİ ARAYÜZÜ
// UI yalnızca bu arayüzü bilir. Yeni bir taşıyıcı (ör. Firebase) eklemek için
// NetService'i genişletip createNetService içinde seçmek yeterlidir.
//
// Olaylar: 'status' {mode, connected, note} · 'friends' {friends, requests}
//          'room' oda|null · 'invite' {from, code} · 'match' oturum · 'wheel' çark durumu
//          'matchlost' (kopukken biten maç)
// Oda:     { code, hostId, difficulty, fill, members: [{ id, name, charId, ready }] }
import { Emitter } from '../core/emitter.js';

export class NetService extends Emitter {
  mode = 'none';
  room = null;
  friends = [];
  requests = [];
  async connect(_profile) { throw new Error('uygulanmadı'); }
  /** Güvenilir "şimdi" (ms). */
  now() { return Date.now(); }
  async getWheel() {}
  async spinWheel() {}
  /** Karakteri doğrudan seçer; çark hakkını harcamaz. */
  async pickCharacter(_charId) {}
  async setName(_name) {}
  async addFriend(_nameOrId) {}
  async acceptFriend(_id) {}
  async removeFriend(_id) {}
  async inviteFriend(_id) {}
  async createRoom() {}
  async joinRoom(_code) {}
  async leaveRoom() {}
  async setReady(_ready) {}
  async setRoomOptions(_opts) {}
  async startRoom() {}
  /** Geliştirici araçları; sunucuda SB_DEBUG=1 gerekir. */
  async debugWheel(_charId) {}
  close() {}
}

// Basit JSON deposu: profil, arkadaşlık, çark. Yazımlar birleştirilir ve atomiktir.
import { createHash, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { emptyWheel } from '../src/wheel/wheel.js';

const hash = (s) => createHash('sha256').update(s).digest('hex');

export class Store {
  #timer = null;
  constructor(file) {
    this.file = file;
    this.users = new Map();
    if (!file) return; // bellek içi (testler)
    mkdirSync(dirname(file), { recursive: true });
    try { this.users = new Map(Object.entries(JSON.parse(readFileSync(file, 'utf8')).users)); }
    catch (e) { if (e.code !== 'ENOENT') throw new Error(`Veri dosyası okunamadı (${file}): ${e.message}`); }
  }
  /** Kullanıcıyı doğrular; ilk gelişte kaydeder. Gizli anahtar yanlışsa null. */
  auth(id, secret, name) {
    const h = hash(secret);
    let u = this.users.get(id);
    if (!u) { u = { id, h, name, friends: [], requests: [], wheel: emptyWheel() }; this.users.set(id, u); this.save(); }
    if (!timingSafeEqual(Buffer.from(u.h), Buffer.from(h))) return null;
    if (u.name !== name) { u.name = name; this.save(); }
    return u;
  }
  get(id) { return this.users.get(id); }
  find(q) {
    const byId = this.users.get(q.toUpperCase());
    if (byId) return [byId];
    const n = q.toLocaleLowerCase('tr');
    return [...this.users.values()].filter((u) => u.name.toLocaleLowerCase('tr') === n);
  }
  save() {
    if (!this.file || this.#timer) return;
    this.#timer = setTimeout(() => this.flush(), 400);
  }
  flush() {
    clearTimeout(this.#timer);
    this.#timer = null;
    if (!this.file) return;
    writeFileSync(`${this.file}.tmp`, JSON.stringify({ users: Object.fromEntries(this.users) }));
    renameSync(`${this.file}.tmp`, this.file);
  }
}

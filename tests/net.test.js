import assert from 'node:assert/strict';
import test from 'node:test';
import WebSocket from 'ws';
import { startServer } from '../server/index.js';
import { decodeInput } from '../src/net/protocol.js';
import { WebSocketNet } from '../src/net/wsNet.js';
import { spin, wheelStatus, WHEEL_COOLDOWN, emptyWheel, formatLeft, pick } from '../src/wheel/wheel.js';

globalThis.WebSocket ??= WebSocket;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 5000) => { const t = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t > ms) throw new Error(`zaman aşımı: ${fn}`); await wait(15); } };
const prof = (n) => ({ id: `SB-${n.repeat(6)}`, secret: `gizli-anahtar-${n.repeat(8)}`, name: `Test${n}` });

test('çark: 48 saat kuralı ve tekrar etmeme', () => {
  const a = spin(emptyWheel(), 1e12);
  assert.ok(a.charId);
  assert.equal(spin(a, 1e12 + WHEEL_COOLDOWN - 1), null);
  for (let i = 0; i < 50; i++) assert.notEqual(spin(a, 1e12 + WHEEL_COOLDOWN).charId, a.charId);
  assert.equal(formatLeft(wheelStatus(a, 1e12 + 1000).left), '47:59:59');
});

test('serbest seçim çark süresini değiştirmez', () => {
  const a = spin(emptyWheel(), 1e12), b = pick(a, 'emir');
  assert.deepEqual(b, { charId: 'emir', spunAt: 1e12 });
  assert.equal(pick(a, 'yok'), null);
  assert.equal(wheelStatus(pick(emptyWheel(), 'yigit'), 1e12).ready, true);
});

test('girdi doğrulama', () => {
  assert.deepEqual(decodeInput([NaN, 99, 'x', -5, 7]), { mx: 0, my: 0, aim: 0, dist: 0, fire: true, super: true, util: true });
  assert.equal(decodeInput(null), null);
});

test('sunucu: arkadaşlık, oda, maç, tahmin ve yeniden bağlanma', async () => {
  let now = 1e12;
  const srv = await startServer({ port: 0, dataFile: null, now: () => now });
  const make = async (n) => { const c = new WebSocketNet({ wsUrl: `ws://localhost:${srv.port}/ws`, connectTimeoutMs: 3000 }); await c.connect(prof(n)); return c; };
  const a = await make('A'), b = await make('B');
  try {
    // kimlik: yanlış anahtar reddedilir
    const bad = new WebSocketNet({ wsUrl: `ws://localhost:${srv.port}/ws`, connectTimeoutMs: 3000 });
    await assert.rejects(bad.connect({ ...prof('A'), secret: 'x'.repeat(20) }), /başka bir cihaza/);

    // arkadaşlık
    await a.addFriend('testb');
    await until(() => b.requests.length === 1);
    await b.acceptFriend(prof('A').id);
    await until(() => a.friends[0]?.online && b.friends[0]?.online);

    // çark sunucu zamanıyla işler
    await a.createRoom();
    await assert.rejects(a.startRoom(), /karakterini/);
    const w = await a.spinWheel();
    assert.equal(w.ready, false);
    await assert.rejects(a.spinWheel(), /dolmadı/);
    await assert.rejects(a.debugWheel(), /debug/);
    now += WHEEL_COOLDOWN;
    assert.equal((await a.getWheel()).ready, true);
    await b.spinWheel();
    assert.equal((await b.pickCharacter('emir')).charId, 'emir');
    await assert.rejects(b.pickCharacter('yok'), /karakter yok/);

    // davet, katılma, hazır olma
    let inv = null;
    b.on('invite', (i) => { inv = i; });
    await a.inviteFriend(prof('B').id);
    await until(() => inv);
    await assert.rejects(b.joinRoom('XXXXX'), /açık oda yok/);
    await b.joinRoom(inv.code);
    await until(() => a.room.members.length === 2);
    await assert.rejects(b.startRoom(), /oda sahibi/);
    await assert.rejects(a.startRoom(), /hazır değil/);
    await b.setReady(true);

    let sa = null, sb = null, sb2 = null;
    a.on('match', (s) => { sa = s; });
    b.on('match', (s) => { if (sb) sb2 = s; else sb = s; });
    await a.startRoom();
    await until(() => sa && sb);
    assert.equal(sa.fighters.length, 10);

    // A yürür; tahmin ile sunucu konumu örtüşmeli
    const idle = { mx: 0, my: 0, aim: 0, dist: 3, fire: false, super: false, util: false };
    let inA = { ...idle };
    const loop = setInterval(() => { sa.update(0.016, inA); (sb2 ?? sb).update(0.016, idle); sa.drainEvents(); }, 16);
    const sf = () => srv.lobby.online.get(prof('A').id).match.world.fighters[sa.me.id];
    try {
      await until(() => sa.state === 'play', 6000);
      const x0 = sf().x, y0 = sf().y, ang = Math.atan2(30 - y0, 30 - x0);
      inA = { ...idle, mx: Math.cos(ang), my: Math.sin(ang), aim: ang, fire: true };
      await wait(900);
      assert.ok(Math.hypot(sf().x - x0, sf().y - y0) > 1.5, 'sunucuda hareket etmeli');
      assert.ok(sf().ammo < 3, 'ateş etmeli');
      inA = { ...idle };
      await wait(500);
      if (sa.me.alive) assert.ok(Math.hypot(sf().x - sa.me.rx, sf().y - sa.me.ry) < 0.6, 'tahmin sunucuyla örtüşmeli');

      // B koparsa bot devralır, dönünce geri alır
      const bf = srv.lobby.online.get(prof('A').id).match.world.fighters[sb.me.id];
      srv.lobby.online.get(prof('B').id).close();
      await until(() => bf.brain);
      await until(() => sb2 && !bf.brain, 6000);
    } finally { clearInterval(loop); }
  } finally { a.close(); b.close(); await srv.close(); }
});

test('maç, oyuncu kopukken biterse istemci bilgilendirilir', async () => {
  const srv = await startServer({ port: 0, dataFile: null });
  const c = new WebSocketNet({ wsUrl: `ws://localhost:${srv.port}/ws`, connectTimeoutMs: 3000 });
  try {
    await c.connect(prof('C'));
    await c.spinWheel();
    await c.createRoom();
    let started = false, lost = false;
    c.on('match', () => { started = true; });
    c.on('matchlost', () => { lost = true; });
    await c.startRoom();
    await until(() => started);
    const s = srv.lobby.online.get(prof('C').id);
    const { match } = s;
    s.close();
    await until(() => !srv.lobby.online.has(prof('C').id));
    match.stop();
    await until(() => lost, 6000);
    assert.equal(srv.lobby.rooms.size, 0, 'boş oda silinmeli');
  } finally { c.close(); await srv.close(); }
});

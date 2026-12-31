import assert from 'node:assert/strict';
import test from 'node:test';
import { makeBots } from '../src/ai/names.js';
import { CHARACTERS } from '../src/characters/registry.js';
import { DT, FIGHTER_R, MAP_SIZE as N } from '../src/core/constants.js';
import { makeRng } from '../src/core/math.js';
import { World } from '../src/core/world.js';
import { dealDamage } from '../src/combat/damage.js';
import { generateMap } from '../src/map/generator.js';
import { idx, T } from '../src/map/tiles.js';

test('harita: bağlantılı, simetrik, başlangıçlar açık', () => {
  for (let seed = 0; seed < 60; seed++) {
    const m = generateMap(seed), seen = new Uint8Array(N * N), q = [idx(30, 30)];
    seen[q[0]] = 1;
    while (q.length) {
      const i = q.pop(), x = i % N, y = Math.floor(i / N);
      for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (!m.blocksMove(a, b) && !seen[idx(a, b)]) { seen[idx(a, b)] = 1; q.push(idx(a, b)); }
    }
    for (let i = 0; i < N * N; i++) {
      assert.equal(m.tiles[i], m.tiles[N * N - 1 - i], `simetri ${seed}/${i}`);
      if (!m.blocksMove(i % N, Math.floor(i / N))) assert.ok(seen[i], `erişilemeyen karo ${seed}/${i}`);
    }
    for (const s of m.spawns) assert.ok(!m.blocksMove(Math.floor(s.x), Math.floor(s.y)));
    const crates = m.tiles.filter((t) => t === T.CRATE).length;
    assert.ok(crates >= 12 && crates <= 44, `sandık ${crates}`);
  }
});

const duel = (a, b) => {
  const w = new World({ seed: 5, players: [a, b, 'mira'].map((charId, i) => ({ name: `p${i}`, charId })) });
  w.map.tiles.fill(0); w.map.version++;
  const [p, q, z] = w.fighters;
  p.x = 30; p.y = 30; q.x = 33; q.y = 30; z.x = 5; z.y = 30;
  while (w.state === 'countdown') w.step();
  return { w, p, q };
};
const run = (w, s) => { for (let i = 0; i < s / DT; i++) w.step(); };

test('her karakterin saldırısı ve Süperi çalışır', () => {
  for (const c of CHARACTERS) {
    const { w, p, q } = duel(c.id, 'kadim');
    Object.assign(p.input, { aim: 0, dist: 3, fire: true });
    w.step();
    p.input.fire = false;
    assert.ok(p.ammo < 3, `${c.id} mühimmat harcamalı`);
    run(w, 1.2);
    assert.ok(q.hp < q.maxHp, `${c.id} saldırısı isabet etmeli`);
    assert.ok(p.superCharge > 0);

    const hp = q.hp;
    q.x = 32.5; q.y = 30; q.kx = q.ky = 0; p.x = 30; p.y = 30;
    p.superCharge = 1;
    p.input.super = true;
    w.step();
    p.input.super = false;
    run(w, 2.5);
    assert.ok(q.hp < hp, `${c.id} Süperi hasar vermeli`);
    for (const f of w.fighters) assert.ok([f.x, f.y, f.hp, f.ammo].every(Number.isFinite), `${c.id} NaN`);
  }
});

test('çalı gizler, yakınlık ve hasar açığa çıkarır', () => {
  const { w, p, q } = duel('mira', 'kadim');
  w.map.tiles[idx(38, 30)] = T.BUSH;
  q.x = 38.5; q.y = 30.5;
  run(w, 1);
  assert.equal(w.canSee(p, q), false);
  dealDamage(w, q, 100, p);
  assert.equal(w.canSee(p, q), true);
  run(w, 1);
  assert.equal(w.canSee(p, q), false);
  p.x = 36.8; p.y = 30.5;
  assert.equal(w.canSee(p, q), true);
});

test('kalkan emer, küp güçlendirir, eleme sıralar ve küp düşürür', () => {
  const { w, p, q } = duel('kadim', 'golge');
  p.input.util = true; w.step(); p.input.util = false;
  const hp = p.hp;
  dealDamage(w, p, 500, q);
  assert.equal(p.hp, hp);
  w.dropCubes(p.x, p.y, 1);
  run(w, 1);
  assert.equal(p.cubes, 1);
  dealDamage(w, q, 99999, p);
  assert.equal(q.alive, false);
  assert.equal(q.rank, 3);
  assert.equal(p.kills, 1);
  assert.ok(w.cubes.length >= 1);
});

test('botlu maçlar biter, tek kazanan ve benzersiz sıralar çıkar, kimse duvara girmez', () => {
  for (let s = 0; s < 6; s++) {
    const w = new World({ seed: 300 + s, players: makeBots(10, 'mixed', makeRng(s)) });
    for (let i = 0; i < 60 * 240 && w.state !== 'over'; i++) {
      w.step(); w.events.length = 0;
      if (i % 20 === 0) for (const f of w.fighters) if (f.alive && !f.leap) {
        assert.ok(!w.map.blocksMove(Math.floor(f.x), Math.floor(f.y)), `${f.charId} duvarda`);
        assert.ok(f.x >= FIGHTER_R - 0.01 && f.x <= N);
      }
    }
    assert.equal(w.state, 'over');
    assert.deepEqual(w.fighters.map((f) => f.rank).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  }
});

test('hareketsiz oyuncular sisle elenir ve maç yine biter', () => {
  const w = new World({ seed: 1, players: Array.from({ length: 10 }, (_, i) => ({ name: `p${i}`, charId: 'kadim' })) });
  for (let i = 0; i < 60 * 240 && w.state !== 'over'; i++) { w.step(); w.events.length = 0; }
  assert.equal(w.state, 'over');
  assert.ok(w.winner);
});

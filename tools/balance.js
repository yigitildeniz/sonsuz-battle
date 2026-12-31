// Denge ölçümü: çekirdek sayısının yarısı kadar işçiyle botlu maçları paralel oynatır.
// Kullanım: npm run balance -- [maçSayısı] [zorluk]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { World } from '../src/core/world.js';
import { makeRng } from '../src/core/math.js';
import { makeBots } from '../src/ai/names.js';
import { CHARACTERS } from '../src/characters/registry.js';

if (isMainThread) {
  const total = Number(process.argv[2]) || 120, diff = process.argv[3] ?? 'normal';
  const n = Math.max(1, Math.min(8, os.cpus().length >> 1));
  const t0 = Date.now();
  const parts = await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { k, n, total, diff } });
    w.on('message', ok); w.on('error', fail);
  })));
  const all = parts.flat();
  const st = Object.fromEntries(CHARACTERS.map((c) => [c.id, { win: 0, rank: 0, kills: 0, dmg: 0 }]));
  for (const m of all) for (const f of m.f) { const s = st[f.c]; s.win += f.r === 1; s.rank += f.r; s.kills += f.k; s.dmg += f.d; }
  console.log('karakter  galibiyet%  ort.sıra  eleme  hasar');
  for (const [id, s] of Object.entries(st).sort((a, b) => a[1].rank - b[1].rank))
    console.log(id.padEnd(10), ((s.win / all.length) * 100).toFixed(1).padStart(6), (s.rank / all.length).toFixed(2).padStart(10), (s.kills / all.length).toFixed(2).padStart(7), Math.round(s.dmg / all.length));
  const avg = (fn) => all.reduce((s, m) => s + fn(m), 0) / all.length;
  console.log(`maç: ${all.length}, süre ort ${avg((m) => m.t).toFixed(0)} sn, sis elemesi ort ${avg((m) => m.smog).toFixed(1)}, bitmeyen ${all.filter((m) => !m.over).length}, küp/maç ${avg((m) => m.cubes).toFixed(1)}`);
  console.log(`${n} işçi, ${((Date.now() - t0) / 1000).toFixed(1)} sn`);
} else {
  const { k, n, total, diff } = workerData, out = [];
  for (let s = k; s < total; s += n) {
    const w = new World({ seed: 1000 + s, players: makeBots(10, diff, makeRng(s + 1)) });
    let smog = 0;
    for (let i = 0; i < 60 * 240 && w.state !== 'over'; i++) {
      w.step();
      for (const e of w.events) if (e.e === 'death' && e.s < 0) smog++;
      w.events.length = 0;
    }
    out.push({ t: w.t, smog, over: w.state === 'over', cubes: w.fighters.reduce((a, f) => a + f.cubes, 0), f: w.fighters.map((f) => ({ c: f.charId, r: f.rank, k: f.kills, d: f.damage })) });
  }
  parentPort.postMessage(out);
}

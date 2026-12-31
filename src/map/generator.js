// "Yalnızlık Haritası" üreticisi. El yapımı 9x9 parçalar tohumla seçilir,
// döndürülür ve 180° simetriyle yerleştirilir: her başlangıç noktası adildir.
import { MAP_SIZE as N, MAX_PLAYERS, CRATE_HP, RUIN_HP } from '../core/constants.js';
import { makeRng, TAU } from '../core/math.js';
import { GameMap, T, idx, inside } from './tiles.js';

const LEGEND = { '.': T.EMPTY, '#': T.ROCK, r: T.RUIN, b: T.BUSH, '~': T.WATER, c: T.CRATE, P: T.PILLAR };

const CHUNKS = [
  // yıkık köşe ev
  ['.........', '.rrr.##..', '.r....#..', '.r.c..#..', '......b..', '.#...bb..', '.##.bbb..', '....bb...', '.........'],
  // çalılık geçit
  ['.bb...bb.', '.bbb..bb.', '..bb.....', '....##...', '..c.##...', '.....rr..', '.bb....b.', '.bbb..bb.', '..b......'],
  // sütunlu avlu
  ['.........', '.P..r..P.', '....r....', '..b...b..', '.rr.c.rr.', '..b...b..', '....r....', '.P..r..P.', '.........'],
  // durgun gölet
  ['..bb.....', '.bb.~~...', '...~~~~..', '..~~~~~..', '..~~~~...', '...~~..b.', '......bbb', '..c..bbb.', '.........'],
  // uzun siperler
  ['.........', '.####.bb.', '......bb.', '...rr....', '.c.......', '....rr...', '.bb......', '.bb.####.', '.........'],
  // dar sokak
  ['.#.....#.', '.#.bbb.#.', '.#.bbb.#.', '....b....', '.r..c..r.', '....b....', '.#.....#.', '.#.rrr.#.', '.........'],
  // yalnız sütun tarlası
  ['.P.....P.', '....b....', '..bbb....', '...bb.P..', '.........', '..P...bb.', '.....bbb.', '.c....b..', '.P.....P.'],
  // zikzak
  ['.........', '.##......', '..##..bb.', '...##bbb.', '.b...bb..', '.bb.##...', '.bbb.##..', '......c..', '.........'],
  // adacık
  ['.~~~..~~.', '.~.....~.', '.~.bbb.~.', '...bcb...', '...bbb...', '.~.....~.', '.~~...~~.', '.........', '.........'],
  // yıkık sur
  ['.........', '.r#rr#r..', '.........', '..bbbb...', '...bb....', '.........', '..r#rr#r.', '.c.......', '.........'],
  // T siperi
  ['..b......', '.bbb..#..', '..b...#..', '......#..', '..#####..', '......#..', '.rr...#c.', '.rr......', '....bb...'],
  // açık alan
  ['.........', '..bb.....', '..bb..P..', '.........', '....c....', '.........', '..P..bb..', '.....bb..', '.........'],
];

// Merkez anıtının üst yarısı (20x10); alt yarı simetriyle oluşur.
const CENTER = [
  '....................',
  '...bb..........bb...',
  '..bbb..P....P..bbb..',
  '..bb.............b..',
  '......rr....rr......',
  '....P..........P....',
  '......b......b......',
  '.##..bb..cc..bb..##.',
  '.#................#.',
  '........P..P........',
];

function transform(chunk, rot, flip) {
  const n = chunk.length;
  const out = [];
  for (let y = 0; y < n; y++) {
    let row = '';
    for (let x = 0; x < n; x++) {
      let sx = flip ? n - 1 - x : x, sy = y;
      for (let r = 0; r < rot; r++) [sx, sy] = [sy, n - 1 - sx];
      row += chunk[sy][sx];
    }
    out.push(row);
  }
  return out;
}

export function spawnPoints() {
  const pts = [];
  for (let i = 0; i < MAX_PLAYERS; i++) {
    const a = ((i + 0.5) / MAX_PLAYERS) * TAU;
    pts.push({ x: N / 2 + Math.cos(a) * 25.2, y: N / 2 + Math.sin(a) * 25.2 });
  }
  return pts;
}

/** Yürünebilir her karo merkeze bağlı olana dek engelleri (simetrik) açar. */
function ensureConnected(map) {
  const walk = (i) => !map.blocksMove(i % N, Math.floor(i / N));
  const flood = (start, passAll, seen, parent) => {
    const q = [start];
    seen[start] = 1;
    for (let h = 0; h < q.length; h++) {
      const x = q[h] % N, y = Math.floor(q[h] / N);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, ni = idx(nx, ny);
        if (!inside(nx, ny) || seen[ni] || (!passAll && !walk(ni))) continue;
        seen[ni] = 1;
        if (parent) parent[ni] = q[h];
        q.push(ni);
      }
    }
  };
  const start = idx(N / 2, N / 2);
  for (let guard = 0; guard < 60; guard++) {
    const seen = new Uint8Array(N * N);
    flood(start, false, seen);
    const lost = seen.findIndex((s, i) => !s && walk(i));
    if (lost < 0) return;
    const parent = new Int32Array(N * N).fill(-1);
    flood(start, true, new Uint8Array(N * N), parent);
    for (let i = lost; i >= 0 && !seen[i]; i = parent[i]) {
      for (const j of [i, N * N - 1 - i]) if (!walk(j)) map.tiles[j] = T.EMPTY;
    }
  }
}

export function generateMap(seed) {
  const rng = makeRng(seed);
  const tiles = new Uint8Array(N * N);
  const put = (x, y, t) => {
    if (!inside(x, y)) return;
    tiles[idx(x, y)] = t;
    tiles[idx(N - 1 - x, N - 1 - y)] = t;
  };

  // 6x6 hücrenin üst yarısı; merkezdeki iki hücre anıta ayrılmış.
  let bag = [];
  for (let cy = 0; cy < 3; cy++) {
    for (let cx = 0; cx < 6; cx++) {
      if (cy === 2 && (cx === 2 || cx === 3)) continue;
      if (!bag.length) bag = rng.shuffle(CHUNKS.map((_, i) => i));
      const c = transform(CHUNKS[bag.pop()], rng.int(4), rng() < 0.5);
      const ox = cx * 10 + rng.int(2), oy = cy * 10 + rng.int(2);
      for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) put(ox + x, oy + y, LEGEND[c[y][x]]);
    }
  }
  for (let y = 0; y < 10; y++) for (let x = 0; x < 20; x++) put(20 + x, 20 + y, LEGEND[CENTER[y][x]]);

  const spawns = spawnPoints();
  for (const s of spawns) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > 3) continue;
      const x = Math.floor(s.x) + dx, y = Math.floor(s.y) + dy;
      if (inside(x, y)) { tiles[idx(x, y)] = T.EMPTY; tiles[idx(N - 1 - x, N - 1 - y)] = T.EMPTY; }
    }
  }

  const map = new GameMap(tiles, spawns, seed);
  ensureConnected(map);
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] === T.CRATE) map.hp[i] = CRATE_HP;
    else if (tiles[i] === T.RUIN) map.hp[i] = RUIN_HP;
  }
  return map;
}

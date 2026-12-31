import { MAP_SIZE as N } from '../core/constants.js';

export const T = { EMPTY: 0, ROCK: 1, RUIN: 2, BUSH: 3, WATER: 4, CRATE: 5, PILLAR: 6 };

const BLOCK_MOVE = [0, 1, 1, 0, 1, 1, 1];
const BLOCK_SHOT = [0, 1, 1, 0, 0, 1, 1];

export const idx = (x, y) => y * N + x;
export const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

/** Karo ızgarası + yıkılabilir öğelerin canı. */
export class GameMap {
  constructor(tiles, spawns, seed) {
    this.seed = seed;
    this.size = N;
    this.tiles = tiles;
    this.spawns = spawns;
    this.hp = new Float32Array(N * N);
    this.version = 0; // yıkımda artar; bot yol önbelleği buna bakar
  }
  tile(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    return inside(ix, iy) ? this.tiles[idx(ix, iy)] : T.ROCK;
  }
  blocksMove(ix, iy) {
    return !inside(ix, iy) || BLOCK_MOVE[this.tiles[idx(ix, iy)]] === 1;
  }
  blocksShot(ix, iy) {
    return !inside(ix, iy) || BLOCK_SHOT[this.tiles[idx(ix, iy)]] === 1;
  }
  /** Mermiyle aşındırılabilen karo mu? */
  breakable(ix, iy) {
    const t = this.tile(ix, iy);
    return t === T.RUIN || t === T.CRATE;
  }
  isBush(x, y) { return this.tile(x, y) === T.BUSH; }
  clearTile(i) {
    this.tiles[i] = T.EMPTY;
    this.version++;
  }
}

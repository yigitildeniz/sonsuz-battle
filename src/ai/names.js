import { CHARACTER_IDS } from '../characters/registry.js';

const NAMES = ['Tekbaşına', 'SisYolcusu', 'KayıpPusula', 'Issız34', 'GeceNöbeti', 'SonÇay', 'TaşKesen', 'Rüzgargülü', 'BoşSokak', 'DalgınKurt',
  'YarımAy', 'SessizTren', 'KırıkSaat', 'UzakIşık', 'Pusu_Ustası', 'KumSaati', 'AltıÜstüBot', 'TenhaKöşe', 'SoğukÇorba', 'YedinciMartı',
  'Yankı', 'BulutBekçisi', 'KaranfilKaan', 'MorDüğme', 'TekKürek', 'Şehirdışı'];

/** Boş kontenjanı dolduran botlar. difficulty 'mixed' ise karışık dağıtılır. */
export function makeBots(count, difficulty, rng, taken = []) {
  const names = rng.shuffle([...NAMES]).filter((n) => !taken.includes(n));
  const chars = rng.shuffle([...CHARACTER_IDS]);
  const mix = ['easy', 'normal', 'normal', 'hard'];
  return Array.from({ length: count }, (_, i) => ({
    pid: null, isBot: true, name: names[i], charId: chars[i % chars.length],
    difficulty: difficulty === 'mixed' ? mix[i % 4] : difficulty,
  }));
}

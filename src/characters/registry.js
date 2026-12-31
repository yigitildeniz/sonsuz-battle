// Kadro: tüm karakterler özgün tasarımdır. Yalnızca veri içerir;
// davranışlar combat/abilities.js ve combat/passives.js içindeki "kind" ile eşleşir.
//
// Birimler: mesafe = karo, hız = karo/sn, reload = bir mühimmatın dolma süresi (sn),
// super.charge = Süper'i doldurmak için verilmesi gereken hasar.

import { NEWCOMERS } from './newcomers.js';

const LIST = [
  {
    id: 'kadim', name: 'Kadim', title: 'Taş Muhafız', role: 'Tank',
    color: '#8fa3b5', accent: '#ffb547',
    lore: 'Haritadaki en yaşlı sütun. Bir gün sıkıldı ve yürümeye başladı.',
    hp: 6600, speed: 4.2, range: 4.5, reload: 1.65,
    attack: { kind: 'wave', name: 'Yer Sarsıntısı', desc: 'Yakındaki herkesi delip geçen geniş bir taş dalgası.', dmg: 1130, speed: 13, r: 0.75 },
    passive: { kind: 'stoneskin', name: 'Taş Deri', desc: 'Canı yarının altındayken %25 daha az hasar alır.' },
    super: { kind: 'leap', name: 'Göktaşı Atlayışı', desc: 'Hedefe sıçrar; indiği yeri ezer, duvarları yıkar.', range: 8, r: 2.6, dmg: 1100, charge: 4600 },
    utility: { kind: 'shield', name: 'Granit Kalkan', cooldown: 11, amount: 1700 },
    ai: { pref: 0.45, super: 'gap' },
  },
  {
    id: 'mira', name: 'Mira', title: 'Ufuk Avcısı', role: 'Keskin Nişancı',
    color: '#5cc7a8', accent: '#f4f1de',
    lore: 'Üç gündür aynı kum tanesine nişan alıyor. Kum tanesi tedirgin.',
    hp: 3450, speed: 4.4, range: 12.5, reload: 1.75,
    attack: { kind: 'bullets', name: 'Uzun Ok', desc: 'Uzun menzilli tek ok.', dmg: 1050, speed: 23, r: 0.2, look: 'arrow' },
    passive: { kind: 'farsight', name: 'Sabırlı Göz', desc: 'Ok uzağa gittikçe %45’e kadar fazla vurur.' },
    super: { kind: 'bullets', name: 'Ufuk Çizgisi', desc: 'Duvarları yıkıp herkesi delen ışık oku.', range: 18, dmg: 2100, speed: 32, r: 0.5, look: 'ray', pierce: true, breakWalls: true, charge: 4400 },
    utility: { kind: 'dash', name: 'Geri Adım', cooldown: 7 },
    ai: { pref: 0.8, super: 'shot' },
  },
  {
    id: 'golge', name: 'Gölge', title: 'Sessiz Adım', role: 'Suikastçı',
    color: '#7a5cff', accent: '#ff6fae',
    lore: 'Kendi gölgesinden bile saklanır. Gölgesi buna alındı.',
    hp: 4150, speed: 5.2, range: 5.6, reload: 1.15,
    attack: { kind: 'bullets', name: 'Üçlü Hançer', desc: 'Üç hançerlik hızlı yelpaze.', dmg: 460, count: 3, spread: 0.3, speed: 17, r: 0.18, look: 'dagger' },
    passive: { kind: 'ambush', name: 'Pusu', desc: 'Çalıdan ya da görünmezken saldırırsa %35 fazla vurur.' },
    super: { kind: 'blink', name: 'Karanlık Geçit', desc: 'Işınlanır, çevresini keser ve 2,5 sn görünmez olur.', range: 7.5, r: 1.8, dmg: 1000, invis: 2.5, charge: 4000 },
    utility: { kind: 'dash', name: 'Süzülüş', cooldown: 5 },
    ai: { pref: 0.4, super: 'gap' },
  },
  {
    id: 'nilufer', name: 'Nilüfer', title: 'Gölet Şifacısı', role: 'Destek',
    color: '#ff8fb8', accent: '#8be28b',
    lore: 'Çiçekleriyle konuşur. Çiçekler genelde onu haklı bulur.',
    hp: 4950, speed: 4.55, range: 8.4, reload: 1.35,
    attack: { kind: 'bullets', name: 'Can Taçyaprağı', desc: 'Verdiği hasarın %30’u kadar iyileştiren tohum.', dmg: 1120, speed: 17, r: 0.34, look: 'petal', lifesteal: 0.3 },
    passive: { kind: 'rooted', name: 'Derin Kök', desc: 'Savaş dışı iyileşmesi iki kat erken başlar.' },
    super: { kind: 'area', area: 'garden', name: 'Gizli Bahçe', desc: 'Kendini iyileştiren, düşmanı yavaşlatıp yaralayan bahçe.', range: 5, r: 3.2, time: 5, dps: 420, heal: 520, slow: 0.35, charge: 4000 },
    utility: { kind: 'shield', name: 'Yaprak Zırh', cooldown: 12, amount: 1100 },
    ai: { pref: 0.65, super: 'self' },
  },
  {
    id: 'volkan', name: 'Volkan', title: 'Kor Demircisi', role: 'Alan Hasarcısı',
    color: '#ff6a3d', accent: '#ffd23f',
    lore: 'Çayını hep fazla sıcak içer. Çayı da ondan şikâyetçi.',
    hp: 4000, speed: 4.3, range: 8.6, reload: 1.6,
    attack: { kind: 'lob', name: 'Kor Topu', desc: 'Duvarların üstünden aşan patlayıcı kor.', dmg: 1150, r: 1.5, time: 0.72, look: 'ember' },
    passive: { kind: 'scorch', name: 'Kızgın Zemin', desc: 'Patlamalar yerde kısa süre yanan kor bırakır.', dps: 380, time: 1.8, r: 1.3 },
    super: { kind: 'meteors', name: 'Kül Yağmuru', desc: 'Seçilen alana yedi göktaşı yağdırır.', range: 9, spread: 3, r: 1.5, dmg: 950, count: 7, charge: 4300 },
    utility: { kind: 'dash', name: 'Buhar İtişi', cooldown: 7 },
    ai: { pref: 0.75, super: 'shot', lob: true },
  },
  {
    id: 'disli', name: 'Dişli', title: 'Paslı Mucit', role: 'Kurucu',
    color: '#e0a13a', accent: '#4fd1e8',
    lore: 'Her şeyi tamir eder. Bozuk olup olmadığına bakmaz.',
    hp: 4500, speed: 4.35, range: 9.2, reload: 1.45,
    attack: { kind: 'bullets', name: 'Seken Somun', desc: 'Duvardan iki kez seken ikili somun.', dmg: 610, burst: 2, burstGap: 0.11, speed: 16, r: 0.22, look: 'nut', bounce: 2 },
    passive: { kind: 'workshop', name: 'Atölye', desc: 'Kulesinin yanında %40 daha hızlı doldurur.' },
    super: { kind: 'summon', minion: 'turret', count: 1, name: 'Bekçi Kule', desc: 'Yaklaşanı vuran bir kule kurar.', range: 4, charge: 3800 },
    utility: { kind: 'shield', name: 'Hurda Plaka', cooldown: 12, amount: 1200 },
    ai: { pref: 0.65, super: 'summon' },
  },
  {
    id: 'ayaz', name: 'Ayaz', title: 'Kış Bekçisi', role: 'Kontrolcü',
    color: '#69c6f5', accent: '#ffffff',
    lore: 'Yazı hiç görmedi. Anlatıldığında da inanmadı.',
    hp: 5200, speed: 4.4, range: 7, reload: 1.45,
    attack: { kind: 'bullets', name: 'Buz Yelpazesi', desc: 'Vurduğunu yavaşlatan beş buz parçası.', dmg: 345, count: 5, spread: 0.55, speed: 15, r: 0.2, look: 'ice', slow: 0.25, slowTime: 1.2 },
    passive: { kind: 'chill', name: 'Soğuk Isırığı', desc: 'Yavaşlamış düşmanlara %15 fazla vurur.' },
    super: { kind: 'nova', name: 'Mutlak Sıfır', desc: 'Çevresindeki herkesi 1,2 sn dondurur.', range: 0, r: 4.2, dmg: 900, stun: 1.2, charge: 4200 },
    utility: { kind: 'shield', name: 'Buz Kabuğu', cooldown: 11, amount: 1300 },
    ai: { pref: 0.55, super: 'near' },
  },
  {
    id: 'simsek', name: 'Şimşek', title: 'Fırtına Çocuğu', role: 'Akıncı',
    color: '#ffd93b', accent: '#4a6bff',
    lore: 'Yağmurda yürümeyi sever. Yağmur biraz gerilir.',
    hp: 4600, speed: 4.8, range: 8.2, reload: 1.3,
    attack: { kind: 'bullets', name: 'Zincir Akım', desc: 'Yakındaki iki düşmana daha sıçrayan elektrik.', dmg: 1200, speed: 21, r: 0.26, look: 'bolt', chain: 2 },
    passive: { kind: 'static', name: 'Statik', desc: 'İsabet edince 1,5 sn %18 hızlanır.' },
    super: { kind: 'area', area: 'storm', name: 'Fırtına Gözü', desc: '4,5 sn boyunca çevresindekilere yıldırım düşürür.', range: 0, r: 3.8, time: 4.5, strike: 520, every: 0.4, follow: true, charge: 4200 },
    utility: { kind: 'dash', name: 'Atılım', cooldown: 6 },
    ai: { pref: 0.65, super: 'near' },
  },
  {
    id: 'barut', name: 'Barut', title: 'Eski Korsan', role: 'Yakın Dövüşçü',
    color: '#c9533f', accent: '#f2d6a2',
    lore: 'Denizi olmayan bir haritada gemisini arıyor.',
    hp: 5650, speed: 4.4, range: 5.7, reload: 1.5,
    attack: { kind: 'bullets', name: 'Saçma Atışı', desc: 'Yakında yıkıcı, uzakta dağınık altı saçma.', dmg: 305, count: 6, spread: 0.5, speed: 17, r: 0.16, look: 'pellet' },
    passive: { kind: 'plunder', name: 'Ganimet', desc: 'Bir rakibi eleyince mühimmatı dolar ve kalkan kazanır.', shield: 1000 },
    super: { kind: 'bullets', name: 'Borda Ateşi', desc: 'Duvarları yıkan, herkesi savuran dev atış.', range: 7.5, dmg: 340, count: 9, spread: 0.8, speed: 19, r: 0.26, look: 'cannon', pierce: true, breakWalls: true, knock: 9, charge: 4300 },
    utility: { kind: 'dash', name: 'Güverte Yuvarlanışı', cooldown: 7 },
    ai: { pref: 0.4, super: 'shot' },
  },
  {
    id: 'kuzgun', name: 'Kuzgun', title: 'Tüylü Kâhin', role: 'Çağırıcı',
    color: '#3f4a6b', accent: '#9dff6e',
    lore: 'Geleceği görür ama söylemez. Sorunca da gülümser.',
    hp: 3900, speed: 4.65, range: 8.4, reload: 1.35,
    attack: { kind: 'bullets', name: 'Zehirli Tüy', desc: '3 saniye zehirleyen iki tüy.', dmg: 430, count: 2, spread: 0.12, speed: 17, r: 0.2, look: 'feather', poison: 210, poisonTime: 3 },
    passive: { kind: 'omen', name: 'Kötü Alamet', desc: 'Zehirli düşman çalıda gizlenemez ve yarım iyileşir.' },
    super: { kind: 'summon', minion: 'raven', count: 3, name: 'Kuzgun Sürüsü', desc: 'Düşman kovalayan üç kuzgun çağırır.', range: 3, charge: 4000 },
    utility: { kind: 'dash', name: 'Kanat Çırpışı', cooldown: 6 },
    ai: { pref: 0.75, super: 'summon' },
  },
  ...NEWCOMERS,
];

export const CHARACTERS = Object.freeze(LIST);
export const CHARACTER_IDS = Object.freeze(LIST.map((c) => c.id));
const BY_ID = new Map(LIST.map((c) => [c.id, c]));
export const getCharacter = (id) => BY_ID.get(id) ?? LIST[0];
export const isCharacter = (id) => BY_ID.has(id);

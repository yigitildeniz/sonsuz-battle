// Simülasyonun her yerinde (tarayıcı, sunucu, test) paylaşılan sabitler.
export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
export const MAP_SIZE = 60;
export const MAX_PLAYERS = 10;
export const FIGHTER_R = 0.42;
export const HIT_R = 0.5; // vuruş dairesi, gövdeden biraz cömert
export const MAX_AMMO = 3;
export const COUNTDOWN = 3.2;

export const BUSH_REVEAL_DIST = 2.4; // bu mesafeden çalıdaki görünür
export const VIEW_DIST = 17; // botların ve ağ anlık görüntüsünün ilgi alanı

export const REGEN_DELAY = 3;
export const REGEN_TICK = 0.5;
export const REGEN_FRACTION = 0.065;

export const CUBE_HP = 400;
export const CUBE_DMG = 0.1;
export const CRATE_HP = 3600;
export const RUIN_HP = 2600;

export const DASH_TIME = 0.2;
export const DASH_SPEED = 16;
export const SHIELD_TIME = 2.4;

import { getNetConfig } from './config.js';
import { LocalNet } from './localNet.js';
import { WebSocketNet } from './wsNet.js';

/** Yapılandırma boşsa ya da sunucuya ulaşılamazsa yerel bot moduna düşer. */
export async function createNetService(profile, wire) {
  const cfg = getNetConfig();
  let note = '';
  if (cfg.wsUrl) {
    const ws = new WebSocketNet(cfg);
    wire(ws);
    try { await ws.connect(profile); return ws; } catch (e) { ws.close(); note = `${e.message} Yerel modda oynuyorsun.`; }
  }
  const local = new LocalNet(note);
  wire(local);
  await local.connect(profile);
  return local;
}

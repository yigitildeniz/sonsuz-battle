// AĞ YAPILANDIRMASI
// wsUrl boşsa oyun otomatik olarak YEREL BOT MODUNDA çalışır.
//
//   wsUrl: 'wss://oyun.ornek.com/ws'  -> belirli bir sunucuya bağlan
//   wsUrl: 'same-origin'              -> sayfayı sunan sunucuya bağlan
//
// Dosyayı değiştirmeden: VITE_WS_URL ortam değişkeni ya da `npm start`
// (oyun sunucusu sayfaya window.SONSUZ_CONFIG ekler).
const DEFAULTS = {
  wsUrl: '',
  connectTimeoutMs: 4000,
};

export function getNetConfig() {
  const cfg = { ...DEFAULTS };
  if (import.meta.env?.VITE_WS_URL) cfg.wsUrl = import.meta.env.VITE_WS_URL;
  Object.assign(cfg, globalThis.SONSUZ_CONFIG);
  if (cfg.wsUrl === 'same-origin') cfg.wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
  return cfg;
}

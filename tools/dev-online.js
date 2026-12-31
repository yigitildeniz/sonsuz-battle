// Tek komutla geliştirme sunucusu + oyun sunucusu (debug açık).
import { createServer } from 'vite';
import { startServer } from '../server/index.js';

const game = await startServer({ port: Number(process.env.PORT) || 8787, debug: true, ...(process.env.SB_DATA && { dataFile: process.env.SB_DATA }) });
process.env.VITE_WS_URL = `ws://localhost:${game.port}/ws`;
const vite = await createServer();
await vite.listen();
vite.printUrls();
console.log(`  Oyun sunucusu: ${process.env.VITE_WS_URL} (SB_DEBUG açık)`);

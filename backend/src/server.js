#!/usr/bin/env node
/**
 * SOS Bridge backend entry point.
 */
import { loadConfig } from './config.js';
import { loadOrCreateAuthority } from './authority.js';
import { AlertStore } from './store.js';
import { EventHub } from './events.js';
import { createIngestService } from './ingest.js';
import { createApp } from './app.js';

const config = loadConfig();
const authority = await loadOrCreateAuthority(config.keyFile);
const store = new AlertStore({ filePath: config.alertFile });
await store.init();
const events = new EventHub();
const ingest = createIngestService({ authority, store, config });
const app = createApp({ config, authority, store, events, ingest });

const server = app.listen(config.port, () => {
  console.log('');
  console.log('  SOS Bridge API');
  console.log(`  http://localhost:${config.port}`);
  console.log(`  authority key id : ${authority.keyId}`);
  console.log(`  authority pubkey : ${authority.publicKeyBase64Url}`);
  console.log(`  ground altitude  : ${config.groundAltitudeM} m`);
  console.log(`  data directory   : ${config.dataDir}`);
  console.log(`  satellite token  : ${config.satelliteToken === 'dev-satellite-token' ? 'dev-satellite-token (default)' : '(from env)'}`);
  if (config.satelliteToken === 'dev-satellite-token') {
    console.log('  ⚠  Demo token in use. Set SATELLITE_TOKEN before exposing this server.');
  }
  console.log('');
});

function shutdown(signal) {
  console.log(`\n[api] ${signal} received, shutting down`);
  events.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

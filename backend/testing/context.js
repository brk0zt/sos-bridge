/**
 * Integration-test harness: isolated temp storage, ephemeral port, real crypto.
 */
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { loadOrCreateAuthority } from '../src/authority.js';
import { AlertStore } from '../src/store.js';
import { EventHub } from '../src/events.js';
import { createIngestService } from '../src/ingest.js';
import { createApp } from '../src/app.js';

export async function createTestContext() {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'sos-bridge-test-'));
  const config = {
    ...loadConfig({
      DATA_DIR: dir,
      SATELLITE_TOKEN: 'test-token',
      GROUND_ALTITUDE_M: '640',
      ALLOW_SIMULATE: 'true',
    }),
  };
  const authority = await loadOrCreateAuthority(config.keyFile);
  const store = new AlertStore({ filePath: config.alertFile });
  await store.init();
  const events = new EventHub();
  const ingest = createIngestService({ authority, store, config });
  const app = createApp({ config, authority, store, events, ingest });

  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();

  return {
    config,
    authority,
    store,
    events,
    ingest,
    app,
    server,
    baseUrl: `http://127.0.0.1:${port}`,
    async close() {
      events.close();
      await new Promise((resolve) => server.close(resolve));
      await fsp.rm(dir, { recursive: true, force: true });
    },
  };
}

export async function postJson(baseUrl, endpoint, body, token = 'test-token') {
  const headers = { 'content-type': 'application/json' };
  if (token) headers['x-satellite-token'] = token;
  const response = await fetch(`${baseUrl}${endpoint}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => null);
  return { response, json };
}

export async function getJson(baseUrl, endpoint) {
  const response = await fetch(`${baseUrl}${endpoint}`);
  return { response, json: await response.json() };
}

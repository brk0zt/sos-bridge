#!/usr/bin/env node
/**
 * Headless demo: fetch the authority public key, run a full BLE → relay →
 * satellite → dashboard scenario, and print the result.
 *
 *   npm run simulate -- --victims 12 --relays 3
 */
import { runScenario } from './scenario.js';

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  return process.argv[index + 1] ?? fallback;
}

const api = arg('api', process.env.API_URL ?? 'http://localhost:4000');
const token = arg('token', process.env.SATELLITE_TOKEN ?? 'dev-satellite-token');
const victimCount = Number(arg('victims', 12));
const relayCount = Number(arg('relays', 3));
const durationMs = Number(arg('duration', 2500));
const connectivityDelayMs = Number(arg('delay', 900));
const groundAltitudeM = Number(arg('ground', 640));

async function main() {
  const keyResponse = await fetch(`${api}/api/authority/public-key`);
  if (!keyResponse.ok) throw new Error(`Public key request failed: ${keyResponse.status}`);
  const { publicKey } = await keyResponse.json();
  const { publicKeyFromBase64Url } = await import('@sos-bridge/protocol');

  const summary = await runScenario({
    authorityPublicKey: publicKeyFromBase64Url(publicKey),
    victimCount,
    relayCount,
    durationMs,
    connectivityDelayMs,
    groundAltitudeM,
    onEvent(event) {
      if (event.type === 'simulation.started') {
        console.log(`simulation: ${victimCount} victims, ${relayCount} relays`);
      }
      if (event.type === 'relay.flush') {
        console.log(`  ${event.data.relayId}: forwarding ${event.data.packets} encrypted packet(s)`);
      }
    },
    async ingest({ relay, packets }) {
      const response = await fetch(`${api}/api/satellite/ingest`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-satellite-token': token,
        },
        body: JSON.stringify({ relay, packets }),
      });
      if (!response.ok) {
        console.error(`ingest failed: HTTP ${response.status} ${await response.text()}`);
        return {};
      }
      const result = await response.json();
      console.log(
        `  ${relay.relayId}: decrypted ${result.decrypted}, duplicates ${result.duplicates}, failed ${result.failed}`,
      );
      return result;
    },
  });

  console.log('\nsummary');
  console.log(JSON.stringify(summary, null, 2));
  console.log(`\nOpen the dashboard at http://localhost:5173`);
}

main().catch((error) => {
  if (error?.cause?.code === 'ECONNREFUSED' || error?.code === 'ECONNREFUSED') {
    console.error(
      `Backend not reachable at ${api}. Start it with: npm run dev:backend`,
    );
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});

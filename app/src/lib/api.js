/**
 * Client API helpers. The relay posts to the simulated satellite gateway with
 * a shared token; in production the bridge would use a device certificate.
 */
const SATELLITE_TOKEN = import.meta.env.VITE_SATELLITE_TOKEN ?? 'dev-satellite-token';

async function parse(response) {
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(body?.error?.message ?? `HTTP ${response.status}`);
    error.code = body?.error?.code;
    error.status = response.status;
    throw error;
  }
  return body;
}

export async function fetchAuthorityKey() {
  return parse(await fetch('/api/authority/public-key'));
}

export async function forwardToSatellite(relay, packets) {
  return parse(
    await fetch('/api/satellite/ingest', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-satellite-token': SATELLITE_TOKEN,
      },
      body: JSON.stringify({ relay, packets }),
    }),
  );
}

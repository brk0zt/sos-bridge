# Demo script

A five-minute walkthrough that proves the whole path: form → encryption → BLE chunking →
relay queue → satellite gateway → authority decryption → dashboard.

## Setup

```bash
npm install
npm run dev
```

Wait for:

```
[api]  SOS Bridge API listening on http://localhost:4000
[dash] VITE ready ... http://localhost:5173
[app]  VITE ready ... http://localhost:5174
```

Open the dashboard and the app side by side. Both are also usable at mobile width.

### Language

Both frontends open in **Turkish** on a Turkish browser and in **English** otherwise, and the
**TR / EN** switch in the header changes everything live: buttons, aria labels, activity feed,
relative times and the page title. The choice is persisted (`sos.locale`,
`sos.dashboard.locale`), so you can rehearse the demo in one language and switch at any point.
Turkish is also the fallback when the browser language is neither Turkish nor English.

---

## Act 1 — A single victim

1. **App → Victim** (default). The node id is derived from a locally stored UUID; the same
   browser keeps the same victim id, so you can recognise repeats.
2. Pick **Critical**, blood **O−**, conditions **Asthma** and **Diabetes**.
3. Optional: press **Use my GPS** (allow permission) or type coordinates. Set a low battery.
4. Press **SOS**.

What to point at:

- The button shows **Sealing…** while WebCrypto runs.
- A bento-grid summary card opens over the page and reveals, one tile at a time:
  **triage** (severity pill, blood type, condition chips), **sensors** (battery, altitude,
  floor) and a wide **location** tile (OpenStreetMap preview, source, accuracy, coordinates).
  Labels are icons with tooltips and screen-reader text instead of long captions. The tiles
  pop in staggered and become instant in low-power or reduced-motion mode. Close the card
  with **Close**, **×**, **Esc**, or a click outside.
- Behind it, the receipt reports `24 B payload`, `91 B envelope`, `6 × 21 B` frames, a
  transport id and the ciphertext preview a relay would see.
- With no GPS fix, the location tile says **No location sent** instead of drawing a map.
- Auto-repeats do not reopen the card; only a manual SOS replays the reveal.
- The dashboard receives the alert: victim code, Critical at the top, blood, conditions,
  battery, floor estimate and a relay sighting.

## Act 2 — The relay cannot read it

1. Open a **second window** at `localhost:5174` and switch it to **Relay**.
2. In the victim window, press SOS again.
3. In the relay window, watch a capture row appear: `Reassembling` → `Queued`, with the
   chunk progress `6/6 chunks · ciphertext only`.
4. Note the relay's **Decrypted by us: 0**. It holds an envelope, not medical data.

Cross-tab delivery uses a `BroadcastChannel` mock with a short localStorage replay window, so
a relay tab opened *after* the SOS still catches the last broadcasts.

## Act 3 — Satellite outage

1. In the relay window, toggle **Satellite link** off. The queue keeps growing.
2. Press SOS once or twice more in the victim window. Each becomes a queued packet with a
   retry count if a send is attempted.
3. Reload the relay window. The queue is still there (localStorage), proving store-and-forward
   survives a restart.
4. Toggle **Satellite link** on. The queue flushes automatically; the forwarding log shows
   packets, new alerts, duplicates and failures.
5. The dashboard now shows one alert per distinct victim/timestamp, with **multiple relay
   sightings** when two relays heard the same broadcast.

## Act 4 — Earthquake drill

On the dashboard:

1. Choose a preset (**Small block / Apartment block / City block**) or drag the sliders.
2. Set an **offline window** to simulate the satellite coming back after a delay.
3. Press **Simulate earthquake**.

The backend runs the real pipeline: mock victims seal payloads with genuine X25519 +
AES-256-GCM, chunk them into BLE frames, relays reassemble, queue offline, then forward to
`/api/satellite/ingest`. The dashboard fills up live over SSE.

Things to try:

- Filter by **Critical**, blood type, or a chronic condition.
- Search a victim code or relay id.
- Click a map marker: `Critical` markers pulse, the detail panel shows floor, altitude,
  battery and per-relay RSSI/distance.
- Press **Reset demo** to clear alerts; the authority key is kept.

## Act 5 — Failure is visible

```bash
node -e "
const { generateAuthorityKeyPair, sealSOSPayload } = await import('@sos-bridge/protocol');
const wrong = generateAuthorityKeyPair();
const env = await sealSOSPayload({
  victimId: 'a1b2c3d4e5f6', triage: 'critical', bloodType: 'O-',
  chronicConditions: [], batteryPct: 10, lat: null, lng: null, altitudeM: null,
}, wrong.publicKey);
const { toBase64Url } = await import('@sos-bridge/protocol');
const body = {
  relay: { relayId: 'relay-evil', rssi: -70, hopCount: 1, connectivity: 'satellite' },
  packets: [{ packetId: 'dead', envelope: toBase64Url(env) }],
};
const res = await fetch('http://localhost:4000/api/satellite/ingest', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-satellite-token': 'dev-satellite-token' },
  body: JSON.stringify(body),
});
console.log(res.status, await res.text());
"
```

Expected: HTTP 200 with `failed: 1` and the dashboard shows a red **packet rejected** banner
(`DECRYPT_FAILED`). The packet was sealed for the wrong authority key, so AES-GCM
authentication fails — no partial plaintext is ever produced.

## Act 6 — Low power

Toggle **Low power** in the app header. Animations stop, the wake lock is released, and repeat
broadcasts are disabled. The SOS button still works: one sealed broadcast is the minimum
energy path.

## Act 7 — Offline reload

This one needs a production build, because the service worker is intentionally disabled in
the dev server:

```bash
npm run build --workspace @sos-bridge/app
npm run preview --workspace @sos-bridge/app   # http://localhost:5174
```

1. Load the preview once while the backend is running. The app caches the authority public
   key in localStorage and the app shell in the service worker.
2. In DevTools → Network, switch to **Offline** and reload.
3. The UI comes back from the service worker, shows the cached key banner
   (`Backend unreachable — sealing with the cached authority key …`), and the SOS button
   still seals and broadcasts.
4. The only failed request is `/api/authority/public-key`; the cached public key is enough to
   encrypt. A relay queues the packet until the satellite link returns.

This is the failure mode the system is designed for: no cellular network, no backend, and
still a sealed SOS on the radio.

---

## Reset

```bash
npm run reset
```

Clears `backend/data/alerts.jsonl` while keeping the authority keypair. Browser-side state
(victim UUID, relay queue) lives in localStorage under the `sos.*` keys; clear site data to
start completely fresh.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| SOS button disabled | Backend not reachable; the app needs `/api/authority/public-key` |
| No relay captures | Different browser profiles do not share BroadcastChannel; use tabs/windows of the same profile |
| Dashboard empty but app sent | Open the dashboard before sending, or press Reset demo then retry; check the API console |
| `401` on ingest | `x-satellite-token` must match `SATELLITE_TOKEN` (default `dev-satellite-token`) |
| Simulate returns 403 | `ALLOW_SIMULATE=false`; set it to `true` for demos |

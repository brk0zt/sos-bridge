# SOS Bridge · Offline Disaster Triage over BLE & a Satellite Bridge

**A working MVP for the first hour after an earthquake, when the cellular network is gone.**

A trapped victim answers three taps of medical questions. The phone packs the answers into a
**24-byte** record, seals it with hybrid public-key encryption into a **91-byte** envelope,
splits that envelope into **six 21-byte BLE advertisement frames** and broadcasts them. Any
nearby phone running **Relay** mode reassembles the ciphertext, stores it while offline and
forwards it through a simulated **satellite gateway**. The **authority dashboard** decrypts
with the private key, deduplicates sightings and sorts survivors by triage priority.

Relays never see medical data. Only the authority can open a packet.

![Authority dashboard](docs/screenshots/dashboard-live.png)

<table>
  <tr>
    <td><img src="docs/screenshots/app-victim.png" alt="Victim app: triage form, SOS button and sensors" /></td>
    <td><img src="docs/screenshots/app-relay.png" alt="Relay app: reassembled packets and offline queue" /></td>
  </tr>
</table>

> **Status:** hackathon / reference implementation. The radio and the satellite link are
> simulated in the browser, the crypto is real. Do not deploy this as a sole emergency
> channel — see [Honest limitations](#honest-limitations).

## Table of contents

- [Why this exists](#why-this-exists)
- [What you can do with it](#what-you-can-do-with-it)
- [Architecture](#architecture)
- [Quick start](#quick-start)
- [The 60-second demo](#the-60-second-demo)
- [How the protocol works](#how-the-protocol-works)
- [Security model](#security-model)
- [The three surfaces](#the-three-surfaces)
- [API reference](#api-reference)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Offline behaviour and the PWA](#offline-behaviour-and-the-pwa)
- [Map data and privacy](#map-data-and-privacy)
- [Honest limitations](#honest-limitations)
- [Roadmap](#roadmap)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License and attribution](#license-and-attribution)

## Why this exists

Earthquake response has a brutal first-hour problem:

- Cellular towers are overloaded or dead, so SMS, calls and mobile data fail exactly when
  they are needed.
- Mesh apps still assume the phone survives, has battery, and that someone is close enough.
- Voice triage does not scale: one coordinator cannot process hundreds of survivors.
- Medical details (blood type, chronic conditions, mobility) are lost in the noise.

SOS Bridge explores the opposite trade-off: **a tiny, self-contained medical record sealed on
the phone, carried by strangers' phones, and opened only by the authority.** Every design
choice follows from the radio budget (31-byte legacy BLE advertisements) and from the fact
that a relay must be able to help without learning anything.

## What you can do with it

| Capability | Where | Notes |
| --- | --- | --- |
| Fill triage, blood type and 8 chronic conditions | Victim app | 3 taps, icon-first UI |
| Seal + broadcast an SOS | Victim app | X25519 + HKDF-SHA256 + AES-256-GCM |
| See exactly what was sent | Victim summary card | Bento grid: triage, location, sensors |
| Locate the victim on a map | Victim summary card | OpenStreetMap raster tiles, no API key |
| Work without a network | Victim app | Authority key cached, PWA shell cached |
| Relay blindly | Relay app | Reassembles frames, queues ciphertext |
| Queue while offline | Relay app | localStorage queue, 200 packets |
| Forward over "satellite" | Relay app | Auto-flush when link is online |
| Watch alerts live | Dashboard | SSE stream + polling fallback |
| Sort by urgency | Dashboard | Critical → injured → conscious |
| Filter and search | Dashboard | Triage, blood, condition, victim/relay id |
| Drill an earthquake | Dashboard | 3–30 victims, 1–6 relays, real crypto |
| Work in Turkish or English | Both apps | Instant switch, persisted, parity-tested |

## Architecture

```
 ┌──────────────┐   mock BLE (BroadcastChannel)   ┌──────────────┐
 │ Victim phone │ ──────────────────────────────▶ │ Relay phone  │
 │              │   6 × 21 B advertisement frames │              │
 │ encode 24 B  │                                 │ reassemble   │
 │ seal   91 B  │                                 │ queue (offline)
 │ chunk  6×21  │                                 │              │
 └──────────────┘                                 └──────┬───────┘
                                                        │ HTTPS
                                     POST /api/satellite/ingest
                                     x-satellite-token
                                                        ▼
 ┌─────────────────────────────────────────────────────────────────┐
 │ Authority backend (Express)                                     │
 │  validate → reassemble → X25519 + AES-GCM decrypt → dedupe      │
 │  → JSONL persistence → SSE broadcast                            │
 └───────────────────────────────┬─────────────────────────────────┘
                                 │ event stream
                                 ▼
 ┌─────────────────────────────────────────────────────────────────┐
 │ Authority dashboard (React)                                     │
 │  live list · triage sort · filters · incident map · detail panel│
 └─────────────────────────────────────────────────────────────────┘
```

### Components

| Package | Responsibility | Runtime |
| --- | --- | --- |
| `protocol/` | Wire format, identity, ECIES, BLE chunking/reassembly, geo math | Node + browser |
| `i18n/` | TR/EN dictionaries, locale detection, `Intl` formatters | Node + browser |
| `backend/` | Express API, authority keypair, ingest pipeline, store, SSE | Node 22+ |
| `app/` | Victim + Relay PWA, mock BLE bus, service worker | Browser |
| `dashboard/` | Authority console | Browser |
| `simulator/` | Mock victims/relays and scenario driver (API + CLI) | Node |
| `scripts/` | `dev.mjs` orchestrator, Pixel preview launcher | Node |

### One SOS, end to end

1. The app fetches `GET /api/authority/public-key` and caches it in `localStorage`. If the
   network is already gone, the last cached key is used (a build-time
   `VITE_AUTHORITY_PUBLIC_KEY` can seed it).
2. The victim fills the form. `encodeSOSPayload` produces the 24-byte record.
3. `sealSOSPayload` derives a key with X25519 + HKDF-SHA256 and encrypts with AES-256-GCM,
   producing the 91-byte envelope.
4. `chunkEnvelope` splits it into 6 advertisement frames and `mockBle.publish` sends them on
   a `BroadcastChannel` (with a 5-minute localStorage replay history).
5. The relay reassembles frames per `packetId` (120 s TTL), stores the **ciphertext** in its
   persistent queue, and shows RSSI + an estimated distance.
6. When the satellite link is online, the relay POSTs up to 50 packets per batch with a
   shared token. Failures back off for 8 seconds.
7. The backend validates the batch, decrypts each envelope, merges duplicates into a single
   alert (`victimId:createdAtEpoch`), appends it to `alerts.jsonl` and emits
   `alert.created` / `alert.updated` over SSE.
8. The dashboard re-sorts (critical first), updates the map and detail panel, and logs the
   event in the activity feed. Alerts whose packet failed decryption appear in a failure
   banner with a machine code instead of disappearing.

## Quick start

### Requirements

- **Node.js 22+** (uses WebCrypto, `node:test`, `fetch`)
- **npm 10+**
- A Chromium-based browser (Chrome/Edge) for the Pixel preview
- Optional: Playwright's Chromium binary (`npx playwright install chromium`), only needed for
  `npm run preview:mobile` and the E2E checks

### Install and run everything

```bash
npm install
npm run dev
```

`npm run dev` starts all three services with prefixed logs:

| Service | URL | What it is |
| --- | --- | --- |
| API + gateway | http://localhost:4000 | Express backend, authority keys, SSE |
| Dashboard | http://localhost:5173 | Authority console |
| App | http://localhost:5174 | Victim / Relay PWA |

Useful deep links:

- Victim: <http://localhost:5174/?mode=victim>
- Relay: <http://localhost:5174/?mode=relay>
- Health check: <http://localhost:4000/health>

The first backend boot generates an authority X25519 keypair at
`backend/data/authority-keys.json` (mode `0600`; on Windows the ACL applies instead) and logs
its 4-byte key id. The file is git-ignored. Deleting it rotates the key.

### Phone preview on the desktop

There is no native Android build: the client is a PWA, so a Pixel-sized Chromium window is
the closest desktop equivalent. With the dev servers running:

```bash
npm run preview:mobile
```

That opens one Chromium window emulating a **Pixel 7** (412×915, touch, Android user agent,
Turkish locale) with three tabs: **Victim**, **Relay** and the **dashboard**. Victim and relay
share a browser profile, which is what the `BroadcastChannel` mock needs. Each tab keeps its
role through the `?mode=` deep link instead of fighting over `sos.mode`. Close the window or
press Ctrl+C to stop it.

### Production build / offline check

```bash
npm run build --workspace @sos-bridge/app
npm run preview --workspace @sos-bridge/app   # http://localhost:5174
```

The service worker is registered **only in production builds**, so HMR is never affected.
Load the app once with the backend up, then switch the browser to offline and reload: the
shell comes from the service worker, the authority key from `localStorage`, and the SOS button
still seals and broadcasts. The only failed request is the key refresh itself.

![Offline SOS with a cached authority key](docs/screenshots/app-offline-sos.png)

## The 60-second demo

Open the dashboard in one window and the app in another (or use `npm run preview:mobile`).

1. **Victim.** Pick a triage level, blood type and a condition or two. Press **Use my GPS**
   (allow permission) or type coordinates. Set a low battery.
2. Press **SOS**. The button shows **Sealing…** while WebCrypto runs. A bento-grid summary
   card opens over the page and reveals — one tile at a time — **triage**, **sensors**
   (battery, altitude, floor) and a wide **location** tile (OpenStreetMap preview, source,
   accuracy, coordinates). Icons replace long labels; values stay as text. Close it with
   **Close**, **×**, `Esc` or a click outside.
3. Behind the card, the receipt reports `24 B payload`, `91 B envelope`, `6 × 21 B` frames, a
   transport id and the ciphertext preview a relay would see.
4. **Relay.** Open a second tab at `?mode=relay` and watch the six chunks reassemble. Toggle
   **Satellite link** offline, press SOS again, then bring the link back online — the queue
   flushes automatically.
5. **Dashboard.** The alert appears with victim code, triage badge, blood, conditions,
   battery, floor estimate and a relay sighting. Press **Simulate earthquake** to inject
   3–30 victims through the full BLE → relay → gateway path with real crypto.

With no GPS fix, the location tile says **No location sent** instead of drawing a map.
Auto-repeats (every 30 s, up to 10 times) re-broadcast the same sealed payload but do not
reopen the summary card; only a manual SOS replays the reveal.

## How the protocol works

Everything on the wire is little-endian. The full contract, byte tables and golden vector
live in [`docs/PROTOCOL.md`](docs/PROTOCOL.md); this is the summary.

| Layer | Size | Content |
| --- | --- | --- |
| Plaintext SOS | **24 B** | version, 6-byte victim id, triage/blood/flags, condition mask, battery, lat/lng, altitude, unix time |
| Encrypted envelope | **91 B** | 39-byte header (ephemeral X25519 pubkey, tag, nonce offset) + 12-byte nonce + 24-byte ciphertext + 16-byte GCM tag |
| BLE frames | **6 × 21 B** | version, 16-bit packet id, chunk index/count, valid length, 16-byte fragment |

### 24-byte payload

| Offset | Size | Field | Encoding |
| --- | --- | --- | --- |
| 0 | 1 | version | `1` |
| 1 | 6 | victimId | `SHA-256(deviceUuid)[0..5]` |
| 7 | 1 | packed status | bits 0–1 triage, bits 2–5 blood type, bits 6–7 GPS/altitude flags |
| 8 | 1 | chronicMask | 8 condition bits |
| 9 | 1 | battery | 0–100, `0xFF` = unavailable |
| 10 | 4 | lat | int32 LE, degrees × 1e7 |
| 14 | 4 | lng | int32 LE, degrees × 1e7 |
| 18 | 2 | altitude | int16 LE, metres |
| 20 | 4 | createdAt | uint32 LE, unix seconds |

Validation on decode: version 1, triage ≤ 2, blood ≤ 8, battery `0xFF` or ≤ 100, GPS needs
both coordinates, coordinates inside ±90/±180, altitude inside −500..9000 m.

### 91-byte envelope

```
 0      u8    version = 1
 1      u8    message type = 1 (SOS)
 2      u8    flags (reserved, 0)
 3..6   4 B   victimTag (clear, dedupe only)
 7..38  32 B  ephemeral X25519 public key
39..50  12 B  AES-GCM nonce
51..74  24 B  ciphertext
75..90  16 B  AES-GCM tag
```

`AAD = envelope[0..38]`, so the version, type, tag and ephemeral key are authenticated.

### Key schedule

```
ephPriv, ephPub  fresh X25519 keypair per packet
shared           X25519(ephPriv, authorityPub)
salt             SHA-256(ephPub || authorityPub)
info             "sos-bridge/v1/aes-256-gcm"
key              HKDF-SHA256(shared, salt, info, 32)
nonce            12 random bytes
ct || tag        AES-256-GCM(key, nonce, plaintext, AAD = header)
```

The receiver computes `shared = X25519(authorityPriv, ephPub)` and repeats the KDF with the
authority public key derived from its own scalar.

### BLE framing

```
 0      u8    adv format version = 1
 1..2   u16   transport packet id = low 16 bits of FNV-1a 32 over the envelope
 3      u8    high nibble = chunk index, low nibble = chunkCount − 1
 4      u8    valid data length (1..16)
 5..20  16 B  envelope fragment
```

- 91 bytes → 6 chunks (`ceil(91 / 16)`).
- The explicit valid-length byte matters: zero-padding the last chunk corrupts reassembly.
- Frames may arrive out of order and interleaved across packets; the reassembler keys by
  `packetId` and enforces a consistent chunk count.
- Incomplete packets expire after 120 s and are reported as `INCOMPLETE_PACKET`, never as a
  crash.
- With a 4-byte manufacturer AD header the frame occupies 25 of the 31 legacy advertisement
  bytes, leaving room for flags/name shortening. Extended advertising can raise the payload
  per frame without changing the layout.

### Deduplication

`sosKey = victimIdHex + ":" + createdAtEpoch`. Re-broadcasts and re-encryptions by the same
victim collapse into **one** alert with multiple **sightings** (relay id, RSSI, estimated
distance, hop count, timestamps). One trapped person is one rescue ticket.

## Security model

| Property | How |
| --- | --- |
| Confidentiality from relays | Relay holds only ciphertext; the key needs `authorityPriv` |
| Per-packet forward secrecy | Fresh ephemeral X25519 key for every SOS |
| Header integrity | GCM AAD covers the clear routing header |
| Nonce safety | Random 96-bit nonce per message (safe at demo volume) |
| Key at rest | `backend/data/authority-keys.json`, `0600`, git-ignored |
| Offline victim | Public key cached in `localStorage`; API responses never cached |
| Relay dedupe without decryption | 4-byte clear victim tag is not medical data |
| Timing-safe gateway auth | `crypto.timingSafeEqual` on the shared token |

**Threat model.** The relay is honest-but-curious: it sees ciphertext, a 4-byte tag, RSSI and
timing, but no medical data. The network is untrusted: the demo gateway uses a shared token;
production should use mutual TLS or per-relay device certificates and sign sightings so the
authority can attribute them. The authority is trusted: its key compromise retroactively
decrypts captured traffic, so rotate per incident and keep keys in an HSM/KMS.

**Not defended yet:** replay/liveness, Sybil relays, radio jamming, traffic analysis from
sighting patterns, malicious victims, and denial of service on ingest. These are explicit MVP
boundaries, not oversights.

## The three surfaces

### Victim app (`app/`, default mode)

| Area | Details |
| --- | --- |
| Medical form | Triage (conscious / injured / critical), 9 blood types, 8 chronic conditions |
| Sensors | Battery API with manual override, barometric pressure → altitude, floor estimate against the authority's ground reference, GPS with manual coordinate fallback |
| SOS | Seals + broadcasts, shows the 24/91/6×21 receipt, ciphertext preview, transport id |
| Summary card | Portal dialog, bento grid, staggered reveal, focus trap, scroll lock, dark OSM map with attribution |
| Repeat | Re-sends the **same** sealed payload every 30 s, max 10, pauses in low-power mode |
| Low-power mode | Disables wake lock and repeats, zeroes animations |
| Offline | Cached authority key + service-worker shell; the app still seals and broadcasts |

### Relay app (same bundle, `?mode=relay`)

| Area | Details |
| --- | --- |
| Capture | Live packet list with chunk progress, packet id, 4-byte tag, RSSI and estimated distance |
| Queue | Persistent localStorage queue (max 200), envelope sizes, attempts |
| Satellite link | Online/offline toggle; auto-flush when online, 8 s retry backoff, manual flush |
| Proof | "Decrypted by us: 0" is a permanent counter in the UI |
| Stats | Captures, queue depth, forwarded count, last flush, nearest contact |

### Authority dashboard (`dashboard/`)

- Header with SSE status, current key id, clock and reset.
- Stat bar: critical / injured / conscious counts, GPS coverage, average battery.
- Simulator panel: 3 presets plus sliders for victims (3–30), relays (1–6) and offline window
  (0–3 s); shows the summary of the last drill.
- Filter bar: triage, blood type, condition, free-text search (victim id, tag or relay id).
- Alert list sorted by `triageRank` desc then `createdAt` asc.
- Incident map: schematic SVG plot of geolocated alerts, triage-colored markers, keyboard
  selectable, empty state when nobody has coordinates.
- Detail panel: triage, blood, floor + altitude, battery bar, proximity band, coordinates,
  conditions, relay sightings, created/received times, dedupe key, copy-JSON button.
- Activity feed and failure banner for rejected packets.
- TR/EN switch; the feed keeps keys and re-translates instead of freezing old text.

## API reference

Base URL: `http://localhost:4000`. All bodies are JSON.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | — | Liveness + uptime |
| `GET` | `/api` | — | Service index and endpoint list |
| `GET` | `/api/authority/public-key` | — | X25519 public key, key id, sizes, ground altitude |
| `POST` | `/api/satellite/ingest` | `x-satellite-token` | Relay batch of envelopes or BLE frames |
| `GET` | `/api/alerts` | — | Decrypted alerts; filters: `triage`, `bloodType`, `condition`, `search`, `limit` |
| `GET` | `/api/stats` | — | Triage counts, packet counters, relays, recent failures |
| `GET` | `/api/events` | — | Server-sent events stream |
| `POST` | `/api/simulate` | demo only | Earthquake drill (`victimCount`, `relayCount`, `durationMs`, `connectivityDelayMs`) |
| `POST` | `/api/admin/reset` | demo only | Clear alerts and counters, keep the authority key |

### `GET /api/authority/public-key`

```json
{
  "algorithm": "X25519 + HKDF-SHA256 + AES-256-GCM",
  "curve": "X25519",
  "cipher": "AES-256-GCM",
  "publicKey": "<32 bytes, base64url>",
  "keyId": "<short hex id>",
  "createdAt": "2026-12-06T18:40:00.000Z",
  "protocolVersion": 1,
  "sizes": { "payload": 24, "envelope": 91, "advFrame": 21, "advData": 16 },
  "groundAltitudeM": 640
}
```

### `POST /api/satellite/ingest`

Accepts whole envelopes **or** raw advertisement frames:

```json
{
  "relay": {
    "relayId": "relay-01",
    "rssi": -68,
    "hopCount": 1,
    "connectivity": "satellite",
    "receivedAt": "2026-12-06T18:41:02.000Z"
  },
  "packets": [
    { "packetId": "a1b2", "envelope": "<base64url>", "rssi": -68, "receivedAt": "…" },
    { "packetId": "c3d4", "advFrames": ["<base64url frame>", "…"] }
  ]
}
```

Response (`202`):

```json
{
  "accepted": 2,
  "decrypted": 1,
  "duplicates": 1,
  "failed": 0,
  "alerts": [{ "id": "a1b2c3d4e5f6-1767225600", "triage": "critical", "victimId": "a1b2c3d4e5f6" }],
  "groundAltitudeM": 640
}
```

A malformed or unauthentic packet never aborts the batch: it increments `failed`, records a
failure and continues.

### `GET /api/alerts`

Query: `triage=critical|injured|conscious`, `bloodType=O+`, `condition=diabetes`,
`search=<victim|tag|relay>`, `limit` (default 500, capped at 1000).

```json
{
  "alerts": [
    {
      "sosKey": "a1b2c3d4e5f6:1767225600",
      "victimId": "a1b2c3d4e5f6",
      "triage": "critical",
      "triageRank": 2,
      "bloodType": "O+",
      "chronicConditions": ["diabetes"],
      "batteryPct": 12,
      "lat": 37.5753,
      "lng": 37.3229,
      "altitudeM": 641,
      "floorEstimate": 0,
      "relay": { "relayId": "relay-02", "rssi": -71, "distanceM": 38.4, "proximity": { "key": "near" } },
      "sightings": [{ "relayId": "relay-02", "rssi": -71, "distanceM": 38.4, "hopCount": 1 }],
      "envelopeBytes": 91,
      "payloadBytes": 24
    }
  ],
  "total": 1,
  "groundAltitudeM": 640,
  "serverTime": "2026-12-06T18:42:10.000Z"
}
```

### `GET /api/events`

`text/event-stream`. Events: `hello`, `alert.created`, `alert.updated`, `relay.seen`,
`ingest.failure`, `store.reset`, `simulation.started`, `simulation.completed`,
`simulation.failed`. A comment heartbeat is sent every 20 s.

### `POST /api/simulate`

```json
{ "victimCount": 18, "relayCount": 3, "durationMs": 2500, "connectivityDelayMs": 1200 }
```

Limits: victims 1–40 (API), relays 1–6, durations 0–15000 ms. Returns the scenario summary
(`victims`, `packetsGenerated`, `packetsForwarded`, `batches`, `alertsCreated`, `duplicates`,
`failed`, `perRelay`). Set `ALLOW_SIMULATE=false` to disable simulation and reset.

### Error shape and codes

```json
{ "error": { "code": "INCOMPLETE_PACKET", "message": "Not all BLE chunks arrived" } }
```

| Code | HTTP | Meaning |
| --- | --- | --- |
| `UNAUTHORIZED` | 401 | Missing/invalid `x-satellite-token` |
| `INVALID_JSON` | 400 | Body was not valid JSON |
| `INVALID_BODY` / `INVALID_RELAY` / `INVALID_RELAY_ID` | 400 | Missing or malformed metadata |
| `INVALID_RSSI` / `INVALID_HOP_COUNT` / `INVALID_TIMESTAMP` | 400 | Out-of-range relay/packet fields |
| `INVALID_PACKETS` / `INVALID_PACKET` / `MISSING_PACKET` | 400 | Packet array or entry invalid |
| `INVALID_ENVELOPE_LENGTH` | 400 | Envelope not 67–1024 bytes |
| `INVALID_FRAMES` | 400 | `advFrames` must be 1–16 base64url strings |
| `BATCH_TOO_LARGE` | 413 | More than `MAX_BATCH_PACKETS` (200) |
| `INCOMPLETE_PACKET` | 422 | Frames did not cover a full envelope |
| `DECRYPT_FAILED` | — | Recorded per packet: wrong key, tampering or corrupt ciphertext |
| `NOT_FOUND` | 404 | Unknown endpoint |
| `SIMULATION_DISABLED` / `RESET_DISABLED` | 403 | `ALLOW_SIMULATE=false` |
| `SIMULATION_RUNNING` | 409 | Another drill is in progress |
| `INVALID_SIMULATION` | 400 | Out-of-range simulation parameter |

## Configuration

Copy `backend/.env.example` to `backend/.env` if you want to override defaults.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | API port |
| `SATELLITE_TOKEN` | `dev-satellite-token` | Shared secret for ingest (`x-satellite-token` or Bearer) |
| `GROUND_ALTITUDE_M` | `640` | Ground reference for floor estimation |
| `DEMO_LAT` / `DEMO_LNG` | `37.5753` / `37.3229` | Drill epicentre |
| `ALLOW_SIMULATE` | `true` | Enables `/api/simulate` and `/api/admin/reset` |
| `CORS_ORIGIN` | `*` | `*` or a comma-separated origin list |
| `DATA_DIR` | `backend/data` | Storage directory |
| `AUTHORITY_KEY_FILE` | `$DATA_DIR/authority-keys.json` | Authority keypair file |
| `ALERT_FILE` | `$DATA_DIR/alerts.jsonl` | Append-only alert log |
| `MAX_BATCH_PACKETS` | `200` | Ingest batch cap |
| `NODE_ENV` | — | `production` hides 5xx details |

Frontend variables (build-time):

| Variable | Where | Purpose |
| --- | --- | --- |
| `VITE_AUTHORITY_PUBLIC_KEY` | `app` | Optional fallback key when the API was never reachable |
| `VITE_SATELLITE_TOKEN` | `app` | Must match the backend token |

In development both frontends use Vite proxies for `/api` and `/health`, so no URL
configuration is needed and the browser never learns the backend port.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts API + dashboard + app together |
| `npm run dev:backend` | API only (`:4000`) with watch mode |
| `npm run dev:dashboard` | Dashboard only (`:5173`) |
| `npm run dev:app` | Victim/relay app only (`:5174`) |
| `npm run preview:mobile` | Opens a Pixel 7 Chromium window with 3 tabs |
| `npm run build --workspace @sos-bridge/app` | Production PWA build |
| `npm run preview --workspace @sos-bridge/app` | Serve the production build |
| `npm test` | All five suites (66 tests) |
| `npm run test:protocol` | 33 protocol tests |
| `npm run test:i18n` | 6 localization tests |
| `npm run test:backend` | 14 HTTP integration tests |
| `npm run test:simulator` | 4 scenario tests |
| `npm run simulate -- --victims 20 --relays 3` | Headless drill through the live API |
| `npm run reset` | Clear alerts on disk, keep the authority key (stop the API first, or use the dashboard reset) |
| `npm run reset -- --keys` | Also delete the authority keypair; the next boot creates a new identity |

The CLI accepts `--api`, `--token`, `--victims`, `--relays`, `--duration` and `--delay`. It
prints the same summary the dashboard shows.

## Project structure

```
.
├── protocol/                    # dependency-free wire format + crypto
│   ├── src/
│   │   ├── constants.js         # enums, sizes, condition bits
│   │   ├── bytes.js             # LE readers/writers, base64url
│   │   ├── ids.js               # victim id/tag derivation, FNV packet id
│   │   ├── payload.js           # 24-byte encode/decode + validation
│   │   ├── envelope.js          # 91-byte envelope framing
│   │   ├── crypto.js            # X25519, HKDF, AES-GCM seal/open
│   │   ├── ble.js               # chunker + reassembler with TTL
│   │   └── geo.js               # haversine, RSSI→m, pressure→altitude, floor
│   └── test/                    # golden vector, crypto, framing, geo
├── i18n/
│   ├── src/{tr,en}.js           # nested dictionaries, identical key sets
│   └── src/index.js             # detect/translate/format ('Intl')
├── backend/
│   ├── src/
│   │   ├── server.js            # entry point, boot log, graceful shutdown
│   │   ├── app.js               # Express factory, CORS, SSE wiring, errors
│   │   ├── config.js            # env → frozen config
│   │   ├── authority.js         # keypair load/create (0600)
│   │   ├── ingest.js            # batch validation, decrypt, dedupe
│   │   ├── store.js             # in-memory + JSONL persistence, filters, stats
│   │   ├── events.js            # SSE hub with heartbeat
│   │   ├── routes/              # alerts, satellite, simulate
│   │   └── middleware/auth.js   # timing-safe token check
│   └── test/                    # integration tests on an ephemeral server
├── app/
│   ├── src/
│   │   ├── modes/               # VictimMode, RelayMode
│   │   ├── components/          # form, receipt, bento summary, mini map, icons…
│   │   ├── hooks/               # authority key, GPS, battery, wake lock, relay station
│   │   ├── ble/mockBus.js       # BroadcastChannel radio + replay history
│   │   ├── lib/                 # API, storage, tile math, formatting
│   │   └── styles.css           # hand-written dark UI, responsive, reduced motion
│   ├── public/                  # manifest, service worker, icon
│   └── test/                    # tile math
├── dashboard/
│   ├── src/components/          # stat bar, simulator, filters, list, map, detail…
│   └── src/{App.jsx,useSse.js,api.js,styles.css}
├── simulator/src/               # mock victim, mock relay, scenario, CLI
├── scripts/                     # dev orchestrator, mobile preview
├── docs/                        # PROTOCOL.md, DEMO.md, screenshots
├── planlar/                     # dated implementation plans
├── guvenlik/                    # dated security reports
└── package.json                 # npm workspaces + scripts
```

No UI framework or CSS library: React 19 + hand-written CSS, no state manager, no router.
The backend's only runtime dependency is Express; the protocol, i18n and map math are
dependency-free ESM.

## Testing

```bash
npm test
```

| Suite | Tests | Covers |
| --- | --- | --- |
| `protocol` | 33 | Golden 24-byte vector, encode/decode validation, X25519+AES-GCM round-trip, wrong key, tampered ciphertext and AAD, envelope framing, BLE chunking/reassembly, interleaving, TTL expiry, geo math |
| `i18n` | 6 | EN/TR key parity, locale detection order, placeholder interpolation, `Intl` formatters, floor/coordinate labels |
| `backend` | 14 | Real ephemeral HTTP server: ingest whole envelopes and raw frames, failure codes, dedupe/sightings, filters, stats, simulate path, reset, auth |
| `simulator` | 4 | Victim generation, relay capture, end-to-end scenario through real crypto, CLI argument handling |
| `app` | 9 | Web Mercator tile math, antimeridian wrap, polar clamp, invalid input, zero width |

Additional verification used during development (not part of `npm test`):

- Playwright at 360 / 412 / 430 / 1280 px in TR and EN.
- Summary dialog: centered, no horizontal overflow, tiles load, `Esc`/backdrop/close, focus
  returns to the SOS button, body scroll restored, low-power and reduced-motion instant.
- Dashboard: SSE updates, simulator drill, filters, keyboard-selectable map markers.
- Offline: production build + service worker, reload with network off, SOS still seals.
- `npm audit`: 0 vulnerabilities; no new runtime dependencies were added.

## Offline behaviour and the PWA

- `app/public/sw.js` precaches `index.html`, the manifest, the icon and every `/assets/*`
  referenced by the built HTML. Cache version is explicit (`sos-bridge-shell-v4`) so a deploy
  can be invalidated.
- Navigations are **network-first** (fresh deploy wins) with a cache fallback; static assets
  are **cache-first**.
- `/api` and `/health` are never cached. Cross-origin requests (OSM tiles) are ignored by the
  service worker, so tiles obey normal HTTP caching and disappear offline.
- The authority **public** key is cached in `localStorage` (`sos.authorityKey`); a successful
  fetch always overwrites it so rotation is picked up.
- The relay queue (`sos.relay.queue`) survives reloads, so a relay can collect while offline,
  close the browser, and forward later.
- The mock BLE bus keeps a 5-minute, 32-record replay history, so opening the relay tab after
  the SOS still captures the broadcast.
- Low-power mode disables the wake lock and repeats and makes animations instant, matching
  `prefers-reduced-motion`.

## Map data and privacy

The summary card draws an **OpenStreetMap** preview from standard raster tiles
(`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) — free, open data, no API key:

- Only the visible tiles for the preview are requested; nothing is prefetched or bulk
  downloaded, staying inside the
  [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/).
- Visible, clickable attribution (**© OpenStreetMap contributors**) sits bottom-right.
- No reverse geocoding is performed: sending a victim's exact position as a query to a third
  party would leak more than the map already reveals.
- The map is the only outbound third-party request. It reveals the approximate area being
  viewed to the tile server, so a production deployment should self-host tiles or use a
  provider with an offline licence.
- The whole map layer is dependency-free hand-written Web Mercator math
  (`app/src/lib/tiles.js`), unit-tested and disabled gracefully when tiles fail.

The dashboard map is intentionally **not** a tile map: it is a schematic SVG plot that keeps
the authority console fully offline and avoids leaking survivor positions to a tile server.

## Honest limitations

This is an MVP, not a certified emergency system.

- **Mock radio.** Browsers cannot advertise BLE. The mock is byte-compatible with the real
  chunker, but production needs a native peripheral bridge (Android `AdvertiseCallback`, iOS
  foreground-only, or a custom Expo dev build).
- **Offline shell needs one online visit.** A device that has never loaded the app has no
  shell to fall back to. Ship it as an installed PWA and pre-warm it before an incident.
- **No liveness / anti-replay.** A captured envelope can be replayed; the authority dedupes it
  but cannot prove a victim is alive. Add a monotonic counter and signed relays.
- **RSSI is not ranging.** Proximity bands are a search hint and are trivially spoofable.
- **Floor estimates drift.** Barometric altitude depends on weather and calibration; ±1
  floor is realistic, not guaranteed.
- **Small identifiers.** The 6-byte victim id and 4-byte tag are truncated hashes chosen for
  the radio budget. They correlate repeats at demo scale but are not anonymisation.
- **Satellite link is simulated.** The gateway is an HTTP endpoint with a shared demo token,
  not a real SATCOM terminal.
- **Weak upload privacy.** Ingest does not mix traffic or hide relay identity from the
  authority; a production design should sign sightings and separate transport metadata.

## Roadmap

1. **Native BLE bridge** — Android foreground service that advertises the exact frames.
2. **Signed relay sightings** — per-device keys so the authority can attribute and rate relays.
3. **Anti-replay + liveness** — monotonic counter, short validity window, optional challenge.
4. **Tile self-hosting** — a regional offline tile pack for the summary map.
5. **Multi-incident support** — incident ids in the payload and per-incident authority keys.
6. **Export formats** — CSV / GeoJSON / SAR handoff for rescue teams.
7. **Load testing** — ingest at thousands of packets per minute, bounded queues.
8. **Hardware-in-the-loop test** — two phones and a real advertisement capture.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Dashboard says "backend offline" | API is not running: `npm run dev:backend`, check `:4000/health` |
| `EADDRINUSE` on 4000/5173/5174 | Another dev server is running; stop it or change `PORT`/Vite ports |
| SOS button disabled | Authority key not loaded: start the backend or set `VITE_AUTHORITY_PUBLIC_KEY` |
| Relay captures nothing | Victim and relay must share a browser profile (same origin); use `preview:mobile` or two tabs of one window |
| "Cached authority key" warning | Backend was unreachable at load; the cached key is still usable |
| Map shows a grid and a note | OSM tiles blocked/offline; coordinates and SOS still work |
| Old UI after an edit | Service worker only exists in production builds; use the dev server, or hard-reload the preview |
| Playwright window fails | `npx playwright install chromium` once |
| Alerts persist between demos | Press reset on the dashboard (in-memory + file), or stop the API and run `npm run reset` |
| Key rotation | Delete `backend/data/authority-keys.json` and restart; victims fetch the new key online |

## Contributing

- Keep the wire format frozen unless you bump `PROTOCOL_VERSION` and update
  `docs/PROTOCOL.md`, `protocol/src/constants.js` and the golden vector test together.
- Add a test for every behaviour change; `npm test` must stay green.
- UI changes must be checked in a real browser at 360, 412 and 1280 px in both locales.
- No new runtime dependencies without a concrete reason; the protocol, i18n and map math are
  intentionally dependency-free.
- Turkish is the default locale; every new string needs an EN and a TR entry, or the parity
  test fails.

## License and attribution

MIT — demo/reference implementation. Do not deploy as a sole emergency channel.

- Map tiles and data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
  available under the ODbL.
- Built with React 19, Vite, Express and Node's built-in WebCrypto.
- Icons are hand-drawn inline SVG in `app/src/components/Icon.jsx`; no icon pack dependency.

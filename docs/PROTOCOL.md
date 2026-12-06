# SOS Bridge wire protocol v1

Everything on the wire is little-endian. All multi-byte integers are unsigned unless stated.
The reference implementation is [`protocol/src`](../protocol/src); this document is the
contract other implementations must match.

```
device UUID ──SHA-256──▶ 6-byte victim id
medical form ──encode──▶ 24-byte plaintext payload
payload + authority pubkey ──ECIES──▶ 91-byte envelope
envelope ──chunk──▶ 6 × 21-byte BLE advertisement frames
```

## 1. Identity

The raw device UUID never leaves the phone.

```
victimId   = SHA-256(utf8(deviceUuid))[0..5]       6 bytes
victimTag  = victimId[0..3]                        4 bytes, cleartext in the envelope
```

`victimId` is a correlation handle at demo scale. It is a truncated hash, **not**
anonymisation: a 48-bit space is enumerable with enough device fingerprints. A production
design should derive it with a slow KDF and a per-incident salt.

## 2. Plaintext payload — 24 bytes

| Offset | Size | Field | Encoding |
| --- | --- | --- | --- |
| 0 | 1 | version | `1` |
| 1 | 6 | victimId | SHA-256 prefix |
| 7 | 1 | packed status | bits 0–1 triage, bits 2–5 blood type, bits 6–7 flags |
| 8 | 1 | chronicMask | bitmask, bits 0–7 |
| 9 | 1 | battery | 0–100, `0xFF` = sensor unavailable |
| 10 | 4 | lat | int32 LE, degrees × 1e7 |
| 14 | 4 | lng | int32 LE, degrees × 1e7 |
| 18 | 2 | altitude | int16 LE, metres |
| 20 | 4 | createdAt | uint32 LE, unix seconds |

### Byte 7 packing

| Bits | Field | Values |
| --- | --- | --- |
| 0–1 | triage | `0` conscious, `1` injured, `2` critical |
| 2–5 | blood | `0` unknown, `1` A+, `2` A−, `3` B+, `4` B−, `5` AB+, `6` AB−, `7` O+, `8` O− |
| 6 | GPS flag | 1 = lat/lng present |
| 7 | altitude flag | 1 = altitude present |

When a flag is 0 the corresponding bytes are zero and must be ignored on decode.

### Chronic condition mask (byte 8)

| Bit | Key | Label |
| --- | --- | --- |
| 0 | `diabetes` | Diabetes |
| 1 | `heart` | Heart disease |
| 2 | `asthma` | Asthma / COPD |
| 3 | `hypertension` | Hypertension |
| 4 | `pregnancy` | Pregnancy |
| 5 | `mobility` | Mobility impairment |
| 6 | `dialysis` | Dialysis / kidney |
| 7 | `other` | Other |

Validation on decode: version must be 1, triage ≤ 2, blood ≤ 8, battery is `0xFF` or ≤ 100,
GPS must have both coordinates, coordinates inside ±90/±180, altitude inside −500..9000.

### Golden vector

```
victimId    a1b2c3d4e5f6
triage      injured (1)
blood       A+ (1)
conditions  diabetes
battery     72
lat         37.5753
lng         37.3229
altitude    649
createdAt   2026-01-01T00:00:00Z (unix 1767225600)
plaintext   01a1b2c3d4e5f6de032a28896516c8053f16800200b95569
```

This vector is asserted in `protocol/test/payload.test.js`.

## 3. Encrypted envelope — 91 bytes

```
 0      u8    version = 1
 1      u8    message type = 1 (SOS)
 2      u8    flags (reserved, 0)
 3..6   4B    victimTag (clear, dedupe only)
 7..38  32B   ephemeral X25519 public key (raw)
 39..50 12B   AES-GCM nonce
 51..74 24B   ciphertext (same size as plaintext)
 75..90 16B   AES-GCM tag
```

AAD = envelope bytes `0..38`. Tampering with the version, type, tag or ephemeral key makes
decryption fail.

### Key schedule

```
ephPriv, ephPub          fresh X25519 keypair for every packet
shared    = X25519(ephPriv, authorityPub)          // 32 bytes
salt      = SHA-256(ephPub || authorityPub)        // 32 bytes
info      = "sos-bridge/v1/aes-256-gcm"
key       = HKDF-SHA256(shared, salt, info, 32)    // AES-256 key
nonce     = 12 random bytes
ct||tag   = AES-256-GCM(key, nonce, plaintext, AAD = header)
```

The receiver computes `shared = X25519(authorityPriv, ephPub)` and repeats the KDF using the
authority public key derived from the private scalar. An all-zero shared secret is rejected.

Properties:

- **Forward secrecy per packet** — a fresh ephemeral key for every SOS.
- **Relay blindness** — a relay cannot derive the key without `authorityPriv`.
- **Header integrity** — AAD covers the cleartext routing fields.
- **Nonce safety** — random 96-bit nonce per message, safe at demo volume; production should
  consider an XChaCha20-Poly1305 or a counter-based scheme for very high volume.

## 4. BLE advertisement frames — 21 bytes

```
 0      u8    adv format version = 1
 1..2   u16   transport packet id = FNV-1a 32 of the envelope, low 16 bits
 3      u8    high nibble = chunk index, low nibble = chunkCount - 1
 4      u8    valid data length (1..16)
 5..20  16B   envelope fragment
```

- 91 bytes → 6 chunks (`ceil(91 / 16)`).
- The explicit valid-length byte is required: zero padding the final chunk would corrupt the
  envelope when reassembled.
- With a 4-byte manufacturer AD header this is 25 AD bytes, leaving 6 of the 31 legacy
  advertisement bytes for flags/name shortening. Extended advertising can raise
  `dataPerFrame` without changing the layout.
- Frames may arrive in any order and may be interleaved across packets; the reassembler keys
  by `packetId` and enforces a consistent chunk count.
- Incomplete packets expire after `ttlMs` (default 120 s) and are dropped. The gateway
  reports them as `INCOMPLETE_PACKET` rather than crashing the batch.

## 5. Transport and dedupe

A relay forwards either whole envelopes or raw frames. The authority:

1. Reassembles frames if present.
2. Parses and decrypts each envelope. Failures are recorded with a code.
3. Computes `sosKey = victimIdHex + ":" + createdAtEpoch`.
4. Inserts a new alert or appends a sighting (`relayId`, RSSI, distance estimate, hop count,
   timestamps) to the existing alert.
5. Sorts the dashboard by `triageRank` desc, then `createdAtEpoch` asc.

Because the key uses the payload timestamp rather than the packet or ciphertext, repeat
broadcasts and re-encryptions by the same victim collapse into one alert with multiple
sightings. This is intentional: one trapped person is one rescue ticket.

### Failure codes

| Code | Meaning |
| --- | --- |
| `DECRYPT_FAILED` | GCM authentication failed, wrong key or tampered ciphertext |
| `INCOMPLETE_PACKET` | Frames did not cover a full envelope |
| `INVALID_PACKETS` | Malformed packet array/entries |
| `INVALID_RELAY_ID` | Missing or invalid relay metadata |
| `INVALID_JSON` | Body was not valid JSON |

## 6. Threat model

**Relay is honest-but-curious.** It sees ciphertext, a 4-byte tag, RSSI and timing. It cannot
read medical data or link the payload to a person without the authority key.

**Network is untrusted.** The satellite gateway uses a shared token in the demo; production
should use mutual TLS or per-relay device certificates, and sign relay sightings so the
authority can attribute them.

**Authority is trusted.** It holds the private key and produces the plaintext alert set.
Key compromise retroactively decrypts captured traffic; rotate keys per incident and keep
them in an HSM/KMS.

**Not defended yet:** replay/liveness, Sybil relays, radio jamming, traffic analysis from
sighting patterns, malicious victims, and denial of service on ingest. These are explicit
MVP boundaries, listed again in the README.

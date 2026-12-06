/**
 * Authority identity management.
 *
 * The X25519 private key exists only on the backend. It is generated on first
 * boot, stored next to the dataset with mode 0600, and never returned by any
 * HTTP endpoint. In production this belongs in an HSM or KMS.
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {
  authorityKeyId,
  derivePublicKey,
  fromBase64Url,
  generateAuthorityKeyPair,
  publicKeyToBase64Url,
  toBase64Url,
} from '@sos-bridge/protocol';

const KEY_FILE_VERSION = 1;

/**
 * @param {string} keyFile
 * @returns {Promise<{
 *   privateKey: Uint8Array,
 *   publicKey: Uint8Array,
 *   publicKeyBase64Url: string,
 *   keyId: string,
 *   createdAt: string,
 *   filePath: string
 * }>}
 */
export async function loadOrCreateAuthority(keyFile) {
  await fsp.mkdir(path.dirname(keyFile), { recursive: true });

  if (fs.existsSync(keyFile)) {
    const raw = JSON.parse(await fsp.readFile(keyFile, 'utf8'));
    if (raw.version !== KEY_FILE_VERSION) {
      throw new Error(`Unsupported authority key file version: ${raw.version}`);
    }
    const privateKey = fromBase64Url(raw.privateKey);
    const publicKey = fromBase64Url(raw.publicKey);
    const derived = derivePublicKey(privateKey);
    if (Buffer.compare(Buffer.from(derived), Buffer.from(publicKey)) !== 0) {
      throw new Error('Authority key file is corrupt: public key does not match private key');
    }
    return {
      privateKey,
      publicKey,
      publicKeyBase64Url: publicKeyToBase64Url(publicKey),
      keyId: await authorityKeyId(publicKey),
      createdAt: raw.createdAt ?? new Date().toISOString(),
      filePath: keyFile,
    };
  }

  const { privateKey, publicKey } = generateAuthorityKeyPair();
  const record = {
    version: KEY_FILE_VERSION,
    algorithm: 'X25519',
    createdAt: new Date().toISOString(),
    privateKey: toBase64Url(privateKey),
    publicKey: toBase64Url(publicKey),
    warning: 'MVP key material. Move this to an HSM/KMS before any real deployment.',
  };

  const tempFile = `${keyFile}.tmp`;
  await fsp.writeFile(tempFile, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 });
  await fsp.rename(tempFile, keyFile);
  try {
    await fsp.chmod(keyFile, 0o600);
  } catch {
    // Windows does not implement POSIX modes; ACLs apply instead.
  }

  return {
    privateKey,
    publicKey,
    publicKeyBase64Url: publicKeyToBase64Url(publicKey),
    keyId: await authorityKeyId(publicKey),
    createdAt: record.createdAt,
    filePath: keyFile,
  };
}

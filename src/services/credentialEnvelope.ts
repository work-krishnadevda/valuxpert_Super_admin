/**
 * Encrypts password fields before they leave the browser (same protocol as the
 * tenant app and the backend CredentialTransportService):
 * AES-256-GCM for the secrets, RSA-OAEP-SHA-256 to wrap the AES key.
 *
 * The backend rejects raw passwords on /login and /reset-password routes, so
 * Super Admin login MUST go through this.
 */
export const CREDENTIAL_FIELD = 'vxCredential';
export const CREDENTIAL_ALG = 'RSA-OAEP-256+A256GCM';

// Keep aligned with saas-valuxpert-backend/apps/authentication/src/auth/credential-fields.ts
const SENSITIVE = new Set([
  'password',
  'open_password',
  'current_password',
  'currentPassword',
  'new_password',
  'newPassword',
  'reconfirm_password',
  'confirm_password',
  'confirmPassword',
  'verifiedPassword',
  'verified_password',
  'admin_password',
  'user_password',
  'old_password',
  'oldPassword',
  'imapPassword',
  'imap_password',
]);

type KeyMaterial = { kid: string; spki: string; alg?: string };

const SECURE_REQUEST_ERROR = 'Could not secure this request. Refresh the page and try again.';
let cachedKey: KeyMaterial | null = null;
const importedKeys = new Map<string, CryptoKey>();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Split a plain JSON object into { public fields, secret fields } (top level). */
function split(data: Record<string, any>) {
  const publicValue: Record<string, any> = {};
  const secrets: Record<string, string> = {};
  for (const [key, value] of Object.entries(data)) {
    if (key === CREDENTIAL_FIELD || key === '__proto__') continue;
    if (SENSITIVE.has(key) && typeof value === 'string' && value.length > 0) {
      secrets[key] = value;
    } else {
      publicValue[key] = value;
    }
  }
  return { publicValue, secrets };
}

export function containsPassword(data: unknown): boolean {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  return Object.keys(split(data as Record<string, any>).secrets).length > 0;
}

export function clearCredentialKey() {
  cachedKey = null;
  importedKeys.clear();
}

async function loadKey(apiBaseUrl: string): Promise<KeyMaterial> {
  if (cachedKey) return cachedKey;
  let body: any;
  try {
    const res = await fetch(`${apiBaseUrl.replace(/\/+$/, '')}/auth/credential-key`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) throw new Error();
    body = await res.json();
  } catch {
    throw new Error(SECURE_REQUEST_ERROR);
  }
  const key = body?.data;
  if (!key?.spki || !key?.kid) throw new Error(SECURE_REQUEST_ERROR);
  cachedKey = key;
  return key;
}

async function encryptFields(fields: Record<string, string>, key: KeyMaterial) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error(SECURE_REQUEST_ERROR);
  if (key.alg && key.alg !== CREDENTIAL_ALG) throw new Error(SECURE_REQUEST_ERROR);

  let publicKey = importedKeys.get(key.kid);
  if (!publicKey) {
    publicKey = await subtle.importKey(
      'spki',
      base64ToBytes(key.spki),
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      false,
      ['encrypt'],
    );
    importedKeys.set(key.kid, publicKey);
  }

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aes = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  const plaintext = new TextEncoder().encode(JSON.stringify({ v: 1, ts: Date.now(), nonce, fields }));
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, aes, plaintext));
  const rawAes = new Uint8Array(await subtle.exportKey('raw', aes));
  const ek = new Uint8Array(await subtle.encrypt({ name: 'RSA-OAEP' }, publicKey, rawAes));

  return {
    v: 1,
    kid: key.kid,
    alg: CREDENTIAL_ALG,
    ek: bytesToBase64(ek),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(ct),
  };
}

/** Returns the body with password fields replaced by an encrypted envelope. */
export async function sealBody(data: Record<string, any>, apiBaseUrl: string) {
  const { publicValue, secrets } = split(data);
  if (!Object.keys(secrets).length) return data;
  const key = await loadKey(apiBaseUrl);
  return { ...publicValue, [CREDENTIAL_FIELD]: await encryptFields(secrets, key) };
}

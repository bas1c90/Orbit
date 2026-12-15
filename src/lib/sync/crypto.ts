/**
 * Ende-zu-Ende-Verschlüsselung für den Sync. Aus dem Sync-Passwort werden lokal abgeleitet:
 *  - ein AES-256-GCM-Schlüssel (verschlüsselt jeden Eintrag; verlässt das Gerät nie),
 *  - Space + Token (Anmeldung am Sync-Server; erlauben nicht das Entschlüsseln).
 * Gleiche Passwörter ergeben auf allen Geräten dieselben Werte – so finden sich Handy und Laptop.
 */
const SALT = new TextEncoder().encode('orbit-sync-v1');
const ITERATIONS = 310_000;

const hex = (buf: ArrayBuffer | Uint8Array) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function sha256Hex(text: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

export interface SyncKeys { key: CryptoKey; space: string; token: string; idSalt: string }

export async function deriveKeys(passphrase: string): Promise<SyncKeys> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: SALT, iterations: ITERATIONS }, base, 512));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  const auth = hex(bits.slice(32));
  return { key, token: auth, space: (await sha256Hex(`space:${auth}`)).slice(0, 40), idSalt: (await sha256Hex(`ids:${auth}`)).slice(0, 32) };
}

function toB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export async function encryptJSON(key: CryptoKey, value: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value))));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv); out.set(ct, iv.length);
  return toB64(out);
}

export async function decryptJSON<T>(key: CryptoKey, data: string): Promise<T> {
  const bytes = fromB64(data);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
  return JSON.parse(new TextDecoder().decode(pt)) as T;
}

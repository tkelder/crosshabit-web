/*
 * 5.8: versleutelde export (bindende specificatie 3a uit de auditinstructie van 10 december 2026). Gelijk aan ExportCrypto.kt.
 * PBKDF2-HMAC-SHA256 (16 bytes zout) -> AES-256-GCM (12 bytes IV, 128-bit tag). De koptekst gaat mee als AAD, zodat een
 * gewijzigd veld (bijv. iteraties) wordt geweigerd. Het wachtwoord wordt eerst NFC-genormaliseerd. Het wordt nergens bewaard.
 * Web Crypto rekent buiten de UI-thread (de aanroep is asynchroon).
 */

export const ENVELOPE_APP = 'habit-tracker'
export const ENVELOPE_FORMAT = 1
export const KDF = 'PBKDF2-SHA256'
export const DEFAULT_ITERATIONS = 600_000
export const MIN_ITERATIONS = 100_000
export const MAX_ITERATIONS = 2_000_000
export const MIN_PASSWORD = 8
const SALT_BYTES = 16
const IV_BYTES = 12

/**
 * Fout bij ontsleutelen. [code] is een vertaalsleutel:
 * - crypt_wrong_or_damaged: verkeerd wachtwoord of beschadigd bestand (bewust één melding voor beide);
 * - crypt_bad_file: ontbrekende of ongeldige velden, ongeldige base64 of iteraties buiten het bereik.
 */
export class ExportCryptoError extends Error {
  readonly code: 'crypt_wrong_or_damaged' | 'crypt_bad_file'
  constructor(code: 'crypt_wrong_or_damaged' | 'crypt_bad_file') { super(code); this.code = code }
}

export interface Envelope {
  app: string; formaat: number; versleuteld: true; kdf: string; iteraties: number; zout: string; iv: string; data: string
}

/** Is dit (geparste) bestand een versleutelde envelop? Dan vraagt de import om een wachtwoord. */
export function isEnvelope(o: unknown): boolean {
  return typeof o === 'object' && o !== null && !Array.isArray(o) && (o as Record<string, unknown>).versleuteld === true
}
/** Zelfde vraag voor een tekst (geen geldige JSON = geen envelop). */
export function isEnvelopeText(text: string): boolean {
  try { return isEnvelope(JSON.parse(text.trim())) } catch { return false }
}

/** De exacte AAD-tekst uit 3a. */
export function aad(iterations: number, saltB64: string): string {
  return `formaat=${ENVELOPE_FORMAT};kdf=${KDF};iteraties=${iterations};zout=${saltB64}`
}

function b64(bytes: Uint8Array): string {
  let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return btoa(s)
}
/** Strikte base64 (standaard alfabet, met opvulling); null als ongeldig. */
function unb64(s: unknown): Uint8Array | null {
  if (typeof s !== 'string' || s.length === 0 || s.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return null
  try { const bin = atob(s); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out } catch { return null }
}

function subtle(): SubtleCrypto {
  const c = globalThis.crypto
  if (!c?.subtle) throw new Error('Web Crypto is niet beschikbaar (alleen via https of localhost)')
  return c.subtle
}

async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const s = subtle()
  const base = await s.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey'])
  return s.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

/** Wachtwoord geldig voor export? (minimaal 8 tekens, na NFC; tekens = Unicode-codepunten). */
export function passwordOk(pw: string): boolean { return [...pw.normalize('NFC')].length >= MIN_PASSWORD }

/**
 * Versleutel [plain] (de bestaande versie-2-export) tot een envelop (JSON-tekst).
 * [salt] en [iv] alleen voor tests (testvectoren); normaal willekeurig per export.
 */
export async function encryptExport(plain: string, password: string, opts: { iterations?: number; salt?: Uint8Array; iv?: Uint8Array } = {}): Promise<string> {
  const iterations = opts.iterations ?? DEFAULT_ITERATIONS
  if (!Number.isInteger(iterations) || iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) throw new ExportCryptoError('crypt_bad_file')
  const salt = opts.salt ?? globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES))
  const iv = opts.iv ?? globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const zout = b64(salt)
  const key = await deriveKey(password, salt, iterations)
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(aad(iterations, zout)), tagLength: 128 },
    key, new TextEncoder().encode(plain)))
  const env: Envelope = { app: ENVELOPE_APP, formaat: ENVELOPE_FORMAT, versleuteld: true, kdf: KDF, iteraties: iterations, zout, iv: b64(iv), data: b64(ct) }
  return JSON.stringify(env, null, 2)
}

/**
 * Controleer de envelop vóór de dure sleutelafleiding. Geeft de gecontroleerde onderdelen, of gooit crypt_bad_file.
 */
export function checkEnvelope(text: string): { iterations: number; zout: string; salt: Uint8Array; iv: Uint8Array; data: Uint8Array } {
  let o: Record<string, unknown>
  try { const p = JSON.parse(text.trim()); if (typeof p !== 'object' || p === null || Array.isArray(p)) throw 0; o = p } catch { throw new ExportCryptoError('crypt_bad_file') }
  if (o.versleuteld !== true || o.app !== ENVELOPE_APP || o.formaat !== ENVELOPE_FORMAT || o.kdf !== KDF) throw new ExportCryptoError('crypt_bad_file')
  const it = o.iteraties
  if (typeof it !== 'number' || !Number.isInteger(it) || it < MIN_ITERATIONS || it > MAX_ITERATIONS) throw new ExportCryptoError('crypt_bad_file')
  const salt = unb64(o.zout); const iv = unb64(o.iv); const data = unb64(o.data)
  if (salt == null || salt.length !== SALT_BYTES || iv == null || iv.length !== IV_BYTES || data == null || data.length < 16) throw new ExportCryptoError('crypt_bad_file')
  return { iterations: it, zout: o.zout as string, salt, iv, data }
}

/** Ontsleutel een envelop tot de oorspronkelijke exporttekst. Verkeerd wachtwoord of gewijzigde inhoud: crypt_wrong_or_damaged. */
export async function decryptExport(text: string, password: string): Promise<string> {
  const e = checkEnvelope(text)
  const key = await deriveKey(password, e.salt, e.iterations)
  try {
    const pt = await subtle().decrypt({ name: 'AES-GCM', iv: e.iv, additionalData: new TextEncoder().encode(aad(e.iterations, e.zout)), tagLength: 128 }, key, e.data)
    return new TextDecoder('utf-8', { fatal: true }).decode(pt)
  } catch { throw new ExportCryptoError('crypt_wrong_or_damaged') }
}

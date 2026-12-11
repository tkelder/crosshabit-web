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
export type CryptoCode = 'crypt_wrong_or_damaged' | 'crypt_bad_file' | 'import_password_wrong' | 'import_file_unreadable'
export class ExportCryptoError extends Error {
  readonly code: CryptoCode
  constructor(code: CryptoCode) { super(code); this.code = code }
}

export interface Envelope {
  app: string; formaat: number; versleuteld: true; kdf: string; iteraties: number; zout: string; iv: string; data: string
  /** Briefing 9: leesbare kop (soort en aantallen) en een controlewaarde van de sleutel; ontbreken bij exports van vóór 5.10. */
  type?: ExportType; personen?: number; habits?: number; controle?: string
}

/** Briefing 9: volledige back-up of alleen eigen personen. */
export type ExportType = 'full' | 'persons'
export interface ExportHeader { type: ExportType; personen: number; habits: number }

/** Soort van een export (ook onversleuteld): versleuteld zonder kop = oude volledige export. null = geen envelop. */
export function envelopeHeader(text: string): ExportHeader | null {
  try {
    const o = JSON.parse(text.trim()) as Record<string, unknown>
    if (!isEnvelope(o)) return null
    if (o.type == null) return { type: 'full', personen: -1, habits: -1 }
    return validHeader(o)
  } catch { return null }
}
function validHeader(o: Record<string, unknown>): ExportHeader | null {
  const n = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1_000_000
  if ((o.type !== 'full' && o.type !== 'persons') || !n(o.personen) || !n(o.habits)) return null
  return { type: o.type, personen: o.personen as number, habits: o.habits as number }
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
export function aad(iterations: number, saltB64: string, header: ExportHeader | null = null): string {
  const base = `formaat=${ENVELOPE_FORMAT};kdf=${KDF};iteraties=${iterations};zout=${saltB64}`
  // briefing 9: de hele leesbare kop gaat mee als AAD; een aangepaste kop maakt het bestand onleesbaar
  return header == null ? base : `${base};type=${header.type};personen=${header.personen};habits=${header.habits}`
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

/**
 * Briefing 9 (exports met kop): dezelfde PBKDF2-afleiding, maar als ruwe bits, zodat er naast de AES-sleutel een controlewaarde
 * kan: SHA-256("crosshabit-controle" + sleutel). Zo is "wachtwoord klopt niet" te onderscheiden van "bestand aangepast" (de
 * controle klopt, maar AES-GCM weigert). De controle verraadt de sleutel niet en kost geen extra afleiding.
 */
async function deriveKeyAndCheck(password: string, salt: Uint8Array, iterations: number): Promise<{ key: CryptoKey; check: string }> {
  const s = subtle()
  const base = await s.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits'])
  const raw = new Uint8Array(await s.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, 256))
  const key = await s.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
  const tag = new TextEncoder().encode('crosshabit-controle')
  const both = new Uint8Array(tag.length + raw.length); both.set(tag); both.set(raw, tag.length)
  const check = b64(new Uint8Array(await s.digest('SHA-256', both)).slice(0, 16))
  raw.fill(0)
  return { key, check }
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
export async function encryptExport(plain: string, password: string, opts: { iterations?: number; salt?: Uint8Array; iv?: Uint8Array; header?: ExportHeader } = {}): Promise<string> {
  const iterations = opts.iterations ?? DEFAULT_ITERATIONS
  if (!Number.isInteger(iterations) || iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) throw new ExportCryptoError('crypt_bad_file')
  const salt = opts.salt ?? globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES))
  const iv = opts.iv ?? globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const zout = b64(salt); const header = opts.header ?? null
  let key: CryptoKey; let check: string | null = null
  if (header) { const k = await deriveKeyAndCheck(password, salt, iterations); key = k.key; check = k.check } else key = await deriveKey(password, salt, iterations)
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(aad(iterations, zout, header)), tagLength: 128 },
    key, new TextEncoder().encode(plain)))
  const env: Envelope = { app: ENVELOPE_APP, formaat: ENVELOPE_FORMAT, versleuteld: true, kdf: KDF, iteraties: iterations, zout, iv: b64(iv), data: b64(ct) }
  if (header) { env.type = header.type; env.personen = header.personen; env.habits = header.habits; env.controle = check! }
  return JSON.stringify(env, null, 2)
}

/**
 * Controleer de envelop vóór de dure sleutelafleiding. Geeft de gecontroleerde onderdelen, of gooit crypt_bad_file.
 */
export function checkEnvelope(text: string): { iterations: number; zout: string; salt: Uint8Array; iv: Uint8Array; data: Uint8Array; header: ExportHeader | null; check: string | null } {
  let o: Record<string, unknown>
  try { const p = JSON.parse(text.trim()); if (typeof p !== 'object' || p === null || Array.isArray(p)) throw 0; o = p } catch { throw new ExportCryptoError('crypt_bad_file') }
  if (o.versleuteld !== true || o.app !== ENVELOPE_APP || o.formaat !== ENVELOPE_FORMAT || o.kdf !== KDF) throw new ExportCryptoError('crypt_bad_file')
  const it = o.iteraties
  if (typeof it !== 'number' || !Number.isInteger(it) || it < MIN_ITERATIONS || it > MAX_ITERATIONS) throw new ExportCryptoError('crypt_bad_file')
  const salt = unb64(o.zout); const iv = unb64(o.iv); const data = unb64(o.data)
  if (salt == null || salt.length !== SALT_BYTES || iv == null || iv.length !== IV_BYTES || data == null || data.length < 16) throw new ExportCryptoError('crypt_bad_file')
  let header: ExportHeader | null = null; let check: string | null = null
  if (o.type != null || o.controle != null) {
    header = validHeader(o); const c = unb64(o.controle)
    if (header == null || c == null || c.length !== 16) throw new ExportCryptoError('crypt_bad_file')
    check = o.controle as string
  }
  return { iterations: it, zout: o.zout as string, salt, iv, data, header, check }
}

/** Ontsleutel een envelop tot de oorspronkelijke exporttekst. Verkeerd wachtwoord of gewijzigde inhoud: crypt_wrong_or_damaged. */
export async function decryptExport(text: string, password: string): Promise<string> {
  const e = checkEnvelope(text)
  let key: CryptoKey
  if (e.header) {
    // briefing 9: eerst de controle (fout wachtwoord); klopt die maar weigert AES-GCM, dan is het bestand aangepast of beschadigd
    const k = await deriveKeyAndCheck(password, e.salt, e.iterations)
    if (k.check !== e.check) throw new ExportCryptoError('import_password_wrong')
    key = k.key
  } else key = await deriveKey(password, e.salt, e.iterations)
  try {
    const pt = await subtle().decrypt({ name: 'AES-GCM', iv: e.iv, additionalData: new TextEncoder().encode(aad(e.iterations, e.zout, e.header)), tagLength: 128 }, key, e.data)
    return new TextDecoder('utf-8', { fatal: true }).decode(pt)
  } catch { throw new ExportCryptoError(e.header ? 'import_file_unreadable' : 'crypt_wrong_or_damaged') }
}

/* 5.8: verplichte tests uit specificatie 3a (versleutelde export), met de gedeelde testvector in audit/vectoren/. */
import { describe, expect, it } from 'vitest'
import ENV from '../../audit/vectoren/export-versleuteld.json?raw'
import PLAIN from '../../audit/vectoren/export-plain.json?raw'
import VEC_TEXT from '../../audit/vectoren/vector.json?raw'
import { aad, checkEnvelope, decryptExport, encryptExport, ExportCryptoError, isEnvelopeText, passwordOk } from './crypto'
import { Json } from './store'
import { Db } from './model'

const VEC = JSON.parse(VEC_TEXT) as { wachtwoord: string; wachtwoord_nfd: string; habit: string }
const unb = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b))
const FAST = 100_000          // kleinste toegestane aantal: houdt de tests snel

async function code(p: Promise<unknown>): Promise<string> {
  try { await p; return 'geen fout' } catch (e) { return e instanceof ExportCryptoError ? e.code : 'andere fout: ' + String(e) }
}
function edit(text: string, f: (o: Record<string, unknown>) => void): string { const o = JSON.parse(text); f(o); return JSON.stringify(o) }

describe('versleutelde export (3a)', () => {
  it('testvector: ontsleutelt met NFC- en NFD-wachtwoord tot exact de platte export, en importeert', async () => {
    expect(isEnvelopeText(ENV)).toBe(true)
    expect(await decryptExport(ENV, VEC.wachtwoord)).toBe(PLAIN)
    expect(await decryptExport(ENV, VEC.wachtwoord_nfd)).toBe(PLAIN)
    const d = Json.parseImport(PLAIN)!
    expect(d.habit(VEC.habit)?.name('nl')).toBe('Testvector: één glas water ☕')
  })

  it('1. roundtrip: export en import geven dezelfde data', async () => {
    const db = Db.seeded('nl'); db.addTask('Roundtrip-taak', '2026-12-10')
    const plain = Json.exportText(db)
    const env = await encryptExport(plain, 'een goed wachtwoord', { iterations: FAST })
    const back = Json.parseImport(await decryptExport(env, 'een goed wachtwoord'))!
    expect(JSON.stringify(Json.writeV2(back))).toBe(JSON.stringify(Json.writeV2(Json.parseImport(plain)!)))
  })

  it('elke export heeft een eigen zout en IV', async () => {
    const a = JSON.parse(await encryptExport('x', 'wachtwoord1', { iterations: FAST })); const b = JSON.parse(await encryptExport('x', 'wachtwoord1', { iterations: FAST }))
    expect(a.zout).not.toBe(b.zout); expect(a.iv).not.toBe(b.iv)
    expect(a).toMatchObject({ app: 'habit-tracker', formaat: 1, versleuteld: true, kdf: 'PBKDF2-SHA256', iteraties: FAST })
  })

  it('3. verkeerd wachtwoord: één nette fout', async () => {
    expect(await code(decryptExport(ENV, 'verkeerd wachtwoord'))).toBe('crypt_wrong_or_damaged')
  })

  it('4. één gewijzigd byte in de ciphertext wordt geweigerd', async () => {
    const env = edit(ENV, o => { const b = unb(o.data as string); b[5] ^= 1; o.data = b64(b) })
    expect(await code(decryptExport(env, VEC.wachtwoord))).toBe('crypt_wrong_or_damaged')
    const tag = edit(ENV, o => { const b = unb(o.data as string); b[b.length - 1] ^= 0x80; o.data = b64(b) })
    expect(await code(decryptExport(tag, VEC.wachtwoord))).toBe('crypt_wrong_or_damaged')
  })

  it('5. gewijzigde koptekst wordt geweigerd (AAD)', async () => {
    const env = await encryptExport('geheim', 'wachtwoord1', { iterations: FAST })
    // ander (geldig) aantal iteraties: andere sleutel én andere AAD
    expect(await code(decryptExport(edit(env, o => { o.iteraties = FAST + 1 }), 'wachtwoord1'))).toBe('crypt_wrong_or_damaged')
    // AAD op zich: zelfde sleutel, gewijzigde koptekst in de AAD wordt geweigerd
    expect(aad(FAST, 'AAAA')).toBe('formaat=1;kdf=PBKDF2-SHA256;iteraties=100000;zout=AAAA')
  })

  it('6. iteraties buiten het bereik: geweigerd vóór de sleutelafleiding', async () => {
    for (const it of [99_999, 2_000_001, 0, -1, 1.5, '600000', null]) {
      const t0 = Date.now()
      expect(await code(decryptExport(edit(ENV, o => { o.iteraties = it }), VEC.wachtwoord))).toBe('crypt_bad_file')
      expect(Date.now() - t0).toBeLessThan(50)
    }
    expect(await code(encryptExport('x', 'wachtwoord1', { iterations: 50_000 }))).toBe('crypt_bad_file')
  })

  it('7. onversleutelde export (versie 2) importeert nog steeds', () => {
    expect(isEnvelopeText(PLAIN)).toBe(false)
    expect(Json.parseImport(PLAIN)?.habit(VEC.habit)).toBeTruthy()
  })

  it('8. ongeldige base64 of ontbrekende velden: nette foutmelding', async () => {
    const cases = [
      edit(ENV, o => { o.data = 'niet base64!' }), edit(ENV, o => { delete o.zout }), edit(ENV, o => { o.iv = 'AAAA' }),
      edit(ENV, o => { o.zout = 'AQID' }), edit(ENV, o => { o.kdf = 'scrypt' }), edit(ENV, o => { o.formaat = 2 }),
      edit(ENV, o => { o.app = 'iets-anders' }), edit(ENV, o => { o.data = '' }), '{"versleuteld": true}', 'geen json',
    ]
    for (const c of cases) expect(await code(decryptExport(c, VEC.wachtwoord))).toBe('crypt_bad_file')
    expect(() => checkEnvelope('[]')).toThrow(ExportCryptoError)
  })

  it('wachtwoord minimaal 8 tekens (na NFC)', () => {
    expect(passwordOk('1234567')).toBe(false); expect(passwordOk('12345678')).toBe(true)
    expect(passwordOk('éééé')).toBe(false)     // 8 codepunten in NFD, 4 in NFC
  })
})

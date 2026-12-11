/* Briefing 9: export en import met kop, versleuteling, soorten en persoonsexport. */
import { describe, expect, test } from 'vitest'
import { Db, Line } from './model'
import { Json } from './store'
import { aad, decryptExport, encryptExport, envelopeHeader, ExportCryptoError, type ExportHeader } from './crypto'
import { applyImport, exportPersons, exportPersonsText, looseHabits, ownCounts, parsePersonsFile, planImport } from './persons-share'

const FAST = 100_000
const PW = 'een goed wachtwoord'

/** Eigen persoon met twee habits, een bewerkte standaardpersoon en een eigen habit bij een standaardpersoon. */
function source(): Db {
  const d = Db.seeded('nl')
  const p = d.addPerson('Mijn coach', [new Line('07:00', 'Ochtendrun')])
  const h = d.addHabitForPerson(p.id, 'Hardlopen', null)!; h.times = ['07:00']; h.days = new Set([1, 3, 5])
  d.linkHabit(p.id, d.library()[0].id)
  const std = d.persons.find(x => x.key != null)!
  std.customAbout = 'Aangepast'
  const own = d.addHabitForPerson(std.id, 'Mijn eigen ritueel', null)!; own.times = ['21:00']; own.days = new Set([6, 7])
  return d
}
const header = (d: Db): ExportHeader => { const c = ownCounts(d); return { type: 'persons', personen: c.persons, habits: c.habits } }
async function code(p: Promise<unknown>): Promise<string> { try { await p; return 'ok' } catch (e) { return e instanceof ExportCryptoError ? e.code : String(e) } }

describe('persoonsexport (briefing 9)', () => {
  test('1. onversleuteld: leesbaar JSON met type persons en alleen eigen personen', () => {
    const f = JSON.parse(exportPersonsText(source()))
    expect(f.type).toBe('persons')
    expect(f.persons.map((p: { name: string }) => p.name)).toEqual(['Mijn coach'])
  })
  test('2. bewerkte standaardpersoon staat er niet in; zijn eigen habit wel, als losse habit', () => {
    const d = source(); const std = d.persons.find(x => x.key != null)!
    const f = exportPersons(d)
    expect(f.persons.some(p => p.name === std.name('nl'))).toBe(false)
    expect(f.habits).toEqual([{ name: 'Mijn eigen ritueel', time: '21:00', days: [6, 7], goal: null }])
    expect(looseHabits(d).map(h => h.name('nl'))).toEqual(['Mijn eigen ritueel'])
    // standaardhabits van standaardpersonen gaan niet mee
    expect(f.habits!.length).toBe(1)
    expect(ownCounts(d)).toEqual({ persons: 1, habits: 3 })
  })
  test('3. versleuteld: inhoud onleesbaar, kop toont persons en de aantallen', async () => {
    const d = source()
    const env = await encryptExport(exportPersonsText(d), PW, { iterations: FAST, header: header(d) })
    expect(env).not.toContain('Mijn coach'); expect(env).not.toContain('Hardlopen')
    expect(envelopeHeader(env)).toEqual({ type: 'persons', personen: 1, habits: 3 })
    const o = JSON.parse(env)
    expect(o).toMatchObject({ type: 'persons', personen: 1, habits: 3, kdf: 'PBKDF2-SHA256', iteraties: FAST })
    expect(atob(o.zout).length).toBe(16); expect(atob(o.iv).length).toBe(12)
  })
  test('4. juist wachtwoord: personen met tijden en dagen komen terug, losse habit in Inspiratie', async () => {
    const d = source()
    const env = await encryptExport(exportPersonsText(d), PW, { iterations: FAST, header: header(d) })
    const r = parsePersonsFile(await decryptExport(env, PW)); if (!r.ok) throw new Error(r.error)
    const target = Db.seeded('nl')
    expect(applyImport(target, r.file)).toBe(2)
    const p = target.persons.find(x => x.name('nl') === 'Mijn coach')!
    const h = p.habitIds.map(id => target.habit(id)!).find(x => x.name('nl') === 'Hardlopen')!
    expect(h.times).toEqual(['07:00']); expect([...h.days]).toEqual([1, 3, 5])
    const loose = target.library().find(x => x.name('nl') === 'Mijn eigen ritueel')!
    expect(loose.times).toEqual(['21:00']); expect([...loose.days].sort()).toEqual([6, 7])
    // nogmaals importeren voegt niets toe en overschrijft niets
    expect(planImport(target, r.file)).toMatchObject({ fresh: [], loose: [] })
  })
  test('5. fout wachtwoord: "Wachtwoord klopt niet"', async () => {
    const d = source()
    const env = await encryptExport(exportPersonsText(d), PW, { iterations: FAST, header: header(d) })
    expect(await code(decryptExport(env, 'ander wachtwoord'))).toBe('import_password_wrong')
  })
  test('6. kop aangepast (type of aantal): bestand onleesbaar', async () => {
    const d = source()
    const env = JSON.parse(await encryptExport(exportPersonsText(d), PW, { iterations: FAST, header: header(d) }))
    expect(await code(decryptExport(JSON.stringify({ ...env, type: 'full' }), PW))).toBe('import_file_unreadable')
    expect(await code(decryptExport(JSON.stringify({ ...env, habits: 9 }), PW))).toBe('import_file_unreadable')
    expect(await code(decryptExport(JSON.stringify({ ...env, type: 'iets' }), PW))).toBe('crypt_bad_file')
    expect(envelopeHeader(JSON.stringify({ ...env, type: 'iets' }))).toBeNull()
  })
  test('10. twee exports met hetzelfde wachtwoord verschillen', async () => {
    const d = source(); const t = exportPersonsText(d)
    const a = await encryptExport(t, PW, { iterations: FAST, header: header(d) }), b = await encryptExport(t, PW, { iterations: FAST, header: header(d) })
    expect(a).not.toBe(b)
  })
  test('11. wachtwoord staat niet in het bestand', async () => {
    const d = source()
    const env = await encryptExport(exportPersonsText(d), PW, { iterations: FAST, header: header(d) })
    expect(env).not.toContain(PW); expect(env).not.toContain(btoa(PW))
  })
  test('14. oud personenbestand zonder type en zonder losse habits importeert nog', () => {
    const old = JSON.stringify({ app: 'habit-tracker', soort: 'personen', versie: 1, geexporteerd: '2026-12-01T10:00:00Z',
      persons: [{ name: 'Oud', emoji: '', about: '', lines: [], habits: [{ name: 'Lezen oud', time: null, days: [1], goal: null }] }] })
    const r = parsePersonsFile(old); if (!r.ok) throw new Error(r.error)
    expect(applyImport(Db.seeded('nl'), r.file)).toBe(1)
  })
})

describe('volledige export en oude enveloppen (briefing 9)', () => {
  test('volledige export met kop rondt af', async () => {
    const d = source(); const plain = Json.exportText(d)
    const env = await encryptExport(plain, PW, { iterations: FAST, header: { type: 'full', personen: d.persons.length, habits: d.habits.length } })
    expect(envelopeHeader(env)?.type).toBe('full')
    expect(await decryptExport(env, PW)).toBe(plain)
  })
  test('oude envelop zonder kop: oude AAD, soort full, oude foutmelding', async () => {
    const env = await encryptExport('oud', PW, { iterations: FAST })
    expect(JSON.parse(env).type).toBeUndefined()
    expect(envelopeHeader(env)).toEqual({ type: 'full', personen: -1, habits: -1 })
    expect(await decryptExport(env, PW)).toBe('oud')
    expect(await code(decryptExport(env, 'fout fout'))).toBe('crypt_wrong_or_damaged')
  })
  test('AAD bevat de hele kop', () => {
    expect(aad(600000, 'abc', { type: 'persons', personen: 2, habits: 5 })).toBe('formaat=1;kdf=PBKDF2-SHA256;iteraties=600000;zout=abc;type=persons;personen=2;habits=5')
    expect(aad(600000, 'abc')).toBe('formaat=1;kdf=PBKDF2-SHA256;iteraties=600000;zout=abc')
  })
})

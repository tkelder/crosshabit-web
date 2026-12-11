/* Briefing 9: soort herkennen bij importeren (tests 7, 8, 13) en de bestandsnamen. */
import { describe, expect, test } from 'vitest'
import { Db, Line } from '../core/model'
import { Json } from '../core/store'
import { encryptExport } from '../core/crypto'
import { exportPersonsText } from '../core/persons-share'
import { classifyImport } from './export-flow'
import { exportFileName } from './settings-parts'

const FAST = 100_000
function db(): Db { const d = Db.seeded('nl'); d.addPerson('Mijn coach', [new Line('07:00', 'Run')]); return d }

describe('import herkennen (briefing 9)', () => {
  test('7. volledige back-up op de kaart Personen: verwijst naar Gegevensbeheer', async () => {
    const full = Json.exportText(db())
    expect(classifyImport(full, 'persons')).toEqual({ kind: 'wrong', other: 'full' })
    const env = await encryptExport(full, 'wachtwoord1', { iterations: FAST, header: { type: 'full', personen: 1, habits: 1 } })
    expect(classifyImport(env, 'persons')).toEqual({ kind: 'wrong', other: 'full' })
    const old = await encryptExport(full, 'wachtwoord1', { iterations: FAST })
    expect(classifyImport(old, 'persons')).toEqual({ kind: 'wrong', other: 'full' })
  })
  test('8. personenbestand via Importeren: verwijst naar de kaart Personen', async () => {
    const p = exportPersonsText(db())
    expect(classifyImport(p, 'full')).toEqual({ kind: 'wrong', other: 'persons' })
    const env = await encryptExport(p, 'wachtwoord1', { iterations: FAST, header: { type: 'persons', personen: 1, habits: 0 } })
    expect(classifyImport(env, 'full')).toEqual({ kind: 'wrong', other: 'persons' })
  })
  test('13. dezelfde flow voor beide: juiste soort wordt geopend, rommel is onleesbaar', async () => {
    expect(classifyImport(Json.exportText(db()), 'full')).toEqual({ kind: 'plain' })
    expect(classifyImport(exportPersonsText(db()), 'persons')).toEqual({ kind: 'plain' })
    const env = await encryptExport('x', 'wachtwoord1', { iterations: FAST, header: { type: 'persons', personen: 0, habits: 0 } })
    expect(classifyImport(env, 'persons')).toEqual({ kind: 'encrypted' })
    expect(classifyImport('{"kapot"', 'full')).toEqual({ kind: 'unreadable' })
    expect(classifyImport('{"kapot"', 'persons')).toEqual({ kind: 'unreadable' })
  })
  test('bestandsnamen: .crosshabit alleen versleuteld', () => {
    const d = new Date(2026, 11, 11)
    expect(exportFileName('full', true, d)).toBe('crosshabit-2026-12-11.crosshabit')
    expect(exportFileName('full', false, d)).toBe('crosshabit-2026-12-11.json')
    expect(exportFileName('persons', true, d)).toBe('crosshabit-personen-2026-12-11.crosshabit')
  })
})

/* 5.8: beveiligde opslag (audit AUD-003, AUD-006) en de export-herinnering (G5). */
import { describe, expect, it, vi } from 'vitest'
import { BrowserStore, Json, MemoryStore, STORE_KEY, loadStored, rescueKey, writeStored } from './store'
import { Db } from './model'

describe('onleesbare opslag', () => {
  it('kapotte JSON: probleem "corrupt", ruwe tekst blijft beschikbaar', () => {
    const kv = new MemoryStore(); kv.set(STORE_KEY, '{"app":"habit-tracker","versie":2,"habits":[')
    const r = loadStored(kv)
    expect(r.db).toBeNull(); expect(r.problem).toBe('corrupt'); expect(r.raw).toBe('{"app":"habit-tracker","versie":2,"habits":[')
  })
  it('nieuwere versie: probleem "newer"', () => {
    const kv = new MemoryStore(); kv.set(STORE_KEY, JSON.stringify({ app: 'habit-tracker', versie: 3, habits: [] }))
    expect(loadStored(kv).problem).toBe('newer')
  })
  it('geldig document: geen probleem', () => {
    const kv = new MemoryStore(); writeStored(kv, Db.seeded('nl'))
    const r = loadStored(kv); expect(r.problem).toBeNull(); expect(r.db).not.toBeNull()
  })
  it('niets bewaard: geen probleem en geen ruwe tekst', () => {
    expect(loadStored(new MemoryStore())).toEqual({ db: null, raw: null, problem: null })
  })
  it('reservesleutel is uniek per moment en begint met de opslagsleutel', () => {
    expect(rescueKey(0)).toBe('crosshabit-reserve-1970-01-01T00-00-00-000Z')
  })
})

describe('opslaan mislukt', () => {
  it('BrowserStore.set geeft false als localStorage weigert, en true als het lukt', () => {
    const data = new Map<string, string>(); let full = false
    const fake = {
      getItem: (k: string) => data.get(k) ?? null, removeItem: (k: string) => { data.delete(k) },
      setItem: (k: string, v: string) => { if (full) throw new DOMException('vol', 'QuotaExceededError'); data.set(k, v) },
    }
    vi.stubGlobal('localStorage', fake)
    try {
      const kv = new BrowserStore()
      expect(writeStored(kv, Db.seeded('nl'))).toBe(true)
      full = true
      expect(writeStored(kv, Db.seeded('en'))).toBe(false)
    } finally { vi.unstubAllGlobals() }
  })
})

describe('export-herinnering', () => {
  const DAY = 86_400_000
  it('pas na 30 dagen, alleen met eigen gegevens, en weg na exporteren of "Later"', () => {
    const d = Db.seeded('nl'); const t0 = Date.UTC(2026, 11, 10)
    expect(d.exportDue(t0 + 40 * DAY)).toBe(false)                  // nog geen startmoment
    d.settings.exportNag = t0
    expect(d.exportDue(t0 + 40 * DAY)).toBe(false)                  // geen eigen gegevens
    d.addTask('Iets', '2026-12-10')
    expect(d.exportDue(t0 + 29 * DAY)).toBe(false)
    expect(d.exportDue(t0 + 31 * DAY)).toBe(true)
    d.markExported(t0 + 31 * DAY)
    expect(d.exportDue(t0 + 32 * DAY)).toBe(false)
    expect(d.exportDue(t0 + 62 * DAY)).toBe(true)
    d.snoozeExport(t0 + 62 * DAY)
    expect(d.exportDue(t0 + 63 * DAY)).toBe(false)
  })
  it('datum van de laatste export gaat mee in opslag en export', () => {
    const d = Db.seeded('nl'); d.markExported(1_765_000_000_000)
    const back = Json.parseImport(Json.exportText(d))!
    expect(back.settings.lastExport).toBe(1_765_000_000_000)
  })
})

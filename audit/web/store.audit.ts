import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryStore, STORE_KEY, BrowserStore, Json, type KeyValueStore } from '../../src/core/store'
import { Db, ALL_DAYS } from '../../src/core/model'
import { Calendar } from '../../src/core/calendar'

beforeEach(() => { vi.resetModules() })
async function freshAppStore() { return (await import('../../src/state')).AppStore }

describe('H-W1: onleesbare of onbekende opslag', () => {
  it('kapotte JSON → standaardinhoud en direct overschreven', async () => {
    const kv = new MemoryStore(); const kapot = '{"app":"habit-tracker","versie":2,"habits":[{"id":"x","name":"MIJN HABIT"'
    kv.set(STORE_KEY, kapot)
    const AppStore = await freshAppStore(); AppStore.init(kv, 'nl')
    const na = kv.get(STORE_KEY)!
    console.log('AUDIT H-W1 kapot: overschreven =', na !== kapot, '| eigen habit nog aanwezig =', na.includes('MIJN HABIT'), '| habits =', AppStore.dbRaw.habits.length)
    expect(na.includes('MIJN HABIT')).toBe(false)
  })
  it('onbekende versie → standaardinhoud en direct overschreven', async () => {
    const kv = new MemoryStore(); kv.set(STORE_KEY, JSON.stringify({ app: 'habit-tracker', versie: 3, habits: [{ id: 'x', name: 'MIJN HABIT' }] }))
    const AppStore = await freshAppStore(); AppStore.init(kv, 'nl')
    console.log('AUDIT H-W1 versie 3: na init versie =', JSON.parse(kv.get(STORE_KEY)!).versie, '| eigen habit nog aanwezig =', kv.get(STORE_KEY)!.includes('MIJN HABIT'))
    expect(kv.get(STORE_KEY)!.includes('MIJN HABIT')).toBe(false)
  })
})

describe('H-W2: volle localStorage', () => {
  it('QuotaExceededError wordt stil opgevangen; de gegevens staan alleen in het geheugen', async () => {
    const backing = new Map<string, string>(); let quota = false; let geworpen = 0
    const ls = { getItem: (k: string) => backing.get(k) ?? null, setItem: (k: string, v: string) => { if (quota) { geworpen++; const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e } backing.set(k, v) },
      removeItem: (k: string) => { backing.delete(k) } }
    vi.stubGlobal('localStorage', ls)
    const AppStore = await freshAppStore(); const { Ui } = await import('../../src/state')
    AppStore.init(new BrowserStore(), 'nl')
    const voor = backing.get(STORE_KEY)!
    quota = true
    AppStore.dbRaw.createHabit('NA VOL', null, ALL_DAYS, null); expect(() => AppStore.commit()).not.toThrow()
    console.log('AUDIT H-W2: setItem gooide', geworpen, 'keer; localStorage ongewijzigd =', backing.get(STORE_KEY) === voor, '| melding (Ui.fb) =', JSON.stringify(Ui.fb), '| toast =', JSON.stringify(Ui.toastState ?? null))
    expect(backing.get(STORE_KEY)).toBe(voor)
    // na herladen (nieuwe BrowserStore op dezelfde localStorage) is de habit weg
    const kv2: KeyValueStore = new BrowserStore(); expect(kv2.get(STORE_KEY)!.includes('NA VOL')).toBe(false)
    vi.unstubAllGlobals()
  })
})

describe('H-W3: agenda-herinneringen', () => {
  it('kijken niet naar pauze en niet naar afvinkingen', () => {
    const d = Db.seeded('nl'); const h = d.createHabit('Wandelen', '08:00', ALL_DAYS, null); d.setActive(h.id, true)
    const voor = Calendar.reminders(d).filter(r => r.habit.id === h.id).length
    d.settings.paused = true; const pauze = Calendar.reminders(d).filter(r => r.habit.id === h.id).length
    d.settings.paused = false; const vandaag = new Date().toISOString().slice(0, 10); d.toggleCheck(h.id, vandaag)
    const ics = Calendar.ics(d, vandaag, Date.now(), 'CrossHabit')
    console.log('AUDIT H-W3: herinneringen voor/pauze =', voor, pauze, '| EXDATE in ics na afvinken =', ics.includes('EXDATE'))
    expect(pauze).toBe(voor); expect(ics.includes('EXDATE')).toBe(false)
  })
})

describe('H-E en export', () => {
  it('versleutelde envelop wordt niet herkend; export bevat tijdstempel', () => {
    const env = { app: 'habit-tracker', formaat: 1, versleuteld: true, kdf: 'PBKDF2-SHA256', iteraties: 600000, zout: 'AAAAAAAAAAAAAAAAAAAAAA==', iv: 'AAAAAAAAAAAAAAAA', data: 'AAAA' }
    expect(Json.parseImport(JSON.stringify(env))).toBeNull()
    const o = JSON.parse(Json.exportText(Db.seeded('nl')))
    console.log('AUDIT export: velden =', Object.keys(o).join(','), '| versleuteld =', o.versleuteld ?? false, '| geexporteerd =', o.geexporteerd)
    expect(o.versleuteld).toBeUndefined()
  })
})

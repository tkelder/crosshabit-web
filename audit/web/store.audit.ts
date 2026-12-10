import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryStore, STORE_KEY, BrowserStore, Json, type KeyValueStore } from '../../src/core/store'
import { Db, ALL_DAYS } from '../../src/core/model'
import { Calendar } from '../../src/core/calendar'
import { isEnvelopeText } from '../../src/core/crypto'

beforeEach(() => { vi.resetModules() })
async function freshAppStore() { return (await import('../../src/state')).AppStore }

// 5.8: AUD-003 en AUD-006 zijn opgelost. Deze tests leggen nu het herstelde gedrag vast (voorheen: stil overschreven / stil mislukt).
describe('H-W1: onleesbare of onbekende opslag (opgelost in 5.8)', () => {
  it('kapotte JSON → eerst als reservekopie bewaard en gemeld, dan pas nieuwe inhoud', async () => {
    const kv = new MemoryStore(); const kapot = '{"app":"habit-tracker","versie":2,"habits":[{"id":"x","name":"MIJN HABIT"'
    kv.set(STORE_KEY, kapot)
    const AppStore = await freshAppStore(); AppStore.init(kv, 'nl')
    const r = AppStore.rescue
    console.log('AUDIT H-W1 kapot: melding =', r?.problem, '| reservekopie bewaard =', r != null && kv.get(r.key) === kapot)
    expect(r?.problem).toBe('corrupt'); expect(r!.kept).toBe(true); expect(kv.get(r!.key)).toBe(kapot)
  })
  it('nieuwere versie → reservekopie en melding "nieuwere versie"', async () => {
    const kv = new MemoryStore(); const nieuw = JSON.stringify({ app: 'habit-tracker', versie: 3, habits: [{ id: 'x', name: 'MIJN HABIT' }] }); kv.set(STORE_KEY, nieuw)
    const AppStore = await freshAppStore(); AppStore.init(kv, 'nl')
    const r = AppStore.rescue
    console.log('AUDIT H-W1 versie 3: melding =', r?.problem, '| reservekopie bevat eigen habit =', r != null && (kv.get(r.key) ?? '').includes('MIJN HABIT'))
    expect(r?.problem).toBe('newer'); expect(kv.get(r!.key)).toBe(nieuw)
  })
})

describe('H-W2: volle localStorage (opgelost in 5.8)', () => {
  it('QuotaExceededError → melding met de vraag om te exporteren', async () => {
    const backing = new Map<string, string>(); let quota = false; let geworpen = 0
    const ls = { getItem: (k: string) => backing.get(k) ?? null, setItem: (k: string, v: string) => { if (quota) { geworpen++; const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e } backing.set(k, v) },
      removeItem: (k: string) => { backing.delete(k) } }
    vi.stubGlobal('localStorage', ls)
    const mod = await import('../../src/state'); const AppStore = mod.AppStore
    let gemeld = 0; mod.setSaveFailedHandler(() => { gemeld++ })
    AppStore.init(new BrowserStore(), 'nl')
    quota = true
    AppStore.dbRaw.createHabit('NA VOL', null, ALL_DAYS, null); expect(() => AppStore.commit()).not.toThrow()
    console.log('AUDIT H-W2: setItem gooide', geworpen, 'keer; melding getoond =', gemeld)
    expect(gemeld).toBe(1)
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

describe('H-E en export (5.8: versleutelde export)', () => {
  it('versleutelde envelop wordt herkend (niet als gewone import gelezen); gewone export bevat tijdstempel', () => {
    const env = { app: 'habit-tracker', formaat: 1, versleuteld: true, kdf: 'PBKDF2-SHA256', iteraties: 600000, zout: 'AAAAAAAAAAAAAAAAAAAAAA==', iv: 'AAAAAAAAAAAAAAAA', data: 'AAAA' }
    expect(Json.parseImport(JSON.stringify(env))).toBeNull(); expect(isEnvelopeText(JSON.stringify(env))).toBe(true)
    const o = JSON.parse(Json.exportText(Db.seeded('nl')))
    console.log('AUDIT export: velden =', Object.keys(o).join(','), '| versleuteld =', o.versleuteld ?? false, '| geexporteerd =', o.geexporteerd)
    expect(o.versleuteld).toBeUndefined()
  })
})

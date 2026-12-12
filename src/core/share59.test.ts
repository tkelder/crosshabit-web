/* 5.9: opruimen per leeftijd (7.2) en eigen personen delen (7b), met de verplichte momentopname-test. */
import { describe, expect, test } from 'vitest'
import { Db, Line } from './model'
import { Json } from './store'
import { cleanStats, runCleanup } from './cleanup'
import { applyImport, exportPersons, exportPersonsText, ownCounts, parsePersonsFile, planImport, personNameKey } from './persons-share'

const T = '2026-12-10'

function withChecks(): Db {
  const d = Db.seeded('nl'); const h = d.library()[0]
  for (const date of ['2026-12-09', '2026-11-20', '2026-10-01', '2026-08-01', '2026-03-05']) d.toggleCheck(h.id, date)
  return d
}

describe('opruimen per leeftijd (7.2)', () => {
  test('aantallen per keuze en oudste datum', () => {
    const s = cleanStats(withChecks(), 'checks', T)
    expect(s.total).toBe(5); expect(s.oldest).toBe('2026-03-05')
    expect(s.counts).toEqual({ d30: 3, d90: 2, all: 5 })
  })
  test('uitvoeren verwijdert precies het getoonde aantal', () => {
    const d = withChecks()
    expect(runCleanup(d, 'checks', 'd90', T)).toBe(2)
    expect(cleanStats(d, 'checks', T).total).toBe(3)
  })
  test('to-do\'s: alleen afgeronde, open blijven staan', () => {
    const d = Db.seeded('nl')
    const a = d.addTask('Oud', '2026-01-01')!; a.done = true; a.doneOn = '2026-01-02'
    const b = d.addTask('Recent', '2026-12-08')!; b.done = true; b.doneOn = '2026-12-08'
    d.addTask('Open', '2026-01-01')
    const s = cleanStats(d, 'tasks', T)
    expect(s.counts).toEqual({ d30: 1, d90: 1, all: 2 })
    expect(runCleanup(d, 'tasks', 'all', T)).toBe(2)
    expect(d.tasks.map(t => t.text)).toEqual(['Open'])
  })
  test('niets om op te ruimen', () => {
    const s = cleanStats(Db.seeded('nl'), 'checks', T)
    expect(s).toEqual({ total: 0, oldest: null, counts: { d30: 0, d90: 0, all: 0 } })
  })
})

/** Db met een eigen persoon (met een bibliotheekhabit en een eigen habit) en een bewerkte standaardpersoon. */
function source(): Db {
  const d = Db.seeded('nl')
  const p = d.addPerson('Mijn coach', [new Line('07:00', 'Ochtendrun')])
  p.customAbout = 'Trainer, sinds 2026'; p.customEmoji = '🏃'
  const h = d.addHabitForPerson(p.id, 'Hardlopen', null)!; h.times = ['07:00']; h.days = new Set([1, 3, 5]); h.goal = 'Fit blijven'
  d.linkHabit(p.id, d.library()[0].id)
  // standaardpersoon aangepast: gaat toch niet mee
  d.persons.find(x => x.key != null)!.customAbout = 'Aangepast'
  return d
}

describe('personen exporteren (7b)', () => {
  test('alleen eigen personen, vaste velden, geen afvinkingen of instellingen', () => {
    const d = source(); d.toggleCheck(d.library()[0].id, T)
    const f = exportPersons(d, new Date('2026-12-10T21:45:00.123Z'))
    expect(f.app).toBe('habit-tracker'); expect(f.soort).toBe('personen'); expect(f.versie).toBe(1)
    expect(f.geexporteerd).toBe('2026-12-10T21:45:00Z')
    expect(f.persons.map(p => p.name)).toEqual(['Mijn coach'])
    const p = f.persons[0]
    expect(Object.keys(p).sort()).toEqual(['about', 'emoji', 'habits', 'lines', 'name'])
    expect(p).toMatchObject({ emoji: '🏃', about: 'Trainer, sinds 2026', lines: [{ time: '07:00', text: 'Ochtendrun' }] })
    expect(p.habits[0]).toEqual({ name: 'Hardlopen', time: '07:00', days: [1, 3, 5], goal: 'Fit blijven' })
    for (const h of p.habits) expect(Object.keys(h).sort()).toEqual(['days', 'goal', 'name', 'time'])
    const text = exportPersonsText(d)
    for (const w of ['checks', 'archive', 'settings', 'folders', 'categories', 'folderId', '"id"']) expect(text).not.toContain(w)
  })
  test('telling voor de kaart', () => {
    expect(ownCounts(source())).toEqual({ persons: 1, habits: 2 })
    expect(ownCounts(Db.seeded('nl'))).toEqual({ persons: 0, habits: 0 })
  })
})

describe('personen importeren (7b)', () => {
  const file = () => exportPersonsText(source())

  test('herkent een volledige back-up en kapotte bestanden', () => {
    expect(parsePersonsFile(Json.exportText(Db.seeded('nl')))).toEqual({ ok: false, error: 'not_persons' })
    expect(parsePersonsFile('{"v":1,"salt":"x"}')).toEqual({ ok: false, error: 'not_persons' })
    expect(parsePersonsFile('{kapot')).toEqual({ ok: false, error: 'bad_file' })
    expect(parsePersonsFile('{"app":"habit-tracker","soort":"personen","versie":2,"persons":[]}')).toEqual({ ok: false, error: 'bad_file' })
    expect(parsePersonsFile('{"app":"habit-tracker","soort":"personen","versie":1,"persons":[{"name":""}]}')).toEqual({ ok: false, error: 'bad_file' })
    expect(parsePersonsFile('{"app":"habit-tracker","soort":"personen","versie":1,"persons":[{"name":"A","habits":[{"name":"x","time":"25:00"}]}]}').ok).toBe(false)
  })

  test('naamvergelijking: NFC, hoofdletters en spaties tellen niet', () => {
    expect(personNameKey('Mijn  Coach')).toBe(personNameKey('mijncoach'))
    expect(personNameKey('Rene\u0301')).toBe(personNameKey('Ren\u00e9'))
  })

  test('overzicht vooraf verandert niets; zelfde naam of sleutel wordt overgeslagen', () => {
    const d = Db.seeded('nl'); const before = JSON.stringify(Json.writeV2(d))
    const r = parsePersonsFile(file()); if (!r.ok) throw new Error(r.error)
    const std = d.persons.find(p => p.key != null)!
    r.file.persons.push({ name: '  ' + std.name('nl').toUpperCase() + ' ', emoji: '', about: '', lines: [], habits: [] })
    r.file.persons.push({ name: 'Andere naam', emoji: '', about: '', lines: [], habits: [], key: std.key })
    r.file.persons.push({ name: 'mijn coach', emoji: '', about: '', lines: [], habits: [] })        // dubbel in het bestand
    const plan = planImport(d, r.file)
    expect(plan.fresh.map(p => p.name)).toEqual(['Mijn coach'])
    expect(plan.skipped.length).toBe(3)
    expect(JSON.stringify(Json.writeV2(d))).toBe(before)
  })

  test('momentopname: bestaande items veld voor veld ongewijzigd, alleen nieuwe erbij', () => {
    const d = Db.seeded('nl')
    // eigen inhoud bij de ontvanger: afvinkingen, een eigen persoon, een bewerkte habit, een taak
    const lib = d.library()[0]; d.toggleCheck(lib.id, T); lib.times = ['06:30']
    const hard = d.createHabit('Hardlopen', '18:00', new Set([2, 4]), null); hard.goal = 'Eigen doel'
    d.addPerson('Oma', [new Line('09:00', 'Koffie')]); d.addTask('Taak', T)
    const before = Json.writeV2(d) as Record<string, unknown[]>
    const r = parsePersonsFile(file()); if (!r.ok) throw new Error(r.error)
    expect(applyImport(d, r.file)).toBe(1)
    const after = Json.writeV2(d) as Record<string, unknown[]>
    for (const k of Object.keys(before)) {
      if (k === 'habits' || k === 'persons') {
        // bestaande items: zelfde plek, zelfde velden en waarden; nieuwe alleen achteraan
        expect(after[k].slice(0, before[k].length)).toEqual(before[k])
      } else expect(after[k]).toEqual(before[k])
    }
    const coach = d.persons[d.persons.length - 1]
    expect(coach.name('nl')).toBe('Mijn coach'); expect(coach.emoji()).toBe('🏃'); expect(coach.about('nl')).toBe('Trainer, sinds 2026')
    const hs = coach.habitIds.map(id => d.habit(id)!)
    // "Hardlopen" bestaat al in de bibliotheek: gekoppeld (kopie van de eigen habit), niet aangepast
    const h = hs.find(x => x.name('nl') === 'Hardlopen')!
    expect(h.libraryHabitId).toBe(hard.id); expect(h.inLibrary).toBe(false)
    expect(hard.times).toEqual(['18:00']); expect([...hard.days]).toEqual([2, 4]); expect(hard.goal).toBe('Eigen doel')
    // nieuwe habits van de persoon staan niet in Habits en niet in de planning
    expect(hs.every(x => !x.inLibrary && !x.active)).toBe(true)
  })

  test('nieuwe habit krijgt tijd, dagen en doel uit het bestand', () => {
    const d = Db.seeded('nl')
    const r = parsePersonsFile(JSON.stringify({ app: 'habit-tracker', soort: 'personen', versie: 1, geexporteerd: '', persons: [
      { name: 'Nieuw', emoji: '', about: '', lines: [], habits: [{ name: 'Iets heel nieuws', time: '08:15', days: [6, 7], goal: 'Doel' }, { name: 'Zonder tijd', time: null, days: [] }] }] }))
    if (!r.ok) throw new Error(r.error)
    applyImport(d, r.file)
    const p = d.persons[d.persons.length - 1]
    const [a, b] = p.habitIds.map(id => d.habit(id)!)
    expect(a.times).toEqual(['08:15']); expect([...a.days]).toEqual([6, 7]); expect(a.goal).toBe('Doel')
    expect(b.times).toEqual([]); expect([...b.days]).toEqual([]); expect(b.goal).toBeNull()
  })

  test('import zonder iets nieuws verandert niets', () => {
    const d = source(); const before = JSON.stringify(Json.writeV2(d))
    const r = parsePersonsFile(exportPersonsText(d)); if (!r.ok) throw new Error(r.error)
    expect(applyImport(d, r.file)).toBe(0)
    expect(JSON.stringify(Json.writeV2(d))).toBe(before)
  })

  test('rondreis: export van de ontvanger bevat dezelfde persoon', () => {
    const d = Db.seeded('nl'); const r = parsePersonsFile(file()); if (!r.ok) throw new Error(r.error)
    applyImport(d, r.file)
    const again = exportPersons(d).persons
    expect(again.map(p => p.name)).toEqual(['Mijn coach'])
    expect(again[0].habits.find(h => h.name === 'Hardlopen')).toEqual({ name: 'Hardlopen', time: '07:00', days: [1, 3, 5], goal: 'Fit blijven' })
  })
})

describe('taken met een tijd zijn eenmalig (6)', () => {
  test('alleen op hun eigen dag, niet op volgende dagen of weken; open na die dag schuift hij door (G1)', () => {
    const d = Db.seeded('nl'); const t = d.addTask('Tandarts', '2026-12-10', '09:30')!
    expect(d.tasksOn('2026-12-10').map(x => x.id)).toEqual([t.id])
    for (const day of ['2026-12-11', '2026-12-17', '2027-01-10']) expect(d.tasksOn(day)).toEqual([])
    expect(d.rollTasks('2026-12-11')).toBe(1)
    expect(d.tasksOn('2026-12-11').map(x => x.id)).toEqual([t.id]); expect(d.tasks.length).toBe(1)
  })
})

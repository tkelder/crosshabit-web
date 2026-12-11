/* Port van LogicTest.kt: logica van weekdagen, categorieën, voortgang, planning, migratie, export/import. */
import { describe, expect, test } from 'vitest'
import {
  ALL, ALL_DAYS, BLOCKS, Check, Db, Habit, Line, NEW_FOLDER, PASTELS, TASK_MAX, checkKey, nightCarry, normTimes, slotEpoch, suggestNextTime, surnameKey,
} from './model'
import { Json } from './store'
import { I18n } from './i18n'
import { Planner, Runtime, cancelKey } from './planner'
import { HabitLinks, LibraryStatus } from './links'
import { MIN, SNOOZE, Days, dayKey, hmOf, zonedEpoch } from './dates'
import { STD_HABITS, STD_HABIT_BY_KEY, STD_PEOPLE, STD_SORT_KEYS, OLD_ICONS_54, STD_FOLDERS } from './content'
import { SpotSearch, personMatches } from './search'
import { Speech } from './speech'
import { DarkPal, LightPal, contrastRatio, parseHex, pastel } from './colors'

/* eslint-disable @typescript-eslint/no-explicit-any */
const Z = 'Europe/Amsterdam'
const MA = '2026-11-30', DI = '2026-12-01', WO = '2026-12-02', VR = '2026-12-04'
const at = (d: string, hm: string) => zonedEpoch(d, hm, Z)
const db = () => Db.seeded()
const set = (...n: number[]) => new Set(n)
const sorted = (s: Iterable<number>) => [...s].sort((a, b) => a - b)
const ids = (l: { id: string }[]) => l.map(x => x.id)
/** Zoals Json.readV2(Json.writeV2(d)) in Kotlin: via tekst, net als opslaan en opnieuw openen. */
const roundTrip = (o: any) => JSON.parse(JSON.stringify(o))

describe('weekdagen en Dag', () => {
  test('habitOpMaWoVr_alleenOpDieDagen', () => {
    const d = db(); const h = d.createHabit('Zwemmen', '08:00', set(1, 3, 5), null); d.setActive(h.id, true)
    expect(d.todayHabits(MA).some(x => x.id === h.id)).toBe(true); expect(d.todayHabits(DI).some(x => x.id === h.id)).toBe(false)
    expect(d.todayHabits(WO).some(x => x.id === h.id)).toBe(true); expect(d.todayHabits(VR).some(x => x.id === h.id)).toBe(true)
  })
  test('zelfGemaakt_eerstInactief_naPlusInVandaag', () => {
    const d = db(); const h = d.createHabit('Mediteren', null, ALL_DAYS, null)
    expect(h.active).toBe(false); expect(d.todayHabits(DI).every(x => x.id !== h.id)).toBe(true)
    d.setActive(h.id, true); expect(d.todayHabits(DI).some(x => x.id === h.id)).toBe(true)
    d.setActive(h.id, false); expect(d.todayHabits(DI).every(x => x.id !== h.id)).toBe(true); expect(d.habit(h.id)).toBeDefined()
  })
  test('vandaag_tijdenChronologisch_zonderTijdHoudtEigenPlek', () => {
    const d = db()
    const a = d.createHabit('A zonder', null, ALL_DAYS, null), b = d.createHabit('B 18:00', '18:00', ALL_DAYS, null)
    const c = d.createHabit('C 07:30', '07:30', ALL_DAYS, null), e = d.createHabit('E zonder', null, ALL_DAYS, null)
    ;[a, b, c, e].forEach(x => d.setActive(x.id, true))
    expect(d.todayHabits(DI).map(x => x.name('nl'))).toEqual(['A zonder', 'E zonder', 'C 07:30', 'B 18:00'])
    d.editHabit(e.id, 'E zonder', ['06:00'], ALL_DAYS, null, null)
    expect(d.todayParts(DI).untimed.map(s => s.habit.id)).toEqual([a.id]); expect(d.todayParts(DI).timed.map(s => s.time)).toEqual(['06:00', '07:30', '18:00'])
  })
  test('afvinken_perDatum_nieuweDagBegintLeeg_habitOngewijzigd', () => {
    const d = db(); const h = d.createHabit('Lezen', '20:00', ALL_DAYS, null); d.setActive(h.id, true)
    const before = h.copy()
    expect(d.toggleCheck(h.id, DI)).toBe(true); expect(d.isChecked(h.id, DI)).toBe(true); expect(d.isChecked(h.id, WO)).toBe(false)
    expect(h.time).toBe(before.time); expect(h.days).toEqual(before.days); expect(h.active).toBe(before.active)
    expect(d.toggleCheck(h.id, DI)).toBe(false); expect(d.isChecked(h.id, DI)).toBe(false)
  })
})

describe('categorieën', () => {
  test('categorieen_geenDubbeleNamen_nietHoofdlettergevoelig', () => {
    const d = db()
    expect(d.addCategory('werk')).toBeNull(); expect(d.addCategory('WORK')).toBeNull(); expect(d.addCategory('  ')).toBeNull()
    const s = d.addCategory('Sport'); expect(s).not.toBeNull(); expect(d.addCategory('sport')).toBeNull()
    expect(d.renameCategory(s!.id, 'Vakantie')).toBe(false); expect(d.renameCategory(s!.id, 'Beweging')).toBe(true)
  })
  test('hernoemen_werktOveralDoor_enBlijftInBeideTalen', () => {
    const d = db(); const werk = d.categories.find(c => c.key === 'work')!
    const h = d.createHabit('Mail', null, ALL_DAYS, werk.id)
    expect(d.categoryName(h.categoryId)).toBe('Werk'); d.settings.lang = 'en'; expect(d.categoryName(h.categoryId)).toBe('Work')
    d.renameCategory(werk.id, 'Kantoor'); expect(d.categoryName(h.categoryId)).toBe('Kantoor')
    d.settings.lang = 'nl'; expect(d.categoryName(h.categoryId)).toBe('Kantoor')
  })
  test('categorieVerwijderen_verplaatsenOfKoppelingWeg_momentopnameBlijft', () => {
    const d = db(); const sport = d.addCategory('Sport')!; const vrij = d.categories.find(c => c.key === 'leisure')!
    const h1 = d.createHabit('Rennen', null, ALL_DAYS, sport.id), h2 = d.createHabit('Fietsen', null, ALL_DAYS, sport.id)
    d.setActive(h1.id, true); d.toggleCheck(h1.id, DI)
    expect(d.categoryUsage(sport.id)).toBe(2)
    d.deleteCategory(sport.id, vrij.id)
    expect(h1.categoryId).toBe(vrij.id); expect(h2.categoryId).toBe(vrij.id); expect(d.habit(h1.id)).toBeDefined()
    expect(d.checks.get(checkKey(DI, h1.id, null))!.categoryName).toBe('Sport')
    const c2 = d.addCategory('Tijdelijk')!; h2.categoryId = c2.id; d.deleteCategory(c2.id, null)
    expect(h2.categoryId).toBeNull(); expect(d.habit(h2.id)).toBeDefined()
  })
})

describe('voortgang, undo en personen', () => {
  test('voortgang_perCategorie_opBasisVanGeplandeHabits', () => {
    const d = db(); const werk = d.categories.find(c => c.key === 'work')!.id, vrij = d.categories.find(c => c.key === 'leisure')!.id
    const a = d.createHabit('Mail', null, ALL_DAYS, werk), b = d.createHabit('Plannen', null, ALL_DAYS, werk)
    const c = d.createHabit('Wandelen', null, ALL_DAYS, vrij), notToday = d.createHabit('Zaterdag', null, set(6), werk)
    ;[a, b, c, notToday].forEach(x => d.setActive(x.id, true))
    d.toggleCheck(a.id, DI)
    expect(d.progress(DI)).toEqual([1, 3]); expect(d.progress(DI, werk)).toEqual([1, 2]); expect(d.progress(DI, vrij)).toEqual([0, 1])
  })
  test('verwijderenMetUndo_herstelt_ookPersoonskoppeling', () => {
    const d = db(); const p = d.persons[0]; const hid = p.habitIds[0]; const idx = d.habits.findIndex(h => h.id === hid)
    d.setActive(hid, true); d.toggleCheck(hid, DI); const tm = d.habit(hid)!.time
    const r = d.deleteHabit(hid)!
    expect(d.habit(hid)).toBeUndefined(); expect(p.habitIds.includes(hid)).toBe(false); expect(d.isChecked(hid, DI, tm)).toBe(true)
    d.undoDelete(r); expect(d.habits.findIndex(h => h.id === hid)).toBe(idx); expect(p.habitIds[0]).toBe(hid); expect(d.habit(hid)!.active).toBe(true)
  })
  test('habitBijPersoon_alleenBijPersoon_inactiefElkeDagGeenTijd', () => {
    const d = db(); const p = d.persons[2]; const werk = d.categories.find(c => c.key === 'work')!.id
    const h = d.addHabitForPerson(p.id, 'Brieven schrijven', werk)!
    expect(h.active).toBe(false)
    expect(h.inLibrary).toBe(false); expect(d.section(werk).every(x => x.id !== h.id)).toBe(true)
    expect(h.days).toEqual(new Set(ALL_DAYS)); expect(h.time).toBeNull(); expect(h.categoryId).toBe(werk)
    expect(d.habits.some(x => x.id === h.id)).toBe(true); expect(p.habitIds[p.habitIds.length - 1]).toBe(h.id); expect(d.todayHabits(DI).every(x => x.id !== h.id)).toBe(true)
    const x = d.addHabitForPerson(p.id, 'Zonder categorie', null)!; expect(p.habitIds.includes(x.id) && !x.inLibrary).toBe(true)
  })
  test('dagschemaAanpassen_raaktMeldingenEnVandaagNiet', () => {
    const d = db(); const h = d.createHabit('Lezen', '20:00', ALL_DAYS, null); d.setActive(h.id, true)
    const before = Planner.upcoming(d, at(DI, '00:00'), Z); const todayBefore = ids(d.todayHabits(DI))
    const p = d.persons[0]; d.editPerson(p.id, p.name('nl'), [new Line('06:00', 'Opstaan'), new Line('05:00', 'Eerder op')])
    expect(p.lines('nl').map(l => l.time)).toEqual(['05:00', '06:00'])
    expect(Planner.upcoming(d, at(DI, '00:00'), Z)).toEqual(before); expect(ids(d.todayHabits(DI))).toEqual(todayBefore)
  })
  test('personenEnHunHabitsHerordenen', () => {
    const d = db(); const first = d.persons[0].id; d.movePerson(0, 2); expect(d.persons[2].id).toBe(first)
    const p = d.persons[0]; const h0 = p.habitIds[0]; d.movePersonHabit(p.id, 0, 1); expect(p.habitIds[1]).toBe(h0)
  })
  test('taal_standaardVertaald_eigenNamenNiet', () => {
    const d = db(); const std = d.habits.find(h => h.key === 's03')!; const own = d.createHabit('Mijn ding', null, ALL_DAYS, null)
    expect(std.name('nl')).toBe('Lees een boek'); expect(std.name('en')).toBe('Read a book'); expect(own.name('en')).toBe('Mijn ding')
    expect(d.persons.find(p => p.key === 'franklin')!.name('en')).toBe('Benjamin Franklin')
    expect(d.persons.find(p => p.key === 'franklin')!.about('en').startsWith('Statesman')).toBe(true)
  })
})

const planDb = (): [Db, Habit] => { const d = db(); const h = d.createHabit('Lezen', '08:00', set(1, 3, 5), null); d.setActive(h.id, true); return [d, h] }

describe('planning (meldingen)', () => {
  test('meldingen_alleenActiefMetTijdOpWeekdagen', () => {
    const [d, h] = planDb(); const none = d.createHabit('Zonder tijd', null, ALL_DAYS, null); d.setActive(none.id, true)
    const inactive = d.createHabit('Inactief', '09:00', ALL_DAYS, null)
    const up = Planner.upcoming(d, at(MA, '00:00'), Z, 7)
    expect(up.map(x => x[1])).toEqual([at(MA, '08:00'), at(WO, '08:00'), at(VR, '08:00')])
    expect(up.every(x => x[0] === h.id)).toBe(true); expect(up.some(x => x[0] === none.id || x[0] === inactive.id)).toBe(false)
  })
  test('melding_opHetJuisteMoment_eenKeer_tijdWijzigenVerschuift', () => {
    const [d, h] = planDb(); const rt = new Runtime({ cursor: at(MA, '07:00') })
    expect(Planner.nextAt(d, rt, at(MA, '07:00'), Z)).toBe(at(MA, '08:00'))
    const due = Planner.due(d, rt, at(MA, '08:00'), Z); expect(due.length).toBe(1); expect(due[0].title).toBe('Lezen')
    expect(Planner.due(d, rt, at(MA, '08:01'), Z)).toEqual([])
    d.editHabit(h.id, 'Lezen', '09:30', set(1, 3, 5), null)
    expect(Planner.nextAt(d, rt, at(MA, '08:01'), Z)).toBe(at(MA, '09:30'))
  })
  test('melding_nietAlsAlAfgevinkt_nietAlsMin_wekomtTerugNaPlus', () => {
    const [d, h] = planDb(); const rt = new Runtime({ cursor: at(MA, '07:00') })
    d.toggleCheck(h.id, MA); expect(Planner.due(d, rt, at(MA, '08:00'), Z)).toEqual([])
    d.setActive(h.id, false); expect(Planner.nextAt(d, rt, at(MA, '09:00'), Z)).toBeNull()
    d.setActive(h.id, true); expect(Planner.nextAt(d, rt, at(MA, '09:00'), Z)).toBe(at(WO, '08:00'))
  })
  test('pauze_geenMeldingen_naPauzeGeenInhaal_standBlijft', () => {
    const [d] = planDb(); const rt = new Runtime({ cursor: at(MA, '07:00') })
    Planner.setPaused(d, rt, true, at(MA, '07:00'))
    expect(Planner.nextAt(d, rt, at(MA, '07:30'), Z)).toBeNull(); expect(Planner.due(d, rt, at(MA, '08:00'), Z)).toEqual([])
    Planner.setPaused(d, rt, false, at(MA, '08:10'))
    expect(Planner.due(d, rt, at(MA, '08:12'), Z)).toEqual([])
    expect(Planner.nextAt(d, rt, at(MA, '08:12'), Z)).toBe(at(WO, '08:00'))
    d.settings.paused = true; const reread = Json.readV2(roundTrip(Json.writeV2(d)))!; expect(reread.settings.paused).toBe(true)
  })
  test('teLateWekker_wordtNietIngehaald', () => {
    const [d] = planDb(); const rt = new Runtime({ cursor: at(MA, '07:00') })
    expect(Planner.due(d, rt, at(MA, '10:00'), Z)).toEqual([])
  })
  test('uitstellen_komtEenKeerTerug', () => {
    const [d, h] = planDb(); const rt = new Runtime({ cursor: at(MA, '07:00') })
    Planner.due(d, rt, at(MA, '08:00'), Z); Planner.snooze(rt, h.id, at(MA, '08:30'), null, Z, MA)
    expect(Planner.nextAt(d, rt, at(MA, '08:00'), Z)).toBe(at(MA, '08:30'))
    const due = Planner.due(d, rt, at(MA, '08:30'), Z); expect(due.length).toBe(1); expect(due[0].kind).toBe('snooze')
    expect(Planner.due(d, rt, at(MA, '08:31'), Z)).toEqual([])
  })
  test('melding_alleenDeNaamVanDeHabit_geenExtraTekst', () => {
    for (const lang of ['nl', 'en']) {
      const [d, h] = planDb(); d.settings.lang = lang; const rt = new Runtime({ cursor: at(MA, '07:00') })
      const due = Planner.due(d, rt, at(MA, '08:00'), Z); expect(due.length).toBe(1)
      expect(due[0].title).toBe(h.name(lang)); expect(due[0].body).toBe('')
      Planner.snooze(rt, h.id, at(MA, '09:00'), '08:00', Z, MA)
      const again = Planner.due(d, rt, at(MA, '09:00'), Z); expect(again.length).toBe(1); expect(again[0].title).toBe(h.name(lang)); expect(again[0].body).toBe('')
    }
  })
  test('dagtijd_alleenVoorDieDag_InspiratieBlijft_volgendeDagStandaard', () => {
    const [d, h] = planDb(); const rt = new Runtime({ cursor: at(MA, '07:00') })
    d.setDayTime(MA, h.id, '08:00', '09:30')
    expect(d.habit(h.id)!.times).toEqual(['08:00'])
    expect(Planner.shownTime(rt, MA, h.id, '08:00', d)).toBe('09:30')
    expect(Planner.shownTime(rt, WO, h.id, '08:00', d)).toBe('08:00')
    expect(Planner.nextAt(d, rt, at(MA, '07:30'), Z)).toBe(at(MA, '09:30'))
    expect(Planner.due(d, rt, at(MA, '08:00'), Z)).toEqual([])
    expect(Planner.due(d, rt, at(MA, '09:30'), Z).map(x => x.habitId)).toEqual([h.id])
    expect(Planner.due(d, rt, at(WO, '08:00'), Z).map(x => x.habitId)).toEqual([h.id])
    const back = Json.readV2(roundTrip(Json.writeV2(d)))!; expect(back.dayTime(MA, h.id, '08:00')).toBe('09:30'); expect(back.dayTime(WO, h.id, '08:00')).toBe('08:00')
    d.setDayTime(MA, h.id, '08:00', '08:00'); expect(d.dayTimes.size).toBe(0)
    d.setDayTime(MA, h.id, '08:00', '25:99'); expect(d.dayTimes.size).toBe(0)
  })
  test('dagtijd_kiezenNaUitstellen_eigenTijdWint', () => {
    const [d, h] = planDb(); const rt = new Runtime({ cursor: at(MA, '07:00') })
    Planner.due(d, rt, at(MA, '08:00'), Z); Planner.snooze(rt, h.id, at(MA, '09:00'), '08:00', Z, MA)
    d.setDayTime(MA, h.id, '08:00', '11:00'); Planner.clearSlot(rt, h.id, '08:00', MA)
    expect(Planner.shownTime(rt, MA, h.id, '08:00', d)).toBe('11:00'); expect(rt.snoozes.length).toBe(0)
    expect(Planner.due(d, rt, at(MA, '09:00'), Z)).toEqual([])
    expect(Planner.due(d, rt, at(MA, '11:00'), Z).map(x => x.habitId)).toEqual([h.id])
  })
  test('meldingen_perTijdstip', () => {
    const d = db(); const h = d.createHabit('Pil', '08:00', ALL_DAYS, null); h.times = ['08:00', '20:00']; d.setActive(h.id, true)
    const ups = Planner.upcoming(d, at(DI, '00:00'), Z, 1).map(x => x[1])
    expect(ups).toContain(at(DI, '08:00')); expect(ups).toContain(at(DI, '20:00'))
    d.toggleCheck(h.id, DI, '08:00')
    const ups2 = Planner.upcoming(d, at(DI, '00:00'), Z, 1).map(x => x[1])
    expect(ups2).not.toContain(at(DI, '08:00')); expect(ups2).toContain(at(DI, '20:00'))
  })
  test('uitstellen_tijdTijdelijkVerschoven_meldingKomt_volgendeDagWeerNormaal', () => {
    const [d, h] = planDb(); const rt = new Runtime({ cursor: at(MA, '07:00') })
    Planner.due(d, rt, at(MA, '08:00'), Z)
    Planner.snooze(rt, h.id, at(MA, '08:30'), '08:00', Z, MA)
    expect(Planner.shownTime(rt, MA, h.id, '08:00')).toBe('08:30'); expect(Planner.shownTime(rt, WO, h.id, '08:00')).toBe('08:00')
    const back = Json.readRuntime(JSON.stringify(Json.writeRuntime(rt))); expect(Planner.shownTime(back, MA, h.id, '08:00')).toBe('08:30')
    expect(Planner.nextAt(d, rt, at(MA, '08:01'), Z)).toBe(at(MA, '08:30'))
    const due = Planner.due(d, rt, at(MA, '08:32'), Z); expect(due.length).toBe(1); expect(due[0].kind).toBe('snooze'); expect(due[0].time).toBe('08:00')
    expect(Planner.shownTime(rt, MA, h.id, '08:00')).toBe('08:30')
    Planner.due(d, rt, at(WO, '07:00'), Z); expect(Planner.shownTime(rt, MA, h.id, '08:00')).toBe('08:00')
  })
  test('annuleer_restVanVandaagVoorDezeHabit_morgenNormaal_standaardtijdOngewijzigd', () => {
    const d = db(); const h = d.createHabit('Water', '08:00', ALL_DAYS, null); d.editHabit(h.id, 'Water', ['08:00', '12:00', '16:00'], ALL_DAYS, null, null); d.setActive(h.id, true)
    const o = d.createHabit('Ander', '13:00', ALL_DAYS, null); d.setActive(o.id, true)
    const rt = new Runtime({ cursor: at(DI, '07:00') })
    expect(Planner.due(d, rt, at(DI, '08:01'), Z).length).toBe(1)
    Planner.snooze(rt, h.id, at(DI, '09:01'), '08:00', Z, DI)
    Planner.cancelDay(rt, h.id, DI)
    expect(rt.snoozes.length).toBe(0)
    expect(Planner.nextAt(d, rt, at(DI, '08:02'), Z)).toBe(at(DI, '13:00'))
    expect(Planner.due(d, rt, at(DI, '12:01'), Z)).toEqual([])
    expect(Planner.due(d, rt, at(DI, '13:01'), Z).map(x => x.habitId)).toEqual([o.id])
    expect(Planner.due(d, rt, at(DI, '16:01'), Z)).toEqual([])
    expect(Planner.due(d, rt, at(WO, '08:01'), Z).map(x => x.habitId)).toEqual([h.id])
    expect(d.habit(h.id)!.times).toEqual(['08:00', '12:00', '16:00'])
    const r2 = new Runtime(); r2.cancelled.add(cancelKey(DI, h.id))
    const back = Json.readRuntime(JSON.stringify(Json.writeRuntime(r2))); expect(back.cancelled.has(cancelKey(DI, h.id))).toBe(true)
  })
  test('overEenUur_eenmaligZestigMinuten_tijdInInspiratieBlijft', () => {
    expect(SNOOZE).toBe(60 * MIN)
    const [d, h] = planDb(); const rt = new Runtime({ cursor: at(MA, '07:00') })
    Planner.due(d, rt, at(MA, '08:00'), Z); Planner.snooze(rt, h.id, at(MA, '08:00') + SNOOZE, '08:00', Z, MA)
    expect(Planner.shownTime(rt, MA, h.id, '08:00')).toBe('09:00'); expect(h.times).toEqual(['08:00'])
    const due = Planner.due(d, rt, at(MA, '09:01'), Z); expect(due.length).toBe(1); expect(due[0].kind).toBe('snooze')
  })
})

/* ---------- migratie en export/import ---------- */

const v1Habits = `[
  {"id":"h1","name":"Lezen","emoji":"📖","done":{"2026-11-29":1,"2026-11-30":1},"notif":{"mode":"daily","dailyTime":"21:15"}},
  {"id":"h2","name":"Stuur iemand een lief bericht","icon":"heart","done":{"2026-11-30":1},"notif":{"mode":"window","winStart":"10:00","winEnd":"12:00"}},
  {"id":"h3","name":"Wandelen","done":{},"notif":{"mode":"flexible","pref":"afternoon"}},
  {"id":"h4","name":"Stretchen","done":{},"notif":{"mode":"off"}},
  {"id":"h5","name":"Oud handmatig","done":{},"notif":{"mode":"manual"}}]`
const v1Notif = `{"version":1,"settings":{"enabled":true},"energy":{"2026-11-30":"high"},
  "log":{"2026-11-30":{"h1":{"status":"sent"}}},"sent":{"auto:x":1},"pause":{"active":false}}`

describe('migratie en export/import', () => {
  test('migratie_v1_nietsGaatVerloren', () => {
    const [d, rep] = Json.migrateV1(v1Habits, v1Notif)
    expect(rep.habits).toBe(5); expect(rep.checks).toBe(3); expect(rep.logDropped).toBe(true)
    const h1 = d.habit('h1')!; expect(h1.active).toBe(true); expect(h1.time).toBe('21:15'); expect(h1.days).toEqual(new Set(ALL_DAYS)); expect(h1.legacyEmoji).toBe('📖')
    expect(d.habit('h2')!.time).toBe('10:00'); expect(d.habit('h3')!.time).toBe('13:00'); expect(d.habit('h4')!.time).toBeNull(); expect(d.habit('h5')!.time).toBeNull()
    const h2 = d.habit('h2')!; expect(h2.key).toBeNull(); expect(h2.name('en')).toBe('Stuur iemand een lief bericht')
    expect(d.duplicateNames()).toContain('Stuur iemand een lief bericht')
    expect(d.isChecked('h1', '2026-11-29')).toBe(true); expect(d.isChecked('h2', '2026-11-30')).toBe(true)
    expect('energy' in (Json.writeV2(d).settings as any)).toBe(false)
    expect(d.todayHabits('2026-12-01').filter(h => h.id.startsWith('h') && h.id.length === 2).map(h => h.id).sort()).toEqual(['h1', 'h2', 'h3', 'h4', 'h5'])
    expect(new Set(Planner.upcoming(d, at(DI, '00:00'), Z, 1).map(x => x[0]))).toEqual(new Set(['h1', 'h2', 'h3']))
  })
  test('migratie_pauzeOfAllesUit_wordtPauze', () => {
    expect(Json.migrateV1(v1Habits, '{"version":1,"settings":{"enabled":false}}')[0].settings.paused).toBe(true)
    expect(Json.migrateV1(v1Habits, '{"version":1,"pause":{"active":true,"resume":"ask"}}')[0].settings.paused).toBe(true)
    expect(Json.migrateV1(v1Habits, v1Notif)[0].settings.paused).toBe(false)
  })
  test('exportImport_v2_volledig', () => {
    const d = db(); d.settings.lang = 'en'
    const c = d.addCategory('Sport')!; const h = d.createHabit('Rennen', '07:00', set(2, 4), c.id); d.setActive(h.id, true); d.toggleCheck(h.id, DI)
    const p = d.addPerson('Oma', [new Line('09:00', 'Koffie')]); d.addHabitForPerson(p.id, 'Breien', c.id)
    d.renameCategory(d.categories.find(x => x.key === 'work')!.id, 'Kantoor')
    const back = Json.parseImport(Json.exportText(d))!
    expect(back.settings.lang).toBe('en'); expect(back.categoryName(back.habit(h.id)!.categoryId)).toBe('Sport')
    expect(back.habit(h.id)!.time).toBe('07:00'); expect(back.habit(h.id)!.days).toEqual(set(2, 4)); expect(back.isChecked(h.id, DI)).toBe(true)
    expect(back.persons[0].name('nl')).toBe('Oma'); expect(back.persons[0].lines('nl').map(l => l.text)).toEqual(['Koffie'])
    expect(back.persons[0].habitIds.length).toBe(1); expect(back.categories.find(x => x.key === 'work')!.name('en')).toBe('Kantoor')
    expect(back.habits.length).toBe(d.habits.length)
  })
  test('oudeExport_nogImporteerbaar_ookMetLogboek', () => {
    const oldExport = JSON.stringify({ app: 'gewoontes', versie: 1, habits: JSON.parse(v1Habits), log: { x: 1 } })
    const d = Json.parseImport(oldExport)!; expect(d.habit('h1')!.time).toBe('21:15'); expect(d.isChecked('h1', '2026-11-29')).toBe(true)
    expect(Json.parseImport(v1Habits)).not.toBeNull(); expect(Json.parseImport('{"iets":1}')).toBeNull(); expect(Json.parseImport('geen json')).toBeNull()
  })
  test('maand_historieBlijftNaVerwijderen', () => {
    const d = db(); const h = d.createHabit('Lezen', null, ALL_DAYS, null); d.setActive(h.id, true)
    d.toggleCheck(h.id, '2026-12-01'); d.toggleCheck(h.id, '2026-12-03')
    d.deleteHabit(h.id)
    const rows = d.month('2026-12-01').filter(r => r.habitId === h.id); expect(rows.length).toBe(1)
    expect(rows[0].name).toBe('Lezen'); expect(rows[0].days).toEqual(set(1, 3))
  })
})

describe('bibliotheek, sorteren, personen', () => {
  test('boekjesPlus_maaktZelfstandigeKopieInHabits_metAanbevolenTijden', () => {
    const d = db(); const darwin = d.persons.find(p => p.key === 'darwin')!; const h = d.habit(darwin.habitIds[0])!
    expect(h.inLibrary).toBe(false); expect(d.library().every(x => x.id !== h.id)).toBe(true)
    expect(h.times).toEqual(['08:00']); expect(h.days).toEqual(ALL_DAYS)
    const c = HabitLinks.addToLibrary(d, h.id)!
    expect(c.id).not.toBe(h.id); expect(c.inLibrary).toBe(true); expect(h.inLibrary).toBe(false); expect(c.active).toBe(false)
    expect(c.times).toEqual(h.times); expect(c.days).toEqual(h.days); expect(c.name('nl')).toBe(h.name('nl'))
    expect(d.folderHabits(NEW_FOLDER)[0].id).toBe(c.id); expect(HabitLinks.libraryHabitOf(d, h.id)?.id).toBe(c.id)
    expect(HabitLinks.addToLibrary(d, h.id)!.id).toBe(c.id)
    d.editHabit(c.id, 'Diep werk', ['09:30'], set(1), null, null)
    expect(h.times).toEqual(['08:00']); expect(h.name('nl')).toBe(STD_HABIT_BY_KEY[h.key!].name.nl)
    d.editHabit(h.id, 'Blokken', ['07:00'], ALL_DAYS, null, null); expect(c.name('nl')).toBe('Diep werk'); expect(c.times).toEqual(['09:30'])
    const r = d.deleteHabit(h.id)!; expect(d.habit(c.id)).toBeDefined(); expect(c.inLibrary).toBe(true); expect(darwin.habitIds.includes(h.id)).toBe(false)
    d.undoDelete(r); expect(darwin.habitIds.includes(h.id)).toBe(true)
    d.deleteHabit(c.id); expect(d.habit(h.id)).toBeDefined(); expect(darwin.habitIds.includes(h.id)).toBe(true); expect(HabitLinks.libraryHabitOf(d, h.id)).toBeUndefined()
  })
  test('habitKiezenVanuitPersoon_eigenKopie_HabitsOnveranderd', () => {
    const d = db(); const darwin = d.persons.find(p => p.key === 'darwin')!
    const inMap = d.library().find(h => h.folderId !== NEW_FOLDER)!; const lib = ids(d.library()); const folder = inMap.folderId
    const k = HabitLinks.addToPerson(d, darwin.id, inMap.id)!
    expect(k.id).not.toBe(inMap.id); expect(k.inLibrary).toBe(false); expect(darwin.habitIds[darwin.habitIds.length - 1]).toBe(k.id); expect(k.name('nl')).toBe(inMap.name('nl'))
    expect(ids(d.library())).toEqual(lib); expect(inMap.folderId).toBe(folder)
    expect(d.personHasName(darwin.id, inMap.name('nl'))).toBe(true)
    d.deleteHabit(k.id); expect(d.habit(inMap.id)).toBeDefined()
  })
  test('migratie49_gedeeldeHabitWordtTweeZelfstandigeHabits', () => {
    const d = db(); const darwin = d.persons.find(p => p.key === 'darwin')!; const h = d.habit(darwin.habitIds[0])!
    h.inLibrary = true; h.active = true; h.source = `person:${darwin.id}`; d.toggleCheck(h.id, DI)
    const eigen = HabitLinks.addToPerson(d, darwin.id, d.library()[0].id)!; eigen.inLibrary = true
    d.settings.personCopies = false; d.addMissingDefaults()
    expect(d.settings.personCopies).toBe(true)
    expect(h.inLibrary && h.active && d.isChecked(h.id, DI)).toBe(true); expect(h.source).toBe('own')
    const pc = d.habit(darwin.habitIds[0])!
    expect(pc.id).not.toBe(h.id); expect(pc.inLibrary).toBe(false); expect(pc.active).toBe(false); expect(h.origin).toBe(pc.id); expect(pc.name('nl')).toBe(h.name('nl'))
    expect(darwin.habitIds.includes(eigen.id)).toBe(false)
    expect(darwin.habitIds.filter(id => d.habit(id)?.inLibrary === false && [h.name('nl'), eigen.name('nl')].includes(d.habit(id)!.name('nl'))).length).toBe(2)
    const back = Json.parseImport(Json.exportText(d))!; const bd = back.persons.find(p => p.key === 'darwin')!
    expect(bd.habitIds.includes(h.id)).toBe(false); expect(bd.habitIds.includes(pc.id)).toBe(true); expect(back.settings.personCopies).toBe(true)
    const n = back.habits.length; back.addMissingDefaults(); expect(back.habits.length).toBe(n)
  })
  test('aanbevolenTijden_bijBekendePersonen', () => {
    const d = db()
    const of = (person: string, key: string) => d.persons.find(p => p.key === person)!.habitIds.map(id => d.habit(id)!).find(h => h.key === key)!
    // 12-2026: alleen historisch onderbouwde dagen en tijden; de rest heeft geen dagen en geen tijd
    expect(of('beethoven', 'p.beethoven.1').times).toEqual([]); expect(of('beethoven', 'p.beethoven.1').days).toEqual(set())
    expect(of('beethoven', 'p.beethoven.4').times).toEqual(['05:00']); expect(of('beethoven', 'p.beethoven.4').days).toEqual(set())
    expect(of('vangogh', 'p.vangogh.2').days).toEqual(set()); expect(of('monet', 'p.monet.3').times).toEqual([])
    expect(of('monet', 'p.monet.1').days).toEqual(ALL_DAYS); expect(of('monet', 'p.monet.1').times).toEqual([])
    expect(of('gandhi', 'p.gandhi.3').days).toEqual(set(1)); expect(of('babbage', 'p.babbage.3').days).toEqual(set(6))
    expect(of('kafka', 'p.kafka.3').times).toEqual(['22:30']); expect(of('kafka', 'p.kafka.3').days).toEqual(set())
    expect(of('darwin', 'p.darwin.3').times).toEqual(['15:00']); expect(of('darwin', 'p.darwin.3').days).toEqual(ALL_DAYS)
    expect(d.library().find(h => h.key === 's06')!.times).toEqual([])
    expect(d.persons.filter(p => p.key != null).every(p => p.habitIds.every(id => d.habit(id)?.inLibrary === false))).toBe(true)
    const oud = db(); const h = oud.habit(oud.persons.find(p => p.key === 'kant')!.habitIds[0])!; h.times = ['06:30']; oud.settings.personCopies = false; oud.addMissingDefaults()
    expect(h.times).toEqual(['06:30'])
  })
  test('opnieuwInspreken_vorigResultaatVerdwijnt', () => {
    expect(Speech.beforeRedictate('Wandelen', '', 'Wandelen')).toBe('')
    expect(Speech.beforeRedictate('Elke dag wandelen', 'Elke dag', 'Elke dag wandelen')).toBe('Elke dag')
    expect(Speech.beforeRedictate('Wandelen in het bos', '', 'Wandelen')).toBe('Wandelen in het bos')
    expect(Speech.beforeRedictate('Lezen', null, null)).toBe('Lezen')
  })
  test('daliEnKafka_metDagschemaEnHabits_powernap', () => {
    const d = db()
    for (const [k, n] of [['dali', 13], ['kafka', 3]] as const) {
      const pr = d.persons.find(p => p.key === k)!; expect(pr.habitIds.length).toBe(n)
      expect(pr.habitIds.every(id => d.habit(id)?.inLibrary === false)).toBe(true)
    }
    // 12-2026: Dalí heeft geen betrouwbaar vast schema meer (geen dagschema met tijden); Kafka wel
    expect(d.persons.find(p => p.key === 'dali')!.lines('nl')).toEqual([]); expect(d.persons.find(p => p.key === 'kafka')!.lines('nl').length).toBeGreaterThanOrEqual(5)
    expect(d.persons.find(p => p.key === 'dali')!.name('nl')).toBe('Salvador Dalí')
    expect(d.habits.find(h => h.key === 's06')!.name('nl')).toBe('Doe een powernap')
    const oud = db(); oud.persons = oud.persons.filter(p => p.key !== 'dali' && p.key !== 'kafka'); oud.addMissingDefaults()
    expect(oud.persons.filter(p => p.key === 'dali' || p.key === 'kafka').length).toBe(2)
  })
  test('bestaandeHabitKoppelen_wordtEigenKopie', () => {
    const d = db(); const h = d.createHabit('Wandelen', null, ALL_DAYS, null); const n = d.habits.length
    const a = d.persons[0], b = d.persons[1]
    expect(d.linkHabit(a.id, h.id)).toBe(true); expect(d.linkHabit(b.id, h.id)).toBe(true)
    expect(d.habits.length).toBe(n + 2); expect(a.habitIds.includes(h.id)).toBe(false)
    d.editHabit(h.id, 'Wandelen', '07:00', ALL_DAYS, null); expect(d.habit(b.habitIds[b.habitIds.length - 1])!.time).toBeNull()
  })
  test('sorteren_binnenCategorie_raaktRestNiet', () => {
    const d = db(); const werk = d.categories.find(c => c.key === 'work')!.id
    const before = ids(d.section(werk)); const other = ids(d.section(d.categories.find(c => c.key === 'holiday')!.id))
    d.moveWithin(before, 0, 2)
    expect(ids(d.section(werk))).toEqual([before[1], before[2], before[0], ...before.slice(3)])
    expect(ids(d.section(d.categories.find(c => c.key === 'holiday')!.id))).toEqual(other)
    expect(d.section(werk).every(h => h.categoryId === werk)).toBe(true)
  })
  test('categoriseren_naarAndereCategorie_komtOnderaan', () => {
    const d = db(); const werk = d.categories.find(c => c.key === 'work')!.id
    const h = d.createHabit('Mediteren', null, ALL_DAYS, null); expect(d.section(null).some(x => x.id === h.id)).toBe(true)
    d.setHabitCategory(h.id, werk)
    expect(h.categoryId).toBe(werk); expect(d.section(werk)[d.section(werk).length - 1].id).toBe(h.id); expect(d.section(null).every(x => x.id !== h.id)).toBe(true)
  })
  test('categorieenOrdenen_enVandaagPrioriteit', () => {
    const d = db(); const first = d.categories[0].id; d.moveCategory(0, 2); expect(d.categories[2].id).toBe(first)
    const a = d.createHabit('A', null, ALL_DAYS, null), b = d.createHabit('B', null, ALL_DAYS, null), c = d.createHabit('C', '07:00', ALL_DAYS, null)
    ;[a, b, c].forEach(x => d.setActive(x.id, true))
    const untimed = ids(d.todayHabits(DI).filter(h => h.time == null))
    d.moveWithin(untimed, untimed.indexOf(a.id), untimed.indexOf(b.id))
    expect(ids(d.todayHabits(DI)).filter(id => [a.id, b.id, c.id].includes(id))).toEqual([b.id, a.id, c.id])
  })
  test('persoonOpslaan_icoonDagschemaNieuweEnBestaandeHabits', () => {
    const d = db(); const bestaand = d.createHabit('Water drinken', null, ALL_DAYS, null); const n = d.habits.length
    const p = d.savePerson(null, 'Oma', '🌻', [new Line('10:00', 'Koffie'), new Line('08:00', 'Opstaan')], [bestaand.id], ['Breien'])
    expect(p.emoji()).toBe('🌻'); expect(p.lines('nl').map(l => l.time)).toEqual(['08:00', '10:00'])
    expect(d.habits.length).toBe(n + 2); expect(d.habit(p.habitIds[0])!.name('nl')).toBe('Water drinken'); expect(p.habitIds[0]).not.toBe(bestaand.id)
    const breien = d.habit(p.habitIds[1])!; expect(breien.inLibrary).toBe(false); expect(breien.active).toBe(false); expect(breien.categoryId).toBeNull()
    d.savePerson(p.id, 'Oma Jo', '🌻', [new Line('09:00', 'Thee')], [breien.id], [])
    expect(p.name('nl')).toBe('Oma Jo'); expect(p.habitIds).toEqual([breien.id]); expect(d.habit(bestaand.id)).toBeDefined()
  })
  test('data20_zonderInLibrary_wordtGoedIngelezen', () => {
    const d = db(); const json: any = roundTrip(Json.writeV2(d))
    for (const h of json.habits) delete h.inLibrary
    json.habits.find((h: any) => h.key === 'p.darwin.1').active = true
    const back = Json.readV2(json)!
    expect(back.habits.find(h => h.key === 'p.darwin.1')!.inLibrary).toBe(true); expect(back.habits.find(h => h.key === 'p.darwin.2')!.inLibrary).toBe(false)
    expect(back.habits.find(h => h.key === 's03')!.inLibrary).toBe(true)
  })
  test('rolVanPersoon_eigenRolBlijftInBeideTalen_standaardVertaaltMee', () => {
    const d = db(); const b = d.persons.find(p => p.key === 'beethoven')!
    expect(b.about('en')).toBe('Composer, 1770–1827')
    d.savePerson(b.id, b.name('nl'), null, b.lines('nl'), [...b.habitIds], [], 'Componist en pianist')
    expect(b.about('en')).toBe('Componist en pianist')
    d.savePerson(b.id, b.name('nl'), null, b.lines('nl'), [...b.habitIds], [], 'Componist, 1770–1827')
    expect(b.about('en')).toBe('Composer, 1770–1827')
    const oma = d.savePerson(null, 'Oma', '🌻', [], [], [], 'Breister'); expect(oma.about('nl')).toBe('Breister')
  })
})

describe('v3: mappen, prioriteit, koppelingen', () => {
  test('mappen_losVanCategorieen', () => {
    const d = db(); const werk = d.categories.find(c => c.key === 'work')!.id
    const h = d.createHabit('Mail', '08:00', ALL_DAYS, werk); const order = ids(d.habits)
    expect(d.addFolder('nieuw toegevoegd')).toBeNull(); expect(d.addFolder('Newly Added')).toBeNull(); expect(d.addFolder('  ')).toBeNull()
    const f = d.addFolder('Ochtend')!; expect(d.addFolder('ochtend')).toBeNull(); expect(d.addFolder('Werk')).not.toBeNull()
    d.setHabitFolder(h.id, f.id)
    expect(h.categoryId).toBe(werk); expect(ids(d.habits)).toEqual(order)
    d.editHabit(h.id, 'Mail', '08:00', ALL_DAYS, d.categories.find(c => c.key === 'leisure')!.id)
    expect(h.folderId).toBe(f.id); expect(ids(d.habits)).toEqual(order)
    expect(d.renameFolder(f.id, 'Ochtendroutine')).toBe(true); expect(d.renameFolder(NEW_FOLDER, 'x')).toBe(false)
    d.deleteFolder(f.id); expect(d.habit(h.id)).toBeDefined(); expect(h.folderId).toBe(NEW_FOLDER)
    expect(d.folders.some(x => x.system)).toBe(true); d.deleteFolder(NEW_FOLDER); expect(d.folders.some(x => x.system)).toBe(true)
  })
  test('mappen_veelEnHerordenen_filterWerktMee', () => {
    const d = db(); const start = d.userFolders().length; for (let i = 0; i < 40; i++) d.addFolder(`Map ${i}`)
    expect(d.userFolders().length).toBe(start + 40); expect(d.folders[0].id).toBe(NEW_FOLDER)
    const first = d.userFolders()[0].id; d.moveFolder(0, 5); expect(d.userFolders()[5].id).toBe(first); expect(d.folders[0].id).toBe(NEW_FOLDER)
    const f = d.addFolder('Leeg')!; const werk = d.categories.find(c => c.key === 'work')!.id
    const a = d.createHabit('A', null, ALL_DAYS, werk), b = d.createHabit('B', null, ALL_DAYS, null)
    d.setHabitFolder(a.id, f.id); d.setHabitFolder(b.id, f.id)
    expect(d.folderHabits(f.id).length).toBe(2); expect(ids(d.folderHabits(f.id, werk))).toEqual([a.id])
    expect(d.folderHabits(f.id, d.categories.find(c => c.key === 'holiday')!.id)).toEqual([])
  })
  test('vandaag_zonderTijdEenBlok_volgordeBewaard_gedeeldMetInspiratie', () => {
    const d = db(); const a = d.createHabit('A', null, ALL_DAYS, null), b = d.createHabit('B', '18:00', ALL_DAYS, null)
    const c = d.createHabit('C', '07:00', ALL_DAYS, null), e = d.createHabit('E', null, ALL_DAYS, null)
    ;[a, b, c, e].forEach(x => d.setActive(x.id, true))
    let parts = d.todayParts(DI)
    expect(parts.untimed.map(s => s.habit.id)).toEqual([a.id, e.id]); expect(parts.timed.map(s => s.habit.id)).toEqual([c.id, b.id])
    d.placeToday(a.id, null, e.id)
    parts = d.todayParts(DI); expect(parts.untimed.map(s => s.habit.id)).toEqual([e.id, a.id])
    expect(d.todayParts(VR).untimed.map(s => s.habit.id)).toEqual([e.id, a.id])
    const back = Json.readV2(roundTrip(Json.writeV2(d)))!; expect(back.todayParts(DI).untimed.map(s => s.habit.id)).toEqual([e.id, a.id])
    const snap = (h: Habit) => [h.times, sorted(h.days), h.categoryId, h.goal, h.active]
    const before = snap(d.habit(a.id)!)
    d.placeToday(a.id, e.id, null)
    expect(snap(d.habit(a.id)!)).toEqual(before)
    d.addTime(a.id, '12:00'); expect(d.todayParts(DI).timed.map(s => s.time)).toEqual(['07:00', '12:00', '18:00'])
  })
  test('migratie_zonderTijdOnderAlsEenTijdErVoorStond', () => {
    const d = db(); const a = d.createHabit('A', null, ALL_DAYS, null), c = d.createHabit('C', '07:00', ALL_DAYS, null), e = d.createHabit('E', null, ALL_DAYS, null)
    ;[a, c, e].forEach(x => d.setActive(x.id, true))
    const json: any = roundTrip(Json.writeV2(d)); delete json.settings.todayZones
    const back = Json.readV2(json)!; back.addMissingDefaults()
    expect(back.habit(a.id)!.below).toBe(false); expect(back.habit(e.id)!.below).toBe(true)
  })
  test('vandaag_drieTijden_drieRegels_zonderTijdErtussen', () => {
    const d = db(); const h = d.createHabit('Pil', null, ALL_DAYS, null), u = d.createHabit('Zonder', null, ALL_DAYS, null), k = d.createHabit('Koffie', '09:00', ALL_DAYS, null)
    d.editHabit(h.id, 'Pil', ['20:00', '08:00', '13:00'], ALL_DAYS, null, 'met water'); [h, u, k].forEach(x => d.setActive(x.id, true))
    expect(h.goal).toBe('met water')
    const slots = d.todaySlots(DI); expect(slots.filter(s => s.habit.id === h.id).length).toBe(3)
    expect(slots.map(s => s.time)).toEqual([null, '08:00', '09:00', '13:00', '20:00'])
    expect(d.todayParts(DI).timed.map(s => s.time)).toEqual(['08:00', '09:00', '13:00', '20:00'])
  })
  test('dagritmes_nieuweHabitBijPersoon_koppelenMaaktKopie', () => {
    const d = db(); const p = d.persons[0]; const bestaand = d.createHabit('Lezen', null, ALL_DAYS, null)
    const nieuw = d.addHabitForPerson(p.id, 'Brief schrijven', null)!
    expect(nieuw.folderId).toBe(NEW_FOLDER); expect(nieuw.active).toBe(false)
    const voor = bestaand.folderId; d.linkHabit(p.id, bestaand.id); expect(bestaand.folderId).toBe(voor); expect(bestaand.active).toBe(false)
    expect(p.habitIds.includes(bestaand.id)).toBe(false)
    const n = d.habits.length; d.savePerson(p.id, p.name('nl'), null, p.lines('nl'), [...p.habitIds], ['lezen']); expect(d.habits.length).toBe(n)
    expect(p.habitIds.filter(id => d.habit(id)?.name('nl') === 'Lezen').length).toBe(1)
    expect(d.findByName('LEZEN')).toBeDefined()
  })
  test('habitVerwijderen_inHabitsOfBijPersoon_raaktDeAnderNiet_undoHerstelt', () => {
    const d = db(); const h = d.createHabit('Wandelen', null, ALL_DAYS, null); const a = d.persons[0], b = d.persons[1]
    d.linkHabit(a.id, h.id); d.linkHabit(b.id, h.id); const ka = a.habitIds[a.habitIds.length - 1], kb = b.habitIds[b.habitIds.length - 1]
    expect(d.deleteHabit(h.id)).not.toBeNull(); expect(d.habit(ka)).toBeDefined(); expect(d.habit(kb)).toBeDefined()
    const r = d.deleteHabit(ka)!; expect(a.habitIds.includes(ka)).toBe(false); expect(b.habitIds.includes(kb)).toBe(true)
    d.undoDelete(r); expect(a.habitIds.includes(ka)).toBe(true)
    d.deletePerson(a.id); expect(d.habit(kb)).toBeDefined()
  })
  test('data22_zonderMappen_persoonsHabitsNaarNieuwToegevoegd_bronWordtKoppeling', () => {
    const d = db(); const p = d.persons[0]
    const h = d.addHabitForPerson(p.id, 'Brief schrijven', null)!; const own = d.createHabit('Eigen', null, ALL_DAYS, null)
    const json: any = roundTrip(Json.writeV2(d)); delete json.folders
    for (const x of json.habits) delete x.folder
    for (const x of json.persons) x.habits = []
    const back = Json.readV2(json)!; back.addMissingDefaults()
    expect(back.habit(h.id)!.folderId).toBe(NEW_FOLDER); expect(back.habit(own.id)!.folderId).toBe(NEW_FOLDER)
    expect(back.person(p.id)!.habitIds.includes(h.id)).toBe(true)
    expect(back.addPerson('Nieuw', []).emoji()).toBe('')
  })
  test('startmappen_eenmalig_eigenHabitsErbuiten_vertalen', () => {
    const d = db(); const rust = d.folders.find(f => f.key === 'rest')!
    expect(d.folderHabits(rust.id).some(h => h.key === 's03')).toBe(true); expect(rust.expanded).toBe(false)
    expect(rust.name('en')).toBe('Rest'); expect(d.addFolder('rust')).toBeNull(); expect(d.addFolder('Rest')).toBeNull()
    const own = d.createHabit('Eigen', null, ALL_DAYS, null); expect(own.folderId).toBe(NEW_FOLDER)
    d.deleteFolder(rust.id); d.addMissingDefaults(); expect(d.folders.every(f => f.key !== 'rest')).toBe(true)
    expect(d.habits.find(h => h.key === 's03')!.folderId).toBe(NEW_FOLDER)
  })
})

describe('3.1–3.9', () => {
  test('meerdereTijden_perTijdAfvinken_maandDeels', () => {
    const d = db(); const h = d.createHabit('Water', '08:00', ALL_DAYS, null); h.times = normTimes(['20:00', '08:00', '12:00', '08:00']); d.setActive(h.id, true)
    expect(h.times).toEqual(['08:00', '12:00', '20:00'])
    expect(d.todaySlots(DI, ALL).filter(s => s.habit.id === h.id).length).toBe(3)
    d.toggleCheck(h.id, DI, '12:00')
    expect(d.isChecked(h.id, DI, '12:00')).toBe(true); expect(d.isChecked(h.id, DI, '08:00')).toBe(false)
    let row = d.month(DI).find(r => r.habitId === h.id)!
    expect(row.partial.has(1)).toBe(true); expect(row.days.has(1)).toBe(false)
    d.toggleCheck(h.id, DI, '08:00'); d.toggleCheck(h.id, DI, '20:00')
    row = d.month(DI).find(r => r.habitId === h.id)!
    expect(row.days.has(1)).toBe(true); expect(row.partial.has(1)).toBe(false)
  })
  test('doelEnTijden_blijvenBewaard_oudeTijdEnAfvinkingWordenEersteTijd', () => {
    const d = db(); const h = d.createHabit('Lezen', '21:00', ALL_DAYS, null); h.goal = '10 bladzijden'; h.times = ['07:00', '21:00']
    d.toggleCheck(h.id, DI, '21:00')
    const back = Json.parseImport(Json.exportText(d))!
    expect(back.habit(h.id)!.goal).toBe('10 bladzijden'); expect(back.habit(h.id)!.times).toEqual(['07:00', '21:00'])
    expect(back.isChecked(h.id, DI, '21:00')).toBe(true); expect(back.isChecked(h.id, DI, '07:00')).toBe(false)
    const o: any = JSON.parse(Json.exportText(d)); const hj = o.habits.find((x: any) => x.id === h.id)
    delete hj.times; delete hj.goal; hj.time = '21:00'
    for (const c of o.checks) delete c.time
    const old = Json.parseImport(JSON.stringify(o))!
    expect(old.habit(h.id)!.times).toEqual(['21:00']); expect(old.habit(h.id)!.goal).toBeNull(); expect(old.isChecked(h.id, DI)).toBe(true)
  })
  test('categorieVerwijderen_habitsNaarGeenCategorie_undoHerstelt', () => {
    const d = db(); const c = d.addCategory('Tuin')!; const h = d.createHabit('Wieden', null, ALL_DAYS, c.id)
    const idx = d.categories.indexOf(c)
    const r = d.deleteCategory(c.id, null)!
    expect(d.category(c.id)).toBeUndefined(); expect(d.habit(h.id)!.categoryId).toBeNull(); expect(d.habit(h.id)).toBeDefined()
    d.undoDeleteCategory(r)
    expect(d.categories.findIndex(x => x.id === c.id)).toBe(idx); expect(d.habit(h.id)!.categoryId).toBe(c.id)
  })
  test('weergave_standaardAutomatisch_wordtBewaard', () => {
    const d = db(); expect(d.settings.theme).toBe('auto')
    d.settings.theme = 'dark'; expect(Json.parseImport(Json.exportText(d))!.settings.theme).toBe('dark')
  })
  test('spotlight_score_beginNaam_dan_woordbegin_dan_ergens', () => {
    const items: [string, string][] = [['1', 'Opruimen keuken'], ['2', 'Keuken opruimen'], ['3', 'Ontkeukenen'], ['4', 'Wandelen']]
    expect(SpotSearch.rank(items, 'keuken').map(h => h.id)).toEqual(['2', '1'])          // briefing 3: Ontkeukenen past niet (geen woordbegin)
    expect(new Set(SpotSearch.rank(items, 'OPR keu').map(h => h.id))).toEqual(new Set(['1', '2']))
    const f = SpotSearch.rank(items, 'keuken opr')[0]; expect(f.id === '2' && f.clear).toBe(true)
    expect(SpotSearch.rank(items, 'fiets')).toEqual([])
    const one = SpotSearch.rank([['1', 'Crème brûlée maken']], 'creme'); expect(one.map(h => h.id)).toEqual(['1'])
    const hit = SpotSearch.match('x', 'Water drinken', 'drink')!; expect(hit.ranges).toEqual([[6, 11]])
    expect(SpotSearch.match('x', 'Ontkeukenen', 'keuken')).toBeNull()
    expect(SpotSearch.rank(Array.from({ length: 50 }, (_, i) => [`${i + 1}`, `Habit ${i + 1}`] as [string, string]), 'habit').length).toBe(3)
  })
  test('dagritmes_nieuweHabit_alleenBijPersoon_kopieBovenaanOngesorteerd', () => {
    const d = db(); const p = d.addPerson('Oma', [])
    const eigen = d.createHabit('Eigen', null, ALL_DAYS, null); expect(eigen.folderId).toBe(NEW_FOLDER)
    const h = d.addHabitForPerson(p.id, 'Breien', null)!
    expect(p.habitIds.includes(h.id)).toBe(true); expect(h.active).toBe(false); expect(d.folderHabits(NEW_FOLDER).every(x => x.id !== h.id)).toBe(true)
    const c = HabitLinks.addToLibrary(d, h.id)!; expect(d.folderHabits(NEW_FOLDER)[0].id).toBe(c.id)
  })
  test('mappen_ongesorteerdAltijdBovenaan_nieuweHabitBovenaan_eruitHalenTerug', () => {
    const d = db(); const h = d.createInInspiration('Yoga', null, ALL_DAYS, null)
    expect(h.folderId).toBe(NEW_FOLDER); expect(d.folderHabits(NEW_FOLDER)[0].id).toBe(h.id)
    const f = d.addFolder('Ochtend')!; d.setHabitFolder(h.id, f.id); expect(h.folderId).toBe(f.id)
    d.setHabitFolder(h.id, null); expect(h.folderId).toBe(NEW_FOLDER)
    d.moveFolder(0, d.userFolders().length - 1)
    const back = Json.readV2(roundTrip(Json.writeV2(d)))!
    expect(back.folders[0].id).toBe(NEW_FOLDER); expect(back.habit(h.id)!.folderId).toBe(NEW_FOLDER)
    back.deleteFolder(NEW_FOLDER); expect(back.folders[0].id).toBe(NEW_FOLDER)
  })
  test('migratie_overigeHabitsNaarOngesorteerd', () => {
    const d = db(); const own = d.createHabit('Eigen', null, ALL_DAYS, null)
    const json: any = roundTrip(Json.writeV2(d))
    for (const o of json.habits) if (o.id === own.id) delete o.folder
    const back = Json.readV2(json)!; back.addMissingDefaults()
    expect(back.habit(own.id)!.folderId).toBe(NEW_FOLDER); expect(back.folders[0].id).toBe(NEW_FOLDER)
    expect(back.habits.filter(h => h.inLibrary).every(h => h.folderId != null)).toBe(true)
  })
  test('geluid_uitTeZetten_blijftBewaard', () => {
    const d = db(); expect(d.settings.sound).toBe(true)
    d.settings.sound = false; expect(Json.readV2(roundTrip(Json.writeV2(d)))!.settings.sound).toBe(false)
  })
  test('opslaanKnop_contrastMinstens45_inBeideThemas', () => {
    for (const p of [LightPal, DarkPal]) {
      expect(contrastRatio(p.onBtn, p.accBtn)).toBeGreaterThanOrEqual(4.5); expect(contrastRatio(p.disabledFg, p.disabledBg)).toBeGreaterThanOrEqual(4.5)
    }
  })
  test('dagkeuze_startdatum_afvinkenPerDag_afgevinktBlijftZichtbaar', () => {
    const d = db(); const h = d.createHabit('Lezen', '08:00', ALL_DAYS, null)
    d.setActive(h.id, true, DI); expect(h.startDate).toBe(DI)
    expect(d.todaySlots(MA).every(s => s.habit.id !== h.id)).toBe(true); expect(d.todaySlots(DI).some(s => s.habit.id === h.id)).toBe(true)
    d.toggleCheck(h.id, WO); expect(d.isChecked(h.id, WO)).toBe(true); expect(d.isChecked(h.id, DI)).toBe(false)
    d.setActive(h.id, false)
    expect(d.todaySlots(WO).filter(s => s.habit.id === h.id).map(s => s.habit.id)).toEqual([h.id])
    expect(d.todaySlots(VR).every(s => s.habit.id !== h.id)).toBe(true)
    const back = Json.readV2(roundTrip(Json.writeV2(d)))!; expect(back.habit(h.id)!.startDate).toBe(DI)
  })
  test('migratie_startdatumEersteAfvinking_standaardtekstWordtDoel_taalWisseltMee', () => {
    const d = db(); const h = d.createHabit('Lezen', null, ALL_DAYS, null); h.active = true; d.toggleCheck(h.id, DI)
    const s03 = d.habits.find(x => x.key === 's03')!; expect(s03.goal).toBe(STD_HABIT_BY_KEY.s03.hint.nl)
    const json: any = roundTrip(Json.writeV2(d)); delete json.settings.startDates; delete json.settings.goalsFromHints
    for (const x of json.habits) delete x.goal
    const back = Json.readV2(json)!; back.addMissingDefaults()
    expect(back.habit(h.id)!.startDate).toBe(DI); expect(back.habit(s03.id)!.goal).toBe(STD_HABIT_BY_KEY.s03.hint.nl)
    const w01 = back.habits.find(x => x.key === 'w01')!; w01.goal = 'Eigen doel'
    back.setLang('en'); expect(back.habit(s03.id)!.goal).toBe(I18n.table('en').c_a_few_pages_on_the_sofa); expect(w01.goal).toBe('Eigen doel')
  })
  test('dagLabel_vandaagGisterenMorgen_kortMetJaar', () => {
    expect(Days.label(WO, WO, 'nl')).toBe('Vandaag'); expect(Days.label(DI, WO, 'nl')).toBe('Gisteren'); expect(Days.label('2026-12-03', WO, 'nl')).toBe('Morgen')
    expect(Days.label(MA, WO, 'nl')).toBe('ma 30 nov'); expect(Days.label('2025-12-02', WO, 'nl')).toBe('di 2 dec 2025')
    expect(Days.label(MA, WO, 'en')).toBe('Mon 30 Nov'); expect(Days.long(MA, WO, 'nl')).toBe('30 november')
  })
  test('persoon_geenIcoon_bewaard', () => {
    const d = db(); const p = d.persons.find(x => x.key === 'darwin')!
    d.setPersonEmoji(p.id, null); expect(p.emoji()).toBe('')
    expect(Json.readV2(roundTrip(Json.writeV2(d)))!.person(p.id)!.emoji()).toBe('')
    d.setPersonEmoji(p.id, '🐢'); expect(p.customEmoji).toBeNull(); expect(p.emoji()).toBe('🐢')
  })
})

describe('4.0: taken en blokken', () => {
  test('taken_validatie_geenLeeg_geenDubbel_maxLengte_netjes', () => {
    const d = db()
    expect(d.addTask('   ', DI)).toBeNull(); expect(d.taskProblem(' \n ')).toBe('empty')
    const t1 = d.addTask('  Boodschappen\n doen  ', DI)!; expect(t1.text).toBe('Boodschappen doen')
    expect(d.taskProblem('boodschappen DOEN')).toBe('dup'); expect(d.addTask('Boodschappen doen', DI)).toBeNull()
    expect(d.taskProblem('x'.repeat(TASK_MAX + 1))).toBe('long'); expect(d.addTask('x'.repeat(TASK_MAX), DI)).not.toBeNull()
    expect(d.taskProblem('Boodschappen doen', t1.id)).toBeNull()
    expect(d.editTask(t1.id, 'Brood halen')).toBe(true); expect(d.task(t1.id)!.text).toBe('Brood halen')
    expect(d.editTask(t1.id, '  ')).toBe(false); expect(d.task(t1.id)!.text).toBe('Brood halen')
  })
  test('taken_afvinken_verwijderen_ongedaan_slepen', () => {
    const d = db(); const a = d.addTask('A', DI)!; const b = d.addTask('B', DI)!; const c = d.addTask('C', DI)!
    expect(d.toggleTask(b.id)).toBe(true); expect(d.task(b.id)!.done).toBe(true); expect(d.toggleTask(b.id)).toBe(false)
    const texts = () => d.activeTasks().map(t => t.text)
    d.moveTask(a.id, 2); expect(texts()).toEqual(['B', 'C', 'A'])
    d.moveTask(a.id, 0); expect(texts()).toEqual(['A', 'B', 'C'])
    d.moveTask(c.id, 1); expect(texts()).toEqual(['A', 'C', 'B'])
    const r = d.deleteTask(c.id)!; expect(texts()).toEqual(['A', 'B'])
    d.undoDeleteTask(r); expect(texts()).toEqual(['A', 'C', 'B'])
    expect(d.habits.every(h => !h.active)).toBe(true)
  })
  test('taken_nieuweDag_archiveert_idempotent_meerdereDagenDicht_geenDubbelen', () => {
    const d = db(); const a = d.addTask('Gedaan op maandag', MA)!; d.toggleTask(a.id); const b = d.addTask('Open op maandag', MA)!
    const c = d.addTask('Dinsdag', DI)!
    expect(d.archiveTasks(MA)).toBe(0)
    expect(d.archiveTasks(DI)).toBe(2); expect(ids(d.activeTasks())).toEqual([c.id])
    expect(d.archiveTasks(DI)).toBe(0)
    expect(d.archiveTasks(VR)).toBe(1)
    expect(d.activeTasks()).toEqual([]); expect(d.tasks.length).toBe(3)
    expect(d.archivedTasks().map(t => t.text)).toEqual(['Dinsdag', 'Gedaan op maandag', 'Open op maandag'])
    expect(d.task(a.id)!.done).toBe(true); expect(d.task(b.id)!.done).toBe(false)
    expect(d.archiveTasks(VR)).toBe(0)
  })
  test('taken_terugzetten_zelfdeRecord_onderaan_nietGedaan_morgenWeerArchief', () => {
    const d = db(); const a = d.addTask('Oud', MA)!; d.toggleTask(a.id); d.archiveTasks(DI)
    const n = d.addTask('Nieuw', DI)!
    d.reactivateTask(a.id, DI)
    expect(ids(d.activeTasks())).toEqual([n.id, a.id]); expect(d.archivedTasks()).toEqual([])
    const t = d.task(a.id)!; expect(t).toBe(a); expect(t.done).toBe(false); expect(t.day).toBe(DI); expect(d.tasks.length).toBe(2)
    expect(d.archiveTasks(WO)).toBe(2); expect(new Set(ids(d.archivedTasks()))).toEqual(new Set([a.id, n.id]))
    expect(d.activeTasks().filter(x => x.id === a.id).length).toBe(0)
  })
  test('taken_opslaan_enInklapstanden_blokvolgorde_blijvenBewaard', () => {
    const d = db(); const a = d.addTask('Bellen', MA)!; d.toggleTask(a.id); d.archiveTasks(DI); d.addTask('Mail', DI)
    d.settings.tasksOpen = false; d.settings.archiveOpen = true; d.setBlocks(['tasks', 'untimed', 'timed'])
    const json: any = roundTrip(Json.writeV2(d))
    json.tasks.push({ id: 'kapot', text: '', day: DI })
    const back = Json.readV2(json)!; back.addMissingDefaults()
    expect(back.activeTasks().map(t => t.text)).toEqual(['Mail']); expect(back.archivedTasks().map(t => t.text)).toEqual(['Bellen'])
    expect(back.archivedTasks()[0].done).toBe(true); expect(back.settings.tasksOpen).toBe(false); expect(back.settings.archiveOpen).toBe(true)
    expect(back.settings.blocks).toEqual(['tasks', 'untimed', 'timed', 'done'])     // 5.8: Gedaan komt erbij, onderaan
    expect(back.settings.taskSeq).toBe(d.settings.taskSeq)
    const fresh = db(); expect(fresh.settings.tasksOpen).toBe(true); expect(fresh.settings.archiveOpen).toBe(false); expect(fresh.settings.blocks).toEqual(BLOCKS)
  })
  test('blokken_slepen_onzichtbareBlokkenHoudenPlek_migratieUitBovenOnder', () => {
    const d = db()
    d.moveBlocks(['tasks', 'timed', 'untimed']); expect(d.settings.blocks).toEqual(['tasks', 'timed', 'untimed', 'done'])
    d.moveBlocks(['untimed', 'timed'])
    expect(d.settings.blocks).toEqual(['tasks', 'untimed', 'timed', 'done'])
    const o = db(); const a = o.createHabit('A', null, ALL_DAYS, null), c = o.createHabit('C', '07:00', ALL_DAYS, null); [a, c].forEach(x => o.setActive(x.id, true))
    const json: any = roundTrip(Json.writeV2(o)); delete json.settings.blocksSeeded; delete json.settings.blocks
    const r1 = Json.readV2(json)!; r1.addMissingDefaults(); expect(r1.settings.blocks).toEqual(['untimed', 'timed', 'tasks', 'done'])
    a.below = true; const json2: any = roundTrip(Json.writeV2(o)); delete json2.settings.blocksSeeded; delete json2.settings.blocks
    const r2 = Json.readV2(json2)!; r2.addMissingDefaults(); expect(r2.settings.blocks).toEqual(['timed', 'untimed', 'tasks', 'done'])
  })
})

describe('4.3–4.9', () => {
  test('mapkleur_alleenPastel_bewaard_habitVolgtMap_ongesorteerdNooit', () => {
    const d = db(); const f = d.addFolder('Ochtend')!; const h = d.createHabit('Lezen', null, ALL_DAYS, null); d.setHabitFolder(h.id, f.id)
    d.setFolderColor(f.id, 'd3ecd9'); expect(f.color).toBe('D3ECD9'); expect(d.habitColor(h)).toBe('D3ECD9')
    d.setFolderColor(f.id, 'FF0000'); expect(f.color).toBeNull()
    d.setFolderColor(NEW_FOLDER, PASTELS[0]); expect(d.folder(NEW_FOLDER)!.color).toBeNull()
    d.setFolderColor(f.id, PASTELS[2]); const back = Json.readV2(roundTrip(Json.writeV2(d)))!
    expect(back.folder(f.id)!.color).toBe(PASTELS[2]); expect(back.habitColor(back.habit(h.id)!)).toBe(PASTELS[2])
    d.setHabitFolder(h.id, null); expect(d.habitColor(h)).toBeNull()
  })
  test('pastels_negentien_duidelijkVerschillend_ookInDonker_leesbaar', () => {
    expect(PASTELS.length).toBe(19); expect(new Set(PASTELS).size).toBe(19)
    for (const x of ['F6D6DC', 'F8D0C8', 'FADCC6', 'F3E3C3', 'F7EBB5', 'E6F0B8', 'E3E7CC', 'D3ECD9', 'C9ECE6', 'CFE4F4', 'CDD6F4', 'D8D2F4', 'E0D6F2', 'F2D9EC', 'E4E1DC', 'EBD8C8', 'DCEBC5', 'C6E5DA', 'DCD8E6']) expect(PASTELS).toContain(x)
    expect(PASTELS).toEqual(['F8D0C8', 'FADCC6', 'EBD8C8', 'F3E3C3', 'F7EBB5', 'E3E7CC', 'E6F0B8', 'DCEBC5', 'D3ECD9', 'C6E5DA',
      'C9ECE6', 'CFE4F4', 'CDD6F4', 'D8D2F4', 'DCD8E6', 'E0D6F2', 'F2D9EC', 'F6D6DC', 'E4E1DC'])
    const dist = (a: string, b: string) => { const x = parseHex(a)!, y = parseHex(b)!; return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) }
    for (const pal of [LightPal, DarkPal]) {
      const cs = PASTELS.map(p => pastel(p, pal)!)
      cs.forEach(c => expect(contrastRatio(c, pal.ink)).toBeGreaterThanOrEqual(4.5))
      cs.forEach(c => expect(dist(c, pal.surface)).toBeGreaterThanOrEqual(0.08))
      let minPair = Infinity
      for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) minPair = Math.min(minPair, dist(cs[i], cs[j]))
      expect(minPair).toBeGreaterThanOrEqual(0.03)
    }
    expect(PASTELS.every(p => dist(pastel(p, DarkPal)!, DarkPal.surface) >= 0.15)).toBe(true)
  })
  test('nieuwePersoon_geenIcoon_smileyMetPlus', () => { expect(db().addPerson('Oma', []).emoji()).toBe('') })
  test('instellingen_groepenEnRegenboog_bewaard_standaardOpen', () => {
    const d = db(); expect(d.settings.timedOpen && d.settings.untimedOpen).toBe(true); expect(d.settings.rainbow).toBe(false)
    d.settings.timedOpen = false; d.settings.rainbow = true
    const back = Json.readV2(roundTrip(Json.writeV2(d)))!; expect(back.settings.timedOpen).toBe(false); expect(back.settings.untimedOpen).toBe(true); expect(back.settings.rainbow).toBe(true)
  })
  test('personenZoeken_naamEnOmschrijving_zonderAccenten', () => {
    const d = db(); const darwin = d.persons.find(p => p.key === 'darwin')!
    expect(personMatches(darwin, 'DARW', 'nl')).toBe(true); expect(personMatches(darwin, '', 'nl')).toBe(true); expect(personMatches(darwin, 'xyzzy', 'nl')).toBe(false)
    const pr = d.addPerson('Renée Été', []); expect(personMatches(pr, 'renee', 'nl')).toBe(true)
  })
  test('spraak_tekstWordtToegevoegd_nooitVervangen_maxLengte', () => {
    expect(Speech.append('', 'boodschappen doen', 60)).toBe('Boodschappen doen')
    expect(Speech.append('Brood en ', ' melk   halen ', 60)).toBe('Brood en melk halen')
    expect(Speech.append('Brood', '   ', 60)).toBe('Brood')
    expect(Speech.append('', 'boodschappen doen.', 60)).toBe('Boodschappen doen')
    expect(Speech.append('Brood en', 'melk. ', 60)).toBe('Brood en melk')
    expect(Speech.append('Brood', '.', 60)).toBe('Brood')
    expect(Speech.append('Een lange', 'tekst die te lang is', 10).length).toBe(10)
    expect(Speech.tag('nl')).toBe('nl-NL'); expect(Speech.tag('en')).toBe('en-GB')
    expect(Speech.message({ kind: 'cancelled' }, 'nl')).toBeNull(); expect(Speech.message({ kind: 'noMatch' }, 'nl')).not.toBeNull()
    expect(Speech.unavailable('nl')).toContain('niet beschikbaar')
  })
  test('achternaam_sorteersleutel', () => {
    expect(surnameKey('Albert Einstein')).toBe('Einstein Albert')
    expect(surnameKey('Vincent van Gogh')).toBe('Gogh Vincent')
    expect(surnameKey('Leonardo da Vinci')).toBe('Vinci Leonardo')
    expect(surnameKey('Martin Luther King Jr.')).toBe('King Martin Luther')
    expect(surnameKey('Oma')).toBe('Oma'); expect(surnameKey('  Socrates ')).toBe('Socrates')
  })
})

/* ---------- 5.5: migratie van een gevulde 5.4-dataset ---------- */

/** De gegevens zoals 5.4 ze opsloeg: "picked" en "libraryId", Icoongrootte/Tekstgrootte, zonder 5.5-velden. */
function as54(d: Db, picked: Record<string, string>, dayText: string): any {
  const o: any = roundTrip(Json.writeV2(d))
  for (const h of o.habits) { const p = picked[h.id]; if (p != null) { h.picked = p; delete h.libraryId } }
  for (const k of ['dayView', 'dayFont', 'introOpens', 'monthOrder', 'migrated55']) delete o.settings[k]
  o.settings.iconSize = 'small'; o.settings.dayText = dayText
  return o
}

describe('5.4–5.6', () => {
  test('migratie54_koppelingenOpId_nietsVerloren_idempotent', () => {
    const d = db()
    const oma = d.addPerson('Oma', [])
    const lezen = d.createHabit('Lezen', null, ALL_DAYS, null)
    const pLezen = HabitLinks.addToPerson(d, oma.id, lezen.id)!
    const blok = d.habits.find(h => h.key === 'p.darwin.1')!; const kopie = HabitLinks.addToLibrary(d, blok.id)!
    d.createHabit('Breien', null, ALL_DAYS, null); d.createHabit('Breien', null, set(1), null)
    const pBreien = d.addHabitForPerson(oma.id, 'Breien', null)!
    const f = d.addFolder('Buiten')!; d.setHabitFolder(lezen.id, f.id); d.toggleCheck(lezen.id, '2026-11-30')
    d.deletePerson(d.persons.find(p => p.key === 'kant')!.id)
    blok.customName = 'Mijn blokken'
    const oudKey = Object.keys(OLD_ICONS_54).find(k => d.habits.some(h => h.key === k))!
    const oud = d.habits.find(h => h.key === oudKey)!; oud.icon = OLD_ICONS_54[oudKey]
    const eigenKey = [...Object.keys(OLD_ICONS_54)].reverse().find(k => k !== oudKey && d.habits.some(h => h.key === k))!
    const eigen = d.habits.find(h => h.key === eigenKey)!; eigen.icon = '🦄'
    const nHabits = d.habits.length, nPersons = d.persons.length
    const json54 = as54(d, { [pLezen.id]: lezen.id }, 'small')

    const m = Json.readV2(json54)!; m.addMissingDefaults()
    expect(m.habits.length).toBe(nHabits); expect(m.persons.length).toBe(nPersons)
    expect(HabitLinks.libraryHabitOf(m, pLezen.id)!.id).toBe(lezen.id)
    expect(HabitLinks.libraryHabitOf(m, blok.id)!.id).toBe(kopie.id)
    expect(HabitLinks.libraryHabitOf(m, pBreien.id)).toBeUndefined()
    expect(HabitLinks.getLibraryStatus(m, pBreien.id)).toBe(LibraryStatus.NOT_IN_LIBRARY)
    expect(m.habit(lezen.id)!.folderId).toBe(f.id); expect(m.isChecked(lezen.id, '2026-11-30')).toBe(true)
    expect(m.persons.find(p => p.key === 'kant')).toBeUndefined(); expect(m.habit(blok.id)!.name('nl')).toBe('Mijn blokken')
    expect(m.habit(oud.id)!.icon).toBe(STD_HABIT_BY_KEY[oudKey].emoji)
    expect(m.habit(eigen.id)!.icon).toBe('🦄')
    expect(m.settings.dayView).toBe('compact'); expect(m.settings.dayFont).toBe('hand')
    expect(m.settings.introOpens).toBe(Db.INTRO_OPENS)
    expect(m.habits.every(h => h.pickedFrom == null)).toBe(true)
    const once = JSON.stringify(Json.writeV2(m))
    m.settings.migrated55 = false; m.addMissingDefaults(); expect(JSON.stringify(Json.writeV2(m))).toBe(once)
    const again = Json.readV2(JSON.parse(once))!; again.addMissingDefaults(); expect(JSON.stringify(Json.writeV2(again))).toBe(once)
    expect(Json.readV2(as54(d, {}, 'large'))!.settings.dayView).toBe('large')
  })
  test('standaardhabits_hebbenElkEenEigenIcoon', () => {
    const icons = STD_HABITS.map(s => s.emoji)
    expect(icons.every(i => i.trim() !== '')).toBe(true)
    expect(new Set(icons).size).toBe(icons.length)
    expect(Object.keys(OLD_ICONS_54).every(k => k in STD_HABIT_BY_KEY)).toBe(true); expect(Object.entries(OLD_ICONS_54).every(([k, v]) => STD_HABIT_BY_KEY[k].emoji !== v)).toBe(true)
    const d = db(); expect(d.habits.filter(h => h.key != null && h.key in STD_HABIT_BY_KEY).every(h => h.icon === STD_HABIT_BY_KEY[h.key!].emoji)).toBe(true)
  })
  test('personen55_achternaamSortKey_vastVoorBekendePersonen_heuristiekVoorEigen', () => {
    expect(new Set(Object.keys(STD_SORT_KEYS))).toEqual(new Set(STD_PEOPLE.map(p => p.key)))
    const d = db(); d.settings.personSort = 'az'
    d.addPerson('Jan de Vries', []); d.addPerson('Plato', []); d.addPerson('Martin Luther King Jr.', []); d.addPerson('oma', [])
    const names = d.sortedPersons().map(p => p.name('nl'))
    const pos = (n: string) => names.indexOf(n)
    expect(pos('Mahatma Gandhi') < pos('Vincent van Gogh') && pos('Vincent van Gogh') < pos('Franz Kafka')).toBe(true)
    expect(pos('Leonardo da Vinci') < pos('Jan de Vries') && pos('Nikola Tesla') < pos('Leonardo da Vinci')).toBe(true)
    expect(pos('Franz Kafka') < pos('Martin Luther King Jr.') && pos('Immanuel Kant') < pos('Martin Luther King Jr.')).toBe(true)
    expect(pos('oma') < pos('Plato') && pos('Claude Monet') < pos('oma')).toBe(true)
    expect(pos('Salvador Dalí')).toBe(pos('Roald Dahl') + 1)
    d.persons.find(p => p.key === 'einstein')!.customName = 'Albert Zweistein'
    expect([...d.sortedPersons()].reverse().find(p => p.name('nl').startsWith('Albert'))!.name('nl')).toBe('Albert Zweistein')
    expect(d.persons.find(p => p.key === 'einstein')!.sortKey('nl')).toBe('Zweistein Albert')
  })
  test('tijden56_voorstelNooitDubbel_twintigTijdenKunnen', () => {
    const l = ['15:00']
    for (let i = 0; i < 24; i++) { l.push(suggestNextTime(l)!); expect([...new Set(l)]).toEqual(l) }
    expect(normTimes(l).length).toBe(25)
    expect(suggestNextTime([])).toBeNull()
    expect(suggestNextTime(['20:30'])).toBe('21:30')
    expect(suggestNextTime(['23:30'])).toBe('00:00')
  })
  test('middernacht56_eenRegel', () => {
    expect(nightCarry('23:00', '00:30')).toBe(true); expect(nightCarry('09:00', '03:59')).toBe(true)
    expect(nightCarry('09:00', '04:00')).toBe(false); expect(nightCarry('02:00', '03:00')).toBe(false); expect(nightCarry('23:00', '23:30')).toBe(false)
    expect(slotEpoch(MA, '23:00', '00:30', Z)).toBe(at(DI, '00:30')); expect(slotEpoch(MA, '23:00', '22:00', Z)).toBe(at(MA, '22:00'))
  })
  const nightDb = (): [Db, Habit] => { const d = db(); const h = d.createHabit('Avond', '23:00', ALL_DAYS, null); d.setActive(h.id, true); return [d, h] }
  test('middernacht56_tijdInDag_naarDeVolgendeDag', () => {
    const [d, h] = nightDb()
    d.setDayTime(MA, h.id, '23:00', '00:30')
    expect(d.todaySlots(MA).some(s => s.habit.id === h.id)).toBe(false)
    const di = d.todaySlots(DI).filter(s => s.habit.id === h.id)
    expect(di.length).toBe(2)
    const carried = di.filter(s => s.owner === MA); expect(carried.length).toBe(1); expect(di[0]).toBe(carried[0])
    d.toggleCheck(h.id, carried[0].dateOn(DI), carried[0].time)
    expect(d.isChecked(h.id, MA, '23:00')).toBe(true); expect(d.isChecked(h.id, DI, '23:00')).toBe(false)
    expect(d.progress(DI)[0]).toBe(1)
    d.setDayTime(MA, h.id, '23:00', '02:00'); expect(d.todaySlots(DI).some(s => s.owner === MA)).toBe(true)
    d.setDayTime(MA, h.id, '23:00', '22:15'); expect(d.todaySlots(MA).some(s => s.habit.id === h.id)).toBe(true); expect(d.todaySlots(DI).some(s => s.owner === MA)).toBe(false)
    d.setDayTime(MA, h.id, '23:00', '04:00'); expect(d.todaySlots(MA).some(s => s.habit.id === h.id)).toBe(true)
  })
  test('middernacht56_meldingVoorVerschovenTijd_dieNacht', () => {
    const [d, h] = nightDb(); d.setDayTime(MA, h.id, '23:00', '00:30')
    expect(Planner.upcoming(d, at(MA, '22:00'), Z).some(x => x[0] === h.id && x[1] === at(DI, '00:30'))).toBe(true)
    expect(Planner.upcoming(d, at(MA, '22:00'), Z).some(x => x[0] === h.id && x[1] === at(MA, '00:30'))).toBe(false)
    const rt = new Runtime({ cursor: at(DI, '00:00') })
    const due = Planner.due(d, rt, at(DI, '00:31'), Z).filter(x => x.habitId === h.id); expect(due.length).toBe(1); expect(due[0].date).toBe(MA)
  })
  test('uitstellen56_rondMiddernacht_deJuisteDag', () => {
    for (const [pressed, owner] of [[at(MA, '23:30'), MA], [at(MA, '23:59'), MA], [at(DI, '00:10'), MA]] as [number, string][]) {
      const [d, h] = nightDb(); const rt = new Runtime({ cursor: at(MA, '22:00') })
      Planner.snoozeFrom(d, rt, h.id, pressed + SNOOZE, '23:00', Z, owner, dayKey(pressed, Z))
      expect(d.todaySlots(MA).some(s => s.habit.id === h.id)).toBe(false)
      expect(d.todaySlots(DI).some(s => s.habit.id === h.id && s.owner === MA)).toBe(true)
      expect(d.dayTime(MA, h.id, '23:00')).toBe(hmOf(pressed + SNOOZE, Z))
    }
    const [d, h] = nightDb(); const rt = new Runtime({ cursor: at(MA, '07:00') })
    Planner.snoozeFrom(d, rt, h.id, at(MA, '23:00') + SNOOZE - 3_600_000 * 2, '23:00', Z, MA, MA)
    expect(d.dayTimes.size).toBe(0); expect(d.todaySlots(MA).some(s => s.habit.id === h.id)).toBe(true)
  })
  test('uitstellen56_schrikkeldagEnZomertijd', () => {
    const [d, h] = nightDb()
    Planner.snoozeFrom(d, new Runtime(), h.id, zonedEpoch('2028-02-28', '23:40', Z) + SNOOZE, '23:00', Z, '2028-02-28', '2028-02-28')
    expect(d.todaySlots('2028-02-29').some(s => s.habit.id === h.id && s.owner === '2028-02-28')).toBe(true)
    const [d2, h2] = nightDb()
    Planner.snoozeFrom(d2, new Runtime(), h2.id, zonedEpoch('2026-10-24', '23:40', Z) + SNOOZE, '23:00', Z, '2026-10-24', '2026-10-24')
    expect(d2.dayTime('2026-10-24', h2.id, '23:00')).toBe('00:40')
    expect(d2.todaySlots('2026-10-25').some(s => s.habit.id === h2.id && s.owner === '2026-10-24')).toBe(true)
  })
  test('mappen56_startmapVolgtTaal_ookNaKleurWijzigen_eigenNaamBlijft', () => {
    const d = db(); const f = d.folders.find(x => x.key === 'rest')!
    d.settings.lang = 'nl'; const nl = f.name('nl')
    expect(d.renameFolder(f.id, nl)).toBe(true); d.setFolderColor(f.id, PASTELS[2])
    expect(f.customName).toBeNull(); expect(f.name('en')).toBe(STD_FOLDERS.find(x => x.key === 'rest')!.name.of('en')); expect(f.name('en')).not.toBe(nl)
    f.customName = nl; d.addMissingDefaults(); expect(f.customName).toBeNull()
    expect(d.renameFolder(f.id, 'Mijn rust')).toBe(true); d.addMissingDefaults()
    expect(f.name('en')).toBe('Mijn rust')
  })
})

/* ---------- 5.6.1: verwijderde habits en het Archief in Maand ---------- */

const reread = (d: Db) => { const x = Json.readV2(roundTrip(Json.writeV2(d)))!; x.addMissingDefaults(); return x }

describe('5.6.1: Archief', () => {
  test('archief561_verwijderdeStandaardhabit_komtNietTerugNaHerstart_geschiedenisInArchief', () => {
    const d = db(); const h = d.library().find(x => x.key != null)!; const other = d.library().find(x => x.id !== h.id)!
    d.setActive(h.id, true); d.toggleCheck(h.id, '2026-12-01'); d.toggleCheck(other.id, '2026-12-02')
    d.deleteHabit(h.id)
    const d2 = reread(d)
    expect(d2.habit(h.id)).toBeUndefined()
    expect(d2.library().every(x => x.key !== h.key)).toBe(true)
    expect(d2.archivedIds()).toEqual([h.id])
    const rows = d2.month('2026-12-01')
    expect(rows.find(r => r.habitId === h.id)!.archived).toBe(true); expect(rows.find(r => r.habitId === other.id)!.archived).toBe(false)
    expect(rows.find(r => r.habitId === other.id)!.days).toEqual(set(2))
  })
  test('archief561_ongedaanMaken_herstelAlles_metAfvinkingen', () => {
    const d = db(); const h = d.createHabit('Lezen', '08:00', set(1, 3), null); d.setActive(h.id, true)
    d.toggleCheck(h.id, '2026-12-01', '08:00')
    const r = d.deleteHabit(h.id)!; expect(d.archivedIds()).toContain(h.id)
    d.undoDelete(r)
    expect(d.habit(h.id)).toBeDefined(); expect(d.habit(h.id)!.active).toBe(true); expect(d.isChecked(h.id, '2026-12-01', '08:00')).toBe(true)
    expect(d.archivedIds()).toEqual([]); expect(d.archive).toEqual([])
  })
  test('archief561_herstellen_naHerstart_laatsteInstellingenEnPersoon', () => {
    const d = db(); const darwin = d.persons.find(p => p.key === 'darwin')!
    const h = d.createHabit('Kevers tellen', '07:30', set(2, 4), d.categories[0].id); h.goal = 'elke week'; h.icon = '🐞'
    d.linkHabit(darwin.id, h.id); d.toggleCheck(h.id, '2026-11-05', '07:30')
    const linked = d.person(darwin.id)!.habitIds.includes(h.id)
    d.deleteHabit(h.id)
    const d2 = reread(d)
    expect(d2.archived(h.id)).toBeDefined(); expect(d2.archivedName(h.id)).toBe('Kevers tellen')
    const back = d2.restoreArchived(h.id)!
    expect(back.times).toEqual(['07:30']); expect(back.days).toEqual(set(2, 4)); expect(back.goal).toBe('elke week'); expect(back.icon).toBe('🐞')
    expect(back.inLibrary).toBe(true); expect(d2.isChecked(h.id, '2026-11-05', '07:30')).toBe(true)
    expect(d2.person(darwin.id)!.habitIds.includes(h.id)).toBe(linked)
    expect(d2.archivedIds()).toEqual([])
    expect(reread(d2).habit(h.id)).toBeDefined()
  })
  test('archief561_definitiefVerwijderen_geschiedenisWeg_statistiekKlopt_anderenOngewijzigd', () => {
    const d = db(); const a = d.createHabit('A', null, ALL_DAYS, null), b = d.createHabit('B', null, ALL_DAYS, null)
    d.toggleCheck(a.id, '2026-12-01'); d.toggleCheck(a.id, '2026-12-03'); d.toggleCheck(b.id, '2026-12-01')
    d.deleteHabit(a.id)
    const first = '2026-12-01'
    const total = () => d.month(first).reduce((n, r) => n + r.days.size, 0)
    expect(total()).toBe(3)
    d.purgeArchived(a.id)
    expect(d.archivedIds()).toEqual([]); expect([...d.checks.values()].every(c => c.habitId !== a.id)).toBe(true)
    expect(total()).toBe(1); expect(d.isChecked(b.id, '2026-12-01')).toBe(true)
    expect(reread(d).archivedIds()).toEqual([])
  })
  test('archief561_zonderGeschiedenis_geenArchief_oudeVerwijderingTochHerstelbaar', () => {
    const d = db(); const h = d.createHabit('Nooit gedaan', null, ALL_DAYS, null)
    d.deleteHabit(h.id); expect(d.archivedIds()).toEqual([]); expect(d.archive).toEqual([])
    d.checks.set('2026-10-01|oud1|', new Check('oud1', '2026-10-01', 'Oude habit', null, null))
    expect(d.archivedIds()).toEqual(['oud1'])
    const back = d.restoreArchived('oud1')!; expect(back.name('nl')).toBe('Oude habit'); expect(back.inLibrary).toBe(true)
    expect(d.isChecked('oud1', '2026-10-01')).toBe(true)
  })
  test('archief561_alleenNaamWijzigen', () => {
    const d = db(); const h = d.createHabit('Wandelen', '12:00', set(1), null)
    expect(d.renameHabit(h.id, '  Buiten lopen ')).toBe(true); expect(h.name('nl')).toBe('Buiten lopen')
    expect(h.times).toEqual(['12:00']); expect(h.days).toEqual(set(1)); expect(d.renameHabit(h.id, '  ')).toBe(false)
  })
})

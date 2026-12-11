/* Vandaag-lijst: plus en min (alleen voor vandaag) en de dagen-regel. */
import { describe, expect, test } from 'vitest'
import { Db, Habit } from './model'
import { Json } from './store'
import { daysLine } from './labels'

const FRI = '2026-12-11', SAT = '2026-12-12', MON = '2026-12-07', TUE = '2026-12-08'
function db(days: number[], active = days.length > 0): { d: Db; h: Habit } {
  const d = Db.seeded('nl'); const h = new Habit('h:test', { customName: 'Lezen', days: new Set(days), active, inLibrary: true })
  d.habits.push(h); return { d, h }
}
const inList = (d: Db, date: string) => d.todaySlots(date).some(s => s.habit.id === 'h:test')

describe('plus en min voor vandaag', () => {
  test('1 en 2. zonder dagen: plus zet hem alleen vandaag in de lijst', () => {
    const { d, h } = db([])
    d.setInToday(h.id, true, FRI)
    expect(inList(d, FRI)).toBe(true); expect(daysLine(h, d, FRI, 'nl')).toBe('Alleen vandaag')
    expect(inList(d, SAT)).toBe(false); expect([...h.days]).toEqual([])
  })
  test('3. min op de eenmalige habit: weg uit vandaag, weekdagen blijven leeg', () => {
    const { d, h } = db([]); d.setInToday(h.id, true, FRI); d.setInToday(h.id, false, FRI)
    expect(inList(d, FRI)).toBe(false); expect([...h.days]).toEqual([]); expect(h.skipDates).toEqual([])
    expect(daysLine(h, d, FRI, 'nl')).toBeNull()
  })
  test('4. vaste dagen, min: weg uit vandaag, dagen gelijk, morgen (volgende vaste dag) weer', () => {
    const { d, h } = db([5, 6]); d.setInToday(h.id, false, FRI)
    expect(inList(d, FRI)).toBe(false); expect([...h.days].sort()).toEqual([5, 6]); expect(inList(d, SAT)).toBe(true)
  })
  test('5. ongedaan zet de vorige stand terug', () => {
    const { d, h } = db([5]); const before = d.setInToday(h.id, false, FRI)!
    d.restoreToday(h.id, before); expect(inList(d, FRI)).toBe(true); expect(h.skipDates).toEqual([])
  })
  test('6. overslag en eenmalige planning blijven bewaard na opslaan en openen', () => {
    const { d, h } = db([5]); d.setInToday(h.id, false, FRI); d.setInToday(h.id, true, SAT)
    const back = Json.readV2(JSON.parse(Json.exportText(d)))!; const b = back.habit(h.id)!
    expect(b.skipDates).toEqual([FRI]); expect(b.onceDates).toEqual([SAT])
    expect(back.scheduledOn(b, FRI)).toBe(false); expect(back.scheduledOn(b, SAT)).toBe(true)
  })
  test('7. Ma/Wo/Vr: op dinsdag plus = "Ma · Wo · Vr + vandaag"; op maandag gewoon "Ma · Wo · Vr"', () => {
    const { d, h } = db([1, 3, 5]); d.setInToday(h.id, true, TUE)
    expect(daysLine(h, d, TUE, 'nl')).toBe('Ma · Wo · Vr + vandaag')
    expect(daysLine(h, d, MON, 'nl')).toBe('Ma · Wo · Vr'); expect(d.scheduledOn(h, MON)).toBe(true)
    expect([...h.days].sort()).toEqual([1, 3, 5])
  })
  test('8. op een vaste dag staat hij in de lijst (dus een min), een plus voegt niets eenmaligs toe', () => {
    const { d, h } = db([5]); expect(d.scheduledOn(h, FRI)).toBe(true)
    d.setInToday(h.id, true, FRI); expect(h.onceDates).toEqual([])
  })
  test('9. na een min op een vaste dag: plus haalt de overslag weg', () => {
    const { d, h } = db([5]); d.setInToday(h.id, false, FRI); expect(d.scheduledOn(h, FRI)).toBe(false)
    d.setInToday(h.id, true, FRI); expect(h.skipDates).toEqual([]); expect(h.onceDates).toEqual([]); expect(d.scheduledOn(h, FRI)).toBe(true)
  })
  test('elke dag: "Elke dag", ook met een extra dag', () => {
    const { d, h } = db([1, 2, 3, 4, 5, 6, 7]); expect(daysLine(h, d, FRI, 'nl')).toBe('Elke dag')
    const en = db([1, 3]); expect(daysLine(en.h, en.d, FRI, 'en')).toBe('Mo · We')
  })
})

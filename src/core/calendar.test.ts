/* Agendabestand (.ics) voor herinneringen in de webapp. */
import { expect, test } from 'vitest'
import { Db } from './model'
import { Calendar, esc, fold } from './calendar'

const DI = '2026-12-01'                                   // dinsdag
const empty = () => { const d = Db.seeded(); d.habits.forEach(h => d.setActive(h.id, false)); return d }

test('alleenHabitsInDagMetTijd_eenAfspraakPerTijdstip', () => {
  const d = empty()
  const a = d.createHabit('Zwemmen', '08:00', new Set([1, 3, 5]), null); d.setActive(a.id, true)
  d.addTime(a.id, '18:30')
  const b = d.createHabit('Lezen', null, new Set([1, 2, 3, 4, 5, 6, 7]), null); d.setActive(b.id, true)   // geen tijd: geen herinnering
  const c = d.createHabit('Wandelen', '07:00', new Set([6, 7]), null)                                      // niet in Dag
  const ics = Calendar.ics(d, DI, Date.UTC(2026, 11, 1, 10), 'CrossHabit')
  expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(2)
  expect(ics).toContain('SUMMARY:Zwemmen')
  expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR')
  expect(ics).toContain('DTSTART:20261202T080000')         // eerste woensdag vanaf dinsdag
  expect(ics).toContain('DTSTART:20261202T183000')
  expect(ics).toContain('TRIGGER:PT0M')
  expect(ics).not.toContain('Lezen'); expect(ics).not.toContain(c.id)
  expect(ics.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)).toBe(true)
})

test('vingerafdruk_verandertBijTijdOfDagen_nietBijAfvinken', () => {
  const d = empty()
  const a = d.createHabit('Zwemmen', '08:00', new Set([1]), null); d.setActive(a.id, true)
  const fp = Calendar.fingerprint(d)
  d.toggleCheck(a.id, DI, '08:00')
  expect(Calendar.fingerprint(d)).toBe(fp)
  d.addTime(a.id, '09:00'); expect(Calendar.fingerprint(d)).not.toBe(fp)
})

test('tekstOntsnappen_enVouwenNietMiddenInEenTeken', () => {
  expect(esc('a;b,c\\d\ne')).toBe('a\\;b\\,c\\\\d\\ne')
  const long = 'SUMMARY:' + '🏊'.repeat(40)
  const lines = fold(long).split('\r\n')
  expect(lines.length).toBeGreaterThan(1)
  expect(lines.map((l, i) => i === 0 ? l : l.slice(1)).join('')).toBe(long)
  expect(lines.every(l => new TextEncoder().encode(l).length <= 75)).toBe(true)
})

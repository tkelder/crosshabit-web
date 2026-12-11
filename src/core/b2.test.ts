/* Briefing 2: snel toevoegen maakt een habit zonder dagen ("Niet gepland"); dat blijft zo na opslaan en staat niet in Dag. */
import { expect, test } from 'vitest'
import { Db } from './model'
import { Json } from './store'
import { planLabel, planSummary } from './labels'
import { today } from './dates'

test('b2_nieuweHabitZonderDagen_blijftNietGepland', () => {
  const d = Db.seeded(); const h = d.createInInspiration('Eten', null, new Set(), null)
  expect(h.days.size).toBe(0); expect(planLabel(h, 'nl')).toBe('Niet gepland')
  const back = Json.readV2(JSON.parse(JSON.stringify(Json.writeV2(d))))!
  expect(back.habit(h.id)!.days.size).toBe(0)
  h.active = true
  expect(d.todayParts(today()).all.some(s => s.habit.id === h.id)).toBe(false)
})
test('b2_samenvatting', () => {
  expect(planSummary(new Set(), [], 'nl')).toBe('Niet gepland, alleen in je bibliotheek')
  expect(planSummary(new Set([1, 2, 3, 4, 5, 6, 7]), [], 'nl')).toBe('Elke dag, zonder tijd')
  expect(planSummary(new Set([1, 3, 5]), ['08:00'], 'nl')).toBe('Ma, Wo, Vr om 08:00')
})
test('b2_bestaandeHabits_houdenDagen', () => {
  const d = Db.seeded(); const h = d.habits[0]; const before = [...h.days]
  const back = Json.readV2(JSON.parse(JSON.stringify(Json.writeV2(d))))!
  expect([...back.habit(h.id)!.days]).toEqual(before)
})

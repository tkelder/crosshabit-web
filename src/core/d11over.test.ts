import { describe, expect, it } from 'vitest'
import { Db, Habit, Person } from './model'
import { Json } from './store'

function setup() {
  const db = new Db()
  db.habits.push(new Habit('own', { customName: 'Eigen', inLibrary: true, active: true, days: new Set([1, 2, 3, 4, 5, 6, 7]) }))
  db.habits.push(new Habit('p1', { customName: 'Opstaan', inLibrary: false, times: ['06:00'] }))
  db.habits.push(new Habit('p2', { customName: 'Lezen', inLibrary: false }))
  db.persons.push(new Person('ben', { customName: 'Ben', habitIds: ['p1', 'p2'] }))
  db.persons.push(new Person('ann', { customName: 'Ann', habitIds: ['p1'] }))
  return db
}
const T = '2026-12-12'

describe('11 dec D: Leef vandaag als', () => {
  it('toont de habits van de persoon, ongeacht weekdag; zonder tijd = ongepland', () => {
    const db = setup()
    expect(db.todaySlots(T).map(s => s.habit.id)).toEqual(['own'])
    db.startOverride('ben', T)
    const parts = db.todayParts(T)
    expect(parts.untimed.map(s => s.habit.id)).toEqual(['p2'])
    expect(parts.timed.map(s => s.habit.id)).toEqual(['p1'])
    expect(db.todaySlots('2026-12-13').map(s => s.habit.id)).toEqual(['own'])   // andere dag: eigen schema
  })
  it('tijdelijke vinkjes schrijven geen checks en blijven per persoon bewaard', () => {
    const db = setup()
    db.toggleCheck('own', T)
    db.startOverride('ben', T)
    expect(db.toggleCheck('p1', T, '06:00')).toBe(true)
    expect(db.isChecked('p1', T, '06:00')).toBe(true)
    expect(db.checks.size).toBe(1)
    expect(db.progress(T)).toEqual([1, 2])
    db.startOverride('ann', T)                    // wisselen: vinkje van Ben blijft in done
    expect(db.dayOverride!.done.ben).toEqual(['p1'])
    db.endOverride()
    expect(db.dayOverride!.personId).toBeNull()
    expect(db.isChecked('own', T)).toBe(true)
    db.startOverride('ben', T)
    expect(db.isChecked('p1', T, '06:00')).toBe(true)
    expect(db.month('2026-12-01').map(r => r.habitId)).toEqual(['own'])
  })
  it('ongedaan maken herstelt de vorige persoon; verloopt na middernacht en bij verwijderen', () => {
    const db = setup()
    db.startOverride('ben', T); const prev = db.startOverride('ann', T)
    db.restoreOverride(prev); expect(db.dayOverride!.personId).toBe('ben')
    expect(db.expireOverride(T)).toBe(false)
    expect(db.expireOverride('2026-12-13')).toBe(true); expect(db.dayOverride).toBeNull()
    db.startOverride('ben', T); db.deletePerson('ben'); expect(db.dayOverride).toBeNull()
  })
  it('opslaan en laden, met validatie', () => {
    const db = setup(); db.startOverride('ben', T); db.toggleCheck('p2', T)
    const back = Json.readV2(JSON.parse(JSON.stringify(Json.writeV2(db))))!
    expect(back.dayOverride).toEqual({ date: T, personId: 'ben', done: { ben: ['p2'] } })
    const raw = JSON.parse(JSON.stringify(Json.writeV2(db))) as Record<string, unknown>
    raw.dayOverride = { date: 'kapot', personId: 'ben', done: {} }
    expect(Json.readV2(raw)!.dayOverride).toBeNull()
    raw.dayOverride = { date: T, personId: 'weg', done: {} }
    expect(Json.readV2(raw)!.dayOverride).toBeNull()
    raw.dayOverride = { date: T, personId: null, done: { ben: [1, 'p1'], x: 'nee' } }
    expect(Json.readV2(raw)!.dayOverride).toEqual({ date: T, personId: null, done: { ben: ['p1'] } })
  })
})

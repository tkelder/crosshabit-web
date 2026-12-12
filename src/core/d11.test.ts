import { describe, expect, it } from 'vitest'
import { Db, Habit } from './model'

describe('11 dec B1-B4: weekdagen uit het bewerkscherm zijn de planning', () => {
  it('dagen kiezen plant de habit, ook morgen; geen dagen = niet gepland', () => {
    const db = new Db()
    const h = new Habit('h1', { customName: 'Test', active: false, inLibrary: true })
    db.habits.push(h)
    const today = '2026-12-12' // zaterdag
    expect(db.planDays(h).size).toBe(0)
    db.setPlanDays('h1', new Set([7]), today)
    expect(h.active).toBe(true)
    expect(db.scheduledOn(h, '2026-12-13')).toBe(true)   // zondag = morgen
    expect(db.scheduledOn(h, '2026-12-14')).toBe(false)
    expect(h.startDate).toBe(today)
    db.setPlanDays('h1', new Set(), today)
    expect(h.active).toBe(false)
    expect(db.scheduledOn(h, '2026-12-13')).toBe(false)
  })
})

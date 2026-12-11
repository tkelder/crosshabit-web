/* Briefing 11: plek van Gedaan, volgorde binnen Gedaan, teller zonder to-do's. */
import { describe, expect, test } from 'vitest'
import { Db, doneKeyHabit } from './model'
import { Json } from './store'

const T = '2026-12-11'
function db(): Db {
  const d = Db.seeded('nl'); d.library().slice(0, 3).forEach(h => { h.active = true; h.days = new Set([1, 2, 3, 4, 5, 6, 7]); h.times = [] })
  return d
}

describe('Gedaan (briefing 11)', () => {
  test('1. standaard onderaan; de andere groepen in hun volgorde', () => {
    const d = db(); expect(d.donePosition).toBe(3); expect(d.settings.blocks).toEqual(['timed', 'untimed', 'tasks', 'done'])
  })
  test('2 en 3. elke plek 0 tot en met 3; de rest houdt zijn volgorde', () => {
    const d = db()
    for (const p of [0, 1, 2, 3]) {
      d.setDonePosition(p); expect(d.donePosition).toBe(p)
      expect(d.settings.blocks.filter(b => b !== 'done')).toEqual(['timed', 'untimed', 'tasks'])
    }
  })
  test('4. de plek blijft na opslaan en openen', () => {
    const d = db(); d.setDonePosition(1)
    expect(Json.readV2(JSON.parse(Json.exportText(d)))!.donePosition).toBe(1)
  })
  test('laatst afgevinkt bovenaan, eerst afgevinkt onderaan; blijft bewaard', () => {
    const d = db(); const [a, b, c] = d.library().slice(0, 3)
    d.toggleCheck(a.id, T, null); d.toggleCheck(b.id, T, null); d.toggleCheck(c.id, T, null)
    expect(d.doneOrder.get(T)).toEqual([c, b, a].map(h => doneKeyHabit(h.id, null)))
    d.toggleCheck(b.id, T, null)
    expect(d.doneOrder.get(T)).toEqual([c, a].map(h => doneKeyHabit(h.id, null)))
    const back = Json.readV2(JSON.parse(Json.exportText(d)))!
    expect(back.doneOrder.get(T)).toEqual([c, a].map(h => doneKeyHabit(h.id, null)))
  })
  test('5 en 7. slepen binnen één soort laat de andere soort staan', () => {
    const d = db(); const [a, b] = d.library().slice(0, 2)
    const t = d.addTask('Bellen', T)!
    d.toggleCheck(a.id, T, null); d.toggleTask(t.id, T); d.toggleCheck(b.id, T, null)
    d.setDoneOrder(T, [doneKeyHabit(a.id, null), doneKeyHabit(b.id, null)])
    const list = d.doneOrder.get(T)!
    expect(list.filter(k => k.startsWith('h:'))).toEqual([doneKeyHabit(a.id, null), doneKeyHabit(b.id, null)])
    expect(list).toContain('t:' + t.id)
    expect(t.done).toBe(true)                    // status verandert niet
  })
  test('9. de teller telt to-do\'s niet mee', () => {
    const d = db(); const t = d.addTask('Bellen', T)!; d.toggleTask(t.id, T)
    expect(d.progress(T)).toEqual([0, 3])
  })
  test('10. gepauzeerde categorie: haar habits tellen en staan niet in de dag', () => {
    const d = db(); const h = d.library()[0]; d.toggleCheck(h.id, T, null)
    d.setCategoryPaused(h.categoryId!, true)
    expect(d.todaySlots(T).some(s => s.habit.id === h.id)).toBe(false)
  })
  test('oude dagen in de volgorde worden opgeruimd', () => {
    const d = db(); const h = d.library()[0]
    for (let i = 1; i <= 70; i++) d.noteDone(`2026-${String(Math.ceil(i / 28)).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`, doneKeyHabit(h.id, null), true)
    expect(d.doneOrder.size).toBeLessThanOrEqual(62)
  })
})

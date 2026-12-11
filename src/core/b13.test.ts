/* Briefing 13: afrondingen van to-do's per dag, archief en terugzetten. */
import { describe, expect, test } from 'vitest'
import { Db } from './model'
import { Json } from './store'

const T = '2026-12-11', Y = '2026-12-10'
function db(): Db { const d = Db.seeded('nl'); d.addTask('Boodschappen', T); return d }

describe('afrondingen en archief (briefing 13)', () => {
  test('1. vandaag afronden: in Gedaan van vandaag en een archiefregel met vandaag', () => {
    const d = db(); const t = d.tasks[0]
    expect(d.toggleTask(t.id, T)).toBe(true)
    expect(d.completedOn(T).map(x => x.id)).toEqual([t.id])
    expect(d.taskArchive()).toEqual([{ task: t, date: T }])
  })
  test('B17 1. terugzetten: open in vandaag, zonder tijd, niet in Gedaan; afronding van vandaag weg', () => {
    const d = db(); const t = d.tasks[0]; d.setTaskTime(t.id, '09:00'); d.toggleTask(t.id, T)
    expect(d.reopenTask(t.id, T)).toBe(true)
    expect(t.active).toBe(true); expect(t.done).toBe(false); expect(t.dueTime).toBeNull(); expect(t.day).toBe(T)
    expect(d.completedOn(T)).toEqual([]); expect(d.taskArchive()).toEqual([])
    expect(d.tasksOn(T).map(x => x.id)).toEqual([t.id])
  })
  test('B17 2. eerdere afrondingen blijven; gearchiveerde to-do komt terug naar vandaag', () => {
    const d = db(); const t = d.tasks[0]; t.completions = [Y]; t.done = true; t.doneOn = Y; d.archiveTasks('2026-12-12')
    expect(t.active).toBe(false)
    d.reopenTask(t.id, '2026-12-12')
    expect(t.completions).toEqual([Y]); expect(t.active).toBe(true); expect(t.day).toBe('2026-12-12')
    expect(d.taskArchive().map(r => r.date)).toEqual([Y])
  })
  test('B17 3. terugzetten van een open to-do verandert niets behalve de tijd', () => {
    const d = db(); const t = d.tasks[0]
    d.reopenTask(t.id, T); expect(t.active).toBe(true); expect(t.completions).toEqual([])
    expect(d.reopenTask('bestaat-niet', T)).toBe(false)
  })
  test('uitvinken haalt alleen de afronding van vandaag weg', () => {
    const d = db(); const t = d.tasks[0]; t.completions = [Y]; d.toggleTask(t.id, T)
    d.toggleTask(t.id, T)
    expect(t.completions).toEqual([Y])
  })
  test('opslaan: afrondingen blijven bewaard; oude taken krijgen er een uit done/doneOn', () => {
    const d = db(); const t = d.tasks[0]; t.completions = [Y]; d.toggleTask(t.id, T)
    const back = Json.readV2(JSON.parse(Json.exportText(d)))!
    expect(back.task(t.id)!.completions).toEqual([Y, T])
    const old = JSON.parse(Json.exportText(db())); old.tasks[0].done = true; old.tasks[0].doneOn = Y
    expect(Json.readV2(old)!.tasks[0].completions).toEqual([Y])
  })
  test('nooit afgeronde gearchiveerde to-do staat er nog, zonder datum', () => {
    const d = db(); d.archiveTasks('2026-12-12')
    expect(d.taskArchive().map(r => r.date)).toEqual([null])
  })
})

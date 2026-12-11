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
  test('2 en 3. terugzetten naar gisteren: tweede regel, origineel blijft', () => {
    const d = db(); const t = d.tasks[0]; d.toggleTask(t.id, T)
    expect(d.addCompletion(t.id, Y, T)).toBe('ok')
    expect(d.completedOn(Y).map(x => x.id)).toEqual([t.id])
    expect(d.taskArchive().map(r => r.date)).toEqual([T, Y])        // nieuwste eerst
  })
  test('4. geen toekomstige dagen', () => {
    const d = db(); const t = d.tasks[0]; d.toggleTask(t.id, T)
    expect(d.addCompletion(t.id, '2026-12-12', T)).toBe('future')
    expect(t.completions).toEqual([T])
  })
  test('5. opnieuw naar dezelfde dag: al gedaan', () => {
    const d = db(); const t = d.tasks[0]; d.toggleTask(t.id, T); d.addCompletion(t.id, Y, T)
    expect(d.addCompletion(t.id, Y, T)).toBe('already')
    expect(t.completions).toEqual([Y, T])
  })
  test('6. teruggezette afronding maakt de to-do niet weer open', () => {
    const d = db(); const t = d.tasks[0]; d.toggleTask(t.id, T); d.archiveTasks('2026-12-12')
    d.addCompletion(t.id, Y, '2026-12-12')
    expect(d.tasksOn('2026-12-12')).toEqual([]); expect(t.active).toBe(false)
  })
  test('uitvinken haalt alleen de afronding van vandaag weg', () => {
    const d = db(); const t = d.tasks[0]; d.toggleTask(t.id, T); d.addCompletion(t.id, Y, T)
    d.toggleTask(t.id, T)
    expect(t.completions).toEqual([Y])
  })
  test('opslaan: afrondingen blijven bewaard; oude taken krijgen er een uit done/doneOn', () => {
    const d = db(); const t = d.tasks[0]; d.toggleTask(t.id, T); d.addCompletion(t.id, Y, T)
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

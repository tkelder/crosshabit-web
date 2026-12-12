/* 5.8: to-do's met tijd en datum (11.4, 17) en Gegevensbeheer (21). */
import { describe, expect, it } from 'vitest'
import { Db, Check } from './model'
import { Json } from './store'

const T = '2026-12-10'

function withChecks(d: Db, dates: string[]): void {
  const h = d.habits[0]
  for (const date of dates) { const c = new Check(h.id, date, h.name('nl'), null, null, null); d.checks.set(c.key, c) }
}

describe('to-do met tijd', () => {
  it('tijd zetten en wissen; ongeldige tijd geweigerd', () => {
    const d = Db.seeded('nl'); const t = d.addTask('Bellen', T, '14:30')!
    expect(t.dueTime).toBe('14:30')
    expect(d.setTaskTime(t.id, '25:00')).toBe(false); expect(t.dueTime).toBe('14:30')
    expect(d.setTaskTime(t.id, null)).toBe(true); expect(t.dueTime).toBeNull()
  })
  it('in Dag: eerst op tijd gesorteerd, daarna zonder tijd in eigen volgorde', () => {
    const d = Db.seeded('nl')
    d.addTask('Zonder 1', T); d.addTask('Laat', T, '20:00'); d.addTask('Zonder 2', T); d.addTask('Vroeg', T, '07:15')
    expect(d.tasksOn(T).map(t => t.text)).toEqual(['Vroeg', 'Laat', 'Zonder 1', 'Zonder 2'])
  })
  it('to-do met tijd is geen habit: geen herinnering, geen afvinking, niet in Maand', () => {
    const d = Db.seeded('nl'); const before = d.habits.length
    d.addTask('Taak', T, '09:00')
    expect(d.habits.length).toBe(before); expect(d.checks.size).toBe(0)
  })
  it('tijd en afrondingsdag gaan mee in export; zonder tijd blijft het formaat gelijk', () => {
    const d = Db.seeded('nl'); const a = d.addTask('Met tijd', T, '08:00')!; const b = d.addTask('Zonder', T)!
    d.toggleTask(a.id, T)
    const o = Json.writeV2(d) as { tasks: Record<string, unknown>[] }
    expect(o.tasks.find(t => t.id === a.id)).toMatchObject({ dueTime: '08:00', doneOn: T, done: true })
    expect(Object.keys(o.tasks.find(t => t.id === b.id)!)).toEqual(['id', 'text', 'done', 'status', 'day', 'seq'])
    const back = Json.parseImport(Json.exportText(d))!
    expect(back.task(a.id)).toMatchObject({ dueTime: '08:00', doneOn: T })
  })
  it('oude taak zonder de nieuwe velden blijft ongewijzigd; gearchiveerde verdwijnt (G1)', () => {
    const d = Json.parseImport(JSON.stringify({ app: 'habit-tracker', versie: 2, tasks: [{ id: 't_oud1', text: 'Oud', done: true, day: '2026-01-05', seq: 3 },
      { id: 't_oud2', text: 'Archief', done: true, status: 'archived', day: '2026-01-05', seq: 4 }] }))!
    expect(d.task('t_oud1')).toMatchObject({ text: 'Oud', done: true, status: 'active', day: '2026-01-05', seq: 3, dueTime: null, doneOn: null })
    expect(d.task('t_oud2')).toBeUndefined()
  })
})

describe('toekomstige to-do\'s en doorrollen', () => {
  it('toekomstige taak staat op zijn eigen dag, niet vandaag, en rolt niet', () => {
    const d = Db.seeded('nl'); d.addTask('Later', '2026-12-24', '10:00'); d.addTask('Nu', T)
    expect(d.tasksOn(T).map(t => t.text)).toEqual(['Nu'])
    expect(d.tasksOn('2026-12-24').map(t => t.text)).toEqual(['Later'])
    expect(d.rollTasks('2026-12-11')).toBe(1)                  // alleen "Nu" (van gisteren)
    expect(d.tasksOn('2026-12-24').length).toBe(1)
    expect(d.rollTasks('2026-12-24')).toBe(1)                  // "Nu" schuift weer door; "Later" staat al op die dag
    expect(d.tasksOn('2026-12-24').map(t => t.text)).toEqual(['Later', 'Nu'])   // op de dag zelf: zichtbaar bij Vandaag
  })
  it('terugzetten: datum wordt vandaag, zonder tijd (briefing 17); open rolt daarna door', () => {
    const d = Db.seeded('nl'); const t = d.addTask('Taak', '2026-12-01', '18:45')!; d.toggleTask(t.id, '2026-12-01')
    d.rollTasks(T); expect(t.day).toBe('2026-12-01')
    d.reopenTask(t.id, T)
    expect(t).toMatchObject({ day: T, dueTime: null, done: false, status: 'active' })
    d.rollTasks('2026-12-11'); expect(t.day).toBe('2026-12-11')
  })
  it('dubbel geldt per dag', () => {
    const d = Db.seeded('nl'); d.addTask('Zelfde', T)
    expect(d.addTask('zelfde', T)).toBeNull()
    expect(d.addTask('Zelfde', '2026-12-12')).not.toBeNull()
  })
  it('verplaatsen naar een andere dag: niet naar het verleden', () => {
    const d = Db.seeded('nl'); const t = d.addTask('Taak', T)!
    expect(d.setTaskDay(t.id, '2026-12-09', T)).toBe(false)
    expect(d.setTaskDay(t.id, '2026-12-15', T)).toBe(true); expect(d.tasksOn('2026-12-15').length).toBe(1)
  })
})

describe('Gegevensbeheer (21)', () => {
  it('kalendermaanden: huidige en vorige maand blijven', () => {
    expect(Db.keepFrom('2026-12-10')).toBe('2026-11-01')
    expect(Db.keepFrom('2027-01-01')).toBe('2026-12-01')
    expect(Db.keepFrom('2026-03-31')).toBe('2026-02-01')
  })
  it('alle gedane habits wissen: habits en to-do\'s blijven', () => {
    const d = Db.seeded('nl'); withChecks(d, ['2026-09-01', '2026-12-10']); d.addTask('Taak', T)
    const habits = JSON.stringify(Json.writeV2(d).habits)
    expect(d.clearAllChecks()).toBe(2)
    expect(d.checks.size).toBe(0); expect(d.tasks.length).toBe(1); expect(JSON.stringify(Json.writeV2(d).habits)).toBe(habits)
  })
  it('gedane habits ouder dan een maand: oktober weg, november en december blijven', () => {
    const d = Db.seeded('nl'); withChecks(d, ['2026-09-30', '2026-10-31', '2026-11-01', '2026-12-10']); d.addTask('Taak', T)
    expect(d.clearChecksBefore(T)).toBe(2)
    expect([...d.checks.values()].map(c => c.date).sort()).toEqual(['2026-11-01', '2026-12-10'])
    expect(d.tasks.length).toBe(1)
  })
  it('alle afgeronde to-do\'s wissen: niet-afgeronde (ook toekomstig en doorgerold) blijven, habits ongemoeid', () => {
    const d = Db.seeded('nl'); withChecks(d, [T])
    const a = d.addTask('Af', T)!; d.toggleTask(a.id, T)
    d.addTask('Open', T); d.addTask('Toekomst', '2027-02-01')
    const arch = d.addTask('Oud open', '2026-10-01')!; d.rollTasks(T)
    expect(d.clearDoneTasks()).toBe(1)
    expect(d.tasks.map(t => t.text).sort()).toEqual(['Open', 'Oud open', 'Toekomst'])
    expect(d.task(arch.id)?.day).toBe(T); expect(d.checks.size).toBe(1)
  })
  it('afgeronde to-do\'s ouder dan een maand: afrondingsdag telt, niet de geplande dag', () => {
    const d = Db.seeded('nl')
    const late = d.addTask('Gepland oktober, af in december', '2026-10-05')!; d.toggleTask(late.id, '2026-12-02')
    const old = d.addTask('Af in oktober', '2026-10-06')!; d.toggleTask(old.id, '2026-10-06')
    const nov = d.addTask('Af in november', '2026-11-03')!; d.toggleTask(nov.id, '2026-11-03')
    const open = d.addTask('Open uit september', '2026-09-01')!
    d.rollTasks(T)
    expect(d.clearDoneTasksBefore(T)).toBe(1)
    expect(d.task(old.id)).toBeUndefined()
    expect(d.task(late.id)).toBeDefined(); expect(d.task(nov.id)).toBeDefined(); expect(d.task(open.id)).toBeDefined()
  })
  it('oude afgeronde taak zonder afrondingsdag: de geplande dag telt', () => {
    const d = Json.parseImport(JSON.stringify({ app: 'habit-tracker', versie: 2, tasks: [
      { id: 't_oud1', text: 'Oud', done: true, day: '2026-08-05', seq: 1 },
      { id: 't_oud2', text: 'Recent', done: true, day: '2026-11-20', seq: 2 }] }))!
    expect(d.clearDoneTasksBefore(T)).toBe(1); expect(d.task('t_oud2')).toBeDefined()
  })
})

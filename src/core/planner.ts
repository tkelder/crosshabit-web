/*
 * Planning en werkstand (port van Planner.kt). Alleen pure logica: wat er gepland staat, welke tijd Dag toont
 * (dagtijd, uitgestelde tijd, middernacht), en de werkstand van herinneringen. Er wordt hier niets ingepland of getoond:
 * de webapp heeft geen pushmeldingen; upcoming/nextAt/due blijven beschikbaar (en getest) voor een eventuele herinnering in de app.
 * Wat er in Dag staat op een datum: Db.todayParts / todaySlots (model.ts).
 */
import type { Db, Habit } from './model'
import { nightCarry, slotEpoch } from './model'
import { GRACE, addDaysKey, dayKey, hmOf, localZone } from './dates'

/** Een herinnering die nu getoond moet worden (één habit op één tijdstip). */
export class Due {
  readonly habitId: string; readonly date: string; readonly title: string; readonly body: string; readonly kind: string; readonly time: string | null
  constructor(habitId: string, date: string, title: string, body: string, kind: string, time: string | null = null) {
    this.habitId = habitId; this.date = date; this.title = title; this.body = body; this.kind = kind; this.time = time
  }
}
/** Melding die nu getoond wordt (alleen intern). */
export class Shown {
  readonly habitId: string; readonly date: string; readonly title: string; readonly body: string; readonly time: string | null
  constructor(habitId: string, date: string, title: string, body: string, time: string | null = null) {
    this.habitId = habitId; this.date = date; this.title = title; this.body = body; this.time = time
  }
}
/** Werkstand van de herinneringen. Geen instellingen, geen logboek. Uitstel per regel: "habitId|tijd". */
export class Runtime {
  /** tot hier is al gemeld */
  cursor: number
  snoozes: [string, number][]
  shown: Shown[]
  /** Tijdelijk verschoven tijd in Dag na "Over 1 uur": "datum|habitId|tijd" -> "HH:mm". Alleen voor die dag. */
  moved: Map<string, string>
  /** "Annuleer": de rest van de herinneringen van deze habit op deze dag vervalt. "datum|habitId". */
  cancelled: Set<string>
  constructor(o: { cursor?: number; snoozes?: [string, number][]; shown?: Shown[]; moved?: Map<string, string>; cancelled?: Set<string> } = {}) {
    this.cursor = o.cursor ?? 0; this.snoozes = o.snoozes ?? []; this.shown = o.shown ?? []; this.moved = o.moved ?? new Map(); this.cancelled = o.cancelled ?? new Set()
  }
}
export function cancelKey(date: string, habitId: string): string { return `${date}|${habitId}` }
export function movedKey(date: string, habitId: string, time: string | null | undefined): string { return `${date}|${habitId}|${time ?? ''}` }
function slotOf(db: Db, key: string): [string, string | null] {
  const i = key.indexOf('|')
  if (i >= 0) { const t = key.substring(i + 1); return [key.substring(0, i), t === '' ? null : t] }
  return [key, db.habit(key)?.time ?? null]
}
function removeAll<T>(l: T[], pred: (x: T) => boolean): void { for (let i = l.length - 1; i >= 0; i--) if (pred(l[i])) l.splice(i, 1) }

export const Planner = {
  /** Alle geplande momenten vanaf "from" (exclusief): per habit per tijdstip, op zijn weekdagen. */
  upcoming(db: Db, from: number, zone: string = localZone(), days: number = 8, rt: Runtime = new Runtime()): [string, number][] {
    if (db.settings.paused) return []
    const out: [string, number][] = []
    const start = dayKey(from, zone)
    for (let d = -1; d < days; d++) {                    // 5.6: gisteren telt mee voor tijden die na middernacht zijn verschoven
      const date = addDaysKey(start, d); const wd = db.weekday(date)
      for (const h of db.habits) {
        if (!h.active || !h.days.has(wd) || db.isPausedHabit(h)) continue          // briefing 7: gepauzeerde categorie
        if (rt.cancelled.has(cancelKey(date, h.id))) continue
        for (const t of h.times) {
          if (db.isChecked(h.id, date, t)) continue
          const at = slotEpoch(date, t, db.dayTime(date, h.id, t)!, zone)
          if (at > from) out.push([h.id, at])
        }
      }
    }
    return out.sort((a, b) => a[1] - b[1])
  },
  /** Eerstvolgende moment waarop er iets te melden is, of null (bijv. tijdens pauze). */
  nextAt(db: Db, rt: Runtime, now: number, zone: string = localZone()): number | null {
    if (db.settings.paused) return null
    const from = Math.max(now, rt.cursor)
    const planned = Planner.upcoming(db, from, zone, 8, rt)[0]?.[1] ?? null
    const sn = rt.snoozes.map(s => s[1]).filter(x => x > now)
    const snooze = sn.length ? Math.min(...sn) : null
    const l = [planned, snooze].filter((x): x is number => x != null)
    return l.length ? Math.min(...l) : null
  },
  /** Wat moet er nu gemeld worden? Alleen momenten na de cursor en niet te laat (geen inhaal). */
  due(db: Db, rt: Runtime, now: number, zone: string = localZone()): Due[] {
    const today = dayKey(now, zone)
    removeAll(rt.shown, s => s.date !== today || db.habit(s.habitId) == null || db.isChecked(s.habitId, s.date, s.time ?? db.habit(s.habitId)?.time))
    if (rt.cursor === 0) rt.cursor = now                       // eerste keer: niets inhalen
    if (db.settings.paused) { rt.cursor = now; removeAll(rt.snoozes, s => s[1] <= now); return [] }
    const out: Due[] = []
    for (const date of [addDaysKey(today, -1), today]) {
      const wd = db.weekday(date)
      for (const h of db.habits) {
        if (!h.active || !h.days.has(wd) || db.isPausedHabit(h) || rt.cancelled.has(cancelKey(date, h.id))) continue
        for (const t of h.times) {
          if (db.isChecked(h.id, date, t)) continue
          const at = slotEpoch(date, t, db.dayTime(date, h.id, t)!, zone)
          if (at > rt.cursor && at <= now && now - at <= GRACE) out.push(make(db, h, date, 'planned', t))
        }
      }
    }
    const dueSnoozes = rt.snoozes.filter(s => s[1] <= now)
    removeAll(rt.snoozes, s => s[1] <= now)
    for (const [key, at] of dueSnoozes) {
      const [id, t] = slotOf(db, key)
      const h = db.habit(id); if (!h) continue
      if (now - at > GRACE || db.isChecked(id, today, t) || rt.cancelled.has(cancelKey(today, id))) continue
      out.push(make(db, h, today, 'snooze', t))
    }
    rt.cursor = now
    const tomorrow = addDaysKey(today, 1), yesterday = addDaysKey(today, -1)
    for (const k of [...rt.moved.keys()]) if (!k.startsWith(`${today}|`) && !k.startsWith(`${tomorrow}|`)) rt.moved.delete(k)          // oude verschuivingen weg
    for (const k of [...rt.cancelled]) if (k < `${today}|` && !k.startsWith(`${yesterday}|`)) rt.cancelled.delete(k)                   // oude "Annuleer" weg
    for (const d of out) { removeAll(rt.shown, s => s.habitId === d.habitId && s.time === d.time); rt.shown.push(new Shown(d.habitId, d.date, d.title, d.body, d.time)) }
    return out
  },
  /** Uitstellen van één regel (habit + tijdstip; zonder tijdstip: het eerste tijdstip). */
  snooze(rt: Runtime, habitId: string, at: number, time: string | null = null, zone: string = localZone(), date: string = dayKey(Date.now(), zone)): void {
    const key = time != null ? `${habitId}|${time}` : habitId
    rt.moved.set(movedKey(date, habitId, time), hmOf(at, zone))
    removeAll(rt.shown, s => s.habitId === habitId && (time == null || s.time === time))
    removeAll(rt.snoozes, s => s[0] === key); rt.snoozes.push([key, at])
  },
  /**
   * 5.6: "Over 1 uur" vanuit een herinnering van [date]. Valt het nieuwe moment na middernacht (00:00–03:59 de dag erna),
   * dan wordt het de tijd van die regel voor [date] (die daardoor op de volgende dag staat). Anders gewoon uitstellen.
   */
  snoozeFrom(db: Db, rt: Runtime, habitId: string, at: number, time: string | null, zone: string, date: string, today: string = date): void {
    const t = time ?? db.habit(habitId)?.time ?? null
    const hm = hmOf(at, zone)
    if (t != null && dayKey(at, zone) === addDaysKey(date, 1) && nightCarry(t, hm)) {
      db.setDayTime(date, habitId, t, hm); Planner.clearSlot(rt, habitId, t, date); Planner.dismiss(rt, habitId, t)
    } else Planner.snooze(rt, habitId, at, time, zone, today)
  },
  /** Wegvegen of Gedaan: deze melding is weg (zonder tijdstip: alle meldingen van die habit). */
  dismiss(rt: Runtime, habitId: string, time: string | null = null): void { removeAll(rt.shown, s => s.habitId === habitId && (time == null || s.time === time)) },
  /** "Annuleer": geen herinneringen meer voor deze habit op [date]. Raakt nooit de standaardtijden. */
  cancelDay(rt: Runtime, habitId: string, date: string): void {
    rt.cancelled.add(cancelKey(date, habitId))
    removeAll(rt.shown, s => s.habitId === habitId)
    removeAll(rt.snoozes, s => s[0] === habitId || s[0].startsWith(`${habitId}|`))
  },
  /** Tijd zoals Dag hem toont: verschoven na uitstellen, anders de tijd van die dag, anders de standaardtijd. */
  shownTime(rt: Runtime, date: string, habitId: string, time: string | null, db: Db | null = null): string | null {
    if (time == null) return null
    return rt.moved.get(movedKey(date, habitId, time)) ?? db?.dayTime(date, habitId, time) ?? time
  },
  /** Na zelf een tijd kiezen voor die dag: een eerder "Over 1 uur" voor die regel vervalt. */
  clearSlot(rt: Runtime, habitId: string, time: string, date: string): void {
    rt.moved.delete(movedKey(date, habitId, time)); removeAll(rt.snoozes, s => s[0] === `${habitId}|${time}`)
  },
  /** Pauze aan/uit: daarna gewoon verder volgens de planning, zonder iets van de pauzeperiode in te halen. */
  setPaused(db: Db, rt: Runtime, on: boolean, now: number): void {
    db.settings.paused = on
    rt.cursor = now; rt.snoozes.length = 0; rt.moved.clear(); rt.cancelled.clear(); if (on) rt.shown.length = 0
  },
}

/** Een herinnering is alleen de naam van de habit: geen extra tekst. */
function make(db: Db, h: Habit, date: string, kind: string, time: string | null): Due { return new Due(h.id, date, h.name(db.lang), '', kind, time) }

/*
 * Korte, pure teksthulpjes uit de schermen (Ui.kt planLabel, Menus.kt sortLabel, Tasks.kt taskProblemText).
 */
import { tr, trl } from './i18n'
import { dayLetters } from './dates'
import { TASK_MAX } from './model'
import type { Db, Habit } from './model'

/** Briefing 4: een label begint altijd met een hoofdletter ("Elke dag"), in de taal van de app. */
export function cap(s: string, lang: string): string { return s === '' ? s : s.charAt(0).toLocaleUpperCase(lang) + s.slice(1) }

/** Compacte planning: "08:00 · Ma Wo Vr", "Elke dag", "09:30 · Werkdagen"; zonder dagen: "08:00" of "". */
export function planLabel(h: Habit, lang: string): string {
  const d = [...h.days].sort((a, b) => a - b)
  let days: string
  if (d.length === 7) days = cap(trl(lang, 'every_day'), lang)
  else if (d.join() === '1,2,3,4,5') days = cap(trl(lang, 'plan_weekdays'), lang)
  else if (d.join() === '6,7') days = cap(trl(lang, 'weekend'), lang)
  else days = d.map(x => dayLetters(lang)[x - 1]).join(' ')
  // briefing 2: zonder dagen is een habit "Niet gepland" (alleen in de bibliotheek); een eventuele tijd telt dan niet
  if (d.length === 0) return trl(lang, 'habit_not_scheduled_short')
  return [h.time, days].filter((x): x is string => x != null && x !== '').join(' · ')
}

/**
 * Vandaag-lijst: regel onder de habitnaam. Vaste weekdagen "Ma · Wo · Vr" (met een tijd ervoor), "Elke dag", met een eenmalige extra
 * dag vandaag "Ma · Wo · Vr + vandaag", alleen eenmalig "Alleen vandaag". Niet gepland en niet vandaag: null (geen regel).
 */
export function daysLine(h: Habit, db: Db, date: string, lang: string): string | null {
  const weekly = h.active && h.days.size > 0
  const extra = h.onceDates.includes(date) && !db.weeklyOn(h, date)
  if (!weekly) return extra ? trl(lang, 'habit_planned_once') : null
  const d = [...h.days].sort((a, b) => a - b)
  const days = d.length === 7 ? trl(lang, 'habit_planned_every_day') : d.map(x => dayLetters(lang)[x - 1]).join(' · ')
  const line = [h.times.join(', '), days].filter((x): x is string => x != null && x !== '').join(' · ')
  return extra && d.length < 7 ? `${line} ${trl(lang, 'habit_planned_extra_today')}` : line
}

/** Briefing 2: samenvatting onder de dagchips in het bewerkscherm ("Niet gepland, alleen in je bibliotheek", "Ma, Wo, Vr om 08:00"). */
export function planSummary(days: ReadonlySet<number>, times: readonly string[], lang: string): string {
  const d = [...days].sort((a, b) => a - b)
  if (d.length === 0) return trl(lang, 'habit_not_scheduled')
  if (d.length === 7 && times.length === 0) return trl(lang, 'habit_every_day_no_time')
  const which = d.length === 7 ? cap(trl(lang, 'every_day'), lang) : d.map(x => dayLetters(lang)[x - 1]).join(', ')
  return times.length === 0 ? trl(lang, 'habit_days_no_time', which) : trl(lang, 'habit_days_at', which, times.join(', '))
}
/** Naam van een sorteerkeuze. */
export function sortLabel(k: string): string {
  switch (k) { case 'color': return tr('by_colour'); case 'az': return tr('name_a_z'); case 'za': return tr('name_z_a'); case 'old': return tr('oldest'); case 'manual': return tr('manual'); default: return tr('newest') }
}
/** Melding bij een ongeldige taak (zie Db.taskProblem). */
export function taskProblemText(problem: string | null): string | null {
  switch (problem) { case 'empty': return tr('type_a_to_do_first'); case 'long': return tr('a_to_do_can_be_at', TASK_MAX); case 'dup': return tr('this_to_do_is_already_on'); default: return null }
}

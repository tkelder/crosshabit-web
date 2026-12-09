/*
 * Korte, pure teksthulpjes uit de schermen (Ui.kt planLabel, Menus.kt sortLabel, Tasks.kt taskProblemText).
 */
import { tr, trl } from './i18n'
import { dayLetters } from './dates'
import { TASK_MAX } from './model'
import type { Habit } from './model'

/** Compacte planning: "08:00 · ma wo vr", "elke dag", "09:30 · werkdagen"; zonder dagen: "08:00" of "". */
export function planLabel(h: Habit, lang: string): string {
  const d = [...h.days].sort((a, b) => a - b)
  let days: string
  if (d.length === 7) days = trl(lang, 'every_day')
  else if (d.join() === '1,2,3,4,5') days = trl(lang, 'plan_weekdays')
  else if (d.join() === '6,7') days = trl(lang, 'weekend')
  else days = d.map(x => dayLetters(lang)[x - 1].toLowerCase()).join(' ')
  // 12-2026: zonder dagen alleen de tijd (of leeg), geen losse " · "
  return [h.time, days].filter((x): x is string => x != null && x !== '').join(' · ')
}
/** Naam van een sorteerkeuze. */
export function sortLabel(k: string): string {
  switch (k) { case 'color': return tr('by_colour'); case 'az': return tr('name_a_z'); case 'za': return tr('name_z_a'); case 'old': return tr('oldest'); case 'manual': return tr('manual'); default: return tr('newest') }
}
/** Melding bij een ongeldige taak (zie Db.taskProblem). */
export function taskProblemText(problem: string | null): string | null {
  switch (problem) { case 'empty': return tr('type_a_to_do_first'); case 'long': return tr('a_to_do_can_be_at', TASK_MAX); case 'dup': return tr('this_to_do_is_already_on'); default: return null }
}

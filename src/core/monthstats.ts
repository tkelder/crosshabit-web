/*
 * Briefing 10: percentage in Maand = afgevinkte geplande dagen ÷ geplande dagen tot en met vandaag (niet kalenderdagen).
 * Gepauzeerde dagen tellen gewoon als gepland (gemist als er niet is afgevinkt). Geen geplande dagen = null ("–").
 * Ook de weekstart volgens de locale (Intl.Locale.weekInfo, met een vaste terugval).
 */
import { daysInMonth, keyOf, parseKey, weekday } from './dates'

/** Dagnummers in de maand van [first] t/m [upto] waarop een habit met weekdagen [days] (1 = maandag) gepland staat. */
export function plannedDays(days: ReadonlySet<number>, first: string, upto: number): number[] {
  const [y, m] = parseKey(first); const out: number[] = []
  for (let d = 1; d <= Math.min(upto, daysInMonth(first)); d++) if (days.has(weekday(keyOf(y, m, d)))) out.push(d)
  return out
}

/** Fractie 0..1, of null als er t/m [upto] geen geplande dagen zijn. */
export function monthFraction(checked: ReadonlySet<number>, days: ReadonlySet<number>, first: string, upto: number): number | null {
  const plan = plannedDays(days, first, upto)
  if (plan.length === 0) return null
  return plan.filter(d => checked.has(d)).length / plan.length
}

/** "9 %" / "9%" volgens de locale (geheel getal), of [none] zonder geplande dagen. */
export function formatPercent(f: number | null, locale: string, none: string): string {
  if (f == null) return none
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(f)
}

/** Eerste dag van de week (1 = maandag … 7 = zondag) voor [locale]; terugval: zondag voor en-US/en, anders maandag. */
export function firstDayOfWeek(locale: string): number {
  try {
    const l = new Intl.Locale(locale) as Intl.Locale & { weekInfo?: { firstDay: number }; getWeekInfo?: () => { firstDay: number } }
    const w = l.getWeekInfo?.() ?? l.weekInfo
    if (w && w.firstDay >= 1 && w.firstDay <= 7) return w.firstDay
  } catch { /* oude browser */ }
  return /^en(-US)?$/i.test(locale) ? 7 : 1
}

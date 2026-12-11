/* Briefing 10: percentage over geplande dagen, "–" zonder geplande dagen, weekstart. */
import { describe, expect, test } from 'vitest'
import { firstDayOfWeek, formatPercent, monthFraction, plannedDays } from './monthstats'
import { Db } from './model'
import { tr, trn } from './i18n'

const DEC = '2026-12-01'        // 1 december 2026 = dinsdag
const ALL = new Set([1, 2, 3, 4, 5, 6, 7])

describe('percentage in Maand (briefing 10)', () => {
  test('1. elke dag gepland, 1 afvinking in 11 dagen: "1× afgevinkt · 9 %"', () => {
    const f = monthFraction(new Set([5]), ALL, DEC, 11)
    expect(f).toBeCloseTo(1 / 11)
    // de spatie voor % komt uit de locale (CLDR: nl "9%", fr "9 %"), nooit hardgecodeerd
    const pct = formatPercent(f, 'nl-NL', '–')
    expect(pct).toBe(new Intl.NumberFormat('nl-NL', { style: 'percent' }).format(0.09))
    expect(trn('month_done_count', 1, pct)).toBe(`1× afgevinkt · ${pct}`)
    expect(formatPercent(f, 'fr-FR', '–')).toMatch(/^9\s%$/)
    expect(formatPercent(f, 'en-GB', '–')).toBe('9%')
  })
  test('2. alleen maandag en woensdag gepland, 2 afvinkingen op die dagen: 100 %', () => {
    // t/m 3 december: maandag 30 nov valt erbuiten; woensdag 2 december is de enige geplande dag... neem t/m 9 december
    expect(plannedDays(new Set([1, 3]), DEC, 9)).toEqual([2, 7, 9])
    expect(monthFraction(new Set([2, 7, 9]), new Set([1, 3]), DEC, 9)).toBe(1)
    // een afvinking op een ongeplande dag telt niet mee in de teller van het percentage
    expect(monthFraction(new Set([2, 4]), new Set([1, 3]), DEC, 9)).toBeCloseTo(1 / 3)
  })
  test('3. geen geplande dagen: "–"', () => {
    expect(monthFraction(new Set([3]), new Set(), DEC, 11)).toBeNull()
    expect(formatPercent(null, 'nl-NL', tr('month_percent_none'))).toBe('–')
    // alleen zaterdag gepland, nog geen zaterdag geweest t/m 4 december
    expect(monthFraction(new Set(), new Set([6]), DEC, 4)).toBeNull()
  })
  test('4. gemiste gepauzeerde dag telt als gemist', () => {
    const d = Db.seeded('nl'); const h = d.library()[0]
    h.days = new Set(ALL); d.setCategoryPaused(h.categoryId ?? d.categories[0].id, true)
    // pauzeren verandert de geplande dagen niet: niet afgevinkt in 11 dagen = 0 %, niet "–"
    expect(monthFraction(new Set(), d.habit(h.id)!.days, DEC, 11)).toBe(0)
  })
  test('weekstart volgt de locale, met terugval', () => {
    expect(firstDayOfWeek('nl-NL')).toBe(1)
    expect(firstDayOfWeek('en-GB')).toBe(1)
    expect([1, 7]).toContain(firstDayOfWeek('en-US'))
  })
})

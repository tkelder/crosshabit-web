/* Briefing 16: compacte maandkalender met mapkleur. */
import { describe, expect, test } from 'vitest'
import { contrastRatio } from './colors'
import { cellInk } from '../screens/month-card'
import { plannedDays } from './monthstats'
import src from './colors.ts?raw'

describe('maandkalender (briefing 16)', () => {
  test('elke mapkleur haalt 4,5:1 met wit of inkt #2B2620', () => {
    const pastels = [...src.matchAll(/case '([0-9A-F]{6})'/g)].map(m => '#' + m[1])
    expect(pastels.length).toBeGreaterThan(10)
    for (const p of pastels) expect(contrastRatio(p, cellInk(p))).toBeGreaterThanOrEqual(4.5)
  })
  test('zonder map: wit op de kleur van de bevestigknop', () => {
    expect(contrastRatio('#55738A', '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
    expect(cellInk('#55738A')).toBe('#FFFFFF')
  })
  test('geplande dagen over de hele maand (ook komende)', () => {
    // december 2026: maandag = 1; ma en wo
    expect(plannedDays(new Set([1, 3]), '2026-12-01', 31)).toEqual([2, 7, 9, 14, 16, 21, 23, 28, 30])
  })
})

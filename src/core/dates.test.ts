/* Briefing 5: "Gepland voor zaterdag 12 december" volgt de taal van de app. */
import { expect, test } from 'vitest'
import { Days } from './dates'
import { trl } from './i18n'

test('b5_langeDatum_inDeTaalVanDeApp', () => {
  expect(Days.longLabel('2026-12-12', '2026-12-11', 'nl')).toBe('zaterdag 12 december')
  expect(trl('nl', 'todo_planned_for', Days.longLabel('2026-12-12', '2026-12-11', 'nl'))).toBe('Gepland voor zaterdag 12 december')
  expect(Days.longLabel('2026-12-12', '2026-12-11', 'de')).toContain('Samstag')
  expect(Days.longLabel('2027-01-02', '2026-12-31', 'nl')).toContain('2027')
})

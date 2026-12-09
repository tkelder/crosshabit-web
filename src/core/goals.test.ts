/* Doelteksten: een doel, geen moment; oude standaardteksten gaan mee naar de nieuwe, eigen doelen blijven staan. */
import { expect, test } from 'vitest'
import { Db } from './model'
import { STD_HABITS } from './content'
import { OLD_GOALS } from './oldgoals'
import { LANG_KEYS } from './i18n'

test('elkeStandaardhabit_heeftEenKortDoelZonderKloktijd', () => {
  for (const lang of LANG_KEYS) for (const sh of STD_HABITS) {
    const g = sh.hint.of(lang)
    expect(g.length, `${lang} ${sh.key}`).toBeLessThanOrEqual(80)
    expect(/\d{1,2}[:.]\d{2}/.test(g), `${lang} ${sh.key}: ${g}`).toBe(false)
    expect(OLD_GOALS[sh.key]?.includes(g) ?? false, `${lang} ${sh.key} is nog de oude tekst`).toBe(false)
  }
})

test('oudeStandaardDoel_wordtNieuw_eigenDoelBlijft', () => {
  const d = Db.seeded()
  const [a, b] = d.habits.filter(h => h.key != null && OLD_GOALS[h.key] != null)
  a.goal = OLD_GOALS[a.key!][0]; b.goal = 'Mijn eigen doel.'
  d.addMissingDefaults()
  expect(a.goal).toBe(a.hint(d.lang)); expect(b.goal).toBe('Mijn eigen doel.')
})

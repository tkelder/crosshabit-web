/* Port van I18nTest.kt: de vertaalbestanden zijn compleet en consistent (zelfde sleutels, zelfde invulwaarden, alle meervoudsvormen). */
import { expect, test } from 'vitest'
import { I18n, LANG_KEYS, trnl } from './i18n'
import { dayLetters } from './dates'
import { STD_HABITS } from './content'

const holes = (s: string) => [...new Set(s.match(/\{\d\}/g) ?? [])].sort()

test('elkeTaal_heeftAlleSleutels_enDezelfdeInvulwaarden', () => {
  const base = I18n.table('nl'); expect(Object.keys(base).length).toBeGreaterThan(500)
  for (const lang of LANG_KEYS) {
    const t = I18n.table(lang)
    expect(Object.keys(base).filter(k => !(k in t)), `${lang} mist`).toEqual([])
    expect(Object.keys(t).filter(k => !(k in base)), `${lang} heeft extra`).toEqual([])
    for (const [k, v] of Object.entries(base)) expect(holes(t[k]), `${lang}/${k}: invulwaarden`).toEqual(holes(v))
    expect(Object.keys(t).filter(k => t[k].trim() === ''), `${lang}: lege teksten`).toEqual([])
  }
})
test('meervouden_hebbenEnkelvoudEnMeervoud', () => {
  const keys = new Set(Object.keys(I18n.table('nl')))
  const stems = new Set([...keys].filter(k => k.endsWith('.one') || k.endsWith('.other')).map(k => k.substring(0, k.lastIndexOf('.'))))
  for (const s of stems) { expect(keys.has(`${s}.one`), `${s}.one`).toBe(true); expect(keys.has(`${s}.other`), `${s}.other`).toBe(true) }
  expect(trnl('nl', 'n_days', 1)).toBe('1 dag'); expect(trnl('nl', 'n_days', 2)).toBe('2 dagen')
  expect(I18n.plural('fr', 0)).toBe('one'); expect(I18n.plural('de', 0)).toBe('other')
})
test('dagletters_zevenPerTaal', () => {
  for (const lang of LANG_KEYS) expect(dayLetters(lang).length, lang).toBe(7)
})
test('onbekendeTaal_valtTerugOpEngels_toestelTaal', () => {
  // Locale.JAPAN / Locale.GERMANY uit Kotlin worden hier BCP 47-tags zoals navigator.language ze geeft
  expect(I18n.deviceLang('ja-JP')).toBe('en'); expect(I18n.deviceLang('de-DE')).toBe('de')
  expect(I18n.deviceLang('es-MX')).toBe('es'); expect(I18n.deviceLang('nl-BE')).toBe('nl')
  expect(I18n.get('xx', 'settings')).toBe(I18n.get('en', 'settings'))
})
test('standaardinhoud_inElkeTaal', () => {
  for (const lang of LANG_KEYS) for (const s of STD_HABITS) {
    const n = s.name.of(lang); expect(n.trim() !== '' && !n.startsWith('c_'), `${lang} ${s.key}`).toBe(true)
  }
})

/* Briefing 1: Engels als vangnet, de taalkiezer toont alleen complete talen, en een ontbrekende sleutel valt op. */
import { missingKeys, pickableLangs } from './i18n'
test('b1_fallbackIsEngels_nooitNederlands', () => {
  const tables = { nl: { a: 'Nederlands' }, en: { a: 'English', b: 'Only English' }, de: { a: 'Deutsch' }, fr: { a: 'x', b: 'y' }, es: { a: 'x', b: 'y' } }
  expect(missingKeys('de', tables)).toEqual(['b'])
  expect(pickableLangs(tables)).toEqual(['nl', 'en', 'fr', 'es'])
  expect(I18n.get('de', 'zz_bestaat_niet')).toBe('zz_bestaat_niet')
  const enOnly = Object.keys(I18n.table('en'))[0]
  expect(I18n.get('xx', enOnly)).toBe(I18n.table('en')[enOnly])
})
test('b1_alleTalenCompleet_inTaalkiezer', () => {
  for (const l of LANG_KEYS) expect(missingKeys(l), l).toEqual([])
  expect(pickableLangs()).toEqual(LANG_KEYS)
})

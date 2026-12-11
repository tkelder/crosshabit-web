/*
 * 5.5: meertaligheid (port van I18n.kt). Alle zichtbare teksten staan in src/i18n/<taal>.json (gedeeld met Android).
 * Invulwaarden {0}, {1}; meervouden sleutel.one / sleutel.other. Ontbreekt een tekst: Engels, dan de sleutel zelf.
 */
import nl from '../i18n/nl.json'
import en from '../i18n/en.json'
import de from '../i18n/de.json'
import fr from '../i18n/fr.json'
import es from '../i18n/es.json'

type Table = Record<string, string>
const TABLES: Record<string, Table> = { nl, en, de, fr, es }

/** Ondersteunde talen, met hun eigen naam (voor de taalkeuze). Volgorde zoals in Kotlin. */
export const LANGS: Record<string, string> = { nl: 'Nederlands', en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español' }
export const LANG_KEYS: string[] = Object.keys(LANGS)
export const FALLBACK = 'en'
/** Briefing 1: Nederlands en Engels staan altijd in de taalkiezer; de andere talen alleen als ze compleet zijn. */
export const ALWAYS_LANGS = ['nl', 'en']
/** Sleutels die in [lang] ontbreken ten opzichte van het Engels (de standaardtaal). */
export function missingKeys(lang: string, tables: Record<string, Record<string, string>> = TABLES): string[] {
  const t = tables[lang] ?? {}; return Object.keys(tables[FALLBACK] ?? {}).filter(k => !Object.prototype.hasOwnProperty.call(t, k) || t[k].trim() === '')
}
/** Talen die de taalkiezer toont, in de vaste volgorde. */
export function pickableLangs(tables: Record<string, Record<string, string>> = TABLES): string[] {
  return LANG_KEYS.filter(l => ALWAYS_LANGS.includes(l) || missingKeys(l, tables).length === 0)
}

export const I18n = {
  LANGS,
  FALLBACK,
  table(lang: string): Table { return TABLES[lang] ?? {} },
  has(lang: string, key: string): boolean { return Object.prototype.hasOwnProperty.call(I18n.table(lang), key) },
  get(lang: string, key: string): string {
    const t = I18n.table(lang)
    if (Object.prototype.hasOwnProperty.call(t, key)) return t[key]
    const f = TABLES[FALLBACK]
    if (Object.prototype.hasOwnProperty.call(f, key)) return f[key]
    return key
  },
  fmt(lang: string, key: string, args: readonly unknown[]): string {
    let s = I18n.get(lang, key)
    args.forEach((a, i) => { s = s.split(`{${i}}`).join(String(a)) })
    return s
  },
  /** Meervoudsvorm: Frans telt 0 en 1 als enkelvoud, de andere talen alleen 1. */
  plural(lang: string, n: number): 'one' | 'other' { return n === 1 || (lang === 'fr' && n === 0) ? 'one' : 'other' },
  /** Taal voor een nieuwe installatie: de taal van het toestel (navigator.language) als die ondersteund wordt, anders Engels. */
  deviceLang(tag?: string | null): string {
    let t = tag
    if (t == null) { try { t = typeof navigator !== 'undefined' ? navigator.language : null } catch { t = null } }
    const l = (t ?? '').split(/[-_]/)[0].toLowerCase()
    return l in LANGS ? l : FALLBACK
  },
  /** BCP 47-taalcode voor Intl (datums, sorteren, spraak). */
  locale(lang: string): string {
    switch (lang) { case 'en': return 'en-GB'; case 'de': return 'de-DE'; case 'fr': return 'fr-FR'; case 'es': return 'es-ES'; default: return 'nl-NL' }
  },
}

/** Bron van de huidige app-taal (gezet door AppStore; leest daar de versie, zodat schermen bij een taalwissel opnieuw tekenen). */
let langSource: () => string = () => 'nl'
export function setLangSource(f: () => string): void { langSource = f }
export function currentLang(): string { return langSource() }

/** Tekst in de taal van de app. */
export function tr(key: string, ...args: unknown[]): string { return I18n.fmt(currentLang(), key, args) }
/** Tekst in een opgegeven taal. */
export function trl(lang: string, key: string, ...args: unknown[]): string { return I18n.fmt(lang, key, args) }
/** Meervoud: [key].one of [key].other; {0} is het aantal. */
export function trn(key: string, n: number, ...args: unknown[]): string { const l = currentLang(); return I18n.fmt(l, `${key}.${I18n.plural(l, n)}`, [n, ...args]) }
export function trnl(lang: string, key: string, n: number, ...args: unknown[]): string { return I18n.fmt(lang, `${key}.${I18n.plural(lang, n)}`, [n, ...args]) }

/** Vertaalbare standaardinhoud: een sleutel in de vertaalbestanden. */
export class Tr {
  readonly key: string
  constructor(key: string) { this.key = key }
  of(lang: string): string { return I18n.get(lang, this.key) }
  /** Alle vertalingen (om een tekst te herkennen, ongeacht de taal waarin hij is opgeslagen). */
  all(): string[] { return LANG_KEYS.map(l => this.of(l)) }
  get nl(): string { return this.of('nl') }
  get en(): string { return this.of('en') }
}

/*
 * Quotes (pure delen van Finish.kt). De quotes staan in src/assets/quotes.json.
 */
import raw from '../assets/quotes.json'
import { FALLBACK, LANG_KEYS } from './i18n'

/** Categorie: M = motivatie, H = gewoontes, D = discipline, P = vooruitgang. */
export class Quote {
  readonly texts: Record<string, string>; readonly authors: Record<string, string>; readonly cat: string
  constructor(texts: Record<string, string>, authors: Record<string, string>, cat: string = '') { this.texts = texts; this.authors = authors; this.cat = cat }
  get nl(): string { return this.texts.nl ?? '' }
  get en(): string { return this.texts.en ?? '' }
  /** Tekst in de taal van de app; ontbreekt die, dan het Engels. */
  text(lang: string): string { return this.texts[lang] ?? this.texts[FALLBACK] ?? this.nl }
  /** Naam van de auteur zoals in die taal gebruikelijk; anders de internationale vorm. */
  by(lang: string): string { return this.authors[lang] ?? this.authors.en ?? '' }
}

let list: Quote[] | null = null
export const Quotes = {
  all(): Quote[] {
    if (list) return list
    try {
      list = (raw as Record<string, unknown>[]).map(o => {
        const s = (k: string) => (typeof o[k] === 'string' ? o[k] as string : '')
        const au = s('author')
        const texts: Record<string, string> = {}; const authors: Record<string, string> = {}
        for (const l of LANG_KEYS) { if (s(l)) texts[l] = s(l); authors[l] = s('author' + l.charAt(0).toUpperCase() + l.slice(1)) || au }
        return new Quote(texts, authors, s('cat'))
      })
    } catch { list = [] }
    return list
  },
  /** De quote van de dag (zelfde de hele dag). [epochDay] = dagen sinds 1970-01-01. */
  ofDay(size: number, epochDay: number): number { return size === 0 ? -1 : epochDay % size },
  /** Een willekeurige andere quote: nooit dezelfde twee keer achter elkaar. */
  next(size: number, current: number, rnd: () => number = Math.random): number {
    if (size <= 0) return -1
    if (size === 1) return 0
    const k = Math.floor(rnd() * (size - 1)); return k >= current ? k + 1 : k
  },
}

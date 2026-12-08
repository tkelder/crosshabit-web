/*
 * Zoeken (pure delen van Spotlight.kt, ScreenPeople.kt en ScreenMonth.kt): hoofdletter- en accentongevoelig.
 */
import type { Person } from './model'

/** Accenten weg en kleine letters (zoals Normalizer NFD + \p{M} weg). */
export function foldText(s: string): string { return s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase() }

export class Hit {
  readonly id: string; readonly name: string; readonly score: number
  /** [begin, eind) in de oorspronkelijke naam. */
  readonly ranges: [number, number][]
  readonly clear: boolean
  constructor(id: string, name: string, score: number, ranges: [number, number][], clear: boolean) { this.id = id; this.name = name; this.score = score; this.ranges = ranges; this.clear = clear }
}

function escapeRe(s: string): string { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }

export const SpotSearch = {
  /** Per teken genormaliseerd (é → e), zodat posities gelijk blijven aan de oorspronkelijke naam. */
  norm(s: string): string {
    let out = ''
    for (let i = 0; i < s.length; i++) { const c = s[i]; const n = c.normalize('NFD')[0] ?? c; out += n.toLowerCase().length === 1 ? n.toLowerCase() : c.toLowerCase().length === 1 ? c.toLowerCase() : c }
    return out
  },
  words(q: string): string[] { return SpotSearch.norm(q).split(/\s+/).filter(w => w.length > 0) },
  /** null = geen treffer. clear = duidelijk de bedoelde habit (naam begint met de invoer, of elk woord begint een woord). */
  match(id: string, name: string, query: string): Hit | null {
    const n = SpotSearch.norm(name); const ws = SpotSearch.words(query); if (ws.length === 0) return null
    let score = 0; const ranges: [number, number][] = []; let allWordStarts = true
    for (const w of ws) {
      const m = new RegExp('(?<![\\p{L}\\p{N}])' + escapeRe(w), 'u').exec(n)
      const wordStart = m ? m.index : null
      let at: number, pts: number
      if (n.startsWith(w)) { at = 0; pts = 3 }
      else if (wordStart != null) { at = wordStart; pts = 2 }
      else if (n.indexOf(w) >= 0) { at = n.indexOf(w); pts = 1 }
      else return null
      if (pts === 1) allWordStarts = false
      score += pts; ranges.push([at, at + w.length])
    }
    const qn = ws.join(' ')
    const exact = n.trim() === qn; const prefix = n.startsWith(qn)
    score = score * 10 + (exact ? 100 : 0) + (prefix ? 20 : 0)
    return new Hit(id, name, score, ranges, prefix || (allWordStarts && ws.length > 1) || exact)
  },
  /** Beste eerst; bij gelijke score de kortste naam, daarna de bestaande volgorde. [items] = [id, naam]. */
  rank(items: [string, string][], query: string, limit: number = 30): Hit[] {
    const hits: [Hit, number][] = []
    items.forEach(([id, name], i) => { const h = SpotSearch.match(id, name, query); if (h) hits.push([h, i]) })
    hits.sort((a, b) => (b[0].score - a[0].score) || (a[0].name.length - b[0].name.length) || (a[1] - b[1]))
    return hits.slice(0, limit).map(x => x[0])
  },
}

/** Personen zoeken in naam en omschrijving, zonder op hoofdletters of accenten te letten. */
export function personMatches(pr: Person, q: string, lang: string): boolean {
  const n = foldText(q.trim()); if (n.length === 0) return true
  return foldText(pr.name(lang)).includes(n) || foldText(pr.about(lang)).includes(n)
}
/** Maand: zoeken in de naam van de habit. */
export function monthMatches(name: string, q: string): boolean { return foldText(name).includes(foldText(q.trim())) }

/*
 * 5.8 (Deel A): zoeken en toevoegen in de zoekbalk onder de habits van een persoon.
 * Puur: geen DOM, geen opslag. De UI geeft kandidaten (bibliotheek + habits van de persoon) en krijgt treffers en de Klaar-actie terug.
 */

/** Hoofdletter- en accentongevoelig: NFD, diakrieten weg, kleine letters, getrimd. */
export function norm(s: string): string {
  return s.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().trim()
}

/** Getrimd, eerste letter een hoofdletter (de rest blijft zoals getypt). */
export function capitalizeFirst(s: string): string {
  const t = s.trim(); if (t === '') return t
  const first = String.fromCodePoint(t.codePointAt(0)!)
  return first.toLocaleUpperCase() + t.slice(first.length)
}

export interface Candidate {
  id: string
  name: string
  /** Staat (een kopie van) deze habit al bij de persoon? */
  atPerson: boolean
  /** Briefing 3: standaardhabit (uit de standaardinhoud); eigen habits komen eerst. */
  std?: boolean
}

/** Briefing 3: hoogstens zoveel suggesties onder een zoekveld, voor Habits en Personen (één plek). */
export const SUGGESTION_LIMIT = 3

/** Begint [q] een woord in [k]? (k en q al genormaliseerd). "et" past op "eten", niet op "blanket". */
export function wordStartAt(k: string, q: string): number | null {
  if (k.startsWith(q)) return 0
  const m = new RegExp('(?<![\\p{L}\\p{N}])' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'u').exec(k)
  return m ? m.index : null
}

export interface SearchResult {
  /** Treffers op een woordbegin: eigen habits eerst, en daarbinnen eerst die met de tekst beginnen; hoogstens [max]. */
  hits: Candidate[]
  /** Kandidaat met precies deze naam (genormaliseerd); die bij de persoon gaat voor. */
  exact: Candidate | null
  /** Rij "Habit toevoegen" tonen? Niet bij lege invoer en niet bij een exacte match. */
  showAdd: boolean
}

/**
 * Treffers voor [query]. Dubbele namen (genormaliseerd) tellen één keer; de versie bij de persoon gaat voor, anders de eerste.
 * Binnen "begint met" en "bevat" blijft de volgorde van [cands] staan.
 */
export function search(cands: Candidate[], query: string, max = SUGGESTION_LIMIT): SearchResult {
  const q = norm(query)
  if (q === '') return { hits: [], exact: null, showAdd: false }
  const byName = new Map<string, Candidate>()
  for (const c of cands) {
    const k = norm(c.name); const had = byName.get(k)
    if (had == null || (!had.atPerson && c.atPerson)) byName.set(k, c)
  }
  // briefing 3: alleen op het begin van een woord; eigen habits eerst, daarna standaardhabits; binnen elke groep "begint met" vóór "woordbegin"
  const found: [Candidate, number][] = []
  for (const [k, c] of byName) { const at = wordStartAt(k, q); if (at != null) found.push([c, (c.std ? 2 : 0) + (at === 0 ? 0 : 1)]) }
  found.sort((a, b) => a[1] - b[1])
  const exact = byName.get(q) ?? null
  return { hits: found.map(x => x[0]).slice(0, Math.max(1, max)), exact, showAdd: exact == null }
}

export type DoneAction =
  | { kind: 'none' }
  | { kind: 'pulse'; id: string }          // staat er al: niets toevoegen, de rij "al bij" pulseert
  | { kind: 'add'; id: string }            // bibliotheekhabit toevoegen aan de persoon
  | { kind: 'create'; name: string }       // nieuwe habit met de getypte tekst

/** Klaar / Enter (sectie 4): exact bij de persoon → puls; exact in de bibliotheek → toevoegen; anders nieuw; leeg → niets. */
export function doneAction(cands: Candidate[], query: string): DoneAction {
  if (norm(query) === '') return { kind: 'none' }
  const { exact } = search(cands, query)
  if (exact?.atPerson) return { kind: 'pulse', id: exact.id }
  if (exact) return { kind: 'add', id: exact.id }
  return { kind: 'create', name: capitalizeFirst(query) }
}

/** Het deel van [name] dat met [query] overeenkomt (in tekens van de originele naam), om vet te zetten; null als er niets is. */
export function matchRange(name: string, query: string): [number, number] | null {
  const q = norm(query); if (q === '') return null
  // per originele teken de genormaliseerde vorm; zo blijven posities in de originele naam kloppen
  let flat = ''; const starts: number[] = []; const chars = [...name]; let pos = 0
  for (const ch of chars) { const n = ch.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase(); for (let i = 0; i < n.length; i++) starts.push(pos); flat += n; pos += ch.length }
  // voorloopspaties tellen niet mee voor "begint met"
  const at = flat.indexOf(q); if (at < 0) return null
  const from = starts[at]; const lastStart = starts[at + q.length - 1]
  const lastChar = String.fromCodePoint(name.codePointAt(lastStart)!)
  return [from, lastStart + lastChar.length]
}

/** Focusmodus (sectie 3): hoeveel resultaten bij deze beschikbare hoogte (px op web, dp op Android). */
export function maxResultsFor(available: number): number { return available >= 400 ? 3 : available >= 320 ? 2 : 1 }

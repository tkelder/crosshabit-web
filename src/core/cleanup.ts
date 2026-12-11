/*
 * 5.9 (7.1, 7.2): opruimen van gedane habits (afvinkregistraties) en afgeronde to-do's, per leeftijd.
 * "Ouder dan 30 dagen" = datum (afvinkdag of afrondingsdag) vóór vandaag min 30 dagen. Open to-do's en habits blijven altijd staan.
 * Puur: de UI vraagt de aantallen op en voert daarna één keuze uit.
 */
import type { Db } from './model'
import { addDaysKey } from './dates'

export type CleanKind = 'checks' | 'tasks'
export type CleanChoice = 'd30' | 'd90' | 'all'
export const CLEAN_CHOICES: readonly CleanChoice[] = ['d30', 'd90', 'all']
/** Standaard geselecteerd in het opruimvenster. */
export const DEFAULT_CHOICE: CleanChoice = 'd90'

export interface CleanStats {
  /** totaal aantal registraties of afgeronde to-do's */
  total: number
  /** oudste datum ("yyyy-MM-dd") of null als er niets is */
  oldest: string | null
  /** aantal dat per keuze verwijderd wordt */
  counts: Record<CleanChoice, number>
}

/** Datums van de items die opgeruimd kunnen worden. */
function dates(db: Db, kind: CleanKind): string[] {
  return kind === 'checks' ? [...db.checks.values()].map(c => c.date) : db.tasks.filter(t => t.done).map(t => t.finishedDay)
}

/** Grens voor een keuze: alles met een datum vóór deze dag gaat weg (null = alles). */
export function cutoff(choice: CleanChoice, today: string): string | null {
  return choice === 'all' ? null : addDaysKey(today, choice === 'd30' ? -30 : -90)
}

export function cleanStats(db: Db, kind: CleanKind, today: string): CleanStats {
  const ds = dates(db, kind)
  const count = (c: CleanChoice) => { const cut = cutoff(c, today); return cut == null ? ds.length : ds.filter(d => d < cut).length }
  const oldest = ds.length === 0 ? null : ds.reduce((a, b) => (b < a ? b : a))
  return { total: ds.length, oldest, counts: { d30: count('d30'), d90: count('d90'), all: count('all') } }
}

/** Voert de keuze uit; geeft het aantal verwijderde items terug. Niets anders verandert. */
export function runCleanup(db: Db, kind: CleanKind, choice: CleanChoice, today: string): number {
  const cut = cutoff(choice, today)
  if (kind === 'checks') {
    let n = 0
    for (const [k, c] of [...db.checks]) if (cut == null || c.date < cut) { db.checks.delete(k); n++ }
    return n
  }
  const before = db.tasks.length
  db.tasks = db.tasks.filter(t => !(t.done && (cut == null || t.finishedDay < cut)))
  return before - db.tasks.length
}

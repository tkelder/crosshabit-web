/*
 * 5.9 (7b): eigen personen delen met één bestand.
 * Exporteren: alleen personen zonder standaardsleutel, met naam, emoji, toelichting, tijden (lines) en hun habits (naam, tijd,
 * dagen en doel). Nooit afvinkingen, archief, categorieën, mappen of instellingen.
 * Importeren voegt alleen toe: bestaande personen, habits, afvinkingen en instellingen blijven ongewijzigd. Dit pad gebruikt
 * nooit Json.parseImport of AppStore.importText (die vervangen de hele database).
 * Android gebruikt exact hetzelfde formaat (PersonsShare.kt).
 */
import { Db, Habit, Line, Person, NEW_FOLDER, newId } from './model'
import { HabitLinks } from './links'
import { validHm } from './dates'

export const PERSONS_SOORT = 'personen'
export const PERSONS_VERSIE = 1

export interface SharedHabit { name: string; time: string | null; days: number[]; goal: string | null }
export interface SharedPerson { name: string; emoji: string; about: string; lines: { time: string; text: string }[]; habits: SharedHabit[]; key?: string | null }
/**
 * Briefing 9: `type` = "persons" (zelfde kop als de versleutelde envelop) en `habits` = eigen habits die aan een standaardpersoon
 * hangen, als losse habits zonder persoon. Beide ontbreken in bestanden van vóór 5.10; die importeren zoals altijd.
 */
export interface PersonsFile { app: 'habit-tracker'; soort: 'personen'; versie: 1; type?: 'persons'; geexporteerd: string; persons: SharedPerson[]; habits?: SharedHabit[] }

/** Eigen personen: zonder standaardsleutel. */
export function ownPersons(db: Db): Person[] { return db.persons.filter(p => p.key == null) }

/** Briefing 9: eigen habits (zonder standaardsleutel) die aan een standaardpersoon hangen; ze gaan mee als losse habits. */
export function looseHabits(db: Db): Habit[] {
  const out: Habit[] = []; const seen = new Set<string>()
  for (const p of db.persons) {
    if (p.key == null) continue
    for (const id of p.habitIds) { const h = db.habit(id); if (h != null && h.key == null && !seen.has(h.id)) { seen.add(h.id); out.push(h) } }
  }
  return out
}

/** Telling voor de kaart en de kop: eigen personen, hun habits en de losse habits. */
export function ownCounts(db: Db): { persons: number; habits: number } {
  const own = ownPersons(db)
  return { persons: own.length, habits: own.reduce((n, p) => n + p.habitIds.filter(id => db.habit(id) != null).length, 0) + looseHabits(db).length }
}

function sharedHabit(h: Habit, lang: string): SharedHabit {
  return { name: h.name(lang), time: h.time, days: [...h.days].sort((a, b) => a - b), goal: h.goal ?? null }
}

/** Het personenbestand als object (los van de tekst, zodat tests het kunnen bekijken). */
export function exportPersons(db: Db, now: Date = new Date()): PersonsFile {
  const lang = db.lang
  return {
    app: 'habit-tracker', soort: 'personen', versie: 1, type: 'persons',
    geexporteerd: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    persons: ownPersons(db).map(p => ({
      name: p.name(lang), emoji: p.emoji(), about: p.about(lang),
      lines: p.lines(lang).map(l => ({ time: l.time, text: l.text })),
      habits: p.habitIds.map(id => db.habit(id)).filter((h): h is Habit => h != null).map(h => sharedHabit(h, lang)),
    })),
    habits: looseHabits(db).map(h => sharedHabit(h, lang)),
  }
}
export function exportPersonsText(db: Db, now: Date = new Date()): string { return JSON.stringify(exportPersons(db, now), null, 2) }

/** Naam vergelijken: NFC, kleine letters, zonder spaties. */
export function personNameKey(s: string): string { return s.normalize('NFC').toLowerCase().replace(/\s+/gu, '') }
/** Habitnaam vergelijken: NFC, kleine letters, getrimd. */
function habitNameKey(s: string): string { return s.normalize('NFC').toLowerCase().trim() }

export type ParseError = 'not_persons' | 'bad_file'
export type ParseResult = { ok: true; file: PersonsFile } | { ok: false; error: ParseError }

const MAX_PERSONS = 500, MAX_HABITS = 200, MAX_LINES = 100, MAX_TEXT = 500

function str(v: unknown, max: number = MAX_TEXT): string | null { return typeof v === 'string' ? v.slice(0, max) : null }

/**
 * Bestand herkennen aan app, soort en versie. Een ander bestand (zoals een volledige back-up) = not_persons;
 * een beschadigd of onbekend personenbestand = bad_file.
 */
export function parsePersonsFile(text: string): ParseResult {
  let o: unknown
  try { o = JSON.parse(text) } catch { return { ok: false, error: 'bad_file' } }
  if (o == null || typeof o !== 'object' || Array.isArray(o)) return { ok: false, error: 'bad_file' }
  const r = o as Record<string, unknown>
  if (r.app !== 'habit-tracker' || r.soort !== PERSONS_SOORT) return { ok: false, error: 'not_persons' }
  if (r.versie !== PERSONS_VERSIE || !Array.isArray(r.persons) || r.persons.length > MAX_PERSONS) return { ok: false, error: 'bad_file' }
  const persons: SharedPerson[] = []
  for (const x of r.persons as unknown[]) {
    if (x == null || typeof x !== 'object') return { ok: false, error: 'bad_file' }
    const p = x as Record<string, unknown>
    const name = str(p.name, 80)?.trim() ?? ''
    if (name === '') return { ok: false, error: 'bad_file' }
    const lines: { time: string; text: string }[] = []
    if (p.lines != null) {
      if (!Array.isArray(p.lines)) return { ok: false, error: 'bad_file' }
      for (const l of (p.lines as unknown[]).slice(0, MAX_LINES)) {
        const t = str((l as Record<string, unknown> | null)?.time, 6), tx = str((l as Record<string, unknown> | null)?.text)
        if (t == null || !validHm(t) || tx == null) return { ok: false, error: 'bad_file' }
        if (tx.trim() !== '') lines.push({ time: t, text: tx.trim() })
      }
    }
    const habits = parseHabits(p.habits)
    if (habits == null) return { ok: false, error: 'bad_file' }
    persons.push({ name, emoji: str(p.emoji, 16) ?? '', about: (str(p.about) ?? '').trim(), lines, habits, key: str(p.key, 80) })
  }
  if (r.type != null && r.type !== 'persons') return { ok: false, error: 'bad_file' }
  const loose = parseHabits(r.habits)
  if (loose == null) return { ok: false, error: 'bad_file' }
  return { ok: true, file: { app: 'habit-tracker', soort: 'personen', versie: 1, type: 'persons', geexporteerd: str(r.geexporteerd, 40) ?? '', persons, habits: loose } }
}

/** Lijst habits uit het bestand; null = ongeldig. */
function parseHabits(v: unknown): SharedHabit[] | null {
  const habits: SharedHabit[] = []
  if (v == null) return habits
  if (!Array.isArray(v)) return null
  for (const hx of (v as unknown[]).slice(0, MAX_HABITS)) {
    if (hx == null || typeof hx !== 'object') return null
    const h = hx as Record<string, unknown>
    const hn = str(h.name, 80)?.trim() ?? ''
    if (hn === '') return null
    const time = h.time == null ? null : str(h.time, 6)
    if (time != null && !validHm(time)) return null
    if (h.time != null && time == null) return null
    const days = h.days == null ? [] : Array.isArray(h.days) ? (h.days as unknown[]) : null
    if (days == null || !days.every(d => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 7)) return null
    const goal = h.goal == null ? null : str(h.goal)
    habits.push({ name: hn, time, days: [...new Set(days as number[])].sort((a, b) => a - b), goal: goal != null && goal.trim() !== '' ? goal.trim() : null })
  }
  return habits
}

export interface ImportPlan { fresh: SharedPerson[]; skipped: SharedPerson[]; loose: SharedHabit[] }

/**
 * Wat een import zou doen, zonder iets te veranderen: een persoon wordt overgeslagen als er al een persoon is met dezelfde
 * naam (zie personNameKey; ook een standaardpersoon) of dezelfde sleutel, of als hij eerder in hetzelfde bestand staat.
 */
export function planImport(db: Db, file: PersonsFile): ImportPlan {
  const names = new Set(db.persons.map(p => personNameKey(p.name(db.lang))))
  const keys = new Set(db.persons.map(p => p.key).filter((k): k is string => k != null))
  const fresh: SharedPerson[] = [], skipped: SharedPerson[] = []
  for (const p of file.persons) {
    const n = personNameKey(p.name)
    if (names.has(n) || (p.key != null && keys.has(p.key))) { skipped.push(p); continue }
    names.add(n); fresh.push(p)
  }
  // losse habits: alleen nieuw als de naam nog niet in de bibliotheek staat (bestaande habits worden nooit overschreven)
  const lib = new Set(db.library().map(h => habitNameKey(h.name(db.lang))))
  const loose: SharedHabit[] = []
  for (const h of file.habits ?? []) { const k = habitNameKey(h.name); if (!lib.has(k)) { lib.add(k); loose.push(h) } }
  return { fresh, skipped, loose }
}

/**
 * Voert de import uit: alleen toevoegen. Losse habits (briefing 9) komen in Inspiratie, bovenaan Zonder map. Een nieuwe persoon komt achteraan. Een habit met een naam die al in de bibliotheek
 * staat, wordt gekoppeld (eigen kopie bij de persoon, de bibliotheekhabit blijft ongewijzigd); anders wordt het een nieuwe
 * habit van die persoon (niet in Habits). Geeft het aantal toegevoegde personen terug (0 = niets veranderd).
 */
export function applyImport(db: Db, file: PersonsFile): number {
  const { fresh, loose } = planImport(db, file)
  for (const sh of loose) { const h = db.createInInspiration(sh.name, sh.time, new Set(sh.days), null); h.goal = sh.goal }
  for (const sp of fresh) {
    const p = new Person(newId('p'), {
      customName: sp.name, customAbout: sp.about !== '' ? sp.about : null,
      customLines: [...sp.lines].sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0)).map(l => new Line(l.time, l.text)),
      customEmoji: sp.emoji !== '' ? sp.emoji : null,
    })
    db.persons.push(p)
    const seen = new Set<string>()
    for (const sh of sp.habits) {
      const k = habitNameKey(sh.name); if (seen.has(k)) continue; seen.add(k)
      const lib = db.library().find(h => habitNameKey(h.name(db.lang)) === k)
      if (lib != null) { HabitLinks.addToPerson(db, p.id, lib.id); continue }
      const h = new Habit(newId(), { customName: sh.name, times: sh.time != null ? [sh.time] : [], days: new Set(sh.days), active: false,
        source: `person:${p.id}`, inLibrary: false, folderId: NEW_FOLDER, goal: sh.goal, created: Date.now() })
      db.habits.push(h); p.habitIds.push(h.id)
    }
  }
  return fresh.length + loose.length
}

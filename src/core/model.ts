/*
 * Datamodel 2.0 (port van Model.kt): één bron van waarheid voor habits, categorieën, afvinkingen en personen.
 * Puur TypeScript (geen DOM), zodat alle regels met unit-tests te controleren zijn.
 * Namen van klassen en methoden zijn dezelfde als in Kotlin. Afwijkingen:
 * - Kotlin-sets zijn `Set`, maps zijn `Map` (invoegvolgorde blijft), paren zijn tuples `[a, b]`.
 * - Folder: het veld `name` heet hier `customName` (anders botst het met de methode `name(lang)`).
 * - `month(first)` krijgt een datumsleutel ("yyyy-MM-dd") in plaats van een LocalDate.
 * - De geneste klassen van Db (TodayParts, Removed, RemovedTask, RemovedCategory, RemovedPerson, MonthRow) staan los op het hoogste niveau.
 */
import { BG_DEFAULTS } from './backgrounds'
import { I18n, LANG_KEYS, trl } from './i18n'
import { OLD_GOALS, OLD_PEOPLE_1226 } from './oldgoals'
import { ALL_DAYS, HM_RE, addDaysKey, toMin, hmFromMin, validHm, weekday as weekdayOf, zonedEpoch, localZone, today as todayKey } from './dates'
import {
  STD_CATEGORIES, STD_HABITS, STD_PEOPLE, STD_FOLDERS, PERSON_REC, OLD_ICONS_54, STD_SORT_KEYS,
  stdHabit, stdPerson, StdPerson,
} from './content'
import { HabitLinks } from './links'

export { ALL_DAYS } from './dates'
export { STD_FOLDERS, StdFolder } from './content'

/** Filterwaarde "Alles". */
export const ALL = ''

export function newId(prefix: string = 'h'): string {
  return prefix + Date.now().toString(36) + Math.floor(Math.random() * 1_679_615).toString(36)
}
/** 4.9: aanmaakmoment uit een id van [newId] (habit "h…" of persoon "p…"); 0 als dat niet kan. */
export function createdFromId(id: string): number {
  if ((id[0] !== 'h' && id[0] !== 'p') || id.length < 9) return 0
  const s = id.substring(1, 9)
  if (!/^[+-]?[0-9a-zA-Z]+$/.test(s)) return 0
  const ms = parseInt(s, 36)
  if (!Number.isFinite(ms)) return 0
  return ms >= 1_300_000_000_000 && ms <= Date.now() + 86_400_000 ? ms : 0
}

/**
 * 5.4: sorteersleutel op achternaam: "Albert Einstein" → "Einstein Albert", "Vincent van Gogh" → "Gogh Vincent".
 * Tussenvoegsels en achtervoegsels (jr., sr., II) tellen niet mee; een naam van één woord blijft zoals hij is.
 */
const NAME_PARTICLES = new Set(['van', 'de', 'der', 'den', 'het', "'t", 'te', 'ten', 'ter', 'da', 'di', 'du', 'do', 'dos', 'das', 'von', 'zu', 'la', 'le', 'del', 'della', 'des', 'al', 'el', 'bin', 'ibn', 'mac', 'st.'])
const NAME_SUFFIXES = new Set(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv'])
export function surnameKey(name: string): string {
  const w = name.trim().split(/\s+/).filter(x => x.length > 0)
  while (w.length > 1 && NAME_SUFFIXES.has(w[w.length - 1].toLowerCase().replace(/,+$/, ''))) w.pop()
  if (w.length <= 1) return name.trim()
  const rest = w.slice(0, -1).filter(x => !NAME_PARTICLES.has(x.toLowerCase()))
  return (w[w.length - 1] + ' ' + rest.join(' ')).trim()
}
/** 4.9: sorteren in Habits. 5.2: "manual" = eigen volgorde (slepen). */
export const SORTS = ['az', 'za', 'new', 'old', 'manual']
/** 5.4: sorteerkeuzes in Maand: eerst "op kleur", dan dezelfde als in de andere tabbladen. */
export const MONTH_SORTS = ['color', ...SORTS]
/** Briefing 11: zo veel dagen volgorde van Gedaan bewaren. */
export const DONE_ORDER_DAYS = 62
/** Sleutel van een afgevinkte habit in de volgorde van Gedaan. */
export function doneKeyHabit(habitId: string, time: string | null): string { return `h:${habitId}|${time ?? ''}` }
export const BLOCKS = ['timed', 'untimed', 'tasks', 'done']     // 5.8: 'done' = Gedaan, standaard onderaan
/** 4.3/5.6: pastelkleuren voor mappen (hex, zonder #), 19 tinten in regenboogvolgorde. */
export const PASTELS = ['F8D0C8', 'FADCC6', 'EBD8C8', 'F3E3C3', 'F7EBB5', 'E3E7CC', 'E6F0B8', 'DCEBC5', 'D3ECD9', 'C6E5DA',
  'C9ECE6', 'CFE4F4', 'CDD6F4', 'D8D2F4', 'DCD8E6', 'E0D6F2', 'F2D9EC', 'F6D6DC', 'E4E1DC']
export const TASK_MAX = 100
export const NEW_FOLDER = 'folder:new'
/** E (11 dec): gecombineerd filter in Habits en Maand. Binnen categorieën OF, binnen mappen OF, ertussen EN. Leeg = alles. */
export interface HabitFilter { cats: readonly string[]; folders: readonly string[] }
/** Eén categorie (Dag) of een gecombineerd filter (Habits, Maand). */
export type FilterArg = string | HabitFilter
export function catPass(f: FilterArg, categoryId: string | null): boolean {
  return typeof f === 'string' ? f === ALL || categoryId === f : f.cats.length === 0 || (categoryId != null && f.cats.includes(categoryId))
}
export function folderPass(f: FilterArg, folderId: string | null | undefined): boolean {
  return typeof f === 'string' || f.folders.length === 0 || f.folders.includes(folderId ?? NEW_FOLDER)
}
export function filterOff(f: FilterArg): boolean { return typeof f === 'string' ? f === ALL : f.cats.length === 0 && f.folders.length === 0 }
/** 5.6: tijden vóór 04:00 horen bij de nacht. */
export const NIGHT_END = 4 * 60

/* ---------------- kleine hulpjes ---------------- */

function sameSet<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean {
  if (a.size !== b.size) return false
  for (const x of a) if (!b.has(x)) return false
  return true
}
function eqIgnoreCase(a: string, b: string): boolean { return a.toLowerCase() === b.toLowerCase() }
function distinct<T>(l: readonly T[]): T[] { return [...new Set(l)] }
function sortedBy<T>(l: readonly T[], key: (x: T) => string): T[] {
  return [...l].sort((a, b) => { const x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : 0 })
}
function coerceAtMost(n: number, max: number): number { return n > max ? max : n }
function coerceIn(n: number, min: number, max: number): number { return n < min ? min : n > max ? max : n }
function collator(lang: string): Intl.Collator { return new Intl.Collator(I18n.locale(lang), { sensitivity: 'base' }) }
function removeAll<T>(l: T[], pred: (x: T) => boolean): boolean {
  let changed = false
  for (let i = l.length - 1; i >= 0; i--) if (pred(l[i])) { l.splice(i, 1); changed = true }
  return changed
}
function removeItem<T>(l: T[], x: T): boolean { const i = l.indexOf(x); if (i < 0) return false; l.splice(i, 1); return true }
function insertAt<T>(l: T[], i: number, x: T): void { l.splice(i, 0, x) }
function move<T>(l: T[], from: number, to: number): void { const [x] = l.splice(from, 1); l.splice(to, 0, x) }

export function checkKey(date: string, habitId: string, time: string | null | undefined): string { return `${date}|${habitId}|${time ?? ''}` }

/**
 * 5.6 (één regel voor A2 en A3): een tijdstip dat normaal overdag of 's avonds valt (vanaf 04:00) en voor één dag
 * naar 00:00–03:59 is verschoven, ligt na middernacht en komt dus op de volgende dag te staan.
 */
export function nightCarry(std: string | null | undefined, shown: string | null | undefined): boolean {
  return std != null && shown != null && HM_RE.test(std) && HM_RE.test(shown) && toMin(std) >= NIGHT_END && toMin(shown) < NIGHT_END
}
/** Moment van een regel: de getoonde tijd op zijn eigen dag, of op de dag erna als hij na middernacht is verschoven. */
export function slotEpoch(date: string, std: string, shown: string, zone: string = localZone()): number {
  return zonedEpoch(nightCarry(std, shown) ? addDaysKey(date, 1) : date, shown, zone)
}
export function normTimes(t: Iterable<string | null | undefined>): string[] {
  const l: string[] = []
  for (const x of t) if (x != null && HM_RE.test(x)) l.push(x)
  return distinct(l).sort()
}
/**
 * 5.6: voorstel voor "+ Tijd": een uur na de laatste tijd, maar nooit een tijd die er al is.
 * Is het uur erna bezet of voorbij middernacht, dan het eerstvolgende vrije hele uur (rondom), dan halve uren, enz.
 */
export function suggestNextTime(times: Iterable<string>): string | null {
  const used = new Set<number>(); for (const t of times) used.add(toMin(t))
  if (used.size === 0) return null
  const last = Math.max(...used)
  if (last + 60 < 24 * 60 && !used.has(last + 60)) return hmFromMin(last + 60)
  for (const step of [60, 30, 15, 5, 1]) {
    const start = (Math.floor(last / step) + 1) * step
    for (let k = 0; k < Math.floor(24 * 60 / step); k++) { const m = (start + k * step) % (24 * 60); if (m % step === 0 && !used.has(m)) return hmFromMin(m) }
  }
  return null
}

/* ---------------- klassen ---------------- */

/** B11 (11 dec): standaardicoon van een categorie. */
export const DEFAULT_CATEGORY_ICON = '🌱'

export class Category {
  readonly id: string
  readonly key: string | null
  customName: string | null
  emoji: string | null
  constructor(id: string, key: string | null, customName: string | null = null, emoji: string | null = null) {
    this.id = id; this.key = key; this.customName = customName; this.emoji = emoji
  }
  /** B11 (11 dec): zonder eigen keuze is het icoon het zaadplantje. */
  get icon(): string { return this.emoji != null && this.emoji !== '' ? this.emoji : DEFAULT_CATEGORY_ICON }
  /** Standaardcategorieën wisselen mee met de taal; een zelf gekozen naam blijft in elke taal. */
  name(lang: string): string { return this.customName ?? STD_CATEGORIES.find(c => c[0] === this.key)?.[1].of(lang) ?? '?' }
}

export interface HabitInit {
  key?: string | null; customName?: string | null; times?: string[]; days?: Set<number>; categoryId?: string | null; active?: boolean
  source?: string; legacyIcon?: string | null; legacyEmoji?: string | null; inLibrary?: boolean; folderId?: string | null; goal?: string | null
  startDate?: string | null; below?: boolean; created?: number; origin?: string | null; icon?: string | null; pickedFrom?: string | null; libraryHabitId?: string | null
  onceDates?: string[]; skipDates?: string[]
}
export class Habit {
  readonly id: string
  /** standaardsuggestie (vertaald) of null */
  key: string | null
  /** eigen naam: wordt niet vertaald */
  customName: string | null
  /** tijdstippen "HH:mm" (gesorteerd); leeg = geen melding. Elk tijdstip = eigen afvinkregel. */
  times: string[]
  days: Set<number>
  categoryId: string | null
  /** actief in de planning (verschijnt in Dag) */
  active: boolean
  /** "standard" | "own" | "person:<id>" */
  source: string
  legacyIcon: string | null
  legacyEmoji: string | null
  /** staat in de bibliotheek (Habits) */
  inLibrary: boolean
  /** map in Habits (alleen overzicht; los van categorieën) */
  folderId: string | null
  /** Doel (optioneel), klein onder de naam */
  goal: string | null
  /** eerste dag in Dag ("yyyy-MM-dd"); null = onbekend (oude data), dan geen grens */
  startDate: string | null
  /** zonder tijdstip: onder het kader met tijden (anders erboven) */
  below: boolean
  /** 4.9: aangemaakt (ms sinds 1970); 0 = standaardhabit of onbekend */
  created: number
  /** 4.9: kopie van deze habit bij een persoon (alleen om de boekjes-knop te tonen) */
  origin: string | null
  /** 5.4: icoon (één emoji) links van de naam in Dag; null = geen icoon */
  icon: string | null
  /** 5.4 (alleen om oude gegevens in te lezen; zie HabitLinks.migrate) */
  pickedFrom: string | null
  /** 5.5: habit bij een persoon: verwijst naar deze habit in de bibliotheek (alleen herkennen, nooit synchroniseren) */
  libraryHabitId: string | null
  /** Vandaag-lijst: eenmalig gepland op deze dagen (plus), los van de vaste weekdagen. */
  onceDates: string[]
  /** Vandaag-lijst: op deze dagen overgeslagen (min), terwijl de vaste weekdagen hem plannen. */
  skipDates: string[]
  constructor(id: string, o: HabitInit = {}) {
    this.id = id
    this.key = o.key ?? null; this.customName = o.customName ?? null; this.times = o.times ?? []; this.days = o.days ?? new Set(ALL_DAYS)
    this.categoryId = o.categoryId ?? null; this.active = o.active ?? false; this.source = o.source ?? 'own'
    this.legacyIcon = o.legacyIcon ?? null; this.legacyEmoji = o.legacyEmoji ?? null; this.inLibrary = o.inLibrary ?? true
    this.folderId = o.folderId ?? null; this.goal = o.goal ?? null; this.startDate = o.startDate ?? null; this.below = o.below ?? false
    this.created = o.created ?? 0; this.origin = o.origin ?? null; this.icon = o.icon ?? null; this.pickedFrom = o.pickedFrom ?? null
    this.libraryHabitId = o.libraryHabitId ?? null
    this.onceDates = [...new Set(o.onceDates ?? [])].sort(); this.skipDates = [...new Set(o.skipDates ?? [])].sort()
  }
  /** Eerste tijdstip; zetten vervangt alle tijden door deze ene. */
  get time(): string | null { return this.times[0] ?? null }
  set time(v: string | null) { this.times = v == null ? [] : [v] }
  name(lang: string): string { return this.customName ?? stdHabit(this.key)?.name.of(lang) ?? '' }
  hint(lang: string): string | null { return this.customName == null ? stdHabit(this.key)?.hint.of(lang) ?? null : null }
  copy(): Habit {
    return new Habit(this.id, { key: this.key, customName: this.customName, times: [...this.times], days: new Set(this.days), categoryId: this.categoryId,
      active: this.active, source: this.source, legacyIcon: this.legacyIcon, legacyEmoji: this.legacyEmoji, inLibrary: this.inLibrary, folderId: this.folderId,
      goal: this.goal, startDate: this.startDate, below: this.below, created: this.created, origin: this.origin, icon: this.icon,
      pickedFrom: this.pickedFrom, libraryHabitId: this.libraryHabitId, onceDates: [...this.onceDates], skipDates: [...this.skipDates] })
  }
}

/** 5.6.1: een verwijderde habit met zijn laatste instellingen en de personen waar hij bij stond ([links]: persoon-id en plek). */
export class Archived {
  readonly habit: Habit; readonly links: [string, number][]; readonly at: number
  constructor(habit: Habit, links: [string, number][], at: number) { this.habit = habit; this.links = links; this.at = at }
}

/** Afvinking: per datum, met momentopname van naam en categorie (blijft ook als de habit later verandert). */
export class Check {
  readonly habitId: string; readonly date: string; readonly name: string; readonly categoryId: string | null; readonly categoryName: string | null; readonly time: string | null
  constructor(habitId: string, date: string, name: string, categoryId: string | null, categoryName: string | null, time: string | null = null) {
    this.habitId = habitId; this.date = date; this.name = name; this.categoryId = categoryId; this.categoryName = categoryName; this.time = time
  }
  get key(): string { return checkKey(this.date, this.habitId, this.time) }
}

/**
 * Eén regel in Dag. [owner] is alleen gezet bij een regel van gisteren die na middernacht valt (5.6):
 * die staat vandaag in Dag, maar afvinken en de tijd horen bij [owner].
 */
export class Slot {
  readonly habit: Habit; readonly time: string | null; readonly owner: string | null
  constructor(habit: Habit, time: string | null, owner: string | null = null) { this.habit = habit; this.time = time; this.owner = owner }
  get id(): string { return `${this.habit.id}|${this.time ?? ''}` + (this.owner != null ? `|${this.owner}` : '') }
  dateOn(date: string): string { return this.owner ?? date }
}

export class Line {
  readonly time: string; readonly text: string
  constructor(time: string, text: string) { this.time = time; this.text = text }
}

export interface PersonInit { key?: string | null; customName?: string | null; customAbout?: string | null; customLines?: Line[] | null; habitIds?: string[]; customEmoji?: string | null }
export class Person {
  readonly id: string
  /** bekende persoon (vertaalde inhoud) of null */
  key: string | null
  customName: string | null
  customAbout: string | null
  customLines: Line[] | null
  readonly habitIds: string[]
  /** "" = bewust geen icoon; null = standaardicoon */
  customEmoji: string | null
  constructor(id: string, o: PersonInit = {}) {
    this.id = id; this.key = o.key ?? null; this.customName = o.customName ?? null; this.customAbout = o.customAbout ?? null
    this.customLines = o.customLines ?? null; this.habitIds = o.habitIds ?? []; this.customEmoji = o.customEmoji ?? null
  }
  private get std(): StdPerson | undefined { return stdPerson(this.key) }
  name(_lang: string): string { return this.customName ?? this.std?.name ?? '' }
  /** 5.5: sorteersleutel op achternaam. Bekende personen (met hun eigen naam) hebben een vaste sleutel. */
  sortKey(lang: string): string {
    if (this.customName == null) { const k = this.std?.key; if (k != null && k in STD_SORT_KEYS) return STD_SORT_KEYS[k] }
    return surnameKey(this.name(lang))
  }
  about(lang: string): string { return this.customAbout ?? this.std?.about.of(lang) ?? '' }
  /** Leeg = smiley met plus (nog geen icoon gekozen). */
  emoji(): string { return this.customEmoji ?? this.std?.emoji ?? '' }
  /** Dagschema, altijd gesorteerd op tijd. Alleen weergave. */
  lines(lang: string): Line[] {
    return sortedBy(this.customLines ?? this.std?.lines.map(([t, x]) => new Line(t, x.of(lang))) ?? [], l => l.time)
  }
}

export class Settings {
  lang = 'nl'
  paused = false
  /** false = Dag staat op tijdstip; true = na de eerste keer slepen geldt de eigen volgorde. */
  customOrder = false
  /** 4.9: sortering in Habits: "az", "za", "new" (standaard), "old" of "manual". */
  sort = 'new'
  /** 4.9: sortering in Inspiratie (personen). */
  personSort = 'new'
  /** Startmappen zijn eenmalig aangemaakt. */
  foldersSeeded = false
  /** 4.9: habits van personen zijn eenmalig losgemaakt van die in Habits. */
  personCopies = false
  /** "auto", "light" of "dark". */
  theme = 'auto'
  /** Niet meer gebruikt sinds 3.4; blijft voor oude exports. */
  looseExpanded = true
  /** Geluid bij afvinken. */
  sound = true
  goalsFromHints = false
  startDates = false
  todayZones = false
  /** 4.0: Taken opengeklapt (standaard open) en Archief opengeklapt (standaard dicht). */
  tasksOpen = true
  /** 4.0: volgorde van de drie blokken in Dag. */
  blocks: string[] = [...BLOCKS]
  blocksSeeded = false
  /** Teller voor de archiefvolgorde van taken. */
  taskSeq = 0
  /** 4.3: groepen in Dag opengeklapt. */
  timedOpen = true
  untimedOpen = true
  /** 4.3: regenboogkleurige voortgangsbalk. */
  rainbow = false
  /** 4.5: quote-blok. */
  quotes = false
  /** 5.5: "compact" of "large". */
  dayView = 'compact'
  /** "hand" of "standard". */
  dayFont = 'hand'
  /** 5.5: aantal keer dat de app is geopend (uitleg in Dag alleen de eerste 5 openingen). */
  introOpens = 0
  /** 5.6: aantal sleep- of klapacties terwijl de uitleg er stond. */
  introActs = 0
  /** 5.8 (audit G4/G5): tijdstip (ms) van de laatste export; 0 = nog nooit. */
  lastExport = 0
  /** 5.8: tijdstip (ms) waarop de export-herinnering het laatst is weggetikt (of het eerste gebruik); 0 = nog niet gezet. */
  exportNag = 0
  /** 5.5: eigen volgorde in Maand bij "Handmatig" (habit-id's). */
  monthOrder: string[] = []
  /** 5.6: welke kalenders in Maand zijn uitgeklapt. */
  monthOpen: Set<string> = new Set()
  /** Briefing 7: gepauzeerde categorieën (id's). Hun habits staan niet in Dag en sturen geen meldingen; bewaard blijft alles. */
  pausedCategories: Set<string> = new Set()
  migrated55 = false
  /** 5.4: "color" of een van SORTS. */
  monthSort = 'color'
  iconsSeeded = false
  pickedSeeded = false
  /** 5.4: verwijderde standaardpersonen (sleutels). */
  removedPeople: Set<string> = new Set()
  /** 5.6.1: verwijderde standaardhabits (sleutels). */
  removedHabits: Set<string> = new Set()
  /** 5.6.1: groep "Archief" onderaan Maand uitgeklapt. */
  monthArchiveOpen = false
  /** 11 dec: transparantie van kaarten en balkjes (0-60 %) en zichtbaarheid van de achtergrondafbeelding (0-100 %). */
  bgCards: number = BG_DEFAULTS.cards
  bgImage: number = BG_DEFAULTS.image
  /** 12-2026: de inspiratiebibliotheek is eenmalig bijgewerkt (zie Db.migratePeople1226). */
  people1226 = false
}

/** Lettertype van de dagplanning (DayFonts uit Ui.kt; alleen de pure delen). */
export const DayFonts = {
  HAND: 'hand',
  STANDARD: 'standard',
  scale(font: string): number { return font === DayFonts.STANDARD ? 0.76 : 1 },
  /** Oude keuzes ("serif" uit 5.5) worden het standaardlettertype; al het andere: handschrift. */
  migrate(stored: string | null | undefined): string { return stored === DayFonts.STANDARD || stored === 'serif' ? DayFonts.STANDARD : DayFonts.HAND },
}

/**
 * Taak (4.0): eenmalig, alleen in Dag. Eén record dat van "active" naar "archived" gaat en terug (nooit gekopieerd).
 * [day] = de geplande dag (5.8: mag in de toekomst liggen); [seq] = archiefvolgorde (hoger = later gearchiveerd = bovenaan).
 * 5.8: [dueTime] = optionele tijd "HH:mm" (lokale tijd; null = geen tijd), [doneOn] = dag waarop hij is afgerond (null = niet,
 * of afgerond vóór 5.8). Taken tellen nooit mee als habit en worden niet herhaald.
 */
export class Task {
  readonly id: string; text: string; done: boolean; status: string; day: string; seq: number
  dueTime: string | null; doneOn: string | null
  /** Briefing 13: elke afronding als datum (oplopend, uniek), zoals afvinkingen bij habits. Terugzetten voegt er een toe. */
  completions: string[]
  constructor(id: string, text: string, done: boolean = false, status: string = 'active', day: string = '', seq: number = 0,
    dueTime: string | null = null, doneOn: string | null = null, completions: string[] | null = null) {
    this.id = id; this.text = text; this.done = done; this.status = status; this.day = day; this.seq = seq
    this.dueTime = dueTime; this.doneOn = doneOn
    // oude taken (vóór briefing 13): één afronding op de afrondingsdag, of (zonder doneOn) op de geplande dag
    this.completions = completions != null ? [...new Set(completions)].sort() : done ? [doneOn ?? day].filter(x => x !== '') : []
  }
  get active(): boolean { return this.status === 'active' }
  /** Dag die telt bij opschonen: de afrondingsdag, of (oude taken zonder) de geplande dag. */
  get finishedDay(): string { return this.doneOn ?? this.day }
}

/**
 * Map in Habits: alleen om overzicht te houden. "Ongesorteerd" ([NEW_FOLDER]) is de vaste standaardmap: altijd bovenaan.
 * Let op: het Kotlin-veld `name` heet hier `customName`.
 */
export class Folder {
  readonly id: string
  customName: string | null
  expanded: boolean
  readonly key: string | null
  /** 4.3: pastelkleur (hex "RRGGBB", zie PASTELS) of null. */
  color: string | null
  constructor(id: string, customName: string | null = null, expanded: boolean = true, key: string | null = null, color: string | null = null) {
    this.id = id; this.customName = customName; this.expanded = expanded; this.key = key; this.color = color
  }
  get system(): boolean { return this.id === NEW_FOLDER }
  /** Startmappen vertalen mee; een zelf gekozen of hernoemde naam niet. */
  name(lang: string): string {
    return this.system ? trl(lang, 'unsorted') : this.customName ?? STD_FOLDERS.find(f => f.key === this.key)?.name.of(lang) ?? ''
  }
}

/** Regels van Dag in twee habitblokken: zonder tijd (eigen volgorde) en met tijd (op tijd). */
/** D (11 dec): probeer-modus voor één dag. [personId] null = eigen schema; [done] = persoonId -> afgevinkte habit-ids. */
export interface DayOverride { date: string; personId: string | null; done: Record<string, string[]> }

export class TodayParts {
  readonly untimed: Slot[]; readonly timed: Slot[]
  constructor(untimed: Slot[], timed: Slot[]) { this.untimed = untimed; this.timed = timed }
  get all(): Slot[] { return [...this.untimed, ...this.timed] }
}
export class RemovedTask { readonly index: number; readonly task: Task; constructor(index: number, task: Task) { this.index = index; this.task = task } }
export class RemovedCategory {
  readonly index: number; readonly category: Category; readonly habitIds: string[]
  constructor(index: number, category: Category, habitIds: string[]) { this.index = index; this.category = category; this.habitIds = habitIds }
}
/** [linkedFrom]: habits bij personen die op het moment van verwijderen naar deze habit in de bibliotheek verwezen. */
export class Removed {
  readonly index: number; readonly habit: Habit; readonly links: [string, number][]; readonly linkedFrom: string[]
  constructor(index: number, habit: Habit, links: [string, number][], linkedFrom: string[] = []) { this.index = index; this.habit = habit; this.links = links; this.linkedFrom = linkedFrom }
}
export class RemovedPerson { readonly index: number; readonly person: Person; constructor(index: number, person: Person) { this.index = index; this.person = person } }
/** days = helemaal gedaan (alle tijdstippen), partial = een deel van de tijdstippen afgevinkt. */
export class MonthRow {
  readonly habitId: string; readonly name: string; readonly days: Set<number>; readonly partial: Set<number>; readonly archived: boolean
  constructor(habitId: string, name: string, days: Set<number>, partial: Set<number> = new Set(), archived: boolean = false) {
    this.habitId = habitId; this.name = name; this.days = days; this.partial = partial; this.archived = archived
  }
}

/* ---------------- Db ---------------- */

export class Db {
  categories: Category[] = []
  habits: Habit[] = []
  /** sleutel "datum|habitId|tijd" */
  checks: Map<string, Check> = new Map()
  persons: Person[] = []
  settings: Settings = new Settings()
  /** [0] is altijd "Ongesorteerd" */
  folders: Folder[] = []
  tasks: Task[] = []
  /** Tijd op één dag: "datum|habitId|standaardtijd" -> "HH:mm". De standaardtijd van de habit verandert nooit. */
  dayTimes: Map<string, string> = new Map()
  /** 5.6.1: verwijderde habits met afvinkgeschiedenis (nieuwste eerst). */
  archive: Archived[] = []
  /**
   * Briefing 11: volgorde in Gedaan per dag: datum -> sleutels ("h:habitId|tijd" of "t:taakId"), bovenaan eerst. Een nieuwe afvinking
   * komt bovenaan; slepen binnen Gedaan verandert de volgorde. Alleen de laatste [DONE_ORDER_DAYS] dagen worden bewaard.
   */
  doneOrder: Map<string, string[]> = new Map()
  /**
   * D (11 dec) "Leef vandaag als": de enige opgeslagen waarde van deze functie. Geldt alleen op [DayOverride.date]; daarna vervalt hij.
   * Tijdelijke vinkjes staan alleen in [DayOverride.done] en komen nooit in checks, Maand of statistieken.
   */
  dayOverride: DayOverride | null = null

  folder(id: string | null | undefined): Folder | undefined { return this.folders.find(f => f.id === id) }
  get lang(): string { return this.settings.lang }
  habit(id: string | null | undefined): Habit | undefined { return id == null ? undefined : this.habits.find(h => h.id === id) }
  category(id: string | null | undefined): Category | undefined { return id == null ? undefined : this.categories.find(c => c.id === id) }
  person(id: string | null | undefined): Person | undefined { return id == null ? undefined : this.persons.find(p => p.id === id) }
  categoryName(id: string | null | undefined): string | null { return this.category(id)?.name(this.lang) ?? null }

  /* ---------------- standaardinhoud ---------------- */

  static stdHabitId(key: string): string { return `std:${key}` }
  static stdCategoryId(key: string): string { return `cat:${key}` }
  static stdPersonId(key: string): string { return `person:${key}` }
  /** Nieuwe, lege database met standaardcategorieën, -suggesties (inactief) en bekende personen. */
  static seeded(lang: string = 'nl'): Db { const d = new Db(); d.settings.lang = lang; d.addMissingDefaults(); return d }
  /** 5.6: aantal sleep-/klapacties waarna de uitleg in Dag verdwijnt. */
  static readonly INTRO_ACTS = 2
  /** 5.5: aantal app-openingen waarin de uitleg in Dag nog staat. */
  static readonly INTRO_OPENS = 5
  /** 5.8 (audit G4/G5): na zoveel dagen zonder export komt er een rustige herinnering. */
  static readonly EXPORT_DAYS = 30

  /** Export gemaakt: datum bewaren (zichtbaar in Instellingen) en de herinnering wegnemen. */
  markExported(now: number): void { this.settings.lastExport = now; this.settings.exportNag = now }
  /** Herinnering weggetikt: over [EXPORT_DAYS] dagen opnieuw. */
  snoozeExport(now: number): void { this.settings.exportNag = now }
  /**
   * Is een export-herinnering op zijn plaats? Alleen als er eigen gegevens zijn (afvinkingen of to-do's) en de laatste export
   * (of het wegtikken, of het eerste gebruik) langer dan [EXPORT_DAYS] dagen geleden is.
   */
  exportDue(now: number): boolean {
    const s = this.settings
    if (s.exportNag === 0) return false
    if (this.checks.size === 0 && this.tasks.length === 0) return false
    return now - Math.max(s.lastExport, s.exportNag) > Db.EXPORT_DAYS * 86_400_000
  }

  addMissingDefaults(): void {
    const s = this.settings
    if (!this.folders.some(f => f.system)) insertAt(this.folders, 0, new Folder(NEW_FOLDER))
    // 5.6: startmappen waarvan de vertaalde naam per ongeluk als eigen naam is bewaard, vertalen weer mee
    this.folders.forEach(f => { if (f.customName != null && this.isStdFolderName(f, f.customName)) f.customName = null })
    this.habits.forEach(h => { if (h.folderId != null && this.folder(h.folderId) == null) h.folderId = null })
    for (const [key] of STD_CATEGORIES) if (!this.categories.some(c => c.key === key)) this.categories.push(new Category(Db.stdCategoryId(key), key))
    // 5.6.1: een verwijderde standaardhabit komt niet terug
    removeAll(this.archive, a => this.habits.some(h => h.id === a.habit.id))
    for (const sh of STD_HABITS) {
      if (!sh.key.startsWith('p.') && !s.removedHabits.has(sh.key) && !this.habits.some(h => h.key === sh.key) && !this.archive.some(a => a.habit.key === sh.key)) {
        this.habits.push(new Habit(Db.stdHabitId(sh.key), { key: sh.key, categoryId: this.categories.find(c => c.key === sh.categoryKey)?.id ?? null,
          source: 'standard', inLibrary: !sh.key.startsWith('p.'), goal: sh.hint.of(this.lang), icon: s.iconsSeeded ? sh.emoji : null }))
      }
    }
    if (!s.goalsFromHints) {          // 3.7: de kleine tekst bij standaardhabits wordt een echt Doel
      s.goalsFromHints = true
      this.habits.forEach(h => { if (h.goal == null && h.customName == null) h.goal = stdHabit(h.key)?.hint.of(this.lang) ?? null })
    }
    // web 12-2026: een Doel dat nog letterlijk de oude standaardtekst is (vaak een moment), wordt het nieuwe doel; ook na import van Android
    // (niet bij een kopie van een persoonshabit in Habits: wat de gebruiker heeft overgenomen, wordt nooit overschreven)
    const newGoal = (h: Habit) => { const old = h.key != null && h.customName == null && !(h.inLibrary && h.key.startsWith('p.')) ? OLD_GOALS[h.key] : undefined
      if (old && h.goal != null && old.includes(h.goal)) h.goal = stdHabit(h.key)?.hint.of(this.lang) ?? h.goal }
    this.habits.forEach(newGoal); this.archive.forEach(a => newGoal(a.habit))
    if (!s.todayZones) {              // 3.8: zonder tijdstip boven of onder het kader
      s.todayZones = true; let timedSeen = false
      this.habits.forEach(h => { if (h.active) { if (h.times.length > 0) timedSeen = true; else h.below = timedSeen } })
    }
    if (!s.startDates) {              // 3.7: bestaande actieve habits beginnen op de eerste dag dat er iets is afgevinkt
      s.startDates = true
      let first: string | null = null
      for (const c of this.checks.values()) if (first == null || c.date < first) first = c.date
      this.habits.forEach(h => { if (h.active && h.startDate == null) h.startDate = first })
    }
    if (!s.blocksSeeded) {            // 4.0: één blok zonder tijd; staat waar de meeste habits zonder tijd stonden
      s.blocksSeeded = true
      const loose = this.habits.filter(h => h.active && h.times.length === 0)
      if (loose.length > 0 && loose.filter(h => !h.below).length >= loose.filter(h => h.below).length) this.setBlocks(['untimed', 'timed', 'tasks'])
    }
    s.blocks = s.blocks.filter(b => BLOCKS.includes(b)); BLOCKS.forEach(b => { if (!s.blocks.includes(b)) s.blocks.push(b) })
    s.blocks = distinct(s.blocks)
    if (!s.personCopies) this.splitPersonHabits()
    // 4.9: de habits van een bekend persoon horen alleen bij die persoon; 5.4: een verwijderde standaardpersoon blijft weg
    for (const sp of STD_PEOPLE) if (!this.persons.some(p => p.key === sp.key) && !s.removedPeople.has(sp.key)) this.addStdPerson(sp)
    if (!s.people1226) this.migratePeople1226()
    if (!s.foldersSeeded) {           // eenmalig: standaardsuggesties ingeklapt in startmappen
      s.foldersSeeded = true
      for (const sf of STD_FOLDERS) if (!this.folders.some(f => f.key === sf.key)) {
        const f = new Folder(`folder:${sf.key}`, null, false, sf.key); this.folders.push(f)
        this.habits.filter(h => h.key != null && sf.habitKeys.includes(h.key) && h.folderId == null && h.customName == null).forEach(h => { h.folderId = f.id })
      }
    }
    if (!s.iconsSeeded) {             // 5.4: eenmalig: elke standaardhabit krijgt zijn eigen icoon
      s.iconsSeeded = true
      this.habits.forEach(h => { if (h.icon == null) { const st = stdHabit(h.key); if (st) h.icon = st.emoji } })
    }
    if (!s.pickedSeeded) this.seedPickedFrom()
    if (!s.migrated55) {              // 5.5: eenmalig: vaste koppelingen; oude standaardiconen bijwerken
      s.migrated55 = true
      HabitLinks.migrate(this)
      this.migrateIcons55()
    }
    // 3.4: alles wat nog in geen map staat gaat naar "Ongesorteerd", die altijd bovenaan staat
    this.habits.forEach(h => { if (h.folderId == null) h.folderId = NEW_FOLDER })
    const sys = this.folders.find(f => f.system)
    if (sys && this.folders.indexOf(sys) !== 0) { removeItem(this.folders, sys); insertAt(this.folders, 0, sys) }
  }

  /** Standaardhabit (nieuw record) voor een bekend persoon: met icoon, Doel en de aanbevolen dagen en tijden. */
  private newStdPersonHabit(k: string, personKey: string): Habit | undefined {
    const sh = stdHabit(k); if (!sh) return undefined
    const h = new Habit(this.habit(Db.stdHabitId(k)) == null ? Db.stdHabitId(k) : newId(), { key: k, categoryId: this.categories.find(c => c.key === sh.categoryKey)?.id ?? null,
      source: 'standard', inLibrary: false, goal: sh.hint.of(this.lang), folderId: NEW_FOLDER, icon: sh.emoji })
    this.recommend(h, personKey); this.habits.push(h)
    return h
  }
  private addStdPerson(sp: StdPerson): Person {
    const ids: string[] = []
    for (const k of sp.habitKeys) {
      const id = this.habits.find(h => h.key === k && !h.inLibrary && !this.persons.some(p => p.habitIds.includes(h.id)))?.id ?? this.newStdPersonHabit(k, sp.key)?.id
      if (id != null) ids.push(id)
    }
    const pid = this.person(Db.stdPersonId(sp.key)) == null ? Db.stdPersonId(sp.key) : newId('p')
    const p = new Person(pid, { key: sp.key, habitIds: ids }); this.persons.push(p)
    return p
  }
  /**
   * 5.4: Herstel standaardinhoud. De bekende personen en hun standaardhabits komen terug zoals bij de oplevering.
   * Eigen personen, eigen habits, planning, afvinkingen, categorieën, mappen en instellingen blijven. Geeft het aantal herstelde personen.
   */
  restoreDefaults(): number {
    this.settings.removedPeople.clear()
    for (const sp of STD_PEOPLE) {
      const p = this.persons.find(x => x.key === sp.key) ?? this.addStdPerson(sp)
      p.customName = null; p.customAbout = null; p.customLines = null; p.customEmoji = null
      sp.habitKeys.forEach((k, i) => {
        const sh = stdHabit(k); if (!sh) return
        const h = p.habitIds.map(id => this.habit(id)).find(x => x != null && x.key === k)
        if (h == null) { const n = this.newStdPersonHabit(k, sp.key); if (n) insertAt(p.habitIds, coerceAtMost(i, p.habitIds.length), n.id) }
        else {
          h.customName = null; h.goal = sh.hint.of(this.lang); h.icon = sh.emoji; h.categoryId = this.categories.find(c => c.key === sh.categoryKey)?.id ?? null
          h.times = []; h.days = new Set(); this.recommend(h, sp.key)
        }
      })
      // de standaardhabits weer in hun oorspronkelijke volgorde bovenaan; eigen habits eronder
      const std: string[] = []
      for (const k of sp.habitKeys) { const id = p.habitIds.find(x => this.habit(x)?.key === k); if (id != null) std.push(id) }
      const rest = p.habitIds.filter(x => !std.includes(x))
      p.habitIds.splice(0, p.habitIds.length, ...std, ...rest)
    }
    return STD_PEOPLE.length
  }
  /**
   * 12-2026, eenmalig (settings.people1226; herhaalbaar zonder schade): de bekende personen krijgen de gecorrigeerde inspiratiebibliotheek.
   * - Een habit in Habits (ook een kopie van een persoonshabit) wordt nooit aangepast. Is de standaardnaam van zo'n kopie veranderd,
   *   dan houdt hij zijn oude naam (als eigen naam, in de huidige taal).
   * - Een persoonshabit krijgt de nieuwe dagen en tijden alleen als hij geen eigen naam heeft en nog de oude standaardplanning had
   *   (of nog helemaal ongepland was: geen tijd, elke dag). Het Doel gaat via OLD_GOALS (alleen als het nog een oude standaardtekst is).
   * - Alleen habits die in 12-2026 nieuw zijn komen erbij; een standaardhabit die de gebruiker bij een persoon had weggehaald, komt niet terug.
   * - De standaardhabits komen in de nieuwe volgorde bovenaan; eigen habits van de gebruiker eronder, in hun eigen volgorde.
   * - Darwins middagrust was de gedeelde standaardhabit s06 ("Doe een powernap"); een niet-aangepaste kopie bij Darwin wordt p.darwin.3.
   */
  private migratePeople1226(): void {
    this.settings.people1226 = true
    const O = OLD_PEOPLE_1226, lang = this.lang
    const isOldPlan = (h: Habit, r: readonly [readonly string[], readonly number[]] | undefined) =>
      (h.times.length === 0 && sameSet(h.days, ALL_DAYS)) || (r != null && h.times.join() === normTimes(r[0]).join() && sameSet(h.days, new Set(r[1])))
    const freeze = (h: Habit) => {
      if (!h.inLibrary || h.customName != null || h.key == null || !Object.prototype.hasOwnProperty.call(O.names, h.key)) return
      const was = O.names[h.key][Math.max(0, LANG_KEYS.indexOf(lang))]
      if (was != null && was !== h.name(lang)) h.customName = was
    }
    this.habits.forEach(freeze); this.archive.forEach(a => freeze(a.habit))
    for (const sp of STD_PEOPLE) for (const p of this.persons.filter(x => x.key === sp.key)) {
      const oldKeys = O.keys[sp.key] ?? []
      const mine = () => p.habitIds.map(id => this.habit(id)).filter((h): h is Habit => h != null && !h.inLibrary)
      const slot = (h: Habit) => sp.key === 'darwin' && h.key === 's06' ? 'p.darwin.3' : h.key
      if (sp.key === 'darwin' && !mine().some(h => h.key === 'p.darwin.3')) {
        const nap = mine().find(h => h.key === 's06'), s06 = stdHabit('s06'), d3 = stdHabit('p.darwin.3')
        if (nap && s06 && d3 && nap.customName == null && isOldPlan(nap, O.rec['s06@darwin'])) {
          const stdGoal = nap.goal == null || (OLD_GOALS['s06'] ?? []).includes(nap.goal) || s06.hint.all().includes(nap.goal)
          nap.key = d3.key
          if (stdGoal) nap.goal = d3.hint.of(lang)
          if (nap.icon === s06.emoji) nap.icon = d3.emoji
          const r = PERSON_REC[d3.key]; nap.times = normTimes(r[0]); nap.days = new Set(r[1])
          nap.categoryId = this.categories.find(c => c.key === d3.categoryKey)?.id ?? nap.categoryId
        }
      }
      for (const h of mine()) {
        if (h.key == null || h.customName != null || !sp.habitKeys.includes(h.key)) continue
        const r = PERSON_REC[h.key]
        if (r && isOldPlan(h, O.rec[h.key])) { h.times = normTimes(r[0]); h.days = new Set(r[1]) }
        const oi = O.icons[h.key]; if (oi != null && h.icon === oi) h.icon = stdHabit(h.key)?.emoji ?? h.icon
      }
      const present = new Set(mine().map(slot))
      const wasThere = (k: string) => oldKeys.includes(k) || (k === 'p.darwin.3' && oldKeys.includes('s06'))
      for (const k of sp.habitKeys) if (!present.has(k) && !wasThere(k)) { const n = this.newStdPersonHabit(k, sp.key); if (n) p.habitIds.push(n.id) }
      const ordered: string[] = []
      for (const k of sp.habitKeys) {
        const id = p.habitIds.find(x => !ordered.includes(x) && (() => { const h = this.habit(x); return h != null && !h.inLibrary && slot(h) === k })())
        if (id != null) ordered.push(id)
      }
      p.habitIds.splice(0, p.habitIds.length, ...ordered, ...p.habitIds.filter(x => !ordered.includes(x)))
    }
  }
  /** 5.5: standaardhabits waarvan het icoon nog het oude 5.4-icoon is, krijgen hun nieuwe icoon. */
  private migrateIcons55(): void {
    this.habits.forEach(h => { const sh = stdHabit(h.key); if (!sh || h.key == null) return; if (h.icon != null && h.icon === OLD_ICONS_54[h.key]) h.icon = sh.emoji })
  }
  /**
   * 5.4, eenmalig: een habit bij een persoon die nog nergens aan gekoppeld is, krijgt als bron de habit in Habits met dezelfde naam,
   * categorie en Doel, maar alleen als er precies één zo'n habit is.
   */
  private seedPickedFrom(): void {
    this.settings.pickedSeeded = true
    for (const p of this.persons) for (const id of p.habitIds) {
      const h = this.habit(id); if (!h) continue
      if (h.inLibrary || !h.source.startsWith('person:') || h.pickedFrom != null || h.libraryHabitId != null || this.habits.some(x => x.inLibrary && x.origin === h.id)) continue
      const same = this.library().filter(x => x.origin == null && eqIgnoreCase(x.name(this.lang).trim(), h.name(this.lang).trim()) && x.categoryId === h.categoryId && x.goal === h.goal)
      if (same.length === 1) h.libraryHabitId = same[0].id
    }
  }

  /* ---------------- Dag ---------------- */

  /** Afgevinkt op deze dag en dit tijdstip (weggelaten: het eerste tijdstip van de habit). */
  isChecked(habitId: string, date: string, time: string | null | undefined = this.habit(habitId)?.time): boolean {
    const p = this.overridePerson(date)
    if (p != null && p.habitIds.includes(habitId)) return (this.dayOverride!.done[p.id] ?? []).includes(this.overrideKey(habitId, time))
    return this.checks.has(checkKey(date, habitId, time))
  }

  /* ---------------- D (11 dec): "Leef vandaag als" ---------------- */

  /** De persoon die op [date] wordt uitgeprobeerd (met minstens één habit), of null. */
  overridePerson(date: string): Person | null {
    const o = this.dayOverride; if (o == null || o.personId == null || o.date !== date) return null
    const p = this.person(o.personId); return p != null && this.personHabits(p).length > 0 ? p : null
  }
  personHabits(p: Person): Habit[] { return p.habitIds.map(id => this.habit(id)).filter((h): h is Habit => h != null) }
  /** Vinkje-sleutel: de habit-id; bij meer tijdstippen per tijdstip ("id@07:00"). */
  private overrideKey(habitId: string, time: string | null | undefined): string {
    const h = this.habit(habitId); return h != null && h.times.length > 1 && time != null ? `${habitId}@${time}` : habitId
  }
  /** Probeer [personId] vandaag. Geeft de vorige stand terug (voor Ongedaan maken). */
  startOverride(personId: string, today: string): DayOverride | null {
    const prev = this.copyOverride()
    const o = this.dayOverride
    this.dayOverride = o != null && o.date === today ? { date: today, personId, done: o.done } : { date: today, personId, done: {} }
    return prev
  }
  /** Terug naar het eigen schema; de tijdelijke vinkjes van vandaag blijven bewaard. */
  endOverride(): DayOverride | null {
    const prev = this.copyOverride(); if (this.dayOverride != null) this.dayOverride = { ...this.dayOverride, personId: null }
    return prev
  }
  restoreOverride(prev: DayOverride | null): void { this.dayOverride = prev == null ? null : { ...prev, done: { ...prev.done } } }
  private copyOverride(): DayOverride | null {
    const o = this.dayOverride; return o == null ? null : { date: o.date, personId: o.personId, done: Object.fromEntries(Object.entries(o.done).map(([k, v]) => [k, [...v]])) }
  }
  /** Na middernacht of als de persoon weg is: stil wissen. Geeft true als er iets veranderde. */
  expireOverride(today: string): boolean {
    const o = this.dayOverride; if (o == null) return false
    if (o.date !== today || (o.personId != null && this.person(o.personId) == null)) { this.dayOverride = null; return true }
    return false
  }
  /** Regels van Dag (één per tijdstip) in twee habitblokken; de volgorde van de blokken staat in settings.blocks. */
  todayParts(date: string, filter: string = ALL): TodayParts {
    // D: probeer-modus: alle habits van de persoon, ongeacht weekdag; zonder tijd = ongepland
    const op = this.overridePerson(date)
    if (op != null) {
      const hs = this.personHabits(op).filter(h => filter === ALL || h.categoryId === filter)
      const slots = hs.flatMap(h => (h.times.length ? h.times : [null]).map(t => new Slot(h, t)))
      return new TodayParts(slots.filter(s => s.time == null), sortedBy(slots.filter(s => s.time != null), s => s.time ?? ''))
    }
    const base = this.planned(date, filter).flatMap(h => {
      const scheduled = this.scheduledOn(h, date)
      let ts: (string | null)[]
      if (scheduled) ts = h.times.length ? [...h.times] : [null]
      else {
        ts = distinct([...this.checks.values()].filter(c => c.habitId === h.id && c.date === date).map(c => c.time))
        ts = sortedBy(ts, t => t ?? '')
      }
      return ts.map(t => new Slot(h, t))
    }).filter(sl => !nightCarry(sl.time, this.dayTime(date, sl.habit.id, sl.time)))      // 5.6: na middernacht verschoven = morgen
    // 5.6: regels van gisteren die na middernacht zijn verschoven, staan vandaag (afvinken telt voor gisteren)
    const prev = addDaysKey(date, -1)
    const carried = this.planned(prev, filter).flatMap(h => h.times.map(t => new Slot(h, t, prev)))
      .filter(s0 => this.scheduledOn(s0.habit, prev) && nightCarry(s0.time, this.dayTime(prev, s0.habit.id, s0.time)))
    return new TodayParts(base.filter(s => s.time == null),
      sortedBy([...base.filter(s => s.time != null), ...carried], s => this.dayTime(s.dateOn(date), s.habit.id, s.time) ?? ''))
  }
  todaySlots(date: string, filter: string = ALL): Slot[] { return this.todayParts(date, filter).all }
  /** Geplande habits op deze dag in de eigen volgorde. */
  private planned(date: string, filter: string): Habit[] {
    return this.habits.filter(h => (filter === ALL || h.categoryId === filter) && !this.isPausedHabit(h) &&
      (this.scheduledOn(h, date) || this.hasCheckOn(h.id, date)))
  }
  /** Vaste weekplanning: actief, met dagen, en op of na de startdag. */
  weeklyOn(h: Habit, date: string): boolean {
    return h.active && h.days.has(this.weekday(date)) && (h.startDate == null || date >= h.startDate)
  }
  /** Vandaag-lijst: gepland op [date] = vaste weekdag of eenmalig, behalve als die dag is overgeslagen. */
  scheduledOn(h: Habit, date: string): boolean {
    if (h.skipDates.includes(date)) return false
    return h.onceDates.includes(date) || this.weeklyOn(h, date)
  }
  /**
   * Plus: [id] vandaag in de lijst. Een overslag van vandaag gaat weg; anders een eenmalige planning. Weekdagen en tijden blijven.
   * Min: [id] vandaag uit de lijst. Een eenmalige planning gaat weg; anders een overslag. Geeft de vorige stand terug (voor Ongedaan).
   */
  setInToday(id: string, on: boolean, date: string): { once: string[]; skip: string[] } | null {
    const h = this.habit(id); if (!h) return null
    const before = { once: [...h.onceDates], skip: [...h.skipDates] }
    const prune = (xs: string[]) => xs.filter(d => d >= addDaysKey(date, -DONE_ORDER_DAYS))
    if (on) {
      h.skipDates = h.skipDates.filter(d => d !== date)
      if (!this.weeklyOn(h, date) && !h.onceDates.includes(date)) h.onceDates = prune([...h.onceDates, date]).sort()
      h.inLibrary = true
    } else {
      h.onceDates = h.onceDates.filter(d => d !== date)
      if (this.weeklyOn(h, date) && !h.skipDates.includes(date)) h.skipDates = prune([...h.skipDates, date]).sort()
    }
    return before
  }
  /** Ongedaan van [setInToday]. */
  restoreToday(id: string, before: { once: string[]; skip: string[] }): void {
    const h = this.habit(id); if (!h) return
    h.onceDates = [...before.once]; h.skipDates = [...before.skip]
  }
  /** Ook een habit die nu niet (meer) gepland is, blijft zichtbaar op een dag waarop hij is afgevinkt. */
  private hasCheckOn(habitId: string, date: string): boolean { for (const c of this.checks.values()) if (c.habitId === habitId && c.date === date) return true; return false }
  weekday(date: string): number { return weekdayOf(date) }
  /** Habits in Dag op deze dag (uniek, in de volgorde van de regels). */
  todayHabits(date: string, filter: string = ALL): Habit[] {
    const seen = new Set<string>(); const out: Habit[] = []
    for (const s of this.todaySlots(date, filter)) if (!seen.has(s.habit.id)) { seen.add(s.habit.id); out.push(s.habit) }
    return out
  }
  /** Slepen in Dag (alleen zonder tijdstip): vóór [beforeId] of na [afterId]. Geldt voor alle dagen. */
  placeToday(id: string, beforeId: string | null, afterId: string | null): void {
    const h = this.habit(id); if (!h) return
    const at = this.habits.indexOf(h); this.habits.splice(at, 1)
    let i: number
    if (beforeId != null && this.habit(beforeId) != null) i = this.habits.findIndex(x => x.id === beforeId)
    else if (afterId != null && this.habit(afterId) != null) i = this.habits.findIndex(x => x.id === afterId) + 1
    else i = coerceAtMost(at, this.habits.length)
    insertAt(this.habits, i, h)
  }
  /** Blokvolgorde vastleggen (alleen bekende blokken, elk één keer). */
  setBlocks(order: string[]): void {
    const clean = distinct(order.filter(b => BLOCKS.includes(b)))
    this.settings.blocks = [...clean, ...BLOCKS.filter(b => !clean.includes(b))]
  }
  /** Blokken slepen: [visible] = de zichtbare blokken in hun nieuwe volgorde; onzichtbare blokken houden hun plek. */
  moveBlocks(visible: string[]): void {
    const v = distinct(visible.filter(b => BLOCKS.includes(b))); let k = 0
    this.setBlocks(this.settings.blocks.map(b => (v.includes(b) && k < v.length) ? v[k++] : b))
  }

  /* ---------------- Taken (4.0) ---------------- */

  activeTasks(): Task[] { return this.tasks.filter(t => t.active) }
  /**
   * 5.8: de to-do's van één dag, zoals Dag ze toont: eerst die met een tijd (op tijd, oplopend), daarna die zonder tijd in hun
   * eigen volgorde. Voor vandaag zijn dat de actieve taken van vandaag; voor een andere dag de actieve taken met die datum.
   */
  tasksOn(date: string): Task[] {
    const list = this.tasks.filter(t => t.active && t.day === date)
    const timed = list.filter(t => t.dueTime != null).sort((a, b) => a.dueTime!.localeCompare(b.dueTime!))
    return [...timed, ...list.filter(t => t.dueTime == null)]
  }
  task(id: string | null | undefined): Task | undefined { return this.tasks.find(t => t.id === id) }
  /** Nette tekst: geen regeleinden of stuurtekens, enkele spaties, getrimd. */
  cleanTask(text: string): string { return text.replace(/[\p{Cc}\s]+/gu, ' ').trim() }
  /** null = goed; anders "empty", "long" of "dup" (dubbel = dezelfde tekst op dezelfde dag). */
  taskProblem(text: string, exceptId: string | null = null, day: string | null = null): string | null {
    const t = this.cleanTask(text)
    if (t.length === 0) return 'empty'
    if (t.length > TASK_MAX) return 'long'
    const on = day ?? this.task(exceptId)?.day ?? null
    if (this.activeTasks().some(x => x.id !== exceptId && (on == null || x.day === on) && eqIgnoreCase(x.text, t))) return 'dup'
    return null
  }
  /** Nieuwe taak onderaan de actieve lijst van [day] (vandaag of later), met een optionele tijd. */
  addTask(text: string, day: string, dueTime: string | null = null): Task | null {
    if (this.taskProblem(text, null, day) != null) return null
    const t = new Task(newId('t'), this.cleanTask(text), false, 'active', day, 0, validHm(dueTime ?? '') ? dueTime : null); this.tasks.push(t); return t
  }
  editTask(id: string, text: string): boolean {
    const t = this.task(id); if (!t) return false; if (this.taskProblem(text, id) != null) return false
    t.text = this.cleanTask(text); return true
  }
  /** 5.8: tijd zetten of wissen (null). Alleen geldige "HH:mm". */
  setTaskTime(id: string, time: string | null): boolean {
    const t = this.task(id); if (!t) return false
    if (time != null && !validHm(time)) return false
    t.dueTime = time; return true
  }
  /** 5.8: andere dag plannen (vandaag of later; niet voor gearchiveerde taken). Dubbel op die dag = false. */
  setTaskDay(id: string, day: string, today: string): boolean {
    const t = this.task(id); if (!t || !t.active || day < today) return false
    if (this.activeTasks().some(x => x.id !== id && x.day === day && eqIgnoreCase(x.text, t.text))) return false
    if (t.day !== day) { t.day = day; removeItem(this.tasks, t); this.tasks.push(t) }
    return true
  }
  deleteTask(id: string): RemovedTask | null {
    const i = this.tasks.findIndex(t => t.id === id); if (i < 0) return null
    return new RemovedTask(i, this.tasks.splice(i, 1)[0])
  }
  undoDeleteTask(r: RemovedTask): void { if (this.task(r.task.id) == null) insertAt(this.tasks, coerceAtMost(r.index, this.tasks.length), r.task) }
  /** Afvinken of terugdraaien (alleen actieve taken). [today]: de afrondingsdag. Geeft de nieuwe stand terug. */
  toggleTask(id: string, today: string = todayKey()): boolean {
    const t = this.task(id); if (!t || !t.active) return false
    t.done = !t.done; t.doneOn = t.done ? today : null
    // briefing 13: afronden voegt een afronding voor vandaag toe; terugdraaien haalt alleen die van vandaag weg
    if (t.done) { if (!t.completions.includes(today)) t.completions = [...t.completions, today].sort() }
    else t.completions = t.completions.filter(d => d !== today)
    this.noteDone(today, 't:' + t.id, t.done)
    return t.done
  }
  /** Briefing 11/13: to-do's met een afronding op [date] (ook gearchiveerde en teruggezette). */
  completedOn(date: string): Task[] { return this.tasks.filter(t => t.completions.includes(date)) }
  /**
   * Briefing 17: terugzetten = de to-do staat weer open in de lijst van [today], zonder tijd. Een afronding van vandaag verdwijnt;
   * eerdere afrondingen blijven ("Terug naar To-do's" in Gedaan).
   */
  reopenTask(id: string, today: string = todayKey()): boolean {
    const t = this.task(id); if (!t) return false
    t.completions = t.completions.filter(d => d !== today)
    t.status = 'active'; t.done = false; t.doneOn = null; t.day = today; t.dueTime = null; t.seq = 0
    removeItem(this.tasks, t); this.tasks.push(t)
    this.noteDone(today, 't:' + t.id, false)
    return true
  }
  /** Actieve taak naar plek [to] (index binnen de taken zonder tijd van dezelfde dag). */
  moveTask(id: string, to: number): void {
    const t = this.task(id); if (!t || !t.active) return
    const act = this.activeTasks().filter(x => x.id !== id && x.day === t.day && x.dueTime == null); removeItem(this.tasks, t)
    const target = coerceIn(to, 0, act.length)
    const idx = act.length === 0 ? this.tasks.length : target >= act.length ? this.tasks.indexOf(act[act.length - 1]) + 1 : this.tasks.indexOf(act[target])
    insertAt(this.tasks, idx, t)
  }
  /**
   * G1 (11 dec): nieuwe dag (rond middernacht): open to-do's van eerdere dagen schuiven door naar [today] en houden hun tijd.
   * Afgevinkte blijven op hun dag (in Gedaan van die dag). Er is geen archief meer; verwijderen doe je zelf. Idempotent.
   */
  rollTasks(today: string): number {
    const old = this.activeTasks().filter(t => !t.done && t.day !== '' && t.day < today)
    for (const t of old) t.day = today
    return old.length
  }

  /* ---------------- 5.8: Gegevensbeheer (opschonen) ---------------- */

  /**
   * Eerste dag die bewaard blijft bij "ouder dan een maand": de eerste dag van de vorige kalendermaand (lokale datum [today]).
   * Voorbeeld: 10 december -> 1 november; 1 januari -> 1 december van het jaar ervoor.
   */
  static keepFrom(today: string): string {
    const y = parseInt(today.slice(0, 4), 10); const m = parseInt(today.slice(5, 7), 10)
    const py = m === 1 ? y - 1 : y; const pm = m === 1 ? 12 : m - 1
    return `${py}-${String(pm).padStart(2, '0')}-01`
  }
  /** Alle afvinkingen van habits wissen (de habits, planning en to-do's blijven). Geeft het aantal. */
  clearAllChecks(): number { const n = this.checks.size; this.checks.clear(); return n }
  /** Afvinkingen van vóór de vorige kalendermaand wissen. */
  clearChecksBefore(today: string): number {
    const from = Db.keepFrom(today); let n = 0
    for (const [k, c] of [...this.checks]) if (c.date < from) { this.checks.delete(k); n++ }
    return n
  }
  /** Alle afgeronde to-do's wissen (actief en archief); niet-afgeronde blijven. */
  clearDoneTasks(): number { const n = this.tasks.length; this.tasks = this.tasks.filter(t => !t.done); return n - this.tasks.length }
  /** Afgeronde to-do's met een afrondingsdag van vóór de vorige kalendermaand wissen. */
  clearDoneTasksBefore(today: string): number {
    const from = Db.keepFrom(today); const n = this.tasks.length
    this.tasks = this.tasks.filter(t => !(t.done && t.finishedDay < from)); return n - this.tasks.length
  }

  /** Geplande tijd op [date] voor het tijdstip [time] (standaardtijd): de dagtijd als die er is, anders de standaardtijd. */
  dayTime(date: string, habitId: string, time: string | null | undefined): string | null {
    return time == null ? null : this.dayTimes.get(checkKey(date, habitId, time)) ?? time
  }
  /** Tijd alleen voor deze dag aanpassen. Terug naar de standaardtijd = de aanpassing vervalt. */
  setDayTime(date: string, habitId: string, time: string, newTime: string): void {
    if (!validHm(newTime) || this.habit(habitId) == null) return
    const k = checkKey(date, habitId, time)
    if (newTime === time) this.dayTimes.delete(k); else this.dayTimes.set(k, newTime)
  }
  /** Tijdstip toevoegen vanuit Dag (klokje met plus). */
  addTime(id: string, time: string): void { const h = this.habit(id); if (h) h.times = normTimes([...h.times, time]) }
  /** [gedaan, totaal] van de regels op deze dag. */
  progress(date: string, filter: string = ALL): [number, number] {
    const l = this.todaySlots(date, filter)
    return [l.filter(s => this.isChecked(s.habit.id, s.dateOn(date), s.time)).length, l.length]
  }
  /** Afvinken of terugdraaien, per tijdstip. Wijzigt nooit de habit zelf. */
  toggleCheck(habitId: string, date: string, time: string | null | undefined = this.habit(habitId)?.time): boolean {
    // D: in de probeer-modus alleen het tijdelijke vinkje (geen check, geen Gedaan-volgorde)
    const p = this.overridePerson(date)
    if (p != null && p.habitIds.includes(habitId)) {
      const o = this.dayOverride!; const key = this.overrideKey(habitId, time); const l = o.done[p.id] ?? []
      const on = !l.includes(key); o.done = { ...o.done, [p.id]: on ? [...l, key] : l.filter(x => x !== key) }
      return on
    }
    const k = checkKey(date, habitId, time)
    if (this.checks.delete(k)) { this.noteDone(date, doneKeyHabit(habitId, time ?? null), false); return false }
    const h = this.habit(habitId); if (!h) return false
    this.checks.set(k, new Check(habitId, date, h.name(this.lang), h.categoryId, this.categoryName(h.categoryId), time ?? null))
    this.noteDone(date, doneKeyHabit(habitId, time ?? null), true)
    return true
  }

  /* ---------------- briefing 11: volgorde en plek van Gedaan ---------------- */

  /** Afgevinkt ([on]): habit bovenaan, to-do onderaan de volgorde van [date]; uitgevinkt: eruit. */
  noteDone(date: string, key: string, on: boolean): void {
    const list = (this.doneOrder.get(date) ?? []).filter(k => k !== key)
    // habits: nieuwste bovenaan; to-do's (briefing 17): sluiten onderaan Gedaan aan
    if (on) { if (key.startsWith('t:')) list.push(key); else list.unshift(key) }
    if (list.length > 0) this.doneOrder.set(date, list); else this.doneOrder.delete(date)
    if (this.doneOrder.size > DONE_ORDER_DAYS) {
      const old = [...this.doneOrder.keys()].sort().slice(0, this.doneOrder.size - DONE_ORDER_DAYS)
      for (const d of old) this.doneOrder.delete(d)
    }
  }
  /** Plek in de volgorde van [date] (kleiner = hoger); niet bekend = onderaan. */
  doneRank(date: string, key: string): number {
    const i = this.doneOrder.get(date)?.indexOf(key) ?? -1
    return i < 0 ? Number.MAX_SAFE_INTEGER : i
  }
  /**
   * Slepen binnen Gedaan: [keys] is de nieuwe volgorde van één soort (habits of to-do's). De andere soort houdt haar volgorde;
   * onbekende sleutels komen er gewoon bij.
   */
  setDoneOrder(date: string, keys: string[]): void {
    const set = new Set(keys); const rest = (this.doneOrder.get(date) ?? []).filter(k => !set.has(k))
    const list = [...keys, ...rest]
    if (list.length > 0) this.doneOrder.set(date, list); else this.doneOrder.delete(date)
  }
  /** Plek van de groep Gedaan: 0 = bovenaan, 3 = onderaan (de index in settings.blocks). */
  get donePosition(): number { return Math.max(0, this.settings.blocks.indexOf('done')) }
  setDonePosition(pos: number): void {
    const others = this.settings.blocks.filter(b => b !== 'done')
    others.splice(coerceIn(pos, 0, others.length), 0, 'done'); this.setBlocks(others)
  }

  /* ---------------- categorieën ---------------- */

  /** Geen dubbele namen, niet hoofdlettergevoelig; ook niet gelijk aan een standaardnaam in een van de talen. */
  nameTaken(name: string, exceptId: string | null = null): boolean {
    const n = name.trim().toLowerCase()
    return this.categories.some(c => c.id !== exceptId && LANG_KEYS.some(l => c.name(l).toLowerCase() === n))
  }
  addCategory(name: string): Category | null {
    const n = name.trim(); if (n.length === 0 || this.nameTaken(n)) return null
    const c = new Category(newId('c'), null, n); this.categories.push(c); return c
  }
  renameCategory(id: string, name: string): boolean {
    const c = this.category(id); if (!c) return false; const n = name.trim()
    if (n.length === 0 || this.nameTaken(n, id)) return false
    c.customName = (c.key != null && STD_CATEGORIES.some(x => x[0] === c.key && x[1].all().includes(n))) ? null : n
    return true
  }
  categoryUsage(id: string): number { return this.habits.filter(h => h.categoryId === id).length }
  /** Verwijderen: habits naar een andere categorie of alleen de koppeling weg. Momentopnamen blijven ongewijzigd. */
  /* ---------------- briefing 7: categorie pauzeren ---------------- */

  /** Staat deze categorie op pauze? Habits zonder categorie vallen nooit onder een pauze. */
  isCategoryPaused(id: string | null | undefined): boolean { return id != null && this.settings.pausedCategories.has(id) }
  isPausedHabit(h: Habit): boolean { return this.isCategoryPaused(h.categoryId) }
  setCategoryPaused(id: string, on: boolean): void {
    if (this.category(id) == null) return
    if (on) this.settings.pausedCategories.add(id); else this.settings.pausedCategories.delete(id)
  }
  /**
   * Regel bovenaan Dag: namen van de gepauzeerde categorieën die vandaag iets verbergen, en het aantal habits dat vandaag gepland zou
   * staan maar nu verborgen is (ook als het al is afgevinkt). null = niets verborgen.
   */
  pausedToday(date: string): { names: string[]; hidden: number } | null {
    if (this.settings.pausedCategories.size === 0) return null
    const ids: string[] = []; let hidden = 0
    for (const h of this.habits) {
      if (!this.isPausedHabit(h)) continue
      const would = this.scheduledOn(h, date) || this.hasCheckOn(h.id, date)
      if (!would) continue
      hidden++; if (!ids.includes(h.categoryId!)) ids.push(h.categoryId!)
    }
    if (hidden === 0) return null
    const names = this.categories.filter(c => ids.includes(c.id)).map(c => c.name(this.settings.lang))
    return { names, hidden }
  }

  deleteCategory(id: string, moveTo: string | null): RemovedCategory | null {
    const i = this.categories.findIndex(c => c.id === id); if (i < 0) return null
    this.settings.pausedCategories.delete(id)
    const users = this.habits.filter(h => h.categoryId === id).map(h => h.id)
    const target = moveTo != null && moveTo !== id && this.category(moveTo) != null ? moveTo : null
    this.habits.filter(h => h.categoryId === id).forEach(h => { h.categoryId = target })
    return new RemovedCategory(i, this.categories.splice(i, 1)[0], users)
  }
  /** Ongedaan maken: categorie terug op zijn plek, en de habits die hem hadden krijgen hem weer. */
  undoDeleteCategory(r: RemovedCategory): void {
    insertAt(this.categories, coerceAtMost(r.index, this.categories.length), r.category)
    r.habitIds.forEach(id => { const h = this.habit(id); if (h) h.categoryId = r.category.id })
  }

  /* ---------------- habits ---------------- */

  createHabit(name: string, time: string | null, days: ReadonlySet<number>, categoryId: string | null, source: string = 'own'): Habit {
    const h = new Habit(newId(), { customName: name.trim(), times: normTimes([time]), days: new Set(days), categoryId, active: false, source,
      inLibrary: true, folderId: NEW_FOLDER, created: Date.now() })        // elke nieuwe habit komt in "Ongesorteerd"
    this.habits.push(h); return h                                          // een nieuwe habit komt onderaan
  }
  /** Bewerken met alle tijden en het Doel (fase 4), of (5 argumenten) met één tijd uit het formulier. */
  editHabit(id: string, name: string, times: string[], days: ReadonlySet<number>, categoryId: string | null, goal: string | null): void
  editHabit(id: string, name: string, time: string | null, days: ReadonlySet<number>, categoryId: string | null): void
  editHabit(id: string, name: string, t: string[] | string | null, days: ReadonlySet<number>, categoryId: string | null, goal?: string | null): void {
    if (Array.isArray(t)) {
      this.editHabit(id, name, null, days, categoryId)
      const h = this.habit(id)
      if (h) { h.times = normTimes(t); const g = goal?.trim(); h.goal = g ? g : null }
      return
    }
    const time = t
    const h = this.habit(id); if (!h) return; const n = name.trim()
    const std = stdHabit(h.key)
    h.customName = std != null && std.name.all().includes(n) ? null : n
    // één tijd uit het formulier: vervangt het eerste tijdstip, extra tijdstippen blijven staan
    h.times = time == null ? h.times.slice(1) : normTimes([time, ...h.times.slice(1)])
    h.days = new Set(days.size ? days : ALL_DAYS)
    h.categoryId = categoryId != null && this.category(categoryId) != null ? categoryId : null
  }
  /**
   * Briefing 11 dec (B1-B3): de weekdagen uit het bewerkscherm zijn de enige bron voor de planning. Dagen gekozen = vast gepland op die
   * dagen (vanaf [from] als de habit nog niet gepland was); geen dagen = niet gepland. Eenmalige plus/min-keuzes blijven staan.
   */
  setPlanDays(id: string, days: ReadonlySet<number>, from: string): void {
    const h = this.habit(id); if (!h) return
    if (days.size === 0) { h.active = false; return }
    h.days = new Set(days)
    if (!h.active) { h.startDate = h.startDate != null && h.startDate <= from ? h.startDate : from; h.active = true }
    h.inLibrary = true
  }
  /** Dagen zoals het bewerkscherm ze toont: alleen bij een geplande habit (een niet-geplande habit heeft geen dagen). */
  planDays(h: Habit): ReadonlySet<number> { return h.active ? h.days : new Set<number>() }
  /** 5.4: icoon van een habit (één emoji) of null = geen icoon. */
  setHabitIcon(id: string, icon: string | null): void { const h = this.habit(id); if (h) h.icon = icon != null && icon.trim() !== '' ? icon : null }
  /** Aan/uit in de planning. [from] = de dag van aanzetten: de habit verschijnt in Dag vanaf die dag. */
  setActive(id: string, on: boolean, from: string | null = null): void {
    const h = this.habit(id); if (!h) return
    if (on && !h.active && from != null) h.startDate = from
    h.active = on; if (on) h.inLibrary = true
  }
  /** Taal wisselen: een Doel dat nog de standaardtekst is (in welke taal ook), gaat mee naar de nieuwe taal. */
  setLang(newLang: string): void {
    const old = this.lang; if (old === newLang) return
    this.habits.forEach(h => { const hint = stdHabit(h.key)?.hint; if (hint && h.goal != null && hint.all().includes(h.goal)) h.goal = hint.of(newLang) })
    this.settings.lang = newLang
  }

  /* ---------------- bibliotheek, sorteren en categoriseren ---------------- */

  library(): Habit[] { return this.habits.filter(h => h.inLibrary) }
  /** 4.9: personen in de gekozen volgorde ([Settings.personSort]). */
  sortedPersons(list: Person[] = this.persons): Person[] {
    const lang = this.lang; const coll = collator(lang)
    switch (this.settings.personSort) {
      case 'az': return [...list].sort((a, b) => coll.compare(a.sortKey(lang), b.sortKey(lang)))
      case 'za': return [...list].sort((a, b) => coll.compare(b.sortKey(lang), a.sortKey(lang)))
      case 'old': return [...list].sort((a, b) => createdFromId(a.id) - createdFromId(b.id))
      case 'manual': return list
      default: return [...list].sort((a, b) => createdFromId(b.id) - createdFromId(a.id))
    }
  }
  /** 5.4: sorteren in Maand. "color" = habits met dezelfde mapkleur bij elkaar; de andere keuzes zoals in Habits. */
  sortMonth(rows: MonthRow[]): MonthRow[] {
    const coll = collator(this.lang)
    const created = (r: MonthRow) => this.habit(r.habitId)?.created ?? 0
    switch (this.settings.monthSort) {
      case 'az': return [...rows].sort((a, b) => coll.compare(a.name, b.name))
      case 'za': return [...rows].sort((a, b) => coll.compare(b.name, a.name))
      case 'new': return [...rows].sort((a, b) => created(b) - created(a))
      case 'old': return [...rows].sort((a, b) => created(a) - created(b))
      case 'manual': {
        const big = Number.MAX_SAFE_INTEGER
        const k1 = (r: MonthRow) => { const i = this.settings.monthOrder.indexOf(r.habitId); return i < 0 ? big : i }
        const k2 = (r: MonthRow) => { const i = this.habits.findIndex(h => h.id === r.habitId); return i < 0 ? big : i }
        return [...rows].sort((a, b) => (k1(a) - k1(b)) || (k2(a) - k2(b)))
      }
      default: {
        const groups = new Map<string | null | undefined, MonthRow[]>()
        for (const r of rows) {
          const h = this.habit(r.habitId); const k = h ? this.habitColor(h) : undefined
          const g = groups.get(k); if (g) g.push(r); else groups.set(k, [r])
        }
        return [...groups.values()].flat()
      }
    }
  }
  setMonthSort(k: string): void { if (MONTH_SORTS.includes(k)) this.settings.monthSort = k }
  /** 5.5: handmatig slepen in Maand: [shown] = de zichtbare volgorde; die komt vooraan in de bewaarde volgorde. */
  moveInMonth(shown: string[], from: number, to: number): void {
    if (from < 0 || from >= shown.length || to < 0 || to >= shown.length) return
    const order = [...shown]; move(order, from, to)
    const rest = this.settings.monthOrder.filter(x => !order.includes(x))
    this.settings.monthOrder = [...order, ...rest]
  }
  /** 4.9: habits in de gekozen volgorde ([Settings.sort]). Gelijke aanmaaktijd: de bestaande volgorde blijft. */
  sortHabits(list: Habit[]): Habit[] {
    const lang = this.lang; const coll = collator(lang)
    switch (this.settings.sort) {
      case 'az': return [...list].sort((a, b) => coll.compare(a.name(lang), b.name(lang)))
      case 'za': return [...list].sort((a, b) => coll.compare(b.name(lang), a.name(lang)))
      case 'old': return [...list].sort((a, b) => a.created - b.created)
      case 'manual': return list
      default: return [...list].sort((a, b) => b.created - a.created)
    }
  }
  /** Sortering in Habits kiezen; de handmatige volgorde (de lijst zelf) blijft altijd bewaard. */
  setHabitSort(k: string): void { if (SORTS.includes(k)) this.settings.sort = k }
  /** Sortering in Inspiratie (personen) kiezen. */
  setPersonSort(k: string): void { if (SORTS.includes(k)) this.settings.personSort = k }
  /** Habits van één sectie (categorie) in de bibliotheek, in hun eigen volgorde. null = zonder categorie. */
  section(categoryId: string | null): Habit[] { return this.library().filter(h => h.categoryId === categoryId) }
  /** Sorteren: volgorde binnen een deelverzameling aanpassen; de rest blijft op zijn plek. */
  moveWithin(subset: string[], from: number, to: number): void {
    if (from < 0 || from >= subset.length || to < 0 || to >= subset.length || from === to) return
    const order = [...subset]; move(order, from, to)
    this.moveWithinOrder(order)
  }
  /** Zet deze habits in deze volgorde op hun eigen plekken in de lijst (de rest blijft staan). */
  private moveWithinOrder(order: string[]): void {
    const slots = order.map(id => this.habits.findIndex(h => h.id === id)).filter(i => i >= 0).sort((a, b) => a - b)
    if (slots.length !== order.length) return
    const byId = new Map(this.habits.map(h => [h.id, h] as const))
    slots.forEach((slot, k) => { this.habits[slot] = byId.get(order[k])! })
  }
  /** Categoriseren: habit naar een andere categorie (komt onderaan die categorie). */
  setHabitCategory(id: string, categoryId: string | null): void {
    const h = this.habit(id); if (!h) return
    if (h.categoryId === categoryId) return
    h.categoryId = categoryId != null && this.category(categoryId) != null ? categoryId : null
    const lastIdx = () => { for (let i = this.habits.length - 1; i >= 0; i--) { const x = this.habits[i]; if (x.id !== id && x.inLibrary && x.categoryId === h.categoryId) return i } return -1 }
    if (lastIdx() >= 0) { removeItem(this.habits, h); insertAt(this.habits, lastIdx() + 1, h) }
  }
  moveCategory(from: number, to: number): void {
    if (from >= 0 && from < this.categories.length && to >= 0 && to < this.categories.length) move(this.categories, from, to)
  }
  /** Bestaat er een (andere) habit met deze naam? (niet hoofdlettergevoelig) */
  findByName(name: string, exceptId: string | null = null): Habit | undefined {
    return this.habits.find(h => h.id !== exceptId && eqIgnoreCase(h.name(this.lang).trim(), name.trim()))
  }
  /**
   * 5.0: bestaat deze naam al bij een ándere habit in dezelfde lijst? Voor een habit in Habits: de andere habits in Habits
   * (niet de habit zelf en niet de habit bij een persoon waar hij vandaan komt). Voor een habit bij een persoon: de andere habits van die persoon.
   */
  nameTakenFor(h: Habit, name: string): boolean {
    const same = (x: Habit) => x.id !== h.id && eqIgnoreCase(x.name(this.lang).trim(), name.trim())
    if (h.inLibrary) return this.library().some(x => same(x) && x.id !== h.origin)
    return this.persons.filter(p => p.habitIds.includes(h.id)).some(p => p.habitIds.map(i => this.habit(i)).some(x => x != null && same(x)))
  }
  /** Groepen habits met dezelfde naam (niet samengevoegd, alleen gemeld). */
  duplicateNames(): string[] {
    const g = new Map<string, Habit[]>()
    for (const h of this.habits) { const k = h.name(this.lang).trim().toLowerCase(); const l = g.get(k); if (l) l.push(h); else g.set(k, [h]) }
    return [...g.values()].filter(l => l.length > 1).map(l => l[0].name(this.lang))
  }

  /* ---------------- mappen ---------------- */

  userFolders(): Folder[] { return this.folders.filter(f => !f.system) }
  /** Habits in een map (null = "Ongesorteerd"), met het categoriefilter; volgorde = prioriteit. */
  folderHabits(folderId: string | null, filter: FilterArg = ALL): Habit[] {
    const id = folderId ?? NEW_FOLDER
    return this.library().filter(h => (h.folderId ?? NEW_FOLDER) === id && catPass(filter, h.categoryId) && folderPass(filter, h.folderId))
  }
  folderNameTaken(name: string, exceptId: string | null = null): boolean {
    const n = name.trim().toLowerCase()
    return n === 'nieuw toegevoegd' || n === 'newly added' || this.folders.some(f => !f.system && f.id !== exceptId && LANG_KEYS.some(l => f.name(l).trim().toLowerCase() === n))
  }
  addFolder(name: string): Folder | null {
    if (name.trim() === '' || this.folderNameTaken(name)) return null
    const f = new Folder(newId('f'), name.trim()); this.folders.push(f); return f
  }
  renameFolder(id: string, name: string): boolean {
    const f = this.folder(id); if (!f || f.system || name.trim() === '' || this.folderNameTaken(name, id)) return false
    // 5.6: een startmap met (in welke taal ook) zijn eigen standaardnaam houdt de vertaalde naam
    f.customName = this.isStdFolderName(f, name) ? null : name.trim(); return true
  }
  /** Is dit de standaardnaam (in een van de talen) van deze startmap? */
  private isStdFolderName(f: Folder, name: string | null): boolean {
    const std = STD_FOLDERS.find(s => s.key === f.key); if (!std) return false
    if (name == null) return false; const n = name.trim().toLowerCase()
    return LANG_KEYS.some(l => std.name.of(l).trim().toLowerCase() === n)
  }
  /** Pastelkleur van een map (null = geen). Alleen kleuren uit PASTELS; "Ongesorteerd" krijgt geen kleur. */
  setFolderColor(id: string, color: string | null): void {
    const f = this.folder(id); if (!f || f.system) return
    const c = color?.toUpperCase() ?? null
    f.color = c != null && PASTELS.includes(c) ? c : null
  }
  /** Kleur van een habit = kleur van zijn map. */
  habitColor(h: Habit): string | null { return this.folder(h.folderId)?.color ?? null }
  /** Map verwijderen: de habits gaan terug naar "Ongesorteerd". Habits worden nooit verwijderd. */
  deleteFolder(id: string): void {
    const f = this.folder(id); if (!f || f.system) return
    this.habits.filter(h => h.folderId === id).forEach(h => { h.folderId = NEW_FOLDER }); removeItem(this.folders, f)
  }
  /** Mappen herordenen ("Ongesorteerd" blijft bovenaan). Indices binnen userFolders(). */
  moveFolder(from: number, to: number): void {
    const u = this.userFolders(); if (from < 0 || from >= u.length || to < 0 || to >= u.length) return
    const f = u[from]; removeItem(this.folders, f); const target = u[to]
    const ti = this.folders.indexOf(target); insertAt(this.folders, to > from ? ti + 1 : ti, f)
  }
  /** Nieuwe habit vanuit Habits: bovenaan in "Ongesorteerd" (nieuwste bovenaan). */
  createInInspiration(name: string, time: string | null, days: ReadonlySet<number>, categoryId: string | null): Habit {
    const h = this.createHabit(name, time, days, categoryId); this.toTopOfUnsorted(h); return h
  }

  /* ---------------- 4.9: habits van personen en hun zelfstandige kopieën ---------------- */

  /** Nieuwe, losse habit met dezelfde gegevens (naam, Doel, categorie, dagen en tijden). Gedeeld wordt er niets. */
  private cloneHabit(src: Habit, inLibrary: boolean, source: string): Habit {
    return new Habit(newId(), { key: src.key, customName: src.customName, times: [...src.times], days: new Set(src.days), categoryId: src.categoryId, active: false,
      source, inLibrary, folderId: NEW_FOLDER, goal: src.goal, created: Date.now(), icon: src.icon })
  }
  /** 5.5: nieuwe habit in de bibliotheek als momentopname van een habit bij een persoon (alleen via HabitLinks.addToLibrary). */
  snapshotToLibrary(src: Habit): Habit {
    const h = this.cloneHabit(src, true, 'own'); h.origin = src.id; this.habits.push(h); this.toTopOfUnsorted(h); return h
  }
  /** 5.5: eigen kopie van een habit uit de bibliotheek voor een persoon (alleen via HabitLinks.addToPerson). */
  copyToPerson(personId: string, src: Habit): Habit {
    const c = this.cloneHabit(src, false, `person:${personId}`); this.habits.push(c); this.person(personId)!.habitIds.push(c.id); return c
  }
  /** Staat er bij deze persoon al een habit met deze naam? */
  personHasName(personId: string, name: string): boolean {
    const p = this.person(personId); if (!p) return false
    return p.habitIds.some(id => { const h = this.habit(id); return h != null && eqIgnoreCase(h.name(this.lang).trim(), name.trim()) })
  }
  /** Aanbevolen dagen en tijden van een bekend persoon (zie PERSON_REC). */
  private recommend(h: Habit, personKey: string | null): void {
    const k1 = h.key != null ? h.key : null
    const r = (k1 != null && Object.prototype.hasOwnProperty.call(PERSON_REC, k1) ? PERSON_REC[k1] : undefined) ?? PERSON_REC[`${h.key}@${personKey}`]
    if (!r) return
    h.times = normTimes(r[0]); h.days = new Set(r[1])
  }
  /** 4.9, eenmalig: de persoon krijgt een eigen kopie; de habit in Habits blijft (met planning en afvinkingen). */
  private splitPersonHabits(): void {
    this.settings.personCopies = true
    for (const p of this.persons) [...p.habitIds].forEach((id, i) => {
      const h = this.habit(id); if (!h) return
      if (h.inLibrary) {
        const c = this.cloneHabit(h, false, `person:${p.id}`); c.created = h.created
        if (h.times.length === 0 && h.customName == null && sameSet(h.days, ALL_DAYS)) this.recommend(c, p.key)
        this.habits.push(c); p.habitIds[i] = c.id
        if (h.origin == null) h.origin = c.id
      } else if (h.times.length === 0 && h.customName == null && sameSet(h.days, ALL_DAYS)) this.recommend(h, p.key)
    })
    // een habit in Habits is nooit meer aan een persoon gekoppeld
    this.habits.forEach(h => { if (h.inLibrary && h.source.startsWith('person:')) h.source = 'own' })
  }
  private toTopOfUnsorted(h: Habit): void {
    h.folderId = NEW_FOLDER; removeItem(this.habits, h)
    const top = this.habits.findIndex(x => x.inLibrary && (x.folderId ?? NEW_FOLDER) === NEW_FOLDER)
    insertAt(this.habits, top < 0 ? this.habits.length : top, h)
    const f = this.folder(NEW_FOLDER); if (f) f.expanded = true
  }
  /** Indelen: in welke map een habit staat (null of onbekend = "Ongesorteerd"). Verandert nooit categorie of volgorde. */
  setHabitFolder(id: string, folderId: string | null): void {
    const h = this.habit(id); if (!h) return
    h.folderId = folderId != null && this.folder(folderId) != null ? folderId : NEW_FOLDER
  }

  deleteHabit(id: string): Removed | null {
    const i = this.habits.findIndex(h => h.id === id); if (i < 0) return null
    const h = this.habits.splice(i, 1)[0]
    const links: [string, number][] = []
    for (const p of this.persons) { const k = p.habitIds.indexOf(id); if (k >= 0) links.push([p.id, k]) }
    this.persons.forEach(p => removeItem(p.habitIds, id))
    // 5.6.1: met afvinkgeschiedenis: bewaren voor het Archief in Maand
    removeAll(this.archive, a => a.habit.id === id)
    if ([...this.checks.values()].some(c => c.habitId === id)) insertAt(this.archive, 0, new Archived(h, links, Date.now()))
    if (h.key != null && STD_HABITS.some(s => s.key === h.key && !s.key.startsWith('p.')) && !this.habits.some(x => x.key === h.key)) this.settings.removedHabits.add(h.key)
    // 5.5: de verwijzing bij de persoon blijft staan maar is "verlopen": het plusje komt terug
    return new Removed(i, h, links, this.habits.filter(x => !x.inLibrary && x.libraryHabitId === id).map(x => x.id))
  }
  /** 5.2: Ongedaan maken mag geen tweede exemplaar maken. */
  canUndoDelete(r: Removed): boolean {
    return this.habit(r.habit.id) == null && !(r.habit.inLibrary &&
      r.linkedFrom.some(phId => { const l = this.habit(phId)?.libraryHabitId; return l != null && l !== r.habit.id && this.habit(l) != null }))
  }
  undoDelete(r: Removed): void {
    removeAll(this.archive, a => a.habit.id === r.habit.id); if (r.habit.key != null) this.settings.removedHabits.delete(r.habit.key)
    insertAt(this.habits, coerceAtMost(r.index, this.habits.length), r.habit)
    r.links.forEach(([pid, idx]) => { const l = this.person(pid)?.habitIds; if (l && !l.includes(r.habit.id)) insertAt(l, coerceAtMost(idx, l.length), r.habit.id) })
  }

  /* ---------------- 5.6.1: Archief (verwijderde habits met geschiedenis) ---------------- */

  /** Verwijderde habits met afvinkgeschiedenis, nieuwste eerst (ook afvinkingen van habits die vóór 5.6.1 zijn verwijderd). */
  archivedIds(): string[] {
    const withChecks = new Set<string>(); for (const c of this.checks.values()) withChecks.add(c.habitId)
    const out = new Set<string>()
    this.archive.forEach(a => { if (this.habit(a.habit.id) == null && withChecks.has(a.habit.id)) out.add(a.habit.id) })
    ;[...this.checks.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).forEach(c => { if (this.habit(c.habitId) == null) out.add(c.habitId) })
    return [...out]
  }
  archived(id: string): Archived | undefined { return this.archive.find(a => a.habit.id === id) }
  private lastCheck(id: string): Check | undefined {
    let best: Check | undefined
    for (const c of this.checks.values()) if (c.habitId === id && (best == null || c.date > best.date)) best = c
    return best
  }
  archivedName(id: string): string { return this.archived(id)?.habit.name(this.lang) ?? this.lastCheck(id)?.name ?? '' }
  archivedCategory(id: string): string | null { return this.archived(id)?.habit.categoryId ?? this.lastCheck(id)?.categoryId ?? null }
  /** Herstellen vanuit het Archief: weer in de bibliotheek met volledige geschiedenis, laatste instellingen en plek bij personen. */
  restoreArchived(id: string): Habit | null {
    if (this.habit(id) != null || ![...this.checks.values()].some(c => c.habitId === id)) return null
    const a = this.archived(id)
    const h = a?.habit ?? new Habit(id, { customName: this.archivedName(id), categoryId: this.archivedCategory(id), folderId: NEW_FOLDER, inLibrary: true, created: Date.now() })
    if (h.categoryId != null && this.category(h.categoryId) == null) h.categoryId = null
    if (h.folderId != null && this.folder(h.folderId) == null) h.folderId = NEW_FOLDER
    removeAll(this.archive, x => x.habit.id === id); if (h.key != null) this.settings.removedHabits.delete(h.key)
    this.habits.push(h)
    a?.links.forEach(([pid, idx]) => { const l = this.person(pid)?.habitIds; if (l && !l.includes(id)) insertAt(l, coerceAtMost(idx, l.length), id) })
    return h
  }
  /** Definitief verwijderen uit het Archief: de habit en al zijn afvinkingen zijn weg. */
  purgeArchived(id: string): void {
    if (this.habit(id) != null) return                       // intussen hersteld
    removeAll(this.archive, a => a.habit.id === id)
    for (const [k, c] of [...this.checks]) if (c.habitId === id) this.checks.delete(k)
    for (const k of [...this.dayTimes.keys()]) if (k.split('|')[1] === id) this.dayTimes.delete(k)
    removeItem(this.settings.monthOrder, id); this.settings.monthOpen.delete(id)
  }
  /** 5.6.1: alleen de naam wijzigen. Dagen, tijden, categorie en map blijven zoals ze zijn. */
  renameHabit(id: string, name: string): boolean {
    const h = this.habit(id); if (!h) return false; const n = name.trim(); if (n.length === 0) return false
    const std = stdHabit(h.key)
    h.customName = std != null && std.name.all().includes(n) ? null : n
    return true
  }

  /* ---------------- personen ---------------- */

  addPerson(name: string, lines: Line[]): Person {
    const p = new Person(newId('p'), { customName: name.trim(), customLines: sortedBy(lines.filter(l => l.text.trim() !== ''), l => l.time) })
    insertAt(this.persons, 0, p); return p
  }
  /** Alleen naam en rol (inline bewerken). Standaardteksten van een bekende persoon blijven vertaalbaar. */
  setPersonNameAndRole(id: string, name: string, about: string): void {
    const p = this.person(id); if (!p) return; if (name.trim() === '') return
    this.editPerson(id, name, p.lines(this.lang))
    const std = stdPerson(p.key)?.about
    const a = about.trim()
    p.customAbout = a.length > 0 && !(std != null && std.all().includes(a)) ? a : null
  }
  /** Icoon van een persoon; null = "Geen icoon" (dan toont de knop de smiley met plusje). */
  setPersonEmoji(id: string, emoji: string | null): void {
    const p = this.person(id); if (!p) return
    p.customEmoji = emoji == null ? '' : emoji === stdPerson(p.key)?.emoji ? null : emoji
  }
  setPersonLines(id: string, lines: Line[]): void { const p = this.person(id); if (p) this.editPerson(id, p.name(this.lang), lines) }
  editPerson(id: string, name: string, lines: Line[]): void {
    const p = this.person(id); if (!p) return
    const std = stdPerson(p.key)
    p.customName = std != null && std.name === name.trim() ? null : name.trim()
    const clean = sortedBy(lines.filter(l => l.text.trim() !== ''), l => l.time)
    const stdLines = std?.lines
    let unchanged = false
    if (stdLines != null && clean.length === stdLines.length) {
      const sl = sortedBy(stdLines, x => x[0])
      unchanged = clean.every((a, i) => a.time === sl[i][0] && sl[i][1].all().includes(a.text))
    }
    p.customLines = unchanged ? null : clean
  }
  deletePerson(id: string): RemovedPerson | null {
    const i = this.persons.findIndex(p => p.id === id); if (i < 0) return null
    const k = this.persons[i].key; if (k != null) this.settings.removedPeople.add(k)     // 5.4: een standaardpersoon blijft weg
    if (this.dayOverride?.personId === id) this.dayOverride = null                         // D: probeer-modus stil wissen
    return new RemovedPerson(i, this.persons.splice(i, 1)[0])                              // habits blijven bestaan
  }
  undoDeletePerson(r: RemovedPerson): void {
    if (this.person(r.person.id) != null) return
    if (r.person.key != null && this.persons.some(p => p.key === r.person.key)) return     // intussen hersteld
    insertAt(this.persons, coerceAtMost(r.index, this.persons.length), r.person); if (r.person.key != null) this.settings.removedPeople.delete(r.person.key)
  }
  movePerson(from: number, to: number): void {
    if (from >= 0 && from < this.persons.length && to >= 0 && to < this.persons.length) move(this.persons, from, to)
  }
  movePersonHabit(personId: string, from: number, to: number): void {
    const l = this.person(personId)?.habitIds; if (!l) return
    if (from >= 0 && from < l.length && to >= 0 && to < l.length) move(l, from, to)
  }
  /** Bestaande habit bij een persoon zetten. Een habit uit Habits wordt een eigen kopie (4.9). */
  linkHabit(personId: string, habitId: string): boolean {
    const p = this.person(personId); if (!p) return false; const h = this.habit(habitId); if (!h) return false; if (p.habitIds.includes(habitId)) return false
    if (h.inLibrary) return HabitLinks.addToPerson(this, personId, habitId) != null
    p.habitIds.push(habitId); return true
  }
  unlinkHabit(personId: string, habitId: string): void { const l = this.person(personId)?.habitIds; if (l) removeItem(l, habitId) }
  /** Persoon opslaan (nieuw of bewerkt): naam, icoon, dagschema, gekoppelde habits en nieuwe habits. */
  savePerson(id: string | null, name: string, emoji: string | null, lines: Line[], linked: string[], newHabits: string[], about: string | null = null,
             newHabitCategories: Map<string, string | null> | Record<string, string | null> = new Map()): Person {
    let p: Person
    if (id == null) p = this.addPerson(name, lines)
    else { p = this.person(id)!; this.editPerson(p.id, name, lines) }
    p.customEmoji = emoji != null && emoji !== stdPerson(p.key)?.emoji ? emoji : null
    if (about != null) {        // rol, bijv. "Componist". Standaardtekst van een bekende persoon blijft vertaalbaar.
      const std = stdPerson(p.key)?.about; const a = about.trim()
      p.customAbout = a.length > 0 && !(std != null && std.all().includes(a)) ? a : null
    }
    const keep = distinct(linked).filter(x => this.habit(x) != null)
    const keepSet = new Set(keep)
    removeAll(p.habitIds, x => !keepSet.has(x)); keep.forEach(x => { if (!p.habitIds.includes(x)) this.linkHabit(p.id, x) })
    const cats = newHabitCategories instanceof Map ? newHabitCategories : new Map(Object.entries(newHabitCategories))
    newHabits.map(n => n.trim()).filter(n => n.length > 0).forEach(n => { if (!this.personHasName(p.id, n)) this.addHabitForPerson(p.id, n, cats.get(n) ?? null) })
    return p
  }
  addHabitForPerson(personId: string, name: string, categoryId: string | null): Habit | null {
    const p = this.person(personId); if (!p) return null
    if (name.trim() === '') return null
    const h = this.createHabit(name, null, ALL_DAYS, categoryId, `person:${personId}`); h.inLibrary = false     // 4.9: alleen bij de persoon
    p.habitIds.push(h.id); return h
  }

  /* ---------------- Maand ---------------- */

  /** Per habit de afgevinkte dagen in deze maand ([first] = een datum in de maand, "yyyy-MM-dd"). Ook voor verwijderde habits. */
  month(first: string, filter: FilterArg = ALL, keep: Iterable<string> = []): MonthRow[] {
    const prefix = first.substring(0, 8)          // "2026-12-"
    const fOf = (id: string) => this.habit(id)?.folderId ?? this.archived(id)?.habit.folderId
    const inMonth = [...this.checks.values()].filter(c => c.date.startsWith(prefix) && catPass(filter, c.categoryId) && folderPass(filter, fOf(c.habitId)))
    const ids = new Set<string>()
    const ok = (h: Habit) => catPass(filter, h.categoryId) && folderPass(filter, h.folderId)
    this.habits.filter(h => h.active && ok(h)).forEach(h => ids.add(h.id))
    inMonth.forEach(c => { if (this.habit(c.habitId) != null) ids.add(c.habitId) })
    for (const k of keep) { const h = this.habit(k); if (h && ok(h)) ids.add(k) }
    // 5.6.1: verwijderde habits met geschiedenis staan in het Archief (onderaan)
    const gone = this.archivedIds().filter(id => (filterOff(filter) || (catPass(filter, this.archivedCategory(id)) && folderPass(filter, fOf(id)))) || inMonth.some(c => c.habitId === id))
    const perDayOf = (id: string) => {
      const m = new Map<number, number>()
      for (const c of inMonth) if (c.habitId === id) { const d = parseInt(c.date.substring(8), 10); m.set(d, (m.get(d) ?? 0) + 1) }
      return m
    }
    const split = (m: Map<number, number>, need: number): [Set<number>, Set<number>] => {
      const full = new Set<number>(), part = new Set<number>()
      for (const [d, n] of m) (n >= need ? full : part).add(d)
      return [full, part]
    }
    const rows: MonthRow[] = [...ids].map(id => {
      const need = Math.max(1, this.habit(id)?.times.length ?? 1)
      let lastName: string | undefined; let lastDate = ''
      for (const c of inMonth) if (c.habitId === id && (lastName === undefined || c.date > lastDate)) { lastName = c.name; lastDate = c.date }
      const [full, part] = split(perDayOf(id), need)
      return new MonthRow(id, this.habit(id)?.name(this.lang) ?? lastName ?? '', full, part)
    })
    for (const id of gone) {
      const need = Math.max(1, this.archived(id)?.habit.times.length ?? 1)
      const [full, part] = split(perDayOf(id), need)
      rows.push(new MonthRow(id, this.archivedName(id), full, part, true))
    }
    return rows
  }
}


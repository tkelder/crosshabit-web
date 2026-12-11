/*
 * Datum- en tijdhulpjes (uit Planner.kt, MainActivity.kt, DayPick.kt en Ui.kt).
 * Datumsleutels "yyyy-MM-dd", tijden "HH:mm", weekdag 1 = maandag … 7 = zondag.
 * Tijdzones als IANA-naam (bijv. "Europe/Amsterdam"); weggelaten = de tijdzone van het toestel.
 */
import { I18n, trl } from './i18n'

/** 1 = maandag … 7 = zondag (alleen-lezen: nooit zelf aanpassen, maak een kopie met new Set(ALL_DAYS)). */
export const ALL_DAYS: ReadonlySet<number> = new Set([1, 2, 3, 4, 5, 6, 7])

export const MIN = 60_000
export const HOUR = 60 * MIN
/** Android kan een wekker iets uitstellen; later dan dit = niet meer tonen (geen inhaal). */
export const GRACE = 30 * MIN
/** "Over 1 uur" (4.0; was 30 minuten). */
export const SNOOZE = HOUR

export const HM_RE = /^\d{2}:\d{2}$/
export const KEY_RE = /^\d{4}-\d{2}-\d{2}$/
/** Echte kloktijd (HH:mm, 00:00–23:59). */
export function validHm(s: string): boolean {
  if (!HM_RE.test(s)) return false
  const h = +s.slice(0, 2), m = +s.slice(3, 5)
  return h < 24 && m < 60
}
export function toMin(hm: string): number { const [h, m] = hm.split(':').map(x => parseInt(x, 10)); return h * 60 + m }
/** Minuten sinds middernacht → "HH:mm". */
export function hmFromMin(m: number): string { return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}` }
function pad2(n: number): string { return n < 10 ? '0' + n : String(n) }

/** Tijdzone van het toestel (Reminders.zone). */
export function localZone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' } catch { return 'UTC' }
}

/* ---------------- datumsleutels (zonder tijdzone) ---------------- */

/** "yyyy-MM-dd" → [jaar, maand (1–12), dag]; gooit een fout bij een ongeldige sleutel (zoals LocalDate.parse). */
export function parseKey(key: string): [number, number, number] {
  if (!KEY_RE.test(key)) throw new Error('Ongeldige datum: ' + key)
  const y = +key.slice(0, 4), m = +key.slice(5, 7), d = +key.slice(8, 10)
  const t = new Date(Date.UTC(y, m - 1, d))
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) throw new Error('Ongeldige datum: ' + key)
  return [y, m, d]
}
export function keyOf(y: number, m: number, d: number): string {
  const t = new Date(Date.UTC(y, m - 1, d))
  const yy = t.getUTCFullYear()
  return `${yy < 1000 ? String(yy).padStart(4, '0') : yy}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`
}
export function addDaysKey(key: string, n: number): string { const [y, m, d] = parseKey(key); return keyOf(y, m, d + n) }
/** Weekdag van een datum: 1 = maandag … 7 = zondag. */
export function weekday(key: string): number { const [y, m, d] = parseKey(key); const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return w === 0 ? 7 : w }
/** Aantal dagen in de maand van deze datum. */
export function daysInMonth(key: string): number { const [y, m] = parseKey(key); return new Date(Date.UTC(y, m, 0)).getUTCDate() }
/** Eerste dag van de maand van deze datum. */
export function firstOfMonth(key: string): string { return key.slice(0, 8) + '01' }
/** Maand erbij of eraf (eerste dag van die maand). */
export function addMonthsKey(key: string, n: number): string { const [y, m] = parseKey(key); return keyOf(y, m + n, 1) }

/* ---------------- tijdzones ---------------- */

const fmtCache = new Map<string, Intl.DateTimeFormat>()
function zoneFmt(zone: string): Intl.DateTimeFormat {
  let f = fmtCache.get(zone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    fmtCache.set(zone, f)
  }
  return f
}
/** Wandkloktijd in [zone] op moment [ts]: [jaar, maand, dag, uur, minuut, seconde]. */
function wall(ts: number, zone: string): [number, number, number, number, number, number] {
  const p: Record<string, number> = {}
  for (const x of zoneFmt(zone).formatToParts(new Date(ts))) if (x.type !== 'literal') p[x.type] = parseInt(x.value, 10)
  return [p.year, p.month, p.day, p.hour === 24 ? 0 : p.hour, p.minute, p.second]
}
/** Verschil (ms) tussen de wandklok in [zone] en UTC op moment [ts]. */
function offsetAt(ts: number, zone: string): number {
  const [y, mo, d, h, mi, s] = wall(ts, zone)
  const t = Math.floor(ts / 1000) * 1000
  return Date.UTC(y, mo - 1, d, h, mi, s) - t
}
export function dayKey(ts: number, zone: string = localZone()): string { const [y, m, d] = wall(ts, zone); return keyOf(y, m, d) }
export function hmOf(ts: number, zone: string = localZone()): string { const [, , , h, mi] = wall(ts, zone); return `${pad2(h)}:${pad2(mi)}` }
/**
 * Moment (ms) van datum + tijd in [zone], zoals ZonedDateTime.of: in een overlap (wintertijd) het eerdere moment,
 * in een gat (zomertijd) wordt de tijd met de lengte van het gat naar later geschoven.
 */
export function zonedEpoch(key: string, hm: string, zone: string = localZone()): number {
  const [y, m, d] = parseKey(key)
  if (!validHm(hm)) throw new Error('Ongeldige tijd: ' + hm)
  const local = Date.UTC(y, m - 1, d, Math.floor(toMin(hm) / 60), toMin(hm) % 60)
  const before = offsetAt(local - 86_400_000, zone), after = offsetAt(local + 86_400_000, zone)
  const ok = [before, after].filter(o => offsetAt(local - o, zone) === o)
  if (ok.length) return local - Math.max(...ok)          // overlap: het eerdere moment (grootste verschuiving)
  return local - before                                    // gat: naar later, met de verschuiving van vóór de overgang
}

/** Vandaag (lokale datum). */
export function today(zone: string = localZone()): string { return dayKey(Date.now(), zone) }

export function hash01(str: string): number {
  let h = 0x811c9dc5 | 0
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  return (h >>> 0) / 4294967296
}

/* ---------------- weergave (Days, dayLetters) ---------------- */

export function dayLetters(lang: string): string[] { return trl(lang, 'day_letters').split(',') }

function utcDate(key: string): Date { const [y, m, d] = parseKey(key); return new Date(Date.UTC(y, m - 1, d, 12)) }
function parts(key: string, lang: string, opts: Intl.DateTimeFormatOptions): Record<string, string> {
  const out: Record<string, string> = {}
  for (const x of new Intl.DateTimeFormat(I18n.locale(lang), { ...opts, timeZone: 'UTC' }).formatToParts(utcDate(key))) if (x.type !== 'literal') out[x.type] = x.value
  return out
}

/** Datum en dagkeuze (DayPick.kt). */
export const Days = {
  /** Briefing 5: "zaterdag 12 december" in de taal van de app (met jaartal als het niet dit jaar is). */
  longLabel(key: string, todayKey: string, lang: string): string {
    const o: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }
    if (key.slice(0, 4) !== todayKey.slice(0, 4)) o.year = 'numeric'
    return new Intl.DateTimeFormat(I18n.locale(lang), o).format(utcDate(key)).replace(/,/g, '')
  },
  /** "Vandaag", "Gisteren", "Morgen", anders "wo 2 dec" (met jaartal als het niet dit jaar is). */
  label(key: string, todayKey: string, lang: string): string {
    if (key === todayKey) return trl(lang, 'day_today')
    if (key === addDaysKey(todayKey, -1)) return trl(lang, 'yesterday')
    if (key === addDaysKey(todayKey, 1)) return trl(lang, 'tomorrow')
    const p = parts(key, lang, { weekday: 'short', day: 'numeric', month: 'short' })
    const s = `${p.weekday} ${p.day} ${p.month}`.replace(/\./g, '')
    return key.slice(0, 4) !== todayKey.slice(0, 4) ? `${s} ${+key.slice(0, 4)}` : s
  },
  /** "30 november" (met jaartal als het niet dit jaar is), voor de hint in Vandaag. */
  long(key: string, todayKey: string, lang: string): string {
    const p = parts(key, lang, { day: 'numeric', month: 'long' })
    const s = `${p.day} ${p.month}`
    return key.slice(0, 4) !== todayKey.slice(0, 4) ? `${s} ${key.slice(0, 4)}` : s
  },
  /** Volledige datum voor de schermlezer. */
  spoken(key: string, lang: string): string {
    const p = parts(key, lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    return `${p.weekday} ${p.day} ${p.month} ${p.year}`
  },
  shift(key: string, n: number): string { return addDaysKey(key, n) },
}

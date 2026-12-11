/*
 * Herinneringen als agendabestand (.ics, RFC 5545). Alleen de webapp: een website kan geen meldingen sturen als hij dicht is,
 * een agenda wel. Elke habit in Dag met een tijd wordt per tijdstip één terugkerende afspraak (wekelijks op de gekozen dagen)
 * met een melding op het tijdstip zelf. Tijden zijn "zwevend" (zonder tijdzone): 08:00 blijft 08:00 waar je ook bent.
 * Een agenda kan afspraken uit een los bestand niet betrouwbaar bijwerken of verwijderen; daarom staat er een
 * vingerafdruk bij, zodat Instellingen kan melden dat de planning sinds het laatste bestand is veranderd.
 */
import type { Db, Habit } from './model'
import { addDaysKey, weekday } from './dates'

const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']

/** Eén herinnering: habit + tijdstip, op deze weekdagen (1 = maandag … 7 = zondag). */
export interface Reminder { habit: Habit; time: string; days: number[] }

export const Calendar = {
  /** Herinneringen uit de planning: habits in Dag met minstens één tijd en één dag, in de volgorde van Habits. */
  reminders(db: Db): Reminder[] {
    const out: Reminder[] = []
    for (const h of db.habits) {
      if (!h.active || h.days.size === 0 || db.isPausedHabit(h)) continue          // briefing 7: gepauzeerde categorie
      const days = [...h.days].sort((a, b) => a - b)
      for (const t of h.times) out.push({ habit: h, time: t, days })
    }
    return out
  },

  /** Vingerafdruk van alles wat in het agendabestand komt; verandert die, dan is het bestand verouderd. */
  fingerprint(db: Db): string {
    const parts = Calendar.reminders(db).map(r => [r.habit.id, r.time, r.days.join(''), r.habit.name(db.lang), r.habit.icon ?? '', r.habit.goal ?? ''].join('\u0001'))
    return hash(parts.sort().join('\u0002'))
  },

  /** Het agendabestand. [today] = "yyyy-MM-dd" (lokale datum); [now] = ms, voor DTSTAMP. */
  ics(db: Db, today: string, now: number, calName: string): string {
    const stamp = utcStamp(now)
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CrossHabit//Web//NL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:' + esc(calName)]
    for (const r of Calendar.reminders(db)) {
      const h = r.habit; const name = h.name(db.lang)
      const from = h.startDate != null && h.startDate > today ? h.startDate : today
      let first = from
      for (let i = 0; i < 7 && !r.days.includes(weekday(first)); i++) first = addDaysKey(first, 1)
      const title = (h.icon ? h.icon + ' ' : '') + name
      const start = first.replace(/-/g, '') + 'T' + r.time.replace(':', '') + '00'
      lines.push('BEGIN:VEVENT',
        `UID:${uid(h.id, r.time)}`,
        'DTSTAMP:' + stamp,
        'DTSTART:' + start,
        'DURATION:PT15M',
        'RRULE:FREQ=WEEKLY;BYDAY=' + r.days.map(d => BYDAY[d - 1]).join(','),
        'SUMMARY:' + esc(title))
      if (h.goal != null && h.goal.trim() !== '') lines.push('DESCRIPTION:' + esc(h.goal.trim()))
      lines.push('TRANSP:TRANSPARENT', 'CATEGORIES:CrossHabit',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', 'DESCRIPTION:' + esc(title), 'END:VALARM',
        'END:VEVENT')
    }
    lines.push('END:VCALENDAR')
    return lines.map(fold).join('\r\n') + '\r\n'
  },
}

/** Vaste UID per habit en tijdstip: hetzelfde bestand opnieuw importeren werkt een agenda die dat ondersteunt bij in plaats van te verdubbelen. */
function uid(id: string, time: string): string { return `${id.replace(/[^A-Za-z0-9._-]/g, '_')}-${time.replace(':', '')}@crosshabit` }

/** Tekst volgens RFC 5545: backslash, puntkomma, komma en regeleinde ontsnappen. */
export function esc(s: string): string { return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n') }

/** Regels langer dan 75 bytes (UTF-8) vouwen; nooit midden in een teken. */
export function fold(line: string): string {
  const enc = new TextEncoder(); const out: string[] = []; let cur = ''; let bytes = 0
  for (const ch of line) {
    const n = enc.encode(ch).length
    if (bytes + n > (out.length === 0 ? 75 : 74)) { out.push(cur); cur = ''; bytes = 0 }
    cur += ch; bytes += n
  }
  out.push(cur)
  return out.join('\r\n ')
}

function utcStamp(ms: number): string { return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '') }

/** Korte, stabiele hash (FNV-1a, 32 bit) als hex. */
function hash(s: string): string {
  let x = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0 }
  return x.toString(16).padStart(8, '0')
}

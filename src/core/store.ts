/*
 * Opslag (port van Store.kt): één JSON-document (habit-tracker v2) met categorieën, habits, afvinkingen, personen,
 * mappen, taken en instellingen. Hetzelfde formaat als de Android-app, zodat export/import in beide richtingen werkt.
 * Lezen is tolerant (zoals org.json: ontbrekende of verkeerde velden krijgen hun standaardwaarde; oude versies worden omgezet).
 * Opslaan gaat via een kleine sleutel-waarde-opslag (localStorage in de browser, anders in het geheugen).
 */
import { BG_CARDS_MAX, BG_DEFAULTS, clampPct } from './backgrounds'
import { HM_RE, KEY_RE, validHm } from './dates'
import { LANGS } from './i18n'
import { STD_FOLDERS, stdHabit, stdPerson } from './content'
import { DONE_ORDER_DAYS,
  ALL_DAYS, Archived, Category, Check, Db, DayFonts, Folder, Habit, Line, MONTH_SORTS, NEW_FOLDER, PASTELS, Person, SORTS, TASK_MAX, Task,
  createdFromId, newId, normTimes,
} from './model'
import { Runtime, Shown } from './planner'

/* ---------------- sleutel-waarde-opslag ---------------- */

/** Kleine opslag-abstractie (vervangt SharedPreferences). */
export interface KeyValueStore {
  get(key: string): string | null
  /** true = blijvend bewaard; false = mislukt (opslag vol of geblokkeerd), staat dan alleen in het geheugen. */
  set(key: string, value: string): boolean
  remove(key: string): void
}
/** Alleen in het geheugen (tests, of als localStorage niet beschikbaar is). */
export class MemoryStore implements KeyValueStore {
  private readonly m = new Map<string, string>()
  get(key: string): string | null { return this.m.get(key) ?? null }
  set(key: string, value: string): boolean { this.m.set(key, value); return true }
  remove(key: string): void { this.m.delete(key) }
}
/** localStorage, met elke toegang in try/catch; lukt het niet (privévenster, geblokkeerd, vol), dan blijft het in het geheugen. */
export class BrowserStore implements KeyValueStore {
  private readonly mem = new MemoryStore()
  private ls(): Storage | null { try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null } }
  get(key: string): string | null {
    try { const l = this.ls(); if (l) { const v = l.getItem(key); if (v != null) return v } } catch { /* geheugen */ }
    return this.mem.get(key)
  }
  /** 5.8 (audit AUD-006): geeft false als localStorage ontbreekt of weigert (vol, geblokkeerd); de waarde staat dan alleen in het geheugen. */
  set(key: string, value: string): boolean {
    this.mem.set(key, value)
    try { const l = this.ls(); if (!l) return false; l.setItem(key, value); return true } catch { return false }
  }
  remove(key: string): void {
    this.mem.remove(key)
    try { this.ls()?.removeItem(key) } catch { /* niets */ }
  }
}
/** Sleutel van het hoofddocument in localStorage. */
export const STORE_KEY = 'crosshabit'

/* ---------------- tolerant lezen (zoals org.json) ---------------- */

type JObj = Record<string, unknown>
function isObj(v: unknown): v is JObj { return typeof v === 'object' && v !== null && !Array.isArray(v) }
function has(o: JObj, k: string): boolean { return Object.prototype.hasOwnProperty.call(o, k) }
function isNull(o: JObj, k: string): boolean { return !has(o, k) || o[k] === null }
/** org.json optString: ontbreekt = standaardwaarde; anders de tekst (ook van getallen en booleans). */
/** Briefing 13: afrondingen die een taak zonder 'completions' krijgt (zie Task). */
function defaultCompletions(t: Task): string[] { return t.done ? [t.doneOn ?? t.day].filter(x => x !== '') : [] }
function toStr(v: unknown, def = ''): string { return v === undefined ? def : v === null ? 'null' : typeof v === 'string' ? v : typeof v === 'object' ? JSON.stringify(v) : String(v) }
function optString(o: JObj, k: string, def = ''): string { return has(o, k) ? toStr(o[k], def) : def }
/** Niet-lege tekst of null (Json.str in Kotlin). */
function str(o: JObj, k: string): string | null { if (isNull(o, k)) return null; const s = optString(o, k); return s.length ? s : null }
function toBool(v: unknown, def: boolean): boolean {
  if (typeof v === 'boolean') return v
  if (typeof v === 'string') { const l = v.toLowerCase(); if (l === 'true') return true; if (l === 'false') return false }
  return def
}
function optBoolean(o: JObj, k: string, def = false): boolean { return toBool(o[k], def) }
function toNum(v: unknown, def: number): number {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.trunc(v)
  if (typeof v === 'string' && v.trim() !== '') { const n = Number(v); if (Number.isFinite(n)) return Math.trunc(n) }
  return def
}
function optInt(o: JObj, k: string, def = 0): number { return toNum(o[k], def) }
const optLong = optInt
function optArray(o: JObj, k: string): unknown[] | null { const v = o[k]; return Array.isArray(v) ? v : null }
function optObject(o: JObj, k: string): JObj | null { const v = o[k]; return isObj(v) ? v : null }
function coerceIn(n: number, min: number, max: number): number { return n < min ? min : n > max ? max : n }

const ID_RE = /^[A-Za-z0-9_:.-]{1,60}$/

/* ---------------- JSON-formaat ---------------- */

export interface MigrationReport { habits: number; checks: number; withTime: number; linkedToSuggestion: number; looseReminders: number; logDropped: boolean }

export const Json = {
  /* ---------------- versie 2 ---------------- */

  writeV2(d: Db): JObj {
    const s = d.settings
    return {
      app: 'habit-tracker', versie: 2,
      categories: d.categories.map(c => ({ id: c.id, key: c.key ?? null, name: c.customName ?? null, emoji: c.emoji ?? null })),
      habits: d.habits.map(h => habitJson(h)),
      // 5.6.1: verwijderde habits met geschiedenis (Archief in Maand), met hun laatste instellingen en plek bij personen
      archive: d.archive.map(a => ({ habit: habitJson(a.habit), at: a.at, links: a.links.map(([pid, i]) => ({ person: pid, index: i })) })),
      checks: [...d.checks.values()].map(c => ({ habit: c.habitId, date: c.date, name: c.name, time: c.time ?? null, category: c.categoryId ?? null, categoryName: c.categoryName ?? null })),
      persons: d.persons.map(p => {
        const o: JObj = { id: p.id, key: p.key ?? null, name: p.customName ?? null, about: p.customAbout ?? null,
          lines: p.customLines != null ? p.customLines.map(l => ({ time: l.time, text: l.text })) : null, habits: [...p.habitIds] }
        if (p.customEmoji != null) o.emoji = p.customEmoji
        return o
      }),
      folders: d.folders.map(f => ({ id: f.id, name: f.customName ?? null, expanded: f.expanded, key: f.key ?? null, color: f.color ?? null })),
      settings: {
        lang: s.lang, paused: s.paused, customOrder: s.customOrder, sort: s.sort, personSort: s.personSort, foldersSeeded: s.foldersSeeded, personCopies: s.personCopies,
        theme: s.theme, sound: s.sound, goalsFromHints: s.goalsFromHints, startDates: s.startDates, todayZones: s.todayZones, looseExpanded: s.looseExpanded,
        tasksOpen: s.tasksOpen, blocks: [...s.blocks], blocksSeeded: s.blocksSeeded, taskSeq: s.taskSeq,
        timedOpen: s.timedOpen, untimedOpen: s.untimedOpen, rainbow: s.rainbow, quotes: s.quotes,
        dayView: s.dayView, dayFont: s.dayFont, introOpens: s.introOpens, introActs: s.introActs, monthOrder: [...s.monthOrder], monthOpen: [...s.monthOpen], pausedCategories: [...s.pausedCategories],
        migrated55: s.migrated55, monthSort: s.monthSort, iconsSeeded: s.iconsSeeded, pickedSeeded: s.pickedSeeded, removedPeople: [...s.removedPeople],
        removedHabits: [...s.removedHabits], monthArchiveOpen: s.monthArchiveOpen,
        // 5.8: alleen als ze gezet zijn, zodat een oudere export ongewijzigd terugkomt
        ...(s.lastExport > 0 ? { lastExport: s.lastExport } : {}), ...(s.exportNag > 0 ? { exportNag: s.exportNag } : {}),
        // 12-2026: alleen als hij aan staat (zoals emoji bij personen), zodat een Android-export ongewijzigd terugkomt; Android negeert onbekende sleutels
        ...(s.people1226 ? { people1226: true } : {}),
        // 11 dec: alleen als ze afwijken van de standaard
        ...(s.bgCards !== BG_DEFAULTS.cards ? { bgCards: s.bgCards } : {}), ...(s.bgImage !== BG_DEFAULTS.image ? { bgImage: s.bgImage } : {}),
      },
      // 4.1: tijd op één dag (de standaardtijd van de habit blijft ongewijzigd)
      dayTimes: Object.fromEntries(d.dayTimes),
      // 4.0: taken (actief en archief) in één lijst; de volgorde is de volgorde van de actieve taken
      // 5.8: dueTime en doneOn alleen als ze gezet zijn (oudere versies negeren onbekende sleutels)
      tasks: d.tasks.map(t => ({ id: t.id, text: t.text, done: t.done, status: t.status, day: t.day, seq: t.seq,
        ...(t.dueTime != null ? { dueTime: t.dueTime } : {}), ...(t.doneOn != null ? { doneOn: t.doneOn } : {}),
        // briefing 13: alle afrondingen per dag, alleen als ze afwijken van wat uit done/doneOn/day volgt (dan blijft een oude
        // export ongewijzigd en negeren oudere versies de sleutel)
        ...(t.completions.join() !== defaultCompletions(t).join() ? { completions: [...t.completions] } : {}) })),
      // briefing 11: volgorde in Gedaan per dag (alleen als er een is)
      ...(d.doneOrder.size > 0 ? { doneOrder: Object.fromEntries([...d.doneOrder].map(([k, v]) => [k, [...v]])) } : {}),
      // D (11 dec): probeer-modus van vandaag (één waarde)
      ...(d.dayOverride != null ? { dayOverride: { date: d.dayOverride.date, personId: d.dayOverride.personId, done: d.dayOverride.done } } : {}),
    }
  },

  readV2(o: unknown): Db | null {
    if (!isObj(o) || optInt(o, 'versie') !== 2) return null
    const d = new Db()
    for (const c of optArray(o, 'categories') ?? []) if (isObj(c)) {
      const id = str(c, 'id'); if (id == null) continue
      if (d.category(id) == null) d.categories.push(new Category(id, str(c, 'key'), str(c, 'name'), str(c, 'emoji')))
    }
    for (const h of optArray(o, 'habits') ?? []) if (isObj(h)) { const x = readHabit(h, d); if (x) d.habits.push(x) }
    // mappen (vanaf v3). Oudere data heeft er geen: habits die vanuit Dagritmes zijn gemaakt en nog nergens staan, komen in "Ongesorteerd".
    const hasFolders = has(o, 'folders')
    for (const f of optArray(o, 'folders') ?? []) if (isObj(f)) {
      const id = str(f, 'id'); if (id == null) continue
      if (d.folder(id) == null) {
        const k = str(f, 'key'); const col = str(f, 'color')?.toUpperCase() ?? null
        d.folders.push(new Folder(id, str(f, 'name'), optBoolean(f, 'expanded', true), k != null && STD_FOLDERS.some(sf => sf.key === k) ? k : null,
          col != null && PASTELS.includes(col) ? col : null))
      }
    }
    const sys = d.folders.find(f => f.system)
    if (!sys) d.folders.unshift(new Folder(NEW_FOLDER)); else { d.folders.splice(d.folders.indexOf(sys), 1); d.folders.unshift(sys) }   // "Ongesorteerd" altijd bovenaan
    for (const hj of optArray(o, 'habits') ?? []) {
      if (!isObj(hj)) continue; const h = d.habit(str(hj, 'id')); if (!h) continue
      if (hasFolders) { const fid = str(hj, 'folder'); h.folderId = fid != null && d.folder(fid) != null ? fid : null }
      else h.folderId = h.source.startsWith('person:') && h.categoryId == null && !h.active ? NEW_FOLDER : null
    }
    // 5.6.1: Archief (na de mappen, zodat de map van een verwijderde habit bewaard blijft)
    for (const e of optArray(o, 'archive') ?? []) if (isObj(e)) {
      const hj = optObject(e, 'habit'); if (!hj) continue; const h = readHabit(hj, d); if (!h) continue
      const fid = str(hj, 'folder'); h.folderId = fid != null && d.folder(fid) != null ? fid : null
      const links: [string, number][] = []
      for (const l of optArray(e, 'links') ?? []) if (isObj(l)) { const pid = str(l, 'person'); if (pid != null) links.push([pid, optInt(l, 'index')]) }
      d.archive.push(new Archived(h, links, optLong(e, 'at')))
    }
    for (const c of optArray(o, 'checks') ?? []) if (isObj(c)) {
      const hid = str(c, 'habit'); if (hid == null) continue
      const date = str(c, 'date'); if (date == null || !KEY_RE.test(date)) continue
      // oude afvinkingen hadden geen tijdstip: die horen bij het (eerste) tijdstip van de habit
      const time = has(c, 'time') ? str(c, 'time') : d.habit(hid)?.time ?? null
      const ck = new Check(hid, date, str(c, 'name') ?? '', str(c, 'category'), str(c, 'categoryName'), time); d.checks.set(ck.key, ck)
    }
    for (const p of optArray(o, 'persons') ?? []) if (isObj(p)) {
      const id = str(p, 'id'); if (id == null) continue
      const la = optArray(p, 'lines')
      const lines = la == null ? null : la.filter(isObj).flatMap(l => { const t = str(l, 'time'); return t != null && HM_RE.test(t) ? [new Line(t, optString(l, 'text'))] : [] })
      const hids = (optArray(p, 'habits') ?? []).map(x => toStr(x)).filter(x => d.habit(x) != null)
      const k = str(p, 'key')
      d.persons.push(new Person(id, { key: k != null && stdPerson(k) ? k : null, customName: str(p, 'name'), customAbout: str(p, 'about'), customLines: lines, habitIds: hids,
        customEmoji: has(p, 'emoji') && !isNull(p, 'emoji') ? optString(p, 'emoji') : null }))     // "" = bewust geen icoon
    }
    const s = optObject(o, 'settings')
    if (s) {
      const t = d.settings
      t.lang = has(LANGS, optString(s, 'lang')) ? optString(s, 'lang') : 'nl'; t.paused = optBoolean(s, 'paused'); t.customOrder = optBoolean(s, 'customOrder')
      t.sort = SORTS.includes(optString(s, 'sort', 'new')) ? optString(s, 'sort', 'new') : 'new'
      t.personSort = SORTS.includes(optString(s, 'personSort', 'new')) ? optString(s, 'personSort', 'new') : 'new'
      t.foldersSeeded = optBoolean(s, 'foldersSeeded'); t.personCopies = optBoolean(s, 'personCopies')
      const theme = optString(s, 'theme', 'auto'); t.theme = ['auto', 'light', 'dark'].includes(theme) ? theme : 'auto'
      t.sound = optBoolean(s, 'sound', true); t.goalsFromHints = optBoolean(s, 'goalsFromHints'); t.startDates = optBoolean(s, 'startDates'); t.todayZones = optBoolean(s, 'todayZones')
      t.looseExpanded = optBoolean(s, 'looseExpanded', true)
      // "energy" (stemming, tot en met 3.10) wordt niet meer gelezen en verdwijnt bij de volgende keer opslaan
      t.tasksOpen = optBoolean(s, 'tasksOpen', true)
      t.timedOpen = optBoolean(s, 'timedOpen', true); t.untimedOpen = optBoolean(s, 'untimedOpen', true); t.rainbow = optBoolean(s, 'rainbow', false); t.quotes = optBoolean(s, 'quotes', false)
      t.blocksSeeded = optBoolean(s, 'blocksSeeded'); t.taskSeq = optLong(s, 'taskSeq')
      // 5.5: één keuze "Weergave dagplanning". Uit 5.4: Tekstgrootte Klein werd Compact, anders Groot
      const dv = optString(s, 'dayView'); t.dayView = dv === 'compact' ? 'compact' : dv === 'large' ? 'large' : optString(s, 'dayText') === 'small' ? 'compact' : 'large'
      t.dayFont = DayFonts.migrate(optString(s, 'dayFont'))
      t.migrated55 = optBoolean(s, 'migrated55')
      // bestaande gebruikers (van vóór 5.5) zien de uitleg niet meer
      t.introOpens = has(s, 'introOpens') ? coerceIn(optInt(s, 'introOpens'), 0, Db.INTRO_OPENS) : Db.INTRO_OPENS
      t.introActs = coerceIn(optInt(s, 'introActs'), 0, Db.INTRO_ACTS)
      t.lastExport = Math.max(0, optLong(s, 'lastExport')); t.exportNag = Math.max(0, optLong(s, 'exportNag'))
      for (const x of optArray(s, 'monthOpen') ?? []) { const v = toStr(x); if (ID_RE.test(v)) t.monthOpen.add(v) }
      for (const x of optArray(s, 'pausedCategories') ?? []) { const v = toStr(x); if (ID_RE.test(v)) t.pausedCategories.add(v) }      // briefing 7
      for (const x of optArray(s, 'monthOrder') ?? []) { const v = toStr(x); if (ID_RE.test(v)) t.monthOrder.push(v) }
      t.monthSort = MONTH_SORTS.includes(optString(s, 'monthSort', 'color')) ? optString(s, 'monthSort', 'color') : 'color'
      t.iconsSeeded = optBoolean(s, 'iconsSeeded'); t.pickedSeeded = optBoolean(s, 'pickedSeeded')
      for (const x of optArray(s, 'removedHabits') ?? []) { const v = toStr(x); if (stdHabit(v)) t.removedHabits.add(v) }
      t.monthArchiveOpen = optBoolean(s, 'monthArchiveOpen'); t.people1226 = optBoolean(s, 'people1226')
      t.bgCards = clampPct(optInt(s, 'bgCards', BG_DEFAULTS.cards), 0, BG_CARDS_MAX); t.bgImage = clampPct(optInt(s, 'bgImage', BG_DEFAULTS.image), 0, 100)
      for (const x of optArray(s, 'removedPeople') ?? []) { const v = toStr(x); if (stdPerson(v)) t.removedPeople.add(v) }
      const b = optArray(s, 'blocks'); if (b) d.setBlocks(b.map(x => toStr(x)))
    }
    for (const t of optArray(o, 'tasks') ?? []) if (isObj(t)) {
      const id = str(t, 'id'); if (id == null || !ID_RE.test(id) || d.task(id) != null) continue
      // G1 (11 dec): het to-do-archief bestaat niet meer; gearchiveerde to-do's worden bij het laden verwijderd (gekozen: alles weg)
      if (optString(t, 'status') === 'archived') continue
      const text = d.cleanTask(optString(t, 'text')).substring(0, TASK_MAX); if (text.length === 0) continue
      const day = str(t, 'day'); if (day == null || !KEY_RE.test(day)) continue
      const due = str(t, 'dueTime'); const doneOn = str(t, 'doneOn'); const done = optBoolean(t, 'done')
      const comp = optArray(t, 'completions')
      const completions = comp == null ? null : comp.map(x => toStr(x)).filter(x => KEY_RE.test(x)).slice(0, 5000)
      d.tasks.push(new Task(id, text, done, 'active', day, optLong(t, 'seq'),
        due != null && validHm(due) ? due : null, done && doneOn != null && KEY_RE.test(doneOn) ? doneOn : null, completions))
    }
    const m = optObject(o, 'dayTimes')
    if (m) for (const k of Object.keys(m)) {
      const v = optString(m, k); const parts = k.split('|')
      if (validHm(v) && parts.length === 3 && KEY_RE.test(parts[0]) && HM_RE.test(parts[2]) && d.habit(parts[1]) != null) d.dayTimes.set(k, v)
    }
    d.settings.taskSeq = Math.max(d.settings.taskSeq, ...d.tasks.map(t => t.seq), 0)
    // briefing 11: volgorde in Gedaan per dag
    const order = optObject(o, 'doneOrder')
    if (order) for (const k of Object.keys(order).filter(k => KEY_RE.test(k)).sort().slice(-DONE_ORDER_DAYS)) {
      const list = (optArray(order, k) ?? []).map(x => toStr(x)).filter(x => /^(h:[^|]{1,80}\|(\d{2}:\d{2})?|t:.{1,80})$/.test(x)).slice(0, 500)
      if (list.length > 0) d.doneOrder.set(k, [...new Set(list)])
    }
    // D (11 dec): probeer-modus; kapot of onbekend = negeren
    const ov = optObject(o, 'dayOverride')
    if (ov) {
      const date = optString(ov, 'date'); const pid = (ov as Record<string, unknown>)['personId']; const done = optObject(ov, 'done')
      if (date != null && KEY_RE.test(date) && (pid === null || (typeof pid === 'string' && d.person(pid) != null))) {
        const clean: Record<string, string[]> = {}
        if (done) for (const k of Object.keys(done)) {
          const v = (done as Record<string, unknown>)[k]
          if (Array.isArray(v)) { const ids = [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 120))].slice(0, 200); if (ids.length > 0) clean[k] = ids }
        }
        d.dayOverride = { date, personId: (pid as string | null), done: clean }
      }
    }
    // habits met een persoon als bron worden koppelingen (oude exports)
    d.habits.forEach(h => { if (h.source.startsWith('person:')) { const p = d.person(h.source.substring('person:'.length)); if (p && !p.habitIds.includes(h.id)) p.habitIds.push(h.id) } })
    return d
  },

  /* ---------------- werkstand (alleen in het geheugen in de webapp; formaat zoals Android) ---------------- */

  writeRuntime(r: Runtime): JObj {
    return {
      cursor: r.cursor,
      snoozes: r.snoozes.map(([h, at]) => ({ habit: h, at })),
      moved: Object.fromEntries(r.moved), cancelled: [...r.cancelled],
      shown: r.shown.map(s => ({ habit: s.habitId, date: s.date, title: s.title, body: s.body, time: s.time ?? null })),
    }
  },
  readRuntime(raw: string | null | undefined): Runtime {
    const r = new Runtime(); if (raw == null || raw.trim() === '') return r
    try {
      const o = JSON.parse(raw); if (!isObj(o)) return r
      r.cursor = optLong(o, 'cursor')
      for (const x of optArray(o, 'snoozes') ?? []) if (isObj(x)) r.snoozes.push([optString(x, 'habit'), optLong(x, 'at')])
      const m = optObject(o, 'moved'); if (m) for (const k of Object.keys(m)) { const v = optString(m, k); if (HM_RE.test(v)) r.moved.set(k, v) }
      for (const x of optArray(o, 'cancelled') ?? []) { const v = toStr(x); if (v.includes('|')) r.cancelled.add(v) }
      for (const x of optArray(o, 'shown') ?? []) if (isObj(x)) r.shown.push(new Shown(optString(x, 'habit'), optString(x, 'date'), optString(x, 'title'), optString(x, 'body'), str(x, 'time')))
    } catch { /* lege werkstand */ }
    return r
  },

  /* ---------------- migratie van 1.x ---------------- */

  /** Tijdstip uit de oude meldingsinstelling, zodat geen enkele melding verloren gaat. */
  timeFromV1(n: JObj | null): string | null {
    if (n == null) return null
    const mode = optString(n, 'mode', 'off')
    const hm = (k: string, def: string) => { const v = optString(n, k); return HM_RE.test(v) ? v : def }
    switch (mode) {
      case 'daily': return hm('dailyTime', '10:00')
      case 'window': return hm('winStart', '09:00')
      case 'flexible': switch (optString(n, 'pref')) { case 'morning': return '09:00'; case 'afternoon': return '13:00'; case 'evening': return '18:00'; default: return '10:00' }
      default: return null       // "off" en het oude "manual"
    }
  },
  /** Oude gewoontes + afvinkingen + meldingstijden naar 2.0. Logboek en oude meldingsstatus vervallen. */
  migrateV1(habitsRaw: string | null, notifRaw: string | null): [Db, MigrationReport] {
    const d = Db.seeded()
    let n = 0, checks = 0, withTime = 0
    let arr: unknown[] | null = null
    try {
      const t = habitsRaw?.trim()
      if (t != null) { const v = JSON.parse(t); arr = t.startsWith('[') ? (Array.isArray(v) ? v : null) : (isObj(v) ? optArray(v, 'habits') : null) }
    } catch { arr = null }
    const newOrder: Habit[] = []
    if (arr != null) for (const o of arr) {
      if (!isObj(o)) continue
      const name = optString(o, 'name').trim().substring(0, 40); if (name.length === 0) continue
      let id = optString(o, 'id'); if (!ID_RE.test(id) || d.habit(id) != null || newOrder.some(h => h.id === id)) id = newId()
      const time = Json.timeFromV1(optObject(o, 'notif')); if (time != null) withTime++
      // Niets samenvoegen: ook een gewoonte met de naam van een standaardsuggestie blijft een eigen habit
      const h = new Habit(id, { customName: name, times: normTimes([time]), days: new Set(ALL_DAYS), active: true, source: 'own', legacyIcon: str(o, 'icon'), legacyEmoji: str(o, 'emoji') })
      newOrder.push(h); n++
      const done = optObject(o, 'done')
      if (done) for (const k of Object.keys(done)) {
        const v = done[k]
        if (KEY_RE.test(k) && v !== undefined && v !== false && v !== 0) {
          const ck = new Check(id, k, name, h.categoryId, d.categoryName(h.categoryId), time); d.checks.set(ck.key, ck); checks++
        }
      }
    }
    d.habits.unshift(...newOrder)                  // eigen (actieve) gewoontes bovenaan, in de oude volgorde
    // Oude meldingsstand: pauze of "alles uit" wordt de nieuwe pauzeschakelaar
    let logDropped = false
    try {
      if (notifRaw != null) {
        const s = JSON.parse(notifRaw)
        if (isObj(s)) {
          logDropped = has(s, 'log') || has(s, 'sent')
          const p = optObject(s, 'pause')
          const pauseOn = p != null && optBoolean(p, 'active') && (isNull(p, 'until') || optLong(p, 'until') > Date.now() || optString(p, 'resume') === 'ask')
          const st = optObject(s, 'settings')
          const off = st != null && optBoolean(st, 'enabled', true) === false
          d.settings.paused = pauseOn || off
        }
      }
    } catch { /* oude meldingsstand onleesbaar: negeren */ }
    return [d, { habits: n, checks, withTime, linkedToSuggestion: 0, looseReminders: 0, logDropped }]
  },

  /* ---------------- export / import ---------------- */

  exportText(d: Db): string { return JSON.stringify({ ...Json.writeV2(d), geexporteerd: new Date().toISOString() }, null, 2) },
  /** Import: 2.0-export, of een oude export (lijst of {habits}) van vóór 2.0. Logboekgegevens worden genegeerd. null = onleesbaar. */
  parseImport(text: string): Db | null {
    try {
      const t = text.trim()
      if (t.startsWith('[')) { const d = Json.migrateV1(t, null)[0]; return d.habits.some(h => h.active) ? d : null }
      const o = JSON.parse(t)
      if (!isObj(o)) return null
      if (optInt(o, 'versie') === 2) { const d = Json.readV2(o); d?.addMissingDefaults(); return d }
      if (has(o, 'habits')) { const a = optArray(o, 'habits'); const d = Json.migrateV1(a != null ? JSON.stringify(a) : null, null)[0]; return d.habits.some(h => h.active) ? d : null }
      return null
    } catch { return null }
  },
}

/** Lijst datums ("yyyy-MM-dd"); iets anders wordt overgeslagen. */
function dateList(o: JObj, k: string): string[] {
  const v = (o as Record<string, unknown>)[k]
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && KEY_RE.test(x)) : []
}

function habitJson(h: Habit): JObj {
  const o: JObj = { id: h.id, key: h.key ?? null, name: h.customName ?? null, times: [...h.times] }
  if (h.goal != null) o.goal = h.goal
  if (h.startDate != null) o.start = h.startDate
  if (h.below) o.below = true
  if (h.created > 0) o.created = h.created
  if (h.origin != null) o.origin = h.origin
  if (h.icon != null) o.symbol = h.icon
  if (h.libraryHabitId != null) o.libraryId = h.libraryHabitId
  if (h.onceDates.length > 0) o.once = [...h.onceDates]
  if (h.skipDates.length > 0) o.skip = [...h.skipDates]
  o.days = [...h.days].sort((a, b) => a - b); o.category = h.categoryId ?? null
  o.active = h.active; o.source = h.source
  o.inLibrary = h.inLibrary
  if (h.folderId != null) o.folder = h.folderId
  if (h.legacyIcon != null) o.icon = h.legacyIcon
  if (h.legacyEmoji != null) o.emoji = h.legacyEmoji
  return o
}

function readHabit(h: JObj, d: Db): Habit | null {
  const id = str(h, 'id')
  if (id == null || !ID_RE.test(id) || d.habit(id) != null || d.archive.some(a => a.habit.id === id)) return null
  const da = optArray(h, 'days')
  let days: Set<number> | null = da ? new Set(da.map(x => toNum(x, 0)).filter(x => x >= 1 && x <= 7)) : null
  // 12-2026: een lege lijst betekent "geen dagen gekozen" (inspiratiehabits zonder vaste planning); alleen ongeldige waarden: elke dag
  if (days != null && days.size === 0 && da!.length > 0) days = null
  // tijdstippen: vanaf 3.1 een lijst; oudere data had één "time"
  const ta = optArray(h, 'times')
  const times = normTimes(ta ? ta.map(x => toStr(x)) : [str(h, 'time')])
  const key = str(h, 'key'); const cat = str(h, 'category')
  return new Habit(id, {
    key: key != null && stdHabit(key) ? key : null, customName: str(h, 'name'), times, days: days ?? new Set(ALL_DAYS),
    categoryId: cat != null && d.category(cat) != null ? cat : null, active: optBoolean(h, 'active'), source: str(h, 'source') ?? 'own',
    legacyIcon: str(h, 'icon'), legacyEmoji: str(h, 'emoji'),
    // 2.0 had geen "inLibrary": habits van bekende personen staan pas in de bibliotheek als ze gepland zijn
    inLibrary: has(h, 'inLibrary') ? optBoolean(h, 'inLibrary') : !(key?.startsWith('p.') === true && !optBoolean(h, 'active')),
    goal: str(h, 'goal'), startDate: (() => { const s = str(h, 'start'); return s != null && KEY_RE.test(s) ? s : null })(), below: optBoolean(h, 'below'),
    created: has(h, 'created') ? optLong(h, 'created') : createdFromId(id), origin: str(h, 'origin'),
    icon: str(h, 'symbol'), pickedFrom: str(h, 'picked'), libraryHabitId: str(h, 'libraryId'),
    onceDates: dateList(h, 'once'), skipDates: dateList(h, 'skip'),
  })
}

/* ---------------- laden en opslaan ---------------- */

/** Bewaard document lezen; null als er niets (leesbaars) is. */
export function readStored(kv: KeyValueStore): Db | null { return loadStored(kv).db }

/** Waarom het bewaarde document niet te lezen is: kapot (geen geldige JSON of geen geldig document) of van een nieuwere versie. */
export type StoredProblem = 'corrupt' | 'newer'
/**
 * 5.8 (audit AUD-003): lezen met de reden als het niet lukt. [raw] is de oorspronkelijke tekst, zodat die bewaard kan worden
 * voordat er iets wordt overschreven.
 */
export function loadStored(kv: KeyValueStore): { db: Db | null; raw: string | null; problem: StoredProblem | null } {
  const raw = kv.get(STORE_KEY); if (raw == null) return { db: null, raw: null, problem: null }
  let o: unknown
  try { o = JSON.parse(raw) } catch { return { db: null, raw, problem: 'corrupt' } }
  if (isObj(o) && typeof o.versie === 'number' && o.versie > 2) return { db: null, raw, problem: 'newer' }
  try { const d = isObj(o) ? Json.readV2(o) : null; return d ? { db: d, raw, problem: null } : { db: null, raw, problem: 'corrupt' } }
  catch { return { db: null, raw, problem: 'corrupt' } }
}
/** Sleutel voor een reservekopie van onleesbare gegevens (nooit automatisch gewist). */
export function rescueKey(at: number): string { return `${STORE_KEY}-reserve-${new Date(at).toISOString().replace(/[:.]/g, '-')}` }

/** Opslaan; false als het niet blijvend lukte (5.8, audit AUD-006). */
export function writeStored(kv: KeyValueStore, d: Db): boolean {
  try { return kv.set(STORE_KEY, JSON.stringify(Json.writeV2(d))) } catch { return false }
}

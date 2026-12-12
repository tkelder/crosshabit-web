/*
 * App-staat (port van AppStore uit Store.kt en object Ui uit Ui.kt).
 * AppStore: de Db plus opslaan; `version` is een signal: elk component dat `AppStore.db` leest, tekent opnieuw na `commit()`.
 * Ui: tijdelijke schermstaat (filters, open kaarten, gekozen dag, melding, overlay …). Losse waarden zijn signals achter
 * getters/setters; lijsten en maps veranderen via de hulpfuncties (of roep `Ui.touch()` aan na een directe wijziging).
 */
import { signal } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { Db, ALL, type HabitFilter } from './core/model'
import { Json, BrowserStore, MemoryStore, STORE_KEY, loadStored, rescueKey, writeStored } from './core/store'
import type { KeyValueStore, MigrationReport, StoredProblem } from './core/store'
import { Runtime } from './core/planner'
import { I18n, setLangSource } from './core/i18n'
import { today } from './core/dates'

/* ---------------- AppStore ---------------- */

let _db: Db = new Db()
let kv: KeyValueStore | null = null
const versionSig = signal(0)
const introSig = signal(false)
/** 5.8 (audit AUD-003): onleesbare opslag bij het starten; de oorspronkelijke tekst is bewaard (sleutel, en in het geheugen). */
export interface StorageRescue { problem: StoredProblem; raw: string; key: string; kept: boolean }
const rescueSig = signal<StorageRescue | null>(null)
/** 5.8 (audit AUD-006): opslaan mislukte (melding al getoond tot het weer lukt). */
let saveWarned = false
/** Wordt aangeroepen als opslaan voor het eerst mislukt (de UI toont dan een melding met Exporteren). */
let onSaveFailed: () => void = () => { /* gezet door de UI */ }
export function setSaveFailedHandler(f: () => void): void { onSaveFailed = f }

export const AppStore = {
  KEY: STORE_KEY,
  /** Telt op bij elke wijziging; lezen (via [db]) laat een component opnieuw tekenen. */
  version: versionSig,
  /** De database; leest [version], dus schermen tekenen opnieuw na [bump]/[commit]. */
  get db(): Db { void versionSig.value; return _db },
  /** De database zonder te abonneren (achtergrondwerk, event handlers). */
  get dbRaw(): Db { return _db },
  /** Werkstand van herinneringen (alleen in het geheugen; de webapp heeft geen pushmeldingen). */
  rt: new Runtime(),
  migrationReport: null as MigrationReport | null,
  /** 5.5: de uitleg in Dag staat er tijdens deze opening van de app (alleen de eerste 5 openingen). */
  get introThisOpening(): boolean { return introSig.value },
  set introThisOpening(v: boolean) { introSig.value = v },

  /** Laden (eenmalig). [store]: standaard localStorage (met terugval op geheugen); [deviceLang]: standaard navigator.language. */
  init(store: KeyValueStore = new BrowserStore(), deviceLang: string = I18n.deviceLang()): void {
    if (kv != null) return
    kv = store
    // 5.5: nieuwe installatie volgt de taal van het toestel (anders Engels).
    // 5.8 (audit AUD-003): onleesbare opslag (kapot, of van een nieuwere versie) wordt eerst als reservekopie bewaard en gemeld,
    // pas daarna begint de app opnieuw met de standaardinhoud. Zo gaat er nooit stil iets verloren.
    const st = loadStored(store)
    if (st.problem != null && st.raw != null) {
      const key = rescueKey(Date.now())
      rescueSig.value = { problem: st.problem, raw: st.raw, key, kept: store.set(key, st.raw) }
    }
    _db = st.db ?? Db.seeded(st.raw == null ? deviceLang : I18n.deviceLang())
    _db.addMissingDefaults()
    if (_db.settings.exportNag === 0) _db.settings.exportNag = Date.now()      // 5.8: eerste gebruik telt als start van de export-herinnering
    try { void navigator.storage?.persist?.() } catch { /* niet beschikbaar */ }
    AppStore.introThisOpening = _db.settings.introOpens < Db.INTRO_OPENS      // telt deze opening van de app
    if (AppStore.introThisOpening) _db.settings.introOpens++
    AppStore.rt = new Runtime()
    AppStore.save()
  },
  /** Briefing 13: opslaan zonder melding; false = niet gelukt (de aanroeper draait zijn wijziging terug). */
  trySave(): boolean { return !kv || writeStored(kv, _db) },
  save(): void {
    if (!kv) return
    if (writeStored(kv, _db)) { saveWarned = false; return }
    if (!saveWarned) { saveWarned = true; onSaveFailed() }
  },
  /** 5.8: onleesbare opslag bij het starten (null = alles in orde of al gezien). */
  get rescue(): StorageRescue | null { return rescueSig.value },
  dismissRescue(): void { rescueSig.value = null },
  /** Opnieuw tekenen. */
  bump(): void { versionSig.value++ },
  /** Bewaar en teken bij (Ui.commit in Kotlin, zonder meldingen opnieuw te plannen). */
  commit(): void { AppStore.save(); AppStore.bump() },
  /**
   * 5.6 (H1): een sleep of het in- of uitklappen van een groep in Dag. Bij de tweede keer verdwijnt de uitleg meteen en komt hij
   * niet meer terug. Telt alleen zolang de uitleg er staat.
   */
  introAct(): void {
    if (!AppStore.introThisOpening) return
    const s = _db.settings
    if (++s.introActs >= Db.INTRO_ACTS) { s.introActs = Db.INTRO_ACTS; s.introOpens = Db.INTRO_OPENS; AppStore.introThisOpening = false }
  },
  /**
   * 5.6 (F3): "Reset naar standaard": alles weg en opnieuw beginnen zoals bij de eerste installatie (taal van het toestel,
   * uitleg in Dag weer vanaf het begin). De aanroeper doet daarna Ui.resetState() en Ui.commit().
   */
  resetAll(deviceLang: string = I18n.deviceLang()): void {
    _db = Db.seeded(deviceLang)
    _db.addMissingDefaults()
    _db.settings.introOpens = 1; AppStore.introThisOpening = true
    AppStore.rt = new Runtime(); AppStore.migrationReport = null
    AppStore.save()
  },
  replaceDb(d: Db): void { _db = d; _db.addMissingDefaults() },
  /** Export als JSON-tekst (hetzelfde formaat als de Android-app). */
  exportText(): string { return Json.exportText(_db) },
  /**
   * Import uit JSON-tekst (Android- of webexport, ook oude versies). Gelukt: vervangt alles, bewaart en tekent bij; anders false.
   * Zoals Android: de werkstand begint opnieuw (geen inhaal). De aanroeper zet de filters terug (Ui.resetFilters / resetState).
   */
  importText(text: string): boolean {
    const d = Json.parseImport(text); if (!d) return false
    AppStore.replaceDb(d); AppStore.rt = new Runtime({ cursor: Date.now() })
    AppStore.commit(); return true
  },
  /** Nieuwe dag? Open to-do's van eerdere dagen schuiven door naar vandaag (G1, idempotent). Ook: de klok tikt (Ui.clock). */
  dayCheck(): void {
    const t = today(); let changed = _db.rollTasks(t) > 0
    if (_db.expireOverride(t)) changed = true                     // D: na middernacht (of persoon weg) terug naar het eigen schema
    if (changed) { AppStore.save(); AppStore.bump() }
    Ui.clock++
  },
  /** Alleen voor tests: opnieuw laden uit [store] (standaard een lege geheugenopslag). */
  resetForTests(store: KeyValueStore = new MemoryStore(), deviceLang: string = 'nl'): void {
    kv = null; _db = new Db(); AppStore.rt = new Runtime(); AppStore.migrationReport = null
    AppStore.init(store, deviceLang)
    AppStore.bump()
  },
}
setLangSource(() => AppStore.db.lang)

/* ---------------- Ui ---------------- */

/** Melding onderin met eventueel een actie ("Ongedaan maken"). */
export interface ToastState { text: string; action: string | null; seq: number }
type Render = () => ComponentChildren

const uiVersion = signal(0)
const s = {
  circleTab: signal(0), circleSeq: signal(0),
  fbText: signal(''), fbSeq: signal(0), fbMs: signal(3000),
  resetSeq: signal(0), powerSave: signal(false), systemDark: signal(false),
  openSwipe: signal<string | null>(null), bottomBar: signal<Render | null>(null), overlay: signal<Render | null>(null),
  day: signal<string | null>(null), clock: signal(0), taskEdit: signal<string | null>(null),
  toast: signal<ToastState | null>(null),
  goto: signal<string | null>(null),
}
const FB_MS = 3000
let fbTimer: ReturnType<typeof setTimeout> | null = null
let toastTimer: ReturnType<typeof setTimeout> | null = null
let toastResolve: ((acted: boolean) => void) | null = null
const filters: Record<string, string> = { today: ALL, insp: ALL, month: ALL }
const openPersons: string[] = []
/** E (11 dec): één gecombineerd filter, gedeeld door Habits en Maand. */
const hf: { cats: string[]; folders: string[] } = { cats: [], folders: [] }
const open: Record<string, boolean> = {}

function endToast(acted: boolean): void {
  if (toastTimer) { clearTimeout(toastTimer); toastTimer = null }
  const r = toastResolve; toastResolve = null; s.toast.value = null
  r?.(acted)
}

export const Ui = {
  FB_MS,
  /** Telt op bij elke wijziging van lijsten/maps hieronder (filters, openPersons, open). */
  version: uiVersion,
  /** Na een directe wijziging van filters/openPersons/open: opnieuw tekenen. */
  touch(): void { uiVersion.value++ },

  /** 5.5: handgetekende groene cirkel om een tabnaam: [circleTab] (0 = Dag, 1 = Habits), [circleSeq] telt op bij elke trigger. */
  get circleTab(): number { return s.circleTab.value },
  get circleSeq(): number { return s.circleSeq.value },
  circle(tab: number): void { s.circleTab.value = tab; s.circleSeq.value++ },

  /**
   * 5.6: één centrale melding onder de tabbladen. Elke nieuwe tekst start de timer opnieuw; na [fbMs] (standaard 3 s) is hij weg.
   * Lege tekst = meteen weg. [fbSeq] telt op bij elke nieuwe tekst (voor de animatie).
   */
  get fb(): string { return s.fbText.value },
  set fb(v: string) { Ui.say(v, FB_MS) },
  get fbSeq(): number { return s.fbSeq.value },
  get fbMs(): number { return s.fbMs.value },
  /** Melding met een eigen duur (regenboogstand: 2 s). */
  say(text: string, ms: number): void {
    if (fbTimer) { clearTimeout(fbTimer); fbTimer = null }
    s.fbText.value = text; s.fbMs.value = ms; s.fbSeq.value++
    if (text !== '') { const seq = s.fbSeq.value; fbTimer = setTimeout(() => { if (s.fbSeq.value === seq) s.fbText.value = '' ; fbTimer = null }, ms) }
    // A3/B9 (11 dec): elke melding staat onderin (zelfde toast als "Ongedaan maken"), nooit meer in de layout bovenin.
    // Leeg maakt alleen een melding zonder actie weg; een toast met "Ongedaan maken" blijft zijn eigen tijd staan.
    if (text !== '') void Ui.toast(text, null, ms)
    else if (s.toast.peek() != null && s.toast.peek()!.action == null) endToast(false)
  },
  /** Toegankelijkheid: duur van een melding (Android rekent hier met TalkBack; op het web ongewijzigd). */
  showMs(ms: number, _controls: boolean = false): number { return ms },

  /** De melding onderin die nu staat (of null). */
  get toastState(): ToastState | null { return s.toast.value },
  /**
   * 5.6: melding onderin (met eventueel "Ongedaan maken"): een nieuwe vervangt de vorige meteen, en hij blijft [ms] staan.
   * Geeft true als op de actie is getikt (de UI roept dan [toastAction] aan).
   */
  toast(text: string, action: string | null = null, ms: number = FB_MS): Promise<boolean> {
    endToast(false)
    return new Promise<boolean>(resolve => {
      toastResolve = resolve
      s.toast.value = { text, action, seq: (s.toast.peek()?.seq ?? 0) + 1 }
      toastTimer = setTimeout(() => endToast(false), Ui.showMs(ms, action != null))
    })
  },
  /** Tik op de actie van de melding onderin. */
  toastAction(): void { endToast(true) },
  /** Melding onderin wegvegen zonder actie. */
  toastDismiss(): void { endToast(false) },

  /** 5.6: verhoogt bij "Reset naar standaard": het hoofdscherm gaat dan terug naar Dag. */
  get resetSeq(): number { return s.resetSeq.value },
  /** 5.6 (F3): schermtoestand terug naar het begin. */
  resetState(): void {
    Object.keys(filters).forEach(k => { filters[k] = ALL }); hf.cats = []; hf.folders = []; openPersons.length = 0; Object.keys(open).forEach(k => delete open[k])
    s.day.value = null; s.openSwipe.value = null; s.taskEdit.value = null; s.overlay.value = null; s.bottomBar.value = null; Ui.fb = ''
    endToast(false); s.resetSeq.value++; Ui.touch()
  },
  /** Zuinige stand (op het web niet bekend; de UI mag dit zetten). */
  get powerSave(): boolean { return s.powerSave.value },
  set powerSave(v: boolean) { s.powerSave.value = v },
  /** Donkere modus van het systeem (prefers-color-scheme), bijgewerkt door de UI. */
  get systemDark(): boolean { return s.systemDark.value },
  set systemDark(v: boolean) { s.systemDark.value = v },
  /** Weergave: Automatisch = volgt het systeem; Licht = beige; Donker = donker. */
  isDark(): boolean {
    switch (AppStore.db.settings.theme) { case 'dark': return true; case 'light': return false; default: return Ui.systemDark || Ui.powerSave }
  },

  /** Categoriefilter per tabblad ("today", "insp", "month"; ALL = "Alles"). */
  get filters(): Readonly<Record<string, string>> { void uiVersion.value; return filters },
  filter(tab: string): string { void uiVersion.value; return filters[tab] ?? ALL },
  setFilter(tab: string, categoryId: string): void { filters[tab] = categoryId; Ui.touch() },
  /** Filters die op deze (verwijderde) categorie stonden, terug naar Alles. */
  resetFilters(categoryId?: string): void {
    Object.keys(filters).forEach(k => { if (categoryId === undefined || filters[k] === categoryId) filters[k] = ALL })
    if (categoryId === undefined) { hf.cats = []; hf.folders = [] } else hf.cats = hf.cats.filter(x => x !== categoryId)
    Ui.touch()
  },
  /** E: het gecombineerde filter van Habits en Maand (categorieën OF, mappen OF, ertussen EN). */
  habitFilter(): HabitFilter { void uiVersion.value; return { cats: [...hf.cats], folders: [...hf.folders] } },
  /** Aantal actieve filters (elke categorie en elke map telt één). */
  habitFilterCount(): number { void uiVersion.value; return hf.cats.length + hf.folders.length },
  toggleHabitFilter(kind: 'cat' | 'folder', id: string): void {
    const k = kind === 'cat' ? 'cats' : 'folders'
    hf[k] = hf[k].includes(id) ? hf[k].filter(x => x !== id) : [...hf[k], id]; Ui.touch()
  },
  clearHabitFilter(): void { hf.cats = []; hf.folders = []; Ui.touch() },
  /** Een verwijderde map uit het filter halen. */
  dropFolderFilter(folderId: string): void { if (hf.folders.includes(folderId)) { hf.folders = hf.folders.filter(x => x !== folderId); Ui.touch() } },
  /** 5.6: welke personen zijn uitgeklapt (meerdere tegelijk). */
  get openPersons(): readonly string[] { void uiVersion.value; return openPersons },
  isPersonOpen(id: string): boolean { void uiVersion.value; return openPersons.includes(id) },
  setPersonOpen(id: string, on: boolean): void {
    const i = openPersons.indexOf(id)
    if (on && i < 0) openPersons.push(id); else if (!on && i >= 0) openPersons.splice(i, 1)
    Ui.touch()
  },
  togglePerson(id: string): void { Ui.setPersonOpen(id, !openPersons.includes(id)) },
  /** Welke groepen (categorieën/mappen) opengeklapt zijn; sleutel → open. */
  get open(): Readonly<Record<string, boolean>> { void uiVersion.value; return open },
  isOpen(key: string, def: boolean = false): boolean { void uiVersion.value; return open[key] ?? def },
  setOpen(key: string, v: boolean): void { open[key] = v; Ui.touch() },

  /** Scrollpositie van het hoofdscherm (de UI vult dit in, bijv. het scrollende element). */
  scroll: null as HTMLElement | null,
  /** Zichtbaar deel van het hoofdscherm (schermcoördinaten), voor automatisch scrollen bij slepen. De UI vult dit in. */
  viewport: null as DOMRect | null,
  /** Neerzetplek (index) van de sleep die nu bezig is. Voor de tests. */
  dragTarget: null as number | null,

  /** Welke veegkaart open staat (met de knop "Verwijderen"). */
  get openSwipe(): string | null { return s.openSwipe.value },
  set openSwipe(v: string | null) { s.openSwipe.value = v },
  /** Vaste balk onderaan het scherm. */
  get bottomBar(): Render | null { return s.bottomBar.value },
  set bottomBar(v: Render | null) { s.bottomBar.value = v },
  /** Schermvullende laag boven alles (de Spotlight-zoeker). */
  get overlay(): Render | null { return s.overlay.value },
  set overlay(v: Render | null) { s.overlay.value = v },
  /** Briefing 7: naar een plek in Instellingen springen (testid van de kaart), bijv. "categorieen". */
  get goto(): string | null { return s.goto.value },
  set goto(v: string | null) { s.goto.value = v },
  /** Gekozen dag in Dag; null = vandaag (schuift na middernacht vanzelf mee). */
  get day(): string | null { return s.day.value },
  set day(v: string | null) { s.day.value = v },
  selDate(): string { void s.clock.value; return s.day.value ?? today() },
  /** Kies een dag; vandaag = null. */
  selectDay(key: string): void { s.day.value = key === today() ? null : key },
  /** Tikt elk heel uur, om middernacht en bij terugkeren in de app: schermen die de tijd gebruiken, tekenen opnieuw. */
  get clock(): number { return s.clock.value },
  set clock(v: number) { s.clock.value = v },
  /** Welke taak open staat om te bewerken ("new" = de invoerregel voor een nieuwe taak). */
  get taskEdit(): string | null { return s.taskEdit.value },
  set taskEdit(v: string | null) { s.taskEdit.value = v },
  /** Bewaar en teken bij. */
  commit(): void { AppStore.commit() },
}

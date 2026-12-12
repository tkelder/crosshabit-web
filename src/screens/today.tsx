/*
 * Tabblad Dag (ScreenToday.kt): afvinklijst met drie blokken in de volgorde van settings.blocks: Gepland (habits met tijd, één kader,
 * op tijd), Ongepland (habits zonder tijd, los te verslepen binnen hun blok) en Taken (alleen vandaag). Bovenaan filter, voortgangsbalk
 * (3 s ingedrukt houden = regenboog) en de voortgang in cijfers. [onAllDone]: alles van vandaag gedaan (de app toont confetti).
 * Slepen: lang indrukken; het item volgt de vinger, een lijntje in de accentkleur toont de neerzetplek; bij de rand scrolt de pagina mee.
 */
import type { JSX, VNode } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import { ALL, TodayParts, doneKeyHabit } from '../core/model'
import type { Slot, Task } from '../core/model'
import { tr, trn } from '../core/i18n'
import { today, Days } from '../core/dates'
import { Planner } from '../core/planner'
import {
  Body, CLOCK_PLUS, TheaterIcon, DayTokens, Feedback, FilterButton, FilterChip, FoldHeader, Gesture, LONG_PRESS_MS, MenuPopup, MenuRow, Muted, SLOP, SvgPaths,
  pastel, pickTime, swallowNextClick, usePal, viewportRect,
} from '../ui'
import type { DragHandle } from '../ui'
import { installTouchGuard } from '../ui/dom'
import { reducedMotion } from '../ui/theme'
import { CheckCard, useTodayCss } from './today-card'
import { TasksSection, reopenTaskNow } from './tasks'

export function TodayScreen({ onAllDone }: { onAllDone: () => void }) {
  useTodayCss()
  const db = AppStore.db; const rt = AppStore.rt; const now = today(); const date = Ui.selDate(); const filter = Ui.filter('today')
  void Ui.clock
  const past = date < now, future = date > now
  // taak intussen gearchiveerd of weg: bewerkveld dicht
  const te = Ui.taskEdit
  useEffect(() => { if (te != null && te !== 'new' && db.task(te)?.active !== true) Ui.taskEdit = null })

  // na "Over 1 uur" of een eigen tijd voor die dag staat de regel op zijn nieuwe tijd
  const raw = db.todayParts(date, filter)
  const key = (s: Slot) => Planner.shownTime(rt, s.dateOn(date), s.habit.id, s.time, db) ?? ''
  const parts = new TodayParts(raw.untimed, [...raw.timed].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)))
  const list = parts.all; const [done, total] = db.progress(date, filter)
  // 5.8 (19): afgevinkte habits staan in de groep Gedaan; even na het afvinken blijven ze nog op hun plek staan
  const isDone = (s: Slot) => DoneMove.inDone(date + '|' + s.id, db.isChecked(s.habit.id, s.dateOn(date), s.time))
  const open = new TodayParts(parts.untimed.filter(s => !isDone(s)), parts.timed.filter(s => !isDone(s)))
  // briefing 11: in Gedaan de laatst afgevinkte bovenaan (of de volgorde die je zelf sleepte); habits vóór to-do's
  const rankOf = (s: Slot) => db.doneRank(s.dateOn(date), doneKeyHabit(s.habit.id, s.time))
  // briefing 17: een regel die je in Gedaan terugvinkt, verdwijnt op zijn eigen plek (niet eerst onderaan Gedaan)
  const doneSlots = DoneMove.keepPlace('h|' + date, [...parts.timed, ...parts.untimed].filter(isDone).map((s, i) => ({ s, i, r: rankOf(s) }))
    .sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.s), s => date + '|' + s.id)
  const isDoneTask = (t: Task) => DoneMove.inDone(date + '|task:' + t.id, t.completions.includes(date))
  const dayTasks = db.tasksOn(date)
  const doneTasks = DoneMove.keepPlace('t|' + date, [...new Map([...dayTasks, ...db.completedOn(date)].map(t => [t.id, t])).values()].filter(isDoneTask)
    .map((t, i) => ({ t, i, r: db.doneRank(date, 't:' + t.id) })).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.t), t => date + '|task:' + t.id)
  const openTasks = dayTasks.filter(t => !isDoneTask(t))

  const toggled = (sl: Slot, nowDone: boolean) => {
    if (nowDone && date === now && trying == null) Planner.dismiss(rt, sl.habit.id, sl.time)
    DoneMove.moved(date + '|' + sl.id, nowDone)
    const [d, t] = AppStore.dbRaw.progress(date, ALL); const allDone = d === t && t > 0
    Ui.commit()
    if (nowDone && allDone && date === now) onAllDone()
  }
  const countLabel = date === now ? tr('0_of_1_done_today', done, total) : tr('0_of_1_done', done, total)
  const pausedInfo = db.pausedToday(date)
  // D (11 dec): probeer-modus van vandaag (alleen op de echte vandaag)
  const trying = date === now ? db.overridePerson(now) : null
  return (
    <div>
      {/* D: vaste statusregel zolang je vandaag als iemand anders leeft; "Mijn schema" brengt je meteen terug */}
      <div role="status" aria-live="polite">
        {trying && (
          <div class="ov-bar ov-in" data-testid="leef-als-balk">
            <TheaterIcon size={20} />
            <span class="ov-bar-text">{tr('ov_on_0', trying.name(db.lang))}</span>
            <button type="button" class="ov-bar-btn" data-testid="mijn-schema" onClick={() => {
              AppStore.dbRaw.endOverride(); Ui.commit(); void Ui.toast(tr('ov_toast_off'))
            }}>{tr('ov_my_schedule') + ' ↩'}</button>
          </div>
        )}
      </div>
      {/* briefing 7: regel boven de voortgangsbalk als er vandaag habits van een gepauzeerde categorie verborgen zijn */}
      {pausedInfo && (
        <button type="button" class="paused-line" data-testid="pauze-regel" onClick={() => { Ui.goto = 'categorieen' }}>
          {trn('category_paused_banner', pausedInfo.hidden, pausedInfo.names.join(', '))}
        </button>
      )}
      {/* één regel: filtertrechter (met chip zolang er een filter actief is), de voortgangsbalk, rechts de voortgang in cijfers */}
      <div class="row" style={{ paddingBottom: past || future ? 6 : 8 }}>
        <FilterButton tabKey="today" />
        {/* U6 (11 dec): chip op dezelfde hoogte als de trechter en de voortgangsbalk */}
        <FilterChip tabKey="today" style={{ marginBottom: 0 }} />
        <div class="grow" style={{ padding: '0 6px' }}><ProgressBar done={done} total={total} /></div>
        {db.settings.paused && <Muted text={tr('paused_no_reminders')} size={12} style={{ paddingRight: 8 }} />}
        {total > 0 && (
          <span style={{ paddingRight: 2, color: done === total ? 'var(--chip-text)' : 'var(--muted)', fontSize: 13, fontWeight: 600, flex: '0 0 auto' }}>
            <span aria-hidden="true">{`${done}/${total}`}</span><span class="sr">{countLabel}</span>
          </span>
        )}
      </div>
      {/* andere dag: korte uitleg; in de toekomst kijk je alleen vooruit */}
      {(past || future) && (
        <div aria-live="polite" style={{ marginBottom: 10, borderRadius: 10, background: 'var(--chip-bg)', padding: '6px 10px' }}>
          <Body text={past ? tr('you_are_editing_0', Days.long(date, now, db.lang)) : tr('you_are_looking_ahead_to_0', Days.long(date, now, db.lang))} size={13} />
        </div>
      )}
      {list.length === 0 && (
        <Muted text={!db.habits.some(h => h.active) ? tr('no_habits_planned_yet_pick_habits') : date === now ? tr('no_habits_planned_for_today') : tr('no_habits_planned_for_this_day')}
          size={15} style={{ padding: '12px 4px' }} />
      )}
      <div key={trying ? 'p:' + trying.id : 'eigen'} class={OvSwitch.seen(trying?.id ?? null) ? undefined : 'ov-in'}>
      <TodayList parts={open} full={parts} done={doneSlots} doneTasks={doneTasks} openTasks={openTasks} allTasks={dayTasks} date={date} canCheck={!future}
        toggled={toggled} taskToggled={(t, d) => { DoneMove.moved(date + '|task:' + t.id, d); Ui.commit() }} showTasks={date >= now} readOnly={trying != null} />
      </div>
      {/* 5.5: de uitleg staat er alleen tijdens de eerste 5 keer dat de app wordt geopend */}
      {AppStore.introThisOpening && <Muted text={tr('tap_a_header_to_fold_or')} size={11} style={{ paddingTop: 6 }} />}
    </div>
  )
}

/** D: zachte overgang alleen als de weergave echt wisselt (niet bij het openen van het scherm). */
const OvSwitch = {
  last: undefined as string | null | undefined,
  seen(id: string | null): boolean { const first = OvSwitch.last === undefined; const same = OvSwitch.last === id; OvSwitch.last = id; return first || same },
}

/* ---------------- voortgangsbalk ---------------- */

const RAINBOW = ['#E85D75', '#F29E4C', '#F1D45B', '#6CC48A', '#4FA3E0', '#8A7BD8', '#C77DD1']

/**
 * Voortgangsbalk. Verstopt extraatje: 3 seconden ingedrukt houden zet de regenboogmodus aan (blijft na loslaten);
 * nog eens 3 seconden zet hem weer uit. Een korte tik of scrollen doet niets. De stand wordt bewaard.
 */
function ProgressBar({ done, total }: { done: number; total: number }) {
  const rainbow = AppStore.db.settings.rainbow
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const stop = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null } }
  useEffect(() => stop, [])
  const frac = total > 0 ? Math.min(1, done / total) : 0
  return (
    <div class="pbar" role="progressbar" aria-label={tr('progress')} aria-valuemin={0} aria-valuemax={Math.max(total, 0)} aria-valuenow={done} aria-valuetext={`${done}/${total}`}
      data-testid="voortgang" onContextMenu={e => e.preventDefault()}
      onPointerDown={e => {
        if (e.button > 0) return
        stop()
        timer.current = setTimeout(() => {                         // 3 seconden vastgehouden
          timer.current = null
          const db = AppStore.dbRaw; db.settings.rainbow = !db.settings.rainbow; Ui.commit(); Feedback.haptic()
          Ui.say(db.settings.rainbow ? tr('rainbow_mode_on') : tr('rainbow_mode_off'), 2000)       // 5.6: 2 seconden
        }, 3000)
      }}
      onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop}>
      <div class="pbar-track">
        {total > 0 && frac > 0 && (
          <div class="pbar-fill" style={rainbow
            ? { width: `${frac * 100}%`, background: `linear-gradient(to right, ${RAINBOW.join(', ')})`, backgroundSize: `${100 / frac}% 100%` }
            : { width: `${frac * 100}%`, background: 'var(--acc)' }} />
        )}
      </div>
    </div>
  )
}

/* ---------------- slepen ---------------- */

/** Neerzetplek: index tussen de andere items en de hoogte van het lijntje (schermcoördinaten). */
type Drop = [number, number]
interface Spec { rect: () => DOMRect | null; inner: () => HTMLElement | null; calc: () => Drop | null; drop: (i: number) => void }

/**
 * Snelheid van meescrollen tijdens slepen (px per seconde; min = omhoog). Nul zolang de vinger niet bij de rand is;
 * binnen 80 van de boven- of onderrand van het zichtbare deel loopt hij zacht op tot maximaal 900 per seconde.
 */
function edgeScrollSpeed(fingerY: number): number {
  const v = Ui.viewport ?? viewportRect(); const zone = 80, max = 900
  let depth = fingerY < v.top + zone ? -(v.top + zone - fingerY) / zone : fingerY > v.bottom - zone ? (fingerY - (v.bottom - zone)) / zone : 0
  depth = Math.max(-1, Math.min(1, depth))
  return depth * Math.abs(depth) * max
}

/**
 * Lang indrukken en slepen (liftDrag uit ScreenToday.kt). Na het lang indrukken neemt de sleep alle aanrakingen over (ook het loslaten),
 * zodat lang indrukken + loslaten nooit ook nog een tik wordt. Werkt met de plek van de vinger op het scherm, zodat het ook klopt
 * als de pagina intussen meescrolt.
 */
function useLift(box: { current: HTMLDivElement | null }, line: { current: HTMLDivElement | null }) {
  const [dragId, setDragId] = useState<string | null>(null)
  const specs = useRef(new Map<string, () => Spec>())
  const st = useRef({ id: null as string | null, fingerY: 0, startY: 0, grab: 0, pointer: -1, raf: 0, last: 0, acc: 0, mouse: false })
  const spec = (): Spec | null => { const id = st.current.id; const f = id != null ? specs.current.get(id) : undefined; return f ? f() : null }

  const paint = () => {
    const s = st.current; const sp = spec(); if (!sp) return
    const r = sp.rect(); const inn = sp.inner()
    if (r && inn) inn.style.transform = `translateY(${s.fingerY - s.grab - r.top}px)`      // 5.0: geen schaduw of vergroting
    const t = sp.calc(); Ui.dragTarget = t ? t[0] : null
    const ln = line.current, b = box.current
    if (ln && b) { if (t) { ln.style.display = 'block'; ln.style.top = `${t[1] - b.getBoundingClientRect().top - 1.5}px` } else ln.style.display = 'none' }
  }
  // meescrollen (pas als de vinger echt bewogen heeft: alleen lang indrukken vlak bij de rand scrolt nog niet)
  const frame = (ts: number) => {
    const s = st.current; if (s.id == null) return
    const v = Math.abs(s.fingerY - s.startY) < 12 ? 0 : edgeScrollSpeed(s.fingerY)
    const dt = s.last ? Math.min(0.05, (ts - s.last) / 1000) : 0; s.last = ts
    if (v !== 0 && dt > 0) {
      s.acc += v * dt; const whole = Math.trunc(s.acc)
      if (whole !== 0) { const before = window.scrollY; window.scrollBy(0, whole); s.acc -= whole; if (window.scrollY !== before) paint(); else s.acc = 0 }
    } else s.acc = 0
    s.raf = requestAnimationFrame(frame)
  }
  const moveTo = (y: number) => { if (st.current.id == null) return; st.current.fingerY = y; paint() }
  const end = (cancel: boolean) => {
    const s = st.current; if (s.id == null) return
    const sp = spec()
    cancelAnimationFrame(s.raf)
    if (!cancel && sp) { const t = sp.calc(); if (t) sp.drop(t[0]) }
    s.id = null; s.pointer = -1; Gesture.dragging = false; Ui.dragTarget = null
    if (line.current) line.current.style.display = 'none'
    // de klik die de browser na loslaten nog stuurt (touch alleen zonder te bewegen; muis ook als hij nog boven dezelfde knop kan staan)
    // mag niets afvinken of openen; na een echte verplaatsing komt er geen klik, en dan mag de volgende tik niet verloren gaan
    if (Math.abs(s.fingerY - s.startY) < (s.mouse ? 48 : SLOP)) swallowNextClick()
    setDragId(null); detach()
  }
  const onMove = (e: PointerEvent) => { if (st.current.id != null && e.pointerId === st.current.pointer) { e.preventDefault(); moveTo(e.clientY) } }
  const onUp = (e: PointerEvent) => { if (e.pointerId === st.current.pointer) end(false) }
  // vinger: verder via touch-events; muis of pen (Firefox op de Mac na een native sleepbegin): neerzetten op de laatste plek
  const onCancel = (e: PointerEvent) => { if (e.pointerId !== st.current.pointer) return; if (e.pointerType === 'touch') st.current.pointer = -2; else end(false) }
  const noNative = (e: Event) => { if (st.current.id != null) e.preventDefault() }
  const onTouch = (e: TouchEvent) => { if (st.current.id != null && e.touches[0]) moveTo(e.touches[0].clientY) }
  const onTouchEnd = (e: TouchEvent) => { if (st.current.id != null && st.current.pointer === -2 && e.touches.length === 0) end(e.type === 'touchcancel') }
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') end(true) }
  const listeners: [string, EventListener, AddEventListenerOptions?][] = [
    ['pointermove', onMove as EventListener], ['pointerup', onUp as EventListener], ['pointercancel', onCancel as EventListener],
    ['touchmove', onTouch as EventListener, { passive: true }], ['touchend', onTouchEnd as EventListener], ['touchcancel', onTouchEnd as EventListener],
    ['keydown', onKey as EventListener], ['dragstart', noNative as EventListener],
  ]
  const attached = useRef<typeof listeners | null>(null)
  function attach() { attached.current = listeners; for (const [n, f, o] of listeners) window.addEventListener(n, f, o) }
  function detach() { const l = attached.current; attached.current = null; if (l) for (const [n, f] of l) window.removeEventListener(n, f) }
  useEffect(() => { installTouchGuard(); return () => { if (st.current.id != null) { cancelAnimationFrame(st.current.raf); Gesture.dragging = false; Ui.dragTarget = null; detach() } } }, [])

  /** Sleepgreep voor item [id]; [make] geeft de nieuwste meet- en neerzetfuncties. */
  const handle = (id: string, make: () => Spec): DragHandle => {
    specs.current.set(id, make)
    return {
      'data-drag': id,
      onContextMenu: (e: Event) => e.preventDefault(),
      onDragStart: (e: Event) => e.preventDefault(),
      onPointerDown: (e: PointerEvent) => {
        if (e.button > 0 || st.current.id != null) return
        if (e.pointerType === 'mouse' && !(e.target as Element).closest?.('input')) e.preventDefault()      // geen tekstselectie met de muis
        const sx = e.clientX, sy = e.clientY, pid = e.pointerId; let lastY = sy
        const cancel = () => { clearTimeout(t); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', cancel); window.removeEventListener('pointercancel', cancel) }
        // G (11 dec): met de muis start slepen meteen bij een verticale beweging; met een vinger na een korte druk
        const mv = (ev: PointerEvent) => {
          if (ev.pointerId !== pid) return; lastY = ev.clientY
          const dx = ev.clientX - sx, dy = ev.clientY - sy
          if (Math.hypot(dx, dy) <= SLOP || Gesture.swiping) { if (Gesture.swiping) cancel(); return }
          if (e.pointerType === 'mouse' && Math.abs(dy) > Math.abs(dx)) start(); else cancel()
        }
        const t = setTimeout(() => start(), LONG_PRESS_MS)
        const start = () => {
          cancel()
          const sp = specs.current.get(id)?.(); const r = sp?.rect(); if (!sp || !r) return
          const s = st.current
          s.id = id; s.pointer = pid; s.fingerY = lastY; s.startY = lastY; s.grab = lastY - r.top; s.last = 0; s.acc = 0; s.mouse = e.pointerType === 'mouse'
          Gesture.dragging = true; Ui.openSwipe = null; Feedback.haptic(); try { getSelection()?.removeAllRanges() } catch { /* geen selectie */ }
          setDragId(id); attach(); paint(); s.raf = requestAnimationFrame(frame)
        }
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', cancel); window.addEventListener('pointercancel', cancel)
      },
    }
  }
  return { dragId, handle, st }
}

/* ---------------- briefing 12: afvinkanimatie ---------------- */

/** Briefing 12: de tijdlijn (ms). De bandduur hangt af van het aantal rijen dat meebeweegt. Alles instelbaar. */
/** A1 (11 dec): geen stoot of pop meer: zacht naar achteren (0,97) met een cross dissolve, 260 ms ease-out; landen 260 ms ease-in. */
export const DM = { STOOT: 0, LEAVE: 260, LAND_DELAY: 0, LAND: 260, BAND_BASE: 400, BAND_STEP: 20, BAND_MAX: 600, BAND_FREE: 5, POP: 260, REDUCED: 200, BACK: 0.97 }

/** Duur D van de band: 400 ms bij 1 tot 5 rijen, daarna 20 ms per extra rij, hoogstens 600 ms (bij 15 rijen). */
export function bandDuration(rows: number): number {
  return rows <= DM.BAND_FREE ? DM.BAND_BASE : Math.min(DM.BAND_MAX, DM.BAND_BASE + (rows - DM.BAND_FREE) * DM.BAND_STEP)
}
/** Totale duur van afvinken tot stilstand: terugtrekken plus band. */
export function totalDuration(rows: number): number { return DM.LEAVE + bandDuration(rows) }

/**
 * Landing van de habit op zijn nieuwe plek, als keyframes over de bandduur [d] (start = begin van de band). Hij staat op 0,97 tot
 * [DM.POP] ms voor het einde en groeit dan met ease-in naar 1, zonder overschot (A1, 11 dec). [undo]: de 4 px gaan mee terug naar 0.
 */
export function landingFrames(d: number, undo: boolean): Keyframe[] {
  const y = undo ? 'translateY(4px) ' : ''
  const hold = Math.max(0, (d - DM.POP) / d)
  return [
    { offset: 0, transform: `${y}scale(${DM.BACK})` },
    { offset: hold, transform: `${y}scale(${DM.BACK})`, easing: 'ease-in' },
    { offset: 1, transform: 'none' },
  ]
}

/**
 * Briefing 17 (9): dezelfde verschijning als een habit die in Dag landt (fade en pop), ook voor andere lijsten (nieuwe persoon).
 * Minder beweging: alleen een korte fade.
 */
export function playArrive(el: HTMLElement): void {
  if (typeof el.animate !== 'function') return
  if (reducedMotion()) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DM.REDUCED, easing: 'ease-out' }); return }
  const d = bandDuration(1)
  el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DM.LAND, delay: Math.max(0, d - DM.LAND), easing: 'ease-in', fill: 'backwards' })
  el.animate(landingFrames(d, false), { duration: d, fill: 'backwards' })
}

/**
 * Overgang naar en uit Gedaan (briefing 12, A1 van 11 dec). Afvinken: in 260 ms gaat de rij zacht naar achteren (0,97) en vervaagt
 * (ease-out; CSS-klasse row-leave). Dan schuift de band (alle rijen die van plek veranderen, groepskoppen inbegrepen) als één blok
 * met duur D en ease-in-out (FLIP), en landt de habit in de laatste 260 ms van de band: fade in en 0,97 → 1 (ease-in), geen pop. Ongedaan maken spiegelt dit (row-leave-undo, zonder stoot). De invoer blijft vrij: animaties lopen naast elkaar, een
 * nieuwe meting gaat uit van wat er op dat moment te zien is. Minder beweging: alleen een fade van 200 ms.
 */
const DoneMove = {
  open: true,
  /** Regels die nog op hun oude plek terugtrekken: sleutel -> soort en timer. */
  pending: new Map<string, { undo: boolean; timer: number }>(),
  /** Regels die net op hun nieuwe plek staan en nog moeten landen. */
  arrived: new Map<string, boolean>(),
  started: new WeakSet<Element>(),
  running: new Set<Animation>(),
  /** Posities (t.o.v. de lijst) vlak vóór de verplaatsing. */
  before: null as Map<string, number> | null,
  box: null as HTMLElement | null,
  /** Laatst getoonde volgorde van Gedaan (sleutels), per lijst. */
  shown: new Map<string, string[]>(),
  /**
   * Briefing 17: regels die uit Gedaan vertrekken (terugvinken, nog aan het terugtrekken) houden hun getoonde plek; de rest staat
   * in de gewone volgorde. Zonder dit sprong de vertrekkende regel naar de onderkant van Gedaan (de "spookbalk").
   */
  keepPlace<T>(list: string, items: T[], keyOf: (x: T) => string): T[] {
    const prev = this.shown.get(list) ?? []
    const leaving = items.filter(x => { const p = this.pending.get(keyOf(x)); return p != null && p.undo && prev.includes(keyOf(x)) })
    const out = items.filter(x => !leaving.includes(x))
    for (const x of leaving.sort((a, b) => prev.indexOf(keyOf(a)) - prev.indexOf(keyOf(b)))) out.splice(Math.min(prev.indexOf(keyOf(x)), out.length), 0, x)
    this.shown.set(list, out.map(keyOf))
    return out
  },
  /** Staat de regel (nu) in Gedaan? Tijdens het terugtrekken nog in de oude groep. */
  inDone(key: string, checked: boolean): boolean { return this.pending.has(key) ? !checked : checked },
  moved(key: string, nowDone: boolean) {
    const was = this.pending.get(key)
    if (was) { clearTimeout(was.timer); this.pending.delete(key); AppStore.bump(); return }      // tweede tik tijdens het terugtrekken: blijft staan
    if (reducedMotion()) { this.arrived.set(key, !nowDone); AppStore.bump(); return }
    const timer = window.setTimeout(() => { if (this.pending.has(key)) this.move(key) }, DM.LEAVE)
    this.pending.set(key, { undo: !nowDone, timer }); AppStore.bump()
  },
  move(key: string) {
    this.before = this.measure()
    const p = this.pending.get(key); this.pending.delete(key); this.arrived.set(key, p?.undo ?? false)
    AppStore.bump()
  },
  measure(): Map<string, number> {
    const m = new Map<string, number>(); const box = this.box; if (!box) return m
    const top = box.getBoundingClientRect().top
    box.querySelectorAll<HTMLElement>('[data-flip]').forEach(el => m.set(el.dataset.flip!, el.getBoundingClientRect().top - top))
    return m
  },
  play(el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions): void {
    if (typeof (el as HTMLElement).animate !== 'function') return
    const a = (el as HTMLElement).animate(frames, opts); this.running.add(a)
    a.onfinish = a.oncancel = () => { this.running.delete(a) }
  },
  /** Na het tekenen: de band schuift als één blok vanaf zijn oude plek; de nieuwe regel landt. Regels buiten de band staan stil. */
  flip() {
    const box = this.box; if (!box) return
    const arrivals = [...box.querySelectorAll<HTMLElement>('.row-arrive')].filter(el => !this.started.has(el))
    if (reducedMotion()) {
      for (const el of arrivals) { this.started.add(el); this.play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: DM.REDUCED, easing: 'ease-out' }) }
      if (arrivals.length > 0) this.settle(DM.REDUCED)
      this.before = null; return
    }
    const old = this.before; this.before = null
    if (!old) return
    // lopende bandbewegingen stoppen en vanaf de huidige (zichtbare) plek verder: geen sprongen bij snel achter elkaar tikken
    for (const a of [...this.running]) if ((a as Animation & { dmBand?: boolean }).dmBand) a.cancel()
    const now = this.measure()
    const moves: [HTMLElement, number][] = []
    box.querySelectorAll<HTMLElement>('[data-flip]').forEach(el => {
      const k = el.dataset.flip!; const was = old.get(k), is = now.get(k)
      if (was == null || is == null || Math.abs(was - is) < 1) return
      // binnen een blok dat zelf meeschuift, alleen het verschil met dat blok
      const parent = el.parentElement?.closest<HTMLElement>('[data-flip]')
      const pk = parent?.dataset.flip; const pd = pk != null && old.get(pk) != null && now.get(pk) != null ? old.get(pk)! - now.get(pk)! : 0
      moves.push([el, was - is - pd])
    })
    const d = bandDuration(moves.length)
    for (const [el, delta] of moves) {
      if (Math.abs(delta) < 1) continue
      if (typeof el.animate !== 'function') continue
      const a = el.animate([{ transform: `translateY(${delta.toFixed(1)}px)` }, { transform: 'none' }], { duration: d, easing: 'ease-in-out' }) as Animation & { dmBand?: boolean }
      a.dmBand = true; this.running.add(a); a.onfinish = a.oncancel = () => { this.running.delete(a) }
    }
    for (const el of arrivals) {
      this.started.add(el)
      const undo = el.classList.contains('row-arrive-undo')
      this.play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: DM.LAND, delay: Math.max(0, d - DM.LAND), easing: 'ease-in', fill: 'backwards' })
      this.play(el, landingFrames(d, undo), { duration: d, fill: 'backwards' })
    }
    this.settle(d)
  },
  /** Na de landing: de regels zijn gewoon weer regels. */
  settle(ms: number) {
    const keys = [...this.arrived.keys()]
    window.setTimeout(() => { keys.forEach(k => this.arrived.delete(k)) }, ms + 50)
  },
  cls(date: string, sl: Slot): string | undefined { return this.clsKey(date + '|' + sl.id) },
  taskCls(date: string, id: string): string | undefined { return this.clsKey(date + '|task:' + id) },
  clsKey(k: string): string | undefined {
    const p = this.pending.get(k)
    return p ? (p.undo ? 'row-leave-undo' : 'row-leave') : this.arrived.has(k) ? (this.arrived.get(k) ? 'row-arrive row-arrive-undo' : 'row-arrive') : undefined
  },
}

/* ---------------- de drie blokken ---------------- */

/**
 * Drie blokken in de volgorde van settings.blocks. Een heel blok verplaats je door het kader met tijden of de kop lang in te drukken;
 * habits zonder tijd en taken versleep je los binnen hun blok. Een lijntje in de accentkleur toont de neerzetplek.
 */
function TodayList({ parts, full, done, doneTasks, openTasks, allTasks, date, canCheck, toggled, taskToggled, showTasks, readOnly = false }: {
  parts: TodayParts; full: TodayParts; done: Slot[]; doneTasks: Task[]; openTasks: Task[]; allTasks: Task[]; date: string; canCheck: boolean
  toggled: (sl: Slot, nowDone: boolean) => void; taskToggled: (t: Task, nowDone: boolean) => void; showTasks: boolean
  /** D: habits van een persoon in de probeer-modus: alleen afvinken (niet slepen, geen tijd wijzigen). */
  readOnly?: boolean }) {
  const db = AppStore.db; const p = usePal()
  const box = useRef<HTMLDivElement>(null); const line = useRef<HTMLDivElement>(null)
  // vaste buitenkant (gemeten) en de meeschuivende binnenlaag van regels ("task:id" of slot-id) en blokken
  const rows = useRef(new Map<string, HTMLElement>()); const rowIn = useRef(new Map<string, HTMLElement>())
  const blocks = useRef(new Map<string, HTMLElement>()); const blockIn = useRef(new Map<string, HTMLElement>())
  const { dragId, handle, st } = useLift(box, line)
  const reg = (m: { current: Map<string, HTMLElement> }, k: string) => (el: HTMLElement | null) => { if (el) m.current.set(k, el); else m.current.delete(k) }
  // na het neerzetten (de nieuwe volgorde staat er): de verschuivingen weg
  useLayoutEffect(() => { DoneMove.box = box.current; if (dragId == null) DoneMove.flip() })
  useLayoutEffect(() => { if (dragId == null) { rowIn.current.forEach(el => { el.style.transform = '' }); blockIn.current.forEach(el => { el.style.transform = '' }) } })

  const tasks = openTasks                  // 5.8: de open to-do's van de gekozen dag (met tijd eerst); afgeronde staan in Gedaan
  // briefing 11: Gedaan staat er altijd, ook leeg
  const visible = db.settings.blocks.filter(b => b === 'timed' ? parts.timed.length > 0 : b === 'untimed' ? parts.untimed.length > 0 : b === 'done' ? true : showTasks)
  const rect = (m: Map<string, HTMLElement>, k: string) => m.get(k)?.getBoundingClientRect() ?? null
  const half = 6, rowGap = 3

  /** Meetpunt van een gesleept blok: omhoog de bovenrand, omlaag de onderrand. */
  const probe = (r: DOMRect) => { const top = st.current.fingerY - st.current.grab; return top < r.top ? top : top > r.top ? top + r.height : r.top + r.height / 2 }
  /** Neerzetplek binnen een lijst regels: het lijntje volgt de vinger zelf (staat altijd vlak bij de vinger). */
  const dropIn = (ids: string[], id: string): Drop | null => {
    const r = rect(rows.current, id); if (!r) return null; const cy = st.current.fingerY
    const others = ids.filter(k => k !== id && rows.current.has(k)).map(k => rect(rows.current, k)!)
    const idx = others.filter(o => o.top + o.height / 2 < cy).length
    const y = others.length === 0 ? r.top : idx > 0 ? others[idx - 1].bottom - rowGap : others[0].top - rowGap
    return [idx, y]
  }
  const dropBlock = (b: string): Drop | null => {
    const r = rect(blocks.current, b); if (!r) return null; const cy = probe(r)
    const others = visible.filter(k => k !== b && blocks.current.has(k)).map(k => rect(blocks.current, k)!)
    const idx = others.filter(o => o.top + o.height / 2 < cy).length
    const y = others.length === 0 ? r.top : idx > 0 ? others[idx - 1].bottom + half : others[0].top - half
    return [idx, y]
  }
  const placeBlock = (b: string, idx: number) => {
    const others = visible.filter(k => k !== b); others.splice(Math.max(0, Math.min(idx, others.length)), 0, b)
    AppStore.dbRaw.moveBlocks(others); AppStore.introAct(); Ui.commit(); Feedback.haptic()
  }
  const blockDrag = (b: string) => handle('block:' + b, () => ({
    rect: () => rect(blocks.current, b), inner: () => blockIn.current.get(b) ?? null, calc: () => dropBlock(b),
    drop: i => { if (i !== visible.indexOf(b)) placeBlock(b, i) },
  }))
  /** Toegankelijk alternatief voor blokslepen: blok omhoog of omlaag (verborgen knoppen voor de schermlezer). */
  const blockActions = (b: string, name: string) => {
    const i = visible.indexOf(b)
    return (
      <>
        {i > 0 && <button type="button" class="sr" onClick={() => placeBlock(b, i - 1)}>{tr('move_block_0_up', name)}</button>}
        {i >= 0 && i < visible.length - 1 && <button type="button" class="sr" onClick={() => placeBlock(b, i + 1)}>{tr('move_block_0_down', name)}</button>}
      </>
    )
  }
  const header = (title: string, slots: Slot[], open: boolean, h: DragHandle | undefined, onToggle: () => void) => {
    const n = slots.filter(s => db.isChecked(s.habit.id, s.dateOn(date), s.time)).length
    return <FoldHeader title={title} badge={`${n}/${slots.length}`} badgeDesc={tr('0_of_1_done', n, slots.length)} open={open} handle={h} onToggle={onToggle} />
  }

  const untimedIds = parts.untimed.map(s => s.id)
  const untimedSlot = parts.untimed.some(s => !!s.habit.icon)
  const Untimed = (sl: Slot, i: number) => {
    const k = sl.id
    const place = (to: number) => {
      const others = parts.untimed.filter(s => s.id !== k)
      AppStore.dbRaw.placeToday(sl.habit.id, others[to]?.habit.id ?? null, others[to - 1]?.habit.id ?? null); AppStore.introAct(); Ui.commit(); Feedback.haptic()
    }
    const h = handle(k, () => ({ rect: () => rect(rows.current, k), inner: () => rowIn.current.get(k) ?? null, calc: () => dropIn(untimedIds, k), drop: to => { if (to !== i) place(to) } }))
    return (
      <div key={k} ref={reg(rows, k)} data-flip={k} {...(readOnly ? {} : h as JSX.HTMLAttributes<HTMLDivElement>)} style={{ position: 'relative', zIndex: dragId === k ? 1 : undefined }}>
        <div ref={reg(rowIn, k)} class={DoneMove.cls(date, sl)} style={{ paddingBottom: 6 }}>
          <TodayCard slot={sl} screenDate={date} canCheck={canCheck} framed iconSlot={untimedSlot} onToggled={d => toggled(sl, d)} readOnly={readOnly} />
        </div>
        {!readOnly && i > 0 && <button type="button" class="sr" onClick={() => place(i - 1)}>{tr('move_up') + ': ' + sl.habit.name(db.lang)}</button>}
        {!readOnly && i < parts.untimed.length - 1 && <button type="button" class="sr" onClick={() => place(i + 1)}>{tr('move_down') + ': ' + sl.habit.name(db.lang)}</button>}
      </div>
    )
  }
  // 5.8: to-do's met een tijd staan op tijd en zijn niet te verslepen; alleen die zonder tijd hebben een eigen volgorde
  const loose = tasks.filter(t => t.dueTime == null)
  const taskIds = loose.map(t => 'task:' + t.id)
  const taskRow = (task: Task, _i: number, child: VNode) => {
    const k = 'task:' + task.id
    if (task.dueTime != null) return <div key={k} data-flip={k}><div class={DoneMove.taskCls(date, task.id)}>{child}</div></div>
    const i = loose.indexOf(task)
    const h = handle(k, () => ({ rect: () => rect(rows.current, k), inner: () => rowIn.current.get(k) ?? null, calc: () => dropIn(taskIds, k),
      drop: to => { if (to !== i) { AppStore.dbRaw.moveTask(task.id, to); Ui.commit(); Feedback.haptic() } } }))
    return (
      <div key={k} ref={reg(rows, k)} data-flip={k} {...(h as JSX.HTMLAttributes<HTMLDivElement>)} style={{ position: 'relative', zIndex: dragId === k ? 1 : undefined }}>
        <div ref={reg(rowIn, k)} class={DoneMove.taskCls(date, task.id)}>{child}</div>
      </div>
    )
  }

  /**
   * Briefing 11: één regel in Gedaan. Slepen kan alleen binnen dezelfde soort (habits of to-do's) en binnen Gedaan; buiten de groep
   * loslaten zet hem terug. Er verandert nooit een status. Voor de schermlezer: omhoog en omlaag.
   */
  const DoneItem = (kind: 'h' | 't', k: string, i: number, count: number, name: string, child: VNode, cls: string | undefined) => {
    const ids = kind === 'h' ? done.map(s => 'done:' + s.id) : doneTasks.map(t => 'done:task:' + t.id)
    const place = (to: number) => { placeDone(kind, i, to); Feedback.haptic() }
    const fixed = readOnly && kind === 'h'         // D: persoon-habits in Gedaan staan vast
    const h = handle(k, () => ({ rect: () => rect(rows.current, k), inner: () => rowIn.current.get(k) ?? null, calc: () => dropIn(ids, k), drop: to => { if (to !== i) place(to) } }))
    return (
      <div key={k} ref={reg(rows, k)} data-flip={k} {...(fixed ? {} : h as JSX.HTMLAttributes<HTMLDivElement>)} style={{ position: 'relative', zIndex: dragId === k ? 1 : undefined }}>
        <div ref={reg(rowIn, k)} class={cls} style={{ paddingBottom: 6 }}>{child}</div>
        {!fixed && i > 0 && <button type="button" class="sr" onClick={() => place(i - 1)}>{tr('move_up') + ': ' + name}</button>}
        {!fixed && i < count - 1 && <button type="button" class="sr" onClick={() => place(i + 1)}>{tr('move_down') + ': ' + name}</button>}
      </div>
    )
  }
  const placeDone = (kind: 'h' | 't', from: number, to: number) => {
    const d = AppStore.dbRaw
    if (kind === 't') {
      const keys = doneTasks.map(t => 't:' + t.id); const [x] = keys.splice(from, 1); keys.splice(to, 0, x)
      d.setDoneOrder(date, keys)
    } else {
      const list = [...done]; const [x] = list.splice(from, 1); list.splice(to, 0, x)
      // per afvinkdatum (een regel van na middernacht hoort bij de dag ervoor)
      for (const day of new Set(list.map(s => s.dateOn(date)))) d.setDoneOrder(day, list.filter(s => s.dateOn(date) === day).map(s => doneKeyHabit(s.habit.id, s.time)))
    }
    Ui.commit()
  }

  return (
    <div ref={box} class="today-list">
      {visible.map((b, bi) => {
        // het blok met de gesleepte regel ligt bovenop de andere blokken
        const front = dragId === 'block:' + b || (b === 'tasks' && !!dragId?.startsWith('task:')) || (b === 'untimed' && parts.untimed.some(s => s.id === dragId))
          || (b === 'done' && !!dragId?.startsWith('done:'))
        const outer = { ref: reg(blocks, b), style: { position: 'relative', zIndex: front ? 2 : undefined } as JSX.CSSProperties }
        let content: VNode
        if (b === 'timed') {
          const open = db.settings.timedOpen
          const timedSlot = parts.timed.some(s => !!s.habit.icon)          // 5.6.2: één besluit voor de hele groep
          // het hele blok (kop en kader) is de sleepgreep
          content = (
            <div {...outer} {...(blockDrag(b) as JSX.HTMLAttributes<HTMLDivElement>)} style={outer.style}>
              <div ref={reg(blockIn, b)}>
                {header(tr('scheduled'), full.timed, open, undefined, () => { db.settings.timedOpen = !open; Ui.commit() })}
                {blockActions(b, tr('with_time'))}
                {open && (
                  <div role="group" aria-label={tr('habits_with_a_time')} style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', background: 'var(--surface)' }}>
                    {parts.timed.map((sl, i) => (
                      <div key={sl.id} data-flip={sl.id}>
                        {i > 0 && <div style={{ margin: '0 12px', height: 0.5, background: 'var(--line)' }} />}
                        <div class={DoneMove.cls(date, sl)}>
                          <TodayCard slot={sl} screenDate={date} canCheck={canCheck} framed={false} iconSlot={timedSlot} onToggled={d => toggled(sl, d)} readOnly={readOnly} />
                        </div>
                      </div>
                    ))}
                    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: 16, border: `1.5px solid ${alphaHex(p.acc, 0.4)}`, pointerEvents: 'none' }} />
                  </div>
                )}
              </div>
            </div>
          )
        } else if (b === 'untimed') {
          const open = db.settings.untimedOpen
          // hier alleen de kop als sleepgreep: de regels zelf versleep je los binnen de groep
          content = (
            <div {...outer}>
              <div ref={reg(blockIn, b)}>
                {header(tr('unscheduled'), full.untimed, open, blockDrag(b), () => { db.settings.untimedOpen = !open; Ui.commit() })}
                {blockActions(b, tr('without_time'))}
                {open && parts.untimed.map((sl, i) => Untimed(sl, i))}
              </div>
            </div>
          )
        } else if (b === 'done') {
          const open = DoneMove.open
          const n = done.length + doneTasks.length
          const now = today()
          content = (
            <div {...outer}>
              <div ref={reg(blockIn, b)} data-testid="gedaan">
                {/* briefing 11/17: "Gedaan · N"; de kop is de sleepgreep van de hele groep (geen menu meer; schermlezer: omhoog en omlaag) */}
                <FoldHeader title={trn('day_done_header', n)} badge="" open={open} handle={blockDrag(b)}
                  onToggle={() => { DoneMove.open = !open; AppStore.bump() }} />
                {blockActions(b, tr('done_group'))}
                {open && n === 0 && <p class="done-empty" data-testid="gedaan-leeg">{tr(date === now ? 'day_done_empty' : 'day_done_empty_day')}</p>}
                {open && n > 0 && (
                  <div role="group" aria-label={tr('done_group')}>
                    {done.map((sl, i) => DoneItem('h', 'done:' + sl.id, i, done.length, sl.habit.name(db.lang), (
                      <TodayCard slot={sl} screenDate={date} canCheck={canCheck} framed iconSlot={done.some(s => !!s.habit.icon)} onToggled={d => toggled(sl, d)} readOnly={readOnly} />
                    ), DoneMove.cls(date, sl)))}
                    {doneTasks.map((t, i) => DoneItem('t', 'done:task:' + t.id, i, doneTasks.length, t.text, (
                      <DoneTaskCard t={t} date={date} now={now} onToggled={d => taskToggled(t, d)} />
                    ), DoneMove.taskCls(date, t.id)))}
                  </div>
                )}
              </div>
            </div>
          )
        } else {
          content = (
            <div {...outer}>
              <div ref={reg(blockIn, b)}>
                <TasksSection tasks={tasks} all={allTasks} date={date} headerHandle={blockDrag(b)} headerExtra={blockActions(b, tr('tasks_title'))} row={taskRow} onToggled={taskToggled} />
              </div>
            </div>
          )
        }
        return <div key={b} data-flip={'block:' + b}>{bi > 0 && <div style={{ height: 12 }} />}{content}</div>
      })}
      {/* neerzetplek: een lijntje in de accentkleur, nooit binnen het kader */}
      <div ref={line} class="drop-line" aria-hidden="true" />
    </div>
  )
}

/**
 * Briefing 17: een to-do in Gedaan. Tik op de naam: "Terug naar To-do's" (zelfde functie als Terugzetten in het archief): de afronding
 * van vandaag verdwijnt en de to-do staat weer open bij de to-do's van vandaag.
 */
function DoneTaskCard({ t, date, now, onToggled }: { t: Task; date: string; now: string; onToggled: (nowDone: boolean) => void }) {
  const [anchor, setAnchor] = useState<Element | null>(null)
  const today = date === now && t.completions.includes(now)
  return (
    <>
      <CheckCard name={t.text} done={t.completions.includes(date)} canCheck={date === now && t.active} style="task"
        onToggle={() => AppStore.dbRaw.toggleTask(t.id, now)} onToggled={onToggled}
        onNameClick={today ? (e => setAnchor((e?.currentTarget as Element | undefined) ?? null)) : undefined}
        nameLabel={today ? `${t.text}: ${tr('todo_undo_done')}` : undefined}
        middle={<span class="type-label" data-testid="todo-label">{tr('todo_type_label')}</span>} />
      {anchor && (
        <MenuPopup anchor={anchor} up={false} onDismiss={() => setAnchor(null)} testId="gedaan-todo-menu" style={{ minWidth: 200 }}>
          <MenuRow label={tr('todo_undo_done')} selected={false} onClick={() => {
            setAnchor(null); reopenTaskNow(t, now); DoneMove.moved(now + '|task:' + t.id, false); AppStore.bump()
          }} />
        </MenuPopup>
      )}
    </>
  )
}

function alphaHex(hex: string, a: number): string {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex); if (!m) return hex
  const n = parseInt(m[1], 16); return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

/* ---------------- één habitregel ---------------- */

function TodayCard({ slot, screenDate, canCheck, framed, iconSlot, onToggled, readOnly = false }: { slot: Slot; screenDate: string; canCheck: boolean; framed: boolean; iconSlot: boolean; onToggled: (nowDone: boolean) => void; readOnly?: boolean }) {
  const db = AppStore.db; const p = usePal()
  const date = slot.dateOn(screenDate)          // 5.6: een regel van gisteren na middernacht hoort bij gisteren
  const h = slot.habit; const time = slot.time
  const done = db.isChecked(h.id, date, time); const name = h.name(db.lang)
  const shownTime = Planner.shownTime(AppStore.rt, date, h.id, time, db); const moved = shownTime !== time
  // nu aan de beurt: tijd binnen het huidige uur, alleen vandaag en zolang hij niet gedaan is (elk uur bijgewerkt via Ui.clock)
  void Ui.clock
  const nowHour = new Date().getHours()
  const current = !done && shownTime != null && screenDate === today() && parseInt(shownTime.slice(0, 2), 10) === nowHour
  const d = DayTokens.of(db.settings.dayView)
  let middle: VNode
  if (time != null) {
    // tijdstip rechts; vandaag en later direct tikbaar: de tijdkiezer verandert alleen de tijd van deze dag (Habits blijft gelijk)
    const canEdit = screenDate >= today() && !readOnly
    const label = tr('change_time_0', shownTime) + (moved ? tr('usually_0', time) : '')
    const text = (
      <span style={{ color: moved ? 'var(--chip-text)' : current ? 'var(--ink)' : 'var(--muted)', fontSize: d.timeSp, fontWeight: current ? 700 : moved ? 600 : 400, lineHeight: `${d.timeSp * 1.4}px` }}>{shownTime}</span>
    )
    middle = canEdit
      ? <button type="button" class="dtime" aria-label={label} aria-description={tr('change')}
          onClick={() => pickTime(shownTime, tm => { AppStore.dbRaw.setDayTime(date, h.id, time, tm); Planner.clearSlot(AppStore.rt, h.id, time, date); Ui.commit() })}>{text}</button>
      : <span class="dtime" role={moved ? 'img' : undefined} aria-label={moved ? tr('time_0_usually_1', shownTime, time) : undefined}>{text}</span>
  } else if (readOnly) {
    middle = <span />                                  // D: persoon-habit zonder tijd: niets om te kiezen
  } else {
    // zonder tijdstip: klein klokje met plus op de plek van de tijd; een tik opent de tijdkiezer
    middle = (
      <button type="button" class="iconbtn" aria-label={tr('add_time')} onClick={() => pickTime(null, tm => { AppStore.dbRaw.addTime(h.id, tm); Ui.commit() })}>
        <SvgPaths paths={CLOCK_PLUS} size={20} color="var(--muted)" stroke={1.7} />
      </button>
    )
  }
  return (
    <CheckCard name={name} done={done} canCheck={canCheck} style={framed ? 'framed' : 'plain'} bold={current} tint={pastel(db.habitColor(h), p)} icon={h.icon} iconSlot={iconSlot}
      state={current ? tr('due_now') : null} onToggle={() => AppStore.dbRaw.toggleCheck(h.id, date, time)} onToggled={onToggled} middle={middle} />
  )
}

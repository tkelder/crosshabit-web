/*
 * Maand: één habit als uitklapbare balk met kalender (MonthCard uit ScreenMonth.kt), het tijdenmenu (MonthTimesMenu),
 * de knop "Alles in-/uitklappen" (FoldAllButton), de kop van het Archief en het naamveld na vegen naar rechts (MonthRename).
 */
import type { ComponentChildren, JSX } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { signal } from '@preact/signals'
import { AppStore, Ui } from '../state'
import type { MonthRow, Habit } from '../core/model'
import { tr, trn, I18n } from '../core/i18n'
import { keyOf, parseKey } from '../core/dates'
import {
  Body, Btn, IconSlot, MenuDivider, MenuPopup, MenuRow, MENU_ROW, Muted, TextField, Feedback, alpha, usePal, useBackHandler, reducedMotion,
} from '../ui'
import type { DragHandle } from '../ui'

/** 5.5: habits die in deze sessie vanuit Maand zijn af- of uitgevinkt: die blijven zichtbaar, ook zonder afvinking. */
export const MonthKeep = signal<string[]>([])
/** 5.6.1: habits die net definitief zijn verwijderd; de melding "Ongedaan maken" loopt nog (pas daarna is de geschiedenis echt weg). */
export const MonthPurging = signal<string[]>([])

function keep(id: string): void { if (!MonthKeep.peek().includes(id)) MonthKeep.value = [...MonthKeep.peek(), id] }

/* ---------------- datums ---------------- */

function partsOf(key: string, lang: string, opts: Intl.DateTimeFormatOptions): Record<string, string> {
  const [y, m, d] = parseKey(key); const out: Record<string, string> = {}
  for (const x of new Intl.DateTimeFormat(I18n.locale(lang), { ...opts, timeZone: 'UTC' }).formatToParts(new Date(Date.UTC(y, m - 1, d, 12)))) if (x.type !== 'literal') out[x.type] = x.value
  return out
}
/** "December 2026" (MMMM yyyy, eerste letter hoofdletter). */
export function monthTitle(first: string, lang: string): string {
  const p = partsOf(first, lang, { month: 'long', year: 'numeric' }); const s = `${p.month} ${p.year}`
  return s.charAt(0).toLocaleUpperCase(I18n.locale(lang)) + s.slice(1)
}
/** "dinsdag 8 december" (EEEE d MMMM). */
function longDay(key: string, lang: string): string {
  const p = partsOf(key, lang, { weekday: 'long', day: 'numeric', month: 'long' }); return `${p.weekday} ${p.day} ${p.month}`
}

/* ---------------- uitklappen ---------------- */

/** Het kleine pijltje ▴/▾ (14sp, gedempt), getekend zodat het in elk lettertype even klein is als op Android. */
function Arrow({ open, style }: { open: boolean; style?: JSX.CSSProperties }) {
  return (
    <span aria-hidden="true" style={{ display: 'flex', alignItems: 'center', flex: '0 0 auto', height: 20, ...style }}>
      <svg width={5} height={4} viewBox="0 0 5 4" style={{ display: 'block' }}>
        <path d={open ? 'M0 3.6L2.5 0.4L5 3.6Z' : 'M0 0.4L2.5 3.6L5 0.4Z'} fill="var(--muted)" />
      </svg>
    </span>
  )
}

/**
 * Rustig uitklappen zonder na te veren (expandVertically 220 ms + fadeIn); inklappen iets sneller. Dicht = niet in de DOM.
 * 5.9 (1.3): ook gebruikt door Personen en de mappen in Habits, zodat in- en uitklappen overal hetzelfde aanvoelt.
 */
export function Expand({ open, children }: { open: boolean; children?: ComponentChildren }) {
  const [mounted, setMounted] = useState(open); const [on, setOn] = useState(open)
  // na het uitklappen niets meer afknippen (slepen, vegen en schaduwen mogen buiten de rand)
  const [settled, setSettled] = useState(open)
  useEffect(() => {
    if (open) {
      setMounted(true)
      let r2 = 0; const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setOn(true)) })
      const t = setTimeout(() => setSettled(true), reducedMotion() ? 0 : 240)
      return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); clearTimeout(t) }
    }
    setSettled(false); setOn(false)
    const t = setTimeout(() => setMounted(false), reducedMotion() ? 0 : 260)
    return () => clearTimeout(t)
  }, [open])
  if (!mounted) return null
  return (
    <div style={{ display: 'grid', gridTemplateRows: on ? '1fr' : '0fr', opacity: on ? 1 : 0,
      transition: on ? 'grid-template-rows 220ms cubic-bezier(.4, 0, .2, 1), opacity 220ms' : 'grid-template-rows 200ms cubic-bezier(.2, 0, 0, 1), opacity 150ms' }}>
      <div style={{ overflow: on && settled ? 'visible' : 'hidden', minHeight: 0 }}>{children}</div>
    </div>
  )
}

/* ---------------- MonthCard ---------------- */

/**
 * 5.3: één habit in Maand: een uitklapbare balk in de kleur van de map (zonder mapkleur: rustig beige) met naam en telling.
 * In de kalender heeft alleen een afgevinkte dag de kleur van de map.
 */
export function MonthCard({ r, tint, icon, iconSlot, open, upto, n, lead, letters, today, first, handle, onToggle }: {
  r: MonthRow; tint: string | null; icon: string | null | undefined; iconSlot: boolean; open: boolean; upto: number; n: number; lead: number
  letters: string[]; today: number; first: string; handle?: DragHandle; onToggle: () => void }) {
  const p = usePal(); const db = AppStore.db
  const habit = db.habit(r.habitId)
  const [timesFor, setTimesFor] = useState<{ date: string; anchor: Element } | null>(null)
  const [y, m] = parseKey(first)
  /** 5.5: afvinken vanuit Maand werkt precies zoals in Dag: per dag, en bij meer tijden per tijdstip. Direct zichtbaar, geen klikanimatie. */
  const tap = (date: string, anchor: Element) => {
    const h = AppStore.dbRaw.habit(r.habitId); if (!h) return
    if (h.times.length > 1) { setTimesFor({ date, anchor }); return }
    keep(r.habitId)
    const nowDone = AppStore.dbRaw.toggleCheck(h.id, date, h.times[0] ?? null); Ui.commit()
    Feedback.haptic(); if (nowDone) Feedback.pencil()
  }
  const cells: number[] = [...Array<number>(lead).fill(0), ...Array.from({ length: n }, (_, i) => i + 1)]
  const weeks: number[][] = []; for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  const pct = Math.round(r.days.size * 100 / upto)
  const h = handle as unknown as JSX.HTMLAttributes<HTMLDivElement> | undefined
  return (
    <div {...h} style={{ ...(handle?.style as object), width: '100%', borderRadius: 12, overflow: 'hidden', background: 'var(--surface)', border: '1px solid var(--line)' }}>
      {/* 5.4: geen klikanimatie (geen rimpel) bij tikken op de balk */}
      <button type="button" aria-expanded={open} aria-label={tr('month_row_desc', r.name, r.days.size, trn('n_days', upto))} onClick={onToggle}
        style={{ width: '100%', minHeight: 42, display: 'flex', alignItems: 'center', background: tint ?? 'var(--date-bg)', padding: '10px 12px', textAlign: 'left' }}>
        {/* 5.6: het icoon naast de naam; 5.6.2: met een icoon in de lijst een vast icoonvak voor elke regel */}
        <IconSlot icon={icon} slot={iconSlot} sizeSp={15} emptyTag="maand-icoonvak" style={{ marginRight: 6, fontSize: 15, lineHeight: '20px' }} class="nosel">
          <span data-testid="maand-icoon" aria-hidden="true">{icon}</span>
        </IconSlot>
        <Body text={r.name} size={15} weight={600} class="grow" style={{ paddingRight: 12, overflowWrap: 'anywhere' }} />
        <Body text={`${r.days.size}×`} size={15} weight={700} style={{ flex: '0 0 auto' }} />
        <Muted text={`  ${pct}%`} size={12} style={{ whiteSpace: 'pre', flex: '0 0 auto' }} />
        <Arrow open={open} style={{ paddingLeft: 10 }} />
      </button>
      <Expand open={open}>
        <div role="group" aria-label={tr('calendar_0', r.name)} data-testid="maand-kalender" style={{ padding: '8px 12px 10px' }}>
          <div style={{ display: 'flex', gap: 3 }} aria-hidden="true">
            {letters.map((l, i) => <span key={i} style={{ flex: '1 1 0', minWidth: 0, textAlign: 'center', color: 'var(--muted)', fontSize: 10, lineHeight: '24px', fontWeight: 600 }}>{l}</span>)}
          </div>
          {weeks.map((week, wi) => (
            <div key={wi} style={{ display: 'flex', gap: 3, paddingTop: 3 }}>
              {Array.from({ length: 7 }, (_, i) => {
                const d = week[i] ?? 0
                if (d === 0) return <span key={i} style={{ flex: '1 1 0', height: 20 }} />
                const on = r.days.has(d); const part = r.partial.has(d)             // deels: niet alle tijdstippen afgevinkt
                const isToday = d === today && !on && !part                          // 5.4: vandaag zonder afvinking: iets donkerder beige
                const canTap = habit != null && d <= upto
                const bg = on ? (tint ?? p.acc) : part ? alpha(tint ?? p.acc, 0.4) : isToday ? 'var(--today-cell)' : 'var(--line)'
                const style: JSX.CSSProperties = {
                  flex: '1 1 0', minWidth: 0, height: 20, borderRadius: 4, background: bg, opacity: d > upto ? 0.35 : 1,
                  border: tint != null && (on || part) ? `1px solid ${alpha(p.ink, 0.28)}` : undefined,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0,
                  fontSize: 10, lineHeight: '10px', letterSpacing: 0, fontWeight: on && tint != null ? 700 : 400,
                  color: on ? (tint != null ? 'var(--ink)' : 'var(--on)') : part ? 'var(--ink)' : 'var(--muted)',
                }
                if (!canTap) return <span key={i} style={style}>{d}</span>
                const date = keyOf(y, m, d)
                return (
                  <button key={i} type="button" role="checkbox" aria-checked={on ? 'true' : part ? 'mixed' : 'false'}
                    aria-label={d === today && !on && !part ? `${d}, ${tr('today')}` : `${d}`} aria-description={tr('check_off')}
                    data-state={on ? tr('done_2') : part ? tr('partly_done') : d === today ? tr('today') : tr('not_done')}
                    data-testid={isToday ? 'maand-vandaag' : `maand-dag-${d}`} style={style}
                    onClick={e => tap(date, e.currentTarget as Element)}>{d}</button>
                )
              })}
            </div>
          ))}
        </div>
      </Expand>
      {timesFor && habit && <MonthTimesMenu h={habit} date={timesFor.date} anchor={timesFor.anchor} onKeep={() => keep(r.habitId)} onDismiss={() => setTimesFor(null)} />}
    </div>
  )
}

/** 5.5: bij een habit met meer tijden: een klein menu met de tijden van die dag; tik = af- of uitvinken (zoals de losse regels in Dag). */
function MonthTimesMenu({ h, date, anchor, onKeep, onDismiss }: { h: Habit; date: string; anchor: Element; onKeep: () => void; onDismiss: () => void }) {
  const db = AppStore.db
  return (
    <MenuPopup anchor={anchor} up={false} alignEnd={false} onDismiss={onDismiss} testId="maand-tijden" style={{ minWidth: 160, maxWidth: 240 }}>
      <div style={{ minHeight: MENU_ROW, padding: '0 14px', display: 'flex', alignItems: 'center', color: 'var(--soft-text)', fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {longDay(date, db.lang)}
      </div>
      <MenuDivider />
      <div class="menu-scroll">
        {h.times.map(t => (
          <MenuRow key={t} label={t} selected={db.isChecked(h.id, date, t)} onClick={() => {
            onKeep(); const nowDone = AppStore.dbRaw.toggleCheck(h.id, date, t); Ui.commit()
            Feedback.haptic(); if (nowDone) Feedback.pencil()
          }} />
        ))}
      </div>
    </MenuPopup>
  )
}

/* ---------------- knoppen ---------------- */

/**
 * 5.6: één klein icoon naast de zoekbalk, zonder menu. Staat er een kalender open: twee chevrons naar elkaar toe (alles inklappen);
 * alles dicht: twee chevrons van elkaar af (alles uitklappen). Tijdens zoeken gedempt en zonder functie.
 */
export function FoldAllButton({ anyOpen, enabled, onClick, testId = 'maand-alles' }: { anyOpen: boolean; enabled: boolean; onClick: () => void; testId?: string }) {
  const label = anyOpen ? tr('collapse_all') : tr('expand_all')
  // d = 1: bovenste chevron punt naar beneden, onderste naar boven (naar elkaar toe); d = -1 andersom. Veert zacht mee.
  const d = anyOpen ? 1 : -1; const w = 22, hh = 22, a = hh * 0.11
  const chev = (yBase: number, dir: number) => (
    <path d={`M${w * 0.2} ${yBase - a}L${w * 0.5} ${yBase + a}L${w * 0.8} ${yBase - a}`}
      style={{ transform: `scaleY(${dir})`, transformOrigin: `0px ${yBase}px`, transition: 'transform 380ms cubic-bezier(.34, 1.45, .64, 1)' }} />
  )
  return (
    <button type="button" aria-label={label} aria-disabled={enabled ? undefined : 'true'} data-testid={testId}
      onClick={() => { if (enabled) onClick() }}
      style={{ width: 44, height: 44, borderRadius: '50%', flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: enabled ? 1 : 0.35, cursor: enabled ? 'pointer' : 'default' }}>
      <svg width={w} height={hh} viewBox={`0 0 ${w} ${hh}`} fill="none" stroke="var(--ink)" stroke-width={2.2} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style={{ overflow: 'visible' }}>
        {chev(hh * 0.22, d)}{chev(hh * 0.78, -d)}
      </svg>
    </button>
  )
}

/** Knop vorige/volgende maand (40, hoek 10, rand). */
export function NavBtn({ txt, label, enabled, onClick }: { txt: string; label: string; enabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={!enabled} onClick={onClick}
      style={{ width: 40, height: 40, flex: '0 0 auto', borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--line)', opacity: enabled ? 1 : 0.35,
        display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink)', fontSize: 18, lineHeight: '18px', cursor: enabled ? 'pointer' : 'default' }}>
      <span aria-hidden="true" style={{ transform: 'translateY(-1px)' }}>{txt}</span>
    </button>
  )
}

/** 5.6.1: kop van de groep "Archief (n)" onderaan Maand: tik = open of dicht (tijdens zoeken open). */
export function ArchiveHeader({ count, open, enabled, onToggle }: { count: number; open: boolean; enabled: boolean; onToggle: () => void }) {
  const title = tr('tasks_archive') + ` (${count})`
  return (
    <div role="heading" aria-level={2} style={{ padding: '10px 0 6px' }}>
      <button type="button" data-testid="maand-archief" aria-expanded={open} aria-disabled={enabled ? undefined : 'true'} onClick={() => { if (enabled) onToggle() }}
        style={{ width: '100%', minHeight: 48, borderRadius: 10, padding: '0 4px', display: 'flex', alignItems: 'center', textAlign: 'left', cursor: enabled ? 'pointer' : 'default' }}>
        <Body text={title} size={15} weight={600} class="grow" />
        <Arrow open={open} style={{ paddingRight: 10 }} />
      </button>
    </div>
  )
}

/** 5.6.1: vegen naar rechts op een actieve habit in Maand: alleen de naam wijzigen. Annuleren (of terug) verandert niets. */
export function MonthRename({ text, onText, onSave, onCancel }: { text: string; onText: (s: string) => void; onSave: () => void; onCancel: () => void }) {
  useBackHandler(true, onCancel)
  const box = useRef<HTMLDivElement>(null)
  return (
    <div ref={box} style={{ width: '100%', paddingBottom: 8 }}>
      <TextField value={text} onValue={v => onText(v.slice(0, 60))} max={60} label={tr('name')} testId="maand-naam" bg="var(--surface)" radius={10}
        enterKey="done" onEnter={() => { if (text.trim() !== '') onSave() }} />
      <div style={{ display: 'flex', gap: 8, paddingTop: 6 }}>
        <Btn text={tr('save')} primary enabled={text.trim() !== ''} onClick={onSave} style={{ flex: '1 1 0' }} />
        <Btn text={tr('cancel')} onClick={onCancel} style={{ flex: '1 1 0' }} />
      </div>
    </div>
  )
}

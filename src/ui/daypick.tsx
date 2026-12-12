/*
 * Bovenbalk met de dagkeuze (DayPick.kt): ‹ [Vandaag] › links, de knop ↻ (terug naar vandaag) direct rechts ervan zolang je een andere dag
 * bekijkt, en rechts [trailing] (quote en tandwiel). Past het niet op één regel, dan krijgt ↻ een eigen smalle rij eronder.
 * Een tik op de datum opent de datumkiezer; vegen over de balk wisselt van dag (naar links = volgende dag).
 */
import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import { Days, addDaysKey, today } from '../core/dates'
import { tr } from '../core/i18n'
import { FitText } from './basics'
import { pickDate, swallowNextClick } from './dom'

/** Breedte van [text] in px (canvas), met de letterafstand van de app. */
export function textWidth(text: string, sizePx: number, weight: number = 400, family?: string): number {
  try {
    const ctx = (textWidth as unknown as { c?: CanvasRenderingContext2D }).c ??= document.createElement('canvas').getContext('2d')!
    ctx.font = `${weight} ${sizePx}px ${family ?? getComputedStyle(document.body).fontFamily}`
    return ctx.measureText(text).width + 0.5 * [...text].length
  } catch { return text.length * sizePx * 0.55 }
}

/** ‹ of ›: licht hoekje in de tabkleur (als lijn getekend, zodat het er op elk toestel hetzelfde uitziet als Roboto Light). */
function Chevron({ left = false }: { left?: boolean }) {
  return (
    <svg width={7} height={12} viewBox="0 0 7 12" aria-hidden="true" style={{ marginTop: 4 }}>
      <path d={left ? 'M5.4 1L1.4 6l4 5' : 'M1.6 1l4 5-4 5'} fill="none" stroke="var(--tab-text)" stroke-width={1.3} stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  )
}

export function DateBar({ onChange, trailing }: { onChange: () => void; trailing?: ComponentChildren }) {
  const lang = AppStore.db.lang
  const now = today(); const sel = Ui.selDate(); const isToday = sel === now
  const go = (k: string) => { Ui.selectDay(k); onChange() }
  const bar = useRef<HTMLDivElement>(null); const trail = useRef<HTMLDivElement>(null)
  const [oneRow, setOneRow] = useState(true)
  const label = Days.label(sel, now, lang)
  // B6/U5 (11 dec): vaste minimale breedte voor Gisteren, Vandaag, Morgen en "zo 13 dec", zodat het pijltje rechts niet verspringt
  const pillMin = useMemo(() => {
    const keys = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8].map(d => addDaysKey(now, d))
    return Math.ceil(Math.max(...keys.map(k => textWidth(Days.label(k, now, lang), 20, 700)))) + 28
  }, [now, lang])
  useLayoutEffect(() => {
    const measure = () => {
      const w = bar.current?.clientWidth ?? 0; const tw = trail.current?.offsetWidth ?? 0
      const dateFull = 88 + Math.max(pillMin, 28 + textWidth(label, 20, 700))
      setOneRow(isToday || dateFull + 48 + tw <= w)
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (bar.current) ro?.observe(bar.current)
    return () => ro?.disconnect()
  }, [label, isToday, pillMin])

  // vegen over de datumbalk: naar links = volgende dag, naar rechts = vorige dag
  const drag = useRef({ id: -1, x: 0, y: 0, on: false })
  const down = (e: PointerEvent) => { if (e.button > 0) return; drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, on: true } }
  const up = (e: PointerEvent) => {
    const d = drag.current; if (!d.on || e.pointerId !== d.id) return; d.on = false
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { swallowNextClick(); go(addDaysKey(sel, dx < 0 ? 1 : -1)) }
  }

  const chip = !isToday && (
    <button type="button" class="todaychip" aria-label={tr('back_to_today')} onClick={() => go(now)}><span>↻</span></button>
  )
  return (
    <div ref={bar} class="datebar" onPointerDown={down} onPointerUp={up} onPointerCancel={() => { drag.current.on = false }}>
      <div class="datebar-date">
        {/* 5.0: ‹ [Vandaag] › — enkele aanhalingshoeken als echte tekens, licht en zonder tikanimatie */}
        <button type="button" class="dayarrow" aria-label={tr('previous_day')} onClick={() => go(addDaysKey(sel, -1))}><Chevron left /></button>
        <button type="button" class="datepill" aria-label={Days.spoken(sel, lang) + tr('choose_date_2')} onClick={e => pickDate(sel, go, e.currentTarget as Element)}>
          <FitText text={label} maxSp={20} minSp={13} weight={700} style={{ borderRadius: 999, background: 'var(--date-bg)', padding: '4px 14px', lineHeight: '24px', minWidth: pillMin, textAlign: 'center', boxSizing: 'border-box' }} />
        </button>
        <button type="button" class="dayarrow" aria-label={tr('next_day')} onClick={() => go(addDaysKey(sel, 1))}><Chevron /></button>
        {/* 5.8 (punt 20): ↻ direct rechts van het pijltje "volgende dag" */}
        {oneRow && chip}
      </div>
      <div ref={trail} class="datebar-trail">{trailing}</div>
      {!oneRow && <div class="datebar-chiprow">{chip}</div>}
    </div>
  )
}

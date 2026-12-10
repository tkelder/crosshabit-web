/*
 * 5.8 (punt 18): eigen kalender die meteen opent op de plek waar je tikt (onder "Vandaag" of het datumveld van een to-do),
 * in elke browser hetzelfde. Eén tik op een dag kiest hem. Pijltjes = vorige/volgende maand; Escape, terugknop of tikken
 * ernaast = sluiten. Week begint op maandag.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { AppStore } from '../state'
import { tr } from '../core/i18n'
import { I18n } from '../core/i18n'
import { today, dayLetters } from '../core/dates'
import { Portal, useBackHandler, useEscape } from './basics'

const pad = (n: number) => String(n).padStart(2, '0')
const keyOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`

export function DatePopover({ value, anchor, onPick, onClose }: { value: string; anchor: DOMRect | null; onPick: (k: string) => void; onClose: () => void }) {
  useBackHandler(true, onClose); useEscape(onClose)
  const lang = AppStore.db.lang; const now = today()
  const [ym, setYm] = useState(() => [parseInt(value.slice(0, 4), 10), parseInt(value.slice(5, 7), 10) - 1] as [number, number])
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  // plaats: onder het aangetikte element, binnen het scherm; past het niet, dan erboven
  useLayoutEffect(() => {
    const el = box.current; if (!el) return
    const w = el.offsetWidth, h = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, m = 8
    const a = anchor ?? new DOMRect(vw / 2, vh / 3, 0, 0)
    let left = a.left + a.width / 2 - w / 2; left = Math.max(m, Math.min(left, vw - w - m))
    let top = a.bottom + 6; if (top + h > vh - m) top = Math.max(m, a.top - h - 6)
    setPos({ left, top })
  }, [anchor])
  useEffect(() => { box.current?.querySelector<HTMLButtonElement>('[aria-selected=true]')?.focus() }, [ym[0], ym[1]])
  const [y, m] = ym
  const first = new Date(y, m, 1); const lead = (first.getDay() + 6) % 7; const days = new Date(y, m + 1, 0).getDate()
  const title = new Intl.DateTimeFormat(I18n.locale(lang), { month: 'long', year: 'numeric' }).format(first)
  const shift = (n: number) => setYm(([yy, mm]) => { const d = new Date(yy, mm + n, 1); return [d.getFullYear(), d.getMonth()] })
  const letters = dayLetters(lang)
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  return (
    <Portal>
      <div class="datepop-scrim" onPointerDown={e => { if (e.target === e.currentTarget) onClose() }}>
        <div ref={box} class="datepop" role="dialog" aria-modal="true" aria-label={tr('choose_date')} data-testid="kalender"
          style={pos ? { left: pos.left, top: pos.top } : { visibility: 'hidden' }}>
          <div class="datepop-head">
            <button type="button" class="iconbtn" aria-label={tr('previous_month')} onClick={() => shift(-1)}>‹</button>
            <span class="datepop-title" aria-live="polite">{title}</span>
            <button type="button" class="iconbtn" aria-label={tr('next_month')} onClick={() => shift(1)}>›</button>
          </div>
          <div class="datepop-grid" role="grid">
            {letters.map((l, i) => <span key={'w' + i} class="datepop-wd" aria-hidden="true">{l}</span>)}
            {cells.map((d, i) => {
              if (d == null) return <span key={'e' + i} />
              const k = keyOf(y, m, d)
              return (
                <button key={k} type="button" role="gridcell" aria-selected={k === value}
                  aria-label={new Intl.DateTimeFormat(I18n.locale(lang), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(y, m, d))}
                  class={'datepop-day' + (k === value ? ' sel' : '') + (k === now ? ' now' : '')}
                  onClick={() => { onPick(k); onClose() }}>{d}</button>
              )
            })}
          </div>
          {value !== now && (
            <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 4 }}>
              <button type="button" class="textbtn" data-testid="kalender-vandaag" onClick={() => { onPick(now); onClose() }}>{tr('back_to_today')}</button>
            </div>
          )}
        </div>
      </div>
    </Portal>
  )
}

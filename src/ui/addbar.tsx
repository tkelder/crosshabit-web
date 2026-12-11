/*
 * Invoerbalk "Naam van de nieuwe habit" met een gevulde groene plus (40 px, tikvlak 44 px). Enter en de plus doen hetzelfde:
 * toevoegen, het veld leeg en geselecteerd laten voor de volgende. Lege invoer (alleen spaties) doet niets.
 * Bij toevoegen wordt de plus kort een groen vinkje in een cirkel van 44 px: handgeschreven vinkje (vorm van het vinkje op het
 * boekjes-icoon) dat in ±300 ms wordt getekend, de cirkel veert (0,6 → 1,08 → 1), zes lichtgroene streepjes stralen uit, en
 * binnen ±500 ms keert de plus terug. Bij "minder beweging" alleen het vinkje en de terugkeer.
 * Zwart blijft voor "al toegevoegd" (boekjes in Inspiratie), dus niet voor deze bevestiging.
 */
import type { JSX } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { TextField } from './fields'
import { MARK, markPath } from './icons'
import { reducedMotion } from './theme'
import { Ui } from '../state'

/** 5.9 (4.1): plus en vinkje uit de gedeelde maat (MARK), gelijk aan het bibliotheekicoon en precies in het midden. */
const CHECK = markPath('check'); const PLUS = markPath('plus')
/** Hoe lang het vinkje blijft staan (inclusief tekenen) voordat de plus terugkomt. */
const OK_MS = 1600
/** Terug van vinkje naar plus (5.9, 1.4). */
const BACK_MS = 320

/** Groene plus die na [pulse]-verhoging kort een vinkje wordt. */
export function AddPlus({ label, enabled, pulse, onClick }: { label: string; enabled: boolean; pulse: number; onClick: () => void }) {
  // 5.9 (1.4): plus → vinkje (ok) → terug naar de plus (back), op dezelfde manier als de heenweg; daarna weer rust
  const [st, setSt] = useState<'plus' | 'ok' | 'back'>('plus')
  const [calm] = useState(() => reducedMotion())
  useEffect(() => {
    if (pulse === 0) return
    setSt('plus'); const r = requestAnimationFrame(() => setSt('ok'))
    const t = setTimeout(() => setSt(calm ? 'plus' : 'back'), OK_MS)
    const t2 = setTimeout(() => setSt('plus'), OK_MS + BACK_MS)
    return () => { cancelAnimationFrame(r); clearTimeout(t); clearTimeout(t2) }
  }, [pulse])
  return (
    <button type="button" class={'addplus' + (st !== 'plus' ? ' ' + st : '') + (calm ? ' calm' : '')} aria-label={label} title={label} data-testid="invoer-plus"
      data-state={st === 'ok' ? 'ok' : 'plus'} data-empty={!enabled} onPointerDown={e => e.preventDefault()} onClick={onClick}>
      <span class="addplus-rays" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map(i => <i key={i} style={{ '--a': `${i * 60 + 30}deg` } as JSX.CSSProperties} />)}</span>
      <span class="addplus-disc" aria-hidden="true">
        <svg width="40" height="40" viewBox="-20 -20 40 40" style={{ '--mark-stroke': `${MARK.stroke}px` } as JSX.CSSProperties}>
          <path class="addplus-plus" d={PLUS} />
          {st !== 'plus' && <path class="addplus-check" d={CHECK} pathLength={1} />}
        </svg>
      </span>
    </button>
  )
}

/**
 * De invoerbalk. [onAdd] krijgt de getrimde naam en geeft true terug als hij is toegevoegd (dan: vinkje, veld leeg, focus blijft),
 * of een tekst (melding, bijv. "bestaat al"); [done] is de tekst voor schermlezers na toevoegen.
 */
export function AddBar({ placeholder, buttonLabel, done, onAdd, testId, autoFocus }: {
  placeholder: string; buttonLabel: string; done: string; onAdd: (name: string) => true | string; testId?: string; autoFocus?: boolean }) {
  const [v, setV] = useState(''); const [pulse, setPulse] = useState(0); const [live, setLive] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const submit = () => {
    const n = v.trim()
    if (n === '') { if (v !== '') setV(''); input.current?.focus(); return }
    const r = onAdd(n)
    if (r === true) { setV(''); setPulse(p => p + 1); setLive(done); input.current?.focus() }
    else { setLive(r); Ui.fb = r }
  }
  useEffect(() => { if (live === '') return; const t = setTimeout(() => setLive(''), 2500); return () => clearTimeout(t) }, [live])
  return (
    <div data-testid={testId} style={{ paddingBottom: 8 }}>
      <div class="row" style={{ gap: 6 }}>
        <TextField class="grow" value={v} onValue={x => { setV(x); if (live !== '') setLive('') }} max={60} placeholder={placeholder} ariaLabel={placeholder}
          inputRef={input} mic={placeholder} enterKey="done" onEnter={submit} bg="var(--surface)" focusMode="none" autoFocus={autoFocus} />
        <AddPlus label={buttonLabel} enabled={v.trim() !== ''} pulse={pulse} onClick={submit} />
      </div>
      {/* alleen voor schermlezers (geen verspringende regel); een fout zoals "bestaat al" verschijnt als gewone melding */}
      <div role="status" aria-live="polite" class="addbar-live sr-only">{live}</div>
    </div>
  )
}

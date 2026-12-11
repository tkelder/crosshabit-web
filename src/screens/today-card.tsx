/*
 * Eén afvinkregel in Dag (CheckCard uit ScreenToday.kt), gedeeld door habits en taken: naam in het lettertype van de dagplanning
 * met een handgetekende pennenstreep, links eventueel een icoon(vak), rechts het vinkrondje. Afvinken: streep (300 ms), subtiele
 * sparkle, trilling en pengeluid. Maten volgen DayTokens (Compact/Groot) en het lettertype (Handgeschreven/Standaard).
 */
import type { ComponentChildren, JSX, Ref } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { AppStore } from '../state'
import { DayFonts } from '../core/model'
import { tr } from '../core/i18n'
import { Emoji } from '../core/emoji'
import { CHECK, DayTokens, Feedback, IconSlot, SvgPaths, dayFontFamily, reducedMotion } from '../ui'

export type CardStyle = 'plain' | 'framed' | 'task' | 'archived'

/* ---------------- stijl (eenmalig in <head>; ui.css is gedeeld) ---------------- */

const CSS = `
.dcard { display: flex; align-items: center; width: 100%; position: relative; padding: var(--dvp) 8px var(--dvp) 12px; }
.dcard.box { border-radius: 12px; background: var(--dbg, var(--surface)); box-shadow: inset 0 0 0 1px var(--line); }
.dcard.task { min-height: calc(48px + 2 * var(--dvp)); }
.dname { flex: 1 1 0; min-width: 0; position: relative; padding: 2px 0; text-align: left; overflow-wrap: anywhere; display: block; }
button.dname { min-height: 36px; border-radius: 6px; }
.dname-strike { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.dcheck { border-radius: 50%; display: flex; align-items: center; justify-content: center; flex: 0 0 auto; position: relative; }
.dcheck-in { border-radius: 50%; display: flex; align-items: center; justify-content: center; position: relative; }
.dcheck-spark { position: absolute; overflow: visible; pointer-events: none; }
.dtime { min-height: 48px; min-width: 48px; border-radius: 10px; padding: 0 4px 0 8px; display: flex; align-items: center; justify-content: flex-end; flex: 0 0 auto; white-space: nowrap; letter-spacing: 0.5px; }
.taskedit .tf input { font-family: var(--te-font); font-size: var(--te-size); line-height: calc(var(--te-size) + 4px); padding-top: 14px; padding-bottom: 14px; }
.taskedit .tf-label { font-size: var(--te-label); }
.today-list { position: relative; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
.today-list input { -webkit-user-select: text; user-select: text; }
.drop-line { position: absolute; left: 8px; right: 8px; height: 3px; border-radius: 1.5px; background: var(--acc); z-index: 5; pointer-events: none; display: none; }
.pbar { position: relative; height: 22px; display: flex; align-items: center; touch-action: pan-y; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
.pbar-track { width: 100%; height: 6px; border-radius: 3px; background: var(--line); overflow: hidden; position: relative; }
.pbar-fill { position: absolute; left: 0; top: 0; bottom: 0; }
`
let cssDone = false
export function useTodayCss(): void {
  if (cssDone || typeof document === 'undefined') return
  cssDone = true
  const el = document.createElement('style'); el.setAttribute('data-today', ''); el.textContent = CSS; document.head.appendChild(el)
}

/* ---------------- animatie ---------------- */

/** FastOutSlowInEasing (cubic-bezier .4, 0, .2, 1). */
export function fastOutSlowIn(x: number): number {
  if (x <= 0) return 0; if (x >= 1) return 1
  let lo = 0, hi = 1
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; const bx = 3 * m * (1 - m) * (1 - m) * 0.4 + 3 * m * m * (1 - m) * 0.2 + m * m * m; if (bx < x) lo = m; else hi = m }
  const m = (lo + hi) / 2; return 3 * m * m * (1 - m) + m * m * m
}
/** Waarde die in [ms] naar [to] loopt (of meteen springt). */
function useTween(initial: number): [number, (to: number, ms: number, from?: number) => void] {
  const [v, setV] = useState(initial); const cur = useRef(initial); const raf = useRef(0)
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  const go = (to: number, ms: number, from?: number) => {
    cancelAnimationFrame(raf.current)
    const start = from ?? cur.current
    if (ms <= 0 || reducedMotion()) { cur.current = to; setV(to); return }
    const t0 = performance.now()
    const step = () => {
      const k = fastOutSlowIn(Math.min(1, (performance.now() - t0) / ms)); const x = start + (to - start) * k
      cur.current = x; setV(x)
      if (k < 1) raf.current = requestAnimationFrame(step)
    }
    cur.current = start; setV(start); raf.current = requestAnimationFrame(step)
  }
  return [v, go]
}

/* ---------------- pennenstreep ---------------- */

interface LineBox { left: number; width: number; mid: number }
/** Regels van de tekst in [el] (links, breedte, midden), relatief aan [el]. */
function measureLines(el: HTMLElement, text: Node | null): LineBox[] {
  if (!text) return []
  const base = el.getBoundingClientRect(); const range = document.createRange(); range.selectNodeContents(text)
  const out: { l: number; r: number; t: number; b: number }[] = []
  for (const q of Array.from(range.getClientRects())) {
    if (q.width <= 0) continue
    const same = out.find(o => Math.abs((o.t + o.b) / 2 - (q.top + q.bottom) / 2) < q.height / 2)
    if (same) { same.l = Math.min(same.l, q.left); same.r = Math.max(same.r, q.right) }
    else out.push({ l: q.left, r: q.right, t: q.top, b: q.bottom })
  }
  out.sort((a, b) => a.t - b.t)
  return out.map(o => ({ left: o.l - base.left, width: o.r - o.l, mid: (o.t + o.b) / 2 - base.top }))
}
/** Streep van links naar rechts, regel voor regel, licht golvend zoals met de hand ([f] = 0…1). Px-waarden uit Android ÷ 2. */
function strikePaths(lines: LineBox[], f: number): string[] {
  let budget = lines.reduce((a, l) => a + l.width, 0) * f
  const out: string[] = []
  for (const l of lines) {
    if (budget <= 0) break
    const left = l.left - 1.5; const w = Math.min(l.width + 3, budget + 1.5); budget -= l.width
    const y = l.mid + 2
    out.push(`M${left} ${y + 0.75}Q${left + w * 0.45} ${y - 1.25} ${left + w} ${y - 0.25}`)
  }
  return out
}

/* ---------------- CheckCard ---------------- */

export interface CheckCardProps {
  name: string; done: boolean; canCheck: boolean; style: CardStyle
  bold?: boolean; state?: string | null; tint?: string | null; icon?: string | null; iconSlot?: boolean
  /** Maakt de naam tikbaar (taak bewerken); [nameLabel] = wat de tik doet. */
  onNameClick?: (e?: MouseEvent) => void; nameLabel?: string
  /** null = alleen tonen (Archief). Geeft de nieuwe stand terug. */
  onToggle: (() => boolean) | null; onToggled?: (nowDone: boolean) => void
  middle?: ComponentChildren
  class?: string; cardStyle?: JSX.CSSProperties
}

export function CheckCard(pr: CheckCardProps) {
  useTodayCss()
  const { name, done, canCheck, style, bold = false, state = null, tint = null, icon = null, iconSlot = false, onNameClick, nameLabel, onToggle, onToggled, middle } = pr
  const s = AppStore.db.settings
  const d = DayTokens.of(s.dayView)
  const task = style === 'task' || style === 'archived'
  const fontSize = (task ? d.taskSp : d.nameSp) * DayFonts.scale(s.dayFont)
  const lineSp = fontSize + 4
  const emojiSp = fontSize * d.iconFactor

  // streep en sparkle: alleen na een tik bewegen, anders meteen in de goede stand
  const animate = useRef(false); const prev = useRef(done)
  const [strike, goStrike] = useTween(done ? 1 : 0)
  const [spark, goSpark] = useTween(1)
  useEffect(() => {
    if (prev.current === done) return
    prev.current = done
    if (done) { goStrike(1, animate.current ? 300 : 0); if (animate.current) goSpark(1, 520, 0) }
    else goStrike(0, animate.current ? 160 : 0)
  }, [done])

  const nameRef = useRef<HTMLElement>(null); const textRef = useRef<HTMLSpanElement>(null)
  const [lines, setLines] = useState<LineBox[]>([])
  const measure = () => { const el = nameRef.current; if (el) setLines(measureLines(el, textRef.current?.firstChild ?? null)) }
  useLayoutEffect(() => { if (strike > 0) measure() }, [name, fontSize, s.dayFont, strike > 0, bold])
  useEffect(() => {
    const el = nameRef.current; if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => { if (strike > 0) measure() }); ro.observe(el)
    document.fonts?.ready.then(() => { if (nameRef.current) measure() }).catch(() => {})
    return () => ro.disconnect()
  }, [strike > 0])

  const cls = ['dcard', style, style !== 'plain' && 'box', pr.class].filter(Boolean).join(' ')
  const cardCss: JSX.CSSProperties = { ['--dvp' as string]: d.vpad + 'px', ...(tint ? { ['--dbg' as string]: tint } : {}),
    ...(style === 'plain' && tint ? { background: tint } : {}), ...pr.cardStyle }
  const nameCss: JSX.CSSProperties = { fontFamily: dayFontFamily(s.dayFont), fontSize, lineHeight: `${lineSp}px`, color: done ? 'var(--muted)' : 'var(--ink)', fontWeight: bold ? 700 : 400 }
  const nameInner = (
    <>
      <span ref={textRef}>{name}</span>
      {strike > 0 && lines.length > 0 && (
        <svg class="dname-strike" aria-hidden="true">
          {strikePaths(lines, strike).map((p, i) => <path key={i} d={p} fill="none" stroke="var(--ink)" stroke-opacity={0.85} stroke-width={2.4} stroke-linecap="round" />)}
        </svg>
      )}
    </>
  )
  const st = (done ? tr('done_2') : tr('not_done')) + (state ? ', ' + state : '')
  const checkIn = (
    <span class="dcheck-in" style={{ width: d.check, height: d.check, background: done ? 'var(--acc)' : canCheck ? 'var(--surface)' : 'var(--bg)',
      boxShadow: `inset 0 0 0 2px ${done ? 'var(--acc)' : 'var(--line)'}` }}>
      {done && <SvgPaths paths={CHECK} size={d.tick} color="var(--on)" stroke={2.6} />}
      {spark < 1 && <Sparkle size={d.check} s={spark} />}
    </span>
  )
  const toggle = () => {
    if (!onToggle) return
    animate.current = true
    const nowDone = onToggle()
    Feedback.haptic()
    if (nowDone) Feedback.pencil()
    onToggled?.(nowDone)
  }
  return (
    <div class={cls} style={cardCss} data-testid="dag-kaart">
      <IconSlot icon={icon} slot={iconSlot} sizeSp={emojiSp} emptyTag="dag-icoonvak" style={{ paddingRight: 6, opacity: done ? 0.55 : 1, boxSizing: 'content-box' }}>
        <span data-testid="dag-icoon" style={{ fontSize: emojiSp, lineHeight: `${emojiSp}px`, whiteSpace: 'nowrap' }} aria-hidden="true">{Emoji.show(icon, '')}</span>
      </IconSlot>
      {onNameClick
        ? <button type="button" ref={nameRef as unknown as Ref<HTMLButtonElement>} class="dname" style={nameCss} aria-description={nameLabel} onClick={onNameClick}>{nameInner}</button>
        : <span ref={nameRef as unknown as Ref<HTMLSpanElement>} class="dname" style={nameCss}>{nameInner}</span>}
      {middle}
      {onToggle
        ? <button type="button" role="checkbox" aria-checked={done} aria-label={name} aria-description={state ?? undefined} disabled={!canCheck}
            class="dcheck" style={{ width: d.touch, height: d.touch, cursor: canCheck ? 'pointer' : 'default' }} onClick={toggle}>{checkIn}</button>
        : <span role="checkbox" aria-checked={done} aria-readonly="true" aria-label={name} title={st} class="dcheck" style={{ width: d.touch, height: d.touch }}>{checkIn}</span>}
    </div>
  )
}

/** Subtiele sparkle om het vinkrondje: 8 streepjes die naar buiten lopen en vervagen ([s] = 0…1). */
function Sparkle({ size, s }: { size: number; s: number }) {
  const c = size / 2; const r1 = size * (0.62 + 0.25 * s); const r2 = r1 + 5 * (1 - s)
  return (
    <svg class="dcheck-spark" width={size} height={size} style={{ left: 0, top: 0 }} aria-hidden="true">
      {Array.from({ length: 8 }, (_, k) => {
        const a = (k * 45 + 22.5) * Math.PI / 180
        return <line key={k} x1={c + Math.cos(a) * r1} y1={c + Math.sin(a) * r1} x2={c + Math.cos(a) * r2} y2={c + Math.sin(a) * r2}
          stroke="var(--acc)" stroke-opacity={1 - s} stroke-width={2} stroke-linecap="round" />
      })}
    </svg>
  )
}

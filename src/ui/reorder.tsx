/*
 * Lijst die je herordent door lang in te drukken en te slepen (ReorderColumn uit Ui.kt), met Pointer Events.
 * [render] krijgt per item: het item, of het nu gesleept wordt, en [handle]: props om op het aanraakvlak te zetten
 * (lang indrukken daarop start het slepen), bijv. <div {...handle}>.
 * [onDragAt]/[onDropAt] krijgen de vingerpositie (clientY, schermcoördinaten), bijv. om naar een andere groep te slepen;
 * bij afbreken is y NaN. Bij de rand van het scherm scrolt de pagina mee. Tijdens slepen alleen verschuiven: geen schaduw of vergroting.
 */
import type { JSX, VNode } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Ui } from '../state'
import { Feedback, Gesture, LONG_PRESS_MS, SLOP, installTouchGuard, swallowNextClick, viewportRect } from './dom'

export type DragHandle = Pick<JSX.HTMLAttributes<HTMLElement>, 'onPointerDown' | 'onContextMenu' | 'onDragStart'> & { style?: JSX.CSSProperties; 'data-drag'?: string }

const EDGE = 72

export function ReorderColumn<T>({ items, keyOf, onMove, onDragAt, onDropAt, render, class: c, style, gap = 0 }: {
  items: readonly T[]; keyOf: (t: T) => string; onMove: (from: number, to: number) => void
  onDragAt?: (key: string, y: number) => void; onDropAt?: (key: string, y: number) => boolean | void
  render: (item: T, dragging: boolean, handle: DragHandle) => VNode | null
  class?: string; style?: JSX.CSSProperties; gap?: number }) {
  const [dragKey, setDragKey] = useState<string | null>(null)
  const outers = useRef(new Map<string, HTMLDivElement>()); const inners = useRef(new Map<string, HTMLDivElement>())
  const d = useRef({ key: null as string | null, grab: 0, y: 0, wait: false, edge: 0, raf: 0, pointer: -1 })
  const latest = useRef({ items, keyOf, onMove, onDragAt, onDropAt }); latest.current = { items, keyOf, onMove, onDragAt, onDropAt }
  useEffect(() => { installTouchGuard() }, [])

  const place = () => {
    const k = d.current.key; if (!k) return
    const o = outers.current.get(k), i = inners.current.get(k); if (!o || !i) return
    i.style.transform = `translateY(${d.current.y - d.current.grab - o.getBoundingClientRect().top}px)`
  }
  const checkSwap = () => {
    const s = d.current; const k = s.key; if (!k || s.wait) return
    const { items: list, keyOf: kf } = latest.current
    const idx = list.findIndex(x => kf(x) === k); if (idx < 0) return
    const me = outers.current.get(k); if (!me) return
    const center = s.y - s.grab + me.offsetHeight / 2
    const nk = idx + 1 < list.length ? kf(list[idx + 1]) : null, pk = idx > 0 ? kf(list[idx - 1]) : null
    const nr = nk ? outers.current.get(nk)?.getBoundingClientRect() : undefined
    const pr = pk ? outers.current.get(pk)?.getBoundingClientRect() : undefined
    if (nr && center > nr.top + nr.height / 2) { s.wait = true; Ui.dragTarget = idx + 1; latest.current.onMove(idx, idx + 1) }
    else if (pr && center < pr.top + pr.height / 2) { s.wait = true; Ui.dragTarget = idx - 1; latest.current.onMove(idx, idx - 1) }
  }
  // na een verplaatsing: de nieuwe plek is getekend, dus opnieuw meten
  useLayoutEffect(() => { d.current.wait = false; place() })

  const loop = () => {
    const s = d.current; s.raf = 0
    if (!s.key || s.edge === 0) return
    const before = window.scrollY; window.scrollBy(0, s.edge * 14)
    if (window.scrollY === before) return
    place(); latest.current.onDragAt?.(s.key, s.y); checkSwap()
    s.raf = requestAnimationFrame(loop)
  }
  const moveTo = (y: number) => {
    const s = d.current; if (!s.key) return
    s.y = y; place(); latest.current.onDragAt?.(s.key, y)
    const vp = viewportRect()
    s.edge = y < vp.top + EDGE * 2.2 ? -1 : y > vp.bottom - EDGE ? 1 : 0
    if (s.edge !== 0 && !s.raf) s.raf = requestAnimationFrame(loop)
    checkSwap()
  }
  const end = (cancel: boolean) => {
    const s = d.current; const k = s.key; if (!k) return
    if (s.raf) cancelAnimationFrame(s.raf)
    latest.current.onDropAt?.(k, cancel ? NaN : s.y)
    const i = inners.current.get(k); if (i) i.style.transform = ''
    s.key = null; s.edge = 0; s.raf = 0; s.pointer = -1; Gesture.dragging = false; Ui.dragTarget = null
    setDragKey(null); swallowNextClick(); detach()
  }
  const onMoveEv = (e: PointerEvent) => { if (d.current.key && e.pointerId === d.current.pointer) { e.preventDefault(); moveTo(e.clientY) } }
  const onTouch = (e: TouchEvent) => { if (d.current.key && e.touches[0]) moveTo(e.touches[0].clientY) }
  const onUp = (e: PointerEvent) => { if (e.pointerId === d.current.pointer) end(false) }
  // vinger: verder via touch-events; muis of pen (bijv. Firefox op de Mac na een native sleepbegin): neerzetten op de laatste plek
  const onCancel = (e: PointerEvent) => { if (e.pointerId !== d.current.pointer) return; if (e.pointerType === 'touch') d.current.pointer = -2; else end(false) }
  const noNative = (e: Event) => { if (d.current.key) e.preventDefault() }
  const onTouchEnd = (e: TouchEvent) => { if (d.current.key && e.touches.length === 0) end(e.type === 'touchcancel') }
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') end(true) }
  const attached = useRef<(() => void) | null>(null)
  function attach() {
    attached.current = detachNow
    window.addEventListener('pointermove', onMoveEv); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onCancel)
    window.addEventListener('touchmove', onTouch, { passive: true }); window.addEventListener('touchend', onTouchEnd); window.addEventListener('touchcancel', onTouchEnd)
    window.addEventListener('keydown', onKey); window.addEventListener('dragstart', noNative)
  }
  function detach() { attached.current?.(); attached.current = null }
  function detachNow() {
    window.removeEventListener('pointermove', onMoveEv); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onCancel)
    window.removeEventListener('touchmove', onTouch); window.removeEventListener('touchend', onTouchEnd); window.removeEventListener('touchcancel', onTouchEnd)
    window.removeEventListener('keydown', onKey); window.removeEventListener('dragstart', noNative)
  }
  useEffect(() => () => { if (d.current.key) { Gesture.dragging = false; detach() } }, [])

  /** Lang indrukken op het handvat van [k]. */
  const handleFor = (k: string): DragHandle => ({
    'data-drag': k,
    style: { WebkitTouchCallout: 'none', userSelect: 'none', WebkitUserSelect: 'none' } as JSX.CSSProperties,
    onContextMenu: (e: Event) => e.preventDefault(),
    onDragStart: (e: Event) => e.preventDefault(),          // G: geen native slepen (afbeeldingen, links), anders volgt pointercancel
    onPointerDown: (e: PointerEvent) => {
      if (e.button > 0 || d.current.key) return
      if (e.pointerType === 'mouse') e.preventDefault()                         // geen tekstselectie met de muis
      const sx = e.clientX, sy = e.clientY, id = e.pointerId; let lastY = sy
      const cancel = () => { clearTimeout(t); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', cancel); window.removeEventListener('pointercancel', cancel) }
      // G (11 dec): met de muis start slepen meteen bij een verticale beweging; met een vinger na een korte druk (zonder bewegen = scrollen)
      const mv = (ev: PointerEvent) => {
        if (ev.pointerId !== id) return; lastY = ev.clientY
        const dx = ev.clientX - sx, dy = ev.clientY - sy
        if (Math.hypot(dx, dy) <= SLOP || Gesture.swiping) { if (Gesture.swiping) cancel(); return }
        if (e.pointerType === 'mouse' && Math.abs(dy) > Math.abs(dx)) start(); else cancel()
      }
      const t = setTimeout(() => start(), LONG_PRESS_MS)
      const start = () => {
        cancel()
        const o = outers.current.get(k); if (!o) return
        const s = d.current
        s.key = k; s.pointer = id; s.y = lastY; s.grab = lastY - o.getBoundingClientRect().top; s.wait = false
        Gesture.dragging = true; Ui.openSwipe = null; Feedback.haptic(); try { getSelection()?.removeAllRanges() } catch { /* geen selectie */ }
        setDragKey(k); attach(); latest.current.onDragAt?.(k, s.y)
      }
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', cancel); window.addEventListener('pointercancel', cancel)
    },
  })

  return (
    <div class={c} style={{ display: 'flex', flexDirection: 'column', gap, ...style }}>
      {items.map(it => {
        const k = keyOf(it); const dragging = dragKey === k
        return (
          <div key={k} ref={el => { if (el) outers.current.set(k, el); else outers.current.delete(k) }} style={{ position: 'relative', zIndex: dragging ? 1 : undefined }}>
            <div ref={el => { if (el) inners.current.set(k, el); else inners.current.delete(k) }}>{render(it, dragging, handleFor(k))}</div>
          </div>
        )
      })}
    </div>
  )
}

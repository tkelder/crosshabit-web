/*
 * Veegkaart (SwipeCard uit Ui.kt). Vegen naar rechts = bewerken; naar links schuift de kaart open met een knop "Verwijderen"
 * (een veeg alleen verwijdert nooit). Alleen een duidelijk horizontale beweging telt (minstens 2,5× zo horizontaal als verticaal);
 * begon de beweging verticaal, dan scrolt de pagina. Een open kaart sluit bij scrollen of bij aanraken van een andere kaart.
 * 5.6.1: [onEdit]/[onDelete] null = die richting doet niets. Met [editButton] toont vegen naar rechts eerst een knop met die tekst.
 */
import type { ComponentChildren, JSX } from 'preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Ui } from '../state'
import { newId } from '../core/model'
import { tr } from '../core/i18n'
import { Gesture, SLOP, swallowNextClick } from './dom'

const REVEAL = 116

export function SwipeCard({ onEdit, onDelete, deleteLabel, editButton, editLabel, class: c, style, children }: {
  onEdit: (() => void) | null | undefined; onDelete: (() => void) | null | undefined; deleteLabel?: string; editButton?: string; editLabel?: string
  class?: string; style?: JSX.CSSProperties; children?: ComponentChildren }) {
  const me = useMemo(() => newId('sw'), [])
  const [x, setX] = useState(0); const [anim, setAnim] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const st = useRef({ id: -1, sx: 0, sy: 0, base: 0, x: 0, dragging: false, dead: false })
  const cb = useRef({ onEdit, onDelete }); cb.current = { onEdit, onDelete }
  const to = (v: number, animate: boolean = true) => { st.current.x = v; setAnim(animate); setX(v) }

  // sluiten bij scrollen of als een andere kaart opengaat
  const open = Ui.openSwipe
  useEffect(() => { if (open !== me && st.current.x !== 0 && !st.current.dragging) to(0) }, [open])
  useEffect(() => {
    const h = () => { if (st.current.x !== 0 && !st.current.dragging) to(0) }
    window.addEventListener('scroll', h, { passive: true }); return () => window.removeEventListener('scroll', h)
  }, [])

  const down = (e: PointerEvent) => {
    if (e.button > 0) return
    if ((e.target as Element).closest?.('.swipe-btn')) return                    // tik op Verwijderen/Bewerken zelf
    if (Ui.openSwipe !== me) Ui.openSwipe = null
    st.current = { ...st.current, id: e.pointerId, sx: e.clientX, sy: e.clientY, base: st.current.x, dragging: false, dead: false }
  }
  const move = (e: PointerEvent) => {
    const s = st.current; if (e.pointerId !== s.id || s.dead) return
    if (Gesture.dragging) { s.dead = true; if (s.dragging) { s.dragging = false; Gesture.swiping = false; to(0) } return }
    const dx = e.clientX - s.sx, dy = e.clientY - s.sy
    if (!s.dragging) {
      if (Math.abs(dy) > SLOP) { s.dead = true; return }                    // verticaal begonnen: scrollen
      if (Math.abs(dx) > SLOP * 2 && Math.abs(dx) > 2.5 * Math.abs(dy)) {
        s.dragging = true; Gesture.swiping = true
        try { box.current?.setPointerCapture(e.pointerId) } catch { /* al losgelaten */ }
      }
    }
    if (s.dragging) {
      const w = box.current?.clientWidth ?? 300
      const min = cb.current.onDelete ? -REVEAL * 1.3 : 0
      const max = !cb.current.onEdit ? 0 : editButton != null ? REVEAL * 1.3 : w * 0.6
      to(Math.min(max, Math.max(min, s.base + dx)), false)
    }
  }
  const up = (e: PointerEvent, cancelled: boolean) => {
    const s = st.current; if (e.pointerId !== s.id) return
    s.id = -1
    if (s.dragging) {
      s.dragging = false; Gesture.swiping = false; swallowNextClick()
      const w = box.current?.clientWidth ?? 300; const v = s.x
      if (!cancelled && v < -REVEAL * 0.5 && cb.current.onDelete) { to(-REVEAL); Ui.openSwipe = me }
      else if (!cancelled && editButton != null && v > REVEAL * 0.5 && cb.current.onEdit) { to(REVEAL); Ui.openSwipe = me }
      else if (!cancelled && editButton == null && v > 0.35 * w && cb.current.onEdit) { to(0); cb.current.onEdit() }
      else to(0)
    } else if (!s.dead && !cancelled && s.x !== 0) { swallowNextClick(); to(0) }           // tik op open kaart = dicht
  }
  const press = (f: (() => void) | null | undefined) => () => { to(0, false); Ui.openSwipe = null; f?.() }

  return (
    <div ref={box} class={'swipe' + (c ? ' ' + c : '')} style={style}
      onPointerDown={down} onPointerMove={move} onPointerUp={e => up(e, false)} onPointerCancel={e => up(e, true)}>
      {x > 0 && editButton != null && (
        <div class="swipe-under" style={{ justifyContent: 'flex-start' }}>
          <button type="button" class="swipe-btn" style={{ background: 'var(--acc-btn)', color: 'var(--on-btn)' }} aria-label={editLabel ?? editButton} onClick={press(onEdit)}>{editButton}</button>
        </div>
      )}
      {x > 0 && editButton == null && (
        <div class="swipe-under" style={{ borderRadius: 12, background: 'var(--acc-btn)', padding: '0 18px', alignItems: 'center', color: 'var(--on-btn)', fontWeight: 600, fontSize: 14 }}>{tr('edit')}</div>
      )}
      {x < 0 && (
        <div class="swipe-under" style={{ justifyContent: 'flex-end' }}>
          <button type="button" class="swipe-btn" style={{ background: 'var(--remove)', color: 'var(--on-remove)' }} aria-label={deleteLabel ?? tr('delete')} onClick={press(onDelete)}>{tr('delete')}</button>
        </div>
      )}
      <div class={'swipe-top' + (anim ? ' anim' : '')} style={{ transform: x !== 0 ? `translateX(${x}px)` : undefined }}>{children}</div>
    </div>
  )
}

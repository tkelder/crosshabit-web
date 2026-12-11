/*
 * Bibliotheekknop (LibraryToggle uit ScreenPeople.kt, 4.6 / 5.6.1): boekjes met rechtsonder een groen rondje met + (in Habits zetten).
 * Na een tik verandert het plusje met een korte, rustige animatie in een vinkje (ontwerp van Rik): een boogje draait om het rondje,
 * het rondje kleurt naar de kleur van de boeken, achter de boeken verschijnt een zacht rondje en er springen kort een paar streepjes weg.
 * Daarna (en als de habit al in Habits stond): boeken op een zacht rondje met een donker rondje met vinkje. Niet aan te tikken als hij
 * al in Habits staat. Met "animaties verwijderen" (prefers-reduced-motion) meteen de eindstand.
 * De tekening volgt de Canvas-code uit Kotlin stap voor stap (24-raster, u = breedte / 24).
 */
import { useEffect, useRef } from 'preact/hooks'
import type { Pal } from '../core/colors'
import { parseHex } from '../core/colors'
import { MARK, MARK_CHECK, reducedMotion, usePal } from '../ui'

/** Duur van de animatie plus → vinkje bij toevoegen aan Habits. */
export const LIB_ANIM_MS = 900

/* ---------------- kleuren (zoals androidx.compose.ui.graphics.lerp: in Oklab) ---------------- */

type RGBA = [number, number, number, number]
const toLin = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))
const fromLin = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)
function toOklab([r, g, b]: [number, number, number]): [number, number, number] {
  const R = toLin(r), G = toLin(g), B = toLin(b)
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
function fromOklab([L, a, b]: [number, number, number]): [number, number, number] {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3)
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3)
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3)
  const c = (v: number) => Math.min(1, Math.max(0, fromLin(v)))
  return [c(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), c(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), c(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)]
}
function rgba(hex: string): RGBA { const c = parseHex(hex) ?? [0, 0, 0]; return [c[0], c[1], c[2], 1] }
function lerp(a: RGBA, b: RGBA, f: number): RGBA {
  const x = toOklab([a[0], a[1], a[2]]), y = toOklab([b[0], b[1], b[2]])
  const o = fromOklab([x[0] + (y[0] - x[0]) * f, x[1] + (y[1] - x[1]) * f, x[2] + (y[2] - x[2]) * f])
  return [o[0], o[1], o[2], a[3] + (b[3] - a[3]) * f]
}
const css = (c: RGBA, alpha: number = c[3]) => `rgba(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)}, ${Math.max(0, Math.min(1, alpha))})`

/* ---------------- tekening ---------------- */

/** Tekent stand [k] (0 = plus, 1 = vinkje) op [ctx]; [size] in CSS-px. */
export function drawLibrary(ctx: CanvasRenderingContext2D, size: number, k: number, p: Pal): void {
  const ink = rgba(p.ink), green = rgba(p.green), bg = rgba(p.bg)
  const onBadge: RGBA = p.dark ? bg : [1, 1, 1, 1]
  const halo = lerp(bg, green, p.dark ? .28 : .16)
  const u = size / 24
  const seg = (a: number, b: number) => Math.min(1, Math.max(0, (k - a) / (b - a)))
  const ease = (x: number) => 1 - (1 - x) * (1 - x) * (1 - x)
  const circle = (color: string, r: number, x: number, y: number) => { if (r <= 0) return; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill() }
  const line = (color: string, x0: number, y0: number, x1: number, y1: number, w: number) => {
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke()
  }
  // zacht rondje achter de boeken (veert iets na)
  const hs = ease(seg(.35, .75)); const hb = hs + .06 * Math.sin(Math.PI * seg(.55, .9))
  if (hs > 0) circle(css(halo, hs), 11.2 * u * hb, 11.5 * u, 11.8 * u)
  // drie boeken: twee rechtop, één scheef (met een dun streepje op de rug)
  const bw = 3.2 * u; const inkC = css(ink)
  const book = (x0: number, y0: number, x1: number, y1: number) => line(inkC, x0 * u, y0 * u, x1 * u, y1 * u, bw)
  book(6.2, 7.2, 6.2, 17.2); book(10.4, 4.6, 10.4, 17.2); book(14.4, 7.4, 15.6, 16.0)
  const stripe = p.dark ? css(bg, .55) : 'rgba(255, 255, 255, 0.75)'
  line(stripe, 5.6 * u, 9.2 * u, 6.8 * u, 9.2 * u, .5 * u); line(stripe, 9.8 * u, 6.8 * u, 11.0 * u, 6.8 * u, .5 * u)
  line(stripe, 5.6 * u, 15.6 * u, 6.8 * u, 15.6 * u, .5 * u)
  // rondje rechtsonder: groen met + → (boogje) → donker met vinkje; even groter in het midden van de animatie
  const cx = 17.2 * u, cy = 17.4 * u; const pop = 1 + .14 * Math.sin(Math.PI * seg(.25, .6))
  const r = 4.9 * u * pop
  // groen → licht saliegroen (tussenstap) → kleur van de boeken
  const sage = lerp(green, bg, .55)
  const col = k < .45 ? lerp(green, sage, ease(seg(.08, .4))) : lerp(sage, ink, ease(seg(.45, .75)))
  // een dunne rand in de achtergrondkleur maakt het rondje los van de boeken
  circle(css(bg), r + .9 * u, cx, cy); circle(css(col), r, cx, cy)
  const arc = seg(.05, .5)
  if (arc > 0 && arc < 1) {
    const R = r + 2.2 * u; const start = -Math.PI / 2
    ctx.strokeStyle = css(ink, .35 * (1 - arc)); ctx.lineWidth = .8 * u; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.arc(cx, cy, R, start, start + (300 * ease(arc)) * Math.PI / 180); ctx.stroke()
  }
  // 5.9 (4.1, 4.2): plus en vinkje uit de gedeelde maat (MARK), even groot en dik als in de groene plusknop, in het midden
  const ms = MARK.size * pop; const sw = MARK.stroke
  const plus = 1 - seg(0, .3)
  if (plus > 0) {
    const a = ms / 2; const c = css(onBadge, plus)
    line(c, cx - a, cy, cx + a, cy, sw); line(c, cx, cy - a, cx, cy + a, sw)
  }
  const chk = ease(seg(.2, .55))
  if (chk > 0) {
    const [p0, p1, p2] = MARK_CHECK.map(([x, y]) => [cx + x * ms, cy + y * ms])
    const first = .35
    ctx.strokeStyle = css(onBadge); ctx.lineWidth = sw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.beginPath(); ctx.moveTo(p0[0], p0[1])
    if (chk <= first) { const f = chk / first; ctx.lineTo(p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f) }
    else { ctx.lineTo(p1[0], p1[1]); const f = (chk - first) / (1 - first); ctx.lineTo(p1[0] + (p2[0] - p1[0]) * f, p1[1] + (p2[1] - p1[1]) * f) }
    ctx.stroke()
  }
  // streepjes: alleen tijdens de animatie (springen naar buiten en verdwijnen)
  const burst = seg(.55, 1)
  if (burst > 0 && burst < 1) {
    const alpha = burst < .4 ? 1 : 1 - (burst - .4) / .6
    for (const deg of [-40, 0, 40, 80, 120]) {
      const rad = deg * Math.PI / 180; const dx = Math.cos(rad), dy = Math.sin(rad)
      const d0 = r + (1.6 + 2.2 * ease(burst)) * u; const d1 = d0 + 1.9 * u
      line(css(green, alpha), cx + dx * d0, cy + dy * d0, cx + dx * d1, cy + dy * d1, .9 * u)
    }
  }
}

/** Voor de tests: de stand van de laatst getekende knop (0–1). */
export const LibraryDebug: { last: number | null } = { last: null }

const SIZE = 40
/** Ruimte rond de tekening: Compose knipt een Canvas niet af, dus boogje en streepjes mogen buiten de 40 vallen. */
const PAD = 8

/**
 * De knop zelf: tikvlak 48, tekening 40. Niet in Habits: knop (aria-label [addLabel], data-testid "boek-plus").
 * In Habits: alleen een teken (role img, [presentLabel], data-testid "boek-vinkje"), niet aan te tikken.
 */
export function LibraryToggle({ inLibrary, addLabel, presentLabel, onAdd }: { inLibrary: boolean; addLabel: string; presentLabel: string; onAdd: () => void }) {
  const p = usePal()
  const t = useRef(inLibrary ? 1 : 0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const raf = useRef(0)
  const draw = () => {
    const el = canvas.current; if (!el) return
    const dpr = Math.max(1, window.devicePixelRatio || 1); const px = Math.round((SIZE + 2 * PAD) * dpr)
    if (el.width !== px) { el.width = px; el.height = px }
    const ctx = el.getContext('2d'); if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, SIZE + 2 * PAD, SIZE + 2 * PAD)
    ctx.translate(PAD, PAD); drawLibrary(ctx, SIZE, t.current, p)
    el.parentElement?.setAttribute('data-k', t.current.toFixed(3)); LibraryDebug.last = t.current
  }
  useEffect(() => {
    cancelAnimationFrame(raf.current); raf.current = 0
    if (!inLibrary) { t.current = 0; draw(); return }
    if (t.current >= 1) { draw(); return }
    if (reducedMotion()) { t.current = 1; draw(); return }
    // lineair van de huidige stand naar 1 in LIB_ANIM_MS
    const from = t.current; const start = performance.now()
    const step = (now: number) => {
      t.current = Math.min(1, from + (now - start) / LIB_ANIM_MS * (1 - from)); draw()
      raf.current = t.current < 1 ? requestAnimationFrame(step) : 0
    }
    draw(); raf.current = requestAnimationFrame(step)
    return () => { cancelAnimationFrame(raf.current); raf.current = 0; t.current = 1 }
  }, [inLibrary])
  useEffect(() => { draw() }, [p])                                   // thema gewisseld: opnieuw tekenen
  const tap = () => { if (!inLibrary) onAdd() }
  return (
    <div role={inLibrary ? 'img' : 'button'} tabIndex={inLibrary ? undefined : 0} aria-label={inLibrary ? presentLabel : addLabel}
      data-testid={inLibrary ? 'boek-vinkje' : 'boek-plus'} onClick={inLibrary ? undefined : tap}
      onKeyDown={inLibrary ? undefined : e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap() } }}
      style={{ width: 48, height: 48, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto',
        cursor: inLibrary ? 'default' : 'pointer', WebkitTapHighlightColor: 'transparent' }}>
      <span data-testid="boek-anim" aria-hidden="true" style={{ width: SIZE, height: SIZE, position: 'relative', display: 'block', flex: '0 0 auto' }}>
        <canvas ref={canvas} style={{ position: 'absolute', left: -PAD, top: -PAD, width: SIZE + 2 * PAD, height: SIZE + 2 * PAD, display: 'block', pointerEvents: 'none' }} />
      </span>
    </div>
  )
}

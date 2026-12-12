/**
 * 11 dec: achtergrondafbeelding achter de hele app, alleen zolang "Leef vandaag als" aan staat voor een persoon met een beeld:
 * een bekende persoon toont het beeld van het huidige dagdeel, een eigen persoon zijn eigen foto. Twee gestapelde lagen: de nieuwe
 * laag vervaagt in 2,5 s over de oude (zonder flits); bij "Verminder beweging" wisselt hij meteen.
 * De zichtbaarheid (instelling "Achtergrondafbeelding") werkt alleen op deze laag, nooit op de inhoud.
 */
import type { JSX } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import { today } from '../core/dates'
import { famousImages, pickVariant, slotAt } from '../core/backgrounds'
import { Photos } from '../core/photos'
import type { Pal } from '../core/colors'
import type { Person } from '../core/model'
import { alpha, reducedMotion } from './theme'

export const BG_FADE_MS = 2500

/** "HH:mm" nu (lokale tijd). */
function nowHm(): string { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }

/** Het dagdeel, één keer per minuut bijgewerkt zolang de app zichtbaar is. */
export function useSlot(): number {
  const [slot, setSlot] = useState(() => slotAt(nowHm()))
  useEffect(() => {
    let t: ReturnType<typeof setInterval> | null = null
    const tick = () => setSlot(slotAt(nowHm()))
    const start = () => { if (t == null) t = setInterval(tick, 60_000) }
    const stop = () => { if (t != null) { clearInterval(t); t = null } }
    const vis = () => { if (document.visibilityState === 'visible') { tick(); start() } else stop() }
    vis(); document.addEventListener('visibilitychange', vis)
    return () => { stop(); document.removeEventListener('visibilitychange', vis) }
  }, [])
  return slot
}

/** Schermmaat (voor telefoon- of tabletvariant). */
function useScreen(): [number, number] {
  const [s, setS] = useState<[number, number]>(() => [window.innerWidth, window.innerHeight])
  useEffect(() => { const on = () => setS([window.innerWidth, window.innerHeight]); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on) }, [])
  return s
}

/** Beeld voor deze persoon nu (bekend: dagdeel; eigen: foto), of null. */
export function personBg(p: Person | null, slot: number, w: number, h: number): string | null {
  if (p == null) return null
  const fam = famousImages(p.key)
  if (fam != null) return pickVariant(fam[slot] ?? null, w, h)
  return Photos.url(p.id)
}

/** De bron van de achtergrond nu (of null als er geen is). */
export function useBgSource(): string | null {
  const db = AppStore.db; void Ui.clock
  const slot = useSlot(); const [w, h] = useScreen()
  return personBg(db.overridePerson(today()), slot, w, h)
}

/** Kaarten en balkjes met [pct] % doorzichtigheid (alleen de vlakken, nooit de inhoud). */
export function cardVars(p: Pal, pct: number): JSX.CSSProperties {
  const a = Math.max(0, Math.min(1, 1 - pct / 100))
  return {
    '--surface': alpha(p.surface, a), '--date-bg': alpha(p.dateBg, a), '--bar-bg': alpha(p.bg, a),
    '--seg-bg': alpha(p.dark ? '#2C2721' : '#F8F3EA', a),
  } as unknown as JSX.CSSProperties
}

interface Layer { id: number; src: string; shown: boolean }
let seq = 0

/** De vaste laag achter alles. [src] null = vervaagt weg. */
export function BgLayer({ src }: { src: string | null }) {
  const [layers, setLayers] = useState<Layer[]>([])
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => {
    const later = (f: () => void, ms: number) => { timers.current.push(setTimeout(f, ms)) }
    const fast = reducedMotion()
    if (src == null) {
      setLayers(l => l.map(x => ({ ...x, shown: false })))
      later(() => setLayers(l => l.filter(x => x.shown)), fast ? 0 : BG_FADE_MS + 50)
      return
    }
    const id = ++seq; const img = new Image()
    img.onload = () => {
      setLayers(l => [...l.filter(x => x.shown).slice(-1), { id, src, shown: fast }])
      if (!fast) requestAnimationFrame(() => requestAnimationFrame(() => setLayers(l => l.map(x => (x.id === id ? { ...x, shown: true } : x)))))
      later(() => setLayers(l => l.filter(x => x.id >= id)), fast ? 0 : BG_FADE_MS + 50)          // daarna alleen de nieuwe (of nog nieuwere)
    }
    img.src = src
  }, [src])
  const pct = AppStore.db.settings.bgImage
  // zolang er een laag staat, is de pagina zelf doorzichtig (anders bedekt hij de laag, ook tijdens het wegvagen)
  const any = layers.length > 0
  useEffect(() => { document.documentElement.classList.toggle('has-bg', any) }, [any])
  if (!any) return null
  return (
    <div class="app-bg" aria-hidden="true" style={{ opacity: pct / 100 }} data-testid="achtergrond">
      {layers.map(x => <img key={x.id} src={x.src} alt="" class={x.shown ? 'on' : undefined} />)}
    </div>
  )
}

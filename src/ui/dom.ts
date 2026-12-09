/*
 * DOM-hulpjes: scrollen van het hoofdscherm (Ui.scroll / Ui.viewport), velden boven het toetsenbord houden, trillen en geluid
 * (Feedback uit Reminders.kt), eenmalige uitleg (DeviceHints uit Menus.kt) en de systeemkiezers voor tijd en datum.
 */
import { Ui, AppStore } from '../state'
import { HM_RE } from '../core/dates'

/* ---------------- scrollen ---------------- */

/** Het scrollende element van het hoofdscherm: de pagina zelf. */
export function scroller(): HTMLElement { return (document.scrollingElement ?? document.documentElement) as HTMLElement }

/** Zichtbaar deel van het scherm (boven het toetsenbord), in schermcoördinaten. */
export function viewportRect(): DOMRect {
  const vv = window.visualViewport
  return vv ? new DOMRect(0, vv.offsetTop, vv.width, vv.height) : new DOMRect(0, 0, window.innerWidth, window.innerHeight)
}

/** Eenmalig: Ui.scroll en Ui.viewport invullen en bijhouden (ook als het toetsenbord opent of sluit). */
export function startViewport(): void {
  Ui.scroll = scroller()
  const upd = () => { Ui.viewport = viewportRect() }
  upd()
  window.addEventListener('resize', upd)
  window.visualViewport?.addEventListener('resize', upd)
  window.visualViewport?.addEventListener('scroll', upd)
}

/** Naar boven (bijv. bij een bewerkpagina of na een reset). */
export function scrollToTop(smooth: boolean = false): void { window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' }) }
/** Scrol het hoofdscherm [dy] pixels (positief = omlaag). */
export function scrollByPx(dy: number, smooth: boolean = true): void { window.scrollBy({ top: dy, behavior: smooth ? 'smooth' : 'auto' }) }

/** Zet [el] bovenaan het zichtbare deel (met [margin] ruimte erboven), zoals scrollToTopOnFocus in Ui.kt. */
export function scrollElementToTop(el: Element, margin: number = 8): void {
  const top = el.getBoundingClientRect().top; const vp = viewportRect()
  const delta = top - vp.top - margin
  if (Math.abs(delta) > 1) scrollByPx(delta)
}
/** Houd [el] plus [below] ruimte eronder in beeld boven het toetsenbord (aboveKeyboard in Ui.kt). */
export function bringIntoView(el: Element, below: number = 88): void {
  const r = el.getBoundingClientRect(); const vp = viewportRect()
  const bottom = r.bottom + below, top = r.top
  if (bottom > vp.bottom) scrollByPx(Math.min(bottom - vp.bottom, top - vp.top - 8))
  else if (top < vp.top) scrollByPx(top - vp.top - 8)
}

/**
 * Focus-handlers voor tekstvelden. Het toetsenbord opent pas na de focus: daarom nog een keer na het verkleinen van het venster.
 *  - "top": het veld schuift naar de bovenkant (zoekvelden: ruimte voor de resultaten eronder);
 *  - "keyboard": het veld (plus knoppen eronder) blijft boven het toetsenbord.
 */
export function focusScroll(mode: 'top' | 'keyboard' | 'none', el: HTMLElement, margin: number = mode === 'top' ? 8 : 88): void {
  if (mode === 'none') return
  const run = () => { if (document.activeElement && el.contains(document.activeElement)) { if (mode === 'top') scrollElementToTop(el, margin); else bringIntoView(el, margin) } }
  setTimeout(run, 60)
  const vv = window.visualViewport
  if (vv) { const once = () => { vv.removeEventListener('resize', once); setTimeout(run, 40) }; vv.addEventListener('resize', once); setTimeout(() => vv.removeEventListener('resize', once), 1000) }
}

/** Scrollen vergrendelen terwijl een laag of menu open staat (de positie blijft bewaard). */
let locks = 0
export function lockScroll(on: boolean): void {
  locks = Math.max(0, locks + (on ? 1 : -1))
  document.documentElement.classList.toggle('lock', locks > 0)
}

/* ---------------- gebaren ---------------- */

/** Gedeelde stand van gebaren: een sleep (ReorderColumn) blokkeert vegen en scrollen. */
export const Gesture = { dragging: false, swiping: false }
let touchGuard = false
/** Eenmalig: tijdens een sleep scrolt de pagina niet mee met de vinger (touchmove niet passief). */
export function installTouchGuard(): void {
  if (touchGuard || typeof window === 'undefined') return; touchGuard = true
  window.addEventListener('touchmove', e => { if (Gesture.dragging && e.cancelable) e.preventDefault() }, { passive: false })
}
/** Na een sleep of veeg: de klik die de browser daarna nog stuurt, negeren. */
export function swallowNextClick(): void {
  // Alleen de klik die bij deze beweging hoort: na een vingerveeg stuurt de browser vaak géén klik,
  // dus een nieuwe aanraking zet de valstrik meteen uit (anders zou de volgende echte tik verloren gaan).
  const h = (e: Event) => { e.stopPropagation(); e.preventDefault(); off() }
  const off = () => { window.removeEventListener('click', h, { capture: true }); window.removeEventListener('pointerdown', off, { capture: true }); clearTimeout(t) }
  window.addEventListener('click', h, { capture: true })
  window.addEventListener('pointerdown', off, { capture: true })
  const t = setTimeout(off, 350)
}
/** Afstand voordat een beweging telt (touchSlop van Android ≈ 8dp). */
export const SLOP = 8
/** Lang indrukken (ViewConfiguration). */
export const LONG_PRESS_MS = 400

/* ---------------- Feedback ---------------- */

let audio: AudioContext | null = null
export const Feedback = {
  /** Korte trilling (bevestiging). */
  haptic(): void { try { navigator.vibrate?.(12) } catch { /* niet ondersteund */ } },
  /** Zacht pengeluid bij afvinken (uit te zetten in Instellingen; niet tijdens pauze). Getekend met Web Audio. */
  pencil(): void {
    const s = AppStore.dbRaw.settings; if (!s.sound || s.paused) return
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return
      audio = audio ?? new Ctx(); const ac = audio
      if (ac.state === 'suspended') void ac.resume()
      const dur = 0.16, n = Math.floor(ac.sampleRate * dur)
      const buf = ac.createBuffer(1, n, ac.sampleRate); const d = buf.getChannelData(0)
      for (let i = 0; i < n; i++) { const t = i / n; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * t) * (0.6 + 0.4 * Math.sin(t * 60)) }
      const src = ac.createBufferSource(); src.buffer = buf
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.8
      const g = ac.createGain(); g.gain.value = 0.25
      src.connect(bp).connect(g).connect(ac.destination); src.start()
    } catch { /* geen geluid */ }
  },
}

/* ---------------- DeviceHints ---------------- */

const HINTS = 'crosshabit-device-ui'
function hints(): Record<string, unknown> { try { return JSON.parse(localStorage.getItem(HINTS) ?? '{}') ?? {} } catch { return {} } }
function saveHints(h: Record<string, unknown>): void { try { localStorage.setItem(HINTS, JSON.stringify(h)) } catch { /* privémodus */ } }
/** Uitleg die alleen de eerste keren verschijnt; de teller staat op het toestel, los van de gegevens (niet in export). */
export const DeviceHints = {
  /** Telt deze opening mee en zegt of de uitleg nog getoond mag worden (de eerste [times] keer). Roep eenmalig per opening aan. */
  firstOpenings(key: string, times: number = 5): boolean {
    const h = hints(); const n = typeof h[key] === 'number' ? h[key] as number : 0
    if (n < times) { h[key] = n + 1; saveHints(h) }
    return n < times
  },
  /** Alleen op de eerste [days] verschillende dagen dat het scherm geopend wordt. */
  firstDays(key: string, days: number = 5): boolean {
    const h = hints(); const seen = Array.isArray(h[key]) ? (h[key] as string[]) : []
    const d = new Date(); const t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (!seen.includes(t) && seen.length < days) { seen.push(t); h[key] = seen; saveHints(h) }
    return seen.includes(t)
  },
}

/* ---------------- tijd- en datumkiezer ---------------- */

type PickAsk = { kind: 'time' | 'date'; value: string; onPick: (v: string) => void }
/** Kiezer die getoond moet worden als de browser geen eigen kiezer kan openen (zie PickerHost in app.tsx). */
export const pickerFallback: { ask: ((a: PickAsk | null) => void) | null } = { ask: null }

/**
 * iPhone, iPad en Safari op de Mac: showPicker() bestaat daar wel, maar opent bij een onzichtbaar veld vaak niets
 * (of Safari heeft voor tijden geen kiezer). Daar altijd het eigen venster van de app gebruiken.
 */
export function appleWebKit(): boolean {
  const ua = navigator.userAgent
  if (/iPad|iPhone|iPod/.test(ua)) return true
  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true          // iPad met desktopweergave
  return /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|Android/.test(ua)
}

function nativePicker(kind: 'time' | 'date', value: string, onPick: (v: string) => void): boolean {
  if (appleWebKit()) return false
  const inp = document.createElement('input')
  inp.type = kind; inp.value = value; inp.className = 'hidden-picker'; inp.tabIndex = -1
  if (!('showPicker' in inp)) return false
  document.body.appendChild(inp)
  let done = false
  const finish = () => { if (done) return; done = true; setTimeout(() => inp.remove(), 0) }
  inp.addEventListener('change', () => { if (inp.value) onPick(inp.value); finish() })
  inp.addEventListener('blur', () => setTimeout(finish, 500))
  try { inp.showPicker(); return true } catch { inp.remove(); return false }
}

/** Tijdkiezer (24-uurs): start bij [initial] of 09:00; [onPick] krijgt "HH:mm". Aanroepen vanuit een tik. */
export function pickTime(initial: string | null | undefined, onPick: (hm: string) => void): void {
  const v = initial != null && HM_RE.test(initial) ? initial : '09:00'
  if (nativePicker('time', v, onPick)) return
  pickerFallback.ask?.({ kind: 'time', value: v, onPick })
}
/** Datumkiezer: [initial] = "yyyy-MM-dd"; [onPick] krijgt dezelfde vorm. */
export function pickDate(initial: string, onPick: (key: string) => void): void {
  if (nativePicker('date', initial, onPick)) return
  pickerFallback.ask?.({ kind: 'date', value: initial, onPick })
}

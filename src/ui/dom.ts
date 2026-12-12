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

/** 5.9: hoogte van de veilige zone bovenin (statusbalk, cameragat), gemeten met een onzichtbaar element. */
let safeTopPx: number | null = null
export function safeTop(): number {
  if (safeTopPx != null) return safeTopPx
  try {
    const d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;width:0;visibility:hidden;height:env(safe-area-inset-top,0px)'
    document.body.appendChild(d); safeTopPx = d.getBoundingClientRect().height; d.remove()
  } catch { safeTopPx = 0 }
  return safeTopPx
}

/** Zet [el] bovenaan het zichtbare deel (met [margin] ruimte erboven, onder de veilige zone), zoals scrollToTopOnFocus in Ui.kt. */
export function scrollElementToTop(el: Element, margin: number = 8): void {
  const top = el.getBoundingClientRect().top; const vp = viewportRect()
  const delta = top - vp.top - Math.max(0, safeTop() - vp.top) - margin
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
/** Lang indrukken om te slepen (G, 11 dec: korter, 300 ms; met de muis start slepen al bij een verticale beweging). */
export const LONG_PRESS_MS = 300

/* ---------------- Feedback ---------------- */

let audio: AudioContext | null = null
export const Feedback = {
  /** Briefing 17: afvinken in Dag en Maand: trilling en, bij afvinken (niet bij terugdraaien), hetzelfde geluid met dezelfde schakelaar. */
  tick(nowDone: boolean): void { Feedback.haptic(); if (nowDone) Feedback.pencil() },
  /** Korte trilling (bevestiging). */
  haptic(): void { try { navigator.vibrate?.(12) } catch { /* niet ondersteund */ } },
  /** Zacht pengeluid bij afvinken (uit te zetten in Instellingen; niet tijdens pauze). Getekend met Web Audio. */
  /** [test]: de knop "Test geluid" speelt ook tijdens Pauze. */
  pencil(test: boolean = false): void {
    const s = AppStore.dbRaw.settings; if (!s.sound || (s.paused && !test)) return
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return
      audio = audio ?? new Ctx(); const ac = audio
      if (ac.state === 'suspended') void ac.resume()
      penStroke(ac, ac.currentTime + 0.01)
    } catch { /* geen geluid */ }
  },
}

/**
 * Penstreek op papier: roze ruis (zachter dan witte) met korrel van de papiervezels, gefilterd tot het schuren van een
 * penpunt (ca. 1–6 kHz), met een toonhoogte die licht oploopt terwijl de streek versnelt. Zacht in- en uitfaden, zodat er
 * geen klik te horen is. Los gehouden van Feedback zodat het ook in een OfflineAudioContext te maken is (beluisteren/testen).
 */
export function penStroke(ac: BaseAudioContext, at: number, volume = 0.22): void {
  const dur = 0.3, sr = ac.sampleRate, n = Math.floor(sr * dur)
  const buf = ac.createBuffer(1, n, sr); const d = buf.getChannelData(0)
  let b0 = 0, b1 = 0, b2 = 0, grain = 1, target = 1
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1
    b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913
    const pink = (b0 + b1 + b2 + w * 0.1848) * 0.2
    if (i % Math.floor(sr / 180) === 0) target = 0.55 + Math.random() * 0.9      // vezels: ~180 korrels per seconde
    grain += (target - grain) * 0.004
    d[i] = pink * grain
  }
  const src = ac.createBufferSource(); src.buffer = buf
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900; hp.Q.value = 0.5
  const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9
  bp.frequency.setValueAtTime(2300, at); bp.frequency.linearRampToValueAtTime(3600, at + dur * 0.8)
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(volume, at + 0.03)                           // zachte aanzet van de pen
  g.gain.setValueAtTime(volume, at + dur * 0.55)
  g.gain.linearRampToValueAtTime(volume * 0.7, at + dur * 0.75)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)                            // pen loskomen, zonder klik
  src.connect(hp).connect(bp).connect(lp).connect(g).connect(ac.destination)
  src.start(at); src.stop(at + dur + 0.02)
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

type PickAsk = { kind: 'time' | 'date'; value: string; onPick: (v: string) => void; anchor?: DOMRect | null }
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

/** Tijdkiezer (24-uurs): start bij [initial] of 09:00; [onPick] krijgt "HH:mm". Aanroepen vanuit een tik. */
export function pickTime(initial: string | null | undefined, onPick: (hm: string) => void): void {
  const v = initial != null && HM_RE.test(initial) ? initial : '09:00'
  // Altijd de eigen kiezer (uren en minuten): de tijdkiezer van de browser werkt niet overal (Firefox op de computer,
  // Vivaldi op Android, iPhone), en zo ziet hij er in elke browser hetzelfde uit.
  pickerFallback.ask?.({ kind: 'time', value: v, onPick })
}
/**
 * Datumkiezer: [initial] = "yyyy-MM-dd"; [onPick] krijgt dezelfde vorm.
 * 5.8 (punt 18): altijd de eigen kalender, die meteen opent op de plek van [anchor] (het aangetikte element).
 */
export function pickDate(initial: string, onPick: (key: string) => void, anchor?: Element | null): void {
  pickerFallback.ask?.({ kind: 'date', value: initial, onPick, anchor: anchor?.getBoundingClientRect() ?? null })
}

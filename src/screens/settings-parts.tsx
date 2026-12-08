/*
 * Onderdelen van Instellingen (ScreenSettings.kt): weergavekeuze, fontkaarten (5.6.1), waarschuwingsbord en de webversie van
 * exporteren/importeren (downloaden, delen, bestand kiezen).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import { tr, currentLang } from '../core/i18n'
import { SvgPaths, FitText, SUN, MOON, MONITOR, DayTokens, dayFontFamily, Muted } from '../ui'

/** Webversie van de app (er is geen i18n-sleutel voor; het nummer is in elke taal hetzelfde). */
export const WEB_VERSION = '5.6.2 (web)'

/*
 * Teksten die alleen de webapp nodig heeft en (nog) niet in de gedeelde catalogi staan.
 * TODO: als sleutels "share" en "follows_system_dark_mode" toevoegen aan src/i18n/*.json.
 */
const WEB_TEXT: Record<string, Record<string, string>> = {
  share: { nl: 'Delen', en: 'Share', de: 'Teilen', fr: 'Partager', es: 'Compartir' },
  follows_system: {
    nl: 'Volgt je apparaat: donker als de donkere modus aan staat, anders beige.',
    en: 'Follows your device: dark when dark mode is on, otherwise beige.',
    de: 'Folgt deinem Gerät: dunkel, wenn der Dunkelmodus an ist, sonst beige.',
    fr: 'Suit ton appareil : sombre quand le mode sombre est activé, sinon beige.',
    es: 'Sigue a tu dispositivo: oscuro si el modo oscuro está activado; si no, beige.',
  },
}
export function webText(key: string): string { const m = WEB_TEXT[key]; return m[currentLang()] ?? m.en }

/* ---------------- Weergave: Licht / Donker / Auto ---------------- */

/** Drie knoppen naast elkaar met icoon; de gekozen is gevuld. Eronder wat er gekozen is. */
export function ThemeChoice({ cur, onPick }: { cur: string; onPick: (v: string) => void }) {
  // waarde, korte naam, volledige naam, uitleg, icoon
  const opts: [string, string, string, string, readonly string[]][] = [
    ['light', tr('light'), tr('light'), tr('always_beige'), SUN],
    ['dark', tr('dark'), tr('dark'), tr('always_dark'), MOON],
    ['auto', tr('auto'), tr('automatic'), webText('follows_system'), MONITOR],
  ]
  const chosen = opts.find(o => o[0] === cur) ?? opts[2]
  return (
    <>
      <div role="radiogroup" aria-label={tr('appearance')} data-testid="weergave" style={{ display: 'flex', gap: 8, paddingTop: 4 }}>
        {opts.map(([v, short, full, , icon]) => {
          const sel = v === cur; const fg = sel ? 'var(--bg)' : 'var(--ink)'
          return (
            <button key={v} type="button" role="radio" aria-checked={sel} aria-label={full} onClick={() => onPick(v)}
              style={{ flex: '1 1 0', minWidth: 0, minHeight: 48, borderRadius: 24, background: sel ? 'var(--ink)' : 'transparent',
                boxShadow: `inset 0 0 0 1.5px ${sel ? 'var(--ink)' : 'var(--line)'}`, padding: '10px 8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <SvgPaths paths={icon} size={20} color={fg} stroke={1.8} />
              <span style={{ minWidth: 0, paddingLeft: 6, display: 'block' }}><FitText text={short} maxSp={15} minSp={10} color={fg} weight={600} /></span>
            </button>
          )
        })}
      </div>
      <Muted text={tr('selected_3') + chosen[2]} size={13} style={{ paddingTop: 8 }} />
      <Muted text={chosen[3]} size={12} />
    </>
  )
}

/* ---------------- 5.6.1: fontkaarten ---------------- */

const FONT_CARD_H = 66
let measureCtx: CanvasRenderingContext2D | null = null
function cssVar(name: string): string { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || 'sans-serif' }
function textWidth(text: string, px: number, family: string, weight: number = 400): number {
  try {
    measureCtx = measureCtx ?? document.createElement('canvas').getContext('2d')
    if (!measureCtx) return 0
    measureCtx.font = `${weight} ${px}px ${family}`
    return measureCtx.measureText(text).width
  } catch { return 0 }
}
/** CSS-lettertype als echte namen (canvas kent geen var()). */
function realFamily(font: string): string { return cssVar(font === 'standard' ? '--font' : '--font-hand') }
/** Groter lettertype past het eerst; anders 0,5 kleiner tot [min]. */
function fit(max: number, min: number, ok: (sp: number) => boolean): number { let sp = max; while (sp > min && !ok(sp)) sp -= 0.5; return Math.max(sp, min) }

/**
 * Twee gelijke kaarten naast elkaar: bovenaan het voorbeeldwoord in het lettertype en de grootte van Dag, daaronder de naam.
 * Vaste hoogte; Groot = groter woord, de kaart blijft even groot. De namen hebben in beide kaarten dezelfde grootte.
 */
export function FontCards({ cur, view, onPick }: { cur: string; view: string; onPick: (v: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0); const [fontsReady, setFontsReady] = useState(0)
  useLayoutEffect(() => { if (box.current) setW(box.current.clientWidth) }, [])
  useEffect(() => {
    const el = box.current; if (!el) return
    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el) }
    // Caveat kan later binnenkomen: dan opnieuw meten
    try { void document.fonts?.load(`26px ${realFamily('hand')}`).then(() => setFontsReady(n => n + 1)) } catch { /* geen FontFace-API */ }
    return () => ro?.disconnect()
  }, [])
  void fontsReady
  const fonts: [string, string][] = [['hand', tr('font_handwritten')], ['standard', tr('font_standard')]]
  const sample = tr('font_sample'); const name = DayTokens.of(view).nameSp
  const gap = 8, pad = 12
  const inner = Math.max(1, Math.floor((w - gap) / 2 - pad * 2))
  const fits = (text: string, sp: number, family: string, weight?: number) => w === 0 || textWidth(text, sp, family, weight) <= inner
  const labelSp = fit(13, 10, sp => fonts.every(([, l]) => fits(l, sp, realFamily('standard'), 600)))
  return (
    <div ref={box} role="radiogroup" aria-label={tr('day_planner_font')} data-testid="lettertype" style={{ display: 'flex', gap }}>
      {fonts.map(([value, label]) => {
        const sel = cur === value; const max = name * dayFontScale(value)
        const sampleSp = fit(max, max * 0.6, sp => fits(sample, sp, realFamily(value)))
        return (
          <button key={value} type="button" role="radio" aria-checked={sel} aria-label={label} data-testid={`lettertype-${value}`} onClick={() => onPick(value)}
            style={{ flex: '1 1 0', minWidth: 0, height: FONT_CARD_H, borderRadius: 12, background: 'var(--surface)', padding: `0 ${pad}px`,
              boxShadow: `inset 0 0 0 ${sel ? 2 : 1}px ${sel ? 'var(--acc)' : 'var(--line)'}`, display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'center' }}>
            <span style={{ height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'visible' }}>
              <span data-testid={`lettertype-voorbeeld-${value}`} aria-hidden="true"
                style={{ color: 'var(--ink)', fontSize: sampleSp, fontFamily: dayFontFamily(value), lineHeight: 1, whiteSpace: 'nowrap' }}>{sample}</span>
            </span>
            <span style={{ height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span data-testid={`lettertype-naam-${value}`} aria-hidden="true"
                style={{ color: sel ? 'var(--ink)' : 'var(--muted)', fontSize: labelSp, fontWeight: 600, lineHeight: 1, whiteSpace: 'nowrap' }}>{label}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
/** Standaard is kleiner dan handschrift bij dezelfde grootte (DayFonts.scale). */
export function dayFontScale(font: string): number { return font === 'standard' ? 0.76 : 1 }

/* ---------------- 5.6: geel waarschuwingsbord ---------------- */

/** Geel waarschuwingsbord met uitroepteken (vector, geen emoji). */
export function WarningSign({ size }: { size: number }) {
  const w = size, h = size
  const tri = `M${w * .5} ${h * .06}L${w * .97} ${h * .9}L${w * .03} ${h * .9}Z`
  return (
    <svg width={size} height={size} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={tr('warning')} style={{ display: 'block', overflow: 'visible' }}>
      <path d={tri} fill="#F2C230" stroke="#F2C230" stroke-width={w * .08} stroke-linejoin="round" />
      <path d={tri} fill="none" stroke="#6B5310" stroke-width={w * .025} stroke-linejoin="round" />
      <line x1={w * .5} y1={h * .34} x2={w * .5} y2={h * .62} stroke="#2A241C" stroke-width={w * .09} stroke-linecap="round" />
      <circle cx={w * .5} cy={h * .77} r={w * .055} fill="#2A241C" />
    </svg>
  )
}

/* ---------------- exporteren / importeren ---------------- */

function fileName(): string {
  const d = new Date(); const p = (n: number) => String(n).padStart(2, '0')
  return `crosshabit-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`
}
function exportFile(): File | null {
  try { return new File([AppStore.exportText()], fileName(), { type: 'application/json' }) } catch { return null }
}

/** Export als bestand downloaden (Blob + <a download>), hetzelfde JSON als de Android-app. */
export function downloadExport(): void {
  try {
    const blob = new Blob([AppStore.exportText()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = fileName(); a.style.display = 'none'
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    Ui.fb = tr('export_saved')
  } catch { Ui.fb = tr('saving_failed') }
}

/** Kan deze browser een bestand delen (Web Share met bestanden)? */
export function canShareFile(): boolean {
  try {
    const n = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
    if (typeof n.share !== 'function' || typeof n.canShare !== 'function') return false
    const f = new File(['{}'], 'x.json', { type: 'application/json' })
    return n.canShare({ files: [f] })
  } catch { return false }
}

/** Export delen (bijv. naar Drive, mail of de telefoon zelf). Annuleren = niets. */
export async function shareExport(): Promise<void> {
  const f = exportFile(); if (!f) { Ui.fb = tr('saving_failed'); return }
  try { await navigator.share({ files: [f], title: f.name }) }
  catch (e) { if ((e as { name?: string })?.name !== 'AbortError') downloadExport() }
}

/** Bestand kiezen en als tekst lezen. */
export function pickTextFile(onText: (text: string | null) => void): void {
  const input = document.createElement('input')
  input.type = 'file'; input.accept = 'application/json,text/plain,application/octet-stream,.json,.txt'; input.style.display = 'none'
  input.addEventListener('change', () => {
    const f = input.files?.[0]; input.remove()
    if (!f) return
    f.text().then(t => onText(t), () => onText(null))
  })
  input.addEventListener('cancel', () => input.remove())
  document.body.appendChild(input); input.click()
}

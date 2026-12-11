/*
 * Onderdelen van Instellingen (ScreenSettings.kt): waarschuwingsbord, schaal van het lettertype in Dag en de webversie van
 * exporteren/importeren (downloaden, delen, bestand kiezen). 5.9: weergave- en fontkeuze zijn pillen in settings.tsx.
 */
import { AppStore, Ui } from '../state'
import { tr } from '../core/i18n'
import { Calendar } from '../core/calendar'
import { today } from '../core/dates'

/** Webversie van de app (er is geen i18n-sleutel voor; het nummer is in elke taal hetzelfde). */
export const WEB_VERSION = '5.11 (web)'

export { webText } from '../ui/webtext'
import { webText } from '../ui/webtext'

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

/** Briefing 9: versleuteld = .crosshabit, anders .json; de personenexport heet crosshabit-personen-…. */
export function exportFileName(scope: 'full' | 'persons' = 'full', encrypted: boolean = false, d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `crosshabit${scope === 'persons' ? '-personen' : ''}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}${encrypted ? '.crosshabit' : '.json'}`
}
function fileName(): string { return exportFileName() }
/** Tekst als bestand downloaden (Blob + <a download>). true = gelukt. */
export function downloadText(text: string, name: string = fileName()): boolean {
  try {
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = name; a.style.display = 'none'
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return true
  } catch { return false }
}

/**
 * Export delen via het deelmenu van het toestel (bijv. Signal, mail, Drive), als bestand: eerst .json; mag dat niet (Chrome op
 * Android deelt geen JSON-bestanden), dan .txt met dezelfde inhoud (Importeren leest beide). Kan de browser geen bestanden delen
 * (Firefox op Android, Firefox op de computer), dan gaat de export naar het klembord, met een korte bevestiging. Annuleren = niets.
 * Het klembord wordt direct in de tik gevuld (geen await ervoor), anders weigert Firefox het.
 */
export async function shareExport(text: string, name: string = fileName()): Promise<'shared' | 'copied' | null> {
  const n = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  // zonder canShare weten we niet of bestanden mogen: dan niet gokken (Firefox op Android deed dan niets)
  const can = (d: ShareData) => { try { return typeof navigator.share === 'function' && typeof n.canShare === 'function' && n.canShare(d) } catch { return false } }
  const files = (type: string, nm: string): ShareData | null => { try { return { files: [new File([text], nm, { type })], title: nm } } catch { return null } }
  const txt = name.replace(/\.(json|crosshabit)$/, '.txt')
  const opts = name.endsWith('.crosshabit')
    ? [files('application/octet-stream', name), files('text/plain', txt)]
    : [files('application/json', name), files('text/plain', txt)]
  const data = opts.find((d): d is ShareData => d != null && can(d))
  if (!data) { return copyExport(text) ? 'copied' : null }
  try { await navigator.share(data); return 'shared' }
  catch (e) { if ((e as { name?: string })?.name !== 'AbortError') Ui.fb = webText('share_failed'); return null }
}

/** Export naar het klembord (Clipboard API, anders de oude manier met een verborgen tekstvak). */
function copyExport(text: string): boolean {
  const ok = () => { Ui.say(webText('share_copied') + ' ' + tr('export_backup_reminder'), 7000) }
  const old = (): boolean => {
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'
      document.body.appendChild(ta); ta.select(); const r = document.execCommand('copy'); ta.remove(); return r
    } catch { return false }
  }
  try {
    if (navigator.clipboard?.writeText) { navigator.clipboard.writeText(text).then(ok, () => { if (old()) ok(); else Ui.fb = webText('share_failed') }); return true }
  } catch { /* valt terug */ }
  if (old()) { ok(); return true }
  Ui.fb = webText('share_failed'); return false
}

/* ---------------- herinneringen als agendabestand ---------------- */

const CAL_KEY = 'crosshabit-agenda'
/** Laatste agendabestand op dit toestel: vingerafdruk en tijdstip (los van de app-gegevens, die blijven gelijk aan Android). */
export function lastCalendar(): { fp: string; at: number } | null {
  try { const v = JSON.parse(localStorage.getItem(CAL_KEY) ?? 'null'); return v && typeof v.fp === 'string' && typeof v.at === 'number' ? v : null } catch { return null }
}
/** Agendabestand maken (downloaden; de iPhone biedt dan zelf "Voeg toe aan Agenda" aan). */
export async function saveCalendar(): Promise<boolean> {
  const db = AppStore.db
  const text = Calendar.ics(db, today(), Date.now(), 'CrossHabit')
  const name = 'CrossHabit-herinneringen.ics'
  const done = () => {
    try { localStorage.setItem(CAL_KEY, JSON.stringify({ fp: Calendar.fingerprint(db), at: Date.now() })) } catch { /* privémodus */ }
    Ui.fb = webText('cal_saved'); return true
  }
  try {
    const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = name; a.style.display = 'none'
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return done()
  } catch { Ui.fb = tr('saving_failed'); return false }
}

/** Bestand kiezen en als tekst lezen. */
export function pickTextFile(onText: (text: string | null) => void): void {
  const input = document.createElement('input')
  input.type = 'file'; input.accept = 'application/json,text/plain,application/octet-stream,.json,.txt,.crosshabit'; input.style.display = 'none'
  input.addEventListener('change', () => {
    const f = input.files?.[0]; input.remove()
    if (!f) return
    f.text().then(t => onText(t), () => onText(null))
  })
  input.addEventListener('cancel', () => input.remove())
  document.body.appendChild(input); input.click()
}

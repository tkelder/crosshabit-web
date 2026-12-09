/*
 * Onderdelen van Instellingen (ScreenSettings.kt): weergavekeuze, fontkaarten (5.6.1), waarschuwingsbord en de webversie van
 * exporteren/importeren (downloaden, delen, bestand kiezen).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import { tr, currentLang } from '../core/i18n'
import { Calendar } from '../core/calendar'
import { today } from '../core/dates'
import { SvgPaths, FitText, SUN, MOON, MONITOR, DayTokens, dayFontFamily, Muted } from '../ui'

/** Webversie van de app (er is geen i18n-sleutel voor; het nummer is in elke taal hetzelfde). */
export const WEB_VERSION = '5.6.2 (web)'

/*
 * Teksten die alleen de webapp nodig heeft en (nog) niet in de gedeelde catalogi staan.
 * TODO: als sleutels "share" en "follows_system_dark_mode" toevoegen aan src/i18n/*.json.
 */
const WEB_TEXT: Record<string, Record<string, string>> = {
  share: { nl: 'Delen', en: 'Share', de: 'Teilen', fr: 'Partager', es: 'Compartir' },
  share_failed: {
    nl: 'Delen lukt niet in deze browser. Gebruik Exporteren.', en: "Sharing doesn't work in this browser. Use Export.",
    de: 'Teilen klappt in diesem Browser nicht. Nutze Exportieren.', fr: 'Le partage ne fonctionne pas dans ce navigateur. Utilise Exporter.',
    es: 'Compartir no funciona en este navegador. Usa Exportar.',
  },
  hours: { nl: 'Uren', en: 'Hours', de: 'Stunden', fr: 'Heures', es: 'Horas' },
  minutes: { nl: 'Minuten', en: 'Minutes', de: 'Minuten', fr: 'Minutes', es: 'Minutos' },
  cal_title: { nl: 'Herinneringen in je agenda', en: 'Reminders in your calendar', de: 'Erinnerungen im Kalender', fr: 'Rappels dans ton agenda', es: 'Recordatorios en tu calendario' },
  cal_intro: {
    nl: 'Een website kan geen meldingen sturen als hij dicht is. Zet je herinneringen daarom in je agenda: elke habit in Dag met een tijd wordt een terugkerende afspraak met een melding.',
    en: "A website can't send notifications while it's closed. So put your reminders in your calendar: every habit in Day with a time becomes a repeating event with an alert.",
    de: 'Eine Website kann keine Benachrichtigungen senden, wenn sie geschlossen ist. Leg deine Erinnerungen deshalb in deinen Kalender: Jedes Habit in Tag mit Uhrzeit wird ein wiederkehrender Termin mit Hinweis.',
    fr: "Un site web ne peut pas envoyer de notifications quand il est fermé. Mets donc tes rappels dans ton agenda : chaque habitude dans Jour avec une heure devient un événement récurrent avec une alerte.",
    es: 'Una web no puede enviar notificaciones cuando está cerrada. Por eso, pon tus recordatorios en tu calendario: cada hábito en Día con hora se convierte en un evento periódico con aviso.',
  },
  cal_count_one: { nl: '1 herinnering', en: '1 reminder', de: '1 Erinnerung', fr: '1 rappel', es: '1 recordatorio' },
  cal_count: { nl: '{0} herinneringen', en: '{0} reminders', de: '{0} Erinnerungen', fr: '{0} rappels', es: '{0} recordatorios' },
  cal_none: {
    nl: 'Nog geen habits met een tijd in Dag.', en: 'No habits with a time in Day yet.', de: 'Noch keine Habits mit Uhrzeit in Tag.',
    fr: "Pas encore d'habitudes avec une heure dans Jour.", es: 'Todavía no hay hábitos con hora en Día.',
  },
  cal_make: { nl: 'Agendabestand maken', en: 'Create calendar file', de: 'Kalenderdatei erstellen', fr: 'Créer le fichier agenda', es: 'Crear archivo de calendario' },
  cal_saved: { nl: 'Agendabestand gemaakt', en: 'Calendar file created', de: 'Kalenderdatei erstellt', fr: 'Fichier agenda créé', es: 'Archivo de calendario creado' },
  cal_last: { nl: 'Laatste agendabestand: {0}', en: 'Last calendar file: {0}', de: 'Letzte Kalenderdatei: {0}', fr: 'Dernier fichier agenda : {0}', es: 'Último archivo de calendario: {0}' },
  cal_changed: {
    nl: 'Je planning is gewijzigd sinds je laatste agendabestand. Maak een nieuw bestand en vervang de oude afspraken.',
    en: 'Your plan has changed since your last calendar file. Create a new file and replace the old events.',
    de: 'Deine Planung hat sich seit der letzten Kalenderdatei geändert. Erstelle eine neue Datei und ersetze die alten Termine.',
    fr: 'Ton planning a changé depuis ton dernier fichier agenda. Crée un nouveau fichier et remplace les anciens événements.',
    es: 'Tu planificación ha cambiado desde tu último archivo de calendario. Crea un archivo nuevo y sustituye los eventos antiguos.',
  },
  cal_removed: {
    nl: "Er staan geen herinneringen meer in je planning. Verwijder de agenda 'CrossHabit' om de oude afspraken weg te halen.",
    en: "There are no reminders in your plan anymore. Delete the calendar 'CrossHabit' to remove the old events.",
    de: "In deiner Planung gibt es keine Erinnerungen mehr. Lösche den Kalender 'CrossHabit', um die alten Termine zu entfernen.",
    fr: "Ton planning ne contient plus de rappels. Supprime l'agenda « CrossHabit » pour retirer les anciens événements.",
    es: "Ya no hay recordatorios en tu planificación. Elimina el calendario 'CrossHabit' para quitar los eventos antiguos.",
  },
  cal_how: { nl: 'Wijzigen of verwijderen', en: 'Changing or removing', de: 'Ändern oder entfernen', fr: 'Modifier ou supprimer', es: 'Cambiar o eliminar' },
  cal_how_text: {
    nl: "Een agenda kan afspraken uit een bestand niet zelf bijwerken of weghalen. Zo houd je het netjes:\n\n1. Maak in je agenda een aparte agenda 'CrossHabit' en zet de afspraken bij het toevoegen daarin.\n2. Iets gewijzigd? Verwijder de agenda 'CrossHabit' (dan zijn alle oude afspraken weg), maak hem opnieuw aan en voeg het nieuwe bestand toe.\n3. Geen herinneringen meer? Verwijder alleen de agenda 'CrossHabit'.\n\niPhone: open het bestand en kies bij toevoegen de agenda 'CrossHabit'. Agenda's maak en verwijder je in de Agenda-app onder 'Agenda's'.\nGoogle Agenda: importeren gaat via calendar.google.com › Instellingen › Importeren en exporteren; kies daar de agenda 'CrossHabit'.",
    en: "A calendar can't update or remove events from a file by itself. Keep it tidy like this:\n\n1. Create a separate calendar 'CrossHabit' and put the events in it when adding them.\n2. Something changed? Delete the calendar 'CrossHabit' (all old events go with it), create it again and add the new file.\n3. No more reminders? Just delete the calendar 'CrossHabit'.\n\niPhone: open the file and choose the calendar 'CrossHabit' when adding. You create and delete calendars in the Calendar app under 'Calendars'.\nGoogle Calendar: import via calendar.google.com › Settings › Import & export and choose the calendar 'CrossHabit'.",
    de: "Ein Kalender kann Termine aus einer Datei nicht selbst ändern oder entfernen. So bleibt es ordentlich:\n\n1. Lege einen eigenen Kalender 'CrossHabit' an und füge die Termine dort hinzu.\n2. Etwas geändert? Lösche den Kalender 'CrossHabit' (alle alten Termine verschwinden), lege ihn neu an und füge die neue Datei hinzu.\n3. Keine Erinnerungen mehr? Lösche einfach den Kalender 'CrossHabit'.\n\niPhone: Öffne die Datei und wähle beim Hinzufügen den Kalender 'CrossHabit'. Kalender legst du in der Kalender-App unter 'Kalender' an oder löschst sie dort.\nGoogle Kalender: Importieren über calendar.google.com › Einstellungen › Importieren & exportieren; wähle dort den Kalender 'CrossHabit'.",
    fr: "Un agenda ne peut pas modifier ni supprimer lui-même les événements d'un fichier. Pour rester organisé :\n\n1. Crée un agenda séparé « CrossHabit » et ajoute-y les événements.\n2. Quelque chose a changé ? Supprime l'agenda « CrossHabit » (tous les anciens événements disparaissent), recrée-le et ajoute le nouveau fichier.\n3. Plus de rappels ? Supprime simplement l'agenda « CrossHabit ».\n\niPhone : ouvre le fichier et choisis l'agenda « CrossHabit » lors de l'ajout. Les agendas se créent et se suppriment dans l'app Calendrier, sous « Calendriers ».\nGoogle Agenda : importe via calendar.google.com › Paramètres › Importer et exporter, puis choisis l'agenda « CrossHabit ».",
    es: "Un calendario no puede actualizar ni eliminar por sí solo los eventos de un archivo. Para mantenerlo ordenado:\n\n1. Crea un calendario aparte 'CrossHabit' y añade ahí los eventos.\n2. ¿Algo ha cambiado? Elimina el calendario 'CrossHabit' (se van todos los eventos antiguos), créalo de nuevo y añade el archivo nuevo.\n3. ¿Ya no quieres recordatorios? Elimina solo el calendario 'CrossHabit'.\n\niPhone: abre el archivo y elige el calendario 'CrossHabit' al añadirlo. Los calendarios se crean y eliminan en la app Calendario, en 'Calendarios'.\nGoogle Calendar: importa desde calendar.google.com › Configuración › Importar y exportar y elige el calendario 'CrossHabit'.",
  },
  follows_system: {
    nl: 'Volgt je apparaat: donker als de donkere modus aan staat, anders beige.',
    en: 'Follows your device: dark when dark mode is on, otherwise beige.',
    de: 'Folgt deinem Gerät: dunkel, wenn der Dunkelmodus an ist, sonst beige.',
    fr: 'Suit ton appareil : sombre quand le mode sombre est activé, sinon beige.',
    es: 'Sigue a tu dispositivo: oscuro si el modo oscuro está activado; si no, beige.',
  },
}
export function webText(key: string, ...args: (string | number)[]): string {
  const m = WEB_TEXT[key]; let t = m[currentLang()] ?? m.en
  args.forEach((a, i) => { t = t.replace(`{${i}}`, String(a)) })
  return t
}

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

/** Heeft deze browser een deelmenu (Web Share)? Zo niet, dan geen knop "Delen" (anders doet hij hetzelfde als Exporteren). */
export function canShareFile(): boolean {
  try { return typeof navigator.share === 'function' } catch { return false }
}

/**
 * Export delen via het deelmenu van het toestel (bijv. Signal, mail, Drive). Nooit stilletjes downloaden: dat is Exporteren.
 * Volgorde: als .json-bestand; mag dat niet (Chrome op Android deelt geen JSON-bestanden), als .txt-bestand met dezelfde
 * inhoud (Importeren leest beide); kan ook dat niet, dan de tekst zelf. Annuleren = niets.
 */
export async function shareExport(): Promise<void> {
  const text = AppStore.exportText(); const name = fileName()
  const n = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  const can = (d: ShareData) => { try { return typeof n.canShare !== 'function' || n.canShare(d) } catch { return false } }
  const files = (type: string, nm: string): ShareData | null => { try { return { files: [new File([text], nm, { type })], title: nm } } catch { return null } }
  const options = [files('application/json', name), files('text/plain', name.replace(/\.json$/, '.txt')), { title: name, text }]
  const data = options.find((d): d is ShareData => d != null && can(d))
  if (!data) { Ui.fb = webText('share_failed'); return }
  try { await navigator.share(data) }
  catch (e) { if ((e as { name?: string })?.name !== 'AbortError') Ui.fb = webText('share_failed') }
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
  input.type = 'file'; input.accept = 'application/json,text/plain,application/octet-stream,.json,.txt'; input.style.display = 'none'
  input.addEventListener('change', () => {
    const f = input.files?.[0]; input.remove()
    if (!f) return
    f.text().then(t => onText(t), () => onText(null))
  })
  input.addEventListener('cancel', () => input.remove())
  document.body.appendChild(input); input.click()
}

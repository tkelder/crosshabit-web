/*
 * Alle lijnicoontjes van de app als SVG-paden in een 24-raster (uit Ui.kt, Menus.kt, Speech.kt, Tasks.kt, ScreenPeople.kt,
 * ScreenSettings.kt). Tekenen met <SvgPaths paths={GEAR} size={24} color="var(--ink)" />: lijnen, ronde uiteinden, geen vulling.
 */
const FACE = 'M12 3a9 9 0 1 0 0.01 0zM9 10h.01M15 10h.01'
/** Blij gezichtje (de smiley van de icoonkiezer). */
export const FACE_HIGH = [FACE, 'M8 14.2c1 1.6 2.4 2.4 4 2.4s3-.8 4-2.4']
/** Vinkje. */
export const CHECK = ['M6 12.5l4 4L18 8']
/** Klokje met een plusje rechtsonder ("Tijd toevoegen"). */
export const CLOCK_PLUS = ['M18 11A8 8 0 1 0 11 19', 'M10 6.5V10.5l2.8 1.8', 'M18.5 14.5v6M15.5 17.5h6']
/** Map-icoon: alleen bij mappen, nooit bij categorieën. */
export const FOLDER = ['M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z']
/** Map met plusje: "Nieuwe map". */
export const FOLDER_PLUS = [...FOLDER, 'M12 10.5v5M9.5 13h5']
/** Persoon met plusje (Tabler user-plus): "Nieuwe persoon toevoegen". */
export const USER_PLUS = ['M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0', 'M16 19h6', 'M19 16v6', 'M6 21v-2a4 4 0 0 1 4 -4h4']
/** Sorteren: drie streepjes, steeds korter. */
export const SORT = ['M4 7h16', 'M4 12h11', 'M4 17h6']
export const CHEVRON_DOWN = ['M6 9l6 6l6-6']
/** Trechter: categoriefilter. */
export const FILTER = ['M4 5h16l-6 7.5V18l-4 2v-7.5z']
/** Tandwiel: Instellingen. */
export const GEAR = ['M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6z',
  'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33a1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z']
/** Microfoon (Speech.kt): capsule, boog en voetje. */
export const MIC = ['M12 3.5a2.75 2.75 0 0 0-2.75 2.75v5.5a2.75 2.75 0 0 0 5.5 0v-5.5A2.75 2.75 0 0 0 12 3.5z', 'M6 11.5a6 6 0 0 0 12 0', 'M12 17.5V20.5M9 20.5h6']
/** Vergrootglas (ScreenPeople.kt). */
export const SEARCH_ICON = ['M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z', 'M15.3 15.3L20 20']
/** Prullenbak, archief en terughalen uit het archief (Tasks.kt). */
export const TRASH = ['M4.5 7h15', 'M9.5 7V4.5h5V7', 'M6.5 7l.9 12.2a1.5 1.5 0 0 0 1.5 1.3h6.2a1.5 1.5 0 0 0 1.5-1.3L17.5 7', 'M10.2 10.5v6.5M13.8 10.5v6.5']
export const ARCHIVE = ['M3.5 4.5h17v4.5h-17z', 'M5 9v9.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V9', 'M10 12.5h4']
export const UNARCHIVE = ['M3.5 4.5h17v4.5h-17z', 'M5 9v9.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V9', 'M12 17.5v-6', 'M9.5 14l2.5-2.5 2.5 2.5']
/** Weergave in Instellingen: licht, donker, automatisch (ScreenSettings.kt). */
export const SUN = ['M12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7z', 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4']
export const MOON = ['M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z']
export const MONITOR = ['M4 5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', 'M9 20h6M12 16v4']
/** Kruisje (sluiten), als lijnicoon. */
export const CLOSE = ['M6 6l12 12M18 6L6 18']
/** 5.9: oog (wachtwoord tonen) en doorgestreept oog (verbergen). */
export const EYE = ['M2.5 12s3.5-6.5 9.5-6.5s9.5 6.5 9.5 6.5s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z', 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z']
export const EYE_OFF = [...EYE, 'M4 4l16 16']
/** 5.9: drie puntjes (opties). */
export const MORE = ['M5.5 12h.01M12 12h.01M18.5 12h.01']

/**
 * 5.9 (4.1, 4.2): gedeelde maat voor plus en vinkje in een rond knopje (groene plusknop en het bibliotheekicoon), in CSS-px.
 * Beide tekens zijn [size] breed met lijndikte [stroke] en staan precies in het midden. Vorm van het vinkje: die van het
 * bibliotheekicoon (punten als fractie van [size], rond (0,0)).
 */
export const MARK = { size: 10, stroke: 2.5 } as const
export const MARK_CHECK: readonly (readonly [number, number])[] = [[-0.5, 0.02], [-0.16, 0.38], [0.5, -0.38]]
/** SVG-pad van het vinkje of de plus rond (0,0), in px. */
export function markPath(kind: 'check' | 'plus', size: number = MARK.size): string {
  if (kind === 'plus') { const a = size / 2; return `M${-a} 0H${a}M0 ${-a}V${a}` }
  const [p0, p1, p2] = MARK_CHECK.map(([x, y]) => [x * size, y * size])
  return `M${p0[0]} ${p0[1]}L${p1[0]} ${p1[1]}L${p2[0]} ${p2[1]}`
}

/** Slotje (vaste achtergrond). */
export const LOCK = ['M7 11V8a5 5 0 0 1 10 0v3', 'M5.5 11h13a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z']

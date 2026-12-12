/**
 * 11 dec: achtergronden. Bekende personen hebben vier vaste beelden per dagdeel (alleen zichtbaar zolang "Leef vandaag als" voor die
 * persoon aan staat); eigen personen kunnen een eigen foto krijgen (zie photos.ts). Alle grenzen en standaarden staan hier bij elkaar.
 */
import { FAMOUS_BG, type BgImage } from './famous-bg'

/** Dagdelen (lokale tijd): beeld 1 = ochtend 05:00, 2 = middag 12:00, 3 = avond 17:00, 4 = nacht 21:00 (tot 04:59). */
export const TIME_SLOTS = [
  { key: 'morning', from: '05:00' },
  { key: 'afternoon', from: '12:00' },
  { key: 'evening', from: '17:00' },
  { key: 'night', from: '21:00' },
] as const

/** Index in [TIME_SLOTS] voor een tijd "HH:mm". */
export function slotAt(hm: string): number {
  let i = TIME_SLOTS.length - 1                         // voor 05:00 is het nog nacht
  for (let k = 0; k < TIME_SLOTS.length; k++) if (hm >= TIME_SLOTS[k].from) i = k
  return i
}

/** Standaardwaarden van de kaart "Transparantie & achtergrond" (procenten). */
export const BG_DEFAULTS = { cards: 0, image: 20 } as const
export const BG_CARDS_MAX = 60
export const BG_STEP = 5

/** Eigen foto: tip onder de kiezer en de harde grens (MB); opgeslagen als JPEG, staand 9:20, langste zijde [PHOTO_H]. */
export const PHOTO_TIP_MB = 3
export const PHOTO_MAX_MB = 20
export const PHOTO_W = 1080
export const PHOTO_H = 2400
export const PHOTO_QUALITY = 0.8

/** De vier beelden van een bekende persoon (of null). */
export function famousImages(key: string | null | undefined): (BgImage | null)[] | null { return key != null ? FAMOUS_BG[key] ?? null : null }

/** Variant voor dit scherm: liggend en breder dan 900 px = tablet, anders telefoon (met de andere als terugval). */
export function pickVariant(img: BgImage | null, width: number, height: number): string | null {
  if (img == null) return null
  return width > 900 && width > height ? img.t ?? img.p : img.p ?? img.t
}

/** Procent naar een veilige stap tussen [lo] en [hi]. */
export function clampPct(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo
  return Math.min(hi, Math.max(lo, Math.round(v / BG_STEP) * BG_STEP))
}

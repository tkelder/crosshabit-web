/*
 * Plaatsing van de compacte uitklapmenu's (menuFit uit Menus.kt), zonder DOM: rekent in px (1dp = 1px).
 */
/** Rijhoogte van een menuregel. */
export const MENU_ROW = 38
/** Hoogstens 6,5 rij: de half zichtbare laatste rij laat zien dat er meer is. */
export const MENU_MAX = 247
/** Nooit lager dan 3 rijen. */
export const MENU_MIN = 114
export const MENU_GAP = 4
export const MENU_MARGIN = 8

/** Richting en hoogte van een menu: [up] = boven de knop, [height] = de hoogte die past, [tooSmall] = past aan geen van beide kanten. */
export interface MenuFit { up: boolean; height: number; tooSmall: boolean }
/** Laatst getoonde plaatsing (voor de tests). */
export const MenuDebug: { last: MenuFit | null } = { last: null }

/**
 * Vrije ruimte onder en boven de knop tot de rand van het zichtbare deel ([top]..[bottom], boven het toetsenbord):
 *  - past [need] onder de knop: omlaag;
 *  - anders, als boven meer ruimte is en het daar past: omhoog;
 *  - anders de kant met de meeste ruimte, verkleind tot die ruimte (nooit lager dan [min]).
 */
export function menuFit(anchor: { top: number; bottom: number } | null, need: number, min: number, allowUp: boolean, top: number, bottom: number): MenuFit {
  if (anchor == null) return { up: false, height: need, tooSmall: false }
  const gap = MENU_GAP + MENU_MARGIN
  const below = Math.max(0, bottom - anchor.bottom - gap)
  const above = Math.max(0, anchor.top - top - gap)
  const floor = Math.min(min, need)
  if (below >= need) return { up: false, height: need, tooSmall: false }
  if (allowUp && above >= need && above > below) return { up: true, height: need, tooSmall: false }
  const up = allowUp && above > below; const side = up ? above : below
  return { up, height: Math.max(Math.min(side, need), floor), tooSmall: side < floor }
}

/** Hoogte die een keuzemenu nodig heeft: vaste rij + keuzes (+ zoekveld bij meer dan 10), hoogstens 6,5 rij. */
export function choiceNeed(count: number): number {
  return Math.min(MENU_ROW * (1 + Math.max(1, count)) + (count > 10 ? MENU_ROW + 8 : 0) + 1, MENU_MAX)
}

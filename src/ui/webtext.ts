import { tr } from '../core/i18n'

/*
 * 5.8 (audit AUD-015): de teksten die eerst alleen hier stonden, staan nu in de gedeelde vertaalbestanden (src/i18n/*.json).
 * webText blijft als korte naam voor tr, zodat bestaande aanroepen niet hoeven te veranderen.
 */
export function webText(key: string, ...args: (string | number)[]): string { return tr(key, ...args) }

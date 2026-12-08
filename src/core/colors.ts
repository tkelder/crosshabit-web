/*
 * Kleuren als data (uit Ui.kt): de twee paletten en de pastelberekening voor mappen. Geen DOM: de UI zet ze om in CSS-variabelen.
 * Kleuren zijn CSS-tekst: "#RRGGBB" of "rgba(r, g, b, a)".
 */
import { tr } from './i18n'

export interface Pal {
  bg: string; surface: string; ink: string; muted: string; line: string
  acc: string; on: string; add: string; onAdd: string; remove: string; onRemove: string
  accPressed: string; disabledBg: string; disabledFg: string; chipBg: string; chipText: string; dateBg: string
  confetti: string[]; dark: boolean
  tabText: string; tabDivider: string; menuBg: string; menuLine: string; selTint: string; softText: string
  todayCell: string; accBtn: string; onBtn: string; green: string; addPlus: string
}
/** 5.5: Hindeloopen blauw, de centrale accentkleur. */
export const HINDELOOPEN = '#7895AC'
export const LightPal: Pal = {
  bg: '#F3EDE2', surface: '#FFFCF6', ink: '#2A241C', muted: '#6B6152', line: '#E2D8C6',
  acc: HINDELOOPEN, on: '#FFFFFF', add: '#2F7D47', onAdd: '#FFFFFF', remove: '#B03F37', onRemove: '#FFFFFF',
  accPressed: '#55738A', disabledBg: '#E2D8C6', disabledFg: '#5E5446', chipBg: 'rgba(120, 149, 172, 0.15)', chipText: HINDELOOPEN, dateBg: '#E8E0D2',
  confetti: [HINDELOOPEN, '#F2B134', '#E4572E', '#7BC47F', '#6C8CFF'], dark: false,
  tabText: '#5E5347', tabDivider: '#D3C6B1', menuBg: '#FAF7F1', menuLine: 'rgba(43, 33, 24, 0.12)', selTint: '#ECE9E4', softText: '#8C8174',
  todayCell: '#D3C6B1', accBtn: '#55738A', onBtn: '#FFFFFF', green: '#2E7B46', addPlus: '#6A6052',
}
export const DarkPal: Pal = {
  bg: '#1B1814', surface: '#25211B', ink: '#EFE8DC', muted: '#A99E8D', line: '#3A3329',
  acc: HINDELOOPEN, on: '#1B1814', add: '#5FC07C', onAdd: '#1B1814', remove: '#E07A70', onRemove: '#1B1814',
  accPressed: '#55738A', disabledBg: '#3A3329', disabledFg: '#C9BFAE', chipBg: 'rgba(120, 149, 172, 0.15)', chipText: HINDELOOPEN, dateBg: '#2C2721',
  confetti: [HINDELOOPEN, '#F2B134', '#E4572E', '#7BC47F', '#8CA4FF'], dark: true,
  tabText: '#D2C8B7', tabDivider: '#4A4237', menuBg: '#2A251F', menuLine: 'rgba(239, 232, 220, 0.12)', selTint: '#3A352E', softText: '#948A7C',
  todayCell: '#4D4539', accBtn: '#55738A', onBtn: '#FFFFFF', green: '#2E7B46', addPlus: '#FFFFFF',
}

type RGB = [number, number, number]
/** "#RRGGBB" of "RRGGBB" → [r, g, b] (0–1); null bij iets anders. */
export function parseHex(hex: string | null | undefined): RGB | null {
  if (hex == null) return null
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim()); if (!m) return null
  const n = parseInt(m[1], 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
export function toHex(c: RGB): string {
  return '#' + c.map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()
}
/** HSL (h 0–360, s en l 0–1) → RGB, zoals Color.hsl in Compose. */
function hsl(h: number, s: number, l: number): RGB {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const f = (n: number) => { const k = (n + h / 30) % 12; return l - c / 2 * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }
  return [f(0), f(8), f(4)]
}
function lum(c: RGB): number {
  const ch = (v: number) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))
  return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2])
}
function ratio(a: RGB, b: RGB): number { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
/** Contrastverhouding volgens WCAG tussen twee "#RRGGBB"-kleuren. */
export function contrastRatio(a: string, b: string): number { return ratio(parseHex(a)!, parseHex(b)!) }

/**
 * Pastelkleur (PASTELS) als achtergrond. In donker: dezelfde tint, maar donkerder en voller, zodat de kleuren van elkaar
 * te onderscheiden zijn én de lichte tekst leesbaar blijft (minstens 4,6 : 1). Geeft "#RRGGBB" of null (geen kleur).
 */
export function pastel(hex: string | null | undefined, p: Pal): string | null {
  const c = parseHex(hex); if (!c) return null
  if (!p.dark) return toHex(c)
  const [r, g, b] = c
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  let h = d === 0 ? 0 : max === r ? 60 * (((g - b) / d) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4)
  if (h < 0) h += 360
  const sat = Math.min(0.12 + 0.5 * s, 0.55)
  const ink = parseHex(p.ink)!
  let lt = 0.36; let out = hsl(h, sat, lt)
  while (lt > 0.18 && ratio(out, ink) < 4.6) { lt -= 0.01; out = hsl(h, sat, lt) }
  return toHex(out)
}
/** Namen van de pasteltinten (voor de schermlezer). */
export function pastelName(hex: string): string {
  switch (hex) {
    case 'F6D6DC': return tr('pink'); case 'F8D0C8': return tr('coral'); case 'FADCC6': return tr('peach'); case 'F3E3C3': return tr('sand')
    case 'F7EBB5': return tr('yellow'); case 'E6F0B8': return tr('lime'); case 'E3E7CC': return tr('sage'); case 'D3ECD9': return tr('mint')
    case 'C9ECE6': return tr('aqua'); case 'CFE4F4': return tr('blue'); case 'CDD6F4': return tr('cornflower'); case 'D8D2F4': return tr('lavender')
    case 'E0D6F2': return tr('lilac'); case 'F2D9EC': return tr('orchid'); case 'E4E1DC': return tr('stone')
    case 'EBD8C8': return tr('latte'); case 'DCEBC5': return tr('pistachio'); case 'C6E5DA': return tr('seafoam'); case 'DCD8E6': return tr('lilac_grey')
    default: return hex
  }
}

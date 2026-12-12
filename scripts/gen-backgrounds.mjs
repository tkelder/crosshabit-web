// Maakt src/core/famous-bg.ts uit public/imageviewer/manifest.json: per bekende persoon vier beelden (1-4 = ochtend, middag, avond, nacht).
// Per beeld de staande telefoonvariant (1080 breed) en de liggende tabletvariant (1920 breed); ontbreekt er een, dan null.
// Gebruik: node scripts/gen-backgrounds.mjs
import fs from 'node:fs'
const m = JSON.parse(fs.readFileSync('public/imageviewer/manifest.json', 'utf8'))
const ALIAS = { marukami: 'murakami' }
const out = {}
for (const e of m) {
  const r = /^([a-z]+)([1-4])\b/.exec(e.id); if (!r) continue
  const key = ALIAS[r[1]] ?? r[1]; const slot = Number(r[2]) - 1
  const pick = (vs, tag) => (vs ?? []).find(v => v.tag === tag)?.file ?? (vs ?? [])[0]?.file ?? null
  const p = pick(e.variants, 'm'); const t = pick(e.tablet?.tl?.variants, 'm')
  if (!p && !t) continue
  ;(out[key] ??= [null, null, null, null])[slot] = { p: p ? 'imageviewer/' + p : null, t: t ? 'imageviewer/' + t : null }
}
const keys = Object.keys(out).sort()
const body = keys.map(k => `  ${k}: [\n${out[k].map(s => s ? `    { p: ${JSON.stringify(s.p)}, t: ${JSON.stringify(s.t)} },` : '    null,').join('\n')}\n  ],`).join('\n')
fs.writeFileSync('src/core/famous-bg.ts', `/* Gegenereerd door scripts/gen-backgrounds.mjs uit public/imageviewer/manifest.json. Niet met de hand wijzigen. */
/** Eén beeld: [p] staand (telefoon), [t] liggend (tablet en computer). */
export interface BgImage { p: string | null; t: string | null }
/** Per bekende persoon (sleutel) vier beelden: ochtend, middag, avond, nacht. */
export const FAMOUS_BG: Record<string, (BgImage | null)[]> = {
${body}
}
`)
console.log('personen', keys.length, keys.join(' '))

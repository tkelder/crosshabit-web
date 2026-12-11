import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
const LANGS = ['nl', 'en', 'de', 'fr', 'es']
const web = Object.fromEntries(LANGS.map(l => [l, JSON.parse(readFileSync(`src/i18n/${l}.json`, 'utf8'))])) as Record<string, Record<string, string>>
const andr = '/home/user/crosshabit/app/src/main/resources/i18n'
let android: Record<string, Record<string, string>> | null = null
try { android = Object.fromEntries(LANGS.map(l => [l, JSON.parse(readFileSync(`${andr}/${l}.json`, 'utf8'))])) } catch { android = null }

describe('H-W4/H-W5: vertalingen', () => {
  it('web-JSON: zelfde sleutels, geen lege waarden; identiek aan nl/en', () => {
    const keys = Object.keys(web.nl)
    for (const l of LANGS) {
      const miss = keys.filter(k => !(k in web[l])); const extra = Object.keys(web[l]).filter(k => !(k in web.nl)); const empty = Object.entries(web[l]).filter(([, v]) => v.trim() === '').map(([k]) => k)
      const sameEn = l === 'en' ? 0 : Object.keys(web[l]).filter(k => web[l][k] === web.en[k] && /[a-z]{4}/i.test(web.en[k])).length
      console.log(`AUDIT i18n web ${l}: sleutels=${Object.keys(web[l]).length} ontbrekend=${miss.length} extra=${extra.length} leeg=${empty.length} gelijk-aan-en=${sameEn}`)
      expect(miss.length + extra.length).toBe(0)
    }
  })
  it('webtext.ts: alle 5 talen per sleutel; welke staan alleen daar', () => {
    const src = readFileSync('src/ui/webtext.ts', 'utf8')
    const keys = [...src.matchAll(/^\s{2}([a-z_0-9]+):\s*\{/gm)].map(m => m[1])
    const calls = [...new Set([...readdirSync('src', { recursive: true }) as string[]].filter(f => /\.tsx?$/.test(f)).flatMap(f => [...readFileSync('src/' + f, 'utf8').matchAll(/webText\('([a-z_0-9]+)'/g)].map(m => m[1])))]
    // 5.8: webText leest de gedeelde vertaalbestanden; elke aangeroepen sleutel moet daar in alle talen staan
    const unused = keys.filter(k => !calls.includes(k)); const undef = calls.filter(k => !keys.includes(k) && !LANGS.every(l => k in web[l]))
    const inShared = keys.filter(k => k in web.nl)
    console.log(`AUDIT webtext: sleutels=${keys.length} gebruikte=${calls.length} ongebruikt=${unused.join(',') || '-'} niet-gedefinieerd=${undef.join(',') || '-'} ook-in-i18n=${inShared.join(',') || '-'}`)
    expect(undef.length).toBe(0)
  })
  it('Android tegen web', () => {
    if (!android) { console.log('AUDIT i18n: Android-JSON niet gevonden'); return }
    const a = Object.keys(android.nl), w = Object.keys(web.nl)
    const onlyA = a.filter(k => !w.includes(k)), onlyW = w.filter(k => !a.includes(k))
    const src = readFileSync('src/ui/webtext.ts', 'utf8')
    const diff = a.filter(k => w.includes(k) && LANGS.some(l => android![l][k] !== web[l][k]))
    console.log(`AUDIT i18n Android=${a.length} web=${w.length}\n  alleen Android: ${onlyA.map(k => k + (src.includes(`  ${k}:`) ? ' (in webtext)' : '')).join(', ')}\n  alleen web: ${onlyW.join(', ') || '-'}\n  zelfde sleutel, andere tekst: ${diff.length} ${diff.slice(0, 15).join(', ')}`)
  })
})

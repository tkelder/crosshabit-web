#!/usr/bin/env node
/*
 * Schermafbeeldingen van een draaiende dev- of preview-server, om te vergelijken met de Android-referenties
 * (/home/user/crosshabit-ref/screenshots/, 800 px breed = 400dp). Bouwt zelf niets.
 *
 *   node scripts/shot.mjs [opties]
 *     --url=http://localhost:5173/      adres van de server (npx vite → 5173, npx vite preview → 4173)
 *     --tabs=dag,habits,inspiratie,maand,instellingen   welke schermen (standaard alle vijf)
 *     --themes=light,dark               welke weergave(n) (zet settings.theme in de opslag)
 *     --seed=pad/naar/data.json         localStorage "crosshabit" vullen met deze JSON (export van Android of web)
 *     --lang=nl                         taal (settings.lang) overschrijven
 *     --width=400 --height=860          viewport in CSS-px (deviceScaleFactor 2 → 800 px breed, zoals de referenties)
 *     --full                            hele pagina in plaats van alleen het scherm
 *     --out=shots                       map voor de PNG's (staat in .gitignore)
 *     --prefix=x                        voorvoegsel voor de bestandsnamen
 *     --wait=400                        ms wachten na elke tab (animaties)
 *     --eval="js"                       extra JavaScript in de pagina na het laden (bijv. een menu openen)
 *
 * Bestandsnamen: <out>/<prefix><tab>-<theme>.png, bijv. shots/dag-light.png.
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

const args = Object.fromEntries(process.argv.slice(2).map(a => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? 'true'] : [a, 'true'] }))
const url = args.url ?? 'http://localhost:5173/'
const TABS = ['dag', 'habits', 'inspiratie', 'maand', 'instellingen']
const tabs = (args.tabs ?? TABS.join(',')).split(',').filter(Boolean)
const themes = (args.themes ?? 'light,dark').split(',').filter(Boolean)
const width = +(args.width ?? 400), height = +(args.height ?? 860)
const out = resolve(args.out ?? 'shots'); const prefix = args.prefix ?? ''
const wait = +(args.wait ?? 400)
mkdirSync(out, { recursive: true })

let playwright
try { playwright = await import('playwright') } catch {
  try { playwright = createRequire(import.meta.url)('playwright') } catch { playwright = createRequire('/usr/lib/node_modules/')('playwright') }
}
const seed = args.seed ? readFileSync(args.seed, 'utf8') : null

const browser = await playwright.chromium.launch()
try {
  for (const theme of themes) {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: args.lang ?? 'nl-NL',
      colorScheme: theme === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce' })
    // met --seed: de opslag vullen vóór de app start (eenmalig per context), met het gekozen thema en de taal
    if (seed != null) await ctx.addInitScript(({ seed, theme, lang }) => {
      if (sessionStorage.getItem('shot-seeded')) return
      sessionStorage.setItem('shot-seeded', '1')
      const d = JSON.parse(seed); d.settings = d.settings ?? {}; d.settings.theme = theme; if (lang) d.settings.lang = lang
      localStorage.setItem('crosshabit', JSON.stringify(d))
    }, { seed, theme, lang: args.lang ?? null })
    const page = await ctx.newPage()
    page.on('pageerror', e => console.error('[pagina]', e.message))
    page.on('console', m => { if (m.type() === 'error') console.error('[console]', m.text()) })
    await page.goto(url, { waitUntil: 'networkidle' })
    // zonder seed: na de eerste start het thema alsnog in de opslag zetten en herladen
    if (!seed) {
      await page.evaluate(({ theme, lang }) => {
        const d = JSON.parse(localStorage.getItem('crosshabit') ?? '{}'); d.settings = d.settings ?? {}; d.settings.theme = theme; if (lang) d.settings.lang = lang
        localStorage.setItem('crosshabit', JSON.stringify(d))
      }, { theme, lang: args.lang ?? null })
      await page.reload({ waitUntil: 'networkidle' })
    }
    await page.evaluate(() => document.fonts.ready)
    for (const tab of tabs) {
      const i = TABS.indexOf(tab)
      if (i === 4) await page.locator('.datebar-trail button').nth(1).click()
      else if (i >= 0) await page.locator('.tabs [role=tab]').nth(i).click()
      await page.evaluate(() => window.scrollTo(0, 0))
      if (args.eval) await page.evaluate(args.eval)
      await page.waitForTimeout(wait)
      const file = `${out}/${prefix}${tab}-${theme}.png`
      await page.screenshot({ path: file, fullPage: args.full === 'true' })
      console.log(file)
    }
    await ctx.close()
  }
} finally { await browser.close() }

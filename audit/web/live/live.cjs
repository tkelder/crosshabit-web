// Audit stap 5: de gepubliceerde site in headless Chromium (Pixel 7). Draaien: node audit/web/live/live.cjs [url]
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path')
const SITE = process.argv[2] || 'https://tkelder.github.io/crosshabit-web/'
;(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'nl-NL', acceptDownloads: true }); const p = await ctx.newPage()
  const cons = [], errs = [], hosts = new Set(), reqs = []
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') cons.push(m.type() + ': ' + m.text()) }); p.on('pageerror', e => errs.push(e.message))
  ctx.on('request', r => { const u = new URL(r.url()); hosts.add(u.host); reqs.push(r.url()) })
  await p.goto(SITE, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  const bundel = await p.evaluate(() => [...document.scripts].map(s => s.src).filter(Boolean))
  const sw = await p.evaluate(async () => { const r = await navigator.serviceWorker?.getRegistration(); return r ? (r.active?.scriptURL ?? 'installing') : null })
  // habit toevoegen en afvinken
  await p.locator('.tabs [role=tab]').nth(1).click(); await p.waitForTimeout(300)
  await p.locator('[data-testid=habit-invoer] input').fill('Audit habit'); await p.keyboard.press('Enter'); await p.waitForTimeout(400)
  await p.getByRole('button', { name: /Op daglijst zetten: Audit habit/ }).first().click(); await p.waitForTimeout(500)
  // eventueel bewerkscherm (geen dagen): opslaan
  if (await p.getByRole('button', { name: /Opslaan/ }).count()) { await p.getByRole('button', { name: /Opslaan/ }).last().click(); await p.waitForTimeout(400) }
  await p.locator('.tabs [role=tab]').nth(0).click(); await p.waitForTimeout(400)
  const box = p.getByRole('checkbox', { name: 'Audit habit' }).first(); const zichtbaarInDag = await box.count()
  if (zichtbaarInDag) { await box.click(); await p.waitForTimeout(400) }
  const checkedVoor = await p.evaluate(() => { const v = localStorage.getItem('crosshabit'); const o = JSON.parse(v); const h = o.habits.find(x => x.name === 'Audit habit'); return { habit: !!h, checks: o.checks.filter(c => h && c.habit === h.id).length } })
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(800)
  const naReload = await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('crosshabit')); const h = o.habits.find(x => x.name === 'Audit habit'); return { habit: !!h, checks: o.checks.filter(c => h && c.habit === h.id).length } })
  // export
  await p.locator('[aria-label=Instellingen], [aria-label="Instellingen"]').first().click().catch(() => {}); await p.waitForTimeout(500)
  let exportOk = null, exportFile = null
  try {
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), p.getByRole('button', { name: /^Exporteren$/ }).click()])
    exportFile = path.join(__dirname, 'export-live.json'); await dl.saveAs(exportFile); const o = JSON.parse(fs.readFileSync(exportFile, 'utf8')); exportOk = { versie: o.versie, habits: o.habits.length, checks: o.checks.length, geexporteerd: o.geexporteerd }
  } catch (e) { exportOk = 'mislukt: ' + e.message.split('\n')[0] }
  // import: data wissen en hetzelfde bestand importeren
  let importOk = null
  try {
    await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('crosshabit')); o.habits = o.habits.filter(h => h.name !== 'Audit habit'); localStorage.setItem('crosshabit', JSON.stringify(o)) })
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(600)
    await p.locator('[aria-label=Instellingen]').first().click().catch(() => {}); await p.waitForTimeout(400)
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), p.getByRole('button', { name: /^Importeren$/ }).click()])
    await fc.setFiles(exportFile); await p.waitForTimeout(600)
    for (const name of [/^Importeren$/, /Vervangen/, /OK/, /Ja/]) { const btn = p.getByRole('dialog').getByRole('button', { name }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(500); break } }
    importOk = await p.evaluate(() => JSON.parse(localStorage.getItem('crosshabit')).habits.some(h => h.name === 'Audit habit'))
  } catch (e) { importOk = 'mislukt: ' + e.message.split('\n')[0] }
  // offline
  await ctx.setOffline(true); let offline
  try { await p.reload({ timeout: 10000 }); await p.waitForTimeout(800); offline = { tabs: await p.locator('.tabs [role=tab]').count(), titel: await p.title() } } catch (e) { offline = 'mislukt: ' + e.message.split('\n')[0] }
  await ctx.setOffline(false)
  console.log(JSON.stringify({ SITE, bundel, sw, hosts: [...hosts], consoleFouten: cons, paginaFouten: errs, zichtbaarInDag, checkedVoor, naReload, exportOk, importOk, offline, aantalVerzoeken: reqs.length }, null, 1))
  await b.close()
})()

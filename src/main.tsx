/*
 * Start: staat laden uit localStorage, thema en scrollgebied klaarzetten, de app tekenen, dagwissels volgen en (alleen in de
 * productiebuild) de service worker registreren voor offline gebruik.
 */
import { Photos } from './core/photos'
import { render } from 'preact'
import { effect } from '@preact/signals'
import './ui/ui.css'
import { AppStore } from './state'
import { I18n } from './core/i18n'
import { startTheme } from './ui/theme'
import { startViewport, installTouchGuard } from './ui/dom'
import { App } from './app'

AppStore.init()
void Photos.load()
startTheme()
startViewport()
installTouchGuard()
// taal van de pagina = taal van de app
effect(() => { document.documentElement.lang = I18n.locale(AppStore.db.lang).split('-')[0] })

// nieuwe dag? (taken naar het Archief) bij openen, bij terugkeren in de app en elk heel uur
function scheduleTick(): void {
  const now = new Date(); const next = new Date(now); next.setHours(now.getHours() + 1, 0, 0, 500)
  setTimeout(() => { AppStore.dayCheck(); scheduleTick() }, next.getTime() - now.getTime())
}
AppStore.dayCheck(); scheduleTick()
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') AppStore.dayCheck() })

render(<App />, document.getElementById('app')!)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* offline niet beschikbaar */ }) })
}

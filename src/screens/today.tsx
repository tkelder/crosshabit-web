/*
 * Tabblad Dag (ScreenToday.kt). Voorlopige stub: wordt ingevuld door het scherm-werk.
 * [onAllDone]: aanroepen als alles van vandaag gedaan is (de app toont dan confetti).
 */
import { Card, Muted } from '../ui'
import { tr } from '../core/i18n'

export function TodayScreen(_props: { onAllDone: () => void }) {
  return <Card><Muted text={tr('day')} /></Card>
}

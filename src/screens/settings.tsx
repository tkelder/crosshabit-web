/*
 * Instellingen (ScreenSettings.kt), achter het tandwiel. Voorlopige stub met alleen Weergave en Taal, om het frame te testen.
 */
import { AppStore, Ui } from '../state'
import { tr } from '../core/i18n'
import { Card, Heading, LanguageDropdown, RadioLine, Btn } from '../ui'

export function SettingsScreen() {
  const db = AppStore.db; const s = db.settings
  const theme = (t: string) => { s.theme = t; Ui.commit() }
  return (
    <>
      <Card>
        <Heading text={tr('language')} />
        <LanguageDropdown current={db.lang} onPick={l => { s.lang = l; Ui.commit() }} />
      </Card>
      <Card>
        <RadioLine title="auto" selected={s.theme === 'auto'} onClick={() => theme('auto')} />
        <RadioLine title="light" selected={s.theme === 'light'} onClick={() => theme('light')} />
        <RadioLine title="dark" selected={s.theme === 'dark'} onClick={() => theme('dark')} />
        <div class="flow" style={{ paddingTop: 6 }}>
          <Btn text="Melding" onClick={() => { Ui.fb = tr('reset_done') }} />
          <Btn text="Toast" onClick={() => { void Ui.toast(tr('reset_done'), tr('undo')) }} />
        </div>
      </Card>
    </>
  )
}

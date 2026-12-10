/*
 * Instellingen (ScreenSettings.kt), achter het tandwiel: Categorieën, Weergave (thema, dagplanning, lettertype), Taal, Geluid,
 * Exporteren/Importeren en Herstel en reset. Herinneringen gaan op het web via een agendabestand (CalendarCard). Meldingen (testmelding, toestemmingen, precieze tijden) bestaan
 * op het web niet en zijn weggelaten; alleen "Geluid bij afvinken" blijft (en Pauze, zolang die vanuit een import aan staat).
 */
import { useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import { Planner } from '../core/planner'
import { tr, trn } from '../core/i18n'
import { Card, Heading, Muted, Body, Btn, Chip, SwitchLine, LanguageDropdown, SwipeCard, EmojiButton, TextField, Dialog, TextBtn, Legend } from '../ui'
import { ThemeChoice, FontCards, WarningSign, WEB_VERSION, webText, lastCalendar, saveCalendar } from './settings-parts'
import { startExport, startImport } from './export-flow'
import { Calendar } from '../core/calendar'
import { Db } from '../core/model'
import { today } from '../core/dates'

export function SettingsScreen() {
  const db = AppStore.db; const s = db.settings
  return (
    <>
      <CategoriesCard />
      <Card>
        <Heading text={tr('appearance')} />
        <ThemeChoice cur={s.theme} onPick={v => { s.theme = v; Ui.commit() }} />
        {/* 5.5: één keuze voor de dagplanning en het lettertype van de namen in Dag */}
        <Body text={tr('day_planner_view')} size={15} weight={600} style={{ paddingTop: 14, paddingBottom: 6 }} />
        <div role="radiogroup" aria-label={tr('day_planner_view')} data-testid="dagweergave" style={{ display: 'flex', gap: 6 }}>
          <Chip text={tr('view_compact')} selected={s.dayView !== 'large'} onClick={() => { s.dayView = 'compact'; Ui.commit() }} />
          <Chip text={tr('view_large')} selected={s.dayView === 'large'} onClick={() => { s.dayView = 'large'; Ui.commit() }} />
        </div>
        <Muted text={tr('only_for_the_day_tab')} size={12} style={{ paddingTop: 4 }} />
        <Body text={tr('day_planner_font')} size={15} weight={600} style={{ paddingTop: 14, paddingBottom: 6 }} />
        <FontCards cur={s.dayFont} view={s.dayView} onPick={v => { s.dayFont = v; Ui.commit() }} />
      </Card>
      <Card>
        <Heading text={tr('language')} />
        <LanguageDropdown current={db.lang} onPick={l => { db.setLang(l); Ui.commit() }} />
      </Card>
      <CalendarCard />
      <SoundCard />
      <DataCard />
      <RestoreCard />
      <Muted text={'CrossHabit ' + WEB_VERSION} size={12} style={{ textAlign: 'center', padding: '8px 0 16px' }} />
    </>
  )
}

/**
 * Herinneringen in je agenda (alleen web): een website kan geen meldingen sturen als hij dicht is. Knop maakt een .ics met
 * per habit en tijdstip een terugkerende afspraak met melding. Daaronder: aantal, wanneer het laatste bestand is gemaakt,
 * of de planning sindsdien is veranderd, en (uitklapbaar) hoe je wijzigt of verwijdert.
 */
function CalendarCard() {
  const db = AppStore.db
  const [, bump] = useState(0); const [how, setHow] = useState(false)
  const n = Calendar.reminders(db).length
  const last = lastCalendar()
  const changed = last != null && last.fp !== Calendar.fingerprint(db)
  const when = last ? new Date(last.at).toLocaleString(db.lang, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : null
  return (
    <Card>
      <Heading text={webText('cal_title')} />
      <Muted text={webText('cal_intro')} size={12} style={{ paddingBottom: 6 }} />
      <Muted text={tr('cal_note')} size={12} style={{ paddingBottom: 8 }} />
      <Body text={n === 0 ? webText('cal_none') : n === 1 ? webText('cal_count_one') : webText('cal_count', n)} size={14} weight={600} style={{ paddingBottom: 8 }} />
      <div class="flow">
        <Btn text={webText('cal_make')} primary={changed || last == null} enabled={n > 0} testId="agenda-maken" onClick={() => { void saveCalendar().then(() => bump(x => x + 1)) }} />
        <Btn text={webText('cal_how')} testId="agenda-uitleg" onClick={() => setHow(!how)} />
      </div>
      {changed && (
        <div class="row" data-testid="agenda-gewijzigd" style={{ alignItems: 'flex-start', gap: 8, paddingTop: 10 }}>
          <span style={{ flex: '0 0 auto', paddingTop: 1 }}><WarningSign size={18} /></span>
          <Body text={webText(n === 0 ? 'cal_removed' : 'cal_changed')} size={13} />
        </div>
      )}
      {when != null && <Muted text={webText('cal_last', when)} size={12} style={{ paddingTop: 8 }} />}
      {how && <Muted text={webText('cal_how_text')} size={13} style={{ paddingTop: 10, whiteSpace: 'pre-line' }} />}
    </Card>
  )
}

/** Op het web alleen het afvinkgeluid (geen meldingen). Pauze alleen als die aan staat (bijv. na een import van de telefoon). */
function SoundCard() {
  const db = AppStore.db; const s = db.settings
  return (
    <Card>
      {s.paused && (
        <SwitchLine title={tr('pause')} desc={tr('a_moment_of_rest_no_notifications')} checked={s.paused} onChange={on => {
          Planner.setPaused(db, AppStore.rt, on, Date.now()); Ui.commit()
          Ui.fb = on ? tr('pause_is_on') : tr('reminders_follow_your_plan_again')
        }} />
      )}
      <SwitchLine title={tr('sound_when_ticking_off')} desc={tr('a_short_soft_strike_through_sound')} checked={s.sound} onChange={on => { s.sound = on; Ui.commit() }} />
    </Card>
  )
}

/**
 * Categorieën: veeg naar rechts = naam inline bewerken (✓ en Annuleren), veeg naar links = knop "Verwijderen".
 * Bij verwijderen krijgen de habits "Geen categorie"; de habits zelf blijven bestaan (ongedaan maken kan).
 */
function CategoriesCard() {
  const db = AppStore.db
  const [newName, setNewName] = useState('')
  const [editId, setEditId] = useState<string | null>(null); const [editName, setEditName] = useState('')
  const add = () => {
    if (newName.trim() === '') return
    if (AppStore.dbRaw.addCategory(newName) != null) { setNewName(''); Ui.commit() } else Ui.fb = tr('that_category_already_exists')
  }
  return (
    <Card>
      <Heading text={tr('categories')} />
      <Muted text={tr('tap_the_circle_for_an_icon')} size={12} style={{ paddingBottom: 6 }} />
      {db.categories.slice().map(c => {
        const name = c.name(db.lang)
        if (editId === c.id) {
          const ok = () => { if (db.renameCategory(c.id, editName)) { setEditId(null); Ui.commit() } else Ui.fb = tr('that_name_already_exists_or_is') }
          return (
            <div key={c.id} style={{ padding: '4px 0' }} data-testid="categorie-bewerken">
              <TextField value={editName} onValue={v => setEditName(v.slice(0, 40))} max={40} label={tr('name')} mic={tr('category_name')} autoFocus radius={10}
                enterKey="done" onEnter={() => { if (editName.trim() !== '') ok() }} />
              <div style={{ display: 'flex', gap: 8, paddingTop: 6 }}>
                <Btn text={'✓  ' + tr('confirm')} primary enabled={editName.trim() !== ''} style={{ flex: '1 1 0' }} onClick={ok} />
                <Btn text={tr('cancel')} style={{ flex: '1 1 0' }} onClick={() => setEditId(null)} />
              </div>
            </div>
          )
        }
        return (
          <div key={c.id} style={{ padding: '3px 0' }}><SwipeCard deleteLabel={tr('delete_category_0', name)}
            onEdit={() => { setEditId(c.id); setEditName(name) }}
            onDelete={() => {
              const removed = db.deleteCategory(c.id, null); if (!removed) return
              Ui.resetFilters(c.id); Ui.commit()
              void Ui.toast(tr('category_0_deleted_its_habits_now', name), tr('undo')).then(acted => {
                if (acted) { AppStore.dbRaw.undoDeleteCategory(removed); Ui.commit() }
              })
            }}>
            <div data-testid="categorie" style={{ display: 'flex', alignItems: 'center', minHeight: 52, borderRadius: 12, background: 'var(--surface)', border: '1px solid var(--line)', padding: '0 12px 0 2px' }}>
              {/* icoon kiezen (zichtbaar in het filter van de habitlijst) */}
              <EmojiButton emoji={c.emoji} fallback="" description={tr('icon_for_0', name)} size={34} clearable onPick={e => { c.emoji = e; Ui.commit() }} />
              <Body text={name} size={15} class="grow" style={{ paddingLeft: 2 }} />
              <Muted text={trn('n_habits', db.categoryUsage(c.id))} size={12} style={{ flex: '0 0 auto', paddingLeft: 8 }} />
            </div>
          </SwipeCard></div>
        )
      })}
      <div style={{ display: 'flex', alignItems: 'center', paddingTop: 8 }}>
        <TextField value={newName} onValue={v => setNewName(v.slice(0, 40))} max={40} placeholder={'+ ' + tr('new_category')} ariaLabel={tr('new_category')}
          mic={tr('new_category')} radius={10} enterKey="done" onEnter={add} class="grow" />
        <Btn text="✓" primary enabled={newName.trim() !== ''} label={tr('add_category')} style={{ marginLeft: 6, fontSize: 18 }} onClick={add} />
      </div>
    </Card>
  )
}

/**
 * Exporteren (downloaden, of delen als de browser dat kan) en importeren (bestand kiezen; Android- en webexports).
 * 5.8: standaard met wachtwoord (export-flow.tsx), datum van de laatste export, en de vaste tekst over back-ups.
 */
function DataCard() {
  const db = AppStore.db; const last = db.settings.lastExport
  const when = last > 0 ? new Date(last).toLocaleDateString(db.lang, { day: 'numeric', month: 'long', year: 'numeric' }) : null
  return (
    <Card>
      <Heading text={tr('export_import')} />
      <Muted text={tr('includes_habits_categories_people_daily_rhythms')} size={12} style={{ paddingBottom: 6 }} />
      <Body text={tr('no_auto_backup')} size={13} weight={600} style={{ paddingBottom: 8 }} />
      <div class="flow">
        <Btn text={tr('export')} testId="exporteren" onClick={() => startExport('download')} />
        <Btn text={tr('import')} testId="importeren" onClick={startImport} />
        <Btn text={webText('share')} testId="delen" onClick={() => startExport('share')} />
      </div>
      <div data-testid="laatste-export"><Muted text={when != null ? tr("last_export_0", when) : tr("last_export_never")} size={12} style={{ paddingTop: 8 }} /></div>
      <Muted text={tr('your_data_stays_on_this_device')} size={12} style={{ paddingTop: 6 }} />
      <Muted text={tr('web_address_note')} size={12} style={{ paddingTop: 6 }} />
    </Card>
  )
}

/**
 * 5.4: de oorspronkelijke bekende personen en hun habits terugzetten (eerst een bevestiging).
 * 5.6: kop "Herstel en reset", met daaronder "Reset naar standaard": alles wissen en opnieuw beginnen zoals bij het eerste gebruik.
 */
/** 5.8 (21): de vier opschoonacties. "Oud" = vóór de vorige kalendermaand, op afrondingsdatum. */
type Cleanup = { key: string; all: boolean; run: (db: Db, today: string) => number }
const CLEANUPS: Cleanup[] = [
  { key: 'clear_all_checks', all: true, run: db => db.clearAllChecks() },
  { key: 'clear_old_checks', all: false, run: (db, t) => db.clearChecksBefore(t) },
  { key: 'clear_all_tasks', all: true, run: db => db.clearDoneTasks() },
  { key: 'clear_old_tasks', all: false, run: (db, t) => db.clearDoneTasksBefore(t) },
]

function RestoreCard() {
  const [ask, setAsk] = useState(false); const [askReset, setAskReset] = useState(false); const [clean, setClean] = useState<Cleanup | null>(null)
  return (
    <Card>
      <Heading text={tr('default_content')} />
      <Muted text={tr('regret_changes_to_the_well_known')} size={12} style={{ paddingBottom: 8 }} />
      <Btn text={tr('restore_default_content')} testId="herstel-knop" onClick={() => setAsk(true)} />
      <Muted text={tr('reset_explain')} size={12} style={{ paddingTop: 14, paddingBottom: 8 }} />
      <Btn text={tr('reset_to_default')} testId="reset-knop" onClick={() => setAskReset(true)} />
      {/* 5.8: opschonen; elke knop heeft een eigen bevestiging, Annuleren is de veilige keuze */}
      <Muted text={tr('cleanup_intro')} size={12} style={{ paddingTop: 14, paddingBottom: 8 }} />
      {([['habits_done', CLEANUPS.slice(0, 2)], ['finished_todos', CLEANUPS.slice(2)]] as const).map(([title, list]) => (
        <div key={title} style={{ paddingBottom: 10 }}>
          <Legend text={tr(title)} />
          <div class="cleanup">
            {list.map(c => <Btn key={c.key} text={tr(c.key)} class="btn-danger" testId={'opschonen-' + c.key} onClick={() => setClean(c)} />)}
          </div>
        </div>
      ))}
      {clean && (
        <Dialog title={tr(clean.key + '_title')} onDismiss={() => setClean(null)} testId="opschonen-vraag" buttons={<>
          <TextBtn text={tr('cancel')} onClick={() => setClean(null)} />
          <TextBtn text={tr(clean.all ? 'delete_all' : 'delete')} color="var(--remove)" testId="opschonen-ja" onClick={() => {
            const n = clean.run(AppStore.dbRaw, today()); setClean(null); Ui.commit()
            Ui.fb = n > 0 ? tr('cleared_0', n) : tr('nothing_to_clear')
          }} />
        </>}>
          <div>{tr(clean.key + '_body')}</div>
        </Dialog>
      )}
      {ask && (
        <Dialog title={tr('restore_default_content_2')} onDismiss={() => setAsk(false)} testId="herstel-vraag" buttons={<>
          <TextBtn text={tr('cancel')} onClick={() => setAsk(false)} />
          <TextBtn text={tr('restore')} testId="herstel-ja" onClick={() => {
            AppStore.dbRaw.restoreDefaults(); Ui.commit(); setAsk(false); Ui.fb = tr('default_content_restored_your_own_content')
          }} />
        </>}>
          <div style={{ whiteSpace: 'pre-line' }}>{tr('the_original_people_in_inspiration_and')}</div>
        </Dialog>
      )}
      {/* Annuleren is de veilige keuze (ook terugknop, Escape en tikken naast het venster); Resetten staat in rood. */}
      {askReset && (
        <Dialog onDismiss={() => setAskReset(false)} testId="reset-vraag"
          title={<div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center' }}><WarningSign size={40} /><span>{tr('reset_title')}</span></div>}
          buttons={<>
            <TextBtn text={tr('cancel')} onClick={() => setAskReset(false)} />
            <TextBtn text={tr('export_first')} testId="reset-exporteren" onClick={() => { setAskReset(false); startExport('download') }} />
            <TextBtn text={tr('reset_button')} color="var(--remove)" testId="reset-ja" onClick={() => {
              setAskReset(false)
              AppStore.resetAll(); Ui.resetState(); Ui.commit()
              Ui.fb = tr('reset_done')            // na de reset: in de (nieuwe) taal van het toestel
            }} />
          </>}>
          <div style={{ whiteSpace: 'pre-line' }}>{tr('reset_body')}</div>
        </Dialog>
      )}
    </Card>
  )
}

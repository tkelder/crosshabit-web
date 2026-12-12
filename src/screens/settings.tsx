/*
 * Instellingen (ScreenSettings.kt), achter het tandwiel. 5.9 (briefing 7, 7a, 7b): titel, Categorieën, Weergave, Dagplanning,
 * Lettertype dagplanning, Taal, Herinneringen in je agenda, Geluid, Exporteren en importeren, Personen, Standaardinhoud,
 * Opruimen en Opnieuw beginnen. Kaarten in één vormgeving; keuzes als pillen; bevestigingen als onderblad (BottomSheet).
 * Op het web bestaan geen meldingen: daarom het agendabestand en alleen "Geluid bij afvinken".
 */
import { useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import { Planner } from '../core/planner'
import { tr, trn } from '../core/i18n'
import { Btn, SwitchLine, SwipeCard, LanguageDropdown, EmojiButton, TextField, BottomSheet, PillGroup, SvgPaths, DayTokens, dayFontFamily,
  SUN, MOON, MONITOR, CHEVRON_DOWN, Feedback, usePal } from '../ui'
import { WEB_VERSION, webText, lastCalendar, saveCalendar, dayFontScale } from './settings-parts'
import { startExport, startImport } from './export-flow'
import { Calendar } from '../core/calendar'
import { today } from '../core/dates'
import { BG_CARDS_MAX, BG_DEFAULTS, BG_STEP, clampPct, famousImages } from '../core/backgrounds'
import { Photos } from '../core/photos'
import { cardVars, useBgSource, useSlot } from '../ui/bglayer'
import { DEFAULT_CATEGORY_ICON } from '../core/model'
import { CLEAN_CHOICES, DEFAULT_CHOICE, cleanStats, runCleanup, type CleanChoice, type CleanKind } from '../core/cleanup'
import { applyImport, ownCounts, planImport, type PersonsFile } from '../core/persons-share'
import type { ComponentChildren } from 'preact'

export function SettingsScreen() {
  // briefing 8: vaste volgorde in groepen; elke groepskop is een kop (h2), de kaarten eronder h3
  return (
    <>
      {/* U3 (11 dec): geen zichtbare dubbele titel (het tandwiel staat al aan); de kop blijft voor de schermlezer */}
      <h1 class="sr">{tr('settings')}</h1>
      <Group title={tr('settings_group_language')} testId="groep-taal">
        <SCard>
          <LanguageDropdown row current={AppStore.db.lang} onPick={l => { AppStore.db.setLang(l); Ui.commit() }} />
        </SCard>
      </Group>
      <Group title={tr('settings_group_appearance')} testId="groep-weergave"><AppearanceCard /><TransparencyCard /></Group>
      <Group title={tr('settings_group_day')} testId="groep-dag">
        {/* U4 (11 dec): Dag is één kaart; Dagplanning, Lettertype en Geluid staan erin zonder scheiding */}
        <div class="scard scard-merged">
          <DayPlannerCard />
          <FontCard />
          <SoundCard />
        </div>
      </Group>
      <Group title={tr('settings_group_habits')} testId="groep-habits"><CategoriesCard /></Group>
      <Group title={tr('settings_group_notifications')} testId="groep-meldingen">
        <PauseCard />
        <CalendarCard />
      </Group>
      <Group title={tr('settings_group_data')} testId="groep-gegevens">
        <DataCard />
        <PersonsCard />
        <CleanupCard />
      </Group>
      <Group title={tr('settings_group_reset')} danger testId="groep-herstellen">
        <DefaultContentCard />
        <StartOverCard />
      </Group>
      <div class="muted" style={{ textAlign: 'center', padding: '8px 0 16px', color: 'var(--muted)', fontSize: 12 }}>{'CrossHabit ' + WEB_VERSION}</div>
    </>
  )
}

function Group({ title, danger = false, testId, children }: { title: string; danger?: boolean; testId: string; children?: ComponentChildren }) {
  return (
    <section class={'sgroup' + (danger ? ' danger' : '')} data-testid={testId} aria-label={title}>
      <h2 class="sgroup-title">{title}</h2>
      {children}
    </section>
  )
}

/** Kaart: titel (rood bij [danger]) als die iets toevoegt aan de groepskop, optionele uitleg (één zin), inhoud. */
function SCard({ title, text, danger = false, testId, children }: { title?: string; text?: string; danger?: boolean; testId?: string; children?: ComponentChildren }) {
  return (
    <section class="scard" data-testid={testId}>
      {title != null && <h3 class={'scard-title' + (danger ? ' danger' : '')}>{title}</h3>}
      {text != null && <p class="scard-text">{text}</p>}
      {children}
    </section>
  )
}

/* ---------------- Weergave, Dagplanning, Lettertype ---------------- */

function AppearanceCard() {
  const s = AppStore.db.settings
  return (
    <SCard>
      <PillGroup label={tr('appearance')} testId="weergave" value={s.theme === 'light' || s.theme === 'dark' ? s.theme : 'auto'}
        options={[{ value: 'light', text: tr('light'), icon: SUN }, { value: 'dark', text: tr('dark'), icon: MOON }, { value: 'auto', text: tr('auto'), icon: MONITOR }]}
        onPick={v => { s.theme = v; Ui.commit() }} />
      {/* briefing 6: alleen bij Auto de korte uitleg */}
      {s.theme !== 'light' && s.theme !== 'dark' && <p class="scard-text" style={{ margin: '10px 0 0' }}>{tr('theme_follows')}</p>}
    </SCard>
  )
}

/**
 * 11 dec: "Transparantie & achtergrond". Twee losse schuifjes (kaarten en balkjes 0-60 %, achtergrondafbeelding 0-100 %, stappen van 5),
 * meteen toegepast en bewaard, met een klein voorbeeld en "Herstel standaardwaarden". Alleen de vlakken worden doorzichtig, nooit tekst.
 */
function TransparencyCard() {
  const s = AppStore.db.settings; const p = usePal(); const slot = useSlot()
  const set = (k: 'bgCards' | 'bgImage', v: number) => { AppStore.dbRaw.settings[k] = v; Ui.commit() }
  const sample = famousImages('franklin')?.[slot]
  // het voorbeeld toont de achtergrond die nu actief is, anders een vast voorbeeldbeeld
  const src = useBgSource() ?? sample?.p ?? sample?.t ?? null
  const day = tr('today'); const dayCap = day.charAt(0).toUpperCase() + day.slice(1)
  return (
    <SCard title={tr('bg_card_title')} text={tr('bg_card_sub')} testId="transparantie">
      <PctSlider id="bg-cards" label={tr('bg_cards_label')} desc={tr('bg_cards_desc')} value={s.bgCards} max={BG_CARDS_MAX} onValue={v => set('bgCards', v)} />
      <PctSlider id="bg-image" label={tr('bg_image_label')} desc={tr('bg_image_desc')} value={s.bgImage} max={100} onValue={v => set('bgImage', v)} />
      <div class="bgprev" role="img" aria-label={tr('bg_preview')} data-testid="transparantie-voorbeeld" style={{ background: p.bg }}>
        {src != null && <img src={src} alt="" style={{ opacity: s.bgImage / 100 }} />}
        <div class="bgprev-in" style={cardVars(p, s.bgCards)}>
          <div class="bgprev-bar"><span>{dayCap}</span></div>
          <div class="bgprev-card"><span class="bgprev-dot" />{tr('bg_sample_habit')}<span class="bgprev-time">07:00</span></div>
          <div class="bgprev-card"><span class="bgprev-dot" />{tr('bg_sample_habit2')}<span class="bgprev-time">18:00</span></div>
        </div>
      </div>
      <p class="scard-text" style={{ margin: '8px 0 12px' }}>{tr('bg_when_note')}</p>
      <Btn text={tr('bg_reset')} class="full" testId="transparantie-herstel" onClick={() => {
        const d = AppStore.dbRaw.settings; d.bgCards = BG_DEFAULTS.cards; d.bgImage = BG_DEFAULTS.image; Ui.commit()
      }} />
    </SCard>
  )
}

/** Schuifje in stappen van 5 % met het percentage ernaast. */
function PctSlider({ id, label, desc, value, max, onValue }: { id: string; label: string; desc: string; value: number; max: number; onValue: (v: number) => void }) {
  return (
    <div class="pct" style={{ marginBottom: 14 }}>
      <div class="row" style={{ alignItems: 'baseline' }}>
        <label for={id} class="grow" style={{ fontWeight: 600, color: 'var(--ink)', fontSize: 15 }}>{label}</label>
        <span aria-hidden="true" style={{ color: 'var(--ink)', fontVariantNumeric: 'tabular-nums', fontWeight: 600, fontSize: 15 }}>{value}%</span>
      </div>
      <p class="scard-text" id={id + '-d'} style={{ margin: '0 0 4px' }}>{desc}</p>
      <input id={id} type="range" min={0} max={max} step={BG_STEP} value={value} aria-describedby={id + '-d'} aria-valuetext={value + '%'} data-testid={id}
        onInput={e => onValue(clampPct(Number((e.currentTarget as HTMLInputElement).value), 0, max))} />
    </div>
  )
}

function DayPlannerCard() {
  const s = AppStore.db.settings
  return (
    <SCard title={tr('day_planner')}>
      <PillGroup label={tr('day_planner')} testId="dagweergave" value={s.dayView === 'large' ? 'large' : 'compact'}
        options={[{ value: 'compact', text: tr('view_compact') }, { value: 'large', text: tr('view_large') }]}
        onPick={v => { s.dayView = v; Ui.commit() }} />
      <p class="scard-text" style={{ margin: '10px 0 0' }}>{tr('only_for_the_day_tab')}</p>
    </SCard>
  )
}

function FontCard() {
  const s = AppStore.db.settings; const font = s.dayFont === 'standard' ? 'standard' : 'hand'
  const size = DayTokens.of(s.dayView).nameSp * dayFontScale(font)
  return (
    <SCard title={tr('day_planner_font')}>
      <PillGroup label={tr('day_planner_font')} testId="lettertype" value={font}
        options={[{ value: 'hand', text: tr('font_handwritten'), testId: 'lettertype-hand' }, { value: 'standard', text: tr('font_standard'), testId: 'lettertype-standard' }]}
        onPick={v => { s.dayFont = v; Ui.commit() }} />
      <div class="font-sample" data-testid="lettertype-voorbeeld" aria-hidden="true"
        style={{ fontFamily: dayFontFamily(font), fontSize: size, fontWeight: font === 'hand' ? 600 : 400 }}>{tr('font_sample')}</div>
    </SCard>
  )
}

/* ---------------- Categorieën ---------------- */

/**
 * Per categorie: icoonknop, naam met het aantal habits eronder, de schakelaar "Gepauzeerd" (briefing 7) en ⋯ (onderblad met Bewerken,
 * Icoon kiezen, Verwijderen). Vegen naar rechts of links toont Bewerken of Verwijderen; een veeg alleen doet nooit iets.
 * Verwijderen vraagt altijd eerst; de habits krijgen "Geen categorie" (ongedaan maken kan daarna nog).
 */
function CategoriesCard() {
  const db = AppStore.db
  const [newName, setNewName] = useState('')
  const [editId, setEditId] = useState<string | null>(null); const [delId, setDelId] = useState<string | null>(null)
  const add = () => {
    if (newName.trim() === '') return
    if (AppStore.dbRaw.addCategory(newName) != null) { setNewName(''); Ui.commit() } else Ui.fb = tr('that_category_already_exists')
  }
  const remove = (id: string) => {
    const c = db.categories.find(x => x.id === id); if (!c) return
    const name = c.name(db.lang)
    const removed = db.deleteCategory(id, null); if (!removed) return
    Ui.resetFilters(id); Ui.commit()
    void Ui.toast(tr('category_0_deleted_its_habits_now', name), tr('undo')).then(acted => { if (acted) { AppStore.dbRaw.undoDeleteCategory(removed); Ui.commit() } })
  }
  const editCat = db.categories.find(c => c.id === editId)
  const delCat = db.categories.find(c => c.id === delId)
  return (
    <SCard title={tr('categories')} text={tr('category_pause_explanation')} testId="categorieen">
      {db.categories.slice().map(c => {
        const name = c.name(db.lang); const paused = db.isCategoryPaused(c.id)
        return (
          <SwipeCard key={c.id} onEdit={() => setEditId(c.id)} onDelete={() => setDelId(c.id)} editButton={tr('category_action_edit')}
            editLabel={tr('category_action_edit') + ': ' + name} deleteLabel={tr('category_action_delete') + ': ' + name} class="cat-swipe">
            <div class="cat-row" data-testid="categorie">
              <EmojiButton emoji={c.emoji} fallback={DEFAULT_CATEGORY_ICON} description={tr('category_icon_for_0', name)} size={34} clearable plusWhenEmpty={false} onPick={e => { c.emoji = e; Ui.commit() }} />
              <span class="grow" style={{ minWidth: 0 }}>
                <span class="ellipsis" style={{ display: 'block', fontSize: 16, color: 'var(--ink)' }}>{name}</span>
                <span class="count" style={{ display: 'block' }}>{trn('n_habits', db.categoryUsage(c.id))}</span>
              </span>
              <button type="button" role="switch" aria-checked={paused} class="cat-pause" data-testid="categorie-pauze"
                aria-label={tr('category_paused_switch') + ': ' + name} onClick={() => { AppStore.dbRaw.setCategoryPaused(c.id, !paused); Ui.commit() }}>
                <span class={'switch' + (paused ? ' on' : '')} aria-hidden="true" />
                <span class="cat-pause-label" aria-hidden="true">{tr('category_paused_switch')}</span>
              </button>
              {/* briefing 17: geen menu meer; Bewerken en Verwijderen via vegen, en voor de schermlezer via deze knoppen */}
              <button type="button" class="sr" data-testid="categorie-hernoemen" onClick={() => setEditId(c.id)}>{tr('category_action_edit') + ': ' + name}</button>
              <button type="button" class="sr" data-testid="categorie-verwijderen" onClick={() => setDelId(c.id)}>{tr('category_action_delete') + ': ' + name}</button>
            </div>
          </SwipeCard>
        )
      })}
      <div class="cat-add">
        <input value={newName} maxLength={40} placeholder={tr('new_category')} aria-label={tr('new_category')} enterkeyhint="done" data-testid="nieuwe-categorie"
          onInput={e => setNewName((e.currentTarget as HTMLInputElement).value.slice(0, 40))}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
        <Btn text={tr('add')} primary enabled={newName.trim() !== ''} testId="categorie-toevoegen" onClick={add} />
      </div>
      {editCat && <CategoryEditSheet id={editCat.id} onClose={() => setEditId(null)} />}
      {delCat && (
        <BottomSheet onClose={() => setDelId(null)} label={tr('category_delete_title')} testId="categorie-verwijder-vraag">
          <h2 class="sheet-title">{tr('category_delete_title')}</h2>
          <p class="sheet-sub">{tr('category_delete_message', delCat.name(db.lang), trn('n_habits', db.categoryUsage(delCat.id)))}</p>
          <div class="sheet-row2">
            <button type="button" class="btn" onClick={() => setDelId(null)}>{tr('category_delete_cancel')}</button>
            <button type="button" class="btn danger-fill" data-testid="categorie-verwijder-ja" onClick={() => { const id = delCat.id; setDelId(null); remove(id) }}>{tr('category_delete_confirm')}</button>
          </div>
        </BottomSheet>
      )}
    </SCard>
  )
}

/** Briefing 7: naam van een categorie wijzigen; Opslaan kan niet bij een lege of dubbele naam. */
function CategoryEditSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const db = AppStore.db; const c = db.categories.find(x => x.id === id)
  const [name, setName] = useState(c?.name(db.lang) ?? '')
  if (!c) return null
  const t = name.trim().toLowerCase()
  const dup = db.categories.some(x => x.id !== id && x.name(db.lang).trim().toLowerCase() === t)
  const ok = t !== '' && !dup
  const save = () => { if (ok && db.renameCategory(id, name)) { onClose(); Ui.commit() } }
  return (
    <BottomSheet onClose={onClose} label={tr('category_edit_title')} testId="categorie-bewerken">
      <h2 class="sheet-title">{tr('category_edit_title')}</h2>
      <TextField value={name} onValue={v => setName(v.slice(0, 40))} max={40} label={tr('name')} autoFocus radius={12} enterKey="done" onEnter={save} testId="categorie-naam" />
      <p class="sheet-warn" role="status" aria-live="polite">{dup ? tr('that_name_already_exists_or_is') : ''}</p>
      <div class="sheet-row2">
        <button type="button" class="btn" onClick={onClose}>{tr('cancel_short')}</button>
        <button type="button" class="btn primary" disabled={!ok} data-testid="categorie-opslaan" onClick={save}>{tr('save')}</button>
      </div>
    </BottomSheet>
  )
}

/* ---------------- Herinneringen in je agenda (alleen web) ---------------- */

/** Uitleg, de gele statusbox als het bestand verouderd is (of "nog geen agendabestand"), de downloadknop en "Hoe werkt dit?". */
function CalendarCard() {
  const db = AppStore.db
  const [, bump] = useState(0); const [how, setHow] = useState(false)
  const n = Calendar.reminders(db).length
  const last = lastCalendar()
  const changed = last != null && last.fp !== Calendar.fingerprint(db)
  const when = last ? new Date(last.at).toLocaleString(db.lang, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : ''
  return (
    <SCard title={webText('cal_title')} text={tr('cal_intro2')} testId="agenda">
      {n === 0 ? <p class="scard-text">{webText('cal_none')}</p>
        : last == null ? <p class="scard-text" data-testid="agenda-geen">{tr('cal_no_file')}</p>
        : changed && (
          <div class="status-amber" role="status" data-testid="agenda-gewijzigd">
            <b>{tr('cal_outdated_title')}</b>{tr('cal_outdated', when, n)}
          </div>
        )}
      <Btn text={tr('cal_remake')} primary enabled={n > 0} testId="agenda-maken" class="full" onClick={() => { void saveCalendar().then(() => bump(x => x + 1)) }} />
      <div class="howto">
        <button type="button" aria-expanded={how} data-testid="agenda-uitleg" onClick={() => setHow(!how)}>
          {tr('cal_how_title')}<SvgPaths paths={CHEVRON_DOWN} size={18} style={{ transform: how ? 'rotate(180deg)' : undefined, transition: 'transform 160ms' }} />
        </button>
        {how && <p class="scard-text" style={{ margin: '2px 0 0' }}>{tr('cal_how_short')}</p>}
      </div>
    </SCard>
  )
}

/** Geluid bij doorstrepen (briefing 8: onder Dag) met een testknop. */
function SoundCard() {
  const s = AppStore.db.settings
  return (
    <section class="scard" style={{ padding: '6px 16px 12px' }}>
      <SwitchLine title={tr('sound_when_ticking_off')} desc={tr('a_short_soft_strike_through_sound')} checked={s.sound} onChange={on => { s.sound = on; Ui.commit() }} />
      <Btn text={tr('test_sound')} testId="test-geluid" enabled={s.sound} onClick={() => Feedback.pencil(true)} />
    </section>
  )
}

/** Meldingen: op het web bestaan geen meldingen; de pauze staat hier alleen als die aan staat (bijv. na een import van de telefoon). */
function PauseCard() {
  const db = AppStore.db; const s = db.settings
  if (!s.paused) return null
  return (
    <section class="scard" style={{ padding: '6px 16px' }}>
      <SwitchLine title={tr('pause')} desc={tr('a_moment_of_rest_no_notifications')} checked={s.paused} onChange={on => {
        Planner.setPaused(db, AppStore.rt, on, Date.now()); Ui.commit()
        Ui.fb = on ? tr('pause_is_on') : tr('reminders_follow_your_plan_again')
      }} />
    </section>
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
    <SCard title={tr('export_import')} text={tr('includes_habits_categories_people_daily_rhythms')}>
      <div class="flow">
        <Btn text={tr('export')} testId="exporteren" onClick={() => startExport('download')} />
        <Btn text={tr('import')} testId="importeren" onClick={() => startImport('full')} />
        <Btn text={webText('share')} testId="delen" onClick={() => startExport('share')} />
      </div>
      <p class="scard-text" data-testid="laatste-export" style={{ margin: '10px 0 0' }}>{when != null ? tr('last_export_0', when) : tr('last_export_never')}</p>
      <p class="scard-text" style={{ margin: '6px 0 0' }}>{tr('web_data_note')}</p>
    </SCard>
  )
}

/* ---------------- 7b: Personen delen (briefing 9: dezelfde export- en importflow als Gegevensbeheer) ---------------- */

function PersonsCard() {
  const db = AppStore.db; const c = ownCounts(db)
  const [file, setFile] = useState<PersonsFile | null>(null)
  const exportNow = () => startExport('download', 'persons')
  const importNow = () => startImport('persons', setFile)
  return (
    <SCard title={tr('persons_title')} text={tr('persons_share_intro')} testId="personen-delen">
      <p class="scard-text" style={{ color: 'var(--ink)', fontWeight: 600 }} data-testid="personen-telling">{trn('own_persons_n', c.persons) + ' · ' + trn('n_habits', c.habits)}</p>
      <Btn text={tr('persons_export')} primary enabled={c.persons > 0} testId="personen-exporteren" class="full" onClick={exportNow} />
      {c.persons === 0 && <p class="scard-text" style={{ margin: '6px 0 0' }}>{tr('persons_none')}</p>}
      <Btn text={tr('persons_import')} testId="personen-importeren" class="full" style={{ marginTop: 8 }} onClick={importNow} />
      {file && <PersonsImportSheet file={file} onClose={() => setFile(null)} />}
    </SCard>
  )
}

/** Overzicht vooraf (Nieuw en Overgeslagen); er verandert niets vóór "Importeer {n}". */
function PersonsImportSheet({ file, onClose }: { file: PersonsFile; onClose: () => void }) {
  const plan = planImport(AppStore.db, file); const n = plan.fresh.length + plan.loose.length, m = plan.skipped.length
  const go = () => {
    if (n === 0) return
    const added = applyImport(AppStore.dbRaw, file); onClose()
    if (added > 0) Ui.commit()
    Ui.fb = trn('persons_added_n', added)
  }
  const list = (label: string, names: string[], testId: string) => names.length > 0 && (
    <div class="imp-list" data-testid={testId}><div>{label}</div><ul>{names.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
  )
  return (
    <BottomSheet onClose={onClose} label={tr('persons_import')} testId="personen-import">
      <h2 class="sheet-title">{tr('persons_import')}</h2>
      <p class="sheet-sub" data-testid="personen-import-overzicht">{tr('persons_summary', trn('persons_new_n', plan.fresh.length), trn('persons_skipped_n', m)) + (plan.loose.length > 0 ? ' · ' + trn('n_habits', plan.loose.length) : '')}</p>
      {list(tr('persons_new_label'), plan.fresh.map(p => p.name), 'personen-nieuw')}
      {list(tr('persons_skipped_label'), plan.skipped.map(p => p.name), 'personen-overgeslagen')}
      {list(tr('persons_loose_label'), plan.loose.map(h => h.name), 'personen-losse-habits')}
      {n === 0 && <p class="sheet-sub" data-testid="personen-niets">{tr('persons_nothing_new')}</p>}
      <div class="sheet-row2">
        <button type="button" class="btn" onClick={onClose}>{tr('cancel_short')}</button>
        <button type="button" class="btn primary" disabled={n === 0} data-testid="personen-importeer" onClick={go}>{tr('persons_import_n', n)}</button>
      </div>
    </BottomSheet>
  )
}

/* ---------------- 7.1: Standaardinhoud, Opruimen, Opnieuw beginnen ---------------- */

function DefaultContentCard() {
  const [ask, setAsk] = useState(false)
  return (
    <SCard title={tr('default_content')} text={tr('restore_intro')} testId="standaardinhoud">
      <Btn text={tr('restore_default_content')} testId="herstel-knop" class="full" onClick={() => setAsk(true)} />
      {ask && (
        <BottomSheet onClose={() => setAsk(false)} label={tr('restore_default_content_2')} testId="herstel-vraag">
          <h2 class="sheet-title">{tr('restore_default_content_2')}</h2>
          <p class="sheet-sub" style={{ whiteSpace: 'pre-line' }}>{tr('the_original_people_in_inspiration_and')}</p>
          <div class="sheet-row2">
            <button type="button" class="btn" onClick={() => setAsk(false)}>{tr('cancel_short')}</button>
            <button type="button" class="btn primary" data-testid="herstel-ja" onClick={() => {
              AppStore.dbRaw.restoreDefaults(); Ui.commit(); setAsk(false); Ui.fb = tr('default_content_restored_your_own_content')
            }}>{tr('restore')}</button>
          </div>
        </BottomSheet>
      )}
    </SCard>
  )
}

/** "oudste van maart" (met jaartal als het niet dit jaar is), met de maandnamen uit de vertalingen. */
function oldestLabel(date: string, now: string): string {
  const m = parseInt(date.slice(5, 7), 10); const y = date.slice(0, 4)
  return tr('oldest_from_0', tr('month_name_' + m) + (y !== now.slice(0, 4) ? ' ' + y : ''))
}

function CleanupCard() {
  const db = AppStore.db; const t = today()
  const [kind, setKind] = useState<CleanKind | null>(null)
  const rows: [CleanKind, string, string][] = [['checks', 'habits_done', 'records_n'], ['tasks', 'finished_todos', 'items_n']]
  return (
    <SCard title={tr('cleanup_title')} text={tr('cleanup_intro')} testId="opruimen">
      {rows.map(([k, title, unit]) => {
        const st = cleanStats(db, k, t)
        return (
          <div key={k} class="clean-row" data-testid={'opruimen-rij-' + k}>
            <div class="grow" style={{ minWidth: 0 }}>
              <div>{tr(title)}</div>
              <div>{st.total === 0 ? trn(unit, 0) : trn(unit, st.total) + ' · ' + oldestLabel(st.oldest!, t)}</div>
            </div>
            <Btn text={st.total === 0 ? tr('cleanup_nothing') : tr('cleanup_button')} enabled={st.total > 0} testId={'opruimen-' + k} onClick={() => setKind(k)} />
          </div>
        )
      })}
      {kind && <CleanupSheet kind={kind} onClose={() => setKind(null)} />}
    </SCard>
  )
}

/** Opruimvenster: drie keuzes als radiogroep met aantallen, live waarschuwing, Annuleer en "Verwijder N" (rood). */
function CleanupSheet({ kind, onClose }: { kind: CleanKind; onClose: () => void }) {
  const t = today(); const st = cleanStats(AppStore.db, kind, t)
  const [choice, setChoice] = useState<CleanChoice>(DEFAULT_CHOICE)
  const n = st.counts[choice]
  const labels: Record<CleanChoice, string> = { d30: tr('older_than_30'), d90: tr('older_than_90'), all: tr('cleanup_all') }
  const title = tr(kind === 'checks' ? 'cleanup_checks_title' : 'cleanup_tasks_title')
  const go = () => {
    if (n === 0) return
    const done = runCleanup(AppStore.dbRaw, kind, choice, t); onClose(); Ui.commit()
    Ui.fb = done > 0 ? tr('cleared_0', done) : tr('nothing_to_clear')
  }
  const pick = (i: number) => setChoice(CLEAN_CHOICES[(i + CLEAN_CHOICES.length) % CLEAN_CHOICES.length])
  return (
    <BottomSheet onClose={onClose} label={title} testId="opruimen-vraag">
      <h2 class="sheet-title">{title}</h2>
      <p class="sheet-sub">{tr(kind === 'checks' ? 'cleanup_checks_text' : 'cleanup_tasks_text')}</p>
      <div role="radiogroup" aria-label={title} style={{ marginBottom: 6 }}
        onKeyDown={e => {
          const i = CLEAN_CHOICES.indexOf(choice)
          if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); pick(i + 1) }
          if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); pick(i - 1) }
        }}>
        {CLEAN_CHOICES.map(c => (
          <button key={c} type="button" role="radio" aria-checked={c === choice} tabIndex={c === choice ? 0 : -1} class="sheet-radio" data-testid={'opruimen-' + c}
            onClick={() => setChoice(c)}>
            <span class="dot" aria-hidden="true" /><span>{labels[c]}</span><span class="n">{st.counts[c]}</span>
          </button>
        ))}
      </div>
      <p class="sheet-warn" role="status" aria-live="polite" data-testid="opruimen-waarschuwing">
        {n === 0 ? tr('cleanup_nothing') : trn(kind === 'checks' ? 'cleanup_warn_records' : 'cleanup_warn_items', n)}
      </p>
      <div class="sheet-row2">
        <button type="button" class="btn" onClick={onClose}>{tr('cancel_short')}</button>
        <button type="button" class="btn danger-fill" disabled={n === 0} data-testid="opruimen-ja" onClick={go}>{tr('delete_n', n)}</button>
      </div>
    </BottomSheet>
  )
}

function StartOverCard() {
  const [ask, setAsk] = useState(false)
  return (
    <SCard title={tr('start_over')} text={tr('reset_explain')} danger testId="opnieuw-beginnen">
      <Btn text={tr('reset_to_default')} testId="reset-knop" class="full danger-fill" onClick={() => setAsk(true)} />
      {ask && <ResetSheet onClose={() => setAsk(false)} />}
    </SCard>
  )
}

/** Alles wissen: pas na exact "RESET" (hoofdlettergevoelig). "Eerst exporteren" staat boven de knoppen. */
function ResetSheet({ onClose }: { onClose: () => void }) {
  const [typed, setTyped] = useState('')
  const ok = typed === 'RESET'
  const go = () => {
    if (!ok) return
    onClose()
    AppStore.resetAll(); Ui.resetState(); Ui.commit(); void Photos.clear()      // H: ook alle eigen achtergrondfoto's
    Ui.fb = tr('reset_done')            // na de reset: in de (nieuwe) taal van het toestel
  }
  return (
    <BottomSheet onClose={onClose} label={tr('reset_title')} testId="reset-vraag">
      <h2 class="sheet-title danger">{tr('reset_title')}</h2>
      <p class="sheet-sub" style={{ marginBottom: 6 }}>{tr('reset_intro')}</p>
      <ul class="sheet-list">
        <li>{tr('reset_list_1')}</li><li>{tr('reset_list_2')}</li><li>{tr('reset_list_3')}</li><li>{tr('reset_list_4')}</li>
      </ul>
      <label class="sheet-label" for="reset-in">{tr('reset_type_label')}</label>
      <div class="sheet-field" data-testid="reset-invoer">
        <input id="reset-in" value={typed} placeholder="RESET" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck={false} enterkeyhint="done"
          ref={el => { if (el && !el.dataset.f) { el.dataset.f = '1'; setTimeout(() => el.focus(), 30) } }}
          onInput={e => setTyped((e.currentTarget as HTMLInputElement).value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); go() } }} />
      </div>
      <p class="sheet-warn" style={{ minHeight: 0 }}>{tr('reset_warn')}</p>
      <button type="button" class="btn" data-testid="reset-exporteren" onClick={() => { onClose(); startExport('download') }}>{tr('export_first')}</button>
      <div class="sheet-row2" style={{ marginTop: 8 }}>
        <button type="button" class="btn" onClick={onClose}>{tr('cancel_short')}</button>
        <button type="button" class="btn danger-fill" disabled={!ok} data-testid="reset-ja" onClick={go}>{tr('reset_button')}</button>
      </div>
    </BottomSheet>
  )
}

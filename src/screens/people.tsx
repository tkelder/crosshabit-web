/*
 * Tabblad Inspiratie (ScreenPeople.kt): bekende en eigen personen met hun habits. Maakt nooit meldingen.
 * 5.1: één compacte kopregel: zoekbalk, sorteericoon en de plusknop. 5.6: meerdere personen tegelijk open; blijft open bij
 * wisselen van tabblad (Ui.openPersons). 4.9: het dagschema blijft bewaard maar wordt niet getoond; alleen de habits.
 */
import type { ComponentChildren, JSX } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import type { Habit, Person } from '../core/model'
import { tr } from '../core/i18n'
import { personMatches } from '../core/search'
import { HabitLinks } from '../core/links'
import { planLabel } from '../core/labels'
import { DEFAULT_PERSON_ICON } from '../core/content'
import {
  Body, Btn, DeviceHints, EmojiButton, HabitRow, Legend, Muted, ReorderColumn, SearchField, SortIcon, SvgPaths, SwipeCard,
  TextField, CHECK, LOCK, TheaterIcon, Dialog, TextBtn, scrollElementToTop, useEscape,
} from '../ui'
import { Photos, preparePhoto } from '../core/photos'
import { PHOTO_H, PHOTO_MAX_MB, PHOTO_QUALITY, PHOTO_W, famousImages } from '../core/backgrounds'
import { today } from '../core/dates'
import { playArrive } from './today'
import type { DragHandle } from '../ui'
import { LibraryToggle } from './people-library'
import { openEditHabit } from './habits-edit'
import { Expand, FoldAllButton } from './month-card'
import { PersonAddBar, justAddedToPerson } from './person-add'

export function PeopleScreen() {
  const db = AppStore.db; void Ui.version.value
  const [editing, setEditing] = useState<string | null>(null)              // inline: alleen naam en rol
  const [query, setQuery] = useState('')
  // tijdens zoeken staan de treffers uitgeklapt; wat je dan zelf inklapt, onthouden we tot de zoekterm verandert
  const [foldedInSearch, setFoldedInSearch] = useState<ReadonlySet<string>>(new Set())
  const onQuery = (v: string) => { setQuery(v); setFoldedInSearch(new Set()) }
  const [searchFocused, setSearchFocused] = useState(false)
  const [showHint] = useState(() => DeviceHints.firstOpenings('hint-people'))   // eigen teller, los van die in Habits
  const q = query.trim()
  const shown = db.sortedPersons(q === '' ? [...db.persons] : db.persons.filter(p => personMatches(p, q, db.lang)))
  // de volgorde komt uit het sorteermenu; 5.2: bij "Handmatig" (en niet tijdens zoeken) versleep je personen zelf
  const reorder = (from: number, to: number) => { if (AppStore.dbRaw.settings.personSort === 'manual' && q === '') { AppStore.dbRaw.movePerson(from, to); Ui.commit() } }
  return (
    <div data-testid="personen">
      {/* briefing 14: altijd zichtbaar bovenaan, boven de zoekregel */}
      <NewPersonCard />
      <div class="row search-sticky" style={{ width: '100%', paddingBottom: 8 }}>
        <PeopleSearch query={query} onQuery={onQuery} onFocus={setSearchFocused} />
        {/* 5.8 (punt 15): alle personen in- of uitklappen, links van het sorteericoon (zelfde knop als in Maand) */}
        <FoldAllButton anyOpen={shown.length > 0 && shown.every(p => Ui.isPersonOpen(p.id))} enabled={q === ''} testId="personen-alles" onClick={() => {
          const open = shown.length > 0 && shown.every(p => Ui.isPersonOpen(p.id)); shown.forEach(p => Ui.setPersonOpen(p.id, !open))
        }} />
        <SortIcon current={db.settings.personSort} onPick={k => db.setPersonSort(k)} />
      </div>
      {db.persons.length === 0
        ? null
        : (showHint && <Muted text={tr('tap_a_person_for_the_habits')} size={12} style={{ paddingBottom: 8 }} />)}
      {q !== '' && shown.length === 0 && <Muted text={tr('no_people_found_for_0', q)} size={14} style={{ padding: '8px 4px' }} />}
      <ReorderColumn items={shown} keyOf={p => p.id} onMove={reorder} render={(person, _dragging, handle) => (
        <div ref={el => { if (el && JustAddedPerson.id === person.id) { JustAddedPerson.id = null; playArrive(el) } }}>
        <PersonCard person={person} isOpen={q !== '' ? !foldedInSearch.has(person.id) : Ui.isPersonOpen(person.id)} isEditing={editing === person.id} handle={q === '' ? handle : undefined}
          onToggle={() => {
            if (q === '') { Ui.togglePerson(person.id); return }
            const n = new Set(foldedInSearch); if (n.has(person.id)) n.delete(person.id); else n.add(person.id); setFoldedInSearch(n)
          }} onEdit={() => setEditing(person.id)} onEditDone={() => setEditing(null)}
          onDelete={() => {
            const d = AppStore.dbRaw; const name = person.name(d.lang); const removed = d.deletePerson(person.id); if (removed == null) return; Ui.commit()
            // H: de eigen achtergrondfoto gaat mee, maar pas als Ongedaan maken voorbij is
            void Ui.toast(tr('0_deleted_2', name), tr('undo')).then(undo => {
              if (undo) { AppStore.dbRaw.undoDeletePerson(removed); Ui.commit() } else if (AppStore.dbRaw.person(person.id) == null) void Photos.remove(person.id)
            })
          }} />
        </div>
      )} />
      {/* 4.9: zolang je zoekt, blijft de zoekbalk bovenaan staan: genoeg ruimte eronder, ook als er weinig treffers zijn */}
      {(q !== '' || searchFocused) && <div data-testid="zoekruimte" style={{ height: Ui.viewport?.height ?? window.innerHeight }} />}
    </div>
  )
}

/* ---------------- briefing 14: nieuw rolmodel ---------------- */

/** Briefing 17 (9): de persoon die net is opgeslagen; zijn kaart verschijnt met dezelfde animatie als een habit in Dag. */
const JustAddedPerson = { id: null as string | null }

/** Naam al in gebruik (zonder hoofdletters en spaties aan de randen)? */
export function personNameTaken(name: string, lang: string): boolean {
  const n = name.trim().toLocaleLowerCase(); if (n === '') return false
  return AppStore.db.persons.some(p => p.name(lang).trim().toLocaleLowerCase() === n)
}

/**
 * Kaart "Nieuw rolmodel" (U11: met microfoon in beide velden): rond icoon (36 px, standaard het persoonicoon) in het veld Naam, daaronder Omschrijving (= de rol) met
 * een groen vinkje. Opslaan met Enter in een van beide velden of het vinkje; naam verplicht en uniek. Daarna leeg, focus terug in Naam.
 */
function NewPersonCard() {
  const db = AppStore.db
  const [name, setName] = useState(''); const [about, setAbout] = useState(''); const [icon, setIcon] = useState<string | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const dup = personNameTaken(name, db.lang)
  const ok = name.trim() !== '' && !dup
  // U2 (11 dec): het vinkje is groen zodra er tekst staat; zonder geldige naam zet een tik de focus in Naam
  const filled = ok || about.trim() !== ''
  const save = () => {
    if (!ok) { nameRef.current?.focus(); return }
    const d = AppStore.dbRaw; const n = name.trim()
    const pr = d.addPerson(n, []); d.setPersonNameAndRole(pr.id, n, about.trim())
    d.setPersonEmoji(pr.id, icon ?? DEFAULT_PERSON_ICON)
    JustAddedPerson.id = pr.id; Ui.commit()
    Ui.fb = tr('person_add_habits_to_0', n)          // A2 (11 dec): toast onderin
    setName(''); setAbout(''); setIcon(null); nameRef.current?.focus()
  }
  return (
    <section class="newperson" data-testid="nieuw-rolmodel" aria-labelledby="nieuw-rolmodel-titel">
      <h2 id="nieuw-rolmodel-titel" class="newperson-title">{tr('person_new_title')}</h2>
      <TextField value={name} onValue={v => setName(v.slice(0, 60))} max={60} label={tr('person_name_label')} mic={tr('person_name_label')} inputRef={nameRef} capitalize="words"
        enterKey="done" onEnter={save} testId="nieuw-rolmodel-naam" class="newperson-name"
        inputAttrs={{ 'aria-invalid': dup ? 'true' : undefined, 'aria-describedby': dup ? 'nieuw-rolmodel-dubbel' : undefined } as JSX.HTMLAttributes<HTMLInputElement>}
        leading={<EmojiButton emoji={icon ?? DEFAULT_PERSON_ICON} fallback={DEFAULT_PERSON_ICON} description={tr('person_icon_pick_description')} size={36} onPick={e => setIcon(e)} />} />
      <div id="nieuw-rolmodel-dubbel" class="newperson-err" role="status" aria-live="polite">{dup ? tr('person_name_duplicate') : ''}</div>
      <TextField value={about} onValue={v => setAbout(v.slice(0, 80))} max={80} label={tr('person_description_label')} mic={tr('person_description_label')} capitalize="sentences" enterKey="done" onEnter={save}
        testId="nieuw-rolmodel-omschrijving"
        trailing={<button type="button" class="newperson-save" aria-label={tr('person_save_description')} disabled={!filled} data-testid="nieuw-rolmodel-opslaan"
          onClick={save}><SvgPaths paths={CHECK} size={26} stroke={2.6} color={filled ? 'var(--green)' : 'var(--disabled-fg)'} /></button>} />
    </section>
  )
}

/* ---------------- zoekbalk ---------------- */

/** Zoekbalk in de kopregel: zelfde stijl als het zoekveld in Habits. Schuift bij focus (en bij leeg ↔ niet leeg) naar boven. */
function PeopleSearch({ query, onQuery, onFocus }: { query: string; onQuery: (v: string) => void; onFocus: (f: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null); const input = useRef<HTMLInputElement>(null)
  const empty = query === ''
  useEffect(() => {
    const t = setTimeout(() => { if (box.current && document.activeElement === input.current) scrollElementToTop(box.current, 8) }, 60)
    return () => clearTimeout(t)
  }, [empty])
  return (
    <div ref={box} class="grow">
      {/* placeholder op één regel met … (maxLines = 1, Ellipsis) */}
      <style>{'.people-search input { text-overflow: ellipsis; }'}</style>
      <SearchField class="people-search" value={query} onValue={onQuery} max={60} placeholder={tr('search_people')} inputRef={input} onFocusChange={onFocus} />
    </div>
  )
}

/* ---------------- naam en rol ---------------- */

/**
 * Compacte bewerking van alleen naam en rol, met ✓ Bevestigen en Annuleren. Ook voor een nieuwe persoon ([keepOpen]: na opslaan
 * zijn de velden leeg en staat de cursor weer in naam). Enter in naam → naar rol; Enter in rol = Bevestigen. Zonder naam gebeurt
 * er niets. Bevestigen is #7895AC zolang naam of rol geselecteerd is, anders donker beige (punt 10).
 */
function NameRoleEditor({ initName, initRole, onCancel, onSave, keepOpen = false, extra }: {
  initName: string; initRole: string; onCancel: () => void; onSave: (name: string, role: string) => void; keepOpen?: boolean; extra?: ComponentChildren }) {
  const [name, setName] = useState(initName); const [role, setRole] = useState(initRole); const [focused, setFocused] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null); const roleRef = useRef<HTMLInputElement>(null)
  useEscape(onCancel)
  const save = () => {
    const n = name.trim(); if (n === '') { nameRef.current?.focus(); return }
    onSave(n, role.trim())
    if (keepOpen) { setName(''); setRole(''); nameRef.current?.focus() }
  }
  const onFocus = (f: boolean) => { if (f) setFocused(true); else setTimeout(() => setFocused(document.activeElement === nameRef.current || document.activeElement === roleRef.current), 0) }
  return (
    <div style={{ width: '100%' }} data-testid={keepOpen ? 'persoon-invoer' : undefined}>
      <TextField value={name} onValue={setName} max={60} label={tr('name')} mic={tr('name')} capitalize="words" radius={10} bg="var(--surface)" inputRef={nameRef} autoFocus={keepOpen}
        enterKey="next" onEnter={() => { if (name.trim() !== '') roleRef.current?.focus() }} onFocusChange={onFocus} testId="persoon-naam" />
      <TextField value={role} onValue={setRole} max={60} label={tr('person_description_label')} placeholder={tr('for_example_composer')} mic={tr('person_description_label')} capitalize="sentences" radius={10} bg="var(--surface)" style={{ marginTop: 6 }}
        inputRef={roleRef} enterKey="done" onEnter={save} onFocusChange={onFocus} testId="persoon-rol" />
      {extra}
      <div class="row" style={{ paddingTop: 6, gap: 8 }}>
        {/* U9 (11 dec): Annuleren links, Bevestigen rechts */}
        <Btn text={tr('cancel')} class="grow" onClick={onCancel} />
        <button type="button" class={'btn grow confirm-person' + (focused ? ' focused' : '')} data-testid="persoon-bevestigen" aria-disabled={name.trim() === ''}
          onPointerDown={e => e.preventDefault()} onClick={save}>{'✓  ' + tr('confirm')}</button>
      </div>
    </div>
  )
}

/* ---------------- persoonskaart ---------------- */

function PersonCard({ person, isOpen, isEditing, handle, onToggle, onEdit, onEditDone, onDelete }: {
  person: Person; isOpen: boolean; isEditing: boolean; handle?: DragHandle; onToggle: () => void; onEdit: () => void; onEditDone: () => void; onDelete: () => void }) {
  const db = AppStore.db; const name = person.name(db.lang); const about = person.about(db.lang); const emoji = person.emoji()
  const habits = person.habitIds.map(id => db.habit(id)).filter((h): h is Habit => h != null)
  // D (11 dec): deze persoon wordt vandaag uitgeprobeerd (altijd de echte vandaag)
  const trying = db.overridePerson(today())?.id === person.id
  // H (11 dec): eigen achtergrondfoto (alleen eigen personen); pas bij Bevestigen opgeslagen. null = ongewijzigd, blob null = verwijderen
  const [bg, setBg] = useState<{ blob: Blob | null; url: string | null } | null>(null)
  const dropBg = () => { if (bg?.url) URL.revokeObjectURL(bg.url); setBg(null) }
  useEffect(() => { if (!isEditing) dropBg() }, [isEditing])
  const own = person.key == null
  return (
    <div data-testid="persoon-kaart" style={{ width: '100%', marginBottom: 10, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--line)', overflow: 'hidden' }}>
      {isEditing
        ? (
          <div style={{ padding: 12 }}>
            <NameRoleEditor initName={name} initRole={about} onCancel={() => { dropBg(); onEditDone() }}
              extra={own ? <BgRow person={person} pending={bg} setPending={v => { if (bg?.url) URL.revokeObjectURL(bg.url); setBg(v) }} /> : undefined}
              onSave={(n, r) => {
                db.setPersonNameAndRole(person.id, n, r); Ui.commit()
                if (bg != null) { if (bg.blob) void Photos.put(person.id, bg.blob); else void Photos.remove(person.id) }
                onEditDone()
              }} />
          </div>
        )
        // veeg op de kop (naam + rol): → alleen naam en rol bewerken, ← knop "Verwijderen"
        : (
          <SwipeCard onEdit={onEdit} onDelete={onDelete} deleteLabel={tr('delete_0', name)}>
            {/* de hele kop is aan te tikken; de schermlezer krijgt de knop (met uitgeklapt/ingeklapt) op naam en rol, los van de icoonknop */}
            <div {...(handle as JSX.HTMLAttributes<HTMLDivElement>)} data-testid="persoon-kop" onClick={onToggle}
              class="row" style={{ width: '100%', background: 'var(--surface)', padding: '8px 6px', cursor: 'pointer', WebkitTapHighlightColor: 'transparent', ...handle?.style }}>
              <span onClick={e => e.stopPropagation()} class={trying ? 'ov-ring' : undefined} style={{ display: 'flex', flex: '0 0 auto', borderRadius: '50%' }}>
                <EmojiButton emoji={emoji} fallback={DEFAULT_PERSON_ICON} description={emoji === '' ? tr('choose_icon_for_0', name) : tr('icon_0', emoji)} size={40} clearable
                  onPick={e => { db.setPersonEmoji(person.id, e); Ui.commit() }} />
              </span>
              <div class="grow row" role="button" tabIndex={0} aria-expanded={isOpen}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle() } }}>
                <div class="grow" style={{ paddingLeft: 6 }}>
                  <Body text={name} size={17} weight={700} />
                  {about !== '' && <Muted text={about} size={13} />}
                </div>
                {trying && <span class="ov-mode" data-testid="persoon-modus" title={tr('ov_mode_0', name)}>{tr('ov_mode_0', name.trim().split(/\s+/)[0] ?? name)}</span>}
                {/* ▴/▾ (16sp in Roboto is een klein driehoekje; het weblettertype tekent hem groter, dus kleiner gezet) */}
                <span aria-hidden="true" style={{ color: 'var(--muted)', fontSize: 11, lineHeight: '16px', paddingRight: 8, flex: '0 0 auto' }}>{isOpen ? '▴' : '▾'}</span>
              </div>
            </div>
          </SwipeCard>
        )}
      <Expand open={isOpen}>{(
        <>
          <div style={{ width: '100%', height: 1, background: 'var(--line)' }} />{/* dun lijntje: alleen de kop is horizontaal veegbaar */}
          <div style={{ padding: '8px 12px 12px' }}>
            {trying && !own && <LockedBg person={person} />}
            {/* D: de pil staat rechts op de regel "Habits" (de kaart wordt er niet hoger van) */}
            <div class="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Legend text={tr('habits')} />
              {habits.length > 0 && <TryPill person={person} on={trying} />}
            </div>
            <ReorderColumn items={habits} keyOf={h => h.id} onMove={(from, to) => { AppStore.dbRaw.movePersonHabit(person.id, from, to); Ui.commit() }}
              render={(h, _d, dragHandle) => (
                // veeg → bewerken, ← verwijderen (met Ongedaan maken); een kopie in Habits blijft gewoon staan. Lang indrukken = slepen
                <PersonHabitRow h={h} handle={dragHandle} onEdit={() => editHabit(h.id)} onDelete={() => {
                  const d = AppStore.dbRaw; const hn = h.name(d.lang); const pn = person.name(d.lang)
                  const removed = d.deleteHabit(h.id); if (removed == null) return; Ui.commit()
                  void Ui.toast(tr('0_deleted_from_1', hn, pn), tr('undo')).then(undo => {
                    if (undo && AppStore.dbRaw.canUndoDelete(removed)) { AppStore.dbRaw.undoDelete(removed); Ui.commit() }
                  })
                }} />
              )} />
            {/* 5.8 (Deel A): zoekbalk met resultaten in de layout in plaats van de knop met het zoekscherm */}
            <PersonAddBar person={person} />
          </div>
        </>
      )}</Expand>
    </div>
  )
}

/**
 * H (11 dec): rij "Achtergrond" bij het bewerken van een eigen persoon: miniatuur 40 x 88 (9:20), status, aanbeveling en knoppen.
 * Tik op de miniatuur = kiezen. Verwijderen vraagt om bevestiging. Niets wordt bewaard tot Bevestigen.
 */
function BgRow({ person, pending, setPending }: { person: Person; pending: { blob: Blob | null; url: string | null } | null; setPending: (v: { blob: Blob | null; url: string | null }) => void }) {
  const name = person.name(AppStore.db.lang)
  const url = pending != null ? pending.url : Photos.url(person.id)
  const file = useRef<HTMLInputElement>(null); const [ask, setAsk] = useState(false); const [busy, setBusy] = useState(false)
  const pick = () => file.current?.click()
  const chosen = async (f: File | undefined) => {
    if (!f) return
    if (f.size > PHOTO_MAX_MB * 1024 * 1024) { void Ui.toast(tr('person_background_too_big_0', String(PHOTO_MAX_MB))); return }
    setBusy(true); const blob = await preparePhoto(f, PHOTO_W, PHOTO_H, PHOTO_QUALITY); setBusy(false)
    if (!blob) { void Ui.toast(tr('person_background_unreadable')); return }
    setPending({ blob, url: URL.createObjectURL(blob) })
  }
  return (
    <div class="bgrow" data-testid="achtergrond-rij">
      <div class="bgrow-label">{tr('person_background_row')}</div>
      <div class="row" style={{ alignItems: 'flex-start', gap: 12 }}>
        <button type="button" class="bgthumb" aria-label={tr('person_background_thumb_description_0', name)} onClick={pick} data-testid="achtergrond-miniatuur">
          {url != null ? <img src={url} alt="" /> : <span class="bgthumb-none">{tr('person_background_status_none')}</span>}
        </button>
        <div class="grow" style={{ minWidth: 0 }}>
          <div class="bgrow-status" data-testid="achtergrond-status">{busy ? '…' : url != null ? tr('person_background_status_own') : tr('person_background_status_none')}</div>
          <div class="bgrow-hint">{tr('person_background_hint')}</div>
          <div class="row" style={{ gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
            <Btn text={url != null ? tr('person_background_change') : tr('person_background_pick')} onClick={pick} testId="achtergrond-kies" />
            {url != null && <Btn text={tr('person_background_delete')} onClick={() => setAsk(true)} testId="achtergrond-verwijder" />}
          </div>
        </div>
      </div>
      <input ref={file} type="file" accept="image/*" hidden data-testid="achtergrond-bestand"
        onChange={e => { const el = e.currentTarget as HTMLInputElement; void chosen(el.files?.[0]); el.value = '' }} />
      {ask && (
        <Dialog onDismiss={() => setAsk(false)} testId="achtergrond-vraag"
          buttons={<><TextBtn text={tr('cancel')} onClick={() => setAsk(false)} /><TextBtn text={tr('person_background_delete')} onClick={() => { setAsk(false); setPending({ blob: null, url: null }) }} /></>}>
          {tr('person_background_removed_confirm')}
        </Dialog>
      )}
    </div>
  )
}

/** 11 dec: bekende persoon in de probeer-modus: de vier vaste beelden (2 x 2) met een slotje; tikken verandert niets. */
function LockedBg({ person }: { person: Person }) {
  const imgs = famousImages(person.key); if (imgs == null) return null
  return (
    <div class="row lockedbg" data-testid="vaste-achtergrond">
      <span class="lockedbg-grid" role="img" aria-label={tr('person_background_thumb_description_0', person.name(AppStore.db.lang))}>
        {imgs.map((im, i) => <img key={i} src={im?.p ?? im?.t ?? ''} alt="" />)}
      </span>
      <SvgPaths paths={LOCK} size={16} color="var(--muted)" />
      <span class="lockedbg-text">{tr('person_background_locked')}</span>
    </div>
  )
}

/**
 * D (11 dec): "Leef vandaag als...". Aan: vandaag het schema van deze persoon in Dag (de vorige persoon gaat uit). Nog eens tikken: terug
 * naar het eigen schema. Beide labels staan in dezelfde rastercel, zodat de pil bij wisselen niet van breedte verandert.
 */
function TryPill({ person, on }: { person: Person; on: boolean }) {
  const name = person.name(AppStore.db.lang)
  const flip = (e: Event) => {
    e.stopPropagation()
    const d = AppStore.dbRaw
    if (on) { d.endOverride(); Ui.commit(); void Ui.toast(tr('ov_toast_off')); return }
    const prev = d.startOverride(person.id, today()); Ui.commit()
    void Ui.toast(tr('ov_toast_on_0', name), tr('undo')).then(undo => { if (undo) { AppStore.dbRaw.restoreOverride(prev); Ui.commit() } })
  }
  return (
    <button type="button" class={'ov-pill' + (on ? ' on' : '')} aria-pressed={on} aria-label={on ? tr('ov_off_0', name) : tr('ov_on_0', name)}
      data-testid="leef-als" onClick={flip}>
      <span class="ov-pill-in">
        {on ? <SvgPaths paths={CHECK} size={18} color="currentColor" stroke={2.4} /> : <TheaterIcon size={18} />}
        <span class="ov-pill-labels">
          <span style={{ visibility: on ? 'hidden' : undefined }}>{tr('ov_pill_off')}</span>
          <span style={{ visibility: on ? undefined : 'hidden' }}>{tr('ov_pill_on')}</span>
        </span>
      </span>
    </button>
  )
}

/**
 * Habit bij een persoon (4.9). 5.4: de boekjesknop met een klein groen + zet hem in Habits (alleen als hij daar nog niet staat);
 * staat hij al in Habits, dan staat er op dezelfde plek een klein vinkje: alleen een teken, niet aan te tikken.
 * Uit Habits halen gaat in Habits zelf (veeg ←); dan komt het + vanzelf terug. De habit bij de persoon blijft altijd staan.
 */
function PersonHabitRow({ h, handle, onEdit, onDelete }: { h: Habit; handle: DragHandle; onEdit: () => void; onDelete: () => void }) {
  const db = AppStore.db; const name = h.name(db.lang)
  const copy = HabitLinks.libraryHabitOf(db, h.id)
  return (
    <HabitRow h={h} handle={handle} bg="var(--bg)" showPlan={false} onEdit={onEdit} onDelete={onDelete} deleteLabel={tr('delete_0', name)} style={{ marginBottom: 6 }}
      class={justAddedToPerson.value === h.id ? 'row-new' : undefined}
      // 5.6.1: tijd en dagen blijven altijd staan; staat de habit in Habits, dan rechts daarvan " · In Habits" (alleen een status, geen knop)
      subline={[planLabel(h, db.lang), copy != null ? tr('in_habits') : ''].filter(x => x !== '').join(IN_HABITS_SEP)}
      trailing={
        <LibraryToggle inLibrary={copy != null} addLabel={tr('add_0_to_habits', name)} presentLabel={tr('0_is_in_your_habits_library', name)} onAdd={() => {
          const d = AppStore.dbRaw; const n = d.habits.length; HabitLinks.addToLibrary(d, h.id); Ui.commit()
          // 5.4: geen melding bovenaan (die liet het scherm verspringen); een korte melding onderin. Bestond hij al, dan alleen het vinkje.
          if (d.habits.length > n) { Ui.circle(1); void Ui.toast(tr('habit_added_to_your_habits_library')) }   // 5.5: handgetekende groene cirkel om Habits
        }} />
      } />
  )
}

/** Hetzelfde kleine middenpunt als tussen tijd en dagen (planLabel), niet het dikkere "•". */
const IN_HABITS_SEP = ' · '

/* ---------------- habit bewerken ---------------- */

/** Habit bewerken: dezelfde laag als in Habits (map vooraf gekozen via de gekoppelde habit). */
function editHabit(id: string): void { openEditHabit(id) }

/*
 * Tabblad Inspiratie (ScreenPeople.kt): bekende en eigen personen met hun habits. Maakt nooit meldingen.
 * 5.1: één compacte kopregel: zoekbalk, sorteericoon en de plusknop. 5.6: meerdere personen tegelijk open; blijft open bij
 * wisselen van tabblad (Ui.openPersons). 4.9: het dagschema blijft bewaard maar wordt niet getoond; alleen de habits.
 */
import type { JSX } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import type { Habit, Person } from '../core/model'
import { tr } from '../core/i18n'
import { personMatches } from '../core/search'
import { HabitLinks } from '../core/links'
import { planLabel } from '../core/labels'
import { DEFAULT_PERSON_ICON } from '../core/content'
import {
  AddBar, AddPlus, Body, Btn, DeviceHints, EmojiButton, HabitRow, Legend, Muted, ReorderColumn, RoundAddButton, SearchField, SortIcon, SwipeCard,
  TextField, scrollElementToTop, useEscape, webText,
} from '../ui'
import type { DragHandle } from '../ui'
import { LibraryToggle } from './people-library'
import { openEditHabit } from './habits-edit'

export function PeopleScreen() {
  const db = AppStore.db; void Ui.version.value
  const [adding, setAdding] = useState(false)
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
      <div class="row" style={{ width: '100%', paddingBottom: 8 }}>
        <PeopleSearch query={query} onQuery={onQuery} onFocus={setSearchFocused} />
        <SortIcon current={db.settings.personSort} onPick={k => db.setPersonSort(k)} />
        <RoundAddButton description={tr('add_a_person')} onClick={() => setAdding(!adding)} />
      </div>
      {/* nieuwe persoon: dezelfde compacte rij als bewerken, direct onder de kopregel; daarna habits in de kaart zelf */}
      {adding && <PersonAddBar onClose={() => setAdding(false)} />}
      {db.persons.length === 0
        ? (!adding && <Muted text={tr('no_people_yet_tap_the_plus')} size={13} style={{ paddingLeft: 4, paddingBottom: 8 }} />)
        : (showHint && <Muted text={tr('tap_a_person_for_the_habits')} size={12} style={{ paddingBottom: 8 }} />)}
      {q !== '' && shown.length === 0 && <Muted text={tr('no_people_found_for_0', q)} size={14} style={{ padding: '8px 4px' }} />}
      <ReorderColumn items={shown} keyOf={p => p.id} onMove={reorder} render={(person, _dragging, handle) => (
        <PersonCard person={person} isOpen={q !== '' ? !foldedInSearch.has(person.id) : Ui.isPersonOpen(person.id)} isEditing={editing === person.id} handle={q === '' ? handle : undefined}
          onToggle={() => {
            if (q === '') { Ui.togglePerson(person.id); return }
            const n = new Set(foldedInSearch); if (n.has(person.id)) n.delete(person.id); else n.add(person.id); setFoldedInSearch(n)
          }} onEdit={() => setEditing(person.id)} onEditDone={() => setEditing(null)}
          onDelete={() => {
            const d = AppStore.dbRaw; const name = person.name(d.lang); const removed = d.deletePerson(person.id); if (removed == null) return; Ui.commit()
            void Ui.toast(tr('0_deleted_2', name), tr('undo')).then(undo => { if (undo) { AppStore.dbRaw.undoDeletePerson(removed); Ui.commit() } })
          }} />
      )} />
      {/* 4.9: zolang je zoekt, blijft de zoekbalk bovenaan staan: genoeg ruimte eronder, ook als er weinig treffers zijn */}
      {(q !== '' || searchFocused) && <div data-testid="zoekruimte" style={{ height: Ui.viewport?.height ?? window.innerHeight }} />}
    </div>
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

/** Compacte bewerking van alleen naam en rol, met ✓ (bevestigen) en Annuleren. Ook voor een nieuwe persoon. */
function NameRoleEditor({ initName, initRole, onCancel, onSave }: { initName: string; initRole: string; onCancel: () => void; onSave: (name: string, role: string) => void }) {
  const [name, setName] = useState(initName); const [role, setRole] = useState(initRole)
  return (
    <div style={{ width: '100%' }}>
      <TextField value={name} onValue={setName} max={60} label={tr('name')} mic={tr('name')} capitalize="words" radius={10} />
      <TextField value={role} onValue={setRole} max={60} label={tr('role')} placeholder={tr('for_example_composer')} mic={tr('role')} capitalize="sentences" radius={10} style={{ marginTop: 6 }} />
      <div class="row" style={{ paddingTop: 6, gap: 8 }}>
        <Btn text={'✓  ' + tr('confirm')} primary enabled={name.trim() !== ''} class="grow" onClick={() => onSave(name.trim(), role.trim())} />
        <Btn text={tr('cancel')} class="grow" onClick={onCancel} />
      </div>
    </div>
  )
}

/**
 * Punt 10: persoon toevoegen in een uitklapbalk met naam en rol (rol mag leeg). Enter in naam → naar rol; Enter in rol (of de plus)
 * slaat op. Zonder naam gebeurt er niets. Daarna zijn de velden leeg en staat de cursor weer in naam, klaar voor de volgende.
 */
function PersonAddBar({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState(''); const [role, setRole] = useState(''); const [pulse, setPulse] = useState(0)
  const nameRef = useRef<HTMLInputElement>(null); const roleRef = useRef<HTMLInputElement>(null)
  useEscape(onClose)
  const save = () => {
    const n = name.trim(); if (n === '') { nameRef.current?.focus(); return }
    const d = AppStore.dbRaw; const pr = d.addPerson(n, []); d.setPersonNameAndRole(pr.id, n, role.trim()); Ui.commit()
    Ui.setPersonOpen(pr.id, true); Ui.fb = webText('person_added', n)
    setName(''); setRole(''); setPulse(x => x + 1); nameRef.current?.focus()
  }
  return (
    <div data-testid="persoon-invoer" style={{ paddingBottom: 10 }}>
      <div class="row" style={{ gap: 6, alignItems: 'flex-start' }}>
        <div class="grow col" style={{ gap: 6 }}>
          <TextField value={name} onValue={setName} max={60} placeholder={webText('person_name')} ariaLabel={webText('person_name')} mic={webText('person_name')} capitalize="words"
            inputRef={nameRef} autoFocus enterKey="next" onEnter={() => { if (name.trim() !== '') roleRef.current?.focus() }} bg="var(--surface)" testId="persoon-naam" />
          <TextField value={role} onValue={setRole} max={60} placeholder={webText('person_role')} ariaLabel={webText('person_role')} mic={webText('person_role')} capitalize="sentences"
            inputRef={roleRef} enterKey="done" onEnter={save} bg="var(--surface)" testId="persoon-rol" />
        </div>
        <div class="col" style={{ alignItems: 'center', gap: 4, paddingTop: 6 }}>
          <AddPlus label={webText('add_person')} enabled={name.trim() !== ''} pulse={pulse} onClick={save} />
          <button type="button" class="iconbtn" aria-label={tr('close')} title={tr('close')} onClick={onClose} style={{ width: 44, height: 40, color: 'var(--muted)', fontSize: 15 }}>✕</button>
        </div>
      </div>
    </div>
  )
}

/* ---------------- persoonskaart ---------------- */

function PersonCard({ person, isOpen, isEditing, handle, onToggle, onEdit, onEditDone, onDelete }: {
  person: Person; isOpen: boolean; isEditing: boolean; handle?: DragHandle; onToggle: () => void; onEdit: () => void; onEditDone: () => void; onDelete: () => void }) {
  const db = AppStore.db; const name = person.name(db.lang); const about = person.about(db.lang); const emoji = person.emoji()
  const habits = person.habitIds.map(id => db.habit(id)).filter((h): h is Habit => h != null)
  return (
    <div data-testid="persoon-kaart" style={{ width: '100%', marginBottom: 10, borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--line)', overflow: 'hidden' }}>
      {isEditing
        ? (
          <div style={{ padding: 12 }}>
            <NameRoleEditor initName={name} initRole={about} onCancel={onEditDone} onSave={(n, r) => { db.setPersonNameAndRole(person.id, n, r); Ui.commit(); onEditDone() }} />
          </div>
        )
        // veeg op de kop (naam + rol): → alleen naam en rol bewerken, ← knop "Verwijderen"
        : (
          <SwipeCard onEdit={onEdit} onDelete={onDelete} deleteLabel={tr('delete_0', name)}>
            {/* de hele kop is aan te tikken; de schermlezer krijgt de knop (met uitgeklapt/ingeklapt) op naam en rol, los van de icoonknop */}
            <div {...(handle as JSX.HTMLAttributes<HTMLDivElement>)} data-testid="persoon-kop" onClick={onToggle}
              class="row" style={{ width: '100%', background: 'var(--surface)', padding: '8px 6px', cursor: 'pointer', WebkitTapHighlightColor: 'transparent', ...handle?.style }}>
              <span onClick={e => e.stopPropagation()} style={{ display: 'flex', flex: '0 0 auto' }}>
                <EmojiButton emoji={emoji} fallback={DEFAULT_PERSON_ICON} description={emoji === '' ? tr('choose_icon_for_0', name) : tr('icon_0', emoji)} size={40} clearable
                  onPick={e => { db.setPersonEmoji(person.id, e); Ui.commit() }} />
              </span>
              <div class="grow row" role="button" tabIndex={0} aria-expanded={isOpen}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle() } }}>
                <div class="grow" style={{ paddingLeft: 6 }}>
                  <Body text={name} size={17} weight={700} />
                  {about !== '' && <Muted text={about} size={13} />}
                </div>
                {/* ▴/▾ (16sp in Roboto is een klein driehoekje; het weblettertype tekent hem groter, dus kleiner gezet) */}
                <span aria-hidden="true" style={{ color: 'var(--muted)', fontSize: 11, lineHeight: '16px', paddingRight: 8, flex: '0 0 auto' }}>{isOpen ? '▴' : '▾'}</span>
              </div>
            </div>
          </SwipeCard>
        )}
      {isOpen && (
        <>
          <div style={{ width: '100%', height: 1, background: 'var(--line)' }} />{/* dun lijntje: alleen de kop is horizontaal veegbaar */}
          <div style={{ padding: '8px 12px 12px' }}>
            <Legend text={tr('habits')} />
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
            {/* punt 10: dezelfde invoerbalk als in Habits (Enter of de groene plus, met dezelfde bevestiging). Bestaat er al een habit
                met die naam, dan wordt die gekoppeld (nooit een dubbele); staat hij al bij deze persoon, dan een melding. */}
            <div style={{ paddingTop: 8 }}>
              <AddBar placeholder={tr('name_of_the_new_habit')} buttonLabel={webText('add_habit_to_person', name)} done={webText('added_to_person', name)} testId="persoon-habit-invoer"
                onAdd={n => {
                  const d = AppStore.dbRaw; const f = d.findByName(n)
                  if (f != null) {
                    if (HabitLinks.isAtPerson(d, person.id, f.id)) return tr('0_is_already_linked', n)
                    HabitLinks.addToPerson(d, person.id, f.id); Ui.commit(); return true
                  }
                  if (d.addHabitForPerson(person.id, n, null) == null) return tr('0_already_exists', n)
                  Ui.commit(); return true
                }} />
            </div>
          </div>
        </>
      )}
    </div>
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

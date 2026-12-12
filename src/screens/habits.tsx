/*
 * Tabblad Habits (ScreenInspo.kt; in Kotlin heet het scherm InspoScreen). Bovenaan de invoerbalk voor een nieuwe habit, daaronder één vaste rij:
 * zoekbalk (met filter), sorteericoon en "Nieuwe map".
 *  - sorteren: via het sorteericoon; bij "Handmatig" ook lang indrukken en slepen binnen een map;
 *  - indelen: slepen naar een andere map, of terug naar "Ongesorteerd"; ook via het bewerkscherm;
 *  - zoeken: mappen met een treffer staan bovenaan en open, de rest is ingeklapt (alleen zolang je zoekt).
 * Mappen zijn alleen voor overzicht: los van categorieën, geen invloed op Dag, Maand of meldingen.
 */
import type { JSX } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import { NEW_FOLDER, folderPass, type HabitFilter } from '../core/model'
import type { Folder, Habit } from '../core/model'
import { tr } from '../core/i18n'
import { SpotSearch } from '../core/search'
import {
  AddBar, Btn, FilterButton, FilterChip, FOLDER, FOLDER_PLUS, HabitRow, Muted, PastelPicker, ReorderColumn, SortIcon, SvgPaths, SwipeCard,
  TextField, DeviceHints, alpha, bringIntoView, pastel, usePal, viewportRect, webText,
} from '../ui'
import type { DragHandle } from '../ui'
import { PlanToggle, deleteWithUndo, openEditHabit, planLineOf } from './habits-edit'
import { Expand, FoldAllButton } from './month-card'

export { PlanToggle, LibraryCard, deleteWithUndo, openEditHabit, EditHabitLayer } from './habits-edit'

/** Sleepstand (InspoDrag): welke map is nu het doel, en waar staan de mappen (sleepdoelen) op het scherm. */
const targets = new Map<string, HTMLElement>()

interface DragCtx {
  hover: string | null
  dragAt: (id: string, y: number) => void
  dropAt: (id: string, y: number) => boolean
  onEdit: (id: string) => void
  justAdded: string | null
  clearJustAdded: () => void
}

export function InspoScreen() {
  const db = AppStore.db
  // E (11 dec): gecombineerd filter (categorieën en mappen), gedeeld met Maand. Met een mappenfilter staan alleen die mappen er.
  const filter = Ui.habitFilter()
  const showFolder = (id: string) => folderPass(filter, id)
  const [query, setQuery] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [addingFolder, setAddingFolder] = useState(false)
  const [dragging, setDragging] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [justAdded, setJustAdded] = useState<string | null>(null)
  /** Tijdens zoeken zelf open- of dichtgeklapt (geldt alleen zolang je zoekt). */
  const [searchOpen, setSearchOpen] = useState<Record<string, boolean>>({})
  const frozen = useRef<string[] | null>(null)
  // 5.1: de uitleg verschijnt alleen de eerste 5 keer dat je dit scherm opent
  const [showHint] = useState(() => DeviceHints.firstOpenings('hint-habits'))
  const q = query.trim()
  useEffect(() => { if (q === '') setSearchOpen({}) }, [q === ''])
  // mappen zichtbaar tijdens slepen: toetsenbord weg
  useEffect(() => { if (dragging != null) (document.activeElement as HTMLElement | null)?.blur?.() }, [dragging != null])

  // indelen: waar laat je de habit los?
  const sectionOf = (id: string) => AppStore.dbRaw.habit(id)?.folderId ?? NEW_FOLDER
  const hoverRef = useRef<string | null>(null)
  const ctx: DragCtx = {
    hover,
    dragAt: (id, y) => {
      const d = Number.isNaN(y) ? null : id
      let t: string | null = null
      if (d != null) for (const [k, el] of targets) { const r = el.getBoundingClientRect(); if (y >= r.top && y <= r.bottom && k !== sectionOf(id)) { t = k; break } }
      hoverRef.current = t
      setDragging(d); setHover(t)
    },
    dropAt: id => {
      const target = hoverRef.current; hoverRef.current = null; setHover(null); setDragging(null)
      if (target == null) return false
      const d = AppStore.dbRaw
      d.setHabitFolder(id, target); Ui.commit()
      Ui.fb = target === NEW_FOLDER ? tr('back_to_unsorted') : tr('put_in_folder_0', d.folder(target)?.name(d.lang))
      return true
    },
    onEdit: id => openEditHabit(id),
    justAdded, clearJustAdded: () => setJustAdded(null),
  }

  const sections: JSX.Element[] = []
  if (q === '') {
    frozen.current = null
    // "Ongesorteerd" staat altijd bovenaan; de eigen mappen daaronder herorden je door lang indrukken op de naam
    const unsorted = db.folders.find(f => f.system)!
    const mine = db.userFolders().filter(f => showFolder(f.id))
    if (showFolder(unsorted.id)) sections.push(<FolderSection key={unsorted.id} f={unsorted} habits={db.sortHabits(db.folderHabits(NEW_FOLDER, filter))} expanded={unsorted.expanded}
      onToggle={() => { unsorted.expanded = !unsorted.expanded; Ui.commit() }} searchLabel={null} filter={filter} ctx={ctx}
      renaming={false} setRenaming={() => {}} />)
    sections.push(<ReorderColumn key="mappen" items={mine} keyOf={f => f.id} onMove={(from, to) => {
      const all = db.userFolders(); db.moveFolder(all.indexOf(mine[from]), all.indexOf(mine[to])); Ui.commit() }}
      render={(f, _d, handle) => (
        <FolderSection f={f} habits={db.sortHabits(db.folderHabits(f.id, filter))} expanded={f.expanded} onToggle={() => { f.expanded = !f.expanded; Ui.commit() }}
          searchLabel={null} filter={filter} ctx={ctx} handle={handle} renaming={renaming === f.id} setRenaming={on => setRenaming(on ? f.id : null)} />
      )} />)
  } else {
    // zoeken: mappen met een treffer bovenaan en open, de rest ingeklapt; volgorde bevroren tijdens slepen
    const hits = (folderId: string) => db.sortHabits(db.folderHabits(folderId, filter)).filter(h => SpotSearch.match(h.id, h.name(db.lang), q) != null)
    const keys = db.folders.map(f => f.id).filter(showFolder)
    const withHits = keys.filter(k => hits(k).length > 0)
    const live = [...withHits, ...keys.filter(k => !withHits.includes(k))]
    if (dragging != null && frozen.current == null) frozen.current = live
    if (dragging == null) frozen.current = null
    const order = frozen.current ?? live
    if (withHits.length === 0) sections.push(<Muted key="leeg" text={tr('no_habit_found_for_0', q)} size={13} style={{ paddingLeft: 4, paddingBottom: 8 }} />)
    for (const k of order) {
      const f = db.folder(k); if (!f) continue
      const open = searchOpen[k] ?? withHits.includes(k)
      sections.push(<FolderSection key={k} f={f} habits={hits(k)} expanded={open} onToggle={() => setSearchOpen(s => ({ ...s, [k]: !open }))}
        searchLabel={f.name(db.lang)} filter={filter} ctx={ctx} renaming={renaming === f.id} setRenaming={on => setRenaming(on ? f.id : null)} />)
    }
  }

  return (
    <div data-testid="habits-scherm">
      {/* punt 1/9: invoerbalk in plaats van de kaart met venster; Enter of de groene plus voegt toe, het veld blijft open */}
      <AddBar placeholder={webText('new_habit')} buttonLabel={webText('add_new_habit_to_habits')} done={webText('added_to_habits')} testId="habit-invoer"
        onAdd={name => {
          const d = AppStore.dbRaw
          if (d.findByName(name) != null) return tr('0_already_exists', name)
          d.createInInspiration(name, null, new Set(), null); Ui.commit(); return true          // bovenaan "Ongesorteerd"; briefing 2: zonder dagen (Niet gepland)
        }} />
      <InspoToolbar query={query} setQuery={setQuery} onNewFolder={() => setAddingFolder(true)} />
      {addingFolder && <NewFolderRow onDone={id => { setAddingFolder(false); if (id) setJustAdded(id) }} />}
      {q === '' && showHint && <Muted text={tr('press_hold_and_drag_onto_a')} size={11} style={{ paddingLeft: 4, paddingBottom: 8 }} />}
      {sections}
      {/* B13 (11 dec): tijdens zoeken genoeg ruimte eronder, zodat de zoekbalk bovenaan blijft en niet terugzakt */}
      {q !== '' && <div aria-hidden="true" style={{ height: Ui.viewport?.height ?? viewportRect().height }} />}
    </div>
  )
}

/** Vaste rij: zoekbalk (filter links), sorteericoon en "Nieuwe map". Eronder een chip zolang er een filter actief is. */
function InspoToolbar({ query, setQuery, onNewFolder }: { query: string; setQuery: (v: string) => void; onNewFolder: () => void }) {
  const db = AppStore.db
  return (
    <>
      {/* een te lange plaatshouder eindigt op "…" (zoals in de app) */}
      <style>{'[data-testid=habits-zoekveld] input { text-overflow: ellipsis; }'}</style>
      <div class="row search-sticky" style={{ paddingBottom: 8 }}>
        {/* filter links, tekst in het midden, microfoon rechts (met ✕ ervoor zolang er een zoekterm staat) */}
        <TextField class="grow" value={query} onValue={setQuery} max={60} placeholder={tr('search_your_habits')} leading={<FilterButton tabKey="insp" />}
          clearable mic={tr('search_your_habits')} enterKey="search" focusMode="top" bg="var(--surface)" capitalize="sentences" testId="habits-zoekveld" />
        {/* 5.1: sorteericoon tussen zoekbalk en "Nieuwe map" (zelfde lijnstijl, grootte en kleur) */}
        {/* alleen het icoon; op de computer een tooltip */}
        {/* 5.8 (punt 15): alle mappen in- of uitklappen, links van het sorteericoon (zelfde knop als in Maand) */}
        <FoldAllButton anyOpen={db.folders.every(f => f.expanded)} enabled={query.trim() === ''} testId="habits-alles" onClick={() => {
          // B5 (11 dec): staat er één map dicht, dan klapt één klik alles uit; pas als alles open is klapt hij alles in
          const open = AppStore.dbRaw.folders.every(f => f.expanded); AppStore.dbRaw.folders.forEach(f => { f.expanded = !open }); Ui.commit()
        }} />
        <SortIcon current={db.settings.sort} iconSize={24} onPick={k => db.setHabitSort(k)} caption={webText('sort_caption')} />
        <button type="button" class="iconcol" aria-label={tr('new_folder')} title={webText('new_folder_short')} onClick={onNewFolder} data-testid="nieuwe-map">
          <SvgPaths paths={FOLDER_PLUS} size={24} color="var(--ink)" />
        </button>
      </div>
      <FilterChip tabKey="insp" />
    </>
  )
}

function NewFolderRow({ onDone }: { onDone: (id: string | null) => void }) {
  const [name, setName] = useState(''); const [color, setColor] = useState<string | null>(null)
  const save = () => {
    if (name.trim() === '') return
    const db = AppStore.dbRaw; const nf = db.addFolder(name)
    if (nf != null) { db.setFolderColor(nf.id, color); Ui.commit(); onDone(nf.id) }               // naar de nieuwe map scrollen
    else Ui.fb = tr('that_folder_already_exists_or_is')
  }
  return (
    <div class="row" style={{ paddingBottom: 8 }}>
      <PastelPicker value={color} onChange={setColor} />{/* 5.4: kleur links van de mapnaam, ook bij een nieuwe map */}
      <TextField class="grow" value={name} onValue={setName} max={40} placeholder={tr('folder_name')} mic={tr('folder_name')} autoFocus radius={10}
        enterKey="done" onEnter={save} focusMargin={8} />
      <Btn text={tr('cancel')} onClick={() => onDone(null)} style={{ marginLeft: 6 }} />
      <Btn text="✓" primary enabled={name.trim() !== ''} onClick={save} style={{ marginLeft: 6 }} />
    </div>
  )
}

/** Kop van een map: tint en rand zolang er een habit boven hangt. */
function SectionHeader({ title, count, expanded, highlighted, handle, description, color, fixed, onToggle }: {
  title: string; count: number; expanded: boolean; highlighted: boolean; handle?: DragHandle; description: string; color: string | null; fixed: boolean; onToggle: () => void }) {
  const p = usePal()
  const base = pastel(color, p) ?? p.surface
  // 5.5: een map waar je iets op sleept, krijgt alleen een blauwe rand en tint (geen schaalanimatie)
  const bg = highlighted ? alpha(p.acc, .22) : fixed ? alpha(base, .5) : base
  // 4.9: "Ongesorteerd" (vast, niet te verslepen of te vegen) zonder randje; alleen als sleepdoel wel een rand
  const border = fixed && !highlighted ? '1px solid transparent' : highlighted ? '2px solid var(--acc)' : '1px solid var(--line)'
  // 4.9.1: bij "Ongesorteerd" zijn pijltje en mapicoon half doorzichtig; naam, aantal en habits niet
  const dim = fixed && !highlighted ? .5 : 1
  return (
    <button type="button" {...(handle as unknown as JSX.HTMLAttributes<HTMLButtonElement>)} aria-label={description} aria-expanded={expanded} onClick={onToggle}
      data-testid="map-kop"
      style={{ width: '100%', display: 'flex', alignItems: 'center', borderRadius: 12, background: bg, border, padding: highlighted ? '9px 10px' : '10px 11px',
        textAlign: 'left', boxSizing: 'border-box', ...handle?.style }}>
      <span aria-hidden="true" style={{ width: 18, flex: '0 0 auto', color: highlighted ? 'var(--acc)' : 'var(--muted)', fontSize: 14, opacity: dim }}>{expanded ? '▾' : '▸'}</span>
      <span style={{ opacity: dim, display: 'flex' }}><SvgPaths paths={FOLDER} size={20} color={highlighted ? 'var(--acc)' : 'var(--muted)'} /></span>
      <span class="grow ellipsis" style={{ color: highlighted ? 'var(--acc)' : 'var(--ink)', fontSize: 16, lineHeight: '24px', fontWeight: 700, paddingLeft: 8,
        opacity: count === 0 ? .5 : 1 }}>{title}</span>
      {/* gedimd met 0, maar je kunt erin slepen */}
      <Muted text={String(count)} size={13} style={{ opacity: count === 0 ? .6 : 1, flex: '0 0 auto', paddingLeft: 8, lineHeight: '24px' }} />
    </button>
  )
}

/** Uitklapbare map. Veeg rechts op de naam = hernoemen (en kleur), links = knop "Verwijderen". De hele map (ook ingeklapt) is een sleepdoel. */
function FolderSection({ f, habits, expanded, onToggle, searchLabel, filter, ctx, handle, renaming, setRenaming }: {
  f: Folder; habits: Habit[]; expanded: boolean; onToggle: () => void; searchLabel: string | null; filter: HabitFilter; ctx: DragCtx
  handle?: DragHandle; renaming: boolean; setRenaming: (on: boolean) => void }) {
  const db = AppStore.db
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current; if (el) targets.set(f.id, el)
    return () => { if (targets.get(f.id) === el) targets.delete(f.id) }       // geen sleepdoel meer als de map weg is
  }, [f.id])
  useEffect(() => { if (ctx.justAdded === f.id && box.current) { bringIntoView(box.current); ctx.clearJustAdded() } }, [ctx.justAdded])
  const name = f.name(db.lang)
  const header = <SectionHeader title={name} count={habits.length} expanded={expanded} highlighted={ctx.hover === f.id} handle={handle}
    description={tr('folder_0_2', name)} color={f.color} fixed={f.system} onToggle={onToggle} />
  return (
    <div ref={box} data-folder={f.id} style={{ paddingBottom: 8 }}>
      {renaming ? <RenameRow f={f} onDone={() => setRenaming(false)} />
        : f.system ? header
        : <SwipeCard onEdit={() => setRenaming(true)} deleteLabel={tr('delete_folder_0', name)} onDelete={() => {
            const d = AppStore.dbRaw; d.deleteFolder(f.id); Ui.dropFolderFilter(f.id); Ui.commit()
            Ui.fb = tr('folder_0_deleted_its_habits_are', name)
          }}>{header}</SwipeCard>}
      {/* 5.9 (1.3): zelfde in- en uitklapanimatie als in Maand */}
      <Expand open={expanded && !renaming}>
        <div style={{ paddingTop: 6, paddingLeft: 10 }}>
          {habits.length === 0 && <Muted text={filter.cats.length === 0 ? tr('empty_drag_a_habit_here') : tr('no_habits_in_this_category')} size={13} style={{ padding: 6 }} />}
          <HabitList habits={habits} searchLabel={searchLabel} ctx={ctx} />
        </div>
      </Expand>
    </div>
  )
}

/** 5.4: mapnaam en pastelkleur (en die van haar habits) in één rij; bewaard met ✓. */
function RenameRow({ f, onDone }: { f: Folder; onDone: () => void }) {
  const db = AppStore.db
  const [name, setName] = useState(f.name(db.lang)); const [color, setColor] = useState<string | null>(f.color)
  const save = () => {
    if (name.trim() === '') return
    const d = AppStore.dbRaw
    if (d.renameFolder(f.id, name)) { d.setFolderColor(f.id, color); onDone(); Ui.commit() } else Ui.fb = tr('that_name_already_exists')
  }
  return (
    <div class="row">
      <PastelPicker value={color} onChange={setColor} />
      <TextField class="grow" value={name} onValue={setName} max={40} label={tr('folder_name')} mic={tr('folder_name')} radius={10} autoFocus
        enterKey="done" onEnter={save} focusMargin={8} />
      <Btn text={tr('cancel')} onClick={onDone} style={{ marginLeft: 2 }} />
      <Btn text="✓" primary enabled={name.trim() !== ''} onClick={save} style={{ marginLeft: 6 }} />
    </div>
  )
}

/** Habits van een map; slepen naar een andere map deelt in. 5.2: bij "Handmatig" (niet tijdens zoeken) ook de volgorde binnen de map. */
function HabitList({ habits, searchLabel, ctx }: { habits: Habit[]; searchLabel: string | null; ctx: DragCtx }) {
  const db = AppStore.db
  const manual = db.settings.sort === 'manual' && searchLabel == null
  const ids = habits.map(h => h.id)
  return (
    <ReorderColumn items={habits} keyOf={h => h.id} onMove={(from, to) => { if (manual) { AppStore.dbRaw.moveWithin(ids, from, to); Ui.commit() } }}
      onDragAt={ctx.dragAt} onDropAt={ctx.dropAt}
      render={(h, _d, handle) => (
        <HabitRow h={h} handle={handle} style={{ marginBottom: 6 }} onEdit={() => ctx.onEdit(h.id)} onDelete={() => deleteWithUndo(h.id)}
          subline={searchLabel != null ? `📁 ${searchLabel}` : null} showPlan={false} planLine={planLineOf(h)} trailing={<PlanToggle h={h} />} />
      )} />
  )
}

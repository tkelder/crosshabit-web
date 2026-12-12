/*
 * 5.1–5.5: compacte uitklapmenu's in één stijl (Menus.kt): mapkeuze, categoriekeuze, filter, sorteren, taal en mapkleur.
 * Gebroken wit, hoek 12, rand 0,5, geen schaduw. Rijen van 38, 15px. De gekozen rij krijgt een lichte tint en een groen vinkje.
 * Het menu hangt direct onder (of boven) de knop en blijft binnen het scherm; tikken buiten het menu sluit het zonder iets te veranderen.
 */
import type { ComponentChildren, JSX } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import { ALL, SORTS, PASTELS } from '../core/model'
import { LANGS, pickableLangs, tr } from '../core/i18n'
import { sortLabel } from '../core/labels'
import { pastelName } from '../core/colors'
import { CHECK, CHEVRON_DOWN, FILTER, FOLDER, SEARCH_ICON, SORT } from './icons'
import { Muted, Portal, SvgPaths } from './basics'
import { pastel, usePal } from './theme'
import { scrollByPx, swallowNextClick, viewportRect } from './dom'
import { MENU_GAP, MENU_MARGIN, MENU_MIN, MENU_ROW, MenuDebug, choiceNeed, menuFit } from './menufit'
import type { MenuFit } from './menufit'

export { MENU_ROW, MENU_MAX, MENU_MIN, menuFit, choiceNeed, MenuDebug } from './menufit'
export type { MenuFit } from './menufit'

/** menuFit voor een knop in de DOM (vrije ruimte binnen het zichtbare deel, boven het toetsenbord). */
export function fitFor(anchor: Element | null, need: number, min: number = MENU_MIN, allowUp: boolean = true): MenuFit {
  const vp = viewportRect()
  return menuFit(anchor ? anchor.getBoundingClientRect() : null, need, min, allowUp, vp.top, vp.bottom)
}

/**
 * Het menuvenster: direct onder (of boven, [up]) [anchor]; links uitgelijnd, of rechts op [endInset] van de rechterrand van de knop.
 * [closing] = kort vervagen voordat de ouder het weghaalt.
 */
export function MenuPopup({ anchor, up, alignEnd = false, endInset = 0, onDismiss, closing = false, class: c, style, testId, children }: {
  anchor: Element | null; up: boolean; alignEnd?: boolean; endInset?: number; onDismiss: () => void; closing?: boolean
  class?: string; style?: JSX.CSSProperties; testId?: string; children?: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const place = () => {
    const el = ref.current; if (!el || !anchor) return
    const a = anchor.getBoundingClientRect(); const w = el.offsetWidth, h = el.offsetHeight
    const vw = document.documentElement.clientWidth; const vp = viewportRect()
    const x0 = alignEnd ? a.right - endInset - w : a.left
    const x = Math.min(Math.max(x0, MENU_MARGIN), Math.max(MENU_MARGIN, vw - w - MENU_MARGIN))
    let y = up ? a.top - MENU_GAP - h : a.bottom + MENU_GAP
    y = Math.max(vp.top + MENU_MARGIN / 2, Math.min(y, vp.bottom - h - MENU_MARGIN / 2))
    setPos(p => (p && Math.abs(p.x - x) < 0.5 && Math.abs(p.y - y) < 0.5 ? p : { x, y }))
  }
  useLayoutEffect(place)
  useEffect(() => {
    const h = () => place()
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onDismiss() }
    window.addEventListener('resize', h); window.visualViewport?.addEventListener('resize', h); window.addEventListener('keydown', k)
    return () => { window.removeEventListener('resize', h); window.visualViewport?.removeEventListener('resize', h); window.removeEventListener('keydown', k) }
  }, [anchor, onDismiss])
  return (
    <Portal>
      <div class="menu-scrim" onPointerDown={e => { e.preventDefault(); swallowNextClick(); onDismiss() }} />
      <div ref={ref} role="menu" data-testid={testId} class={'menu ' + (closing ? 'out' : up ? 'in-up' : 'in-down') + (c ? ' ' + c : '')}
        style={{ left: pos?.x ?? 0, top: pos?.y ?? 0, visibility: pos ? 'visible' : 'hidden', ...style }}>
        {children}
      </div>
    </Portal>
  )
}

/** Dunne scheidingslijn in een menu. */
export function MenuDivider() { return <div class="menu-divider" /> }

/** Eén menuregel: 38 hoog, 15px. Gekozen = lichte tint en een groen vinkje rechts. [bg] = mapkleur van deze keuze. */
export function MenuRow({ label, selected, color, bg, onClick }: { label: string; selected: boolean; color?: string; bg?: string | null; onClick: () => void }) {
  const fill = bg ?? (selected ? 'var(--sel-tint)' : undefined)
  return (
    <button type="button" role="menuitemradio" aria-checked={selected} class="menurow" style={{ background: fill }} onClick={onClick}>
      <span class="menurow-label" style={{ color: color ?? 'var(--ink)' }}>{label}</span>
      {selected && <span style={{ paddingLeft: 10 }} data-testid="menu-vinkje"><SvgPaths paths={CHECK} size={20} color="var(--green)" stroke={2.4} /></span>}
    </button>
  )
}

/** Klein zoekveld in een menu (38 hoog). Krijgt niet vanzelf focus: dan zou het toetsenbord de helft van de ruimte innemen. */
function MenuSearch({ value, placeholder, onValue }: { value: string; placeholder: string; onValue: (v: string) => void }) {
  return (
    <label class="menu-search">
      <SvgPaths paths={SEARCH_ICON} size={16} color="var(--soft-text)" />
      <input value={value} placeholder={placeholder} aria-label={placeholder} autocapitalize="sentences" autocomplete="off" spellcheck={false}
        onInput={e => onValue((e.currentTarget as HTMLInputElement).value.slice(0, 40))} />
    </label>
  )
}

/** Eén keuze in een keuzemenu (id null = "geen"); [color] = achtergrond (mapkleur). */
export interface Choice { id: string | null; label: string; color?: string | null }

/** Sluiten met een korte vervaging; daarna [then]. */
function useClosing(): [boolean, (then: () => void) => void] {
  const [closing, setClosing] = useState(false); const busy = useRef(false)
  return [closing, (then) => { if (busy.current) return; busy.current = true; setClosing(true); setTimeout(then, 110) }]
}

/**
 * 5.3: gedeeld keuzemenu voor map, categorie en filter. [pinned] staat vast bovenaan (lichter, met een lijntje eronder), de rest scrolt.
 * Meer dan 10 keuzes: klein zoekveld bovenaan. De keuze geldt meteen; het menu sluit daarna soepel.
 */
export function ChoicePopup({ anchor, fit, maxW, pinned, items, selected, searchPlaceholder, emptyText, tag, onDismiss, onPick }: {
  anchor: Element | null; fit: MenuFit; maxW: number; pinned: Choice; items: Choice[]; selected: string | null; searchPlaceholder: string; emptyText: string
  tag: string; onDismiss: () => void; onPick: (id: string | null) => void }) {
  const [query, setQuery] = useState(''); const [closing, close] = useClosing()
  MenuDebug.last = fit
  const searchable = items.length > 10; const q = query.trim().toLowerCase()
  const shown = searchable && q !== '' ? items.filter(c => c.label.toLowerCase().includes(q)) : items
  const pick = (id: string | null) => { onPick(id); close(onDismiss) }
  return (
    <MenuPopup anchor={anchor} up={fit.up} onDismiss={() => close(onDismiss)} closing={closing} testId={tag}
      style={{ minWidth: 160, maxWidth: maxW, maxHeight: fit.height }}>
      {searchable && <MenuSearch value={query} placeholder={searchPlaceholder} onValue={setQuery} />}
      <MenuRow label={pinned.label} selected={selected === pinned.id} color="var(--soft-text)" onClick={() => pick(pinned.id)} />
      <MenuDivider />
      <div class="menu-scroll">
        {shown.length === 0 && <div style={{ minHeight: MENU_ROW, padding: '0 14px', display: 'flex', alignItems: 'center', color: 'var(--soft-text)', fontSize: 14, letterSpacing: 0, whiteSpace: 'nowrap' }}>{emptyText}</div>}
        {shown.map(c => <MenuRow key={String(c.id)} label={c.label} selected={c.id === selected} bg={c.color} onClick={() => pick(c.id)} />)}
      </div>
    </MenuPopup>
  )
}

/**
 * 5.9 (3.2): tekst op één regel die, als hij niet past, eindigt op ".." (zoals "Lange categorienaam.."). Gemeten met het canvas;
 * zonder animatie: de tekst wordt direct ingekort.
 */
let dotsCtx: CanvasRenderingContext2D | null = null
export function fitDots(text: string, width: number, measure: (s: string) => number): string {
  if (width <= 0 || measure(text) <= width) return text
  let lo = 0, hi = text.length
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (measure(text.slice(0, mid).trimEnd() + '..') <= width) lo = mid; else hi = mid - 1 }
  return text.slice(0, lo).trimEnd() + '..'
}
function DotsText({ text, style }: { text: string; style: JSX.CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null); const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return
    setW(el.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect()
  }, [])
  let shown = text
  if (w > 0 && ref.current) {
    try {
      dotsCtx = dotsCtx ?? document.createElement('canvas').getContext('2d')
      const cs = getComputedStyle(ref.current)
      if (dotsCtx) { dotsCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const c = dotsCtx; shown = fitDots(text, w, s => c.measureText(s).width) }
    } catch { /* geen canvas: hele tekst, de knop knipt af */ }
  }
  return <span ref={ref} style={{ flex: '1 1 0', minWidth: 0, overflow: 'hidden', whiteSpace: 'pre', textAlign: 'left', ...style }} title={shown !== text ? text.trim() : undefined}>{shown}</span>
}

/** Hoogstens zo breed: tot de rechterrand min [margin], tussen [lo] en [hi]. */
function menuWidth(anchor: Element | null, margin: number, lo: number, hi: number): number {
  const left = anchor?.getBoundingClientRect().left ?? 0
  return Math.min(hi, Math.max(lo, document.documentElement.clientWidth - left - margin))
}

/**
 * Keuzeknop met menu (map en categorie in "Habit bewerken"): "Label: [icoon] keuze ▾"; het pijltje wijst omhoog zolang het menu open is.
 * Past het menu nergens, dan schuift de pagina de knop eerst omhoog.
 */
export function ChoiceDropdown({ prefix, icon, current, description, bg, pinned, items, selected, searchPlaceholder, emptyText, tag, onPick, block = false }: {
  prefix: string; icon?: readonly string[] | null; current: string; description: string; bg?: string | null; pinned: Choice; items: Choice[]
  selected: string | null; searchPlaceholder: string; emptyText: string; tag: string; onPick: (id: string | null) => void; block?: boolean }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false); const [fit, setFit] = useState<MenuFit | null>(null)
  const need = choiceNeed(items.length)
  const openNow = () => {
    let f = fitFor(ref.current, need)
    if (f.tooSmall && ref.current) {
      // past ook de kleinste hoogte nergens: eerst de knop omhoog schuiven, dan openen
      const r = ref.current.getBoundingClientRect(); const vp = viewportRect()
      scrollByPx(r.bottom + MENU_MIN + MENU_GAP + MENU_MARGIN - vp.bottom)
      setTimeout(() => { setFit(fitFor(ref.current, need)); setOpen(true) }, 320); return
    }
    setFit(f); setOpen(true)
  }
  return (
    <span style={{ display: block ? 'block' : 'inline-block', maxWidth: '100%' }}>
      <button ref={ref} type="button" class={'dropbtn' + (block ? ' block' : '')} aria-haspopup="listbox" aria-expanded={open} aria-label={description}
        style={{ background: bg ?? 'var(--surface)' }} onClick={openNow}>
        <Muted text={prefix} size={13} style={{ whiteSpace: 'pre', flex: '0 0 auto' }} />
        {icon && <SvgPaths paths={icon} size={15} color="var(--muted)" style={{ flex: '0 0 auto' }} />}
        {block
          ? <DotsText text={icon ? ' ' + current : current} style={{ color: 'var(--ink)', fontSize: 13, fontWeight: 600 }} />
          : <span class="ellipsis" style={{ color: 'var(--ink)', fontSize: 13, fontWeight: 600, whiteSpace: 'pre' }}>{icon ? ' ' + current : current}</span>}
        <span style={{ color: 'var(--muted)', fontSize: 12, whiteSpace: 'pre', flex: '0 0 auto', marginLeft: block ? 'auto' : undefined }}>{open ? '  ▴' : '  ▾'}</span>
      </button>
      {open && fit && <ChoicePopup anchor={ref.current} fit={fit} maxW={menuWidth(ref.current, 32, 160, 240)} pinned={pinned} items={items} selected={selected}
        searchPlaceholder={searchPlaceholder} emptyText={emptyText} tag={tag} onDismiss={() => setOpen(false)} onPick={onPick} />}
    </span>
  )
}

/** Mapkeuze in het bewerkscherm; "Ongesorteerd" = eruit halen (altijd bovenaan, vast, lichter). */
export function FolderDropdown({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const db = AppStore.db; const p = usePal()
  const unsorted = db.folders.find(f => f.system)!; const chosen = db.folder(value) ?? unsorted
  return <ChoiceDropdown prefix={tr('folder')} icon={FOLDER} current={chosen.name(db.lang)} description={tr('folder_0', chosen.name(db.lang))}
    bg={pastel(db.folder(value)?.color, p)} pinned={{ id: unsorted.id, label: unsorted.name(db.lang) }}
    items={db.userFolders().map(f => ({ id: f.id, label: f.name(db.lang), color: pastel(f.color, p) }))} selected={chosen.id}
    searchPlaceholder={tr('search_folder')} emptyText={tr('no_folders_found')} tag="mapmenu" onPick={onChange} block />
}

/** 5.9 (3.1): map als kleine, niet-tikbare chip met het mapicoon en de mapkleur (zoekresultaten bij een persoon). */
export function FolderChip({ folderId }: { folderId: string | null }) {
  const db = AppStore.db; const p = usePal()
  const f = db.folder(folderId) ?? db.folders.find(x => x.system); if (!f) return null
  return (
    <span class="catchip folderchip" data-testid="map-chip" style={{ background: pastel(f.color, p) ?? undefined }}>
      <SvgPaths paths={FOLDER} size={13} stroke={2} style={{ display: 'inline-block', verticalAlign: '-2px', marginRight: 4 }} />{f.name(db.lang)}
    </span>
  )
}

/** 5.3: categorie kiezen. "Geen categorie" (of "Alles") staat vast bovenaan. */
export function CategoryDropdown({ value, includeAll, includeNone = false, label, onChange, block = false }: { value: string | null; includeAll: boolean; includeNone?: boolean; label?: string; onChange: (id: string | null) => void; block?: boolean }) {
  const db = AppStore.db
  const current = value === ALL && includeAll ? tr('all') : value == null ? tr('no_category') : db.categoryName(value) ?? tr('all')
  const pinned: Choice = includeAll ? { id: ALL, label: tr('all') } : { id: null, label: tr('no_category') }
  const items: Choice[] = [...db.categories.map(c => ({ id: c.id, label: c.name(db.lang) })), ...(includeAll && includeNone ? [{ id: null, label: tr('no_category') }] : [])]
  return <ChoiceDropdown prefix={label != null ? label + ' ' : ''} current={current} description={(label ?? tr('category')) + ': ' + current} pinned={pinned}
    items={items} selected={value} searchPlaceholder={tr('search_category')} emptyText={tr('no_categories_found')} tag="categoriemenu" onPick={onChange} block={block} />
}

/**
 * 5.3: filtericoon (48) met het keuzemenu: "Alles" vast bovenaan, daaronder de categorieën. [tabKey] = "today", "insp" of "month".
 * E (11 dec): in Habits ("insp") en Maand ("month") één gecombineerd menu met meerdere categorieën en mappen (zie [MultiFilterPopup]);
 * het cijferbolletje rechtsboven telt de actieve filters.
 */
export function FilterButton({ tabKey }: { tabKey: string }) {
  const db = AppStore.db; const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false); const [fit, setFit] = useState<MenuFit | null>(null)
  const multi = tabKey === 'insp' || tabKey === 'month'
  const filter = Ui.filter(tabKey)
  const items: Choice[] = db.categories.map(c => ({ id: c.id, label: c.icon + '  ' + c.name(db.lang) }))
  const count = multi ? Ui.habitFilterCount() : 0
  const on = multi ? count > 0 : filter !== ALL
  const rows = multi ? db.categories.length + db.folders.length + 2 : items.length
  const desc = multi ? (count === 0 ? tr('all') : tr('filters_active_0', String(count))) : db.categoryName(on ? filter : null) ?? tr('all')
  return (
    <span style={{ display: 'inline-block', flex: '0 0 auto', position: 'relative' }}>
      <button ref={ref} type="button" class="iconbtn" aria-haspopup={multi ? 'menu' : 'listbox'} aria-expanded={open} aria-label={tr('filter')} aria-description={desc}
        data-testid={'filter-' + tabKey} onClick={() => { setFit(fitFor(ref.current, multi ? Math.min(MENU_ROW * rows + 2 * 28 + (rows > 12 ? MENU_ROW + 8 : 0), 400) : choiceNeed(rows))); setOpen(true) }}>
        <SvgPaths paths={FILTER} size={22} color={on ? 'var(--acc)' : 'var(--muted)'} stroke={on ? 2.4 : 1.8} />
      </button>
      {count > 0 && <span class="filter-badge" aria-hidden="true" data-testid="filter-teller">{count}</span>}
      {open && fit && (multi
        ? <MultiFilterPopup anchor={ref.current} fit={fit} maxW={menuWidth(ref.current, 16, 180, 260)} onDismiss={() => setOpen(false)} />
        : <ChoicePopup anchor={ref.current} fit={fit} maxW={menuWidth(ref.current, 16, 160, 240)} pinned={{ id: ALL, label: tr('all') }} items={items}
          selected={filter} searchPlaceholder={tr('search_category')} emptyText={tr('no_categories_found')} tag="filtermenu"
          onDismiss={() => setOpen(false)} onPick={id => Ui.setFilter(tabKey, id ?? ALL)} />)}
    </span>
  )
}

/** Kopje boven een groep in een menu (Categorieën, Mappen). */
function MenuHeading({ text }: { text: string }) {
  return <div role="presentation" class="menu-heading">{text}</div>
}

/** Regel met een vinkje dat aan en uit kan (meervoudige keuze). [lead] = icoon links. */
function CheckRow({ label, lead, checked, onClick, testId }: { label: string; lead?: ComponentChildren; checked: boolean; onClick: () => void; testId?: string }) {
  return (
    <button type="button" role="menuitemcheckbox" aria-checked={checked} class="menurow" data-testid={testId}
      style={{ background: checked ? 'var(--sel-tint)' : undefined }} onClick={onClick}>
      {lead}
      <span class="menurow-label" style={{ color: 'var(--ink)' }}>{label}</span>
      <span style={{ paddingLeft: 10, width: 30, flex: '0 0 auto', display: 'flex', justifyContent: 'flex-end' }}>
        {checked && <SvgPaths paths={CHECK} size={20} color="var(--green)" stroke={2.4} />}
      </span>
    </button>
  )
}

/**
 * E (11 dec): één filtermenu voor Habits en Maand. "Alles" bovenaan (groen vinkje als er niets gekozen is), dan Categorieën en
 * Mappen, elk met meerdere keuzes. Binnen een groep OF, tussen de groepen EN. Een tik werkt meteen en het menu blijft open;
 * het sluit door erbuiten (of opnieuw op het icoon) te tikken. Vlak, zonder schaduw, zoals de andere menu's.
 */
function MultiFilterPopup({ anchor, fit, maxW, onDismiss }: { anchor: Element | null; fit: MenuFit; maxW: number; onDismiss: () => void }) {
  const db = AppStore.db; const p = usePal()
  const [query, setQuery] = useState(''); const [closing, close] = useClosing()
  const f = Ui.habitFilter()
  const searchable = db.categories.length + db.folders.length > 10; const q = query.trim().toLowerCase()
  const hit = (label: string) => !searchable || q === '' || label.toLowerCase().includes(q)
  const cats = db.categories.filter(c => hit(c.name(db.lang)))
  const folders = db.folders.filter(x => hit(x.name(db.lang)))
  const none = f.cats.length === 0 && f.folders.length === 0
  return (
    <MenuPopup anchor={anchor} up={fit.up} onDismiss={() => close(onDismiss)} closing={closing} testId="filtermenu"
      style={{ minWidth: 180, maxWidth: maxW, maxHeight: fit.height }}>
      {searchable && <MenuSearch value={query} placeholder={tr('filter_search')} onValue={setQuery} />}
      <CheckRow label={tr('all')} checked={none} onClick={() => Ui.clearHabitFilter()} testId="filter-alles" />
      <MenuDivider />
      <div class="menu-scroll">
        {cats.length > 0 && <MenuHeading text={tr('categories')} />}
        {cats.map(c => <CheckRow key={c.id} label={c.name(db.lang)} checked={f.cats.includes(c.id)} onClick={() => Ui.toggleHabitFilter('cat', c.id)}
          lead={<span aria-hidden="true" style={{ width: 26, flex: '0 0 auto' }}>{c.icon}</span>} />)}
        {cats.length > 0 && folders.length > 0 && <MenuDivider />}
        {folders.length > 0 && <MenuHeading text={tr('filter_folders')} />}
        {folders.map(x => <CheckRow key={x.id} label={x.name(db.lang)} checked={f.folders.includes(x.id)} onClick={() => Ui.toggleHabitFilter('folder', x.id)}
          lead={<span aria-hidden="true" style={{ width: 26, flex: '0 0 auto', display: 'flex' }}>
            <SvgPaths paths={FOLDER} size={18} color="var(--ink)" fill={pastel(x.color, p) ?? 'none'} /></span>} />)}
        {cats.length === 0 && folders.length === 0 && <div style={{ minHeight: MENU_ROW, padding: '0 14px', display: 'flex', alignItems: 'center', color: 'var(--soft-text)', fontSize: 14 }}>{tr('no_categories_found')}</div>}
      </div>
    </MenuPopup>
  )
}

/**
 * 5.1: sorteren als icoon (lijntjes van aflopende lengte) met een aanraakvlak van 44. Een klein stipje rechtsboven zolang de keuze
 * niet de standaard is. Het menu opent direct onder het icoon, rechts uitgelijnd. Na een keuze: bewaren (commit).
 */
export function SortIcon({ current, iconSize = 24, options = SORTS, def = 'new', onPick, caption }: { current: string; iconSize?: number; options?: readonly string[]; def?: string; onPick: (k: string) => void; caption?: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false); const [fit, setFit] = useState<MenuFit | null>(null)
  const inset = (44 - iconSize) / 2
  return (
    <span style={{ display: 'inline-block', flex: '0 0 auto' }}>
      <button ref={ref} type="button" aria-haspopup="menu" aria-label={tr('sort') + sortLabel(current)}
        title={caption}
        style={{ width: 44, height: 44, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        onClick={() => { setFit(fitFor(ref.current, MENU_ROW * options.length, MENU_MIN, false)); setOpen(true) }}>
        <span style={{ position: 'relative', display: 'block', width: iconSize, height: iconSize }}>
          <SvgPaths paths={SORT} size={iconSize} color="var(--ink)" />
          {current !== def && <span data-testid="sorteer-stip" style={{ position: 'absolute', left: iconSize - 4, top: -4, width: 8, height: 8, borderRadius: 4, background: 'var(--acc)' }} />}
        </span>
      </button>
      {open && fit && (
        <MenuPopup anchor={ref.current} up={false} alignEnd endInset={inset} onDismiss={() => setOpen(false)} testId="sorteermenu"
          style={{ minWidth: 140, maxWidth: 200, maxHeight: fit.height }}>
          <div class="menu-scroll">
            {options.map(k => <MenuRow key={k} label={sortLabel(k)} selected={k === current} onClick={() => { onPick(k); setOpen(false); Ui.commit() }} />)}
          </div>
        </MenuPopup>
      )}
    </span>
  )
}

/** 5.5: taalkeuze in Instellingen; elke taal in zijn eigen naam. */
export function LanguageDropdown({ current, onPick, row = false }: { current: string; onPick: (lang: string) => void; row?: boolean }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false); const [fit, setFit] = useState<MenuFit | null>(null)
  const name = LANGS[current] ?? current
  const openMenu = () => { setFit(fitFor(ref.current, MENU_ROW * pickableLangs().length)); setOpen(true) }
  return (
    <span style={{ display: row ? 'block' : 'inline-block' }}>
      {row ? (
        /* 5.9 (7a): rij die eruitziet als een keuzeveld, taalnaam links en een chevron rechts */
        <button ref={ref} type="button" class="lang-row" aria-haspopup="listbox" aria-expanded={open} aria-label={tr('language') + ': ' + name} data-testid="taalkeuze" onClick={openMenu}>
          <span class="grow ellipsis">{name}</span>
          <SvgPaths paths={CHEVRON_DOWN} size={20} color="var(--muted)" style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform 160ms' }} />
        </button>
      ) : (
        <button ref={ref} type="button" class="dropbtn" aria-haspopup="listbox" aria-label={tr('language') + ': ' + name}
          style={{ minHeight: 44, padding: '8px 14px', background: 'var(--surface)' }} onClick={openMenu}>
          <span style={{ color: 'var(--ink)', fontSize: 15, fontWeight: 600 }}>{name}</span>
          <span style={{ color: 'var(--muted)', fontSize: 12, whiteSpace: 'pre' }}>{open ? '  ▴' : '  ▾'}</span>
        </button>
      )}
      {open && fit && (
        <MenuPopup anchor={ref.current} up={fit.up} onDismiss={() => setOpen(false)} testId="taalmenu" style={{ minWidth: 160, maxWidth: 220, maxHeight: fit.height }}>
          <div class="menu-scroll">
            {pickableLangs().map(k => [k, LANGS[k]] as const).map(([k, n]) => <MenuRow key={k} label={n} selected={k === current} onClick={() => { setOpen(false); if (k !== current) onPick(k) }} />)}
          </div>
        </MenuPopup>
      )}
    </span>
  )
}

/** Kleurkeuze voor een map: rond knopje met de huidige kleur; een tik toont de pasteltinten (en "geen kleur"). */
export function PastelPicker({ value, onChange }: { value: string | null; onChange: (hex: string | null) => void }) {
  const p = usePal(); const ref = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false)
  const Dot = ({ hex, size, selected }: { hex: string | null; size: number; selected: boolean }) => {
    const c = pastel(hex, p)
    return (
      <span style={{ width: size, height: size, borderRadius: '50%', background: c ?? 'var(--surface)', border: `${selected ? 2.5 : 1}px solid ${selected ? 'var(--acc)' : 'var(--line)'}`,
        display: 'block', position: 'relative', overflow: 'hidden' }}>
        {c == null && <svg width={size} height={size} style={{ position: 'absolute', inset: -1 }} aria-hidden="true">
          <line x1={size * .25} y1={size * .75} x2={size * .75} y2={size * .25} stroke="var(--muted)" stroke-width={1.5} /></svg>}
      </span>
    )
  }
  return (
    <span style={{ display: 'inline-block' }}>
      <button ref={ref} type="button" class="iconbtn" aria-label={tr('folder_colour') + (value ? pastelName(value) : tr('none'))} onClick={() => setOpen(true)}>
        <Dot hex={value} size={30} selected={false} />
      </button>
      {open && (
        <MenuPopup anchor={ref.current} up={fitFor(ref.current, 260).up} onDismiss={() => setOpen(false)} style={{ maxWidth: 300 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, padding: '4px 10px', maxWidth: 280 }}>
            {[null, ...PASTELS].map(hex => (
              <button key={String(hex)} type="button" class="iconbtn" aria-label={hex ? pastelName(hex) : tr('no_colour')} aria-pressed={hex === value}
                onClick={() => { onChange(hex); setOpen(false) }}><Dot hex={hex} size={34} selected={hex === value} /></button>
            ))}
          </div>
        </MenuPopup>
      )}
    </span>
  )
}

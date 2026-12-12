/*
 * Bouwstenen uit Ui.kt (en enkele uit Tasks.kt, Spotlight.kt, Components.kt): tekst, knoppen, keuzes, lijnicoontjes,
 * FitText, vensters (Dialog/Layer) en de terugknop. Kleuren altijd via de CSS-variabelen (zie theme.ts).
 */
import type { ComponentChildren, JSX, VNode } from 'preact'
import { createPortal } from 'preact/compat'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { DragHandle } from './reorder'
import { AppStore, Ui } from '../state'
import { ALL } from '../core/model'
import { tr } from '../core/i18n'
import { dayLetters } from '../core/dates'
import { pickTime, lockScroll } from './dom'

type Style = JSX.CSSProperties
type Cls = { class?: string; style?: Style }
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/* ---------------- icoontjes ---------------- */

/** Lijnicoon uit SVG-paden (24-raster), zoals SvgPaths in Ui.kt. [stroke] in rastereenheden (standaard 1,8). */
export function SvgPaths({ paths, size, color = 'currentColor', stroke = 1.8, fill = 'none', class: c, style, label }: { paths: readonly string[]; size: number; color?: string; stroke?: number; fill?: string; label?: string } & Cls) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} stroke-width={stroke} stroke-linecap="round" stroke-linejoin="round"
      class={c} style={{ flex: '0 0 auto', ...style }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
      {paths.map((d, i) => <path key={i} d={d} />)}
    </svg>
  )
}

/** 5.5: het plusteken zelf (zonder cirkel), voor de algemene toevoegknoppen. [stroke] in px. */
export function PlusMark({ size, stroke, color }: { size: number; stroke: number; color: string }) {
  const h = stroke / 2
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ overflow: 'visible', flex: '0 0 auto' }} aria-hidden="true" data-testid="plusteken">
      <path d={`M${h} ${size / 2}H${size - h}M${size / 2} ${h}V${size - h}`} stroke={color} stroke-width={stroke} stroke-linecap="round" fill="none" />
    </svg>
  )
}

/** Dikke dubbele aanhalingstekens (“): twee gevulde bolletjes met een staartje omhoog (QuoteIcon uit MainActivity.kt). */
export function QuoteIcon({ color, size = 24 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {[7.2, 16.8].map(x => (
        <g key={x}>
          <circle cx={x} cy={14.6} r={3.6} fill={color} />
          <path d={`M${x - 3.6} 14.6Q${x - 3.4} 8.2 ${x + 1.8} 6.2`} stroke={color} stroke-width={2.6} stroke-linecap="round" fill="none" />
        </g>
      ))}
    </svg>
  )
}

/* ---------------- tekst ---------------- */

/** Gedempte tekst (13sp, regelhoogte 1,35). */
export function Muted({ text, size = 13, class: c, style, children }: { text?: string; size?: number; children?: ComponentChildren } & Cls) {
  return <div class={c} style={{ color: 'var(--muted)', fontSize: size, lineHeight: `${size * 1.35}px`, ...style }}>{text}{children}</div>
}
/** Gewone tekst (15sp). [weight]: 400/600/700. */
export function Body({ text, size = 15, weight = 400, color = 'var(--ink)', class: c, style, children }: { text?: string; size?: number; weight?: number; color?: string; children?: ComponentChildren } & Cls) {
  return <div class={c} style={{ color, fontSize: size, fontWeight: weight, lineHeight: `${size * 1.35}px`, ...style }}>{text}{children}</div>
}
/** Kop in een kaart (15sp vet). */
export function Heading({ text }: { text: string }) { return <div class="heading" role="heading" aria-level={2}>{text}</div> }
/** Klein kopje boven een groep velden. */
export function Legend({ text }: { text: string }) { return <div class="legend">{text}</div> }

/**
 * 5.5: tekst op één regel die nooit wordt afgekapt: past hij niet, dan wordt hij stapsgewijs (0,5sp) kleiner tot [minSp].
 * Pas daarna een beletselteken. De ouder moet de breedte begrenzen (min-width: 0).
 */
export function FitText({ text, maxSp, minSp, color = 'var(--ink)', weight, family, class: c, style }: { text: string; maxSp: number; minSp: number; color?: string; weight?: number; family?: string } & Cls) {
  const ref = useRef<HTMLSpanElement>(null)
  const fit = () => {
    const el = ref.current; if (!el) return
    let sp = maxSp; el.style.fontSize = sp + 'px'
    while (el.scrollWidth > el.clientWidth + 0.5 && sp > minSp) { sp = Math.max(minSp, sp - 0.5); el.style.fontSize = sp + 'px' }
  }
  useLayoutEffect(fit, [text, maxSp, minSp, family, weight])
  useEffect(() => {
    const el = ref.current?.parentElement; if (!el || typeof ResizeObserver === 'undefined') return
    let w = el.clientWidth
    const ro = new ResizeObserver(() => { if (el.clientWidth !== w) { w = el.clientWidth; fit() } }); ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return <span ref={ref} class={c} style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', color, fontWeight: weight, fontFamily: family, fontSize: maxSp, ...style }}>{text}</span>
}

/* ---------------- knoppen en keuzes ---------------- */

/** Kaart: oppervlak met rand, hoek 12. [accent] = blauw streepje links. */
export function Card({ accent = false, class: c, style, children }: { accent?: boolean; children?: ComponentChildren } & Cls) {
  return <div class={cx('card', accent && 'accent', c)} style={style}>{children}</div>
}
/** Knop (minimaal 48 hoog). [primary] = gevuld blauw met witte tekst. */
export function Btn({ text, primary = false, enabled = true, onClick, class: c, style, label, testId }: { text: string; primary?: boolean; enabled?: boolean; onClick: () => void; label?: string; testId?: string } & Cls) {
  return <button type="button" class={cx('btn', primary && 'primary', c)} style={style} disabled={!enabled} onClick={onClick} aria-label={label} data-testid={testId}>{text}</button>
}
/** Keuzechip (radiogedrag). */
export function Chip({ text, selected, onClick }: { text: string; selected: boolean; onClick: () => void }) {
  return <button type="button" role="radio" aria-checked={selected} class={cx('chip', selected && 'sel')} onClick={onClick}>{text}</button>
}
/** Kleine omlijnde chip ("+ Tijd"). */
export function SmallChip({ text, description, onClick, enabled = true }: { text: string; description: string; onClick: () => void; enabled?: boolean }) {
  return <button type="button" class="smallchip" aria-label={description} disabled={!enabled} onClick={onClick}>{text}</button>
}
/** Toevoegknop: alleen een plusteken (donker beige; wit in donker), tikvlak 48. */
export function RoundAddButton({ description, onClick, class: c, style }: { description: string; onClick: () => void } & Cls) {
  return <button type="button" class={cx('iconbtn', c)} style={style} aria-label={description} onClick={onClick}><PlusMark size={22} stroke={3} color="var(--add-plus)" /></button>
}
/** Kleine ronde knop: groen + = toevoegen aan de planning, rood − = uit de planning halen. */
export function RoundToggle({ active, name, addLabel, removeLabel, onClick }: { active: boolean; name: string; addLabel?: string; removeLabel?: string; onClick: () => void }) {
  const fg = active ? 'var(--on-remove)' : 'var(--on-add)'
  return (
    <button type="button" class="roundtoggle" style={{ background: active ? 'var(--remove)' : 'var(--add)' }} onClick={onClick}
      aria-label={active ? removeLabel ?? tr('remove_0_from_the_plan', name) : addLabel ?? tr('add_0_to_the_plan', name)}>
      <svg width={14} height={14} viewBox="0 0 14 14" style={{ overflow: 'visible' }} aria-hidden="true">
        <path d={active ? 'M0 7H14' : 'M0 7H14M7 0V14'} stroke={fg} stroke-width={2.4} stroke-linecap="round" />
      </svg>
    </button>
  )
}

/** Keuzerondje met titel en uitleg; de hele regel is tikbaar (minimaal 48). */
export function RadioLine({ title, desc, selected, onClick }: { title: string; desc?: string | null; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={selected} class="radioline" onClick={onClick}>
      <span class={cx('radio', selected && 'on')}><span /></span>
      <span style={{ paddingRight: 4 }}>
        <Body text={title} size={15} weight={desc != null ? 600 : 400} />
        {desc != null && <Muted text={desc} size={12} />}
      </span>
    </button>
  )
}
/** Schakelaar met titel en uitleg. */
export function SwitchLine({ title, desc, checked, onChange }: { title: string; desc?: string | null; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} class="switchline" onClick={() => onChange(!checked)}>
      <span class="grow" style={{ paddingRight: 8 }}><Body text={title} size={14} />{desc != null && <Muted text={desc} size={12} />}</span>
      <span class={cx('switch', checked && 'on')} />
    </button>
  )
}
/** Tijdknop: toont "09:00" of "--:--" en opent de tijdkiezer; optioneel wissen (= geen tijdstip). */
export function TimeField({ label, value, clearable = false, onPick }: { label: string; value: string | null; clearable?: boolean; onPick: (v: string | null) => void }) {
  return (
    <div class="row">
      {label !== '' && <Body text={label} size={14} style={{ paddingRight: 6 }} />}
      <button type="button" class="timefield" aria-label={`${label} ${value ?? tr('no_time')}`} onClick={() => pickTime(value, onPick)}>{value ?? '--:--'}</button>
      {clearable && value != null && <button type="button" class="iconbtn" style={{ width: 40, height: 40, color: 'var(--muted)', fontSize: 20 }} aria-label={tr('clear_time')} onClick={() => onPick(null)}>×</button>}
    </div>
  )
}
/** Weekdagen ma t/m zo aan te tikken (1 = maandag … 7 = zondag). */
export function WeekdayPicker({ days, onChange }: { days: ReadonlySet<number>; onChange: (d: Set<number>) => void }) {
  const letters = dayLetters(AppStore.db.lang)
  return (
    <div class="weekdays">
      {[1, 2, 3, 4, 5, 6, 7].map(d => {
        const on = days.has(d)
        return <button key={d} type="button" role="checkbox" aria-checked={on} class={on ? 'on' : ''} aria-label={letters[d - 1]}
          onClick={() => { const n = new Set(days); if (on) n.delete(d); else n.add(d); onChange(n) }}>{letters[d - 1]}</button>
      })}
    </div>
  )
}
/** Groot vak met een plusteken dat openklapt naar een formulier. */
export function BigAddBox({ title, open, onOpen, children }: { title: string; open: boolean; onOpen: () => void; children?: ComponentChildren }) {
  return (
    <div class="bigadd">
      {!open
        ? <button type="button" class="bigadd-head" onClick={onOpen}>
            <Body text={title} size={16} weight={600} class="grow" />
            <span style={{ width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><PlusMark size={20} stroke={3} color="var(--add-plus)" /></span>
          </button>
        : <div style={{ padding: 14 }}><Body text={title} size={16} weight={600} style={{ paddingBottom: 8 }} />{children}</div>}
    </div>
  )
}
/** Knop "Habit toevoegen" (opent de Spotlight-zoeker). */
export function AddHabitButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" class="row" onClick={onClick} style={{ width: '100%', marginTop: 6, minHeight: 48, borderRadius: 12, background: 'var(--surface)', border: '1px solid var(--line)', padding: '0 12px', textAlign: 'left' }}>
      <span class="grow" style={{ color: 'var(--ink)', fontSize: 15, fontWeight: 600 }}>{tr('add_a_habit')}</span>
      <span style={{ width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><PlusMark size={16} stroke={2.6} color="var(--add-plus)" /></span>
    </button>
  )
}

/** D (11 dec): Material Symbols "theater_comedy" (outlined, Apache 2.0) als inline SVG; decoratief. */
export function TheaterIcon({ size = 18, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 -960 960 960" fill={color} aria-hidden="true" style={{ flex: '0 0 auto' }}>
      <path d="M760-660q17 0 28.5-11.5T800-700q0-17-11.5-28.5T760-740q-17 0-28.5 11.5T720-700q0 17 11.5 28.5T760-660Zm-160 0q17 0 28.5-11.5T640-700q0-17-11.5-28.5T600-740q-17 0-28.5 11.5T560-700q0 17 11.5 28.5T600-660Zm-20 136h200q0-35-30.5-55.5T680-600q-39 0-69.5 20.5T580-524ZM280-80q-100 0-170-70T40-320v-280h480v280q0 100-70 170T280-80Zm0-80q66 0 113-47t47-113v-200H120v200q0 66 47 113t113 47Zm400-200q-26 0-51.5-5.5T580-382v-94q22 17 47.5 26.5T680-440q66 0 113-47t47-113v-200H520v140h-80v-220h480v280q0 100-70 170t-170 70Zm-480-20q17 0 28.5-11.5T240-420q0-17-11.5-28.5T200-460q-17 0-28.5 11.5T160-420q0 17 11.5 28.5T200-380Zm160 0q17 0 28.5-11.5T400-420q0-17-11.5-28.5T360-460q-17 0-28.5 11.5T320-420q0 17 11.5 28.5T360-380Zm-80 136q39 0 69.5-20.5T380-320H180q0 35 30.5 55.5T280-244Zm0-96Zm400-280Z" />
    </svg>
  )
}

/** Gekozen categorie als chip met ✕ (wist het filter van tabblad [tabKey]). Alleen zichtbaar zolang er een filter actief is. */
export function FilterChip({ tabKey, class: c, style }: { tabKey: string } & Cls) {
  const db = AppStore.db
  // E (11 dec): in Habits en Maand één chip per gekozen categorie of map (✕ haalt alleen die weg)
  if (tabKey === 'insp' || tabKey === 'month') {
    const hf = Ui.habitFilter()
    const chips = [
      ...hf.cats.map(id => { const cat = db.category(id); return cat ? { kind: 'cat' as const, id, text: cat.icon + ' ' + cat.name(db.lang) } : null }),
      ...hf.folders.map(id => { const fo = db.folder(id); return fo ? { kind: 'folder' as const, id, text: '📁 ' + fo.name(db.lang) } : null }),
    ].filter((x): x is { kind: 'cat' | 'folder'; id: string; text: string } => x != null)
    if (chips.length === 0) return null
    return (
      <div class={cx('filterchips', c)} style={style} data-testid="filter-chips">
        {chips.map(x => (
          <button key={x.kind + x.id} type="button" class="filterchip" style={{ marginBottom: 0 }} aria-label={tr('clear_filter_0', x.text.slice(x.text.indexOf(' ') + 1))}
            onClick={() => Ui.toggleHabitFilter(x.kind, x.id)}>
            <span class="ellipsis">{x.text}</span><span style={{ fontWeight: 700 }}>&nbsp;&nbsp;✕</span>
          </button>
        ))}
      </div>
    )
  }
  const f = Ui.filter(tabKey)
  if (f === ALL) return null
  const cat = db.category(f); if (!cat) return null
  const name = cat.name(db.lang)
  return (
    <button type="button" class={cx('filterchip', c)} style={style} aria-label={tr('clear_filter_0', name)} onClick={() => Ui.setFilter(tabKey, ALL)}>
      <span class="ellipsis">{cat.icon + ' ' + name}</span><span style={{ fontWeight: 700 }}>&nbsp;&nbsp;✕</span>
    </button>
  )
}
/** Categorie als kleine, niet-tikbare chip (12sp). */
export function CategoryChip({ categoryId }: { categoryId: string | null }) {
  const db = AppStore.db; const c = db.category(categoryId); if (!c) return null
  return <span class="catchip">{c.icon + ' ' + c.name(db.lang)}</span>
}

/** Geen klikanimaties: in de webapp staat dat al centraal uit (CSS); dit is alleen een doorgeefluik. */
export function NoTapAnimation({ children }: { children?: ComponentChildren }) { return <>{children}</> }

/* ---------------- dagplanning: maten en lettertypen ---------------- */

/** Maten van de dagplanning (DayTokens uit ScreenToday.kt): "compact" of "large". */
export interface DayTokens { nameSp: number; taskSp: number; iconFactor: number; vpad: number; touch: number; check: number; tick: number; timeSp: number; headSp: number; labelSp: number }
export const DayTokens = {
  COMPACT: { nameSp: 20, taskSp: 20, iconFactor: 0.78, vpad: 1, touch: 44, check: 24, tick: 17, timeSp: 13, headSp: 18, labelSp: 14 } as DayTokens,
  LARGE: { nameSp: 26, taskSp: 26, iconFactor: 0.78, vpad: 4, touch: 48, check: 29, tick: 21, timeSp: 14, headSp: 20, labelSp: 16 } as DayTokens,
  of(view: string): DayTokens { return view === 'large' ? DayTokens.LARGE : DayTokens.COMPACT },
}
/** CSS-lettertype van de dagplanning: "standard" = het lettertype van de rest van de app, anders handschrift (Caveat). */
export function dayFontFamily(font: string): string { return font === 'standard' ? 'var(--font)' : 'var(--font-hand)' }

/**
 * 5.6.2: icoon vóór een naam in een lijst (Dag en Maand). [slot] = minstens één regel in de lijst heeft een icoon: dan krijgt elke
 * regel een vak van dezelfde breedte (één emoji in [sizeSp]), zodat alle namen op dezelfde x beginnen.
 */
export function IconSlot({ icon, slot, sizeSp, class: c, style, emptyTag = 'icoonvak', children }: { icon: string | null | undefined; slot: boolean; sizeSp: number; emptyTag?: string; children?: ComponentChildren } & Cls) {
  const has = icon != null && icon !== ''
  if (!has && !slot) return null
  return (
    <span class={c} data-testid={has ? undefined : emptyTag}
      style={{ display: 'inline-flex', justifyContent: 'center', alignItems: 'center', flex: '0 0 auto', width: slot ? emojiWidth(sizeSp) : undefined, overflow: 'visible', whiteSpace: 'nowrap', ...style }}>
      {has && children}
    </span>
  )
}
const ew = new Map<number, number>()
/** Breedte van één emoji in [sizeSp] (gemeten, met een veilige schatting als terugval). */
export function emojiWidth(sizeSp: number): number {
  let w = ew.get(sizeSp)
  if (w == null) {
    try {
      const ctx = document.createElement('canvas').getContext('2d')!
      ctx.font = `${sizeSp}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`
      w = Math.ceil(ctx.measureText('😀').width) || Math.ceil(sizeSp * 1.2)
    } catch { w = Math.ceil(sizeSp * 1.2) }
    ew.set(sizeSp, w)
  }
  return w
}

/**
 * Kop met inklappijltje (Gepland, Ongepland, Taken en Archief; FoldHeader uit Tasks.kt). Rechts van de naam [badge].
 * Met [icon] alleen het icoon (de schermlezer zegt de naam). Een tik telt mee voor de uitleg in Dag (introAct).
 */
export function FoldHeader({ title, badge, open, icon, badgeDesc = badge, onToggle, handle, class: c, style, trailing }: {
  title: string; badge: string; open: boolean; icon?: readonly string[]; badgeDesc?: string; onToggle: () => void
  handle?: DragHandle; trailing?: ComponentChildren } & Cls) {
  const t = DayTokens.of(AppStore.db.settings.dayView)
  return (
    <div class={cx('row', c)} style={style}>
      <button type="button" {...(handle as unknown as JSX.HTMLAttributes<HTMLButtonElement>)} class="foldheader grow" aria-expanded={open} aria-label={badgeDesc ? `${title}, ${badgeDesc}` : title}
        onClick={() => { AppStore.introAct(); onToggle() }}>
        <span style={{ width: 22, color: 'var(--muted)', fontSize: 16, flex: '0 0 auto' }} aria-hidden="true">{open ? '▾' : '▸'}</span>
        {icon ? <SvgPaths paths={icon} size={24} color="var(--ink)" stroke={1.9} />
          : <span class="ellipsis" role="heading" aria-level={2} style={{ color: 'var(--ink)', fontSize: t.headSp, fontWeight: 700, minWidth: 0 }}>{title}</span>}
        {badge !== '' && <span style={{ color: 'var(--muted)', fontSize: 13, whiteSpace: 'pre', flex: '0 0 auto' }}>{'  ' + badge}</span>}
      </button>
      {trailing}
    </div>
  )
}

/* ---------------- vensters ---------------- */

/** Rendert [children] direct in <body> (zodat een verschoven ouder, zoals een veegkaart, de laag niet meeneemt). */
export function Portal({ children }: { children?: ComponentChildren }): VNode {
  return createPortal(<>{children}</>, document.body) as unknown as VNode
}

const backStack: (() => void)[] = []
let ignorePops = 0
let backInstalled = false
function installBack(): void {
  if (backInstalled) return; backInstalled = true
  window.addEventListener('popstate', () => {
    if (ignorePops > 0) { ignorePops--; return }
    const top = backStack.pop(); top?.()
  })
}
/** Terugknop van de telefoon/browser sluit deze laag (BackHandler). Zolang [active] staat er een stap in de geschiedenis. */
export function useBackHandler(active: boolean, onBack: () => void): void {
  const cb = useRef(onBack); cb.current = onBack
  useEffect(() => {
    if (!active) return
    installBack()
    const entry = () => cb.current()
    backStack.push(entry)
    try { history.pushState({ crosshabitLayer: backStack.length }, '') } catch { /* sandbox */ }
    return () => {
      const i = backStack.indexOf(entry)
      if (i >= 0) { backStack.splice(i, 1); ignorePops++; try { history.back() } catch { ignorePops-- } }
    }
  }, [active])
}
/** Escape sluit. */
export function useEscape(onClose: () => void): void {
  const cb = useRef(onClose); cb.current = onClose
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); cb.current() } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [])
}

/**
 * Venster (AlertDialog): titel, inhoud en knoppen rechtsonder. Tik buiten, Escape of de terugknop = [onDismiss].
 * Knoppen: <TextBtn text=… onClick=… color="var(--remove)" />.
 */
export function Dialog({ title, onDismiss, buttons, children, testId }: { title?: ComponentChildren; onDismiss: () => void; buttons?: ComponentChildren; children?: ComponentChildren; testId?: string }) {
  useBackHandler(true, onDismiss); useEscape(onDismiss)
  useEffect(() => { lockScroll(true); return () => lockScroll(false) }, [])
  return (
    <Portal>
      <div class="dialog-scrim" onClick={e => { if (e.target === e.currentTarget) onDismiss() }}>
        <div class="dialog" role="dialog" aria-modal="true" data-testid={testId}>
          {title != null && <div class="dialog-title">{title}</div>}
          <div class="dialog-body">{children}</div>
          {buttons != null && <div class="dialog-buttons">{buttons}</div>}
        </div>
      </div>
    </Portal>
  )
}
/** Tekstknop in een venster (TextButton). */
export function TextBtn({ text, onClick, color, testId }: { text: string; onClick: () => void; color?: string; testId?: string }) {
  return <button type="button" class="textbtn" style={color ? { color } : undefined} onClick={onClick} data-testid={testId}>{text}</button>
}
/**
 * Schermvullende laag boven alles (bijv. de emoji-kiezer of een bewerkpagina), met eigen scrollgebied. De pagina eronder blijft staan.
 * Terugknop en Escape = [onClose].
 */
export function Layer({ onClose, children, class: c, style }: { onClose: () => void; children?: ComponentChildren } & Cls) {
  useBackHandler(true, onClose); useEscape(onClose)
  useEffect(() => { lockScroll(true); return () => lockScroll(false) }, [])
  return <Portal><div class={cx('layer', c)} style={style} role="dialog" aria-modal="true"><div class="layer-inner">{children}</div></div></Portal>
}
/** Kopregel van een laag: ✕ links en een titel (zoals in de Spotlight-zoeker). */
export function LayerHeader({ title, onClose, trailing }: { title: string; onClose: () => void; trailing?: ComponentChildren }) {
  return (
    <>
      <div class="row" style={{ padding: 4 }}>
        <button type="button" class="iconbtn" aria-label={tr('close')} onClick={onClose} style={{ color: 'var(--ink)', fontSize: 20 }}>✕</button>
        <div class="grow ellipsis" style={{ color: 'var(--ink)', fontSize: 18, fontWeight: 700, paddingLeft: 4 }}>{title}</div>
        {trailing}
      </div>
      <div style={{ height: 1, background: 'var(--line)', flex: '0 0 auto' }} />
    </>
  )
}

/** Zichtbaar deel van het scherm (krimpt boven het toetsenbord). */
export function useVisualViewport(): { top: number; height: number; ime: boolean } {
  const read = () => {
    const vv = window.visualViewport; const h = vv?.height ?? window.innerHeight
    return { top: vv?.offsetTop ?? 0, height: h, ime: window.innerHeight - h > 120 }
  }
  const [v, setV] = useState(read)
  useEffect(() => {
    const vv = window.visualViewport
    const upd = () => setV(o => { const n = read(); return n.top === o.top && n.height === o.height && n.ime === o.ime ? o : n })
    upd(); const t = setTimeout(upd, 120)
    vv?.addEventListener('resize', upd); vv?.addEventListener('scroll', upd); window.addEventListener('resize', upd)
    return () => { clearTimeout(t); vv?.removeEventListener('resize', upd); vv?.removeEventListener('scroll', upd); window.removeEventListener('resize', upd) }
  }, [])
  return v
}


/**
 * 5.9: onderblad (gedeeld door het exportvenster, de opruim-, reset- en herstelvragen, de categorie-opties en de personenimport).
 * Staat onderaan de zichtbare viewport, dus boven het toetsenbord; grijze achtergrond erachter. Tik ernaast, Escape of de
 * terugknop sluit, behalve zolang [locked] (bijvoorbeeld tijdens het versleutelen). Geen vaste maximale hoogte.
 */
export function BottomSheet({ onClose, locked = false, label, testId, children, class: c }: {
  onClose: () => void; locked?: boolean; label?: string; testId?: string; children?: ComponentChildren } & Cls) {
  const lockedRef = useRef(locked); lockedRef.current = locked
  const close = () => { if (!lockedRef.current) onClose() }
  useBackHandler(true, close); useEscape(close)
  useEffect(() => { lockScroll(true); return () => lockScroll(false) }, [])
  const vv = useVisualViewport()
  const bottom = Math.max(0, Math.round(window.innerHeight - (vv.top + vv.height)))
  return (
    <Portal>
      <div class="sheet-scrim" onClick={e => { if (e.target === e.currentTarget) close() }}>
        <div class={cx('sheet', c)} role="dialog" aria-modal="true" aria-label={label} data-testid={testId} style={{ bottom }}>
          <div class="sheet-grip" aria-hidden="true" />
          {children}
        </div>
      </div>
    </Portal>
  )
}

/** 5.9: keuzeknoppen als pillen in één groep (Instellingen); de gekozen is blauw met witte tekst. */
export function PillGroup<T extends string>({ value, options, onPick, label, testId }: {
  value: T; options: readonly { value: T; text: string; icon?: readonly string[]; testId?: string }[]; onPick: (v: T) => void; label: string; testId?: string }) {
  return (
    <div class="pills" role="radiogroup" aria-label={label} data-testid={testId}>
      {options.map(o => {
        const sel = o.value === value
        return (
          <button key={o.value} type="button" role="radio" aria-checked={sel} class={cx('pill', sel && 'sel')} data-testid={o.testId} onClick={() => onPick(o.value)}>
            {o.icon && <SvgPaths paths={o.icon} size={17} stroke={1.8} />}
            <span class="ellipsis">{o.text}</span>
          </button>
        )
      })}
    </div>
  )
}

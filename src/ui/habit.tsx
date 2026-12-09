/*
 * Habitonderdelen die meerdere schermen gebruiken: de habitrij (Components.kt), het habitformulier en de habitkiezer (Ui.kt)
 * en de icoonkiezer (EmojiButton/EmojiSheet uit Emoji.kt; de webapp heeft geen systeemkiezer: een vaste lijst plus een invulveld
 * waarin je met het emoji-toetsenbord elke emoji kunt kiezen).
 */
import type { ComponentChildren, JSX } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { AppStore } from '../state'
import { ALL_DAYS, normTimes, suggestNextTime } from '../core/model'
import type { Habit } from '../core/model'
import { tr } from '../core/i18n'
import { planLabel } from '../core/labels'
import { Emoji } from '../core/emoji'
import { FACE_HIGH } from './icons'
import { Body, Btn, Layer, LayerHeader, Legend, Muted, SmallChip, SvgPaths, WeekdayPicker } from './basics'
import { SwipeCard } from './swipe'
import type { DragHandle } from './reorder'
import { CategoryDropdown } from './menus'
import { TextField } from './fields'
import { habitBg } from './theme'
import { pickTime } from './dom'
import { webText } from './webtext'

/**
 * Habitrij: naam, Doel (klein eronder) en planning ("08:00 · ma wo vr"). Met [onEdit]/[onDelete]: veeg rechts = bewerken,
 * veeg links = knop "Verwijderen". [handle] = lang indrukken om te slepen (ReorderColumn). [inDay]: "· In dag" als hij in de planning staat.
 */
export function HabitRow({ h, handle, bg, onEdit, onDelete, showPlan = true, subline, deleteLabel, inDay = false, trailing, class: c, style }: {
  h: Habit; handle?: DragHandle; bg?: string; onEdit?: (() => void) | null; onDelete?: (() => void) | null; showPlan?: boolean; subline?: string | null
  deleteLabel?: string; inDay?: boolean; trailing?: ComponentChildren; class?: string; style?: JSX.CSSProperties }) {
  const db = AppStore.db; const name = h.name(db.lang); const fill = bg ?? habitBg(h)
  const plain = subline ?? (showPlan ? planLabel(h, db.lang) : null)
  // 5.6.2: "· In dag" achter tijd en dagen; afbreken alleen na een middenpunt (harde spaties binnen een onderdeel)
  const dayTag = inDay && h.active ? tr('in_day') : null
  const line = dayTag == null ? plain : [...(plain ? plain.split(' · ') : []), dayTag].map(x => x.replace(/ /g, ' ')).join(' · ')
  const small = showPlan && h.icon ? h.icon : null
  const content = (
    <div {...(handle as JSX.HTMLAttributes<HTMLDivElement>)} class="habitrow" style={{ background: fill,
      border: h.active ? '2.5px solid color-mix(in srgb, var(--acc) 70%, transparent)' : '1px solid var(--line)', ...handle?.style }}>
      <div class="grow">
        <Body text={name} size={16} weight={600} style={{ overflowWrap: 'anywhere' }} />
        {/* punt F: naam en doel altijd volledig (geen afkappen); lange teksten lopen door op meer regels */}
        {h.goal != null && h.goal.trim() !== '' && <div data-testid="habit-doel" style={{ color: 'var(--muted)', fontSize: 13, lineHeight: '18px', padding: '3px 0', overflowWrap: 'anywhere' }}>{h.goal}</div>}
        {((line != null && line !== '') || small != null) && (
          <div class="row" style={{ paddingTop: 2 }}>
            {small != null && <span aria-hidden="true" data-testid="habit-icoontje" style={{ fontSize: 11, lineHeight: '12px', paddingRight: 5, opacity: .85, whiteSpace: 'nowrap' }}>{Emoji.show(small, '')}</span>}
            {line != null && line !== '' && <span data-testid={dayTag != null ? 'habit-infoline' : undefined}
              style={{ color: 'var(--muted)', fontSize: 12, lineHeight: '20px', minWidth: 0, whiteSpace: 'pre-wrap' }}>{line}</span>}
          </div>
        )}
      </div>
      <span style={{ width: 8, flex: '0 0 auto' }} />
      {trailing}
    </div>
  )
  if (onEdit != null || onDelete != null) return <SwipeCard onEdit={onEdit ?? (() => {})} onDelete={onDelete ?? (() => {})} deleteLabel={deleteLabel ?? tr('delete_0', name)} class={c} style={style}>{content}</SwipeCard>
  return <div class={c} style={style}>{content}</div>
}

/** Invulveld om een bestaande habit uit Habits te kiezen (geen dubbel exemplaar); resultaten onder het veld. */
export function HabitPicker({ exclude, onPick }: { exclude: readonly string[]; onPick: (h: Habit) => void }) {
  const db = AppStore.db; const [q, setQ] = useState('')
  const matches = q.trim() === '' ? [] : db.library().filter(h => !exclude.includes(h.id) && h.name(db.lang).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6)
  return (
    <div style={{ width: '100%' }}>
      <TextField value={q} onValue={setQ} max={40} label={tr('choose_an_existing_habit')} placeholder={tr('type_to_search')} mic />
      {q.trim() !== '' && matches.length === 0 && <Muted text={tr('nothing_found_in_habits')} size={12} style={{ paddingTop: 4 }} />}
      {matches.map(h => (
        <button key={h.id} type="button" class="row" onClick={() => { onPick(h); setQ('') }}
          style={{ width: '100%', marginTop: 4, borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--line)', padding: '10px 12px', textAlign: 'left' }}>
          <Body text={h.name(db.lang)} size={14} class="grow" /><span style={{ color: 'var(--acc)', fontSize: 18, fontWeight: 700 }}>+</span>
        </button>
      ))}
    </div>
  )
}

/**
 * Habit bewerken, zo compact mogelijk: icoon + naam, Doel, tijden als chips (tik = wijzigen, ✕ = weg, "+ Tijd"), weekdagen, categorie
 * (en [extra], bijv. de mapkeuze). Opslaan blijft altijd eerst en in beeld. In een begrensde ouder scrollen alleen de velden.
 */
export function HabitForm({ initName = '', initTimes = [], initDays = ALL_DAYS, initCat = null, initGoal = null, initIcon = null, onCancel, extra, onSave, suggestGoal = null, class: c, style }: {
  initName?: string; initTimes?: readonly string[]; initDays?: ReadonlySet<number>; initCat?: string | null; initGoal?: string | null; initIcon?: string | null
  onCancel?: () => void; extra?: ComponentChildren; suggestGoal?: string | null
  onSave: (name: string, times: string[], days: Set<number>, cat: string | null, goal: string | null, icon: string | null) => void
  class?: string; style?: JSX.CSSProperties }) {
  const [name, setName] = useState(initName); const [times, setTimes] = useState<string[]>(() => normTimes(initTimes))
  const [icon, setIcon] = useState<string | null>(initIcon); const [days, setDays] = useState<Set<number>>(() => new Set(initDays))
  const [cat, setCat] = useState<string | null>(initCat); const [goal, setGoal] = useState(initGoal ?? '')
  const box = useRef<HTMLDivElement>(null); const [fixed, setFixed] = useState(false)
  // 5.4: categorie en map vast boven Opslaan zolang daar ruimte voor is (alleen in een begrensde ouder)
  useEffect(() => {
    const el = box.current; if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => { const cs = getComputedStyle(el); setFixed((cs.maxHeight !== 'none' || el.style.height !== '' || cs.flexGrow !== '0') && el.clientHeight >= 280) })
    ro.observe(el); return () => ro.disconnect()
  }, [])
  const set = (l: string[]) => setTimes(normTimes(l))
  const pickers = (
    <div style={{ paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
      <CategoryDropdown value={cat} includeAll={false} includeNone label={tr('category_2')} onChange={setCat} />
      {extra}
    </div>
  )
  const ok = name.trim() !== '' && days.size > 0
  return (
    <div ref={box} class={c} style={{ display: 'flex', flexDirection: 'column', minHeight: 0, ...style }}>
      <div style={{ flex: '0 1 auto', minHeight: 0, overflowY: fixed ? 'auto' : undefined }}>
        <div class="row">
          <EmojiButton emoji={icon} fallback="" description={icon ? tr('icon_0_2', icon) : tr('choose_icon')} size={40} clearable onPick={setIcon} />
          <TextField class="grow" style={{ marginLeft: 4 }} value={name} onValue={setName} max={60} label={tr('name')} mic={tr('name')} />
        </div>
        <TextField style={{ marginTop: 6 }} value={goal} onValue={setGoal} max={80} label={tr('goal_optional')} placeholder={webText('goal_placeholder')} mic={tr('goal')} testId="doelveld" />
        {/* punt 3: korte suggesties om over te nemen of aan te passen (het doel = waarom je dit volhoudt, geen frequentie) */}
        <GoalSuggestions current={goal} first={suggestGoal} onPick={setGoal} />
        <div class="flow" style={{ paddingTop: 8 }}>
          {times.map(tm => (
            <span key={tm} class="row" style={{ height: 40, borderRadius: 20, background: 'var(--chip-bg)' }}>
              <button type="button" aria-label={tr('change_time_0', tm)} onClick={() => pickTime(tm, nv => set(times.map(x => x === tm ? nv : x)))}
                style={{ height: '100%', padding: '0 4px 0 12px', color: 'var(--chip-text)', fontSize: 15, fontWeight: 600 }}>{tm}</button>
              <button type="button" class="iconbtn" aria-label={tr('remove_time_0', tm)} onClick={() => setTimes(times.filter(x => x !== tm))}
                style={{ width: 36, height: 36, color: 'var(--chip-text)', fontSize: 13 }}>✕</button>
            </span>
          ))}
          <SmallChip text={'+ ' + tr('time')} description={tr('add_time')} onClick={() => pickTime(suggestNextTime(times), nv => set([...times, nv]))} />
        </div>
        <Legend text={tr('weekdays')} />
        <WeekdayPicker days={days} onChange={setDays} />
        {!fixed && pickers}
      </div>
      {fixed && pickers}
      <div class="flow" style={{ paddingTop: 10 }}>
        <Btn text={'✓  ' + tr('save')} primary enabled={ok} onClick={() => onSave(name.trim(), times, days, cat, goal.trim() === '' ? null : goal.trim(), icon)} />
        {onCancel && <Btn text={tr('cancel')} onClick={onCancel} />}
      </div>
      {days.size === 0 && <Muted text={tr('choose_at_least_one_day')} size={12} style={{ paddingTop: 4 }} />}
    </div>
  )
}

/* ---------------- icoonkiezer ---------------- */

/** Smiley met een klein groen plusje rechtsonder: "icoon toevoegen". */
export function SmileyPlus({ size }: { size: number }) {
  const s = size * 0.46
  return (
    <span style={{ position: 'relative', width: size, height: size, display: 'block' }}>
      <SvgPaths paths={FACE_HIGH} size={size} color="var(--muted)" />
      <span style={{ position: 'absolute', right: 0, bottom: 0, width: s, height: s, borderRadius: '50%', background: 'var(--green)', color: '#fff',
        fontSize: size * 0.36, lineHeight: `${s}px`, fontWeight: 700, textAlign: 'center', letterSpacing: 0 }}>+</span>
    </span>
  )
}

/** Rond icoon (tikvlak minstens 48) dat de icoonkiezer opent. [clearable]: zonder icoon de smiley met plusje, en "Geen icoon" in de kiezer. */
export function EmojiButton({ emoji, fallback, description, size = 44, onPick, clearable = false }: { emoji: string | null; fallback: string; description: string; size?: number; onPick: (e: string | null) => void; clearable?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" class="iconbtn" style={{ width: Math.max(size, 48), height: Math.max(size, 48) }} aria-label={description} onClick={() => setOpen(true)}>
        <span style={{ width: size, height: size, borderRadius: '50%', background: 'var(--bg)', border: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: size * 0.55, lineHeight: 1, letterSpacing: 0 }}>
          {(emoji == null || emoji === '') && clearable ? <SmileyPlus size={size * 0.7} /> : Emoji.show(emoji, fallback)}
        </span>
      </button>
      {open && <EmojiSheet clearable={clearable && emoji != null && emoji !== ''} onDismiss={() => setOpen(false)} onPick={e => { onPick(e); setOpen(false) }} />}
    </>
  )
}

/** Vaste keuze, in groepen (gezichten, mensen en activiteit, natuur, eten, dingen, plekken, symbolen). */
export const EMOJI_GROUPS: string[][] = [
  ['😊', '😌', '🙂', '😀', '😄', '🥰', '😍', '🤩', '😎', '🤓', '🤔', '🤫', '😴', '🥱', '😇', '🥳', '😤', '😅', '🙃', '🤗', '❤️', '🧡', '💛', '💚', '💙', '💜', '🤍', '💌'],
  ['🚶', '🏃', '🧘', '🤸', '🏋️', '🚴', '🏊', '🧗', '⛹️', '🙆', '🙏', '👀', '🧠', '💪', '👫', '👨‍👩‍👧', '🤝', '👋', '✍️', '🛌', '🛀', '💆', '🧑‍🍳', '🧑‍💻', '⚽', '🎾', '🏸', '🥾'],
  ['🌱', '🌿', '🪴', '🌻', '🌸', '🌷', '🍀', '🍁', '🌳', '🌊', '🌍', '🌞', '☀️', '🌅', '🌄', '🌇', '🌆', '🌃', '🌛', '⭐', '🌈', '⚡', '❄️', '🔥', '💧', '🐦', '🐢', '🐶', '🐱', '🦋'],
  ['☕', '🍵', '💧', '🥤', '🥗', '🍲', '🍱', '🍎', '🍌', '🥕', '🥦', '🥑', '🍞', '🥚', '🍳', '🥣', '🍫', '🍪', '🥂', '🍷', '🚰', '💊'],
  ['📚', '📖', '📓', '📔', '📒', '📝', '✏️', '🖋️', '🖌️', '🖍️', '🎨', '🎵', '🎧', '🎸', '🎻', '🎼', '🎙️', '📻', '🎬', '📸', '🎮', '🧩', '🎲', '♟️', '🧶', '💻', '📱', '📵',
    '📞', '✉️', '📥', '📋', '🗂️', '🗒️', '📜', '🔑', '💡', '🕯️', '🛏️', '🛁', '🧹', '🧺', '🧼', '🪥', '💰', '🎁', '🎓', '⚙️', '🔎', '🧮', '⏰', '⏱️', '⌛', '🕰️'],
  ['🏠', '🛖', '🏡', '🏢', '🏫', '🏥', '⛪', '🏞️', '🏖️', '⛰️', '🗺️', '🚗', '🚲', '🚌', '🚆', '✈️', '⛵', '🚀'],
  ['✅', '☑️', '✔️', '⭕', '❗', '❓', '💤', '💭', '🔄', '🔁', '🔕', '🚫', '⏸️', '♨️', '⚛️', '🎯', '🔢', '🆕', '💯', '♻️', '☮️', '🕊️'],
]

/** Schermvullende icoonkiezer: vaste lijst plus een veld voor elke andere emoji (emoji-toetsenbord). */
export function EmojiSheet({ clearable = false, onDismiss, onPick }: { clearable?: boolean; onDismiss: () => void; onPick: (e: string | null) => void }) {
  const [typed, setTyped] = useState('')
  return (
    <Layer onClose={onDismiss}>
      <LayerHeader title={tr('choose_an_icon')} onClose={onDismiss} trailing={clearable ? <Btn text={tr('no_icon')} onClick={() => onPick(null)} style={{ marginRight: 8 }} /> : undefined} />
      <div style={{ padding: '8px 12px 0' }}>
        <TextField value={typed} max={16} placeholder="😀 …" ariaLabel={tr('choose_an_icon')} capitalize="none" focusMode="none" bg="var(--surface)"
          onValue={v => { const e = Emoji.single(v); if (e) onPick(e); else setTyped(v) }} />
      </div>
      <div style={{ flex: '1 1 auto', overflowY: 'auto', padding: '0 12px 12px', overscrollBehavior: 'contain' }}>
        {EMOJI_GROUPS.map((g, i) => (
          <div key={i}>
            <div style={{ height: 1, background: 'var(--line)', margin: '10px 0' }} />
            <div class="emoji-grid">{g.map(e => <button key={e} type="button" aria-label={e} onClick={() => onPick(e)}>{e}</button>)}</div>
          </div>
        ))}
      </div>
    </Layer>
  )
}


/** Suggesties onder het doelveld: eerst het standaarddoel van deze habit (als dat er is), daarna algemene. Tik = overnemen. */
function GoalSuggestions({ current, first, onPick }: { current: string; first: string | null; onPick: (g: string) => void }) {
  const list = [...new Set([first, ...['goal_s1', 'goal_s2', 'goal_s3', 'goal_s4', 'goal_s5', 'goal_s6'].map(k => webText(k))].filter((x): x is string => x != null && x.trim() !== ''))]
    .filter(g => g !== current.trim())
  if (list.length === 0) return null
  return (
    <div data-testid="doel-suggesties" style={{ paddingTop: 6 }}>
      <div class="sr-only">{webText('goal_suggestions')}</div>
      <div class="goal-sugs" role="list" aria-label={webText('goal_suggestions')}>
        {list.map(g => <button key={g} type="button" role="listitem" class="goal-sug" onPointerDown={e => e.preventDefault()} onClick={() => onPick(g)}>{g}</button>)}
      </div>
    </div>
  )
}

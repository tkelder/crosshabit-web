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
import { planLabel, planSummary } from '../core/labels'
import { SUGGESTION_LIMIT, norm, wordStartAt } from '../core/personsearch'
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
export function HabitRow({ h, handle, bg, onEdit, onDelete, showPlan = true, subline, deleteLabel, inDay = false, planLine, trailing, class: c, style }: {
  h: Habit; handle?: DragHandle; bg?: string; onEdit?: (() => void) | null; onDelete?: (() => void) | null; showPlan?: boolean; subline?: string | null
  deleteLabel?: string; inDay?: boolean; planLine?: { text: string; onClick: () => void } | null; trailing?: ComponentChildren; class?: string; style?: JSX.CSSProperties }) {
  const db = AppStore.db; const name = h.name(db.lang); const fill = bg ?? habitBg(h)
  const plain = subline ?? (showPlan ? planLabel(h, db.lang) : null)
  // 5.6.2: "· In dag" achter tijd en dagen; afbreken alleen na een middenpunt (harde spaties binnen een onderdeel)
  const dayTag = inDay && h.active ? tr('in_day') : null
  const line = dayTag == null ? plain : [...(plain ? plain.split(' · ') : []), dayTag].map(x => x.replace(/ /g, ' ')).join(' · ')
  const small = (showPlan || planLine !== undefined) && h.icon ? h.icon : null
  const content = (
    <div {...(handle as JSX.HTMLAttributes<HTMLDivElement>)} class="habitrow" style={{ background: fill,
      border: h.active ? '2.5px solid color-mix(in srgb, var(--acc) 70%, transparent)' : '1px solid var(--line)', ...handle?.style }}>
      <div class="grow">
        <Body text={name} size={16} weight={600} style={{ overflowWrap: 'anywhere' }} />
        {/* punt F: naam en doel altijd volledig (geen afkappen); lange teksten lopen door op meer regels */}
        {h.goal != null && h.goal.trim() !== '' && <div data-testid="habit-doel" style={{ color: 'var(--muted)', fontSize: 13, lineHeight: '18px', padding: '3px 0', overflowWrap: 'anywhere' }}>{h.goal}</div>}
        {/* U1 (11 dec): het icoontje staat links onderin, op dezelfde regel als de dagen en tijden */}
        {((line != null && line !== '') || small != null || planLine != null) && (
          <div class="row" style={{ paddingTop: 2, alignItems: 'center' }}>
            {small != null && <span aria-hidden="true" data-testid="habit-icoontje" style={{ fontSize: 16, lineHeight: '20px', paddingRight: 6, whiteSpace: 'nowrap', flex: '0 0 auto' }}>{Emoji.show(small, '')}</span>}
            {line != null && line !== '' && <span data-testid={dayTag != null ? 'habit-infoline' : undefined}
              style={{ color: 'var(--muted)', fontSize: 12, lineHeight: '20px', minWidth: 0, whiteSpace: 'pre-wrap' }}>{line}</span>}
            {/* Vandaag-lijst: de dagen-regel (0,75rem); tikken opent het bewerkscherm */}
            {planLine != null && (
              <button type="button" class="daysline" data-testid="dagen-regel" onClick={e => { e.stopPropagation(); planLine.onClick() }}
                onPointerDown={e => e.stopPropagation()} aria-label={`${planLine.text}. ${tr('edit')}: ${name}`}>{planLine.text}</button>
            )}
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
  const matches = q.trim() === '' ? [] : db.library().filter(h => !exclude.includes(h.id) && wordStartAt(norm(h.name(db.lang)), norm(q)) != null).slice(0, SUGGESTION_LIMIT)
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
export function HabitForm({ initName = '', initTimes = [], initDays = ALL_DAYS, initCat = null, initGoal = null, initIcon = null, onCancel, extra, onSave, class: c, style }: {
  initName?: string; initTimes?: readonly string[]; initDays?: ReadonlySet<number>; initCat?: string | null; initGoal?: string | null; initIcon?: string | null
  onCancel?: () => void; extra?: ComponentChildren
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
  // een tijd die er al staat wordt niet dubbel toegevoegd: zeg dat in het formulier zelf (de melding bovenin valt achter het venster)
  const [timeMsg, setTimeMsg] = useState(''); const msgTimer = useRef<number>()
  const say = (t: string) => { setTimeMsg(t); window.clearTimeout(msgTimer.current); msgTimer.current = window.setTimeout(() => setTimeMsg(''), 3000) }
  useEffect(() => () => window.clearTimeout(msgTimer.current), [])
  const pickers = (
    <div style={{ paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'stretch' }}>
      {/* 5.9 (3.2): categorie en map even breed; lange tekst eindigt op "..", zonder inkrimpanimatie */}
      <CategoryDropdown value={cat} includeAll={false} includeNone label={tr('category_2')} onChange={setCat} block />
      {extra}
    </div>
  )
  // briefing 2: alleen een lege naam blokkeert Opslaan; zonder dagen is de habit "Niet gepland"
  const ok = name.trim() !== ''
  const noDays = days.size === 0
  return (
    <div ref={box} class={c} style={{ display: 'flex', flexDirection: 'column', minHeight: 0, ...style }}>
      <div style={{ flex: '0 1 auto', minHeight: 0, overflowY: fixed ? 'auto' : undefined }}>
        <div class="row">
          <EmojiButton emoji={icon} fallback="" description={icon ? tr('icon_0_2', icon) : tr('choose_icon')} size={40} clearable onPick={setIcon} />
          <TextField class="grow" style={{ marginLeft: 4 }} value={name} onValue={setName} max={60} label={tr('name')} mic={tr('name')} />
        </div>
        <TextField style={{ marginTop: 6 }} value={goal} onValue={setGoal} max={80} label={tr('goal_optional')} placeholder={webText('goal_placeholder')} mic={tr('goal')} testId="doelveld" />
        <div class="flow" style={{ paddingTop: 8 }}>
          {times.map(tm => (
            <span key={tm} class="row" style={{ height: 40, borderRadius: 20, background: 'var(--chip-bg)' }}>
              <button type="button" aria-label={tr('change_time_0', tm)} onClick={() => pickTime(tm, nv => { if (nv !== tm && times.includes(nv)) say(webText('time_exists', nv)); else set(times.map(x => x === tm ? nv : x)) })}
                style={{ height: '100%', padding: '0 4px 0 12px', color: 'var(--chip-text)', fontSize: 15, fontWeight: 600 }}>{tm}</button>
              <button type="button" class="iconbtn" aria-label={tr('remove_time_0', tm)} onClick={() => setTimes(times.filter(x => x !== tm))}
                style={{ width: 36, height: 36, color: 'var(--chip-text)', fontSize: 13 }}>✕</button>
            </span>
          ))}
          <SmallChip text={'+ ' + tr('time')} description={tr('add_time')} enabled={!noDays} onClick={() => pickTime(suggestNextTime(times), nv => { if (times.includes(nv)) say(webText('time_exists', nv)); else set([...times, nv]) })} />
        </div>
        <div role="status" aria-live="polite" data-testid="tijd-melding" style={{ color: 'var(--muted)', fontSize: 13, paddingTop: timeMsg ? 4 : 0 }}>{timeMsg}</div>
        {/* U8 (11 dec): "Alles uit" iets hoger, met ruimte boven de zondag */}
        <div class="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', paddingBottom: 8 }}>
          <Legend text={tr('weekdays')} />
          <button type="button" class="btn small" data-testid="dagen-alles-uit" disabled={noDays} style={{ minHeight: 48 }}
            onClick={() => { setDays(new Set()); setTimes([]) }}>{tr('habit_days_all_off')}</button>
        </div>
        <WeekdayPicker days={days} onChange={d => { setDays(d); if (d.size === 0) setTimes([]) }} />
        <div role="status" aria-live="polite" data-testid="plan-samenvatting" style={{ color: 'var(--muted)', fontSize: 14, paddingTop: 6 }}>{planSummary(days, times, AppStore.db.lang)}</div>
        {!fixed && pickers}
      </div>
      {fixed && pickers}
      {/* U9 (11 dec): Annuleren links van Opslaan, beide rechts uitgelijnd */}
      <div class="flow" style={{ paddingTop: 10, justifyContent: 'flex-end' }}>
        {onCancel && <Btn text={tr('cancel')} onClick={onCancel} />}
        <Btn text={'✓  ' + tr('save')} primary enabled={ok} onClick={() => onSave(name.trim(), times, days, cat, goal.trim() === '' ? null : goal.trim(), icon)} />
      </div>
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
export function EmojiButton({ emoji, fallback, description, size = 44, onPick, clearable = false, plusWhenEmpty = clearable }: { emoji: string | null; fallback: string; description: string; size?: number; onPick: (e: string | null) => void; clearable?: boolean; plusWhenEmpty?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" class="iconbtn" style={{ width: Math.max(size, 48), height: Math.max(size, 48) }} aria-label={description} onClick={() => setOpen(true)}>
        <span style={{ width: size, height: size, borderRadius: '50%', background: 'var(--bg)', border: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: size * 0.55, lineHeight: 1, letterSpacing: 0 }}>
          {(emoji == null || emoji === '') && plusWhenEmpty ? <SmileyPlus size={size * 0.7} /> : Emoji.show(emoji, fallback)}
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



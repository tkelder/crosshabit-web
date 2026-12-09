/*
 * Spotlight-zoeker (Spotlight.kt): één schermvullend scherm om habits aan een persoon toe te voegen (of nieuwe habits in Habits).
 * Zoekveld en ✓ staan onderaan, direct boven het toetsenbord; de beste treffer staat vlak boven het veld.
 * Openen via openSpotlight/openQuickAdd: de laag komt in Ui.overlay; het scherm eronder blijft staan, met zijn scrollpositie.
 */
import type { ComponentChildren, JSX } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import type { Habit } from '../core/model'
import { tr, trn } from '../core/i18n'
import { SpotSearch } from '../core/search'
import type { Hit } from '../core/search'
import { CategoryChip, LayerHeader, Muted, useBackHandler, useEscape, useVisualViewport } from './basics'
import { TextField } from './fields'
import { Feedback } from './dom'
import { alpha, reducedMotion, usePal } from './theme'

const NEW_ROW = '\u0000new'

/** Opent de Spotlight-zoeker. [isLinked]: staat al bij deze persoon. [onPick]/[onCreate]: toevoegen. */
export function openSpotlight(isLinked: (id: string) => boolean, onPick: (h: Habit) => void, onCreate: (name: string) => void): void {
  Ui.overlay = () => <SpotlightAdd isLinked={isLinked} onPick={onPick} onCreate={onCreate} onClose={() => { Ui.overlay = null }} />
}
/** Nieuwe habits in Habits: hetzelfde scherm zonder zoeken. [onCreate] geeft false als de naam al bestaat. */
export function openQuickAdd(onCreate: (name: string) => boolean): void {
  Ui.overlay = () => <SpotlightAdd isLinked={() => false} onPick={() => {}} onCreate={onCreate} search={false} onClose={() => { Ui.overlay = null }} />
}

function Highlight({ hit }: { hit: Hit }) {
  const marks = new Array<boolean>(hit.name.length).fill(false)
  hit.ranges.forEach(([a, b]) => { for (let i = a; i < b && i < marks.length; i++) marks[i] = true })
  const parts: [string, boolean][] = []
  for (let i = 0; i < hit.name.length; i++) { const last = parts[parts.length - 1]; if (last && last[1] === marks[i]) last[0] += hit.name[i]; else parts.push([hit.name[i], marks[i]]) }
  return <>{parts.map(([t, m], i) => m ? <b key={i} style={{ color: 'var(--acc)', fontWeight: 700 }}>{t}</b> : <span key={i}>{t}</span>)}</>
}

function rowStyle(marked: boolean, accent: string) {
  return { width: '100%', minHeight: 56, borderRadius: 12, background: marked ? alpha(accent, .12) : 'var(--surface)',
    border: `1px solid ${marked ? alpha(accent, .6) : 'var(--line)'}`, padding: '8px 12px', textAlign: 'left' as const, flex: '0 0 auto' }
}
function Badge({ linked }: { linked: boolean }) {
  return <span style={{ width: 32, height: 32, borderRadius: '50%', background: linked ? 'var(--green)' : 'var(--chip-bg)', color: linked ? '#fff' : 'var(--chip-text)',
    fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto', letterSpacing: 0 }}>{linked ? '✓' : '+'}</span>
}

export function SpotlightAdd({ isLinked, onPick, onCreate, search = true, onClose }: {
  isLinked: (id: string) => boolean; onPick: (h: Habit) => void; onCreate: (name: string) => unknown; search?: boolean; onClose: () => void }) {
  const p = usePal(); const db = AppStore.db; const vv = useVisualViewport()
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [flash, setFlash] = useState<string | null>(null)
  const [hits, setHits] = useState<Hit[]>([]); const [added, setAdded] = useState<string[]>([])
  // punt 10: streepjes rond het vinkje na toevoegen aan een persoon (niet bij "minder beweging")
  const [burst, setBurst] = useState(0); const [rays, setRays] = useState(false)
  useEffect(() => {
    if (burst === 0 || reducedMotion()) return
    setRays(false); const r = requestAnimationFrame(() => setRays(true)); const t = setTimeout(() => setRays(false), 600)
    return () => { cancelAnimationFrame(r); clearTimeout(t) }
  }, [burst])
  const input = useRef<HTMLInputElement>(null); const list = useRef<HTMLDivElement>(null)
  const query = q.trim()
  const close = () => { input.current?.blur(); onClose() }
  useBackHandler(true, close); useEscape(close)
  useEffect(() => { if (Ui.toastState) Ui.toastDismiss() }, [])               // 5.4: een melding onderin mag deze laag niet bedekken

  const library = db.library()
  useEffect(() => {
    if (query === '' || !search) { setHits([]); return }
    const t = setTimeout(() => {
      // 4.9: kopieën met dezelfde naam één keer; die in Habits gaat voor
      const seen = new Set<string>(); const snap: [string, string][] = []
      for (const h of [...db.library(), ...db.habits.filter(x => !x.inLibrary)]) { const k = h.name(db.lang).trim().toLowerCase(); if (!seen.has(k)) { seen.add(k); snap.push([h.id, h.name(db.lang)]) } }
      setHits(SpotSearch.rank(snap, query))
    }, 100)
    return () => clearTimeout(t)
  }, [query, db.habits.length, db.lang])
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight }, [query === '', hits])
  useEffect(() => { if (flash == null) return; const t = setTimeout(() => setFlash(null), 700); return () => clearTimeout(t) }, [flash])

  const exact = query === '' || !search ? undefined : db.findByName(query)
  const best = hits.find(h => !isLinked(h.id))
  const marked: string | null = query === '' ? null : !search ? NEW_ROW : exact ? exact.id : best && best.clear ? best.id : NEW_ROW

  const pick = (h: Habit) => {
    if (isLinked(h.id)) { setStatus(tr('0_is_already_linked', h.name(db.lang))); return }
    onPick(h); Feedback.haptic(); setFlash(h.id); setBurst(x => x + 1); setQ(''); setStatus(tr('0_added', h.name(db.lang)))
  }
  const create = (name: string) => {
    const n = name.trim(); if (n === '') return
    if (!search) {
      if (onCreate(n) === false) { setStatus(tr('0_already_exists', n)); return }
      Feedback.haptic(); setQ(''); setAdded([n, ...added]); setStatus(tr('0_is_at_the_top_of', n)); return
    }
    const f = db.findByName(n); if (f) { pick(f); return }                 // nooit een dubbele habit
    onCreate(n); Feedback.haptic(); setBurst(x => x + 1); setQ(''); setStatus(tr('new_habit_0_added', n))
  }
  const confirm = () => { if (marked == null) return; if (marked === NEW_ROW) create(query); else { const h = db.habit(marked); if (h) pick(h) } }
  const enabled = query !== ''

  const Row = ({ h, title, linked, mark }: { h: Habit; title: ComponentChildren; linked: boolean; mark: boolean }) => (
    <button type="button" class="row" style={rowStyle(mark, p.acc)} aria-pressed={mark} aria-description={linked ? tr('already_linked') : undefined} onClick={() => pick(h)}>
      <span class="grow">
        <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', color: 'var(--ink)', fontSize: 17, lineHeight: '24px', fontWeight: 600, overflow: 'hidden' }}>{title}</span>
        {h.categoryId != null && <span style={{ display: 'block', paddingTop: 3 }}><CategoryChip categoryId={h.categoryId} /></span>}
      </span>
      <span style={{ width: 8 }} />
      <Badge linked={linked} />
    </button>
  )

  return (
    // Vanadium (en andere browsers die bij het toetsenbord alleen het zichtbare deel verkleinen): de laag volgt dat zichtbare deel,
    // zodat het zoekveld altijd net boven het toetsenbord staat en de resultaten erboven meeschuiven
    <div class="col" data-testid="spotlight" style={{ position: 'absolute', left: 0, right: 0, top: vv.top, height: vv.height, background: 'var(--bg)',
      padding: `var(--safe-top) var(--safe-right) ${vv.ime ? '0px' : 'var(--safe-bottom)'} var(--safe-left)` }}>
      <div class="col" style={{ width: '100%', maxWidth: 'var(--max-w)', margin: '0 auto', flex: '1 1 auto', minHeight: 0 }}>
        <LayerHeader title={search ? tr('add_a_habit') : tr('new_habits')} onClose={close} />
        {/* resultaten: beste onderaan, vlak boven het veld */}
        <div ref={list} style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', display: 'flex', flexDirection: 'column-reverse', gap: 6, padding: '8px 12px' }}>
          {search && query !== '' && hits.length === 0 && exact == null && <Muted text={tr('no_existing_habit_found')} size={13} style={{ padding: 4 }} />}
          {query !== '' && exact == null && (
            <button type="button" class="row" style={rowStyle(marked === NEW_ROW, p.acc)} aria-pressed={marked === NEW_ROW} onClick={() => create(query)}>
              <span style={{ color: 'var(--acc)', fontSize: 18, fontWeight: 700 }}>＋</span><span style={{ width: 10 }} />
              <span class="ellipsis" style={{ color: 'var(--ink)', fontSize: 15 }}>{search ? tr('add_0_as_a_new_habit', query) : tr('add_0', query)}</span>
            </button>
          )}
          {!search ? added.map(n => (
            <div key={'a:' + n} class="row" style={rowStyle(false, p.acc)}>
              <span class="grow" style={{ color: 'var(--ink)', fontSize: 17, fontWeight: 600 }}>{n}</span><Badge linked />
            </div>
          )) : query === '' ? library.map(h => <Row key={h.id} h={h} title={h.name(db.lang)} linked={isLinked(h.id) || flash === h.id} mark={false} />)
            : hits.map(hit => { const h = db.habit(hit.id); return h ? <Row key={h.id} h={h} title={<Highlight hit={hit} />} linked={isLinked(h.id) || flash === h.id} mark={marked === h.id} /> : null })}
        </div>
        <div role="status" aria-live="polite" class="ellipsis" style={{ color: 'var(--muted)', fontSize: 12, lineHeight: '16px', padding: '2px 16px', minHeight: 20 }}>
          {status !== '' ? status : query === '' && search ? tr('library_habits', trn('n_habits', library.length)) : ''}
        </div>
        <div class="row" style={{ padding: '2px 12px 8px' }}>
          <TextField class="grow" value={q} onValue={v => { setQ(v); if (status !== '') setStatus('') }} max={60} inputRef={input} autoFocus bg="var(--surface)"
            placeholder={search ? tr('search_or_type_a_habit') : tr('name_of_the_new_habit')} mic enterKey="done" onEnter={confirm} focusMode="none" />
          <span style={{ width: 8 }} />
          <span class={'spot-ok' + (rays ? ' burst' : '')} data-testid="spot-vinkje" data-burst={rays}>
            <span class="addplus-rays" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map(i => <i key={i} style={{ '--a': `${i * 60 + 30}deg` } as JSX.CSSProperties} />)}</span>
            <button type="button" class="iconbtn" disabled={!enabled} aria-label={tr('add')} onPointerDown={e => e.preventDefault()} onClick={confirm}
              style={{ background: enabled ? 'var(--acc-btn)' : 'var(--disabled-bg)', color: enabled ? 'var(--on-btn)' : 'var(--disabled-fg)', fontSize: 22, fontWeight: 700 }}>✓</button>
          </span>
        </div>
      </div>
    </div>
  )
}

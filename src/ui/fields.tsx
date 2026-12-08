/*
 * Tekstvelden (OutlinedTextField) met microfoon (SpeechMic uit Speech.kt, via de Web Speech API).
 * Zonder spraakherkenning in de browser verschijnt er geen microfoon. De herkende tekst komt achter de bestaande tekst
 * (Speech.append) en wordt nooit automatisch opgeslagen; typen blijft altijd mogelijk.
 */
import type { ComponentChildren, JSX, Ref } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import { tr } from '../core/i18n'
import { Speech } from '../core/speech'
import type { SpeechOutcome } from '../core/speech'
import { MIC, SEARCH_ICON } from './icons'
import { SvgPaths } from './basics'
import { focusScroll } from './dom'

/* ---------------- spraak ---------------- */

interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null
  start(): void; stop(): void; abort(): void
}
type RecognitionCtor = new () => Recognition
function recognizer(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}
/** Kan deze browser inspreken? */
export function speechAvailable(): boolean { return recognizer() != null }

/** Eén keer inspreken in de taal van de app; [done] krijgt de uitkomst. Geeft een stopfunctie. */
export function listen(lang: string, done: (o: SpeechOutcome) => void): () => void {
  const R = recognizer(); if (!R) { done({ kind: 'failed' }); return () => {} }
  const r = new R(); let result: SpeechOutcome | null = null
  r.lang = Speech.tag(lang); r.continuous = false; r.interimResults = false; r.maxAlternatives = 1
  r.onresult = e => { const t = e.results[0]?.[0]?.transcript?.trim() ?? ''; result = t ? { kind: 'heard', text: t } : { kind: 'noMatch' } }
  r.onerror = e => {
    result = e.error === 'no-speech' ? { kind: 'noMatch' } : e.error === 'aborted' ? { kind: 'cancelled' }
      : e.error === 'audio-capture' || e.error === 'not-allowed' || e.error === 'service-not-allowed' ? { kind: 'audio' }
      : e.error === 'network' ? { kind: 'network' } : { kind: 'failed' }
  }
  r.onend = () => done(result ?? { kind: 'noMatch' })
  try { r.start() } catch { done({ kind: 'failed' }) }
  return () => { try { r.stop() } catch { /* al gestopt */ } }
}

/**
 * Microfoonknop (48) voor rechts in een tekstveld. [label] = naam van het veld (schermlezer). Opnieuw inspreken vervangt het vorige
 * ingesproken resultaat zolang je het niet zelf hebt aangepast (Speech.beforeRedictate). Zonder spraakherkenning: niets.
 */
export function SpeechMic({ value, max, label, onValue }: { value: string; max: number; label: string; onValue: (v: string) => void }) {
  const base = useRef<string | null>(null); const produced = useRef<string | null>(null)
  const [busy, setBusy] = useState(false); const stop = useRef<(() => void) | null>(null)
  const cur = useRef({ value, onValue }); cur.current = { value, onValue }
  useEffect(() => () => stop.current?.(), [])
  if (!speechAvailable()) return null
  const lang = AppStore.db.lang
  const tap = () => {
    if (busy) { stop.current?.(); return }
    const b = Speech.beforeRedictate(value, base.current, produced.current); if (b !== value) onValue(b)
    base.current = b; produced.current = null; setBusy(true)
    stop.current = listen(lang, o => {
      setBusy(false); stop.current = null
      if (o.kind === 'heard') { const v = Speech.append(base.current ?? cur.current.value, o.text, max); produced.current = v; cur.current.onValue(v) }
      else { const m = Speech.message(o, lang); if (m) void Ui.toast(m, null, 4000) }
    })
  }
  return (
    <button type="button" class={'iconbtn mic' + (busy ? ' listening' : '')} aria-label={tr('dictate_0', label)} aria-pressed={busy}
      onPointerDown={e => e.preventDefault()} onClick={tap}>
      <SvgPaths paths={MIC} size={22} color={busy ? 'var(--acc)' : 'var(--muted)'} />
    </button>
  )
}

/* ---------------- tekstveld ---------------- */

export interface TextFieldProps {
  value: string
  onValue: (v: string) => void
  /** Hoogstens zoveel tekens. */
  max?: number
  /** Zwevend label (Material), of alleen [placeholder]. */
  label?: string
  placeholder?: string
  leading?: ComponentChildren
  trailing?: ComponentChildren
  /** Microfoon rechts: de naam van het veld voor de schermlezer (true = label of placeholder). */
  mic?: string | boolean
  /** ✕ om te wissen zolang er tekst staat. */
  clearable?: boolean
  /** Bij focus: "keyboard" = boven het toetsenbord houden (standaard), "top" = naar de bovenkant (zoekvelden), "none". */
  focusMode?: 'keyboard' | 'top' | 'none'
  /** Ruimte onder het veld die ook in beeld moet blijven (knoppen), of de marge boven bij "top". */
  focusMargin?: number
  autoFocus?: boolean
  inputRef?: Ref<HTMLInputElement>
  /** Hoofdletters (zoals KeyboardCapitalization). */
  capitalize?: 'sentences' | 'words' | 'none'
  enterKey?: 'search' | 'done' | 'go' | 'next' | 'send'
  onEnter?: () => void
  onFocusChange?: (focused: boolean) => void
  /** Achtergrond van het veld (standaard doorzichtig). */
  bg?: string
  radius?: number
  ariaLabel?: string
  testId?: string
  class?: string
  style?: JSX.CSSProperties
}

/** Tekstveld met omlijning (OutlinedTextField): rand var(--line), met focus var(--acc); hoek 12. Eén regel. */
export function TextField(pr: TextFieldProps) {
  const { value, onValue, max = 60, label, placeholder, leading, trailing, mic, clearable = false, focusMode = 'keyboard', focusMargin, autoFocus,
    inputRef, capitalize = 'sentences', enterKey, onEnter, onFocusChange, bg, radius = 12, ariaLabel, testId, class: c, style } = pr
  const [focus, setFocus] = useState(false)
  const box = useRef<HTMLDivElement>(null); const own = useRef<HTMLInputElement>(null)
  const setRef = (el: HTMLInputElement | null) => {
    own.current = el
    if (typeof inputRef === 'function') inputRef(el); else if (inputRef) (inputRef as { current: HTMLInputElement | null }).current = el
  }
  useEffect(() => { if (autoFocus) setTimeout(() => own.current?.focus(), 30) }, [])
  const floated = label != null && (focus || value !== '')
  const micLabel = mic === true ? (label ?? placeholder ?? '') : typeof mic === 'string' ? mic : null
  const hasTrail = trailing != null || micLabel != null || (clearable && value !== '')
  const cls = ['tf', focus && 'focus', floated && 'float', label != null && 'haslabel', leading != null && 'lead', hasTrail && 'trail', c].filter(Boolean).join(' ')
  return (
    <div ref={box} class={cls} data-testid={testId} style={{ '--tf-bg': bg, borderRadius: radius, ...style } as JSX.CSSProperties}
      onPointerDown={e => { if (e.target === box.current) { e.preventDefault(); own.current?.focus() } }}>
      <fieldset aria-hidden="true"><legend>{label != null && <span>{label}</span>}</legend></fieldset>
      {leading != null && <span class="tf-lead">{leading}</span>}
      {label != null && <span class="tf-label">{label}</span>}
      <input ref={setRef} value={value} placeholder={placeholder} aria-label={ariaLabel ?? label ?? placeholder}
        autocapitalize={capitalize === 'none' ? 'off' : capitalize} autocomplete="off" autocorrect={capitalize === 'words' ? 'off' : undefined}
        enterkeyhint={enterKey} spellcheck={capitalize !== 'words'}
        onInput={e => { const el = e.currentTarget as HTMLInputElement; const v = el.value.replace(/\n/g, ' ').slice(0, max); if (v !== el.value) el.value = v; onValue(v) }}
        onFocus={() => { setFocus(true); onFocusChange?.(true); if (box.current) focusScroll(focusMode, box.current, focusMargin) }}
        onBlur={() => { setFocus(false); onFocusChange?.(false) }}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (onEnter) onEnter(); else if (enterKey === 'search' || enterKey === 'done') (e.currentTarget as HTMLInputElement).blur() } }} />
      {hasTrail && (
        <span class="tf-trail">
          {clearable && value !== '' && <button type="button" class="iconbtn" style={{ width: 40, height: 40, color: 'var(--muted)', fontSize: 15 }} aria-label={tr('clear_search')}
            onPointerDown={e => e.preventDefault()} onClick={() => { onValue(''); own.current?.focus() }}>✕</button>}
          {micLabel != null && <SpeechMic value={value} max={max} label={micLabel} onValue={onValue} />}
          {trailing}
        </span>
      )}
    </div>
  )
}

/** Zoekveld (Habits, Inspiratie, Maand): vergrootglas (of [leading]), ✕, microfoon; schuift bij focus naar boven. */
export function SearchField(pr: Omit<TextFieldProps, 'label'> & { placeholder: string }) {
  return <TextField focusMode="top" clearable mic={pr.placeholder} enterKey="search" bg="var(--surface)" capitalize="words"
    leading={<SvgPaths paths={SEARCH_ICON} size={20} color="var(--muted)" />} {...pr} />
}

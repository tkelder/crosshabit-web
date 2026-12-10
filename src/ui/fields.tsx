/*
 * Tekstvelden (OutlinedTextField) met microfoon (SpeechMic uit Speech.kt, via de Web Speech API).
 * Zonder spraakherkenning in de browser geeft de microfoon een melding met de toetsenbordmicrofoon als alternatief. De herkende tekst komt achter de bestaande tekst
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
import { webText } from './webtext'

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

/**
 * Browsers op iOS anders dan Safari (Chrome = CriOS, Firefox = FxiOS, Edge = EdgiOS) draaien op WebKit; daar weigert iOS de
 * spraakherkenning vaak (service-not-allowed). We proberen het wel, en wijzen bij weigering naar de microfoon van het toetsenbord.
 */
function iosOtherBrowser(): boolean { return typeof navigator !== 'undefined' && /CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent) }

export type MicOutcome = SpeechOutcome | { kind: 'unsupported' } | { kind: 'denied' }

/**
 * Eén keer inspreken in de taal van de app. [partial] krijgt tussendoor de tekst die tot nu toe is herkend (Safari stopt vaak na
 * één zin: wat al herkend is, blijft staan); [done] krijgt de uitkomst. Start synchroon, dus direct vanuit de tik (eis van Safari).
 * Geeft een stopfunctie.
 */
export function listen(lang: string, partial: (text: string) => void, done: (o: MicOutcome) => void): () => void {
  const R = recognizer(); if (!R) { done({ kind: 'unsupported' }); return () => {} }
  let r: Recognition
  try { r = new R() } catch { done({ kind: 'unsupported' }); return () => {} }
  let finals = ''; let interim = ''; let error: MicOutcome | null = null; let ended = false
  const text = () => `${finals} ${interim}`.trim().replace(/\s+/g, ' ')
  r.lang = Speech.tag(lang); r.continuous = false; r.interimResults = true; r.maxAlternatives = 1
  r.onresult = e => {
    const res = e.results as unknown as ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>
    let f = ''; let i = ''
    for (let k = 0; k < res.length; k++) { const t = res[k]?.[0]?.transcript ?? ''; if (res[k]?.isFinal) f += ' ' + t; else i += ' ' + t }
    finals = f.trim(); interim = i.trim(); partial(text())
  }
  r.onerror = e => {
    error = e.error === 'no-speech' ? { kind: 'noMatch' } : e.error === 'aborted' ? { kind: 'cancelled' }
      : e.error === 'not-allowed' ? { kind: 'denied' }
      : e.error === 'service-not-allowed' || e.error === 'language-not-supported' ? (iosOtherBrowser() ? { kind: 'unsupported' } : { kind: 'denied' })
      : e.error === 'audio-capture' ? { kind: 'audio' }
      : e.error === 'network' ? { kind: 'network' } : { kind: 'failed' }
  }
  r.onend = () => {
    if (ended) return; ended = true
    const t = text()
    // ook na een fout (Safari meldt soms een fout na de eerste zin) blijft herkende tekst staan
    done(t !== '' ? { kind: 'heard', text: t } : error ?? { kind: 'noMatch' })
  }
  try { r.start() } catch { ended = true; done({ kind: 'unsupported' }) }
  return () => { try { r.stop() } catch { /* al gestopt */ } }
}

/** Melding bij een uitkomst van de microfoonknop (null = niets melden). */
function micMessage(o: MicOutcome, lang: string): string | null {
  switch (o.kind) {
    case 'unsupported': return webText('mic_unsupported')
    case 'denied': case 'audio': return webText('mic_denied')
    case 'noMatch': return webText('mic_nothing')
    default: return Speech.message(o, lang)
  }
}

/**
 * Microfoonknop (48) voor rechts in een tekstveld. [label] = naam van het veld (schermlezer). Opnieuw inspreken vervangt het vorige
 * ingesproken resultaat zolang je het niet zelf hebt aangepast (Speech.beforeRedictate). De herkende tekst verschijnt al tijdens het
 * spreken in het veld. Kan de browser niet inspreken, dan staat de knop er wel en wijst een melding naar het toetsenbord.
 */
export function SpeechMic({ value, max, label, onValue }: { value: string; max: number; label: string; onValue: (v: string) => void }) {
  const base = useRef<string | null>(null); const produced = useRef<string | null>(null)
  const [busy, setBusy] = useState(false); const stop = useRef<(() => void) | null>(null)
  const cur = useRef({ value, onValue }); cur.current = { value, onValue }
  useEffect(() => () => stop.current?.(), [])
  const lang = AppStore.db.lang
  const tap = () => {
    if (busy) { stop.current?.(); return }
    const b = Speech.beforeRedictate(value, base.current, produced.current); if (b !== value) onValue(b)
    base.current = b; produced.current = null
    const put = (t: string) => { const v = Speech.append(base.current ?? '', t, max); produced.current = v; cur.current.onValue(v) }
    // synchroon in de tik starten: niets asynchroons hiervoor
    let finished = false
    const s = listen(lang, t => { if (t !== '') put(t) }, o => {
      finished = true; setBusy(false); stop.current = null
      if (o.kind === 'heard') put(o.text)
      else { if (produced.current != null) cur.current.onValue(base.current ?? ''); produced.current = null; const m = micMessage(o, lang); if (m) Ui.fb = m }
    })
    if (!finished) { stop.current = s; setBusy(true) }
  }
  return (
    <button type="button" class={'iconbtn mic' + (busy ? ' listening' : '')} aria-label={tr('dictate_0', label)} aria-pressed={busy}
      data-testid="mic" onPointerDown={e => e.preventDefault()} onClick={tap}>
      <SvgPaths paths={MIC} size={22} color={busy ? 'var(--acc)' : 'var(--muted)'} />
    </button>
  )
}

/* ---------------- tekstveld ---------------- */

export interface TextFieldProps {
  value: string
  onValue: (v: string) => void
  /** 5.8: wachtwoordveld (tekens verborgen, geen automatisch aanvullen of spellingscontrole). */
  secret?: boolean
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
  /** 5.8: extra attributen op het invoerveld (bijv. het combobox-patroon). */
  inputAttrs?: JSX.HTMLAttributes<HTMLInputElement>
  onKeyDown?: (e: KeyboardEvent) => void
}

/** Tekstveld met omlijning (OutlinedTextField): rand var(--line), met focus var(--acc); hoek 12. Eén regel. */
export function TextField(pr: TextFieldProps) {
  const { secret = false, value, onValue, max = 60, label, placeholder, leading, trailing, mic, clearable = false, focusMode = 'keyboard', focusMargin, autoFocus,
    inputRef, capitalize = 'sentences', enterKey, onEnter, onFocusChange, bg, radius = 12, ariaLabel, testId, class: c, style, inputAttrs, onKeyDown } = pr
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
      <input ref={setRef} value={value} placeholder={placeholder} aria-label={ariaLabel ?? label ?? placeholder} type={secret ? 'password' : 'text'}
        autocapitalize={secret || capitalize === 'none' ? 'off' : capitalize} autocomplete={secret ? 'new-password' : 'off'} autocorrect={secret || capitalize === 'words' ? 'off' : undefined}
        enterkeyhint={enterKey} spellcheck={!secret && capitalize !== 'words'}
        onInput={e => { const el = e.currentTarget as HTMLInputElement; const v = el.value.replace(/\n/g, ' ').slice(0, max); if (v !== el.value) el.value = v; onValue(v) }}
        onFocus={() => { setFocus(true); onFocusChange?.(true); if (box.current) focusScroll(focusMode, box.current, focusMargin) }}
        onBlur={() => { setFocus(false); onFocusChange?.(false) }}
        {...inputAttrs}
        onKeyDown={e => { onKeyDown?.(e); if (e.defaultPrevented) return; if (e.key === 'Enter') { e.preventDefault(); if (onEnter) onEnter(); else if (enterKey === 'search' || enterKey === 'done') (e.currentTarget as HTMLInputElement).blur() } }} />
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

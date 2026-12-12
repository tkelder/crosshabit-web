/*
 * Het hoofdscherm (HabitApp uit MainActivity.kt): bovenbalk met dagkeuze, quoteknop en tandwiel; de quote; de tabbladen
 * Dag / Habits / Inspiratie / Maand (Instellingen = 5e scherm achter het tandwiel); de melding onder de tabbladen; het scherm zelf;
 * de vaste balk onderaan (Ui.bottomBar), de laag boven alles (Ui.overlay), de melding onderin (Ui.toast) en de confetti.
 * De pagina zelf scrolt (Ui.scroll = document.scrollingElement).
 */
import { BgLayer, cardVars, useBgSource } from './ui/bglayer'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { AppStore, Ui } from './state'
import { tr } from './core/i18n'
import { Quotes } from './core/quotes'
import { today, parseKey } from './core/dates'
import { DateBar, GEAR, QuoteIcon, SvgPaths, Dialog, TextBtn, textWidth, usePal, reducedMotion, lockScroll, scrollToTop } from './ui'
import { pickerFallback } from './ui/dom'
import { DatePopover } from './ui/datepop'
import { TodayScreen } from './screens/today'
import { InspoScreen } from './screens/habits'
import { PeopleScreen } from './screens/people'
import { MonthScreen } from './screens/month'
import { SettingsScreen } from './screens/settings'
import { webText } from './screens/settings-parts'
import { DataHost, ExportReminder } from './screens/export-flow'

const TAB_KEY = 'crosshabit-tab'
function savedTab(): number { try { const n = parseInt(sessionStorage.getItem(TAB_KEY) ?? '0', 10); return n >= 0 && n <= 4 ? n : 0 } catch { return 0 } }

export function App() {
  const [tab, setTabRaw] = useState(savedTab)
  const setTab = (t: number) => { setTabRaw(t); try { sessionStorage.setItem(TAB_KEY, String(t)) } catch { /* privémodus */ } }
  const [confetti, setConfetti] = useState(0)
  const overlay = Ui.overlay; const bar = Ui.bottomBar
  // 5.6: na "Reset naar standaard" opnieuw beginnen zoals bij het eerste gebruik: Dag, bovenaan
  const reset = Ui.resetSeq
  useEffect(() => { if (reset > 0) { setTab(0); scrollToTop() } }, [reset])
  // laag open: de pagina eronder blijft staan; een melding onderin mag hem niet bedekken
  useEffect(() => { if (!overlay) return; lockScroll(true); Ui.toastDismiss(); return () => lockScroll(false) }, [overlay != null])
  // U10 (11 dec): na een tik in een zoekbalk blijft die bovenaan vastgepind; zodra je zelf scrolt (vinger, muiswiel, toetsen) laat hij los
  useEffect(() => {
    const root = document.documentElement
    const pin = (e: Event) => { const t = e.target as Element | null; if (t?.matches?.('input, textarea') && t.closest('.search-sticky')) root.classList.add('search-pinned') }
    const loose = (e: Event) => {
      if (!root.classList.contains('search-pinned')) return
      if (e.type === 'keydown' && !['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'End', 'Home', ' '].includes((e as KeyboardEvent).key)) return
      if (e.type === 'keydown' && (e.target as Element | null)?.closest?.('input, textarea')) return
      root.classList.remove('search-pinned')
    }
    document.addEventListener('focusin', pin)
    window.addEventListener('wheel', loose, { passive: true }); window.addEventListener('touchmove', loose, { passive: true }); window.addEventListener('keydown', loose)
    return () => {
      document.removeEventListener('focusin', pin)
      window.removeEventListener('wheel', loose); window.removeEventListener('touchmove', loose); window.removeEventListener('keydown', loose)
    }
  }, [])
  useEffect(() => { document.documentElement.classList.remove('search-pinned') }, [tab])
  // briefing 7: de regel "… gepauzeerd" opent Instellingen op de kaart Categorieën
  const go = Ui.goto
  useEffect(() => {
    if (go == null) return
    setTab(4); Ui.fb = ''; Ui.openSwipe = null
    const t = setTimeout(() => { document.querySelector(`[data-testid="${go}"]`)?.scrollIntoView({ block: 'start' }); Ui.goto = null }, 30)
    return () => clearTimeout(t)
  }, [go])
  const tabs = [tr('day'), tr('habits'), tr('inspiration'), tr('month')]
  const leave = () => { Ui.fb = ''; Ui.openSwipe = null }
  // 11 dec: achtergrond van de persoon die je vandaag uitprobeert; kaarten en balkjes krijgen dan de ingestelde doorzichtigheid
  const bgSrc = useBgSource(); const pal = usePal()
  const frameStyle = bgSrc != null ? cardVars(pal, AppStore.db.settings.bgCards) : undefined
  return (
    <>
      <BgLayer src={bgSrc} />
      <div class="frame" style={frameStyle} inert={overlay != null} aria-hidden={overlay != null ? 'true' : undefined}>
        <Header settingsOpen={tab === 4} onSettings={() => { setTab(4); leave() }} onDateChange={() => { if (tab !== 0) { setTab(0); Ui.openSwipe = null } }} />
        <QuoteBox />
        <TabRow tabs={tabs} sel={tab} onSel={t => { setTab(t); leave() }} />
        <main>
          {tab === 0 && <ExportReminder />}
          {tab === 0 ? <TodayScreen onAllDone={() => setConfetti(c => c + 1)} /> : tab === 1 ? <InspoScreen /> : tab === 2 ? <PeopleScreen /> : tab === 3 ? <MonthScreen /> : <SettingsScreen />}
        </main>
        <div class={'frame-end' + (bar ? ' bar' : '')} />
      </div>
      {bar && <div class="bottombar"><div>{bar()}</div></div>}
      {overlay && <div class="overlay">{overlay()}</div>}
      <Snackbar raised={bar != null} />
      {confetti > 0 && <Confetti key={confetti} />}
      <PickerHost />
      <DataHost />
    </>
  )
}

/** Bovenbalk: links de gekozen dag, rechts de quoteknop en het tandwiel naar Instellingen (beide 48). */
function Header({ settingsOpen, onSettings, onDateChange }: { settingsOpen: boolean; onSettings: () => void; onDateChange: () => void }) {
  const db = AppStore.db; const open = db.settings.quotes
  return (
    <DateBar onChange={() => { Ui.fb = ''; onDateChange() }} trailing={
      <>
        <button type="button" class="iconbtn" aria-label={tr('quotes')} aria-pressed={open} onClick={() => { db.settings.quotes = !open; Ui.commit() }}>
          <QuoteIcon color={open ? 'var(--acc)' : 'var(--ink)'} />
        </button>
        <button type="button" class="iconbtn" aria-label={tr('settings')} aria-current={settingsOpen ? 'page' : undefined} onClick={onSettings}>
          <SvgPaths paths={GEAR} size={24} color={settingsOpen ? 'var(--acc)' : 'var(--ink)'} stroke={settingsOpen ? 2.2 : 1.8} />
        </button>
      </>
    } />
  )
}

/* ---------------- quote ---------------- */

const quoteHeights = new Map<string, number>()
/** Hoogte van de langste quote (met auteur) op deze breedte en in deze taal: wisselen laat niets verspringen. */
function maxQuoteHeight(lang: string, width: number): number {
  const key = `${lang}|${width}`; const known = quoteHeights.get(key); if (known != null) return known
  const all = Quotes.all()
  const box = document.createElement('div')
  box.style.cssText = `position:absolute;visibility:hidden;left:-9999px;top:0;width:${width - 27}px`
  const q = document.createElement('div'); q.className = 'quote-text'
  const by = document.createElement('div'); by.className = 'quote-by'
  box.append(q, by); document.body.appendChild(box)
  let most = 0
  for (const x of all) { q.textContent = '“' + x.text(lang) + '”'; by.textContent = '— ' + x.by(lang); most = Math.max(most, box.offsetHeight) }
  box.remove()
  const h = most + 10; quoteHeights.set(key, h); return h
}
function epochDay(): number { const [y, m, d] = parseKey(today()); return Math.floor(Date.UTC(y, m - 1, d) / 86400000) }

/** Quote van de dag, alleen als hij via de quoteknop aan staat (klapt open met een veereffect). Een tik toont een andere quote. */
function QuoteBox() {
  const lang = AppStore.db.lang; const on = AppStore.db.settings.quotes
  const all = Quotes.all()
  const [idx, setIdx] = useState(() => Quotes.ofDay(all.length, epochDay()))
  // 5.8 (punt 16): eerst de huidige quote helemaal uitfaden, pas daarna de volgende infaden (nooit twee tegelijk zichtbaar)
  const [phase, setPhase] = useState<'shown' | 'out' | 'in'>('shown')
  const nextQuote = () => {
    if (phase === 'out') return
    if (reducedMotion()) { setIdx(i => Quotes.next(all.length, i)); return }
    setPhase('out')
  }
  const onFadeEnd = (e: TransitionEvent) => {
    if (e.target !== e.currentTarget || e.propertyName !== 'opacity') return
    if (phase === 'out') { setIdx(i => Quotes.next(all.length, i)); setPhase('in'); requestAnimationFrame(() => requestAnimationFrame(() => setPhase('shown'))) }
  }
  const ref = useRef<HTMLDivElement>(null); const [h, setH] = useState<number | null>(null)
  const [mounted, setMounted] = useState(on)
  useEffect(() => { if (on) setMounted(true) }, [on])
  useLayoutEffect(() => {
    if (!mounted || !ref.current) return
    const upd = () => { const w = ref.current?.clientWidth ?? 0; if (w > 0) setH(maxQuoteHeight(lang, w)) }
    upd()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(upd) : null; ro?.observe(ref.current); return () => ro?.disconnect()
  }, [mounted, lang])
  if (all.length === 0) return null
  const q = all[Math.min(Math.max(idx, 0), all.length - 1)]
  return (
    <div class={'quote-wrap' + (on ? ' open' : '')} aria-hidden={!on} onTransitionEnd={() => { if (!on) setMounted(false) }}>
      <div>
        <div ref={ref}>
          {mounted && (
            <div class="quote" role="button" tabIndex={on ? 0 : -1} aria-live="polite" aria-description={tr('another_quote')} style={{ height: h ?? undefined }}
              onClick={nextQuote} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nextQuote() } }}>
              <div class={'quote-in ' + phase} onTransitionEnd={onFadeEnd}>
                <div class="quote-text">{'“' + q.text(lang) + '”'}</div>
                <div class="quote-by">{'— ' + q.by(lang)}</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ---------------- tabbladen ---------------- */

interface Circle { draw: number; alpha: number; scale: number }
/** 5.5: handgetekende cirkel om een tabnaam: tekenen (±430 ms), even zichtbaar, dan vervagen; samen ±1 s. */
function useTabCircle(): Circle {
  const [st, setSt] = useState<Circle>({ draw: 0, alpha: 0, scale: 1 })
  const seq = Ui.circleSeq
  useEffect(() => {
    if (seq === 0) return
    if (reducedMotion()) { setSt({ draw: 1, alpha: 1, scale: 1 }); const t = setTimeout(() => setSt({ draw: 0, alpha: 0, scale: 1 }), 600); return () => clearTimeout(t) }
    let raf = 0; const t0 = performance.now()
    const ease = (x: number) => { // FastOutSlowIn (cubic-bezier .4,0,.2,1), benaderd
      let lo = 0, hi = 1; for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; const bx = 3 * m * (1 - m) * (1 - m) * .4 + 3 * m * m * (1 - m) * .2 + m * m * m; if (bx < x) lo = m; else hi = m }
      const m = (lo + hi) / 2; return 3 * m * m * (1 - m) + m * m * m
    }
    const step = () => {
      const ms = performance.now() - t0
      if (ms >= 950) { setSt({ draw: 0, alpha: 0, scale: 1 }); return }
      setSt({ draw: ease(Math.min(1, ms / 430)), scale: 1 + 0.1 * Math.sin(Math.PI * Math.min(1, ms / 730)), alpha: ms < 730 ? 1 : Math.max(0, 1 - (ms - 730) / 220) })
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf)
  }, [seq])
  return st
}
/** De licht onregelmatige ovaal om een woord van [w]×[h] (iets meer dan rond: de pen sluit met een kleine overlap). */
function circlePath(w: number, h: number): { d: string; rx: number; ry: number } {
  const rx = w / 2 + 5, ry = h / 2 + 2, n = 64, start = -140 * Math.PI / 180, sweep = 380 * Math.PI / 180
  let d = ''
  for (let k = 0; k <= n; k++) {
    const t = k / n, a = start + sweep * t, wob = 1 + 0.035 * Math.sin(3 * a + 0.6) + 0.05 * t
    d += `${k === 0 ? 'M' : 'L'}${(rx * wob * Math.cos(a)).toFixed(2)} ${(ry * wob * Math.sin(a)).toFixed(2)}`
  }
  return { d, rx, ry }
}

/**
 * 5.0: tabbladen in onderstreepstijl. Alle labels in dezelfde warme kleur; het actieve tabblad heeft een kort blauw balkje (schuift mee,
 * 200 ms) en een iets zwaarder gewicht. "Inspiratie" is 1,3× zo breed. Past het niet, dan eerst kleinere tussenruimtes, dan kleinere letters.
 */
function TabRow({ tabs, sel, onSel }: { tabs: string[]; sel: number; onSel: (i: number) => void }) {
  const row = useRef<HTMLDivElement>(null); const tabEls = useRef<(HTMLButtonElement | null)[]>([])
  const labels = useRef<(HTMLSpanElement | null)[]>([])
  const [fit, setFit] = useState({ sp: 14, pad: 8 }); const [barX, setBarX] = useState<number | null>(null); const anim = useRef(false)
  const weights = tabs.map((_, i) => (i === 2 ? 1.3 : 1)); const sum = weights.reduce((a, b) => a + b, 0)
  const circle = useTabCircle(); const circleTab = Ui.circleTab
  useLayoutEffect(() => {
    const measure = () => {
      const avail = (row.current?.clientWidth ?? 0) - 2; if (avail <= 0) return
      // gemeten met het zwaarste gewicht (actief), zodat geen enkel tabblad afgekapt wordt
      const fits = (sp: number, pad: number) => tabs.every((t, i) => textWidth(t, sp, 500) + pad * 2 <= avail * weights[i] / sum)
      let sp = 14, pad = 8
      while (pad > 2 && !fits(sp, pad)) pad -= 1
      while (sp > 9 && !fits(sp, pad)) sp -= 0.5
      setFit(f => (f.sp === sp && f.pad === pad ? f : { sp, pad }))
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null; if (row.current) ro?.observe(row.current)
    return () => ro?.disconnect()
  }, [tabs.join('|')])
  useLayoutEffect(() => {
    // Instellingen (geen tabblad): het balkje blijft waar het was
    const place = () => { const el = sel < tabs.length ? tabEls.current[sel] : null; if (el) setBarX(el.offsetLeft + el.offsetWidth / 2) }
    place()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null; if (row.current) ro?.observe(row.current)
    return () => ro?.disconnect()
  }, [sel, fit, tabs.join('|')])
  useEffect(() => { if (barX != null) { const t = setTimeout(() => { anim.current = true }, 50); return () => clearTimeout(t) } }, [barX != null])
  return (
    <div ref={row} class="tabs" role="tablist">
      {tabs.map((label, i) => {
        const chosen = i === sel; const mine = circleTab === i && circle.alpha > 0
        const lab = labels.current[i]; const cp = mine && lab ? circlePath(lab.offsetWidth - 2 * fit.pad, lab.offsetHeight) : null
        return (
          <button key={i} ref={el => { tabEls.current[i] = el }} type="button" role="tab" aria-selected={chosen} class="tab" style={{ flexGrow: weights[i] }}
            data-testid={i === 0 ? 'tab-dag' : i === 1 ? 'tab-habits' : undefined} onClick={() => onSel(i)}>
            <span ref={el => { labels.current[i] = el }} class="tab-label"
              style={{ fontSize: fit.sp, fontWeight: chosen ? 500 : 400, padding: `0 ${fit.pad}px`, transform: mine ? `scale(${circle.scale})` : undefined }}>
              {label}
              {cp && lab && (
                <svg class="tab-circle" width={cp.rx * 2.4} height={cp.ry * 2.4} style={{ left: lab.offsetWidth / 2 - cp.rx * 1.2, top: lab.offsetHeight / 2 - cp.ry * 1.2 }}
                  viewBox={`${-cp.rx * 1.2} ${-cp.ry * 1.2} ${cp.rx * 2.4} ${cp.ry * 2.4}`} aria-hidden="true">
                  <path d={cp.d} fill="none" stroke="var(--green)" stroke-width={2} stroke-linecap="round" stroke-linejoin="round" pathLength={1}
                    stroke-dasharray={`${circle.draw} 2`} opacity={circle.alpha} />
                </svg>
              )}
            </span>
          </button>
        )
      })}
      {barX != null && <div class={'tab-bar' + (anim.current ? ' anim' : '')} style={{ transform: `translateX(${barX - 14}px)` }} />}
    </div>
  )
}

/* ---------------- meldingen ---------------- */

/** Melding onderin (Snackbar) met eventueel een actie ("Ongedaan maken"). Ui.toast(...) zet hem neer. */
function Snackbar({ raised }: { raised: boolean }) {
  const t = Ui.toastState; if (!t) return null
  return (
    <div class="snackbar-host" style={raised ? { bottom: 70 } : undefined}>
      <div key={t.seq} class="snackbar" role="status" aria-live="polite">
        <div class="snackbar-text">{t.text}</div>
        {t.action && <button type="button" class="snackbar-action" onClick={() => Ui.toastAction()}>{t.action}</button>}
      </div>
    </div>
  )
}

/** Kleine viering als alles van vandaag gedaan is (110 beelden). Niet bij "animaties verwijderen". */
function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null); const p = usePal(); const [done, setDone] = useState(reducedMotion())
  useEffect(() => {
    const cv = ref.current; if (!cv || done) return
    const dpr = window.devicePixelRatio || 1; const w = window.innerWidth, h = window.innerHeight
    cv.width = w * dpr; cv.height = h * dpr
    const ctx = cv.getContext('2d')!; ctx.scale(dpr, dpr)
    const k = 1 / 2.625                                                            // Android-pixels → dp
    const bits = Array.from({ length: 70 }, (_, i) => ({ x: w / 2, y: h * .35, vx: (Math.random() - .5) * 24 * k, vy: (-Math.random() * 20 - 6) * k,
      s: (10 + Math.random() * 12) * k, r: Math.random() * 6, c: p.confetti[i % 5] }))
    let f = 0, raf = 0
    const step = () => {
      ctx.clearRect(0, 0, w, h)
      for (const b of bits) {
        b.vy += .7 * k; b.x += b.vx; b.y += b.vy; b.r += .2
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 2, b.s, b.s * .6); ctx.restore()
      }
      if (++f < 110) raf = requestAnimationFrame(step); else setDone(true)
    }
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf)
  }, [])
  return done ? null : <canvas ref={ref} class="confetti" aria-hidden="true" />
}

const pad2 = (n: number) => String(n).padStart(2, '0')
/** Uren en minuten als twee keuzelijsten (op de iPhone draaiwieltjes); altijd 24-uurs, net als op Android. */
function TimeWheels({ value, onValue }: { value: string; onValue: (v: string) => void }) {
  const [h, m] = value.split(':')
  const sel = { fontSize: 26, fontWeight: 600, padding: '8px 10px', minWidth: 84, textAlign: 'center' as const, border: '1px solid var(--line)', borderRadius: 10,
    background: 'var(--bg)', color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }
  return (
    <div class="row" data-testid="tijdkiezer" style={{ justifyContent: 'center', gap: 8, padding: '4px 0' }}>
      <select aria-label={webText('hours')} value={h} style={sel} onChange={e => onValue(`${(e.currentTarget as HTMLSelectElement).value}:${m}`)}>
        {Array.from({ length: 24 }, (_, i) => <option key={i} value={pad2(i)}>{pad2(i)}</option>)}
      </select>
      <span style={{ fontSize: 26, fontWeight: 600, color: 'var(--ink)' }}>:</span>
      <select aria-label={webText('minutes')} value={m} style={sel} onChange={e => onValue(`${h}:${(e.currentTarget as HTMLSelectElement).value}`)}>
        {Array.from({ length: 60 }, (_, i) => <option key={i} value={pad2(i)}>{pad2(i)}</option>)}
      </select>
    </div>
  )
}

/** Terugval voor de tijd- en datumkiezer als de browser geen eigen kiezer kan openen. */
function PickerHost() {
  const [ask, setAsk] = useState<{ kind: 'time' | 'date'; value: string; onPick: (v: string) => void; anchor?: DOMRect | null } | null>(null)
  const [v, setV] = useState('')
  useEffect(() => { pickerFallback.ask = a => { setAsk(a); setV(a?.value ?? '') }; return () => { pickerFallback.ask = null } }, [])
  if (!ask) return null
  if (ask.kind === 'date') return <DatePopover value={ask.value} anchor={ask.anchor ?? null} onPick={ask.onPick} onClose={() => setAsk(null)} />
  const ok = () => { if (v) ask.onPick(v); setAsk(null) }
  return (
    <Dialog onDismiss={() => setAsk(null)} buttons={<><TextBtn text={tr('cancel')} onClick={() => setAsk(null)} /><TextBtn text={tr('choose')} onClick={ok} /></>}>
      {ask.kind === 'time' ? <TimeWheels value={v} onValue={setV} /> : (
        <input type={ask.kind} value={v} autoFocus onInput={e => setV((e.currentTarget as HTMLInputElement).value)}
          style={{ fontSize: 22, padding: 8, width: '100%', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--ink)' }} />
      )}
    </Dialog>
  )
}

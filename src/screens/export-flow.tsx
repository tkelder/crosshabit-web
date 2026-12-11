/*
 * 5.8 (audit AUD-005, specificatie 3a): exporteren standaard met wachtwoord, onversleuteld alleen na een bewuste keuze met
 * waarschuwing. Importeren herkent een versleutelde export en vraagt dan het wachtwoord; pas na geslaagde ontsleuteling en
 * controle van de inhoud wordt er iets vervangen. Het wachtwoord staat alleen in de componentstaat (nooit in opslag).
 * Ook: de melding bij onleesbare opslag (AUD-003) en de melding als opslaan mislukt (AUD-006).
 */
import { signal } from '@preact/signals'
import { useEffect, useRef, useState } from 'preact/hooks'
import { AppStore, Ui, setSaveFailedHandler } from '../state'
import { Json } from '../core/store'
import { tr, trn } from '../core/i18n'
import { decryptExport, encryptExport, envelopeHeader, ExportCryptoError, isEnvelopeText, passwordOk, type ExportHeader, type ExportType } from '../core/crypto'
import { exportPersonsText, ownCounts, parsePersonsFile, type PersonsFile } from '../core/persons-share'
import { Body, BottomSheet, Dialog, EYE, EYE_OFF, SvgPaths, TextBtn } from '../ui'
import { WarningSign, downloadText, exportFileName, pickTextFile, shareExport } from './settings-parts'

type Mode = 'download' | 'share'
/** Briefing 9: één exportflow en één importflow; `scope` bepaalt inhoud, kop en bestandsnaam. */
export type Scope = ExportType
const exportSig = signal<{ mode: Mode; scope: Scope } | null>(null)
type ImportState = { text: string; encrypted: boolean; scope: Scope; onPersons?: (file: PersonsFile) => void }
const importSig = signal<ImportState | null>(null)

/** Exporteren starten (eerst het wachtwoordvenster). */
export function startExport(mode: Mode, scope: Scope = 'full'): void { exportSig.value = { mode, scope } }

/** Wat een export van [scope] bevat: de tekst en de leesbare kop (soort en aantallen). */
export function exportPayload(scope: Scope): { text: string; header: ExportHeader } {
  const db = AppStore.dbRaw
  if (scope === 'persons') { const c = ownCounts(db); return { text: exportPersonsText(db), header: { type: 'persons', personen: c.persons, habits: c.habits } } }
  return { text: AppStore.exportText(), header: { type: 'full', personen: db.persons.length, habits: db.habits.length } }
}

/**
 * Briefing 9: wat een gekozen bestand is, vanuit de kaart [scope]. Versleuteld met kop = soort uit de kop; versleuteld zonder kop
 * = oude volledige export. Verkeerde soort = `wrong` (de melding wijst naar de andere kaart); onleesbaar = `unreadable`.
 */
export type Classified = { kind: 'encrypted' } | { kind: 'plain' } | { kind: 'wrong'; other: Scope } | { kind: 'unreadable' }
export function classifyImport(text: string, scope: Scope): Classified {
  if (isEnvelopeText(text)) {
    const h = envelopeHeader(text)
    if (h == null) return { kind: 'unreadable' }
    return h.type === scope ? { kind: 'encrypted' } : { kind: 'wrong', other: h.type }
  }
  return classifyPlain(text, scope)
}
function classifyPlain(text: string, scope: Scope): Classified {
  const persons = parsePersonsFile(text)
  if (persons.ok) return scope === 'persons' ? { kind: 'plain' } : { kind: 'wrong', other: 'persons' }
  if (persons.error === 'not_persons' && Json.parseImport(text) != null) return scope === 'full' ? { kind: 'plain' } : { kind: 'wrong', other: 'full' }
  return { kind: 'unreadable' }
}
/** Melding bij een verkeerde soort: [other] is wat het bestand wél is. */
export function wrongTypeText(other: Scope): string { return tr(other === 'full' ? 'import_wrong_type_full' : 'import_wrong_type_persons') }

/**
 * Importeren starten: bestand kiezen. Versleuteld = wachtwoordvenster; anders voor een volledige back-up de vraag "Importeren?",
 * voor personen [onPersons] (het overzicht vooraf op de kaart Personen). Er verandert niets vóór die bevestiging.
 */
export function startImport(scope: Scope = 'full', onPersons?: (file: PersonsFile) => void): void {
  pickTextFile(text => {
    if (text == null) { Ui.fb = tr('import_file_unreadable'); return }
    const c = classifyImport(text, scope)
    if (c.kind === 'unreadable') { Ui.fb = tr('import_file_unreadable'); return }
    if (c.kind === 'wrong') { Ui.fb = wrongTypeText(c.other); return }
    openPlain(text, c.kind === 'encrypted', scope, onPersons)
  })
}
function openPlain(text: string, encrypted: boolean, scope: Scope, onPersons?: (file: PersonsFile) => void): void {
  if (!encrypted && scope === 'persons') {
    const r = parsePersonsFile(text)
    if (r.ok) onPersons?.(r.file); else Ui.fb = tr('import_file_unreadable')
    importSig.value = null; return
  }
  importSig.value = { text, encrypted, scope, onPersons }
}

/** Na een geslaagde export: de back-upmelding (briefing 9). Bij annuleren of mislukken verschijnt die niet. */
const BACKUP_MS = 7000
async function deliver(text: string, mode: Mode, scope: Scope, encrypted: boolean): Promise<void> {
  const name = exportFileName(scope, encrypted)
  let ok: boolean
  if (mode === 'download') {
    ok = downloadText(text, name)
    if (ok) Ui.say(tr('export_download_started') + ' ' + tr('export_backup_reminder'), BACKUP_MS); else Ui.fb = tr('saving_failed')
  } else {
    const r = await shareExport(text, name)
    ok = r != null
    if (r === 'shared') Ui.say(tr('export_backup_reminder'), BACKUP_MS)
  }
  if (ok && scope === 'full') { AppStore.dbRaw.markExported(Date.now()); AppStore.commit() }
}

/** Alles wat bij exporteren, importeren en opslagproblemen hoort; één keer in de app. */
export function DataHost() {
  setSaveFailedHandler(() => {
    void Ui.toast(tr('save_failed_export'), tr('export'), 12_000).then(acted => { if (acted) startExport('download') })
  })
  const exp = exportSig.value; const mode = exp?.mode; const imp = importSig.value; const rescue = AppStore.rescue
  return (
    <>
      {exp && <ExportSheet mode={exp.mode} scope={exp.scope} onClose={() => { exportSig.value = null }} />}
      {imp && (imp.encrypted
        ? <ImportPasswordSheet text={imp.text} scope={imp.scope} onClose={() => { importSig.value = null }} onPlain={plain => openPlain(plain, false, imp.scope, imp.onPersons)} />
        : <ImportConfirm text={imp.text} onClose={() => { importSig.value = null }} />)}
      {rescue && !mode && <RescueDialog />}
    </>
  )
}

/**
 * 5.9 (export-sheet-instructie 2.4): knopstatus en foutregel als zuivere functie. Precies één melding: eerst te kort (zodra er
 * tekst staat in het eerste veld), dan ongelijk (zodra het tweede veld niet leeg is). [error] is een i18n-sleutel of null.
 */
export function exportState(pw: string, pw2: string): { canSubmit: boolean; error: 'pw_too_short' | 'pw_mismatch' | null } {
  const okLen = passwordOk(pw)
  const error = pw !== '' && !okLen ? 'pw_too_short' : pw2 !== '' && pw !== pw2 ? 'pw_mismatch' : null
  return { canSubmit: okLen && pw === pw2, error }
}

/** Wachtwoordveld met een vast label erboven en het oog rechts in het veld (geen zwevend label, geen checkbox). */
function PwField({ id, label, value, onValue, show, onToggle, testId, enterKey, onEnter, autoFocus, inputRef }: {
  id: string; label: string; value: string; onValue: (v: string) => void; show: boolean; onToggle?: () => void; testId: string
  enterKey: 'next' | 'done'; onEnter: () => void; autoFocus?: boolean; inputRef?: { current: HTMLInputElement | null } }) {
  const [focus, setFocus] = useState(false)
  const own = useRef<HTMLInputElement | null>(null)
  useEffect(() => { if (autoFocus) setTimeout(() => own.current?.focus(), 30) }, [])
  return (
    <>
      <label class="sheet-label" for={id}>{label}</label>
      <div class={'sheet-field' + (focus ? ' focus' : '')} data-testid={testId}>
        <input id={id} ref={el => { own.current = el; if (inputRef) inputRef.current = el }} value={value} type={show ? 'text' : 'password'} maxLength={200}
          autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck={false} enterkeyhint={enterKey}
          onInput={e => onValue((e.currentTarget as HTMLInputElement).value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onEnter() } }} />
        {onToggle && (
          <button type="button" class="eye" aria-label={tr(show ? 'hide_password' : 'show_password')} aria-pressed={show}
            onPointerDown={e => e.preventDefault()} onClick={onToggle}>
            <SvgPaths paths={show ? EYE_OFF : EYE} size={22} />
          </button>
        )}
      </div>
    </>
  )
}

/**
 * 5.9: "Export beveiligen" als onderblad met een vaste opbouw (greep, titel, uitleg, twee velden, foutregel, Exporteren,
 * Annuleren, Zonder wachtwoord). Er komt nooit een rij bij of af: de foutregel staat er altijd (visibility), en tijdens het
 * versleutelen verandert alleen de tekst van de knop. Het wachtwoord staat alleen in de componentstaat.
 */
export function ExportSheet({ mode, scope = 'full', onClose }: { mode: Mode; scope?: Scope; onClose: () => void }) {
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false); const [plainAsk, setPlainAsk] = useState(false)
  const second = useRef<HTMLInputElement | null>(null)
  const st = exportState(pw, pw2)
  const close = () => { if (!busy) { setPw(''); setPw2(''); onClose() } }
  const go = () => {
    if (!st.canSubmit || busy) return
    setBusy(true)
    const p = exportPayload(scope)
    void encryptExport(p.text, pw, { header: p.header })
      .then(env => { setPw(''); setPw2(''); onClose(); return deliver(env, mode, scope, true) })
      .catch(() => { setBusy(false); Ui.fb = tr('saving_failed') })
  }
  if (plainAsk) {
    return (
      <Dialog onDismiss={() => setPlainAsk(false)} testId="export-onversleuteld"
        title={<div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><WarningSign size={26} /><span>{tr('export_plain_title')}</span></div>}
        buttons={<>
          <TextBtn text={tr('cancel')} onClick={() => setPlainAsk(false)} />
          <TextBtn text={tr('export_plain_confirm')} color="var(--remove)" testId="export-onversleuteld-ja" onClick={() => { onClose(); void deliver(exportPayload(scope).text, mode, scope, false) }} />
        </>}>
        <div>{tr('export_plain_warning')}</div>
      </Dialog>
    )
  }
  return (
    <BottomSheet onClose={close} locked={busy} label={tr('export_pw_title')} testId="export-wachtwoord">
      <h2 class="sheet-title">{tr('export_pw_title')}</h2>
      <p class="sheet-sub" data-testid="export-samenvatting" style={{ color: 'var(--ink)', fontWeight: 600 }}>{exportSummary(scope)}</p>
      <p class="sheet-sub">{tr('export_pw_hint')}</p>
      <PwField id="export-pw-in" label={tr('password')} value={pw} onValue={setPw} show={show} onToggle={() => setShow(!show)} testId="export-pw"
        enterKey="next" onEnter={() => second.current?.focus()} autoFocus />
      <PwField id="export-pw2-in" label={tr('password_repeat')} value={pw2} onValue={setPw2} show={show} testId="export-pw2" enterKey="done" onEnter={go} inputRef={second} />
      <div class={'sheet-err' + (st.error ? '' : ' empty')} role="alert" aria-live="polite" data-testid="export-fout">{st.error ? tr(st.error) : '\u00a0'}</div>
      <button type="button" class="btn primary" disabled={!st.canSubmit && !busy} aria-disabled={busy || !st.canSubmit} data-testid="export-ja" onClick={go}>
        {busy && <span class="spinner" aria-hidden="true" />}<span>{tr(busy ? 'encrypting' : 'export')}</span>
      </button>
      <button type="button" class="btn" onClick={close} disabled={busy}>{tr('cancel')}</button>
      <button type="button" class="sheet-link" data-testid="export-zonder" onClick={() => { if (!busy) setPlainAsk(true) }}>{tr('export_without_password')}</button>
    </BottomSheet>
  )
}

/** Briefing 9: wat er geëxporteerd wordt, bijvoorbeeld "2 eigen personen · 5 habits". */
export function exportSummary(scope: Scope): string {
  const h = exportPayload(scope).header
  return scope === 'persons'
    ? trn('own_persons_n', h.personen) + ' · ' + trn('n_habits', h.habits)
    : tr('export_summary_full') + ' · ' + trn('n_habits', h.habits)
}

/** 5.9: wachtwoord bij importeren, in hetzelfde onderblad (vaste foutregel, oog in het veld). */
function ImportPasswordSheet({ text, scope, onClose, onPlain }: { text: string; scope: Scope; onClose: () => void; onPlain: (plain: string) => void }) {
  const [pw, setPw] = useState(''); const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null)
  const close = () => { if (!busy) { setPw(''); onClose() } }
  const go = () => {
    if (busy || pw === '') return
    setBusy(true); setErr(null)
    void decryptExport(text, pw).then(plain => {
      // de ontsleutelde inhoud moet bij de kaart passen (de kop is al gecontroleerd via de AAD)
      if (classifyPlain(plain, scope).kind !== 'plain') { setBusy(false); setErr(tr('import_file_unreadable')); return }
      setPw(''); onPlain(plain)
    }).catch(e => { setBusy(false); setErr(tr(e instanceof ExportCryptoError ? e.code : 'crypt_bad_file')) })
  }
  return (
    <BottomSheet onClose={close} locked={busy} label={tr('import_pw_title')} testId="import-wachtwoord">
      <h2 class="sheet-title">{tr('import_pw_title')}</h2>
      <p class="sheet-sub">{tr('import_pw_intro')}</p>
      <PwField id="import-pw-in" label={tr('password')} value={pw} onValue={v => { setPw(v); setErr(null) }} show={show} onToggle={() => setShow(!show)}
        testId="import-pw" enterKey="done" onEnter={go} autoFocus />
      <div class={'sheet-err' + (err ? '' : ' empty')} role="alert" aria-live="polite" data-testid="import-fout">{err ?? '\u00a0'}</div>
      <button type="button" class="btn primary" disabled={pw === '' && !busy} data-testid="import-openen" onClick={go}>
        {busy && <span class="spinner" aria-hidden="true" />}<span>{tr(busy ? 'decrypting' : 'unlock')}</span>
      </button>
      <button type="button" class="btn" onClick={close} disabled={busy}>{tr('cancel')}</button>
    </BottomSheet>
  )
}

function ImportConfirm({ text, onClose }: { text: string; onClose: () => void }) {
  const d = Json.parseImport(text)
  if (d == null) { onClose(); return null }
  return (
    <Dialog onDismiss={onClose} testId="import-vraag" buttons={<>
      <TextBtn text={tr('cancel')} onClick={onClose} />
      <TextBtn text={tr('import')} testId="import-ja" onClick={() => {
        onClose()
        if (AppStore.importText(text)) { Ui.resetFilters(); Ui.fb = tr('imported') } else Ui.fb = tr('this_file_can_t_be_imported')
      }} />
    </>}>
      <div style={{ color: 'var(--ink)' }}>{trn('import_n_planned_habits', d.habits.filter(h => h.active).length)}</div>
    </Dialog>
  )
}

function RescueDialog() {
  const r = AppStore.rescue!
  const name = `crosshabit-reservekopie-${new Date().toISOString().slice(0, 10)}.json`
  return (
    <Dialog onDismiss={() => AppStore.dismissRescue()} testId="opslag-onleesbaar"
      title={<div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><WarningSign size={26} /><span>{tr(r.problem === 'newer' ? 'rescue_newer_title' : 'rescue_corrupt_title')}</span></div>}
      buttons={<>
        <TextBtn text={tr('close')} onClick={() => AppStore.dismissRescue()} />
        <TextBtn text={tr('rescue_download')} testId="reservekopie-downloaden" onClick={() => { if (downloadText(r.raw, name)) Ui.fb = tr('export_saved'); else Ui.fb = tr('saving_failed') }} />
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div>{tr(r.problem === 'newer' ? 'rescue_newer' : 'rescue_corrupt')}</div>
        {!r.kept && <div style={{ color: 'var(--remove)', fontWeight: 600 }}>{tr('rescue_not_kept')}</div>}
      </div>
    </Dialog>
  )
}

/** 5.8 (audit G5): rustige herinnering bovenin Dag als de laatste export langer dan 30 dagen geleden is. */
export function ExportReminder() {
  const db = AppStore.db
  if (!db.exportDue(Date.now())) return null
  return (
    <div class="export-reminder" role="status" data-testid="export-herinnering">
      <Body text={tr('export_reminder')} size={13} />
      <div class="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
        <TextBtn text={tr('later')} testId="export-later" onClick={() => { AppStore.dbRaw.snoozeExport(Date.now()); AppStore.commit() }} />
        <TextBtn text={tr('export')} testId="export-nu" onClick={() => startExport('download')} />
      </div>
    </div>
  )
}

/*
 * 5.8 (audit AUD-005, specificatie 3a): exporteren standaard met wachtwoord, onversleuteld alleen na een bewuste keuze met
 * waarschuwing. Importeren herkent een versleutelde export en vraagt dan het wachtwoord; pas na geslaagde ontsleuteling en
 * controle van de inhoud wordt er iets vervangen. Het wachtwoord staat alleen in de componentstaat (nooit in opslag).
 * Ook: de melding bij onleesbare opslag (AUD-003) en de melding als opslaan mislukt (AUD-006).
 */
import { signal } from '@preact/signals'
import { useState } from 'preact/hooks'
import { AppStore, Ui, setSaveFailedHandler } from '../state'
import { Json } from '../core/store'
import { tr, trn } from '../core/i18n'
import { decryptExport, encryptExport, ExportCryptoError, isEnvelopeText, passwordOk } from '../core/crypto'
import { Body, Dialog, Muted, TextBtn, TextField } from '../ui'
import { WarningSign, downloadExport, downloadText, pickTextFile, shareExport } from './settings-parts'

type Mode = 'download' | 'share'
const exportSig = signal<Mode | null>(null)
const importSig = signal<{ text: string; encrypted: boolean } | null>(null)

/** Exporteren starten (eerst het wachtwoordvenster). */
export function startExport(mode: Mode): void { exportSig.value = mode }
/** Importeren starten: bestand kiezen; versleuteld = wachtwoordvenster, anders direct de vraag "Importeren?". */
export function startImport(): void {
  pickTextFile(text => {
    if (text == null) { Ui.fb = tr('this_file_can_t_be_imported'); return }
    if (isEnvelopeText(text)) { importSig.value = { text, encrypted: true }; return }
    if (Json.parseImport(text) == null) { Ui.fb = tr('this_file_can_t_be_imported'); return }
    importSig.value = { text, encrypted: false }
  })
}

async function deliver(text: string, mode: Mode): Promise<void> {
  const ok = mode === 'download' ? downloadExport(text) : await shareExport(text)
  if (ok) { AppStore.dbRaw.markExported(Date.now()); AppStore.commit() }
}

/** Alles wat bij exporteren, importeren en opslagproblemen hoort; één keer in de app. */
export function DataHost() {
  setSaveFailedHandler(() => {
    void Ui.toast(tr('save_failed_export'), tr('export'), 12_000).then(acted => { if (acted) startExport('download') })
  })
  const mode = exportSig.value; const imp = importSig.value; const rescue = AppStore.rescue
  return (
    <>
      {mode && <ExportDialog mode={mode} onClose={() => { exportSig.value = null }} />}
      {imp && (imp.encrypted
        ? <ImportPasswordDialog text={imp.text} onClose={() => { importSig.value = null }} onPlain={plain => { importSig.value = { text: plain, encrypted: false } }} />
        : <ImportConfirm text={imp.text} onClose={() => { importSig.value = null }} />)}
      {rescue && !mode && <RescueDialog />}
    </>
  )
}

function Busy({ text }: { text: string }) {
  return (
    <div class="row" role="status" aria-live="polite" style={{ gap: 10, paddingTop: 12 }}>
      <span class="spinner" aria-hidden="true" /><Muted text={text} size={13} />
    </div>
  )
}

function ExportDialog({ mode, onClose }: { mode: Mode; onClose: () => void }) {
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [show, setShow] = useState(false)
  const [tried, setTried] = useState(false); const [busy, setBusy] = useState(false); const [plainAsk, setPlainAsk] = useState(false)
  const shortErr = pw !== '' && !passwordOk(pw); const mismatch = pw2 !== '' && pw !== pw2
  const ok = passwordOk(pw) && pw === pw2
  const close = () => { if (!busy) onClose() }
  const go = () => {
    setTried(true); if (!ok || busy) return
    setBusy(true)
    void encryptExport(AppStore.exportText(), pw)
      .then(env => { onClose(); return deliver(env, mode) })
      .catch(() => { setBusy(false); Ui.fb = tr('saving_failed') })
  }
  if (plainAsk) {
    return (
      <Dialog onDismiss={() => setPlainAsk(false)} testId="export-onversleuteld"
        title={<div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><WarningSign size={26} /><span>{tr('export_plain_title')}</span></div>}
        buttons={<>
          <TextBtn text={tr('cancel')} onClick={() => setPlainAsk(false)} />
          <TextBtn text={tr('export_plain_confirm')} color="var(--remove)" testId="export-onversleuteld-ja" onClick={() => { onClose(); void deliver(AppStore.exportText(), mode) }} />
        </>}>
        <div>{tr('export_plain_warning')}</div>
      </Dialog>
    )
  }
  const err = (tried && !passwordOk(pw)) || shortErr ? tr('pw_too_short') : (tried && pw !== pw2) || mismatch ? tr('pw_mismatch') : null
  return (
    <Dialog title={tr('export_pw_title')} onDismiss={close} testId="export-wachtwoord" buttons={<>
      <TextBtn text={tr('cancel')} onClick={close} />
      <TextBtn text={tr('export_without_password')} testId="export-zonder" onClick={() => { if (!busy) setPlainAsk(true) }} />
      <TextBtn text={tr('export')} testId="export-ja" onClick={go} />
    </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div>{tr('export_pw_intro')}</div>
        <TextField secret={!show} value={pw} onValue={setPw} max={200} label={tr('password')} autoFocus testId="export-pw" enterKey="next" onEnter={() => { (document.querySelector('[data-testid=export-pw2] input') as HTMLInputElement | null)?.focus() }} />
        <TextField secret={!show} value={pw2} onValue={setPw2} max={200} label={tr('password_repeat')} testId="export-pw2" enterKey="done" onEnter={go} />
        <label class="row" style={{ gap: 8, minHeight: 44, cursor: 'pointer' }}>
          <input type="checkbox" checked={show} onChange={e => setShow((e.currentTarget as HTMLInputElement).checked)} style={{ width: 20, height: 20 }} />
          <Body text={tr('show_password')} size={14} />
        </label>
        {err && <div role="alert" style={{ color: 'var(--remove)', fontSize: 13 }}>{err}</div>}
        <Muted text={tr('pw_no_recovery')} size={12} />
        {busy && <Busy text={tr('encrypting')} />}
      </div>
    </Dialog>
  )
}

function ImportPasswordDialog({ text, onClose, onPlain }: { text: string; onClose: () => void; onPlain: (plain: string) => void }) {
  const [pw, setPw] = useState(''); const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null)
  const close = () => { if (!busy) onClose() }
  const go = () => {
    if (busy || pw === '') return
    setBusy(true); setErr(null)
    void decryptExport(text, pw).then(plain => {
      if (Json.parseImport(plain) == null) { setBusy(false); setErr(tr('crypt_bad_file')); return }
      onPlain(plain)
    }).catch(e => { setBusy(false); setErr(tr(e instanceof ExportCryptoError ? e.code : 'crypt_bad_file')) })
  }
  return (
    <Dialog title={tr('import_pw_title')} onDismiss={close} testId="import-wachtwoord" buttons={<>
      <TextBtn text={tr('cancel')} onClick={close} />
      <TextBtn text={tr('unlock')} testId="import-openen" onClick={go} />
    </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div>{tr('import_pw_intro')}</div>
        <TextField secret={!show} value={pw} onValue={v => { setPw(v); setErr(null) }} max={200} label={tr('password')} autoFocus testId="import-pw" enterKey="done" onEnter={go} />
        <label class="row" style={{ gap: 8, minHeight: 44, cursor: 'pointer' }}>
          <input type="checkbox" checked={show} onChange={e => setShow((e.currentTarget as HTMLInputElement).checked)} style={{ width: 20, height: 20 }} />
          <Body text={tr('show_password')} size={14} />
        </label>
        {err && <div role="alert" data-testid="import-fout" style={{ color: 'var(--remove)', fontSize: 13 }}>{err}</div>}
        {busy && <Busy text={tr('decrypting')} />}
      </div>
    </Dialog>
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

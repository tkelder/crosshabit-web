/*
 * Habitonderdelen uit ScreenInspo.kt die ook andere schermen gebruiken: habit bewerken (EditHabitDialog/EditHabitLayer),
 * de ronde planknop (PlanToggle), verwijderen met "Ongedaan maken" (deleteWithUndo) en LibraryCard.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import { NEW_FOLDER } from '../core/model'
import type { Habit } from '../core/model'
import { tr } from '../core/i18n'
import { today } from '../core/dates'
import { HabitLinks } from '../core/links'
import { FolderDropdown, HabitForm, HabitRow, useBackHandler, useEscape, webText } from '../ui'

/** Verwijderen met een melding onderin en "Ongedaan maken" (herstelt ook koppelingen; nooit een tweede exemplaar). */
export function deleteWithUndo(id: string): void {
  const db = AppStore.dbRaw; const name = db.habit(id)?.name(db.lang) ?? ''
  // 4.9: een kopie van een habit van een persoon is zelfstandig: verwijderen raakt de habit bij de persoon niet
  const removed = db.deleteHabit(id); if (!removed) return
  Ui.commit()
  void Ui.toast(tr('0_deleted', name), tr('undo')).then(acted => {
    if (acted && db.canUndoDelete(removed)) { db.undoDelete(removed); Ui.commit() }
  })
}

/** Ronde knop: groen + = op Vandaag zetten, rood − = eraf halen. */
/**
 * Punt 9: schakelaar op de habitkaart (klein en omlijnd, 32 px, lijn 1,5 px). Niet op de daglijst: groene plus "Op daglijst zetten";
 * wel: rode min "Van daglijst halen" (haalt hem van alle dagen; de habit blijft in Habits en eerder afvinken blijft bewaard).
 * Zonder gekozen dagen opent eerst het bewerkscherm; na opslaan met dagen staat hij op de daglijst.
 */
export function PlanToggle({ h }: { h: Habit }) {
  const db = AppStore.db
  const on = h.active
  const label = webText(on ? 'take_off_daylist' : 'put_on_daylist')
  const tap = () => {
    if (on) { db.setActive(h.id, false); Ui.commit(); void Ui.toast(webText('taken_off_daylist')); return }
    if (h.days.size === 0) { Ui.fb = webText('choose_days_first'); openEditHabit(h.id, undefined, true); return }
    db.setActive(h.id, true, today()); Ui.commit()
    Ui.circle(0)                      // 5.5: handgetekende groene cirkel om Dag
  }
  return (
    <button type="button" class={'planswitch' + (on ? ' on' : '')} aria-label={`${label}: ${h.name(db.lang)}`} title={label} aria-pressed={on} onClick={tap} data-testid="daglijst-knop">
      <span class="planswitch-ring" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 14 14"><path d={on ? 'M1 7H13' : 'M1 7H13M7 1V13'} /></svg>
      </span>
      <span class="planswitch-label" aria-hidden="true">{label}</span>
    </button>
  )
}

/** Habit-kaart zonder gebaren (bijv. in lijsten elders): de gedeelde habitrij met de ronde knop. */
export function LibraryCard({ h, bg }: { h: Habit; bg?: string }) {
  return <HabitRow h={h} bg={bg} trailing={<PlanToggle h={h} />} />
}

/**
 * Habit bewerken: geen apart venster maar een laag over het app-scherm (Ui.overlay), net als het toevoegscherm.
 * [onClose] wordt aangeroepen na sluiten of opslaan.
 */
export function openEditHabit(id: string, onClose?: () => void, planOnSave = false): void {
  const close = () => { if (Ui.overlay === render) Ui.overlay = null; onClose?.() }
  const render = () => <EditHabitLayer id={id} onClose={close} planOnSave={planOnSave} />
  Ui.overlay = render
}

/** Zichtbaar deel van het scherm (krimpt boven het toetsenbord). */
function useVisualViewport(): { top: number; height: number; ime: boolean } {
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

export function EditHabitLayer({ id, onClose, planOnSave = false }: { id: string; onClose: () => void; planOnSave?: boolean }) {
  const db = AppStore.db; const h = db.habit(id)
  useBackHandler(true, onClose); useEscape(onClose)
  const root = useRef<HTMLDivElement>(null)
  // de gedeelde laag (.overlay) heeft een effen achtergrond; deze laag is een donker scherm over de app
  useLayoutEffect(() => {
    const par = root.current?.parentElement; if (!par) return
    const old = par.style.background; par.style.background = 'transparent'
    return () => { par.style.background = old }
  }, [])
  // 5.5: bij een habit van een persoon staat de mapkeuze vooraf op de map van de gekoppelde habit in Habits (alleen een voorselectie)
  const [folder, setFolder] = useState<string | null>(() => h == null ? NEW_FOLDER
    : !h.inLibrary && (h.folderId ?? NEW_FOLDER) === NEW_FOLDER ? HabitLinks.libraryHabitOf(db, h.id)?.folderId ?? h.folderId : h.folderId)
  const [error, setError] = useState<string | null>(null)
  const vv = useVisualViewport()
  useEffect(() => { if (h == null) onClose() }, [h == null])
  if (h == null) return null
  return (
    <div ref={root} data-testid="bewerken-laag"
      style={{ position: 'absolute', left: 0, right: 0, top: vv.top, height: vv.height, background: 'rgba(0, 0, 0, .45)', display: 'flex', justifyContent: 'center',
        alignItems: vv.ime ? 'flex-start' : 'center', boxSizing: 'border-box',
        padding: 'calc(16px + var(--safe-top)) calc(16px + var(--safe-right)) calc(16px + var(--safe-bottom)) calc(16px + var(--safe-left))' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      {/* 5.5: geen titel "Habit bewerken" meer (meer ruimte); de schermlezer hoort hem nog wel */}
      <div role="dialog" aria-modal="true" aria-label={tr('edit_habit')}
        style={{ width: '100%', maxWidth: 520, maxHeight: '100%', borderRadius: 16, background: 'var(--bg)', padding: 16, display: 'flex', flexDirection: 'column', minHeight: 0, boxSizing: 'border-box' }}>
        <style>{'.edit-habit-form > div:first-child { padding-top: 8px; margin-top: -8px; }'}</style>
        <HabitForm class="edit-habit-form" initName={h.name(db.lang)} initTimes={h.times} initDays={h.days} initCat={h.categoryId} initGoal={h.goal} initIcon={h.icon} onCancel={onClose} suggestGoal={h.hint(db.lang)}
          extra={<FolderDropdown value={folder} onChange={setFolder} />} style={{ flex: '0 1 auto', maxHeight: '100%' }}
          onSave={(name, times, days, cat, goal, icon) => {
            // 5.2: alleen een nieuwe naam wordt gecontroleerd; het bijwerken gebeurt altijd op het id van deze habit
            const renamed = name.trim().toLowerCase() !== h.name(db.lang).trim().toLowerCase()
            if (renamed && db.nameTakenFor(h, name)) { setError(tr('a_habit_with_that_name_already')); return }
            db.editHabit(h.id, name, times, days, cat, goal); db.setHabitIcon(h.id, icon); db.setHabitFolder(h.id, folder)
            const plan = planOnSave && !h.active && days.size > 0
            if (plan) db.setActive(h.id, true, today())
            Ui.commit(); onClose()
            if (plan) Ui.circle(0)
          }} />
        {/* de melding staat in het venster zelf, zodat je ziet waarom er niet is opgeslagen */}
        <div role="status" aria-live="polite" style={{ color: 'var(--remove)', fontSize: 13, fontWeight: 600, paddingTop: error ? 6 : 0, flex: '0 0 auto' }}>{error}</div>
      </div>
    </div>
  )
}

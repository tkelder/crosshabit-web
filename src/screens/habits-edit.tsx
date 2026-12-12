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
import { Feedback, FolderDropdown, HabitForm, HabitRow, useBackHandler, useEscape, useVisualViewport } from '../ui'
import { daysLine } from '../core/labels'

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

/**
 * Vandaag-lijst: ronde knop op de habitkaart (zelfde plek als voorheen). Hij kijkt alleen naar vandaag: staat de habit vandaag in de
 * lijst, dan een min (eruit voor vandaag), anders een plus (erbij voor vandaag). De vaste weekdagen en tijden veranderen nooit;
 * die wijzig je in het bewerkscherm. Na elke actie een melding met "Ongedaan" (minstens 4 s). Afgevinkt vandaag (in Gedaan): geen min.
 */
export function PlanToggle({ h }: { h: Habit }) {
  const db = AppStore.db; const now = today()
  const on = db.scheduledOn(h, now)
  const inDone = h.times.length > 0 ? h.times.some(t => db.isChecked(h.id, now, t)) : db.isChecked(h.id, now, null)
  const name = h.name(db.lang)
  const label = tr(on ? 'habit_remove_today_description' : 'habit_add_today_description')
  const tap = () => {
    if (on && inDone) return
    const before = AppStore.dbRaw.setInToday(h.id, !on, now); if (!before) return
    Ui.commit(); Feedback.haptic()
    if (!on) Ui.circle(0)                      // 5.5: handgetekende groene cirkel om Dag
    void Ui.toast(tr(on ? 'habit_removed_today' : 'habit_added_today'), tr('habit_undo'), TODAY_TOAST_MS).then(undo => {
      if (undo) { AppStore.dbRaw.restoreToday(h.id, before); Ui.commit() }
    })
  }
  return (
    <button type="button" class={'planswitch' + (on ? ' on' : '')} aria-label={`${label}: ${name}`} title={label} aria-disabled={on && inDone ? 'true' : undefined}
      disabled={on && inDone} onClick={tap} data-testid="daglijst-knop">
      <span class="planswitch-ring" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 14 14"><path d={on ? 'M1 7H13' : 'M1 7H13M7 1V13'} /></svg>
      </span>
    </button>
  )
}
/** Vandaag-lijst: melding na plus of min blijft minstens 4 seconden staan. */
export const TODAY_TOAST_MS = 5000

/** Vandaag-lijst: de dagen-regel onder de naam; tikken opent het bewerkscherm (daar wijzig je de vaste dagen). */
export function planLineOf(h: Habit): { text: string; onClick: () => void } | null {
  const text = daysLine(h, AppStore.db, today(), AppStore.db.lang)
  return text == null ? null : { text, onClick: () => openEditHabit(h.id) }
}

/** Habit-kaart zonder gebaren (bijv. in lijsten elders): de gedeelde habitrij met de ronde knop. */
export function LibraryCard({ h, bg }: { h: Habit; bg?: string }) {
  return <HabitRow h={h} bg={bg} planLine={planLineOf(h)} trailing={<PlanToggle h={h} />} />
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
        <HabitForm class="edit-habit-form" initName={h.name(db.lang)} initTimes={h.times} initDays={h.inLibrary || planOnSave ? db.planDays(h) : h.days} initCat={h.categoryId} initGoal={h.goal} initIcon={h.icon} onCancel={onClose}
          extra={<FolderDropdown value={folder} onChange={setFolder} />} style={{ flex: '0 1 auto', maxHeight: '100%' }}
          onSave={(name, times, days, cat, goal, icon) => {
            // 5.2: alleen een nieuwe naam wordt gecontroleerd; het bijwerken gebeurt altijd op het id van deze habit
            const renamed = name.trim().toLowerCase() !== h.name(db.lang).trim().toLowerCase()
            if (renamed && db.nameTakenFor(h, name)) { setError(tr('a_habit_with_that_name_already')); return }
            const wasActive = h.active
            db.editHabit(h.id, name, times, days, cat, goal); db.setHabitIcon(h.id, icon); db.setHabitFolder(h.id, folder)
            // B1-B3: dagen gekozen = gepland op die dagen (ook morgen); geen dagen = niet gepland. Eén bron: h.days + h.active.
            if (h.inLibrary || planOnSave) db.setPlanDays(h.id, days, today())
            const plan = !wasActive && h.active
            Ui.commit(); onClose()
            if (plan) Ui.circle(0)
          }} />
        {/* de melding staat in het venster zelf, zodat je ziet waarom er niet is opgeslagen */}
        <div role="status" aria-live="polite" style={{ color: 'var(--remove)', fontSize: 13, fontWeight: 600, paddingTop: error ? 6 : 0, flex: '0 0 auto' }}>{error}</div>
      </div>
    </div>
  )
}

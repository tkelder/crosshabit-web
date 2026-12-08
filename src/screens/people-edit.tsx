/*
 * Bewerken van een habit bij een persoon (EditHabitDialog/EditHabitLayer uit ScreenInspo.kt), plaatselijk voor Inspiratie:
 * donkere achtergrond (tik = sluiten), venster met het habitformulier en de mapkeuze. Geen zichtbare titel (5.5);
 * de schermlezer hoort "Habit bewerken" (aria-label van het venster).
 */
import { useEffect, useState } from 'preact/hooks'
import { AppStore, Ui } from '../state'
import { NEW_FOLDER } from '../core/model'
import { tr } from '../core/i18n'
import { HabitLinks } from '../core/links'
import { FolderDropdown, HabitForm, Portal, lockScroll, useBackHandler, useEscape } from '../ui'

export function EditHabitLayer({ id, onClose }: { id: string; onClose: () => void }) {
  const db = AppStore.db; const h = db.habit(id)
  useBackHandler(true, onClose); useEscape(onClose)
  useEffect(() => { lockScroll(true); return () => lockScroll(false) }, [])
  // 5.5: bij een habit van een persoon staat de mapkeuze vooraf op de map van de gekoppelde habit in Habits (alleen een voorselectie)
  const [folder, setFolder] = useState<string | null>(() => h == null ? null
    : !h.inLibrary && h.folderId === NEW_FOLDER ? HabitLinks.libraryHabitOf(db, h.id)?.folderId ?? h.folderId : h.folderId)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { if (h == null) onClose() }, [h == null])
  if (h == null) return null
  return (
    <Portal>
      <div data-testid="bewerkvenster" onClick={e => { if (e.target === e.currentTarget) onClose() }}
        style={{ position: 'fixed', inset: 0, zIndex: 54, background: 'rgba(0, 0, 0, .45)', display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: 'calc(16px + env(safe-area-inset-top)) 16px calc(16px + env(safe-area-inset-bottom))' }}>
        <div role="dialog" aria-modal="true" aria-label={tr('edit_habit')}
          style={{ width: '100%', maxWidth: 520, maxHeight: '100%', borderRadius: 16, background: 'var(--bg)', padding: 16, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <HabitForm initName={h.name(db.lang)} initTimes={h.times} initDays={h.days} initCat={h.categoryId} initGoal={h.goal} initIcon={h.icon} onCancel={onClose}
            extra={<FolderDropdown value={folder} onChange={setFolder} />} style={{ flex: '0 1 auto', minHeight: 0 }}
            onSave={(name, times, days, cat, goal, icon) => {
              // 5.2: alleen een nieuwe naam wordt gecontroleerd; het bijwerken gebeurt altijd op het id van deze habit
              const renamed = name.trim().toLowerCase() !== h.name(db.lang).trim().toLowerCase()
              if (renamed && db.nameTakenFor(h, name)) { setError(tr('a_habit_with_that_name_already')); return }
              db.editHabit(h.id, name, times, days, cat, goal); db.setHabitIcon(h.id, icon); db.setHabitFolder(h.id, folder); Ui.commit(); onClose()
            }} />
          {error != null && <div aria-live="polite" style={{ color: 'var(--remove)', fontSize: 13, fontWeight: 600, paddingTop: 6 }}>{error}</div>}
        </div>
      </div>
    </Portal>
  )
}

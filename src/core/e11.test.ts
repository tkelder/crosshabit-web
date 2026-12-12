import { describe, expect, it } from 'vitest'
import { Db, Habit, NEW_FOLDER, catPass, folderPass } from './model'

describe('11 dec E: gecombineerd categorie- en mappenfilter', () => {
  const f = { cats: ['gez', 'cre'], folders: ['ochtend'] }
  it('binnen een groep OF, ertussen EN; leeg = alles', () => {
    expect(catPass(f, 'gez') && folderPass(f, 'ochtend')).toBe(true)
    expect(catPass(f, 'cre') && folderPass(f, 'ochtend')).toBe(true)
    expect(catPass(f, 'werk') && folderPass(f, 'ochtend')).toBe(false)
    expect(catPass(f, 'gez') && folderPass(f, 'avond')).toBe(false)
    expect(catPass({ cats: [], folders: [] }, null)).toBe(true)
    expect(folderPass({ cats: [], folders: [NEW_FOLDER] }, null)).toBe(true)
    expect(catPass('', 'x')).toBe(true); expect(catPass('a', 'b')).toBe(false)
  })
  it('folderHabits en month volgen het filter', () => {
    const db = new Db()
    db.habits.push(new Habit('a', { customName: 'A', categoryId: 'gez', folderId: 'ochtend', inLibrary: true, active: true }))
    db.habits.push(new Habit('b', { customName: 'B', categoryId: 'werk', folderId: 'ochtend', inLibrary: true, active: true }))
    db.habits.push(new Habit('c', { customName: 'C', categoryId: 'gez', folderId: 'avond', inLibrary: true, active: true }))
    expect(db.folderHabits('ochtend', f).map(h => h.id)).toEqual(['a'])
    expect(db.month('2026-12-01', f).map(r => r.habitId).sort()).toEqual(['a'])
    expect(db.month('2026-12-01', { cats: [], folders: [] }).length).toBe(3)
  })
})

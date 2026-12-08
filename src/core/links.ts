/*
 * 5.5: alle koppelingen tussen habits bij personen en habits in de Habits-bibliotheek, op één plek (port van HabitLinks.kt).
 * Regels:
 * - Herkennen gaat uitsluitend op id (Habit.libraryHabitId van de habit bij de persoon), nooit op naam of inhoud.
 * - Een koppeling dient alleen om te herkennen, nooit om te synchroniseren.
 * - Een bestaande habit in de bibliotheek wordt nooit overschreven; toevoegen vanuit een persoon zet niets in de dagplanning.
 * - Verwijder je de habit in de bibliotheek, dan is de koppeling verlopen: het plusje komt terug.
 */
import type { Db, Habit } from './model'

export const LibraryStatus = { IN_LIBRARY: 'IN_LIBRARY', NOT_IN_LIBRARY: 'NOT_IN_LIBRARY' } as const
export type LibraryStatus = typeof LibraryStatus[keyof typeof LibraryStatus]

export const HabitLinks = {
  LibraryStatus,
  /** De habit in de bibliotheek waar deze habit van een persoon naar verwijst, als die nu bestaat. */
  libraryHabitOf(db: Db, personHabitId: string): Habit | undefined {
    const h = db.habit(db.habit(personHabitId)?.libraryHabitId)
    return h && h.inLibrary ? h : undefined
  },
  /** Vinkje (staat in de bibliotheek) of plusje (nog niet, of de koppeling is verlopen). */
  getLibraryStatus(db: Db, personHabitId: string): LibraryStatus {
    return HabitLinks.libraryHabitOf(db, personHabitId) != null ? LibraryStatus.IN_LIBRARY : LibraryStatus.NOT_IN_LIBRARY
  },
  /**
   * Boekjesknop (plusje) bij een habit van een persoon. Staat hij al in de bibliotheek: die habit teruggeven.
   * Anders: een nieuwe habit in de bibliotheek als momentopname (nieuw id, niet in de planning, bovenaan "Ongesorteerd").
   */
  addToLibrary(db: Db, personHabitId: string): Habit | undefined {
    const src = db.habit(personHabitId); if (!src || src.inLibrary) return undefined
    const existing = HabitLinks.libraryHabitOf(db, personHabitId); if (existing) return existing
    const h = db.snapshotToLibrary(src); src.libraryHabitId = h.id; return h
  },
  /** Staat deze habit uit de bibliotheek al bij deze persoon? (op id) */
  isAtPerson(db: Db, personId: string, libraryHabitId: string): boolean {
    return db.person(personId)?.habitIds.some(id => db.habit(id)?.libraryHabitId === libraryHabitId) === true
  },
  /** "Habit toevoegen" bij een persoon met een habit uit de bibliotheek: de persoon krijgt een eigen kopie die ernaar verwijst. */
  addToPerson(db: Db, personId: string, libraryHabitId: string): Habit | undefined {
    const lib = db.habit(libraryHabitId); if (!lib || !lib.inLibrary) return undefined
    if (db.person(personId) == null || HabitLinks.isAtPerson(db, personId, lib.id)) return undefined
    const c = db.copyToPerson(personId, lib); c.libraryHabitId = lib.id; return c
  },
  /** Eenmalige, herhaalbare migratie naar 5.5: libraryId, dan de kopie met origin, dan pickedFrom. Niets wordt verwijderd. */
  migrate(db: Db): void {
    for (const ph of db.habits.filter(h => !h.inLibrary)) {
      if (ph.libraryHabitId != null) continue
      const viaCopy = db.habits.find(h => h.inLibrary && h.origin === ph.id)
      ph.libraryHabitId = viaCopy?.id ?? ph.pickedFrom
    }
    db.habits.forEach(h => { h.pickedFrom = null })
  },
}

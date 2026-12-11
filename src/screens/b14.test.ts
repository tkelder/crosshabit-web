/* Briefing 14: dubbele namen bij een nieuw rolmodel. */
import { describe, expect, test, beforeEach } from 'vitest'
import { AppStore } from '../state'
import { Db } from '../core/model'
import { personNameTaken } from './people'

describe('nieuw rolmodel (briefing 14)', () => {
  beforeEach(() => { AppStore.dbRaw.persons.splice(0); const d = Db.seeded('nl'); AppStore.dbRaw.persons.push(...d.persons) })
  test('naam vergelijken zonder hoofdletters en spaties aan de randen', () => {
    const d = AppStore.dbRaw; const p = d.addPerson('Ada Lovelace', []); d.setPersonNameAndRole(p.id, 'Ada Lovelace', 'Wiskundige')
    expect(personNameTaken('  ada LOVELACE ', 'nl')).toBe(true)
    expect(personNameTaken('Ada', 'nl')).toBe(false)
    expect(personNameTaken('   ', 'nl')).toBe(false)
  })
  test('bekende personen tellen ook mee', () => {
    const any = AppStore.dbRaw.persons[0]
    expect(personNameTaken(any.name('nl').toUpperCase(), 'nl')).toBe(true)
  })
})

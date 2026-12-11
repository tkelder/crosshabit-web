/* 5.8 (Deel A): matcher van de zoekbalk bij een persoon. */
import { describe, expect, test } from 'vitest'
import { SUGGESTION_LIMIT, capitalizeFirst, doneAction, matchRange, maxResultsFor, norm, search } from './personsearch'
import type { Candidate } from './personsearch'

const c = (id: string, name: string, atPerson = false): Candidate => ({ id, name, atPerson })
const LIB = [c('a', 'Wandelen'), c('b', 'Café bezoeken'), c('c', 'Elke dag wandelen'), c('d', 'Water drinken'), c('e', 'Wandel naar werk'), c('f', 'Avondwandeling')]

describe('personsearch', () => {
  test('normaliseren: accenten, hoofdletters, spaties', () => {
    expect(norm('  Café ')).toBe('cafe'); expect(norm('ÉÉN')).toBe('een'); expect(norm('Crème brûlée')).toBe('creme brulee')
  })
  test('accent-ongevoelig: e vindt é en andersom', () => {
    expect(search(LIB, 'cafe').hits.map(h => h.id)).toEqual(['b'])
    expect(search([c('x', 'Cafe')], 'café').hits.map(h => h.id)).toEqual(['x'])
  })
  test('hoofdletters en spaties rond de tekst tellen niet', () => {
    expect(search(LIB, '  WATER ').hits.map(h => h.id)).toEqual(['d'])
  })
  test('lege invoer: geen paneel, geen toevoegrij', () => {
    expect(search(LIB, '   ')).toEqual({ hits: [], exact: null, showAdd: false })
    expect(doneAction(LIB, '  ')).toEqual({ kind: 'none' })
  })
  test('eerst "begint met", dan woordbegin; hoogstens 3', () => {
    const r = search(LIB, 'wandel')
    expect(r.hits.map(h => h.id)).toEqual(['a', 'e', 'c'])          // begint: Wandelen, Wandel naar werk; woordbegin: Elke dag wandelen
    expect(search(LIB, 'wandel', 5).hits.map(h => h.id)).toEqual(['a', 'e', 'c'])          // briefing 3: Avondwandeling past niet (geen woordbegin)
    expect(r.showAdd).toBe(true)
  })
  test('focusmodus: nooit 0 resultaten als er treffers zijn', () => {
    expect(search(LIB, 'wandel', 0).hits.length).toBe(1)
    expect([maxResultsFor(800), maxResultsFor(400), maxResultsFor(399), maxResultsFor(320), maxResultsFor(319)]).toEqual([3, 3, 2, 2, 1])
  })
  test('exacte match in de bibliotheek: toevoegrij weg, Klaar voegt die habit toe', () => {
    const r = search(LIB, 'water DRINKEN'); expect(r.exact?.id).toBe('d'); expect(r.showAdd).toBe(false)
    expect(doneAction(LIB, 'water drinken ')).toEqual({ kind: 'add', id: 'd' })
  })
  test('exacte match bij de persoon: toevoegrij weg, Klaar pulseert alleen', () => {
    const cands = [...LIB, c('p1', 'Wandelen', true)]
    const r = search(cands, 'wandelen'); expect(r.exact?.id).toBe('p1'); expect(r.showAdd).toBe(false)
    expect(r.hits.filter(h => norm(h.name) === 'wandelen').length).toBe(1)        // geen dubbele rij
    expect(doneAction(cands, 'Wandelen')).toEqual({ kind: 'pulse', id: 'p1' })
  })
  test('geen exacte match: Klaar maakt een nieuwe habit met de getypte tekst (geen suggestie)', () => {
    expect(doneAction(LIB, '  wandel')).toEqual({ kind: 'create', name: 'Wandel' })
    expect(doneAction(LIB, 'ijsbaden')).toEqual({ kind: 'create', name: 'Ijsbaden' })
    expect(search(LIB, 'ijsbaden')).toEqual({ hits: [], exact: null, showAdd: true })
  })
  test('eerste letter hoofdletter, rest blijft', () => {
    expect(capitalizeFirst('  élan vital ')).toBe('Élan vital'); expect(capitalizeFirst('5 min mediteren')).toBe('5 min mediteren')
  })
  test('vet deel in de originele naam, ook met accenten', () => {
    expect(matchRange('Café bezoeken', 'cafe')).toEqual([0, 4])
    expect(matchRange('Elke dag wandelen', 'WANDEL')).toEqual([9, 15])
    expect(matchRange('Wandelen', 'x')).toBeNull()
  })
})

describe('briefing 3: woordbegin, eigen habits eerst, limiet', () => {
  const L = [c('s1', 'Blanket vouwen'), { id: 's2', name: 'Eten koken', atPerson: false, std: true }, c('o1', 'Eten'), c('o2', 'Samen eten'), { id: 's3', name: 'Something', atPerson: false, std: true }]
  test('"et" vindt Eten, niet blanket of something', () => {
    const ids = search(L, 'et').hits.map(h => h.id)
    expect(ids[0]).toBe('o1'); expect(ids).not.toContain('s1'); expect(ids).not.toContain('s3')
  })
  test('eigen habit vóór standaardhabit', () => { expect(search(L, 'e').hits.map(h => h.id)).toEqual(['o1', 'o2', 's2']) })
  test('limiet staat op één plek', () => { expect(SUGGESTION_LIMIT).toBe(3); expect(search(L, 'e').hits.length).toBe(3) })
})

// @vitest-environment jsdom
/*
 * 5.9 (export-sheet-instructie, sectie 5): exportState, NFC, de foutregel die altijd in de DOM staat (geen verspringen) en de
 * testhaken. Draaien: npx vitest run --config audit/web/vitest.config.ts
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { h, render } from 'preact'
import { act } from 'preact/test-utils'

beforeAll(() => {
  // jsdom kent geen matchMedia en visualViewport; het onderblad valt dan terug op innerHeight
  if (!window.matchMedia) (window as unknown as { matchMedia: unknown }).matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })
})

describe('exportState', async () => {
  const { exportState } = await import('../../src/screens/export-flow')
  it('7 tekens: niet actief, te kort', () => { expect(exportState('1234567', '')).toEqual({ canSubmit: false, error: 'pw_too_short' }) })
  it('8 tekens, ander herhaalveld: ongelijk', () => { expect(exportState('12345678', '12345679')).toEqual({ canSubmit: false, error: 'pw_mismatch' }) })
  it('gelijk en 8 tekens: actief, geen fout', () => { expect(exportState('12345678', '12345678')).toEqual({ canSubmit: true, error: null }) })
  it('leeg: geen melding', () => { expect(exportState('', '')).toEqual({ canSubmit: false, error: null }) })
  it('te kort gaat voor ongelijk', () => { expect(exportState('123', '1')).toEqual({ canSubmit: false, error: 'pw_too_short' }) })
  it('NFC: "e" + combinerend accent telt als één teken', () => {
    const seven = 'abcdef' + 'é'           // 8 code-eenheden, 7 tekens na NFC
    expect(exportState(seven, seven).canSubmit).toBe(false)
    const eight = 'abcdefg' + 'é'          // 8 tekens na NFC
    expect(exportState(eight, eight)).toEqual({ canSubmit: true, error: null })
  })
})

describe('ExportSheet in de DOM', async () => {
  const { AppStore } = await import('../../src/state')
  const { MemoryStore } = await import('../../src/core/store')
  AppStore.init(new MemoryStore(), 'nl')
  const { ExportSheet } = await import('../../src/screens/export-flow')

  const mount = async () => {
    const root = document.createElement('div'); document.body.appendChild(root)
    await act(async () => { render(h(ExportSheet, { mode: 'download', onClose: () => {} }), root) })
    return root
  }
  const q = (id: string) => document.querySelector(`[data-testid="${id}"]`)
  const type = async (id: string, v: string) => {
    const el = document.querySelector(`[data-testid="${id}"] input`) as HTMLInputElement
    await act(async () => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })) })
  }

  it('alle testhaken zijn aanwezig', async () => {
    await mount()
    for (const id of ['export-wachtwoord', 'export-pw', 'export-pw2', 'export-ja', 'export-zonder']) expect(q(id), id).not.toBeNull()
  })

  it('de foutregel staat er altijd, ook leeg (visibility, niet verwijderd)', async () => {
    const count = () => document.querySelectorAll('[data-testid="export-wachtwoord"] > *').length
    const err = () => q('export-fout') as HTMLElement
    expect(err()).not.toBeNull(); expect(err().classList.contains('empty')).toBe(true)
    const rows = count()
    await type('export-pw', 'abc')
    expect(err().classList.contains('empty')).toBe(false); expect(err().textContent).toBe('Minimaal 8 tekens.')
    expect(count()).toBe(rows)
    await type('export-pw', 'abcdefgh'); await type('export-pw2', 'abcdefgX')
    expect(err().textContent).toBe('De wachtwoorden zijn niet gelijk.'); expect(count()).toBe(rows)
    await type('export-pw2', 'abcdefgh')
    expect(err().classList.contains('empty')).toBe(true); expect(count()).toBe(rows)
    expect((q('export-ja') as HTMLButtonElement).disabled).toBe(false)
  })

  it('"Zonder wachtwoord" opent het waarschuwingsvenster met bevestiging', async () => {
    await act(async () => { (q('export-zonder') as HTMLButtonElement).click() })
    expect(q('export-onversleuteld')).not.toBeNull(); expect(q('export-onversleuteld-ja')).not.toBeNull()
  })
})

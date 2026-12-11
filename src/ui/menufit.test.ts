import { describe, it, expect } from 'vitest'
import { menuFit, choiceNeed, MENU_MIN, MENU_MAX } from './menufit'

describe('menuFit', () => {
  it('omlaag als het past', () => {
    expect(menuFit({ top: 100, bottom: 136 }, 200, MENU_MIN, true, 0, 800)).toEqual({ up: false, height: 200, tooSmall: false })
  })
  it('omhoog als onder te weinig en boven genoeg ruimte is', () => {
    expect(menuFit({ top: 600, bottom: 636 }, 200, MENU_MIN, true, 0, 800)).toEqual({ up: true, height: 200, tooSmall: false })
  })
  it('verkleind tot de grootste kant', () => {
    const f = menuFit({ top: 200, bottom: 236 }, 247, MENU_MIN, true, 0, 440)
    expect(f.up).toBe(false); expect(f.height).toBe(192); expect(f.tooSmall).toBe(false)
  })
  it('nooit lager dan het minimum; te klein gemeld', () => {
    const f = menuFit({ top: 50, bottom: 86 }, 247, MENU_MIN, false, 0, 150)
    expect(f).toEqual({ up: false, height: MENU_MIN, tooSmall: true })
  })
  it('choiceNeed', () => {
    expect(choiceNeed(3)).toBe(38 * 4 + 1)
    expect(choiceNeed(30)).toBe(MENU_MAX)
  })
})

import { fitDots } from './menus'
describe('5.9 (3.2): inkorten met ".."', () => {
  const m = (s: string) => s.length * 10
  it('past: ongewijzigd', () => { expect(fitDots('Werk', 100, m)).toBe('Werk') })
  it('te lang: eindigt op ".." en past', () => {
    const r = fitDots('Lange categorienaam', 120, m)
    expect(r.endsWith('..')).toBe(true); expect(m(r)).toBeLessThanOrEqual(120); expect(r).toBe('Lange cate..')
  })
})

/* Briefing 12: tijdlijn van de afvinkanimatie (band, landing en pop). */
import { describe, it, expect } from 'vitest'
import { DM, bandDuration, landingFrames, totalDuration } from './today'

const scaleOf = (t: string | undefined) => { const m = /scale\(([\d.]+)\)/.exec(t ?? ''); return m ? parseFloat(m[1]) : 1 }

describe('afvinkanimatie (briefing 12)', () => {
  it('4 en 14. bandduur: 400 ms bij 1 tot 5 rijen, +20 per rij, hoogstens 600 ms', () => {
    expect([1, 2, 5].map(bandDuration)).toEqual([400, 400, 400])
    expect(bandDuration(6)).toBe(420)
    expect(bandDuration(10)).toBe(500)
    expect(bandDuration(15)).toBe(600)
    expect(bandDuration(40)).toBe(600)
  })
  it('7. totaal ongeveer 900 ms bij 1 tot 5 rijen en 1100 ms bij 15 of meer', () => {
    expect(totalDuration(1)).toBe(900); expect(totalDuration(5)).toBe(900); expect(totalDuration(15)).toBe(1100)
  })
  it('1 en 2. stoot binnen 150 ms, terugtrekken tot 500 ms', () => {
    expect(DM.STOOT).toBe(150); expect(DM.LEAVE).toBe(500)
  })
  it('6. landing: fade van 550 tot 850 ms; pop .92 → 1,05 → 1 en eindigt met de band', () => {
    expect(DM.LEAVE + DM.LAND_DELAY).toBe(550); expect(DM.LEAVE + DM.LAND_DELAY + DM.LAND).toBe(850)
    for (const d of [400, 600]) {
      const f = landingFrames(d, false)
      expect(scaleOf(f[0].transform as string)).toBe(0.92)
      expect(f[1].offset).toBeCloseTo((d - 200) / d)             // pop begint 200 ms voor het einde van de band
      expect(scaleOf(f[2].transform as string)).toBe(1.05)
      expect(f[f.length - 1]).toMatchObject({ offset: 1, transform: 'none' })
      for (const k of f) { const s = scaleOf(k.transform as string); expect(s).toBeGreaterThanOrEqual(0.92); expect(s).toBeLessThanOrEqual(1.05) }
    }
  })
  it('10. ongedaan maken: de 4 px gaat mee terug naar 0', () => {
    const f = landingFrames(400, true)
    expect(f[0].transform).toContain('translateY(4px)'); expect(f[f.length - 1].transform).toBe('none')
    expect(landingFrames(400, false)[0].transform).not.toContain('translateY')
  })
  it('11. minder beweging: alleen een fade van 200 ms', () => { expect(DM.REDUCED).toBe(200) })
})

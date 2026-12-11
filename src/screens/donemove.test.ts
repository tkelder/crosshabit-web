import { describe, it, expect } from 'vitest'
import { springFrames } from './today'

describe('veer voor het afvinken (5.9, 1.1)', () => {
  it('eindigt op 0 met een lichte overshoot', () => {
    const { xs, ms } = springFrames(60)
    expect(xs[0]).toBe(60)
    expect(xs[xs.length - 1]).toBe(0)
    const min = Math.min(...xs)
    expect(min).toBeLessThan(0)
    expect(min).toBeGreaterThan(-6)
    expect(ms).toBeGreaterThan(200)
    expect(ms).toBeLessThan(700)
  })
  it('afstand 0 beweegt niet', () => {
    expect(springFrames(0).xs.every(x => Math.abs(x) < 0.5)).toBe(true)
  })
})

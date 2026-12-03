import { describe, expect, it } from 'vitest'
import { parseIdentifiability } from '../../src/lib/derive/identifiability'

const p = (label: string | null, status: string | null = 'interior', lower: number | null = 0.01, upper: number | null = 1) =>
  parseIdentifiability({ label, status, lower, upper, boxLower: 1e-4, boxUpper: 10 })

describe('identifiability labels', () => {
  it('only "estimate (two-sided)" is an estimate', () => {
    expect(p('estimate (two-sided)')).toMatchObject({ kind: 'estimate (two-sided)', isEstimate: true, lowerEnd: 'limit', upperEnd: 'limit' })
    for (const l of ['upper limit only', 'lower limit only', 'not identifiable (flat)', 'not assessed', 'below resolvable rate (half-life > 3.0 h)', 'at optimizer bound (lower; not a design bound)', 'not identifiable: no data influence', 'something new'])
      expect(p(l).isEstimate, l).toBe(false)
  })
  it('keeps qualifiers', () => {
    expect(p('estimate (two-sided) (approximate: near-converged)')).toMatchObject({ kind: 'estimate (two-sided)', qualifiers: ['approximate: near-converged'], isEstimate: true })
    expect(p('not identifiable (flat) (approximate: near-converged)')).toMatchObject({ kind: 'not identifiable (flat)', qualifiers: ['approximate: near-converged'] })
  })
  it('a value set by the prior is not an estimate, whether the label or the status says so', () => {
    expect(p('estimate (two-sided); fitted value set by the prior')).toMatchObject({ kind: 'estimate (two-sided)', setByPrior: true, isEstimate: false })
    expect(p('estimate (two-sided)', 'interior; fitted value set by the prior')).toMatchObject({ setByPrior: true, isEstimate: false })
  })
  it('a flat side is not a limit: its stored end is the optimiser bound', () => {
    expect(p('upper limit only', 'interior', 1e-4, 0.5)).toMatchObject({ lowerEnd: 'none', upperEnd: 'limit' })
    expect(p('lower limit only', 'interior', 0.1, 10)).toMatchObject({ lowerEnd: 'limit', upperEnd: 'none' })
    expect(p('not identifiable (flat)', 'interior', 1e-4, 10)).toMatchObject({ lowerEnd: 'none', upperEnd: 'none' })
    // PhosKinTime's synthetic fixture leaves the flat end null: still "no limit", as the label says
    expect(p('upper limit only', 'fitted', null, 0.5)).toMatchObject({ lowerEnd: 'none', upperEnd: 'limit' })
  })
  it('a side that was not assessed is unknown, not unbounded', () => {
    expect(p('upper limit only (lower side not assessed)', 'interior', null, 0.5)).toMatchObject({ kind: 'upper limit only', lowerEnd: 'unknown', upperEnd: 'limit' })
    expect(p('lower limit only (upper side not assessed)', 'interior', 0.1, null)).toMatchObject({ lowerEnd: 'limit', upperEnd: 'unknown' })
    expect(p('not assessed', 'interior', null, null)).toMatchObject({ lowerEnd: 'unknown', upperEnd: 'unknown' })
  })
  it('for other labels reads the ends from the values: on the box bound is no limit, null is unknown', () => {
    expect(p('below resolvable rate (half-life > 3.0 h)', 'below_resolvable_rate', 1e-4, null)).toMatchObject({ kind: 'other', lowerEnd: 'none', upperEnd: 'unknown' })
    expect(p('below resolvable rate (half-life > 3.0 h)').qualifiers).toEqual([])
  })
  it('an absent label is "not recorded", which differs from "not assessed"', () => {
    expect(p(null, null, null, null)).toMatchObject({ kind: 'not recorded', isEstimate: false, lowerEnd: 'unknown', upperEnd: 'unknown' })
    expect(p('not assessed').kind).toBe('not assessed')
  })
})

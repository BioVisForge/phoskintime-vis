import { describe, expect, it } from 'vitest'
import { kinaseNote, kinaseRepresentation } from '../../src/lib/derive/kinase'

describe('kinase activity representation', () => {
  it('prefers what the RHS integrates', () => {
    expect(kinaseRepresentation(new Set(['rhs_pchip']))).toBe('rhs_pchip')
    expect(kinaseRepresentation(new Set(['export_linear', 'rhs_pchip']))).toBe('rhs_pchip')
    expect(kinaseRepresentation(new Set(['export_linear', 'rhs_step']))).toBe('rhs_step')
    expect(kinaseRepresentation(new Set(['export_linear']))).toBe('export_linear')
  })
  it('warns about N17 only for old bundles', () => {
    expect(kinaseNote('rhs_pchip', null)).not.toContain('N17')
    expect(kinaseNote('rhs_step', null)).toContain('N17')
    expect(kinaseNote('export_linear', 'not exported')).toContain('not exported')
  })
})

/**
 * Kinase contributions: W(site, kinase) × kinase_activity must be the site drive S of the run's own
 * SBML model. Reference: real runs of PhosKinTime's synthetic example, one per model family, with S
 * evaluated by libroadrunner (tests/reference/compute_drive_parity.py).
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { contributions, stack } from '../../src/lib/derive/contributions'

const ref = JSON.parse(readFileSync('tests/reference/drive_parity.json', 'utf8')) as Record<string, { sites: string[]; kinases: string[]; W: number[][]; times: number[]; drive: number[][]; S_roadrunner: number[][] }>

describe('kinase contributions equal the model’s site drive', () => {
  it('covers all four model families', () => {
    expect(Object.keys(ref).sort()).toEqual(['combinatorial', 'distributive', 'saturation', 'sequential'])
  })
  for (const [family, d] of Object.entries(ref)) {
    it(`${family}: summed contributions equal S from libroadrunner (rtol 1e-9)`, () => {
      const edges = d.sites.flatMap((site, i) => d.kinases.map((kinase, j) => ({ site, kinase, weight: d.W[i][j] })).filter((e) => e.weight !== 0))
      const activity = d.times.flatMap((time, t) => d.kinases.map((kinase, j) => ({ kinase, time, value: d.drive[t][j] })))
      const scale = Math.max(...d.S_roadrunner.flat().map(Math.abs))
      let compared = 0
      d.sites.forEach((site, i) => {
        const c = contributions(edges, activity, site)
        expect(c.total.map((p) => p.time)).toEqual(d.times)
        c.total.forEach((p, t) => {
          expect(Math.abs(p.value - d.S_roadrunner[t][i]) / scale).toBeLessThan(1e-9)
          compared++
        })
      })
      expect(compared).toBe(d.sites.length * d.times.length)
    })
  }
})

describe('stacking', () => {
  it('stacks positive parts upwards and negative parts downwards, without inventing values', () => {
    const rows = [
      { kinase: 'a', time: 0, value: 1 },
      { kinase: 'b', time: 0, value: -2 },
      { kinase: 'c', time: 0, value: 3 },
    ]
    expect(stack(rows).map((r) => [r.kinase, r.y1, r.y2])).toEqual([['a', 0, 1], ['b', 0, -2], ['c', 1, 4]])
  })
  it('gives no total where a contributing kinase has no value', () => {
    const c = contributions([{ site: 's', kinase: 'a', weight: 1 }, { site: 's', kinase: 'b', weight: 1 }], [{ kinase: 'a', time: 0, value: 1 }, { kinase: 'b', time: 0, value: NaN }], 's')
    expect(c.total).toEqual([])
    expect(c.missing).toBe(1)
  })
})

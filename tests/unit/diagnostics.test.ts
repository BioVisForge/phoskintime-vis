/** Multistart, residual, per-site, coverage and network derivations (items ported from kinopt-vis). */
import { describe, expect, it } from 'vitest'
import { LoadedBundle } from '../../src/lib/model/bundle'
import { BundleZipSource } from '../../src/lib/sources/zip'
import { startRows, parameterSpread } from '../../src/lib/derive/starts'
import { acf, normInv, pooledAcf, qq } from '../../src/lib/transforms/residuals'
import { siteFit, timeFit, coverage } from '../../src/lib/derive/sites'
import { edgesOf, kinaseLoad } from '../../src/lib/derive/network'
import { bestBounds } from '../../src/lib/derive/bounds'
import type { GofPoint } from '../../src/lib/derive/trajectories'
import { upstreamZip } from './helpers'

const upstream = () => LoadedBundle.open(new BundleZipSource('network.pkt.zip', upstreamZip()))
const pt = (state: string, time: number, obs: number, pred: number): GofPoint => ({ layer: 'protein', protein: 'G', psite: null, state, time, obs, pred, resid: pred - obs })

describe('multistart', () => {
  it('reads each start with its convergence status and KKT residual, ranked', async () => {
    const s = startRows(await (await upstream()).table('multistart'))
    expect(s.map((r) => [r.rank, r.start, r.status, r.selected])).toEqual([[1, 0, 'converged', true], [2, 1, 'converged', false], [3, 2, 'near converged', false]])
    expect(s[0].kkt).toBeCloseTo(1e-7)
  })
  it('gives the spread of every parameter across starts, relative to the best fit', async () => {
    const p = parameterSpread(await (await upstream()).table('parameters'))
    expect(p).toHaveLength(16)
    // the synthetic starts are the best fit times 1.00, 1.01, 1.02
    expect(p[0].ratios.map((r) => r.ratio.toFixed(2)).sort()).toEqual(['1.00', '1.01', '1.02'])
    expect(p[0].fold).toBeCloseTo(1.02)
  })
})

describe('residual diagnostics', () => {
  it('normal quantiles and Q-Q line', () => {
    expect(normInv(0.975)).toBeCloseTo(1.959963984540054, 12)
    const q = qq([3, 1, 2])
    expect(q.points.map((p) => p.sample)).toEqual([1, 2, 3])
    expect(q.line).toEqual({ slope: 1, intercept: 2 })
  })
  it('autocorrelation of one series, as statsmodels', () => {
    expect(acf([1, 2, 3, 4], 2).map((r) => +r.acf.toFixed(4))).toEqual([1, 0.25, -0.3])
  })
  it('pooled autocorrelation across series: residuals not demeaned, as PhosKinTime n_eff (N36)', () => {
    const r = pooledAcf([[1, 1, 1], [-2, -2]], 2)
    expect(r[0]).toMatchObject({ lag: 1, acf: (1 + 1 + 4) / 11, pairs: 3 })
    expect(r[1]).toMatchObject({ lag: 2, acf: 1 / 11, pairs: 1 })
  })
})

describe('per-site and per-time fit', () => {
  const points = [pt('a', 0, 1, 1.1), pt('a', 1, 2, 1.9), pt('b', 0, 1, 2), pt('b', 1, 2, 3)]
  it('sorts states by RMSE, with signed sum and R²', () => {
    const s = siteFit(points)
    expect(s.map((r) => r.state)).toEqual(['b', 'a'])
    expect(s[0]).toMatchObject({ n: 2, rmse: 1, signedSum: 2, bias: 1 })
    expect(s[1].r2).toBeCloseTo(1)
  })
  it('bias, variance and MAE per time', () => {
    const t = timeFit(points)
    expect(t.map((r) => r.time)).toEqual([0, 1])
    expect(t[0].bias).toBeCloseTo(0.55)
    expect(t[0].mae).toBeCloseTo(0.55)
    expect(t[0].variance).toBeCloseTo(0.2025)
  })
  it('data coverage counts missing observations, never as zero', async () => {
    const c = coverage(await (await upstream()).table('trajectories'))
    const site = c.states.find((s) => s.state === 'G001_S_10')!
    expect(site).toMatchObject({ times: 8, observed: 7, missing: 1 })
    expect(site.min).toBeGreaterThan(0)
    expect(c.cells.filter((x) => x.state === 'G001_S_10' && !x.observed)).toHaveLength(1)
  })
})

describe('kinase-site network', () => {
  it('edges and kinase load from the weight matrix', async () => {
    const b = await upstream()
    const edges = edgesOf(await b.array('matrix_W_site_kinase'), await b.table('matrix_labels'), 'matrix_W_site_kinase')
    expect(edges).toHaveLength(3)
    expect(edges[0]).toMatchObject({ site: 'G001_S_10', kinase: 'K01', weight: 1 })
    // the synthetic network: S_10 from K01; Y_20 and T_5 from K02
    expect(kinaseLoad(edges)).toEqual([{ kinase: 'K02', load: 2, breadth: 2 }, { kinase: 'K01', load: 1, breadth: 1 }])
  })
})

describe('parameter bounds', () => {
  it('come from the best-fit rows: per-start rows carry no bounds and must not overwrite them', async () => {
    const t = await (await upstream()).table('parameters')
    const b = bestBounds(t)
    expect(b.size).toBe(16)
    expect(b.get('A_i[G001]')).toEqual({ lo: 1e-4, hi: 10 })
  })
})

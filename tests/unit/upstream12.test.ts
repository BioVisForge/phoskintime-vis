/**
 * Bundles of schema 1.2 written by PhosKinTime (tests/fixtures/upstream-1.2/SOURCE.md): manifest fields, trajectory
 * roles, the dense table and conditions; and the rule that unknown manifest keys and unknown optional tables are
 * ignored, never a refusal.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { unzipSync } from 'fflate'
import { LoadedBundle } from '../../src/lib/model/bundle'
import { BundleZipSource } from '../../src/lib/sources/zip'
import { MemorySource } from '../../src/lib/sources/memory'
import { sha256Hex } from '../../src/lib/io/sha256'
import { folderFiles, upstreamZip } from './helpers'
import { gofPoints } from '../../src/lib/derive/trajectories'
import { withoutUnobserved } from '../../src/lib/derive/roles'
import { trajRows } from '../../src/lib/panels/common'
import { provenanceRows } from '../../src/lib/model/provenance'
import { commitLabel } from '../../src/lib/model/commit'
import { num, str } from '../../src/lib/transforms/table'

const DIR = resolve(__dirname, '../fixtures/upstream-1.2')
const zip = (n: string) => new BundleZipSource(`${n}.pkt.zip`, new Uint8Array(readFileSync(`${DIR}/${n}.pkt.zip`)))
const multi = () => new MemorySource('network_multicondition.pkt', folderFiles(`${DIR}/network_multicondition.pkt`, 'network_multicondition.pkt/'))
const open = (n: string) => LoadedBundle.open(n === 'network_multicondition' ? multi() : zip(n))

describe('bundles of schema 1.2 written by PhosKinTime', () => {
  for (const n of ['example', 'strict', 'prov', 'network', 'network_multicondition'])
    it(`${n}: opens against the vendored 1.2 contract, verifies, and every table decodes`, async () => {
      const b = await open(n)
      expect(b.contract).toBe('1.2')
      expect(b.meta.schemaVersion).toBe('1.2')
      expect(b.notices).toEqual([])
      expect(b.problems).toEqual([])
      expect(b.unlisted).toEqual([])
      expect(b.verifyState).toBe('verified')
      for (const f of b.meta.files) if (f.kind === 'table') expect((await b.tableAll(f.table!)).rows, f.table).toBe(f.rows)
      for (const f of b.meta.files) if (f.kind === 'array') await b.array(f.array!.name)
    })

  it('reads the 1.2 manifest fields', async () => {
    const [ex, st, pv] = await Promise.all(['example', 'strict', 'prov'].map(open))
    expect(ex.meta.inputStrictness).toBeNull()
    expect(st.meta.inputStrictness).toBe('strict')
    expect(ex.meta.portablePaths).toBe(true)
    expect(ex.meta.initialState).toEqual({ policy: 'data', maxPhoFrac: 0.3 })
    expect(ex.meta.provenance).toBeNull()
    expect(provenanceRows(pv.meta.provenance).map((r) => [r.label, r.value])).toEqual([
      ['Study', 'synthetic-example'],
      ['DOI', '10.0000/synthetic.example'],
      ['Licence', 'CC0-1.0'],
      ['Attribution', 'Synthetic example data written by phoskintime example; not a study.'],
      ['url', 'https://example.org/synthetic'],
    ])
    expect(ex.hasTable('trajectories_dense')).toBe(true)
  })

  it('leaves prescribed and unobserved rows out of every fit metric', async () => {
    const b = await open('example')
    const t = await b.table('trajectories')
    const states = new Set(gofPoints(t).map((p) => p.state))
    for (const s of ['T1_R', 'T1_P', 'T2_P', 'T2_R', 'T3_R']) expect(states.has(s), s).toBe(false)
    expect(states.has('A_S_1')).toBe(true)
    const R = str(t, 'role'), O = num(t, 'value_obs'), E = num(t, 'value_pred')
    const observed = Array.from({ length: t.rows }, (_, i) => i).filter((i) => R[i] === 'observed' && Number.isFinite(O[i]) && Number.isFinite(E[i]))
    expect(gofPoints(t).length).toBe(observed.length)
    // the pooled n of PhosKinTime's own metrics table: observed rows only
    const m = await b.table('metrics')
    const M = str(m, 'metric'), L = str(m, 'layer'), V = num(m, 'value')
    const nObs = V[M.findIndex((x, i) => x === 'n_obs' && L[i] === null)]
    expect(gofPoints(t).length).toBe(nObs)
    expect(withoutUnobserved(t).dropped).toEqual(['T1_P', 'T2_P', 'T2_R', 'T3_R'])
  })

  it('a prescribed row is a row of its own role, kept for drawing', async () => {
    const t = await (await open('example')).table('trajectories')
    const rows = trajRows(t, { best: true })
    expect(new Set(rows.filter((r) => r.role === 'prescribed').map((r) => r.state))).toEqual(new Set(['T1_R']))
    // the data the input follows is value_obs on its own rows (PhosKinTime f8afa34)
    expect(rows.filter((r) => r.state === 'T1_R' && r.obs !== null).length).toBe(9)
  })

  it('splits trajectories by condition: one condition at a time, never pooled', async () => {
    const b = await open('network_multicondition')
    expect(b.conditionIds).toEqual(['ctrl', 'egf', 'egf_inh'])
    expect(b.meta.conditions[2].perturbation).toBe('inhibit:K1@0.8')
    expect(b.condition).toBe('ctrl')
    const all = await b.tableAll('trajectories')
    const cond = async () => new Set(str(await b.table('trajectories'), 'condition'))
    expect(await cond()).toEqual(new Set(['ctrl']))
    expect((await b.table('trajectories')).rows).toBe(all.rows / 3)
    b.setCondition('egf_inh')
    expect(await cond()).toEqual(new Set(['egf_inh']))
    expect(b.setCondition('no-such-condition')).toBe('ctrl')
    // not split: the metrics table keeps its per-condition and pooled rows
    expect((await b.table('metrics')).rows).toBe(b.tableEntry('metrics')!.rows)
  })

  it('a bundle without conditions is not split', async () => {
    const b = await open('network')
    expect(b.conditionIds).toEqual([])
    expect(b.setCondition('egf')).toBeNull()
    expect((await b.table('trajectories')).rows).toBe(b.tableEntry('trajectories')!.rows)
  })

  it('a null producer.git_commit falls back to the code fingerprint', async () => {
    const b = await LoadedBundle.open(await edited((m) => {
      ;(m.producer as Record<string, unknown>).git_commit = null
      ;(m.producer as Record<string, unknown>).code_fingerprint = 'ab'.repeat(32)
    }, {}, network12()))
    expect(b.meta.gitCommit).toBeNull()
    expect(commitLabel(b.meta, true)).toBe('code abababa')
  })
})

/** A bundle (default: the upstream 1.1 one), unpacked, with its manifest changed by `edit` and extra files added. */
const network12 = () => new Uint8Array(readFileSync(`${DIR}/network.pkt.zip`))
async function edited(edit: (m: Record<string, unknown>) => void, extra: Record<string, Uint8Array> = {}, base: Uint8Array = upstreamZip()) {
  const files = unzipSync(base)
  const key = Object.keys(files).find((k) => k.endsWith('manifest.json'))!
  const root = key.slice(0, -'manifest.json'.length)
  const m = JSON.parse(new TextDecoder().decode(files[key]))
  edit(m)
  for (const [p, data] of Object.entries(extra)) files[root + p] = new Uint8Array(data)
  files[key] = new TextEncoder().encode(JSON.stringify(m))
  return new MemorySource('edited.pkt', files)
}

describe('unknown manifest keys and unknown optional tables are ignored', () => {
  it('opens with unknown keys at the top level and inside known objects', async () => {
    for (const base of [upstreamZip(), network12()]) {
      const b = await LoadedBundle.open(await edited((m) => {
        m.future_block = { anything: [1, 2, { nested: true }] }
        ;(m.producer as Record<string, unknown>).future_field = 'x'
        ;(m.files as Record<string, unknown>[])[0].future_field = 42
      }, {}, base))
      expect(b.problems).toEqual([])
      expect(b.verifyState).toBe('verified')
    }
  })

  it('opens with a table the contract does not know, listed and hashed, and still checks its hash', async () => {
    const bytes = unzipSync(upstreamZip())
    const metrics = Object.entries(bytes).find(([k]) => k.endsWith('tables/metrics.parquet'))![1]
    const add = (sha: string) => (m: Record<string, unknown>) => {
      const files = m.files as Record<string, unknown>[]
      const src = files.find((f) => f.table === 'metrics')!
      files.push({ ...src, path: 'tables/future_table.parquet', table: 'future_table', sha256: sha })
    }
    const sha = await sha256Hex(metrics.slice().buffer as ArrayBuffer)
    const b = await LoadedBundle.open(await edited(add(sha), { 'tables/future_table.parquet': metrics }))
    expect(b.problems).toEqual([])
    expect(b.hasTable('future_table')).toBe(true)
    // ignored is not unchecked: a wrong hash on the unknown table still refuses
    await expect(LoadedBundle.open(await edited(add('0'.repeat(64)), { 'tables/future_table.parquet': metrics }))).rejects.toThrow(/refused/)
  })

  it('opens with unknown extra columns in a known table entry', async () => {
    const b = await LoadedBundle.open(await edited((m) => {
      const t = (m.files as { table?: string; columns: unknown[] }[]).find((f) => f.table === 'trajectories')!
      t.columns.push({ name: 'future_column', dtype: 'string' })
    }))
    expect(b.problems).toEqual([])
  })
})

/**
 * Bundles of schema 1.3–1.7 written by PhosKinTime 0.7.2 (tests/fixtures/upstream-1.7/SOURCE.md): each opens against
 * its own vendored contract; the new manifest fields; kinase activity and steady state split by condition (1.5);
 * State series kept apart from the site marginal (1.4); a model without data; a study, a network stored by reference
 * and removed parameter groups (1.7).
 */
import { describe, expect, it } from 'vitest'
import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { LoadedBundle } from '../../src/lib/model/bundle'
import { BundleZipSource } from '../../src/lib/sources/zip'
import { MemorySource } from '../../src/lib/sources/memory'
import { folderFiles } from './helpers'
import { str } from '../../src/lib/transforms/table'
import { trajRows } from '../../src/lib/panels/common'
import { availability, UNFITTED } from '../../src/lib/panels/availability'
import { PANELS } from '../../src/lib/panels/registry'
import { networkByReference, networkReferencePath, parseNetworkReference, removedLines, studyHeader } from '../../src/lib/model/study'
import type { Table } from '../../src/lib/model/types'

const DIR = resolve(__dirname, '../fixtures/upstream-1.7')
const open = (n: string) => {
  const p = `${DIR}/${n}`
  return LoadedBundle.open(statSync(p).isDirectory() ? new MemorySource(n, folderFiles(p, `${n}/`)) : new BundleZipSource(n, new Uint8Array(readFileSync(p))))
}
const FIXTURES: [string, string][] = [
  ['unfitted.pkt', '1.3'],
  ['forms.pkt', '1.4'],
  ['conditions15.pkt.zip', '1.5'],
  ['conditions16.pkt.zip', '1.6'],
  ['study_reference.pkt.zip', '1.7'],
  ['study_removed.pkt.zip', '1.7'],
]

describe('bundles of schema 1.3–1.7 written by PhosKinTime 0.7.2', () => {
  for (const [n, v] of FIXTURES)
    it(`${n}: opens against the vendored ${v} contract, verifies, and every table decodes`, async () => {
      const b = await open(n)
      expect(b.meta.schemaVersion).toBe(v)
      expect(b.contract).toBe(v)
      expect(b.notices).toEqual([])
      expect(b.problems).toEqual([])
      expect(b.unlisted).toEqual([])
      expect(b.verifyState).toBe('verified')
      for (const f of b.meta.files) if (f.kind === 'table') expect((await b.tableAll(f.table!)).rows, f.table).toBe(f.rows)
      for (const f of b.meta.files) if (f.kind === 'array') await b.array(f.array!.name)
    })

  it('1.3: a model without data is marked, and its fit panels are not available', async () => {
    const b = await open('unfitted.pkt')
    expect(b.meta.fitted).toBe(false)
    expect(b.meta.observations).toBe(0)
    expect(b.meta.modelInputs.map((x) => [x.id, x.per, x.kind, x.role])).toEqual([['kinase_drive', 'kinase', 'expr', 'input']])
    expect(b.meta.files.filter((f) => f.kind === 'petab').length).toBeGreaterThan(0)
    const fit = PANELS.filter((p) => p.topic === 'fit' && (p.workflow === 'networkmodel' || p.workflow === 'any'))
    expect(fit.length).toBeGreaterThan(3)
    for (const p of fit) expect(availability(p, b), p.id).toEqual({ ok: false, reason: UNFITTED })
    // a fitted bundle keeps them
    const f = await open('conditions16.pkt.zip')
    expect(f.meta.fitted).toBe(true)
    expect(availability(PANELS.find((p) => p.id === 'nm-gof')!, f).ok).toBe(true)
  })

  it('1.3: value provenance counts, with placeholders', async () => {
    const b = await open('study_removed.pkt.zip')
    expect(b.meta.valueProvenance).toEqual({ fitted: 24, placeholder: 3 })
    expect(b.meta.observations).toBeGreaterThan(0)
  })

  it('1.4: the form set and State series count', async () => {
    const b = await open('forms.pkt')
    expect(b.meta.forms).toEqual({ sets: 'generated', count: 21, idScheme: 'F_<gene>_<code>' })
    expect(b.meta.statePatterns).toBe(0)
    expect(b.hasTable('forms')).toBe(true)
  })

  it('1.4: a State series is left out of the marginal view and kept apart in every row', async () => {
    const b = await open('conditions16.pkt.zip')
    b.setCondition('ctrl')
    const all = await b.tableAll('trajectories')
    // give the first two rows a State pattern (no fixture has one yet: PhosKinTime's example writes none)
    const sp = str(all, 'state_pattern').map((x, i) => (i < 2 ? '10' : x))
    const edited: Table = { ...all, columns: { ...all.columns, state_pattern: { ...all.columns.state_pattern, values: sp } } }
    ;(b as any).tables.clear()
    ;(b as any).tables.set('trajectories', Promise.resolve(edited))
    const view = await b.table('trajectories')
    const ctrl = str(edited, 'condition').filter((c) => c === 'ctrl').length
    const firstTwoCtrl = str(edited, 'condition').slice(0, 2).filter((c) => c === 'ctrl').length
    expect(view.rows).toBe(ctrl - firstTwoCtrl)
    expect(str(view, 'state_pattern').every((x) => x === null)).toBe(true)
    const rows = trajRows(edited)
    expect(rows.slice(0, 2).map((r) => r.statePattern)).toEqual(['10', '10'])
    expect(rows[2].statePattern).toBeNull()
  })

  for (const n of ['conditions15.pkt.zip', 'conditions16.pkt.zip'])
    it(`1.5: ${n}: kinase activity and steady state hold one condition at a time, never pooled`, async () => {
      const b = await open(n)
      expect(b.conditionIds).toEqual(['ctrl', 'inh'])
      for (const name of ['kinase_activity', 'steady_state', 'trajectories']) {
        const all = await b.tableAll(name)
        const seen: Record<string, number> = {}
        for (const c of ['ctrl', 'inh']) {
          b.setCondition(c)
          const t = await b.table(name)
          expect(new Set(str(t, 'condition')), `${name} ${c}`).toEqual(new Set([c]))
          seen[c] = t.rows
        }
        expect(seen.ctrl + seen.inh, name).toBe(all.rows)
      }
      expect(b.meta.initialState?.policy).toBe(n === 'conditions16.pkt.zip' ? 'per_layer' : 'steady_state_all')
    })

  it('1.7: the study, its network stored by reference and its build command', async () => {
    const b = await open('study_reference.pkt.zip')
    expect(b.meta.study).toMatchObject({ name: 's', label: 'network', mechanism: 'mechanism.toml', data: 'data.xlsx', network: 'network', networkStorage: 'reference' })
    expect(Object.keys(b.meta.study!.filesSha256)).toContain('network/edges.parquet')
    expect(studyHeader(b.meta)).toBe('Study: s (network)')
    expect(networkByReference(b.meta)).toBe(true)
    // the study's copy holds no edge tables; CONTRACTS.md §7 also leaves out the engine's copies of the edges, but
    // PhosKinTime b36e72a still writes provenance/inputs/00_kinase_net.csv and 01_tf_net.csv (ECOSYSTEM_LOG CONFLICT 4)
    for (const x of b.meta.files.filter((f) => f.path.startsWith('provenance/study/')))
      expect(x.path, x.path).not.toMatch(/network\/(edges|nodes)\.|inputs\/(kinase_net|tf_net|tf_signs)\.csv/)
    const path = networkReferencePath(b.meta)
    expect(path).toBe('provenance/study/folder/network/network_reference.json')
    const ref = parseNetworkReference(await b.text(path!))
    expect(ref.format).toBe('phoskintime-network-reference/1')
    expect(ref.build).toMatch(/python -c pass$/)
    expect(Object.keys(ref.files)).toEqual(expect.arrayContaining(['edges.parquet', 'manifest.json']))
  })

  it('1.7: removed parameter groups (no effect) are listed and not estimated', async () => {
    const b = await open('study_removed.pkt.zip')
    expect(b.meta.study).toMatchObject({ label: 'no network', network: null, networkStorage: null })
    expect(networkByReference(b.meta)).toBe(false)
    expect(removedLines(b.meta)).toEqual(['Removed (no effect): c_k — no kinase', 'Removed (no effect): tf_scale — no TF edge'])
    const params = str(await b.tableAll('parameters'), 'name')
    for (const g of ['c_k', 'tf_scale']) expect(params.some((p) => p === g || p?.startsWith(`${g}[`)), g).toBe(false)
  })

  it('a bundle without the 1.3–1.7 fields reads them as absent, not as errors', async () => {
    const b = await open('conditions15.pkt.zip')
    expect(b.meta.study).toBeNull()
    expect(b.meta.removedParameters).toEqual([])
    expect(b.meta.latentTfs).toBeNull()
    expect(b.meta.forms).toBeNull()
  })
})

describe('1.7 latent TFs (record of PhosKinTime tests/test_latent_tf.py at b36e72a)', () => {
  it('a manifest with latent_tfs is valid 1.7, and each TF is labelled "unobserved (latent)"', async () => {
    const { applyContract } = await import('../../src/lib/contracts/index')
    const { unzipSync } = await import('fflate')
    const { latentLabel } = await import('../../src/lib/model/study')
    const z = unzipSync(new Uint8Array(readFileSync(`${DIR}/study_removed.pkt.zip`)))
    const m = JSON.parse(new TextDecoder().decode(z['run.pkt/manifest.json']))
    m.latent_tfs = JSON.parse(readFileSync(`${DIR}/latent_tfs.json`, 'utf8'))
    const r = applyContract(m)
    expect(r.contract).toBe('1.7')
    expect(r.meta.latentTfs).toEqual({ label: 'unobserved (latent)', sharedAcrossConditions: false, tfs: [{ tf: 'T', targets: ['A'], knots: 3 }] })
    expect(latentLabel(r.meta, 'T')).toBe('unobserved (latent)')
    expect(latentLabel(r.meta, 'A')).toBeNull()
  })
})

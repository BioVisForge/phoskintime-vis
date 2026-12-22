import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { applyContract, ContractError } from '../../src/lib/contracts/index'
import { FIX, haveFixtures, upstreamZip } from './helpers'
import { LoadedBundle } from '../../src/lib/model/bundle'
import { BundleZipSource } from '../../src/lib/sources/zip'

const load = (n: string) => JSON.parse(readFileSync(join(FIX, `${n}.pkt/manifest.json`), 'utf8'))

describe.skipIf(!haveFixtures)('contracts and adapters', () => {
  it('validates a 1.0 network bundle against the published contract', () => {
    const r = applyContract(load('network'))
    expect(r.contract).toBe('1.0')
    expect(r.draft).toBe(false)
    expect(r.notices).toEqual([])
    expect(r.meta.workflows).toEqual(['networkmodel'])
    expect(r.meta.parameters.length).toBe(200)
    expect(r.meta.knownIssuesOpen?.map((k) => k.id)).toContain('N17')
    expect(r.meta.layers.find((l) => l.id === 'rna')?.foldChangeBaseline?.time).toBe(4)
  })
  it('refuses an unsupported major with a clear message', () => {
    try {
      applyContract(load('future-major'))
      expect.fail('should throw')
    } catch (e) {
      expect(e).toBeInstanceOf(ContractError)
      expect((e as ContractError).kind).toBe('unsupported-version')
      expect((e as Error).message).toMatch(/This bundle uses schema 2\.0, a major version this viewer cannot read\. Update phoskintime-vis\..*major version\(s\) 1/)
    }
  })
  it('validates a 1.1 bundle against the published 1.1 contract and keeps the producer DOI', () => {
    const r = applyContract(load('network-v11'))
    expect(r.contract).toBe('1.1')
    expect(r.draft).toBe(false)
    expect(r.notices).toEqual([])
    expect(r.meta.doi).toBe('10.5281/zenodo.15334702')
  })
  it('keeps the frozen draft for legacy protwise bundles only, and says so', () => {
    const r = applyContract(load('small-protwise'))
    expect(r.contract).toBe('1.0-draft')
    expect(r.draft).toBe(true)
    expect(r.notices.join(' ')).toMatch(/protwise.*draft.*never published/)
  })
  it('does not fall back to the draft for protwise claiming 1.1', () => {
    const m = load('small-protwise')
    m.bundle_schema = '1.1'
    expect(() => applyContract(m)).toThrow(/does not match bundle schema 1\.1/)
  })
  it('checks a newer minor against the newest contract, with a notice', () => {
    // a bundle written by PhosKinTime 0.7.2 (schema 1.4), relabelled as a minor this viewer does not know
    const m = JSON.parse(readFileSync(resolve(__dirname, '../fixtures/upstream-1.7/forms.pkt/manifest.json'), 'utf8'))
    m.bundle_schema = '1.9'
    const r = applyContract(m)
    expect(r.contract).toBe('1.7')
    expect(r.meta.schemaVersion).toBe('1.9')
    expect(r.notices).toContain('This bundle uses schema 1.9; this viewer knows up to 1.7. It is shown with the 1.7 contract: fields added after 1.7 are not shown.')
  })
  it('rejects invalid manifests with details', () => {
    const m = load('network')
    delete m.producer
    m.files[0].sha256 = 'nothex'
    try {
      applyContract(m)
      expect.fail('should throw')
    } catch (e) {
      expect((e as ContractError).kind).toBe('invalid-manifest')
      expect((e as ContractError).details.join('\n')).toMatch(/producer/)
      expect((e as ContractError).details.join('\n')).toMatch(/files\/0\/sha256/)
    }
  })
  it('distinguishes absent known_issues_open from an empty list', () => {
    const m = load('small-protwise')
    delete m.known_issues_open
    expect(applyContract(m).meta.knownIssuesOpen).toBeNull()
    m.known_issues_open = []
    expect(applyContract(m).meta.knownIssuesOpen).toEqual([])
  })
  it('rejects a missing or malformed bundle_schema', () => {
    expect(() => applyContract({})).toThrow(/bundle_schema/)
    expect(() => applyContract({ bundle_schema: 'one' })).toThrow(/bundle_schema/)
  })
})

describe('a bundle written by PhosKinTime', () => {
  it('opens against the published contract, verifies, and every table decodes', async () => {
    const b = await LoadedBundle.open(new BundleZipSource('network.pkt.zip', upstreamZip()))
    expect(b.contract).toBe('1.1')
    expect(b.draft).toBe(false)
    expect(b.notices).toEqual([])
    expect(b.problems).toEqual([])
    expect(b.unlisted).toEqual([])
    for (const f of b.meta.files) if (f.kind === 'table') expect((await b.table(f.table!)).rows, f.table).toBe(f.rows)
    for (const f of b.meta.files) if (f.kind === 'array') await b.array(f.array!.name)
    expect(b.missingReason('perturbations')).toMatch(/experiment bundles/)
  })
})

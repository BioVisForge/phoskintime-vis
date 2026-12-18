/**
 * Bundles written by PhosKinTime develop before v0.7.1 (schema 1.2, not yet frozen; see
 * tests/fixtures/upstream-0.7.1-dev/SOURCE.md), and the rule that unknown manifest keys and unknown
 * optional tables are ignored, never a refusal.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { unzipSync } from 'fflate'
import { LoadedBundle } from '../../src/lib/model/bundle'
import { BundleZipSource } from '../../src/lib/sources/zip'
import { MemorySource } from '../../src/lib/sources/memory'
import { sha256Hex } from '../../src/lib/io/sha256'
import { upstreamZip } from './helpers'

const DEV = resolve(__dirname, '../fixtures/upstream-0.7.1-dev')
const devZip = (n: string) => new BundleZipSource(`${n}.pkt.zip`, new Uint8Array(readFileSync(`${DEV}/${n}.pkt.zip`)))

describe('bundles written by PhosKinTime 0.7.1 (develop, schema 1.2 before its freeze)', () => {
  for (const n of ['example', 'strict', 'prov'])
    it(`${n}: opens, verifies, and every table decodes`, async () => {
      const b = await LoadedBundle.open(devZip(n))
      expect(b.meta.schemaVersion).toBe('1.2')
      expect(b.problems).toEqual([])
      expect(b.unlisted).toEqual([])
      expect(b.verifyState).toBe('verified')
      for (const f of b.meta.files) if (f.kind === 'table') expect((await b.table(f.table!)).rows, f.table).toBe(f.rows)
      for (const f of b.meta.files) if (f.kind === 'array') await b.array(f.array!.name)
    })
})

/** The upstream 1.1 bundle, unpacked, with its manifest changed by `edit` (and extra files added). */
async function edited(edit: (m: Record<string, unknown>) => void, extra: Record<string, Uint8Array> = {}) {
  const files = unzipSync(upstreamZip())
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
    for (const schema of ['1.1', '1.2']) {
      const b = await LoadedBundle.open(await edited((m) => {
        m.bundle_schema = schema
        m.future_block = { anything: [1, 2, { nested: true }] }
        ;(m.producer as Record<string, unknown>).future_field = 'x'
        ;(m.files as Record<string, unknown>[])[0].future_field = 42
      }))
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

/** The full contract check on open: what `phoskintime bundle verify` checks, refused unless forced. */
import { describe, expect, it } from 'vitest'
import { BundleRefused, LoadedBundle } from '../../src/lib/model/bundle'
import { checkParquetSchema, tableSpec } from '../../src/lib/contracts/tables'
import { BundleZipSource } from '../../src/lib/sources/zip'
import { MemorySource } from '../../src/lib/sources/memory'
import { upstreamZip } from './helpers'

const upstream = () => new BundleZipSource('network.pkt.zip', upstreamZip())

/** The upstream bundle with its manifest or files changed. */
async function altered(change: (manifest: any, files: Record<string, Uint8Array>) => void) {
  const src = upstream()
  const files: Record<string, Uint8Array> = {}
  for (const p of src.list()) files[p] = new Uint8Array(await src.read(p))
  const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json']))
  change(manifest, files)
  files['manifest.json'] = new TextEncoder().encode(JSON.stringify(manifest))
  return new MemorySource('altered', files)
}

const refusal = async (change: Parameters<typeof altered>[0]) => {
  const e = await LoadedBundle.open(await altered(change)).then(() => null, (x) => x)
  expect(e).toBeInstanceOf(BundleRefused)
  return (e as BundleRefused).problems
}
const entry = (m: any, table: string) => m.files.find((f: any) => f.table === table)

describe('contract check on open', () => {
  it('passes a bundle written by PhosKinTime without problems or warnings', async () => {
    const b = await LoadedBundle.open(upstream())
    expect(b.problems).toEqual([])
    expect(b.warnings).toEqual([])
    expect(b.verifyState).toBe('verified')
    expect(b.checks).toHaveLength(b.meta.files.length)
  })
  it('refuses a changed file and names it; opening unverified keeps the problems', async () => {
    const change = (_: any, f: Record<string, Uint8Array>) => {
      const d = f['provenance/command.txt'].slice()
      d[0] ^= 1
      f['provenance/command.txt'] = d
    }
    expect(await refusal(change)).toMatchObject([{ kind: 'sha256', path: 'provenance/command.txt' }])
    const b = await LoadedBundle.open(await altered(change), { unverified: true })
    expect(b.verifyState).toBe('unverified')
    expect(b.problems).toHaveLength(1)
  })
  it('refuses a wrong size, an absent file and a column or dtype the manifest gets wrong', async () => {
    expect(await refusal((m) => { m.files[0].bytes += 1 })).toMatchObject([{ kind: 'size' }])
    expect(await refusal((_, f) => { delete f['tables/metrics.parquet'] })).toMatchObject([{ kind: 'absent', path: 'tables/metrics.parquet' }])
    expect(await refusal((m) => { entry(m, 'trajectories').columns.find((c: any) => c.name === 'time').dtype = 'int64' })).toMatchObject([{ kind: 'dtype' }])
    expect(await refusal((m) => { const e = entry(m, 'metrics'); e.columns = e.columns.filter((c: any) => c.name !== 'value') })).toMatchObject([{ kind: 'columns' }])
  })
  it('refuses a contract table that is absent without a reason', async () => {
    expect(await refusal((m) => { m.missing = m.missing.filter((x: any) => x.artifact !== 'pareto') })).toMatchObject([{ kind: 'undeclared', path: 'tables/pareto.parquet' }])
  })
  it('refuses a parameter or state order that does not match its hash', async () => {
    expect(await refusal((m) => { m.parameter_order_sha256 = '0'.repeat(64) })).toMatchObject([{ kind: 'order', path: 'tables/parameters.parquet' }])
    expect(await refusal((m) => { m.state_order_sha256 = '0'.repeat(64) })).toMatchObject([{ kind: 'order', path: 'tables/state_index.parquet' }])
  })
  it('warns about a file the manifest does not list', async () => {
    const b = await LoadedBundle.open(await altered((_, f) => { f['tables/extra.parquet'] = new Uint8Array([1]) }))
    expect(b.warnings.join(' ')).toMatch(/not listed.*tables\/extra\.parquet/)
  })
  it('finds nulls in a column that is not nullable from the Parquet statistics', () => {
    const spec = tableSpec('1.1', 'metrics')!
    const schema = [{ name: 'schema', num_children: 5 }, ...['workflow', 'scenario', 'layer', 'protein', 'metric'].map((name) => ({ name, type: 'BYTE_ARRAY', logical_type: { type: 'STRING' } })), { name: 'value', type: 'DOUBLE' }]
    const meta = { schema, row_groups: [{ columns: [{ meta_data: { path_in_schema: ['metric'], statistics: { null_count: 2n } } }] }] }
    expect(checkParquetSchema(meta, { path: 'tables/metrics.parquet' } as any, spec)).toMatchObject([{ kind: 'nullability' }])
  })
})

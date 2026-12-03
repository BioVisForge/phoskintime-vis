import { applyContract, ContractError } from '../contracts/index'
import { parseNpy } from '../io/npy'
import { decodeTable } from '../workers/client'
import type { DataSource } from '../sources/types'
import { enqueueRender } from '../ui/renderQueue'
import { inspectBundle, type Inspection } from './check'
import type { BundleMeta, FileCheck, FileEntry, NpyArray, Problem, Table, VerifyState } from './types'

/** The bundle fails its checks: refused unless the caller opens it unverified. */
export class BundleRefused extends Error {
  constructor(readonly label: string, readonly problems: Problem[]) {
    super(`${label} was refused: ${problems.length} integrity problem${problems.length === 1 ? '' : 's'}.`)
  }
}

/** An opened bundle: validated manifest, adapted metadata, checked files, lazy table/array access. */
export class LoadedBundle {
  private tables = new Map<string, Promise<Table>>()
  private arrays = new Map<string, Promise<NpyArray>>()
  readonly verifyState: VerifyState
  readonly checks: FileCheck[]
  readonly problems: Problem[]
  readonly warnings: string[]
  /** Files present in the source but not listed in the manifest. */
  readonly unlisted: string[]

  constructor(
    readonly source: DataSource,
    readonly meta: BundleMeta,
    readonly contract: string,
    readonly draft: boolean,
    readonly notices: string[],
    inspection: Inspection,
  ) {
    const listed = new Set(meta.files.map((f) => f.path).concat('manifest.json'))
    this.unlisted = source.list().filter((p) => !listed.has(p))
    this.checks = inspection.checks
    this.problems = inspection.problems
    this.warnings = inspection.warnings
    this.verifyState = inspection.problems.length ? 'unverified' : 'verified'
  }

  /** Check and open. Problems throw BundleRefused unless `unverified`; manifest and version errors always refuse. */
  static async open(source: DataSource, opts: { unverified?: boolean; onProgress?: (done: number, total: number) => void } = {}): Promise<LoadedBundle> {
    let manifest: unknown
    try {
      manifest = JSON.parse(new TextDecoder().decode(await source.read('manifest.json')))
    } catch (e) {
      throw new ContractError(`manifest.json could not be read: ${(e as Error).message}`, 'unreadable')
    }
    const r = applyContract(manifest)
    const inspection = await inspectBundle(source, r.meta, r.contract, r.draft, opts.onProgress)
    if (inspection.problems.length && !opts.unverified) throw new BundleRefused(source.label, inspection.problems)
    return new LoadedBundle(source, r.meta, r.contract, r.draft, r.notices, inspection)
  }

  get label(): string {
    return this.source.label
  }

  tableEntry(name: string): FileEntry | undefined {
    return this.meta.files.find((f) => f.kind === 'table' && f.table === name)
  }

  hasTable(name: string, columns: string[] = []): boolean {
    const e = this.tableEntry(name)
    if (!e) return false
    const have = new Set((e.columns ?? []).map((c) => c.name))
    return columns.every((c) => have.has(c))
  }

  arrayEntry(name: string): FileEntry | undefined {
    return this.meta.files.find((f) => f.kind === 'array' && f.array?.name === name)
  }

  /** Reason from the manifest's missing/skipped lists, if any, for an artifact. */
  missingReason(artifact: string): string | null {
    const m = [...this.meta.missing, ...this.meta.skipped].find((x) => x.artifact === artifact || x.artifact.startsWith(artifact + ':'))
    return m ? m.reason : null
  }

  /**
   * Decoded table (cached). In the browser each caller is resolved in its own frame (render
   * queue), so panels waiting on the same table render one after another instead of in one
   * long synchronous update.
   */
  table(name: string): Promise<Table> {
    const p = this.tableRaw(name)
    if (typeof window === 'undefined') return p
    return p.then((t) => new Promise<Table>((res) => enqueueRender(() => res(t))))
  }

  /**
   * Start decoding a table in the worker without waiting for it (most panels read
   * `trajectories`; decoding it while the user looks at the overview makes the first panel
   * they open faster). Errors surface when a panel asks for the table.
   */
  prefetch(name: string): void {
    if (this.tableEntry(name)) this.tableRaw(name).catch(() => {})
  }

  private tableRaw(name: string): Promise<Table> {
    let p = this.tables.get(name)
    if (!p) {
      const e = this.tableEntry(name)
      if (!e) return Promise.reject(new Error(`table ${name} is not in this bundle`))
      p = this.source.read(e.path).then((buf) => decodeTable(buf, name, e.path, e))
      this.tables.set(name, p)
    }
    return p
  }

  array(name: string): Promise<NpyArray> {
    let p = this.arrays.get(name)
    if (!p) {
      const e = this.arrayEntry(name)
      if (!e) return Promise.reject(new Error(`array ${name} is not in this bundle`))
      p = this.source.read(e.path).then(parseNpy)
      this.arrays.set(name, p)
    }
    return p
  }

  async text(path: string): Promise<string> {
    return new TextDecoder().decode(await this.source.read(path))
  }
}

/**
 * The app's internal data model. Panels see only these types, never the raw manifest of a
 * specific bundle_schema version: version adapters (src/lib/contracts/adapters) map each
 * supported schema version onto this model.
 */

export type ColumnValues = Float64Array | (string | null)[] | (boolean | null)[]

/** A decoded table, column-oriented. Numeric nulls are NaN in `values` and false in `valid`. */
export interface Column {
  name: string
  dtype: 'float64' | 'float32' | 'int64' | 'int32' | 'string' | 'bool'
  unit: string | null
  values: ColumnValues
  /** For numeric columns: valid[i] === 0 means the value is null (a gap, never zero). */
  valid?: Uint8Array
}

export interface Table {
  name: string
  path: string
  rows: number
  columns: Record<string, Column>
}

export interface NpyArray {
  dtype: string
  shape: number[]
  fortranOrder: boolean
  data: Float64Array | Float32Array | Int32Array | BigInt64Array | Uint8Array
}

export interface FileEntry {
  path: string
  sha256: string
  bytes: number
  kind: 'provenance' | 'table' | 'array' | 'resim'
  table?: string
  rows?: number
  columns?: { name: string; dtype: Column['dtype']; unit: string | null; nullable: boolean }[]
  array?: { name: string; dtype?: string; shape?: number[]; axes?: string[]; unit?: string | null }
  passthrough?: { sourcePath: string; sheet: string | null }
}

export interface ParameterMeta {
  name: string
  label: string | null
  group: string | null
  unit: string | null
  description: string | null
}

export interface LayerMeta {
  id: string
  label: string | null
  unit: string | null
  foldChangeBaseline: { time: number; method: string | null; note: string | null } | null
}

export interface KnownIssue {
  id: string
  severity: string | null
  status: string | null
  title: string | null
  text: string | null
}

export interface Reasoned {
  artifact: string
  reason: string
  workflow: string | null
}

export interface BundleMeta {
  schemaVersion: string
  adapter: string
  bundleId: string
  createdUtc: string
  phoskintimeVersion: string
  /** null since 1.2 when the code did not run from a PhosKinTime checkout (see codeFingerprint) */
  gitCommit: string | null
  codeFingerprint: string | null
  gitBranch: string | null
  repository: string | null
  /** PhosKinTime's DOI as the producer recorded it. */
  doi: string | null
  workflows: string[]
  modelId: string
  modelVariant: string | null
  configSha256: string
  parameterOrderSha256: string
  stateOrderSha256: string
  /** `path`: the copy in the bundle, when the producer copied the input */
  inputs: { name: string; sha256: string; bytes: number | null; path: string | null }[]
  files: FileEntry[]
  layers: LayerMeta[]
  parameters: ParameterMeta[]
  parameterGroups: { id: string; label: string | null; unit: string | null }[]
  missing: Reasoned[]
  skipped: Reasoned[]
  warnings: { code: string | null; message: string; issue: string | null }[]
  /** null when the manifest has no known_issues_open field (different from "none open"). */
  knownIssuesOpen: KnownIssue[] | null
  knownIssuesSource: { path: string | null; commit: string | null } | null
  /** Since 1.2: the run config's [provenance] table, as written (never interpreted, never fetched). */
  provenance: Record<string, unknown> | null
  /** Since 1.2: paths in the provenance copies were rewritten relative to the project folder. */
  portablePaths: boolean
  /** Since 1.2: "strict" | "lenient"; null = legacy (no strictness recorded). */
  inputStrictness: string | null
  /** Since 1.2: the initial state policy and the starting phosphorylated fraction. */
  initialState: { policy: string | null; maxPhoFrac: number | null } | null
  /** Since 1.2: the experimental conditions in table order; empty = one implicit condition. */
  conditions: ConditionMeta[]
}

export interface ConditionMeta {
  id: string
  stimulus: string | null
  perturbation: string | null
  dose: number | null
  description: string | null
}

export type VerifyState = 'verified' | 'unverified'

/** Why a bundle fails its integrity or contract check. */
export interface Problem {
  kind: 'absent' | 'sha256' | 'size' | 'columns' | 'dtype' | 'nullability' | 'undeclared' | 'order'
  path: string
  message: string
}

export interface FileCheck {
  path: string
  expected: string
  actual: string | null
  ok: boolean
  error?: string
}

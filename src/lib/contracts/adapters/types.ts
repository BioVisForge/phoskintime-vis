import type { BundleMeta } from '../../model/types'

export interface ContractChoice {
  /** Directory under contracts/phoskintime/ whose schema validates the manifest. */
  contract: string
  /** True for a phoskintime-vis DRAFT rather than a schema PhosKinTime published. */
  draft: boolean
  notice: string | null
}

/**
 * A version adapter maps one upstream bundle_schema major version onto the internal model.
 * A new upstream major means a new adapter file, registered in adapters/index.ts; panels and
 * the model do not change.
 */
export interface VersionAdapter {
  id: string
  major: number
  /** Highest minor this adapter was written against. Newer minors load with a warning. */
  maxKnownMinor: number
  /** Which vendored contract validates this manifest of this major. */
  contractFor(manifest: Record<string, any>, minor: number): ContractChoice
  toMeta(manifest: Record<string, any>): BundleMeta
}

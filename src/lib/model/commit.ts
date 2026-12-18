import type { BundleMeta } from './types'

/**
 * The producer's commit, or (schema 1.2, code not run from a checkout) its code fingerprint, marked as such.
 * `short` gives 7 hex digits of either.
 */
export function commitLabel(m: Pick<BundleMeta, 'gitCommit' | 'codeFingerprint'>, short = false): string {
  if (m.gitCommit) return short ? m.gitCommit.slice(0, 7) : m.gitCommit
  if (m.codeFingerprint) return `code ${short ? m.codeFingerprint.slice(0, 7) : m.codeFingerprint}`
  return 'unknown commit'
}

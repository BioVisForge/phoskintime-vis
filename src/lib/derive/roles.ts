/** Trajectory roles (bundle schema 1.2): observed, prescribed (a model input), unobserved (no data in its condition). */
import type { Table } from '../model/types'
import { has, selectRows, str, where } from '../transforms/table'

/**
 * The table without its unobserved rows, and the states left out (sorted). Tables without roles are kept whole, and
 * so is the table of a model without data (schema 1.3, fitted = false): every row there is unobserved, and every
 * line is the simulation the bundle is for.
 */
export function withoutUnobserved(t: Table, opts: { fitted?: boolean | null } = {}): { table: Table; dropped: string[] } {
  if (!has(t, 'role') || opts.fitted === false) return { table: t, dropped: [] }
  const R = str(t, 'role'), S = str(t, 'state')
  const dropped = new Set<string>()
  const keep = where(t, (i) => {
    if (R[i] !== 'unobserved') return true
    dropped.add(S[i]!)
    return false
  })
  return { table: dropped.size ? selectRows(t, keep) : t, dropped: [...dropped].sort() }
}

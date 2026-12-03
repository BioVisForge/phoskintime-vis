/** Optimiser bounds per parameter, from the best-fit rows: other samples (multistart) carry none. */
import type { Table } from '../model/types'
import { num, str } from '../transforms/table'
import { bestRows } from './trajectories'

export function bestBounds(t: Table): Map<string, { lo: number; hi: number }> {
  const N = str(t, 'name'), LO = num(t, 'lower'), HI = num(t, 'upper')
  return new Map(Array.from(bestRows(t), (i) => [N[i]!, { lo: LO[i], hi: HI[i] }]))
}

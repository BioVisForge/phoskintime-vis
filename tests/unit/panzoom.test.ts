/** Every plot that draws dots can be panned and zoomed (docs/pan-zoom.md): checked in the sources. */
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : n.endsWith('.svelte') ? [join(dir, n)] : []))

describe('pan and zoom', () => {
  it('is switched on for every <Plot> that contains dots (box plots draw their outliers as dots)', () => {
    const without: string[] = []
    let withDots = 0
    for (const f of files('src/lib').filter((f) => !f.includes('lib/plot/'))) {
      const s = readFileSync(f, 'utf8')
      for (const m of s.matchAll(/<Plot\b[\s\S]*?<\/Plot>/g)) {
        if (!/<(Dot|RegressionY|BoxY)\b/.test(m[0])) continue
        withDots++
        if (!/\szoom[=\s]/.test(m[0].split('\n')[0])) without.push(`${f}:${s.slice(0, m.index).split('\n').length}`)
      }
    }
    expect(withDots).toBeGreaterThan(30)
    expect(without).toEqual([])
  })
})

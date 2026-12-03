import { describe, expect, it } from 'vitest'
import { checkLayout, layoutFigure, niceTicks, sciExponent } from '../../src/lib/tikz/paper/layout'
import { abbreviate, texPaper } from '../../src/lib/tikz/paper/labels'
import { fontsFor, normalisePaper, parseSettingsComment, resolveSettings, settingsComment, TARGETS, type Target } from '../../src/lib/tikz/paper/settings'
import { stopsFor, rgb } from '../../src/lib/tikz/paper/colormaps'
import { chooseRaster, PAPER_MAX_POINTS } from '../../src/lib/tikz/paper/emit'
import { inlineData } from '../../src/lib/tikz/zip'
import type { AxisModel, CellModel, FigureModel } from '../../src/lib/tikz/paper/model'
import { PANELS } from '../../src/lib/panels/registry'

const axis = (a: Partial<AxisModel>): AxisModel => ({ kind: 'linear', domain: [0, 10], label: 'Value (a.u.)', ...a })
const cell = (c: Partial<CellModel> = {}): CellModel => ({ plot: 0, title: '', x: axis({}), y: axis({}), screenAspect: 0.6, square: false, grid: true, annotations: [], shapes: [], ...c })
const model = (cells: CellModel[], extra: Partial<FigureModel> = {}): FigureModel => ({ title: 'A figure with a fairly long title that has to wrap on one column', cells, legend: [], symbols: new Set(['c_k']), captionNotes: [], ...extra })
const cats = (n: number, p: string) => Array.from({ length: n }, (_, i) => `${p}_${String(i).padStart(3, '0')}_S${i}`)
const band = (categories: string[], label = 'Site'): AxisModel => ({ kind: 'band', domain: [-0.5, categories.length - 0.5], categories, label })

const CASES: Record<string, FigureModel> = {
  simple: model([cell()]),
  'long time axis': model([cell({ x: axis({ kind: 'symlog', domain: [0, 960], ticks: [0, 1, 2, 4, 8, 16, 30, 60, 120, 240, 480, 960], label: 'Time (min), symlog' }) })]),
  'many categories': model([cell({ x: band(cats(60, 'KIN'), 'Kinase'), y: band(cats(200, 'PROT')) })]),
  'six facets with a legend': model(Array.from({ length: 6 }, (_, i) => cell({ title: `Facet number ${i}`, x: axis({ domain: [0, 120000] }), y: axis({ domain: [0, 0.00042], label: 'A rather long axis title that needs wrapping' }) })), {
    legend: Array.from({ length: 12 }, (_, i) => ({ label: `series with a name ${i}`, color: '#0072B2', kind: 'line' as const, index: i })),
  }),
  // small multiples whose first and last ticks sit on the frame: neighbours must not collide
  'facets with ticks at the edges': model(Array.from({ length: 6 }, (_, i) => cell({ title: `g${i}`, x: axis({ domain: [0.01, 0.03], label: 'value' }) }))),
  'log facets': model(Array.from({ length: 6 }, (_, i) => cell({ title: `p${i}`, x: axis({ kind: 'log', domain: [1e-4, 10], label: 'grid value' }) }))),
  'log and heatmap values': model([cell({ x: band(['a', 'b', 'c'], 'x'), y: band(['p', 'q'], 'y'), color: { domain: [-1, 1], diverging: true, label: 'r', at: () => '#000000' }, annotations: [{ x: 0, y: 0, text: '0.50', anchor: 'middle', dyPx: 0, inCell: true }] }), cell({ x: axis({ kind: 'log', domain: [1e-3, 1e4] }) })]),
}

describe('colour bar position and cell labels', () => {
  const heat = CASES['log and heatmap values']
  it('can put the colour bar below the grid, without overlaps, on every target', () => {
    for (const target of Object.keys(TARGETS) as Target[]) {
      const l = layoutFigure(heat, resolveSettings({ target, colorbar: 'bottom' }))
      expect(l.colorbar!.horizontal).toBe(true)
      expect(l.colorbar!.width).toBeGreaterThan(l.colorbar!.height)
      expect(l.colorbar!.top).toBeGreaterThan(Math.max(...l.cells.map((c) => c.top + c.height)))
      expect(checkLayout(l)).toEqual([])
    }
    expect(layoutFigure(heat, resolveSettings({})).colorbar!.horizontal).toBe(false)
  })
  it('can leave cell labels out', () => {
    expect(layoutFigure(heat, resolveSettings({ target: 'double' })).cells[0].annotations).toHaveLength(1)
    expect(layoutFigure(heat, resolveSettings({ target: 'double', cellLabels: 'never' })).cells[0].annotations).toHaveLength(0)
  })
  it('stores both in the .tex settings line, also when it is pasted without the marker', () => {
    const s = normalisePaper({ colorbar: 'bottom', cellLabels: 'never' })
    expect(parseSettingsComment(settingsComment(s))).toEqual(s)
    expect(parseSettingsComment(settingsComment(s).replace('% pkv-tikz-settings: ', ''))).toEqual(s)
    expect(normalisePaper({ colorbar: 'sideways' as never, cellLabels: 'x' as never })).toMatchObject({ colorbar: 'auto', cellLabels: 'auto' })
  })
})

describe('paper layout', () => {
  for (const target of Object.keys(TARGETS) as Target[]) {
    for (const base of [8, 11] as const) {
      it(`has no overlapping or out-of-page labels: ${target}, ${base} pt`, () => {
        for (const [name, m] of Object.entries(CASES)) {
          const l = layoutFigure(m, resolveSettings({ target, baseFont: base }))
          expect(checkLayout(l), name).toEqual([])
        }
      })
    }
  }
  it('keeps the font hierarchy and the 6 pt minimum whatever is asked', () => {
    const f = fontsFor(normalisePaper({ baseFont: 8, titlePt: 2, labelPt: 3, tickPt: 1, legendPt: 20 }))
    expect(f.tick).toBe(6)
    expect(f.label).toBeGreaterThanOrEqual(Math.max(f.tick, f.legend))
    expect(f.title).toBeGreaterThanOrEqual(f.label)
    expect(fontsFor(normalisePaper({ baseFont: 9 }))).toEqual({ title: 10, label: 9, tick: 8, legend: 8 })
  })
  it('chooses the orientation from the content, and the user can override it', () => {
    const tall = model([cell({ y: band(cats(80, 'P')) })])
    expect(layoutFigure(tall, resolveSettings({})).orientation).toBe('portrait')
    expect(layoutFigure(model([cell({ x: axis({ kind: 'symlog', domain: [0, 960] }) })]), resolveSettings({})).orientation).toBe('landscape')
    expect(layoutFigure(tall, resolveSettings({ orientation: 'landscape' })).orientation).toBe('landscape')
  })
  it('states abbreviations and thinned labels in the notes', () => {
    const l = layoutFigure(CASES['many categories'], resolveSettings({}))
    expect(l.notes.join(' ')).toMatch(/labels shown/)
  })
  it('nice ticks and common powers of ten', () => {
    expect(niceTicks(0, 1, 5)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1])
    expect(sciExponent([0, 120000])).toBe(5)
    expect(sciExponent([0, 12])).toBe(0)
  })
})

describe('paper labels', () => {
  it('escapes names and typesets only manifest symbols and Greek as math', () => {
    expect(texPaper('G001_S1 & 5%', new Set(['c_k']))).toBe('G001\\_S1 \\& 5\\%')
    expect(texPaper('c_k of A_i', new Set(['c_k', 'A_i']))).toContain('$c_{\\mathrm{k}}$')
    expect(texPaper('μ_star mu_star value_pred')).not.toContain('mu\\_star')
    expect(texPaper('Time (min)')).toBe('Time (\\si{\\minute})')
    expect(texPaper('value (×10^-3)')).toBe('value ($\\times 10^{-3}$)')
  })
  it('keeps abbreviations unique and never writes a pgffor range', () => {
    const a = abbreviate(['a very long parameter name 1', 'a very long parameter name 1 ', 'a very long other thing name 1'], 18, 7)
    expect(new Set(a.short).size).toBe(3)
    expect(texPaper(a.short[0])).not.toContain('...')
  })
})

describe('paper settings and data', () => {
  it('round-trips through the .tex comment block and ignores unknown keys', () => {
    const s = normalisePaper({ target: 'slide', baseFont: 11, rotate: 90 })
    expect(parseSettingsComment(`% x\n${settingsComment(s)}\n`)).toEqual(s)
    expect(parseSettingsComment('% pkv-tikz-settings: {"target":"nope","evil":1}')).toEqual(normalisePaper({}))
    expect(parseSettingsComment('nothing here')).toBeNull()
  })
  it('every registry panel declares a preset', () => {
    for (const p of PANELS) expect(p.tikz, p.id).toBeDefined()
  })
  it('colour maps get lighter from low to high (greyscale readable)', () => {
    const lum = (h: string) => rgb(h).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
    for (const name of ['viridis', 'cividis', 'greys', 'diverging'] as const) {
      const l = stopsFor(name, { domain: [0, 1], diverging: false, label: '', at: () => '#000000' }).map(lum)
      expect(l.every((v, i) => i === 0 || v > l[i - 1]), name).toBe(true)
    }
  })
  it('rasterises the largest layers until pdfLaTeX can hold the rest', () => {
    const r = chooseRaster([{ key: 'a', n: 9000, kind: 'Dot' }, { key: 'b', n: 100, kind: 'Line' }, { key: 'c', n: 4000, kind: 'Dot' }])
    expect([...r]).toEqual(['a'])
    expect(chooseRaster([{ key: 'x', n: PAPER_MAX_POINTS, kind: 'Dot' }]).size).toBe(0)
  })
  it('inlines small tables only', () => {
    const files = { 'data/s.dat': 'x\ty\n1\t2\n', 'data/l.dat': 'x\n' + '1\n'.repeat(100) }
    const out = inlineData('table {\\pkvdir data/s.dat}; table {\\pkvdir data/l.dat};', files)
    expect(out).toBe('table {\nx\ty\n1\t2\n}; table {\\pkvdir data/l.dat};')
  })
})

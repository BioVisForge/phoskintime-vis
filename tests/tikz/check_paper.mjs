// Quality checks on paper exports: no overlapping labels in the layout, every figure compiles with
// pdflatex and lualatex, and the PDF has no text below 6 pt, no overlapping text and the data at
// the right coordinates. For the time-series figures the plotted values are also looked up in the
// bundle's own trajectories table, so the chain bundle -> data file -> PDF is checked end to end.
// Usage: tsx tests/tikz/check_paper.mjs <dir with *__target.zip> [workdir] [--layout-only]
import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { tmpdir, availableParallelism } from 'node:os'
import { unzipSync } from 'fflate'
import { parquetReadObjects } from 'hyparquet'
import { checkLayout, fraction, overlap } from '../../src/lib/tikz/paper/layout.ts'

const args = process.argv.slice(2)
const layoutOnly = args.includes('--layout-only')
const [src, work = join(tmpdir(), 'pkv-paper-check')] = args.filter((a) => !a.startsWith('--'))
const { getDocument, OPS } = await import('pdfjs-dist/legacy/build/pdf.mjs')
const BP = 72 / 25.4

const figures = []
for (const z of readdirSync(src).filter((f) => f.endsWith('.zip'))) {
  const group = z.replace(/\.zip$/, '')
  for (const [name, bytes] of Object.entries(unzipSync(readFileSync(join(src, z))))) {
    if (!name.endsWith('_tikz.zip')) continue
    const dir = resolve(work, group, name.replace(/_tikz\.zip$/, ''))
    for (const [f, data] of Object.entries(unzipSync(bytes))) {
      mkdirSync(dirname(join(dir, f)), { recursive: true })
      writeFileSync(join(dir, f), data)
    }
    const tex = readdirSync(dir).find((f) => f.endsWith('-standalone.tex'))
    figures.push({ id: `${group}/${tex.replace('-standalone.tex', '')}`, dir, tex })
  }
}
if (!figures.length) throw new Error(`no paper exports in ${src}`)

const run = (engine, f) =>
  new Promise((res) => execFile(engine, ['-interaction=nonstopmode', '-halt-on-error', `-jobname=${engine}`, f.tex], { cwd: f.dir, timeout: 600_000, maxBuffer: 64e6 }, (err, stdout) => res(err ? (stdout.match(/^!.*(\n.*){0,3}/m)?.[0] ?? String(err)).replace(/\s+/g, ' ').slice(0, 300) : null)))

async function readPdf(file) {
  const doc = await getDocument({ data: new Uint8Array(readFileSync(file)), verbosity: 0 }).promise
  const page = await doc.getPage(1)
  const [, , width, height] = page.view
  // a bare accent (pdfLaTeX builds ŷ from two glyphs) sits on its letter by design
  const text = (await page.getTextContent()).items.filter((i) => i.str.trim() && !/^[ˆ˜¯´`¨]$/.test(i.str.trim()))
  const ops = await page.getOperatorList()
  const pts = []
  let m = [1, 0, 0, 1, 0, 0]
  const stack = []
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]
  const add = (x, y) => pts.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]])
  ops.fnArray.forEach((fn, i) => {
    const a = ops.argsArray[i]
    if (fn === OPS.save) stack.push(m)
    else if (fn === OPS.restore) m = stack.pop() ?? m
    else if (fn === OPS.transform) m = mul(m, a)
    else if (fn === OPS.constructPath) {
      const d = a[1][0]
      if (!d) return
      let box = null
      const grow = (x, y) => (box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y])
      const flush = () => {
        if (box) add((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)
        box = null
      }
      for (let k = 0; k < d.length; ) {
        const op = d[k++]
        if (op === 4) continue
        if (op === 0) flush()
        const n = op === 2 ? 3 : op === 3 ? 2 : 1
        for (let j = 0; j < n; j++, k += 2) {
          if (j === n - 1) add(d[k], d[k + 1])
          grow(d[k], d[k + 1])
        }
      }
      flush()
    }
  })
  return { width, height, text, pts }
}

/** Boxes of the text actually in the PDF (cap height only, so stacked lines may touch). */
function textProblems(pdf) {
  const out = []
  const boxes = pdf.text.map((t) => {
    const [a, b, , , e, f] = t.transform
    const size = Math.hypot(a, b)
    const angle = Math.atan2(b, a)
    const h = size * 0.6
    const cx = e + (t.width / 2) * Math.cos(angle) - (h / 2) * Math.sin(angle)
    const cy = f + (t.width / 2) * Math.sin(angle) + (h / 2) * Math.cos(angle)
    return { text: t.str, size, cx, cy: pdf.height - cy, w: t.width, h, angle: (angle * 180) / Math.PI }
  })
  for (const [i, a] of boxes.entries()) {
    if (a.size < 5.95) out.push(`text "${a.text}" is ${a.size.toFixed(2)} pt`)
    // centre of the cap height plus half the glyph box in each direction
    const r = (a.angle * Math.PI) / 180
    const ex = (Math.abs(Math.cos(r)) * a.w + Math.abs(Math.sin(r)) * a.h) / 2
    const ey = (Math.abs(Math.sin(r)) * a.w + Math.abs(Math.cos(r)) * a.h) / 2
    if (a.cx - ex < -1 || a.cx + ex > pdf.width + 1 || a.cy - ey < -1 || a.cy + ey > pdf.height + 1) out.push(`PDF text "${a.text}" is cut off at the page edge`)
    for (const b of boxes.slice(i + 1)) if (overlap(a, b, 0.6)) out.push(`PDF text "${a.text}" overlaps "${b.text}"`)
  }
  return out
}

/** A few rows of every data file must be drawn where the data says. */
function dataProblems(pdf, layout, dir) {
  const out = []
  let checked = 0
  for (const axis of layout.axes) {
    for (const file of axis.files) {
      const [head, ...lines] = readFileSync(join(dir, file), 'utf8').trim().split('\n')
      const cols = head.split('\t')
      if (!cols.includes('x') || !cols.includes('y')) continue
      const matrix = cols.includes('v')
      const bar = /-barx\d+-/.test(file)
      const rows = lines.map((l) => l.split('\t').map(Number)).filter((r) => Number.isFinite(r[0]) && Number.isFinite(r[1]) && (!matrix || Number.isFinite(r[2])))
      const sample = [rows[0], rows[Math.floor(rows.length / 2)], rows[rows.length - 1]].filter(Boolean)
      for (const r of sample) {
        const x = matrix ? r[0] - 0.5 : r[0]
        const y = matrix ? r[1] - 0.5 : r[1]
        const fx = fraction(axis.x, x)
        const fy = axis.yBandReversed ? 1 - fraction(axis.y, y) : fraction(axis.y, y)
        if (!(fx >= -1e-3 && fx <= 1.001 && fy >= -1e-3 && fy <= 1.001)) continue
        const X = (axis.left + fx * axis.width) * BP
        const Y = pdf.height - (axis.top + (1 - fy) * axis.height) * BP
        checked++
        if (!pdf.pts.some(([px, py]) => Math.abs(px - X) < 1 && (bar || Math.abs(py - Y) < 1))) out.push(`${file}: (${r[0]}, ${r[1]}) is not at (${X.toFixed(1)}, ${Y.toFixed(1)}) pt`)
      }
    }
  }
  return { out, checked }
}

/** (time, value) pairs stored in a fixture's trajectories table. */
const bundles = new Map()
async function bundlePairs(fixture) {
  if (!bundles.has(fixture)) {
    const b = readFileSync(`tests/fixtures/out/${fixture}.pkt/tables/trajectories.parquet`)
    const rows = await parquetReadObjects({ file: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) })
    const set = new Set()
    for (const r of rows) for (const v of [r.value_pred, r.value_obs]) if (v != null) set.add(`${Number(r.time)}|${Number(v)}`)
    bundles.set(fixture, set)
  }
  return bundles.get(fixture)
}

/** Line figures of stored trajectories: every row of their data files is a stored (time, value). */
const FROM_BUNDLE = /^(nm-timeseries|pw-model-fit)_/
async function bundleProblems(f, layout) {
  const [group, name] = f.id.split('/')
  if (!FROM_BUNDLE.test(name)) return []
  const pairs = await bundlePairs(group.split('__')[0])
  const files = layout.axes.flatMap((a) => a.files)
  let n = 0
  const out = []
  for (const file of files) {
    for (const line of readFileSync(join(f.dir, file), 'utf8').trim().split('\n').slice(1)) {
      const [x, y] = line.split('\t').map(Number)
      if (!Number.isFinite(y)) continue
      n++
      if (!pairs.has(`${x}|${y}`)) out.push(`${file}: (${x}, ${y}) is not a value of the bundle`)
    }
  }
  return n ? out : ['no data rows to compare with the bundle']
}

const results = []
let next = 0
async function worker() {
  while (next < figures.length) {
    const f = figures[next++]
    const layout = JSON.parse(readFileSync(join(f.dir, 'layout.json'), 'utf8'))
    const problems = [...checkLayout(layout).map((p) => p.detail), ...(await bundleProblems(f, layout))]
    let checked = 0
    if (!layoutOnly) {
      for (const engine of ['pdflatex', 'lualatex']) {
        const err = await run(engine, f)
        if (err) {
          problems.push(`${engine}: ${err}`)
          continue
        }
        const pdf = await readPdf(join(f.dir, `${engine}.pdf`))
        if (Math.abs(pdf.width / BP - layout.pageWidth) > 0.6) problems.push(`${engine}: page is ${(pdf.width / BP).toFixed(1)} mm wide, layout says ${layout.pageWidth}`)
        const data = dataProblems(pdf, layout, f.dir)
        checked += data.checked
        problems.push(...[...textProblems(pdf), ...data.out].map((p) => `${engine}: ${p}`))
      }
    }
    results.push({ id: f.id, problems, checked })
  }
}
await Promise.all(Array.from({ length: Math.min(8, availableParallelism()) }, worker))
results.sort((a, b) => a.id.localeCompare(b.id))
for (const r of results) console.log(r.problems.length ? `FAIL ${r.id} (${r.problems.length})\n  ${r.problems.slice(0, 5).join('\n  ')}` : `PASS ${r.id} (${r.checked} data points checked)`)
const bad = results.filter((r) => r.problems.length).length
console.log(`${results.length - bad} passed, ${bad} failed (workdir ${work})`)
if (existsSync(work)) writeFileSync(join(work, 'results.json'), JSON.stringify(results, null, 1))
process.exit(bad ? 1 : 0)

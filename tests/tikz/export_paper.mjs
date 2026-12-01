// Export every panel of a fixture as TikZ for each paper target, through the UI (file://).
// Usage: node tests/tikz/export_paper.mjs <fixture> <outDir> [targets=single,double,...]
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'

const [fixture = 'network', outDir = 'tests/tikz/out/paper', targets = 'single,double,a4-portrait,a4-landscape,slide'] = process.argv.slice(2)
mkdirSync(resolve(outDir), { recursive: true })
const browser = await chromium.launch()
let failed = false
for (const target of targets.split(',')) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true })
  await ctx.addInitScript((t) => localStorage.setItem('pkv.export.settings.v1', JSON.stringify({ tikzLayout: 'paper', paper: { target: t }, title: false })), target)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto('file://' + resolve('dist-single/index.html') + '#/overview')
  await page.setInputFiles('[data-testid=open-zip]', resolve(`tests/fixtures/out/${fixture}.pkt.zip`))
  await page.waitForSelector('[data-testid=verify-badge][data-state=verified]', { timeout: 60000 })
  await page.keyboard.press('Control+k')
  await page.fill('[data-testid=palette-input]', 'Export all panels')
  await page.keyboard.press('Enter')
  await page.waitForSelector('[data-testid=export-dialog-el][open]')
  for (const f of ['png', 'pdf', 'svg', 'csv', 'tikz']) {
    const box = page.locator(`[data-testid=fmt-${f}]`)
    if ((await box.isChecked()) !== (f === 'tikz')) await box.click()
  }
  const t0 = Date.now()
  const download = page.waitForEvent('download', { timeout: 1_200_000 })
  download.catch(() => {})
  await page.click('[data-testid=export-run]')
  const outcome = await Promise.race([download, page.waitForSelector('[data-testid=export-error]', { timeout: 1_200_000 }).then((e) => e.innerText())])
  if (typeof outcome === 'string') {
    console.error(`${fixture} ${target}: ${outcome}`)
    failed = true
  } else {
    const p = join(resolve(outDir), `${fixture}__${target}.zip`)
    await outcome.saveAs(p)
    console.log(JSON.stringify({ zip: p, ms: Date.now() - t0, errors }))
  }
  if (errors.length) failed = true
  await ctx.close()
}
await browser.close()
process.exit(failed ? 1 : 0)

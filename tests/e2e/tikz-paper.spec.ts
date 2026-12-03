import { test, expect, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'
import { APP, openZip, waitVerified, goSection, watchErrors } from './helpers'
import { parseSettingsComment } from '../../src/lib/tikz/paper/settings'

test.skip(({ browserName }) => browserName !== 'chromium', 'export specs run in Chromium')
test.setTimeout(240_000)

async function openDialog(page: Page) {
  await page.goto(APP)
  await openZip(page, 'network')
  await waitVerified(page)
  await goSection(page, 'fit')
  const card = page.locator('[data-panel="nm-gof"]')
  await card.scrollIntoViewIfNeeded()
  await expect(card).toHaveAttribute('data-rendered', 'true')
  await expect(card.locator('.loading')).toHaveCount(0, { timeout: 60_000 })
  await card.locator('[data-testid=panel-menu]').click()
  await card.locator('[data-testid=export-dialog]').click()
  const dlg = page.locator('[data-testid=export-dialog-el]')
  await expect(dlg).toBeVisible()
  for (const f of ['png', 'pdf', 'svg', 'csv', 'tikz']) {
    const box = page.locator(`[data-testid=fmt-${f}]`)
    if ((await box.isChecked()) !== (f === 'tikz')) await box.click()
  }
}

async function exportZip(page: Page) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 180_000 }), page.click('[data-testid=export-run]')])
  return unzipSync(readFileSync((await dl.path())!))
}

test('TikZ: "as on screen" is the default; a paper target has a preview, overrides and reloadable settings', async ({ page }, info) => {
  const errors = watchErrors(page)
  const network: string[] = []
  page.on('request', (r) => !/^(file|data|blob):/.test(r.url()) && network.push(r.url()))
  await openDialog(page)
  await expect(page.locator('[data-testid=tikz-screen]')).toBeChecked()
  const screen = await exportZip(page)
  expect(Object.keys(screen)).toContain('nm-gof.tex')
  expect(Object.keys(screen)).not.toContain('layout.json')
  expect(strFromU8(screen['nm-gof.tex'])).not.toContain('pkv-tikz-settings')

  await openDialog(page)
  await page.locator('[data-testid=tikz-paper]').check()
  const preview = page.locator('[data-testid=tikz-preview]')
  await expect(preview.locator('img')).toBeVisible({ timeout: 90_000 })
  expect(await preview.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
  await expect(preview).toHaveAttribute('data-width-mm', '85')
  await page.selectOption('[data-testid=tikz-target]', 'double')
  await expect(preview).toHaveAttribute('data-width-mm', '178', { timeout: 90_000 })
  await page.selectOption('[data-testid=tikz-base]', '10')
  await page.selectOption('[data-testid=tikz-legend]', 'bottom')
  await expect(page.locator('[data-testid=tikz-problems]')).toHaveCount(0)
  await page.locator('[data-testid=export-dialog-el]').screenshot({ path: info.outputPath('dialog.png') })
  const paper = await exportZip(page)
  const tex = strFromU8(paper['nm-gof.tex'])
  expect(parseSettingsComment(tex)).toMatchObject({ target: 'double', baseFont: 10, legend: 'bottom' })
  const layout = JSON.parse(strFromU8(paper['layout.json']))
  expect(layout.pageWidth).toBe(178)
  expect(layout.fonts).toEqual({ title: 11, label: 10, tick: 9, legend: 9 })
  expect(strFromU8(paper['nm-gof-standalone.tex'])).toContain('\\usepackage{siunitx}')

  // settings saved in a .tex file are restored from it
  const saved = info.outputPath('saved.tex')
  writeFileSync(saved, tex)
  await openDialog(page)
  await page.locator('[data-testid=tikz-paper]').check()
  await page.locator('[data-testid=tikz-reset]').click()
  await page.selectOption('[data-testid=tikz-target]', 'single')
  await page.getByLabel('Load settings from an exported .tex').setInputFiles(saved)
  // reading the file queues behind the preview render of the 100-gene GOF panel
  await expect(page.locator('[data-testid=tikz-target]')).toHaveValue('double', { timeout: 90_000 })
  await expect(page.locator('[data-testid=tikz-base]')).toHaveValue('10')
  expect(errors).toEqual([])
  // the export works offline
  expect(network).toEqual([])
})

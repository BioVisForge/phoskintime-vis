/** Refusal and unverified marking, the panels ported from the sibling viewers, and TikZ options. */
import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { unzipSync, strFromU8 } from 'fflate'
import { APP, openZip, openFolder, waitVerified, watchErrors, goSection, PANEL_SECTIONS } from './helpers'

test.setTimeout(240_000)
const UPSTREAM = resolve(process.env.UPSTREAM_FIXTURES ? 'tests/fixtures/upstream/network.pkt.zip' : 'tests/fixtures/upstream-1.1/network.pkt.zip')

async function openUpstream(page: Page) {
  await page.goto(APP)
  await page.setInputFiles('[data-testid=open-zip]', UPSTREAM)
  await waitVerified(page)
}
const panel = async (page: Page, section: string, id: string) => {
  await page.evaluate((h) => (location.hash = h), `#/${section}?only=${id}`)
  const p = page.locator(`[data-panel="${id}"]`)
  await p.scrollIntoViewIfNeeded()
  await expect(p).toHaveAttribute('data-rendered', 'true', { timeout: 30_000 })
  await expect(p.locator('.loading')).toHaveCount(0, { timeout: 30_000 })
  return p
}
async function download(page: Page, click: () => Promise<void>) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 180_000 }), click()])
  return { name: dl.suggestedFilename(), bytes: readFileSync((await dl.path())!) }
}

for (const form of ['zip', 'folder'] as const) {
  test(`a bundle that fails its checks (${form}) is refused, and opens only when forced`, async ({ page }) => {
    await page.goto(APP)
    if (form === 'zip') await openZip(page, 'tampered')
    else await openFolder(page, 'tampered')
    const error = page.locator('[data-testid=load-error][data-kind=refused]')
    await expect(error).toContainText('tables/metrics.parquet: sha256 does not match')
    await expect(page.locator('[data-testid=bundle-header]')).toHaveCount(0)
    await page.click('[data-testid=open-unverified]')
    await waitVerified(page, 'unverified')
    await expect(page.locator('[data-testid=unverified-banner]')).toContainText('Unverified bundle')
    await expect(page.locator('[data-testid=mismatch-list]')).toContainText('tables/metrics.parquet')
  })
}

test('every export of an unverified bundle says so', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'export specs run in Chromium')
  await page.goto(APP)
  await openZip(page, 'tampered')
  await page.click('[data-testid=open-unverified]')
  await waitVerified(page, 'unverified')
  const p = await panel(page, 'fit', 'pw-gof')
  const get = async (fmt: string) => {
    await p.locator('[data-testid=panel-menu]').click()
    return download(page, () => p.locator(`[data-testid=export-${fmt}]`).click())
  }
  expect((await get('csv')).bytes.toString()).toContain('# UNVERIFIED')
  expect((await get('svg')).bytes.toString()).toContain('UNVERIFIED')
  expect((await get('png')).bytes.toString('latin1')).toContain('UNVERIFIED')
  expect((await get('pdf')).bytes.toString('latin1')).toContain('UNVERIFIED')
  const zip = unzipSync((await get('tikz')).bytes)
  for (const f of ['PROVENANCE.txt', 'pw-gof.tex', 'pw-gof-caption.tex', 'pw-gof-rows.csv']) expect(strFromU8(zip[f]), f).toContain('UNVERIFIED')
})

test('TikZ: caption and data files, colour bar position, cell labels, pasted settings', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'export specs run in Chromium')
  await openUpstream(page)
  const p = await panel(page, 'fit', 'resid-time')
  await p.locator('[data-testid=panel-menu]').click()
  await p.locator('[data-testid=export-dialog]').click()
  const dlg = page.locator('[data-testid=export-dialog-el]')
  for (const f of ['png', 'pdf', 'svg', 'csv']) await dlg.locator(`[data-testid=fmt-${f}]`).uncheck()
  await dlg.locator('[data-testid=fmt-tikz]').check()
  await dlg.locator('[data-testid=tikz-paper]').check()
  await dlg.locator('[data-testid=tikz-paste]').fill('{"target":"double","colorbar":"bottom","cellLabels":"never"}')
  await dlg.locator('[data-testid=tikz-apply]').click()
  await expect(dlg.locator('[data-testid=tikz-target]')).toHaveValue('double', { timeout: 90_000 })
  await expect(dlg.locator('[data-testid=tikz-colorbar]')).toHaveValue('bottom')
  await expect(dlg.locator('[data-testid=tikz-cell-labels]')).toHaveValue('never')
  const zip = unzipSync((await download(page, () => dlg.locator('[data-testid=export-run]').click())).bytes)
  expect(strFromU8(zip['resid-time.tex'])).toContain('"colorbar":"bottom"')
  expect(strFromU8(zip['resid-time-caption.tex'])).toContain('Bias, variance')
  expect(strFromU8(zip['resid-time-rows.csv'])).toContain('layer,time,n,bias')
})

const PORTED = [
  ['fit', 'resid-diag'], ['fit', 'resid-time'], ['fit', 'site-fit'], ['fit', 'coverage'],
  ['uncertainty', 'nm-starts'], ['uncertainty', 'nm-start-spread'],
  ['network', 'nm-site-network'], ['dynamics', 'nm-contributions'],
] as const

test('the ported panels draw a PhosKinTime bundle without errors', async ({ page }) => {
  const errors = watchErrors(page)
  await openUpstream(page)
  for (const [section, id] of PORTED) {
    const p = await panel(page, section, id)
    await expect.poll(() => p.locator('svg path, svg circle, svg rect, canvas').count(), { message: id }).toBeGreaterThan(2)
  }
  await expect(await panel(page, 'uncertainty', 'nm-starts')).toContainText('1 of 3 starts reach the best objective')
  await expect(await panel(page, 'fit', 'coverage')).toContainText('47 of 50 points observed')
  const resid = await panel(page, 'fit', 'resid-diag')
  await resid.locator('[data-testid=resid-scope]').selectOption('state:G001_S_10')
  await expect(resid.locator('[data-testid=resid-summary]')).toContainText('n = 7')
  expect(errors).toEqual([])
})

test('run provenance shows the files of the bundle as text', async ({ page }) => {
  await openUpstream(page)
  const prov = page.locator('[data-testid=provenance]')
  await expect(prov).toContainText('synthetic_ms.csv')
  await prov.locator('details[data-file="config_resolved.yaml"] summary').click()
  await expect(prov.locator('details[data-file="config_resolved.yaml"] pre')).toContainText('model: distributive')
  const copy = await download(page, () => prov.getByRole('button', { name: 'Save copy' }).click())
  expect(copy.bytes.toString()).toContain('GeneID,Psite')
})

for (const fixture of ['network', 'network-v11', 'small-protwise']) {
  test(`every plot with dots on screen is zoomable (${fixture})`, async ({ page }) => {
    await page.goto(APP)
    await openZip(page, fixture)
    await waitVerified(page)
    const bad: string[] = []
    let dotted = 0
    for (const sec of PANEL_SECTIONS) {
      await goSection(page, sec)
      for (const card of await page.locator('[data-panel][data-available=true]').all()) {
        await card.scrollIntoViewIfNeeded()
        await expect(card).toHaveAttribute('data-rendered', 'true', { timeout: 30_000 })
        await expect(card.locator('.loading')).toHaveCount(0, { timeout: 30_000 })
        const { all, plain } = await card.evaluate((el) => {
          const f = [...el.querySelectorAll('figure.svelteplot')].filter((f) => f.querySelector('[class*="dot"]'))
          return { all: f.length, plain: f.filter((x) => !x.closest('.pkv-zoomwrap')).length }
        })
        dotted += all
        if (plain) bad.push(`${await card.getAttribute('data-panel')}: ${plain}`)
      }
    }
    expect(dotted).toBeGreaterThan(5)
    expect(bad).toEqual([])
  })
}

// large dot sets go to the canvas layer: as SVG, the Q-Q plot of the network fixture blocked the page for 3 s
test('the ported scatter plots draw large data on canvas', async ({ page }) => {
  await page.goto(APP)
  await openZip(page, 'gof-100k')
  await waitVerified(page)
  for (const id of ['resid-diag', 'site-fit']) {
    const p = await panel(page, 'fit', id)
    await expect.poll(() => p.locator('canvas').count(), { message: id, timeout: 60_000 }).toBeGreaterThan(0)
    expect(await p.locator('svg circle, svg g.dot path').count(), id).toBeLessThan(1000)
  }
})

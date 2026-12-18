/**
 * Bundle contract 1.1: identifiability in the UI, from file://. `network-v11` is a spec fixture with
 * every label; the upstream bundle was written by PhosKinTime itself.
 */
import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { APP, openZip, waitVerified, watchErrors, goSection, renderAllPanels } from './helpers'

test.setTimeout(240_000)

const UPSTREAM = resolve(process.env.UPSTREAM_FIXTURES ? 'tests/fixtures/upstream/network.pkt.zip' : 'tests/fixtures/upstream-1.1/network.pkt.zip')

async function open(page: Page, hash: string, name = 'network-v11') {
  await page.goto(APP)
  await openZip(page, name)
  await waitVerified(page)
  await page.evaluate((h) => (location.hash = h), hash)
}

const panel = async (page: Page, id: string) => {
  const p = page.locator(`[data-panel="${id}"]`)
  await p.scrollIntoViewIfNeeded()
  await expect(p).toHaveAttribute('data-rendered', 'true', { timeout: 30_000 })
  await expect(p.locator('.loading')).toHaveCount(0, { timeout: 30_000 })
  return p
}

test('identifiability: only two-sided estimates count, and every label is shown as written', async ({ page }) => {
  const errors = watchErrors(page)
  await open(page, '#/parameters?only=nm-identifiability')
  const p = await panel(page, 'nm-identifiability')
  await expect(p.locator('[data-testid=ident-summary]')).toContainText('3 of 12 parameters are estimates')
  await expect(p.locator('[data-testid=ident-summary]')).toContainText('1 fitted value is set by the prior')
  // data term at the fit above the data-only optimum, in units of the threshold: (0.0352 − 0.0330) / 0.0014
  await expect(p.locator('[data-testid=ident-gap]')).toContainText('1.57 × the profile threshold')
  const row = (name: string) => p.locator(`tr[data-parameter="${name}"]`)
  await expect(row('A_i[G001]')).toHaveAttribute('data-estimate', 'true')
  await expect(row('B_i[G001]')).toContainText('estimate (two-sided) (approximate: near-converged)')
  await expect(row('C_i[G001]')).toHaveAttribute('data-estimate', 'false')
  await expect(row('C_i[G001]')).toContainText('fitted value set by the prior')
  await expect(row('C_i[G001]')).toContainText('outside the interval')
  await expect(row('D_i[G001]').locator('[data-testid=ident-interval]')).toHaveText('no lower limit … 0.120')
  await expect(row('E_i[G001]').locator('[data-testid=ident-interval]')).toHaveText('0.100 … no upper limit')
  await expect(row('A_i[G002]').locator('[data-testid=ident-interval]')).toHaveText('lower side not assessed … 0.090')
  await expect(row('C_i[G002]').locator('[data-testid=ident-interval]')).toHaveText('not assessed')
  await expect(row('E_i[G002]')).toContainText('not identifiable: no data influence')
  expect(await p.locator('svg circle, svg path, canvas').count()).toBeGreaterThan(12)
  expect(errors).toEqual([])
})

test('identifiability panel exports the labels with the intervals as CSV, and a PDF', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'export specs run in Chromium')
  await open(page, '#/parameters?only=nm-identifiability')
  const p = await panel(page, 'nm-identifiability')
  for (const fmt of ['csv', 'pdf']) {
    await p.locator('[data-testid=panel-menu]').click()
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), p.locator(`[data-testid=export-${fmt}]`).click()])
    const bytes = readFileSync((await dl.path())!)
    if (fmt === 'csv') {
      expect(bytes.toString()).toContain('identifiability_label')
      expect(bytes.toString()).toContain('estimate (two-sided); fitted value set by the prior')
    } else expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
  }
})

test('profile likelihood: threshold, convergence and pages of parameters', async ({ page }) => {
  const errors = watchErrors(page)
  await open(page, '#/uncertainty?only=nm-profile')
  const p = await panel(page, 'nm-profile')
  await expect(p).toContainText('Threshold 0.00140')
  await expect(p).toContainText('1 refit did not converge')
  await expect(p).toContainText('approximate')
  await expect(p).not.toContainText('no χ² threshold is drawn')
  await expect(p.locator('[data-testid=profile-page]')).toContainText('1–6 of 9')
  await p.locator('[data-testid=profile-next]').click()
  await expect(p.locator('[data-testid=profile-page]')).toContainText('7–9 of 9')
  expect(errors).toEqual([])
})

test('a 1.0 bundle says why identifiability is not available and keeps its profile notes', async ({ page }) => {
  await open(page, '#/parameters?only=nm-identifiability', 'network')
  await expect(page.locator('[data-panel="nm-identifiability"] [data-testid=not-available]')).toContainText('Needs bundle schema 1.1')
  await goSection(page, 'uncertainty')
  await expect(await panel(page, 'nm-profile')).toContainText('no χ² threshold is drawn')
})

test('a bundle written by PhosKinTime renders every available panel without errors', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto(APP)
  await page.setInputFiles('[data-testid=open-zip]', UPSTREAM)
  await waitVerified(page)
  await expect(page.locator('[data-testid=bundle-header]')).toContainText('schema1.1')
  await expect(page.locator('[data-testid=bundle-header]')).toContainText('10.5281/zenodo.15334702')
  await expect(page.locator('[data-testid=tile-estimates]')).toContainText('6/16')
  const panels = await renderAllPanels(page)
  const ok = panels.filter((x) => x.available).map((x) => x.id)
  for (const id of ['nm-gof', 'nm-timeseries', 'nm-kinase', 'nm-identifiability', 'nm-profile', 'nm-multistart', 'nm-sensitivity', 'nm-steady', 'nm-matrices']) expect(ok).toContain(id)
  // the synthetic run has no posterior and only two proteins: parameter correlations says so instead of drawing;
  // posterior predictive turns itself unavailable once it has read the trajectories (no predictive samples)
  expect(panels.filter((x) => x.available && x.marks === 0 && x.id !== 'nm-post-predictive').map((x) => x.id)).toEqual(['nm-param-corr'])
  await goSection(page, 'uncertainty')
  const pp = page.locator('[data-panel="nm-post-predictive"]')
  await pp.scrollIntoViewIfNeeded()
  await expect(pp).toHaveAttribute('data-available', 'false', { timeout: 30_000 })
  await goSection(page, 'parameters')
  await expect(await panel(page, 'nm-param-corr')).toContainText('No posterior draws in this bundle')
  await expect(await panel(page, 'nm-param-dist')).toContainText('6 of 16 best-fit values are estimates')
  await goSection(page, 'uncertainty')
  await expect(await panel(page, 'nm-post-predictive')).toContainText('No posterior-predictive samples')
  await goSection(page, 'network')
  const steady = await panel(page, 'nm-steady')
  await expect(steady).toContainText('single time point')
  await expect(steady).not.toContainText('legacy numba')
  expect(errors).toEqual([])
})

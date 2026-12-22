/**
 * Bundle schema 1.3–1.7 in the UI: each fixture renders every available panel without errors; a model without data;
 * a study with its network by reference (inputs referenced by sha256, the rebuild command, licences) and by copy;
 * kinase activity per condition; removed parameter groups. Bundles written by PhosKinTime
 * (tests/fixtures/upstream-1.7/SOURCE.md).
 */
import { test, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'
import { APP, waitVerified, watchErrors, renderAllPanels } from './helpers'

test.setTimeout(240_000)

const DIR = resolve('tests/fixtures/upstream-1.7')

async function open17(page: Page, name: string) {
  await page.goto(APP)
  if (name.endsWith('.zip')) await page.setInputFiles('[data-testid=open-zip]', `${DIR}/${name}`)
  else await page.setInputFiles('[data-testid=open-folder]', `${DIR}/${name}`)
  await waitVerified(page)
}

for (const [name, v] of [
  ['unfitted.pkt', '1.3'],
  ['forms.pkt', '1.4'],
  ['conditions15.pkt.zip', '1.5'],
  ['conditions16.pkt.zip', '1.6'],
  ['study_reference.pkt.zip', '1.7'],
  ['study_copy.pkt.zip', '1.7'],
  ['study_conditions.pkt.zip', '1.7'],
  ['study_removed.pkt.zip', '1.7'],
  ['study_latent.pkt.zip', '1.7'],
] as const)
  test(`${name}: every available panel renders without errors, checked as ${v}`, async ({ page }) => {
    const errors = watchErrors(page)
    await open17(page, name)
    await expect(page.locator('#inspector')).toContainText(v)
    await expect(page.locator('#inspector')).not.toContainText('checked as')
    await expect(page.locator('[data-testid=newer-schema]')).toHaveCount(0)
    const panels = await renderAllPanels(page)
    expect(panels.filter((p) => p.available).length).toBeGreaterThan(2)
    expect(errors).toEqual([])
  })

test('a model without data: badge, and the fit panels say why they are not available', async ({ page }) => {
  await open17(page, 'unfitted.pkt')
  await expect(page.locator('[data-testid=unfitted-badge]')).toHaveText('Model without data: values given, not fitted')
  await page.evaluate(() => (location.hash = '#/fit'))
  const gof = page.locator('[data-panel="nm-gof"]')
  await expect(gof).toHaveAttribute('data-available', 'false')
  await expect(gof).toContainText('Model without data')
  await expect(page.locator('[data-testid=model-input]')).toContainText('kinase_drive')
})

test('network by reference: header, referenced inputs with the rebuild command, licences; never missing', async ({ page }) => {
  await open17(page, 'study_reference.pkt.zip')
  await expect(page.locator('[data-testid=study-header]')).toHaveText('Study: s_by_reference (network)')
  await expect(page.locator('[data-testid=network-reference]')).toBeVisible()
  await expect(page.locator('[data-testid=network-reference-notice]')).toBeVisible()
  await expect(page.locator('[data-testid=network-build]')).toHaveText(/python -c pass$/)
  await expect(page.locator('[data-testid=network-licences]')).toContainText('synthetic: CC0')
  // inputs (overview): the network's edge files are referenced by sha256, not missing
  const prov = page.locator('[data-testid=provenance]')
  for (const n of ['kinase_net.csv', 'tf_net.csv']) {
    const row = prov.locator(`tr[data-input="${n}"]`)
    await expect(row).toHaveAttribute('data-referenced', 'true')
    await expect(row).toContainText('referenced by sha256, not copied (the study’s network, stored by reference)')
    await expect(row).not.toContainText(/missing|broken/i)
  }
  await expect(prov.locator('[data-testid=input-rebuild]')).toContainText('python -c pass')
  await expect(page.locator('[data-testid=verify-badge]')).toHaveAttribute('data-state', 'verified')
  await page.evaluate(() => (location.hash = '#/network'))
  await expect(page.locator('[data-testid=section-note-network-reference]')).toContainText('Network stored by reference: not in this bundle')
})

test('network by copy: inputs are in the bundle, licences shown, no reference notice', async ({ page }) => {
  await open17(page, 'study_copy.pkt.zip')
  await expect(page.locator('[data-testid=study-header]')).toHaveText('Study: s_by_copy (network)')
  await expect(page.locator('[data-testid=network-reference]')).toHaveCount(0)
  await expect(page.locator('[data-testid=network-reference-notice]')).toHaveCount(0)
  await expect(page.locator('[data-testid=network-licences]')).toContainText('synthetic: CC0')
  const prov = page.locator('[data-testid=provenance]')
  for (const n of ['kinase_net.csv', 'tf_net.csv']) {
    const row = prov.locator(`tr[data-input="${n}"]`)
    await expect(row).toHaveAttribute('data-referenced', 'false')
    await expect(row.getByRole('button', { name: 'Save copy' })).toBeVisible()
  }
  await expect(prov.locator('[data-testid=input-rebuild]')).toHaveCount(0)
})

test('kinase activity is shown for one condition at a time', async ({ page }) => {
  await open17(page, 'study_conditions.pkt.zip')
  await expect(page.locator('[data-testid=conditions]')).toHaveText('ctrl, inh')
  await page.evaluate(() => (location.hash = '#/dynamics?only=nm-kinase'))
  const p = page.locator('[data-panel="nm-kinase"]')
  await p.scrollIntoViewIfNeeded()
  await expect(p).toHaveAttribute('data-rendered', 'true', { timeout: 30_000 })
  await expect(p).toContainText('Condition ctrl (one condition at a time, never pooled).')
  await page.locator('[data-testid=ctx-condition]').selectOption('inh')
  await expect(page.locator('[data-panel="nm-kinase"]')).toContainText('Condition inh (one condition at a time, never pooled).')
})

test('removed parameter groups are listed and not counted as fitted', async ({ page }) => {
  await open17(page, 'study_removed.pkt.zip')
  await expect(page.locator('[data-testid=removed-parameter]')).toHaveText(['Removed (no effect): c_k — no kinase', 'Removed (no effect): tf_scale — no TF edge'])
  await expect(page.locator('[data-testid=placeholder-warning]')).toContainText('3 parameter values are placeholders')
  await page.evaluate(() => (location.hash = '#/parameters'))
  await expect(page.locator('[data-testid=section-note-removed-parameter]')).toHaveCount(2)
})

test('latent TFs are labelled unobserved (latent)', async ({ page }) => {
  await open17(page, 'study_latent.pkt.zip')
  await expect(page.locator('[data-testid=latent-tfs]')).toContainText('T10001, unobserved (latent), 6 knots; informed by its targets P10002')
  await page.evaluate(() => (location.hash = '#/network'))
  await expect(page.locator('[data-testid=section-note-latent-tfs]')).toContainText('T10001: unobserved (latent)')
})

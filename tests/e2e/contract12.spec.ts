/**
 * Bundle contract 1.2 in the UI: conditions (one at a time, never pooled; the time series draws each),
 * trajectory roles, the dense model line, and the provenance block as text. Bundles written by PhosKinTime
 * (tests/fixtures/upstream-1.2/SOURCE.md).
 */
import { test, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'
import { APP, waitVerified, watchErrors, renderAllPanels } from './helpers'

test.setTimeout(240_000)

const DIR = resolve('tests/fixtures/upstream-1.2')

async function openZip12(page: Page, name: string) {
  await page.goto(APP)
  await page.setInputFiles('[data-testid=open-zip]', `${DIR}/${name}.pkt.zip`)
  await waitVerified(page)
}

const panel = async (page: Page, hash: string, id: string) => {
  await page.evaluate((h) => (location.hash = h), hash)
  const p = page.locator(`[data-panel="${id}"]`)
  await p.scrollIntoViewIfNeeded()
  await expect(p).toHaveAttribute('data-rendered', 'true', { timeout: 30_000 })
  await expect(p.getByRole('status')).toHaveCount(0, { timeout: 30_000 })
  return p
}

for (const name of ['example', 'strict', 'prov', 'network'])
  test(`${name}: every available panel renders without errors, checked as 1.2`, async ({ page }) => {
    const errors = watchErrors(page)
    await openZip12(page, name)
    await expect(page.locator('#inspector')).toContainText('1.2')
    await expect(page.locator('#inspector')).not.toContainText('checked as')
    const panels = await renderAllPanels(page)
    expect(panels.filter((p) => p.available).length).toBeGreaterThan(10)
    expect(errors).toEqual([])
  })

test('multi-condition: one condition at a time, chosen in the context bar; the time series draws every condition', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto(APP)
  await page.setInputFiles('[data-testid=open-folder]', `${DIR}/network_multicondition.pkt`)
  await waitVerified(page)
  await expect(page.locator('[data-testid=conditions]')).toHaveText('ctrl, egf, egf_inh')
  const ts = await panel(page, '#/dynamics?only=nm-timeseries', 'nm-timeseries')
  const pick = page.locator('[data-testid=ctx-condition]')
  await expect(pick).toHaveValue('ctrl')
  // facets per condition, labelled
  for (const c of ['ctrl', 'egf', 'egf_inh']) await expect(ts).toContainText(c)
  await expect(ts).toContainText('never pooled')
  const all = await panel(page, '#/dynamics?only=nm-all-trajectories', 'nm-all-trajectories')
  await expect(all).toContainText('Condition ctrl.')
  await pick.selectOption('egf_inh')
  await expect(page).toHaveURL(/condition=egf_inh/)
  const again = await panel(page, '#/dynamics?only=nm-all-trajectories&condition=egf_inh', 'nm-all-trajectories')
  await expect(again).toContainText('Condition egf_inh.')
  const panels = await renderAllPanels(page)
  expect(panels.filter((p) => p.available).length).toBeGreaterThan(10)
  expect(errors).toEqual([])
})

test('roles: prescribed is dashed and out of the fit, states without data are hidden until asked', async ({ page }) => {
  const errors = watchErrors(page)
  await openZip12(page, 'example')
  await page.locator('[data-testid=ctx-protein]').fill('T1')
  await page.keyboard.press('Enter')
  const ts = await panel(page, '#/dynamics?only=nm-timeseries&protein=T1', 'nm-timeseries')
  await expect(ts).toContainText('Prescribed (model input, dashed')
  await expect(ts).toContainText('T1_R')
  await expect(ts).toContainText('Model lines from trajectories_dense')
  await expect(ts).toContainText('No data in its condition: T1_P (not drawn')
  await expect(ts.locator('[style*="stroke-dasharray: 6"]').first()).toBeAttached()
  await ts.locator('[data-testid=ts-unobserved]').check()
  await expect(ts).toContainText('T1_P (drawn grey')
  const all = await panel(page, '#/dynamics?only=nm-all-trajectories', 'nm-all-trajectories')
  await expect(all).toContainText('Not drawn, no data in this condition (the model is not constrained there): T1_P, T2_P, T2_R, T3_R.')
  // fit metrics: the prescribed T1_R is not a fitted state
  const fit = await panel(page, '#/fit?only=site-fit', 'site-fit')
  await expect(fit).not.toContainText('T1_R')
  expect(errors).toEqual([])
})

test('provenance block and input checks are shown as text, without links', async ({ page }) => {
  await openZip12(page, 'prov')
  const src = page.locator('[data-testid=source-provenance]')
  await expect(src).toContainText('synthetic-example')
  await expect(src).toContainText('10.0000/synthetic.example')
  await expect(src).toContainText('CC0-1.0')
  await expect(src).toContainText('Synthetic example data written by phoskintime example; not a study.')
  await expect(src.locator('a')).toHaveCount(0)
  await openZip12(page, 'strict')
  await expect(page.locator('[data-testid=input-strictness]')).toHaveText('strict')
  await expect(page.locator('[data-testid=source-provenance]')).toHaveCount(0)
})

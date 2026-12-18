/**
 * The posterior-predictive panel is "Not available", with its reason, when the trajectories hold only
 * the best fit (the manifest check cannot see sample_id values), and draws bands when samples exist.
 */
import { test, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'
import { APP, openZip, waitVerified, watchErrors } from './helpers'

test.setTimeout(120_000)

async function panel(page: Page) {
  await page.evaluate(() => (location.hash = '#/uncertainty?only=nm-post-predictive'))
  const p = page.locator('[data-panel="nm-post-predictive"]')
  await p.scrollIntoViewIfNeeded()
  return p
}

test('without predictive samples the panel is not available and says why', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto(APP)
  await page.setInputFiles('[data-testid=open-zip]', resolve('tests/fixtures/upstream-0.7.1-dev/example.pkt.zip'))
  await waitVerified(page)
  const p = await panel(page)
  await expect(p).toHaveAttribute('data-available', 'false', { timeout: 30_000 })
  await expect(p.locator('[data-testid=not-available]')).toContainText('No posterior-predictive samples')
  await expect(p.locator('[data-testid=not-available]')).toContainText('no posterior sampling in this run')
  await expect(p.getByRole('status')).toHaveCount(0)
  await expect(p.locator('[data-testid=panel-menu]')).toBeDisabled()
  expect(errors).toEqual([])
})

test('with predictive samples the panel draws its bands', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto(APP)
  await openZip(page, 'network')
  await waitVerified(page)
  const p = await panel(page)
  await expect(p).toHaveAttribute('data-rendered', 'true', { timeout: 30_000 })
  await expect(p.locator('svg path').first()).toBeVisible({ timeout: 30_000 })
  await expect(p).toHaveAttribute('data-available', 'true')
  await expect(p.locator('[data-testid=not-available]')).toHaveCount(0)
  expect(errors).toEqual([])
})

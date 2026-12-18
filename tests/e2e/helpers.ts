import { expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export const APP = 'file://' + resolve(process.env.PKV_APP ?? 'dist-single/index.html')
export const FIX = (n: string) => resolve(`tests/fixtures/out/${n}`)

/** bundle_id of a generated fixture, read from its manifest. The fixtures are regenerated on every
 *  machine and their floats can differ in the last bits between CPUs, so the ids are never hard-coded. */
export const bundleId = (n: string): string => JSON.parse(readFileSync(FIX(`${n}.pkt/manifest.json`), 'utf8')).bundle_id
/** the 8 hex digits an export file name carries (pkt-3d14d0f8… -> 3d14d0f8) */
export const shortId = (n: string): string => bundleId(n).slice(4, 12)

/** Collect console errors and page errors for the no-console-errors check. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

export async function openZip(page: Page, ...names: string[]) {
  await page.setInputFiles('[data-testid=open-zip]', names.map((n) => FIX(`${n}.pkt.zip`)))
}

export async function openFolder(page: Page, name: string) {
  await page.setInputFiles('[data-testid=open-folder]', FIX(`${name}.pkt`))
}

export async function waitVerified(page: Page, state = 'verified') {
  await expect(page.locator(`[data-testid=verify-badge][data-state=${state}]`).first()).toBeVisible({ timeout: 30_000 })
}

export const PANEL_SECTIONS = ['fit', 'dynamics', 'parameters', 'uncertainty', 'sensitivity', 'network'] as const

export async function goSection(page: Page, section: string) {
  await page.evaluate((h) => (location.hash = h), `#/${section}`)
  await expect(page.locator('main h1')).toBeVisible()
}

/** Visit every section and scroll through its panels so lazy panels render. */
export async function renderAllPanels(page: Page) {
  const out: { id: string; available: boolean; marks: number; text: string }[] = []
  for (const sec of PANEL_SECTIONS) {
    await goSection(page, sec)
    out.push(...(await renderSectionPanels(page)))
  }
  return out
}

export async function renderSectionPanels(page: Page) {
  const ids = await page.locator('[data-panel]').evaluateAll((els) => els.map((e) => e.getAttribute('data-panel')!))
  const out: { id: string; available: boolean; marks: number; text: string }[] = []
  for (const id of ids) {
    const loc = page.locator(`[data-panel="${id}"]`)
    await loc.scrollIntoViewIfNeeded()
    const available = (await loc.getAttribute('data-available')) === 'true'
    if (available) {
      // same budget as the loading wait below: 5 s (the default) is too short on a loaded machine
      await expect(loc).toHaveAttribute('data-rendered', 'true', { timeout: 30_000 })
      await expect(loc.locator('.loading')).toHaveCount(0, { timeout: 30_000 })
      await page.waitForTimeout(100)
    }
    const marks = await loc.evaluate((el) => el.querySelectorAll('svg path, svg circle, svg rect, svg line, svg image, canvas').length)
    out.push({ id, available, marks, text: available ? '' : await loc.locator('[data-testid=not-available]').innerText() })
  }
  return out
}

/** Cards available when the section opens, each pinned by its id: a panel may turn itself
 *  unavailable once it has read its data, so a live `[data-available=true]` list can shrink. */
export async function availableCards(page: Page) {
  const ids = await page.locator('[data-panel][data-available=true]').evaluateAll((els) => els.map((e) => e.getAttribute('data-panel')!))
  return ids.map((id) => page.locator(`[data-panel="${id}"]`))
}

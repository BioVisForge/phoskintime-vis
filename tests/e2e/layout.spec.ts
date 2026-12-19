/** The page stays neat: nothing spills out of its card, and panels without a figure say so on export. */
import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'
import { APP, openZip, waitVerified, goSection, PANEL_SECTIONS, availableCards } from './helpers'

test.setTimeout(240_000)

/** Cards with something sticking out to the right that no scroll container clips. */
const spilling = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = []
    for (const card of document.querySelectorAll('[data-panel], main .ov')) {
      const right = card.getBoundingClientRect().right
      for (const el of card.querySelectorAll('*')) {
        let p = el.parentElement, clipped = false
        while (p && p !== card) {
          if (['auto', 'scroll', 'hidden'].includes(getComputedStyle(p).overflowX)) clipped = true
          p = p.parentElement
        }
        const over = el.getBoundingClientRect().right - right
        if (!clipped && over > 2 && !el.closest('.visually-hidden')) {
          out.push(`${card.getAttribute('data-panel') ?? 'overview'}: ${el.tagName} +${Math.round(over)}px`)
          break
        }
      }
    }
    return out
  })

for (const width of [1440, 1000]) {
  for (const fixture of ['network', 'network-v11', 'small-protwise']) {
    test(`no card overflows at ${width} px (${fixture})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(APP)
      await openZip(page, fixture)
      // attached, not visible: on a narrow window the inspector that shows the badge starts closed
      await expect(page.locator('[data-testid=verify-badge][data-state=verified]').first()).toBeAttached({ timeout: 30_000 })
      const found: string[] = []
      for (const sec of ['overview', ...PANEL_SECTIONS]) {
        await goSection(page, sec)
        for (const card of await availableCards(page)) {
          await card.scrollIntoViewIfNeeded()
          await expect(card).toHaveAttribute('data-rendered', 'true', { timeout: 30_000 })
          await expect(card.locator('.loading')).toHaveCount(0, { timeout: 30_000 })
        }
        await expect.poll(() => spilling(page), { timeout: 5_000 }).toEqual([]).catch(async () => found.push(...(await spilling(page))))
      }
      expect(found).toEqual([])
    })
  }
}

test('on a narrow window the inspector starts closed, so the plots keep their room', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 900 })
  await page.goto(APP)
  await openZip(page, 'network-v11')
  await expect(page.locator('#inspector')).toBeHidden()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.reload()
  await openZip(page, 'network-v11')
  await expect(page.locator('#inspector')).toBeVisible()
})

test('exporting a panel with nothing to draw says why; export all skips it and lists it', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'export specs run in Chromium')
  await page.goto(APP)
  await openZip(page, 'network-v11')
  await waitVerified(page)
  await page.evaluate(() => (location.hash = '#/parameters?only=nm-param-corr'))
  const p = page.locator('[data-panel="nm-param-corr"]')
  await expect(p).toHaveAttribute('data-rendered', 'true')
  await p.locator('[data-testid=panel-menu]').click()
  await p.locator('[data-testid=export-png]').click()
  await expect(page.getByText(/Export failed: Parameter correlations has nothing to draw.*No posterior draws/)).toBeVisible({ timeout: 20_000 })
  await page.keyboard.press('Control+k')
  await page.keyboard.type('Export all panels')
  await page.keyboard.press('Enter')
  const dialog = page.locator('[data-testid=export-dialog-el]')
  await expect(dialog).toBeVisible()
  for (const f of ['png', 'pdf', 'svg', 'tikz']) await dialog.locator(`[data-testid=fmt-${f}]`).uncheck()
  await dialog.locator('[data-testid=fmt-csv]').check()
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 180_000 }), dialog.locator('[data-testid=export-run]').click()])
  const files = unzipSync(new Uint8Array(readFileSync((await dl.path())!)))
  expect(Object.keys(files).some((n) => n.startsWith('nm-identifiability_'))).toBe(true)
  expect(Object.keys(files).some((n) => n.startsWith('nm-param-corr_'))).toBe(false)
  expect(strFromU8(files['not-exported.txt'])).toContain('Parameter correlations has nothing to draw')
  // a panel that finds no data to draw once it has read it (no predictive samples) is skipped too
  expect(strFromU8(files['not-exported.txt'])).toContain('Posterior predictive bands has nothing to draw: No posterior-predictive samples')
})

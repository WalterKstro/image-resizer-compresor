import { test, expect } from '@playwright/test'

for (const width of [390, 1280]) {
  test(`selects from 50 Profiles at ${width}px without growing the bar`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.addInitScript(() => {
      const profiles = Array.from({ length: 50 }, (_, index) => ({
        id: String(index),
        name: 'Campaign banner ' + index,
        width: 1000 + index,
        height: 600,
        fit: 'contain',
        format: index === 42 ? 'webp' : 'jpeg',
        compressionLevel: 80,
      }))
      localStorage.setItem('image-resizer:profiles', JSON.stringify(profiles))
    })
    await page.goto('/')
    const picker = page.locator('.profile-picker')
    await expect(picker).toBeVisible()
    const bar = page.locator('.job-bar')
    const height = await bar.evaluate((el) => el.clientHeight)
    await picker.click()
    const search = page.getByRole('searchbox')
    await search.fill('webp')
    const rows = page.getByRole('option')
    await expect(rows).toHaveCount(1)
    await rows.first().click()
    await search.fill('1049x600')
    await rows.first().click()
    await page.keyboard.press('Escape')
    await expect(picker).toContainText('2 selected')
    await expect(bar).toHaveJSProperty('clientHeight', height)
    await picker.click()
    await expect(rows).toHaveCount(50)
    for (const i of [0, 1]) await expect(rows.nth(i)).toHaveAttribute('aria-selected', 'true')
    await expect(rows.first()).toBeInViewport()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBe(0)
  })
}

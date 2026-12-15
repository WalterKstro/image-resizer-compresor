import { statSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'

// Golden-path UI wiring only — domain-logic edge cases (resize behavior,
// format handling, partial failures, filename-prefix rendering, etc.) are
// covered at the Job HTTP API seam in the backend's own integration tests
// (server/src/*.test.ts), not re-asserted here.

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

async function createProfile(page: Page, name: string) {
  await page.getByRole('button', { name: 'Create your first Profile' }).click()
  const drawer = page.getByTestId('profiles-drawer')
  await drawer.locator('input[name="name"]').fill(name)
  await drawer.getByRole('button', { name: 'Create Profile' }).click()
  // Started from the Job bar, the drawer closes itself and the Job is back.
  await expect(drawer).toBeHidden()
}

test('creates a Profile, selects it, processes, and downloads the result', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  // Create a saved Profile from the Job bar; it opens the Profiles drawer
  // (ticket ux-light-table/03) and the new Profile is selected for this Job.
  await createProfile(page, 'e2e-thumbnail')
  const chip = page.getByTestId('profile-chip').filter({ hasText: 'e2e-thumbnail' })
  await expect(chip).toHaveAttribute('aria-pressed', 'true')

  // Upload a small batch of images.
  await page.getByTestId('job-file-input').setInputFiles([
    { name: 'photo-1.png', mimeType: 'image/png', buffer: PNG_1PX },
    { name: 'photo-2.png', mimeType: 'image/png', buffer: PNG_1PX },
  ])

  await expect(page.getByTestId('image-thumb')).toHaveCount(2)

  await page.locator('input[name="filenamePrefix"]').fill('golden_path_')
  await expect(page.getByTestId('filename-preview')).toHaveText('→ e2e-thumbnail/golden_path_1.jpg')
  await expect(page.getByTestId('job-summary')).toHaveText('2 images × 1 Profile → 2 files · ZIP')

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Process' }).click()

  // Wait for completion via the UI's own polling/progress display.
  const result = page.getByTestId('job-result')
  await expect(result).toContainText('golden_path.zip is ready', { timeout: 20000 })
  await expect(result).toContainText('2 files in 1 Profile folder')
  await expect(result.getByRole('button', { name: 'Download', exact: true })).toBeVisible()
  await expect(result).toContainText('Available until')
  // The images stay, so another Profile is one chip away.
  await expect(page.getByTestId('image-thumb')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Process again' })).toBeVisible()

  // A reload finds the Job Result again (the images themselves are gone).
  await page.reload()
  await expect(page.getByTestId('last-result')).toContainText('Last Job: golden_path.zip')

  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('golden_path.zip')
  const savedPath = await download.path()
  expect(savedPath).not.toBeNull()
  expect(statSync(savedPath!).size).toBeGreaterThan(0)
})

test('downloads the image itself, not a ZIP, when the Job is one image against one Profile', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  await createProfile(page, 'e2e-single')

  await page
    .getByTestId('job-file-input')
    .setInputFiles([{ name: 'photo.png', mimeType: 'image/png', buffer: PNG_1PX }])
  await page.locator('input[name="filenamePrefix"]').fill('single_')

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Process' }).click()

  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('single_1.jpg')
})

test('converts without a saved profile on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Convert & compress' }).click()
  await page.getByTestId('job-file-input').setInputFiles({
    name: 'photo.png',
    mimeType: 'image/png',
    buffer: PNG_1PX,
  })
  await page.getByLabel('Output format').selectOption('jpeg')
  await page.getByLabel('Adjust quality').check()
  await page.getByRole('slider').press('ArrowLeft')
  await expect(page.getByTestId('job-bar')).toContainText('79%')
  await page.locator('input[name="filenamePrefix"]').fill('quick_')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Process', exact: true }).click()
  expect((await download).suggestedFilename()).toBe('quick_1.jpg')
  await page.getByRole('button', { name: 'Use profiles' }).click()
  await expect(page.getByRole('button', { name: 'Create your first Profile' })).toBeVisible()
})

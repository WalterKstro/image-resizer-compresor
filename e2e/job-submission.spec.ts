import { statSync } from 'node:fs'
import { test, expect } from '@playwright/test'

// Golden-path UI wiring only — domain-logic edge cases (resize behavior,
// format handling, partial failures, filename-prefix rendering, etc.) are
// covered at the Job HTTP API seam in the backend's own integration tests
// (server/src/*.test.ts), not re-asserted here.

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

test('creates a Profile inline, selects it, submits, and downloads the result', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  // Create a saved Profile without leaving the Job form (ticket 11 / 12).
  await page.getByRole('button', { name: 'New Profile' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[name="name"]').fill('e2e-thumbnail')
  await dialog.getByRole('button', { name: 'Create Profile' }).click()

  // The new Profile shows as a selectable card, already selected for this Job.
  const card = page.getByTestId('profile-option').filter({ hasText: 'e2e-thumbnail' })
  await expect(card).toBeVisible()
  await expect(card.getByRole('checkbox', { name: 'e2e-thumbnail', exact: true })).toBeChecked()

  // Upload a small batch of images.
  await page.getByTestId('job-file-input').setInputFiles([
    { name: 'photo-1.png', mimeType: 'image/png', buffer: PNG_1PX },
    { name: 'photo-2.png', mimeType: 'image/png', buffer: PNG_1PX },
  ])

  await page.locator('input[name="filenamePrefix"]').fill('golden_path_')
  await expect(page.getByTestId('filename-preview')).toHaveText('→ golden_path_1.jpg')

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Submit Job' }).click()

  // Wait for completion via the UI's own polling/progress display.
  await expect(page.getByText('Job complete')).toBeVisible({ timeout: 20000 })

  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('golden_path.zip')
  const savedPath = await download.path()
  expect(savedPath).not.toBeNull()
  expect(statSync(savedPath!).size).toBeGreaterThan(0)
})

test('downloads the image itself, not a ZIP, when the Job is one image against one Profile', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  await page.getByRole('button', { name: 'New Profile' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[name="name"]').fill('e2e-single')
  await dialog.getByRole('button', { name: 'Create Profile' }).click()

  await page.getByTestId('job-file-input').setInputFiles([
    { name: 'photo.png', mimeType: 'image/png', buffer: PNG_1PX },
  ])
  await page.locator('input[name="filenamePrefix"]').fill('single_')

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Submit Job' }).click()

  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('single_1.jpg')
})

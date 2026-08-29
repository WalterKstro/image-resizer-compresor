import { statSync } from 'node:fs'
import { test, expect } from '@playwright/test'

// Golden-path UI wiring only — domain-logic edge cases (resize behavior,
// format handling, partial failures, naming-pattern rendering, etc.) are
// covered at the Job HTTP API seam in the backend's own integration tests
// (server/src/*.test.ts), not re-asserted here.

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

test('uploads a batch, selects a saved Profile plus an Open Profile, submits, and downloads the result', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  // Create a saved Profile via the Profile management UI (ticket 07).
  await page.getByRole('button', { name: 'Profiles' }).click()
  await page.locator('input[name="name"]').fill('e2e-thumbnail')
  await page.getByRole('button', { name: 'Create Profile' }).click()
  await expect(page.getByRole('option', { name: 'e2e-thumbnail' })).toBeVisible()

  // Upload a small batch of images.
  await page.getByTestId('job-file-input').setInputFiles([
    { name: 'photo-1.png', mimeType: 'image/png', buffer: PNG_1PX },
    { name: 'photo-2.png', mimeType: 'image/png', buffer: PNG_1PX },
  ])

  // Select the saved Profile.
  await page.getByRole('option', { name: 'e2e-thumbnail' }).click()

  // Configure the Open Profile too, combined with the saved Profile.
  await page.getByRole('checkbox', { name: 'Use an Open Profile' }).check()

  await page.locator('input[name="namingPattern"]').fill('golden_path_[sequential]')

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Submit Job' }).click()

  // Wait for completion via the UI's own polling/progress display.
  await expect(page.getByText('Job complete')).toBeVisible({ timeout: 20000 })

  const download = await downloadPromise
  const savedPath = await download.path()
  expect(savedPath).not.toBeNull()
  expect(statSync(savedPath!).size).toBeGreaterThan(0)
})

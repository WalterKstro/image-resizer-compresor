import { test, expect } from '@playwright/test'

test('visits the app root url', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Image Resizer')
  await expect(page.getByTestId('job-bar')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Process' })).toBeDisabled()
})

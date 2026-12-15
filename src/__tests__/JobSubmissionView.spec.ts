import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import App from '../App.vue'
import { __resetProfilesForTests, useProfiles } from '../composables/useProfiles'
import { useProfilesPanel } from '../composables/useProfilesPanel'
import type { ProfileInput } from '../types/profile'

function seed(name: string, overrides: Partial<ProfileInput> = {}) {
  const result = useProfiles().createProfile({
    name,
    width: 1920,
    height: 1080,
    fit: 'contain',
    format: 'jpeg',
    compressionLevel: 80,
    ...overrides,
  })
  if (!result.ok) throw new Error(result.error)
  return result.profile
}

let wrapper: VueWrapper

function mountApp() {
  wrapper = mount(App, { attachTo: document.body })
  return wrapper
}

const bar = () => wrapper.find('[data-testid="job-bar"]')
const chip = (name: string) =>
  wrapper.findAll('[data-testid="profile-chip"]').find((c) => c.text().includes(name))!
const processButton = () => wrapper.find('button[type="submit"]')

async function addImages(count: number) {
  const input = wrapper.find('[data-testid="job-file-input"]')
  const files = Array.from(
    { length: count },
    (_, i) => new File([new Uint8Array([i])], `photo-${i + 1}.png`, { type: 'image/png' }),
  )
  Object.defineProperty(input.element, 'files', { value: files, configurable: true })
  await input.trigger('change')
}

async function fillJob({ images = 2, profiles = ['web'], prefix = 'event_' } = {}) {
  await addImages(images)
  for (const name of profiles) await chip(name).trigger('click')
  await wrapper.find('input[name="filenamePrefix"]').setValue(prefix)
}

// The server answers POST /api/jobs with a jobId (or `post` when given), then
// every status poll with `status`.
function stubJobApi(status: Record<string, unknown>, post?: { status: number; body: unknown }) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return Response.json(post?.body ?? { jobId: 'job-1' }, { status: post?.status ?? 202 })
      }
      return Response.json(status)
    }),
  )
}

async function process() {
  await processButton().trigger('click')
  await flushPromises()
  await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.length).toBeGreaterThan(0))
  await flushPromises()
}

beforeEach(() => {
  localStorage.clear()
  __resetProfilesForTests()
  vi.stubGlobal(
    'URL',
    Object.assign(URL, {
      createObjectURL: vi.fn<(file: Blob) => string>(() => 'blob:thumb'),
      revokeObjectURL: vi.fn<(url: string) => void>(),
    }),
  )
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})

afterEach(() => {
  wrapper?.unmount()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Job bar — choosing Profiles', () => {
  it('shows a chip per Profile with its size and format, and toggles it on click', async () => {
    seed('web', { width: 1920, height: 1080 })
    seed('thumb', { fit: 'cover', width: 400, height: 400, format: 'webp' })
    mountApp()

    expect(chip('web').text()).toContain('≤1920×1080 · JPEG')
    expect(chip('thumb').text()).toContain('400×400 · WEBP')
    expect(chip('web').attributes('aria-pressed')).toBe('false')

    await chip('web').trigger('click')
    expect(chip('web').attributes('aria-pressed')).toBe('true')

    await chip('web').trigger('click')
    expect(chip('web').attributes('aria-pressed')).toBe('false')
  })

  it('invites the first Profile when there are none, and selects it once created', async () => {
    mountApp()

    const create = bar()
      .findAll('button')
      .find((b) => b.text().includes('Create your first Profile'))!
    await create.trigger('click')
    await flushPromises()

    const form = document.body.querySelector('[data-testid="profile-form"]')!
    const name = form.querySelector('input[name="name"]') as HTMLInputElement
    name.value = 'thumbnail'
    name.dispatchEvent(new Event('input'))
    form.dispatchEvent(new Event('submit'))
    await flushPromises()

    expect(chip('thumbnail').attributes('aria-pressed')).toBe('true')
  })
})

describe('Job bar — before Process', () => {
  it('keeps Process disabled and says why', async () => {
    seed('web')
    mountApp()

    expect(processButton().attributes('disabled')).toBeDefined()
    expect(bar().text()).toContain('Add images to process.')

    await addImages(2)
    expect(bar().text()).toContain('Select at least one Profile.')

    await chip('web').trigger('click')
    expect(bar().text()).toContain('Type a filename prefix.')
  })

  it('keeps showing what the Job will produce while something is still missing', async () => {
    seed('web')
    mountApp()

    await fillJob({ images: 3, prefix: '' })

    expect(wrapper.find('[data-testid="job-summary"]').text()).toBe(
      '3 images × 1 Profile → 3 files · ZIP',
    )
    expect(wrapper.find('[data-testid="job-hint"]').text()).toBe('Type a filename prefix.')
    expect(processButton().attributes('disabled')).toBeDefined()
  })

  it('shows what the Job will produce and enables Process', async () => {
    seed('web')
    seed('thumb', { format: 'webp' })
    mountApp()

    await fillJob({ images: 12, profiles: ['web', 'thumb'], prefix: 'event_' })

    expect(wrapper.find('[data-testid="job-summary"]').text()).toBe(
      '12 images × 2 Profiles → 24 files · ZIP',
    )
    expect(processButton().attributes('disabled')).toBeUndefined()
  })

  it('previews the first output path for every selected Profile', async () => {
    seed('web')
    seed('thumb', { format: 'webp' })
    mountApp()

    await fillJob({ images: 2, profiles: ['web', 'thumb'], prefix: 'event_' })

    expect(wrapper.find('[data-testid="filename-preview"]').text()).toBe(
      '→ web/event_1.jpg · thumb/event_1.webp',
    )
  })

  it('keeps the preview short when many Profiles are selected', async () => {
    const ids = ['a', 'b', 'c', 'd', 'e'].map((name) => seed(name).id)
    mountApp()

    await fillJob({ images: 2, profiles: [], prefix: 'event_' })
    await wrapper.getComponent({ name: 'MultiSelect' }).setValue(ids)
    expect(bar().text()).toContain('5 selected')

    expect(wrapper.find('[data-testid="filename-preview"]').text()).toBe(
      '→ a/event_1.jpg · b/event_1.jpg · c/event_1.jpg · +2 more',
    )
  })

  it('gives an example in the help text instead of a placeholder that looks typed', async () => {
    seed('web', { format: 'webp' })
    mountApp()
    await chip('web').trigger('click')

    const input = wrapper.find('input[name="filenamePrefix"]')
    expect(input.attributes('placeholder')).toBeUndefined()
    expect(wrapper.find('#job-filename-prefix-help').text()).toBe('e.g. event_ → event_1.webp')
  })

  it('does not repeat the prefix problem next to Process', async () => {
    seed('web')
    mountApp()
    await fillJob({ prefix: 'a/b' })

    expect(wrapper.find('[data-testid="job-hint"]').text()).toBe('Fix the filename prefix.')
  })

  it('flags an unusable prefix right under the field, as it is typed', async () => {
    mountApp()

    await wrapper.find('input[name="filenamePrefix"]').setValue('photos/event_')

    const help = wrapper.find('#job-filename-prefix-help')
    expect(help.text()).toBe('The filename prefix can’t contain / \\ : * ? " < > |')
    expect(wrapper.find('input[name="filenamePrefix"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.find('[data-testid="filename-preview"]').exists()).toBe(false)
  })

  it('shows a rejected Job next to Process, and clears it once the Job changes', async () => {
    seed('web')
    stubJobApi({}, { status: 400, body: { error: 'Too many images: the limit is 200.' } })
    mountApp()
    await fillJob()

    await process()
    expect(bar().text()).toContain('Too many images: the limit is 200.')

    await wrapper.find('input[name="filenamePrefix"]').setValue('other_')
    expect(bar().text()).not.toContain('Too many images')
  })
})

describe('Job bar — progress and Job Result', () => {
  it('cancels a running Job and keeps the images', async () => {
    seed('web')
    stubJobApi({ status: 'processing', progress: { done: 1, total: 2 } })
    mountApp()
    await fillJob()
    await process()

    await wrapper.find('[data-testid="cancel-job"]').trigger('click')
    await flushPromises()

    expect(vi.mocked(fetch)).toHaveBeenCalledWith('/api/jobs/job-1', { method: 'DELETE' })
    expect(wrapper.find('[data-testid="cancel-job"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="image-thumb"]')).toHaveLength(2)
    expect(processButton().text()).toBe('Process')
    expect(processButton().attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-testid="job-notice"]').text()).toBe(
      'Job cancelled. Nothing was kept.',
    )

    await wrapper.find('input[name="filenamePrefix"]').setValue('other_')
    expect(wrapper.find('[data-testid="job-notice"]').exists()).toBe(false)
  })

  it('shows progress and locks the light table while processing', async () => {
    seed('web')
    stubJobApi({ status: 'processing', progress: { done: 1, total: 2 } })
    mountApp()
    await fillJob()

    await process()

    expect(bar().text()).toContain('1 of 2 outputs done')
    expect(wrapper.find('[aria-label="Remove photo-1.png"]').exists()).toBe(false)
  })

  it('keeps the images and puts the Job Result, with its download, in the bar', async () => {
    seed('web')
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    stubJobApi({ status: 'completed', progress: { done: 2, total: 2 }, failureCount: 0, expiresAt })
    mountApp()
    await fillJob()

    await process()

    expect(wrapper.findAll('[data-testid="image-thumb"]')).toHaveLength(2)
    expect(wrapper.find('.image-tray').attributes('data-processed')).toBe('true')
    const result = bar().find('[data-testid="job-result"]')
    expect(result.text()).toContain('event.zip is ready')
    expect(result.text()).toContain('2 files in 1 Profile folder')
    expect(result.find('[data-testid="result-folders"]').text()).toBe('Folders: web')
    expect(result.text()).toContain('Available until')

    // Downloading is the next step; running the same Job again is not.
    const download = result.findAll('button').find((b) => b.text() === 'Download')!
    expect(download.classes()).not.toContain('p-button-outlined')
    expect(processButton().text()).toBe('Process again')
    expect(processButton().classes()).toContain('p-button-outlined')
    // The multiplication stays next to Process; the result has its own row.
    expect(wrapper.find('[data-testid="job-summary"]').exists()).toBe(true)

    vi.mocked(HTMLAnchorElement.prototype.click).mockClear()
    await download.trigger('click')
    await flushPromises()
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1)
  })

  it('treats a changed Job as new, while the last result stays reachable', async () => {
    seed('web')
    seed('thumb')
    stubJobApi({ status: 'completed', progress: { done: 2, total: 2 }, failureCount: 0 })
    mountApp()
    await fillJob()
    await process()

    await chip('thumb').trigger('click')

    expect(processButton().text()).toBe('Process')
    expect(processButton().classes()).not.toContain('p-button-outlined')
    expect(wrapper.find('.image-tray').attributes('data-processed')).toBe('false')
    expect(wrapper.find('[data-testid="job-summary"]').text()).toContain('2 images × 2 Profiles')
    const last = wrapper.find('[data-testid="last-result"]')
    expect(last.text()).toContain('Last Job: event.zip')
    expect(last.text()).toContain('2 files in 1 Profile folder')
    expect(last.findAll('button').some((b) => b.text().includes('Download'))).toBe(true)

    await last.find('[aria-label="Dismiss result"]').trigger('click')
    expect(wrapper.find('[data-testid="last-result"]').exists()).toBe(false)
  })

  it('warns when the next Job reuses the last Job’s prefix', async () => {
    seed('web')
    stubJobApi({ status: 'completed', progress: { done: 2, total: 2 }, failureCount: 0 })
    mountApp()
    await fillJob()
    await process()
    expect(wrapper.find('[data-testid="prefix-reused"]').exists()).toBe(false)

    await wrapper.find('[aria-label="Remove photo-2.png"]').trigger('click')

    expect(wrapper.find('[data-testid="prefix-reused"]').text()).toBe(
      'Same prefix as your last Job: its files have the same names.',
    )
    await wrapper.find('input[name="filenamePrefix"]').setValue('next_')
    expect(wrapper.find('[data-testid="prefix-reused"]').exists()).toBe(false)
  })

  it('keeps the last Job Result reachable when the next Job is rejected', async () => {
    seed('web')
    stubJobApi({ status: 'completed', progress: { done: 2, total: 2 }, failureCount: 0 })
    mountApp()
    await fillJob()
    await process()

    stubJobApi({}, { status: 400, body: { error: 'Too many images.' } })
    await wrapper.find('input[name="filenamePrefix"]').setValue('next_')
    await process()

    expect(wrapper.find('.job-error').text()).toContain('Too many images.')
    expect(wrapper.find('[data-testid="last-result"]').text()).toContain('Last Job: event.zip')
  })

  it('treats a Job as changed once a selected Profile’s settings change', async () => {
    const web = seed('web')
    stubJobApi({ status: 'completed', progress: { done: 2, total: 2 }, failureCount: 0 })
    mountApp()
    await fillJob()
    await process()
    expect(processButton().text()).toBe('Process again')

    useProfiles().updateProfile(web.id, { ...web, width: 800 })
    await flushPromises()

    expect(processButton().text()).toBe('Process')
    expect(wrapper.find('.image-tray').attributes('data-processed')).toBe('false')
  })

  it('says when the Job Result is no longer on the server, instead of offering it', async () => {
    seed('web')
    const expiresAt = new Date(Date.now() - 1000).toISOString()
    stubJobApi({ status: 'completed', progress: { done: 2, total: 2 }, failureCount: 0, expiresAt })
    mountApp()
    await fillJob()

    await process()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="job-result"]').text()).toContain(
        'No longer on the server. Process the images again to get it.',
      ),
    )
    const result = wrapper.find('[data-testid="job-result"]')
    expect(result.findAll('button').some((b) => b.text().includes('Download'))).toBe(false)
  })

  it('names the single output image when the Job is one image against one Profile', async () => {
    seed('web', { format: 'webp' })
    stubJobApi({ status: 'completed', progress: { done: 1, total: 1 }, failureCount: 0 })
    mountApp()
    await fillJob({ images: 1 })

    await process()

    const result = wrapper.find('[data-testid="job-result"]')
    expect(result.text()).toContain('event_1.webp is ready')
    expect(result.text()).toContain('1 file')
  })

  it('warns about partial failures', async () => {
    seed('web')
    stubJobApi({ status: 'completed', progress: { done: 2, total: 2 }, failureCount: 1 })
    mountApp()
    await fillJob()

    await process()

    expect(wrapper.find('[data-testid="job-result"]').text()).toContain(
      '1 output failed — the ZIP lists it in _failures.txt.',
    )
    // Not every image came through, so none is ticked as done.
    expect(wrapper.findAll('[data-testid="thumb-done"]')).toHaveLength(0)
    expect(wrapper.find('.image-tray').text()).toContain('processed, some outputs failed')
  })

  it('shows why a one-image Job failed and keeps the image for a retry', async () => {
    seed('web')
    stubJobApi({
      status: 'failed',
      progress: { done: 1, total: 1 },
      error: 'Input buffer contains unsupported image format',
    })
    mountApp()
    await fillJob({ images: 1 })

    await process()

    expect(bar().text()).toContain(
      '“photo-1.png” couldn’t be read as an image. It may be damaged or not an image at all.',
    )
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled()
    expect(wrapper.findAll('[data-testid="image-thumb"]')).toHaveLength(1)
  })
})

describe('Job bar — keyboard', () => {
  function pressSubmitShortcut(modifier: 'metaKey' | 'ctrlKey') {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', [modifier]: true }))
    return flushPromises()
  }

  it('processes the Job with Cmd+Enter or Ctrl+Enter', async () => {
    seed('web')
    stubJobApi({ status: 'processing', progress: { done: 0, total: 2 } })
    mountApp()
    await fillJob()

    expect(processButton().attributes('aria-keyshortcuts')).toBe('Meta+Enter Control+Enter')

    await pressSubmitShortcut('metaKey')
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(vi.mocked(fetch).mock.calls[0]![1]?.method).toBe('POST')
  })

  it('leaves Cmd+Enter to the Profiles drawer while it is open', async () => {
    seed('web')
    stubJobApi({ status: 'processing', progress: { done: 0, total: 2 } })
    mountApp()
    await fillJob()

    useProfilesPanel().openList()
    await flushPromises()
    await pressSubmitShortcut('metaKey')

    expect(fetch).not.toHaveBeenCalled()
  })

  it('does nothing while the Job is incomplete', async () => {
    seed('web')
    stubJobApi({})
    mountApp()
    await addImages(1)

    await pressSubmitShortcut('ctrlKey')

    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('Original-size conversion', () => {
  it('ignores selected profiles while converting and restores them when switching back', async () => {
    seed('web')
    mountApp()
    await fillJob()
    const modes = bar().findAll('.mode-switch button')
    await modes[1]!.trigger('click')
    expect(bar().text()).toContain('2 images → 2 WEBP files · ZIP')
    expect(bar().find('input[type="range"]').exists()).toBe(false)
    await bar().find('input[type="checkbox"]').setValue(true)
    await bar().find('input[type="range"]').setValue('55')
    await bar().find('select').setValue('png')
    expect(bar().text()).toContain('Lossless PNG')
    expect(bar().find('input[type="range"]').exists()).toBe(false)

    stubJobApi({ status: 'completed', progress: { done: 2, total: 2 }, failureCount: 0 })
    await process()
    const body = vi.mocked(fetch).mock.calls[0]![1]!.body as FormData
    expect(JSON.parse(String(body.get('profiles')))).toEqual([
      { originalSize: true, name: 'PNG', format: 'png' },
    ])
    expect(bar().text()).toContain('2 files · Original dimensions')
    await modes[0]!.trigger('click')
    expect(chip('web').attributes('aria-pressed')).toBe('true')
    expect(useProfiles().profiles.value).toHaveLength(1)
  })
})

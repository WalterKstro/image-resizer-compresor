import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import JobSubmissionView from '../components/JobSubmissionView.vue'
import { __resetProfilesForTests, useProfiles } from '../composables/useProfiles'
import type { ProfileInput } from '../types/profile'

function seed(name: string, overrides: Partial<ProfileInput> = {}) {
  const { createProfile } = useProfiles()
  const result = createProfile({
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

async function openCreateDialog() {
  wrapper = mount(JobSubmissionView)
  await wrapper.find('button.new-profile-button').trigger('click')
  await wrapper.vm.$nextTick()
  return document.body.querySelector('[data-testid="profile-form"]')!
}

describe('JobSubmissionView — the single Profile create/edit dialog', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetProfilesForTests()
  })

  afterEach(() => {
    wrapper?.unmount()
  })

  it('has no inline or empty-state create form — only the New Profile button below Submit Job opens one', () => {
    wrapper = mount(JobSubmissionView)

    expect(wrapper.find('input[name="name"]').exists()).toBe(false)
    expect(document.body.querySelector('[data-testid="profile-form"]')).toBeNull()

    const newProfileButton = wrapper.find('button.new-profile-button')
    expect(newProfileButton.exists()).toBe(true)
    expect(newProfileButton.text()).toContain('New Profile')
  })

  it('creates a Profile through the New Profile dialog and auto-selects it for this Job', async () => {
    const form = await openCreateDialog()

    const nameInput = form.querySelector('input[name="name"]') as HTMLInputElement
    nameInput.value = 'thumbnail'
    nameInput.dispatchEvent(new Event('input'))
    form.dispatchEvent(new Event('submit'))
    await wrapper.vm.$nextTick()

    expect(document.body.querySelector('[data-testid="profile-form"]')).toBeNull()

    const { profiles } = useProfiles()
    expect(profiles.value).toHaveLength(1)

    const card = wrapper.find('[data-testid="profile-option"]')
    expect(card.text()).toContain('thumbnail')
    expect(card.attributes('data-selected')).toBe('true')
  })

  it('opens the same dialog prefilled when a Profile card requests editing', async () => {
    seed('banner', { fit: 'cover', width: 400, height: 400 })
    wrapper = mount(JobSubmissionView)

    await wrapper.find('[data-testid="profile-option"] button').trigger('click') // pencil
    await wrapper.vm.$nextTick()

    const form = document.body.querySelector('[data-testid="profile-form"]')!
    const nameInput = form.querySelector('input[name="name"]') as HTMLInputElement
    expect(nameInput.value).toBe('banner')
    expect(form.textContent).toContain('Save')
  })
})

describe('JobSubmissionView — filename prefix field', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetProfilesForTests()
  })

  afterEach(() => {
    wrapper?.unmount()
  })

  it('shows no preview until a prefix is entered', () => {
    wrapper = mount(JobSubmissionView)
    expect(wrapper.find('[data-testid="filename-preview"]').exists()).toBe(false)
  })

  it('previews the first output filename, appending the sequential number', async () => {
    wrapper = mount(JobSubmissionView)

    await wrapper.find('input[name="filenamePrefix"]').setValue('semilleros_saber_')

    // No files, no Profile yet: 1-digit padding, jpg fallback extension.
    expect(wrapper.find('[data-testid="filename-preview"]').text()).toContain(
      'semilleros_saber_1.jpg',
    )
  })

  it('takes the preview extension from the first selected Profile', async () => {
    seed('web', { format: 'webp' })
    wrapper = mount(JobSubmissionView)

    await wrapper.find('input[name="filenamePrefix"]').setValue('img_')
    await wrapper.find('[data-testid="profile-option"]').trigger('click')

    expect(wrapper.find('[data-testid="filename-preview"]').text()).toContain('img_1.webp')
  })
})

describe('JobSubmissionView — Job outcome', () => {
  let clickSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    localStorage.clear()
    __resetProfilesForTests()
    clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  // The server answers POST /api/jobs with a jobId, then every status poll
  // with `status`.
  function stubJobApi(status: Record<string, unknown>) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) =>
        Response.json(init?.method === 'POST' ? { jobId: 'job-1' } : status, {
          status: init?.method === 'POST' ? 202 : 200,
        }),
      ),
    )
  }

  async function submitOneImage() {
    seed('web')
    wrapper = mount(JobSubmissionView, { attachTo: document.body })
    await wrapper.find('[data-testid="profile-option"]').trigger('click')
    await wrapper.find('input[name="filenamePrefix"]').setValue('banner_event_')

    const input = wrapper.find('[data-testid="job-file-input"]')
    const file = new File([new Uint8Array([0])], 'broken.png', { type: 'image/png' })
    Object.defineProperty(input.element, 'files', { value: [file] })
    await input.trigger('change')

    await wrapper.find('button[type="submit"]').trigger('click')
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    await flushPromises()
  }

  it('shows why a one-image Job failed and starts no download', async () => {
    stubJobApi({
      status: 'failed',
      progress: { done: 1, total: 1 },
      error: 'Input buffer contains unsupported image format',
    })

    await submitOneImage()

    expect(wrapper.text()).toContain(
      'The image could not be processed: Input buffer contains unsupported image format',
    )
    expect(clickSpy).not.toHaveBeenCalled()
  })
})

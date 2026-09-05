import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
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

  it('rejects a reserved Profile name ("custom"/"open") from the New Profile dialog with a clear message', async () => {
    const form = await openCreateDialog()

    const nameInput = form.querySelector('input[name="name"]') as HTMLInputElement
    nameInput.value = 'custom'
    nameInput.dispatchEvent(new Event('input'))
    form.dispatchEvent(new Event('submit'))
    await wrapper.vm.$nextTick()

    expect(document.body.querySelector('[data-testid="profile-form"]')?.textContent?.toLowerCase()).toContain(
      'reserved',
    )
    const { profiles } = useProfiles()
    expect(profiles.value).toHaveLength(0)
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

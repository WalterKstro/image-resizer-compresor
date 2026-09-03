import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import ProfileSelector from '../components/ProfileSelector.vue'
import { __resetProfilesForTests, useProfiles } from '../composables/useProfiles'
import type { ProfileInput } from '../types/profile'

const last = <T>(items: T[]): T => items[items.length - 1]!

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
}

let wrapper: VueWrapper

function mountSelector() {
  wrapper = mount(ProfileSelector, {
    props: {
      selectedProfileIds: [],
      openProfile: null,
      'onUpdate:selectedProfileIds': (v: string[]) => wrapper.setProps({ selectedProfileIds: v }),
      'onUpdate:openProfile': (v: unknown) => wrapper.setProps({ openProfile: v }),
    },
  })
  return wrapper
}

describe('ProfileSelector', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetProfilesForTests()
  })

  afterEach(() => {
    wrapper?.unmount()
  })

  it('renders a card per saved Profile with spec badges, plus the one-off card', () => {
    seed('thumbnail', { fit: 'cover', width: 400, height: 400, format: 'webp', compressionLevel: 65 })
    mountSelector()

    const cards = wrapper.findAll('[data-testid="profile-option"]')
    expect(cards).toHaveLength(1)
    expect(cards[0]!.text()).toContain('thumbnail')
    expect(cards[0]!.text()).toContain('400×400')
    expect(cards[0]!.text()).toContain('WEBP')
    expect(cards[0]!.text()).toContain('q65')
    expect(cards[0]!.text()).toContain('Cover')

    expect(wrapper.find('[data-testid="open-profile-option"]').text()).toContain('One-off')
  })

  it('updates selectedProfileIds when a card checkbox is ticked', async () => {
    seed('banner')
    mountSelector()

    await wrapper.find('[data-testid="profile-option"] input[type="checkbox"]').setValue(true)

    const emitted = wrapper.emitted('update:selectedProfileIds')
    expect(emitted).toBeTruthy()
    expect(last(emitted!)[0]).toHaveLength(1)
  })

  it('toggles selection when the card itself (not just the checkbox) is clicked', async () => {
    seed('banner')
    mountSelector()

    await wrapper.find('[data-testid="profile-option"]').trigger('click')

    expect(last(wrapper.emitted('update:selectedProfileIds')!)[0]).toHaveLength(1)
  })

  it('emits a config when the one-off card is enabled and null when disabled', async () => {
    mountSelector()
    const toggle = wrapper.find('[data-testid="open-profile-option"] input[type="checkbox"]')

    await toggle.setValue(true)
    let emitted = wrapper.emitted('update:openProfile')!
    expect(last(emitted)[0]).toMatchObject({ width: 1920, height: 1080, fit: 'contain' })

    await toggle.setValue(false)
    emitted = wrapper.emitted('update:openProfile')!
    expect(last(emitted)[0]).toBeNull()
  })

  it('shows the one-off config fields only while the one-off card is enabled', async () => {
    mountSelector()
    expect(wrapper.find('[data-testid="open-profile-fields"]').exists()).toBe(false)

    await wrapper.find('[data-testid="open-profile-option"] input[type="checkbox"]').setValue(true)
    expect(wrapper.find('[data-testid="open-profile-fields"]').exists()).toBe(true)
  })

  it('unchecks the one-off card when the parent clears openProfile (two-way v-model)', async () => {
    mountSelector()
    await wrapper.find('[data-testid="open-profile-option"] input[type="checkbox"]').setValue(true)
    expect(wrapper.find('[data-testid="open-profile-fields"]').exists()).toBe(true)

    await wrapper.setProps({ openProfile: null })
    expect(wrapper.find('[data-testid="open-profile-fields"]').exists()).toBe(false)
  })

  it('hides the name filter until there are more than 8 Profiles, then filters', async () => {
    for (let i = 1; i <= 8; i++) seed(`profile-${i}`)
    mountSelector()
    expect(wrapper.find('[data-testid="profile-filter"]').exists()).toBe(false)

    wrapper.unmount()
    seed('zzz-extra')
    mountSelector()
    expect(wrapper.find('[data-testid="profile-filter"]').exists()).toBe(true)

    await wrapper.find('[data-testid="profile-filter"]').setValue('zzz')
    const cards = wrapper.findAll('[data-testid="profile-option"]')
    expect(cards).toHaveLength(1)
    expect(cards[0]!.text()).toContain('zzz-extra')
  })

  it('offers a prominent create button and opens the New Profile dialog when there are no Profiles', async () => {
    mountSelector()
    expect(wrapper.find('[data-testid="profile-option"]').exists()).toBe(false)

    const createButton = wrapper
      .findAll('button')
      .find((b) => b.text().includes('Create your first Profile'))!
    await createButton.trigger('click')
    await wrapper.vm.$nextTick()

    expect(document.body.querySelector('[data-testid="profile-form"]')).not.toBeNull()
  })

  it('auto-selects a Profile created through the dialog', async () => {
    mountSelector()
    const createButton = wrapper
      .findAll('button')
      .find((b) => b.text().includes('Create your first Profile'))!
    await createButton.trigger('click')
    await wrapper.vm.$nextTick()

    const form = document.body.querySelector('[data-testid="profile-form"]')!
    const nameInput = form.querySelector('input[name="name"]') as HTMLInputElement
    nameInput.value = 'from-dialog'
    nameInput.dispatchEvent(new Event('input'))
    form.dispatchEvent(new Event('submit'))
    await wrapper.vm.$nextTick()

    const emitted = wrapper.emitted('update:selectedProfileIds')
    expect(emitted).toBeTruthy()
    expect(last(emitted!)[0]).toHaveLength(1)
  })
})

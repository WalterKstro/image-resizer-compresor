import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ProfilesView from '../components/ProfilesView.vue'
import { __resetProfilesForTests } from '../composables/useProfiles'

describe('ProfilesView', () => {
  beforeEach(() => {
    localStorage.clear()
    // useProfiles() holds a module-level singleton so state is shared across
    // components — clearing localStorage alone doesn't reset it.
    __resetProfilesForTests()
  })

  it('rejects creating a Profile named "custom" with a clear validation message and does not add it', async () => {
    const wrapper = mount(ProfilesView)

    await wrapper.find('input[name="name"]').setValue('custom')
    await wrapper.find('[data-testid="profile-form"]').trigger('submit.prevent')

    expect(wrapper.text().toLowerCase()).toContain('reserved')
    expect(wrapper.findAll('[data-testid="profile-row"]')).toHaveLength(0)
  })

  it('rejects creating a Profile named "open" (case-insensitive) with a clear validation message', async () => {
    const wrapper = mount(ProfilesView)

    await wrapper.find('input[name="name"]').setValue('OPEN')
    await wrapper.find('[data-testid="profile-form"]').trigger('submit.prevent')

    expect(wrapper.text().toLowerCase()).toContain('reserved')
    expect(wrapper.findAll('[data-testid="profile-row"]')).toHaveLength(0)
  })

  it('creates a Profile and lists it with a spec summary, then resets the form', async () => {
    const wrapper = mount(ProfilesView)

    await wrapper.find('input[name="name"]').setValue('thumbnail')
    await wrapper.find('[data-testid="profile-form"]').trigger('submit.prevent')

    const rows = wrapper.findAll('[data-testid="profile-row"]')
    expect(rows).toHaveLength(1)
    expect(rows[0]!.text()).toContain('thumbnail')
    // Contain (the default) is shown as an upper bound.
    expect(rows[0]!.text()).toContain('≤1920×1080')
    expect((wrapper.find('input[name="name"]').element as HTMLInputElement).value).toBe('')
  })

  it('loads an existing Profile into the form for editing', async () => {
    const wrapper = mount(ProfilesView)
    await wrapper.find('input[name="name"]').setValue('banner')
    await wrapper.find('[data-testid="profile-form"]').trigger('submit.prevent')

    await wrapper.get('[data-testid="profile-row"] button').trigger('click') // "Edit"

    expect((wrapper.find('input[name="name"]').element as HTMLInputElement).value).toBe('banner')
    expect(wrapper.text()).toContain('Save')
  })
})

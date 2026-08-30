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
    await wrapper.find('form').trigger('submit.prevent')

    expect(wrapper.text().toLowerCase()).toContain('reserved')
    expect(wrapper.findAll('[data-testid="profile-row"]')).toHaveLength(0)
  })

  it('rejects creating a Profile named "open" (case-insensitive) with a clear validation message', async () => {
    const wrapper = mount(ProfilesView)

    await wrapper.find('input[name="name"]').setValue('OPEN')
    await wrapper.find('form').trigger('submit.prevent')

    expect(wrapper.text().toLowerCase()).toContain('reserved')
    expect(wrapper.findAll('[data-testid="profile-row"]')).toHaveLength(0)
  })

  it('shows the Pad colour field only when the Fit mode is Pad', async () => {
    const wrapper = mount(ProfilesView)

    expect(wrapper.find('input[name="padColor"]').exists()).toBe(false)

    // form.fit is not a plain <input>; drive it through the component instance.
    ;(wrapper.vm as unknown as { form: { fit: string } }).form.fit = 'pad'
    await wrapper.vm.$nextTick()

    expect(wrapper.find('input[name="padColor"]').exists()).toBe(true)
  })
})

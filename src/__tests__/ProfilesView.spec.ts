import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ProfilesView from '../components/ProfilesView.vue'

describe('ProfilesView', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('rejects creating a Profile named "custom" with a clear validation message and does not add it', async () => {
    const wrapper = mount(ProfilesView)

    await wrapper.find('input[name="name"]').setValue('custom')
    await wrapper.find('form').trigger('submit.prevent')

    expect(wrapper.text().toLowerCase()).toContain('reserved')
    expect(wrapper.findAll('li')).toHaveLength(0)
  })

  it('rejects creating a Profile named "open" (case-insensitive) with a clear validation message', async () => {
    const wrapper = mount(ProfilesView)

    await wrapper.find('input[name="name"]').setValue('OPEN')
    await wrapper.find('form').trigger('submit.prevent')

    expect(wrapper.text().toLowerCase()).toContain('reserved')
    expect(wrapper.findAll('li')).toHaveLength(0)
  })
})

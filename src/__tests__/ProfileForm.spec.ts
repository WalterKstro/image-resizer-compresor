import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ProfileForm from '../components/ProfileForm.vue'
import ProfileFields from '../components/ProfileFields.vue'
import type { Profile, ProfileInput } from '../types/profile'

const SAVED: Profile = {
  id: 'p1',
  name: 'banner',
  width: 1200,
  height: 628,
  fit: 'cover',
  format: 'webp',
  compressionLevel: 72,
}

describe('ProfileForm', () => {
  it('emits submit with the full Profile input on submit', async () => {
    const wrapper = mount(ProfileForm)

    await wrapper.find('input[name="name"]').setValue('thumbnail')
    await wrapper.find('[data-testid="profile-form"]').trigger('submit.prevent')

    const submitted = wrapper.emitted('submit')?.[0]?.[0] as ProfileInput
    expect(submitted).toMatchObject({ name: 'thumbnail', width: 1920, height: 1080, fit: 'contain' })
  })

  it('pre-fills the fields from initialValue when editing', () => {
    const wrapper = mount(ProfileForm, { props: { initialValue: SAVED } })

    expect((wrapper.find('input[name="name"]').element as HTMLInputElement).value).toBe('banner')
    expect(wrapper.findComponent(ProfileFields).props('modelValue')).toMatchObject({
      width: 1200,
      height: 628,
      fit: 'cover',
      format: 'webp',
      compressionLevel: 72,
    })
  })

  it('shows a Cancel button only when showCancel is set, and emits cancel', async () => {
    const without = mount(ProfileForm)
    expect(without.text()).not.toContain('Cancel')

    const wrapper = mount(ProfileForm, { props: { showCancel: true } })
    const cancel = wrapper.findAll('button').find((b) => b.text() === 'Cancel')!
    await cancel.trigger('click')
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  })

  it('renders the error message passed by the parent', () => {
    const wrapper = mount(ProfileForm, { props: { error: 'Profile name is required.' } })
    expect(wrapper.text()).toContain('Profile name is required.')
  })
})

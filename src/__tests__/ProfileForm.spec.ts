import { describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ProfileForm from '../components/ProfileForm.vue'
import ProfileFields from '../components/ProfileFields.vue'
import type { Profile, ProfileInput } from '../types/profile'

const last = <T>(items: T[]): T => items[items.length - 1]!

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
    expect(submitted).toMatchObject({
      name: 'thumbnail',
      width: 1920,
      height: 1080,
      fit: 'contain',
    })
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

describe('ProfileForm — field errors', () => {
  it('flags a missing name under the field, and clears it once a name is typed', async () => {
    const wrapper = mount(ProfileForm)

    await wrapper.find('[data-testid="profile-form"]').trigger('submit.prevent')

    expect(wrapper.emitted('submit')).toBeUndefined()
    const name = wrapper.find('input[name="name"]')
    expect(name.attributes('aria-invalid')).toBe('true')
    expect(wrapper.text()).toContain('Give the Profile a name.')

    await name.setValue('thumbnail')
    expect(wrapper.text()).not.toContain('Give the Profile a name.')
  })

  it('flags a name that can’t be a folder name, under the field', async () => {
    const wrapper = mount(ProfileForm, { props: { initialValue: { ...SAVED, name: 'web/large' } } })

    await wrapper.find('[data-testid="profile-form"]').trigger('submit.prevent')

    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.text()).toContain('A Profile name can’t contain / \\ : * ? " < > |')
  })

  it('flags an empty width under the width field', async () => {
    const wrapper = mount(ProfileForm, { props: { initialValue: SAVED } })

    wrapper.findAllComponents({ name: 'InputNumber' })[0]!.vm.$emit('update:modelValue', null)
    await wrapper.vm.$nextTick()
    await wrapper.find('[data-testid="profile-form"]').trigger('submit.prevent')

    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.find('[data-testid="width-error"]').text()).toBe(
      'Use a whole number of pixels, 1 or more.',
    )
  })

  it('flags a Pad Colour that is neither hex nor transparent', async () => {
    const wrapper = mount(ProfileForm, {
      props: { initialValue: { ...SAVED, fit: 'pad', padColor: 'blue' } },
    })

    await wrapper.find('[data-testid="profile-form"]').trigger('submit.prevent')

    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.find('[data-testid="pad-color-error"]').text()).toBe(
      'Use a hex colour like #ffffff, or transparent.',
    )
  })

  it('hides the parent’s error once the form is edited again', async () => {
    const wrapper = mount(ProfileForm, {
      props: { initialValue: SAVED, error: 'A Profile named “banner” already exists.' },
    })
    expect(wrapper.text()).toContain('already exists')

    await wrapper.find('input[name="name"]').setValue('banner 2')
    expect(wrapper.text()).not.toContain('already exists')
  })
})

describe('ProfileForm — keyboard', () => {
  it('saves with Cmd+Enter or Ctrl+Enter from any field', async () => {
    const wrapper = mount(ProfileForm, { props: { initialValue: SAVED } })

    await wrapper.find('input[name="name"]').trigger('keydown', { key: 'Enter', metaKey: true })
    expect(wrapper.emitted('submit')).toHaveLength(1)

    await wrapper.find('input[name="name"]').trigger('keydown', { key: 'Enter', ctrlKey: true })
    expect(wrapper.emitted('submit')).toHaveLength(2)
  })

  it('saves the number still being typed, not the one from before', async () => {
    const wrapper = mount(ProfileForm, { props: { initialValue: SAVED }, attachTo: document.body })
    // PrimeVue's InputNumber commits a typed value only when it loses focus.
    const width = wrapper.findAll('.p-inputnumber input')[0]!
    ;(width.element as HTMLInputElement).focus()
    ;(width.element as HTMLInputElement).value = '1920'

    await width.trigger('keydown', { key: 'Enter', metaKey: true })
    await flushPromises()

    expect(last(wrapper.emitted('submit')!)[0]).toMatchObject({ width: 1920 })
    wrapper.unmount()
  })
})

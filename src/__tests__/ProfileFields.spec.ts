import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ProfileFields from '../components/ProfileFields.vue'
import { emptyProfileConfig, type ProfileConfig } from '../types/profile'

const last = <T>(items: T[]): T => items[items.length - 1]!

function mountFields(config: ProfileConfig = emptyProfileConfig()) {
  return mount(ProfileFields, { props: { modelValue: config, 'onUpdate:modelValue': () => {} } })
}

describe('ProfileFields', () => {
  it('hides the Pad colour field unless the Fit Mode is Pad', async () => {
    const contain = mountFields(emptyProfileConfig())
    expect(contain.find('input[name="padColor"]').exists()).toBe(false)

    const pad = mountFields({ ...emptyProfileConfig(), fit: 'pad' })
    expect(pad.find('input[name="padColor"]').exists()).toBe(true)
  })

  it('emits a merged config object when a field changes (no prop mutation)', async () => {
    const config = emptyProfileConfig()
    const wrapper = mount(ProfileFields, {
      props: { modelValue: config, 'onUpdate:modelValue': () => {} },
    })

    // First InputNumber is Width; emit its value change directly to avoid
    // PrimeVue's debounced keyboard handling in jsdom.
    const width = wrapper.findAllComponents({ name: 'InputNumber' })[0]!
    width.vm.$emit('update:modelValue', 800)
    await wrapper.vm.$nextTick()

    const emitted = wrapper.emitted('update:modelValue')
    expect(emitted).toBeTruthy()
    const latest = last(emitted!)[0] as ProfileConfig
    expect(latest.width).toBe(800)
    expect(latest.height).toBe(config.height)
    // original prop object is untouched
    expect(config.width).toBe(1920)
  })
})

import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ProfileFields from '../components/ProfileFields.vue'
import { emptyProfileConfig, type ProfileConfig } from '../types/profile'

const last = <T>(items: T[]): T => items[items.length - 1]!

function mountFields(config: ProfileConfig = emptyProfileConfig()) {
  return mount(ProfileFields, { props: { modelValue: config, 'onUpdate:modelValue': () => {} } })
}

describe('ProfileFields', () => {
  it('labels its fields in the domain’s words', () => {
    const wrapper = mountFields({ ...emptyProfileConfig(), fit: 'pad', padColor: '#ffffff' })
    const labels = wrapper.findAll('label').map((l) => l.text())
    expect(labels).toContain('Fit Mode')
    expect(labels).toContain('Pad Colour')
  })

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

describe('ProfileFields — what the 0–100 dial means', () => {
  it('is Quality for lossy formats: higher is a better image and a larger file', () => {
    for (const format of ['jpeg', 'webp', 'avif'] as const) {
      const wrapper = mountFields({ ...emptyProfileConfig(), format })
      expect(wrapper.text()).toContain('Quality')
      expect(wrapper.text()).toContain('Higher = better image, larger file')
      expect(wrapper.text()).not.toContain('Compression level')
    }
  })

  it('is Compression effort for PNG, which is always lossless', () => {
    const wrapper = mountFields({ ...emptyProfileConfig(), format: 'png' })
    expect(wrapper.text()).toContain('Compression effort')
    expect(wrapper.text()).toContain('Higher = smaller file, slower. PNG is always lossless.')
  })
})

describe('ProfileFields — choosing quickly', () => {
  it('shows all four Fit Modes at once and switches with one click', async () => {
    const wrapper = mountFields()

    const options = wrapper.find('[data-testid="fit-mode"]').findAll('button')
    expect(options.map((o) => o.text())).toEqual(['Contain', 'Cover', 'Pad', 'Stretch'])

    await options[1]!.trigger('click')
    expect((last(wrapper.emitted('update:modelValue')!)[0] as ProfileConfig).fit).toBe('cover')
  })

  it('offers a colour swatch for the Pad Colour that writes a hex value', async () => {
    const wrapper = mountFields({ ...emptyProfileConfig(), fit: 'pad', padColor: '#ffffff' })

    const picker = wrapper.findComponent({ name: 'ColorPicker' })
    expect(picker.exists()).toBe(true)
    picker.vm.$emit('update:modelValue', '1a2b3c')
    await wrapper.vm.$nextTick()

    expect((last(wrapper.emitted('update:modelValue')!)[0] as ProfileConfig).padColor).toBe(
      '#1a2b3c',
    )
  })
})

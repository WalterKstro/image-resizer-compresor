import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import App from '../App.vue'
import { __resetProfilesForTests, useProfiles } from '../composables/useProfiles'

let wrapper: VueWrapper

describe('App — light table shell', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetProfilesForTests()
  })

  afterEach(() => {
    wrapper?.unmount()
  })

  it('has a header with the title, the Profiles button and the theme toggle', () => {
    wrapper = mount(App)

    const header = wrapper.find('header')
    expect(header.find('h1').text()).toBe('Image Resizer')
    expect(header.findAll('button').some((b) => b.text().includes('Profiles'))).toBe(true)
    expect(header.find('[aria-label="Switch to dark mode"]').exists()).toBe(true)
  })

  it('opens on an empty light table with the Job bar below it', () => {
    wrapper = mount(App)

    expect(wrapper.text()).toContain('Drop images here')
    expect(wrapper.find('[data-testid="job-bar"]').exists()).toBe(true)
  })

  it('has exactly one primary action on screen: Process', () => {
    useProfiles().createProfile({
      name: 'web',
      width: 1920,
      height: 1080,
      fit: 'contain',
      format: 'jpeg',
      compressionLevel: 80,
    })
    wrapper = mount(App)

    const primary = wrapper
      .findAll('button.p-button')
      .filter((b) => !/p-button-(secondary|text|outlined|link|danger)/.test(b.classes().join(' ')))
    expect(primary.map((b) => b.text())).toEqual(['Process'])
  })
})

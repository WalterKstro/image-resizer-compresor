import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import ProfileChips from '../components/ProfileChips.vue'
import { __resetProfilesForTests, useProfiles } from '../composables/useProfiles'

let wrapper: VueWrapper

function seed(...names: string[]) {
  for (const name of names) {
    const result = useProfiles().createProfile({
      name,
      width: 100,
      height: 100,
      fit: 'contain',
      format: 'jpeg',
      compressionLevel: 80,
    })
    if (!result.ok) throw new Error(result.error)
  }
}

const chipButtons = () => wrapper.findAll<HTMLButtonElement>('[data-testid="profile-chip"]')
const tabStops = () => chipButtons().filter((chip) => chip.attributes('tabindex') !== '-1')

describe('ProfileChips — keyboard', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetProfilesForTests()
  })

  afterEach(() => wrapper?.unmount())

  it('is one Tab stop, moved with the arrow keys', async () => {
    seed('a', 'b', 'c')
    wrapper = mount(ProfileChips, { attachTo: document.body })

    expect(tabStops().map((chip) => chip.text())).toEqual([expect.stringContaining('a')])

    chipButtons()[0]!.element.focus()
    await chipButtons()[0]!.trigger('keydown', { key: 'ArrowRight' })
    expect(document.activeElement).toBe(chipButtons()[1]!.element)
    expect(tabStops()).toHaveLength(1)

    await chipButtons()[1]!.trigger('keydown', { key: 'End' })
    expect(document.activeElement).toBe(chipButtons()[2]!.element)

    await chipButtons()[2]!.trigger('keydown', { key: 'ArrowRight' })
    expect(document.activeElement).toBe(chipButtons()[0]!.element)

    await chipButtons()[0]!.trigger('keydown', { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(chipButtons()[2]!.element)
  })
})

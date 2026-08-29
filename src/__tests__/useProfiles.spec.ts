import { beforeEach, describe, expect, it } from 'vitest'
import { __resetProfilesForTests, useProfiles } from '../composables/useProfiles'

describe('useProfiles', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetProfilesForTests()
  })

  it('shares Profile state across every caller (module-level singleton)', () => {
    const a = useProfiles()
    const b = useProfiles()

    const result = a.createProfile({ name: 'shared', maxWidth: 100, maxHeight: 100, format: 'jpeg', compressionLevel: 80 })

    expect(result.ok).toBe(true)
    expect(b.profiles.value).toHaveLength(1)
    expect(b.profiles.value[0]!.name).toBe('shared')
  })

  it('rejects creating a Profile with a blank name', () => {
    const { createProfile, profiles } = useProfiles()

    const result = createProfile({ name: '   ', maxWidth: 100, maxHeight: 100, format: 'jpeg', compressionLevel: 80 })

    expect(result.ok).toBe(false)
    expect(profiles.value).toHaveLength(0)
  })
})

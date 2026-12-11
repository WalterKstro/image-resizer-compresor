import { beforeEach, describe, expect, it } from 'vitest'
import { __resetProfilesForTests, useProfiles } from '../composables/useProfiles'
import type { ProfileInput } from '../types/profile'

const STORAGE_KEY = 'image-resizer:profiles'

function validInput(overrides: Partial<ProfileInput> = {}): ProfileInput {
  return {
    name: 'shared',
    width: 100,
    height: 100,
    fit: 'contain',
    format: 'jpeg',
    compressionLevel: 80,
    ...overrides,
  }
}

describe('useProfiles', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetProfilesForTests()
  })

  it('shares Profile state across every caller (module-level singleton)', () => {
    const a = useProfiles()
    const b = useProfiles()

    const result = a.createProfile(validInput({ name: 'shared' }))

    expect(result.ok).toBe(true)
    expect(b.profiles.value).toHaveLength(1)
    expect(b.profiles.value[0]!.name).toBe('shared')
  })

  it('rejects creating a Profile with a blank name', () => {
    const { createProfile, profiles } = useProfiles()

    const result = createProfile(validInput({ name: '   ' }))

    expect(result.ok).toBe(false)
    expect(profiles.value).toHaveLength(0)
  })

  it.each(['a/b', '..', 'x*y'])(
    'rejects the name %s, which would not be a plain folder name in the ZIP',
    (name) => {
      const { createProfile, profiles } = useProfiles()

      expect(createProfile(validInput({ name })).ok).toBe(false)
      expect(profiles.value).toHaveLength(0)
    },
  )

  it('keeps names unique, ignoring case and surrounding spaces', () => {
    const { createProfile, updateProfile } = useProfiles()
    const web = createProfile(validInput({ name: 'Web' }))
    const thumb = createProfile(validInput({ name: 'Thumb' }))
    if (!web.ok || !thumb.ok) throw new Error('setup failed')

    const twin = createProfile(validInput({ name: ' web ' }))
    expect(twin).toEqual({
      ok: false,
      error: 'Another Profile is already called “Web”.',
      field: 'name',
    })
    expect(updateProfile(thumb.profile.id, validInput({ name: 'WEB' })).ok).toBe(false)
    expect(updateProfile(web.profile.id, validInput({ name: 'web' })).ok).toBe(true)
  })

  it('rejects an unknown Fit Mode', () => {
    const { createProfile, profiles } = useProfiles()

    const result = createProfile(validInput({ fit: 'bogus' as never }))

    expect(result.ok).toBe(false)
    expect(profiles.value).toHaveLength(0)
  })

  it('rejects a Pad Profile with an invalid Pad Colour', () => {
    const { createProfile } = useProfiles()

    const result = createProfile(validInput({ fit: 'pad', padColor: 'notacolor' }))

    expect(result.ok).toBe(false)
  })

  it('rejects an unsupported output format', () => {
    const { createProfile, profiles } = useProfiles()

    const result = createProfile(validInput({ format: 'tiff' as never }))

    expect(result.ok).toBe(false)
    expect(profiles.value).toHaveLength(0)
  })

  it('rejects a compression level outside 0–100', () => {
    const { createProfile } = useProfiles()

    expect(createProfile(validInput({ compressionLevel: 150 })).ok).toBe(false)
    expect(createProfile(validInput({ compressionLevel: -1 })).ok).toBe(false)
  })

  it('drops padColor from a non-Pad Profile', () => {
    const { createProfile, profiles } = useProfiles()

    createProfile(validInput({ fit: 'contain', padColor: '#123456' }))

    expect(profiles.value[0]).not.toHaveProperty('padColor')
  })

  it('migrates a pre-ADR-0007 Profile: maxWidth/maxHeight -> width/height, adds fit: contain', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        { id: 'legacy-1', name: 'old', maxWidth: 800, maxHeight: 600, format: 'jpeg', compressionLevel: 70 },
      ]),
    )
    __resetProfilesForTests()

    const { profiles } = useProfiles()
    const migrated = profiles.value[0]!

    expect(migrated).toMatchObject({ id: 'legacy-1', name: 'old', width: 800, height: 600, fit: 'contain' })
    expect(migrated).not.toHaveProperty('maxWidth')
    expect(migrated).not.toHaveProperty('maxHeight')

    // migration is written back to storage
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as unknown[]
    expect(stored[0]).not.toHaveProperty('maxWidth')
  })
})

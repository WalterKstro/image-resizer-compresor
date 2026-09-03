import { describe, expect, it } from 'vitest'
import { profileBadges } from '../utils/profileBadges'
import type { ProfileBadgeSource } from '../utils/profileBadges'

function source(overrides: Partial<ProfileBadgeSource> = {}): ProfileBadgeSource {
  return {
    width: 1920,
    height: 1080,
    fit: 'cover',
    format: 'jpeg',
    compressionLevel: 80,
    ...overrides,
  }
}

describe('profileBadges', () => {
  it('shows exact dimensions for exact-size Fit Modes', () => {
    expect(profileBadges(source({ fit: 'cover' })).dimensions).toBe('1920×1080')
    expect(profileBadges(source({ fit: 'pad' })).dimensions).toBe('1920×1080')
    expect(profileBadges(source({ fit: 'stretch' })).dimensions).toBe('1920×1080')
  })

  it('marks Contain dimensions as an upper bound', () => {
    expect(profileBadges(source({ fit: 'contain' })).dimensions).toBe('≤1920×1080')
  })

  it('formats format and quality badges', () => {
    const badges = profileBadges(source({ format: 'webp', compressionLevel: 55 }))
    expect(badges.format).toBe('WEBP')
    expect(badges.quality).toBe('q55')
  })

  it('uses the human Fit Mode label', () => {
    expect(profileBadges(source({ fit: 'contain' })).fit).toBe('Contain')
    expect(profileBadges(source({ fit: 'cover' })).fit).toBe('Cover')
  })
})

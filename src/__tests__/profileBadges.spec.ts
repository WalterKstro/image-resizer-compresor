import { describe, expect, it } from 'vitest'
import { profileBadges, profileDetails } from '../utils/profileBadges'
import type { ProfileConfig } from '../types/profile'

function source(overrides: Partial<ProfileConfig> = {}): ProfileConfig {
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

describe('profileDetails — the one-line description behind a Profile chip', () => {
  it('spells out size, Fit Mode, format and quality', () => {
    expect(profileDetails(source({ fit: 'contain', compressionLevel: 80 }))).toBe(
      '≤1920×1080 · Contain · JPEG · quality 80',
    )
  })

  it('adds the Pad Colour for Pad', () => {
    expect(profileDetails(source({ fit: 'pad', padColor: '#000000' }))).toBe(
      '1920×1080 · Pad #000000 · JPEG · quality 80',
    )
  })
})

describe('profileDetails — PNG', () => {
  it('calls the dial effort, not quality, since PNG is lossless', () => {
    expect(profileDetails(source({ fit: 'contain', format: 'png', compressionLevel: 60 }))).toBe(
      '≤1920×1080 · Contain · PNG · lossless, effort 60',
    )
  })
})

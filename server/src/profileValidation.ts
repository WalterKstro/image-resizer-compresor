import { FIT_MODES } from './imageProcessing.js'
import type { NamedProfile } from './jobProcessor.js'

// Keep in sync with src/types/profile.ts's RESERVED_NAMES — frontend and
// backend are separate packages with no shared module, so this list is
// duplicated by necessity. See ticket 03 code-review Comments.
const RESERVED_NAMES = new Set(['custom', 'open'])

// Mirrors src/types/profile.ts's isValidPadColor — duplicated for the same
// reason as RESERVED_NAMES (separate frontend/backend packages).
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

function isPositiveInteger(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

function isValidPadColor(value: unknown): boolean {
  return typeof value === 'string' && (value.toLowerCase() === 'transparent' || HEX_COLOR.test(value))
}

// A Profile entry with no name, or a name that's empty/whitespace-only, is
// the Open Profile — must agree with jobProcessor.ts's folder assignment.
export function isOpenProfileEntry(profile: NamedProfile): boolean {
  return !profile.name || profile.name.trim().length === 0
}

export function validateProfiles(profiles: unknown): string | null {
  if (!Array.isArray(profiles) || profiles.length === 0) {
    return 'profiles must contain at least one entry'
  }

  const namedProfiles = profiles as NamedProfile[]

  for (const profile of namedProfiles) {
    if (profile.name !== undefined && profile.name !== null && typeof profile.name !== 'string') {
      return 'each Profile name must be a string'
    }
    if (!isPositiveInteger(profile.width) || !isPositiveInteger(profile.height)) {
      return 'each Profile must have a positive integer width and height'
    }
    if (profile.fit !== undefined && !FIT_MODES.includes(profile.fit)) {
      return `Profile fit must be one of: ${FIT_MODES.join(', ')}`
    }
    if (profile.padColor !== undefined && !isValidPadColor(profile.padColor)) {
      return 'Profile padColor must be a hex colour (#rgb or #rrggbb) or "transparent"'
    }
  }

  const reserved = namedProfiles.find(
    (profile) => !isOpenProfileEntry(profile) && RESERVED_NAMES.has(profile.name!.trim().toLowerCase()),
  )
  if (reserved) {
    return `Profile name "${reserved.name}" is reserved for the Open Profile's output folder`
  }

  const openProfileCount = namedProfiles.filter(isOpenProfileEntry).length
  if (openProfileCount > 1) {
    return 'at most one Open Profile (an entry with no name) is allowed per Job'
  }

  const namedOnly = namedProfiles.filter((profile) => !isOpenProfileEntry(profile))
  const seenNames = new Set<string>()
  for (const profile of namedOnly) {
    const normalized = profile.name!.trim().toLowerCase()
    if (seenNames.has(normalized)) {
      return `Profile name "${profile.name}" is used more than once in this Job`
    }
    seenNames.add(normalized)
  }

  return null
}

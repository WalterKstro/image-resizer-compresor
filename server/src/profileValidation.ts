import type { NamedProfile } from './jobProcessor.js'

// Keep in sync with src/types/profile.ts's RESERVED_NAMES — frontend and
// backend are separate packages with no shared module, so this list is
// duplicated by necessity. See ticket 03 code-review Comments.
const RESERVED_NAMES = new Set(['custom', 'open'])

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

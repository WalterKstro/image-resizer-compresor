import { isReservedProfileName, validateProfileConfig } from './profileSchema.js'
import { isOpenProfileEntry, type NamedProfile } from './jobArchive.js'

export function validateProfiles(profiles: unknown): string | null {
  if (!Array.isArray(profiles) || profiles.length === 0) {
    return 'profiles must contain at least one entry'
  }

  const namedProfiles = profiles as NamedProfile[]

  for (const profile of namedProfiles) {
    if (profile.name !== undefined && profile.name !== null && typeof profile.name !== 'string') {
      return 'each Profile name must be a string'
    }
    const configError = validateProfileConfig(profile)
    if (configError) {
      return configError
    }
  }

  const reserved = namedProfiles.find(
    (profile) => !isOpenProfileEntry(profile) && isReservedProfileName(profile.name!),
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

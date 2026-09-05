import { validateProfileConfig } from './profileSchema.js'
import type { NamedProfile } from './jobArchive.js'

export function validateProfiles(profiles: unknown): string | null {
  if (!Array.isArray(profiles) || profiles.length === 0) {
    return 'profiles must contain at least one entry'
  }

  const namedProfiles = profiles as NamedProfile[]

  for (const profile of namedProfiles) {
    if (typeof profile.name !== 'string' || profile.name.trim().length === 0) {
      return 'each Profile must have a name'
    }
    const configError = validateProfileConfig(profile)
    if (configError) {
      return configError
    }
  }

  const seenNames = new Set<string>()
  for (const profile of namedProfiles) {
    const normalized = profile.name.trim().toLowerCase()
    if (seenNames.has(normalized)) {
      return `Profile name "${profile.name}" is used more than once in this Job`
    }
    seenNames.add(normalized)
  }

  return null
}

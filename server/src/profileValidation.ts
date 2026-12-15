import { validateConversion, validateProfileConfig } from './profileSchema.js'
import { profileNameError } from './filenamePrefix.js'
import type { NamedProfile } from './jobResult.js'

export function validateProfiles(profiles: unknown): string | null {
  if (!Array.isArray(profiles) || profiles.length === 0) {
    return 'profiles must contain at least one entry'
  }

  const namedProfiles = profiles as NamedProfile[]

  for (const profile of namedProfiles) {
    if (!profile || typeof profile !== 'object') return 'Invalid output settings.'
    if ('originalSize' in profile && (profile.originalSize !== true || profiles.length !== 1)) {
      return 'Choose either original size or resize Profiles.'
    }
    const nameError = profileNameError(profile.name)
    if (nameError) {
      return nameError
    }
    const configError = 'originalSize' in profile
      ? validateConversion(profile)
      : validateProfileConfig(profile)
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

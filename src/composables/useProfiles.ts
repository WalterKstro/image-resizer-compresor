import { ref } from 'vue'
import { isReservedProfileName, type Profile, type ProfileInput } from '../types/profile'

const STORAGE_KEY = 'image-resizer:profiles'

type MutationResult = { ok: true } | { ok: false; error: string }

function loadProfiles(): Profile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Profile[]) : []
  } catch {
    return []
  }
}

function reservedNameError(name: string): string {
  return `"${name}" is reserved for the Open Profile's output folder and can't be used as a Profile name.`
}

// Module-level singleton: every caller must share one reactive list, so a
// Profile created in one component (e.g. ProfilesView) is immediately
// visible in another (e.g. JobSubmissionView) without a page reload.
const profiles = ref<Profile[]>(loadProfiles())

// Test-only: re-syncs the singleton from localStorage. Without this, a test
// clearing localStorage in beforeEach doesn't reset the in-memory profiles
// list, since it was only loaded once at module import time.
export function __resetProfilesForTests(): void {
  profiles.value = loadProfiles()
}

export function useProfiles() {
  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles.value))
  }

  function validate(input: ProfileInput): string | null {
    if (input.name.trim().length === 0) {
      return 'Profile name is required.'
    }
    if (isReservedProfileName(input.name)) {
      return reservedNameError(input.name)
    }
    return null
  }

  function createProfile(input: ProfileInput): MutationResult {
    const validationError = validate(input)
    if (validationError) {
      return { ok: false, error: validationError }
    }
    profiles.value.push({ ...input, id: crypto.randomUUID() })
    persist()
    return { ok: true }
  }

  function updateProfile(id: string, input: ProfileInput): MutationResult {
    const validationError = validate(input)
    if (validationError) {
      return { ok: false, error: validationError }
    }
    const index = profiles.value.findIndex((profile) => profile.id === id)
    if (index === -1) {
      return { ok: false, error: 'Profile not found' }
    }
    profiles.value[index] = { ...input, id }
    persist()
    return { ok: true }
  }

  function deleteProfile(id: string): void {
    profiles.value = profiles.value.filter((profile) => profile.id !== id)
    persist()
  }

  return { profiles, createProfile, updateProfile, deleteProfile }
}

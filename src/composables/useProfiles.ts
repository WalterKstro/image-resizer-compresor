import { ref } from 'vue'
import { profileNameError } from '@shared/filenamePrefix'
import {
  isFitMode,
  normalizeProfileConfig,
  validateProfileConfig,
  type FitMode,
  type Profile,
  type ProfileInput,
} from '../types/profile'

const STORAGE_KEY = 'image-resizer:profiles'

// `field: 'name'` when the name is what's wrong, so the form can show it there.
type Failure = { ok: false; error: string; field?: 'name' }
type MutationResult = { ok: true } | Failure
type CreateResult = { ok: true; profile: Profile } | Failure

// One-time migration of Profiles saved before ADR-0007: `maxWidth`/`maxHeight`
// become `width`/`height`, and a `fit` of `contain` is added. Defensive —
// a partial or garbage entry is passed through as best it can be rather than
// throwing and wiping the whole list.
function migrateProfile(raw: Record<string, unknown>): Record<string, unknown> {
  const migrated: Record<string, unknown> = { ...raw }

  if (migrated.width === undefined && 'maxWidth' in migrated) {
    migrated.width = migrated.maxWidth
  }
  if (migrated.height === undefined && 'maxHeight' in migrated) {
    migrated.height = migrated.maxHeight
  }
  delete migrated.maxWidth
  delete migrated.maxHeight

  if (!isFitMode(migrated.fit)) {
    migrated.fit = 'contain' satisfies FitMode
  }

  return migrated
}

function loadProfiles(): Profile[] {
  let raw: string | null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    return []
  }
  if (!raw) return []

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []

  const migrated = parsed.map((entry) =>
    entry && typeof entry === 'object' ? migrateProfile(entry as Record<string, unknown>) : entry,
  ) as Profile[]

  if (JSON.stringify(migrated) !== raw) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated))
    } catch {
      // Non-fatal: the in-memory list is migrated regardless.
    }
  }

  return migrated
}

// Module-level singleton: every caller must share one reactive list, so a
// Profile created via the dialog in JobSubmissionView is immediately
// visible in ProfileSelector's card list without a page reload.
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

  // Names become folders in the ZIP, and macOS/Windows treat "Web" and "web"
  // as the same folder, so they must differ ignoring case and spaces.
  function nameTaken(name: string, exceptId?: string): Profile | undefined {
    const key = name.trim().toLowerCase()
    return profiles.value.find(
      (profile) => profile.id !== exceptId && profile.name.trim().toLowerCase() === key,
    )
  }

  function validate(input: ProfileInput, exceptId?: string): Failure | null {
    const nameProblem = profileNameError(input.name)
    if (nameProblem) return { ok: false, error: nameProblem, field: 'name' }
    const configProblem = validateProfileConfig(input)
    if (configProblem) return { ok: false, error: configProblem }
    const twin = nameTaken(input.name, exceptId)
    return twin
      ? {
          ok: false,
          error: `Another Profile is already called “${twin.name.trim()}”.`,
          field: 'name',
        }
      : null
  }

  function createProfile(input: ProfileInput): CreateResult {
    const failure = validate(input)
    if (failure) return failure
    const profile: Profile = { ...normalizeProfileConfig(input), id: crypto.randomUUID() }
    profiles.value.push(profile)
    persist()
    return { ok: true, profile }
  }

  function updateProfile(id: string, input: ProfileInput): MutationResult {
    const failure = validate(input, id)
    if (failure) return failure
    const index = profiles.value.findIndex((profile) => profile.id === id)
    if (index === -1) {
      return { ok: false, error: 'Profile not found' }
    }
    profiles.value[index] = { ...normalizeProfileConfig(input), id }
    persist()
    return { ok: true }
  }

  function deleteProfile(id: string): void {
    profiles.value = profiles.value.filter((profile) => profile.id !== id)
    persist()
  }

  function deleteProfiles(ids: string[]): void {
    const idSet = new Set(ids)
    profiles.value = profiles.value.filter((profile) => !idSet.has(profile.id))
    persist()
  }

  return { profiles, createProfile, updateProfile, deleteProfile, deleteProfiles }
}

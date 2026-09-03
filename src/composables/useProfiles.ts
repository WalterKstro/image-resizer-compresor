import { ref } from 'vue'
import {
  FIT_MODES,
  isReservedProfileName,
  isValidPadColor,
  type FitMode,
  type Profile,
  type ProfileInput,
} from '../types/profile'

const STORAGE_KEY = 'image-resizer:profiles'

type MutationResult = { ok: true } | { ok: false; error: string }
type CreateResult = { ok: true; profile: Profile } | { ok: false; error: string }

const FIT_MODE_VALUES = new Set<string>(FIT_MODES.map((mode) => mode.value))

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

  if (typeof migrated.fit !== 'string' || !FIT_MODE_VALUES.has(migrated.fit)) {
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
    if (!Number.isInteger(input.width) || input.width <= 0 || !Number.isInteger(input.height) || input.height <= 0) {
      return 'Width and height must be positive whole numbers.'
    }
    if (!FIT_MODE_VALUES.has(input.fit)) {
      return 'Choose a valid Fit Mode.'
    }
    if (input.fit === 'pad' && input.padColor !== undefined && !isValidPadColor(input.padColor)) {
      return 'Pad Colour must be a hex colour (e.g. #ffffff) or "transparent".'
    }
    return null
  }

  // padColor is only meaningful for Pad — drop it otherwise so stored
  // Profiles and Job payloads don't carry a stale colour.
  function normalize(input: ProfileInput): ProfileInput {
    if (input.fit === 'pad') return input
    const { padColor: _dropped, ...rest } = input
    return rest
  }

  function createProfile(input: ProfileInput): CreateResult {
    const validationError = validate(input)
    if (validationError) {
      return { ok: false, error: validationError }
    }
    const profile: Profile = { ...normalize(input), id: crypto.randomUUID() }
    profiles.value.push(profile)
    persist()
    return { ok: true, profile }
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
    profiles.value[index] = { ...normalize(input), id }
    persist()
    return { ok: true }
  }

  function deleteProfile(id: string): void {
    profiles.value = profiles.value.filter((profile) => profile.id !== id)
    persist()
  }

  return { profiles, createProfile, updateProfile, deleteProfile }
}

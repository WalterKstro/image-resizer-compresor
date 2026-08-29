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

export function useProfiles() {
  const profiles = ref<Profile[]>(loadProfiles())

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles.value))
  }

  function createProfile(input: ProfileInput): MutationResult {
    if (isReservedProfileName(input.name)) {
      return { ok: false, error: reservedNameError(input.name) }
    }
    profiles.value.push({ ...input, id: crypto.randomUUID() })
    persist()
    return { ok: true }
  }

  function updateProfile(id: string, input: ProfileInput): MutationResult {
    if (isReservedProfileName(input.name)) {
      return { ok: false, error: reservedNameError(input.name) }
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

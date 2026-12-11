import { ref } from 'vue'
import type { Profile } from '../types/profile'

// Where Profiles are created and edited. A module-level singleton so the
// header's Profiles button and the Job bar open the same place.
const isOpen = ref(false)
const editing = ref<Profile | null>(null)

export function useProfilesPanel() {
  function openCreate() {
    editing.value = null
    isOpen.value = true
  }

  function openEdit(profile: Profile) {
    editing.value = profile
    isOpen.value = true
  }

  function close() {
    isOpen.value = false
    editing.value = null
  }

  return { isOpen, editing, openCreate, openEdit, close }
}

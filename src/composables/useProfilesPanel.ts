import { ref } from 'vue'
import type { Profile } from '../types/profile'

// The Profiles drawer's state. A module-level singleton so the header's
// Profiles button and the Job bar open the same drawer.
const isOpen = ref(false)
const view = ref<'list' | 'form'>('list')
const editing = ref<Profile | null>(null)

export function useProfilesPanel() {
  function openList() {
    view.value = 'list'
    editing.value = null
    isOpen.value = true
  }

  function openCreate() {
    view.value = 'form'
    editing.value = null
    isOpen.value = true
  }

  function openEdit(profile: Profile) {
    view.value = 'form'
    editing.value = profile
    isOpen.value = true
  }

  function backToList() {
    view.value = 'list'
    editing.value = null
  }

  function close() {
    isOpen.value = false
    view.value = 'list'
    editing.value = null
  }

  return { isOpen, view, editing, openList, openCreate, openEdit, backToList, close }
}

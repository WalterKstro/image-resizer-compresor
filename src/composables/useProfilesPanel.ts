import { ref } from 'vue'
import type { Profile, ProfileInput } from '../types/profile'

// The Profiles drawer's state. A module-level singleton so the header's
// Profiles button and the Job bar open the same drawer.
const isOpen = ref(false)
const view = ref<'list' | 'form'>('list')
const editing = ref<Profile | null>(null)
// Prefills a new Profile's form (Duplicate); nothing is saved until Create.
const draft = ref<ProfileInput | null>(null)
// Opened from the Job bar: creating the Profile returns to the Job.
const fromJob = ref(false)

export function useProfilesPanel() {
  function openList() {
    fromJob.value = false
    view.value = 'list'
    editing.value = null
    draft.value = null
    isOpen.value = true
  }

  function openCreate(prefill: ProfileInput | null = null, options: { fromJob?: boolean } = {}) {
    view.value = 'form'
    editing.value = null
    draft.value = prefill
    fromJob.value = options.fromJob ?? false
    isOpen.value = true
  }

  function openEdit(profile: Profile) {
    fromJob.value = false
    view.value = 'form'
    editing.value = profile
    draft.value = null
    isOpen.value = true
  }

  function backToList() {
    view.value = 'list'
    editing.value = null
    draft.value = null
  }

  function close() {
    fromJob.value = false
    isOpen.value = false
    view.value = 'list'
    editing.value = null
    draft.value = null
  }

  return {
    isOpen,
    view,
    editing,
    draft,
    fromJob,
    openList,
    openCreate,
    openEdit,
    backToList,
    close,
  }
}

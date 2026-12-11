import { ref } from 'vue'

// What the next Job runs through: the selected Profiles and the Filename
// Prefix. A module-level singleton so the Job bar and the Profiles drawer
// share it (a Profile created in the drawer is selected right away).
const selectedProfileIds = ref<string[]>([])
const filenamePrefix = ref('')

// Test-only: back to an empty selection between tests.
export function __resetJobSelectionForTests(): void {
  selectedProfileIds.value = []
  filenamePrefix.value = ''
}

export function useJobSelection() {
  function select(id: string) {
    if (!selectedProfileIds.value.includes(id)) {
      selectedProfileIds.value = [...selectedProfileIds.value, id]
    }
  }

  function deselect(ids: string[]) {
    selectedProfileIds.value = selectedProfileIds.value.filter((id) => !ids.includes(id))
  }

  return { selectedProfileIds, filenamePrefix, select, deselect }
}

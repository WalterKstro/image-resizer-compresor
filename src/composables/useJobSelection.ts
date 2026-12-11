import { ref, watch } from 'vue'
import { useProfiles } from './useProfiles'

// What the next Job runs through: the selected Profiles and the Filename
// Prefix. A module-level singleton so the Job bar and the Profiles drawer
// share it (a Profile created in the drawer is selected right away).
//
// Remembered in localStorage: repeat use beats first use (PRODUCT.md), so
// the next visit starts from the last Job's settings.

const STORAGE_KEY = 'image-resizer:job-selection'

interface StoredSelection {
  selectedProfileIds: string[]
  filenamePrefix: string
}

function loadSelection(): StoredSelection {
  const empty = { selectedProfileIds: [], filenamePrefix: '' }
  let parsed: unknown
  try {
    parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
  } catch {
    return empty
  }
  if (!parsed || typeof parsed !== 'object') return empty

  const { selectedProfileIds, filenamePrefix } = parsed as Partial<StoredSelection>
  // Drop Profiles deleted since the selection was saved.
  const existing = new Set(useProfiles().profiles.value.map((profile) => profile.id))
  return {
    selectedProfileIds: Array.isArray(selectedProfileIds)
      ? selectedProfileIds.filter((id) => typeof id === 'string' && existing.has(id))
      : [],
    filenamePrefix: typeof filenamePrefix === 'string' ? filenamePrefix : '',
  }
}

const initial = loadSelection()
const selectedProfileIds = ref<string[]>(initial.selectedProfileIds)
const filenamePrefix = ref(initial.filenamePrefix)

watch([selectedProfileIds, filenamePrefix], () => {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        selectedProfileIds: selectedProfileIds.value,
        filenamePrefix: filenamePrefix.value,
      } satisfies StoredSelection),
    )
  } catch {
    // Non-fatal: the selection still works for this visit.
  }
})

// Test-only: back to an empty selection between tests.
export function __resetJobSelectionForTests(): void {
  selectedProfileIds.value = []
  filenamePrefix.value = ''
}

// Test-only: re-read the selection from localStorage, as a new visit would.
export function __reloadJobSelectionForTests(): void {
  const stored = loadSelection()
  selectedProfileIds.value = stored.selectedProfileIds
  filenamePrefix.value = stored.filenamePrefix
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

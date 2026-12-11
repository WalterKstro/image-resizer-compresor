import { beforeEach, vi } from 'vitest'
import { config } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import ConfirmationService from 'primevue/confirmationservice'
import Tooltip from 'primevue/tooltip'
import { __resetJobSelectionForTests } from '../composables/useJobSelection'
import { useProfilesPanel } from '../composables/useProfilesPanel'

// jsdom has no matchMedia; PrimeVue components and useDarkMode both call it.
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}

// The browser uploads a Job through XMLHttpRequest (for upload progress); in
// tests it goes through fetch, which every spec stubs.
vi.mock('../utils/postJob', () => ({
  postJob: vi.fn<(body: FormData, options?: { signal?: AbortSignal }) => Promise<Response>>(
    (body, options = {}) => fetch('/api/jobs', { method: 'POST', body, signal: options.signal }),
  ),
}))

// PrimeVue components need the plugin's injected config to mount.
config.global.plugins = [[PrimeVue, {}], ConfirmationService]
config.global.directives = { tooltip: Tooltip }

// The Job selection and the Profiles drawer are app-wide singletons: start
// every test from a closed drawer and an empty selection.
beforeEach(() => {
  __resetJobSelectionForTests()
  useProfilesPanel().close()
})

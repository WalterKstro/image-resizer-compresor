import { config } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import ConfirmationService from 'primevue/confirmationservice'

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

// PrimeVue components need the plugin's injected config to mount.
config.global.plugins = [[PrimeVue, {}], ConfirmationService]

import { fileURLToPath } from 'node:url'
import { mergeConfig, defineConfig, configDefaults } from 'vitest/config'
import viteConfig from './vite.config'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      exclude: [...configDefaults.exclude, 'e2e/**', 'server/**'],
      setupFiles: ['src/__tests__/setup.ts'],
      // Node 25+ ships its own global localStorage, which is undefined without
      // --localstorage-file and shadows jsdom's. Turn it off in test workers
      // only. Node 22/24 know the flag (webstorage is opt-in there), so it is
      // a no-op on them.
      execArgv: ['--no-experimental-webstorage'],
      root: fileURLToPath(new URL('./', import.meta.url)),
    },
  }),
)

import { ref, watch } from 'vue'

const STORAGE_KEY = 'image-resizer:theme'
const DARK_CLASS = 'app-dark'

function initialIsDark(): boolean {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored === 'dark') return true
  if (stored === 'light') return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

const isDark = ref(initialIsDark())

function apply(dark: boolean): void {
  document.documentElement.classList.toggle(DARK_CLASS, dark)
}

apply(isDark.value)
watch(isDark, (dark) => {
  apply(dark)
  localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light')
})

export function useDarkMode() {
  function toggle(): void {
    isDark.value = !isDark.value
  }

  return { isDark, toggle }
}

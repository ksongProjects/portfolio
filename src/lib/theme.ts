import { useSyncExternalStore } from 'react'
import { THEME_STORAGE_KEY } from '@/lib/theme-script'

export type Theme = 'black' | 'blue'

export const themes: Array<{ value: Theme; label: string }> = [
  { value: 'black', label: 'Black theme' },
  { value: 'blue', label: 'Blue theme' },
]

const CHANGE_EVENT = 'site-theme-change'

function readTheme(): Theme {
  return document.documentElement.dataset.theme === 'blue' ? 'blue' : 'black'
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function setTheme(theme: Theme) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // The browser keeps nothing. The theme still changes until the page is left.
  }

  applyTheme(theme)
}

function subscribe(onChange: () => void) {
  // Another tab of this site has changed the theme.
  const handleStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) {
      applyTheme(event.newValue === 'blue' ? 'blue' : 'black')
    }
  }

  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener('storage', handleStorage)

  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener('storage', handleStorage)
  }
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, readTheme, () => 'black')
}

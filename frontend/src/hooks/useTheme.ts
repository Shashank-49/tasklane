import { useCallback, useEffect, useState } from 'react'
import { THEME_KEY } from '#/lib/constants'

export type Theme = 'light' | 'dark'

function readStoredTheme(): Theme | null {
  try {
    const stored = window.localStorage.getItem(THEME_KEY)
    return stored === 'light' || stored === 'dark' ? stored : null
  } catch {
    return null
  }
}

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

function applyTheme(theme: Theme) {
  // Only toggle the class — `color-scheme` follows from CSS. Writing an inline
  // style here would diverge from the server-rendered markup and trip React's
  // hydration check.
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

/**
 * Theme state: an explicit choice wins, otherwise follow the OS. Persisted to
 * localStorage, applied as a `dark` class on <html>.
 */
export function useTheme() {
  const [theme, setThemeState] = useState<Theme>('light')

  useEffect(() => {
    const initial = readStoredTheme() ?? systemTheme()
    setThemeState(initial)
    applyTheme(initial)
  }, [])

  // Follow the OS while the user hasn't chosen explicitly.
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event: MediaQueryListEvent) => {
      if (readStoredTheme()) return
      const next: Theme = event.matches ? 'dark' : 'light'
      setThemeState(next)
      applyTheme(next)
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next)
    applyTheme(next)
    try {
      window.localStorage.setItem(THEME_KEY, next)
    } catch {
      /* storage unavailable — theme just won't persist */
    }
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark')
  }, [theme, setTheme])

  return { theme, setTheme, toggleTheme }
}

import { useEffect } from 'react'
import { selectResolvedTheme, useThemeStore } from '../stores/themeStore'

export function useDeviceTheme() {
  const preference = useThemeStore((state) => state.preference)
  const setSystemIsDark = useThemeStore((state) => state.setSystemIsDark)
  const resolvedTheme = useThemeStore(selectResolvedTheme)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    setSystemIsDark(mediaQuery.matches)

    const handleChange = (event: MediaQueryListEvent) => {
      setSystemIsDark(event.matches)
    }

    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [setSystemIsDark])

  useEffect(() => {
    const root = document.documentElement
    if (resolvedTheme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    root.style.colorScheme = resolvedTheme
  }, [resolvedTheme])

  return { preference, resolvedTheme }
}

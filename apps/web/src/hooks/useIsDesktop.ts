import { useSyncExternalStore } from 'react'

const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)'

export function getIsDesktopViewport(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return true
  }
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches
}

function subscribe(callback: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return () => {}
  }

  const mediaQuery = window.matchMedia(DESKTOP_MEDIA_QUERY)
  mediaQuery.addEventListener('change', callback)
  return () => mediaQuery.removeEventListener('change', callback)
}

export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribe,
    getIsDesktopViewport,
    () => true,
  )
}

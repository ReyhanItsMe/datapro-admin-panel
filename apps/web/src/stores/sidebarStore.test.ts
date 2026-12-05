import { describe, expect, it } from 'vitest'
import { useSidebarStore } from './sidebarStore'

describe('sidebarStore desktop persistence', () => {
  it('remembers open desktop navigation & database drawers across syncViewportDefaults', () => {
    const store = useSidebarStore.getState()
    store.toggleRight(true)
    expect(useSidebarStore.getState().rightOpen).toBe(true)
    expect(useSidebarStore.getState().desktopRightOpen).toBe(true)

    // Simulate mobile collapse, then returning to desktop or refreshing on desktop
    useSidebarStore.setState({ leftOpen: false, rightOpen: false })
    useSidebarStore.getState().syncViewportDefaults(true)

    expect(useSidebarStore.getState().leftOpen).toBe(true)
    expect(useSidebarStore.getState().rightOpen).toBe(true)
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import { useAuthStore } from './authStore'

describe('useAuthStore', () => {
  beforeEach(() => {
    useAuthStore.getState().signIn('admin')
  })

  it('updates user profile and initials on signIn', () => {
    useAuthStore.getState().signIn('reyhan_dev')
    const state = useAuthStore.getState()
    expect(state.isAuthenticated).toBe(true)
    expect(state.user.username).toBe('reyhan_dev')
    expect(state.user.initials).toBe('RD')
  })

  it('clears authentication flag on signOut', () => {
    useAuthStore.getState().signOut()
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
  })
})

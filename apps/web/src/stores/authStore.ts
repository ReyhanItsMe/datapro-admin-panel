import { create } from 'zustand'

export interface AuthUser {
  username: string
  displayName: string
  role: string
  initials: string
}

interface AuthState {
  isAuthenticated: boolean
  user: AuthUser
  signIn: (username: string) => void
  signOut: () => void
}

function buildUserProfile(username: string): AuthUser {
  const cleaned = username.trim() || 'admin'
  const words = cleaned.split(/[\s._-]+/).filter(Boolean)
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : cleaned.slice(0, 2).toUpperCase()

  return {
    username: cleaned,
    displayName: cleaned === 'admin' ? 'Local Admin' : cleaned,
    role: 'Single-User Admin',
    initials,
  }
}

export const useAuthStore = create<AuthState>((set) => ({
  isAuthenticated: true,
  user: buildUserProfile('admin'),
  signIn: (username) =>
    set({
      isAuthenticated: true,
      user: buildUserProfile(username),
    }),
  signOut: () =>
    set({
      isAuthenticated: false,
    }),
}))

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { ApiClientError, setApiCsrfToken } from '../services/apiClient'
import { authService } from '../services/dataproService'
import type { AuthPolicyDto, AuthSessionDto } from '../types/api'
import { getSafeLocalStorage } from './persistStorage'

export interface AuthUser {
  username: string
  displayName: string
  role: string
  initials: string
}

interface AuthState {
  isAuthenticated: boolean
  sessionChecked: boolean
  backendReachable: boolean
  authPolicy: AuthPolicyDto | null
  user: AuthUser
  syncSession: (force?: boolean) => Promise<boolean>
  applySession: (session: AuthSessionDto) => void
  setDisplayName: (displayName: string) => void
  signIn: (username: string) => void
  signOut: () => void
}

function buildUserProfile(username: string, displayName?: string): AuthUser {
  const cleaned = username.trim() || 'root'
  const resolvedDisplay =
    displayName?.trim() ||
    (cleaned === 'root' || cleaned === 'admin'
      ? `Local Admin (${cleaned})`
      : cleaned)
  const words = (displayName?.trim() || cleaned)
    .split(/[\s._-]+/)
    .filter(Boolean)
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : (displayName?.trim() || cleaned).slice(0, 2).toUpperCase()

  return {
    username: cleaned,
    displayName: resolvedDisplay,
    role: 'Single-User Admin',
    initials,
  }
}

let pendingSyncPromise: Promise<boolean> | null = null

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      isAuthenticated: false,
      sessionChecked: false,
      backendReachable: true,
      authPolicy: null,
      user: buildUserProfile('root'),
      syncSession: async (force = false) => {
        if (!force && get().sessionChecked) {
          return get().isAuthenticated
        }
        if (pendingSyncPromise) {
          return pendingSyncPromise
        }

        pendingSyncPromise = (async () => {
          try {
            const session = await authService.getSession()
            setApiCsrfToken(session.csrfToken ?? null)
            set({
              isAuthenticated: session.authenticated,
              sessionChecked: true,
              backendReachable: true,
              authPolicy: session.authPolicy ?? null,
              user: session.authenticated
                ? buildUserProfile(session.username, session.displayName)
                : get().user,
            })
            return session.authenticated
          } catch (error) {
            const isNetworkError =
              error instanceof ApiClientError && error.code === 'NETWORK_ERROR'
            setApiCsrfToken(null)
            set({
              isAuthenticated: false,
              sessionChecked: true,
              backendReachable: !isNetworkError,
            })
            return false
          } finally {
            pendingSyncPromise = null
          }
        })()

        return pendingSyncPromise
      },
      applySession: (session) => {
        setApiCsrfToken(session.csrfToken ?? null)
        set({
          isAuthenticated: session.authenticated,
          sessionChecked: true,
          backendReachable: true,
          authPolicy: session.authPolicy ?? get().authPolicy,
          user: buildUserProfile(session.username, session.displayName),
        })
      },
      setDisplayName: (displayName) =>
        set((state) => ({
          user: buildUserProfile(state.user.username, displayName.trim() || undefined),
        })),
      signIn: (username) =>
        set({
          isAuthenticated: true,
          sessionChecked: true,
          user: buildUserProfile(username),
        }),
      signOut: () => {
        setApiCsrfToken(null)
        set({
          isAuthenticated: false,
          sessionChecked: true,
        })
      },
    }),
    {
      name: 'datapro.auth.v1',
      storage: getSafeLocalStorage(),
      partialize: (state) => ({
        user: state.user,
      }),
    },
  ),
)

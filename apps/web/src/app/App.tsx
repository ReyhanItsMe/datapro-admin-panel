import { useEffect } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { CustomToastViewport } from '../components/common/CustomToast'
import { useConnectionStore } from '../features/connection-manager/connectionStore'
import { useDeviceTheme } from '../hooks/useDeviceTheme'
import { router } from '../router'
import { ROUTES } from '../router/routes'
import { setUnauthorizedHandler } from '../services/apiClient'
import { useAuthStore } from '../stores/authStore'
import { useSettingsStore } from '../stores/settingsStore'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

export function App() {
  useDeviceTheme()
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)

  useEffect(() => {
    setUnauthorizedHandler(() => {
      useAuthStore.getState().signOut()
      void router.navigate({ to: ROUTES.LOGIN })
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  useEffect(() => {
    if (isAuthenticated) {
      void useSettingsStore.getState().syncSettings()
      void useConnectionStore.getState().loadConnections()
    }
  }, [isAuthenticated])

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <CustomToastViewport />
    </QueryClientProvider>
  )
}

export default App

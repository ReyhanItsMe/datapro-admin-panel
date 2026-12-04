import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { CustomToastViewport } from '../components/common/CustomToast'
import { useDeviceTheme } from '../hooks/useDeviceTheme'
import { router } from '../router'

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

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <CustomToastViewport />
    </QueryClientProvider>
  )
}

export default App

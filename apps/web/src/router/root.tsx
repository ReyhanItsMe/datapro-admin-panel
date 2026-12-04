import { createRootRoute } from '@tanstack/react-router'
import { NotFoundView } from '../components/common/NotFoundView'
import { RootLayout } from '../layouts/RootLayout'

export const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFoundView,
})

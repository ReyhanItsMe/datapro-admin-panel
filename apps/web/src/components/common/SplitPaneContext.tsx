import { createContext, useContext } from 'react'

export const SplitPaneEmbedContext = createContext<boolean>(false)

export function useIsEmbeddedPane(): boolean {
  return useContext(SplitPaneEmbedContext)
}

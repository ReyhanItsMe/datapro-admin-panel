import { beforeEach, describe, expect, it } from 'vitest'
import { ROUTES } from '../router/routes'
import { useSplitViewStore } from './splitViewStore'

describe('useSplitViewStore', () => {
  beforeEach(() => {
    useSplitViewStore.setState({
      mode: 'single',
      activePane: 1,
      secondaryRoute: ROUTES.DATA_BROWSER,
      ratio: 0.5,
      pickerOpen: false,
    })
  })

  it('switches activePane to 2 when entering split mode from single', () => {
    useSplitViewStore.getState().setMode('horizontal')
    const state = useSplitViewStore.getState()
    expect(state.mode).toBe('horizontal')
    expect(state.activePane).toBe(2)
  })

  it('clamps split ratio between 0.25 and 0.75', () => {
    useSplitViewStore.getState().setRatio(0.05)
    expect(useSplitViewStore.getState().ratio).toBe(0.25)

    useSplitViewStore.getState().setRatio(0.95)
    expect(useSplitViewStore.getState().ratio).toBe(0.75)
  })

  it('opens split directly with target route and resets on closeSplit', () => {
    useSplitViewStore
      .getState()
      .openSplitWithRoute('vertical', ROUTES.QUERY_WORKSPACE)
    expect(useSplitViewStore.getState().mode).toBe('vertical')
    expect(useSplitViewStore.getState().secondaryRoute).toBe(
      ROUTES.QUERY_WORKSPACE,
    )
    expect(useSplitViewStore.getState().activePane).toBe(2)

    useSplitViewStore.getState().closeSplit()
    expect(useSplitViewStore.getState().mode).toBe('single')
    expect(useSplitViewStore.getState().activePane).toBe(1)
  })
})

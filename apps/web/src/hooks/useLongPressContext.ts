import { useEffect, useRef } from 'react'

export const SELECTABLE_AREA_SELECTOR =
  'input, textarea, [contenteditable="true"], .cm-editor, pre, .select-text'

export function isSelectableElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  return Boolean(target.closest(SELECTABLE_AREA_SELECTOR))
}

interface LongPressTouchState {
  timerId: number | null
  startX: number
  startY: number
  triggeredAt: number
}

/**
 * Helper hook for binding both desktop right-click (contextmenu) and mobile
 * touch long-press (~420ms) to an element or list of items.
 */
export function useLongPressContext<T>(
  onOpen: (coords: { x: number; y: number }, payload: T) => void,
) {
  const touchStateRef = useRef<LongPressTouchState>({
    timerId: null,
    startX: 0,
    startY: 0,
    triggeredAt: 0,
  })
  const onOpenRef = useRef(onOpen)

  useEffect(() => {
    onOpenRef.current = onOpen
  }, [onOpen])

  const clearTimer = () => {
    if (touchStateRef.current.timerId !== null) {
      window.clearTimeout(touchStateRef.current.timerId)
      touchStateRef.current.timerId = null
    }
  }

  useEffect(() => clearTimer, [])

  const getItemProps = (payload: T) => ({
    'data-context-zone': 'custom' as const,
    onPointerDown: (event: React.PointerEvent) => {
      if (event.pointerType !== 'touch') return
      if (isSelectableElement(event.target)) return

      clearTimer()
      const startX = event.clientX
      const startY = event.clientY
      touchStateRef.current.startX = startX
      touchStateRef.current.startY = startY

      touchStateRef.current.timerId = window.setTimeout(() => {
        touchStateRef.current.timerId = null
        touchStateRef.current.triggeredAt = Date.now()
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate(12)
        }
        onOpenRef.current({ x: startX, y: startY }, payload)
      }, 420)
    },
    onPointerMove: (event: React.PointerEvent) => {
      if (event.pointerType !== 'touch') return
      if (touchStateRef.current.timerId === null) return
      const dx = event.clientX - touchStateRef.current.startX
      const dy = event.clientY - touchStateRef.current.startY
      if (Math.hypot(dx, dy) > 10) {
        clearTimer()
      }
    },
    onPointerUp: (event: React.PointerEvent) => {
      if (event.pointerType === 'touch') {
        clearTimer()
      }
    },
    onPointerCancel: () => {
      clearTimer()
    },
    onClickCapture: (event: React.MouseEvent) => {
      if (Date.now() - touchStateRef.current.triggeredAt < 500) {
        event.preventDefault()
        event.stopPropagation()
      }
    },
    onContextMenu: (event: React.MouseEvent) => {
      if (isSelectableElement(event.target)) return
      event.preventDefault()
      event.stopPropagation()
      // Skip duplicate synthetic contextmenu right after touch long-press
      if (Date.now() - touchStateRef.current.triggeredAt < 650) {
        return
      }
      onOpenRef.current({ x: event.clientX, y: event.clientY }, payload)
    },
  })

  return { getItemProps }
}

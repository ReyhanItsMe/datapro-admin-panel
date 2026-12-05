import { useRef, useState, type ReactNode } from 'react'
import { GripHorizontal } from 'lucide-react'

import { useToastStore } from '../../stores/toastStore'

interface ResizableSplitPaneProps {
  top: (heightPx: number) => ReactNode
  bottom: ReactNode
  initialTopHeight?: number
  minTopHeight?: number
  maxTopHeight?: number
}

export function ResizableSplitPane({
  top,
  bottom,
  initialTopHeight = 230,
  minTopHeight = 140,
  maxTopHeight = 520,
}: ResizableSplitPaneProps) {
  const pushToast = useToastStore((state) => state.pushToast)
  const [topHeight, setTopHeight] = useState(initialTopHeight)
  const [isDragging, setIsDragging] = useState(false)
  const dragStartRef = useRef<{ startY: number; startHeight: number } | null>(
    null,
  )
  const hitLimitRef = useRef<'min' | 'max' | null>(null)

  const clampHeight = (next: number) => {
    if (next <= minTopHeight) {
      if (hitLimitRef.current !== 'min') {
        hitLimitRef.current = 'min'
        pushToast({
          title: `Tinggi panel editor sudah minimal (${minTopHeight}px)`,
          variant: 'info',
        })
      }
      return minTopHeight
    }
    if (next >= maxTopHeight) {
      if (hitLimitRef.current !== 'max') {
        hitLimitRef.current = 'max'
        pushToast({
          title: `Tinggi panel editor sudah maksimal (${maxTopHeight}px)`,
          variant: 'info',
        })
      }
      return maxTopHeight
    }
    hitLimitRef.current = null
    return next
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const target = event.currentTarget
    target.setPointerCapture(event.pointerId)
    dragStartRef.current = {
      startY: event.clientY,
      startHeight: topHeight,
    }
    hitLimitRef.current = null
    setIsDragging(true)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return
    const delta = event.clientY - dragStartRef.current.startY
    setTopHeight(clampHeight(dragStartRef.current.startHeight + delta))
  }

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return
    event.currentTarget.releasePointerCapture(event.pointerId)
    dragStartRef.current = null
    hitLimitRef.current = null
    setIsDragging(false)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setTopHeight((h) => clampHeight(h - 20))
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      setTopHeight((h) => clampHeight(h + 20))
    } else if (event.key === 'Home') {
      event.preventDefault()
      hitLimitRef.current = null
      setTopHeight(initialTopHeight)
    }
  }

  return (
    <div className="flex flex-col">
      <div>{top(topHeight)}</div>

      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Ubah tinggi panel editor dan hasil query"
        aria-valuemin={minTopHeight}
        aria-valuemax={maxTopHeight}
        aria-valuenow={topHeight}
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => setTopHeight(initialTopHeight)}
        onKeyDown={handleKeyDown}
        title="Seret untuk mengubah tinggi panel (klik ganda untuk reset)"
        className={`group my-2 flex h-4 cursor-row-resize touch-none items-center justify-center rounded-lg border transition select-none focus:outline-none ${
          isDragging
            ? 'border-neutral-900 bg-neutral-200 dark:border-white dark:bg-neutral-800'
            : 'border-transparent hover:border-neutral-200 hover:bg-neutral-200/70 dark:hover:border-neutral-800 dark:hover:bg-[#1a1a1a]'
        }`}
      >
        <div className="flex items-center gap-2 text-[10px] font-medium text-neutral-400 group-hover:text-neutral-700 dark:text-neutral-500 dark:group-hover:text-neutral-200">
          <GripHorizontal className="h-3.5 w-3.5" />
          <span>{topHeight}px · Geser panel</span>
        </div>
      </div>

      <div>{bottom}</div>
    </div>
  )
}

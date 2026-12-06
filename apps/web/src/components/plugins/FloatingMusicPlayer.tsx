import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { Howl } from 'howler'
import {
  Disc3,
  FolderOpen,
  GripHorizontal,
  ListMusic,
  Music2,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { ApiClientError } from '../../services/apiClient'
import { musicPluginService } from '../../services/dataproService'
import { useAuthStore } from '../../stores/authStore'
import { useMusicPlayerStore } from '../../stores/musicPlayerStore'
import { usePluginStore } from '../../stores/pluginStore'
import { useToastStore } from '../../stores/toastStore'
import type { MusicTrackDto } from '../../types/api'

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '00:00'
  const total = Math.floor(seconds)
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (!(reader.result instanceof ArrayBuffer)) {
        reject(new Error('Gagal membaca file audio.'))
        return
      }
      const bytes = new Uint8Array(reader.result)
      const chunkSize = 0x8000
      let binary = ''
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
      }
      resolve(btoa(binary))
    }
    reader.onerror = () => reject(new Error('Gagal membaca file MP3.'))
    reader.readAsArrayBuffer(file)
  })
}

const WINDOW_WIDTH = 340
const WINDOW_HEIGHT_ESTIMATE = 490
const FAB_SIZE_ESTIMATE = 52

function clampWindowPos(x: number, y: number) {
  if (typeof window === 'undefined') return { x, y }
  const maxX = Math.max(12, window.innerWidth - Math.min(WINDOW_WIDTH, window.innerWidth - 24) - 12)
  const maxY = Math.max(12, window.innerHeight - 160)
  return {
    x: Math.min(Math.max(12, x), maxX),
    y: Math.min(Math.max(12, y), maxY),
  }
}

function clampFabPos(x: number, y: number) {
  if (typeof window === 'undefined') return { x, y }
  const maxX = Math.max(12, window.innerWidth - FAB_SIZE_ESTIMATE - 16)
  const maxY = Math.max(12, window.innerHeight - FAB_SIZE_ESTIMATE - 16)
  return {
    x: Math.min(Math.max(12, x), maxX),
    y: Math.min(Math.max(12, y), maxY),
  }
}

function getDefaultWindowPos() {
  if (typeof window === 'undefined') return { x: 24, y: 24 }
  return clampWindowPos(
    window.innerWidth - WINDOW_WIDTH - 20,
    window.innerHeight - WINDOW_HEIGHT_ESTIMATE - 82,
  )
}

function getDefaultFabPos() {
  if (typeof window === 'undefined') return { x: 24, y: 24 }
  return clampFabPos(window.innerWidth - 180, window.innerHeight - 68)
}

interface DraggableWindowProps {
  pos: { x: number; y: number }
  hasCustomPos: boolean
  onResetPos: () => void
  onClose: () => void
  children: React.ReactNode
}

function DraggableMusicWindow({
  pos,
  hasCustomPos,
  onResetPos,
  onClose,
  children,
}: DraggableWindowProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: 'floating-music-window',
    })

  return (
    <aside
      ref={setNodeRef}
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        width: `${WINDOW_WIDTH}px`,
        transform: CSS.Translate.toString(transform),
      }}
      className={`fixed z-50 max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-neutral-200 bg-white/95 shadow-2xl backdrop-blur-md dark:border-neutral-800 dark:bg-[#141414]/95 ${
        isDragging ? 'ring-2 ring-neutral-950/20 dark:ring-white/25' : ''
      }`}
    >
      <div className="flex items-center justify-between border-b border-neutral-200 bg-neutral-50/90 px-3.5 py-2.5 select-none dark:border-neutral-800 dark:bg-[#191919]/90">
        <div
          {...listeners}
          {...attributes}
          title="Seret untuk memindahkan posisi popup"
          className="flex flex-1 touch-none cursor-grab items-center gap-2 py-0.5 active:cursor-grabbing"
        >
          <GripHorizontal className="h-4 w-4 text-neutral-400" />
          <span className="flex items-center gap-1.5 text-xs font-semibold text-neutral-950 dark:text-white">
            <Music2 className="h-3.5 w-3.5" />
            Music Player
          </span>
          <span className="rounded bg-neutral-200/80 px-1.5 py-0.5 text-[10px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
            Official
          </span>
        </div>

        <div className="ml-2 flex shrink-0 items-center gap-1">
          {hasCustomPos ? (
            <button
              type="button"
              title="Reset posisi popup"
              onClick={onResetPos}
              className="rounded-md p-1 text-neutral-400 transition hover:bg-neutral-200/70 hover:text-neutral-800 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            title="Tutup popup (musik tetap jalan)"
            onClick={onClose}
            className="rounded-md p-1 text-neutral-500 transition hover:bg-neutral-200/70 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {children}
    </aside>
  )
}

interface DraggableFabProps {
  pos: { x: number; y: number }
  isPlaying: boolean
  autoplayBlocked: boolean
  currentTrack: MusicTrackDto | null
  onToggleOpen: () => void
}

function DraggableFloatingFab({
  pos,
  isPlaying,
  autoplayBlocked,
  currentTrack,
  onToggleOpen,
}: DraggableFabProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: 'floating-music-fab',
    })

  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      {...attributes}
      onClick={onToggleOpen}
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        transform: CSS.Translate.toString(transform),
      }}
      title={
        currentTrack
          ? `Music Player: ${currentTrack.title}${isPlaying ? ' (Diputar)' : ''} · Klik buka / seret pindah`
          : 'Buka Floating Music Player (seret untuk memindahkan)'
      }
      className={`fixed z-50 flex touch-none items-center gap-2 rounded-full border border-neutral-200 bg-neutral-950 px-3.5 py-2.5 text-xs font-medium text-white shadow-xl transition hover:bg-neutral-800 dark:border-neutral-700 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 ${
        isDragging ? 'cursor-grabbing scale-105' : 'cursor-pointer hover:scale-105'
      } ${
        autoplayBlocked && isPlaying
          ? 'ring-2 ring-amber-400 ring-offset-2'
          : ''
      }`}
    >
      <Music2 className={`h-4 w-4 ${isPlaying ? 'animate-pulse' : ''}`} />
      {isPlaying && currentTrack ? (
        <span className="hidden max-w-[120px] truncate text-[11px] sm:inline">
          {currentTrack.title}
        </span>
      ) : null}
      {isPlaying ? (
        <span className="flex h-3 items-end gap-0.5" aria-hidden="true">
          <span className="h-2 w-0.5 animate-pulse rounded-full bg-current" />
          <span className="h-3 w-0.5 animate-pulse rounded-full bg-current" />
          <span className="h-1.5 w-0.5 animate-pulse rounded-full bg-current" />
        </span>
      ) : null}
    </button>
  )
}

export function FloatingMusicPlayer() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const plugins = usePluginStore((state) => state.plugins)
  const loadedPlugins = usePluginStore((state) => state.loaded)
  const loadPlugins = usePluginStore((state) => state.loadPlugins)
  const pushToast = useToastStore((state) => state.pushToast)

  const isOpen = useMusicPlayerStore((state) => state.isOpen)
  const showPlaylist = useMusicPlayerStore((state) => state.showPlaylist)
  const windowPos = useMusicPlayerStore((state) => state.windowPos)
  const fabPos = useMusicPlayerStore((state) => state.fabPos)
  const tracksDir = useMusicPlayerStore((state) => state.tracksDir)
  const tracks = useMusicPlayerStore((state) => state.tracks)
  const unsupportedFiles = useMusicPlayerStore(
    (state) => state.unsupportedFiles,
  )
  const loadingTracks = useMusicPlayerStore((state) => state.loadingTracks)
  const currentTrackId = useMusicPlayerStore((state) => state.currentTrackId)
  const currentTime = useMusicPlayerStore((state) => state.currentTime)
  const duration = useMusicPlayerStore((state) => state.duration)
  const isPlaying = useMusicPlayerStore((state) => state.isPlaying)
  const isShuffle = useMusicPlayerStore((state) => state.isShuffle)
  const repeatMode = useMusicPlayerStore((state) => state.repeatMode)
  const volume = useMusicPlayerStore((state) => state.volume)
  const muted = useMusicPlayerStore((state) => state.muted)
  const autoplayBlocked = useMusicPlayerStore((state) => state.autoplayBlocked)

  const setOpen = useMusicPlayerStore((state) => state.setOpen)
  const toggleOpen = useMusicPlayerStore((state) => state.toggleOpen)
  const setShowPlaylist = useMusicPlayerStore((state) => state.setShowPlaylist)
  const setWindowPos = useMusicPlayerStore((state) => state.setWindowPos)
  const setFabPos = useMusicPlayerStore((state) => state.setFabPos)
  const loadTracks = useMusicPlayerStore((state) => state.loadTracks)
  const selectTrack = useMusicPlayerStore((state) => state.selectTrack)
  const setIsPlaying = useMusicPlayerStore((state) => state.setIsPlaying)
  const togglePlay = useMusicPlayerStore((state) => state.togglePlay)
  const setCurrentTime = useMusicPlayerStore((state) => state.setCurrentTime)
  const setDuration = useMusicPlayerStore((state) => state.setDuration)
  const nextTrack = useMusicPlayerStore((state) => state.nextTrack)
  const prevTrack = useMusicPlayerStore((state) => state.prevTrack)
  const toggleShuffle = useMusicPlayerStore((state) => state.toggleShuffle)
  const cycleRepeat = useMusicPlayerStore((state) => state.cycleRepeat)
  const setVolume = useMusicPlayerStore((state) => state.setVolume)
  const toggleMute = useMusicPlayerStore((state) => state.toggleMute)
  const setAutoplayBlocked = useMusicPlayerStore(
    (state) => state.setAutoplayBlocked,
  )
  const deleteTrack = useMusicPlayerStore((state) => state.deleteTrack)

  const howlRef = useRef<Howl | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const pendingResumeTrackRef = useRef<string | null>(null)
  const [uploading, setUploading] = useState(false)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 120, tolerance: 6 },
    }),
  )

  useEffect(() => {
    if (isAuthenticated && !loadedPlugins) {
      void loadPlugins()
    }
  }, [isAuthenticated, loadedPlugins, loadPlugins])

  const musicPlugin = useMemo(
    () =>
      plugins.find(
        (p) => p.id === 'music-player' || p.widget === 'floating-music-player',
      ),
    [plugins],
  )
  const pluginEnabled = Boolean(
    isAuthenticated && musicPlugin && musicPlugin.enabled,
  )

  useEffect(() => {
    if (!pluginEnabled) return
    const state = useMusicPlayerStore.getState()
    if (state.currentTrackId && !pendingResumeTrackRef.current) {
      pendingResumeTrackRef.current = state.currentTrackId
    }
    void loadTracks()
  }, [pluginEnabled, loadTracks])

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) ?? tracks[0] ?? null,
    [tracks, currentTrackId],
  )

  const currentIndex = useMemo(() => {
    if (!currentTrack) return -1
    return tracks.findIndex((t) => t.id === currentTrack.id)
  }, [tracks, currentTrack])

  const resumePlaybackAtSavedOffset = useCallback(() => {
    const howl = howlRef.current
    if (!howl) return
    const state = useMusicPlayerStore.getState()
    const dur = howl.duration()
    if (
      state.lastTickAt > 0 &&
      Number.isFinite(dur) &&
      dur > 0
    ) {
      const elapsed = Math.min(
        60,
        Math.max(0, (Date.now() - state.lastTickAt) / 1000),
      )
      const currentPos =
        typeof howl.seek() === 'number' ? (howl.seek() as number) : 0
      const target = Math.min(
        Math.max(currentPos, state.currentTime) + elapsed,
        Math.max(0, dur - 0.35),
      )
      if (Number.isFinite(target) && target > 0.2) {
        howl.seek(target)
      }
    }
    if (!howl.playing()) {
      howl.play()
    }
  }, [])

  // Build & manage Howler instance per track
  useEffect(() => {
    if (howlRef.current) {
      howlRef.current.unload()
      howlRef.current = null
    }

    if (!pluginEnabled || !currentTrack) return

    const initialState = useMusicPlayerStore.getState()
    const track = currentTrack
    let disposed = false

    const howl = new Howl({
      src: [track.streamUrl],
      format: ['mp3'],
      html5: true,
      preload: 'metadata',
      volume: initialState.muted ? 0 : initialState.volume,
      onload: () => {
        if (disposed) return
        const dur = howl.duration()
        const resolvedDuration =
          Number.isFinite(dur) && dur > 0 ? dur : (track.durationSeconds ?? 0)
        setDuration(resolvedDuration)

        if (pendingResumeTrackRef.current === track.id) {
          pendingResumeTrackRef.current = null
          const state = useMusicPlayerStore.getState()
          const elapsed =
            state.isPlaying && state.lastTickAt > 0
              ? Math.min(60, Math.max(0, (Date.now() - state.lastTickAt) / 1000))
              : 0
          const targetTime = state.currentTime + elapsed
          if (resolvedDuration > 0 && targetTime > 0.2) {
            if (targetTime >= resolvedDuration - 0.3 && state.isPlaying) {
              nextTrack(true)
              return
            }
            const clamped = Math.min(
              targetTime,
              Math.max(0, resolvedDuration - 0.3),
            )
            howl.seek(clamped)
            setCurrentTime(clamped, true)
          }
        }

        if (useMusicPlayerStore.getState().isPlaying && !howl.playing()) {
          howl.play()
        }
      },
      onplay: () => {
        if (disposed) return
        setAutoplayBlocked(false)
      },
      onplayerror: () => {
        if (disposed) return
        if (useMusicPlayerStore.getState().isPlaying) {
          setAutoplayBlocked(true)
          howl.once('unlock', () => {
            if (!disposed && useMusicPlayerStore.getState().isPlaying) {
              resumePlaybackAtSavedOffset()
            }
          })
        }
      },
      onloaderror: () => {
        if (disposed) return
        setIsPlaying(false)
        pushToast({
          title: `Gagal memuat "${track.filename}"`,
          description: 'Pastikan file .mp3 valid dan masih tersedia di folder plugin.',
          variant: 'error',
        })
      },
      onend: () => {
        if (disposed) return
        const state = useMusicPlayerStore.getState()
        const idx = state.tracks.findIndex((t) => t.id === track.id)
        if (state.repeatMode === 'one') {
          howl.seek(0)
          setCurrentTime(0, true)
          howl.play()
          return
        }
        if (state.tracks.length === 1 && state.repeatMode === 'all') {
          howl.seek(0)
          setCurrentTime(0, true)
          howl.play()
          return
        }
        if (
          state.repeatMode === 'off' &&
          !state.isShuffle &&
          idx >= state.tracks.length - 1
        ) {
          setIsPlaying(false)
          setCurrentTime(0, true)
          return
        }
        nextTrack(true)
      },
    })

    howlRef.current = howl

    if (initialState.isPlaying) {
      howl.play()
    }

    return () => {
      disposed = true
      howl.unload()
      if (howlRef.current === howl) {
        howlRef.current = null
      }
    }
  }, [
    pluginEnabled,
    currentTrack,
    nextTrack,
    pushToast,
    resumePlaybackAtSavedOffset,
    setAutoplayBlocked,
    setCurrentTime,
    setDuration,
    setIsPlaying,
  ])

  // Sync play/pause transitions
  useEffect(() => {
    const howl = howlRef.current
    if (!howl || !pluginEnabled || !currentTrack) return

    if (isPlaying) {
      if (!howl.playing() && howl.state() === 'loaded') {
        howl.play()
      }
    } else if (howl.playing()) {
      howl.pause()
    }
  }, [isPlaying, pluginEnabled, currentTrack])

  // Sync volume & mute
  useEffect(() => {
    const howl = howlRef.current
    if (!howl) return
    howl.volume(muted ? 0 : volume)
    howl.mute(muted)
  }, [volume, muted, currentTrack])

  // Poll progress cleanly while playing (250ms) so seek bar & refresh state stay synced
  useEffect(() => {
    if (!pluginEnabled || !isPlaying || !currentTrack) return
    const timer = window.setInterval(() => {
      const howl = howlRef.current
      if (!howl || !howl.playing()) return
      const pos = howl.seek()
      if (typeof pos === 'number' && Number.isFinite(pos)) {
        setCurrentTime(pos, true)
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [pluginEnabled, isPlaying, currentTrack, setCurrentTime])

  // Flush exact timestamp right before browser refresh / unload
  useEffect(() => {
    if (!pluginEnabled) return
    const flushState = () => {
      const howl = howlRef.current
      const pos = howl?.seek()
      if (typeof pos === 'number' && Number.isFinite(pos)) {
        useMusicPlayerStore.getState().setCurrentTime(pos, true)
      } else {
        useMusicPlayerStore.getState().touchTick()
      }
    }
    window.addEventListener('pagehide', flushState)
    window.addEventListener('beforeunload', flushState)
    return () => {
      window.removeEventListener('pagehide', flushState)
      window.removeEventListener('beforeunload', flushState)
    }
  }, [pluginEnabled])

  // Resume on first gesture if browser blocked unmuted autoplay after hard F5 refresh
  useEffect(() => {
    if (!autoplayBlocked || !isPlaying || !pluginEnabled) return
    const onGesture = () => {
      resumePlaybackAtSavedOffset()
    }
    window.addEventListener('pointerdown', onGesture, { once: true })
    window.addEventListener('keydown', onGesture, { once: true })
    return () => {
      window.removeEventListener('pointerdown', onGesture)
      window.removeEventListener('keydown', onGesture)
    }
  }, [autoplayBlocked, isPlaying, pluginEnabled, resumePlaybackAtSavedOffset])

  // MediaSession OS controls integration
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return
    }
    if (!pluginEnabled || !currentTrack) return

    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist ?? 'DataPro Floating Music Player',
      album: currentTrack.album ?? 'Local MP3 Plugin',
    })
    navigator.mediaSession.setActionHandler('play', () => setIsPlaying(true))
    navigator.mediaSession.setActionHandler('pause', () => setIsPlaying(false))
    navigator.mediaSession.setActionHandler('previoustrack', () =>
      prevTrack(true),
    )
    navigator.mediaSession.setActionHandler('nexttrack', () => nextTrack(true))
  }, [pluginEnabled, currentTrack, setIsPlaying, prevTrack, nextTrack])

  // Clamp window & FAB positions on viewport resize
  useEffect(() => {
    const handleResize = () => {
      const state = useMusicPlayerStore.getState()
      if (state.windowPos) {
        setWindowPos(clampWindowPos(state.windowPos.x, state.windowPos.y))
      }
      if (state.fabPos) {
        setFabPos(clampFabPos(state.fabPos.x, state.fabPos.y))
      }
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [setWindowPos, setFabPos])

  const handleSeek = (nextSec: number) => {
    const howl = howlRef.current
    if (howl && Number.isFinite(nextSec)) {
      howl.seek(nextSec)
    }
    setCurrentTime(nextSec, true)
  }

  const handlePrevClick = () => {
    const howl = howlRef.current
    const pos = howl?.seek()
    if (howl && typeof pos === 'number' && pos > 3) {
      howl.seek(0)
      setCurrentTime(0, true)
      return
    }
    prevTrack(true)
  }

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading(true)
    let uploadedCount = 0
    try {
      for (const file of Array.from(files)) {
        const lower = file.name.toLowerCase()
        if (lower.endsWith('.wav')) {
          pushToast({
            title: `${file.name} tidak didukung`,
            description:
              'Format .wav tidak didukung. Silakan konversi file ke .mp3 terlebih dahulu.',
            variant: 'error',
          })
          continue
        }
        if (!lower.endsWith('.mp3')) {
          pushToast({
            title: `${file.name} dilewati`,
            description: 'Hanya file audio berformat .mp3 yang didukung.',
            variant: 'error',
          })
          continue
        }
        const base64 = await fileToBase64(file)
        await musicPluginService.uploadTrack({
          filename: file.name,
          contentBase64: base64,
        })
        uploadedCount += 1
      }
      if (uploadedCount > 0) {
        const refreshed = await loadTracks()
        if (!currentTrackId && refreshed[0]) {
          selectTrack(refreshed[0].id, false)
        }
        pushToast({
          title: `${uploadedCount} file MP3 ditambahkan`,
          description: `Disimpan ke ${tracksDir}.`,
          variant: 'success',
        })
      }
    } catch (error) {
      pushToast({
        title: 'Gagal mengunggah MP3',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa ukuran & format file .mp3.',
        variant: 'error',
      })
    } finally {
      setUploading(false)
    }
  }

  const handleDeleteTrack = async (filename: string) => {
    try {
      await deleteTrack(filename)
      pushToast({
        title: 'Lagu dihapus dari folder plugin',
        description: filename,
        variant: 'info',
      })
    } catch (error) {
      pushToast({
        title: 'Gagal menghapus MP3',
        description:
          error instanceof ApiClientError ? error.message : 'Operasi gagal.',
        variant: 'error',
      })
    }
  }

  const resolvedWindowPos = windowPos ?? getDefaultWindowPos()
  const resolvedFabPos = fabPos ?? getDefaultFabPos()

  const handleDragEnd = (event: DragEndEvent) => {
    if (event.active.id === 'floating-music-window') {
      setWindowPos(
        clampWindowPos(
          resolvedWindowPos.x + event.delta.x,
          resolvedWindowPos.y + event.delta.y,
        ),
      )
    } else if (event.active.id === 'floating-music-fab') {
      setFabPos(
        clampFabPos(
          resolvedFabPos.x + event.delta.x,
          resolvedFabPos.y + event.delta.y,
        ),
      )
    }
  }

  if (!pluginEnabled) {
    return null
  }

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      {/* Hidden file picker for uploading manual MP3 into plugin tracks folder */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp3,audio/mpeg"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleUploadFiles(e.target.files)
          e.target.value = ''
        }}
      />

      {isOpen ? (
        <DraggableMusicWindow
          pos={resolvedWindowPos}
          hasCustomPos={Boolean(windowPos)}
          onResetPos={() => setWindowPos(null)}
          onClose={() => setOpen(false)}
        >
          <div className="space-y-3.5 p-4">
            {autoplayBlocked && isPlaying && currentTrack ? (
              <button
                type="button"
                onClick={resumePlaybackAtSavedOffset}
                className="flex w-full items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-left text-[11px] font-medium text-amber-800 transition hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <span>Klik untuk melanjutkan pemutaran setelah refresh</span>
                <Play className="h-3.5 w-3.5 shrink-0 fill-current" />
              </button>
            ) : null}

            {/* Now Playing Header */}
            <div className="flex items-center gap-3">
              {currentTrack?.coverUrl ? (
                <img
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  className="h-12 w-12 shrink-0 rounded-xl border border-neutral-200 object-cover dark:border-neutral-700"
                />
              ) : (
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-neutral-950 text-white dark:border-neutral-700 dark:bg-white dark:text-neutral-950 ${
                    isPlaying ? 'animate-pulse' : ''
                  }`}
                >
                  <Disc3
                    className={`h-6 w-6 ${isPlaying ? 'animate-spin' : ''}`}
                    style={isPlaying ? { animationDuration: '4s' } : undefined}
                  />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-neutral-950 dark:text-white">
                  {currentTrack ? currentTrack.title : 'Belum ada file MP3'}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                  {currentTrack
                    ? currentTrack.artist
                      ? `${currentTrack.artist} · ${currentIndex + 1}/${tracks.length}`
                      : `${currentIndex + 1}/${tracks.length} · ${currentTrack.filename}`
                    : tracksDir}
                </p>
              </div>
            </div>

            {/* Seek Slider & Timestamps */}
            <div className="space-y-1">
              <input
                type="range"
                min={0}
                max={duration > 0 ? duration : 100}
                step={0.1}
                disabled={!currentTrack || duration <= 0}
                value={Math.min(currentTime, duration > 0 ? duration : 100)}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-neutral-200 accent-neutral-950 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-neutral-800 dark:accent-white"
              />
              <div className="flex justify-between font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                <span>{formatDuration(currentTime)}</span>
                <span>{formatDuration(duration)}</span>
              </div>
            </div>

            {/* Transport Controls */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                title={
                  isShuffle ? 'Shuffle Aktif (Random)' : 'Aktifkan Shuffle'
                }
                onClick={toggleShuffle}
                className={`rounded-lg p-2 transition ${
                  isShuffle
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white'
                }`}
              >
                <Shuffle className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  title="Lagu Sebelumnya"
                  disabled={tracks.length === 0}
                  onClick={handlePrevClick}
                  className="rounded-lg p-2 text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-35 dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  <SkipBack className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  title={isPlaying ? 'Jeda' : 'Putar'}
                  disabled={tracks.length === 0}
                  onClick={togglePlay}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-950 text-white shadow transition hover:scale-105 hover:bg-neutral-800 disabled:opacity-35 disabled:hover:scale-100 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  )}
                </button>

                <button
                  type="button"
                  title="Lagu Berikutnya"
                  disabled={tracks.length === 0}
                  onClick={() => nextTrack(true)}
                  className="rounded-lg p-2 text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-35 dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                title={`Mode Repeat: ${repeatMode.toUpperCase()}`}
                onClick={cycleRepeat}
                className={`rounded-lg p-2 transition ${
                  repeatMode !== 'off'
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white'
                }`}
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="h-4 w-4" />
                ) : (
                  <Repeat className="h-4 w-4" />
                )}
              </button>
            </div>

            {/* Volume & Playlist Toggle */}
            <div className="flex items-center justify-between gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
              <div className="flex flex-1 items-center gap-2">
                <button
                  type="button"
                  title={muted ? 'Unmute' : 'Mute'}
                  onClick={toggleMute}
                  className="rounded p-1 text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={muted ? 0 : volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="h-1 w-24 cursor-pointer appearance-none rounded-full bg-neutral-200 accent-neutral-950 dark:bg-neutral-800 dark:accent-white"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowPlaylist(!showPlaylist)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                  showPlaylist
                    ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                    : 'border-neutral-200 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800'
                }`}
              >
                <ListMusic className="h-3 w-3" />
                Playlist ({tracks.length})
              </button>
            </div>

            {/* Playlist & Plugin Folder Scanner */}
            {showPlaylist ? (
              <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 truncate font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                    <FolderOpen className="h-3 w-3 shrink-0" />
                    <span className="truncate">{tracksDir}</span>
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={loadingTracks}
                      onClick={() => void loadTracks()}
                      title="Scan ulang folder MP3"
                      className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2 py-1 text-[10px] font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${loadingTracks ? 'animate-spin' : ''}`}
                      />
                      Refresh
                    </button>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      title="Upload file .mp3 ke folder plugin"
                      className="inline-flex items-center gap-1 rounded-md bg-neutral-950 px-2 py-1 text-[10px] font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                    >
                      <Upload className="h-3 w-3" />
                      {uploading ? 'Upload...' : '.MP3'}
                    </button>
                  </div>
                </div>

                {unsupportedFiles.length > 0 ? (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-[10px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                    <p className="font-semibold">
                      {unsupportedFiles.length} file dilewati (harus .mp3):
                    </p>
                    <p className="mt-0.5 truncate font-mono">
                      {unsupportedFiles.map((f) => f.filename).join(', ')}
                    </p>
                  </div>
                ) : null}

                {tracks.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 p-3 text-center dark:border-neutral-700 dark:bg-[#191919]">
                    <p className="text-[11px] font-medium text-neutral-800 dark:text-neutral-200">
                      Belum ada file `.mp3` di folder plugin
                    </p>
                    <p className="mt-1 text-[10px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                      Download lagu `.mp3` manual lalu simpan ke{' '}
                      <code className="rounded bg-neutral-200 px-1 py-0.5 font-mono text-[10px] dark:bg-neutral-800">
                        {tracksDir}/
                      </code>{' '}
                      dan klik <strong>Refresh</strong>, atau klik tombol{' '}
                      <strong>.MP3</strong> di atas.
                    </p>
                  </div>
                ) : (
                  <ul className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
                    {tracks.map((track, idx) => {
                      const active = track.id === currentTrack?.id
                      return (
                        <li
                          key={track.id}
                          className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition ${
                            active
                              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                              : 'bg-neutral-50 text-neutral-800 hover:bg-neutral-100 dark:bg-[#191919] dark:text-neutral-200 dark:hover:bg-neutral-800'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => selectTrack(track.id, true)}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            <span className="w-4 shrink-0 font-mono text-[10px] opacity-60">
                              {idx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[11px] font-medium">
                                {track.title}
                              </p>
                              {track.artist ? (
                                <p className="truncate text-[10px] opacity-65">
                                  {track.artist}
                                </p>
                              ) : null}
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="font-mono text-[10px] opacity-60">
                              {track.durationSeconds
                                ? formatDuration(track.durationSeconds)
                                : formatFileSize(track.sizeBytes)}
                            </span>
                            <button
                              type="button"
                              title="Hapus file MP3"
                              onClick={() =>
                                void handleDeleteTrack(track.filename)
                              }
                              className={`rounded p-1 opacity-70 transition hover:opacity-100 ${
                                active
                                  ? 'hover:bg-white/20 dark:hover:bg-black/15'
                                  : 'hover:bg-neutral-200 dark:hover:bg-neutral-700'
                              }`}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            ) : null}
          </div>
        </DraggableMusicWindow>
      ) : null}

      <DraggableFloatingFab
        pos={resolvedFabPos}
        isPlaying={isPlaying}
        autoplayBlocked={autoplayBlocked}
        currentTrack={currentTrack}
        onToggleOpen={toggleOpen}
      />
    </DndContext>
  )
}

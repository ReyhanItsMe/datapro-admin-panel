import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { musicPluginService } from '../services/dataproService'
import type { MusicTrackDto, UnsupportedAudioFileDto } from '../types/api'
import { getSafeLocalStorage } from './persistStorage'

export type RepeatMode = 'off' | 'all' | 'one'

export interface FloatingWindowPos {
  x: number
  y: number
}

interface MusicPlayerState {
  isOpen: boolean
  showPlaylist: boolean
  windowPos: FloatingWindowPos | null
  fabPos: FloatingWindowPos | null
  tracksDir: string
  tracks: MusicTrackDto[]
  unsupportedFiles: UnsupportedAudioFileDto[]
  loadingTracks: boolean
  currentTrackId: string | null
  currentTime: number
  duration: number
  isPlaying: boolean
  isShuffle: boolean
  repeatMode: RepeatMode
  volume: number
  muted: boolean
  lastTickAt: number
  autoplayBlocked: boolean

  setOpen: (open: boolean) => void
  toggleOpen: () => void
  setShowPlaylist: (show: boolean) => void
  setWindowPos: (pos: FloatingWindowPos | null) => void
  setFabPos: (pos: FloatingWindowPos | null) => void
  loadTracks: () => Promise<MusicTrackDto[]>
  selectTrack: (trackId: string, autoPlay?: boolean) => void
  setIsPlaying: (playing: boolean) => void
  togglePlay: () => void
  setCurrentTime: (seconds: number, touchTick?: boolean) => void
  setDuration: (seconds: number) => void
  nextTrack: (forcePlay?: boolean) => void
  prevTrack: (forcePlay?: boolean) => void
  toggleShuffle: () => void
  cycleRepeat: () => void
  setVolume: (vol: number) => void
  toggleMute: () => void
  touchTick: () => void
  setAutoplayBlocked: (blocked: boolean) => void
  deleteTrack: (filename: string) => Promise<void>
}

export const useMusicPlayerStore = create<MusicPlayerState>()(
  persist(
    (set, get) => ({
      isOpen: false,
      showPlaylist: true,
      windowPos: null,
      fabPos: null,
      tracksDir: 'plugins/official/music-player/tracks',
      tracks: [],
      unsupportedFiles: [],
      loadingTracks: false,
      currentTrackId: null,
      currentTime: 0,
      duration: 0,
      isPlaying: false,
      isShuffle: false,
      repeatMode: 'all',
      volume: 0.85,
      muted: false,
      lastTickAt: 0,
      autoplayBlocked: false,

      setOpen: (open) => set({ isOpen: open }),
      toggleOpen: () => set((s) => ({ isOpen: !s.isOpen })),
      setShowPlaylist: (show) => set({ showPlaylist: show }),
      setWindowPos: (pos) => set({ windowPos: pos }),
      setFabPos: (pos) => set({ fabPos: pos }),

      loadTracks: async () => {
        set({ loadingTracks: true })
        try {
          const result = await musicPluginService.listTracks()
          const currentId = get().currentTrackId
          const hasCurrent =
            Boolean(currentId) &&
            result.tracks.some((track) => track.id === currentId)
          set({
            tracksDir: result.tracksDir,
            tracks: result.tracks,
            unsupportedFiles: result.unsupportedFiles ?? [],
            loadingTracks: false,
            currentTrackId: hasCurrent
              ? currentId
              : (result.tracks[0]?.id ?? null),
            ...(hasCurrent ? {} : { currentTime: 0, duration: 0 }),
          })
          return result.tracks
        } catch {
          set({ loadingTracks: false })
          return get().tracks
        }
      },

      selectTrack: (trackId, autoPlay = true) =>
        set({
          currentTrackId: trackId,
          currentTime: 0,
          duration: 0,
          isPlaying: autoPlay,
          lastTickAt: Date.now(),
          autoplayBlocked: false,
        }),

      setIsPlaying: (playing) =>
        set({
          isPlaying: playing,
          lastTickAt: Date.now(),
          autoplayBlocked: playing ? get().autoplayBlocked : false,
        }),

      togglePlay: () => {
        const { tracks, currentTrackId, isPlaying } = get()
        if (tracks.length === 0) return
        const resolvedId = currentTrackId ?? tracks[0]?.id ?? null
        set({
          currentTrackId: resolvedId,
          isPlaying: !isPlaying,
          lastTickAt: Date.now(),
          autoplayBlocked: false,
        })
      },

      setCurrentTime: (seconds, touchTick = true) =>
        set({
          currentTime: Number.isFinite(seconds) ? Math.max(0, seconds) : 0,
          ...(touchTick ? { lastTickAt: Date.now() } : {}),
        }),

      setDuration: (seconds) =>
        set({
          duration: Number.isFinite(seconds) ? Math.max(0, seconds) : 0,
        }),

      nextTrack: (forcePlay) => {
        const { tracks, currentTrackId, isShuffle, repeatMode, isPlaying } =
          get()
        if (tracks.length === 0) return

        const currentIndex = tracks.findIndex((t) => t.id === currentTrackId)
        let nextIndex = 0

        if (isShuffle && tracks.length > 1) {
          do {
            nextIndex = Math.floor(Math.random() * tracks.length)
          } while (nextIndex === currentIndex)
        } else if (currentIndex >= 0) {
          if (currentIndex + 1 < tracks.length) {
            nextIndex = currentIndex + 1
          } else if (repeatMode === 'all' || forcePlay === undefined) {
            nextIndex = 0
          } else {
            set({ isPlaying: false, currentTime: 0, lastTickAt: Date.now() })
            return
          }
        }

        const next = tracks[nextIndex]
        if (!next) return
        set({
          currentTrackId: next.id,
          currentTime: 0,
          duration: 0,
          isPlaying: forcePlay ?? isPlaying,
          lastTickAt: Date.now(),
          autoplayBlocked: false,
        })
      },

      prevTrack: (forcePlay) => {
        const { tracks, currentTrackId, isShuffle, isPlaying } = get()
        if (tracks.length === 0) return

        const currentIndex = tracks.findIndex((t) => t.id === currentTrackId)
        let prevIndex: number

        if (isShuffle && tracks.length > 1) {
          do {
            prevIndex = Math.floor(Math.random() * tracks.length)
          } while (prevIndex === currentIndex)
        } else if (currentIndex > 0) {
          prevIndex = currentIndex - 1
        } else {
          prevIndex = tracks.length - 1
        }

        const prev = tracks[prevIndex]
        if (!prev) return
        set({
          currentTrackId: prev.id,
          currentTime: 0,
          duration: 0,
          isPlaying: forcePlay ?? isPlaying,
          lastTickAt: Date.now(),
          autoplayBlocked: false,
        })
      },

      toggleShuffle: () => set((s) => ({ isShuffle: !s.isShuffle })),

      cycleRepeat: () =>
        set((s) => ({
          repeatMode:
            s.repeatMode === 'off'
              ? 'all'
              : s.repeatMode === 'all'
                ? 'one'
                : 'off',
        })),

      setVolume: (vol) =>
        set({
          volume: Math.min(1, Math.max(0, vol)),
          muted: vol <= 0,
        }),

      toggleMute: () => set((s) => ({ muted: !s.muted })),

      touchTick: () => set({ lastTickAt: Date.now() }),

      setAutoplayBlocked: (blocked) => set({ autoplayBlocked: blocked }),

      deleteTrack: async (filename) => {
        await musicPluginService.deleteTrack(filename)
        const remaining = get().tracks.filter((t) => t.filename !== filename)
        const deletingCurrent = get().currentTrackId === filename
        set({
          tracks: remaining,
          ...(deletingCurrent
            ? {
                currentTrackId: remaining[0]?.id ?? null,
                currentTime: 0,
                duration: 0,
                isPlaying: false,
              }
            : {}),
        })
      },
    }),
    {
      name: 'datapro.plugin.music-player.v1',
      storage: getSafeLocalStorage(),
      partialize: (state) => ({
        isOpen: state.isOpen,
        showPlaylist: state.showPlaylist,
        windowPos: state.windowPos,
        fabPos: state.fabPos,
        currentTrackId: state.currentTrackId,
        currentTime: state.currentTime,
        duration: state.duration,
        isPlaying: state.isPlaying,
        isShuffle: state.isShuffle,
        repeatMode: state.repeatMode,
        volume: state.volume,
        muted: state.muted,
        lastTickAt: state.lastTickAt,
      }),
    },
  ),
)

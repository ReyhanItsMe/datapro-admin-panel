import fs from 'node:fs'
import path from 'node:path'
import { parseFile, selectCover } from 'music-metadata'
import { resolveConfigPath } from '../config/authConfig.js'

export interface MusicTrackRecord {
  id: string
  filename: string
  title: string
  artist?: string
  album?: string
  durationSeconds?: number
  coverUrl?: string
  sizeBytes: number
  updatedAt: string
  streamUrl: string
}

export interface UnsupportedAudioFile {
  filename: string
  reason: string
}

export interface MusicTrackListResult {
  tracksDir: string
  tracks: MusicTrackRecord[]
  unsupportedFiles: UnsupportedAudioFile[]
}

const RELATIVE_TRACKS_DIR = 'plugins/official/music-player/tracks'

function formatFallbackTitle(filename: string): string {
  return filename
    .replace(/\.mp3$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function assertExistingSafeMp3Filename(rawName: string): string {
  const trimmed = rawName.trim()
  if (
    !trimmed ||
    trimmed === '.' ||
    trimmed === '..' ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('\0') ||
    trimmed.includes('..') ||
    path.basename(trimmed) !== trimmed
  ) {
    throw new Error('Nama file MP3 tidak valid.')
  }
  if (trimmed.toLowerCase().endsWith('.wav')) {
    throw new Error(
      'Format .wav tidak didukung. Silakan konversi file ke .mp3 terlebih dahulu.',
    )
  }
  if (!trimmed.toLowerCase().endsWith('.mp3')) {
    throw new Error('Hanya file berformat .mp3 yang didukung.')
  }
  return trimmed
}

function sanitizeUploadMp3Filename(rawName: string): string {
  const base = path.basename(rawName.trim())
  if (!base || base === '.' || base === '..') {
    throw new Error('Nama file MP3 tidak valid.')
  }
  const safe = base.replace(/[/\\:*?"<>|\0]+/g, '_').trim()
  if (safe.toLowerCase().endsWith('.wav')) {
    throw new Error(
      'Format .wav tidak didukung. Silakan konversi file ke .mp3 terlebih dahulu.',
    )
  }
  if (!safe.toLowerCase().endsWith('.mp3')) {
    throw new Error('Hanya file berformat .mp3 yang didukung.')
  }
  return safe
}

async function buildTrackMetadata(
  filePath: string,
  filename: string,
  stat: fs.Stats,
): Promise<MusicTrackRecord> {
  const encodedName = encodeURIComponent(filename)
  const fallbackTitle = formatFallbackTitle(filename)

  try {
    const metadata = await parseFile(filePath, { duration: true })
    const cover = selectCover(metadata.common.picture)
    const artist = metadata.common.artist?.trim() || undefined
    const title = metadata.common.title?.trim() || fallbackTitle
    const album = metadata.common.album?.trim() || undefined
    const durationSeconds =
      typeof metadata.format.duration === 'number' &&
      Number.isFinite(metadata.format.duration)
        ? metadata.format.duration
        : undefined

    return {
      id: filename,
      filename,
      title,
      ...(artist ? { artist } : {}),
      ...(album ? { album } : {}),
      ...(durationSeconds ? { durationSeconds } : {}),
      ...(cover
        ? { coverUrl: `/api/v1/plugins/music-player/tracks/${encodedName}/cover` }
        : {}),
      sizeBytes: stat.size,
      updatedAt: stat.mtime.toISOString(),
      streamUrl: `/api/v1/plugins/music-player/tracks/${encodedName}`,
    }
  } catch {
    return {
      id: filename,
      filename,
      title: fallbackTitle,
      sizeBytes: stat.size,
      updatedAt: stat.mtime.toISOString(),
      streamUrl: `/api/v1/plugins/music-player/tracks/${encodedName}`,
    }
  }
}

export class PluginMusicService {
  getTracksDir(): string {
    const rootDir = path.dirname(resolveConfigPath())
    const dir = path.resolve(rootDir, RELATIVE_TRACKS_DIR)
    fs.mkdirSync(dir, { recursive: true })
    return dir
  }

  resolveTrackPath(filename: string): string {
    const clean = assertExistingSafeMp3Filename(filename)
    const dir = this.getTracksDir()
    const resolved = path.resolve(dir, clean)
    if (!resolved.startsWith(`${dir}${path.sep}`)) {
      throw new Error('Akses file musik ditolak.')
    }
    return resolved
  }

  async listTracks(): Promise<MusicTrackListResult> {
    const dir = this.getTracksDir()
    const entries = fs.readdirSync(dir, { withFileTypes: true })
    const mp3Entries = entries
      .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.mp3'))
      .sort((a, b) => a.name.localeCompare(b.name))

    const unsupportedFiles: UnsupportedAudioFile[] = entries
      .filter(
        (e) =>
          e.isFile() &&
          !e.name.startsWith('.') &&
          !e.name.toLowerCase().endsWith('.mp3'),
      )
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((e) => ({
        filename: e.name,
        reason: e.name.toLowerCase().endsWith('.wav')
          ? 'Format .wav tidak didukung — konversi ke .mp3 terlebih dahulu.'
          : 'Hanya format .mp3 yang didukung.',
      }))

    const tracks = await Promise.all(
      mp3Entries.map((entry) => {
        const fullPath = path.join(dir, entry.name)
        const stat = fs.statSync(fullPath)
        return buildTrackMetadata(fullPath, entry.name, stat)
      }),
    )

    return {
      tracksDir: RELATIVE_TRACKS_DIR,
      tracks,
      unsupportedFiles,
    }
  }

  async getTrackCover(
    filename: string,
  ): Promise<{ data: Uint8Array; format: string } | null> {
    const filePath = this.resolveTrackPath(filename)
    if (!fs.existsSync(filePath)) return null
    try {
      const metadata = await parseFile(filePath, { duration: false })
      const cover = selectCover(metadata.common.picture)
      if (!cover) return null
      return {
        data: cover.data,
        format: cover.format || 'image/jpeg',
      }
    } catch {
      return null
    }
  }

  async saveTrack(
    filename: string,
    contentBase64: string,
  ): Promise<MusicTrackRecord> {
    const clean = sanitizeUploadMp3Filename(filename)
    const dir = this.getTracksDir()
    const targetPath = path.resolve(dir, clean)
    if (!targetPath.startsWith(`${dir}${path.sep}`)) {
      throw new Error('Akses file musik ditolak.')
    }
    const cleanedBase64 = contentBase64.replace(/^data:audio\/[^;]+;base64,/, '')
    const buffer = Buffer.from(cleanedBase64, 'base64')
    if (buffer.length === 0) {
      throw new Error('File MP3 kosong.')
    }
    fs.writeFileSync(targetPath, buffer)
    const stat = fs.statSync(targetPath)
    return buildTrackMetadata(targetPath, clean, stat)
  }

  deleteTrack(filename: string): boolean {
    const targetPath = this.resolveTrackPath(filename)
    if (!fs.existsSync(targetPath)) return false
    fs.unlinkSync(targetPath)
    return true
  }
}

export const pluginMusicService = new PluginMusicService()

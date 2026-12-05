import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createSqliteDatabaseFile } from '@datapro/adapter-sqlite'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { resolveConfigPath, type RuntimeConfig } from '../config/authConfig.js'
import { createAuthPreHandler } from '../hooks/authGuard.js'
import { resolveStorageDir } from '../services/settingsService.js'

const SQLITE_EXTENSIONS = new Set(['.sqlite', '.sqlite3', '.db', '.db3'])

const browseQuerySchema = z.object({
  dir: z.string().optional(),
  showHidden: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
})

const createSqliteBodySchema = z.object({
  dir: z.string().trim().optional(),
  fileName: z.string().trim().min(1, 'Nama file SQLite wajib diisi').max(120),
  withSampleData: z.boolean().optional().default(false),
})

function isSqliteFilename(name: string): boolean {
  const ext = path.extname(name).toLowerCase()
  return SQLITE_EXTENSIONS.has(ext)
}

function toDisplayPath(fullPath: string, projectRoot: string): string {
  const rel = path.relative(projectRoot, fullPath)
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
    return rel.split(path.sep).join('/')
  }
  return fullPath
}

export function registerFilesystemRoutes(
  app: FastifyInstance,
  getConfig: () => RuntimeConfig,
) {
  const requireAuth = createAuthPreHandler(getConfig)

  app.get(
    '/api/v1/fs/browse',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = browseQuerySchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message: 'Parameter direktori tidak valid.',
        })
      }

      const config = getConfig()
      const projectRoot = path.dirname(resolveConfigPath())
      const storageDir = resolveStorageDir(config)
      fs.mkdirSync(storageDir, { recursive: true })

      const requestedDir = parsed.data.dir?.trim()
      const targetDir = requestedDir ? path.resolve(requestedDir) : storageDir

      if (!fs.existsSync(targetDir)) {
        return reply.status(404).send({
          success: false,
          code: 'DIR_NOT_FOUND',
          message: `Direktori tidak ditemukan: ${targetDir}`,
        })
      }

      const stat = fs.statSync(targetDir)
      if (!stat.isDirectory()) {
        return reply.status(400).send({
          success: false,
          code: 'NOT_A_DIRECTORY',
          message: `Path bukan direktori: ${targetDir}`,
        })
      }

      let rawEntries: fs.Dirent[]
      try {
        rawEntries = fs.readdirSync(targetDir, { withFileTypes: true })
      } catch (error) {
        return reply.status(403).send({
          success: false,
          code: 'PERMISSION_DENIED',
          message:
            error instanceof Error
              ? `Tidak bisa membaca direktori: ${error.message}`
              : 'Akses direktori ditolak.',
        })
      }

      const entries = rawEntries
        .filter((entry) => parsed.data.showHidden || !entry.name.startsWith('.'))
        .map((entry) => {
          const fullPath = path.join(targetDir, entry.name)
          const isDir = entry.isDirectory()
          let sizeBytes = 0
          if (!isDir) {
            try {
              sizeBytes = fs.statSync(fullPath).size
            } catch {
              sizeBytes = 0
            }
          }
          return {
            name: entry.name,
            path: fullPath,
            displayPath: toDisplayPath(fullPath, projectRoot),
            kind: (isDir ? 'dir' : 'file') as 'dir' | 'file',
            sizeBytes,
            isSqlite: !isDir && isSqliteFilename(entry.name),
          }
        })
        .sort((a, b) => {
          if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1
          if (a.isSqlite !== b.isSqlite) return a.isSqlite ? -1 : 1
          return a.name.localeCompare(b.name)
        })

      const parentDir = path.dirname(targetDir)
      return {
        success: true,
        data: {
          currentDir: targetDir,
          parentDir: parentDir !== targetDir ? parentDir : null,
          quickRoots: [
            { label: 'Storage', path: storageDir },
            { label: 'Project Root', path: projectRoot },
            { label: 'Home', path: os.homedir() },
          ],
          entries,
        },
      }
    },
  )

  app.post(
    '/api/v1/fs/sqlite-create',
    { preHandler: requireAuth },
    async (request, reply) => {
      const parsed = createSqliteBodySchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          code: 'VALIDATION_ERROR',
          message:
            parsed.error.issues[0]?.message ?? 'Nama file tidak valid.',
        })
      }

      const config = getConfig()
      const projectRoot = path.dirname(resolveConfigPath())
      const defaultSqliteDir = path.join(resolveStorageDir(config), 'sqlite')
      const baseDir = parsed.data.dir
        ? path.resolve(parsed.data.dir)
        : defaultSqliteDir

      const safeName = path.basename(parsed.data.fileName)
      const normalizedName = isSqliteFilename(safeName)
        ? safeName
        : `${safeName}.sqlite`
      const fullTarget = path.join(baseDir, normalizedName)

      if (fs.existsSync(fullTarget)) {
        return reply.status(409).send({
          success: false,
          code: 'FILE_EXISTS',
          message: `File "${normalizedName}" sudah ada di folder ini.`,
        })
      }

      const createdPath = await createSqliteDatabaseFile(
        fullTarget,
        parsed.data.withSampleData,
      )

      return reply.status(201).send({
        success: true,
        data: {
          filePath: createdPath,
          displayPath: toDisplayPath(createdPath, projectRoot),
        },
      })
    },
  )
}

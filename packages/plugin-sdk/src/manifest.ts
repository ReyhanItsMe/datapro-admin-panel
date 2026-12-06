import { z } from 'zod'
import { KNOWN_PERMISSIONS, unknownPermissions } from './permissions.js'

/** Pola id plugin: huruf kecil/angka/tanda hubung, 2–60 karakter. */
export const PLUGIN_ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,59}$/u

export const pluginIdSchema = z
  .string()
  .trim()
  .regex(PLUGIN_ID_PATTERN, 'ID plugin hanya boleh huruf kecil, angka, dan tanda hubung.')

export const pluginPermissionSchema = z.enum(
  KNOWN_PERMISSIONS as [string, ...string[]],
)

export const pluginEntrySchema = z.object({
  server: z.string().trim().min(1).optional(),
  client: z.string().trim().min(1).optional(),
})

/** Skema manifest `plugin.json` — satu sumber kebenaran untuk host & tooling. */
export const pluginManifestSchema = z.object({
  id: pluginIdSchema,
  name: z.string().trim().min(2).max(80),
  version: z.string().trim().min(1).max(24).default('1.0.0'),
  description: z.string().trim().min(2).max(240),
  permissions: z.array(pluginPermissionSchema).default([]),
  compatible: z.boolean().optional(),
  enabled: z.boolean().optional(),
  entry: pluginEntrySchema.optional(),
})

export type PluginManifest = z.infer<typeof pluginManifestSchema>
export type PluginEntry = z.infer<typeof pluginEntrySchema>

export type ManifestParseResult =
  | { ok: true; manifest: PluginManifest }
  | { ok: false; issues: string[] }

/**
 * Validasi manifest dengan pesan berbahasa Indonesia.
 *
 * Perbedaan penting dari skema lama (`z.array(z.string())`): izin yang tidak
 * dikenal kini menghasilkan pesan yang menyebutkan nama izinnya sekaligus
 * daftar izin yang valid.
 */
export function parsePluginManifest(input: unknown): ManifestParseResult {
  const rawPermissions = readPermissions(input)
  const result = pluginManifestSchema.safeParse(input)

  if (!result.success) {
    const issues = result.error.issues.map(
      (issue) =>
        `${issue.path.join('.') || 'manifest'}: ${issue.message}`,
    )
    const invalid = unknownPermissions(rawPermissions)
    if (invalid.length > 0) {
      // Ditaruh paling depan karena inilah yang biasanya ditampilkan UI
      // (`issues[0]`), dan versi ini jauh lebih informatif daripada pesan
      // mentah zod.
      issues.unshift(
        `Izin tidak dikenal: ${invalid.join(', ')}. Izin yang valid: ${KNOWN_PERMISSIONS.join(', ')}.`,
      )
    }
    return { ok: false, issues }
  }

  return { ok: true, manifest: result.data }
}

function readPermissions(input: unknown): string[] {
  if (typeof input !== 'object' || input === null) return []
  const value = (input as Record<string, unknown>).permissions
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string')
}

/** Cek apakah manifest mendeklarasikan minimal satu entry yang bisa dijalankan. */
export function hasRunnableEntry(manifest: PluginManifest): boolean {
  return Boolean(manifest.entry?.server ?? manifest.entry?.client)
}

/** Ringkasan izin untuk dialog persetujuan pengguna. */
export function summarizePermissions(
  permissions: readonly string[],
): { granted: string[]; unknown: string[] } {
  return {
    granted: permissions.filter((permission) =>
      (KNOWN_PERMISSIONS as readonly string[]).includes(permission),
    ),
    unknown: unknownPermissions(permissions),
  }
}

import { z } from 'zod'

export const ENGINE_OPTIONS = [
  'postgresql',
  'mysql',
  'mariadb',
  'sqlite',
  'mongodb',
  'redis',
] as const

export const GROUP_OPTIONS = ['Local', 'Development', 'Production'] as const

export const connectionFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Nama koneksi minimal 2 karakter')
      .max(60, 'Nama koneksi maksimal 60 karakter'),
    engine: z.enum(ENGINE_OPTIONS),
    group: z.enum(GROUP_OPTIONS),
    host: z.string().trim().optional(),
    port: z.string().trim().optional(),
    database: z
      .string()
      .trim()
      .min(1, 'Nama database, index (0-15), atau file wajib diisi'),
    username: z.string().trim().optional(),
    password: z.string().optional(),
    filePath: z.string().trim().optional(),
    ssl: z.boolean(),
    sslCa: z.string().optional(),
    sslCert: z.string().optional(),
    sslKey: z.string().optional(),
    sslRejectUnauthorized: z.boolean().optional(),
    sshEnabled: z.boolean().optional(),
    sshHost: z.string().trim().optional(),
    sshPort: z.string().trim().optional(),
    sshUsername: z.string().trim().optional(),
    sshAuthMethod: z.enum(['password', 'privateKey']).optional(),
    sshPassword: z.string().optional(),
    sshPrivateKey: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.engine === 'sqlite') {
      if (!data.filePath || data.filePath.trim().length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['filePath'],
          message: 'Path file SQLite wajib diisi',
        })
      }
      return
    }

    if (!data.host || data.host.trim().length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['host'],
        message: 'Host wajib diisi',
      })
    }

    const numericPort = Number(data.port)
    if (
      !data.port ||
      Number.isNaN(numericPort) ||
      numericPort < 1 ||
      numericPort > 65535
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['port'],
        message: 'Port harus antara 1 - 65535',
      })
    }

    if (
      data.engine !== 'mongodb' &&
      data.engine !== 'redis' &&
      (!data.username || data.username.trim().length === 0)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['username'],
        message: 'Username wajib diisi',
      })
    }
  })

export type ConnectionFormValues = z.infer<typeof connectionFormSchema>

import { z } from 'zod'

export function createLoginSchema(allowNoPassword = false) {
  return z.object({
    username: z
      .string()
      .trim()
      .min(1, 'Username wajib diisi')
      .max(64, 'Username maksimal 64 karakter'),
    password: allowNoPassword
      ? z.string().max(512, 'Password maksimal 512 karakter').default('')
      : z
          .string()
          .min(1, 'Password wajib diisi')
          .max(512, 'Password maksimal 512 karakter'),
  })
}

export const loginSchema = createLoginSchema(false)

export type LoginFormValues = z.infer<typeof loginSchema>

import { z } from 'zod'

export const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username minimal 3 karakter')
    .max(64, 'Username maksimal 64 karakter'),
  password: z
    .string()
    .min(6, 'Password minimal 6 karakter')
    .max(128, 'Password maksimal 128 karakter'),
})

export type LoginFormValues = z.infer<typeof loginSchema>

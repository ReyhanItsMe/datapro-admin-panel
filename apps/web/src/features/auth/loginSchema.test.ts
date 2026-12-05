import { describe, expect, it } from 'vitest'
import { createLoginSchema, loginSchema } from './loginSchema'

describe('loginSchema', () => {
  it('accepts valid credentials when password is required', () => {
    const result = loginSchema.safeParse({
      username: 'root',
      password: 'secret-password',
    })
    expect(result.success).toBe(true)
  })

  it('rejects empty username and empty password when allowNoPassword is false', () => {
    const result = loginSchema.safeParse({
      username: '',
      password: '',
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      const errors = result.error.flatten().fieldErrors
      expect(errors.username?.[0]).toContain('wajib diisi')
      expect(errors.password?.[0]).toContain('wajib diisi')
    }
  })

  it('allows empty password when allowNoPassword is true', () => {
    const noPassSchema = createLoginSchema(true)
    const result = noPassSchema.safeParse({
      username: 'root',
      password: '',
    })
    expect(result.success).toBe(true)
  })
})

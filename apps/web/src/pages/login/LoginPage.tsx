import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Eye, EyeOff, Lock, LogIn, Monitor, Moon, Sun, User } from 'lucide-react'
import { BrandLogo } from '../../components/common/BrandLogo'
import { loginSchema } from '../../features/auth/loginSchema'
import { ROUTES } from '../../router/routes'
import { useAuthStore } from '../../stores/authStore'
import { selectResolvedTheme, useThemeStore } from '../../stores/themeStore'

export function LoginPage() {
  const navigate = useNavigate()
  const signIn = useAuthStore((state) => state.signIn)
  const preference = useThemeStore((state) => state.preference)
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const cyclePreference = useThemeStore((state) => state.cyclePreference)

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<{
    username?: string
    password?: string
  }>({})

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const parsed = loginSchema.safeParse({ username, password })
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors
      setErrors({
        username: fieldErrors.username?.[0],
        password: fieldErrors.password?.[0],
      })
      return
    }

    setErrors({})
    signIn(parsed.data.username)
    void navigate({ to: ROUTES.HOME })
  }

  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-neutral-100 px-4 py-10 text-neutral-950 transition-colors dark:bg-[#0a0a0a] dark:text-neutral-100">
      <div className="w-full max-w-sm">
        <div className="rounded-2xl border border-neutral-200 bg-white p-7 shadow-sm dark:border-neutral-800 dark:bg-[#121212]">
          {/* Logo DataPro di atas */}
          <div className="mb-7 flex flex-col items-center text-center">
            <BrandLogo variant="stacked" className="h-32 w-32 p-1 shadow-xs" />
            <h1 className="mt-4 text-lg font-semibold tracking-tight text-neutral-950 dark:text-white">
              Masuk ke DataPro
            </h1>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Universal Local-First Database Admin Panel
            </p>
          </div>

          {/* Form username & password di bawahnya */}
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="username"
                className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
              >
                Username
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400 dark:text-neutral-500" />
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder="admin"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2.5 pr-3 pl-9 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-900 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:placeholder:text-neutral-600 dark:focus:border-neutral-400 dark:focus:bg-[#141414]"
                />
              </div>
              {errors.username ? (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.username}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400 dark:text-neutral-500" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2.5 pr-10 pl-9 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-900 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:placeholder:text-neutral-600 dark:focus:border-neutral-400 dark:focus:bg-[#141414]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? 'Sembunyikan password'
                      : 'Tampilkan password'
                  }
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-neutral-400 transition hover:text-neutral-700 dark:text-neutral-500 dark:hover:text-neutral-200"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {errors.password ? (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.password}
                </p>
              ) : null}
            </div>

            <button
              type="submit"
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-neutral-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800 active:scale-[0.99] dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <LogIn className="h-4 w-4" />
              Login
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between border-t border-neutral-200 pt-4 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
            <Link
              to={ROUTES.HOME}
              className="font-medium text-neutral-700 underline-offset-4 hover:underline dark:text-neutral-300"
            >
              Kembali ke Dashboard
            </Link>
            <button
              type="button"
              onClick={cyclePreference}
              className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 px-2 py-1 text-[11px] font-medium text-neutral-600 transition hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
              title="Ubah mode tema"
            >
              {preference === 'system' ? (
                <Monitor className="h-3.5 w-3.5" />
              ) : resolvedTheme === 'dark' ? (
                <Moon className="h-3.5 w-3.5" />
              ) : (
                <Sun className="h-3.5 w-3.5" />
              )}
              <span>
                {preference === 'system'
                  ? `Device (${resolvedTheme === 'dark' ? 'Gelap' : 'Terang'})`
                  : preference === 'dark'
                    ? 'Gelap'
                    : 'Terang'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

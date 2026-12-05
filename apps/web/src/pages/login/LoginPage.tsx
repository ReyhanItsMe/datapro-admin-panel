import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react'
import { BrandLogo } from '../../components/common/BrandLogo'
import { createLoginSchema } from '../../features/auth/loginSchema'
import { ROUTES } from '../../router/routes'
import { ApiClientError } from '../../services/apiClient'
import { authService } from '../../services/dataproService'
import { useAuthStore } from '../../stores/authStore'
import { selectResolvedTheme, useThemeStore } from '../../stores/themeStore'
import { useToastStore } from '../../stores/toastStore'

export function LoginPage() {
  const navigate = useNavigate()
  const syncSession = useAuthStore((state) => state.syncSession)
  const applySession = useAuthStore((state) => state.applySession)
  const authPolicy = useAuthStore((state) => state.authPolicy)
  const backendReachable = useAuthStore((state) => state.backendReachable)
  const pushToast = useToastStore((state) => state.pushToast)

  const preference = useThemeStore((state) => state.preference)
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const cyclePreference = useThemeStore((state) => state.cyclePreference)

  const [usernameDraft, setUsernameDraft] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errors, setErrors] = useState<{
    username?: string
    password?: string
  }>({})

  const username = usernameDraft ?? authPolicy?.defaultUsername ?? 'root'

  useEffect(() => {
    void syncSession(true).then((authed) => {
      if (authed) {
        void navigate({ to: ROUTES.HOME })
      }
    })
  }, [syncSession, navigate])

  const allowNoPassword = authPolicy?.allowNoPassword ?? false

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)

    const schema = createLoginSchema(allowNoPassword)
    const parsed = schema.safeParse({ username, password })
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors
      setErrors({
        username: fieldErrors.username?.[0],
        password: fieldErrors.password?.[0],
      })
      return
    }

    setErrors({})
    setSubmitting(true)

    try {
      const session = await authService.login({
        username: parsed.data.username,
        password: parsed.data.password ?? '',
      })
      applySession(session)
      pushToast({
        title: `Berhasil masuk sebagai ${session.username}`,
        variant: 'success',
      })
      void navigate({ to: ROUTES.HOME })
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.code === 'NETWORK_ERROR') {
          setFormError(
            'Server backend lokal belum terhubung. Jalankan "npm run dev:server" atau "npm run dev:all".',
          )
        } else {
          setFormError(error.message)
        }
      } else {
        setFormError('Terjadi kesalahan saat memverifikasi login.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-neutral-100 px-4 py-10 text-neutral-950 transition-colors dark:bg-[#0a0a0a] dark:text-neutral-100">
      <div className="w-full max-w-sm">
        <div className="rounded-2xl border border-neutral-200 bg-white p-7 shadow-sm dark:border-neutral-800 dark:bg-[#121212]">
          {/* Logo DataPro di atas */}
          <div className="mb-6 flex flex-col items-center text-center">
            <BrandLogo variant="stacked" className="h-28 w-28 p-1 shadow-xs" />
            <h1 className="mt-4 text-lg font-semibold tracking-tight text-neutral-950 dark:text-white">
              Masuk ke DataPro
            </h1>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Universal Local-First Database Admin Panel
            </p>
          </div>

          {/* Info kebijakan auth lokal */}
          {!backendReachable ? (
            <div className="mb-4 flex items-start justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-[11px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Backend auth belum terhubung di <code>127.0.0.1:8080</code>.
                  Jalankan{' '}
                  <code className="font-mono font-semibold">npm run dev</code>{' '}
                  (atau{' '}
                  <code className="font-mono font-semibold">
                    npm run dev:server
                  </code>
                  ).
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  void syncSession(true)
                }}
                className="shrink-0 rounded-md border border-amber-400/70 px-2 py-0.5 text-[10px] font-semibold transition hover:bg-amber-100 dark:border-amber-700 dark:hover:bg-amber-900/50"
              >
                Coba lagi
              </button>
            </div>
          ) : authPolicy ? (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-[11px] text-neutral-700 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-300">
              {authPolicy.allowNoPassword ? (
                <KeyRound className="h-3.5 w-3.5 shrink-0 text-neutral-600 dark:text-neutral-300" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-neutral-600 dark:text-neutral-300" />
              )}
              <span>
                {authPolicy.allowNoPassword
                  ? `Without Password aktif — langsung masuk sebagai "${authPolicy.defaultUsername}" tanpa password.`
                  : authPolicy.encryptedPassword
                    ? 'Password wajib diisi (verifikasi hash scrypt aktif).'
                    : 'Password wajib diisi sesuai datapro.config.json.'}
              </span>
            </div>
          ) : null}

          {formError ? (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{formError}</span>
            </div>
          ) : null}

          {/* Form username & password */}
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
                  placeholder={authPolicy?.defaultUsername || 'root'}
                  value={username}
                  onChange={(e) => {
                    setUsernameDraft(e.target.value)
                  }}
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2.5 pr-3 pl-9 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:placeholder:text-neutral-600 dark:focus:border-white"
                />
              </div>
              {errors.username ? (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.username}
                </p>
              ) : null}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Password
                </label>
                {allowNoPassword ? (
                  <span className="text-[10px] text-neutral-500 dark:text-neutral-400">
                    Opsional
                  </span>
                ) : null}
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400 dark:text-neutral-500" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder={
                    allowNoPassword ? 'Kosongkan jika tanpa password' : '••••••••'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2.5 pr-10 pl-9 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:placeholder:text-neutral-600 dark:focus:border-white"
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
              disabled={submitting}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-neutral-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <LogIn className="h-4 w-4" />
              {submitting ? 'Memverifikasi...' : 'Login'}
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between border-t border-neutral-200 pt-4 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
            <span className="font-medium text-neutral-600 dark:text-neutral-400">
              Single-Admin Local Auth
            </span>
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

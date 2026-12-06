/**
 * Pengelola siklus hidup proses: start/stop berurutan, tahan gagal, dan
 * punya batas waktu per langkah.
 *
 * Sebelum modul ini ada, `apps/server/src/index.ts` tidak menangani
 * `SIGINT`/`SIGTERM` sama sekali: interval scheduler backup tidak dibersihkan,
 * SSH tunnel tidak ditutup, dan handle adapter (SQLite) tidak di-disconnect.
 */

export type LifecycleState = 'idle' | 'starting' | 'started' | 'stopping' | 'stopped'

export interface LifecycleStepOptions {
  /** Batas waktu satu langkah (ms). Default mengikuti `defaultTimeoutMs`. */
  timeoutMs?: number
  /** Bila `true` (default), langkah lain tetap jalan saat langkah ini gagal. */
  continueOnError?: boolean
}

export interface LifecycleStep {
  name: string
  run: () => void | Promise<void>
  timeoutMs: number
  continueOnError: boolean
}

export interface LifecycleReport {
  ok: boolean
  ran: string[]
  failures: Array<{ name: string; error: Error }>
  skipped: string[]
  durationMs: number
}

export interface LifecycleOptions {
  /** Logger opsional (`info`/`warn`/`error`). */
  log?: (level: 'debug' | 'info' | 'warn' | 'error', message: string) => void
  /** Batas waktu default per langkah, ms. */
  defaultTimeoutMs?: number
  /** Sumber waktu (di-inject untuk test). */
  now?: () => number
}

const DEFAULT_TIMEOUT_MS = 5_000

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value))
}

export class LifecycleManager {
  private readonly startSteps: LifecycleStep[] = []
  private readonly stopSteps: LifecycleStep[] = []
  private readonly log: NonNullable<LifecycleOptions['log']>
  private readonly defaultTimeoutMs: number
  private readonly now: () => number
  private currentState: LifecycleState = 'idle'

  constructor(options: LifecycleOptions = {}) {
    this.log = options.log ?? (() => {})
    this.defaultTimeoutMs = Math.max(1, options.defaultTimeoutMs ?? DEFAULT_TIMEOUT_MS)
    this.now = options.now ?? (() => Date.now())
  }

  get state(): LifecycleState {
    return this.currentState
  }

  onStart(
    name: string,
    run: () => void | Promise<void>,
    options: LifecycleStepOptions = {},
  ): () => void {
    return this.register(this.startSteps, name, run, options)
  }

  onStop(
    name: string,
    run: () => void | Promise<void>,
    options: LifecycleStepOptions = {},
  ): () => void {
    return this.register(this.stopSteps, name, run, options)
  }

  private register(
    target: LifecycleStep[],
    name: string,
    run: () => void | Promise<void>,
    options: LifecycleStepOptions,
  ): () => void {
    if (typeof run !== 'function') {
      throw new Error(`Langkah lifecycle "${name}" harus berupa fungsi.`)
    }
    if (target.some((step) => step.name === name)) {
      throw new Error(`Langkah lifecycle "${name}" sudah terdaftar.`)
    }

    const step: LifecycleStep = {
      name,
      run,
      timeoutMs: Math.max(1, options.timeoutMs ?? this.defaultTimeoutMs),
      continueOnError: options.continueOnError ?? true,
    }
    target.push(step)

    return () => {
      const index = target.indexOf(step)
      if (index >= 0) target.splice(index, 1)
    }
  }

  async start(): Promise<LifecycleReport> {
    if (this.currentState === 'starting' || this.currentState === 'started') {
      return { ok: true, ran: [], failures: [], skipped: [], durationMs: 0 }
    }
    this.currentState = 'starting'
    const report = await this.runSteps([...this.startSteps], 'start')
    this.currentState = report.ok ? 'started' : 'stopped'
    return report
  }

  /**
   * Hentikan semua langkah dengan urutan **LIFO** (kebalikan urutan
   * pendaftaran), karena sumber daya biasanya harus dilepas dalam urutan
   * terbalik dari pembuatannya.
   */
  async stop(): Promise<LifecycleReport> {
    if (this.currentState === 'stopping' || this.currentState === 'stopped') {
      return { ok: true, ran: [], failures: [], skipped: [], durationMs: 0 }
    }
    this.currentState = 'stopping'
    const report = await this.runSteps([...this.stopSteps].reverse(), 'stop')
    this.currentState = 'stopped'
    return report
  }

  private async runSteps(
    steps: LifecycleStep[],
    phase: 'start' | 'stop',
  ): Promise<LifecycleReport> {
    const startedAt = this.now()
    const ran: string[] = []
    const failures: Array<{ name: string; error: Error }> = []
    const skipped: string[] = []

    for (const step of steps) {
      try {
        await this.runWithTimeout(step)
        ran.push(step.name)
        // Start jarang menarik perhatian (dan terjadi sebelum banner tampil);
        // stop justru penting karena pengguna perlu tahu apa yang dilepas.
        this.log(phase === 'start' ? 'debug' : 'info', `lifecycle ${phase}: ${step.name} selesai.`)
      } catch (error) {
        const typed = toError(error)
        failures.push({ name: step.name, error: typed })
        this.log('error', `lifecycle ${phase}: ${step.name} gagal — ${typed.message}`)
        if (!step.continueOnError) {
          skipped.push(
            ...steps.slice(steps.indexOf(step) + 1).map((rest) => rest.name),
          )
          break
        }
      }
    }

    return {
      ok: failures.length === 0,
      ran,
      failures,
      skipped,
      durationMs: this.now() - startedAt,
    }
  }

  private async runWithTimeout(step: LifecycleStep): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        Promise.resolve().then(() => step.run()),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => {
            reject(
              new Error(
                `Langkah "${step.name}" melewati batas waktu ${step.timeoutMs} ms.`,
              ),
            )
          }, step.timeoutMs)
          ;(timer as { unref?: () => void }).unref?.()
        }),
      ])
    } finally {
      if (timer) clearTimeout(timer)
    }
  }
}

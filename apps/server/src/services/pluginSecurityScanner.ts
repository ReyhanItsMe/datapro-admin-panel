import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

export interface PluginEntryConfig {
  server?: string
  client?: string
}

export interface PluginSecurityReport {
  safe: boolean
  codeHash: string
  scannedFiles: string[]
  criticalIssues: string[]
  warnings: string[]
}

const ALLOWED_CODE_EXTS = new Set(['.ts', '.tsx', '.mts', '.js', '.mjs'])

interface ScanRule {
  severity: 'critical' | 'warning'
  pattern: RegExp
  reason: string
}

const CODE_SCAN_RULES: ScanRule[] = [
  {
    severity: 'critical',
    pattern:
      /(?:from\s+['"]|require\s*\(\s*['"]|import\s*\(\s*['"])(?:node:)?(?:child_process|worker_threads|vm|inspector|cluster|dgram|net|tls|dns|os|fs|fs\/promises|http|https|http2|module|readline|repl|v8|perf_hooks|async_hooks)['"]/i,
    reason: 'Akses modul sistem Node.js terlarang (RCE / filesystem / network).',
  },
  {
    severity: 'critical',
    pattern: /['"]node:[^'"]+['"]/i,
    reason: 'Import modul internal node:* diblokir di sandbox plugin.',
  },
  {
    severity: 'critical',
    pattern: /\bprocess\.(?:exit|kill|env|binding|dlopen|mainModule|cwd|chdir)\b/,
    reason: 'Akses langsung ke objek process host diblokir.',
  },
  {
    severity: 'critical',
    pattern: /\b(?:globalThis|global|self|window)\s*\.\s*process\b/,
    reason: 'Akses process melalui global scope diblokir.',
  },
  {
    severity: 'critical',
    pattern: /\b(?:eval|Function)\s*\(|\bnew\s+Function\b/,
    reason: 'Eksekusi kode dinamis (eval / Function) diblokir.',
  },
  {
    severity: 'critical',
    pattern: /\bconstructor\s*\.\s*constructor\b|\bReflect\s*\.\s*construct\b/,
    reason: 'Pola sandbox escape (constructor / Reflect.construct) diblokir.',
  },
  {
    severity: 'critical',
    pattern: /\bimport\s*\(/,
    reason: 'Dynamic import() diblokir untuk mencegah bypass resolver.',
  },
  {
    severity: 'critical',
    pattern:
      /\b(?:document\.cookie|window\.parent|window\.top|localStorage|sessionStorage|indexedDB|navigator\.sendBeacon)\b/,
    reason: 'Akses cookie / storage / parent DOM browser diblokir.',
  },
  {
    severity: 'critical',
    pattern: /\b(?:XMLHttpRequest|WebSocket|EventSource)\b|\bfetch\s*\(/,
    reason:
      'Akses jaringan langsung (fetch / XHR / WebSocket) diblokir; gunakan SDK host DataProPlugin/ctx.',
  },
  {
    severity: 'warning',
    pattern: /\binnerHTML\s*=|\bouterHTML\s*=|\bdocument\.write\b/,
    reason: 'Manipulasi HTML mentah terdeteksi (aman hanya di dalam iframe sandbox).',
  },
  {
    severity: 'warning',
    pattern: /\bwhile\s*\(\s*true\s*\)|\bfor\s*\(\s*;\s*;\s*\)/,
    reason: 'Terdeteksi loop tak terbatas (akan dihentikan otomatis oleh timeout worker).',
  },
]

export function resolveSafePluginEntryPath(
  pluginRootAbs: string,
  relativeEntryPath: string,
): string {
  const trimmed = relativeEntryPath.trim()
  if (
    !trimmed ||
    trimmed.includes('\0') ||
    path.isAbsolute(trimmed) ||
    /^[a-zA-Z]+:/.test(trimmed)
  ) {
    throw new Error(`Path entry plugin tidak valid: "${relativeEntryPath}"`)
  }

  const realRoot = fs.realpathSync(pluginRootAbs)
  const candidate = path.resolve(realRoot, trimmed)
  if (!candidate.startsWith(`${realRoot}${path.sep}`)) {
    throw new Error(`Path entry plugin keluar dari folder plugin: "${relativeEntryPath}"`)
  }
  if (!fs.existsSync(candidate)) {
    throw new Error(`File entry plugin tidak ditemukan: "${relativeEntryPath}"`)
  }

  const realCandidate = fs.realpathSync(candidate)
  if (!realCandidate.startsWith(`${realRoot}${path.sep}`)) {
    throw new Error(`Symlink entry plugin keluar dari folder plugin: "${relativeEntryPath}"`)
  }

  const ext = path.extname(realCandidate).toLowerCase()
  if (!ALLOWED_CODE_EXTS.has(ext)) {
    throw new Error(`Ekstensi entry plugin harus .ts/.tsx/.js/.mjs: "${relativeEntryPath}"`)
  }

  return realCandidate
}

function collectPluginFiles(
  dirAbs: string,
  rootAbs: string,
  out: Array<{ relPath: string; absPath: string }>,
): void {
  const entries = fs.readdirSync(dirAbs, { withFileTypes: true })
  entries.sort((a, b) => a.name.localeCompare(b.name))
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
    const full = path.join(dirAbs, entry.name)
    if (entry.isDirectory()) {
      collectPluginFiles(full, rootAbs, out)
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase()
      if (ALLOWED_CODE_EXTS.has(ext) || entry.name === 'plugin.json' || entry.name === 'manifest.json') {
        out.push({
          relPath: path.relative(rootAbs, full).replace(/\\/g, '/'),
          absPath: full,
        })
      }
    }
  }
}

export function scanPluginCode(
  sourceText: string,
  fileLabel: string,
): { criticalIssues: string[]; warnings: string[] } {
  const criticalIssues: string[] = []
  const warnings: string[] = []

  for (const rule of CODE_SCAN_RULES) {
    if (rule.pattern.test(sourceText)) {
      const msg = `[${fileLabel}] ${rule.reason}`
      if (rule.severity === 'critical') {
        criticalIssues.push(msg)
      } else {
        warnings.push(msg)
      }
    }
  }

  return { criticalIssues, warnings }
}

export function scanPluginDirectory(
  pluginRootAbs: string,
  entry?: PluginEntryConfig,
): PluginSecurityReport {
  const files: Array<{ relPath: string; absPath: string }> = []
  collectPluginFiles(pluginRootAbs, pluginRootAbs, files)

  const hash = crypto.createHash('sha256')
  const scannedFiles: string[] = []
  const criticalIssues: string[] = []
  const warnings: string[] = []

  for (const file of files) {
    const content = fs.readFileSync(file.absPath)
    hash.update(file.relPath)
    hash.update('\0')
    hash.update(content)
    hash.update('\0')

    const ext = path.extname(file.absPath).toLowerCase()
    if (ALLOWED_CODE_EXTS.has(ext)) {
      scannedFiles.push(file.relPath)
      const res = scanPluginCode(content.toString('utf8'), file.relPath)
      criticalIssues.push(...res.criticalIssues)
      warnings.push(...res.warnings)
    }
  }

  if (entry?.server) {
    try {
      resolveSafePluginEntryPath(pluginRootAbs, entry.server)
    } catch (error) {
      criticalIssues.push(
        error instanceof Error ? error.message : 'Entry server tidak valid.',
      )
    }
  }

  if (entry?.client) {
    try {
      resolveSafePluginEntryPath(pluginRootAbs, entry.client)
    } catch (error) {
      criticalIssues.push(
        error instanceof Error ? error.message : 'Entry client tidak valid.',
      )
    }
  }

  return {
    safe: criticalIssues.length === 0,
    codeHash: hash.digest('hex'),
    scannedFiles,
    criticalIssues,
    warnings,
  }
}

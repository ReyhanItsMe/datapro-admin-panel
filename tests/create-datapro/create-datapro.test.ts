import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

/**
 * Uji `create-datapro` (`npx create-datapro`) tanpa jaringan: arsip dibuat dengan
 * `tar` sungguhan, dan pengunduhan ditiru dengan `fetch` palsu.
 */

const REPO_ROOT = path.resolve(__dirname, '../..')
const PACKAGE_DIR = path.join(REPO_ROOT, 'packages', 'create-datapro')
const tempDirs: string[] = []

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

function tempDir(prefix = 'create-datapro-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

async function loadCli() {
  return (await import(/* @vite-ignore */ pathToFileURL(path.join(PACKAGE_DIR, 'index.mjs')).href)) as {
    parseArgs: (argv: string[]) => {
      dir: string | null
      version: string | null
      source: 'npm' | 'github' | 'auto'
      install: boolean
      force: boolean
      help: boolean
    }
    checkNode: (version?: string) => string | null
    validateTarget: (dir: string, options?: { force?: boolean }) => string | null
    writeEntries: (entries: Array<{ path: string; type: string; data: Buffer; mode: number }>, dir: string) => number
    main: (
      argv: string[],
      deps: { fetchImpl: typeof fetch; log: (message: string) => void },
    ) => Promise<number>
    isEntryPoint: (argv1: string | undefined, moduleUrl: string) => boolean
  }
}

async function loadTar() {
  return (await import(/* @vite-ignore */ pathToFileURL(path.join(PACKAGE_DIR, 'lib', 'tar.mjs')).href)) as {
    extractTarGz: (buffer: Buffer, options?: { strip?: number }) => Array<{
      name: string
      path: string | null
      type: 'file' | 'dir'
      data: Buffer
      mode: number
    }>
    normalizeEntryPath: (name: string, strip?: number) => string | null
    parsePaxRecords: (text: string) => Record<string, string>
  }
}

async function loadSource() {
  return (await import(/* @vite-ignore */ pathToFileURL(path.join(PACKAGE_DIR, 'lib', 'source.mjs')).href)) as {
    APP_PACKAGE: string
    buildRegistryTarballUrl: (version: string, registry?: string) => string
    buildGithubTarballUrl: (version: string, repo?: string) => string
    resolveLatestVersion: (options?: { fetchImpl?: typeof fetch }) => Promise<string | null>
    downloadApp: (options: { version: string; fetchImpl?: typeof fetch }) => Promise<{
      buffer: Buffer
      source: string
    }>
    buildLockfileUrl: (version: string) => string
    downloadLockfile: (options: { version: string; fetchImpl?: typeof fetch }) => Promise<string | null>
    resolveRegistry: (env?: Record<string, string | undefined>) => string
  }
}

async function loadArchive() {
  return (await import(/* @vite-ignore */ pathToFileURL(path.join(PACKAGE_DIR, 'lib', 'appArchive.mjs')).href)) as {
    inspectAppArchive: (
      buffer: Buffer,
      options?: { expectedVersion?: string },
    ) => { ok: boolean; reason?: string; version?: string; fileCount?: number }
    isPlaceholderVersion: (version: string) => boolean
    isPrereleaseVersion: (version: string) => boolean
  }
}

/** Arsip `.tar.gz` berisi `package/…`, seperti hasil `npm pack`. */
function makeTarball(files: Record<string, string>): Buffer {
  const work = tempDir('tar-src-')
  const pkg = path.join(work, 'package')
  fs.mkdirSync(pkg, { recursive: true })
  for (const [relative, contents] of Object.entries(files)) {
    const destination = path.join(pkg, relative)
    fs.mkdirSync(path.dirname(destination), { recursive: true })
    fs.writeFileSync(destination, contents)
  }
  const out = path.join(work, 'app.tgz')

  const tar = spawnSync('tar', ['-czf', out, '-C', work, 'package'], { encoding: 'utf8' })
  if (tar.status !== 0) throw new Error(`tar gagal: ${tar.stderr}`)
  return fs.readFileSync(out)
}

/** Arsip aplikasi yang lengkap (lolos pemeriksaan struktur). */
function makeNpmStyleTarball(version = '1.2.0'): Buffer {
  return makeTarball({
    'package.json': JSON.stringify({ name: 'datapro-admin-panel', version, workspaces: ['apps/*'] }),
    'apps/server/package.json': JSON.stringify({ name: '@datapro/server', version }),
    'apps/web/package.json': JSON.stringify({ name: '@datapro/web', version }),
    'apps/server/index.js': '// server\n',
    'scripts/start.mjs': '// start\n',
  })
}

/** Arsip placeholder persis seperti yang dibuat npm saat staged publishing. */
function makePlaceholderTarball(): Buffer {
  return makeTarball({
    'package.json': JSON.stringify({
      name: 'datapro-admin-panel',
      version: '0.0.0-stage',
      stub: true,
      description: 'Temporary package placeholder for staged publishing',
    }),
    'README.md': '# Temporary Holding Version\n',
  })
}

describe('isEntryPoint', () => {
  it('mengenali pemanggilan lewat symlink (cara kerja bin/npx)', async () => {
    const { isEntryPoint } = await loadCli()
    const dir = tempDir()
    const link = path.join(dir, 'create-datapro')
    fs.symlinkSync(path.join(PACKAGE_DIR, 'index.mjs'), link)

    const moduleUrl = pathToFileURL(path.join(PACKAGE_DIR, 'index.mjs')).href
    expect(isEntryPoint(link, moduleUrl)).toBe(true)
    expect(isEntryPoint(path.join(PACKAGE_DIR, 'index.mjs'), moduleUrl)).toBe(true)
  })

  it('menolak berkas lain dan argv kosong', async () => {
    const { isEntryPoint } = await loadCli()
    const moduleUrl = pathToFileURL(path.join(PACKAGE_DIR, 'index.mjs')).href
    expect(isEntryPoint('/bin/sh', moduleUrl)).toBe(false)
    expect(isEntryPoint(undefined, moduleUrl)).toBe(false)
  })
})

describe('parseArgs', () => {
  it('menggunakan nilai bawaan', async () => {
    const { parseArgs } = await loadCli()
    expect(parseArgs([])).toEqual({
      dir: null,
      version: null,
      source: 'auto',
      install: true,
      force: false,
      yes: false,
      help: false,
    })
  })

  it('membaca folder, versi, dan opsi', async () => {
    const { parseArgs } = await loadCli()
    expect(parseArgs(['panel-saya', '--version', '1.2.0', '--skip-install', '--force'])).toMatchObject({
      dir: 'panel-saya',
      version: '1.2.0',
      install: false,
      force: true,
    })
  })

  it('membaca --source dan menolak nilai yang tidak dikenal', async () => {
    const { parseArgs } = await loadCli()
    expect(parseArgs(['--source', 'github']).source).toBe('github')
    expect(() => parseArgs(['--source', 'ftp'])).toThrow(/harus npm, github, atau auto/)
  })

  it('menolak opsi dan argumen yang tidak dikenal', async () => {
    const { parseArgs } = await loadCli()
    expect(() => parseArgs(['--ngawur'])).toThrow(/tidak dikenal/)
    expect(() => parseArgs(['a', 'b'])).toThrow(/berlebih/)
  })
})

describe('checkNode', () => {
  it('menolak Node di bawah 20.19', async () => {
    const { checkNode } = await loadCli()
    expect(checkNode('20.18.0')).toMatch(/20\.19\.0\+/)
    expect(checkNode('18.20.4')).toMatch(/dibutuhkan/)
  })

  it('menerima 20.19+ dan versi lebih baru', async () => {
    const { checkNode } = await loadCli()
    expect(checkNode('20.19.0')).toBeNull()
    expect(checkNode('22.11.0')).toBeNull()
  })
})

describe('validateTarget', () => {
  it('menerima folder yang belum ada dan folder kosong', async () => {
    const { validateTarget } = await loadCli()
    const parent = tempDir()
    expect(validateTarget(path.join(parent, 'baru'))).toBeNull()
    const kosong = path.join(parent, 'kosong')
    fs.mkdirSync(kosong)
    expect(validateTarget(kosong)).toBeNull()
  })

  it('menolak folder berisi kecuali --force', async () => {
    const { validateTarget } = await loadCli()
    const penuh = tempDir()
    fs.writeFileSync(path.join(penuh, 'catatan.txt'), 'x')
    expect(validateTarget(penuh)).toMatch(/tidak kosong/)
    expect(validateTarget(penuh, { force: true })).toBeNull()
  })
})

describe('ekstraksi tar.gz', () => {
  it('membaca arsip gaya npm pack dan membuang folder pembungkus', async () => {
    const { extractTarGz } = await loadTar()
    const entries = extractTarGz(makeNpmStyleTarball())

    const paths = entries.map((entry) => entry.path).filter(Boolean)
    expect(paths).toContain('package.json')
    expect(paths).toContain('apps/server/index.js')
    expect(paths.some((entry) => entry?.startsWith('package/'))).toBe(false)

    const manifest = entries.find((entry) => entry.path === 'package.json')
    expect(manifest?.type).toBe('file')
    expect(manifest?.data.toString('utf8')).toContain('datapro-admin-panel')
  })

  it('menolak path absolut dan keluar folder', async () => {
    const { normalizeEntryPath } = await loadTar()
    expect(normalizeEntryPath('/etc/passwd')).toBeNull()
    expect(normalizeEntryPath('package/../../etc/passwd')).toBeNull()
    expect(normalizeEntryPath('C:/Windows/system32')).toBeNull()
    expect(normalizeEntryPath('package/')).toBeNull()
    expect(normalizeEntryPath('package/apps/web/index.html')).toBe('apps/web/index.html')
  })

  it('membaca catatan pax untuk nama panjang', async () => {
    const { parsePaxRecords } = await loadTar()
    // Format pax: "<panjang> <kunci>=<nilai>\n", dengan panjang mencakup
    // digit panjangnya sendiri, spasi, dan newline.
    const body = 'path=package/very/long/name.txt\n'
    let length = body.length + 2
    while (String(length).length + 1 + body.length !== length) length = String(length).length + 1 + body.length

    expect(parsePaxRecords(`${length} ${body}`).path).toBe('package/very/long/name.txt')
  })

  it('writeEntries menolak entri yang keluar dari folder tujuan', async () => {
    const { writeEntries } = await loadCli()
    const target = tempDir()
    expect(() =>
      writeEntries([{ path: '../keluar.txt', type: 'file', data: Buffer.from('x'), mode: 0o644 }], target),
    ).toThrow(/keluar dari folder tujuan/)
  })
})

describe('validasi isi arsip', () => {
  it('menolak placeholder staged publishing (stub: true)', async () => {
    const { inspectAppArchive } = await loadArchive()
    const result = inspectAppArchive(makePlaceholderTarball())
    expect(result.ok).toBe(false)
    expect(result.reason).toMatch(/placeholder/i)
  })

  it('menerima arsip aplikasi yang lengkap', async () => {
    const { inspectAppArchive } = await loadArchive()
    const result = inspectAppArchive(makeNpmStyleTarball('1.2.0'), { expectedVersion: '1.2.0' })
    expect(result.ok).toBe(true)
    expect(result.version).toBe('1.2.0')
    expect(result.fileCount).toBeGreaterThan(0)
  })

  it('menolak arsip dengan versi berbeda dari yang diminta', async () => {
    const { inspectAppArchive } = await loadArchive()
    const result = inspectAppArchive(makeNpmStyleTarball('1.1.1'), { expectedVersion: '1.2.0' })
    expect(result.ok).toBe(false)
    expect(result.reason).toMatch(/diharapkan 1\.2\.0/)
  })

  it('menolak paket lain dan arsip yang strukturnya tidak lengkap', async () => {
    const { inspectAppArchive } = await loadArchive()
    const otherPackage = makeTarball({ 'package.json': JSON.stringify({ name: 'paket-lain', version: '9.9.9' }) })
    expect(inspectAppArchive(otherPackage).reason).toMatch(/paket lain/)

    const incomplete = makeTarball({ 'package.json': JSON.stringify({ name: 'datapro-admin-panel', version: '1.2.0' }) })
    expect(inspectAppArchive(incomplete).reason).toMatch(/struktur aplikasi tidak lengkap/)
  })

  it('menolak data yang bukan tar.gz', async () => {
    const { inspectAppArchive } = await loadArchive()
    expect(inspectAppArchive(Buffer.from('<html>404</html>')).ok).toBe(false)
  })

  it('mengenali versi placeholder', async () => {
    const { isPlaceholderVersion, isPrereleaseVersion } = await loadArchive()
    expect(isPlaceholderVersion('0.0.0-stage')).toBe(true)
    expect(isPlaceholderVersion('0.0.0')).toBe(true)
    expect(isPlaceholderVersion('1.2.0')).toBe(false)
    expect(isPrereleaseVersion('1.2.0-beta.1')).toBe(true)
    expect(isPrereleaseVersion('1.2.0')).toBe(false)
  })
})

describe('sumber unduhan', () => {
  it('menyusun URL registry dan GitHub', async () => {
    const { buildRegistryTarballUrl, buildGithubTarballUrl } = await loadSource()
    expect(buildRegistryTarballUrl('1.2.0')).toBe(
      'https://registry.npmjs.org/datapro-admin-panel/-/datapro-admin-panel-1.2.0.tgz',
    )
    expect(buildGithubTarballUrl('1.2.0')).toBe(
      'https://codeload.github.com/ReyhanItsMe/datapro-admin-panel/tar.gz/refs/tags/v1.2.0',
    )
  })

  it('membaca versi terbaru dari registry', async () => {
    const { resolveLatestVersion } = await loadSource()
    const fetchImpl = (async () => new Response(JSON.stringify({ version: '1.2.0' }), { status: 200 })) as unknown as typeof fetch
    expect(await resolveLatestVersion({ fetchImpl })).toBe('1.2.0')
  })

  it('mengembalikan null bila registry tidak terjangkau', async () => {
    const { resolveLatestVersion } = await loadSource()
    const fetchImpl = (async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    expect(await resolveLatestVersion({ fetchImpl })).toBeNull()
  })

  it('jatuh ke GitHub bila registry 404', async () => {
    const { downloadApp } = await loadSource()
    const tarball = makeNpmStyleTarball()
    const seen: string[] = []
    const fetchImpl = (async (url: string) => {
      seen.push(String(url))
      if (String(url).includes('registry.npmjs.org')) return new Response('not found', { status: 404 })
      return new Response(tarball, { status: 200 })
    }) as unknown as typeof fetch

    const result = await downloadApp({ version: '1.2.0', fetchImpl })
    expect(result.source).toBe('github')
    expect(result.buffer.length).toBe(tarball.length)
    expect(seen[0]).toContain('registry.npmjs.org')
    expect(seen[1]).toContain('codeload.github.com')
  })

  it('melewati tarball placeholder npm lalu memakai GitHub', async () => {
    const { downloadApp } = await loadSource()
    const seen: string[] = []
    const fetchImpl = (async (url: string) => {
      seen.push(String(url))
      if (String(url).includes('registry.npmjs.org')) return new Response(makePlaceholderTarball(), { status: 200 })
      return new Response(makeNpmStyleTarball('1.2.0'), { status: 200 })
    }) as unknown as typeof fetch

    const result = await downloadApp({ version: '1.2.0', fetchImpl })
    expect(result.source).toBe('github')
    expect(seen[0]).toContain('registry.npmjs.org')
  })

  it('menolak bila semua sumber hanya berisi placeholder', async () => {
    const { downloadApp } = await loadSource()
    const fetchImpl = (async () => new Response(makePlaceholderTarball(), { status: 200 })) as unknown as typeof fetch
    await expect(downloadApp({ version: '1.2.0', fetchImpl })).rejects.toThrow(/placeholder/)
  })

  it('--source npm tidak mencoba GitHub', async () => {
    const { downloadApp } = await loadSource()
    const seen: string[] = []
    const fetchImpl = (async (url: string) => {
      seen.push(String(url))
      return new Response('nope', { status: 500 })
    }) as unknown as typeof fetch

    await expect(downloadApp({ version: '1.2.0', fetchImpl, source: 'npm' })).rejects.toThrow(/Gagal mengunduh/)
    expect(seen).toHaveLength(1)
    expect(seen[0]).toContain('registry.npmjs.org')
  })

  it('melempar pesan jelas bila semua sumber gagal', async () => {
    const { downloadApp } = await loadSource()
    const fetchImpl = (async () => new Response('nope', { status: 500 })) as unknown as typeof fetch
    await expect(downloadApp({ version: '9.9.9', fetchImpl })).rejects.toThrow(/Gagal mengunduh DataPro v9\.9\.9/)
  })
})

describe('lockfile dan registry', () => {
  it('menyusun URL lockfile pada tag rilis', async () => {
    const { buildLockfileUrl } = await loadSource()
    expect(buildLockfileUrl('1.2.0')).toBe(
      'https://raw.githubusercontent.com/ReyhanItsMe/datapro-admin-panel/v1.2.0/package-lock.json',
    )
  })

  it('mengembalikan null bila lockfile tidak tersedia', async () => {
    const { downloadLockfile } = await loadSource()
    const fetchImpl = (async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    expect(await downloadLockfile({ version: '1.2.0', fetchImpl })).toBeNull()
  })

  it('menolak respons yang bukan JSON (mis. halaman 404 HTML)', async () => {
    const { downloadLockfile } = await loadSource()
    const fetchImpl = (async () => new Response('<!doctype html>', { status: 200 })) as unknown as typeof fetch
    expect(await downloadLockfile({ version: '1.2.0', fetchImpl })).toBeNull()
  })

  it('mengambil lockfile valid apa adanya', async () => {
    const { downloadLockfile } = await loadSource()
    const body = JSON.stringify({ name: 'datapro-admin-panel', lockfileVersion: 3, packages: {} })
    const fetchImpl = (async () => new Response(body, { status: 200 })) as unknown as typeof fetch
    expect(await downloadLockfile({ version: '1.2.0', fetchImpl })).toBe(body)
  })

  it('registry bisa diganti lewat DATAPRO_REGISTRY', async () => {
    const { resolveRegistry } = await loadSource()
    expect(resolveRegistry({})).toBe('https://registry.npmjs.org')
    expect(resolveRegistry({ DATAPRO_REGISTRY: 'http://localhost:4873/' })).toBe('http://localhost:4873/')
    expect(resolveRegistry({ DATAPRO_REGISTRY: '   ' })).toBe('https://registry.npmjs.org')
  })
})

describe('main (end-to-end, tanpa jaringan)', () => {
  it('memasang aplikasi ke folder baru dan mencetak langkah berikutnya', async () => {
    const { main } = await loadCli()
    const tarball = makeNpmStyleTarball()
    const workspace = tempDir()
    const target = path.join(workspace, 'panel-saya')
    const logs: string[] = []

    const lockfile = JSON.stringify({ name: 'datapro-admin-panel', lockfileVersion: 3, packages: {} })
    const fetchImpl = (async (url: string) => {
      const target = String(url)
      if (target.endsWith('/latest')) return new Response(JSON.stringify({ version: '1.2.0' }), { status: 200 })
      if (target.endsWith('package-lock.json')) return new Response(lockfile, { status: 200 })
      return new Response(tarball, { status: 200 })
    }) as unknown as typeof fetch

    const code = await main([target, '--skip-install'], { fetchImpl, log: (line) => logs.push(line) })

    expect(code).toBe(0)
    expect(fs.existsSync(path.join(target, 'package.json'))).toBe(true)
    expect(fs.existsSync(path.join(target, 'apps', 'server', 'index.js'))).toBe(true)
    // npm membuang lockfile dari tarball — scaffolder harus mengisinya kembali
    expect(fs.readFileSync(path.join(target, 'package-lock.json'), 'utf8')).toBe(lockfile)
    const output = logs.join('\n')
    expect(output).toContain('DataPro v1.2.0 siap')
    expect(output).toContain('npm start')
    expect(output).not.toContain('npm install…')
  })

  it('berhenti dengan pesan staged publishing bila registry hanya punya placeholder', async () => {
    const { main } = await loadCli()
    const workspace = tempDir()
    const logs: string[] = []
    const fetchImpl = (async (url: string) => {
      if (String(url).endsWith('/latest')) return new Response(JSON.stringify({ version: '0.0.0-stage' }), { status: 200 })
      return new Response(makePlaceholderTarball(), { status: 200 })
    }) as unknown as typeof fetch

    const code = await main([path.join(workspace, 'panel'), '--skip-install'], {
      fetchImpl,
      log: (line) => logs.push(line),
    })

    expect(code).toBe(1)
    expect(logs.join('\n')).toContain('placeholder')
  })

  it('menolak folder yang sudah berisi', async () => {
    const { main } = await loadCli()
    const target = tempDir()
    fs.writeFileSync(path.join(target, 'ada.txt'), 'x')
    const errors: string[] = []

    const code = await main([target, '--skip-install'], {
      fetchImpl: (async () => new Response('', { status: 200 })) as unknown as typeof fetch,
      log: () => {},
    })

    expect(code).toBe(1)
    expect(errors).toHaveLength(0)
  })
})

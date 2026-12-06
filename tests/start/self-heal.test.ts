import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

/**
 * Uji `scripts/start.mjs` terhadap kondisi repo yang rusak.
 *
 * Setiap kasus membuat repo tiruan berisi manifest minimal dan satu `npm` palsu
 * di PATH, sehingga alur "install → gagal → pulih" bisa diuji deterministik
 * tanpa jaringan dan tanpa benar-benar memasang 500 paket.
 */

const REPO_ROOT = path.resolve(__dirname, '../..')
const tempDirs: string[] = []

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

type Fixture = { root: string; npmLog: string; binDir: string }

function createFixture(options: { lockfile?: object | string | null; npmBody: string }): Fixture {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'datapro-start-'))
  tempDirs.push(root)

  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true })
  fs.mkdirSync(path.join(root, 'packages', 'core'), { recursive: true })
  fs.writeFileSync(
    path.join(root, 'package.json'),
    JSON.stringify({ name: 'fixture', version: '1.0.0', workspaces: ['packages/*'] }, null, 2),
  )
  fs.writeFileSync(
    path.join(root, 'packages', 'core', 'package.json'),
    JSON.stringify({ name: '@datapro/core', version: '1.0.0' }, null, 2),
  )
  for (const script of ['start.mjs', 'setup.mjs']) {
    fs.copyFileSync(path.join(REPO_ROOT, 'scripts', script), path.join(root, 'scripts', script))
  }

  if (options.lockfile !== null && options.lockfile !== undefined) {
    const body =
      typeof options.lockfile === 'string' ? options.lockfile : JSON.stringify(options.lockfile, null, 2)
    fs.writeFileSync(path.join(root, 'package-lock.json'), body)
  }

  const binDir = path.join(root, '.fakebin')
  fs.mkdirSync(binDir, { recursive: true })
  const npmLog = path.join(root, 'npm-calls.log')
  fs.writeFileSync(npmLog, '')
  fs.writeFileSync(path.join(binDir, 'npm'), `#!/bin/sh\n${options.npmBody}\n`, { mode: 0o755 })

  return { root, npmLog, binDir }
}

function runStartWith(fixture: Fixture, args: string[]) {
  const result = spawnSync(process.execPath, ['scripts/start.mjs', ...args], {
    cwd: fixture.root,
    encoding: 'utf8',
    env: {
      ...process.env,
      NO_COLOR: '1',
      FAKE_NPM_LOG: fixture.npmLog,
      PATH: `${fixture.binDir}${path.delimiter}${process.env.PATH ?? ''}`,
    },
  })
  return { ...result, npmCalls: fs.readFileSync(fixture.npmLog, 'utf8').split('\n').filter(Boolean) }
}

function runStart(fixture: Fixture) {
  return runStartWith(fixture, ['--no-build', '--yes', '--dry-run'])
}

/** Buat `dist` + penanda build tiruan (mtime di masa lalu agar cek mtime lolos). */
function writeBuildOutputs(fixture: Fixture, buildVersion: string, withStamp = true, futureMtime = false) {
  const distDir = path.join(fixture.root, 'apps', 'server', 'dist')
  const webDir = path.join(fixture.root, 'apps', 'web', 'dist')
  fs.mkdirSync(distDir, { recursive: true })
  fs.mkdirSync(webDir, { recursive: true })
  fs.writeFileSync(path.join(distDir, 'index.js'), '// hasil build\n')
  fs.writeFileSync(path.join(webDir, 'index.html'), '<!doctype html>\n')
  if (withStamp) {
    fs.writeFileSync(
      path.join(distDir, 'build-info.json'),
      JSON.stringify({ name: '@datapro/server', version: buildVersion, builtAt: new Date().toISOString() }),
    )
  }
  const when = futureMtime ? new Date(Date.now() + 3_600_000) : new Date('2020-01-01T00:00:00Z')
  for (const file of [path.join(distDir, 'index.js'), path.join(webDir, 'index.html')]) fs.utimesSync(file, when, when)
}

/** Lockfile lama: paket internal diambil dari registry publik (penyebab 404). */
const STALE_LOCKFILE = {
  name: 'fixture',
  lockfileVersion: 3,
  requires: true,
  packages: {
    '': { name: 'fixture', workspaces: ['packages/*'] },
    'node_modules/@datapro/core': {
      version: '0.30.0',
      resolved: 'https://registry.npmjs.org/@datapro/core/-/core-0.30.0.tgz',
    },
    'node_modules/@datapro/contracts': {
      version: '0.30.0',
      resolved: 'https://registry.npmjs.org/@datapro/contracts/-/contracts-0.30.0.tgz',
    },
  },
}

const CLEAN_LOCKFILE = { name: 'fixture', lockfileVersion: 3, packages: { '': {} } }

const npmSucceeds = `if [ "$1" = "install" ]; then
  mkdir -p node_modules && echo '{}' > node_modules/.package-lock.json
fi
echo "$@" >> "$FAKE_NPM_LOG"
exit 0`

describe('scripts/start.mjs — pemulihan otomatis', () => {
  it('mengarantina lockfile yang menunjuk registry lalu install ulang', () => {
    const fixture = createFixture({ lockfile: STALE_LOCKFILE, npmBody: npmSucceeds })
    const result = runStart(fixture)

    expect(result.status).toBe(0)
    expect(result.stdout).toContain('tidak tertaut ke workspace')
    expect(result.npmCalls).toHaveLength(1)

    // lockfile lama dipindahkan, bukan dihapus
    const backups = fs.readdirSync(fixture.root).filter((name) => name.startsWith('package-lock.json.bak-'))
    expect(backups).toHaveLength(1)
    expect(fs.existsSync(path.join(fixture.root, 'package-lock.json'))).toBe(false)
  })

  it('mempertahankan lockfile yang sudah benar', () => {
    const fixture = createFixture({ lockfile: CLEAN_LOCKFILE, npmBody: npmSucceeds })
    const result = runStart(fixture)

    expect(result.status).toBe(0)
    expect(fs.existsSync(path.join(fixture.root, 'package-lock.json'))).toBe(true)
    expect(fs.readdirSync(fixture.root).filter((n) => n.startsWith('package-lock.json.bak-'))).toHaveLength(0)
  })

  it('mengulang install sekali saat percobaan pertama gagal 404', () => {
    const fixture = createFixture({
      lockfile: CLEAN_LOCKFILE,
      npmBody: `echo "$@" >> "$FAKE_NPM_LOG"
if [ -f package-lock.json ]; then
  echo "npm ERR! code E404"
  echo "npm ERR! 404 Not Found - GET https://registry.npmjs.org/@datapro%2fcontracts"
  exit 1
fi
mkdir -p node_modules && echo '{}' > node_modules/.package-lock.json
exit 0`,
    })
    const result = runStart(fixture)

    expect(result.status).toBe(0)
    expect(result.stdout).toContain('mencoba sekali lagi')
    expect(result.npmCalls).toHaveLength(2)
    expect(fs.readdirSync(fixture.root).filter((n) => n.startsWith('package-lock.json.bak-'))).toHaveLength(1)
  })

  it('mengulang dengan batas memori lebih tinggi saat OOM (kode 137)', () => {
    const fixture = createFixture({
      lockfile: CLEAN_LOCKFILE,
      npmBody: `echo "\${NODE_OPTIONS:-none}|$*" >> "$FAKE_NPM_LOG"
case "\${NODE_OPTIONS:-none}" in
  *max-old-space-size*) mkdir -p node_modules && echo '{}' > node_modules/.package-lock.json; exit 0 ;;
  *) exit 137 ;;
esac`,
    })
    const result = runStart(fixture)

    expect(result.status).toBe(0)
    expect(result.stdout).toContain('kehabisan memori')
    const lastCall = result.npmCalls.at(-1) ?? ''
    expect(lastCall).toContain('--max-old-space-size=2048')
    // flag NODE_OPTIONS yang sudah ada tidak dibuang
    if (process.env.NODE_OPTIONS) {
      expect(lastCall).toContain(process.env.NODE_OPTIONS.split(/\s+/)[0])
    }
  })

  it('jatuh ke --legacy-peer-deps saat npm berhenti dengan galat edgesOut', () => {
    const fixture = createFixture({
      lockfile: CLEAN_LOCKFILE,
      npmBody: `echo "$@" >> "$FAKE_NPM_LOG"
case "$*" in
  *--legacy-peer-deps*) mkdir -p node_modules && echo '{}' > node_modules/.package-lock.json; exit 0 ;;
esac
echo "npm error Cannot read properties of null (reading 'edgesOut')"
exit 1`,
    })
    const result = runStart(fixture)

    expect(result.status).toBe(0)
    expect(result.stdout).toContain('--legacy-peer-deps')
    expect(result.npmCalls.some((call) => call.includes('--legacy-peer-deps'))).toBe(true)
    // node_modules setengah jadi dibuang sebelum percobaan terakhir
    expect(fs.existsSync(path.join(fixture.root, 'node_modules'))).toBe(true)
  })

  it('tidak memanggil npm saat node_modules sudah mutakhir', () => {
    const fixture = createFixture({ lockfile: CLEAN_LOCKFILE, npmBody: npmSucceeds })
    fs.mkdirSync(path.join(fixture.root, 'node_modules'))
    fs.writeFileSync(path.join(fixture.root, 'node_modules', '.package-lock.json'), '{}')
    const past = new Date('2020-01-01T00:00:00Z')
    fs.utimesSync(path.join(fixture.root, 'package-lock.json'), past, past)

    const result = runStart(fixture)

    expect(result.status).toBe(0)
    expect(result.npmCalls).toHaveLength(0)
    expect(result.stdout).toContain('node_modules sudah mutakhir')
  })

  it('mengarantina lockfile yang rusak secara sintaks', () => {
    const fixture = createFixture({ lockfile: '{ bukan json', npmBody: npmSucceeds })
    const result = runStart(fixture)

    expect(result.status).toBe(0)
    expect(result.stdout).toContain('tidak bisa dibaca')
    expect(fs.readdirSync(fixture.root).filter((n) => n.startsWith('package-lock.json.bak-'))).toHaveLength(1)
  })
})

describe('scripts/start.mjs — build usang', () => {
  const cleanInstall = `if [ "$1" = "install" ]; then mkdir -p node_modules && echo '{}' > node_modules/.package-lock.json; fi
echo "$@" >> "$FAKE_NPM_LOG"
exit 0`

  function readyFixture(buildVersion: string, withStamp = true) {
    const fixture = createFixture({ lockfile: CLEAN_LOCKFILE, npmBody: cleanInstall })
    fs.mkdirSync(path.join(fixture.root, 'node_modules'))
    fs.writeFileSync(path.join(fixture.root, 'node_modules', '.package-lock.json'), '{}')
    const past = new Date('2020-01-01T00:00:00Z')
    fs.utimesSync(path.join(fixture.root, 'package-lock.json'), past, past)
    writeBuildOutputs(fixture, buildVersion, withStamp)
    return fixture
  }

  it('membangun ulang bila penanda build berbeda versi dengan sumber', () => {
    const fixture = readyFixture('0.0.9')
    const result = runStartWith(fixture, ['--no-install', '--yes', '--dry-run'])

    expect(result.status).toBe(0)
    expect(result.stdout).toContain('hasil build dari v0.0.9')
    expect(result.npmCalls.some((call) => call.startsWith('run build'))).toBe(true)
  })

  it('membangun ulang bila penanda build tidak ada (dist sebelum v1.1.1)', () => {
    const fixture = readyFixture('1.0.0', false)
    const result = runStartWith(fixture, ['--no-install', '--yes', '--dry-run'])

    expect(result.status).toBe(0)
    expect(result.stdout).toContain('penanda build belum ada')
    expect(result.npmCalls.some((call) => call.startsWith('run build'))).toBe(true)
  })

  it('tidak membangun ulang bila versi build sama dengan sumber', () => {
    const fixture = createFixture({ lockfile: CLEAN_LOCKFILE, npmBody: cleanInstall })
    fs.mkdirSync(path.join(fixture.root, 'node_modules'))
    fs.writeFileSync(path.join(fixture.root, 'node_modules', '.package-lock.json'), '{}')
    const rootVersion = (JSON.parse(fs.readFileSync(path.join(fixture.root, 'package.json'), 'utf8')) as { version: string })
      .version
    // mtime build dibuat lebih baru dari sumber: hanya cek versi yang bisa menangkap staleness
    writeBuildOutputs(fixture, rootVersion, true, true)
    const past = new Date('2020-01-01T00:00:00Z')
    fs.utimesSync(path.join(fixture.root, 'package-lock.json'), past, past)

    const result = runStartWith(fixture, ['--no-install', '--yes', '--dry-run'])

    expect(result.status).toBe(0)
    expect(result.npmCalls.some((call) => call.startsWith('run build'))).toBe(false)
    expect(result.stdout).toContain('hasil build sudah mutakhir')
  })

  it('--doctor melaporkan versi build yang tertinggal', () => {
    const fixture = readyFixture('0.0.9')
    const result = spawnSync(process.execPath, ['scripts/start.mjs', '--doctor'], {
      cwd: fixture.root,
      encoding: 'utf8',
      env: { ...process.env, NO_COLOR: '1' },
    })

    expect(result.status).toBe(1)
    expect(result.stdout).toContain('hasil build dari v0.0.9')
  })
})

describe('scripts/start.mjs — --doctor', () => {
  it('melaporkan kondisi lingkungan dan lockfile repo ini', () => {
    const result = spawnSync(process.execPath, ['scripts/start.mjs', '--doctor'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: { ...process.env, NO_COLOR: '1' },
    })

    expect(result.stdout).toContain('DataPro — laporan lingkungan')
    expect(result.stdout).toContain('package-lock.json')
    expect(result.stdout).toContain('Node.js')
    // repo ini tidak boleh punya lockfile yang menunjuk registry
    expect(result.stdout).not.toContain('workspace-not-linked')
  })
})

describe('scripts/start.mjs — fungsi murni', () => {
  it('inspectLockfile membedakan entri tertaut dan tidak tertaut', async () => {
    const moduleUrl = pathToFileURL(path.join(REPO_ROOT, 'scripts', 'start.mjs')).href
    const mod = (await import(/* @vite-ignore */ moduleUrl)) as {
      inspectLockfile: (root?: string) => { status: string; badEntries: string[] }
      withMemoryLimit: (existing?: string, mb?: number) => string
    }

    const linked = createFixture({
      lockfile: {
        name: 'fixture',
        lockfileVersion: 3,
        packages: { 'node_modules/@datapro/core': { link: true, resolved: 'packages/core' } },
      },
      npmBody: 'exit 0',
    })
    expect(mod.inspectLockfile(linked.root).status).toBe('ok')

    const stale = createFixture({ lockfile: STALE_LOCKFILE, npmBody: 'exit 0' })
    const state = mod.inspectLockfile(stale.root)
    expect(state.status).toBe('workspace-not-linked')
    expect(state.badEntries).toHaveLength(2)

    const empty = createFixture({ lockfile: null, npmBody: 'exit 0' })
    expect(mod.inspectLockfile(empty.root).status).toBe('missing')

    expect(mod.withMemoryLimit(undefined)).toBe('--max-old-space-size=2048')
    expect(mod.withMemoryLimit('--use-openssl-ca')).toBe('--use-openssl-ca --max-old-space-size=2048')
    expect(mod.withMemoryLimit('--max-old-space-size=512')).toBe('--max-old-space-size=512')
  })
})

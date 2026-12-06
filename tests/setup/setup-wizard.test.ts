import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

/**
 * Uji wizard penyiapan pertama (`scripts/setup.mjs`) sebagai pengguna nyata:
 * dijalankan sebagai proses terpisah dengan jawaban di-pipe, lalu hasil
 * `datapro.config.json` diperiksa.
 */

const REPO_ROOT = path.resolve(__dirname, '../..')
const SCRIPT = path.join(REPO_ROOT, 'scripts', 'setup.mjs')
const tempDirs: string[] = []

function tempConfigPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'datapro-setup-'))
  tempDirs.push(dir)
  return path.join(dir, 'datapro.config.json')
}

function runSetup(args: string[], input?: string) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: REPO_ROOT,
    input: input ?? '',
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  })
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('wizard penyiapan', () => {
  it('mode --yes menulis konfigurasi bawaan dengan secret 64 hex', () => {
    const configPath = tempConfigPath()
    const result = runSetup(['--yes', '--config', configPath])
    expect(result.status).toBe(0)

    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'))
    expect(config.auth.username).toBe('root')
    expect(config.auth.password).toBe('')
    expect(config.auth.allowNoPassword).toBe(true)
    expect(config.auth.blowfishSecret).toMatch(/^[0-9a-f]{64}$/u)
    expect(config.server).toEqual({ host: '127.0.0.1', port: 8080 })
    expect(config.storage.dir).toBe('./storage')
  })

  it('menjawab pertanyaan interaktif lewat stdin (jawaban di-pipe)', () => {
    const configPath = tempConfigPath()
    const answers = ['y', '9090', 'admin', 'y', 'rahasia123', 'rahasia123', './storage', ''].join('\n')
    const result = runSetup(['--interactive', '--config', configPath], `${answers}\n`)
    expect(result.status).toBe(0)

    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'))
    expect(config.server).toEqual({ host: '0.0.0.0', port: 9090 })
    expect(config.auth.username).toBe('admin')
    expect(config.auth.password).toBe('rahasia123')
    // Password aktif berarti login tanpa password harus mati.
    expect(config.auth.allowNoPassword).toBe(false)
  })

  it('menolak password terlalu pendek lalu menerima yang benar', () => {
    const configPath = tempConfigPath()
    const answers = ['tidak', '', 'root', 'y', 'pendek', 'rahasia123', 'rahasia123', ''].join('\n')
    const result = runSetup(['--interactive', '--config', configPath], `${answers}\n`)
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('minimal 8 karakter')

    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'))
    expect(config.auth.password).toBe('rahasia123')
    expect(config.server.host).toBe('127.0.0.1')
  })

  it('tidak menimpa konfigurasi yang sudah ada tanpa --force', () => {
    const configPath = tempConfigPath()
    fs.writeFileSync(configPath, '{"penanda":"lama"}\n')

    const result = runSetup(['--yes', '--config', configPath])
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('Konfigurasi sudah ada')
    expect(JSON.parse(fs.readFileSync(configPath, 'utf8'))).toEqual({ penanda: 'lama' })
  })

  it('--force menyusun ulang konfigurasi', () => {
    const configPath = tempConfigPath()
    fs.writeFileSync(configPath, '{"penanda":"lama"}\n')

    const result = runSetup(['--yes', '--force', '--config', configPath])
    expect(result.status).toBe(0)
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'))
    expect(config.auth.username).toBe('root')
  })

  it('menerima nilai dari argumen tanpa bertanya', () => {
    const configPath = tempConfigPath()
    const result = runSetup([
      '--yes', '--config', configPath, '--port', '7000', '--host', '0.0.0.0',
      '--username', 'operator', '--password', 'rahasia123',
    ])
    expect(result.status).toBe(0)

    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'))
    expect(config.server).toEqual({ host: '0.0.0.0', port: 7000 })
    expect(config.auth.username).toBe('operator')
    expect(config.auth.password).toBe('rahasia123')
    expect(config.auth.allowNoPassword).toBe(false)
  })
})

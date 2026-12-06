import { describe, expect, it } from 'vitest'
import {
  CAPABILITY_LABELS,
  ENGINE_CAPABILITIES,
  EngineCapabilityError,
  assertCapability,
  capabilitiesOf,
  capabilityMatrix,
  enginesSupporting,
  supports,
} from './capabilities.js'

describe('tabel kemampuan engine', () => {
  it('mendefinisikan kemampuan untuk keenam engine', () => {
    expect(Object.keys(ENGINE_CAPABILITIES)).toEqual([
      'sqlite',
      'mysql',
      'mariadb',
      'postgresql',
      'mongodb',
      'redis',
    ])
  })

  it('setiap kemampuan punya label yang bisa dibaca', () => {
    for (const [capability, label] of Object.entries(CAPABILITY_LABELS)) {
      expect(label.length, capability).toBeGreaterThan(3)
    }
  })

  it('tidak ada engine yang mendeklarasikan kemampuan tak dikenal', () => {
    const known = new Set(Object.keys(CAPABILITY_LABELS))
    for (const capabilities of Object.values(ENGINE_CAPABILITIES)) {
      for (const capability of capabilities) {
        expect(known.has(capability), capability).toBe(true)
      }
    }
  })

  it('tidak ada duplikat di dalam satu engine', () => {
    for (const [engine, capabilities] of Object.entries(ENGINE_CAPABILITIES)) {
      expect(new Set(capabilities).size, engine).toBe(capabilities.length)
    }
  })
})

describe('supports & capabilitiesOf', () => {
  it('menentukan kemampuan khas per engine', () => {
    expect(supports('sqlite', 'structuredSql')).toBe(true)
    expect(supports('sqlite', 'userManagement')).toBe(false)
    expect(supports('sqlite', 'nativeBackup')).toBe(false)
    expect(supports('mysql', 'userHostScope')).toBe(true)
    expect(supports('postgresql', 'userHostScope')).toBe(false)
    expect(supports('mongodb', 'jsonDocuments')).toBe(true)
    expect(supports('mongodb', 'structuredSql')).toBe(false)
    expect(supports('redis', 'keyValueCommands')).toBe(true)
    expect(supports('redis', 'nativeBackup')).toBe(false)
  })

  it('aman untuk engine kosong/tak dikenal', () => {
    expect(supports(undefined, 'structuredSql')).toBe(false)
    expect(supports(null, 'structuredSql')).toBe(false)
    expect(supports('', 'structuredSql')).toBe(false)
    expect(supports('oracle', 'structuredSql')).toBe(false)
    expect(capabilitiesOf('oracle')).toEqual([])
  })

  it('capabilitiesOf mengembalikan salinan (tidak bisa merusak tabel)', () => {
    const capabilities = capabilitiesOf('sqlite')
    capabilities.push('nativeBackup')
    expect(supports('sqlite', 'nativeBackup')).toBe(false)
  })

  it('enginesSupporting mengembalikan daftar engine yang tepat', () => {
    expect(enginesSupporting('nativeBackup')).toEqual(['mysql', 'mariadb', 'postgresql', 'mongodb'])
    expect(enginesSupporting('structuredSql')).toEqual([
      'sqlite',
      'mysql',
      'mariadb',
      'postgresql',
    ])
    expect(enginesSupporting('keyValueCommands')).toEqual(['redis'])
  })
})

describe('assertCapability', () => {
  it('tidak melempar apa pun bila didukung', () => {
    expect(() => assertCapability('sqlite', 'structuredSql')).not.toThrow()
  })

  it('melempar EngineCapabilityError dengan pesan Indonesia', () => {
    expect(() => assertCapability('sqlite', 'userManagement')).toThrow(
      EngineCapabilityError,
    )
    try {
      assertCapability('sqlite', 'userManagement')
    } catch (error) {
      const typed = error as EngineCapabilityError
      expect(typed.message).toBe(
        'Engine "sqlite" tidak mendukung Manajemen user engine.',
      )
      expect(typed.engine).toBe('sqlite')
      expect(typed.capability).toBe('userManagement')
    }
  })

  it('menerima pesan kustom', () => {
    expect(() =>
      assertCapability('sqlite', 'nativeBackup', 'SQLite tidak memakai binary dump.'),
    ).toThrow('SQLite tidak memakai binary dump.')
  })
})

describe('capabilityMatrix', () => {
  it('mengisi setiap sel untuk setiap engine', () => {
    const matrix = capabilityMatrix()
    expect(matrix).toHaveLength(6)
    const capabilityCount = Object.keys(CAPABILITY_LABELS).length
    for (const row of matrix) {
      expect(Object.keys(row.capabilities)).toHaveLength(capabilityCount)
    }
    const mariadb = matrix.find((row) => row.engine === 'mariadb')
    expect(mariadb?.capabilities.nativeBackup).toBe(true)
    expect(mariadb?.capabilities.jsonDocuments).toBe(false)
  })
})

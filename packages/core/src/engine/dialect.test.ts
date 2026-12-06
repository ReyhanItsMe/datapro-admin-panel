import { describe, expect, it } from 'vitest'
import { engineIdsForMode, queryMode, sampleQuery, sqlDialect } from './dialect.js'

describe('sqlDialect', () => {
  it('memetakan engine SQL ke dialek formatter', () => {
    expect(sqlDialect('mysql')).toBe('mysql')
    expect(sqlDialect('mariadb')).toBe('mariadb')
    expect(sqlDialect('sqlite')).toBe('sqlite')
    expect(sqlDialect('postgresql')).toBe('postgresql')
  })

  it('mengembalikan null untuk engine non-SQL', () => {
    expect(sqlDialect('mongodb')).toBeNull()
    expect(sqlDialect('redis')).toBeNull()
    expect(sqlDialect(undefined)).toBeNull()
    expect(sqlDialect('oracle')).toBeNull()
  })
})

describe('queryMode', () => {
  it('menentukan mode editor per engine', () => {
    expect(queryMode('postgresql')).toBe('sql')
    expect(queryMode('sqlite')).toBe('sql')
    expect(queryMode('mongodb')).toBe('json')
    expect(queryMode('redis')).toBe('command')
  })

  it('jatuh ke mode sql untuk engine tak dikenal', () => {
    expect(queryMode('oracle')).toBe('sql')
  })

  it('engineIdsForMode mengelompokkan engine', () => {
    expect(engineIdsForMode('sql')).toEqual(['postgresql', 'mysql', 'mariadb', 'sqlite'])
    expect(engineIdsForMode('json')).toEqual(['mongodb'])
    expect(engineIdsForMode('command')).toEqual(['redis'])
  })
})

describe('sampleQuery', () => {
  it('memberi contoh sesuai mode', () => {
    expect(sampleQuery('mysql')).toContain('SELECT * FROM')
    expect(sampleQuery('mongodb')).toContain('"collection"')
    expect(sampleQuery('redis')).toBe('KEYS *')
  })
})

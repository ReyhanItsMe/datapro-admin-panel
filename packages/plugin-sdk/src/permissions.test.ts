import { describe, expect, it } from 'vitest'
import {
  KNOWN_PERMISSIONS,
  PERMISSIONS,
  can,
  describePermission,
  isPluginPermission,
  unknownPermissions,
} from './permissions.js'

describe('permissions', () => {
  it('mendaftarkan enam izin yang dipakai host', () => {
    expect(KNOWN_PERMISSIONS).toEqual([
      'metadata:read',
      'query:execute',
      'storage:plugin',
      'monitoring:write',
      'ui:panel',
      'editor:format',
      'ui:structure-erd',
      'ui:floating-widget',
      'adapter:nosql',
      'filesystem:plugin-audio',
    ])
    expect(PERMISSIONS.METADATA_READ).toBe('metadata:read')
  })

  it('mengenali izin valid dan menolak yang tidak dikenal', () => {
    expect(isPluginPermission('query:execute')).toBe(true)
    expect(isPluginPermission('metadata:readd')).toBe(false)
    expect(isPluginPermission('')).toBe(false)
  })

  it('menyaring izin tidak dikenal dari sebuah daftar', () => {
    expect(
      unknownPermissions(['metadata:read', 'root:everything', 'ui:panel']),
    ).toEqual(['root:everything'])
    expect(unknownPermissions([])).toEqual([])
  })

  it('can() mengecek kepemilikan izin', () => {
    const granted = ['metadata:read']
    expect(can(granted, PERMISSIONS.METADATA_READ)).toBe(true)
    expect(can(granted, PERMISSIONS.QUERY_EXECUTE)).toBe(false)
  })

  it('setiap izin punya penjelasan yang tidak kosong', () => {
    for (const permission of KNOWN_PERMISSIONS) {
      expect(describePermission(permission).length).toBeGreaterThan(10)
    }
  })
})

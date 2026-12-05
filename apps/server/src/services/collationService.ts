import fs from 'node:fs'
import path from 'node:path'
import type { DatabaseEngineId } from '@datapro/contracts'
import type { RuntimeConfig } from '../config/authConfig.js'
import { connectionService } from './connectionService.js'
import { monitoringService } from './monitoringService.js'
import { resolveStorageDir } from './settingsService.js'

export interface CollationItem {
  name: string
  description: string
  isDefault: boolean
}

export interface CharsetCollationGroup {
  charset: string
  description: string
  collations: CollationItem[]
}

export interface ServerCollationInfo {
  connectionId: string
  connectionName: string
  engine: DatabaseEngineId
  host: string
  port: number
  serverVersion: string
  serverUser: string
  sslActive: boolean
  currentCharset: string
  currentCollation: string
  supported: boolean
  groups: CharsetCollationGroup[]
}

const CHARSET_DESCRIPTIONS: Record<string, string> = {
  utf8mb4: 'UTF-8 Unicode (4-byte, direkomendasikan)',
  utf8mb3: 'UTF-8 Unicode (3-byte legacy)',
  utf8: 'UTF-8 Unicode',
  latin1: 'cp1252 West European',
  ascii: 'US ASCII',
  binary: 'Binary pseudo charset',
  cp1250: 'Windows Central European',
  cp1251: 'Windows Cyrillic',
  armscii8: 'ARMSCII-8 Armenian',
  big5: 'Big5 Traditional Chinese',
}

export class CollationService {
  private getPreferencesFile(config: RuntimeConfig): string {
    return path.join(resolveStorageDir(config), 'collations.json')
  }

  private readPreferences(config: RuntimeConfig): Record<string, string> {
    const filePath = this.getPreferencesFile(config)
    if (!fs.existsSync(filePath)) return {}
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown
      return parsed && typeof parsed === 'object'
        ? (parsed as Record<string, string>)
        : {}
    } catch {
      return {}
    }
  }

  private writePreference(
    config: RuntimeConfig,
    connectionId: string,
    collation: string,
  ): void {
    const prefs = this.readPreferences(config)
    prefs[connectionId] = collation
    const filePath = this.getPreferencesFile(config)
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, `${JSON.stringify(prefs, null, 2)}\n`, 'utf8')
  }

  async inspect(
    config: RuntimeConfig,
    connectionId: string,
  ): Promise<ServerCollationInfo> {
    const { record: profile, adapter } = connectionService.getConnectedAdapter(
      config,
      connectionId,
    )
    const prefs = this.readPreferences(config)

    if (profile.engine === 'mysql' || profile.engine === 'mariadb') {
      const infoRes = await adapter.executeQuery(
        connectionId,
        `SELECT VERSION() AS ver,
                CURRENT_USER() AS usr,
                @@character_set_server AS cs,
                @@collation_server AS col,
                @@collation_connection AS connCol`,
        { limit: 1 },
      )
      const row = infoRes.rows[0] ?? {}
      const charsetRes = await adapter.executeQuery(
        connectionId,
        'SHOW CHARACTER SET',
        { limit: 200 },
      )
      const collRes = await adapter.executeQuery(
        connectionId,
        `SELECT COLLATION_NAME AS name,
                CHARACTER_SET_NAME AS charset,
                IS_DEFAULT AS isDefault
         FROM information_schema.COLLATIONS
         ORDER BY CHARACTER_SET_NAME, COLLATION_NAME`,
        { limit: 600 },
      )

      const descMap = new Map<string, string>()
      for (const c of charsetRes.rows) {
        const cs = String(c.Charset ?? '')
        if (cs) {
          descMap.set(cs, String(c.Description ?? CHARSET_DESCRIPTIONS[cs] ?? cs))
        }
      }

      const groupMap = new Map<string, CollationItem[]>()
      for (const r of collRes.rows) {
        const cs = String(r.charset ?? '')
        const name = String(r.name ?? '')
        if (!cs || !name) continue
        const list = groupMap.get(cs) ?? []
        list.push({
          name,
          description: `${descMap.get(cs) ?? cs} · ${name}`,
          isDefault:
            String(r.isDefault ?? '').toLowerCase() === 'yes' ||
            String(r.isDefault ?? '') === '1',
        })
        groupMap.set(cs, list)
      }

      const groups: CharsetCollationGroup[] = Array.from(groupMap.entries()).map(
        ([charset, collations]) => ({
          charset,
          description: descMap.get(charset) ?? CHARSET_DESCRIPTIONS[charset] ?? charset,
          collations,
        }),
      )

      return {
        connectionId: profile.id,
        connectionName: profile.name,
        engine: profile.engine,
        host: profile.host,
        port: profile.port,
        serverVersion: String(row.ver ?? 'MySQL / MariaDB'),
        serverUser: String(row.usr ?? profile.username),
        sslActive: profile.ssl,
        currentCharset: String(row.cs ?? 'utf8mb4'),
        currentCollation:
          prefs[profile.id] ?? String(row.connCol ?? row.col ?? 'utf8mb4_unicode_ci'),
        supported: true,
        groups,
      }
    }

    if (profile.engine === 'postgresql') {
      const infoRes = await adapter.executeQuery(
        connectionId,
        `SELECT version() AS ver,
                current_user AS usr,
                pg_encoding_to_char(encoding) AS cs,
                datcollate AS col
         FROM pg_database
         WHERE datname = current_database()`,
        { limit: 1 },
      )
      const row = infoRes.rows[0] ?? {}
      const collRes = await adapter.executeQuery(
        connectionId,
        `SELECT collname AS name, collcollate AS collate
         FROM pg_collation
         WHERE collname IN ('default', 'C', 'POSIX', 'en_US.utf8', 'id_ID.utf8', 'en_US', 'C.UTF-8')
            OR collname LIKE '%.utf8'
         ORDER BY collname
         LIMIT 60`,
        { limit: 60 },
      )

      const cs = String(row.cs ?? 'UTF8')
      const currentCol = prefs[profile.id] ?? String(row.col ?? 'en_US.utf8')
      return {
        connectionId: profile.id,
        connectionName: profile.name,
        engine: profile.engine,
        host: profile.host,
        port: profile.port,
        serverVersion: String(row.ver ?? 'PostgreSQL').split(' on ')[0],
        serverUser: String(row.usr ?? profile.username),
        sslActive: profile.ssl,
        currentCharset: cs,
        currentCollation: currentCol,
        supported: true,
        groups: [
          {
            charset: cs,
            description: 'PostgreSQL Server Encoding & Collations',
            collations: collRes.rows.map((r) => ({
              name: String(r.name ?? ''),
              description: String(r.collate || r.name || ''),
              isDefault: String(r.name) === currentCol || String(r.name) === 'default',
            })),
          },
        ],
      }
    }

    if (profile.engine === 'sqlite') {
      const verRes = await adapter.executeQuery(
        connectionId,
        'SELECT sqlite_version() AS ver',
        { limit: 1 },
      )
      const encRes = await adapter.executeQuery(
        connectionId,
        'PRAGMA encoding',
        { limit: 1 },
      )
      const encoding = String(encRes.rows[0]?.encoding ?? 'UTF-8')
      const currentCol = prefs[profile.id] ?? 'BINARY'

      return {
        connectionId: profile.id,
        connectionName: profile.name,
        engine: profile.engine,
        host: profile.filePath ?? 'local-file',
        port: 0,
        serverVersion: `SQLite ${String(verRes.rows[0]?.ver ?? '3.x')}`,
        serverUser: 'local',
        sslActive: false,
        currentCharset: encoding,
        currentCollation: currentCol,
        supported: true,
        groups: [
          {
            charset: encoding,
            description: 'SQLite Built-in Collation Sequences',
            collations: [
              {
                name: 'BINARY',
                description: 'Perbandingan byte-per-byte (peka huruf kapital)',
                isDefault: currentCol === 'BINARY',
              },
              {
                name: 'NOCASE',
                description: 'ASCII tidak peka huruf kapital (case-insensitive)',
                isDefault: currentCol === 'NOCASE',
              },
              {
                name: 'RTRIM',
                description: 'Mengabaikan spasi di akhir string',
                isDefault: currentCol === 'RTRIM',
              },
            ],
          },
        ],
      }
    }

    return {
      connectionId: profile.id,
      connectionName: profile.name,
      engine: profile.engine,
      host: profile.host,
      port: profile.port,
      serverVersion: profile.engine === 'mongodb' ? 'MongoDB (BSON UTF-8)' : 'Redis (RESP UTF-8)',
      serverUser: profile.username || 'default',
      sslActive: profile.ssl,
      currentCharset: 'UTF-8',
      currentCollation: prefs[profile.id] ?? 'utf8_unicode_ci',
      supported: false,
      groups: [
        {
          charset: 'UTF-8',
          description:
            profile.engine === 'mongodb'
              ? 'MongoDB BSON UTF-8 default'
              : 'Redis binary-safe UTF-8 strings',
          collations: [
            {
              name: 'utf8_unicode_ci',
              description: 'Standar UTF-8',
              isDefault: true,
            },
          ],
        },
      ],
    }
  }

  async updateCollation(
    config: RuntimeConfig,
    connectionId: string,
    collation: string,
  ): Promise<{ collation: string; charset: string }> {
    const clean = collation.trim()
    if (!/^[a-zA-Z0-9_.-]+$/.test(clean)) {
      throw new Error('Nama kolasi tidak valid.')
    }

    const { record: profile, adapter } = connectionService.getConnectedAdapter(
      config,
      connectionId,
    )
    const charset = clean.split('_')[0] || 'utf8mb4'

    if (profile.engine === 'mysql' || profile.engine === 'mariadb') {
      await adapter.executeQuery(
        connectionId,
        `SET NAMES '${charset}' COLLATE '${clean}'`,
      )
    }

    this.writePreference(config, connectionId, clean)
    monitoringService.recordLog(
      'info',
      profile.name,
      `Penyortiran koneksi server diubah ke "${clean}".`,
    )

    return { collation: clean, charset }
  }
}

export const collationService = new CollationService()

import type { DatabaseEngineId } from '@datapro/contracts'
import type { RuntimeConfig } from '../config/authConfig.js'
import { assertCapability, supports } from '@datapro/core'
import { connectionService } from './connectionService.js'
import { monitoringService } from './monitoringService.js'

export interface DatabaseEngineUserDto {
  username: string
  host: string
  roles: string[]
  isSuperuser: boolean
  canLogin: boolean
  authPlugin?: string
}

export interface ListDbUsersResult {
  connectionId: string
  engine: DatabaseEngineId
  supported: boolean
  message?: string
  users: DatabaseEngineUserDto[]
}

export interface CreateDbUserInput {
  connectionId: string
  username: string
  password: string
  host?: string
  database?: string
  role?: 'read' | 'readWrite' | 'admin'
}

export interface DeleteDbUserInput {
  connectionId: string
  username: string
  host?: string
  database?: string
}

export interface UpdateDbUserPrivilegesInput {
  connectionId: string
  username: string
  host?: string
  database?: string
  role: 'read' | 'readWrite' | 'admin'
}

function escapeSqlLiteral(val: string): string {
  return `'${val.replace(/'/g, "''")}'`
}

function assertSafeIdentifier(val: string, label: string): string {
  const cleaned = val.trim()
  if (!/^[a-zA-Z0-9_.-]+$/.test(cleaned)) {
    throw new Error(`${label} hanya boleh berisi huruf, angka, titik, dash, dan underscore.`)
  }
  return cleaned
}

export class DbUserService {
  async listUsers(
    config: RuntimeConfig,
    connectionId: string,
    database?: string,
  ): Promise<ListDbUsersResult> {
    const profile = connectionService.getRecord(config, connectionId)
    if (!profile) {
      throw new Error('Profil koneksi tidak ditemukan.')
    }
    const adapter = connectionService.getAdapter(profile.engine)
    if (!adapter || !adapter.isConnected(profile.id)) {
      throw new Error('Koneksi belum terhubung. Hubungkan terlebih dahulu.')
    }

    // Kemampuan manajemen user dibaca dari matriks @datapro/core, bukan
    // perbandingan string per engine.
    if (!supports(profile.engine, 'userManagement')) {
      return {
        connectionId,
        engine: profile.engine,
        supported: false,
        message:
          profile.engine === 'sqlite'
            ? 'SQLite berbasis file lokal dan tidak menggunakan manajemen user engine.'
            : `Engine ${profile.engine} tidak menyediakan manajemen user.`,
        users: [],
      }
    }

    if (profile.engine === 'mysql' || profile.engine === 'mariadb') {
      try {
        const res = await adapter.executeQuery(
          profile.id,
          'SELECT User AS username, Host AS host, plugin AS authPlugin, Super_priv AS superPriv FROM mysql.user ORDER BY User, Host;',
          { limit: 200 },
        )
        const users: DatabaseEngineUserDto[] = res.rows.map((r) => ({
          username: String(r.username ?? ''),
          host: String(r.host ?? '%'),
          roles: String(r.superPriv ?? '').toUpperCase() === 'Y' ? ['SUPERUSER'] : ['USER'],
          isSuperuser: String(r.superPriv ?? '').toUpperCase() === 'Y',
          canLogin: true,
          authPlugin: r.authPlugin ? String(r.authPlugin) : undefined,
        }))
        return { connectionId, engine: profile.engine, supported: true, users }
      } catch {
        const cur = await adapter.executeQuery(
          profile.id,
          'SELECT CURRENT_USER() AS current_user_val;',
          { limit: 5 },
        )
        const rawUser = String(cur.rows[0]?.current_user_val ?? profile.username)
        const [u = profile.username, h = '%'] = rawUser.split('@')
        return {
          connectionId,
          engine: profile.engine,
          supported: true,
          message:
            'Akun aktif tidak memiliki hak baca ke mysql.user; menampilkan CURRENT_USER() saja.',
          users: [
            {
              username: u,
              host: h,
              roles: ['CURRENT_USER'],
              isSuperuser: false,
              canLogin: true,
            },
          ],
        }
      }
    }

    if (profile.engine === 'postgresql') {
      const res = await adapter.executeQuery(
        profile.id,
        `SELECT rolname AS username,
                rolsuper AS is_superuser,
                rolcanlogin AS can_login,
                rolcreatedb AS can_create_db
         FROM pg_roles
         WHERE rolname NOT LIKE 'pg_%'
         ORDER BY rolname;`,
        { limit: 200 },
      )
      const users: DatabaseEngineUserDto[] = res.rows.map((r) => {
        const roles: string[] = []
        if (r.is_superuser) roles.push('SUPERUSER')
        if (r.can_create_db) roles.push('CREATEDB')
        if (roles.length === 0) roles.push('ROLE')
        return {
          username: String(r.username ?? ''),
          host: '*',
          roles,
          isSuperuser: Boolean(r.is_superuser),
          canLogin: Boolean(r.can_login),
        }
      })
      return { connectionId, engine: profile.engine, supported: true, users }
    }

    if (profile.engine === 'mongodb') {
      const targetDb = database?.trim() || profile.database || 'admin'
      const res = await adapter.executeQuery(
        profile.id,
        JSON.stringify({ command: { usersInfo: 1 } }),
        { database: targetDb },
      )
      const rawUsers = res.rows[0]?.users
      let parsedUsers: Array<{
        user?: string
        db?: string
        roles?: Array<{ role?: string }>
      }> = []
      if (typeof rawUsers === 'string') {
        try {
          parsedUsers = JSON.parse(rawUsers) as typeof parsedUsers
        } catch {
          parsedUsers = []
        }
      }
      const users: DatabaseEngineUserDto[] = parsedUsers.map((u) => {
        const roles = (u.roles ?? []).map((r) => String(r.role ?? 'user'))
        return {
          username: String(u.user ?? ''),
          host: String(u.db ?? targetDb),
          roles,
          isSuperuser: roles.some(
            (r) => r.includes('root') || r.includes('Admin'),
          ),
          canLogin: true,
        }
      })
      return { connectionId, engine: profile.engine, supported: true, users }
    }

    if (profile.engine === 'redis') {
      try {
        const res = await adapter.executeQuery(profile.id, 'ACL LIST', {
          limit: 100,
        })
        const users: DatabaseEngineUserDto[] = res.rows.map((r) => {
          const line = String(r.value ?? r.result ?? '')
          const parts = line.split(' ')
          const uname = parts[1] ?? 'default'
          const active = parts.includes('on')
          const allCmds = parts.includes('+@all')
          return {
            username: uname,
            host: '*',
            roles: allCmds ? ['+@all'] : ['ACL'],
            isSuperuser: allCmds,
            canLogin: active,
          }
        })
        return { connectionId, engine: profile.engine, supported: true, users }
      } catch {
        return {
          connectionId,
          engine: profile.engine,
          supported: true,
          message:
            'Redis ACL LIST tidak tersedia pada versi Redis atau konfigurasi ini.',
          users: [],
        }
      }
    }

    return {
      connectionId,
      engine: profile.engine,
      supported: false,
      users: [],
    }
  }

  async createUser(
    config: RuntimeConfig,
    input: CreateDbUserInput,
  ): Promise<void> {
    const profile = connectionService.getRecord(config, input.connectionId)
    if (!profile) throw new Error('Profil koneksi tidak ditemukan.')
    const adapter = connectionService.getAdapter(profile.engine)
    if (!adapter || !adapter.isConnected(profile.id)) {
      throw new Error('Koneksi belum terhubung.')
    }

    const username = assertSafeIdentifier(input.username, 'Username')
    const role = input.role ?? 'readWrite'
    const targetDb = input.database?.trim() || profile.database

    assertCapability(
      profile.engine,
      'userManagement',
      `Engine ${profile.engine} tidak mendukung pembuatan akun user.`,
    )

    if (profile.engine === 'mysql' || profile.engine === 'mariadb') {
      const host = (input.host?.trim() || '%').replace(/'/g, '')
      await adapter.executeQuery(
        profile.id,
        `CREATE USER ${escapeSqlLiteral(username)}@${escapeSqlLiteral(host)} IDENTIFIED BY ${escapeSqlLiteral(input.password)};`,
      )
      const priv =
        role === 'admin'
          ? 'ALL PRIVILEGES'
          : role === 'read'
            ? 'SELECT'
            : 'SELECT, INSERT, UPDATE, DELETE'
      const dbTarget =
        targetDb && /^[a-zA-Z0-9_-]+$/.test(targetDb)
          ? `\`${targetDb}\`.*`
          : '*.*'
      await adapter.executeQuery(
        profile.id,
        `GRANT ${priv} ON ${dbTarget} TO ${escapeSqlLiteral(username)}@${escapeSqlLiteral(host)};`,
      )
    } else if (profile.engine === 'postgresql') {
      const quotedUser = `"${username.replaceAll('"', '""')}"`
      const superPart = role === 'admin' ? 'SUPERUSER' : 'NOSUPERUSER'
      await adapter.executeQuery(
        profile.id,
        `CREATE ROLE ${quotedUser} WITH LOGIN ${superPart} PASSWORD ${escapeSqlLiteral(input.password)};`,
      )
      if (targetDb && /^[a-zA-Z0-9_-]+$/.test(targetDb)) {
        const quotedDb = `"${targetDb.replaceAll('"', '""')}"`
        const priv = role === 'read' ? 'CONNECT' : 'ALL PRIVILEGES'
        await adapter.executeQuery(
          profile.id,
          `GRANT ${priv} ON DATABASE ${quotedDb} TO ${quotedUser};`,
        )
      }
    } else if (profile.engine === 'mongodb') {
      const mongoRole =
        role === 'admin'
          ? 'dbOwner'
          : role === 'read'
            ? 'read'
            : 'readWrite'
      await adapter.executeQuery(
        profile.id,
        JSON.stringify({
          command: {
            createUser: username,
            pwd: input.password,
            roles: [{ role: mongoRole, db: targetDb || 'admin' }],
          },
        }),
        { database: targetDb || 'admin' },
      )
    } else if (profile.engine === 'redis') {
      const perms =
        role === 'admin'
          ? ['+@all', '~*']
          : role === 'read'
            ? ['+@read', '-@dangerous', '~*']
            : ['+@read', '+@write', '-@dangerous', '~*']
      await adapter.executeQuery(
        profile.id,
        JSON.stringify({
          command: 'ACL',
          args: ['SETUSER', username, 'on', `>${input.password}`, ...perms],
        }),
      )
    }

    monitoringService.recordLog(
      'info',
      'db-users',
      `User "${username}" (${role}) dibuat pada ${profile.name}.`,
    )
  }

  async deleteUser(
    config: RuntimeConfig,
    input: DeleteDbUserInput,
  ): Promise<void> {
    const profile = connectionService.getRecord(config, input.connectionId)
    if (!profile) throw new Error('Profil koneksi tidak ditemukan.')
    const adapter = connectionService.getAdapter(profile.engine)
    if (!adapter || !adapter.isConnected(profile.id)) {
      throw new Error('Koneksi belum terhubung.')
    }

    const username = assertSafeIdentifier(input.username, 'Username')

    assertCapability(
      profile.engine,
      'userManagement',
      `Engine ${profile.engine} tidak mendukung penghapusan akun user.`,
    )

    if (profile.engine === 'mysql' || profile.engine === 'mariadb') {
      const host = (input.host?.trim() || '%').replace(/'/g, '')
      await adapter.executeQuery(
        profile.id,
        `DROP USER IF EXISTS ${escapeSqlLiteral(username)}@${escapeSqlLiteral(host)};`,
      )
    } else if (profile.engine === 'postgresql') {
      const quotedUser = `"${username.replaceAll('"', '""')}"`
      await adapter.executeQuery(
        profile.id,
        `DROP ROLE IF EXISTS ${quotedUser};`,
      )
    } else if (profile.engine === 'mongodb') {
      const targetDb = input.database?.trim() || profile.database || 'admin'
      await adapter.executeQuery(
        profile.id,
        JSON.stringify({ command: { dropUser: username } }),
        { database: targetDb },
      )
    } else if (profile.engine === 'redis') {
      await adapter.executeQuery(
        profile.id,
        JSON.stringify({ command: 'ACL', args: ['DELUSER', username] }),
      )
    }

    monitoringService.recordLog(
      'info',
      'db-users',
      `User "${username}" dihapus dari ${profile.name}.`,
    )
  }

  async updatePrivileges(
    config: RuntimeConfig,
    input: UpdateDbUserPrivilegesInput,
  ): Promise<void> {
    const profile = connectionService.getRecord(config, input.connectionId)
    if (!profile) throw new Error('Profil koneksi tidak ditemukan.')
    const adapter = connectionService.getAdapter(profile.engine)
    if (!adapter || !adapter.isConnected(profile.id)) {
      throw new Error('Koneksi belum terhubung.')
    }

    const username = assertSafeIdentifier(input.username, 'Username')
    const targetDb = input.database?.trim() || profile.database

    if (profile.engine === 'sqlite') {
      throw new Error('SQLite tidak mendukung pengelolaan hak akses user.')
    }

    if (profile.engine === 'mysql' || profile.engine === 'mariadb') {
      const host = (input.host?.trim() || '%').replace(/'/g, '')
      const dbTarget =
        targetDb && /^[a-zA-Z0-9_-]+$/.test(targetDb)
          ? `\`${targetDb}\`.*`
          : '*.*'
      try {
        await adapter.executeQuery(
          profile.id,
          `REVOKE ALL PRIVILEGES, GRANT OPTION FROM ${escapeSqlLiteral(username)}@${escapeSqlLiteral(host)};`,
        )
      } catch {
        // Ignore if user has no prior global grant
      }
      const priv =
        input.role === 'admin'
          ? 'ALL PRIVILEGES'
          : input.role === 'read'
            ? 'SELECT'
            : 'SELECT, INSERT, UPDATE, DELETE'
      await adapter.executeQuery(
        profile.id,
        `GRANT ${priv} ON ${dbTarget} TO ${escapeSqlLiteral(username)}@${escapeSqlLiteral(host)};`,
      )
      try {
        await adapter.executeQuery(profile.id, 'FLUSH PRIVILEGES;')
      } catch {
        // Ignore if privilege insufficient
      }
    } else if (profile.engine === 'postgresql') {
      const quotedUser = `"${username.replaceAll('"', '""')}"`
      const superPart = input.role === 'admin' ? 'SUPERUSER' : 'NOSUPERUSER'
      await adapter.executeQuery(
        profile.id,
        `ALTER ROLE ${quotedUser} WITH ${superPart};`,
      )
      if (targetDb && /^[a-zA-Z0-9_-]+$/.test(targetDb)) {
        const quotedDb = `"${targetDb.replaceAll('"', '""')}"`
        await adapter.executeQuery(
          profile.id,
          `REVOKE ALL ON DATABASE ${quotedDb} FROM ${quotedUser};`,
        )
        const priv = input.role === 'read' ? 'CONNECT' : 'ALL PRIVILEGES'
        await adapter.executeQuery(
          profile.id,
          `GRANT ${priv} ON DATABASE ${quotedDb} TO ${quotedUser};`,
        )
      }
    } else if (profile.engine === 'mongodb') {
      const mongoRole =
        input.role === 'admin'
          ? 'dbOwner'
          : input.role === 'read'
            ? 'read'
            : 'readWrite'
      await adapter.executeQuery(
        profile.id,
        JSON.stringify({
          command: {
            updateUser: username,
            roles: [{ role: mongoRole, db: targetDb || 'admin' }],
          },
        }),
        { database: targetDb || 'admin' },
      )
    } else if (profile.engine === 'redis') {
      const perms =
        input.role === 'admin'
          ? ['+@all', '~*']
          : input.role === 'read'
            ? ['reset', 'on', '+@read', '-@dangerous', '~*']
            : ['reset', 'on', '+@read', '+@write', '-@dangerous', '~*']
      await adapter.executeQuery(
        profile.id,
        JSON.stringify({
          command: 'ACL',
          args: ['SETUSER', username, ...perms],
        }),
      )
    }

    monitoringService.recordLog(
      'info',
      'db-users',
      `Hak akses "${username}" diubah menjadi ${input.role} pada ${profile.name}.`,
    )
  }
}

export const dbUserService = new DbUserService()

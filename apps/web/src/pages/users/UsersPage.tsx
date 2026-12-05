import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  KeyRound,
  Plus,
  RefreshCw,
  Server,
  Shield,
  Trash2,
  UserCheck,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import { CustomModal } from '../../components/dialogs/CustomModal'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { useConnectionStore } from '../../features/connection-manager/connectionStore'
import { AppShell } from '../../layouts/AppShell'
import { ROUTES } from '../../router/routes'
import { ApiClientError } from '../../services/apiClient'
import { dbUsersService } from '../../services/dataproService'
import { useSidebarStore } from '../../stores/sidebarStore'
import { useToastStore } from '../../stores/toastStore'
import type {
  DatabaseEngineUserDto,
  ListDbUsersResultDto,
} from '../../types/api'

const ROLE_OPTIONS: SelectOption<'read' | 'readWrite' | 'admin'>[] = [
  { value: 'read', label: 'Read Only (SELECT / READ)' },
  { value: 'readWrite', label: 'Read & Write (CRUD)' },
  { value: 'admin', label: 'Admin / Superuser' },
]

export function UsersPage() {
  const connections = useConnectionStore((state) => state.connections)
  const loadConnections = useConnectionStore((state) => state.loadConnections)
  const selectedConnectionId = useSidebarStore(
    (state) => state.selectedConnectionId,
  )
  const pushToast = useToastStore((state) => state.pushToast)

  const connectedConnections = useMemo(
    () => connections.filter((c) => c.status === 'connected'),
    [connections],
  )

  const [manualConnId, setManualConnId] = useState('')
  const activeConnId = useMemo(() => {
    if (
      manualConnId &&
      connectedConnections.some((c) => c.id === manualConnId)
    ) {
      return manualConnId
    }
    if (
      selectedConnectionId &&
      connectedConnections.some((c) => c.id === selectedConnectionId)
    ) {
      return selectedConnectionId
    }
    return connectedConnections[0]?.id ?? ''
  }, [manualConnId, selectedConnectionId, connectedConnections])

  const [usersResult, setUsersResult] = useState<ListDbUsersResultDto | null>(
    null,
  )
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [newUsername, setNewUsername] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newHost, setNewHost] = useState('%')
  const [newRole, setNewRole] = useState<'read' | 'readWrite' | 'admin'>(
    'readWrite',
  )
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] =
    useState<DatabaseEngineUserDto | null>(null)

  const [editTarget, setEditTarget] = useState<DatabaseEngineUserDto | null>(
    null,
  )
  const [editRole, setEditRole] = useState<'read' | 'readWrite' | 'admin'>(
    'readWrite',
  )
  const [updatingPriv, setUpdatingPriv] = useState(false)

  const fetchUsers = useCallback(async (connId: string) => {
    if (!connId) return
    setLoading(true)
    setErrorMsg(null)
    try {
      const data = await dbUsersService.list(connId)
      setUsersResult(data)
    } catch (error) {
      setUsersResult(null)
      setErrorMsg(
        error instanceof ApiClientError
          ? error.message
          : 'Gagal memuat user database.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadConnections()
  }, [loadConnections])

  useEffect(() => {
    if (!activeConnId) return
    let cancelled = false
    dbUsersService
      .list(activeConnId)
      .then((data) => {
        if (!cancelled) {
          setUsersResult(data)
          setErrorMsg(null)
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setUsersResult(null)
          setErrorMsg(
            error instanceof ApiClientError
              ? error.message
              : 'Gagal memuat user database.',
          )
        }
      })
    return () => {
      cancelled = true
    }
  }, [activeConnId])

  const connOptions: SelectOption<string>[] = useMemo(
    () =>
      connectedConnections.map((c) => ({
        value: c.id,
        label: c.name,
        description: `${c.engine.toUpperCase()} · ${c.database}`,
        icon: Server,
      })),
    [connectedConnections],
  )

  const activeConnection = connectedConnections.find(
    (c) => c.id === activeConnId,
  )

  const handleCreateUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!activeConnId) return

    setSaving(true)
    try {
      await dbUsersService.create({
        connectionId: activeConnId,
        username: newUsername,
        password: newPassword,
        host: newHost,
        database: activeConnection?.database,
        role: newRole,
      })
      pushToast({
        title: `User "${newUsername}" dibuat`,
        variant: 'success',
      })
      setNewUsername('')
      setNewPassword('')
      setCreateOpen(false)
      await fetchUsers(activeConnId)
    } catch (error) {
      pushToast({
        title: 'Gagal membuat user database',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa hak akses akun aktif.',
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!activeConnId || !deleteTarget) return
    try {
      await dbUsersService.remove({
        connectionId: activeConnId,
        username: deleteTarget.username,
        host: deleteTarget.host,
        database: activeConnection?.database,
      })
      pushToast({
        title: `User "${deleteTarget.username}" dihapus`,
        variant: 'info',
      })
      await fetchUsers(activeConnId)
    } catch (error) {
      pushToast({
        title: 'Gagal menghapus user',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Operasi DROP USER ditolak.',
        variant: 'error',
      })
    } finally {
      setDeleteTarget(null)
    }
  }

  const handleUpdatePrivileges = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault()
    if (!activeConnId || !editTarget) return
    setUpdatingPriv(true)
    try {
      await dbUsersService.updatePrivileges({
        connectionId: activeConnId,
        username: editTarget.username,
        host: editTarget.host,
        database: activeConnection?.database,
        role: editRole,
      })
      pushToast({
        title: `Hak akses "${editTarget.username}" diperbarui`,
        description: `Role diset ke ${editRole}`,
        variant: 'success',
      })
      setEditTarget(null)
      await fetchUsers(activeConnId)
    } catch (error) {
      pushToast({
        title: 'Gagal memperbarui hak akses',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Periksa hak GRANT/ALTER akun aktif.',
        variant: 'error',
      })
    } finally {
      setUpdatingPriv(false)
    }
  }

  return (
    <AppShell title="Users & Permissions">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            Manajemen User Database
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Kelola akun & hak akses di level engine (PostgreSQL, MySQL,
            MariaDB, MongoDB, Redis). Login panel tetap single-user admin lokal.
          </p>
        </div>
      </div>

      {connectedConnections.length === 0 ? (
        <section className="rounded-xl border border-neutral-200 bg-white p-10 text-center dark:border-neutral-800 dark:bg-[#121212]">
          <UserCheck className="mx-auto h-8 w-8 text-neutral-400 dark:text-neutral-500" />
          <p className="mt-3 text-sm font-medium text-neutral-950 dark:text-white">
            Belum ada koneksi database yang terhubung
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Hubungkan server database di halaman Connections untuk mengelola akun
            user engine.
          </p>
          <Link
            to={ROUTES.CONNECTIONS}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            Buka Connections
          </Link>
        </section>
      ) : (
        <>
          <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-neutral-800 dark:bg-[#121212]">
            <CustomSelect
              value={activeConnId}
              onChange={setManualConnId}
              options={connOptions}
              className="w-full sm:w-64"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void fetchUsers(activeConnId)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                />
                Segarkan
              </button>

              {usersResult?.supported ? (
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah User DB
                </button>
              ) : null}
            </div>
          </section>

          {errorMsg ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              {errorMsg}
            </div>
          ) : null}

          {usersResult?.message ? (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-xs text-neutral-700 dark:border-neutral-800 dark:bg-[#161616] dark:text-neutral-300">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Shield className="h-3.5 w-3.5" />
                Info Engine:
              </span>{' '}
              {usersResult.message}
            </div>
          ) : null}

          {usersResult && usersResult.supported ? (
            <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
              {usersResult.users.length === 0 ? (
                <p className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                  Belum ada user database ditemukan.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-neutral-200 text-[11px] text-neutral-500 uppercase dark:border-neutral-800 dark:text-neutral-400">
                      <tr>
                        <th className="px-4 py-3">Username</th>
                        <th className="px-4 py-3">Host / Scope</th>
                        <th className="px-4 py-3">Role / Privileges</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                      {usersResult.users.map((u, idx) => (
                        <tr key={`${u.username}-${u.host}-${idx}`}>
                          <td className="px-4 py-2.5 font-mono font-semibold text-neutral-950 dark:text-white">
                            {u.username}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-neutral-600 dark:text-neutral-300">
                            {u.host}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex flex-wrap gap-1">
                              {u.roles.map((role) => (
                                <span
                                  key={role}
                                  className="rounded border border-neutral-200 px-1.5 py-0.5 text-[10px] font-medium dark:border-neutral-800"
                                >
                                  {role}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            {u.canLogin ? 'Login aktif' : 'Disabled'}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditTarget(u)
                                  setEditRole(
                                    u.isSuperuser ? 'admin' : 'readWrite',
                                  )
                                }}
                                aria-label={`Ubah hak akses ${u.username}`}
                                title="Ubah hak akses (GRANT/REVOKE)"
                                className="inline-flex items-center gap-1 rounded border border-neutral-200 px-2 py-1 text-[11px] font-medium text-neutral-600 transition hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                              >
                                <KeyRound className="h-3 w-3" />
                                Hak Akses
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(u)}
                                aria-label={`Hapus user ${u.username}`}
                                className="rounded p-1.5 text-neutral-500 transition hover:bg-red-50 hover:text-red-600 dark:text-neutral-400 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : null}
        </>
      )}

      <CustomModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tambah User Database Engine"
        description={`Target: ${activeConnection?.name ?? '-'} (${activeConnection?.engine.toUpperCase() ?? ''})`}
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Username
            </label>
            <input
              type="text"
              required
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="app_writer"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Password
            </label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Masukkan password"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
            />
          </div>

          {activeConnection?.engine === 'mysql' ||
          activeConnection?.engine === 'mariadb' ? (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Host Scope
              </label>
              <input
                type="text"
                value={newHost}
                onChange={(e) => setNewHost(e.target.value)}
                placeholder="%"
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white dark:focus:border-white"
              />
            </div>
          ) : null}

          <CustomSelect
            label="Tingkat Akses"
            value={newRole}
            onChange={setNewRole}
            options={ROLE_OPTIONS}
          />

          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
            >
              {saving ? 'Menyimpan...' : 'Buat User'}
            </button>
          </div>
        </form>
      </CustomModal>

      <CustomModal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Ubah Hak Akses User"
        description={
          editTarget
            ? `${editTarget.username}@${editTarget.host} pada ${activeConnection?.database ?? '-'}`
            : ''
        }
      >
        <form onSubmit={handleUpdatePrivileges} className="space-y-4">
          <CustomSelect
            label="Tingkat Akses Baru (GRANT / ALTER ROLE)"
            value={editRole}
            onChange={setEditRole}
            options={ROLE_OPTIONS}
          />
          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={updatingPriv}
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
            >
              {updatingPriv ? 'Menyimpan...' : 'Terapkan Hak Akses'}
            </button>
          </div>
        </form>
      </CustomModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Hapus User Database?"
        description={
          deleteTarget
            ? `Akun "${deleteTarget.username}" (${deleteTarget.host}) akan dihapus permanen dari server database.`
            : ''
        }
        confirmLabel="Hapus User"
        destructive
      />
    </AppShell>
  )
}

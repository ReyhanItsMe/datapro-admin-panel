import { useMemo, useState } from 'react'
import {
  createColumnHelper,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import { KeyRound, Plus, Shield, Trash2, UserCheck } from 'lucide-react'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import { CustomModal } from '../../components/dialogs/CustomModal'
import { CustomCheckbox } from '../../components/forms/CustomCheckbox'
import {
  CustomSelect,
  type SelectOption,
} from '../../components/forms/CustomSelect'
import { CustomTabs } from '../../components/navigation/CustomTabs'
import { AppShell } from '../../layouts/AppShell'
import { useToastStore } from '../../stores/toastStore'

interface DbUserAccount {
  id: string
  username: string
  host: string
  engine: string
  role: 'Superuser' | 'ReadWrite' | 'ReadOnly'
  privileges: string[]
}

const INITIAL_USERS: DbUserAccount[] = [
  {
    id: 'u-1',
    username: 'postgres',
    host: '127.0.0.1',
    engine: 'PostgreSQL',
    role: 'Superuser',
    privileges: ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'DROP'],
  },
  {
    id: 'u-2',
    username: 'app_writer',
    host: '127.0.0.1',
    engine: 'MySQL 8',
    role: 'ReadWrite',
    privileges: ['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
  },
  {
    id: 'u-3',
    username: 'analytics_ro',
    host: 'localhost',
    engine: 'PostgreSQL',
    role: 'ReadOnly',
    privileges: ['SELECT'],
  },
]

const ALL_PRIVILEGES = [
  'SELECT',
  'INSERT',
  'UPDATE',
  'DELETE',
  'CREATE',
  'ALTER',
  'DROP',
] as const

const ROLE_OPTIONS: SelectOption<DbUserAccount['role']>[] = [
  { value: 'Superuser', label: 'Superuser' },
  { value: 'ReadWrite', label: 'ReadWrite' },
  { value: 'ReadOnly', label: 'ReadOnly' },
]

const USER_TABS = [
  { id: 'users', label: 'Database Users', icon: UserCheck },
  { id: 'matrix', label: 'Permission Matrix', icon: KeyRound },
] as const

const userTableFeatures = tableFeatures({})
const userHelper = createColumnHelper<typeof userTableFeatures, DbUserAccount>()

export function UsersPage() {
  const pushToast = useToastStore((state) => state.pushToast)
  const [users, setUsers] = useState<DbUserAccount[]>(INITIAL_USERS)
  const [activeTab, setActiveTab] = useState<'users' | 'matrix'>('users')
  const [selectedUserId, setSelectedUserId] = useState<string>(INITIAL_USERS[0].id)

  const [createOpen, setCreateOpen] = useState(false)
  const [username, setUsername] = useState('')
  const [host, setHost] = useState('127.0.0.1')
  const [role, setRole] = useState<DbUserAccount['role']>('ReadOnly')
  const [deleteTarget, setDeleteTarget] = useState<DbUserAccount | null>(null)

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) ?? users[0],
    [users, selectedUserId],
  )

  const userSelectOptions: SelectOption<string>[] = useMemo(
    () =>
      users.map((u) => ({
        value: u.id,
        label: `${u.username}@${u.host}`,
        description: `${u.engine} · ${u.role}`,
      })),
    [users],
  )

  const columns = useMemo(
    () =>
      userHelper.columns([
        userHelper.accessor('username', {
          header: 'USERNAME',
          cell: (info) => (
            <span className="font-mono text-xs font-semibold text-neutral-950 dark:text-white">
              {info.getValue()}
            </span>
          ),
        }),
        userHelper.accessor('host', {
          header: 'HOST',
          cell: (info) => (
            <span className="font-mono text-xs">{info.getValue()}</span>
          ),
        }),
        userHelper.accessor('engine', {
          header: 'ENGINE',
        }),
        userHelper.accessor('role', {
          header: 'ROLE',
          cell: (info) => (
            <span className="rounded border border-neutral-200 px-2 py-0.5 text-[10px] font-medium dark:border-neutral-800">
              {info.getValue()}
            </span>
          ),
        }),
        userHelper.display({
          id: 'privs',
          header: 'PRIVILEGES',
          cell: ({ row }) => (
            <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
              {row.original.privileges.join(', ')}
            </span>
          ),
        }),
        userHelper.display({
          id: 'actions',
          header: 'AKSI',
          cell: ({ row }) => (
            <button
              type="button"
              onClick={() => setDeleteTarget(row.original)}
              aria-label={`Hapus user ${row.original.username}`}
              className="rounded-md p-1.5 text-neutral-500 transition hover:bg-red-50 hover:text-red-600 dark:text-neutral-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          ),
        }),
      ]),
    [],
  )

  const table = useTable({
    features: userTableFeatures,
    columns,
    data: users,
  })

  const togglePrivilege = (priv: string) => {
    if (!selectedUser) return
    setUsers((prev) =>
      prev.map((u) => {
        if (u.id !== selectedUser.id) return u
        const exists = u.privileges.includes(priv)
        return {
          ...u,
          privileges: exists
            ? u.privileges.filter((p) => p !== priv)
            : [...u.privileges, priv],
        }
      }),
    )
    pushToast({
      title: `Hak akses ${priv} diperbarui untuk ${selectedUser.username}`,
      variant: 'info',
    })
  }

  const handleCreateUser = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleaned = username.trim()
    if (!cleaned) return

    const defaultPrivs =
      role === 'Superuser'
        ? [...ALL_PRIVILEGES]
        : role === 'ReadWrite'
          ? ['SELECT', 'INSERT', 'UPDATE', 'DELETE']
          : ['SELECT']

    setUsers((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        username: cleaned,
        host: host.trim() || '127.0.0.1',
        engine: 'PostgreSQL',
        role,
        privileges: defaultPrivs,
      },
    ])
    setUsername('')
    setCreateOpen(false)
    pushToast({ title: `User "${cleaned}" ditambahkan`, variant: 'success' })
  }

  return (
    <AppShell title="Users & Permissions">
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-neutral-200 bg-white p-5 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 text-neutral-900 dark:border-neutral-800 dark:bg-[#181818] dark:text-white">
            <Shield className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
              Database Users & Roles
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Inspeksi role dan matriks privileges per akun database.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
        >
          <Plus className="h-3.5 w-3.5" />
          Tambah User DB
        </button>
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
        <div className="border-b border-neutral-200 p-4 dark:border-neutral-800">
          <CustomTabs
            layoutId="users-tabs"
            items={USER_TABS}
            activeId={activeTab}
            onChange={setActiveTab}
          />
        </div>

        {activeTab === 'users' ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                {table.getHeaderGroups().map((group) => (
                  <tr
                    key={group.id}
                    className="border-b border-neutral-200 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase dark:border-neutral-800 dark:text-neutral-400"
                  >
                    {group.headers.map((header) => (
                      <th key={header.id} className="px-5 py-3">
                        {header.isPlaceholder ? null : (
                          <table.FlexRender header={header} />
                        )}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-neutral-50 dark:hover:bg-[#171717]"
                  >
                    {row.getAllCells().map((cell) => (
                      <td
                        key={cell.id}
                        className="px-5 py-3.5 text-xs text-neutral-700 dark:text-neutral-300"
                      >
                        <table.FlexRender cell={cell} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-4 p-5">
            <CustomSelect
              label="Pilih Akun Database"
              value={selectedUser?.id ?? ''}
              onChange={setSelectedUserId}
              options={userSelectOptions}
              className="sm:w-72"
            />

            {selectedUser ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {ALL_PRIVILEGES.map((priv) => (
                  <div
                    key={priv}
                    className="rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 dark:border-neutral-800 dark:bg-[#171717]"
                  >
                    <CustomCheckbox
                      checked={selectedUser.privileges.includes(priv)}
                      onChange={() => togglePrivilege(priv)}
                      label={priv}
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </section>

      <CustomModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tambah User Database"
      >
        <form onSubmit={handleCreateUser} className="space-y-3.5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Username
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="reporting_user"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-900 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Host
              </label>
              <input
                type="text"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-900 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#181818] dark:text-white"
              />
            </div>

            <CustomSelect
              label="Role Template"
              value={role}
              onChange={setRole}
              options={ROLE_OPTIONS}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-3.5 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              Simpan User
            </button>
          </div>
        </form>
      </CustomModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id))
            pushToast({
              title: `User "${deleteTarget.username}" dihapus`,
              variant: 'info',
            })
          }
        }}
        title="Hapus User Database"
        description={`Cabut akses dan hapus user "${deleteTarget?.username ?? ''}"?`}
        confirmLabel="Hapus User"
      />
    </AppShell>
  )
}

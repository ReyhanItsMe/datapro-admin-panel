export const queryKeys = {
  system: {
    health: ['system', 'health'] as const,
    status: ['system', 'status'] as const,
    info: ['system', 'info'] as const,
  },
  auth: {
    session: ['auth', 'me'] as const,
  },
  connections: {
    all: ['connections'] as const,
    detail: (id: string) => ['connections', id] as const,
    databases: (id: string) => ['connections', id, 'databases'] as const,
    tables: (id: string, database?: string) =>
      ['connections', id, 'tables', database ?? 'default'] as const,
    tableMeta: (id: string, table: string) =>
      ['connections', id, 'tables', table, 'meta'] as const,
    tableRows: (id: string, table: string, page: number, pageSize: number) =>
      ['connections', id, 'tables', table, 'rows', page, pageSize] as const,
    queryHistory: (id: string) => ['connections', id, 'query-history'] as const,
  },
  backups: {
    all: ['backups'] as const,
  },
  monitoring: {
    snapshot: ['monitoring', 'snapshot'] as const,
  },
  plugins: {
    all: ['plugins'] as const,
  },
  settings: {
    current: ['settings'] as const,
  },
}

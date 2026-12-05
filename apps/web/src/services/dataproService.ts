import type {
  AppSettingsDto,
  AuthSessionDto,
  BackupCapabilitiesDto,
  BackupScheduleDto,
  BackupScheduleInterval,
  BackupSnapshotDto,
  ConnectionProfileDto,
  ConnectionTestResultDto,
  CreateConnectionDto,
  CreateSqliteFileRequestDto,
  CreateSqliteFileResponseDto,
  DatabaseTableEntryDto,
  DatabaseTreeConnectionDto,
  ExportRequestDto,
  FsBrowseResponseDto,
  ListDbUsersResultDto,
  LoginRequestDto,
  MonitoringSnapshotDto,
  PluginManifestDto,
  QueryExecuteRequestDto,
  QueryExecuteResultDto,
  QueryHistoryDto,
  QueryHistoryRecordDto,
  RoutinesAndTriggersDto,
  ServerCollationInfoDto,
  ServerImportPreviewRequestDto,
  ServerImportPreviewResultDto,
  ServerImportRequestDto,
  ServerImportResultDto,
  MusicTrackDto,
  MusicTrackListDto,
  SystemHealthDto,
  SystemInfoDto,
  TableMetadataDto,
} from '../types/api'
import { apiClient, getApiCsrfToken } from './apiClient'

export const systemService = {
  getHealth: () => apiClient.get<SystemHealthDto>('/system/health'),
  getInfo: () => apiClient.get<SystemInfoDto>('/system/info'),
}

export const authService = {
  getSession: () => apiClient.get<AuthSessionDto>('/auth/me'),
  login: (payload: LoginRequestDto) =>
    apiClient.post<AuthSessionDto>('/auth/login', payload),
  logout: () => apiClient.post<{ ok: boolean }>('/auth/logout'),
}

export const connectionsService = {
  list: () => apiClient.get<ConnectionProfileDto[]>('/connections'),
  create: (payload: CreateConnectionDto) =>
    apiClient.post<ConnectionProfileDto>('/connections', payload),
  update: (id: string, payload: Partial<CreateConnectionDto>) =>
    apiClient.put<ConnectionProfileDto>(`/connections/${id}`, payload),
  remove: (id: string) =>
    apiClient.delete<{ deleted: boolean }>(`/connections/${id}`),
  test: (id: string) =>
    apiClient.post<ConnectionTestResultDto>(`/connections/${id}/test`),
  connect: (id: string) =>
    apiClient.post<ConnectionProfileDto>(`/connections/${id}/connect`),
  disconnect: (id: string) =>
    apiClient.post<ConnectionProfileDto>(`/connections/${id}/disconnect`),
}

export const fsService = {
  browse: (dir?: string, showHidden = false) => {
    const params = new URLSearchParams()
    if (dir) params.set('dir', dir)
    if (showHidden) params.set('showHidden', 'true')
    const qs = params.toString()
    return apiClient.get<FsBrowseResponseDto>(
      `/fs/browse${qs ? `?${qs}` : ''}`,
    )
  },
  createSqliteFile: (payload: CreateSqliteFileRequestDto) =>
    apiClient.post<CreateSqliteFileResponseDto>('/fs/sqlite-create', payload),
}

export const explorerService = {
  getTree: () => apiClient.get<DatabaseTreeConnectionDto[]>('/explorer/tree'),
  getDatabases: (connectionId: string) =>
    apiClient.get<string[]>(`/connections/${connectionId}/databases`),
  getTables: (connectionId: string, database?: string) => {
    const qs = database ? `?database=${encodeURIComponent(database)}` : ''
    return apiClient.get<DatabaseTableEntryDto[]>(
      `/connections/${connectionId}/tables${qs}`,
    )
  },
  getTableMetadata: (
    connectionId: string,
    table: string,
    database?: string,
  ) => {
    const qs = database ? `?database=${encodeURIComponent(database)}` : ''
    return apiClient.get<TableMetadataDto>(
      `/connections/${connectionId}/tables/${encodeURIComponent(table)}${qs}`,
    )
  },
  getCollations: (connectionId: string) =>
    apiClient.get<ServerCollationInfoDto>(
      `/connections/${connectionId}/collations`,
    ),
  updateCollation: (connectionId: string, collation: string) =>
    apiClient.put<{ collation: string; charset: string }>(
      `/connections/${connectionId}/collation`,
      { collation },
    ),
  getRoutines: (connectionId: string, database?: string) => {
    const qs = database ? `?database=${encodeURIComponent(database)}` : ''
    return apiClient.get<RoutinesAndTriggersDto>(
      `/connections/${connectionId}/routines${qs}`,
    )
  },
  createDatabase: (
    connectionId: string,
    payload: { name: string; charset?: string; collation?: string },
  ) =>
    apiClient.post<{ name: string }>(
      `/connections/${connectionId}/databases`,
      payload,
    ),
  dropDatabase: (connectionId: string, dbName: string) =>
    apiClient.delete<{ deleted: boolean }>(
      `/connections/${connectionId}/databases/${encodeURIComponent(dbName)}`,
    ),
}

export const queryService = {
  execute: (connectionId: string, payload: QueryExecuteRequestDto) =>
    apiClient.post<QueryExecuteResultDto>(
      `/connections/${connectionId}/query`,
      payload,
      {
        timeoutMs: payload.timeoutMs
          ? payload.timeoutMs + 5000
          : 60_000,
      },
    ),
  cancel: (connectionId: string, queryId: string) =>
    apiClient.post<{ cancelled: boolean; message: string }>(
      `/connections/${connectionId}/query/cancel`,
      { queryId },
    ),
  getHistory: (connectionId: string) =>
    apiClient.get<QueryHistoryDto[]>(
      `/connections/${connectionId}/query/history`,
    ),
  listGlobalHistory: () => apiClient.get<QueryHistoryRecordDto[]>('/query-history'),
  clearGlobalHistory: () =>
    apiClient.delete<{ cleared: boolean }>('/query-history'),
}

export const transferService = {
  exportBlob: async (payload: ExportRequestDto): Promise<Blob> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    }
    const csrf = getApiCsrfToken()
    if (csrf) headers['X-CSRF-Token'] = csrf

    const response = await fetch('/api/v1/export', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(payload),
    })
    if (!response.ok) {
      const err = (await response.json().catch(() => null)) as {
        message?: string
      } | null
      throw new Error(err?.message ?? 'Gagal mengekspor data dari server.')
    }
    return response.blob()
  },
  importPreview: (payload: ServerImportPreviewRequestDto) =>
    apiClient.post<ServerImportPreviewResultDto>('/import/preview', payload, {
      timeoutMs: 60_000,
    }),
  importServer: (payload: ServerImportRequestDto) =>
    apiClient.post<ServerImportResultDto>('/import', payload, {
      timeoutMs: 120_000,
    }),
}

export const backupService = {
  capabilities: () =>
    apiClient.get<BackupCapabilitiesDto>('/backup/capabilities'),
  list: () => apiClient.get<BackupSnapshotDto[]>('/backup'),
  create: (payload: {
    connectionId: string
    database?: string
    scope?: 'Full Database' | 'Selected Tables'
    tables?: string[]
    mode?: 'logical' | 'native'
  }) => apiClient.post<BackupSnapshotDto>('/backup', payload),
  restore: (backupId: string) =>
    apiClient.post<{ restored: boolean; checksumVerified: boolean }>(
      `/backup/${backupId}/restore`,
    ),
  remove: (backupId: string) =>
    apiClient.delete<{ deleted: boolean }>(`/backup/${backupId}`),
  getDownloadUrl: (backupId: string) => `/api/v1/backup/${backupId}/download`,
  listSchedules: () => apiClient.get<BackupScheduleDto[]>('/backup/schedules'),
  createSchedule: (payload: {
    connectionId: string
    database?: string
    scope?: 'Full Database' | 'Selected Tables'
    tables?: string[]
    interval: BackupScheduleInterval
  }) => apiClient.post<BackupScheduleDto>('/backup/schedules', payload),
  toggleSchedule: (scheduleId: string, enabled: boolean) =>
    apiClient.patch<BackupScheduleDto>(`/backup/schedules/${scheduleId}`, {
      enabled,
    }),
  runScheduleNow: (scheduleId: string) =>
    apiClient.post<BackupSnapshotDto>(`/backup/schedules/${scheduleId}/run`),
  deleteSchedule: (scheduleId: string) =>
    apiClient.delete<{ deleted: boolean }>(`/backup/schedules/${scheduleId}`),
}

export const monitoringService = {
  getSnapshot: () => apiClient.get<MonitoringSnapshotDto>('/monitoring'),
  clearLogs: () => apiClient.delete<{ cleared: boolean }>('/monitoring/logs'),
  getStreamUrl: (intervalMs = 1500) =>
    `/api/v1/monitoring/stream?intervalMs=${intervalMs}`,
  getWsUrl: (intervalMs = 1500) => {
    const proto =
      typeof window !== 'undefined' && window.location.protocol === 'https:'
        ? 'wss:'
        : 'ws:'
    const host =
      typeof window !== 'undefined' ? window.location.host : '127.0.0.1:5173'
    return `${proto}//${host}/ws/monitoring?intervalMs=${intervalMs}`
  },
}

export const dbUsersService = {
  list: (connectionId: string, database?: string) => {
    const params = new URLSearchParams({ connectionId })
    if (database) params.set('database', database)
    return apiClient.get<ListDbUsersResultDto>(
      `/db-users?${params.toString()}`,
    )
  },
  create: (payload: {
    connectionId: string
    username: string
    password: string
    host?: string
    database?: string
    role?: 'read' | 'readWrite' | 'admin'
  }) => apiClient.post<{ created: boolean }>('/db-users', payload),
  updatePrivileges: (payload: {
    connectionId: string
    username: string
    host?: string
    database?: string
    role: 'read' | 'readWrite' | 'admin'
  }) =>
    apiClient.patch<{ updated: boolean }>('/db-users/privileges', payload),
  remove: (payload: {
    connectionId: string
    username: string
    host?: string
    database?: string
  }) => apiClient.delete<{ deleted: boolean }>('/db-users', { body: payload }),
}

export const pluginsService = {
  list: () => apiClient.get<PluginManifestDto[]>('/plugins'),
  toggle: (pluginId: string, enabled: boolean) =>
    apiClient.patch<PluginManifestDto>(`/plugins/${pluginId}`, { enabled }),
  register: (payload: {
    id: string
    name: string
    version: string
    description: string
    permissions: string[]
  }) => apiClient.post<PluginManifestDto>('/plugins', payload),
  remove: (pluginId: string) =>
    apiClient.delete<{ deleted: boolean }>(`/plugins/${pluginId}`),
}

export const musicPluginService = {
  listTracks: () =>
    apiClient.get<MusicTrackListDto>('/plugins/music-player/tracks'),
  uploadTrack: (payload: { filename: string; contentBase64: string }) =>
    apiClient.post<MusicTrackDto>('/plugins/music-player/tracks', payload, {
      timeoutMs: 60_000,
    }),
  deleteTrack: (filename: string) =>
    apiClient.delete<{ deleted: boolean }>(
      `/plugins/music-player/tracks/${encodeURIComponent(filename)}`,
    ),
}

export const settingsService = {
  get: () => apiClient.get<AppSettingsDto>('/settings'),
  update: (payload: Partial<AppSettingsDto>) =>
    apiClient.put<AppSettingsDto>('/settings', payload),
}

import type {
  AppSettingsDto,
  AuthSessionDto,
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
  ServerCollationInfoDto,
  SystemHealthDto,
  SystemInfoDto,
  TableMetadataDto,
} from '../types/api'
import { apiClient } from './apiClient'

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
}

export const queryService = {
  execute: (connectionId: string, payload: QueryExecuteRequestDto) =>
    apiClient.post<QueryExecuteResultDto>(
      `/connections/${connectionId}/query`,
      payload,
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
  exportData: (payload: ExportRequestDto) =>
    apiClient.post<{ downloadUrl: string; fileName: string }>(
      '/export',
      payload,
    ),
}

export const backupService = {
  list: () => apiClient.get<BackupSnapshotDto[]>('/backup'),
  create: (payload: {
    connectionId: string
    database?: string
    scope?: 'Full Database' | 'Selected Tables'
    tables?: string[]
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

export const settingsService = {
  get: () => apiClient.get<AppSettingsDto>('/settings'),
  update: (payload: Partial<AppSettingsDto>) =>
    apiClient.put<AppSettingsDto>('/settings', payload),
}

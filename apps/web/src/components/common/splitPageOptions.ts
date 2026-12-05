import {
  Activity,
  Archive,
  ArrowLeftRight,
  Blocks,
  Columns3,
  FolderTree,
  Info,
  LayoutGrid,
  Server,
  Settings,
  Shield,
  TableProperties,
  Terminal,
} from 'lucide-react'
import { ROUTES, type AppRoutePath } from '../../router/routes'
import type { SelectOption } from '../forms/CustomSelect'

export const SPLIT_PAGE_OPTIONS: SelectOption<AppRoutePath>[] = [
  { value: ROUTES.HOME, label: 'Dashboard', icon: LayoutGrid },
  { value: ROUTES.CONNECTIONS, label: 'Connections', icon: Server },
  { value: ROUTES.EXPLORER, label: 'Database Explorer', icon: FolderTree },
  { value: ROUTES.QUERY_WORKSPACE, label: 'Query Workspace', icon: Terminal },
  { value: ROUTES.DATA_BROWSER, label: 'Data Browser', icon: TableProperties },
  { value: ROUTES.STRUCTURE, label: 'Structure Manager', icon: Columns3 },
  { value: ROUTES.USERS, label: 'Users & Permissions', icon: Shield },
  {
    value: ROUTES.IMPORT_EXPORT,
    label: 'Import & Export',
    icon: ArrowLeftRight,
  },
  { value: ROUTES.BACKUP, label: 'Backup & Restore', icon: Archive },
  { value: ROUTES.MONITORING, label: 'Monitoring', icon: Activity },
  { value: ROUTES.PLUGINS, label: 'Plugins', icon: Blocks },
  { value: ROUTES.SETTINGS, label: 'Settings', icon: Settings },
  { value: ROUTES.ABOUT, label: 'Tentang DataPro', icon: Info },
]

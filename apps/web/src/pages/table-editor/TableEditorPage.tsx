import { AppShell } from '../../layouts/AppShell'
import { TableEditorPanel } from '../../features/table-editor/TableEditorPanel'

export function TableEditorPage() {
  return (
    <AppShell title="Table Editor">
      <TableEditorPanel />
    </AppShell>
  )
}

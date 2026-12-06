import { AppShell } from '../../layouts/AppShell'
import { SchemaDiffPanel } from '../../features/schema-diff/SchemaDiffPanel'

export function SchemaDiffPage() {
  return (
    <AppShell title="Schema Diff">
      <SchemaDiffPanel />
    </AppShell>
  )
}

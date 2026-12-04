# Drag-and-Drop & Table Architecture

**Updated for:** `v0.5.0`

DataPro Admin Panel combines **`@dnd-kit`** (`@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`) with **`@tanstack/react-table` v9** for accessible, keyboard- and touch-friendly data grids and multi-tab workspaces.

## Implementations

- **Query Workspace (`apps/web/src/pages/query-editor/QueryEditorPage.tsx`)**:
  - Multi-tab editor strip supports drag-and-drop tab reordering using `DndContext` + `SortableContext` (`horizontalListSortingStrategy`) with a `6px` pointer activation distance so normal clicks switch tabs without accidental drags.
  - Query result grid uses `@tanstack/react-table` v9 (`rowSortingFeature`, `createSortedRowModel()`, `sortFn_alphanumeric`).
- **Data Browser (`apps/web/src/pages/data-browser/DataBrowserPage.tsx`)**:
  - Uses `@tanstack/react-table` v9 with `columnOrderingFeature`, `rowSortingFeature`, `rowPaginationFeature`, and `rowSelectionFeature`.
  - Data columns can be reordered via `@dnd-kit` drag handles (`GripVertical`) while utility columns (`__select`, `__actions`) stay anchored.
  - Includes one-click **Reset Kolom** to restore default schema column order.

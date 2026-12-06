# Screenshots

Every image in this folder is a real capture of a running DataPro instance — no mockups, no composited UI.
Captured on 4 December 2026 against `v1.2.1` with a local SQLite demo database
(`users` 40 rows · `courses` 8 rows · `enrollments` 92 rows) and one live connection.

| Detail | Value |
| --- | --- |
| Desktop viewport | 1440 × 900, device scale factor 2 (2880 × 1800 px output) |
| Mobile viewport | 390 × 844, device scale factor 3 (1170 × 2532 px output) |
| Theme | Light by default; `dark-*` files use `prefers-color-scheme: dark` |
| Locale | `id-ID` (the UI is Indonesian) |
| Not shown | The floating music-player plugin bubble is hidden in these shots so it does not cover content |

---

## Desktop — flagship features

### Dashboard — live telemetry
![Dashboard](desktop-01-dashboard.png)

Active connections, real-time CPU/RAM, storage footprint, query counters, current server & collation,
host runtime details, and a connection summary. The database tree on the left is live after connecting.

### Query workspace — editor + results
![Query workspace](desktop-06-query-workspace.png)

CodeMirror editor with per-engine dialect, multi-tab, visual builder, saved queries, formatter, CSV/JSON export,
query timeout. The shot runs a `LEFT JOIN … GROUP BY` with an aggregate aliased column, returning 10 rows in 3 ms.

### Data browser — inline CRUD grid
![Data browser](desktop-04-data-browser.png)

Server-side pagination, per-column sorting, filter builder (column + operator + value), row selection,
inline edit and delete, "add row" dialog. The same surface switches to MongoDB documents or a Redis key browser.

### Database explorer — schema metadata
![Database explorer](desktop-03-explorer.png)

Columns with PK/UNIQUE badges, types, nullability, defaults; tabs for indexes, relations/FK,
procedures & triggers, and the generated SQL DDL. Row count and on-disk size are shown per table.

### Structure manager
![Structure manager](desktop-05-structure.png)

Column-level structure editing for the selected table.

### Connection manager
![Connection manager](desktop-02-connections.png)

Profiles grouped by environment, per-profile test/connect, SSL/TLS and SSH tunnel state, engine filter, search.

### Monitoring — real-time sessions
![Monitoring](desktop-07-monitoring.png)

SSE-fed CPU and RSS charts, host/runtime panel, active database sessions with state, and an event/error log tab.

### Backup & restore
![Backup](desktop-08-backup.png)

Native or logical dumps, checksum + manifest, scheduled backups, restore preflight.

### Import / export
![Import / export](desktop-09-import-export.png)

CSV, TSV, JSON and NDJSON with format detection and preview before writing.

### Plugins
![Plugins](desktop-10-plugins.png)

Typed plugin contract, server and client plugins, permission enum, enable/disable per plugin.

### Schema diff
![Schema diff](desktop-11-schema-diff.png)

Compare two connections and see only the structural differences worth migrating.

### Settings
![Settings](desktop-12-settings.png)

Theme, workspace, storage and behaviour preferences.

### Users & permissions
![Users](desktop-13-users.png)

Engine-level account management: create/drop users, grant presets, host-scoped accounts.

### About
![About](desktop-14-about.png)

Version, build marker and runtime information.

---

## Desktop — dark theme

| File | View |
| --- | --- |
| `dark-01-dashboard.png` | Dashboard |
| `dark-02-data-browser.png` | Data browser grid |
| `dark-03-query-workspace.png` | Query workspace with `ORDER BY` results |

![Dashboard dark](dark-01-dashboard.png)

---

## Mobile (390 × 844)

| File | View | Notes |
| --- | --- | --- |
| `mobile-01-login.png` | Login | Single-admin local auth, password optional |
| `mobile-02-dashboard.png` | Dashboard | Stat cards stack vertically |
| `mobile-03-query-workspace.png` | Query workspace | Editor and results stack; a simple `SELECT … LIMIT 5` is executed |
| `mobile-04-data-browser.png` | Data browser | The grid is wider than the screen and scrolls horizontally |
| `mobile-05-monitoring.png` | Monitoring | Live metrics on a phone |
| `mobile-06-menu-fitur.png` | Feature menu drawer | Fitur Utama / Administrasi / Sistem, with counts |
| `mobile-07-sidebar-database.png` | Database drawer | Connection → database → tables |

![Menu drawer](mobile-06-menu-fitur.png)

---

## Reproducing these captures

Everything in this folder comes out of one script, [`capture.mjs`](capture.mjs):

```bash
npm start                        # terminal 1 — server on http://127.0.0.1:8080
npm i -D playwright              # once
npx playwright install chromium  # once
node docs/screenshots/capture.mjs
```

The script logs in as `root` (no password), opens the connection through the sidebar `⋮` menu →
**Hubungkan Koneksi**, selects the `users` table, runs each query shown in the shots, and writes all
24 images at the viewports listed above. It expects a connection named **Demo SQLite** with the tables
`users`, `courses` and `enrollments`.

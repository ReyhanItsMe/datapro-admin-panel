<div align="center">

# DataPro Admin Panel

**A universal, local-first database admin panel that runs on your own machine.**
Connect to MySQL, MariaDB, PostgreSQL, MongoDB, Redis and SQLite from one UI — no cloud account, no data leaves your device.

[![Version](https://img.shields.io/badge/version-1.0.0-0f766e)](CHANGELOG.md)
[![Node](https://img.shields.io/badge/node-%E2%89%A520.19-339933)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/license-MIT-0f766e)](LICENSE)
[![Local-first](https://img.shields.io/badge/local--first-100%25-0f766e)](#security)
[![Platforms](https://img.shields.io/badge/platforms-Linux%20%7C%20macOS%20%7C%20Windows%20%7C%20Termux%20%7C%20Docker-555)](#requirements)

[Quick start](#quick-start-1-command) · [Configuration](#configuration) · [Scripts](#everyday-scripts) · [Troubleshooting](#troubleshooting) · [Docs](docs/)

</div>

---

## What is DataPro?

DataPro is a database administration panel you run locally — a single Node.js process that serves a React UI and a
Fastify API on one port. It speaks to six engines through pluggable adapters, keeps every connection profile, backup,
and saved query on your own disk, and never phones home.

Typical uses: browse and edit data instead of retyping SQL in a terminal, manage engine users, compare schemas between
two databases, take backups before a migration, or open a SQLite file from your phone.

---

## Features

| Area | What you get |
| --- | --- |
| **Connections** | MySQL, MariaDB, PostgreSQL, MongoDB, Redis, SQLite · connection testing · SSH tunnel · SSL/TLS · per-engine defaults |
| **Explorer & Data browser** | Table list, pagination, inline cell editing, sorting, custom column order, document view for MongoDB, key browser for Redis |
| **Query workspace** | CodeMirror editor with SQL dialect per engine, multi-tab, saved queries, timeout + cancel, query history |
| **Structure & schema tools** | Column/index/FK inspection, table editor, schema diff between two connections, routines & triggers, collations |
| **Backup & restore** | Native dumps (`mysqldump`/`pg_dump`/`mongodump`) or logical dumps via adapter, checksums, manifest, scheduled backups, restore preflight |
| **Import / export** | CSV, TSV, JSON, NDJSON with format detection |
| **Users & privileges** | Create/drop engine users, grant presets, host-scoped accounts (MySQL/MariaDB) |
| **Monitoring** | CPU/memory sampling, active sessions, rolling performance stats, live activity log over WebSocket |
| **Plugins** | Typed plugin contract (`@datapro/plugin-sdk`), server + client plugins, sandboxed client host, permission enum |
| **UX** | Dark/light theme, command palette, split panes, keyboard shortcuts, toast/dialog primitives, mobile-friendly |

---

## Requirements

| Item | Minimum | Recommended |
| --- | --- | --- |
| Node.js | **20.19.0** | 22 LTS |
| RAM | 512 MB | 1 GB+ |
| Disk | ~400 MB (deps + build) | — |
| OS | Linux, macOS, Windows (PowerShell), Android via Termux | Linux / macOS |
| Optional | `mysqldump`, `pg_dump`, `mongodump` on `PATH` — only for *native* backup mode | install the client for each engine you use |

Native backup mode is the only feature that needs external binaries; everything else is pure Node.
Docker is also supported — see [Docker](#docker).

---

## Quick start (1 command)

```bash
git clone https://github.com/reyhanitsme/datapro-admin-panel.git
cd datapro-admin-panel
npm start
```

That's it. On a **fresh clone `npm start` does everything**:

| Step | What happens |
| --- | --- |
| 1 | Checks your Node version (fails with a clear message if too old) |
| 2 | Runs `npm install` if `node_modules` is missing or the lockfile changed |
| 3 | Runs the **setup wizard** if `datapro.config.json` does not exist yet (see below) |
| 4 | Runs `npm run build` if the build output is missing or older than the source |
| 5 | Starts the server — UI **and** API on `http://127.0.0.1:8080` |

Every step is skipped automatically when it is not needed, so the second `npm start` boots in a couple of seconds.
Open <http://127.0.0.1:8080>, log in, and add your first connection.

### The first-run wizard

On the very first start you are asked a few questions in the terminal — like `laravel new` or `npm create`:

```text
DataPro — penyiapan awal
Jawab pertanyaan berikut (Enter = nilai bawaan).

1/4  Server
? Bisa diakses dari perangkat lain di jaringan ini? (y/N) n
? Port server [8080]

2/4  Akun admin
? Username admin [root]
? Pakai password untuk login? (y/N) y
? Password admin (min. 8 karakter): ********
? Ulangi password: ********

3/4  Penyimpanan
? Folder penyimpanan [./storage]

4/4  Selesai

✓ Konfigurasi ditulis: datapro.config.json
✓ Folder penyimpanan siap: storage
✓ Secret 64-hex dibuat otomatis: 6d2d23fe…
✓ Admin: root (dengan password)
```

The wizard writes `datapro.config.json` (file mode `600`), generates the 64-character hex secret used for credential
encryption, creates the `storage/` folders, and sets `allowNoPassword` correctly when you choose a password.

**No password?** Leave it empty — that mode is intended for a panel reachable only from `127.0.0.1`.
If you answer *yes* to LAN access, DataPro only warns you; it never silently opens the panel without a password.

Re-run any time:

```bash
npm run setup            # wizard again (keeps existing config unless --force)
npm run setup -- --force # rewrite the config from scratch
```

---

## Manual setup (CI, Docker, scripted installs)

The wizard never blocks automation:

```bash
npm start -- --yes                                   # accept all defaults, no questions
npm start -- --yes --port 9090 --username admin --password 'rahasia123'
npm start -- --no-build                              # skip the build step
npm start -- --force-build                           # always rebuild
npx datapro  # (n/a) — use the commands above
```

The setup command can also be called directly, which is handy in a Dockerfile:

```bash
node scripts/setup.mjs --yes --host 0.0.0.0 --port 8080 --username admin --password "$DATAPRO_ADMIN_PASSWORD"
```

| Flag | Effect |
| --- | --- |
| `-y`, `--yes` | Non-interactive, use defaults/arguments |
| `--force`, `--reset` | Overwrite an existing `datapro.config.json` |
| `--port <n>` | Server port (default `8080`) |
| `--host <host>` | Bind address: `127.0.0.1` (default) or `0.0.0.0` for LAN |
| `-u`, `--username` | Admin username (default `root`) |
| `-p`, `--password` | Admin password (empty = passwordless mode) |
| `--no-password` | Force passwordless mode |
| `--storage <dir>` | Storage directory (default `./storage`) |
| `--config <path>` | Where to write `datapro.config.json` |
| `--no-install` | (`npm start`) skip `npm install` |
| `--no-build` / `--force-build` | (`npm start`) skip / force the build step |

---

## Configuration

`datapro.config.json` lives at the repository root (created by the wizard, **git-ignored**):

```json
{
  "auth": {
    "blowfishSecret": "64 hex characters — auto-generated, do not share",
    "username": "root",
    "password": "",
    "encryptedPassword": false,
    "allowNoPassword": true,
    "sessionTtlSeconds": 43200
  },
  "server": { "host": "127.0.0.1", "port": 8080 },
  "storage": { "dir": "./storage" }
}
```

| Field | Meaning |
| --- | --- |
| `auth.blowfishSecret` | 64+ hex characters, encrypts stored connection passwords. Keep it stable, back it up — losing it makes saved credentials unreadable |
| `auth.username` / `auth.password` | Admin login. Empty password = passwordless mode |
| `auth.encryptedPassword` | `true` when `password` holds a hash (generate with `npm run generate:password`) |
| `auth.allowNoPassword` | Allows empty-password login. Automatically `false` once a password exists |
| `auth.sessionTtlSeconds` | Session lifetime (default 12 hours) |
| `server.host` | `127.0.0.1` = this machine only · `0.0.0.0` = reachable from your LAN |
| `server.port` | HTTP port for UI + API |
| `storage.dir` | Where profiles, backups, exports, plugin data and SQLite files live |

Environment overrides (useful for Docker/systemd): `DATAPRO_PORT`, `DATAPRO_HOST`, `DATAPRO_CONFIG_PATH`,
`DATAPRO_STORAGE_DIR`, `DATAPRO_RATE_LIMIT_ENABLED`, `DATAPRO_WEB_DIST`.

### Rotating the admin password

```bash
npm run generate:password                      # interactive, writes hash into the config
npm run generate:password -- --secret-only     # print a fresh 64-hex secret
npm run generate:secret                        # alias for --secret-only
```

---

## Everyday scripts

| Command | What it does |
| --- | --- |
| `npm start` | The one-command flow above (install → setup → build → serve) |
| `npm run dev` | Development mode: Vite dev server on **:5173** (HMR) + API on **:8080** |
| `npm run build` | Build packages, web bundle and server |
| `npm run typecheck` | TypeScript check across all workspaces + plugins |
| `npm test` | Vitest unit/integration suite |
| `npm run test:e2e` | Playwright end-to-end tests |
| `npm run lint` | ESLint |
| `npm run setup` | First-run wizard |
| `npm run cleanup:dry` / `npm run cleanup` | Remove leftover/empty files from older checkouts |
| `npm run preview` | Preview the production web bundle (Vite) |

> In development you use **two** ports (`5173` for HMR, `8080` for the API, proxied automatically).
> In production `npm start` serves both from **one** port (`8080`).

---

## Reach it from another device (phone, tablet, LAN)

1. Run the wizard and answer **yes** to LAN access (or edit `server.host` to `0.0.0.0`).
2. Set a password — an open panel on a shared network is a bad idea.
3. Restart with `npm start`, then open `http://<your-computer-ip>:8080` on the other device.
4. If it does not load, allow the port in your firewall:

```bash
# Linux (ufw)
sudo ufw allow 8080/tcp
# macOS: allow incoming connections for node when prompted
# Windows
netsh advfirewall firewall add rule name="DataPro" dir=in action=allow protocol=TCP localport=8080
```

**Termux (Android):**

```bash
pkg update && pkg install nodejs-lts git
git clone https://github.com/reyhanitsme/datapro-admin-panel.git && cd datapro-admin-panel
npm start
```

---

## Docker

```bash
docker build -t datapro .
docker run --rm -p 8080:8080 \
  -e DATAPRO_ADMIN_PASSWORD='rahasia123' \
  -v datapro-storage:/app/storage \
  datapro
```

`docker compose up` uses the same image; mount `./storage` to keep data between runs.

---

## Security

- **Local-first by design.** The server binds `127.0.0.1` unless you explicitly open it, has CSRF protection on every
  mutating request, rate-limits login and API calls, and sets security headers.
- **Secrets stay on disk.** Connection passwords are encrypted with `auth.blowfishSecret`; the config file is written
  with mode `600`. Never commit `datapro.config.json` or `storage/`.
- **Password mode is enforced.** If a password is configured, empty-password logins are rejected regardless of
  `allowNoPassword`.
- **Plugins are sandboxed.** Client plugins run in an isolated iframe host and declare permissions from a closed enum;
  server plugins are validated against a manifest before load.
- **What DataPro never does:** no telemetry, no remote calls to third-party services, no cloud sync.

Report a vulnerability privately — see [`docs/security/SECURITY.md`](docs/security/SECURITY.md).

---

## Supported engines

| Engine | Query | Table editor | Users | Native backup | Notes |
| --- | :-: | :-: | :-: | :-: | --- |
| SQLite | ✅ | ✅ | — | — | file-based, no server accounts |
| MySQL | ✅ | ✅ | ✅ | ✅ | host-scoped accounts |
| MariaDB | ✅ | ✅ | ✅ | ✅ | dedicated adapter |
| PostgreSQL | ✅ | ✅ | ✅ | ✅ | schemas, `pg_cancel_backend` |
| MongoDB | ✅ | — | ✅ | ✅ | JSON documents, collections |
| Redis | ✅ | — | ✅ | — | CLI-style commands, numeric DB slots |

The capability matrix lives in `@datapro/core` (`supports(engine, capability)`), so the UI never offers an action an
engine cannot perform. Details: [`docs/architecture/ENGINE_CAPABILITIES.md`](docs/architecture/ENGINE_CAPABILITIES.md).

---

## Project layout

```text
apps/web                  React 19 + Vite + TanStack Router/Query UI
apps/server               Fastify API, serves the built UI
packages/core             Adapter registry, engine capability matrix, lifecycle, query engine
packages/contracts        Adapter/plugin/engine contracts
packages/shared           Shared constants, formats, zod schemas
packages/security         Auth, CSRF, encryption, credential vault
packages/plugin-sdk       Typed plugin contract + test helpers
packages/adapters/*       mysql · mariadb · postgresql · mongodb · redis · sqlite
packages/{backup,monitoring,import-export,ui}
plugins/                  Official + community plugins (examples)
scripts/                  start.mjs (npm start), setup.mjs (wizard), cleanup-legacy.sh
docs/                     Architecture, API, adapters, plugins, security, roadmap
```

Documentation index: [`docs/`](docs) — architecture notes, API reference, plugin SDK, adapter guides.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Node.js 20.19.0+ dibutuhkan` | Upgrade Node (`nvm install 22 && nvm use 22`, or the installer from nodejs.org) |
| Blank page at `:8080` | Build output missing → `npm start` builds automatically; force it with `npm start -- --force-build` |
| `EADDRINUSE` | Port busy → `npm start -- --port 8090` or stop the other process |
| Login rejected with empty password | A password is configured; use it, or run `npm run setup -- --force` to switch modes |
| `npm start` re-installs every time | `package-lock.json` newer than `node_modules` → let it finish once, or `npm ci` |
| Native backup fails | `mysqldump` / `pg_dump` / `mongodump` not installed or not on `PATH` — or use *logical* mode |
| SQLite query keeps running after timeout | `sql.js` is synchronous; the result is discarded at the deadline, but the computation cannot be interrupted (see `docs/architecture/QUERY_ENGINE.md`) |
| Port opened in LAN but unreachable | Firewall rule, or the panel is still bound to `127.0.0.1` |

Logs are pretty-printed in the terminal; on shutdown (`Ctrl+C`, `SIGTERM`) DataPro cancels running queries, disconnects
adapters, closes SSH tunnels and stops the backup scheduler in that order.

---

## Upgrading

```bash
git pull
npm start          # installs deps if needed, rebuilds if source changed, then serves
```

Your data lives in `storage/` and `datapro.config.json` — both untouched by upgrades. Take a backup with the built-in
backup feature before a major version bump.

---

## Contributing

1. Fork the repo: <https://github.com/reyhanitsme/datapro-admin-panel/fork>
2. `npm install && npm run dev`
3. Keep the gates green before opening a PR: `npm run typecheck && npm run lint && npm test`
4. Architecture and conventions: [`docs/architecture/`](docs/architecture) · [`docs/development/`](docs/development)

Bug reports and engine adapter PRs are welcome — open an issue at
<https://github.com/reyhanitsme/datapro-admin-panel/issues>.

---

## License

**MIT** © 2026 [PrixmaStudio](https://github.com/reyhanitsme) — see [`LICENSE`](LICENSE).
You may use, modify, and redistribute this software, including commercially, as long as the copyright
notice is kept.

---

<div align="center">
<sub>Built for people who would rather click "Run query" than retype it.
Maintained by <a href="https://github.com/reyhanitsme">PrixmaStudio</a> · documentation is written in Indonesian inside <code>docs/</code>.</sub>
</div>

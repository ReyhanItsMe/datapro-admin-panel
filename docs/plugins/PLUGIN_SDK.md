# `@datapro/plugin-sdk` — Cara Kerja & Panduan Pakai

**Sejak:** `v0.30.0`  
**Paket:** `packages/plugin-sdk` (`@datapro/plugin-sdk`) · **UI primitif:** `packages/ui` (`@datapro/ui`)

SDK ini **bukan mesin plugin baru**. Mesinnya sudah ada (`pluginLoaderService`, `pluginSecurityScanner`,
`SandboxedPluginHost`) dan tidak diubah perilakunya. Yang ditambahkan SDK adalah **kontrak bertipe +
validasi manifest + helper test**, supaya setiap plugin tidak menulis deklarasi tipe sendiri dan
salah ketik izin tidak lolos diam-diam.

## 1. Titik masuk paket

| Import | Isi | Dipakai siapa |
| --- | --- | --- |
| `@datapro/plugin-sdk` | `PERMISSIONS`, `KNOWN_PERMISSIONS`, `can()`, `describePermission()` | plugin server/client, host |
| `@datapro/plugin-sdk/server` | `defineServerPlugin()`, `resolveRouteHandler()`, `normalizeRouteKey()`, tipe `PluginContext` | `server.ts` plugin |
| `@datapro/plugin-sdk/client` | `defineClientPlugin()`, `getPluginHost()`, `callPluginApi()`, `hasPermission()` | `client.ts` plugin |
| `@datapro/plugin-sdk/manifest` | `pluginManifestSchema`, `parsePluginManifest()`, `summarizePermissions()` | **hanya host/API** (membawa zod) |
| `@datapro/plugin-sdk/testing` | `createMockContext()`, `createMockRequest()`, `createMockClientHost()` | unit test plugin |

**Kenapa manifest dipisah ke subpath sendiri:** `plugin-sdk` root, `/server`, dan `/client` sengaja
tanpa runtime dependency, sehingga bundle plugin di iframe tetap kecil (contoh nyata: `client.js`
plugin ERD = ±14 KB termasuk `@datapro/ui`). Zod hanya masuk ke paket host yang tidak pernah
dikirim ke browser plugin.

## 2. `server.ts` — dari deklarasi manual ke `defineServerPlugin`

Sebelum `v0.30.0`, setiap plugin mendeklarasikan sendiri bentuk `ctx`:

```ts
interface PluginContext {
  db: { listConnections: () => Promise<ConnectionSummary[]>; query: (...) => Promise<QueryResult> }
}
```

Masalahnya: kalau host menambah RPC, salinan itu tidak pernah ikut berubah dan tidak ada yang gagal
di compiler. Sekarang:

```ts
import { PERMISSIONS } from '@datapro/plugin-sdk'
import { defineServerPlugin } from '@datapro/plugin-sdk/server'

export default defineServerPlugin({
  permissions: [PERMISSIONS.METADATA_READ],
  routes: {
    'GET /summary': async (_req, ctx) => {
      const connections = await ctx.db.listConnections()
      await ctx.log('info', `dibaca ${connections.length} profil`)
      return { total: connections.length, connections }
    },
  },
})
```

Yang divalidasi `defineServerPlugin()` saat bundle dieksekusi:

- minimal satu route;
- kunci route harus `"GET /path"` (method `GET|POST|PUT|PATCH|DELETE`, diawali `/`);
- handler harus fungsi.

`ctx` yang tersedia **persis** yang disuntikkan host di dalam `worker_threads` + `node:vm`:

| Anggota | Butuh izin | Catatan |
| --- | --- | --- |
| `ctx.plugin` | — | `{ id, name, version, permissions }` (frozen) |
| `ctx.log(level, msg)` | `monitoring:write` | masuk log aktivitas aplikasi, 400 karakter |
| `ctx.storage.get/set` | `storage:plugin` | per plugin, kuota 256 KB, disimpan di `storage/plugin-data/<id>.json` |
| `ctx.db.listConnections()` | `metadata:read` \| `query:execute` | ringkasan profil koneksi |
| `ctx.db.query(id, sql, db?)` | `metadata:read` → hanya SELECT/SHOW/DESCRIBE/EXPLAIN/PRAGMA; `query:execute` → bebas | `LIMIT` 200 baris |

Nilai balik handler harus bisa di-JSON-kan (hasilnya diserialisasi oleh host).

## 3. `client.ts` — tiped, tanpa `declare const`

```ts
import { callPluginApi, defineClientPlugin, getPluginHost } from '@datapro/plugin-sdk/client'
import { createButton, createCard, createText, createUiContext } from '@datapro/ui'

defineClientPlugin((root) => {
  const host = getPluginHost()            // galat jelas bila dijalankan di luar host
  const ui = createUiContext({ theme: host.getContext().theme })

  const body = createText(ui, { text: 'Memuat…' })
  root.appendChild(
    createCard(ui, {
      title: 'Ringkasan',
      actions: [createButton(ui, { label: 'Refresh', icon: 'refresh', onClick: () => void load() })],
      children: [body],
    }),
  )

  async function load(): Promise<void> {
    const data = await callPluginApi<{ total: number }>(host, '/summary')
    body.textContent = `Total koneksi: ${data.total}`
  }

  void load()
})
```

`host` global (`window.DataProPlugin`) berisi `getContext()`, `api()`, `toast()`, `mount()`. SDK hanya
memberi tipenya — tidak ada kemampuan baru, sehingga isolasi iframe (`sandbox="allow-scripts"`,
CSP `default-src 'none'`) tidak berubah.

## 4. Import yang diizinkan di dalam plugin

esbuild membundel plugin dengan plugin penahan (`datapro-plugin-containment`). Aturannya:

1. Import **relatif** (`./helper.ts`) hanya boleh berada di folder plugin itu sendiri.
2. Import **paket** hanya `@datapro/plugin-sdk` dan `@datapro/ui` (termasuk subpath-nya).
   Keduanya di-*bundle* ke dalam `server.bundle.js` / `client.js`, jadi tidak ada dependensi runtime.
3. Nama paket lain (mis. `zod`, `fs`, `axios`) → bundling gagal dengan pesan:
   `Import eksternal "…" dilarang di dalam sandbox plugin. Gunakan @datapro/plugin-sdk atau @datapro/ui.`

Konsekuensi operasional: `packages/plugin-sdk` dan `packages/ui` **harus sudah dibangun**
(`npm run build:packages`) sebelum plugin dipanggil; bila belum, pesan galatnya menyebut hal itu.

## 5. Izin plugin (enum tertutup)

| Izin | Arti |
| --- | --- |
| `metadata:read` | daftar koneksi + kueri baca |
| `query:execute` | kueri tulis pada koneksi terhubung |
| `storage:plugin` | penyimpanan pribadi plugin (256 KB) |
| `monitoring:write` | menulis log aktivitas |
| `ui:panel` | panel di halaman Plugins |
| `ui:structure-erd` | panel relasi di halaman Structure |
| `ui:floating-widget` | widget mengambang (mis. music player) |
| `editor:format` | aksi format SQL di editor (plugin builtin) |
| `adapter:nosql` | jembatan engine NoSQL |
| `filesystem:plugin-audio` | membaca berkas di folder plugin sendiri |

Registrasi plugin (`POST /api/v1/plugins`) kini memakai `parsePluginManifest()`. Salah ketik
menghasilkan `400` dengan pesan yang menyebut izin valid, bukan plugin yang "hidup tapi buta":

```json
{
  "success": false,
  "code": "VALIDATION_ERROR",
  "message": "Izin tidak dikenal: metadata:readd. Izin yang valid: metadata:read, query:execute, …"
}
```

`apps/server/src/services/pluginManifests.test.ts` juga memvalidasi **semua `plugin.json` di repo**
terhadap skema ini, supaya manifest di disk tidak bisa menyimpang dari kontrak.

## 6. `@datapro/ui` untuk plugin

`packages/ui` menyediakan tiga lapis yang framework-agnostic (tanpa React/store/router):

- `themes/` — token terang & gelap, `themeCssVariables()`, `applyTheme()`.
- `icons/` — SVG inline sebagai string (aman untuk CSP iframe, tanpa jaringan).
- `primitives/` — `createButton`, `createBadge`, `createCard`, `createTable`, `createCodeBlock`,
  `createText`, `createIcon`, `createUiContext`.

Aplikasi web juga memakai paket ini: `SandboxedPluginHost` memakai `themeCssVariables()` +
`themeTokens` untuk chrome iframe, sehingga warna plugin selalu sama dengan tema aplikasi.

Catatan desain: `packages/ui/src/components/` tetap kosong (`.gitkeep`). Komponen React aplikasi
belum dipindah karena masih menempel ke store zustand & router — lihat
`docs/architecture/PACKAGES_MAP.md` §4.

## 7. Menguji plugin tanpa host

```ts
import { defineServerPlugin } from '@datapro/plugin-sdk/server'
import { createMockContext, createMockRequest } from '@datapro/plugin-sdk/testing'
import { resolveRouteHandler } from '@datapro/plugin-sdk/server'
import plugin from './server.js'

const handler = resolveRouteHandler(plugin, 'GET /summary')
const ctx = createMockContext({ connections: [...] })

const result = await handler?.(createMockRequest({ path: '/summary' }), ctx)
expect(ctx.logs).toEqual([{ level: 'info', message: '…' }])   // log terekam
expect(ctx.queries).toEqual([{ connectionId: 'c1', sql: '…', database: undefined }])
expect(ctx.storageStore.hits).toBe(1)
```

Untuk sisi client, `createMockClientHost()` menyediakan host palsu (`mount`, `api`, `toast`) yang
merekam semua panggilan, sehingga `client.ts` bisa diuji di Node tanpa jsdom.

## 8. Typecheck plugin di CI

Plugin bukan workspace, jadi `npm run typecheck` menambahkan langkah khusus:

```bash
npm run typecheck:plugins   # tsc -p plugins/tsconfig.json
```

`plugins/tsconfig.json` memakai `moduleResolution: "bundler"` + lib DOM, sehingga **semua**
`plugins/**/*.ts` (server maupun client) ikut diperiksa terhadap tipe SDK yang sebenarnya.

## 9. Batasan yang tidak berubah

SDK tidak melonggarkan apa pun: tidak ada akses `fs`/`net`/`process` di sandbox, semua akses data
tetap lewat RPC ber-izin, plugin komunitas tetap harus di-**Audit & Trust**, dan `trustedHash`
tetap membatalkan trust saat kode di disk berubah.

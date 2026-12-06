# Plugin System & Security Sandbox

DataPro Admin Panel mendukung ekstensi modular **1 folder per plugin** termasuk **Dynamic `.ts`/`.js` Plugin Loader** dengan isolasi keamanan berlapis (`pluginSecurityScanner.ts`, `pluginLoaderService.ts`, `SandboxedPluginHost.tsx`).

## Struktur Direktori Plugin (1 Folder = 1 Plugin)
```text
plugins/
  official/
    erd-pro-exporter/
      plugin.json
      server.ts
      client.ts
    music-player/
      plugin.json
      README.md
      tracks/
        *.mp3
  community/
    hello-db-stats/
      plugin.json
      server.ts
      client.ts
```

## Sumber Plugin
1. **Built-in (`builtin`)**: Ekstensi inti bawaan (`sql-formatter`, `schema-inspector`, `query-audit-logger`, `nosql-bridge`). Dapat diaktifkan/dinonaktifkan.
2. **Disk Plugins (`official` & `community`)**: Setiap subfolder di `plugins/official/<id>/` atau `plugins/community/<id>/` yang berisi `plugin.json` (atau `manifest.json`) otomatis dipindai saat server membaca daftar plugin.
3. **Custom Registry (`custom`)**: Didaftarkan langsung lewat formulir UI atau tombol **Impor JSON** di halaman **Plugins**, disimpan di `storage/plugins.json`.

> **Sejak `v0.30.0`**: penulisan plugin memakai kontrak bertipe dari **`@datapro/plugin-sdk`** dan
> primitif UI dari **`@datapro/ui`**. Panduan lengkapnya: [`PLUGIN_SDK.md`](./PLUGIN_SDK.md).

## Dynamic `.ts`/`.js` Plugin & Perlindungan Anti-Malware
Plugin folder dapat menyertakan kode TypeScript/JavaScript (`entry.server` dan `entry.client`) dengan 5 lapis pengaman:
1. **Path & Symlink Containment**: `resolveSafePluginEntryPath` memverifikasi `fs.realpathSync` dan menolak segala symlink/path traversal keluar dari folder plugin (`../`).
2. **Static Security Scanner (`pluginSecurityScanner.ts`)**: Memblokir pola berbahaya sebelum kompilasi (`child_process`, `node:fs`, `node:net`, `node:http`, `process.env`, `eval`, `new Function`, `WebAssembly`, `document.cookie`, `localStorage`, `window.parent`, `fetch` eksternal, dll.).
3. **Zero-Trust & SHA-256 Integrity Hash (`trustedHash`)**: Plugin komunitas yang memiliki kode `.ts`/`.js` tidak dapat dijalankan sampai pengguna meninjau izin & menyetujui lewat **Audit & Trust** (`POST /api/v1/plugins/:id/trust`). Jika file berubah di disk, `trustedHash` otomatis tidak cocok dan plugin kembali terkunci sampai di-audit ulang.
4. **Isolated Worker + `node:vm` Backend Sandbox (`pluginLoaderService.ts`)**: `entry.server` dikompilasi oleh `esbuild` (import eksternal/node diblokir; hanya `@datapro/plugin-sdk` & `@datapro/ui` yang diizinkan dan ikut di-bundle) lalu dijalankan di dalam Node `worker_threads` + `vm.createContext` (`codeGeneration: { strings: false, wasm: false }`) dengan batas timeout eksekusi **2 detik**. Akses database/storage hanya melewati RPC host yang dibatasi `permissions` manifest (`metadata:read`, `query:execute`, `storage:plugin`, `monitoring:write`).
5. **Isolated `<iframe sandbox="allow-scripts">` Frontend Host (`SandboxedPluginHost.tsx`)**: `entry.client` dikompilasi ke JS tunggal dan dimuat di `<iframe sandbox="allow-scripts">` (tanpa `allow-same-origin`) dengan CSP ketat (`default-src 'none'`) dan komunikasi RPC `postMessage` terverifikasi ke `/api/v1/plugins/runtime/:id/*`.

## Official Widget Plugin: Floating Music Player (`music-player`)
- Lokasi folder plugin: `plugins/official/music-player/`
- Manifest: `plugins/official/music-player/plugin.json` (`widget: "floating-music-player"`).
- Folder MP3 manual: `plugins/official/music-player/tracks/*.mp3`.
- **Format Audio**: Hanya menerima **`.mp3`** (file `.wav` ditolak secara eksplisit — konversikan `.wav` ke `.mp3` terlebih dahulu; media audio/video seperti `*.mp3`, `*.mp4`, `*.wav`, dll. otomatis diabaikan oleh `.gitignore`).
- Menampilkan ikon musik mengambang di semua halaman DataPro beserta popup window yang dapat digeser (`@dnd-kit/core`), audio engine `howler`, metadata/cover art ID3 via `music-metadata`, serta pemulihan otomatis saat refresh.

## Skema Manifest (`plugin.json`)
```json
{
  "id": "hello-db-stats",
  "name": "DB Quick Stats (Sample .TS Plugin)",
  "version": "1.0.0",
  "description": "Plugin komunitas TypeScript dengan Worker/VM & iframe sandbox.",
  "permissions": ["metadata:read", "storage:plugin", "monitoring:write", "ui:panel"],
  "compatible": true,
  "enabled": false,
  "entry": {
    "server": "server.ts",
    "client": "client.ts"
  }
}
```

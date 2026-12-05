# Plugin System

DataPro Admin Panel mendukung ekstensi modular **1 folder per plugin** yang dikelola oleh `pluginService.ts` dan halaman **Plugins**.

## Struktur Direktori Plugin (1 Folder = 1 Plugin)
```text
plugins/
  official/
    erd-pro-exporter/
      plugin.json
    music-player/
      plugin.json
      README.md
      tracks/
        *.mp3
  community/
    <plugin-id>/
      plugin.json
```

## Sumber Plugin
1. **Built-in (`builtin`)**: Ekstensi inti bawaan (`sql-formatter`, `schema-inspector`, `query-audit-logger`, `nosql-bridge`). Dapat diaktifkan/dinonaktifkan.
2. **Disk Plugins (`official` & `community`)**: Setiap subfolder di `plugins/official/<id>/` atau `plugins/community/<id>/` yang berisi `plugin.json` (atau `manifest.json`) otomatis dipindai saat server membaca daftar plugin.
3. **Custom Registry (`custom`)**: Didaftarkan langsung lewat formulir UI atau tombol **Impor JSON** di halaman **Plugins**, disimpan di `storage/plugins.json`.

## Official Widget Plugin: Floating Music Player (`music-player`)
- Lokasi folder plugin: `plugins/official/music-player/`
- Manifest: `plugins/official/music-player/plugin.json` (`widget: "floating-music-player"`).
- Folder MP3 manual: `plugins/official/music-player/tracks/*.mp3`.
- Menampilkan ikon musik mengambang di semua halaman DataPro beserta popup window yang dapat digeser (*draggable*), ditutup tanpa menghentikan lagu, kontrol Play/Pause, Next/Prev, Shuffle, Repeat, Volume, Playlist, serta pemulihan posisi & status pemutaran otomatis saat halaman di-refresh.

## Skema Manifest (`plugin.json`)
```json
{
  "id": "erd-pro-exporter",
  "name": "ERD & Schema Visualizer",
  "version": "1.1.0",
  "description": "Menyediakan rendering relasi FK dan inspeksi struktur tabel lintas dialek SQL.",
  "permissions": ["metadata:read", "ui:structure-erd"],
  "compatible": true,
  "enabled": true
}
```

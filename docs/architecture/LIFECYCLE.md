# Lifecycle — Urutan Start/Stop Server

**Sejak:** `v0.31.0` · **Modul:** `packages/core/src/lifecycle/` (`@datapro/core`)

## 1. Masalah yang diselesaikan (bug nyata)

Sebelum `v0.31.0`, `apps/server/src/index.ts` **tidak memasang handler `SIGINT`/`SIGTERM`** sama
sekali. Akibatnya, saat server dihentikan (Ctrl+C, `docker stop`, restart layanan):

- interval scheduler backup tetap terdaftar (dan `onClose` tidak pernah dipanggil karena proses
  langsung mati),
- tunnel SSH yang dibuka untuk koneksi tidak ditutup, sehingga port lokal di host bisa tertinggal,
- handle adapter (SQLite) tidak di-disconnect — file bisa tertahan lock pada Windows.

Sekarang: satu `LifecycleManager` mengatur urutan, dan `index.ts` menangani sinyal.

## 2. API

```ts
import { LifecycleManager } from '@datapro/core'

const lifecycle = new LifecycleManager({
  log: (level, message) => app.log[level](message),
  defaultTimeoutMs: 5_000,
})

const off = lifecycle.onStart('backup-scheduler', () => { /* buat interval */ })
lifecycle.onStop('backup-scheduler', () => { /* clearInterval */ })
lifecycle.onStop('ssh-tunnels', async () => sshTunnelService.closeAll())
lifecycle.onStop('database-connections', async () => connectionService.disconnectAll(config))

await lifecycle.start()
const report = await lifecycle.stop()
// { ok, ran: ['database-connections','ssh-tunnels','backup-scheduler'], failures, skipped, durationMs }
```

Aturan perilaku:

| Aturan | Alasannya |
| --- | --- |
| `stop()` berjalan **LIFO** (kebalikan urutan pendaftaran) | sumber daya dilepas terbalik dari urutan pembuatannya |
| satu langkah gagal **tidak** menghentikan sisanya (`continueOnError: true` default) | tunnel yang gagal ditutup tidak boleh menghalangi pemutusan koneksi DB |
| `continueOnError: false` → sisa langkah masuk `skipped` | untuk langkah yang wajib berurutan |
| setiap langkah punya `timeoutMs` (default 5 dtk) | satu promise yang menggantung tidak boleh menahan shutdown |
| `start()`/`stop()` idempoten | dipanggil dari sinyal **dan** hook `onClose` tanpa dobel |
| nama langkah unik; `onStart/onStop` mengembalikan fungsi `unsubscribe` | aman untuk test & plugin internal |

`state` bergerak: `idle → starting → started → stopping → stopped`.

## 3. Urutan nyata di server

`apps/server/src/bootstrap/app.ts`:

```ts
lifecycle.onStart('backup-scheduler', …)          // interval 60 dtk, .unref()
lifecycle.onStop('backup-scheduler', …)           // clearInterval
lifecycle.onStop('ssh-tunnels', …)                // sshTunnelService.closeAll()
lifecycle.onStop('database-connections', …)       // connectionService.disconnectAll(config)
void lifecycle.start()
app.addHook('onClose', async () => { await lifecycle.stop() })
```

`apps/server/src/index.ts` menangani sinyal:

```ts
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
```

Dengan pengaman: sinyal kedua tidak memicu shutdown paralel, dan bila penutupan melewati
**10 detik**, proses dipaksa keluar (`exit 1`) disertai log error.

## 4. Bukti dari uji nyata

Menghentikan server hasil build dengan `kill -TERM`:

```text
Menerima SIGTERM, menutup server…
lifecycle stop: 1 koneksi database diputus.
lifecycle stop: database-connections selesai.
lifecycle stop: ssh-tunnels selesai.
lifecycle stop: backup-scheduler selesai.
Server berhenti dengan bersih.
```

Perhatikan urutannya: koneksi database lebih dulu, scheduler terakhir — LIFO sesuai pendaftaran
(scheduler didaftarkan pertama saat start, jadi dilepas terakhir saat stop).

## 5. Test

`packages/core/src/lifecycle/lifecycle.test.ts` (8 test, tanpa jaringan/timer nyata):

- urutan start sesuai pendaftaran; urutan stop LIFO;
- langkah gagal dicatat di `failures`, langkah lain tetap jalan;
- `continueOnError: false` menandai sisa langkah sebagai `skipped`;
- `timeoutMs` menghasilkan galat *"melewati batas waktu"*;
- start/stop idempoten; pendaftaran nama ganda ditolak; `unsubscribe` melepas langkah.

## 6. Batas

`LifecycleManager` tidak tahu apa pun soal database, SSH, atau Fastify — ia hanya menjalankan fungsi
berurutan dengan timeout. Semua pengetahuan domain tetap di service pemanggil.

# Panduan Pasang Cepat (Quickstart)

Panduan ini untuk pengguna baru. Ringkasnya ada satu perintah: **`npm start`**.

```bash
git clone https://github.com/reyhanitsme/datapro-admin-panel.git
cd datapro-admin-panel
npm start
```

`npm start` melakukan lima hal berturut-turut (`scripts/start.mjs`):

| # | Langkah | Dilewati bila |
| --- | --- | --- |
| 1 | Periksa versi Node | — (gagal dengan pesan jelas bila `< 20.19.0`) |
| 2 | `npm install` | `node_modules` sudah ada dan lebih baru dari `package-lock.json` |
| 3 | Wizard penyiapan | `datapro.config.json` sudah ada |
| 4 | `npm run build` | `apps/server/dist` + `apps/web/dist` ada dan lebih baru dari sumber |
| 5 | Jalankan server | — |

Setelah selesai: buka **<http://127.0.0.1:8080>**. UI dan API dilayani satu proses, satu port.

---

## Per platform

### Termux (Android)

```bash
pkg update && pkg install nodejs-lts git
git clone https://github.com/reyhanitsme/datapro-admin-panel.git
cd datapro-admin-panel
npm start
```

Catatan Termux:

- Pakai `nodejs-lts` (Node 20/22). Hindari `nodejs-current` bila tidak perlu.
- Bila `npm install` kehabisan memori: `npm install --max-old-space-size=1024`.
- Akses dari HP lain di jaringan yang sama: jawab **y** pada pertanyaan akses LAN, lalu buka
  `http://<ip-hp>:8080`.

### Linux (Debian/Ubuntu)

```bash
sudo apt install -y git curl
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
git clone https://github.com/reyhanitsme/datapro-admin-panel.git && cd datapro-admin-panel
npm start
```

### macOS

```bash
brew install node@22 git
git clone https://github.com/reyhanitsme/datapro-admin-panel.git && cd datapro-admin-panel
npm start
```

### Windows (PowerShell)

```powershell
winget install OpenJS.NodeJS.LTS Git.Git
git clone https://github.com/reyhanitsme/datapro-admin-panel.git
cd datapro-admin-panel
npm start
```

Bila PowerShell menolak `npm` karena execution policy:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

### Docker

```bash
docker compose up --build
# atau tanpa compose
docker build -t datapro . && docker run --rm -p 8080:8080 -v datapro-storage:/app/storage datapro
```

Konfigurasi dibuat otomatis di dalam container (volume `datapro-config`) memakai
`DATAPRO_HOST=0.0.0.0`, `DATAPRO_PORT=8080`, dan `DATAPRO_ADMIN_PASSWORD` bila diisi.

---

## Wizard: contoh sesi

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
```

Hasilnya `datapro.config.json` (mode `600`):

```json
{
  "auth": {
    "blowfishSecret": "<64 hex>",
    "username": "root",
    "password": "rahasia123",
    "encryptedPassword": false,
    "allowNoPassword": false,
    "sessionTtlSeconds": 43200
  },
  "server": { "host": "127.0.0.1", "port": 8080 },
  "storage": { "dir": "./storage" }
}
```

Keputusan penting yang diambil wizard:

- **Akses LAN = tidak** → `server.host = 127.0.0.1` (hanya komputer ini).
- **Akses LAN = ya** → `server.host = 0.0.0.0` + peringatan agar password diaktifkan.
- **Ada password** → `allowNoPassword = false`, sehingga login kosong ditolak.
- **Password kosong** → `allowNoPassword = true` (mode lokal tanpa login).

## Setup tanpa pertanyaan (CI / Docker)

```bash
node scripts/setup.mjs --yes \
  --host 0.0.0.0 --port 8080 \
  --username admin --password "$DATAPRO_ADMIN_PASSWORD"

# atau lewat npm
npm start -- --yes --port 9090 --username admin --password 'rahasia123'
```

| Opsi | Arti |
| --- | --- |
| `-y`, `--yes` | Non-interaktif |
| `--force`, `--reset` | Timpa konfigurasi lama |
| `--port`, `--host` | Alamat server |
| `-u`, `--username`, `-p`, `--password` | Akun admin |
| `--no-password` | Paksa mode tanpa password |
| `--storage`, `--config` | Folder data, lokasi config |

## Sesudah terpasang

| Kebutuhan | Perintah |
| --- | --- |
| Jalankan hasil build tanpa mode dev | `npm run build` sekali, lalu `npm run start:prod` (= `node apps/server/dist/index.js`) |
| Hanya butuh server, lewati install & build | `npm start -- --no-install --no-build` |
| Pengembangan dengan HMR | `npm run dev` (UI `:5173`, API `:8080`) |
| Ubah password admin | `npm run generate:password` |
| Secret baru | `npm run generate:secret` |
| Bersihkan sisa berkas lama | `npm run cleanup:dry` lalu `npm run cleanup` |
| Jalankan test | `npm test` |
| Log lebih detail (aset statis, langkah lifecycle) | `LOG_LEVEL=debug npm start` |
| Log untuk dibaca mesin (Docker, systemd) | `LOG_FORMAT=json npm start` |

Data pengguna ada di `storage/`; konfigurasi di `datapro.config.json`. Keduanya tidak tersentuh saat upgrade
(`git pull && npm start`).

# Environment & Package List (`pkg`, `apt`, `brew`, `winget`, Docker)

DataPro Admin Panel menggunakan driver JavaScript/WASM murni (`sql.js`, `mysql2`, `pg`, `mongodb`, `ioredis`) sehingga **tidak membutuhkan native C++ compiler (`node-gyp`)** hanya untuk menjalankan aplikasi web & server API.

Namun, jika Anda ingin menjalankan **database server lokal** atau **CLI tools** di perangkat Anda (termasuk Android Termux, Linux, macOS, dan Windows), berikut daftar environment & paket yang direkomendasikan.

---

## 1. Kebutuhan Minimum Runtime

| Komponen | Versi Minimum | Rekomendasi |
|---|---|---|
| **Node.js** | `>= 20.19.0` | **Node.js 22 LTS** |
| **npm** | `>= 10.0.0` | `npm 10+` |
| **Git** | `>= 2.30` | Terbaru |

---

## 2. Android (Termux — `pkg`)

Jalankan di aplikasi **Termux** (direkomendasikan versi F-Droid / GitHub):

```bash
# Update repository & paket dasar
pkg update && pkg upgrade -y

# Runtime wajib (DataPro Web & API Server)
pkg install -y nodejs-lts git

# Opsional: Database Server & CLI lokal di Android/Termux
pkg install -y mariadb postgresql redis sqlite
```

> **Catatan Termux:**
> - Untuk **MariaDB lokal di Termux**, jalankan dengan TCP aktif agar DataPro bisa terhubung via `127.0.0.1:3306`:
>   ```bash
>   mariadb-install-db
>   mariadbd --bind-address=127.0.0.1 --port=3306 &
>   ```
> - Untuk **PostgreSQL di Termux**:
>   ```bash
>   mkdir -p $PREFIX/var/lib/postgresql
>   initdb $PREFIX/var/lib/postgresql
>   pg_ctl -D $PREFIX/var/lib/postgresql start
>   ```
> - Untuk **Redis di Termux**:
>   ```bash
>   redis-server --daemonize yes
>   ```
> - MongoDB binary resmi ARM64 Android tidak tersedia di repo default Termux; gunakan MongoDB Atlas (`mongodb+srv://...`) atau Linux proot/server lain.

---

## 3. Ubuntu / Debian (`apt`)

```bash
sudo apt update && sudo apt upgrade -y

# Runtime dasar
sudo apt install -y curl git ca-certificates

# Node.js 22 LTS (via NodeSource)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# Opsional: CLI tools & lokal SQLite
sudo apt install -y sqlite3 mysql-client postgresql-client redis-tools

# Opsional: Database Server lokal (jika ingin host DB di mesin yang sama)
sudo apt install -y mariadb-server postgresql redis-server
```

---

## 4. Fedora / RHEL (`dnf`) & Arch Linux (`pacman`)

### Fedora / RHEL (`dnf`)
```bash
sudo dnf install -y nodejs npm git sqlite mariadb mariadb-server postgresql postgresql-server redis
```

### Arch Linux (`pacman`)
```bash
sudo pacman -Syu --noconfirm nodejs npm git sqlite mariadb postgresql redis
```

---

## 5. macOS (`brew`)

```bash
# Runtime wajib
brew install node@22 git

# Opsional: Database lokal & CLI
brew install sqlite mysql mariadb postgresql@16 redis
brew tap mongodb/brew && brew install mongodb-community
```

---

## 6. Windows (`winget` / WSL2)

```powershell
# Runtime wajib
winget install OpenJS.NodeJS.LTS
winget install Git.Git

# Opsional: Database lokal / GUI tools
winget install PostgreSQL.PostgreSQL
winget install MariaDB.Server
winget install MongoDB.Server
```

*(Untuk Redis di Windows disarankan menjalankan via **WSL2 Ubuntu** dengan `sudo apt install redis-server` atau Docker.)*

---

## 7. Docker Compose (Semua DB untuk Testing Lokal)

Jika Docker terpasang, Anda bisa menyalakan seluruh engine sekaligus (PostgreSQL `5432`, MySQL `3306`, MariaDB `3307`, MongoDB `27017`, Redis `6379`):

```yaml
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: secret
      POSTGRES_DB: datapro
    ports: ["5432:5432"]

  mysql:
    image: mysql:8.4
    environment:
      MYSQL_ROOT_PASSWORD: secret
      MYSQL_DATABASE: datapro
    ports: ["3306:3306"]

  mariadb:
    image: mariadb:11
    environment:
      MARIADB_ROOT_PASSWORD: secret
      MARIADB_DATABASE: datapro
    ports: ["3307:3306"]

  mongodb:
    image: mongo:7
    ports: ["27017:27017"]

  redis:
    image: redis:7
    ports: ["6379:6379"]
```

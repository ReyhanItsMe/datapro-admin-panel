#!/usr/bin/env bash
# Dipertahankan untuk kompatibilitas. Alur baru ada di `npm start`.
# Skrip ini hanya meneruskan argumen ke scripts/start.mjs.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

exec node scripts/start.mjs --no-install "$@"

#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "[DataPro] Building packages, web client, and API server..."
npm run build

echo "[DataPro] Starting DataPro Admin Panel on http://127.0.0.1:8080 ..."
exec npm run start --workspace=@datapro/server

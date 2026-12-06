#!/usr/bin/env bash
# Pembersih sisa berkas tahap lama — menyamakan repo dengan struktur v0.32.0.
#
# Pemakaian (Termux / Linux / macOS):
#   bash scripts/cleanup-legacy.sh             # hapus
#   bash scripts/cleanup-legacy.sh --dry-run   # lihat saja, tidak menghapus
#
# Aman dijalankan berkali-kali (idempoten): entri yang sudah tidak ada dilewati.
# Tidak menyentuh: node_modules, dist, .git, kode sumber aktif, isi storage.
set -uo pipefail

cd "$(dirname "$0")/.." || exit 1

DRY_RUN=0
[ "${1:-}" = "--dry-run" ] && DRY_RUN=1

removed=0
skipped=0

hapus() {
  local path="$1"
  if [ ! -e "$path" ]; then
    skipped=$((skipped + 1))
    return
  fi
  if [ "$DRY_RUN" -eq 1 ]; then
    echo "  [dry-run] $path"
  else
    rm -rf -- "$path"
    echo "  hapus   $path"
  fi
  removed=$((removed + 1))
}

echo
echo "== 1. Folder kosong lama di packages/core/src (dihapus sejak v0.32.0) =="
for d in connection-manager event-system metadata-engine permission-engine plugin-engine; do
  hapus "packages/core/src/$d"
done

echo
echo "== 2. Folder placeholder (hanya berisi .gitkeep) =="
for d in \
  packages/import-export/src/exporters \
  packages/import-export/src/importers \
  packages/security/src/authorization \
  packages/shared/src/types \
  packages/ui/src/components \
  tests/fixtures \
  tests/mocks ; do
  hapus "$d"
done

echo
echo "== 3. Berkas web warisan (tidak dirujuk kode v0.32.0) =="
hapus "apps/web/src/pages/home/ViteSetupPage.tsx"
hapus "apps/web/src/styles/App.css"
hapus "apps/web/src/assets/hero.png"
hapus "apps/web/src/features/database-explorer"
hapus "apps/web/src/features/document-viewer"
[ -d "apps/web/src/pages/home" ] && [ -z "$(ls -A apps/web/src/pages/home 2>/dev/null)" ] && hapus "apps/web/src/pages/home"

echo
echo "== 4. Duplikat scaffolding Vite di root (apps/web sudah punya) =="
if [ -f apps/web/index.html ] && [ -f apps/web/vite.config.ts ]; then
  for p in index.html vite.config.ts vite.config.js tsconfig.app.json tsconfig.node.json public; do
    hapus "$p"
  done
else
  echo "  dilewati: apps/web/index.html atau vite.config.ts tidak ditemukan (periksa manual)"
fi

echo
echo "== 5. Manifest plugin ganda (versi folder dipakai loader) =="
for f in plugins/official/*.json plugins/community/*.json; do
  [ -e "$f" ] || continue
  base="${f%.json}"
  [ -f "$base/plugin.json" ] && hapus "$f"
done

echo
echo "== 6. .gitkeep basi (folder sudah berisi berkas atau subfolder) =="
while IFS= read -r f; do
  d=$(dirname "$f")
  lain=$(ls -A "$d" 2>/dev/null | grep -vx '.gitkeep' | head -1)
  [ -n "$lain" ] && hapus "$f"
done < <(find . -name .gitkeep -not -path './node_modules/*' -not -path './storage/*' -not -path './.git/*')

echo
if [ "$DRY_RUN" -eq 1 ]; then
  echo "Selesai (dry-run): $removed entri akan dihapus, $skipped sudah bersih."
else
  echo "Selesai: $removed entri dihapus, $skipped sudah bersih."
  echo
  echo "Verifikasi:"
  echo "  git status --short"
  echo "  npm run build && npm run typecheck && npm run lint && npm test"
fi
echo

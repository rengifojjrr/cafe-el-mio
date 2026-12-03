#!/usr/bin/env bash
# Empaqueta el proyecto para entregar: fuentes, recursos locales, semilla, migraciones, pruebas, docs y las
# capturas de referencia. Sin dependencias instaladas, builds, bases locales ni resultados de pruebas.
#   bash scripts/package-zip.sh [destino.zip]
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$(realpath -m "${1:-../tobacco-national-company-web.zip}")"
NAME="tobacco-national-company-web"
rm -f "$OUT"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/$NAME"
tar -cf - \
  --exclude='./node_modules' --exclude='./.next*' --exclude='./test-results' --exclude='./visual-report' --exclude='./playwright-report' \
  --exclude='./data/*.sqlite*' --exclude='./data/inbox*' --exclude='./data/e2e-inbox' --exclude='./data/visual-inbox' \
  --exclude='./tsconfig.tsbuildinfo' --exclude='./design-reference/stitch_tobacco_national_company_web.zip' \
  --exclude='./.env' --exclude='./.env.local' --exclude='./.env.*.local' \
  . | tar -xf - -C "$TMP/$NAME"
(cd "$TMP" && zip -qr -X "$OUT.tmp" "$NAME")
mv "$OUT.tmp" "$OUT"
echo "$OUT"

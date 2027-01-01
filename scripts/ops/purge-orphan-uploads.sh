#!/usr/bin/env bash
# Detecta y opcionalmente purga archivos huérfanos en UPLOAD_DIR/evidencia sin referencia en BD (PCG-07)
set -euo pipefail

UPLOAD_DIR="${UPLOAD_DIR:-/var/lib/sgrai/uploads}"
EVIDENCIA_DIR="${UPLOAD_DIR}/evidencia"
PG_HOST="${PGHOST:-127.0.0.1}"
PG_PORT="${PGPORT:-5432}"
PG_USER="${POSTGRES_MAINTENANCE_USER:-${PGUSER:-sgrai_maintenance}}"
PG_DB="${POSTGRES_DB:-${PGDATABASE:-sgrai}}"
APPLY="false"

if [[ "${1:-}" == "--apply" ]]; then
  APPLY="true"
fi

if [[ ! -d "${EVIDENCIA_DIR}" ]]; then
  echo "Directorio ${EVIDENCIA_DIR} no existe. Nada que revisar."
  exit 0
fi

REFERENCED_FILE="$(mktemp /tmp/sgrai_refs_XXXXXX)"
trap 'rm -f "${REFERENCED_FILE}"' EXIT

psql -h "${PG_HOST}" -p "${PG_PORT}" -U "${PG_USER}" -d "${PG_DB}" \
  -tAc "SELECT regexp_replace(url, '^.*/', '') FROM adjunto;" | sort -u > "${REFERENCED_FILE}"

ORPHANS=0
while IFS= read -r -d '' filepath; do
  fname="$(basename "${filepath}")"
  if ! grep -Fxq "${fname}" "${REFERENCED_FILE}"; then
    ORPHANS=$((ORPHANS + 1))
    if [[ "${APPLY}" == "true" ]]; then
      rm -f "${filepath}"
      echo "[PURGADO] ${filepath}"
    else
      echo "[DRY-RUN HUÉRFANO] ${filepath}"
    fi
  fi
done < <(find "${EVIDENCIA_DIR}" -maxdepth 1 -type f -mtime +1 -print0)

echo "Total archivos huérfanos (>24h): ${ORPHANS} (modo apply=${APPLY})."

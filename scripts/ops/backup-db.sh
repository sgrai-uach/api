#!/usr/bin/env bash
# Script nativo de respaldo integral cifrado (BD + globales + uploads + config/rutinas) (PCG-06)
# Opera directamente contra PostgreSQL y el sistema de archivos del servidor (sin Docker).
set -euo pipefail

BACKUP_BASE_DIR="${BACKUP_DIR:-/var/backups/sgrai}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
PG_HOST="${PGHOST:-127.0.0.1}"
PG_PORT="${PGPORT:-5432}"
PG_USER="${POSTGRES_BACKUP_USER:-${PGUSER:-postgres}}"
PG_DB="${POSTGRES_DB:-${PGDATABASE:-sgrai}}"
UPLOAD_DIR="${UPLOAD_DIR:-/var/lib/sgrai/uploads}"
CONFIG_ROOT="${SGRAI_CONFIG_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
REQUIRE_GPG_ENCRYPTION="${REQUIRE_GPG_ENCRYPTION:-true}"
INCLUDE_ENV_ENCRYPTED="${INCLUDE_ENV_ENCRYPTED:-false}"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
START_EPOCH="$(date +%s)"
BUNDLE_DIR="${BACKUP_BASE_DIR}/sgrai_backup_${TIMESTAMP}"
TMP_PARTIAL=""

cleanup() {
  local exit_code=$?
  if [[ -n "${TMP_PARTIAL}" && -f "${TMP_PARTIAL}" ]]; then
    rm -f "${TMP_PARTIAL}"
  fi
  if [[ ${exit_code} -ne 0 && -d "${BUNDLE_DIR}" ]]; then
    rm -rf "${BUNDLE_DIR}"
  fi
}
trap cleanup EXIT

if [[ "${REQUIRE_GPG_ENCRYPTION}" == "true" && -z "${BACKUP_GPG_RECIPIENT:-}" ]]; then
  echo "ERROR: BACKUP_GPG_RECIPIENT es obligatorio cuando REQUIRE_GPG_ENCRYPTION=true." >&2
  exit 1
fi

mkdir -p "${BACKUP_BASE_DIR}"
chmod 700 "${BACKUP_BASE_DIR}"
mkdir -p "${BUNDLE_DIR}"
chmod 700 "${BUNDLE_DIR}"

encrypt_stream() {
  local target_file="$1"
  TMP_PARTIAL="${target_file}.tmp"
  if [[ -n "${BACKUP_GPG_RECIPIENT:-}" ]]; then
    gpg --batch --yes --trust-model always --recipient "${BACKUP_GPG_RECIPIENT}" --encrypt --output "${TMP_PARTIAL}"
  else
    cat > "${TMP_PARTIAL}"
  fi
  mv "${TMP_PARTIAL}" "${target_file}"
  chmod 600 "${target_file}"
  TMP_PARTIAL=""
}

EXT_SUFFIX=""
if [[ -n "${BACKUP_GPG_RECIPIENT:-}" ]]; then
  EXT_SUFFIX=".gpg"
fi

echo "[$(date -u +%FT%TZ)] 1/4 Respaldando base de datos PostgreSQL (${PG_DB})..."
DB_OUT="${BUNDLE_DIR}/db.dump${EXT_SUFFIX}"
pg_dump \
  -h "${PG_HOST}" \
  -p "${PG_PORT}" \
  -U "${PG_USER}" \
  -d "${PG_DB}" \
  --format=custom \
  --compress=9 \
  --no-owner \
  --no-acl | encrypt_stream "${DB_OUT}"

echo "[$(date -u +%FT%TZ)] 2/4 Respaldando roles/globales PostgreSQL..."
GLOBALS_OUT="${BUNDLE_DIR}/globals.sql${EXT_SUFFIX}"
if pg_dumpall -h "${PG_HOST}" -p "${PG_PORT}" -U "${PG_USER}" --globals-only 2>/dev/null | encrypt_stream "${GLOBALS_OUT}"; then
  :
else
  echo "ADVERTENCIA: No se pudieron exportar globales (requiere rol con privilegio pg_read_all_settings/rol)." >&2
  rm -f "${GLOBALS_OUT}"
fi

echo "[$(date -u +%FT%TZ)] 3/4 Respaldando archivos privados (UPLOAD_DIR=${UPLOAD_DIR})..."
UPLOADS_OUT="${BUNDLE_DIR}/uploads.tar.gz${EXT_SUFFIX}"
if [[ -d "${UPLOAD_DIR}" ]]; then
  tar -C "${UPLOAD_DIR}" -czf - . | encrypt_stream "${UPLOADS_OUT}"
else
  echo "ADVERTENCIA: UPLOAD_DIR (${UPLOAD_DIR}) no existe; creando archivo vacío." >&2
  tar -czf - --files-from /dev/null | encrypt_stream "${UPLOADS_OUT}"
fi

echo "[$(date -u +%FT%TZ)] 4/4 Respaldando rutinas operativas y configuración..."
CONFIG_OUT="${BUNDLE_DIR}/config-manifest.tar.gz${EXT_SUFFIX}"
TAR_ITEMS=()
[[ -d "${CONFIG_ROOT}/scripts/ops" ]] && TAR_ITEMS+=("scripts/ops")
[[ -d "${CONFIG_ROOT}/scripts/db" ]] && TAR_ITEMS+=("scripts/db")
[[ -f "${CONFIG_ROOT}/package.json" ]] && TAR_ITEMS+=("package.json")
if [[ "${INCLUDE_ENV_ENCRYPTED}" == "true" && -n "${BACKUP_GPG_RECIPIENT:-}" && -f "${CONFIG_ROOT}/.env" ]]; then
  TAR_ITEMS+=(".env")
fi
if [[ ${#TAR_ITEMS[@]} -gt 0 ]]; then
  tar -C "${CONFIG_ROOT}" -czf - "${TAR_ITEMS[@]}" | encrypt_stream "${CONFIG_OUT}"
fi

(
  cd "${BUNDLE_DIR}"
  sha256sum ./* > SHA256SUMS
  chmod 600 SHA256SUMS
)

END_EPOCH="$(date +%s)"
DURATION_SEC=$((END_EPOCH - START_EPOCH))

cat > "${BUNDLE_DIR}/MANIFEST.txt" <<EOF
timestamp=${TIMESTAMP}
database=${PG_DB}
encrypted=${REQUIRE_GPG_ENCRYPTION}
duration_seconds=${DURATION_SEC}
EOF
chmod 600 "${BUNDLE_DIR}/MANIFEST.txt"

if [[ -n "${BACKUP_OFFSITE_TARGET:-}" ]]; then
  echo "[$(date -u +%FT%TZ)] Replicando respaldo fuera de sitio..."
  rsync -az "${BUNDLE_DIR}" "${BACKUP_OFFSITE_TARGET}/"
fi

# Rotación automática de paquetes antiguos
find "${BACKUP_BASE_DIR}" -maxdepth 1 -type d -name "sgrai_backup_*" -mtime +"${RETENTION_DAYS}" -exec rm -rf {} +

echo "[$(date -u +%FT%TZ)] Respaldo integral completado en ${DURATION_SEC}s: ${BUNDLE_DIR}"

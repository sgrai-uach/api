#!/usr/bin/env bash
# Script de respaldo lógico cifrado y rotación para PostgreSQL (PCG-06)
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/sgrai}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
CONTAINER_NAME="${POSTGRES_CONTAINER:-grupo1_postgres}"
PG_USER="${POSTGRES_USER:-postgres}"
PG_DB="${POSTGRES_DB:-sgrai}"
REQUIRE_GPG_ENCRYPTION="${REQUIRE_GPG_ENCRYPTION:-true}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/sgrai_${PG_DB}_${TIMESTAMP}.dump"

if [[ "${REQUIRE_GPG_ENCRYPTION}" == "true" && -z "${BACKUP_GPG_RECIPIENT:-}" ]]; then
  echo "ERROR: BACKUP_GPG_RECIPIENT es obligatorio cuando REQUIRE_GPG_ENCRYPTION=true." >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

echo "[$(date -u +%FT%TZ)] Iniciando respaldo de ${PG_DB}..."
docker exec -i "${CONTAINER_NAME}" pg_dump \
  -U "${PG_USER}" \
  -d "${PG_DB}" \
  --format=custom \
  --compress=9 \
  --no-owner \
  --no-acl > "${OUT_FILE}"

chmod 600 "${OUT_FILE}"

if [[ -n "${BACKUP_GPG_RECIPIENT:-}" ]]; then
  gpg --batch --yes --trust-model always --recipient "${BACKUP_GPG_RECIPIENT}" --encrypt "${OUT_FILE}"
  rm -f "${OUT_FILE}"
  OUT_FILE="${OUT_FILE}.gpg"
  chmod 600 "${OUT_FILE}"
fi

sha256sum "${OUT_FILE}" > "${OUT_FILE}.sha256"
chmod 600 "${OUT_FILE}.sha256"

# Rotación automática de respaldos antiguos
find "${BACKUP_DIR}" -type f \( -name "sgrai_*.dump*" \) -mtime +"${RETENTION_DAYS}" -delete

echo "[$(date -u +%FT%TZ)] Respaldo completado: ${OUT_FILE}"

#!/usr/bin/env bash
# Script nativo de verificación de restauración aislada (BD + archivos + vínculos) (PCG-06 / PCG-09)
set -euo pipefail

BUNDLE_PATH="${1:-}"
if [[ -z "${BUNDLE_PATH}" ]]; then
  echo "Uso: $0 <directorio-sgrai_backup_... | ruta-al-archivo.dump[.gpg]>" >&2
  exit 1
fi

PG_HOST="${PGHOST:-127.0.0.1}"
PG_PORT="${PGPORT:-5432}"
PG_USER="${POSTGRES_USER:-${PGUSER:-postgres}}"
RTO_TARGET_SECONDS="${RTO_TARGET_SECONDS:-7200}"
MIN_EXPECTED_TABLES="${MIN_EXPECTED_TABLES:-41}"

START_EPOCH="$(date +%s)"
TMP_DB="sgrai_restore_verify_$(date +%s)_$$"
TMP_UPLOADS_DIR="$(mktemp -d /tmp/sgrai_verify_uploads_XXXXXX)"

cleanup() {
  psql -h "${PG_HOST}" -p "${PG_PORT}" -U "${PG_USER}" -d postgres \
    -c "DROP DATABASE IF EXISTS ${TMP_DB} WITH (FORCE);" >/dev/null 2>&1 || true
  if [[ -d "${TMP_UPLOADS_DIR}" ]]; then
    rm -rf "${TMP_UPLOADS_DIR}"
  fi
}
trap cleanup EXIT

DUMP_FILE=""
UPLOADS_ARCHIVE=""

if [[ -d "${BUNDLE_PATH}" ]]; then
  if [[ ! -f "${BUNDLE_PATH}/SHA256SUMS" ]]; then
    echo "ERROR: Falta archivo obligatorio SHA256SUMS en ${BUNDLE_PATH}." >&2
    exit 1
  fi
  (cd "${BUNDLE_PATH}" && sha256sum -c SHA256SUMS)

  if [[ -f "${BUNDLE_PATH}/db.dump.gpg" ]]; then
    DUMP_FILE="${BUNDLE_PATH}/db.dump.gpg"
  elif [[ -f "${BUNDLE_PATH}/db.dump" ]]; then
    DUMP_FILE="${BUNDLE_PATH}/db.dump"
  fi

  if [[ -f "${BUNDLE_PATH}/uploads.tar.gz.gpg" ]]; then
    UPLOADS_ARCHIVE="${BUNDLE_PATH}/uploads.tar.gz.gpg"
  elif [[ -f "${BUNDLE_PATH}/uploads.tar.gz" ]]; then
    UPLOADS_ARCHIVE="${BUNDLE_PATH}/uploads.tar.gz"
  fi
else
  if [[ ! -f "${BUNDLE_PATH}" ]]; then
    echo "ERROR: No existe el archivo ${BUNDLE_PATH}." >&2
    exit 1
  fi
  if [[ ! -f "${BUNDLE_PATH}.sha256" ]]; then
    echo "ERROR: Falta archivo obligatorio ${BUNDLE_PATH}.sha256." >&2
    exit 1
  fi
  sha256sum -c "${BUNDLE_PATH}.sha256"
  DUMP_FILE="${BUNDLE_PATH}"
fi

if [[ -z "${DUMP_FILE}" || ! -f "${DUMP_FILE}" ]]; then
  echo "ERROR: No se encontró archivo de respaldo de base de datos." >&2
  exit 1
fi

echo "[$(date -u +%FT%TZ)] Creando base de datos temporal aislada ${TMP_DB}..."
psql -h "${PG_HOST}" -p "${PG_PORT}" -U "${PG_USER}" -d postgres -v ON_ERROR_STOP=1 \
  -c "CREATE DATABASE ${TMP_DB};" >/dev/null
psql -h "${PG_HOST}" -p "${PG_PORT}" -U "${PG_USER}" -d "${TMP_DB}" -v ON_ERROR_STOP=1 \
  -c "CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pgcrypto;" >/dev/null

echo "[$(date -u +%FT%TZ)] Restaurando respaldo por streaming (pg_restore --exit-on-error)..."
if [[ "${DUMP_FILE}" == *.gpg ]]; then
  gpg --batch --yes --decrypt "${DUMP_FILE}" | pg_restore \
    -h "${PG_HOST}" -p "${PG_PORT}" -U "${PG_USER}" -d "${TMP_DB}" \
    --exit-on-error --no-owner --no-acl
else
  pg_restore \
    -h "${PG_HOST}" -p "${PG_PORT}" -U "${PG_USER}" -d "${TMP_DB}" \
    --exit-on-error --no-owner --no-acl "${DUMP_FILE}"
fi

TABLE_COUNT="$(psql -h "${PG_HOST}" -p "${PG_PORT}" -U "${PG_USER}" -d "${TMP_DB}" -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';")"
if [[ -z "${TABLE_COUNT}" || "${TABLE_COUNT}" -lt "${MIN_EXPECTED_TABLES}" ]]; then
  echo "ERROR: Conteo de tablas restauradas (${TABLE_COUNT:-0}) menor al mínimo esperado (${MIN_EXPECTED_TABLES})." >&2
  exit 1
fi

for tbl in usuario rol permiso incidente mision adjunto auditoria_seguridad; do
  EXISTS="$(psql -h "${PG_HOST}" -p "${PG_PORT}" -U "${PG_USER}" -d "${TMP_DB}" -tAc "SELECT to_regclass('public.${tbl}') IS NOT NULL;")"
  if [[ "${EXISTS}" != "t" ]]; then
    echo "ERROR: Tabla crítica faltante tras restauración: ${tbl}" >&2
    exit 1
  fi
done

if [[ -n "${UPLOADS_ARCHIVE}" ]]; then
  echo "[$(date -u +%FT%TZ)] Extrayendo respaldo de archivos y verificando vínculos BD <-> disco..."
  if [[ "${UPLOADS_ARCHIVE}" == *.gpg ]]; then
    gpg --batch --yes --decrypt "${UPLOADS_ARCHIVE}" | tar -C "${TMP_UPLOADS_DIR}" -xzf -
  else
    tar -C "${TMP_UPLOADS_DIR}" -xzf "${UPLOADS_ARCHIVE}"
  fi

  MISSING_FILES=0
  while IFS= read -r rel_url; do
    [[ -z "${rel_url}" ]] && continue
    rel_clean="${rel_url#/uploads/}"
    if [[ ! -f "${TMP_UPLOADS_DIR}/${rel_clean}" ]]; then
      echo "ERROR: Archivo referenciado en tabla adjunto no existe en respaldo: ${rel_url}" >&2
      MISSING_FILES=$((MISSING_FILES + 1))
    fi
  done < <(psql -h "${PG_HOST}" -p "${PG_PORT}" -U "${PG_USER}" -d "${TMP_DB}" -tAc "SELECT url FROM adjunto;")

  if [[ "${MISSING_FILES}" -gt 0 ]]; then
    echo "ERROR: Se detectaron ${MISSING_FILES} vínculo(s) roto(s) entre adjunto y archivos físicos." >&2
    exit 1
  fi
fi

END_EPOCH="$(date +%s)"
DURATION_SEC=$((END_EPOCH - START_EPOCH))

if [[ "${DURATION_SEC}" -gt "${RTO_TARGET_SECONDS}" ]]; then
  echo "ADVERTENCIA: Duración (${DURATION_SEC}s) superó el objetivo RTO (${RTO_TARGET_SECONDS}s)." >&2
  exit 1
fi

echo "[$(date -u +%FT%TZ)] Restauración verificada OK. Tablas: ${TABLE_COUNT}. Vínculos adjuntos: OK. Duración: ${DURATION_SEC}s (RTO objetivo: ${RTO_TARGET_SECONDS}s)."

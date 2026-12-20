#!/usr/bin/env bash
# Script de verificación automática de restauración en contenedor temporal (PCG-09)
set -euo pipefail

DUMP_FILE="${1:-}"
if [[ -z "${DUMP_FILE}" || ! -f "${DUMP_FILE}" ]]; then
  echo "Uso: $0 <ruta-al-archivo.dump[.gpg]>" >&2
  exit 1
fi

if [[ -f "${DUMP_FILE}.sha256" ]]; then
  sha256sum -c "${DUMP_FILE}.sha256"
fi

TMP_CONTAINER="sgrai_restore_verify_$(date +%s)"
TMP_PASS="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 20)"
TMP_DECRYPTED=""

cleanup() {
  docker rm -f "${TMP_CONTAINER}" >/dev/null 2>&1 || true
  if [[ -n "${TMP_DECRYPTED}" && -f "${TMP_DECRYPTED}" ]]; then
    rm -f "${TMP_DECRYPTED}"
  fi
}
trap cleanup EXIT

INPUT_DUMP="${DUMP_FILE}"
if [[ "${DUMP_FILE}" == *.gpg ]]; then
  TMP_DECRYPTED="$(mktemp /tmp/sgrai_verify_XXXXXX.dump)"
  gpg --batch --yes --decrypt --output "${TMP_DECRYPTED}" "${DUMP_FILE}"
  INPUT_DUMP="${TMP_DECRYPTED}"
fi

docker run -d --name "${TMP_CONTAINER}" \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD="${TMP_PASS}" \
  -e POSTGRES_DB=sgrai_verify \
  postgis/postgis:16-3.4-alpine >/dev/null

for _ in $(seq 1 30); do
  if docker exec "${TMP_CONTAINER}" pg_isready -U postgres -d sgrai_verify >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

cat "${INPUT_DUMP}" | docker exec -i "${TMP_CONTAINER}" pg_restore \
  -U postgres \
  -d sgrai_verify \
  --no-owner \
  --no-acl

TABLE_COUNT="$(docker exec "${TMP_CONTAINER}" psql -U postgres -d sgrai_verify -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';")"
echo "[$(date -u +%FT%TZ)] Restauración verificada OK. Tablas restauradas en esquema public: ${TABLE_COUNT}"

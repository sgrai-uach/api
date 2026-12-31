#!/usr/bin/env bash
# Monitoreo liviano de integridad de archivos críticos del servidor (FIM / PCG-09)
set -euo pipefail

ROOT_DIR="${SGRAI_ROOT_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
BASELINE_FILE="${FIM_BASELINE_FILE:-${ROOT_DIR}/scripts/ops/.fim-baseline.sha256}"
MODE="${1:---check}"

TARGETS=(
  "package.json"
  "next.config.ts"
  "src/proxy.ts"
  "src/lib/config/env.ts"
  "scripts/db/init-least-privilege.sql"
  "scripts/ops/backup-db.sh"
  "scripts/ops/verify-restore.sh"
  "scripts/ops/purge-retention.sql"
)

generar_checksums() {
  (
    cd "${ROOT_DIR}"
    for f in "${TARGETS[@]}"; do
      if [[ -f "${f}" ]]; then
        sha256sum "${f}"
      fi
    done
  )
}

if [[ "${MODE}" == "--init" ]]; then
  generar_checksums > "${BASELINE_FILE}"
  chmod 600 "${BASELINE_FILE}"
  echo "Baseline de integridad generado en ${BASELINE_FILE}"
  exit 0
fi

if [[ ! -f "${BASELINE_FILE}" ]]; then
  echo "ERROR: No existe baseline FIM en ${BASELINE_FILE}. Ejecute primero con --init." >&2
  exit 1
fi

if (cd "${ROOT_DIR}" && sha256sum -c "${BASELINE_FILE}" --quiet); then
  echo "[$(date -u +%FT%TZ)] Integridad de archivos críticos OK."
else
  echo "[$(date -u +%FT%TZ)] ALERTA CRÍTICA: Se detectó modificación en archivos críticos." >&2
  exit 2
fi

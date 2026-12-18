# Plan de Respaldos, Retención y Recuperación ante Desastres (PCG-09)

## 1. Objetivos de Recuperación
- **RPO (Recovery Point Objective):** 24 horas (respaldos lógicos diarios automatizados + WAL/AOF en Redis).
- **RTO (Recovery Time Objective):** <= 2 horas para restauración completa de base de datos PostgreSQL + PostGIS y almacenamiento de evidencias (`/app/uploads`).

## 2. Procedimiento Automatizado de Respaldo
1. Ejecutar diariamente `api/scripts/ops/backup-db.sh` mediante `cron` o `systemd timer` en el servidor anfitrión.
2. El script genera un volcado lógico comprimido (`pg_dump --format=custom --compress=9`), calcula su hash `SHA-256`, cifra opcionalmente con GPG (`BACKUP_GPG_RECIPIENT`) y rota respaldos mayores a `RETENTION_DAYS` (14 días por defecto).
3. El volumen `uploads_data` (`/app/uploads`) debe respaldarse de forma incremental hacia almacenamiento externo cifrado.

## 3. Verificación Periódica de Restauración
- Ejecutar mensualmente `api/scripts/ops/verify-restore.sh <archivo.dump[.gpg]>`.
- El script valida la integridad `SHA-256`, levanta un contenedor efímero `postgis/postgis:16-3.4-alpine`, restaura el respaldo y verifica la cantidad de tablas en el esquema `public`.
- Registrar fecha, responsable y resultado del simulacro en la bitácora operativa institucional.

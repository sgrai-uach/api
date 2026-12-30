-- Script de retención y purga de registros temporales y auditoría (PCG-07 / PCG-09)
-- Ejecutar vía cron / tarea programada diaria en PostgreSQL.

DELETE FROM rate_limit_buckets
WHERE expira_en < NOW() - INTERVAL '1 day';

DELETE FROM jwt_revocados
WHERE expira_en < NOW() - INTERVAL '1 day';

DELETE FROM token_recuperacion_contrasena
WHERE expira_en < NOW() - INTERVAL '7 days';

DELETE FROM auditoria_seguridad
WHERE creado_en < NOW() - INTERVAL '180 days';

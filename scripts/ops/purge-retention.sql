-- Script de retención y purga diferenciada de datos (PCG-07 / PCG-09)
-- Ejecutar vía cron / tarea programada diaria con el rol `sgrai_maintenance` (nunca `sgrai_app`).

-- 1. Tokens y buckets efímeros
DELETE FROM rate_limit_buckets
WHERE expira_en < NOW() - INTERVAL '1 day';

DELETE FROM jwt_revocados
WHERE expira_en < NOW() - INTERVAL '1 day';

DELETE FROM token_recuperacion_contrasena
WHERE expira_en < NOW() - INTERVAL '7 days';

-- 2. Notificaciones operativas ya leídas (> 180 días)
DELETE FROM notificacion_operativa
WHERE leida = true
  AND leida_en < NOW() - INTERVAL '180 days';

DELETE FROM notificaciones_mision
WHERE estado = 'LEIDA'
  AND leida_en < NOW() - INTERVAL '180 days';

-- 3. Minimización/anonimización de PII en avisos descartados (> 180 días)
UPDATE aviso_incidente
SET
  informante_nombre = '[ANONIMIZADO-RETENCION]',
  informante_rut = NULL,
  informante_telefono = NULL,
  direccion_texto = '[ANONIMIZADO-RETENCION]'
WHERE estado = 'DESCARTADO'
  AND creado_en < NOW() - INTERVAL '180 days'
  AND (informante_rut IS NOT NULL OR informante_telefono IS NOT NULL);

-- 4. Registros de auditoría (365 días en BD activa, posterior a respaldo anual)
DELETE FROM auditoria_seguridad
WHERE creado_en < NOW() - INTERVAL '365 days';

DELETE FROM log_cambios_usuarios
WHERE creado_en < NOW() - INTERVAL '365 days';

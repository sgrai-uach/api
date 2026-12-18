# Procedimiento de Respuesta a Incidentes de Seguridad (PCG-10A)

## 1. Detección y Contención Inmediata
1. **Compromiso de credenciales o sesión:**
   - Revocar la sesión vía `POST /api/seguridad/logout` o incrementar `token_version` del usuario en PostgreSQL (invalidación inmediata de todos sus JWT activos).
   - Revisar `eventos_auditoria_seguridad` para identificar IP, `user_agent` y ventana temporal.
2. **Compromiso de secreto compartido (`JWT_SECRET`, `REDIS_PASSWORD`, `POSTGRES_APP_PASSWORD`):**
   - Rotar inmediatamente el secreto en `.env` del servidor y reiniciar los contenedores (`docker compose -f docker-compose.server.yml up -d --force-recreate`).
3. **Detección de archivo malicioso (ClamAV):**
   - Confirmar bloqueo automático en logs (`security-logger`) y verificar que `ANTIVIRUS_ENABLED=true` y `ANTIVIRUS_FAIL_OPEN=false`.

## 2. Erradicación, Recuperación y Notificación
- Desplegar parche mediante tag inmutable (`sha-...` o `vX.Y.Z`) verificado por Trivy.
- Notificar a la contraparte técnica DGRD / Municipalidad de Valdivia dentro de las primeras 24 horas con evidencia de auditoría.

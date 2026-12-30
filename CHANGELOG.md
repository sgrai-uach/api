# Changelog — sgrai-api

Todos los cambios relevantes de este repositorio se documentan en este archivo.
El formato sigue la convención de [Keep a Changelog](https://keepachangelog.com/es-ES/1.0.0/)
y los mensajes de commit siguen [Conventional Commits](https://www.conventionalcommits.org/).

## [Unreleased]

### Añadido — Ordenamiento por prioridad en vista Kanban de incidentes

- `GET /api/incidentes` con `vista=kanban` y `ordenarPor=prioridad` ordena por rango `CRITICA > ALTA > MEDIA > BAJA` antes de los desempates operativos.
- El orden operativo histórico se mantiene intacto cuando no se envía `ordenarPor`.
- Descripción OpenAPI actualizada para el ordenamiento explícito en Kanban.
- Pruebas de repositorio para orden descendente, ascendente y compatibilidad del orden por defecto.

### Añadido — H64: Editar Evento ATP

- Migración `104_evento_atp_edicion.ts`:
  - columna `evento_atp.actualizado_por_id` con FK a `usuario.id`;
  - índice `idx_evento_atp_actualizado_por`;
  - permiso `eventos_atp:editar` asignado al rol Administrador.
- Endpoint `PATCH /api/eventos-atp/{id}` con edición parcial de nombre, descripción, tipo de amenaza, nivel de alerta, fechas y delegaciones.
- Transición explícita `ACTIVO → FINALIZADO` con fecha real de término obligatoria y validación `fechaTermino >= fechaInicio`.
- Sincronización transaccional de `evento_atp_delegacion` por diferencia.
- Auditoría de cada edición con `actualizado_en = CURRENT_TIMESTAMP` y `actualizado_por_id = usuario.id`.
- Evento WebSocket `evento_atp:actualizado` hacia las salas `admin`, `encargado`, `supervisor` y `mapa`.
- Contrato OpenAPI con los esquemas `ActualizarEventoAtpInput` y `ActualizarEventoAtpResponse`.
- Pruebas de migración, esquema, repositorio, servicio, ruta y socket.
- Documentación técnica y casos de prueba QA de H64.


## [0.14.1] - 2026-12-19
### Seguridad y Base de Datos
- Renumeración contigua de migraciones Kysely (`001`–`081`) más nueva migración `082_rate_limit_y_revocacion_compartida.ts` (`rate_limit_buckets`, `jwt_revocados`).
- Remediación de Observaciones 02 y 03 de Informe PCG 2: cookie `HttpOnly` por defecto sin `token` en JSON (`X-Auth-Mode: bearer` exclusivo para clientes no-navegador), conexión activa de Redis (`ensureRedisReady`) con Lua atómico, respaldo compartido multi-instancia en PostgreSQL, límite en 3 dimensiones (IP, cuenta SHA-256, par cuenta+IP), anti-spoofing `X-Forwarded-For` y modo *fail-closed* en producción.
- Guarda CSRF en `proxy.ts`, verificación estricta `jwtVerify` (`HS256`/`iss`/`aud`), revocación `token_version` + `activo` en `auth.guard` y Socket.IO, dedup SHA-256 segura en descarga de evidencia, enmascaramiento PII en `GET /api/incidentes` para solo lectura, redacción PII en `security-logger.ts`, endurecimiento de `Dockerfile`, `backup-db.sh`, `init-least-privilege.sql` y `purge-retention.sql`.
- Actualización de `vitest@^4.1.12` (0 vulnerabilidades en `npm audit`).
- Centralización de documentación hacia `sgrai-docs` (`docs/`).

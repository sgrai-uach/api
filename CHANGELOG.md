# Changelog — sgrai-api

Todos los cambios relevantes de este repositorio se documentan en este archivo.
El formato sigue la convención de [Keep a Changelog](https://keepachangelog.com/es-ES/1.0.0/)
y los mensajes de commit siguen [Conventional Commits](https://www.conventionalcommits.org/).

## [Unreleased]

### Añadido — H64: Editar Evento ATP

- Migración `100_evento_atp_edicion.ts`:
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

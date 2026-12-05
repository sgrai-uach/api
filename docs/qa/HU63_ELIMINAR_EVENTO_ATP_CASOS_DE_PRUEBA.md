# Casos de Prueba QA — H63: Eliminar Evento ATP (Baja Lógica)

> **Historia:** H63 — Como Administrador quiero eliminar un Evento ATP registrado por error o que ya no sea requerido, evitando eliminar alertas con cualquier entidad vinculada y previniendo referencias huérfanas.
> **Repositorios:** `sgrai-api` y `sgrai-web`
> **Endpoint principal:** `DELETE /api/eventos-atp/{id}`

## 1. Alcance

- Baja estrictamente lógica de `evento_atp`.
- Validación de cualquier entidad vinculada en `incidente`, `evento_prevencion`, `recuperacion`, `evento_asistencia_social` y `mision`, sin importar su estado.
- RBAC `eventos_atp:eliminar` o rol Administrador.
- Emisión WebSocket `evento_atp:eliminado` a `admin`, `encargado` y `mapa`.
- Exclusión de eventos eliminados en listado, detalle, resumen y vinculación.

## 2. Casos API

| ID | Caso | Precondición | Acción | Resultado esperado | Tipo |
|---|---|---|---|---|---|
| CP-H63-API-01 | Sin autenticación | Sin token | `DELETE /api/eventos-atp/{id}` | `401` | Borde |
| CP-H63-API-02 | UUID inválido | Token Admin | `DELETE /api/eventos-atp/abc` | `400` | Borde |
| CP-H63-API-03 | Sin permiso | Usuario no admin sin `eventos_atp:eliminar` | `DELETE` | `403` con mención al permiso | Negativa |
| CP-H63-API-04 | Evento inexistente | UUID no registrado | `DELETE` | `404` | Negativa |
| CP-H63-API-05 | Evento ya eliminado | `eliminado_en` no nulo | `DELETE` | `404` | Negativa |
| CP-H63-API-06 | Incidente activo | Incidente `REPORTADO`, `VERIFICANDO` o `EN_ATENCION` vinculado | `DELETE` | `409`, `detalles.incidentes` con el incidente | Crítica |
| CP-H63-API-07 | Incidente resuelto | Incidente `RESUELTO` o `NO_ABORDABLE` vinculado | `DELETE` | `409`, `detalles.incidentes` con el incidente | Crítica |
| CP-H63-API-08 | Recuperación vinculada | `recuperacion.eliminado_en IS NULL`, sin importar su estado | `DELETE` | `409`, `detalles.recuperaciones` | Crítica |
| CP-H63-API-09 | Prevención vinculada | `evento_prevencion.activo = true` y `eliminado_en IS NULL`, sin importar su estado | `DELETE` | `409`, `detalles.eventosPrevencion` | Crítica |
| CP-H63-API-10 | Misión en curso | Misión `PLANIFICADA`, `DESPACHADA` o `EN_CURSO` vinculada por incidente, prevención o recuperación | `DELETE` | `409`, `detalles.misiones` | Crítica |
| CP-H63-API-11 | Baja exitosa | Sin entidades vinculadas | `DELETE` | `200`; `activo=false`, `eliminado_en` y `eliminado_por_id` | Crítica |
| CP-H63-API-12 | Prevención o recuperación completada | Prevención/recuperación no eliminada, en estado terminal | `DELETE` | `409`; no se modifica `evento_atp` | Crítica |
| CP-H63-API-13 | Exclusión del listado | Evento eliminado | `GET /api/eventos-atp` | No aparece en `data` ni en `total` | Alta |
| CP-H63-API-14 | Detalle de eliminado | Evento eliminado | `GET /api/eventos-atp/{id}` y `/resumen` | `404` | Alta |
| CP-H63-API-15 | Vinculación a eliminado | Evento eliminado | `POST /api/eventos-atp/{id}/vinculos` | `404` | Alta |
| CP-H63-API-16 | WebSocket | Baja exitosa | Observar Socket.io | `evento_atp:eliminado` a `admin`, `encargado`, `mapa`, sin broadcast global | Alta |
| CP-H63-API-17 | Atomicidad | Conflicto detectado | `DELETE` | No se actualiza `evento_atp` | Crítica |
| CP-H63-API-18 | Asistencia social vinculada | `evento_asistencia_social.eliminado_en IS NULL`, sin importar su estado | `DELETE` | `409`, `detalles.eventosAsistenciaSocial` y contador en `totales` | Crítica |

## 3. Casos Web

| ID | Caso | Precondición | Acción | Resultado esperado |
|---|---|---|---|---|
| CP-H63-WEB-01 | Acción visible | Administrador en listado | Abrir catálogo | Botón Eliminar visible |
| CP-H63-WEB-02 | Acción oculta | Usuario sin permiso | Abrir catálogo | Botón Eliminar ausente |
| CP-H63-WEB-03 | Acción en detalle | Administrador en detalle | Abrir detalle | Botón “Eliminar Evento ATP” visible |
| CP-H63-WEB-04 | Modal de advertencia | Clic en Eliminar | Abrir modal | Muestra baja lógica, impacto y preservación histórica |
| CP-H63-WEB-05 | Confirmación exitosa | Sin entidades vinculadas | Confirmar | Toast, cierre y refresco/redirección |
| CP-H63-WEB-06 | Botones bloqueados | Petición en curso | Confirmar | Botones deshabilitados y texto “Eliminando...” |
| CP-H63-WEB-07 | 409 con detalle | Incidente activo | Confirmar | Modal lista incidentes, prevenciones, recuperaciones y misiones |
| CP-H63-WEB-08 | 404 | Evento ya eliminado | Confirmar | Mensaje de evento inexistente o ya dado de baja |
| CP-H63-WEB-09 | 403 | Usuario sin permiso | Confirmar | Mensaje de permiso `eventos_atp:eliminar` |
| CP-H63-WEB-10 | Tiempo real | Otro usuario elimina el evento abierto | Evento `evento_atp:eliminado` | Listado refresca / detalle redirige |
| CP-H63-WEB-11 | Cancelar | Modal abierto | Cancelar o Escape | Cierra sin llamar a la API |

## 4. Evidencia mínima para el PR

- Salida de `npm test` en API y Web.
- Salida de `npx tsc --noEmit` y `npm run lint`.
- `GET /openapi.json` con `delete` y esquema `409`.
- Captura o descripción del modal con conflicto `409`.
- Confirmación de migración `077` aplicada.

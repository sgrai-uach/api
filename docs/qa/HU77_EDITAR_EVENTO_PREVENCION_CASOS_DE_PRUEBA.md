# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-77 — Editar Evento de Prevención Activo (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP / Prevención (`sgrai-api` — `PATCH /api/eventos-atp/prevencion/{id}`).  
> **Historia de Usuario:** HU-77 — *"Como Encargado Quiero modificar las tareas planificadas, fechas y recursos asignados a un evento de prevención activo. Para ajustar las labores de mitigación ante alertas meteorológicas inminentes o cambios en la prioridad territorial."*  
> **Desarrollador Asignado:** `MayraCarrillo`  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript 5 + Kysely + PostgreSQL 16 + PostGIS + Zod 4 + Socket.io + Redis 7 + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/H77-editar-evento-prevencion`  
> **Commits Evaluados en la Rama (Conventional Commits):**  
> * `feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)`  
> * `merge: sincronizar origin/develop en feature/H77-editar-evento-prevencion`  
> **Entorno de Pruebas:** Local (Docker PostgreSQL 16 + PostGIS + Redis 7 / Node.js / Servidor API en `http://localhost:3001`)  
> **Fecha de Auditoría Inicial:** 02/12/2026 21:20  
> **Estado de Certificación:** 🔴 **RECHAZADO — 5 Defectos Reales Abiertos (3 Críticos, 1 Alto, 1 Medio)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se realizó la auditoría forense de código fuente, análisis estático (`tsc --noEmit` y `eslint`), verificación de esquema relacional y migraciones Kysely, ejecución de la suite automatizada en Vitest y pruebas funcionales, de seguridad RBAC/JWT, integridad de inventario, concurrencia ACID y emisión de eventos en tiempo real (Redis Pub/Sub) sobre el endpoint `PATCH /api/eventos-atp/prevencion/{id}` implementado en la rama `feature/H77-editar-evento-prevencion`.

Si bien el flujo funcional base de edición de eventos activos (`PLANIFICADA` y `EN_CURSO`), el bloqueo por estado `COMPLETADA` o `CANCELADA` (`409 Conflict`), la persistencia de auditoría (`actualizado_en`, `actualizado_por_id`) y la exigencia de autenticación JWT Bearer operan correctamente, la auditoría detectó **5 defectos reales bloqueantes para la integración a `develop`**, destacándose una condición de carrera TOCTOU reproducible que genera `HTTP 500`, corrupción del modelo de inventario en activos individuales y mantenimiento, colisión de migraciones y desfase de 217 commits respecto a `origin/develop`.

### Métricas Consolidadas de Calidad

| Métrica de Calidad | Auditoría Inicial (02/12/2026) | Observaciones Técnicas |
|---|:---:|---|
| **Total de Casos de Prueba en Matriz** | **22** | 5 Defectos Reales Detectados (`BUG-H77-API-01` a `05`) + 17 Casos Funcionales, RBAC, Validación, Contrato y Suite (`CP-H77-API-01` a `17`) |
| **Casos Aprobados (`APROBADO`)** | **17** | Flujos felices en `PLANIFICADA`/`EN_CURSO`, auditoría, delta consumible base, `401`, `409` de estado, `404` y `400` básicos |
| **Defectos Abiertos (`ABIERTO`)** | **5** | 3 Críticos (concurrencia TOCTOU `500`, inventario individual/mantención/estados, colisión migración `072_` y desfase `develop`), 1 Alto (Socket.io/Redis), 1 Medio (RBAC `403`, ISO offset, sync de misiones y tests OpenAPI) |
| **Casos Bloqueados** | **0** | Sin bloqueos de infraestructura local |
| **Tasa de Aprobación Global (% Pass)** | **77.3%** | Insuficiente para aprobación hasta subsanar los 5 defectos abiertos |
| **Suite Automatizada Vitest (Focalizada `H77`)** | **1 archivo / 11 tests pass** | `npm test -- -t "H77"` (`11 passed \| 939 skipped`) |
| **Suite Completa del Repositorio (Vitest)** | **84 archivos / 950 tests pass** | 100% verde con mocks unitarios (no cubrían concurrencia real ni integración con `develop`) |
| **Chequeo de Tipos (`tsc --noEmit`)** | **0 errores** | `npx next typegen && npx tsc --noEmit` exitoso |
| **Análisis Estático ESLint (`npm run lint`)** | **0 errores** | 0 errores en archivos de H77 (1 advertencia preexistente en `evento-atp.repository.test.ts`) |
| **Sincronización Git frente a `origin/develop`** | 🔴 **217 commits detrás** | Divergencia estructural crítica con PRs integrados (`H60`, `H33`, estado `EN_EJECUCION` y migración `081_`) |

---

## 2. Registro Técnico de Defectos

### `BUG-H77-API-01`: Ausencia de Bloqueo Pesimista `FOR UPDATE` en `obtenerRecursosParaBloqueo` Provocando Condición de Carrera TOCTOU y Error `HTTP 500` (`SQLSTATE 23514`)
* **Severidad:** **CRÍTICA** (Concurrencia / Integridad ACID de Inventario / Disponibilidad API).
* **Estado Actual:** 🔴 **ABIERTO**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-prevencion.repository.ts` (líneas 59–67)
  * `src/modules/eventos-atp/evento-prevencion.service.ts` (líneas 393–423)
* **Descripción Técnica del Defecto:**
  Aunque `editarEventoPrevencionService` ordena los identificadores (`todosIds.sort()`) para prevenir interbloqueos y `docs/api/eventos-atp.md` documenta explícitamente que *"valida disponibilidad con bloqueo transaccional (`FOR UPDATE`) antes de descontar incrementos"*, la función `obtenerRecursosParaBloqueo` en `evento-prevencion.repository.ts` **omite `.forUpdate()`**:
  ```typescript
  export async function obtenerRecursosParaBloqueo(trx: Trx, recursoIds: string[]) {
    if (recursoIds.length === 0) return [];
    return await trx
      .selectFrom("recurso")
      .select(["id", "nombre", "cantidad_inventario", "cantidad_en_uso", "eliminado_en"])
      .where("id", "in", recursoIds)
      .where("eliminado_en", "is", null)
      .execute();
  }
  ```
  Bajo transacciones concurrentes en PostgreSQL (`READ COMMITTED`), múltiples peticiones `PATCH` simultáneas sobre eventos distintos que incrementan un mismo recurso leen el mismo `cantidad_inventario` antes de cualquier actualización, superan la validación `disponible < delta` y ejecutan `UPDATE recurso SET cantidad_inventario = cantidad_inventario - delta`, violando la restricción `CHECK (cantidad_inventario >= 0)` (`SQLSTATE 23514`) y provocando una excepción no controlada `HTTP 500 Internal Server Error`.
* **Evidencia en Vivo (Reproducción Concurrente contra PostgreSQL 16):**
  Con un recurso en stock `cantidad_inventario = 5` y 8 peticiones `PATCH /api/eventos-atp/prevencion/{id}` ejecutadas en paralelo (`Promise.all`) solicitando `cantidad: 4`:
  * 1 petición respondió `HTTP 200 OK`.
  * **3 peticiones fallaron con `HTTP 500 Internal Server Error`**: `{"message":"Error interno del servidor al actualizar el evento de prevención."}`.
  * 4 peticiones posteriores respondieron `HTTP 409 Conflict`.
* **Sugerencia Técnica de Corrección:**
  Encadenar `.forUpdate()` en `obtenerRecursosParaBloqueo` para serializar el acceso concurrente sobre las filas de `recurso` dentro de `db.transaction()`.

---

### `BUG-H77-API-02`: Descuento Directo de `cantidad_inventario` en Activos Individuales (`es_individual = true`), Asignación Permitida de Recursos `EN_MANTENCION`/`NO_DISPONIBLE` y Desincronización de `recurso.estado`
* **Severidad:** **CRÍTICA** (Integridad de Inventario / Reglas de Negocio Logísticas).
* **Estado Actual:** 🔴 **ABIERTO**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-prevencion.repository.ts` (líneas 59–87)
  * `src/modules/eventos-atp/evento-prevencion.service.ts` (líneas 397–441)
* **Descripción Técnica del Defecto:**
  `obtenerRecursosParaBloqueo` no selecciona `estado`, `es_individual` ni `cantidad_minima`, y `descontarStockRecurso`/`devolverStockRecurso` alteran exclusivamente `cantidad_inventario` sin lógica diferenciada ni recálculo de estado:
  1. **Asignación de activos en `EN_MANTENCION` o `NO_DISPONIBLE`:** Si un vehículo o maquinaria está en estado `'EN_MANTENCION'` con `cantidad_inventario = 1` y `cantidad_en_uso = 0`, el servicio calcula `disponible = 1` y permite asignarlo al evento preventivo con `HTTP 200 OK`.
  2. **Corrupción de activos individuales (`es_individual = true`):** Al asignar un activo individual (ej. camioneta con `cantidad_inventario = 1, cantidad_en_uso = 0`), `descontarStockRecurso` reduce `cantidad_inventario` de `1` a `0`, dejando `cantidad_en_uso = 0` y `estado = 'DISPONIBLE'`. Esto destruye el stock físico total reportado del activo y además deja vulnerable al recurso frente a `DELETE /api/recursos/[id]` (`verificarAsignacionesActivasRecurso` valida `cantidad_en_uso > 0`, `estado === 'ASIGNADO'` o `cuadrilla_recurso`, desconociendo `evento_prevencion_recurso`).
  3. **Desincronización persistente de `recurso.estado`:** Al agotar o reponer unidades consumibles (`es_individual = false`), nunca se recalcula `recurso.estado` (`NO_DISPONIBLE`, `BAJO_STOCK`, `DISPONIBLE`) ni se actualiza `actualizado_en`. Al agotar un recurso con `cantidad_minima = 2` (`5 -> 0`), la columna `recurso.estado` permanece como `'DISPONIBLE'` en PostgreSQL, alterando los filtros de `GET /api/recursos?estado=...`.
* **Evidencia en Vivo:**
  * `PATCH` asignando recurso en estado `EN_MANTENCION` retornó **`HTTP 200 OK`**.
  * `PATCH` asignando activo `es_individual: true` (`cantidad_inventario: 1, cantidad_en_uso: 0`) lo dejó en BD con `{ es_individual: true, estado: 'DISPONIBLE', cantidad_inventario: 0, cantidad_en_uso: 0 }`.
  * `PATCH` agotando recurso consumible (`5 -> 0`, `cantidad_minima: 2`) lo dejó en BD con `{ cantidad_inventario: 0, cantidad_minima: 2, estado: 'DISPONIBLE' }`.
* **Sugerencia Técnica de Corrección:**
  Proyectar `estado`, `es_individual` y `cantidad_minima` en `obtenerRecursosParaBloqueo`; rechazar incrementos (`delta > 0`) con `StockInsuficienteError` (`409 Conflict`) cuando `estado` sea `'EN_MANTENCION'` o `'NO_DISPONIBLE'`; gestionar activos individuales mediante `cantidad_en_uso` y estado `'ASIGNADO'`/`'DISPONIBLE'` (conservando `cantidad_inventario` íntegro y alineado con `recurso.utils.ts` y `develop`); y recalcular `recurso.estado` y `actualizado_en` en cada ajuste de stock.

---

### `BUG-H77-API-03`: Colisión de Prefijo de Migración `072_`, Archivo Residual `035_` y Desfase de 217 Commits Frente a `origin/develop` (`EN_CURSO` vs `EN_EJECUCION` y Duplicidad con `081_`)
* **Severidad:** **CRÍTICA** (Base de Datos / Integración GitFlow / Contrato de Estados).
* **Estado Actual:** 🔴 **ABIERTO**.
* **Archivos Afectados:**
  * `src/lib/db/migrations/072_evento_prevencion_edicion_auditoria.ts`
  * `src/lib/db/migrations/035_permiso_misiones_terreno_verificar.ts`
  * `src/modules/eventos-atp/evento-prevencion.schema.ts` (líneas 10–15)
  * `docs/database/README.md`
* **Descripción Técnica del Defecto:**
  1. **Colisión de prefijo numérico en migraciones:** `feature/H77-editar-evento-prevencion` agrega `072_evento_prevencion_edicion_auditoria.ts` compartiendo el mismo prefijo `072_` con `072_evento_atp_base.ts` (ya presente en `origin/develop`). Adicionalmente, la rama conserva el archivo residual duplicado `035_permiso_misiones_terreno_verificar.ts` coexistiendo con `051_permiso_misiones_terreno_verificar.ts`.
  2. **Desfase crítico de 217 commits con `origin/develop`:** En `origin/develop` (PR #48 `H60` y PR #58 `H33`) ya fueron integradas las migraciones `060_evento_prevencion_recurso_mision_id.ts`, `075_evento_atp_vinculacion.ts` y `081_evento_prevencion_edicion_auditoria.ts` (esta última con el mismo DDL que `072_evento_prevencion_edicion_auditoria.ts`), además de la ruta `GET /api/eventos-atp/prevencion/[id]` y la estandarización del estado operativo **`EN_EJECUCION`**.
  3. **Incompatibilidad en runtime con el estado `EN_EJECUCION`:** En la base de datos local actual, el evento `PREV-2026-9001` figura en estado `EN_EJECUCION`. Sin embargo, `EstadoEventoPrevencionSchema` en esta rama solo admite `["PLANIFICADA", "EN_CURSO", "COMPLETADA", "CANCELADA"]`, provocando que `GET /api/eventos-atp/prevencion?estado=EN_EJECUCION` falle con `HTTP 400 Bad Request` y generando conflicto directo al intentar mergear a `develop`.
  4. La migración de H77 no cuenta con prueba unitaria en `src/lib/db/migrations/__tests__/` ni registro en `docs/database/README.md`.
* **Sugerencia Técnica de Corrección:**
  Sincronizar `feature/H77-editar-evento-prevencion` con `origin/develop`; eliminar `072_evento_prevencion_edicion_auditoria.ts` y `035_permiso_misiones_terreno_verificar.ts` manteniendo la migración canónica `081_evento_prevencion_edicion_auditoria.ts` (con su prueba unitaria y registro en `docs/database/README.md`); adoptar el estado `'EN_EJECUCION'` (preservando `GET /api/eventos-atp/prevencion/[id]`, `eventoAtpId` y `mision_id` en `evento_prevencion_recurso`); e integrar la lógica de edición diferencial de recursos de H77 sobre el código actualizado de `develop`.

---

### `BUG-H77-API-04`: Broadcast Global Indiscriminado (`ioInstance.emit`) en `emitirEventoPrevencionActualizado`, Salas Omitidas en Redis Pub/Sub, Ausencia de Tipado en `ServerToClientEvents` y Omisión de `emitirRecursoActualizado`
* **Severidad:** **ALTA** (Seguridad en Tiempo Real / Socket.io / Redis Pub/Sub).
* **Estado Actual:** 🔴 **ABIERTO**.
* **Archivos Afectados:**
  * `src/lib/socket/index.ts` (líneas 587–642)
  * `src/lib/socket/types.ts` (líneas 3–96)
  * `src/modules/eventos-atp/evento-prevencion.service.ts` (líneas 547–552)
* **Descripción Técnica del Defecto:**
  1. **Broadcast global y duplicación en memoria (`ioInstance`):** La línea 610 de `src/lib/socket/index.ts` ejecuta `(ioInstance as any).emit("prevencion:actualizada", payload)` tras emitir individualmente a `"sala:encargados"`, `"encargado"`, `"mapa"`, `patrulla:${id}` y `sala:patrulla:${id}`. Esto expone el payload operativo a cualquier cliente conectado (roles sin permisos o patrullas ajenas) y entrega el evento múltiples veces al mismo usuario suscrito a varias salas.
  2. **Salas omitidas en Redis Pub/Sub (ruta activa en Next.js Route Handlers):** En la rama `getRedisPublisher()` (líneas 614–641), verificada en vivo suscribiendo un cliente Redis a `sgrai:socket-events`, solo se publican mensajes para `"sala:encargados"` y `"patrulla:${id}"`, omitiendo `"encargado"`, `"mapa"` y `"sala:patrulla:${id}"` que sí documenta `docs/api/eventos-atp.md`.
  3. **Tipado ausente:** `"prevencion:actualizada"` no está declarado en `ServerToClientEvents` (`src/lib/socket/types.ts`).
  4. **Inventario en tiempo real:** Al modificarse asignaciones de bodega mediante `input.recursos`, el servicio no invoca `emitirRecursoActualizado`.
* **Evidencia en Vivo (Suscripción Redis en `sgrai:socket-events`):**
  Cada `PATCH` exitoso publicó únicamente:
  `[{"room":"sala:encargados","event":"prevencion:actualizada"},{"room":"patrulla:<id>","event":"prevencion:actualizada"}]` — sin emitir hacia `"encargado"`, `"mapa"`, `"sala:patrulla:<id>"` ni `"recurso:actualizado"`.
* **Sugerencia Técnica de Corrección:**
  Declarar `"prevencion:actualizada"` en `ServerToClientEvents`; remover el broadcast global `(ioInstance as any).emit(...)` utilizando una única emisión multi-sala `io.to(salas).emit(...)`; homologar todas las salas en la rama Redis Pub/Sub (`sala:encargados`, `encargado`, `mapa`, `patrulla:${id}`, `sala:patrulla:${id}`); y emitir `emitirRecursoActualizado` cuando cambie el inventario de recursos.

---

### `BUG-H77-API-05`: Mensaje `403 Forbidden` Genérico Engañoso, Rechazo de Fechas ISO 8601 con Offset (`-03:00`), Sobrescritura de Misiones Históricas y Ausencia de Cobertura OpenAPI en `route.test.ts`
* **Severidad:** **MEDIA** (Seguridad RBAC / Validación de Contratos / Integridad Histórica).
* **Estado Actual:** 🔴 **ABIERTO**.
* **Archivos Afectados:**
  * `src/app/api/eventos-atp/prevencion/[id]/route.ts` (líneas 34–36)
  * `src/modules/eventos-atp/evento-prevencion.schema.ts` (líneas 341–345)
  * `src/modules/eventos-atp/evento-prevencion.repository.ts` (líneas 531–573)
  * `src/app/openapi.json/__tests__/route.test.ts` (líneas 188–198)
* **Descripción Técnica del Defecto:**
  1. **Mensaje `403` inconsistente:** `PATCH` invoca `seguridadService.validarAccesoRoles(usuarioId, [PERMISO_CREAR_EVENTO_PREVENCION])` sin el tercer parámetro `mensajeError`. En vivo, usuarios como `supervisor@valdivia.cl` o `callcenter@valdivia.cl` reciben `"Acceso denegado. Se requiere el perfil de Administrador o permisos de gestión de roles para acceder."` en lugar de referenciar el permiso `prevencion:eventos:crear`.
  2. **Rechazo de offset horario ISO 8601:** `EditarEventoPrevencionInputSchema.fechaEstimadaFin` usa `z.string().datetime(...)` sin `{ offset: true }`. Peticiones con formato ISO 8601 válido con zona horaria chilena (`"2026-11-26T20:00:00-03:00"`) fallan con `HTTP 400 Bad Request`.
  3. **Sobrescritura de misiones históricas:** `sincronizarMisionPrevencion` ejecuta `UPDATE mision SET ... WHERE evento_prevencion_id = eventoId` sin filtrar estados activos (`PLANIFICADA`, `DESPACHADA`, `EN_CURSO`), modificando misiones cerradas o rechazadas (`RECHAZADA`, `COMPLETADA`, `CANCELADA`). Verificado en vivo sobre `MIS-QA-7700` (`estado = 'RECHAZADA'`), cuyo título, descripción y prioridad fueron alterados; asimismo `obtenerMisionYPatrullaDeEventoPrevencion` retornó la misión `RECHAZADA` en lugar de filtrar/priorizar la misión activa.
  4. **Falta de aserciones OpenAPI:** `src/app/openapi.json/__tests__/route.test.ts` solo verifica `POST /api/eventos-atp/prevencion` y carece de aserciones para `PATCH /api/eventos-atp/prevencion/{id}`.
* **Sugerencia Técnica de Corrección:**
  Pasar mensaje explícito (`"Acceso denegado. Se requiere el permiso 'prevencion:eventos:crear'."`) a `validarAccesoRoles`; agregar `{ offset: true }` en `z.string().datetime({ offset: true, ... })`; acotar `sincronizarMisionPrevencion` y `obtenerMisionYPatrullaDeEventoPrevencion` excluyendo estados terminales/rechazados (`COMPLETADA`, `CANCELADA`, `RECHAZADA`) o priorizando activas; y añadir aserciones para `PATCH /api/eventos-atp/prevencion/{id}` en `src/app/openapi.json/__tests__/route.test.ts`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H77-API-01` | Ausencia de bloqueo `FOR UPDATE` en `obtenerRecursosParaBloqueo` generando condición de carrera TOCTOU y error `HTTP 500` | Concurrencia / ACID | Repository / API Live | Crítica | Dos o más eventos activos en `PLANIFICADA` sin recursos previos y recurso con `cantidad_inventario = 5` | 8 peticiones simultáneas `PATCH /api/eventos-atp/prevencion/{id}` (`Promise.all`) solicitando `cantidad: 4` del mismo recurso | Bloqueo pesimista `FOR UPDATE` serializando transacciones: primera retorna `200 OK` y siguientes con stock insuficiente `409 Conflict` | 1 petición retorna `200 OK`, 3 fallan con `HTTP 500 Internal Server Error` (`SQLSTATE 23514`) y 4 retornan `409 Conflict` | ABIERTO | 02/12/2026 21:17 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H77-API-02` | Descuento directo de `cantidad_inventario` en `es_individual = true`, asignación permitida en `EN_MANTENCION` y `recurso.estado` desincronizado | Integridad Logística / Reglas de Negocio | Service / Repository / BD | Crítica | Recurso `EN_MANTENCION` (`inventario=1`), activo `es_individual=true` (`inventario=1, en_uso=0`) y consumible (`inventario=5, minima=2`) | `PATCH /api/eventos-atp/prevencion/{id}` asignando cada uno de los tres recursos con `Authorization: Bearer <token_encargado>` | Rechazar `EN_MANTENCION` con `409 Conflict`, gestionar `es_individual` vía `cantidad_en_uso`/`ASIGNADO` y recalcular `recurso.estado` a `NO_DISPONIBLE` | Los tres `PATCH` retornan `200 OK`; el recurso `EN_MANTENCION` queda asignado; `es_individual` baja `cantidad_inventario` a `0` con `en_uso=0` y `estado='DISPONIBLE'`; consumible agotado queda en `estado='DISPONIBLE'` | ABIERTO | 02/12/2026 21:17 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H77-API-03` | Colisión de prefijo `072_` en migraciones, residual `035_` y desfase de 217 commits respecto a `origin/develop` (`EN_EJECUCION` vs `EN_CURSO` y duplicidad `081_`) | Integración GitFlow / BD | Migraciones / Schema / API Live | Crítica | Rama `feature/H77-editar-evento-prevencion` frente a `origin/develop` y evento `PREV-2026-9001` en BD con `estado = EN_EJECUCION` | `git rev-list --left-right --count origin/develop...HEAD`, `ls src/lib/db/migrations/` y `GET /api/eventos-atp/prevencion?estado=EN_EJECUCION` | Rama sincronizada con `develop`, numeración de migración sin colisión ni duplicidad con `081_` y soporte de estado `EN_EJECUCION` | Rama 217 commits detrás de `develop`; colisión `072_` y `035_`; `GET ?estado=EN_EJECUCION` retorna `400 Bad Request` rechazando estado real existente en BD | ABIERTO | 02/12/2026 21:19 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H77-API-04` | Broadcast global (`ioInstance.emit`) en `emitirEventoPrevencionActualizado`, salas faltantes en Redis Pub/Sub, tipado ausente y falta de `emitirRecursoActualizado` | Seguridad / Tiempo Real | Socket.io / Redis Pub/Sub | Alta | Servidor API con Redis Pub/Sub en canal `sgrai:socket-events` y revisión de `src/lib/socket/index.ts` y `types.ts` | Suscripción Redis durante `PATCH` con cambio de recursos e inspección de `emitirEventoPrevencionActualizado` | Emisión multi-sala sin broadcast global, paridad de salas (`sala:encargados`, `encargado`, `mapa`, `patrulla:*`, `sala:patrulla:*`), evento tipado y `recurso:actualizado` | Redis publica solo a `sala:encargados` y `patrulla:{id}`; `ioInstance` hace broadcast global; evento ausente en `ServerToClientEvents`; no emite `recurso:actualizado` | ABIERTO | 02/12/2026 21:17 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H77-API-05` | Mensaje `403` genérico engañoso, rechazo de ISO 8601 con offset `-03:00`, sobrescritura de misiones `RECHAZADA` y falta de test OpenAPI | RBAC / Contrato / Integridad | Route / Schema / Repo / Test | Media | Usuario `supervisor@valdivia.cl` sin `prevencion:eventos:crear` y evento con misión histórica `RECHAZADA` más misión activa `DESPACHADA` | `PATCH` con token `SUPERVISOR`, `PATCH` con `fechaEstimadaFin: "2026-11-26T20:00:00-03:00"`, y `PATCH` con cambio de `nombre`/`prioridad` | `403` mencionando `prevencion:eventos:crear`, offset `-03:00` aceptado (`200 OK`), misión `RECHAZADA` intacta y test OpenAPI cubriendo `PATCH` | `403` responde `"permisos de gestión de roles"`, offset `-03:00` retorna `400 Bad Request`, misión `RECHAZADA` es sobrescrita y falta aserción OpenAPI de `PATCH` | ABIERTO | 02/12/2026 21:17 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H77-API-01` | Edición exitosa (`200 OK`) de evento en estado `PLANIFICADA` modificando `nombre`, `descripcion`, `prioridad`, `fechaEstimadaFin` y `recursos` (CA-1, CA-2) | Funcional | API / E2E Local | Crítica | Evento de prevención activo en estado `PLANIFICADA` y usuario `ENCARGADO` autenticado con JWT | `PATCH /api/eventos-atp/prevencion/{id}` con `Authorization: Bearer <token_encargado>` y payload completo en UTC `Z` | `HTTP 200 OK` retornando entidad actualizada con nuevos valores, `fechaEstimadaFin` y arreglo `recursos` actualizado | `HTTP 200 OK` con mensaje `"Evento de prevención actualizado exitosamente."` y objeto `data` completo actualizado | APROBADO | 02/12/2026 21:17 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-02` | Edición exitosa (`200 OK`) de evento de prevención activo en estado `EN_CURSO` (CA-1, CA-2) | Funcional | API / E2E Local | Crítica | Evento de prevención activo en estado `EN_CURSO` | `PATCH /api/eventos-atp/prevencion/{id}` con `{"descripcion":"Actualizacion valida en evento EN_CURSO"}` | `HTTP 200 OK` actualizando el evento y conservando estado `EN_CURSO` | `HTTP 200 OK` retornando `estado: "EN_CURSO"` y descripción actualizada en BD | APROBADO | 02/12/2026 21:17 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-03` | Registro automático de auditoría en PostgreSQL (`actualizado_por_id` y `actualizado_en`) al editar con `ENCARGADO` y `ADMIN` (CA-4) | Auditoría / Persistencia | API / PostgreSQL | Crítica | Evento activo editado sucesivamente por `encargado@valdivia.cl` y `admin@valdivia.cl` | `PATCH` con JWT de `encargado` (`00000000-...-0003`) y posterior `PATCH` con JWT de `admin` (`00000000-...-0001`), verificando en tabla `evento_prevencion` | `actualizado_por_id` refleja el UUID del editor y `actualizado_en > creado_en` | Verificado en BD y JSON: `actualizado_por_id` cambia de `...0003` a `...0001` y `actualizado_en` avanza respecto a `creado_en` | APROBADO | 02/12/2026 21:17 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-04` | Reasignación diferencial de recursos consumibles: incremento (`delta > 0`), reducción (`delta < 0`) y remoción completa devolviendo stock (CA-2) | Funcional / Lógica de Stock | Service / BD | Crítica | Evento con 5 unidades de Recurso A (`inventario=20`) y Recurso B libre (`inventario=10`) | 1) `PATCH` con `[{A, 8}, {B, 3}]` (`delta A=+3, B=+3`)<br>2) `PATCH` con `[{A, 2}]` (`delta A=-6`, B removido) | 1) `A=17, B=7`<br>2) `A=23, B=10` y tabla `evento_prevencion_recurso` sincronizada | Verificado en PostgreSQL: paso 1 deja `A=17, B=7`; paso 2 restaura `A=23, B=10` | APROBADO | 02/12/2026 21:17 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-05` | Desvinculación total enviando `recursos: []` y preservación de asignaciones vigentes al omitir `recursos` (CA-2) | Funcional / Borde | Service / BD | Alta | Evento con 2 unidades asignadas de Recurso A (`inventario=23`) | 1) `PATCH` omitiendo `recursos` (solo `descripcion`)<br>2) `PATCH` enviando `{"recursos": []}` | 1) Mantiene `A=2` en evento<br>2) Devuelve 2 unidades (`A=25`) y retorna `recursos: []` | Paso 1 mantiene `[{recursoId: A, cantidadAsignada: 2}]`; paso 2 devuelve stock (`A=25`) y retorna `recursos: []` | APROBADO | 02/12/2026 21:17 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-06` | Limpieza explícita de fecha estimada mediante `fechaEstimadaFin: null` persistiendo `NULL` en PostgreSQL (CA-2) | Funcional / Borde | Schema / BD | Media | Evento activo con `fecha_estimada_fin` poblada previamente | `PATCH /api/eventos-atp/prevencion/{id}` con `{"fechaEstimadaFin": null, "recursos": [...]}` | `HTTP 200 OK` con `data.fechaEstimadaFin: null` | Retorna `HTTP 200 OK` con `fechaEstimadaFin: null` persistido en base de datos | APROBADO | 02/12/2026 21:17 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-07` | Sincronización de `nombre`, `descripcion` y `prioridad` con la misión activa asociada y visibilidad en `GET /api/eventos-atp/prevencion` | Integración | Repository / API Live | Alta | Evento activo con misión `DESPACHADA` vinculada | `PATCH` actualizando `nombre`, `descripcion` y `prioridad`, seguido de consulta BD en `mision` y `GET /api/eventos-atp/prevencion?busqueda=...` | Misión activa refleja nuevos `titulo`, `descripcion`, `prioridad` y `GET` retorna valores actualizados y `actualizadoPorId` | Misión `MIS-QA-7701` actualizada en BD y `GET /api/eventos-atp/prevencion` retorna cambios con `actualizadoPorId` | APROBADO | 02/12/2026 21:17 | - | feat(eventos-atp): implementar listado paginado de eventos de prevencion (H76) |
| `CP-H77-API-08` | Bloqueo con `HTTP 409 Conflict` cuando el evento se encuentra en estado `COMPLETADA` o `CANCELADA` (CA-3) | Regla de Negocio / Estado | Service / API Live | Crítica | Eventos `81000000-...-0003` (`COMPLETADA`) y `81000000-...-0004` (`CANCELADA`) | `PATCH /api/eventos-atp/prevencion/{id}` con JWT de `ENCARGADO` y descripción válida | `HTTP 409 Conflict` indicando imposibilidad de edición en estado `COMPLETADA` o `CANCELADA` | `HTTP 409 Conflict` en ambos casos (`"No es posible editar el evento de prevención en estado COMPLETADA."` / `CANCELADA`) | APROBADO | 02/12/2026 21:16 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-09` | Bloqueo con `HTTP 409 Conflict` cuando el evento se encuentra desactivado (`activo = false`, `eliminado_en IS NULL`) | Regla de Negocio / Baja Lógica | Service / API Live | Alta | Evento con `activo = false` y `eliminado_en IS NULL` | `PATCH /api/eventos-atp/prevencion/{id}` con JWT de `ENCARGADO` | `HTTP 409 Conflict` bloqueando edición sobre evento desactivado | `HTTP 409 Conflict`: `"No es posible editar el evento de prevención \"Evento QA Inactivo\" porque se encuentra desactivado del sistema."` | APROBADO | 02/12/2026 21:17 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-10` | Bloqueo con `HTTP 409 Conflict` cuando el incremento solicitado supera el stock disponible (con reversión transaccional atómica) | Validación / ACID | Service / API Live | Crítica | Recurso A con `cantidad_inventario = 25` y evento activo | `PATCH` solicitando `recursos: [{recursoId: A, cantidad: 999}]` | `HTTP 409 Conflict` detallando incremento solicitado vs disponible sin mutar BD | `HTTP 409 Conflict`: `"Stock insuficiente para el recurso \"QA Sacos Arena H77\". Incremento solicitado: 999, Disponible: 25."` | APROBADO | 02/12/2026 21:17 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-11` | Autenticación JWT estricta (`401 Unauthorized`): sin cabecera, token inválido, bypass `x-user-id` y usuario inactivo (`activo = false`) | Seguridad / Auth | AuthGuard / API Live | Crítica | Endpoint protegido y usuario con JWT emitido posteriormente marcado `activo = false` | `PATCH` sin `Authorization`, con solo `x-user-id`, con `Bearer token.invalido.qa` y con JWT de usuario `activo = false` | `HTTP 401 Unauthorized` en los 4 escenarios | Los 4 casos retornaron `HTTP 401 Unauthorized` rechazando acceso anónimo, `x-user-id` sin firma, token corrupto y cuenta inactiva | APROBADO | 02/12/2026 21:17 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-12` | Control de acceso RBAC exigiendo permiso `prevencion:eventos:crear` (`200 OK` para `ENCARGADO`/`ADMIN` y `403` para `SUPERVISOR`/`CALL_CENTER`) (CA-5) | Seguridad / RBAC | Route / Auth / API Live | Crítica | Usuarios `encargado@valdivia.cl`, `admin@valdivia.cl`, `supervisor@valdivia.cl` (`prevencion:eventos:leer`) y `callcenter@valdivia.cl` | `PATCH /api/eventos-atp/prevencion/{id}` con JWT de cada perfil | `200 OK` para `ENCARGADO` y `ADMIN`; `403 Forbidden` para `SUPERVISOR` y `CALL_CENTER` | `ENCARGADO` y `ADMIN` acceden con `200 OK`; `SUPERVISOR` y `CALL_CENTER` son rechazados con `403 Forbidden` | APROBADO | 02/12/2026 21:16 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-13` | Rechazo `400 Bad Request` ante parámetro `id` no UUID, cuerpo JSON malformado y cuerpo vacío `{}` | Validación / HTTP | Route / Schema / API Live | Alta | Usuario autenticado con permiso `prevencion:eventos:crear` | `PATCH` con `id="id-no-uuid"`, body `"{json-roto"` y body `"{}"` | `HTTP 400 Bad Request` con mensaje claro en los 3 casos | Los 3 escenarios retornaron `HTTP 400 Bad Request` con sus mensajes estructurados | APROBADO | 02/12/2026 21:16 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-14` | Validación de límites Zod (`400 Bad Request`): `nombre` < 3, `descripcion` < 5 con `.trim()`, `prioridad` inválida, `cantidad <= 0` y fecha `2026-02-30` | Validación / Límite | Schema / API Live | Alta | Usuario autenticado con permiso `prevencion:eventos:crear` | `PATCH` con `descripcion: "   ab   "`, payload multi-error (`nombre:"ab"`, `prioridad:"URGENTE"`, `cantidad:0`) y `2026-02-30T10:00:00.000Z` | `HTTP 400 Bad Request` reportando errores por campo en arreglo `errors` | Todos los payloads inválidos fueron rechazados con `HTTP 400 Bad Request` / `safeParse: false` | APROBADO | 02/12/2026 21:20 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-15` | Respuesta `404 Not Found` ante UUID de evento inexistente, evento eliminado lógicamente (`eliminado_en IS NOT NULL`) o `recursoId` inexistente | Robustez / DAL | Repository / API Live | Alta | UUID inexistente, evento con `eliminado_en` no nulo y `recursoId` ausente en `recurso` | `PATCH` hacia UUID inexistente, hacia evento eliminado y enviando `recursoId` inexistente | `HTTP 404 Not Found` en los 3 casos sin mutar inventario | Los 3 escenarios retornaron `HTTP 404 Not Found` con mensajes específicos | APROBADO | 02/12/2026 21:17 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-16` | Exposición de `PATCH /api/eventos-atp/prevencion/{id}` en `GET /openapi.json` (`BearerAuth`) y documentación en `docs/api/eventos-atp.md` | Contrato / Documentación | OpenAPI / Docs | Alta | Servidor local en `:3001` y archivo `docs/api/eventos-atp.md` | Consulta `GET http://localhost:3001/openapi.json` e inspección de `docs/api/eventos-atp.md` | Spec OpenAPI 3.0 expone ruta `patch`, `BearerAuth`, esquemas `EditarEventoPrevencionInput`/`Response` y respuestas `200..500` | Verificado en vivo en `/openapi.json` y sección documentada en `docs/api/eventos-atp.md` | APROBADO | 02/12/2026 21:13 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-17` | Ejecución de suite Vitest completa (`84/84` archivos, `950/950` tests), compilación TypeScript (`tsc --noEmit`) y ESLint | Regresión / Calidad | Suite Completa / CI | Alta | Entorno Node.js, Vitest 3.2.7, TypeScript 5 y ESLint 9 | `npm test`, `npm test -- -t "H77"`, `npx next typegen && npx tsc --noEmit`, `npx eslint <archivos H77>` | 100% de pruebas unitarias aprobadas y 0 errores de tipos o linter en H77 | `84/84` archivos (`950/950` tests pass), `11/11` tests H77 pass, `0` errores en `tsc` y `0` errores/warnings en archivos H77 | APROBADO | 02/12/2026 21:18 | - | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |

---

## 4. Bloque TSV Consolidado

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H77-API-01	Ausencia de bloqueo FOR UPDATE en obtenerRecursosParaBloqueo generando condición de carrera TOCTOU y error HTTP 500	Concurrencia / ACID	Repository / API Live	Crítica	Dos o más eventos activos en PLANIFICADA sin recursos previos y recurso con cantidad_inventario = 5	8 peticiones simultáneas PATCH /api/eventos-atp/prevencion/{id} (Promise.all) solicitando cantidad: 4 del mismo recurso	Bloqueo pesimista FOR UPDATE serializando transacciones: primera retorna 200 OK y siguientes con stock insuficiente 409 Conflict	1 petición retorna 200 OK, 3 fallan con HTTP 500 Internal Server Error (SQLSTATE 23514) y 4 retornan 409 Conflict	ABIERTO	02/12/2026 21:17	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H77-API-02	Descuento directo de cantidad_inventario en es_individual = true, asignación permitida en EN_MANTENCION y recurso.estado desincronizado	Integridad Logística / Reglas de Negocio	Service / Repository / BD	Crítica	Recurso EN_MANTENCION (inventario=1), activo es_individual=true (inventario=1, en_uso=0) y consumible (inventario=5, minima=2)	PATCH /api/eventos-atp/prevencion/{id} asignando cada uno de los tres recursos con Authorization: Bearer <token_encargado>	Rechazar EN_MANTENCION con 409 Conflict, gestionar es_individual vía cantidad_en_uso/ASIGNADO y recalcular recurso.estado a NO_DISPONIBLE	Los tres PATCH retornan 200 OK; el recurso EN_MANTENCION queda asignado; es_individual baja cantidad_inventario a 0 con en_uso=0 y estado='DISPONIBLE'; consumible agotado queda en estado='DISPONIBLE'	ABIERTO	02/12/2026 21:17	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H77-API-03	Colisión de prefijo 072_ en migraciones, residual 035_ y desfase de 217 commits respecto a origin/develop (EN_EJECUCION vs EN_CURSO y duplicidad 081_)	Integración GitFlow / BD	Migraciones / Schema / API Live	Crítica	Rama feature/H77-editar-evento-prevencion frente a origin/develop y evento PREV-2026-9001 en BD con estado = EN_EJECUCION	git rev-list --left-right --count origin/develop...HEAD, ls src/lib/db/migrations/ y GET /api/eventos-atp/prevencion?estado=EN_EJECUCION	Rama sincronizada con develop, numeración de migración sin colisión ni duplicidad con 081_ y soporte de estado EN_EJECUCION	Rama 217 commits detrás de develop; colisión 072_ y 035_; GET ?estado=EN_EJECUCION retorna 400 Bad Request rechazando estado real existente en BD	ABIERTO	02/12/2026 21:19	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H77-API-04	Broadcast global (ioInstance.emit) en emitirEventoPrevencionActualizado, salas faltantes en Redis Pub/Sub, tipado ausente y falta de emitirRecursoActualizado	Seguridad / Tiempo Real	Socket.io / Redis Pub/Sub	Alta	Servidor API con Redis Pub/Sub en canal sgrai:socket-events y revisión de src/lib/socket/index.ts y types.ts	Suscripción Redis durante PATCH con cambio de recursos e inspección de emitirEventoPrevencionActualizado	Emisión multi-sala sin broadcast global, paridad de salas (sala:encargados, encargado, mapa, patrulla:*, sala:patrulla:*), evento tipado y recurso:actualizado	Redis publica solo a sala:encargados y patrulla:{id}; ioInstance hace broadcast global; evento ausente en ServerToClientEvents; no emite recurso:actualizado	ABIERTO	02/12/2026 21:17	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H77-API-05	Mensaje 403 genérico engañoso, rechazo de ISO 8601 con offset -03:00, sobrescritura de misiones RECHAZADA y falta de test OpenAPI	RBAC / Contrato / Integridad	Route / Schema / Repo / Test	Media	Usuario supervisor@valdivia.cl sin prevencion:eventos:crear y evento con misión histórica RECHAZADA más misión activa DESPACHADA	PATCH con token SUPERVISOR, PATCH con fechaEstimadaFin: "2026-11-26T20:00:00-03:00", y PATCH con cambio de nombre/prioridad	403 mencionando prevencion:eventos:crear, offset -03:00 aceptado (200 OK), misión RECHAZADA intacta y test OpenAPI cubriendo PATCH	403 responde "permisos de gestión de roles", offset -03:00 retorna 400 Bad Request, misión RECHAZADA es sobrescrita y falta aserción OpenAPI de PATCH	ABIERTO	02/12/2026 21:17	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H77-API-01	Edición exitosa (200 OK) de evento en estado PLANIFICADA modificando nombre, descripcion, prioridad, fechaEstimadaFin y recursos (CA-1, CA-2)	Funcional	API / E2E Local	Crítica	Evento de prevención activo en estado PLANIFICADA y usuario ENCARGADO autenticado con JWT	PATCH /api/eventos-atp/prevencion/{id} con Authorization: Bearer <token_encargado> y payload completo en UTC Z	HTTP 200 OK retornando entidad actualizada con nuevos valores, fechaEstimadaFin y arreglo recursos actualizado	HTTP 200 OK con mensaje "Evento de prevención actualizado exitosamente." y objeto data completo actualizado	APROBADO	02/12/2026 21:17	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-02	Edición exitosa (200 OK) de evento de prevención activo en estado EN_CURSO (CA-1, CA-2)	Funcional	API / E2E Local	Crítica	Evento de prevención activo en estado EN_CURSO	PATCH /api/eventos-atp/prevencion/{id} con {"descripcion":"Actualizacion valida en evento EN_CURSO"}	HTTP 200 OK actualizando el evento y conservando estado EN_CURSO	HTTP 200 OK retornando estado: "EN_CURSO" y descripción actualizada en BD	APROBADO	02/12/2026 21:17	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-03	Registro automático de auditoría en PostgreSQL (actualizado_por_id y actualizado_en) al editar con ENCARGADO y ADMIN (CA-4)	Auditoría / Persistencia	API / PostgreSQL	Crítica	Evento activo editado sucesivamente por encargado@valdivia.cl y admin@valdivia.cl	PATCH con JWT de encargado (00000000-...-0003) y posterior PATCH con JWT de admin (00000000-...-0001), verificando en tabla evento_prevencion	actualizado_por_id refleja el UUID del editor y actualizado_en > creado_en	Verificado en BD y JSON: actualizado_por_id cambia de ...0003 a ...0001 y actualizado_en avanza respecto a creado_en	APROBADO	02/12/2026 21:17	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-04	Reasignación diferencial de recursos consumibles: incremento (delta > 0), reducción (delta < 0) y remoción completa devolviendo stock (CA-2)	Funcional / Lógica de Stock	Service / BD	Crítica	Evento con 5 unidades de Recurso A (inventario=20) y Recurso B libre (inventario=10)	1) PATCH con [{A, 8}, {B, 3}] (delta A=+3, B=+3); 2) PATCH con [{A, 2}] (delta A=-6, B removido)	1) A=17, B=7; 2) A=23, B=10 y tabla evento_prevencion_recurso sincronizada	Verificado en PostgreSQL: paso 1 deja A=17, B=7; paso 2 restaura A=23, B=10	APROBADO	02/12/2026 21:17	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-05	Desvinculación total enviando recursos: [] y preservación de asignaciones vigentes al omitir recursos (CA-2)	Funcional / Borde	Service / BD	Alta	Evento con 2 unidades asignadas de Recurso A (inventario=23)	1) PATCH omitiendo recursos (solo descripcion); 2) PATCH enviando {"recursos": []}	1) Mantiene A=2 en evento; 2) Devuelve 2 unidades (A=25) y retorna recursos: []	Paso 1 mantiene [{recursoId: A, cantidadAsignada: 2}]; paso 2 devuelve stock (A=25) y retorna recursos: []	APROBADO	02/12/2026 21:17	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-06	Limpieza explícita de fecha estimada mediante fechaEstimadaFin: null persistiendo NULL en PostgreSQL (CA-2)	Funcional / Borde	Schema / BD	Media	Evento activo con fecha_estimada_fin poblada previamente	PATCH /api/eventos-atp/prevencion/{id} con {"fechaEstimadaFin": null, "recursos": [...]}	HTTP 200 OK con data.fechaEstimadaFin: null	Retorna HTTP 200 OK con fechaEstimadaFin: null persistido en base de datos	APROBADO	02/12/2026 21:17	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-07	Sincronización de nombre, descripcion y prioridad con la misión activa asociada y visibilidad en GET /api/eventos-atp/prevencion	Integración	Repository / API Live	Alta	Evento activo con misión DESPACHADA vinculada	PATCH actualizando nombre, descripcion y prioridad, seguido de consulta BD en mision y GET /api/eventos-atp/prevencion?busqueda=...	Misión activa refleja nuevos titulo, descripcion, prioridad y GET retorna valores actualizados y actualizadoPorId	Misión MIS-QA-7701 actualizada en BD y GET /api/eventos-atp/prevencion retorna cambios con actualizadoPorId	APROBADO	02/12/2026 21:17	-	feat(eventos-atp): implementar listado paginado de eventos de prevencion (H76)
CP-H77-API-08	Bloqueo con HTTP 409 Conflict cuando el evento se encuentra en estado COMPLETADA o CANCELADA (CA-3)	Regla de Negocio / Estado	Service / API Live	Crítica	Eventos 81000000-...-0003 (COMPLETADA) y 81000000-...-0004 (CANCELADA)	PATCH /api/eventos-atp/prevencion/{id} con JWT de ENCARGADO y descripción válida	HTTP 409 Conflict indicando imposibilidad de edición en estado COMPLETADA o CANCELADA	HTTP 409 Conflict en ambos casos ("No es posible editar el evento de prevención en estado COMPLETADA." / CANCELADA)	APROBADO	02/12/2026 21:16	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-09	Bloqueo con HTTP 409 Conflict cuando el evento se encuentra desactivado (activo = false, eliminado_en IS NULL)	Regla de Negocio / Baja Lógica	Service / API Live	Alta	Evento con activo = false y eliminado_en IS NULL	PATCH /api/eventos-atp/prevencion/{id} con JWT de ENCARGADO	HTTP 409 Conflict bloqueando edición sobre evento desactivado	HTTP 409 Conflict: "No es posible editar el evento de prevención \"Evento QA Inactivo\" porque se encuentra desactivado del sistema."	APROBADO	02/12/2026 21:17	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-10	Bloqueo con HTTP 409 Conflict cuando el incremento solicitado supera el stock disponible (con reversión transaccional atómica)	Validación / ACID	Service / API Live	Crítica	Recurso A con cantidad_inventario = 25 y evento activo	PATCH solicitando recursos: [{recursoId: A, cantidad: 999}]	HTTP 409 Conflict detallando incremento solicitado vs disponible sin mutar BD	HTTP 409 Conflict: "Stock insuficiente para el recurso \"QA Sacos Arena H77\". Incremento solicitado: 999, Disponible: 25."	APROBADO	02/12/2026 21:17	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-11	Autenticación JWT estricta (401 Unauthorized): sin cabecera, token inválido, bypass x-user-id y usuario inactivo (activo = false)	Seguridad / Auth	AuthGuard / API Live	Crítica	Endpoint protegido y usuario con JWT emitido posteriormente marcado activo = false	PATCH sin Authorization, con solo x-user-id, con Bearer token.invalido.qa y con JWT de usuario activo = false	HTTP 401 Unauthorized en los 4 escenarios	Los 4 casos retornaron HTTP 401 Unauthorized rechazando acceso anónimo, x-user-id sin firma, token corrupto y cuenta inactiva	APROBADO	02/12/2026 21:17	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-12	Control de acceso RBAC exigiendo permiso prevencion:eventos:crear (200 OK para ENCARGADO/ADMIN y 403 para SUPERVISOR/CALL_CENTER) (CA-5)	Seguridad / RBAC	Route / Auth / API Live	Crítica	Usuarios encargado@valdivia.cl, admin@valdivia.cl, supervisor@valdivia.cl (prevencion:eventos:leer) y callcenter@valdivia.cl	PATCH /api/eventos-atp/prevencion/{id} con JWT de cada perfil	200 OK para ENCARGADO y ADMIN; 403 Forbidden para SUPERVISOR y CALL_CENTER	ENCARGADO y ADMIN acceden con 200 OK; SUPERVISOR y CALL_CENTER son rechazados con 403 Forbidden	APROBADO	02/12/2026 21:16	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-13	Rechazo 400 Bad Request ante parámetro id no UUID, cuerpo JSON malformado y cuerpo vacío {}	Validación / HTTP	Route / Schema / API Live	Alta	Usuario autenticado con permiso prevencion:eventos:crear	PATCH con id="id-no-uuid", body "{json-roto" y body "{}"	HTTP 400 Bad Request con mensaje claro en los 3 casos	Los 3 escenarios retornaron HTTP 400 Bad Request con sus mensajes estructurados	APROBADO	02/12/2026 21:16	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-14	Validación de límites Zod (400 Bad Request): nombre < 3, descripcion < 5 con .trim(), prioridad inválida, cantidad <= 0 y fecha 2026-02-30	Validación / Límite	Schema / API Live	Alta	Usuario autenticado con permiso prevencion:eventos:crear	PATCH con descripcion: "   ab   ", payload multi-error (nombre:"ab", prioridad:"URGENTE", cantidad:0) y 2026-02-30T10:00:00.000Z	HTTP 400 Bad Request reportando errores por campo en arreglo errors	Todos los payloads inválidos fueron rechazados con HTTP 400 Bad Request / safeParse: false	APROBADO	02/12/2026 21:20	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-15	Respuesta 404 Not Found ante UUID de evento inexistente, evento eliminado lógicamente (eliminado_en IS NOT NULL) o recursoId inexistente	Robustez / DAL	Repository / API Live	Alta	UUID inexistente, evento con eliminado_en no nulo y recursoId ausente en recurso	PATCH hacia UUID inexistente, hacia evento eliminado y enviando recursoId inexistente	HTTP 404 Not Found en los 3 casos sin mutar inventario	Los 3 escenarios retornaron HTTP 404 Not Found con mensajes específicos	APROBADO	02/12/2026 21:17	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-16	Exposición de PATCH /api/eventos-atp/prevencion/{id} en GET /openapi.json (BearerAuth) y documentación en docs/api/eventos-atp.md	Contrato / Documentación	OpenAPI / Docs	Alta	Servidor local en :3001 y archivo docs/api/eventos-atp.md	Consulta GET http://localhost:3001/openapi.json e inspección de docs/api/eventos-atp.md	Spec OpenAPI 3.0 expone ruta patch, BearerAuth, esquemas EditarEventoPrevencionInput/Response y respuestas 200..500	Verificado en vivo en /openapi.json y sección documentada en docs/api/eventos-atp.md	APROBADO	02/12/2026 21:13	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-17	Ejecución de suite Vitest completa (84/84 archivos, 950/950 tests), compilación TypeScript (tsc --noEmit) y ESLint	Regresión / Calidad	Suite Completa / CI	Alta	Entorno Node.js, Vitest 3.2.7, TypeScript 5 y ESLint 9	npm test, npm test -- -t "H77", npx next typegen && npx tsc --noEmit, npx eslint <archivos H77>	100% de pruebas unitarias aprobadas y 0 errores de tipos o linter en H77	84/84 archivos (950/950 tests pass), 11/11 tests H77 pass, 0 errores en tsc y 0 errores/warnings en archivos H77	APROBADO	02/12/2026 21:18	-	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables

### 5.1 Pruebas Automatizadas (Vitest, TypeScript y ESLint)

#### 5.1.1 Suite Focalizada de HU-77 mediante Filtro `-t`
```bash
npm test -- -t "H77"
```

**Salida de Consola:**
```text
 ✓ src/app/api/eventos-atp/prevencion/[id]/__tests__/route.test.ts (11 tests) 58ms

 Test Files  1 passed | 83 skipped (84)
      Tests  11 passed | 939 skipped (950)
```

#### 5.1.2 Ejecución Directa de Archivos de Prueba Relacionados (Prevención y OpenAPI)
```bash
npx vitest run \
  src/app/api/eventos-atp/prevencion/\[id\]/__tests__/route.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
```

**Salida de Consola:**
```text
 ✓ src/modules/eventos-atp/__tests__/evento-prevencion.test.ts (18 tests) 27ms
 ✓ src/app/api/eventos-atp/prevencion/[id]/__tests__/route.test.ts (11 tests) 28ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 136ms

 Test Files  3 passed (3)
      Tests  30 passed (30)
```

#### 5.1.3 Suite Completa, Chequeo de Tipos y ESLint
```bash
npm test
npx next typegen && npx tsc --noEmit
npx eslint \
  src/app/api/eventos-atp/prevencion/\[id\]/route.ts \
  src/app/api/eventos-atp/prevencion/\[id\]/__tests__/route.test.ts \
  src/modules/eventos-atp/evento-prevencion.schema.ts \
  src/modules/eventos-atp/evento-prevencion.service.ts \
  src/modules/eventos-atp/evento-prevencion.repository.ts \
  src/lib/db/migrations/072_evento_prevencion_edicion_auditoria.ts \
  src/lib/db/types.ts \
  src/lib/openapi/index.ts \
  src/lib/socket/index.ts
```

**Salida de Consola:**
```text
 Test Files  84 passed (84)
      Tests  950 passed (950)
✓ Types generated successfully
(0 errores tsc / 0 errores eslint en archivos H77)
```

---

### 5.2 Pruebas Replicables de Contrato HTTP mediante `cURL` (Evidencias en Vivo)

#### Obtención Previa de Tokens JWT
```bash
ENC_TOKEN=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')

SUP_TOKEN=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')

CC_TOKEN=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')
```

#### Caso 1: Rechazo sin Cabecera Authorization, con `x-user-id` Plano y Token Inválido (`401 Unauthorized` — `CP-H77-API-11`)
```bash
curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Prueba sin auth"}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "x-user-id: 00000000-0000-4000-8000-000000000003" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Prueba bypass"}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "Authorization: Bearer token.invalido.qa" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Prueba token invalido"}'
```

**Respuestas HTTP/JSON Obtenidas:**
```http
HTTP/1.1 401 Unauthorized
content-type: application/json

{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```
```http
HTTP/1.1 401 Unauthorized
content-type: application/json

{"message":"Token de sesión inválido o expirado."}
```

#### Caso 2: Control de Acceso RBAC en `SUPERVISOR` y `CALL_CENTER` (`403 Forbidden` — `CP-H77-API-12` y `BUG-H77-API-05`)
```bash
curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "Authorization: Bearer $SUP_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Prueba supervisor"}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "Authorization: Bearer $CC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Prueba callcenter"}'
```

**Respuesta HTTP/JSON Obtenida (evidencia de mensaje genérico erróneo en `BUG-H77-API-05`):**
```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"Acceso denegado. Se requiere el perfil de Administrador o permisos de gestión de roles para acceder."}
```

#### Caso 3: Validaciones de Formato, JSON Malformado, Cuerpo Vacío y Límites Zod (`400 Bad Request` — `CP-H77-API-13`, `CP-H77-API-14` y `BUG-H77-API-05`)
```bash
curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/id-no-uuid" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Prueba id invalido"}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{json-roto'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"nombre":"ab","prioridad":"URGENTE","recursos":[{"recursoId":"00000000-0000-4000-8000-000000000001","cantidad":0}]}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"fechaEstimadaFin":"2026-11-26T20:00:00-03:00"}'
```

**Respuestas HTTP/JSON Obtenidas:**
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Identificador de evento de prevención inválido.","errors":[{"campo":"id","mensaje":"El identificador del evento de prevención debe ser un UUID válido"}]}
```
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"El cuerpo de la solicitud debe ser un JSON válido."}
```
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Datos de entrada inválidos para editar el evento de prevención.","errors":[{"campo":"","mensaje":"Debe proporcionar al menos un campo para actualizar (nombre, descripcion, prioridad, fechaEstimadaFin o recursos)."}]}
```
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Datos de entrada inválidos para editar el evento de prevención.","errors":[{"campo":"nombre","mensaje":"El nombre del evento debe tener al menos 3 caracteres"},{"campo":"prioridad","mensaje":"Invalid option: expected one of \"BAJA\"|\"MEDIA\"|\"ALTA\"|\"CRITICA\""},{"campo":"recursos.0.cantidad","mensaje":"La cantidad asignada debe ser mayor a 0"}]}
```
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Datos de entrada inválidos para editar el evento de prevención.","errors":[{"campo":"fechaEstimadaFin","mensaje":"La fecha estimada de finalización debe tener formato ISO 8601 válido"}]}
```

#### Caso 4: Bloqueo de Edición en Estado `COMPLETADA` y `CANCELADA` (`409 Conflict` — `CP-H77-API-08`) y Evento Inexistente (`404 Not Found` — `CP-H77-API-15`)
```bash
curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Intento editar evento completado"}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000004" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Intento editar evento cancelado"}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/99999999-0000-4000-8000-999999999999" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Evento inexistente"}'
```

**Respuestas HTTP/JSON Obtenidas:**
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"No es posible editar el evento de prevención en estado COMPLETADA."}
```
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"No es posible editar el evento de prevención en estado CANCELADA."}
```
```http
HTTP/1.1 404 Not Found
content-type: application/json

{"message":"El evento de prevención indicado no fue encontrado."}
```

#### Caso 5: Edición Exitosa (`200 OK`), Auditoría y Delta de Recursos (`CP-H77-API-01`, `CP-H77-API-03`, `CP-H77-API-04`)
```bash
curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/99770000-0000-4000-8000-000000000021" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "nombre": "Limpieza urgente colectores QA H77",
    "descripcion": "Refuerzo preventivo con sacos y linternas ante alerta meteorologica.",
    "prioridad": "CRITICA",
    "fechaEstimadaFin": "2026-12-10T18:00:00.000Z",
    "recursos": [
      { "recursoId": "99770000-0000-4000-8000-000000000011", "cantidad": 8 },
      { "recursoId": "99770000-0000-4000-8000-000000000012", "cantidad": 3 }
    ]
  }'
```

**Respuesta HTTP/JSON Obtenida:**
```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Evento de prevención actualizado exitosamente.","data":{"id":"99770000-0000-4000-8000-000000000021","codigo":"PREV-QA-7701","nombre":"Limpieza urgente colectores QA H77","descripcion":"Refuerzo preventivo con sacos y linternas ante alerta meteorologica.","sector":"Angachilla","direccionTexto":null,"prioridad":"CRITICA","estado":"PLANIFICADA","latitud":-39.84,"longitud":-73.23,"puntoCritico":null,"delegacion":{"id":"30000000-0000-4000-8000-000000000002","codigo":"DEL_SUR","nombre":"Delegación Municipal Sur"},"mision":{"id":"99770000-0000-4000-8000-000000000032","codigo":"MIS-QA-7700","titulo":"Limpieza urgente colectores QA H77","estado":"RECHAZADA","tipoMision":"PREVENCION"},"patrulla":{"id":"99770000-0000-4000-8000-000000000002","nombre":"Patrulla QA H77","estado":"EN_PREVENCION"},"recursos":[{"recursoId":"99770000-0000-4000-8000-000000000011","nombre":"QA Sacos Arena H77","cantidadAsignada":8},{"recursoId":"99770000-0000-4000-8000-000000000012","nombre":"QA Linternas H77","cantidadAsignada":3}],"fechaEstimadaFin":"2026-12-10T18:00:00.000Z","creadoPorId":"00000000-0000-4000-8000-000000000001","actualizadoPorId":"00000000-0000-4000-8000-000000000003","creadoEn":"2026-12-03T00:17:19.544Z","actualizadoEn":"2026-12-03T00:17:20.093Z"}}
```

#### Caso 6: Incompatibilidad de Estado `EN_EJECUCION` en Base de Datos (`BUG-H77-API-03`)
```bash
curl -s -i -X GET "http://localhost:3001/api/eventos-atp/prevencion?estado=EN_EJECUCION" \
  -H "Authorization: Bearer $ENC_TOKEN"
```

**Respuesta HTTP/JSON Obtenida:**
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Parámetros de consulta inválidos para listar eventos de prevención.","errors":[{"campo":"estado","mensaje":"Invalid option: expected one of \"PLANIFICADA\"|\"EN_CURSO\"|\"COMPLETADA\"|\"CANCELADA\""}]}
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos de Prueba / Defectos Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** En el detalle del evento de prevención, debe existir la opción 'Editar Preventivo'. | `CP-H77-API-01`, `CP-H77-API-02`, `CP-H77-API-16`, `BUG-H77-API-03` | 🟡 **PARCIAL (API / Integración)** | La rama expone `PATCH /api/eventos-atp/prevencion/{id}` y su especificación OpenAPI; no obstante, falta sincronizar `origin/develop` donde reside `GET /api/eventos-atp/prevencion/[id]` (`BUG-H77-API-03`). La opción visual en UI corresponde a `sgrai-web`. |
| **CA-2:** El modal debe permitir modificar: descripción de tareas, fecha estimada de finalización y recursos materiales vinculados. | `CP-H77-API-01`, `CP-H77-API-04`, `CP-H77-API-05`, `CP-H77-API-06`, `CP-H77-API-10`, `CP-H77-API-14`, `BUG-H77-API-01`, `BUG-H77-API-02`, `BUG-H77-API-05` | 🔴 **NO CONFORME (Defectos Abiertos)** | La actualización de `descripcion`, `fechaEstimadaFin` y delta básico de consumibles funciona, pero presenta fallos críticos por condición de carrera TOCTOU (`BUG-H77-API-01`), corrupción de inventario individual/mantenimiento (`BUG-H77-API-02`) y rechazo de offset `-03:00` (`BUG-H77-API-05`). El modal corresponde a `sgrai-web`. |
| **CA-3:** La acción debe estar bloqueada con `409 Conflict` si el evento se encuentra en estado `COMPLETADA` o `CANCELADA`. | `CP-H77-API-08`, `CP-H77-API-09`, `BUG-H77-API-03` | 🟢 **CUMPLIDO** | Bloquea determinísticamente con `409 Conflict` eventos en estado `COMPLETADA`, `CANCELADA` o desactivados (`activo = false`), pendiente únicamente alinear `EN_EJECUCION` al sincronizar `develop`. |
| **CA-4:** Cada actualización debe registrar auditoría (`actualizado_en`, `actualizado_por_id`). | `CP-H77-API-03`, `CP-H77-API-07`, `BUG-H77-API-03` | 🟡 **PARCIAL (Auditoría OK / Migración en Colisión)** | En tiempo de ejecución persiste correctamente `actualizado_por_id` y `actualizado_en`, pero la migración `072_evento_prevencion_edicion_auditoria.ts` colisiona con `072_evento_atp_base.ts` y duplica `081_evento_prevencion_edicion_auditoria.ts` (`BUG-H77-API-03`). |
| **CA-5:** El endpoint `PATCH /api/eventos-atp/prevencion/{id}` debe requerir permiso `prevencion:eventos:crear`. | `CP-H77-API-11`, `CP-H77-API-12`, `BUG-H77-API-05` | 🟡 **PARCIAL (Bloqueo OK / Mensaje `403` Erróneo)** | Rechaza con `401` credenciales ausentes/inválidas y con `403` perfiles sin `prevencion:eventos:crear` (incluido `SUPERVISOR`), pero el mensaje de error `403` indica erróneamente *"permisos de gestión de roles"* (`BUG-H77-API-05`). |

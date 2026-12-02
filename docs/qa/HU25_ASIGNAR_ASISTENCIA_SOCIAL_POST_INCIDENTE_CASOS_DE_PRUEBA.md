# Documento Formal de Aseguramiento de Calidad (QA) - HU-25: Derivar Incidente Resuelto a Asistencia Social

---

## Ficha Técnica de Auditoría

| Atributo | Detalle |
|---|---|
| **Sistema** | SGRAI — Sistema de Gestión de Recursos para Atención de Incidentes |
| **Organismo Mandante** | Dirección de Gestión de Riesgos de Desastres (DGRD) — Municipalidad de Valdivia |
| **Historia de Usuario** | **HU-25**: Asignar profesional del área social a un incidente resuelto tras constatar afectación a personas en el informe final de terreno |
| **Repositorio / Módulo** | `sgrai-api` (`eventos-atp`, `incidentes`, `misiones`, `recursos-y-personal`, `seguridad`, `socket`, `openapi`, `db`) |
| **Rama Auditada** | `feature/h25-asignar-asistencia-social-post-incidente` (comparada contra `origin/develop`) |
| **Desarrollador Asignado** | `zetastormy` |
| **Fecha de Auditoría / Ejecución** | `02/12/2026 00:11 - 00:16` |
| **Versión / Stack Auditado** | Next.js (App Router Route Handlers), TypeScript, Kysely, PostgreSQL + PostGIS, Redis Pub/Sub, Socket.io, Zod + OpenAPI 3.0, Vitest 3.2.7 |
| **Estado Final del Dictamen QA** | **RECHAZADO — 4 Defectos Reales Abiertos (`BUG-H25-API-01` a `BUG-H25-API-04`)** |

---

## 1. Resumen Ejecutivo

Se ejecutó la auditoría forense de código, migraciones PostgreSQL, contratos OpenAPI 3.0, seguridad RBAC, concurrencia transaccional, emisión WebSocket/Redis y pruebas funcionales en vivo para **HU-25** (`POST /api/incidentes/{id}/asistencia-social`, ampliación de `GET /api/incidentes`, `GET /api/incidentes/{id}`, cierre de cuadrilla y migración `084`).

### Cobertura y Resultados Cuantitativos

- **Suite automatizada completa (`npm test -- --run`):** 114 archivos de prueba aprobados, 1.114 tests aprobados, 0 fallidos, 0 omitidos.
- **Suite focalizada en archivos de HU-25 (12 archivos Vitest):** 83 tests aprobados en pruebas unitarias de esquema Zod, repositorio, servicio, route handler, `GET /api/personal`, cierre de misión, tablero Kanban, OpenAPI, migración `084` y salas Socket.io.
- **Análisis estático y compilación (`npx next typegen && npx tsc --noEmit`, `npm run lint`, `npm run build`):** 0 errores de TypeScript; 0 errores de ESLint (solo 2 advertencias preexistentes en `src/app/api/incidentes/[id]/tipologia/__tests__/route.test.ts` y `src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts`); compilación de producción Next.js completada (`29/29` páginas estáticas generadas).
- **Pruebas de integración en vivo (HTTP + PostgreSQL 16/PostGIS + Redis + Socket.io en entorno aislado):** 24 casos funcionales, RBAC, validación y concurrencia aprobados (`CP-H25-API-01` a `CP-H25-API-24`) y **4 defectos reales detectados en condición `ABIERTO`**, de los cuales **1 es Crítico** (fuga de PII y duplicación de eventos WebSocket por difusión global), **2 son Altos** (error `HTTP 500` de regresión sobre flujo HU-28 por restricción `084` y desincronización severa de migraciones respecto a `develop`) y **1 es Medio** (inconsistencia de contrato OpenAPI y mensaje `401` respecto a `X-User-Id`).

---

## 2. Registro Técnico de Defectos Detectados

### BUG-H25-API-01 — Emisión WebSocket global sin aislamiento de salas, multiplicidad N+1 y fuga de PII ciudadana
- **Severidad:** Crítica
- **Estado:** `ABIERTO`
- **Archivo(s) Afectado(s):**
  - `src/lib/socket/index.ts` (líneas 457–495 en `emitirAsistenciaSocialCreada`; líneas 501–521 en `emitirAsistenciaSocialActualizada`)
  - `src/lib/socket/__tests__/socket-rooms.test.ts` (líneas 150–156, prueba con mock permisivo compartido)
  - `docs/api/eventos-atp.md` (línea 841)
- **Descripción Técnica:**
  Tanto `emitirAsistenciaSocialCreada` como `emitirAsistenciaSocialActualizada` emiten en dos etapas problemáticas:
  1. Iteran con un bucle `for (const sala of salas)` invocando `(io.to(sala) as any).emit(...)` sobre las 5 salas (`"asistente_social"`, `"encargado"`, `"sala:encargados"`, `"centro_mando"`, `"administrador"`). Al realizar llamadas `io.to(sala)` separadas en lugar de pasar el arreglo completo `io.to(salas).emit(...)` (como sí lo hace correctamente `emitirEventoAtpCreado` en las líneas 397–400 del mismo archivo), Socket.io **no deduplica** un socket perteneciente a múltiples salas operativas.
  2. Inmediatamente después del bucle, ejecutan una **difusión global sin sala** `(io as any).emit("asistencia_social:creada", payload)` y `(io as any).emit("asistencia_social:actualizada", payload)` hacia **todos** los sockets conectados al servidor, incluyendo conexiones ciudadanas públicas en `sala:seguimiento:<codigo>`.
- **Evidencia Empírica Obtenida en Ejecución Real:**
  - Un socket autenticado en sala operativa de monitoreo (`encargado` + `asistente_social` + `sala:encargados`) recibió **4 copias idénticas** de `asistencia_social:creada` al ejecutarse `POST /api/incidentes/{id}/asistencia-social` (`201 Created`), y al ejecutarse una reasignación (`200 OK`) recibió **4 copias adicionales** de `asistencia_social:actualizada`.
  - Un socket ciudadano unido exclusivamente a `sala:seguimiento:10000001` recibió el payload completo de `asistencia_social:creada` y `asistencia_social:actualizada` con datos sensibles de contacto (`contactoNombre`, `contactoTelefono`, `contactoRut`, `direccionTexto` y `descripcion` operacional), violando además CA-5 (emisión dirigida a salas operativas `asistente_social` y `encargado`).
- **Remediación Recomendada:**
  1. Eliminar por completo la llamada global `(io as any).emit(...)` en `emitirAsistenciaSocialCreada` y `emitirAsistenciaSocialActualizada`.
  2. Reemplazar el bucle `for (const sala of salas)` por una única invocación multi-sala `(io.to(salas) as any).emit("asistencia_social:creada", payload)` (y equivalente para `actualizada`) para que Socket.io entregue exactamente una copia por socket conectado a cualquiera de las salas autorizadas.
  3. Corregir `src/lib/socket/__tests__/socket-rooms.test.ts` usando espías independientes para `ioMock.to` vs `ioMock.emit` con aserción explícita `expect(globalEmitMock).not.toHaveBeenCalled()`, y actualizar `docs/api/eventos-atp.md` (línea 841) eliminando la referencia a difusión general.

---

### BUG-H25-API-02 — Error HTTP 500 por violación no capturada del índice único `uq_evento_asistencia_social_incidente_activo` (migración 084) y cálculo de código fuera de transacción en flujo HU-28
- **Severidad:** Alta
- **Estado:** `ABIERTO`
- **Archivo(s) Afectado(s):**
  - `src/lib/db/migrations/084_evento_asistencia_social_incidente_unicidad.ts` (líneas 10–14)
  - `src/modules/eventos-atp/asistencia-social.repository.ts` (`insertarEventoAsistenciaSocial`, líneas 214–303)
  - `src/modules/eventos-atp/asistencia-social.service.ts` (`crearEventoAsistenciaSocialService`, línea 330)
  - `src/app/api/eventos-atp/asistencia-social/route.ts` (líneas 113–145)
- **Descripción Técnica:**
  La migración `084` introduce la restricción global a nivel de base de datos `uq_evento_asistencia_social_incidente_activo` (`UNIQUE INDEX ... ON evento_asistencia_social (incidente_id) WHERE incidente_id IS NOT NULL AND eliminado_en IS NULL AND estado <> 'DESCARTADO'`). Aunque la función nueva `derivarIncidenteAAsistenciaSocialRepo` (HU-25) adquiere bloqueo `FOR UPDATE` sobre `incidente` y realiza un upsert transaccional, el endpoint hermano de creación autónoma `POST /api/eventos-atp/asistencia-social` (HU-28) continúa ejecutando `insertarEventoAsistenciaSocial` sin verificar la existencia previa de un evento activo para ese `incidenteId` y sin capturar el código PostgreSQL `23505`.
  Adicionalmente, `crearEventoAsistenciaSocialService` (línea 330) invoca `generarSiguienteCodigoAsistenciaSocial()` sin pasar un ejecutor transaccional (usa `executor = db`), por lo que la guardia `if (executor !== db)` en el generador de código omite `pg_advisory_xact_lock` y queda expuesta a colisiones de código `AS-YYYY-NNNN` ante solicitudes simultáneas.
- **Evidencia Empírica Obtenida en Ejecución Real:**
  Al invocar `POST /api/eventos-atp/asistencia-social` con `incidenteId = "a1000000-0000-4000-8000-000000000006"` (ya derivado previamente en HU-25), el servidor respondió **`HTTP 500 Internal Server Error`** con `{"message":"Error interno del servidor al procesar la creación del evento de asistencia social."}` y registró en consola el error no controlado de PostgreSQL:
  `error: duplicate key value violates unique constraint "uq_evento_asistencia_social_incidente_activo"` (`code: '23505'`, `table: 'evento_asistencia_social'`).
- **Remediación Recomendada:**
  1. En `insertarEventoAsistenciaSocial` (o dentro de una transacción en `crearEventoAsistenciaSocialService`), validar la inexistencia de un evento activo vinculado a `incidenteId` antes de insertar y capturar específicamente errores `23505` asociados a `uq_evento_asistencia_social_incidente_activo` lanzando `ConflictError` (`HTTP 409`).
  2. Envolver `crearEventoAsistenciaSocialService` en `db.transaction().execute(async (trx) => ...)` pasando `trx` a `generarSiguienteCodigoAsistenciaSocial(trx)` para activar efectivamente `pg_advisory_xact_lock`.

---

### BUG-H25-API-03 — Desincronización severa respecto a `origin/develop`, migración duplicada (`052` vs `051`) y colisión de prefijos obsoletos (`058`/`059` vs `073`/`074`)
- **Severidad:** Alta
- **Estado:** `ABIERTO`
- **Archivo(s) Afectado(s):**
  - Base de la rama `feature/h25-asignar-asistencia-social-post-incidente` (ancestro común `b75208e2` de PR #43; 162 commits detrás de `origin/develop`)
  - `src/lib/db/migrations/052_permiso_misiones_terreno_verificar.ts` (duplicado de `051_permiso_misiones_terreno_verificar.ts`)
  - `src/lib/db/migrations/058_permiso_reportes_crear_y_adjuntos.ts` (versión obsoleta sin fixes integrados en `origin/develop:073_permiso_reportes_crear_y_adjuntos.ts`)
  - `src/lib/db/migrations/059_cierre_mision_cuadrilla_campos_reporte.ts` (versión pre-PR #57 de `origin/develop:074_cierre_mision_cuadrilla_campos_reporte.ts`)
- **Descripción Técnica:**
  La rama nació a partir de una base intermedia previa a las integraciones consolidadas en `origin/develop` (162 commits faltantes en la rama). En particular:
  1. Existen simultáneamente `051_permiso_misiones_terreno_verificar.ts` y `052_permiso_misiones_terreno_verificar.ts`, sobrescribiendo `052` la descripción del permiso `misiones:terreno:verificar` introducida para HU-69 en `051`.
  2. La rama conserva `058_permiso_reportes_crear_y_adjuntos.ts` y `059_cierre_mision_cuadrilla_campos_reporte.ts` en lugar de `073` y `074` presentes en `origin/develop`. El archivo `058` mantiene bugs ya corregidos en `origin/develop:073` (sobrescribe metadatos de `reportes:crear` definidos por `056` y elimina el permiso en `down()`). Al convivir sufijos idénticos con distinta numeración en un eventual merge a `develop`, `reconciliarMigracionesRenumeradas` en `src/lib/db/migrator.ts` enfrenta colisión de sufijos de migración.
  3. Faltan en la rama las migraciones `041`, `043`, `045`, `046` y `075` ya integradas en `origin/develop`.
- **Remediación Recomendada:**
  Rebasear o sincronizar `feature/h25-asignar-asistencia-social-post-incidente` sobre `origin/develop` actualizado antes del merge, conservando las versiones canónicas de `develop` (`051`, `073`, `074`, `075`) y eliminando las migraciones duplicadas/obsoletas (`052`, `058`, `059`), asegurando que `083` y `084` se apliquen limpiamente sobre la línea base vigente.

---

### BUG-H25-API-04 — Discrepancia de autenticación (`X-User-Id` vs `Authorization: Bearer`) en OpenAPI, mensaje `401` y documentación API, más omisión de `requestBody.required`
- **Severidad:** Media
- **Estado:** `ABIERTO`
- **Archivo(s) Afectado(s):**
  - `src/app/api/incidentes/[id]/asistencia-social/route.ts` (líneas 28–35)
  - `src/lib/openapi/index.ts` (líneas 2131–2154)
  - `docs/api/eventos-atp.md` (línea 862)
- **Descripción Técnica:**
  El Route Handler de `POST /api/incidentes/[id]/asistencia-social` invoca `extraerUsuarioId(req)` (`src/modules/seguridad/auth.guard.ts`), la cual valida exclusivamente tokens JWT en `Authorization: Bearer <token>`. Sin embargo:
  1. Cuando falta `Authorization`, `route.ts` (línea 33) responde `"Se requiere cabecera de autenticación Authorization: Bearer <token> o X-User-Id."`.
  2. `src/lib/openapi/index.ts` registra explícitamente el parámetro opcional de cabecera `"x-user-id"` (`in: "header"`, `required: false`) junto a `BearerAuth`, generando en `GET /openapi.json` la expectativa errónea de que `X-User-Id` autentica la ruta (reintroduciendo la inconsistencia previamente catalogada en `BUG-INT-22`).
  3. `docs/api/eventos-atp.md` (línea 862) documenta `Authorization: Bearer <token> o X-User-Id: <UUID>`.
  4. La definición OpenAPI de `request.body` para `POST /api/incidentes/{id}/asistencia-social` omite `required: true`.
- **Evidencia Empírica Obtenida en Ejecución Real:**
  Al enviar una solicitud `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social` incluyendo únicamente la cabecera `X-User-Id: 00000000-0000-4000-8000-000000000003` documentada en `/openapi.json`, el servidor rechazó la petición con **`HTTP 401 Unauthorized`** y cuerpo `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token> o X-User-Id."}`. Asimismo, `GET /openapi.json` expone `"name": "x-user-id"` en `parameters` y omite `"required": true` en `requestBody`.
- **Remediación Recomendada:**
  1. Eliminar el parámetro `x-user-id` y la mención a `X-User-Id` en `src/lib/openapi/index.ts`, en el mensaje `401` de `src/app/api/incidentes/[id]/asistencia-social/route.ts` y en `docs/api/eventos-atp.md` (alineando todo el contrato a `Authorization: Bearer <token>`).
  2. Agregar `required: true` al objeto `request.body` de la ruta `/api/incidentes/{id}/asistencia-social` en `src/lib/openapi/index.ts`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `BUG-H25-API-01` | Emisión WebSocket global sin aislamiento de salas, multiplicidad N+1 por socket y fuga de PII en asistencia social | Seguridad / Integración | Integración (E2E) | Crítica | Servidor `src/server.ts` con Redis y Socket.io activos; cliente operativo en salas `encargado`, `asistente_social`, `sala:encargados` y cliente ciudadano en `sala:seguimiento:10000001` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Header `Authorization: Bearer <TOKEN_ENCARGADO>`; Payload `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019","prioridad":"ALTA"}` | Un evento `asistencia_social:creada` único por socket en salas autorizadas (`asistente_social`, `encargado`), sin difusión global a sockets ciudadanos | Socket operativo recibe 4x `asistencia_social:creada` (+ 4x `asistencia_social:actualizada` en reasignación); socket ciudadano recibe evento con PII (`contactoNombre`, `contactoTelefono`, `contactoRut`, `direccionTexto`) | `ABIERTO` | `02/12/2026 00:12` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H25-API-02` | Error HTTP 500 en endpoint H28 por restricción de unicidad 084 y cálculo de código fuera de transacción | Regresión / Concurrencia | Integración (E2E) | Alta | Incidente `INC-2026-0006` (`a1000000-0000-4000-8000-000000000006`) ya derivado en `evento_asistencia_social` (`AS-2026-1000`, estado `ASIGNADO`); migración `084` aplicada | `POST /api/eventos-atp/asistencia-social`; Header `Authorization: Bearer <TOKEN_ENCARGADO>`; Payload con `"incidenteId":"a1000000-0000-4000-8000-000000000006"`, `"asistenteSocialId":"00000000-0000-4000-8000-000000000019"`, `"prioridad":"ALTA"` | Rechazo controlado HTTP 409 Conflict informando que el incidente ya posee un evento activo | Respuesta `HTTP 500 Internal Server Error` con `{"message":"Error interno del servidor al procesar la creación del evento de asistencia social."}` por `23505` en `uq_evento_asistencia_social_incidente_activo` | `ABIERTO` | `02/12/2026 00:14` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H25-API-03` | Desincronización severa frente a `origin/develop`, migración duplicada (`052` vs `051`) y prefijos obsoletos (`058`/`059`) | Base de Datos / SCM | Sistema | Alta | Repositorio Git con rama `feature/h25-asignar-asistencia-social-post-incidente` y referencia actualizada `origin/develop` | `git rev-list --count origin/develop ^HEAD`; `diff -u` de `src/lib/db/migrations/` entre `origin/develop` y `HEAD` | Rama basada en `develop` vigente, sin migraciones duplicadas ni regresión de archivos ya corregidos (`073`/`074`) | Rama 162 commits detrás de `origin/develop`; coexisten `051` y `052` duplicadas; persisten `058`/`059` pre-PR#57 en vez de `073`/`074` y faltan `041`,`043`,`045`,`046`,`075` | `ABIERTO` | `02/12/2026 00:14` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H25-API-04` | Inconsistencia de cabecera `X-User-Id` en OpenAPI, mensaje `401` y `docs/api/eventos-atp.md` más `requestBody.required` omitido | Contrato / Seguridad | Integración | Media | Servidor corriendo y spec expuesto en `GET /openapi.json` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social` con Header `X-User-Id: 00000000-0000-4000-8000-000000000003` (sin `Authorization`) + inspección de `GET /openapi.json` | Contrato OpenAPI y docs reflejan solo `Authorization: Bearer <token>` con `requestBody.required: true`, o bien `X-User-Id` resulta aceptado | `HTTP 401` rechazando `X-User-Id`; `GET /openapi.json` sigue publicando parámetro `x-user-id` y omite `requestBody.required: true` | `ABIERTO` | `02/12/2026 00:13` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `CP-H25-API-01` | Rechazar derivación a asistencia social sin cabecera de autenticación | Seguridad (Auth) | Integración (API) | Crítica | Endpoint `POST /api/incidentes/[id]/asistencia-social` activo sin enviar cabecera `Authorization` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Headers `{Content-Type: application/json}`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 401 Unauthorized impidiendo acceso anónimo | `HTTP 401` con mensaje de autenticación requerida | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social |
| `CP-H25-API-02` | Rechazar token JWT Bearer inválido o expirado | Seguridad (Auth) | Integración (API) | Crítica | Token manipulado con firma inválida | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Header `Authorization: Bearer token.invalido.firma`; Body con `asistenteSocialId` válido | HTTP 401 Unauthorized con mensaje `Token de sesión inválido o expirado.` | `HTTP 401` con `{"message":"Token de sesión inválido o expirado."}` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social |
| `CP-H25-API-03` | Rechazar usuario institucional desactivado (`activo = false`) al derivar incidente | Seguridad (Auth) | Integración (API) | Alta | Usuario con rol `ENCARGADO` y columna `usuario.activo = false` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Header `Authorization: Bearer <TOKEN_ENCARGADO_INACTIVO>` | HTTP 401 Unauthorized con mensaje de usuario inactivo | `HTTP 401` con `{"message":"El usuario especificado se encuentra inactivo en la institución."}` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social |
| `CP-H25-API-04` | Denegar derivación a rol `CALL_CENTER` sin permiso `asistencia_social:crear` (CA-7) | Seguridad (RBAC) | Integración (API) | Crítica | Usuario activo con rol `CALL_CENTER` sin permiso `asistencia_social:crear` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Header `Authorization: Bearer <TOKEN_CALL_CENTER>` | HTTP 403 Forbidden detallando el permiso requerido `asistencia_social:crear` | `HTTP 403` con `{"message":"No cuenta con el permiso requerido: asistencia_social:crear"}` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social |
| `CP-H25-API-05` | Denegar derivación a rol `ASISTENTE_SOCIAL` sin permiso `asistencia_social:crear` (CA-7) | Seguridad (RBAC) | Integración (API) | Alta | Usuario activo con rol `ASISTENTE_SOCIAL` sin permiso `asistencia_social:crear` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Header `Authorization: Bearer <TOKEN_ASISTENTE_SOCIAL>` | HTTP 403 Forbidden impidiendo autoasignación directa por carecer de `asistencia_social:crear` | `HTTP 403` con `{"message":"No cuenta con el permiso requerido: asistencia_social:crear"}` | `APROBADO` | `02/12/2026 00:12` | `—` | test(asistencia-social): agregar pruebas unitarias de repositorio, servicio, ruta, sockets y openapi (H25) |
| `CP-H25-API-06` | Listar asistentes sociales disponibles para selector modal del Encargado (CA-2) | Funcional | Integración (API) | Alta | Al menos 2 usuarios con rol `ASISTENTE_SOCIAL` en estado `disponible` (uno adicional en `descanso` y otro `activo = false` excluidos) | `GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible`; Header `Authorization: Bearer <TOKEN_ENCARGADO>` | HTTP 200 devolviendo únicamente asistentes sociales activos en estado `disponible` con `casos_fibe_asignados` actualizado | `HTTP 200` retornando `total: 2` (`Marcos Araya Muñoz` con `casos_fibe_asignados: 0->2` y `Claudia Rojas Vidal` con `1->3`), excluyendo personal en `descanso` o inactivo | `APROBADO` | `02/12/2026 00:12` | `—` | test(asistencia-social): agregar pruebas unitarias de repositorio, servicio, ruta, sockets y openapi (H25) |
| `CP-H25-API-07` | Rechazar parámetro de ruta `id` con formato no UUID | Validación | Integración (API) | Media | Usuario `ENCARGADO` autenticado con permiso `asistencia_social:crear` | `POST /api/incidentes/no-es-uuid/asistencia-social`; Header `Authorization: Bearer <TOKEN_ENCARGADO>`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 400 Bad Request con campo `id` detallado en `errors` | `HTTP 400` con `{"message":"Identificador de incidente inválido.","errors":[{"campo":"id","mensaje":"El identificador del incidente debe ser un UUID válido"}]}` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social |
| `CP-H25-API-08` | Rechazar cuerpo JSON sintácticamente malformado | Validación | Integración (API) | Media | Usuario `ENCARGADO` autenticado; incidente existente | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Header `Content-Type: application/json`; Body crudo `"{malformado"` | HTTP 400 Bad Request informando JSON inválido | `HTTP 400` con `{"message":"El cuerpo de la solicitud no es un JSON válido."}` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social |
| `CP-H25-API-09` | Rechazar payload con `asistenteSocialId` no UUID y `prioridad` fuera del catálogo Zod | Validación | Integración (API) | Alta | Usuario `ENCARGADO` autenticado; incidente existente | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Body `{"asistenteSocialId":"no-uuid","prioridad":"URGENTE"}` | HTTP 400 Bad Request reportando ambos errores de validación Zod en `errors` | `HTTP 400` con `errors` para `asistenteSocialId` y `prioridad` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-10` | Rechazar derivación para `incidente_id` inexistente en base de datos | Integridad Referencial | Integración (API) | Alta | UUID sintácticamente válido sin registro en tabla `incidente` | `POST /api/incidentes/a1000000-0000-4000-8000-999999999999/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 404 Not Found con mensaje claro de incidente no encontrado | `HTTP 404` con `{"message":"No se encontró ningún incidente con el identificador proporcionado."}` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-11` | Rechazar derivación hacia `asistenteSocialId` inexistente en tabla `usuario` | Integridad Referencial | Integración (API) | Alta | Incidente `RESUELTO` elegible; UUID inexistente en `usuario` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-999999999999"}` | HTTP 404 Not Found informando asistente social inexistente | `HTTP 404` con `{"message":"El asistente social especificado no existe."}` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-12` | Rechazar derivación de incidente en estado ICS `EN_ATENCION` | Regla de Negocio (ICS) | Integración (API) | Crítica | Incidente `a1000000-0000-4000-8000-000000000004` con `estado = 'EN_ATENCION'` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000004/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 409 Conflict exigiendo estado `RESUELTO` e informando estado actual `'EN_ATENCION'` | `HTTP 409` con `{"message":"Solo es posible derivar incidentes en estado RESUELTO (estado actual: 'EN_ATENCION')."}` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-13` | Rechazar derivación de incidente en estado ICS `NO_ABORDABLE` | Regla de Negocio (ICS) | Integración (API) | Alta | Incidente `a1000000-0000-4000-8000-000000000007` con `estado = 'NO_ABORDABLE'` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000007/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 409 Conflict exigiendo estado `RESUELTO` e informando `'NO_ABORDABLE'` | `HTTP 409` con `{"message":"Solo es posible derivar incidentes en estado RESUELTO (estado actual: 'NO_ABORDABLE')."}` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-14` | Rechazar incidente `RESUELTO` sin personas damnificadas (`0`) ni marca `requiere_asistencia_social = true` (CA-1) | Regla de Negocio | Integración (API) | Crítica | Incidente `INC-2026-0008` (`RESUELTO`, `requiere_asistencia_social = false`, `personas_afectadas = 0`) | `POST /api/incidentes/a1000000-0000-4000-8000-000000000008/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 409 Conflict indicando ausencia de personas afectadas o marca FIBE | `HTTP 409` con `{"message":"El incidente resuelto no registra personas afectadas ni marca de requerimiento de asistencia social (FIBE)."}` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-15` | Rechazar asignación a usuario cuyo rol no corresponde a `ASISTENTE_SOCIAL` (CA-2) | Regla de Negocio | Integración (API) | Alta | Incidente `RESUELTO` elegible; usuario destino con rol `ENCARGADO` (`00000000-0000-4000-8000-000000000003`) | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000003"}` | HTTP 409 Conflict indicando rol inválido o inactividad | `HTTP 409` con `{"message":"El usuario seleccionado no está activo o no posee el rol ASISTENTE_SOCIAL."}` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-16` | Rechazar asignación a asistente social en `estado_operativo = 'descanso'` (CA-2) | Regla de Negocio | Integración (API) | Crítica | Asistente social activo con `estado_operativo = 'descanso'` (`00000000-0000-4000-8000-000000000021`) | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000021"}` | HTTP 409 Conflict exigiendo disponibilidad (`disponible`) | `HTTP 409` con `{"message":"El asistente social seleccionado se encuentra en estado 'descanso' y debe estar 'disponible'."}` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-17` | Rechazar asignación a asistente social con `usuario.activo = false` (CA-2) | Regla de Negocio | Integración (API) | Alta | Asistente social con rol `ASISTENTE_SOCIAL` pero `activo = false` (`00000000-0000-4000-8000-000000000022`) | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000022"}` | HTTP 409 Conflict rechazando profesional inactivo | `HTTP 409` con `{"message":"El usuario seleccionado no está activo o no posee el rol ASISTENTE_SOCIAL."}` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-18` | Rechazar derivación cuando el incidente ya posee evento social avanzado (`EN_EVALUACION_FIBE`) | Integridad de Flujo | Integración (API) | Alta | Incidente `INC-QA-H25-03` vinculado a `AS-2026-0999` en estado `EN_EVALUACION_FIBE` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000023/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000020"}` | HTTP 409 Conflict impidiendo sobrescribir o reasignar evento en evaluación FIBE | `HTTP 409` con `{"message":"El incidente ya posee un evento de asistencia social (AS-2026-0999) en estado 'EN_EVALUACION_FIBE' y no puede reasignarse por esta vía."}` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-19` | Derivar incidente `RESUELTO` con afectación creando `evento_asistencia_social` en `ASIGNADO` y bitácora `mision_hito` (CA-3, CA-6) | Funcional (Happy Path) | Integración (E2E) | Crítica | Incidente `INC-2026-0006` (`RESUELTO`, 4 personas afectadas, contacto `Juan Pérez González`, misión `MIS-2026-0004` y reporte final); asistente `Claudia Rojas Vidal` disponible | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019","prioridad":"ALTA","observaciones":"Priorizar visita domiciliaria para FIBE por pérdida de enseres."}` | HTTP 201 `accion: "CREADO"`, estado `ASIGNADO`, copia exacta de contacto/ubicación/familia, e inserción de hito `DERIVACION_ASISTENCIA_SOCIAL` en `mision_hito` | `HTTP 201` generando `AS-2026-1000`, `estado: "ASIGNADO"`, `personasAfectadas: 4`, `familiasAfectadas: 1`, `contactoNombre: "Juan Pérez González"`, `direccionTexto: "Av. Pedro Montt 1100, Valdivia"`, y registro `DERIVACION_ASISTENCIA_SOCIAL` persistido en PostgreSQL | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-20` | Reasignar asistente social sobre incidente ya derivado en estado `ASIGNADO` (actualización idempotente, CA-3, CA-6) | Funcional (Idempotencia) | Integración (E2E) | Alta | Incidente `INC-2026-0006` con `AS-2026-1000` en estado `ASIGNADO`; segundo asistente social `Marcos Araya Muñoz` disponible | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Header `Authorization: Bearer <TOKEN_ADMIN>`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000020","prioridad":"MEDIA","observaciones":"Reasignado por carga operativa."}` | HTTP 200 `accion: "ACTUALIZADO"`, conserva `codigo = AS-2026-1000` e `id`, actualiza profesional/prioridad y agrega nuevo `mision_hito` | `HTTP 200` manteniendo `AS-2026-1000`, actualizando a `Marcos Araya Muñoz` y `prioridad: "MEDIA"`, y persistiendo segundo hito `ACTUALIZADO` en `mision_hito` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-21` | Derivar incidente `RESUELTO` elegible únicamente por `personas_afectadas > 0` con activación automática de `requiere_asistencia_social` (CA-1) | Funcional | Integración (E2E) | Alta | Incidente `INC-QA-H25-01` en `RESUELTO` con `requiere_asistencia_social = false` y `personas_afectadas = 3` (reporte terreno con `personasAfectadas = 3`) | `POST /api/incidentes/a1000000-0000-4000-8000-000000000021/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 201 `accion: "CREADO"`, hereda prioridad `ALTA` del incidente y actualiza `incidente.requiere_asistencia_social = true` en BD | `HTTP 201` creando `AS-2026-1001` (`personasAfectadas: 3`, `familiasAfectadas: 1`, `prioridad: "ALTA"`) y confirmado `requiere_asistencia_social = t` en PostgreSQL y Kanban | `APROBADO` | `02/12/2026 00:12` | `—` | feat(incidentes,misiones): exponer afectacion, bitacora y derivacion social en kanban y cierre de cuadrilla |
| `CP-H25-API-22` | Derivar incidente `RESUELTO` con marca social y sin misiones previas asociadas (CA-6 borde) | Caso de Borde | Integración (E2E) | Media | Incidente `INC-QA-H25-02` en `RESUELTO`, `requiere_asistencia_social = true`, `0` filas en `mision` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000022/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 201 creando `AS-2026-1002` con `hito: null` sin fallar por ausencia de `mision_id` | `HTTP 201` creando `AS-2026-1002`, `hito: null` y advertencia controlada en log servidor `[HU-25]` | `APROBADO` | `02/12/2026 00:12` | `—` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-23` | Exposición de `personasAfectadas`, `eventoAsistenciaSocial` y `bitacoraHitos` en Kanban, detalle de incidente y listado FIBE (CA-1, CA-6) | Funcional | Integración (API) | Alta | Incidentes resueltos `INC-2026-0006`, `INC-QA-H25-01..04` consultados antes y después de derivar | `GET /api/incidentes?estado=RESUELTO`, `GET /api/incidentes/a1000000-0000-4000-8000-000000000006` y `GET /api/eventos-atp/asistencia-social?incidenteId=a1000000-0000-4000-8000-000000000006` | HTTP 200 exponiendo `personasAfectadas`, `eventoAsistenciaSocial` en Kanban/detalle, `bitacoraHitos` con `DERIVACION_ASISTENCIA_SOCIAL` y caso `AS-2026-1000` en bandeja social | `HTTP 200` en los 3 endpoints validando todos los campos de contrato esperados tras derivación | `APROBADO` | `02/12/2026 00:12` | `—` | feat(incidentes,misiones): exponer afectacion, bitacora y derivacion social en kanban y cierre de cuadrilla |
| `CP-H25-API-24` | Serialización transaccional ante peticiones concurrentes sobre HU-25 (`FOR UPDATE`), exclusión de Albergues/DIDECO (CA-4 / §3.5) y build/suite limpia | Concurrencia / Calidad | Sistema / Unitaria | Crítica | Incidente `INC-QA-H25-04` elegible sin evento previo; repositorios `src/`, `docs/` disponibles para verificación | `Promise.all` de 2 `POST /api/incidentes/a1000000-0000-4000-8000-000000000024/asistencia-social` simultáneos + `rg -in -e albergue -e dideco src/ docs/` + `npm test -- --run` + `tsc --noEmit` | Exactamente una creación `201` y una actualización `200` sin duplicados en `evento_asistencia_social`, cero módulos de Albergues/DIDECO, 100% tests y tipos sin errores | Concurrencia resultó en HTTP `201` + `200` con fila única `AS-2026-1003` en BD; `rg` confirma solo cláusulas de exclusión en docs; `114/114` archivos (`1114/1114` tests), `tsc` y `lint` (0 errores) | `APROBADO` | `02/12/2026 00:16` | `—` | feat(db): agregar migracion 084 con indice unico parcial de asistencia social por incidente |

---

## 4. Bloque TSV para Importación a Planilla de Control (Google Sheets)

Contenido tabulado de 13 columnas compatible con importación directa en hoja de cálculo desde la columna A.

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H25-API-01	Emisión WebSocket global sin aislamiento de salas, multiplicidad N+1 por socket y fuga de PII en asistencia social	Seguridad / Integración	Integración (E2E)	Crítica	Servidor src/server.ts con Redis y Socket.io activos; cliente operativo en salas encargado, asistente_social, sala:encargados y cliente ciudadano en sala:seguimiento:10000001	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Header Authorization: Bearer <TOKEN_ENCARGADO>; Payload {"asistenteSocialId":"00000000-0000-4000-8000-000000000019","prioridad":"ALTA"}	Un evento asistencia_social:creada único por socket en salas autorizadas (asistente_social, encargado), sin difusión global a sockets ciudadanos	Socket operativo recibe 4x asistencia_social:creada (+ 4x asistencia_social:actualizada en reasignación); socket ciudadano recibe evento con PII (contactoNombre, contactoTelefono, contactoRut, direccionTexto)	ABIERTO	02/12/2026 00:12	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H25-API-02	Error HTTP 500 en endpoint H28 por restricción de unicidad 084 y cálculo de código fuera de transacción	Regresión / Concurrencia	Integración (E2E)	Alta	Incidente INC-2026-0006 (a1000000-0000-4000-8000-000000000006) ya derivado en evento_asistencia_social (AS-2026-1000, estado ASIGNADO); migración 084 aplicada	POST /api/eventos-atp/asistencia-social; Header Authorization: Bearer <TOKEN_ENCARGADO>; Payload con incidenteId=a1000000-0000-4000-8000-000000000006, asistenteSocialId=00000000-0000-4000-8000-000000000019, prioridad=ALTA	Rechazo controlado HTTP 409 Conflict informando que el incidente ya posee un evento activo	Respuesta HTTP 500 Internal Server Error con {"message":"Error interno del servidor al procesar la creación del evento de asistencia social."} por 23505 en uq_evento_asistencia_social_incidente_activo	ABIERTO	02/12/2026 00:14	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H25-API-03	Desincronización severa frente a origin/develop, migración duplicada (052 vs 051) y prefijos obsoletos (058/059)	Base de Datos / SCM	Sistema	Alta	Repositorio Git con rama feature/h25-asignar-asistencia-social-post-incidente y referencia actualizada origin/develop	git rev-list --count origin/develop ^HEAD; diff -u de src/lib/db/migrations/ entre origin/develop y HEAD	Rama basada en develop vigente, sin migraciones duplicadas ni regresión de archivos ya corregidos (073/074)	Rama 162 commits detrás de origin/develop; coexisten 051 y 052 duplicadas; persisten 058/059 pre-PR#57 en vez de 073/074 y faltan 041, 043, 045, 046 y 075	ABIERTO	02/12/2026 00:14	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H25-API-04	Inconsistencia de cabecera X-User-Id en OpenAPI, mensaje 401 y docs/api/eventos-atp.md más requestBody.required omitido	Contrato / Seguridad	Integración	Media	Servidor corriendo y spec expuesto en GET /openapi.json	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social con Header X-User-Id: 00000000-0000-4000-8000-000000000003 (sin Authorization) + inspección de GET /openapi.json	Contrato OpenAPI y docs reflejan solo Authorization: Bearer <token> con requestBody.required: true, o bien X-User-Id resulta aceptado	HTTP 401 rechazando X-User-Id; GET /openapi.json sigue publicando parámetro x-user-id y omite requestBody.required: true	ABIERTO	02/12/2026 00:13	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H25-API-01	Rechazar derivación a asistencia social sin cabecera de autenticación	Seguridad (Auth)	Integración (API)	Crítica	Endpoint POST /api/incidentes/[id]/asistencia-social activo sin enviar cabecera Authorization	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Headers {Content-Type: application/json}; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 401 Unauthorized impidiendo acceso anónimo	HTTP 401 con mensaje de autenticación requerida	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social
CP-H25-API-02	Rechazar token JWT Bearer inválido o expirado	Seguridad (Auth)	Integración (API)	Crítica	Token manipulado con firma inválida	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Header Authorization: Bearer token.invalido.firma; Body con asistenteSocialId válido	HTTP 401 Unauthorized con mensaje Token de sesión inválido o expirado.	HTTP 401 con {"message":"Token de sesión inválido o expirado."}	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social
CP-H25-API-03	Rechazar usuario institucional desactivado (activo = false) al derivar incidente	Seguridad (Auth)	Integración (API)	Alta	Usuario con rol ENCARGADO y columna usuario.activo = false	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Header Authorization: Bearer <TOKEN_ENCARGADO_INACTIVO>	HTTP 401 Unauthorized con mensaje de usuario inactivo	HTTP 401 con {"message":"El usuario especificado se encuentra inactivo en la institución."}	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social
CP-H25-API-04	Denegar derivación a rol CALL_CENTER sin permiso asistencia_social:crear (CA-7)	Seguridad (RBAC)	Integración (API)	Crítica	Usuario activo con rol CALL_CENTER sin permiso asistencia_social:crear	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Header Authorization: Bearer <TOKEN_CALL_CENTER>	HTTP 403 Forbidden detallando el permiso requerido asistencia_social:crear	HTTP 403 con {"message":"No cuenta con el permiso requerido: asistencia_social:crear"}	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social
CP-H25-API-05	Denegar derivación a rol ASISTENTE_SOCIAL sin permiso asistencia_social:crear (CA-7)	Seguridad (RBAC)	Integración (API)	Alta	Usuario activo con rol ASISTENTE_SOCIAL sin permiso asistencia_social:crear	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Header Authorization: Bearer <TOKEN_ASISTENTE_SOCIAL>	HTTP 403 Forbidden impidiendo autoasignación directa por carecer de asistencia_social:crear	HTTP 403 con {"message":"No cuenta con el permiso requerido: asistencia_social:crear"}	APROBADO	02/12/2026 00:12	—	test(asistencia-social): agregar pruebas unitarias de repositorio, servicio, ruta, sockets y openapi (H25)
CP-H25-API-06	Listar asistentes sociales disponibles para selector modal del Encargado (CA-2)	Funcional	Integración (API)	Alta	Al menos 2 usuarios con rol ASISTENTE_SOCIAL en estado disponible (uno adicional en descanso y otro activo = false excluidos)	GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible; Header Authorization: Bearer <TOKEN_ENCARGADO>	HTTP 200 devolviendo únicamente asistentes sociales activos en estado disponible con casos_fibe_asignados actualizado	HTTP 200 retornando total: 2 (Marcos Araya Muñoz con casos_fibe_asignados: 0->2 y Claudia Rojas Vidal con 1->3), excluyendo personal en descanso o inactivo	APROBADO	02/12/2026 00:12	—	test(asistencia-social): agregar pruebas unitarias de repositorio, servicio, ruta, sockets y openapi (H25)
CP-H25-API-07	Rechazar parámetro de ruta id con formato no UUID	Validación	Integración (API)	Media	Usuario ENCARGADO autenticado con permiso asistencia_social:crear	POST /api/incidentes/no-es-uuid/asistencia-social; Header Authorization: Bearer <TOKEN_ENCARGADO>; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 400 Bad Request con campo id detallado en errors	HTTP 400 con {"message":"Identificador de incidente inválido.","errors":[{"campo":"id","mensaje":"El identificador del incidente debe ser un UUID válido"}]}	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social
CP-H25-API-08	Rechazar cuerpo JSON sintácticamente malformado	Validación	Integración (API)	Media	Usuario ENCARGADO autenticado; incidente existente	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Header Content-Type: application/json; Body crudo "{malformado"	HTTP 400 Bad Request informando JSON inválido	HTTP 400 con {"message":"El cuerpo de la solicitud no es un JSON válido."}	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social
CP-H25-API-09	Rechazar payload con asistenteSocialId no UUID y prioridad fuera del catálogo Zod	Validación	Integración (API)	Alta	Usuario ENCARGADO autenticado; incidente existente	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Body {"asistenteSocialId":"no-uuid","prioridad":"URGENTE"}	HTTP 400 Bad Request reportando ambos errores de validación Zod en errors	HTTP 400 con errors para asistenteSocialId y prioridad	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-10	Rechazar derivación para incidente_id inexistente en base de datos	Integridad Referencial	Integración (API)	Alta	UUID sintácticamente válido sin registro en tabla incidente	POST /api/incidentes/a1000000-0000-4000-8000-999999999999/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 404 Not Found con mensaje claro de incidente no encontrado	HTTP 404 con {"message":"No se encontró ningún incidente con el identificador proporcionado."}	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-11	Rechazar derivación hacia asistenteSocialId inexistente en tabla usuario	Integridad Referencial	Integración (API)	Alta	Incidente RESUELTO elegible; UUID inexistente en usuario	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-999999999999"}	HTTP 404 Not Found informando asistente social inexistente	HTTP 404 con {"message":"El asistente social especificado no existe."}	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-12	Rechazar derivación de incidente en estado ICS EN_ATENCION	Regla de Negocio (ICS)	Integración (API)	Crítica	Incidente a1000000-0000-4000-8000-000000000004 con estado = 'EN_ATENCION'	POST /api/incidentes/a1000000-0000-4000-8000-000000000004/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 409 Conflict exigiendo estado RESUELTO e informando estado actual 'EN_ATENCION'	HTTP 409 con {"message":"Solo es posible derivar incidentes en estado RESUELTO (estado actual: 'EN_ATENCION')."}	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-13	Rechazar derivación de incidente en estado ICS NO_ABORDABLE	Regla de Negocio (ICS)	Integración (API)	Alta	Incidente a1000000-0000-4000-8000-000000000007 con estado = 'NO_ABORDABLE'	POST /api/incidentes/a1000000-0000-4000-8000-000000000007/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 409 Conflict exigiendo estado RESUELTO e informando 'NO_ABORDABLE'	HTTP 409 con {"message":"Solo es posible derivar incidentes en estado RESUELTO (estado actual: 'NO_ABORDABLE')."}	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-14	Rechazar incidente RESUELTO sin personas damnificadas (0) ni marca requiere_asistencia_social = true (CA-1)	Regla de Negocio	Integración (API)	Crítica	Incidente INC-2026-0008 (RESUELTO, requiere_asistencia_social = false, personas_afectadas = 0)	POST /api/incidentes/a1000000-0000-4000-8000-000000000008/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 409 Conflict indicando ausencia de personas afectadas o marca FIBE	HTTP 409 con {"message":"El incidente resuelto no registra personas afectadas ni marca de requerimiento de asistencia social (FIBE)."}	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-15	Rechazar asignación a usuario cuyo rol no corresponde a ASISTENTE_SOCIAL (CA-2)	Regla de Negocio	Integración (API)	Alta	Incidente RESUELTO elegible; usuario destino con rol ENCARGADO (00000000-0000-4000-8000-000000000003)	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000003"}	HTTP 409 Conflict indicando rol inválido o inactividad	HTTP 409 con {"message":"El usuario seleccionado no está activo o no posee el rol ASISTENTE_SOCIAL."}	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-16	Rechazar asignación a asistente social en estado_operativo = 'descanso' (CA-2)	Regla de Negocio	Integración (API)	Crítica	Asistente social activo con estado_operativo = 'descanso' (00000000-0000-4000-8000-000000000021)	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000021"}	HTTP 409 Conflict exigiendo disponibilidad (disponible)	HTTP 409 con {"message":"El asistente social seleccionado se encuentra en estado 'descanso' y debe estar 'disponible'."}	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-17	Rechazar asignación a asistente social con usuario.activo = false (CA-2)	Regla de Negocio	Integración (API)	Alta	Asistente social con rol ASISTENTE_SOCIAL pero activo = false (00000000-0000-4000-8000-000000000022)	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000022"}	HTTP 409 Conflict rechazando profesional inactivo	HTTP 409 con {"message":"El usuario seleccionado no está activo o no posee el rol ASISTENTE_SOCIAL."}	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-18	Rechazar derivación cuando el incidente ya posee evento social avanzado (EN_EVALUACION_FIBE)	Integridad de Flujo	Integración (API)	Alta	Incidente INC-QA-H25-03 vinculado a AS-2026-0999 en estado EN_EVALUACION_FIBE	POST /api/incidentes/a1000000-0000-4000-8000-000000000023/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000020"}	HTTP 409 Conflict impidiendo sobrescribir o reasignar evento en evaluación FIBE	HTTP 409 con {"message":"El incidente ya posee un evento de asistencia social (AS-2026-0999) en estado 'EN_EVALUACION_FIBE' y no puede reasignarse por esta vía."}	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-19	Derivar incidente RESUELTO con afectación creando evento_asistencia_social en ASIGNADO y bitácora mision_hito (CA-3, CA-6)	Funcional (Happy Path)	Integración (E2E)	Crítica	Incidente INC-2026-0006 (RESUELTO, 4 personas afectadas, contacto Juan Pérez González, misión MIS-2026-0004 y reporte final); asistente Claudia Rojas Vidal disponible	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019","prioridad":"ALTA","observaciones":"Priorizar visita domiciliaria para FIBE por pérdida de enseres."}	HTTP 201 accion: CREADO, estado ASIGNADO, copia exacta de contacto/ubicación/familia, e inserción de hito DERIVACION_ASISTENCIA_SOCIAL en mision_hito	HTTP 201 generando AS-2026-1000, estado ASIGNADO, personasAfectadas=4, familiasAfectadas=1, contactoNombre=Juan Pérez González, direccionTexto=Av. Pedro Montt 1100, Valdivia, y registro DERIVACION_ASISTENCIA_SOCIAL persistido en PostgreSQL	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-20	Reasignar asistente social sobre incidente ya derivado en estado ASIGNADO (actualización idempotente, CA-3, CA-6)	Funcional (Idempotencia)	Integración (E2E)	Alta	Incidente INC-2026-0006 con AS-2026-1000 en estado ASIGNADO; segundo asistente social Marcos Araya Muñoz disponible	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Header Authorization: Bearer <TOKEN_ADMIN>; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000020","prioridad":"MEDIA","observaciones":"Reasignado por carga operativa."}	HTTP 200 accion: ACTUALIZADO, conserva codigo=AS-2026-1000 e id, actualiza profesional/prioridad y agrega nuevo mision_hito	HTTP 200 manteniendo AS-2026-1000, actualizando a Marcos Araya Muñoz y prioridad MEDIA, y persistiendo segundo hito ACTUALIZADO en mision_hito	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-21	Derivar incidente RESUELTO elegible únicamente por personas_afectadas > 0 con activación automática de requiere_asistencia_social (CA-1)	Funcional	Integración (E2E)	Alta	Incidente INC-QA-H25-01 en RESUELTO con requiere_asistencia_social = false y personas_afectadas = 3 (reporte terreno con personasAfectadas = 3)	POST /api/incidentes/a1000000-0000-4000-8000-000000000021/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 201 accion: CREADO, hereda prioridad ALTA del incidente y actualiza incidente.requiere_asistencia_social = true en BD	HTTP 201 creando AS-2026-1001 (personasAfectadas=3, familiasAfectadas=1, prioridad=ALTA) y confirmado requiere_asistencia_social = t en PostgreSQL y Kanban	APROBADO	02/12/2026 00:12	—	feat(incidentes,misiones): exponer afectacion, bitacora y derivacion social en kanban y cierre de cuadrilla
CP-H25-API-22	Derivar incidente RESUELTO con marca social y sin misiones previas asociadas (CA-6 borde)	Caso de Borde	Integración (E2E)	Media	Incidente INC-QA-H25-02 en RESUELTO, requiere_asistencia_social = true, 0 filas en mision	POST /api/incidentes/a1000000-0000-4000-8000-000000000022/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 201 creando AS-2026-1002 con hito: null sin fallar por ausencia de mision_id	HTTP 201 creando AS-2026-1002, hito: null y advertencia controlada en log servidor [HU-25]	APROBADO	02/12/2026 00:12	—	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-23	Exposición de personasAfectadas, eventoAsistenciaSocial y bitacoraHitos en Kanban, detalle de incidente y listado FIBE (CA-1, CA-6)	Funcional	Integración (API)	Alta	Incidentes resueltos INC-2026-0006, INC-QA-H25-01..04 consultados antes y después de derivar	GET /api/incidentes?estado=RESUELTO, GET /api/incidentes/a1000000-0000-4000-8000-000000000006 y GET /api/eventos-atp/asistencia-social?incidenteId=a1000000-0000-4000-8000-000000000006	HTTP 200 exponiendo personasAfectadas, eventoAsistenciaSocial en Kanban/detalle, bitacoraHitos con DERIVACION_ASISTENCIA_SOCIAL y caso AS-2026-1000 en bandeja social	HTTP 200 en los 3 endpoints validando todos los campos de contrato esperados tras derivación	APROBADO	02/12/2026 00:12	—	feat(incidentes,misiones): exponer afectacion, bitacora y derivacion social en kanban y cierre de cuadrilla
CP-H25-API-24	Serialización transaccional ante peticiones concurrentes sobre HU-25 (FOR UPDATE), exclusión de Albergues/DIDECO (CA-4 / §3.5) y build/suite limpia	Concurrencia / Calidad	Sistema / Unitaria	Crítica	Incidente INC-QA-H25-04 elegible sin evento previo; repositorios src/, docs/ disponibles para verificación	Promise.all de 2 POST /api/incidentes/a1000000-0000-4000-8000-000000000024/asistencia-social simultáneos + rg -in -e albergue -e dideco src/ docs/ + npm test -- --run + tsc --noEmit	Exactamente una creación 201 y una actualización 200 sin duplicados en evento_asistencia_social, cero módulos de Albergues/DIDECO, 100% tests y tipos sin errores	Concurrencia resultó en HTTP 201 + 200 con fila única AS-2026-1003 en BD; rg confirma solo cláusulas de exclusión en docs; 114/114 archivos (1114/1114 tests), tsc y lint (0 errores)	APROBADO	02/12/2026 00:16	—	feat(db): agregar migracion 084 con indice unico parcial de asistencia social por incidente
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables

### 5.1 Pruebas Automatizadas con Vitest, Compilación y Linter

#### 1) Ejecución focalizada en archivos impactados por HU-25

```bash
npx vitest run \
  src/modules/eventos-atp/__tests__/asistencia-social-derivar.repository.test.ts \
  src/modules/eventos-atp/__tests__/asistencia-social.service.test.ts \
  src/modules/eventos-atp/__tests__/asistencia-social.schema.test.ts \
  'src/app/api/incidentes/[id]/asistencia-social/__tests__/route.test.ts' \
  src/app/api/personal/__tests__/personal-asistentes.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  src/lib/db/migrations/__tests__/084_evento_asistencia_social_incidente_unicidad.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.service.test.ts
```

Salida real observada:

```text
 ✓ src/lib/socket/__tests__/socket-rooms.test.ts (4 tests) 20ms
 ✓ src/modules/incidentes/__tests__/incidente-kanban.service.test.ts (9 tests) 21ms
 ✓ src/lib/db/migrations/__tests__/084_evento_asistencia_social_incidente_unicidad.test.ts (2 tests) 6ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social.schema.test.ts (12 tests) 33ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social-derivar.repository.test.ts (7 tests) 21ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social.service.test.ts (16 tests) 46ms
 ✓ src/app/api/incidentes/[id]/asistencia-social/__tests__/route.test.ts (7 tests) 43ms
 ✓ src/app/api/personal/__tests__/personal-asistentes.test.ts (5 tests) 35ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 294ms

 Test Files  9 passed (9)
      Tests  63 passed (63)
```

Ejecución complementaria de archivos modificados en cierre de misión y sockets:

```bash
npx vitest run \
  src/modules/misiones/__tests__/mision-cerrar.repository.test.ts \
  src/modules/misiones/__tests__/mision-cerrar.schema.test.ts \
  src/lib/socket/__tests__/evento-atp.test.ts
```

Salida real observada:

```text
 ✓ src/lib/socket/__tests__/evento-atp.test.ts (1 test) 9ms
 ✓ src/modules/misiones/__tests__/mision-cerrar.schema.test.ts (8 tests) 23ms
 ✓ src/modules/misiones/__tests__/mision-cerrar.repository.test.ts (11 tests) 25ms

 Test Files  3 passed (3)
      Tests  20 passed (20)
```

#### 2) Filtro por etiqueta `HU-25` y suite completa de regresión

```bash
npm test -- --run -t "HU-25|asistenciaSocial|asistencia_social:creada|084"
```

Resultado: `Test Files  9 passed | 105 skipped (114)`, `Tests  24 passed | 1090 skipped (1114)`.

```bash
npm test -- --run
```

Resultado final de regresión completa: `Test Files  114 passed (114)`, `Tests  1114 passed (1114)` (0 fallos, 0 omitidos).

#### 3) Validación de tipos, linter y cumplimiento de Regla §3.5 (Exclusión de Albergues y DIDECO)

```bash
npx next typegen && npx tsc --noEmit
```

Resultado: `✓ Types generated successfully` y salida limpia (`exit code 0`).

```bash
npm run lint
```

Resultado: `✖ 2 problems (0 errors, 2 warnings)` (advertencias preexistentes no bloqueantes en `src/app/api/incidentes/[id]/tipologia/__tests__/route.test.ts` y `src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts`).

```bash
rg -in "albergue|dideco" src/ docs/api/ docs/database/
```

Resultado: cero coincidencias en `src/`; únicamente cláusulas documentales explícitas de exclusión en `docs/api/eventos-atp.md` (línea 1280) y `docs/database/README.md` (línea 758).

---

### 5.2 Reproducción mediante `cURL`, SQL e Inspección Socket.io

> **Preparación de variables de sesión (entorno local con `JWT_SECRET` configurado en `.env`):**
> El esquema semilla inicial (`001_seguridad_y_organizacion_base.ts`) define un hash marcador por defecto en `usuario.password_hash`, por lo que en entornos QA sin contraseña en claro se firma el JWT institucional HS256 con el mismo algoritmo de `src/modules/seguridad/jwt.ts`:

```bash
export BASE_URL="http://localhost:3099"

export TOKEN_ENCARGADO=$(node -e '
const crypto = require("node:crypto");
const secret = process.env.JWT_SECRET || "super-secreto-seguridad-sgrai-valdivia-2026-min-32-chars";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const h = b64({ alg: "HS256", typ: "JWT" });
const now = Math.floor(Date.now() / 1000);
const p = b64({
  sub: "00000000-0000-4000-8000-000000000003",
  rut: "33333333-3",
  email: "encargado@valdivia.cl",
  rolId: "20000000-0000-4000-8000-000000000003",
  rolCodigo: "ENCARGADO",
  rolNombre: "Encargado",
  delegacionId: "30000000-0000-4000-8000-000000000002",
  iat: now,
  exp: now + 7200
});
const s = crypto.createHmac("sha256", secret).update(`${h}.${p}`).digest("base64url");
process.stdout.write(`${h}.${p}.${s}`);
')
```

#### Evidencia de Seguridad, RBAC y Desincronización de Contrato (`AUTH-01`, `BUG-H25-API-04`, `RBAC-01`)

```bash
# Reproducción BUG-H25-API-04: envío exclusivo de X-User-Id según /openapi.json
curl -s -i -X POST \
  "${BASE_URL}/api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social" \
  -H "Content-Type: application/json" \
  -H "X-User-Id: 00000000-0000-4000-8000-000000000003" \
  -d '{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}'
```

Respuesta HTTP real obtenida:

```http
HTTP/1.1 401 Unauthorized
content-type: application/json

{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token> o X-User-Id."}
```

Inspección directa de `GET /openapi.json` en servidor en ejecución:

```json
{
  "summary": "Derivar incidente resuelto a Asistencia Social (FIBE / DGRD) (HU-25)",
  "security": [{ "BearerAuth": [] }],
  "parameters": [
    { "required": true, "name": "id", "in": "path" },
    { "required": false, "name": "authorization", "in": "header" },
    { "required": false, "name": "x-user-id", "in": "header" }
  ],
  "responses": ["200", "201", "400", "401", "403", "404", "409", "500"]
}
```

Rechazo RBAC para `CALL_CENTER` (`CP-H25-API-04`) y `ASISTENTE_SOCIAL` (`CP-H25-API-05`):

```http
HTTP/1.1 403 Forbidden
{"message":"No cuenta con el permiso requerido: asistencia_social:crear"}
```

#### Evidencia Selector de Asistentes Sociales Disponibles (`CP-H25-API-06`)

```bash
curl -s -i "${BASE_URL}/api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible" \
  -H "Authorization: Bearer ${TOKEN_ENCARGADO}"
```

Respuesta HTTP real obtenida (`HTTP 200 OK`):

```json
{
  "data": [
    {
      "usuario_id": "00000000-0000-4000-8000-000000000020",
      "rut": "17.444.556-4",
      "nombres": "Marcos",
      "apellidos": "Araya Muñoz",
      "email": "asistente2.qa@valdivia.cl",
      "usuario_activo": true,
      "estado_operativo": "disponible",
      "rol_codigo": "ASISTENTE_SOCIAL",
      "delegacion_nombre": "Delegación Municipal Norte",
      "casos_fibe_asignados": 2
    },
    {
      "usuario_id": "00000000-0000-4000-8000-000000000019",
      "rut": "17.444.555-6",
      "nombres": "Claudia",
      "apellidos": "Rojas Vidal",
      "email": "asistente.social@valdivia.cl",
      "usuario_activo": true,
      "estado_operativo": "disponible",
      "rol_codigo": "ASISTENTE_SOCIAL",
      "delegacion_nombre": "Delegación Municipal Sur",
      "casos_fibe_asignados": 3
    }
  ],
  "meta": { "total": 2, "page": 1, "limit": 20, "totalPages": 1, "hasNext": false, "hasPrev": false }
}
```

#### Evidencia de Derivación Inicial `201 Created` (`CP-H25-API-19`) y Reasignación `200 OK` (`CP-H25-API-20`)

```bash
# Derivación inicial sobre incidente resuelto INC-2026-0006
curl -s -i -X POST \
  "${BASE_URL}/api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${TOKEN_ENCARGADO}" \
  -d '{
    "asistenteSocialId": "00000000-0000-4000-8000-000000000019",
    "prioridad": "ALTA",
    "observaciones": "Priorizar visita domiciliaria para FIBE por pérdida de enseres."
  }'
```

Respuesta HTTP real obtenida (`HTTP 201 Created`):

```json
{
  "message": "Incidente derivado a Asistencia Social y profesional asignado para levantamiento de ficha FIBE.",
  "accion": "CREADO",
  "data": {
    "id": "f12fd6fe-485a-4b5f-9722-2e4d9ae0126e",
    "codigo": "AS-2026-1000",
    "descripcion": "Desobstrucción de colector principal y extracción de agua mediante motobomba, vía habilitada al 100%\nObservaciones de derivación: Priorizar visita domiciliaria para FIBE por pérdida de enseres.",
    "tipoAfectacion": "Inundación",
    "personasAfectadas": 4,
    "familiasAfectadas": 1,
    "direccionTexto": "Av. Pedro Montt 1100, Valdivia",
    "latitud": -39.831,
    "longitud": -73.238,
    "prioridad": "ALTA",
    "estado": "ASIGNADO",
    "contactoNombre": "Juan Pérez González",
    "contactoTelefono": "+56991112233",
    "contactoRut": "12.345.678-5",
    "delegacionId": "30000000-0000-4000-8000-000000000002",
    "delegacionNombre": "Delegación Municipal Sur",
    "incidenteId": "a1000000-0000-4000-8000-000000000006",
    "incidenteCodigo": "INC-2026-0006",
    "asistenteSocialId": "00000000-0000-4000-8000-000000000019",
    "asistenteSocialNombre": "Claudia Rojas Vidal",
    "detallesEvaluacion": {
      "danosEstimados": "Anegamiento de primer nivel en vivienda colindante."
    },
    "creadoPor": {
      "id": "00000000-0000-4000-8000-000000000003",
      "nombre": "Encargado de Operaciones"
    }
  },
  "hito": {
    "misionId": "d1000000-0000-4000-8000-000000000004",
    "hito": "DERIVACION_ASISTENCIA_SOCIAL",
    "descripcion": "Incidente INC-2026-0006 derivado a Asistencia Social (DGRD / FIBE) mediante evento AS-2026-1000, asignado a Claudia Rojas Vidal. Observaciones: Priorizar visita domiciliaria para FIBE por pérdida de enseres.",
    "registradoPorId": "00000000-0000-4000-8000-000000000003",
    "metadatos": {
      "accion": "CREADO",
      "incidenteId": "a1000000-0000-4000-8000-000000000006",
      "incidenteCodigo": "INC-2026-0006",
      "asistenteSocialId": "00000000-0000-4000-8000-000000000019",
      "familiasAfectadas": 1,
      "personasAfectadas": 4,
      "asistenteSocialNombre": "Claudia Rojas Vidal",
      "eventoAsistenciaSocialId": "f12fd6fe-485a-4b5f-9722-2e4d9ae0126e",
      "eventoAsistenciaSocialCodigo": "AS-2026-1000"
    }
  }
}
```

#### Evidencia de Falla en Regresión sobre Flujo H28 (`BUG-H25-API-02`)

```bash
curl -s -i -X POST \
  "${BASE_URL}/api/eventos-atp/asistencia-social" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${TOKEN_ENCARGADO}" \
  -d '{
    "descripcion": "Intento paralelo H28 sobre incidente ya derivado",
    "tipoAfectacion": "Inundación",
    "personasAfectadas": 4,
    "direccionTexto": "Av. Pedro Montt 1100, Valdivia",
    "latitud": -39.831,
    "longitud": -73.238,
    "prioridad": "ALTA",
    "incidenteId": "a1000000-0000-4000-8000-000000000006",
    "asistenteSocialId": "00000000-0000-4000-8000-000000000019"
  }'
```

Respuesta HTTP real obtenida (`HTTP 500 Internal Server Error`):

```http
HTTP/1.1 500 Internal Server Error
content-type: application/json

{"message":"Error interno del servidor al procesar la creación del evento de asistencia social."}
```

Registro en servidor asociado:

```text
Error al registrar evento de asistencia social: error: duplicate key value violates unique constraint "uq_evento_asistencia_social_incidente_activo"
  code: '23505',
  detail: 'Key (incidente_id)=(a1000000-0000-4000-8000-000000000006) already exists.',
  table: 'evento_asistencia_social',
  constraint: 'uq_evento_asistencia_social_incidente_activo'
```

#### Evidencia WebSocket Observada (`BUG-H25-API-01`)

- **Socket Operativo** (unido a salas `asistente_social`, `encargado`, `sala:encargados`) tras `CP-H25-API-19` (`201`) y `CP-H25-API-20` (`200`):
  - Después de creación (`201`): `SocketEncargado count: 7` (`4x asistencia_social:creada`, `3x incidente:actualizado`).
  - Acumulado después de reasignación (`200`): `SocketEncargado count: 11` (`4x asistencia_social:creada`, `4x asistencia_social:actualizada`, `3x incidente:actualizado`).
- **Socket Ciudadano** (unido exclusivamente a `sala:seguimiento:10000001`):
  - Recibió `asistencia_social:creada`, `asistencia_social:actualizada` e `incidente:actualizado` con `contactoNombre: "Juan Pérez González"`, `contactoTelefono: "+56991112233"`, `contactoRut: "12.345.678-5"` y `direccionTexto: "Av. Pedro Montt 1100, Valdivia"`.

#### Evidencia de Visibilidad en Kanban, Detalle de Incidente y Persistencia PostgreSQL (`CP-H25-API-23`, `CP-H25-API-24`)

```bash
curl -s "${BASE_URL}/api/incidentes?estado=RESUELTO&limite=1" \
  -H "Authorization: Bearer ${TOKEN_ENCARGADO}"
```

Verificación directa de tablas `evento_asistencia_social`, `incidente` y `mision_hito` en PostgreSQL tras la batería completa (incluida prueba de concurrencia simultánea `201` + `200` sobre `INC-QA-H25-04`):

```text
AS-2026-0999|EN_EVALUACION_FIBE|a1000000-0000-4000-8000-000000000023|00000000-0000-4000-8000-000000000019|2|1||||POINT(-73.231 -39.832)|t
AS-2026-1000|ASIGNADO|a1000000-0000-4000-8000-000000000006|00000000-0000-4000-8000-000000000020|4|1|Juan Pérez González|+56991112233|12.345.678-5|POINT(-73.238 -39.831)|t
AS-2026-1001|ASIGNADO|a1000000-0000-4000-8000-000000000021|00000000-0000-4000-8000-000000000019|3|1|María Rodríguez|+56992223344|15.678.901-2|POINT(-73.241 -39.819)|t
AS-2026-1002|ASIGNADO|a1000000-0000-4000-8000-000000000022|00000000-0000-4000-8000-000000000019|0|0|Carlos Muñoz Silva|+56993334455|18.901.234-K|POINT(-73.229 -39.805)|t
AS-2026-1003|ASIGNADO|a1000000-0000-4000-8000-000000000024|00000000-0000-4000-8000-000000000020|0|0|Roberto Gómez Castro|+56995556677|14.567.890-1|POINT(-73.245 -39.815)|t
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (HU-25)

| Criterio de Aceptación (CA) | Cobertura en Backend (`sgrai-api`) | Casos de Prueba Vinculados | Estado Actual en Auditoría |
|---|---|---|---|
| **CA-1:** Incidentes `RESUELTO` con `personas_afectadas > 0` o `requiere_asistencia_social = true` habilitan derivación | `GET /api/incidentes` y `GET /api/incidentes/[id]` exponen `personasAfectadas`, `requiereAsistenciaSocial` y `eventoAsistenciaSocial`; `POST` valida elegibilidad (`409` en caso contrario) y activa `requiere_asistencia_social = true` | `CP-H25-API-12`, `CP-H25-API-13`, `CP-H25-API-14`, `CP-H25-API-21`, `CP-H25-API-23` | **CUMPLIDO** (en capa API; botón/modal UI corresponde a `sgrai-web`) |
| **CA-2:** Selector de profesionales `ASISTENTE_SOCIAL` en estado `disponible` | `GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible` y validación estricta de rol, `activo` y `estado_operativo` al asignar | `CP-H25-API-06`, `CP-H25-API-11`, `CP-H25-API-15`, `CP-H25-API-16`, `CP-H25-API-17` | **CUMPLIDO** |
| **CA-3:** Crear o actualizar `evento_asistencia_social` con `incidente_id`, `asistente_social_id`, estado `ASIGNADO` y copia de contacto/dirección | `derivarIncidenteAAsistenciaSocialRepo` serializado con `FOR UPDATE` + migración `084` (`uq_evento_asistencia_social_incidente_activo`); regresión descubierta en endpoint hermano H28 | `CP-H25-API-18`, `CP-H25-API-19`, `CP-H25-API-20`, `CP-H25-API-24`, `BUG-H25-API-02` | **OBSERVADO** (`BUG-H25-API-02` en regresión H28; `BUG-H25-API-03` en base de migraciones) |
| **CA-4:** Cero referencias a módulos de Albergues ni DIDECO (Regla §3.5 FIBE/DGRD) | Verificación en código fuente, migraciones, esquema OpenAPI y documentación | `CP-H25-API-24` | **CUMPLIDO** |
| **CA-5:** Emisión en tiempo real `asistencia_social:creada` a salas `asistente_social` y `encargado` | `emitirAsistenciaSocialCreada` y `emitirAsistenciaSocialActualizada` en `src/lib/socket/index.ts` | `BUG-H25-API-01` | **FALLIDO** (`BUG-H25-API-01`: difusión global con fuga de PII y N+1 duplicados) |
| **CA-6:** Registro en bitácora del incidente (`mision_hito`) con evento de derivación y profesional asignado | Inserción atómica en `mision_hito` (`DERIVACION_ASISTENCIA_SOCIAL`), exposición en `bitacoraHitos` y manejo seguro `hito: null` sin misiones | `CP-H25-API-19`, `CP-H25-API-20`, `CP-H25-API-22`, `CP-H25-API-23` | **CUMPLIDO** |
| **CA-7:** Permiso RBAC `asistencia_social:crear` requerido en endpoint | Verificación `BearerAuth` + `verificarPermiso(usuarioId, "asistencia_social:crear")` (`401`/`403`) y contrato OpenAPI | `CP-H25-API-01` a `CP-H25-API-05`, `BUG-H25-API-04` | **OBSERVADO** (RBAC efectivo `401`/`403` funcional; contrato OpenAPI/doc desalineado por `BUG-H25-API-04`) |

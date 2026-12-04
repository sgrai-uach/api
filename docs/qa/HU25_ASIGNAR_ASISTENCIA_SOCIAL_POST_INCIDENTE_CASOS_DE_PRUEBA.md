# Documento Formal de Aseguramiento de Calidad (QA) - HU-25: Derivar Incidente Resuelto a Asistencia Social

---

## Ficha Técnica de Auditoría

| Atributo | Detalle |
|---|---|
| **Sistema** | SGRAI — Sistema de Gestión de Recursos para Atención de Incidentes |
| **Organismo Mandante** | Dirección de Gestión de Riesgos de Desastres (DGRD) — Municipalidad de Valdivia |
| **Historia de Usuario** | **HU-25**: Asignar profesional del área social a un incidente resuelto tras constatar afectación a personas en el informe final de terreno |
| **Repositorio / Módulo** | `sgrai-api` (`eventos-atp`, `incidentes`, `misiones`, `recursos-y-personal`, `seguridad`, `socket`, `openapi`, `db`) |
| **Rama Auditada** | `feature/h25-asignar-asistencia-social-post-incidente` (sincronizada con `origin/develop`) |
| **Desarrollador Asignado** | `zetastormy` |
| **Fecha de Auditoría Inicial** | `02/12/2026 00:11 - 00:16` |
| **Fecha de Re-Test Final** | `02/12/2026 18:44 - 18:50` |
| **Versión / Stack Auditado** | `api@0.13.0` — Next.js 16.3.4 (App Router Route Handlers), TypeScript, Kysely, PostgreSQL + PostGIS, Redis Pub/Sub, Socket.io 4.8.3, Zod + OpenAPI 3.0, Vitest 3.2.7 |
| **Estado Final del Dictamen QA** | **🟢 APROBADO — 4 Defectos Subsanados en Re-Test (0 Defectos Abiertos / 100% Pass)** |

---

## 1. Resumen Ejecutivo

Tras la auditoría inicial que detectó cuatro defectos reales (`BUG-H25-API-01` a `BUG-H25-API-04`), el equipo de desarrollo integró `origin/develop` y aplicó los fixes correspondientes en la rama `feature/h25-asignar-asistencia-social-post-incidente`. Durante el ciclo completo de **Re-Test** se verificaron las correcciones a nivel de código fuente, migraciones limpias e incrementales desde `origin/develop`, contrato OpenAPI 3.0, concurrencia en PostgreSQL/PostGIS, aislamiento de salas en WebSocket/Redis y compilación de producción Next.js.

### Cobertura y Resultados Cuantitativos (Re-Test Final)

| Métrica de Calidad | Resultado Re-Test | Observaciones Técnicas |
|---|:---:|---|
| **Total de Registros en Matriz** | **29** | 4 defectos subsanados (`BUG-H25-API-01` a `04`) + 25 casos funcionales, RBAC, validación, concurrencia y borde (`CP-H25-API-01` a `25`) |
| **Casos Aprobados (`APROBADO`)** | **29** | 100% de aprobación tras el Re-Test (`29/29`) |
| **Defectos Abiertos (`ABIERTO`)** | **0** | Todos los defectos reportados pasaron a `CORREGIDO` / `APROBADO` |
| **Suite Completa (`npm test -- --run`)** | **132/132 archivos (`1337/1337` tests)** | 0 fallidos, 0 omitidos |
| **Suite Focalizada HU-25 y Fixes (13 archivos)** | **13/13 archivos (`102/102` tests)** | Incluye repositorio, servicio, Zod, Route Handlers H25/H28, `/api/personal`, Kanban, cierre de misión, migración `084`, salas Socket.io y OpenAPI |
| **Análisis Estático (`tsc --noEmit` y `npm run lint`)** | **0 errores / 0 advertencias** | `npx next typegen && npx tsc --noEmit` y `eslint` finalizan con código 0 |
| **Compilación de Producción (`npm run build`)** | **Exitosa** | Next.js 16.3.4 Turbopack compila sin errores y genera `30/30` páginas estáticas |
| **Migraciones y Seeds (`db:migrate` / `db:seed`)** | **Exitosas (52 migraciones, 11/11 seeds)** | Probado tanto desde base de datos vacía (idempotente) como incremental desde `origin/develop` (`001`–`075` hacia `083`–`084`) |

---

## 2. Registro Técnico de Defectos Detectados y Certificados en Re-Test

| ID Defecto | Descripción Resumida del Hallazgo Inicial | Severidad | Archivos Afectados | Fecha Hallazgo | Commit del Fix (Conventional Commits) | Fecha Re-Test | Estado Final |
|---|---|:---:|---|:---:|---|:---:|:---:|
| `BUG-H25-API-01` | Emisión WebSocket global sin aislamiento de salas, multiplicidad N+1 por socket y fuga de PII ciudadana en `emitirAsistenciaSocialCreada` y `emitirAsistenciaSocialActualizada` | Crítica | `src/lib/socket/index.ts`, `src/lib/socket/__tests__/socket-rooms.test.ts`, `docs/api/eventos-atp.md` | `02/12/2026 00:12` | `fix(socket): aislar salas y eliminar broadcast global en eventos de asistencia social (BUG-H25-API-01)` | `02/12/2026 18:49` | `CORREGIDO` |
| `BUG-H25-API-02` | Error `HTTP 500` por violación no capturada del índice único `uq_evento_asistencia_social_incidente_activo` (migración `084`) y cálculo de código fuera de transacción en flujo HU-28 | Alta | `src/modules/eventos-atp/asistencia-social.repository.ts`, `src/modules/eventos-atp/asistencia-social.service.ts`, `src/app/api/eventos-atp/asistencia-social/route.ts` | `02/12/2026 00:14` | `fix(asistencia-social): ejecutar creacion HU-28 en transaccion y mapear 23505 a 409 (BUG-H25-API-02)` | `02/12/2026 18:49` | `CORREGIDO` |
| `BUG-H25-API-03` | Desincronización severa respecto a `origin/develop` (162 commits detrás), migración duplicada (`052` vs `051`) y colisión de prefijos obsoletos (`058`/`059` vs `073`/`074`) | Alta | Base Git de rama y `src/lib/db/migrations/` | `02/12/2026 00:14` | `chore(merge): sincronizar origin/develop en feature/h25 y depurar migraciones (BUG-H25-API-03)` | `02/12/2026 18:49` | `CORREGIDO` |
| `BUG-H25-API-04` | Contrato OpenAPI, mensaje `HTTP 401` y `docs/api/eventos-atp.md` anunciaban cabecera `X-User-Id` rechazada por `extraerUsuarioId` y omitían `requestBody.required: true` | Media | `src/app/api/incidentes/[id]/asistencia-social/route.ts`, `src/lib/openapi/index.ts`, `docs/api/eventos-atp.md` | `02/12/2026 00:13` | `fix(openapi): exigir BearerAuth y requestBody.required en derivacion social H25 (BUG-H25-API-04)` | `02/12/2026 18:49` | `CORREGIDO` |

### Detalle de Verificación Técnica en Re-Test

#### `BUG-H25-API-01` — Aislamiento Multi-Sala Socket.io y Eliminación de Broadcast Global (`CORREGIDO`)
- **Corrección verificada en código:** `emitirAsistenciaSocialCreada` y `emitirAsistenciaSocialActualizada` en `src/lib/socket/index.ts` (líneas 530–602) reemplazaron el bucle de emisiones individuales y eliminaron `(io as any).emit(...)`, pasando el arreglo de salas directamente a `(io.to(salas) as any).emit(...)`. `src/lib/socket/__tests__/socket-rooms.test.ts` utiliza espías independientes confirmando `expect(globalEmitMock).not.toHaveBeenCalled()` y `docs/api/eventos-atp.md` fue actualizado eliminando la difusión general.
- **Evidencia empírica en vivo:** Con un socket autenticado en 3 salas (`encargado`, `asistente_social`, `sala:encargados`), un socket en `asistente_social`, un socket en `centro_mando` + `administrador` y un socket ciudadano anónimo en `seguimiento:10000006` (cuyo intento de unirse a `encargado` y `sala:encargados` fue bloqueado por el servidor con `ok: false`):
  - Tras `201 Created`: cada socket operativo recibió exactamente **1 evento `asistencia_social:creada`** y el socket ciudadano recibió **`[]` (0 eventos)**, sin fuga de PII.
  - Tras `200 OK` (reasignación): cada socket operativo recibió exactamente **1 `asistencia_social:creada` + 1 `asistencia_social:actualizada`** y el socket ciudadano recibió **`[]` (0 eventos)**.

#### `BUG-H25-API-02` — Transaccionalidad HU-28 y Mapeo a `HTTP 409` ante `uq_evento_asistencia_social_incidente_activo` (`CORREGIDO`)
- **Corrección verificada en código:** `crearEventoAsistenciaSocialService` ejecuta todo el flujo de validación ATP, `generarSiguienteCodigoAsistenciaSocial(trx)` (activando `pg_advisory_xact_lock`) e `insertarEventoAsistenciaSocial(datosParaInsertar, trx)` dentro de `db.transaction()`, verificando existencia previa de evento activo para `incidenteId` y capturando SQLSTATE `23505` en `uq_evento_asistencia_social_incidente_activo` mediante `EventoAsistenciaSocialIncidenteDuplicadoError` mapeado a `HTTP 409`.
- **Evidencia empírica en vivo:**
  - Invocación secuencial `POST /api/eventos-atp/asistencia-social` con `incidenteId` ya derivado (`INC-2026-0006`): **`HTTP 409 Conflict`** con `{"message":"El incidente ya cuenta con un evento de asistencia social activo (AS-2026-1000, estado ASIGNADO)."}`.
  - Concurrencia simultánea (`Promise.all`) sobre un mismo `incidenteId` libre (`INC-QA-H25-05`): **`HTTP 201` (`AS-2026-1005`) y `HTTP 409 Conflict`**, cero `500`.
  - Concurrencia simultánea (`Promise.all`) de 2 eventos autónomos sin `incidenteId`: **`HTTP 201` (`AS-2026-1006`) y `HTTP 201` (`AS-2026-1007`)** con correlativos únicos sin colisión.

#### `BUG-H25-API-03` — Sincronización con `origin/develop` y Depuración de Migraciones (`CORREGIDO`)
- **Corrección verificada en Git y BD:** `git rev-list --count origin/develop ^HEAD` retorna `0`. Fueron eliminadas `052`, `058` y `059` y se incorporaron las migraciones canónicas `041`, `043`, `045`, `046`, `051`, `073`, `074` y `075` de `origin/develop` junto a `083` y `084`.
- **Evidencia empírica en vivo:** Ejecución exitosa de `npm run db:migrate` (52 migraciones desde BD vacía + segunda pasada idempotente), ejecución exitosa de `npm run db:seed` (`11/11` módulos) y prueba de actualización incremental migrando primero `origin/develop` (`001`–`075`) y posteriormente `HEAD` (`083`–`084`) sin errores ni colisión de sufijos.

#### `BUG-H25-API-04` — Alineamiento OpenAPI, Mensaje `401` y Documentación a `BearerAuth` (`CORREGIDO`)
- **Corrección verificada en código y contrato en vivo:** Se removió `x-user-id` y la referencia en el mensaje `401` de `src/app/api/incidentes/[id]/asistencia-social/route.ts`, `src/lib/openapi/index.ts` y `docs/api/eventos-atp.md`, añadiendo `required: true` en `request.body`.
- **Evidencia empírica en vivo:**
  - `POST /api/incidentes/{id}/asistencia-social` enviando solo `X-User-Id` responde `HTTP 401` con `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}`.
  - `GET /openapi.json` retorna `security: [{"BearerAuth":[]}]`, `requestBody.required: true` y omite `x-user-id` en `parameters`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `BUG-H25-API-01` | Emisión WebSocket global sin aislamiento de salas, multiplicidad N+1 por socket y fuga de PII en asistencia social | Seguridad / Integración | Integración (E2E) | Crítica | Servidor `src/server.ts` con Redis y Socket.io activos; socket operativo en salas `encargado`, `asistente_social`, `sala:encargados`, socket `asistente_social` y socket ciudadano en `seguimiento:10000006` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Header `Authorization: Bearer <TOKEN_ENCARGADO>`; Payload `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019","prioridad":"ALTA"}` | Exactamente 1 evento `asistencia_social:creada` por socket en salas autorizadas y 0 eventos hacia sockets ciudadanos | Socket operativo (3 salas), Asistente (1 sala) y Admin (2 salas) reciben exactamente 1x `asistencia_social:creada` (y 1x `asistencia_social:actualizada` tras reasignar); socket ciudadano recibe `[]` (0 eventos) | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | fix(socket): aislar salas y eliminar broadcast global en eventos de asistencia social (BUG-H25-API-01) |
| `BUG-H25-API-02` | Error HTTP 500 en endpoint H28 por restricción de unicidad 084 y cálculo de código fuera de transacción | Regresión / Concurrencia | Integración (E2E) | Alta | Incidente `INC-2026-0006` ya derivado en `evento_asistencia_social` (`AS-2026-1000`, `ASIGNADO`), `INC-QA-H25-05` libre para concurrencia H28 y migración `084` aplicada | `POST /api/eventos-atp/asistencia-social` con `incidenteId=a1000000-0000-4000-8000-000000000006`; más concurrencia simultánea sobre `INC-QA-H25-05` y 2 autónomos sin `incidenteId` | Rechazo HTTP 409 Conflict ante `incidenteId` duplicado, `201`+`409` en concurrencia H28 mismo incidente y `201`+`201` con códigos correlativos en autónomos | Duplicado secuencial retornó HTTP 409 (`AS-2026-1000`); concurrencia mismo incidente retornó `201,409`; autónomos concurrentes retornaron `201 AS-2026-1006` y `201 AS-2026-1007` | `APROBADO` | `02/12/2026 00:14` | `02/12/2026 18:49` | fix(asistencia-social): ejecutar creacion HU-28 en transaccion y mapear 23505 a 409 (BUG-H25-API-02) |
| `BUG-H25-API-03` | Desincronización severa frente a `origin/develop`, migración duplicada (`052` vs `051`) y prefijos obsoletos (`058`/`059`) | Base de Datos / SCM | Sistema | Alta | Repositorio Git actualizado frente a `origin/develop` y PostgreSQL 16 + PostGIS operativo | `git rev-list --count origin/develop ^HEAD`; `npm run db:migrate` sobre BD vacía y actualización incremental desde `origin/develop` (`001`–`075`) hacia `HEAD` (`083`–`084`) | 0 commits detrás de `develop`, sin migraciones duplicadas ni obsoletas, ejecución limpia e incremental | `git rev-list` retornó `0`; `diff` muestra solo `083` y `084` adicionales a `develop`; 52 migraciones y 11/11 seeds ejecutados sin error | `APROBADO` | `02/12/2026 00:14` | `02/12/2026 18:49` | chore(merge): sincronizar origin/develop en feature/h25 y depurar migraciones (BUG-H25-API-03) |
| `BUG-H25-API-04` | Inconsistencia de cabecera `X-User-Id` en OpenAPI, mensaje `401` y `docs/api/eventos-atp.md` más `requestBody.required` omitido | Contrato / Seguridad | Integración | Media | Servidor activo y especificación generada en `GET /openapi.json` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social` con Header `X-User-Id: 00000000-0000-4000-8000-000000000003` (sin `Authorization`) + inspección de `GET /openapi.json` | HTTP 401 solicitando únicamente `Authorization: Bearer <token>`, OpenAPI sin `x-user-id` y con `requestBody.required: true` | HTTP 401 `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}`; OpenAPI con `security: BearerAuth`, sin `x-user-id` y `requestBody.required: true` | `APROBADO` | `02/12/2026 00:13` | `02/12/2026 18:49` | fix(openapi): exigir BearerAuth y requestBody.required en derivacion social H25 (BUG-H25-API-04) |
| `CP-H25-API-01` | Rechazar derivación a asistencia social sin cabecera de autenticación | Seguridad (Auth) | Integración (API) | Crítica | Endpoint `POST /api/incidentes/[id]/asistencia-social` activo sin enviar cabecera `Authorization` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Headers `{Content-Type: application/json}`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 401 Unauthorized impidiendo acceso anónimo | `HTTP 401` con `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | fix(openapi): exigir BearerAuth y requestBody.required en derivacion social H25 (BUG-H25-API-04) |
| `CP-H25-API-02` | Rechazar token JWT Bearer inválido o expirado | Seguridad (Auth) | Integración (API) | Crítica | Token manipulado con firma inválida | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Header `Authorization: Bearer token.invalido.firma`; Body con `asistenteSocialId` válido | HTTP 401 Unauthorized con mensaje `Token de sesión inválido o expirado.` | `HTTP 401` con `{"message":"Token de sesión inválido o expirado."}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social |
| `CP-H25-API-03` | Rechazar usuario institucional desactivado (`activo = false`) al derivar incidente | Seguridad (Auth) | Integración (API) | Alta | Usuario con rol `ENCARGADO` y columna `usuario.activo = false` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Header `Authorization: Bearer <TOKEN_ENCARGADO_INACTIVO>` | HTTP 401 Unauthorized con mensaje de usuario inactivo | `HTTP 401` con `{"message":"El usuario especificado se encuentra inactivo en la institución."}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social |
| `CP-H25-API-04` | Denegar derivación a rol `CALL_CENTER` sin permiso `asistencia_social:crear` (CA-7) | Seguridad (RBAC) | Integración (API) | Crítica | Usuario activo con rol `CALL_CENTER` autenticado vía `POST /api/seguridad/login` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Header `Authorization: Bearer <TOKEN_CALL_CENTER>` | HTTP 403 Forbidden detallando el permiso requerido `asistencia_social:crear` | `HTTP 403` con `{"message":"No cuenta con el permiso requerido: asistencia_social:crear"}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social |
| `CP-H25-API-05` | Denegar derivación a rol `ASISTENTE_SOCIAL` sin permiso `asistencia_social:crear` (CA-7) | Seguridad (RBAC) | Integración (API) | Alta | Usuario activo con rol `ASISTENTE_SOCIAL` autenticado vía `POST /api/seguridad/login` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Header `Authorization: Bearer <TOKEN_ASISTENTE_SOCIAL>` | HTTP 403 Forbidden impidiendo autoasignación directa por carecer de `asistencia_social:crear` | `HTTP 403` con `{"message":"No cuenta con el permiso requerido: asistencia_social:crear"}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | test(asistencia-social): agregar pruebas unitarias de repositorio, servicio, ruta, sockets y openapi (H25) |
| `CP-H25-API-06` | Listar asistentes sociales disponibles para selector modal del Encargado (CA-2) | Funcional | Integración (API) | Alta | Al menos 2 usuarios con rol `ASISTENTE_SOCIAL` en estado `disponible` (uno adicional en `descanso` y otro `activo = false` excluidos) | `GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible`; Header `Authorization: Bearer <TOKEN_ENCARGADO>` | HTTP 200 devolviendo únicamente asistentes sociales activos en estado `disponible` con `casos_fibe_asignados` actualizado | `HTTP 200` retornando `total: 2` (`Marcos Araya Muñoz` con `casos_fibe_asignados: 0->1` y `Claudia Rojas Vidal` con `1`), excluyendo personal en `descanso` o inactivo | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | test(asistencia-social): agregar pruebas unitarias de repositorio, servicio, ruta, sockets y openapi (H25) |
| `CP-H25-API-07` | Rechazar parámetro de ruta `id` con formato no UUID | Validación | Integración (API) | Media | Usuario `ENCARGADO` autenticado con permiso `asistencia_social:crear` | `POST /api/incidentes/no-es-uuid/asistencia-social`; Header `Authorization: Bearer <TOKEN_ENCARGADO>`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 400 Bad Request con campo `id` detallado en `errors` | `HTTP 400` con `{"message":"Identificador de incidente inválido.","errors":[{"campo":"id","mensaje":"El identificador del incidente debe ser un UUID válido"}]}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social |
| `CP-H25-API-08` | Rechazar cuerpo JSON sintácticamente malformado | Validación | Integración (API) | Media | Usuario `ENCARGADO` autenticado; incidente existente | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Header `Content-Type: application/json`; Body crudo `"{malformado"` | HTTP 400 Bad Request informando JSON inválido | `HTTP 400` con `{"message":"El cuerpo de la solicitud no es un JSON válido."}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social |
| `CP-H25-API-09` | Rechazar payload con `asistenteSocialId` no UUID y `prioridad` fuera del catálogo Zod | Validación | Integración (API) | Alta | Usuario `ENCARGADO` autenticado; incidente existente | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Body `{"asistenteSocialId":"no-uuid","prioridad":"URGENTE"}` | HTTP 400 Bad Request reportando ambos errores de validación Zod en `errors` | `HTTP 400` con `errors` para `asistenteSocialId` y `prioridad` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-10` | Rechazar derivación para `incidente_id` inexistente en base de datos | Integridad Referencial | Integración (API) | Alta | UUID sintácticamente válido sin registro en tabla `incidente` | `POST /api/incidentes/a1000000-0000-4000-8000-999999999999/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 404 Not Found con mensaje claro de incidente no encontrado | `HTTP 404` con `{"message":"No se encontró ningún incidente con el identificador proporcionado."}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-11` | Rechazar derivación hacia `asistenteSocialId` inexistente en tabla `usuario` | Integridad Referencial | Integración (API) | Alta | Incidente `RESUELTO` elegible; UUID inexistente en `usuario` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-999999999999"}` | HTTP 404 Not Found informando asistente social inexistente | `HTTP 404` con `{"message":"El asistente social especificado no existe."}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-12` | Rechazar derivación de incidente en estado ICS `EN_ATENCION` | Regla de Negocio (ICS) | Integración (API) | Crítica | Incidente `a1000000-0000-4000-8000-000000000004` con `estado = 'EN_ATENCION'` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000004/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 409 Conflict exigiendo estado `RESUELTO` e informando estado actual `'EN_ATENCION'` | `HTTP 409` con `{"message":"Solo es posible derivar incidentes en estado RESUELTO (estado actual: 'EN_ATENCION')."}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-13` | Rechazar derivación de incidente en estado ICS `NO_ABORDABLE` | Regla de Negocio (ICS) | Integración (API) | Alta | Incidente `a1000000-0000-4000-8000-000000000007` con `estado = 'NO_ABORDABLE'` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000007/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 409 Conflict exigiendo estado `RESUELTO` e informando `'NO_ABORDABLE'` | `HTTP 409` con `{"message":"Solo es posible derivar incidentes en estado RESUELTO (estado actual: 'NO_ABORDABLE')."}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-14` | Rechazar incidente `RESUELTO` sin personas damnificadas (`0`) ni marca `requiere_asistencia_social = true` (CA-1) | Regla de Negocio | Integración (API) | Crítica | Incidente `INC-2026-0008` (`RESUELTO`, `requiere_asistencia_social = false`, `personas_afectadas = 0`) | `POST /api/incidentes/a1000000-0000-4000-8000-000000000008/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 409 Conflict indicando ausencia de personas afectadas o marca FIBE | `HTTP 409` con `{"message":"El incidente resuelto no registra personas afectadas ni marca de requerimiento de asistencia social (FIBE)."}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-15` | Rechazar asignación a usuario cuyo rol no corresponde a `ASISTENTE_SOCIAL` (CA-2) | Regla de Negocio | Integración (API) | Alta | Incidente `RESUELTO` elegible; usuario destino con rol `ENCARGADO` (`00000000-0000-4000-8000-000000000003`) | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000003"}` | HTTP 409 Conflict indicando rol inválido o inactividad | `HTTP 409` con `{"message":"El usuario seleccionado no está activo o no posee el rol ASISTENTE_SOCIAL."}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-16` | Rechazar asignación a asistente social en `estado_operativo = 'descanso'` (CA-2) | Regla de Negocio | Integración (API) | Crítica | Asistente social activo con `estado_operativo = 'descanso'` (`00000000-0000-4000-8000-000000000021`) | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000021"}` | HTTP 409 Conflict exigiendo disponibilidad (`disponible`) | `HTTP 409` con `{"message":"El asistente social seleccionado se encuentra en estado 'descanso' y debe estar 'disponible'."}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-17` | Rechazar asignación a asistente social con `usuario.activo = false` (CA-2) | Regla de Negocio | Integración (API) | Alta | Asistente social con rol `ASISTENTE_SOCIAL` pero `activo = false` (`00000000-0000-4000-8000-000000000022`) | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000022"}` | HTTP 409 Conflict rechazando profesional inactivo | `HTTP 409` con `{"message":"El usuario seleccionado no está activo o no posee el rol ASISTENTE_SOCIAL."}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-18` | Rechazar derivación cuando el incidente ya posee evento social avanzado (`EN_EVALUACION_FIBE`) | Integridad de Flujo | Integración (API) | Alta | Incidente `INC-QA-H25-03` vinculado a `AS-2026-0999` en estado `EN_EVALUACION_FIBE` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000023/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000020"}` | HTTP 409 Conflict impidiendo sobrescribir o reasignar evento en evaluación FIBE | `HTTP 409` con `{"message":"El incidente ya posee un evento de asistencia social (AS-2026-0999) en estado 'EN_EVALUACION_FIBE' y no puede reasignarse por esta vía."}` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-19` | Derivar incidente `RESUELTO` con afectación creando `evento_asistencia_social` en `ASIGNADO` y bitácora `mision_hito` (CA-3, CA-6) | Funcional (Happy Path) | Integración (E2E) | Crítica | Incidente `INC-2026-0006` (`RESUELTO`, 4 personas afectadas, contacto `Juan Pérez González`, misión `MIS-2026-0004` y reporte final); asistente `Claudia Rojas Vidal` disponible | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019","prioridad":"ALTA","observaciones":"Priorizar visita domiciliaria para FIBE por pérdida de enseres."}` | HTTP 201 `accion: "CREADO"`, estado `ASIGNADO`, copia exacta de contacto/ubicación/familia, e inserción de hito `DERIVACION_ASISTENCIA_SOCIAL` en `mision_hito` | `HTTP 201` generando `AS-2026-1000`, `estado: "ASIGNADO"`, `personasAfectadas: 4`, `familiasAfectadas: 1`, `contactoNombre: "Juan Pérez González"`, `direccionTexto: "Av. Pedro Montt 1100, Valdivia"`, y registro `DERIVACION_ASISTENCIA_SOCIAL` persistido en PostgreSQL | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-20` | Reasignar asistente social sobre incidente ya derivado en estado `ASIGNADO` (actualización idempotente, CA-3, CA-6) | Funcional (Idempotencia) | Integración (E2E) | Alta | Incidente `INC-2026-0006` con `AS-2026-1000` en estado `ASIGNADO`; segundo asistente social `Marcos Araya Muñoz` disponible | `POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social`; Header `Authorization: Bearer <TOKEN_ADMIN>`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000020","prioridad":"MEDIA","observaciones":"Reasignado por carga operativa."}` | HTTP 200 `accion: "ACTUALIZADO"`, conserva `codigo = AS-2026-1000` e `id`, actualiza profesional/prioridad y agrega nuevo `mision_hito` | `HTTP 200` manteniendo `AS-2026-1000`, actualizando a `Marcos Araya Muñoz` y `prioridad: "MEDIA"`, y persistiendo segundo hito `ACTUALIZADO` en `mision_hito` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-21` | Derivar incidente `RESUELTO` elegible únicamente por `personas_afectadas > 0` con activación automática de `requiere_asistencia_social` (CA-1) | Funcional | Integración (E2E) | Alta | Incidente `INC-QA-H25-01` en `RESUELTO` con `requiere_asistencia_social = false` y `personas_afectadas = 3` (reporte terreno con `personasAfectadas = 3`) | `POST /api/incidentes/a1000000-0000-4000-8000-000000000021/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 201 `accion: "CREADO"`, hereda prioridad `ALTA` del incidente y actualiza `incidente.requiere_asistencia_social = true` en BD | `HTTP 201` creando `AS-2026-1001` (`personasAfectadas: 3`, `familiasAfectadas: 1`, `prioridad: "ALTA"`) y confirmado `requiere_asistencia_social = t` en PostgreSQL y Kanban | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(incidentes,misiones): exponer afectacion, bitacora y derivacion social en kanban y cierre de cuadrilla |
| `CP-H25-API-22` | Derivar incidente `RESUELTO` con marca social y sin misiones previas asociadas (CA-6 borde) | Caso de Borde | Integración (E2E) | Media | Incidente `INC-QA-H25-02` en `RESUELTO`, `requiere_asistencia_social = true`, `0` filas en `mision` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000022/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 201 creando `AS-2026-1002` con `hito: null` sin fallar por ausencia de `mision_id` | `HTTP 201` creando `AS-2026-1002`, `hito: null` y advertencia controlada en log servidor `[HU-25]` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25) |
| `CP-H25-API-23` | Exposición de `personasAfectadas`, `eventoAsistenciaSocial` y `bitacoraHitos` en Kanban, detalle de incidente y listado FIBE (CA-1, CA-6) | Funcional | Integración (API) | Alta | Incidentes resueltos `INC-2026-0006`, `INC-QA-H25-01..04` consultados tras derivación | `GET /api/incidentes?estado=RESUELTO`, `GET /api/incidentes/a1000000-0000-4000-8000-000000000006` y `GET /api/eventos-atp/asistencia-social?incidenteId=a1000000-0000-4000-8000-000000000006` | HTTP 200 exponiendo `personasAfectadas`, `eventoAsistenciaSocial` en Kanban/detalle, `bitacoraHitos` con `DERIVACION_ASISTENCIA_SOCIAL` y `AS-2026-1000` en bandeja social | `HTTP 200` en los 3 endpoints validando todos los campos de contrato y campo `eventoAtpId` tras sincronización con `develop` | `APROBADO` | `02/12/2026 00:12` | `02/12/2026 18:49` | feat(incidentes,misiones): exponer afectacion, bitacora y derivacion social en kanban y cierre de cuadrilla |
| `CP-H25-API-24` | Serialización transaccional ante peticiones concurrentes sobre HU-25 (`FOR UPDATE`), exclusión de Albergues/DIDECO (CA-4 / §3.5) y build/suite limpia | Concurrencia / Calidad | Sistema / Unitaria | Crítica | Incidente `INC-QA-H25-04` elegible sin evento previo; repositorio actualizado | `Promise.all` de 2 `POST /api/incidentes/a1000000-0000-4000-8000-000000000024/asistencia-social` simultáneos + `rg -in -e albergue -e dideco src/ docs/` + `npm test -- --run` + `tsc --noEmit` + `npm run lint` | Exactamente `201` + `200` sin duplicados en BD, 0 referencias a Albergues/DIDECO en código, 100% tests, tipos y lint sin errores ni advertencias | Concurrencia resultó en `201` + `200` (`AS-2026-1004` único en BD); `rg` confirma solo exclusiones documentales; `132/132` archivos (`1337/1337` tests), `tsc` y `lint` (0 errores/0 warnings) | `APROBADO` | `02/12/2026 00:16` | `02/12/2026 18:50` | feat(db): agregar migracion 084 con indice unico parcial de asistencia social por incidente |
| `CP-H25-API-25` | Derivar incidente `RESUELTO` cuyo evento social previo figura en estado `DESCARTADO` (índice único parcial migración `084`) | Caso de Borde / BD | Integración (E2E) | Alta | Incidente `INC-QA-H25-06` (`RESUELTO`, `requiere_asistencia_social = true`) con evento previo `AS-2026-0998` en estado `DESCARTADO` | `POST /api/incidentes/a1000000-0000-4000-8000-000000000026/asistencia-social`; Body `{"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}` | HTTP 201 creando nuevo evento activo `ASIGNADO` sin colisionar con el índice parcial `uq_evento_asistencia_social_incidente_activo` | `HTTP 201` generando `AS-2026-1003` en estado `ASIGNADO` coexistiendo en BD con `AS-2026-0998` (`DESCARTADO`) | `APROBADO` | `02/12/2026 18:49` | `02/12/2026 18:49` | feat(db): agregar migracion 084 con indice unico parcial de asistencia social por incidente |

---

## 4. Bloque TSV para Importación a Planilla de Control (Google Sheets)

Contenido tabulado de 13 columnas compatible con importación directa en hoja de cálculo desde la columna A.

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H25-API-01	Emisión WebSocket global sin aislamiento de salas, multiplicidad N+1 por socket y fuga de PII en asistencia social	Seguridad / Integración	Integración (E2E)	Crítica	Servidor src/server.ts con Redis y Socket.io activos; socket operativo en salas encargado, asistente_social, sala:encargados, socket asistente_social y socket ciudadano en seguimiento:10000006	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Header Authorization: Bearer <TOKEN_ENCARGADO>; Payload {"asistenteSocialId":"00000000-0000-4000-8000-000000000019","prioridad":"ALTA"}	Exactamente 1 evento asistencia_social:creada por socket en salas autorizadas y 0 eventos hacia sockets ciudadanos	Socket operativo (3 salas), Asistente (1 sala) y Admin (2 salas) reciben exactamente 1x asistencia_social:creada (y 1x asistencia_social:actualizada tras reasignar); socket ciudadano recibe [] (0 eventos)	APROBADO	02/12/2026 00:12	02/12/2026 18:49	fix(socket): aislar salas y eliminar broadcast global en eventos de asistencia social (BUG-H25-API-01)
BUG-H25-API-02	Error HTTP 500 en endpoint H28 por restricción de unicidad 084 y cálculo de código fuera de transacción	Regresión / Concurrencia	Integración (E2E)	Alta	Incidente INC-2026-0006 ya derivado en evento_asistencia_social (AS-2026-1000, ASIGNADO), INC-QA-H25-05 libre para concurrencia H28 y migración 084 aplicada	POST /api/eventos-atp/asistencia-social con incidenteId=a1000000-0000-4000-8000-000000000006; más concurrencia simultánea sobre INC-QA-H25-05 y 2 autónomos sin incidenteId	Rechazo HTTP 409 Conflict ante incidenteId duplicado, 201+409 en concurrencia H28 mismo incidente y 201+201 con códigos correlativos en autónomos	Duplicado secuencial retornó HTTP 409 (AS-2026-1000); concurrencia mismo incidente retornó 201,409; autónomos concurrentes retornaron 201 AS-2026-1006 y 201 AS-2026-1007	APROBADO	02/12/2026 00:14	02/12/2026 18:49	fix(asistencia-social): ejecutar creacion HU-28 en transaccion y mapear 23505 a 409 (BUG-H25-API-02)
BUG-H25-API-03	Desincronización severa frente a origin/develop, migración duplicada (052 vs 051) y prefijos obsoletos (058/059)	Base de Datos / SCM	Sistema	Alta	Repositorio Git actualizado frente a origin/develop y PostgreSQL 16 + PostGIS operativo	git rev-list --count origin/develop ^HEAD; npm run db:migrate sobre BD vacía y actualización incremental desde origin/develop (001-075) hacia HEAD (083-084)	0 commits detrás de develop, sin migraciones duplicadas ni obsoletas, ejecución limpia e incremental	git rev-list retornó 0; diff muestra solo 083 y 084 adicionales a develop; 52 migraciones y 11/11 seeds ejecutados sin error	APROBADO	02/12/2026 00:14	02/12/2026 18:49	chore(merge): sincronizar origin/develop en feature/h25 y depurar migraciones (BUG-H25-API-03)
BUG-H25-API-04	Inconsistencia de cabecera X-User-Id en OpenAPI, mensaje 401 y docs/api/eventos-atp.md más requestBody.required omitido	Contrato / Seguridad	Integración	Media	Servidor activo y especificación generada en GET /openapi.json	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social con Header X-User-Id: 00000000-0000-4000-8000-000000000003 (sin Authorization) + inspección de GET /openapi.json	HTTP 401 solicitando únicamente Authorization: Bearer <token>, OpenAPI sin x-user-id y con requestBody.required: true	HTTP 401 {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}; OpenAPI con security: BearerAuth, sin x-user-id y requestBody.required: true	APROBADO	02/12/2026 00:13	02/12/2026 18:49	fix(openapi): exigir BearerAuth y requestBody.required en derivacion social H25 (BUG-H25-API-04)
CP-H25-API-01	Rechazar derivación a asistencia social sin cabecera de autenticación	Seguridad (Auth)	Integración (API)	Crítica	Endpoint POST /api/incidentes/[id]/asistencia-social activo sin enviar cabecera Authorization	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Headers {Content-Type: application/json}; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 401 Unauthorized impidiendo acceso anónimo	HTTP 401 con {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	fix(openapi): exigir BearerAuth y requestBody.required en derivacion social H25 (BUG-H25-API-04)
CP-H25-API-02	Rechazar token JWT Bearer inválido o expirado	Seguridad (Auth)	Integración (API)	Crítica	Token manipulado con firma inválida	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Header Authorization: Bearer token.invalido.firma; Body con asistenteSocialId válido	HTTP 401 Unauthorized con mensaje Token de sesión inválido o expirado.	HTTP 401 con {"message":"Token de sesión inválido o expirado."}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social
CP-H25-API-03	Rechazar usuario institucional desactivado (activo = false) al derivar incidente	Seguridad (Auth)	Integración (API)	Alta	Usuario con rol ENCARGADO y columna usuario.activo = false	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Header Authorization: Bearer <TOKEN_ENCARGADO_INACTIVO>	HTTP 401 Unauthorized con mensaje de usuario inactivo	HTTP 401 con {"message":"El usuario especificado se encuentra inactivo en la institución."}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social
CP-H25-API-04	Denegar derivación a rol CALL_CENTER sin permiso asistencia_social:crear (CA-7)	Seguridad (RBAC)	Integración (API)	Crítica	Usuario activo con rol CALL_CENTER autenticado vía POST /api/seguridad/login	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Header Authorization: Bearer <TOKEN_CALL_CENTER>	HTTP 403 Forbidden detallando el permiso requerido asistencia_social:crear	HTTP 403 con {"message":"No cuenta con el permiso requerido: asistencia_social:crear"}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social
CP-H25-API-05	Denegar derivación a rol ASISTENTE_SOCIAL sin permiso asistencia_social:crear (CA-7)	Seguridad (RBAC)	Integración (API)	Alta	Usuario activo con rol ASISTENTE_SOCIAL autenticado vía POST /api/seguridad/login	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Header Authorization: Bearer <TOKEN_ASISTENTE_SOCIAL>	HTTP 403 Forbidden impidiendo autoasignación directa por carecer de asistencia_social:crear	HTTP 403 con {"message":"No cuenta con el permiso requerido: asistencia_social:crear"}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	test(asistencia-social): agregar pruebas unitarias de repositorio, servicio, ruta, sockets y openapi (H25)
CP-H25-API-06	Listar asistentes sociales disponibles para selector modal del Encargado (CA-2)	Funcional	Integración (API)	Alta	Al menos 2 usuarios con rol ASISTENTE_SOCIAL en estado disponible (uno adicional en descanso y otro activo = false excluidos)	GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible; Header Authorization: Bearer <TOKEN_ENCARGADO>	HTTP 200 devolviendo únicamente asistentes sociales activos en estado disponible con casos_fibe_asignados actualizado	HTTP 200 retornando total: 2 (Marcos Araya Muñoz con casos_fibe_asignados: 0->1 y Claudia Rojas Vidal con 1), excluyendo personal en descanso o inactivo	APROBADO	02/12/2026 00:12	02/12/2026 18:49	test(asistencia-social): agregar pruebas unitarias de repositorio, servicio, ruta, sockets y openapi (H25)
CP-H25-API-07	Rechazar parámetro de ruta id con formato no UUID	Validación	Integración (API)	Media	Usuario ENCARGADO autenticado con permiso asistencia_social:crear	POST /api/incidentes/no-es-uuid/asistencia-social; Header Authorization: Bearer <TOKEN_ENCARGADO>; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 400 Bad Request con campo id detallado en errors	HTTP 400 con {"message":"Identificador de incidente inválido.","errors":[{"campo":"id","mensaje":"El identificador del incidente debe ser un UUID válido"}]}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social
CP-H25-API-08	Rechazar cuerpo JSON sintácticamente malformado	Validación	Integración (API)	Media	Usuario ENCARGADO autenticado; incidente existente	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Header Content-Type: application/json; Body crudo "{malformado"	HTTP 400 Bad Request informando JSON inválido	HTTP 400 con {"message":"El cuerpo de la solicitud no es un JSON válido."}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): implementar servicio, socket multi-sala y endpoint POST /api/incidentes/[id]/asistencia-social
CP-H25-API-09	Rechazar payload con asistenteSocialId no UUID y prioridad fuera del catálogo Zod	Validación	Integración (API)	Alta	Usuario ENCARGADO autenticado; incidente existente	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Body {"asistenteSocialId":"no-uuid","prioridad":"URGENTE"}	HTTP 400 Bad Request reportando ambos errores de validación Zod en errors	HTTP 400 con errors para asistenteSocialId y prioridad	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-10	Rechazar derivación para incidente_id inexistente en base de datos	Integridad Referencial	Integración (API)	Alta	UUID sintácticamente válido sin registro en tabla incidente	POST /api/incidentes/a1000000-0000-4000-8000-999999999999/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 404 Not Found con mensaje claro de incidente no encontrado	HTTP 404 con {"message":"No se encontró ningún incidente con el identificador proporcionado."}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-11	Rechazar derivación hacia asistenteSocialId inexistente en tabla usuario	Integridad Referencial	Integración (API)	Alta	Incidente RESUELTO elegible; UUID inexistente en usuario	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-999999999999"}	HTTP 404 Not Found informando asistente social inexistente	HTTP 404 con {"message":"El asistente social especificado no existe."}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-12	Rechazar derivación de incidente en estado ICS EN_ATENCION	Regla de Negocio (ICS)	Integración (API)	Crítica	Incidente a1000000-0000-4000-8000-000000000004 con estado = 'EN_ATENCION'	POST /api/incidentes/a1000000-0000-4000-8000-000000000004/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 409 Conflict exigiendo estado RESUELTO e informando estado actual 'EN_ATENCION'	HTTP 409 con {"message":"Solo es posible derivar incidentes en estado RESUELTO (estado actual: 'EN_ATENCION')."}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-13	Rechazar derivación de incidente en estado ICS NO_ABORDABLE	Regla de Negocio (ICS)	Integración (API)	Alta	Incidente a1000000-0000-4000-8000-000000000007 con estado = 'NO_ABORDABLE'	POST /api/incidentes/a1000000-0000-4000-8000-000000000007/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 409 Conflict exigiendo estado RESUELTO e informando 'NO_ABORDABLE'	HTTP 409 con {"message":"Solo es posible derivar incidentes en estado RESUELTO (estado actual: 'NO_ABORDABLE')."}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-14	Rechazar incidente RESUELTO sin personas damnificadas (0) ni marca requiere_asistencia_social = true (CA-1)	Regla de Negocio	Integración (API)	Crítica	Incidente INC-2026-0008 (RESUELTO, requiere_asistencia_social = false, personas_afectadas = 0)	POST /api/incidentes/a1000000-0000-4000-8000-000000000008/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 409 Conflict indicando ausencia de personas afectadas o marca FIBE	HTTP 409 con {"message":"El incidente resuelto no registra personas afectadas ni marca de requerimiento de asistencia social (FIBE)."}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-15	Rechazar asignación a usuario cuyo rol no corresponde a ASISTENTE_SOCIAL (CA-2)	Regla de Negocio	Integración (API)	Alta	Incidente RESUELTO elegible; usuario destino con rol ENCARGADO (00000000-0000-4000-8000-000000000003)	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000003"}	HTTP 409 Conflict indicando rol inválido o inactividad	HTTP 409 con {"message":"El usuario seleccionado no está activo o no posee el rol ASISTENTE_SOCIAL."}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-16	Rechazar asignación a asistente social en estado_operativo = 'descanso' (CA-2)	Regla de Negocio	Integración (API)	Crítica	Asistente social activo con estado_operativo = 'descanso' (00000000-0000-4000-8000-000000000021)	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000021"}	HTTP 409 Conflict exigiendo disponibilidad (disponible)	HTTP 409 con {"message":"El asistente social seleccionado se encuentra en estado 'descanso' y debe estar 'disponible'."}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-17	Rechazar asignación a asistente social con usuario.activo = false (CA-2)	Regla de Negocio	Integración (API)	Alta	Asistente social con rol ASISTENTE_SOCIAL pero activo = false (00000000-0000-4000-8000-000000000022)	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000022"}	HTTP 409 Conflict rechazando profesional inactivo	HTTP 409 con {"message":"El usuario seleccionado no está activo o no posee el rol ASISTENTE_SOCIAL."}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-18	Rechazar derivación cuando el incidente ya posee evento social avanzado (EN_EVALUACION_FIBE)	Integridad de Flujo	Integración (API)	Alta	Incidente INC-QA-H25-03 vinculado a AS-2026-0999 en estado EN_EVALUACION_FIBE	POST /api/incidentes/a1000000-0000-4000-8000-000000000023/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000020"}	HTTP 409 Conflict impidiendo sobrescribir o reasignar evento en evaluación FIBE	HTTP 409 con {"message":"El incidente ya posee un evento de asistencia social (AS-2026-0999) en estado 'EN_EVALUACION_FIBE' y no puede reasignarse por esta vía."}	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-19	Derivar incidente RESUELTO con afectación creando evento_asistencia_social en ASIGNADO y bitácora mision_hito (CA-3, CA-6)	Funcional (Happy Path)	Integración (E2E)	Crítica	Incidente INC-2026-0006 (RESUELTO, 4 personas afectadas, contacto Juan Pérez González, misión MIS-2026-0004 y reporte final); asistente Claudia Rojas Vidal disponible	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019","prioridad":"ALTA","observaciones":"Priorizar visita domiciliaria para FIBE por pérdida de enseres."}	HTTP 201 accion: CREADO, estado ASIGNADO, copia exacta de contacto/ubicación/familia, e inserción de hito DERIVACION_ASISTENCIA_SOCIAL en mision_hito	HTTP 201 generando AS-2026-1000, estado ASIGNADO, personasAfectadas=4, familiasAfectadas=1, contactoNombre=Juan Pérez González, direccionTexto=Av. Pedro Montt 1100, Valdivia, y registro DERIVACION_ASISTENCIA_SOCIAL persistido en PostgreSQL	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-20	Reasignar asistente social sobre incidente ya derivado en estado ASIGNADO (actualización idempotente, CA-3, CA-6)	Funcional (Idempotencia)	Integración (E2E)	Alta	Incidente INC-2026-0006 con AS-2026-1000 en estado ASIGNADO; segundo asistente social Marcos Araya Muñoz disponible	POST /api/incidentes/a1000000-0000-4000-8000-000000000006/asistencia-social; Header Authorization: Bearer <TOKEN_ADMIN>; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000020","prioridad":"MEDIA","observaciones":"Reasignado por carga operativa."}	HTTP 200 accion: ACTUALIZADO, conserva codigo=AS-2026-1000 e id, actualiza profesional/prioridad y agrega nuevo mision_hito	HTTP 200 manteniendo AS-2026-1000, actualizando a Marcos Araya Muñoz y prioridad MEDIA, y persistiendo segundo hito ACTUALIZADO en mision_hito	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-21	Derivar incidente RESUELTO elegible únicamente por personas_afectadas > 0 con activación automática de requiere_asistencia_social (CA-1)	Funcional	Integración (E2E)	Alta	Incidente INC-QA-H25-01 en RESUELTO con requiere_asistencia_social = false y personas_afectadas = 3 (reporte terreno con personasAfectadas = 3)	POST /api/incidentes/a1000000-0000-4000-8000-000000000021/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 201 accion: CREADO, hereda prioridad ALTA del incidente y actualiza incidente.requiere_asistencia_social = true en BD	HTTP 201 creando AS-2026-1001 (personasAfectadas=3, familiasAfectadas=1, prioridad=ALTA) y confirmado requiere_asistencia_social = t en PostgreSQL y Kanban	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(incidentes,misiones): exponer afectacion, bitacora y derivacion social en kanban y cierre de cuadrilla
CP-H25-API-22	Derivar incidente RESUELTO con marca social y sin misiones previas asociadas (CA-6 borde)	Caso de Borde	Integración (E2E)	Media	Incidente INC-QA-H25-02 en RESUELTO, requiere_asistencia_social = true, 0 filas en mision	POST /api/incidentes/a1000000-0000-4000-8000-000000000022/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 201 creando AS-2026-1002 con hito: null sin fallar por ausencia de mision_id	HTTP 201 creando AS-2026-1002, hito: null y advertencia controlada en log servidor [HU-25]	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(eventos-atp): agregar esquemas y repositorio para derivar incidente resuelto a asistencia social (H25)
CP-H25-API-23	Exposición de personasAfectadas, eventoAsistenciaSocial y bitacoraHitos en Kanban, detalle de incidente y listado FIBE (CA-1, CA-6)	Funcional	Integración (API)	Alta	Incidentes resueltos INC-2026-0006, INC-QA-H25-01..04 consultados tras derivación	GET /api/incidentes?estado=RESUELTO, GET /api/incidentes/a1000000-0000-4000-8000-000000000006 y GET /api/eventos-atp/asistencia-social?incidenteId=a1000000-0000-4000-8000-000000000006	HTTP 200 exponiendo personasAfectadas, eventoAsistenciaSocial en Kanban/detalle, bitacoraHitos con DERIVACION_ASISTENCIA_SOCIAL y AS-2026-1000 en bandeja social	HTTP 200 en los 3 endpoints validando todos los campos de contrato y campo eventoAtpId tras sincronización con develop	APROBADO	02/12/2026 00:12	02/12/2026 18:49	feat(incidentes,misiones): exponer afectacion, bitacora y derivacion social en kanban y cierre de cuadrilla
CP-H25-API-24	Serialización transaccional ante peticiones concurrentes sobre HU-25 (FOR UPDATE), exclusión de Albergues/DIDECO (CA-4 / §3.5) y build/suite limpia	Concurrencia / Calidad	Sistema / Unitaria	Crítica	Incidente INC-QA-H25-04 elegible sin evento previo; repositorio actualizado	Promise.all de 2 POST /api/incidentes/a1000000-0000-4000-8000-000000000024/asistencia-social simultáneos + rg -in -e albergue -e dideco src/ docs/ + npm test -- --run + tsc --noEmit + npm run lint	Exactamente 201 + 200 sin duplicados en BD, 0 referencias a Albergues/DIDECO en código, 100% tests, tipos y lint sin errores ni advertencias	Concurrencia resultó en 201 + 200 (AS-2026-1004 único en BD); rg confirma solo exclusiones documentales; 132/132 archivos (1337/1337 tests), tsc y lint (0 errores/0 warnings)	APROBADO	02/12/2026 00:16	02/12/2026 18:50	feat(db): agregar migracion 084 con indice unico parcial de asistencia social por incidente
CP-H25-API-25	Derivar incidente RESUELTO cuyo evento social previo figura en estado DESCARTADO (índice único parcial migración 084)	Caso de Borde / BD	Integración (E2E)	Alta	Incidente INC-QA-H25-06 (RESUELTO, requiere_asistencia_social = true) con evento previo AS-2026-0998 en estado DESCARTADO	POST /api/incidentes/a1000000-0000-4000-8000-000000000026/asistencia-social; Body {"asistenteSocialId":"00000000-0000-4000-8000-000000000019"}	HTTP 201 creando nuevo evento activo ASIGNADO sin colisionar con el índice parcial uq_evento_asistencia_social_incidente_activo	HTTP 201 generando AS-2026-1003 en estado ASIGNADO coexistiendo en BD con AS-2026-0998 (DESCARTADO)	APROBADO	02/12/2026 18:49	02/12/2026 18:49	feat(db): agregar migracion 084 con indice unico parcial de asistencia social por incidente
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables (Re-Test)

### 5.1 Pruebas Automatizadas con Vitest, Compilación, Linter y Migraciones

#### 1) Ejecución focalizada en archivos de HU-25 y correcciones (13 archivos Vitest)

```bash
npx vitest run \
  src/modules/eventos-atp/__tests__/asistencia-social-derivar.repository.test.ts \
  src/modules/eventos-atp/__tests__/asistencia-social.service.test.ts \
  src/modules/eventos-atp/__tests__/asistencia-social.schema.test.ts \
  'src/app/api/incidentes/[id]/asistencia-social/__tests__/route.test.ts' \
  'src/app/api/eventos-atp/asistencia-social/__tests__/route.test.ts' \
  src/app/api/personal/__tests__/personal-asistentes.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  src/lib/db/migrations/__tests__/084_evento_asistencia_social_incidente_unicidad.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.service.test.ts \
  src/modules/misiones/__tests__/mision-cerrar.repository.test.ts \
  src/modules/misiones/__tests__/mision-cerrar.schema.test.ts \
  src/lib/socket/__tests__/evento-atp.test.ts
```

Salida real observada:

```text
 ✓ src/lib/socket/__tests__/socket-rooms.test.ts (5 tests) 20ms
 ✓ src/lib/db/migrations/__tests__/084_evento_asistencia_social_incidente_unicidad.test.ts (2 tests) 4ms
 ✓ src/lib/socket/__tests__/evento-atp.test.ts (2 tests) 6ms
 ✓ src/modules/incidentes/__tests__/incidente-kanban.service.test.ts (10 tests) 12ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social.schema.test.ts (14 tests) 25ms
 ✓ src/modules/misiones/__tests__/mision-cerrar.schema.test.ts (8 tests) 23ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social-derivar.repository.test.ts (7 tests) 17ms
 ✓ src/modules/misiones/__tests__/mision-cerrar.repository.test.ts (14 tests) 24ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social.service.test.ts (17 tests) 25ms
 ✓ src/app/api/personal/__tests__/personal-asistentes.test.ts (5 tests) 19ms
 ✓ src/app/api/incidentes/[id]/asistencia-social/__tests__/route.test.ts (7 tests) 22ms
 ✓ src/app/api/eventos-atp/asistencia-social/__tests__/route.test.ts (10 tests) 21ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 160ms

 Test Files  13 passed (13)
      Tests  102 passed (102)
```

#### 2) Filtro por etiqueta `HU-25` / `BUG-H25-API` y suite completa de regresión

```bash
npm test -- --run -t "HU-25|asistenciaSocial|asistencia_social:creada|084|BUG-H25-API"
```

Resultado: `Test Files  10 passed | 122 skipped (132)`, `Tests  26 passed | 1311 skipped (1337)`.

```bash
npm test -- --run
```

Resultado final de regresión completa: `Test Files  132 passed (132)`, `Tests  1337 passed (1337)` (`0` fallos, `0` omitidos).

#### 3) Validación de tipos, ESLint, compilación de producción, migraciones y Regla §3.5

```bash
npx next typegen && npx tsc --noEmit && npm run lint && npm run build
```

Resultado: `✓ Types generated successfully`, `tsc --noEmit` (`exit 0`), `eslint` (`0` errores / `0` advertencias) y `next build` (`✓ Compiled successfully in 5.8s`, `Generating static pages ... (30/30)`).

```bash
npm run db:migrate && npm run db:seed
```

Resultado: 52 migraciones Kysely (`001` a `084`) aplicadas de forma limpia e idempotente (`Todas las migraciones se completaron correctamente.`), `11/11` módulos de seed ejecutados sin error, y validación incremental desde `origin/develop` (`001`–`075` hacia `083`–`084`) completada limpiamente.

```bash
rg -in "albergue|dideco" src/ docs/api/ docs/database/
```

Resultado: cero coincidencias en `src/`; únicamente cláusulas documentales de exclusión en `docs/database/README.md` (línea 758) y `docs/api/eventos-atp.md` (línea 1891).

---

### 5.2 Reproducción mediante `cURL`, SQL e Inspección Socket.io (Re-Test)

#### Autenticación real vía `POST /api/seguridad/login`

```bash
export BASE_URL="http://localhost:3099"

export TOKEN_ENCARGADO=$(curl -s -X POST "${BASE_URL}/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data?.token ?? "");')
```

#### Verificación `BUG-H25-API-04`: `X-User-Id` rechazado (`401`) y contrato `/openapi.json` alineado

```bash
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

{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```

Inspección real en `GET /openapi.json`:

```json
{
  "security": [{ "BearerAuth": [] }],
  "parameters": [
    { "required": true, "name": "id", "in": "path" },
    { "required": false, "name": "authorization", "in": "header" }
  ],
  "requestBodyRequired": true,
  "responses": ["200", "201", "400", "401", "403", "404", "409", "500"]
}
```

#### Verificación `BUG-H25-API-01`: Aislamiento de Salas WebSocket y Cero Fuga PII

Salas unidas mediante handshake JWT autenticado y ack de suscripción (`join`):
- `SocketOperativo` (`ENCARGADO`): `{"encargado":{"ok":true},"asistente_social":{"ok":true},"sala:encargados":{"ok":true}}`
- `SocketAsistente` (`ASISTENTE_SOCIAL`): `{"asistente_social":{"ok":true}}`
- `SocketAdmin` (`ADMIN`): `{"centro_mando":{"ok":true},"administrador":{"ok":true}}`
- `SocketInformanteAnonimo`: `{"seguimiento:10000006":{"ok":true},"encargado":{"ok":false,"error":"Se requiere autenticación JWT para suscribirse a la sala 'encargado'."},"sala:encargados":{"ok":false,"error":"Se requiere autenticación JWT para suscribirse a la sala 'sala:encargados'."}}`

Eventos capturados en vivo tras `HP-01` (`201 Created`):

```text
Operativo(3 salas): ["asistencia_social:creada","incidente:actualizado","incidente:actualizado"]
Asistente(1 sala):  ["asistencia_social:creada"]
Admin(2 salas):     ["asistencia_social:creada"]
Informante(solo seguimiento): []
```

Eventos capturados en vivo tras `HP-02` (`200 OK` reasignación):

```text
Operativo(3 salas): ["asistencia_social:creada","asistencia_social:actualizada","incidente:actualizado","incidente:actualizado"]
Asistente(1 sala):  ["asistencia_social:creada","asistencia_social:actualizada"]
Admin(2 salas):     ["asistencia_social:creada","asistencia_social:actualizada"]
Informante(solo seguimiento): []
```

#### Verificación `BUG-H25-API-02`: Rechazo `HTTP 409 Conflict` y Concurrencia Segura en H28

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

Respuesta HTTP real obtenida (`HTTP 409 Conflict`):

```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"El incidente ya cuenta con un evento de asistencia social activo (AS-2026-1000, estado ASIGNADO)."}
```

Estado consolidado verificado directamente en PostgreSQL tras la batería completa (derivación inicial, reasignación, sin marca previa, sin misiones, evento previo `DESCARTADO`, concurrencia HU-25 `201`+`200`, concurrencia HU-28 mismo incidente `201`+`409` y concurrencia autónoma `201`+`201`):

```text
AS-2026-0998|DESCARTADO|a1000000-0000-4000-8000-000000000026|00000000-0000-4000-8000-000000000019|1|1||t
AS-2026-0999|EN_EVALUACION_FIBE|a1000000-0000-4000-8000-000000000023|00000000-0000-4000-8000-000000000019|2|1||t
AS-2026-1000|ASIGNADO|a1000000-0000-4000-8000-000000000006|00000000-0000-4000-8000-000000000020|4|1|Juan Pérez González|t
AS-2026-1001|ASIGNADO|a1000000-0000-4000-8000-000000000021|00000000-0000-4000-8000-000000000019|3|1|María Rodríguez|t
AS-2026-1002|ASIGNADO|a1000000-0000-4000-8000-000000000022|00000000-0000-4000-8000-000000000019|0|0|Carlos Muñoz Silva|t
AS-2026-1003|ASIGNADO|a1000000-0000-4000-8000-000000000026|00000000-0000-4000-8000-000000000019|0|0|Pedro Alvarez Soto|t
AS-2026-1004|ASIGNADO|a1000000-0000-4000-8000-000000000024|00000000-0000-4000-8000-000000000020|0|0|Roberto Gómez Castro|t
AS-2026-1005|ASIGNADO|a1000000-0000-4000-8000-000000000025|00000000-0000-4000-8000-000000000019|2|1|Sofía Herrera Díaz|t
AS-2026-1006|PENDIENTE|NULL|NULL|2|1|Vecino B|
AS-2026-1007|PENDIENTE|NULL|NULL|2|1|Vecino A|
```

Bitácora `mision_hito` verificada en PostgreSQL:

```text
DERIVACION_ASISTENCIA_SOCIAL|MIS-2026-0004|Incidente INC-2026-0006 derivado a Asistencia Social (DGRD / FIBE) mediante evento AS-2026-1000, asignado a Claudia Rojas Vidal. Observaciones: Priorizar visita domiciliaria para FIBE por pérdida de enseres.
DERIVACION_ASISTENCIA_SOCIAL|MIS-2026-0004|Incidente INC-2026-0006 derivado a Asistencia Social (DGRD / FIBE) mediante evento AS-2026-1000, asignado a Marcos Araya Muñoz. Observaciones: Reasignado por carga operativa.
DERIVACION_ASISTENCIA_SOCIAL|MIS-QA-H25-01|Incidente INC-QA-H25-01 derivado a Asistencia Social (DGRD / FIBE) mediante evento AS-2026-1001, asignado a Claudia Rojas Vidal.
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (HU-25)

| Criterio de Aceptación (CA) | Cobertura en Backend (`sgrai-api`) | Casos de Prueba Vinculados | Estado Final Tras Re-Test |
|---|---|---|---|
| **CA-1:** Incidentes `RESUELTO` con `personas_afectadas > 0` o `requiere_asistencia_social = true` habilitan derivación | `GET /api/incidentes` y `GET /api/incidentes/[id]` exponen `personasAfectadas`, `requiereAsistenciaSocial` y `eventoAsistenciaSocial`; `POST` valida elegibilidad (`409` en caso contrario) y activa `requiere_asistencia_social = true` | `CP-H25-API-12`, `CP-H25-API-13`, `CP-H25-API-14`, `CP-H25-API-21`, `CP-H25-API-23` | **CUMPLIDO** |
| **CA-2:** Selector de profesionales `ASISTENTE_SOCIAL` en estado `disponible` | `GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible` y validación estricta de rol, `activo` y `estado_operativo` al asignar | `CP-H25-API-06`, `CP-H25-API-11`, `CP-H25-API-15`, `CP-H25-API-16`, `CP-H25-API-17` | **CUMPLIDO** |
| **CA-3:** Crear o actualizar `evento_asistencia_social` con `incidente_id`, `asistente_social_id`, estado `ASIGNADO` y copia de contacto/dirección | `derivarIncidenteAAsistenciaSocialRepo` serializado con `FOR UPDATE` + índice parcial `084` + protección transaccional `23505 -> 409` en flujo H28 y sincronización de migraciones desde `origin/develop` | `CP-H25-API-18`, `CP-H25-API-19`, `CP-H25-API-20`, `CP-H25-API-24`, `CP-H25-API-25`, `BUG-H25-API-02`, `BUG-H25-API-03` | **CUMPLIDO** |
| **CA-4:** Cero referencias a módulos de Albergues ni DIDECO (Regla §3.5 FIBE/DGRD) | Verificación en código fuente, migraciones, esquema OpenAPI y documentación | `CP-H25-API-24` | **CUMPLIDO** |
| **CA-5:** Emisión en tiempo real `asistencia_social:creada` a salas `asistente_social` y `encargado` | `emitirAsistenciaSocialCreada` y `emitirAsistenciaSocialActualizada` con emisión única multi-sala `(io.to(salas) as any).emit(...)` sin broadcast global | `BUG-H25-API-01` | **CUMPLIDO** |
| **CA-6:** Registro en bitácora del incidente (`mision_hito`) con evento de derivación y profesional asignado | Inserción atómica en `mision_hito` (`DERIVACION_ASISTENCIA_SOCIAL`), exposición en `bitacoraHitos` y manejo seguro `hito: null` sin misiones | `CP-H25-API-19`, `CP-H25-API-20`, `CP-H25-API-22`, `CP-H25-API-23` | **CUMPLIDO** |
| **CA-7:** Permiso RBAC `asistencia_social:crear` requerido en endpoint | Verificación `BearerAuth` + `verificarPermiso(usuarioId, "asistencia_social:crear")` (`401`/`403`) y contrato OpenAPI/`docs/api` alineados | `CP-H25-API-01` a `CP-H25-API-05`, `BUG-H25-API-04` | **CUMPLIDO** |

---

## 7. Fixture de Seed (`npm run seed:h25`)

El módulo `h25` es idempotente y **resetea** el escenario en cada ejecución. Restaura `INC-2026-0006` a `RESUELTO`, elimina su evento social activo y sus hitos de derivación, y vuelve a sembrar los casos de apoyo.

```bash
npm run db:migrate
npm run seed:h25
```

**Credenciales de desarrollo:**

- `encargado@valdivia.cl` / `Valdivia2026!`
- `admin@valdivia.cl` / `Valdivia2026!`

**Datos sembrados:**

| Dato | Código / ID | Uso |
|---|---|---|
| Incidente happy path | `INC-2026-0006` (`a1000000-0000-4000-8000-000000000006`) | Derivación a Asistencia Social sin evento previo |
| Caso PENDIENTE independiente | `AS-QA-H25-01` (`a2500000-0000-4000-8000-000000000011`) | Asignación directa H31 desde el panel |
| Incidente con evento PENDIENTE | `INC-QA-H25-02` → `AS-QA-H25-02` | Banner “FIBE Pendiente” y asignación desde tarjeta/drawer |
| Incidente no elegible por estado | `INC-QA-H25-03` (`EN_ATENCION`) | Rechazo de derivación |
| Incidente no elegible por afectación | `INC-QA-H25-04` (`RESUELTO`, sin marca social) | Rechazo de derivación |
| Asistente disponible | Claudia Rojas Vidal (`...019`) / Marcos Araya Muñoz (`...020`) | Happy path y asignación |
| Asistente en descanso | `...021` | Validación de disponibilidad |
| Asistente inactivo | `...022` | Validación de usuario activo |

> Reejecutar `npm run seed:h25` después de una prueba restaura el estado inicial y elimina los eventos generados para los incidentes fixture.


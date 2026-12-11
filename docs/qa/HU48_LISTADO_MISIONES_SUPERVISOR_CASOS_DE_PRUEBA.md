# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-48 — Listado de Misiones para Supervisor (Solo Lectura) — Backend API

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Misiones y Seguridad RBAC (`sgrai-api` — `GET /api/misiones`, `GET /api/misiones/{id}`, migración `093_permiso_misiones_leer_supervisor_e_indices.ts`).  
> **Historia de Usuario:** HU-48 (Issue #64) — *"Como Supervisor Quiero consultar el listado completo de misiones tácticas desplegadas en la comuna en una vista de solo lectura Para supervisar el despliegue operativo de patrullas y cuadrillas, su estado de ejecución y el cumplimiento de las atenciones sin intervenir en el mando táctico."*  
> **Desarrollador Asignado:** `zetastormy`  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 + TypeScript 5 + Kysely + PostgreSQL 16 + PostGIS 3.4 + Zod 4 + Redis 7 + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/h48-listado-misiones-supervisor` (base `origin/develop`).  
> **Commits Evaluados (Conventional Commits):**
> * `feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)`
> * `docs(api): actualizar OpenAPI, misiones.md y matriz RBAC para H48`
> * `docs(qa): documentar casos de prueba`
> * `fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI`
>
> **Fecha de Auditoría Inicial:** 07/12/2026 23:15  
> **Fecha de Re-Test Final:** 08/12/2026 23:38  
> **Estado de Certificación:** 🟢 **CERTIFICADO / APROBADO (100% PASS — 5 Defectos Corregidos y Verificados en Re-Test)**

---

## 1. Resumen Ejecutivo

### 1.1 Dictamen de Re-Test Final (08/12/2026)

Tras la incorporación del commit de corrección `fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI` sobre la rama `feature/h48-listado-misiones-supervisor`, se ejecutó la segunda auditoría técnica integral sobre código fuente, simulación de fusión Gitflow (`git merge-tree --write-tree origin/develop HEAD`), migraciones Kysely, análisis estático (`tsc --noEmit`, ESLint y compilación de producción Next.js), suite automatizada completa en Vitest y pruebas funcionales/RBAC en vivo contra PostgreSQL 16 + PostGIS y el servidor HTTP de `sgrai-api`.

Se certifica que los **5 defectos reales reportados** en la auditoría inicial (`BUG-H48-API-01` a `BUG-H48-API-05`) fueron **corregidos y verificados al 100%** sin regresiones sobre los flujos existentes:

1. **Tolerancia a parámetros de consulta vacíos (`BUG-H48-API-01` — Resuelto):** `GET /api/misiones` incorpora `extraerQueryMisiones` en `src/app/api/misiones/route.ts`, omitiendo parámetros vacíos o con solo espacios en blanco antes de la validación Zod. La consulta `?estado=&tipoMision=&delegacionId=&busqueda=&prioridad=%20%20&eventoAtpId=&page=&limit=` respondió `HTTP 200 OK` (`total: 38`).
2. **Coherencia territorial en filtro `delegacionId` (`BUG-H48-API-02` — Resuelto):** `listarMisionesPaginadoRepo` filtra por `delegacion.id = filtros.delegacionId` sobre el `LEFT JOIN delegacion` resuelto con `COALESCE(...)`. En las 4 delegaciones comunales (Norte: 13, Sur: 13, Costa: 6, Calle Calle: 4), el `100%` de los registros retornados coincide exactamente (`0` discrepancias).
3. **Completitud del detalle para drawer lateral (`BUG-H48-API-03` — Resuelto):** `GET /api/misiones/{id}` incorpora `LEFT JOIN` hacia `evento_prevencion` (con su delegación) y `evento_atp`, proyecta `eventoPrevencion` y `eventoAtp` en `obtenerDetalleMisionService` e incluye `recuperacion.nombre`. Verificado en vivo en `MIS-2026-9005` (`PREVENCION` sin `prevencion_id`) y `MIS-2026-7401` (`RECUPERACION`), así como mediante pruebas unitarias de esquema y servicio.
4. **Sincronización OpenAPI 3.0 y documentación (`BUG-H48-API-04` — Resuelto):** `GET /api/misiones/{id}` autentica exclusivamente con `security: [{ BearerAuth: [] }]` sin declarar parámetro de cabecera `x-user-id` ni `authorization`, registra `MisionDetalleCompleto` y `MisionDetalleResponse` en `components.schemas`, actualiza descripciones H48 en `ListarMisionesQuerySchema` y limpia `docs/api/misiones.md`.
5. **Ordenamiento jerárquico de prioridad (`BUG-H48-API-05` — Resuelto):** `ordenarPor=prioridad` utiliza expresión `CASE mision.prioridad` (`CRITICA=4`, `ALTA=3`, `MEDIA=2`, `BAJA=1`) con desempate `mision.creado_en DESC`. Verificado en vivo en orden descendente (`CRITICA → ALTA → MEDIA → BAJA`) y ascendente (`BAJA → MEDIA → ALTA → CRITICA`).

### 1.2 Métricas Consolidadas de Calidad

| Métrica de Calidad | Auditoría Inicial (07/12/2026) | Re-Test Final (08/12/2026) | Estado Actual |
|---|:---:|:---:|:---:|
| **Total de Casos en Matriz Consolidada** | 20 | **20** (5 Defectos + 15 Casos) | Consolidado |
| **Casos Aprobados (`APROBADO`)** | 15 | **15** | 100% |
| **Defectos Abiertos (`ABIERTO`)** | 5 | **0** | 0 pendientes |
| **Defectos Corregidos y Verificados (`CORREGIDO`)** | 0 | **5** | 100% subsanados |
| **Tasa de Aprobación (% Pass)** | 75.0% | **100.0%** | 🟢 **APROBADO** |
| **Suites Específicas HU-48 / Misiones / OpenAPI (Vitest)** | 5 archivos / 39 tests pass | **8 archivos / 69 tests pass** (`69/69`) | 100% verde |
| **Suite Completa de Regresión (`npm test -- --run`)** | 147 archivos / 1487 tests pass | **148 archivos / 1493 tests pass** (`1493/1493`) | Sin regresiones |
| **Integración Gitflow (`git merge-tree origin/develop HEAD`)** | 0 conflictos | **0 conflictos** | Listo para merge |
| **Migraciones Kysely (`npm run db:migrate`)** | Migración `093` aplicada | **Migración `093` vigente y verificada** | Limpio en PostgreSQL 16 |
| **Chequeo Estático (`tsc --noEmit`, `eslint`, `next build`)** | 0 errores | **0 errores (`tsc`, `eslint` y `next build`)** | Limpio |

---

## 2. Registro Técnico de Defectos

### `BUG-H48-API-01`: Rechazo `HTTP 400 Bad Request` en `GET /api/misiones` ante parámetros de consulta con cadenas vacías
* **Severidad:** **ALTA** (Incumplimiento de CA-1 / CA-5 y falla de integración con formularios de filtros en `sgrai-web`).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * `src/app/api/misiones/route.ts` (`extraerQueryMisiones`)
  * `src/app/api/misiones/__tests__/route.test.ts`
* **Descripción de la Solución Aplicada:**
  Se incorporó la función `extraerQueryMisiones(searchParams)` para recortar espacios y omitir claves con longitud cero antes de invocar `ListarMisionesQuerySchema.safeParse(queryRaw)`.
* **Verificación en Re-Test:**
  `GET /api/misiones?estado=&tipoMision=&delegacionId=&busqueda=&prioridad=%20%20&eventoAtpId=&page=&limit=` con token de Supervisor devolvió `HTTP 200 OK` (`meta.total: 38`, `data.length: 20`). Prueba unitaria `BUG-H48-API-01` aprobada en `route.test.ts`.

---

### `BUG-H48-API-02`: Inconsistencia del filtro `delegacionId` en `GET /api/misiones` al retornar misiones pertenecientes a otras delegaciones territoriales
* **Severidad:** **ALTA** (Inconsistencia funcional en filtro territorial CA-5).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * `src/modules/misiones/mision-listado.repository.ts` (`listarMisionesPaginadoRepo`)
  * `src/modules/misiones/__tests__/mision-listado.repository.test.ts`
* **Descripción de la Solución Aplicada:**
  Se reemplazó la cláusula `OR` de seis columnas por `baseQuery.where("delegacion.id", "=", filtros.delegacionId)` alineada directamente con el `LEFT JOIN delegacion` basado en `COALESCE(incidente.delegacion_id, evento_prevencion.delegacion_id, prevencion.delegacion_id, recuperacion.delegacion_id, cuadrilla.delegacion_id, patrulla_verificadora.delegacion_id)`.
* **Verificación en Re-Test:**
  Consultando las 4 delegaciones en vivo (`DEL_NORTE`: 13, `DEL_SUR`: 13, `DEL_COSTA`: 6, `DEL_CALLE_CALLE`: 4), se obtuvo `0` registros con `delegacionId` discordante (`mismatch: 0`). Test de compilación SQL en `mision-listado.repository.test.ts` aprobado.

---

### `BUG-H48-API-03`: Omisión de `eventoPrevencion`, `eventoAtp` y `recuperacion.nombre` en `GET /api/misiones/{id}` para el drawer de inspección
* **Severidad:** **ALTA** (Afecta CA-2 y CA-4 en misiones autónomas de prevención sin punto crítico catalogado y trazabilidad ATP en el drawer lateral).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * `src/modules/misiones/mision.repository.ts` (`obtenerMisionDetallePorIdRepo`)
  * `src/modules/misiones/mision.service.ts` (`obtenerDetalleMisionService`)
  * `src/modules/misiones/mision.schema.ts` (`EventoPrevencionMisionResumenSchema`, `EventoAtpMisionResumenSchema`, `MisionDetalleCompletoSchema`)
  * `src/modules/misiones/__tests__/mision.schema.test.ts`
  * `src/modules/misiones/__tests__/mision.service.test.ts`
* **Descripción de la Solución Aplicada:**
  Se agregaron los `LEFT JOIN` a `evento_prevencion` (junto con su delegación), `recuperacion` y `evento_atp` en `obtenerMisionDetallePorIdRepo`, proyectando `eventoPrevencion`, `eventoAtp` y `recuperacion.nombre` en el DTO y esquema Zod de detalle.
* **Verificación en Re-Test:**
  `GET /api/misiones/82000000-0000-4000-8000-000000000005` (`MIS-2026-9005`) retornó `HTTP 200 OK` con objeto completo `eventoPrevencion` (`PREV-2026-9005`, sector `"Guacamayo"`, `delegacionNombre: "Delegación Municipal Sur"`). `GET /api/misiones/74200000-0000-4000-8000-000000000001` (`MIS-2026-7401`) retornó `recuperacion.nombre: "Entrega de techumbres y habitabilidad Niebla Alto"`. Pruebas unitarias en `mision.schema.test.ts` y `mision.service.test.ts` confirmaron la proyección de `eventoAtp`.

---

### `BUG-H48-API-04`: Desincronización del contrato OpenAPI 3.0 y `docs/api/misiones.md` en `GET /api/misiones/{id}` y `ListarMisionesQuerySchema`
* **Severidad:** **MEDIA** (Inconsistencia de contrato OpenAPI 3.0 y documentación técnica).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * `src/lib/openapi/index.ts`
  * `docs/api/misiones.md`
  * `src/modules/misiones/mision-listado.schema.ts`
  * `src/app/api/misiones/[id]/__tests__/route.test.ts`
  * `src/app/openapi.json/__tests__/route.test.ts`
* **Descripción de la Solución Aplicada:**
  Se eliminaron los headers manuales `authorization` y `x-user-id` de `GET /api/misiones/{id}` en OpenAPI dejando `security: [{ BearerAuth: [] }]`, se registraron `MisionDetalleCompleto` y `MisionDetalleResponse` en `components.schemas`, se actualizaron las descripciones H48 de `delegacionId` y `busqueda` en `ListarMisionesQuerySchema`, se eliminó la fila duplicada de `/rechazar` y la referencia a `X-User-Id` en `docs/api/misiones.md`, y se actualizaron los tests de `route.test.ts` para usar `Authorization: Bearer`.
* **Verificación en Re-Test:**
  `GET /openapi.json` en vivo confirmó `parameters: ["path:id"]`, `security: [{"BearerAuth":[]}]`, `MisionDetalleCompleto` y `MisionDetalleResponse` registrados en `components.schemas` (con `eventoPrevencion`, `eventoAtp` y `recuperacion.nombre`) y descripciones sincronizadas en `GET /api/misiones`. `GET /api/misiones/{id}` con solo `X-User-Id` respondió `HTTP 401 Unauthorized`.

---

### `BUG-H48-API-05`: Ordenamiento lexicográfico erróneo al consultar `GET /api/misiones?ordenarPor=prioridad`
* **Severidad:** **MEDIA** (Comportamiento incorrecto de ordenamiento por severidad operativa).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * `src/modules/misiones/mision-listado.repository.ts` (`listarMisionesPaginadoRepo`)
  * `src/modules/misiones/__tests__/mision-listado.repository.test.ts`
* **Descripción de la Solución Aplicada:**
  Se sustituyó `orderBy("mision.prioridad", orden)` por la expresión SQL ponderada `CASE mision.prioridad WHEN 'CRITICA' THEN 4 WHEN 'ALTA' THEN 3 WHEN 'MEDIA' THEN 2 WHEN 'BAJA' THEN 1 ELSE 0 END` acompañada de desempate por `mision.creado_en DESC`.
* **Verificación en Re-Test:**
  `GET /api/misiones?ordenarPor=prioridad&orden=desc&limit=38` retornó estrictamente la secuencia `CRITICA → ALTA → MEDIA → BAJA`, y con `orden=asc` la secuencia `BAJA → MEDIA → ALTA → CRITICA`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H48-API-01` | Rechazo HTTP 400 Bad Request en GET /api/misiones ante parámetros de consulta con cadenas vacías | Validación / Contrato | API / Route | Alta | Usuario Supervisor autenticado con token JWT válido | GET /api/misiones?estado=&tipoMision=&delegacionId=&busqueda=&prioridad=%20%20&eventoAtpId=&page=&limit= [Authorization: Bearer <TOKEN_SUPERVISOR>] | HTTP 200 OK ignorando parámetros vacíos como filtros no aplicados | HTTP 200 OK retornando listado paginado completo (meta.total: 38, data.length: 20) y test unitario aprobado | CORREGIDO | 07/12/2026 23:12 | 08/12/2026 23:37 | fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI |
| `BUG-H48-API-02` | Inconsistencia de filtro delegacionId retornando misiones cuya delegacionNombre pertenece a otra delegación | Funcional / Filtros | Repositorio / BD | Alta | Misiones reales en las 4 delegaciones comunales (Norte, Sur, Costa, Calle Calle) | GET /api/misiones?delegacionId={ID_DELEGACION}&limit=100 para las 4 delegaciones [Authorization: Bearer <TOKEN_SUPERVISOR>] | Todas las filas retornadas pertenecen a la delegación consultada según COALESCE efectivo | 0 discrepancias en las 4 delegaciones (Norte: 13, Sur: 13, Costa: 6, Calle Calle: 4; mismatch: 0) | CORREGIDO | 07/12/2026 23:12 | 08/12/2026 23:37 | fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI |
| `BUG-H48-API-03` | Omisión de eventoPrevencion, eventoAtp y recuperacion.nombre en detalle GET /api/misiones/{id} | Funcional / Contrato | Repositorio / Servicio | Alta | Misión PREVENCION MIS-2026-9005 (prevencion_id IS NULL) y RECUPERACION MIS-2026-7401 | GET /api/misiones/82000000-0000-4000-8000-000000000005 y GET /api/misiones/74200000-0000-4000-8000-000000000001 [Authorization: Bearer <TOKEN_SUPERVISOR>] | Objeto eventoPrevencion poblado, recuperacion.nombre presente y eventoAtp mapeado | MIS-2026-9005 retorna eventoPrevencion completo (PREV-2026-9005), MIS-2026-7401 expone recuperacion.nombre y unitarios cubren eventoAtp | CORREGIDO | 07/12/2026 23:12 | 08/12/2026 23:37 | fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI |
| `BUG-H48-API-04` | Desincronización de OpenAPI y docs/api/misiones.md en GET /api/misiones/{id} (x-user-id fantasma y schema sin registrar) | Contrato / OpenAPI | OpenAPI / Docs | Media | Servidor activo exponiendo GET /openapi.json y GET /api/misiones/{id} | GET /openapi.json y GET /api/misiones/f3800000-0000-4000-8000-000000000002 [Header: X-User-Id: 00000000-0000-4000-8000-000000000010] | Autenticación exclusivamente BearerAuth sin header x-user-id, MisionDetalleCompleto registrado y descripciones H48 al día | OpenAPI expone solo path:id con BearerAuth, MisionDetalleCompleto/Response registrados, descripciones al día y X-User-Id retorna 401 | CORREGIDO | 07/12/2026 23:12 | 08/12/2026 23:37 | fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI |
| `BUG-H48-API-05` | Ordenamiento lexicográfico erróneo al consultar GET /api/misiones con ordenarPor=prioridad | Funcional / Ordenamiento | Repositorio / SQL | Media | Misiones activas con prioridades CRITICA, ALTA, MEDIA y BAJA en PostgreSQL | GET /api/misiones?ordenarPor=prioridad&orden=desc&limit=38 y orden=asc [Authorization: Bearer <TOKEN_SUPERVISOR>] | Ordenamiento jerárquico operativo CRITICA > ALTA > MEDIA > BAJA (desc) y BAJA > MEDIA > ALTA > CRITICA (asc) | Secuencia desc exacta [CRITICA, ALTA, MEDIA, BAJA] y asc exacta [BAJA, MEDIA, ALTA, CRITICA] | CORREGIDO | 07/12/2026 23:12 | 08/12/2026 23:37 | fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI |
| `CP-H48-API-01` | Consulta autorizada GET /api/misiones con perfil SUPERVISOR (misiones:leer) y metadatos estándar H34 (CA-1, CA-7) | Funcional / RBAC | API / E2E Local | Crítica | Usuario supervisor@valdivia.cl activo con permiso misiones:leer en PostgreSQL | GET /api/misiones?page=1&limit=2 [Authorization: Bearer <TOKEN_SUPERVISOR>] | HTTP 200 OK con arreglo data de 2 elementos y objeto meta estándar (total: 38, totalPages: 19) | HTTP 200 OK retornando data paginada y meta: {total: 38, page: 1, limit: 2, totalPages: 19, hasNext: true, hasPrev: false} | APROBADO | 07/12/2026 23:13 | 08/12/2026 23:37 | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-02` | Proyección completa de campos de tabla en los 4 tipos tácticos ICS (VERIFICACION, ATENCION_CUADRILLA, PREVENCION, RECUPERACION) (CA-2) | Funcional / Datos | API / Servicio | Crítica | Misiones completadas y activas de los 4 tipos tácticos ICS en PostgreSQL | GET /api/misiones?tipoMision={TIPO}&estado=COMPLETADA&limit=1 para cada tipo ICS | Exposición de código, tipoMision, entidad asociada, unidad asignada, estado y fechas inicio/cierre | Todos los tipos retornan HTTP 200 OK con campos proyectados correctamente según origen y unidad | APROBADO | 07/12/2026 23:14 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-03` | Denegación de acceso 401 Unauthorized sin token, con token inválido o solo cabecera X-User-Id en GET /api/misiones (CA-7) | Seguridad / Auth | API / Guard | Crítica | Peticiones sin Bearer, con JWT adulterado o con X-User-Id únicamente | GET /api/misiones sin headers; con Bearer token.invalido.jwt; y con X-User-Id | HTTP 401 Unauthorized en los 3 escenarios impidiendo acceso anónimo o legacy | HTTP 401 Unauthorized devuelto en los 3 escenarios con mensajes de autenticación JWT | APROBADO | 07/12/2026 23:13 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-04` | Bloqueo RBAC 403 Forbidden en GET /api/misiones para roles sin misiones:leer ni permisos de terreno (CA-7) | Seguridad / RBAC | API / AuthService | Crítica | Usuario callcenter@valdivia.cl activo con rol CALL_CENTER autenticado | GET /api/misiones [Authorization: Bearer <TOKEN_CALL_CENTER>] | HTTP 403 Forbidden indicando ausencia de permiso misiones:leer | HTTP 403 Forbidden: "No cuenta con el permiso requerido: misiones:leer" (verificado nuevamente en Re-Test) | APROBADO | 07/12/2026 23:13 | 08/12/2026 23:37 | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-05` | Retrocompatibilidad controlada en GET /api/misiones para operadores de terreno PWA con permisos operativos | Compatibilidad / RBAC | API / Route | Alta | Usuario patrulla.h38@valdivia.cl autenticado y test unitario de fallback | GET /api/misiones?page=1&limit=2 [Authorization: Bearer <TOKEN_PATRULLA>] y route.test.ts | HTTP 200 OK garantizando operación de sincronización móvil sin romper PWA | HTTP 200 OK en vivo y test unitario de fallback misiones:terreno:verificar aprobado | APROBADO | 07/12/2026 23:13 | 08/12/2026 23:36 | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-06` | Modo solo lectura estricto: bloqueo 403 Forbidden para SUPERVISOR en todos los endpoints de mutación táctica (CA-3) | Seguridad / RBAC | API / Mutaciones | Crítica | Usuario supervisor@valdivia.cl autenticado con token JWT válido | POST /api/misiones, /aceptar, /rechazar, /cerrar, /reporte, /reportar-cierre-recuperacion | HTTP 403 Forbidden en las 6 rutas de mutación preservando solo lectura | Los 6 endpoints respondieron HTTP 403 Forbidden con detalle de permiso faltante | APROBADO | 07/12/2026 23:13 | 08/12/2026 23:37 | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-07` | Filtrado por estado operativo válido y rechazo HTTP 400 ante estado inexistente en GET /api/misiones (CA-2, CA-5) | Funcional / Validación | API / Schema | Alta | Misiones en distintos estados en BD y esquema ListarMisionesQuerySchema | GET /api/misiones?estado={PLANIFICADA\|DESPACHADA\|EN_CURSO\|COMPLETADA\|CANCELADA\|RECHAZADA} y ?estado=INVALIDO | HTTP 200 OK aceptando los 6 estados canónicos y HTTP 400 Bad Request para estado inválido | Todos los estados canónicos retornaron HTTP 200 OK y estado=INVALIDO devolvió HTTP 400 Bad Request | APROBADO | 07/12/2026 23:13 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-08` | Filtrado por tipoMision y combinación conjuntiva AND multicriterio (estado + tipoMision) en GET /api/misiones (CA-2, CA-5) | Funcional / Filtros | API / Repositorio | Alta | Misiones en múltiples estados y tipos en PostgreSQL | GET /api/misiones?estado=EN_CURSO&tipoMision=VERIFICACION [Authorization: Bearer <TOKEN_SUPERVISOR>] | HTTP 200 OK retornando únicamente la intersección exacta (EN_CURSO AND VERIFICACION) | HTTP 200 OK retornando exactamente 4 misiones VERIFICACION en estado EN_CURSO | APROBADO | 07/12/2026 23:13 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-09` | Búsqueda textual case-insensitive y saneamiento de comodines SQL ILIKE (% y _) en GET /api/misiones (CA-5) | Funcional / Seguridad | Repositorio / API | Alta | Misiones registradas con códigos MIS-*, eventos PREV-* y nombres operativos | GET /api/misiones?busqueda=MIS-2026-9005, ?busqueda=Guacamayo y ?busqueda=%25 | Coincidencia exacta en códigos/nombres y búsqueda literal de % retornando 0 resultados sin comodín masivo | busqueda=MIS-2026-9005 (1), busqueda=Guacamayo (1), busqueda=% (total: 0), busqueda=_ (total: 0) | APROBADO | 07/12/2026 23:13 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-10` | Respuesta estándar para estado vacío (EmptyState) ante búsqueda sin coincidencias o página fuera de rango (CA-6) | Funcional / Límite | API / Servicio | Alta | Usuario Supervisor autenticado | GET /api/misiones?busqueda=SIN_COINCIDENCIA_QA_999 y ?page=999&limit=20 | HTTP 200 OK con data: [], total: 0 / totalPages: 0 sin errores 404 ni 500 | Búsqueda sin coincidencias retornó data: [] y meta.total: 0, totalPages: 0 (re-verificado en Re-Test) | APROBADO | 07/12/2026 23:13 | 08/12/2026 23:37 | feat(misiones): create GET /api/misiones with filters and pagination |
| `CP-H48-API-11` | Consulta autorizada GET /api/misiones/{id} por SUPERVISOR verificando bitacoraTiempos (mision_hito), reportesTerreno y justificacionRechazo (CA-4) | Funcional / Integración | API / Servicio | Crítica | Misión MIS-H38-0002 con hitos en mision_hito y evaluación en reporte_terreno | GET /api/misiones/f3800000-0000-4000-8000-000000000002 [Authorization: Bearer <TOKEN_SUPERVISOR>] | HTTP 200 OK retornando bitacoraTiempos, reportesTerreno y justificacionRechazo | HTTP 200 OK con 2 hitos en bitacoraTiempos, 1 informe en reportesTerreno y justificacionRechazo: null (re-verificado 200 OK) | APROBADO | 07/12/2026 23:13 | 08/12/2026 23:37 | feat(api): implementar route handler GET /api/misiones/[id] y registro en openapi |
| `CP-H48-API-12` | Validación de parámetro de ruta id en GET /api/misiones/{id} (400 UUID inválido y 404 inexistente) (CA-4) | Validación / Robustez | API / Route | Media | Usuario Supervisor autenticado | GET /api/misiones/no-es-uuid y GET /api/misiones/00000000-0000-4000-8000-000000009999 | HTTP 400 Bad Request para formato no UUID y HTTP 404 Not Found para UUID inexistente | HTTP 400 y HTTP 404 retornados con mensajes descriptivos del dominio | APROBADO | 07/12/2026 23:13 | - | feat(api): implementar route handler GET /api/misiones/[id] y registro en openapi |
| `CP-H48-API-13` | Idempotencia DDL de migración 093, asignación de misiones:leer al rol SUPERVISOR y creación de 5 índices (CA-7) | Base de Datos / Migración | PostgreSQL / Kysely | Crítica | Base de datos PostgreSQL 16 operativa y suite de pruebas de migración | npm run db:migrate, consulta SQL a rol_permiso y pg_indexes, y Vitest 093_*.test.ts | Permiso misiones:leer asignado a SUPERVISOR y 5 índices creados sin errores ni duplicidades | Migración 093 verificada en PostgreSQL 16 y 3/3 tests en verde | APROBADO | 07/12/2026 23:11 | 08/12/2026 23:36 | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-14` | Contrato OpenAPI 3.0 en GET /api/misiones (BearerAuth, respuesta 403 y esquemas MisionItem / ListarMisionesResponse) (CA-1, CA-7) | Contrato / OpenAPI | OpenAPI / Spec | Alta | Servidor en ejecución y suite route.test.ts de OpenAPI | GET /openapi.json y npm test -- src/app/openapi.json/__tests__/route.test.ts | Operación GET /api/misiones con BearerAuth, respuesta 403 documentada y esquemas en components.schemas | Contrato OpenAPI 3.0 verificado en vivo y test unitario de OpenAPI aprobado (1/1) | APROBADO | 07/12/2026 23:13 | 08/12/2026 23:37 | docs(api): actualizar OpenAPI, misiones.md y matriz RBAC para H48 |
| `CP-H48-API-15` | Verificación integral de suite Vitest (regresión), chequeo de tipos TypeScript, ESLint, build y merge limpio con develop | Calidad / CI | Unitaria / Estática | Crítica | Rama feature/h48-listado-misiones-supervisor sin cambios sin confirmar | npm test -- --run, npx tsc --noEmit, npm run lint, npm run build, git merge-tree | 100% de pruebas en verde, 0 errores estáticos, build exitoso y 0 conflictos con develop | 148/148 archivos (1493/1493 tests pass), 8/8 suites H48 (69/69), 0 errores tsc/lint, build limpio y 0 conflictos | APROBADO | 07/12/2026 23:14 | 08/12/2026 23:37 | fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H48-API-01	Rechazo HTTP 400 Bad Request en GET /api/misiones ante parámetros de consulta con cadenas vacías	Validación / Contrato	API / Route	Alta	Usuario Supervisor autenticado con token JWT válido	GET /api/misiones?estado=&tipoMision=&delegacionId=&busqueda=&prioridad=%20%20&eventoAtpId=&page=&limit= [Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK ignorando parámetros vacíos como filtros no aplicados	HTTP 200 OK retornando listado paginado completo (meta.total: 38, data.length: 20) y test unitario aprobado	CORREGIDO	07/12/2026 23:12	08/12/2026 23:37	fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI
BUG-H48-API-02	Inconsistencia de filtro delegacionId retornando misiones cuya delegacionNombre pertenece a otra delegación	Funcional / Filtros	Repositorio / BD	Alta	Misiones reales en las 4 delegaciones comunales (Norte, Sur, Costa, Calle Calle)	GET /api/misiones?delegacionId={ID_DELEGACION}&limit=100 para las 4 delegaciones [Authorization: Bearer <TOKEN_SUPERVISOR>]	Todas las filas retornadas pertenecen a la delegación consultada según COALESCE efectivo	0 discrepancias en las 4 delegaciones (Norte: 13, Sur: 13, Costa: 6, Calle Calle: 4; mismatch: 0)	CORREGIDO	07/12/2026 23:12	08/12/2026 23:37	fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI
BUG-H48-API-03	Omisión de eventoPrevencion, eventoAtp y recuperacion.nombre en detalle GET /api/misiones/{id}	Funcional / Contrato	Repositorio / Servicio	Alta	Misión PREVENCION MIS-2026-9005 (prevencion_id IS NULL) y RECUPERACION MIS-2026-7401	GET /api/misiones/82000000-0000-4000-8000-000000000005 y GET /api/misiones/74200000-0000-4000-8000-000000000001 [Authorization: Bearer <TOKEN_SUPERVISOR>]	Objeto eventoPrevencion poblado, recuperacion.nombre presente y eventoAtp mapeado	MIS-2026-9005 retorna eventoPrevencion completo (PREV-2026-9005), MIS-2026-7401 expone recuperacion.nombre y unitarios cubren eventoAtp	CORREGIDO	07/12/2026 23:12	08/12/2026 23:37	fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI
BUG-H48-API-04	Desincronización de OpenAPI y docs/api/misiones.md en GET /api/misiones/{id} (x-user-id fantasma y schema sin registrar)	Contrato / OpenAPI	OpenAPI / Docs	Media	Servidor activo exponiendo GET /openapi.json y GET /api/misiones/{id}	GET /openapi.json y GET /api/misiones/f3800000-0000-4000-8000-000000000002 [Header: X-User-Id: 00000000-0000-4000-8000-000000000010]	Autenticación exclusivamente BearerAuth sin header x-user-id, MisionDetalleCompleto registrado y descripciones H48 al día	OpenAPI expone solo path:id con BearerAuth, MisionDetalleCompleto/Response registrados, descripciones al día y X-User-Id retorna 401	CORREGIDO	07/12/2026 23:12	08/12/2026 23:37	fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI
BUG-H48-API-05	Ordenamiento lexicográfico erróneo al consultar GET /api/misiones con ordenarPor=prioridad	Funcional / Ordenamiento	Repositorio / SQL	Media	Misiones activas con prioridades CRITICA, ALTA, MEDIA y BAJA en PostgreSQL	GET /api/misiones?ordenarPor=prioridad&orden=desc&limit=38 y orden=asc [Authorization: Bearer <TOKEN_SUPERVISOR>]	Ordenamiento jerárquico operativo CRITICA > ALTA > MEDIA > BAJA (desc) y BAJA > MEDIA > ALTA > CRITICA (asc)	Secuencia desc exacta [CRITICA, ALTA, MEDIA, BAJA] y asc exacta [BAJA, MEDIA, ALTA, CRITICA]	CORREGIDO	07/12/2026 23:12	08/12/2026 23:37	fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI
CP-H48-API-01	Consulta autorizada GET /api/misiones con perfil SUPERVISOR (misiones:leer) y metadatos estándar H34 (CA-1, CA-7)	Funcional / RBAC	API / E2E Local	Crítica	Usuario supervisor@valdivia.cl activo con permiso misiones:leer en PostgreSQL	GET /api/misiones?page=1&limit=2 [Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK con arreglo data de 2 elementos y objeto meta estándar (total: 38, totalPages: 19)	HTTP 200 OK retornando data paginada y meta: {total: 38, page: 1, limit: 2, totalPages: 19, hasNext: true, hasPrev: false}	APROBADO	07/12/2026 23:13	08/12/2026 23:37	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-02	Proyección completa de campos de tabla en los 4 tipos tácticos ICS (VERIFICACION, ATENCION_CUADRILLA, PREVENCION, RECUPERACION) (CA-2)	Funcional / Datos	API / Servicio	Crítica	Misiones completadas y activas de los 4 tipos tácticos ICS en PostgreSQL	GET /api/misiones?tipoMision={TIPO}&estado=COMPLETADA&limit=1 para cada tipo ICS	Exposición de código, tipoMision, entidad asociada, unidad asignada, estado y fechas inicio/cierre	Todos los tipos retornan HTTP 200 OK con campos proyectados correctamente según origen y unidad	APROBADO	07/12/2026 23:14	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-03	Denegación de acceso 401 Unauthorized sin token, con token inválido o solo cabecera X-User-Id en GET /api/misiones (CA-7)	Seguridad / Auth	API / Guard	Crítica	Peticiones sin Bearer, con JWT adulterado o con X-User-Id únicamente	GET /api/misiones sin headers; con Bearer token.invalido.jwt; y con X-User-Id	HTTP 401 Unauthorized en los 3 escenarios impidiendo acceso anónimo o legacy	HTTP 401 Unauthorized devuelto en los 3 escenarios con mensajes de autenticación JWT	APROBADO	07/12/2026 23:13	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-04	Bloqueo RBAC 403 Forbidden en GET /api/misiones para roles sin misiones:leer ni permisos de terreno (CA-7)	Seguridad / RBAC	API / AuthService	Crítica	Usuario callcenter@valdivia.cl activo con rol CALL_CENTER autenticado	GET /api/misiones [Authorization: Bearer <TOKEN_CALL_CENTER>]	HTTP 403 Forbidden indicando ausencia de permiso misiones:leer	HTTP 403 Forbidden: "No cuenta con el permiso requerido: misiones:leer" (verificado nuevamente en Re-Test)	APROBADO	07/12/2026 23:13	08/12/2026 23:37	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-05	Retrocompatibilidad controlada en GET /api/misiones para operadores de terreno PWA con permisos operativos	Compatibilidad / RBAC	API / Route	Alta	Usuario patrulla.h38@valdivia.cl autenticado y test unitario de fallback	GET /api/misiones?page=1&limit=2 [Authorization: Bearer <TOKEN_PATRULLA>] y route.test.ts	HTTP 200 OK garantizando operación de sincronización móvil sin romper PWA	HTTP 200 OK en vivo y test unitario de fallback misiones:terreno:verificar aprobado	APROBADO	07/12/2026 23:13	08/12/2026 23:36	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-06	Modo solo lectura estricto: bloqueo 403 Forbidden para SUPERVISOR en todos los endpoints de mutación táctica (CA-3)	Seguridad / RBAC	API / Mutaciones	Crítica	Usuario supervisor@valdivia.cl autenticado con token JWT válido	POST /api/misiones, /aceptar, /rechazar, /cerrar, /reporte, /reportar-cierre-recuperacion	HTTP 403 Forbidden en las 6 rutas de mutación preservando solo lectura	Los 6 endpoints respondieron HTTP 403 Forbidden con detalle de permiso faltante	APROBADO	07/12/2026 23:13	08/12/2026 23:37	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-07	Filtrado por estado operativo válido y rechazo HTTP 400 ante estado inexistente en GET /api/misiones (CA-2, CA-5)	Funcional / Validación	API / Schema	Alta	Misiones en distintos estados en BD y esquema ListarMisionesQuerySchema	GET /api/misiones?estado={PLANIFICADA|DESPACHADA|EN_CURSO|COMPLETADA|CANCELADA|RECHAZADA} y ?estado=INVALIDO	HTTP 200 OK aceptando los 6 estados canónicos y HTTP 400 Bad Request para estado inválido	Todos los estados canónicos retornaron HTTP 200 OK y estado=INVALIDO devolvió HTTP 400 Bad Request	APROBADO	07/12/2026 23:13	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-08	Filtrado por tipoMision y combinación conjuntiva AND multicriterio (estado + tipoMision) en GET /api/misiones (CA-2, CA-5)	Funcional / Filtros	API / Repositorio	Alta	Misiones en múltiples estados y tipos en PostgreSQL	GET /api/misiones?estado=EN_CURSO&tipoMision=VERIFICACION [Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK retornando únicamente la intersección exacta (EN_CURSO AND VERIFICACION)	HTTP 200 OK retornando exactamente 4 misiones VERIFICACION en estado EN_CURSO	APROBADO	07/12/2026 23:13	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-09	Búsqueda textual case-insensitive y saneamiento de comodines SQL ILIKE (% y _) en GET /api/misiones (CA-5)	Funcional / Seguridad	Repositorio / API	Alta	Misiones registradas con códigos MIS-*, eventos PREV-* y nombres operativos	GET /api/misiones?busqueda=MIS-2026-9005, ?busqueda=Guacamayo y ?busqueda=%25	Coincidencia exacta en códigos/nombres y búsqueda literal de % retornando 0 resultados sin comodín masivo	busqueda=MIS-2026-9005 (1), busqueda=Guacamayo (1), busqueda=% (total: 0), busqueda=_ (total: 0)	APROBADO	07/12/2026 23:13	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-10	Respuesta estándar para estado vacío (EmptyState) ante búsqueda sin coincidencias o página fuera de rango (CA-6)	Funcional / Límite	API / Servicio	Alta	Usuario Supervisor autenticado	GET /api/misiones?busqueda=SIN_COINCIDENCIA_QA_999 y ?page=999&limit=20	HTTP 200 OK con data: [], total: 0 / totalPages: 0 sin errores 404 ni 500	Búsqueda sin coincidencias retornó data: [] y meta.total: 0, totalPages: 0 (re-verificado en Re-Test)	APROBADO	07/12/2026 23:13	08/12/2026 23:37	feat(misiones): create GET /api/misiones with filters and pagination
CP-H48-API-11	Consulta autorizada GET /api/misiones/{id} por SUPERVISOR verificando bitacoraTiempos (mision_hito), reportesTerreno y justificacionRechazo (CA-4)	Funcional / Integración	API / Servicio	Crítica	Misión MIS-H38-0002 con hitos en mision_hito y evaluación en reporte_terreno	GET /api/misiones/f3800000-0000-4000-8000-000000000002 [Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK retornando bitacoraTiempos, reportesTerreno y justificacionRechazo	HTTP 200 OK con 2 hitos en bitacoraTiempos, 1 informe en reportesTerreno y justificacionRechazo: null (re-verificado 200 OK)	APROBADO	07/12/2026 23:13	08/12/2026 23:37	feat(api): implementar route handler GET /api/misiones/[id] y registro en openapi
CP-H48-API-12	Validación de parámetro de ruta id en GET /api/misiones/{id} (400 UUID inválido y 404 inexistente) (CA-4)	Validación / Robustez	API / Route	Media	Usuario Supervisor autenticado	GET /api/misiones/no-es-uuid y GET /api/misiones/00000000-0000-4000-8000-000000009999	HTTP 400 Bad Request para formato no UUID y HTTP 404 Not Found para UUID inexistente	HTTP 400 y HTTP 404 retornados con mensajes descriptivos del dominio	APROBADO	07/12/2026 23:13	-	feat(api): implementar route handler GET /api/misiones/[id] y registro en openapi
CP-H48-API-13	Idempotencia DDL de migración 093, asignación de misiones:leer al rol SUPERVISOR y creación de 5 índices (CA-7)	Base de Datos / Migración	PostgreSQL / Kysely	Crítica	Base de datos PostgreSQL 16 operativa y suite de pruebas de migración	npm run db:migrate, consulta SQL a rol_permiso y pg_indexes, y Vitest 093_*.test.ts	Permiso misiones:leer asignado a SUPERVISOR y 5 índices creados sin errores ni duplicidades	Migración 093 verificada en PostgreSQL 16 y 3/3 tests en verde	APROBADO	07/12/2026 23:11	08/12/2026 23:36	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-14	Contrato OpenAPI 3.0 en GET /api/misiones (BearerAuth, respuesta 403 y esquemas MisionItem / ListarMisionesResponse) (CA-1, CA-7)	Contrato / OpenAPI	OpenAPI / Spec	Alta	Servidor en ejecución y suite route.test.ts de OpenAPI	GET /openapi.json y npm test -- src/app/openapi.json/__tests__/route.test.ts	Operación GET /api/misiones con BearerAuth, respuesta 403 documentada y esquemas en components.schemas	Contrato OpenAPI 3.0 verificado en vivo y test unitario de OpenAPI aprobado (1/1)	APROBADO	07/12/2026 23:13	08/12/2026 23:37	docs(api): actualizar OpenAPI, misiones.md y matriz RBAC para H48
CP-H48-API-15	Verificación integral de suite Vitest (regresión), chequeo de tipos TypeScript, ESLint, build y merge limpio con develop	Calidad / CI	Unitaria / Estática	Crítica	Rama feature/h48-listado-misiones-supervisor sin cambios sin confirmar	npm test -- --run, npx tsc --noEmit, npm run lint, npm run build, git merge-tree	100% de pruebas en verde, 0 errores estáticos, build exitoso y 0 conflictos con develop	148/148 archivos (1493/1493 tests pass), 8/8 suites H48 (69/69), 0 errores tsc/lint, build limpio y 0 conflictos	APROBADO	07/12/2026 23:14	08/12/2026 23:37	fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI
```

---

## 5. Guía de Ejecución Paso a Paso

### 5.1. Migración Kysely, Análisis Estático y Suites Automatizadas (Vitest — Re-Test)

```bash
# 1. Aplicar migraciones Kysely e inspeccionar fusión contra origin/develop
npm run db:migrate
git merge-tree --write-tree origin/develop HEAD

# 2. Chequeo de tipos, análisis estático ESLint y compilación de producción
npx next typegen && npx tsc --noEmit
npm run lint
npm run build

# 3. Pruebas específicas de correcciones BUG-H48-API-01..05 y suites HU-48
npm test -- -t "BUG-H48-API" --reporter=verbose

npm test -- src/app/api/misiones/__tests__/route.test.ts \
  "src/app/api/misiones/[id]/__tests__/route.test.ts" \
  src/modules/misiones/__tests__/mision-listado.test.ts \
  src/modules/misiones/__tests__/mision-listado.repository.test.ts \
  src/modules/misiones/__tests__/mision.schema.test.ts \
  src/modules/misiones/__tests__/mision.service.test.ts \
  src/lib/db/migrations/__tests__/093_permiso_misiones_leer_supervisor_e_indices.test.ts \
  src/app/openapi.json/__tests__/route.test.ts --reporter=verbose

# 4. Suite completa de regresión
npm test -- --run
```

Salida observada:

```text
 ✓ src/lib/db/migrations/__tests__/093_permiso_misiones_leer_supervisor_e_indices.test.ts (3 tests) 10ms
 ✓ src/modules/misiones/__tests__/mision-listado.repository.test.ts (2 tests) 13ms
 ✓ src/modules/misiones/__tests__/mision-listado.test.ts (10 tests) 21ms
 ✓ src/modules/misiones/__tests__/mision.schema.test.ts (16 tests) 34ms
 ✓ src/app/api/misiones/[id]/__tests__/route.test.ts (8 tests)
 ✓ src/app/api/misiones/__tests__/route.test.ts (18 tests) 53ms
 ✓ src/modules/misiones/__tests__/mision.service.test.ts (11 tests) 18ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 293ms

Test Files  8 passed (8)
     Tests  69 passed (69)

Test Files  5 passed | 143 skipped (148) [-t "BUG-H48-API"]
     Tests  7 passed | 1486 skipped (1493)

Test Files  148 passed (148)
     Tests  1493 passed (1493)
```

### 5.2. Autenticación de Perfiles de Prueba

```bash
TOKEN_SUPERVISOR=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data.token)')

TOKEN_CALLCENTER=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data.token)')
```

### 5.3. Evidencias de Verificación en Re-Test (`BUG-H48-API-01` a `BUG-H48-API-05`)

#### `BUG-H48-API-01`: Parámetros de consulta vacíos en `GET /api/misiones`

```bash
curl -s -i "http://localhost:3001/api/misiones?estado=&tipoMision=&delegacionId=&busqueda=&prioridad=%20%20&eventoAtpId=&page=&limit=" \
  -H "Authorization: Bearer $TOKEN_SUPERVISOR"
```

```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Listado de misiones obtenido exitosamente","data":[...20 items...],"meta":{"total":38,"page":1,"limit":20,"totalPages":2,"hasNext":true,"hasPrev":false}}
```

#### `BUG-H48-API-02`: Coherencia territorial en filtro `delegacionId`

```bash
for del in "30000000-0000-4000-8000-000000000001" "30000000-0000-4000-8000-000000000002" "30000000-0000-4000-8000-000000000003" "30000000-0000-4000-8000-000000000004"; do
  curl -s "http://localhost:3001/api/misiones?delegacionId=$del&limit=100" \
    -H "Authorization: Bearer $TOKEN_SUPERVISOR"
done
```

```text
delegacionId=30000000-0000-4000-8000-000000000001 -> total: 13 mismatch: 0 [{"codigo":"MIS-H41-QA-001","del":"Delegación Municipal Norte"},{"codigo":"MIS-EST-0002","del":"Delegación Municipal Norte"}]
delegacionId=30000000-0000-4000-8000-000000000002 -> total: 13 mismatch: 0 [{"codigo":"MIS-H38-0001","del":"Delegación Municipal Sur"},{"codigo":"MIS-2026-9101","del":"Delegación Municipal Sur"}]
delegacionId=30000000-0000-4000-8000-000000000003 -> total: 6  mismatch: 0 [{"codigo":"MIS-EST-0001","del":"Delegación Municipal Costa"},{"codigo":"MIS-2026-7401","del":"Delegación Municipal Costa"}]
delegacionId=30000000-0000-4000-8000-000000000004 -> total: 4  mismatch: 0 [{"codigo":"MIS-2026-0102","del":"Delegación Municipal Calle Calle"},{"codigo":"MIS-2026-9004","del":"Delegación Municipal Calle Calle"}]
```

#### `BUG-H48-API-03`: Detalle `GET /api/misiones/{id}` en `PREVENCION` y `RECUPERACION`

```bash
curl -s "http://localhost:3001/api/misiones/82000000-0000-4000-8000-000000000005" \
  -H "Authorization: Bearer $TOKEN_SUPERVISOR"

curl -s "http://localhost:3001/api/misiones/74200000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer $TOKEN_SUPERVISOR"
```

```json
{
  "codigo": "MIS-2026-9005",
  "tipoMision": "PREVENCION",
  "incidente": null,
  "prevencion": null,
  "eventoPrevencion": {
    "id": "81000000-0000-4000-8000-000000000005",
    "codigo": "PREV-2026-9005",
    "nombre": "Operativo preventivo sin punto crítico catalogado (Guacamayo)",
    "descripcion": "Limpieza de zanja de evacuación con coordenadas directas de terreno.",
    "sector": "Guacamayo",
    "direccion": "Av. Circunvalación Sur altura 2400",
    "estado": "PLANIFICADA",
    "latitud": -39.864,
    "longitud": -73.2295,
    "delegacionNombre": "Delegación Municipal Sur"
  },
  "eventoAtp": null,
  "recuperacion": null
}
```

```json
{
  "codigo": "MIS-2026-7401",
  "tipoMision": "RECUPERACION",
  "recuperacion": {
    "id": "74100000-0000-4000-8000-000000000001",
    "codigo": "REC-2026-7401",
    "nombre": "Entrega de techumbres y habitabilidad Niebla Alto",
    "estado": "EN_EJECUCION",
    "sector": "Sector Niebla Alto"
  },
  "eventoAtp": null
}
```

#### `BUG-H48-API-04`: Contrato OpenAPI 3.0 y rechazo `401` ante `X-User-Id`

```bash
curl -s "http://localhost:3001/openapi.json" | node -e '
  const s = JSON.parse(require("fs").readFileSync(0,"utf8"));
  const det = s.paths["/api/misiones/{id}"].get;
  console.log("params:", det.parameters.map(p => `${p.in}:${p.name}`));
  console.log("security:", JSON.stringify(det.security));
  console.log("MisionDetalleCompleto:", Boolean(s.components.schemas.MisionDetalleCompleto));
  console.log("MisionDetalleResponse:", Boolean(s.components.schemas.MisionDetalleResponse));
'

curl -s -i "http://localhost:3001/api/misiones/f3800000-0000-4000-8000-000000000002" \
  -H "X-User-Id: 00000000-0000-4000-8000-000000000010"
```

```text
params: [ 'path:id' ]
security: [{"BearerAuth":[]}]
MisionDetalleCompleto: true
MisionDetalleResponse: true

HTTP/1.1 401 Unauthorized
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```

#### `BUG-H48-API-05`: Ordenamiento jerárquico de `ordenarPor=prioridad`

```bash
curl -s "http://localhost:3001/api/misiones?ordenarPor=prioridad&orden=desc&limit=38" \
  -H "Authorization: Bearer $TOKEN_SUPERVISOR"

curl -s "http://localhost:3001/api/misiones?ordenarPor=prioridad&orden=asc&limit=38" \
  -H "Authorization: Bearer $TOKEN_SUPERVISOR"
```

```text
desc prioridades únicas en orden: [ 'CRITICA', 'ALTA', 'MEDIA', 'BAJA' ]
desc primeros 8: ['MIS-EST-0001:CRITICA', 'MIS-H41-QA-001:CRITICA', 'MIS-H38-0002:CRITICA', 'MIS-H41-QA-002:CRITICA', 'MIS-2026-0102:CRITICA', 'MIS-2026-9002:CRITICA', 'MIS-2026-0001:CRITICA', 'MIS-2026-0003:CRITICA']
asc prioridades únicas en orden: [ 'BAJA', 'MEDIA', 'ALTA', 'CRITICA' ]
asc primeros 8: ['MIS-2026-9005:BAJA', 'MIS-2026-0011:BAJA', 'MIS-H38-0001:MEDIA', 'MIS-2026-7402:MEDIA', 'MIS-EST-0004:MEDIA', 'MIS-2026-9103:MEDIA', 'MIS-2026-9102:MEDIA', 'MIS-2026-0103:MEDIA']
```

### 5.4. Evidencias de Casos Funcionales y Seguridad (`CP-H48-API-01` a `CP-H48-API-15`)

#### `CP-H48-API-01` y `CP-H48-API-02`: Listado autorizado para `SUPERVISOR` y proyección de tipos ICS

```bash
curl -s -i "http://localhost:3001/api/misiones?page=1&limit=2" \
  -H "Authorization: Bearer $TOKEN_SUPERVISOR"
```

```http
HTTP/1.1 200 OK

{"message":"Listado de misiones obtenido exitosamente","data":[{"id":"f3800000-0000-4000-8000-000000000001","codigo":"MIS-H38-0001","titulo":"Verificación: Inundación - INC-H38-QA-001","descripcion":"Evaluar condiciones de vivienda, núcleo familiar y riesgos activos para asignar prioridad oficial.","tipoMision":"VERIFICACION","estado":"EN_CURSO","prioridad":"MEDIA","justificacionRechazo":null,"incidenteId":"a3800000-0000-4000-8000-000000000001","incidenteCodigo":"INC-H38-QA-001","incidenteTipoAfectacion":"Inundación","prevencionId":null,"prevencionCodigo":null,"prevencionNombre":null,"eventoPrevencionId":null,"eventoPrevencionCodigo":null,"eventoPrevencionNombre":null,"recuperacionId":null,"recuperacionCodigo":null,"recuperacionNombre":null,"eventoAtpId":null,"eventoAtpCodigo":null,"eventoAtpNombre":null,"cuadrillaId":null,"cuadrillaNombre":null,"patrullaId":"e3800000-0000-4000-8000-000000000001","patrullaNombre":"Patrulla Verificadora H38","delegacionId":"30000000-0000-4000-8000-000000000002","delegacionNombre":"Delegación Municipal Sur","fechaInicio":"2026-11-26T19:48:39.690Z","fechaCierre":null,"creadoEn":"2026-11-26T19:43:39.690Z","actualizadoEn":"2026-11-30T16:43:58.075Z"},{"id":"d1e10000-0000-4000-8000-000000000001","codigo":"MIS-EST-0001","titulo":"Verificación: Deslizamiento de tierra - INC-EST-0003","descripcion":"Acudir en patrulla rápida, delimitar perímetro con conos y evaluar estabilidad del terreno","tipoMision":"VERIFICACION","estado":"EN_CURSO","prioridad":"CRITICA","justificacionRechazo":null,"incidenteId":"a1e10000-0000-4000-8000-000000000003","incidenteCodigo":"INC-EST-0003","incidenteTipoAfectacion":"Deslizamiento de tierra","prevencionId":null,"prevencionCodigo":null,"prevencionNombre":null,"eventoPrevencionId":null,"eventoPrevencionCodigo":null,"eventoPrevencionNombre":null,"recuperacionId":null,"recuperacionCodigo":null,"recuperacionNombre":null,"eventoAtpId":null,"eventoAtpCodigo":null,"eventoAtpNombre":null,"cuadrillaId":null,"cuadrillaNombre":null,"patrullaId":"f1000000-0000-4000-8000-000000000001","patrullaNombre":"Patrulla Rápida Costa-1","delegacionId":"30000000-0000-4000-8000-000000000003","delegacionNombre":"Delegación Municipal Costa","fechaInicio":"2026-11-26T19:38:39.324Z","fechaCierre":null,"creadoEn":"2026-11-26T19:33:39.324Z","actualizadoEn":"2026-11-30T16:43:58.075Z"}],"meta":{"total":38,"page":1,"limit":2,"totalPages":19,"hasNext":true,"hasPrev":false}}
```

#### `CP-H48-API-03`, `CP-H48-API-04` y `CP-H48-API-06`: Autenticación (`401`), RBAC (`403`) y bloqueo de mutaciones en modo solo lectura

```bash
curl -s -i "http://localhost:3001/api/misiones"
curl -s -i "http://localhost:3001/api/misiones" -H "Authorization: Bearer token.invalido.jwt"
curl -s -i "http://localhost:3001/api/misiones" -H "Authorization: Bearer $TOKEN_CALLCENTER"

curl -s -w " [HTTP:%{http_code}]\n" -X POST "http://localhost:3001/api/misiones" -H "Authorization: Bearer $TOKEN_SUPERVISOR" -H "Content-Type: application/json" -d '{"incidenteId":"50000000-0000-4000-8000-000000000001","patrullaId":"f1000000-0000-4000-8000-000000000001"}'
curl -s -w " [HTTP:%{http_code}]\n" -X POST "http://localhost:3001/api/misiones/f4140000-0000-4000-8000-000000000001/aceptar" -H "Authorization: Bearer $TOKEN_SUPERVISOR" -H "Content-Type: application/json" -d '{}'
curl -s -w " [HTTP:%{http_code}]\n" -X POST "http://localhost:3001/api/misiones/f4140000-0000-4000-8000-000000000001/rechazar" -H "Authorization: Bearer $TOKEN_SUPERVISOR" -H "Content-Type: application/json" -d '{"justificacion_rechazo":"Intento de mutación no permitido"}'
curl -s -w " [HTTP:%{http_code}]\n" -X POST "http://localhost:3001/api/misiones/d1e10000-0000-4000-8000-000000000002/cerrar" -H "Authorization: Bearer $TOKEN_SUPERVISOR" -H "Content-Type: application/json" -d '{"resumenTecnico":"Cierre no autorizado"}'
curl -s -w " [HTTP:%{http_code}]\n" -X POST "http://localhost:3001/api/misiones/f3800000-0000-4000-8000-000000000001/reporte" -H "Authorization: Bearer $TOKEN_SUPERVISOR" -H "Content-Type: application/json" -d '{"dictamen":"REQUIERE_CUADRILLA","resumenTecnico":"Prueba"}'
curl -s -w " [HTTP:%{http_code}]\n" -X POST "http://localhost:3001/api/misiones/74200000-0000-4000-8000-000000000001/reportar-cierre-recuperacion" -H "Authorization: Bearer $TOKEN_SUPERVISOR" -H "Content-Type: application/json" -d '{"resumen":"Prueba"}'
```

Respuestas observadas:

```text
HTTP/1.1 401 Unauthorized -> {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
HTTP/1.1 401 Unauthorized -> {"message":"Token de sesión inválido o expirado."}
HTTP/1.1 403 Forbidden    -> {"message":"No cuenta con el permiso requerido: misiones:leer"}

POST /api/misiones                                  -> {"message":"Acceso denegado. Se requiere el perfil de Administrador o el permiso 'misiones:asignar' para despachar misiones operativas."} [HTTP:403]
POST /api/misiones/{id}/aceptar                     -> {"message":"No cuenta con el permiso requerido: misiones:terreno:ejecutar o misiones:terreno:verificar"} [HTTP:403]
POST /api/misiones/{id}/rechazar                    -> {"message":"No cuenta con ninguno de los permisos requeridos: misiones:terreno:ejecutar, misiones:terreno:verificar"} [HTTP:403]
POST /api/misiones/{id}/cerrar                      -> {"message":"No cuenta con el permiso requerido: misiones:terreno:ejecutar"} [HTTP:403]
POST /api/misiones/{id}/reporte                     -> {"message":"No cuenta con el permiso requerido: reportes:crear"} [HTTP:403]
POST /api/misiones/{id}/reportar-cierre-recuperacion -> {"message":"No cuenta con el permiso requerido: reportes:crear"} [HTTP:403]
```

#### `CP-H48-API-07`, `CP-H48-API-08`, `CP-H48-API-09` y `CP-H48-API-10`: Filtros, búsqueda segura y `EmptyState`

```bash
curl -s "http://localhost:3001/api/misiones?estado=EN_CURSO&tipoMision=VERIFICACION" -H "Authorization: Bearer $TOKEN_SUPERVISOR"
curl -s "http://localhost:3001/api/misiones?busqueda=MIS-2026-9005" -H "Authorization: Bearer $TOKEN_SUPERVISOR"
curl -s "http://localhost:3001/api/misiones?busqueda=%25" -H "Authorization: Bearer $TOKEN_SUPERVISOR"
curl -s "http://localhost:3001/api/misiones?busqueda=NO_EXISTE_RETEST_999" -H "Authorization: Bearer $TOKEN_SUPERVISOR"
```

Respuestas observadas:

```json
{"message":"Listado de misiones obtenido exitosamente","data":[],"meta":{"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false}}
```

#### `CP-H48-API-11` y `CP-H48-API-12`: Detalle de misión (`mision_hito` y `reporte_terreno`) y validaciones `400` / `404`

```bash
curl -s "http://localhost:3001/api/misiones/f3800000-0000-4000-8000-000000000002" -H "Authorization: Bearer $TOKEN_SUPERVISOR"
curl -s -i "http://localhost:3001/api/misiones/no-es-uuid" -H "Authorization: Bearer $TOKEN_SUPERVISOR"
curl -s -i "http://localhost:3001/api/misiones/00000000-0000-4000-8000-000000009999" -H "Authorization: Bearer $TOKEN_SUPERVISOR"
```

Respuestas observadas:

```text
GET /api/misiones/f3800000-0000-4000-8000-000000000002 -> HTTP 200 OK (2 hitos en bitacoraTiempos, 1 informe en reportesTerreno)
GET /api/misiones/no-es-uuid -> HTTP 400 Bad Request {"message":"El identificador de la misión proporcionado no es un UUID válido.","errors":[{"campo":"id","mensaje":"El identificador de la misión debe ser un UUID válido."}]}
GET /api/misiones/00000000-0000-4000-8000-000000009999 -> HTTP 404 Not Found {"message":"No se encontró ninguna misión con el identificador proporcionado."}
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (HU-48) | Alcance Backend (`sgrai-api`) | Casos de Prueba Vinculados | Estado de Cumplimiento | Observaciones |
|---|---|---|:---:|---|
| **CA-1:** Vista `/gestion/supervisor/misiones` consumiendo `GET /api/misiones` bajo estándar H34. | Endpoint `GET /api/misiones` con paginación estándar `meta`, contrato OpenAPI y tolerancia a query params vacíos de formularios. | `CP-H48-API-01`, `CP-H48-API-14`, `BUG-H48-API-01` | 🟢 Cumplido | Paginación `meta`, OpenAPI y saneamiento de query params vacíos verificados en Re-Test (`200 OK`). |
| **CA-2:** Tabla con Código, Tipo (`VERIFICACION`, `ATENCION_CUADRILLA`, `PREVENCION`, `RECUPERACION`), Incidente/Evento, Unidad, Estado (`PLANIFICADA`, `DESPACHADA`, `EN_CURSO`, `COMPLETADA`, `CANCELADA`, `RECHAZADA`), Fecha inicio y Fecha cierre. | Proyección completa en `MisionItemSchema` uniendo `incidente`, `prevencion`, `evento_prevencion`, `recuperacion`, `evento_atp`, `cuadrilla` y `patrulla_verificadora`, y ordenamiento jerárquico. | `CP-H48-API-02`, `CP-H48-API-07`, `CP-H48-API-08`, `BUG-H48-API-05` | 🟢 Cumplido | Campos proyectados para los 4 tipos ICS y 6 estados, con ordenamiento jerárquico de prioridad verificado en Re-Test. |
| **CA-3:** Modo de solo lectura estricto sin reasignar, cancelar o cerrar misiones. | Perfil `SUPERVISOR` restringido exclusivamente a permisos `:leer` y rechazado con `403` en rutas de mutación. | `CP-H48-API-06`, `CP-H48-API-13` | 🟢 Cumplido | Verificado en vivo `403 Forbidden` en los 6 endpoints mutadores de misiones. |
| **CA-4:** Drawer lateral con información completa: justificación de rechazo, `mision_hito` y `reporte_terreno`. | Endpoint `GET /api/misiones/{id}` autorizado para `SUPERVISOR` exponiendo `justificacionRechazo`, `bitacoraTiempos`, `reportesTerreno`, `eventoPrevencion`, `recuperacion` y `eventoAtp`. | `CP-H48-API-11`, `CP-H48-API-12`, `BUG-H48-API-03`, `BUG-H48-API-04` | 🟢 Cumplido | Detalle completo de prevención, recuperación, ATP, hitos y reportes verificado en vivo y en OpenAPI `components.schemas`. |
| **CA-5:** Filtros por estado, tipo de misión, delegación y buscador de texto. | Query params `estado`, `tipoMision`, `delegacionId` y `busqueda` en `GET /api/misiones`. | `CP-H48-API-07`, `CP-H48-API-08`, `CP-H48-API-09`, `BUG-H48-API-01`, `BUG-H48-API-02` | 🟢 Cumplido | Coherencia estricta de `delegacionId` (`0` discrepancias) y tolerancia a filtros vacíos verificadas en Re-Test. |
| **CA-6:** Renderizado de `EmptyState` cuando no hay misiones coincidentes. | Retorno `HTTP 200 OK` con `data: []` y `meta.total: 0` sin errores cuando no existen coincidencias. | `CP-H48-API-10` | 🟢 Cumplido | Verificado en búsqueda sin coincidencias y paginación fuera de rango. |
| **CA-7:** Permiso RBAC `misiones:leer` asignado al rol `SUPERVISOR`. | Migración idempotente `093_permiso_misiones_leer_supervisor_e_indices.ts` y validación `verificarPermiso(..., "misiones:leer")` en handlers. | `CP-H48-API-01`, `CP-H48-API-03`, `CP-H48-API-04`, `CP-H48-API-13`, `CP-H48-API-14` | 🟢 Cumplido | Asignación RBAC en `rol_permiso`, `401` y `403` verificados en PostgreSQL y runtime. |

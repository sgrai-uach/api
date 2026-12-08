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
>
> **Fecha de Auditoría Inicial:** 07/12/2026 23:15  
> **Estado de Certificación:** 🔴 **RECHAZADO (5 Defectos Abiertos Pendientes de Corrección)**

---

## 1. Resumen Ejecutivo

### 1.1 Alcance y Resultado de la Auditoría

Se ejecutó la auditoría técnica de código fuente, integración Gitflow, migraciones Kysely, análisis estático (`tsc --noEmit`, ESLint y compilación de producción Next.js), suite automatizada Vitest y pruebas funcionales/RBAC en vivo contra PostgreSQL 16 + PostGIS y el servidor HTTP de `sgrai-api` sobre la rama `feature/h48-listado-misiones-supervisor`.

La implementación base cubre adecuadamente el refuerzo RBAC del endpoint `GET /api/misiones` mediante el permiso `misiones:leer` (asignado al rol `SUPERVISOR` de forma idempotente en la migración `093`), la ampliación de proyección para misiones de prevención, recuperación y Eventos ATP, y el bloqueo efectivo de endpoints de mutación táctica para el perfil `SUPERVISOR`. No obstante, las pruebas de integración en vivo revelaron **5 defectos reales** (`BUG-H48-API-01` a `BUG-H48-API-05`) que impiden la aprobación del Pull Request hasta su corrección y posterior Re-Test.

### 1.2 Métricas Consolidadas de Calidad

| Métrica de Calidad | Resultado Obtenido | Estado |
|---|---|---|
| **Total de Casos en Matriz Consolidada** | **20** (5 Defectos + 15 Casos Funcionales / Seguridad / BD / Contrato) | Consolidado |
| **Casos Aprobados (`APROBADO`)** | **15** | 75.0% |
| **Defectos Abiertos (`ABIERTO`)** | **5** (`BUG-H48-API-01` a `BUG-H48-API-05`) | 25.0% (Bloqueante para merge) |
| **Tasa de Aprobación Inicial (% Pass)** | **75.0%** | 🔴 **RECHAZADO** |
| **Suites Específicas HU-48 / Misiones / OpenAPI (Vitest)** | **5 archivos / 39 pruebas aprobadas (`39/39`)** (más `9/9` en `mision.service.test.ts`) | Verde en pruebas unitarias |
| **Suite Completa de Regresión (`npm test -- --run`)** | **147 archivos / 1487 pruebas aprobadas (`1487/1487`)** | Sin regresiones detectadas |
| **Integración Gitflow (`git merge-tree origin/develop HEAD`)** | **0 conflictos** | Limpio |
| **Migraciones Kysely (`npm run db:migrate`)** | **Migración `093` aplicada con éxito (5 índices y permiso `misiones:leer`)** | Aplicada en PostgreSQL 16 |
| **Chequeo Estático (`tsc --noEmit`, `eslint`, `next build`)** | **0 errores de compilación ni lint** | Limpio |

---

## 2. Registro Técnico de Defectos

### `BUG-H48-API-01`: Rechazo `HTTP 400 Bad Request` en `GET /api/misiones` ante parámetros de consulta con cadenas vacías
* **Severidad:** **ALTA** (Incumplimiento de CA-1 / CA-5 y falla de integración con formularios de filtros en `sgrai-web`).
* **Estado:** 🔴 **ABIERTO**
* **Archivo Afectado:** `src/app/api/misiones/route.ts` (líneas 84-87).
* **Descripción del Defecto:**
  El Route Handler `GET /api/misiones` construye el objeto de consulta mediante `Object.fromEntries(searchParams.entries())` y lo entrega directamente a `ListarMisionesQuerySchema.safeParse(queryRaw)`. Cuando el cliente envía parámetros opcionales vacíos desde selectores o sincronización de URL (`?estado=&tipoMision=&delegacionId=&busqueda=`), Zod recibe `""` en lugar de `undefined` y rechaza la solicitud completa con `HTTP 400 Bad Request`.
* **Comportamiento Actual:**
  `GET /api/misiones?estado=&tipoMision=&delegacionId=&busqueda=` responde `HTTP 400 Bad Request` indicando errores de validación en `estado`, `tipoMision` y `delegacionId`.
* **Comportamiento Esperado:**
  Los parámetros de consulta vacíos o compuestos únicamente por espacios en blanco deben omitirse antes de validar contra `ListarMisionesQuerySchema`, respondiendo `HTTP 200 OK` equivalente a no haber aplicado dichos filtros (criterio ya estandarizado en `GET /api/incidentes` en HU-47).
* **Pasos para Reproducir:**
  1. Autenticarse como `supervisor@valdivia.cl` vía `POST /api/seguridad/login`.
  2. Ejecutar `GET /api/misiones?estado=&tipoMision=&delegacionId=&busqueda=` con cabecera `Authorization: Bearer <TOKEN_SUPERVISOR>`.
  3. Observar respuesta `HTTP 400 Bad Request`.

---

### `BUG-H48-API-02`: Inconsistencia del filtro `delegacionId` en `GET /api/misiones` al retornar misiones pertenecientes a otras delegaciones territoriales
* **Severidad:** **ALTA** (Inconsistencia funcional en filtro territorial CA-5).
* **Estado:** 🔴 **ABIERTO**
* **Archivo Afectado:** `src/modules/misiones/mision-listado.repository.ts` (líneas 63-69, 84-95 y 196-197).
* **Descripción del Defecto:**
  El repositorio resuelve la delegación mostrada en cada fila (`delegacionId` y `delegacionNombre`) mediante `LEFT JOIN delegacion ON delegacion.id = COALESCE(incidente.delegacion_id, evento_prevencion.delegacion_id, prevencion.delegacion_id, recuperacion.delegacion_id, cuadrilla.delegacion_id, patrulla_verificadora.delegacion_id)`. Sin embargo, al aplicar el filtro `WHERE` por `filtros.delegacionId`, utiliza una disyunción `OR` sin precedencia entre las seis columnas. En consecuencia, cuando una patrulla o cuadrilla adscrita a una delegación atiende un incidente o evento ubicado en otra delegación, la misión aparece al filtrar por la delegación de la unidad pero muestra una `delegacionNombre` distinta en la respuesta.
* **Comportamiento Actual:**
  Al consultar `GET /api/misiones?delegacionId=30000000-0000-4000-8000-000000000001&limit=100` (Delegación Municipal Norte), de 18 registros retornados, 5 misiones reales (`MIS-EST-0004`, `MIS-2026-9005`, `MIS-2026-9004`, `MIS-2026-0009` y `MIS-2026-0003`) devuelven `delegacionNombre: "Delegación Municipal Sur"` o `"Delegación Municipal Calle Calle"`.
* **Comportamiento Esperado:**
  El filtro `delegacionId` debe evaluar la delegación efectiva resuelta por la misma expresión `COALESCE(...)` utilizada en el `JOIN` y en la proyección `SELECT` (o filtrar sobre `delegacion.id = filtros.delegacionId`), garantizando coherencia estricta entre el filtro aplicado y la delegación mostrada en la tabla.
* **Pasos para Reproducir:**
  1. Ejecutar `GET /api/misiones?delegacionId=30000000-0000-4000-8000-000000000001&limit=100` con token de Supervisor.
  2. Inspeccionar el campo `delegacionId` y `delegacionNombre` de los elementos retornados.

---

### `BUG-H48-API-03`: Omisión de `eventoPrevencion`, `eventoAtp` y `recuperacion.nombre` en `GET /api/misiones/{id}` para el drawer de inspección
* **Severidad:** **ALTA** (Afecta CA-2 y CA-4 en misiones autónomas de prevención sin punto crítico catalogado y trazabilidad ATP en el drawer lateral).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/modules/misiones/mision.repository.ts` (`obtenerMisionDetallePorIdRepo`, líneas 202-307 y 573-647)
  * `src/modules/misiones/mision.service.ts` (`obtenerDetalleMisionService`, líneas 329-505)
  * `src/modules/misiones/mision.schema.ts` (`MisionDetalleCompletoSchema`, líneas 281-385)
* **Descripción del Defecto:**
  En `GET /api/misiones` se incorporaron los campos de `evento_prevencion`, `recuperacion` y `evento_atp` para mostrar el incidente o evento asociado en la tabla. No obstante, el endpoint de detalle `GET /api/misiones/{id}` (fuente de datos del drawer lateral definido en CA-4) no realiza `LEFT JOIN` hacia `evento_prevencion` ni `evento_atp`, y omite `recuperacion.nombre` y `delegacionNombre` en el objeto `recuperacion`. En misiones de tipo `PREVENCION` creadas sin punto crítico catalogado (`prevencion_id IS NULL`), el detalle devuelve `incidente: null`, `prevencion: null`, `recuperacion: null` y únicamente el UUID crudo `eventoPrevencionId`.
* **Comportamiento Actual:**
  `GET /api/misiones/82000000-0000-4000-8000-000000000005` (`MIS-2026-9005`, vinculada a `PREV-2026-9005`) retorna `incidente: null`, `prevencion: null`, `recuperacion: null` y `eventoPrevencionId: "81000000-0000-4000-8000-000000000005"` sin objeto descriptivo del evento de prevención ni del Evento ATP.
* **Comportamiento Esperado:**
  `GET /api/misiones/{id}` debe exponer el objeto `eventoPrevencion` (`id`, `codigo`, `nombre`, `descripcion`, `sector`, `direccion`, `estado`, `latitud`, `longitud`, `delegacionNombre`), el objeto `eventoAtp` vinculado (`id`, `codigo`, `nombre`, `nivelAlerta`, `estado`) cuando exista, y el atributo `nombre` dentro de `recuperacion`, tipados en `MisionDetalleCompletoSchema`.
* **Pasos para Reproducir:**
  1. Consultar `GET /api/misiones/82000000-0000-4000-8000-000000000005` con token de `SUPERVISOR`.
  2. Verificar que `incidente`, `prevencion` y `recuperacion` son `null` y no existe objeto `eventoPrevencion` ni `eventoAtp`.

---

### `BUG-H48-API-04`: Desincronización del contrato OpenAPI 3.0 y `docs/api/misiones.md` en `GET /api/misiones/{id}` y `ListarMisionesQuerySchema`
* **Severidad:** **MEDIA** (Inconsistencia de contrato OpenAPI 3.0 y documentación técnica).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/lib/openapi/index.ts` (líneas 1671-1680)
  * `docs/api/misiones.md` (líneas 54 y 147-152)
  * `src/modules/misiones/mision-listado.schema.ts` (líneas 43-46 y 60-63)
  * `src/app/api/misiones/[id]/__tests__/route.test.ts` (líneas 22-65)
* **Descripción del Defecto:**
  1. En `src/lib/openapi/index.ts`, la operación `GET /api/misiones/{id}` declara explícitamente los parámetros de cabecera `authorization` y `x-user-id`, y `docs/api/misiones.md` §3.2 documenta `X-User-Id` como cabecera válida. En tiempo de ejecución, `extraerUsuarioId` ignora `X-User-Id` y rechaza la petición con `HTTP 401 Unauthorized`.
  2. El esquema `MisionDetalleCompletoSchema` no se encuentra registrado mediante `registry.register("MisionDetalleCompleto", ...)` en `components.schemas`, generando un objeto anónimo inline en `GET /api/misiones/{id}`.
  3. En `ListarMisionesQuerySchema`, las descripciones OpenAPI de `delegacionId` y `busqueda` permanecen desactualizadas frente a las columnas incorporadas en H48, y en `docs/api/misiones.md` §2 figura duplicada la fila `POST /api/misiones/{id}/rechazar`.
* **Comportamiento Actual:**
  `GET /openapi.json` expone `header:x-user-id` en `/api/misiones/{id}` y `curl -H "X-User-Id: 00000000-0000-4000-8000-000000000010"` devuelve `HTTP 401 Unauthorized`.
* **Comportamiento Esperado:**
  El contrato OpenAPI de `GET /api/misiones/{id}` debe autenticar exclusivamente vía `security: [{ BearerAuth: [] }]` sin cabecera `x-user-id`, registrar `MisionDetalleCompleto` y `MisionDetalleResponse` en `components.schemas`, y mantener descripciones sincronizadas en `ListarMisionesQuerySchema` y `docs/api/misiones.md`.
* **Pasos para Reproducir:**
  1. Inspeccionar `paths["/api/misiones/{id}"].get.parameters` y `components.schemas` en `GET /openapi.json`.
  2. Ejecutar `GET /api/misiones/f3800000-0000-4000-8000-000000000002` enviando únicamente `-H "X-User-Id: 00000000-0000-4000-8000-000000000010"`.

---

### `BUG-H48-API-05`: Ordenamiento lexicográfico erróneo al consultar `GET /api/misiones?ordenarPor=prioridad`
* **Severidad:** **MEDIA** (Comportamiento incorrecto de ordenamiento por severidad operativa).
* **Estado:** 🔴 **ABIERTO**
* **Archivo Afectado:** `src/modules/misiones/mision-listado.repository.ts` (líneas 153-155).
* **Descripción del Defecto:**
  Cuando `ordenarPor` es `"prioridad"`, la consulta ejecuta `orderBy("mision.prioridad", orden)`. Al ser `mision.prioridad` una columna `VARCHAR` con los literales `'BAJA'`, `'MEDIA'`, `'ALTA'` y `'CRITICA'`, PostgreSQL ordena alfabéticamente (`MEDIA > CRITICA > BAJA > ALTA` en orden descendente y `ALTA < BAJA < CRITICA < MEDIA` en orden ascendente) en lugar de respetar la jerarquía de criticidad operativa.
* **Comportamiento Actual:**
  `GET /api/misiones?ordenarPor=prioridad&orden=desc` devuelve todas las misiones de prioridad `MEDIA` por encima de las misiones `CRITICA`.
* **Comportamiento Esperado:**
  El ordenamiento por prioridad debe aplicar ponderación explícita mediante expresión `CASE` (`CRITICA = 4`, `ALTA = 3`, `MEDIA = 2`, `BAJA = 1`), ubicando `CRITICA` en primer lugar cuando `orden=desc` y `BAJA` cuando `orden=asc`.
* **Pasos para Reproducir:**
  1. Ejecutar `GET /api/misiones?ordenarPor=prioridad&orden=desc&limit=20` con token de Supervisor.
  2. Observar los valores de `prioridad` en las primeras posiciones de `data`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H48-API-01` | Rechazo HTTP 400 Bad Request en GET /api/misiones ante parámetros de consulta con cadenas vacías | Validación / Contrato | API / Route | Alta | Usuario Supervisor autenticado con token JWT válido | GET /api/misiones?estado=&tipoMision=&delegacionId=&busqueda= [Authorization: Bearer <TOKEN_SUPERVISOR>] | HTTP 200 OK ignorando parámetros vacíos como filtros no aplicados | HTTP 400 Bad Request rechazando cadenas vacías en estado, tipoMision y delegacionId | ABIERTO | 07/12/2026 23:12 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H48-API-02` | Inconsistencia de filtro delegacionId retornando misiones cuya delegacionNombre pertenece a otra delegación | Funcional / Filtros | Repositorio / BD | Alta | Misiones reales con unidad en DEL_NORTE atendiendo emergencias en DEL_SUR y DEL_CALLE_CALLE | GET /api/misiones?delegacionId=30000000-0000-4000-8000-000000000001&limit=100 [Authorization: Bearer <TOKEN_SUPERVISOR>] | Todas las filas retornadas pertenecen a Delegación Municipal Norte según COALESCE efectivo | Retorna 18 filas donde 5 misiones (MIS-EST-0004, MIS-2026-9005, MIS-2026-9004, MIS-2026-0009, MIS-2026-0003) exponen Sur o Calle Calle | ABIERTO | 07/12/2026 23:12 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H48-API-03` | Omisión de eventoPrevencion, eventoAtp y recuperacion.nombre en detalle GET /api/misiones/{id} | Funcional / Contrato | Repositorio / Servicio | Alta | Misión PREVENCION MIS-2026-9005 sin punto crítico catalogado (prevencion_id IS NULL) | GET /api/misiones/82000000-0000-4000-8000-000000000005 [Authorization: Bearer <TOKEN_SUPERVISOR>] | Objeto eventoPrevencion poblado con código, nombre, sector y estado, más eventoAtp si aplica | Respuesta entrega incidente: null, prevencion: null, recuperacion: null y solo UUID crudo eventoPrevencionId | ABIERTO | 07/12/2026 23:12 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H48-API-04` | Desincronización de OpenAPI y docs/api/misiones.md en GET /api/misiones/{id} (x-user-id fantasma y schema sin registrar) | Contrato / OpenAPI | OpenAPI / Docs | Media | Servidor activo exponiendo GET /openapi.json y GET /api/misiones/{id} | GET /openapi.json y GET /api/misiones/f3800000-0000-4000-8000-000000000002 [Header: X-User-Id: 00000000-0000-4000-8000-000000000010] | Autenticación exclusivamente BearerAuth sin header x-user-id, MisionDetalleCompleto registrado y descripciones H48 al día | OpenAPI lista header:x-user-id rechazado con 401 en runtime, MisionDetalleCompleto sin registrar y descripciones desactualizadas | ABIERTO | 07/12/2026 23:12 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H48-API-05` | Ordenamiento lexicográfico erróneo al consultar GET /api/misiones con ordenarPor=prioridad | Funcional / Ordenamiento | Repositorio / SQL | Media | Misiones activas con prioridades CRITICA, ALTA, MEDIA y BAJA en PostgreSQL | GET /api/misiones?ordenarPor=prioridad&orden=desc&limit=10 [Authorization: Bearer <TOKEN_SUPERVISOR>] | Primeros registros ordenados jerárquicamente: CRITICA antes que ALTA, MEDIA y BAJA | Retorna 10 registros con prioridad MEDIA encabezando el listado por orden alfabético SQL | ABIERTO | 07/12/2026 23:12 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H48-API-01` | Consulta autorizada GET /api/misiones con perfil SUPERVISOR (misiones:leer) y metadatos estándar H34 (CA-1, CA-7) | Funcional / RBAC | API / E2E Local | Crítica | Usuario supervisor@valdivia.cl activo con permiso misiones:leer en PostgreSQL | GET /api/misiones?page=1&limit=2 [Authorization: Bearer <TOKEN_SUPERVISOR>] | HTTP 200 OK con arreglo data de 2 elementos y objeto meta estándar (total: 38, totalPages: 19) | HTTP 200 OK retornando data paginada y meta: {total: 38, page: 1, limit: 2, totalPages: 19, hasNext: true, hasPrev: false} | APROBADO | 07/12/2026 23:13 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-02` | Proyección completa de campos de tabla en los 4 tipos tácticos ICS (VERIFICACION, ATENCION_CUADRILLA, PREVENCION, RECUPERACION) (CA-2) | Funcional / Datos | API / Servicio | Crítica | Misiones completadas y activas de los 4 tipos tácticos ICS en PostgreSQL | GET /api/misiones?tipoMision={TIPO}&estado=COMPLETADA&limit=1 para cada tipo ICS | Exposición de código, tipoMision, entidad asociada, unidad asignada, estado y fechas inicio/cierre | Todos los tipos retornan HTTP 200 OK con campos proyectados correctamente según origen y unidad | APROBADO | 07/12/2026 23:14 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-03` | Denegación de acceso 401 Unauthorized sin token, con token inválido o solo cabecera X-User-Id en GET /api/misiones (CA-7) | Seguridad / Auth | API / Guard | Crítica | Peticiones sin Bearer, con JWT adulterado o con X-User-Id únicamente | GET /api/misiones sin headers; con Bearer token.invalido.jwt; y con X-User-Id | HTTP 401 Unauthorized en los 3 escenarios impidiendo acceso anónimo o legacy | HTTP 401 Unauthorized devuelto en los 3 escenarios con mensajes de autenticación JWT | APROBADO | 07/12/2026 23:13 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-04` | Bloqueo RBAC 403 Forbidden en GET /api/misiones para roles sin misiones:leer ni permisos de terreno (CA-7) | Seguridad / RBAC | API / AuthService | Crítica | Usuario callcenter@valdivia.cl activo con rol CALL_CENTER autenticado | GET /api/misiones [Authorization: Bearer <TOKEN_CALL_CENTER>] | HTTP 403 Forbidden indicando ausencia de permiso misiones:leer | HTTP 403 Forbidden: "No cuenta con el permiso requerido: misiones:leer" | APROBADO | 07/12/2026 23:13 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-05` | Retrocompatibilidad controlada en GET /api/misiones para operadores de terreno PWA con permisos operativos | Compatibilidad / RBAC | API / Route | Alta | Usuario patrulla.h38@valdivia.cl autenticado y test unitario de fallback | GET /api/misiones?page=1&limit=2 [Authorization: Bearer <TOKEN_PATRULLA>] y route.test.ts | HTTP 200 OK garantizando operación de sincronización móvil sin romper PWA | HTTP 200 OK en vivo y test unitario de fallback misiones:terreno:verificar aprobado | APROBADO | 07/12/2026 23:13 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-06` | Modo solo lectura estricto: bloqueo 403 Forbidden para SUPERVISOR en todos los endpoints de mutación táctica (CA-3) | Seguridad / RBAC | API / Mutaciones | Crítica | Usuario supervisor@valdivia.cl autenticado con token JWT válido | POST /api/misiones, /aceptar, /rechazar, /cerrar, /reporte, /reportar-cierre-recuperacion | HTTP 403 Forbidden en las 6 rutas de mutación preservando solo lectura | Los 6 endpoints respondieron HTTP 403 Forbidden con detalle de permiso faltante | APROBADO | 07/12/2026 23:13 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-07` | Filtrado por estado operativo válido y rechazo HTTP 400 ante estado inexistente en GET /api/misiones (CA-2, CA-5) | Funcional / Validación | API / Schema | Alta | Misiones en distintos estados en BD y esquema ListarMisionesQuerySchema | GET /api/misiones?estado={PLANIFICADA\|DESPACHADA\|EN_CURSO\|COMPLETADA\|CANCELADA\|RECHAZADA} y ?estado=INVALIDO | HTTP 200 OK aceptando los 6 estados canónicos y HTTP 400 Bad Request para estado inválido | Todos los estados canónicos retornaron HTTP 200 OK y estado=INVALIDO devolvió HTTP 400 Bad Request | APROBADO | 07/12/2026 23:13 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-08` | Filtrado por tipoMision y combinación conjuntiva AND multicriterio (estado + tipoMision) en GET /api/misiones (CA-2, CA-5) | Funcional / Filtros | API / Repositorio | Alta | Misiones en múltiples estados y tipos en PostgreSQL | GET /api/misiones?estado=EN_CURSO&tipoMision=VERIFICACION [Authorization: Bearer <TOKEN_SUPERVISOR>] | HTTP 200 OK retornando únicamente la intersección exacta (EN_CURSO AND VERIFICACION) | HTTP 200 OK retornando exactamente 4 misiones VERIFICACION en estado EN_CURSO | APROBADO | 07/12/2026 23:13 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-09` | Búsqueda textual case-insensitive y saneamiento de comodines SQL ILIKE (% y _) en GET /api/misiones (CA-5) | Funcional / Seguridad | Repositorio / API | Alta | Misiones registradas con códigos MIS-*, eventos PREV-* y nombres operativos | GET /api/misiones?busqueda=MIS-2026-9005, ?busqueda=Guacamayo y ?busqueda=%25 | Coincidencia exacta en códigos/nombres y búsqueda literal de % retornando 0 resultados sin comodín masivo | busqueda=MIS-2026-9005 (1), busqueda=Guacamayo (1), busqueda=% (total: 0), busqueda=_ (total: 0) | APROBADO | 07/12/2026 23:13 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-10` | Respuesta estándar para estado vacío (EmptyState) ante búsqueda sin coincidencias o página fuera de rango (CA-6) | Funcional / Límite | API / Servicio | Alta | Usuario Supervisor autenticado | GET /api/misiones?busqueda=SIN_COINCIDENCIA_QA_999 y ?page=999&limit=20 | HTTP 200 OK con data: [], total: 0 / totalPages: 0 sin errores 404 ni 500 | Búsqueda sin coincidencias retornó data: [] y meta.total: 0, totalPages: 0 | APROBADO | 07/12/2026 23:13 | - | feat(misiones): create GET /api/misiones with filters and pagination |
| `CP-H48-API-11` | Consulta autorizada GET /api/misiones/{id} por SUPERVISOR verificando bitacoraTiempos (mision_hito), reportesTerreno y justificacionRechazo (CA-4) | Funcional / Integración | API / Servicio | Crítica | Misión MIS-H38-0002 con hitos en mision_hito y evaluación en reporte_terreno | GET /api/misiones/f3800000-0000-4000-8000-000000000002 [Authorization: Bearer <TOKEN_SUPERVISOR>] | HTTP 200 OK retornando bitacoraTiempos, reportesTerreno y justificacionRechazo | HTTP 200 OK con 2 hitos en bitacoraTiempos, 1 informe en reportesTerreno y justificacionRechazo: null | APROBADO | 07/12/2026 23:13 | - | feat(api): implementar route handler GET /api/misiones/[id] y registro en openapi |
| `CP-H48-API-12` | Validación de parámetro de ruta id en GET /api/misiones/{id} (400 UUID inválido y 404 inexistente) (CA-4) | Validación / Robustez | API / Route | Media | Usuario Supervisor autenticado | GET /api/misiones/no-es-uuid y GET /api/misiones/00000000-0000-4000-8000-000000009999 | HTTP 400 Bad Request para formato no UUID y HTTP 404 Not Found para UUID inexistente | HTTP 400 y HTTP 404 retornados con mensajes descriptivos del dominio | APROBADO | 07/12/2026 23:13 | - | feat(api): implementar route handler GET /api/misiones/[id] y registro en openapi |
| `CP-H48-API-13` | Idempotencia DDL de migración 093, asignación de misiones:leer al rol SUPERVISOR y creación de 5 índices (CA-7) | Base de Datos / Migración | PostgreSQL / Kysely | Crítica | Base de datos PostgreSQL 16 operativa y suite de pruebas de migración | npm run db:migrate, consulta SQL a rol_permiso y pg_indexes, y Vitest 093_*.test.ts | Permiso misiones:leer asignado a SUPERVISOR y 5 índices creados sin errores ni duplicidades | Migración 093 aplicada limpiamente, SUPERVISOR con 6 permisos (:leer), 5 índices creados y 3/3 tests en verde | APROBADO | 07/12/2026 23:11 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H48-API-14` | Contrato OpenAPI 3.0 en GET /api/misiones (BearerAuth, respuesta 403 y esquemas MisionItem / ListarMisionesResponse) (CA-1, CA-7) | Contrato / OpenAPI | OpenAPI / Spec | Alta | Servidor en ejecución y suite route.test.ts de OpenAPI | GET /openapi.json y npm test -- src/app/openapi.json/__tests__/route.test.ts | Operación GET /api/misiones con BearerAuth, respuesta 403 documentada y esquemas en components.schemas | Contrato OpenAPI 3.0 verificado en vivo y test unitario de OpenAPI aprobado (1/1) | APROBADO | 07/12/2026 23:13 | - | docs(api): actualizar OpenAPI, misiones.md y matriz RBAC para H48 |
| `CP-H48-API-15` | Verificación integral de suite Vitest (regresión), chequeo de tipos TypeScript, ESLint, build y merge limpio con develop | Calidad / CI | Unitaria / Estática | Crítica | Rama feature/h48-listado-misiones-supervisor sin cambios sin confirmar | npm test -- --run, npx tsc --noEmit, npm run lint, npm run build, git merge-tree | 100% de pruebas en verde, 0 errores estáticos, build exitoso y 0 conflictos con develop | 147/147 archivos (1487/1487 tests pass), 0 errores tsc/lint, build Turbopack limpio y 0 conflictos | APROBADO | 07/12/2026 23:14 | - | docs(api): actualizar OpenAPI, misiones.md y matriz RBAC para H48 |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H48-API-01	Rechazo HTTP 400 Bad Request en GET /api/misiones ante parámetros de consulta con cadenas vacías	Validación / Contrato	API / Route	Alta	Usuario Supervisor autenticado con token JWT válido	GET /api/misiones?estado=&tipoMision=&delegacionId=&busqueda= [Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK ignorando parámetros vacíos como filtros no aplicados	HTTP 400 Bad Request rechazando cadenas vacías en estado, tipoMision y delegacionId	ABIERTO	07/12/2026 23:12	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H48-API-02	Inconsistencia de filtro delegacionId retornando misiones cuya delegacionNombre pertenece a otra delegación	Funcional / Filtros	Repositorio / BD	Alta	Misiones reales con unidad en DEL_NORTE atendiendo emergencias en DEL_SUR y DEL_CALLE_CALLE	GET /api/misiones?delegacionId=30000000-0000-4000-8000-000000000001&limit=100 [Authorization: Bearer <TOKEN_SUPERVISOR>]	Todas las filas retornadas pertenecen a Delegación Municipal Norte según COALESCE efectivo	Retorna 18 filas donde 5 misiones (MIS-EST-0004, MIS-2026-9005, MIS-2026-9004, MIS-2026-0009, MIS-2026-0003) exponen Sur o Calle Calle	ABIERTO	07/12/2026 23:12	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H48-API-03	Omisión de eventoPrevencion, eventoAtp y recuperacion.nombre en detalle GET /api/misiones/{id}	Funcional / Contrato	Repositorio / Servicio	Alta	Misión PREVENCION MIS-2026-9005 sin punto crítico catalogado (prevencion_id IS NULL)	GET /api/misiones/82000000-0000-4000-8000-000000000005 [Authorization: Bearer <TOKEN_SUPERVISOR>]	Objeto eventoPrevencion poblado con código, nombre, sector y estado, más eventoAtp si aplica	Respuesta entrega incidente: null, prevencion: null, recuperacion: null y solo UUID crudo eventoPrevencionId	ABIERTO	07/12/2026 23:12	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H48-API-04	Desincronización de OpenAPI y docs/api/misiones.md en GET /api/misiones/{id} (x-user-id fantasma y schema sin registrar)	Contrato / OpenAPI	OpenAPI / Docs	Media	Servidor activo exponiendo GET /openapi.json y GET /api/misiones/{id}	GET /openapi.json y GET /api/misiones/f3800000-0000-4000-8000-000000000002 [Header: X-User-Id: 00000000-0000-4000-8000-000000000010]	Autenticación exclusivamente BearerAuth sin header x-user-id, MisionDetalleCompleto registrado y descripciones H48 al día	OpenAPI lista header:x-user-id rechazado con 401 en runtime, MisionDetalleCompleto sin registrar y descripciones desactualizadas	ABIERTO	07/12/2026 23:12	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H48-API-05	Ordenamiento lexicográfico erróneo al consultar GET /api/misiones con ordenarPor=prioridad	Funcional / Ordenamiento	Repositorio / SQL	Media	Misiones activas con prioridades CRITICA, ALTA, MEDIA y BAJA en PostgreSQL	GET /api/misiones?ordenarPor=prioridad&orden=desc&limit=10 [Authorization: Bearer <TOKEN_SUPERVISOR>]	Primeros registros ordenados jerárquicamente: CRITICA antes que ALTA, MEDIA y BAJA	Retorna 10 registros con prioridad MEDIA encabezando el listado por orden alfabético SQL	ABIERTO	07/12/2026 23:12	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H48-API-01	Consulta autorizada GET /api/misiones con perfil SUPERVISOR (misiones:leer) y metadatos estándar H34 (CA-1, CA-7)	Funcional / RBAC	API / E2E Local	Crítica	Usuario supervisor@valdivia.cl activo con permiso misiones:leer en PostgreSQL	GET /api/misiones?page=1&limit=2 [Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK con arreglo data de 2 elementos y objeto meta estándar (total: 38, totalPages: 19)	HTTP 200 OK retornando data paginada y meta: {total: 38, page: 1, limit: 2, totalPages: 19, hasNext: true, hasPrev: false}	APROBADO	07/12/2026 23:13	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-02	Proyección completa de campos de tabla en los 4 tipos tácticos ICS (VERIFICACION, ATENCION_CUADRILLA, PREVENCION, RECUPERACION) (CA-2)	Funcional / Datos	API / Servicio	Crítica	Misiones completadas y activas de los 4 tipos tácticos ICS en PostgreSQL	GET /api/misiones?tipoMision={TIPO}&estado=COMPLETADA&limit=1 para cada tipo ICS	Exposición de código, tipoMision, entidad asociada, unidad asignada, estado y fechas inicio/cierre	Todos los tipos retornan HTTP 200 OK con campos proyectados correctamente según origen y unidad	APROBADO	07/12/2026 23:14	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-03	Denegación de acceso 401 Unauthorized sin token, con token inválido o solo cabecera X-User-Id en GET /api/misiones (CA-7)	Seguridad / Auth	API / Guard	Crítica	Peticiones sin Bearer, con JWT adulterado o con X-User-Id únicamente	GET /api/misiones sin headers; con Bearer token.invalido.jwt; y con X-User-Id	HTTP 401 Unauthorized en los 3 escenarios impidiendo acceso anónimo o legacy	HTTP 401 Unauthorized devuelto en los 3 escenarios con mensajes de autenticación JWT	APROBADO	07/12/2026 23:13	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-04	Bloqueo RBAC 403 Forbidden en GET /api/misiones para roles sin misiones:leer ni permisos de terreno (CA-7)	Seguridad / RBAC	API / AuthService	Crítica	Usuario callcenter@valdivia.cl activo con rol CALL_CENTER autenticado	GET /api/misiones [Authorization: Bearer <TOKEN_CALL_CENTER>]	HTTP 403 Forbidden indicando ausencia de permiso misiones:leer	HTTP 403 Forbidden: "No cuenta con el permiso requerido: misiones:leer"	APROBADO	07/12/2026 23:13	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-05	Retrocompatibilidad controlada en GET /api/misiones para operadores de terreno PWA con permisos operativos	Compatibilidad / RBAC	API / Route	Alta	Usuario patrulla.h38@valdivia.cl autenticado y test unitario de fallback	GET /api/misiones?page=1&limit=2 [Authorization: Bearer <TOKEN_PATRULLA>] y route.test.ts	HTTP 200 OK garantizando operación de sincronización móvil sin romper PWA	HTTP 200 OK en vivo y test unitario de fallback misiones:terreno:verificar aprobado	APROBADO	07/12/2026 23:13	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-06	Modo solo lectura estricto: bloqueo 403 Forbidden para SUPERVISOR en todos los endpoints de mutación táctica (CA-3)	Seguridad / RBAC	API / Mutaciones	Crítica	Usuario supervisor@valdivia.cl autenticado con token JWT válido	POST /api/misiones, /aceptar, /rechazar, /cerrar, /reporte, /reportar-cierre-recuperacion	HTTP 403 Forbidden en las 6 rutas de mutación preservando solo lectura	Los 6 endpoints respondieron HTTP 403 Forbidden con detalle de permiso faltante	APROBADO	07/12/2026 23:13	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-07	Filtrado por estado operativo válido y rechazo HTTP 400 ante estado inexistente en GET /api/misiones (CA-2, CA-5)	Funcional / Validación	API / Schema	Alta	Misiones en distintos estados en BD y esquema ListarMisionesQuerySchema	GET /api/misiones?estado={PLANIFICADA|DESPACHADA|EN_CURSO|COMPLETADA|CANCELADA|RECHAZADA} y ?estado=INVALIDO	HTTP 200 OK aceptando los 6 estados canónicos y HTTP 400 Bad Request para estado inválido	Todos los estados canónicos retornaron HTTP 200 OK y estado=INVALIDO devolvió HTTP 400 Bad Request	APROBADO	07/12/2026 23:13	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-08	Filtrado por tipoMision y combinación conjuntiva AND multicriterio (estado + tipoMision) en GET /api/misiones (CA-2, CA-5)	Funcional / Filtros	API / Repositorio	Alta	Misiones en múltiples estados y tipos en PostgreSQL	GET /api/misiones?estado=EN_CURSO&tipoMision=VERIFICACION [Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK retornando únicamente la intersección exacta (EN_CURSO AND VERIFICACION)	HTTP 200 OK retornando exactamente 4 misiones VERIFICACION en estado EN_CURSO	APROBADO	07/12/2026 23:13	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-09	Búsqueda textual case-insensitive y saneamiento de comodines SQL ILIKE (% y _) en GET /api/misiones (CA-5)	Funcional / Seguridad	Repositorio / API	Alta	Misiones registradas con códigos MIS-*, eventos PREV-* y nombres operativos	GET /api/misiones?busqueda=MIS-2026-9005, ?busqueda=Guacamayo y ?busqueda=%25	Coincidencia exacta en códigos/nombres y búsqueda literal de % retornando 0 resultados sin comodín masivo	busqueda=MIS-2026-9005 (1), busqueda=Guacamayo (1), busqueda=% (total: 0), busqueda=_ (total: 0)	APROBADO	07/12/2026 23:13	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-10	Respuesta estándar para estado vacío (EmptyState) ante búsqueda sin coincidencias o página fuera de rango (CA-6)	Funcional / Límite	API / Servicio	Alta	Usuario Supervisor autenticado	GET /api/misiones?busqueda=SIN_COINCIDENCIA_QA_999 y ?page=999&limit=20	HTTP 200 OK con data: [], total: 0 / totalPages: 0 sin errores 404 ni 500	Búsqueda sin coincidencias retornó data: [] y meta.total: 0, totalPages: 0	APROBADO	07/12/2026 23:13	-	feat(misiones): create GET /api/misiones with filters and pagination
CP-H48-API-11	Consulta autorizada GET /api/misiones/{id} por SUPERVISOR verificando bitacoraTiempos (mision_hito), reportesTerreno y justificacionRechazo (CA-4)	Funcional / Integración	API / Servicio	Crítica	Misión MIS-H38-0002 con hitos en mision_hito y evaluación en reporte_terreno	GET /api/misiones/f3800000-0000-4000-8000-000000000002 [Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK retornando bitacoraTiempos, reportesTerreno y justificacionRechazo	HTTP 200 OK con 2 hitos en bitacoraTiempos, 1 informe en reportesTerreno y justificacionRechazo: null	APROBADO	07/12/2026 23:13	-	feat(api): implementar route handler GET /api/misiones/[id] y registro en openapi
CP-H48-API-12	Validación de parámetro de ruta id en GET /api/misiones/{id} (400 UUID inválido y 404 inexistente) (CA-4)	Validación / Robustez	API / Route	Media	Usuario Supervisor autenticado	GET /api/misiones/no-es-uuid y GET /api/misiones/00000000-0000-4000-8000-000000009999	HTTP 400 Bad Request para formato no UUID y HTTP 404 Not Found para UUID inexistente	HTTP 400 y HTTP 404 retornados con mensajes descriptivos del dominio	APROBADO	07/12/2026 23:13	-	feat(api): implementar route handler GET /api/misiones/[id] y registro en openapi
CP-H48-API-13	Idempotencia DDL de migración 093, asignación de misiones:leer al rol SUPERVISOR y creación de 5 índices (CA-7)	Base de Datos / Migración	PostgreSQL / Kysely	Crítica	Base de datos PostgreSQL 16 operativa y suite de pruebas de migración	npm run db:migrate, consulta SQL a rol_permiso y pg_indexes, y Vitest 093_*.test.ts	Permiso misiones:leer asignado a SUPERVISOR y 5 índices creados sin errores ni duplicidades	Migración 093 aplicada limpiamente, SUPERVISOR con 6 permisos (:leer), 5 índices creados y 3/3 tests en verde	APROBADO	07/12/2026 23:11	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H48-API-14	Contrato OpenAPI 3.0 en GET /api/misiones (BearerAuth, respuesta 403 y esquemas MisionItem / ListarMisionesResponse) (CA-1, CA-7)	Contrato / OpenAPI	OpenAPI / Spec	Alta	Servidor en ejecución y suite route.test.ts de OpenAPI	GET /openapi.json y npm test -- src/app/openapi.json/__tests__/route.test.ts	Operación GET /api/misiones con BearerAuth, respuesta 403 documentada y esquemas en components.schemas	Contrato OpenAPI 3.0 verificado en vivo y test unitario de OpenAPI aprobado (1/1)	APROBADO	07/12/2026 23:13	-	docs(api): actualizar OpenAPI, misiones.md y matriz RBAC para H48
CP-H48-API-15	Verificación integral de suite Vitest (regresión), chequeo de tipos TypeScript, ESLint, build y merge limpio con develop	Calidad / CI	Unitaria / Estática	Crítica	Rama feature/h48-listado-misiones-supervisor sin cambios sin confirmar	npm test -- --run, npx tsc --noEmit, npm run lint, npm run build, git merge-tree	100% de pruebas en verde, 0 errores estáticos, build exitoso y 0 conflictos con develop	147/147 archivos (1487/1487 tests pass), 0 errores tsc/lint, build Turbopack limpio y 0 conflictos	APROBADO	07/12/2026 23:14	-	docs(api): actualizar OpenAPI, misiones.md y matriz RBAC para H48
```

---

## 5. Guía de Ejecución Paso a Paso

### 5.1. Migración Kysely, Análisis Estático y Suites Automatizadas (Vitest)

```bash
# 1. Aplicar migraciones Kysely e inspeccionar fusión contra origin/develop
npm run db:migrate
git merge-tree --write-tree origin/develop HEAD

# 2. Chequeo de tipos, análisis estático ESLint y compilación de producción
npx next typegen && npx tsc --noEmit
npm run lint
npm run build

# 3. Suites focalizadas de HU-48
npm test -- src/app/api/misiones/__tests__/route.test.ts -t "Supervisor"
npm test -- src/modules/misiones/__tests__/mision-listado.test.ts -t "todos los estados y tipos"
npm test -- src/lib/db/migrations/__tests__/093_permiso_misiones_leer_supervisor_e_indices.test.ts
npm test -- src/modules/misiones/__tests__/mision.service.test.ts

# 4. Suite completa de pruebas automatizadas del módulo y regresión general
npm test -- src/app/api/misiones/__tests__/route.test.ts \
  src/modules/misiones/__tests__/mision-listado.test.ts \
  src/lib/db/migrations/__tests__/093_permiso_misiones_leer_supervisor_e_indices.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  "src/app/api/misiones/[id]/__tests__/route.test.ts" --reporter=verbose
npm test -- --run
```

Salida observada:

```text
[OK] Migración Kysely ejecutada con éxito: "093_permiso_misiones_leer_supervisor_e_indices"
Todas las migraciones se completaron correctamente.

 ✓ src/app/api/misiones/__tests__/route.test.ts (17 tests | 16 skipped) 14ms
 ✓ src/modules/misiones/__tests__/mision-listado.test.ts (10 tests | 9 skipped) 5ms
 ✓ src/lib/db/migrations/__tests__/093_permiso_misiones_leer_supervisor_e_indices.test.ts (3 tests) 5ms
 ✓ src/modules/misiones/__tests__/mision.service.test.ts (9 tests) 31ms

Test Files  5 passed (5)
     Tests  39 passed (39)

Test Files  147 passed (147)
     Tests  1487 passed (1487)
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

### 5.3. Evidencias de Defectos Detectados (`BUG-H48-API-01` a `BUG-H48-API-05`)

#### `BUG-H48-API-01`: Parámetros de consulta vacíos en `GET /api/misiones`

```bash
curl -s -i "http://localhost:3001/api/misiones?estado=&tipoMision=&delegacionId=&busqueda=" \
  -H "Authorization: Bearer $TOKEN_SUPERVISOR"
```

```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"estado","mensaje":"Invalid option: expected one of \"PLANIFICADA\"|\"DESPACHADA\"|\"EN_CURSO\"|\"COMPLETADA\"|\"CANCELADA\"|\"RECHAZADA\""},{"campo":"tipoMision","mensaje":"Invalid option: expected one of \"VERIFICACION\"|\"ATENCION_CUADRILLA\"|\"PREVENCION\"|\"RECUPERACION\"|\"ASISTENCIA_SOCIAL\""},{"campo":"delegacionId","mensaje":"Invalid UUID"}]}
```

#### `BUG-H48-API-02`: Misiones de otra delegación bajo filtro `delegacionId`

```bash
curl -s "http://localhost:3001/api/misiones?delegacionId=30000000-0000-4000-8000-000000000001&limit=100" \
  -H "Authorization: Bearer $TOKEN_SUPERVISOR"
```

```json
{
  "meta": {"total": 18, "page": 1, "limit": 100, "totalPages": 1, "hasNext": false, "hasPrev": false},
  "registrosInconsistentes": [
    {"codigo": "MIS-EST-0004", "tipoMision": "ATENCION_CUADRILLA", "delegacionId": "30000000-0000-4000-8000-000000000002", "delegacionNombre": "Delegación Municipal Sur", "cuadrillaNombre": "Cuadrilla EST Aguas Lluvias Alfa"},
    {"codigo": "MIS-2026-9005", "tipoMision": "PREVENCION", "delegacionId": "30000000-0000-4000-8000-000000000002", "delegacionNombre": "Delegación Municipal Sur", "patrullaNombre": "Patrulla verificadora alen"},
    {"codigo": "MIS-2026-9004", "tipoMision": "PREVENCION", "delegacionId": "30000000-0000-4000-8000-000000000004", "delegacionNombre": "Delegación Municipal Calle Calle", "patrullaNombre": "Patrulla verificadora alen"},
    {"codigo": "MIS-2026-0009", "tipoMision": "VERIFICACION", "delegacionId": "30000000-0000-4000-8000-000000000002", "delegacionNombre": "Delegación Municipal Sur", "patrullaNombre": "Patrulla Central Urbana - Isla Teja"},
    {"codigo": "MIS-2026-0003", "tipoMision": "ATENCION_CUADRILLA", "delegacionId": "30000000-0000-4000-8000-000000000004", "delegacionNombre": "Delegación Municipal Calle Calle", "cuadrillaNombre": "Cuadrilla Vías y Despeje Urbano"}
  ]
}
```

#### `BUG-H48-API-03`: Detalle `GET /api/misiones/{id}` en misión `PREVENCION` sin punto crítico

```bash
curl -s "http://localhost:3001/api/misiones/82000000-0000-4000-8000-000000000005" \
  -H "Authorization: Bearer $TOKEN_SUPERVISOR"
```

```json
{
  "id": "82000000-0000-4000-8000-000000000005",
  "codigo": "MIS-2026-9005",
  "tipoMision": "PREVENCION",
  "estado": "DESPACHADA",
  "eventoPrevencionId": "81000000-0000-4000-8000-000000000005",
  "prevencion": null,
  "incidente": null,
  "recuperacion": null,
  "patrulla": "Patrulla verificadora alen"
}
```

#### `BUG-H48-API-04`: Cabecera `X-User-Id` declarada en OpenAPI pero rechazada con `401`

```bash
curl -s -i "http://localhost:3001/api/misiones/f3800000-0000-4000-8000-000000000002" \
  -H "X-User-Id: 00000000-0000-4000-8000-000000000010"
```

```http
HTTP/1.1 401 Unauthorized

{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```

#### `BUG-H48-API-05`: Ordenamiento alfabético de `ordenarPor=prioridad`

```bash
curl -s "http://localhost:3001/api/misiones?ordenarPor=prioridad&orden=desc&limit=10" \
  -H "Authorization: Bearer $TOKEN_SUPERVISOR"
```

```json
[
  {"codigo":"MIS-2026-7402","prioridad":"MEDIA"},
  {"codigo":"MIS-EST-0004","prioridad":"MEDIA"},
  {"codigo":"MIS-2026-0010","prioridad":"MEDIA"},
  {"codigo":"MIS-PREV-2026-001","prioridad":"MEDIA"},
  {"codigo":"MIS-2026-0012","prioridad":"MEDIA"},
  {"codigo":"MIS-2026-0008","prioridad":"MEDIA"},
  {"codigo":"MIS-2026-0013","prioridad":"MEDIA"},
  {"codigo":"MIS-2026-0014","prioridad":"MEDIA"},
  {"codigo":"MIS-2026-0007","prioridad":"MEDIA"},
  {"codigo":"MIS-H38-0001","prioridad":"MEDIA"}
]
```

### 5.4. Evidencias de Casos Aprobados (`CP-H48-API-01` a `CP-H48-API-15`)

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

POST /api/misiones                        -> {"message":"Acceso denegado. Se requiere el perfil de Administrador o el permiso 'misiones:asignar' para despachar misiones operativas."} [HTTP:403]
POST /api/misiones/{id}/aceptar           -> {"message":"No cuenta con el permiso requerido: misiones:terreno:ejecutar o misiones:terreno:verificar"} [HTTP:403]
POST /api/misiones/{id}/rechazar          -> {"message":"No cuenta con ninguno de los permisos requeridos: misiones:terreno:ejecutar, misiones:terreno:verificar"} [HTTP:403]
POST /api/misiones/{id}/cerrar            -> {"message":"No cuenta con el permiso requerido: misiones:terreno:ejecutar"} [HTTP:403]
POST /api/misiones/{id}/reporte           -> {"message":"No cuenta con el permiso requerido: reportes:crear"} [HTTP:403]
POST /api/misiones/{id}/reportar-cierre-recuperacion -> {"message":"No cuenta con el permiso requerido: reportes:crear"} [HTTP:403]
```

#### `CP-H48-API-07`, `CP-H48-API-08`, `CP-H48-API-09` y `CP-H48-API-10`: Filtros, búsqueda segura y `EmptyState`

```bash
curl -s "http://localhost:3001/api/misiones?estado=EN_CURSO&tipoMision=VERIFICACION" -H "Authorization: Bearer $TOKEN_SUPERVISOR"
curl -s "http://localhost:3001/api/misiones?busqueda=MIS-2026-9005" -H "Authorization: Bearer $TOKEN_SUPERVISOR"
curl -s "http://localhost:3001/api/misiones?busqueda=%25" -H "Authorization: Bearer $TOKEN_SUPERVISOR"
curl -s "http://localhost:3001/api/misiones?busqueda=SIN_COINCIDENCIA_QA_999" -H "Authorization: Bearer $TOKEN_SUPERVISOR"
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
|---|---|---|---|---|
| **CA-1:** Vista `/gestion/supervisor/misiones` consumiendo `GET /api/misiones` bajo estándar H34. | Endpoint `GET /api/misiones` con paginación estándar `meta`, contrato OpenAPI y tolerancia a query params de formularios. | `CP-H48-API-01`, `CP-H48-API-14`, `BUG-H48-API-01` | 🟡 Parcial | Paginación `meta` y OpenAPI conformes; falla con `400` cuando los filtros envían cadenas vacías (`BUG-H48-API-01`). |
| **CA-2:** Tabla con Código, Tipo (`VERIFICACION`, `ATENCION_CUADRILLA`, `PREVENCION`, `RECUPERACION`), Incidente/Evento, Unidad, Estado (`PLANIFICADA`, `DESPACHADA`, `EN_CURSO`, `COMPLETADA`, `CANCELADA`, `RECHAZADA`), Fecha inicio y Fecha cierre. | Proyección completa en `MisionItemSchema` uniendo `incidente`, `prevencion`, `evento_prevencion`, `recuperacion`, `evento_atp`, `cuadrilla` y `patrulla_verificadora`. | `CP-H48-API-02`, `CP-H48-API-07`, `CP-H48-API-08`, `BUG-H48-API-05` | 🟡 Parcial | Todos los campos proyectados para los 4 tipos ICS y 6 estados; pendiente ordenamiento jerárquico de prioridad (`BUG-H48-API-05`). |
| **CA-3:** Modo de solo lectura estricto sin reasignar, cancelar o cerrar misiones. | Perfil `SUPERVISOR` restringido exclusivamente a permisos `:leer` y rechazado con `403` en rutas de mutación. | `CP-H48-API-06`, `CP-H48-API-13` | 🟢 Cumplido | Verificado en vivo `403 Forbidden` en los 6 endpoints mutadores de misiones. |
| **CA-4:** Drawer lateral con información completa: justificación de rechazo, `mision_hito` y `reporte_terreno`. | Endpoint `GET /api/misiones/{id}` autorizado para `SUPERVISOR` exponiendo `justificacionRechazo`, `bitacoraTiempos`, `reportesTerreno` y entidad asociada. | `CP-H48-API-11`, `CP-H48-API-12`, `BUG-H48-API-03`, `BUG-H48-API-04` | 🟡 Parcial | Hitos y reportes operativos en incidentes; omite detalle de `eventoPrevencion`, `eventoAtp` y `recuperacion.nombre` (`BUG-H48-API-03`) y OpenAPI declara `x-user-id` fantasma (`BUG-H48-API-04`). |
| **CA-5:** Filtros por estado, tipo de misión, delegación y buscador de texto. | Query params `estado`, `tipoMision`, `delegacionId` y `busqueda` en `GET /api/misiones`. | `CP-H48-API-07`, `CP-H48-API-08`, `CP-H48-API-09`, `BUG-H48-API-01`, `BUG-H48-API-02` | 🟡 Parcial | Filtros por `estado`, `tipoMision` y `busqueda` operativos; `delegacionId` retorna filas de otra delegación (`BUG-H48-API-02`) y parámetros vacíos fallan con `400` (`BUG-H48-API-01`). |
| **CA-6:** Renderizado de `EmptyState` cuando no hay misiones coincidentes. | Retorno `HTTP 200 OK` con `data: []` y `meta.total: 0` sin errores cuando no existen coincidencias. | `CP-H48-API-10` | 🟢 Cumplido | Verificado en búsqueda sin coincidencias y paginación fuera de rango. |
| **CA-7:** Permiso RBAC `misiones:leer` asignado al rol `SUPERVISOR`. | Migración idempotente `093_permiso_misiones_leer_supervisor_e_indices.ts` y validación `verificarPermiso(..., "misiones:leer")` en handlers. | `CP-H48-API-01`, `CP-H48-API-03`, `CP-H48-API-04`, `CP-H48-API-13`, `CP-H48-API-14` | 🟢 Cumplido | Asignación RBAC en `rol_permiso`, `401` y `403` verificados en PostgreSQL y runtime. |

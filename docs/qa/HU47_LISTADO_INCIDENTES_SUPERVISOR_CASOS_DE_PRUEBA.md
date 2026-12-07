# Informe y Matriz de Casos de Prueba (QA): HU-47 — Listado de Incidentes para Supervisor en Solo Lectura (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Incidentes / Seguridad RBAC / Evidencia.  
> **Historia de Usuario:** HU-47 (Issue #63) — *"Como Supervisor quiero consultar el listado completo de incidentes comunales en una vista de solo lectura para obtener información fidedigna sobre el estado y avance de las emergencias comunales sin riesgo de realizar alteraciones operativas accidentales."*  
> **Desarrollador Asignado:** `DsAlenRupailaf`  
> **Servicio API:** `sgrai-api` (Next.js 16 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Redis + Vitest).  
> **Rama Git Evaluada:** `feature/H47-listado-incidentes-supervisor` (base `develop`).  
> **Commits Evaluados (Conventional Commits):**
> * `feat(seguridad): agregar permiso incidentes:leer y asignarlo a admin y supervisor (H47)`
> * `test(seguridad): validar migración 063 y bloqueo de acciones operativas para supervisor (H47)`
> * `fix(incidentes): sanear comodines de busqueda en el listado (H47)`
> * `feat(incidentes): agregar vista supervision con orden por actividad y ventana de fechas (H47)`
> * `test(incidentes): cubrir filtros, paginación, orden y ventana del listado (H47)`
> * `feat(incidentes): aceptar incidentes:leer en listado y detalle (H47)`
> * `feat(incidentes): enmascarar datos personales del informante para perfiles de solo lectura (H47)`
> * `docs(api): documentar vista de supervisión y RBAC del supervisor (H47)`
> * `fix(incidentes): incluir columna folio y fecha America/Santiago en listado (H47)`
> * `fix(incidentes): ignorar query params vacios en GET /api/incidentes (H47)`
> * `test(openapi): validar parametros de supervision y permiso incidentes:leer en contrato (H47)`
>
> **Fecha de Ejecución y Re-Test:** 06 de Diciembre de 2026.  
> **Estado de Certificación:** 🟢 **APROBADO (100% PASS TRAS RE-TESTS)**.

---

## 1. Resumen Ejecutivo

| Métrica | Resultado |
|---|:---:|
| **Total de Casos de Prueba Diseñados y Ejecutados** | **16** (13 Casos Funcionales/Seguridad/Límite/Contrato + 3 Defectos Cerrados en Re-Test) |
| **Casos Aprobados (`APROBADO`)** | **13** |
| **Defectos Corregidos (`CORREGIDO`)** | **3** |
| **Casos Fallidos / Bloqueados** | **0** |
| **Tasa de Aprobación Global (% Pass)** | **100%** |
| **Suites Específicas HU-47 (Vitest)** | **9 archivos / 64 pruebas aprobadas (64/64)** |
| **Suite Completa de Regresión (`npx vitest run`)** | **149 archivos / 1485 pruebas aprobadas (1485/1485)** |
| **Integridad de Base de Datos y Migraciones** | **Migración Kysely `063_permiso_incidentes_leer` aplicada con éxito sobre PostgreSQL 16** |
| **Chequeo de Tipos Estáticos (`npx tsc --noEmit`)** | **0 errores** |
| **Análisis Estático de Código (`npm run lint`)** | **0 errores / 0 advertencias** |
| **Compilación de Producción (`npm run build`)** | **Exitosa (Next.js 16.3.4 Turbopack)** |
| **Contrato OpenAPI 3.0 (`GET /openapi.json`)** | **Sincronizado (parámetros `vista`, `fechaDesde`, `fechaHasta` y RBAC `incidentes:leer`)** |

---

## 2. Registro Técnico de Defectos

Durante la auditoría técnica sobre la implementación inicial de `feature/H47-listado-incidentes-supervisor` frente a la base de datos PostgreSQL activa y los criterios de aceptación, se detectaron tres defectos reales que fueron reportados, corregidos y verificados en ciclo de Re-Test:

| ID Defecto | Descripción del Defecto | Severidad | Archivo Afectado | Fecha Hallazgo | Commit del Fix | Fecha Re-Test | Dictamen Re-Test |
|---|---|:---:|---|:---:|---|:---:|:---:|
| `BUG-H47-API-01` | El buscador textual libre (`busqueda`) en `listarIncidentesPaginadosRepo` filtraba por `codigo`, `codigo_seguimiento`, `direccion_texto` y `descripcion`, omitiendo la columna `incidente.folio`. En base de datos existen 15 registros con `folio` distinto de `codigo` (ej. `FOL-H41-0001` vs `INC-H41-QA-001`), devolviendo `total: 0` al buscar por folio. | Alta | `src/modules/incidentes/incidente-kanban.repository.ts` | 06/12/2026 22:54 | `fix(incidentes): incluir columna folio y fecha America/Santiago en listado (H47)` | 06/12/2026 22:59 | 🟢 CORREGIDO (`busqueda=FOL-H41-0001` retorna HTTP 200 con `total: 1`) |
| `BUG-H47-API-02` | El Route Handler `GET /api/incidentes` trasladaba cadenas vacías (`""`) al esquema Zod cuando la URL contenía parámetros vacíos (`?estado=&prioridad=&delegacionId=&fechaDesde=&fechaHasta=`), provocando rechazos `400 Bad Request` desde sincronización de formularios/URL. | Media | `src/app/api/incidentes/route.ts` | 06/12/2026 22:54 | `fix(incidentes): ignorar query params vacios en GET /api/incidentes (H47)` | 06/12/2026 22:59 | 🟢 CORREGIDO (Cadenas vacías ignoradas; HTTP 200 OK con filtros efectivos) |
| `BUG-H47-API-03` | La ventana de 30 días de `vista=supervision` (y `soloHoy`) calculaba `CURRENT_DATE` sobre la sesión de PostgreSQL configurada en `UTC`. A las 22:55 hora Chile (`America/Santiago`), `CURRENT_DATE` ya avanzó al día siguiente en UTC, desplazando el corte temporal en 24 horas. | Media | `src/modules/incidentes/incidente-kanban.repository.ts` | 06/12/2026 22:55 | `fix(incidentes): incluir columna folio y fecha America/Santiago en listado (H47)` | 06/12/2026 22:59 | 🟢 CORREGIDO (Cálculo explícito con `(CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date`) |

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H47-API-01` | Omisión de columna `incidente.folio` en búsqueda textual libre (`busqueda`) | Funcional / BD | Repositorio / API | Alta | Base de datos con incidentes cuyo `folio` (`FOL-H41-0001`) difiere de `codigo` (`INC-H41-QA-001`) | `GET /api/incidentes?vista=supervision&busqueda=FOL-H41-0001` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | HTTP 200 OK retornando el incidente `INC-H41-QA-001` coincidente por `folio` | Inicialmente retornaba `total: 0`; tras fix retorna HTTP 200 OK con `total: 1` y `INC-H41-QA-001` | **CORREGIDO** | 06/12/2026 22:54 | 06/12/2026 22:59 | fix(incidentes): incluir columna folio y fecha America/Santiago en listado (H47) |
| `BUG-H47-API-02` | Rechazo HTTP 400 ante parámetros de consulta vacíos en URL | Robustez / Validación | API / Route | Media | Usuario `SUPERVISOR` autenticado con token JWT válido | `GET /api/incidentes?vista=supervision&estado=&prioridad=&delegacionId=&fechaDesde=&fechaHasta=&limit=2` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | HTTP 200 OK omitiendo parámetros vacíos y aplicando paginación estándar | Zod rechazaba cadenas vacías con 400; tras fix retorna HTTP 200 OK con `meta.total: 41` e `items: 2` | **CORREGIDO** | 06/12/2026 22:54 | 06/12/2026 22:59 | fix(incidentes): ignorar query params vacios en GET /api/incidentes (H47) |
| `BUG-H47-API-03` | Desfase de 1 día en ventana temporal de 30 días por `CURRENT_DATE` en UTC | Negocio / Temporal | DB / Kysely | Media | Servidor PostgreSQL con `TimeZone = UTC` y petición realizada entre 21:00 y 23:59 hora Chile | `GET /api/incidentes?vista=supervision` evaluado a las 22:55 UTC-3 (`2026-12-07 01:55 UTC`) | Corte calculado respecto a `(CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date` (`2026-12-06`) | `CURRENT_DATE` evaluaba `2026-12-07`; tras fix SQL usa fecha oficial de Santiago | **CORREGIDO** | 06/12/2026 22:55 | 06/12/2026 22:59 | fix(incidentes): incluir columna folio y fecha America/Santiago en listado (H47) |
| `CP-HU47-API-01` | Migración `063` registra `incidentes:leer` y lo asigna exclusivamente a `ADMIN` y `SUPERVISOR` | Integración / BD | Migración / Kysely | Crítica | Base de datos PostgreSQL activa y migración `063_permiso_incidentes_leer.ts` disponible | `npm run db:migrate` y `npx vitest run src/lib/db/migrations/__tests__/063_permiso_incidentes_leer.test.ts` | Permiso `incidentes:leer` creado de forma idempotente y asignado a `ADMIN` y `SUPERVISOR`; `down()` revierte solo lo creado | Aplicada `[OK]` en PostgreSQL; consulta en `rol_permiso` verifica 2 roles (`ADMIN`, `SUPERVISOR`); Vitest 2/2 en verde | **APROBADO** | 06/12/2026 22:58 | - | feat(seguridad): agregar permiso incidentes:leer y asignarlo a admin y supervisor (H47) |
| `CP-HU47-API-02` | Bloqueo de acceso no autenticado al listado de incidentes | Seguridad | API / Route | Crítica | Servidor API activo | `GET /api/incidentes?vista=supervision` [Sin cabecera `Authorization`] | HTTP 401 Unauthorized indicando cabecera `Authorization: Bearer <token>` requerida | HTTP 401 Unauthorized con mensaje `Se requiere cabecera de autenticación Authorization: Bearer <token>.` | **APROBADO** | 06/12/2026 22:58 | - | feat(incidentes): aceptar incidentes:leer en listado y detalle (H47) |
| `CP-HU47-API-03` | Rechazo RBAC para usuario autenticado sin `incidentes:leer` ni `incidentes:kanban` | Seguridad / RBAC | API / Guard | Crítica | Usuario `callcenter@valdivia.cl` (`CALL_CENTER`) autenticado | `GET /api/incidentes?vista=supervision` [Header: `Authorization: Bearer <TOKEN_CALL_CENTER>`] | HTTP 403 Forbidden indicando carencia de `incidentes:kanban, incidentes:leer` | HTTP 403 Forbidden: `No cuenta con ninguno de los permisos requeridos: incidentes:kanban, incidentes:leer` | **APROBADO** | 06/12/2026 22:58 | - | feat(incidentes): aceptar incidentes:leer en listado y detalle (H47) |
| `CP-HU47-API-04` | Consulta autorizada de supervisión con paginación estándar H34 y ordenamiento por actividad | Funcional / Contrato | API / Kysely | Crítica | Usuario `supervisor@valdivia.cl` (`SUPERVISOR`) autenticado y 41 incidentes en BD | `GET /api/incidentes?vista=supervision&page=1&limit=5` y `page=9&limit=5` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | HTTP 200 OK con `meta { total, page, limit, totalPages, hasNext, hasPrev }` y activos (`EN_ATENCION` → `VERIFICANDO` → `REPORTADO`) antes que cerrados | Página 1 retorna 5 `EN_ATENCION` (`total: 41`, `totalPages: 9`, `hasNext: true`); página 9 retorna `RESUELTO` (`hasNext: false`, `hasPrev: true`) | **APROBADO** | 06/12/2026 22:59 | - | feat(incidentes): agregar vista supervision con orden por actividad y ventana de fechas (H47) |
| `CP-HU47-API-05` | Filtrado multicriterio combinado AND (`delegacionId` + `estado` + `prioridad`) | Funcional | API / Kysely | Alta | Incidentes distribuidos por delegación, estado y prioridad en PostgreSQL | `GET /api/incidentes?vista=supervision&delegacionId=30000000-0000-4000-8000-000000000002&estado=VERIFICANDO&prioridad=ALTA` | HTTP 200 OK retornando únicamente incidentes de Delegación Sur en estado `VERIFICANDO` y prioridad `ALTA` | HTTP 200 OK con `meta.total: 3`, todos `VERIFICANDO`, `ALTA` y `Delegación Municipal Sur` | **APROBADO** | 06/12/2026 22:59 | - | test(incidentes): cubrir filtros, paginación, orden y ventana del listado (H47) |
| `CP-HU47-API-06` | Saneamiento de comodines SQL (`%`, `_`, `\`) en `busqueda` según estándar H34 (§1.4) | Seguridad / SQL | Unitaria / API | Alta | Incidentes en BD (2 contienen el texto literal `"100%"` en descripción) | `GET /api/incidentes?vista=supervision&busqueda=%25` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | HTTP 200 OK buscando `%` literal sin volcar toda la tabla | HTTP 200 OK retornando únicamente `meta.total: 2` (`INC-2026-0006` e `INC-EST-0006` con `"100%"` literal) | **APROBADO** | 06/12/2026 22:59 | - | fix(incidentes): sanear comodines de busqueda en el listado (H47) |
| `CP-HU47-API-07` | Respuesta estándar vacía para renderizado de `EmptyState` cuando no hay coincidencias | Funcional / Contrato | API | Alta | Criterio de búsqueda inexistente en BD | `GET /api/incidentes?vista=supervision&busqueda=SECTOR_INEXISTENTE_99999` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | HTTP 200 OK con `data: []` y `meta: { total: 0, totalPages: 0, hasNext: false, hasPrev: false }` | HTTP 200 OK con `data: []` y `meta.total: 0`, `totalPages: 0` | **APROBADO** | 06/12/2026 22:59 | - | feat(incidentes): agregar vista supervision con orden por actividad y ventana de fechas (H47) |
| `CP-HU47-API-08` | Validación de rango explícito `fechaDesde`/`fechaHasta` válido e inválido (`400`) | Robustez / Límite | Schema / API | Alta | Usuario `SUPERVISOR` autenticado | Rango válido `fechaDesde=2026-09-29&fechaHasta=2026-10-01` vs invertido `fechaDesde=2026-11-10&fechaHasta=2026-11-01` | Rango válido retorna HTTP 200 OK prevaleciendo sobre la ventana de 30 días; rango invertido/excedido (>366 días) retorna HTTP 400 | Válido retorna HTTP 200 OK (`total: 13`); invertido retorna HTTP 400: `fechaDesde no puede ser posterior a fechaHasta.` | **APROBADO** | 06/12/2026 22:59 | - | feat(incidentes): agregar vista supervision con orden por actividad y ventana de fechas (H47) |
| `CP-HU47-API-09` | Enmascaramiento de PII del informante en `GET /api/incidentes/{id}` para perfil de solo lectura | Seguridad / Privacidad | Servicio / API | Crítica | Incidente `f4130000-0000-4000-8000-000000000001` con informante (`21419999-9`, `+56941009999`), bitácora y reporte técnico | `GET /api/incidentes/f4130000-0000-4000-8000-000000000001` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | HTTP 200 OK con `bitacoraHitos`, `ultimoReporte`, `informante.rut` (`21.***.***-9`), `informante.telefono` (`+56 9 **** 9999`), y campos Asterisk en `null` | HTTP 200 OK con `rut: "21.***.***-9"`, `telefono: "+56 9 **** 9999"`, `asteriskCallId: null`, `bitacoraHitos: 2` y `ultimoReporte` completo | **APROBADO** | 06/12/2026 22:59 | - | feat(incidentes): enmascarar datos personales del informante para perfiles de solo lectura (H47) |
| `CP-HU47-API-10` | Visibilidad completa de PII en `GET /api/incidentes/{id}` para `ENCARGADO` y `ADMIN` | Regresión / Seguridad | Servicio / API | Crítica | Usuario `encargado@valdivia.cl` (`incidentes:kanban`) autenticado | `GET /api/incidentes/f4130000-0000-4000-8000-000000000001` [Header: `Authorization: Bearer <TOKEN_ENCARGADO>`] | HTTP 200 OK preservando `rut` y `telefono` completos sin enmascarar | HTTP 200 OK retornando `rut: "21419999-9"` y `telefono: "+56941009999"` | **APROBADO** | 06/12/2026 22:59 | - | feat(incidentes): enmascarar datos personales del informante para perfiles de solo lectura (H47) |
| `CP-HU47-API-11` | Bloqueo estricto de operaciones de escritura y despacho táctico para `SUPERVISOR` | Seguridad / RBAC | API / Route | Crítica | Usuario `supervisor@valdivia.cl` autenticado | `POST /api/incidentes/manual`, `POST /api/misiones`, `PATCH /api/incidentes/{id}/prioridad`, `PATCH /api/incidentes/{id}/tipologia` | HTTP 403 Forbidden en los 4 endpoints mutadores | Los 4 endpoints responden HTTP 403 Forbidden; `supervisor-rbac.test.ts` pasa 4/4 | **APROBADO** | 06/12/2026 22:59 | - | test(seguridad): validar migración 063 y bloqueo de acciones operativas para supervisor (H47) |
| `CP-HU47-API-12` | Regresión del tablero Kanban por defecto (`vista=kanban` u omitida) | Regresión | Repositorio | Crítica | Ejecución de `listarIncidentesPaginadosRepo` sin `vista` | `npx vitest run src/modules/incidentes/__tests__/incidente-kanban.repository.test.ts -t "debe preservar intacto el comportamiento operativo"` | Mantiene subconsultas Kanban (`faenas_cuadrilla_completadas`, `VERIFICACION`) sin filtro de 30 días | Comportamiento Kanban 100% preservado (5/5 en repositorio y 1485/1485 en suite completa) | **APROBADO** | 06/12/2026 22:59 | - | test(incidentes): cubrir filtros, paginación, orden y ventana del listado (H47) |
| `CP-HU47-API-13` | Contrato OpenAPI 3.0 actualizado en `GET /openapi.json` para generación de tipos | Contrato | OpenAPI | Alta | Servidor API activo y archivo `src/lib/openapi/index.ts` actualizado | `GET /openapi.json` y `npx vitest run src/app/openapi.json/__tests__/route.test.ts` | HTTP 200 OK exponiendo `vista`, `fechaDesde`, `fechaHasta` y permiso `incidentes:leer` en `/api/incidentes` y `/api/incidentes/{id}` | HTTP 200 OK con OpenAPI `3.0.0`, 14 query params y descripciones `403` actualizadas; test Vitest 1/1 | **APROBADO** | 06/12/2026 22:59 | - | test(openapi): validar parametros de supervision y permiso incidentes:leer en contrato (H47) |

---

## 4. Bloque TSV para Hoja de Control

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H47-API-01	Omisión de columna incidente.folio en búsqueda textual libre (busqueda)	Funcional / BD	Repositorio / API	Alta	Base de datos con incidentes cuyo folio (FOL-H41-0001) difiere de codigo (INC-H41-QA-001)	GET /api/incidentes?vista=supervision&busqueda=FOL-H41-0001 [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK retornando el incidente INC-H41-QA-001 coincidente por folio	Inicialmente retornaba total: 0; tras fix retorna HTTP 200 OK con total: 1 y INC-H41-QA-001	CORREGIDO	06/12/2026 22:54	06/12/2026 22:59	fix(incidentes): incluir columna folio y fecha America/Santiago en listado (H47)
BUG-H47-API-02	Rechazo HTTP 400 ante parámetros de consulta vacíos en URL	Robustez / Validación	API / Route	Media	Usuario SUPERVISOR autenticado con token JWT válido	GET /api/incidentes?vista=supervision&estado=&prioridad=&delegacionId=&fechaDesde=&fechaHasta=&limit=2 [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK omitiendo parámetros vacíos y aplicando paginación estándar	Zod rechazaba cadenas vacías con 400; tras fix retorna HTTP 200 OK con meta.total: 41 e items: 2	CORREGIDO	06/12/2026 22:54	06/12/2026 22:59	fix(incidentes): ignorar query params vacios en GET /api/incidentes (H47)
BUG-H47-API-03	Desfase de 1 día en ventana temporal de 30 días por CURRENT_DATE en UTC	Negocio / Temporal	DB / Kysely	Media	Servidor PostgreSQL con TimeZone = UTC y petición realizada entre 21:00 y 23:59 hora Chile	GET /api/incidentes?vista=supervision evaluado a las 22:55 UTC-3 (2026-12-07 01:55 UTC)	Corte calculado respecto a (CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date (2026-12-06)	CURRENT_DATE evaluaba 2026-12-07; tras fix SQL usa fecha oficial de Santiago	CORREGIDO	06/12/2026 22:55	06/12/2026 22:59	fix(incidentes): incluir columna folio y fecha America/Santiago en listado (H47)
CP-HU47-API-01	Migración 063 registra incidentes:leer y lo asigna exclusivamente a ADMIN y SUPERVISOR	Integración / BD	Migración / Kysely	Crítica	Base de datos PostgreSQL activa y migración 063_permiso_incidentes_leer.ts disponible	npm run db:migrate y npx vitest run src/lib/db/migrations/__tests__/063_permiso_incidentes_leer.test.ts	Permiso incidentes:leer creado de forma idempotente y asignado a ADMIN y SUPERVISOR; down() revierte solo lo creado	Aplicada [OK] en PostgreSQL; consulta en rol_permiso verifica 2 roles (ADMIN, SUPERVISOR); Vitest 2/2 en verde	APROBADO	06/12/2026 22:58	-	feat(seguridad): agregar permiso incidentes:leer y asignarlo a admin y supervisor (H47)
CP-HU47-API-02	Bloqueo de acceso no autenticado al listado de incidentes	Seguridad	API / Route	Crítica	Servidor API activo	GET /api/incidentes?vista=supervision [Sin cabecera Authorization]	HTTP 401 Unauthorized indicando cabecera Authorization: Bearer <token> requerida	HTTP 401 Unauthorized con mensaje Se requiere cabecera de autenticación Authorization: Bearer <token>.	APROBADO	06/12/2026 22:58	-	feat(incidentes): aceptar incidentes:leer en listado y detalle (H47)
CP-HU47-API-03	Rechazo RBAC para usuario autenticado sin incidentes:leer ni incidentes:kanban	Seguridad / RBAC	API / Guard	Crítica	Usuario callcenter@valdivia.cl (CALL_CENTER) autenticado	GET /api/incidentes?vista=supervision [Header: Authorization: Bearer <TOKEN_CALL_CENTER>]	HTTP 403 Forbidden indicando carencia de incidentes:kanban, incidentes:leer	HTTP 403 Forbidden: No cuenta con ninguno de los permisos requeridos: incidentes:kanban, incidentes:leer	APROBADO	06/12/2026 22:58	-	feat(incidentes): aceptar incidentes:leer en listado y detalle (H47)
CP-HU47-API-04	Consulta autorizada de supervisión con paginación estándar H34 y ordenamiento por actividad	Funcional / Contrato	API / Kysely	Crítica	Usuario supervisor@valdivia.cl (SUPERVISOR) autenticado y 41 incidentes en BD	GET /api/incidentes?vista=supervision&page=1&limit=5 y page=9&limit=5 [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK con meta { total, page, limit, totalPages, hasNext, hasPrev } y activos (EN_ATENCION -> VERIFICANDO -> REPORTADO) antes que cerrados	Página 1 retorna 5 EN_ATENCION (total: 41, totalPages: 9, hasNext: true); página 9 retorna RESUELTO (hasNext: false, hasPrev: true)	APROBADO	06/12/2026 22:59	-	feat(incidentes): agregar vista supervision con orden por actividad y ventana de fechas (H47)
CP-HU47-API-05	Filtrado multicriterio combinado AND (delegacionId + estado + prioridad)	Funcional	API / Kysely	Alta	Incidentes distribuidos por delegación, estado y prioridad en PostgreSQL	GET /api/incidentes?vista=supervision&delegacionId=30000000-0000-4000-8000-000000000002&estado=VERIFICANDO&prioridad=ALTA	HTTP 200 OK retornando únicamente incidentes de Delegación Sur en estado VERIFICANDO y prioridad ALTA	HTTP 200 OK con meta.total: 3, todos VERIFICANDO, ALTA y Delegación Municipal Sur	APROBADO	06/12/2026 22:59	-	test(incidentes): cubrir filtros, paginación, orden y ventana del listado (H47)
CP-HU47-API-06	Saneamiento de comodines SQL (%, _, \) en busqueda según estándar H34 (§1.4)	Seguridad / SQL	Unitaria / API	Alta	Incidentes en BD (2 contienen el texto literal "100%" en descripción)	GET /api/incidentes?vista=supervision&busqueda=%25 [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK buscando % literal sin volcar toda la tabla	HTTP 200 OK retornando únicamente meta.total: 2 (INC-2026-0006 e INC-EST-0006 con "100%" literal)	APROBADO	06/12/2026 22:59	-	fix(incidentes): sanear comodines de busqueda en el listado (H47)
CP-HU47-API-07	Respuesta estándar vacía para renderizado de EmptyState cuando no hay coincidencias	Funcional / Contrato	API	Alta	Criterio de búsqueda inexistente en BD	GET /api/incidentes?vista=supervision&busqueda=SECTOR_INEXISTENTE_99999 [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK con data: [] y meta: { total: 0, totalPages: 0, hasNext: false, hasPrev: false }	HTTP 200 OK con data: [] y meta.total: 0, totalPages: 0	APROBADO	06/12/2026 22:59	-	feat(incidentes): agregar vista supervision con orden por actividad y ventana de fechas (H47)
CP-HU47-API-08	Validación de rango explícito fechaDesde/fechaHasta válido e inválido (400)	Robustez / Límite	Schema / API	Alta	Usuario SUPERVISOR autenticado	Rango válido fechaDesde=2026-09-29&fechaHasta=2026-10-01 vs invertido fechaDesde=2026-11-10&fechaHasta=2026-11-01	Rango válido retorna HTTP 200 OK prevaleciendo sobre la ventana de 30 días; rango invertido/excedido (>366 días) retorna HTTP 400	Válido retorna HTTP 200 OK (total: 13); invertido retorna HTTP 400: fechaDesde no puede ser posterior a fechaHasta.	APROBADO	06/12/2026 22:59	-	feat(incidentes): agregar vista supervision con orden por actividad y ventana de fechas (H47)
CP-HU47-API-09	Enmascaramiento de PII del informante en GET /api/incidentes/{id} para perfil de solo lectura	Seguridad / Privacidad	Servicio / API	Crítica	Incidente f4130000-0000-4000-8000-000000000001 con informante (21419999-9, +56941009999), bitácora y reporte técnico	GET /api/incidentes/f4130000-0000-4000-8000-000000000001 [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK con bitacoraHitos, ultimoReporte, informante.rut (21.***.***-9), informante.telefono (+56 9 **** 9999), y campos Asterisk en null	HTTP 200 OK con rut: "21.***.***-9", telefono: "+56 9 **** 9999", asteriskCallId: null, bitacoraHitos: 2 y ultimoReporte completo	APROBADO	06/12/2026 22:59	-	feat(incidentes): enmascarar datos personales del informante para perfiles de solo lectura (H47)
CP-HU47-API-10	Visibilidad completa de PII en GET /api/incidentes/{id} para ENCARGADO y ADMIN	Regresión / Seguridad	Servicio / API	Crítica	Usuario encargado@valdivia.cl (incidentes:kanban) autenticado	GET /api/incidentes/f4130000-0000-4000-8000-000000000001 [Header: Authorization: Bearer <TOKEN_ENCARGADO>]	HTTP 200 OK preservando rut y telefono completos sin enmascarar	HTTP 200 OK retornando rut: "21419999-9" y telefono: "+56941009999"	APROBADO	06/12/2026 22:59	-	feat(incidentes): enmascarar datos personales del informante para perfiles de solo lectura (H47)
CP-HU47-API-11	Bloqueo estricto de operaciones de escritura y despacho táctico para SUPERVISOR	Seguridad / RBAC	API / Route	Crítica	Usuario supervisor@valdivia.cl autenticado	POST /api/incidentes/manual, POST /api/misiones, PATCH /api/incidentes/{id}/prioridad, PATCH /api/incidentes/{id}/tipologia	HTTP 403 Forbidden en los 4 endpoints mutadores	Los 4 endpoints responden HTTP 403 Forbidden; supervisor-rbac.test.ts pasa 4/4	APROBADO	06/12/2026 22:59	-	test(seguridad): validar migración 063 y bloqueo de acciones operativas para supervisor (H47)
CP-HU47-API-12	Regresión del tablero Kanban por defecto (vista=kanban u omitida)	Regresión	Repositorio	Crítica	Ejecución de listarIncidentesPaginadosRepo sin vista	npx vitest run src/modules/incidentes/__tests__/incidente-kanban.repository.test.ts -t "debe preservar intacto el comportamiento operativo"	Mantiene subconsultas Kanban (faenas_cuadrilla_completadas, VERIFICACION) sin filtro de 30 días	Comportamiento Kanban 100% preservado (5/5 en repositorio y 1485/1485 en suite completa)	APROBADO	06/12/2026 22:59	-	test(incidentes): cubrir filtros, paginación, orden y ventana del listado (H47)
CP-HU47-API-13	Contrato OpenAPI 3.0 actualizado en GET /openapi.json para generación de tipos	Contrato	OpenAPI	Alta	Servidor API activo y archivo src/lib/openapi/index.ts actualizado	GET /openapi.json y npx vitest run src/app/openapi.json/__tests__/route.test.ts	HTTP 200 OK exponiendo vista, fechaDesde, fechaHasta y permiso incidentes:leer en /api/incidentes y /api/incidentes/{id}	HTTP 200 OK con OpenAPI 3.0.0, 14 query params y descripciones 403 actualizadas; test Vitest 1/1	APROBADO	06/12/2026 22:59	-	test(openapi): validar parametros de supervision y permiso incidentes:leer en contrato (H47)
```

---

## 5. Guía de Ejecución Paso a Paso (Replicabilidad)

### 5.1. Verificación Estática y Suites Automatizadas (Vitest)

```bash
# Chequeo estático TypeScript, ESLint y compilación de producción
npx tsc --noEmit
npm run lint
npm run build

# Suites específicas de HU-47 (9 archivos / 64 pruebas)
npx vitest run \
  src/lib/db/migrations/__tests__/063_permiso_incidentes_leer.test.ts \
  src/app/api/incidentes/__tests__/supervisor-rbac.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.schema.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.repository.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.service.test.ts \
  src/app/api/incidentes/__tests__/route.test.ts \
  "src/app/api/incidentes/[id]/__tests__/route.test.ts" \
  src/app/api/evidencia/adjuntos/__tests__/route.test.ts \
  src/app/openapi.json/__tests__/route.test.ts

# Suite completa de regresión
npx vitest run
```

Salida observada:

```text
Test Files  9 passed (9)
     Tests  64 passed (64)

Test Files  149 passed (149)
     Tests  1485 passed (1485)
```

### 5.2. Validación de Fixes (`BUG-H47-API-01` a `BUG-H47-API-03`)

#### `BUG-H47-API-01`: Búsqueda por columna `incidente.folio`

```bash
npm test -- -t "debe aplicar filtros combinados"
```

```bash
curl -s -i "http://localhost:3099/api/incidentes?vista=supervision&busqueda=FOL-H41-0001" \
  -H "Authorization: Bearer <TOKEN_SUPERVISOR>"
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"meta":{"total":1,"page":1,"limit":20,"totalPages":1,"hasNext":false,"hasPrev":false},"data":[{"id":"f4130000-0000-4000-8000-000000000001","codigo":"INC-H41-QA-001","estado":"EN_ATENCION","delegacionNombre":"Delegación Municipal Norte"}]}
```

#### `BUG-H47-API-02`: Parámetros de consulta vacíos en URL

```bash
npm test -- -t "debe ignorar parámetros de consulta vacíos sin retornar 400"
```

```bash
curl -s -i "http://localhost:3099/api/incidentes?vista=supervision&estado=&prioridad=&delegacionId=&fechaDesde=&fechaHasta=&limit=2" \
  -H "Authorization: Bearer <TOKEN_SUPERVISOR>"
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"meta":{"total":41,"page":1,"limit":2,"totalPages":21,"hasNext":true,"hasPrev":false},"items":2}
```

#### `BUG-H47-API-03`: Fecha de corte en zona `America/Santiago`

```bash
npm test -- -t "en vista=supervision sin fechas debe incluir activos siempre"
```

```sql
SHOW TIMEZONE; -- UTC
SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date AS fecha_santiago;
-- 2026-12-06 (coherente con hora oficial de Chile pese a que CURRENT_DATE en UTC ya es 2026-12-07)
```

### 5.3. Casos Funcionales, Seguridad RBAC y Privacidad (cURL)

#### `CP-HU47-API-02` y `CP-HU47-API-03`: Autenticación y RBAC (`401` / `403`)

```bash
curl -s -i "http://localhost:3099/api/incidentes?vista=supervision"
```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```

```bash
curl -s -i "http://localhost:3099/api/incidentes?vista=supervision" \
  -H "Authorization: Bearer <TOKEN_CALL_CENTER>"
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"message":"No cuenta con ninguno de los permisos requeridos: incidentes:kanban, incidentes:leer"}
```

#### `CP-HU47-API-04` y `CP-HU47-API-07`: Listado Supervisión, Orden por Actividad y Empty State

```bash
curl -s "http://localhost:3099/api/incidentes?vista=supervision&page=1&limit=5" \
  -H "Authorization: Bearer <TOKEN_SUPERVISOR>"
```

```json
{
  "meta": { "total": 41, "page": 1, "limit": 5, "totalPages": 9, "hasNext": true, "hasPrev": false },
  "estados": ["EN_ATENCION", "EN_ATENCION", "EN_ATENCION", "EN_ATENCION", "EN_ATENCION"],
  "codigos": ["INC-2026-0004", "INC-H41-QA-001", "INC-2026-0005", "INC-EST-0004", "INC-2026-0009"]
}
```

```bash
curl -s "http://localhost:3099/api/incidentes?vista=supervision&page=9&limit=5" \
  -H "Authorization: Bearer <TOKEN_SUPERVISOR>"
```

```json
{
  "meta": { "total": 41, "page": 9, "limit": 5, "totalPages": 9, "hasNext": false, "hasPrev": true },
  "estados": ["RESUELTO"],
  "codigos": ["INC-2026-0011"]
}
```

```bash
curl -s "http://localhost:3099/api/incidentes?vista=supervision&busqueda=SECTOR_INEXISTENTE_99999" \
  -H "Authorization: Bearer <TOKEN_SUPERVISOR>"
```

```json
{
  "message": "Listado de incidentes obtenido exitosamente",
  "data": [],
  "meta": { "total": 0, "page": 1, "limit": 20, "totalPages": 0, "hasNext": false, "hasPrev": false },
  "paginacion": { "total": 0, "pagina": 1, "limite": 20, "totalPaginas": 0, "tieneSiguiente": false, "tieneAnterior": false }
}
```

#### `CP-HU47-API-06` y `CP-HU47-API-08`: Saneamiento de Comodines y Rango de Fechas Inválido (`400`)

```bash
curl -s "http://localhost:3099/api/incidentes?vista=supervision&busqueda=%25" \
  -H "Authorization: Bearer <TOKEN_SUPERVISOR>"
```

```json
{
  "meta": { "total": 2, "page": 1, "limit": 20, "totalPages": 1, "hasNext": false, "hasPrev": false },
  "codigos": ["INC-2026-0006", "INC-EST-0006"]
}
```

```bash
curl -s -i "http://localhost:3099/api/incidentes?vista=supervision&fechaDesde=2026-11-10&fechaHasta=2026-11-01" \
  -H "Authorization: Bearer <TOKEN_SUPERVISOR>"
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"fechaDesde","mensaje":"fechaDesde no puede ser posterior a fechaHasta."}]}
```

#### `CP-HU47-API-09` y `CP-HU47-API-10`: Detalle de Incidente con Enmascaramiento PII vs Visibilidad Operativa

```bash
curl -s "http://localhost:3099/api/incidentes/f4130000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer <TOKEN_SUPERVISOR>"
```

```json
{
  "codigo": "INC-H41-QA-001",
  "informante": {
    "id": "f4160000-0000-4000-8000-000000000001",
    "rut": "21.***.***-9",
    "nombre": "Vecina Sector H41",
    "telefono": "+56 9 **** 9999"
  },
  "asteriskCallId": null,
  "asteriskCallerPhone": null,
  "bitacoraHitos": 2,
  "ultimoReporte": {
    "origen": "REPORTE_TERRENO",
    "misionCodigo": "MIS-H41-QA-002",
    "evaluadorNombre": "Paula H41 Patrulla",
    "resumen": "Se recomienda despacho inmediato de cuadrilla con equipamiento de achique.",
    "prioridadAsignada": "CRITICA"
  }
}
```

```bash
curl -s "http://localhost:3099/api/incidentes/f4130000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer <TOKEN_ENCARGADO>"
```

```json
{
  "codigo": "INC-H41-QA-001",
  "informante": {
    "id": "f4160000-0000-4000-8000-000000000001",
    "rut": "21419999-9",
    "nombre": "Vecina Sector H41",
    "telefono": "+56941009999"
  }
}
```

#### `CP-HU47-API-11`: Bloqueo de Operaciones de Escritura para Supervisor (`403`)

```bash
curl -s -i -X POST "http://localhost:3099/api/incidentes/manual" \
  -H "Authorization: Bearer <TOKEN_SUPERVISOR>" \
  -H "Content-Type: application/json" \
  -d '{"tipoAfectacion":"Inundación"}'

curl -s -i -X POST "http://localhost:3099/api/misiones" \
  -H "Authorization: Bearer <TOKEN_SUPERVISOR>" \
  -H "Content-Type: application/json" \
  -d '{"incidenteId":"f4130000-0000-4000-8000-000000000001","cuadrillaId":"d0000000-0000-4000-8000-000000000001"}'

curl -s -i -X PATCH "http://localhost:3099/api/incidentes/f4130000-0000-4000-8000-000000000001/prioridad" \
  -H "Authorization: Bearer <TOKEN_SUPERVISOR>" \
  -H "Content-Type: application/json" \
  -d '{"prioridad":"CRITICA"}'

curl -s -i -X PATCH "http://localhost:3099/api/incidentes/f4130000-0000-4000-8000-000000000001/tipologia" \
  -H "Authorization: Bearer <TOKEN_SUPERVISOR>" \
  -H "Content-Type: application/json" \
  -d '{"tipoAfectacion":"Deslizamiento","justificacion":"Prueba RBAC"}'
```

```http
HTTP/1.1 403 Forbidden
{"message":"No cuenta con el permiso requerido: crear_incidente_manual"}

HTTP/1.1 403 Forbidden
{"message":"Acceso denegado. Se requiere el perfil de Administrador o el permiso 'misiones:asignar' para despachar misiones operativas."}

HTTP/1.1 403 Forbidden
{"message":"No cuenta con el permiso requerido: misiones:terreno:verificar"}

HTTP/1.1 403 Forbidden
{"message":"No cuenta con el permiso requerido: misiones:terreno:verificar"}
```

#### `CP-HU47-API-13`: Contrato OpenAPI 3.0 (`GET /openapi.json`)

```bash
curl -s "http://localhost:3099/openapi.json" | jq -c '{openapi: .openapi, version: .info.version, incidentesParams: [.paths["/api/incidentes"].get.parameters[].name], incidentes403: .paths["/api/incidentes"].get.responses["403"].description}'
```

```json
{"openapi":"3.0.0","version":"0.13.0","incidentesParams":["page","limit","vista","estado","prioridad","tipoAfectacion","busqueda","delegacionId","fuenteOrigen","fecha","fechaDesde","fechaHasta","soloHoy","eventoAtpId"],"incidentes403":"No cuenta con ninguno de los permisos requeridos: incidentes:kanban, incidentes:leer"}
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio de Aceptación (HU-47) | Cobertura en `sgrai-api` | Estado en Backend | Casos de Prueba Asociados |
|---|---|---:|---|
| **CA-1:** Consumir `GET /api/incidentes` bajo estándar H34 (`page`, `limit`, `total`, `totalPages`) para vista `/gestion/supervisor/incidentes` | Contrato `GET /api/incidentes?vista=supervision` expone `meta` H34 (`total`, `page`, `limit`, `totalPages`, `hasNext`, `hasPrev`) y especificación en `/openapi.json` (la ruta UI corresponde a `sgrai-web`) | ✅ Cubierto | `CP-HU47-API-04`, `CP-HU47-API-13`, `BUG-H47-API-02` |
| **CA-2:** Presentar Código/Folio, Tipología, Prioridad, Delegación, Estado canónico (`REPORTADO`, `VERIFICANDO`, `EN_ATENCION`, `RESUELTO`, `NO_ABORDABLE`), Fecha de creación y Tiempo transcurrido | Cada ítem de `data` provee `codigo`, `tipoAfectacion`, `prioridad`, `delegacionNombre`, `estado` canónico, `creadoEn`, `fechaCierre` y `actualizadoEn` para el cálculo de tiempo transcurrido en cliente | ✅ Cubierto | `CP-HU47-API-04`, `CP-HU47-API-12` |
| **CA-3:** Modo de solo lectura estricto sin acciones operativas ni despacho | `SUPERVISOR` recibe únicamente `incidentes:leer` (sin `incidentes:kanban`, `misiones:asignar`, `misiones:terreno:verificar` ni `crear_incidente_manual`), obteniendo `403 Forbidden` ante cualquier mutación | ✅ Cubierto | `CP-HU47-API-01`, `CP-HU47-API-11` |
| **CA-4:** Drawer informativo con ubicación en mapa de solo lectura, bitácora de hitos y resumen del reporte técnico si está resuelto | `GET /api/incidentes/{id}` habilitado para `incidentes:leer` entregando `latitud`, `longitud`, `direccion`, `bitacoraHitos`, `ultimoReporte`, `reportesEvaluacionTerreno`, `estadoTerrenoFinal`, `horasHombreRegistradas`, `dictamenTerreno` y PII enmascarado | ✅ Cubierto | `CP-HU47-API-09`, `CP-HU47-API-10` |
| **CA-5:** Filtros por delegación municipal, estado, prioridad y buscador libre por folio o dirección | Soporte SQL/Kysely en backend para `delegacionId`, `estado`, `prioridad`, `tipoAfectacion`, `fechaDesde`/`fechaHasta` y `busqueda` sobre `codigo`, `folio`, `codigo_seguimiento`, `direccion_texto` y `descripcion` con comodines saneados | ✅ Cubierto | `BUG-H47-API-01`, `BUG-H47-API-02`, `BUG-H47-API-03`, `CP-HU47-API-05`, `CP-HU47-API-06`, `CP-HU47-API-08` |
| **CA-6:** Desplegar `EmptyState` cuando no hay resultados | `GET /api/incidentes` retorna `200 OK` con `data: []` y `meta.total: 0` sin errores `404`/`500` (el renderizado de `EmptyState` corresponde a `sgrai-web`) | ✅ Cubierto | `CP-HU47-API-07` |
| **CA-7:** Acceso condicionado a la asignación formal del permiso de lectura de incidentes al rol `SUPERVISOR` | Migración `063_permiso_incidentes_leer.ts` registra `incidentes:leer` y lo asigna a `ADMIN` y `SUPERVISOR`; el endpoint bloquea roles no autorizados con `403` | ✅ Cubierto | `CP-HU47-API-01`, `CP-HU47-API-02`, `CP-HU47-API-03` |

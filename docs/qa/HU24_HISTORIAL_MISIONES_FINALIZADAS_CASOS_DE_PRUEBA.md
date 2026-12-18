# Informe de Auditoría Técnica y Casos de Prueba (QA): HU-24 — Historial de Misiones Finalizadas e Informes Técnicos de Terreno (Backend API)

> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Historia de Usuario:** HU-24 (`Issue #60`) — *"Como Encargado quiero consultar el historial de misiones finalizadas y sus informes técnicos de terreno completos para evaluar el resultado de las intervenciones, verificar los daños constatados y definir las acciones de seguimiento o derivación social requeridas."*  
> **Módulo:** Misiones / Evidencia / Seguridad RBAC / OpenAPI.  
> **Repositorio / Servicio:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript 5 + Kysely + PostgreSQL 16 + PostGIS 3.4 + Redis 7 + Vitest 3.2.7).  
> **Rama Auditada:** `feature/h24-historial-misiones-informes`  
> **Rama Base Comparada:** `origin/develop`  
> **Desarrollador Asignado:** `@Jonaju1`  
> **Auditoría QA:** Ingeniería de Aseguramiento de Calidad (QA Lead)  
> **Fecha de Ejecución Inicial:** 17/12/2026 23:42 (`America/Santiago`)  
> **Fecha de Re-Test:** 18/12/2026 12:04 (`America/Santiago`)  
> **Estado Global de Auditoría:** **APROBADO (Re-Test Exitoso)** — Los **5 defectos reportados** (`BUG-H24-API-01` a `BUG-H24-API-05`) fueron corregidos y validados en Re-Test sin regresiones, junto con los **14 casos base** (`19/19` ítems aprobados). La rama se encuentra sincronizada sin conflictos frente a `origin/develop` (`git merge-tree` exitoso).

---

## 1. Resumen Ejecutivo de Auditoría Técnica y Re-Test

Se ejecutó la auditoría técnica inicial (17/12/2026) y el ciclo formal de **Re-Test** (18/12/2026) sobre la rama `feature/h24-historial-misiones-informes` tras el commit de corrección e integración `merge: integrar develop y corregir listado de misiones H24`. La verificación abarcó análisis estático (`next typegen`, `tsc --noEmit`, `eslint`), suite automatizada (`vitest`), simulación de fusión Gitflow (`git merge-tree`) frente a `origin/develop`, pruebas SQL y transacciones controladas (`ROLLBACK`) sobre PostgreSQL 16 + PostGIS (`localhost:5001/sgrai`, `TimeZone = UTC`), validación de esquemas Zod sobre datos reales, inspección del contrato `GET /openapi.json` y pruebas funcionales/RBAC en vivo contra `http://127.0.0.1:3099`.

### Resultados de Verificación Técnica (Re-Test `18/12/2026`)

| Indicador / Verificación | Resultado Observado | Observación |
|---|---|---|
| **Total de Ítems Evaluados** | **19** (`5` Defectos Corregidos + `14` Casos Aprobados) | Cobertura completa de Re-Test y regresión (`19/19` en verde) |
| **Defectos Corregidos (`CORREGIDO`)** | **5** (`1` Crítico, `2` Altos, `2` Medios) | `BUG-H24-API-01` a `BUG-H24-API-05` cerrados |
| **Defectos Abiertos (`ABIERTO`)** | **0** | Sin hallazgos bloqueantes ni regresiones |
| **Casos Base Aprobados (`APROBADO`)** | **14** | Funcionalidad H24, RBAC, validación, detalle, evidencia y build |
| **Chequeo Estático TypeScript (`npx next typegen && npx tsc --noEmit`)** | `0` errores (`exit 0`) | Compilación de tipos limpia tras la fusión con `origin/develop` |
| **Análisis Estático (`npm run lint`)** | `0` errores (`exit 0`) | Sin infracciones ESLint |
| **Suite Completa Vitest (`npm test`)** | `218/218` archivos (`1944/1944` pruebas en `11.66s`) | `0` fallos ni omitidos en ejecución completa |
| **Suite Específica H24 (`npx vitest run ...`)** | `7/7` archivos (`63/63` pruebas en `2.18s`) | Incluye pruebas unitarias de regresión para `BUG-H24-API-01..05` |
| **Filtro Vitest H24 (`npm test -- -t "H24"`)** | `4/4` archivos activos (`17/17` pruebas en `12.97s`) | `214` archivos / `1927` casos omitidos por filtro `-t` |
| **Simulación Merge `origin/develop` (`git merge-tree`)** | **`0` conflictos (`exit 0`)** | `HEAD` integra `origin/develop` sin colisiones |
| **Datos Reales Evaluados en PostgreSQL** | `18` misiones `COMPLETADA`, `16` `EN_CURSO`, `14` `DESPACHADA`, `1` `CANCELADA` | `18/18` misiones `COMPLETADA` válidas frente a `ListarMisionesResponseSchema` y `MisionDetalleResponseSchema` |

---

## 2. Registro Técnico de Defectos y Resolución

| ID Defecto | Severidad | Archivo / Componente Afectado | Causa Raíz Inicial y Evidencia de Reproducción | Acción Correctiva Aplicada y Verificación en Re-Test | Estado |
|---|---|---|---|---|---|
| **BUG-H24-API-01** | **Crítica** | `src/modules/misiones/mision-listado.repository.ts` (`listarMisionesPaginadoRepo`) | `fechaDesde` utilizaba `::date AT TIME ZONE 'America/Santiago'`, retornando `timestamp without time zone` (`21:00:00`) desplazado 6 horas respecto de la medianoche chilena y filtrando erróneamente `MIS-ALFA-C3` (`2026-12-16T02:58:32.361Z`, `15-12-2026 23:58:32` Chile) dentro del `16-12-2026`. | Corregido mediante `::timestamp AT TIME ZONE 'America/Santiago'` (`timestamp with time zone` exacto a `03:00:00+00` en verano). En Re-Test: `fechaDesde=2026-12-16&fechaHasta=2026-12-16` retorna `total: 0` (`data: []`); `2026-12-15..2026-12-15` retorna `total: 5` incluyendo `MIS-ALFA-C3`; prueba `ROLLBACK` en frontera de medianoche ubica `02:59:59.999Z` en `15-12` y `03:00:00.000Z` en `16-12`. | **CORREGIDO** |
| **BUG-H24-API-02** | **Alta** | `src/app/api/misiones/route.ts`, `src/modules/misiones/mision-listado.repository.ts`, `src/modules/misiones/mision-listado.schema.ts`, `src/lib/openapi/index.ts`, `docs/api/misiones.md`, `route.test.ts`, `mision-listado.repository.test.ts` | La rama mantenía 7 conflictos frente a `origin/develop`, filtraba fechas siempre por `fecha_cierre` (devolviendo `total: 0` en `EN_CURSO` de dic-2026) y omitía proyecciones `prevencion*`/`eventoPrevencion*`/`recuperacion*`/`eventoAtp*`, `delegacion.id` efectivo y orden jerárquico de prioridad. | `origin/develop` integrado sin conflictos (`git merge-tree` `exit 0`). `usarFechaCierre = estado === "COMPLETADA" || ordenarPor === "fechaCierre"` selecciona `mision.fecha_cierre` para historial H24 y `mision.creado_en` para activas. En Re-Test: `EN_CURSO` en dic-2026 retorna `total: 10`, `ordenarPor=prioridad` ordena `CRITICA` primero y se proyectan `eventoAtpCodigo`, `eventoPrevencionCodigo` y `recuperacionCodigo`. | **CORREGIDO** |
| **BUG-H24-API-03** | **Alta** | `src/modules/misiones/mision-listado.repository.ts` (`listarMisionesPaginadoRepo`) | Las subconsultas de `evaluador_nombre`/`evaluador_id` omitían `version_reporte DESC` seleccionando un reporte `v1` ante empate en `creado_en`, y `ordenarPor=fechaCierre` carecía de desempate determinista. | Subconsultas actualizadas a `ORDER BY rt_eval.version_reporte DESC NULLS LAST, rt_eval.creado_en DESC, rt_eval.id DESC LIMIT 1` y `ordenarPor=fechaCierre` extendido con `.orderBy("mision.creado_en", "desc").orderBy("mision.id", "desc")`. En Re-Test (`ROLLBACK` `MIS-QA-TIE-01`): selecciona `Carlos Morales Delegado` (`v2`) sobre `v1` de UUID mayor; paginación `page=2&limit=2` ordenada determinísticamente. | **CORREGIDO** |
| **BUG-H24-API-04** | **Media** | `src/app/api/misiones/route.ts` y `src/modules/misiones/mision-listado.repository.ts` | Parámetros vacíos provocaban `HTTP 400`, y `busqueda` no escapaba comodines `%`/`_` ni buscaba por unidad ejecutora o incidente. | Aplicado `normalizarQueryParams(searchParams)` y `sanitizarPatronBusquedaIlike` sobre 14 campos (`codigo`, `titulo`, `descripcion`, incidente, cuadrilla, patrulla y origen). En Re-Test: parámetros vacíos responden `HTTP 200` (`total: 18`); `busqueda=%25` y `busqueda=_` retornan `total: 0`; `Cuadrilla Aguas Lluvias` retorna `total: 2` (`MIS-ALFA-C1`, `MIS-2026-0004`); `Patrulla Rápida` retorna `total: 10`. | **CORREGIDO** |
| **BUG-H24-API-05** | **Media** | `src/app/api/misiones/route.ts`, `src/lib/openapi/index.ts`, `docs/api/misiones.md` | Bypass horizontal RBAC en `GET /api/misiones` para perfiles de terreno sin `misiones:leer` al filtrar por `patrullaId`/`cuadrillaId` ajenos o `COMPLETADA`, y contrato OpenAPI de `GET /api/misiones/{id}` con `x-user-id` sin registrar `MisionDetalleCompleto` ni `MisionDetalleResponse`. | `esPerfilSoloTerreno` bloquea con `403` `estado=COMPLETADA`, `ordenarPor=fechaCierre`, consultas sin unidad o con unidad ajena mediante `seguridadService.obtenerUsuarioActivo`, imponiendo `excluirCompletada: true` (`route.test.ts` `21/21` y repo `total=31`, `hasCompletada=false`). OpenAPI expone `BearerAuth` exclusivo sin `x-user-id` y registra ambos schemas; `X-User-Id` aislado retorna `HTTP 401`. | **CORREGIDO** |

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **BUG-H24-API-01** | Desfase de 6 horas en límite inferior `fechaDesde` por casteo en PostgreSQL (`America/Santiago`) | Funcional / Fechas | Repositorio / BD | Crítica | PostgreSQL (`TimeZone = UTC`) con misión `MIS-ALFA-C3` cerrada el `2026-12-16T02:58:32.361Z` (`15-12-2026 23:58:32` hora Chile) y prueba `ROLLBACK` `02:59:59.999Z`/`03:00:00.000Z` | `GET /api/misiones?estado=COMPLETADA&fechaDesde=2026-12-16&fechaHasta=2026-12-16` y `fechaDesde=2026-12-15&fechaHasta=2026-12-15` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | Excluir `MIS-ALFA-C3` de `2026-12-16` (`total: 0`) e incluirla en `2026-12-15`; medianoche exacta en `03:00:00+00` (`timestamptz`) | En Re-Test: `2026-12-16` retorna `HTTP 200` con `total: 0` (`data: []`); `2026-12-15` retorna `total: 5` con `MIS-ALFA-C3`; `02:59:59.999Z` cae en `15-12` y `03:00:00.000Z` en `16-12` | **CORREGIDO** | 17/12/2026 23:40 | 18/12/2026 12:04 | merge: integrar develop y corregir listado de misiones H24 |
| **BUG-H24-API-02** | Conflictos de fusión frente a `origin/develop` y regresión de filtro temporal en misiones activas | Integración / Regresión | Repositorio / Contrato | Alta | Rama `feature/h24-historial-misiones-informes` comparada contra `origin/develop` y `16` misiones `EN_CURSO` en BD (`10` creadas en dic-2026) | `git merge-tree --write-tree HEAD origin/develop` y `GET /api/misiones?estado=EN_CURSO&fechaDesde=2026-12-01&fechaHasta=2026-12-31` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | Fusión limpia (`0` conflictos) preservando `creado_en` para misiones activas, `fecha_cierre` para `COMPLETADA`/`fechaCierre` y campos `eventoAtp`/`prevencion`/`recuperacion` | En Re-Test: `git merge-tree` retorna `exit 0` (`0` conflictos); `EN_CURSO` dic-2026 devuelve `HTTP 200` con `meta.total: 10`; `eventoAtpCodigo`, `eventoPrevencionCodigo` y `recuperacionCodigo` activos | **CORREGIDO** | 17/12/2026 23:40 | 18/12/2026 12:04 | merge: integrar develop y corregir listado de misiones H24 |
| **BUG-H24-API-03** | Desempate determinista en `evaluadorId`/`evaluadorNombre` (`version_reporte DESC`) y `ordenarPor=fechaCierre` | Concurrencia / Datos | Repositorio / BD | Alta | Misión `COMPLETADA` `MIS-QA-TIE-01` (`ROLLBACK`) con reportes `v1` (UUID `ffff...`) y `v2` (UUID `1111...`) en igual `creado_en`, más empates reales `MIS-ALFA-*` | `listarMisionesPaginadoRepo` con `busqueda=MIS-QA-TIE-01` en `ROLLBACK` y `GET /api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=desc&page=2&limit=2` | Seleccionar al evaluador del informe de mayor `version_reporte` (`v2`: `Carlos Morales Delegado`) y desempatar `fechaCierre` por `(creado_en DESC, id DESC)` | En Re-Test: `MIS-QA-TIE-01` retorna `evaluador_nombre: "Carlos Morales Delegado"` (`v2`); paginación `page=2&limit=2` devuelve determinísticamente `MIS-ALFA-V3` y `MIS-ALFA-V2` | **CORREGIDO** | 17/12/2026 23:41 | 18/12/2026 12:04 | merge: integrar develop y corregir listado de misiones H24 |
| **BUG-H24-API-04** | Normalización de query params vacíos, sanitización de comodines SQL (`%`, `_`) y búsqueda extendida | Robustez / Seguridad | API / Repositorio | Media | Servidor activo con `18` misiones `COMPLETADA` (incluyendo `MIS-ALFA-C1` y `MIS-2026-0004` de `Cuadrilla Aguas Lluvias Alfa`) | `GET /api/misiones?estado=COMPLETADA&fechaDesde=&fechaHasta=&delegacionId=&tipoMision=&prioridad=&busqueda=`, `busqueda=%25`, `busqueda=_` y `busqueda=Cuadrilla%20Aguas%20Lluvias` | Ignorar parámetros vacíos (`HTTP 200`), escapar `%`/`_` literales (`total: 0`) y encontrar coincidencias por unidad ejecutora (`cuadrilla.nombre`/`patrulla.nombre`) | En Re-Test: query vacíos responden `HTTP 200` (`total: 18`); `busqueda=%25` y `_` retornan `total: 0`; `Cuadrilla Aguas Lluvias` retorna `total: 2` (`MIS-ALFA-C1`, `MIS-2026-0004`) | **CORREGIDO** | 17/12/2026 23:39 | 18/12/2026 12:04 | merge: integrar develop y corregir listado de misiones H24 |
| **BUG-H24-API-05** | Control RBAC horizontal por unidad de terreno y alineación de contrato OpenAPI en `GET /api/misiones/{id}` | Seguridad / Contrato | API / OpenAPI | Media | Suite unitaria de perfiles de terreno sin `misiones:leer`, servidor activo exponiendo `GET /openapi.json` y `GET /api/misiones/{id}` | `route.test.ts` (`esPerfilSoloTerreno`), repo `excluirCompletada: true`, `GET /openapi.json` y `GET /api/misiones/d1000000-...-0004` [Header: `x-user-id: 00000000-...-0003`] | Bloquear `COMPLETADA`/unidad ajena/sin unidad con `403`, excluir completadas (`excluirCompletada: true`), remover `x-user-id` de OpenAPI y registrar schemas de detalle | En Re-Test: `route.test.ts` (`21/21`) y repo (`total=31`, `hasCompletada=false`) validan control horizontal; `GET /openapi.json` expone `BearerAuth` sin `x-user-id` y registra `MisionDetalleCompleto` y `MisionDetalleResponse`; `X-User-Id` retorna `HTTP 401` | **CORREGIDO** | 17/12/2026 23:41 | 18/12/2026 12:04 | merge: integrar develop y corregir listado de misiones H24 |
| **CP-H24-API-01** | Rechazo por ausencia de autenticación Bearer JWT en `GET /api/misiones?estado=COMPLETADA` | Seguridad / Auth | API / Route | Crítica | Servidor `sgrai-api` activo en `127.0.0.1:3099` | `GET /api/misiones?estado=COMPLETADA` sin cabecera `Authorization` | Respuesta `HTTP 401 Unauthorized` solicitando token Bearer | `HTTP 401` con `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}` | **APROBADO** | 17/12/2026 23:39 | 18/12/2026 12:04 | feat(misiones): exigir permiso misiones:leer con compatibilidad de terreno |
| **CP-H24-API-02** | Bloqueo RBAC `403 Forbidden` en `GET /api/misiones?estado=COMPLETADA` para roles sin `misiones:leer` (`CA-6`) | Seguridad / RBAC | API / AuthService | Crítica | Usuarios activos `CALL_CENTER`, `BRIGADISTA` y `ASISTENTE_SOCIAL` sin permiso `misiones:leer` | `GET /api/misiones?estado=COMPLETADA&limit=2` con tokens de `callcenter@valdivia.cl`, `brigadista1@valdivia.cl` y `asistente.social@valdivia.cl` | Respuesta `HTTP 403 Forbidden` indicando permiso requerido `misiones:leer` | Los 3 roles retornan `HTTP 403` con `{"message":"No cuenta con el permiso requerido: misiones:leer"}` | **APROBADO** | 17/12/2026 23:39 | 18/12/2026 12:04 | feat(misiones): exigir permiso misiones:leer con compatibilidad de terreno |
| **CP-H24-API-03** | Acceso autorizado al historial `COMPLETADA` para perfiles con permiso `misiones:leer` (`CA-1`, `CA-6`) | Seguridad / RBAC | API / Route | Crítica | Usuarios `encargado@valdivia.cl`, `supervisor@valdivia.cl` y `admin@valdivia.cl` con `misiones:leer` | `GET /api/misiones?estado=COMPLETADA&limit=2` [Headers: `Authorization: Bearer <JWT>`] | Respuesta `HTTP 200 OK` filtrando exclusivamente misiones en estado `COMPLETADA` | Los 3 perfiles retornan `HTTP 200 OK` con `meta.total: 18` y todos los ítems en `estado: "COMPLETADA"` | **APROBADO** | 17/12/2026 23:39 | 18/12/2026 12:04 | feat(misiones): exigir permiso misiones:leer con compatibilidad de terreno |
| **CP-H24-API-04** | Proyección de columnas del historial en tabla del Centro de Mando (`CA-2`) | Funcional / Contrato | API / Service | Crítica | Misiones completadas de verificación y cuadrilla con incidente, unidad, fechas, origen y evaluador en BD | `GET /api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=desc&page=2&limit=2` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | Cada ítem expone `codigo`, `tipoMision`, `incidenteCodigo`, `cuadrillaNombre`/`patrullaNombre`, `fechaInicio`, `fechaCierre`, `evaluadorId` y `evaluadorNombre` | `HTTP 200 OK`: retorna `MIS-ALFA-V3` (`patrullaNombre: "Patrulla Rápida Collico-Corvi"`, `incidenteCodigo: "INC-ALFA-03"`, `evaluadorNombre: "Ignacio Cárdenas"`, `eventoAtpCodigo: "ATP-2026-ALFA-01"`) y `MIS-ALFA-V2` (`evaluadorNombre: "Francisca Morales"`) | **APROBADO** | 17/12/2026 23:43 | 18/12/2026 12:04 | merge: integrar develop y corregir listado de misiones H24 |
| **CP-H24-API-05** | Paginación estándar H34 sobre el historial de misiones finalizadas | Funcional / Contrato | API / Service | Alta | `18` misiones en estado `COMPLETADA` en PostgreSQL | `GET /api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=desc&page=2&limit=2` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | `meta` con `total: 18`, `page: 2`, `limit: 2`, `totalPages: 9`, `hasNext: true`, `hasPrev: true` y `2` registros | `HTTP 200 OK` con `data.length === 2` y objeto `meta` exacto (`total: 18, page: 2, limit: 2, totalPages: 9, hasNext: true, hasPrev: true`) | **APROBADO** | 17/12/2026 23:43 | 18/12/2026 12:04 | feat(misiones): ampliar listado con evaluador y filtros de cierre H24 |
| **CP-H24-API-06** | Filtrado por rango `fechaDesde` / `fechaHasta` dentro de límites de día en `America/Santiago` | Funcional / Fechas | API / Kysely | Alta | Misiones completadas en noviembre y 14-dic-2026 en PostgreSQL | `GET /api/misiones?estado=COMPLETADA&fechaDesde=2026-12-14&fechaHasta=2026-12-14` y `fechaHasta=2026-11-30` | Retornar exclusivamente las `7` misiones cerradas el 14-dic (`10:15Z..14:19Z`) y `2` cerradas hasta 30-nov (`MIS-ALFA-V6`, `MIS-2026-9003`) | `HTTP 200 OK` devolviendo exactamente las `7` misiones del 14-dic y las `2` de nov (`MIS-ALFA-V6`, `MIS-2026-9003`) | **APROBADO** | 17/12/2026 23:40 | 18/12/2026 12:04 | feat(misiones): ampliar listado con evaluador y filtros de cierre H24 |
| **CP-H24-API-07** | Validación de rango de fechas invertido (`fechaDesde > fechaHasta`) | Validación / Límite | API / Schema | Media | Usuario `ENCARGADO` autenticado | `GET /api/misiones?estado=COMPLETADA&fechaDesde=2026-11-30&fechaHasta=2026-11-01` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | Respuesta `HTTP 400 Bad Request` indicando que `fechaDesde` no puede ser posterior a `fechaHasta` | `HTTP 400` con `errors: [{"campo":"fechaDesde","mensaje":"fechaDesde no puede ser posterior a fechaHasta."}]` | **APROBADO** | 17/12/2026 23:43 | 18/12/2026 12:04 | feat(misiones): ampliar listado con evaluador y filtros de cierre H24 |
| **CP-H24-API-08** | Validación de rango mayor a 366 días y fecha de calendario inexistente | Validación / Límite | API / Schema | Media | Usuario `ENCARGADO` autenticado | `fechaDesde=2025-01-01&fechaHasta=2026-06-01` y `fechaDesde=2026-02-30` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | Respuesta `HTTP 400 Bad Request` para ambos casos | `HTTP 400`: `"El rango entre fechaDesde y fechaHasta no puede superar los 366 días."` y `"fechaDesde no corresponde a una fecha de calendario válida."` | **APROBADO** | 17/12/2026 23:43 | 18/12/2026 12:04 | merge: integrar develop y corregir listado de misiones H24 |
| **CP-H24-API-09** | Ordenamiento por fecha de cierre (`ordenarPor=fechaCierre`) en direcciones `desc` y `asc` con `NULLS LAST` | Funcional / Orden | API / Kysely | Alta | `14` misiones `COMPLETADA` con `fecha_cierre` y `4` con `fecha_cierre = NULL` en BD | `GET /api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=asc&page=1&limit=5` y `orden=desc&page=3..4&limit=5` | `asc` inicia con `MIS-2026-9003` (`2026-11-15T16:30:00.000Z`); `desc` ubica `fechaCierre: null` al final (`NULLS LAST`) | `HTTP 200 OK`: `asc` inicia en `MIS-2026-9003` (`2026-11-15T16:30:00.000Z`); `desc` ubica los 4 registros `null` al final en páginas 3 y 4 (`MIS-2026-0073-2`, `MIS-2026-7403`, `MIS-2026-0006`, `MIS-2026-0005`) | **APROBADO** | 17/12/2026 23:40 | 18/12/2026 12:04 | feat(misiones): ampliar listado con evaluador y filtros de cierre H24 |
| **CP-H24-API-10** | Proyección íntegra de `reporte_terreno` y banderas de derivación social H25 en `GET /api/misiones/{id}` (`CA-3`, `CA-5`) | Funcional / Negocio | API / Service | Crítica | Misiones `COMPLETADA` `MIS-2026-0004` (`REPORTE_CUADRILLA`) y `MIS-ALFA-V1` (`requiereApoyoAdicional: true`, `personasAfectadas: 11`) en BD | `GET /api/misiones/d1000000-0000-4000-8000-000000000004` y `GET /api/misiones/46020000-0000-4000-8000-000000000001` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | Retornar `resumenTecnico`, `accionesRealizadas`, `personasAfectadas`, `danosEstimados`, `observaciones`, `estadoTerreno`, `requiereApoyoAdicional`, `requiereAsistenciaSocial` y `evaluador` | `HTTP 200 OK` en ambas misiones con informe íntegro (`requiereAsistenciaSocial: true`, `personasAfectadas: 4` y `11`, `requiereApoyoAdicional: true` en `MIS-ALFA-V1`, `horasHombre: 4.5` en `MIS-2026-0004`) | **APROBADO** | 17/12/2026 23:43 | 18/12/2026 12:04 | feat(misiones): implementar esquemas Zod, repositorio y servicio para detalle de mision |
| **CP-H24-API-11** | Vinculación de `adjunto[]` en `reportesTerreno`, normalización de URL y despacho multimedia `/uploads/evidencia/[filename]` (`CA-4`) | Funcional / Evidencia | Servicio / Route | Alta | Suites `mision.service.test.ts` y `uploads/evidencia/[filename]/__tests__/route.test.ts` | Ejecución de `obtenerDetalleMisionService` con `adjuntos` en `reporte_terreno` y `GET /uploads/evidencia/[filename]` (`200` / `206` / path traversal `400`) | Normalizar `url` a `/uploads/evidencia/...` en `reportesTerreno[].adjuntos[]` y servir bytes con `Accept-Ranges: bytes` y `X-Content-Type-Options: nosniff` | Verificado en Re-Test en `mision.service.test.ts` (`12/12` pasando, normalizando `"uploads/evidencia/informe_final.jpg"` a `"/uploads/evidencia/informe_final.jpg"`) y `route.test.ts` (`4/4` pasando) | **APROBADO** | 17/12/2026 23:41 | 18/12/2026 12:03 | fix(evidencia): resolver observaciones QA de HU-43 (BUG-H43-API-01..06) |
| **CP-H24-API-12** | Control RBAC, validación UUID y `404` en `GET /api/misiones/{id}` (`CA-6`) | Seguridad / Validación | API / Route | Crítica | Usuarios `CALL_CENTER`, `BRIGADISTA`, `ASISTENTE_SOCIAL`, `ENCARGADO`, `SUPERVISOR` y `ADMIN` | `GET /api/misiones/{id}` sin token, con tokens restringidos, con `id="no-es-uuid"` y con UUID inexistente `99999999-...` | `401` anónimo, `403` sin `misiones:leer`, `400` UUID inválido, `404` inexistente y `200` en perfiles autorizados | `401` sin token; `403` en `CALL_CENTER`/`BRIGADISTA`/`ASISTENTE_SOCIAL`; `400` con detalle `id`; `404` inexistente; `200` en `SUPERVISOR`/`ENCARGADO`/`ADMIN` | **APROBADO** | 17/12/2026 23:41 | 18/12/2026 12:04 | feat(api): implementar route handler GET /api/misiones/[id] y registro en openapi |
| **CP-H24-API-13** | Validación de contrato OpenAPI (`GET /api/misiones` y `GET /api/misiones/{id}`) y conformidad Zod sobre `18` misiones reales | Contrato / OpenAPI | API / OpenAPI | Alta | Servidor activo exponiendo `GET /openapi.json` y `18` misiones `COMPLETADA` en PostgreSQL | Inspección de `GET /openapi.json` y validación masiva con `ListarMisionesResponseSchema` y `MisionDetalleResponseSchema` | Parámetros H24/H51, `BearerAuth` exclusivo en `/api/misiones/{id}`, schemas registrados y `100%` respuestas válidas frente a Zod | OpenAPI validado (`MisionDetalleCompleto` y `MisionDetalleResponse` registrados); `18/18` listados y detalles reales pasaron validación Zod (`safeParse.success === true`) | **APROBADO** | 17/12/2026 23:40 | 18/12/2026 12:04 | merge: integrar develop y corregir listado de misiones H24 |
| **CP-H24-API-14** | Estabilidad de compilación TypeScript, ESLint y batería completa Vitest | Regresión / Build | Cross-Module | Alta | Rama `feature/h24-historial-misiones-informes` actualizada tras fusión con `origin/develop` | `npx next typegen && npx tsc --noEmit && npm run lint && npm test` | Compilación `tsc`, análisis `eslint` y totalidad de suites Vitest en verde (`0` errores) | En Re-Test: `next typegen` y `tsc --noEmit` exit `0`; `eslint` exit `0`; `npm test` aprueba `218/218` archivos (`1944/1944` pruebas en `11.66s`) y suite H24 `7/7` (`63/63` pruebas en `2.18s`) | **APROBADO** | 17/12/2026 23:38 | 18/12/2026 12:02 | merge: integrar develop y corregir listado de misiones H24 |

---

## 4. Exportación Tabulada (TSV) para Hoja de Control

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H24-API-01	Desfase de 6 horas en límite inferior fechaDesde por casteo en PostgreSQL (America/Santiago)	Funcional / Fechas	Repositorio / BD	Crítica	PostgreSQL (TimeZone = UTC) con misión MIS-ALFA-C3 cerrada el 2026-12-16T02:58:32.361Z (15-12-2026 23:58:32 hora Chile) y prueba ROLLBACK 02:59:59.999Z/03:00:00.000Z	GET /api/misiones?estado=COMPLETADA&fechaDesde=2026-12-16&fechaHasta=2026-12-16 y fechaDesde=2026-12-15&fechaHasta=2026-12-15 [Header: Authorization: Bearer <JWT_ENCARGADO>]	Excluir MIS-ALFA-C3 de 2026-12-16 (total: 0) e incluirla en 2026-12-15; medianoche exacta en 03:00:00+00 (timestamptz)	En Re-Test: 2026-12-16 retorna HTTP 200 con total: 0 (data: []); 2026-12-15 retorna total: 5 con MIS-ALFA-C3; 02:59:59.999Z cae en 15-12 y 03:00:00.000Z en 16-12	CORREGIDO	17/12/2026 23:40	18/12/2026 12:04	merge: integrar develop y corregir listado de misiones H24
BUG-H24-API-02	Conflictos de fusión frente a origin/develop y regresión de filtro temporal en misiones activas	Integración / Regresión	Repositorio / Contrato	Alta	Rama feature/h24-historial-misiones-informes comparada contra origin/develop y 16 misiones EN_CURSO en BD (10 creadas en dic-2026)	git merge-tree --write-tree HEAD origin/develop y GET /api/misiones?estado=EN_CURSO&fechaDesde=2026-12-01&fechaHasta=2026-12-31 [Header: Authorization: Bearer <JWT_ENCARGADO>]	Fusión limpia (0 conflictos) preservando creado_en para misiones activas, fecha_cierre para COMPLETADA/fechaCierre y campos eventoAtp/prevencion/recuperacion	En Re-Test: git merge-tree retorna exit 0 (0 conflictos); EN_CURSO dic-2026 devuelve HTTP 200 con meta.total: 10; eventoAtpCodigo, eventoPrevencionCodigo y recuperacionCodigo activos	CORREGIDO	17/12/2026 23:40	18/12/2026 12:04	merge: integrar develop y corregir listado de misiones H24
BUG-H24-API-03	Desempate determinista en evaluadorId/evaluadorNombre (version_reporte DESC) y ordenarPor=fechaCierre	Concurrencia / Datos	Repositorio / BD	Alta	Misión COMPLETADA MIS-QA-TIE-01 (ROLLBACK) con reportes v1 (UUID ffff...) y v2 (UUID 1111...) en igual creado_en, más empates reales MIS-ALFA-*	listarMisionesPaginadoRepo con busqueda=MIS-QA-TIE-01 en ROLLBACK y GET /api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=desc&page=2&limit=2	Seleccionar al evaluador del informe de mayor version_reporte (v2: Carlos Morales Delegado) y desempatar fechaCierre por (creado_en DESC, id DESC)	En Re-Test: MIS-QA-TIE-01 retorna evaluador_nombre: "Carlos Morales Delegado" (v2); paginación page=2&limit=2 devuelve determinísticamente MIS-ALFA-V3 y MIS-ALFA-V2	CORREGIDO	17/12/2026 23:41	18/12/2026 12:04	merge: integrar develop y corregir listado de misiones H24
BUG-H24-API-04	Normalización de query params vacíos, sanitización de comodines SQL (%, _) y búsqueda extendida	Robustez / Seguridad	API / Repositorio	Media	Servidor activo con 18 misiones COMPLETADA (incluyendo MIS-ALFA-C1 y MIS-2026-0004 de Cuadrilla Aguas Lluvias Alfa)	GET /api/misiones?estado=COMPLETADA&fechaDesde=&fechaHasta=&delegacionId=&tipoMision=&prioridad=&busqueda=, busqueda=%25, busqueda=_ y busqueda=Cuadrilla%20Aguas%20Lluvias	Ignorar parámetros vacíos (HTTP 200), escapar %/_ literales (total: 0) y encontrar coincidencias por unidad ejecutora (cuadrilla.nombre/patrulla.nombre)	En Re-Test: query vacíos responden HTTP 200 (total: 18); busqueda=%25 y _ retornan total: 0; Cuadrilla Aguas Lluvias retorna total: 2 (MIS-ALFA-C1, MIS-2026-0004)	CORREGIDO	17/12/2026 23:39	18/12/2026 12:04	merge: integrar develop y corregir listado de misiones H24
BUG-H24-API-05	Control RBAC horizontal por unidad de terreno y alineación de contrato OpenAPI en GET /api/misiones/{id}	Seguridad / Contrato	API / OpenAPI	Media	Suite unitaria de perfiles de terreno sin misiones:leer, servidor activo exponiendo GET /openapi.json y GET /api/misiones/{id}	route.test.ts (esPerfilSoloTerreno), repo excluirCompletada: true, GET /openapi.json y GET /api/misiones/d1000000-...-0004 [Header: x-user-id: 00000000-...-0003]	Bloquear COMPLETADA/unidad ajena/sin unidad con 403, excluir completadas (excluirCompletada: true), remover x-user-id de OpenAPI y registrar schemas de detalle	En Re-Test: route.test.ts (21/21) y repo (total=31, hasCompletada=false) validan control horizontal; GET /openapi.json expone BearerAuth sin x-user-id y registra MisionDetalleCompleto y MisionDetalleResponse; X-User-Id retorna HTTP 401	CORREGIDO	17/12/2026 23:41	18/12/2026 12:04	merge: integrar develop y corregir listado de misiones H24
CP-H24-API-01	Rechazo por ausencia de autenticación Bearer JWT en GET /api/misiones?estado=COMPLETADA	Seguridad / Auth	API / Route	Crítica	Servidor sgrai-api activo en 127.0.0.1:3099	GET /api/misiones?estado=COMPLETADA sin cabecera Authorization	Respuesta HTTP 401 Unauthorized solicitando token Bearer	HTTP 401 con {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}	APROBADO	17/12/2026 23:39	18/12/2026 12:04	feat(misiones): exigir permiso misiones:leer con compatibilidad de terreno
CP-H24-API-02	Bloqueo RBAC 403 Forbidden en GET /api/misiones?estado=COMPLETADA para roles sin misiones:leer (CA-6)	Seguridad / RBAC	API / AuthService	Crítica	Usuarios activos CALL_CENTER, BRIGADISTA y ASISTENTE_SOCIAL sin permiso misiones:leer	GET /api/misiones?estado=COMPLETADA&limit=2 con tokens de callcenter@valdivia.cl, brigadista1@valdivia.cl y asistente.social@valdivia.cl	Respuesta HTTP 403 Forbidden indicando permiso requerido misiones:leer	Los 3 roles retornan HTTP 403 con {"message":"No cuenta con el permiso requerido: misiones:leer"}	APROBADO	17/12/2026 23:39	18/12/2026 12:04	feat(misiones): exigir permiso misiones:leer con compatibilidad de terreno
CP-H24-API-03	Acceso autorizado al historial COMPLETADA para perfiles con permiso misiones:leer (CA-1, CA-6)	Seguridad / RBAC	API / Route	Crítica	Usuarios encargado@valdivia.cl, supervisor@valdivia.cl y admin@valdivia.cl con misiones:leer	GET /api/misiones?estado=COMPLETADA&limit=2 [Headers: Authorization: Bearer <JWT>]	Respuesta HTTP 200 OK filtrando exclusivamente misiones en estado COMPLETADA	Los 3 perfiles retornan HTTP 200 OK con meta.total: 18 y todos los ítems en estado: "COMPLETADA"	APROBADO	17/12/2026 23:39	18/12/2026 12:04	feat(misiones): exigir permiso misiones:leer con compatibilidad de terreno
CP-H24-API-04	Proyección de columnas del historial en tabla del Centro de Mando (CA-2)	Funcional / Contrato	API / Service	Crítica	Misiones completadas de verificación y cuadrilla con incidente, unidad, fechas, origen y evaluador en BD	GET /api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=desc&page=2&limit=2 [Header: Authorization: Bearer <JWT_ENCARGADO>]	Cada ítem expone codigo, tipoMision, incidenteCodigo, cuadrillaNombre/patrullaNombre, fechaInicio, fechaCierre, evaluadorId y evaluadorNombre	HTTP 200 OK: retorna MIS-ALFA-V3 (patrullaNombre: "Patrulla Rápida Collico-Corvi", incidenteCodigo: "INC-ALFA-03", evaluadorNombre: "Ignacio Cárdenas", eventoAtpCodigo: "ATP-2026-ALFA-01") y MIS-ALFA-V2 (evaluadorNombre: "Francisca Morales")	APROBADO	17/12/2026 23:43	18/12/2026 12:04	merge: integrar develop y corregir listado de misiones H24
CP-H24-API-05	Paginación estándar H34 sobre el historial de misiones finalizadas	Funcional / Contrato	API / Service	Alta	18 misiones en estado COMPLETADA en PostgreSQL	GET /api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=desc&page=2&limit=2 [Header: Authorization: Bearer <JWT_ENCARGADO>]	meta con total: 18, page: 2, limit: 2, totalPages: 9, hasNext: true, hasPrev: true y 2 registros	HTTP 200 OK con data.length === 2 y objeto meta exacto (total: 18, page: 2, limit: 2, totalPages: 9, hasNext: true, hasPrev: true)	APROBADO	17/12/2026 23:43	18/12/2026 12:04	feat(misiones): ampliar listado con evaluador y filtros de cierre H24
CP-H24-API-06	Filtrado por rango fechaDesde / fechaHasta dentro de límites de día en America/Santiago	Funcional / Fechas	API / Kysely	Alta	Misiones completadas en noviembre y 14-dic-2026 en PostgreSQL	GET /api/misiones?estado=COMPLETADA&fechaDesde=2026-12-14&fechaHasta=2026-12-14 y fechaHasta=2026-11-30	Retornar exclusivamente las 7 misiones cerradas el 14-dic (10:15Z..14:19Z) y 2 cerradas hasta 30-nov (MIS-ALFA-V6, MIS-2026-9003)	HTTP 200 OK devolviendo exactamente las 7 misiones del 14-dic y las 2 de nov (MIS-ALFA-V6, MIS-2026-9003)	APROBADO	17/12/2026 23:40	18/12/2026 12:04	feat(misiones): ampliar listado con evaluador y filtros de cierre H24
CP-H24-API-07	Validación de rango de fechas invertido (fechaDesde > fechaHasta)	Validación / Límite	API / Schema	Media	Usuario ENCARGADO autenticado	GET /api/misiones?estado=COMPLETADA&fechaDesde=2026-11-30&fechaHasta=2026-11-01 [Header: Authorization: Bearer <JWT_ENCARGADO>]	Respuesta HTTP 400 Bad Request indicando que fechaDesde no puede ser posterior a fechaHasta	HTTP 400 con errors: [{"campo":"fechaDesde","mensaje":"fechaDesde no puede ser posterior a fechaHasta."}]	APROBADO	17/12/2026 23:43	18/12/2026 12:04	feat(misiones): ampliar listado con evaluador y filtros de cierre H24
CP-H24-API-08	Validación de rango mayor a 366 días y fecha de calendario inexistente	Validación / Límite	API / Schema	Media	Usuario ENCARGADO autenticado	fechaDesde=2025-01-01&fechaHasta=2026-06-01 y fechaDesde=2026-02-30 [Header: Authorization: Bearer <JWT_ENCARGADO>]	Respuesta HTTP 400 Bad Request para ambos casos	HTTP 400: "El rango entre fechaDesde y fechaHasta no puede superar los 366 días." y "fechaDesde no corresponde a una fecha de calendario válida."	APROBADO	17/12/2026 23:43	18/12/2026 12:04	merge: integrar develop y corregir listado de misiones H24
CP-H24-API-09	Ordenamiento por fecha de cierre (ordenarPor=fechaCierre) en direcciones desc y asc con NULLS LAST	Funcional / Orden	API / Kysely	Alta	14 misiones COMPLETADA con fecha_cierre y 4 con fecha_cierre = NULL en BD	GET /api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=asc&page=1&limit=5 y orden=desc&page=3..4&limit=5	asc inicia con MIS-2026-9003 (2026-11-15T16:30:00.000Z); desc ubica fechaCierre: null al final (NULLS LAST)	HTTP 200 OK: asc inicia en MIS-2026-9003 (2026-11-15T16:30:00.000Z); desc ubica los 4 registros null al final en páginas 3 y 4 (MIS-2026-0073-2, MIS-2026-7403, MIS-2026-0006, MIS-2026-0005)	APROBADO	17/12/2026 23:40	18/12/2026 12:04	feat(misiones): ampliar listado con evaluador y filtros de cierre H24
CP-H24-API-10	Proyección íntegra de reporte_terreno y banderas de derivación social H25 en GET /api/misiones/{id} (CA-3, CA-5)	Funcional / Negocio	API / Service	Crítica	Misiones COMPLETADA MIS-2026-0004 (REPORTE_CUADRILLA) y MIS-ALFA-V1 (requiereApoyoAdicional: true, personasAfectadas: 11) en BD	GET /api/misiones/d1000000-0000-4000-8000-000000000004 y GET /api/misiones/46020000-0000-4000-8000-000000000001 [Header: Authorization: Bearer <JWT_ENCARGADO>]	Retornar resumenTecnico, accionesRealizadas, personasAfectadas, danosEstimados, observaciones, estadoTerreno, requiereApoyoAdicional, requiereAsistenciaSocial y evaluador	HTTP 200 OK en ambas misiones con informe íntegro (requiereAsistenciaSocial: true, personasAfectadas: 4 y 11, requiereApoyoAdicional: true en MIS-ALFA-V1, horasHombre: 4.5 en MIS-2026-0004)	APROBADO	17/12/2026 23:43	18/12/2026 12:04	feat(misiones): implementar esquemas Zod, repositorio y servicio para detalle de mision
CP-H24-API-11	Vinculación de adjunto[] en reportesTerreno, normalización de URL y despacho multimedia /uploads/evidencia/[filename] (CA-4)	Funcional / Evidencia	Servicio / Route	Alta	Suites mision.service.test.ts y uploads/evidencia/[filename]/__tests__/route.test.ts	Ejecución de obtenerDetalleMisionService con adjuntos en reporte_terreno y GET /uploads/evidencia/[filename] (200 / 206 / path traversal 400)	Normalizar url a /uploads/evidencia/... en reportesTerreno[].adjuntos[] y servir bytes con Accept-Ranges: bytes y X-Content-Type-Options: nosniff	Verificado en Re-Test en mision.service.test.ts (12/12 pasando, normalizando "uploads/evidencia/informe_final.jpg" a "/uploads/evidencia/informe_final.jpg") y route.test.ts (4/4 pasando)	APROBADO	17/12/2026 23:41	18/12/2026 12:03	fix(evidencia): resolver observaciones QA de HU-43 (BUG-H43-API-01..06)
CP-H24-API-12	Control RBAC, validación UUID y 404 en GET /api/misiones/{id} (CA-6)	Seguridad / Validación	API / Route	Crítica	Usuarios CALL_CENTER, BRIGADISTA, ASISTENTE_SOCIAL, ENCARGADO, SUPERVISOR y ADMIN	GET /api/misiones/{id} sin token, con tokens restringidos, con id="no-es-uuid" y con UUID inexistente 99999999-...	401 anónimo, 403 sin misiones:leer, 400 UUID inválido, 404 inexistente y 200 en perfiles autorizados	401 sin token; 403 en CALL_CENTER/BRIGADISTA/ASISTENTE_SOCIAL; 400 con detalle id; 404 inexistente; 200 en SUPERVISOR/ENCARGADO/ADMIN	APROBADO	17/12/2026 23:41	18/12/2026 12:04	feat(api): implementar route handler GET /api/misiones/[id] y registro en openapi
CP-H24-API-13	Validación de contrato OpenAPI (GET /api/misiones y GET /api/misiones/{id}) y conformidad Zod sobre 18 misiones reales	Contrato / OpenAPI	API / OpenAPI	Alta	Servidor activo exponiendo GET /openapi.json y 18 misiones COMPLETADA en PostgreSQL	Inspección de GET /openapi.json y validación masiva con ListarMisionesResponseSchema y MisionDetalleResponseSchema	Parámetros H24/H51, BearerAuth exclusivo en /api/misiones/{id}, schemas registrados y 100% respuestas válidas frente a Zod	OpenAPI validado (MisionDetalleCompleto y MisionDetalleResponse registrados); 18/18 listados y detalles reales pasaron validación Zod (safeParse.success === true)	APROBADO	17/12/2026 23:40	18/12/2026 12:04	merge: integrar develop y corregir listado de misiones H24
CP-H24-API-14	Estabilidad de compilación TypeScript, ESLint y batería completa Vitest	Regresión / Build	Cross-Module	Alta	Rama feature/h24-historial-misiones-informes actualizada tras fusión con origin/develop	npx next typegen && npx tsc --noEmit && npm run lint && npm test	Compilación tsc, análisis eslint y totalidad de suites Vitest en verde (0 errores)	En Re-Test: next typegen y tsc --noEmit exit 0; eslint exit 0; npm test aprueba 218/218 archivos (1944/1944 pruebas en 11.66s) y suite H24 7/7 (63/63 pruebas en 2.18s)	APROBADO	17/12/2026 23:38	18/12/2026 12:02	merge: integrar develop y corregir listado de misiones H24
```

---

## 5. Guía de Ejecución Paso a Paso (Replicabilidad)

### 5.1. Verificación Estática, Integración Gitflow y Pruebas Automatizadas (Vitest)

```bash
# 1. Validación estática de tipos, linter y batería completa de regresión
npx next typegen && npx tsc --noEmit && npm run lint && npm test

# 2. Suites unitarias focalizadas de HU-24 y módulo de evidencia
npx vitest run --reporter=verbose \
  src/modules/misiones/__tests__/mision-listado.test.ts \
  src/modules/misiones/__tests__/mision-listado.repository.test.ts \
  src/modules/misiones/__tests__/mision.service.test.ts \
  src/app/api/misiones/__tests__/route.test.ts \
  "src/app/api/misiones/[id]/__tests__/route.test.ts" \
  src/app/openapi.json/__tests__/route.test.ts \
  "src/app/uploads/evidencia/[filename]/__tests__/route.test.ts"

# 3. Ejecución filtrada por nombre de caso con Vitest
npm test -- -t "H24"

# 4. Verificación de fusión limpia contra origin/develop (BUG-H24-API-02)
git fetch --all --prune
git merge-tree --write-tree HEAD origin/develop && echo "MERGE_TREE_OK"
```

Resultados observados en el Re-Test (`18/12/2026`):
- `npx next typegen && npx tsc --noEmit`: `exit 0` (`Types generated successfully`, `0` errores).
- `npm run lint`: `exit 0` (`0` errores).
- `npm test`: `Test Files  218 passed (218)`, `Tests  1944 passed (1944)`, duración `11.66s`.
- Suites focalizadas (`7` archivos): `Test Files  7 passed (7)`, `Tests  63 passed (63)`, duración `2.18s` (`mision-listado.test.ts` `11/11`, `mision-listado.repository.test.ts` `6/6`, `mision.service.test.ts` `12/12`, `api/misiones/__tests__/route.test.ts` `21/21`, `api/misiones/[id]/__tests__/route.test.ts` `8/8`, `openapi.json/__tests__/route.test.ts` `1/1`, `uploads/evidencia/[filename]/__tests__/route.test.ts` `4/4`).
- `npm test -- -t "H24"`: `Test Files  4 passed | 214 skipped (218)`, `Tests  17 passed | 1927 skipped (1944)`, duración `12.97s`.
- `git merge-tree --write-tree HEAD origin/develop`: código `0` (`MERGE_TREE_OK`, `0` conflictos).

---

### 5.2. Verificación SQL en PostgreSQL 16 (`BUG-H24-API-01` y `BUG-H24-API-03`)

#### Validación de tipo `timestamptz` y límites horarios exactos (`BUG-H24-API-01`)

```bash
docker exec grupo1_postgres psql -U sgrai -d sgrai -c "SHOW timezone;" \
  -c "SELECT pg_typeof('2026-12-16'::timestamp AT TIME ZONE 'America/Santiago') AS tipo_desde_fix,
             ('2026-12-16'::timestamp AT TIME ZONE 'America/Santiago') AS utc_desde_fix,
             (('2026-12-16'::timestamp AT TIME ZONE 'America/Santiago') AT TIME ZONE 'America/Santiago') AS chile_desde_fix,
             pg_typeof((('2026-12-16'::date + INTERVAL '1 day')::timestamp) AT TIME ZONE 'America/Santiago') AS tipo_hasta_fix,
             ((('2026-12-16'::date + INTERVAL '1 day')::timestamp) AT TIME ZONE 'America/Santiago') AS utc_hasta_fix;"
```

Salida real observada en Re-Test:

```text
 TimeZone 
----------
 UTC
(1 row)

      tipo_desde_fix      |     utc_desde_fix      |   chile_desde_fix   |      tipo_hasta_fix      |     utc_hasta_fix      
--------------------------+------------------------+---------------------+--------------------------+------------------------
 timestamp with time zone | 2026-12-16 03:00:00+00 | 2026-12-16 00:00:00 | timestamp with time zone | 2026-12-17 03:00:00+00
(1 row)
```

En ejecución controlada con transacción `ROLLBACK` sobre `listarMisionesPaginadoRepo`:
- `MIS-QA-TIE-01` (empate exacto en `creado_en` entre `v1` con UUID `ffff...` y `v2` con UUID `1111...`): selecciona `evaluador_id: "00000000-0000-4000-8000-000000000005"`, `evaluador_nombre: "Carlos Morales Delegado"` (`v2`).
- Frontera de medianoche en verano chileno (`UTC-3`): `MIS-QA-EDGE-BEFORE` (`2026-12-16T02:59:59.999Z`) queda clasificada únicamente en `2026-12-15`, y `MIS-QA-EDGE-EXACT` (`2026-12-16T03:00:00.000Z`) únicamente en `2026-12-16`.
- Opción `{ excluirCompletada: true }` en repositorio retorna `total: 31` con `hasCompletada: false`.

---

### 5.3. Pruebas Funcionales y RBAC Reales vía cURL (`http://127.0.0.1:3099`)

#### Obtención de Tokens de Sesión (`POST /api/seguridad/login`)

```bash
TOKEN_ENCARGADO=$(curl -s -X POST http://127.0.0.1:3099/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' | jq -r '.data.token')

TOKEN_CALL_CENTER=$(curl -s -X POST http://127.0.0.1:3099/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' | jq -r '.data.token')

TOKEN_ASISTENTE=$(curl -s -X POST http://127.0.0.1:3099/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"asistente.social@valdivia.cl","password":"Valdivia2026!"}' | jq -r '.data.token')
```

#### `CP-H24-API-01` & `CP-H24-API-02`: Seguridad JWT (`401`) y RBAC `misiones:leer` (`403`)

```bash
# Sin cabecera Authorization -> 401
curl -s -i "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA"

# Call Center, Brigadista y Asistente Social sin misiones:leer -> 403
curl -s -i "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&limit=2" \
  -H "Authorization: Bearer $TOKEN_CALL_CENTER"

curl -s -i "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&limit=2" \
  -H "Authorization: Bearer $TOKEN_ASISTENTE"
```

Respuestas reales obtenidas:

```json
// 401 Unauthorized
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}

// 403 Forbidden (CALL_CENTER, BRIGADISTA y ASISTENTE_SOCIAL)
{"message":"No cuenta con el permiso requerido: misiones:leer"}
```

#### `CP-H24-API-04` & `CP-H24-API-05`: Historial Paginado `COMPLETADA` ordenado por `fechaCierre`

```bash
curl -s -i "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=desc&page=2&limit=2" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO"
```

Respuesta real obtenida en Re-Test (`HTTP 200 OK`):

```json
{
  "message": "Listado de misiones obtenido exitosamente",
  "data": [
    {
      "id": "46020000-0000-4000-8000-000000000005",
      "codigo": "MIS-ALFA-V3",
      "titulo": "Verificación: Caída de árbol sobre vivienda - INC-ALFA-03",
      "descripcion": "Verificación en terreno INC-ALFA-03",
      "tipoMision": "VERIFICACION",
      "estado": "COMPLETADA",
      "prioridad": "ALTA",
      "justificacionRechazo": null,
      "incidenteId": "46010000-0000-4000-8000-000000000003",
      "incidenteCodigo": "INC-ALFA-03",
      "incidenteTipoAfectacion": "Caída de árbol sobre vivienda",
      "prevencionId": null,
      "prevencionCodigo": null,
      "prevencionNombre": null,
      "eventoPrevencionId": null,
      "eventoPrevencionCodigo": null,
      "eventoPrevencionNombre": null,
      "recuperacionId": null,
      "recuperacionCodigo": null,
      "recuperacionNombre": null,
      "eventoAtpId": "46000000-0000-4000-8000-000000000001",
      "eventoAtpCodigo": "ATP-2026-ALFA-01",
      "eventoAtpNombre": "Lluvias intensas y vientos moderados",
      "cuadrillaId": null,
      "cuadrillaNombre": null,
      "patrullaId": "f1000000-0000-4000-8000-000000000040",
      "patrullaNombre": "Patrulla Rápida Collico-Corvi",
      "delegacionId": "30000000-0000-4000-8000-000000000004",
      "delegacionNombre": "Delegación Municipal Calle Calle",
      "fechaInicio": "2026-12-15T14:30:00.000Z",
      "fechaCierre": "2026-12-15T14:30:00.000Z",
      "evaluadorId": "d1000000-0000-4000-8000-000000000004",
      "evaluadorNombre": "Ignacio Cárdenas",
      "creadoEn": "2026-12-15T14:30:00.000Z",
      "actualizadoEn": "2026-12-15T14:30:00.000Z"
    },
    {
      "id": "46020000-0000-4000-8000-000000000003",
      "codigo": "MIS-ALFA-V2",
      "titulo": "Verificación: Inundación por desborde de canal - INC-ALFA-02",
      "descripcion": "Verificación en terreno INC-ALFA-02",
      "tipoMision": "VERIFICACION",
      "estado": "COMPLETADA",
      "prioridad": "CRITICA",
      "justificacionRechazo": null,
      "incidenteId": "46010000-0000-4000-8000-000000000002",
      "incidenteCodigo": "INC-ALFA-02",
      "incidenteTipoAfectacion": "Inundación por desborde de canal",
      "prevencionId": null,
      "prevencionCodigo": null,
      "prevencionNombre": null,
      "eventoPrevencionId": null,
      "eventoPrevencionCodigo": null,
      "eventoPrevencionNombre": null,
      "recuperacionId": null,
      "recuperacionCodigo": null,
      "recuperacionNombre": null,
      "eventoAtpId": "46000000-0000-4000-8000-000000000001",
      "eventoAtpCodigo": "ATP-2026-ALFA-01",
      "eventoAtpNombre": "Lluvias intensas y vientos moderados",
      "cuadrillaId": null,
      "cuadrillaNombre": null,
      "patrullaId": "f1000000-0000-4000-8000-000000000050",
      "patrullaNombre": "Patrulla Central Urbana - Isla Teja",
      "delegacionId": "30000000-0000-4000-8000-000000000001",
      "delegacionNombre": "Delegación Municipal Norte",
      "fechaInicio": "2026-12-15T14:30:00.000Z",
      "fechaCierre": "2026-12-15T14:30:00.000Z",
      "evaluadorId": "d1000000-0000-4000-8000-000000000005",
      "evaluadorNombre": "Francisca Morales",
      "creadoEn": "2026-12-15T14:30:00.000Z",
      "actualizadoEn": "2026-12-15T14:30:00.000Z"
    }
  ],
  "meta": {
    "total": 18,
    "page": 2,
    "limit": 2,
    "totalPages": 9,
    "hasNext": true,
    "hasPrev": true
  }
}
```

#### `CP-H24-API-07` & `CP-H24-API-08`: Validaciones de Fechas (`400 Bad Request`)

```bash
curl -s -i "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&fechaDesde=2026-11-30&fechaHasta=2026-11-01" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO"

curl -s -i "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&fechaDesde=2025-01-01&fechaHasta=2026-06-01" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO"

curl -s -i "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&fechaDesde=2026-02-30" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO"
```

Respuestas reales obtenidas (`HTTP 400`):

```json
{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"fechaDesde","mensaje":"fechaDesde no puede ser posterior a fechaHasta."}]}

{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"fechaHasta","mensaje":"El rango entre fechaDesde y fechaHasta no puede superar los 366 días."}]}

{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"fechaDesde","mensaje":"fechaDesde no corresponde a una fecha de calendario válida."}]}
```

#### `CP-H24-API-10`: Detalle Completo de Misión Finalizada (`GET /api/misiones/{id}`)

```bash
curl -s -i "http://127.0.0.1:3099/api/misiones/d1000000-0000-4000-8000-000000000004" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO"
```

Respuesta real obtenida (`HTTP 200 OK`, sección `reportesTerreno`):

```json
{
  "id": "e2000000-0000-4000-8000-000000000004",
  "misionId": "d1000000-0000-4000-8000-000000000004",
  "tipoReporte": "REPORTE_CUADRILLA",
  "dictamen": null,
  "motivoNoAbordable": null,
  "requiereAsistenciaSocial": true,
  "versionReporte": 1,
  "esRectificacion": false,
  "etiquetaReporte": "Informe Técnico Final de Cuadrilla (Cierre de Misión)",
  "prioridadSugerida": null,
  "prioridadAsignada": null,
  "justificacionPrioridad": null,
  "detallesEvaluacion": {},
  "resumenTecnico": "Desobstrucción de colector y evacuación de aguas completada. Se constata grupo familiar con pérdida de enseres que requiere ficha FIBE (DGRD).",
  "accionesRealizadas": "Succión con motobomba 4 pulgadas y habilitación de drenaje.",
  "requiereApoyoAdicional": false,
  "requiereCuadrillaAdicional": false,
  "detalleApoyoRequerido": null,
  "danosEstimados": "Anegamiento de primer nivel en vivienda colindante.",
  "observaciones": "Caso elegible para derivación inmediata a Asistencia Social post-cierre.",
  "personasAfectadas": 4,
  "estadoTerreno": "FINALIZADO",
  "horasHombre": 4.5,
  "materialesConsumidos": [],
  "evaluador": {
    "id": "00000000-0000-4000-8000-000000000005",
    "nombre": "Carlos Morales Delegado",
    "email": "delegado@valdivia.cl",
    "rut": "15.111.222-3"
  },
  "adjuntos": [],
  "creadoEn": "2026-12-14T14:21:35.102Z",
  "actualizadoEn": "2026-12-14T14:21:35.102Z"
}
```

#### Evidencia cURL de Re-Test sobre Correcciones (`BUG-H24-API-01`, `BUG-H24-API-02`, `BUG-H24-API-04` y `BUG-H24-API-05`)

```bash
# BUG-H24-API-01: Misión cerrada el 15-12-2026 23:58:32 Chile excluida del 2026-12-16 -> total: 0
curl -s -i "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&fechaDesde=2026-12-16&fechaHasta=2026-12-16" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO"
# HTTP/1.1 200 OK
# {"message":"Listado de misiones obtenido exitosamente","data":[],"meta":{"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false}}

# BUG-H24-API-02: Misiones activas (EN_CURSO) en diciembre 2026 con fechaDesde/fechaHasta sobre creado_en -> total: 10
curl -s "http://127.0.0.1:3099/api/misiones?estado=EN_CURSO&fechaDesde=2026-12-01&fechaHasta=2026-12-31&limit=2" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO"
# HTTP 200 OK -> meta: {"total":10,"page":1,"limit":2,"totalPages":5,"hasNext":true,"hasPrev":false}, data: [MIS-ALFA-V5, MIS-ALFA-C4]

# BUG-H24-API-04: Query params vacíos normalizados -> HTTP 200 OK (total: 18)
curl -s -i "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&fechaDesde=&fechaHasta=&delegacionId=&tipoMision=&prioridad=&busqueda=" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO"
# HTTP/1.1 200 OK -> meta: {"total":18,"page":1,"limit":20,"totalPages":1,"hasNext":false,"hasPrev":false}

# BUG-H24-API-04: Comodín % sanitizado -> total: 0
curl -s "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&busqueda=%25" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO"
# {"message":"Listado de misiones obtenido exitosamente","data":[],"meta":{"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false}}

# BUG-H24-API-04: Búsqueda por nombre de cuadrilla -> total: 2 (MIS-ALFA-C1, MIS-2026-0004)
curl -s "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&busqueda=Cuadrilla%20Aguas%20Lluvias" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO" | jq -c '{message, meta, codigos: [.data[] | {codigo, cuadrillaNombre}]}'
# {"message":"Listado de misiones obtenido exitosamente","meta":{"total":2,"page":1,"limit":20,"totalPages":1,"hasNext":false,"hasPrev":false},"codigos":[{"codigo":"MIS-ALFA-C1","cuadrillaNombre":"Cuadrilla Aguas Lluvias Alfa"},{"codigo":"MIS-2026-0004","cuadrillaNombre":"Cuadrilla Aguas Lluvias Alfa"}]}

# BUG-H24-API-05: Cabecera X-User-Id aislada rechazada con HTTP 401 y retirada del spec OpenAPI
curl -s -i "http://127.0.0.1:3099/api/misiones/d1000000-0000-4000-8000-000000000004" \
  -H "x-user-id: 00000000-0000-4000-8000-000000000003"
# HTTP/1.1 401 Unauthorized -> {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio / Subtarea HU-24 | Cobertura Backend Observada | Casos y Defectos Asociados | Estado Actual |
|---|---|---|---|
| **CA-1 / Subtarea Backend:** Proveer listado `GET /api/misiones?estado=COMPLETADA` aplicando paginación estándar H34 y filtros por fecha de cierre. | Endpoint `GET /api/misiones` filtra `COMPLETADA`, aplica paginación H34 (`meta`), límites exactos en `America/Santiago` (`::timestamp AT TIME ZONE`), normalización de query params vacíos y filtrado dual (`fecha_cierre` vs `creado_en`), con fusión limpia frente a `origin/develop`. | `CP-H24-API-03`, `CP-H24-API-05`, `CP-H24-API-06`, `CP-H24-API-07`, `CP-H24-API-08`, **`BUG-H24-API-01`**, **`BUG-H24-API-02`**, **`BUG-H24-API-04`** | **CUMPLIDO** |
| **CA-2:** La tabla debe mostrar Código, Tipo de misión, Incidente asociado, Unidad ejecutora, Fecha inicio, Fecha cierre y Funcionario evaluador. | `MisionItemSchema` proyecta todas las columnas solicitadas incluyendo `evaluadorId`/`evaluadorNombre` (ordenando por `version_reporte DESC NULLS LAST, creado_en DESC, id DESC`) y desempate determinista en `ordenarPor=fechaCierre`. | `CP-H24-API-04`, `CP-H24-API-09`, **`BUG-H24-API-03`** | **CUMPLIDO** |
| **CA-3 / Subtarea Backend:** Extender detalle para entregar informe técnico íntegro (`reporte_terreno`: resumen técnico, acciones realizadas, personas afectadas, daños estimados, observaciones, estado final del terreno). | `GET /api/misiones/{id}` retorna `reportesTerreno[]` completo con evaluador y todos los campos técnicos exigidos; `GET /openapi.json` registra `MisionDetalleCompleto` y `MisionDetalleResponse` con autenticación `BearerAuth` exclusiva. | `CP-H24-API-10`, **`BUG-H24-API-05`** | **CUMPLIDO** |
| **CA-4:** Desplegar galería de archivos y fotos adjuntas (`adjunto`) vinculadas al reporte de terreno con visualizador previo. | `obtenerDetalleMisionService` entrega `reportesTerreno[].adjuntos[]` y `adjuntos[]` consolidados con URL normalizada `/uploads/evidencia/...`, respaldados por el endpoint `/uploads/evidencia/[filename]` (`200`/`206` Range, `nosniff`, anti path traversal). | `CP-H24-API-11` | **CUMPLIDO** |
| **CA-5:** Alertar si el reporte indica `requiere_apoyo_adicional: true` o constata damnificados para derivación a asistencia social (H25). | `ReporteTerrenoDetalleSchema` expone `requiereApoyoAdicional`, `requiereAsistenciaSocial`, `detalleApoyoRequerido` y `personasAfectadas`, verificados en `MIS-2026-0004` y `MIS-ALFA-V1`. | `CP-H24-API-10` | **CUMPLIDO** |
| **CA-6 / Subtarea RBAC:** Exigir permiso `misiones:leer` mediante `verificarPermiso(usuarioId, PERMISO_LEER_MISION)`. | Bloquea con `401` sin JWT y `403` a roles sin `misiones:leer`; para perfiles de terreno sin `misiones:leer` restringe `COMPLETADA`/`fechaCierre`, valida pertenencia de unidad y excluye finalizadas. | `CP-H24-API-01`, `CP-H24-API-02`, `CP-H24-API-03`, `CP-H24-API-12`, **`BUG-H24-API-05`** | **CUMPLIDO** |
| **Subtítulos OpenAPI y Docs (`/docs/api/misiones.md`, `README.md`):** Documentar respuesta ampliada y contrato OpenAPI. | Documentación de listado/detalle (`/docs/api/misiones.md`), `GET /openapi.json` y conformación Zod validados (`18/18` misiones reales y `0` conflictos de integración con `origin/develop`). | `CP-H24-API-13`, `CP-H24-API-14`, **`BUG-H24-API-02`**, **`BUG-H24-API-05`** | **CUMPLIDO** |

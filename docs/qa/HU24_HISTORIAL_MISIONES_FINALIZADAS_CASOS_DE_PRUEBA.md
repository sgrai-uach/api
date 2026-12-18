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
> **Fecha de Re-Test:** `(Pendiente)`  
> **Estado Global de Auditoría:** **RECHAZADO** — Se detectaron **5 defectos reales abiertos** (`BUG-H24-API-01` a `BUG-H24-API-05`), incluyendo desfase horario de 6 horas en el límite `fechaDesde` contra PostgreSQL, 7 conflictos de fusión frente a `origin/develop` con regresión sobre consultas de fechas en misiones activas, desempate no determinista de `evaluador` y `fechaCierre`, rechazo `HTTP 400` ante query params vacíos y falta de sanitización de comodines SQL en `busqueda`, además de observaciones RBAC/OpenAPI.

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se realizó una auditoría forense integral sobre la rama `feature/h24-historial-misiones-informes` evaluando análisis estático (`next typegen`, `tsc --noEmit`, `eslint`), suite automatizada (`vitest`), simulación de fusión Gitflow (`git merge-tree`) frente a `origin/develop`, ejecución SQL directa contra PostgreSQL 16 + PostGIS (`localhost:5001/sgrai`, `TimeZone = UTC`), validación de esquemas Zod sobre datos reales, especificación `GET /openapi.json` y pruebas funcionales/RBAC en vivo contra el servidor API en `http://127.0.0.1:3099`.

### Resultados de Verificación Técnica y Hallazgos Principales

| Indicador / Verificación | Resultado Observado | Observación |
|---|---|---|
| **Total de Ítems Evaluados** | **19** (`5` Defectos Abiertos + `14` Casos Aprobados) | Auditoría inicial pendiente de ciclo de corrección y Re-Test |
| **Defectos Abiertos (`ABIERTO`)** | **5** (`1` Crítico, `2` Altos, `2` Medios) | `BUG-H24-API-01` a `BUG-H24-API-05` |
| **Casos Base Aprobados (`APROBADO`)** | **14** | Cobertura funcional, RBAC general, validación, detalle, evidencia y build |
| **Chequeo Estático TypeScript (`npx next typegen && npx tsc --noEmit`)** | `0` errores (`exit 0`) | Compilación de tipos limpia en la rama aislada |
| **Análisis Estático (`npm run lint`)** | `0` errores (`exit 0`) | Sin infracciones ESLint |
| **Suite Completa Vitest (`npm test`)** | `186/186` archivos (`1699/1699` pruebas en `12.99s`) | Basada en drivers/servicios mockeados en unidad |
| **Suite Específica H24 (`npx vitest run ...`)** | `7/7` archivos (`51/51` pruebas en `1.28s`) | No captura el desfase SQL real en PostgreSQL ni query params vacíos |
| **Simulación Merge `origin/develop` (`git merge-tree`)** | **7 conflictos de fusión** | `docs/api/misiones.md`, `route.ts`, `route.test.ts`, `openapi/index.ts`, `mision-listado.*` |
| **Datos Reales Evaluados en PostgreSQL** | `18` misiones `COMPLETADA` (`9` Verificación, `4` Cuadrilla, `3` Recuperación, `2` Prevención) | `100%` válidas frente a `ListarMisionesResponseSchema` y `MisionDetalleResponseSchema` |

---

## 2. Registro Técnico de Defectos

| ID Defecto | Severidad | Archivo / Componente Afectado | Causa Raíz y Evidencia de Reproducción | Acción Correctiva Requerida | Estado |
|---|---|---|---|---|---|
| **BUG-H24-API-01** | **Crítica** | `src/modules/misiones/mision-listado.repository.ts` (`listarMisionesPaginadoRepo`, línea 118) | La condición de límite inferior emplea `(${sql.val(filtros.fechaDesde)}::date AT TIME ZONE 'America/Santiago')`. En PostgreSQL (`TimeZone = UTC`), `date AT TIME ZONE 'America/Santiago'` promueve la fecha a `timestamptz` UTC (`00:00:00+00`) y la convierte a **`timestamp without time zone`** del día anterior (`21:00:00` en verano / `20:00:00` en invierno); al compararse con `mision.fecha_cierre` (`timestamptz`), se reinterpreta en UTC (`2026-12-15 21:00:00+00` = `18:00:00` hora Chile). En vivo, `GET /api/misiones?estado=COMPLETADA&fechaDesde=2026-12-16&fechaHasta=2026-12-16` retorna erróneamente `MIS-ALFA-C3` (`fechaCierre = 2026-12-16T02:58:32.361Z`, que corresponde al `15-12-2026 23:58:32` hora Chile), duplicándola entre dos días distintos. | Sustituir `::date AT TIME ZONE 'America/Santiago'` por `::timestamp AT TIME ZONE 'America/Santiago'` en `fechaDesde`, garantizando retorno de tipo `timestamptz` exacto a medianoche chilena (`03:00:00+00` o `04:00:00+00`), y agregar prueba de regresión SQL. | **ABIERTO** |
| **BUG-H24-API-02** | **Alta** | `src/app/api/misiones/route.ts`, `src/modules/misiones/mision-listado.repository.ts`, `src/modules/misiones/mision-listado.schema.ts`, `src/lib/openapi/index.ts`, `docs/api/misiones.md`, `src/app/api/misiones/__tests__/route.test.ts`, `src/modules/misiones/__tests__/mision-listado.repository.test.ts` | 1) La rama presenta **7 conflictos de fusión** al simular `git merge-tree --write-tree HEAD origin/develop` tras la integración de `H48`, `H51`, `H19`, `H45`, `H46`, `H71`, `H72` y `H86`.<br>2) `fechaDesde`/`fechaHasta` filtran incondicionalmente sobre `mision.fecha_cierre`, anulando la consulta temporal de misiones activas (`DESPACHADA`/`EN_CURSO` tienen `fecha_cierre = NULL`): en vivo, `GET /api/misiones?estado=EN_CURSO&fechaDesde=2026-12-01&fechaHasta=2026-12-31` retorna `total: 0` pese a existir `16` misiones `EN_CURSO` creadas en diciembre 2026.<br>3) Faltan en el listado los campos de origen `prevencion*`, `eventoPrevencion*`, `recuperacion*`, `eventoAtp*`, el filtro territorial por `delegacion.id` efectivo y el ordenamiento jerárquico de prioridad (`CRITICA > ALTA > MEDIA > BAJA`) ya integrados en `origin/develop`. | Integrar `origin/develop` en `feature/h24-historial-misiones-informes` preservando ambas semánticas: filtrar `fechaDesde`/`fechaHasta` sobre `mision.fecha_cierre` cuando `estado === "COMPLETADA"` o `ordenarPor === "fechaCierre"`, manteniendo `mision.creado_en` para listados activos/generales, conservando `evaluadorId`/`evaluadorNombre` y las proyecciones de origen de `develop`. | **ABIERTO** |
| **BUG-H24-API-03** | **Alta** | `src/modules/misiones/mision-listado.repository.ts` (`listarMisionesPaginadoRepo`, líneas 141-145 y 178-192) | 1) Las subconsultas de `evaluador_nombre` y `evaluador_id` ordenan por `ORDER BY rt_eval.creado_en DESC, rt_eval.id DESC`, omitiendo `rt_eval.version_reporte DESC`. Cuando dos reportes de una misma misión comparten `creado_en` (ej. misma transacción `CURRENT_TIMESTAMP` o semillas), el desempate por UUID arbitrario selecciona un reporte previo (`EVALUACION_PRIORIDAD` v1) en lugar del informe de cierre (`VERIFICACION_CIERRE` v2). Verificado en transacción PostgreSQL controlada (`ROLLBACK`): retornó al evaluador de v1 (`Encargado de Operaciones`) en lugar de v2 (`Carlos Morales Delegado`).<br>2) `ordenarPor=fechaCierre` carece de desempate determinista (`mision.creado_en DESC, mision.id DESC`), existiendo 4 misiones `MIS-ALFA-*` con idéntico `fecha_cierre = 2026-12-15T14:30:00.000Z` y 4 misiones con `NULL`. | Ordenar la subconsulta/LATERAL de evaluador por `rt_eval.version_reporte DESC NULLS LAST, rt_eval.creado_en DESC, rt_eval.id DESC`, y añadir desempate determinista `.orderBy("mision.creado_en", "desc").orderBy("mision.id", "desc")` en `ordenarPor=fechaCierre`. | **ABIERTO** |
| **BUG-H24-API-04** | **Media** | `src/app/api/misiones/route.ts` (línea 53) y `src/modules/misiones/mision-listado.repository.ts` (líneas 102-111) | 1) El Route Handler pasa `Object.fromEntries(searchParams.entries())` directo a Zod; enviar filtros vacíos desde formularios/URL (`?estado=COMPLETADA&fechaDesde=&fechaHasta=&delegacionId=&tipoMision=&prioridad=&busqueda=`) responde **`HTTP 400 Bad Request`** con 5 errores de validación.<br>2) `busqueda` no escapa comodines SQL (`%`, `_`, `\`) y busca solo en `mision.codigo/titulo/descripcion`: `busqueda=%25` devuelve todas las `18` misiones completadas en lugar de buscar `%` literal, y `busqueda=Cuadrilla%20Aguas%20Lluvias` devuelve `total: 0` omitiendo `cuadrilla.nombre`, `patrulla_verificadora.nombre` e `incidente.codigo`. | Adoptar `normalizarQueryParams(searchParams)` y `sanitizarPatronBusquedaIlike` (integrados en `origin/develop`), ampliando `busqueda` a incidente y unidad ejecutora (y opcionalmente evaluador en historial). | **ABIERTO** |
| **BUG-H24-API-05** | **Media** | `src/app/api/misiones/route.ts` (líneas 72-84), `src/lib/openapi/index.ts` (líneas 1726-1743), `docs/api/misiones.md` (líneas 164-169) y `docs/qa/HU24_HISTORIAL_MISIONES_FINALIZADAS_CASOS_DE_PRUEBA.md` (línea 231) | 1) En `GET /api/misiones`, si la consulta incluye `patrullaId` o `cuadrillaId`, `verificarAlgunPermiso` permite permisos de terreno sin comprobar que la unidad pertenezca al usuario autenticado ni restringir `estado=COMPLETADA`, habilitando un bypass horizontal del permiso `misiones:leer` sobre el historial de otras unidades.<br>2) En `src/lib/openapi/index.ts` y `docs/api/misiones.md`, `GET /api/misiones/{id}` documenta la cabecera opcional `x-user-id` cuando `extraerUsuarioId` la rechaza en runtime (`HTTP 401` al enviar solo `X-User-Id`), y no registra `MisionDetalleCompleto` ni `MisionDetalleResponse` en `components.schemas`. Adicionalmente, el ejemplo `jq -r '.token'` del documento QA de la rama no coincide con la estructura real `.data.token` del login. | Restringir consultas históricas (`estado=COMPLETADA`) a `misiones:leer` y validar pertenencia de unidad si se conserva el filtro PWA por `patrullaId`/`cuadrillaId`; alinear `GET /api/misiones/{id}` en OpenAPI (`BearerAuth` exclusivo y schemas registrados, ya resuelto en `origin/develop`) y actualizar `docs/api/misiones.md`. | **ABIERTO** |

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **BUG-H24-API-01** | Desfase de 6 horas en límite inferior `fechaDesde` por casteo `::date AT TIME ZONE 'America/Santiago'` en PostgreSQL | Funcional / Fechas | Repositorio / BD | Crítica | PostgreSQL (`TimeZone = UTC`) con misión `MIS-ALFA-C3` cerrada el `2026-12-16T02:58:32.361Z` (`15-12-2026 23:58:32` hora Chile) | `GET /api/misiones?estado=COMPLETADA&fechaDesde=2026-12-16&fechaHasta=2026-12-16` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | No incluir `MIS-ALFA-C3` al consultar `2026-12-16`, ya que su cierre en `America/Santiago` ocurrió el `15-12-2026` (`total: 0`) | Retorna `HTTP 200` con `total: 1` (`MIS-ALFA-C3`) por evaluación SQL `2026-12-15 21:00:00+00` (`18:00:00` Chile); duplicada en `2026-12-15` y `2026-12-16` | **ABIERTO** | 17/12/2026 23:40 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| **BUG-H24-API-02** | Conflictos de fusión frente a `origin/develop` (`7` archivos) y regresión de filtro `fechaDesde`/`fechaHasta` en misiones activas | Integración / Regresión | Repositorio / Contrato | Alta | Rama `feature/h24-historial-misiones-informes` comparada contra `origin/develop` y `16` misiones `EN_CURSO` de dic-2026 en BD | `git merge-tree --write-tree HEAD origin/develop` y `GET /api/misiones?estado=EN_CURSO&fechaDesde=2026-12-01&fechaHasta=2026-12-31` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | Fusión sin conflictos preservando `creado_en` para misiones activas, `fecha_cierre` para historial H24 y campos `eventoAtp`/`prevencion`/`recuperacion` | `git merge-tree` reporta `7` conflictos; `GET /api/misiones?estado=EN_CURSO&fechaDesde=2026-12-01&fechaHasta=2026-12-31` devuelve `total: 0` (`data: []`) | **ABIERTO** | 17/12/2026 23:40 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| **BUG-H24-API-03** | Desempate no determinista en proyección de `evaluadorId`/`evaluadorNombre` (omite `version_reporte`) y en `ordenarPor=fechaCierre` | Concurrencia / Datos | Repositorio / BD | Alta | Misión `COMPLETADA` con reportes `v1` (`EVALUACION_PRIORIDAD`, UUID `ffff...`) y `v2` (`VERIFICACION_CIERRE`, UUID `1111...`) en igual `creado_en` dentro de transacción `ROLLBACK` | Ejecución de `listarMisionesPaginadoRepo` con `busqueda=MIS-QA-TIE-01` en transacción controlada PostgreSQL | Seleccionar al evaluador del informe de mayor versión (`v2`: `Carlos Morales Delegado`) y desempatar `fechaCierre` por `(creado_en DESC, id DESC)` | Seleccionó erróneamente al evaluador de `v1` (`Encargado de Operaciones`) al desempatar únicamente por `rt_eval.id DESC` | **ABIERTO** | 17/12/2026 23:41 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| **BUG-H24-API-04** | Rechazo HTTP `400` ante query params vacíos y falta de sanitización SQL / alcance extendido en `busqueda` | Robustez / Seguridad | API / Repositorio | Media | Servidor activo con `18` misiones `COMPLETADA` (incluyendo `MIS-ALFA-C1` de `Cuadrilla Aguas Lluvias Alfa`) | `GET /api/misiones?estado=COMPLETADA&fechaDesde=&fechaHasta=&delegacionId=&tipoMision=&prioridad=&busqueda=`, `busqueda=%25` y `busqueda=Cuadrilla%20Aguas%20Lluvias` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | Ignorar parámetros vacíos (`HTTP 200`), escapar `%` literal (`total: 0`) y encontrar coincidencias por unidad ejecutora (`MIS-ALFA-C1`) | Query params vacíos retornan `HTTP 400` (`5` errores Zod); `busqueda=%25` devuelve todas las `18` misiones; `busqueda=Cuadrilla Aguas Lluvias` devuelve `total: 0` | **ABIERTO** | 17/12/2026 23:39 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| **BUG-H24-API-05** | Bypass horizontal RBAC en `GET /api/misiones` por `patrullaId`/`cuadrillaId` y desincronización OpenAPI/docs en `GET /api/misiones/{id}` | Seguridad / Contrato | API / OpenAPI | Media | Usuario terreno sin `misiones:leer` o cliente consumiendo `GET /openapi.json` y `GET /api/misiones/{id}` con `X-User-Id` | Inspección de `src/app/api/misiones/route.ts`, `GET /openapi.json` y `GET /api/misiones/d1000000-...-0004` [Header: `x-user-id: 00000000-...-0003`] | Bloquear acceso a historial ajeno vía `patrullaId`/`cuadrillaId` sin pertenencia y mantener contrato OpenAPI exclusivo `BearerAuth` con `MisionDetalleCompleto` registrado | `esConsultaUnidadTerreno` no valida pertenencia de unidad ni excluye historial; OpenAPI expone header `x-user-id` que en runtime retorna `HTTP 401` y omite schemas de detalle | **ABIERTO** | 17/12/2026 23:41 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| **CP-H24-API-01** | Rechazo por ausencia de autenticación Bearer JWT en `GET /api/misiones?estado=COMPLETADA` | Seguridad / Auth | API / Route | Crítica | Servidor `sgrai-api` activo en `127.0.0.1:3099` | `GET /api/misiones?estado=COMPLETADA` sin cabecera `Authorization` | Respuesta `HTTP 401 Unauthorized` solicitando token Bearer | `HTTP 401` con `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}` | **APROBADO** | 17/12/2026 23:39 | - | feat(misiones): exigir permiso misiones:leer con compatibilidad de terreno |
| **CP-H24-API-02** | Bloqueo RBAC `403 Forbidden` en `GET /api/misiones?estado=COMPLETADA` para roles sin `misiones:leer` (`CA-6`) | Seguridad / RBAC | API / AuthService | Crítica | Usuarios activos `CALL_CENTER`, `BRIGADISTA` y `ASISTENTE_SOCIAL` sin permiso `misiones:leer` | `GET /api/misiones?estado=COMPLETADA&limit=2` con tokens de `callcenter@valdivia.cl`, `brigadista1@valdivia.cl` y `asistente.social@valdivia.cl` | Respuesta `HTTP 403 Forbidden` indicando permiso requerido `misiones:leer` | Los 3 roles retornan `HTTP 403` con `{"message":"No cuenta con el permiso requerido: misiones:leer"}` | **APROBADO** | 17/12/2026 23:39 | - | feat(misiones): exigir permiso misiones:leer con compatibilidad de terreno |
| **CP-H24-API-03** | Acceso autorizado al historial `COMPLETADA` para perfiles con permiso `misiones:leer` (`CA-1`, `CA-6`) | Seguridad / RBAC | API / Route | Crítica | Usuarios `encargado@valdivia.cl`, `supervisor@valdivia.cl` y `admin@valdivia.cl` con `misiones:leer` | `GET /api/misiones?estado=COMPLETADA&limit=2` [Headers: `Authorization: Bearer <JWT>`] | Respuesta `HTTP 200 OK` filtrando exclusivamente misiones en estado `COMPLETADA` | Los 3 perfiles retornan `HTTP 200 OK` con `meta.total: 18` y todos los ítems en `estado: "COMPLETADA"` | **APROBADO** | 17/12/2026 23:39 | - | feat(misiones): exigir permiso misiones:leer con compatibilidad de terreno |
| **CP-H24-API-04** | Proyección de columnas del historial en tabla del Centro de Mando (`CA-2`) | Funcional / Contrato | API / Service | Crítica | Misiones completadas de verificación y cuadrilla con incidente, unidad, fechas y evaluador en BD | `GET /api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=desc&page=2&limit=2` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | Cada ítem expone `codigo`, `tipoMision`, `incidenteCodigo`, `cuadrillaNombre`/`patrullaNombre`, `fechaInicio`, `fechaCierre`, `evaluadorId` y `evaluadorNombre` | `HTTP 200 OK`: `MIS-ALFA-V4` incluye `patrullaNombre: "Patrulla Rápida Niebla-Costa"`, `incidenteCodigo: "INC-ALFA-04"`, `evaluadorNombre: "Matías Alarcón"`, `fechaInicio` y `fechaCierre` ISO 8601 | **APROBADO** | 17/12/2026 23:43 | - | feat(misiones): ampliar listado con evaluador y filtros de cierre H24 |
| **CP-H24-API-05** | Paginación estándar H34 sobre el historial de misiones finalizadas | Funcional / Contrato | API / Service | Alta | `18` misiones en estado `COMPLETADA` en PostgreSQL | `GET /api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=desc&page=2&limit=2` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | `meta` con `total: 18`, `page: 2`, `limit: 2`, `totalPages: 9`, `hasNext: true`, `hasPrev: true` y `2` registros | `HTTP 200 OK` con `data.length === 2` y objeto `meta` exacto (`total: 18, page: 2, limit: 2, totalPages: 9, hasNext: true, hasPrev: true`) | **APROBADO** | 17/12/2026 23:43 | - | feat(misiones): ampliar listado con evaluador y filtros de cierre H24 |
| **CP-H24-API-06** | Filtrado por rango `fechaDesde` / `fechaHasta` dentro de límites de día en `America/Santiago` | Funcional / Fechas | API / Kysely | Alta | Misiones completadas en noviembre y 14-dic-2026 en PostgreSQL | `GET /api/misiones?estado=COMPLETADA&fechaDesde=2026-12-14&fechaHasta=2026-12-14` y `fechaHasta=2026-11-30` | Retornar exclusivamente las `7` misiones cerradas el 14-dic (`10:15Z..14:19Z`) y `2` cerradas hasta 30-nov (`MIS-ALFA-V6`, `MIS-2026-9003`) | `HTTP 200 OK` devolviendo exactamente las `7` misiones del 14-dic y las `2` de nov (`MIS-ALFA-V6`, `MIS-2026-9003`); borde de `fechaDesde` queda bajo `BUG-H24-API-01` | **APROBADO** | 17/12/2026 23:40 | - | feat(misiones): ampliar listado con evaluador y filtros de cierre H24 |
| **CP-H24-API-07** | Validación de rango de fechas invertido (`fechaDesde > fechaHasta`) | Validación / Límite | API / Schema | Media | Usuario `ENCARGADO` autenticado | `GET /api/misiones?estado=COMPLETADA&fechaDesde=2026-11-30&fechaHasta=2026-11-01` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | Respuesta `HTTP 400 Bad Request` indicando que `fechaDesde` no puede ser posterior a `fechaHasta` | `HTTP 400` con `errors: [{"campo":"fechaDesde","mensaje":"fechaDesde no puede ser posterior a fechaHasta."}]` | **APROBADO** | 17/12/2026 23:43 | - | feat(misiones): ampliar listado con evaluador y filtros de cierre H24 |
| **CP-H24-API-08** | Validación de rango mayor a 366 días y fecha de calendario inexistente | Validación / Límite | API / Schema | Media | Usuario `ENCARGADO` autenticado | `fechaDesde=2025-01-01&fechaHasta=2026-06-01` y `fechaDesde=2026-02-30` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | Respuesta `HTTP 400 Bad Request` para ambos casos | `HTTP 400`: `"El rango de fechas no puede superar los 366 días."` y `"fechaDesde no corresponde a una fecha de calendario válida."` | **APROBADO** | 17/12/2026 23:43 | - | feat(misiones): ampliar listado con evaluador y filtros de cierre H24 |
| **CP-H24-API-09** | Ordenamiento por fecha de cierre (`ordenarPor=fechaCierre`) en direcciones `desc` y `asc` con `NULLS LAST` | Funcional / Orden | API / Kysely | Alta | `14` misiones `COMPLETADA` con `fecha_cierre` y `4` con `fecha_cierre = NULL` en BD | `GET /api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=asc&page=1&limit=5` y `orden=desc&page=3&limit=5` | `asc` inicia con `MIS-2026-9003` (`2026-11-15T16:30:00.000Z`); `desc` ubica `fechaCierre: null` al final (`NULLS LAST`) | `HTTP 200 OK`: `asc` comienza en `2026-11-15T16:30:00.000Z` y `desc` coloca `MIS-2026-0005` (`null`) en página 3 al final | **APROBADO** | 17/12/2026 23:40 | - | feat(misiones): ampliar listado con evaluador y filtros de cierre H24 |
| **CP-H24-API-10** | Proyección íntegra de `reporte_terreno` y banderas de derivación social H25 en `GET /api/misiones/{id}` (`CA-3`, `CA-5`) | Funcional / Negocio | API / Service | Crítica | Misiones `COMPLETADA` `MIS-2026-0004` (`REPORTE_CUADRILLA`) y `MIS-ALFA-V1` (`requiereApoyoAdicional: true`, `personasAfectadas: 11`) en BD | `GET /api/misiones/d1000000-0000-4000-8000-000000000004` y `GET /api/misiones/46020000-0000-4000-8000-000000000001` [Header: `Authorization: Bearer <JWT_ENCARGADO>`] | Retornar `resumenTecnico`, `accionesRealizadas`, `personasAfectadas`, `danosEstimados`, `observaciones`, `estadoTerreno`, `requiereApoyoAdicional`, `requiereAsistenciaSocial` y `evaluador` | `HTTP 200 OK` en ambas misiones con informe íntegro (`requiereAsistenciaSocial: true`, `personasAfectadas: 4` y `11`, `requiereApoyoAdicional: true` en `MIS-ALFA-V1`, `horasHombre: 4.5` en `MIS-2026-0004`) | **APROBADO** | 17/12/2026 23:43 | - | feat(misiones): implementar esquemas Zod, repositorio y servicio para detalle de mision |
| **CP-H24-API-11** | Vinculación de `adjunto[]` en `reportesTerreno`, normalización de URL y despacho multimedia `/uploads/evidencia/[filename]` (`CA-4`) | Funcional / Evidencia | Servicio / Route | Alta | Suites `mision.service.test.ts` y `uploads/evidencia/[filename]/__tests__/route.test.ts` | Ejecución de `obtenerDetalleMisionService` con `adjuntos` en `reporte_terreno` y `GET /uploads/evidencia/[filename]` (`200` / `206` / path traversal `400`) | Normalizar `url` a `/uploads/evidencia/...` en `reportesTerreno[].adjuntos[]` y servir bytes con `Accept-Ranges: bytes` y `X-Content-Type-Options: nosniff` | Verificado en `mision.service.test.ts` (`10/10` pasando, normalizando `"uploads/evidencia/informe_final.jpg"` a `"/uploads/evidencia/informe_final.jpg"`) y `route.test.ts` (`4/4` pasando) | **APROBADO** | 17/12/2026 23:41 | - | fix(evidencia): resolver observaciones QA de HU-43 (BUG-H43-API-01..06) |
| **CP-H24-API-12** | Control RBAC, validación UUID y `404` en `GET /api/misiones/{id}` (`CA-6`) | Seguridad / Validación | API / Route | Crítica | Usuarios `CALL_CENTER`, `BRIGADISTA`, `ASISTENTE_SOCIAL`, `ENCARGADO`, `SUPERVISOR` y `ADMIN` | `GET /api/misiones/{id}` sin token, con tokens restringidos, con `id="no-es-uuid"` y con UUID inexistente `99999999-...` | `401` anónimo, `403` sin `misiones:leer`, `400` UUID inválido, `404` inexistente y `200` en perfiles autorizados | `401` sin token; `403` en `CALL_CENTER`/`BRIGADISTA`/`ASISTENTE_SOCIAL`; `400` con detalle `id`; `404` inexistente; `200` en `SUPERVISOR`/`ENCARGADO`/`ADMIN` | **APROBADO** | 17/12/2026 23:41 | - | feat(api): implementar route handler GET /api/misiones/[id] y registro en openapi |
| **CP-H24-API-13** | Validación de contrato OpenAPI en `GET /api/misiones` y conformidad Zod sobre `18` misiones reales | Contrato / OpenAPI | API / OpenAPI | Alta | Servidor activo exponiendo `GET /openapi.json` y `18` misiones `COMPLETADA` en PostgreSQL | Inspección de `GET /openapi.json` (`paths["/api/misiones"].get`) y validación masiva con `ListarMisionesResponseSchema` y `MisionDetalleResponseSchema` | Parámetros `fechaDesde`, `fechaHasta`, `ordenarPor=fechaCierre`, respuesta `403` y campos `evaluadorId`/`evaluadorNombre` en `MisionItem`; `100%` respuestas válidas | Parámetros, `403` y propiedades `evaluador*` presentes en OpenAPI; `18/18` misiones reales pasaron validación Zod (`safeParse.success === true`) | **APROBADO** | 17/12/2026 23:40 | - | docs(misiones): documentar historial H24 e informes de terreno |
| **CP-H24-API-14** | Estabilidad de compilación TypeScript, ESLint y batería completa Vitest | Regresión / Build | Cross-Module | Alta | Rama `feature/h24-historial-misiones-informes` limpia | `npx next typegen && npx tsc --noEmit && npm run lint && npm test` | Compilación `tsc`, análisis `eslint` y totalidad de suites Vitest en verde (`0` errores) | `next typegen` y `tsc --noEmit` exit `0`; `eslint` exit `0`; `npm test` aprueba `186/186` archivos (`1699/1699` pruebas en `12.99s`) | **APROBADO** | 17/12/2026 23:38 | - | docs(misiones): documentar historial H24 e informes de terreno |

---

## 4. Exportación Tabulada (TSV) para Hoja de Control

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H24-API-01	Desfase de 6 horas en límite inferior fechaDesde por casteo ::date AT TIME ZONE 'America/Santiago' en PostgreSQL	Funcional / Fechas	Repositorio / BD	Crítica	PostgreSQL (TimeZone = UTC) con misión MIS-ALFA-C3 cerrada el 2026-12-16T02:58:32.361Z (15-12-2026 23:58:32 hora Chile)	GET /api/misiones?estado=COMPLETADA&fechaDesde=2026-12-16&fechaHasta=2026-12-16 [Header: Authorization: Bearer <JWT_ENCARGADO>]	No incluir MIS-ALFA-C3 al consultar 2026-12-16, ya que su cierre en America/Santiago ocurrió el 15-12-2026 (total: 0)	Retorna HTTP 200 con total: 1 (MIS-ALFA-C3) por evaluación SQL 2026-12-15 21:00:00+00 (18:00:00 Chile); duplicada en 2026-12-15 y 2026-12-16	ABIERTO	17/12/2026 23:40	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H24-API-02	Conflictos de fusión frente a origin/develop (7 archivos) y regresión de filtro fechaDesde/fechaHasta en misiones activas	Integración / Regresión	Repositorio / Contrato	Alta	Rama feature/h24-historial-misiones-informes comparada contra origin/develop y 16 misiones EN_CURSO de dic-2026 en BD	git merge-tree --write-tree HEAD origin/develop y GET /api/misiones?estado=EN_CURSO&fechaDesde=2026-12-01&fechaHasta=2026-12-31 [Header: Authorization: Bearer <JWT_ENCARGADO>]	Fusión sin conflictos preservando creado_en para misiones activas, fecha_cierre para historial H24 y campos eventoAtp/prevencion/recuperacion	git merge-tree reporta 7 conflictos; GET /api/misiones?estado=EN_CURSO&fechaDesde=2026-12-01&fechaHasta=2026-12-31 devuelve total: 0 (data: [])	ABIERTO	17/12/2026 23:40	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H24-API-03	Desempate no determinista en proyección de evaluadorId/evaluadorNombre (omite version_reporte) y en ordenarPor=fechaCierre	Concurrencia / Datos	Repositorio / BD	Alta	Misión COMPLETADA con reportes v1 (EVALUACION_PRIORIDAD, UUID ffff...) y v2 (VERIFICACION_CIERRE, UUID 1111...) en igual creado_en dentro de transacción ROLLBACK	Ejecución de listarMisionesPaginadoRepo con busqueda=MIS-QA-TIE-01 en transacción controlada PostgreSQL	Seleccionar al evaluador del informe de mayor versión (v2: Carlos Morales Delegado) y desempatar fechaCierre por (creado_en DESC, id DESC)	Seleccionó erróneamente al evaluador de v1 (Encargado de Operaciones) al desempatar únicamente por rt_eval.id DESC	ABIERTO	17/12/2026 23:41	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H24-API-04	Rechazo HTTP 400 ante query params vacíos y falta de sanitización SQL / alcance extendido en busqueda	Robustez / Seguridad	API / Repositorio	Media	Servidor activo con 18 misiones COMPLETADA (incluyendo MIS-ALFA-C1 de Cuadrilla Aguas Lluvias Alfa)	GET /api/misiones?estado=COMPLETADA&fechaDesde=&fechaHasta=&delegacionId=&tipoMision=&prioridad=&busqueda=, busqueda=%25 y busqueda=Cuadrilla%20Aguas%20Lluvias [Header: Authorization: Bearer <JWT_ENCARGADO>]	Ignorar parámetros vacíos (HTTP 200), escapar % literal (total: 0) y encontrar coincidencias por unidad ejecutora (MIS-ALFA-C1)	Query params vacíos retornan HTTP 400 (5 errores Zod); busqueda=%25 devuelve todas las 18 misiones; busqueda=Cuadrilla Aguas Lluvias devuelve total: 0	ABIERTO	17/12/2026 23:39	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H24-API-05	Bypass horizontal RBAC en GET /api/misiones por patrullaId/cuadrillaId y desincronización OpenAPI/docs en GET /api/misiones/{id}	Seguridad / Contrato	API / OpenAPI	Media	Usuario terreno sin misiones:leer o cliente consumiendo GET /openapi.json y GET /api/misiones/{id} con X-User-Id	Inspección de src/app/api/misiones/route.ts, GET /openapi.json y GET /api/misiones/d1000000-...-0004 [Header: x-user-id: 00000000-...-0003]	Bloquear acceso a historial ajeno vía patrullaId/cuadrillaId sin pertenencia y mantener contrato OpenAPI exclusivo BearerAuth con MisionDetalleCompleto registrado	esConsultaUnidadTerreno no valida pertenencia de unidad ni excluye historial; OpenAPI expone header x-user-id que en runtime retorna HTTP 401 y omite schemas de detalle	ABIERTO	17/12/2026 23:41	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H24-API-01	Rechazo por ausencia de autenticación Bearer JWT en GET /api/misiones?estado=COMPLETADA	Seguridad / Auth	API / Route	Crítica	Servidor sgrai-api activo en 127.0.0.1:3099	GET /api/misiones?estado=COMPLETADA sin cabecera Authorization	Respuesta HTTP 401 Unauthorized solicitando token Bearer	HTTP 401 con {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}	APROBADO	17/12/2026 23:39	-	feat(misiones): exigir permiso misiones:leer con compatibilidad de terreno
CP-H24-API-02	Bloqueo RBAC 403 Forbidden en GET /api/misiones?estado=COMPLETADA para roles sin misiones:leer (CA-6)	Seguridad / RBAC	API / AuthService	Crítica	Usuarios activos CALL_CENTER, BRIGADISTA y ASISTENTE_SOCIAL sin permiso misiones:leer	GET /api/misiones?estado=COMPLETADA&limit=2 con tokens de callcenter@valdivia.cl, brigadista1@valdivia.cl y asistente.social@valdivia.cl	Respuesta HTTP 403 Forbidden indicando permiso requerido misiones:leer	Los 3 roles retornan HTTP 403 con {"message":"No cuenta con el permiso requerido: misiones:leer"}	APROBADO	17/12/2026 23:39	-	feat(misiones): exigir permiso misiones:leer con compatibilidad de terreno
CP-H24-API-03	Acceso autorizado al historial COMPLETADA para perfiles con permiso misiones:leer (CA-1, CA-6)	Seguridad / RBAC	API / Route	Crítica	Usuarios encargado@valdivia.cl, supervisor@valdivia.cl y admin@valdivia.cl con misiones:leer	GET /api/misiones?estado=COMPLETADA&limit=2 [Headers: Authorization: Bearer <JWT>]	Respuesta HTTP 200 OK filtrando exclusivamente misiones en estado COMPLETADA	Los 3 perfiles retornan HTTP 200 OK con meta.total: 18 y todos los ítems en estado: "COMPLETADA"	APROBADO	17/12/2026 23:39	-	feat(misiones): exigir permiso misiones:leer con compatibilidad de terreno
CP-H24-API-04	Proyección de columnas del historial en tabla del Centro de Mando (CA-2)	Funcional / Contrato	API / Service	Crítica	Misiones completadas de verificación y cuadrilla con incidente, unidad, fechas y evaluador en BD	GET /api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=desc&page=2&limit=2 [Header: Authorization: Bearer <JWT_ENCARGADO>]	Cada ítem expone codigo, tipoMision, incidenteCodigo, cuadrillaNombre/patrullaNombre, fechaInicio, fechaCierre, evaluadorId y evaluadorNombre	HTTP 200 OK: MIS-ALFA-V4 incluye patrullaNombre: "Patrulla Rápida Niebla-Costa", incidenteCodigo: "INC-ALFA-04", evaluadorNombre: "Matías Alarcón", fechaInicio y fechaCierre ISO 8601	APROBADO	17/12/2026 23:43	-	feat(misiones): ampliar listado con evaluador y filtros de cierre H24
CP-H24-API-05	Paginación estándar H34 sobre el historial de misiones finalizadas	Funcional / Contrato	API / Service	Alta	18 misiones en estado COMPLETADA en PostgreSQL	GET /api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=desc&page=2&limit=2 [Header: Authorization: Bearer <JWT_ENCARGADO>]	meta con total: 18, page: 2, limit: 2, totalPages: 9, hasNext: true, hasPrev: true y 2 registros	HTTP 200 OK con data.length === 2 y objeto meta exacto (total: 18, page: 2, limit: 2, totalPages: 9, hasNext: true, hasPrev: true)	APROBADO	17/12/2026 23:43	-	feat(misiones): ampliar listado con evaluador y filtros de cierre H24
CP-H24-API-06	Filtrado por rango fechaDesde / fechaHasta dentro de límites de día en America/Santiago	Funcional / Fechas	API / Kysely	Alta	Misiones completadas en noviembre y 14-dic-2026 en PostgreSQL	GET /api/misiones?estado=COMPLETADA&fechaDesde=2026-12-14&fechaHasta=2026-12-14 y fechaHasta=2026-11-30	Retornar exclusivamente las 7 misiones cerradas el 14-dic (10:15Z..14:19Z) y 2 cerradas hasta 30-nov (MIS-ALFA-V6, MIS-2026-9003)	HTTP 200 OK devolviendo exactamente las 7 misiones del 14-dic y las 2 de nov (MIS-ALFA-V6, MIS-2026-9003); borde de fechaDesde queda bajo BUG-H24-API-01	APROBADO	17/12/2026 23:40	-	feat(misiones): ampliar listado con evaluador y filtros de cierre H24
CP-H24-API-07	Validación de rango de fechas invertido (fechaDesde > fechaHasta)	Validación / Límite	API / Schema	Media	Usuario ENCARGADO autenticado	GET /api/misiones?estado=COMPLETADA&fechaDesde=2026-11-30&fechaHasta=2026-11-01 [Header: Authorization: Bearer <JWT_ENCARGADO>]	Respuesta HTTP 400 Bad Request indicando que fechaDesde no puede ser posterior a fechaHasta	HTTP 400 con errors: [{"campo":"fechaDesde","mensaje":"fechaDesde no puede ser posterior a fechaHasta."}]	APROBADO	17/12/2026 23:43	-	feat(misiones): ampliar listado con evaluador y filtros de cierre H24
CP-H24-API-08	Validación de rango mayor a 366 días y fecha de calendario inexistente	Validación / Límite	API / Schema	Media	Usuario ENCARGADO autenticado	fechaDesde=2025-01-01&fechaHasta=2026-06-01 y fechaDesde=2026-02-30 [Header: Authorization: Bearer <JWT_ENCARGADO>]	Respuesta HTTP 400 Bad Request para ambos casos	HTTP 400: "El rango de fechas no puede superar los 366 días." y "fechaDesde no corresponde a una fecha de calendario válida."	APROBADO	17/12/2026 23:43	-	feat(misiones): ampliar listado con evaluador y filtros de cierre H24
CP-H24-API-09	Ordenamiento por fecha de cierre (ordenarPor=fechaCierre) en direcciones desc y asc con NULLS LAST	Funcional / Orden	API / Kysely	Alta	14 misiones COMPLETADA con fecha_cierre y 4 con fecha_cierre = NULL en BD	GET /api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=asc&page=1&limit=5 y orden=desc&page=3&limit=5	asc inicia con MIS-2026-9003 (2026-11-15T16:30:00.000Z); desc ubica fechaCierre: null al final (NULLS LAST)	HTTP 200 OK: asc comienza en 2026-11-15T16:30:00.000Z y desc coloca MIS-2026-0005 (null) en página 3 al final	APROBADO	17/12/2026 23:40	-	feat(misiones): ampliar listado con evaluador y filtros de cierre H24
CP-H24-API-10	Proyección íntegra de reporte_terreno y banderas de derivación social H25 en GET /api/misiones/{id} (CA-3, CA-5)	Funcional / Negocio	API / Service	Crítica	Misiones COMPLETADA MIS-2026-0004 (REPORTE_CUADRILLA) y MIS-ALFA-V1 (requiereApoyoAdicional: true, personasAfectadas: 11) en BD	GET /api/misiones/d1000000-0000-4000-8000-000000000004 y GET /api/misiones/46020000-0000-4000-8000-000000000001 [Header: Authorization: Bearer <JWT_ENCARGADO>]	Retornar resumenTecnico, accionesRealizadas, personasAfectadas, danosEstimados, observaciones, estadoTerreno, requiereApoyoAdicional, requiereAsistenciaSocial y evaluador	HTTP 200 OK en ambas misiones con informe íntegro (requiereAsistenciaSocial: true, personasAfectadas: 4 y 11, requiereApoyoAdicional: true en MIS-ALFA-V1, horasHombre: 4.5 en MIS-2026-0004)	APROBADO	17/12/2026 23:43	-	feat(misiones): implementar esquemas Zod, repositorio y servicio para detalle de mision
CP-H24-API-11	Vinculación de adjunto[] en reportesTerreno, normalización de URL y despacho multimedia /uploads/evidencia/[filename] (CA-4)	Funcional / Evidencia	Servicio / Route	Alta	Suites mision.service.test.ts y uploads/evidencia/[filename]/__tests__/route.test.ts	Ejecución de obtenerDetalleMisionService con adjuntos en reporte_terreno y GET /uploads/evidencia/[filename] (200 / 206 / path traversal 400)	Normalizar url a /uploads/evidencia/... en reportesTerreno[].adjuntos[] y servir bytes con Accept-Ranges: bytes y X-Content-Type-Options: nosniff	Verificado en mision.service.test.ts (10/10 pasando, normalizando "uploads/evidencia/informe_final.jpg" a "/uploads/evidencia/informe_final.jpg") y route.test.ts (4/4 pasando)	APROBADO	17/12/2026 23:41	-	fix(evidencia): resolver observaciones QA de HU-43 (BUG-H43-API-01..06)
CP-H24-API-12	Control RBAC, validación UUID y 404 en GET /api/misiones/{id} (CA-6)	Seguridad / Validación	API / Route	Crítica	Usuarios CALL_CENTER, BRIGADISTA, ASISTENTE_SOCIAL, ENCARGADO, SUPERVISOR y ADMIN	GET /api/misiones/{id} sin token, con tokens restringidos, con id="no-es-uuid" y con UUID inexistente 99999999-...	401 anónimo, 403 sin misiones:leer, 400 UUID inválido, 404 inexistente y 200 en perfiles autorizados	401 sin token; 403 en CALL_CENTER/BRIGADISTA/ASISTENTE_SOCIAL; 400 con detalle id; 404 inexistente; 200 en SUPERVISOR/ENCARGADO/ADMIN	APROBADO	17/12/2026 23:41	-	feat(api): implementar route handler GET /api/misiones/[id] y registro en openapi
CP-H24-API-13	Validación de contrato OpenAPI en GET /api/misiones y conformidad Zod sobre 18 misiones reales	Contrato / OpenAPI	API / OpenAPI	Alta	Servidor activo exponiendo GET /openapi.json y 18 misiones COMPLETADA en PostgreSQL	Inspección de GET /openapi.json (paths["/api/misiones"].get) y validación masiva con ListarMisionesResponseSchema y MisionDetalleResponseSchema	Parámetros fechaDesde, fechaHasta, ordenarPor=fechaCierre, respuesta 403 y campos evaluadorId/evaluadorNombre en MisionItem; 100% respuestas válidas	Parámetros, 403 y propiedades evaluador* presentes en OpenAPI; 18/18 misiones reales pasaron validación Zod (safeParse.success === true)	APROBADO	17/12/2026 23:40	-	docs(misiones): documentar historial H24 e informes de terreno
CP-H24-API-14	Estabilidad de compilación TypeScript, ESLint y batería completa Vitest	Regresión / Build	Cross-Module	Alta	Rama feature/h24-historial-misiones-informes limpia	npx next typegen && npx tsc --noEmit && npm run lint && npm test	Compilación tsc, análisis eslint y totalidad de suites Vitest en verde (0 errores)	next typegen y tsc --noEmit exit 0; eslint exit 0; npm test aprueba 186/186 archivos (1699/1699 pruebas en 12.99s)	APROBADO	17/12/2026 23:38	-	docs(misiones): documentar historial H24 e informes de terreno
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

# 4. Simulación de fusión Gitflow sin modificar el árbol de trabajo (BUG-H24-API-02)
git fetch --all --prune
git merge-tree --write-tree HEAD origin/develop
```

Resultados observados en la auditoría:
- `npx next typegen && npx tsc --noEmit`: `exit 0` (`Types generated successfully`, `0` errores).
- `npm run lint`: `exit 0` (`0` errores).
- `npm test`: `Test Files  186 passed (186)`, `Tests  1699 passed (1699)`, duración `12.99s`.
- Suites focalizadas (`7` archivos): `Test Files  7 passed (7)`, `Tests  51 passed (51)`, duración `1.28s`.
- `git merge-tree --write-tree HEAD origin/develop`: reporta **7 conflictos de fusión** (`docs/api/misiones.md`, `src/app/api/misiones/__tests__/route.test.ts`, `src/app/api/misiones/route.ts`, `src/lib/openapi/index.ts`, `src/modules/misiones/__tests__/mision-listado.repository.test.ts`, `src/modules/misiones/mision-listado.repository.ts`, `src/modules/misiones/mision-listado.schema.ts`).

---

### 5.2. Reproducción SQL en PostgreSQL 16 (`BUG-H24-API-01` y `BUG-H24-API-03`)

#### Verificación del tipo y desplazamiento horario en `fechaDesde` (`BUG-H24-API-01`)

```bash
docker exec grupo1_postgres psql -U sgrai -d sgrai -c "SHOW timezone;" \
  -c "SELECT pg_typeof('2026-12-15'::date AT TIME ZONE 'America/Santiago') AS tipo_desde,
             ('2026-12-15'::date AT TIME ZONE 'America/Santiago')::timestamptz AS utc_desde,
             (('2026-12-15'::date AT TIME ZONE 'America/Santiago')::timestamptz AT TIME ZONE 'America/Santiago') AS chile_desde,
             pg_typeof(('2026-12-15'::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago') AS tipo_hasta,
             (('2026-12-15'::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago') AS utc_hasta;"
```

Salida real observada:

```text
 TimeZone 
----------
 UTC
(1 row)

         tipo_desde          |       utc_desde        |     chile_desde     |        tipo_hasta        |       utc_hasta        
-----------------------------+------------------------+---------------------+--------------------------+------------------------
 timestamp without time zone | 2026-12-14 21:00:00+00 | 2026-12-14 18:00:00 | timestamp with time zone | 2026-12-16 03:00:00+00
(1 row)
```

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

# Call Center y Asistente Social sin misiones:leer -> 403
curl -s -i "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&limit=2" \
  -H "Authorization: Bearer $TOKEN_CALL_CENTER"

curl -s -i "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&limit=2" \
  -H "Authorization: Bearer $TOKEN_ASISTENTE"
```

Respuestas reales obtenidas:

```json
// 401 Unauthorized
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}

// 403 Forbidden (CALL_CENTER y ASISTENTE_SOCIAL)
{"message":"No cuenta con el permiso requerido: misiones:leer"}
```

#### `CP-H24-API-04` & `CP-H24-API-05`: Historial Paginado `COMPLETADA` ordenado por `fechaCierre`

```bash
curl -s -i "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=desc&page=2&limit=2" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO"
```

Respuesta real obtenida (`HTTP 200 OK`):

```json
{
  "message": "Listado de misiones obtenido exitosamente",
  "data": [
    {
      "id": "46020000-0000-4000-8000-000000000007",
      "codigo": "MIS-ALFA-V4",
      "titulo": "Verificación: Anegamiento de calzada y acceso domiciliario - INC-ALFA-04",
      "descripcion": "Verificación en terreno INC-ALFA-04",
      "tipoMision": "VERIFICACION",
      "estado": "COMPLETADA",
      "prioridad": "MEDIA",
      "justificacionRechazo": null,
      "incidenteId": "46010000-0000-4000-8000-000000000004",
      "incidenteCodigo": "INC-ALFA-04",
      "incidenteTipoAfectacion": "Anegamiento de calzada y acceso domiciliario",
      "cuadrillaId": null,
      "cuadrillaNombre": null,
      "patrullaId": "f1000000-0000-4000-8000-000000000030",
      "patrullaNombre": "Patrulla Rápida Niebla-Costa",
      "delegacionId": "30000000-0000-4000-8000-000000000003",
      "delegacionNombre": "Delegación Municipal Costa",
      "fechaInicio": "2026-12-15T14:30:00.000Z",
      "fechaCierre": "2026-12-15T14:30:00.000Z",
      "evaluadorId": "d1000000-0000-4000-8000-000000000003",
      "evaluadorNombre": "Matías Alarcón",
      "creadoEn": "2026-12-15T14:30:00.000Z",
      "actualizadoEn": "2026-12-15T14:30:00.000Z"
    },
    {
      "id": "46020000-0000-4000-8000-000000000002",
      "codigo": "MIS-ALFA-C1",
      "titulo": "Achique de aguas Angachilla",
      "descripcion": "Despliegue motobomba INC-ALFA-01",
      "tipoMision": "ATENCION_CUADRILLA",
      "estado": "COMPLETADA",
      "prioridad": "ALTA",
      "justificacionRechazo": null,
      "incidenteId": "46010000-0000-4000-8000-000000000001",
      "incidenteCodigo": "INC-ALFA-01",
      "incidenteTipoAfectacion": "Anegamiento de viviendas",
      "cuadrillaId": "c1000000-0000-4000-8000-000000000001",
      "cuadrillaNombre": "Cuadrilla Aguas Lluvias Alfa",
      "patrullaId": null,
      "patrullaNombre": null,
      "delegacionId": "30000000-0000-4000-8000-000000000002",
      "delegacionNombre": "Delegación Municipal Sur",
      "fechaInicio": "2026-12-14T10:15:00.000Z",
      "fechaCierre": "2026-12-15T14:30:00.000Z",
      "evaluadorId": null,
      "evaluadorNombre": null,
      "creadoEn": "2026-12-14T10:15:00.000Z",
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

{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"fechaHasta","mensaje":"El rango de fechas no puede superar los 366 días."}]}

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

#### Evidencia cURL de Defectos Abiertos (`BUG-H24-API-01`, `BUG-H24-API-02`, `BUG-H24-API-04` y `BUG-H24-API-05`)

```bash
# BUG-H24-API-01: Misión cerrada el 15-12-2026 23:58:32 Chile aparece al filtrar 2026-12-16
curl -s "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&fechaDesde=2026-12-16&fechaHasta=2026-12-16" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO"
# Respuesta real: {"message":"Listado de misiones obtenido exitosamente","data":[{"id":"46020000-0000-4000-8000-000000000006","codigo":"MIS-ALFA-C3",...,"fechaCierre":"2026-12-16T02:58:32.361Z",...}],"meta":{"total":1,...}}

# BUG-H24-API-02: Misiones activas (EN_CURSO) con fechaDesde/fechaHasta devuelven total: 0
curl -s "http://127.0.0.1:3099/api/misiones?estado=EN_CURSO&fechaDesde=2026-12-01&fechaHasta=2026-12-31" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO"
# Respuesta real: {"message":"Listado de misiones obtenido exitosamente","data":[],"meta":{"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false}}

# BUG-H24-API-04: Parámetros vacíos -> HTTP 400 Bad Request
curl -s -i "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&fechaDesde=&fechaHasta=&delegacionId=&tipoMision=&prioridad=&busqueda=" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO"
# Respuesta real (HTTP 400): {"message":"Parámetros de consulta inválidos.","errors":[{"campo":"tipoMision",...},{"campo":"prioridad",...},{"campo":"delegacionId",...},{"campo":"fechaDesde",...},{"campo":"fechaHasta",...}]}

# BUG-H24-API-04: Comodín % sin sanitizar -> devuelve total: 18
curl -s "http://127.0.0.1:3099/api/misiones?estado=COMPLETADA&busqueda=%25" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO"

# BUG-H24-API-05: Cabecera X-User-Id declarada en OpenAPI para /api/misiones/{id} es rechazada con HTTP 401
curl -s -i "http://127.0.0.1:3099/api/misiones/d1000000-0000-4000-8000-000000000004" \
  -H "x-user-id: 00000000-0000-4000-8000-000000000003"
# Respuesta real (HTTP 401): {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio / Subtarea HU-24 | Cobertura Backend Observada | Casos y Defectos Asociados | Estado Actual |
|---|---|---|---|
| **CA-1 / Subtarea Backend:** Proveer listado `GET /api/misiones?estado=COMPLETADA` aplicando paginación estándar H34 y filtros por fecha de cierre. | Endpoint `GET /api/misiones` filtra `COMPLETADA`, aplica paginación H34 (`meta`) y `fechaDesde`/`fechaHasta` por `fecha_cierre`, pero presenta desfase de 6h en `fechaDesde`, rechazo ante query params vacíos y conflicto con `origin/develop`. | `CP-H24-API-03`, `CP-H24-API-05`, `CP-H24-API-06`, `CP-H24-API-07`, `CP-H24-API-08`, **`BUG-H24-API-01`**, **`BUG-H24-API-02`**, **`BUG-H24-API-04`** | **OBSERVADO (Defectos Abiertos)** |
| **CA-2:** La tabla debe mostrar Código, Tipo de misión, Incidente asociado, Unidad ejecutora, Fecha inicio, Fecha cierre y Funcionario evaluador. | `MisionItemSchema` proyecta los campos solicitados incluyendo `evaluadorId`/`evaluadorNombre`, pero la subconsulta omite `version_reporte DESC` en empates y `ordenarPor=fechaCierre` carece de desempate determinista. | `CP-H24-API-04`, `CP-H24-API-09`, **`BUG-H24-API-03`** | **OBSERVADO (Defecto Abierto)** |
| **CA-3 / Subtarea Backend:** Extender detalle para entregar informe técnico íntegro (`reporte_terreno`: resumen técnico, acciones realizadas, personas afectadas, daños estimados, observaciones, estado final del terreno). | `GET /api/misiones/{id}` retorna `reportesTerreno[]` completo con evaluador y todos los campos técnicos exigidos; el contrato OpenAPI requiere alinear schemas registrados y eliminar `x-user-id` tras merge con `origin/develop`. | `CP-H24-API-10`, **`BUG-H24-API-05`** | **CUMPLIDO (Con obs. OpenAPI)** |
| **CA-4:** Desplegar galería de archivos y fotos adjuntas (`adjunto`) vinculadas al reporte de terreno con visualizador previo. | `obtenerDetalleMisionService` entrega `reportesTerreno[].adjuntos[]` y `adjuntos[]` consolidados con URL normalizada `/uploads/evidencia/...`, respaldados por el endpoint `/uploads/evidencia/[filename]` (`200`/`206` Range). | `CP-H24-API-11` | **CUMPLIDO (Backend)** |
| **CA-5:** Alertar si el reporte indica `requiere_apoyo_adicional: true` o constata damnificados para derivación a asistencia social (H25). | `ReporteTerrenoDetalleSchema` expone `requiereApoyoAdicional`, `requiereAsistenciaSocial`, `detalleApoyoRequerido` y `personasAfectadas`, verificados en `MIS-2026-0004` y `MIS-ALFA-V1`. | `CP-H24-API-10` | **CUMPLIDO (Backend)** |
| **CA-6 / Subtarea RBAC:** Exigir permiso `misiones:leer` mediante `verificarPermiso(usuarioId, PERMISO_LEER_MISION)`. | Bloquea con `401` sin JWT y `403` a roles sin `misiones:leer`, pero habilita bypass horizontal cuando usuarios de terreno filtran por `patrullaId` o `cuadrillaId` ajenos. | `CP-H24-API-01`, `CP-H24-API-02`, `CP-H24-API-03`, `CP-H24-API-12`, **`BUG-H24-API-05`** | **OBSERVADO (Defecto Abierto)** |
| **Subtítulos OpenAPI y Docs (`/docs/api/misiones.md`, `README.md`):** Documentar respuesta ampliada y contrato OpenAPI. | Documentación de listado/detalle actualizada y `GET /api/misiones` en OpenAPI sincronizado; persiste desfase en `GET /api/misiones/{id}` (`x-user-id` y registro en `components.schemas`) y conflictos de fusión frente a `origin/develop`. | `CP-H24-API-13`, `CP-H24-API-14`, **`BUG-H24-API-02`**, **`BUG-H24-API-05`** | **OBSERVADO (Defectos Abiertos)** |

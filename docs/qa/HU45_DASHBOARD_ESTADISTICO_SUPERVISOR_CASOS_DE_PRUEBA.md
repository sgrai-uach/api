# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-45 — Dashboard Analítico y Estadístico de Gestión para Supervisor (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Reportería y Analítica (`sgrai-api` — `GET /api/dashboard/estadisticas`, `src/modules/reporteria-y-analitica/`, migración `095_supervisor_permisos_estadisticas.ts`).  
> **Historia de Usuario:** HU-45 (Issue #61) — *"Como Supervisor Quiero visualizar un dashboard analítico y estadístico de gestión para monitorear el uso de recursos y el comportamiento de incidentes comunales Para analizar el desempeño global de la respuesta a emergencias, identificar tendencias mensuales y evaluar el consumo de inventario municipal."*  
> **Desarrollador Asignado:** `zetastormy`  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 + TypeScript 5 + Kysely + PostgreSQL 16 + PostGIS 3.4 + Zod 4 + Redis 7 + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/h45-dashboard-estadistico-supervisor` (ramificada desde `develop` con integración posterior de `origin/feature/h51-filtros-homogeneos-supervisor`).  
> **Commits Evaluados (Conventional Commits):**
> * `feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)`
> * `docs(api): documentar módulo de reportería, consultas agregadas y permiso dashboard:estadisticas:leer (H45)`
> * `fix(geolocalizacion,reporteria): normalizar query params en posiciones y endurecer paridad H51 en dashboard/estadisticas (BUG-H51-WEB-08)`
> * `chore(git): integrar origin/develop y fixes QA de H48/H51 en H45`
>
> **Fecha de Auditoría:** 14/12/2026 (`12:48`–`12:55` CLT)  
> **Estado de Certificación:** 🔴 **RECHAZADO (5 Defectos Abiertos)**

---

## 1. Resumen Ejecutivo

### 1.1 Alcance y Frontera de la Auditoría

Se ejecutó la auditoría forense de código fuente, verificación de sincronización Gitflow frente a `origin/develop`, inspección de migraciones Kysely (`095` y secuencia de directorio), análisis estático (`next typegen`, `tsc --noEmit`, ESLint), ejecución completa de suites Vitest, análisis de planes de ejecución SQL (`EXPLAIN ANALYZE`) en PostgreSQL 16 y pruebas funcionales, RBAC, de límites y rendimiento en vivo sobre el servidor HTTP de `sgrai-api` en la rama `feature/h45-dashboard-estadistico-supervisor`.

En términos de arquitectura modular del sistema:
* El diseño visual de la ruta `/gestion/dashboard`, tarjetas de KPIs, gráficos responsivos con paleta institucional de Valdivia, barra superior de filtros, CSS Modules, estados de carga (`Skeleton`), renderizado de `EmptyState` y pruebas en Testing Library pertenecen al repositorio frontend **`sgrai-web`**.
* En **`sgrai-api`**, el alcance de HU-45 comprende la migración RBAC e índices analíticos (`095_supervisor_permisos_estadisticas.ts` — correlativo asignado en reemplazo de `028`, ya ocupado por `028_mision_hito_bitacora.ts`), la constante y validación del permiso `dashboard:estadisticas:leer`, el Route Handler `GET /api/dashboard/estadisticas`, los esquemas Zod estrictos (`DashboardEstadisticasQuerySchema` y contratos de respuesta), el repositorio de agregaciones Kysely sobre `recurso`, `incidente` y `mision`, la capa de cálculo estadístico, el registro en `GET /openapi.json` y la documentación técnica en `docs/api/` y `docs/database/README.md`.

### 1.2 Dictamen de Auditoría

La implementación base cubre satisfactoriamente el control de autenticación JWT (`401`), la restricción RBAC `dashboard:estadisticas:leer` (`200` para `SUPERVISOR`/`ADMIN`, `403` para los demás roles), los cálculos base de disponibilidad operativa e inventario `BAJO_STOCK`, la generación continua de meses bajo zona `America/Santiago`, la latencia muy por debajo de `500 ms` (`13.7 ms` a `63.4 ms` en vivo) y la exposición del contrato OpenAPI `3.0.0`.

No obstante, la inspección en profundidad y las pruebas en vivo contra datos reales de PostgreSQL 16 detectaron **5 defectos reales** (`BUG-H45-API-01` a `BUG-H45-API-05`) que impiden aprobar la rama para merge hacia `develop`:
1. **`BUG-H45-API-01` (Alta):** Colisión de prefijo numérico `089_*` en `src/lib/db/migrations/` (`089_evento_atp_lectura.ts` y `089_reporte_terreno_detalle_apoyo.ts`) y desfase de `5` commits detrás de `origin/develop` (donde dicha migración ya fue renumerada a `092` junto a correcciones de `build`, `auth` y `OpenAPI`).
2. **`BUG-H45-API-02` (Alta):** Duplicación de tipologías idénticas (`"Inundación"`, `"Anegamiento"`) en `incidentesMensuales[].porTipologia` y en `incidentesPorTipologia` cuando coexisten incidentes catalogados (`tipo_incidente_id`) e incidentes sin catálogo (`tipo_incidente_id IS NULL`) que usan `tipo_afectacion`.
3. **`BUG-H45-API-03` (Alta):** Evasión de la validación de rango temporal (`fechaDesde <= fechaHasta` y máximo `366` días) cuando se envía `fechaDesde` sin `fechaHasta`, generando respuestas `200 OK` con rangos invertidos, consultas multianuales sin límite y truncamiento a `24` meses en `generarMesesEnRango`.
4. **`BUG-H45-API-04` (Media):** Desalineación de filtros en el conteo de misiones (`obtenerConteoMisionesDashboardRepo`): ignora por completo el parámetro `estado` y omite `incidente.folio`, `incidente.tipo_afectacion`, `incidente.descripcion` e `incidente.direccion_texto` en `busqueda`.
5. **`BUG-H45-API-05` (Media):** Inclusión de misiones rechazadas (`mision.estado = 'RECHAZADA'`) en el cálculo de `tiempoPromedioRespuestaMin` e `incidentesConRespuesta` al filtrar únicamente `mision.estado != 'CANCELADA'`.

### 1.3 Métricas Consolidadas de Calidad

| Métrica de Calidad | Resultado Auditoría Inicial (14/12/2026) | Estado |
|---|:---:|---|
| **Total de Casos en Matriz Consolidada** | **19** (5 Defectos + 14 Casos Funcionales, Seguridad, Rendimiento, Contrato y Calidad) | Consolidado |
| **Casos Aprobados (`APROBADO`)** | **14** | Cumplido |
| **Defectos Abiertos (`ABIERTO`)** | **5** (`BUG-H45-API-01` a `BUG-H45-API-05`) | 🔴 Bloqueante de Merge |
| **Defectos Corregidos (`CORREGIDO`)** | **0** | Pendiente de corrección |
| **Tasa de Aprobación (% Pass)** | **73.7% (`14/19`)** | 🔴 **RECHAZADO** |
| **Suites Focalizadas HU-45 / OpenAPI (Vitest)** | **6 archivos / 24 pruebas (`24/24` en `1.19s`)** | Verde |
| **Suite Completa de Regresión (`npm test -- --run`)** | **194 archivos / 1755 pruebas (`1755/1755` en `13.77s`)** | Sin regresiones |
| **Chequeo Estático (`next typegen`, `tsc --noEmit`, `eslint`)** | **0 errores** | Limpio |
| **Rendimiento HTTP en Vivo (`GET /api/dashboard/estadisticas`)** | **`13.7 ms` – `63.4 ms`** (objetivo `< 500 ms`) | Cumplido |
| **Sincronización Gitflow (`origin/develop...HEAD`)** | **`5` commits detrás de `origin/develop`**, `0` conflictos en `merge-tree` | 🔴 Requiere actualización |

---

## 2. Registro Técnico de Defectos

### `BUG-H45-API-01`: Colisión de prefijo numérico en migraciones Kysely (`089_*` duplicado) y desincronización de `5` commits detrás de `origin/develop`
* **Severidad:** **ALTA** (Rompe la correlatividad única de migraciones Kysely, revierte `092` al ejecutar `db:migrate` y omite fixes integrados en `develop`).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/lib/db/migrations/089_evento_atp_lectura.ts`
  * `src/lib/db/migrations/089_reporte_terreno_detalle_apoyo.ts`
  * `src/lib/db/migrations/__tests__/089_reporte_terreno_detalle_apoyo.test.ts`
  * `package.json` y `src/lib/openapi/index.ts` (desfasados respecto a `origin/develop`)
* **Descripción y Causa Raíz:**
  El commit de integración `chore(git): integrar origin/develop y fixes QA de H48/H51 en H45` dejó la rama `5` commits detrás de `origin/develop` (`35d425f`, `377da18`, `e381381`, `4bb2a0d`, `b754a86`), reintroduciendo `089_reporte_terreno_detalle_apoyo.ts` en coexistencia con `089_evento_atp_lectura.ts`. En `origin/develop`, dicha migración ya fue renumerada a `092_reporte_terreno_detalle_apoyo.ts` y aplicada en la base de datos (`kysely_migration` contiene `092_reporte_terreno_detalle_apoyo`, mientras `093`, `094` y `095` no figuran registradas tras la reconciliación de `develop`). Al ejecutar `npm run db:migrate` en esta rama, `reconciliarMigracionesRenumeradas` renombraría `092` de regreso a `089`, manteniendo dos archivos bajo prefijo `089_`.
* **Evidencia Observada:**
  * `git rev-list --left-right --count origin/develop...HEAD` → `5 21`.
  * `ls src/lib/db/migrations/089*` → `089_evento_atp_lectura.ts` y `089_reporte_terreno_detalle_apoyo.ts`.
  * `SELECT name FROM kysely_migration WHERE name >= '089'` → contiene `089_evento_atp_lectura` y `092_reporte_terreno_detalle_apoyo`, sin `093`, `094` ni `095`.
* **Corrección Requerida:**
  Integrar `origin/develop` en `feature/h45-dashboard-estadistico-supervisor` manteniendo `092_reporte_terreno_detalle_apoyo.ts` (sin prefijo `089` duplicado), preservando `GET /api/dashboard/estadisticas` en `src/lib/openapi/index.ts` junto con las validaciones `BearerAuth` de `develop`, y ejecutar `npm run db:migrate` para registrar `093`, `094` y `095` en `kysely_migration`.

---

### `BUG-H45-API-02`: Duplicación de tipologías idénticas en `incidentesMensuales[].porTipologia` e `incidentesPorTipologia` cuando coexisten incidentes con `tipo_incidente_id` y `tipo_incidente_id IS NULL`
* **Severidad:** **ALTA** (Incumple CA-2 al fragmentar una misma tipología en múltiples barras/segmentos y duplicar nombres de categoría en el mismo mes).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/modules/reporteria-y-analitica/dashboard-estadisticas.repository.ts` (`obtenerIncidentesMensualesPorTipologiaRepo`, líneas 202–232)
  * `src/modules/reporteria-y-analitica/dashboard-estadisticas.service.ts` (`obtenerDashboardEstadisticasService`, líneas 146–172 y 210–232)
* **Descripción y Causa Raíz:**
  `obtenerIncidentesMensualesPorTipologiaRepo` agrupa por `[mesExpr, "tipo_incidente.id", tipologiaExpr]`, donde `tipologiaExpr` hace fallback a `incidente.tipo_afectacion` cuando `tipo_incidente_id` es `NULL`. En la base de datos real existen 5 incidentes con `tipo_incidente_id IS NULL` y `tipo_afectacion` coincidente con nombres del catálogo (`Inundación`, `Anegamiento`, `Caída de árbol`). Al agrupar por `tipo_incidente.id`, SQL emite dos filas distintas para el mismo mes y texto de tipología; luego, el servicio inserta ambas filas directamente en `mapaTipologiaPorMes` sin sumar por `tipologia` y utiliza `tipo_incidente_id ?? "NONE"` como clave en `mapaTipologiaGlobal`, propagando entradas duplicadas a `porTipologia` mensual y a `incidentesPorTipologia`.
* **Evidencia Observada:**
  `GET /api/dashboard/estadisticas?periodo=anio` retorna en `2026-09` (`Sep 2026`):
  `"porTipologia": [{"tipologia":"Anegamiento","cantidad":5},{"tipologia":"Inundación","cantidad":3},{"tipologia":"Inundación","cantidad":3},{"tipologia":"Anegamiento","cantidad":1},{"tipologia":"Caída de árbol","cantidad":1}]`
  Y en `incidentesPorTipologia` separa `"Inundación"` en `16` (`36.4%`, `tipoIncidenteId: "4000...-0001"`) + `3` (`6.8%`, `tipoIncidenteId: null`) en lugar de `19` (`43.2%`), y `"Anegamiento"` en `5` (`11.4%`) + `1` (`2.3%`) en lugar de `6` (`13.6%`).
* **Corrección Requerida:**
  Consolidar los conteos por nombre normalizado de tipología tanto en `mapaTipologiaPorMes` (un único elemento por `tipologia` en cada mes) como en `mapaTipologiaGlobal` (conservando el `tipoIncidenteId` no nulo cuando exista catálogo coincidente), y agregar cobertura unitaria en `dashboard-estadisticas.service.test.ts`.

---

### `BUG-H45-API-03`: Evasión de validación de rango temporal (`fechaDesde > fechaHasta`, límite `> 366` días y truncamiento a `24` meses) al omitir `fechaHasta`
* **Severidad:** **ALTA** (Vulneración de validación estricta Zod en CA-3/CA-5 y del límite de `366` días del estándar H51).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/modules/reporteria-y-analitica/dashboard-estadisticas.schema.ts` (`DashboardEstadisticasQuerySchema`, líneas 31–38)
  * `src/modules/reporteria-y-analitica/dashboard-estadisticas.utils.ts` (`resolverRangoTemporalDashboard`, líneas 88–122, y `generarMesesEnRango`, líneas 127–168)
* **Descripción y Causa Raíz:**
  `validarRangoFechasSupervisor` únicamente verifica `fechaDesde <= fechaHasta` y `diferenciaDias <= 366` cuando **ambos** parámetros están presentes en el query string. Cuando el cliente envía únicamente `fechaDesde` (sin `fechaHasta`), `DashboardEstadisticasQuerySchema.safeParse` aprueba la entrada y posteriormente `resolverRangoTemporalDashboard` asigna `fechaHasta = hoy` (`2026-12-14`) sin revalidar el rango efectivo:
  1. Si `fechaDesde > hoy` (ej. `2026-12-20`), responde `HTTP 200 OK` con `filtrosAplicados.fechaDesde: "2026-12-20"` y `fechaHasta: "2026-12-14"` (`fechaDesde > fechaHasta`).
  2. Si `hoy - fechaDesde > 366` días (ej. `2025-01-01`), responde `HTTP 200 OK` ejecutando una consulta de `712` días que evade el tope máximo de `366` días.
  3. Si el rango resultante supera `24` meses (ej. `fechaDesde=2024-01-01`), `generarMesesEnRango` corta el ciclo en `iteraciones < 24` (`2024-01`..`2025-12`) y el servicio añade los meses con datos (`2026-09`, `2026-11`, `2026-12`) omitiendo `2026-01`..`2026-08` y `2026-10` con etiquetas sin formato (`etiqueta: "2026-09"` en vez de `"Sep 2026"`).
* **Corrección Requerida:**
  En `DashboardEstadisticasQuerySchema` (o en la resolución previa a la consulta), validar el rango efectivo considerando `hoy` en `America/Santiago` cuando falte `fechaHasta` (y cuando falte `fechaDesde` si aplica), rechazando con `HTTP 400 Bad Request` si `fechaDesde > fechaHasta` efectivo o si supera `366` días.

---

### `BUG-H45-API-04`: Desalineación de filtros (`estado` ignorado y `busqueda` incompleta) en el cálculo de `misionesTotales` y `misionesCompletadas`
* **Severidad:** **MEDIA** (Inconsistencia de métricas entre KPIs de incidentes y KPIs de misiones al aplicar filtros).
* **Estado:** 🔴 **ABIERTO**
* **Archivo Afectado:** `src/modules/reporteria-y-analitica/dashboard-estadisticas.repository.ts` (`obtenerConteoMisionesDashboardRepo`, líneas 327–390)
* **Descripción y Causa Raíz:**
  1. `obtenerConteoMisionesDashboardRepo` no aplica ningún filtro cuando `filtros.estado` está definido: al consultar `GET /api/dashboard/estadisticas?estado=REPORTADO&delegacionId=30000000-0000-4000-8000-000000000004`, el sistema retorna `totalIncidentes: 0` pero `misionesTotales: 1`; al filtrar `?estado=RESUELTO`, `totalIncidentes` baja a `5` mientras `misionesTotales` permanece en `16` y `misionesCompletadas` en `7`.
  2. La cláusula `busqueda` de `obtenerConteoMisionesDashboardRepo` solo evalúa `mision.codigo`, `mision.titulo`, `mision.descripcion` e `incidente.codigo`, omitiendo `incidente.folio`, `incidente.tipo_afectacion`, `incidente.descripcion` e `incidente.direccion_texto` (que sí filtra `aplicarFiltrosComunesIncidente`) así como nombres de cuadrilla, patrulla, prevención, recuperación y evento ATP incluidos en el estándar H51 (`mision-listado.repository.ts`). Al buscar `busqueda=FOL-H41-0001`, el incidente `INC-H41-QA-001` retorna `totalIncidentes: 1`, pero `misionesTotales: 0` pese a tener `2` misiones vinculadas (`MIS-H41-QA-001` y `MIS-H41-QA-002`).
* **Corrección Requerida:**
  Cuando `filtros.estado` esté presente, restringir `obtenerConteoMisionesDashboardRepo` mediante `query.where("incidente.estado", "=", filtros.estado)`; y ampliar los campos `ILIKE` de `busqueda` en misiones para cubrir al menos `incidente.folio`, `incidente.tipo_afectacion`, `incidente.descripcion`, `incidente.direccion_texto`, `cuadrilla.nombre`, `patrulla_verificadora.nombre`, `evento_prevencion.nombre` y `recuperacion.nombre`.

---

### `BUG-H45-API-05`: Inclusión de misiones rechazadas (`mision.estado = 'RECHAZADA'`) en el cálculo de `tiempoPromedioRespuestaMin`
* **Severidad:** **MEDIA** (Distorsión operativa ICS del indicador de tiempo de respuesta cuando una unidad rechaza una asignación).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/modules/reporteria-y-analitica/dashboard-estadisticas.repository.ts` (`obtenerTiemposPorDelegacionRepo`, líneas 240–244)
  * `docs/api/reporteria-y-analitica.md` (sección 2, regla 4)
* **Descripción y Causa Raíz:**
  La unión hacia `mision` en `obtenerTiemposPorDelegacionRepo` excluye únicamente `mision.estado != 'CANCELADA'`, manteniendo las misiones en estado `'RECHAZADA'`. De acuerdo con el flujo ICS (HU-41 / HU-69), una misión rechazada nunca inicia desplazamiento (`fecha_inicio = NULL`), setea `fecha_cierre` y devuelve el incidente al tablero a la espera de reasignación. Sin embargo, `MIN(COALESCE(mision.fecha_inicio, mision.creado_en))` contabiliza la marca de creación de la misión rechazada como si fuese una respuesta efectiva al incidente (validado mediante simulación transaccional `ROLLBACK` en PostgreSQL: incidente `REPORTADO` con una única misión `RECHAZADA` calculó `15.0 min` de respuesta).
* **Corrección Requerida:**
  Excluir también `'RECHAZADA'` en el `leftJoin` de `obtenerTiemposPorDelegacionRepo` (`.on("mision.estado", "not in", ["CANCELADA", "RECHAZADA"])`), actualizar la regla documental en `docs/api/reporteria-y-analitica.md` y cubrir el caso mediante prueba unitaria en `dashboard-estadisticas.repository.test.ts`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H45-API-01` | Colisión de prefijo `089_*` en migraciones Kysely y desfase frente a `origin/develop` | Integración / BD / Git | Base de Datos / SCM | Alta | Rama `feature/h45-dashboard-estadistico-supervisor` y PostgreSQL 16 con `kysely_migration` | `ls src/lib/db/migrations/089*`, `git rev-list --left-right --count origin/develop...HEAD` y consulta a `kysely_migration` | `0` prefijos duplicados en `migrations/`, `0` commits detrás de `origin/develop` y `095` registrada en `kysely_migration` | Existen 2 archivos `089_*` (`089_evento_atp_lectura.ts` y `089_reporte_terreno_detalle_apoyo.ts`), rama `5` commits detrás de `origin/develop` y `095` ausente de `kysely_migration` | ABIERTO | 14/12/2026 12:48 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H45-API-02` | Duplicación de tipologías idénticas en `porTipologia` mensual e `incidentesPorTipologia` por registros sin `tipo_incidente_id` | Funcional / Agregación | Repositorio / Servicio | Alta | Incidentes con `tipo_incidente_id` y 5 incidentes con `tipo_incidente_id IS NULL` (`tipo_afectacion = Inundación / Anegamiento`) en `2026-09` | `GET /api/dashboard/estadisticas?periodo=anio` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | Cada tipología aparece consolidada una sola vez por mes y en el resumen global (`Inundación: 19 / 43.2%`, `Anegamiento: 6 / 13.6%`) | En `2026-09` `porTipologia` duplica `"Inundación"` (`3` y `3`) y `"Anegamiento"` (`5` y `1`); global separa `16` (`36.4%`) + `3` (`6.8%`) para `"Inundación"` | ABIERTO | 14/12/2026 12:49 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H45-API-03` | Evasión de validación `fechaDesde <= fechaHasta`, límite `366` días y truncamiento a `24` meses al omitir `fechaHasta` | Límite / Validación | Schema / Utils | Alta | Endpoint activo con fecha actual `2026-12-14` en `America/Santiago` | `GET /api/dashboard/estadisticas?fechaDesde=2026-12-20`, `?fechaDesde=2025-01-01` y `?fechaDesde=2024-01-01` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | `HTTP 400 Bad Request` cuando `fechaDesde > hoy` o rango efectivo `> 366` días | Los 3 casos retornan `HTTP 200 OK` con rango invertido (`2026-12-20..2026-12-14`), rango de `712` días y truncamiento `2024-01..2025-12` + `etiqueta: "2026-09"` | ABIERTO | 14/12/2026 12:49 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H45-API-04` | Desalineación de filtros `estado` y `busqueda` en KPI `misionesTotales` / `misionesCompletadas` | Funcional / Consistencia | Repositorio / SQL | Media | Incidente `INC-H41-QA-001` (`folio: FOL-H41-0001`) con 2 misiones y Delegación Calle Calle sin incidentes `REPORTADO` | `GET /api/dashboard/estadisticas?busqueda=FOL-H41-0001`, `?estado=REPORTADO&delegacionId=30000000-0000-4000-8000-000000000004` y `?estado=RESUELTO` | `busqueda=FOL-H41-0001` contabiliza las 2 misiones del incidente y `estado` filtra coherentemente misiones vinculadas a incidentes en ese estado | `busqueda=FOL-H41-0001` retorna `totalIncidentes: 1` pero `misionesTotales: 0`; `estado=REPORTADO` en Calle Calle retorna `totalIncidentes: 0` pero `misionesTotales: 1`; `estado=RESUELTO` mantiene `misionesTotales: 16` | ABIERTO | 14/12/2026 12:50 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H45-API-05` | Inclusión de misiones rechazadas (`RECHAZADA`) en cálculo de `tiempoPromedioRespuestaMin` | Negocio / ICS | Repositorio / SQL | Media | Transacción `ROLLBACK` en PostgreSQL con incidente `REPORTADO` y única misión en estado `RECHAZADA` (`fecha_inicio = NULL`) | Simulación SQL en PostgreSQL 16 con `INC-QA-REJ-01` (`10:00Z`) y `MIS-QA-REJ-01` (`RECHAZADA`, `creado_en: 10:15Z`) | Excluir misiones `CANCELADA` y `RECHAZADA` reportando `tiempo_respuesta_min = NULL` | El `LEFT JOIN` solo excluye `CANCELADA`, computando erróneamente `15.0 min` de respuesta sobre una misión rechazada | ABIERTO | 14/12/2026 12:51 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H45-API-01` | Bloqueo `401 Unauthorized` ante ausencia de token, token inválido o uso exclusivo de cabecera heredada `x-user-id` | Seguridad / Auth | Route Handler | Crítica | Servidor API activo en puerto `3001` | `GET /api/dashboard/estadisticas` sin headers; con `Authorization: Bearer token.invalido.123`; y con `x-user-id: 00000000-0000-4000-8000-000000000010` | `HTTP 401 Unauthorized` en los 3 escenarios impidiendo acceso anónimo o bypass por cabecera | Los 3 escenarios retornaron `HTTP 401 Unauthorized` con mensajes de autenticación JWT | APROBADO | 14/12/2026 12:50 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-02` | Control RBAC `dashboard:estadisticas:leer` por perfil (`200` Supervisor/Admin vs `403` resto de roles) | Seguridad / RBAC | Route / AuthService | Crítica | Usuarios semilla activos de los 7 roles del sistema y migración `095` aplicada en `rol_permiso` | `GET /api/dashboard/estadisticas` con tokens JWT de `supervisor`, `admin`, `encargado`, `callcenter`, `pedro.patrulla`, `delegado`, `asistente.social` | `HTTP 200 OK` para `SUPERVISOR` y `ADMIN`; `HTTP 403 Forbidden` (`dashboard:estadisticas:leer`) para los 5 roles operativos | `supervisor` y `admin` obtienen `HTTP 200 OK`; los 5 perfiles restantes obtienen `HTTP 403 Forbidden` exacto | APROBADO | 14/12/2026 12:50 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-03` | Evaluación de presets temporales (`mes_actual` por defecto, `trimestre` y `anio`) en zona `America/Santiago` | Funcional / Temporal | Utils / Servicio | Crítica | Fecha del sistema `2026-12-14` CLT y datos históricos en Sep, Nov y Dic 2026 | `GET /api/dashboard/estadisticas` (sin `periodo`), `?periodo=trimestre` y `?periodo=anio` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | `mes_actual` (`2026-12-01..14`, `23` inc), `trimestre` (`2026-10-01..12-14`, `31` inc), `anio` (`2026-01-01..12-14`, `44` inc) | Todos los presets resolvieron rangos exactos bajo `America/Santiago` (`23`, `31` y `44` incidentes respectivamente) | APROBADO | 14/12/2026 12:49 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-04` | Cálculo de consumo de inventario, disponibilidad por delegación y alertas `BAJO_STOCK` ordenadas | Funcional / Negocio | Servicio / Utils | Crítica | 51 recursos activos en PostgreSQL (`6478` unidades totales, `680` en uso) | `GET /api/dashboard/estadisticas` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | Porcentaje consumo `10.5%`, clasificación por estado (`DISPONIBLE: 46`, `BAJO_STOCK: 5`), 5 alertas `BAJO_STOCK` ordenadas por menor disponibilidad | Respuesta exacta: `porcentajeConsumo: 10.5`, `totalUnidadesDisponible: 5798`, `alertasBajoStock` con 5 ítems ordenados (`1..4` disponibles) | APROBADO | 14/12/2026 12:48 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-05` | Series continuas mensuales (`incidentesMensuales`) rellenando meses vacíos y desglose `porEstado` | Funcional / Agregación | Servicio / Kysely | Alta | Rango `trimestre` (`2026-10` a `2026-12`) con `0` incidentes en octubre 2026 | `GET /api/dashboard/estadisticas?periodo=trimestre` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | Arreglo continuo `["2026-10", "2026-11", "2026-12"]` con totales `0`, `8`, `23` y suma exacta por estado (`31`) | `incidentesMensuales` contiene `2026-10` (`total: 0`), `2026-11` (`8`) y `2026-12` (`23`), consistente con `incidentesPorEstado` | APROBADO | 14/12/2026 12:49 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-06` | Cálculo de tiempos promedio de respuesta y resolución por delegación y promedio ponderado global | Funcional / Cálculo | Repositorio / Servicio | Crítica | Incidentes y misiones reales en diciembre 2026 con distintos tamaños muestrales por delegación | `GET /api/dashboard/estadisticas` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | Promedios por delegación y ponderado global: Sur (`28` min / `411` min), Costa (`20` / `null`), Norte (`60` / `null`), Calle Calle (`60` / `240`) → global `37.8` / `376.8` | Valores exactos verificados: `(28*5 + 20*1 + 60*2 + 60*1)/9 = 37.8 min` y `(411*4 + 240*1)/5 = 376.8 min` | APROBADO | 14/12/2026 12:48 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-07` | Segmentación por `delegacionId` y combinación conjuntiva `AND` con rango personalizado | Funcional / Filtros | Endpoint / BD | Alta | Datos en Delegación Norte (`...0001`) y Delegación Sur (`...0002`) | `GET /api/dashboard/estadisticas?delegacionId=30000000-0000-4000-8000-000000000001` y `?periodo=personalizado&delegacionId=30000000-0000-4000-8000-000000000002&fechaDesde=2026-11-01&fechaHasta=2026-12-14` | Todas las secciones (inventario, series mensuales, tiempos y misiones) restringidas a la jurisdicción y ventana solicitada | Norte (`3` inc, `9` rec, `33.8%`, `60` min); Sur Nov-Dic (`16` inc: `3` Nov + `13` Dic, `6.3%`, `12` misiones) | APROBADO | 14/12/2026 12:51 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-08` | Filtrado por `eventoAtpId` válido (`200 OK`) e inválido (`400 Bad Request`) | Integración / Validación | Route / Zod / SQL | Media | Evento ATP `7a620000-0000-4000-8000-000000000001` existente en BD | `GET /api/dashboard/estadisticas?periodo=anio&eventoAtpId=7a620000-0000-4000-8000-000000000001` y `?eventoAtpId=no-uuid` | `HTTP 200 OK` filtrando incidentes/misiones por Evento ATP; `HTTP 400 Bad Request` para UUID inválido | UUID válido retorna `HTTP 200 OK` (`totalIncidentes: 0`, `misionesTotales: 0` sin vínculos en seed); `no-uuid` retorna `HTTP 400` | APROBADO | 14/12/2026 12:50 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-09` | Validación estricta Zod de parámetros inválidos y cotas límite (`366` días, bisiesto `2024-02-29` vs `2026-02-29`) | Límite / Validación | Schema / Route | Alta | Token JWT `SUPERVISOR` válido | `delegacionId=no-uuid`, `estado=INVALIDO`, `periodo=semanal`, `busqueda=<121 chars>`, `367` días vs `366` días, `2026-02-29` vs `2024-02-29` | `HTTP 400 Bad Request` en formatos/rangos inválidos y `HTTP 200 OK` en `366` días y `2024-02-29` | Los 6 casos inválidos retornaron `HTTP 400`; `366` días (`totalIncidentes: 13`) y `2024-02-29` (`0`) retornaron `HTTP 200 OK` | APROBADO | 14/12/2026 12:51 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-10` | Tolerancia a query params vacíos (`normalizarQueryParams`) y sanitización de comodines `ILIKE` (`%25`) | Robustez / Seguridad | Route / Repositorio | Alta | Token JWT `SUPERVISOR` e incidente con texto `"100%"` literal en BD | `GET /api/dashboard/estadisticas?periodo=&delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=%20%20` y `?busqueda=%25` | `HTTP 200 OK` aplicando defaults ante parámetros vacíos y coincidencia literal de `%` sin expandir a toda la tabla | Params vacíos retornan `HTTP 200 OK` (`23` inc); `busqueda=%25` retorna `totalIncidentes: 1` y `totalRecursos: 0` | APROBADO | 14/12/2026 12:50 | - | fix(geolocalizacion,reporteria): normalizar query params en posiciones y endurecer paridad H51 en dashboard/estadisticas (BUG-H51-WEB-08) |
| `CP-H45-API-11` | Precisión horaria en `America/Santiago` (`INC-2026-9932`) y estructura vacía para `EmptyState` (`total: 0`) | Negocio / Contrato | Repositorio / Servicio | Alta | Incidente `INC-2026-9932` (`2026-11-10 18:39` CLT) y búsqueda sin resultados | `?fechaDesde=2026-11-11&fechaHasta=2026-11-11&busqueda=INC-2026-9932`, `?fechaDesde=2026-11-10...` y `?fechaDesde=2026-10-01&fechaHasta=2026-10-31&busqueda=NO_EXISTE_XYZ_999` | Excluir `INC-2026-9932` el `11/11` e incluirlo el `10/11`; retornar `HTTP 200 OK` con colecciones vacías y promedios `null` sin coincidencias | `11/11` retorna `totalIncidentes: 0`, `10/11` retorna `1`; `EmptyState` retorna `HTTP 200 OK` con arreglos `[]` y tiempos `null` | APROBADO | 14/12/2026 12:51 | - | fix(geolocalizacion,reporteria): normalizar query params en posiciones y endurecer paridad H51 en dashboard/estadisticas (BUG-H51-WEB-08) |
| `CP-H45-API-12` | Rendimiento `< 500 ms` y uso de índices analíticos en PostgreSQL 16 (`EXPLAIN ANALYZE`) | Rendimiento / BD | API / PostgreSQL | Crítica | Servidor `sgrai-api` y PostgreSQL 16 con índices `094` y `095` creados | 5 corridas `GET /api/dashboard/estadisticas?periodo=anio` + `mes_actual`/`trimestre` y `EXPLAIN (ANALYZE, COSTS OFF)` sobre `incidente` y `mision` | Tiempo total `< 500 ms` y uso de `idx_incidente_creado_en_delegacion_estado` e `idx_mision_incidente_estado_fechas` | Latencias medidas `13.7 ms`–`63.4 ms` (`< 500 ms`); PostgreSQL ejecuta `Bitmap Index Scan` en `0.417 ms` y `0.603 ms` | APROBADO | 14/12/2026 12:52 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-13` | Contrato OpenAPI `3.0.0` (`GET /openapi.json`) y documentación técnica (`docs/api/` y `docs/database/README.md`) | Contrato / Docs | OpenAPI / Docs | Alta | Servidor en ejecución y archivos `docs/api/reporteria-y-analitica.md`, `seguridad.md`, `estandar-filtros-listados.md` y `docs/database/README.md` | `GET /openapi.json` y revisión documental cruzada | Operación `/api/dashboard/estadisticas` con `BearerAuth`, 7 query params y 11 esquemas registrados; docs sincronizadas | Spec en vivo expone los 7 parámetros, `BearerAuth` y 11 esquemas; docs API y BD documentan H45 y migración `095` | APROBADO | 14/12/2026 12:51 | - | docs(api): documentar módulo de reportería, consultas agregadas y permiso dashboard:estadisticas:leer (H45) |
| `CP-H45-API-14` | Ejecución completa de suites Vitest, `next typegen`, `tsc --noEmit` y ESLint | Automatización / Calidad Estática | Unitaria / Sistema | Crítica | Workspace `sgrai-api` con dependencias instaladas | `npx vitest run` (6 archivos H45), `npm test -- --run`, `npx next typegen && npx tsc --noEmit && npm run lint` | 100% de pruebas en verde y `0` errores de tipado y linter | `24/24` pruebas en 6 archivos H45 (`1.19s`), `1755/1755` pruebas en 194 archivos (`13.77s`), `0` errores `tsc` y `eslint` | APROBADO | 14/12/2026 12:49 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H45-API-01	Colisión de prefijo 089_* en migraciones Kysely y desfase frente a origin/develop	Integración / BD / Git	Base de Datos / SCM	Alta	Rama feature/h45-dashboard-estadistico-supervisor y PostgreSQL 16 con kysely_migration	ls src/lib/db/migrations/089*, git rev-list --left-right --count origin/develop...HEAD y consulta a kysely_migration	0 prefijos duplicados en migrations/, 0 commits detrás de origin/develop y 095 registrada en kysely_migration	Existen 2 archivos 089_* (089_evento_atp_lectura.ts y 089_reporte_terreno_detalle_apoyo.ts), rama 5 commits detrás de origin/develop y 095 ausente de kysely_migration	ABIERTO	14/12/2026 12:48	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H45-API-02	Duplicación de tipologías idénticas en porTipologia mensual e incidentesPorTipologia por registros sin tipo_incidente_id	Funcional / Agregación	Repositorio / Servicio	Alta	Incidentes con tipo_incidente_id y 5 incidentes con tipo_incidente_id IS NULL (tipo_afectacion = Inundación / Anegamiento) en 2026-09	GET /api/dashboard/estadisticas?periodo=anio [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	Cada tipología aparece consolidada una sola vez por mes y en el resumen global (Inundación: 19 / 43.2%, Anegamiento: 6 / 13.6%)	En 2026-09 porTipologia duplica "Inundación" (3 y 3) y "Anegamiento" (5 y 1); global separa 16 (36.4%) + 3 (6.8%) para "Inundación"	ABIERTO	14/12/2026 12:49	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H45-API-03	Evasión de validación fechaDesde <= fechaHasta, límite 366 días y truncamiento a 24 meses al omitir fechaHasta	Límite / Validación	Schema / Utils	Alta	Endpoint activo con fecha actual 2026-12-14 en America/Santiago	GET /api/dashboard/estadisticas?fechaDesde=2026-12-20, ?fechaDesde=2025-01-01 y ?fechaDesde=2024-01-01 [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 400 Bad Request cuando fechaDesde > hoy o rango efectivo > 366 días	Los 3 casos retornan HTTP 200 OK con rango invertido (2026-12-20..2026-12-14), rango de 712 días y truncamiento 2024-01..2025-12 + etiqueta: "2026-09"	ABIERTO	14/12/2026 12:49	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H45-API-04	Desalineación de filtros estado y busqueda en KPI misionesTotales / misionesCompletadas	Funcional / Consistencia	Repositorio / SQL	Media	Incidente INC-H41-QA-001 (folio: FOL-H41-0001) con 2 misiones y Delegación Calle Calle sin incidentes REPORTADO	GET /api/dashboard/estadisticas?busqueda=FOL-H41-0001, ?estado=REPORTADO&delegacionId=30000000-0000-4000-8000-000000000004 y ?estado=RESUELTO	busqueda=FOL-H41-0001 contabiliza las 2 misiones del incidente y estado filtra coherentemente misiones vinculadas a incidentes en ese estado	busqueda=FOL-H41-0001 retorna totalIncidentes: 1 pero misionesTotales: 0; estado=REPORTADO en Calle Calle retorna totalIncidentes: 0 pero misionesTotales: 1; estado=RESUELTO mantiene misionesTotales: 16	ABIERTO	14/12/2026 12:50	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H45-API-05	Inclusión de misiones rechazadas (RECHAZADA) en cálculo de tiempoPromedioRespuestaMin	Negocio / ICS	Repositorio / SQL	Media	Transacción ROLLBACK en PostgreSQL con incidente REPORTADO y única misión en estado RECHAZADA (fecha_inicio = NULL)	Simulación SQL en PostgreSQL 16 con INC-QA-REJ-01 (10:00Z) y MIS-QA-REJ-01 (RECHAZADA, creado_en: 10:15Z)	Excluir misiones CANCELADA y RECHAZADA reportando tiempo_respuesta_min = NULL	El LEFT JOIN solo excluye CANCELADA, computando erróneamente 15.0 min de respuesta sobre una misión rechazada	ABIERTO	14/12/2026 12:51	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H45-API-01	Bloqueo 401 Unauthorized ante ausencia de token, token inválido o uso exclusivo de cabecera heredada x-user-id	Seguridad / Auth	Route Handler	Crítica	Servidor API activo en puerto 3001	GET /api/dashboard/estadisticas sin headers; con Authorization: Bearer token.invalido.123; y con x-user-id: 00000000-0000-4000-8000-000000000010	HTTP 401 Unauthorized en los 3 escenarios impidiendo acceso anónimo o bypass por cabecera	Los 3 escenarios retornaron HTTP 401 Unauthorized con mensajes de autenticación JWT	APROBADO	14/12/2026 12:50	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-02	Control RBAC dashboard:estadisticas:leer por perfil (200 Supervisor/Admin vs 403 resto de roles)	Seguridad / RBAC	Route / AuthService	Crítica	Usuarios semilla activos de los 7 roles del sistema y migración 095 aplicada en rol_permiso	GET /api/dashboard/estadisticas con tokens JWT de supervisor, admin, encargado, callcenter, pedro.patrulla, delegado, asistente.social	HTTP 200 OK para SUPERVISOR y ADMIN; HTTP 403 Forbidden (dashboard:estadisticas:leer) para los 5 roles operativos	supervisor y admin obtienen HTTP 200 OK; los 5 perfiles restantes obtienen HTTP 403 Forbidden exacto	APROBADO	14/12/2026 12:50	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-03	Evaluación de presets temporales (mes_actual por defecto, trimestre y anio) en zona America/Santiago	Funcional / Temporal	Utils / Servicio	Crítica	Fecha del sistema 2026-12-14 CLT y datos históricos en Sep, Nov y Dic 2026	GET /api/dashboard/estadisticas (sin periodo), ?periodo=trimestre y ?periodo=anio [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	mes_actual (2026-12-01..14, 23 inc), trimestre (2026-10-01..12-14, 31 inc), anio (2026-01-01..12-14, 44 inc)	Todos los presets resolvieron rangos exactos bajo America/Santiago (23, 31 y 44 incidentes respectivamente)	APROBADO	14/12/2026 12:49	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-04	Cálculo de consumo de inventario, disponibilidad por delegación y alertas BAJO_STOCK ordenadas	Funcional / Negocio	Servicio / Utils	Crítica	51 recursos activos en PostgreSQL (6478 unidades totales, 680 en uso)	GET /api/dashboard/estadisticas [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	Porcentaje consumo 10.5%, clasificación por estado (DISPONIBLE: 46, BAJO_STOCK: 5), 5 alertas BAJO_STOCK ordenadas por menor disponibilidad	Respuesta exacta: porcentajeConsumo: 10.5, totalUnidadesDisponible: 5798, alertasBajoStock con 5 ítems ordenados (1..4 disponibles)	APROBADO	14/12/2026 12:48	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-05	Series continuas mensuales (incidentesMensuales) rellenando meses vacíos y desglose porEstado	Funcional / Agregación	Servicio / Kysely	Alta	Rango trimestre (2026-10 a 2026-12) con 0 incidentes en octubre 2026	GET /api/dashboard/estadisticas?periodo=trimestre [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	Arreglo continuo ["2026-10", "2026-11", "2026-12"] con totales 0, 8, 23 y suma exacta por estado (31)	incidentesMensuales contiene 2026-10 (total: 0), 2026-11 (8) y 2026-12 (23), consistente con incidentesPorEstado	APROBADO	14/12/2026 12:49	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-06	Cálculo de tiempos promedio de respuesta y resolución por delegación y promedio ponderado global	Funcional / Cálculo	Repositorio / Servicio	Crítica	Incidentes y misiones reales en diciembre 2026 con distintos tamaños muestrales por delegación	GET /api/dashboard/estadisticas [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	Promedios por delegación y ponderado global: Sur (28 min / 411 min), Costa (20 / null), Norte (60 / null), Calle Calle (60 / 240) -> global 37.8 / 376.8	Valores exactos verificados: (28*5 + 20*1 + 60*2 + 60*1)/9 = 37.8 min y (411*4 + 240*1)/5 = 376.8 min	APROBADO	14/12/2026 12:48	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-07	Segmentación por delegacionId y combinación conjuntiva AND con rango personalizado	Funcional / Filtros	Endpoint / BD	Alta	Datos en Delegación Norte (...0001) y Delegación Sur (...0002)	GET /api/dashboard/estadisticas?delegacionId=30000000-0000-4000-8000-000000000001 y ?periodo=personalizado&delegacionId=30000000-0000-4000-8000-000000000002&fechaDesde=2026-11-01&fechaHasta=2026-12-14	Todas las secciones (inventario, series mensuales, tiempos y misiones) restringidas a la jurisdicción y ventana solicitada	Norte (3 inc, 9 rec, 33.8%, 60 min); Sur Nov-Dic (16 inc: 3 Nov + 13 Dic, 6.3%, 12 misiones)	APROBADO	14/12/2026 12:51	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-08	Filtrado por eventoAtpId válido (200 OK) e inválido (400 Bad Request)	Integración / Validación	Route / Zod / SQL	Media	Evento ATP 7a620000-0000-4000-8000-000000000001 existente en BD	GET /api/dashboard/estadisticas?periodo=anio&eventoAtpId=7a620000-0000-4000-8000-000000000001 y ?eventoAtpId=no-uuid	HTTP 200 OK filtrando incidentes/misiones por Evento ATP; HTTP 400 Bad Request para UUID inválido	UUID válido retorna HTTP 200 OK (totalIncidentes: 0, misionesTotales: 0 sin vínculos en seed); no-uuid retorna HTTP 400	APROBADO	14/12/2026 12:50	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-09	Validación estricta Zod de parámetros inválidos y cotas límite (366 días, bisiesto 2024-02-29 vs 2026-02-29)	Límite / Validación	Schema / Route	Alta	Token JWT SUPERVISOR válido	delegacionId=no-uuid, estado=INVALIDO, periodo=semanal, busqueda=<121 chars>, 367 días vs 366 días, 2026-02-29 vs 2024-02-29	HTTP 400 Bad Request en formatos/rangos inválidos y HTTP 200 OK en 366 días y 2024-02-29	Los 6 casos inválidos retornaron HTTP 400; 366 días (totalIncidentes: 13) y 2024-02-29 (0) retornaron HTTP 200 OK	APROBADO	14/12/2026 12:51	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-10	Tolerancia a query params vacíos (normalizarQueryParams) y sanitización de comodines ILIKE (%25)	Robustez / Seguridad	Route / Repositorio	Alta	Token JWT SUPERVISOR e incidente con texto "100%" literal en BD	GET /api/dashboard/estadisticas?periodo=&delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=%20%20 y ?busqueda=%25	HTTP 200 OK aplicando defaults ante parámetros vacíos y coincidencia literal de % sin expandir a toda la tabla	Params vacíos retornan HTTP 200 OK (23 inc); busqueda=%25 retorna totalIncidentes: 1 y totalRecursos: 0	APROBADO	14/12/2026 12:50	-	fix(geolocalizacion,reporteria): normalizar query params en posiciones y endurecer paridad H51 en dashboard/estadisticas (BUG-H51-WEB-08)
CP-H45-API-11	Precisión horaria en America/Santiago (INC-2026-9932) y estructura vacía para EmptyState (total: 0)	Negocio / Contrato	Repositorio / Servicio	Alta	Incidente INC-2026-9932 (2026-11-10 18:39 CLT) y búsqueda sin resultados	?fechaDesde=2026-11-11&fechaHasta=2026-11-11&busqueda=INC-2026-9932, ?fechaDesde=2026-11-10... y ?fechaDesde=2026-10-01&fechaHasta=2026-10-31&busqueda=NO_EXISTE_XYZ_999	Excluir INC-2026-9932 el 11/11 e incluirlo el 10/11; retornar HTTP 200 OK con colecciones vacías y promedios null sin coincidencias	11/11 retorna totalIncidentes: 0, 10/11 retorna 1; EmptyState retorna HTTP 200 OK con arreglos [] y tiempos null	APROBADO	14/12/2026 12:51	-	fix(geolocalizacion,reporteria): normalizar query params en posiciones y endurecer paridad H51 en dashboard/estadisticas (BUG-H51-WEB-08)
CP-H45-API-12	Rendimiento < 500 ms y uso de índices analíticos en PostgreSQL 16 (EXPLAIN ANALYZE)	Rendimiento / BD	API / PostgreSQL	Crítica	Servidor sgrai-api y PostgreSQL 16 con índices 094 y 095 creados	5 corridas GET /api/dashboard/estadisticas?periodo=anio + mes_actual/trimestre y EXPLAIN (ANALYZE, COSTS OFF) sobre incidente y mision	Tiempo total < 500 ms y uso de idx_incidente_creado_en_delegacion_estado e idx_mision_incidente_estado_fechas	Latencias medidas 13.7 ms–63.4 ms (< 500 ms); PostgreSQL ejecuta Bitmap Index Scan en 0.417 ms y 0.603 ms	APROBADO	14/12/2026 12:52	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-13	Contrato OpenAPI 3.0.0 (GET /openapi.json) y documentación técnica (docs/api/ y docs/database/README.md)	Contrato / Docs	OpenAPI / Docs	Alta	Servidor en ejecución y archivos docs/api/reporteria-y-analitica.md, seguridad.md, estandar-filtros-listados.md y docs/database/README.md	GET /openapi.json y revisión documental cruzada	Operación /api/dashboard/estadisticas con BearerAuth, 7 query params y 11 esquemas registrados; docs sincronizadas	Spec en vivo expone los 7 parámetros, BearerAuth y 11 esquemas; docs API y BD documentan H45 y migración 095	APROBADO	14/12/2026 12:51	-	docs(api): documentar módulo de reportería, consultas agregadas y permiso dashboard:estadisticas:leer (H45)
CP-H45-API-14	Ejecución completa de suites Vitest, next typegen, tsc --noEmit y ESLint	Automatización / Calidad Estática	Unitaria / Sistema	Crítica	Workspace sgrai-api con dependencias instaladas	npx vitest run (6 archivos H45), npm test -- --run, npx next typegen && npx tsc --noEmit && npm run lint	100% de pruebas en verde y 0 errores de tipado y linter	24/24 pruebas en 6 archivos H45 (1.19s), 1755/1755 pruebas en 194 archivos (13.77s), 0 errores tsc y eslint	APROBADO	14/12/2026 12:49	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
```

---

## 5. Guía de Ejecución y Evidencias Paso a Paso

### 5.1. Suite Automatizada Vitest y Análisis Estático (`CP-H45-API-14`)

```bash
npx vitest run \
  src/app/api/dashboard/estadisticas/__tests__/route.test.ts \
  src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.repository.test.ts \
  src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.service.test.ts \
  src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.utils.test.ts \
  src/lib/db/migrations/__tests__/095_supervisor_permisos_estadisticas.test.ts \
  src/app/openapi.json/__tests__/route.test.ts

npm test -- --run
npx next typegen && npx tsc --noEmit && npm run lint
```

```text
 ✓ src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.utils.test.ts (10 tests) 21ms
 ✓ src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.service.test.ts (2 tests) 24ms
 ✓ src/lib/db/migrations/__tests__/095_supervisor_permisos_estadisticas.test.ts (3 tests) 5ms
 ✓ src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.repository.test.ts (1 test) 10ms
 ✓ src/app/api/dashboard/estadisticas/__tests__/route.test.ts (7 tests) 18ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 204ms

 Test Files  6 passed (6)
      Tests  24 passed (24)
   Duration  1.19s

 Test Files  194 passed (194)
      Tests  1755 passed (1755)
   Duration  13.77s

✓ Types generated successfully
tsc --noEmit -> exit code 0
eslint       -> exit code 0
```

Para ejecutar pruebas individuales por patrón de nombre:

```bash
npm test -- -t "obtenerDashboardEstadisticasService"
npm test -- -t "GET /api/dashboard/estadisticas"
```

---

### 5.2. Inspección de Integración Gitflow y Migraciones Kysely (`BUG-H45-API-01`)

```bash
git rev-list --left-right --count origin/develop...HEAD
git log HEAD..origin/develop --oneline
ls -1 src/lib/db/migrations/089*
docker exec grupo1_postgres psql -U sgrai -d sgrai -c \
  "SELECT name, timestamp FROM kysely_migration WHERE name >= '089' ORDER BY name;"
```

```text
5   21

b754a86 (origin/develop, develop) docs(qa): actualizar registro de defectos de integracion post-merge en develop
4bb2a0d fix(openapi): completar seguridad BearerAuth en 11 endpoints protegidos y blindar prueba de contrato
e381381 fix(auth): restringir fallback x-user-id a entornos no productivos en apoyo y llegada de misiones
377da18 fix(build): agregar script typecheck con next typegen y limpieza previa de cache .next
35d425f fix(db): renumerar migracion duplicada 089_reporte_terreno_detalle_apoyo a 092

src/lib/db/migrations/089_evento_atp_lectura.ts
src/lib/db/migrations/089_reporte_terreno_detalle_apoyo.ts

                       name                       |        timestamp
--------------------------------------------------+--------------------------
 089_evento_atp_lectura                           | 2026-12-14T14:21:34.341Z
 090_reporte_terreno_requiere_cuadrilla_adicional | 2026-12-14T14:21:34.344Z
 091_notificaciones_mision_cuadrillas             | 2026-12-14T14:21:34.348Z
 092_reporte_terreno_detalle_apoyo                | 2026-12-14T14:21:34.343Z
 097_permiso_geolocalizacion_mapa_leer            | 2026-12-14T14:21:34.350Z
 098_delegacion_limite_geometrico                 | 2026-12-14T14:21:34.352Z
 099_cuadrilla_ultima_ubicacion                   | 2026-12-14T14:21:34.353Z
```

---

### 5.3. Autenticación de Perfiles de Prueba

```bash
BASE="http://127.0.0.1:3001"

TOKEN_SUP=$(curl -sS -X POST "$BASE/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data.token)')

TOKEN_ADMIN=$(curl -sS -X POST "$BASE/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"admin@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data.token)')

TOKEN_ENC=$(curl -sS -X POST "$BASE/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data.token)')
```

---

### 5.4. Evidencias de Defectos Abiertos (`BUG-H45-API-02` a `BUG-H45-API-05`)

#### `BUG-H45-API-02`: Duplicación de tipologías idénticas (`periodo=anio`)

```bash
docker exec grupo1_postgres psql -U sgrai -d sgrai -c \
  "SELECT id, codigo, tipo_incidente_id, tipo_afectacion, creado_en FROM incidente WHERE tipo_incidente_id IS NULL;"

curl -sS "$BASE/api/dashboard/estadisticas?periodo=anio" \
  -H "Authorization: Bearer $TOKEN_SUP"
```

```text
                  id                  |    codigo    | tipo_incidente_id | tipo_afectacion |           creado_en
--------------------------------------+--------------+-------------------+-----------------+-------------------------------
 8eba9228-87ab-4c06-840a-b889dd0d5d5b | INC-90523930 |                   | Caída de árbol  | 2026-09-30 02:16:49.52274+00
 46a18326-9921-4ef1-a5a3-ffbaf636ad75 | INC-28939770 |                   | Inundación      | 2026-09-30 02:31:26.278339+00
 a798c455-bdc2-4526-91e7-d968b0292fe8 | INC-49702988 |                   | Inundación      | 2026-09-30 02:31:30.954108+00
 d07de6fa-2c46-48ed-82c5-8c7c9f717f64 | INC-45812026 |                   | Inundación      | 2026-09-30 02:31:47.290678+00
 89a67502-d4f7-48bf-a25a-b556220b66a7 | INC-13771318 |                   | Anegamiento     | 2026-09-30 02:42:20.418753+00
```

```json
{
  "mes": "2026-09",
  "etiqueta": "Sep 2026",
  "total": 13,
  "porEstado": { "REPORTADO": 9, "VERIFICANDO": 4, "EN_ATENCION": 0, "RESUELTO": 0, "NO_ABORDABLE": 0 },
  "porTipologia": [
    { "tipologia": "Anegamiento", "cantidad": 5 },
    { "tipologia": "Inundación", "cantidad": 3 },
    { "tipologia": "Inundación", "cantidad": 3 },
    { "tipologia": "Anegamiento", "cantidad": 1 },
    { "tipologia": "Caída de árbol", "cantidad": 1 }
  ]
}
```

#### `BUG-H45-API-03`: Evasión de validación cuando se envía `fechaDesde` sin `fechaHasta`

```bash
curl -sS -i "$BASE/api/dashboard/estadisticas?fechaDesde=2026-12-20" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS -i "$BASE/api/dashboard/estadisticas?fechaDesde=2025-01-01" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/dashboard/estadisticas?fechaDesde=2024-01-01" -H "Authorization: Bearer $TOKEN_SUP"
```

```http
// 1. Rango invertido aceptado con HTTP 200 OK:
HTTP/1.1 200 OK
{"message":"Estadísticas del dashboard obtenidas exitosamente.","data":{"filtrosAplicados":{"periodo":"personalizado","fechaDesde":"2026-12-20","fechaHasta":"2026-12-14","zonaHoraria":"America/Santiago",...}}}

// 2. Rango de 712 días (>366) aceptado con HTTP 200 OK:
HTTP/1.1 200 OK
{"message":"Estadísticas del dashboard obtenidas exitosamente.","data":{"filtrosAplicados":{"periodo":"personalizado","fechaDesde":"2025-01-01","fechaHasta":"2026-12-14","zonaHoraria":"America/Santiago",...},"kpis":{"totalIncidentes":44,...}}}

// 3. Rango >24 meses truncando 2026-01..2026-08 y 2026-10 con etiqueta sin formato:
meses length: 27
ultimos 5 meses: [
  { "mes": "2025-11", "etiqueta": "Nov 2025", "total": 0 },
  { "mes": "2025-12", "etiqueta": "Dic 2025", "total": 0 },
  { "mes": "2026-09", "etiqueta": "2026-09", "total": 13 },
  { "mes": "2026-11", "etiqueta": "2026-11", "total": 8 },
  { "mes": "2026-12", "etiqueta": "2026-12", "total": 23 }
]
```

#### `BUG-H45-API-04`: Desalineación de `busqueda` y `estado` en `misionesTotales`

```bash
curl -sS "$BASE/api/dashboard/estadisticas?busqueda=FOL-H41-0001" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/dashboard/estadisticas?estado=REPORTADO&delegacionId=30000000-0000-4000-8000-000000000004" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/dashboard/estadisticas?estado=RESUELTO" -H "Authorization: Bearer $TOKEN_SUP"
```

```json
// busqueda=FOL-H41-0001 (INC-H41-QA-001 posee 2 misiones reales en BD):
{"totalIncidentes":1,"incidentesActivos":1,"incidentesResueltos":0,"incidentesNoAbordables":0,"tasaResolucionPorcentaje":0,"misionesTotales":0,"misionesCompletadas":0,"tiempoPromedioRespuestaMin":60,"tiempoPromedioResolucionMin":null,"consumoInventarioPorcentaje":0,"recursosBajoStockTotal":0}

// estado=REPORTADO & delegacionId=Calle Calle:
{"totalIncidentes":0,"incidentesActivos":0,"incidentesResueltos":0,"incidentesNoAbordables":0,"tasaResolucionPorcentaje":0,"misionesTotales":1,"misionesCompletadas":0,"tiempoPromedioRespuestaMin":null,"tiempoPromedioResolucionMin":null,"consumoInventarioPorcentaje":12.4,"recursosBajoStockTotal":1}

// estado=RESUELTO:
{"totalIncidentes":5,"incidentesActivos":0,"incidentesResueltos":5,"incidentesNoAbordables":0,"tasaResolucionPorcentaje":100,"misionesTotales":16,"misionesCompletadas":7,"tiempoPromedioRespuestaMin":60,"tiempoPromedioResolucionMin":376.8,"consumoInventarioPorcentaje":10.5,"recursosBajoStockTotal":5}
```

#### `BUG-H45-API-05`: Inclusión de misiones `RECHAZADA` en cálculo de respuesta

```bash
docker exec grupo1_postgres psql -U sgrai -d sgrai -c "
BEGIN;
INSERT INTO incidente (id, codigo, codigo_seguimiento, folio, tipo_afectacion, descripcion, direccion_texto, latitud, longitud, ubicacion, estado, prioridad, fuente_origen, delegacion_id, creado_en)
VALUES ('99999999-9999-4999-8999-999999999901', 'INC-QA-REJ-01', '99990001', 'FOL-QA-REJ-01', 'Inundación', 'Prueba rechazo', 'Valdivia', -39.81, -73.24, ST_SetSRID(ST_MakePoint(-73.24,-39.81),4326), 'REPORTADO', 'ALTA', 'WEB', '30000000-0000-4000-8000-000000000004', '2026-12-14T10:00:00Z');
INSERT INTO mision (id, codigo, titulo, tipo_mision, estado, prioridad, justificacion_rechazo, incidente_id, creado_por_id, fecha_inicio, fecha_cierre, creado_en)
VALUES ('99999999-9999-4999-8999-999999999902', 'MIS-QA-REJ-01', 'Mision rechazada', 'ATENCION_CUADRILLA', 'RECHAZADA', 'ALTA', 'Sin acceso', '99999999-9999-4999-8999-999999999901', '00000000-0000-4000-8000-000000000001', NULL, '2026-12-14T10:30:00Z', '2026-12-14T10:15:00Z');
WITH incidente_tiempos AS (
  SELECT i.id, i.delegacion_id,
    CASE WHEN MIN(COALESCE(m.fecha_inicio, m.creado_en)) IS NOT NULL AND MIN(COALESCE(m.fecha_inicio, m.creado_en)) >= i.creado_en
         THEN EXTRACT(EPOCH FROM (MIN(COALESCE(m.fecha_inicio, m.creado_en)) - i.creado_en)) / 60.0 ELSE NULL END AS t_resp
  FROM incidente i
  LEFT JOIN mision m ON m.incidente_id = i.id AND m.estado != 'CANCELADA'
  WHERE i.id = '99999999-9999-4999-8999-999999999901'
  GROUP BY i.id, i.delegacion_id, i.creado_en
)
SELECT * FROM incidente_tiempos;
ROLLBACK;
"
```

```text
                  id                  |            delegacion_id             |       t_resp
--------------------------------------+--------------------------------------+---------------------
 99999999-9999-4999-8999-999999999901 | 30000000-0000-4000-8000-000000000004 | 15.0000000000000000
```

---

### 5.5. Evidencias de Casos Aprobados (`CP-H45-API-01` a `CP-H45-API-13`)

#### `CP-H45-API-01` y `CP-H45-API-02`: Seguridad `401` / `403` y matriz RBAC de 7 roles

```bash
curl -sS -i "$BASE/api/dashboard/estadisticas"
curl -sS -i "$BASE/api/dashboard/estadisticas" -H "x-user-id: 00000000-0000-4000-8000-000000000010"
curl -sS -i "$BASE/api/dashboard/estadisticas" -H "Authorization: Bearer token.invalido.123"
curl -sS -i "$BASE/api/dashboard/estadisticas" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS -i "$BASE/api/dashboard/estadisticas" -H "Authorization: Bearer $TOKEN_ADMIN"
curl -sS -i "$BASE/api/dashboard/estadisticas" -H "Authorization: Bearer $TOKEN_ENC"
```

```text
[Sin token]                      -> HTTP 401 {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
[Solo x-user-id]                 -> HTTP 401 {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
[Token invalido]                 -> HTTP 401 {"message":"Token de sesión inválido o expirado."}
[supervisor@valdivia.cl]         -> HTTP 200
[admin@valdivia.cl]              -> HTTP 200
[encargado@valdivia.cl]          -> HTTP 403 {"message":"No cuenta con el permiso requerido: dashboard:estadisticas:leer"}
[callcenter@valdivia.cl]         -> HTTP 403 {"message":"No cuenta con el permiso requerido: dashboard:estadisticas:leer"}
[pedro.patrulla@valdivia.cl]     -> HTTP 403 {"message":"No cuenta con el permiso requerido: dashboard:estadisticas:leer"}
[delegado@valdivia.cl]           -> HTTP 403 {"message":"No cuenta con el permiso requerido: dashboard:estadisticas:leer"}
[asistente.social@valdivia.cl]   -> HTTP 403 {"message":"No cuenta con el permiso requerido: dashboard:estadisticas:leer"}
```

#### `CP-H45-API-03`, `CP-H45-API-04`, `CP-H45-API-05` y `CP-H45-API-06`: Respuesta por defecto (`mes_actual`), inventario `BAJO_STOCK` y tiempos ponderados

```bash
curl -sS -i "$BASE/api/dashboard/estadisticas" -H "Authorization: Bearer $TOKEN_SUP"
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"message":"Estadísticas del dashboard obtenidas exitosamente.","data":{"filtrosAplicados":{"periodo":"mes_actual","fechaDesde":"2026-12-01","fechaHasta":"2026-12-14","zonaHoraria":"America/Santiago","delegacionId":null,"estado":null,"eventoAtpId":null,"busqueda":null},"kpis":{"totalIncidentes":23,"incidentesActivos":16,"incidentesResueltos":5,"incidentesNoAbordables":2,"tasaResolucionPorcentaje":21.7,"misionesTotales":16,"misionesCompletadas":7,"tiempoPromedioRespuestaMin":37.8,"tiempoPromedioResolucionMin":376.8,"consumoInventarioPorcentaje":10.5,"recursosBajoStockTotal":5},"inventario":{"totalRecursos":51,"totalUnidadesInventario":6478,"totalUnidadesEnUso":680,"totalUnidadesDisponible":5798,"porcentajeConsumo":10.5,"porEstado":{"DISPONIBLE":46,"ASIGNADO":0,"BAJO_STOCK":5,"EN_MANTENCION":0,"NO_DISPONIBLE":0},"consumoPorDelegacion":[{"delegacionId":"30000000-0000-4000-8000-000000000001","delegacionNombre":"Delegación Municipal Norte","totalRecursos":9,"unidadesInventario":65,"unidadesEnUso":22,"unidadesDisponible":43,"recursosBajoStock":1,"porcentajeConsumo":33.8},{"delegacionId":"30000000-0000-4000-8000-000000000004","delegacionNombre":"Delegación Municipal Calle Calle","totalRecursos":7,"unidadesInventario":2010,"unidadesEnUso":250,"unidadesDisponible":1760,"recursosBajoStock":1,"porcentajeConsumo":12.4},{"delegacionId":"30000000-0000-4000-8000-000000000003","delegacionNombre":"Delegación Municipal Costa","totalRecursos":8,"unidadesInventario":1804,"unidadesEnUso":190,"unidadesDisponible":1614,"recursosBajoStock":1,"porcentajeConsumo":10.5},{"delegacionId":null,"delegacionNombre":"Sin delegación","totalRecursos":15,"unidadesInventario":1889,"unidadesEnUso":173,"unidadesDisponible":1716,"recursosBajoStock":1,"porcentajeConsumo":9.2},{"delegacionId":"30000000-0000-4000-8000-000000000002","delegacionNombre":"Delegación Municipal Sur","totalRecursos":12,"unidadesInventario":710,"unidadesEnUso":45,"unidadesDisponible":665,"recursosBajoStock":1,"porcentajeConsumo":6.3}],"alertasBajoStock":[{"id":"b1000000-0000-4000-8000-000000000001","nombre":"Camioneta Toyota Hilux 4x4 Patrulla Norte (Patente: TH-81-22)","esIndividual":true,"delegacionId":"30000000-0000-4000-8000-000000000001","delegacionNombre":"Delegación Municipal Norte","cantidadInventario":1,"cantidadEnUso":0,"cantidadDisponible":1,"cantidadMinima":1,"porcentajeUso":0,"estadoOperativo":"BAJO_STOCK"},{"id":"b1000000-0000-4000-8000-000000000003","nombre":"Furgón Hyundai H-1 Patrulla Costa (Patente: HH-90-12)","esIndividual":true,"delegacionId":"30000000-0000-4000-8000-000000000003","delegacionNombre":"Delegación Municipal Costa","cantidadInventario":1,"cantidadEnUso":0,"cantidadDisponible":1,"cantidadMinima":1,"porcentajeUso":0,"estadoOperativo":"BAJO_STOCK"},{"id":"b1000000-0000-4000-8000-000000000002","nombre":"Camioneta Nissan Navara 4x4 Patrulla Sur (Patente: NN-45-67)","esIndividual":true,"delegacionId":"30000000-0000-4000-8000-000000000002","delegacionNombre":"Delegación Municipal Sur","cantidadInventario":1,"cantidadEnUso":0,"cantidadDisponible":1,"cantidadMinima":1,"porcentajeUso":0,"estadoOperativo":"BAJO_STOCK"},{"id":"b1000000-0000-4000-8000-000000000004","nombre":"Camioneta Mitsubishi L200 Patrulla Calle Calle (Patente: ML-34-56)","esIndividual":true,"delegacionId":"30000000-0000-4000-8000-000000000004","delegacionNombre":"Delegación Municipal Calle Calle","cantidadInventario":1,"cantidadEnUso":0,"cantidadDisponible":1,"cantidadMinima":1,"porcentajeUso":0,"estadoOperativo":"BAJO_STOCK"},{"id":"461677be-1987-491f-9831-d1b1523454f2","nombre":"Motobomba de achique 3'' Honda","esIndividual":true,"delegacionId":null,"delegacionNombre":null,"cantidadInventario":5,"cantidadEnUso":1,"cantidadDisponible":4,"cantidadMinima":5,"porcentajeUso":20,"estadoOperativo":"BAJO_STOCK"}]},"incidentesMensuales":[{"mes":"2026-12","etiqueta":"Dic 2026","total":23,"porEstado":{"REPORTADO":6,"VERIFICANDO":5,"EN_ATENCION":5,"RESUELTO":5,"NO_ABORDABLE":2},"porTipologia":[{"tipologia":"Inundación","cantidad":11},{"tipologia":"Anegamiento de calzada","cantidad":5},{"tipologia":"Caída de árbol","cantidad":3},{"tipologia":"Otro","cantidad":3},{"tipologia":"Deslizamiento de tierra","cantidad":1}]}],"incidentesPorEstado":{"REPORTADO":6,"VERIFICANDO":5,"EN_ATENCION":5,"RESUELTO":5,"NO_ABORDABLE":2},"incidentesPorTipologia":[{"tipoIncidenteId":"40000000-0000-4000-8000-000000000001","tipologia":"Inundación","total":11,"porcentaje":47.8},{"tipoIncidenteId":"40000000-0000-4000-8000-000000000004","tipologia":"Anegamiento de calzada","total":5,"porcentaje":21.7},{"tipoIncidenteId":"40000000-0000-4000-8000-000000000003","tipologia":"Caída de árbol","total":3,"porcentaje":13},{"tipoIncidenteId":"40000000-0000-4000-8000-000000000006","tipologia":"Otro","total":3,"porcentaje":13},{"tipoIncidenteId":"40000000-0000-4000-8000-000000000002","tipologia":"Deslizamiento de tierra","total":1,"porcentaje":4.3}],"tiemposPorDelegacion":[{"delegacionId":"30000000-0000-4000-8000-000000000002","delegacionCodigo":"DEL_SUR","delegacionNombre":"Delegación Municipal Sur","totalIncidentes":13,"incidentesConRespuesta":5,"incidentesResueltos":4,"tiempoPromedioRespuestaMin":28,"tiempoPromedioResolucionMin":411},{"delegacionId":"30000000-0000-4000-8000-000000000003","delegacionCodigo":"DEL_COSTA","delegacionNombre":"Delegación Municipal Costa","totalIncidentes":5,"incidentesConRespuesta":1,"incidentesResueltos":0,"tiempoPromedioRespuestaMin":20,"tiempoPromedioResolucionMin":null},{"delegacionId":"30000000-0000-4000-8000-000000000001","delegacionCodigo":"DEL_NORTE","delegacionNombre":"Delegación Municipal Norte","totalIncidentes":3,"incidentesConRespuesta":2,"incidentesResueltos":0,"tiempoPromedioRespuestaMin":60,"tiempoPromedioResolucionMin":null},{"delegacionId":"30000000-0000-4000-8000-000000000004","delegacionCodigo":"DEL_CALLE_CALLE","delegacionNombre":"Delegación Municipal Calle Calle","totalIncidentes":2,"incidentesConRespuesta":1,"incidentesResueltos":1,"tiempoPromedioRespuestaMin":60,"tiempoPromedioResolucionMin":240}]}}
```

#### `CP-H45-API-07`, `CP-H45-API-09`, `CP-H45-API-10` y `CP-H45-API-11`: Filtros territoriales, validaciones, `ILIKE`, zona `America/Santiago` y `EmptyState`

```bash
LONG121=$(python3 -c 'print("a"*121)')

curl -sS "$BASE/api/dashboard/estadisticas?delegacionId=30000000-0000-4000-8000-000000000001" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/dashboard/estadisticas?periodo=personalizado&delegacionId=30000000-0000-4000-8000-000000000002&fechaDesde=2026-11-01&fechaHasta=2026-12-14" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS -i "$BASE/api/dashboard/estadisticas?delegacionId=no-uuid" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS -i "$BASE/api/dashboard/estadisticas?busqueda=$LONG121" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS -i "$BASE/api/dashboard/estadisticas?fechaDesde=2025-11-01&fechaHasta=2026-11-03" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS -i "$BASE/api/dashboard/estadisticas?fechaDesde=2026-02-29&fechaHasta=2026-02-29" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/dashboard/estadisticas?fechaDesde=2025-11-01&fechaHasta=2026-11-02" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/dashboard/estadisticas?fechaDesde=2024-02-29&fechaHasta=2024-02-29" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/dashboard/estadisticas?periodo=&delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=%20%20" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/dashboard/estadisticas?busqueda=%25" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/dashboard/estadisticas?fechaDesde=2026-11-11&fechaHasta=2026-11-11&busqueda=INC-2026-9932" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/dashboard/estadisticas?fechaDesde=2026-11-10&fechaHasta=2026-11-10&busqueda=INC-2026-9932" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/dashboard/estadisticas?fechaDesde=2026-10-01&fechaHasta=2026-10-31&busqueda=NO_EXISTE_XYZ_999" -H "Authorization: Bearer $TOKEN_SUP"
```

```text
delegacionId=Norte (mes_actual)         -> HTTP 200 | totalIncidentes=3, consumoInventarioPorcentaje=33.8, misionesTotales=5, tiempoPromedioRespuestaMin=60
delegacionId=Sur (2026-11-01..12-14)    -> HTTP 200 | totalIncidentes=16 (Nov:3, Dic:13), consumoInventarioPorcentaje=6.3, misionesTotales=12
delegacionId=no-uuid                    -> HTTP 400 | {"message":"Parámetros de consulta inválidos.","errors":[{"campo":"delegacionId","mensaje":"El identificador de delegación debe ser un UUID válido"}]}
busqueda=<121 chars>                    -> HTTP 400 | {"message":"Parámetros de consulta inválidos.","errors":[{"campo":"busqueda","mensaje":"La búsqueda no puede superar 120 caracteres"}]}
rango 367 días (2025-11-01..2026-11-03) -> HTTP 400 | El rango entre fechaDesde y fechaHasta no puede superar los 366 días.
2026-02-29 (no bisiesto)                -> HTTP 400 | fechaDesde / fechaHasta no corresponde a una fecha de calendario válida.
rango 366 días (2025-11-01..2026-11-02) -> HTTP 200 | totalIncidentes=13, totalRecursos=51
2024-02-29 (bisiesto)                   -> HTTP 200 | totalIncidentes=0, totalRecursos=51
params vacíos                           -> HTTP 200 | periodo="mes_actual", totalIncidentes=23
busqueda=%25                            -> HTTP 200 | totalIncidentes=1, totalRecursos=0
INC-2026-9932 en 2026-11-11             -> HTTP 200 | totalIncidentes=0
INC-2026-9932 en 2026-11-10             -> HTTP 200 | totalIncidentes=1
EmptyState (NO_EXISTE_XYZ_999)          -> HTTP 200 | totalIncidentes=0, misionesTotales=0, totalRecursos=0, tiempoPromedioRespuestaMin=null, alertasBajoStock=[]
```

#### `CP-H45-API-12` y `CP-H45-API-13`: Latencia en vivo, `EXPLAIN ANALYZE` e inspección de OpenAPI

```bash
for p in mes_actual trimestre anio; do
  curl -sS -o /dev/null -w "periodo=$p http=%{http_code} time=%{time_total}s\n" \
    "$BASE/api/dashboard/estadisticas?periodo=$p" -H "Authorization: Bearer $TOKEN_SUP"
done

docker exec grupo1_postgres psql -U sgrai -d sgrai -c "
SET enable_seqscan = off;
EXPLAIN (ANALYZE, COSTS OFF)
SELECT to_char(creado_en AT TIME ZONE 'America/Santiago', 'YYYY-MM'), count(id)::int
FROM incidente
WHERE creado_en >= ('2026-10-01'::timestamp AT TIME ZONE 'America/Santiago')
  AND creado_en < (('2026-12-14'::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago')
GROUP BY 1 ORDER BY 1;
"
```

```text
periodo=mes_actual http=200 time=0.063373s
periodo=trimestre  http=200 time=0.044514s
periodo=anio       http=200 time=0.037542s
(5 ejecuciones consecutivas periodo=anio: 0.020s, 0.028s, 0.016s, 0.020s, 0.014s)

GroupAggregate (actual time=0.263..0.270 rows=2 loops=1)
  Group Key: (to_char((creado_en AT TIME ZONE 'America/Santiago'::text), 'YYYY-MM'::text))
  ->  Sort (actual time=0.252..0.255 rows=31 loops=1)
        ->  Bitmap Heap Scan on incidente (actual time=0.120..0.176 rows=31 loops=1)
              ->  Bitmap Index Scan on idx_incidente_creado_en_delegacion_estado (actual time=0.022..0.022 rows=32 loops=1)
Planning Time: 4.482 ms
Execution Time: 0.417 ms
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (HU-45) | Alcance Backend (`sgrai-api`) | Casos de Prueba Vinculados | Estado de Cumplimiento | Observaciones |
|---|---|---|---|---|
| **CA-1:** Vista `/gestion/dashboard` accesible para rol Supervisor. | Habilitación de datos y permiso RBAC para Supervisor. (La vista React/Next.js `/gestion/dashboard` reside en `sgrai-web`). | `CP-H45-API-01`, `CP-H45-API-02` | 🟢 Cumplido en API | `SUPERVISOR` autenticado accede con `HTTP 200 OK`; otros roles operativos reciben `403`. |
| **CA-2:** Tarjetas de KPIs y gráficos desde Kysely: (1) consumo inventario y alertas `BAJO_STOCK`, (2) incidentes mensuales por tipología y estado, (3) tiempos promedio de respuesta/resolución por delegación. | Consultas agregadas Kysely sobre `recurso`, `incidente` y `mision` en `dashboard-estadisticas.repository.ts` y consolidación en servicio. | `CP-H45-API-04`, `CP-H45-API-05`, `CP-H45-API-06`, `CP-H45-API-12`, `BUG-H45-API-02`, `BUG-H45-API-04`, `BUG-H45-API-05` | 🔴 Parcial / Incumplido | Inventario y tiempos ponderados operativos (`< 500 ms`); bloqueado por duplicación de tipologías (`BUG-H45-API-02`), desalineación de `misionesTotales` (`BUG-H45-API-04`) e inclusión de misiones `RECHAZADA` (`BUG-H45-API-05`). |
| **CA-3:** Barra de filtros superior para segmentar por rango de fechas (`mes_actual`, `trimestre`, `anio`, `personalizado`) y delegación territorial. | Parámetros `periodo`, `fechaDesde`, `fechaHasta`, `delegacionId`, `estado`, `eventoAtpId`, `busqueda` validados con Zod (`DashboardEstadisticasQuerySchema`). | `CP-H45-API-03`, `CP-H45-API-07`, `CP-H45-API-08`, `CP-H45-API-09`, `CP-H45-API-10`, `BUG-H45-API-03`, `BUG-H45-API-04` | 🔴 Parcial / Incumplido | Presets y `delegacionId` funcionan, pero enviar `fechaDesde` sin `fechaHasta` evade la validación de rango invertido y tope de `366` días (`BUG-H45-API-03`). |
| **CA-4:** Diseño responsivo, paleta institucional Valdivia y CSS Modules sin emojis. | N/A directo en `sgrai-api` (responsabilidad de `sgrai-web`); backend provee contrato tipado en OpenAPI `3.0.0`. | `CP-H45-API-13` | 🟢 Cumplido en API (UI en `sgrai-web`) | `GET /openapi.json` expone esquemas y enums tipados para generación en `sgrai-web`. |
| **CA-5:** Estados de carga (`Skeleton`) y estados vacíos (`EmptyState`) sin datos para el rango seleccionado. | Respuesta determinista `HTTP 200 OK` con arreglos vacíos (`[]`), contadores en `0` y promedios en `null` cuando no hay coincidencias (`Skeleton` reside en `sgrai-web`). | `CP-H45-API-11` | 🟢 Cumplido en API | Verificado en vivo con búsqueda inexistente y mes sin incidentes (`2026-10`). |
| **CA-6:** `GET /api/dashboard/estadisticas` requiere permiso RBAC `dashboard:estadisticas:leer` asignado al rol `SUPERVISOR`. | Migración `095_supervisor_permisos_estadisticas.ts` (correlativo adaptado desde `028`), constante en `permisos.constants.ts` y verificación en `route.ts`. | `CP-H45-API-01`, `CP-H45-API-02`, `CP-H45-API-13`, `CP-H45-API-14`, `BUG-H45-API-01` | 🔴 Parcial por `BUG-H45-API-01` | El permiso y validación `401`/`403` funcionan, pero la rama presenta colisión de migración `089_*` y desfase respecto a `origin/develop` (`095` pendiente en `kysely_migration`). |

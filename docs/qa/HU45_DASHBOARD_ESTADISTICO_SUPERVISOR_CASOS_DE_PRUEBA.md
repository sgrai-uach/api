# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-45 — Dashboard Analítico y Estadístico de Gestión para Supervisor (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Reportería y Analítica (`sgrai-api` — `GET /api/dashboard/estadisticas`, `src/modules/reporteria-y-analitica/`, migración `095_supervisor_permisos_estadisticas.ts`).  
> **Historia de Usuario:** HU-45 (Issue #61) — *"Como Supervisor Quiero visualizar un dashboard analítico y estadístico de gestión para monitorear el uso de recursos y el comportamiento de incidentes comunales Para analizar el desempeño global de la respuesta a emergencias, identificar tendencias mensuales y evaluar el consumo de inventario municipal."*  
> **Desarrollador Asignado:** `zetastormy`  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 + TypeScript 5 + Kysely + PostgreSQL 16 + PostGIS 3.4 + Zod 4 + Redis 7 + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/h45-dashboard-estadistico-supervisor` (actualizada con `origin/develop` y correcciones de QA).  
> **Commits Evaluados (Conventional Commits):**
> * `feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)`
> * `docs(api): documentar módulo de reportería, consultas agregadas y permiso dashboard:estadisticas:leer (H45)`
> * `fix(geolocalizacion,reporteria): normalizar query params en posiciones y endurecer paridad H51 en dashboard/estadisticas (BUG-H51-WEB-08)`
> * `chore(git): integrar origin/develop y fixes QA de H48/H51 en H45`
> * `docs(qa): documentar casos de prueba`
> * `fix(db): renumerar migracion duplicada 089_reporte_terreno_detalle_apoyo a 092` (integrado desde `origin/develop`)
> * `fix(reporteria): consolidar tipologias, validar fechaDesde sin fechaHasta, alinear filtros de misiones y excluir rechazadas (H45 QA)`
>
> **Fecha de Auditoría Inicial:** 14/12/2026 (`12:48`–`12:55` CLT)  
> **Fecha de Re-Test Final:** 14/12/2026 (`17:11`–`17:13` CLT)  
> **Estado de Certificación:** 🟢 **CERTIFICADO / APROBADO (0 Defectos Abiertos — 5/5 Hallazgos Corregidos en Re-Test)**

---

## 1. Resumen Ejecutivo

### 1.1 Alcance y Frontera de la Auditoría

Se ejecutó la auditoría forense de código fuente, verificación de sincronización Gitflow frente a `origin/develop`, aplicación e idempotencia de migraciones Kysely (`092`–`095`), análisis estático (`npm run typecheck`, `npm run lint`), compilación productiva (`npm run build`), suites automatizadas Vitest, análisis de planes de ejecución SQL (`EXPLAIN ANALYZE`) en PostgreSQL 16 y pruebas funcionales, RBAC, de límites y rendimiento en vivo sobre el servidor HTTP de `sgrai-api` en la rama `feature/h45-dashboard-estadistico-supervisor`.

En términos de arquitectura modular del sistema:
* El diseño visual de la ruta `/gestion/dashboard`, tarjetas de KPIs, gráficos responsivos con paleta institucional de Valdivia, barra superior de filtros, CSS Modules, estados de carga (`Skeleton`), renderizado de `EmptyState` y pruebas en Testing Library pertenecen al repositorio frontend **`sgrai-web`**.
* En **`sgrai-api`**, el alcance de HU-45 comprende la migración RBAC e índices analíticos (`095_supervisor_permisos_estadisticas.ts` — correlativo asignado en reemplazo de `028`, ya ocupado por `028_mision_hito_bitacora.ts`), la constante y validación del permiso `dashboard:estadisticas:leer`, el Route Handler `GET /api/dashboard/estadisticas`, los esquemas Zod estrictos (`DashboardEstadisticasQuerySchema` y contratos de respuesta), el repositorio de agregaciones Kysely sobre `recurso`, `incidente` y `mision`, la capa de cálculo estadístico, el registro en `GET /openapi.json` y la documentación técnica en `docs/api/` y `docs/database/README.md`.

### 1.2 Dictamen de Re-Test Final (14/12/2026)

Tras la auditoría inicial (`14/12/2026 12:48`–`12:55`), en la cual se levantaron **5 defectos reales** (`BUG-H45-API-01` a `BUG-H45-API-05`), el desarrollador integró `origin/develop` y aplicó el commit de corrección `fix(reporteria): consolidar tipologias, validar fechaDesde sin fechaHasta, alinear filtros de misiones y excluir rechazadas (H45 QA)` junto con sus pruebas unitarias y de ruta de regresión.

En el **Re-Test integral ejecutado el 14/12/2026 (`17:11`–`17:13`)** se verificó la subsanación completa de los **5 hallazgos (`5/5 CORREGIDO`)**:
1. **`BUG-H45-API-01` (Corregido):** La rama integró `origin/develop` eliminando la colisión `089_*` (`089_evento_atp_lectura.ts` y `092_reporte_terreno_detalle_apoyo.ts` coexisten sin duplicidad), incorporó `typecheck` y el endurecimiento OpenAPI/auth de `develop`, `npm run db:migrate` ejecutó sin errores con `093`, `094` y `095` registradas en `kysely_migration`, y `git merge-tree --write-tree origin/develop HEAD` arroja `0` conflictos (solo `1` commit de merge PR #77 posterior en `origin/develop`, cuyo contenido H48 ya estaba integrado).
2. **`BUG-H45-API-02` (Corregido):** `obtenerIncidentesMensualesPorTipologiaRepo` agrupa por `[mesExpr, tipologiaExpr]` proyectando `MAX(tipo_incidente.id::text)::uuid`, y `obtenerDashboardEstadisticasService` consolida por clave normalizada (`normalizarClaveTipologia`) preservando `tipoIncidenteId` catalogado. En vivo (`?periodo=anio`), `2026-09` consolidó `"Anegamiento": 6` e `"Inundación": 6` sin duplicados, e `incidentesPorTipologia` consolidó `"Inundación": 19` (`43.2%`) y `"Anegamiento": 6` (`13.6%`).
3. **`BUG-H45-API-03` (Corregido):** `DashboardEstadisticasQuerySchema` incorpora `validarRangoEfectivoDashboard`, rechazando con `HTTP 400 Bad Request` en vivo `fechaDesde=2026-12-20` (futura), `fechaDesde=2025-01-01`, `fechaDesde=2024-01-01` y `fechaDesde=2025-12-12` (`367` días), mientras acepta `fechaDesde=2025-12-13` (`366` días exactos, `HTTP 200 OK`) y `fechaDesde=2026-11-01` (`HTTP 200 OK`).
4. **`BUG-H45-API-04` (Corregido):** `obtenerConteoMisionesDashboardRepo` filtra por `incidente.estado = filtros.estado` y amplía `busqueda` a `incidente.folio`, `incidente.tipo_afectacion`, `incidente.descripcion`, `incidente.direccion_texto`, `cuadrilla.nombre`, `patrulla_verificadora.nombre`, `evento_prevencion.nombre` y `recuperacion.nombre`. En vivo, `busqueda=FOL-H41-0001` retornó `totalIncidentes: 1` y `misionesTotales: 2` (`misionesCompletadas: 1`); `estado=REPORTADO` en Calle Calle retornó `0` incidentes y `0` misiones; y `estado=RESUELTO` retornó `5` incidentes y `1` misión (`1` completada).
5. **`BUG-H45-API-05` (Corregido):** `obtenerTiemposPorDelegacionRepo` excluye `mision.estado NOT IN ('CANCELADA', 'RECHAZADA')`, validado mediante prueba de SQL compilado en `dashboard-estadisticas.repository.test.ts` y simulación `ROLLBACK` en PostgreSQL 16 retornando `t_resp = NULL` para incidente `REPORTADO` cuya única misión está `RECHAZADA`.

Con `194/194` archivos (`1757/1757` pruebas) en verde, compilación Next.js de producción limpia (`35/35` páginas), `0` errores estáticos y latencias HTTP en vivo de `9.5 ms`–`13.3 ms` en producción (`< 500 ms`), el Pull Request queda **certificado y aprobado para merge hacia `develop`**.

### 1.3 Métricas Consolidadas de Calidad

| Métrica de Calidad | Resultado Ronda 1 (Inicial) | Resultado Ronda 2 (Re-Test) | Estado |
|---|:---:|:---:|---|
| **Total de Casos en Matriz Consolidada** | 19 | **19** (5 Defectos Corregidos + 14 Casos Funcionales, Seguridad, Rendimiento, Contrato y Calidad) | Consolidado |
| **Casos Aprobados (`APROBADO`)** | 14 | **14** | Cumplido |
| **Defectos Corregidos en Re-Test (`CORREGIDO`)** | 0 | **5** (`BUG-H45-API-01` a `BUG-H45-API-05`) | Cumplido |
| **Defectos Abiertos (`ABIERTO`)** | 5 | **0** | Sin bloqueantes |
| **Tasa de Aprobación Final (% Pass)** | 73.7% (Rechazado) | **100.0% (`19/19`)** | 🟢 **APROBADO** |
| **Suites Focalizadas HU-45 / Migración / OpenAPI (Vitest)** | 6 archivos / 24 pruebas | **7 archivos / 28 pruebas (`28/28` en `1.35s`)** | Verde completo |
| **Suite Completa de Regresión (`npm test -- --run`)** | 194 archivos / 1755 pruebas | **194 archivos / 1757 pruebas (`1757/1757` en `15.25s`)** | Sin regresiones |
| **Migraciones Kysely (`npm run db:migrate`)** | `089` duplicada / `095` ausente | **`089_evento_atp_lectura`, `092`, `093`, `094`, `095` aplicadas en `kysely_migration`** | Aplicadas en PostgreSQL 16 |
| **Chequeo Estático y Compilación (`typecheck`, `lint`, `build`)** | 0 errores (`typegen`/`tsc`/`lint`) | **0 errores (`✓ Compiled successfully in 4.9s`, `✓ Finished TypeScript in 4.0s`, `35/35`)** | Limpio |
| **Rendimiento HTTP en Vivo (`GET /api/dashboard/estadisticas`)** | `13.7 ms` – `63.4 ms` (dev) | **`9.5 ms` – `13.3 ms`** en build productivo (`< 500 ms`) | Cumplido |
| **Integración Gitflow (`git merge-tree origin/develop HEAD`)** | 5 detrás (`089` duplicada) | **0 conflictos en `merge-tree` (`092` alineada con `develop`)** | Listo para merge |

---

## 2. Registro Técnico de Defectos

### `BUG-H45-API-01`: Colisión de prefijo numérico en migraciones Kysely (`089_*` duplicado) y desincronización frente a `origin/develop`
* **Severidad:** **ALTA** (Rompía la correlatividad única de migraciones Kysely y omitía correcciones integradas en `develop`).
* **Estado:** 🟢 **CORREGIDO** (Verificado en Re-Test `14/12/2026 17:11`)
* **Archivos Afectados / Intervenidos:**
  * `src/lib/db/migrations/092_reporte_terreno_detalle_apoyo.ts` (renumerada desde `089_reporte_terreno_detalle_apoyo.ts`)
  * `src/lib/db/migrations/__tests__/092_reporte_terreno_detalle_apoyo.test.ts`
  * `package.json`, `src/lib/openapi/index.ts`, `src/app/openapi.json/__tests__/route.test.ts`
* **Descripción del Defecto Original:**
  Existían dos archivos bajo prefijo `089_` (`089_evento_atp_lectura.ts` y `089_reporte_terreno_detalle_apoyo.ts`), la rama estaba `5` commits detrás de `origin/develop` (donde `35d425f` ya había renumerado a `092`) y las migraciones `093`, `094` y `095` no estaban registradas en `kysely_migration`.
* **Solución Implementada y Verificación Re-Test:**
  El commit de merge `Merge remote-tracking branch 'origin/develop' into feature/h45-dashboard-estadistico-supervisor` integró `origin/develop` preservando `092_reporte_terreno_detalle_apoyo.ts` sin duplicidad en `089_*` e incorporando `typecheck` y reglas `BearerAuth` de OpenAPI. En Re-Test, `npm run db:migrate` finalizó exitosamente, `kysely_migration` registra secuencialmente `089_evento_atp_lectura`, `090`, `091`, `092_reporte_terreno_detalle_apoyo`, `093`, `094`, `095_supervisor_permisos_estadisticas` y `097`–`099`, y `git merge-tree --write-tree origin/develop HEAD` resulta limpio (`0` conflictos).

---

### `BUG-H45-API-02`: Duplicación de tipologías idénticas en `incidentesMensuales[].porTipologia` e `incidentesPorTipologia` cuando coexisten incidentes con `tipo_incidente_id` y `tipo_incidente_id IS NULL`
* **Severidad:** **ALTA** (Fragmentaba una misma tipología en múltiples entradas dentro del mismo mes y resumen global).
* **Estado:** 🟢 **CORREGIDO** (Verificado en Re-Test `14/12/2026 17:12`)
* **Archivos Afectados / Intervenidos:**
  * `src/modules/reporteria-y-analitica/dashboard-estadisticas.repository.ts` (`obtenerIncidentesMensualesPorTipologiaRepo`)
  * `src/modules/reporteria-y-analitica/dashboard-estadisticas.service.ts` (`normalizarClaveTipologia`, `obtenerDashboardEstadisticasService`)
  * `src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.service.test.ts`
* **Descripción del Defecto Original:**
  `obtenerIncidentesMensualesPorTipologiaRepo` agrupaba por `tipo_incidente.id` junto a `tipologiaExpr`, y el servicio no consolidaba claves con idéntico texto de tipología, generando entradas duplicadas para `"Inundación"` y `"Anegamiento"` en `2026-09` e `incidentesPorTipologia`.
* **Solución Implementada y Verificación Re-Test:**
  Se modificó el `GROUP BY` SQL a `[mesExpr, tipologiaExpr]` proyectando `MAX(tipo_incidente.id::text)::uuid`, y el servicio consolida tanto `mapaTipologiaPorMes` como `mapaTipologiaGlobal` mediante `normalizarClaveTipologia` preservando el `tipoIncidenteId` catalogado. En vivo (`GET /api/dashboard/estadisticas?periodo=anio`), `2026-09` retornó únicamente `[{"tipologia":"Anegamiento","cantidad":6},{"tipologia":"Inundación","cantidad":6},{"tipologia":"Caída de árbol","cantidad":1}]`, e `incidentesPorTipologia` consolidó `"Inundación"` en `19` (`43.2%`) y `"Anegamiento"` en `6` (`13.6%`). Suite `dashboard-estadisticas.service.test.ts` (`3/3`) aprobada.

---

### `BUG-H45-API-03`: Evasión de validación de rango temporal (`fechaDesde > fechaHasta`, límite `> 366` días y truncamiento a `24` meses) al omitir `fechaHasta`
* **Severidad:** **ALTA** (Permitía rangos invertidos y consultas multianuales sin límite mediante `fechaDesde` sin `fechaHasta`).
* **Estado:** 🟢 **CORREGIDO** (Verificado en Re-Test `14/12/2026 17:13`)
* **Archivos Afectados / Intervenidos:**
  * `src/modules/reporteria-y-analitica/dashboard-estadisticas.schema.ts` (`validarRangoEfectivoDashboard`, `DashboardEstadisticasQuerySchema`)
  * `src/modules/reporteria-y-analitica/dashboard-estadisticas.utils.ts` (`formatearEtiquetaMes`)
  * `src/modules/reporteria-y-analitica/dashboard-estadisticas.service.ts`
  * `src/app/api/dashboard/estadisticas/__tests__/route.test.ts`
  * `docs/api/reporteria-y-analitica.md`
* **Descripción del Defecto Original:**
  `validarRangoFechasSupervisor` omitía validar el límite de `366` días y el orden cronológico cuando `fechaDesde` se enviaba sin `fechaHasta`, aceptando con `HTTP 200 OK` fechas futuras (`2026-12-20`) o rangos de `712` y `1078` días respecto a hoy (`2026-12-14`).
* **Solución Implementada y Verificación Re-Test:**
  Se incorporó `validarRangoEfectivoDashboard` en `DashboardEstadisticasQuerySchema` (validando `[fechaDesde, hoy]` en `America/Santiago`) y `formatearEtiquetaMes`. En vivo sobre `127.0.0.1:3099`, `fechaDesde=2026-12-20`, `2025-01-01`, `2024-01-01` y `2025-12-12` (`367` días) retornaron `HTTP 400 Bad Request`, mientras `2025-12-13` (`366` días exactos) y `2026-11-01` retornaron `HTTP 200 OK`.

---

### `BUG-H45-API-04`: Desalineación de filtros (`estado` ignorado y `busqueda` incompleta) en el cálculo de `misionesTotales` y `misionesCompletadas`
* **Severidad:** **MEDIA** (Inconsistencia entre KPIs de incidentes y KPIs de misiones al filtrar por estado o búsqueda de incidente).
* **Estado:** 🟢 **CORREGIDO** (Verificado en Re-Test `14/12/2026 17:12`)
* **Archivos Afectados / Intervenidos:**
  * `src/modules/reporteria-y-analitica/dashboard-estadisticas.repository.ts` (`obtenerConteoMisionesDashboardRepo`)
  * `src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.repository.test.ts`
* **Descripción del Defecto Original:**
  `obtenerConteoMisionesDashboardRepo` ignoraba `filtros.estado` y omitía `incidente.folio`, `incidente.tipo_afectacion`, `incidente.descripcion`, `incidente.direccion_texto` y nombres de unidades/eventos en `busqueda`.
* **Solución Implementada y Verificación Re-Test:**
  Se aplicó `query.where("incidente.estado", "=", filtros.estado)` y se incorporaron los campos `incidente.folio`, `incidente.tipo_afectacion`, `incidente.descripcion`, `incidente.direccion_texto`, `cuadrilla.nombre`, `patrulla_verificadora.nombre`, `evento_prevencion.nombre` y `recuperacion.nombre` al bloque `ILIKE`. En vivo, `busqueda=FOL-H41-0001` retornó `totalIncidentes: 1`, `misionesTotales: 2`, `misionesCompletadas: 1`; `estado=REPORTADO` en Calle Calle retornó `0` incidentes y `0` misiones; y `estado=RESUELTO` retornó `5` incidentes y `1` misión (`1` completada).

---

### `BUG-H45-API-05`: Inclusión de misiones rechazadas (`mision.estado = 'RECHAZADA'`) en el cálculo de `tiempoPromedioRespuestaMin`
* **Severidad:** **MEDIA** (Contabilizaba misiones rechazadas sin despliegue efectivo como respuesta al incidente).
* **Estado:** 🟢 **CORREGIDO** (Verificado en Re-Test `14/12/2026 17:12`)
* **Archivos Afectados / Intervenidos:**
  * `src/modules/reporteria-y-analitica/dashboard-estadisticas.repository.ts` (`obtenerTiemposPorDelegacionRepo`)
  * `src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.repository.test.ts`
  * `docs/api/reporteria-y-analitica.md`
* **Descripción del Defecto Original:**
  El `LEFT JOIN` a `mision` únicamente excluía `CANCELADA`, incluyendo misiones `RECHAZADA` en `MIN(COALESCE(mision.fecha_inicio, mision.creado_en))`.
* **Solución Implementada y Verificación Re-Test:**
  Se actualizó la condición a `.on("mision.estado", "not in", ["CANCELADA", "RECHAZADA"])` junto a la documentación en `docs/api/reporteria-y-analitica.md` y aserciones en `dashboard-estadisticas.repository.test.ts`. En Re-Test, la prueba SQL compilada valida `not in` sobre `["CANCELADA", "RECHAZADA"]` y la simulación `ROLLBACK` en PostgreSQL 16 confirmó `t_resp = NULL` para incidente `REPORTADO` con única misión `RECHAZADA`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H45-API-01` | Colisión de prefijo `089_*` en migraciones Kysely y desfase frente a `origin/develop` | Integración / BD / Git | Base de Datos / SCM | Alta | Rama `feature/h45-dashboard-estadistico-supervisor` y PostgreSQL 16 con `kysely_migration` | `ls src/lib/db/migrations/089* 092* 095*`, `npm run db:migrate`, `git merge-tree --write-tree origin/develop HEAD` y consulta a `kysely_migration` | `0` prefijos duplicados en `migrations/`, migración `095` registrada en `kysely_migration` y `0` conflictos con `origin/develop` | En Re-Test: `089_evento_atp_lectura.ts` y `092_reporte_terreno_detalle_apoyo.ts` sin duplicidad; `093`, `094` y `095` registradas en `kysely_migration`; `npm run db:migrate` exitoso y `merge-tree` limpio | CORREGIDO | 14/12/2026 12:48 | 14/12/2026 17:11 | fix(db): renumerar migracion duplicada 089_reporte_terreno_detalle_apoyo a 092 |
| `BUG-H45-API-02` | Duplicación de tipologías idénticas en `porTipologia` mensual e `incidentesPorTipologia` por registros sin `tipo_incidente_id` | Funcional / Agregación | Repositorio / Servicio | Alta | Incidentes con `tipo_incidente_id` y 5 incidentes con `tipo_incidente_id IS NULL` (`tipo_afectacion = Inundación / Anegamiento`) en `2026-09` | `GET /api/dashboard/estadisticas?periodo=anio` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | Cada tipología aparece consolidada una sola vez por mes y en el resumen global (`Inundación: 19 / 43.2%`, `Anegamiento: 6 / 13.6%`) | En Re-Test: `2026-09` retorna `[{"tipologia":"Anegamiento","cantidad":6},{"tipologia":"Inundación","cantidad":6},{"tipologia":"Caída de árbol","cantidad":1}]` e `incidentesPorTipologia` consolida `Inundación` (`19` / `43.2%`) y `Anegamiento` (`6` / `13.6%`); `3/3` tests en `service.test.ts` | CORREGIDO | 14/12/2026 12:49 | 14/12/2026 17:12 | fix(reporteria): consolidar tipologias, validar fechaDesde sin fechaHasta, alinear filtros de misiones y excluir rechazadas (H45 QA) |
| `BUG-H45-API-03` | Evasión de validación `fechaDesde <= fechaHasta` y límite `366` días al omitir `fechaHasta` | Límite / Validación | Schema / Utils | Alta | Endpoint activo con fecha actual `2026-12-14` en `America/Santiago` | `fechaDesde=2026-12-20`, `2025-01-01`, `2024-01-01`, `2025-12-12` (`367d`) vs `2025-12-13` (`366d`) y `2026-11-01` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | `HTTP 400 Bad Request` cuando `fechaDesde > hoy` o rango efectivo `> 366` días; `HTTP 200 OK` dentro de `366` días | En Re-Test: `2026-12-20`, `2025-01-01`, `2024-01-01` y `2025-12-12` responden `HTTP 400`; `2025-12-13` (`200 OK`, `44` inc) y `2026-11-01` (`200 OK`, `31` inc) conformes | CORREGIDO | 14/12/2026 12:49 | 14/12/2026 17:13 | fix(reporteria): consolidar tipologias, validar fechaDesde sin fechaHasta, alinear filtros de misiones y excluir rechazadas (H45 QA) |
| `BUG-H45-API-04` | Desalineación de filtros `estado` y `busqueda` en KPI `misionesTotales` / `misionesCompletadas` | Funcional / Consistencia | Repositorio / SQL | Media | Incidente `INC-H41-QA-001` (`folio: FOL-H41-0001`) con 2 misiones y Delegación Calle Calle sin incidentes `REPORTADO` | `GET /api/dashboard/estadisticas?busqueda=FOL-H41-0001`, `?estado=REPORTADO&delegacionId=30000000-0000-4000-8000-000000000004` y `?estado=RESUELTO` | `busqueda=FOL-H41-0001` contabiliza las 2 misiones del incidente y `estado` filtra coherentemente misiones vinculadas a incidentes en ese estado | En Re-Test: `FOL-H41-0001` retorna `totalIncidentes: 1`, `misionesTotales: 2`, `misionesCompletadas: 1`; `REPORTADO` en Calle Calle retorna `0`/`0`; `RESUELTO` retorna `5` inc / `1` misión (`1` completada) | CORREGIDO | 14/12/2026 12:50 | 14/12/2026 17:12 | fix(reporteria): consolidar tipologias, validar fechaDesde sin fechaHasta, alinear filtros de misiones y excluir rechazadas (H45 QA) |
| `BUG-H45-API-05` | Inclusión de misiones rechazadas (`RECHAZADA`) en cálculo de `tiempoPromedioRespuestaMin` | Negocio / ICS | Repositorio / SQL | Media | Transacción `ROLLBACK` en PostgreSQL con incidente `REPORTADO` y única misión en estado `RECHAZADA` (`fecha_inicio = NULL`) | Simulación SQL en PostgreSQL 16 con `INC-QA-REJ-01` (`10:00Z`) y `MIS-QA-REJ-01` (`RECHAZADA`) + `dashboard-estadisticas.repository.test.ts` | Excluir misiones `CANCELADA` y `RECHAZADA` reportando `tiempo_respuesta_min = NULL` | En Re-Test: `LEFT JOIN` excluye `["CANCELADA", "RECHAZADA"]`, simulación SQL retorna `t_resp = NULL` y test de repositorio aprobado | CORREGIDO | 14/12/2026 12:51 | 14/12/2026 17:12 | fix(reporteria): consolidar tipologias, validar fechaDesde sin fechaHasta, alinear filtros de misiones y excluir rechazadas (H45 QA) |
| `CP-H45-API-01` | Bloqueo `401 Unauthorized` ante ausencia de token, token inválido o uso exclusivo de cabecera heredada `x-user-id` | Seguridad / Auth | Route Handler | Crítica | Servidor API activo en `NODE_ENV=production` | `GET /api/dashboard/estadisticas` sin headers; con `Authorization: Bearer token.invalido.123`; y con `x-user-id: 00000000-0000-4000-8000-000000000010` | `HTTP 401 Unauthorized` en los 3 escenarios impidiendo acceso anónimo o bypass por cabecera | Los 3 escenarios retornaron `HTTP 401 Unauthorized` (re-verificados sin token y solo `x-user-id` en Re-Test productivo) | APROBADO | 14/12/2026 12:50 | 14/12/2026 17:12 | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-02` | Control RBAC `dashboard:estadisticas:leer` por perfil (`200` Supervisor/Admin vs `403` resto de roles) | Seguridad / RBAC | Route / AuthService | Crítica | Usuarios semilla activos de los 7 roles del sistema y migración `095` aplicada en `rol_permiso` | `GET /api/dashboard/estadisticas` con tokens JWT de `supervisor`, `admin`, `encargado`, `callcenter`, `pedro.patrulla`, `delegado`, `asistente.social` | `HTTP 200 OK` para `SUPERVISOR` y `ADMIN`; `HTTP 403 Forbidden` (`dashboard:estadisticas:leer`) para los 5 roles operativos | Re-Test en vivo confirma `200` para `supervisor` y `admin`, y `403 Forbidden` exacto para los 5 perfiles restantes | APROBADO | 14/12/2026 12:50 | 14/12/2026 17:13 | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-03` | Evaluación de presets temporales (`mes_actual` por defecto, `trimestre` y `anio`) en zona `America/Santiago` | Funcional / Temporal | Utils / Servicio | Crítica | Fecha del sistema `2026-12-14` CLT y datos históricos en Sep, Nov y Dic 2026 | `GET /api/dashboard/estadisticas` (sin `periodo`), `?periodo=trimestre` y `?periodo=anio` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | `mes_actual` (`2026-12-01..14`, `23` inc), `trimestre` (`2026-10-01..12-14`, `31` inc), `anio` (`2026-01-01..12-14`, `44` inc) | Todos los presets resolvieron rangos exactos bajo `America/Santiago` (`23`, `31` y `44` incidentes; re-verificados en Re-Test) | APROBADO | 14/12/2026 12:49 | 14/12/2026 17:12 | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-04` | Cálculo de consumo de inventario, disponibilidad por delegación y alertas `BAJO_STOCK` ordenadas | Funcional / Negocio | Servicio / Utils | Crítica | 51 recursos activos en PostgreSQL (`6478` unidades totales, `680` en uso) | `GET /api/dashboard/estadisticas` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | Porcentaje consumo `10.5%`, clasificación por estado (`DISPONIBLE: 46`, `BAJO_STOCK: 5`), 5 alertas `BAJO_STOCK` ordenadas por menor disponibilidad | Respuesta exacta: `porcentajeConsumo: 10.5`, `totalUnidadesDisponible: 5798`, `alertasBajoStock` con 5 ítems ordenados (`1..4` disponibles) | APROBADO | 14/12/2026 12:48 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-05` | Series continuas mensuales (`incidentesMensuales`) rellenando meses vacíos y desglose `porEstado` | Funcional / Agregación | Servicio / Kysely | Alta | Rango `trimestre` (`2026-10` a `2026-12`) con `0` incidentes en octubre 2026 | `GET /api/dashboard/estadisticas?periodo=trimestre` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | Arreglo continuo `["2026-10", "2026-11", "2026-12"]` con totales `0`, `8`, `23` y suma exacta por estado (`31`) | `incidentesMensuales` contiene `2026-10` (`total: 0`), `2026-11` (`8`) y `2026-12` (`23`), consistente con `incidentesPorEstado` | APROBADO | 14/12/2026 12:49 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-06` | Cálculo de tiempos promedio de respuesta y resolución por delegación y promedio ponderado global | Funcional / Cálculo | Repositorio / Servicio | Crítica | Incidentes y misiones reales en diciembre 2026 con distintos tamaños muestrales por delegación | `GET /api/dashboard/estadisticas` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | Promedios por delegación y ponderado global: Sur (`28` min / `411` min), Costa (`20` / `null`), Norte (`60` / `null`), Calle Calle (`60` / `240`) → global `37.8` / `376.8` | Valores exactos verificados: `(28*5 + 20*1 + 60*2 + 60*1)/9 = 37.8 min` y `(411*4 + 240*1)/5 = 376.8 min` | APROBADO | 14/12/2026 12:48 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-07` | Segmentación por `delegacionId` y combinación conjuntiva `AND` con rango personalizado | Funcional / Filtros | Endpoint / BD | Alta | Datos en Delegación Norte (`...0001`) y Delegación Sur (`...0002`) | `GET /api/dashboard/estadisticas?delegacionId=30000000-0000-4000-8000-000000000001` y `?periodo=personalizado&delegacionId=30000000-0000-4000-8000-000000000002&fechaDesde=2026-11-01&fechaHasta=2026-12-14` | Todas las secciones (inventario, series mensuales, tiempos y misiones) restringidas a la jurisdicción y ventana solicitada | Norte (`3` inc, `9` rec, `33.8%`, `60` min); Sur Nov-Dic (`16` inc: `3` Nov + `13` Dic, `6.3%`, `12` misiones) | APROBADO | 14/12/2026 12:51 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-08` | Filtrado por `eventoAtpId` válido (`200 OK`) e inválido (`400 Bad Request`) | Integración / Validación | Route / Zod / SQL | Media | Evento ATP `7a620000-0000-4000-8000-000000000001` existente en BD | `GET /api/dashboard/estadisticas?periodo=anio&eventoAtpId=7a620000-0000-4000-8000-000000000001` y `?eventoAtpId=no-uuid` | `HTTP 200 OK` filtrando incidentes/misiones por Evento ATP; `HTTP 400 Bad Request` para UUID inválido | UUID válido retorna `HTTP 200 OK` (`totalIncidentes: 0`, `misionesTotales: 0` sin vínculos en seed); `no-uuid` retorna `HTTP 400` | APROBADO | 14/12/2026 12:50 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-09` | Validación estricta Zod de parámetros inválidos y cotas límite (`366` días, bisiesto `2024-02-29` vs `2026-02-29`) | Límite / Validación | Schema / Route | Alta | Token JWT `SUPERVISOR` válido | `delegacionId=no-uuid`, `estado=INVALIDO`, `periodo=semanal`, `busqueda=<121 chars>`, `367` días vs `366` días, `2026-02-29` vs `2024-02-29` | `HTTP 400 Bad Request` en formatos/rangos inválidos y `HTTP 200 OK` en `366` días y `2024-02-29` | Los 6 casos inválidos retornaron `HTTP 400`; `366` días (`totalIncidentes: 13`) y `2024-02-29` (`0`) retornaron `HTTP 200 OK` | APROBADO | 14/12/2026 12:51 | - | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-10` | Tolerancia a query params vacíos (`normalizarQueryParams`) y sanitización de comodines `ILIKE` (`%25`) | Robustez / Seguridad | Route / Repositorio | Alta | Token JWT `SUPERVISOR` e incidente con texto `"100%"` literal en BD | `GET /api/dashboard/estadisticas?periodo=&delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=%20%20` y `?busqueda=%25` | `HTTP 200 OK` aplicando defaults ante parámetros vacíos y coincidencia literal de `%` sin expandir a toda la tabla | Params vacíos retornan `HTTP 200 OK` (re-verificado en Re-Test); `busqueda=%25` retorna `totalIncidentes: 1` y `totalRecursos: 0` | APROBADO | 14/12/2026 12:50 | 14/12/2026 17:12 | fix(geolocalizacion,reporteria): normalizar query params en posiciones y endurecer paridad H51 en dashboard/estadisticas (BUG-H51-WEB-08) |
| `CP-H45-API-11` | Precisión horaria en `America/Santiago` (`INC-2026-9932`) y estructura vacía para `EmptyState` (`total: 0`) | Negocio / Contrato | Repositorio / Servicio | Alta | Incidente `INC-2026-9932` (`2026-11-10 18:39` CLT) y búsqueda sin resultados | `?fechaDesde=2026-11-11&fechaHasta=2026-11-11&busqueda=INC-2026-9932`, `?fechaDesde=2026-11-10...` y `?fechaDesde=2026-10-01&fechaHasta=2026-10-31&busqueda=NO_EXISTE_XYZ_999` | Excluir `INC-2026-9932` el `11/11` e incluirlo el `10/11`; retornar `HTTP 200 OK` con colecciones vacías y promedios `null` sin coincidencias | `11/11` retorna `totalIncidentes: 0`, `10/11` retorna `1`; `EmptyState` retorna `HTTP 200 OK` con arreglos `[]` y tiempos `null` | APROBADO | 14/12/2026 12:51 | - | fix(geolocalizacion,reporteria): normalizar query params en posiciones y endurecer paridad H51 en dashboard/estadisticas (BUG-H51-WEB-08) |
| `CP-H45-API-12` | Rendimiento `< 500 ms` y uso de índices analíticos en PostgreSQL 16 (`EXPLAIN ANALYZE`) | Rendimiento / BD | API / PostgreSQL | Crítica | Servidor `sgrai-api` y PostgreSQL 16 con índices `094` y `095` creados | `GET /api/dashboard/estadisticas?periodo={mes_actual,trimestre,anio}` en producción + `EXPLAIN (ANALYZE, COSTS OFF)` sobre `incidente` y `mision` | Tiempo total `< 500 ms` y uso de `idx_incidente_creado_en_delegacion_estado` e `idx_mision_incidente_estado_fechas` | En Re-Test productivo: `mes_actual` `12.2 ms`, `trimestre` `13.3 ms`, `anio` `9.5 ms` (`< 500 ms`); `Bitmap Index Scan` en `0.417 ms` y `0.603 ms` | APROBADO | 14/12/2026 12:52 | 14/12/2026 17:12 | feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45) |
| `CP-H45-API-13` | Contrato OpenAPI `3.0.0` (`GET /openapi.json`) y documentación técnica (`docs/api/` y `docs/database/README.md`) | Contrato / Docs | OpenAPI / Docs | Alta | Servidor en ejecución y archivos `docs/api/reporteria-y-analitica.md`, `seguridad.md`, `estandar-filtros-listados.md` y `docs/database/README.md` | `GET /openapi.json` y `src/app/openapi.json/__tests__/route.test.ts` | Operación `/api/dashboard/estadisticas` con `BearerAuth`, 7 query params y 11 esquemas registrados; docs sincronizadas | Spec en Re-Test: `openapi=3.0.0`, `version=0.14.0`, `hasPath=true`, `params=7`, prueba OpenAPI aprobada y `docs/` actualizadas | APROBADO | 14/12/2026 12:51 | 14/12/2026 17:12 | docs(api): documentar módulo de reportería, consultas agregadas y permiso dashboard:estadisticas:leer (H45) |
| `CP-H45-API-14` | Ejecución completa de suites Vitest, `npm run typecheck`, `npm run lint` y `npm run build` | Automatización / Calidad Estática | Unitaria / Sistema | Crítica | Workspace `sgrai-api` con dependencias instaladas | `npx vitest run` (7 archivos), `npm test -- --run`, `npm run typecheck && npm run lint`, `npm run build` | 100% de pruebas en verde, `0` errores estáticos y build productivo limpio | En Re-Test: `28/28` en 7 archivos (`1.35s`), `1757/1757` en 194 archivos (`15.25s`), `0` errores `typecheck`/`lint` y `next build` exitoso (`35/35`) | APROBADO | 14/12/2026 12:49 | 14/12/2026 17:12 | fix(reporteria): consolidar tipologias, validar fechaDesde sin fechaHasta, alinear filtros de misiones y excluir rechazadas (H45 QA) |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H45-API-01	Colisión de prefijo 089_* en migraciones Kysely y desfase frente a origin/develop	Integración / BD / Git	Base de Datos / SCM	Alta	Rama feature/h45-dashboard-estadistico-supervisor y PostgreSQL 16 con kysely_migration	ls src/lib/db/migrations/089* 092* 095*, npm run db:migrate, git merge-tree --write-tree origin/develop HEAD y consulta a kysely_migration	0 prefijos duplicados en migrations/, migración 095 registrada en kysely_migration y 0 conflictos con origin/develop	En Re-Test: 089_evento_atp_lectura.ts y 092_reporte_terreno_detalle_apoyo.ts sin duplicidad; 093, 094 y 095 registradas en kysely_migration; npm run db:migrate exitoso y merge-tree limpio	CORREGIDO	14/12/2026 12:48	14/12/2026 17:11	fix(db): renumerar migracion duplicada 089_reporte_terreno_detalle_apoyo a 092
BUG-H45-API-02	Duplicación de tipologías idénticas en porTipologia mensual e incidentesPorTipologia por registros sin tipo_incidente_id	Funcional / Agregación	Repositorio / Servicio	Alta	Incidentes con tipo_incidente_id y 5 incidentes con tipo_incidente_id IS NULL (tipo_afectacion = Inundación / Anegamiento) en 2026-09	GET /api/dashboard/estadisticas?periodo=anio [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	Cada tipología aparece consolidada una sola vez por mes y en el resumen global (Inundación: 19 / 43.2%, Anegamiento: 6 / 13.6%)	En Re-Test: 2026-09 retorna [{"tipologia":"Anegamiento","cantidad":6},{"tipologia":"Inundación","cantidad":6},{"tipologia":"Caída de árbol","cantidad":1}] e incidentesPorTipologia consolida Inundación (19 / 43.2%) y Anegamiento (6 / 13.6%); 3/3 tests en service.test.ts	CORREGIDO	14/12/2026 12:49	14/12/2026 17:12	fix(reporteria): consolidar tipologias, validar fechaDesde sin fechaHasta, alinear filtros de misiones y excluir rechazadas (H45 QA)
BUG-H45-API-03	Evasión de validación fechaDesde <= fechaHasta y límite 366 días al omitir fechaHasta	Límite / Validación	Schema / Utils	Alta	Endpoint activo con fecha actual 2026-12-14 en America/Santiago	fechaDesde=2026-12-20, 2025-01-01, 2024-01-01, 2025-12-12 (367d) vs 2025-12-13 (366d) y 2026-11-01 [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 400 Bad Request cuando fechaDesde > hoy o rango efectivo > 366 días; HTTP 200 OK dentro de 366 días	En Re-Test: 2026-12-20, 2025-01-01, 2024-01-01 y 2025-12-12 responden HTTP 400; 2025-12-13 (200 OK, 44 inc) y 2026-11-01 (200 OK, 31 inc) conformes	CORREGIDO	14/12/2026 12:49	14/12/2026 17:13	fix(reporteria): consolidar tipologias, validar fechaDesde sin fechaHasta, alinear filtros de misiones y excluir rechazadas (H45 QA)
BUG-H45-API-04	Desalineación de filtros estado y busqueda en KPI misionesTotales / misionesCompletadas	Funcional / Consistencia	Repositorio / SQL	Media	Incidente INC-H41-QA-001 (folio: FOL-H41-0001) con 2 misiones y Delegación Calle Calle sin incidentes REPORTADO	GET /api/dashboard/estadisticas?busqueda=FOL-H41-0001, ?estado=REPORTADO&delegacionId=30000000-0000-4000-8000-000000000004 y ?estado=RESUELTO	busqueda=FOL-H41-0001 contabiliza las 2 misiones del incidente y estado filtra coherentemente misiones vinculadas a incidentes en ese estado	En Re-Test: FOL-H41-0001 retorna totalIncidentes: 1, misionesTotales: 2, misionesCompletadas: 1; REPORTADO en Calle Calle retorna 0/0; RESUELTO retorna 5 inc / 1 misión (1 completada)	CORREGIDO	14/12/2026 12:50	14/12/2026 17:12	fix(reporteria): consolidar tipologias, validar fechaDesde sin fechaHasta, alinear filtros de misiones y excluir rechazadas (H45 QA)
BUG-H45-API-05	Inclusión de misiones rechazadas (RECHAZADA) en cálculo de tiempoPromedioRespuestaMin	Negocio / ICS	Repositorio / SQL	Media	Transacción ROLLBACK en PostgreSQL con incidente REPORTADO y única misión en estado RECHAZADA (fecha_inicio = NULL)	Simulación SQL en PostgreSQL 16 con INC-QA-REJ-01 (10:00Z) y MIS-QA-REJ-01 (RECHAZADA) + dashboard-estadisticas.repository.test.ts	Excluir misiones CANCELADA y RECHAZADA reportando tiempo_respuesta_min = NULL	En Re-Test: LEFT JOIN excluye ["CANCELADA", "RECHAZADA"], simulación SQL retorna t_resp = NULL y test de repositorio aprobado	CORREGIDO	14/12/2026 12:51	14/12/2026 17:12	fix(reporteria): consolidar tipologias, validar fechaDesde sin fechaHasta, alinear filtros de misiones y excluir rechazadas (H45 QA)
CP-H45-API-01	Bloqueo 401 Unauthorized ante ausencia de token, token inválido o uso exclusivo de cabecera heredada x-user-id	Seguridad / Auth	Route Handler	Crítica	Servidor API activo en NODE_ENV=production	GET /api/dashboard/estadisticas sin headers; con Authorization: Bearer token.invalido.123; y con x-user-id: 00000000-0000-4000-8000-000000000010	HTTP 401 Unauthorized en los 3 escenarios impidiendo acceso anónimo o bypass por cabecera	Los 3 escenarios retornaron HTTP 401 Unauthorized (re-verificados sin token y solo x-user-id en Re-Test productivo)	APROBADO	14/12/2026 12:50	14/12/2026 17:12	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-02	Control RBAC dashboard:estadisticas:leer por perfil (200 Supervisor/Admin vs 403 resto de roles)	Seguridad / RBAC	Route / AuthService	Crítica	Usuarios semilla activos de los 7 roles del sistema y migración 095 aplicada en rol_permiso	GET /api/dashboard/estadisticas con tokens JWT de supervisor, admin, encargado, callcenter, pedro.patrulla, delegado, asistente.social	HTTP 200 OK para SUPERVISOR y ADMIN; HTTP 403 Forbidden (dashboard:estadisticas:leer) para los 5 roles operativos	Re-Test en vivo confirma 200 para supervisor y admin, y 403 Forbidden exacto para los 5 perfiles restantes	APROBADO	14/12/2026 12:50	14/12/2026 17:13	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-03	Evaluación de presets temporales (mes_actual por defecto, trimestre y anio) en zona America/Santiago	Funcional / Temporal	Utils / Servicio	Crítica	Fecha del sistema 2026-12-14 CLT y datos históricos en Sep, Nov y Dic 2026	GET /api/dashboard/estadisticas (sin periodo), ?periodo=trimestre y ?periodo=anio [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	mes_actual (2026-12-01..14, 23 inc), trimestre (2026-10-01..12-14, 31 inc), anio (2026-01-01..12-14, 44 inc)	Todos los presets resolvieron rangos exactos bajo America/Santiago (23, 31 y 44 incidentes; re-verificados en Re-Test)	APROBADO	14/12/2026 12:49	14/12/2026 17:12	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-04	Cálculo de consumo de inventario, disponibilidad por delegación y alertas BAJO_STOCK ordenadas	Funcional / Negocio	Servicio / Utils	Crítica	51 recursos activos en PostgreSQL (6478 unidades totales, 680 en uso)	GET /api/dashboard/estadisticas [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	Porcentaje consumo 10.5%, clasificación por estado (DISPONIBLE: 46, BAJO_STOCK: 5), 5 alertas BAJO_STOCK ordenadas por menor disponibilidad	Respuesta exacta: porcentajeConsumo: 10.5, totalUnidadesDisponible: 5798, alertasBajoStock con 5 ítems ordenados (1..4 disponibles)	APROBADO	14/12/2026 12:48	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-05	Series continuas mensuales (incidentesMensuales) rellenando meses vacíos y desglose porEstado	Funcional / Agregación	Servicio / Kysely	Alta	Rango trimestre (2026-10 a 2026-12) con 0 incidentes en octubre 2026	GET /api/dashboard/estadisticas?periodo=trimestre [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	Arreglo continuo ["2026-10", "2026-11", "2026-12"] con totales 0, 8, 23 y suma exacta por estado (31)	incidentesMensuales contiene 2026-10 (total: 0), 2026-11 (8) y 2026-12 (23), consistente con incidentesPorEstado	APROBADO	14/12/2026 12:49	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-06	Cálculo de tiempos promedio de respuesta y resolución por delegación y promedio ponderado global	Funcional / Cálculo	Repositorio / Servicio	Crítica	Incidentes y misiones reales en diciembre 2026 con distintos tamaños muestrales por delegación	GET /api/dashboard/estadisticas [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	Promedios por delegación y ponderado global: Sur (28 min / 411 min), Costa (20 / null), Norte (60 / null), Calle Calle (60 / 240) -> global 37.8 / 376.8	Valores exactos verificados: (28*5 + 20*1 + 60*2 + 60*1)/9 = 37.8 min y (411*4 + 240*1)/5 = 376.8 min	APROBADO	14/12/2026 12:48	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-07	Segmentación por delegacionId y combinación conjuntiva AND con rango personalizado	Funcional / Filtros	Endpoint / BD	Alta	Datos en Delegación Norte (...0001) y Delegación Sur (...0002)	GET /api/dashboard/estadisticas?delegacionId=30000000-0000-4000-8000-000000000001 y ?periodo=personalizado&delegacionId=30000000-0000-4000-8000-000000000002&fechaDesde=2026-11-01&fechaHasta=2026-12-14	Todas las secciones (inventario, series mensuales, tiempos y misiones) restringidas a la jurisdicción y ventana solicitada	Norte (3 inc, 9 rec, 33.8%, 60 min); Sur Nov-Dic (16 inc: 3 Nov + 13 Dic, 6.3%, 12 misiones)	APROBADO	14/12/2026 12:51	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-08	Filtrado por eventoAtpId válido (200 OK) e inválido (400 Bad Request)	Integración / Validación	Route / Zod / SQL	Media	Evento ATP 7a620000-0000-4000-8000-000000000001 existente en BD	GET /api/dashboard/estadisticas?periodo=anio&eventoAtpId=7a620000-0000-4000-8000-000000000001 y ?eventoAtpId=no-uuid	HTTP 200 OK filtrando incidentes/misiones por Evento ATP; HTTP 400 Bad Request para UUID inválido	UUID válido retorna HTTP 200 OK (totalIncidentes: 0, misionesTotales: 0 sin vínculos en seed); no-uuid retorna HTTP 400	APROBADO	14/12/2026 12:50	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-09	Validación estricta Zod de parámetros inválidos y cotas límite (366 días, bisiesto 2024-02-29 vs 2026-02-29)	Límite / Validación	Schema / Route	Alta	Token JWT SUPERVISOR válido	delegacionId=no-uuid, estado=INVALIDO, periodo=semanal, busqueda=<121 chars>, 367 días vs 366 días, 2026-02-29 vs 2024-02-29	HTTP 400 Bad Request en formatos/rangos inválidos y HTTP 200 OK en 366 días y 2024-02-29	Los 6 casos inválidos retornaron HTTP 400; 366 días (totalIncidentes: 13) y 2024-02-29 (0) retornaron HTTP 200 OK	APROBADO	14/12/2026 12:51	-	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-10	Tolerancia a query params vacíos (normalizarQueryParams) y sanitización de comodines ILIKE (%25)	Robustez / Seguridad	Route / Repositorio	Alta	Token JWT SUPERVISOR e incidente con texto "100%" literal en BD	GET /api/dashboard/estadisticas?periodo=&delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=%20%20 y ?busqueda=%25	HTTP 200 OK aplicando defaults ante parámetros vacíos y coincidencia literal de % sin expandir a toda la tabla	Params vacíos retornan HTTP 200 OK (re-verificado en Re-Test); busqueda=%25 retorna totalIncidentes: 1 y totalRecursos: 0	APROBADO	14/12/2026 12:50	14/12/2026 17:12	fix(geolocalizacion,reporteria): normalizar query params en posiciones y endurecer paridad H51 en dashboard/estadisticas (BUG-H51-WEB-08)
CP-H45-API-11	Precisión horaria en America/Santiago (INC-2026-9932) y estructura vacía para EmptyState (total: 0)	Negocio / Contrato	Repositorio / Servicio	Alta	Incidente INC-2026-9932 (2026-11-10 18:39 CLT) y búsqueda sin resultados	?fechaDesde=2026-11-11&fechaHasta=2026-11-11&busqueda=INC-2026-9932, ?fechaDesde=2026-11-10... y ?fechaDesde=2026-10-01&fechaHasta=2026-10-31&busqueda=NO_EXISTE_XYZ_999	Excluir INC-2026-9932 el 11/11 e incluirlo el 10/11; retornar HTTP 200 OK con colecciones vacías y promedios null sin coincidencias	11/11 retorna totalIncidentes: 0, 10/11 retorna 1; EmptyState retorna HTTP 200 OK con arreglos [] y tiempos null	APROBADO	14/12/2026 12:51	-	fix(geolocalizacion,reporteria): normalizar query params en posiciones y endurecer paridad H51 en dashboard/estadisticas (BUG-H51-WEB-08)
CP-H45-API-12	Rendimiento < 500 ms y uso de índices analíticos en PostgreSQL 16 (EXPLAIN ANALYZE)	Rendimiento / BD	API / PostgreSQL	Crítica	Servidor sgrai-api y PostgreSQL 16 con índices 094 y 095 creados	GET /api/dashboard/estadisticas?periodo={mes_actual,trimestre,anio} en producción + EXPLAIN (ANALYZE, COSTS OFF) sobre incidente y mision	Tiempo total < 500 ms y uso de idx_incidente_creado_en_delegacion_estado e idx_mision_incidente_estado_fechas	En Re-Test productivo: mes_actual 12.2 ms, trimestre 13.3 ms, anio 9.5 ms (< 500 ms); Bitmap Index Scan en 0.417 ms y 0.603 ms	APROBADO	14/12/2026 12:52	14/12/2026 17:12	feat(reporteria): implementar endpoint GET /api/dashboard/estadisticas, migración 095 RBAC y OpenAPI (H45)
CP-H45-API-13	Contrato OpenAPI 3.0.0 (GET /openapi.json) y documentación técnica (docs/api/ y docs/database/README.md)	Contrato / Docs	OpenAPI / Docs	Alta	Servidor en ejecución y archivos docs/api/reporteria-y-analitica.md, seguridad.md, estandar-filtros-listados.md y docs/database/README.md	GET /openapi.json y src/app/openapi.json/__tests__/route.test.ts	Operación /api/dashboard/estadisticas con BearerAuth, 7 query params y 11 esquemas registrados; docs sincronizadas	Spec en Re-Test: openapi=3.0.0, version=0.14.0, hasPath=true, params=7, prueba OpenAPI aprobada y docs/ actualizadas	APROBADO	14/12/2026 12:51	14/12/2026 17:12	docs(api): documentar módulo de reportería, consultas agregadas y permiso dashboard:estadisticas:leer (H45)
CP-H45-API-14	Ejecución completa de suites Vitest, npm run typecheck, npm run lint y npm run build	Automatización / Calidad Estática	Unitaria / Sistema	Crítica	Workspace sgrai-api con dependencias instaladas	npx vitest run (7 archivos), npm test -- --run, npm run typecheck && npm run lint, npm run build	100% de pruebas en verde, 0 errores estáticos y build productivo limpio	En Re-Test: 28/28 en 7 archivos (1.35s), 1757/1757 en 194 archivos (15.25s), 0 errores typecheck/lint y next build exitoso (35/35)	APROBADO	14/12/2026 12:49	14/12/2026 17:12	fix(reporteria): consolidar tipologias, validar fechaDesde sin fechaHasta, alinear filtros de misiones y excluir rechazadas (H45 QA)
```

---

## 5. Guía de Ejecución y Evidencias Paso a Paso (Re-Test Final)

### 5.1. Suite Automatizada Vitest, Análisis Estático y Build de Producción (`CP-H45-API-14`)

```bash
npx vitest run \
  src/app/api/dashboard/estadisticas/__tests__/route.test.ts \
  src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.repository.test.ts \
  src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.service.test.ts \
  src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.utils.test.ts \
  src/lib/db/migrations/__tests__/095_supervisor_permisos_estadisticas.test.ts \
  src/lib/db/migrations/__tests__/092_reporte_terreno_detalle_apoyo.test.ts \
  src/app/openapi.json/__tests__/route.test.ts

npm test -- --run
npm run typecheck && npm run lint
npm run build
```

```text
 ✓ src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.utils.test.ts (10 tests) 31ms
 ✓ src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.service.test.ts (3 tests) 37ms
 ✓ src/lib/db/migrations/__tests__/092_reporte_terreno_detalle_apoyo.test.ts (2 tests) 4ms
 ✓ src/lib/db/migrations/__tests__/095_supervisor_permisos_estadisticas.test.ts (3 tests) 5ms
 ✓ src/modules/reporteria-y-analitica/__tests__/dashboard-estadisticas.repository.test.ts (1 test) 9ms
 ✓ src/app/api/dashboard/estadisticas/__tests__/route.test.ts (8 tests) 41ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 236ms

 Test Files  7 passed (7)
      Tests  28 passed (28)
   Duration  1.35s

 Test Files  194 passed (194)
      Tests  1757 passed (1757)
   Duration  15.25s

✓ Types generated successfully
tsc --noEmit -> exit code 0
eslint       -> exit code 0
✓ Compiled successfully in 4.9s
✓ Finished TypeScript in 4.0s
✓ Generating static pages using 15 workers (35/35) in 196ms
```

Para ejecutar pruebas focalizadas por nombre:

```bash
npm test -- -t "obtenerDashboardEstadisticasService"
npm test -- -t "GET /api/dashboard/estadisticas"
```

---

### 5.2. Verificación de Integración Gitflow y Migraciones Kysely (`BUG-H45-API-01`)

```bash
git merge-tree --write-tree origin/develop HEAD
ls -la src/lib/db/migrations/089* src/lib/db/migrations/092* src/lib/db/migrations/093* src/lib/db/migrations/094* src/lib/db/migrations/095*
npm run db:migrate
docker exec grupo1_postgres psql -U sgrai -d sgrai -c \
  "SELECT name, timestamp FROM kysely_migration WHERE name >= '089' ORDER BY name;"
```

```text
d665b6cdcd3d2fae04cb88ae948a251df4e8d510 (0 conflictos en merge-tree)

src/lib/db/migrations/089_evento_atp_lectura.ts
src/lib/db/migrations/092_reporte_terreno_detalle_apoyo.ts
src/lib/db/migrations/093_permiso_misiones_leer_supervisor_e_indices.ts
src/lib/db/migrations/094_indices_filtros_homogeneos_supervisor.ts
src/lib/db/migrations/095_supervisor_permisos_estadisticas.ts

Ejecutando migraciones Kysely de base de datos...
Todas las migraciones se completaron correctamente.

                       name                       |        timestamp
--------------------------------------------------+--------------------------
 089_evento_atp_lectura                           | 2026-12-14T14:21:34.341Z
 090_reporte_terreno_requiere_cuadrilla_adicional | 2026-12-14T14:21:34.344Z
 091_notificaciones_mision_cuadrillas             | 2026-12-14T14:21:34.348Z
 092_reporte_terreno_detalle_apoyo                | 2026-12-14T14:21:34.343Z
 093_permiso_misiones_leer_supervisor_e_indices   | 2026-12-14T17:04:58.395Z
 094_indices_filtros_homogeneos_supervisor        | 2026-12-14T17:04:58.400Z
 095_supervisor_permisos_estadisticas             | 2026-12-14T17:04:58.405Z
 097_permiso_geolocalizacion_mapa_leer            | 2026-12-14T14:21:34.350Z
 098_delegacion_limite_geometrico                 | 2026-12-14T14:21:34.352Z
 099_cuadrilla_ultima_ubicacion                   | 2026-12-14T14:21:34.353Z
```

---

### 5.3. Autenticación de Perfiles de Prueba y Arranque del Servidor

```bash
PORT=3099 NODE_ENV=production npx tsx src/server.ts &
BASE="http://127.0.0.1:3099"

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

### 5.4. Evidencias de Verificación Re-Test sobre Defectos Subsanados (`BUG-H45-API-02` a `BUG-H45-API-05`)

#### `BUG-H45-API-02`: Consolidación de tipologías en `porTipologia` mensual e `incidentesPorTipologia`

```bash
curl -sS "$BASE/api/dashboard/estadisticas?periodo=anio" -H "Authorization: Bearer $TOKEN_SUP"
```

```json
// Mes 2026-09 (sin duplicidad):
{
  "mes": "2026-09",
  "etiqueta": "Sep 2026",
  "total": 13,
  "porEstado": { "REPORTADO": 9, "VERIFICANDO": 4, "EN_ATENCION": 0, "RESUELTO": 0, "NO_ABORDABLE": 0 },
  "porTipologia": [
    { "tipologia": "Anegamiento", "cantidad": 6 },
    { "tipologia": "Inundación", "cantidad": 6 },
    { "tipologia": "Caída de árbol", "cantidad": 1 }
  ]
}

// Resumen global incidentesPorTipologia (44 incidentes totales):
[
  { "tipoIncidenteId": "40000000-0000-4000-8000-000000000001", "tipologia": "Inundación", "total": 19, "porcentaje": 43.2 },
  { "tipoIncidenteId": "40000000-0000-4000-8000-000000000004", "tipologia": "Anegamiento de calzada", "total": 7, "porcentaje": 15.9 },
  { "tipoIncidenteId": "a0000000-0000-4000-8000-000000000001", "tipologia": "Anegamiento", "total": 6, "porcentaje": 13.6 },
  { "tipoIncidenteId": "40000000-0000-4000-8000-000000000003", "tipologia": "Caída de árbol", "total": 5, "porcentaje": 11.4 },
  { "tipoIncidenteId": "40000000-0000-4000-8000-000000000006", "tipologia": "Otro", "total": 4, "porcentaje": 9.1 },
  { "tipoIncidenteId": "40000000-0000-4000-8000-000000000002", "tipologia": "Deslizamiento de tierra", "total": 2, "porcentaje": 4.5 },
  { "tipoIncidenteId": "a0000000-0000-4000-8000-000000000003", "tipologia": "Corte de energía", "total": 1, "porcentaje": 2.3 }
]
```

#### `BUG-H45-API-03`: Validación `400 Bad Request` para `fechaDesde` sin `fechaHasta`

```bash
curl -sS -i "$BASE/api/dashboard/estadisticas?fechaDesde=2026-12-20" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS -i "$BASE/api/dashboard/estadisticas?fechaDesde=2025-01-01" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS -i "$BASE/api/dashboard/estadisticas?fechaDesde=2024-01-01" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS -i "$BASE/api/dashboard/estadisticas?fechaDesde=2025-12-12" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS -i "$BASE/api/dashboard/estadisticas?fechaDesde=2025-12-13" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS -i "$BASE/api/dashboard/estadisticas?fechaDesde=2026-11-01" -H "Authorization: Bearer $TOKEN_SUP"
```

```text
fechaDesde=2026-12-20 -> HTTP 400 [{"campo":"fechaDesde","mensaje":"fechaDesde no puede ser posterior a la fecha actual cuando no se especifica fechaHasta."}]
fechaDesde=2025-01-01 -> HTTP 400 [{"campo":"fechaDesde","mensaje":"El rango entre fechaDesde y la fecha actual no puede superar los 366 días."}]
fechaDesde=2024-01-01 -> HTTP 400 [{"campo":"fechaDesde","mensaje":"El rango entre fechaDesde y la fecha actual no puede superar los 366 días."}]
fechaDesde=2025-12-12 -> HTTP 400 [{"campo":"fechaDesde","mensaje":"El rango entre fechaDesde y la fecha actual no puede superar los 366 días."}]
fechaDesde=2025-12-13 -> HTTP 200 {"periodo":"personalizado","rango":"2025-12-13..2026-12-14","totalIncidentes":44}
fechaDesde=2026-11-01 -> HTTP 200 {"periodo":"personalizado","rango":"2026-11-01..2026-12-14","totalIncidentes":31}
```

#### `BUG-H45-API-04`: Paridad de `estado` y `busqueda` en `misionesTotales` y `misionesCompletadas`

```bash
curl -sS "$BASE/api/dashboard/estadisticas?busqueda=FOL-H41-0001" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/dashboard/estadisticas?estado=REPORTADO&delegacionId=30000000-0000-4000-8000-000000000004" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/dashboard/estadisticas?estado=RESUELTO" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/dashboard/estadisticas?busqueda=Anegamiento" -H "Authorization: Bearer $TOKEN_SUP"
```

```json
// busqueda=FOL-H41-0001:
{"totalIncidentes":1,"incidentesActivos":1,"incidentesResueltos":0,"incidentesNoAbordables":0,"tasaResolucionPorcentaje":0,"misionesTotales":2,"misionesCompletadas":1,"tiempoPromedioRespuestaMin":60,"tiempoPromedioResolucionMin":null,"consumoInventarioPorcentaje":0,"recursosBajoStockTotal":0}

// estado=REPORTADO & delegacionId=Calle Calle:
{"totalIncidentes":0,"incidentesActivos":0,"incidentesResueltos":0,"incidentesNoAbordables":0,"tasaResolucionPorcentaje":0,"misionesTotales":0,"misionesCompletadas":0,"tiempoPromedioRespuestaMin":null,"tiempoPromedioResolucionMin":null,"consumoInventarioPorcentaje":12.4,"recursosBajoStockTotal":1}

// estado=RESUELTO:
{"totalIncidentes":5,"incidentesActivos":0,"incidentesResueltos":5,"incidentesNoAbordables":0,"tasaResolucionPorcentaje":100,"misionesTotales":1,"misionesCompletadas":1,"tiempoPromedioRespuestaMin":60,"tiempoPromedioResolucionMin":376.8,"consumoInventarioPorcentaje":10.5,"recursosBajoStockTotal":5}

// busqueda=Anegamiento:
{"totalIncidentes":8,"incidentesActivos":7,"incidentesResueltos":1,"incidentesNoAbordables":0,"tasaResolucionPorcentaje":12.5,"misionesTotales":7,"misionesCompletadas":4,"tiempoPromedioRespuestaMin":37,"tiempoPromedioResolucionMin":240,"consumoInventarioPorcentaje":25,"recursosBajoStockTotal":0}
```

#### `BUG-H45-API-05`: Exclusión de misiones `RECHAZADA` en cálculo de respuesta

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
  LEFT JOIN mision m ON m.incidente_id = i.id AND m.estado NOT IN ('CANCELADA', 'RECHAZADA')
  WHERE i.id = '99999999-9999-4999-8999-999999999901'
  GROUP BY i.id, i.delegacion_id, i.creado_en
)
SELECT * FROM incidente_tiempos;
ROLLBACK;
"
```

```text
                  id                  |            delegacion_id             | t_resp
--------------------------------------+--------------------------------------+--------
 99999999-9999-4999-8999-999999999901 | 30000000-0000-4000-8000-000000000004 |
(1 row)
```

---

### 5.5. Evidencias de Regresión y Casos Aprobados (`CP-H45-API-01` a `CP-H45-API-13`)

#### `CP-H45-API-01` y `CP-H45-API-02`: Seguridad `401` / `403` y matriz RBAC de 7 roles en `NODE_ENV=production`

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

#### `CP-H45-API-12` y `CP-H45-API-13`: Latencia productiva, `EXPLAIN ANALYZE` e inspección de OpenAPI

```bash
for p in mes_actual trimestre anio; do
  curl -sS -o /dev/null -w "periodo=$p http=%{http_code} time=%{time_total}s\n" \
    "$BASE/api/dashboard/estadisticas?periodo=$p" -H "Authorization: Bearer $TOKEN_SUP"
done

curl -sS "$BASE/openapi.json" | node -e \
  'const s=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log("openapi=" + s.openapi + " version=" + s.info.version + " hasPath=" + Boolean(s.paths["/api/dashboard/estadisticas"]?.get) + " params=" + s.paths["/api/dashboard/estadisticas"]?.get?.parameters?.length);'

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
periodo=mes_actual http=200 time=0.012221s
periodo=trimestre  http=200 time=0.013345s
periodo=anio       http=200 time=0.009472s

openapi=3.0.0 version=0.14.0 hasPath=true params=7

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
| **CA-1:** Vista `/gestion/dashboard` accesible para rol Supervisor. | Habilitación de datos y permiso RBAC para Supervisor. (La vista React/Next.js `/gestion/dashboard` reside en `sgrai-web`). | `CP-H45-API-01`, `CP-H45-API-02` | 🟢 Cumplido | `SUPERVISOR` autenticado accede con `HTTP 200 OK`; otros roles operativos reciben `403`. |
| **CA-2:** Tarjetas de KPIs y gráficos desde Kysely: (1) consumo inventario y alertas `BAJO_STOCK`, (2) incidentes mensuales por tipología y estado, (3) tiempos promedio de respuesta/resolución por delegación. | Consultas agregadas Kysely sobre `recurso`, `incidente` y `mision` en `dashboard-estadisticas.repository.ts` y consolidación en servicio. | `CP-H45-API-04`, `CP-H45-API-05`, `CP-H45-API-06`, `CP-H45-API-12`, `BUG-H45-API-02`, `BUG-H45-API-04`, `BUG-H45-API-05` | 🟢 Cumplido | Subsanados `BUG-H45-API-02` (tipologías consolidadas sin duplicidad), `BUG-H45-API-04` (paridad de filtros en misiones) y `BUG-H45-API-05` (exclusión de misiones `RECHAZADA`); latencia `< 15 ms` en build productivo. |
| **CA-3:** Barra de filtros superior para segmentar por rango de fechas (`mes_actual`, `trimestre`, `anio`, `personalizado`) y delegación territorial. | Parámetros `periodo`, `fechaDesde`, `fechaHasta`, `delegacionId`, `estado`, `eventoAtpId`, `busqueda` validados con Zod (`DashboardEstadisticasQuerySchema`). | `CP-H45-API-03`, `CP-H45-API-07`, `CP-H45-API-08`, `CP-H45-API-09`, `CP-H45-API-10`, `BUG-H45-API-03`, `BUG-H45-API-04` | 🟢 Cumplido | Subsanado `BUG-H45-API-03`: `validarRangoEfectivoDashboard` valida fechas futuras y tope de `366` días aun cuando se omita `fechaHasta`. |
| **CA-4:** Diseño responsivo, paleta institucional Valdivia y CSS Modules sin emojis. | N/A directo en `sgrai-api` (responsabilidad de `sgrai-web`); backend provee contrato tipado en OpenAPI `3.0.0`. | `CP-H45-API-13` | 🟢 Cumplido en API (UI en `sgrai-web`) | `GET /openapi.json` expone esquemas y enums tipados para generación en `sgrai-web`. |
| **CA-5:** Estados de carga (`Skeleton`) y estados vacíos (`EmptyState`) sin datos para el rango seleccionado. | Respuesta determinista `HTTP 200 OK` con arreglos vacíos (`[]`), contadores en `0` y promedios en `null` cuando no hay coincidencias (`Skeleton` reside en `sgrai-web`). | `CP-H45-API-11` | 🟢 Cumplido | Verificado en vivo con búsqueda inexistente y mes sin incidentes (`2026-10`). |
| **CA-6:** `GET /api/dashboard/estadisticas` requiere permiso RBAC `dashboard:estadisticas:leer` asignado al rol `SUPERVISOR`. | Migración `095_supervisor_permisos_estadisticas.ts` (correlativo adaptado desde `028`), constante en `permisos.constants.ts` y verificación en `route.ts`. | `CP-H45-API-01`, `CP-H45-API-02`, `CP-H45-API-13`, `CP-H45-API-14`, `BUG-H45-API-01` | 🟢 Cumplido | Subsanado `BUG-H45-API-01`: rama integrada con `origin/develop`, `089` sin colisión (`092`) y migraciones `093`, `094` y `095` aplicadas en `kysely_migration`. |

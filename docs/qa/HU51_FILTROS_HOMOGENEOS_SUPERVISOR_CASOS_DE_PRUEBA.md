# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-51 — Filtros Homogéneos en Vistas del Supervisor (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Supervisión, Incidentes, Misiones y Contratos Transversales (`sgrai-api` — `GET /api/incidentes`, `GET /api/misiones`, `src/lib/shared/supervisor-filters.schema.ts`, migración `094_indices_filtros_homogeneos_supervisor.ts`).  
> **Historia de Usuario:** HU-51 (Issue #65) — *"Como Supervisor Quiero aplicar filtros homogéneos de delegación, estado, rango de fechas y eventos ATP en todas las vistas y tablas del módulo de supervisión Para focalizar rápidamente los análisis en sectores geográficos específicos, estados operativos o alertas comunales críticas con una experiencia de usuario consistente."*  
> **Desarrollador Asignado:** `zetastormy`  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 + TypeScript 5 + Kysely + PostgreSQL 16 + PostGIS 3.4 + Zod 4 + Redis 7 + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/h51-filtros-homogeneos-supervisor` (ramificada sobre commits de H48 a partir de `origin/develop`).  
> **Commits Evaluados (Conventional Commits):**
> * `feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)`
> * `docs(api): actualizar OpenAPI, misiones.md y matriz RBAC para H48`
> * `feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094`
> * `docs(api): documentar estándar de filtros homogéneos de supervisión (H51)`
> * `fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI`
> * `chore(git): integrar origin/feature/h48-listado-misiones-supervisor y resolver conflictos`
> * `fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices`
> * `test(h51): agregar pruebas de regresion para BUG-H51-API-01 a BUG-H51-API-06`
>
> **Fecha de Auditoría Inicial:** 07/12/2026 23:42  
> **Fecha de Re-Test Final:** 08/12/2026 23:57  
> **Estado de Certificación:** 🟢 **APROBADO (0 Defectos Abiertos — 6/6 Hallazgos Corregidos en Re-Test)**

---

## 1. Resumen Ejecutivo

### 1.1 Alcance y Frontera de la Auditoría

Se ejecutó la auditoría forense de código fuente, verificación de integración Gitflow contra `origin/develop`, aplicación de migración Kysely (`094`), análisis estático (`next typegen`, `tsc --noEmit`, ESLint), compilación de producción (`next build`), suites automatizadas Vitest y pruebas funcionales/RBAC/SQL en vivo contra PostgreSQL 16 + PostGIS y el servidor HTTP de `sgrai-api` en la rama `feature/h51-filtros-homogeneos-supervisor`.

En términos de arquitectura del sistema:
* El diseño modular del componente visual `BarraFiltrosSupervisor`, el hook compartido `useFiltrosSupervisor` (`URLSearchParams`), CSS Modules, debouncing, `EmptyState` y pruebas en Testing Library corresponden al repositorio frontend (`sgrai-web`).
* El endpoint analítico futuro `GET /api/dashboard/estadisticas` no forma parte de esta rama (su implementación depende de H51 y reside en la rama posterior `feature/h45-dashboard-estadistico-supervisor`), mientras que las capas geoespaciales de solo lectura pertenecen a `feature/h49-mapa-solo-lectura-supervisor`.

La implementación en `sgrai-api` define el esquema compartido `FiltrosSupervisorQuerySchema` y el normalizador `normalizarQueryParams` en `src/lib/shared/supervisor-filters.schema.ts` (validación de calendario ISO real, rango máximo de 366 días, sanitización de comodines PostgreSQL `ILIKE` y tolerancia a query params vacíos), habilita los parámetros homogéneos `delegacionId`, `estado`, `fechaDesde`, `fechaHasta`, `eventoAtpId` y `busqueda` en `GET /api/incidentes` y `GET /api/misiones`, expone el contrato actualizado en `GET /openapi.json` y mantiene índices compuestos optimizados en PostgreSQL 16 (`063`, `093` y `094`).

Tras la primera ronda de auditoría (`07/12/2026 23:42`), en la cual se levantaron **6 defectos reales** (`BUG-H51-API-01` a `BUG-H51-API-06`), el desarrollador integró las correcciones de H48 y H51 junto con su batería de pruebas de regresión. En el **Re-Test integral ejecutado el 08/12/2026 (`23:52`–`23:57`)** se verificó la subsanación completa de los **6 hallazgos (`6/6 CORREGIDO`)**, sin regresiones sobre la suite global (`152` archivos / `1518` pruebas aprobadas), compilación Next.js limpia ni anomalías en ejecución HTTP real contra PostgreSQL 16 y Redis 7, por lo que el Pull Request queda **certificado y aprobado para merge hacia `develop`**.

### 1.2 Métricas Consolidadas de Calidad

| Métrica de Calidad | Resultado Ronda 1 (Inicial) | Resultado Ronda 2 (Re-Test) | Estado |
|---|---|---|---|
| **Total de Casos en Matriz Consolidada** | 21 | **21** (6 Defectos Corregidos + 15 Casos Funcionales, Seguridad, BD, OpenAPI y CI) | Consolidado |
| **Casos Aprobados (`APROBADO`)** | 15 | **15** | Cumplido |
| **Defectos Corregidos en Re-Test (`CORREGIDO`)** | 0 | **6** (`BUG-H51-API-01` a `BUG-H51-API-06`) | Cumplido |
| **Defectos Abiertos (`ABIERTO`)** | 6 | **0** | Sin bloqueantes |
| **Tasa de Aprobación Final (% Pass)** | 71.4% (Rechazado) | **100.0% (`21/21`)** | 🟢 **APROBADO** |
| **Suites Focalizadas HU-51 / H48 / OpenAPI (Vitest)** | 8 archivos / 61 pruebas | **12 archivos / 81 pruebas (`81/81` en `1.75s`)** / 16 archivos ampliados (`128/128`) | Verde completo |
| **Suite Completa de Regresión (`npm test -- --run`)** | 149 archivos / 1499 pruebas | **152 archivos / 1518 pruebas (`1518/1518` en `12.18s`)** | Sin regresiones |
| **Integración Gitflow (`git merge-tree origin/develop HEAD`)** | 0 conflictos (`4` adelante) | **0 conflictos (`0` detrás, `10` adelante de `origin/develop`)** | Listo para merge |
| **Migraciones Kysely (`npm run db:migrate`)** | Migración `094` | **Migraciones `063`, `093` y `094` aplicadas en `kysely_migration`** | Aplicadas en PostgreSQL 16 |
| **Chequeo Estático y Compilación (`tsc`, `eslint`, `next build`)** | 0 errores | **0 errores (`✓ Compiled successfully in 2.9s`, `30/30` rutas/páginas)** | Limpio |

---

## 2. Registro Técnico de Defectos

### `BUG-H51-API-01`: Bloqueo RBAC `HTTP 403 Forbidden` al perfil `SUPERVISOR` en `GET /api/incidentes` y `GET /api/incidentes/{id}`
* **Severidad:** **CRÍTICA** (Bloqueaba completamente el consumo de filtros homogéneos de Incidentes por el actor principal de HU-51).
* **Estado:** 🟢 **CORREGIDO** (Verificado en Re-Test `08/12/2026 23:56`)
* **Archivos Afectados / Intervenidos:**
  * `src/app/api/incidentes/route.ts`
  * `src/app/api/incidentes/[id]/route.ts`
  * `src/modules/seguridad/permisos.constants.ts` y `src/modules/seguridad/auth.service.ts`
  * `src/lib/db/migrations/063_permiso_incidentes_leer.ts`
  * `src/modules/incidentes/incidente-kanban.service.ts`
  * `src/lib/openapi/index.ts` y `docs/api/incidentes.md`
* **Descripción del Defecto Original:**
  `GET /api/incidentes` y `GET /api/incidentes/{id}` invocaban `verificarPermiso(usuarioId, PERMISO_KANBAN_INCIDENTES)` exigiendo exclusivamente `"incidentes:kanban"`, bloqueando con `403` al perfil `SUPERVISOR` (`incidentes:leer`).
* **Solución Implementada y Verificación Re-Test:**
  Se registró de forma idempotente el permiso `incidentes:leer` en la migración `063_permiso_incidentes_leer.ts` (asignado a `ADMIN` y `SUPERVISOR`), se actualizaron ambos Route Handlers a `verificarAlgunPermiso(usuarioId, [PERMISO_KANBAN_INCIDENTES, PERMISO_LEER_INCIDENTES])` aplicando enmascaramiento de PII del informante y nulificación de metadatos Asterisk cuando el usuario carece de `incidentes:kanban`, y se sincronizaron `OpenAPI` y `docs/api/incidentes.md`. En vivo, `supervisor@valdivia.cl` obtuvo `HTTP 200 OK` en `GET /api/incidentes` (`total: 41` sin filtros; filtros combinados operativos) y en `GET /api/incidentes/f4130000-0000-4000-8000-000000000001` recibió `rut: "21.***.***-9"`, `telefono: "+56 9 **** 9999"` y `asteriskCallId: null`, mientras `encargado@valdivia.cl` conservó PII íntegra (`21419999-9`, `+56941009999`). (`GET /api/incidentes/kpis` mantiene acceso restringido `403` a `incidentes:kanban`).

---

### `BUG-H51-API-02`: Desfase de `-6 horas` en el límite inferior `fechaDesde` (y `fecha` / `soloHoy`) por conversión asimétrica `::date AT TIME ZONE 'America/Santiago'` en PostgreSQL
* **Severidad:** **CRÍTICA** (Retornaba registros pertenecientes al día anterior entre `18:00` y `23:59` hora Chile en ambos endpoints).
* **Estado:** 🟢 **CORREGIDO** (Verificado en Re-Test `08/12/2026 23:56`)
* **Archivos Afectados / Intervenidos:**
  * `src/modules/incidentes/incidente-kanban.repository.ts`
  * `src/modules/misiones/mision-listado.repository.ts`
* **Descripción del Defecto Original:**
  El cast `${sql.val(fecha)}::date AT TIME ZONE 'America/Santiago'` evaluaba la cadena en UTC (`00:00+00`) desplazando `-6h` el límite inferior contra columnas `timestamptz`, y `soloHoy` utilizaba `CURRENT_DATE` en UTC.
* **Solución Implementada y Verificación Re-Test:**
  Ambos repositorios reemplazaron el límite inferior por `${sql.val(fecha)}::timestamp AT TIME ZONE 'America/Santiago'` y `soloHoy` se calcula desde `(CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date::timestamp AT TIME ZONE 'America/Santiago'`. En vivo, `GET /api/incidentes?fechaDesde=2026-11-11&fechaHasta=2026-11-11&busqueda=INC-2026-9932` excluyó `INC-2026-9932` (`total: 0`, clasificándolo correctamente en `2026-11-10` con `total: 1`), `2026-09-30..2026-09-30` devolvió exclusivamente los `8` incidentes reales del `30/09`, y `GET /api/misiones?fechaDesde=2026-10-05&fechaHasta=2026-10-05&busqueda=MIS-2026-0005` devolvió `total: 0` (ubicándola correctamente en `2026-10-04`).

---

### `BUG-H51-API-03`: Rechazo `HTTP 400 Bad Request` ante parámetros de consulta vacíos desde `URLSearchParams` en `GET /api/incidentes` y `GET /api/misiones`
* **Severidad:** **ALTA** (Falla directa de integración con `URLSearchParams` y restablecimiento parcial/total de filtros de `BarraFiltrosSupervisor`).
* **Estado:** 🟢 **CORREGIDO** (Verificado en Re-Test `08/12/2026 23:56`)
* **Archivos Afectados / Intervenidos:**
  * `src/lib/shared/supervisor-filters.schema.ts`
  * `src/app/api/incidentes/route.ts`
  * `src/app/api/misiones/route.ts`
* **Descripción del Defecto Original:**
  Ambos Route Handlers trasladaban claves con valor vacío `""` hacia Zod generando `400 Bad Request` en UUIDs, enums y fechas.
* **Solución Implementada y Verificación Re-Test:**
  Se incorporó el helper compartido `normalizarQueryParams` en `supervisor-filters.schema.ts` (omitiendo claves `null`/`undefined` o cadenas cuyo `.trim() === ""`), aplicado en ambos Route Handlers. En Re-Test vivo con todos los parámetros vacíos (`?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=...`), tanto `GET /api/incidentes` (`total: 41`) como `GET /api/misiones` (`total: 38`) respondieron `HTTP 200 OK`.

---

### `BUG-H51-API-04`: Inconsistencia territorial del filtro `delegacionId` en `GET /api/misiones`
* **Severidad:** **ALTA** (Contradecía el filtro territorial de CA-2 y la homogeneidad con el selector de delegación).
* **Estado:** 🟢 **CORREGIDO** (Verificado en Re-Test `08/12/2026 23:55`)
* **Archivo Afectado / Intervenido:** `src/modules/misiones/mision-listado.repository.ts`
* **Descripción del Defecto Original:**
  La cláusula `WHERE` usaba un `OR` de 6 columnas en lugar de filtrar sobre la delegación efectiva proyectada vía `COALESCE`, retornando misiones cuya `delegacionNombre` pertenecía a otra jurisdicción.
* **Solución Implementada y Verificación Re-Test:**
  El repositorio filtra ahora directamente `baseQuery.where("delegacion.id", "=", filtros.delegacionId)` alineado con el `LEFT JOIN` sobre `COALESCE`. En vivo se comprobaron las tres delegaciones con datos (`...0001`: `13/13`, `mismatches=[]`; `...0002`: `13/13`, `mismatches=[]`; `...0003`: `6/6`, `mismatches=[]`), sin discrepancias territoriales, manteniéndose además el ordenamiento jerárquico de prioridad `CRITICA > ALTA > MEDIA > BAJA` (`H48`).

---

### `BUG-H51-API-05`: Asimetría de validación y cobertura del parámetro `busqueda` en `GET /api/incidentes` respecto al estándar H51
* **Severidad:** **MEDIA** (Rompía la homogeneidad contractual entre `/api/incidentes`, `/api/misiones` y `FiltrosSupervisorQuerySchema`).
* **Estado:** 🟢 **CORREGIDO** (Verificado en Re-Test `08/12/2026 23:56`)
* **Archivos Afectados / Intervenidos:**
  * `src/modules/incidentes/incidente-kanban.schema.ts`
  * `src/modules/incidentes/incidente-kanban.repository.ts`
* **Descripción del Defecto Original:**
  `ListarIncidentesQuerySchema.busqueda` aceptaba cualquier longitud (`>120` chars con `HTTP 200`) y la consulta SQL omitía `incidente.folio` e `incidente.tipo_afectacion`.
* **Solución Implementada y Verificación Re-Test:**
  `ListarIncidentesQuerySchema` reutiliza `FiltrosSupervisorBaseFields.busqueda` (`.trim().max(120)`) e incorpora `incidente.folio` e `incidente.tipo_afectacion` al bloque `ILIKE`. En Re-Test vivo, `busqueda` de `121` caracteres respondió `HTTP 400 Bad Request` (`La búsqueda no puede superar 120 caracteres`), `busqueda=FOL-H41-0001` retornó `total: 1` (`INC-H41-QA-001`), y `busqueda=Anegamiento` retornó `total: 15` incluyendo coincidencias por `tipoAfectacion`.

---

### `BUG-H51-API-06`: Error `HTTP 500` ante parámetro `fecha` inexistente, pérdida parcial de uso del índice `094` por `upper(incidente.estado)` y omisión en `docs/database/README.md`
* **Severidad:** **MEDIA** (Manejo no controlado de entrada inválida, desalineación de índice compuesto `094` y documentación física desactualizada).
* **Estado:** 🟢 **CORREGIDO** (Verificado en Re-Test `08/12/2026 23:56`)
* **Archivos Afectados / Intervenidos:**
  * `src/modules/incidentes/incidente-kanban.schema.ts`
  * `src/modules/incidentes/incidente-kanban.repository.ts`
  * `docs/database/README.md`
* **Descripción del Defecto Original:**
  El campo `fecha` solo validaba regex sin calendario real (`2026-02-30` producía `HTTP 500` / `SQLSTATE 22008`), el filtro de `estado` usaba `upper(incidente.estado)` perdiendo la columna `estado` del índice `094`, y `docs/database/README.md` omitía la migración `094`.
* **Solución Implementada y Verificación Re-Test:**
  Se aplicó `FechaIsoCortaSchema.refine(esFechaCalendarioIsoValida, ...)` al campo `fecha`, se reemplazó `upper(incidente.estado)` por comparación directa `incidente.estado = filtros.estado` (estados canónicos validados en enum) y se documentaron las migraciones `063`, `093` y `094` en `docs/database/README.md`. En vivo, `GET /api/incidentes?fecha=2026-02-30` respondió `HTTP 400 Bad Request` (`fecha no corresponde a una fecha de calendario válida.`), `EXPLAIN` en PostgreSQL confirmó `Index Scan using idx_incidente_delegacion_estado_creado_en on incidente` con ambas columnas indexadas sin nodo `Sort`, y `docs/database/README.md` refleja la migración `094`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H51-API-01` | Acceso RBAC de lectura del perfil `SUPERVISOR` a `GET /api/incidentes` y `GET /api/incidentes/{id}` con enmascaramiento PII | Seguridad / RBAC | Route Handler / Auth | Crítica | Usuario `supervisor@valdivia.cl` autenticado (`incidentes:leer` en migración `063`, sin `incidentes:kanban`) vs `encargado@valdivia.cl` | `GET /api/incidentes?delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION&limit=1` y `GET /api/incidentes/f4130000-0000-4000-8000-000000000001` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | HTTP `200 OK` autorizando permiso `incidentes:leer`, PII del informante enmascarada para Supervisor y contrato OpenAPI actualizado | En Re-Test: `SUPERVISOR` recibe `HTTP 200 OK` (`total: 4` filtrados / `41` totales), detalle enmascara `rut: "21.***.***-9"`, `telefono: "+56 9 **** 9999"` y `asteriskCallId: null`, mientras `Encargado` mantiene PII íntegra; `OpenAPI` y `docs/api/incidentes.md` reflejan `incidentes:leer` | CORREGIDO | 07/12/2026 23:40 | 08/12/2026 23:56 | fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices |
| `BUG-H51-API-02` | Exactitud de límites horarios en `fechaDesde`, `fecha` y `soloHoy` bajo zona `America/Santiago` en PostgreSQL | Negocio / Temporal | Repositorio / SQL | Crítica | PostgreSQL en `TimeZone = UTC` con registros `INC-2026-9932` (`10/11 18:39` CLT) y `MIS-2026-0005` (`04/10 22:57` CLT) | `GET /api/incidentes?fechaDesde=2026-11-11&fechaHasta=2026-11-11&busqueda=INC-2026-9932`, `2026-09-30..2026-09-30`, y `GET /api/misiones?fechaDesde=2026-10-05&fechaHasta=2026-10-05&busqueda=MIS-2026-0005` | Excluir registros del día previo en hora Chile (`::timestamp AT TIME ZONE 'America/Santiago'`) y usar reloj Chile en `soloHoy` | En Re-Test: `2026-11-11` (`INC-2026-9932`) retorna `total: 0` y `2026-11-10` retorna `total: 1`; `2026-09-30` retorna exactamente `8` incidentes; `2026-10-05` (`MIS-2026-0005`) retorna `total: 0` y `2026-10-04` retorna `total: 1` | CORREGIDO | 07/12/2026 23:40 | 08/12/2026 23:56 | fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices |
| `BUG-H51-API-03` | Tolerancia a parámetros de consulta vacíos en `GET /api/incidentes` y `GET /api/misiones` | Integración / Validación | Route Handler / Zod | Alta | Tokens JWT válidos de `Supervisor` y helper `normalizarQueryParams` | `GET /api/incidentes?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=&limit=1` y `GET /api/misiones?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=&limit=1` | HTTP `200 OK` ignorando parámetros vacíos para compatibilidad con `URLSearchParams` | En Re-Test: ambos endpoints responden `HTTP 200 OK` (`meta.total: 41` en incidentes y `meta.total: 38` en misiones) | CORREGIDO | 07/12/2026 23:40 | 08/12/2026 23:56 | fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices |
| `BUG-H51-API-04` | Coherencia territorial del filtro `delegacionId` en `GET /api/misiones` respecto a `delegacionNombre` proyectada | Funcional / Integridad | Repositorio / SQL | Alta | Misiones con `patrulla` o `cuadrilla` de una delegación atendiendo incidentes/eventos en otra delegación | `GET /api/misiones?delegacionId={3000...0001, 0002, 0003}&limit=100` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | Todas las filas retornadas deben coincidir en `delegacionId` con el parámetro filtrado | En Re-Test: `...0001` (`13/13`), `...0002` (`13/13`) y `...0003` (`6/6`) retornaron `mismatches=[]` (`0` inconsistencias territoriales) | CORREGIDO | 07/12/2026 23:40 | 08/12/2026 23:55 | fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices |
| `BUG-H51-API-05` | Homogeneidad de `busqueda` (`max(120)`, `.trim()`, `folio` y `tipo_afectacion`) en `GET /api/incidentes` | Contrato / Funcional | Schema / Repositorio | Media | Incidente `INC-H41-QA-001` con `folio: FOL-H41-0001`, incidentes con `tipoAfectacion: Anegamiento` y cadena de `121` caracteres | `GET /api/incidentes?busqueda=<121 chars>`, `?busqueda=FOL-H41-0001` y `?busqueda=Anegamiento` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | HTTP `400` ante `121` chars y HTTP `200` encontrando por `folio` (`FOL-H41-0001`) y `tipoAfectacion` | En Re-Test: `121` chars retorna `HTTP 400 Bad Request` (`La búsqueda no puede superar 120 caracteres`); `FOL-H41-0001` retorna `total: 1` (`INC-H41-QA-001`) y `Anegamiento` retorna `total: 15` | CORREGIDO | 07/12/2026 23:42 | 08/12/2026 23:56 | fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices |
| `BUG-H51-API-06` | Validación calendario de `fecha`, sargabilidad de índice `094` (`estado`) y actualización de `docs/database/README.md` | Robustez / BD / Docs | Schema / Índice / Docs | Media | Servidor API conectado a PostgreSQL 16 con migración `094` y estados canónicos en `incidente` | `GET /api/incidentes?fecha=2026-02-30`, `EXPLAIN` multicriterio en `incidente` e inspección de `docs/database/README.md` | HTTP `400 Bad Request` para `2026-02-30`, uso completo del índice `idx_incidente_delegacion_estado_creado_en` y migración `094` documentada | En Re-Test: `fecha=2026-02-30` responde `HTTP 400 Bad Request`; `EXPLAIN` confirma `Index Scan using idx_incidente_delegacion_estado_creado_en` con `estado = 'EN_ATENCION'` sin `Sort`; `README.md` documenta `063`, `093` y `094` | CORREGIDO | 07/12/2026 23:40 | 08/12/2026 23:56 | fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices |
| `CP-H51-API-01` | Validación unitaria de `FiltrosSupervisorQuerySchema`, `esFechaCalendarioIsoValida`, `sanitizarPatronBusquedaIlike` y `normalizarQueryParams` | Unitaria / Esquema | Schema compartido | Crítica | Suite Vitest operativa en `src/lib/shared/__tests__/supervisor-filters.schema.test.ts` | `npx vitest run src/lib/shared/__tests__/supervisor-filters.schema.test.ts` | `7/7` pruebas unitarias aprobadas cubriendo calendario real, rango máximo, escape `ILIKE` y normalización de vacíos | `7/7` pruebas aprobadas en `13ms` verificando calendario, rango de `366` días, sanitización `\%_` y `normalizarQueryParams` | APROBADO | 07/12/2026 23:42 | 08/12/2026 23:57 | test(h51): agregar pruebas de regresion para BUG-H51-API-01 a BUG-H51-API-06 |
| `CP-H51-API-02` | Control de autenticación JWT (`401`) y autorización RBAC (`403`) en `GET /api/misiones` y `GET /api/incidentes` | Seguridad / RBAC | Route Handler | Crítica | Peticiones sin token y token de `callcenter@valdivia.cl` sin permisos `incidentes:kanban`, `incidentes:leer` ni `misiones:leer` | `GET /api/incidentes` sin header `Authorization` y `GET /api/incidentes` / `GET /api/misiones` con `<TOKEN_CALLCENTER>` | HTTP `401 Unauthorized` sin token y HTTP `403 Forbidden` para `Call Center` en ambos endpoints | `401 Unauthorized` y `403 Forbidden` exactos en ambos endpoints (`incidentes:kanban, incidentes:leer` / `misiones:leer`) | APROBADO | 07/12/2026 23:42 | 08/12/2026 23:55 | fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices |
| `CP-H51-API-03` | Garantía de solo lectura para `SUPERVISOR` con bloqueo `403` en mutaciones tácticas y KPIs Kanban | Seguridad / RBAC | Endpoint / Auth | Crítica | Token JWT de `supervisor@valdivia.cl` activo | `POST /api/misiones`, `POST /api/incidentes/manual` y `GET /api/incidentes/kpis` con `<TOKEN_SUPERVISOR>` | HTTP `403 Forbidden` en endpoints mutadores y de operación Kanban | Re-Test confirma `HTTP 403 Forbidden` en `POST /api/misiones` (`misiones:asignar`), `POST /api/incidentes/manual` (`crear_incidente_manual`) y `/api/incidentes/kpis` (`incidentes:kanban`) | APROBADO | 07/12/2026 23:41 | 08/12/2026 23:55 | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H51-API-04` | Filtrado combinado conjuntivo AND en `GET /api/incidentes` consumido por `SUPERVISOR` y estándar `meta` | Funcional / Integración | Endpoint / BD | Crítica | Token `supervisor@valdivia.cl` e incidente `INC-H41-QA-001` (`FOL-H41-0001`, Norte, `EN_ATENCION`, `26/11/2026`) | `GET /api/incidentes?delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION&fechaDesde=2026-11-26&fechaHasta=2026-11-26&busqueda=FOL-H41-0001` | HTTP `200 OK` retornando intersección exacta AND con objeto `meta` estándar H34 | `HTTP 200 OK`, `meta: { total: 1, page: 1, limit: 20, totalPages: 1, hasNext: false, hasPrev: false }` con `INC-H41-QA-001` (y `total: 4` en Norte `EN_ATENCION`) | APROBADO | 07/12/2026 23:41 | 08/12/2026 23:55 | fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices |
| `CP-H51-API-05` | Filtrado combinado AND en `GET /api/misiones`, ordenamiento por prioridad (H48) y catálogo `GET /api/eventos-atp` | Funcional / Integración | Endpoint / BD | Crítica | Token `supervisor@valdivia.cl`, misión `MIS-2026-0014` (Norte, `DESPACHADA`, `11/11/2026`) y 5 Eventos ATP en PostgreSQL | `GET /api/misiones?delegacionId=30000000-0000-4000-8000-000000000001&estado=DESPACHADA&fechaDesde=2026-11-11&fechaHasta=2026-11-11&busqueda=INC-2026-4555`, `ordenarPor=prioridad&orden=desc` y `GET /api/eventos-atp` | HTTP `200 OK` en misiones combinadas, orden jerárquico `CRITICA > ALTA` y catálogo ATP `200 OK` | `MIS-2026-0014` (`total: 1`), ordenamiento jerárquico verificado (`CRITICA` antes que `ALTA`) y `GET /api/eventos-atp` (`total: 5`) en `200 OK` | APROBADO | 07/12/2026 23:41 | 08/12/2026 23:55 | fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI |
| `CP-H51-API-06` | Filtrado por `eventoAtpId` en `GET /api/incidentes` y `GET /api/misiones` (UUID válido `200`, UUID inválido `400`, verificación SQL relacional) | Integración / Validación | Endpoint / SQL | Alta | Evento ATP `52d1ce84-1122-4f11-981d-2be3d0288493` y prueba transaccional `ROLLBACK` previa sobre `INC-2026-0004` / `MIS-2026-0002` | `GET /api/incidentes?eventoAtpId=52d1ce84-1122-4f11-981d-2be3d0288493` y `GET /api/misiones?eventoAtpId=52d1ce84-1122-4f11-981d-2be3d0288493` | HTTP `200 OK` con UUID válido, HTTP `400` con UUID inválido y resolución SQL multi-entidad correcta | En Re-Test: `HTTP 200 OK` (`total: 0` sin vínculos activos en BD semilla) manteniendo contrato validado de UUID y joins multi-entidad | APROBADO | 07/12/2026 23:41 | 08/12/2026 23:56 | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |
| `CP-H51-API-07` | Validación de rango `fechaDesde` / `fechaHasta` (>366 días `400`, 366 días `200`, bisiesto `2024-02-29` `200` vs `2026-02-29` `400`, `soloHoy=true`) | Límite / Validación | Endpoint / Zod | Alta | Endpoints `/api/incidentes` y `/api/misiones` activos con perfil `Supervisor` | Rango `366d` (`2025-11-01..2026-11-02`), `367d`, `2024-02-29`, `2026-02-29` y `soloHoy=true` en `/api/incidentes` | HTTP `400` en `>366d` y `2026-02-29`; HTTP `200` en `366d`, `2024-02-29` y `soloHoy=true` | `366d` (`200`), `367d` (`400`), `2024-02-29` (`200`), `2026-02-29` (`400`) y `soloHoy=true` (`200`, `total: 0`) conformes | APROBADO | 07/12/2026 23:41 | 08/12/2026 23:55 | fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices |
| `CP-H51-API-08` | Sanitización de comodines PostgreSQL `ILIKE` (`%`, `_`) en `busqueda` en `/api/incidentes` y `/api/misiones` | Seguridad / Robustez | Repositorio / SQL | Alta | Incidentes `INC-2026-0006` e `INC-EST-0006` con `"100%"` literal en `descripcion` (`41` totales) y `38` misiones | `GET /api/incidentes?busqueda=%25`, `?_` y `GET /api/misiones?busqueda=%25` | Búsqueda literal sin expandir `%` ni `_` como comodines sobre toda la tabla | En incidentes `%25` retorna solo `total: 2` (`"100%"`), `_` retorna `total: 0`; en misiones `%25` retorna `total: 0` | APROBADO | 07/12/2026 23:40 | 08/12/2026 23:55 | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |
| `CP-H51-API-09` | Respuesta estándar vacía para renderizado de `EmptyState` cuando no existen coincidencias (`meta.total: 0`) | Funcional / Contrato | Endpoint / Servicio | Alta | Criterio de búsqueda inexistente en PostgreSQL con perfil `Supervisor` | `GET /api/incidentes?busqueda=NO_EXISTE_XYZ_999999` y `GET /api/misiones?busqueda=NO_EXISTE_XYZ_999999` | HTTP `200 OK` con `data: []` y `meta: { total: 0, page: 1, limit: 20, totalPages: 0, hasNext: false, hasPrev: false }` | Ambos endpoints retornan `HTTP 200 OK` con `data: []` y `meta.total: 0`, `totalPages: 0` exactos | APROBADO | 07/12/2026 23:40 | 08/12/2026 23:55 | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |
| `CP-H51-API-10` | Límite máximo de `120` caracteres y recorte de espacios en `busqueda` para `GET /api/misiones` | Límite / Validación | Endpoint / Zod | Media | Token `Supervisor` autenticado | `GET /api/misiones?busqueda=<121 chars>` y `GET /api/misiones?busqueda=%20%20%20` | HTTP `400` con `La búsqueda no puede superar 120 caracteres` ante `121` chars; HTTP `200` ante espacios | `121` chars retorna `HTTP 400 Bad Request`; solo espacios retorna `HTTP 200 OK` (`total: 38` en Ronda 1) | APROBADO | 07/12/2026 23:41 | - | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |
| `CP-H51-API-11` | Ejecución e idempotencia DDL de migraciones `063`, `093` y `094` en PostgreSQL 16 | Base de Datos / Migración | Migración / Kysely | Crítica | PostgreSQL 16 operativo y suites `063_*`, `093_*`, `094_*.test.ts` | `npm run db:migrate`, consulta a `kysely_migration` / `\d+ incidente` y suites Vitest de migraciones | Migraciones `063`, `093` y `094` aplicadas e idempotentes en PostgreSQL | `063`, `093` y `094` registradas en `kysely_migration`, índices activos verificados y `7/7` tests unitarios (`2+3+2`) aprobados | APROBADO | 07/12/2026 23:39 | 08/12/2026 23:57 | fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices |
| `CP-H51-API-12` | Contrato OpenAPI 3.0 en `GET /openapi.json` exponiendo parámetros homogéneos H51 y permiso `incidentes:leer` | Contrato / OpenAPI | OpenAPI / Spec | Alta | Servidor API y suite `openapi.json/__tests__/route.test.ts` | `GET /openapi.json` y `npx vitest run src/app/openapi.json/__tests__/route.test.ts` | OpenAPI `3.0.0` con parámetros H51 y respuestas `403` documentando `incidentes:kanban o incidentes:leer` y `misiones:leer` | Spec vivo expone `13` params en `/api/incidentes` (`incidentes:kanban o incidentes:leer`), `15` en `/api/misiones` (`misiones:leer`) y `1/1` test aprobado (`293ms`) | APROBADO | 07/12/2026 23:41 | 08/12/2026 23:57 | fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices |
| `CP-H51-API-13` | Documentación técnica del estándar transversal H51 en `docs/api/` y `docs/database/README.md` | Documentación | Documentación Técnica | Media | Archivos `docs/api/estandar-filtros-listados.md`, `incidentes.md`, `misiones.md` y `docs/database/README.md` | Inspección de paridad de parámetros, notas RBAC `incidentes:leer` / `misiones:leer` y registro de migraciones `063`, `093` y `094` | Documentación API y física de BD alineadas con implementación y migraciones | Documentación técnica actualizada en API y diccionario físico de base de datos | APROBADO | 07/12/2026 23:37 | 08/12/2026 23:56 | fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices |
| `CP-H51-API-14` | Verificación de sincronización Gitflow frente a `origin/develop` | Integración / Git | Control de Versiones | Alta | Rama `feature/h51-filtros-homogeneos-supervisor` sincronizada con `origin` | `git rev-list --left-right --count origin/develop...HEAD` y `git merge-tree --write-tree origin/develop HEAD` | `0` commits detrás de `origin/develop` y árbol de fusión sin conflictos | `0` commits detrás (`10` adelante incluyendo fixes H48 y H51) y `merge-tree` limpio sin conflictos | APROBADO | 07/12/2026 23:37 | 08/12/2026 23:57 | chore(git): integrar origin/feature/h48-listado-misiones-supervisor y resolver conflictos |
| `CP-H51-API-15` | Ejecución de suites Vitest (focalizadas y regresión completa), chequeo TypeScript, ESLint y `next build` | Automatización / Calidad Estática | Unitaria / Sistema | Crítica | Entorno Node.js / Vitest / Next.js completo tras commits de corrección y pruebas de regresión | `npx vitest run` (12 y 16 archivos), `npm test -- --run`, `npx next typegen && npx tsc --noEmit`, `npm run lint`, `npm run build` | 100% de pruebas aprobadas y `0` errores de tipado, lint y compilación | `81/81` en `12` archivos focalizados (`1.75s`), `128/128` en `16` archivos (`2.56s`), `1518/1518` en `152` archivos globales (`12.18s`), `0` errores `tsc`/`lint` y build `30/30` exitoso | APROBADO | 07/12/2026 23:42 | 08/12/2026 23:57 | test(h51): agregar pruebas de regresion para BUG-H51-API-01 a BUG-H51-API-06 |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H51-API-01	Acceso RBAC de lectura del perfil SUPERVISOR a GET /api/incidentes y GET /api/incidentes/{id} con enmascaramiento PII	Seguridad / RBAC	Route Handler / Auth	Crítica	Usuario supervisor@valdivia.cl autenticado (incidentes:leer en migración 063, sin incidentes:kanban) vs encargado@valdivia.cl	GET /api/incidentes?delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION&limit=1 y GET /api/incidentes/f4130000-0000-4000-8000-000000000001 [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK autorizando permiso incidentes:leer, PII del informante enmascarada para Supervisor y contrato OpenAPI actualizado	En Re-Test: SUPERVISOR recibe HTTP 200 OK (total: 4 filtrados / 41 totales), detalle enmascara rut: 21.***.***-9, telefono: +56 9 **** 9999 y asteriskCallId: null, mientras Encargado mantiene PII íntegra; OpenAPI y docs/api/incidentes.md reflejan incidentes:leer	CORREGIDO	07/12/2026 23:40	08/12/2026 23:56	fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices
BUG-H51-API-02	Exactitud de límites horarios en fechaDesde, fecha y soloHoy bajo zona America/Santiago en PostgreSQL	Negocio / Temporal	Repositorio / SQL	Crítica	PostgreSQL en TimeZone = UTC con registros INC-2026-9932 (10/11 18:39 CLT) y MIS-2026-0005 (04/10 22:57 CLT)	GET /api/incidentes?fechaDesde=2026-11-11&fechaHasta=2026-11-11&busqueda=INC-2026-9932, 2026-09-30..2026-09-30, y GET /api/misiones?fechaDesde=2026-10-05&fechaHasta=2026-10-05&busqueda=MIS-2026-0005	Excluir registros del día previo en hora Chile (::timestamp AT TIME ZONE 'America/Santiago') y usar reloj Chile en soloHoy	En Re-Test: 2026-11-11 (INC-2026-9932) retorna total: 0 y 2026-11-10 retorna total: 1; 2026-09-30 retorna exactamente 8 incidentes; 2026-10-05 (MIS-2026-0005) retorna total: 0 y 2026-10-04 retorna total: 1	CORREGIDO	07/12/2026 23:40	08/12/2026 23:56	fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices
BUG-H51-API-03	Tolerancia a parámetros de consulta vacíos en GET /api/incidentes y GET /api/misiones	Integración / Validación	Route Handler / Zod	Alta	Tokens JWT válidos de Supervisor y helper normalizarQueryParams	GET /api/incidentes?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=&limit=1 y GET /api/misiones?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=&limit=1	HTTP 200 OK ignorando parámetros vacíos para compatibilidad con URLSearchParams	En Re-Test: ambos endpoints responden HTTP 200 OK (meta.total: 41 en incidentes y meta.total: 38 en misiones)	CORREGIDO	07/12/2026 23:40	08/12/2026 23:56	fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices
BUG-H51-API-04	Coherencia territorial del filtro delegacionId en GET /api/misiones respecto a delegacionNombre proyectada	Funcional / Integridad	Repositorio / SQL	Alta	Misiones con patrulla o cuadrilla de una delegación atendiendo incidentes/eventos en otra delegación	GET /api/misiones?delegacionId={3000...0001, 0002, 0003}&limit=100 [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	Todas las filas retornadas deben coincidir en delegacionId con el parámetro filtrado	En Re-Test: ...0001 (13/13), ...0002 (13/13) y ...0003 (6/6) retornaron mismatches=[] (0 inconsistencias territoriales)	CORREGIDO	07/12/2026 23:40	08/12/2026 23:55	fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices
BUG-H51-API-05	Homogeneidad de busqueda (max(120), .trim(), folio y tipo_afectacion) en GET /api/incidentes	Contrato / Funcional	Schema / Repositorio	Media	Incidente INC-H41-QA-001 con folio: FOL-H41-0001, incidentes con tipoAfectacion: Anegamiento y cadena de 121 caracteres	GET /api/incidentes?busqueda=<121 chars>, ?busqueda=FOL-H41-0001 y ?busqueda=Anegamiento [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 400 ante 121 chars y HTTP 200 encontrando por folio (FOL-H41-0001) y tipoAfectacion	En Re-Test: 121 chars retorna HTTP 400 Bad Request (La búsqueda no puede superar 120 caracteres); FOL-H41-0001 retorna total: 1 (INC-H41-QA-001) y Anegamiento retorna total: 15	CORREGIDO	07/12/2026 23:42	08/12/2026 23:56	fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices
BUG-H51-API-06	Validación calendario de fecha, sargabilidad de índice 094 (estado) y actualización de docs/database/README.md	Robustez / BD / Docs	Schema / Índice / Docs	Media	Servidor API conectado a PostgreSQL 16 con migración 094 y estados canónicos en incidente	GET /api/incidentes?fecha=2026-02-30, EXPLAIN multicriterio en incidente e inspección de docs/database/README.md	HTTP 400 Bad Request para 2026-02-30, uso completo del índice idx_incidente_delegacion_estado_creado_en y migración 094 documentada	En Re-Test: fecha=2026-02-30 responde HTTP 400 Bad Request; EXPLAIN confirma Index Scan using idx_incidente_delegacion_estado_creado_en con estado = 'EN_ATENCION' sin Sort; README.md documenta 063, 093 y 094	CORREGIDO	07/12/2026 23:40	08/12/2026 23:56	fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices
CP-H51-API-01	Validación unitaria de FiltrosSupervisorQuerySchema, esFechaCalendarioIsoValida, sanitizarPatronBusquedaIlike y normalizarQueryParams	Unitaria / Esquema	Schema compartido	Crítica	Suite Vitest operativa en src/lib/shared/__tests__/supervisor-filters.schema.test.ts	npx vitest run src/lib/shared/__tests__/supervisor-filters.schema.test.ts	7/7 pruebas unitarias aprobadas cubriendo calendario real, rango máximo, escape ILIKE y normalización de vacíos	7/7 pruebas aprobadas en 13ms verificando calendario, rango de 366 días, sanitización \%_ y normalizarQueryParams	APROBADO	07/12/2026 23:42	08/12/2026 23:57	test(h51): agregar pruebas de regresion para BUG-H51-API-01 a BUG-H51-API-06
CP-H51-API-02	Control de autenticación JWT (401) y autorización RBAC (403) en GET /api/misiones y GET /api/incidentes	Seguridad / RBAC	Route Handler	Crítica	Peticiones sin token y token de callcenter@valdivia.cl sin permisos incidentes:kanban, incidentes:leer ni misiones:leer	GET /api/incidentes sin header Authorization y GET /api/incidentes / GET /api/misiones con <TOKEN_CALLCENTER>	HTTP 401 Unauthorized sin token y HTTP 403 Forbidden para Call Center en ambos endpoints	401 Unauthorized y 403 Forbidden exactos en ambos endpoints (incidentes:kanban, incidentes:leer / misiones:leer)	APROBADO	07/12/2026 23:42	08/12/2026 23:55	fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices
CP-H51-API-03	Garantía de solo lectura para SUPERVISOR con bloqueo 403 en mutaciones tácticas y KPIs Kanban	Seguridad / RBAC	Endpoint / Auth	Crítica	Token JWT de supervisor@valdivia.cl activo	POST /api/misiones, POST /api/incidentes/manual y GET /api/incidentes/kpis con <TOKEN_SUPERVISOR>	HTTP 403 Forbidden en endpoints mutadores y de operación Kanban	Re-Test confirma HTTP 403 Forbidden en POST /api/misiones (misiones:asignar), POST /api/incidentes/manual (crear_incidente_manual) y /api/incidentes/kpis (incidentes:kanban)	APROBADO	07/12/2026 23:41	08/12/2026 23:55	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H51-API-04	Filtrado combinado conjuntivo AND en GET /api/incidentes consumido por SUPERVISOR y estándar meta	Funcional / Integración	Endpoint / BD	Crítica	Token supervisor@valdivia.cl e incidente INC-H41-QA-001 (FOL-H41-0001, Norte, EN_ATENCION, 26/11/2026)	GET /api/incidentes?delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION&fechaDesde=2026-11-26&fechaHasta=2026-11-26&busqueda=FOL-H41-0001	HTTP 200 OK retornando intersección exacta AND con objeto meta estándar H34	HTTP 200 OK, meta: { total: 1, page: 1, limit: 20, totalPages: 1, hasNext: false, hasPrev: false } con INC-H41-QA-001 (y total: 4 en Norte EN_ATENCION)	APROBADO	07/12/2026 23:41	08/12/2026 23:55	fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices
CP-H51-API-05	Filtrado combinado AND en GET /api/misiones, ordenamiento por prioridad (H48) y catálogo GET /api/eventos-atp	Funcional / Integración	Endpoint / BD	Crítica	Token supervisor@valdivia.cl, misión MIS-2026-0014 (Norte, DESPACHADA, 11/11/2026) y 5 Eventos ATP en PostgreSQL	GET /api/misiones?delegacionId=30000000-0000-4000-8000-000000000001&estado=DESPACHADA&fechaDesde=2026-11-11&fechaHasta=2026-11-11&busqueda=INC-2026-4555, ordenarPor=prioridad&orden=desc y GET /api/eventos-atp	HTTP 200 OK en misiones combinadas, orden jerárquico CRITICA > ALTA y catálogo ATP 200 OK	MIS-2026-0014 (total: 1), ordenamiento jerárquico verificado (CRITICA antes que ALTA) y GET /api/eventos-atp (total: 5) en 200 OK	APROBADO	07/12/2026 23:41	08/12/2026 23:55	fix(misiones): resolver observaciones de QA H48 en listado, detalle y OpenAPI
CP-H51-API-06	Filtrado por eventoAtpId en GET /api/incidentes y GET /api/misiones (UUID válido 200, UUID inválido 400, verificación SQL relacional)	Integración / Validación	Endpoint / SQL	Alta	Evento ATP 52d1ce84-1122-4f11-981d-2be3d0288493 y prueba transaccional ROLLBACK previa sobre INC-2026-0004 / MIS-2026-0002	GET /api/incidentes?eventoAtpId=52d1ce84-1122-4f11-981d-2be3d0288493 y GET /api/misiones?eventoAtpId=52d1ce84-1122-4f11-981d-2be3d0288493	HTTP 200 OK con UUID válido, HTTP 400 con UUID inválido y resolución SQL multi-entidad correcta	En Re-Test: HTTP 200 OK (total: 0 sin vínculos activos en BD semilla) manteniendo contrato validado de UUID y joins multi-entidad	APROBADO	07/12/2026 23:41	08/12/2026 23:56	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
CP-H51-API-07	Validación de rango fechaDesde / fechaHasta (>366 días 400, 366 días 200, bisiesto 2024-02-29 200 vs 2026-02-29 400, soloHoy=true)	Límite / Validación	Endpoint / Zod	Alta	Endpoints /api/incidentes y /api/misiones activos con perfil Supervisor	Rango 366d (2025-11-01..2026-11-02), 367d, 2024-02-29, 2026-02-29 y soloHoy=true en /api/incidentes	HTTP 400 en >366d y 2026-02-29; HTTP 200 en 366d, 2024-02-29 y soloHoy=true	366d (200), 367d (400), 2024-02-29 (200), 2026-02-29 (400) y soloHoy=true (200, total: 0) conformes	APROBADO	07/12/2026 23:41	08/12/2026 23:55	fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices
CP-H51-API-08	Sanitización de comodines PostgreSQL ILIKE (%, _) en busqueda en /api/incidentes y /api/misiones	Seguridad / Robustez	Repositorio / SQL	Alta	Incidentes INC-2026-0006 e INC-EST-0006 con "100%" literal en descripcion (41 totales) y 38 misiones	GET /api/incidentes?busqueda=%25, ?_ y GET /api/misiones?busqueda=%25	Búsqueda literal sin expandir % ni _ como comodines sobre toda la tabla	En incidentes %25 retorna solo total: 2 ("100%"), _ retorna total: 0; en misiones %25 retorna total: 0	APROBADO	07/12/2026 23:40	08/12/2026 23:55	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
CP-H51-API-09	Respuesta estándar vacía para renderizado de EmptyState cuando no existen coincidencias (meta.total: 0)	Funcional / Contrato	Endpoint / Servicio	Alta	Criterio de búsqueda inexistente en PostgreSQL con perfil Supervisor	GET /api/incidentes?busqueda=NO_EXISTE_XYZ_999999 y GET /api/misiones?busqueda=NO_EXISTE_XYZ_999999	HTTP 200 OK con data: [] y meta: { total: 0, page: 1, limit: 20, totalPages: 0, hasNext: false, hasPrev: false }	Ambos endpoints retornan HTTP 200 OK con data: [] y meta.total: 0, totalPages: 0 exactos	APROBADO	07/12/2026 23:40	08/12/2026 23:55	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
CP-H51-API-10	Límite máximo de 120 caracteres y recorte de espacios en busqueda para GET /api/misiones	Límite / Validación	Endpoint / Zod	Media	Token Supervisor autenticado	GET /api/misiones?busqueda=<121 chars> y GET /api/misiones?busqueda=%20%20%20	HTTP 400 con La búsqueda no puede superar 120 caracteres ante 121 chars; HTTP 200 ante espacios	121 chars retorna HTTP 400 Bad Request; solo espacios retorna HTTP 200 OK (total: 38 en Ronda 1)	APROBADO	07/12/2026 23:41	-	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
CP-H51-API-11	Ejecución e idempotencia DDL de migraciones 063, 093 y 094 en PostgreSQL 16	Base de Datos / Migración	Migración / Kysely	Crítica	PostgreSQL 16 operativo y suites 063_*, 093_*, 094_*.test.ts	npm run db:migrate, consulta a kysely_migration / \d+ incidente y suites Vitest de migraciones	Migraciones 063, 093 y 094 aplicadas e idempotentes en PostgreSQL	063, 093 y 094 registradas en kysely_migration, índices activos verificados y 7/7 tests unitarios (2+3+2) aprobados	APROBADO	07/12/2026 23:39	08/12/2026 23:57	fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices
CP-H51-API-12	Contrato OpenAPI 3.0 en GET /openapi.json exponiendo parámetros homogéneos H51 y permiso incidentes:leer	Contrato / OpenAPI	OpenAPI / Spec	Alta	Servidor API y suite openapi.json/__tests__/route.test.ts	GET /openapi.json y npx vitest run src/app/openapi.json/__tests__/route.test.ts	OpenAPI 3.0.0 con parámetros H51 y respuestas 403 documentando incidentes:kanban o incidentes:leer y misiones:leer	Spec vivo expone 13 params en /api/incidentes (incidentes:kanban o incidentes:leer), 15 en /api/misiones (misiones:leer) y 1/1 test aprobado (293ms)	APROBADO	07/12/2026 23:41	08/12/2026 23:57	fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices
CP-H51-API-13	Documentación técnica del estándar transversal H51 en docs/api/ y docs/database/README.md	Documentación	Documentación Técnica	Media	Archivos docs/api/estandar-filtros-listados.md, incidentes.md, misiones.md y docs/database/README.md	Inspección de paridad de parámetros, notas RBAC incidentes:leer / misiones:leer y registro de migraciones 063, 093 y 094	Documentación API y física de BD alineadas con implementación y migraciones	Documentación técnica actualizada en API y diccionario físico de base de datos	APROBADO	07/12/2026 23:37	08/12/2026 23:56	fix(incidentes,misiones,seguridad): resolver observaciones QA H51 en RBAC, zona horaria, query params, busqueda e indices
CP-H51-API-14	Verificación de sincronización Gitflow frente a origin/develop	Integración / Git	Control de Versiones	Alta	Rama feature/h51-filtros-homogeneos-supervisor sincronizada con origin	git rev-list --left-right --count origin/develop...HEAD y git merge-tree --write-tree origin/develop HEAD	0 commits detrás de origin/develop y árbol de fusión sin conflictos	0 commits detrás (10 adelante incluyendo fixes H48 y H51) y merge-tree limpio sin conflictos	APROBADO	07/12/2026 23:37	08/12/2026 23:57	chore(git): integrar origin/feature/h48-listado-misiones-supervisor y resolver conflictos
CP-H51-API-15	Ejecución de suites Vitest (focalizadas y regresión completa), chequeo TypeScript, ESLint y next build	Automatización / Calidad Estática	Unitaria / Sistema	Crítica	Entorno Node.js / Vitest / Next.js completo tras commits de corrección y pruebas de regresión	npx vitest run (12 y 16 archivos), npm test -- --run, npx next typegen && npx tsc --noEmit, npm run lint, npm run build	100% de pruebas aprobadas y 0 errores de tipado, lint y compilación	81/81 en 12 archivos focalizados (1.75s), 128/128 en 16 archivos (2.56s), 1518/1518 en 152 archivos globales (12.18s), 0 errores tsc/lint y build 30/30 exitoso	APROBADO	07/12/2026 23:42	08/12/2026 23:57	test(h51): agregar pruebas de regresion para BUG-H51-API-01 a BUG-H51-API-06
```

---

## 5. Guía de Ejecución Paso a Paso

### 5.1. Migración Kysely, Análisis Estático, Build y Suites Automatizadas (Re-Test)

```bash
# 1. Integración Gitflow y aplicación de migraciones 063, 093 y 094
git rev-list --left-right --count origin/develop...HEAD
git merge-tree --write-tree origin/develop HEAD
npm run db:migrate

# 2. Chequeo de tipos, ESLint y compilación de producción
npx next typegen && npx tsc --noEmit
npm run lint
npm run build

# 3. Suites focalizadas de HU-51, H48, migración 063 y OpenAPI
npx vitest run \
  src/lib/shared/__tests__/supervisor-filters.schema.test.ts \
  src/lib/db/migrations/__tests__/063_permiso_incidentes_leer.test.ts \
  src/lib/db/migrations/__tests__/093_permiso_misiones_leer_supervisor_e_indices.test.ts \
  src/lib/db/migrations/__tests__/094_indices_filtros_homogeneos_supervisor.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.schema.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.repository.test.ts \
  src/modules/misiones/__tests__/mision-listado.test.ts \
  src/modules/misiones/__tests__/mision-listado.repository.test.ts \
  src/app/api/incidentes/__tests__/route.test.ts \
  src/app/api/incidentes/\[id\]/__tests__/route.test.ts \
  src/app/api/misiones/__tests__/route.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  --reporter=verbose

# 4. Suite completa de regresión
npm test -- --run
```

Salida observada en Re-Test (`08/12/2026 23:54`–`23:57`):

```text
[OK] Migración Kysely ejecutada con éxito: "063_permiso_incidentes_leer"
[OK] Migración Kysely ejecutada con éxito: "094_indices_filtros_homogeneos_supervisor"
Todas las migraciones se completaron correctamente.

 ✓ src/lib/db/migrations/__tests__/094_indices_filtros_homogeneos_supervisor.test.ts (2 tests) 6ms
 ✓ src/lib/db/migrations/__tests__/063_permiso_incidentes_leer.test.ts (2 tests) 7ms
 ✓ src/lib/db/migrations/__tests__/093_permiso_misiones_leer_supervisor_e_indices.test.ts (3 tests) 8ms
 ✓ src/lib/shared/__tests__/supervisor-filters.schema.test.ts (7 tests) 13ms
 ✓ src/modules/misiones/__tests__/mision-listado.test.ts (10 tests) 17ms
 ✓ src/modules/misiones/__tests__/mision-listado.repository.test.ts (3 tests) 18ms
 ✓ src/modules/incidentes/__tests__/incidente-kanban.repository.test.ts (3 tests) 23ms
 ✓ src/app/api/misiones/__tests__/route.test.ts (20 tests) 51ms
 ✓ src/modules/incidentes/__tests__/incidente-kanban.schema.test.ts (14 tests) 33ms
 ✓ src/app/api/incidentes/[id]/__tests__/route.test.ts (6 tests) 19ms
 ✓ src/app/api/incidentes/__tests__/route.test.ts (10 tests) 30ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 293ms

Test Files  12 passed (12)
     Tests  81 passed (81)
  Duration  1.75s

Test Files  152 passed (152)
     Tests  1518 passed (1518)
  Duration  12.18s

✓ Compiled successfully in 2.9s
✓ Finished TypeScript in 24.7s
Generating static pages using 15 workers (30/30)
```

### 5.2. Autenticación de Perfiles de Prueba

```bash
BASE="http://127.0.0.1:3099"

TOKEN_SUP=$(curl -sS -X POST "$BASE/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data.token)')

TOKEN_ENC=$(curl -sS -X POST "$BASE/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data.token)')

TOKEN_CC=$(curl -sS -X POST "$BASE/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data.token)')
```

### 5.3. Evidencias de Verificación Re-Test sobre Defectos Subsanados (`BUG-H51-API-01` a `BUG-H51-API-06`)

#### `BUG-H51-API-01`: Acceso `200 OK` de `SUPERVISOR` en `GET /api/incidentes` y enmascaramiento PII en `GET /api/incidentes/{id}`

```bash
curl -sS -i "$BASE/api/incidentes?limit=1&delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION" \
  -H "Authorization: Bearer $TOKEN_SUP"

curl -sS -i "$BASE/api/incidentes/f4130000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer $TOKEN_SUP"

curl -sS -i "$BASE/api/incidentes/f4130000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer $TOKEN_ENC"
```

```http
HTTP/1.1 200 OK
{"message":"Listado de incidentes obtenido exitosamente","data":[{"id":"f4130000-0000-4000-8000-000000000001","codigo":"INC-H41-QA-001","codigoSeguimiento":"41000001","tipoAfectacion":"Inundación","descripcion":"Anegamiento severo en acceso a viviendas con riesgo de ingreso de agua a dormitorios. Verificación previa completada y cuadrilla despachada.","direccion":"Pasaje Los Canelos 145, Sector Las Ánimas, Valdivia","latitud":-39.8052,"longitud":-73.2295,"estado":"EN_ATENCION","prioridad":"CRITICA","prioridadSugerida":null,"justificacionPrioridad":null,"totalReportesTerreno":1,"requiereAsistenciaSocial":true,"personasAfectadas":4,"eventoAsistenciaSocial":null,"fechaCierre":null,"motivoNoAbordable":null,"dictamenTerreno":null,"fuenteOrigen":"FUNCIONARIO_TERRENO","informanteNombre":"Vecina Sector H41","delegacionNombre":"Delegación Municipal Norte","totalMisiones":2,"eventoAtpId":null,"tieneMisionDespachada":true,"tieneMisionEnCurso":false,"verificado":true,"faenasCuadrillaCompletadas":false,"estadoTerrenoFinal":null,"horasHombreRegistradas":null,"reclasificadoEnTerreno":true,"justificacionReclasificacion":null,"creadoEn":"2026-11-26T17:01:19.590Z","actualizadoEn":"2026-11-26T19:31:19.590Z"}],"meta":{"total":4,"page":1,"limit":1,"totalPages":4,"hasNext":true,"hasPrev":false},"paginacion":{"total":4,"pagina":1,"limite":1,"totalPaginas":4,"tieneSiguiente":true,"tieneAnterior":false}}
```

```text
Supervisor detalle (HTTP/1.1 200 OK):
{"codigo": "INC-H41-QA-001", "informante": {"id": "f4160000-0000-4000-8000-000000000001", "rut": "21.***.***-9", "nombre": "Vecina Sector H41", "telefono": "+56 9 **** 9999"}, "asteriskCallId": null}

Encargado detalle (HTTP/1.1 200 OK):
{"codigo": "INC-H41-QA-001", "informante": {"id": "f4160000-0000-4000-8000-000000000001", "rut": "21419999-9", "nombre": "Vecina Sector H41", "telefono": "+56941009999"}, "asteriskCallId": null}
```

#### `BUG-H51-API-02`: Corrección de límites horarios bajo `America/Santiago`

```bash
curl -sS -i "$BASE/api/incidentes?fechaDesde=2026-11-11&fechaHasta=2026-11-11&busqueda=INC-2026-9932" \
  -H "Authorization: Bearer $TOKEN_SUP"

curl -sS -i "$BASE/api/incidentes?fechaDesde=2026-11-10&fechaHasta=2026-11-10&busqueda=INC-2026-9932" \
  -H "Authorization: Bearer $TOKEN_SUP"

curl -sS -i "$BASE/api/misiones?fechaDesde=2026-10-05&fechaHasta=2026-10-05&busqueda=MIS-2026-0005" \
  -H "Authorization: Bearer $TOKEN_SUP"
```

```http
// Incidentes 2026-11-11 (INC-2026-9932 excluido): HTTP/1.1 200 OK
{"message":"Listado de incidentes obtenido exitosamente","data":[],"meta":{"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false},"paginacion":{"total":0,"pagina":1,"limite":20,"totalPaginas":0,"tieneSiguiente":false,"tieneAnterior":false}}

// Incidentes 2026-11-10 (INC-2026-9932 incluido correctamente): HTTP/1.1 200 OK
{"message":"Listado de incidentes obtenido exitosamente","data":[{"id":"dd7db71e-e878-4b58-a115-a848dc88bb38","codigo":"INC-2026-9932","creadoEn":"2026-11-10T21:39:40.211Z",...}],"meta":{"total":1,"page":1,"limit":20,"totalPages":1,"hasNext":false,"hasPrev":false}}

// Misiones 2026-10-05 (MIS-2026-0005 excluida): HTTP/1.1 200 OK
{"message":"Listado de misiones obtenido exitosamente","data":[],"meta":{"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false}}
```

#### `BUG-H51-API-03`: Tolerancia `HTTP 200 OK` ante parámetros de consulta vacíos (`normalizarQueryParams`)

```bash
curl -sS -i "$BASE/api/incidentes?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=&limit=1" \
  -H "Authorization: Bearer $TOKEN_SUP"

curl -sS -i "$BASE/api/misiones?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=&limit=1" \
  -H "Authorization: Bearer $TOKEN_SUP"
```

```http
// Incidentes params vacíos: HTTP/1.1 200 OK
{"message": "Listado de incidentes obtenido exitosamente", "meta": {"total": 41, "page": 1, "limit": 1, "totalPages": 41, "hasNext": true, "hasPrev": false}}

// Misiones params vacíos: HTTP/1.1 200 OK
{"message": "Listado de misiones obtenido exitosamente", "meta": {"total": 38, "page": 1, "limit": 1, "totalPages": 38, "hasNext": true, "hasPrev": false}}
```

#### `BUG-H51-API-04`: Coherencia territorial de `delegacionId` en `GET /api/misiones`

```bash
curl -sS "$BASE/api/misiones?delegacionId=30000000-0000-4000-8000-000000000001&limit=100" \
  -H "Authorization: Bearer $TOKEN_SUP"
```

```text
delegacionId=30000000-0000-4000-8000-000000000001 (Norte): status=200, total=13, count=13, mismatches=[]
delegacionId=30000000-0000-4000-8000-000000000002 (Sur):   status=200, total=13, count=13, mismatches=[]
delegacionId=30000000-0000-4000-8000-000000000003 (Costa): status=200, total=6,  count=6,  mismatches=[]
```

#### `BUG-H51-API-05`: Homogeneidad de `busqueda` (`max(120)`, `folio` y `tipoAfectacion`)

```bash
LONG121=$(python3 -c 'print("a"*121)')
curl -sS -i "$BASE/api/incidentes?busqueda=FOL-H41-0001" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS -i "$BASE/api/incidentes?busqueda=$LONG121" -H "Authorization: Bearer $TOKEN_SUP"
```

```http
// busqueda=FOL-H41-0001: HTTP/1.1 200 OK
{"total": 1, "codigo": "INC-H41-QA-001", "tipoAfectacion": "Inundación"}

// busqueda=<121 chars>: HTTP/1.1 400 Bad Request
{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"busqueda","mensaje":"La búsqueda no puede superar 120 caracteres"}]}
```

#### `BUG-H51-API-06`: Validación `400` de `fecha` inexistente y plan de ejecución sobre índice `094`

```bash
curl -sS -i "$BASE/api/incidentes?fecha=2026-02-30" -H "Authorization: Bearer $TOKEN_SUP"

docker exec grupo1_postgres psql -U sgrai -d sgrai -c \
  "SET enable_seqscan = off; EXPLAIN (COSTS OFF) SELECT id, codigo FROM incidente WHERE delegacion_id = '30000000-0000-4000-8000-000000000001' AND estado = 'EN_ATENCION' ORDER BY creado_en DESC LIMIT 20;"
```

```http
HTTP/1.1 400 Bad Request
{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"fecha","mensaje":"fecha no corresponde a una fecha de calendario válida."}]}
```

```text
                                                           QUERY PLAN
---------------------------------------------------------------------------------------------------------------------------------
 Limit
   ->  Index Scan using idx_incidente_delegacion_estado_creado_en on incidente
         Index Cond: ((delegacion_id = '30000000-0000-4000-8000-000000000001'::uuid) AND ((estado)::text = 'EN_ATENCION'::text))
(3 rows)
```

### 5.4. Evidencias de Casos Aprobados (`CP-H51-API-01` a `CP-H51-API-15`)

#### `CP-H51-API-02` y `CP-H51-API-03`: Seguridad `401` / `403` y solo lectura de `SUPERVISOR`

```bash
curl -sS -i "$BASE/api/misiones"
curl -sS -i "$BASE/api/misiones" -H "Authorization: Bearer $TOKEN_CC"
curl -sS -i "$BASE/api/incidentes"
curl -sS -i "$BASE/api/incidentes" -H "Authorization: Bearer $TOKEN_CC"
curl -sS -i -X POST "$BASE/api/misiones" -H "Authorization: Bearer $TOKEN_SUP" -H "Content-Type: application/json" -d '{}'
curl -sS -i -X POST "$BASE/api/incidentes/manual" -H "Authorization: Bearer $TOKEN_SUP" -H "Content-Type: application/json" -d '{}'
curl -sS -i "$BASE/api/incidentes/kpis" -H "Authorization: Bearer $TOKEN_SUP"
```

```text
GET /api/misiones (sin token)          -> HTTP/1.1 401 {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
GET /api/misiones (Call Center)        -> HTTP/1.1 403 {"message":"No cuenta con el permiso requerido: misiones:leer"}
GET /api/incidentes (sin token)        -> HTTP/1.1 401 {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
GET /api/incidentes (Call Center)      -> HTTP/1.1 403 {"message":"No cuenta con ninguno de los permisos requeridos: incidentes:kanban, incidentes:leer"}
POST /api/misiones (Supervisor)        -> HTTP/1.1 403 {"message":"Acceso denegado. Se requiere el perfil de Administrador o el permiso 'misiones:asignar' para despachar misiones operativas."}
POST /api/incidentes/manual (Sup)      -> HTTP/1.1 403 {"message":"No cuenta con el permiso requerido: crear_incidente_manual"}
GET /api/incidentes/kpis (Supervisor)  -> HTTP/1.1 403 {"message":"No cuenta con el permiso requerido: incidentes:kanban"}
```

#### `CP-H51-API-04`, `CP-H51-API-05` y `CP-H51-API-09`: Consultas combinadas, catálogo ATP y `EmptyState`

```bash
curl -sS "$BASE/api/incidentes?delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION&fechaDesde=2026-11-26&fechaHasta=2026-11-26&busqueda=FOL-H41-0001" \
  -H "Authorization: Bearer $TOKEN_SUP"

curl -sS "$BASE/api/misiones?delegacionId=30000000-0000-4000-8000-000000000001&estado=DESPACHADA&fechaDesde=2026-11-11&fechaHasta=2026-11-11&busqueda=INC-2026-4555" \
  -H "Authorization: Bearer $TOKEN_SUP"

curl -sS "$BASE/api/misiones?ordenarPor=prioridad&orden=desc&limit=10" \
  -H "Authorization: Bearer $TOKEN_SUP"

curl -sS "$BASE/api/eventos-atp" \
  -H "Authorization: Bearer $TOKEN_SUP"

curl -sS "$BASE/api/incidentes?busqueda=NO_EXISTE_XYZ_999999" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/misiones?busqueda=NO_EXISTE_XYZ_999999" -H "Authorization: Bearer $TOKEN_SUP"
```

```json
// Incidentes combinado AND (200 OK - SUPERVISOR):
{"message":"Listado de incidentes obtenido exitosamente","data":[{"id":"f4130000-0000-4000-8000-000000000001","codigo":"INC-H41-QA-001","estado":"EN_ATENCION","delegacionNombre":"Delegación Municipal Norte"}],"meta":{"total":1,"page":1,"limit":20,"totalPages":1,"hasNext":false,"hasPrev":false}}

// Misiones combinado AND (200 OK - SUPERVISOR):
{"message":"Listado de misiones obtenido exitosamente","data":[{"id":"bb32f709-02d1-4a78-94ba-b2d548460652","codigo":"MIS-2026-0014","estado":"DESPACHADA","delegacionNombre":"Delegación Municipal Norte"}],"meta":{"total":1,"page":1,"limit":20,"totalPages":1,"hasNext":false,"hasPrev":false}}

// Catálogo ATP (200 OK - SUPERVISOR):
{"message":"Listado de Eventos ATP obtenido exitosamente.","meta":{"total":5,"page":1,"limit":20,"totalPages":1,"hasNext":false,"hasPrev":false}}

// EmptyState (200 OK - SUPERVISOR):
{"message":"Listado de incidentes obtenido exitosamente","data":[],"meta":{"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false}}
{"message":"Listado de misiones obtenido exitosamente","data":[],"meta":{"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false}}
```

#### `CP-H51-API-07`, `CP-H51-API-08` y `CP-H51-API-11`: Límites de fechas, sanitización `ILIKE` y verificación de índices `094`

```bash
curl -sS "$BASE/api/incidentes?fechaDesde=2025-11-01&fechaHasta=2026-11-03" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/incidentes?fechaDesde=2025-11-01&fechaHasta=2026-11-02&limit=1" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/incidentes?fechaDesde=2024-02-29&fechaHasta=2024-02-29" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/incidentes?fechaDesde=2026-02-29&fechaHasta=2026-02-29" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/incidentes?busqueda=%25" -H "Authorization: Bearer $TOKEN_SUP"

docker exec grupo1_postgres psql -U sgrai -d sgrai -c \
  "SELECT name, timestamp FROM kysely_migration WHERE name LIKE '063_%' OR name LIKE '093_%' OR name LIKE '094_%' ORDER BY name;"
```

```text
367 días (2025-11-01..2026-11-03) -> HTTP 400: El rango entre fechaDesde y fechaHasta no puede superar los 366 días.
366 días (2025-11-01..2026-11-02) -> HTTP 200 OK
2024-02-29 (bisiesto) -> HTTP 200 OK | 2026-02-29 (no bisiesto) -> HTTP 400: fechaDesde no corresponde a una fecha de calendario válida.
busqueda=%25 en /api/incidentes -> HTTP 200 OK (meta.total: 2, coincidiendo exactamente con INC-2026-0006 e INC-EST-0006 que contienen "100%")

Migraciones verificadas en PostgreSQL (kysely_migration):
- 063_permiso_incidentes_leer                    (2026-12-09T02:52:55.589Z)
- 093_permiso_misiones_leer_supervisor_e_indices (2026-12-08T02:09:37.131Z)
- 094_indices_filtros_homogeneos_supervisor      (2026-12-09T02:52:55.607Z)
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación / Requisito HU-51 | Alcance Backend (`sgrai-api`) | Casos de Prueba Vinculados | Estado de Cumplimiento | Observaciones |
|---|---|---|---|---|
| **CA-1 y CA-2:** Soporte transversal de filtros estandarizados (`delegacionId`, `estado`, `fechaDesde`, `fechaHasta`, `eventoAtpId`, `busqueda`) en los endpoints consumidos por el Supervisor. | Endpoints `GET /api/incidentes`, `GET /api/misiones`, esquema compartido `FiltrosSupervisorQuerySchema`, RBAC para `SUPERVISOR`, catálogo `GET /api/eventos-atp` e índices `063`, `093` y `094`. (`GET /api/dashboard/estadisticas` reside en rama dependiente H45). | `CP-H51-API-01`, `CP-H51-API-04`, `CP-H51-API-05`, `CP-H51-API-06`, `CP-H51-API-11`, `CP-H51-API-12`, `BUG-H51-API-01`, `BUG-H51-API-02`, `BUG-H51-API-04`, `BUG-H51-API-05` | 🟢 Cumplido | Subsanados `BUG-H51-API-01` (RBAC `incidentes:leer` + enmascaramiento PII), `BUG-H51-API-02` (límites `America/Santiago`), `BUG-H51-API-04` (`delegacion.id` efectivo en misiones) y `BUG-H51-API-05` (homogeneidad `busqueda` con `folio` y `tipo_afectacion`). |
| **CA-3 y CA-4:** Sincronización bidireccional con `URLSearchParams` y limpieza de filtros a valores por defecto. | Tolerancia a query params vacíos generados por sincronización de URL y restablecimiento de controles sin errores `400`. | `BUG-H51-API-03`, `CP-H51-API-01`, `CP-H51-API-10` | 🟢 Cumplido | Subsanado `BUG-H51-API-03` mediante `normalizarQueryParams` en `GET /api/incidentes` y `GET /api/misiones` (`HTTP 200 OK` ante `?delegacionId=&estado=...`). |
| **CA-5:** Interacción inmediata con tablas y gráficos mediante respuestas estándar H34 y optimización SQL. | Paginación estándar `meta`, sanitización `ILIKE`, validación de rango <= 366 días e índices compuestos `094`. | `CP-H51-API-04`, `CP-H51-API-07`, `CP-H51-API-08`, `CP-H51-API-11`, `CP-H51-API-15`, `BUG-H51-API-06` | 🟢 Cumplido | Subsanado `BUG-H51-API-06`: `fecha` inexistente valida `HTTP 400` y filtro directo sobre `incidente.estado` aprovecha `idx_incidente_delegacion_estado_creado_en` sin nodo `Sort`. |
| **CA-6:** Despliegue consistente de `EmptyState` cuando la combinación de filtros no arroja resultados. | Retorno `HTTP 200 OK` con `data: []` y `meta.total: 0, totalPages: 0` sin errores ante ausencia de coincidencias. | `CP-H51-API-09` | 🟢 Cumplido | Verificado en Re-Test en vivo en `GET /api/incidentes` y `GET /api/misiones` con perfil `SUPERVISOR`. |
| **CA-7:** Construcción de UI accesible con CSS Modules y tokens institucionales (`sgrai-web`) y documentación técnica (`sgrai-api`). | Contrato OpenAPI 3.0, documentación `docs/api/` y `docs/database/README.md`, y control de versiones Gitflow. | `CP-H51-API-12`, `CP-H51-API-13`, `CP-H51-API-14`, `CP-H51-API-15`, `BUG-H51-API-01`, `BUG-H51-API-06` | 🟢 Cumplido | `BarraFiltrosSupervisor` y CSS Modules residen en `sgrai-web`; en `sgrai-api`, OpenAPI `3.0.0`, `docs/api/incidentes.md`, `docs/api/misiones.md` y `docs/database/README.md` (`063`, `093`, `094`) quedaron completos y sin conflictos Gitflow. |


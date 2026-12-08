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
>
> **Fecha de Auditoría Inicial:** 07/12/2026 23:42  
> **Estado de Certificación:** 🔴 **RECHAZADO (6 Defectos Abiertos Pendientes de Corrección)**

---

## 1. Resumen Ejecutivo

### 1.1 Alcance y Frontera de la Auditoría

Se ejecutó la auditoría forense de código fuente, verificación de integración Gitflow contra `origin/develop`, aplicación de migración Kysely (`094`), análisis estático (`next typegen`, `tsc --noEmit`, ESLint), compilación de producción (`next build`), suites automatizadas Vitest y pruebas funcionales/RBAC/SQL en vivo contra PostgreSQL 16 + PostGIS y el servidor HTTP de `sgrai-api` en la rama `feature/h51-filtros-homogeneos-supervisor`.

En términos de arquitectura del sistema:
* El diseño modular del componente visual `BarraFiltrosSupervisor`, el hook compartido `useFiltrosSupervisor` (`URLSearchParams`), CSS Modules, debouncing, `EmptyState` y pruebas en Testing Library corresponden al repositorio frontend (`sgrai-web`).
* El endpoint analítico futuro `GET /api/dashboard/estadisticas` no forma parte de esta rama (su implementación depende de H51 y reside en la rama posterior `feature/h45-dashboard-estadistico-supervisor`), mientras que las capas geoespaciales de solo lectura pertenecen a `feature/h49-mapa-solo-lectura-supervisor`.

La implementación en `sgrai-api` define un esquema compartido útil en `src/lib/shared/supervisor-filters.schema.ts` (validación de calendario ISO real, rango máximo de 366 días y sanitización de comodines PostgreSQL `ILIKE`), extiende los parámetros `fechaDesde`, `fechaHasta`, `eventoAtpId` y `busqueda` en `GET /api/incidentes` y `GET /api/misiones`, actualiza OpenAPI 3.0 y crea los 3 índices compuestos de la migración `094`. No obstante, la auditoría en vivo reveló **6 defectos reales** (`BUG-H51-API-01` a `BUG-H51-API-06`) —incluyendo bloqueo RBAC `403` al propio `SUPERVISOR` en `GET /api/incidentes`, desfase de `-6 horas` en el límite inferior `fechaDesde`, rechazo `400` ante query params vacíos e inconsistencia territorial en `GET /api/misiones`— que impiden aprobar el Pull Request hasta su subsanación y Re-Test.

### 1.2 Métricas Consolidadas de Calidad

| Métrica de Calidad | Resultado Obtenido | Estado |
|---|---|---|
| **Total de Casos en Matriz Consolidada** | **21** (6 Defectos Abiertos + 15 Casos Funcionales, Seguridad, BD, OpenAPI y CI) | Consolidado |
| **Casos Aprobados (`APROBADO`)** | **15** | 71.4% |
| **Defectos Abiertos (`ABIERTO`)** | **6** (`BUG-H51-API-01` a `BUG-H51-API-06`) | 28.6% (Bloqueante para merge) |
| **Tasa de Aprobación Inicial (% Pass)** | **71.4%** | 🔴 **RECHAZADO** |
| **Suites Focalizadas HU-51 / H48 / OpenAPI (Vitest)** | **8 archivos / 61 pruebas aprobadas (`61/61`)** | Verde en pruebas unitarias |
| **Suite Completa de Regresión (`npm test -- --run`)** | **149 archivos / 1499 pruebas aprobadas (`1499/1499`)** | Sin regresiones detectadas |
| **Integración Gitflow (`git merge-tree origin/develop HEAD`)** | **0 conflictos (`0` commits detrás de `origin/develop`)** | Limpio (incluye commits H48 aún no mergeados) |
| **Migraciones Kysely (`npm run db:migrate`)** | **Migración `094` aplicada con éxito (3 índices compuestos)** | Aplicada en PostgreSQL 16 |
| **Chequeo Estático (`tsc --noEmit`, `eslint`, `next build`)** | **0 errores de tipos, lint ni compilación** | Limpio |

---

## 2. Registro Técnico de Defectos

### `BUG-H51-API-01`: Bloqueo RBAC `HTTP 403 Forbidden` al perfil `SUPERVISOR` en `GET /api/incidentes` y `GET /api/incidentes/{id}`
* **Severidad:** **CRÍTICA** (Bloquea completamente el consumo de filtros homogéneos de Incidentes por el actor principal de HU-51).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/app/api/incidentes/route.ts` (línea 13)
  * `src/app/api/incidentes/[id]/route.ts` (línea 19)
  * `src/modules/seguridad/permisos.constants.ts`
  * `src/lib/openapi/index.ts` (líneas 1064 y 1094)
  * `docs/api/incidentes.md` (líneas 78-79)
* **Descripción del Defecto:**
  La rama `feature/h51-filtros-homogeneos-supervisor` fue creada sobre la rama de HU-48 sin incorporar el soporte del permiso de lectura `incidentes:leer` en los endpoints de incidentes. Tanto `GET /api/incidentes` como `GET /api/incidentes/{id}` invocan `verificarPermiso(usuarioId, PERMISO_KANBAN_INCIDENTES)` exigiendo exclusivamente `"incidentes:kanban"`. El rol institucional `SUPERVISOR` (`supervisor@valdivia.cl`) posee `["recursos:leer", "misiones:leer", "recuperacion:leer", "prevencion:eventos:leer", "geolocalizacion:mapa:leer", "incidentes:leer"]`, pero carece de `"incidentes:kanban"` (propio del Encargado de Operaciones).
* **Comportamiento Actual:**
  Toda petición autenticada de `supervisor@valdivia.cl` hacia `GET /api/incidentes` (con o sin filtros H51) responde `HTTP 403 Forbidden` con `{"message":"No cuenta con el permiso requerido: incidentes:kanban"}`.
* **Comportamiento Esperado:**
  `GET /api/incidentes` y `GET /api/incidentes/{id}` deben autorizar tanto a titulares de `incidentes:kanban` como a titulares de `incidentes:leer` (`verificarAlgunPermiso`), aplicando el enmascaramiento de PII del informante para perfiles de solo lectura, y reflejando ambos permisos en OpenAPI y `docs/api/incidentes.md`.
* **Pasos para Reproducir:**
  1. Iniciar sesión como `supervisor@valdivia.cl` (`Valdivia2026!`) mediante `POST /api/seguridad/login`.
  2. Ejecutar `GET /api/incidentes?delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION&fechaDesde=2026-10-01&fechaHasta=2026-11-30` con `Authorization: Bearer <TOKEN_SUPERVISOR>`.
  3. Observar respuesta `HTTP 403 Forbidden`.

---

### `BUG-H51-API-02`: Desfase de `-6 horas` en el límite inferior `fechaDesde` (y `fecha` / `soloHoy`) por conversión asimétrica `::date AT TIME ZONE 'America/Santiago'` en PostgreSQL
* **Severidad:** **CRÍTICA** (Retorna registros pertenecientes al día anterior entre `18:00` y `23:59` hora Chile en ambos endpoints).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/modules/incidentes/incidente-kanban.repository.ts` (líneas 114, 126 y 138)
  * `src/modules/misiones/mision-listado.repository.ts` (línea 124)
* **Descripción del Defecto:**
  En ambos repositorios, el filtro inferior de rango temporal construye el fragmento SQL `(${sql.val(filtros.fechaDesde)}::date AT TIME ZONE 'America/Santiago')`. En PostgreSQL (cuya sesión opera en `TimeZone = UTC`), un valor `date` no tiene variante `AT TIME ZONE`, por lo que PostgreSQL lo promociona implícitamente a `timestamptz` en UTC (`2026-10-05 00:00:00+00`) y al aplicar `AT TIME ZONE 'America/Santiago'` devuelve `timestamp without time zone` (`2026-10-04 21:00:00`). Al compararlo luego contra la columna `creado_en` (tipo `timestamp with time zone`), PostgreSQL reinterpreta ese timestamp sin zona como UTC (`2026-10-04 21:00:00+00`), equivalente a **`2026-10-04 18:00:00` en Chile**.  
  Por el contrario, el límite superior `((${sql.val(filtros.fechaHasta)}::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago')` produce un `timestamp without time zone` por el operador `+ INTERVAL`, generando `2026-10-06 03:00:00+00` (`2026-10-06 00:00:00` en Chile). Como consecuencia, un filtro de un día (`fechaDesde=D&fechaHasta=D`) consulta una ventana asimétrica de **30 horas**. Adicionalmente, `soloHoy` (`incidente-kanban.repository.ts:126`) usa `CURRENT_DATE` en UTC en vez de `(CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date`.
* **Comportamiento Actual:**
  * `GET /api/incidentes?fechaDesde=2026-11-11&fechaHasta=2026-11-11` retorna `total: 1` con `INC-2026-9932` (`creadoEn: 2026-11-10T21:39:40.211Z`, es decir `2026-11-10 18:39:40` hora Chile), pese a no existir incidentes el 11/11.
  * `GET /api/incidentes?fechaDesde=2026-09-30&fechaHasta=2026-09-30` incluye 5 incidentes creados el `2026-09-29` entre `23:16` y `23:42` hora Chile (`INC-90523930`, `INC-28939770`, `INC-49702988`, `INC-45812026`, `INC-13771318`).
  * `GET /api/misiones?fechaDesde=2026-10-05&fechaHasta=2026-10-05` incluye `MIS-2026-0005` (`creadoEn: 2026-10-05T01:57:24.323Z`, es decir `2026-10-04 22:57:24` hora Chile).
  * `GET /api/misiones?fechaDesde=2026-11-11&fechaHasta=2026-11-11` incluye `MIS-2026-0008` y `MIS-2026-0009` (`2026-11-10 19:01` y `19:03` hora Chile).
* **Comportamiento Esperado:**
  El cast debe realizarse desde `timestamp` sin zona (`(${sql.val(fecha)}::timestamp AT TIME ZONE 'America/Santiago')`), evaluándose exactamente a `00:00:00` del día indicado en `America/Santiago` (`2026-10-05 03:00:00+00` en horario de verano / `04:00:00+00` en invierno), y en `soloHoy` calcular la fecha actual mediante `(CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date::timestamp AT TIME ZONE 'America/Santiago'`.
* **Pasos para Reproducir:**
  1. Consultar `GET /api/incidentes?fechaDesde=2026-11-11&fechaHasta=2026-11-11` (con token válido) y `GET /api/misiones?fechaDesde=2026-10-05&fechaHasta=2026-10-05` (con token Supervisor).
  2. Verificar `creadoEn` de `INC-2026-9932` y `MIS-2026-0005` convertidos a zona `America/Santiago`.

---

### `BUG-H51-API-03`: Rechazo `HTTP 400 Bad Request` ante parámetros de consulta vacíos desde `URLSearchParams` en `GET /api/incidentes` y `GET /api/misiones`
* **Severidad:** **ALTA** (Falla directa de integración con `URLSearchParams` y restablecimiento parcial/total de filtros de `BarraFiltrosSupervisor`).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/app/api/incidentes/route.ts` (líneas 19-31)
  * `src/app/api/misiones/route.ts` (líneas 86-88)
* **Descripción del Defecto:**
  `GET /api/incidentes` transfiere `searchParams.get(key) ?? undefined` para todas las llaves presentes (`searchParams.has(...)`), y `GET /api/misiones` convierte la query directamente con `Object.fromEntries(searchParams.entries())`. Cuando un cliente web serializa controles sin selección o limpios (`?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=`), ambos endpoints entregan cadenas vacías `""` a los esquemas Zod, produciendo un rechazo `400 Bad Request`.
* **Comportamiento Actual:**
  * `GET /api/incidentes?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=` responde `HTTP 400 Bad Request` con 5 errores de validación (`estado`, `delegacionId`, `eventoAtpId`, `fechaDesde`, `fechaHasta`).
  * `GET /api/misiones?delegacionId=&estado=&tipoMision=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=` responde `HTTP 400 Bad Request` con 6 errores de validación (`estado`, `tipoMision`, `delegacionId`, `eventoAtpId`, `fechaDesde`, `fechaHasta`).
* **Comportamiento Esperado:**
  Los Route Handlers deben normalizar la query string omitiendo claves cuyo valor recortado sea cadena vacía (`""`), interpretándolas como `undefined` (sin filtro aplicado) y devolviendo `HTTP 200 OK`.
* **Pasos para Reproducir:**
  1. Invocar `GET /api/incidentes?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=` y `GET /api/misiones?delegacionId=&estado=&tipoMision=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=`.
  2. Observar `HTTP 400 Bad Request` en ambos endpoints.

---

### `BUG-H51-API-04`: Inconsistencia territorial del filtro `delegacionId` en `GET /api/misiones`
* **Severidad:** **ALTA** (Contradice el filtro territorial de CA-2 y la homogeneidad con el selector de delegación).
* **Estado:** 🔴 **ABIERTO**
* **Archivo Afectado:** `src/modules/misiones/mision-listado.repository.ts` (líneas 64-70, 85-96 y 211-212).
* **Descripción del Defecto:**
  El repositorio resuelve la delegación mostrada (`delegacionId` y `delegacionNombre`) mediante un `LEFT JOIN` sobre `COALESCE(incidente.delegacion_id, evento_prevencion.delegacion_id, prevencion.delegacion_id, recuperacion.delegacion_id, cuadrilla.delegacion_id, patrulla_verificadora.delegacion_id)`. Sin embargo, la cláusula `WHERE` para `filtros.delegacionId` aplica un `OR` plano entre las 6 columnas. Cuando una unidad adscrita a la Delegación Norte atiende una emergencia ubicada en la Delegación Sur o Calle Calle, la consulta incluye la misión pese a que su delegación efectiva resuelta pertenece a otra jurisdicción.
* **Comportamiento Actual:**
  Al consultar `GET /api/misiones?delegacionId=30000000-0000-4000-8000-000000000001&limit=100` (Delegación Municipal Norte), 5 de las 18 misiones retornadas (`MIS-EST-0004`, `MIS-2026-9005`, `MIS-2026-9004`, `MIS-2026-0009` y `MIS-2026-0003`) exponen `delegacionNombre: "Delegación Municipal Sur"` o `"Delegación Municipal Calle Calle"`. Lo mismo ocurre bajo filtros combinados H51 (`MIS-2026-0003` aparece con `Delegación Municipal Calle Calle`).
* **Comportamiento Esperado:**
  El filtro `WHERE` debe evaluar exactamente la misma expresión `COALESCE(...)` utilizada en el `LEFT JOIN` y proyección (`delegacion.id = filtros.delegacionId`), asegurando que toda fila retornada pertenezca a la delegación filtrada.
* **Pasos para Reproducir:**
  1. Ejecutar `GET /api/misiones?delegacionId=30000000-0000-4000-8000-000000000001&limit=100` con token de Supervisor.
  2. Inspeccionar `delegacionId` y `delegacionNombre` en los elementos retornados.

---

### `BUG-H51-API-05`: Asimetría de validación y cobertura del parámetro `busqueda` en `GET /api/incidentes` respecto al estándar H51
* **Severidad:** **MEDIA** (Rompe la homogeneidad contractual entre `/api/incidentes`, `/api/misiones` y `FiltrosSupervisorQuerySchema`).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/modules/incidentes/incidente-kanban.schema.ts` (líneas 48-51)
  * `src/modules/incidentes/incidente-kanban.repository.ts` (líneas 77-87)
* **Descripción del Defecto:**
  1. A pesar de que `src/lib/shared/supervisor-filters.schema.ts` (`FiltrosSupervisorQuerySchema`), `src/modules/misiones/mision-listado.schema.ts` y `docs/api/estandar-filtros-listados.md` (§5) definen `busqueda` como `string().trim().max(120, "La búsqueda no puede superar 120 caracteres")`, `ListarIncidentesQuerySchema` no reutiliza `FiltrosSupervisorBaseFields.busqueda` y declara únicamente `busqueda: z.string().optional()`.
  2. En `incidente-kanban.repository.ts`, el predicado `ILIKE` de `busqueda` solo consulta `codigo`, `codigo_seguimiento`, `direccion_texto` y `descripcion`, omitiendo `incidente.folio` (existen registros con `folio` distinto del `codigo`, como `FOL-H41-0001` en `INC-H41-QA-001`) e `incidente.tipo_afectacion`.
* **Comportamiento Actual:**
  * `GET /api/misiones?busqueda=<121 caracteres>` responde `HTTP 400 Bad Request`, mientras `GET /api/incidentes?busqueda=<121 caracteres>` responde `HTTP 200 OK`.
  * `GET /api/incidentes?busqueda=FOL-H41-0001` responde `HTTP 200 OK` con `meta.total: 0`.
* **Comportamiento Esperado:**
  `ListarIncidentesQuerySchema` debe reutilizar los campos compartidos de `FiltrosSupervisorBaseFields` aplicando `.trim().max(120)` de forma homogénea con `/api/misiones`, e incluir `incidente.folio` e `incidente.tipo_afectacion` en la búsqueda textual de `listarIncidentesPaginadosRepo`.
* **Pasos para Reproducir:**
  1. Enviar `busqueda` de 121 caracteres a `GET /api/incidentes` vs `GET /api/misiones` y comparar códigos HTTP (`200` vs `400`).
  2. Consultar `GET /api/incidentes?busqueda=FOL-H41-0001` y observar `total: 0`.

---

### `BUG-H51-API-06`: Error `HTTP 500` ante parámetro `fecha` inexistente, pérdida parcial de uso del índice `094` por `upper(incidente.estado)` y omisión en `docs/database/README.md`
* **Severidad:** **MEDIA** (Manejo no controlado de entrada inválida, desalineación de índice compuesto `094` y documentación física desactualizada).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/modules/incidentes/incidente-kanban.schema.ts` (líneas 64-71)
  * `src/modules/incidentes/incidente-kanban.repository.ts` (líneas 54-60)
  * `docs/database/README.md`
* **Descripción del Defecto:**
  1. Mientras `fechaDesde` y `fechaHasta` validan fechas reales del calendario con `esFechaCalendarioIsoValida`, el parámetro `fecha` en `ListarIncidentesQuerySchema` utiliza solo una expresión regular (`/^\d{4}-\d{2}-\d{2}$/`), dejando pasar fechas inexistentes como `2026-02-30` que provocan un error no controlado de PostgreSQL (`SQLSTATE 22008: date/time field value out of range`) y respuesta `HTTP 500`.
  2. La migración `094_indices_filtros_homogeneos_supervisor.ts` crea el índice compuesto `idx_incidente_delegacion_estado_creado_en` sobre `(delegacion_id, estado, creado_en DESC)`, pero `listarIncidentesPaginadosRepo` filtra por `upper(incidente.estado) = $1`, impidiendo al planificador utilizar la segunda columna del índice (`estado`) en consultas multicriterio.
  3. El diccionario técnico `docs/database/README.md` no registra la nueva migración `094_indices_filtros_homogeneos_supervisor.ts` ni sus tres índices compuestos.
* **Comportamiento Actual:**
  * `GET /api/incidentes?fecha=2026-02-30` responde `HTTP 500 Internal Server Error`.
  * `EXPLAIN` en PostgreSQL muestra filtro no sargable `upper((estado)::text) = 'EN_ATENCION'::text` sobre el índice `(delegacion_id, estado, creado_en DESC)`.
* **Comportamiento Esperado:**
  `fecha` debe validar calendario real mediante `esFechaCalendarioIsoValida` respondiendo `HTTP 400`, el filtro de `estado` debe alinearse con el estándar canónico en mayúsculas (o contar con índice funcional) para aprovechar el índice `094`, y `docs/database/README.md` debe documentar la migración `094`.
* **Pasos para Reproducir:**
  1. Ejecutar `GET /api/incidentes?fecha=2026-02-30` con token válido y observar `HTTP 500`.
  2. Ejecutar `EXPLAIN` sobre la consulta filtrada por `delegacion_id`, `upper(estado)` y `creado_en`, e inspeccionar `docs/database/README.md`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H51-API-01` | Acceso RBAC de lectura del perfil `SUPERVISOR` a `GET /api/incidentes` y `GET /api/incidentes/{id}` | Seguridad / RBAC | Route Handler / Auth | Crítica | Usuario `supervisor@valdivia.cl` autenticado (`incidentes:leer` asignado, sin `incidentes:kanban`) | `GET /api/incidentes?delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION&fechaDesde=2026-10-01&fechaHasta=2026-11-30` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | HTTP `200 OK` autorizando permiso `incidentes:leer` para vista de supervisión | Responde `HTTP 403 Forbidden`: `No cuenta con el permiso requerido: incidentes:kanban` | ABIERTO | 07/12/2026 23:40 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H51-API-02` | Exactitud de límites horarios en `fechaDesde`, `fecha` y `soloHoy` bajo zona `America/Santiago` en PostgreSQL | Negocio / Temporal | Repositorio / SQL | Crítica | PostgreSQL en `TimeZone = UTC` con incidentes y misiones creados entre `18:00` y `23:59` hora Chile | `GET /api/incidentes?fechaDesde=2026-11-11&fechaHasta=2026-11-11` (`Encargado`) y `GET /api/misiones?fechaDesde=2026-10-05&fechaHasta=2026-10-05` (`Supervisor`) | Excluir registros del día previo en hora Chile (`INC-2026-9932` del 10/11 18:39 y `MIS-2026-0005` del 04/10 22:57) | `fechaDesde::date AT TIME ZONE 'America/Santiago'` desplaza el límite `-6h` (`18:00` del día previo): incluye `INC-2026-9932` y `MIS-2026-0005` | ABIERTO | 07/12/2026 23:40 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H51-API-03` | Tolerancia a parámetros de consulta vacíos en `GET /api/incidentes` y `GET /api/misiones` | Integración / Validación | Route Handler / Zod | Alta | Tokens JWT válidos de `Encargado` y `Supervisor` | `GET /api/incidentes?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=` y `GET /api/misiones?delegacionId=&estado=&tipoMision=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=` | HTTP `200 OK` ignorando parámetros vacíos para compatibilidad con `URLSearchParams` | Ambos endpoints responden `HTTP 400 Bad Request` reportando errores de UUID, enum y formato de fecha en cadenas vacías | ABIERTO | 07/12/2026 23:40 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H51-API-04` | Coherencia territorial del filtro `delegacionId` en `GET /api/misiones` respecto a `delegacionNombre` proyectada | Funcional / Integridad | Repositorio / SQL | Alta | Misiones con `patrulla` o `cuadrilla` de Delegación Norte atendiendo incidentes/eventos en otras delegaciones | `GET /api/misiones?delegacionId=30000000-0000-4000-8000-000000000001&limit=100` [Header: `Authorization: Bearer <TOKEN_SUPERVISOR>`] | Todas las filas retornadas deben pertenecer a `Delegación Municipal Norte` | De `18` filas retornadas, `5` muestran `Delegación Municipal Sur` o `Delegación Municipal Calle Calle` por uso de `OR` sin precedencia `COALESCE` | ABIERTO | 07/12/2026 23:40 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H51-API-05` | Homogeneidad de `busqueda` (`max(120)`, `.trim()`, `folio` y `tipo_afectacion`) en `GET /api/incidentes` | Contrato / Funcional | Schema / Repositorio | Media | Incidente `INC-H41-QA-001` con `folio: FOL-H41-0001` en BD y cadena de `121` caracteres | `GET /api/incidentes?busqueda=<121 chars>` y `GET /api/incidentes?busqueda=FOL-H41-0001` [Header: `Authorization: Bearer <TOKEN_ENCARGADO>`] | HTTP `400` ante `121` chars (igual que `/api/misiones`) y HTTP `200` con `total: 1` al buscar `FOL-H41-0001` | Acepta `121` chars con `HTTP 200` (desalineado de `/api/misiones`) y `busqueda=FOL-H41-0001` retorna `total: 0` | ABIERTO | 07/12/2026 23:42 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H51-API-06` | Validación calendario de `fecha`, sargabilidad de índice `094` (`upper(estado)`) y actualización de `docs/database/README.md` | Robustez / BD / Docs | Schema / Índice / Docs | Media | Servidor API conectado a PostgreSQL 16 con migración `094` aplicada | `GET /api/incidentes?fecha=2026-02-30`, `EXPLAIN` multicriterio en `incidente` e inspección de `docs/database/README.md` | HTTP `400 Bad Request` para `2026-02-30`, índice `094` aprovechable en `estado` y migración `094` documentada | `fecha=2026-02-30` responde `HTTP 500` (`SQLSTATE 22008`); `upper(incidente.estado)` bloquea la columna `estado` del índice; `README.md` omite `094` | ABIERTO | 07/12/2026 23:40 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H51-API-01` | Validación unitaria de `FiltrosSupervisorQuerySchema`, `esFechaCalendarioIsoValida` y `sanitizarPatronBusquedaIlike` | Unitaria / Esquema | Schema compartido | Crítica | Suite Vitest operativa en `src/lib/shared/__tests__/supervisor-filters.schema.test.ts` | `npx vitest run src/lib/shared/__tests__/supervisor-filters.schema.test.ts` (fechas bisiestas, comodines `\%_`, rango > 366d, UUIDs) | `6/6` pruebas unitarias aprobadas cubriendo calendario real, rango máximo y escape de comodines | `6/6` pruebas aprobadas en `10ms` verificando validación estricta y sanitización de `\`, `%` y `_` | APROBADO | 07/12/2026 23:42 | - | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |
| `CP-H51-API-02` | Control de autenticación JWT (`401`) y autorización RBAC (`403`) en `GET /api/misiones` y `GET /api/incidentes` | Seguridad / RBAC | Route Handler | Crítica | Peticiones sin token y token de `callcenter@valdivia.cl` sin permisos de lectura | `GET /api/misiones` y `GET /api/incidentes` sin header `Authorization` y con `Authorization: Bearer <TOKEN_CALLCENTER>` | HTTP `401 Unauthorized` sin token y HTTP `403 Forbidden` para `Call Center` en ambos endpoints | `401 Unauthorized` y `403 Forbidden` exactos en ambos endpoints | APROBADO | 07/12/2026 23:42 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H51-API-03` | Garantía de solo lectura para `SUPERVISOR` con bloqueo `403` en mutaciones tácticas | Seguridad / RBAC | Endpoint / Auth | Crítica | Token JWT de `supervisor@valdivia.cl` activo | `POST /api/misiones`, `POST /api/incidentes/manual` y `PATCH /api/incidentes/f4130000-...-0001/prioridad` con `<TOKEN_SUPERVISOR>` | HTTP `403 Forbidden` en todos los endpoints mutadores | Los 3 endpoints mutadores responden `HTTP 403 Forbidden` exigiendo `misiones:asignar`, `crear_incidente_manual` y `misiones:terreno:verificar` | APROBADO | 07/12/2026 23:41 | - | feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48) |
| `CP-H51-API-04` | Filtrado combinado conjuntivo AND en `GET /api/incidentes` (`delegacionId`, `estado`, `fechaDesde`, `fechaHasta`, `busqueda`) y estándar `meta` | Funcional / Integración | Endpoint / BD | Crítica | Incidentes `INC-2026-0004` e `INC-EST-0004` en Delegación Norte (`EN_ATENCION`, `Av. Alemania`) y token Encargado | `GET /api/incidentes?delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION&fechaDesde=2026-09-29&fechaHasta=2026-12-01&busqueda=Alemania` | HTTP `200 OK` retornando intersección exacta AND con objeto `meta` estándar H34 | HTTP `200 OK`, `meta: { total: 2, page: 1, limit: 20, totalPages: 1, hasNext: false, hasPrev: false }` con `INC-2026-0004` e `INC-EST-0004` | APROBADO | 07/12/2026 23:41 | - | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |
| `CP-H51-API-05` | Filtrado combinado AND en `GET /api/misiones` (`estado`, `fechaDesde`, `fechaHasta`, `busqueda`) y acceso de `SUPERVISOR` a catálogo `GET /api/eventos-atp` | Funcional / Integración | Endpoint / BD | Crítica | Token `supervisor@valdivia.cl`, misiones `EN_CURSO` y 5 Eventos ATP `ACTIVO` en PostgreSQL | `GET /api/misiones?estado=EN_CURSO&fechaDesde=2026-09-29&fechaHasta=2026-12-01&busqueda=MIS` y `GET /api/eventos-atp?estado=ACTIVO&limit=5` | HTTP `200 OK` en listado de misiones y catálogo de Eventos ATP para poblar selector H51 | `GET /api/misiones` retorna `HTTP 200 OK` y `GET /api/eventos-atp` retorna `HTTP 200 OK` (`total: 5` Eventos ATP activos) | APROBADO | 07/12/2026 23:41 | - | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |
| `CP-H51-API-06` | Filtrado por `eventoAtpId` en `GET /api/incidentes` y `GET /api/misiones` (UUID válido `200`, UUID inválido `400`, verificación SQL relacional) | Integración / Validación | Endpoint / SQL | Alta | Evento ATP `9ee56b03-c2ad-4fdf-9fc1-012c84d6c531` y prueba transaccional `ROLLBACK` sobre `INC-2026-0004` / `MIS-2026-0002` | `GET /api/incidentes?eventoAtpId=9ee56...` / `abc`, `GET /api/misiones?eventoAtpId=9ee56...` / `abc`, y `SELECT` relacional en PostgreSQL | HTTP `200 OK` con UUID válido, HTTP `400` con UUID inválido y resolución SQL multi-entidad correcta | HTTP `200` (`total: 0` sin vínculos previos), HTTP `400` en `abc`, y `SELECT` transaccional vinculó `INC-2026-0004` y `MIS-2026-0002` correctamente | APROBADO | 07/12/2026 23:41 | - | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |
| `CP-H51-API-07` | Validación de rango `fechaDesde` / `fechaHasta` (invertido `400`, >366 días `400`, 366 días `200`, bisiesto `2024-02-29` `200` vs `2026-02-29` / `2026-02-30` `400`) | Límite / Validación | Endpoint / Zod | Alta | Endpoints `/api/incidentes` y `/api/misiones` activos | Rango invertido `2026-11-15..2026-11-01`, `367d`, `366d`, `2024-02-29`, `2026-02-29`, `2026-02-30` | HTTP `400` en invertido, >366d y fechas inexistentes; HTTP `200` en `366d` y `2024-02-29` | Todos los límites y validaciones de calendario respondieron conforme (`400` / `200`) en ambos endpoints | APROBADO | 07/12/2026 23:41 | - | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |
| `CP-H51-API-08` | Sanitización de comodines PostgreSQL `ILIKE` (`%`, `_`, `\`) en `busqueda` en `/api/incidentes` y `/api/misiones` | Seguridad / Robustez | Repositorio / SQL | Alta | Incidentes `INC-2026-0006` e `INC-EST-0006` con `"100%"` literal en `descripcion` (`41` totales) y `38` misiones | `GET /api/incidentes?busqueda=%25`, `?_`, `?%5C` y `GET /api/misiones?busqueda=%25`, `?_`, `?%5C` | Búsqueda literal sin expandir `%` ni `_` como comodines sobre toda la tabla | En incidentes `%25` retorna solo `total: 2` (`"100%"`), `_` y `\` retornan `0`; en misiones `%25`, `_` y `\` retornan `0` | APROBADO | 07/12/2026 23:40 | - | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |
| `CP-H51-API-09` | Respuesta estándar vacía para renderizado de `EmptyState` cuando no existen coincidencias (`meta.total: 0`) | Funcional / Contrato | Endpoint / Servicio | Alta | Criterio de búsqueda inexistente en PostgreSQL | `GET /api/incidentes?busqueda=NO_EXISTE_XYZ_99999` y `GET /api/misiones?busqueda=NO_EXISTE_XYZ_99999` | HTTP `200 OK` con `data: []` y `meta: { total: 0, page: 1, limit: 20, totalPages: 0, hasNext: false, hasPrev: false }` | Ambos endpoints retornan `HTTP 200 OK` con `data: []` y metadatos `meta.total: 0`, `totalPages: 0` exactos | APROBADO | 07/12/2026 23:40 | - | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |
| `CP-H51-API-10` | Límite máximo de `120` caracteres y recorte de espacios en `busqueda` para `GET /api/misiones` | Límite / Validación | Endpoint / Zod | Media | Token `Supervisor` autenticado | `GET /api/misiones?busqueda=<121 chars>` y `GET /api/misiones?busqueda=%20%20%20` | HTTP `400` con `La búsqueda no puede superar 120 caracteres` ante `121` chars; HTTP `200` ante espacios | `121` chars retorna `HTTP 400 Bad Request`; solo espacios retorna `HTTP 200 OK` (`total: 38`) | APROBADO | 07/12/2026 23:41 | - | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |
| `CP-H51-API-11` | Ejecución e idempotencia DDL de migración `094_indices_filtros_homogeneos_supervisor.ts` en PostgreSQL 16 | Base de Datos / Migración | Migración / Kysely | Crítica | PostgreSQL 16 operativo y suite `094_*.test.ts` | `npm run db:migrate`, consulta a `pg_indexes` y `vitest run src/lib/db/migrations/__tests__/094_*.test.ts` | Migración `094` aplicada creando 3 índices (`idx_incidente_delegacion_estado_creado_en`, `idx_incidente_evento_atp_creado_en`, `idx_mision_estado_creado_en`) | `npm run db:migrate` exitoso (`[OK]`), 3 índices verificados en `pg_indexes` y `2/2` tests unitarios (`up`/`down`) aprobados | APROBADO | 07/12/2026 23:39 | - | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |
| `CP-H51-API-12` | Contrato OpenAPI 3.0 en `GET /openapi.json` exponiendo parámetros homogéneos H51 | Contrato / OpenAPI | OpenAPI / Spec | Alta | Servidor API y suite `openapi.json/__tests__/route.test.ts` | `GET /openapi.json` y `npx vitest run src/app/openapi.json/__tests__/route.test.ts` | OpenAPI `3.0.0` exponiendo `delegacionId`, `estado`, `fechaDesde`, `fechaHasta`, `eventoAtpId` y `busqueda` en `/api/incidentes` y `/api/misiones` | Spec vivo (`v0.13.0`) contiene los 13 params en `/api/incidentes` y 15 params en `/api/misiones` (`1/1` test aprobado) | APROBADO | 07/12/2026 23:41 | - | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |
| `CP-H51-API-13` | Documentación técnica del estándar transversal H51 en `docs/api/` | Documentación | Documentación Técnica | Media | Archivos `docs/api/estandar-filtros-listados.md`, `incidentes.md` y `misiones.md` | Revisión de paridad de parámetros, zona horaria y reglas de rango (366 días) en `docs/api/` | Sección §5 en `estandar-filtros-listados.md` y tablas de `incidentes.md` / `misiones.md` actualizadas | Documentación técnica alineada con `FiltrosSupervisorQuerySchema` y migraciones `093`/`094` | APROBADO | 07/12/2026 23:37 | - | docs(api): documentar estándar de filtros homogéneos de supervisión (H51) |
| `CP-H51-API-14` | Verificación de sincronización Gitflow frente a `origin/develop` | Integración / Git | Control de Versiones | Alta | Rama `feature/h51-filtros-homogeneos-supervisor` actualizada | `git rev-list --left-right --count origin/develop...HEAD` y `git merge-tree --write-tree origin/develop HEAD` | `0` commits detrás de `origin/develop` y árbol de fusión sin conflictos | `0` commits detrás (`4` adelante incluyendo 2 de H48) y `merge-tree` limpio sin conflictos | APROBADO | 07/12/2026 23:37 | - | docs(api): documentar estándar de filtros homogéneos de supervisión (H51) |
| `CP-H51-API-15` | Ejecución de suites Vitest (focalizadas y regresión completa), chequeo TypeScript, ESLint y `next build` | Automatización / Calidad Estática | Unitaria / Sistema | Crítica | Entorno Node.js / Vitest / Next.js completo | `npx vitest run` (8 archivos H51/H48/OpenAPI y suite global `npm test -- --run`), `npx next typegen && npx tsc --noEmit`, `npm run lint`, `npm run build` | 100% de pruebas aprobadas y `0` errores de tipado, lint y compilación | `61/61` pruebas focalizadas (`8` archivos), `1499/1499` globales (`149` archivos en `11.00s`), `0` errores `tsc`/`lint` y build exitoso | APROBADO | 07/12/2026 23:42 | - | feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094 |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H51-API-01	Acceso RBAC de lectura del perfil SUPERVISOR a GET /api/incidentes y GET /api/incidentes/{id}	Seguridad / RBAC	Route Handler / Auth	Crítica	Usuario supervisor@valdivia.cl autenticado (incidentes:leer asignado, sin incidentes:kanban)	GET /api/incidentes?delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION&fechaDesde=2026-10-01&fechaHasta=2026-11-30 [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	HTTP 200 OK autorizando permiso incidentes:leer para vista de supervisión	Responde HTTP 403 Forbidden: No cuenta con el permiso requerido: incidentes:kanban	ABIERTO	07/12/2026 23:40	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H51-API-02	Exactitud de límites horarios en fechaDesde, fecha y soloHoy bajo zona America/Santiago en PostgreSQL	Negocio / Temporal	Repositorio / SQL	Crítica	PostgreSQL en TimeZone = UTC con incidentes y misiones creados entre 18:00 y 23:59 hora Chile	GET /api/incidentes?fechaDesde=2026-11-11&fechaHasta=2026-11-11 (Encargado) y GET /api/misiones?fechaDesde=2026-10-05&fechaHasta=2026-10-05 (Supervisor)	Excluir registros del día previo en hora Chile (INC-2026-9932 del 10/11 18:39 y MIS-2026-0005 del 04/10 22:57)	fechaDesde::date AT TIME ZONE 'America/Santiago' desplaza el límite -6h (18:00 del día previo): incluye INC-2026-9932 y MIS-2026-0005	ABIERTO	07/12/2026 23:40	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H51-API-03	Tolerancia a parámetros de consulta vacíos en GET /api/incidentes y GET /api/misiones	Integración / Validación	Route Handler / Zod	Alta	Tokens JWT válidos de Encargado y Supervisor	GET /api/incidentes?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda= y GET /api/misiones?delegacionId=&estado=&tipoMision=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=	HTTP 200 OK ignorando parámetros vacíos para compatibilidad con URLSearchParams	Ambos endpoints responden HTTP 400 Bad Request reportando errores de UUID, enum y formato de fecha en cadenas vacías	ABIERTO	07/12/2026 23:40	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H51-API-04	Coherencia territorial del filtro delegacionId en GET /api/misiones respecto a delegacionNombre proyectada	Funcional / Integridad	Repositorio / SQL	Alta	Misiones con patrulla o cuadrilla de Delegación Norte atendiendo incidentes/eventos en otras delegaciones	GET /api/misiones?delegacionId=30000000-0000-4000-8000-000000000001&limit=100 [Header: Authorization: Bearer <TOKEN_SUPERVISOR>]	Todas las filas retornadas deben pertenecer a Delegación Municipal Norte	De 18 filas retornadas, 5 muestran Delegación Municipal Sur o Delegación Municipal Calle Calle por uso de OR sin precedencia COALESCE	ABIERTO	07/12/2026 23:40	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H51-API-05	Homogeneidad de busqueda (max(120), .trim(), folio y tipo_afectacion) en GET /api/incidentes	Contrato / Funcional	Schema / Repositorio	Media	Incidente INC-H41-QA-001 con folio: FOL-H41-0001 en BD y cadena de 121 caracteres	GET /api/incidentes?busqueda=<121 chars> y GET /api/incidentes?busqueda=FOL-H41-0001 [Header: Authorization: Bearer <TOKEN_ENCARGADO>]	HTTP 400 ante 121 chars (igual que /api/misiones) y HTTP 200 con total: 1 al buscar FOL-H41-0001	Acepta 121 chars con HTTP 200 (desalineado de /api/misiones) y busqueda=FOL-H41-0001 retorna total: 0	ABIERTO	07/12/2026 23:42	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H51-API-06	Validación calendario de fecha, sargabilidad de índice 094 (upper(estado)) y actualización de docs/database/README.md	Robustez / BD / Docs	Schema / Índice / Docs	Media	Servidor API conectado a PostgreSQL 16 con migración 094 aplicada	GET /api/incidentes?fecha=2026-02-30, EXPLAIN multicriterio en incidente e inspección de docs/database/README.md	HTTP 400 Bad Request para 2026-02-30, índice 094 aprovechable en estado y migración 094 documentada	fecha=2026-02-30 responde HTTP 500 (SQLSTATE 22008); upper(incidente.estado) bloquea la columna estado del índice; README.md omite 094	ABIERTO	07/12/2026 23:40	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H51-API-01	Validación unitaria de FiltrosSupervisorQuerySchema, esFechaCalendarioIsoValida y sanitizarPatronBusquedaIlike	Unitaria / Esquema	Schema compartido	Crítica	Suite Vitest operativa en src/lib/shared/__tests__/supervisor-filters.schema.test.ts	npx vitest run src/lib/shared/__tests__/supervisor-filters.schema.test.ts (fechas bisiestas, comodines \%_, rango > 366d, UUIDs)	6/6 pruebas unitarias aprobadas cubriendo calendario real, rango máximo y escape de comodines	6/6 pruebas aprobadas en 10ms verificando validación estricta y sanitización de \, % y _	APROBADO	07/12/2026 23:42	-	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
CP-H51-API-02	Control de autenticación JWT (401) y autorización RBAC (403) en GET /api/misiones y GET /api/incidentes	Seguridad / RBAC	Route Handler	Crítica	Peticiones sin token y token de callcenter@valdivia.cl sin permisos de lectura	GET /api/misiones y GET /api/incidentes sin header Authorization y con Authorization: Bearer <TOKEN_CALLCENTER>	HTTP 401 Unauthorized sin token y HTTP 403 Forbidden para Call Center en ambos endpoints	401 Unauthorized y 403 Forbidden exactos en ambos endpoints	APROBADO	07/12/2026 23:42	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H51-API-03	Garantía de solo lectura para SUPERVISOR con bloqueo 403 en mutaciones tácticas	Seguridad / RBAC	Endpoint / Auth	Crítica	Token JWT de supervisor@valdivia.cl activo	POST /api/misiones, POST /api/incidentes/manual y PATCH /api/incidentes/f4130000-...-0001/prioridad con <TOKEN_SUPERVISOR>	HTTP 403 Forbidden en todos los endpoints mutadores	Los 3 endpoints mutadores responden HTTP 403 Forbidden exigiendo misiones:asignar, crear_incidente_manual y misiones:terreno:verificar	APROBADO	07/12/2026 23:41	-	feat(misiones): exigir permiso misiones:leer, optimizar consulta y agregar migración 093 (H48)
CP-H51-API-04	Filtrado combinado conjuntivo AND en GET /api/incidentes (delegacionId, estado, fechaDesde, fechaHasta, busqueda) y estándar meta	Funcional / Integración	Endpoint / BD	Crítica	Incidentes INC-2026-0004 e INC-EST-0004 en Delegación Norte (EN_ATENCION, Av. Alemania) y token Encargado	GET /api/incidentes?delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION&fechaDesde=2026-09-29&fechaHasta=2026-12-01&busqueda=Alemania	HTTP 200 OK retornando intersección exacta AND con objeto meta estándar H34	HTTP 200 OK, meta: { total: 2, page: 1, limit: 20, totalPages: 1, hasNext: false, hasPrev: false } con INC-2026-0004 e INC-EST-0004	APROBADO	07/12/2026 23:41	-	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
CP-H51-API-05	Filtrado combinado AND en GET /api/misiones (estado, fechaDesde, fechaHasta, busqueda) y acceso de SUPERVISOR a catálogo GET /api/eventos-atp	Funcional / Integración	Endpoint / BD	Crítica	Token supervisor@valdivia.cl, misiones EN_CURSO y 5 Eventos ATP ACTIVO en PostgreSQL	GET /api/misiones?estado=EN_CURSO&fechaDesde=2026-09-29&fechaHasta=2026-12-01&busqueda=MIS y GET /api/eventos-atp?estado=ACTIVO&limit=5	HTTP 200 OK en listado de misiones y catálogo de Eventos ATP para poblar selector H51	GET /api/misiones retorna HTTP 200 OK y GET /api/eventos-atp retorna HTTP 200 OK (total: 5 Eventos ATP activos)	APROBADO	07/12/2026 23:41	-	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
CP-H51-API-06	Filtrado por eventoAtpId en GET /api/incidentes y GET /api/misiones (UUID válido 200, UUID inválido 400, verificación SQL relacional)	Integración / Validación	Endpoint / SQL	Alta	Evento ATP 9ee56b03-c2ad-4fdf-9fc1-012c84d6c531 y prueba transaccional ROLLBACK sobre INC-2026-0004 / MIS-2026-0002	GET /api/incidentes?eventoAtpId=9ee56... / abc, GET /api/misiones?eventoAtpId=9ee56... / abc, y SELECT relacional en PostgreSQL	HTTP 200 OK con UUID válido, HTTP 400 con UUID inválido y resolución SQL multi-entidad correcta	HTTP 200 (total: 0 sin vínculos previos), HTTP 400 en abc, y SELECT transaccional vinculó INC-2026-0004 y MIS-2026-0002 correctamente	APROBADO	07/12/2026 23:41	-	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
CP-H51-API-07	Validación de rango fechaDesde / fechaHasta (invertido 400, >366 días 400, 366 días 200, bisiesto 2024-02-29 200 vs 2026-02-29 / 2026-02-30 400)	Límite / Validación	Endpoint / Zod	Alta	Endpoints /api/incidentes y /api/misiones activos	Rango invertido 2026-11-15..2026-11-01, 367d, 366d, 2024-02-29, 2026-02-29, 2026-02-30	HTTP 400 en invertido, >366d y fechas inexistentes; HTTP 200 en 366d y 2024-02-29	Todos los límites y validaciones de calendario respondieron conforme (400 / 200) en ambos endpoints	APROBADO	07/12/2026 23:41	-	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
CP-H51-API-08	Sanitización de comodines PostgreSQL ILIKE (%, _, \) en busqueda en /api/incidentes y /api/misiones	Seguridad / Robustez	Repositorio / SQL	Alta	Incidentes INC-2026-0006 e INC-EST-0006 con "100%" literal en descripcion (41 totales) y 38 misiones	GET /api/incidentes?busqueda=%25, ?_, ?%5C y GET /api/misiones?busqueda=%25, ?_, ?%5C	Búsqueda literal sin expandir % ni _ como comodines sobre toda la tabla	En incidentes %25 retorna solo total: 2 ("100%"), _ y \ retornan 0; en misiones %25, _ y \ retornan 0	APROBADO	07/12/2026 23:40	-	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
CP-H51-API-09	Respuesta estándar vacía para renderizado de EmptyState cuando no existen coincidencias (meta.total: 0)	Funcional / Contrato	Endpoint / Servicio	Alta	Criterio de búsqueda inexistente en PostgreSQL	GET /api/incidentes?busqueda=NO_EXISTE_XYZ_99999 y GET /api/misiones?busqueda=NO_EXISTE_XYZ_99999	HTTP 200 OK con data: [] y meta: { total: 0, page: 1, limit: 20, totalPages: 0, hasNext: false, hasPrev: false }	Ambos endpoints retornan HTTP 200 OK con data: [] y metadatos meta.total: 0, totalPages: 0 exactos	APROBADO	07/12/2026 23:40	-	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
CP-H51-API-10	Límite máximo de 120 caracteres y recorte de espacios en busqueda para GET /api/misiones	Límite / Validación	Endpoint / Zod	Media	Token Supervisor autenticado	GET /api/misiones?busqueda=<121 chars> y GET /api/misiones?busqueda=%20%20%20	HTTP 400 con La búsqueda no puede superar 120 caracteres ante 121 chars; HTTP 200 ante espacios	121 chars retorna HTTP 400 Bad Request; solo espacios retorna HTTP 200 OK (total: 38)	APROBADO	07/12/2026 23:41	-	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
CP-H51-API-11	Ejecución e idempotencia DDL de migración 094_indices_filtros_homogeneos_supervisor.ts en PostgreSQL 16	Base de Datos / Migración	Migración / Kysely	Crítica	PostgreSQL 16 operativo y suite 094_*.test.ts	npm run db:migrate, consulta a pg_indexes y vitest run src/lib/db/migrations/__tests__/094_*.test.ts	Migración 094 aplicada creando 3 índices (idx_incidente_delegacion_estado_creado_en, idx_incidente_evento_atp_creado_en, idx_mision_estado_creado_en)	npm run db:migrate exitoso ([OK]), 3 índices verificados en pg_indexes y 2/2 tests unitarios (up/down) aprobados	APROBADO	07/12/2026 23:39	-	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
CP-H51-API-12	Contrato OpenAPI 3.0 en GET /openapi.json exponiendo parámetros homogéneos H51	Contrato / OpenAPI	OpenAPI / Spec	Alta	Servidor API y suite openapi.json/__tests__/route.test.ts	GET /openapi.json y npx vitest run src/app/openapi.json/__tests__/route.test.ts	OpenAPI 3.0.0 exponiendo delegacionId, estado, fechaDesde, fechaHasta, eventoAtpId y busqueda en /api/incidentes y /api/misiones	Spec vivo (v0.13.0) contiene los 13 params en /api/incidentes y 15 params en /api/misiones (1/1 test aprobado)	APROBADO	07/12/2026 23:41	-	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
CP-H51-API-13	Documentación técnica del estándar transversal H51 en docs/api/	Documentación	Documentación Técnica	Media	Archivos docs/api/estandar-filtros-listados.md, incidentes.md y misiones.md	Revisión de paridad de parámetros, zona horaria y reglas de rango (366 días) en docs/api/	Sección §5 en estandar-filtros-listados.md y tablas de incidentes.md / misiones.md actualizadas	Documentación técnica alineada con FiltrosSupervisorQuerySchema y migraciones 093/094	APROBADO	07/12/2026 23:37	-	docs(api): documentar estándar de filtros homogéneos de supervisión (H51)
CP-H51-API-14	Verificación de sincronización Gitflow frente a origin/develop	Integración / Git	Control de Versiones	Alta	Rama feature/h51-filtros-homogeneos-supervisor actualizada	git rev-list --left-right --count origin/develop...HEAD y git merge-tree --write-tree origin/develop HEAD	0 commits detrás de origin/develop y árbol de fusión sin conflictos	0 commits detrás (4 adelante incluyendo 2 de H48) y merge-tree limpio sin conflictos	APROBADO	07/12/2026 23:37	-	docs(api): documentar estándar de filtros homogéneos de supervisión (H51)
CP-H51-API-15	Ejecución de suites Vitest (focalizadas y regresión completa), chequeo TypeScript, ESLint y next build	Automatización / Calidad Estática	Unitaria / Sistema	Crítica	Entorno Node.js / Vitest / Next.js completo	npx vitest run (8 archivos H51/H48/OpenAPI y suite global npm test -- --run), npx next typegen && npx tsc --noEmit, npm run lint, npm run build	100% de pruebas aprobadas y 0 errores de tipado, lint y compilación	61/61 pruebas focalizadas (8 archivos), 1499/1499 globales (149 archivos en 11.00s), 0 errores tsc/lint y build exitoso	APROBADO	07/12/2026 23:42	-	feat(supervision): estandarizar filtros homogéneos H51 en incidentes, misiones e índices 094
```

---

## 5. Guía de Ejecución Paso a Paso

### 5.1. Migración Kysely, Análisis Estático, Build y Suites Automatizadas (Vitest)

```bash
# 1. Integración Gitflow y aplicación de migración 094
git rev-list --left-right --count origin/develop...HEAD
git merge-tree --write-tree origin/develop HEAD
npm run db:migrate

# 2. Chequeo de tipos, ESLint y compilación de producción
npx next typegen && npx tsc --noEmit
npm run lint
npm run build

# 3. Suites focalizadas de HU-51, H48 y OpenAPI
npx vitest run \
  src/lib/shared/__tests__/supervisor-filters.schema.test.ts \
  src/lib/db/migrations/__tests__/094_indices_filtros_homogeneos_supervisor.test.ts \
  src/lib/db/migrations/__tests__/093_permiso_misiones_leer_supervisor_e_indices.test.ts \
  src/app/api/incidentes/__tests__/route.test.ts \
  src/app/api/misiones/__tests__/route.test.ts \
  src/modules/misiones/__tests__/mision-listado.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.schema.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  --reporter=verbose

# 4. Pruebas dirigidas por nombre
npm test -- -t "supervisor-filters.schema"
npm test -- -t "filtros homogéneos H51"

# 5. Suite completa de regresión
npm test -- --run
```

Salida observada:

```text
[OK] Migración Kysely ejecutada con éxito: "094_indices_filtros_homogeneos_supervisor"
Todas las migraciones se completaron correctamente.

 ✓ src/lib/shared/__tests__/supervisor-filters.schema.test.ts (6 tests) 10ms
 ✓ src/lib/db/migrations/__tests__/094_indices_filtros_homogeneos_supervisor.test.ts (2 tests) 4ms
 ✓ src/lib/db/migrations/__tests__/093_permiso_misiones_leer_supervisor_e_indices.test.ts (3 tests) 6ms
 ✓ src/modules/misiones/__tests__/mision-listado.test.ts (10 tests) 12ms
 ✓ src/modules/incidentes/__tests__/incidente-kanban.schema.test.ts (14 tests) 17ms
 ✓ src/app/api/misiones/__tests__/route.test.ts (19 tests) 34ms
 ✓ src/app/api/incidentes/__tests__/route.test.ts (6 tests) 19ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 217ms

Test Files  8 passed (8)
     Tests  61 passed (61)

Test Files  149 passed (149)
     Tests  1499 passed (1499)

✓ Compiled successfully in 5.1s
✓ Finished TypeScript in 11.9s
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

### 5.3. Evidencias de Defectos Detectados (`BUG-H51-API-01` a `BUG-H51-API-06`)

#### `BUG-H51-API-01`: Rechazo `403` al perfil `SUPERVISOR` en `GET /api/incidentes` y `GET /api/incidentes/{id}`

```bash
curl -sS -i "$BASE/api/incidentes?delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION&fechaDesde=2026-10-01&fechaHasta=2026-11-30" \
  -H "Authorization: Bearer $TOKEN_SUP"

curl -sS -i "$BASE/api/incidentes/a1000000-0000-4000-8000-000000000004" \
  -H "Authorization: Bearer $TOKEN_SUP"
```

```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"No cuenta con el permiso requerido: incidentes:kanban"}
```

#### `BUG-H51-API-02`: Desfase de `-6 horas` en `fechaDesde` (`::date AT TIME ZONE 'America/Santiago'`)

```bash
# Verificación de tipos y valores en PostgreSQL 16 (TimeZone = UTC):
docker exec grupo1_postgres psql -U sgrai -d sgrai -c \
  "SELECT pg_typeof('2026-10-01'::date AT TIME ZONE 'America/Santiago') AS desde_type, ('2026-10-01'::date AT TIME ZONE 'America/Santiago')::timestamptz AS desde_utc, (('2026-10-01'::date AT TIME ZONE 'America/Santiago')::timestamptz AT TIME ZONE 'America/Santiago') AS desde_santiago;"

# Reproducción vía API:
curl -sS -i "$BASE/api/incidentes?fechaDesde=2026-11-11&fechaHasta=2026-11-11" \
  -H "Authorization: Bearer $TOKEN_ENC"

curl -sS -i "$BASE/api/misiones?fechaDesde=2026-10-05&fechaHasta=2026-10-05" \
  -H "Authorization: Bearer $TOKEN_SUP"
```

```text
         desde_type          |       desde_utc        |   desde_santiago    
-----------------------------+------------------------+---------------------
 timestamp without time zone | 2026-09-30 21:00:00+00 | 2026-09-30 18:00:00
```

```json
// GET /api/incidentes?fechaDesde=2026-11-11&fechaHasta=2026-11-11 (200 OK)
{"meta":{"total":1,"page":1,"limit":20,"totalPages":1,"hasNext":false,"hasPrev":false},"items":[{"codigo":"INC-2026-9932","creadoEn":"2026-11-10T21:39:40.211Z"}]}

// GET /api/misiones?fechaDesde=2026-10-05&fechaHasta=2026-10-05 (200 OK)
{"meta":{"total":3,"page":1,"limit":20,"totalPages":1,"hasNext":false,"hasPrev":false},"items":[{"codigo":"MIS-2026-0006","creadoEn":"2026-10-05T06:45:50.867Z"},{"codigo":"MIS-PREV-2026-001","creadoEn":"2026-10-05T04:40:21.641Z"},{"codigo":"MIS-2026-0005","creadoEn":"2026-10-05T01:57:24.323Z"}]}
```

#### `BUG-H51-API-03`: Rechazo `400` con query params vacíos

```bash
curl -sS -i "$BASE/api/incidentes?delegacionId=&estado=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=" \
  -H "Authorization: Bearer $TOKEN_ENC"

curl -sS -i "$BASE/api/misiones?delegacionId=&estado=&tipoMision=&fechaDesde=&fechaHasta=&eventoAtpId=&busqueda=" \
  -H "Authorization: Bearer $TOKEN_SUP"
```

```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"estado","mensaje":"Invalid option: expected one of \"REPORTADO\"|\"VERIFICANDO\"|\"EN_ATENCION\"|\"NO_ABORDABLE\"|\"RESUELTO\""},{"campo":"delegacionId","mensaje":"El identificador de delegación debe ser un UUID válido"},{"campo":"eventoAtpId","mensaje":"El identificador de Evento ATP debe ser un UUID válido"},{"campo":"fechaDesde","mensaje":"El formato de fecha debe ser YYYY-MM-DD"},{"campo":"fechaHasta","mensaje":"El formato de fecha debe ser YYYY-MM-DD"}]}
```

```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"estado","mensaje":"Invalid option: expected one of \"PLANIFICADA\"|\"DESPACHADA\"|\"EN_CURSO\"|\"COMPLETADA\"|\"CANCELADA\"|\"RECHAZADA\""},{"campo":"tipoMision","mensaje":"Invalid option: expected one of \"VERIFICACION\"|\"ATENCION_CUADRILLA\"|\"PREVENCION\"|\"RECUPERACION\"|\"ASISTENCIA_SOCIAL\""},{"campo":"delegacionId","mensaje":"Invalid UUID"},{"campo":"eventoAtpId","mensaje":"Invalid UUID"},{"campo":"fechaDesde","mensaje":"El formato de fecha debe ser YYYY-MM-DD"},{"campo":"fechaHasta","mensaje":"El formato de fecha debe ser YYYY-MM-DD"}]}
```

#### `BUG-H51-API-04`: Inconsistencia de `delegacionId` en `GET /api/misiones`

```bash
curl -sS "$BASE/api/misiones?delegacionId=30000000-0000-4000-8000-000000000001&limit=100" \
  -H "Authorization: Bearer $TOKEN_SUP"
```

```json
{
  "total": 18,
  "inconsistentes": [
    {"codigo": "MIS-EST-0004", "delegacionId": "30000000-0000-4000-8000-000000000002", "delegacionNombre": "Delegación Municipal Sur"},
    {"codigo": "MIS-2026-9005", "delegacionId": "30000000-0000-4000-8000-000000000002", "delegacionNombre": "Delegación Municipal Sur"},
    {"codigo": "MIS-2026-9004", "delegacionId": "30000000-0000-4000-8000-000000000004", "delegacionNombre": "Delegación Municipal Calle Calle"},
    {"codigo": "MIS-2026-0009", "delegacionId": "30000000-0000-4000-8000-000000000002", "delegacionNombre": "Delegación Municipal Sur"},
    {"codigo": "MIS-2026-0003", "delegacionId": "30000000-0000-4000-8000-000000000004", "delegacionNombre": "Delegación Municipal Calle Calle"}
  ]
}
```

#### `BUG-H51-API-05`: Asimetría de `busqueda` (`121` caracteres y `incidente.folio`)

```bash
LONG121=$(python3 -c 'print("a"*121)')
curl -sS -w "\nHTTP_INC:%{http_code}\n" "$BASE/api/incidentes?busqueda=$LONG121" -H "Authorization: Bearer $TOKEN_ENC"
curl -sS -w "\nHTTP_MIS:%{http_code}\n" "$BASE/api/misiones?busqueda=$LONG121" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS -i "$BASE/api/incidentes?busqueda=FOL-H41-0001" -H "Authorization: Bearer $TOKEN_ENC"
```

```text
{"message":"Listado de incidentes obtenido exitosamente","data":[],"meta":{"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false},"paginacion":{"total":0,"pagina":1,"limite":20,"totalPaginas":0,"tieneSiguiente":false,"tieneAnterior":false}}
HTTP_INC:200

{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"busqueda","mensaje":"La búsqueda no puede superar 120 caracteres"}]}
HTTP_MIS:400

GET /api/incidentes?busqueda=FOL-H41-0001 -> HTTP/1.1 200 OK {"meta":{"total":0,...}}
```

#### `BUG-H51-API-06`: Error `500` con `fecha=2026-02-30` e índice `upper(estado)`

```bash
curl -sS -i "$BASE/api/incidentes?fecha=2026-02-30" -H "Authorization: Bearer $TOKEN_ENC"

docker exec grupo1_postgres psql -U sgrai -d sgrai -c \
  "EXPLAIN SELECT id, codigo FROM incidente WHERE delegacion_id = '30000000-0000-4000-8000-000000000001' AND upper(estado) = 'EN_ATENCION' AND creado_en >= ('2026-10-01'::timestamp AT TIME ZONE 'America/Santiago') AND creado_en < (('2026-10-31'::date + INTERVAL '1 day') AT TIME ZONE 'America/Santiago') ORDER BY creado_en DESC LIMIT 20;"
```

```http
HTTP/1.1 500 Internal Server Error
content-type: application/json

{"message":"Error interno del servidor al procesar el listado de incidentes."}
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
curl -sS -i -X PATCH "$BASE/api/incidentes/f4130000-0000-4000-8000-000000000001/prioridad" -H "Authorization: Bearer $TOKEN_SUP" -H "Content-Type: application/json" -d '{}'
```

```text
GET /api/misiones (sin token)          -> HTTP/1.1 401 {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
GET /api/misiones (Call Center)        -> HTTP/1.1 403 {"message":"No cuenta con el permiso requerido: misiones:leer"}
GET /api/incidentes (sin token)        -> HTTP/1.1 401 {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
GET /api/incidentes (Call Center)      -> HTTP/1.1 403 {"message":"No cuenta con el permiso requerido: incidentes:kanban"}
POST /api/misiones (Supervisor)        -> HTTP/1.1 403 {"message":"Acceso denegado. Se requiere el perfil de Administrador o el permiso 'misiones:asignar' para despachar misiones operativas."}
POST /api/incidentes/manual (Sup)      -> HTTP/1.1 403 {"message":"No cuenta con el permiso requerido: crear_incidente_manual"}
PATCH /api/incidentes/{id}/prioridad   -> HTTP/1.1 403 {"message":"No cuenta con el permiso requerido: misiones:terreno:verificar"}
```

#### `CP-H51-API-04`, `CP-H51-API-05` y `CP-H51-API-09`: Consultas combinadas, catálogo ATP y `EmptyState`

```bash
curl -sS "$BASE/api/incidentes?delegacionId=30000000-0000-4000-8000-000000000001&estado=EN_ATENCION&fechaDesde=2026-09-29&fechaHasta=2026-12-01&busqueda=Alemania" \
  -H "Authorization: Bearer $TOKEN_ENC"

curl -sS "$BASE/api/misiones?estado=EN_CURSO&fechaDesde=2026-09-29&fechaHasta=2026-12-01&busqueda=MIS" \
  -H "Authorization: Bearer $TOKEN_SUP"

curl -sS "$BASE/api/eventos-atp?estado=ACTIVO&limit=5" \
  -H "Authorization: Bearer $TOKEN_SUP"

curl -sS "$BASE/api/incidentes?busqueda=NO_EXISTE_XYZ_99999" -H "Authorization: Bearer $TOKEN_ENC"
curl -sS "$BASE/api/misiones?busqueda=NO_EXISTE_XYZ_99999" -H "Authorization: Bearer $TOKEN_SUP"
```

```json
// Incidentes combinado AND (200 OK):
{"message":"Listado de incidentes obtenido exitosamente","data":[{"id":"a1000000-0000-4000-8000-000000000004","codigo":"INC-2026-0004","estado":"EN_ATENCION","delegacionNombre":"Delegación Municipal Norte","direccion":"Av. Alemania 780, Sector Centro-Norte, Valdivia"},{"id":"a1e10000-0000-4000-8000-000000000004","codigo":"INC-EST-0004","estado":"EN_ATENCION","delegacionNombre":"Delegación Municipal Norte","direccion":"Av. Alemania 780, Sector Centro-Norte, Valdivia"}],"meta":{"total":2,"page":1,"limit":20,"totalPages":1,"hasNext":false,"hasPrev":false}}

// Catálogo ATP (200 OK):
{"message":"Listado de Eventos ATP obtenido exitosamente.","meta":{"total":5,"page":1,"limit":5,"totalPages":1,"hasNext":false,"hasPrev":false}}

// EmptyState (200 OK):
{"message":"Listado de incidentes obtenido exitosamente","data":[],"meta":{"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false}}
{"message":"Listado de misiones obtenido exitosamente","data":[],"meta":{"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false}}
```

#### `CP-H51-API-07`, `CP-H51-API-08` y `CP-H51-API-11`: Límites de fechas, sanitización `ILIKE` y verificación de índices `094`

```bash
curl -sS "$BASE/api/misiones?fechaDesde=2026-11-15&fechaHasta=2026-11-01" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/misiones?fechaDesde=2025-01-01&fechaHasta=2026-01-03" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/misiones?fechaDesde=2025-01-01&fechaHasta=2026-01-02" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/misiones?fechaDesde=2024-02-29&fechaHasta=2024-02-29" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/misiones?fechaDesde=2026-02-29&fechaHasta=2026-02-29" -H "Authorization: Bearer $TOKEN_SUP"
curl -sS "$BASE/api/incidentes?busqueda=%25" -H "Authorization: Bearer $TOKEN_ENC"

docker exec grupo1_postgres psql -U sgrai -d sgrai -c \
  "SELECT tablename, indexname, indexdef FROM pg_indexes WHERE indexname IN ('idx_incidente_delegacion_estado_creado_en','idx_incidente_evento_atp_creado_en','idx_mision_estado_creado_en');"
```

```text
fechaDesde > fechaHasta -> HTTP 400: fechaDesde no puede ser posterior a fechaHasta.
367 días (2025-01-01..2026-01-03) -> HTTP 400: El rango entre fechaDesde y fechaHasta no puede superar los 366 días.
366 días (2025-01-01..2026-01-02) -> HTTP 200 OK
2024-02-29 (bisiesto) -> HTTP 200 OK | 2026-02-29 (no bisiesto) -> HTTP 400: fechaDesde no corresponde a una fecha de calendario válida.
busqueda=%25 en /api/incidentes -> HTTP 200 OK (meta.total: 2, coincidiendo exactamente con INC-2026-0006 e INC-EST-0006 que contienen "100%")

Índices migración 094 verificados en pg_indexes:
- idx_incidente_delegacion_estado_creado_en ON incidente (delegacion_id, estado, creado_en DESC)
- idx_incidente_evento_atp_creado_en        ON incidente (evento_atp_id, creado_en DESC) WHERE (evento_atp_id IS NOT NULL)
- idx_mision_estado_creado_en               ON mision (estado, creado_en DESC)
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación / Requisito HU-51 | Alcance Backend (`sgrai-api`) | Casos de Prueba Vinculados | Estado de Cumplimiento | Observaciones |
|---|---|---|---|---|
| **CA-1 y CA-2:** Soporte transversal de filtros estandarizados (`delegacionId`, `estado`, `fechaDesde`, `fechaHasta`, `eventoAtpId`, `busqueda`) en los endpoints consumidos por el Supervisor. | Endpoints `GET /api/incidentes`, `GET /api/misiones`, esquema compartido `FiltrosSupervisorQuerySchema`, RBAC para `SUPERVISOR`, catálogo `GET /api/eventos-atp` e índices `094`. (`GET /api/dashboard/estadisticas` reside en rama dependiente H45). | `CP-H51-API-01`, `CP-H51-API-04`, `CP-H51-API-05`, `CP-H51-API-06`, `CP-H51-API-11`, `CP-H51-API-12`, `BUG-H51-API-01`, `BUG-H51-API-02`, `BUG-H51-API-04`, `BUG-H51-API-05` | 🔴 No Cumplido | `GET /api/incidentes` bloquea a `SUPERVISOR` con `403` (`BUG-H51-API-01`); `fechaDesde` tiene desfase `-6h` (`BUG-H51-API-02`); `delegacionId` en misiones retorna otras delegaciones (`BUG-H51-API-04`); asimetría de `busqueda` (`BUG-H51-API-05`). |
| **CA-3 y CA-4:** Sincronización bidireccional con `URLSearchParams` y limpieza de filtros a valores por defecto. | Tolerancia a query params vacíos generados por sincronización de URL y restablecimiento de controles sin errores `400`. | `BUG-H51-API-03`, `CP-H51-API-10` | 🔴 No Cumplido | Query params vacíos (`?delegacionId=&estado=...`) disparan `HTTP 400` en ambos endpoints (`BUG-H51-API-03`). |
| **CA-5:** Interacción inmediata con tablas y gráficos mediante respuestas estándar H34 y optimización SQL. | Paginación estándar `meta`, sanitización `ILIKE`, validación de rango <= 366 días e índices compuestos `094`. | `CP-H51-API-04`, `CP-H51-API-07`, `CP-H51-API-08`, `CP-H51-API-11`, `CP-H51-API-15`, `BUG-H51-API-06` | 🟡 Parcial | Paginación `meta`, sanitización `ILIKE` y rango de 366 días operativos; `upper(incidente.estado)` limita uso de índice `094` y `fecha` inválida devuelve `500` (`BUG-H51-API-06`). |
| **CA-6:** Despliegue consistente de `EmptyState` cuando la combinación de filtros no arroja resultados. | Retorno `HTTP 200 OK` con `data: []` y `meta.total: 0, totalPages: 0` sin errores ante ausencia de coincidencias. | `CP-H51-API-09` | 🟢 Cumplido | Verificado en vivo en `GET /api/incidentes` y `GET /api/misiones`. |
| **CA-7:** Construcción de UI accesible con CSS Modules y tokens institucionales (`sgrai-web`) y documentación técnica (`sgrai-api`). | Contrato OpenAPI 3.0, documentación `docs/api/` y `docs/database/README.md`, y control de versiones Gitflow. | `CP-H51-API-12`, `CP-H51-API-13`, `CP-H51-API-14`, `CP-H51-API-15`, `BUG-H51-API-06` | 🟡 Parcial | `BarraFiltrosSupervisor` y CSS Modules residen en `sgrai-web`; `docs/api/` y OpenAPI actualizados, pendiente registrar migración `094` en `docs/database/README.md` (`BUG-H51-API-06`). |


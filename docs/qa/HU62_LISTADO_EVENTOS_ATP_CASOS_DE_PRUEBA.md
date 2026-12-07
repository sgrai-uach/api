# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-62 — Listado de Eventos ATP y Resumen de Entidades Asociadas (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP (`sgrai-api` — `GET /api/eventos-atp`, `GET /api/eventos-atp/{id}` y `GET /api/eventos-atp/{id}/resumen`).  
> **Historia de Usuario:** HU-62 — *"Como Administrador Quiero visualizar un listado de eventos ATP con opción de inspeccionar el resumen de entidades e incidentes asociados. Para monitorear el estado de las alertas comunales vigentes, revisar su historial y dimensionar el volumen de emergencias agrupadas por cada evento."*  
> **Desarrollador Asignado:** Jonaju1  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/h62-listado-eventos-atp`  
> **Commits Evaluados en la Rama:**  
> * `feat(api): agregar lectura y filtros H62 de Eventos ATP`  
> * `test(api): cubrir filtros, resumen y permiso H62`  
> * `docs(api): documentar contratos y QA de H62`  
> * `feat(api): sembrar Eventos ATP presente y pasado`  
>  
> **Entorno de Pruebas:** Local (Docker PostgreSQL 16 + PostGIS 3.4 + Redis 7 / Node.js / Servidor API compilado contra base limpia `sgrai_qa_h62` en `http://localhost:3098`)  
> **Fecha de Auditoría Inicial:** 05/12/2026 21:24  
> **Estado de Certificación:** 🔴 **RECHAZADO EN AUDITORÍA INICIAL (5 Defectos Reales Abiertos: 3 Altos, 1 Medio, 1 Bajo)**.

---

## Correcciones aplicadas para Re-Test (07/12/2026)

- `BUG-H62-API-01`: migración renumerada a `089_evento_atp_lectura.ts` después de `088`, con suite de prueba actualizada.
- `BUG-H62-API-02`: validación estricta de fechas calendario/ISO-8601, rechazo de rollover y comparación con límites normalizados de inicio/fin de día.
- `BUG-H62-API-03`: `eventos_atp:leer` asignado también a `SUPERVISOR`; `GET /api/eventos-atp/{id}` acepta `eventos_atp:vincular` por compatibilidad H60.
- `BUG-H62-API-04`: `estado`, `tipoAmenaza` y `delegacionId` vacíos se normalizan a `undefined`.
- `BUG-H62-API-05`: cobertura OpenAPI, ejemplos de resumen con auditoría y documentación de migración/permisos actualizados.

## 1. Resumen Ejecutivo de Auditoría Técnica

Se realizó la auditoría forense de código fuente, verificación de sincronización Git frente a `origin/develop`, ejecución de migraciones Kysely (`001` a `076`) y semillas en base de datos PostgreSQL 16 + PostGIS limpia (`sgrai_qa_h62`), análisis estático (`ESLint` y `tsc --noEmit`), compilación de producción (`npm run build`), ejecución de suites automatizadas en Vitest y pruebas funcionales/RBAC en vivo mediante HTTP sobre los endpoints `GET /api/eventos-atp`, `GET /api/eventos-atp/{id}` y `GET /api/eventos-atp/{id}/resumen`.

La lógica principal de paginación H34, agregación sin N+1 (`contarVinculosPorEventoAtp` y `contarEntidadesEventoAtp`), exclusión de bajas lógicas (`activo = true` y `eliminado_en IS NULL`), escape de comodines `ILIKE` y respuestas `200 OK` ante listados vacíos opera de manera consistente. No obstante, se identificaron **5 defectos reales (`BUG-H62-API-01` a `BUG-H62-API-05`)** que impiden la aprobación del Pull Request hacia `develop`: desfase de la rama frente a `origin/develop` con migración `076` fuera de secuencia tras `084`, validación laxa de fechas basada en `Date.parse` con falso rechazo en rangos del mismo día, regresión RBAC sobre el perfil `SUPERVISOR` y permisos de vinculación H60, rechazo `400` ante filtros vacíos en querystring y brechas en pruebas OpenAPI y documentación técnica.

| Métrica de Calidad | Auditoría Inicial (05/12/2026) | Observaciones Técnicas |
|---|:---:|---|
| **Total de Casos de Prueba en Matriz** | **24** | 5 Defectos Abiertos (`BUG-H62-API-01` a `05`) + 19 Casos de Contrato, Filtros, RBAC, BD y Regresión (`CP-H62-API-01` a `19`) |
| **Casos Aprobados (Passed)** | **19** | Cobertura funcional de listados H34, contadores desglosados, bajas lógicas, paginación y build |
| **Defectos Abiertos (Open)** | **5** | 3 de severidad Alta (`BUG-H62-API-01` a `03`), 1 Media (`BUG-H62-API-04`), 1 Baja (`BUG-H62-API-05`) |
| **Casos Bloqueados (Blocked)** | **0** | Entorno PostgreSQL 16 + PostGIS, Redis 7 y servidor Next.js compilado plenamente operativos |
| **Tasa de Aprobación Actual (% Pass)** | **79.2%** | Requiere subsanación de los 5 defectos abiertos y ejecución de Re-Test antes del merge |
| **Filtro Vitest `-t "H62"`** | **4 archivos / 14 tests** | 14 pruebas etiquetadas `H62` aprobadas y 1283 omitidas sobre un total de 1297 |
| **Suite Focalizada Eventos ATP + OpenAPI + 076** | **10 archivos / 94 tests** | 100% verde en ejecución focalizada |
| **Suite Completa de la API (Vitest)** | **128 archivos / 1297 tests** | 100% de las suites existentes en verde (`0` fallos) |
| **Chequeo de Tipos (`tsc --noEmit`) y ESLint** | **0 errores** | Verificado tras `npx next typegen` y `npm run lint` |
| **Compilación (`npm run build`)** | **Exitosa** | Next.js 16.3.4 (Turbopack): 0 errores en compilación y generación de rutas |

---

## 2. Registro Técnico de Defectos Detectados

### `BUG-H62-API-01`: Rama Desfasada frente a `origin/develop` y Numeración No Secuencial de Migración (`076` Anterior a `081`/`083`/`084`)
* **Severidad:** **ALTA** (Integración Gitflow y Secuencia de Migraciones Kysely).
* **Estado:** 🔴 **`ABIERTO`**
* **Archivos Afectados:**
  * `src/lib/db/migrations/076_evento_atp_lectura.ts`
  * `src/lib/db/migrations/__tests__/076_evento_atp_lectura.test.ts`
  * Historial general de rama frente a `origin/develop` (`docs/api/eventos-atp.md`, `src/lib/openapi/index.ts`, `scripts/seed/index.ts`, `package.json`)
* **Descripción Técnica del Defecto:**  
  La rama `feature/h62-listado-eventos-atp` parte de la base de H60 sin incorporar los PRs integrados posteriormente en `origin/develop` (H33 y H25, que ya registran las migraciones `060_evento_prevencion_recurso_mision_id.ts`, `081_evento_prevencion_edicion_auditoria.ts`, `083_evento_asistencia_social_detalles_evaluacion.ts` y `084_evento_asistencia_social_incidente_unicidad.ts`). Aunque `git merge-tree --write-tree origin/develop HEAD` resuelve sin conflictos textuales, la nueva migración fue numerada como `076_evento_atp_lectura.ts` (inferior a `084`), contraviniendo la regla de correlatividad ascendente de `docs/database/README.md` §7.3 y provocando ejecución fuera de secuencia cronológica en bases ya actualizadas en `develop` (además de depurar `081` de `kysely_migration` al correr `npm run db:migrate` sobre esta rama).
* **Pasos para Reproducir:**
  1. Comparar las migraciones de `HEAD` contra `origin/develop`: `git ls-tree --name-only origin/develop src/lib/db/migrations/` y `ls -1 src/lib/db/migrations/`.
  2. Observar que `origin/develop` ya llega a `084_evento_asistencia_social_incidente_unicidad.ts` mientras H62 introduce `076_evento_atp_lectura.ts`.
* **Resultado Esperado:**  
  Rama sincronizada con `origin/develop` preservando las funcionalidades H33/H25 y migración de H62 numerada correlativamente tras la última existente (`085_evento_atp_lectura.ts`).
* **Resultado Obtenido:**  
  Rama desfasada respecto a `origin/develop` con migración `076` anterior al prefijo `084` vigente en integración.
* **Sugerencia Técnica de Corrección:**  
  Ejecutar `git merge origin/develop`, resolver preservando las rutas/documentación de H33 y H25, y renombrar `076_evento_atp_lectura.ts` y su suite de prueba a `085_evento_atp_lectura.ts`.

---

### `BUG-H62-API-02`: Validación Laxa de Fechas en `FechaFiltroEventoAtpSchema` (`Date.parse`), *Rollover* Silencioso y Falso Rechazo `400` en Rangos del Mismo Día
* **Severidad:** **ALTA** (Integridad de Filtros CA-3 y Consistencia de Validación Zod).
* **Estado:** 🔴 **`ABIERTO`**
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-atp.schema.ts` (líneas 359–422)
  * `src/modules/eventos-atp/evento-atp.repository.ts` (líneas 320–345)
* **Descripción Técnica del Defecto:**  
  `FechaFiltroEventoAtpSchema` valida únicamente con `!Number.isNaN(Date.parse(valor))` y la validación cruzada `fechaDesde <= fechaHasta` compara los valores crudos antes de normalizar `fechaHasta`:
  1. V8 `Date.parse` acepta textos arbitrarios no ISO-8601 (`"abc 1"`, `"1"`, `"2026"`, `"2026-05-01 10:00"`), devolviendo `HTTP 200 OK` con resultados alterados en lugar de `HTTP 400 Bad Request`.
  2. Acepta fechas calendario inexistentes como `"2026-02-30"` convirtiéndolas silenciosamente en `2026-03-02` (regresión respecto al estándar aplicado en `BUG-H61-API-03`).
  3. El `.refine()` compara `new Date(datos.fechaDesde).getTime() <= new Date(datos.fechaHasta).getTime()` sin expandir `fechaHasta` al fin de día (`23:59:59.999Z`), por lo que una consulta válida dentro del mismo día como `fechaDesde=2026-05-01T12:00:00Z&fechaHasta=2026-05-01` falla con `HTTP 400 Bad Request` (`"fechaDesde debe ser menor o igual a fechaHasta."`) pese a que `normalizarFechaHasta("2026-05-01")` abarca hasta `2026-05-01T23:59:59.999Z`.
* **Pasos para Reproducir:**
  1. Enviar `GET /api/eventos-atp?fechaDesde=abc%201` con JWT autorizado.
  2. Enviar `GET /api/eventos-atp?fechaDesde=2026-02-30` con JWT autorizado.
  3. Enviar `GET /api/eventos-atp?fechaDesde=2026-05-01T12:00:00Z&fechaHasta=2026-05-01` con JWT autorizado.
* **Resultado Esperado:**  
  Los casos 1 y 2 deben responder `HTTP 400 Bad Request`; el caso 3 debe responder `HTTP 200 OK` evaluando el rango `[2026-05-01T12:00:00.000Z, 2026-05-01T23:59:59.999Z]`.
* **Resultado Obtenido:**  
  Casos 1 y 2 devuelven `HTTP 200 OK` (4 eventos en `sgrai_qa_h62`); caso 3 devuelve `HTTP 400 Bad Request` (`"fechaDesde debe ser menor o igual a fechaHasta."`).
* **Sugerencia Técnica de Corrección:**  
  Validar formato estricto `YYYY-MM-DD` o ISO-8601 con verificación calendario real (reutilizando `esFechaHoraEventoAtpValida` y un helper `esFechaCalendarioValida`) y evaluar el `.refine()` cruzado usando exactamente los límites normalizados de inicio y fin de día.

---

### `BUG-H62-API-03`: Regresión RBAC sobre Perfil `SUPERVISOR` en Migración `076` y Bloqueo de `eventos_atp:vincular` en Detalle H60 (`GET /api/eventos-atp/{id}`)
* **Severidad:** **ALTA** (Seguridad RBAC y Regresión Funcional sobre HU-60).
* **Estado:** 🔴 **`ABIERTO`**
* **Archivos Afectados:**
  * `src/lib/db/migrations/076_evento_atp_lectura.ts` (líneas 23–36)
  * `src/modules/eventos-atp/evento-atp.service.ts` (líneas 138–217)
* **Descripción Técnica del Defecto:**  
  Al crear el permiso `eventos_atp:leer` y reemplazar `PERMISOS_CONSULTA_EVENTO_ATP` únicamente por `[PERMISO_LEER_EVENTO_ATP]`:
  1. La migración `076_evento_atp_lectura.ts` asignó `eventos_atp:leer` solamente a `ADMIN` (`20000000-...0001`) y `ENCARGADO` (`20000000-...0003`), omitiendo al rol `SUPERVISOR` (`20000000-...0010`), a diferencia de las migraciones `043` (`recuperacion:leer`) y `046` (`prevencion:eventos:leer`) y rompiendo la cobertura certificada en HU-60 (`BUG-H60-API-04`), donde `supervisor@valdivia.cl` consultaba `GET /api/eventos-atp` y `GET /api/eventos-atp/{id}` con `200 OK`.
  2. `obtenerEventoAtpDetalleService` (`GET /api/eventos-atp/{id}`, endpoint introducido en HU-60) dejó de aceptar `eventos_atp:vincular`, bloqueando con `HTTP 403` a perfiles que posean capacidad de vincular sin el nuevo permiso de lectura administrativa.
* **Pasos para Reproducir:**
  1. Aplicar migración `076_evento_atp_lectura.ts`.
  2. Autenticarse como `supervisor@valdivia.cl` (`SUPERVISOR`) y como un usuario con rol que posea únicamente `eventos_atp:vincular`.
  3. Ejecutar `GET /api/eventos-atp` y `GET /api/eventos-atp/7a620000-0000-4000-8000-000000000001`.
* **Resultado Esperado:**  
  `SUPERVISOR` debe contar con acceso `200 OK` al monitoreo de Eventos ATP (asignando `eventos_atp:leer` en la migración) y mantener compatibilidad contractual con HU-60 en `GET /api/eventos-atp/{id}` para `eventos_atp:vincular` (o documentar formalmente la separación coordinando con `sgrai-web` según `GEMINI.md` §7).
* **Resultado Obtenido:**  
  Tanto `supervisor@valdivia.cl` como el usuario con `eventos_atp:vincular` reciben `HTTP 403 Forbidden`: `"Acceso denegado. Se requiere el permiso 'eventos_atp:leer' o el rol Administrador para consultar Eventos ATP."`.
* **Sugerencia Técnica de Corrección:**  
  Incorporar el UUID del rol `SUPERVISOR` (`20000000-0000-4000-8000-000000000010`) en el `INSERT INTO rol_permiso` de la migración de lectura ATP (alineado con `043` y `046`), y validar con el equipo si `obtenerEventoAtpDetalleService` (`GET /api/eventos-atp/{id}`) debe admitir `[PERMISO_LEER_EVENTO_ATP, PERMISO_VINCULAR_EVENTO_ATP]` manteniendo `GET /api/eventos-atp` y `GET /api/eventos-atp/{id}/resumen` estrictamente bajo `eventos_atp:leer` o Administrador conforme a CA-7.

---

### `BUG-H62-API-04`: Rechazo `HTTP 400 Bad Request` ante Parámetros de Filtro Vacíos (`?estado=&tipoAmenaza=&delegacionId=`) en `ListarEventosAtpQuerySchema`
* **Severidad:** **MEDIA** (Usabilidad de API y Compatibilidad con Serialización de Filtros en Frontend).
* **Estado:** 🔴 **`ABIERTO`**
* **Archivo Afectado:** `src/modules/eventos-atp/evento-atp.schema.ts` (líneas 376–408).
* **Descripción Técnica del Defecto:**  
  Mientras `fechaDesde`, `fechaHasta` y `busqueda` tratan las cadenas vacías (`""`) como filtros omitidos, los parámetros opcionales `estado`, `tipoAmenaza` y `delegacionId` no normalizan `""` a `undefined`. Cuando la interfaz web serializa en la URL un formulario de filtros sin selección (`?estado=&tipoAmenaza=&delegacionId=`), Zod rechaza la petición con `HTTP 400 Bad Request`.
* **Pasos para Reproducir:**
  1. Autenticarse como Administrador o Encargado.
  2. Enviar `GET /api/eventos-atp?estado=&tipoAmenaza=&delegacionId=`.
* **Resultado Esperado:**  
  `HTTP 200 OK` tratando los parámetros vacíos como no aplicados (equivalente a omitirlos), reservando `400 Bad Request` para valores no vacíos inválidos.
* **Resultado Obtenido:**  
  `HTTP 400 Bad Request` reportando errores de validación en `estado`, `tipoAmenaza` y `delegacionId`.
* **Sugerencia Técnica de Corrección:**  
  Envolver `estado`, `tipoAmenaza` y `delegacionId` en `ListarEventosAtpQuerySchema` con un helper `z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), ...)` antes de validar el enum o UUID.

---

### `BUG-H62-API-05`: Brechas en Cobertura de Tests OpenAPI, Ejemplo Incompleto/Filas Duplicadas en `docs/api/eventos-atp.md` y Desactualización de `docs/database/README.md`
* **Severidad:** **BAJA** (Contrato OpenAPI Automatizado y Documentación Técnica).
* **Estado:** 🔴 **`ABIERTO`**
* **Archivos Afectados:**
  * `src/app/openapi.json/__tests__/route.test.ts` (líneas 229–270)
  * `docs/api/eventos-atp.md` (líneas 76–77, 90–91, 159–191)
  * `docs/database/README.md` (línea 767)
* **Descripción Técnica del Defecto:**  
  1. `src/app/openapi.json/__tests__/route.test.ts` no contiene ninguna aserción para `GET /api/eventos-atp/{id}/resumen`, el esquema `ObtenerResumenEventoAtpResponse`, ni los nuevos parámetros/propiedades (`tipoAmenaza`, `fechaDesde`, `fechaHasta`, `total`, `totalPages`) de `GET /api/eventos-atp`.
  2. En `docs/api/eventos-atp.md`, el ejemplo `200` de `GET /api/eventos-atp/{id}/resumen` (líneas 165–188) omite los campos obligatorios `creadoPorId`, `creadoEn` y `actualizadoEn` que exige `EventoAtpResumenEntidadesSchema` y retorna el endpoint en vivo; además omite el detalle de errores HTTP (`400`, `401`, `403`, `404`) y duplica en la tabla §2 las filas `GET /api/eventos-atp/prevencion` y `GET /api/eventos-atp/recuperacion` (líneas 76–77 y 90–91).
  3. `docs/database/README.md` (§7.1 línea 767) indica como migración final `075_evento_atp_vinculacion.ts`, sin documentar la migración de lectura ATP ni el permiso `eventos_atp:leer`.
* **Sugerencia Técnica de Corrección:**  
  Agregar aserciones de H62 en `src/app/openapi.json/__tests__/route.test.ts`, completar el payload de ejemplo y errores en `docs/api/eventos-atp.md` removiendo filas duplicadas, y actualizar `docs/database/README.md` con la migración renumerada y el permiso `eventos_atp:leer`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H62-API-01` | Rama desfasada frente a origin/develop y numeración no secuencial de migración 076 anterior a 081/083/084 | Integración / Migraciones | Git / Base de Datos | Alta | Rama `feature/h62-listado-eventos-atp` comparada contra `origin/develop` | `git ls-tree --name-only origin/develop src/lib/db/migrations/` y `git diff HEAD..origin/develop --stat` | Rama sincronizada con `origin/develop` y migración H62 correlativa posterior a `084` (`085_evento_atp_lectura.ts`) | Rama parte de H60 sin H33/H25 (`060`, `081`, `083`, `084`) y ubica migración en prefijo `076` < `084` | ABIERTO | 05/12/2026 21:18 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H62-API-02` | Validación laxa de fechas en FechaFiltroEventoAtpSchema (Date.parse), rollover silencioso y falso 400 en rango del mismo día | Validación / Borde | Schema / API Live | Alta | Servidor en `:3098` con BD `sgrai_qa_h62` y JWT de Encargado | `GET /api/eventos-atp?fechaDesde=abc%201`, `?fechaDesde=2026-02-30` y `?fechaDesde=2026-05-01T12:00:00Z&fechaHasta=2026-05-01` | HTTP 400 para `abc 1` y `2026-02-30`; HTTP 200 para rango válido dentro del mismo día | `abc 1` y `2026-02-30` retornan HTTP 200; `2026-05-01T12:00:00Z`..`2026-05-01` retorna HTTP 400 | ABIERTO | 05/12/2026 21:22 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H62-API-03` | Regresión RBAC sobre SUPERVISOR en migración 076 y bloqueo de eventos_atp:vincular en detalle H60 GET /api/eventos-atp/{id} | Seguridad / RBAC / Regresión | Migración / API Live | Alta | BD `sgrai_qa_h62` con migración `076` aplicada; usuarios `supervisor@valdivia.cl` y `vinculador.atp@valdivia.cl` | `GET /api/eventos-atp` y `GET /api/eventos-atp/7a620000-...0001` con JWT de `SUPERVISOR` y `VINCULADOR_ATP` | `SUPERVISOR` con acceso de monitoreo (`200 OK`) y detalle H60 compatible con `eventos_atp:vincular` o transición documentada | `SUPERVISOR` y `VINCULADOR_ATP` obtienen HTTP 403 Forbidden en listado y detalle | ABIERTO | 05/12/2026 21:22 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H62-API-04` | Rechazo HTTP 400 ante parámetros opcionales vacíos en querystring (?estado=&tipoAmenaza=&delegacionId=) | Validación / Contrato | Schema / API Live | Media | Servidor en `:3098` y JWT de Encargado válido | `GET /api/eventos-atp?estado=&tipoAmenaza=&delegacionId=` [Header: `Authorization: Bearer <TOKEN_ENC>`] | HTTP 200 OK tratando cadenas vacías como filtros no aplicados | HTTP 400 Bad Request rechazando los tres campos vacíos en `ListarEventosAtpQuerySchema` | ABIERTO | 05/12/2026 21:22 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H62-API-05` | Brechas de cobertura en openapi.json/route.test.ts, ejemplo incompleto/duplicados en docs/api y omisión en docs/database | Contrato / Documentación | Tests / Docs | Baja | Revisión de `openapi.json/__tests__/route.test.ts`, `docs/api/eventos-atp.md` y `docs/database/README.md` | Inspección de cobertura `/resumen`, líneas 76–91 y 165–188 de `eventos-atp.md`, y §7.1 de `docs/database/README.md` | Ruta `/resumen` cubierta en test OpenAPI, ejemplo completo con campos de auditoría, sin duplicados y diccionario actualizado | Sin aserciones H62 en test OpenAPI; ejemplo `/resumen` omite `creadoPorId`/`creadoEn`/`actualizadoEn`; filas duplicadas y `README.md` en `075` | ABIERTO | 05/12/2026 21:18 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H62-API-01` | Ejecución DDL idempotente y reversible (up y down) de migración 076 creando eventos_atp:leer para ADMIN y ENCARGADO | Integridad BD | Migración / PostgreSQL | Crítica | BD `sgrai_qa_h62` con migraciones `001`–`075` aplicadas | `npm run db:migrate`, `down(db)` y `up(db)` sobre `076_evento_atp_lectura.ts` y `076_evento_atp_lectura.test.ts` | Crea `eventos_atp:leer` en `permiso`, asigna a `ADMIN` y `ENCARGADO` en `rol_permiso` y revierte limpio en `down` | `down(db)` deja 0 filas; `up(db)` inserta idempotentemente para `ADMIN` y `ENCARGADO`; 3/3 tests unitarios pasan | APROBADO | 05/12/2026 21:23 | — | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-02` | Acceso autorizado al listado, detalle y resumen para usuario con rol Administrador | Seguridad / RBAC | API Live | Crítica | Usuario `admin@valdivia.cl` autenticado vía `/api/seguridad/login` | `GET /api/eventos-atp` y `GET /api/eventos-atp/7a620000-...0001/resumen` [Header: `Bearer <TOKEN_ADM>`] | HTTP 200 OK por bypass de rol `Administrador` | HTTP 200 OK en listado (`total: 4`) y resumen (`total: 14`) | APROBADO | 05/12/2026 21:22 | — | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-03` | Acceso autorizado al listado, detalle y resumen para Encargado con permiso eventos_atp:leer | Seguridad / RBAC | API Live | Crítica | Usuario `encargado@valdivia.cl` con `eventos_atp:leer` asignado tras migración `076` | `GET /api/eventos-atp`, `/api/eventos-atp/7a620000-...0001` y `/api/eventos-atp/7a620000-...0001/resumen` | HTTP 200 OK en los tres endpoints de consulta | HTTP 200 OK en listado, detalle (`totalVinculados: 14`) y resumen (`contadores.total: 14`) | APROBADO | 05/12/2026 21:22 | — | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-04` | Denegación HTTP 403 Forbidden para usuario autenticado sin permiso eventos_atp:leer ni rol Administrador | Seguridad / RBAC | API Live / Service | Crítica | Usuario `callcenter@valdivia.cl` (`CALL_CENTER`) autenticado con JWT válido | `GET /api/eventos-atp`, `/{id}` y `/{id}/resumen` [Header: `Bearer <TOKEN_CC>`] | HTTP 403 Forbidden con mensaje citando `eventos_atp:leer` | HTTP 403 en los 3 endpoints: `"Acceso denegado. Se requiere el permiso 'eventos_atp:leer' o el rol Administrador para consultar Eventos ATP."` | APROBADO | 05/12/2026 21:22 | — | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-05` | Rechazo HTTP 401 Unauthorized sin cabecera Bearer, con esquema Basic o con token JWT inválido | Seguridad / Auth | API Live / Route | Crítica | Endpoints `GET /api/eventos-atp` y `GET /api/eventos-atp/{id}/resumen` activos | Sin `Authorization`, `Authorization: Basic abc` y `Authorization: Bearer invalid.jwt` | HTTP 401 Unauthorized en todos los escenarios sin invocar servicio ni BD | HTTP 401 (`Se requiere cabecera...`, `Formato de autorización no válido...`, `Token de sesión inválido o expirado.`) | APROBADO | 05/12/2026 21:23 | — | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-06` | Listado vacío sin coincidencias responde HTTP 200 OK con data vacío y total 0 (nunca 404) | Funcional / Contrato CA-6 | API Live / Vitest | Crítica | Usuario Encargado autenticado | `GET /api/eventos-atp?busqueda=INEXISTENTE_XYZ_999` y `?fechaDesde=2025-01-01&fechaHasta=2025-01-31` | HTTP 200 OK con `data: []`, `total: 0`, `totalPages: 0` y `meta.total: 0` | HTTP 200 OK con `data: []`, `total: 0`, `totalPages: 0`, `meta: {"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false}` | APROBADO | 05/12/2026 21:22 | — | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-07` | Filtrado por estado (ACTIVO, FINALIZADO, CANCELADO, TODOS) y rechazo 400 ante valor fuera de enum | Funcional / Filtro CA-3 | API Live / Route | Alta | 4 Eventos ATP en `sgrai_qa_h62` (2 `ACTIVO`, 1 `FINALIZADO`, 1 `CANCELADO`) | `GET /api/eventos-atp?estado=ACTIVO`, `FINALIZADO`, `CANCELADO`, `TODOS` y `DESCONOCIDO` | `ACTIVO` retorna 2, `FINALIZADO` 1, `CANCELADO` 1, `TODOS` 4; `DESCONOCIDO` retorna 400 | Coincidencias exactas por estado (`2`, `1`, `1`, `4`) y HTTP 400 en `estado=DESCONOCIDO` | APROBADO | 05/12/2026 21:22 | — | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-08` | Filtrado por tipoAmenaza homologado y rechazo 400 ante valor fuera de catálogo | Funcional / Filtro CA-3 | API Live / Schema | Alta | Evento `ATP-2026-9001` (`METEOROLOGICA`) y otros tipos en BD | `GET /api/eventos-atp?tipoAmenaza=METEOROLOGICA` y `?tipoAmenaza=VOLCANICA` | `METEOROLOGICA` retorna 1 evento; `VOLCANICA` retorna HTTP 400 Bad Request | `METEOROLOGICA` retorna `ATP-2026-9001` (`total: 1`); `VOLCANICA` retorna HTTP 400 con detalle Zod | APROBADO | 05/12/2026 21:22 | — | test(api): cubrir filtros, resumen y permiso H62 |
| `CP-H62-API-09` | Filtrado por delegacionId territorial y rechazo 400 ante UUID inválido | Funcional / Filtro | API Live / Repository | Media | `ATP-2026-9001` y `ATP-2026-9004` en `DEL_NORTE`; `ATP-2026-9002` en `DEL_COSTA` | `GET /api/eventos-atp?delegacionId=30000000-...0001`, `...0003` y `delegacionId=invalido` | `DEL_NORTE` retorna 2, `DEL_COSTA` retorna 1 y `invalido` retorna HTTP 400 | `DEL_NORTE` retorna `[9001, 9004]`, `DEL_COSTA` retorna `[9002]`, `invalido` retorna HTTP 400 | APROBADO | 05/12/2026 21:22 | — | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-10` | Filtrado por superposición de vigencia con fechas calendario válidas y rechazo 400 en rango invertido | Funcional / Filtro CA-3 | API Live / Repository | Alta | `ATP-2026-9003` (`2026-05-01`..`2026-05-10`) y `ATP-2026-9004` (`2026-05-01`..`2026-05-31`) en BD | `?fechaDesde=2026-05-01&fechaHasta=2026-05-31`, `?fechaDesde=2026-05-05&fechaHasta=2026-05-06` y `?fechaDesde=2026-06-01&fechaHasta=2026-05-01` | Ambos rangos de mayo incluyen los 2 eventos por intersección; rango invertido responde HTTP 400 | Mayo completo y subrango `[05-05, 05-06]` retornan `[9004, 9003]`; invertido retorna HTTP 400 | APROBADO | 05/12/2026 21:22 | — | test(api): cubrir filtros, resumen y permiso H62 |
| `CP-H62-API-11` | Búsqueda textual insensible a mayúsculas por código o nombre y escape literal de comodines % y _ | Funcional / Seguridad SQL | API Live / Repository | Alta | `ATP-2026-9003` con nombre `Marejada 100% Costera_Sur` y `ATP-2026-9004` en BD | `?busqueda=atp-2026-9004`, `?busqueda=100%25`, `?busqueda=_Sur`, `?busqueda=%25` y `?busqueda=_` | Coincidencia case-insensitive en código/nombre; `%` y `_` tratados como literales sin retornar todos los registros | Cada búsqueda retorna exclusivamente el evento coincidente (`total: 1`), nunca los 4 registros | APROBADO | 05/12/2026 21:22 | — | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-12` | Paginación estándar H34 (meta, total, totalPages, hasNext, hasPrev) y validación de límites (page=0, limit=101, limit=-5) | Funcional / Contrato CA-1 | API Live / Route | Crítica | 4 Eventos ATP en `sgrai_qa_h62` | `?page=1&limit=2`, `?page=2&limit=2`, `?page=999&limit=2`, `?page=0`, `?limit=101`, `?limit=-5` | Páginas con 2 ítems y metadatos coherentes (`total: 4, totalPages: 2`); `page=999` vacío; inválidos 400 | `p1` (`hasNext: true, hasPrev: false`), `p2` (`hasNext: false, hasPrev: true`), `p999` (`data: []`) y 400 en cotas inválidas | APROBADO | 05/12/2026 21:22 | — | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-13` | Resumen técnico GET /api/eventos-atp/{id}/resumen con contadores agregados por tipo de entidad | Funcional / Resumen CA-4 | API Live / Service | Crítica | `ATP-2026-9001` vinculado a 8 incidentes, 3 prevenciones activas, 2 recuperaciones activas y 1 asistencia social activa | `GET /api/eventos-atp/7a620000-0000-4000-8000-000000000001/resumen` [Header: `Bearer <TOKEN_ENC>`] | HTTP 200 OK con `contadores: { incidentes: 8, eventosPrevencion: 3, recuperaciones: 2, eventosAsistenciaSocial: 1, total: 14 }` | HTTP 200 OK devolviendo datos del evento, delegaciones y contadores exactos (`8, 3, 2, 1, total: 14`) | APROBADO | 05/12/2026 21:22 | — | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-14` | Resumen técnico de Evento ATP sin entidades vinculadas retorna todos los contadores y total en 0 | Funcional / Borde | API Live / Repository | Alta | `ATP-2026-9002` (`FINALIZADO`) sin entidades vinculadas | `GET /api/eventos-atp/7a620000-0000-4000-8000-000000000002/resumen` [Header: `Bearer <TOKEN_ENC>`] | HTTP 200 OK con todos los contadores en `0` y `total: 0` | HTTP 200 OK con `{ incidentes: 0, eventosPrevencion: 0, recuperaciones: 0, eventosAsistenciaSocial: 0, total: 0 }` | APROBADO | 05/12/2026 21:22 | — | test(api): cubrir filtros, resumen y permiso H62 |
| `CP-H62-API-15` | Exclusión de bajas lógicas (activo = false y eliminado_en IS NOT NULL) en contadores de listado y resumen | Integridad de Datos | API Live / Repository | Crítica | `ATP-2026-9001` con 1 prevención `activo=false`, 1 prevención `eliminado_en!=null`, 1 recuperación `eliminado_en!=null` y 1 social `eliminado_en!=null` adicionales | `GET /api/eventos-atp` (`totalVinculados`) y `GET /api/eventos-atp/7a620000-...0001/resumen` | Excluir registros inactivos o con baja lógica reportando `totalVinculados: 14` y `contadores.total: 14` | Listado reporta `totalVinculados: 14` y resumen reporta `{8, 3, 2, 1, total: 14}` excluyendo las 4 bajas lógicas | APROBADO | 05/12/2026 21:22 | — | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-16` | Rechazo HTTP 404 ante UUID inexistente y HTTP 400 ante identificador no UUID en resumen | Manejo de Errores | API Live / Route | Alta | Servidor en `:3098` y JWT de Encargado válido | `GET /api/eventos-atp/50000000-0000-4000-8000-999999999999/resumen` y `.../no-uuid/resumen` | HTTP 404 Not Found para UUID inexistente y HTTP 400 Bad Request para `no-uuid` | HTTP 404 (`El Evento ATP '...9999' no existe en el sistema.`) y HTTP 400 (`...no es un UUID válido.`) | APROBADO | 05/12/2026 21:22 | — | test(api): cubrir filtros, resumen y permiso H62 |
| `CP-H62-API-17` | Agregación sin patrón N+1 en contarVinculosPorEventoAtp y contarEntidadesEventoAtp | Rendimiento | Repository / Unit | Alta | Suite `evento-atp.repository.test.ts` y `evento-atp.service.test.ts` | `contarVinculosPorEventoAtp(["atp-a", "atp-b"])`, `contarVinculosPorEventoAtp([])` y `contarEntidadesEventoAtp("atp-a")` | 4 consultas `GROUP BY` fijas independiente del número de eventos; 0 consultas con `[]`; 4 consultas fijas en resumen | Verificado: `db.selectFrom` llamado 4 veces fijas en ambos conteos y 0 veces ante arreglo vacío | APROBADO | 05/12/2026 21:23 | — | test(api): cubrir filtros, resumen y permiso H62 |
| `CP-H62-API-18` | Siembra idempotente de Eventos ATP presente/pasado (seed:eventos-atp) y exposición base en GET /openapi.json | Datos Semilla / OpenAPI | Seed / OpenAPI | Media | BD `sgrai_qa_h62` migrada hasta `076` y servidor en `:3001` | `npm run db:seed` y consulta a `GET /openapi.json` en `paths['/api/eventos-atp']` y `paths['/api/eventos-atp/{id}/resumen']` | Siembra `ATP-2026-9001` (`ACTIVO`) y `ATP-2026-9002` (`FINALIZADO`) con delegaciones; OpenAPI expone ambas rutas con `BearerAuth` | Seed ejecutado con éxito (`2` eventos y delegaciones); OpenAPI expone `get` en `/api/eventos-atp` y `/{id}/resumen` con `BearerAuth` | APROBADO | 05/12/2026 21:21 | — | feat(api): sembrar Eventos ATP presente y pasado |
| `CP-H62-API-19` | Validación estática (tsc, ESLint), compilación productiva Next.js y batería completa Vitest | Regresión / CI | Suite Completa | Crítica | Repositorio en rama `feature/h62-listado-eventos-atp` | `npx next typegen && npx tsc --noEmit && npm run lint && npm run build && npm test` | 0 errores TS/ESLint, build limpio y 100% de pruebas pasando sin regresiones | `tsc` 0 errores, `lint` 0 errores, `build` exitoso, Vitest `128/128` archivos y `1297/1297` tests en verde | APROBADO | 05/12/2026 21:21 | — | test(api): cubrir filtros, resumen y permiso H62 |

---

## 4. Bloque TSV para Google Sheets

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H62-API-01	Rama desfasada frente a origin/develop y numeración no secuencial de migración 076 anterior a 081/083/084	Integración / Migraciones	Git / Base de Datos	Alta	Rama feature/h62-listado-eventos-atp comparada contra origin/develop	git ls-tree --name-only origin/develop src/lib/db/migrations/ y git diff HEAD..origin/develop --stat	Rama sincronizada con origin/develop y migración H62 correlativa posterior a 084 (085_evento_atp_lectura.ts)	Rama parte de H60 sin H33/H25 (060, 081, 083, 084) y ubica migración en prefijo 076 < 084	ABIERTO	05/12/2026 21:18	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H62-API-02	Validación laxa de fechas en FechaFiltroEventoAtpSchema (Date.parse), rollover silencioso y falso 400 en rango del mismo día	Validación / Borde	Schema / API Live	Alta	Servidor en :3098 con BD sgrai_qa_h62 y JWT de Encargado	GET /api/eventos-atp?fechaDesde=abc%201, ?fechaDesde=2026-02-30 y ?fechaDesde=2026-05-01T12:00:00Z&fechaHasta=2026-05-01	HTTP 400 para abc 1 y 2026-02-30; HTTP 200 para rango válido dentro del mismo día	abc 1 y 2026-02-30 retornan HTTP 200; 2026-05-01T12:00:00Z..2026-05-01 retorna HTTP 400	ABIERTO	05/12/2026 21:22	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H62-API-03	Regresión RBAC sobre SUPERVISOR en migración 076 y bloqueo de eventos_atp:vincular en detalle H60 GET /api/eventos-atp/{id}	Seguridad / RBAC / Regresión	Migración / API Live	Alta	BD sgrai_qa_h62 con migración 076 aplicada; usuarios supervisor@valdivia.cl y vinculador.atp@valdivia.cl	GET /api/eventos-atp y GET /api/eventos-atp/7a620000-...0001 con JWT de SUPERVISOR y VINCULADOR_ATP	SUPERVISOR con acceso de monitoreo (200 OK) y detalle H60 compatible con eventos_atp:vincular o transición documentada	SUPERVISOR y VINCULADOR_ATP obtienen HTTP 403 Forbidden en listado y detalle	ABIERTO	05/12/2026 21:22	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H62-API-04	Rechazo HTTP 400 ante parámetros opcionales vacíos en querystring (?estado=&tipoAmenaza=&delegacionId=)	Validación / Contrato	Schema / API Live	Media	Servidor en :3098 y JWT de Encargado válido	GET /api/eventos-atp?estado=&tipoAmenaza=&delegacionId= [Header: Authorization: Bearer <TOKEN_ENC>]	HTTP 200 OK tratando cadenas vacías como filtros no aplicados	HTTP 400 Bad Request rechazando los tres campos vacíos en ListarEventosAtpQuerySchema	ABIERTO	05/12/2026 21:22	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H62-API-05	Brechas de cobertura en openapi.json/route.test.ts, ejemplo incompleto/duplicados en docs/api y omisión en docs/database	Contrato / Documentación	Tests / Docs	Baja	Revisión de openapi.json/__tests__/route.test.ts, docs/api/eventos-atp.md y docs/database/README.md	Inspección de cobertura /resumen, líneas 76–91 y 165–188 de eventos-atp.md, y §7.1 de docs/database/README.md	Ruta /resumen cubierta en test OpenAPI, ejemplo completo con campos de auditoría, sin duplicados y diccionario actualizado	Sin aserciones H62 en test OpenAPI; ejemplo /resumen omite creadoPorId/creadoEn/actualizadoEn; filas duplicadas y README.md en 075	ABIERTO	05/12/2026 21:18	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H62-API-01	Ejecución DDL idempotente y reversible (up y down) de migración 076 creando eventos_atp:leer para ADMIN y ENCARGADO	Integridad BD	Migración / PostgreSQL	Crítica	BD sgrai_qa_h62 con migraciones 001–075 aplicadas	npm run db:migrate, down(db) y up(db) sobre 076_evento_atp_lectura.ts y 076_evento_atp_lectura.test.ts	Crea eventos_atp:leer en permiso, asigna a ADMIN y ENCARGADO en rol_permiso y revierte limpio en down	down(db) deja 0 filas; up(db) inserta idempotentemente para ADMIN y ENCARGADO; 3/3 tests unitarios pasan	APROBADO	05/12/2026 21:23	—	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-02	Acceso autorizado al listado, detalle y resumen para usuario con rol Administrador	Seguridad / RBAC	API Live	Crítica	Usuario admin@valdivia.cl autenticado vía /api/seguridad/login	GET /api/eventos-atp y GET /api/eventos-atp/7a620000-...0001/resumen [Header: Bearer <TOKEN_ADM>]	HTTP 200 OK por bypass de rol Administrador	HTTP 200 OK en listado (total: 4) y resumen (total: 14)	APROBADO	05/12/2026 21:22	—	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-03	Acceso autorizado al listado, detalle y resumen para Encargado con permiso eventos_atp:leer	Seguridad / RBAC	API Live	Crítica	Usuario encargado@valdivia.cl con eventos_atp:leer asignado tras migración 076	GET /api/eventos-atp, /api/eventos-atp/7a620000-...0001 y /api/eventos-atp/7a620000-...0001/resumen	HTTP 200 OK en los tres endpoints de consulta	HTTP 200 OK en listado, detalle (totalVinculados: 14) y resumen (contadores.total: 14)	APROBADO	05/12/2026 21:22	—	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-04	Denegación HTTP 403 Forbidden para usuario autenticado sin permiso eventos_atp:leer ni rol Administrador	Seguridad / RBAC	API Live / Service	Crítica	Usuario callcenter@valdivia.cl (CALL_CENTER) autenticado con JWT válido	GET /api/eventos-atp, /{id} y /{id}/resumen [Header: Bearer <TOKEN_CC>]	HTTP 403 Forbidden con mensaje citando eventos_atp:leer	HTTP 403 en los 3 endpoints: "Acceso denegado. Se requiere el permiso 'eventos_atp:leer' o el rol Administrador para consultar Eventos ATP."	APROBADO	05/12/2026 21:22	—	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-05	Rechazo HTTP 401 Unauthorized sin cabecera Bearer, con esquema Basic o con token JWT inválido	Seguridad / Auth	API Live / Route	Crítica	Endpoints GET /api/eventos-atp y GET /api/eventos-atp/{id}/resumen activos	Sin Authorization, Authorization: Basic abc y Authorization: Bearer invalid.jwt	HTTP 401 Unauthorized en todos los escenarios sin invocar servicio ni BD	HTTP 401 (Se requiere cabecera..., Formato de autorización no válido..., Token de sesión inválido o expirado.)	APROBADO	05/12/2026 21:23	—	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-06	Listado vacío sin coincidencias responde HTTP 200 OK con data vacío y total 0 (nunca 404)	Funcional / Contrato CA-6	API Live / Vitest	Crítica	Usuario Encargado autenticado	GET /api/eventos-atp?busqueda=INEXISTENTE_XYZ_999 y ?fechaDesde=2025-01-01&fechaHasta=2025-01-31	HTTP 200 OK con data: [], total: 0, totalPages: 0 y meta.total: 0	HTTP 200 OK con data: [], total: 0, totalPages: 0, meta: {"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false}	APROBADO	05/12/2026 21:22	—	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-07	Filtrado por estado (ACTIVO, FINALIZADO, CANCELADO, TODOS) y rechazo 400 ante valor fuera de enum	Funcional / Filtro CA-3	API Live / Route	Alta	4 Eventos ATP en sgrai_qa_h62 (2 ACTIVO, 1 FINALIZADO, 1 CANCELADO)	GET /api/eventos-atp?estado=ACTIVO, FINALIZADO, CANCELADO, TODOS y DESCONOCIDO	ACTIVO retorna 2, FINALIZADO 1, CANCELADO 1, TODOS 4; DESCONOCIDO retorna 400	Coincidencias exactas por estado (2, 1, 1, 4) y HTTP 400 en estado=DESCONOCIDO	APROBADO	05/12/2026 21:22	—	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-08	Filtrado por tipoAmenaza homologado y rechazo 400 ante valor fuera de catálogo	Funcional / Filtro CA-3	API Live / Schema	Alta	Evento ATP-2026-9001 (METEOROLOGICA) y otros tipos en BD	GET /api/eventos-atp?tipoAmenaza=METEOROLOGICA y ?tipoAmenaza=VOLCANICA	METEOROLOGICA retorna 1 evento; VOLCANICA retorna HTTP 400 Bad Request	METEOROLOGICA retorna ATP-2026-9001 (total: 1); VOLCANICA retorna HTTP 400 con detalle Zod	APROBADO	05/12/2026 21:22	—	test(api): cubrir filtros, resumen y permiso H62
CP-H62-API-09	Filtrado por delegacionId territorial y rechazo 400 ante UUID inválido	Funcional / Filtro	API Live / Repository	Media	ATP-2026-9001 y ATP-2026-9004 en DEL_NORTE; ATP-2026-9002 en DEL_COSTA	GET /api/eventos-atp?delegacionId=30000000-...0001, ...0003 y delegacionId=invalido	DEL_NORTE retorna 2, DEL_COSTA retorna 1 y invalido retorna HTTP 400	DEL_NORTE retorna [9001, 9004], DEL_COSTA retorna [9002], invalido retorna HTTP 400	APROBADO	05/12/2026 21:22	—	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-10	Filtrado por superposición de vigencia con fechas calendario válidas y rechazo 400 en rango invertido	Funcional / Filtro CA-3	API Live / Repository	Alta	ATP-2026-9003 (2026-05-01..2026-05-10) y ATP-2026-9004 (2026-05-01..2026-05-31) en BD	?fechaDesde=2026-05-01&fechaHasta=2026-05-31, ?fechaDesde=2026-05-05&fechaHasta=2026-05-06 y ?fechaDesde=2026-06-01&fechaHasta=2026-05-01	Ambos rangos de mayo incluyen los 2 eventos por intersección; rango invertido responde HTTP 400	Mayo completo y subrango [05-05, 05-06] retornan [9004, 9003]; invertido retorna HTTP 400	APROBADO	05/12/2026 21:22	—	test(api): cubrir filtros, resumen y permiso H62
CP-H62-API-11	Búsqueda textual insensible a mayúsculas por código o nombre y escape literal de comodines % y _	Funcional / Seguridad SQL	API Live / Repository	Alta	ATP-2026-9003 con nombre Marejada 100% Costera_Sur y ATP-2026-9004 en BD	?busqueda=atp-2026-9004, ?busqueda=100%25, ?busqueda=_Sur, ?busqueda=%25 y ?busqueda=_	Coincidencia case-insensitive en código/nombre; % y _ tratados como literales sin retornar todos los registros	Cada búsqueda retorna exclusivamente el evento coincidente (total: 1), nunca los 4 registros	APROBADO	05/12/2026 21:22	—	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-12	Paginación estándar H34 (meta, total, totalPages, hasNext, hasPrev) y validación de límites (page=0, limit=101, limit=-5)	Funcional / Contrato CA-1	API Live / Route	Crítica	4 Eventos ATP en sgrai_qa_h62	?page=1&limit=2, ?page=2&limit=2, ?page=999&limit=2, ?page=0, ?limit=101, ?limit=-5	Páginas con 2 ítems y metadatos coherentes (total: 4, totalPages: 2); page=999 vacío; inválidos 400	p1 (hasNext: true, hasPrev: false), p2 (hasNext: false, hasPrev: true), p999 (data: []) y 400 en cotas inválidas	APROBADO	05/12/2026 21:22	—	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-13	Resumen técnico GET /api/eventos-atp/{id}/resumen con contadores agregados por tipo de entidad	Funcional / Resumen CA-4	API Live / Service	Crítica	ATP-2026-9001 vinculado a 8 incidentes, 3 prevenciones activas, 2 recuperaciones activas y 1 asistencia social activa	GET /api/eventos-atp/7a620000-0000-4000-8000-000000000001/resumen [Header: Bearer <TOKEN_ENC>]	HTTP 200 OK con contadores: { incidentes: 8, eventosPrevencion: 3, recuperaciones: 2, eventosAsistenciaSocial: 1, total: 14 }	HTTP 200 OK devolviendo datos del evento, delegaciones y contadores exactos (8, 3, 2, 1, total: 14)	APROBADO	05/12/2026 21:22	—	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-14	Resumen técnico de Evento ATP sin entidades vinculadas retorna todos los contadores y total en 0	Funcional / Borde	API Live / Repository	Alta	ATP-2026-9002 (FINALIZADO) sin entidades vinculadas	GET /api/eventos-atp/7a620000-0000-4000-8000-000000000002/resumen [Header: Bearer <TOKEN_ENC>]	HTTP 200 OK con todos los contadores en 0 y total: 0	HTTP 200 OK con { incidentes: 0, eventosPrevencion: 0, recuperaciones: 0, eventosAsistenciaSocial: 0, total: 0 }	APROBADO	05/12/2026 21:22	—	test(api): cubrir filtros, resumen y permiso H62
CP-H62-API-15	Exclusión de bajas lógicas (activo = false y eliminado_en IS NOT NULL) en contadores de listado y resumen	Integridad de Datos	API Live / Repository	Crítica	ATP-2026-9001 con 1 prevención activo=false, 1 prevención eliminado_en!=null, 1 recuperación eliminado_en!=null y 1 social eliminado_en!=null adicionales	GET /api/eventos-atp (totalVinculados) y GET /api/eventos-atp/7a620000-...0001/resumen	Excluir registros inactivos o con baja lógica reportando totalVinculados: 14 y contadores.total: 14	Listado reporta totalVinculados: 14 y resumen reporta {8, 3, 2, 1, total: 14} excluyendo las 4 bajas lógicas	APROBADO	05/12/2026 21:22	—	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-16	Rechazo HTTP 404 ante UUID inexistente y HTTP 400 ante identificador no UUID en resumen	Manejo de Errores	API Live / Route	Alta	Servidor en :3098 y JWT de Encargado válido	GET /api/eventos-atp/50000000-0000-4000-8000-999999999999/resumen y .../no-uuid/resumen	HTTP 404 Not Found para UUID inexistente y HTTP 400 Bad Request para no-uuid	HTTP 404 (El Evento ATP '...9999' no existe en el sistema.) y HTTP 400 (...no es un UUID válido.)	APROBADO	05/12/2026 21:22	—	test(api): cubrir filtros, resumen y permiso H62
CP-H62-API-17	Agregación sin patrón N+1 en contarVinculosPorEventoAtp y contarEntidadesEventoAtp	Rendimiento	Repository / Unit	Alta	Suite evento-atp.repository.test.ts y evento-atp.service.test.ts	contarVinculosPorEventoAtp(["atp-a", "atp-b"]), contarVinculosPorEventoAtp([]) y contarEntidadesEventoAtp("atp-a")	4 consultas GROUP BY fijas independiente del número de eventos; 0 consultas con []; 4 consultas fijas en resumen	Verificado: db.selectFrom llamado 4 veces fijas en ambos conteos y 0 veces ante arreglo vacío	APROBADO	05/12/2026 21:23	—	test(api): cubrir filtros, resumen y permiso H62
CP-H62-API-18	Siembra idempotente de Eventos ATP presente/pasado (seed:eventos-atp) y exposición base en GET /openapi.json	Datos Semilla / OpenAPI	Seed / OpenAPI	Media	BD sgrai_qa_h62 migrada hasta 076 y servidor en :3001	npm run db:seed y consulta a GET /openapi.json en paths['/api/eventos-atp'] y paths['/api/eventos-atp/{id}/resumen']	Siembra ATP-2026-9001 (ACTIVO) y ATP-2026-9002 (FINALIZADO) con delegaciones; OpenAPI expone ambas rutas con BearerAuth	Seed ejecutado con éxito (2 eventos y delegaciones); OpenAPI expone get en /api/eventos-atp y /{id}/resumen con BearerAuth	APROBADO	05/12/2026 21:21	—	feat(api): sembrar Eventos ATP presente y pasado
CP-H62-API-19	Validación estática (tsc, ESLint), compilación productiva Next.js y batería completa Vitest	Regresión / CI	Suite Completa	Crítica	Repositorio en rama feature/h62-listado-eventos-atp	npx next typegen && npx tsc --noEmit && npm run lint && npm run build && npm test	0 errores TS/ESLint, build limpio y 100% de pruebas pasando sin regresiones	tsc 0 errores, lint 0 errores, build exitoso, Vitest 128/128 archivos y 1297/1297 tests en verde	APROBADO	05/12/2026 21:21	—	test(api): cubrir filtros, resumen y permiso H62
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables

### 5.1 Verificación Estática, Compilación y Suites Automatizadas (Vitest)

```bash
# 1. Regeneración de tipos de ruta Next.js, chequeo TypeScript y análisis ESLint
npx next typegen && npx tsc --noEmit && npm run lint
# Salida observada:
# ✓ Types generated successfully
# (0 errores tsc, 0 errores ESLint, código de salida 0)

# 2. Compilación de producción Next.js
npm run build
# Salida observada:
# ✓ Compiled successfully in 2.5s
# ✓ Finished TypeScript in 12.6s
# ✓ Generating static pages using 15 workers (30/30) in 203ms

# 3. Ejecución filtrada por H62 en Vitest
npm test -- -t "H62"
# Salida observada:
# ✓ src/lib/db/migrations/__tests__/076_evento_atp_lectura.test.ts (3 tests) 9ms
# ✓ src/modules/eventos-atp/__tests__/evento-atp.schema.test.ts (17 tests | 13 skipped) 12ms
# ✓ src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts (16 tests | 13 skipped) 14ms
# ✓ src/app/api/eventos-atp/[id]/resumen/__tests__/route.test.ts (4 tests)
# Test Files  4 passed | 124 skipped (128)
#      Tests  14 passed | 1283 skipped (1297)

# 4. Ejecución focalizada del módulo Eventos ATP, Migración 076 y OpenAPI
npx vitest run \
  src/app/api/eventos-atp/__tests__/route.test.ts \
  "src/app/api/eventos-atp/[id]/__tests__/route.test.ts" \
  "src/app/api/eventos-atp/[id]/resumen/__tests__/route.test.ts" \
  "src/app/api/eventos-atp/[id]/vinculos/__tests__/route.test.ts" \
  src/modules/eventos-atp/__tests__/evento-atp.schema.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts \
  src/modules/eventos-atp/__tests__/vinculacion.service.test.ts \
  src/lib/db/migrations/__tests__/076_evento_atp_lectura.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
# Salida observada:
# Test Files  10 passed (10)
#      Tests  94 passed (94)

# 5. Suite completa del repositorio
npm test
# Salida observada:
# Test Files  128 passed (128)
#      Tests  1297 passed (1297)
```

### 5.2 Verificación de Integración Git, Migración `076`, Seeds y Permisos en PostgreSQL 16

```bash
# 1. Verificación de estado frente a origin/develop (BUG-H62-API-01)
git merge-tree --write-tree origin/develop HEAD
# Salida observada: 11f625c7b92a938e69890ef4185921492bfafc77 (código 0)
git ls-tree --name-only origin/develop src/lib/db/migrations/ | tail -n 5
# Salida observada:
# src/lib/db/migrations/075_evento_atp_vinculacion.ts
# src/lib/db/migrations/081_evento_prevencion_edicion_auditoria.ts
# src/lib/db/migrations/083_evento_asistencia_social_detalles_evaluacion.ts
# src/lib/db/migrations/084_evento_asistencia_social_incidente_unicidad.ts

# 2. Creación de base limpia aislada, migraciones y semillas
docker exec grupo1_postgres psql -U sgrai -d postgres -c "CREATE DATABASE sgrai_qa_h62 TEMPLATE template_postgis;"
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h62" npm run db:migrate
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h62" npm run db:seed

# 3. Verificación SQL de rol_permiso (CP-H62-API-01 / BUG-H62-API-03)
docker exec grupo1_postgres psql -U sgrai -d sgrai_qa_h62 -c "
  SELECT r.codigo AS rol, p.codigo AS permiso
  FROM rol_permiso rp
  JOIN rol r ON r.id = rp.rol_id
  JOIN permiso p ON p.id = rp.permiso_id
  WHERE p.codigo LIKE 'eventos_atp%'
  ORDER BY p.codigo, r.codigo;"
```

**Salida SQL Observada:**
```text
    rol    |       permiso
-----------+----------------------
 ADMIN     | eventos_atp:crear
 ADMIN     | eventos_atp:leer
 ENCARGADO | eventos_atp:leer
 ADMIN     | eventos_atp:vincular
 ENCARGADO | eventos_atp:vincular
(5 rows)
```

### 5.3 Pruebas HTTP Replicables mediante `cURL` (Servidor en `http://localhost:3098`)

#### Obtención de Tokens de Sesión
```bash
TOKEN_ADMIN=$(curl -s -X POST http://localhost:3098/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"admin@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token ?? d.data?.token ?? "")')

TOKEN_ENC=$(curl -s -X POST http://localhost:3098/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token ?? d.data?.token ?? "")')

TOKEN_SUP=$(curl -s -X POST http://localhost:3098/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token ?? d.data?.token ?? "")')

TOKEN_CC=$(curl -s -X POST http://localhost:3098/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token ?? d.data?.token ?? "")')
```

#### Caso A: Resumen con Contadores Agregados y Exclusión de Bajas Lógicas (`CP-H62-API-13`, `CP-H62-API-15`)
```bash
curl -s -i "http://localhost:3098/api/eventos-atp/7a620000-0000-4000-8000-000000000001/resumen" \
  -H "Authorization: Bearer $TOKEN_ENC"
```
**Respuesta HTTP/JSON Obtenida:**
```http
HTTP/1.1 200 OK
content-type: application/json

{
  "message": "Resumen de Evento ATP obtenido exitosamente.",
  "data": {
    "id": "7a620000-0000-4000-8000-000000000001",
    "codigo": "ATP-2026-9001",
    "nombre": "Sistema Frontal Vigente — Seed H62",
    "descripcion": "Evento ATP de prueba vigente para validar el listado, los filtros y el resumen del catálogo administrativo.",
    "tipoAmenaza": "METEOROLOGICA",
    "nivelAlerta": "AMARILLA",
    "fechaInicio": "2026-12-04T00:21:21.380Z",
    "fechaTermino": "2026-12-13T00:21:21.380Z",
    "estado": "ACTIVO",
    "delegaciones": [
      {
        "id": "30000000-0000-4000-8000-000000000001",
        "codigo": "DEL_NORTE",
        "nombre": "Delegación Municipal Norte"
      },
      {
        "id": "30000000-0000-4000-8000-000000000002",
        "codigo": "DEL_SUR",
        "nombre": "Delegación Municipal Sur"
      }
    ],
    "creadoPorId": "00000000-0000-4000-8000-000000000001",
    "creadoEn": "2026-12-06T00:21:21.381Z",
    "actualizadoEn": "2026-12-06T00:21:21.381Z",
    "contadores": {
      "incidentes": 8,
      "eventosPrevencion": 3,
      "recuperaciones": 2,
      "eventosAsistenciaSocial": 1,
      "total": 14
    }
  }
}
```

#### Caso B: Listado Vacío (`200 OK`) y Paginación H34 (`CP-H62-API-06`, `CP-H62-API-12`)
```bash
curl -s -i "http://localhost:3098/api/eventos-atp?busqueda=INEXISTENTE_XYZ_999" \
  -H "Authorization: Bearer $TOKEN_ENC"

curl -s -i "http://localhost:3098/api/eventos-atp?page=2&limit=2" \
  -H "Authorization: Bearer $TOKEN_ENC"
```
**Respuestas HTTP/JSON Obtenidas:**
```json
{
  "message": "Listado de Eventos ATP obtenido exitosamente.",
  "data": [],
  "meta": { "total": 0, "page": 1, "limit": 20, "totalPages": 0, "hasNext": false, "hasPrev": false },
  "total": 0,
  "totalPages": 0
}
```
*(Página 2 con `limit=2`: `HTTP 200 OK`, retornando `ATP-2026-9004` y `ATP-2026-9003` con `"meta": {"total":4,"page":2,"limit":2,"totalPages":2,"hasNext":false,"hasPrev":true}`, `"total": 4`, `"totalPages": 2`.)*

#### Caso C: Reproducción de Defectos Abiertos (`BUG-H62-API-02`, `BUG-H62-API-03`, `BUG-H62-API-04`)
```bash
# 1. Texto arbitrario y fecha calendario inexistente aceptados con HTTP 200 (BUG-H62-API-02)
curl -s -i "http://localhost:3098/api/eventos-atp?fechaDesde=abc%201" -H "Authorization: Bearer $TOKEN_ENC"
curl -s -i "http://localhost:3098/api/eventos-atp?fechaDesde=2026-02-30" -H "Authorization: Bearer $TOKEN_ENC"

# 2. Rango válido dentro del mismo día rechazado con HTTP 400 (BUG-H62-API-02)
curl -s -i "http://localhost:3098/api/eventos-atp?fechaDesde=2026-05-01T12:00:00Z&fechaHasta=2026-05-01" \
  -H "Authorization: Bearer $TOKEN_ENC"

# 3. Regresión RBAC sobre SUPERVISOR (BUG-H62-API-03)
curl -s -i "http://localhost:3098/api/eventos-atp" -H "Authorization: Bearer $TOKEN_SUP"

# 4. Filtros vacíos en querystring rechazados con HTTP 400 (BUG-H62-API-04)
curl -s -i "http://localhost:3098/api/eventos-atp?estado=&tipoAmenaza=&delegacionId=" \
  -H "Authorization: Bearer $TOKEN_ENC"
```
**Respuestas HTTP/JSON Obtenidas:**
* `?fechaDesde=abc%201` y `?fechaDesde=2026-02-30`: `HTTP/1.1 200 OK` devolviendo `total: 4`.
* `?fechaDesde=2026-05-01T12:00:00Z&fechaHasta=2026-05-01`: `HTTP/1.1 400 Bad Request` -> `{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"fechaDesde","mensaje":"fechaDesde debe ser menor o igual a fechaHasta."}]}`.
* `GET /api/eventos-atp` con `TOKEN_SUP`: `HTTP/1.1 403 Forbidden` -> `{"message":"Acceso denegado. Se requiere el permiso 'eventos_atp:leer' o el rol Administrador para consultar Eventos ATP."}`.
* `?estado=&tipoAmenaza=&delegacionId=`: `HTTP/1.1 400 Bad Request` con errores de validación sobre `estado`, `tipoAmenaza` y `delegacionId`.

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (Alcance Backend API)

| Criterio de Aceptación (CA) | Cobertura en `sgrai-api` | Casos / Defectos Asociados | Estado QA |
|---|---|---|:---:|
| **CA-1:** Tabla de listado en `/gestion/admin/eventos-atp` bajo estándar de contratos H34 (`page`, `limit`, `total`, `totalPages`) | El contrato visual corresponde a `sgrai-web`; `GET /api/eventos-atp` provee `data`, `meta`, `total` y `totalPages` bajo estándar H34 | `CP-H62-API-12`, `CP-H62-API-18`, `BUG-H62-API-05` | **Aplica a `sgrai-web` (Contrato API Cubierto con Observación)** |
| **CA-2:** La tabla muestra Código, Nombre, Tipo de amenaza, Nivel de alerta, Fechas inicio/término, Estado y Delegaciones afectadas | `EventoAtpResumenSchema` expone `codigo`, `nombre`, `tipoAmenaza`, `nivelAlerta`, `fechaInicio`, `fechaTermino`, `estado`, `delegaciones` y `totalVinculados` | `CP-H62-API-02`, `CP-H62-API-03`, `CP-H62-API-09` | **Aplica a `sgrai-web` (Contrato API Cumplido)** |
| **CA-3:** Filtros por estado (`ACTIVO`, `FINALIZADO` o `TODOS`), tipo de amenaza, rango de fechas y buscador textual por código o nombre | Filtros operativos en `GET /api/eventos-atp`; presenta defectos en validación estricta de fechas y querystrings vacíos | `CP-H62-API-07` a `11`, `BUG-H62-API-02`, `BUG-H62-API-04` | **PARCIAL (Defectos Abiertos)** |
| **CA-4:** Drawer lateral de resumen con información del evento y contadores de incidentes, eventos de prevención, recuperaciones y asistencias sociales | El componente visual corresponde a `sgrai-web`; `GET /api/eventos-atp/{id}/resumen` entrega los datos del evento y `contadores` agregados sin N+1 excluyendo bajas lógicas | `CP-H62-API-13` a `17`, `BUG-H62-API-05` | **Aplica a `sgrai-web` (Contrato API Cumplido con Observación Doc/Test)** |
| **CA-5:** Desplegar componente institucional `EmptyState` cuando no existan eventos coincidentes | Comportamiento visual de `sgrai-web` respaldado por respuesta `200 OK` vacía de la API | `CP-H62-API-06` | **Aplica a `sgrai-web`** |
| **CA-6:** `GET /api/eventos-atp` responde `200 OK` con `data: []` y `total: 0` cuando no hay registros (nunca `404`) | Verificado en rutas, servicios y pruebas HTTP en vivo ante filtros sin coincidencia y páginas vacías | `CP-H62-API-06`, `CP-H62-API-12` | **CUMPLIDO EN API** |
| **CA-7:** Acceso restringido a usuarios con permiso RBAC `eventos_atp:leer` o rol Administrador | Migración crea `eventos_atp:leer` para `ADMIN` y `ENCARGADO` y valida RBAC en los endpoints, pero omite `SUPERVISOR` causando regresión respecto a HU-60 y `043`/`046` | `CP-H62-API-01` a `05`, `BUG-H62-API-03`, `BUG-H62-API-01` | **PARCIAL (Regresión RBAC en `076`/HU-60)** |

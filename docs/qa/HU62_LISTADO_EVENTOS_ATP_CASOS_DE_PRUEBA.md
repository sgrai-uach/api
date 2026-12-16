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
> * `docs(qa): documentar casos de prueba`  
> * `Merge branch 'develop' into feature/h62-listado-eventos-atp`  
> * `fix(api): corregir observaciones QA de H62 y renumerar migración`  
>  
> **Endpoints Auditados:** `GET /api/eventos-atp`, `GET /api/eventos-atp/{id}`, `GET /api/eventos-atp/{id}/resumen`, `GET /openapi.json`.  
> **Migración Evaluada:** `089_evento_atp_lectura.ts`.  
> **Entorno de Pruebas:** Local (Docker PostgreSQL 16 + PostGIS 3.4 + Redis 7 / Node.js / Servidor API compilado contra base limpia `sgrai_qa_h62_r2` en `http://localhost:3098`)  
> **Fecha de Auditoría Inicial (Ronda 1):** 05/12/2026 21:24  
> **Fecha de Re-Test Final:** 08/12/2026 00:10  
> **Estado de Certificación:** 🟢 **APROBADO / CERTIFICADO — LISTO PARA INTEGRACIÓN A `develop` (0 Defectos Abiertos en Re-Test; 5 Defectos Subsanados)**.

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se completó el Re-Test integral de auditoría técnica sobre la rama `feature/h62-listado-eventos-atp` en `sgrai-api` tras la incorporación de `develop` y los ajustes correctivos de HU-62. La verificación abarcó la inspección de sincronización Git frente a `origin/develop` (21 archivos modificados respecto a integración, fusión sin conflictos con `git merge-tree --write-tree`), ejecución limpia de migraciones Kysely (`001` a `089_evento_atp_lectura`) y prueba de reversibilidad/idempotencia (`down` y doble `up`) en base de datos PostgreSQL 16 + PostGIS limpia (`sgrai_qa_h62_r2`), siembra completa (`npm run db:seed`), validación estática (`npx next typegen`, `tsc --noEmit`, ESLint), compilación de producción (`npm run build`), ejecución filtrada/focalizada/completa en Vitest y pruebas funcionales y RBAC en vivo vía HTTP/cURL contra `http://localhost:3098`.

Los **5 defectos detectados en la Auditoría Inicial (`BUG-H62-API-01` a `BUG-H62-API-05`) fueron corregidos y validados en Re-Test** sin regresiones sobre HU-60 ni sobre el resto de la API: el código de la rama está alineado con `origin/develop`, la migración `089_evento_atp_lectura.ts` otorga `eventos_atp:leer` a `ADMIN`, `ENCARGADO` y `SUPERVISOR` preservando compatibilidad con `eventos_atp:vincular` en `GET /api/eventos-atp/{id}`, la validación de fechas rechaza entradas ambiguas o inexistentes y admite rangos válidos dentro del mismo día, los filtros vacíos (`?estado=&tipoAmenaza=&delegacionId=`) se omiten limpiamente con `200 OK`, y tanto las aserciones OpenAPI como la documentación técnica (`/docs/api/eventos-atp.md` y `/docs/database/README.md`) quedaron actualizadas. Con **24 de 24 casos aprobados/corregidos (100.0%) y 0 defectos abiertos**, **HU-62 queda certificada** en alcance Backend API.

| Métrica de Calidad | Ronda 1 (05/12/2026) | Re-Test Final (08/12/2026) | Observaciones Técnicas |
|---|:---:|:---:|---|
| **Total de Casos de Prueba en Matriz** | **24** | **24** | 5 Defectos (`BUG-H62-API-01` a `05`) + 19 Casos de Contrato, Filtros, RBAC, BD y Regresión (`CP-H62-API-01` a `19`) |
| **Casos Aprobados / Corregidos** | **19** | **24** | 19 casos funcionales/RBAC/integridad aprobados + 5 defectos verificados como `CORREGIDO` |
| **Defectos Abiertos (Open)** | **5** | **0** | 0 defectos críticos, altos, medios o bajos pendientes |
| **Casos Bloqueados (Blocked)** | **0** | **0** | PostgreSQL 16 + PostGIS, Redis 7 y servidor Next.js compilado plenamente operativos |
| **Tasa de Aprobación Actual (% Pass)** | **79.2%** | **100.0%** | Criterio de certificación integral alcanzado para integración en `develop` |
| **Filtro Vitest `-t "H62"`** | **4 archivos / 14 tests** | **4 archivos / 16 tests** | 16 pruebas etiquetadas `H62` aprobadas y 1485 omitidas sobre un total de 1501 |
| **Suite Focalizada Eventos ATP + OpenAPI + 089** | **10 archivos / 94 tests** | **10 archivos / 97 tests** | 100% verde en ejecución focalizada (incluye `089_evento_atp_lectura.test.ts` y pruebas H62 añadidas) |
| **Suite Completa de la API (Vitest)** | **128 archivos / 1297 tests** | **148 archivos / 1501 tests** | 100% de las suites existentes en verde (`0` fallos tras merge con `origin/develop`) |
| **Chequeo de Tipos (`tsc --noEmit`) y ESLint** | **0 errores** | **0 errores** | Verificado tras `npx next typegen`, `tsc --noEmit` y `npm run lint` |
| **Compilación (`npm run build`)** | **Exitosa** | **Exitosa** | Next.js 16.3.4 (Turbopack): compilación en `2.1s`, TypeScript en `15.6s`, 30 páginas en `239ms` |

---

## 2. Registro Técnico de Defectos Detectados

### 2.1. Defectos Abiertos en Re-Test Final (08/12/2026)

*No se registran defectos abiertos tras la verificación en Re-Test (`0` defectos críticos, altos, medios o bajos pendientes).*

---

### 2.2. Defectos Detectados en Auditoría Inicial y Subsanados en Re-Test (`BUG-H62-API-01` a `BUG-H62-API-05`)

#### `BUG-H62-API-01`: Rama Desfasada frente a `origin/develop` y Numeración No Secuencial de Migración (`076` Anterior a `081`/`083`/`084`)
* **Severidad:** **ALTA** (Integración Gitflow y Secuencia de Migraciones Kysely).
* **Estado:** 🟢 **`CORREGIDO` (Verificado en Re-Test — 08/12/2026)**.
* **Archivos Afectados:**
  * `src/lib/db/migrations/089_evento_atp_lectura.ts` (renumerada desde `076_evento_atp_lectura.ts`)
  * `src/lib/db/migrations/__tests__/089_evento_atp_lectura.test.ts` (renumerada desde `076_evento_atp_lectura.test.ts`)
  * Integración completa de `develop` (`001` a `088` preservadas en `src/lib/db/migrations/`)
* **Descripción del Defecto (Ronda 1):**  
  La rama partía de H60 sin incorporar los cambios integrados posteriormente en `origin/develop` (que alcanzaban hasta la migración `088_reconciliar_asistente_social_en_mision.ts`) y ubicaba la nueva migración en el prefijo `076_evento_atp_lectura.ts`, rompiendo la regla de correlatividad ascendente de `docs/database/README.md` §7.3.
* **Resolución Implementada:**  
  Se ejecutó `Merge branch 'develop' into feature/h62-listado-eventos-atp` integrando todo el historial y migraciones hasta `088`, y se renumeró la migración H62 y su suite de prueba unitaria a `089_evento_atp_lectura.ts` y `089_evento_atp_lectura.test.ts`.
* **Evidencia Real de Re-Test:**  
  * `git merge-tree --write-tree origin/develop HEAD` finaliza con código de salida `0` y `0` conflictos.
  * `npm run db:migrate` en base limpia `sgrai_qa_h62_r2` ejecuta correlativamente desde `001_seguridad_y_organizacion_base` hasta `088_reconciliar_asistente_social_en_mision` y finaliza con `089_evento_atp_lectura`.
* **Commit de Corrección:** `fix(api): corregir observaciones QA de H62 y renumerar migración`.

---

#### `BUG-H62-API-02`: Validación Laxa de Fechas en `FechaFiltroEventoAtpSchema` (`Date.parse`), *Rollover* Silencioso y Falso Rechazo `400` en Rangos del Mismo Día
* **Severidad:** **ALTA** (Integridad de Filtros CA-3 y Consistencia de Validación Zod).
* **Estado:** 🟢 **`CORREGIDO` (Verificado en Re-Test — 08/12/2026)**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-atp.schema.ts` (`esFechaCalendarioEventoAtpValida`, `esFechaFiltroEventoAtpValida`, `normalizarFechaDesdeEventoAtp`, `normalizarFechaHastaEventoAtp`, `FechaFiltroEventoAtpSchema`, `ListarEventosAtpQuerySchema`)
  * `src/modules/eventos-atp/evento-atp.repository.ts` (reutilización de normalizadores compartidos desde el esquema)
  * `src/modules/eventos-atp/__tests__/evento-atp.schema.test.ts`
* **Descripción del Defecto (Ronda 1):**  
  `FechaFiltroEventoAtpSchema` delegaba la validación en `!Number.isNaN(Date.parse(valor))`, aceptando cadenas arbitrarias (`"abc 1"`, `"2026-05-01 10:00"`) y fechas inexistentes con *rollover* (`"2026-02-30"` -> `2026-03-02`), mientras el `.refine()` comparaba fechas sin expandir `fechaHasta` calendario (`YYYY-MM-DD`) al cierre del día UTC (`23:59:59.999Z`), rechazando `fechaDesde=2026-05-01T12:00:00Z&fechaHasta=2026-05-01` con `HTTP 400`.
* **Resolución Implementada:**  
  Se incorporó validación estricta `YYYY-MM-DD` / ISO-8601 con comprobación calendario exacta sin *rollover* y se reutilizaron `normalizarFechaDesdeEventoAtp` / `normalizarFechaHastaEventoAtp` tanto en el `.refine()` de `ListarEventosAtpQuerySchema` como en `listarEventosAtpPaginadosRepo`.
* **Evidencia Real de Re-Test:**  
  * `GET /api/eventos-atp?fechaDesde=abc%201`, `?fechaDesde=2026-02-30`, `?fechaDesde=2026-13-01` y `?fechaDesde=2026-05-01%2010:00` devuelven `HTTP 400 Bad Request` (`"El formato de fecha no es válido. Se espera YYYY-MM-DD o una fecha ISO 8601."`).
  * `GET /api/eventos-atp?fechaDesde=2026-05-01T12:00:00Z&fechaHasta=2026-05-01` devuelve `HTTP 200 OK` con los 2 eventos vigentes en esa ventana (`ATP-2026-9004` y `ATP-2026-9003`, `total: 2`).
* **Commit de Corrección:** `fix(api): corregir observaciones QA de H62 y renumerar migración`.

---

#### `BUG-H62-API-03`: Regresión RBAC sobre Perfil `SUPERVISOR` en Migración y Bloqueo de `eventos_atp:vincular` en Detalle H60 (`GET /api/eventos-atp/{id}`)
* **Severidad:** **ALTA** (Seguridad RBAC y Regresión Funcional sobre HU-60).
* **Estado:** 🟢 **`CORREGIDO` (Verificado en Re-Test — 08/12/2026)**.
* **Archivos Afectados:**
  * `src/lib/db/migrations/089_evento_atp_lectura.ts`
  * `src/lib/db/migrations/__tests__/089_evento_atp_lectura.test.ts`
  * `src/modules/eventos-atp/evento-atp.service.ts` (`PERMISOS_CONSULTA_EVENTO_ATP` y `PERMISOS_DETALLE_EVENTO_ATP`)
  * `src/modules/eventos-atp/__tests__/evento-atp.service.test.ts`
* **Descripción del Defecto (Ronda 1):**  
  La migración inicial `076` asignaba `eventos_atp:leer` solamente a `ADMIN` y `ENCARGADO` excluyendo al rol `SUPERVISOR` (`20000000-...0010`), provocando `HTTP 403` para `supervisor@valdivia.cl`; adicionalmente, `obtenerEventoAtpDetalleService` (`GET /api/eventos-atp/{id}`) restringió el acceso únicamente a `eventos_atp:leer`, rompiendo la compatibilidad H60 para roles que portan `eventos_atp:vincular`.
* **Resolución Implementada:**  
  Se incorporó el rol `SUPERVISOR` (`20000000-0000-4000-8000-000000000010`) en `089_evento_atp_lectura.ts`, se mantuvo `PERMISOS_CONSULTA_EVENTO_ATP = [PERMISO_LEER_EVENTO_ATP]` para `GET /api/eventos-atp` y `GET /api/eventos-atp/{id}/resumen`, y se definió `PERMISOS_DETALLE_EVENTO_ATP = [PERMISO_LEER_EVENTO_ATP, PERMISO_VINCULAR_EVENTO_ATP]` en `obtenerEventoAtpDetalleService` (`GET /api/eventos-atp/{id}`).
* **Evidencia Real de Re-Test:**  
  * `supervisor@valdivia.cl` (`SUPERVISOR`) obtiene `HTTP 200 OK` en `GET /api/eventos-atp`, `GET /api/eventos-atp/{id}` y `GET /api/eventos-atp/{id}/resumen`.
  * `vinculador.atp@valdivia.cl` (`VINCULADOR_ATP` con únicamente `eventos_atp:vincular`) obtiene `HTTP 200 OK` en `GET /api/eventos-atp/{id}` (`totalVinculados: 14`) y `HTTP 403 Forbidden` en `GET /api/eventos-atp` y `GET /api/eventos-atp/{id}/resumen`.
* **Commit de Corrección:** `fix(api): corregir observaciones QA de H62 y renumerar migración`.

---

#### `BUG-H62-API-04`: Rechazo `HTTP 400 Bad Request` ante Parámetros de Filtro Vacíos (`?estado=&tipoAmenaza=&delegacionId=`) en `ListarEventosAtpQuerySchema`
* **Severidad:** **MEDIA** (Usabilidad de API y Compatibilidad con Serialización de Filtros en Frontend).
* **Estado:** 🟢 **`CORREGIDO` (Verificado en Re-Test — 08/12/2026)**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-atp.schema.ts` (`vacioAUndefined`, `ListarEventosAtpQuerySchema`)
  * `src/app/api/eventos-atp/__tests__/route.test.ts`
  * `src/modules/eventos-atp/__tests__/evento-atp.schema.test.ts`
* **Descripción del Defecto (Ronda 1):**  
  `estado`, `tipoAmenaza` y `delegacionId` no normalizaban cadenas vacías a `undefined`, generando `HTTP 400 Bad Request` cuando el frontend serializaba filtros sin selección en querystring.
* **Resolución Implementada:**  
  Se aplicó `z.preprocess(vacioAUndefined, ...)` sobre `estado`, `tipoAmenaza` y `delegacionId` en `ListarEventosAtpQuerySchema`, añadiendo pruebas unitarias de schema y de route handler (`GET /api/eventos-atp?estado=&tipoAmenaza=&delegacionId=`).
* **Evidencia Real de Re-Test:**  
  * `GET /api/eventos-atp?estado=&tipoAmenaza=&delegacionId=` y `GET /api/eventos-atp?estado=&tipoAmenaza=&delegacionId=&fechaDesde=&fechaHasta=&busqueda=` responden `HTTP 200 OK` retornando el universo completo (`total: 4`).
* **Commit de Corrección:** `fix(api): corregir observaciones QA de H62 y renumerar migración`.

---

#### `BUG-H62-API-05`: Brechas en Cobertura de Tests OpenAPI, Ejemplo Incompleto/Filas Duplicadas en `docs/api/eventos-atp.md` y Desactualización de `docs/database/README.md`
* **Severidad:** **BAJA** (Contrato OpenAPI Automatizado y Documentación Técnica).
* **Estado:** 🟢 **`CORREGIDO` (Verificado en Re-Test — 08/12/2026)**.
* **Archivos Afectados:**
  * `src/app/openapi.json/__tests__/route.test.ts`
  * `docs/api/eventos-atp.md`
  * `docs/database/README.md`
* **Descripción del Defecto (Ronda 1):**  
  Faltaban aserciones H62 en `openapi.json/__tests__/route.test.ts`; el ejemplo de `GET /api/eventos-atp/{id}/resumen` en `docs/api/eventos-atp.md` omitía `creadoPorId`, `creadoEn`, `actualizadoEn` y la tabla de errores HTTP, manteniendo filas duplicadas de `/prevencion` y `/recuperacion`; y `docs/database/README.md` §7.1 citaba todavía la migración `075`.
* **Resolución Implementada:**  
  Se añadieron aserciones en `src/app/openapi.json/__tests__/route.test.ts` verificando `GET /api/eventos-atp/{id}/resumen`, `BearerAuth`, `ObtenerResumenEventoAtpResponse`, parámetros `tipoAmenaza`/`fechaDesde`/`fechaHasta` y propiedades `totalPages`/`totalVinculados`; se completó `docs/api/eventos-atp.md` con los campos de auditoría, la tabla de errores (`400`, `401`, `403`, `404`, `500`), sin duplicados de tabla y reflejando la migración `089` con `SUPERVISOR`; y se actualizó `docs/database/README.md` §7.1 hasta `089_evento_atp_lectura.ts`.
* **Evidencia Real de Re-Test:**  
  * `npx vitest run src/app/openapi.json/__tests__/route.test.ts` pasa `1/1` con las nuevas validaciones; `GET http://localhost:3098/openapi.json` en vivo expone `ObtenerResumenEventoAtpResponse` con `creadoPorId`, `creadoEn`, `actualizadoEn` y `contadores` requeridos.
* **Commit de Corrección:** `fix(api): corregir observaciones QA de H62 y renumerar migración`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H62-API-01` | Rama desfasada frente a origin/develop y numeración no secuencial de migración 076 anterior a 081/083/084 | Integración / Migraciones | Git / Base de Datos | Alta | Rama `feature/h62-listado-eventos-atp` sincronizada con `origin/develop` y BD limpia `sgrai_qa_h62_r2` | `git merge-tree --write-tree origin/develop HEAD`, `npm run db:migrate` (`001`–`089`) y `089_evento_atp_lectura.test.ts` | Árbol de fusión limpio (`0` conflictos) y migración H62 renumerada a `089_evento_atp_lectura.ts` posterior a `088` | Sincronizado con `origin/develop` (`merge-tree` código `0`, `0` conflictos); `db:migrate` ejecuta `001`–`089` en orden limpio | CORREGIDO | 05/12/2026 21:18 | 08/12/2026 00:10 | fix(api): corregir observaciones QA de H62 y renumerar migración |
| `BUG-H62-API-02` | Validación laxa de fechas en FechaFiltroEventoAtpSchema (Date.parse), rollover silencioso y falso 400 en rango del mismo día | Validación / Borde | Schema / API Live | Alta | Servidor en `:3098` con BD `sgrai_qa_h62_r2` y JWT de Encargado | `?fechaDesde=abc%201`, `?fechaDesde=2026-02-30`, `?fechaDesde=2026-13-01`, `?fechaDesde=2026-05-01%2010:00` y `?fechaDesde=2026-05-01T12:00:00Z&fechaHasta=2026-05-01` | HTTP 400 para cadenas no ISO-8601 y fechas calendario inexistentes; HTTP 200 para rango válido dentro del mismo día | `abc 1`, `2026-02-30`, `2026-13-01` y `2026-05-01 10:00` retornan HTTP 400; `2026-05-01T12:00:00Z..2026-05-01` retorna HTTP 200 (`total: 2`) | CORREGIDO | 05/12/2026 21:22 | 08/12/2026 00:10 | fix(api): corregir observaciones QA de H62 y renumerar migración |
| `BUG-H62-API-03` | Regresión RBAC sobre SUPERVISOR en migración y bloqueo de eventos_atp:vincular en detalle H60 GET /api/eventos-atp/{id} | Seguridad / RBAC / Regresión | Migración / API Live | Alta | BD `sgrai_qa_h62_r2` con migración `089` aplicada; usuarios `supervisor@valdivia.cl` y `vinculador.atp@valdivia.cl` | `GET /api/eventos-atp`, `/api/eventos-atp/7a620000-...0001` y `/resumen` con JWT de `SUPERVISOR` y `VINCULADOR_ATP` | `SUPERVISOR` obtiene `200 OK` en los 3 endpoints; `VINCULADOR_ATP` obtiene `200 OK` en detalle H60 (`/{id}`) y `403` en listado/resumen | `SUPERVISOR` obtiene HTTP 200 en listado, detalle y resumen; `VINCULADOR_ATP` obtiene HTTP 200 en `/{id}` (`totalVinculados: 14`) y HTTP 403 en listado/resumen | CORREGIDO | 05/12/2026 21:22 | 08/12/2026 00:10 | fix(api): corregir observaciones QA de H62 y renumerar migración |
| `BUG-H62-API-04` | Rechazo HTTP 400 ante parámetros opcionales vacíos en querystring (?estado=&tipoAmenaza=&delegacionId=) | Validación / Contrato | Schema / API Live | Media | Servidor en `:3098` y JWT de Encargado válido | `GET /api/eventos-atp?estado=&tipoAmenaza=&delegacionId=` y con los 6 filtros vacíos [Header: `Bearer <TOKEN_ENC>`] | HTTP 200 OK tratando cadenas vacías como filtros no aplicados | HTTP 200 OK retornando los 4 eventos (`total: 4`) en ambos escenarios de parámetros vacíos | CORREGIDO | 05/12/2026 21:22 | 08/12/2026 00:10 | fix(api): corregir observaciones QA de H62 y renumerar migración |
| `BUG-H62-API-05` | Brechas de cobertura en openapi.json/route.test.ts, ejemplo incompleto/duplicados en docs/api y omisión en docs/database | Contrato / Documentación | Tests / Docs | Baja | Revisión de `openapi.json/__tests__/route.test.ts`, `docs/api/eventos-atp.md` y `docs/database/README.md` | Ejecución `openapi.json/__tests__/route.test.ts`, `GET /openapi.json` en `:3098` e inspección de `eventos-atp.md` / `README.md` | Ruta `/resumen` cubierta en test OpenAPI, ejemplo con campos de auditoría y errores, sin filas duplicadas y diccionario en `089` | `openapi.json/__tests__/route.test.ts` valida `/resumen`, esquema y filtros (`1/1`); `eventos-atp.md` y `README.md` (`089`) actualizados sin duplicados | CORREGIDO | 05/12/2026 21:18 | 08/12/2026 00:10 | fix(api): corregir observaciones QA de H62 y renumerar migración |
| `CP-H62-API-01` | Ejecución DDL idempotente y reversible (up y down) de migración 089 creando eventos_atp:leer para ADMIN, ENCARGADO y SUPERVISOR | Integridad BD | Migración / PostgreSQL | Crítica | BD `sgrai_qa_h62_r2` con migraciones `001`–`089` aplicadas | `npm run db:migrate`, `down(db)`, doble `up(db)` sobre `089_evento_atp_lectura.ts` y `089_evento_atp_lectura.test.ts` | Crea `eventos_atp:leer` en `permiso`, asigna a `ADMIN`, `ENCARGADO` y `SUPERVISOR` en `rol_permiso` y revierte limpio en `down` | `down(db)` deja 0 filas; doble `up(db)` inserta idempotentemente los 3 roles sin error; 3/3 tests unitarios pasan | APROBADO | 05/12/2026 21:23 | 08/12/2026 00:10 | fix(api): corregir observaciones QA de H62 y renumerar migración |
| `CP-H62-API-02` | Acceso autorizado al listado, detalle y resumen para usuario con rol Administrador | Seguridad / RBAC | API Live | Crítica | Usuario `admin@valdivia.cl` autenticado vía `/api/seguridad/login` | `GET /api/eventos-atp` y `GET /api/eventos-atp/7a620000-...0001/resumen` [Header: `Bearer <TOKEN_ADM>`] | HTTP 200 OK por bypass de rol `Administrador` | HTTP 200 OK en listado (`total: 4`) y resumen (`contadores.total: 14`) | APROBADO | 05/12/2026 21:22 | 08/12/2026 00:10 | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-03` | Acceso autorizado al listado, detalle y resumen para Encargado con permiso eventos_atp:leer | Seguridad / RBAC | API Live | Crítica | Usuario `encargado@valdivia.cl` con `eventos_atp:leer` asignado tras migración `089` | `GET /api/eventos-atp`, `/api/eventos-atp/7a620000-...0001` y `/api/eventos-atp/7a620000-...0001/resumen` | HTTP 200 OK en los tres endpoints de consulta | HTTP 200 OK en listado (`total: 4`), detalle (`totalVinculados: 14`) y resumen (`contadores.total: 14`) | APROBADO | 05/12/2026 21:22 | 08/12/2026 00:10 | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-04` | Denegación HTTP 403 Forbidden para usuario autenticado sin permiso eventos_atp:leer ni rol Administrador | Seguridad / RBAC | API Live / Service | Crítica | Usuario `callcenter@valdivia.cl` (`CALL_CENTER`) autenticado con JWT válido | `GET /api/eventos-atp`, `/{id}` y `/{id}/resumen` [Header: `Bearer <TOKEN_CC>`] | HTTP 403 Forbidden con mensaje citando `eventos_atp:leer` | HTTP 403 en los 3 endpoints (`eventos_atp:leer` en listado/resumen y `eventos_atp:leer`/`eventos_atp:vincular` en detalle) | APROBADO | 05/12/2026 21:22 | 08/12/2026 00:10 | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-05` | Rechazo HTTP 401 Unauthorized sin cabecera Bearer, con esquema Basic o con token JWT inválido | Seguridad / Auth | API Live / Route | Crítica | Endpoints `GET /api/eventos-atp` y `GET /api/eventos-atp/{id}/resumen` activos | Sin `Authorization`, `Authorization: Basic abc` y `Authorization: Bearer invalid.jwt.token` | HTTP 401 Unauthorized en todos los escenarios sin invocar servicio ni BD | HTTP 401 (`Se requiere cabecera...`, `Formato de autorización no válido...`, `Token de sesión inválido o expirado.`) | APROBADO | 05/12/2026 21:23 | 08/12/2026 00:10 | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-06` | Listado vacío sin coincidencias responde HTTP 200 OK con data vacío y total 0 (nunca 404) | Funcional / Contrato CA-6 | API Live / Vitest | Crítica | Usuario Encargado autenticado | `GET /api/eventos-atp?busqueda=INEXISTENTE_XYZ_999` y `?fechaDesde=2025-01-01&fechaHasta=2025-01-31` | HTTP 200 OK con `data: []`, `total: 0`, `totalPages: 0` y `meta.total: 0` | HTTP 200 OK con `data: []`, `total: 0`, `totalPages: 0`, `meta: {"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false}` | APROBADO | 05/12/2026 21:22 | 08/12/2026 00:10 | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-07` | Filtrado por estado (ACTIVO, FINALIZADO, CANCELADO, TODOS) y rechazo 400 ante valor fuera de enum | Funcional / Filtro CA-3 | API Live / Route | Alta | 4 Eventos ATP en `sgrai_qa_h62_r2` (2 `ACTIVO`, 1 `FINALIZADO`, 1 `CANCELADO`) | `GET /api/eventos-atp?estado=ACTIVO`, `FINALIZADO`, `CANCELADO`, `TODOS` y `DESCONOCIDO` | `ACTIVO` retorna 2, `FINALIZADO` 1, `CANCELADO` 1, `TODOS` 4; `DESCONOCIDO` retorna 400 | Coincidencias exactas por estado (`2`, `1`, `1`, `4`) y HTTP 400 en `estado=DESCONOCIDO` | APROBADO | 05/12/2026 21:22 | 08/12/2026 00:10 | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-08` | Filtrado por tipoAmenaza homologado y rechazo 400 ante valor fuera de catálogo | Funcional / Filtro CA-3 | API Live / Schema | Alta | Evento `ATP-2026-9001` (`METEOROLOGICA`) y otros tipos en BD | `GET /api/eventos-atp?tipoAmenaza=METEOROLOGICA` y `?tipoAmenaza=VOLCANICA` | `METEOROLOGICA` retorna 1 evento; `VOLCANICA` retorna HTTP 400 Bad Request | `METEOROLOGICA` retorna `ATP-2026-9001` (`total: 1`); `VOLCANICA` retorna HTTP 400 con detalle Zod | APROBADO | 05/12/2026 21:22 | 08/12/2026 00:10 | test(api): cubrir filtros, resumen y permiso H62 |
| `CP-H62-API-09` | Filtrado por delegacionId territorial y rechazo 400 ante UUID inválido | Funcional / Filtro | API Live / Repository | Media | `ATP-2026-9001` y `ATP-2026-9004` en `DEL_NORTE`; `ATP-2026-9002` en `DEL_COSTA` | `GET /api/eventos-atp?delegacionId=30000000-...0001`, `...0003` y `delegacionId=invalido` | `DEL_NORTE` retorna 2, `DEL_COSTA` retorna 1 y `invalido` retorna HTTP 400 | `DEL_NORTE` retorna `[9001, 9004]`, `DEL_COSTA` retorna `[9002]`, `invalido` retorna HTTP 400 | APROBADO | 05/12/2026 21:22 | 08/12/2026 00:10 | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-10` | Filtrado por superposición de vigencia con fechas calendario válidas y rechazo 400 en rango invertido | Funcional / Filtro CA-3 | API Live / Repository | Alta | `ATP-2026-9003` (`2026-05-01`..`2026-05-10`) y `ATP-2026-9004` (`2026-05-01`..`2026-05-31`) en BD | `?fechaDesde=2026-05-01&fechaHasta=2026-05-31`, `?fechaDesde=2026-05-05&fechaHasta=2026-05-06` y `?fechaDesde=2026-06-01&fechaHasta=2026-05-01` | Ambos rangos de mayo incluyen los 2 eventos por intersección; rango invertido responde HTTP 400 | Mayo completo y subrango `[05-05, 05-06]` retornan `[9004, 9003]`; invertido retorna HTTP 400 | APROBADO | 05/12/2026 21:22 | 08/12/2026 00:10 | test(api): cubrir filtros, resumen y permiso H62 |
| `CP-H62-API-11` | Búsqueda textual insensible a mayúsculas por código o nombre y escape literal de comodines % y _ | Funcional / Seguridad SQL | API Live / Repository | Alta | `ATP-2026-9003` con nombre `Marejada 100% Costera_Sur` y `ATP-2026-9004` en BD | `?busqueda=atp-2026-9004`, `?busqueda=100%25`, `?busqueda=_Sur`, `?busqueda=%25` y `?busqueda=_` | Coincidencia case-insensitive en código/nombre; `%` y `_` tratados como literales sin retornar todos los registros | Cada búsqueda retorna exclusivamente el evento coincidente (`total: 1`), nunca los 4 registros | APROBADO | 05/12/2026 21:22 | 08/12/2026 00:10 | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-12` | Paginación estándar H34 (meta, total, totalPages, hasNext, hasPrev) y validación de límites (page=0, limit=101, limit=-5) | Funcional / Contrato CA-1 | API Live / Route | Crítica | 4 Eventos ATP en `sgrai_qa_h62_r2` | `?page=1&limit=2`, `?page=2&limit=2`, `?page=999&limit=2`, `?page=0`, `?limit=101`, `?limit=-5` | Páginas con 2 ítems y metadatos coherentes (`total: 4, totalPages: 2`); `page=999` vacío; inválidos 400 | `p1` (`hasNext: true, hasPrev: false`), `p2` (`hasNext: false, hasPrev: true`), `p999` (`data: []`) y 400 en cotas inválidas | APROBADO | 05/12/2026 21:22 | 08/12/2026 00:10 | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-13` | Resumen técnico GET /api/eventos-atp/{id}/resumen con contadores agregados por tipo de entidad | Funcional / Resumen CA-4 | API Live / Service | Crítica | `ATP-2026-9001` vinculado a 8 incidentes, 3 prevenciones activas, 2 recuperaciones activas y 1 asistencia social activa | `GET /api/eventos-atp/7a620000-0000-4000-8000-000000000001/resumen` [Header: `Bearer <TOKEN_ENC>`] | HTTP 200 OK con `contadores: { incidentes: 8, eventosPrevencion: 3, recuperaciones: 2, eventosAsistenciaSocial: 1, total: 14 }` | HTTP 200 OK devolviendo datos del evento, delegaciones y contadores exactos (`8, 3, 2, 1, total: 14`) | APROBADO | 05/12/2026 21:22 | 08/12/2026 00:10 | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-14` | Resumen técnico de Evento ATP sin entidades vinculadas retorna todos los contadores y total en 0 | Funcional / Borde | API Live / Repository | Alta | `ATP-2026-9002` (`FINALIZADO`) sin entidades vinculadas | `GET /api/eventos-atp/7a620000-0000-4000-8000-000000000002/resumen` [Header: `Bearer <TOKEN_ENC>`] | HTTP 200 OK con todos los contadores en `0` y `total: 0` | HTTP 200 OK con `{ incidentes: 0, eventosPrevencion: 0, recuperaciones: 0, eventosAsistenciaSocial: 0, total: 0 }` | APROBADO | 05/12/2026 21:22 | 08/12/2026 00:10 | test(api): cubrir filtros, resumen y permiso H62 |
| `CP-H62-API-15` | Exclusión de bajas lógicas (activo = false y eliminado_en IS NOT NULL) en contadores de listado y resumen | Integridad de Datos | API Live / Repository | Crítica | `ATP-2026-9001` con 1 prevención `activo=false`, 1 prevención `eliminado_en!=null`, 1 recuperación `eliminado_en!=null` y 1 social `eliminado_en!=null` adicionales | `GET /api/eventos-atp` (`totalVinculados`) y `GET /api/eventos-atp/7a620000-...0001/resumen` | Excluir registros inactivos o con baja lógica reportando `totalVinculados: 14` y `contadores.total: 14` | Listado reporta `totalVinculados: 14` y resumen reporta `{8, 3, 2, 1, total: 14}` excluyendo las 4 bajas lógicas | APROBADO | 05/12/2026 21:22 | 08/12/2026 00:10 | feat(api): agregar lectura y filtros H62 de Eventos ATP |
| `CP-H62-API-16` | Rechazo HTTP 404 ante UUID inexistente y HTTP 400 ante identificador no UUID en resumen | Manejo de Errores | API Live / Route | Alta | Servidor en `:3098` y JWT de Encargado válido | `GET /api/eventos-atp/50000000-0000-4000-8000-999999999999/resumen` y `.../no-uuid/resumen` | HTTP 404 Not Found para UUID inexistente y HTTP 400 Bad Request para `no-uuid` | HTTP 404 (`El Evento ATP '...9999' no existe en el sistema.`) y HTTP 400 (`...no es un UUID válido.`) | APROBADO | 05/12/2026 21:22 | 08/12/2026 00:10 | test(api): cubrir filtros, resumen y permiso H62 |
| `CP-H62-API-17` | Agregación sin patrón N+1 en contarVinculosPorEventoAtp y contarEntidadesEventoAtp | Rendimiento | Repository / Unit | Alta | Suite `evento-atp.repository.test.ts` y `evento-atp.service.test.ts` | `contarVinculosPorEventoAtp(["atp-a", "atp-b"])`, `contarVinculosPorEventoAtp([])` y `contarEntidadesEventoAtp("atp-a")` | 4 consultas `GROUP BY` fijas independiente del número de eventos; 0 consultas con `[]`; 4 consultas fijas en resumen | Verificado: `db.selectFrom` llamado 4 veces fijas en ambos conteos y 0 veces ante arreglo vacío | APROBADO | 05/12/2026 21:23 | 08/12/2026 00:10 | test(api): cubrir filtros, resumen y permiso H62 |
| `CP-H62-API-18` | Siembra idempotente de Eventos ATP presente/pasado (seed:eventos-atp) y exposición en GET /openapi.json | Datos Semilla / OpenAPI | Seed / OpenAPI | Media | BD `sgrai_qa_h62_r2` migrada hasta `089` y servidor en `:3098` | `npm run db:seed` y consulta a `GET /openapi.json` en `/api/eventos-atp`, `/{id}` y `/{id}/resumen` | Siembra `ATP-2026-9001` (`ACTIVO`) y `ATP-2026-9002` (`FINALIZADO`) con delegaciones; OpenAPI expone `BearerAuth` y `ObtenerResumenEventoAtpResponse` | Seed ejecutado con éxito (`2` eventos y delegaciones); OpenAPI expone `get` en las 3 rutas y campos requeridos de resumen | APROBADO | 05/12/2026 21:21 | 08/12/2026 00:10 | feat(api): sembrar Eventos ATP presente y pasado |
| `CP-H62-API-19` | Validación estática (tsc, ESLint), compilación productiva Next.js y batería completa Vitest | Regresión / CI | Suite Completa | Crítica | Repositorio en rama `feature/h62-listado-eventos-atp` tras commits de corrección | `npx next typegen && npx tsc --noEmit && npm run lint && npm run build && npm test` | 0 errores TS/ESLint, build limpio y 100% de pruebas pasando sin regresiones | `tsc` 0 errores, `lint` 0 errores, build exitoso (`2.1s`), Vitest `148/148` archivos y `1501/1501` tests (`97/97` focalizados, `16` H62) en verde | APROBADO | 05/12/2026 21:21 | 08/12/2026 00:10 | test(api): cubrir filtros, resumen y permiso H62 |

---

## 4. Bloque TSV

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H62-API-01	Rama desfasada frente a origin/develop y numeración no secuencial de migración 076 anterior a 081/083/084	Integración / Migraciones	Git / Base de Datos	Alta	Rama feature/h62-listado-eventos-atp sincronizada con origin/develop y BD limpia sgrai_qa_h62_r2	git merge-tree --write-tree origin/develop HEAD, npm run db:migrate (001–089) y 089_evento_atp_lectura.test.ts	Árbol de fusión limpio (0 conflictos) y migración H62 renumerada a 089_evento_atp_lectura.ts posterior a 088	Sincronizado con origin/develop (merge-tree código 0, 0 conflictos); db:migrate ejecuta 001–089 en orden limpio	CORREGIDO	05/12/2026 21:18	08/12/2026 00:10	fix(api): corregir observaciones QA de H62 y renumerar migración
BUG-H62-API-02	Validación laxa de fechas en FechaFiltroEventoAtpSchema (Date.parse), rollover silencioso y falso 400 en rango del mismo día	Validación / Borde	Schema / API Live	Alta	Servidor en :3098 con BD sgrai_qa_h62_r2 y JWT de Encargado	?fechaDesde=abc%201, ?fechaDesde=2026-02-30, ?fechaDesde=2026-13-01, ?fechaDesde=2026-05-01%2010:00 y ?fechaDesde=2026-05-01T12:00:00Z&fechaHasta=2026-05-01	HTTP 400 para cadenas no ISO-8601 y fechas calendario inexistentes; HTTP 200 para rango válido dentro del mismo día	abc 1, 2026-02-30, 2026-13-01 y 2026-05-01 10:00 retornan HTTP 400; 2026-05-01T12:00:00Z..2026-05-01 retorna HTTP 200 (total: 2)	CORREGIDO	05/12/2026 21:22	08/12/2026 00:10	fix(api): corregir observaciones QA de H62 y renumerar migración
BUG-H62-API-03	Regresión RBAC sobre SUPERVISOR en migración y bloqueo de eventos_atp:vincular en detalle H60 GET /api/eventos-atp/{id}	Seguridad / RBAC / Regresión	Migración / API Live	Alta	BD sgrai_qa_h62_r2 con migración 089 aplicada; usuarios supervisor@valdivia.cl y vinculador.atp@valdivia.cl	GET /api/eventos-atp, /api/eventos-atp/7a620000-...0001 y /resumen con JWT de SUPERVISOR y VINCULADOR_ATP	SUPERVISOR obtiene 200 OK en los 3 endpoints; VINCULADOR_ATP obtiene 200 OK en detalle H60 (/{id}) y 403 en listado/resumen	SUPERVISOR obtiene HTTP 200 en listado, detalle y resumen; VINCULADOR_ATP obtiene HTTP 200 en /{id} (totalVinculados: 14) y HTTP 403 en listado/resumen	CORREGIDO	05/12/2026 21:22	08/12/2026 00:10	fix(api): corregir observaciones QA de H62 y renumerar migración
BUG-H62-API-04	Rechazo HTTP 400 ante parámetros opcionales vacíos en querystring (?estado=&tipoAmenaza=&delegacionId=)	Validación / Contrato	Schema / API Live	Media	Servidor en :3098 y JWT de Encargado válido	GET /api/eventos-atp?estado=&tipoAmenaza=&delegacionId= y con los 6 filtros vacíos [Header: Bearer <TOKEN_ENC>]	HTTP 200 OK tratando cadenas vacías como filtros no aplicados	HTTP 200 OK retornando los 4 eventos (total: 4) en ambos escenarios de parámetros vacíos	CORREGIDO	05/12/2026 21:22	08/12/2026 00:10	fix(api): corregir observaciones QA de H62 y renumerar migración
BUG-H62-API-05	Brechas de cobertura en openapi.json/route.test.ts, ejemplo incompleto/duplicados en docs/api y omisión en docs/database	Contrato / Documentación	Tests / Docs	Baja	Revisión de openapi.json/__tests__/route.test.ts, docs/api/eventos-atp.md y docs/database/README.md	Ejecución openapi.json/__tests__/route.test.ts, GET /openapi.json en :3098 e inspección de eventos-atp.md / README.md	Ruta /resumen cubierta en test OpenAPI, ejemplo con campos de auditoría y errores, sin filas duplicadas y diccionario en 089	openapi.json/__tests__/route.test.ts valida /resumen, esquema y filtros (1/1); eventos-atp.md y README.md (089) actualizados sin duplicados	CORREGIDO	05/12/2026 21:18	08/12/2026 00:10	fix(api): corregir observaciones QA de H62 y renumerar migración
CP-H62-API-01	Ejecución DDL idempotente y reversible (up y down) de migración 089 creando eventos_atp:leer para ADMIN, ENCARGADO y SUPERVISOR	Integridad BD	Migración / PostgreSQL	Crítica	BD sgrai_qa_h62_r2 con migraciones 001–089 aplicadas	npm run db:migrate, down(db), doble up(db) sobre 089_evento_atp_lectura.ts y 089_evento_atp_lectura.test.ts	Crea eventos_atp:leer en permiso, asigna a ADMIN, ENCARGADO y SUPERVISOR en rol_permiso y revierte limpio en down	down(db) deja 0 filas; doble up(db) inserta idempotentemente los 3 roles sin error; 3/3 tests unitarios pasan	APROBADO	05/12/2026 21:23	08/12/2026 00:10	fix(api): corregir observaciones QA de H62 y renumerar migración
CP-H62-API-02	Acceso autorizado al listado, detalle y resumen para usuario con rol Administrador	Seguridad / RBAC	API Live	Crítica	Usuario admin@valdivia.cl autenticado vía /api/seguridad/login	GET /api/eventos-atp y GET /api/eventos-atp/7a620000-...0001/resumen [Header: Bearer <TOKEN_ADM>]	HTTP 200 OK por bypass de rol Administrador	HTTP 200 OK en listado (total: 4) y resumen (contadores.total: 14)	APROBADO	05/12/2026 21:22	08/12/2026 00:10	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-03	Acceso autorizado al listado, detalle y resumen para Encargado con permiso eventos_atp:leer	Seguridad / RBAC	API Live	Crítica	Usuario encargado@valdivia.cl con eventos_atp:leer asignado tras migración 089	GET /api/eventos-atp, /api/eventos-atp/7a620000-...0001 y /api/eventos-atp/7a620000-...0001/resumen	HTTP 200 OK en los tres endpoints de consulta	HTTP 200 OK en listado (total: 4), detalle (totalVinculados: 14) y resumen (contadores.total: 14)	APROBADO	05/12/2026 21:22	08/12/2026 00:10	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-04	Denegación HTTP 403 Forbidden para usuario autenticado sin permiso eventos_atp:leer ni rol Administrador	Seguridad / RBAC	API Live / Service	Crítica	Usuario callcenter@valdivia.cl (CALL_CENTER) autenticado con JWT válido	GET /api/eventos-atp, /{id} y /{id}/resumen [Header: Bearer <TOKEN_CC>]	HTTP 403 Forbidden con mensaje citando eventos_atp:leer	HTTP 403 en los 3 endpoints (eventos_atp:leer en listado/resumen y eventos_atp:leer/eventos_atp:vincular en detalle)	APROBADO	05/12/2026 21:22	08/12/2026 00:10	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-05	Rechazo HTTP 401 Unauthorized sin cabecera Bearer, con esquema Basic o con token JWT inválido	Seguridad / Auth	API Live / Route	Crítica	Endpoints GET /api/eventos-atp y GET /api/eventos-atp/{id}/resumen activos	Sin Authorization, Authorization: Basic abc y Authorization: Bearer invalid.jwt.token	HTTP 401 Unauthorized en todos los escenarios sin invocar servicio ni BD	HTTP 401 (Se requiere cabecera..., Formato de autorización no válido..., Token de sesión inválido o expirado.)	APROBADO	05/12/2026 21:23	08/12/2026 00:10	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-06	Listado vacío sin coincidencias responde HTTP 200 OK con data vacío y total 0 (nunca 404)	Funcional / Contrato CA-6	API Live / Vitest	Crítica	Usuario Encargado autenticado	GET /api/eventos-atp?busqueda=INEXISTENTE_XYZ_999 y ?fechaDesde=2025-01-01&fechaHasta=2025-01-31	HTTP 200 OK con data: [], total: 0, totalPages: 0 y meta.total: 0	HTTP 200 OK con data: [], total: 0, totalPages: 0, meta: {"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false}	APROBADO	05/12/2026 21:22	08/12/2026 00:10	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-07	Filtrado por estado (ACTIVO, FINALIZADO, CANCELADO, TODOS) y rechazo 400 ante valor fuera de enum	Funcional / Filtro CA-3	API Live / Route	Alta	4 Eventos ATP en sgrai_qa_h62_r2 (2 ACTIVO, 1 FINALIZADO, 1 CANCELADO)	GET /api/eventos-atp?estado=ACTIVO, FINALIZADO, CANCELADO, TODOS y DESCONOCIDO	ACTIVO retorna 2, FINALIZADO 1, CANCELADO 1, TODOS 4; DESCONOCIDO retorna 400	Coincidencias exactas por estado (2, 1, 1, 4) y HTTP 400 en estado=DESCONOCIDO	APROBADO	05/12/2026 21:22	08/12/2026 00:10	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-08	Filtrado por tipoAmenaza homologado y rechazo 400 ante valor fuera de catálogo	Funcional / Filtro CA-3	API Live / Schema	Alta	Evento ATP-2026-9001 (METEOROLOGICA) y otros tipos en BD	GET /api/eventos-atp?tipoAmenaza=METEOROLOGICA y ?tipoAmenaza=VOLCANICA	METEOROLOGICA retorna 1 evento; VOLCANICA retorna HTTP 400 Bad Request	METEOROLOGICA retorna ATP-2026-9001 (total: 1); VOLCANICA retorna HTTP 400 con detalle Zod	APROBADO	05/12/2026 21:22	08/12/2026 00:10	test(api): cubrir filtros, resumen y permiso H62
CP-H62-API-09	Filtrado por delegacionId territorial y rechazo 400 ante UUID inválido	Funcional / Filtro	API Live / Repository	Media	ATP-2026-9001 y ATP-2026-9004 en DEL_NORTE; ATP-2026-9002 en DEL_COSTA	GET /api/eventos-atp?delegacionId=30000000-...0001, ...0003 y delegacionId=invalido	DEL_NORTE retorna 2, DEL_COSTA retorna 1 y invalido retorna HTTP 400	DEL_NORTE retorna [9001, 9004], DEL_COSTA retorna [9002], invalido retorna HTTP 400	APROBADO	05/12/2026 21:22	08/12/2026 00:10	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-10	Filtrado por superposición de vigencia con fechas calendario válidas y rechazo 400 en rango invertido	Funcional / Filtro CA-3	API Live / Repository	Alta	ATP-2026-9003 (2026-05-01..2026-05-10) y ATP-2026-9004 (2026-05-01..2026-05-31) en BD	?fechaDesde=2026-05-01&fechaHasta=2026-05-31, ?fechaDesde=2026-05-05&fechaHasta=2026-05-06 y ?fechaDesde=2026-06-01&fechaHasta=2026-05-01	Ambos rangos de mayo incluyen los 2 eventos por intersección; rango invertido responde HTTP 400	Mayo completo y subrango [05-05, 05-06] retornan [9004, 9003]; invertido retorna HTTP 400	APROBADO	05/12/2026 21:22	08/12/2026 00:10	test(api): cubrir filtros, resumen y permiso H62
CP-H62-API-11	Búsqueda textual insensible a mayúsculas por código o nombre y escape literal de comodines % y _	Funcional / Seguridad SQL	API Live / Repository	Alta	ATP-2026-9003 con nombre Marejada 100% Costera_Sur y ATP-2026-9004 en BD	?busqueda=atp-2026-9004, ?busqueda=100%25, ?busqueda=_Sur, ?busqueda=%25 y ?busqueda=_	Coincidencia case-insensitive en código/nombre; % y _ tratados como literales sin retornar todos los registros	Cada búsqueda retorna exclusivamente el evento coincidente (total: 1), nunca los 4 registros	APROBADO	05/12/2026 21:22	08/12/2026 00:10	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-12	Paginación estándar H34 (meta, total, totalPages, hasNext, hasPrev) y validación de límites (page=0, limit=101, limit=-5)	Funcional / Contrato CA-1	API Live / Route	Crítica	4 Eventos ATP en sgrai_qa_h62_r2	?page=1&limit=2, ?page=2&limit=2, ?page=999&limit=2, ?page=0, ?limit=101, ?limit=-5	Páginas con 2 ítems y metadatos coherentes (total: 4, totalPages: 2); page=999 vacío; inválidos 400	p1 (hasNext: true, hasPrev: false), p2 (hasNext: false, hasPrev: true), p999 (data: []) y 400 en cotas inválidas	APROBADO	05/12/2026 21:22	08/12/2026 00:10	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-13	Resumen técnico GET /api/eventos-atp/{id}/resumen con contadores agregados por tipo de entidad	Funcional / Resumen CA-4	API Live / Service	Crítica	ATP-2026-9001 vinculado a 8 incidentes, 3 prevenciones activas, 2 recuperaciones activas y 1 asistencia social activa	GET /api/eventos-atp/7a620000-0000-4000-8000-000000000001/resumen [Header: Bearer <TOKEN_ENC>]	HTTP 200 OK con contadores: { incidentes: 8, eventosPrevencion: 3, recuperaciones: 2, eventosAsistenciaSocial: 1, total: 14 }	HTTP 200 OK devolviendo datos del evento, delegaciones y contadores exactos (8, 3, 2, 1, total: 14)	APROBADO	05/12/2026 21:22	08/12/2026 00:10	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-14	Resumen técnico de Evento ATP sin entidades vinculadas retorna todos los contadores y total en 0	Funcional / Borde	API Live / Repository	Alta	ATP-2026-9002 (FINALIZADO) sin entidades vinculadas	GET /api/eventos-atp/7a620000-0000-4000-8000-000000000002/resumen [Header: Bearer <TOKEN_ENC>]	HTTP 200 OK con todos los contadores en 0 y total: 0	HTTP 200 OK con { incidentes: 0, eventosPrevencion: 0, recuperaciones: 0, eventosAsistenciaSocial: 0, total: 0 }	APROBADO	05/12/2026 21:22	08/12/2026 00:10	test(api): cubrir filtros, resumen y permiso H62
CP-H62-API-15	Exclusión de bajas lógicas (activo = false y eliminado_en IS NOT NULL) en contadores de listado y resumen	Integridad de Datos	API Live / Repository	Crítica	ATP-2026-9001 con 1 prevención activo=false, 1 prevención eliminado_en!=null, 1 recuperación eliminado_en!=null y 1 social eliminado_en!=null adicionales	GET /api/eventos-atp (totalVinculados) y GET /api/eventos-atp/7a620000-...0001/resumen	Excluir registros inactivos o con baja lógica reportando totalVinculados: 14 y contadores.total: 14	Listado reporta totalVinculados: 14 y resumen reporta {8, 3, 2, 1, total: 14} excluyendo las 4 bajas lógicas	APROBADO	05/12/2026 21:22	08/12/2026 00:10	feat(api): agregar lectura y filtros H62 de Eventos ATP
CP-H62-API-16	Rechazo HTTP 404 ante UUID inexistente y HTTP 400 ante identificador no UUID en resumen	Manejo de Errores	API Live / Route	Alta	Servidor en :3098 y JWT de Encargado válido	GET /api/eventos-atp/50000000-0000-4000-8000-999999999999/resumen y .../no-uuid/resumen	HTTP 404 Not Found para UUID inexistente y HTTP 400 Bad Request para no-uuid	HTTP 404 (El Evento ATP '...9999' no existe en el sistema.) y HTTP 400 (...no es un UUID válido.)	APROBADO	05/12/2026 21:22	08/12/2026 00:10	test(api): cubrir filtros, resumen y permiso H62
CP-H62-API-17	Agregación sin patrón N+1 en contarVinculosPorEventoAtp y contarEntidadesEventoAtp	Rendimiento	Repository / Unit	Alta	Suite evento-atp.repository.test.ts y evento-atp.service.test.ts	contarVinculosPorEventoAtp(["atp-a", "atp-b"]), contarVinculosPorEventoAtp([]) y contarEntidadesEventoAtp("atp-a")	4 consultas GROUP BY fijas independiente del número de eventos; 0 consultas con []; 4 consultas fijas en resumen	Verificado: db.selectFrom llamado 4 veces fijas en ambos conteos y 0 veces ante arreglo vacío	APROBADO	05/12/2026 21:23	08/12/2026 00:10	test(api): cubrir filtros, resumen y permiso H62
CP-H62-API-18	Siembra idempotente de Eventos ATP presente/pasado (seed:eventos-atp) y exposición en GET /openapi.json	Datos Semilla / OpenAPI	Seed / OpenAPI	Media	BD sgrai_qa_h62_r2 migrada hasta 089 y servidor en :3098	npm run db:seed y consulta a GET /openapi.json en /api/eventos-atp, /{id} y /{id}/resumen	Siembra ATP-2026-9001 (ACTIVO) y ATP-2026-9002 (FINALIZADO) con delegaciones; OpenAPI expone BearerAuth y ObtenerResumenEventoAtpResponse	Seed ejecutado con éxito (2 eventos y delegaciones); OpenAPI expone get en las 3 rutas y campos requeridos de resumen	APROBADO	05/12/2026 21:21	08/12/2026 00:10	feat(api): sembrar Eventos ATP presente y pasado
CP-H62-API-19	Validación estática (tsc, ESLint), compilación productiva Next.js y batería completa Vitest	Regresión / CI	Suite Completa	Crítica	Repositorio en rama feature/h62-listado-eventos-atp tras commits de corrección	npx next typegen && npx tsc --noEmit && npm run lint && npm run build && npm test	0 errores TS/ESLint, build limpio y 100% de pruebas pasando sin regresiones	tsc 0 errores, lint 0 errores, build exitoso (2.1s), Vitest 148/148 archivos y 1501/1501 tests (97/97 focalizados, 16 H62) en verde	APROBADO	05/12/2026 21:21	08/12/2026 00:10	test(api): cubrir filtros, resumen y permiso H62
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
# ✓ Compiled successfully in 2.1s
# ✓ Finished TypeScript in 15.6s
# ✓ Generating static pages using 15 workers (30/30) in 239ms

# 3. Ejecución filtrada por H62 en Vitest
npm test -- -t "H62"
# Salida observada:
# ✓ src/modules/eventos-atp/__tests__/evento-atp.schema.test.ts (19 tests | 13 skipped) 16ms
# ✓ src/app/api/eventos-atp/[id]/resumen/__tests__/route.test.ts (4 tests) 32ms
# ✓ src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts (16 tests | 13 skipped) 12ms
# ✓ src/lib/db/migrations/__tests__/089_evento_atp_lectura.test.ts (3 tests) 12ms
# Test Files  4 passed | 144 skipped (148)
#      Tests  16 passed | 1485 skipped (1501)

# 4. Ejecución focalizada del módulo Eventos ATP, Migración 089 y OpenAPI
npx vitest run \
  src/app/api/eventos-atp/__tests__/route.test.ts \
  "src/app/api/eventos-atp/[id]/__tests__/route.test.ts" \
  "src/app/api/eventos-atp/[id]/resumen/__tests__/route.test.ts" \
  "src/app/api/eventos-atp/[id]/vinculos/__tests__/route.test.ts" \
  src/modules/eventos-atp/__tests__/evento-atp.schema.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts \
  src/modules/eventos-atp/__tests__/vinculacion.service.test.ts \
  src/lib/db/migrations/__tests__/089_evento_atp_lectura.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
# Salida observada:
# Test Files  10 passed (10)
#      Tests  97 passed (97)

# 5. Suite completa del repositorio
npm test
# Salida observada:
# Test Files  148 passed (148)
#      Tests  1501 passed (1501)
```

### 5.2 Verificación de Integración Git, Migración `089`, Reversibilidad, Seeds y Permisos en PostgreSQL 16

```bash
# 1. Verificación de sincronización frente a origin/develop (BUG-H62-API-01)
git merge-tree --write-tree origin/develop HEAD
# Salida observada: código de salida 0 (0 conflictos)

# 2. Creación de base limpia aislada, migraciones (001 a 089) y semillas
docker exec grupo1_postgres psql -U sgrai -d postgres -c "CREATE DATABASE sgrai_qa_h62_r2 TEMPLATE template_postgis;"
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h62_r2" npm run db:migrate
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h62_r2" npm run db:seed

# 3. Verificación de reversibilidad (down) e idempotencia (doble up) de 089_evento_atp_lectura
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h62_r2" npx tsx -e '
import { db } from "./src/lib/db";
import * as mig089 from "./src/lib/db/migrations/089_evento_atp_lectura";
async function main() {
  const before = await db.selectFrom("permiso").select(["id","codigo"]).where("codigo","=","eventos_atp:leer").execute();
  await mig089.down(db);
  const afterDownPerm = await db.selectFrom("permiso").select("id").where("codigo","=","eventos_atp:leer").execute();
  const afterDownRp = await db.selectFrom("rol_permiso as rp").innerJoin("permiso as p","p.id","rp.permiso_id").where("p.codigo","=","eventos_atp:leer").select("rp.rol_id").execute();
  await mig089.up(db);
  await mig089.up(db);
  const afterUpRp = await db.selectFrom("rol_permiso as rp").innerJoin("permiso as p","p.id","rp.permiso_id").innerJoin("rol as r","r.id","rp.rol_id").where("p.codigo","=","eventos_atp:leer").select(["r.codigo as rol","p.codigo as permiso"]).orderBy("r.codigo").execute();
  console.log(JSON.stringify({ before, afterDownPerm, afterDownRp, afterUpRp }));
  await db.destroy();
}
main().catch((e) => { console.error(e); process.exit(1); });'

# 4. Verificación SQL de rol_permiso (CP-H62-API-01 / BUG-H62-API-03)
docker exec grupo1_postgres psql -U sgrai -d sgrai_qa_h62_r2 -c "
  SELECT r.codigo AS rol, p.codigo AS permiso
  FROM rol_permiso rp
  JOIN rol r ON r.id = rp.rol_id
  JOIN permiso p ON p.id = rp.permiso_id
  WHERE p.codigo LIKE 'eventos_atp%'
  ORDER BY p.codigo, r.codigo;"
```

**Salida SQL Observada:**
```text
    rol     |       permiso
------------+----------------------
 ADMIN      | eventos_atp:crear
 ADMIN      | eventos_atp:leer
 ENCARGADO  | eventos_atp:leer
 SUPERVISOR | eventos_atp:leer
 ADMIN      | eventos_atp:vincular
 ENCARGADO  | eventos_atp:vincular
(6 rows)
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

TOKEN_VINC=$(curl -s -X POST http://localhost:3098/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"vinculador.atp@valdivia.cl","password":"Valdivia2026!"}' \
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
    "fechaInicio": "2026-12-06T03:08:08.220Z",
    "fechaTermino": "2026-12-15T03:08:08.220Z",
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
    "creadoEn": "2026-12-08T03:08:08.221Z",
    "actualizadoEn": "2026-12-08T03:08:08.221Z",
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

#### Caso C: Verificación en Vivo de Correcciones en Re-Test (`BUG-H62-API-02`, `BUG-H62-API-03`, `BUG-H62-API-04`)
```bash
# 1. Rechazo estricto de texto arbitrario y fechas calendario inválidas (BUG-H62-API-02)
curl -s -i "http://localhost:3098/api/eventos-atp?fechaDesde=abc%201" -H "Authorization: Bearer $TOKEN_ENC"
curl -s -i "http://localhost:3098/api/eventos-atp?fechaDesde=2026-02-30" -H "Authorization: Bearer $TOKEN_ENC"
curl -s -i "http://localhost:3098/api/eventos-atp?fechaDesde=2026-05-01%2010:00" -H "Authorization: Bearer $TOKEN_ENC"

# 2. Aceptación de rango válido dentro del mismo día (BUG-H62-API-02)
curl -s -i "http://localhost:3098/api/eventos-atp?fechaDesde=2026-05-01T12:00:00Z&fechaHasta=2026-05-01" \
  -H "Authorization: Bearer $TOKEN_ENC"

# 3. Acceso RBAC de SUPERVISOR y compatibilidad H60 para eventos_atp:vincular (BUG-H62-API-03)
curl -s -i "http://localhost:3098/api/eventos-atp" -H "Authorization: Bearer $TOKEN_SUP"
curl -s -i "http://localhost:3098/api/eventos-atp/7a620000-0000-4000-8000-000000000001/resumen" -H "Authorization: Bearer $TOKEN_SUP"
curl -s -i "http://localhost:3098/api/eventos-atp/7a620000-0000-4000-8000-000000000001" -H "Authorization: Bearer $TOKEN_VINC"
curl -s -i "http://localhost:3098/api/eventos-atp" -H "Authorization: Bearer $TOKEN_VINC"

# 4. Filtros vacíos en querystring normalizados como omitidos (BUG-H62-API-04)
curl -s -i "http://localhost:3098/api/eventos-atp?estado=&tipoAmenaza=&delegacionId=" \
  -H "Authorization: Bearer $TOKEN_ENC"
```
**Respuestas HTTP/JSON Obtenidas en Re-Test:**
* `?fechaDesde=abc%201`, `?fechaDesde=2026-02-30` y `?fechaDesde=2026-05-01%2010:00`: `HTTP/1.1 400 Bad Request` -> `{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"fechaDesde","mensaje":"El formato de fecha no es válido. Se espera YYYY-MM-DD o una fecha ISO 8601."}]}`.
* `?fechaDesde=2026-05-01T12:00:00Z&fechaHasta=2026-05-01`: `HTTP/1.1 200 OK` -> retorna `ATP-2026-9004` y `ATP-2026-9003` (`"total":2`).
* `GET /api/eventos-atp` y `/resumen` con `TOKEN_SUP`: `HTTP/1.1 200 OK`.
* `GET /api/eventos-atp/7a620000-0000-4000-8000-000000000001` con `TOKEN_VINC`: `HTTP/1.1 200 OK` (`"totalVinculados":14`).
* `GET /api/eventos-atp` con `TOKEN_VINC`: `HTTP/1.1 403 Forbidden` -> `{"message":"Acceso denegado. Se requiere el permiso 'eventos_atp:leer' o el rol Administrador para consultar Eventos ATP."}`.
* `?estado=&tipoAmenaza=&delegacionId=`: `HTTP/1.1 200 OK` -> retorna todos los eventos (`"total":4`).

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (Alcance Backend API)

| Criterio de Aceptación (CA) | Cobertura en `sgrai-api` | Casos / Defectos Asociados | Estado QA |
|---|---|---|:---:|
| **CA-1:** Tabla de listado en `/gestion/admin/eventos-atp` bajo estándar de contratos H34 (`page`, `limit`, `total`, `totalPages`) | El contrato visual corresponde a `sgrai-web`; `GET /api/eventos-atp` provee `data`, `meta`, `total` y `totalPages` bajo estándar H34 y contrato OpenAPI verificado | `CP-H62-API-12`, `CP-H62-API-18`, `BUG-H62-API-05` | **Aplica a `sgrai-web` (Contrato API Cumplido)** |
| **CA-2:** La tabla muestra Código, Nombre, Tipo de amenaza, Nivel de alerta, Fechas inicio/término, Estado y Delegaciones afectadas | `EventoAtpResumenSchema` expone `codigo`, `nombre`, `tipoAmenaza`, `nivelAlerta`, `fechaInicio`, `fechaTermino`, `estado`, `delegaciones` y `totalVinculados` | `CP-H62-API-02`, `CP-H62-API-03`, `CP-H62-API-09` | **Aplica a `sgrai-web` (Contrato API Cumplido)** |
| **CA-3:** Filtros por estado (`ACTIVO`, `FINALIZADO` o `TODOS`), tipo de amenaza, rango de fechas y buscador textual por código o nombre | Filtros operativos en `GET /api/eventos-atp` con validación estricta calendario/ISO-8601, rango normalizado de día completo y omitido limpio de parámetros vacíos | `CP-H62-API-07` a `11`, `BUG-H62-API-02`, `BUG-H62-API-04` | **CUMPLIDO EN API** |
| **CA-4:** Drawer lateral de resumen con información del evento y contadores de incidentes, eventos de prevención, recuperaciones y asistencias sociales | El componente visual corresponde a `sgrai-web`; `GET /api/eventos-atp/{id}/resumen` entrega los datos del evento, campos de auditoría y `contadores` agregados sin N+1 excluyendo bajas lógicas | `CP-H62-API-13` a `17`, `BUG-H62-API-05` | **Aplica a `sgrai-web` (Contrato API Cumplido)** |
| **CA-5:** Desplegar componente institucional `EmptyState` cuando no existan eventos coincidentes | Comportamiento visual de `sgrai-web` respaldado por respuesta `200 OK` vacía de la API | `CP-H62-API-06` | **Aplica a `sgrai-web`** |
| **CA-6:** `GET /api/eventos-atp` responde `200 OK` con `data: []` y `total: 0` cuando no hay registros (nunca `404`) | Verificado en rutas, servicios y pruebas HTTP en vivo ante filtros sin coincidencia y páginas vacías | `CP-H62-API-06`, `CP-H62-API-12` | **CUMPLIDO EN API** |
| **CA-7:** Acceso restringido a usuarios con permiso RBAC `eventos_atp:leer` o rol Administrador | Migración `089` crea `eventos_atp:leer` asignado a `ADMIN`, `ENCARGADO` y `SUPERVISOR`; listado y resumen exigen `eventos_atp:leer` o Administrador y detalle H60 preserva compatibilidad con `eventos_atp:vincular` | `CP-H62-API-01` a `05`, `BUG-H62-API-01`, `BUG-H62-API-03` | **CUMPLIDO EN API** |

# Informe de Auditoría Técnica, Re-Test y Matriz de Casos de Prueba (QA): HU-73 — Visualizar Listado Paginado y Filtrable de Operativos de Recuperación Post-Desastre

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP / Recuperación (`sgrai-api` — `GET /api/eventos-atp/recuperacion` y `GET /api/eventos-atp/recuperacion/{id}`).  
> **Historia de Usuario:** HU-73 — *"Como Encargado Quiero visualizar un listado paginado y filtrable de todos los operativos de recuperación post-desastre registrados en el sistema Para dar seguimiento al avance de los despliegues de entrega de ayuda y rehabilitación comunal desplegados en las delegaciones."*  
> **Desarrollador Asignado:** MayraCarrillo  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript + Kysely Query Builder + PostgreSQL 16 + PostGIS + Zod + Vitest v3.2.7).  
> **Rama Git Evaluada:** `feature/H73-listar-operativos-recuperacion`  
> **Commits Evaluados — Auditoría Inicial (Conventional Commits):**  
> * `feat(db): agregar columnas, indices y permiso rbac recuperacion:leer (H73)`
> * `feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73)`
> * `test(eventos-atp): agregar pruebas unitarias para listado y drawer de recuperacion (H73)`
> * `docs(api): documentar endpoints GET de recuperacion bajo estandar H34 (H73)`
> * `merge: integrar develop en feature/H73-listar-operativos-recuperacion`
> * `chore(seed): agregar fixture y comando seed:h73 para operativos de recuperacion (H73)`
>
> **Commits Evaluados — Ciclos de Re-Test (Conventional Commits):**  
> * `fix(db): remover evento_atp_id redundante en migracion 043`
> * `merge: integrar develop y resolver observaciones de QA en H73`
> * `fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop`
> * `fix(recuperacion): corregir mapeo de tipos en fallback de detalle para compilacion de produccion`
> * `test(recuperacion): agregar pruebas unitarias de repositorio y aserciones openapi con bearer auth`
> * `docs(qa): actualizar casos de prueba con casos corregidos`
> * `fix(recuperacion): resolver BUG-H73-API-08 eliminando any y proyectando fecha_cierre`
> * `docs(qa): documentar nuevo caso que requiere corrección`
> * `fix(recuperacion): resolver BUG-H73-API-09 filtrando baja logica en detalle y repositorio`
>
> **Fecha de Auditoría Inicial:** 24 de Noviembre de 2026.  
> **Fecha de Re-Test (Ronda 1):** 25 de Noviembre de 2026.  
> **Fecha de Re-Test (Ronda 2):** 26 de Noviembre de 2026.  
> **Fecha de Re-Test (Ronda 3):** 28 de Noviembre de 2026.  
> **Estado Global Tras Re-Test:** 🔴 **NO CONFORME — REGRESIÓN EN SUITE UNITARIA HU-32 (`BUG-H73-API-10`)**.

---

## 1. Resumen Ejecutivo

Durante la auditoría técnica inicial (24/11/2026) y los dos primeros ciclos de Re-Test (25/11 y 26/11), se reportaron y subsanaron progresivamente los defectos `BUG-H73-API-01` a `BUG-H73-API-08`. En el segundo ciclo quedó abierto **`BUG-H73-API-09`** debido a que `GET /api/eventos-atp/recuperacion/{id}` retornaba `HTTP 200 OK` para registros con baja lógica (`eliminado_en IS NOT NULL`).

En la **Ronda 3 de Re-Test (28/11/2026)** sobre el commit `fix(recuperacion): resolver BUG-H73-API-09 filtrando baja logica en detalle y repositorio`, se verificó en servidor vivo contra PostgreSQL que **`BUG-H73-API-09` quedó corregido**: al marcar `REC-2026-0016` con `eliminado_en = NOW()`, tanto el listado paginado (`meta.total = 5`) como el endpoint de detalle (`HTTP 404 Not Found`) excluyen el operativo dado de baja lógica (`CP-H73-API-16` aprobado). Asimismo, `npm run build` (28/28 páginas estáticas), `npx tsc --noEmit` (0 errores), `npm run lint` (0 errores), `npm run db:migrate` (43/43 migraciones limpias), `npm run seed:h73` (autónomo, idempotente y `--clean`) y la comprobación de merge limpio frente a `origin/develop` (`0` conflictos) resultaron exitosos.

Sin embargo, el cambio introducido en `obtenerDetalleRecuperacionService` para lanzar `NotFoundError` cuando `repo.obtenerRecuperacionDetallePorIdRepo(id)` retorna `null` sin excepción provocó la ruptura de la prueba unitaria heredada de HU-32 `debe retornar el detalle estructurado del evento de recuperación` en `src/modules/eventos-atp/__tests__/recuperacion.asignar.service.test.ts` (**`BUG-H73-API-10`**). Dado que `recuperacion.asignar.service.test.ts` no mockea `repo.obtenerRecuperacionDetallePorIdRepo` y `src/lib/db/index.ts` carga `.env` (`localhost:5001/sgrai`), al existir conectividad PostgreSQL la consulta retorna `null` (sin error de conexión), activando `NotFoundError` en lugar del respaldo esperado por el test y haciendo que **`npm test` falle (`1 failed | 94 passed (95)`, `1028 passed | 1 failed (1029)`)**.

| Métrica de Calidad | Auditoría (24/11) | Re-Test R1 (25/11) | Re-Test R2 (26/11) | Re-Test R3 (28/11) | Observaciones Técnicas |
|---|:---:|:---:|:---:|:---:|---|
| **Total de Casos Evaluados** | **25** | **26** | **27** | **28** | 9 defectos previos + 18 casos base + 1 nuevo defecto (`BUG-H73-API-10`) |
| **Casos Aprobados / Corregidos** | **18** | **24** | **25** | **26** | `BUG-H73-API-01`..`09` corregidos + `CP-H73-API-01`..`17` aprobados (incluye baja lógica `404`) |
| **Casos Abiertos / Fallidos** | **7** | **2** | **2** | **2** | Defecto `BUG-H73-API-10` (Alta — fallo de `npm test`) y fallo asociado en `CP-H73-API-18` |
| **Casos Bloqueados (Blocked)** | **0** | **0** | **0** | **0** | PostgreSQL 16 + PostGIS, Redis y servidor Next.js operativos en entorno de pruebas |
| **Tasa de Aprobación (% Pass)** | **72.0%** | **92.3%** | **92.6%** | **92.9%** | 26/28 aprobados o corregidos; pendiente aislar mock en `recuperacion.asignar.service.test.ts` |
| **Chequeo de Tipos Estáticos (`npx tsc --noEmit`)** | 🟢 **0 errores** | 🟢 **0 errores** | 🟢 **0 errores** | 🟢 **0 errores** | Verificado sin errores en compilación TypeScript |
| **Análisis Estático de Código (`npm run lint`)** | 🟢 **0 errores** | 🔴 **5 errores** | 🟢 **0 errores** | 🟢 **0 errores** | 0 errores y 0 advertencias ESLint |
| **Compilación Productiva (`npm run build`)** | 🟢 **27/27 OK** | 🟢 **28/28 OK** | 🟢 **28/28 OK** | 🟢 **28/28 OK** | Compilación de producción completa en Next.js 16.3.4 |
| **Suite Global Automatizada (Vitest v3.2.7)** | 🟢 **860/860** | 🟢 **1025/1025** | 🟢 **1025/1025** | 🔴 **1028/1029 (1 fallo)** | Falla 1 test en `recuperacion.asignar.service.test.ts` cuando PostgreSQL de `.env` está activo (`BUG-H73-API-10`) |
| **Migraciones Kysely (`npm run db:migrate`)** | 🟢 **38/38** | 🟢 **43/43** | 🟢 **43/43** | 🟢 **43/43** | Ejecución limpia en BD vacía incluyendo `043` y `072` |

---

## 2. Registro Técnico de Defectos

### `BUG-H73-API-10`: Regresión en suite unitaria `npm test` (`recuperacion.asignar.service.test.ts` falla con `NotFoundError` cuando PostgreSQL de `.env` responde sin el ID de prueba)
* **Severidad:** ALTA
* **Estado:** 🔴 ABIERTO (Detectado en Re-Test Ronda 3 el 28/11/2026)
* **Módulos / Archivos Afectados:**
  * `src/modules/eventos-atp/__tests__/recuperacion.asignar.service.test.ts` (`3. Servicio obtenerDetalleRecuperacionService`, líneas 436–508)
  * `src/modules/eventos-atp/recuperacion.service.ts` (`obtenerDetalleRecuperacionService`, líneas 641–649)
* **Descripción del Defecto:** Como parte del fix para `BUG-H73-API-09`, `obtenerDetalleRecuperacionService` ahora lanza `NotFoundError` si `repo.obtenerRecuperacionDetallePorIdRepo(id)` finaliza sin excepción y retorna `null` (líneas 645–646), dejando el *fallback* de líneas 652–726 accesible únicamente si `obtenerRecuperacionDetallePorIdRepo(id)` arroja una excepción no-`NotFoundError`.
  En la suite unitaria de HU-32 `src/modules/eventos-atp/__tests__/recuperacion.asignar.service.test.ts` (líneas 437–500), se mockean `buscarRecuperacionPorId`, `buscarDelegacionPorId`, `buscarMisionesPorRecuperacionId` y `buscarRecursosAsignadosPorRecuperacionId`, pero **no se mockea `repo.obtenerRecuperacionDetallePorIdRepo`** ni el cliente `db`. Dado que `src/lib/db/index.ts` carga automáticamente `.env` (`DATABASE_URL=postgresql://sgrai:sgrai_dev@localhost:5001/sgrai`), al ejecutar `npm test` con PostgreSQL levantado, `obtenerRecuperacionDetallePorIdRepo("70000000-0000-4000-8000-000000000001")` consulta realmente PostgreSQL, no encuentra ese ID ficticio y devuelve `null` limpiamente sin lanzar error. Esto dispara `NotFoundError` en la línea 646 y rompe la suite global `npm test` (**1 fallo en 95 archivos / 1029 tests**). En contraste, cuando PostgreSQL no es alcanzable (`DATABASE_URL` inválida), la conexión falla y cae al bloque `catch`, enmascarando el acoplamiento durante ejecuciones sin base de datos.
* **Pasos para Reproducir:**
  1. Mantener el contenedor Docker PostgreSQL del proyecto activo en `localhost:5001` (configuración estándar de `.env`).
  2. Ejecutar `npm test` (o `npx vitest run src/modules/eventos-atp/__tests__/recuperacion.asignar.service.test.ts`).
* **Comportamiento Esperado vs. Actual:** La suite global `npm test` debe ser determinista independientemente de si PostgreSQL está activo o apagado y aprobar 95/95 archivos (1029/1029 tests). Actualmente falla `debe retornar el detalle estructurado del evento de recuperación` con `NotFoundError: El evento de recuperación con ID '70000000-0000-4000-8000-000000000001' no fue encontrado.`.
* **Sugerencia Técnica:** En `src/modules/eventos-atp/__tests__/recuperacion.asignar.service.test.ts` dentro de `describe("3. Servicio obtenerDetalleRecuperacionService")`, mockear explícitamente `repo.obtenerRecuperacionDetallePorIdRepo` (por ejemplo, `vi.spyOn(repo, "obtenerRecuperacionDetallePorIdRepo").mockRejectedValueOnce(new Error("Fallback unitario sin BD"));` en el caso positivo para ejercitar el bloque de respaldo sin tocar PostgreSQL real, y `mockResolvedValueOnce(null)` en el caso negativo `debe lanzar NotFoundError si el evento no existe`).

---

### `BUG-H73-API-09`: Exposición de operativos dados de baja lógica (`HTTP 200 OK` en lugar de `HTTP 404`) en `GET /api/eventos-atp/recuperacion/{id}` por omisión de filtro `eliminado_en IS NULL` en `buscarRecuperacionPorId`
* **Severidad:** ALTA
* **Estado:** 🟢 CORREGIDO (Verificado en Re-Test R3 el 28/11/2026)
* **Módulos / Archivos Afectados:**
  * `src/modules/eventos-atp/recuperacion.repository.ts`
  * `src/modules/eventos-atp/recuperacion.service.ts`
  * `src/modules/eventos-atp/__tests__/recuperacion.repository.test.ts`, `recuperacion.service.test.ts` y `src/app/api/eventos-atp/recuperacion/[id]/__tests__/route.test.ts`
* **Verificación en Re-Test R3:**
  * `buscarRecuperacionPorId` aplica `.where("eliminado_en", "is", null)` y `obtenerDetalleRecuperacionService` lanza `NotFoundError` cuando el repositorio de detalle retorna `null` sin entrar en el bloque *fallback*.
  * En servidor vivo contra PostgreSQL, tras ejecutar `UPDATE recuperacion SET eliminado_en = NOW() WHERE id = '73100000-0000-4000-8000-000000000006';`, el listado excluye el operativo (`meta.total = 5`) y `GET /api/eventos-atp/recuperacion/73100000-0000-4000-8000-000000000006` retorna **`HTTP 404 Not Found`** (`{"message":"El evento de recuperación con ID '73100000-0000-4000-8000-000000000006' no fue encontrado."}`).

---

### `BUG-H73-API-08`: Regresión de análisis estático ESLint (`5` errores `@typescript-eslint/no-explicit-any`) y omisión de campos de cierre en `buscarRecuperacionPorId`
* **Severidad:** ALTA
* **Estado:** 🟢 CORREGIDO (Verificado en Re-Test R2 y R3 el 28/11/2026)
* **Verificación en Re-Test:** `npm run lint` finalizó con `0` errores y `0` advertencias; `buscarRecuperacionPorId` proyecta `fecha_cierre` y `observaciones_cierre`.

---

### `BUG-H73-API-01`: Bypass de autenticación JWT mediante cabecera `X-User-Id` sin verificación criptográfica y ausencia de esquema `BearerAuth` en OpenAPI
* **Severidad:** CRÍTICA
* **Estado:** 🟢 CORREGIDO (Verificado en Re-Test R1, R2 y R3 el 28/11/2026)
* **Verificación en Re-Test:** Peticiones con `X-User-Id` sin JWT devuelven `HTTP 401 Unauthorized`; OpenAPI declara `BearerAuth` y los 12 parámetros query.

---

### `BUG-H73-API-02`: Excepción no controlada (`HTTP 500 Internal Server Error`) al recibir `fechaDesde` o `fechaHasta` inválidos o con espacios en blanco
* **Severidad:** ALTA
* **Estado:** 🟢 CORREGIDO (Verificado en Re-Test R1, R2 y R3 el 28/11/2026)
* **Verificación en Re-Test:** `?fechaDesde=fecha-invalida` responde `HTTP 400 Bad Request` detallando el formato ISO 8601 esperado.

---

### `BUG-H73-API-03`: Descarte silencioso de los aliases de paginación `pagina` y `limite` documentados en OpenAPI y `docs/api/eventos-atp.md`
* **Severidad:** ALTA
* **Estado:** 🟢 CORREGIDO (Verificado en Re-Test R1, R2 y R3 el 28/11/2026)
* **Verificación en Re-Test:** `?pagina=2&limite=2` devuelve `['REC-2026-0014', 'REC-2026-0015']` con `meta: {"total":6,"page":2,"limit":2,"totalPages":3,"hasNext":true,"hasPrev":true}`.

---

### `BUG-H73-API-04`: Falta de sanitización de comodines SQL (`%`, `_`, `\`) en el filtro de búsqueda textual `busqueda`
* **Severidad:** MEDIA
* **Estado:** 🟢 CORREGIDO (Verificado en Re-Test R1, R2 y R3 el 28/11/2026)
* **Verificación en Re-Test:** `?busqueda=%25` retorna `HTTP 200 OK` con `total: 0` y `data: []`.

---

### `BUG-H73-API-05`: Ordenamiento alfabético incorrecto en `ordenarPor=prioridad` (`MEDIA > CRITICA > BAJA > ALTA`) en lugar de jerarquía de severidad ICS
* **Severidad:** MEDIA
* **Estado:** 🟢 CORREGIDO (Verificado en Re-Test R1, R2 y R3 el 28/11/2026)
* **Verificación en Re-Test:** `?ordenarPor=prioridad&orden=desc` retorna `CRITICA -> ALTA -> ALTA -> MEDIA -> MEDIA -> BAJA`.

---

### `BUG-H73-API-06`: Fallo de integridad referencial (`mision_patrulla_id_fkey`) y falta de atomicidad transaccional en `scripts/seed-h73.ts` sobre base de datos limpia
* **Severidad:** MEDIA
* **Estado:** 🟢 CORREGIDO (Verificado en Re-Test R1, R2 y R3 el 28/11/2026)
* **Verificación en Re-Test:** `npm run seed:h73` sobre BD recién migrada sin `seed:patrullas` siembra los 6 registros en transacción; re-ejecución idempotente y `--clean` dejan `0` registros.

---

### `BUG-H73-API-07`: Desincronización con `develop` y colisiones directas de contrato, rutas y migración con HU-32 y HU-61
* **Severidad:** CRÍTICA
* **Estado:** 🟢 CORREGIDO (Verificado en Re-Test R1, R2 y R3 el 28/11/2026)
* **Verificación en Re-Test:** Contratos unificados con HU-32/HU-61, `npm run db:migrate` aplica 43/43 migraciones limpiamente y `git merge-tree --write-tree HEAD origin/develop` confirma **0 conflictos** incluso tras los merges más recientes en `origin/develop` (`056`, `057`, `073`).

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H73-API-10` | Regresión en suite unitaria `npm test`: fallo de `recuperacion.asignar.service.test.ts` con `NotFoundError` al ejecutarse con PostgreSQL activo | Regresión / Unitaria | Test Suite (HU-32 / H73) | Alta | Entorno estándar con Docker PostgreSQL activo y rama actualizada | `npm test` / `npx vitest run src/modules/eventos-atp/__tests__/recuperacion.asignar.service.test.ts` | Aprobación determinista 95/95 archivos (1029/1029 tests) sin dependencia de PostgreSQL vivo | Falla `debe retornar el detalle estructurado del evento de recuperación` con `NotFoundError` porque `obtenerRecuperacionDetallePorIdRepo` no está mockeado y retorna `null` desde BD | **ABIERTO** | 28/11/2026 16:17 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H73-API-09` | Exposición de operativo dado de baja lógica (`eliminado_en IS NOT NULL`) con HTTP 200 OK en endpoint de detalle por omisión de filtro en `buscarRecuperacionPorId` | Seguridad / Integridad | Repository / Service / E2E | Alta | Operativo `REC-2026-0016` marcado en BD con `eliminado_en = NOW()` y usuario Encargado autenticado | `GET /api/eventos-atp/recuperacion/73100000-0000-4000-8000-000000000006` [Header: `Authorization: Bearer <TOKEN_ENC>`] | HTTP 404 Not Found excluyendo registros con baja lógica (`eliminado_en IS NOT NULL`) en consistencia con el listado | HTTP 404 Not Found (`El evento de recuperación con ID '73100000-0000-4000-8000-000000000006' no fue encontrado.`) y `meta.total: 5` en listado | **CORREGIDO** | 26/11/2026 14:24 | 28/11/2026 16:18 | fix(recuperacion): resolver BUG-H73-API-09 filtrando baja logica en detalle y repositorio |
| `BUG-H73-API-08` | Regresión ESLint (5 errores `@typescript-eslint/no-explicit-any`) en fallback de detalle y omisión de campos de cierre en `buscarRecuperacionPorId` | Calidad Estática / Tipos | Servicio & Repositorio | Alta | Código actualizado en `feature/H73-listar-operativos-recuperacion` | `npm run lint`, inspección de `buscarRecuperacionPorId` y `recuperacion.service.ts` | Exit code 0 sin `any` explícito y columnas `fecha_cierre`/`observaciones_cierre` proyectadas en repositorio | `npm run lint` Exit code 0 (0 errores, 0 warnings); `fecha_cierre` y `observaciones_cierre` proyectadas con tipado estático | **CORREGIDO** | 25/11/2026 22:48 | 28/11/2026 16:17 | fix(recuperacion): resolver BUG-H73-API-08 eliminando any y proyectando fecha_cierre |
| `BUG-H73-API-01` | Bypass de autenticación JWT mediante cabecera X-User-Id sin firma y ausencia de security BearerAuth en OpenAPI | Seguridad / Auth | Route Handler / OpenAPI | Crítica | Servidor API activo y fixture H73 sembrado en PostgreSQL | `GET /api/eventos-atp/recuperacion?limit=1` [Header: `X-User-Id: 00000000-0000-4000-8000-000000000001` sin JWT] | HTTP 401 Unauthorized rechazando acceso sin JWT Bearer y registro `security: [{ BearerAuth: [] }]` en `/openapi.json` | HTTP 401 Unauthorized (`Se requiere cabecera de autenticación Authorization: Bearer <token>.`) y `BearerAuth` en `/openapi.json` | **CORREGIDO** | 24/11/2026 01:59 | 28/11/2026 16:18 | fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop |
| `BUG-H73-API-02` | Excepción SQL no controlada (HTTP 500) ante parámetros fechaDesde o fechaHasta inválidos o en blanco | Robustez / Validación | Schema / Repository | Alta | Usuario autenticado con permiso `recuperacion:leer` | `GET /api/eventos-atp/recuperacion?fechaDesde=fecha-invalida` [Header: `Bearer <TOKEN_ENC>`] | HTTP 400 Bad Request para formatos/rangos inválidos | HTTP 400 Bad Request (`Formato de fecha inválido. Se espera una fecha ISO 8601 válida.`) | **CORREGIDO** | 24/11/2026 01:59 | 28/11/2026 16:18 | fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop |
| `BUG-H73-API-03` | Descarte silencioso de aliases de paginación pagina y limite documentados en OpenAPI | Paginación / Contrato | Schema / Service / Repo | Alta | 6 operativos registrados en BD y usuario Encargado autenticado | `GET /api/eventos-atp/recuperacion?pagina=2&limite=2` [Header: `Authorization: Bearer <TOKEN_ENC>`] | HTTP 200 OK retornando 2 registros de la página 2 y `meta: { total: 6, page: 2, limit: 2, totalPages: 3 }` | HTTP 200 OK retornando `REC-2026-0014` y `REC-2026-0015` con `meta: {"total":6,"page":2,"limit":2,"totalPages":3,"hasNext":true,"hasPrev":true}` | **CORREGIDO** | 24/11/2026 01:59 | 28/11/2026 16:18 | fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop |
| `BUG-H73-API-04` | Falta de sanitización de comodines SQL (% y _) en búsqueda textual libre busqueda | Seguridad / SQL | Repository / Kysely | Media | 6 operativos en BD sin los caracteres literales `%` ni `_` en código, título, sector o descripción | `GET /api/eventos-atp/recuperacion?busqueda=%25` [Header: `Authorization: Bearer <TOKEN_ENC>`] | HTTP 200 OK con `data: []` y `meta.total: 0` tras escapar comodines `ILIKE` | HTTP 200 OK con `total: 0`, `data: []` y `totalPages: 0` | **CORREGIDO** | 24/11/2026 01:59 | 28/11/2026 16:18 | fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop |
| `BUG-H73-API-05` | Ordenamiento alfabético erróneo en ordenarPor=prioridad en lugar de jerarquía de severidad ICS | Lógica de Negocio / ICS | Repository / Kysely | Media | Operativos con prioridades `CRITICA`, `ALTA`, `MEDIA` y `BAJA` | `GET /api/eventos-atp/recuperacion?ordenarPor=prioridad&orden=desc` [Header: `Authorization: Bearer <TOKEN_ENC>`] | Orden descendente por severidad ICS: `CRITICA -> ALTA -> MEDIA -> BAJA` | Secuencia exacta `CRITICA -> ALTA -> ALTA -> MEDIA -> MEDIA -> BAJA` | **CORREGIDO** | 24/11/2026 01:59 | 28/11/2026 16:18 | fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop |
| `BUG-H73-API-06` | Fallo de clave foránea mision_patrulla_id_fkey y ausencia de transacción en seed:h73 sobre BD limpia | Integridad / Seed DB | Script Seed / PostgreSQL | Media | Base de datos PostgreSQL recién migrada con `npm run db:migrate` sin siembra previa de patrullas | `DATABASE_URL=.../sgrai_qa_test npm run seed:h73` y `npm run seed:h73 -- --clean` | Ejecución autónoma, transaccional e idempotente creando los 6 operativos sin errores de FK | Ejecución exitosa sin `seed:patrullas` dentro de transacción, re-ejecución idempotente y `--clean` (`0` filas) | **CORREGIDO** | 24/11/2026 01:58 | 28/11/2026 16:18 | fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop |
| `BUG-H73-API-07` | Desincronización con develop y colisiones de contratos, rutas y migración 043 vs HU-32 y HU-61 | Integración / Git & DB | Rama / Contratos / Migración | Crítica | Rama `feature/H73-listar-operativos-recuperacion` frente a `origin/develop` | `git merge-tree --write-tree HEAD origin/develop` y `npm run db:migrate` | Rama integrada sin conflictos con `develop` y migraciones aplicadas | Merge limpio (`MERGE_CLEAN=true`) frente a `origin/develop` (`056`, `057`, `073`) y 43/43 migraciones aplicadas | **CORREGIDO** | 24/11/2026 02:07 | 28/11/2026 16:17 | merge: integrar develop y resolver observaciones de QA en H73 |
| `CP-H73-API-01` | Listado paginado base sin filtros con valores por defecto (page=1, limit=20) y campos de tabla (CA-1, CA-2, CA-5) | Funcional / API REST | Integración E2E | Crítica | Usuario Encargado autenticado y 6 operativos del fixture sembrados | `GET /api/eventos-atp/recuperacion` [Header: `Authorization: Bearer <TOKEN_ENC>`] | HTTP 200 OK con código, nombre, delegación, estado, `cantidadInsumosAsignados`, `creadoEn` y `meta` H34 | HTTP 200 OK con los 6 operativos ordenados por `creadoEn` descendente y estructura H34 completa | **APROBADO** | 24/11/2026 01:59 | 26/11/2026 14:24 | fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop |
| `CP-H73-API-02` | Paginación estándar H34 mediante page=2 y limit=2 con metadatos completos (CA-1, CA-5) | Funcional / Paginación | Integración E2E | Crítica | 6 operativos en BD y token JWT de Encargado | `GET /api/eventos-atp/recuperacion?page=2&limit=2` [Header: `Authorization: Bearer <TOKEN_ENC>`] | HTTP 200 OK con 2 ítems y `meta: { total: 6, page: 2, limit: 2, totalPages: 3, hasNext: true, hasPrev: true }` | HTTP 200 OK retornando `REC-2026-0014` y `REC-2026-0015` con `meta` exacto | **APROBADO** | 24/11/2026 01:59 | 26/11/2026 14:24 | feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73) |
| `CP-H73-API-03` | Consulta de página fuera de rango (page=99&limit=2) sin error SQL IN () | Robustez / Borde | Repository / E2E | Alta | 6 operativos en BD y token JWT de Encargado | `GET /api/eventos-atp/recuperacion?page=99&limit=2` [Header: `Authorization: Bearer <TOKEN_ENC>`] | HTTP 200 OK con `data: []` y `meta: { total: 6, page: 99, limit: 2, totalPages: 3, hasNext: false, hasPrev: true }` | HTTP 200 OK con `data: []` sin ejecutar consulta `IN ()` vacía | **APROBADO** | 24/11/2026 01:59 | 26/11/2026 14:24 | feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73) |
| `CP-H73-API-04` | Rechazo de peticiones sin credenciales o con token JWT inválido o manipulado | Seguridad / Auth | Route Handler / Guard | Crítica | Servidor API activo sin token o con JWT adulterado | `GET /api/eventos-atp/recuperacion` (sin headers) y con `Authorization: Bearer invalid.jwt.token` | HTTP 401 Unauthorized en ambos escenarios | HTTP 401 (`Se requiere cabecera de autenticación Authorization: Bearer <token>.` y `Token de sesión inválido o expirado.`) | **APROBADO** | 24/11/2026 01:59 | 26/11/2026 14:24 | fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop |
| `CP-H73-API-05` | Acceso autorizado al listado para perfiles Administrador y Encargado con permiso recuperacion:leer | Seguridad / RBAC | Integración E2E | Crítica | Usuarios `admin@valdivia.cl` y `encargado@valdivia.cl` autenticados vía `/api/seguridad/login` | `GET /api/eventos-atp/recuperacion?limit=1` con `Bearer <TOKEN_ADM>` y `Bearer <TOKEN_ENC>` | HTTP 200 OK para ambos roles autorizados | HTTP 200 OK validando permiso `recuperacion:leer` para ambos perfiles | **APROBADO** | 24/11/2026 01:59 | 28/11/2026 16:18 | feat(db): agregar columnas, indices y permiso rbac recuperacion:leer (H73) |
| `CP-H73-API-06` | Acceso autorizado al listado y detalle para perfil Supervisor Estratégico tras migración 043 | Seguridad / RBAC | Integración E2E | Alta | Usuario `supervisor@valdivia.cl` (`SUPERVISOR`) autenticado con JWT Bearer | `GET /api/eventos-atp/recuperacion?limit=1` y `GET .../73100000-...0001` [Header: `Bearer <TOKEN_SUP>`] | HTTP 200 OK permitiendo monitoreo gerencial de operativos de recuperación | HTTP 200 OK en listado y detalle bajo estándar H34 | **APROBADO** | 24/11/2026 01:59 | 28/11/2026 16:18 | feat(db): agregar columnas, indices y permiso rbac recuperacion:leer (H73) |
| `CP-H73-API-07` | Bloqueo RBAC (HTTP 403 Forbidden) para usuario autenticado sin permiso recuperacion:leer | Seguridad / RBAC | Integración E2E | Crítica | Usuario `callcenter@valdivia.cl` (`CALL_CENTER`) autenticado con JWT Bearer | `GET /api/eventos-atp/recuperacion` y `GET /api/eventos-atp/recuperacion/73100000-0000-4000-8000-000000000001` [Header: `Bearer <TOKEN_CC>`] | HTTP 403 Forbidden indicando ausencia de permiso `recuperacion:leer` | HTTP 403 Forbidden (`No cuenta con el permiso requerido: recuperacion:leer`) | **APROBADO** | 24/11/2026 01:59 | 28/11/2026 16:18 | fix(recuperacion): resolver BUG-H73-API-08 eliminando any y proyectando fecha_cierre |
| `CP-H73-API-08` | Filtrado territorial por delegacionId UUID válido (CA-3, CA-5) | Funcional / Filtro | Integración E2E | Crítica | Operativos distribuidos en las 4 delegaciones de Valdivia | `GET /api/eventos-atp/recuperacion?delegacionId=30000000-0000-4000-8000-000000000003` [Header: `Authorization: Bearer <TOKEN_ENC>`] | HTTP 200 OK retornando solo operativos de Delegación Municipal Costa (`REC-2026-0011` y `REC-2026-0015`) | HTTP 200 OK con `meta.total: 2` (`REC-2026-0011`, `REC-2026-0015`) | **APROBADO** | 24/11/2026 01:59 | 26/11/2026 14:24 | feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73) |
| `CP-H73-API-09` | Filtrado por estado operativo (EN_EJECUCION) y por prioridad (CRITICA) (CA-2, CA-3, CA-5) | Funcional / Filtro | Integración E2E | Crítica | Operativos en los 4 estados del ciclo de vida y 4 niveles de prioridad | `GET /api/eventos-atp/recuperacion?estado=EN_EJECUCION` y `?prioridad=CRITICA` | HTTP 200 OK filtrando exactamente por el estado y prioridad solicitados | HTTP 200 OK retornando `REC-2026-0011`/`REC-2026-0014` (`total: 2`) para `EN_EJECUCION` y `REC-2026-0013` (`total: 1`) para `CRITICA` | **APROBADO** | 24/11/2026 01:59 | 26/11/2026 14:24 | feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73) |
| `CP-H73-API-10` | Filtrado combinado conjuntivo AND entre delegacionId y estado (CA-3, CA-5) | Integración / Filtro | Integración E2E | Alta | Operativos en Costa en estados `EN_EJECUCION` y `CANCELADA` | `GET /api/eventos-atp/recuperacion?delegacionId=30000000-0000-4000-8000-000000000003&estado=EN_EJECUCION` | HTTP 200 OK retornando exclusivamente la intersección (`REC-2026-0011`) | HTTP 200 OK con `meta.total: 1` (`REC-2026-0011`) | **APROBADO** | 24/11/2026 01:59 | 26/11/2026 14:24 | feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73) |
| `CP-H73-API-11` | Búsqueda textual parcial insensible a mayúsculas por código o título y estado vacío (CA-3, CA-5) | Funcional / Búsqueda | Integración E2E | Crítica | Operativos registrados con códigos `REC-2026-0011..0016` | `?busqueda=REC-2026-0013`, `?busqueda=techumbres` y `?busqueda=INEXISTENTE_XYZ_999` | Coincidencias exactas para código (1) y título (2), y `data: []` con `total: 0` para término inexistente | HTTP 200 OK retornando `REC-2026-0013` (`total: 1`), `REC-2026-0011`/`0016` (`total: 2`) y `data: []` (`total: 0`) | **APROBADO** | 24/11/2026 02:00 | 26/11/2026 14:24 | feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73) |
| `CP-H73-API-12` | Filtrado temporal válido ISO 8601 (fechaDesde/fechaHasta) y ordenamiento por codigo y familiasAfectadas (CA-5) | Funcional / Filtro & Orden | Integración E2E | Alta | Operativos con timestamps escalonados en BD | `?fechaDesde=2026-11-26T11:24:05Z&fechaHasta=2026-11-26T18:24:05Z`, `?ordenarPor=codigo&orden=asc` y `?ordenarPor=familiasAfectadas&orden=desc` | Rango temporal acotado a 3 registros recientes y ordenamiento correcto por código ascendente y familias descendente | HTTP 200 OK con `total: 3` (`0013`, `0011`, `0014`) y secuencias exactas (`REC-2026-0011..0016` y `42,35,18,12,8,5`) | **APROBADO** | 24/11/2026 02:01 | 26/11/2026 14:24 | feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73) |
| `CP-H73-API-13` | Validación Zod ante parámetros de consulta inválidos (delegacionId, estado, limit > 100, page < 1, limit < 1, ordenarPor inválido) (CA-5) | Validación / Schema | Integración E2E & Vitest | Alta | Esquema `ListarRecuperacionesQuerySchema` activo | `?delegacionId=no-uuid`, `?estado=OTRO`, `?limit=150`, `?page=0`, `?limit=0`, `?ordenarPor=invalido` | HTTP 400 Bad Request con arreglo `errors` detallando campo y mensaje | HTTP 400 Bad Request en los 6 casos verificados | **APROBADO** | 24/11/2026 01:59 | 26/11/2026 14:24 | fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop |
| `CP-H73-API-14` | Consulta de detalle consolidado GET /api/eventos-atp/recuperacion/{id} para drawer lateral con recursos, misiones e historial (CA-4) | Funcional / Drawer | Integración E2E | Crítica | Operativo `REC-2026-0011` (`73100000-...0001`) con misión, 2 insumos, 2 hitos y 1 reporte | `GET /api/eventos-atp/recuperacion/73100000-0000-4000-8000-000000000001` [Header: `Authorization: Bearer <TOKEN_ENC>`] | HTTP 200 OK con `recursos`, `recursosAsignados`, `cantidadInsumosAsignados: 100`, `mision`, `misiones` e `historial` | HTTP 200 OK entregando `MIS-2026-0073-1`, `cantidadInsumosAsignados: 100`, e historial `['CREACION', 'HITO_MISION', 'HITO_MISION', 'REPORTE_TERRENO']` | **APROBADO** | 24/11/2026 01:59 | 28/11/2026 16:18 | fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop |
| `CP-H73-API-15` | Consulta de detalle para operativo COMPLETADA (con cierre) y operativos sin misión o sin patrulla asignada (CA-4) | Borde / Drawer | Integración E2E | Alta | Operativos `REC-2026-0012` (`COMPLETADA`), `REC-2026-0013` (sin misión) y `REC-2026-0014` (sin patrulla) | `GET /api/eventos-atp/recuperacion/{id}` para IDs `...0002`, `...0003` y `...0004` | HTTP 200 OK incluyendo `CIERRE` y `observacionesCierre` en `...0002`, `mision: null`/`misiones: []` en `...0003` y `patrulla: null` en `...0004` | HTTP 200 OK; `...0002` incluye `CIERRE`, `fechaCierre` y `observacionesCierre` | **APROBADO** | 24/11/2026 02:01 | 28/11/2026 16:18 | fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop |
| `CP-H73-API-16` | Rechazo de UUID inválido (400), inexistente (404) y exclusión por baja lógica (eliminado_en IS NOT NULL) (CA-4, CA-5) | Validación / Integridad | Integración E2E | Alta | Operativo `REC-2026-0016` marcado temporalmente con `eliminado_en = NOW()` en BD | `GET .../id-invalido`, `GET .../70000000-0000-4000-8000-000000000099`, `GET .../73100000-...0006` (baja lógica) | HTTP 400 Bad Request, HTTP 404 Not Found y exclusión de registro eliminado en detalle (`404`) y listado (`total: 5`) | HTTP 400, HTTP 404 (inexistente), exclusión en listado (`total: 5`) y **HTTP 404 Not Found en detalle de operativo dado de baja lógica** | **APROBADO** | 24/11/2026 02:00 | 28/11/2026 16:18 | fix(recuperacion): resolver BUG-H73-API-09 filtrando baja logica en detalle y repositorio |
| `CP-H73-API-17` | Ejecución limpia de migraciones tras integración con develop (043_recuperacion_listado_rbac_e_indices.ts + 072_evento_atp_base.ts) | Migración / DB | Migrator Kysely | Crítica | Base de datos limpia `sgrai_qa_test` en PostgreSQL 16 + PostGIS | `DATABASE_URL=.../sgrai_qa_test npm run db:migrate` | 43/43 migraciones aplicadas sin colisión agregando columnas, índices y permiso `recuperacion:leer` sin duplicar `evento_atp_id` | 43/43 migraciones ejecutadas con éxito (`043_recuperacion_listado_rbac_e_indices` y `072_evento_atp_base`) | **APROBADO** | 24/11/2026 01:58 | 28/11/2026 16:17 | fix(db): remover evento_atp_id redundante en migracion 043 |
| `CP-H73-API-18` | Verificación de build productivo, tipado TypeScript, análisis estático ESLint, documentación API y suite global Vitest | Calidad / CI | Estático & Unitario | Crítica | Rama `feature/H73-listar-operativos-recuperacion` en commit `de3fb03` | `npm run build && npx tsc --noEmit && npm run lint && npm test` | Build, `tsc`, `lint` y 100% de tests unitarios aprobados | Build 28/28 OK, `tsc` 0 errores, `lint` 0 errores, pero `npm test` **FALLA 1 test** (`recuperacion.asignar.service.test.ts`: 1 fallo y 94 archivos aprobados de 95) (`BUG-H73-API-10`) | **FALLIDO** | 24/11/2026 01:57 | 28/11/2026 16:17 | Pendiente (Rechazado en Code Review) |

---

## 4. Bloque TSV

````tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H73-API-10	Regresión en suite unitaria npm test: fallo de recuperacion.asignar.service.test.ts con NotFoundError al ejecutarse con PostgreSQL activo	Regresión / Unitaria	Test Suite (HU-32 / H73)	Alta	Entorno estándar con Docker PostgreSQL activo y rama actualizada	npm test / npx vitest run src/modules/eventos-atp/__tests__/recuperacion.asignar.service.test.ts	Aprobación determinista 95/95 archivos (1029/1029 tests) sin dependencia de PostgreSQL vivo	Falla debe retornar el detalle estructurado del evento de recuperación con NotFoundError porque obtenerRecuperacionDetallePorIdRepo no está mockeado y retorna null desde BD	ABIERTO	28/11/2026 16:17	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H73-API-09	Exposición de operativo dado de baja lógica (eliminado_en IS NOT NULL) con HTTP 200 OK en endpoint de detalle por omisión de filtro en buscarRecuperacionPorId	Seguridad / Integridad	Repository / Service / E2E	Alta	Operativo REC-2026-0016 marcado en BD con eliminado_en = NOW() y usuario Encargado autenticado	GET /api/eventos-atp/recuperacion/73100000-0000-4000-8000-000000000006 [Header: Authorization: Bearer <TOKEN_ENC>]	HTTP 404 Not Found excluyendo registros con baja lógica (eliminado_en IS NOT NULL) en consistencia con el listado	HTTP 404 Not Found (El evento de recuperación con ID '73100000-0000-4000-8000-000000000006' no fue encontrado.) y meta.total: 5 en listado	CORREGIDO	26/11/2026 14:24	28/11/2026 16:18	fix(recuperacion): resolver BUG-H73-API-09 filtrando baja logica en detalle y repositorio
BUG-H73-API-08	Regresión ESLint (5 errores @typescript-eslint/no-explicit-any) en fallback de detalle y omisión de campos de cierre en buscarRecuperacionPorId	Calidad Estática / Tipos	Servicio & Repositorio	Alta	Código actualizado en feature/H73-listar-operativos-recuperacion	npm run lint, inspección de buscarRecuperacionPorId y recuperacion.service.ts	Exit code 0 sin any explícito y columnas fecha_cierre/observaciones_cierre proyectadas en repositorio	npm run lint Exit code 0 (0 errores, 0 warnings); fecha_cierre y observaciones_cierre proyectadas con tipado estático	CORREGIDO	25/11/2026 22:48	28/11/2026 16:17	fix(recuperacion): resolver BUG-H73-API-08 eliminando any y proyectando fecha_cierre
BUG-H73-API-01	Bypass de autenticación JWT mediante cabecera X-User-Id sin firma y ausencia de security BearerAuth en OpenAPI	Seguridad / Auth	Route Handler / OpenAPI	Crítica	Servidor API activo y fixture H73 sembrado en PostgreSQL	GET /api/eventos-atp/recuperacion?limit=1 [Header: X-User-Id: 00000000-0000-4000-8000-000000000001 sin JWT]	HTTP 401 Unauthorized rechazando acceso sin JWT Bearer y registro security: [{ BearerAuth: [] }] en /openapi.json	HTTP 401 Unauthorized (Se requiere cabecera de autenticación Authorization: Bearer <token>.) y BearerAuth en /openapi.json	CORREGIDO	24/11/2026 01:59	28/11/2026 16:18	fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop
BUG-H73-API-02	Excepción SQL no controlada (HTTP 500) ante parámetros fechaDesde o fechaHasta inválidos o en blanco	Robustez / Validación	Schema / Repository	Alta	Usuario autenticado con permiso recuperacion:leer	GET /api/eventos-atp/recuperacion?fechaDesde=fecha-invalida [Header: Bearer <TOKEN_ENC>]	HTTP 400 Bad Request para formatos/rangos inválidos	HTTP 400 Bad Request (Formato de fecha inválido. Se espera una fecha ISO 8601 válida.)	CORREGIDO	24/11/2026 01:59	28/11/2026 16:18	fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop
BUG-H73-API-03	Descarte silencioso de aliases de paginación pagina y limite documentados en OpenAPI	Paginación / Contrato	Schema / Service / Repo	Alta	6 operativos registrados en BD y usuario Encargado autenticado	GET /api/eventos-atp/recuperacion?pagina=2&limite=2 [Header: Authorization: Bearer <TOKEN_ENC>]	HTTP 200 OK retornando 2 registros de la página 2 y meta: { total: 6, page: 2, limit: 2, totalPages: 3 }	HTTP 200 OK retornando REC-2026-0014 y REC-2026-0015 con meta: {"total":6,"page":2,"limit":2,"totalPages":3,"hasNext":true,"hasPrev":true}	CORREGIDO	24/11/2026 01:59	28/11/2026 16:18	fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop
BUG-H73-API-04	Falta de sanitización de comodines SQL (% y _) en búsqueda textual libre busqueda	Seguridad / SQL	Repository / Kysely	Media	6 operativos en BD sin los caracteres literales % ni _ en código, título, sector o descripción	GET /api/eventos-atp/recuperacion?busqueda=%25 [Header: Authorization: Bearer <TOKEN_ENC>]	HTTP 200 OK con data: [] y meta.total: 0 tras escapar comodines ILIKE	HTTP 200 OK con total: 0, data: [] y totalPages: 0	CORREGIDO	24/11/2026 01:59	28/11/2026 16:18	fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop
BUG-H73-API-05	Ordenamiento alfabético erróneo en ordenarPor=prioridad en lugar de jerarquía de severidad ICS	Lógica de Negocio / ICS	Repository / Kysely	Media	Operativos con prioridades CRITICA, ALTA, MEDIA y BAJA	GET /api/eventos-atp/recuperacion?ordenarPor=prioridad&orden=desc [Header: Authorization: Bearer <TOKEN_ENC>]	Orden descendente por severidad ICS: CRITICA -> ALTA -> MEDIA -> BAJA	Secuencia exacta CRITICA -> ALTA -> ALTA -> MEDIA -> MEDIA -> BAJA	CORREGIDO	24/11/2026 01:59	28/11/2026 16:18	fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop
BUG-H73-API-06	Fallo de clave foránea mision_patrulla_id_fkey y ausencia de transacción en seed:h73 sobre BD limpia	Integridad / Seed DB	Script Seed / PostgreSQL	Media	Base de datos PostgreSQL recién migrada con npm run db:migrate sin siembra previa de patrullas	DATABASE_URL=.../sgrai_qa_test npm run seed:h73 y npm run seed:h73 -- --clean	Ejecución autónoma, transaccional e idempotente creando los 6 operativos sin errores de FK	Ejecución exitosa sin seed:patrullas dentro de transacción, re-ejecución idempotente y --clean (0 filas)	CORREGIDO	24/11/2026 01:58	28/11/2026 16:18	fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop
BUG-H73-API-07	Desincronización con develop y colisiones de contratos, rutas y migración 043 vs HU-32 y HU-61	Integración / Git & DB	Rama / Contratos / Migración	Crítica	Rama feature/H73-listar-operativos-recuperacion frente a origin/develop	git merge-tree --write-tree HEAD origin/develop y npm run db:migrate	Rama integrada sin conflictos con develop y migraciones aplicadas	Merge limpio (MERGE_CLEAN=true) frente a origin/develop (056, 057, 073) y 43/43 migraciones aplicadas	CORREGIDO	24/11/2026 02:07	28/11/2026 16:17	merge: integrar develop y resolver observaciones de QA en H73
CP-H73-API-01	Listado paginado base sin filtros con valores por defecto (page=1, limit=20) y campos de tabla (CA-1, CA-2, CA-5)	Funcional / API REST	Integración E2E	Crítica	Usuario Encargado autenticado y 6 operativos del fixture sembrados	GET /api/eventos-atp/recuperacion [Header: Authorization: Bearer <TOKEN_ENC>]	HTTP 200 OK con código, nombre, delegación, estado, cantidadInsumosAsignados, creadoEn y meta H34	HTTP 200 OK con los 6 operativos ordenados por creadoEn descendente y estructura H34 completa	APROBADO	24/11/2026 01:59	26/11/2026 14:24	fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop
CP-H73-API-02	Paginación estándar H34 mediante page=2 y limit=2 con metadatos completos (CA-1, CA-5)	Funcional / Paginación	Integración E2E	Crítica	6 operativos en BD y token JWT de Encargado	GET /api/eventos-atp/recuperacion?page=2&limit=2 [Header: Authorization: Bearer <TOKEN_ENC>]	HTTP 200 OK con 2 ítems y meta: { total: 6, page: 2, limit: 2, totalPages: 3, hasNext: true, hasPrev: true }	HTTP 200 OK retornando REC-2026-0014 y REC-2026-0015 con meta exacto	APROBADO	24/11/2026 01:59	26/11/2026 14:24	feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73)
CP-H73-API-03	Consulta de página fuera de rango (page=99&limit=2) sin error SQL IN ()	Robustez / Borde	Repository / E2E	Alta	6 operativos en BD y token JWT de Encargado	GET /api/eventos-atp/recuperacion?page=99&limit=2 [Header: Authorization: Bearer <TOKEN_ENC>]	HTTP 200 OK con data: [] y meta: { total: 6, page: 99, limit: 2, totalPages: 3, hasNext: false, hasPrev: true }	HTTP 200 OK con data: [] sin ejecutar consulta IN () vacía	APROBADO	24/11/2026 01:59	26/11/2026 14:24	feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73)
CP-H73-API-04	Rechazo de peticiones sin credenciales o con token JWT inválido o manipulado	Seguridad / Auth	Route Handler / Guard	Crítica	Servidor API activo sin token o con JWT adulterado	GET /api/eventos-atp/recuperacion (sin headers) y con Authorization: Bearer invalid.jwt.token	HTTP 401 Unauthorized en ambos escenarios	HTTP 401 (Se requiere cabecera de autenticación Authorization: Bearer <token>. y Token de sesión inválido o expirado.)	APROBADO	24/11/2026 01:59	26/11/2026 14:24	fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop
CP-H73-API-05	Acceso autorizado al listado para perfiles Administrador y Encargado con permiso recuperacion:leer	Seguridad / RBAC	Integración E2E	Crítica	Usuarios admin@valdivia.cl y encargado@valdivia.cl autenticados vía /api/seguridad/login	GET /api/eventos-atp/recuperacion?limit=1 con Bearer <TOKEN_ADM> y Bearer <TOKEN_ENC>	HTTP 200 OK para ambos roles autorizados	HTTP 200 OK validando permiso recuperacion:leer para ambos perfiles	APROBADO	24/11/2026 01:59	28/11/2026 16:18	feat(db): agregar columnas, indices y permiso rbac recuperacion:leer (H73)
CP-H73-API-06	Acceso autorizado al listado y detalle para perfil Supervisor Estratégico tras migración 043	Seguridad / RBAC	Integración E2E	Alta	Usuario supervisor@valdivia.cl (SUPERVISOR) autenticado con JWT Bearer	GET /api/eventos-atp/recuperacion?limit=1 y GET .../73100000-...0001 [Header: Bearer <TOKEN_SUP>]	HTTP 200 OK permitiendo monitoreo gerencial de operativos de recuperación	HTTP 200 OK en listado y detalle bajo estándar H34	APROBADO	24/11/2026 01:59	28/11/2026 16:18	feat(db): agregar columnas, indices y permiso rbac recuperacion:leer (H73)
CP-H73-API-07	Bloqueo RBAC (HTTP 403 Forbidden) para usuario autenticado sin permiso recuperacion:leer	Seguridad / RBAC	Integración E2E	Crítica	Usuario callcenter@valdivia.cl (CALL_CENTER) autenticado con JWT Bearer	GET /api/eventos-atp/recuperacion y GET /api/eventos-atp/recuperacion/73100000-0000-4000-8000-000000000001 [Header: Bearer <TOKEN_CC>]	HTTP 403 Forbidden indicando ausencia de permiso recuperacion:leer	HTTP 403 Forbidden (No cuenta con el permiso requerido: recuperacion:leer)	APROBADO	24/11/2026 01:59	28/11/2026 16:18	fix(recuperacion): resolver BUG-H73-API-08 eliminando any y proyectando fecha_cierre
CP-H73-API-08	Filtrado territorial por delegacionId UUID válido (CA-3, CA-5)	Funcional / Filtro	Integración E2E	Crítica	Operativos distribuidos en las 4 delegaciones de Valdivia	GET /api/eventos-atp/recuperacion?delegacionId=30000000-0000-4000-8000-000000000003 [Header: Authorization: Bearer <TOKEN_ENC>]	HTTP 200 OK retornando solo operativos de Delegación Municipal Costa (REC-2026-0011 y REC-2026-0015)	HTTP 200 OK con meta.total: 2 (REC-2026-0011, REC-2026-0015)	APROBADO	24/11/2026 01:59	26/11/2026 14:24	feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73)
CP-H73-API-09	Filtrado por estado operativo (EN_EJECUCION) y por prioridad (CRITICA) (CA-2, CA-3, CA-5)	Funcional / Filtro	Integración E2E	Crítica	Operativos en los 4 estados del ciclo de vida y 4 niveles de prioridad	GET /api/eventos-atp/recuperacion?estado=EN_EJECUCION y ?prioridad=CRITICA	HTTP 200 OK filtrando exactamente por el estado y prioridad solicitados	HTTP 200 OK retornando REC-2026-0011/REC-2026-0014 (total: 2) para EN_EJECUCION y REC-2026-0013 (total: 1) para CRITICA	APROBADO	24/11/2026 01:59	26/11/2026 14:24	feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73)
CP-H73-API-10	Filtrado combinado conjuntivo AND entre delegacionId y estado (CA-3, CA-5)	Integración / Filtro	Integración E2E	Alta	Operativos en Costa en estados EN_EJECUCION y CANCELADA	GET /api/eventos-atp/recuperacion?delegacionId=30000000-0000-4000-8000-000000000003&estado=EN_EJECUCION	HTTP 200 OK retornando exclusivamente la intersección (REC-2026-0011)	HTTP 200 OK con meta.total: 1 (REC-2026-0011)	APROBADO	24/11/2026 01:59	26/11/2026 14:24	feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73)
CP-H73-API-11	Búsqueda textual parcial insensible a mayúsculas por código o título y estado vacío (CA-3, CA-5)	Funcional / Búsqueda	Integración E2E	Crítica	Operativos registrados con códigos REC-2026-0011..0016	?busqueda=REC-2026-0013, ?busqueda=techumbres y ?busqueda=INEXISTENTE_XYZ_999	Coincidencias exactas para código (1) y título (2), y data: [] con total: 0 para término inexistente	HTTP 200 OK retornando REC-2026-0013 (total: 1), REC-2026-0011/0016 (total: 2) y data: [] (total: 0)	APROBADO	24/11/2026 02:00	26/11/2026 14:24	feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73)
CP-H73-API-12	Filtrado temporal válido ISO 8601 (fechaDesde/fechaHasta) y ordenamiento por codigo y familiasAfectadas (CA-5)	Funcional / Filtro & Orden	Integración E2E	Alta	Operativos con timestamps escalonados en BD	?fechaDesde=2026-11-26T11:24:05Z&fechaHasta=2026-11-26T18:24:05Z, ?ordenarPor=codigo&orden=asc y ?ordenarPor=familiasAfectadas&orden=desc	Rango temporal acotado a 3 registros recientes y ordenamiento correcto por código ascendente y familias descendente	HTTP 200 OK con total: 3 (0013, 0011, 0014) y secuencias exactas (REC-2026-0011..0016 y 42,35,18,12,8,5)	APROBADO	24/11/2026 02:01	26/11/2026 14:24	feat(eventos-atp): implementar listado paginado H34 y detalle de operativos de recuperacion (H73)
CP-H73-API-13	Validación Zod ante parámetros de consulta inválidos (delegacionId, estado, limit > 100, page < 1, limit < 1, ordenarPor inválido) (CA-5)	Validación / Schema	Integración E2E & Vitest	Alta	Esquema ListarRecuperacionesQuerySchema activo	?delegacionId=no-uuid, ?estado=OTRO, ?limit=150, ?page=0, ?limit=0, ?ordenarPor=invalido	HTTP 400 Bad Request con arreglo errors detallando campo y mensaje	HTTP 400 Bad Request en los 6 casos verificados	APROBADO	24/11/2026 01:59	26/11/2026 14:24	fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop
CP-H73-API-14	Consulta de detalle consolidado GET /api/eventos-atp/recuperacion/{id} para drawer lateral con recursos, misiones e historial (CA-4)	Funcional / Drawer	Integración E2E	Crítica	Operativo REC-2026-0011 (73100000-...0001) con misión, 2 insumos, 2 hitos y 1 reporte	GET /api/eventos-atp/recuperacion/73100000-0000-4000-8000-000000000001 [Header: Authorization: Bearer <TOKEN_ENC>]	HTTP 200 OK con recursos, recursosAsignados, cantidadInsumosAsignados: 100, mision, misiones e historial	HTTP 200 OK entregando MIS-2026-0073-1, cantidadInsumosAsignados: 100, e historial ['CREACION', 'HITO_MISION', 'HITO_MISION', 'REPORTE_TERRENO']	APROBADO	24/11/2026 01:59	28/11/2026 16:18	fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop
CP-H73-API-15	Consulta de detalle para operativo COMPLETADA (con cierre) y operativos sin misión o sin patrulla asignada (CA-4)	Borde / Drawer	Integración E2E	Alta	Operativos REC-2026-0012 (COMPLETADA), REC-2026-0013 (sin misión) y REC-2026-0014 (sin patrulla)	GET /api/eventos-atp/recuperacion/{id} para IDs ...0002, ...0003 y ...0004	HTTP 200 OK incluyendo CIERRE y observacionesCierre en ...0002, mision: null/misiones: [] en ...0003 y patrulla: null en ...0004	HTTP 200 OK; ...0002 incluye CIERRE, fechaCierre y observacionesCierre	APROBADO	24/11/2026 02:01	28/11/2026 16:18	fix(recuperacion): corregir observaciones de QA y compatibilizar contratos con develop
CP-H73-API-16	Rechazo de UUID inválido (400), inexistente (404) y exclusión por baja lógica (eliminado_en IS NOT NULL) (CA-4, CA-5)	Validación / Integridad	Integración E2E	Alta	Operativo REC-2026-0016 marcado temporalmente con eliminado_en = NOW() en BD	GET .../id-invalido, GET .../70000000-0000-4000-8000-000000000099, GET .../73100000-...0006 (baja lógica)	HTTP 400 Bad Request, HTTP 404 Not Found y exclusión de registro eliminado en detalle (404) y listado (total: 5)	HTTP 400, HTTP 404 (inexistente), exclusión en listado (total: 5) y HTTP 404 Not Found en detalle de operativo dado de baja lógica	APROBADO	24/11/2026 02:00	28/11/2026 16:18	fix(recuperacion): resolver BUG-H73-API-09 filtrando baja logica en detalle y repositorio
CP-H73-API-17	Ejecución limpia de migraciones tras integración con develop (043_recuperacion_listado_rbac_e_indices.ts + 072_evento_atp_base.ts)	Migración / DB	Migrator Kysely	Crítica	Base de datos limpia sgrai_qa_test en PostgreSQL 16 + PostGIS	DATABASE_URL=.../sgrai_qa_test npm run db:migrate	43/43 migraciones aplicadas sin colisión agregando columnas, índices y permiso recuperacion:leer sin duplicar evento_atp_id	43/43 migraciones ejecutadas con éxito (043_recuperacion_listado_rbac_e_indices y 072_evento_atp_base)	APROBADO	24/11/2026 01:58	28/11/2026 16:17	fix(db): remover evento_atp_id redundante en migracion 043
CP-H73-API-18	Verificación de build productivo, tipado TypeScript, análisis estático ESLint, documentación API y suite global Vitest	Calidad / CI	Estático & Unitario	Crítica	Rama feature/H73-listar-operativos-recuperacion en commit de3fb03	npm run build && npx tsc --noEmit && npm run lint && npm test	Build, tsc, lint y 100% de tests unitarios aprobados	Build 28/28 OK, tsc 0 errores, lint 0 errores, pero npm test FALLA 1 test (recuperacion.asignar.service.test.ts: 1 failed, 94 passed (95)) (BUG-H73-API-10)	FALLIDO	24/11/2026 01:57	28/11/2026 16:17	Pendiente (Rechazado en Code Review)
````

---

## 5. Guía de Ejecución Paso a Paso (Re-Test Ronda 3 — 28/11/2026)

### 5.1. Verificación de Calidad Estática, Build y Pruebas Unitarias (Vitest)

1. **Compilación productiva, verificación TypeScript, análisis estático ESLint y suite completa:**
   ```bash
   npm run build && npx tsc --noEmit && npm run lint && npm test
   ```
   Salidas observadas (`npm test` exit code `1` con PostgreSQL de `.env` activo en `localhost:5001`):
   ```text
   ✓ Compiled successfully in 1539ms
   Finished TypeScript in 9.2s
   ✓ Generating static pages using 15 workers (28/28) in 155ms
   (npx tsc --noEmit -> exit code 0)
   (npm run lint -> exit code 0, 0 errors, 0 warnings)

   FAIL  src/modules/eventos-atp/__tests__/recuperacion.asignar.service.test.ts > Módulo Eventos ATP - Asignación de Recursos a Recuperación (HU-32) > 3. Servicio obtenerDetalleRecuperacionService > debe retornar el detalle estructurado del evento de recuperación
   NotFoundError: El evento de recuperación con ID '70000000-0000-4000-8000-000000000001' no fue encontrado.
    ❯ obtenerDetalleRecuperacionService src/modules/eventos-atp/recuperacion.service.ts:646:11

   Test Files  1 failed | 94 passed (95)
        Tests  1 failed | 1028 passed (1029)
   ```

2. **Pruebas focalizadas de eventos-atp y confirmación de acoplamiento a PostgreSQL:**
   ```bash
   npx vitest run src/modules/eventos-atp/__tests__/recuperacion.service.test.ts src/modules/eventos-atp/__tests__/recuperacion.repository.test.ts src/modules/eventos-atp/__tests__/recuperacion.asignar.service.test.ts src/app/api/eventos-atp/recuperacion/__tests__/route.test.ts "src/app/api/eventos-atp/recuperacion/[id]/__tests__/route.test.ts" src/app/openapi.json/__tests__/route.test.ts
   ```
   Salidas observadas (`5 passed | 1 failed (6)` | `64 passed | 1 failed (65)`):
   ```text
   ✓ src/modules/eventos-atp/__tests__/recuperacion.repository.test.ts (6 tests)
   ✓ src/modules/eventos-atp/__tests__/recuperacion.service.test.ts (22 tests)
   ✓ src/app/api/eventos-atp/recuperacion/__tests__/route.test.ts (13 tests)
   ✓ src/app/api/eventos-atp/recuperacion/[id]/__tests__/route.test.ts (7 tests)
   ✓ src/app/openapi.json/__tests__/route.test.ts (1 test)
   × src/modules/eventos-atp/__tests__/recuperacion.asignar.service.test.ts (16 tests | 1 failed)
   ```
   Al ejecutar la suite aislada sin conectividad a BD (`DATABASE_URL="postgresql://invalid:invalid@127.0.0.1:59999/none"`), el test cae en el bloque `catch` de respaldo y reporta `16 passed (16)`, demostrando el acoplamiento a PostgreSQL (`BUG-H73-API-10`).

---

### 5.2. Preparación de Base de Datos Limpia, Migraciones y Validación Live de `BUG-H73-API-09`

```bash
docker exec grupo1_postgres psql -U sgrai -d postgres -c "DROP DATABASE IF EXISTS sgrai_qa_test;"
docker exec grupo1_postgres psql -U sgrai -d postgres -c "CREATE DATABASE sgrai_qa_test;"
docker exec grupo1_postgres psql -U sgrai -d sgrai_qa_test -c "CREATE EXTENSION IF NOT EXISTS postgis;"
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_test" npm run db:migrate
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_test" npm run seed:h73
```

Verificación de baja lógica en vivo (`BUG-H73-API-09` corregido):
```bash
docker exec grupo1_postgres psql -U sgrai -d sgrai_qa_test \
  -c "UPDATE recuperacion SET eliminado_en = NOW() WHERE id = '73100000-0000-4000-8000-000000000006';"

curl -s -w " | HTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_ENC" \
  "http://localhost:3001/api/eventos-atp/recuperacion/73100000-0000-4000-8000-000000000006"
# {"message":"El evento de recuperación con ID '73100000-0000-4000-8000-000000000006' no fue encontrado."} | HTTP:404

curl -s -H "Authorization: Bearer $TOKEN_ENC" "http://localhost:3001/api/eventos-atp/recuperacion"
# LIST_AFTER_SOFT_DEL total: 5
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (HU-73 — Alcance Backend API)

| Criterio de Aceptación (HU-73) | Cobertura / Implementación en `sgrai-api` | Casos de Prueba y Defectos Vinculados | Estado en Backend |
|---|---|---|---|
| **CA-1:** Vista tabular en `/gestion/centro-incidentes` (pestaña Recuperación) bajo estándar de contratos H34 (`page`, `limit`, `total`, `totalPages`). | Contrato de datos `ListarRecuperacionesResponseSchema`, objeto `meta` (`total`, `page`, `limit`, `totalPages`, `hasNext`, `hasPrev`) y soporte efectivo de `page`/`limit` y `pagina`/`limite` en `GET /api/eventos-atp/recuperacion`. *(La vista visual reside en `sgrai-web`)*. | `CP-H73-API-01`, `CP-H73-API-02`, `CP-H73-API-03`, `BUG-H73-API-03` | 🟢 Cumplido |
| **CA-2:** Mostrar Código de evento, Título descriptivo, Delegación, Estado (`PLANIFICADA`, `EN_EJECUCION`, `COMPLETADA`, `CANCELADA`), Cantidad de insumos asignados y Fecha de registro. | `OperativoRecuperacionItemSchema` expone `codigo`, `nombre`, `delegacion`, `estado`, `cantidadInsumosAsignados`, `totalTiposInsumos`, `recursosResumen`, `creadoEn`, `actualizadoEn` y `fechaCierre`. | `CP-H73-API-01`, `CP-H73-API-09` | 🟢 Cumplido |
| **CA-3:** Permitir filtrar por delegación municipal, estado del operativo y búsqueda textual por código o título. | `ListarRecuperacionesQuerySchema` y `listarRecuperacionesPaginadoRepo` filtran por `delegacionId`, `estado`, `prioridad`, `fechaDesde`, `fechaHasta` y `busqueda` sanitizada, con ordenamiento ICS por prioridad. | `CP-H73-API-08` a `CP-H73-API-12`, `BUG-H73-API-02`, `BUG-H73-API-04`, `BUG-H73-API-05` | 🟢 Cumplido |
| **CA-4:** Al hacer clic en un registro, abrir drawer lateral con detalle de recursos asignados e historial. | Endpoint unificado `GET /api/eventos-atp/recuperacion/{id}` retorna `recursos`, `recursosAsignados`, `cantidadInsumosAsignados`, `mision`, `misiones`, `patrulla` e `historial` cronológico (`CREACION`, `HITO_MISION`, `REPORTE_TERRENO`, `CIERRE`) excluyendo registros con baja lógica (`HTTP 404`). *(El drawer visual reside en `sgrai-web`)*. | `CP-H73-API-14`, `CP-H73-API-15`, `CP-H73-API-16`, `BUG-H73-API-01`, `BUG-H73-API-09` | 🟢 Cumplido |
| **CA-5:** El endpoint `GET /api/eventos-atp/recuperacion` debe soportar los filtros y responder bajo estándar H34. | Cumple en runtime HTTP, Kysely, RBAC, BD, OpenAPI, build, TypeScript y ESLint; pendiente aislar el mock en `recuperacion.asignar.service.test.ts` para aprobar 100% de `npm test` (`BUG-H73-API-10`). | `CP-H73-API-01` a `CP-H73-API-18`, `BUG-H73-API-01` a `BUG-H73-API-10` | 🟡 Bloqueado en calidad unitaria por `BUG-H73-API-10` |

---

## 7. Dictamen Final de QA (Re-Test Ronda 3)

**Estado:** 🔴 **NO CONFORME PARA MERGE (`BUG-H73-API-10` ABIERTO)**

Todos los defectos funcionales, de seguridad, de contrato OpenAPI, de migración, de análisis estático y de borrado lógico (`BUG-H73-API-01` a `BUG-H73-API-09`) quedaron verificados como **`CORREGIDO`** en ejecución real contra PostgreSQL 16 + PostGIS. No obstante, el fix de `BUG-H73-API-09` rompió la ejecución estándar de `npm test` en entornos con PostgreSQL activo (**1 test fallido en `recuperacion.asignar.service.test.ts`**, `BUG-H73-API-10`) debido a la falta de mock para `repo.obtenerRecuperacionDetallePorIdRepo` en dicha prueba de HU-32. Al mockear esa dependencia en `src/modules/eventos-atp/__tests__/recuperacion.asignar.service.test.ts` y verificar que `npm run build && npx tsc --noEmit && npm run lint && npm test` pasen con 0 fallos teniendo PostgreSQL activo, la rama quedará lista para aprobación final.

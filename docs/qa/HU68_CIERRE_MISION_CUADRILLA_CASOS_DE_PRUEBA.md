# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-68 — Informe Técnico Final y Cierre de Misión de Cuadrilla en Terreno (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Misiones / Operaciones de Terreno y Despliegue (`sgrai-api` — `POST /api/misiones/[id]/cerrar`).  
> **Historia de Usuario:** HU-68 — *"Como Delegado de cuadrilla Quiero completar y enviar el informe técnico final de resolución de la emergencia desde la aplicación de terreno al culminar los trabajos. Para documentar las faenas ejecutadas, registrar los recursos materiales consumidos, transicionar la misión a estado completado y notificar al Centro de Mando que la cuadrilla vuelve a estar disponible."*  
> **Desarrollador Asignado:** zetastormy  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/H68-cierre-mision-cuadrilla`  
> **Commits Evaluados en la Rama:**  
> * `feat(db): agregar migracion 059 con horas_hombre, materiales_consumidos y permiso recursos:leer (HU-68)`  
> * `feat(socket): emitir mision:actualizada y cuadrilla:actualizada a salas encargado y mapa (HU-68)`  
> * `feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)`  
> * `test(misiones): agregar pruebas unitarias para cierre de mision de cuadrilla, migracion 059 y salas WebSocket (HU-68)`  
> * `docs(api): documentar endpoint POST /api/misiones/{id}/cerrar y migracion 059 en diccionario de datos (HU-68)`  
> * `fix(seed): resolver delegaciones por codigo y sembrar usuarios delegados de cuadrilla`  
> * `fix(evidencia): exponer adjuntos preliminares de incidente en detalle de incidente y mision (HU-43/HU-68)`  
> * `fix(kanban): persistir estado post-cierre cuadrilla y asegurar emision socket/redis`  
> * `docs(qa): agregar informe de auditoria tecnica y matriz de casos de prueba para HU-68`  
> * `fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06)`  
>  
> **Fecha de Auditoría Inicial:** 29/11/2026 00:32.  
> **Fecha de Re-Test y Certificación Final:** 30/11/2026 12:23.  
> **Estado de Certificación:** 🟢 **CERTIFICADO / APROBADO (100% Criterios de Aceptación Cumplidos — 6/6 Defectos Subsanados en Re-Test)**.

---

## 1. Resumen Ejecutivo de Auditoría Técnica y Re-Test

Tras ejecutar la auditoría integral de **Re-Test** sobre la rama `feature/H68-cierre-mision-cuadrilla` mediante inspección de código fuente, verificación de integración limpia contra `develop` (`0` commits de atraso y `0` conflictos de fusión), ejecución de migraciones Kysely (`npm run db:migrate` con migración renumerada `074_cierre_mision_cuadrilla_campos_reporte.ts`), generación de tipos Next.js y chequeo TypeScript (`npx next typegen && npx tsc --noEmit`), análisis estático ESLint (`npm run lint` con `0 errors` y `0 warnings`), ejecución completa de la suite Vitest (`112/112` archivos / `1165/1165` pruebas aprobadas, incluyendo `67/67` pruebas directas de HU-68) y pruebas vivas extremo a extremo contra PostgreSQL 16 y `sgrai-api` en puerto `3001` (incluyendo cierre concurrente en paralelo), se certifica el estado **APROBADO** al comprobarse la subsanación íntegra de los **6 defectos** detectados en la revisión inicial (`BUG-H68-API-01` a `BUG-H68-API-06`).

### Verificación de Correcciones en Re-Test (30/11/2026 12:23)
1. **Restricción de Cabecera `x-user-id` Fuera de Producción (`BUG-H68-API-01` — Resuelto):** En `src/app/api/misiones/[id]/cerrar/route.ts:47-48`, el fallback `x-user-id` quedó restringido a `process.env.NODE_ENV !== "production" ? request.headers.get("x-user-id") : null`. Verificado en la suite automatizada `src/app/api/misiones/[id]/cerrar/__tests__/route.test.ts` (`8/8` tests pass), incluyendo rechazo `HTTP 401 Unauthorized` en entorno `NODE_ENV=production` ante peticiones sin JWT.
2. **Protección Anti-IDOR en `adjunto`, Validación de Esquema URL y Eliminación de `try/catch` sobre `trx` (`BUG-H68-API-02` — Resuelto):** En `cerrarMisionCuadrillaRepo` (`src/modules/misiones/mision.repository.ts:3507-3622`), los adjuntos se consultan previamente con `.forUpdate()` validando existencia (`404 NotFoundError`), ausencia de reporte previo (`409 ConflictError`) y pertenencia al incidente (`403 ForbiddenError`), actualizando con condición defensiva `.where("reporte_terreno_id", "is", null)`. Se eliminaron los bloques `try/catch` silenciosos sobre `trx` y se aplica `URL_ADJUNTO_REGEX` en `AdjuntoReporteInputSchema`. Verificado en vivo con `HTTP 403 Forbidden` (adjunto ajeno), `HTTP 404 Not Found` (adjunto inexistente) y `HTTP 400 Bad Request` (`javascript:alert(1)`).
3. **Sincronización con `develop` y Renumeración de Migración a `074_` (`BUG-H68-API-03` — Resuelto):** `develop` integrado limpiamente (`git rev-list --left-right --count develop...HEAD` = `0 12`, `0` conflictos en `git merge-tree`), eliminadas las migraciones duplicadas `052_` y `058_` (preservando `051_` y `073_` de `develop`) y renumerada la migración de HU-68 a `074_cierre_mision_cuadrilla_campos_reporte.ts` junto con su test (`074_...test.ts`) y `docs/database/README.md`. Verificado con `npm run db:migrate` (código `0`).
4. **Bloqueo Pesimista sobre `cuadrilla` y Rechazo de Recursos en `EN_MANTENCION` (`BUG-H68-API-04` — Resuelto):** En `cerrarMisionCuadrillaRepo` (`src/modules/misiones/mision.repository.ts:3342-3346, 3644-3649`) se rechazan con `ConflictError` (`409 Conflict`) los insumos en estado `EN_MANTENCION` y se adquiere bloqueo `.forUpdate()` sobre `cuadrilla` (orden determinista `mision -> recurso -> cuadrilla`) antes de consultar `otraMisionActiva`. Verificado en vivo rechazando el consumo de `Cal Viva 20kg QA Mantencion` con `HTTP 409` (stock intacto en `20`) y ejecutando el cierre paralelo de `MIS-QA-H68-01` y `MIS-QA-H68-02`, donde la cuadrilla transicionó de manera determinista a `DISPONIBLE`.
5. **Validación Estricta de `horas_hombre >= 0.01` y Deduplicación Case-Insensitive de `recurso_id` (`BUG-H68-API-05` — Resuelto):** En `CerrarMisionCuadrillaBodySchema` (`src/modules/misiones/mision.schema.ts:1118`) y `CerrarMisionCuadrillaInputSchema` (`1300, 1330, 1393`) se exige mínimo efectivo `0.01` tras redondeo a 2 decimales y se normaliza `recursoId` con `.trim().toLowerCase()`. Verificado en vivo con `HTTP 400 Bad Request` tanto para `horas_hombre: 0.001` como para UUID repetido en minúsculas/mayúsculas.
6. **Eliminación de Broadcast Global y Paridad de Salas Memoria/Redis (`BUG-H68-API-06` — Resuelto):** En `src/lib/socket/index.ts:188-241, 278-280` se centralizó la emisión en `emitirEventoASalas` con `SALAS_INCIDENTE_ACTUALIZADO = ["sala:encargados", "encargado", "mapa"]` y `SALAS_RECURSO_ACTUALIZADO = ["encargado", "supervisor"]`, eliminando `(io as any).emit(...)` y asegurando simetría exacta entre Socket.io en memoria y Redis Pub/Sub. Verificado en `src/lib/socket/__tests__/socket-rooms.test.ts` (`4/4` tests pass).

| Métrica de Calidad | Auditoría Inicial (29/11/2026) | Re-Test Final (30/11/2026) | Observaciones Técnicas |
|---|:---:|:---:|---|
| **Total de Casos de Prueba en Matriz** | **26** | **26** | 6 Defectos Subsanados (`BUG-H68-API-01` a `06`) + 20 Casos Funcionales, RBAC, ICS, BD, OpenAPI y Automatización (`CP-H68-API-01` a `20`) |
| **Casos Aprobados / Corregidos** | **20** | **26** | 20 casos `APROBADO` + 6 defectos `CORREGIDO` en Re-Test (100% de cobertura backend) |
| **Defectos Abiertos / Fallidos (Open / Fail)** | **6** | **0** | 6/6 defectos subsanados (2 críticos, 2 altos, 2 medios) |
| **Casos Bloqueados (Blocked)** | **0** | **0** | Servicios locales PostgreSQL 16 (`:5001`), Redis (`:6001`) y `sgrai-api` (`:3001`) operativos |
| **Tasa de Aprobación Global (% Pass)** | **76.9%** | **100.0%** | Cumplimiento total de los criterios de aceptación backend de HU-68 para merge a `develop` |
| **Suite Directa HU-68 (Vitest)** | **59/59 tests pass** | **67/67 tests pass** | 10 archivos de prueba ejecutados en `1.33s` (+8 nuevos tests de regresión para `BUG-H68-API-01..06`) |
| **Suite Global del Repositorio (`npm test`)** | **987/987 tests pass** | **1165/1165 tests pass** | 112 archivos de prueba ejecutados en `9.93s` sin omisiones ni fallos |
| **Chequeo de Tipos y ESLint (`tsc` / `lint`)** | 0 errors / 1 warning | **0 errors / 0 warnings** | `npx next typegen && npx tsc --noEmit` limpio; `npm run lint` con `0 errors` y `0 warnings` |
| **Integración con `develop` y Migraciones** | 🔴 **13 conflictos / `052`/`058`** | 🟢 **0 conflictos / `074_`** | `0` commits atrás de `develop`, `0` conflictos en `git merge-tree` y `npm run db:migrate` limpio |

---

## 2. Registro Técnico de Defectos Subsanados

### `BUG-H68-API-01`: Bypass de Autenticación JWT y Escalación a Administrador en Producción mediante Cabecera `x-user-id`
* **Severidad:** **CRÍTICA** (Brecha de Seguridad de Autenticación / Suplantación de Identidad y Escalación de Privilegios).
* **Estado Post Re-Test (30/11/2026 12:23):** 🟢 **`CORREGIDO` Y CERTIFICADO**.
* **Archivo Afectado:** `src/app/api/misiones/[id]/cerrar/route.ts` (Líneas 45–49).
* **Descripción Técnica del Defecto Inicial:**  
  El Route Handler aceptaba incondicionalmente la cabecera `x-user-id` sin verificar `process.env.NODE_ENV !== "production"`, permitiendo que un cliente sin JWT suplantara al Administrador (`esAdmin = true`) y cerrara cualquier misión activa en producción.
* **Solución Aplicada y Verificada en Re-Test:**  
  Se restringió el fallback mediante `const headerUserId = process.env.NODE_ENV !== "production" ? request.headers.get("x-user-id") : null;`, alineado con `develop`. Verificado en `src/app/api/misiones/[id]/cerrar/__tests__/route.test.ts` (`8/8` tests pass) comprobando que bajo `NODE_ENV=production` se rechaza con `HTTP 401 Unauthorized` si no existe JWT válido.

---

### `BUG-H68-API-02`: Vulnerabilidad IDOR de Secuestro de Evidencia Multimedia (`adjunto`) entre Incidentes y Riesgo de Envenenamiento de Transacción PostgreSQL (`25P02`)
* **Severidad:** **CRÍTICA** (Integridad Forense de Evidencia / Control de Acceso Horizontal IDOR / Estabilidad Transaccional ACID).
* **Estado Post Re-Test (30/11/2026 12:23):** 🟢 **`CORREGIDO` Y CERTIFICADO**.
* **Archivos Afectados:**
  * `src/modules/misiones/mision.repository.ts` (Líneas 3454–3459, 3507–3622, 3765–3772)
  * `src/modules/misiones/mision.schema.ts` (Líneas 656–679)
* **Descripción Técnica del Defecto Inicial:**  
  La vinculación de `adjunto_ids` sobrescribía `reporte_terreno_id` e `incidente_id` sin validar propiedad ni ausencia de vínculo previo, permitiendo robar evidencias de incidentes ajenos. Asimismo, cinco bloques `try/catch` silenciosos sobre `trx` sin `SAVEPOINT` exponían la transacción al estado `25P02` y `AdjuntoReporteInputSchema.url` no validaba protocolo.
* **Solución Aplicada y Verificada en Re-Test:**  
  1. `cerrarMisionCuadrillaRepo` bloquea con `.forUpdate()` los adjuntos solicitados y valida existencia (`NotFoundError` / `404`), `reporte_terreno_id === null` (`ConflictError` / `409`) y coincidencia de `incidente_id` (`ForbiddenError` / `403`), actualizando con condición defensiva `.where("reporte_terreno_id", "is", null)`.
  2. Se eliminaron los bloques `try/catch` silenciosos sobre `trx` y se integró `URL_ADJUNTO_REGEX` (`/uploads/` o `http(s)://`) en `AdjuntoReporteInputSchema`.
  3. Verificado en vivo contra PostgreSQL 16: `HTTP 403` ante adjunto de `INC-QA-AJENO-99` (permaneciendo intacto en BD), `HTTP 404` ante UUID inexistente, `HTTP 400` ante `javascript:alert(1)`, y `HTTP 201` vinculando correctamente evidencia propia del incidente.

---

### `BUG-H68-API-03`: Desfase de 130 Commits con `develop`, 13 Conflictos de Fusión y Colisión/Duplicidad de Migraciones Kysely (`052_` vs `051_` y `058_` vs `073_`)
* **Severidad:** **ALTA** (Bloqueo de Integración Continua, Incumplimiento de Gitflow y Corrupción del Árbol de Migraciones).
* **Estado Post Re-Test (30/11/2026 12:23):** 🟢 **`CORREGIDO` Y CERTIFICADO**.
* **Archivos Afectados:**
  * `src/lib/db/migrations/074_cierre_mision_cuadrilla_campos_reporte.ts` (renumerada desde `059_`)
  * `src/lib/db/migrations/__tests__/074_cierre_mision_cuadrilla_campos_reporte.test.ts`
  * `docs/database/README.md`
* **Descripción Técnica del Defecto Inicial:**  
  La rama estaba 130 commits atrás de `develop` con 13 archivos en conflicto y duplicaba las migraciones `051_` (`052_`) y `073_` (`058_`).
* **Solución Aplicada y Verificada en Re-Test:**  
  Se integró `develop` limpiamente (`0` commits detrás, `0` conflictos en `git merge-tree --write-tree develop HEAD`), se removieron los duplicados `052_` y `058_`, y se renumeró la migración HU-68 a `074_cierre_mision_cuadrilla_campos_reporte.ts`. Verificado con `npm run db:migrate` (código `0`), `npx next typegen && npx tsc --noEmit` (`0 errors`) y `npm run lint` (`0 errors`, `0 warnings`).

---

### `BUG-H68-API-04`: Condición de Carrera (`READ COMMITTED`) en Liberación de Cuadrilla por Ausencia de Bloqueo sobre `cuadrilla` y Consumo Permitido de Recursos en Estado `EN_MANTENCION`
* **Severidad:** **ALTA** (Concurrencia Transaccional ICS / Integridad de Inventario Logístico).
* **Estado Post Re-Test (30/11/2026 12:23):** 🟢 **`CORREGIDO` Y CERTIFICADO**.
* **Archivo Afectado:** `src/modules/misiones/mision.repository.ts` (Líneas 3342–3346 y 3643–3678).
* **Descripción Técnica del Defecto Inicial:**  
  Al no bloquear la fila `cuadrilla` con `FOR UPDATE`, dos cierres simultáneos de misiones de la misma cuadrilla bajo `READ COMMITTED` podían dejarla atascada en `EN_MISION`. Además, se permitía descontar inventario de recursos en `EN_MANTENCION`.
* **Solución Aplicada y Verificada en Re-Test:**  
  1. Se incorporó validación explícita lanzando `ConflictError` (`409`) si `recurso.estado === "EN_MANTENCION"`. Verificado en vivo con `HTTP 409 Conflict` y stock preservado en `20`.
  2. Se añadió `SELECT ... FROM cuadrilla WHERE id = ... FOR UPDATE` (orden determinista `mision -> recurso -> cuadrilla`) previo a la verificación de `otraMisionActiva`. Verificado en vivo cerrando en paralelo `MIS-QA-H68-01` y `MIS-QA-H68-02`: ambas completaron con `HTTP 201` y la cuadrilla transicionó de forma determinista a `DISPONIBLE`.

---

### `BUG-H68-API-05`: Bypass de Validación Zod en `CerrarMisionCuadrillaInputSchema`: Redondeo de `horas_hombre` a `0.00` y Duplicidad Case-Sensitive en `materiales_consumidos[].recurso_id`
* **Severidad:** **MEDIA** (Validación de Contrato / Consistencia de Datos y Doble Descuento de Inventario).
* **Estado Post Re-Test (30/11/2026 12:23):** 🟢 **`CORREGIDO` Y CERTIFICADO**.
* **Archivo Afectado:** `src/modules/misiones/mision.schema.ts` (Líneas 1118, 1292–1306, 1326–1342, 1393).
* **Descripción Técnica del Defecto Inicial:**  
  `horas_hombre: 0.001` superaba la regla `> 0` y se redondeaba a `0.00` en `.transform()`; asimismo, la verificación de UUID duplicados en `materiales_consumidos` era sensible a mayúsculas/minúsculas permitiendo doble descuento del mismo recurso.
* **Solución Aplicada y Verificada en Re-Test:**  
  Se impuso mínimo `0.01` efectivo tras redondeo a 2 decimales en `CerrarMisionCuadrillaBodySchema` e `InputSchema`, y se normalizó `recursoId` con `.trim().toLowerCase()`. Verificado en vivo con `HTTP 400 Bad Request` en ambos escenarios y cubierto en `mision-cerrar.schema.test.ts` (`7/7` tests pass).

---

### `BUG-H68-API-06`: Exposición Global de Datos Internos en `notificarIncidenteActualizado` y Asimetría de Salas Redis/Memoria en `emitirRecursoActualizado`
* **Severidad:** **MEDIA** (Seguridad de Tiempo Real / Duplicación de Eventos / Consistencia Arquitectura WebSocket-Redis).
* **Estado Post Re-Test (30/11/2026 12:23):** 🟢 **`CORREGIDO` Y CERTIFICADO**.
* **Archivos Afectados:**
  * `src/lib/socket/index.ts` (Líneas 188–241 y 278–280)
  * `src/lib/socket/__tests__/socket-rooms.test.ts` (4 tests)
* **Descripción Técnica del Defecto Inicial:**  
  `notificarIncidenteActualizado` ejecutaba un broadcast global `(io as any).emit(...)` filtrando el reporte técnico interno a todos los sockets conectados, y `emitirRecursoActualizado` omitía la sala `supervisor` al publicar vía Redis Pub/Sub.
* **Solución Aplicada y Verificada en Re-Test:**  
  Se extrajo `emitirEventoASalas(rooms, event, payload)` utilizando `SALAS_INCIDENTE_ACTUALIZADO = ["sala:encargados", "encargado", "mapa"]` y `SALAS_RECURSO_ACTUALIZADO = ["encargado", "supervisor"]`, eliminando todo broadcast global y garantizando paridad estricta entre Socket.io en memoria y Redis Pub/Sub. Verificado en `socket-rooms.test.ts` (`4/4` tests pass).

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H68-API-01` | Bypass de autenticación JWT y escalación a Administrador en producción mediante cabecera `x-user-id` en `POST /api/misiones/{id}/cerrar` | Seguridad / Autenticación | Route Handler / Endpoint | Crítica | Entorno `NODE_ENV=production` y petición sin cabecera `Authorization: Bearer` inyectando UUID de Administrador en `x-user-id` | `POST /api/misiones/{id}/cerrar` con `-H "x-user-id: 00000000-0000-4000-8000-000000000001"` sin JWT en `route.test.ts` y verificación de `route.ts:47-48` | HTTP 401 Unauthorized (en producción `x-user-id` es ignorada y se exige JWT válido) | HTTP 401 Unauthorized verificado bajo `NODE_ENV=production` (`route.test.ts`, 8/8 tests pass); `x-user-id` restringida exclusivamente a entornos no productivos | CORREGIDO | 29/11/2026 00:30 | 30/11/2026 12:19 | fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06) |
| `BUG-H68-API-02` | Secuestro de evidencia multimedia (`adjunto`) de incidentes ajenos (IDOR), URLs no permitidas y envenenamiento de transacción PostgreSQL (`25P02`) | Seguridad / Integridad ACID | Repositorio / BD | Crítica | Adjunto `f6840000-...-0099` perteneciente a `INC-QA-AJENO-99`, UUID inexistente `f6840000-...-0777` y payload con `javascript:alert(1)` | `POST /api/misiones/f6830000-...-0001/cerrar` con `adjunto_ids` ajeno, `adjunto_ids` inexistente y `adjuntos[0].url: "javascript:alert(1)"` | HTTP 403 (adjunto ajeno), HTTP 404 (adjunto inexistente), HTTP 400 (URL inválida), sin `catch {}` mudos sobre `trx` | HTTP 403 Forbidden (adjunto ajeno intacto en BD), HTTP 404 Not Found (inexistente), HTTP 400 Bad Request (`URL_ADJUNTO_REGEX`) y bloques `catch {}` sobre `trx` eliminados | CORREGIDO | 29/11/2026 00:32 | 30/11/2026 12:23 | fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06) |
| `BUG-H68-API-03` | Desfase de 130 commits respecto a `develop`, 13 conflictos de fusión y duplicidad de migraciones Kysely (`052_` vs `051_` y `058_` vs `073_`) | Integración / Base de Datos | Control de Versiones / Migraciones | Alta | Rama `feature/H68-cierre-mision-cuadrilla` sincronizada con `develop` y migración renumerada a `074_` | `git rev-list --left-right --count develop...HEAD`, `git merge-tree --write-tree develop HEAD` y `npm run db:migrate` | `0` commits atrás de `develop`, `0` conflictos de fusión, sin duplicados `052_`/`058_` y migración `074_` aplicada limpiamente | `0 12` contra `develop`, `SIN CONFLICTOS DE FUSION CON DEVELOP` y `npm run db:migrate` exitoso reconciliando a `074_cierre_mision_cuadrilla_campos_reporte` | CORREGIDO | 29/11/2026 00:27 | 30/11/2026 12:19 | fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06) |
| `BUG-H68-API-04` | Condición de carrera (`READ COMMITTED`) en liberación de cuadrilla por falta de bloqueo pesimista sobre `cuadrilla` y consumo permitido de insumos en estado `EN_MANTENCION` | Concurrencia / Regla de Negocio ICS | Repositorio / BD | Alta | Recurso `f6820000-...-0002` en estado `EN_MANTENCION` (`stock: 20`) y cierre paralelo de `MIS-QA-H68-01` + `MIS-QA-H68-02` de la misma cuadrilla | Consumo de recurso `EN_MANTENCION` y dos `POST /cerrar` simultáneos en paralelo sobre la misma cuadrilla `f6810000-...-0001` | HTTP 409 Conflict ante recurso `EN_MANTENCION` (stock intacto en `20`) y transición determinista a `cuadrilla.estado = DISPONIBLE` tras cierre paralelo | HTTP 409 Conflict (`en estado EN_MANTENCION`, stock intacto `20`) y cierre paralelo exitoso (`201`/`201`) dejando `Cuadrilla QA H68 Alfa` en `DISPONIBLE` vía `FOR UPDATE` | CORREGIDO | 29/11/2026 00:32 | 30/11/2026 12:23 | fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06) |
| `BUG-H68-API-05` | Bypass de validación Zod en `CerrarMisionCuadrillaInputSchema`: `horas_hombre: 0.001` se redondea a `0.00` y duplicidad case-sensitive de `recurso_id` permite doble descuento | Validación / Esquema Zod | Schema / Repositorio | Media | Misión `f6830000-...-0001` en `EN_CURSO` y JWT de `delegado.kanban1@valdivia.cl` | `POST /api/misiones/f6830000-...-0001/cerrar` con `horas_hombre: 0.001` y con UUID repetido en minúsculas y mayúsculas | HTTP 400 Bad Request rechazando `horas_hombre < 0.01` y rechazando UUID duplicado case-insensitive | HTTP 400 Bad Request en ambos casos (`mayores o iguales a 0.01` y `No se permiten recursos duplicados`) verificados en vivo y en `mision-cerrar.schema.test.ts` | CORREGIDO | 29/11/2026 00:32 | 30/11/2026 12:23 | fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06) |
| `BUG-H68-API-06` | Broadcast global sin filtro de salas en `notificarIncidenteActualizado` (exposición de reporte interno) y omisión de sala `supervisor` en Redis para `emitirRecursoActualizado` | Tiempo Real / Seguridad WebSocket | Socket / Redis | Media | Emisores centralizados mediante `emitirEventoASalas` en `src/lib/socket/index.ts` | `npm test -- src/lib/socket/__tests__/socket-rooms.test.ts` e inspección de `src/lib/socket/index.ts:188-241, 278-280` | Cero llamadas a `(io as any).emit(...)` y paridad exacta memoria/Redis (`sala:encargados`, `encargado`, `mapa` y `encargado`, `supervisor`) | `socket-rooms.test.ts` aprueba `4/4` tests confirmando ausencia total de broadcast global y simetría exacta memoria/Redis en ambos emisores | CORREGIDO | 29/11/2026 00:26 | 30/11/2026 12:19 | fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06) |
| `CP-H68-API-01` | Cierre exitoso de misión de cuadrilla `EN_CURSO` con materiales consumidos, evidencia propia, horas hombre, GPS y derivación social (`201 Created`) | Funcional / Positiva | Integración / Endpoint | Crítica | Misión `MIS-QA-H68-01` (`EN_CURSO`), cuadrilla `Cuadrilla QA H68 Alfa`, recurso consumible con stock 40 (15 asignados), adjunto propio y JWT del delegado | `POST /api/misiones/f6830000-...-0001/cerrar` con `resumen_faenas` (>=15 chars), `materiales_consumidos` (15 sacos), `horas_hombre: 6.5`, `estado_terreno: "CONTROLADO"`, `adjunto_ids` propio, `requiere_asistencia_social: true`, GPS | HTTP 201 Created creando `reporte_terreno` (`REPORTE_CUADRILLA`), vinculando adjunto, actualizando `mision.estado = COMPLETADA`, `fecha_cierre`, hito `MISION_COMPLETADA` y descontando stock | HTTP 201 Created con `mision.estado: "COMPLETADA"`, `fechaCierre` ISO 8601, stock `40 -> 25` (`enUso: 0`), evidencia propia vinculada e hito `MISION_COMPLETADA` | APROBADO | 29/11/2026 00:32 | 30/11/2026 12:23 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-02` | Cierre exitoso de misión sin materiales consumidos (`materiales_consumidos: []`) y sin incidente asociado (`PREVENCION`), liberando cuadrilla a `DISPONIBLE` | Funcional / Regla ICS | Integración / Endpoint | Crítica | Misión preventiva (`incidente_id: null`, `EN_CURSO`) de `Cuadrilla QA H68 Alfa` | `POST /api/misiones/f6830000-...-0002/cerrar` con `materiales_consumidos: []`, `horas_hombre: 2.25`, `estado_terreno: "ESTABLE"` y JWT del delegado | HTTP 201 Created con `incidente: null`, `recursosActualizados: []`, `mision.estado: "COMPLETADA"` y `cuadrilla.estado: "DISPONIBLE"` al cerrar última misión | HTTP 201 Created; PostgreSQL confirma `mision.estado = COMPLETADA`, `cuadrilla.estado = DISPONIBLE`, `incidente = null` y `materiales_consumidos = []` | APROBADO | 29/11/2026 00:32 | 30/11/2026 12:23 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-03` | Desvinculación lógica automática en `cuadrilla_recurso` al agotar la totalidad de insumos asignados a la cuadrilla respetando `CHECK (cantidad_asignada > 0)` | Integridad / Base de Datos | Repositorio / Transacción | Alta | Asignación activa en `cuadrilla_recurso` (`cantidad_asignada: 15`) para recurso `Sacos de Arena QA H68` (`inventario: 40`, `en_uso: 15`) | Consumo de exactamente `15` unidades en `POST /api/misiones/f6830000-...-0001/cerrar` | `recurso.cantidad_inventario = 25`, `cantidad_en_uso = 0` y `cuadrilla_recurso.activo = false` con `desvinculado_en IS NOT NULL` sin violar constraint | Verificado en PostgreSQL: `recurso` en `25 / 0 / DISPONIBLE` y `cuadrilla_recurso` desvinculado lógicamente sin violar restricción | APROBADO | 29/11/2026 00:32 | 30/11/2026 12:23 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-04` | Preservación del incidente en estado `EN_ATENCION` sin cierre automático (evaluación final diferida a H86) y propagación de `requiere_asistencia_social = true` | Regla de Negocio ICS | Repositorio / BD | Crítica | Incidente `INC-QA-H68-01` en estado `EN_ATENCION` con `requiere_asistencia_social = false` | Cierre de `MIS-QA-H68-01` con `requiere_asistencia_social: true` | `incidente.estado` permanece en `EN_ATENCION` (`fecha_cierre` nulo) y `requiere_asistencia_social` se actualiza a `true` | Verificado en respuesta JSON y PostgreSQL: `INC-QA-H68-01` mantiene `estado = EN_ATENCION` con `requiere_asistencia_social = t` | APROBADO | 29/11/2026 00:32 | 30/11/2026 12:23 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-05` | Retención de `cuadrilla.estado = EN_MISION` cuando la cuadrilla posee otra misión activa simultánea pendiente | Regla de Negocio ICS | Repositorio / Integración | Alta | `Cuadrilla QA H68 Alfa` asignada simultáneamente a `MIS-QA-H68-01` y `MIS-QA-H68-02` (`EN_CURSO`) | Cierre de primera misión mientras la misión hermana continúa en `EN_CURSO` | HTTP 201 Created manteniendo `cuadrilla.estado = EN_MISION` hasta que finalice la última misión activa | HTTP 201 Created retornando `cuadrilla.estado: "EN_MISION"` en la primera finalización y `DISPONIBLE` al completar la última | APROBADO | 29/11/2026 00:32 | 30/11/2026 12:23 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-06` | Rechazo de petición sin credenciales de autenticación (`401 Unauthorized`) | Seguridad / Autenticación | Route Handler | Crítica | Petición sin cabeceras `Authorization` ni `x-user-id` | `POST /api/misiones/d1000000-...-0002/cerrar` sin cabeceras de autenticación | HTTP 401 Unauthorized con mensaje `"Se requiere cabecera de autenticación Authorization: Bearer <token>."` | HTTP 401 Unauthorized con el mensaje exacto esperado (en vivo y en `route.test.ts`) | APROBADO | 29/11/2026 00:30 | 30/11/2026 12:19 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-07` | Rechazo RBAC para usuario con rol sin permiso `misiones:terreno:ejecutar` (`403 Forbidden`) | Seguridad / RBAC | Route Handler / Auth | Crítica | JWT válido de usuario `callcenter@valdivia.cl` (rol `Call Center`) | `POST /api/misiones/d1000000-...-0002/cerrar` con `Authorization: Bearer <TOKEN_CALL>` | HTTP 403 Forbidden indicando ausencia del permiso `misiones:terreno:ejecutar` | HTTP 403 Forbidden: `{"message":"No cuenta con el permiso requerido: misiones:terreno:ejecutar"}` | APROBADO | 29/11/2026 00:30 | 30/11/2026 12:19 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-08` | Rechazo horizontal cuando un Delegado de Cuadrilla intenta cerrar la misión asignada a otra cuadrilla (`403 Forbidden`) | Seguridad / Autorización | Repositorio / Endpoint | Crítica | JWT válido de `delegado.kanban2@valdivia.cl` intentando cerrar misión de `Cuadrilla Aguas Lluvias Alfa` | `POST /api/misiones/d1000000-...-0002/cerrar` con `Authorization: Bearer <TOKEN_DEL2>` | HTTP 403 Forbidden bloqueando la operación y sin modificar la misión | HTTP 403 Forbidden: `{"message":"No está autorizado para enviar el informe técnico final ni cerrar una misión asignada a otra cuadrilla operativa."}` | APROBADO | 29/11/2026 00:30 | 30/11/2026 12:19 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-09` | Rechazo por identificador `id` de misión con formato UUID inválido y por cuerpo JSON malformado (`400 Bad Request`) | Validación / Contrato | Route Handler / Zod | Media | JWT válido de `delegado.kanban1@valdivia.cl` | `POST /api/misiones/no-es-uuid/cerrar` (`{}`) y `POST /api/misiones/d1000000-.../cerrar` (`{malformed`) | HTTP 400 Bad Request detallando error en campo `id` y error de parseo JSON respectivamente | HTTP 400 Bad Request en ambos casos con mensajes estructurados esperados | APROBADO | 29/11/2026 00:30 | 30/11/2026 12:19 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-10` | Rechazo de validación Zod ante `resumen_faenas` < 15 caracteres, `horas_hombre < 0.01`, `estado_terreno` inválido y coordenada GPS sin paridad (`400 Bad Request`) | Validación / Esquema Zod | Route Handler / Schema | Alta | JWT válido de `delegado.kanban1@valdivia.cl` | Payload `{"resumen_faenas":"Muy corto","horas_hombre":0,"estado_terreno":"INVALIDO","latitud":-39.81}` | HTTP 400 Bad Request reportando los 4 errores en `errors` (`resumen_faenas`, `horas_hombre`, `estado_terreno`, `longitud`) | HTTP 400 Bad Request devolviendo los 4 errores exactos en el arreglo `errors` | APROBADO | 29/11/2026 00:30 | 30/11/2026 12:23 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-11` | Rechazo por intento de consumir un recurso individual (vehículo o maquinaria con `es_individual = true`) (`400 Bad Request`) | Regla de Negocio / Inventario | Repositorio / Endpoint | Alta | Recurso `e1000000-...-0001` (`Motobomba Caudal 4"`, `es_individual = true`) | `POST /api/misiones/d1000000-...-0002/cerrar` con `materiales_consumidos: [{"recurso_id":"e1000000-...-0001","cantidad":1}]` | HTTP 400 Bad Request impidiendo descontar vehículos o maquinaria como insumo consumible | HTTP 400 Bad Request rechazando el consumo de maquinaria individual | APROBADO | 29/11/2026 00:30 | 30/11/2026 12:19 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-12` | Rechazo cuando un recurso consumido no existe (`404 Not Found`) o presenta stock insuficiente (`409 Conflict`) con rollback atómico | Integridad / Transacción | Repositorio / Endpoint | Alta | Recurso inexistente `b9999999-...-0099` y recurso `Sacos de Arena de Contención Fluvial` con `stock: 240` | Envío de `recurso_id` inexistente y envío de `cantidad: 9999` sobre `e1000000-...-0004` | HTTP 404 Not Found para recurso inexistente y HTTP 409 Conflict por stock insuficiente sin alterar misión ni stock | HTTP 404 Not Found y HTTP 409 Conflict con integridad y rollback atómico verificados | APROBADO | 29/11/2026 00:30 | 30/11/2026 12:19 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-13` | Rechazo de cierre sobre misión sin cuadrilla asignada (`VERIFICACION`), misión en estado `DESPACHADA` y doble cierre de misión `COMPLETADA` (`409 Conflict`) | Regla de Negocio / Concurrencia | Repositorio / Endpoint | Crítica | Misiones `VERIFICACION`, `DESPACHADA` y `COMPLETADA` | `POST /api/misiones/{id}/cerrar` sobre los 3 estados no permitidos | HTTP 409 Conflict con mensajes específicos para falta de cuadrilla, estado `DESPACHADA` y misión ya completada | HTTP 409 Conflict exacto en los 3 escenarios bloqueando toda transición indebida (`mision-cerrar.repository.test.ts`, 13/13 pass) | APROBADO | 29/11/2026 00:32 | 30/11/2026 12:19 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-14` | Exposición del informe técnico final de cuadrilla, hito `MISION_COMPLETADA`, `horasHombre`, `materialesConsumidos` y `evaluaciones.reporteCuadrillaEnviado` en `GET /api/misiones/{id}` | Funcional / Trazabilidad | Servicio / Endpoint | Alta | Misión cerrada y permiso `misiones:terreno:ejecutar` habilitado en `GET /api/misiones/[id]` | `GET /api/misiones/{id}` con JWT del delegado y `src/app/api/misiones/[id]/__tests__/route.test.ts` | HTTP 200 OK exponiendo `estado: COMPLETADA`, `evaluaciones.reporteCuadrillaEnviado: true`, `bitacoraTiempos` con `MISION_COMPLETADA` y `reportesTerreno` completo | HTTP 200 OK y `8/8` tests en `GET /api/misiones/[id]` aprobados | APROBADO | 29/11/2026 00:32 | 30/11/2026 12:19 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-15` | Proyección persistente post-cierre en Kanban (`GET /api/incidentes`): `faenasCuadrillaCompletadas`, `estadoTerrenoFinal`, `horasHombreRegistradas` y `totalReportesTerreno` | Funcional / Integración Kanban | Repositorio / Servicio | Alta | Incidente `EN_ATENCION` con misión de cuadrilla cerrada | `GET /api/incidentes` y suites `incidente-kanban.schema.test.ts` + `incidente-kanban.service.test.ts` | HTTP 200 OK manteniendo `estado: "EN_ATENCION"` con indicadores de cierre de cuadrilla proyectados | `12/12` tests de schema y `9/9` tests de servicio Kanban aprobados junto a verificación en vivo | APROBADO | 29/11/2026 00:32 | 30/11/2026 12:19 | fix(kanban): persistir estado post-cierre cuadrilla y asegurar emision socket/redis |
| `CP-H68-API-16` | Emisión de eventos WebSocket `mision:actualizada`, `incidente:actualizado`, `cuadrilla:actualizada` y `recurso:actualizado` hacia salas `encargado` y `mapa`, y tolerancia a fallos de Socket/Redis | Tiempo Real / Robustez | Servicio / Socket | Alta | Pruebas unitarias en `mision-cerrar.service.test.ts` y `socket-rooms.test.ts` | `npm test -- src/modules/misiones/__tests__/mision-cerrar.service.test.ts src/lib/socket/__tests__/socket-rooms.test.ts` | Emisión simétrica de los 4 eventos hacia salas autorizadas sin broadcast global y sin abortar HTTP ante fallo de Redis/Socket | `7/7` pruebas aprobadas (`3` en servicio de cierre + `4` en salas WebSocket con simetría memoria/Redis verificada) | APROBADO | 29/11/2026 00:28 | 30/11/2026 12:19 | feat(socket): emitir mision:actualizada y cuadrilla:actualizada a salas encargado y mapa (HU-68) |
| `CP-H68-API-17` | Migración `074_cierre_mision_cuadrilla_campos_reporte.ts`: creación de `horas_hombre`, `materiales_consumidos`, constraint `chk_reporte_terreno_horas_hombre` y permisos RBAC | Base de Datos / Esquema | Migración / PostgreSQL | Alta | PostgreSQL 16 sincronizado con `develop` y migración `074_` | `npm run db:migrate` y `npm test -- src/lib/db/migrations/__tests__/074_cierre_mision_cuadrilla_campos_reporte.test.ts` | Columnas `horas_hombre` (`NUMERIC(6,2)`), `materiales_consumidos` (`JSONB`) y permisos `misiones:terreno:ejecutar` + `recursos:leer` activos | Migración `074_` aplicada sin errores y `2/2` tests unitarios aprobados | APROBADO | 29/11/2026 00:29 | 30/11/2026 12:19 | fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06) |
| `CP-H68-API-18` | Registro del contrato OpenAPI 3.0 para `POST /api/misiones/{id}/cerrar` y esquemas `CerrarMisionCuadrillaBody`, `CerrarMisionCuadrillaResponse` y `RecursoConsumidoActualizado` | Contrato API / OpenAPI | Especificación OpenAPI | Alta | Servidor en puerto `3001` y generador en `src/lib/openapi/index.ts` | `GET http://localhost:3001/openapi.json` y `npm test -- src/app/openapi.json/__tests__/route.test.ts` | Ruta `/api/misiones/{id}/cerrar` documentada con `BearerAuth`, respuestas `201`, `400`, `401`, `403`, `404`, `409`, `500` y `horas_hombre >= 0.01` | `GET /openapi.json` expone el path y sus componentes actualizados; test de contrato OpenAPI aprobado (`1/1`) | APROBADO | 29/11/2026 00:29 | 30/11/2026 12:19 | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-19` | Documentación técnica del endpoint `POST /api/misiones/{id}/cerrar`, eventos en tiempo real y diccionario de datos en `docs/api/misiones.md`, `docs/api/incidentes.md` y `docs/database/README.md` | Documentación | Documentación Técnica | Media | Archivos de documentación actualizados en la rama | Inspección de `docs/api/misiones.md`, `docs/api/incidentes.md` y `docs/database/README.md` | Reglas de negocio ICS, payload, errores HTTP, eventos WebSocket y migración `074` documentados | Documentación técnica y diccionario de datos actualizados (incluyendo referencia a migración `074`) | APROBADO | 29/11/2026 00:26 | 30/11/2026 12:18 | docs(api): documentar endpoint POST /api/misiones/{id}/cerrar y migracion 059 en diccionario de datos (HU-68) |
| `CP-H68-API-20` | Ejecución completa de suites automatizadas Vitest (HU-68 y global), chequeo de tipos TypeScript y ESLint | Automatización / Calidad Estática | Unit / Service / Route / Repo | Alta | Entorno Vitest, TypeScript y ESLint en `sgrai-api` | Suite directa HU-68 (10 archivos), `npm test`, `npm run lint` y `npx next typegen && npx tsc --noEmit` | 100% de pruebas unitarias aprobadas sin errores de tipos ni errores/warnings de ESLint | `67/67` tests HU-68 (`10` archivos), `1165/1165` tests globales (`112` archivos en `9.93s`), `tsc --noEmit` con `0` errores y `eslint` con `0` errores y `0` warnings | APROBADO | 29/11/2026 00:28 | 30/11/2026 12:21 | test(misiones): agregar pruebas unitarias para cierre de mision de cuadrilla, migracion 059 y salas WebSocket (HU-68) |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H68-API-01	Bypass de autenticación JWT y escalación a Administrador en producción mediante cabecera x-user-id en POST /api/misiones/{id}/cerrar	Seguridad / Autenticación	Route Handler / Endpoint	Crítica	Entorno NODE_ENV=production y petición sin cabecera Authorization: Bearer inyectando UUID de Administrador en x-user-id	POST /api/misiones/{id}/cerrar con -H "x-user-id: 00000000-0000-4000-8000-000000000001" sin JWT en route.test.ts y verificación de route.ts:47-48	HTTP 401 Unauthorized (en producción x-user-id es ignorada y se exige JWT válido)	HTTP 401 Unauthorized verificado bajo NODE_ENV=production (route.test.ts, 8/8 tests pass); x-user-id restringida exclusivamente a entornos no productivos	CORREGIDO	29/11/2026 00:30	30/11/2026 12:19	fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06)
BUG-H68-API-02	Secuestro de evidencia multimedia (adjunto) de incidentes ajenos (IDOR), URLs no permitidas y envenenamiento de transacción PostgreSQL (25P02)	Seguridad / Integridad ACID	Repositorio / BD	Crítica	Adjunto f6840000-...-0099 perteneciente a INC-QA-AJENO-99, UUID inexistente f6840000-...-0777 y payload con javascript:alert(1)	POST /api/misiones/f6830000-...-0001/cerrar con adjunto_ids ajeno, adjunto_ids inexistente y adjuntos[0].url: "javascript:alert(1)"	HTTP 403 (adjunto ajeno), HTTP 404 (adjunto inexistente), HTTP 400 (URL inválida), sin catch {} mudos sobre trx	HTTP 403 Forbidden (adjunto ajeno intacto en BD), HTTP 404 Not Found (inexistente), HTTP 400 Bad Request (URL_ADJUNTO_REGEX) y bloques catch {} sobre trx eliminados	CORREGIDO	29/11/2026 00:32	30/11/2026 12:23	fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06)
BUG-H68-API-03	Desfase de 130 commits respecto a develop, 13 conflictos de fusión y duplicidad de migraciones Kysely (052_ vs 051_ y 058_ vs 073_)	Integración / Base de Datos	Control de Versiones / Migraciones	Alta	Rama feature/H68-cierre-mision-cuadrilla sincronizada con develop y migración renumerada a 074_	git rev-list --left-right --count develop...HEAD, git merge-tree --write-tree develop HEAD y npm run db:migrate	0 commits atrás de develop, 0 conflictos de fusión, sin duplicados 052_/058_ y migración 074_ aplicada limpiamente	0 12 contra develop, SIN CONFLICTOS DE FUSION CON DEVELOP y npm run db:migrate exitoso reconciliando a 074_cierre_mision_cuadrilla_campos_reporte	CORREGIDO	29/11/2026 00:27	30/11/2026 12:19	fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06)
BUG-H68-API-04	Condición de carrera (READ COMMITTED) en liberación de cuadrilla por falta de bloqueo pesimista sobre cuadrilla y consumo permitido de insumos en estado EN_MANTENCION	Concurrencia / Regla de Negocio ICS	Repositorio / BD	Alta	Recurso f6820000-...-0002 en estado EN_MANTENCION (stock: 20) y cierre paralelo de MIS-QA-H68-01 + MIS-QA-H68-02 de la misma cuadrilla	Consumo de recurso EN_MANTENCION y dos POST /cerrar simultáneos en paralelo sobre la misma cuadrilla f6810000-...-0001	HTTP 409 Conflict ante recurso EN_MANTENCION (stock intacto en 20) y transición determinista a cuadrilla.estado = DISPONIBLE tras cierre paralelo	HTTP 409 Conflict (en estado EN_MANTENCION, stock intacto 20) y cierre paralelo exitoso (201/201) dejando Cuadrilla QA H68 Alfa en DISPONIBLE vía FOR UPDATE	CORREGIDO	29/11/2026 00:32	30/11/2026 12:23	fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06)
BUG-H68-API-05	Bypass de validación Zod en CerrarMisionCuadrillaInputSchema: horas_hombre: 0.001 se redondea a 0.00 y duplicidad case-sensitive de recurso_id permite doble descuento	Validación / Esquema Zod	Schema / Repositorio	Media	Misión f6830000-...-0001 en EN_CURSO y JWT de delegado.kanban1@valdivia.cl	POST /api/misiones/f6830000-...-0001/cerrar con horas_hombre: 0.001 y con UUID repetido en minúsculas y mayúsculas	HTTP 400 Bad Request rechazando horas_hombre < 0.01 y rechazando UUID duplicado case-insensitive	HTTP 400 Bad Request en ambos casos (mayores o iguales a 0.01 y No se permiten recursos duplicados) verificados en vivo y en mision-cerrar.schema.test.ts	CORREGIDO	29/11/2026 00:32	30/11/2026 12:23	fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06)
BUG-H68-API-06	Broadcast global sin filtro de salas en notificarIncidenteActualizado (exposición de reporte interno) y omisión de sala supervisor en Redis para emitirRecursoActualizado	Tiempo Real / Seguridad WebSocket	Socket / Redis	Media	Emisores centralizados mediante emitirEventoASalas en src/lib/socket/index.ts	npm test -- src/lib/socket/__tests__/socket-rooms.test.ts e inspección de src/lib/socket/index.ts:188-241, 278-280	Cero llamadas a (io as any).emit(...) y paridad exacta memoria/Redis (sala:encargados, encargado, mapa y encargado, supervisor)	socket-rooms.test.ts aprueba 4/4 tests confirmando ausencia total de broadcast global y simetría exacta memoria/Redis en ambos emisores	CORREGIDO	29/11/2026 00:26	30/11/2026 12:19	fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06)
CP-H68-API-01	Cierre exitoso de misión de cuadrilla EN_CURSO con materiales consumidos, evidencia propia, horas hombre, GPS y derivación social (201 Created)	Funcional / Positiva	Integración / Endpoint	Crítica	Misión MIS-QA-H68-01 (EN_CURSO), cuadrilla Cuadrilla QA H68 Alfa, recurso consumible con stock 40 (15 asignados), adjunto propio y JWT del delegado	POST /api/misiones/f6830000-...-0001/cerrar con resumen_faenas (>=15 chars), materiales_consumidos (15 sacos), horas_hombre: 6.5, estado_terreno: "CONTROLADO", adjunto_ids propio, requiere_asistencia_social: true, GPS	HTTP 201 Created creando reporte_terreno (REPORTE_CUADRILLA), vinculando adjunto, actualizando mision.estado = COMPLETADA, fecha_cierre, hito MISION_COMPLETADA y descontando stock	HTTP 201 Created con mision.estado: "COMPLETADA", fechaCierre ISO 8601, stock 40 -> 25 (enUso: 0), evidencia propia vinculada e hito MISION_COMPLETADA	APROBADO	29/11/2026 00:32	30/11/2026 12:23	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-02	Cierre exitoso de misión sin materiales consumidos (materiales_consumidos: []) y sin incidente asociado (PREVENCION), liberando cuadrilla a DISPONIBLE	Funcional / Regla ICS	Integración / Endpoint	Crítica	Misión preventiva (incidente_id: null, EN_CURSO) de Cuadrilla QA H68 Alfa	POST /api/misiones/f6830000-...-0002/cerrar con materiales_consumidos: [], horas_hombre: 2.25, estado_terreno: "ESTABLE" y JWT del delegado	HTTP 201 Created con incidente: null, recursosActualizados: [], mision.estado: "COMPLETADA" y cuadrilla.estado: "DISPONIBLE" al cerrar última misión	HTTP 201 Created; PostgreSQL confirma mision.estado = COMPLETADA, cuadrilla.estado = DISPONIBLE, incidente = null y materiales_consumidos = []	APROBADO	29/11/2026 00:32	30/11/2026 12:23	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-03	Desvinculación lógica automática en cuadrilla_recurso al agotar la totalidad de insumos asignados a la cuadrilla respetando CHECK (cantidad_asignada > 0)	Integridad / Base de Datos	Repositorio / Transacción	Alta	Asignación activa en cuadrilla_recurso (cantidad_asignada: 15) para recurso Sacos de Arena QA H68 (inventario: 40, en_uso: 15)	Consumo de exactamente 15 unidades en POST /api/misiones/f6830000-...-0001/cerrar	recurso.cantidad_inventario = 25, cantidad_en_uso = 0 y cuadrilla_recurso.activo = false con desvinculado_en IS NOT NULL sin violar constraint	Verificado en PostgreSQL: recurso en 25 / 0 / DISPONIBLE y cuadrilla_recurso desvinculado lógicamente sin violar restricción	APROBADO	29/11/2026 00:32	30/11/2026 12:23	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-04	Preservación del incidente en estado EN_ATENCION sin cierre automático (evaluación final diferida a H86) y propagación de requiere_asistencia_social = true	Regla de Negocio ICS	Repositorio / BD	Crítica	Incidente INC-QA-H68-01 en estado EN_ATENCION con requiere_asistencia_social = false	Cierre de MIS-QA-H68-01 con requiere_asistencia_social: true	incidente.estado permanece en EN_ATENCION (fecha_cierre nulo) y requiere_asistencia_social se actualiza a true	Verificado en respuesta JSON y PostgreSQL: INC-QA-H68-01 mantiene estado = EN_ATENCION con requiere_asistencia_social = t	APROBADO	29/11/2026 00:32	30/11/2026 12:23	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-05	Retención de cuadrilla.estado = EN_MISION cuando la cuadrilla posee otra misión activa simultánea pendiente	Regla de Negocio ICS	Repositorio / Integración	Alta	Cuadrilla QA H68 Alfa asignada simultáneamente a MIS-QA-H68-01 y MIS-QA-H68-02 (EN_CURSO)	Cierre de primera misión mientras la misión hermana continúa en EN_CURSO	HTTP 201 Created manteniendo cuadrilla.estado = EN_MISION hasta que finalice la última misión activa	HTTP 201 Created retornando cuadrilla.estado: "EN_MISION" en la primera finalización y DISPONIBLE al completar la última	APROBADO	29/11/2026 00:32	30/11/2026 12:23	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-06	Rechazo de petición sin credenciales de autenticación (401 Unauthorized)	Seguridad / Autenticación	Route Handler	Crítica	Petición sin cabeceras Authorization ni x-user-id	POST /api/misiones/d1000000-...-0002/cerrar sin cabeceras de autenticación	HTTP 401 Unauthorized con mensaje "Se requiere cabecera de autenticación Authorization: Bearer <token>."	HTTP 401 Unauthorized con el mensaje exacto esperado (en vivo y en route.test.ts)	APROBADO	29/11/2026 00:30	30/11/2026 12:19	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-07	Rechazo RBAC para usuario con rol sin permiso misiones:terreno:ejecutar (403 Forbidden)	Seguridad / RBAC	Route Handler / Auth	Crítica	JWT válido de usuario callcenter@valdivia.cl (rol Call Center)	POST /api/misiones/d1000000-...-0002/cerrar con Authorization: Bearer <TOKEN_CALL>	HTTP 403 Forbidden indicando ausencia del permiso misiones:terreno:ejecutar	HTTP 403 Forbidden: {"message":"No cuenta con el permiso requerido: misiones:terreno:ejecutar"}	APROBADO	29/11/2026 00:30	30/11/2026 12:19	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-08	Rechazo horizontal cuando un Delegado de Cuadrilla intenta cerrar la misión asignada a otra cuadrilla (403 Forbidden)	Seguridad / Autorización	Repositorio / Endpoint	Crítica	JWT válido de delegado.kanban2@valdivia.cl intentando cerrar misión de Cuadrilla Aguas Lluvias Alfa	POST /api/misiones/d1000000-...-0002/cerrar con Authorization: Bearer <TOKEN_DEL2>	HTTP 403 Forbidden bloqueando la operación y sin modificar la misión	HTTP 403 Forbidden: {"message":"No está autorizado para enviar el informe técnico final ni cerrar una misión asignada a otra cuadrilla operativa."}	APROBADO	29/11/2026 00:30	30/11/2026 12:19	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-09	Rechazo por identificador id de misión con formato UUID inválido y por cuerpo JSON malformado (400 Bad Request)	Validación / Contrato	Route Handler / Zod	Media	JWT válido de delegado.kanban1@valdivia.cl	POST /api/misiones/no-es-uuid/cerrar ({}) y POST /api/misiones/d1000000-.../cerrar ({malformed)	HTTP 400 Bad Request detallando error en campo id y error de parseo JSON respectivamente	HTTP 400 Bad Request en ambos casos con mensajes estructurados esperados	APROBADO	29/11/2026 00:30	30/11/2026 12:19	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-10	Rechazo de validación Zod ante resumen_faenas < 15 caracteres, horas_hombre < 0.01, estado_terreno inválido y coordenada GPS sin paridad (400 Bad Request)	Validación / Esquema Zod	Route Handler / Schema	Alta	JWT válido de delegado.kanban1@valdivia.cl	Payload {"resumen_faenas":"Muy corto","horas_hombre":0,"estado_terreno":"INVALIDO","latitud":-39.81}	HTTP 400 Bad Request reportando los 4 errores en errors (resumen_faenas, horas_hombre, estado_terreno, longitud)	HTTP 400 Bad Request devolviendo los 4 errores exactos en el arreglo errors	APROBADO	29/11/2026 00:30	30/11/2026 12:23	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-11	Rechazo por intento de consumir un recurso individual (vehículo o maquinaria con es_individual = true) (400 Bad Request)	Regla de Negocio / Inventario	Repositorio / Endpoint	Alta	Recurso e1000000-...-0001 (Motobomba Caudal 4", es_individual = true)	POST /api/misiones/d1000000-...-0002/cerrar con materiales_consumidos: [{"recurso_id":"e1000000-...-0001","cantidad":1}]	HTTP 400 Bad Request impidiendo descontar vehículos o maquinaria como insumo consumible	HTTP 400 Bad Request rechazando el consumo de maquinaria individual	APROBADO	29/11/2026 00:30	30/11/2026 12:19	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-12	Rechazo cuando un recurso consumido no existe (404 Not Found) o presenta stock insuficiente (409 Conflict) con rollback atómico	Integridad / Transacción	Repositorio / Endpoint	Alta	Recurso inexistente b9999999-...-0099 y recurso Sacos de Arena de Contención Fluvial con stock: 240	Envío de recurso_id inexistente y envío de cantidad: 9999 sobre e1000000-...-0004	HTTP 404 Not Found para recurso inexistente y HTTP 409 Conflict por stock insuficiente sin alterar misión ni stock	HTTP 404 Not Found y HTTP 409 Conflict con integridad y rollback atómico verificados	APROBADO	29/11/2026 00:30	30/11/2026 12:19	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-13	Rechazo de cierre sobre misión sin cuadrilla asignada (VERIFICACION), misión en estado DESPACHADA y doble cierre de misión COMPLETADA (409 Conflict)	Regla de Negocio / Concurrencia	Repositorio / Endpoint	Crítica	Misiones VERIFICACION, DESPACHADA y COMPLETADA	POST /api/misiones/{id}/cerrar sobre los 3 estados no permitidos	HTTP 409 Conflict con mensajes específicos para falta de cuadrilla, estado DESPACHADA y misión ya completada	HTTP 409 Conflict exacto en los 3 escenarios bloqueando toda transición indebida (mision-cerrar.repository.test.ts, 13/13 pass)	APROBADO	29/11/2026 00:32	30/11/2026 12:19	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-14	Exposición del informe técnico final de cuadrilla, hito MISION_COMPLETADA, horasHombre, materialesConsumidos y evaluaciones.reporteCuadrillaEnviado en GET /api/misiones/{id}	Funcional / Trazabilidad	Servicio / Endpoint	Alta	Misión cerrada y permiso misiones:terreno:ejecutar habilitado en GET /api/misiones/[id]	GET /api/misiones/{id} con JWT del delegado y src/app/api/misiones/[id]/__tests__/route.test.ts	HTTP 200 OK exponiendo estado: COMPLETADA, evaluaciones.reporteCuadrillaEnviado: true, bitacoraTiempos con MISION_COMPLETADA y reportesTerreno completo	HTTP 200 OK y 8/8 tests en GET /api/misiones/[id] aprobados	APROBADO	29/11/2026 00:32	30/11/2026 12:19	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-15	Proyección persistente post-cierre en Kanban (GET /api/incidentes): faenasCuadrillaCompletadas, estadoTerrenoFinal, horasHombreRegistradas y totalReportesTerreno	Funcional / Integración Kanban	Repositorio / Servicio	Alta	Incidente EN_ATENCION con misión de cuadrilla cerrada	GET /api/incidentes y suites incidente-kanban.schema.test.ts + incidente-kanban.service.test.ts	HTTP 200 OK manteniendo estado: "EN_ATENCION" con indicadores de cierre de cuadrilla proyectados	12/12 tests de schema y 9/9 tests de servicio Kanban aprobados junto a verificación en vivo	APROBADO	29/11/2026 00:32	30/11/2026 12:19	fix(kanban): persistir estado post-cierre cuadrilla y asegurar emision socket/redis
CP-H68-API-16	Emisión de eventos WebSocket mision:actualizada, incidente:actualizado, cuadrilla:actualizada y recurso:actualizado hacia salas encargado y mapa, y tolerancia a fallos de Socket/Redis	Tiempo Real / Robustez	Servicio / Socket	Alta	Pruebas unitarias en mision-cerrar.service.test.ts y socket-rooms.test.ts	npm test -- src/modules/misiones/__tests__/mision-cerrar.service.test.ts src/lib/socket/__tests__/socket-rooms.test.ts	Emisión simétrica de los 4 eventos hacia salas autorizadas sin broadcast global y sin abortar HTTP ante fallo de Redis/Socket	7/7 pruebas aprobadas (3 en servicio de cierre + 4 en salas WebSocket con simetría memoria/Redis verificada)	APROBADO	29/11/2026 00:28	30/11/2026 12:19	feat(socket): emitir mision:actualizada y cuadrilla:actualizada a salas encargado y mapa (HU-68)
CP-H68-API-17	Migración 074_cierre_mision_cuadrilla_campos_reporte.ts: creación de horas_hombre, materiales_consumidos, constraint chk_reporte_terreno_horas_hombre y permisos RBAC	Base de Datos / Esquema	Migración / PostgreSQL	Alta	PostgreSQL 16 sincronizado con develop y migración 074_	npm run db:migrate y npm test -- src/lib/db/migrations/__tests__/074_cierre_mision_cuadrilla_campos_reporte.test.ts	Columnas horas_hombre (NUMERIC(6,2)), materiales_consumidos (JSONB) y permisos misiones:terreno:ejecutar + recursos:leer activos	Migración 074_ aplicada sin errores y 2/2 tests unitarios aprobados	APROBADO	29/11/2026 00:29	30/11/2026 12:19	fix(misiones): resolver observaciones QA de HU-68 (BUG-H68-API-01..06)
CP-H68-API-18	Registro del contrato OpenAPI 3.0 para POST /api/misiones/{id}/cerrar y esquemas CerrarMisionCuadrillaBody, CerrarMisionCuadrillaResponse y RecursoConsumidoActualizado	Contrato API / OpenAPI	Especificación OpenAPI	Alta	Servidor en puerto 3001 y generador en src/lib/openapi/index.ts	GET http://localhost:3001/openapi.json y npm test -- src/app/openapi.json/__tests__/route.test.ts	Ruta /api/misiones/{id}/cerrar documentada con BearerAuth, respuestas 201, 400, 401, 403, 404, 409, 500 y horas_hombre >= 0.01	GET /openapi.json expone el path y sus componentes actualizados; test de contrato OpenAPI aprobado (1/1)	APROBADO	29/11/2026 00:29	30/11/2026 12:19	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-19	Documentación técnica del endpoint POST /api/misiones/{id}/cerrar, eventos en tiempo real y diccionario de datos en docs/api/misiones.md, docs/api/incidentes.md y docs/database/README.md	Documentación	Documentación Técnica	Media	Archivos de documentación actualizados en la rama	Inspección de docs/api/misiones.md, docs/api/incidentes.md y docs/database/README.md	Reglas de negocio ICS, payload, errores HTTP, eventos WebSocket y migración 074 documentados	Documentación técnica y diccionario de datos actualizados (incluyendo referencia a migración 074)	APROBADO	29/11/2026 00:26	30/11/2026 12:18	docs(api): documentar endpoint POST /api/misiones/{id}/cerrar y migracion 059 en diccionario de datos (HU-68)
CP-H68-API-20	Ejecución completa de suites automatizadas Vitest (HU-68 y global), chequeo de tipos TypeScript y ESLint	Automatización / Calidad Estática	Unit / Service / Route / Repo	Alta	Entorno Vitest, TypeScript y ESLint en sgrai-api	Suite directa HU-68 (10 archivos), npm test, npm run lint y npx next typegen && npx tsc --noEmit	100% de pruebas unitarias aprobadas sin errores de tipos ni errores/warnings de ESLint	67/67 tests HU-68 (10 archivos), 1165/1165 tests globales (112 archivos en 9.93s), tsc --noEmit con 0 errores y eslint con 0 errores y 0 warnings	APROBADO	29/11/2026 00:28	30/11/2026 12:21	test(misiones): agregar pruebas unitarias para cierre de mision de cuadrilla, migracion 059 y salas WebSocket (HU-68)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables (Re-Test)

### 5.1 Integración Git, Migraciones Kysely, Vitest, TypeScript y ESLint

#### 5.1.1 Verificación de Sincronización con `develop` (`BUG-H68-API-03`)
```bash
git rev-list --left-right --count develop...HEAD
git merge-tree --write-tree develop HEAD | grep "CONFLICTO" || echo "SIN CONFLICTOS DE FUSION CON DEVELOP"
```

**Salida de Consola:**
```text
0	12
SIN CONFLICTOS DE FUSION CON DEVELOP
```

#### 5.1.2 Ejecución Limpia de Migraciones Kysely (`BUG-H68-API-03` y `CP-H68-API-17`)
```bash
npm run db:migrate
```

**Salida de Consola:**
```text
Ejecutando migraciones Kysely de base de datos...
[RECONCILIACIÓN] Migración renumerada actualizada en kysely_migration: "052_permiso_misiones_terreno_verificar" -> "051_permiso_misiones_terreno_verificar"
[RECONCILIACIÓN] Migración renumerada actualizada en kysely_migration: "058_permiso_reportes_crear_y_adjuntos" -> "073_permiso_reportes_crear_y_adjuntos"
[RECONCILIACIÓN] Migración renumerada actualizada en kysely_migration: "059_cierre_mision_cuadrilla_campos_reporte" -> "074_cierre_mision_cuadrilla_campos_reporte"
[OK] Migración Kysely ejecutada con éxito: "041_recuperacion_recurso_mision_id"
[OK] Migración Kysely ejecutada con éxito: "043_recuperacion_listado_rbac_e_indices"
[OK] Migración Kysely ejecutada con éxito: "045_recuperacion_edicion_auditoria"
[OK] Migración Kysely ejecutada con éxito: "072_evento_atp_base"
Todas las migraciones se completaron correctamente.
```

#### 5.1.3 Suite Directa de Pruebas Automatizadas HU-68 (`67/67` Tests Pass)
```bash
npm test -- \
  src/app/api/misiones/[id]/cerrar/__tests__/route.test.ts \
  src/modules/misiones/__tests__/mision-cerrar.schema.test.ts \
  src/modules/misiones/__tests__/mision-cerrar.service.test.ts \
  src/modules/misiones/__tests__/mision-cerrar.repository.test.ts \
  src/lib/db/migrations/__tests__/074_cierre_mision_cuadrilla_campos_reporte.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  src/app/api/misiones/[id]/__tests__/route.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.schema.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.service.test.ts
```

**Salida de Consola:**
```text
 RUN  v3.2.7 /home/ds2fery/Documentos/Proyecto/sgrai-uach/api

 ✓ src/lib/socket/__tests__/socket-rooms.test.ts (4 tests) 13ms
 ✓ src/modules/incidentes/__tests__/incidente-kanban.service.test.ts (9 tests) 16ms
 ✓ src/lib/db/migrations/__tests__/074_cierre_mision_cuadrilla_campos_reporte.test.ts (2 tests) 7ms
 ✓ src/modules/misiones/__tests__/mision-cerrar.repository.test.ts (13 tests) 27ms
 ✓ src/modules/misiones/__tests__/mision-cerrar.schema.test.ts (7 tests) 22ms
 ✓ src/modules/misiones/__tests__/mision-cerrar.service.test.ts (3 tests) 19ms
 ✓ src/modules/incidentes/__tests__/incidente-kanban.schema.test.ts (12 tests) 22ms
 ✓ src/app/api/misiones/[id]/cerrar/__tests__/route.test.ts (8 tests) 41ms
 ✓ src/app/api/misiones/[id]/__tests__/route.test.ts (8 tests) 20ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 161ms

 Test Files  10 passed (10)
      Tests  67 passed (67)
   Duration  1.33s
```

#### 5.1.4 Suite Global, Chequeo TypeScript y ESLint (`CP-H68-API-20`)
```bash
npm test && npm run lint && npx next typegen && npx tsc --noEmit
```

**Salida Resumida:**
```text
 Test Files  112 passed (112)
      Tests  1165 passed (1165)
   Duration  9.93s

eslint               -> exit code 0 (0 errors, 0 warnings)
next typegen & tsc   -> exit code 0 (0 errors)
```

---

### 5.2 Evidencias Vivas HTTP/cURL y PostgreSQL de Re-Test (`BUG-H68-API-02`, `04`, `05` y Concurrencia)

#### Caso 1: Validación Estricta `horas_hombre >= 0.01` y Deduplicación Case-Insensitive (`400 Bad Request` — `BUG-H68-API-05`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/f6830000-0000-4000-8000-000000000001/cerrar" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_DEL1" \
  -d '{"resumen_faenas":"Verificacion Re-Test de horas hombre 0.001 que antes redondeaba a 0.","horas_hombre":0.001,"estado_terreno":"CONTROLADO"}'

curl -s -i -X POST "http://localhost:3001/api/misiones/f6830000-0000-4000-8000-000000000001/cerrar" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_DEL1" \
  -d '{"resumen_faenas":"Verificacion Re-Test de UUID duplicado case-insensitive en materiales.","horas_hombre":2,"estado_terreno":"CONTROLADO","materiales_consumidos":[{"recurso_id":"f6820000-0000-4000-8000-000000000001","cantidad":2},{"recurso_id":"F6820000-0000-4000-8000-000000000001","cantidad":3}]}'
```

**Respuestas HTTP/JSON Obtenidas:**
```http
HTTP/1.1 400 Bad Request
{"message":"Datos de entrada inválidos para el informe técnico final y cierre de misión.","errors":[{"campo":"horas_hombre","mensaje":"Las horas hombre invertidas deben ser mayores o iguales a 0.01."}]}
```
```http
HTTP/1.1 400 Bad Request
{"message":"Datos de entrada inválidos para el informe técnico final y cierre de misión.","errors":[{"campo":"materiales_consumidos.1.recurso_id","mensaje":"No se permiten recursos duplicados en el listado de materiales consumidos."}]}
```

#### Caso 2: Protección Anti-IDOR de Adjuntos, Existencia y URL Permitida (`400` / `403` / `404` — `BUG-H68-API-02`)
```bash
# URL maliciosa (400)
curl -s -i -X POST "http://localhost:3001/api/misiones/f6830000-0000-4000-8000-000000000001/cerrar" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_DEL1" \
  -d '{"resumen_faenas":"Verificacion Re-Test de URL invalida javascript en adjuntos.","horas_hombre":2,"estado_terreno":"CONTROLADO","adjuntos":[{"url":"javascript:alert(1)"}]}'

# Secuestro de adjunto de incidente ajeno (403)
curl -s -i -X POST "http://localhost:3001/api/misiones/f6830000-0000-4000-8000-000000000001/cerrar" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_DEL1" \
  -d '{"resumen_faenas":"Verificacion Re-Test anti-IDOR de adjunto perteneciente a otro incidente.","horas_hombre":2,"estado_terreno":"CONTROLADO","adjunto_ids":["f6840000-0000-4000-8000-000000000099"]}'

# Adjunto inexistente (404)
curl -s -i -X POST "http://localhost:3001/api/misiones/f6830000-0000-4000-8000-000000000001/cerrar" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_DEL1" \
  -d '{"resumen_faenas":"Verificacion Re-Test de adjunto inexistente en base de datos.","horas_hombre":2,"estado_terreno":"CONTROLADO","adjunto_ids":["f6840000-0000-4000-8000-000000000777"]}'
```

**Respuestas HTTP/JSON Obtenidas:**
```http
HTTP/1.1 400 Bad Request
{"message":"Datos de entrada inválidos para el informe técnico final y cierre de misión.","errors":[{"campo":"adjuntos.0.url","mensaje":"La URL del adjunto debe iniciar con '/uploads/' o 'http(s)://'."}]}
```
```http
HTTP/1.1 403 Forbidden
{"message":"El adjunto 'f6840000-0000-4000-8000-000000000099' pertenece a otro incidente y no puede vincularse a esta misión."}
```
```http
HTTP/1.1 404 Not Found
{"message":"El adjunto 'f6840000-0000-4000-8000-000000000777' no existe en el sistema."}
```

#### Caso 3: Bloqueo de Consumo en `EN_MANTENCION` y Cierre Concurrente en Paralelo con `FOR UPDATE` sobre `cuadrilla` (`409` y `201`/`201` — `BUG-H68-API-04` + `CP-H68-API-01..05`)
```bash
# Consumo sobre recurso EN_MANTENCION (409)
curl -s -i -X POST "http://localhost:3001/api/misiones/f6830000-0000-4000-8000-000000000001/cerrar" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_DEL1" \
  -d '{"resumen_faenas":"Verificacion Re-Test de bloqueo de consumo para recurso en mantencion.","horas_hombre":2,"estado_terreno":"CONTROLADO","materiales_consumidos":[{"recurso_id":"f6820000-0000-4000-8000-000000000002","cantidad":3}]}'

# Cierre paralelo de MIS-QA-H68-01 y MIS-QA-H68-02 de la misma cuadrilla
curl -s -X POST "http://localhost:3001/api/misiones/f6830000-0000-4000-8000-000000000001/cerrar" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_DEL1" \
  -d '{"resumen_faenas":"Despeje completo de sumidero obstruido con 15 sacos y evidencia propia.","materiales_consumidos":[{"recurso_id":"f6820000-0000-4000-8000-000000000001","cantidad":15}],"horas_hombre":6.5,"estado_terreno":"CONTROLADO","requiere_asistencia_social":true,"adjunto_ids":["f6840000-0000-4000-8000-000000000001"],"latitud":-39.819588,"longitud":-73.245209}' &

curl -s -X POST "http://localhost:3001/api/misiones/f6830000-0000-4000-8000-000000000002/cerrar" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_DEL1" \
  -d '{"resumen_faenas":"Cierre concurrente de mision preventiva sin materiales consumidos.","materiales_consumidos":[],"horas_hombre":2.25,"estado_terreno":"ESTABLE"}' &
wait
```

**Respuestas y Verificación PostgreSQL Post Re-Test:**
```http
HTTP/1.1 409 Conflict
{"message":"El recurso 'Cal Viva 20kg QA Mantencion' se encuentra en estado EN_MANTENCION y no puede consumirse en terreno."}
```
```text
Cierre paralelo M1 -> HTTP 201 Created ("cuadrilla":{"estado":"DISPONIBLE"})
Cierre paralelo M2 -> HTTP 201 Created ("cuadrilla":{"estado":"EN_MISION"})

PostgreSQL post-ejecución:
- mision:    MIS-QA-H68-01 = COMPLETADA (fecha_cierre poblada) | MIS-QA-H68-02 = COMPLETADA (fecha_cierre poblada)
- cuadrilla: Cuadrilla QA H68 Alfa = DISPONIBLE
- recurso:   Sacos de Arena QA H68 = 25 / en_uso: 0 / DISPONIBLE
             Cal Viva 20kg QA Mantencion = 20 / en_uso: 0 / EN_MANTENCION (intacto)
- adjunto:   evidencia_propia.jpg vinculado a reporte_terreno (INC-QA-H68-01)
             evidencia_otro_incidente.jpg intacto en INC-QA-AJENO-99 (sin reporte)
- incidente: INC-QA-H68-01 = EN_ATENCION | requiere_asistencia_social = t
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos de Prueba Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** La PWA debe proveer una interfaz accesible para el Delegado de Cuadrilla con la opción 'Finalizar Misión e Informe Técnico'. | *(Alcance Frontend `sgrai-pwa`)* | ⚪ **N/A EN API** | Responsabilidad de interfaz de usuario en el repositorio `sgrai-pwa`. |
| **CA-2:** El formulario debe capturar: Resumen de faenas ejecutadas (`resumen_faenas`, obligatorio, mín 15 caracteres), Listado de materiales consumidos con desglose de cantidades, Horas hombre invertidas y evaluación del estado final del terreno. | `CP-H68-API-01`, `CP-H68-API-02`, `CP-H68-API-09` a `12`, `CP-H68-API-18`, `BUG-H68-API-04`, `BUG-H68-API-05` | 🟢 **CUMPLIDO** | Validación Zod y contrato OpenAPI 3.0 verificados incluyendo mínimo efectivo `horas_hombre >= 0.01`, deduplicación case-insensitive de `recurso_id` y rechazo de consumos sobre vehículos o insumos en `EN_MANTENCION`. |
| **CA-3:** Al enviar el informe, la API debe ejecutar una transacción atómica: (1) Crear registro en `reporte_terreno` vinculado a la misión, (2) Actualizar `mision.estado = 'COMPLETADA'` con `fecha_cierre = CURRENT_TIMESTAMP`, (3) Transicionar `cuadrilla.estado = 'DISPONIBLE'`, y (4) Registrar el hito de término en `mision_hito`. | `CP-H68-API-01` a `05`, `CP-H68-API-13` a `15`, `CP-H68-API-17`, `BUG-H68-API-02`, `BUG-H68-API-03`, `BUG-H68-API-04` | 🟢 **CUMPLIDO** | Transacción atómica verificada con bloqueos pesimistas deterministas (`mision -> recurso -> cuadrilla`), protección anti-IDOR en `adjunto`, preservación del incidente abierto para H86, migración `074_` sincronizada con `develop` y cierre concurrente probado en vivo. |
| **CA-4:** El sistema debe emitir los eventos WebSocket `mision:actualizada` e `incidente:actualizado` hacia las salas `encargado` y `mapa`. | `CP-H68-API-16`, `BUG-H68-API-06` | 🟢 **CUMPLIDO** | Emisión simétrica en memoria y Redis Pub/Sub mediante `emitirEventoASalas` hacia las salas autorizadas (`encargado`, `sala:encargados`, `mapa` y `supervisor` en recursos), sin broadcast global no filtrado. |
| **CA-5:** El endpoint `POST /api/misiones/{id}/cerrar` debe requerir permiso RBAC `misiones:terreno:ejecutar`. | `CP-H68-API-06`, `CP-H68-API-07`, `CP-H68-API-08`, `CP-H68-API-17`, `BUG-H68-API-01` | 🟢 **CUMPLIDO** | Autenticación JWT estricta en producción (`x-user-id` restringido a entornos no productivos), validación RBAC `misiones:terreno:ejecutar` y control de pertenencia a la cuadrilla asignada verificados. |

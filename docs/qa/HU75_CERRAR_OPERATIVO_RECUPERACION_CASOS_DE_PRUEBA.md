# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-75 — Cerrar Operativo de Recuperación (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP / Recuperación y Misiones (`sgrai-api` — `POST /api/eventos-atp/recuperacion/[id]/cerrar` y `POST /api/misiones/[id]/reportar-cierre-recuperacion`).  
> **Historia de Usuario:** HU-75 — *"Como Encargado Quiero decretar la conclusión formal de un operativo de recuperación una vez entregadas las ayudas o rehabilitado el sector. Para cerrar el evento en el sistema, liberar los recursos y devolver al inventario los insumos remanentes no consumidos."*  
> **Desarrollador Asignado:** zetastormy  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/H75-cerrar-operativo-recuperacion`  
> **Commits Evaluados en la Rama:**  
> * `feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75)`  
> * `feat(eventos-atp): definir esquemas zod y contrato openapi para cierre de recuperacion (HU-75)`  
> * `fix(socket): publicar recuperacion:actualizada en salas encargado y mapa via redis (HU-75)`  
> * `feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)`  
> * `feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75)`  
> * `test(eventos-atp): pruebas de recalculo de inventario, servicio, ruta y migracion de cierre (HU-75)`  
> * `chore(seed): agregar fixture seed:h75 para cierre de operativos`  
> * `docs(api): documentar cierre de operativo de recuperacion (HU-75)`  
> * `fix(misiones): validar estado de patrulla segun tipo_mision al aceptar mision`  
> * `test(misiones): cubrir aceptacion de mision RECUPERACION en mision-aceptar.repository`  
> * `fix(misiones): incluir mision.tipo_mision en select de aceptarMisionPatrullaRepo y corregir tipado en test`  
> * `feat(misiones): habilitar transicion a EN_EJECUCION al aceptar y endpoint de reporte de cierre desde patrulla`  
> * `fix(socket): deduplicar emision de recuperacion:actualizada entre salas operativas`  
> * `Merge branch 'develop' into feature/H75-cerrar-operativo-recuperacion`  
> * `fix(h75): resolver observaciones QA en cierre y reporte de recuperación`  
> * `chore(merge): sincronizar origin/develop y renumerar migraciones H75 (082, 083)`  
> * `fix(h75): resolver observaciones QA de inventario, RBAC y socket multi-sala`  
> * `chore(merge): sincronizar origin/develop (H25) y renumerar migraciones H75 (085, 086)`  
>  
> **Fecha de Auditoría Inicial:** 30/11/2026 13:24.  
> **Fecha de Re-Test (Ronda 2):** 02/12/2026 18:20.  
> **Fecha de Re-Test Final (Ronda 3):** 05/12/2026 19:59.  
> **Estado de Certificación:** 🟢 **APROBADO / CERTIFICADO PARA MERGE (7/7 Defectos Subsanados, 20/20 Casos Aprobados)**.

---

## 1. Resumen Ejecutivo de Auditoría Técnica y Re-Test Final

Tras la incorporación de los commits `fix(h75): resolver observaciones QA de inventario, RBAC y socket multi-sala` y `chore(merge): sincronizar origin/develop (H25) y renumerar migraciones H75 (085, 086)` sobre `feature/H75-cerrar-operativo-recuperacion`, se ejecutó la **Ronda 3 de Re-Test Integral** verificando la subsanación completa de los tres defectos pendientes (`BUG-H75-API-01`, `BUG-H75-API-05` y `BUG-H75-API-07`) y descartando regresiones en el dominio completo.

La auditoría incluyó verificación de integración Git contra `origin/develop` (`0` commits detrás, `git merge-tree --write-tree` sin conflictos), ejecución de migraciones Kysely (`npm run db:migrate`, incluyendo `082_recuperacion_cierre_inventario`, `085_recuperacion_reporte_patrulla` y `086_recuperacion_recurso_descontado_de_uso`), validación del fixture `npm run seed:h75`, generación de tipos y chequeo TypeScript (`npx next typegen && npx tsc --noEmit`), análisis estático ESLint (`npm run lint`), suite completa Vitest (`143` archivos, `1442` pruebas aprobadas en `11.36s`), contrato OpenAPI (`GET /openapi.json`), pruebas end-to-end contra PostgreSQL 16 y captura autenticada de WebSockets (Socket.io) en salas simples y combinadas.

### Verificación de Correcciones en Re-Test Final (05/12/2026)

1. **Integridad de Inventario Cruzado `HU-29 -> HU-74 -> HU-32 -> HU-75` (`BUG-H75-API-01` — Resuelto):**
   * La migración `086_recuperacion_recurso_descontado_de_uso` incorporó el discriminador booleano explícito `recuperacion_recurso.descontado_de_uso` (`NOT NULL DEFAULT FALSE`), diferenciando sin ambigüedad entre asignaciones descontadas de `cantidad_inventario` (HU-29/HU-74, `descontado_de_uso = false`) y reservas de `cantidad_en_uso` (HU-32, `descontado_de_uso = true`).
   * `editarEventoRecuperacionService` (`src/modules/eventos-atp/recuperacion.service.ts`) y `ajustarReservaGranelUso` (`src/modules/eventos-atp/recuperacion.repository.ts`) preservan `descontado_de_uso` al editar y ajustan el contador correspondiente.
   * **Validado en vivo en PostgreSQL 16 bajo 3 escenarios concurrentes (`cantidad_en_uso = 5` externa intacta):**
     * *Flujo A (`HU-29 -> HU-74 -> HU-36 -> HU-75`):* inventario `100 -> 90 -> 92 -> 97` tras consumo de `3` unidades, manteniendo `cantidad_en_uso = 5`, y liberando el activo individual (`QA759-ACTIVO`) de `cantidad_en_uso: 1 -> 0` (`DISPONIBLE`).
     * *Flujo B (`HU-32 -> HU-74 -> HU-36 -> HU-75`):* reserva `en_uso: 5 -> 11 -> 9 -> 5` con consumo de `1` unidad rebajado exactamente a `cantidad_inventario = 99`.
     * *Flujo C (Mixto `HU-29 + HU-32 -> HU-75`):* `4` unidades directas (`inv = 96`) + `5` unidades reservadas (`en_uso = 10`) cerradas con consumo `2` -> `cantidad_inventario = 98` y `cantidad_en_uso = 5`.
2. **Paridad RBAC en Reporte de Patrulla (`BUG-H75-API-05` — Resuelto):**
   * `src/app/api/misiones/[id]/reportar-cierre-recuperacion/route.ts` exige ahora `PERMISO_CREAR_REPORTE` (`"reportes:crear"`), en total consistencia con `docs/api/misiones.md` y con `POST /api/misiones/{id}/reporte`.
   * Validado en vivo: `carlos.delegado@valdivia.cl` (titular de `reportes:crear` sin `misiones:terreno:verificar`) asignado como líder de patrulla recibió `HTTP 200 OK`; como ajeno a otra patrulla recibió `HTTP 403` por pertenencia; y `callcenter@valdivia.cl` (sin `reportes:crear`) recibió `HTTP 403` exigiendo `reportes:crear`. Validaciones de duplicados (`400`), activos individuales (`400`) y estado cerrado (`409`) reconfirmadas.
3. **Deduplicación Multi-Sala Socket.io en `recuperacion:actualizada` (`BUG-H75-API-07` / `CP-H75-API-06` — Resuelto):**
   * `emitirRecuperacionActualizada` (`src/lib/socket/index.ts:464-486`) resuelve `const io = getSocketServer();` y publica un único mensaje con arreglo de salas `["sala:encargados", "encargado", "mapa"]`.
   * Validado en vivo con Socket.io autenticado sobre `REC-2026-7501`: los clientes en `["sala:encargados", "encargado", "mapa"]`, `["encargado"]` y `["mapa"]` recibieron cada uno **exactamente 1 evento `recuperacion:actualizada`** (`accion: "CERRADA"`), mientras que un cliente anónimo fue bloqueado (`ok: false`, `0` eventos recibidos).
4. **Cobertura de Regresión (`BUG-H75-API-02`, `03`, `04`, `06`):**
   * Reconfirmados sin regresiones: cierre múltiple de misiones y patrullas (`MIS-2026-9105/9106`, `PAT-QA759-01/02 -> DISPONIBLE`), `HTTP 404` sobre bajas lógicas, preservación de patrulla `NO_DISPONIBLE` y funcionario en `'licencia'` (y preservación de `'en_mision'` cuando un usuario tiene otra asignación en cuadrilla), contrato `OpenAPI` con `BearerAuth` y trazabilidad `registradoPor` en el historial de `CIERRE`.

| Métrica de Calidad | Auditoría Inicial (30/11/2026) | Re-Test Ronda 2 (02/12/2026) | Re-Test Final Ronda 3 (05/12/2026) | Observaciones Técnicas |
|---|:---:|:---:|:---:|---|
| **Total de Casos de Prueba en Matriz** | **26** | **27** | **27** | 7 Defectos (`BUG-H75-API-01` a `07`) + 20 Casos Funcionales, RBAC, Validación, BD y WebSocket (`CP-H75-API-01` a `20`) |
| **Casos Aprobados / Corregidos** | **20** | **23** | **27** | 7 defectos `CORREGIDO` + 20 casos `APROBADO` |
| **Defectos Abiertos / Casos Fallidos** | **6** | **4** | **0** | Sin defectos abiertos ni casos fallidos |
| **Casos Bloqueados (Blocked)** | **0** | **0** | **0** | Sin bloqueos de infraestructura externa |
| **Tasa de Aprobación Global (% Pass)** | **76.9%** | **85.2%** | **100%** | Certificado técnicamente para integración a `develop` |
| **Suites Dirigidas HU-75 y OpenAPI (Vitest)** | **38/38** | **47/47** | **114/114** | 10 archivos dirigidos (`104/104`) + `recuperacion.repository.test.ts` (`6/6`) + `mision-reportar-cierre-recuperacion.test.ts` (`4/4`) |
| **Suite Global del Repositorio (`npm test`)** | **911/911** | **1318/1318** | **1442/1442** | 143 archivos ejecutados en `11.36s` sin fallos ni skips |
| **Chequeo de Tipos y ESLint (`tsc` / `lint`)** | Sin errores ESLint | **0 errores** | **0 errores** | `npx next typegen && npx tsc --noEmit` limpio y `npm run lint` con `0` errores |
| **Migraciones y Fixture (`db:migrate` / `seed:h75`)** | 🔴 `seed:h75` fallido | 🟢 **Ejecución limpia** | 🟢 **Ejecución limpia** | `082_`, `085_` y `086_` aplicadas; `npm run seed:h75` y `--clean` exit code `0` |
| **Integración con `develop` (`merge-tree`)** | 🔴 **9 conflictos** | 🟢 **0 conflictos** | 🟢 **0 conflictos** | Rama a `0` commits detrás de `origin/develop` tras merge H25 |

---

## 2. Registro Técnico de Defectos

### `BUG-H75-API-01`: Corrupción de Stock Cruzada en Flujo `HU-29 -> HU-74 -> HU-75` Cuando Existen Reservas Concurrentes en `cantidad_en_uso`
* **Severidad:** **CRÍTICA**.
* **Estado Post Re-Test Final (05/12/2026 19:58):** 🟢 **`CORREGIDO` Y VERIFICADO**.
* **Archivos Afectados:**
  * `src/lib/db/migrations/086_recuperacion_recurso_descontado_de_uso.ts` (renumerada tras merge `H25`)
  * `src/lib/db/types.ts`
  * `src/modules/eventos-atp/recuperacion.repository.ts`
  * `src/modules/eventos-atp/recuperacion.service.ts`
* **Solución Verificada en Re-Test Final:**  
  Se incorporó la columna explícita `recuperacion_recurso.descontado_de_uso` (`BOOLEAN NOT NULL DEFAULT FALSE`) permitiendo distinguir con exactitud el contador afectado por cada fila (`cantidad_inventario` vs `cantidad_en_uso`), propagándola en creación (`false`), asignación HU-32 (`true`), edición HU-74 (con `ajustarReservaGranelUso`) y reconciliación de cierre HU-75 (`calcularReintegroInventario` y `liberarReservaGranelEnCierre`). Verificado en vivo en PostgreSQL 16 con concurrencia externa `cantidad_en_uso = 5`:
  1. `HU-29 (10) -> HU-74 (8) -> HU-75 (consumo 3)`: inventario `100 -> 90 -> 92 -> 97`, `cantidad_en_uso = 5` intacta, y activo individual liberado `1 -> 0` (`DISPONIBLE`).
  2. `HU-32 (6) -> HU-74 (4) -> HU-75 (consumo 1)`: `cantidad_en_uso: 5 -> 11 -> 9 -> 5` e inventario `100 -> 99`.
  3. Mixto `HU-29 (4) + HU-32 (5) -> HU-75 (consumo 2)`: `inv=96, en_uso=10 -> inv=98, en_uso=5`.

---

### `BUG-H75-API-02`: Cierre Incompleto en Operativos Multi-Misión / Multi-Patrulla (`listarMisionesParaCierrePorRecuperacionId`)
* **Severidad:** **CRÍTICA**.
* **Estado Post Re-Test (02/12/2026 18:14 / Revalidado 05/12/2026 19:58):** 🟢 **`CORREGIDO` Y VERIFICADO**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/recuperacion.repository.ts`
  * `src/modules/eventos-atp/recuperacion.service.ts`
* **Solución Verificada en Re-Test:**  
  `listarMisionesParaCierrePorRecuperacionId` (`.orderBy("creado_en", "asc").forUpdate()`) cierra todas las misiones activas del operativo y libera cada patrulla única sin otras asignaciones. Revalidado en vivo en Ronda 3 sobre operativo con dos misiones (`MIS-2026-9105` y `MIS-2026-9106` -> `COMPLETADA`) y dos patrullas (`PAT-QA759-01` y `PAT-QA759-02` -> `DISPONIBLE`).

---

### `BUG-H75-API-03`: Desfase de 181 Commits con `develop` y Fallo Crítico en `npm run seed:h75`
* **Severidad:** **CRÍTICA**.
* **Estado Post Re-Test (02/12/2026 18:12 / Revalidado 05/12/2026 19:50):** 🟢 **`CORREGIDO` Y VERIFICADO**.
* **Archivos Afectados:**
  * Rama `feature/H75-cerrar-operativo-recuperacion`
  * `scripts/seed-h75.ts`
* **Solución Verificada en Re-Test Final:**  
  Rama sincronizada nuevamente tras PR #62 (`H25`) a `0` commits detrás de `origin/develop`, `git merge-tree --write-tree origin/develop origin/feature/H75-cerrar-operativo-recuperacion` sin conflictos, migraciones `082_`, `085_` y `086_` aplicadas limpiamente y `npm run seed:h75` / `--clean` finalizando con exit code `0`.

---

### `BUG-H75-API-04`: Cierre Permitido sobre Bajas Lógicas, Reactivación de Patrullas Desactivadas/`NO_DISPONIBLE` y Mutación de Disponibilidad del Líder
* **Severidad:** **ALTA**.
* **Estado Post Re-Test (02/12/2026 18:14 / Revalidado 05/12/2026 19:58):** 🟢 **`CORREGIDO` Y VERIFICADO**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/recuperacion.repository.ts`
  * `src/modules/eventos-atp/recuperacion.service.ts`
* **Solución Verificada en Re-Test Final:**  
  `bloquearRecuperacionPorId` filtra `eliminado_en IS NULL` (revalidado en Ronda 3 con `HTTP 404` sobre registro marcado con `eliminado_en`); `actualizarEstadoPatrulla` preserva patrullas en `NO_DISPONIBLE` (`PAT-QA759-04`); y `actualizarEstadoPersonalLider` respeta estados `'licencia'` y mantiene `'en_mision'` a usuarios con asignaciones activas simultáneas en cuadrilla (`carlos.delegado@valdivia.cl` con `MIS-EST-0002`), mientras libera a `'disponible'` a líderes sin otra asignación (`pedro.patrulla@valdivia.cl`).

---

### `BUG-H75-API-05`: Inconsistencia de Permiso RBAC entre `route.ts` y `docs/api/misiones.md` en `POST /api/misiones/[id]/reportar-cierre-recuperacion`
* **Severidad:** **ALTA**.
* **Estado Post Re-Test Final (05/12/2026 19:58):** 🟢 **`CORREGIDO` Y VERIFICADO**.
* **Archivos Afectados:**
  * `src/app/api/misiones/[id]/reportar-cierre-recuperacion/route.ts`
  * `src/app/api/misiones/[id]/reportar-cierre-recuperacion/__tests__/route.test.ts`
  * `docs/api/misiones.md`
* **Solución Verificada en Re-Test Final:**  
  `route.ts` valida ahora `PERMISO_CREAR_REPORTE` (`"reportes:crear"`) en paridad exacta con `docs/api/misiones.md`. En vivo:
  * `carlos.delegado@valdivia.cl` (titular de `reportes:crear`, sin `misiones:terreno:verificar`) obtuvo **`HTTP 200 OK`** al reportar como líder de `PAT-QA759-03`.
  * `carlos.delegado@valdivia.cl` sobre una misión de `PAT-QA759-01` recibió `HTTP 403` por no pertenecer a la patrulla asignada.
  * `callcenter@valdivia.cl` (sin `reportes:crear`) recibió `HTTP 403` (`"No cuenta con el permiso requerido: reportes:crear"`).

---

### `BUG-H75-API-06`: Contrato OpenAPI sin `BearerAuth`, `forUpdate()` No Determinista y `registradoPor: null` en Historial de Cierre
* **Severidad:** **MEDIA**.
* **Estado Post Re-Test (02/12/2026 18:14 / Revalidado 05/12/2026 19:54):** 🟢 **`CORREGIDO` Y VERIFICADO**.
* **Archivos Afectados:**
  * `src/lib/openapi/index.ts`
  * `src/modules/eventos-atp/recuperacion.repository.ts`
* **Solución Verificada en Re-Test Final:**  
  `GET /openapi.json` mantiene `security: [{"BearerAuth":[]}]` en ambos endpoints de HU-75; `listarAsignacionesPendientesDevolucion` ordena `.orderBy("rr.id", "asc").forUpdate("rr")`; y `GET /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001` entrega `"registradoPor":{"id":"00000000-0000-4000-8000-000000000003","nombre":"Encargado de Operaciones"}` en el evento `CIERRE`.

---

### `BUG-H75-API-07`: Emisión Triplicada de `recuperacion:actualizada` en Clientes Multi-Sala Tras Merge con `develop` (`getSocketServer()` vs `ioInstance` y Redis)
* **Severidad:** **MEDIA**.
* **Estado Post Re-Test Final (05/12/2026 19:54):** 🟢 **`CORREGIDO` Y VERIFICADO**.
* **Archivos Afectados:**
  * `src/lib/socket/index.ts`
  * `src/lib/socket/__tests__/recuperacion.socket.test.ts`
* **Solución Verificada en Re-Test Final:**  
  `emitirRecuperacionActualizada` invoca `getSocketServer()` y emite con arreglo de salas `["sala:encargados", "encargado", "mapa"]` tanto en memoria como en un único mensaje Redis (`room: salas`). Validado en pruebas unitarias (`2/2` tests) y en vivo mediante Socket.io autenticado sobre `POST /cerrar` de `REC-2026-7501`: el cliente unido simultáneamente a `sala:encargados`, `encargado` y `mapa` recibió `recuperacion:actualizada` (`accion: "CERRADA"`) **1 sola vez**.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H75-API-01` | Reintegro atómico con discriminador `descontado_de_uso` en activo individual y flujos `HU-29 -> HU-74 -> HU-75`, `HU-32 -> HU-74 -> HU-75` y mixto con `cantidad_en_uso` concurrente | Integridad / Regla de Negocio ICS | Repositorio / Transacción / BD | Crítica | `QA759-GRANEL` (`inv=100, en_uso=5` concurrente) y `QA759-ACTIVO` (`es_individual=true`) probados en escenarios A (`HU-29->74->75`), B (`HU-32->74->75`) y C (mixto) | Flujo API completo `POST /recuperacion`, `PATCH /recuperacion/[id]`, `POST /asignar`, `POST /aceptar` y `POST /cerrar` con `Authorization: Bearer <token_encargado>` | Activo individual `en_uso=0`; Escenario A `inv=97, en_uso=5`; Escenario B `inv=99, en_uso=5`; Escenario C `inv=98, en_uso=5` preservando reserva externa | En PostgreSQL 16: `QA759-ACTIVO` `en_uso=0` (`DISPONIBLE`); Escenario A `inv=97, en_uso=5`; Escenario B `inv=99, en_uso=5`; Escenario C `inv=98, en_uso=5` con cero fugas ni alteración de reserva externa | CORREGIDO | 30/11/2026 13:21 | 05/12/2026 19:58 | fix(h75): resolver observaciones QA de inventario, RBAC y socket multi-sala |
| `BUG-H75-API-02` | Cierre completo de operativos con múltiples misiones y patrullas asignadas (`listarMisionesParaCierrePorRecuperacionId`) | Regla de Negocio ICS / Concurrencia | Repositorio / Servicio | Crítica | Operativo en `EN_EJECUCION` con dos misiones activas y dos patrullas distintas (`PAT-QA759-01` y `PAT-QA759-02`) | `POST /api/eventos-atp/recuperacion/[id]/cerrar` con `Authorization: Bearer <token_encargado>` y `consumos` de cierre | Todas las misiones asociadas pasan a `COMPLETADA` y ambas patrullas transicionan a `DISPONIBLE` | `MIS-2026-9105` y `MIS-2026-9106` en `COMPLETADA`; `PAT-QA759-01` y `PAT-QA759-02` liberadas a `DISPONIBLE` | CORREGIDO | 30/11/2026 13:21 | 05/12/2026 19:58 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |
| `BUG-H75-API-03` | Sincronización de rama con `origin/develop` sin conflictos y ejecución transaccional de `npm run seed:h75` | Integración / Base de Datos | Git / Fixture QA | Crítica | Rama `feature/H75-cerrar-operativo-recuperacion` fusionada con `origin/develop` tras PR H25 | `git rev-list --count origin/feature/H75-cerrar-operativo-recuperacion..origin/develop`, `git merge-tree --write-tree`, `npm run seed:h75` y `--clean` | `0` commits detrás, fusión limpia sin conflictos y ejecución exitosa de `seed:h75` y `--clean` (exit `0`) | `0` commits detrás de `origin/develop`, `merge-tree` limpio sin conflictos, `seed:h75` y `--clean` exit `0` | CORREGIDO | 30/11/2026 13:17 | 05/12/2026 19:50 | chore(merge): sincronizar origin/develop (H25) y renumerar migraciones H75 (085, 086) |
| `BUG-H75-API-04` | Rechazo de cierre sobre bajas lógicas (`eliminado_en`), resguardo de patrullas `NO_DISPONIBLE` y preservación de `'licencia'` y otras asignaciones en personal | Integridad / Regla de Negocio ICS | Repositorio / Servicio | Alta | Operativo marcado con `eliminado_en=NOW()`; patrulla `PAT-QA759-04` (`NO_DISPONIBLE`) con usuario en `'licencia'`; y usuario con misión paralela en cuadrilla | `POST /cerrar` sobre operativo eliminado lógicamente y sobre operativo con `PAT-QA759-03` + `PAT-QA759-04` | HTTP `404` ante baja lógica; `PAT-QA759-04` permanece `NO_DISPONIBLE`; usuario en `'licencia'` y líder con cuadrilla activa intactos | HTTP `404` en baja lógica; `PAT-QA759-04` preservada `NO_DISPONIBLE`, usuario `0000...0006` en `'licencia'` y `carlos.delegado` en `'en_mision'` por cuadrilla activa | CORREGIDO | 30/11/2026 13:21 | 05/12/2026 19:58 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |
| `BUG-H75-API-05` | Paridad RBAC con `reportes:crear`, pertenencia de patrulla y validaciones en `POST /api/misiones/[id]/reportar-cierre-recuperacion` | Seguridad / RBAC / Contrato | Route Handler / Docs | Alta | `carlos.delegado@valdivia.cl` (titular `reportes:crear` sin `misiones:terreno:verificar`), `pedro.patrulla@valdivia.cl` y `callcenter@valdivia.cl` | `POST /api/misiones/[id]/reportar-cierre-recuperacion` como líder `carlos.delegado`, no-miembro `carlos.delegado`, `callcenter` sin permiso y `pedro.patrulla` con duplicado/activo/`200`/`409` | HTTP `200` para líder con `reportes:crear`; HTTP `403` para no-miembro y sin permiso; HTTP `400` en duplicado/activo; HTTP `409` tras cierre | `carlos.delegado` líder `200 OK`; no-miembro `403`; `callcenter` `403 (reportes:crear)`; duplicado/activo `400`; `pedro` `200`; cerrado `409` | CORREGIDO | 30/11/2026 13:21 | 05/12/2026 19:58 | fix(h75): resolver observaciones QA de inventario, RBAC y socket multi-sala |
| `BUG-H75-API-06` | Contrato OpenAPI con `BearerAuth` sin `x-user-id`, bloqueo `.forUpdate("rr")` ordenado y `registradoPor` en historial de cierre | Contrato API / Concurrencia / Auditoría | OpenAPI / Repositorio | Media | Spec OpenAPI generado en `GET /openapi.json` y operativo `REC-2026-7501` cerrado | `GET /openapi.json` y `GET /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001` | OpenAPI expone `security: [{"BearerAuth":[]}]`; `.forUpdate("rr")` ordenado; historial `CIERRE` incluye `registradoPor` | OpenAPI retorna `[{"BearerAuth":[]}]` en ambos endpoints; `historial[2]` (`CIERRE`) retorna `"registradoPor":{"id":"00000000-...0003","nombre":"Encargado de Operaciones"}` | CORREGIDO | 30/11/2026 13:21 | 05/12/2026 19:54 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |
| `BUG-H75-API-07` | Emisión deduplicada de `recuperacion:actualizada` con `getSocketServer()` y publicación única multi-sala en Redis Pub/Sub | Tiempo Real / Socket.io | Socket / Redis Pub/Sub | Media | Cliente Socket.io autenticado suscrito simultáneamente a `["sala:encargados", "encargado", "mapa"]` | `POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar` con `Authorization: Bearer <token_encargado>` | Cliente multi-sala recibe exactamente 1 evento `recuperacion:actualizada` (`accion: "CERRADA"`) | Cliente multi-sala (`MULTI_3_ROOMS`) recibió `recuperacionActualizadaCount: 1` con `accion: "CERRADA"` y unit test `2/2` pass | CORREGIDO | 02/12/2026 18:19 | 05/12/2026 19:54 | fix(h75): resolver observaciones QA de inventario, RBAC y socket multi-sala |
| `CP-H75-API-01` | Cierre exitoso de operativo en estado `EN_EJECUCION` con devolución parcial de insumos a granel y trazabilidad de consumo (`200 OK`) | Funcional / Positiva | Integración / Endpoint | Crítica | Operativo `REC-2026-7501` (`seed:h75`) en `EN_EJECUCION` con `Kits` (asignado `10`) y `Frazadas` (asignado `12`) | `POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar` con `consumos: Kits=6, Frazadas=5` | HTTP `200 OK`, `evento.estado="COMPLETADA"`, `Kits` reintegra `4` unidades (`inv=44`) y `Frazadas` reintegra `7` (`inv=15`) | HTTP `200 OK` con `estado="COMPLETADA"`, `Kits` (`consumida=6, devuelta=4, inv=44`) y `Frazadas` (`consumida=5, devuelta=7, inv=15`) | APROBADO | 30/11/2026 13:21 | 05/12/2026 19:54 | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-02` | Persistencia de trazabilidad de cierre y reporte de patrulla en `recuperacion` y `recuperacion_recurso` (`fecha_cierre`, `observaciones_cierre`, `cerrado_por_id`, `devuelto_en`) | Integridad / Base de Datos | Repositorio / BD | Crítica | Operativo `REC-2026-7501` y operativo E2E con `reportePatrulla` previo cerrados | Consulta API `GET /api/eventos-atp/recuperacion/[id]` y respuesta de `POST /cerrar` | Campos `fechaCierre`, `observacionesCierre`, `cerradoPorId`, `consumosResumen`, `reportePatrulla` y `devueltoEn` persistidos | Persistidos íntegramente en PostgreSQL y expuestos en `GET /recuperacion/[id]` (`reportePatrulla` y `consumosResumen`) | APROBADO | 30/11/2026 13:21 | 05/12/2026 19:58 | feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75) |
| `CP-H75-API-03` | Cierre automático de misión táctica asociada (`EN_CURSO` -> `COMPLETADA`) y registro de hito `OPERATIVO_CONCLUIDO` en `mision_hito` | Funcional / Auditoría ICS | Repositorio / Transacción | Crítica | Operativo `REC-2026-7501` con misión `MIS-2026-7501` en `EN_CURSO` | `GET /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001` post-cierre | `MIS-2026-7501` en `COMPLETADA` y hito `OPERATIVO_CONCLUIDO` registrado con `Encargado de Operaciones` | `MIS-2026-7501` en `COMPLETADA` y `historial[1]` con `titulo: "OPERATIVO_CONCLUIDO"` y `registradoPor` poblado | APROBADO | 30/11/2026 13:21 | 05/12/2026 19:54 | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-04` | Preservación de estado `EN_RECUPERACION` de patrulla cuando mantiene otra misión activa simultánea | Regla de Negocio ICS | Servicio / BD | Alta | Patrulla `PAT-QA75-01` asignada simultáneamente a `MIS-2026-9752` (`EN_CURSO`) y `MIS-2026-9757` (`DESPACHADA`) | `POST /cerrar` sobre `REC-2026-9755` mientras `MIS-2026-9757` sigue `DESPACHADA` | `patrullaLiberada: null` y `PAT-QA75-01` permanece en `EN_RECUPERACION` | HTTP `200 OK` con `patrullaLiberada: null` y `PAT-QA75-01` preservada en `EN_RECUPERACION` (y cubierto en `recuperacion.cerrar.service.test.ts`) | APROBADO | 30/11/2026 13:21 | 02/12/2026 18:14 | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-05` | Liberación de patrulla a `DISPONIBLE` y de su líder a `'disponible'` cuando concluye su última misión activa | Regla de Negocio ICS | Servicio / BD | Crítica | Patrulla `PAT-QA759-01` sin otras misiones activas y líder `pedro.patrulla@valdivia.cl` en `'en_mision'` | `POST /cerrar` sobre operativo de Escenario A y consulta SQL en `patrulla_verificadora` y `usuario` | `patrulla.estado = "DISPONIBLE"` y `usuario.estado_operativo = 'disponible'` | `PAT-QA759-01` liberada a `DISPONIBLE` y `pedro.patrulla@valdivia.cl` actualizado a `'disponible'` en PostgreSQL | APROBADO | 30/11/2026 13:21 | 05/12/2026 19:58 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |
| `CP-H75-API-06` | Emisión WebSocket en tiempo real de `recuperacion:actualizada` (`accion: "CERRADA"`) en salas `encargado` y `mapa` con deduplicación multi-sala y bloqueo anónimo | Tiempo Real / Socket.io | Integración / WebSocket | Crítica | Cuatro sockets: multi-sala `["sala:encargados","encargado","mapa"]`, `["encargado"]`, `["mapa"]` y cliente anónimo | `POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar` | Cada cliente autenticado recibe exactamente 1 evento `recuperacion:actualizada` (`accion: "CERRADA"`); anónimo rechazado (`0` eventos) | `MULTI_3_ROOMS=1`, `ENC_ONLY=1`, `MAPA_ONLY=1` evento `recuperacion:actualizada` (`CERRADA`); `ANON` rechazado en `unirse` (`0` eventos) | APROBADO | 30/11/2026 13:23 | 05/12/2026 19:54 | fix(h75): resolver observaciones QA de inventario, RBAC y socket multi-sala |
| `CP-H75-API-07` | Rechazo por ausencia de credenciales de autenticación (`401 Unauthorized`) | Seguridad / Autenticación | Route Handler | Crítica | Petición sin cabecera `Authorization` | `POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar` sin headers de auth | HTTP `401 Unauthorized` solicitando `Authorization: Bearer <token>` | HTTP `401 Unauthorized` confirmado en Ronda 3 | APROBADO | 30/11/2026 13:20 | 05/12/2026 19:54 | feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75) |
| `CP-H75-API-08` | Rechazo RBAC para usuarios sin permiso `recuperacion:cerrar` (`Call Center`, `Supervisor Estratégico` y `Patrulla Verificadora`) (`403 Forbidden`) | Seguridad / RBAC | Route Handler / Auth | Crítica | Tokens JWT de roles sin permiso `recuperacion:cerrar` | `POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar` con token de `callcenter@valdivia.cl` (y los 3 roles en R2) | HTTP `403 Forbidden` indicando ausencia del permiso `recuperacion:cerrar` | HTTP `403 Forbidden` confirmado (`No cuenta con el permiso requerido: recuperacion:cerrar`) | APROBADO | 30/11/2026 13:20 | 05/12/2026 19:54 | feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75) |
| `CP-H75-API-09` | Rechazo por parámetro de ruta `[id]` con formato UUID inválido (`400 Bad Request`) | Validación / Contrato | Route Handler / Zod | Media | Token JWT de `Encargado` y parámetro `not-a-uuid` | `POST /api/eventos-atp/recuperacion/not-a-uuid/cerrar` con `Authorization: Bearer <token_encargado>` | HTTP `400 Bad Request` con error en campo `id` | HTTP `400 Bad Request` confirmado en Ronda 3 | APROBADO | 30/11/2026 13:20 | 05/12/2026 19:54 | feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75) |
| `CP-H75-API-10` | Rechazo por cuerpo JSON malformado o no estructurado (`400 Bad Request`) | Validación / Robustez | Route Handler | Media | Token JWT de `Encargado` y body `{malformed` | `POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar` con `-d '{malformed'` | HTTP `400 Bad Request` indicando payload JSON requerido | HTTP `400 Bad Request` confirmado en R2 y cubierto por unit test de route handler | APROBADO | 30/11/2026 13:20 | 02/12/2026 18:20 | feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75) |
| `CP-H75-API-11` | Rechazo por `resumenCierre` inferior a 10 caracteres (`400 Bad Request`) | Validación / Esquema Zod | Route Handler / Schema | Alta | Token JWT de `Encargado` y `{"resumenCierre":"Corto"}` | `POST /api/eventos-atp/recuperacion/99999999-9999-4999-8999-999999999999/cerrar` con `{"resumenCierre":"Corto"}` | HTTP `400 Bad Request` indicando longitud mínima de 10 caracteres en `resumenCierre` | HTTP `400 Bad Request` confirmado en Ronda 3 | APROBADO | 30/11/2026 13:20 | 05/12/2026 19:58 | feat(eventos-atp): definir esquemas zod y contrato openapi para cierre de recuperacion (HU-75) |
| `CP-H75-API-12` | Rechazo por `recursoId` duplicado o `cantidadConsumida` negativa en `consumos` (`400 Bad Request`) | Validación / Esquema Zod | Route Handler / Schema | Alta | Payload con `cantidadConsumida: -1` en `/cerrar` y `recursoId` duplicado en `/reportar-cierre-recuperacion` | `POST /cerrar` (`cantidadConsumida: -1`) y `POST /reportar-cierre-recuperacion` (duplicado `R_GRANEL`) | HTTP `400 Bad Request` en ambos escenarios | HTTP `400 Bad Request` confirmado en Ronda 3 | APROBADO | 30/11/2026 13:20 | 05/12/2026 19:58 | feat(eventos-atp): definir esquemas zod y contrato openapi para cierre de recuperacion (HU-75) |
| `CP-H75-API-13` | Rechazo por reporte de consumo sobre un recurso no asignado al operativo (`400 Bad Request`) | Validación / Regla de Negocio | Servicio / Endpoint | Alta | Operativo de Escenario A sin recurso `88888888-...8888` asignado | `POST /cerrar` con `consumos: [{"recursoId":"88888888-8888-4888-8888-888888888888","cantidadConsumida":1}]` | HTTP `400 Bad Request` (`ConsumoInvalidoError`) indicando recurso ajeno al operativo | HTTP `400 Bad Request` confirmado en Ronda 3 | APROBADO | 30/11/2026 13:20 | 05/12/2026 19:58 | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-14` | Rechazo cuando `cantidadConsumida` supera la `cantidadAsignada` del recurso (`400 Bad Request`) | Validación / Regla de Negocio | Servicio / Endpoint | Crítica | Operativo de Escenario A con `QA759-GRANEL` (`cantidad_asignada = 8`) | `POST /cerrar` con `consumos: [{"recursoId":"75900000-...0001","cantidadConsumida":9}]` | HTTP `400 Bad Request` impidiendo generar remanente negativo | HTTP `400 Bad Request` confirmado (`La cantidad consumida (9) para "QA759-GRANEL" supera la cantidad asignada (8).`) | APROBADO | 30/11/2026 13:20 | 05/12/2026 19:58 | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-15` | Rechazo cuando se reporta `cantidadConsumida > 0` para un activo individual (`es_individual=true`) en `/cerrar` y en `/reportar-cierre-recuperacion` (`400 Bad Request`) | Validación / Regla de Negocio | Servicio / Endpoint | Alta | Operativo de Escenario A con `QA759-ACTIVO` (`es_individual=true`) | `POST /cerrar` y `POST /reportar-cierre-recuperacion` con `cantidadConsumida: 1` en `75900000-...0002` | HTTP `400 Bad Request` en ambos endpoints indicando que el activo individual no es consumible | HTTP `400 Bad Request` confirmado en ambos endpoints en Ronda 3 | APROBADO | 30/11/2026 13:21 | 05/12/2026 19:58 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |
| `CP-H75-API-16` | Rechazo cuando el identificador UUID del operativo no existe en base de datos (`404 Not Found`) | Funcional / Negativa | Repositorio / Endpoint | Alta | UUID `99999999-9999-4999-8999-999999999999` inexistente en `recuperacion` y payload válido (`>=10` chars) | `POST /api/eventos-atp/recuperacion/99999999-9999-4999-8999-999999999999/cerrar` con `resumenCierre` válido | HTTP `404 Not Found` indicando operativo no encontrado | HTTP `404 Not Found` (`El operativo de recuperación indicado no fue encontrado.`) | APROBADO | 30/11/2026 13:20 | 05/12/2026 19:58 | feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75) |
| `CP-H75-API-17` | Rechazo de cierre para operativos en estados no cerrables (`PLANIFICADA`, `COMPLETADA`) e idempotencia post-cierre en `/cerrar` y `/reportar-cierre-recuperacion` (`409 Conflict`) | Regla de Negocio / Concurrencia | Servicio / Endpoint | Crítica | Operativos `REC-2026-7502` (`PLANIFICADA`), `REC-2026-7503` (`COMPLETADA`), `REC-2026-7501` cerrado y misión cerrada | `POST /cerrar` sobre `PLANIFICADA`/`COMPLETADA`/reintento y `POST /reportar-cierre-recuperacion` post-cierre | HTTP `409 Conflict` en todos los casos | HTTP `409 Conflict` confirmado en los 4 escenarios en Ronda 3 | APROBADO | 30/11/2026 13:21 | 05/12/2026 19:58 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |
| `CP-H75-API-18` | Aplicación de migraciones `082_recuperacion_cierre_inventario`, `085_recuperacion_reporte_patrulla` y `086_recuperacion_recurso_descontado_de_uso` con CHECKs y columna `descontado_de_uso` | Base de Datos / Esquema | Migración / PostgreSQL | Alta | Base de datos PostgreSQL 16 accesible en puerto `5001` | `npm run db:migrate` e inspección `\d recuperacion_recurso` | Migraciones aplicadas sin errores, CHECKs activos y columna `descontado_de_uso boolean NOT NULL DEFAULT false` | `npm run db:migrate` finalizó con exit `0` (`082_`, `085_`, `086_` aplicadas y esquema verificado) | APROBADO | 30/11/2026 13:17 | 05/12/2026 19:50 | chore(merge): sincronizar origin/develop (H25) y renumerar migraciones H75 (085, 086) |
| `CP-H75-API-19` | Documentación técnica del cierre de recuperación en `docs/api/eventos-atp.md` y reporte en terreno en `docs/api/misiones.md` | Documentación | Documentación Técnica | Media | Archivos `docs/api/eventos-atp.md` y `docs/api/misiones.md` en la rama | Verificación de consistencia RBAC (`reportes:crear`), payloads y códigos de error | Documentación alineada al 100% con los route handlers implementados | Paridad verificada entre `docs/api/misiones.md` (`reportes:crear`) y `reportar-cierre-recuperacion/route.ts` | APROBADO | 30/11/2026 13:14 | 05/12/2026 19:48 | fix(h75): resolver observaciones QA de inventario, RBAC y socket multi-sala |
| `CP-H75-API-20` | Ejecución de suites Vitest (dirigidas y global), chequeo de tipos `tsc --noEmit` y análisis estático ESLint | Automatización / Calidad Estática | Unit / Service / Route / TSC / Lint | Alta | Entorno Node/Vitest en `sgrai-api` | `vitest run` (12 archivos HU-75/OpenAPI), `npm test`, `npx next typegen && npx tsc --noEmit`, `npm run lint` | 100% de pruebas aprobadas, `0` errores TypeScript y `0` errores ESLint | `114/114` tests dirigidos (`104/104` + `10/10`) pass, `1442/1442` tests globales pass (`143` archivos en `11.36s`), `tsc` y `lint` `0` errores | APROBADO | 30/11/2026 13:17 | 05/12/2026 19:53 | fix(h75): resolver observaciones QA de inventario, RBAC y socket multi-sala |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H75-API-01	Reintegro atómico con discriminador descontado_de_uso en activo individual y flujos HU-29 -> HU-74 -> HU-75, HU-32 -> HU-74 -> HU-75 y mixto con cantidad_en_uso concurrente	Integridad / Regla de Negocio ICS	Repositorio / Transacción / BD	Crítica	QA759-GRANEL (inv=100, en_uso=5 concurrente) y QA759-ACTIVO (es_individual=true) probados en escenarios A (HU-29->74->75), B (HU-32->74->75) y C (mixto)	Flujo API completo POST /recuperacion, PATCH /recuperacion/[id], POST /asignar, POST /aceptar y POST /cerrar con Authorization: Bearer <token_encargado>	Activo individual en_uso=0; Escenario A inv=97, en_uso=5; Escenario B inv=99, en_uso=5; Escenario C inv=98, en_uso=5 preservando reserva externa	En PostgreSQL 16: QA759-ACTIVO en_uso=0 (DISPONIBLE); Escenario A inv=97, en_uso=5; Escenario B inv=99, en_uso=5; Escenario C inv=98, en_uso=5 con cero fugas ni alteración de reserva externa	CORREGIDO	30/11/2026 13:21	05/12/2026 19:58	fix(h75): resolver observaciones QA de inventario, RBAC y socket multi-sala
BUG-H75-API-02	Cierre completo de operativos con múltiples misiones y patrullas asignadas (listarMisionesParaCierrePorRecuperacionId)	Regla de Negocio ICS / Concurrencia	Repositorio / Servicio	Crítica	Operativo en EN_EJECUCION con dos misiones activas y dos patrullas distintas (PAT-QA759-01 y PAT-QA759-02)	POST /api/eventos-atp/recuperacion/[id]/cerrar con Authorization: Bearer <token_encargado> y consumos de cierre	Todas las misiones asociadas pasan a COMPLETADA y ambas patrullas transicionan a DISPONIBLE	MIS-2026-9105 y MIS-2026-9106 en COMPLETADA; PAT-QA759-01 y PAT-QA759-02 liberadas a DISPONIBLE	CORREGIDO	30/11/2026 13:21	05/12/2026 19:58	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
BUG-H75-API-03	Sincronización de rama con origin/develop sin conflictos y ejecución transaccional de npm run seed:h75	Integración / Base de Datos	Git / Fixture QA	Crítica	Rama feature/H75-cerrar-operativo-recuperacion fusionada con origin/develop tras PR H25	git rev-list --count origin/feature/H75-cerrar-operativo-recuperacion..origin/develop, git merge-tree --write-tree, npm run seed:h75 y --clean	0 commits detrás, fusión limpia sin conflictos y ejecución exitosa de seed:h75 y --clean (exit 0)	0 commits detrás de origin/develop, merge-tree limpio sin conflictos, seed:h75 y --clean exit 0	CORREGIDO	30/11/2026 13:17	05/12/2026 19:50	chore(merge): sincronizar origin/develop (H25) y renumerar migraciones H75 (085, 086)
BUG-H75-API-04	Rechazo de cierre sobre bajas lógicas (eliminado_en), resguardo de patrullas NO_DISPONIBLE y preservación de 'licencia' y otras asignaciones en personal	Integridad / Regla de Negocio ICS	Repositorio / Servicio	Alta	Operativo marcado con eliminado_en=NOW(); patrulla PAT-QA759-04 (NO_DISPONIBLE) con usuario en 'licencia'; y usuario con misión paralela en cuadrilla	POST /cerrar sobre operativo eliminado lógicamente y sobre operativo con PAT-QA759-03 + PAT-QA759-04	HTTP 404 ante baja lógica; PAT-QA759-04 permanece NO_DISPONIBLE; usuario en 'licencia' y líder con cuadrilla activa intactos	HTTP 404 en baja lógica; PAT-QA759-04 preservada NO_DISPONIBLE, usuario 0000...0006 en 'licencia' y carlos.delegado en 'en_mision' por cuadrilla activa	CORREGIDO	30/11/2026 13:21	05/12/2026 19:58	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
BUG-H75-API-05	Paridad RBAC con reportes:crear, pertenencia de patrulla y validaciones en POST /api/misiones/[id]/reportar-cierre-recuperacion	Seguridad / RBAC / Contrato	Route Handler / Docs	Alta	carlos.delegado@valdivia.cl (titular reportes:crear sin misiones:terreno:verificar), pedro.patrulla@valdivia.cl y callcenter@valdivia.cl	POST /api/misiones/[id]/reportar-cierre-recuperacion como líder carlos.delegado, no-miembro carlos.delegado, callcenter sin permiso y pedro.patrulla con duplicado/activo/200/409	HTTP 200 para líder con reportes:crear; HTTP 403 para no-miembro y sin permiso; HTTP 400 en duplicado/activo; HTTP 409 tras cierre	carlos.delegado líder 200 OK; no-miembro 403; callcenter 403 (reportes:crear); duplicado/activo 400; pedro 200; cerrado 409	CORREGIDO	30/11/2026 13:21	05/12/2026 19:58	fix(h75): resolver observaciones QA de inventario, RBAC y socket multi-sala
BUG-H75-API-06	Contrato OpenAPI con BearerAuth sin x-user-id, bloqueo .forUpdate("rr") ordenado y registradoPor en historial de cierre	Contrato API / Concurrencia / Auditoría	OpenAPI / Repositorio	Media	Spec OpenAPI generado en GET /openapi.json y operativo REC-2026-7501 cerrado	GET /openapi.json y GET /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001	OpenAPI expone security: [{"BearerAuth":[]}]; .forUpdate("rr") ordenado; historial CIERRE incluye registradoPor	OpenAPI retorna [{"BearerAuth":[]}] en ambos endpoints; historial[2] (CIERRE) retorna "registradoPor":{"id":"00000000-...0003","nombre":"Encargado de Operaciones"}	CORREGIDO	30/11/2026 13:21	05/12/2026 19:54	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
BUG-H75-API-07	Emisión deduplicada de recuperacion:actualizada con getSocketServer() y publicación única multi-sala en Redis Pub/Sub	Tiempo Real / Socket.io	Socket / Redis Pub/Sub	Media	Cliente Socket.io autenticado suscrito simultáneamente a ["sala:encargados", "encargado", "mapa"]	POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar con Authorization: Bearer <token_encargado>	Cliente multi-sala recibe exactamente 1 evento recuperacion:actualizada (accion: "CERRADA")	Cliente multi-sala (MULTI_3_ROOMS) recibió recuperacionActualizadaCount: 1 con accion: "CERRADA" y unit test 2/2 pass	CORREGIDO	02/12/2026 18:19	05/12/2026 19:54	fix(h75): resolver observaciones QA de inventario, RBAC y socket multi-sala
CP-H75-API-01	Cierre exitoso de operativo en estado EN_EJECUCION con devolución parcial de insumos a granel y trazabilidad de consumo (200 OK)	Funcional / Positiva	Integración / Endpoint	Crítica	Operativo REC-2026-7501 (seed:h75) en EN_EJECUCION con Kits (asignado 10) y Frazadas (asignado 12)	POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar con consumos: Kits=6, Frazadas=5	HTTP 200 OK, evento.estado="COMPLETADA", Kits reintegra 4 unidades (inv=44) y Frazadas reintegra 7 (inv=15)	HTTP 200 OK con estado="COMPLETADA", Kits (consumida=6, devuelta=4, inv=44) y Frazadas (consumida=5, devuelta=7, inv=15)	APROBADO	30/11/2026 13:21	05/12/2026 19:54	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-02	Persistencia de trazabilidad de cierre y reporte de patrulla en recuperacion y recuperacion_recurso (fecha_cierre, observaciones_cierre, cerrado_por_id, devuelto_en)	Integridad / Base de Datos	Repositorio / BD	Crítica	Operativo REC-2026-7501 y operativo E2E con reportePatrulla previo cerrados	Consulta API GET /api/eventos-atp/recuperacion/[id] y respuesta de POST /cerrar	Campos fechaCierre, observacionesCierre, cerradoPorId, consumosResumen, reportePatrulla y devueltoEn persistidos	Persistidos íntegramente en PostgreSQL y expuestos en GET /recuperacion/[id] (reportePatrulla y consumosResumen)	APROBADO	30/11/2026 13:21	05/12/2026 19:58	feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75)
CP-H75-API-03	Cierre automático de misión táctica asociada (EN_CURSO -> COMPLETADA) y registro de hito OPERATIVO_CONCLUIDO en mision_hito	Funcional / Auditoría ICS	Repositorio / Transacción	Crítica	Operativo REC-2026-7501 con misión MIS-2026-7501 en EN_CURSO	GET /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001 post-cierre	MIS-2026-7501 en COMPLETADA y hito OPERATIVO_CONCLUIDO registrado con Encargado de Operaciones	MIS-2026-7501 en COMPLETADA y historial[1] con titulo: "OPERATIVO_CONCLUIDO" y registradoPor poblado	APROBADO	30/11/2026 13:21	05/12/2026 19:54	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-04	Preservación de estado EN_RECUPERACION de patrulla cuando mantiene otra misión activa simultánea	Regla de Negocio ICS	Servicio / BD	Alta	Patrulla PAT-QA75-01 asignada simultáneamente a MIS-2026-9752 (EN_CURSO) y MIS-2026-9757 (DESPACHADA)	POST /cerrar sobre REC-2026-9755 mientras MIS-2026-9757 sigue DESPACHADA	patrullaLiberada: null y PAT-QA75-01 permanece en EN_RECUPERACION	HTTP 200 OK con patrullaLiberada: null y PAT-QA75-01 preservada en EN_RECUPERACION (y cubierto en recuperacion.cerrar.service.test.ts)	APROBADO	30/11/2026 13:21	02/12/2026 18:14	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-05	Liberación de patrulla a DISPONIBLE y de su líder a 'disponible' cuando concluye su última misión activa	Regla de Negocio ICS	Servicio / BD	Crítica	Patrulla PAT-QA759-01 sin otras misiones activas y líder pedro.patrulla@valdivia.cl en 'en_mision'	POST /cerrar sobre operativo de Escenario A y consulta SQL en patrulla_verificadora y usuario	patrulla.estado = "DISPONIBLE" y usuario.estado_operativo = 'disponible'	PAT-QA759-01 liberada a DISPONIBLE y pedro.patrulla@valdivia.cl actualizado a 'disponible' en PostgreSQL	APROBADO	30/11/2026 13:21	05/12/2026 19:58	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
CP-H75-API-06	Emisión WebSocket en tiempo real de recuperacion:actualizada (accion: "CERRADA") en salas encargado y mapa con deduplicación multi-sala y bloqueo anónimo	Tiempo Real / Socket.io	Integración / WebSocket	Crítica	Cuatro sockets: multi-sala ["sala:encargados","encargado","mapa"], ["encargado"], ["mapa"] y cliente anónimo	POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar	Cada cliente autenticado recibe exactamente 1 evento recuperacion:actualizada (accion: "CERRADA"); anónimo rechazado (0 eventos)	MULTI_3_ROOMS=1, ENC_ONLY=1, MAPA_ONLY=1 evento recuperacion:actualizada (CERRADA); ANON rechazado en unirse (0 eventos)	APROBADO	30/11/2026 13:23	05/12/2026 19:54	fix(h75): resolver observaciones QA de inventario, RBAC y socket multi-sala
CP-H75-API-07	Rechazo por ausencia de credenciales de autenticación (401 Unauthorized)	Seguridad / Autenticación	Route Handler	Crítica	Petición sin cabecera Authorization	POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar sin headers de auth	HTTP 401 Unauthorized solicitando Authorization: Bearer <token>	HTTP 401 Unauthorized confirmado en Ronda 3	APROBADO	30/11/2026 13:20	05/12/2026 19:54	feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75)
CP-H75-API-08	Rechazo RBAC para usuarios sin permiso recuperacion:cerrar (Call Center, Supervisor Estratégico y Patrulla Verificadora) (403 Forbidden)	Seguridad / RBAC	Route Handler / Auth	Crítica	Tokens JWT de roles sin permiso recuperacion:cerrar	POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar con token de callcenter@valdivia.cl (y los 3 roles en R2)	HTTP 403 Forbidden indicando ausencia del permiso recuperacion:cerrar	HTTP 403 Forbidden confirmado (No cuenta con el permiso requerido: recuperacion:cerrar)	APROBADO	30/11/2026 13:20	05/12/2026 19:54	feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75)
CP-H75-API-09	Rechazo por parámetro de ruta [id] con formato UUID inválido (400 Bad Request)	Validación / Contrato	Route Handler / Zod	Media	Token JWT de Encargado y parámetro not-a-uuid	POST /api/eventos-atp/recuperacion/not-a-uuid/cerrar con Authorization: Bearer <token_encargado>	HTTP 400 Bad Request con error en campo id	HTTP 400 Bad Request confirmado en Ronda 3	APROBADO	30/11/2026 13:20	05/12/2026 19:54	feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75)
CP-H75-API-10	Rechazo por cuerpo JSON malformado o no estructurado (400 Bad Request)	Validación / Robustez	Route Handler	Media	Token JWT de Encargado y body {malformed	POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar con -d '{malformed'	HTTP 400 Bad Request indicando payload JSON requerido	HTTP 400 Bad Request confirmado en R2 y cubierto por unit test de route handler	APROBADO	30/11/2026 13:20	02/12/2026 18:20	feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75)
CP-H75-API-11	Rechazo por resumenCierre inferior a 10 caracteres (400 Bad Request)	Validación / Esquema Zod	Route Handler / Schema	Alta	Token JWT de Encargado y {"resumenCierre":"Corto"}	POST /api/eventos-atp/recuperacion/99999999-9999-4999-8999-999999999999/cerrar con {"resumenCierre":"Corto"}	HTTP 400 Bad Request indicando longitud mínima de 10 caracteres en resumenCierre	HTTP 400 Bad Request confirmado en Ronda 3	APROBADO	30/11/2026 13:20	05/12/2026 19:58	feat(eventos-atp): definir esquemas zod y contrato openapi para cierre de recuperacion (HU-75)
CP-H75-API-12	Rechazo por recursoId duplicado o cantidadConsumida negativa en consumos (400 Bad Request)	Validación / Esquema Zod	Route Handler / Schema	Alta	Payload con cantidadConsumida: -1 en /cerrar y recursoId duplicado en /reportar-cierre-recuperacion	POST /cerrar (cantidadConsumida: -1) y POST /reportar-cierre-recuperacion (duplicado R_GRANEL)	HTTP 400 Bad Request en ambos escenarios	HTTP 400 Bad Request confirmado en Ronda 3	APROBADO	30/11/2026 13:20	05/12/2026 19:58	feat(eventos-atp): definir esquemas zod y contrato openapi para cierre de recuperacion (HU-75)
CP-H75-API-13	Rechazo por reporte de consumo sobre un recurso no asignado al operativo (400 Bad Request)	Validación / Regla de Negocio	Servicio / Endpoint	Alta	Operativo de Escenario A sin recurso 88888888-...8888 asignado	POST /cerrar con consumos: [{"recursoId":"88888888-8888-4888-8888-888888888888","cantidadConsumida":1}]	HTTP 400 Bad Request (ConsumoInvalidoError) indicando recurso ajeno al operativo	HTTP 400 Bad Request confirmado en Ronda 3	APROBADO	30/11/2026 13:20	05/12/2026 19:58	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-14	Rechazo cuando cantidadConsumida supera la cantidadAsignada del recurso (400 Bad Request)	Validación / Regla de Negocio	Servicio / Endpoint	Crítica	Operativo de Escenario A con QA759-GRANEL (cantidad_asignada = 8)	POST /cerrar con consumos: [{"recursoId":"75900000-...0001","cantidadConsumida":9}]	HTTP 400 Bad Request impidiendo generar remanente negativo	HTTP 400 Bad Request confirmado (La cantidad consumida (9) para "QA759-GRANEL" supera la cantidad asignada (8).)	APROBADO	30/11/2026 13:20	05/12/2026 19:58	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-15	Rechazo cuando se reporta cantidadConsumida > 0 para un activo individual (es_individual=true) en /cerrar y en /reportar-cierre-recuperacion (400 Bad Request)	Validación / Regla de Negocio	Servicio / Endpoint	Alta	Operativo de Escenario A con QA759-ACTIVO (es_individual=true)	POST /cerrar y POST /reportar-cierre-recuperacion con cantidadConsumida: 1 en 75900000-...0002	HTTP 400 Bad Request en ambos endpoints indicando que el activo individual no es consumible	HTTP 400 Bad Request confirmado en ambos endpoints en Ronda 3	APROBADO	30/11/2026 13:21	05/12/2026 19:58	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
CP-H75-API-16	Rechazo cuando el identificador UUID del operativo no existe en base de datos (404 Not Found)	Funcional / Negativa	Repositorio / Endpoint	Alta	UUID 99999999-9999-4999-8999-999999999999 inexistente en recuperacion y payload válido (>=10 chars)	POST /api/eventos-atp/recuperacion/99999999-9999-4999-8999-999999999999/cerrar con resumenCierre válido	HTTP 404 Not Found indicando operativo no encontrado	HTTP 404 Not Found (El operativo de recuperación indicado no fue encontrado.)	APROBADO	30/11/2026 13:20	05/12/2026 19:58	feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75)
CP-H75-API-17	Rechazo de cierre para operativos en estados no cerrables (PLANIFICADA, COMPLETADA) e idempotencia post-cierre en /cerrar y /reportar-cierre-recuperacion (409 Conflict)	Regla de Negocio / Concurrencia	Servicio / Endpoint	Crítica	Operativos REC-2026-7502 (PLANIFICADA), REC-2026-7503 (COMPLETADA), REC-2026-7501 cerrado y misión cerrada	POST /cerrar sobre PLANIFICADA/COMPLETADA/reintento y POST /reportar-cierre-recuperacion post-cierre	HTTP 409 Conflict en todos los casos	HTTP 409 Conflict confirmado en los 4 escenarios en Ronda 3	APROBADO	30/11/2026 13:21	05/12/2026 19:58	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
CP-H75-API-18	Aplicación de migraciones 082_recuperacion_cierre_inventario, 085_recuperacion_reporte_patrulla y 086_recuperacion_recurso_descontado_de_uso con CHECKs y columna descontado_de_uso	Base de Datos / Esquema	Migración / PostgreSQL	Alta	Base de datos PostgreSQL 16 accesible en puerto 5001	npm run db:migrate e inspección \d recuperacion_recurso	Migraciones aplicadas sin errores, CHECKs activos y columna descontado_de_uso boolean NOT NULL DEFAULT false	npm run db:migrate finalizó con exit 0 (082_, 085_, 086_ aplicadas y esquema verificado)	APROBADO	30/11/2026 13:17	05/12/2026 19:50	chore(merge): sincronizar origin/develop (H25) y renumerar migraciones H75 (085, 086)
CP-H75-API-19	Documentación técnica del cierre de recuperación en docs/api/eventos-atp.md y reporte en terreno en docs/api/misiones.md	Documentación	Documentación Técnica	Media	Archivos docs/api/eventos-atp.md y docs/api/misiones.md en la rama	Verificación de consistencia RBAC (reportes:crear), payloads y códigos de error	Documentación alineada al 100% con los route handlers implementados	Paridad verificada entre docs/api/misiones.md (reportes:crear) y reportar-cierre-recuperacion/route.ts	APROBADO	30/11/2026 13:14	05/12/2026 19:48	fix(h75): resolver observaciones QA de inventario, RBAC y socket multi-sala
CP-H75-API-20	Ejecución de suites Vitest (dirigidas y global), chequeo de tipos tsc --noEmit y análisis estático ESLint	Automatización / Calidad Estática	Unit / Service / Route / TSC / Lint	Alta	Entorno Node/Vitest en sgrai-api	vitest run (12 archivos HU-75/OpenAPI), npm test, npx next typegen && npx tsc --noEmit, npm run lint	100% de pruebas aprobadas, 0 errores TypeScript y 0 errores ESLint	114/114 tests dirigidos (104/104 + 10/10) pass, 1442/1442 tests globales pass (143 archivos en 11.36s), tsc y lint 0 errores	APROBADO	30/11/2026 13:17	05/12/2026 19:53	fix(h75): resolver observaciones QA de inventario, RBAC y socket multi-sala
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Reales de Re-Test Final (Ronda 3)

### 5.1. Suites Automatizadas Vitest, Chequeo de Tipos y ESLint (`CP-H75-API-20`)

```bash
npx vitest run \
  src/app/api/eventos-atp/recuperacion/\[id\]/cerrar/__tests__/route.test.ts \
  src/modules/eventos-atp/__tests__/recuperacion.cerrar.service.test.ts \
  src/modules/eventos-atp/__tests__/recuperacion.service.test.ts \
  src/modules/eventos-atp/__tests__/recuperacion.asignar.service.test.ts \
  src/lib/db/migrations/__tests__/082_recuperacion_cierre_inventario.test.ts \
  src/lib/db/migrations/__tests__/086_recuperacion_recurso_descontado_de_uso.test.ts \
  src/app/api/misiones/\[id\]/reportar-cierre-recuperacion/__tests__/route.test.ts \
  src/modules/misiones/__tests__/mision-aceptar.repository.test.ts \
  src/lib/socket/__tests__/recuperacion.socket.test.ts \
  src/app/openapi.json/__tests__/route.test.ts

npx vitest run \
  src/modules/misiones/__tests__/mision-reportar-cierre-recuperacion.test.ts \
  src/modules/eventos-atp/__tests__/recuperacion.repository.test.ts

npm test
npx next typegen && npx tsc --noEmit
npm run lint
```

**Evidencia obtenida:**
```text
 ✓ src/lib/socket/__tests__/recuperacion.socket.test.ts (2 tests) 6ms
 ✓ src/lib/db/migrations/__tests__/086_recuperacion_recurso_descontado_de_uso.test.ts (2 tests) 4ms
 ✓ src/lib/db/migrations/__tests__/082_recuperacion_cierre_inventario.test.ts (2 tests) 4ms
 ✓ src/app/api/misiones/[id]/reportar-cierre-recuperacion/__tests__/route.test.ts (4 tests) 22ms
 ✓ src/modules/misiones/__tests__/mision-aceptar.repository.test.ts (10 tests) 20ms
 ✓ src/modules/eventos-atp/__tests__/recuperacion.asignar.service.test.ts (16 tests) 17ms
 ✓ src/modules/eventos-atp/__tests__/recuperacion.cerrar.service.test.ts (21 tests) 22ms
 ✓ src/modules/eventos-atp/__tests__/recuperacion.service.test.ts (37 tests) 47ms
 ✓ src/app/api/eventos-atp/recuperacion/[id]/cerrar/__tests__/route.test.ts (9 tests) 22ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 162ms
 Test Files  10 passed (10) | Tests  104 passed (104)

 ✓ src/modules/eventos-atp/__tests__/recuperacion.repository.test.ts (6 tests) 7ms
 ✓ src/modules/misiones/__tests__/mision-reportar-cierre-recuperacion.test.ts (4 tests) 7ms
 Test Files  2 passed (2) | Tests  10 passed (10)

Suite global (`npm test`): Test Files  143 passed (143) | Tests  1442 passed (1442) | Duration  11.36s
TypeScript (`tsc --noEmit`): 0 errors
ESLint (`npm run lint`): 0 errors
```

### 5.2. Sincronización Git, Migraciones Kysely y Fixture `seed:h75` (`BUG-H75-API-03`, `CP-H75-API-18`)

```bash
git rev-list --count origin/feature/H75-cerrar-operativo-recuperacion..origin/develop
git merge-tree --write-tree origin/develop origin/feature/H75-cerrar-operativo-recuperacion
npm run db:migrate
npm run seed:h75
npm run seed:h75 -- --clean
```

**Evidencia obtenida:**
```text
Behind origin/develop: 0
git merge-tree: MERGE_TREE_CLEAN

[OK] Migración Kysely ejecutada con éxito: "082_recuperacion_cierre_inventario"
[OK] Migración Kysely ejecutada con éxito: "083_evento_asistencia_social_detalles_evaluacion"
[OK] Migración Kysely ejecutada con éxito: "084_evento_asistencia_social_incidente_unicidad"
[OK] Migración Kysely ejecutada con éxito: "085_recuperacion_reporte_patrulla"
[OK] Migración Kysely ejecutada con éxito: "086_recuperacion_recurso_descontado_de_uso"
Columna verificada en `recuperacion_recurso`: `descontado_de_uso | boolean | not null | false`

Fixture H75 sembrado exitosamente.
Limpieza de fixture H75 completada.
```

### 5.3. Verificación en Vivo de Corrección `BUG-H75-API-01` (Flujos E2E `HU-29 -> HU-74 -> HU-75`, `HU-32 -> HU-74 -> HU-75` y Mixto)

```bash
# Recurso QA759-GRANEL inicial en PostgreSQL: cantidad_inventario = 100, cantidad_en_uso = 5 (reserva concurrente externa)
# Recurso QA759-ACTIVO inicial en PostgreSQL: es_individual = true, cantidad_inventario = 1, cantidad_en_uso = 0

# 1. Flujo A (HU-29=10 -> HU-74=8 -> HU-36 aceptar -> HU-75 cerrar con consumo=3)
curl -sS -X POST http://localhost:3001/api/eventos-atp/recuperacion \
  -H "Authorization: Bearer $TOKEN_ENC" -H "Content-Type: application/json" \
  -d '{"nombre":"QA759 Escenario A E2E","sector":"Niebla","prioridad":"ALTA","latitud":-39.8685,"longitud":-73.3958,"patrullaId":"75950000-0000-4000-8000-000000000001","familiasAfectadas":5,"recursos":[{"recursoId":"75900000-0000-4000-8000-000000000001","cantidad":10},{"recursoId":"75900000-0000-4000-8000-000000000002","cantidad":1}]}'

curl -sS -X PATCH http://localhost:3001/api/eventos-atp/recuperacion/$REC_A_ID \
  -H "Authorization: Bearer $TOKEN_ENC" -H "Content-Type: application/json" \
  -d '{"recursos":[{"recursoId":"75900000-0000-4000-8000-000000000001","cantidad":8},{"recursoId":"75900000-0000-4000-8000-000000000002","cantidad":1}]}'

curl -sS -X POST http://localhost:3001/api/misiones/$MIS_A_ID/aceptar \
  -H "Authorization: Bearer $TOKEN_PEDRO"

curl -sS -X POST http://localhost:3001/api/eventos-atp/recuperacion/$REC_A_ID/cerrar \
  -H "Authorization: Bearer $TOKEN_ENC" -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Cierre formal Escenario A tras reporte de patrulla.","consumos":[{"recursoId":"75900000-0000-4000-8000-000000000001","cantidadConsumida":3},{"recursoId":"75900000-0000-4000-8000-000000000002","cantidadConsumida":0}]}'

# 2. Flujo B (HU-32 reserva=6 -> HU-74 editar=4 -> HU-36 aceptar -> HU-75 cerrar consumo=1) y Flujo C (Mixto HU-29=4 + HU-32=5 -> HU-75 cerrar consumo=2)
```

**Evidencias reales obtenidas en PostgreSQL 16:**
```text
-- Escenario A (HU-29 -> HU-74 -> HU-36 -> HU-75):
Tras HU-29: QA759-GRANEL inv=90, en_uso=5 | QA759-ACTIVO inv=1, en_uso=1 (ASIGNADO) | RR: mision_id!=NULL (t), descontado_de_uso=f, asignada=10
Tras HU-74: QA759-GRANEL inv=92, en_uso=5 | QA759-ACTIVO inv=1, en_uso=1 (ASIGNADO) | RR: mision_id!=NULL (t), descontado_de_uso=f, asignada=8
Tras HU-36 aceptar: HTTP 200 | mision.estado = EN_CURSO
Tras HU-75 (consumo=3): HTTP 200 | QA759-GRANEL inv=97, en_uso=5 (DISPONIBLE) | QA759-ACTIVO inv=1, en_uso=0 (DISPONIBLE) | PAT-QA759-01 = DISPONIBLE | pedro = disponible

-- Escenario B (HU-32 -> HU-74 -> HU-36 -> HU-75 multi-misión):
Tras HU-32 (6): HTTP 200 | QA759-GRANEL inv=100, en_uso=11 | descontado_de_uso=t, asignada=6
Tras HU-74 (4): HTTP 200 | QA759-GRANEL inv=100, en_uso=9  | descontado_de_uso=t, asignada=4
Tras HU-75 (consumo=1): HTTP 200 | QA759-GRANEL inv=99, en_uso=5 (DISPONIBLE) | MIS-2026-9105 & 9106 = COMPLETADA | PAT-QA759-01 & 02 = DISPONIBLE

-- Escenario C (Mixto HU-29=4 + HU-32=5 -> HU-75 consumo=2):
Previo cierre: QA759-GRANEL inv=96, en_uso=10 | filas: (descontado_de_uso=f, cant=4), (descontado_de_uso=t, cant=5)
Tras HU-75 (consumo=2): HTTP 200 | QA759-GRANEL inv=98, en_uso=5 (DISPONIBLE) | filas: (f, asig=4, cons=0, dev=4), (t, asig=5, cons=2, dev=3)
```

### 5.4. Verificación en Vivo de Corrección `BUG-H75-API-05` (Paridad RBAC `reportes:crear` en `/reportar-cierre-recuperacion`)

```bash
# 1. Usuario carlos.delegado@valdivia.cl (permisos: reportes:crear; sin misiones:terreno:verificar) como líder de PAT-QA759-03
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/misiones/$MIS_CARLOS_ID/reportar-cierre-recuperacion \
  -H "Authorization: Bearer $TOKEN_CARLOS" -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Reporte de terreno enviado por usuario con permiso reportes:crear sin misiones:terreno:verificar.","consumos":[{"recursoId":"75900000-0000-4000-8000-000000000002","cantidadConsumida":0}]}'

# 2. Usuario carlos.delegado@valdivia.cl intentando reportar misión de PAT-QA759-01 (no asignada a su patrulla)
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/misiones/$MIS_PEDRO_ID/reportar-cierre-recuperacion \
  -H "Authorization: Bearer $TOKEN_CARLOS" -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Intento de reporte por usuario fuera de patrulla"}'

# 3. Usuario callcenter@valdivia.cl (sin permiso reportes:crear)
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/misiones/$MIS_PEDRO_ID/reportar-cierre-recuperacion \
  -H "Authorization: Bearer $TOKEN_CALLCENTER" -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Intento sin permiso reportes:crear"}'
```

**Respuestas reales obtenidas:**
```text
# 1. carlos.delegado como líder (reportes:crear):
HTTP:200
{"message":"Reporte de cierre enviado al Centro de Mando. Pendiente de confirmación formal.","data":{"misionId":"54951dd1-4a54-4c2a-a9aa-5139cb19adbb","recuperacionId":"864ff046-5976-4366-90de-e507ca10b6f2","reportePatrulla":{"resumen":"Reporte de terreno enviado por usuario con permiso reportes:crear sin misiones:terreno:verificar.","consumos":[{"recursoId":"75900000-0000-4000-8000-000000000002","cantidadConsumida":0}],"reportadoEn":"2026-12-05T22:58:10.407Z","reportadoPor":{"id":"00000000-0000-4000-8000-000000000005","nombre":"Carlos Morales Delegado"}}}}

# 2. carlos.delegado ajeno a la patrulla:
HTTP:403
{"message":"No está autorizado para reportar el cierre de una misión asignada a otra patrulla."}

# 3. callcenter@valdivia.cl sin permiso reportes:crear:
HTTP:403
{"message":"No cuenta con el permiso requerido: reportes:crear"}
```

### 5.5. Verificación en Vivo de Corrección `BUG-H75-API-07` / `CP-H75-API-06` (Socket.io Multi-Sala y `seed:h75`)

```bash
# Clientes Socket.io autenticados conectados por polling EIO=4 con Authorization: Bearer $TOKEN_ENC:
# - MULTI_3_ROOMS unido a ["sala:encargados", "encargado", "mapa"]
# - ENC_ONLY unido a ["encargado"]
# - MAPA_ONLY unido a ["mapa"]
# - ANON (sin token) intentando unirse a ["mapa", "encargado"]
curl -sS -X POST http://localhost:3001/api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar \
  -H "Authorization: Bearer $TOKEN_ENC" -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Operativo concluido en Ronda 3 QA con entrega parcial de kits y frazadas.","consumos":[{"recursoId":"75000000-0000-4000-8000-000000000001","cantidadConsumida":6},{"recursoId":"75000000-0000-4000-8000-000000000002","cantidadConsumida":5}]}'
```

**Evidencias reales obtenidas:**
```text
CLOSE_HTTP: 200
SOCK_ANON_JOIN: [{"room":"mapa","ackRaw":"431[{\"ok\":false,\"error\":\"Se requiere autenticación JWT para suscribirse a la sala 'mapa'.\"}]"},{"room":"encargado","ackRaw":"432[{\"ok\":false,\"error\":\"Se requiere autenticación JWT para suscribirse a la sala 'encargado'.\"}]"}]
SOCK_MULTI_JOIN: [{"room":"sala:encargados","ackRaw":"431[{\"ok\":true}]"},{"room":"encargado","ackRaw":"432[{\"ok\":true}]"},{"room":"mapa","ackRaw":"433[{\"ok\":true}]"}]
SOCK_MULTI_3_ROOMS_SUMMARY: {"recuperacionActualizadaCount":1,"payload":[{"id":"75100000-0000-4000-8000-000000000001","codigo":"REC-2026-7501","estado":"COMPLETADA","accion":"CERRADA"}]}
SOCK_ENC_ONLY_SUMMARY: {"recuperacionActualizadaCount":1,"payload":[{"id":"75100000-0000-4000-8000-000000000001","codigo":"REC-2026-7501","estado":"COMPLETADA","accion":"CERRADA"}]}
SOCK_MAPA_ONLY_SUMMARY: {"recuperacionActualizadaCount":1,"payload":[{"id":"75100000-0000-4000-8000-000000000001","codigo":"REC-2026-7501","estado":"COMPLETADA","accion":"CERRADA"}]}
SOCK_ANON_SUMMARY: {"recuperacionActualizadaCount":0}
```

### 5.6. Regresión de OpenAPI, Contrato de Seguridad y Estados Error (`BUG-H75-API-06`, `CP-H75-API-07` a `17`)

```bash
curl -sS http://localhost:3001/openapi.json | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log('cerrar:', JSON.stringify(d.paths['/api/eventos-atp/recuperacion/{id}/cerrar']?.post?.security), '\nreportar:', JSON.stringify(d.paths['/api/misiones/{id}/reportar-cierre-recuperacion']?.post?.security));"
curl -sS -w "\nHTTP:%{http_code}\n" -X POST http://localhost:3001/api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar -H "Content-Type: application/json" -d '{"resumenCierre":"Intento sin auth"}'
curl -sS -w "\nHTTP:%{http_code}\n" -X POST http://localhost:3001/api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar -H "Authorization: Bearer $TOKEN_CALLCENTER" -H "Content-Type: application/json" -d '{"resumenCierre":"Intento Call Center sin permiso"}'
curl -sS -w "\nHTTP:%{http_code}\n" -X POST http://localhost:3001/api/eventos-atp/recuperacion/99999999-9999-4999-8999-999999999999/cerrar -H "Authorization: Bearer $TOKEN_ENC" -H "Content-Type: application/json" -d '{"resumenCierre":"Resumen de prueba valido para verificar 404 real."}'
curl -sS -w "\nHTTP:%{http_code}\n" -X POST http://localhost:3001/api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000002/cerrar -H "Authorization: Bearer $TOKEN_ENC" -H "Content-Type: application/json" -d '{"resumenCierre":"Planificada no cerrable"}'
```

**Evidencias obtenidas:**
```text
cerrar: [{"BearerAuth":[]}]
reportar: [{"BearerAuth":[]}]
401_TEST: HTTP 401 {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
403_TEST: HTTP 403 {"message":"No cuenta con el permiso requerido: recuperacion:cerrar"}
404_REAL: HTTP 404 {"message":"El operativo de recuperación indicado no fue encontrado."}
409_PLAN: HTTP 409 {"message":"Solo es posible declarar concluido un operativo en estado EN_EJECUCION (estado actual: PLANIFICADA)."}
409_COMP: HTTP 409 {"message":"Solo es posible declarar concluido un operativo en estado EN_EJECUCION (estado actual: COMPLETADA)."}
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio de Aceptación / Requisito HU-75 | Alcance Backend API | Casos de Prueba Asociados | Defectos Condicionantes | Estado |
|---|---|---|---|:---:|
| **CA-1:** Acción 'Declarar Concluido' disponible para operativo en estado `EN_EJECUCION` | Validación estricta de precondición `recuperacion.estado === 'EN_EJECUCION'`, baja lógica (`eliminado_en IS NULL`), RBAC `recuperacion:cerrar` y rechazo `409 Conflict` | `CP-H75-API-01`, `CP-H75-API-07`, `CP-H75-API-08`, `CP-H75-API-16`, `CP-H75-API-17`, `BUG-H75-API-04` | Ninguno (todos subsanados) | 🟢 **CUMPLIDO** |
| **CA-2:** Confirmación explícita requiriendo resumen de cierre | Validación obligatoria Zod de `resumenCierre` (10 a 2000 caracteres), reporte previo de patrulla bajo `reportes:crear` y persistencia en `observaciones_cierre` y `mision_hito` | `CP-H75-API-02`, `CP-H75-API-03`, `CP-H75-API-10`, `CP-H75-API-11`, `BUG-H75-API-05` | Ninguno (`BUG-H75-API-05` subsanado) | 🟢 **CUMPLIDO** |
| **CA-3 (1):** Actualizar atómicamente `recuperacion.estado = 'COMPLETADA'` | Transacción Kysely con `FOR UPDATE`, `fecha_cierre`, `observaciones_cierre`, `cerrado_por_id` y trazabilidad completa en historial | `CP-H75-API-01`, `CP-H75-API-02`, `CP-H75-API-18`, `BUG-H75-API-06` | Ninguno (todos subsanados) | 🟢 **CUMPLIDO** |
| **CA-3 (2):** Reintegrar recursos no utilizados al inventario (`recurso.cantidad_en_uso`) | Devolución atómica con discriminador `descontado_de_uso` sin fuga de stock ni alteración de reservas concurrentes en modelos HU-29, HU-74, HU-32 y mixto, además de liberación de activos individuales | `CP-H75-API-01`, `CP-H75-API-12`, `CP-H75-API-13`, `CP-H75-API-14`, `CP-H75-API-15`, `BUG-H75-API-01` | Ninguno (`BUG-H75-API-01` subsanado) | 🟢 **CUMPLIDO** |
| **CA-3 (3):** Transicionar patrullas asignadas a `DISPONIBLE` | Cierre de todas las misiones activas del operativo y liberación de patrullas activas sin otras misiones ni estado `NO_DISPONIBLE`, respetando licencias y asignaciones paralelas de personal | `CP-H75-API-03`, `CP-H75-API-04`, `CP-H75-API-05`, `BUG-H75-API-02`, `BUG-H75-API-04` | Ninguno (todos subsanados) | 🟢 **CUMPLIDO** |
| **CA-4:** Emitir notificación WebSocket `recuperacion:actualizada` a salas `encargado` y `mapa` | Emisión post-commit deduplicada con `getSocketServer()` hacia `["sala:encargados", "encargado", "mapa"]` en memoria y mediante publicación única Redis Pub/Sub | `CP-H75-API-06`, `CP-H75-API-20`, `BUG-H75-API-07` | Ninguno (`BUG-H75-API-07` subsanado) | 🟢 **CUMPLIDO** |
| **Contrato OpenAPI, Documentación y Control de Versiones** | Esquema OpenAPI 3.0 con `BearerAuth`, documentación en `docs/api/`, fixture `seed:h75` funcional, migraciones `082_`/`085_`/`086_` y rama sincronizada con `origin/develop` | `CP-H75-API-18`, `CP-H75-API-19`, `CP-H75-API-20`, `BUG-H75-API-03`, `BUG-H75-API-05`, `BUG-H75-API-06` | Ninguno (todos subsanados) | 🟢 **CUMPLIDO** |

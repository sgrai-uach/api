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
>  
> **Fecha de Auditoría Inicial:** 30/11/2026 13:24.  
> **Fecha de Re-Test:** 02/12/2026 18:20.  
> **Estado de Certificación:** 🔴 **RECHAZADO / CAMBIOS SOLICITADOS (4 Defectos Subsanados, 3 Defectos Abiertos: 1 Crítico, 1 Alto, 1 Medio)**.

---

## 1. Resumen Ejecutivo de Auditoría Técnica y Re-Test

Tras la incorporación del merge con `develop` (`Merge branch 'develop' into feature/H75-cerrar-operativo-recuperacion`) y el commit correctivo (`fix(h75): resolver observaciones QA en cierre y reporte de recuperación`), se ejecutó una segunda ronda completa de **Re-Test** sobre `feature/H75-cerrar-operativo-recuperacion` incluyendo validación de migraciones Kysely (`npm run db:migrate`), ejecución del fixture `npm run seed:h75`, chequeo de tipos (`npx next typegen && npx tsc --noEmit`), análisis estático ESLint (`npm run lint`), suite completa Vitest (`131` archivos, `1318` pruebas), verificación de contrato OpenAPI (`GET /openapi.json`), pruebas HTTP y SQL end-to-end contra PostgreSQL 16 y captura de eventos Socket.io autenticados.

### Verificación de Correcciones en Re-Test (02/12/2026)
1. **Sincronización con `develop` y Fixture `npm run seed:h75` (`BUG-H75-API-03` — Resuelto):** La rama quedó alineada a `0` commits detrás de `develop` y `git merge-tree --write-tree develop HEAD` resulta limpio sin conflictos. `scripts/seed-h75.ts` removió la columna inexistente `creado_por_id` y ejecuta siembra y limpieza dentro de `db.transaction()` (`exit code 0`), validado en vivo con respuestas `200` y `409`.
2. **Cierre Completo Multi-Misión y Multi-Patrulla (`BUG-H75-API-02` — Resuelto):** `listarMisionesParaCierrePorRecuperacionId` (`src/modules/eventos-atp/recuperacion.repository.ts:490-510`) ordena determinísticamente por `creado_en ASC` con `.forUpdate()`. En pruebas en vivo sobre un operativo con dos misiones `EN_CURSO` (`MIS-2026-9753` y `MIS-2026-9754`), ambas transicionaron a `COMPLETADA` y ambas patrullas (`PAT-QA75-02` y `PAT-QA75-03`) pasaron a `DISPONIBLE`.
3. **Resguardo de Bajas Lógicas, Patrullas `NO_DISPONIBLE` y Disponibilidad de Personal (`BUG-H75-API-04` — Resuelto):** `bloquearRecuperacionPorId` filtra `eliminado_en IS NULL` retornando `HTTP 404 Not Found` ante operativos eliminados lógicamente (`REC-2026-9757`). `actualizarEstadoPatrulla` y `cerrarRecuperacionService` preservan patrullas inactivas, eliminadas o en `NO_DISPONIBLE` (`PAT-QA75-04`, `PAT-QA75-05`), y `actualizarEstadoPersonalLider` respeta estados `'licencia'` y transiciona únicamente usuarios activos en `'en_mision'` sin otras asignaciones activas (`pedro.patrulla@valdivia.cl` liberado a `'disponible'`).
4. **Contrato OpenAPI `BearerAuth`, Bloqueo `FOR UPDATE` Ordenado y Trazabilidad en Historial (`BUG-H75-API-06` — Resuelto):** `src/lib/openapi/index.ts` declara `security: [{ BearerAuth: [] }]` sin cabeceras manuales `x-user-id` en ambos endpoints; `listarAsignacionesPendientesDevolucion` aplica `.orderBy("rr.id", "asc").forUpdate("rr")`; y `obtenerRecuperacionDetallePorIdRepo` resuelve `cerrado_por_id` poblando `registradoPor` en el hito `CIERRE` del historial.
5. **Reintegro Parcialmente Corregido — Persiste Corrupción Cruzada `HU-29 -> HU-74 -> HU-75` (`BUG-H75-API-01` — Abierto):** Se corrigió la liberación de activos individuales (`cantidad_en_uso: 1 -> 0`, `disponible_real = 1`) y la reconciliación directa de reservas HU-32 (`cantidad_inventario: 50 -> 46`, `cantidad_en_uso: 10 -> 0`). No obstante, cuando un operativo creado con descuento directo de `cantidad_inventario` (HU-29) se edita vía HU-74 (`PATCH /api/eventos-atp/recuperacion/[id]`), `editarEventoRecuperacionService` (`src/modules/eventos-atp/recuperacion.service.ts:1094`) asigna `mision_id` sobre filas que modificaron `cantidad_inventario`. Al cerrarse luego en HU-75 existiendo reservas concurrentes en `cantidad_en_uso` de otra unidad operativa (`cantidad_en_uso = 5`), `cerrarRecuperacionService` descuenta por error esas `5` unidades de `cantidad_en_uso` y omite reintegrarlas a `cantidad_inventario` (`43` en lugar de `48`).
6. **Validaciones Corregidas en Reporte de Patrulla — Persiste Inconsistencia RBAC (`BUG-H75-API-05` — Abierto):** Se corrigieron los duplicados y paridad GPS en `ReportarCierreRecuperacionInputSchema`, la validación de activos individuales y patrulla activa en `reportarCierreRecuperacionRepo`, el tipado `082` en `src/lib/db/types.ts`, la propagación de `fechaInicio` en `mision:actualizada`, la validación de estado en `aceptarMisionPatrullaRepo` (`409` sobre operativo `COMPLETADA`), las pruebas unitarias (`7` tests) y la documentación en `docs/api/misiones.md`. Sin embargo, persiste una discrepancia RBAC: `docs/api/misiones.md` especifica el permiso `reportes:crear`, mientras que `src/app/api/misiones/[id]/reportar-cierre-recuperacion/route.ts:33` exige `misiones:terreno:verificar` (`carlos.delegado@valdivia.cl` con `reportes:crear` recibe `403` por permiso en lugar de validación de pertenencia).
7. **Regresión Post-Merge en Deduplicación Socket.io de `recuperacion:actualizada` (`BUG-H75-API-07` — Abierto):** Tras el merge con `develop`, `emitirRecuperacionActualizada` (`src/lib/socket/index.ts:461-486`) aún evalúa `ioInstance` en lugar de `getSocketServer()` y publica tres mensajes Redis separados (`"sala:encargados"`, `"encargado"`, `"mapa"`) en vez de un único arreglo `room`, provocando que un cliente suscrito a las tres salas reciba el evento `recuperacion:actualizada` (`accion: "CERRADA"`) triplicado.

| Métrica de Calidad | Auditoría Inicial (30/11/2026) | Re-Test (02/12/2026) | Observaciones Técnicas |
|---|:---:|:---:|---|
| **Total de Casos de Prueba en Matriz** | **26** | **27** | 7 Defectos (`BUG-H75-API-01` a `07`) + 20 Casos Funcionales, RBAC, Validación, Persistencia y WebSocket (`CP-H75-API-01` a `20`) |
| **Casos Aprobados / Corregidos** | **20** | **23** | 4 defectos subsanados (`BUG-02`, `BUG-03`, `BUG-04`, `BUG-06`) + 19 casos `APROBADO` |
| **Defectos Abiertos / Casos Fallidos** | **6** | **4** | 3 defectos abiertos (`BUG-01` Crítico, `BUG-05` Alto, `BUG-07` Medio) + 1 caso fallido (`CP-H75-API-06`) |
| **Casos Bloqueados (Blocked)** | **0** | **0** | Sin bloqueos de infraestructura externa |
| **Tasa de Aprobación Global (% Pass)** | **76.9%** | **85.2%** | Se requieren correcciones finales sobre los 3 defectos abiertos antes del merge |
| **Suite Dirigida HU-75 y OpenAPI (Vitest)** | **38/38 tests pass** | **47/47 tests pass** | 7 archivos (`cerrar/route`, `reportar-cierre-recuperacion/route`, `cerrar.service`, `mision-reportar-cierre`, `081`, `mision-aceptar.repo`, `openapi`) |
| **Suite Global del Repositorio (`npm test`)** | **911/911 tests pass** | **1318/1318 tests pass** | 131 archivos ejecutados en `10.96s` sin fallos |
| **Chequeo de Tipos y ESLint (`tsc` / `lint`)** | Sin errores ESLint | **0 errores** | `npx next typegen && npx tsc --noEmit` limpio y `npm run lint` con `0` errores |
| **Migraciones y Fixture (`db:migrate` / `seed:h75`)** | 🔴 `seed:h75` fallido | 🟢 **Ejecución limpia** | `075_`, `081_`, `082_` aplicadas; `npm run seed:h75` y `--clean` finalizan con exit code `0` |
| **Integración con `develop` (`merge-tree`)** | 🔴 **9 conflictos** | 🟢 **0 conflictos** | Rama a `0` commits detrás de `develop` |

---

## 2. Registro Técnico de Defectos

### `BUG-H75-API-01`: Corrupción de Stock Cruzada en Flujo `HU-29 -> HU-74 -> HU-75` Cuando Existen Reservas Concurrentes en `cantidad_en_uso`
* **Severidad:** **CRÍTICA** (Pérdida de Inventario Físico y Liberación Indebida de Reservas Concurrentes de Otras Unidades).
* **Estado Post Re-Test (02/12/2026 18:14):** 🔴 **`ABIERTO`** (Subsanados activos individuales y reservas puras HU-32; persiste fallo en flujo `HU-29 -> HU-74 -> HU-75`).
* **Archivos Afectados:**
  * `src/modules/eventos-atp/recuperacion.service.ts` (Líneas 1075-1097 y 1384-1545)
  * `src/modules/eventos-atp/recuperacion.repository.ts` (Líneas 793-859)
* **Verificación en Re-Test:**  
  1. Activos individuales (`Motobomba Honda QA-H75`, `es_individual = true`): `liberarRecursoIndividual` decrementó correctamente `cantidad_en_uso` (`1 -> 0`) dejando `estado = 'DISPONIBLE'` y `disponible_real = 1`.
  2. Reservas directas HU-32 (`Sacos Arena H32 QA-H75`, `inv=50, en_uso=10, consumido=4`): `liberarReservaGranelEnCierre` dejó `cantidad_inventario = 46`, `cantidad_en_uso = 0`, `disponible_real = 46`.
  3. **Defecto persistente reproducido en vivo (`HU-29 -> HU-74 -> HU-36 -> HU-75`):** Sobre `Bolsas Arena E2E QA-H75` con `cantidad_inventario = 50` y `cantidad_en_uso = 5` (asignados a una cuadrilla concurrente):
     * `POST /api/eventos-atp/recuperacion` (10 unidades) rebajó `cantidad_inventario` a `40` (`cantidad_en_uso = 5`, `mision_id = NULL`).
     * `PATCH /api/eventos-atp/recuperacion/[id]` (editado a 12 unidades) rebajó `cantidad_inventario` a `38` (`cantidad_en_uso = 5`), pero `editarEventoRecuperacionService` asignó `mision_id = aabeffd8-2ce9-4056-8785-32f98f4ce950` en `recuperacion_recurso`.
     * `POST /api/eventos-atp/recuperacion/[id]/cerrar` con `cantidadConsumida = 2` clasificó la fila como reserva `cantidad_en_uso` por tener `mision_id != null`, dejando en PostgreSQL `cantidad_inventario = 43` (se perdieron `5` unidades; debía ser `48`) y `cantidad_en_uso = 0` (se borró la reserva concurrente de `5` unidades de la cuadrilla).
* **Comportamiento Esperado:**  
  La devolución en cierre debe distinguir de forma inequívoca si la asignación descontó `cantidad_inventario` (HU-29 / HU-74) o reservó `cantidad_en_uso` (HU-32), sin inferirlo mediante `mision_id`, preservando `cantidad_en_uso = 5` y restituyendo `cantidad_inventario = 48`.

---

### `BUG-H75-API-02`: Cierre Incompleto en Operativos Multi-Misión / Multi-Patrulla (`listarMisionesParaCierrePorRecuperacionId`)
* **Severidad:** **CRÍTICA**.
* **Estado Post Re-Test (02/12/2026 18:14):** 🟢 **`CORREGIDO` Y VERIFICADO**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/recuperacion.repository.ts` (Líneas 490-510)
  * `src/modules/eventos-atp/recuperacion.service.ts` (Líneas 1573-1697)
* **Solución Verificada en Re-Test:**  
  Se reemplazó la lectura única por `listarMisionesParaCierrePorRecuperacionId` (`.orderBy("creado_en", "asc").forUpdate()`) cerrando todas las misiones en estados `PLANIFICADA`, `DESPACHADA` o `EN_CURSO` con su hito `OPERATIVO_CONCLUIDO`, y liberando cada patrulla distinta tras excluir el conjunto completo `misionesCerradasIds`. Verificado en vivo sobre `REC-2026-9756` con dos misiones (`MIS-2026-9753` y `MIS-2026-9754` -> `COMPLETADA`) y dos patrullas (`PAT-QA75-02` y `PAT-QA75-03` -> `DISPONIBLE`).

---

### `BUG-H75-API-03`: Desfase de 181 Commits con `develop` y Fallo Crítico en `npm run seed:h75`
* **Severidad:** **CRÍTICA**.
* **Estado Post Re-Test (02/12/2026 18:12):** 🟢 **`CORREGIDO` Y VERIFICADO**.
* **Archivos Afectados:**
  * Rama `feature/H75-cerrar-operativo-recuperacion` (merge `3f4841c`)
  * `scripts/seed-h75.ts` (Líneas 50-214)
* **Solución Verificada en Re-Test:**  
  Rama sincronizada con `develop` (`0` commits detrás, `git merge-tree --write-tree develop HEAD` sin conflictos), `npm run db:migrate` aplicado (`075_`, `081_`, `082_`), y `scripts/seed-h75.ts` transaccional sin `creado_por_id` en `patrulla_verificadora` ejecutado exitosamente (`npm run seed:h75` y `--clean` con exit code `0`).

---

### `BUG-H75-API-04`: Cierre Permitido sobre Bajas Lógicas, Reactivación de Patrullas Desactivadas/`NO_DISPONIBLE` y Mutación de Disponibilidad del Líder
* **Severidad:** **ALTA**.
* **Estado Post Re-Test (02/12/2026 18:14):** 🟢 **`CORREGIDO` Y VERIFICADO**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/recuperacion.repository.ts` (Líneas 342-433 y 688-696)
  * `src/modules/eventos-atp/recuperacion.service.ts` (Líneas 1657-1695)
* **Solución Verificada en Re-Test:**  
  `bloquearRecuperacionPorId` filtra `eliminado_en IS NULL` (verificado en vivo con `HTTP 404` sobre `REC-2026-9757`); `actualizarEstadoPatrulla` exige `activo = true`, `eliminado_en IS NULL` y `estado != 'NO_DISPONIBLE'` actualizando `actualizado_en` (`PAT-QA75-04` y `PAT-QA75-05` preservadas); `actualizarEstadoPersonalLider` condiciona `activo = true` y `estado_operativo = 'en_mision'` sin alterar `personal.disponible_terreno` (`d1000000-...0004` en `'licencia'` intacto; `d1000000-...0001` sin otras asignaciones liberado a `'disponible'`).

---

### `BUG-H75-API-05`: Inconsistencia de Permiso RBAC entre `route.ts` y `docs/api/misiones.md` en `POST /api/misiones/[id]/reportar-cierre-recuperacion`
* **Severidad:** **ALTA** (Discrepancia de Contrato RBAC entre Documentación Institucional y Control de Acceso Efectivo).
* **Estado Post Re-Test (02/12/2026 18:18):** 🔴 **`ABIERTO`** (Subsanadas validaciones Zod/negocio, tipado `082`, `fechaInicio`, `aceptarMisionPatrullaRepo`, pruebas unitarias y documentación; persiste discrepancia RBAC).
* **Archivos Afectados:**
  * `src/app/api/misiones/[id]/reportar-cierre-recuperacion/route.ts` (Líneas 9 y 31-34)
  * `docs/api/misiones.md` (Líneas 53 y 1048)
* **Verificación en Re-Test:**  
  * Validaciones de duplicados en `consumos`, paridad GPS, consumo `> 0` en activo individual, bloqueo en `aceptarMisionPatrullaRepo` sobre operativos cerrados, tipado de migración `082` en `types.ts`, `fechaInicio` en socket y pruebas unitarias (`7` tests) pasaron todas las verificaciones.
  * **Defecto persistente reproducido en vivo:** `docs/api/misiones.md` (líneas 53 y 1048) documenta que `POST /api/misiones/{id}/reportar-cierre-recuperacion` requiere el permiso **`reportes:crear`** (consistente con `POST /api/misiones/{id}/reporte`), pero `route.ts` líneas 9 y 33 validan **`PERMISO_VERIFICAR_MISION_TERRENO`** (`misiones:terreno:verificar`). Al invocar el endpoint con `carlos.delegado@valdivia.cl` (titular de `reportes:crear`), responde `HTTP 403`: `{"message":"No cuenta con el permiso requerido: misiones:terreno:verificar"}`.
* **Comportamiento Esperado:**  
  Alinear el permiso exigido en el route handler (`PERMISO_CREAR_REPORTES`) con la documentación en `docs/api/misiones.md` (o viceversa según definición de autorización del módulo Misiones).

---

### `BUG-H75-API-06`: Contrato OpenAPI sin `BearerAuth`, `forUpdate()` No Determinista y `registradoPor: null` en Historial de Cierre
* **Severidad:** **MEDIA**.
* **Estado Post Re-Test (02/12/2026 18:14):** 🟢 **`CORREGIDO` Y VERIFICADO**.
* **Archivos Afectados:**
  * `src/lib/openapi/index.ts` (Líneas 1606-1645 y 2150-2205)
  * `src/modules/eventos-atp/recuperacion.repository.ts` (Líneas 698-718 y 1694-1724)
* **Solución Verificada en Re-Test:**  
  `GET /openapi.json` expone `security: [{"BearerAuth":[]}]` sin parámetros manuales `authorization`/`x-user-id`; `listarAsignacionesPendientesDevolucion` aplica `.orderBy("rr.id", "asc").forUpdate("rr")`; y `GET /api/eventos-atp/recuperacion/{id}` resuelve `cerrado_por_id` mostrando `"registradoPor": {"id": "...", "nombre": "Encargado de Operaciones"}` en el ítem `"Operativo Completado"` (`tipo: "CIERRE"`).

---

### `BUG-H75-API-07`: Emisión Triplicada de `recuperacion:actualizada` en Clientes Multi-Sala Tras Merge con `develop` (`getSocketServer()` vs `ioInstance` y Redis)
* **Severidad:** **MEDIA** (Regresión Post-Merge de Tiempo Real — Duplicidad de Eventos WebSocket en Clientes Conectados a Múltiples Salas).
* **Estado (02/12/2026 18:19):** 🔴 **`ABIERTO`** (Pendiente de corrección y Re-Test).
* **Archivo Afectado:** `src/lib/socket/index.ts` (`emitirRecuperacionActualizada`, líneas 461-486).
* **Descripción Técnica:**  
  Tras integrar `develop`, `src/lib/socket/index.ts` centraliza la referencia compartida en `getSocketServer()` (`ioInstance ?? globalForSocket.__sgraiSocketIo`). Sin embargo, `emitirRecuperacionActualizada` continúa evaluando `if (ioInstance)` (siempre `null` dentro del bundle de Route Handlers de Next.js), por lo que cae siempre en Redis Pub/Sub y ejecuta un bucle `for (const room of ["sala:encargados", "encargado", "mapa"])` publicando **3 mensajes independientes** en `sgrai:socket-events`, en lugar de delegar un único mensaje con `room: ["sala:encargados", "encargado", "mapa"]` (soportado por `RedisSocketMessage` y utilizado en `emitirEventoAtpCreado` y `emitirEventoAtpVinculado`).
* **Evidencia Reproducida en Vivo:**  
  Al ejecutar `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar` con un socket autenticado suscrito a `["sala:encargados", "encargado", "mapa"]`, el cliente recibió **3 eventos `recuperacion:actualizada`** idénticos con `accion: "CERRADA"`.
* **Comportamiento Esperado:**  
  Usar `const io = getSocketServer();` en `emitirRecuperacionActualizada` y, en la rama Redis, publicar un único mensaje con `room: ["sala:encargados", "encargado", "mapa"]` para garantizar entrega deduplicada tanto en memoria como vía Redis Pub/Sub.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H75-API-01` | Reintegro de activo individual (`es_individual=true`) e incompatibilidad cruzada en flujo `HU-29 -> HU-74 -> HU-75` con `cantidad_en_uso` concurrente | Integridad / Regla de Negocio ICS | Repositorio / Transacción | Crítica | `Motobomba` (`es_individual=true`, `en_uso=1`), `Sacos H32` (`inv=50, en_uso=10`) y flujo E2E `Bolsas Arena` (`inv=50, en_uso=5` concurrente -> HU-29 `10` -> HU-74 `12` -> HU-75 consumo `2`) | `POST /cerrar` sobre `REC-2026-9755` y sobre operativo E2E `REC-2026-9759` tras edición HU-74 con `Authorization: Bearer <token_encargado>` | `Motobomba` `en_uso=0`; `Sacos H32` `inv=46, en_uso=0`; `Bolsas Arena E2E` `inv=48, en_uso=5` sin tocar la reserva concurrente | `Motobomba` (`en_uso=0`) y `Sacos H32` (`inv=46, en_uso=0`) corregidos; `Bolsas Arena E2E` cerró con `inv=43` y `en_uso=0` perdiendo 5 unidades y borrando la reserva concurrente | ABIERTO | 30/11/2026 13:21 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H75-API-02` | Cierre completo de operativos con múltiples misiones y patrullas asignadas (`listarMisionesParaCierrePorRecuperacionId`) | Regla de Negocio ICS / Concurrencia | Repositorio / Servicio | Crítica | Operativo `REC-2026-9756` en `EN_EJECUCION` con 2 misiones `EN_CURSO` (`MIS-2026-9753` / `PAT-QA75-02` y `MIS-2026-9754` / `PAT-QA75-03`) | `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000006/cerrar` con `Authorization: Bearer <token_encargado>` y `{"resumenCierre":"Cierre de operativo con dos misiones y dos patrullas activas."}` | Ambas misiones pasan a `COMPLETADA` y ambas patrullas (`PAT-QA75-02` y `PAT-QA75-03`) transicionan a `DISPONIBLE` | Ambas misiones (`MIS-2026-9753`, `MIS-2026-9754`) cerradas en `COMPLETADA` y ambas patrullas (`PAT-QA75-02`, `PAT-QA75-03`) transicionadas a `DISPONIBLE` | CORREGIDO | 30/11/2026 13:21 | 02/12/2026 18:14 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |
| `BUG-H75-API-03` | Sincronización de rama con `develop` sin conflictos y ejecución transaccional de `npm run seed:h75` | Integración / Base de Datos | Git / Fixture QA | Crítica | Rama `feature/H75-cerrar-operativo-recuperacion` fusionada con `develop` y PostgreSQL 16 con migraciones aplicadas | `git rev-list --count HEAD..develop`, `git merge-tree --write-tree develop HEAD`, `npm run seed:h75` y `npm run seed:h75 -- --clean` | `0` commits detrás, fusión limpia sin conflictos y ejecución exitosa de `npm run seed:h75` (código `0`) | `Behind develop: 0`, `git merge-tree` limpio sin conflictos, `npm run seed:h75` y `--clean` finalizan con código `0` y endpoints seeded responden `200`/`409` | CORREGIDO | 30/11/2026 13:17 | 02/12/2026 18:12 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |
| `BUG-H75-API-04` | Rechazo de cierre sobre bajas lógicas (`eliminado_en`), resguardo de patrullas desactivadas/`NO_DISPONIBLE` y preservación de estados de licencia en personal | Integridad / Regla de Negocio ICS | Repositorio / Servicio | Alta | Operativo `REC-2026-9757` con `eliminado_en=NOW()`, patrulla `PAT-QA75-04` (`activo=false, eliminado_en=NOW(), NO_DISPONIBLE`), `PAT-QA75-05` (`NO_DISPONIBLE`) y líder en `'licencia'` | `POST /cerrar` sobre `75910000-...0007` y `75910000-...0008` con `Authorization: Bearer <token_encargado>` | HTTP `404` ante baja lógica; `PAT-QA75-04` y `PAT-QA75-05` permanecen en `NO_DISPONIBLE`; líder en `'licencia'` intacto | HTTP `404` en `REC-2026-9757`; HTTP `200` en `REC-2026-9758` preservando `PAT-QA75-04`/`05` en `NO_DISPONIBLE` y usuario en `'licencia'` | CORREGIDO | 30/11/2026 13:21 | 02/12/2026 18:14 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |
| `BUG-H75-API-05` | Validaciones, tipado `082`, pruebas, docs y discrepancia RBAC (`reportes:crear` vs `misiones:terreno:verificar`) en `POST /api/misiones/[id]/reportar-cierre-recuperacion` | Seguridad / RBAC / Contrato | Route Handler / Docs | Alta | Usuario `carlos.delegado@valdivia.cl` con permiso `reportes:crear` documentado en `docs/api/misiones.md` | `POST /api/misiones/75920000-0000-4000-8000-000000000001/reportar-cierre-recuperacion` con JWT de `carlos.delegado@valdivia.cl` (y validaciones `400`/`409`) | Validaciones `400`/`409`, tipado, pruebas y docs conformes; RBAC consistente con el permiso `reportes:crear` documentado | Validaciones `400`/`409`, tipado, pruebas (`7` tests) y docs subsanados; persiste rechazo `403` exigiendo `misiones:terreno:verificar` en lugar de `reportes:crear` documentado | ABIERTO | 30/11/2026 13:21 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H75-API-06` | Contrato OpenAPI con `BearerAuth` sin `x-user-id`, bloqueo `.forUpdate("rr")` ordenado y `registradoPor` en historial de cierre | Contrato API / Concurrencia / Auditoría | OpenAPI / Repositorio | Media | Spec OpenAPI generado en `GET /openapi.json` y operativo `REC-2026-9755` cerrado con `cerrado_por_id` | `GET /openapi.json` y `GET /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000005` | OpenAPI declara `security: [{ BearerAuth: [] }]` sin `x-user-id`; `.forUpdate("rr")` ordenado; historial expone `registradoPor` | OpenAPI retorna `security: [{"BearerAuth":[]}]` y `headerParams: []`; `historial[3]` (`tipo:"CIERRE"`) retorna `"registradoPor": {"id":"00000000-...0003","nombre":"Encargado de Operaciones"}` | CORREGIDO | 30/11/2026 13:21 | 02/12/2026 18:14 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |
| `BUG-H75-API-07` | Emisión triplicada de `recuperacion:actualizada` en clientes multi-sala por omisión de `getSocketServer()` y publicación separada en Redis Pub/Sub | Tiempo Real / Socket.io | Socket / Redis Pub/Sub | Media | Cliente Socket.io autenticado suscrito simultáneamente a `["sala:encargados", "encargado", "mapa"]` | `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar` con `Authorization: Bearer <token_encargado>` | Cliente multi-sala recibe exactamente 1 evento `recuperacion:actualizada` (`accion: "CERRADA"`) | Cliente multi-sala recibió 3 eventos `recuperacion:actualizada` (`accion: "CERRADA"`) idénticos en `WS_MULTI_3SALAS` | ABIERTO | 02/12/2026 18:19 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H75-API-01` | Cierre exitoso de operativo en estado `EN_EJECUCION` con devolución parcial de insumos a granel y consumo total de recurso omitido (`200 OK`) | Funcional / Positiva | Integración / Endpoint | Crítica | Operativo `REC-2026-7501` (`seed:h75`) en `EN_EJECUCION` con `Kits` (asignado `10`) y `Frazadas` (asignado `12`) | `POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar` con `Authorization: Bearer <token_encargado>` y `consumos: [{"recursoId":"75000000-...0001","cantidadConsumida":6}]` | HTTP `200 OK`, `evento.estado="COMPLETADA"`, `Kits` reintegra `4` unidades y `Frazadas` asume consumo total `12` (`devuelta=0`) | HTTP `200 OK` con `estado="COMPLETADA"`, `Kits` (`cantidadDevuelta=4`) y `Frazadas` (`cantidadConsumida=12, cantidadDevuelta=0`) | APROBADO | 30/11/2026 13:21 | 02/12/2026 18:14 | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-02` | Persistencia de trazabilidad de cierre en `recuperacion` y `recuperacion_recurso` (`fecha_cierre`, `observaciones_cierre`, `cerrado_por_id`, `devuelto_en`) | Integridad / Base de Datos | Repositorio / BD | Crítica | Operativo `REC-2026-9755` cerrado con reporte previo de patrulla | Consulta en `recuperacion`, `recuperacion_recurso` y `GET /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000005` | Columnas `fecha_cierre`, `observaciones_cierre`, `cerrado_por_id`, `cantidad_consumida`, `cantidad_devuelta` y `devuelto_en` persistidas | Verificado en PostgreSQL 16 y respuesta API: todas las columnas persistidas con `cerradoPorId` y timestamp ISO 8601 | APROBADO | 30/11/2026 13:21 | 02/12/2026 18:14 | feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75) |
| `CP-H75-API-03` | Cierre automático de misión táctica asociada (`EN_CURSO` -> `COMPLETADA`) y registro de hito `OPERATIVO_CONCLUIDO` en `mision_hito` | Funcional / Auditoría ICS | Repositorio / Transacción | Crítica | Operativo `REC-2026-9755` y `REC-2026-9756` con misiones activas | Consulta SQL en `mision` e inspección de `historial` en `GET /api/eventos-atp/recuperacion/[id]` | Misiones transicionan a `COMPLETADA` con `fecha_cierre` y registran hito `OPERATIVO_CONCLUIDO` | Misiones `MIS-2026-9752`, `9753`, `9754` en `COMPLETADA` e hito `OPERATIVO_CONCLUIDO` registrado con usuario Encargado | APROBADO | 30/11/2026 13:21 | 02/12/2026 18:14 | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-04` | Preservación de estado `EN_RECUPERACION` de patrulla cuando mantiene otra misión activa simultánea | Regla de Negocio ICS | Servicio / BD | Alta | Patrulla `PAT-QA75-01` asignada simultáneamente a `MIS-2026-9752` (`EN_CURSO`) y `MIS-2026-9757` (`DESPACHADA`) | `POST /cerrar` sobre `REC-2026-9755` mientras `MIS-2026-9757` sigue `DESPACHADA` | `patrullaLiberada: null` y `PAT-QA75-01` permanece en `EN_RECUPERACION` | HTTP `200 OK` con `patrullaLiberada: null` y `PAT-QA75-01` preservada en `EN_RECUPERACION` | APROBADO | 30/11/2026 13:21 | 02/12/2026 18:14 | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-05` | Liberación de patrulla a `DISPONIBLE` y de su líder a `'disponible'` cuando concluye su última misión activa | Regla de Negocio ICS | Servicio / BD | Crítica | Patrulla `PAT-QA75-01` sin otras misiones activas y líder `pedro.patrulla@valdivia.cl` en `'en_mision'` | `POST /cerrar` sobre `REC-2026-9751` y consulta SQL en `usuario` | `patrullaLiberada.estado="DISPONIBLE"` y `usuario.estado_operativo='disponible'` | HTTP `200 OK` con patrulla liberada a `DISPONIBLE` y `pedro.patrulla@valdivia.cl` actualizado a `'disponible'` en PostgreSQL | APROBADO | 30/11/2026 13:21 | 02/12/2026 18:17 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |
| `CP-H75-API-06` | Emisión WebSocket en tiempo real de `recuperacion:actualizada` (`accion: "CERRADA"`) en salas `encargado` y `mapa` con deduplicación multi-sala | Tiempo Real / Socket.io | Integración / WebSocket | Crítica | Clientes Socket.io autenticados suscritos a `["encargado"]`, `["mapa"]` y `["sala:encargados","encargado","mapa"]` | `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar` | Clientes en `encargado` y `mapa` reciben `recuperacion:actualizada` y el cliente multi-sala recibe exactamente 1 evento | Salas individuales reciben el evento 1 vez, pero el cliente multi-sala lo recibe 3 veces por regresión post-merge (`BUG-H75-API-07`) | FALLIDO | 30/11/2026 13:23 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H75-API-07` | Rechazo por ausencia de credenciales de autenticación (`401 Unauthorized`) | Seguridad / Autenticación | Route Handler | Crítica | Petición sin cabecera `Authorization` | `POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar` sin headers de auth | HTTP `401 Unauthorized` solicitando `Authorization: Bearer <token>` | HTTP `401 Unauthorized` confirmado en Re-Test | APROBADO | 30/11/2026 13:20 | 02/12/2026 18:20 | feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75) |
| `CP-H75-API-08` | Rechazo RBAC para usuarios sin permiso `recuperacion:cerrar` (`Call Center`, `Supervisor Estratégico` y `Patrulla Verificadora`) (`403 Forbidden`) | Seguridad / RBAC | Route Handler / Auth | Crítica | Tokens JWT válidos de `callcenter@valdivia.cl`, `supervisor@valdivia.cl` y `pedro.patrulla@valdivia.cl` | `POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar` con cada token | HTTP `403 Forbidden` indicando ausencia del permiso `recuperacion:cerrar` para los tres roles | HTTP `403 Forbidden` confirmado en los 3 roles en Re-Test | APROBADO | 30/11/2026 13:20 | 02/12/2026 18:20 | feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75) |
| `CP-H75-API-09` | Rechazo por parámetro de ruta `[id]` con formato UUID inválido (`400 Bad Request`) | Validación / Contrato | Route Handler / Zod | Media | Token JWT de `Encargado` y parámetro `no-es-uuid` | `POST /api/eventos-atp/recuperacion/no-es-uuid/cerrar` con `Authorization: Bearer <token_encargado>` | HTTP `400 Bad Request` con error en campo `id` | HTTP `400 Bad Request` confirmado en Re-Test | APROBADO | 30/11/2026 13:20 | 02/12/2026 18:20 | feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75) |
| `CP-H75-API-10` | Rechazo por cuerpo JSON malformado o no estructurado (`400 Bad Request`) | Validación / Robustez | Route Handler | Media | Token JWT de `Encargado` y body `{malformed` | `POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar` con `-d '{malformed'` | HTTP `400 Bad Request` indicando payload JSON requerido | HTTP `400 Bad Request` confirmado en Re-Test | APROBADO | 30/11/2026 13:20 | 02/12/2026 18:20 | feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75) |
| `CP-H75-API-11` | Rechazo por `resumenCierre` inferior a 10 caracteres (`400 Bad Request`) | Validación / Esquema Zod | Route Handler / Schema | Alta | Token JWT de `Encargado` y `{"resumenCierre":"Corto"}` | `POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar` con `{"resumenCierre":"Corto"}` | HTTP `400 Bad Request` indicando longitud mínima de 10 caracteres en `resumenCierre` | HTTP `400 Bad Request` confirmado en Re-Test | APROBADO | 30/11/2026 13:20 | 02/12/2026 18:20 | feat(eventos-atp): definir esquemas zod y contrato openapi para cierre de recuperacion (HU-75) |
| `CP-H75-API-12` | Rechazo por `recursoId` duplicado en el arreglo `consumos` (`400 Bad Request`) | Validación / Esquema Zod | Route Handler / Schema | Alta | Payload con dos entradas para el mismo `recursoId` `75000000-...0001` | `POST /cerrar` con `consumos` duplicado (`cantidadConsumida: 1` y `2`) | HTTP `400 Bad Request` señalando duplicidad en `consumos.1.recursoId` | HTTP `400 Bad Request` confirmado en Re-Test | APROBADO | 30/11/2026 13:20 | 02/12/2026 18:20 | feat(eventos-atp): definir esquemas zod y contrato openapi para cierre de recuperacion (HU-75) |
| `CP-H75-API-13` | Rechazo por reporte de consumo sobre un recurso no asignado al operativo (`400 Bad Request`) | Validación / Regla de Negocio | Servicio / Endpoint | Alta | Operativo `REC-2026-7501` sin recurso `75000000-...9999` asignado | `POST /cerrar` con `consumos: [{"recursoId":"75000000-0000-4000-8000-999999999999","cantidadConsumida":1}]` | HTTP `400 Bad Request` (`ConsumoInvalidoError`) indicando recurso ajeno al operativo | HTTP `400 Bad Request` confirmado en Re-Test | APROBADO | 30/11/2026 13:20 | 02/12/2026 18:20 | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-14` | Rechazo cuando `cantidadConsumida` supera la `cantidadAsignada` del recurso (`400 Bad Request`) | Validación / Regla de Negocio | Servicio / Endpoint | Crítica | Operativo `REC-2026-7501` con `Kits` (`cantidad_asignada = 10`) | `POST /cerrar` con `consumos: [{"recursoId":"75000000-...0001","cantidadConsumida":11}]` | HTTP `400 Bad Request` impidiendo generar remanente negativo | HTTP `400 Bad Request` confirmado en Re-Test | APROBADO | 30/11/2026 13:20 | 02/12/2026 18:20 | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-15` | Rechazo cuando se reporta `cantidadConsumida > 0` para un activo individual (`es_individual=true`) en `/cerrar` y en `/reportar-cierre-recuperacion` (`400 Bad Request`) | Validación / Regla de Negocio | Servicio / Endpoint | Alta | Operativo `REC-2026-9755` con `Motobomba` (`es_individual=true`) | `POST /cerrar` y `POST /reportar-cierre-recuperacion` con `cantidadConsumida: 1` en `75900000-...0003` | HTTP `400 Bad Request` en ambos endpoints indicando que el activo individual no es consumible | HTTP `400 Bad Request` confirmado en ambos endpoints | APROBADO | 30/11/2026 13:21 | 02/12/2026 18:14 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |
| `CP-H75-API-16` | Rechazo cuando el identificador UUID del operativo no existe en base de datos (`404 Not Found`) | Funcional / Negativa | Repositorio / Endpoint | Alta | UUID `75100000-0000-4000-8000-000000000999` inexistente en `recuperacion` | `POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000999/cerrar` con `Authorization: Bearer <token_encargado>` | HTTP `404 Not Found` indicando operativo no encontrado | HTTP `404 Not Found` confirmado en Re-Test | APROBADO | 30/11/2026 13:20 | 02/12/2026 18:20 | feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75) |
| `CP-H75-API-17` | Rechazo de cierre para operativos en estados no cerrables (`PLANIFICADA`, `COMPLETADA`, `CANCELADA`) e idempotencia post-cierre (`409 Conflict`) | Regla de Negocio / Concurrencia | Servicio / Endpoint | Crítica | Operativos `REC-2026-7502` (`PLANIFICADA`), `REC-2026-7503` (`COMPLETADA`) y aceptación de misión sobre operativo `COMPLETADA` | `POST /cerrar` sobre `0002` y `0003`, y `POST /api/misiones/75920000-...0007/aceptar` | HTTP `409 Conflict` en todos los casos | HTTP `409 Conflict` confirmado en todos los casos | APROBADO | 30/11/2026 13:21 | 02/12/2026 18:14 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |
| `CP-H75-API-18` | Aplicación de migraciones `075_evento_atp_vinculacion`, `081_recuperacion_cierre_inventario` y `082_recuperacion_reporte_patrulla` con CHECKs y permiso RBAC | Base de Datos / Esquema | Migración / PostgreSQL | Alta | Base de datos PostgreSQL 16 accesible en puerto `5001` | `npm run db:migrate` e inspección de esquema y `rol_permiso` | Migraciones aplicadas sin errores, CHECKs activos y permiso `recuperacion:cerrar` asignado | `npm run db:migrate` finalizó con exit code `0` (`075_`, `081_`, `082_`) | APROBADO | 30/11/2026 13:17 | 02/12/2026 18:11 | feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75) |
| `CP-H75-API-19` | Documentación técnica del cierre de recuperación en `docs/api/eventos-atp.md` y reporte en terreno en `docs/api/misiones.md` | Documentación | Documentación Técnica | Media | Archivos `docs/api/eventos-atp.md` y `docs/api/misiones.md` en la rama | Revisión de sección `8.4` (`eventos-atp.md`) y sección `3.X` (`misiones.md`) | Endpoints, reglas de negocio, payloads y errores esperables documentados | Ambos endpoints documentados en `docs/api/eventos-atp.md` y `docs/api/misiones.md` | APROBADO | 30/11/2026 13:14 | 02/12/2026 18:15 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |
| `CP-H75-API-20` | Ejecución de suites Vitest (dirigida y global), chequeo de tipos `tsc --noEmit` y análisis estático ESLint | Automatización / Calidad Estática | Unit / Service / Route / TSC / Lint | Alta | Entorno Node/Vitest en `sgrai-api` | `npm test` (dirigida y global), `npx next typegen && npx tsc --noEmit`, `npm run lint` | 100% de pruebas aprobadas, `0` errores TypeScript y `0` errores ESLint | `47/47` tests dirigidos pass, `1318/1318` tests globales pass (`131` archivos en `10.96s`), `tsc` limpio y `eslint` con `0` errores | APROBADO | 30/11/2026 13:17 | 02/12/2026 18:12 | fix(h75): resolver observaciones QA en cierre y reporte de recuperación |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H75-API-01	Reintegro de activo individual (es_individual=true) e incompatibilidad cruzada en flujo HU-29 -> HU-74 -> HU-75 con cantidad_en_uso concurrente	Integridad / Regla de Negocio ICS	Repositorio / Transacción	Crítica	Motobomba (es_individual=true, en_uso=1), Sacos H32 (inv=50, en_uso=10) y flujo E2E Bolsas Arena (inv=50, en_uso=5 concurrente -> HU-29 10 -> HU-74 12 -> HU-75 consumo 2)	POST /cerrar sobre REC-2026-9755 y sobre operativo E2E REC-2026-9759 tras edición HU-74 con Authorization: Bearer <token_encargado>	Motobomba en_uso=0; Sacos H32 inv=46, en_uso=0; Bolsas Arena E2E inv=48, en_uso=5 sin tocar la reserva concurrente	Motobomba (en_uso=0) y Sacos H32 (inv=46, en_uso=0) corregidos; Bolsas Arena E2E cerró con inv=43 y en_uso=0 perdiendo 5 unidades y borrando la reserva concurrente	ABIERTO	30/11/2026 13:21	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H75-API-02	Cierre completo de operativos con múltiples misiones y patrullas asignadas (listarMisionesParaCierrePorRecuperacionId)	Regla de Negocio ICS / Concurrencia	Repositorio / Servicio	Crítica	Operativo REC-2026-9756 en EN_EJECUCION con 2 misiones EN_CURSO (MIS-2026-9753 / PAT-QA75-02 y MIS-2026-9754 / PAT-QA75-03)	POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000006/cerrar con Authorization: Bearer <token_encargado> y {"resumenCierre":"Cierre de operativo con dos misiones y dos patrullas activas."}	Ambas misiones pasan a COMPLETADA y ambas patrullas (PAT-QA75-02 y PAT-QA75-03) transicionan a DISPONIBLE	Ambas misiones (MIS-2026-9753, MIS-2026-9754) cerradas en COMPLETADA y ambas patrullas (PAT-QA75-02, PAT-QA75-03) transicionadas a DISPONIBLE	CORREGIDO	30/11/2026 13:21	02/12/2026 18:14	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
BUG-H75-API-03	Sincronización de rama con develop sin conflictos y ejecución transaccional de npm run seed:h75	Integración / Base de Datos	Git / Fixture QA	Crítica	Rama feature/H75-cerrar-operativo-recuperacion fusionada con develop y PostgreSQL 16 con migraciones aplicadas	git rev-list --count HEAD..develop, git merge-tree --write-tree develop HEAD, npm run seed:h75 y npm run seed:h75 -- --clean	0 commits detrás, fusión limpia sin conflictos y ejecución exitosa de npm run seed:h75 (código 0)	Behind develop: 0, git merge-tree limpio sin conflictos, npm run seed:h75 y --clean finalizan con código 0 y endpoints seeded responden 200/409	CORREGIDO	30/11/2026 13:17	02/12/2026 18:12	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
BUG-H75-API-04	Rechazo de cierre sobre bajas lógicas (eliminado_en), resguardo de patrullas desactivadas/NO_DISPONIBLE y preservación de estados de licencia en personal	Integridad / Regla de Negocio ICS	Repositorio / Servicio	Alta	Operativo REC-2026-9757 con eliminado_en=NOW(), patrulla PAT-QA75-04 (activo=false, eliminado_en=NOW(), NO_DISPONIBLE), PAT-QA75-05 (NO_DISPONIBLE) y líder en 'licencia'	POST /cerrar sobre 75910000-...0007 y 75910000-...0008 con Authorization: Bearer <token_encargado>	HTTP 404 ante baja lógica; PAT-QA75-04 y PAT-QA75-05 permanecen en NO_DISPONIBLE; líder en 'licencia' intacto	HTTP 404 en REC-2026-9757; HTTP 200 en REC-2026-9758 preservando PAT-QA75-04/05 en NO_DISPONIBLE y usuario en 'licencia'	CORREGIDO	30/11/2026 13:21	02/12/2026 18:14	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
BUG-H75-API-05	Validaciones, tipado 082, pruebas, docs y discrepancia RBAC (reportes:crear vs misiones:terreno:verificar) en POST /api/misiones/[id]/reportar-cierre-recuperacion	Seguridad / RBAC / Contrato	Route Handler / Docs	Alta	Usuario carlos.delegado@valdivia.cl con permiso reportes:crear documentado en docs/api/misiones.md	POST /api/misiones/75920000-0000-4000-8000-000000000001/reportar-cierre-recuperacion con JWT de carlos.delegado@valdivia.cl (y validaciones 400/409)	Validaciones 400/409, tipado, pruebas y docs conformes; RBAC consistente con el permiso reportes:crear documentado	Validaciones 400/409, tipado, pruebas (7 tests) y docs subsanados; persiste rechazo 403 exigiendo misiones:terreno:verificar en lugar de reportes:crear documentado	ABIERTO	30/11/2026 13:21	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H75-API-06	Contrato OpenAPI con BearerAuth sin x-user-id, bloqueo .forUpdate("rr") ordenado y registradoPor en historial de cierre	Contrato API / Concurrencia / Auditoría	OpenAPI / Repositorio	Media	Spec OpenAPI generado en GET /openapi.json y operativo REC-2026-9755 cerrado con cerrado_por_id	GET /openapi.json y GET /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000005	OpenAPI declara security: [{ BearerAuth: [] }] sin x-user-id; .forUpdate("rr") ordenado; historial expone registradoPor	OpenAPI retorna security: [{"BearerAuth":[]}] y headerParams: []; historial[3] (tipo:"CIERRE") retorna "registradoPor": {"id":"00000000-...0003","nombre":"Encargado de Operaciones"}	CORREGIDO	30/11/2026 13:21	02/12/2026 18:14	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
BUG-H75-API-07	Emisión triplicada de recuperacion:actualizada en clientes multi-sala por omisión de getSocketServer() y publicación separada en Redis Pub/Sub	Tiempo Real / Socket.io	Socket / Redis Pub/Sub	Media	Cliente Socket.io autenticado suscrito simultáneamente a ["sala:encargados", "encargado", "mapa"]	POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar con Authorization: Bearer <token_encargado>	Cliente multi-sala recibe exactamente 1 evento recuperacion:actualizada (accion: "CERRADA")	Cliente multi-sala recibió 3 eventos recuperacion:actualizada (accion: "CERRADA") idénticos en WS_MULTI_3SALAS	ABIERTO	02/12/2026 18:19	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H75-API-01	Cierre exitoso de operativo en estado EN_EJECUCION con devolución parcial de insumos a granel y consumo total de recurso omitido (200 OK)	Funcional / Positiva	Integración / Endpoint	Crítica	Operativo REC-2026-7501 (seed:h75) en EN_EJECUCION con Kits (asignado 10) y Frazadas (asignado 12)	POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar con Authorization: Bearer <token_encargado> y consumos: [{"recursoId":"75000000-...0001","cantidadConsumida":6}]	HTTP 200 OK, evento.estado="COMPLETADA", Kits reintegra 4 unidades y Frazadas asume consumo total 12 (devuelta=0)	HTTP 200 OK con estado="COMPLETADA", Kits (cantidadDevuelta=4) y Frazadas (cantidadConsumida=12, cantidadDevuelta=0)	APROBADO	30/11/2026 13:21	02/12/2026 18:14	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-02	Persistencia de trazabilidad de cierre en recuperacion y recuperacion_recurso (fecha_cierre, observaciones_cierre, cerrado_por_id, devuelto_en)	Integridad / Base de Datos	Repositorio / BD	Crítica	Operativo REC-2026-9755 cerrado con reporte previo de patrulla	Consulta en recuperacion, recuperacion_recurso y GET /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000005	Columnas fecha_cierre, observaciones_cierre, cerrado_por_id, cantidad_consumida, cantidad_devuelta y devuelto_en persistidas	Verificado en PostgreSQL 16 y respuesta API: todas las columnas persistidas con cerradoPorId y timestamp ISO 8601	APROBADO	30/11/2026 13:21	02/12/2026 18:14	feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75)
CP-H75-API-03	Cierre automático de misión táctica asociada (EN_CURSO -> COMPLETADA) y registro de hito OPERATIVO_CONCLUIDO en mision_hito	Funcional / Auditoría ICS	Repositorio / Transacción	Crítica	Operativo REC-2026-9755 y REC-2026-9756 con misiones activas	Consulta SQL en mision e inspección de historial en GET /api/eventos-atp/recuperacion/[id]	Misiones transicionan a COMPLETADA con fecha_cierre y registran hito OPERATIVO_CONCLUIDO	Misiones MIS-2026-9752, 9753, 9754 en COMPLETADA e hito OPERATIVO_CONCLUIDO registrado con usuario Encargado	APROBADO	30/11/2026 13:21	02/12/2026 18:14	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-04	Preservación de estado EN_RECUPERACION de patrulla cuando mantiene otra misión activa simultánea	Regla de Negocio ICS	Servicio / BD	Alta	Patrulla PAT-QA75-01 asignada simultáneamente a MIS-2026-9752 (EN_CURSO) y MIS-2026-9757 (DESPACHADA)	POST /cerrar sobre REC-2026-9755 mientras MIS-2026-9757 sigue DESPACHADA	patrullaLiberada: null y PAT-QA75-01 permanece en EN_RECUPERACION	HTTP 200 OK con patrullaLiberada: null y PAT-QA75-01 preservada en EN_RECUPERACION	APROBADO	30/11/2026 13:21	02/12/2026 18:14	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-05	Liberación de patrulla a DISPONIBLE y de su líder a 'disponible' cuando concluye su última misión activa	Regla de Negocio ICS	Servicio / BD	Crítica	Patrulla PAT-QA75-01 sin otras misiones activas y líder pedro.patrulla@valdivia.cl en 'en_mision'	POST /cerrar sobre REC-2026-9751 y consulta SQL en usuario	patrullaLiberada.estado="DISPONIBLE" y usuario.estado_operativo='disponible'	HTTP 200 OK con patrullaLiberada.estado="DISPONIBLE" y pedro.patrulla@valdivia.cl actualizado a 'disponible' en PostgreSQL	APROBADO	30/11/2026 13:21	02/12/2026 18:17	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
CP-H75-API-06	Emisión WebSocket en tiempo real de recuperacion:actualizada (accion: "CERRADA") en salas encargado y mapa con deduplicación multi-sala	Tiempo Real / Socket.io	Integración / WebSocket	Crítica	Clientes Socket.io autenticados suscritos a ["encargado"], ["mapa"] y ["sala:encargados","encargado","mapa"]	POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar	Clientes en encargado y mapa reciben recuperacion:actualizada y el cliente multi-sala recibe exactamente 1 evento	Salas individuales reciben el evento 1 vez, pero el cliente multi-sala lo recibe 3 veces por regresión post-merge (BUG-H75-API-07)	FALLIDO	30/11/2026 13:23	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H75-API-07	Rechazo por ausencia de credenciales de autenticación (401 Unauthorized)	Seguridad / Autenticación	Route Handler	Crítica	Petición sin cabecera Authorization	POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar sin headers de auth	HTTP 401 Unauthorized solicitando Authorization: Bearer <token>	HTTP 401 Unauthorized confirmado en Re-Test	APROBADO	30/11/2026 13:20	02/12/2026 18:20	feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75)
CP-H75-API-08	Rechazo RBAC para usuarios sin permiso recuperacion:cerrar (Call Center, Supervisor Estratégico y Patrulla Verificadora) (403 Forbidden)	Seguridad / RBAC	Route Handler / Auth	Crítica	Tokens JWT válidos de callcenter@valdivia.cl, supervisor@valdivia.cl y pedro.patrulla@valdivia.cl	POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar con cada token	HTTP 403 Forbidden indicando ausencia del permiso recuperacion:cerrar para los tres roles	HTTP 403 Forbidden confirmado en los 3 roles en Re-Test	APROBADO	30/11/2026 13:20	02/12/2026 18:20	feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75)
CP-H75-API-09	Rechazo por parámetro de ruta [id] con formato UUID inválido (400 Bad Request)	Validación / Contrato	Route Handler / Zod	Media	Token JWT de Encargado y parámetro no-es-uuid	POST /api/eventos-atp/recuperacion/no-es-uuid/cerrar con Authorization: Bearer <token_encargado>	HTTP 400 Bad Request con error en campo id	HTTP 400 Bad Request confirmado en Re-Test	APROBADO	30/11/2026 13:20	02/12/2026 18:20	feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75)
CP-H75-API-10	Rechazo por cuerpo JSON malformado o no estructurado (400 Bad Request)	Validación / Robustez	Route Handler	Media	Token JWT de Encargado y body {malformed	POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar con -d '{malformed'	HTTP 400 Bad Request indicando payload JSON requerido	HTTP 400 Bad Request confirmado en Re-Test	APROBADO	30/11/2026 13:20	02/12/2026 18:20	feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75)
CP-H75-API-11	Rechazo por resumenCierre inferior a 10 caracteres (400 Bad Request)	Validación / Esquema Zod	Route Handler / Schema	Alta	Token JWT de Encargado y {"resumenCierre":"Corto"}	POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000001/cerrar con {"resumenCierre":"Corto"}	HTTP 400 Bad Request indicando longitud mínima de 10 caracteres en resumenCierre	HTTP 400 Bad Request confirmado en Re-Test	APROBADO	30/11/2026 13:20	02/12/2026 18:20	feat(eventos-atp): definir esquemas zod y contrato openapi para cierre de recuperacion (HU-75)
CP-H75-API-12	Rechazo por recursoId duplicado en el arreglo consumos (400 Bad Request)	Validación / Esquema Zod	Route Handler / Schema	Alta	Payload con dos entradas para el mismo recursoId 75000000-...0001	POST /cerrar con consumos duplicado (cantidadConsumida: 1 y 2)	HTTP 400 Bad Request señalando duplicidad en consumos.1.recursoId	HTTP 400 Bad Request confirmado en Re-Test	APROBADO	30/11/2026 13:20	02/12/2026 18:20	feat(eventos-atp): definir esquemas zod y contrato openapi para cierre de recuperacion (HU-75)
CP-H75-API-13	Rechazo por reporte de consumo sobre un recurso no asignado al operativo (400 Bad Request)	Validación / Regla de Negocio	Servicio / Endpoint	Alta	Operativo REC-2026-7501 sin recurso 75000000-...9999 asignado	POST /cerrar con consumos: [{"recursoId":"75000000-0000-4000-8000-999999999999","cantidadConsumida":1}]	HTTP 400 Bad Request (ConsumoInvalidoError) indicando recurso ajeno al operativo	HTTP 400 Bad Request confirmado en Re-Test	APROBADO	30/11/2026 13:20	02/12/2026 18:20	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-14	Rechazo cuando cantidadConsumida supera la cantidadAsignada del recurso (400 Bad Request)	Validación / Regla de Negocio	Servicio / Endpoint	Crítica	Operativo REC-2026-7501 con Kits (cantidad_asignada = 10)	POST /cerrar con consumos: [{"recursoId":"75000000-...0001","cantidadConsumida":11}]	HTTP 400 Bad Request impidiendo generar remanente negativo	HTTP 400 Bad Request confirmado en Re-Test	APROBADO	30/11/2026 13:20	02/12/2026 18:20	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-15	Rechazo cuando se reporta cantidadConsumida > 0 para un activo individual (es_individual=true) en /cerrar y en /reportar-cierre-recuperacion (400 Bad Request)	Validación / Regla de Negocio	Servicio / Endpoint	Alta	Operativo REC-2026-9755 con Motobomba (es_individual=true)	POST /cerrar y POST /reportar-cierre-recuperacion con cantidadConsumida: 1 en 75900000-...0003	HTTP 400 Bad Request en ambos endpoints indicando que el activo individual no es consumible	HTTP 400 Bad Request confirmado en ambos endpoints	APROBADO	30/11/2026 13:21	02/12/2026 18:14	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
CP-H75-API-16	Rechazo cuando el identificador UUID del operativo no existe en base de datos (404 Not Found)	Funcional / Negativa	Repositorio / Endpoint	Alta	UUID 75100000-0000-4000-8000-000000000999 inexistente en recuperacion	POST /api/eventos-atp/recuperacion/75100000-0000-4000-8000-000000000999/cerrar con Authorization: Bearer <token_encargado>	HTTP 404 Not Found indicando operativo no encontrado	HTTP 404 Not Found confirmado en Re-Test	APROBADO	30/11/2026 13:20	02/12/2026 18:20	feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75)
CP-H75-API-17	Rechazo de cierre para operativos en estados no cerrables (PLANIFICADA, COMPLETADA, CANCELADA) e idempotencia post-cierre (409 Conflict)	Regla de Negocio / Concurrencia	Servicio / Endpoint	Crítica	Operativos REC-2026-7502 (PLANIFICADA), REC-2026-7503 (COMPLETADA) y aceptación de misión sobre operativo COMPLETADA	POST /cerrar sobre 0002 y 0003, y POST /api/misiones/75920000-...0007/aceptar	HTTP 409 Conflict en todos los casos	HTTP 409 Conflict confirmado en todos los casos	APROBADO	30/11/2026 13:21	02/12/2026 18:14	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
CP-H75-API-18	Aplicación de migraciones 075_evento_atp_vinculacion, 081_recuperacion_cierre_inventario y 082_recuperacion_reporte_patrulla con CHECKs y permiso RBAC	Base de Datos / Esquema	Migración / PostgreSQL	Alta	Base de datos PostgreSQL 16 accesible en puerto 5001	npm run db:migrate e inspección de esquema y rol_permiso	Migraciones aplicadas sin errores, CHECKs activos y permiso recuperacion:cerrar asignado	npm run db:migrate finalizó con exit code 0 (075_, 081_, 082_)	APROBADO	30/11/2026 13:17	02/12/2026 18:11	feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75)
CP-H75-API-19	Documentación técnica del cierre de recuperación en docs/api/eventos-atp.md y reporte en terreno en docs/api/misiones.md	Documentación	Documentación Técnica	Media	Archivos docs/api/eventos-atp.md y docs/api/misiones.md en la rama	Revisión de sección 8.4 (eventos-atp.md) y sección 3.X (misiones.md)	Endpoints, reglas de negocio, payloads y errores esperables documentados	Ambos endpoints documentados en docs/api/eventos-atp.md y docs/api/misiones.md	APROBADO	30/11/2026 13:14	02/12/2026 18:15	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
CP-H75-API-20	Ejecución de suites Vitest (dirigida y global), chequeo de tipos tsc --noEmit y análisis estático ESLint	Automatización / Calidad Estática	Unit / Service / Route / TSC / Lint	Alta	Entorno Node/Vitest en sgrai-api	npm test (dirigida y global), npx next typegen && npx tsc --noEmit, npm run lint	100% de pruebas aprobadas, 0 errores TypeScript y 0 errores ESLint	47/47 tests dirigidos pass, 1318/1318 tests globales pass (131 archivos en 10.96s), tsc limpio y eslint con 0 errores	APROBADO	30/11/2026 13:17	02/12/2026 18:12	fix(h75): resolver observaciones QA en cierre y reporte de recuperación
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Reales de Re-Test

### 5.1. Suite Automatizada Vitest, Chequeo de Tipos y ESLint (`CP-H75-API-20`)

```bash
npm test -- \
  src/app/api/eventos-atp/recuperacion/[id]/cerrar/__tests__/route.test.ts \
  src/modules/eventos-atp/__tests__/recuperacion.cerrar.service.test.ts \
  src/lib/db/migrations/__tests__/081_recuperacion_cierre_inventario.test.ts \
  src/modules/misiones/__tests__/mision-aceptar.repository.test.ts \
  src/app/api/misiones/[id]/reportar-cierre-recuperacion/__tests__/route.test.ts \
  src/modules/misiones/__tests__/mision-reportar-cierre-recuperacion.test.ts \
  src/app/openapi.json/__tests__/route.test.ts

npm test
npx next typegen && npx tsc --noEmit
npm run lint
```

**Evidencia obtenida:**
```text
 ✓ src/lib/db/migrations/__tests__/081_recuperacion_cierre_inventario.test.ts (2 tests) 6ms
 ✓ src/modules/misiones/__tests__/mision-aceptar.repository.test.ts (9 tests) 13ms
 ✓ src/app/api/misiones/[id]/reportar-cierre-recuperacion/__tests__/route.test.ts (3 tests) 20ms
 ✓ src/modules/eventos-atp/__tests__/recuperacion.cerrar.service.test.ts (19 tests) 33ms
 ✓ src/modules/misiones/__tests__/mision-reportar-cierre-recuperacion.test.ts (4 tests) 11ms
 ✓ src/app/api/eventos-atp/recuperacion/[id]/cerrar/__tests__/route.test.ts (9 tests) 42ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 273ms
 Test Files  7 passed (7) | Tests  47 passed (47)

Suite global: Test Files  131 passed (131) | Tests  1318 passed (1318) | Duration 10.96s
TypeScript (tsc --noEmit): 0 errors
ESLint (npm run lint): 0 errors
```

### 5.2. Sincronización Git, Migraciones Kysely y Fixture `seed:h75` (`BUG-H75-API-03`, `CP-H75-API-18`)

```bash
git rev-list --count HEAD..develop
git merge-tree --write-tree develop HEAD
npm run db:migrate
npm run seed:h75
npm run seed:h75 -- --clean
```

**Evidencia obtenida:**
```text
Behind develop: 0
8065126d510b43fc3226cf41e0690570f6c085ee (merge-tree limpio sin conflictos)

[OK] Migración Kysely ejecutada con éxito: "075_evento_atp_vinculacion"
[OK] Migración Kysely ejecutada con éxito: "081_recuperacion_cierre_inventario"
[OK] Migración Kysely ejecutada con éxito: "082_recuperacion_reporte_patrulla"
Fixture H75 sembrado exitosamente.
Limpieza de fixture H75 completada.
```

### 5.3. Verificación de Correcciones (`BUG-H75-API-02`, `BUG-H75-API-04`, `BUG-H75-API-06`)

```bash
# BUG-H75-API-02: Cierre sobre operativo con 2 misiones EN_CURSO y 2 patrullas EN_RECUPERACION
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000006/cerrar \
  -H "Authorization: Bearer $TOKEN_ENC" -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Cierre de operativo con dos misiones y dos patrullas activas."}'

# BUG-H75-API-04: Cierre sobre operativo con baja lógica (eliminado_en IS NOT NULL)
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000007/cerrar \
  -H "Authorization: Bearer $TOKEN_ENC" -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Debe devolver 404 por baja logica."}'

# BUG-H75-API-06: OpenAPI security y detalle de historial con registradoPor
curl -sS http://localhost:3001/openapi.json | node -e "
const spec = JSON.parse(require('fs').readFileSync(0,'utf8'));
for (const p of ['/api/eventos-atp/recuperacion/{id}/cerrar', '/api/misiones/{id}/reportar-cierre-recuperacion']) {
  const op = spec.paths[p]?.post;
  console.log(p, JSON.stringify({ security: op?.security ?? null, headerParams: (op?.parameters ?? []).filter(x => x.in === 'header').map(x => x.name) }));
}
"
curl -sS http://localhost:3001/api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000005 \
  -H "Authorization: Bearer $TOKEN_ENC"
```

**Respuestas reales obtenidas:**
```text
-- BUG-H75-API-02 (PostgreSQL post-cierre):
    mision     | estado_mision |  patrulla   | estado_patrulla
---------------+---------------+-------------+-----------------
 MIS-2026-9753 | COMPLETADA    | PAT-QA75-02 | DISPONIBLE
 MIS-2026-9754 | COMPLETADA    | PAT-QA75-03 | DISPONIBLE

-- BUG-H75-API-04 (HTTP 404 y patrulla/licencia preservadas):
{"message":"El operativo de recuperación indicado no fue encontrado."}
HTTP:404
   codigo    |    estado     | activo | eliminado | estado_operativo
-------------+---------------+--------+-----------+------------------
 PAT-QA75-04 | NO_DISPONIBLE | f      | t         |
 PAT-QA75-05 | NO_DISPONIBLE | t      | f         | licencia

-- BUG-H75-API-06 (OpenAPI y registradoPor en historial):
/api/eventos-atp/recuperacion/{id}/cerrar {"security":[{"BearerAuth":[]}],"headerParams":[]}
/api/misiones/{id}/reportar-cierre-recuperacion {"security":[{"BearerAuth":[]}],"headerParams":[]}

"historial[3]": {
  "id": "rec-cierre-75910000-0000-4000-8000-000000000005",
  "tipo": "CIERRE",
  "titulo": "Operativo Completado",
  "descripcion": "Cierre con activo individual y reserva HU-32.",
  "registradoPor": {
    "id": "00000000-0000-4000-8000-000000000003",
    "nombre": "Encargado de Operaciones"
  }
}
```

### 5.4. Reproducción en Vivo de Defectos Abiertos en Re-Test (`BUG-H75-API-01`, `BUG-H75-API-05`, `BUG-H75-API-07`)

```bash
# BUG-H75-API-01: Flujo E2E HU-29 (10) -> HU-74 (12) -> HU-36 (aceptar) -> HU-75 (cerrar consumo=2)
# Recurso inicial: cantidad_inventario = 50, cantidad_en_uso = 5 (cuadrilla concurrente)
curl -sS -X POST http://localhost:3001/api/eventos-atp/recuperacion \
  -H "Authorization: Bearer $TOKEN_ENC" -H "Content-Type: application/json" \
  -d '{"nombre":"Operativo E2E QA-H75","sector":"Collico","prioridad":"ALTA","latitud":-39.8142,"longitud":-73.2459,"patrullaId":"75950000-0000-4000-8000-000000000009","familiasAfectadas":3,"recursos":[{"recursoId":"75900000-0000-4000-8000-000000000009","cantidad":10}]}'

curl -sS -X PATCH http://localhost:3001/api/eventos-atp/recuperacion/$REC_ID \
  -H "Authorization: Bearer $TOKEN_ENC" -H "Content-Type: application/json" \
  -d '{"recursos":[{"recursoId":"75900000-0000-4000-8000-000000000009","cantidad":12}]}'

curl -sS -X POST http://localhost:3001/api/misiones/$MIS_ID/aceptar \
  -H "Authorization: Bearer $TOKEN_PAT" -H "Content-Type: application/json" -d '{}'

curl -sS -X POST http://localhost:3001/api/eventos-atp/recuperacion/$REC_ID/cerrar \
  -H "Authorization: Bearer $TOKEN_ENC" -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Cierre E2E tras edicion HU-74 con cuadrilla concurrente.","consumos":[{"recursoId":"75900000-0000-4000-8000-000000000009","cantidadConsumida":2}]}'

# BUG-H75-API-05: Invocación con titular de permiso documentado reportes:crear
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/misiones/75920000-0000-4000-8000-000000000001/reportar-cierre-recuperacion \
  -H "Authorization: Bearer $TOKEN_DEL" -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Verificando permiso documentado reportes:crear."}'
```

**Evidencias reales obtenidas:**
```text
-- BUG-H75-API-01 (PostgreSQL tras flujo HU-29 -> HU-74 -> HU-36 -> HU-75):
Tras HU-29 (10): cantidad_inventario = 40 | cantidad_en_uso = 5
Tras HU-74 (12): cantidad_inventario = 38 | cantidad_en_uso = 5 | mision_id = aabeffd8-2ce9-4056-8785-32f98f4ce950
Tras HU-75 (consumo 2): cantidad_inventario = 43 | cantidad_en_uso = 0 | estado = DISPONIBLE
(Esperado: cantidad_inventario = 48 | cantidad_en_uso = 5)

-- BUG-H75-API-05 (RBAC route.ts vs docs/api/misiones.md):
{"message":"No cuenta con el permiso requerido: misiones:terreno:verificar"}
HTTP:403

-- BUG-H75-API-07 (Socket.io cliente unido a ["sala:encargados", "encargado", "mapa"]):
CLOSE_HTTP: 200
WS_ENCARGADO: [{"event":"recurso:actualizado",...},{"event":"patrulla:actualizada",...},{"event":"patrulla:actualizada",...},{"event":"mision:actualizada",...},{"event":"recuperacion:actualizada","id":"75910000-0000-4000-8000-000000000001","estado":"COMPLETADA","accion":"CERRADA"}]
WS_MAPA: [{"event":"patrulla:actualizada",...},{"event":"patrulla:actualizada",...},{"event":"mision:actualizada",...},{"event":"recuperacion:actualizada","id":"75910000-0000-4000-8000-000000000001","estado":"COMPLETADA","accion":"CERRADA"}]
WS_MULTI_3SALAS: [...,{"event":"recuperacion:actualizada","id":"75910000-0000-4000-8000-000000000001","estado":"COMPLETADA","accion":"CERRADA"},{"event":"recuperacion:actualizada","id":"75910000-0000-4000-8000-000000000001","estado":"COMPLETADA","accion":"CERRADA"},{"event":"recuperacion:actualizada","id":"75910000-0000-4000-8000-000000000001","estado":"COMPLETADA","accion":"CERRADA"}]
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio de Aceptación / Requisito HU-75 | Alcance Backend API | Casos de Prueba Asociados | Defectos Condicionantes | Estado |
|---|---|---|---|:---:|
| **CA-1:** Acción 'Declarar Concluido' disponible para operativo en estado `EN_EJECUCION` | Validación estricta de precondición `recuperacion.estado === 'EN_EJECUCION'`, baja lógica (`eliminado_en IS NULL`), RBAC `recuperacion:cerrar` y rechazo `409 Conflict` | `CP-H75-API-01`, `CP-H75-API-07`, `CP-H75-API-08`, `CP-H75-API-16`, `CP-H75-API-17`, `BUG-H75-API-04` | Ninguno | 🟢 **CUMPLIDO** |
| **CA-2:** Confirmación explícita requiriendo resumen de cierre | Validación obligatoria Zod de `resumenCierre` (10 a 2000 caracteres) y persistencia en `observaciones_cierre` y `mision_hito` | `CP-H75-API-02`, `CP-H75-API-03`, `CP-H75-API-10`, `CP-H75-API-11` | `BUG-H75-API-05` (discrepancia RBAC en reporte previo de patrulla) | ⚠️ **PARCIAL** |
| **CA-3 (1):** Actualizar atómicamente `recuperacion.estado = 'COMPLETADA'` | Transacción Kysely con `FOR UPDATE`, `fecha_cierre`, `observaciones_cierre`, `cerrado_por_id` y trazabilidad en historial | `CP-H75-API-01`, `CP-H75-API-02`, `CP-H75-API-18`, `BUG-H75-API-06` | Ninguno | 🟢 **CUMPLIDO** |
| **CA-3 (2):** Reintegrar recursos no utilizados al inventario (`recurso.cantidad_en_uso`) | Devolución atómica sin fuga de stock ni bloqueo de activos individuales en modelos HU-29, HU-74 y HU-32 | `CP-H75-API-01`, `CP-H75-API-12`, `CP-H75-API-13`, `CP-H75-API-14`, `CP-H75-API-15` | `BUG-H75-API-01` (Crítico: flujo `HU-29 -> HU-74 -> HU-75` con `cantidad_en_uso` concurrente) | 🔴 **FALLIDO** |
| **CA-3 (3):** Transicionar patrullas asignadas a `DISPONIBLE` | Cierre de todas las misiones activas del operativo y liberación de todas las patrullas asignadas activas sin otras misiones | `CP-H75-API-03`, `CP-H75-API-04`, `CP-H75-API-05`, `BUG-H75-API-02`, `BUG-H75-API-04` | Ninguno | 🟢 **CUMPLIDO** |
| **CA-4:** Emitir notificación WebSocket `recuperacion:actualizada` a salas `encargado` y `mapa` | Emisión post-commit deduplicada a `["sala:encargados", "encargado", "mapa"]` en memoria y vía Redis Pub/Sub | `CP-H75-API-06`, `CP-H75-API-20` | `BUG-H75-API-07` (Media: triplicación multi-sala en Redis tras merge con `develop`) | 🔴 **FALLIDO** |
| **Contrato OpenAPI, Documentación y Control de Versiones** | Esquema OpenAPI 3.0 con `BearerAuth`, documentación en `docs/api/`, fixture `seed:h75` funcional y rama sincronizada con `develop` | `CP-H75-API-18`, `CP-H75-API-19`, `CP-H75-API-20`, `BUG-H75-API-03`, `BUG-H75-API-06` | `BUG-H75-API-05` (RBAC en `docs/api/misiones.md` vs `route.ts`) | ⚠️ **PARCIAL** |

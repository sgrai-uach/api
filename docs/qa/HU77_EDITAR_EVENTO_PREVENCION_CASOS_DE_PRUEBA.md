# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-77 — Editar Evento de Prevención Activo (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP / Prevención (`sgrai-api` — `PATCH /api/eventos-atp/prevencion/{id}`).  
> **Historia de Usuario:** HU-77 — *"Como Encargado Quiero modificar las tareas planificadas, fechas y recursos asignados a un evento de prevención activo. Para ajustar las labores de mitigación ante alertas meteorológicas inminentes o cambios en la prioridad territorial."*  
> **Desarrollador Asignado:** `MayraCarrillo`  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript 5 + Kysely + PostgreSQL 16 + PostGIS + Zod 4 + Socket.io + Redis 7 + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/H77-editar-evento-prevencion`  
> **Commits Evaluados en la Rama (Conventional Commits):**  
> * `feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)`  
> * `merge: sincronizar origin/develop en feature/H77-editar-evento-prevencion`  
> * `docs(qa): documentar casos de prueba`  
> * `Merge remote-tracking branch 'origin/develop' into feature/H77-editar-evento-prevencion`  
> * `fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)`  
> **Entorno de Pruebas:** Local (Docker PostgreSQL 16 + PostGIS + Redis 7 / Node.js / Servidor API en `http://localhost:3001`)  
> **Fecha de Auditoría Inicial:** 02/12/2026 21:20  
> **Fecha de Re-Test:** 05/12/2026 21:08  
> **Estado de Certificación:** 🔴 **RECHAZADO EN RE-TEST — 2 Defectos Corregidos, 3 Defectos Abiertos (Regresión Crítica en Edición de `recursos` / CA-2)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se ejecutó la auditoría inicial (`02/12/2026`) y el ciclo completo de **Re-Test (`05/12/2026`)** posterior a los commits de corrección aplicados en la rama `feature/H77-editar-evento-prevencion`. La verificación abarcó inspección forense de código fuente, ejecución de migraciones Kysely (`npm run db:migrate`), compilación de tipos (`next typegen && tsc --noEmit`), análisis estático (`npm run lint`), ejecución completa de Vitest (`npm test`) y pruebas en vivo contra `http://localhost:3001`, PostgreSQL 16 y el contrato `/openapi.json`.

Durante el Re-Test se comprobó que las observaciones **`BUG-H77-API-03`** y **`BUG-H77-API-05`** fueron subsanadas satisfactoriamente: la rama fue sincronizada con `origin/develop` eliminando la migración duplicada `072_` y el archivo residual `035_`, manteniendo la migración canónica `081_evento_prevencion_edicion_auditoria.ts` (con su prueba unitaria y registro en `docs/database/README.md`), adoptando el estado operativo `EN_EJECUCION`, integrando `GET /api/eventos-atp/prevencion/[id]`, corrigiendo el mensaje `403` para exigir explícitamente `prevencion:eventos:crear`, aceptando fechas ISO 8601 con desplazamiento horario (`-03:00`), preservando intactas las misiones históricas en estado `RECHAZADA` y añadiendo aserciones para `PATCH` en las pruebas de OpenAPI. Asimismo, en **`BUG-H77-API-04`**, la emisión de `prevencion:actualizada` mediante Socket.io/Redis Pub/Sub quedó corregida usando `emitirEventoASalas` y tipado estricto en `ServerToClientEvents`.

No obstante, al resolver el conflicto de fusión con `origin/develop`, **fue eliminada la propiedad `recursos` del esquema `EditarEventoPrevencionInputSchema` y de la lógica de `editarEventoPrevencionService`**, reemplazando el ajuste transaccional de stock por una lectura pasiva (`solo lectura`). En consecuencia, aunque `obtenerRecursosParaBloqueo` ahora incluye `.orderBy("id", "asc").forUpdate()`, `estado`, `es_individual` y `cantidad_minima`, el servicio nunca la invoca, **`PATCH /api/eventos-atp/prevencion/{id}` rechaza con `400 Bad Request` los envíos que solo modifican `recursos` e ignora silenciosamente el campo `recursos` cuando acompaña otros atributos**, produciendo una regresión directa sobre el **Criterio de Aceptación CA-2**, dejando abiertos `BUG-H77-API-01`, `BUG-H77-API-02` y la emisión de `emitirRecursoActualizado` (`BUG-H77-API-04`), y generando contradicción explícita frente a `/openapi.json` y `docs/api/eventos-atp.md`.

### Métricas Consolidadas de Calidad

| Métrica de Calidad | Auditoría Inicial (02/12/2026) | Re-Test (05/12/2026) | Observaciones Técnicas |
|---|:---:|:---:|---|
| **Total de Casos de Prueba en Matriz** | **22** | **22** | 5 Defectos (`BUG-H77-API-01` a `05`) + 17 Casos Funcionales, RBAC, Validación, Contrato y Suite (`CP-H77-API-01` a `17`) |
| **Casos Aprobados (`APROBADO`)** | **17** | **10** | Caída de 17 a 10 por regresión al eliminarse `recursos` en `PATCH` (`CP-H77-API-01`, `04`, `05`, `10`, `14`, `15`, `16` fallidos) |
| **Defectos Corregidos (`CORREGIDO`)** | **0** | **2** | `BUG-H77-API-03` y `BUG-H77-API-05` corregidos y verificados en vivo |
| **Defectos Abiertos (`ABIERTO`)** | **5** | **3** | `BUG-H77-API-01`, `BUG-H77-API-02` y `BUG-H77-API-04` (omisión de `emitirRecursoActualizado`) |
| **Casos Fallidos en Re-Test (`FALLIDO`)** | **0** | **7** | `CP-H77-API-01`, `04`, `05`, `10`, `14`, `15` (remoción de `recursos`) y `16` (desincronización OpenAPI/Docs) |
| **Tasa de Aprobación Global (`APROBADO` + `CORREGIDO`)** | **77.3%** | **54.5%** | 12/22 casos conformes; bloqueado hasta restaurar edición segura de `recursos` (CA-2) y `recurso:actualizado` |
| **Suite Automatizada Vitest (Focalizada `H77`)** | **1 archivo / 11 tests** | **2 archivos / 12 tests** | `npm test -- -t "H77"` (`12 passed \| 1328 skipped (1340)` en 131 archivos) |
| **Suite Directa Prevención + 081 + OpenAPI + Socket** | **3 archivos / 30 tests** | **6 archivos / 47 tests** | 100% verde con mocks; `route.test.ts` ajustó expectativas omitiendo `recursos` |
| **Suite Completa del Repositorio (Vitest)** | **84 archivos / 950 tests** | **131 archivos / 1340 tests** | `npm test` exitoso (`131 passed`, `1340 passed`) |
| **Chequeo de Tipos y Linter (`tsc` / `lint`)** | **0 errores** | **0 errores / 0 warnings** | `npx next typegen && npx tsc --noEmit && npm run lint` exit 0; `npm run db:migrate` exit 0 |
| **Sincronización Git frente a `origin/develop`** | 🔴 **217 commits detrás** | 🟢 **Sincronizado** | `origin/develop` solo registra 27 commits nuevos independientes (módulo `asistencia-social`, sin conflictos con H77) |

---

## 2. Registro Técnico de Defectos

### `BUG-H77-API-01`: Ausencia de Bloqueo Pesimista `FOR UPDATE` Efectivo en `PATCH` por Eliminación de Edición de `recursos` (Regresión CA-2)
* **Severidad:** **CRÍTICA** (Integridad Transaccional / Cumplimiento Funcional CA-2).
* **Estado en Re-Test:** 🔴 **ABIERTO** *(El repositorio incorporó `.forUpdate()`, pero el servicio dejó de invocar la gestión de recursos).*
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-prevencion.repository.ts` (líneas 112–131)
  * `src/modules/eventos-atp/evento-prevencion.schema.ts` (líneas 343–392)
  * `src/modules/eventos-atp/evento-prevencion.service.ts` (líneas 612–737)
  * `src/app/api/eventos-atp/prevencion/[id]/__tests__/route.test.ts` (líneas 273–282, 364–406)
* **Hallazgo de Re-Test:**
  1. En `evento-prevencion.repository.ts`, `obtenerRecursosParaBloqueo` agregó correctamente `.orderBy("id", "asc").forUpdate()`.
  2. Sin embargo, tras la fusión con `origin/develop`, `EditarEventoPrevencionInputSchema` eliminó la propiedad `recursos` (aceptando únicamente `nombre`, `descripcion`, `prioridad` y `fechaEstimadaFin`), y `editarEventoPrevencionService` reemplazó la lógica de bloqueo y reasignación de recursos por una consulta de solo lectura (`// 2. Obtener dotación actual de recursos asignados a las misiones del evento (solo lectura)`).
  3. En `route.test.ts` (líneas 364–406), la prueba unitaria continúa creando espías sobre `obtenerRecursosParaBloqueo`, `devolverStockRecurso` y `descontarStockRecurso`, pero dichos métodos nunca son ejecutados en runtime al invocar `PATCH /api/eventos-atp/prevencion/{id}`.
* **Evidencia en Vivo (Re-Test `05/12/2026`):**
  * Petición `PATCH` enviando únicamente `{"recursos":[{"recursoId":"...","cantidad":8}]}` retornó **`HTTP 400 Bad Request`**: `"Debe proporcionar al menos un campo para actualizar (nombre, descripcion, prioridad o fechaEstimadaFin)."`
  * Petición `PATCH` enviando `{"nombre":"...","descripcion":"...","recursos":[{"recursoId":"...","cantidad":8},{"recursoId":"...","cantidad":3}]}` retornó **`HTTP 200 OK`**, pero mantuvo intacto `recursos: [{"cantidadAsignada":5}]` y no alteró inventario ni `evento_prevencion_recurso`.
* **Sugerencia Técnica de Corrección:**
  Restaurar `recursos: z.array(ItemRecursoPrevencionSchema).optional()` en `EditarEventoPrevencionInputSchema` (junto al `.refine(...)` correspondiente) e implementar en `editarEventoPrevencionService` la invocación real de `obtenerRecursosParaBloqueo(trx, todosIds)` (bloqueando con `FOR UPDATE` en orden ascendente) cada vez que `input.recursos !== undefined`, cubriéndolo con pruebas de integración/concurrencia reales sin espías inertes.

---

### `BUG-H77-API-02`: Código Obsoleto de Mutación Directa de `cantidad_inventario` (`descontarStockRecurso`/`devolverStockRecurso`) e Inexistencia de Lógica Híbrida de Stock en `PATCH`
* **Severidad:** **CRÍTICA** (Integridad de Inventario / Reglas de Negocio Logísticas).
* **Estado en Re-Test:** 🔴 **ABIERTO** *(Pendiente de implementación en `editarEventoPrevencionService` alineada al modelo `cantidad_en_uso` / `es_individual`).*
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-prevencion.repository.ts` (líneas 112–151, 703–772)
  * `src/modules/eventos-atp/evento-prevencion.service.ts` (líneas 96–164, 612–737)
* **Hallazgo de Re-Test:**
  1. `obtenerRecursosParaBloqueo` (líneas 112–131) ahora proyecta `estado`, `es_individual` y `cantidad_minima`, resolviendo la proyección incompleta de columnas.
  2. No obstante, al quedar deshabilitada la edición de `recursos` en `PATCH`, el endpoint no valida disponibilidad ni ajusta stock alguno. Adicionalmente, en `evento-prevencion.repository.ts` (líneas 133–151) permanecen sin modificar las funciones heredadas `descontarStockRecurso` y `devolverStockRecurso` (código muerto no invocado), las cuales continúan restando/sumando `cantidad_inventario` sin actualizar `cantidad_en_uso`, `estado` (`NO_DISPONIBLE`/`BAJO_STOCK`/`DISPONIBLE`) ni distinguir activos `es_individual = true` (`ASIGNADO`/`DISPONIBLE`), en contraste con el patrón oficial adoptado en `actualizarRecursoGranelUso` y `actualizarRecursoIndividualAsignado` (líneas 703–772) y `validarDisponibilidadRecursosPrevencion` (líneas 96–164).
* **Sugerencia Técnica de Corrección:**
  Al reincorporar `input.recursos` en `editarEventoPrevencionService`, validar `EN_MANTENCION` / `NO_DISPONIBLE` y `es_individual` ante `delta > 0` (`409 Conflict` / `400`), ajustar existencias exclusivamente mediante `cantidad_en_uso`, `estado` (`ASIGNADO`/`DISPONIBLE` o recálculo de `BAJO_STOCK`/`NO_DISPONIBLE`/`DISPONIBLE`) y `actualizado_en` (conservando `cantidad_inventario` y `mision_id` en `evento_prevencion_recurso`), y eliminar las funciones obsoletas `descontarStockRecurso` y `devolverStockRecurso`.

---

### `BUG-H77-API-03`: Colisión de Prefijo de Migración `072_`, Archivo Residual `035_` y Desfase Frente a `origin/develop` (`EN_EJECUCION` y `GET /{id}`)
* **Severidad:** **CRÍTICA** (Base de Datos / Integración GitFlow / Contrato de Estados).
* **Estado en Re-Test:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST (`05/12/2026`)**.
* **Commit de Corrección:** `Merge remote-tracking branch 'origin/develop' into feature/H77-editar-evento-prevencion` / `fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)`
* **Verificación de Cierre:**
  * Se eliminaron `072_evento_prevencion_edicion_auditoria.ts` y `035_permiso_misiones_terreno_verificar.ts`, quedando vigente la migración canónica `081_evento_prevencion_edicion_auditoria.ts` junto a `src/lib/db/migrations/__tests__/081_evento_prevencion_edicion_auditoria.test.ts` (2/2 pruebas aprobadas) y su referencia en `docs/database/README.md` (línea 811). `npm run db:migrate` finalizó con código `0`.
  * Se integró `origin/develop` (incluyendo `GET /api/eventos-atp/prevencion/[id]` y el estado operativo `EN_EJECUCION`).
  * Verificado en vivo: `GET /api/eventos-atp/prevencion?estado=EN_EJECUCION` retornó **`HTTP 200 OK`** (`PREV-2026-9001`), y `PATCH` sobre un evento en `EN_EJECUCION` retornó **`HTTP 200 OK`** conservando `estado: "EN_EJECUCION"` y reflejando los cambios en `GET /api/eventos-atp/prevencion/{id}`.
* **Observación Menor Residual:** La descripción textual en `src/lib/openapi/index.ts` (línea 2332) y `docs/api/eventos-atp.md` (línea 1271) aún cita `"(PLANIFICADA o EN_CURSO)"` en lugar de `"(PLANIFICADA o EN_EJECUCION)"`.

---

### `BUG-H77-API-04`: Broadcast Global en Socket.io (`ioInstance.emit`), Salas en Redis Pub/Sub y Emisión de Inventario (`emitirRecursoActualizado`)
* **Severidad:** **ALTA** (Seguridad en Tiempo Real / Socket.io / Redis Pub/Sub).
* **Estado en Re-Test:** 🔴 **ABIERTO (PARCIALMENTE SUBSANADO — Resta `emitirRecursoActualizado`)**.
* **Archivos Afectados:**
  * `src/lib/socket/index.ts` (líneas 695–709) — *Subsanado*
  * `src/lib/socket/types.ts` (línea 37) — *Subsanado*
  * `src/modules/eventos-atp/evento-prevencion.service.ts` (líneas 731, 952) — *Pendiente emisión de recursos en `editarEventoPrevencionService`*
* **Hallazgo de Re-Test:**
  * **Corregido:** `emitirEventoPrevencionActualizado` ahora delega en `emitirEventoASalas(["sala:encargados", "encargado", "mapa", patrullaRoom, "sala:" + patrullaRoom], "prevencion:actualizada", payload)`, eliminando el broadcast global `(ioInstance as any).emit(...)` y garantizando paridad de salas tanto en memoria como en Redis Pub/Sub; `"prevencion:actualizada"` quedó tipado en `ServerToClientEvents` (`src/lib/socket/types.ts:37`) y validado por `socket-rooms.test.ts` (4/4 pass).
  * **Pendiente:** Debido a la eliminación de `recursos` en `PATCH`, `editarEventoPrevencionService` continúa sin invocar `emitirRecursoActualizado(...)` cuando se ajustan existencias de inventario (a diferencia de `asignarRecursosPrevencionService` en la línea 952 del mismo servicio).
* **Sugerencia Técnica de Corrección:**
  Invocar `emitirRecursoActualizado(recurso)` después del commit transaccional en `editarEventoPrevencionService` para cada recurso cuyo inventario o estado haya sido modificado mediante `input.recursos`.

---

### `BUG-H77-API-05`: Mensaje `403 Forbidden` Genérico, Offset ISO 8601 (`-03:00`), Misiones Históricas `RECHAZADA` y Pruebas OpenAPI
* **Severidad:** **MEDIA** (Seguridad RBAC / Contrato HTTP / Integridad Histórica).
* **Estado en Re-Test:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST (`05/12/2026`)**.
* **Commit de Corrección:** `fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)`
* **Verificación de Cierre:**
  1. **Mensaje `403` RBAC (`src/app/api/eventos-atp/prevencion/[id]/route.ts:111-115`):** Al autenticar como `supervisor@valdivia.cl`, `PATCH` respondió **`HTTP 403 Forbidden`**: `{"message":"Acceso denegado. Se requiere el permiso 'prevencion:eventos:crear'."}`.
  2. **Offset horario ISO 8601 (`evento-prevencion.schema.ts:369-376`):** Incorporó `{ offset: true }`; en vivo, `"fechaEstimadaFin": "2026-11-26T20:00:00-03:00"` fue aceptado con **`HTTP 200 OK`**, persistiendo `"2026-11-26T23:00:00.000Z"`.
  3. **Preservación de misiones históricas (`evento-prevencion.repository.ts:679, 698`):** Tanto `sincronizarMisionPrevencion` como `obtenerMisionYPatrullaDeEventoPrevencion` acotan la operación a estados activos (`["PLANIFICADA", "DESPACHADA", "EN_CURSO"]`). En vivo, al editar el evento con misiones `MIS-QA-7700` (`RECHAZADA`) y `MIS-QA-7701` (`DESPACHADA`), solo se actualizó `MIS-QA-7701`, dejando intacta la misión `RECHAZADA`. *(Nota menor: la sincronización de misión debiera contemplar también un posible estado `EN_EJECUCION` si llegara a utilizarse en `mision`).*
  4. **Cobertura OpenAPI (`src/app/openapi.json/__tests__/route.test.ts`):** Incorpora aserciones dedicadas para `PATCH /api/eventos-atp/prevencion/{id}` (suite pasando 1/1).

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H77-API-01` | Ausencia de bloqueo `FOR UPDATE` efectivo en `PATCH` por eliminación de edición diferencial de `recursos` (Regresión CA-2) | Concurrencia / Funcional | Repository / Service / API Live | Crítica | Eventos activos en BD con recursos asignables y `obtenerRecursosParaBloqueo` con `.forUpdate()` | `PATCH` con `{"recursos":[{"recursoId":A,"cantidad":8}]}` y `PATCH` mixto con `nombre` + `recursos` | `editarEventoPrevencionService` invoca `obtenerRecursosParaBloqueo` (`FOR UPDATE`) y ajusta stock atómicamente (`200 OK` / `409 Conflict` bajo contención) | Solo `recursos` retorna `400 Bad Request`; `nombre` + `recursos` retorna `200 OK` ignorando `recursos` sin invocar `obtenerRecursosParaBloqueo` | ABIERTO | 02/12/2026 21:17 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H77-API-02` | Persistencia de código obsoleto `descontarStockRecurso`/`devolverStockRecurso` y ausencia de ajuste híbrido (`cantidad_en_uso`, `es_individual`, `estado`) en `PATCH` | Integridad Logística / Reglas de Negocio | Service / Repository / BD | Crítica | Activo `es_individual = true`, recurso `EN_MANTENCION` y consumible con `cantidad_minima` | `PATCH /api/eventos-atp/prevencion/{id}` modificando `recursos` en los tres escenarios de stock | Rechazar `EN_MANTENCION` (`409`), gestionar `es_individual` vía `cantidad_en_uso`/`ASIGNADO` y recalcular `recurso.estado` eliminando código muerto | `PATCH` no ejecuta ajuste ni validación de inventario al haberse omitido `recursos`; `descontarStockRecurso`/`devolverStockRecurso` siguen en el repositorio | ABIERTO | 02/12/2026 21:17 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H77-API-03` | Colisión de prefijo `072_` en migraciones, residual `035_` y desfase frente a `origin/develop` (`EN_EJECUCION` y `GET /{id}`) | Integración GitFlow / BD | Migraciones / Schema / API Live | Crítica | Rama `feature/H77-editar-evento-prevencion` actualizada contra `origin/develop` y evento `PREV-2026-9001` (`EN_EJECUCION`) | `npm run db:migrate`, `npm test` y `GET /api/eventos-atp/prevencion?estado=EN_EJECUCION` + `PATCH` en `EN_EJECUCION` | Rama sincronizada, migración canónica `081_` con test y docs, y soporte operativo de `EN_EJECUCION` y `GET /{id}` | Migración `081_` única (`072_`/`035_` eliminadas), `npm run db:migrate` exit 0, `GET ?estado=EN_EJECUCION` y `PATCH` retornan `200 OK` | CORREGIDO | 02/12/2026 21:19 | 05/12/2026 21:06 | fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77) |
| `BUG-H77-API-04` | Broadcast global (`ioInstance.emit`), salas en Redis Pub/Sub, tipado `ServerToClientEvents` y omisión de `emitirRecursoActualizado` | Seguridad / Tiempo Real | Socket.io / Service | Alta | Servicio `emitirEventoPrevencionActualizado` y `editarEventoPrevencionService` | Inspección de `src/lib/socket/index.ts`, `types.ts`, `socket-rooms.test.ts` y `editarEventoPrevencionService` | Emisión multi-sala vía `emitirEventoASalas`, evento tipado en `ServerToClientEvents` y emisión de `emitirRecursoActualizado` tras editar recursos | `emitirEventoASalas` y tipado corregidos (`socket-rooms.test.ts` 4/4 pass); sigue faltando `emitirRecursoActualizado` al omitirse `recursos` en `PATCH` | ABIERTO | 02/12/2026 21:17 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H77-API-05` | Mensaje `403` genérico, rechazo ISO 8601 con offset `-03:00`, sobrescritura de misión `RECHAZADA` y falta de test OpenAPI para `PATCH` | RBAC / Contrato / Integridad | Route / Schema / Repo / Test | Media | `supervisor@valdivia.cl` sin `prevencion:eventos:crear` y evento con misión `RECHAZADA` más misión activa `DESPACHADA` | `PATCH` con `SUPERVISOR`, `PATCH` con `"2026-11-26T20:00:00-03:00"`, cambio de `nombre`/`prioridad` y suite `openapi.json/__tests__/route.test.ts` | `403` citando `'prevencion:eventos:crear'`, offset `-03:00` en `200 OK`, misión `RECHAZADA` intacta y test OpenAPI verde | `403` responde permiso exacto, `-03:00` persiste `23:00:00.000Z`, `MIS-QA-7700` (`RECHAZADA`) intacta y `route.test.ts` OpenAPI pasa 1/1 | CORREGIDO | 02/12/2026 21:17 | 05/12/2026 21:07 | fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77) |
| `CP-H77-API-01` | Edición exitosa (`200 OK`) de evento activo modificando `nombre`, `descripcion`, `prioridad`, `fechaEstimadaFin` y `recursos` (CA-1, CA-2) | Funcional | API / E2E Local | Crítica | Evento de prevención activo con recurso A (`cantidadAsignada: 5`) y usuario `ENCARGADO` autenticado con JWT | `PATCH /api/eventos-atp/prevencion/{id}` con `nombre`, `descripcion`, `prioridad`, `fechaEstimadaFin` y `recursos: [{A, 8}, {B, 3}]` | `HTTP 200 OK` actualizando todos los campos solicitados y retornando `recursos` actualizado (`A=8, B=3`) | Actualiza metadatos (`200 OK`), pero ignora silenciosamente `recursos` y retorna `[{A, 5}]` sin modificar inventario | FALLIDO | 02/12/2026 21:17 | 05/12/2026 21:07 | Pendiente (Rechazado en Code Review) |
| `CP-H77-API-02` | Edición exitosa (`200 OK`) de evento de prevención activo en estado `EN_EJECUCION` (alineado con `origin/develop`) (CA-1, CA-2) | Funcional | API / E2E Local | Crítica | Evento de prevención activo en estado `EN_EJECUCION` | `PATCH /api/eventos-atp/prevencion/{id}` actualizando `nombre`, `descripcion`, `prioridad` y `fechaEstimadaFin` | `HTTP 200 OK` actualizando el evento y conservando estado `EN_EJECUCION` | `HTTP 200 OK` retornando `estado: "EN_EJECUCION"` y reflejando los nuevos valores en `GET /api/eventos-atp/prevencion/{id}` | APROBADO | 02/12/2026 21:17 | 05/12/2026 21:07 | fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77) |
| `CP-H77-API-03` | Registro automático de auditoría en PostgreSQL (`actualizado_por_id` y `actualizado_en`) al editar con `ENCARGADO` y `ADMIN` (CA-4) | Auditoría / Persistencia | API / PostgreSQL | Crítica | Evento activo editado sucesivamente por `encargado@valdivia.cl` (`...0003`) y `admin@valdivia.cl` (`...0001`) | `PATCH` con JWT de `encargado` seguido de `PATCH` con JWT de `admin`, inspeccionando respuesta y migración `081_` | `actualizado_por_id` refleja el UUID del editor y `actualizado_en` avanza respecto a `creado_en` | `actualizadoPorId` cambia de `...0003` a `...0001` y `actualizadoEn` avanza de `.265Z` a `.369Z`; migración `081_` activa | APROBADO | 02/12/2026 21:17 | 05/12/2026 21:07 | fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77) |
| `CP-H77-API-04` | Reasignación diferencial de recursos consumibles: incremento (`delta > 0`), reducción (`delta < 0`) y remoción completa (CA-2) | Funcional / Lógica de Stock | Service / BD | Crítica | Evento con 5 unidades de Recurso A (`inventario=20, en_uso=5`) y Recurso B libre (`inventario=10, en_uso=0`) | `PATCH /api/eventos-atp/prevencion/{id}` enviando `recursos: [{A, 8}, {B, 3}]` y verificación en tablas `recurso` y `evento_prevencion_recurso` | Ajuste transaccional de stock por delta y sincronización de `evento_prevencion_recurso` | `recurso` permanece intacto (`A: inv=20, en_uso=5`; `B: inv=10, en_uso=0`) y `evento_prevencion_recurso` no cambia | FALLIDO | 02/12/2026 21:17 | 05/12/2026 21:07 | Pendiente (Rechazado en Code Review) |
| `CP-H77-API-05` | Desvinculación total enviando `recursos: []` y preservación de asignaciones vigentes al omitir `recursos` (CA-2) | Funcional / Borde | Service / BD | Alta | Evento con Recurso A asignado (`cantidadAsignada: 5`) | `PATCH /api/eventos-atp/prevencion/{id}` enviando `{"recursos": []}` | `HTTP 200 OK` devolviendo stock asignado y retornando `recursos: []` | Retorna `HTTP 400 Bad Request`: `"Debe proporcionar al menos un campo para actualizar (nombre, descripcion, prioridad o fechaEstimadaFin)."` | FALLIDO | 02/12/2026 21:17 | 05/12/2026 21:07 | Pendiente (Rechazado en Code Review) |
| `CP-H77-API-06` | Limpieza explícita de fecha estimada mediante `fechaEstimadaFin: null` persistiendo `NULL` en PostgreSQL (CA-2) | Funcional / Borde | Schema / BD | Media | Evento activo con `fecha_estimada_fin` poblada previamente | `PATCH /api/eventos-atp/prevencion/{id}` con `{"fechaEstimadaFin": null}` | `HTTP 200 OK` con `data.fechaEstimadaFin: null` | Retorna `HTTP 200 OK` con `fechaEstimadaFin: null` persistido en base de datos | APROBADO | 02/12/2026 21:17 | 05/12/2026 21:07 | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-07` | Sincronización de `nombre`, `descripcion` y `prioridad` con misión activa `DESPACHADA` sin alterar misión `RECHAZADA` y visibilidad en `GET /{id}` | Integración | Repository / API Live | Alta | Evento activo con misión `RECHAZADA` (`MIS-QA-7700`) y misión `DESPACHADA` (`MIS-QA-7701`) | `PATCH` actualizando `nombre` y `prioridad`, seguido de consulta en `mision` y `GET /api/eventos-atp/prevencion/{id}` | Solo `MIS-QA-7701` refleja nuevos valores, `MIS-QA-7700` permanece intacta y `GET /{id}` muestra estado actualizado | Verificado en PostgreSQL y `GET /{id}`: `MIS-QA-7701` actualizada a `CRITICA`, `MIS-QA-7700` (`RECHAZADA`, `BAJA`) intacta | APROBADO | 02/12/2026 21:17 | 05/12/2026 21:07 | fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77) |
| `CP-H77-API-08` | Bloqueo con `HTTP 409 Conflict` cuando el evento se encuentra en estado `COMPLETADA` o `CANCELADA` (CA-3) | Regla de Negocio / Estado | Service / API Live | Crítica | Eventos `81000000-...-0003` (`COMPLETADA`) y `81000000-...-0004` (`CANCELADA`) | `PATCH /api/eventos-atp/prevencion/{id}` con JWT de `ENCARGADO` y descripción válida | `HTTP 409 Conflict` indicando imposibilidad de edición en estado `COMPLETADA` o `CANCELADA` | `HTTP 409 Conflict` en ambos casos (`"No es posible editar el evento de prevención en estado COMPLETADA."` / `CANCELADA`) | APROBADO | 02/12/2026 21:16 | 05/12/2026 21:04 | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-09` | Bloqueo con `HTTP 409 Conflict` cuando el evento se encuentra desactivado (`activo = false`, `eliminado_en IS NULL`) | Regla de Negocio / Baja Lógica | Service / API Live | Alta | Evento con `activo = false` y `eliminado_en IS NULL` | `PATCH /api/eventos-atp/prevencion/{id}` con JWT de `ENCARGADO` | `HTTP 409 Conflict` bloqueando edición sobre evento desactivado | `HTTP 409 Conflict`: `"No es posible editar el evento de prevención \"QA Inactivo\" porque se encuentra desactivado del sistema."` | APROBADO | 02/12/2026 21:17 | 05/12/2026 21:04 | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-10` | Bloqueo con `HTTP 409 Conflict` cuando el incremento solicitado supera el stock disponible (con reversión transaccional atómica) | Validación / ACID | Service / API Live | Crítica | Recurso A con stock limitado y evento activo | `PATCH` solicitando `recursos: [{recursoId: A, cantidad: 999}]` | `HTTP 409 Conflict` detallando incremento solicitado vs disponible sin mutar BD | Solo `recursos` retorna `400 Bad Request` y acompañado de campo válido retorna `200 OK` sin validar stock | FALLIDO | 02/12/2026 21:17 | 05/12/2026 21:06 | Pendiente (Rechazado en Code Review) |
| `CP-H77-API-11` | Autenticación JWT estricta (`401 Unauthorized`): sin cabecera, token inválido, bypass `x-user-id` y usuario inactivo (`activo = false`) | Seguridad / Auth | AuthGuard / API Live | Crítica | Endpoint protegido y suite de ruta con JWT inválido/inactivo | `PATCH` sin `Authorization`, con solo `x-user-id`, con token inválido y en pruebas `route.test.ts` | `HTTP 401 Unauthorized` en los 4 escenarios | `401 Unauthorized` verificados en vivo (sin cabecera/`x-user-id`) y en suite `route.test.ts` | APROBADO | 02/12/2026 21:17 | 05/12/2026 21:04 | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-12` | Control de acceso RBAC exigiendo permiso `prevencion:eventos:crear` (`200 OK` para `ENCARGADO`/`ADMIN` y `403` para `SUPERVISOR`/`CALL_CENTER`) (CA-5) | Seguridad / RBAC | Route / Auth / API Live | Crítica | Usuarios `encargado@valdivia.cl`, `admin@valdivia.cl`, `supervisor@valdivia.cl` (`prevencion:eventos:leer`) y `callcenter@valdivia.cl` | `PATCH /api/eventos-atp/prevencion/{id}` con JWT de cada perfil | `200 OK` para `ENCARGADO` y `ADMIN`; `403 Forbidden` exigiendo `'prevencion:eventos:crear'` para `SUPERVISOR` y `CALL_CENTER` | `ENCARGADO` y `ADMIN` acceden con `200 OK`; `SUPERVISOR` retorna `403` con `"Acceso denegado. Se requiere el permiso 'prevencion:eventos:crear'."` | APROBADO | 02/12/2026 21:16 | 05/12/2026 21:06 | fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77) |
| `CP-H77-API-13` | Rechazo `400 Bad Request` ante parámetro `id` no UUID, cuerpo JSON malformado y cuerpo vacío `{}` | Validación / HTTP | Route / Schema / API Live | Alta | Usuario autenticado con permiso `prevencion:eventos:crear` | `PATCH` con `id="id-no-uuid"`, body `"{json-roto"` y body `"{}"` | `HTTP 400 Bad Request` con mensaje claro en los 3 casos | Verificado en suite `route.test.ts` (17/17 pass) y validación de esquema en servidor local | APROBADO | 02/12/2026 21:16 | 05/12/2026 21:04 | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-14` | Validación de límites Zod (`400 Bad Request`): `nombre` < 3, `descripcion` < 5 con `.trim()`, `prioridad` inválida, `cantidad <= 0` y fecha inválida | Validación / Límite | Schema / API Live | Alta | Usuario autenticado con permiso `prevencion:eventos:crear` | Payload enviando `recursos: [{recursoId: A, cantidad: 0}]` junto a campo válido y validaciones de texto/fecha | `HTTP 400 Bad Request` reportando error en `recursos.0.cantidad` y campos inválidos | Al omitirse `recursos` de `EditarEventoPrevencionInputSchema`, el esquema dejó de validar `cantidad <= 0` | FALLIDO | 02/12/2026 21:20 | 05/12/2026 21:06 | Pendiente (Rechazado en Code Review) |
| `CP-H77-API-15` | Respuesta `404 Not Found` ante UUID de evento inexistente, evento eliminado (`eliminado_en IS NOT NULL`) o `recursoId` inexistente | Robustez / DAL | Repository / API Live | Alta | UUID inexistente, evento eliminado lógicamente y `recursoId` ausente en tabla `recurso` | `PATCH` hacia evento eliminado, UUID inexistente y payload con `nombre` válido + `recursoId` inexistente | `HTTP 404 Not Found` en los 3 casos | Evento eliminado/inexistente retorna `404 Not Found`, pero `recursoId` inexistente acompañado de `nombre` válido retorna `200 OK` | FALLIDO | 02/12/2026 21:17 | 05/12/2026 21:07 | Pendiente (Rechazado en Code Review) |
| `CP-H77-API-16` | Coherencia de contrato `PATCH /api/eventos-atp/prevencion/{id}` en `GET /openapi.json` y `docs/api/eventos-atp.md` | Contrato / Documentación | OpenAPI / Docs | Alta | Servidor local en `:3001` y archivo `docs/api/eventos-atp.md` | Inspección de `GET http://localhost:3001/openapi.json` (`components.schemas.EditarEventoPrevencionInput`, `description`) y `docs/api/eventos-atp.md` | Esquema `EditarEventoPrevencionInput`, descripción OpenAPI y `docs/api/eventos-atp.md` 100% alineados con la implementación y estados `EN_EJECUCION` | `EditarEventoPrevencionInput.properties` expone solo 4 propiedades sin `recursos`, mientras su `description` y `docs/api/eventos-atp.md:1271-1272` aún documentan `recursos` y `EN_CURSO` | FALLIDO | 02/12/2026 21:13 | 05/12/2026 21:07 | Pendiente (Rechazado en Code Review) |
| `CP-H77-API-17` | Ejecución de suite Vitest completa (`131/131` archivos, `1340/1340` tests), compilación TypeScript (`tsc --noEmit`) y ESLint | Regresión / Calidad | Suite Completa / CI | Alta | Entorno Node.js, Vitest 3.2.7, TypeScript 5 y ESLint 9 | `npm test`, `npm test -- -t "H77"`, `npx vitest run ...` (6 archivos), `npx next typegen && npx tsc --noEmit && npm run lint` | 100% de pruebas aprobadas y 0 errores de compilación o linter | `131/131` archivos (`1340/1340` tests pass), `12/12` `H77` pass, `47/47` en 6 archivos clave, `0` errores `tsc`/`eslint` (mocks ajustados sin `recursos`) | APROBADO | 02/12/2026 21:18 | 05/12/2026 21:08 | fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77) |

---

## 4. Bloque TSV Consolidado

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H77-API-01	Ausencia de bloqueo FOR UPDATE efectivo en PATCH por eliminación de edición diferencial de recursos (Regresión CA-2)	Concurrencia / Funcional	Repository / Service / API Live	Crítica	Eventos activos en BD con recursos asignables y obtenerRecursosParaBloqueo con .forUpdate()	PATCH con {"recursos":[{"recursoId":A,"cantidad":8}]} y PATCH mixto con nombre + recursos	editarEventoPrevencionService invoca obtenerRecursosParaBloqueo (FOR UPDATE) y ajusta stock atómicamente (200 OK / 409 Conflict bajo contención)	Solo recursos retorna 400 Bad Request; nombre + recursos retorna 200 OK ignorando recursos sin invocar obtenerRecursosParaBloqueo	ABIERTO	02/12/2026 21:17	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H77-API-02	Persistencia de código obsoleto descontarStockRecurso/devolverStockRecurso y ausencia de ajuste híbrido (cantidad_en_uso, es_individual, estado) en PATCH	Integridad Logística / Reglas de Negocio	Service / Repository / BD	Crítica	Activo es_individual = true, recurso EN_MANTENCION y consumible con cantidad_minima	PATCH /api/eventos-atp/prevencion/{id} modificando recursos en los tres escenarios de stock	Rechazar EN_MANTENCION (409), gestionar es_individual vía cantidad_en_uso/ASIGNADO y recalcular recurso.estado eliminando código muerto	PATCH no ejecuta ajuste ni validación de inventario al haberse omitido recursos; descontarStockRecurso/devolverStockRecurso siguen en el repositorio	ABIERTO	02/12/2026 21:17	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H77-API-03	Colisión de prefijo 072_ en migraciones, residual 035_ y desfase frente a origin/develop (EN_EJECUCION y GET /{id})	Integración GitFlow / BD	Migraciones / Schema / API Live	Crítica	Rama feature/H77-editar-evento-prevencion actualizada contra origin/develop y evento PREV-2026-9001 (EN_EJECUCION)	npm run db:migrate, npm test y GET /api/eventos-atp/prevencion?estado=EN_EJECUCION + PATCH en EN_EJECUCION	Rama sincronizada, migración canónica 081_ con test y docs, y soporte operativo de EN_EJECUCION y GET /{id}	Migración 081_ única (072_/035_ eliminadas), npm run db:migrate exit 0, GET ?estado=EN_EJECUCION y PATCH retornan 200 OK	CORREGIDO	02/12/2026 21:19	05/12/2026 21:06	fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)
BUG-H77-API-04	Broadcast global (ioInstance.emit), salas en Redis Pub/Sub, tipado ServerToClientEvents y omisión de emitirRecursoActualizado	Seguridad / Tiempo Real	Socket.io / Service	Alta	Servicio emitirEventoPrevencionActualizado y editarEventoPrevencionService	Inspección de src/lib/socket/index.ts, types.ts, socket-rooms.test.ts y editarEventoPrevencionService	Emisión multi-sala vía emitirEventoASalas, evento tipado en ServerToClientEvents y emisión de emitirRecursoActualizado tras editar recursos	emitirEventoASalas y tipado corregidos (socket-rooms.test.ts 4/4 pass); sigue faltando emitirRecursoActualizado al omitirse recursos en PATCH	ABIERTO	02/12/2026 21:17	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H77-API-05	Mensaje 403 genérico, rechazo ISO 8601 con offset -03:00, sobrescritura de misión RECHAZADA y falta de test OpenAPI para PATCH	RBAC / Contrato / Integridad	Route / Schema / Repo / Test	Media	supervisor@valdivia.cl sin prevencion:eventos:crear y evento con misión RECHAZADA más misión activa DESPACHADA	PATCH con SUPERVISOR, PATCH con "2026-11-26T20:00:00-03:00", cambio de nombre/prioridad y suite openapi.json/__tests__/route.test.ts	403 citando 'prevencion:eventos:crear', offset -03:00 en 200 OK, misión RECHAZADA intacta y test OpenAPI verde	403 responde permiso exacto, -03:00 persiste 23:00:00.000Z, MIS-QA-7700 (RECHAZADA) intacta y route.test.ts OpenAPI pasa 1/1	CORREGIDO	02/12/2026 21:17	05/12/2026 21:07	fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)
CP-H77-API-01	Edición exitosa (200 OK) de evento activo modificando nombre, descripcion, prioridad, fechaEstimadaFin y recursos (CA-1, CA-2)	Funcional	API / E2E Local	Crítica	Evento de prevención activo con recurso A (cantidadAsignada: 5) y usuario ENCARGADO autenticado con JWT	PATCH /api/eventos-atp/prevencion/{id} con nombre, descripcion, prioridad, fechaEstimadaFin y recursos: [{A, 8}, {B, 3}]	HTTP 200 OK actualizando todos los campos solicitados y retornando recursos actualizado (A=8, B=3)	Actualiza metadatos (200 OK), pero ignora silenciosamente recursos y retorna [{A, 5}] sin modificar inventario	FALLIDO	02/12/2026 21:17	05/12/2026 21:07	Pendiente (Rechazado en Code Review)
CP-H77-API-02	Edición exitosa (200 OK) de evento de prevención activo en estado EN_EJECUCION (alineado con origin/develop) (CA-1, CA-2)	Funcional	API / E2E Local	Crítica	Evento de prevención activo en estado EN_EJECUCION	PATCH /api/eventos-atp/prevencion/{id} actualizando nombre, descripcion, prioridad y fechaEstimadaFin	HTTP 200 OK actualizando el evento y conservando estado EN_EJECUCION	HTTP 200 OK retornando estado: "EN_EJECUCION" y reflejando los nuevos valores en GET /api/eventos-atp/prevencion/{id}	APROBADO	02/12/2026 21:17	05/12/2026 21:07	fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)
CP-H77-API-03	Registro automático de auditoría en PostgreSQL (actualizado_por_id y actualizado_en) al editar con ENCARGADO y ADMIN (CA-4)	Auditoría / Persistencia	API / PostgreSQL	Crítica	Evento activo editado sucesivamente por encargado@valdivia.cl (...0003) y admin@valdivia.cl (...0001)	PATCH con JWT de encargado seguido de PATCH con JWT de admin, inspeccionando respuesta y migración 081_	actualizado_por_id refleja el UUID del editor y actualizado_en avanza respecto a creado_en	actualizadoPorId cambia de ...0003 a ...0001 y actualizadoEn avanza de .265Z a .369Z; migración 081_ activa	APROBADO	02/12/2026 21:17	05/12/2026 21:07	fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)
CP-H77-API-04	Reasignación diferencial de recursos consumibles: incremento (delta > 0), reducción (delta < 0) y remoción completa (CA-2)	Funcional / Lógica de Stock	Service / BD	Crítica	Evento con 5 unidades de Recurso A (inventario=20, en_uso=5) y Recurso B libre (inventario=10, en_uso=0)	PATCH /api/eventos-atp/prevencion/{id} enviando recursos: [{A, 8}, {B, 3}] y verificación en tablas recurso y evento_prevencion_recurso	Ajuste transaccional de stock por delta y sincronización de evento_prevencion_recurso	recurso permanece intacto (A: inv=20, en_uso=5; B: inv=10, en_uso=0) y evento_prevencion_recurso no cambia	FALLIDO	02/12/2026 21:17	05/12/2026 21:07	Pendiente (Rechazado en Code Review)
CP-H77-API-05	Desvinculación total enviando recursos: [] y preservación de asignaciones vigentes al omitir recursos (CA-2)	Funcional / Borde	Service / BD	Alta	Evento con Recurso A asignado (cantidadAsignada: 5)	PATCH /api/eventos-atp/prevencion/{id} enviando {"recursos": []}	HTTP 200 OK devolviendo stock asignado y retornando recursos: []	Retorna HTTP 400 Bad Request: "Debe proporcionar al menos un campo para actualizar (nombre, descripcion, prioridad o fechaEstimadaFin)."	FALLIDO	02/12/2026 21:17	05/12/2026 21:07	Pendiente (Rechazado en Code Review)
CP-H77-API-06	Limpieza explícita de fecha estimada mediante fechaEstimadaFin: null persistiendo NULL en PostgreSQL (CA-2)	Funcional / Borde	Schema / BD	Media	Evento activo con fecha_estimada_fin poblada previamente	PATCH /api/eventos-atp/prevencion/{id} con {"fechaEstimadaFin": null}	HTTP 200 OK con data.fechaEstimadaFin: null	Retorna HTTP 200 OK con fechaEstimadaFin: null persistido en base de datos	APROBADO	02/12/2026 21:17	05/12/2026 21:07	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-07	Sincronización de nombre, descripcion y prioridad con misión activa DESPACHADA sin alterar misión RECHAZADA y visibilidad en GET /{id}	Integración	Repository / API Live	Alta	Evento activo con misión RECHAZADA (MIS-QA-7700) y misión DESPACHADA (MIS-QA-7701)	PATCH actualizando nombre y prioridad, seguido de consulta en mision y GET /api/eventos-atp/prevencion/{id}	Solo MIS-QA-7701 refleja nuevos valores, MIS-QA-7700 permanece intacta y GET /{id} muestra estado actualizado	Verificado en PostgreSQL y GET /{id}: MIS-QA-7701 actualizada a CRITICA, MIS-QA-7700 (RECHAZADA, BAJA) intacta	APROBADO	02/12/2026 21:17	05/12/2026 21:07	fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)
CP-H77-API-08	Bloqueo con HTTP 409 Conflict cuando el evento se encuentra en estado COMPLETADA o CANCELADA (CA-3)	Regla de Negocio / Estado	Service / API Live	Crítica	Eventos 81000000-...-0003 (COMPLETADA) y 81000000-...-0004 (CANCELADA)	PATCH /api/eventos-atp/prevencion/{id} con JWT de ENCARGADO y descripción válida	HTTP 409 Conflict indicando imposibilidad de edición en estado COMPLETADA o CANCELADA	HTTP 409 Conflict en ambos casos ("No es posible editar el evento de prevención en estado COMPLETADA." / CANCELADA)	APROBADO	02/12/2026 21:16	05/12/2026 21:04	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-09	Bloqueo con HTTP 409 Conflict cuando el evento se encuentra desactivado (activo = false, eliminado_en IS NULL)	Regla de Negocio / Baja Lógica	Service / API Live	Alta	Evento con activo = false y eliminado_en IS NULL	PATCH /api/eventos-atp/prevencion/{id} con JWT de ENCARGADO	HTTP 409 Conflict bloqueando edición sobre evento desactivado	HTTP 409 Conflict: "No es posible editar el evento de prevención \"QA Inactivo\" porque se encuentra desactivado del sistema."	APROBADO	02/12/2026 21:17	05/12/2026 21:04	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-10	Bloqueo con HTTP 409 Conflict cuando el incremento solicitado supera el stock disponible (con reversión transaccional atómica)	Validación / ACID	Service / API Live	Crítica	Recurso A con stock limitado y evento activo	PATCH solicitando recursos: [{recursoId: A, cantidad: 999}]	HTTP 409 Conflict detallando incremento solicitado vs disponible sin mutar BD	Solo recursos retorna 400 Bad Request y acompañado de campo válido retorna 200 OK sin validar stock	FALLIDO	02/12/2026 21:17	05/12/2026 21:06	Pendiente (Rechazado en Code Review)
CP-H77-API-11	Autenticación JWT estricta (401 Unauthorized): sin cabecera, token inválido, bypass x-user-id y usuario inactivo (activo = false)	Seguridad / Auth	AuthGuard / API Live	Crítica	Endpoint protegido y suite de ruta con JWT inválido/inactivo	PATCH sin Authorization, con solo x-user-id, con token inválido y en pruebas route.test.ts	HTTP 401 Unauthorized en los 4 escenarios	401 Unauthorized verificados en vivo (sin cabecera/x-user-id) y en suite route.test.ts	APROBADO	02/12/2026 21:17	05/12/2026 21:04	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-12	Control de acceso RBAC exigiendo permiso prevencion:eventos:crear (200 OK para ENCARGADO/ADMIN y 403 para SUPERVISOR/CALL_CENTER) (CA-5)	Seguridad / RBAC	Route / Auth / API Live	Crítica	Usuarios encargado@valdivia.cl, admin@valdivia.cl, supervisor@valdivia.cl (prevencion:eventos:leer) y callcenter@valdivia.cl	PATCH /api/eventos-atp/prevencion/{id} con JWT de cada perfil	200 OK para ENCARGADO y ADMIN; 403 Forbidden exigiendo 'prevencion:eventos:crear' para SUPERVISOR y CALL_CENTER	ENCARGADO y ADMIN acceden con 200 OK; SUPERVISOR retorna 403 con "Acceso denegado. Se requiere el permiso 'prevencion:eventos:crear'."	APROBADO	02/12/2026 21:16	05/12/2026 21:06	fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)
CP-H77-API-13	Rechazo 400 Bad Request ante parámetro id no UUID, cuerpo JSON malformado y cuerpo vacío {}	Validación / HTTP	Route / Schema / API Live	Alta	Usuario autenticado con permiso prevencion:eventos:crear	PATCH con id="id-no-uuid", body "{json-roto" y body "{}"	HTTP 400 Bad Request con mensaje claro en los 3 casos	Verificado en suite route.test.ts (17/17 pass) y validación de esquema en servidor local	APROBADO	02/12/2026 21:16	05/12/2026 21:04	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-14	Validación de límites Zod (400 Bad Request): nombre < 3, descripcion < 5 con .trim(), prioridad inválida, cantidad <= 0 y fecha inválida	Validación / Límite	Schema / API Live	Alta	Usuario autenticado con permiso prevencion:eventos:crear	Payload enviando recursos: [{recursoId: A, cantidad: 0}] junto a campo válido y validaciones de texto/fecha	HTTP 400 Bad Request reportando error en recursos.0.cantidad y campos inválidos	Al omitirse recursos de EditarEventoPrevencionInputSchema, el esquema dejó de validar cantidad <= 0	FALLIDO	02/12/2026 21:20	05/12/2026 21:06	Pendiente (Rechazado en Code Review)
CP-H77-API-15	Respuesta 404 Not Found ante UUID de evento inexistente, evento eliminado (eliminado_en IS NOT NULL) o recursoId inexistente	Robustez / DAL	Repository / API Live	Alta	UUID inexistente, evento eliminado lógicamente y recursoId ausente en tabla recurso	PATCH hacia evento eliminado, UUID inexistente y payload con nombre válido + recursoId inexistente	HTTP 404 Not Found en los 3 casos	Evento eliminado/inexistente retorna 404 Not Found, pero recursoId inexistente acompañado de nombre válido retorna 200 OK	FALLIDO	02/12/2026 21:17	05/12/2026 21:07	Pendiente (Rechazado en Code Review)
CP-H77-API-16	Coherencia de contrato PATCH /api/eventos-atp/prevencion/{id} en GET /openapi.json y docs/api/eventos-atp.md	Contrato / Documentación	OpenAPI / Docs	Alta	Servidor local en :3001 y archivo docs/api/eventos-atp.md	Inspección de GET http://localhost:3001/openapi.json (components.schemas.EditarEventoPrevencionInput, description) y docs/api/eventos-atp.md	Esquema EditarEventoPrevencionInput, descripción OpenAPI y docs/api/eventos-atp.md 100% alineados con la implementación y estados EN_EJECUCION	EditarEventoPrevencionInput.properties expone solo 4 propiedades sin recursos, mientras su description y docs/api/eventos-atp.md:1271-1272 aún documentan recursos y EN_CURSO	FALLIDO	02/12/2026 21:13	05/12/2026 21:07	Pendiente (Rechazado en Code Review)
CP-H77-API-17	Ejecución de suite Vitest completa (131/131 archivos, 1340/1340 tests), compilación TypeScript (tsc --noEmit) y ESLint	Regresión / Calidad	Suite Completa / CI	Alta	Entorno Node.js, Vitest 3.2.7, TypeScript 5 y ESLint 9	npm test, npm test -- -t "H77", npx vitest run ... (6 archivos), npx next typegen && npx tsc --noEmit && npm run lint	100% de pruebas aprobadas y 0 errores de compilación o linter	131/131 archivos (1340/1340 tests pass), 12/12 H77 pass, 47/47 en 6 archivos clave, 0 errores tsc/eslint (mocks ajustados sin recursos)	APROBADO	02/12/2026 21:18	05/12/2026 21:08	fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables

### 5.1 Pruebas Automatizadas en Re-Test (Vitest, Migraciones, TypeScript y ESLint)

#### 5.1.1 Verificación de Migraciones Kysely y Comparación Git con `origin/develop`
```bash
git rev-list --left-right --count origin/develop...HEAD
npm run db:migrate
```

**Salida de Consola:**
```text
27	4
Todas las migraciones se completaron correctamente.
```

#### 5.1.2 Suite Focalizada de HU-77 mediante Filtro `-t`
```bash
npm test -- -t "H77"
```

**Salida de Consola:**
```text
 Test Files  2 passed | 129 skipped (131)
      Tests  12 passed | 1328 skipped (1340)
   Duration  9.79s (transform 10.28s, setup 0ms, collect 79.61s, tests 80ms, environment 66ms, prepare 19.71s)
```

#### 5.1.3 Ejecución Directa de Archivos de Prueba Relacionados (Prevención, Migración `081`, OpenAPI y Socket Rooms)
```bash
npx vitest run \
  src/app/api/eventos-atp/prevencion/\[id\]/__tests__/route.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.repository.test.ts \
  src/lib/db/migrations/__tests__/081_evento_prevencion_edicion_auditoria.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts
```

**Salida de Consola:**
```text
 ✓ src/lib/socket/__tests__/socket-rooms.test.ts (4 tests) 9ms
 ✓ src/lib/db/migrations/__tests__/081_evento_prevencion_edicion_auditoria.test.ts (2 tests) 4ms
 ✓ src/modules/eventos-atp/__tests__/evento-prevencion.repository.test.ts (3 tests) 10ms
 ✓ src/modules/eventos-atp/__tests__/evento-prevencion.test.ts (20 tests) 20ms
 ✓ src/app/api/eventos-atp/prevencion/[id]/__tests__/route.test.ts (17 tests) 29ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 165ms

 Test Files  6 passed (6)
      Tests  47 passed (47)
   Duration  1.02s
```

#### 5.1.4 Suite Completa, Chequeo de Tipos y ESLint
```bash
npm test
npx next typegen && npx tsc --noEmit && npm run lint
```

**Salida de Consola:**
```text
 Test Files  131 passed (131)
      Tests  1340 passed (1340)
(0 errores tsc / 0 errores y 0 warnings en npm run lint)
```

---

### 5.2 Pruebas Replicables de Contrato HTTP mediante `cURL` (Evidencias en Vivo — Re-Test `05/12/2026`)

#### Obtención Previa de Tokens JWT
```bash
ENC_TOKEN=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')

ADM_TOKEN=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"admin@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')

SUP_TOKEN=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')
```

#### Caso 1: Soporte Operativo del Estado `EN_EJECUCION` en Listado (`200 OK` — Verificación `BUG-H77-API-03`)
```bash
curl -s -i -X GET "http://localhost:3001/api/eventos-atp/prevencion?estado=EN_EJECUCION" \
  -H "Authorization: Bearer $ENC_TOKEN"
```

**Respuesta HTTP/JSON Obtenida:**
```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Eventos de prevención obtenidos exitosamente.","data":[{"id":"81000000-0000-4000-8000-000000000001","codigo":"PREV-2026-9001","nombre":"Limpieza preventiva de sumideros en Angachilla","descripcion":"Despeje de colectores y rejillas de aguas lluvias previo a sistema frontal.","sector":"Humedal Angachilla","direccionTexto":"Pasaje Los Robles s/n con Av. Simpson","prioridad":"ALTA","estado":"EN_EJECUCION","latitud":-39.8456,"longitud":-73.2389,"ubicacionGeoJson":{"type":"Point","coordinates":[-73.2389,-39.8456]},"puntoCritico":{"id":"40000000-0000-4000-8000-000000000001","codigo":"PC-ANG-01","nombre":"Sector Humedal Angachilla - Pasaje Los Robles","descripcion":"Zona baja susceptible a inundación fluvial y anegamiento en periodo invernal","tipoRiesgo":"Inundación y anegamiento fluvial","prioridad":"ALTA","latitud":-39.8456,"longitud":-73.2389,"ubicacionGeoJson":{"type":"Point","coordinates":[-73.2389,-39.8456]}},"delegacion":{"id":"30000000-0000-4000-8000-000000000002","codigo":"DEL_SUR","nombre":"Delegación Municipal Sur"},"mision":null,"patrulla":null,"cuadrilla":null,"recursos":[{"recursoId":"e1000000-0000-4000-8000-000000000001","nombre":"Motobomba Caudal 4\"","cantidadAsignada":4}],"fechaEstimadaFin":null,"eventoAtpId":null,"creadoPorId":"d1000000-0000-4000-8000-000000000004","actualizadoPorId":null,"creadoEn":"2026-11-25T20:21:49.521Z","actualizadoEn":"2026-11-26T17:52:47.468Z"}],"meta":{"total":1,"page":1,"limit":20,"totalPages":1,"hasNext":false,"hasPrev":false}}
```

#### Caso 2: Autenticación `401`, Bloqueo `409`, Baja Lógica `409`, Eliminado `404` y RBAC `403` (`BUG-H77-API-05` Subsanado)
```bash
curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Prueba sin auth"}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "Authorization: Bearer $SUP_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Prueba supervisor"}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Intento editar completado"}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000004" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Intento editar cancelado"}'
```

**Respuestas HTTP/JSON Obtenidas:**
```http
HTTP/1.1 401 Unauthorized
content-type: application/json

{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```
```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"Acceso denegado. Se requiere el permiso 'prevencion:eventos:crear'."}
```
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"No es posible editar el evento de prevención en estado COMPLETADA."}
```
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"No es posible editar el evento de prevención en estado CANCELADA."}
```

#### Caso 3: Regresión de `recursos` — Envío Exclusivo de `recursos` Rechazado (`400 Bad Request` — `BUG-H77-API-01`, `CP-H77-API-05`, `CP-H77-API-10`)
```bash
curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"recursos":[{"recursoId":"99770000-0000-4000-8000-000000000011","cantidad":8}]}'
```

**Respuesta HTTP/JSON Obtenida:**
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Datos de entrada inválidos para editar el evento de prevención.","errors":[{"campo":"","mensaje":"Debe proporcionar al menos un campo para actualizar (nombre, descripcion, prioridad o fechaEstimadaFin)."}]}
```

#### Caso 4: Edición Mixta en `EN_EJECUCION`, Offset `-03:00` Aceptado, Misión `RECHAZADA` Intacta y Omisión Silenciosa de `recursos` (`CP-H77-API-01`, `02`, `03`, `04`, `07`, `BUG-H77-API-05`)
```bash
curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/99770000-0000-4000-8000-000000000021" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "nombre": "Limpieza colectores H77 Retest",
    "descripcion": "Actualizacion en EN_EJECUCION ignorando recursos enviados.",
    "prioridad": "CRITICA",
    "fechaEstimadaFin": "2026-11-26T20:00:00-03:00",
    "recursos": [
      { "recursoId": "99770000-0000-4000-8000-000000000011", "cantidad": 8 },
      { "recursoId": "99770000-0000-4000-8000-000000000012", "cantidad": 3 }
    ]
  }'

curl -s -i -X GET "http://localhost:3001/api/eventos-atp/prevencion/99770000-0000-4000-8000-000000000021" \
  -H "Authorization: Bearer $ENC_TOKEN"

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/99770000-0000-4000-8000-000000000021" \
  -H "Authorization: Bearer $ADM_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"fechaEstimadaFin": null}'
```

**Respuestas HTTP/JSON Obtenidas (nótese `recursos` sin alterar en `cantidadAsignada: 5` pese a haberse enviado `8` y `3`, y ambas misiones en `GET /{id}`):**
```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Evento de prevención actualizado exitosamente.","data":{"id":"99770000-0000-4000-8000-000000000021","codigo":"PREV-QA-7701","nombre":"Limpieza colectores H77 Retest","descripcion":"Actualizacion en EN_EJECUCION ignorando recursos enviados.","sector":"Angachilla","direccionTexto":null,"prioridad":"CRITICA","estado":"EN_EJECUCION","latitud":-39.84,"longitud":-73.23,"puntoCritico":null,"delegacion":{"id":"30000000-0000-4000-8000-000000000002","codigo":"DEL_SUR","nombre":"Delegación Municipal Sur"},"mision":{"id":"99770000-0000-4000-8000-000000000031","codigo":"MIS-QA-7701","titulo":"Limpieza colectores H77 Retest","estado":"DESPACHADA","tipoMision":"PREVENCION"},"patrulla":null,"recursos":[{"recursoId":"99770000-0000-4000-8000-000000000011","nombre":"QA Sacos Arena H77","cantidadAsignada":5}],"fechaEstimadaFin":"2026-11-26T23:00:00.000Z","eventoAtpId":null,"creadoPorId":"00000000-0000-4000-8000-000000000001","actualizadoPorId":"00000000-0000-4000-8000-000000000003","creadoEn":"2026-12-06T00:07:43.212Z","actualizadoEn":"2026-12-06T00:07:43.265Z"}}
```
```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Detalle del evento de prevención obtenido exitosamente.","data":{"id":"99770000-0000-4000-8000-000000000021","codigo":"PREV-QA-7701","nombre":"Limpieza colectores H77 Retest","descripcion":"Actualizacion en EN_EJECUCION ignorando recursos enviados.","sector":"Angachilla","direccionTexto":null,"prioridad":"CRITICA","estado":"EN_EJECUCION","latitud":-39.84,"longitud":-73.23,"ubicacionGeoJson":null,"puntoCritico":null,"delegacion":{"id":"30000000-0000-4000-8000-000000000002","codigo":"DEL_SUR","nombre":"Delegación Municipal Sur"},"misiones":[{"id":"99770000-0000-4000-8000-000000000032","codigo":"MIS-QA-7700","titulo":"Mision Rechazada Previa","estado":"RECHAZADA","tipoMision":"PREVENCION","patrulla":null,"cuadrilla":null,"fechaInicio":null,"fechaCierre":null,"creadoEn":"2026-12-06T00:07:43.218Z"},{"id":"99770000-0000-4000-8000-000000000031","codigo":"MIS-QA-7701","titulo":"Limpieza colectores H77 Retest","estado":"DESPACHADA","tipoMision":"PREVENCION","patrulla":null,"cuadrilla":null,"fechaInicio":null,"fechaCierre":null,"creadoEn":"2026-12-06T00:07:43.218Z"}],"recursosAsignados":[{"id":"2a414c43-ad4c-4209-9549-f3567b165d6b","recursoId":"99770000-0000-4000-8000-000000000011","nombre":"QA Sacos Arena H77","esIndividual":false,"cantidadAsignada":5,"misionId":"99770000-0000-4000-8000-000000000031","creadoEn":"2026-12-06T00:07:43.224Z"}],"fechaEstimadaFin":"2026-11-26T23:00:00.000Z","creadoPorId":"00000000-0000-4000-8000-000000000001","actualizadoPorId":"00000000-0000-4000-8000-000000000003","creadoEn":"2026-12-06T00:07:43.212Z","actualizadoEn":"2026-12-06T00:07:43.265Z"}}
```
```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Evento de prevención actualizado exitosamente.","data":{"id":"99770000-0000-4000-8000-000000000021","codigo":"PREV-QA-7701","nombre":"Limpieza colectores H77 Retest","descripcion":"Actualizacion en EN_EJECUCION ignorando recursos enviados.","sector":"Angachilla","direccionTexto":null,"prioridad":"CRITICA","estado":"EN_EJECUCION","latitud":-39.84,"longitud":-73.23,"puntoCritico":null,"delegacion":{"id":"30000000-0000-4000-8000-000000000002","codigo":"DEL_SUR","nombre":"Delegación Municipal Sur"},"mision":{"id":"99770000-0000-4000-8000-000000000031","codigo":"MIS-QA-7701","titulo":"Limpieza colectores H77 Retest","estado":"DESPACHADA","tipoMision":"PREVENCION"},"patrulla":null,"recursos":[{"recursoId":"99770000-0000-4000-8000-000000000011","nombre":"QA Sacos Arena H77","cantidadAsignada":5}],"fechaEstimadaFin":null,"eventoAtpId":null,"creadoPorId":"00000000-0000-4000-8000-000000000001","actualizadoPorId":"00000000-0000-4000-8000-000000000001","creadoEn":"2026-12-06T00:07:43.212Z","actualizadoEn":"2026-12-06T00:07:43.369Z"}}
```

#### Caso 5: Inconsistencia del Contrato `/openapi.json` en `EditarEventoPrevencionInput` (`CP-H77-API-16`)
```bash
curl -s "http://localhost:3001/openapi.json" | node -e '
const oa = JSON.parse(require("fs").readFileSync(0, "utf8"));
console.log(JSON.stringify({
  props: Object.keys(oa.components?.schemas?.EditarEventoPrevencionInput?.properties || {}),
  description: oa.paths?.["/api/eventos-atp/prevencion/{id}"]?.patch?.description
}));'
```

**Respuesta JSON Obtenida:**
```json
{"props":["nombre","descripcion","prioridad","fechaEstimadaFin"],"description":"Permite modificar nombre, descripción de tareas, prioridad, fecha estimada de finalización y recursos materiales vinculados a un evento de prevención activo (PLANIFICADA o EN_CURSO). Bloquea con 409 Conflict si el evento está COMPLETADA, CANCELADA o inactivo. Registra auditoría (actualizado_en, actualizado_por_id) y sincroniza inventario y misión asociada."}
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos de Prueba / Defectos Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** En el detalle del evento de prevención, debe existir la opción 'Editar Preventivo'. | `CP-H77-API-02`, `CP-H77-API-16`, `BUG-H77-API-03` | 🟡 **PARCIAL (Rutas Integrables / Contrato Desalineado)** | La rama ya integra `GET /api/eventos-atp/prevencion/[id]` junto a `PATCH /api/eventos-atp/prevencion/{id}` y soporta `EN_EJECUCION` (`BUG-H77-API-03` cerrado), pero la especificación OpenAPI de entrada omitió `recursos` frente a su propia descripción y `docs/api/eventos-atp.md` (`CP-H77-API-16`). La opción visual en UI corresponde a `sgrai-web`. |
| **CA-2:** El modal debe permitir modificar: descripción de tareas, fecha estimada de finalización y recursos materiales vinculados. | `CP-H77-API-01`, `CP-H77-API-04`, `CP-H77-API-05`, `CP-H77-API-06`, `CP-H77-API-10`, `CP-H77-API-14`, `CP-H77-API-15`, `BUG-H77-API-01`, `BUG-H77-API-02`, `BUG-H77-API-04` | 🔴 **NO CONFORME (Regresión Bloqueante)** | La edición de `nombre`, `descripcion`, `prioridad` y `fechaEstimadaFin` (incluyendo offset `-03:00` y `null`) funciona correctamente; sin embargo, el endpoint perdió por completo el soporte para editar `recursos` en `PATCH /api/eventos-atp/prevencion/{id}`, bloqueando cualquier ajuste diferencial de materiales e incumpliendo directamente CA-2 (`BUG-H77-API-01`, `BUG-H77-API-02` y omisión de `emitirRecursoActualizado` en `BUG-H77-API-04`). |
| **CA-3:** La acción debe estar bloqueada con `409 Conflict` si el evento se encuentra en estado `COMPLETADA` o `CANCELADA`. | `CP-H77-API-08`, `CP-H77-API-09`, `BUG-H77-API-03` | 🟢 **CUMPLIDO** | Bloquea determinísticamente con `409 Conflict` eventos en estado `COMPLETADA`, `CANCELADA` o desactivados (`activo = false`), permitiendo edición sobre `PLANIFICADA` y `EN_EJECUCION`. |
| **CA-4:** Cada actualización debe registrar auditoría (`actualizado_en`, `actualizado_por_id`). | `CP-H77-API-03`, `CP-H77-API-07`, `BUG-H77-API-03`, `BUG-H77-API-05` | 🟢 **CUMPLIDO** | Migración canónica `081_evento_prevencion_edicion_auditoria.ts` validada con su prueba unitaria; `actualizado_por_id` y `actualizado_en` se persisten correctamente para `ENCARGADO` y `ADMIN`, manteniendo intactas las misiones históricas en estado `RECHAZADA`. |
| **CA-5:** El endpoint `PATCH /api/eventos-atp/prevencion/{id}` debe requerir permiso `prevencion:eventos:crear`. | `CP-H77-API-11`, `CP-H77-API-12`, `BUG-H77-API-05` | 🟢 **CUMPLIDO** | Rechaza con `401` credenciales ausentes/inválidas y con `403` perfiles sin `prevencion:eventos:crear` (`SUPERVISOR`, `CALL_CENTER`), entregando el mensaje específico `"Acceso denegado. Se requiere el permiso 'prevencion:eventos:crear'."`. |

# Informe de Auditoría Técnica, Re-Test y Matriz de Casos de Prueba (QA): HU-33 — Asignación de Patrullas y Recursos Logísticos a Eventos de Prevención Comunal (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP / Prevención Comunal y Misiones (`sgrai-api` — `POST /api/eventos-atp/prevencion/[id]/recursos`, `GET /api/eventos-atp/prevencion/[id]`, `POST /api/eventos-atp/prevencion`).  
> **Historia de Usuario:** HU-33 — *"Como Encargado Quiero asignar patrullas y recursos logísticos a eventos programados de prevención comunal. Para desplegar personal y materiales en puntos críticos para la ejecución de obras preventivas y mitigación antes de la ocurrencia de emergencias."*  
> **Desarrollador Asignado:** zetastormy  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/h33-asignar-recursos-prevencion`  
> **Commits Evaluados en la Rama:**  
> * `feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)`  
> * `feat(db): agregar migracion 060 y tipo mision_id en evento_prevencion_recurso (HU-33)`  
> * `feat(socket): emitir prevencion:actualizada y recurso:actualizado a salas encargado y mapa (HU-33)`  
> * `feat(eventos-atp): definir esquemas zod y contratos openapi para detalle y asignacion preventiva (HU-33)`  
> * `feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)`  
> * `test(eventos-atp): agregar pruebas unitarias de migracion 060, servicio, rutas y openapi para asignacion preventiva (HU-33)`  
> * `docs(api): documentar endpoints de detalle y asignacion preventiva y migracion 060 en diccionario de datos (HU-33)`  
> * `fix(misiones,prevencion): permitir aceptar misiones preventivas, humanizar errores y desacoplar creacion de eventos`  
> * `test(misiones,prevencion): actualizar pruebas de aceptacion preventiva y creacion/edicion de eventos`  
> * `docs(qa): documentar casos de prueba para la HU-33`  
> * `Merge branch 'develop' into feature/h33-asignar-recursos-prevencion`  
> * `merge: integrar casos de prueba QA (docs/qa) en feature/h33-asignar-recursos-prevencion`  
> * `fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33)`  
> * `test(eventos-atp,misiones): agregar pruebas de regresion para observaciones QA de HU-33`  
> * `docs(qa): actualizar casos de prueba`  
> * `merge: sincronizar origin/develop y armonizar socket y esquema de misiones (HU-33)`  
> * `docs(qa): certificar aprobacion final de HU-33 tras sincronizacion con develop`  
>  
> **Fecha de Auditoría Inicial:** 30/11/2026 13:00.  
> **Fecha de Re-Test Final y Certificación QA:** 01/12/2026 15:38.  
> **Estado de Certificación:** 🟢 **APROBADO / CERTIFICADO (`APPROVED`) — 29/29 Casos Aprobados (6 Defectos Subsanados, 0 Defectos Abiertos, 0 Conflictos con `origin/develop`)**.

---

## 1. Resumen Ejecutivo de Auditoría Técnica y Re-Test

Tras la publicación de los commits de corrección del desarrollador (`01/12/2026 15:00–15:07`) y la posterior sincronización de la rama `feature/h33-asignar-recursos-prevencion` contra `origin/develop` luego del merge de PR #57 (`01/12/2026 15:37–15:38`), se ejecutó el ciclo integral de **Re-Test Final QA** mediante inspección forense de diferencias Git, verificación de migraciones Kysely (`npm run db:migrate`), compilación de producción Next.js (`npm run build`), chequeo estricto de tipos (`npx tsc --noEmit`), análisis estático ESLint (`npm run lint`), ejecución completa de la suite Vitest (`npm test`), pruebas en vivo HTTP/REST contra PostgreSQL 16 + PostGIS (`localhost:3099`), pruebas de concurrencia real simultánea, captura en tiempo real sobre el broker Redis Pub/Sub (`sgrai:socket-events`) y validación del contrato OpenAPI 3.0 (`GET /openapi.json`).

### Resultados del Re-Test Final (`01/12/2026`)
1. **Subsanación Íntegra de las Observaciones Funcionales, de Inventario, Concurrencia y Tiempo Real (`BUG-H33-API-01`, `02`, `03`, `04`, `06` — `CORREGIDO`):**
   * **`BUG-H33-API-01`:** `validarDisponibilidadRecursosPrevencion` valida disponibilidad efectiva (`disponible < 1`) en activos individuales, bloquea insumos a granel en estado `NO_DISPONIBLE`, unifica el control §3.6 con `crearEventoPrevencionService` junto a `buscarPatrullaParaBloqueo` (`FOR UPDATE`) y mapea `400`/`409` en `POST /api/eventos-atp/prevencion`. Verificado en vivo con `HTTP 409` y `HTTP 400` sin alteraciones en `recurso`.
   * **`BUG-H33-API-02`:** `generarSiguienteCodigoMision` y `generarSiguienteCodigoPrevencion` adquieren `pg_advisory_xact_lock(hashtext(...))` dentro de la transacción. Verificado en vivo con 3 solicitudes `POST .../recursos` simultáneas (`3/3 HTTP 200 OK`) y 2 solicitudes `POST /api/eventos-atp/prevencion` simultáneas (`2/2 HTTP 201 Created`), sin errores `23505`.
   * **`BUG-H33-API-03`:** `despacharNotificacionMisionPrevencion` verifica `tieneConexionEnSala`, actualiza `notificaciones_mision` mediante `marcarNotificacionEnviadaRepo` cuando existe conexión activa y emite `notificarMisionAsignada` y `notificarTrazabilidadActualizada`. Verificado en vivo capturando `mision:asignada` en las 5 salas esperadas en `sgrai:socket-events`.
   * **`BUG-H33-API-04`:** El payload `recurso:actualizado` emitido desde `asignarRecursosPrevencionService` utiliza exclusivamente estructura `camelCase` (`id`, `recursoId`, `nombre`, `esIndividual`, `estado`, `cantidadInventario`, `cantidadEnUso`, `cantidadDisponible`, `cantidadMinima`, `actualizadoEn`), y se eliminó el broadcast global `(ioInstance as any).emit(...)` en `emitirRecursoActualizado` y `emitirEventoPrevencionActualizado`.
   * **`BUG-H33-API-06`:** `actualizarEstadoPatrulla` registra `actualizado_en: new Date()` con guarda `.where("estado", "=", "DISPONIBLE")` y `.returning(...)`, y `marcarIntegrantesPatrullaEnMision` actualiza a `en_mision` / `disponible_terreno = false` tanto al líder como a todos los integrantes registrados en `patrulla_personal`.
2. **Resolución Completa de Conflictos de Fusión e Integración con `origin/develop` (`BUG-H33-API-05` — `CORREGIDO`):**
   * Se fusionó `origin/develop` (incluyendo PR #57 de HU-68 y la migración `074_cierre_mision_cuadrilla_campos_reporte`) sobre `feature/h33-asignar-recursos-prevencion` en el commit `merge: sincronizar origin/develop y armonizar socket y esquema de misiones (HU-33)`.
   * Se resolvieron los conflictos en `src/modules/misiones/mision.schema.ts` (conservando `unidad` de HU-68 y `estadoRecurso` de HU-33 dentro de `RecursoAsignadoMisionSchema`), `src/lib/socket/index.ts` (preservando `getSocketServer()` y `emitirEventoASalas` con `SALAS_RECURSO_ACTUALIZADO = ["encargado", "sala:encargados", "supervisor", "mapa"]`, `emitirEventoPrevencionCreado` y `emitirEventoPrevencionActualizado`) y `src/lib/socket/__tests__/socket-rooms.test.ts` (armonizando la verificación estricta de salas de `recurso:actualizado` con cero emisiones globales).
   * Verificado post-merge con `0` commits detrás de `origin/develop` (`0	16`), `MERGE_TREE_EXIT=0`, `npm run db:migrate` limpio, `npm run lint` (`exit 0`), `npx tsc --noEmit` (`exit 0`), `npm run build` (`53` rutas generadas), `106/106` pruebas dirigidas (`10` archivos), `1275/1275` pruebas globales (`124` archivos) y smoke test en vivo (`POST .../recursos` + Redis `sgrai:socket-events` + `GET /api/misiones/{id}` + `GET /openapi.json`).

| Métrica de Calidad | Auditoría Inicial (30/11/2026) | Re-Test Final Certificado (01/12/2026) | Observaciones Técnicas |
|---|:---:|:---:|---|
| **Total de Casos de Prueba en Matriz** | **29** | **29** | 6 Defectos (`BUG-H33-API-01` a `06`) + 23 Casos de Contrato, RBAC, Concurrencia, BD, Compilación y Tiempo Real (`CP-H33-API-01` a `23`) |
| **Casos Aprobados / Corregidos (Pass)** | **22** | **29** | 23 casos `APROBADO` + 6 defectos `CORREGIDO` en Re-Test (`BUG-H33-API-01` a `06`) |
| **Defectos Abiertos / Fallidos (Failed)** | **6** | **0** | Todos los defectos y conflictos de integración subsanados al 100% |
| **Casos Bloqueados (Blocked)** | **0** | **0** | Sin bloqueos de infraestructura local (PostgreSQL 16 + PostGIS y Redis 7 activos) |
| **Tasa de Aprobación Global (% Pass)** | **75.9%** *(22/29)* | **100.0%** *(29/29)* | Rama certificada (`Approved`) y lista para Pull Request hacia `develop` |
| **Suite Directa HU-33, Socket y Misiones (Vitest)** | **75/75 tests pass** | **106/106 tests pass** | 10 archivos (`recursos/route`, `[id]/route`, `prevencion/route`, `asignar.service`, `evento-prevencion`, `060`, `socket-rooms`, `openapi`, `mision-aceptar`, `mision.service`) en `1.28s` |
| **Suite Global del Repositorio (`npm test`)** | **900/900 tests pass** | **1275/1275 tests pass** | 124 archivos ejecutados en `7.68s` sobre el merge final sin fallos ni omisiones |
| **Compilación, Tipado y Lint** | `lint` limpio | **0 errores** | `npm run build` (`53` rutas: 1 estática + 52 dinámicas + Proxy), `npx tsc --noEmit` (`exit 0`) y `npm run lint` (`exit 0`) limpios |
| **Sincronización Git / Migraciones con `develop`** | 🔴 **158 detrás / 5 conflictos** | 🟢 **0 detrás / 0 conflictos** | `git rev-list` `0	16`; `git merge-tree` `EXIT=0`; migraciones `060_`, `074_` y `081_` limpias (`npm run db:migrate` `exit 0`) |

---

## 2. Registro Técnico de Defectos Detectados y Verificación de Correcciones

### `BUG-H33-API-01`: Bypass de Regla §3.6 de Inventario Híbrido — Asignación de Activos Individuales con `cantidad_inventario = 0`, Sobrescritura de Insumos a Granel en `NO_DISPONIBLE` y Omisión de Validaciones §3.6 en `POST /api/eventos-atp/prevencion`
* **Severidad:** **CRÍTICA** (Corrupción de Inventario Físico, Violación Directa de la Regla de Negocio §3.6 y Criterio de Aceptación 4).
* **Estado Actual (01/12/2026 15:05):** 🟢 **`CORREGIDO`** *(Verificado en Re-Test)*.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-prevencion.service.ts` (Líneas 85-139 `validarDisponibilidadRecursosPrevencion`, línea 217 `buscarPatrullaParaBloqueo`, línea 275 y línea 752).
  * `src/app/api/eventos-atp/prevencion/route.ts` (Líneas 152-162).
* **Descripción Técnica del Defecto Inicial:**
  1. `asignarRecursosPrevencionService` no verificaba `disponible < 1` en activos individuales (`cantidad_inventario = 0` permitía asignar `1` unidad generando stock efectivo `-1`).
  2. El bloque de insumos a granel bloqueaba únicamente `EN_MANTENCION`, permitiendo asignar y revertir recursos en estado `NO_DISPONIBLE` a `DISPONIBLE`.
  3. `crearEventoPrevencionService` (`POST /api/eventos-atp/prevencion`) omitía la validación §3.6 de activos individuales (`EN_MANTENCION`, `NO_DISPONIBLE`, `ASIGNADO`, `cantidad === 1`), no usaba `FOR UPDATE` sobre la patrulla y la ruta no mapeaba `BadRequestError` (`400`) ni `RecursoNoDisponibleError` (`409`).
* **Verificación de Corrección en Re-Test (01/12/2026):**
  * Se extrajo `validarDisponibilidadRecursosPrevencion`, que exige `disponible >= 1` en activos individuales y bloquea `EN_MANTENCION` y `NO_DISPONIBLE` tanto en individuales como en granel, invocándose desde `asignarRecursosPrevencionService` y `crearEventoPrevencionService` junto a `buscarPatrullaParaBloqueo`.
  * **Evidencia en vivo:** `POST .../recursos` con `QA Motobomba Stock Cero` (`cantidad_inventario = 0`) retornó `HTTP 409 Conflict`; con `QA Sacos Bloqueados No Disponibles` (`NO_DISPONIBLE`) retornó `HTTP 409 Conflict`; `POST /api/eventos-atp/prevencion` con `QA Generador en Mantencion` (`EN_MANTENCION`) retornó `HTTP 409 Conflict` y con individual `cantidad: 2` retornó `HTTP 400 Bad Request`. Consulta SQL posterior confirmó los 3 recursos intactos (`cantidad_en_uso = 0` y estado original preservado).

---

### `BUG-H33-API-02`: Condición de Carrera en `generarSiguienteCodigoMision` Provoca `HTTP 500` por Violación de Unicidad `mision_codigo_key` (`23505`) ante Despachos Preventivos Concurrentes
* **Severidad:** **ALTA** (Fallo de Concurrencia en Producción y Degradación Operativa ante Múltiples Encargados Despachando Simultáneamente).
* **Estado Actual (01/12/2026 15:05):** 🟢 **`CORREGIDO`** *(Verificado en Re-Test)*.
* **Archivo Afectado:** `src/modules/eventos-atp/evento-prevencion.repository.ts` (Líneas 157 y 197 — `generarSiguienteCodigoPrevencion` y `generarSiguienteCodigoMision`).
* **Descripción Técnica del Defecto Inicial:**
  Ambas funciones calculaban el correlativo anual leyendo el máximo existente sin bloqueo transaccional, abortando transacciones concurrentes en PostgreSQL con `23505` (`mision_codigo_key`) y retornando `HTTP 500`.
* **Verificación de Corrección en Re-Test (01/12/2026):**
  * Se incorporó `await sql\`SELECT pg_advisory_xact_lock(hashtext('prevencion_codigo_' || ${anio}))\`.execute(trx)` y `await sql\`SELECT pg_advisory_xact_lock(hashtext('mision_codigo_' || ${anio}))\`.execute(trx)` antes de consultar los correlativos.
  * **Evidencia en vivo:** Al disparar 3 solicitudes simultáneas (`Promise.all`) a `POST .../recursos` con 3 eventos, 3 patrullas y 3 recursos distintos, las 3 respondieron `HTTP 200 OK` generando `MIS-2026-9104`, `MIS-2026-9105` y `MIS-2026-9106`; adicionalmente, 2 `POST /api/eventos-atp/prevencion` simultáneos respondieron `HTTP 201 Created` con `PREV-2026-9006`/`MIS-2026-9107` y `PREV-2026-9007`/`MIS-2026-9108`.

---

### `BUG-H33-API-03`: Omisión de Emisión WebSocket `mision:asignada` y Registro Huérfano en `notificaciones_mision` (`PENDIENTE_ENVIO`) al Despachar Patrulla Preventiva
* **Severidad:** **ALTA** (Ruptura de Integración en Tiempo Real con la PWA de Terreno `sgrai-pwa` / HU-35 y Trazabilidad Incompleta de Notificaciones).
* **Estado Actual (01/12/2026 15:04):** 🟢 **`CORREGIDO`** *(Verificado en Re-Test)*.
* **Archivo Afectado:** `src/modules/eventos-atp/evento-prevencion.service.ts` (Líneas 156-202 `despacharNotificacionMisionPrevencion`, líneas 415-447 y 836-893).
* **Descripción Técnica del Defecto Inicial:**
  El servicio insertaba la fila en `notificaciones_mision` descartando su retorno y no invocaba `notificarMisionAsignada` ni verificaba conectividad en sala (`tieneConexionEnSala`) para actualizar el estado vía `marcarNotificacionEnviadaRepo`.
* **Verificación de Corrección en Re-Test (01/12/2026):**
  * Se implementó `despacharNotificacionMisionPrevencion`, que verifica `tieneConexionEnSala(\`patrulla:\${patrullaId}\`)`, marca `ENVIADA` vía `marcarNotificacionEnviadaRepo` y emite `notificarTrazabilidadActualizada` cuando hay conexión, y emite `notificarMisionAsignada` en todo despacho (tanto en `asignarRecursosPrevencionService` como en `crearEventoPrevencionService`).
  * **Evidencia en vivo:** Suscripción en Redis `sgrai:socket-events` capturó `mision:asignada` en las salas `encargado`, `sala:encargados`, `supervisor`, `mapa` y `patrulla:e2100000-0000-4000-8000-000000000002` portando `notificacionId`, `misionId`, `codigo`, `tipoMision: "PREVENCION"`, `patrullaId`, `direccion` y `prioridad`.

---

### `BUG-H33-API-04`: Inconsistencia de Contrato en Payload WebSocket `recurso:actualizado` (Columnas SQL `snake_case`) y Broadcast Global Duplicado en `src/lib/socket/index.ts`
* **Severidad:** **ALTA** (Desincronización de Clientes WebSocket en `sgrai-web`, Duplicación de Eventos y Fuga de Información a Salas No Autorizadas).
* **Estado Actual (01/12/2026 15:04):** 🟢 **`CORREGIDO`** *(Verificado en Re-Test)*.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-prevencion.service.ts` (Líneas 803-814).
  * `src/lib/socket/index.ts` (Líneas 278-311 `emitirRecursoActualizado` y líneas 679-715 `emitirEventoPrevencionActualizado`).
* **Descripción Técnica del Defecto Inicial:**
  `asignarRecursosPrevencionService` emitía las columnas crudas de Kysely en `snake_case` sin `cantidadDisponible` ni `actualizadoEn`, y `src/lib/socket/index.ts` ejecutaba `(ioInstance as any).emit(...)` global tras recorrer las salas autorizadas.
* **Verificación de Corrección en Re-Test (01/12/2026):**
  * `recursosParaSocket` construye objetos `camelCase` homologados (`id`, `recursoId`, `nombre`, `esIndividual`, `estado`, `cantidadInventario`, `cantidadEnUso`, `cantidadDisponible`, `cantidadMinima`, `actualizadoEn`) y se eliminaron los broadcasts globales `(ioInstance as any).emit(...)` en ambas funciones.
  * **Evidencia en vivo:** Redis `sgrai:socket-events` recibió `{"id":"74000000-0000-4000-8000-000000000004","recursoId":"74000000-0000-4000-8000-000000000004","nombre":"Sacos Fluviales de Arena (H74)","esIndividual":false,"estado":"DISPONIBLE","cantidadInventario":1000,"cantidadEnUso":20,"cantidadDisponible":980,"cantidadMinima":100,"actualizadoEn":"2026-12-01T18:04:19.509Z"}`, y el test unitario de `BUG-H33-API-04` verificó `globalEmits.length === 0`.

---

### `BUG-H33-API-05`: Desfase con `develop` y Conflictos de Fusión Bloqueantes en `src/lib/socket/index.ts` y `src/modules/misiones/mision.schema.ts` tras Integración de PR #57
* **Severidad:** **ALTA** (Bloqueo de Merge en GitHub hacia `develop` y Divergencia en Contrato de Salas WebSocket con `socket-rooms.test.ts`).
* **Estado Actual (01/12/2026 15:38):** 🟢 **`CORREGIDO`** *(Verificado en Re-Test Final tras fusión con `origin/develop`)*.
* **Archivos Afectados:**
  * `src/lib/socket/index.ts` (Líneas 197, 286-288, 650-658 y 703-721: preservación de `getSocketServer()`, `emitirEventoASalas`, `SALAS_RECURSO_ACTUALIZADO = ["encargado", "sala:encargados", "supervisor", "mapa"]`, `emitirEventoPrevencionCreado` y `emitirEventoPrevencionActualizado`).
  * `src/modules/misiones/mision.schema.ts` (Líneas 235-238: preservación conjunta de `unidad` de HU-68 y `estadoRecurso` de HU-33 en `RecursoAsignadoMisionSchema`).
  * `src/lib/socket/__tests__/socket-rooms.test.ts` (Líneas 187 y 218: actualización de aserción estricta de salas para `emitirRecursoActualizado` a `["encargado", "sala:encargados", "supervisor", "mapa"]`).
* **Descripción Técnica del Defecto Inicial y Brecha Intermedia:**
  * Inicialmente la rama acumulaba `158` commits de desfase y `5` conflictos con `develop` (incluyendo prefijos duplicados `035_` y `072_`). Tras la primera sincronización del desarrollador, el merge posterior de PR #57 (`feature/H68-cierre-mision-cuadrilla`) en `origin/develop` dejó `16` commits de desfase y `2` conflictos bloqueantes en `src/lib/socket/index.ts` y `src/modules/misiones/mision.schema.ts`, además de divergencia de salas en `socket-rooms.test.ts`.
* **Verificación de Corrección en Re-Test Final (01/12/2026 15:38):**
  * Se ejecutó la fusión completa de `origin/develop` (`merge: sincronizar origin/develop y armonizar socket y esquema de misiones (HU-33)`), conservando las migraciones `060_evento_prevencion_recurso_mision_id.ts`, `074_cierre_mision_cuadrilla_campos_reporte.ts` y `081_evento_prevencion_edicion_auditoria.ts` sin colisiones.
  * Se armonizó `RecursoAsignadoMisionSchema`, el despacho modular `emitirEventoASalas` en `src/lib/socket/index.ts` y las pruebas de salas sin broadcast global en `src/lib/socket/__tests__/socket-rooms.test.ts`.
  * **Evidencia:** `git rev-list --left-right --count origin/develop...HEAD` retornó `0	16` (`0` commits detrás); `git merge-tree --write-tree origin/develop HEAD` finalizó con `EXIT=0`; `npm run db:migrate`, `npm run build` (`53` rutas), `npx tsc --noEmit`, `npm run lint`, `106/106` pruebas dirigidas (10 archivos) y `1275/1275` pruebas globales (124 archivos) finalizaron exitosamente, junto al smoke test en vivo `POST .../recursos` (`HTTP 200`, `MIS-2026-9104`) + Redis `sgrai:socket-events` y `GET /api/misiones/{id}` (`HTTP 200`).

---

### `BUG-H33-API-06`: Omisión de `actualizado_en` y Condición de Estado en `actualizarEstadoPatrulla`, y Desactualización Operativa de Integrantes en `patrulla_personal`
* **Severidad:** **MEDIA** (Inconsistencia de Auditoría Temporal y Disponibilidad de Personal de Terreno en H11).
* **Estado Actual (01/12/2026 15:04):** 🟢 **`CORREGIDO`** *(Verificado en Re-Test)*.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-prevencion.repository.ts` (Líneas 29-94 — `actualizarEstadoPatrulla`, `listarIntegrantesPatrullaIds` y `actualizarEstadoPersonalLider`).
  * `src/modules/eventos-atp/evento-prevencion.service.ts` (Líneas 141-154 `marcarIntegrantesPatrullaEnMision`, líneas 340-351 y 818-829).
* **Descripción Técnica del Defecto Inicial:**
  `actualizarEstadoPatrulla` no actualizaba `actualizado_en` ni condicionaba el `UPDATE` a `estado = 'DISPONIBLE'`, y solo se actualizaba al `usuario_lider_id` omitiendo a los integrantes de `patrulla_personal`.
* **Verificación de Corrección en Re-Test (01/12/2026):**
  * `actualizarEstadoPatrulla` fija `actualizado_en: new Date()`, exige `eliminado_en IS NULL`, `activo = true` y `estado = estadoEsperado` (`"DISPONIBLE"` por defecto), retornando el registro actualizado o lanzando `PatrullaNoDisponibleError` (`409`).
  * `marcarIntegrantesPatrullaEnMision` combina `listarIntegrantesPatrullaIds` con `usuario_lider_id` y marca `estado_operativo = 'en_mision'` y `disponible_terreno = false` para toda la dotación.
  * **Evidencia en vivo:** Al despachar `Patrulla Rápida H21-02` (`e2100000-0000-4000-8000-000000000002`), PostgreSQL reflejó `actualizado_en = 2026-12-01 18:04:19.542+00` y ambos integrantes (`patrullero3.h21@valdivia.cl` y `patrullero4.h21@valdivia.cl`) pasaron a `estado_operativo = 'en_mision'` y `disponible_terreno = false`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H33-API-01` | Bypass de regla §3.6: asignación de activo individual con cantidad_inventario = 0, sobrescritura de insumo a granel NO_DISPONIBLE y omisión de validación EN_MANTENCION en POST /api/eventos-atp/prevencion | Regla de Negocio §3.6 / Integridad | Servicio / Endpoint | Crítica | Activo individual con `cantidad_inventario = 0`, granel en `NO_DISPONIBLE` y activo individual en `EN_MANTENCION` con `cantidad_inventario = 1` | `POST /api/eventos-atp/prevencion/81000000-...-0005/recursos` con `QA Motobomba Stock Cero` y `QA Sacos Bloqueados No Disponibles`; `POST /api/eventos-atp/prevencion` con `QA Generador en Mantencion` y `cantidad: 2` | Rechazo `HTTP 409 Conflict` (y `400` por `cantidad: 2`) sin alterar `cantidad_en_uso` ni sobrescribir estados en `recurso` | `POST .../recursos` retorna `HTTP 409` en stock cero y `NO_DISPONIBLE`; `POST /prevencion` retorna `HTTP 409` en `EN_MANTENCION` y `HTTP 400` en `cantidad: 2`; recursos intactos en BD | CORREGIDO | 30/11/2026 12:59 | 01/12/2026 15:05 | fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33) |
| `BUG-H33-API-02` | Condición de carrera en generarSiguienteCodigoMision y generarSiguienteCodigoPrevencion provocando HTTP 500 (23505) ante despachos concurrentes | Concurrencia / Base de Datos | Repositorio / Transacción | Alta | 3 eventos preventivos activos, 3 patrullas `DISPONIBLE` y 3 recursos con stock suficiente | 3 peticiones simultáneas (`Promise.all`) a `POST .../recursos` y 2 simultáneas a `POST /api/eventos-atp/prevencion` con JWT `ENCARGADO` | Todas las solicitudes finalizan con `HTTP 200`/`201` asignando correlativos únicos secuenciales | 3/3 `POST .../recursos` retornan `HTTP 200 OK` (`MIS-2026-9104..9106`) y 2/2 `POST /prevencion` retornan `HTTP 201 Created` (`PREV-2026-9006..9007`, `MIS-2026-9107..9108`) sin error `23505` | CORREGIDO | 30/11/2026 13:00 | 01/12/2026 15:05 | fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33) |
| `BUG-H33-API-03` | Omisión de emisión WebSocket mision:asignada y registro huérfano en notificaciones_mision (PENDIENTE_ENVIO) al despachar patrulla preventiva | Tiempo Real / Integración PWA | Servicio / Socket / BD | Alta | Evento `81000000-...-0002`, patrulla `e2100000-...-0002` `DISPONIBLE` y suscripción Redis `sgrai:socket-events` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos` con JWT `ENCARGADO` | Emisión de `mision:asignada` hacia `patrulla:{id}` y Centro de Mando con `notificacionId` y trazabilidad condicional vía `tieneConexionEnSala` | Canal `sgrai:socket-events` recibe `mision:asignada` en `encargado`, `sala:encargados`, `supervisor`, `mapa` y `patrulla:e2100000-...-0002` con `notificacionId` | CORREGIDO | 30/11/2026 12:59 | 01/12/2026 15:04 | fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33) |
| `BUG-H33-API-04` | Payload WebSocket recurso:actualizado emitido en columnas snake_case crudas de BD y broadcast global duplicado en emitirRecursoActualizado y emitirEventoPrevencionActualizado | Contrato Tiempo Real / Seguridad | Servicio / Socket.io | Alta | Suscripción Redis `sgrai:socket-events` e inspección de `src/lib/socket/index.ts` | `POST /api/eventos-atp/prevencion/81000000-...-0002/recursos` y prueba unitaria de `Socket.io` sin broadcast global | Payload `recurso:actualizado` en `camelCase` (`esIndividual`, `cantidadInventario`, `cantidadEnUso`, `cantidadDisponible`, `actualizadoEn`) y cero llamadas a `ioInstance.emit` global | Redis recibe payload `camelCase` completo (`cantidadDisponible: 980`, `actualizadoEn`) y `globalEmits` es `0` en `emitirRecursoActualizado` y `emitirEventoPrevencionActualizado` | CORREGIDO | 30/11/2026 12:59 | 01/12/2026 15:04 | fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33) |
| `BUG-H33-API-05` | Desfase con develop y conflictos de fusión bloqueantes en src/lib/socket/index.ts y src/modules/misiones/mision.schema.ts tras integración de PR #57 | Integración / Control de Versiones | Git / Migraciones Kysely | Alta | Rama `feature/h33-asignar-recursos-prevencion` comparada contra `origin/develop` (PR #57) | `git rev-list --left-right --count origin/develop...HEAD`, `git merge-tree --write-tree origin/develop HEAD`, `npm run db:migrate` y `npm test` | Rama sincronizada con `origin/develop` (`0` detrás), `0` conflictos de fusión, prefijos de migración únicos y pruebas de salas compatibles | `0` commits detrás (`0 16`), `merge-tree EXIT=0`, `db:migrate` limpio (`060_`, `074_`, `081_`), `RecursoAsignadoMisionSchema` con `unidad` y `estadoRecurso`, y `socket-rooms.test.ts` armonizado (`106/106` tests) | CORREGIDO | 30/11/2026 12:44 | 01/12/2026 15:38 | merge: sincronizar origin/develop y armonizar socket y esquema de misiones (HU-33) |
| `BUG-H33-API-06` | Omisión de actualizado_en y guarda de estado en actualizarEstadoPatrulla y falta de actualización de integrantes en patrulla_personal | Integridad / Disponibilidad Personal | Repositorio / BD | Media | Patrulla `e2100000-...-0002` `DISPONIBLE` con 2 integrantes en `patrulla_personal` | `POST .../recursos` con `patrullaId: "e2100000-0000-4000-8000-000000000002"` y consulta SQL en `patrulla_verificadora`, `usuario` y `personal` | Actualización de `actualizado_en` con guarda `estado = 'DISPONIBLE'` y transición de toda la dotación en `patrulla_personal` a `en_mision` | `patrulla_verificadora.actualizado_en` actualizado (`2026-12-01 18:04:19.542+00`) y ambos integrantes (`patrullero3.h21` y `patrullero4.h21`) en `estado_operativo = 'en_mision'`, `disponible_terreno = f` | CORREGIDO | 30/11/2026 12:55 | 01/12/2026 15:04 | fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33) |
| `CP-H33-API-01` | Asignación exitosa de patrulla verificadora y mezcla de insumo a granel + activo individual a evento PLANIFICADA (200 OK) | Funcional / Positiva | Integración / Endpoint | Crítica | Evento `81000000-0000-4000-8000-000000000002` `PLANIFICADA`, patrulla `e2100000-0000-4000-8000-000000000002` `DISPONIBLE`, recursos disponibles | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos` con JWT `ENCARGADO` y 20 sacos + 1 camioneta | HTTP 200 OK creando misión `PREVENCION` `DESPACHADA`, patrulla `EN_PREVENCION`, evento `EN_CURSO` e impacto atómico en inventario | HTTP 200 OK con `mision.tipoMision: "PREVENCION"`, `mision.estado: "DESPACHADA"`, `patrulla.estado: "EN_PREVENCION"`, `evento.estado: "EN_CURSO"`, `cantidadEnUso: 20` y `estadoRecurso: "ASIGNADO"` | APROBADO | 30/11/2026 12:59 | 01/12/2026 15:04 | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-02` | Creación de misión táctica preventiva sin incidente previo (Regla §3.4) vinculada a evento_prevencion_id y patrulla_id | Regla de Negocio ICS §3.4 | Base de Datos / Repositorio | Crítica | Ejecución exitosa de `POST /api/eventos-atp/prevencion/{id}/recursos` | Consulta SQL sobre tabla `mision` y `GET /api/misiones/{misionId}` para `db18f1c8-0787-4875-a672-a6b06ad6428c` | Registro en `mision` con `tipo_mision = 'PREVENCION'`, `estado = 'DESPACHADA'`, `incidente_id IS NULL`, `evento_prevencion_id` y `patrulla_id` válidos | Fila persistida con `tipo_mision = 'PREVENCION'`, `incidente = null`, `eventoPrevencionId = 81000000-...-0002`, `patrulla.recursos` poblado e hito `DESPACHADA` | APROBADO | 30/11/2026 12:59 | 01/12/2026 15:04 | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-03` | Persistencia en evento_prevencion_recurso con mision_id y actualización atómica de recurso.cantidad_en_uso | Integridad / Base de Datos | Repositorio / Migración 060 | Crítica | Migración `060_evento_prevencion_recurso_mision_id` aplicada y asignación ejecutada | `npm run db:migrate` e inspección SQL de `evento_prevencion_recurso` y `recurso` | Inserción en `evento_prevencion_recurso` con `mision_id` no nulo y aumento atómico de `recurso.cantidad_en_uso` | Migración `060` aplicada limpiamente; 2 filas insertadas con `mision_id` y `recurso.cantidad_en_uso` actualizado atómicamente | APROBADO | 30/11/2026 12:59 | 01/12/2026 15:04 | feat(db): agregar migracion 060 y tipo mision_id en evento_prevencion_recurso (HU-33) |
| `CP-H33-API-04` | Consulta integral de detalle del evento de prevención en GET /api/eventos-atp/prevencion/{id} incluyendo permiso misiones:terreno:verificar para patrulla | Funcional / Positiva / RBAC | Integración / Endpoint | Alta | Evento `81000000-0000-4000-8000-000000000002` con misión preventiva y recursos asignados | `GET /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002` con JWT `ENCARGADO`, `SUPERVISOR` y `PATRULLA_VERIFICADORA` | HTTP 200 OK retornando `ubicacionGeoJson`, `puntoCritico`, `delegacion`, `misiones` y `recursosAsignados` con `misionId` y `esIndividual` | HTTP 200 OK para `ENCARGADO`, `SUPERVISOR` y `PATRULLA_VERIFICADORA` (`misiones:terreno:verificar`) exponiendo `misiones` y `recursosAsignados` | APROBADO | 30/11/2026 12:59 | 01/12/2026 15:04 | fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33) |
| `CP-H33-API-05` | Bloqueo pesimista SELECT FOR UPDATE sobre stock concurrente de un mismo insumo a granel (prevención de sobregiro §3.6) | Concurrencia / Regla §3.6 | Base de Datos / Endpoint | Crítica | Insumo a granel `QA Sacos Stock Justo` con `cantidad_inventario = 10, cantidad_en_uso = 0, cantidad_minima = 2` y 2 patrullas disponibles | 2 peticiones simultáneas (`Promise.all`) solicitando `cantidad: 8` cada una con patrullas distintas | 1 petición retorna `HTTP 200 OK` (pasando recurso a `BAJO_STOCK`, `cantidadEnUso = 8`) y la segunda es serializada y rechazada con `HTTP 409 Conflict` (`Disponible: 2`) | Petición 1: `HTTP 200 OK` (`cantidadEnUso: 8`, `estadoRecurso: "BAJO_STOCK"`); Petición 2: `HTTP 409 Conflict` (`Solicitado: 8, Disponible: 2`) | APROBADO | 30/11/2026 13:00 | 01/12/2026 15:03 | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-06` | Bloqueo pesimista SELECT FOR UPDATE sobre la misma patrulla verificadora en despachos simultáneos | Concurrencia / ICS | Base de Datos / Endpoint | Crítica | Patrulla `f1000000-0000-4000-8000-000000000050` en estado `DISPONIBLE` | 2 peticiones simultáneas a `POST .../recursos` apuntando a la misma `patrullaId` | Exactamente 1 petición retorna `HTTP 200 OK` y la segunda retorna `HTTP 409 Conflict` indicando estado actual `EN_PREVENCION` | Petición 1: `HTTP 200 OK`; Petición 2: `HTTP 409 Conflict` (`no está disponible para asignación (estado actual: EN_PREVENCION)`) | APROBADO | 30/11/2026 12:59 | 01/12/2026 15:03 | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-07` | Rechazo por ausencia de credenciales de autenticación en POST /api/eventos-atp/prevencion/{id}/recursos (401 Unauthorized) | Seguridad / Autenticación | Route Handler | Crítica | Solicitud sin cabecera `Authorization` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos` sin token Bearer | HTTP 401 Unauthorized exigiendo cabecera `Authorization: Bearer <token>` | HTTP 401 Unauthorized (`Se requiere cabecera de autenticación Authorization: Bearer <token>.`) y cobertura en `route.test.ts` | APROBADO | 30/11/2026 12:58 | 01/12/2026 15:03 | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-08` | Rechazo RBAC para usuario autenticado sin permiso misiones:asignar en POST .../recursos (403 Forbidden) | Seguridad / RBAC | Route Handler / Auth | Crítica | Usuario `SUPERVISOR` (`00000000-0000-4000-8000-000000000010`) sin permiso `misiones:asignar` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos` con JWT `SUPERVISOR` | HTTP 403 Forbidden indicando requerimiento del permiso `misiones:asignar` | HTTP 403 Forbidden (`Acceso denegado. Se requiere el permiso 'misiones:asignar'...`) y cobertura en `route.test.ts` | APROBADO | 30/11/2026 12:58 | 01/12/2026 15:03 | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-09` | Rechazo RBAC para usuario CALL_CENTER sin permisos de lectura de prevención o misiones en GET /api/eventos-atp/prevencion/{id} (403 Forbidden) | Seguridad / RBAC | Route Handler / Auth | Alta | Usuario `CALL_CENTER` (`c1111111-1111-4111-8111-111111111111`) | `GET /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002` con JWT `CALL_CENTER` | HTTP 403 Forbidden rechazando lectura de detalle preventivo | HTTP 403 Forbidden indicando permisos requeridos (incluyendo `misiones:terreno:verificar`) verificado en `route.test.ts` | APROBADO | 30/11/2026 12:58 | 01/12/2026 15:03 | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-10` | Rechazo por parámetro de ruta id con formato UUID inválido (400 Bad Request) | Validación / Contrato | Route Handler / Zod | Media | Usuario `ENCARGADO` autenticado y parámetro `no-es-uuid` | `POST /api/eventos-atp/prevencion/no-es-uuid/recursos` con JWT `ENCARGADO` | HTTP 400 Bad Request detallando error en campo `id` | HTTP 400 Bad Request (`Identificador de evento de prevención inválido.`) | APROBADO | 30/11/2026 12:58 | 01/12/2026 15:03 | feat(eventos-atp): definir esquemas zod y contratos openapi para detalle y asignacion preventiva (HU-33) |
| `CP-H33-API-11` | Rechazo por cuerpo JSON malformado o arreglo recursos vacío (400 Bad Request) | Validación / Robustez | Route Handler / Zod | Media | Usuario `ENCARGADO` autenticado | `POST .../recursos` con `-d "{malformed"` y con `{"patrullaId":"...","recursos":[]}` | HTTP 400 Bad Request en ambos casos | HTTP 400 Bad Request (`El cuerpo de la solicitud debe ser un JSON válido.` y `Debe asignar al menos un recurso al evento de prevención`) | APROBADO | 30/11/2026 12:58 | 01/12/2026 15:03 | feat(eventos-atp): definir esquemas zod y contratos openapi para detalle y asignacion preventiva (HU-33) |
| `CP-H33-API-12` | Rechazo por solicitar cantidad mayor a 1 para activo individual (400 Bad Request) | Regla de Negocio §3.6 | Servicio / Endpoint | Alta | Activo individual `e1e10000-0000-4000-8000-000000000001` en estado `DISPONIBLE` | `POST .../recursos` y `POST /prevencion` con `{"recursoId":"e1e10000-...-0001","cantidad":2}` | HTTP 400 Bad Request impidiendo asignar más de 1 unidad a un activo individual | HTTP 400 Bad Request en ambos endpoints (`solo admite una cantidad asignada de 1 unidad.`) | APROBADO | 30/11/2026 12:58 | 01/12/2026 15:05 | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-13` | Rechazo por evento de prevención, patrulla verificadora o recurso inexistente en base de datos (404 Not Found) | Funcional / Negativa | Repositorio / Endpoint | Alta | UUID `99999999-9999-4999-8999-999999999999` inexistente en cada entidad | 3 peticiones `POST .../recursos` variando ID inexistente de evento, patrulla y recurso | HTTP 404 Not Found en los 3 escenarios sin modificar inventario ni patrullas | HTTP 404 Not Found en los 3 casos y cobertura en `evento-prevencion.asignar.service.test.ts` | APROBADO | 30/11/2026 12:58 | 01/12/2026 15:03 | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-14` | Rechazo de asignación sobre eventos de prevención cerrados en estado COMPLETADA o CANCELADA (409 Conflict) | Regla de Negocio ICS | Servicio / Endpoint | Alta | Eventos `81000000-...-0003` (`COMPLETADA`) y `81000000-...-0004` (`CANCELADA`) | `POST .../recursos` sobre ambos eventos con patrulla y recurso disponibles | HTTP 409 Conflict bloqueando asignaciones sobre eventos cerrados | HTTP 409 Conflict en ambos estados (`COMPLETADA` y `CANCELADA`) verificado en `evento-prevencion.asignar.service.test.ts` | APROBADO | 30/11/2026 12:58 | 01/12/2026 15:03 | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-15` | Rechazo de asignación cuando la patrulla verificadora no se encuentra en estado DISPONIBLE (409 Conflict) | Regla de Negocio ICS | Servicio / Endpoint | Crítica | Patrulla `f1000000-0000-4000-8000-000000000001` en estado `EN_VERIFICACION` | `POST .../recursos` con `patrullaId: "f1000000-0000-4000-8000-000000000001"` | HTTP 409 Conflict indicando que la patrulla no está disponible (`EN_VERIFICACION`) | HTTP 409 Conflict verificado en pruebas unitarias de `asignarRecursosPrevencionService` y `crearEventoPrevencionService` | APROBADO | 30/11/2026 12:58 | 01/12/2026 15:03 | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-16` | Rechazo por stock efectivo insuficiente en insumo a granel según fórmula §3.6 (409 Conflict) | Regla de Negocio §3.6 | Servicio / Endpoint | Crítica | Recurso `74000000-0000-4000-8000-000000000004` con `cantidad_inventario = 1000, cantidad_en_uso = 0` | `POST .../recursos` solicitando `cantidad: 9999` | HTTP 409 Conflict detallando cantidad solicitada y disponible efectiva | HTTP 409 Conflict (`Stock insuficiente... Solicitado: 9999, Disponible: 1000.`) verificado en pruebas | APROBADO | 30/11/2026 12:58 | 01/12/2026 15:03 | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-17` | Rechazo por intento de asignar activo individual en estado EN_MANTENCION o ya ASIGNADO en POST .../recursos y POST /prevencion (409 Conflict) | Regla de Negocio §3.6 | Servicio / Endpoint | Crítica | Activos individuales `QA Generador en Mantencion` (`EN_MANTENCION`) y `e1000000-...-0002` (`ASIGNADO`) | `POST .../recursos` y `POST /api/eventos-atp/prevencion` solicitando `cantidad: 1` | HTTP 409 Conflict rechazando la asignación en ambos endpoints y estados | HTTP 409 Conflict verificado en vivo (`POST /prevencion` con `EN_MANTENCION`) y en `evento-prevencion.asignar.service.test.ts` | APROBADO | 30/11/2026 12:59 | 01/12/2026 15:05 | fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33) |
| `CP-H33-API-18` | Emisión en tiempo real de prevencion:actualizada, recurso:actualizado, patrulla:actualizada y mision:asignada vía Redis Pub/Sub | Tiempo Real / Socket.io | Servicio / Redis | Alta | Redis Pub/Sub activo (`REDIS_URL=redis://localhost:6001`) y suscripción a `sgrai:socket-events` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos` con JWT `ENCARGADO` | Publicación en `sgrai:socket-events` de `mision:asignada`, `prevencion:actualizada`, `recurso:actualizado` (`camelCase`) y `patrulla:actualizada` | Los 4 tipos de eventos capturados en vivo en `sgrai:socket-events` en las salas esperadas con payload `camelCase` válido | APROBADO | 30/11/2026 12:59 | 01/12/2026 15:04 | fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33) |
| `CP-H33-API-19` | Compatibilidad de aceptación móvil de misión preventiva (POST /api/misiones/{id}/aceptar) con patrulla en estado EN_PREVENCION | Integración / Ciclo de Vida | Misiones / Endpoint | Alta | Misión preventiva `DESPACHADA` asignada a patrulla `e2100000-...-0002` en estado `EN_PREVENCION` | `POST /api/misiones/{misionId}/aceptar` con JWT del líder `b2100000-0000-4000-8000-000000000006` | HTTP 200 OK transicionando misión a `EN_CURSO`, conservando `patrulla.estado = "EN_PREVENCION"` y registrando hito `MISION_ACEPTADA` | HTTP 200 OK con `mision.tipoMision: "PREVENCION"`, `mision.estado: "EN_CURSO"`, `patrulla.estado: "EN_PREVENCION"` e hito `MISION_ACEPTADA` | APROBADO | 30/11/2026 12:59 | 01/12/2026 15:04 | fix(misiones,prevencion): permitir aceptar misiones preventivas, humanizar errores y desacoplar creacion de eventos |
| `CP-H33-API-20` | Registro de contratos OpenAPI 3.0 para GET /api/eventos-atp/prevencion/{id} (incluyendo 403 con misiones:terreno:verificar) y POST .../recursos | Contrato API / OpenAPI | Especificación OpenAPI | Alta | Servidor API activo y `src/lib/openapi/index.ts` actualizado | `GET /openapi.json` y `npm test -- src/app/openapi.json/__tests__/route.test.ts` | Operaciones GET (200/400/401/403/404/500) con descripción `misiones:terreno:verificar` y POST (200/400/401/403/404/409/500) + esquemas registrados | `GET /openapi.json` expone ambas operaciones, 403 actualizado con `'misiones:terreno:verificar'` y esquemas completos; test OpenAPI aprobado | APROBADO | 30/11/2026 12:56 | 01/12/2026 15:03 | fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33) |
| `CP-H33-API-21` | Documentación técnica de endpoints preventivos, diagrama de secuencia, reglas §3.6 y Migración 060 en docs/api y docs/database | Documentación | Documentación Técnica | Media | Archivos `docs/api/eventos-atp.md` y `docs/database/README.md` | Revisión de secciones HU-33 en `docs/api/eventos-atp.md` y tablas `evento_prevencion` / `evento_prevencion_recurso` en `docs/database/README.md` | Diagrama de secuencia Mermaid, reglas §3.4 y §3.6, eventos WebSocket, tabla de errores y columna `mision_id` documentados | Documentación verificada en `docs/api/eventos-atp.md` y `docs/database/README.md` tras merge con `develop` | APROBADO | 30/11/2026 12:43 | 01/12/2026 15:01 | docs(api): documentar endpoints de detalle y asignacion preventiva y migracion 060 en diccionario de datos (HU-33) |
| `CP-H33-API-22` | Ejecución completa de la suite de regresión HU-33 y suite global en Vitest | Automatización | Unit / Service / Route / Migration | Alta | Entorno Vitest 3.2.7 configurado en `sgrai-api` | `npm test` (suite dirigida de 10 archivos y suite global de 124 archivos) | 106/106 pruebas directas aprobadas y 1275/1275 en suite global sin fallos | 106/106 tests directos (10 archivos, `1.28s`) y 1275/1275 tests globales (124 archivos, `7.68s`) aprobados | APROBADO | 30/11/2026 12:49 | 01/12/2026 15:38 | merge: sincronizar origin/develop y armonizar socket y esquema de misiones (HU-33) |
| `CP-H33-API-23` | Compilación limpia de producción Next.js, chequeo estricto de tipos TypeScript y análisis estático ESLint | Compilación / Calidad Estática | Build / TSC / Lint | Alta | Rama sincronizada con `origin/develop` y pruebas de regresión aplicadas | `npm run build && npx tsc --noEmit && npm run lint` | Código compilado sin errores de tipado ni reglas de lint en todas las rutas API | `npm run build` (`53` rutas), `npx tsc --noEmit` (`exit 0`) y `npm run lint` (`exit 0`) aprobados sin errores | APROBADO | 01/12/2026 15:06 | 01/12/2026 15:38 | merge: sincronizar origin/develop y armonizar socket y esquema de misiones (HU-33) |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H33-API-01	Bypass de regla §3.6: asignación de activo individual con cantidad_inventario = 0, sobrescritura de insumo a granel NO_DISPONIBLE y omisión de validación EN_MANTENCION en POST /api/eventos-atp/prevencion	Regla de Negocio §3.6 / Integridad	Servicio / Endpoint	Crítica	Activo individual con cantidad_inventario = 0, granel en NO_DISPONIBLE y activo individual en EN_MANTENCION con cantidad_inventario = 1	POST /api/eventos-atp/prevencion/81000000-...-0005/recursos con QA Motobomba Stock Cero y QA Sacos Bloqueados No Disponibles; POST /api/eventos-atp/prevencion con QA Generador en Mantencion y cantidad: 2	Rechazo HTTP 409 Conflict (y 400 por cantidad: 2) sin alterar cantidad_en_uso ni sobrescribir estados en recurso	POST .../recursos retorna HTTP 409 en stock cero y NO_DISPONIBLE; POST /prevencion retorna HTTP 409 en EN_MANTENCION y HTTP 400 en cantidad: 2; recursos intactos en BD	CORREGIDO	30/11/2026 12:59	01/12/2026 15:05	fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33)
BUG-H33-API-02	Condición de carrera en generarSiguienteCodigoMision y generarSiguienteCodigoPrevencion provocando HTTP 500 (23505) ante despachos concurrentes	Concurrencia / Base de Datos	Repositorio / Transacción	Alta	3 eventos preventivos activos, 3 patrullas DISPONIBLE y 3 recursos con stock suficiente	3 peticiones simultáneas (Promise.all) a POST .../recursos y 2 simultáneas a POST /api/eventos-atp/prevencion con JWT ENCARGADO	Todas las solicitudes finalizan con HTTP 200/201 asignando correlativos únicos secuenciales	3/3 POST .../recursos retornan HTTP 200 OK (MIS-2026-9104..9106) y 2/2 POST /prevencion retornan HTTP 201 Created (PREV-2026-9006..9007, MIS-2026-9107..9108) sin error 23505	CORREGIDO	30/11/2026 13:00	01/12/2026 15:05	fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33)
BUG-H33-API-03	Omisión de emisión WebSocket mision:asignada y registro huérfano en notificaciones_mision (PENDIENTE_ENVIO) al despachar patrulla preventiva	Tiempo Real / Integración PWA	Servicio / Socket / BD	Alta	Evento 81000000-...-0002, patrulla e2100000-...-0002 DISPONIBLE y suscripción Redis sgrai:socket-events	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos con JWT ENCARGADO	Emisión de mision:asignada hacia patrulla:{id} y Centro de Mando con notificacionId y trazabilidad condicional vía tieneConexionEnSala	Canal sgrai:socket-events recibe mision:asignada en encargado, sala:encargados, supervisor, mapa y patrulla:e2100000-...-0002 con notificacionId	CORREGIDO	30/11/2026 12:59	01/12/2026 15:04	fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33)
BUG-H33-API-04	Payload WebSocket recurso:actualizado emitido en columnas snake_case crudas de BD y broadcast global duplicado en emitirRecursoActualizado y emitirEventoPrevencionActualizado	Contrato Tiempo Real / Seguridad	Servicio / Socket.io	Alta	Suscripción Redis sgrai:socket-events e inspección de src/lib/socket/index.ts	POST /api/eventos-atp/prevencion/81000000-...-0002/recursos y prueba unitaria de Socket.io sin broadcast global	Payload recurso:actualizado en camelCase (esIndividual, cantidadInventario, cantidadEnUso, cantidadDisponible, actualizadoEn) y cero llamadas a ioInstance.emit global	Redis recibe payload camelCase completo (cantidadDisponible: 980, actualizadoEn) y globalEmits es 0 en emitirRecursoActualizado y emitirEventoPrevencionActualizado	CORREGIDO	30/11/2026 12:59	01/12/2026 15:04	fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33)
BUG-H33-API-05	Desfase con develop y conflictos de fusión bloqueantes en src/lib/socket/index.ts y src/modules/misiones/mision.schema.ts tras integración de PR #57	Integración / Control de Versiones	Git / Migraciones Kysely	Alta	Rama feature/h33-asignar-recursos-prevencion comparada contra origin/develop (PR #57)	git rev-list --left-right --count origin/develop...HEAD, git merge-tree --write-tree origin/develop HEAD, npm run db:migrate y npm test	Rama sincronizada con origin/develop (0 detrás), 0 conflictos de fusión, prefijos de migración únicos y pruebas de salas compatibles	0 commits detrás (0 16), merge-tree EXIT=0, db:migrate limpio (060_, 074_, 081_), RecursoAsignadoMisionSchema con unidad y estadoRecurso, y socket-rooms.test.ts armonizado (106/106 tests)	CORREGIDO	30/11/2026 12:44	01/12/2026 15:38	merge: sincronizar origin/develop y armonizar socket y esquema de misiones (HU-33)
BUG-H33-API-06	Omisión de actualizado_en y guarda de estado en actualizarEstadoPatrulla y falta de actualización de integrantes en patrulla_personal	Integridad / Disponibilidad Personal	Repositorio / BD	Media	Patrulla e2100000-...-0002 DISPONIBLE con 2 integrantes en patrulla_personal	POST .../recursos con patrullaId: "e2100000-0000-4000-8000-000000000002" y consulta SQL en patrulla_verificadora, usuario y personal	Actualización de actualizado_en con guarda estado = 'DISPONIBLE' y transición de toda la dotación en patrulla_personal a en_mision	patrulla_verificadora.actualizado_en actualizado (2026-12-01 18:04:19.542+00) y ambos integrantes (patrullero3.h21 y patrullero4.h21) en estado_operativo = 'en_mision', disponible_terreno = f	CORREGIDO	30/11/2026 12:55	01/12/2026 15:04	fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33)
CP-H33-API-01	Asignación exitosa de patrulla verificadora y mezcla de insumo a granel + activo individual a evento PLANIFICADA (200 OK)	Funcional / Positiva	Integración / Endpoint	Crítica	Evento 81000000-0000-4000-8000-000000000002 PLANIFICADA, patrulla e2100000-0000-4000-8000-000000000002 DISPONIBLE, recursos disponibles	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos con JWT ENCARGADO y 20 sacos + 1 camioneta	HTTP 200 OK creando misión PREVENCION DESPACHADA, patrulla EN_PREVENCION, evento EN_CURSO e impacto atómico en inventario	HTTP 200 OK con mision.tipoMision: "PREVENCION", mision.estado: "DESPACHADA", patrulla.estado: "EN_PREVENCION", evento.estado: "EN_CURSO", cantidadEnUso: 20 y estadoRecurso: "ASIGNADO"	APROBADO	30/11/2026 12:59	01/12/2026 15:04	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-02	Creación de misión táctica preventiva sin incidente previo (Regla §3.4) vinculada a evento_prevencion_id y patrulla_id	Regla de Negocio ICS §3.4	Base de Datos / Repositorio	Crítica	Ejecución exitosa de POST /api/eventos-atp/prevencion/{id}/recursos	Consulta SQL sobre tabla mision y GET /api/misiones/{misionId} para db18f1c8-0787-4875-a672-a6b06ad6428c	Registro en mision con tipo_mision = 'PREVENCION', estado = 'DESPACHADA', incidente_id IS NULL, evento_prevencion_id y patrulla_id válidos	Fila persistida con tipo_mision = 'PREVENCION', incidente = null, eventoPrevencionId = 81000000-...-0002, patrulla.recursos poblado e hito DESPACHADA	APROBADO	30/11/2026 12:59	01/12/2026 15:04	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-03	Persistencia en evento_prevencion_recurso con mision_id y actualización atómica de recurso.cantidad_en_uso	Integridad / Base de Datos	Repositorio / Migración 060	Crítica	Migración 060_evento_prevencion_recurso_mision_id aplicada y asignación ejecutada	npm run db:migrate e inspección SQL de evento_prevencion_recurso y recurso	Inserción en evento_prevencion_recurso con mision_id no nulo y aumento atómico de recurso.cantidad_en_uso	Migración 060 aplicada limpiamente; 2 filas insertadas con mision_id y recurso.cantidad_en_uso actualizado atómicamente	APROBADO	30/11/2026 12:59	01/12/2026 15:04	feat(db): agregar migracion 060 y tipo mision_id en evento_prevencion_recurso (HU-33)
CP-H33-API-04	Consulta integral de detalle del evento de prevención en GET /api/eventos-atp/prevencion/{id} incluyendo permiso misiones:terreno:verificar para patrulla	Funcional / Positiva / RBAC	Integración / Endpoint	Alta	Evento 81000000-0000-4000-8000-000000000002 con misión preventiva y recursos asignados	GET /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002 con JWT ENCARGADO, SUPERVISOR y PATRULLA_VERIFICADORA	HTTP 200 OK retornando ubicacionGeoJson, puntoCritico, delegacion, misiones y recursosAsignados con misionId y esIndividual	HTTP 200 OK para ENCARGADO, SUPERVISOR y PATRULLA_VERIFICADORA (misiones:terreno:verificar) exponiendo misiones y recursosAsignados	APROBADO	30/11/2026 12:59	01/12/2026 15:04	fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33)
CP-H33-API-05	Bloqueo pesimista SELECT FOR UPDATE sobre stock concurrente de un mismo insumo a granel (prevención de sobregiro §3.6)	Concurrencia / Regla §3.6	Base de Datos / Endpoint	Crítica	Insumo a granel QA Sacos Stock Justo con cantidad_inventario = 10, cantidad_en_uso = 0, cantidad_minima = 2 y 2 patrullas disponibles	2 peticiones simultáneas (Promise.all) solicitando cantidad: 8 cada una con patrullas distintas	1 petición retorna HTTP 200 OK (pasando recurso a BAJO_STOCK, cantidadEnUso = 8) y la segunda es serializada y rechazada con HTTP 409 Conflict (Disponible: 2)	Petición 1: HTTP 200 OK (cantidadEnUso: 8, estadoRecurso: "BAJO_STOCK"); Petición 2: HTTP 409 Conflict (Solicitado: 8, Disponible: 2)	APROBADO	30/11/2026 13:00	01/12/2026 15:03	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-06	Bloqueo pesimista SELECT FOR UPDATE sobre la misma patrulla verificadora en despachos simultáneos	Concurrencia / ICS	Base de Datos / Endpoint	Crítica	Patrulla f1000000-0000-4000-8000-000000000050 en estado DISPONIBLE	2 peticiones simultáneas a POST .../recursos apuntando a la misma patrullaId	Exactamente 1 petición retorna HTTP 200 OK y la segunda retorna HTTP 409 Conflict indicando estado actual EN_PREVENCION	Petición 1: HTTP 200 OK; Petición 2: HTTP 409 Conflict (no está disponible para asignación (estado actual: EN_PREVENCION))	APROBADO	30/11/2026 12:59	01/12/2026 15:03	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-07	Rechazo por ausencia de credenciales de autenticación en POST /api/eventos-atp/prevencion/{id}/recursos (401 Unauthorized)	Seguridad / Autenticación	Route Handler	Crítica	Solicitud sin cabecera Authorization	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos sin token Bearer	HTTP 401 Unauthorized exigiendo cabecera Authorization: Bearer <token>	HTTP 401 Unauthorized (Se requiere cabecera de autenticación Authorization: Bearer <token>.) y cobertura en route.test.ts	APROBADO	30/11/2026 12:58	01/12/2026 15:03	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-08	Rechazo RBAC para usuario autenticado sin permiso misiones:asignar en POST .../recursos (403 Forbidden)	Seguridad / RBAC	Route Handler / Auth	Crítica	Usuario SUPERVISOR (00000000-0000-4000-8000-000000000010) sin permiso misiones:asignar	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos con JWT SUPERVISOR	HTTP 403 Forbidden indicando requerimiento del permiso misiones:asignar	HTTP 403 Forbidden (Acceso denegado. Se requiere el permiso 'misiones:asignar'...) y cobertura en route.test.ts	APROBADO	30/11/2026 12:58	01/12/2026 15:03	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-09	Rechazo RBAC para usuario CALL_CENTER sin permisos de lectura de prevención o misiones en GET /api/eventos-atp/prevencion/{id} (403 Forbidden)	Seguridad / RBAC	Route Handler / Auth	Alta	Usuario CALL_CENTER (c1111111-1111-4111-8111-111111111111)	GET /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002 con JWT CALL_CENTER	HTTP 403 Forbidden rechazando lectura de detalle preventivo	HTTP 403 Forbidden indicando permisos requeridos (incluyendo misiones:terreno:verificar) verificado en route.test.ts	APROBADO	30/11/2026 12:58	01/12/2026 15:03	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-10	Rechazo por parámetro de ruta id con formato UUID inválido (400 Bad Request)	Validación / Contrato	Route Handler / Zod	Media	Usuario ENCARGADO autenticado y parámetro no-es-uuid	POST /api/eventos-atp/prevencion/no-es-uuid/recursos con JWT ENCARGADO	HTTP 400 Bad Request detallando error en campo id	HTTP 400 Bad Request (Identificador de evento de prevención inválido.)	APROBADO	30/11/2026 12:58	01/12/2026 15:03	feat(eventos-atp): definir esquemas zod y contratos openapi para detalle y asignacion preventiva (HU-33)
CP-H33-API-11	Rechazo por cuerpo JSON malformado o arreglo recursos vacío (400 Bad Request)	Validación / Robustez	Route Handler / Zod	Media	Usuario ENCARGADO autenticado	POST .../recursos con -d "{malformed" y con {"patrullaId":"...","recursos":[]}	HTTP 400 Bad Request en ambos casos	HTTP 400 Bad Request (El cuerpo de la solicitud debe ser un JSON válido. y Debe asignar al menos un recurso al evento de prevención)	APROBADO	30/11/2026 12:58	01/12/2026 15:03	feat(eventos-atp): definir esquemas zod y contratos openapi para detalle y asignacion preventiva (HU-33)
CP-H33-API-12	Rechazo por solicitar cantidad mayor a 1 para activo individual (400 Bad Request)	Regla de Negocio §3.6	Servicio / Endpoint	Alta	Activo individual e1e10000-0000-4000-8000-000000000001 en estado DISPONIBLE	POST .../recursos y POST /prevencion con {"recursoId":"e1e10000-...-0001","cantidad":2}	HTTP 400 Bad Request impidiendo asignar más de 1 unidad a un activo individual	HTTP 400 Bad Request en ambos endpoints (solo admite una cantidad asignada de 1 unidad.)	APROBADO	30/11/2026 12:58	01/12/2026 15:05	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-13	Rechazo por evento de prevención, patrulla verificadora o recurso inexistente en base de datos (404 Not Found)	Funcional / Negativa	Repositorio / Endpoint	Alta	UUID 99999999-9999-4999-8999-999999999999 inexistente en cada entidad	3 peticiones POST .../recursos variando ID inexistente de evento, patrulla y recurso	HTTP 404 Not Found en los 3 escenarios sin modificar inventario ni patrullas	HTTP 404 Not Found en los 3 casos y cobertura en evento-prevencion.asignar.service.test.ts	APROBADO	30/11/2026 12:58	01/12/2026 15:03	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-14	Rechazo de asignación sobre eventos de prevención cerrados en estado COMPLETADA o CANCELADA (409 Conflict)	Regla de Negocio ICS	Servicio / Endpoint	Alta	Eventos 81000000-...-0003 (COMPLETADA) y 81000000-...-0004 (CANCELADA)	POST .../recursos sobre ambos eventos con patrulla y recurso disponibles	HTTP 409 Conflict bloqueando asignaciones sobre eventos cerrados	HTTP 409 Conflict en ambos estados (COMPLETADA y CANCELADA) verificado en evento-prevencion.asignar.service.test.ts	APROBADO	30/11/2026 12:58	01/12/2026 15:03	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-15	Rechazo de asignación cuando la patrulla verificadora no se encuentra en estado DISPONIBLE (409 Conflict)	Regla de Negocio ICS	Servicio / Endpoint	Crítica	Patrulla f1000000-0000-4000-8000-000000000001 en estado EN_VERIFICACION	POST .../recursos con patrullaId: "f1000000-0000-4000-8000-000000000001"	HTTP 409 Conflict indicando que la patrulla no está disponible (EN_VERIFICACION)	HTTP 409 Conflict verificado en pruebas unitarias de asignarRecursosPrevencionService y crearEventoPrevencionService	APROBADO	30/11/2026 12:58	01/12/2026 15:03	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-16	Rechazo por stock efectivo insuficiente en insumo a granel según fórmula §3.6 (409 Conflict)	Regla de Negocio §3.6	Servicio / Endpoint	Crítica	Recurso 74000000-0000-4000-8000-000000000004 con cantidad_inventario = 1000, cantidad_en_uso = 0	POST .../recursos solicitando cantidad: 9999	HTTP 409 Conflict detallando cantidad solicitada y disponible efectiva	HTTP 409 Conflict (Stock insuficiente... Solicitado: 9999, Disponible: 1000.) verificado en pruebas	APROBADO	30/11/2026 12:58	01/12/2026 15:03	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-17	Rechazo por intento de asignar activo individual en estado EN_MANTENCION o ya ASIGNADO en POST .../recursos y POST /prevencion (409 Conflict)	Regla de Negocio §3.6	Servicio / Endpoint	Crítica	Activos individuales QA Generador en Mantencion (EN_MANTENCION) y e1000000-...-0002 (ASIGNADO)	POST .../recursos y POST /api/eventos-atp/prevencion solicitando cantidad: 1	HTTP 409 Conflict rechazando la asignación en ambos endpoints y estados	HTTP 409 Conflict verificado en vivo (POST /prevencion con EN_MANTENCION) y en evento-prevencion.asignar.service.test.ts	APROBADO	30/11/2026 12:59	01/12/2026 15:05	fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33)
CP-H33-API-18	Emisión en tiempo real de prevencion:actualizada, recurso:actualizado, patrulla:actualizada y mision:asignada vía Redis Pub/Sub	Tiempo Real / Socket.io	Servicio / Redis	Alta	Redis Pub/Sub activo (REDIS_URL=redis://localhost:6001) y suscripción a sgrai:socket-events	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos con JWT ENCARGADO	Publicación en sgrai:socket-events de mision:asignada, prevencion:actualizada, recurso:actualizado (camelCase) y patrulla:actualizada	Los 4 tipos de eventos capturados en vivo en sgrai:socket-events en las salas esperadas con payload camelCase válido	APROBADO	30/11/2026 12:59	01/12/2026 15:04	fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33)
CP-H33-API-19	Compatibilidad de aceptación móvil de misión preventiva (POST /api/misiones/{id}/aceptar) con patrulla en estado EN_PREVENCION	Integración / Ciclo de Vida	Misiones / Endpoint	Alta	Misión preventiva DESPACHADA asignada a patrulla e2100000-...-0002 en estado EN_PREVENCION	POST /api/misiones/{misionId}/aceptar con JWT del líder b2100000-0000-4000-8000-000000000006	HTTP 200 OK transicionando misión a EN_CURSO, conservando patrulla.estado = "EN_PREVENCION" y registrando hito MISION_ACEPTADA	HTTP 200 OK con mision.tipoMision: "PREVENCION", mision.estado: "EN_CURSO", patrulla.estado: "EN_PREVENCION" e hito MISION_ACEPTADA	APROBADO	30/11/2026 12:59	01/12/2026 15:04	fix(misiones,prevencion): permitir aceptar misiones preventivas, humanizar errores y desacoplar creacion de eventos
CP-H33-API-20	Registro de contratos OpenAPI 3.0 para GET /api/eventos-atp/prevencion/{id} (incluyendo 403 con misiones:terreno:verificar) y POST .../recursos	Contrato API / OpenAPI	Especificación OpenAPI	Alta	Servidor API activo y src/lib/openapi/index.ts actualizado	GET /openapi.json y npm test -- src/app/openapi.json/__tests__/route.test.ts	Operaciones GET (200/400/401/403/404/500) con descripción misiones:terreno:verificar y POST (200/400/401/403/404/409/500) + esquemas registrados	GET /openapi.json expone ambas operaciones, 403 actualizado con 'misiones:terreno:verificar' y esquemas completos; test OpenAPI aprobado	APROBADO	30/11/2026 12:56	01/12/2026 15:03	fix(eventos-atp,misiones,socket): resolver observaciones QA de inventario, locks, notificaciones y contrato OpenAPI (HU-33)
CP-H33-API-21	Documentación técnica de endpoints preventivos, diagrama de secuencia, reglas §3.6 y Migración 060 en docs/api y docs/database	Documentación	Documentación Técnica	Media	Archivos docs/api/eventos-atp.md y docs/database/README.md	Revisión de secciones HU-33 en docs/api/eventos-atp.md y tablas evento_prevencion / evento_prevencion_recurso en docs/database/README.md	Diagrama de secuencia Mermaid, reglas §3.4 y §3.6, eventos WebSocket, tabla de errores y columna mision_id documentados	Documentación verificada en docs/api/eventos-atp.md y docs/database/README.md tras merge con develop	APROBADO	30/11/2026 12:43	01/12/2026 15:01	docs(api): documentar endpoints de detalle y asignacion preventiva y migracion 060 en diccionario de datos (HU-33)
CP-H33-API-22	Ejecución completa de la suite de regresión HU-33 y suite global en Vitest	Automatización	Unit / Service / Route / Migration	Alta	Entorno Vitest 3.2.7 configurado en sgrai-api	npm test (suite dirigida de 10 archivos y suite global de 124 archivos)	106/106 pruebas directas aprobadas y 1275/1275 en suite global sin fallos	106/106 tests directos (10 archivos, 1.28s) y 1275/1275 tests globales (124 archivos, 7.68s) aprobados	APROBADO	30/11/2026 12:49	01/12/2026 15:38	merge: sincronizar origin/develop y armonizar socket y esquema de misiones (HU-33)
CP-H33-API-23	Compilación limpia de producción Next.js, chequeo estricto de tipos TypeScript y análisis estático ESLint	Compilación / Calidad Estática	Build / TSC / Lint	Alta	Rama sincronizada con origin/develop y pruebas de regresión aplicadas	npm run build && npx tsc --noEmit && npm run lint	Código compilado sin errores de tipado ni reglas de lint en todas las rutas API	npm run build (53 rutas), npx tsc --noEmit (exit 0) y npm run lint (exit 0) aprobados sin errores	APROBADO	01/12/2026 15:06	01/12/2026 15:38	merge: sincronizar origin/develop y armonizar socket y esquema de misiones (HU-33)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables del Re-Test

### 5.1 Verificación de Migraciones Kysely, Compilación, Tipado, Lint y Vitest

#### 5.1.1 Migraciones Kysely (`060_`, `074_` y `081_`) y Auditoría Git contra `origin/develop`
```bash
git rev-list --left-right --count origin/develop...HEAD
git merge-tree --write-tree origin/develop HEAD && echo "MERGE_TREE_EXIT=$?"
npm run db:migrate
```

**Salida de Consola:**
```text
0	16
24caf941ac50715415586a9eb719e87eddafdc85
MERGE_TREE_EXIT=0

Ejecutando migraciones Kysely de base de datos...
Todas las migraciones se completaron correctamente.
```

#### 5.1.2 Compilación Next.js, TypeScript, ESLint y Suite de Regresión Vitest
```bash
npm run build
npx tsc --noEmit
npm run lint
npm test -- \
  src/app/api/eventos-atp/prevencion/[id]/recursos/__tests__/route.test.ts \
  src/app/api/eventos-atp/prevencion/[id]/__tests__/route.test.ts \
  src/app/api/eventos-atp/prevencion/__tests__/route.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.test.ts \
  src/lib/db/migrations/__tests__/060_evento_prevencion_recurso_mision_id.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  src/modules/misiones/__tests__/mision-aceptar.repository.test.ts \
  src/modules/misiones/__tests__/mision.service.test.ts
npm test
```

**Salida de Consola:**
```text
▲ Next.js 16.3.4 (Turbopack)
✓ Compiled successfully in 315ms
✓ Finished TypeScript in 1942ms (53 rutas generadas: 1 estática /_not-found + 52 dinámicas + Proxy)
npx tsc --noEmit -> exit code 0
npm run lint     -> exit code 0

Suite dirigida HU-33, Socket y Misiones:
 ✓ src/lib/socket/__tests__/socket-rooms.test.ts (4 tests) 10ms
 ✓ src/lib/db/migrations/__tests__/060_evento_prevencion_recurso_mision_id.test.ts (2 tests) 5ms
 ✓ src/modules/misiones/__tests__/mision-aceptar.repository.test.ts (8 tests) 15ms
 ✓ src/modules/misiones/__tests__/mision.service.test.ts (8 tests) 10ms
 ✓ src/modules/eventos-atp/__tests__/evento-prevencion.test.ts (19 tests) 27ms
 ✓ src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts (23 tests) 29ms
 ✓ src/app/api/eventos-atp/prevencion/[id]/recursos/__tests__/route.test.ts (9 tests) 30ms
 ✓ src/app/api/eventos-atp/prevencion/[id]/__tests__/route.test.ts (17 tests) 40ms
 ✓ src/app/api/eventos-atp/prevencion/__tests__/route.test.ts (15 tests) 44ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 176ms

 Test Files  10 passed (10)
      Tests  106 passed (106)
   Duration  1.28s

Suite global:
 Test Files  124 passed (124)
      Tests  1275 passed (1275)
   Duration  7.68s
```

---

### 5.2 Evidencias en Vivo del Re-Test (`BUG-H33-API-01` a `04` y `06`)

#### 5.2.1 Re-Test de Inventario §3.6 (`BUG-H33-API-01`)
```bash
# 1. Activo individual con cantidad_inventario = 0
curl -sS -i -X POST "http://localhost:3099/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000005/recursos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{"patrullaId":"f1000000-0000-4000-8000-000000000010","recursos":[{"recursoId":"aaaaaaaa-0000-4000-8000-000000000001","cantidad":1}]}'

# 2. Insumo a granel en estado NO_DISPONIBLE
curl -sS -i -X POST "http://localhost:3099/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000005/recursos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{"patrullaId":"f1000000-0000-4000-8000-000000000010","recursos":[{"recursoId":"aaaaaaaa-0000-4000-8000-000000000002","cantidad":5}]}'

# 3. Creación preventiva con activo individual EN_MANTENCION y con cantidad = 2
curl -sS -i -X POST "http://localhost:3099/api/eventos-atp/prevencion" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{"nombre":"QA ReTest Mantencion","descripcion":"Validar §3.6 en creacion","prioridad":"ALTA","delegacionId":"30000000-0000-4000-8000-000000000002","latitud":-39.84,"longitud":-73.23,"patrullaId":"f1000000-0000-4000-8000-000000000010","recursos":[{"recursoId":"aaaaaaaa-0000-4000-8000-000000000003","cantidad":1}]}'
```

**Respuestas Obtenidas en Re-Test:**
```json
// 1. HTTP 409 Conflict
{"message":"El activo individual \"QA Motobomba Stock Cero\" no cuenta con stock disponible en inventario."}

// 2. HTTP 409 Conflict
{"message":"El recurso \"QA Sacos Bloqueados No Disponibles\" no se encuentra disponible."}

// 3. HTTP 409 Conflict (EN_MANTENCION) / HTTP 400 Bad Request (cantidad: 2)
{"message":"El activo individual \"QA Generador en Mantencion\" se encuentra en mantención y no puede ser asignado."}
{"message":"El activo individual o vehículo \"Camioneta Cuadrilla EST Norte Alfa (Patente: EST-N1)\" solo admite una cantidad asignada de 1 unidad."}
```

#### 5.2.2 Re-Test de Concurrencia de Correlativos (`BUG-H33-API-02`)
```text
# 3 POST .../recursos simultáneos (Promise.all):
1) HTTP 200 -> mision.codigo: "MIS-2026-9104"
2) HTTP 200 -> mision.codigo: "MIS-2026-9105"
3) HTTP 200 -> mision.codigo: "MIS-2026-9106"

# 2 POST /api/eventos-atp/prevencion simultáneos (Promise.all):
1) HTTP 201 -> evento.codigo: "PREV-2026-9006" | mision.codigo: "MIS-2026-9107"
2) HTTP 201 -> evento.codigo: "PREV-2026-9007" | mision.codigo: "MIS-2026-9108"
```

#### 5.2.3 Re-Test de Flujo Completo, Redis Pub/Sub y Dotación `patrulla_personal` (`BUG-H33-API-03`, `04`, `06` y `CP-H33-API-01`..`04`, `18`, `19`)
```bash
docker exec grupo1_redis redis-cli SUBSCRIBE sgrai:socket-events

curl -sS -X POST "http://localhost:3099/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{
    "patrullaId": "e2100000-0000-4000-8000-000000000002",
    "recursos": [
      { "recursoId": "74000000-0000-4000-8000-000000000004", "cantidad": 20 },
      { "recursoId": "e1e10000-0000-4000-8000-000000000001", "cantidad": 1 }
    ]
  }'
```

**Evidencia en Redis Pub/Sub y PostgreSQL:**
```text
# Redis sgrai:socket-events:
1) mision:asignada        -> salas: encargado, sala:encargados, supervisor, mapa, patrulla:e2100000-0000-4000-8000-000000000002
   {"notificacionId":"0c00dd21-e806-4e9a-a708-499908d0d051","misionId":"db18f1c8-0787-4875-a672-a6b06ad6428c","codigo":"MIS-2026-9104","tipoMision":"PREVENCION","patrullaId":"e2100000-0000-4000-8000-000000000002","incidenteId":null,"direccion":"Ruta T-350 km 6","prioridad":"CRITICA"}
2) prevencion:actualizada -> salas: sala:encargados, encargado, mapa, patrulla:e2100000-..., sala:patrulla:e2100000-...
3) recurso:actualizado    -> salas: encargado, sala:encargados, supervisor, mapa
   {"id":"74000000-0000-4000-8000-000000000004","recursoId":"74000000-0000-4000-8000-000000000004","nombre":"Sacos Fluviales de Arena (H74)","esIndividual":false,"estado":"DISPONIBLE","cantidadInventario":1000,"cantidadEnUso":20,"cantidadDisponible":980,"cantidadMinima":100,"actualizadoEn":"2026-12-01T18:04:19.509Z"}
4) patrulla:actualizada   -> salas: encargado, sala:encargados, supervisor, mapa, patrulla:e2100000-...

# PostgreSQL patrulla_verificadora + usuario + personal:
patrulla_verificadora.estado = 'EN_PREVENCION' | actualizado_en = 2026-12-01 18:04:19.542+00
patrullero3.h21@valdivia.cl -> estado_operativo = 'en_mision' | disponible_terreno = f
patrullero4.h21@valdivia.cl -> estado_operativo = 'en_mision' | disponible_terreno = f

# Consultas posteriores verificadas en vivo:
GET  /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002 (JWT PATRULLA_VERIFICADORA) -> HTTP 200 OK
GET  /api/misiones/db18f1c8-0787-4875-a672-a6b06ad6428c               (JWT ENCARGADO)             -> HTTP 200 OK (eventoPrevencionId y patrulla.recursos)
POST /api/misiones/db18f1c8-0787-4875-a672-a6b06ad6428c/aceptar       (JWT PATRULLA_VERIFICADORA) -> HTTP 200 OK (estado: EN_CURSO, patrulla: EN_PREVENCION)
```

### 5.3 Smoke Test Post-Merge con `origin/develop` (`BUG-H33-API-05` y Regresión Cruzada HU-33 / HU-68)

Tras resolver los conflictos con `origin/develop`, se verificó nuevamente el flujo completo en vivo contra `http://localhost:3099`, PostgreSQL 16 + PostGIS y Redis 7 (`sgrai:socket-events`):

```text
# Contrato OpenAPI 3.0 post-merge:
GET /openapi.json -> paths["/api/eventos-atp/prevencion/{id}/recursos"].post === true
                  -> paths["/api/misiones/{id}/cerrar"].post === true

# Despacho preventivo integrado y consulta de misión:
POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos -> HTTP 200 OK
     mision.id = "723020a1-572c-4028-afe8-bda36c77d4c5" | mision.codigo = "MIS-2026-9104"
     patrulla.estado = "EN_PREVENCION" | evento.estado = "EN_CURSO"

GET /api/misiones/723020a1-572c-4028-afe8-bda36c77d4c5 -> HTTP 200 OK (eventoPrevencionId y patrulla.recursos poblados)

# Salas emitidas en Redis Pub/Sub (sgrai:socket-events):
1) mision:asignada        -> ["encargado","sala:encargados","supervisor","mapa","patrulla:e2100000-0000-4000-8000-000000000002"]
2) prevencion:actualizada -> ["sala:encargados","encargado","mapa","patrulla:e2100000-0000-4000-8000-000000000002","sala:patrulla:e2100000-0000-4000-8000-000000000002"]
3) recurso:actualizado    -> ["encargado","sala:encargados","supervisor","mapa"]
4) patrulla:actualizada   -> ["encargado","sala:encargados","supervisor","mapa","patrulla:e2100000-0000-4000-8000-000000000002"]
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos de Prueba Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** Dentro de la vista de detalle de un evento de prevención (`evento_prevencion`), el sistema debe proveer una sección para asignar patrullas y recursos del inventario. | `CP-H33-API-04`, `CP-H33-API-09`, `CP-H33-API-20` *(UI en `sgrai-web`)* | 🟢 **CUMPLIDO (API)** | `GET /api/eventos-atp/prevencion/{id}` entrega punto crítico PostGIS, misiones y `recursosAsignados`, habilitando también el permiso `misiones:terreno:verificar`. |
| **CA-2:** Permite seleccionar una patrulla disponible; al confirmar, se crea una misión con `tipo_mision = 'PREVENCION'` vinculada a `evento_prevencion_id` y a la patrulla, transicionando su estado a `EN_PREVENCION`. | `CP-H33-API-01`, `CP-H33-API-02`, `CP-H33-API-06`, `CP-H33-API-15`, `CP-H33-API-19`, `BUG-H33-API-02`, `BUG-H33-API-03`, `BUG-H33-API-06` | 🟢 **CUMPLIDO** | `pg_advisory_xact_lock`, emisión de `mision:asignada`, guarda `DISPONIBLE` + `actualizado_en` y transición de toda la dotación `patrulla_personal` verificados en Re-Test. |
| **CA-3:** Permite seleccionar insumos del inventario (ej. sacos de arena, motobombas) especificando la cantidad asignada. | `CP-H33-API-01`, `CP-H33-API-11`, `CP-H33-API-12`, `CP-H33-API-13` | 🟢 **CUMPLIDO** | Validación Zod de `recursos[]` con `recursoId` UUID, `cantidad >= 1` y consolidación por `recursoId`. |
| **CA-4:** Aplica la regla de negocio §3.6 de inventario: bloqueo `SELECT FOR UPDATE` sobre la tabla `recurso`, validando disponibilidad efectiva (`cantidad_inventario - cantidad_en_uso >= cantidad_solicitada`) para insumos a granel y prohibiendo individuales en mantenimiento. | `CP-H33-API-05`, `CP-H33-API-12`, `CP-H33-API-16`, `CP-H33-API-17`, `BUG-H33-API-01` | 🟢 **CUMPLIDO** | `validarDisponibilidadRecursosPrevencion` exige `disponible >= 1` en individuales, bloquea `EN_MANTENCION` y `NO_DISPONIBLE` y unifica la regla §3.6 con `POST /api/eventos-atp/prevencion`. |
| **CA-5:** La asignación de materiales se persiste en la tabla `evento_prevencion_recurso` y actualiza atómicamente `cantidad_en_uso` en la tabla `recurso`. | `CP-H33-API-03`, `CP-H33-API-05`, `BUG-H33-API-05` | 🟢 **CUMPLIDO** | Persistencia atómica con `mision_id` y actualización de `cantidad_en_uso` verificadas en vivo; rama sincronizada con `origin/develop` (`0` detrás, `MERGE_TREE_EXIT=0`) y migraciones `060_`, `074_` y `081_` limpias. |
| **CA-6:** Se debe emitir en tiempo real los eventos WebSocket `prevencion:actualizada` y `recurso:actualizado`. | `CP-H33-API-18`, `BUG-H33-API-03`, `BUG-H33-API-04`, `BUG-H33-API-05` | 🟢 **CUMPLIDO** | Emisión `camelCase`, `mision:asignada`, eliminación de broadcast global y armonización de salas en `src/lib/socket/index.ts` y `socket-rooms.test.ts` verificadas tras merge con `origin/develop`. |
| **CA-7:** El endpoint debe requerir el permiso RBAC `misiones:asignar`. | `CP-H33-API-07`, `CP-H33-API-08`, `CP-H33-API-20` | 🟢 **CUMPLIDO** | `POST /api/eventos-atp/prevencion/[id]/recursos` valida estrictamente `PERMISO_ASIGNAR_MISION` (`misiones:asignar`), retornando `401` sin token y `403` sin permiso. |

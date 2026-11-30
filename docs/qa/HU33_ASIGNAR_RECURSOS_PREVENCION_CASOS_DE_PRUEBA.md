# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-33 — Asignación de Patrullas y Recursos Logísticos a Eventos de Prevención Comunal (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP / Prevención Comunal y Misiones (`sgrai-api` — `POST /api/eventos-atp/prevencion/[id]/recursos`, `GET /api/eventos-atp/prevencion/[id]`).  
> **Historia de Usuario:** HU-33 — *"Como Encargado Quiero asignar patrullas y recursos logísticos a eventos programados de prevención comunal. Para desplegar personal y materiales en puntos críticos para la ejecución de obras preventivas y mitigación antes de la ocurrencia de emergencias."*  
> **Desarrollador Asignado:** zetastormy  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/h33-asignar-recursos-prevencion`  
> **Commits Evaluados en la Rama:**  
> * `feat(db): agregar migracion 060 y tipo mision_id en evento_prevencion_recurso (HU-33)`  
> * `feat(socket): emitir prevencion:actualizada y recurso:actualizado a salas encargado y mapa (HU-33)`  
> * `feat(eventos-atp): definir esquemas zod y contratos openapi para detalle y asignacion preventiva (HU-33)`  
> * `feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)`  
> * `test(eventos-atp): agregar pruebas unitarias de migracion 060, servicio, rutas y openapi para asignacion preventiva (HU-33)`  
> * `docs(api): documentar endpoints de detalle y asignacion preventiva y migracion 060 en diccionario de datos (HU-33)`  
> * `fix(misiones,prevencion): permitir aceptar misiones preventivas, humanizar errores y desacoplar creacion de eventos`  
> * `test(misiones,prevencion): actualizar pruebas de aceptacion preventiva y creacion/edicion de eventos`  
>  
> **Fecha de Auditoría Inicial:** 30/11/2026 13:00.  
> **Fecha de Re-Test:** *(Pendiente de subsanación de observaciones)*.  
> **Estado de Certificación:** 🔴 **RECHAZADO EN CODE REVIEW (`CHANGES REQUESTED`) — 6 Defectos Abiertos (1 Crítico, 4 Altos, 1 Medio)**.

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se ejecutó la auditoría técnica integral sobre la rama `feature/h33-asignar-recursos-prevencion` mediante inspección estática de código fuente, verificación de integridad referencial y bloqueos pesimistas contra PostgreSQL 16 + PostGIS, pruebas HTTP/REST en vivo (`POST /api/eventos-atp/prevencion/[id]/recursos`, `GET /api/eventos-atp/prevencion/[id]`, `POST /api/eventos-atp/prevencion` y `POST /api/misiones/[id]/aceptar`), pruebas de concurrencia real simultánea, captura en vivo de publicaciones Redis Pub/Sub (`sgrai:socket-events`), validación del contrato OpenAPI 3.0 (`GET /openapi.json`), análisis estático ESLint (`npm run lint`), análisis de convergencia Git contra `develop` y ejecución de la suite completa de Vitest (`npm test`).

Si bien la arquitectura transaccional base (`SELECT ... FOR UPDATE` sobre `evento_prevencion`, `patrulla_verificadora` y `recurso`), el control RBAC (`misiones:asignar`), el registro de `mision` con `tipo_mision = 'PREVENCION'` sin incidente previo (§3.4), la persistencia en `evento_prevencion_recurso` con `mision_id` (Migración `060`), el contrato OpenAPI y la aceptación de misiones preventivas operan correctamente en el flujo nominal, se detectaron **6 defectos reales** (1 crítico, 4 altos y 1 medio) que impiden aprobar la integración hacia `develop`.

| Métrica de Calidad | Auditoría Inicial (30/11/2026) | Observaciones Técnicas |
|---|:---:|---|
| **Total de Casos de Prueba en Matriz** | **28** | 6 Defectos Abiertos (`BUG-H33-API-01` a `06`) + 22 Casos de Contrato, RBAC, Concurrencia, BD y Tiempo Real (`CP-H33-API-01` a `22`) |
| **Casos Aprobados (Pass)** | **22** | Flujo nominal, RBAC `misiones:asignar`, validaciones Zod, `FOR UPDATE` sobre stock/patrulla, OpenAPI y aceptación preventiva |
| **Defectos Abiertos / Fallidos (Failed)** | **6** | 1 Crítico (`BUG-H33-API-01`), 4 Altos (`BUG-H33-API-02` a `05`), 1 Medio (`BUG-H33-API-06`) |
| **Casos Bloqueados (Blocked)** | **0** | Sin bloqueos de infraestructura local (PostgreSQL 16 y Redis 7 activos) |
| **Tasa de Aprobación Global (% Pass)** | **78.6%** | Integración bloqueada hasta subsanar los 6 defectos y certificar Re-Test |
| **Suite Directa HU-33 y Misiones (Vitest)** | **75/75 tests pass** | 7 archivos (`recursos/route`, `[id]/route`, `asignar.service`, `evento-prevencion`, `060`, `openapi`, `mision-aceptar`) en `1.53s` |
| **Suite Global del Repositorio (`npm test`)** | **900/900 tests pass** | 76 archivos ejecutados en `7.28s` sobre la rama actual |
| **Análisis Estático ESLint (`npm run lint`)** | **0 errores** | Ejecución limpia en módulos modificados |
| **Sincronización Git / Migraciones con `develop`** | 🔴 **158 commits atrás** | 5 archivos en conflicto de fusión y colisión de prefijo `072_` (`072_evento_prevencion_edicion_auditoria.ts` vs `072_evento_atp_base.ts`) |

---

## 2. Registro Técnico de Defectos Detectados

### `BUG-H33-API-01`: Bypass de Regla §3.6 de Inventario Híbrido — Asignación de Activos Individuales con `cantidad_inventario = 0`, Sobrescritura de Insumos a Granel en `NO_DISPONIBLE` y Omisión de Validaciones §3.6 en `POST /api/eventos-atp/prevencion`
* **Severidad:** **CRÍTICA** (Corrupción de Inventario Físico, Violación Directa de la Regla de Negocio §3.6 y Criterio de Aceptación 4).
* **Estado Actual (30/11/2026):** 🔴 **`ABIERTO`** *(Pendiente — Rechazado en Code Review)*.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-prevencion.service.ts` (Líneas 583-620 en `asignarRecursosPrevencionService`, líneas 88-99 y 134-157 / 205-213 en `crearEventoPrevencionService`).
  * `src/app/api/eventos-atp/prevencion/route.ts` (Líneas 133-162 — sin mapeo de `BadRequestError` ni `RecursoNoDisponibleError`).
* **Descripción Técnica del Defecto:**
  1. En `asignarRecursosPrevencionService` (líneas 583-603), al validar un activo individual (`recurso.es_individual === true`), nunca se verifica que la disponibilidad efectiva (`cantidad_inventario - cantidad_en_uso`) sea al menos `1`. Si un activo individual tiene `cantidad_inventario = 0`, `cantidad_en_uso = 0` y `estado = 'DISPONIBLE'`, el servicio lo asigna con `HTTP 200 OK` y fija `cantidad_en_uso = 1` y `estado = 'ASIGNADO'`, generando stock efectivo negativo (`0 - 1 = -1`).
  2. En el bloque de insumos a granel (`es_individual === false`, líneas 604-619), se bloquea únicamente `recurso.estado === "EN_MANTENCION"`, omitiendo validar `recurso.estado === "NO_DISPONIBLE"`. Un insumo bloqueado administrativamente como `NO_DISPONIBLE` (con `cantidad_inventario = 50`, `cantidad_en_uso = 0`) es aceptado con `HTTP 200 OK` y `actualizarRecursoGranelUso` revierte su estado a `DISPONIBLE`.
  3. En `crearEventoPrevencionService` (`POST /api/eventos-atp/prevencion`, refactorizado en esta rama para usar `actualizarRecursoIndividualAsignado` / `actualizarRecursoGranelUso`), no se ejecuta ninguna validación §3.6 para activos individuales (`EN_MANTENCION`, `NO_DISPONIBLE`, `ASIGNADO`, `cantidad === 1`) ni bloqueo `FOR UPDATE` sobre la patrulla (`buscarPatrullaPorId` en vez de `buscarPatrullaParaBloqueo`). Al enviar un activo individual en estado `EN_MANTENCION` con `cantidad_inventario = 1` y `cantidad_en_uso = 0`, la petición responde `HTTP 201 Created` y sobrescribe `EN_MANTENCION` a `ASIGNADO`.
* **Evidencia Empírica Reproducida:**
  * `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000005/recursos` con `QA Motobomba Stock Cero` (`es_individual=true`, `cantidad_inventario=0`) y `QA Sacos Bloqueados No Disponibles` (`es_individual=false`, `estado='NO_DISPONIBLE'`, `cantidad_inventario=50`) devolvió `HTTP 200 OK`, persistiendo en PostgreSQL `cantidad_inventario=0, cantidad_en_uso=1, estado='ASIGNADO'` y `estado='DISPONIBLE', cantidad_en_uso=5`.
  * `POST /api/eventos-atp/prevencion` con `QA Generador en Mantencion` (`es_individual=true`, `estado='EN_MANTENCION'`, `cantidad_inventario=1`) devolvió `HTTP 201 Created` y actualizó el activo a `estado='ASIGNADO', cantidad_en_uso=1`.
* **Corrección Requerida:**
  * Validar `Math.max(0, Number(recurso.cantidad_inventario) - Number(recurso.cantidad_en_uso ?? 0)) < 1` en activos individuales lanzando `RecursoNoDisponibleError` (`409`).
  * Bloquear `recurso.estado === "NO_DISPONIBLE"` en insumos a granel lanzando `RecursoNoDisponibleError` (`409`).
  * Unificar la validación §3.6 y el bloqueo `buscarPatrullaParaBloqueo` entre `crearEventoPrevencionService` y `asignarRecursosPrevencionService`, mapeando `BadRequestError` (`400`) y `RecursoNoDisponibleError` (`409`) en `src/app/api/eventos-atp/prevencion/route.ts`.

---

### `BUG-H33-API-02`: Condición de Carrera en `generarSiguienteCodigoMision` Provoca `HTTP 500` por Violación de Unicidad `mision_codigo_key` (`23505`) ante Despachos Preventivos Concurrentes
* **Severidad:** **ALTA** (Fallo de Concurrencia en Producción y Degradación Operativa ante Múltiples Encargados Despachando Simultáneamente).
* **Estado Actual (30/11/2026):** 🔴 **`ABIERTO`** *(Pendiente — Rechazado en Code Review)*.
* **Archivo Afectado:** `src/modules/eventos-atp/evento-prevencion.repository.ts` (Líneas 160-196 — `generarSiguienteCodigoMision`, y análogamente líneas 122-158 — `generarSiguienteCodigoPrevencion`).
* **Descripción Técnica del Defecto:**
  `generarSiguienteCodigoMision(trx)` calcula el correlativo anual `MIS-YYYY-XXXX` leyendo `SELECT codigo FROM mision WHERE codigo LIKE 'MIS-2026-%'` sin adquirir ningún bloqueo de coordinación transaccional (`pg_advisory_xact_lock`) ni utilizar una secuencia PostgreSQL. Bajo el nivel de aislamiento `READ COMMITTED`, cuando dos o más peticiones `POST /api/eventos-atp/prevencion/[id]/recursos` ejecutan en paralelo sobre distintos eventos/patrullas/recursos, todas observan el mismo máximo correlativo e intentan insertar el mismo `codigo`, provocando que PostgreSQL aborte las transacciones concurrentes con error `23505` (`unique_violation`) sobre `mision_codigo_key`, retornando `HTTP 500 Internal Server Error`.
* **Evidencia Empírica Reproducida:**
  Al enviar 3 solicitudes simultáneas (`Promise.all`) a `POST /api/eventos-atp/prevencion/[id]/recursos` con 3 eventos, 3 patrullas y 3 recursos distintos, una de las solicitudes falló con `HTTP 500`:
  `code: '23505', detail: 'Key (codigo)=(MIS-2026-9105) already exists.', constraint: 'mision_codigo_key'`.
* **Corrección Requerida:**
  Serializar la generación de correlativos dentro de la transacción mediante `await sql\`SELECT pg_advisory_xact_lock(hashtext('mision_codigo_' || ${anio}))\`.execute(trx);` antes del cálculo del máximo (y replicar la misma protección en `generarSiguienteCodigoPrevencion`), o migrar a una secuencia PostgreSQL dedicada.

---

### `BUG-H33-API-03`: Omisión de Emisión WebSocket `mision:asignada` y Registro Huérfano en `notificaciones_mision` (`PENDIENTE_ENVIO`) al Despachar Patrulla Preventiva
* **Severidad:** **ALTA** (Ruptura de Integración en Tiempo Real con la PWA de Terreno `sgrai-pwa` / HU-35 y Trazabilidad Incompleta de Notificaciones).
* **Estado Actual (30/11/2026):** 🔴 **`ABIERTO`** *(Pendiente — Rechazado en Code Review)*.
* **Archivo Afectado:** `src/modules/eventos-atp/evento-prevencion.service.ts` (Líneas 681, 725-742 en `asignarRecursosPrevencionService` y líneas 220, 280-285 en `crearEventoPrevencionService`).
* **Descripción Técnica del Defecto:**
  El servicio crea la notificación inicial en base de datos invocando `await crearNotificacionMisionRepo(nuevaMision.id, patrulla.id, trx)` (descartando su retorno), pero tras confirmar la transacción **no invoca `notificarMisionAsignada(...)`** ni ejecuta la verificación de conectividad en sala (`tieneConexionEnSala(\`patrulla:\${patrulla.id}\`)`) ni actualiza el estado de entrega mediante `marcarNotificacionEnviadaRepo` / `notificarTrazabilidadActualizada` (flujo estándar implementado en `asignarPatrullaVerificacionService` en `src/modules/misiones/mision.service.ts:377-418`). En consecuencia, la patrulla en terreno no recibe el evento `mision:asignada` en tiempo real y el registro en `notificaciones_mision` queda estancado en `PENDIENTE_ENVIO` con `intentos_envio = 0`.
* **Evidencia Empírica Reproducida:**
  Tras ejecutar `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos` (`HTTP 200 OK`), la tabla `notificaciones_mision` registró `estado = 'PENDIENTE_ENVIO'`, `intentos_envio = 0`, y el canal Redis `sgrai:socket-events` recibió únicamente `prevencion:actualizada`, `recurso:actualizado` y `patrulla:actualizada`, sin ninguna publicación de `mision:asignada`.
* **Corrección Requerida:**
  Retornar el objeto de `crearNotificacionMisionRepo` desde la transacción, comprobar `tieneConexionEnSala(\`patrulla:\${patrulla.id}\`)` para marcar `ENVIADA` vía `marcarNotificacionEnviadaRepo`, y emitir `notificarMisionAsignada` (más `notificarTrazabilidadActualizada` si corresponde) hacia `patrulla:{id}` y Centro de Mando.

---

### `BUG-H33-API-04`: Inconsistencia de Contrato en Payload WebSocket `recurso:actualizado` (Columnas SQL `snake_case`) y Broadcast Global Duplicado en `src/lib/socket/index.ts`
* **Severidad:** **ALTA** (Desincronización de Clientes WebSocket en `sgrai-web`, Duplicación de Eventos y Fuga de Información a Salas No Autorizadas).
* **Estado Actual (30/11/2026):** 🔴 **`ABIERTO`** *(Pendiente — Rechazado en Code Review)*.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-prevencion.service.ts` (Líneas 667 y 733-735).
  * `src/lib/socket/index.ts` (Línea 269 en `emitirRecursoActualizado` y línea 573 en `emitirEventoPrevencionActualizado`).
* **Descripción Técnica del Defecto:**
  1. En `asignarRecursosPrevencionService`, se inserta directamente el resultado crudo de Kysely en `recursosParaSocket`, emitiendo el evento `recurso:actualizado` con claves `snake_case` de PostgreSQL (`es_individual`, `cantidad_inventario`, `cantidad_en_uso`, `cantidad_minima`) y sin los campos `cantidadDisponible` ni `actualizadoEn`. Esto rompe el contrato `camelCase` estándar utilizado en el resto de `sgrai-api` (`recurso.service.ts:343-378`, `patrulla.service.ts:676-681` y `recuperacion.service.ts`).
  2. En `src/lib/socket/index.ts`, tanto `emitirRecursoActualizado` (línea 269) como `emitirEventoPrevencionActualizado` (línea 573) ejecutan `(ioInstance as any).emit(...)` tras iterar `for (const room of rooms)`. En despliegues con servidor Socket.io en memoria, esto duplica las notificaciones a clientes suscritos a las salas y difunde eventos operativos de inventario y prevención a todos los sockets conectados (incluidos roles sin permiso), introduciendo además asimetría respecto a la ruta Redis Pub/Sub.
* **Evidencia Empírica Reproducida:**
  Captura en vivo del canal Redis `sgrai:socket-events`:
  `{"room":"encargado","event":"recurso:actualizado","payload":{"id":"74000000-0000-4000-8000-000000000004","nombre":"Sacos Fluviales de Arena (H74)","es_individual":false,"estado":"DISPONIBLE","cantidad_inventario":1000,"cantidad_en_uso":25,"cantidad_minima":100}}`.
* **Corrección Requerida:**
  Construir el payload de `recursosParaSocket` con estructura `camelCase` homologada (`id`, `recursoId`, `nombre`, `esIndividual`, `estado`, `cantidadInventario`, `cantidadEnUso`, `cantidadDisponible`, `cantidadMinima`, `actualizadoEn`) y eliminar las llamadas de broadcast global `(ioInstance as any).emit(...)` en `emitirRecursoActualizado` y `emitirEventoPrevencionActualizado`.

---

### `BUG-H33-API-05`: Desfase de 158 Commits con `develop`, 5 Conflictos de Fusión y Colisión de Prefijo en Migraciones Kysely (`072_` y Duplicación `035_`/`051_`)
* **Severidad:** **ALTA** (Bloqueo de Integración Continua, Conflictos de Merge hacia `develop` y Colisión en Esquema de Migraciones).
* **Estado Actual (30/11/2026):** 🔴 **`ABIERTO`** *(Pendiente — Rechazado en Code Review)*.
* **Archivos Afectados:**
  * `src/lib/db/migrations/072_evento_prevencion_edicion_auditoria.ts` (colisiona en prefijo `072_` con `072_evento_atp_base.ts` de `develop`).
  * `src/lib/db/migrations/035_permiso_misiones_terreno_verificar.ts` (duplica `051_permiso_misiones_terreno_verificar.ts` de `develop`).
  * Conflictos de contenido detectados al simular merge contra `develop`: `docs/api/eventos-atp.md`, `package.json`, `src/app/openapi.json/__tests__/route.test.ts`, `src/lib/socket/index.ts` y `src/modules/misiones/mision.service.ts`.
* **Evidencia Empírica Reproducida:**
  * `git rev-list --left-right --count develop...HEAD` → `158	12`.
  * `git merge-tree --write-tree --name-only develop HEAD` → `CONFLICTO (contenido)` en 5 archivos.
  * `git ls-tree -r --name-only develop -- src/lib/db/migrations/` confirma `051_permiso_misiones_terreno_verificar.ts`, `072_evento_atp_base.ts` y `073_permiso_reportes_crear_y_adjuntos.ts`.
* **Corrección Requerida:**
  Integrar `origin/develop` en `feature/h33-asignar-recursos-prevencion`, resolver los 5 conflictos preservando las funcionalidades integradas de `develop`, eliminar la migración duplicada `035_permiso_misiones_terreno_verificar.ts`, renumerar `072_evento_prevencion_edicion_auditoria.ts` a un correlativo libre posterior a la última migración de `develop` y validar `npm run db:migrate`, `npx tsc --noEmit`, `npm run lint` y `npm test`.

---

### `BUG-H33-API-06`: Omisión de `actualizado_en` y Condición de Estado en `actualizarEstadoPatrulla`, y Desactualización Operativa de Integrantes en `patrulla_personal`
* **Severidad:** **MEDIA** (Inconsistencia de Auditoría Temporal y Disponibilidad de Personal de Terreno en H11).
* **Estado Actual (30/11/2026):** 🔴 **`ABIERTO`** *(Pendiente — Rechazado en Code Review)*.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-prevencion.repository.ts` (Líneas 29-63 — `actualizarEstadoPatrulla` y `actualizarEstadoPersonalLider`).
  * `src/modules/eventos-atp/evento-prevencion.service.ts` (Líneas 671-674).
* **Descripción Técnica del Defecto:**
  1. `actualizarEstadoPatrulla` ejecuta `UPDATE patrulla_verificadora SET estado = nuevoEstado WHERE id = patrullaId` sin actualizar la columna `actualizado_en = new Date()` y sin condicionar la actualización atómica a `.where("estado", "=", "DISPONIBLE").returning("id")`.
  2. `actualizarEstadoPersonalLider` solo transiciona `usuario.estado_operativo = 'en_mision'` y `personal.disponible_terreno = false` para `patrulla.usuario_lider_id`, dejando a los demás funcionarios pertenecientes a la patrulla en `patrulla_personal` con estado `'disponible'` y `disponible_terreno = true` pese a estar desplegados en la misión preventiva.
* **Corrección Requerida:**
  Actualizar `actualizado_en: new Date()` con guarda `.where("estado", "=", "DISPONIBLE").returning("id")` en `actualizarEstadoPatrulla`, y extender la actualización de estado operativo a todos los integrantes registrados en `patrulla_personal` asociados a `patrulla.id`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H33-API-01` | Bypass de regla §3.6: asignación de activo individual con cantidad_inventario = 0, sobrescritura de insumo a granel NO_DISPONIBLE y omisión de validación EN_MANTENCION en POST /api/eventos-atp/prevencion | Regla de Negocio §3.6 / Integridad | Servicio / Endpoint | Crítica | Activo individual con `cantidad_inventario = 0`, granel en `NO_DISPONIBLE` y activo individual en `EN_MANTENCION` con `cantidad_inventario = 1` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000005/recursos` con `QA Motobomba Stock Cero` y `QA Sacos Bloqueados No Disponibles`; `POST /api/eventos-atp/prevencion` con `QA Generador en Mantencion` | Rechazo `HTTP 409 Conflict` en los 3 escenarios sin alterar `cantidad_en_uso` ni sobrescribir estados `NO_DISPONIBLE`/`EN_MANTENCION` | `POST .../recursos` responde `HTTP 200 OK` dejando `cantidad_inventario=0, cantidad_en_uso=1, estado='ASIGNADO'` y cambiando granel `NO_DISPONIBLE` a `DISPONIBLE`; `POST /prevencion` responde `HTTP 201 Created` cambiando `EN_MANTENCION` a `ASIGNADO` | ABIERTO | 30/11/2026 12:59 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H33-API-02` | Condición de carrera en generarSiguienteCodigoMision provocando HTTP 500 (23505 mision_codigo_key) ante despachos preventivos concurrentes | Concurrencia / Base de Datos | Repositorio / Transacción | Alta | 3 eventos preventivos activos, 3 patrullas `DISPONIBLE` y 3 recursos con stock suficiente | 3 peticiones simultáneas (`Promise.all`) a `POST /api/eventos-atp/prevencion/[id]/recursos` con JWT `ENCARGADO` | Las 3 peticiones finalizan con `HTTP 200 OK` asignando correlativos únicos consecutivos (`MIS-2026-XXXX`) | 1 de las 3 peticiones falla con `HTTP 500 Internal Server Error` por PostgreSQL `23505` (`Key (codigo)=(MIS-2026-9105) already exists`, constraint `mision_codigo_key`) | ABIERTO | 30/11/2026 13:00 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H33-API-03` | Omisión de emisión WebSocket mision:asignada y registro huérfano en notificaciones_mision (PENDIENTE_ENVIO) al despachar patrulla preventiva | Tiempo Real / Integración PWA | Servicio / Socket / BD | Alta | Evento `81000000-0000-4000-8000-000000000002`, patrulla `f1000000-0000-4000-8000-000000000020` `DISPONIBLE` y suscripción Redis `sgrai:socket-events` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos` con JWT `ENCARGADO` | Emisión de `mision:asignada` hacia `patrulla:{id}` y actualización de `notificaciones_mision` según conectividad de sala | `notificaciones_mision` queda en `PENDIENTE_ENVIO` (`intentos_envio: 0`) y Redis `sgrai:socket-events` no recibe ningún evento `mision:asignada` | ABIERTO | 30/11/2026 12:59 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H33-API-04` | Payload WebSocket recurso:actualizado emitido en columnas snake_case crudas de BD y broadcast global duplicado en emitirRecursoActualizado y emitirEventoPrevencionActualizado | Contrato Tiempo Real / Seguridad | Servicio / Socket.io | Alta | Suscripción Redis `sgrai:socket-events` e inspección de `src/lib/socket/index.ts` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos` con recurso granel e individual | Payload `recurso:actualizado` en `camelCase` (`esIndividual`, `cantidadInventario`, `cantidadEnUso`, `cantidadDisponible`, `actualizadoEn`) y emisión acotada a salas sin broadcast global | Redis recibe claves `snake_case` (`es_individual`, `cantidad_inventario`, `cantidad_en_uso`, `cantidad_minima`) sin `cantidadDisponible`; `src/lib/socket/index.ts:269,573` ejecuta `(ioInstance as any).emit(...)` global duplicado | ABIERTO | 30/11/2026 12:59 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H33-API-05` | Desfase de 158 commits con develop, 5 conflictos de fusión y colisión de migraciones Kysely (072_evento_prevencion_edicion_auditoria vs 072_evento_atp_base y 035_ vs 051_) | Integración / Control de Versiones | Git / Migraciones Kysely | Alta | Rama `feature/h33-asignar-recursos-prevencion` comparada contra `develop` | `git rev-list --left-right --count develop...HEAD` y `git merge-tree --write-tree --name-only develop HEAD` | Rama sincronizada con `develop`, 0 conflictos de fusión y prefijos de migración únicos sin duplicados | 158 commits detrás de `develop`, 5 archivos en conflicto de fusión (`docs/api/eventos-atp.md`, `package.json`, `openapi/route.test.ts`, `socket/index.ts`, `mision.service.ts`), colisión `072_` y duplicado `035_`/`051_` | ABIERTO | 30/11/2026 12:44 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H33-API-06` | Omisión de actualizado_en y guarda de estado en actualizarEstadoPatrulla y falta de actualización de integrantes en patrulla_personal | Integridad / Disponibilidad Personal | Repositorio / BD | Media | Patrulla `DISPONIBLE` con líder e integrantes en `patrulla_personal` | Inspección de `actualizarEstadoPatrulla` y `actualizarEstadoPersonalLider` en `evento-prevencion.repository.ts:29-63` | Actualización de `actualizado_en` con guarda `estado = 'DISPONIBLE'` y transición de todos los integrantes de `patrulla_personal` a `en_mision` | `actualizarEstadoPatrulla` omite `actualizado_en` y guarda de estado; solo se actualiza `usuario_lider_id` dejando a integrantes en `patrulla_personal` como disponibles | ABIERTO | 30/11/2026 12:55 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H33-API-01` | Asignación exitosa de patrulla verificadora y mezcla de insumo a granel + activo individual a evento PLANIFICADA (200 OK) | Funcional / Positiva | Integración / Endpoint | Crítica | Evento `81000000-0000-4000-8000-000000000002` `PLANIFICADA`, patrulla `f1000000-0000-4000-8000-000000000020` `DISPONIBLE`, recursos disponibles | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos` con JWT `ENCARGADO` y 25 sacos + 1 camioneta | HTTP 200 OK creando misión `PREVENCION` `DESPACHADA`, patrulla `EN_PREVENCION`, evento `EN_CURSO` e impacto atómico en inventario | HTTP 200 OK con `mision.tipoMision: "PREVENCION"`, `mision.estado: "DESPACHADA"`, `patrulla.estado: "EN_PREVENCION"`, `evento.estado: "EN_CURSO"`, `cantidadEnUso: 25` y `estadoRecurso: "ASIGNADO"` | APROBADO | 30/11/2026 12:59 | — | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-02` | Creación de misión táctica preventiva sin incidente previo (Regla §3.4) vinculada a evento_prevencion_id y patrulla_id | Regla de Negocio ICS §3.4 | Base de Datos / Repositorio | Crítica | Ejecución exitosa de `POST /api/eventos-atp/prevencion/{id}/recursos` | Consulta SQL sobre tabla `mision` para la misión `7c974ee5-46c4-41cb-b6b9-10b618b31481` | Registro en `mision` con `tipo_mision = 'PREVENCION'`, `estado = 'DESPACHADA'`, `incidente_id IS NULL`, `evento_prevencion_id` y `patrulla_id` válidos | Fila persistida con `tipo_mision = 'PREVENCION'`, `incidente_id = NULL`, `evento_prevencion_id = 81000000-...-0002`, `patrulla_id = f1000000-...-0020` e hito `DESPACHADA` en `mision_hito` | APROBADO | 30/11/2026 12:59 | — | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-03` | Persistencia en evento_prevencion_recurso con mision_id y actualización atómica de recurso.cantidad_en_uso | Integridad / Base de Datos | Repositorio / Migración 060 | Crítica | Migración `060_evento_prevencion_recurso_mision_id` aplicada y asignación ejecutada | Consulta SQL sobre `evento_prevencion_recurso` y `recurso` tras `POST .../recursos` | Inserción en `evento_prevencion_recurso` con `mision_id` no nulo y aumento atómico de `recurso.cantidad_en_uso` | 2 filas insertadas en `evento_prevencion_recurso` con `mision_id` correcto; `recurso.cantidad_en_uso` actualizado a `25` (granel) y `1` / `ASIGNADO` (individual) | APROBADO | 30/11/2026 12:59 | — | feat(db): agregar migracion 060 y tipo mision_id en evento_prevencion_recurso (HU-33) |
| `CP-H33-API-04` | Consulta integral de detalle del evento de prevención en GET /api/eventos-atp/prevencion/{id} con punto crítico PostGIS, misiones y recursosAsignados | Funcional / Positiva | Integración / Endpoint | Alta | Evento `81000000-0000-4000-8000-000000000002` con misión preventiva y recursos asignados | `GET /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002` con JWT `ENCARGADO` y `SUPERVISOR` | HTTP 200 OK retornando `ubicacionGeoJson`, `puntoCritico`, `delegacion`, arreglo `misiones` y `recursosAsignados` con `misionId` y `esIndividual` | HTTP 200 OK exponiendo `misiones` (con patrulla `EN_PREVENCION`) y `recursosAsignados` trazados por `misionId` tanto para `ENCARGADO` como `SUPERVISOR` | APROBADO | 30/11/2026 12:59 | — | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-05` | Bloqueo pesimista SELECT FOR UPDATE sobre stock concurrente de un mismo insumo a granel (prevención de sobregiro §3.6) | Concurrencia / Regla §3.6 | Base de Datos / Endpoint | Crítica | Insumo a granel `QA Sacos Stock Justo` con `cantidad_inventario = 10, cantidad_en_uso = 0, cantidad_minima = 2` y 2 patrullas disponibles | 2 peticiones simultáneas (`Promise.all`) solicitando `cantidad: 8` cada una con patrullas distintas | 1 petición retorna `HTTP 200 OK` (pasando recurso a `BAJO_STOCK`, `cantidadEnUso = 8`) y la segunda es serializada y rechazada con `HTTP 409 Conflict` (`Disponible: 2`) | Petición 1: `HTTP 200 OK` (`cantidadEnUso: 8`, `estadoRecurso: "BAJO_STOCK"`); Petición 2: `HTTP 409 Conflict` (`Solicitado: 8, Disponible: 2`) | APROBADO | 30/11/2026 13:00 | — | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-06` | Bloqueo pesimista SELECT FOR UPDATE sobre la misma patrulla verificadora en despachos simultáneos | Concurrencia / ICS | Base de Datos / Endpoint | Crítica | Patrulla `f1000000-0000-4000-8000-000000000050` en estado `DISPONIBLE` | 2 peticiones simultáneas a `POST .../recursos` apuntando a la misma `patrullaId` | Exactamente 1 petición retorna `HTTP 200 OK` y la segunda retorna `HTTP 409 Conflict` indicando estado actual `EN_PREVENCION` | Petición 1: `HTTP 200 OK`; Petición 2: `HTTP 409 Conflict` (`no está disponible para asignación (estado actual: EN_PREVENCION)`) | APROBADO | 30/11/2026 12:59 | — | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-07` | Rechazo por ausencia de credenciales de autenticación en POST /api/eventos-atp/prevencion/{id}/recursos (401 Unauthorized) | Seguridad / Autenticación | Route Handler | Crítica | Solicitud sin cabecera `Authorization` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos` sin token Bearer | HTTP 401 Unauthorized exigiendo cabecera `Authorization: Bearer <token>` | HTTP 401 Unauthorized: `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}` | APROBADO | 30/11/2026 12:58 | — | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-08` | Rechazo RBAC para usuario autenticado sin permiso misiones:asignar en POST .../recursos (403 Forbidden) | Seguridad / RBAC | Route Handler / Auth | Crítica | Usuario `SUPERVISOR` (`00000000-0000-4000-8000-000000000010`) sin permiso `misiones:asignar` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos` con JWT `SUPERVISOR` | HTTP 403 Forbidden indicando requerimiento del permiso `misiones:asignar` | HTTP 403 Forbidden: `{"message":"Acceso denegado. Se requiere el permiso 'misiones:asignar' para asignar patrullas y recursos a eventos de prevención."}` | APROBADO | 30/11/2026 12:58 | — | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-09` | Rechazo RBAC para usuario CALL_CENTER sin permisos de lectura de prevención o misiones en GET /api/eventos-atp/prevencion/{id} (403 Forbidden) | Seguridad / RBAC | Route Handler / Auth | Alta | Usuario `CALL_CENTER` (`c1111111-1111-4111-8111-111111111111`) | `GET /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002` con JWT `CALL_CENTER` | HTTP 403 Forbidden rechazando lectura de detalle preventivo | HTTP 403 Forbidden indicando permisos requeridos (`prevencion:eventos:leer`, `prevencion:eventos:crear`, `misiones:leer` o `misiones:asignar`) | APROBADO | 30/11/2026 12:58 | — | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-10` | Rechazo por parámetro de ruta id con formato UUID inválido (400 Bad Request) | Validación / Contrato | Route Handler / Zod | Media | Usuario `ENCARGADO` autenticado y parámetro `no-es-uuid` | `POST /api/eventos-atp/prevencion/no-es-uuid/recursos` con JWT `ENCARGADO` | HTTP 400 Bad Request detallando error en campo `id` | HTTP 400 Bad Request: `{"message":"Identificador de evento de prevención inválido.","errors":[{"campo":"id","mensaje":"El identificador del evento de prevención debe ser un UUID válido"}]}` | APROBADO | 30/11/2026 12:58 | — | feat(eventos-atp): definir esquemas zod y contratos openapi para detalle y asignacion preventiva (HU-33) |
| `CP-H33-API-11` | Rechazo por cuerpo JSON malformado o arreglo recursos vacío (400 Bad Request) | Validación / Robustez | Route Handler / Zod | Media | Usuario `ENCARGADO` autenticado | `POST .../recursos` con `-d "{malformed"` y con `{"patrullaId":"...","recursos":[]}` | HTTP 400 Bad Request en ambos casos | HTTP 400 Bad Request (`El cuerpo de la solicitud debe ser un JSON válido.` y `Debe asignar al menos un recurso al evento de prevención`) | APROBADO | 30/11/2026 12:58 | — | feat(eventos-atp): definir esquemas zod y contratos openapi para detalle y asignacion preventiva (HU-33) |
| `CP-H33-API-12` | Rechazo por solicitar cantidad mayor a 1 para activo individual (400 Bad Request) | Regla de Negocio §3.6 | Servicio / Endpoint | Alta | Activo individual `e1e10000-0000-4000-8000-000000000001` en estado `DISPONIBLE` | `POST .../recursos` con `{"patrullaId":"f1000000-...-0020","recursos":[{"recursoId":"e1e10000-...-0001","cantidad":2}]}` | HTTP 400 Bad Request impidiendo asignar más de 1 unidad a un activo individual | HTTP 400 Bad Request: `{"message":"El activo individual o vehículo \"Camioneta Cuadrilla EST Norte Alfa (Patente: EST-N1)\" solo admite una cantidad asignada de 1 unidad."}` | APROBADO | 30/11/2026 12:58 | — | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-13` | Rechazo por evento de prevención, patrulla verificadora o recurso inexistente en base de datos (404 Not Found) | Funcional / Negativa | Repositorio / Endpoint | Alta | UUID `99999999-9999-4999-8999-999999999999` inexistente en cada entidad | 3 peticiones `POST .../recursos` variando ID inexistente de evento, patrulla y recurso | HTTP 404 Not Found en los 3 escenarios sin modificar inventario ni patrullas | HTTP 404 Not Found en los 3 casos con mensajes específicos por entidad faltante | APROBADO | 30/11/2026 12:58 | — | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-14` | Rechazo de asignación sobre eventos de prevención cerrados en estado COMPLETADA o CANCELADA (409 Conflict) | Regla de Negocio ICS | Servicio / Endpoint | Alta | Eventos `81000000-...-0003` (`COMPLETADA`) y `81000000-...-0004` (`CANCELADA`) | `POST .../recursos` sobre ambos eventos con patrulla y recurso disponibles | HTTP 409 Conflict bloqueando asignaciones sobre eventos cerrados | HTTP 409 Conflict: `No es posible asignar recursos a un evento de prevención en estado COMPLETADA.` y `...CANCELADA.` | APROBADO | 30/11/2026 12:58 | — | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-15` | Rechazo de asignación cuando la patrulla verificadora no se encuentra en estado DISPONIBLE (409 Conflict) | Regla de Negocio ICS | Servicio / Endpoint | Crítica | Patrulla `f1000000-0000-4000-8000-000000000001` en estado `EN_VERIFICACION` | `POST .../recursos` con `patrullaId: "f1000000-0000-4000-8000-000000000001"` | HTTP 409 Conflict indicando que la patrulla no está disponible (`EN_VERIFICACION`) | HTTP 409 Conflict: `La patrulla "Patrulla Rápida Costa-1" no está disponible para asignación (estado actual: EN_VERIFICACION).` | APROBADO | 30/11/2026 12:58 | — | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-16` | Rechazo por stock efectivo insuficiente en insumo a granel según fórmula §3.6 (409 Conflict) | Regla de Negocio §3.6 | Servicio / Endpoint | Crítica | Recurso `74000000-0000-4000-8000-000000000004` con `cantidad_inventario = 1000, cantidad_en_uso = 0` | `POST .../recursos` solicitando `cantidad: 9999` | HTTP 409 Conflict detallando cantidad solicitada y disponible efectiva | HTTP 409 Conflict: `Stock insuficiente para el recurso "Sacos Fluviales de Arena (H74)". Solicitado: 9999, Disponible: 1000.` | APROBADO | 30/11/2026 12:58 | — | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-17` | Rechazo por intento de asignar activo individual en estado EN_MANTENCION o ya ASIGNADO en POST .../recursos (409 Conflict) | Regla de Negocio §3.6 | Servicio / Endpoint | Crítica | Activos individuales `QA Generador en Mantencion` (`EN_MANTENCION`) y `e1000000-...-0002` (`ASIGNADO`) | `POST .../recursos` solicitando `cantidad: 1` para cada activo individual | HTTP 409 Conflict rechazando la asignación en ambos casos | HTTP 409 Conflict en ambos casos (`se encuentra en mantención y no puede ser asignado` y `ya se encuentra asignado a otra misión u operación activa`) | APROBADO | 30/11/2026 12:59 | — | feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33) |
| `CP-H33-API-18` | Emisión en tiempo real de prevencion:actualizada y recurso:actualizado hacia salas encargado y mapa vía Redis Pub/Sub | Tiempo Real / Socket.io | Servicio / Redis | Alta | Redis Pub/Sub activo (`REDIS_URL=redis://localhost:6001`) y suscripción a `sgrai:socket-events` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos` con JWT `ENCARGADO` | Publicación en `sgrai:socket-events` de `prevencion:actualizada` (`sala:encargados`, `encargado`, `mapa`, `patrulla:{id}`) y `recurso:actualizado` (`encargado`, `sala:encargados`, `supervisor`, `mapa`) | Eventos `prevencion:actualizada`, `recurso:actualizado` y `patrulla:actualizada` capturados en vivo en `sgrai:socket-events` en las salas esperadas (salvo forma del payload en `BUG-H33-API-04`) | APROBADO | 30/11/2026 12:59 | — | feat(socket): emitir prevencion:actualizada y recurso:actualizado a salas encargado y mapa (HU-33) |
| `CP-H33-API-19` | Compatibilidad de aceptación móvil de misión preventiva (POST /api/misiones/{id}/aceptar) con patrulla en estado EN_PREVENCION | Integración / Ciclo de Vida | Misiones / Endpoint | Alta | Misión preventiva `DESPACHADA` asignada a patrulla `f1000000-...-0020` en estado `EN_PREVENCION` | `POST /api/misiones/{misionId}/aceptar` con JWT del líder `d1000000-0000-4000-8000-000000000002` | HTTP 200 OK transicionando misión a `EN_CURSO`, conservando `patrulla.estado = "EN_PREVENCION"` y registrando hito `MISION_ACEPTADA` | HTTP 200 OK con `mision.tipoMision: "PREVENCION"`, `mision.estado: "EN_CURSO"`, `patrulla.estado: "EN_PREVENCION"` e hito `MISION_ACEPTADA` | APROBADO | 30/11/2026 12:59 | — | fix(misiones,prevencion): permitir aceptar misiones preventivas, humanizar errores y desacoplar creacion de eventos |
| `CP-H33-API-20` | Registro de contratos OpenAPI 3.0 para GET /api/eventos-atp/prevencion/{id} y POST /api/eventos-atp/prevencion/{id}/recursos | Contrato API / OpenAPI | Especificación OpenAPI | Alta | Servidor API activo y `src/lib/openapi/index.ts` actualizado | `GET /openapi.json` y `npm test -- src/app/openapi.json/__tests__/route.test.ts` | Operaciones GET (200/400/401/403/404/500) y POST (200/400/401/403/404/409/500) más esquemas `AsignarRecursosPrevencionInput`, `AsignarRecursosPrevencionResponse` y `EventoPrevencionDetalleResponse` | `GET /openapi.json` expone ambas operaciones, todos los códigos de respuesta y los 3 esquemas registrados; test de OpenAPI aprobado | APROBADO | 30/11/2026 12:56 | — | feat(eventos-atp): definir esquemas zod y contratos openapi para detalle y asignacion preventiva (HU-33) |
| `CP-H33-API-21` | Documentación técnica de endpoints preventivos, diagrama de secuencia, reglas §3.6 y Migración 060 en docs/api y docs/database | Documentación | Documentación Técnica | Media | Archivos `docs/api/eventos-atp.md` y `docs/database/README.md` | Revisión de secciones HU-33 en `docs/api/eventos-atp.md` y tablas `evento_prevencion` / `evento_prevencion_recurso` en `docs/database/README.md` | Diagrama de secuencia Mermaid, reglas §3.4 y §3.6, eventos WebSocket, tabla de errores y columna `mision_id` documentados | Documentación verificada en `docs/api/eventos-atp.md` (+131 líneas) y `docs/database/README.md` (+46 líneas) | APROBADO | 30/11/2026 12:43 | — | docs(api): documentar endpoints de detalle y asignacion preventiva y migracion 060 en diccionario de datos (HU-33) |
| `CP-H33-API-22` | Ejecución de la suite automatizada de pruebas Vitest (archivos directos de HU-33 y suite completa del repositorio) | Automatización | Unit / Service / Route / Migration | Alta | Entorno Vitest 3.2.7 configurado en `sgrai-api` | `npm test -- src/app/api/eventos-atp/prevencion/[id]/recursos/__tests__/route.test.ts ...` y `npm test` | 75/75 pruebas directas aprobadas y 900/900 en suite global sin fallos | 75/75 tests directos (7 archivos, `1.53s`) y 900/900 tests globales (76 archivos, `7.28s`) aprobados | APROBADO | 30/11/2026 12:49 | — | test(eventos-atp): agregar pruebas unitarias de migracion 060, servicio, rutas y openapi para asignacion preventiva (HU-33) |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H33-API-01	Bypass de regla §3.6: asignación de activo individual con cantidad_inventario = 0, sobrescritura de insumo a granel NO_DISPONIBLE y omisión de validación EN_MANTENCION en POST /api/eventos-atp/prevencion	Regla de Negocio §3.6 / Integridad	Servicio / Endpoint	Crítica	Activo individual con cantidad_inventario = 0, granel en NO_DISPONIBLE y activo individual en EN_MANTENCION con cantidad_inventario = 1	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000005/recursos con QA Motobomba Stock Cero y QA Sacos Bloqueados No Disponibles; POST /api/eventos-atp/prevencion con QA Generador en Mantencion	Rechazo HTTP 409 Conflict en los 3 escenarios sin alterar cantidad_en_uso ni sobrescribir estados NO_DISPONIBLE/EN_MANTENCION	POST .../recursos responde HTTP 200 OK dejando cantidad_inventario=0, cantidad_en_uso=1, estado='ASIGNADO' y cambiando granel NO_DISPONIBLE a DISPONIBLE; POST /prevencion responde HTTP 201 Created cambiando EN_MANTENCION a ASIGNADO	ABIERTO	30/11/2026 12:59	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H33-API-02	Condición de carrera en generarSiguienteCodigoMision provocando HTTP 500 (23505 mision_codigo_key) ante despachos preventivos concurrentes	Concurrencia / Base de Datos	Repositorio / Transacción	Alta	3 eventos preventivos activos, 3 patrullas DISPONIBLE y 3 recursos con stock suficiente	3 peticiones simultáneas (Promise.all) a POST /api/eventos-atp/prevencion/[id]/recursos con JWT ENCARGADO	Las 3 peticiones finalizan con HTTP 200 OK asignando correlativos únicos consecutivos (MIS-2026-XXXX)	1 de las 3 peticiones falla con HTTP 500 Internal Server Error por PostgreSQL 23505 (Key (codigo)=(MIS-2026-9105) already exists, constraint mision_codigo_key)	ABIERTO	30/11/2026 13:00	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H33-API-03	Omisión de emisión WebSocket mision:asignada y registro huérfano en notificaciones_mision (PENDIENTE_ENVIO) al despachar patrulla preventiva	Tiempo Real / Integración PWA	Servicio / Socket / BD	Alta	Evento 81000000-0000-4000-8000-000000000002, patrulla f1000000-0000-4000-8000-000000000020 DISPONIBLE y suscripción Redis sgrai:socket-events	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos con JWT ENCARGADO	Emisión de mision:asignada hacia patrulla:{id} y actualización de notificaciones_mision según conectividad de sala	notificaciones_mision queda en PENDIENTE_ENVIO (intentos_envio: 0) y Redis sgrai:socket-events no recibe ningún evento mision:asignada	ABIERTO	30/11/2026 12:59	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H33-API-04	Payload WebSocket recurso:actualizado emitido en columnas snake_case crudas de BD y broadcast global duplicado en emitirRecursoActualizado y emitirEventoPrevencionActualizado	Contrato Tiempo Real / Seguridad	Servicio / Socket.io	Alta	Suscripción Redis sgrai:socket-events e inspección de src/lib/socket/index.ts	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos con recurso granel e individual	Payload recurso:actualizado en camelCase (esIndividual, cantidadInventario, cantidadEnUso, cantidadDisponible, actualizadoEn) y emisión acotada a salas sin broadcast global	Redis recibe claves snake_case (es_individual, cantidad_inventario, cantidad_en_uso, cantidad_minima) sin cantidadDisponible; src/lib/socket/index.ts:269,573 ejecuta (ioInstance as any).emit(...) global duplicado	ABIERTO	30/11/2026 12:59	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H33-API-05	Desfase de 158 commits con develop, 5 conflictos de fusión y colisión de migraciones Kysely (072_evento_prevencion_edicion_auditoria vs 072_evento_atp_base y 035_ vs 051_)	Integración / Control de Versiones	Git / Migraciones Kysely	Alta	Rama feature/h33-asignar-recursos-prevencion comparada contra develop	git rev-list --left-right --count develop...HEAD y git merge-tree --write-tree --name-only develop HEAD	Rama sincronizada con develop, 0 conflictos de fusión y prefijos de migración únicos sin duplicados	158 commits detrás de develop, 5 archivos en conflicto de fusión (docs/api/eventos-atp.md, package.json, openapi/route.test.ts, socket/index.ts, mision.service.ts), colisión 072_ y duplicado 035_/051_	ABIERTO	30/11/2026 12:44	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H33-API-06	Omisión de actualizado_en y guarda de estado en actualizarEstadoPatrulla y falta de actualización de integrantes en patrulla_personal	Integridad / Disponibilidad Personal	Repositorio / BD	Media	Patrulla DISPONIBLE con líder e integrantes en patrulla_personal	Inspección de actualizarEstadoPatrulla y actualizarEstadoPersonalLider en evento-prevencion.repository.ts:29-63	Actualización de actualizado_en con guarda estado = 'DISPONIBLE' y transición de todos los integrantes de patrulla_personal a en_mision	actualizarEstadoPatrulla omite actualizado_en y guarda de estado; solo se actualiza usuario_lider_id dejando a integrantes en patrulla_personal como disponibles	ABIERTO	30/11/2026 12:55	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H33-API-01	Asignación exitosa de patrulla verificadora y mezcla de insumo a granel + activo individual a evento PLANIFICADA (200 OK)	Funcional / Positiva	Integración / Endpoint	Crítica	Evento 81000000-0000-4000-8000-000000000002 PLANIFICADA, patrulla f1000000-0000-4000-8000-000000000020 DISPONIBLE, recursos disponibles	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos con JWT ENCARGADO y 25 sacos + 1 camioneta	HTTP 200 OK creando misión PREVENCION DESPACHADA, patrulla EN_PREVENCION, evento EN_CURSO e impacto atómico en inventario	HTTP 200 OK con mision.tipoMision: "PREVENCION", mision.estado: "DESPACHADA", patrulla.estado: "EN_PREVENCION", evento.estado: "EN_CURSO", cantidadEnUso: 25 y estadoRecurso: "ASIGNADO"	APROBADO	30/11/2026 12:59	—	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-02	Creación de misión táctica preventiva sin incidente previo (Regla §3.4) vinculada a evento_prevencion_id y patrulla_id	Regla de Negocio ICS §3.4	Base de Datos / Repositorio	Crítica	Ejecución exitosa de POST /api/eventos-atp/prevencion/{id}/recursos	Consulta SQL sobre tabla mision para la misión 7c974ee5-46c4-41cb-b6b9-10b618b31481	Registro en mision con tipo_mision = 'PREVENCION', estado = 'DESPACHADA', incidente_id IS NULL, evento_prevencion_id y patrulla_id válidos	Fila persistida con tipo_mision = 'PREVENCION', incidente_id = NULL, evento_prevencion_id = 81000000-...-0002, patrulla_id = f1000000-...-0020 e hito DESPACHADA en mision_hito	APROBADO	30/11/2026 12:59	—	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-03	Persistencia en evento_prevencion_recurso con mision_id y actualización atómica de recurso.cantidad_en_uso	Integridad / Base de Datos	Repositorio / Migración 060	Crítica	Migración 060_evento_prevencion_recurso_mision_id aplicada y asignación ejecutada	Consulta SQL sobre evento_prevencion_recurso y recurso tras POST .../recursos	Inserción en evento_prevencion_recurso con mision_id no nulo y aumento atómico de recurso.cantidad_en_uso	2 filas insertadas en evento_prevencion_recurso con mision_id correcto; recurso.cantidad_en_uso actualizado a 25 (granel) y 1 / ASIGNADO (individual)	APROBADO	30/11/2026 12:59	—	feat(db): agregar migracion 060 y tipo mision_id en evento_prevencion_recurso (HU-33)
CP-H33-API-04	Consulta integral de detalle del evento de prevención en GET /api/eventos-atp/prevencion/{id} con punto crítico PostGIS, misiones y recursosAsignados	Funcional / Positiva	Integración / Endpoint	Alta	Evento 81000000-0000-4000-8000-000000000002 con misión preventiva y recursos asignados	GET /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002 con JWT ENCARGADO y SUPERVISOR	HTTP 200 OK retornando ubicacionGeoJson, puntoCritico, delegacion, arreglo misiones y recursosAsignados con misionId y esIndividual	HTTP 200 OK exponiendo misiones (con patrulla EN_PREVENCION) y recursosAsignados trazados por misionId tanto para ENCARGADO como SUPERVISOR	APROBADO	30/11/2026 12:59	—	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-05	Bloqueo pesimista SELECT FOR UPDATE sobre stock concurrente de un mismo insumo a granel (prevención de sobregiro §3.6)	Concurrencia / Regla §3.6	Base de Datos / Endpoint	Crítica	Insumo a granel QA Sacos Stock Justo con cantidad_inventario = 10, cantidad_en_uso = 0, cantidad_minima = 2 y 2 patrullas disponibles	2 peticiones simultáneas (Promise.all) solicitando cantidad: 8 cada una con patrullas distintas	1 petición retorna HTTP 200 OK (pasando recurso a BAJO_STOCK, cantidadEnUso = 8) y la segunda es serializada y rechazada con HTTP 409 Conflict (Disponible: 2)	Petición 1: HTTP 200 OK (cantidadEnUso: 8, estadoRecurso: "BAJO_STOCK"); Petición 2: HTTP 409 Conflict (Solicitado: 8, Disponible: 2)	APROBADO	30/11/2026 13:00	—	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-06	Bloqueo pesimista SELECT FOR UPDATE sobre la misma patrulla verificadora en despachos simultáneos	Concurrencia / ICS	Base de Datos / Endpoint	Crítica	Patrulla f1000000-0000-4000-8000-000000000050 en estado DISPONIBLE	2 peticiones simultáneas a POST .../recursos apuntando a la misma patrullaId	Exactamente 1 petición retorna HTTP 200 OK y la segunda retorna HTTP 409 Conflict indicando estado actual EN_PREVENCION	Petición 1: HTTP 200 OK; Petición 2: HTTP 409 Conflict (no está disponible para asignación (estado actual: EN_PREVENCION))	APROBADO	30/11/2026 12:59	—	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-07	Rechazo por ausencia de credenciales de autenticación en POST /api/eventos-atp/prevencion/{id}/recursos (401 Unauthorized)	Seguridad / Autenticación	Route Handler	Crítica	Solicitud sin cabecera Authorization	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos sin token Bearer	HTTP 401 Unauthorized exigiendo cabecera Authorization: Bearer <token>	HTTP 401 Unauthorized: {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}	APROBADO	30/11/2026 12:58	—	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-08	Rechazo RBAC para usuario autenticado sin permiso misiones:asignar en POST .../recursos (403 Forbidden)	Seguridad / RBAC	Route Handler / Auth	Crítica	Usuario SUPERVISOR (00000000-0000-4000-8000-000000000010) sin permiso misiones:asignar	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos con JWT SUPERVISOR	HTTP 403 Forbidden indicando requerimiento del permiso misiones:asignar	HTTP 403 Forbidden: {"message":"Acceso denegado. Se requiere el permiso 'misiones:asignar' para asignar patrullas y recursos a eventos de prevención."}	APROBADO	30/11/2026 12:58	—	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-09	Rechazo RBAC para usuario CALL_CENTER sin permisos de lectura de prevención o misiones en GET /api/eventos-atp/prevencion/{id} (403 Forbidden)	Seguridad / RBAC	Route Handler / Auth	Alta	Usuario CALL_CENTER (c1111111-1111-4111-8111-111111111111)	GET /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002 con JWT CALL_CENTER	HTTP 403 Forbidden rechazando lectura de detalle preventivo	HTTP 403 Forbidden indicando permisos requeridos (prevencion:eventos:leer, prevencion:eventos:crear, misiones:leer o misiones:asignar)	APROBADO	30/11/2026 12:58	—	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-10	Rechazo por parámetro de ruta id con formato UUID inválido (400 Bad Request)	Validación / Contrato	Route Handler / Zod	Media	Usuario ENCARGADO autenticado y parámetro no-es-uuid	POST /api/eventos-atp/prevencion/no-es-uuid/recursos con JWT ENCARGADO	HTTP 400 Bad Request detallando error en campo id	HTTP 400 Bad Request: {"message":"Identificador de evento de prevención inválido.","errors":[{"campo":"id","mensaje":"El identificador del evento de prevención debe ser un UUID válido"}]}	APROBADO	30/11/2026 12:58	—	feat(eventos-atp): definir esquemas zod y contratos openapi para detalle y asignacion preventiva (HU-33)
CP-H33-API-11	Rechazo por cuerpo JSON malformado o arreglo recursos vacío (400 Bad Request)	Validación / Robustez	Route Handler / Zod	Media	Usuario ENCARGADO autenticado	POST .../recursos con -d "{malformed" y con {"patrullaId":"...","recursos":[]}	HTTP 400 Bad Request en ambos casos	HTTP 400 Bad Request (El cuerpo de la solicitud debe ser un JSON válido. y Debe asignar al menos un recurso al evento de prevención)	APROBADO	30/11/2026 12:58	—	feat(eventos-atp): definir esquemas zod y contratos openapi para detalle y asignacion preventiva (HU-33)
CP-H33-API-12	Rechazo por solicitar cantidad mayor a 1 para activo individual (400 Bad Request)	Regla de Negocio §3.6	Servicio / Endpoint	Alta	Activo individual e1e10000-0000-4000-8000-000000000001 en estado DISPONIBLE	POST .../recursos con {"patrullaId":"f1000000-...-0020","recursos":[{"recursoId":"e1e10000-...-0001","cantidad":2}]}	HTTP 400 Bad Request impidiendo asignar más de 1 unidad a un activo individual	HTTP 400 Bad Request: {"message":"El activo individual o vehículo \"Camioneta Cuadrilla EST Norte Alfa (Patente: EST-N1)\" solo admite una cantidad asignada de 1 unidad."}	APROBADO	30/11/2026 12:58	—	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-13	Rechazo por evento de prevención, patrulla verificadora o recurso inexistente en base de datos (404 Not Found)	Funcional / Negativa	Repositorio / Endpoint	Alta	UUID 99999999-9999-4999-8999-999999999999 inexistente en cada entidad	3 peticiones POST .../recursos variando ID inexistente de evento, patrulla y recurso	HTTP 404 Not Found en los 3 escenarios sin modificar inventario ni patrullas	HTTP 404 Not Found en los 3 casos con mensajes específicos por entidad faltante	APROBADO	30/11/2026 12:58	—	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-14	Rechazo de asignación sobre eventos de prevención cerrados en estado COMPLETADA o CANCELADA (409 Conflict)	Regla de Negocio ICS	Servicio / Endpoint	Alta	Eventos 81000000-...-0003 (COMPLETADA) y 81000000-...-0004 (CANCELADA)	POST .../recursos sobre ambos eventos con patrulla y recurso disponibles	HTTP 409 Conflict bloqueando asignaciones sobre eventos cerrados	HTTP 409 Conflict: No es posible asignar recursos a un evento de prevención en estado COMPLETADA. y ...CANCELADA.	APROBADO	30/11/2026 12:58	—	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-15	Rechazo de asignación cuando la patrulla verificadora no se encuentra en estado DISPONIBLE (409 Conflict)	Regla de Negocio ICS	Servicio / Endpoint	Crítica	Patrulla f1000000-0000-4000-8000-000000000001 en estado EN_VERIFICACION	POST .../recursos con patrullaId: "f1000000-0000-4000-8000-000000000001"	HTTP 409 Conflict indicando que la patrulla no está disponible (EN_VERIFICACION)	HTTP 409 Conflict: La patrulla "Patrulla Rápida Costa-1" no está disponible para asignación (estado actual: EN_VERIFICACION).	APROBADO	30/11/2026 12:58	—	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-16	Rechazo por stock efectivo insuficiente en insumo a granel según fórmula §3.6 (409 Conflict)	Regla de Negocio §3.6	Servicio / Endpoint	Crítica	Recurso 74000000-0000-4000-8000-000000000004 con cantidad_inventario = 1000, cantidad_en_uso = 0	POST .../recursos solicitando cantidad: 9999	HTTP 409 Conflict detallando cantidad solicitada y disponible efectiva	HTTP 409 Conflict: Stock insuficiente para el recurso "Sacos Fluviales de Arena (H74)". Solicitado: 9999, Disponible: 1000.	APROBADO	30/11/2026 12:58	—	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-17	Rechazo por intento de asignar activo individual en estado EN_MANTENCION o ya ASIGNADO en POST .../recursos (409 Conflict)	Regla de Negocio §3.6	Servicio / Endpoint	Crítica	Activos individuales QA Generador en Mantencion (EN_MANTENCION) y e1000000-...-0002 (ASIGNADO)	POST .../recursos solicitando cantidad: 1 para cada activo individual	HTTP 409 Conflict rechazando la asignación en ambos casos	HTTP 409 Conflict en ambos casos (se encuentra en mantención y no puede ser asignado y ya se encuentra asignado a otra misión u operación activa)	APROBADO	30/11/2026 12:59	—	feat(eventos-atp): implementar transaccion FOR UPDATE, detalle y endpoint POST /api/eventos-atp/prevencion/[id]/recursos (HU-33)
CP-H33-API-18	Emisión en tiempo real de prevencion:actualizada y recurso:actualizado hacia salas encargado y mapa vía Redis Pub/Sub	Tiempo Real / Socket.io	Servicio / Redis	Alta	Redis Pub/Sub activo (REDIS_URL=redis://localhost:6001) y suscripción a sgrai:socket-events	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos con JWT ENCARGADO	Publicación en sgrai:socket-events de prevencion:actualizada (sala:encargados, encargado, mapa, patrulla:{id}) y recurso:actualizado (encargado, sala:encargados, supervisor, mapa)	Eventos prevencion:actualizada, recurso:actualizado y patrulla:actualizada capturados en vivo en sgrai:socket-events en las salas esperadas (salvo forma del payload en BUG-H33-API-04)	APROBADO	30/11/2026 12:59	—	feat(socket): emitir prevencion:actualizada y recurso:actualizado a salas encargado y mapa (HU-33)
CP-H33-API-19	Compatibilidad de aceptación móvil de misión preventiva (POST /api/misiones/{id}/aceptar) con patrulla en estado EN_PREVENCION	Integración / Ciclo de Vida	Misiones / Endpoint	Alta	Misión preventiva DESPACHADA asignada a patrulla f1000000-...-0020 en estado EN_PREVENCION	POST /api/misiones/{misionId}/aceptar con JWT del líder d1000000-0000-4000-8000-000000000002	HTTP 200 OK transicionando misión a EN_CURSO, conservando patrulla.estado = "EN_PREVENCION" y registrando hito MISION_ACEPTADA	HTTP 200 OK con mision.tipoMision: "PREVENCION", mision.estado: "EN_CURSO", patrulla.estado: "EN_PREVENCION" e hito MISION_ACEPTADA	APROBADO	30/11/2026 12:59	—	fix(misiones,prevencion): permitir aceptar misiones preventivas, humanizar errores y desacoplar creacion de eventos
CP-H33-API-20	Registro de contratos OpenAPI 3.0 para GET /api/eventos-atp/prevencion/{id} y POST /api/eventos-atp/prevencion/{id}/recursos	Contrato API / OpenAPI	Especificación OpenAPI	Alta	Servidor API activo y src/lib/openapi/index.ts actualizado	GET /openapi.json y npm test -- src/app/openapi.json/__tests__/route.test.ts	Operaciones GET (200/400/401/403/404/500) y POST (200/400/401/403/404/409/500) más esquemas AsignarRecursosPrevencionInput, AsignarRecursosPrevencionResponse y EventoPrevencionDetalleResponse	GET /openapi.json expone ambas operaciones, todos los códigos de respuesta y los 3 esquemas registrados; test de OpenAPI aprobado	APROBADO	30/11/2026 12:56	—	feat(eventos-atp): definir esquemas zod y contratos openapi para detalle y asignacion preventiva (HU-33)
CP-H33-API-21	Documentación técnica de endpoints preventivos, diagrama de secuencia, reglas §3.6 y Migración 060 en docs/api y docs/database	Documentación	Documentación Técnica	Media	Archivos docs/api/eventos-atp.md y docs/database/README.md	Revisión de secciones HU-33 en docs/api/eventos-atp.md y tablas evento_prevencion / evento_prevencion_recurso en docs/database/README.md	Diagrama de secuencia Mermaid, reglas §3.4 y §3.6, eventos WebSocket, tabla de errores y columna mision_id documentados	Documentación verificada en docs/api/eventos-atp.md (+131 líneas) y docs/database/README.md (+46 líneas)	APROBADO	30/11/2026 12:43	—	docs(api): documentar endpoints de detalle y asignacion preventiva y migracion 060 en diccionario de datos (HU-33)
CP-H33-API-22	Ejecución de la suite automatizada de pruebas Vitest (archivos directos de HU-33 y suite completa del repositorio)	Automatización	Unit / Service / Route / Migration	Alta	Entorno Vitest 3.2.7 configurado en sgrai-api	npm test -- src/app/api/eventos-atp/prevencion/[id]/recursos/__tests__/route.test.ts ... y npm test	75/75 pruebas directas aprobadas y 900/900 en suite global sin fallos	75/75 tests directos (7 archivos, 1.53s) y 900/900 tests globales (76 archivos, 7.28s) aprobados	APROBADO	30/11/2026 12:49	—	test(eventos-atp): agregar pruebas unitarias de migracion 060, servicio, rutas y openapi para asignacion preventiva (HU-33)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables

### 5.1 Verificación de Convergencia Git, Migraciones, ESLint y Vitest

#### 5.1.1 Auditoría de Desfase y Conflictos contra `develop` (`BUG-H33-API-05`)
```bash
git rev-list --left-right --count develop...HEAD
git merge-tree --write-tree --name-only develop HEAD
git ls-tree -r --name-only develop -- src/lib/db/migrations/ | grep -E "051_|072_|073_"
```

**Salida de Consola:**
```text
158	12

CONFLICTO (contenido): Conflicto de fusión en docs/api/eventos-atp.md
CONFLICTO (contenido): Conflicto de fusión en package.json
CONFLICTO (contenido): Conflicto de fusión en src/app/openapi.json/__tests__/route.test.ts
CONFLICTO (contenido): Conflicto de fusión en src/lib/socket/index.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/misiones/mision.service.ts

src/lib/db/migrations/051_permiso_misiones_terreno_verificar.ts
src/lib/db/migrations/072_evento_atp_base.ts
src/lib/db/migrations/073_permiso_reportes_crear_y_adjuntos.ts
```

#### 5.1.2 Ejecución de Pruebas Automatizadas Directas de HU-33 y Suite Global
```bash
npm test -- \
  src/app/api/eventos-atp/prevencion/[id]/recursos/__tests__/route.test.ts \
  src/app/api/eventos-atp/prevencion/[id]/__tests__/route.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.test.ts \
  src/lib/db/migrations/__tests__/060_evento_prevencion_recurso_mision_id.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  src/modules/misiones/__tests__/mision-aceptar.repository.test.ts

npm test
npm run lint
```

**Salida de Consola:**
```text
 ✓ src/lib/db/migrations/__tests__/060_evento_prevencion_recurso_mision_id.test.ts (2 tests) 8ms
 ✓ src/modules/misiones/__tests__/mision-aceptar.repository.test.ts (8 tests) 17ms
 ✓ src/modules/eventos-atp/__tests__/evento-prevencion.test.ts (18 tests) 40ms
 ✓ src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts (20 tests) 46ms
 ✓ src/app/api/eventos-atp/prevencion/[id]/recursos/__tests__/route.test.ts (9 tests) 46ms
 ✓ src/app/api/eventos-atp/prevencion/[id]/__tests__/route.test.ts (17 tests) 60ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 240ms

 Test Files  7 passed (7)
      Tests  75 passed (75)
   Duration  1.53s

Suite global:
 Test Files  76 passed (76)
      Tests  900 passed (900)
   Duration  7.28s

npm run lint -> exit code 0
```

---

### 5.2 Pruebas HTTP/REST en Vivo (cURL), Persistencia PostgreSQL y Broker Redis

#### 5.2.1 Seguridad (401 / 403), Validación Zod (400), Inexistencia (404) y Conflictos ICS/§3.6 (409)
```bash
# 401 Sin credenciales
curl -sS -i -X POST "http://localhost:3099/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos" \
  -H "Content-Type: application/json" \
  -d '{"patrullaId":"f1000000-0000-4000-8000-000000000020","recursos":[{"recursoId":"74000000-0000-4000-8000-000000000004","cantidad":1}]}'

# 403 Supervisor sin permiso misiones:asignar
curl -sS -i -X POST "http://localhost:3099/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos" \
  -H "Authorization: Bearer <TOKEN_JWT_SUPERVISOR>" \
  -H "Content-Type: application/json" \
  -d '{"patrullaId":"f1000000-0000-4000-8000-000000000020","recursos":[{"recursoId":"74000000-0000-4000-8000-000000000004","cantidad":1}]}'

# 400 Activo individual con cantidad > 1
curl -sS -i -X POST "http://localhost:3099/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{"patrullaId":"f1000000-0000-4000-8000-000000000020","recursos":[{"recursoId":"e1e10000-0000-4000-8000-000000000001","cantidad":2}]}'

# 409 Patrulla en EN_VERIFICACION
curl -sS -i -X POST "http://localhost:3099/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{"patrullaId":"f1000000-0000-4000-8000-000000000001","recursos":[{"recursoId":"74000000-0000-4000-8000-000000000004","cantidad":1}]}'

# 409 Stock insuficiente en insumo a granel
curl -sS -i -X POST "http://localhost:3099/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{"patrullaId":"f1000000-0000-4000-8000-000000000020","recursos":[{"recursoId":"74000000-0000-4000-8000-000000000004","cantidad":9999}]}'
```

**Respuestas Obtenidas:**
```json
// HTTP 401
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}

// HTTP 403
{"message":"Acceso denegado. Se requiere el permiso 'misiones:asignar' para asignar patrullas y recursos a eventos de prevención."}

// HTTP 400
{"message":"El activo individual o vehículo \"Camioneta Cuadrilla EST Norte Alfa (Patente: EST-N1)\" solo admite una cantidad asignada de 1 unidad."}

// HTTP 409 (Patrulla ocupada)
{"message":"La patrulla \"Patrulla Rápida Costa-1\" no está disponible para asignación (estado actual: EN_VERIFICACION)."}

// HTTP 409 (Stock insuficiente)
{"message":"Stock insuficiente para el recurso \"Sacos Fluviales de Arena (H74)\". Solicitado: 9999, Disponible: 1000."}
```

#### 5.2.2 Flujo Exitoso Completo (`CP-H33-API-01` a `04`, `18`, `19`) y Evidencia de `BUG-H33-API-03` y `BUG-H33-API-04`
```bash
# Terminal 1: Suscripción al broker Redis
docker exec grupo1_redis redis-cli SUBSCRIBE sgrai:socket-events

# Terminal 2: Asignación preventiva de patrulla + granel + activo individual
curl -sS -X POST "http://localhost:3099/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/recursos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{
    "patrullaId": "f1000000-0000-4000-8000-000000000020",
    "recursos": [
      { "recursoId": "74000000-0000-4000-8000-000000000004", "cantidad": 25 },
      { "recursoId": "e1e10000-0000-4000-8000-000000000001", "cantidad": 1 }
    ]
  }'
```

**Respuesta HTTP `200 OK`:**
```json
{
  "message": "Patrulla y recursos logísticos asignados exitosamente al evento de prevención.",
  "data": {
    "evento": {
      "id": "81000000-0000-4000-8000-000000000002",
      "codigo": "PREV-2026-9002",
      "nombre": "Faja cortafuego y desmalezado Camino a Niebla",
      "estado": "EN_CURSO"
    },
    "mision": {
      "id": "7c974ee5-46c4-41cb-b6b9-10b618b31481",
      "codigo": "MIS-2026-9104",
      "titulo": "Despacho preventivo: Faja cortafuego y desmalezado Camino a Niebla",
      "estado": "DESPACHADA",
      "tipoMision": "PREVENCION"
    },
    "patrulla": {
      "id": "f1000000-0000-4000-8000-000000000020",
      "nombre": "Patrulla Rápida Angachilla",
      "estado": "EN_PREVENCION"
    },
    "recursos": [
      {
        "recursoId": "74000000-0000-4000-8000-000000000004",
        "nombre": "Sacos Fluviales de Arena (H74)",
        "esIndividual": false,
        "cantidadAsignada": 25,
        "cantidadEnUso": 25,
        "estadoRecurso": "DISPONIBLE"
      },
      {
        "recursoId": "e1e10000-0000-4000-8000-000000000001",
        "nombre": "Camioneta Cuadrilla EST Norte Alfa (Patente: EST-N1)",
        "esIndividual": true,
        "cantidadAsignada": 1,
        "cantidadEnUso": 1,
        "estadoRecurso": "ASIGNADO"
      }
    ],
    "asignadoEn": "2026-11-30T15:59:05.639Z"
  }
}
```

**Evidencia en Redis Pub/Sub (`sgrai:socket-events`) y PostgreSQL (`notificaciones_mision`):**
```text
# Eventos capturados en sgrai:socket-events:
1) prevencion:actualizada -> salas: sala:encargados, encargado, mapa, patrulla:f1000000-...-0020, sala:patrulla:f1000000-...-0020
2) recurso:actualizado    -> salas: encargado, sala:encargados, supervisor, mapa
   Payload observado (BUG-H33-API-04 - snake_case):
   {"id":"74000000-0000-4000-8000-000000000004","nombre":"Sacos Fluviales de Arena (H74)","es_individual":false,"estado":"DISPONIBLE","cantidad_inventario":1000,"cantidad_en_uso":25,"cantidad_minima":100}
3) patrulla:actualizada   -> salas: encargado, sala:encargados, supervisor, mapa, patrulla:f1000000-...-0020
4) mision:asignada        -> (AUSENTE - BUG-H33-API-03)

# Estado persistido en notificaciones_mision (BUG-H33-API-03):
mision_id: 7c974ee5-46c4-41cb-b6b9-10b618b31481 | estado: PENDIENTE_ENVIO | intentos_envio: 0
```

#### 5.2.3 Reproducción Directa de `BUG-H33-API-01` (Bypass §3.6) y `BUG-H33-API-02` (Colisión `23505`)
```bash
# Reproducción BUG-H33-API-01 (activo individual con cantidad_inventario=0 y granel NO_DISPONIBLE)
curl -sS -X POST "http://localhost:3099/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000005/recursos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{
    "patrullaId": "f1000000-0000-4000-8000-000000000030",
    "recursos": [
      { "recursoId": "aaaaaaaa-0000-4000-8000-000000000001", "cantidad": 1 },
      { "recursoId": "aaaaaaaa-0000-4000-8000-000000000002", "cantidad": 5 }
    ]
  }'

# Reproducción BUG-H33-API-01 en creación (activo individual EN_MANTENCION)
curl -sS -X POST "http://localhost:3099/api/eventos-atp/prevencion" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{
    "nombre": "QA Bypass Mantencion",
    "descripcion": "Prueba QA §3.6 en creacion",
    "prioridad": "ALTA",
    "delegacionId": "30000000-0000-4000-8000-000000000002",
    "latitud": -39.84,
    "longitud": -73.23,
    "patrullaId": "f1000000-0000-4000-8000-000000000040",
    "recursos": [{ "recursoId": "aaaaaaaa-0000-4000-8000-000000000003", "cantidad": 1 }]
  }'
```

**Evidencia en Base de Datos y Respuestas Obtenidas:**
```text
# BUG-H33-API-01 (POST .../recursos -> HTTP 200 OK):
 aaaaaaaa-0000-4000-8000-000000000001 | QA Motobomba Stock Cero            | t | ASIGNADO   | 0  | 1
 aaaaaaaa-0000-4000-8000-000000000002 | QA Sacos Bloqueados No Disponibles | f | DISPONIBLE | 50 | 5

# BUG-H33-API-01 (POST /api/eventos-atp/prevencion -> HTTP 201 Created):
 aaaaaaaa-0000-4000-8000-000000000003 | QA Generador en Mantencion         | t | ASIGNADO   | 1  | 1

# BUG-H33-API-02 (3 POST .../recursos simultáneos -> 1 HTTP 500 + 2 HTTP 200):
{"status":500,"body":{"message":"Error interno del servidor al procesar la asignación de recursos a prevención."}}
PostgreSQL log -> code: '23505', detail: 'Key (codigo)=(MIS-2026-9105) already exists.', constraint: 'mision_codigo_key'
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos de Prueba Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** Dentro de la vista de detalle de un evento de prevención (`evento_prevencion`), el sistema debe proveer una sección para asignar patrullas y recursos del inventario. | `CP-H33-API-04`, `CP-H33-API-09`, `CP-H33-API-20` *(UI en `sgrai-web`)* | 🟢 **CUMPLIDO (API)** | El backend provee `GET /api/eventos-atp/prevencion/{id}` con punto crítico PostGIS, misiones y `recursosAsignados` para alimentar la vista en `sgrai-web`. |
| **CA-2:** Permite seleccionar una patrulla disponible; al confirmar, se crea una misión con `tipo_mision = 'PREVENCION'` vinculada a `evento_prevencion_id` y a la patrulla, transicionando su estado a `EN_PREVENCION`. | `CP-H33-API-01`, `CP-H33-API-02`, `CP-H33-API-06`, `CP-H33-API-15`, `CP-H33-API-19`, `BUG-H33-API-02`, `BUG-H33-API-03`, `BUG-H33-API-06` | 🟡 **PARCIAL / CON DEFECTOS** | Transición nominal a `EN_PREVENCION` y misión `PREVENCION` sin incidente previo (§3.4) operativas; bloqueado por colisión `23505` en correlativo concurrente (`BUG-H33-API-02`), omisión de `mision:asignada` (`BUG-H33-API-03`) y actualización parcial de `patrulla_personal` (`BUG-H33-API-06`). |
| **CA-3:** Permite seleccionar insumos del inventario (ej. sacos de arena, motobombas) especificando la cantidad asignada. | `CP-H33-API-01`, `CP-H33-API-11`, `CP-H33-API-12`, `CP-H33-API-13` | 🟢 **CUMPLIDO** | Validación Zod de `recursos[]` con `recursoId` UUID, `cantidad >= 1` y consolidación de ítems duplicados por `recursoId`. |
| **CA-4:** Aplica la regla de negocio §3.6 de inventario: bloqueo `SELECT FOR UPDATE` sobre la tabla `recurso`, validando disponibilidad efectiva (`cantidad_inventario - cantidad_en_uso >= cantidad_solicitada`) para insumos a granel y prohibiendo individuales en mantenimiento. | `CP-H33-API-05`, `CP-H33-API-12`, `CP-H33-API-16`, `CP-H33-API-17`, `BUG-H33-API-01` | 🔴 **NO CUMPLIDO (CRÍTICO)** | `FOR UPDATE` funciona bajo concurrencia de granel, pero `BUG-H33-API-01` permite asignar individuales con `cantidad_inventario = 0`, revierte granel `NO_DISPONIBLE` a `DISPONIBLE` y omite §3.6 para individuales en `EN_MANTENCION` desde `POST /api/eventos-atp/prevencion`. |
| **CA-5:** La asignación de materiales se persiste en la tabla `evento_prevencion_recurso` y actualiza atómicamente `cantidad_en_uso` en la tabla `recurso`. | `CP-H33-API-03`, `CP-H33-API-05`, `BUG-H33-API-05` | 🟡 **PARCIAL / CON DEFECTOS** | Persistencia atómica y migración `060` validadas; la rama requiere resolver desfase y colisión de migración `072_` contra `develop` (`BUG-H33-API-05`). |
| **CA-6:** Se debe emitir en tiempo real los eventos WebSocket `prevencion:actualizada` y `recurso:actualizado`. | `CP-H33-API-18`, `BUG-H33-API-03`, `BUG-H33-API-04` | 🔴 **NO CUMPLIDO (ALTO)** | Ambos eventos se emiten a salas `encargado` y `mapa`, pero `recurso:actualizado` publica columnas `snake_case` crudas sin `cantidadDisponible`, existe broadcast global duplicado en memoria (`BUG-H33-API-04`) y falta `mision:asignada` (`BUG-H33-API-03`). |
| **CA-7:** El endpoint debe requerir el permiso RBAC `misiones:asignar`. | `CP-H33-API-07`, `CP-H33-API-08`, `CP-H33-API-20` | 🟢 **CUMPLIDO** | `POST /api/eventos-atp/prevencion/[id]/recursos` valida estrictamente `PERMISO_ASIGNAR_MISION` (`misiones:asignar`), retornando `401` sin token y `403` sin permiso. |


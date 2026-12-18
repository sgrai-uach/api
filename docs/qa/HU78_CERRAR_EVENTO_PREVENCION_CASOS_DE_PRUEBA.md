# Auditoría QA y Casos de Prueba — HU-78: Cerrar Evento de Prevención

## 1. Resumen Ejecutivo

| Campo | Detalle |
|---|---|
| **Historia de Usuario** | HU-78 — Declarar concluido un evento de prevención al finalizar faenas de mitigación |
| **Actor Solicitante** | Encargado (habilitado adicionalmente para Administrador vía RBAC) |
| **Desarrollador Asignado** | `Jonaju1` |
| **Repositorio / Rama** | `sgrai-api` / `feature/H78-cerrar-evento-prevencion` |
| **Auditoría Inicial (Ronda 1)** | `2026-12-17 21:48` (UTC-3) |
| **Re-Test (Ronda 2)** | `2026-12-18 01:46` (UTC-3) |
| **Base de Pruebas Utilizada** | PostgreSQL 16 + PostGIS (`sgrai_qa_h78` aislada, migraciones `001`–`105`, semillas `17/17`) + Redis `6001` |
| **Veredicto Técnico QA** | **NO APROBADO PARA MERGE — 4 Defectos Corregidos, 1 Parcial Abierto (`BUG-H78-API-03`) y 1 Regresión de Merge (`BUG-H78-API-06`)** |

### Cobertura y Resultado Global (Auditoría Inicial + Re-Test Ronda 2)

En la **Ronda 2 de Re-Test**, tras la sincronización de la rama con `origin/develop` (`Merge branch 'develop' into feature/H78-cerrar-evento-prevencion`) y la incorporación del commit `fix(api): resolver defectos QA del cierre de prevencion (H78)`, se verificaron nuevamente las capas de migraciones (`105_evento_prevencion_cierre.ts`), repositorio, servicio, route handler, esquema Zod, OpenAPI, PostgreSQL/Redis y WebSockets.

Los Criterios de Aceptación estrictamente de interfaz (`CA-01` acción `'Finalizar Mitigación'` en la vista de detalle y `CA-02` modal de confirmación con resumen de obras) pertenecen al repositorio cliente `sgrai-web`. En `sgrai-api` se verificó la subsanación completa de **`BUG-H78-API-01`**, **`BUG-H78-API-02`**, **`BUG-H78-API-04`** y **`BUG-H78-API-05`**. No obstante, durante las pruebas en vivo post-merge quedaron constatados dos bloqueos antes del merge final:

1. **`BUG-H78-API-03` (Parcialmente subsanado):** Se corrigieron `recurso:actualizado` (`camelCase`), `punto_critico:actualizado` (coordenadas y atributos reales del punto crítico), la suscripción a `sala:encargados`, la deduplicación multi-sala en `emitirEventoASalas` y el broadcast anónimo en `notificarPatrullaActualizada`; sin embargo, al liberar una cuadrilla real (`Cuadrilla H21 QA`), **`emitirCuadrillaActualizada`** en `src/lib/socket/index.ts` continúa emitiendo en bucle por sala (`4` copias duplicadas hacia un cliente suscrito al Centro de Mando).
2. **`BUG-H78-API-06` (Regresión tras merge con `develop`):** `obtenerMisionYPatrullaDeEventoPrevencion` incorporó el filtro `.where("m.estado", "in", ["PLANIFICADA", "DESPACHADA", "EN_CURSO"])`, por lo que al ser invocada al final de `cerrarEventoPrevencionService` —cuando las misiones ya fueron cerradas a `COMPLETADA`— retorna `undefined`, dejando `data.evento.mision` y `data.evento.patrulla` en `null` en la respuesta `200 OK` y omitiendo la sala `patrulla:{id}` en `prevencion:actualizada`.

| Métrica | Auditoría Inicial (Ronda 1) | Re-Test (Ronda 2) | Detalle Observado |
|---|---|---|---|
| **Total de Casos / Ítems Auditados** | `23` | `24` | `4` `CORREGIDO` (`BUG-01`, `02`, `04`, `05`) + `2` `ABIERTO` (`BUG-03`, `06`) + `18` `APROBADO` (`CP-H78-API-01`..`18`) |
| **Defectos Abiertos (Crítico / Alto / Medio)** | `5` (`1` Crít., `3` Altos, `1` Med.) | `2` (`0` Crít., `2` Altos) | `BUG-H78-API-03` (Alto, parcial) y `BUG-H78-API-06` (Alto, regresión de merge) |
| **Suite Dirigida HU-78 (`vitest -t "(H78)"`)** | `3/3` archivos (`33/33` tests) | `5/5` archivos (`43/43` tests) | `105_evento_prevencion_cierre` (`4`), `cerrar.repository` (`8`), `cerrar.service` (`20`), `cerrar/route` (`10`), `socket-rooms` (`1/13`) |
| **Suites Impactadas H78 (7 archivos)** | — | `7/7` archivos (`76/76` tests) | Incluye `mision-aceptar.repository.test.ts` (`20`), `socket-rooms.test.ts` (`13`) y `openapi.json/route.test.ts` (`1`) |
| **Suite Completa Vitest (`npm test`)** | `179/179` (`1660/1660`) | `222/222` (`1982/1982`) | Ejecución completa limpia en `13.60s` sin fallos ni skips inesperados |
| **Lint / Typegen / TSC / Build** | Exitosos (`34/34` rutas) | Exitosos (`39/39` rutas) | `npm run lint`, `npx next typegen`, `npx tsc --noEmit` y `npm run build` (`Next.js 16.3.4`) con código `0` |
| **Sincronización con `origin/develop`** | `123` commits por detrás | **`0` commits por detrás** | Migraciones `001`–`105` y semillas `17/17` aplicadas limpiamente en PostgreSQL 16 + PostGIS |

---

## 2. Registro Técnico de Defectos

### BUG-H78-API-01 — Incompatibilidad de estado `EN_CURSO` vs `EN_EJECUCION` bloquea el cierre tras flujo real de terreno (`HU-30 -> HU-36 -> HU-78`)

- **Estado:** `CORREGIDO` (Verificado en Re-Test `2026-12-18 01:44`)
- **Severidad:** `CRÍTICA`
- **Commit de Resolución:** `fix(api): resolver defectos QA del cierre de prevencion (H78)`
- **Módulo / Archivos afectados:**
  - `src/modules/misiones/mision.repository.ts` (`aceptarMisionPatrullaRepo`)
  - `src/modules/misiones/__tests__/mision-aceptar.repository.test.ts`
  - `src/lib/db/migrations/105_evento_prevencion_cierre.ts`
- **Validación en Re-Test:**
  - `aceptarMisionPatrullaRepo` transiciona ahora `evento_prevencion.estado = 'EN_EJECUCION'` tanto en aceptación de **patrulla** como en aceptación de **cuadrilla** sobre misiones preventivas en estado `PLANIFICADA`.
  - La migración `105_evento_prevencion_cierre.ts` normaliza históricos (`EN_CURSO` o `PLANIFICADA` con misión preventiva `EN_CURSO` -> `EN_EJECUCION`) e impone `CHECK (estado IN ('PLANIFICADA', 'EN_EJECUCION', 'COMPLETADA', 'CANCELADA'))`.
  - **Evidencia en vivo (`PV-SUR-02` y `Cuadrilla H21 QA`):** Ambos flujos (`HU-30 -> HU-36 -> HU-78` y `HU-40 -> HU-78`) transicionaron el evento a `EN_EJECUCION` tras `POST /api/misiones/{id}/aceptar` y concluyeron exitosamente con `HTTP 200 OK` (`COMPLETADA`) en `POST /api/eventos-atp/prevencion/{id}/cerrar`, liberando `Patrulla Rápida Angachilla` y `Cuadrilla H21 QA` a `DISPONIBLE`.

---

### BUG-H78-API-02 — Sobrescritura de licencias/descansos a `disponible` y bloqueo persistente de `personal.disponible_terreno = false`

- **Estado:** `CORREGIDO` (Verificado en Re-Test `2026-12-18 01:43`)
- **Severidad:** `ALTA`
- **Commit de Resolución:** `fix(api): resolver defectos QA del cierre de prevencion (H78)`
- **Módulo / Archivos afectados:**
  - `src/modules/eventos-atp/evento-prevencion.repository.ts` (`actualizarEstadoPersonalLider`, líneas 70–93)
  - `src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.repository.test.ts`
- **Validación en Re-Test:**
  - `actualizarEstadoPersonalLider` eliminó cualquier mutación sobre `personal.disponible_terreno` y restringe las transiciones de liberación con `.where("estado_operativo", "=", "en_mision")`.
  - **Evidencia en vivo (`PV-H21-QA-01`):** Tras asignar vía `POST /recursos`, ambos integrantes conservaron `disponible_terreno = true`; tras fijar `patrullero2.h21@valdivia.cl` en `'licencia'` y cerrar el evento, `patrullero1.h21@valdivia.cl` retornó a `'disponible'`, **`patrullero2.h21@valdivia.cl` permaneció en `'licencia'`** y ambos conservaron `disponible_terreno = true`.

---

### BUG-H78-API-03 — Desviaciones en WebSocket (`emitirCuadrillaActualizada` aún duplica entregas multi-sala al Centro de Mando)

- **Estado:** `ABIERTO` (Parcialmente subsanado en Re-Test `2026-12-18 01:44`)
- **Severidad:** `ALTA`
- **Módulo / Archivos afectados:**
  - Corregidos: `src/modules/eventos-atp/evento-prevencion.service.ts` y `src/lib/socket/index.ts` (`SALAS_MAPA_OPERATIVO`, `emitirEventoASalas`, `notificarPatrullaActualizada`)
  - Pendiente: `src/lib/socket/index.ts` (`emitirCuadrillaActualizada`, líneas 630–636)
- **Avance verificado en Re-Test:**
  - `recurso:actualizado` emite DTO normalizado en `camelCase` (`recursoId`, `esIndividual`, `cantidadInventario`, `cantidadEnUso`, `cantidadDisponible`, `cantidadMinima`, `actualizadoEn`).
  - `punto_critico:actualizado` entrega coordenadas reales del punto crítico (`PC-ANG-01`: `-39.8456, -73.2389`) más `descripcion`, `tipoRiesgo`, `prioridad`, `activo` y `delegacionId`.
  - `SALAS_MAPA_OPERATIVO` incluye `"sala:encargados"` (`sockEnc` recibió `1` evento `punto_critico:actualizado`).
  - `emitirEventoASalas` deduplica mediante `io.to(roomsUnicas).emit(...)` y un único mensaje Redis Pub/Sub: `sockMulti` recibió exactamente `1` entrega de `prevencion:actualizada`, `patrulla:actualizada`, `mision:actualizada` y `punto_critico:actualizado`, y `3` entregas de `recurso:actualizado` (una por recurso).
  - `sockAnon` (sin JWT) recibió `0` eventos (`{}`).
- **Fallo remanente observado en Re-Test:**
  - Al cerrar un evento que libera una cuadrilla operativa (`Cuadrilla H21 QA`), **`emitirCuadrillaActualizada`** (`src/lib/socket/index.ts:630-636`) todavía invoca 5 veces `emitirEvento(room, "cuadrilla:actualizada", payload)` por separado (`operaciones`, `encargado`, `sala:encargados`, `supervisor`, `mapa`) en lugar de delegar a `emitirEventoASalas(...)`. En consecuencia, **`sockMulti` recibió `4` copias duplicadas de `cuadrilla:actualizada`**. *(Nota informativa secundaria: `notificarTelemetriaInactiva` registró `2` entregas en `sockMulti` debido a publicación dual instancia-local más Redis Pub/Sub bajo `emitirYPropagarPorRedis`).*

---

### BUG-H78-API-04 — Activos individuales degradados a `BAJO_STOCK`, falta de `FOR UPDATE` en patrullas, baja lógica y telemetría

- **Estado:** `CORREGIDO` (Verificado en Re-Test `2026-12-18 01:43`)
- **Severidad:** `MEDIA`
- **Commit de Resolución:** `fix(api): resolver defectos QA del cierre de prevencion (H78)`
- **Módulo / Archivos afectados:**
  - `src/modules/eventos-atp/evento-prevencion.repository.ts` (`liberarRecursoIndividualPrevencion`, `liberarReservaGranelPrevencion`, `buscarPatrullaParaBloqueo`, `obtenerRecursosParaBloqueo`)
  - `src/modules/eventos-atp/evento-prevencion.service.ts` (`cerrarEventoPrevencionService`, `calcularRestitucionPrevencion`)
  - `src/modules/eventos-atp/evento-prevencion.schema.ts` (`ConsumoRecursoCierrePrevencionSchema`, `patrullasLiberadas`)
- **Validación en Re-Test:**
  - Al cerrar `PREV-2026-9001`, el vehículo `Camioneta Toyota Hilux 4x4 Patrulla Norte` (`b1000000-...0001`, `es_individual=true`, `cantidad_inventario=1`, `cantidad_minima=1`) fue restituido con `estadoRecurso: "DISPONIBLE"` (sin degradarse a `BAJO_STOCK`).
  - Recurso con baja lógica (`d2100000-...0006`, `eliminado_en != null`, `NO_DISPONIBLE`) asignado en evento `EN_EJECUCION` (`PREV-ALFA-01`) no fue mutado y permaneció `NO_DISPONIBLE`.
  - `cerrarEventoPrevencionService` bloquea patrullas y cuadrillas con `FOR UPDATE` en orden lexicográfico de ID, normaliza UUIDs en `consumos` con `.trim().toLowerCase()` (validado con `UUID` en mayúsculas retornando `200 OK`), expone `patrullasLiberadas` plural manteniendo retrocompatibilidad con `patrullaLiberada`, e invoca `detenerTelemetriaUnidadService` limpiando la clave `telemetria:posicion:PATRULLA:...` y `telemetria:unidades_activas` en Redis (`1 -> 0`).

---

### BUG-H78-API-05 — Desfase con `origin/develop`, contrato OpenAPI, diccionario BD y tests de repositorio

- **Estado:** `CORREGIDO` (Verificado en Re-Test `2026-12-18 01:42`)
- **Severidad:** `ALTA`
- **Commit de Resolución:** `fix(api): resolver defectos QA del cierre de prevencion (H78)`
- **Módulo / Archivos afectados:**
  - `src/lib/openapi/index.ts` y `src/app/openapi.json/__tests__/route.test.ts`
  - `docs/database/README.md`
  - `src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.repository.test.ts`
- **Validación en Re-Test:**
  - Rama sincronizada a `0` commits detrás de `origin/develop` mediante `Merge branch 'develop' into feature/H78-cerrar-evento-prevencion` (`git rev-list --left-right --count origin/develop...origin/feature/H78-cerrar-evento-prevencion` = `0 7`), con migración renumerada a `105_evento_prevencion_cierre.ts` y aplicada junto a `17/17` semillas sin errores.
  - `GET /openapi.json` en vivo expone `requestBody.required: true` y `patrullasLiberadas` en `CerrarEventoPrevencionResponse`, validado por aserciones permanentes en `src/app/openapi.json/__tests__/route.test.ts`.
  - `docs/database/README.md` actualizado con columnas, índice `idx_evento_prevencion_cerrado_por`, estado `EN_EJECUCION` y migración `105`.
  - Añadido `evento-prevencion.cerrar.repository.test.ts` (`8/8` tests aprobados validando SQL compilado Kysely).

---

### BUG-H78-API-06 — Regresión post-merge: `data.evento.mision` y `data.evento.patrulla` devuelven `null` al cerrar el evento e impiden emitir `prevencion:actualizada` a la sala de la patrulla

- **Estado:** `ABIERTO`
- **Severidad:** `ALTA`
- **Módulo / Archivos afectados:**
  - `src/modules/eventos-atp/evento-prevencion.repository.ts` (`obtenerMisionYPatrullaDeEventoPrevencion`, líneas 700–718)
  - `src/modules/eventos-atp/evento-prevencion.service.ts` (`cerrarEventoPrevencionService`, líneas 1754–1799 y 1856–1859)
  - `src/lib/socket/index.ts` (`emitirEventoPrevencionActualizado`, línea 609)
- **Descripción técnica:** Durante el merge con `develop` (`Merge branch 'develop' into feature/H78-cerrar-evento-prevencion`), la función `obtenerMisionYPatrullaDeEventoPrevencion` incorporó el filtro `.where("m.estado", "in", ["PLANIFICADA", "DESPACHADA", "EN_CURSO"])`. Sin embargo, `cerrarEventoPrevencionService` primero cierra todas las misiones activas del evento a `'COMPLETADA'` (paso 5) y libera la patrulla a `'DISPONIBLE'` (paso 6), y posteriormente en el paso 9 (línea 1754) consulta `obtenerMisionYPatrullaDeEventoPrevencion(trx, eventoId)` para poblar `resultado.evento.mision` y `resultado.evento.patrulla`. Como la misión ya está `'COMPLETADA'`, la consulta retorna `undefined`. Este defecto no fue detectado por `evento-prevencion.cerrar.service.test.ts` porque dicha suite mockea `obtenerMisionYPatrullaDeEventoPrevencion` devolviendo una fila sintética en estado `COMPLETADA`/`DISPONIBLE`.
- **Impacto directo en producción:**
  1. La respuesta JSON de `POST /api/eventos-atp/prevencion/{id}/cerrar` devuelve `"mision": null` y `"patrulla": null` dentro de `data.evento`.
  2. Como `emitirEventoPrevencionActualizado({ ...resultado.evento, accion: "CERRADA" })` deriva la sala `patrulla:${payload.patrulla.id}` de ese objeto, el evento `prevencion:actualizada` deja de enviarse a la sala específica de la patrulla.
- **Pasos para reproducir:**
  1. Crear un evento preventivo con patrulla disponible (`POST /api/eventos-atp/prevencion`).
  2. Aceptar la misión (`POST /api/misiones/{misionId}/aceptar`).
  3. Cerrar el evento (`POST /api/eventos-atp/prevencion/{id}/cerrar`).
- **Resultado esperado:** `data.evento.mision` debe reflejar la misión recién cerrada (`estado: "COMPLETADA"`) y `data.evento.patrulla` la patrulla asociada (`estado: "DISPONIBLE"`), manteniendo la emisión de `prevencion:actualizada` hacia `patrulla:{patrullaId}`.
- **Resultado obtenido (`PREV-2026-9012`):** Respuesta `200 OK` retorna `"mision": null` y `"patrulla": null` en `data.evento` (pese a incluir `"misionesCerradas"` y `"patrullaLiberada"` fuera de `evento`).

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| BUG-H78-API-01 | Desbloqueo de cierre tras flujo real de terreno `HU-30 -> HU-36 -> HU-78` (patrulla) y `HU-40 -> HU-78` (cuadrilla) | Funcional / Flujo E2E | Integración | Crítica | Servidor activo en `:3001` con BD migrada hasta `105` y unidades `PV-SUR-02` y `Cuadrilla H21 QA` disponibles | Flujos `POST /prevencion` + `POST /misiones/{id}/aceptar` + `POST /prevencion/{id}/cerrar` con `Authorization: Bearer <Encargado>` | Al aceptar misión preventiva (`patrulla` o `cuadrilla`), el evento pasa a `EN_EJECUCION` y `/cerrar` responde `200 OK` (`COMPLETADA`) | Patrulla `PV-SUR-02` y `Cuadrilla H21 QA` pasaron evento a `EN_EJECUCION` y cerraron con `HTTP 200 OK` (`COMPLETADA`, unidades `DISPONIBLE`) | CORREGIDO | 2026-12-17 21:38 | 2026-12-18 01:44 | fix(api): resolver defectos QA del cierre de prevencion (H78) |
| BUG-H78-API-02 | Preservación de `'licencia'` y de `personal.disponible_terreno = true` al asignar y cerrar evento | Integridad BD / Regresión | Integración | Alta | Evento con `PV-H21-QA-01` asignada (`HU-33`), `patrullero1` en `en_mision` y `patrullero2` fijado en `licencia` | `POST /api/eventos-atp/prevencion/{id}/cerrar` con `Authorization: Bearer <Encargado>` | Solo integrantes en `'en_mision'` vuelven a `'disponible'`; `'licencia'` se preserva y `disponible_terreno` no se altera | `patrullero1` volvió a `'disponible'`, `patrullero2` conservó `'licencia'` y ambos mantuvieron `disponible_terreno = true` | CORREGIDO | 2026-12-17 21:39 | 2026-12-18 01:43 | fix(api): resolver defectos QA del cierre de prevencion (H78) |
| BUG-H78-API-03 | Normalización WebSocket y deduplicación multi-sala (`emitirCuadrillaActualizada` aún duplica `cuadrilla:actualizada` x4) | Tiempo Real / Seguridad | Integración | Alta | Clientes Socket.io conectados (`sockEnc` en `sala:encargados`, `sockMulti` en 5 salas del Centro de Mando, `sockAnon` sin JWT) al cerrar con patrulla y con cuadrilla | `POST /cerrar` en evento de patrulla sobre `PC-ANG-01` y en evento de `Cuadrilla H21 QA` | Payloads `camelCase` y coords reales de `PC-ANG-01`, `0` eventos a anónimos y `1` sola entrega por socket en todas las salas | `recurso:actualizado`, `punto_critico:actualizado`, `prevencion`, `patrulla`, `mision` y anónimo corregidos; `cuadrilla:actualizada` aún entrega `4` duplicados a `sockMulti` vía `emitirCuadrillaActualizada` | ABIERTO | 2026-12-17 21:40 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| BUG-H78-API-04 | Restitución `DISPONIBLE` de vehículo individual (`min=1`), `FOR UPDATE` en patrullas, exclusión de baja lógica, UUID mayúsculas y telemetría Redis | Integridad Inventario | Integración | Media | Evento `PREV-2026-9001` (`b1000000-...0001` con `inv=1,min=1`), recurso con `eliminado_en!=null` en `PREV-ALFA-01`, UUID en mayúsculas y clave telemetría Redis | `POST /cerrar` con Admin (`9001`), Encargado (`PREV-ALFA-01`), `consumos` en mayúsculas y clave `telemetria:posicion:PATRULLA:...` | Activo individual `DISPONIBLE`, soft-deleted intacto, UUID normalizado y telemetría eliminada de Redis | Vehículo `9001` restituido a `DISPONIBLE`; soft-deleted intacto (`NO_DISPONIBLE`); UUID mayúsculas `200 OK`; telemetría Redis limpiada (`1 -> 0`) | CORREGIDO | 2026-12-17 21:41 | 2026-12-18 01:43 | fix(api): resolver defectos QA del cierre de prevencion (H78) |
| BUG-H78-API-05 | Sincronización con `origin/develop` (`0` commits atrás), OpenAPI `requestBody.required=true`, `README.md` y tests de repositorio Kysely | Contrato / Documentación | Sistema | Alta | Rama sincronizada con `origin/develop`, BD migrada `001`–`105` y suite Vitest | `git rev-list`, `GET /openapi.json`, `docs/database/README.md` y `evento-prevencion.cerrar.repository.test.ts` | Rama a `0` commits detrás, `requestBody.required=true`, aserciones OpenAPI, `README.md` al día y tests Kysely aprobados | `0` commits detrás de `origin/develop`, `required: true`, `patrullasLiberadas` en OpenAPI, `README.md` con migración `105` y `8/8` tests en `cerrar.repository.test.ts` | CORREGIDO | 2026-12-17 21:46 | 2026-12-18 01:42 | fix(api): resolver defectos QA del cierre de prevencion (H78) |
| BUG-H78-API-06 | Regresión post-merge: `data.evento.mision` y `data.evento.patrulla` retornan `null` tras cerrar evento (`obtenerMisionYPatrullaDeEventoPrevencion`) | Contrato / Integración | Integración | Alta | Evento `PREV-2026-9012` con misión `MIS-2026-9106` y patrulla `PV-H21-QA-01` aceptada en terreno | `POST /api/eventos-atp/prevencion/{id}/cerrar` con `Authorization: Bearer <Encargado>` tras `POST /aceptar` | `data.evento.mision` (`COMPLETADA`) y `data.evento.patrulla` (`DISPONIBLE`) poblados en respuesta y emisión a sala `patrulla:{id}` | `POST /cerrar` responde `200 OK` pero con `"mision": null` y `"patrulla": null` en `data.evento` porque la query filtra misiones no completadas | ABIERTO | 2026-12-18 01:45 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| CP-H78-API-01 | Ejecución limpia y rollback idempotente de migración `105_evento_prevencion_cierre` | Esquema BD | Unitaria | Alta | BD PostgreSQL de pruebas disponible y entorno Vitest configurado | `npx vitest run src/lib/db/migrations/__tests__/105_evento_prevencion_cierre.test.ts` y `npm run db:migrate` | Columnas de cierre y restitución, normalización `EN_CURSO -> EN_EJECUCION`, CHECKs y permiso `prevencion:eventos:cerrar` creados y reversibles | `4/4` tests unitarios aprobados y migración `001`–`105` + `17/17` seeds aplicados sin errores en `sgrai_qa_h78` | APROBADO | 2026-12-17 21:35 | 2026-12-18 01:41 | feat(db): agregar migracion 101 de cierre de evento de prevencion y permiso prevencion:eventos:cerrar (H78) |
| CP-H78-API-02 | Rechazo de autenticación sin cabecera Bearer o con JWT inválido (`401 Unauthorized`) | Seguridad | Integración | Crítica | API operativa en `:3001` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar` sin cabecera `Authorization` y con token inválido | Respuesta `401 Unauthorized` bloqueando acceso anónimo o corrupto | `401 Unauthorized` confirmado en ejecución en vivo y en suite `cerrar/__tests__/route.test.ts` | APROBADO | 2026-12-17 21:48 | 2026-12-18 01:43 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-03 | Validación RBAC para roles sin permiso `prevencion:eventos:cerrar` (`403 Forbidden`) | Seguridad / RBAC | Integración | Crítica | Tokens válidos de `Call Center`, `Supervisor`, `Patrulla` y `Delegado` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar` con JWT de cada rol no autorizado | Respuesta `403 Forbidden` indicando ausencia del permiso `prevencion:eventos:cerrar` | `403 Forbidden` confirmado en los 4 perfiles durante el Re-Test en vivo | APROBADO | 2026-12-17 21:48 | 2026-12-18 01:43 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-04 | Autorización RBAC válida para `Encargado` y `Administrador` | Seguridad / RBAC | Integración | Alta | Tokens válidos de `encargado@valdivia.cl` y `admin@valdivia.cl`; eventos en estado `EN_EJECUCION` | `POST /api/eventos-atp/prevencion/{id}/cerrar` con JWT de Encargado y Administrador y payload válido | Cierre autorizado con respuesta `200 OK` | Ambos roles autorizados correctamente y ejecutaron cierres `200 OK` en Ronda 2 | APROBADO | 2026-12-17 21:41 | 2026-12-18 01:43 | feat(db): agregar migracion 101 de cierre de evento de prevencion y permiso prevencion:eventos:cerrar (H78) |
| CP-H78-API-05 | Validación de parámetro `:id` no UUID (`400 Bad Request`) | Validación Entrada | Integración | Media | Token `Encargado` válido | `POST /api/eventos-atp/prevencion/no-es-uuid/cerrar` con `Authorization: Bearer <Encargado>` y payload válido | Respuesta `400 Bad Request` con error en campo `id` | `400 Bad Request` verificado en vivo (Ronda 1) y cubierto en `cerrar/__tests__/route.test.ts` (Ronda 2) | APROBADO | 2026-12-17 21:48 | 2026-12-18 01:41 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-06 | Validación de body ausente, JSON malformado, arreglo JSON y `resumenCierre` menor a 10 caracteres | Validación Entrada | Integración | Alta | Token `Encargado` válido | Payloads `{malformed`, `[1,2,3]`, `{"resumenCierre":"Corto"}` y `{"resumenCierre":"     abc     "}` sobre `/cerrar` | Respuestas `400 Bad Request` rechazando formato o longitud insuficiente tras `.trim()` | `400 Bad Request` confirmado en vivo (Ronda 1) y cubierto en unit tests de ruta/servicio (Ronda 2) | APROBADO | 2026-12-17 21:37 | 2026-12-18 01:41 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-07 | Validación de `consumos` duplicados y negativos en esquema Zod (`400 Bad Request`) | Validación Entrada | Integración | Media | Token `Encargado` válido | `consumos` con mismo `recursoId` repetido y caso separado con `cantidadConsumida: -1` | Respuesta `400 Bad Request` en ambos casos antes de mutar BD | `400 Bad Request` confirmado en vivo (Ronda 1) y validado en `evento-prevencion.cerrar.service.test.ts` (Ronda 2) | APROBADO | 2026-12-17 21:37 | 2026-12-18 01:41 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-08 | Rechazo de evento inexistente y evento con baja lógica `eliminado_en` (`404 Not Found`) | Funcional / Negocio | Integración | Alta | Token `Encargado` válido; UUID inexistente y evento con `eliminado_en=NOW()` | `POST /cerrar` contra `99999999-9999-4999-8999-999999999999` y evento eliminado lógicamente | Respuesta `404 Not Found` (`El evento de prevención indicado no fue encontrado.`) | `404 Not Found` confirmado en vivo (Ronda 1) y revalidado en `cerrar.repository.test.ts` / `cerrar.service.test.ts` (Ronda 2) | APROBADO | 2026-12-17 21:48 | 2026-12-18 01:41 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-09 | Bloqueo de transición desde estados inválidos (`PLANIFICADA`, `COMPLETADA`, `CANCELADA`) y re-cierre (`409 Conflict`) | Reglas de Negocio | Integración | Crítica | Eventos semilla en estado `PLANIFICADA`, `COMPLETADA`, `CANCELADA` y evento recién cerrado | `POST /api/eventos-atp/prevencion/{id}/cerrar` con payload válido en cada estado | Respuesta `409 Conflict` preservando el estado previo en BD | `409 Conflict` revalidado en concurrencia/re-cierre (Ronda 2) y en los 3 estados semilla (Ronda 1) | APROBADO | 2026-12-17 21:48 | 2026-12-18 01:43 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-10 | Rechazo de consumo mayor a cantidad asignada en recurso a granel (`400 Bad Request`) | Reglas de Negocio | Integración | Alta | Evento `EN_EJECUCION` con `Sacos de Arena EST` | `consumos` con `cantidadConsumida` superior a `cantidadAsignada` | Respuesta `400 Bad Request` sin modificar inventarios | `400 Bad Request` verificado en vivo (Ronda 1) y en `evento-prevencion.cerrar.service.test.ts` (Ronda 2) | APROBADO | 2026-12-17 21:48 | 2026-12-18 01:41 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-11 | Rechazo de consumo > 0 sobre activo individual y de recurso no asignado al evento (`400 Bad Request`) | Reglas de Negocio | Integración | Alta | Evento `EN_EJECUCION` con `Motobomba Caudal 4 pulgadas` (`es_individual=true`) | `consumos` con `cantidadConsumida: 1` sobre activo individual y con `recursoId` no asignado | Respuesta `400 Bad Request` exigiendo restitución íntegra o rechazando recurso ajeno | `400 Bad Request` verificado en vivo (Ronda 1) y en `evento-prevencion.cerrar.service.test.ts` (Ronda 2) | APROBADO | 2026-12-17 21:48 | 2026-12-18 01:41 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-12 | Cierre exitoso Happy Path: restitución parcial de granel, consumo total por omisión e integridad de activo individual | Funcional / Integridad BD | Integración | Crítica | Evento `EN_EJECUCION` con `Sacos de Arena EST`, `Motosierras de despeje EST`, `Motobomba Caudal 4 pulgadas` y `PV-H21-QA-01` | `POST /cerrar` enviando `consumos` de `Sacos` (parcial) y omitiendo `Motosierras` | Evento `COMPLETADA`, devolución exacta de remanente e integridad de activos individuales | `200 OK` reconfirmado en Ronda 2 sobre `PREV-2026-9007`, `PREV-2026-9006` y `PREV-2026-9012` con balances exactos en BD | APROBADO | 2026-12-17 21:40 | 2026-12-18 01:45 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-13 | Persistencia de metadatos de cierre en BD y consulta de detalle (`GET /api/eventos-atp/prevencion/[id]`) | Funcional / Contrato | Integración | Alta | Evento recién cerrado mediante `POST /cerrar` | `GET /api/eventos-atp/prevencion/{id}` con `Authorization: Bearer <Encargado>` | Respuesta `200 OK` exponiendo `estado='COMPLETADA'`, `fechaCierre`, `observacionesCierre` y `cerradoPorId` | Atributos persistidos y retornados en respuesta de cierre (`PREV-2026-9012`) y en `GET` de detalle | APROBADO | 2026-12-17 21:40 | 2026-12-18 01:45 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-14 | Control de concurrencia ante cierres simultáneos (`Promise.all` con bloqueo `FOR UPDATE`) | Concurrencia / Atomicidad | Integración | Crítica | Evento `EN_EJECUCION` único y dos peticiones simultáneas `POST /cerrar` | `Promise.all([POST /cerrar, POST /cerrar])` con `Authorization: Bearer <Encargado>` y payload válido | Exactamente una solicitud responde `200 OK` y la otra `409 Conflict`, sin doble restitución | Reconfirmado en Ronda 2 sobre `PREV-2026-9007`: `1x HTTP 200 OK` y `1x HTTP 409 Conflict` | APROBADO | 2026-12-17 21:40 | 2026-12-18 01:43 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-15 | Liberación de cuadrilla operativa (`CUADRILLA`) y regreso de delegado a `'disponible'` | Funcional / Integridad BD | Integración | Alta | Evento con `Cuadrilla H21 QA` aceptada en `EN_EJECUCION` y delegado `delegado.h21@valdivia.cl` | `POST /api/eventos-atp/prevencion/{id}/cerrar` con `Authorization: Bearer <Encargado>` | Cuadrilla transiciona a `DISPONIBLE`, misión a `COMPLETADA` y delegado a `'disponible'` | Reconfirmado en Ronda 2: `200 OK`, `cuadrillasLiberadas: [Cuadrilla H21 QA -> DISPONIBLE]` y delegado en `'disponible'` | APROBADO | 2026-12-17 21:41 | 2026-12-18 01:44 | fix(api): resolver defectos QA del cierre de prevencion (H78) |
| CP-H78-API-16 | Protección de recursos `EN_MANTENCION` y de unidades con otras misiones activas simultáneas | Reglas de Negocio | Integración | Alta | Unidades con otras misiones activas (`PV-H38-01` / `Cuadrilla EST Vías` en semillas) y recurso en `EN_MANTENCION` | `POST /cerrar` sobre `PREV-2026-9006` (`PV-H38-01`) y `PREV-2026-9002` (`Cuadrilla EST Vías`) | Unidades con otras misiones activas NO transicionan a `DISPONIBLE`; recurso en `EN_MANTENCION` preserva estado | Reconfirmado en Ronda 2: `patrullasLiberadas: []` en `PV-H38-01` y `cuadrillasLiberadas: []` en `Cuadrilla EST Vías` por misiones activas concurrentes | APROBADO | 2026-12-17 21:42 | 2026-12-18 01:43 | test(api): cubrir restitucion de recursos, liberacion de unidades y cierre de prevencion (H78) |
| CP-H78-API-17 | Ejecución de pruebas automatizadas dirigidas de HU-78 (`migración 105`, `repositorio`, `servicio`, `ruta`, `misiones`, `sockets` y `OpenAPI`) | Regresión / Unitaria | Unitaria | Alta | Entorno Node/Vitest instalado | `npx vitest run -t "(H78)"` y ejecución de los 7 archivos impactados | Ejecución completa sin fallos ni advertencias bloqueantes | `5/5` archivos (`43/43` tests) en `-t "(H78)"` y `7/7` archivos completos (`76/76` tests) aprobados en Ronda 2 | APROBADO | 2026-12-17 21:47 | 2026-12-18 01:46 | fix(api): resolver defectos QA del cierre de prevencion (H78) |
| CP-H78-API-18 | Verificación estática integral y build de producción (`lint`, `typegen`, `tsc`, `build` y suite completa Vitest) | Calidad Estática / Build | Sistema | Alta | Dependencias instaladas tras merge con `origin/develop` | `npm test && npm run lint && npx next typegen && npx tsc --noEmit && npm run build` | Todas las herramientas concluyen con código `0` y las `39` rutas compilan | `222/222` archivos (`1982/1982` tests), ESLint, `next typegen`, `tsc --noEmit` y `next build` (`39/39` páginas) aprobados en Ronda 2 | APROBADO | 2026-12-17 21:47 | 2026-12-18 01:42 | fix(api): resolver defectos QA del cierre de prevencion (H78) |

---

## 4. Bloque TSV Consolidado

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H78-API-01	Desbloqueo de cierre tras flujo real de terreno HU-30 -> HU-36 -> HU-78 (patrulla) y HU-40 -> HU-78 (cuadrilla)	Funcional / Flujo E2E	Integración	Crítica	Servidor activo en :3001 con BD migrada hasta 105 y unidades PV-SUR-02 y Cuadrilla H21 QA disponibles	Flujos POST /prevencion + POST /misiones/{id}/aceptar + POST /prevencion/{id}/cerrar con Authorization Bearer Encargado	Al aceptar misión preventiva (patrulla o cuadrilla), el evento pasa a EN_EJECUCION y /cerrar responde 200 OK (COMPLETADA)	Patrulla PV-SUR-02 y Cuadrilla H21 QA pasaron evento a EN_EJECUCION y cerraron con HTTP 200 OK (COMPLETADA, unidades DISPONIBLE)	CORREGIDO	2026-12-17 21:38	2026-12-18 01:44	fix(api): resolver defectos QA del cierre de prevencion (H78)
BUG-H78-API-02	Preservación de 'licencia' y de personal.disponible_terreno = true al asignar y cerrar evento	Integridad BD / Regresión	Integración	Alta	Evento con PV-H21-QA-01 asignada (HU-33), patrullero1 en en_mision y patrullero2 fijado en licencia	POST /api/eventos-atp/prevencion/{id}/cerrar con Authorization Bearer Encargado	Solo integrantes en 'en_mision' vuelven a 'disponible'; 'licencia' se preserva y disponible_terreno no se altera	patrullero1 volvió a 'disponible', patrullero2 conservó 'licencia' y ambos mantuvieron disponible_terreno = true	CORREGIDO	2026-12-17 21:39	2026-12-18 01:43	fix(api): resolver defectos QA del cierre de prevencion (H78)
BUG-H78-API-03	Normalización WebSocket y deduplicación multi-sala (emitirCuadrillaActualizada aún duplica cuadrilla:actualizada x4)	Tiempo Real / Seguridad	Integración	Alta	Clientes Socket.io conectados (sockEnc en sala:encargados, sockMulti en 5 salas del Centro de Mando, sockAnon sin JWT) al cerrar con patrulla y con cuadrilla	POST /cerrar en evento de patrulla sobre PC-ANG-01 y en evento de Cuadrilla H21 QA	Payloads camelCase y coords reales de PC-ANG-01, 0 eventos a anónimos y 1 sola entrega por socket en todas las salas	recurso:actualizado, punto_critico:actualizado, prevencion, patrulla, mision y anónimo corregidos; cuadrilla:actualizada aún entrega 4 duplicados a sockMulti vía emitirCuadrillaActualizada	ABIERTO	2026-12-17 21:40	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H78-API-04	Restitución DISPONIBLE de vehículo individual (min=1), FOR UPDATE en patrullas, exclusión de baja lógica, UUID mayúsculas y telemetría Redis	Integridad Inventario	Integración	Media	Evento PREV-2026-9001 (b1000000-...0001 con inv=1,min=1), recurso con eliminado_en!=null en PREV-ALFA-01, UUID en mayúsculas y clave telemetría Redis	POST /cerrar con Admin (9001), Encargado (PREV-ALFA-01), consumos en mayúsculas y clave telemetria:posicion:PATRULLA:...	Activo individual DISPONIBLE, soft-deleted intacto, UUID normalizado y telemetría eliminada de Redis	Vehículo 9001 restituido a DISPONIBLE; soft-deleted intacto (NO_DISPONIBLE); UUID mayúsculas 200 OK; telemetría Redis limpiada (1 -> 0)	CORREGIDO	2026-12-17 21:41	2026-12-18 01:43	fix(api): resolver defectos QA del cierre de prevencion (H78)
BUG-H78-API-05	Sincronización con origin/develop (0 commits atrás), OpenAPI requestBody.required=true, README.md y tests de repositorio Kysely	Contrato / Documentación	Sistema	Alta	Rama sincronizada con origin/develop, BD migrada 001–105 y suite Vitest	git rev-list, GET /openapi.json, docs/database/README.md y evento-prevencion.cerrar.repository.test.ts	Rama a 0 commits detrás, requestBody.required=true, aserciones OpenAPI, README.md al día y tests Kysely aprobados	0 commits detrás de origin/develop, required: true, patrullasLiberadas en OpenAPI, README.md con migración 105 y 8/8 tests en cerrar.repository.test.ts	CORREGIDO	2026-12-17 21:46	2026-12-18 01:42	fix(api): resolver defectos QA del cierre de prevencion (H78)
BUG-H78-API-06	Regresión post-merge: data.evento.mision y data.evento.patrulla retornan null tras cerrar evento (obtenerMisionYPatrullaDeEventoPrevencion)	Contrato / Integración	Integración	Alta	Evento PREV-2026-9012 con misión MIS-2026-9106 y patrulla PV-H21-QA-01 aceptada en terreno	POST /api/eventos-atp/prevencion/{id}/cerrar con Authorization Bearer Encargado tras POST /aceptar	data.evento.mision (COMPLETADA) y data.evento.patrulla (DISPONIBLE) poblados en respuesta y emisión a sala patrulla:{id}	POST /cerrar responde 200 OK pero con "mision": null y "patrulla": null en data.evento porque la query filtra misiones no completadas	ABIERTO	2026-12-18 01:45	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H78-API-01	Ejecución limpia y rollback idempotente de migración 105_evento_prevencion_cierre	Esquema BD	Unitaria	Alta	BD PostgreSQL de pruebas disponible y entorno Vitest configurado	npx vitest run src/lib/db/migrations/__tests__/105_evento_prevencion_cierre.test.ts y npm run db:migrate	Columnas de cierre y restitución, normalización EN_CURSO -> EN_EJECUCION, CHECKs y permiso prevencion:eventos:cerrar creados y reversibles	4/4 tests unitarios aprobados y migración 001–105 + 17/17 seeds aplicados sin errores en sgrai_qa_h78	APROBADO	2026-12-17 21:35	2026-12-18 01:41	feat(db): agregar migracion 101 de cierre de evento de prevencion y permiso prevencion:eventos:cerrar (H78)
CP-H78-API-02	Rechazo de autenticación sin cabecera Bearer o con JWT inválido (401 Unauthorized)	Seguridad	Integración	Crítica	API operativa en :3001	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar sin cabecera Authorization y con token inválido	Respuesta 401 Unauthorized bloqueando acceso anónimo o corrupto	401 Unauthorized confirmado en ejecución en vivo y en suite cerrar/__tests__/route.test.ts	APROBADO	2026-12-17 21:48	2026-12-18 01:43	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-03	Validación RBAC para roles sin permiso prevencion:eventos:cerrar (403 Forbidden)	Seguridad / RBAC	Integración	Crítica	Tokens válidos de Call Center, Supervisor, Patrulla y Delegado	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar con JWT de cada rol no autorizado	Respuesta 403 Forbidden indicando ausencia del permiso prevencion:eventos:cerrar	403 Forbidden confirmado en los 4 perfiles durante el Re-Test en vivo	APROBADO	2026-12-17 21:48	2026-12-18 01:43	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-04	Autorización RBAC válida para Encargado y Administrador	Seguridad / RBAC	Integración	Alta	Tokens válidos de encargado@valdivia.cl y admin@valdivia.cl; eventos en estado EN_EJECUCION	POST /api/eventos-atp/prevencion/{id}/cerrar con JWT de Encargado y Administrador y payload válido	Cierre autorizado con respuesta 200 OK	Ambos roles autorizados correctamente y ejecutaron cierres 200 OK en Ronda 2	APROBADO	2026-12-17 21:41	2026-12-18 01:43	feat(db): agregar migracion 101 de cierre de evento de prevencion y permiso prevencion:eventos:cerrar (H78)
CP-H78-API-05	Validación de parámetro :id no UUID (400 Bad Request)	Validación Entrada	Integración	Media	Token Encargado válido	POST /api/eventos-atp/prevencion/no-es-uuid/cerrar con Authorization Bearer Encargado y payload válido	Respuesta 400 Bad Request con error en campo id	400 Bad Request verificado en vivo (Ronda 1) y cubierto en cerrar/__tests__/route.test.ts (Ronda 2)	APROBADO	2026-12-17 21:48	2026-12-18 01:41	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-06	Validación de body ausente, JSON malformado, arreglo JSON y resumenCierre menor a 10 caracteres	Validación Entrada	Integración	Alta	Token Encargado válido	Payloads {malformed, [1,2,3], {"resumenCierre":"Corto"} y {"resumenCierre":"     abc     "} sobre /cerrar	Respuestas 400 Bad Request rechazando formato o longitud insuficiente tras .trim()	400 Bad Request confirmado en vivo (Ronda 1) y cubierto en unit tests de ruta/servicio (Ronda 2)	APROBADO	2026-12-17 21:37	2026-12-18 01:41	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-07	Validación de consumos duplicados y negativos en esquema Zod (400 Bad Request)	Validación Entrada	Integración	Media	Token Encargado válido	consumos con mismo recursoId repetido y caso separado con cantidadConsumida: -1	Respuesta 400 Bad Request en ambos casos antes de mutar BD	400 Bad Request confirmado en vivo (Ronda 1) y validado en evento-prevencion.cerrar.service.test.ts (Ronda 2)	APROBADO	2026-12-17 21:37	2026-12-18 01:41	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-08	Rechazo de evento inexistente y evento con baja lógica eliminado_en (404 Not Found)	Funcional / Negocio	Integración	Alta	Token Encargado válido; UUID inexistente y evento con eliminado_en=NOW()	POST /cerrar contra 99999999-9999-4999-8999-999999999999 y evento eliminado lógicamente	Respuesta 404 Not Found (El evento de prevención indicado no fue encontrado.)	404 Not Found confirmado en vivo (Ronda 1) y revalidado en cerrar.repository.test.ts / cerrar.service.test.ts (Ronda 2)	APROBADO	2026-12-17 21:48	2026-12-18 01:41	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-09	Bloqueo de transición desde estados inválidos (PLANIFICADA, COMPLETADA, CANCELADA) y re-cierre (409 Conflict)	Reglas de Negocio	Integración	Crítica	Eventos semilla en estado PLANIFICADA, COMPLETADA, CANCELADA y evento recién cerrado	POST /api/eventos-atp/prevencion/{id}/cerrar con payload válido en cada estado	Respuesta 409 Conflict preservando el estado previo en BD	409 Conflict revalidado en concurrencia/re-cierre (Ronda 2) y en los 3 estados semilla (Ronda 1)	APROBADO	2026-12-17 21:48	2026-12-18 01:43	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-10	Rechazo de consumo mayor a cantidad asignada en recurso a granel (400 Bad Request)	Reglas de Negocio	Integración	Alta	Evento EN_EJECUCION con Sacos de Arena EST	consumos con cantidadConsumida superior a cantidadAsignada	Respuesta 400 Bad Request sin modificar inventarios	400 Bad Request verificado en vivo (Ronda 1) y en evento-prevencion.cerrar.service.test.ts (Ronda 2)	APROBADO	2026-12-17 21:48	2026-12-18 01:41	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-11	Rechazo de consumo > 0 sobre activo individual y de recurso no asignado al evento (400 Bad Request)	Reglas de Negocio	Integración	Alta	Evento EN_EJECUCION con Motobomba Caudal 4 pulgadas (es_individual=true)	consumos con cantidadConsumida: 1 sobre activo individual y con recursoId no asignado	Respuesta 400 Bad Request exigiendo restitución íntegra o rechazando recurso ajeno	400 Bad Request verificado en vivo (Ronda 1) y en evento-prevencion.cerrar.service.test.ts (Ronda 2)	APROBADO	2026-12-17 21:48	2026-12-18 01:41	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-12	Cierre exitoso Happy Path: restitución parcial de granel, consumo total por omisión e integridad de activo individual	Funcional / Integridad BD	Integración	Crítica	Evento EN_EJECUCION con Sacos de Arena EST, Motosierras de despeje EST, Motobomba Caudal 4 pulgadas y PV-H21-QA-01	POST /cerrar enviando consumos de Sacos (parcial) y omitiendo Motosierras	Evento COMPLETADA, devolución exacta de remanente e integridad de activos individuales	200 OK reconfirmado en Ronda 2 sobre PREV-2026-9007, PREV-2026-9006 y PREV-2026-9012 con balances exactos en BD	APROBADO	2026-12-17 21:40	2026-12-18 01:45	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-13	Persistencia de metadatos de cierre en BD y consulta de detalle (GET /api/eventos-atp/prevencion/[id])	Funcional / Contrato	Integración	Alta	Evento recién cerrado mediante POST /cerrar	GET /api/eventos-atp/prevencion/{id} con Authorization Bearer Encargado	Respuesta 200 OK exponiendo estado='COMPLETADA', fechaCierre, observacionesCierre y cerradoPorId	Atributos persistidos y retornados en respuesta de cierre (PREV-2026-9012) y en GET de detalle	APROBADO	2026-12-17 21:40	2026-12-18 01:45	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-14	Control de concurrencia ante cierres simultáneos (Promise.all con bloqueo FOR UPDATE)	Concurrencia / Atomicidad	Integración	Crítica	Evento EN_EJECUCION único y dos peticiones simultáneas POST /cerrar	Promise.all([POST /cerrar, POST /cerrar]) con Authorization Bearer Encargado y payload válido	Exactamente una solicitud responde 200 OK y la otra 409 Conflict, sin doble restitución	Reconfirmado en Ronda 2 sobre PREV-2026-9007: 1x HTTP 200 OK y 1x HTTP 409 Conflict	APROBADO	2026-12-17 21:40	2026-12-18 01:43	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-15	Liberación de cuadrilla operativa (CUADRILLA) y regreso de delegado a 'disponible'	Funcional / Integridad BD	Integración	Alta	Evento con Cuadrilla H21 QA aceptada en EN_EJECUCION y delegado delegado.h21@valdivia.cl	POST /api/eventos-atp/prevencion/{id}/cerrar con Authorization Bearer Encargado	Cuadrilla transiciona a DISPONIBLE, misión a COMPLETADA y delegado a 'disponible'	Reconfirmado en Ronda 2: 200 OK, cuadrillasLiberadas: [Cuadrilla H21 QA -> DISPONIBLE] y delegado en 'disponible'	APROBADO	2026-12-17 21:41	2026-12-18 01:44	fix(api): resolver defectos QA del cierre de prevencion (H78)
CP-H78-API-16	Protección de recursos EN_MANTENCION y de unidades con otras misiones activas simultáneas	Reglas de Negocio	Integración	Alta	Unidades con otras misiones activas (PV-H38-01 / Cuadrilla EST Vías en semillas) y recurso en EN_MANTENCION	POST /cerrar sobre PREV-2026-9006 (PV-H38-01) y PREV-2026-9002 (Cuadrilla EST Vías)	Unidades con otras misiones activas NO transicionan a DISPONIBLE; recurso en EN_MANTENCION preserva estado	Reconfirmado en Ronda 2: patrullasLiberadas: [] en PV-H38-01 y cuadrillasLiberadas: [] en Cuadrilla EST Vías por misiones activas concurrentes	APROBADO	2026-12-17 21:42	2026-12-18 01:43	test(api): cubrir restitucion de recursos, liberacion de unidades y cierre de prevencion (H78)
CP-H78-API-17	Ejecución de pruebas automatizadas dirigidas de HU-78 (migración 105, repositorio, servicio, ruta, misiones, sockets y OpenAPI)	Regresión / Unitaria	Unitaria	Alta	Entorno Node/Vitest instalado	npx vitest run -t "(H78)" y ejecución de los 7 archivos impactados	Ejecución completa sin fallos ni advertencias bloqueantes	5/5 archivos (43/43 tests) en -t "(H78)" y 7/7 archivos completos (76/76 tests) aprobados en Ronda 2	APROBADO	2026-12-17 21:47	2026-12-18 01:46	fix(api): resolver defectos QA del cierre de prevencion (H78)
CP-H78-API-18	Verificación estática integral y build de producción (lint, typegen, tsc, build y suite completa Vitest)	Calidad Estática / Build	Sistema	Alta	Dependencias instaladas tras merge con origin/develop	npm test && npm run lint && npx next typegen && npx tsc --noEmit && npm run build	Todas las herramientas concluyen con código 0 y las 39 rutas compilan	222/222 archivos (1982/1982 tests), ESLint, next typegen, tsc --noEmit y next build (39/39 páginas) aprobados en Ronda 2	APROBADO	2026-12-17 21:47	2026-12-18 01:42	fix(api): resolver defectos QA del cierre de prevencion (H78)
```

---

## 5. Guía de Ejecución Replicable Paso a Paso

### 5.1. Pruebas Automatizadas (Vitest, ESLint, TypeScript y Build — Re-Test)

```bash
# 1. Ejecutar los casos filtrados por etiqueta (H78)
npx vitest run -t "(H78)"

# Resultado observado:
#  ✓ src/app/api/eventos-atp/prevencion/[id]/cerrar/__tests__/route.test.ts (10 tests)
#  ✓ src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.service.test.ts (20 tests)
#  ✓ src/lib/socket/__tests__/socket-rooms.test.ts (13 tests | 12 skipped)
#  ✓ src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.repository.test.ts (8 tests)
#  ✓ src/lib/db/migrations/__tests__/105_evento_prevencion_cierre.test.ts (4 tests)
#  Test Files  5 passed | 217 skipped (222)
#       Tests  43 passed | 1939 skipped (1982)

# 2. Ejecutar las 7 suites completas impactadas por HU-78
npx vitest run \
  src/app/api/eventos-atp/prevencion/[id]/cerrar \
  src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.repository.test.ts \
  src/lib/db/migrations/__tests__/105_evento_prevencion_cierre.test.ts \
  src/modules/misiones/__tests__/mision-aceptar.repository.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
# Resultado observado: Test Files 7 passed (7) | Tests 76 passed (76)

# 3. Ejecutar suite completa, linter, generación de tipos Next.js, TypeScript y build de producción
npm test && npm run lint && npx next typegen && npx tsc --noEmit && npm run build
# Resultado observado:
# Vitest: Test Files 222 passed (222) | Tests 1982 passed (1982) en 13.60s
# ESLint, next typegen, tsc --noEmit y next build (39/39 páginas): código de salida 0
```

### 5.2. Preparación de Base de Datos Aislada y Arranque del Servidor

```bash
docker exec grupo1_postgres psql -U sgrai -d postgres -c "CREATE DATABASE sgrai_qa_h78;"
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h78" npm run db:migrate
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h78" npm run db:seed
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h78" \
  REDIS_URL="redis://localhost:6001" PORT=3001 NODE_ENV=production npx tsx src/server.ts
```

### 5.3. Verificación cURL Post-Corrección del Flujo `HU-30 -> HU-36 -> HU-78` y Detección de `BUG-H78-API-06`

```bash
BASE="http://localhost:3001"

TOKEN_ENC=$(curl -s -X POST "$BASE/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")

TOKEN_PAT=$(curl -s -X POST "$BASE/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"patrullero1.h21@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")

# 1. Crear evento preventivo con despacho inmediato de patrulla (HU-30)
CREATE_OUT=$(curl -s -X POST "$BASE/api/eventos-atp/prevencion" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"nombre":"ReTest CURL HU-30 HU-36 HU-78","descripcion":"Evento con patrulla y verificacion post-aceptacion","sector":"Angachilla","direccionTexto":"Av. Simpson 300","prioridad":"ALTA","delegacionId":"30000000-0000-4000-8000-000000000002","puntoCriticoId":"40000000-0000-4000-8000-000000000001","latitud":-39.8456,"longitud":-73.2389,"patrullaId":"e2100000-0000-4000-8000-000000000001","recursos":[{"recursoId":"e1e10000-0000-4000-8000-000000000010","cantidad":4},{"recursoId":"d2100000-0000-4000-8000-000000000004","cantidad":1}]}')

read EV_ID MIS_ID EV_COD <<< $(echo "$CREATE_OUT" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')).data; console.log(d.id, d.mision.id, d.codigo);")

# 2. Aceptar misión preventiva en terreno (HU-36) -> evento pasa a EN_EJECUCION
curl -s -i -X POST "$BASE/api/misiones/$MIS_ID/aceptar" \
  -H "Authorization: Bearer $TOKEN_PAT" \
  -H "Content-Type: application/json" \
  -d "{}"

# 3. Declarar concluido el evento de prevención (HU-78)
curl -s -i -X POST "$BASE/api/eventos-atp/prevencion/$EV_ID/cerrar" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Re-test exitoso tras aceptacion de mision en terreno.","consumos":[{"recursoId":"e1e10000-0000-4000-8000-000000000010","cantidadConsumida":1}]}'
```

Respuestas reales obtenidas (`PREV-2026-9012` / `MIS-2026-9106`):

```json
HTTP/1.1 200 OK
{"message":"Misión aceptada exitosamente. La patrulla se encuentra en trayecto para iniciar la evaluación.","data":{"mision":{"id":"0e716cb6-5c45-4bb1-9433-af8a59fc594a","codigo":"MIS-2026-9106","titulo":"ReTest CURL HU-30 HU-36 HU-78","descripcion":"Evento con patrulla y verificacion post-aceptacion","tipoMision":"PREVENCION","estado":"EN_CURSO","prioridad":"ALTA","incidenteId":null,"patrullaId":"e2100000-0000-4000-8000-000000000001","fechaInicio":"2026-12-18T04:45:14.857Z","actualizadoEn":"2026-12-18T04:45:14.857Z"},"patrulla":{"id":"e2100000-0000-4000-8000-000000000001","nombre":"Patrulla Rápida H21-01","estado":"EN_PREVENCION"},"incidente":null,"hito":{"id":"a4cb20e5-a9b8-46fc-9d31-04b818f3c49e","misionId":"0e716cb6-5c45-4bb1-9433-af8a59fc594a","hito":"MISION_ACEPTADA","descripcion":"Misión Aceptada por Patrulla","registradoPorId":"b2100000-0000-4000-8000-000000000004","latitud":null,"longitud":null,"creadoEn":"2026-12-18T04:45:14.857Z"}}}

HTTP/1.1 200 OK
{"message":"Evento de prevención finalizado exitosamente.","data":{"evento":{"id":"9b236cbd-851c-4489-9373-74d06fc16274","codigo":"PREV-2026-9012","nombre":"ReTest CURL HU-30 HU-36 HU-78","descripcion":"Evento con patrulla y verificacion post-aceptacion","sector":"Angachilla","direccionTexto":"Av. Simpson 300","prioridad":"ALTA","estado":"COMPLETADA","latitud":-39.8456,"longitud":-73.2389,"puntoCritico":{"id":"40000000-0000-4000-8000-000000000001","codigo":"PC-ANG-01","nombre":"Sector Humedal Angachilla - Pasaje Los Robles"},"delegacion":{"id":"30000000-0000-4000-8000-000000000002","codigo":"DEL_SUR","nombre":"Delegación Municipal Sur"},"mision":null,"patrulla":null,"recursos":[{"recursoId":"d2100000-0000-4000-8000-000000000004","nombre":"Motobomba Caudal 4 pulgadas","cantidadAsignada":1},{"recursoId":"e1e10000-0000-4000-8000-000000000010","nombre":"Sacos de Arena EST","cantidadAsignada":4}],"fechaEstimadaFin":null,"fechaCierre":"2026-12-18T04:45:14.907Z","observacionesCierre":"Re-test exitoso tras aceptacion de mision en terreno.","cerradoPorId":"00000000-0000-4000-8000-000000000003","eventoAtpId":null,"creadoPorId":"00000000-0000-4000-8000-000000000003","actualizadoPorId":"00000000-0000-4000-8000-000000000003","creadoEn":"2026-12-18T04:45:14.646Z","actualizadoEn":"2026-12-18T04:45:14.907Z"},"recursosRestituidos":[{"recursoId":"d2100000-0000-4000-8000-000000000004","nombre":"Motobomba Caudal 4 pulgadas","esIndividual":true,"cantidadAsignada":1,"cantidadConsumida":0,"cantidadDevuelta":1,"cantidadInventario":1,"cantidadEnUso":0,"estadoRecurso":"DISPONIBLE"},{"recursoId":"e1e10000-0000-4000-8000-000000000010","nombre":"Sacos de Arena EST","esIndividual":false,"cantidadAsignada":4,"cantidadConsumida":1,"cantidadDevuelta":3,"cantidadInventario":489,"cantidadEnUso":0,"estadoRecurso":"DISPONIBLE"}],"misionesCerradas":[{"id":"0e716cb6-5c45-4bb1-9433-af8a59fc594a","codigo":"MIS-2026-9106","estado":"COMPLETADA"}],"patrullaLiberada":{"id":"e2100000-0000-4000-8000-000000000001","nombre":"Patrulla Rápida H21-01","estado":"DISPONIBLE"},"patrullasLiberadas":[{"id":"e2100000-0000-4000-8000-000000000001","nombre":"Patrulla Rápida H21-01","estado":"DISPONIBLE"}],"cuadrillasLiberadas":[]}}
```

*(Nótese en el payload real de `PREV-2026-9012` la evidencia directa de `BUG-H78-API-06`: `"mision":null,"patrulla":null` dentro de `data.evento`, mientras `misionesCerradas`, `patrullaLiberada` y `patrullasLiberadas` sí reflejan la misión y patrulla procesadas).*

### 5.4. Evidencias de Validación de Negocio, Seguridad RBAC y Contrato OpenAPI

```bash
# Seguridad 401 / 403 / 400 / 404 / 409 validados contra servidor :3001
curl -s -i -X POST "$BASE/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Resumen valido de prueba sin token."}'
# -> HTTP/1.1 401 Unauthorized

curl -s -i -X POST "$BASE/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar" \
  -H "Authorization: Bearer $TOKEN_SUP" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Intento de cierre por Supervisor."}'
# -> HTTP/1.1 403 Forbidden {"message":"No cuenta con el permiso requerido: prevencion:eventos:cerrar"}

# Inspección del contrato OpenAPI en vivo
curl -s "$BASE/openapi.json" | node -e "
const d = JSON.parse(require('fs').readFileSync(0,'utf8'));
const p = d.paths['/api/eventos-atp/prevencion/{id}/cerrar'].post;
const s = d.components.schemas.CerrarEventoPrevencionResponse.properties.data.properties;
console.log({
  requiredBody: p.requestBody.required,
  security: p.security,
  responses: Object.keys(p.responses),
  hasPatrullaLiberada: Boolean(s.patrullaLiberada),
  hasPatrullasLiberadas: Boolean(s.patrullasLiberadas),
});
"
# -> { requiredBody: true, security: [ { BearerAuth: [] } ], responses: [ '200', '400', '401', '403', '404', '409', '500' ], hasPatrullaLiberada: true, hasPatrullasLiberadas: true }
```

### 5.5. Evidencia Socket.io en Vivo (Re-Test Ronda 2)

- **Cierre con patrulla sobre `PC-ANG-01` (`PREV-2026-9007`):**
  - `sockEnc` (`["sala:encargados"]`): `prevencion:actualizada: 1`, `recurso:actualizado: 3`, `patrulla:actualizada: 1`, `mision:actualizada: 1`, `punto_critico:actualizado: 1`.
  - `sockMulti` (`["sala:encargados","encargado","supervisor","administrador","mapa","patrulla:..."]`): `prevencion:actualizada: 1`, `recurso:actualizado: 3`, `patrulla:actualizada: 1`, `mision:actualizada: 1`, `punto_critico:actualizado: 1`, `telemetria:inactiva: 2`.
  - `sockAnon` (sin JWT): `0` eventos recibidos (`{}`).
  - `punto_critico:actualizado` entregado con `latitud: -39.8456, longitud: -73.2389`, `tipoRiesgo: "Inundación y anegamiento fluvial"`, `prioridad: "ALTA"`, `activo: true`, `delegacionId: "30000000-0000-4000-8000-000000000002"`.
- **Cierre liberando cuadrilla (`Cuadrilla H21 QA`):**
  - `sockEnc`: `prevencion:actualizada: 1`, `mision:actualizada: 1`, `cuadrilla:actualizada: 1`, `punto_critico:actualizado: 1`.
  - `sockMulti`: `prevencion:actualizada: 1`, `mision:actualizada: 1`, **`cuadrilla:actualizada: 4`** (`BUG-H78-API-03` pendiente), `punto_critico:actualizado: 1`.

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio | Descripción del Criterio de Aceptación | Cobertura en `sgrai-api` | Casos / Defectos Asociados | Estado Actual |
|---|---|---|---|---|
| **CA-01** | En el detalle del evento preventivo debe estar disponible la acción `'Finalizar Mitigación'`. | Responsabilidad de interfaz en `sgrai-web`. `sgrai-api` entrega estado y metadatos vía `GET /api/eventos-atp/prevencion/[id]` y protege la acción mediante permiso `prevencion:eventos:cerrar`. | `CP-H78-API-03`, `CP-H78-API-04`, `CP-H78-API-13` | Alcance UI en `sgrai-web` / API `APROBADO` |
| **CA-02** | Al presionar finalizar, se solicita confirmación con un modal de resumen de obras concluidas. | Modal implementado en `sgrai-web`. `sgrai-api` valida `resumenCierre` (10 a 2000 caracteres tras `.trim()`), persiste `observaciones_cierre`, `fecha_cierre` y `cerrado_por_id`, y expone `requestBody.required: true` en OpenAPI. | `CP-H78-API-06`, `CP-H78-API-13`, `BUG-H78-API-05` (`CORREGIDO`) | Alcance UI en `sgrai-web` / API `APROBADO` |
| **CA-03** | Transición atómica: `evento_prevencion.estado = 'COMPLETADA'`, liberación de cuadrillas/patrullas a `DISPONIBLE` y restitución de herramientas. | Transición ACID, flujos `HU-30 -> HU-36 -> HU-78` / `HU-40 -> HU-78`, preservación de `'licencia'` y `disponible_terreno`, vehículos individuales en `DISPONIBLE` y exclusión de bajas lógicas subsanados; resta corregir `data.evento.mision` y `data.evento.patrulla` en la respuesta tras el cierre (`BUG-H78-API-06`). | `BUG-H78-API-01`, `02`, `04` (`CORREGIDO`), `CP-H78-API-09`..`16`, **`BUG-H78-API-06` (`ABIERTO`)** | **OBSERVADO (`BUG-H78-API-06`)** |
| **CA-04** | Emisión WebSocket `punto_critico:actualizado` al Centro de Mando. | `punto_critico:actualizado` y `recurso:actualizado` corregidos con coords reales y formato `camelCase`; `emitirCuadrillaActualizada` aún duplica `cuadrilla:actualizada` x4 en Centro de Mando (`BUG-H78-API-03`) y `prevencion:actualizada` pierde sala `patrulla:{id}` por `patrulla: null` (`BUG-H78-API-06`). | `BUG-H78-API-03` (`ABIERTO` parcial), `BUG-H78-API-06` (`ABIERTO`) | **OBSERVADO (`BUG-H78-API-03`, `BUG-H78-API-06`)** |

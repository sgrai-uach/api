# Auditoría QA y Casos de Prueba — HU-78: Cerrar Evento de Prevención

## 1. Resumen Ejecutivo

| Campo | Detalle |
|---|---|
| **Historia de Usuario** | HU-78 — Declarar concluido un evento de prevención al finalizar faenas de mitigación |
| **Actor Solicitante** | Encargado (habilitado adicionalmente para Administrador vía RBAC) |
| **Desarrollador Asignado** | `Jonaju1` |
| **Repositorio / Rama** | `sgrai-api` / `feature/H78-cerrar-evento-prevencion` |
| **Auditoría Inicial (Ronda 1)** | `2026-12-17 21:48` (UTC-3) |
| **Re-Test Parcial (Ronda 2)** | `2026-12-18 01:46` (UTC-3) |
| **Re-Test Final Certificado (Ronda 3)** | `2026-12-18 11:53` (UTC-3) |
| **Base de Pruebas Utilizada** | PostgreSQL 16 + PostGIS (`sgrai_qa_h78` aislada, migraciones `001`–`105`, semillas `17/17`) + Redis `6001` |
| **Veredicto Técnico QA** | **APROBADO PARA MERGE — 6/6 Defectos Corregidos y 18/18 Casos Aprobados (`100%` Pass)** |

### Cobertura y Resultado Global (Auditoría Inicial + Re-Test Final Ronda 3)

En la **Ronda 3 de Re-Test Final**, tras la incorporación del commit `fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78)` sobre la rama `feature/H78-cerrar-evento-prevencion` (ya sincronizada a `0` commits detrás de `origin/develop`), se verificó la subsanación completa de los dos defectos pendientes de Ronda 2 (`BUG-H78-API-03` y `BUG-H78-API-06`) junto con la no regresión de los cuatro defectos corregidos previamente (`BUG-H78-API-01`, `02`, `04` y `05`).

Los Criterios de Aceptación estrictamente visuales (`CA-01` acción `'Finalizar Mitigación'` en la vista de detalle y `CA-02` modal de confirmación con resumen de obras) pertenecen al repositorio cliente `sgrai-web`. En `sgrai-api` quedaron validados de extremo a extremo contra PostgreSQL 16, Redis y Socket.io autenticados:

1. **Deduplicación total en WebSockets (`BUG-H78-API-03` — Subsanado):** `emitirCuadrillaActualizada` (`src/lib/socket/index.ts`) delega ahora en `emitirEventoASalas(["operaciones", "encargado", "sala:encargados", "supervisor", "mapa"], "cuadrilla:actualizada", payload)`. En prueba en vivo liberando `Cuadrilla H21 QA`, un cliente suscrito simultáneamente a todas las salas del Centro de Mando (`sockMulti`) recibió exactamente **`1` evento `cuadrilla:actualizada`** (en vez de `4`), manteniendo `1` entrega única por socket en `prevencion:actualizada`, `patrulla:actualizada`, `mision:actualizada`, `punto_critico:actualizado` y `recurso:actualizado` (`camelCase`), con `0` entregas a sockets anónimos.
2. **Respuesta consolidada con `mision` y `patrulla` al cerrar y notificación a sala de patrulla (`BUG-H78-API-06` — Subsanado):** La nueva consulta `obtenerMisionYPatrullaDeEventoPrevencionParaCierre` (`src/modules/eventos-atp/evento-prevencion.repository.ts`) obtiene la misión cerrada y patrulla liberada sin restringir por estados activos (manteniendo intacta la consulta de edición `obtenerMisionYPatrullaDeEventoPrevencion` para HU-77). Validado en vivo en `PV-SUR-02` y `PREV-2026-9010`: `data.evento.mision` (`COMPLETADA`) y `data.evento.patrulla` (`DISPONIBLE`) retornan poblados, y un cliente conectado exclusivamente a `patrulla:{patrullaId}` recibe `prevencion:actualizada` (`accion: "CERRADA"`).

| Métrica | Ronda 1 | Ronda 2 | Ronda 3 (Final) | Detalle Observado |
|---|---|---|---|---|
| **Total de Casos / Ítems Auditados** | `23` | `24` | `24` | `6` `CORREGIDO` (`BUG-H78-API-01`..`06`) + `18` `APROBADO` (`CP-H78-API-01`..`18`) |
| **Defectos Abiertos (Crítico / Alto / Medio)** | `5` | `2` | **`0`** | Sin defectos abiertos ni regresiones |
| **Suite Dirigida HU-78 (`vitest -t "(H78)"`)** | `3/3` (`33`) | `5/5` (`43`) | **`5/5` (`46/46`)** | `105_evento_prevencion_cierre` (`4`), `cerrar.repository` (`9`), `cerrar.service` (`20`), `cerrar/route` (`10`), `socket-rooms` (`3/15`) |
| **Suites Impactadas H78 (7 archivos)** | — | `7/7` (`76`) | **`7/7` (`79/79`)** | Incluye `mision-aceptar.repository.test.ts` (`20`), `socket-rooms.test.ts` (`15`) y `openapi.json/route.test.ts` (`1`) |
| **Suite Completa Vitest (`npm test`)** | `179/179` (`1660`) | `222/222` (`1982`) | **`222/222` (`1985/1985`)** | Ejecución completa limpia en `12.32s` sin fallos ni skips inesperados |
| **Lint / Typegen / TSC / Build** | Exitosos (`34` rutas) | Exitosos (`39` rutas) | **Exitosos (`39` rutas)** | `npm run lint`, `npx next typegen`, `npx tsc --noEmit` y `npm run build` (`Next.js 16.3.4`) con código `0` |
| **Sincronización con `origin/develop`** | `-123` commits | `0` commits | **`0` commits detrás** | Migraciones `001`–`105` y semillas `17/17` aplicadas limpiamente en PostgreSQL 16 + PostGIS |

---

## 2. Registro Técnico de Defectos

### BUG-H78-API-01 — Incompatibilidad de estado `EN_CURSO` vs `EN_EJECUCION` bloquea el cierre tras flujo real de terreno (`HU-30 -> HU-36 -> HU-78`)

- **Estado:** `CORREGIDO` (Verificado en Ronda 2 y reconfirmado en Ronda 3 `2026-12-18 11:53`)
- **Severidad:** `CRÍTICA`
- **Commit de Resolución:** `fix(api): resolver defectos QA del cierre de prevencion (H78)`
- **Módulo / Archivos afectados:**
  - `src/modules/misiones/mision.repository.ts` (`aceptarMisionPatrullaRepo`)
  - `src/modules/misiones/__tests__/mision-aceptar.repository.test.ts`
  - `src/lib/db/migrations/105_evento_prevencion_cierre.ts`
- **Validación en Re-Test:**
  - `aceptarMisionPatrullaRepo` transiciona `evento_prevencion.estado = 'EN_EJECUCION'` tanto en aceptación de **patrulla** como de **cuadrilla** sobre misiones preventivas asociadas a eventos `PLANIFICADA`.
  - La migración `105_evento_prevencion_cierre.ts` normaliza registros históricos y agrega `CHECK (estado IN ('PLANIFICADA', 'EN_EJECUCION', 'COMPLETADA', 'CANCELADA'))`.
  - **Evidencia en vivo (Ronda 3):** Flujos completos `HU-30 -> HU-36 -> HU-78` (`PV-SUR-02` y `PREV-2026-9010` con `PV-H21-QA-01`) y `HU-40 -> HU-78` (`Cuadrilla H21 QA`) transicionaron el evento a `EN_EJECUCION` al aceptar y concluyeron con `HTTP 200 OK` (`COMPLETADA`), liberando unidades a `DISPONIBLE`.

---

### BUG-H78-API-02 — Sobrescritura de licencias/descansos a `disponible` y bloqueo persistente de `personal.disponible_terreno = false`

- **Estado:** `CORREGIDO` (Verificado en Ronda 2 y reconfirmado en Ronda 3 `2026-12-18 11:53`)
- **Severidad:** `ALTA`
- **Commit de Resolución:** `fix(api): resolver defectos QA del cierre de prevencion (H78)`
- **Módulo / Archivos afectados:**
  - `src/modules/eventos-atp/evento-prevencion.repository.ts` (`actualizarEstadoPersonalLider`, líneas 70–93)
  - `src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.repository.test.ts`
- **Validación en Re-Test:**
  - `actualizarEstadoPersonalLider` no altera `personal.disponible_terreno` y filtra `.where("estado_operativo", "=", "en_mision")` al liberar personal hacia `'disponible'`.
  - **Evidencia en vivo (`PV-H21-QA-01`):** Tras asignar vía `POST /recursos` y fijar a `patrullero2.h21@valdivia.cl` en `'licencia'`, el cierre retornó a `patrullero1.h21@valdivia.cl` a `'disponible'`, **`patrullero2.h21@valdivia.cl` conservó `'licencia'`** y ambos mantuvieron `personal.disponible_terreno = true`.

---

### BUG-H78-API-03 — Desviaciones en WebSocket (`recurso:actualizado`, `punto_critico:actualizado`, salas Centro de Mando, duplicación y broadcast anónimo)

- **Estado:** `CORREGIDO` (Verificado íntegramente en Ronda 3 `2026-12-18 11:53`)
- **Severidad:** `ALTA`
- **Commits de Resolución:**
  - `fix(api): resolver defectos QA del cierre de prevencion (H78)`
  - `fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78)`
- **Módulo / Archivos afectados:**
  - `src/modules/eventos-atp/evento-prevencion.service.ts`
  - `src/lib/socket/index.ts` (`SALAS_MAPA_OPERATIVO`, `emitirEventoASalas`, `notificarPatrullaActualizada`, `emitirCuadrillaActualizada`)
  - `src/lib/socket/__tests__/socket-rooms.test.ts`
- **Validación final en Re-Test (Ronda 3):**
  - `recurso:actualizado` emite DTO en `camelCase` (`recursoId`, `esIndividual`, `cantidadInventario`, `cantidadEnUso`, `cantidadDisponible`, `cantidadMinima`, `actualizadoEn`).
  - `punto_critico:actualizado` entrega coordenadas reales de `PC-ANG-01` (`-39.8456, -73.2389`), `descripcion`, `tipoRiesgo`, `prioridad`, `activo` y `delegacionId`, llegando tanto a `sala:encargados` (`sockEnc: 1`) como a clientes multi-sala (`sockMulti: 1`).
  - `notificarPatrullaActualizada` y `emitirCuadrillaActualizada` utilizan `emitirEventoASalas(...)` (soporte memoria + Redis Pub/Sub multi-sala): en cierres con patrulla (`PREV-2026-9007`) y con cuadrilla (`Cuadrilla H21 QA`), **`sockMulti` recibió exactamente `1` entrega de cada evento (`prevencion:actualizada: 1`, `patrulla:actualizada: 1`, `cuadrilla:actualizada: 1`, `mision:actualizada: 1`, `punto_critico:actualizado: 1`, `recurso:actualizado: 3` — uno por recurso)** y `sockAnon` (sin JWT) recibió `0` eventos (`{}`). *(Nota informativa del módulo transversal de geolocalización: `notificarTelemetriaInactiva` registró `2` entregas en `sockMulti` al publicar en `emitirYPropagarPorRedis` con instancia Next/tsx local + Redis Pub/Sub, sin impacto funcional al retirar el marcador del mapa).*

---

### BUG-H78-API-04 — Activos individuales degradados a `BAJO_STOCK`, falta de `FOR UPDATE` en patrullas, baja lógica y telemetría

- **Estado:** `CORREGIDO` (Verificado en Ronda 2 y reconfirmado en Ronda 3 `2026-12-18 11:53`)
- **Severidad:** `MEDIA`
- **Commit de Resolución:** `fix(api): resolver defectos QA del cierre de prevencion (H78)`
- **Módulo / Archivos afectados:**
  - `src/modules/eventos-atp/evento-prevencion.repository.ts` (`liberarRecursoIndividualPrevencion`, `liberarReservaGranelPrevencion`, `buscarPatrullaParaBloqueo`, `obtenerRecursosParaBloqueo`)
  - `src/modules/eventos-atp/evento-prevencion.service.ts` (`cerrarEventoPrevencionService`, `calcularRestitucionPrevencion`)
  - `src/modules/eventos-atp/evento-prevencion.schema.ts` (`ConsumoRecursoCierrePrevencionSchema`, `patrullasLiberadas`)
- **Validación en Re-Test:**
  - Al cerrar `PREV-2026-9001`, el vehículo `Camioneta Toyota Hilux 4x4 Patrulla Norte` (`b1000000-...0001`, `es_individual=true`, `cantidad_inventario=1`, `cantidad_minima=1`) retornó con `estadoRecurso: "DISPONIBLE"`.
  - Recurso con baja lógica (`d2100000-...0006`, `eliminado_en != null`, `NO_DISPONIBLE`) asignado en `PREV-ALFA-01` fue excluido y conservó `NO_DISPONIBLE`.
  - Bloqueo `FOR UPDATE` ordenado en patrullas, cuadrillas y recursos; normalización `.trim().toLowerCase()` de `recursoId` validada con UUID en mayúsculas (`200 OK`); `patrullasLiberadas` plural expuesto en respuesta y OpenAPI; clave `telemetria:posicion:PATRULLA:...` y `telemetria:unidades_activas` eliminadas en Redis (`1 -> 0`).

---

### BUG-H78-API-05 — Desfase con `origin/develop`, contrato OpenAPI, diccionario BD y tests de repositorio

- **Estado:** `CORREGIDO` (Verificado en Ronda 2 y reconfirmado en Ronda 3 `2026-12-18 11:53`)
- **Severidad:** `ALTA`
- **Commit de Resolución:** `fix(api): resolver defectos QA del cierre de prevencion (H78)`
- **Módulo / Archivos afectados:**
  - `src/lib/openapi/index.ts` y `src/app/openapi.json/__tests__/route.test.ts`
  - `docs/database/README.md`
  - `src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.repository.test.ts`
- **Validación en Re-Test:**
  - Rama a `0` commits detrás de `origin/develop` (`0 9`), migración `105_evento_prevencion_cierre.ts` y `17/17` semillas aplicadas limpiamente.
  - `GET /openapi.json` en vivo expone `requestBody.required: true` y `patrullasLiberadas` junto a aserciones en `route.test.ts`.
  - `docs/database/README.md` actualizado y `evento-prevencion.cerrar.repository.test.ts` con `9/9` tests aprobados.

---

### BUG-H78-API-06 — Regresión post-merge: `data.evento.mision` y `data.evento.patrulla` devuelven `null` al cerrar el evento e impiden emitir `prevencion:actualizada` a la sala de la patrulla

- **Estado:** `CORREGIDO` (Verificado íntegramente en Ronda 3 `2026-12-18 11:53`)
- **Severidad:** `ALTA`
- **Commit de Resolución:** `fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78)`
- **Módulo / Archivos afectados:**
  - `src/modules/eventos-atp/evento-prevencion.repository.ts` (`obtenerMisionYPatrullaDeEventoPrevencionParaCierre`, líneas 726–747)
  - `src/modules/eventos-atp/evento-prevencion.service.ts` (`cerrarEventoPrevencionService`, líneas 1754–1757)
  - `src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.repository.test.ts` y `evento-prevencion.cerrar.service.test.ts`
  - `src/lib/socket/__tests__/socket-rooms.test.ts`
- **Validación en Re-Test (Ronda 3):**
  - `cerrarEventoPrevencionService` invoca `obtenerMisionYPatrullaDeEventoPrevencionParaCierre`, la cual consulta sin filtro de estados activos y con orden determinista (`creado_en DESC, id DESC`).
  - **Evidencia en vivo (`PV-SUR-02` y `PREV-2026-9010`):** `POST /cerrar` devuelve `HTTP 200 OK` con `data.evento.mision` (`estado: "COMPLETADA"`) y `data.evento.patrulla` (`estado: "DISPONIBLE"`) correctamente poblados, y el cliente Socket.io suscrito exclusivamente a `patrulla:f1000000-0000-4000-8000-000000000020` (`sockPat`) recibió `prevencion:actualizada: 1` con `accion: "CERRADA"`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| BUG-H78-API-01 | Desbloqueo de cierre tras flujo real de terreno `HU-30 -> HU-36 -> HU-78` (patrulla) y `HU-40 -> HU-78` (cuadrilla) | Funcional / Flujo E2E | Integración | Crítica | Servidor activo en `:3001` con BD migrada hasta `105` y unidades `PV-SUR-02`, `PV-H21-QA-01` y `Cuadrilla H21 QA` disponibles | Flujos `POST /prevencion` + `POST /misiones/{id}/aceptar` + `POST /prevencion/{id}/cerrar` con `Authorization: Bearer <Encargado>` | Al aceptar misión preventiva (`patrulla` o `cuadrilla`), el evento pasa a `EN_EJECUCION` y `/cerrar` responde `200 OK` (`COMPLETADA`) | Patrullas `PV-SUR-02` / `PV-H21-QA-01` y `Cuadrilla H21 QA` pasaron evento a `EN_EJECUCION` y cerraron con `HTTP 200 OK` (`COMPLETADA`, unidades `DISPONIBLE`) | CORREGIDO | 2026-12-17 21:38 | 2026-12-18 11:53 | fix(api): resolver defectos QA del cierre de prevencion (H78) |
| BUG-H78-API-02 | Preservación de `'licencia'` y de `personal.disponible_terreno = true` al asignar y cerrar evento | Integridad BD / Regresión | Integración | Alta | Evento con `PV-H21-QA-01` asignada (`HU-33`), `patrullero1` en `en_mision` y `patrullero2` fijado en `licencia` | `POST /api/eventos-atp/prevencion/{id}/cerrar` con `Authorization: Bearer <Encargado>` | Solo integrantes en `'en_mision'` vuelven a `'disponible'`; `'licencia'` se preserva y `disponible_terreno` no se altera | `patrullero1` volvió a `'disponible'`, `patrullero2` conservó `'licencia'` y ambos mantuvieron `disponible_terreno = true` | CORREGIDO | 2026-12-17 21:39 | 2026-12-18 11:53 | fix(api): resolver defectos QA del cierre de prevencion (H78) |
| BUG-H78-API-03 | Normalización WebSocket (`camelCase`, coords `PC-ANG-01`), deduplicación multi-sala (incluyendo `cuadrilla:actualizada`) y bloqueo anónimo | Tiempo Real / Seguridad | Integración | Alta | Clientes Socket.io conectados (`sockEnc` en `sala:encargados`, `sockMulti` en 5 salas del Centro de Mando, `sockAnon` sin JWT) al cerrar con patrulla y con cuadrilla | `POST /cerrar` en evento de patrulla (`PREV-2026-9007`) y en evento de `Cuadrilla H21 QA` | Payloads `camelCase` y coords reales de `PC-ANG-01`, `0` eventos a anónimos y `1` sola entrega por socket incluyendo `cuadrilla:actualizada` | `sockMulti` recibió `1` entrega de `prevencion`, `patrulla`, `cuadrilla`, `mision` y `punto_critico`, `3` de `recurso` (`camelCase`) y `sockAnon` `0` eventos (`{}`) | CORREGIDO | 2026-12-17 21:40 | 2026-12-18 11:53 | fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78) |
| BUG-H78-API-04 | Restitución `DISPONIBLE` de vehículo individual (`min=1`), `FOR UPDATE` en patrullas, exclusión de baja lógica, UUID mayúsculas y telemetría Redis | Integridad Inventario | Integración | Media | Evento `PREV-2026-9001` (`b1000000-...0001` con `inv=1,min=1`), recurso con `eliminado_en!=null` en `PREV-ALFA-01`, UUID en mayúsculas y clave telemetría Redis | `POST /cerrar` con Admin (`9001`), Encargado (`PREV-ALFA-01`), `consumos` en mayúsculas y clave `telemetria:posicion:PATRULLA:...` | Activo individual `DISPONIBLE`, soft-deleted intacto, UUID normalizado y telemetría eliminada de Redis | Vehículo `9001` restituido a `DISPONIBLE`; soft-deleted intacto (`NO_DISPONIBLE`); UUID mayúsculas `200 OK`; telemetría Redis limpiada (`1 -> 0`) | CORREGIDO | 2026-12-17 21:41 | 2026-12-18 11:53 | fix(api): resolver defectos QA del cierre de prevencion (H78) |
| BUG-H78-API-05 | Sincronización con `origin/develop` (`0` commits atrás), OpenAPI `requestBody.required=true`, `README.md` y tests de repositorio Kysely | Contrato / Documentación | Sistema | Alta | Rama sincronizada con `origin/develop`, BD migrada `001`–`105` y suite Vitest | `git rev-list`, `GET /openapi.json`, `docs/database/README.md` y `evento-prevencion.cerrar.repository.test.ts` | Rama a `0` commits detrás, `requestBody.required=true`, aserciones OpenAPI, `README.md` al día y tests Kysely aprobados | `0` commits detrás de `origin/develop`, `required: true`, `patrullasLiberadas` en OpenAPI, `README.md` con migración `105` y `9/9` tests en `cerrar.repository.test.ts` | CORREGIDO | 2026-12-17 21:46 | 2026-12-18 11:52 | fix(api): resolver defectos QA del cierre de prevencion (H78) |
| BUG-H78-API-06 | Población de `data.evento.mision` (`COMPLETADA`) y `data.evento.patrulla` (`DISPONIBLE`) al cerrar evento y notificación a sala `patrulla:{id}` | Contrato / Integración | Integración | Alta | Eventos `PV-SUR-02` (`MIS-2026-9104`) y `PREV-2026-9010` (`MIS-2026-9105`) aceptados en terreno y socket conectado a `patrulla:{id}` | `POST /api/eventos-atp/prevencion/{id}/cerrar` con `Authorization: Bearer <Encargado>` tras `POST /aceptar` | `data.evento.mision` (`COMPLETADA`) y `data.evento.patrulla` (`DISPONIBLE`) poblados y evento `prevencion:actualizada` recibido en `patrulla:{id}` | `POST /cerrar` retorna `mision` (`COMPLETADA`) y `patrulla` (`DISPONIBLE`) dentro de `data.evento`, y `sockPat` recibió `prevencion:actualizada: 1` (`accion: "CERRADA"`) | CORREGIDO | 2026-12-18 01:45 | 2026-12-18 11:53 | fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78) |
| CP-H78-API-01 | Ejecución limpia y rollback idempotente de migración `105_evento_prevencion_cierre` | Esquema BD | Unitaria | Alta | BD PostgreSQL de pruebas disponible y entorno Vitest configurado | `npx vitest run src/lib/db/migrations/__tests__/105_evento_prevencion_cierre.test.ts` y `npm run db:migrate` | Columnas de cierre y restitución, normalización `EN_CURSO -> EN_EJECUCION`, CHECKs y permiso `prevencion:eventos:cerrar` creados y reversibles | `4/4` tests unitarios aprobados y migración `001`–`105` + `17/17` seeds aplicados sin errores en `sgrai_qa_h78` | APROBADO | 2026-12-17 21:35 | 2026-12-18 11:52 | feat(db): agregar migracion 101 de cierre de evento de prevencion y permiso prevencion:eventos:cerrar (H78) |
| CP-H78-API-02 | Rechazo de autenticación sin cabecera Bearer o con JWT inválido (`401 Unauthorized`) | Seguridad | Integración | Crítica | API operativa en `:3001` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar` sin cabecera `Authorization` y con token inválido | Respuesta `401 Unauthorized` bloqueando acceso anónimo o corrupto | `401 Unauthorized` reconfirmado en vivo en Ronda 3 y en `cerrar/__tests__/route.test.ts` | APROBADO | 2026-12-17 21:48 | 2026-12-18 11:53 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-03 | Validación RBAC para roles sin permiso `prevencion:eventos:cerrar` (`403 Forbidden`) | Seguridad / RBAC | Integración | Crítica | Tokens válidos de `Call Center`, `Supervisor`, `Patrulla` y `Delegado` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar` con JWT de cada rol no autorizado | Respuesta `403 Forbidden` indicando ausencia del permiso `prevencion:eventos:cerrar` | `403 Forbidden` reconfirmado en los 4 perfiles durante el Re-Test Ronda 3 | APROBADO | 2026-12-17 21:48 | 2026-12-18 11:53 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-04 | Autorización RBAC válida para `Encargado` y `Administrador` | Seguridad / RBAC | Integración | Alta | Tokens válidos de `encargado@valdivia.cl` y `admin@valdivia.cl`; eventos en estado `EN_EJECUCION` | `POST /api/eventos-atp/prevencion/{id}/cerrar` con JWT de Encargado y Administrador y payload válido | Cierre autorizado con respuesta `200 OK` | Ambos roles autorizados correctamente y ejecutaron cierres `200 OK` en Ronda 3 | APROBADO | 2026-12-17 21:41 | 2026-12-18 11:53 | feat(db): agregar migracion 101 de cierre de evento de prevencion y permiso prevencion:eventos:cerrar (H78) |
| CP-H78-API-05 | Validación de parámetro `:id` no UUID (`400 Bad Request`) | Validación Entrada | Integración | Media | Token `Encargado` válido | `POST /api/eventos-atp/prevencion/no-es-uuid/cerrar` con `Authorization: Bearer <Encargado>` y payload válido | Respuesta `400 Bad Request` con error en campo `id` | `400 Bad Request` verificado en vivo (Ronda 1) y en `cerrar/__tests__/route.test.ts` (Ronda 3) | APROBADO | 2026-12-17 21:48 | 2026-12-18 11:51 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-06 | Validación de body ausente, JSON malformado, arreglo JSON y `resumenCierre` menor a 10 caracteres | Validación Entrada | Integración | Alta | Token `Encargado` válido | Payloads `{malformed`, `[1,2,3]`, `{"resumenCierre":"Corto"}` y `{"resumenCierre":"     abc     "}` sobre `/cerrar` | Respuestas `400 Bad Request` rechazando formato o longitud insuficiente tras `.trim()` | `400 Bad Request` confirmado en vivo (Ronda 1) y en tests de ruta/servicio (Ronda 3) | APROBADO | 2026-12-17 21:37 | 2026-12-18 11:51 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-07 | Validación de `consumos` duplicados y negativos en esquema Zod (`400 Bad Request`) | Validación Entrada | Integración | Media | Token `Encargado` válido | `consumos` con mismo `recursoId` repetido y caso separado con `cantidadConsumida: -1` | Respuesta `400 Bad Request` en ambos casos antes de mutar BD | `400 Bad Request` confirmado en vivo (Ronda 1) y validado en `evento-prevencion.cerrar.service.test.ts` (Ronda 3) | APROBADO | 2026-12-17 21:37 | 2026-12-18 11:51 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-08 | Rechazo de evento inexistente y evento con baja lógica `eliminado_en` (`404 Not Found`) | Funcional / Negocio | Integración | Alta | Token `Encargado` válido; UUID inexistente y evento con `eliminado_en=NOW()` | `POST /cerrar` contra `99999999-9999-4999-8999-999999999999` y evento eliminado lógicamente | Respuesta `404 Not Found` (`El evento de prevención indicado no fue encontrado.`) | `404 Not Found` confirmado en vivo (Ronda 1) y en `cerrar.repository.test.ts` / `cerrar.service.test.ts` (Ronda 3) | APROBADO | 2026-12-17 21:48 | 2026-12-18 11:51 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-09 | Bloqueo de transición desde estados inválidos (`PLANIFICADA`, `COMPLETADA`, `CANCELADA`) y re-cierre (`409 Conflict`) | Reglas de Negocio | Integración | Crítica | Eventos semilla en estado `PLANIFICADA`, `COMPLETADA`, `CANCELADA` y evento recién cerrado | `POST /api/eventos-atp/prevencion/{id}/cerrar` con payload válido en cada estado | Respuesta `409 Conflict` preservando el estado previo en BD | `409 Conflict` reconfirmado en concurrencia/re-cierre (Ronda 3) y en los 3 estados semilla (Ronda 1) | APROBADO | 2026-12-17 21:48 | 2026-12-18 11:53 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-10 | Rechazo de consumo mayor a cantidad asignada en recurso a granel (`400 Bad Request`) | Reglas de Negocio | Integración | Alta | Evento `EN_EJECUCION` con `Sacos de Arena EST` | `consumos` con `cantidadConsumida` superior a `cantidadAsignada` | Respuesta `400 Bad Request` sin modificar inventarios | `400 Bad Request` verificado en vivo (Ronda 1) y en `evento-prevencion.cerrar.service.test.ts` (Ronda 3) | APROBADO | 2026-12-17 21:48 | 2026-12-18 11:51 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-11 | Rechazo de consumo > 0 sobre activo individual y de recurso no asignado al evento (`400 Bad Request`) | Reglas de Negocio | Integración | Alta | Evento `EN_EJECUCION` con `Motobomba Caudal 4 pulgadas` (`es_individual=true`) | `consumos` con `cantidadConsumida: 1` sobre activo individual y con `recursoId` no asignado | Respuesta `400 Bad Request` exigiendo restitución íntegra o rechazando recurso ajeno | `400 Bad Request` verificado en vivo (Ronda 1) y en `evento-prevencion.cerrar.service.test.ts` (Ronda 3) | APROBADO | 2026-12-17 21:48 | 2026-12-18 11:51 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-12 | Cierre exitoso Happy Path: restitución parcial de granel, consumo total por omisión e integridad de activo individual | Funcional / Integridad BD | Integración | Crítica | Evento `EN_EJECUCION` con `Sacos de Arena EST`, `Motosierras de despeje EST`, `Motobomba Caudal 4 pulgadas` y `PV-H21-QA-01` | `POST /cerrar` enviando `consumos` de `Sacos` (parcial) y omitiendo `Motosierras` | Evento `COMPLETADA`, devolución exacta de remanente, integridad de activos individuales y `mision`/`patrulla` poblados | `200 OK` reconfirmado en Ronda 3 sobre `PREV-2026-9007`, `PREV-2026-9006` y `PREV-2026-9010` con balances exactos en BD | APROBADO | 2026-12-17 21:40 | 2026-12-18 11:53 | fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78) |
| CP-H78-API-13 | Persistencia de metadatos de cierre en BD y consulta de detalle (`GET /api/eventos-atp/prevencion/[id]`) | Funcional / Contrato | Integración | Alta | Evento recién cerrado mediante `POST /cerrar` | `GET /api/eventos-atp/prevencion/{id}` con `Authorization: Bearer <Encargado>` | Respuesta `200 OK` exponiendo `estado='COMPLETADA'`, `fechaCierre`, `observacionesCierre` y `cerradoPorId` | Atributos persistidos y retornados en respuesta de cierre (`PREV-2026-9010`) y en `GET` de detalle | APROBADO | 2026-12-17 21:40 | 2026-12-18 11:53 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-14 | Control de concurrencia ante cierres simultáneos (`Promise.all` con bloqueo `FOR UPDATE`) | Concurrencia / Atomicidad | Integración | Crítica | Evento `EN_EJECUCION` único y dos peticiones simultáneas `POST /cerrar` | `Promise.all([POST /cerrar, POST /cerrar])` con `Authorization: Bearer <Encargado>` y payload válido | Exactamente una solicitud responde `200 OK` y la otra `409 Conflict`, sin doble restitución | Reconfirmado en Ronda 3 sobre `PREV-2026-9007`: `1x HTTP 200 OK` y `1x HTTP 409 Conflict` | APROBADO | 2026-12-17 21:40 | 2026-12-18 11:53 | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-15 | Liberación de cuadrilla operativa (`CUADRILLA`), regreso de delegado a `'disponible'` y emisión Socket única | Funcional / Integridad BD | Integración | Alta | Evento con `Cuadrilla H21 QA` aceptada en `EN_EJECUCION` y delegado `delegado.h21@valdivia.cl` | `POST /api/eventos-atp/prevencion/{id}/cerrar` con `Authorization: Bearer <Encargado>` y clientes Socket.io conectados | Cuadrilla transiciona a `DISPONIBLE`, misión a `COMPLETADA`, delegado a `'disponible'` y `cuadrilla:actualizada: 1` | Reconfirmado en Ronda 3: `200 OK`, `cuadrillasLiberadas: [Cuadrilla H21 QA -> DISPONIBLE]`, delegado en `'disponible'` y `cuadrilla:actualizada: 1` | APROBADO | 2026-12-17 21:41 | 2026-12-18 11:53 | fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78) |
| CP-H78-API-16 | Protección de recursos `EN_MANTENCION` y de unidades con otras misiones activas simultáneas | Reglas de Negocio | Integración | Alta | Unidades con otras misiones activas (`PV-H38-01` / `Cuadrilla EST Vías` en semillas) y recurso en `EN_MANTENCION` | `POST /cerrar` sobre `PREV-2026-9006` (`PV-H38-01`) y `PREV-2026-9002` (`Cuadrilla EST Vías`) | Unidades con otras misiones activas NO transicionan a `DISPONIBLE`; recurso en `EN_MANTENCION` preserva estado | Reconfirmado en Ronda 3: `patrullasLiberadas: []` en `PV-H38-01` y `cuadrillasLiberadas: []` en `Cuadrilla EST Vías` por misiones activas concurrentes | APROBADO | 2026-12-17 21:42 | 2026-12-18 11:53 | test(api): cubrir restitucion de recursos, liberacion de unidades y cierre de prevencion (H78) |
| CP-H78-API-17 | Ejecución de pruebas automatizadas dirigidas de HU-78 (`migración 105`, `repositorio`, `servicio`, `ruta`, `misiones`, `sockets` y `OpenAPI`) | Regresión / Unitaria | Unitaria | Alta | Entorno Node/Vitest instalado en commit final | `npx vitest run -t "(H78)"` y ejecución de los 7 archivos impactados | Ejecución completa sin fallos ni advertencias bloqueantes | `5/5` archivos (`46/46` tests) en `-t "(H78)"` y `7/7` archivos completos (`79/79` tests) aprobados en Ronda 3 | APROBADO | 2026-12-17 21:47 | 2026-12-18 11:51 | fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78) |
| CP-H78-API-18 | Verificación estática integral y build de producción (`lint`, `typegen`, `tsc`, `build` y suite completa Vitest) | Calidad Estática / Build | Sistema | Alta | Dependencias instaladas tras commit final | `npm test && npm run lint && npx next typegen && npx tsc --noEmit && npm run build` | Todas las herramientas concluyen con código `0` y las `39` rutas compilan | `222/222` archivos (`1985/1985` tests), ESLint, `next typegen`, `tsc --noEmit` y `next build` (`39/39` páginas) aprobados en Ronda 3 | APROBADO | 2026-12-17 21:47 | 2026-12-18 11:51 | fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78) |

---

## 4. Bloque TSV Consolidado

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H78-API-01	Desbloqueo de cierre tras flujo real de terreno HU-30 -> HU-36 -> HU-78 (patrulla) y HU-40 -> HU-78 (cuadrilla)	Funcional / Flujo E2E	Integración	Crítica	Servidor activo en :3001 con BD migrada hasta 105 y unidades PV-SUR-02, PV-H21-QA-01 y Cuadrilla H21 QA disponibles	Flujos POST /prevencion + POST /misiones/{id}/aceptar + POST /prevencion/{id}/cerrar con Authorization Bearer Encargado	Al aceptar misión preventiva (patrulla o cuadrilla), el evento pasa a EN_EJECUCION y /cerrar responde 200 OK (COMPLETADA)	Patrullas PV-SUR-02 / PV-H21-QA-01 y Cuadrilla H21 QA pasaron evento a EN_EJECUCION y cerraron con HTTP 200 OK (COMPLETADA, unidades DISPONIBLE)	CORREGIDO	2026-12-17 21:38	2026-12-18 11:53	fix(api): resolver defectos QA del cierre de prevencion (H78)
BUG-H78-API-02	Preservación de 'licencia' y de personal.disponible_terreno = true al asignar y cerrar evento	Integridad BD / Regresión	Integración	Alta	Evento con PV-H21-QA-01 asignada (HU-33), patrullero1 en en_mision y patrullero2 fijado en licencia	POST /api/eventos-atp/prevencion/{id}/cerrar con Authorization Bearer Encargado	Solo integrantes en 'en_mision' vuelven a 'disponible'; 'licencia' se preserva y disponible_terreno no se altera	patrullero1 volvió a 'disponible', patrullero2 conservó 'licencia' y ambos mantuvieron disponible_terreno = true	CORREGIDO	2026-12-17 21:39	2026-12-18 11:53	fix(api): resolver defectos QA del cierre de prevencion (H78)
BUG-H78-API-03	Normalización WebSocket (camelCase, coords PC-ANG-01), deduplicación multi-sala (incluyendo cuadrilla:actualizada) y bloqueo anónimo	Tiempo Real / Seguridad	Integración	Alta	Clientes Socket.io conectados (sockEnc en sala:encargados, sockMulti en 5 salas del Centro de Mando, sockAnon sin JWT) al cerrar con patrulla y con cuadrilla	POST /cerrar en evento de patrulla (PREV-2026-9007) y en evento de Cuadrilla H21 QA	Payloads camelCase y coords reales de PC-ANG-01, 0 eventos a anónimos y 1 sola entrega por socket incluyendo cuadrilla:actualizada	sockMulti recibió 1 entrega de prevencion, patrulla, cuadrilla, mision y punto_critico, 3 de recurso (camelCase) y sockAnon 0 eventos ({})	CORREGIDO	2026-12-17 21:40	2026-12-18 11:53	fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78)
BUG-H78-API-04	Restitución DISPONIBLE de vehículo individual (min=1), FOR UPDATE en patrullas, exclusión de baja lógica, UUID mayúsculas y telemetría Redis	Integridad Inventario	Integración	Media	Evento PREV-2026-9001 (b1000000-...0001 con inv=1,min=1), recurso con eliminado_en!=null en PREV-ALFA-01, UUID en mayúsculas y clave telemetría Redis	POST /cerrar con Admin (9001), Encargado (PREV-ALFA-01), consumos en mayúsculas y clave telemetria:posicion:PATRULLA:...	Activo individual DISPONIBLE, soft-deleted intacto, UUID normalizado y telemetría eliminada de Redis	Vehículo 9001 restituido a DISPONIBLE; soft-deleted intacto (NO_DISPONIBLE); UUID mayúsculas 200 OK; telemetría Redis limpiada (1 -> 0)	CORREGIDO	2026-12-17 21:41	2026-12-18 11:53	fix(api): resolver defectos QA del cierre de prevencion (H78)
BUG-H78-API-05	Sincronización con origin/develop (0 commits atrás), OpenAPI requestBody.required=true, README.md y tests de repositorio Kysely	Contrato / Documentación	Sistema	Alta	Rama sincronizada con origin/develop, BD migrada 001–105 y suite Vitest	git rev-list, GET /openapi.json, docs/database/README.md y evento-prevencion.cerrar.repository.test.ts	Rama a 0 commits detrás, requestBody.required=true, aserciones OpenAPI, README.md al día y tests Kysely aprobados	0 commits detrás de origin/develop, required: true, patrullasLiberadas en OpenAPI, README.md con migración 105 y 9/9 tests en cerrar.repository.test.ts	CORREGIDO	2026-12-17 21:46	2026-12-18 11:52	fix(api): resolver defectos QA del cierre de prevencion (H78)
BUG-H78-API-06	Población de data.evento.mision (COMPLETADA) y data.evento.patrulla (DISPONIBLE) al cerrar evento y notificación a sala patrulla:{id}	Contrato / Integración	Integración	Alta	Eventos PV-SUR-02 (MIS-2026-9104) y PREV-2026-9010 (MIS-2026-9105) aceptados en terreno y socket conectado a patrulla:{id}	POST /api/eventos-atp/prevencion/{id}/cerrar con Authorization Bearer Encargado tras POST /aceptar	data.evento.mision (COMPLETADA) y data.evento.patrulla (DISPONIBLE) poblados y evento prevencion:actualizada recibido en patrulla:{id}	POST /cerrar retorna mision (COMPLETADA) y patrulla (DISPONIBLE) dentro de data.evento, y sockPat recibió prevencion:actualizada: 1 (accion: "CERRADA")	CORREGIDO	2026-12-18 01:45	2026-12-18 11:53	fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78)
CP-H78-API-01	Ejecución limpia y rollback idempotente de migración 105_evento_prevencion_cierre	Esquema BD	Unitaria	Alta	BD PostgreSQL de pruebas disponible y entorno Vitest configurado	npx vitest run src/lib/db/migrations/__tests__/105_evento_prevencion_cierre.test.ts y npm run db:migrate	Columnas de cierre y restitución, normalización EN_CURSO -> EN_EJECUCION, CHECKs y permiso prevencion:eventos:cerrar creados y reversibles	4/4 tests unitarios aprobados y migración 001–105 + 17/17 seeds aplicados sin errores en sgrai_qa_h78	APROBADO	2026-12-17 21:35	2026-12-18 11:52	feat(db): agregar migracion 101 de cierre de evento de prevencion y permiso prevencion:eventos:cerrar (H78)
CP-H78-API-02	Rechazo de autenticación sin cabecera Bearer o con JWT inválido (401 Unauthorized)	Seguridad	Integración	Crítica	API operativa en :3001	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar sin cabecera Authorization y con token inválido	Respuesta 401 Unauthorized bloqueando acceso anónimo o corrupto	401 Unauthorized reconfirmado en vivo en Ronda 3 y en cerrar/__tests__/route.test.ts	APROBADO	2026-12-17 21:48	2026-12-18 11:53	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-03	Validación RBAC para roles sin permiso prevencion:eventos:cerrar (403 Forbidden)	Seguridad / RBAC	Integración	Crítica	Tokens válidos de Call Center, Supervisor, Patrulla y Delegado	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar con JWT de cada rol no autorizado	Respuesta 403 Forbidden indicando ausencia del permiso prevencion:eventos:cerrar	403 Forbidden reconfirmado en los 4 perfiles durante el Re-Test Ronda 3	APROBADO	2026-12-17 21:48	2026-12-18 11:53	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-04	Autorización RBAC válida para Encargado y Administrador	Seguridad / RBAC	Integración	Alta	Tokens válidos de encargado@valdivia.cl y admin@valdivia.cl; eventos en estado EN_EJECUCION	POST /api/eventos-atp/prevencion/{id}/cerrar con JWT de Encargado y Administrador y payload válido	Cierre autorizado con respuesta 200 OK	Ambos roles autorizados correctamente y ejecutaron cierres 200 OK en Ronda 3	APROBADO	2026-12-17 21:41	2026-12-18 11:53	feat(db): agregar migracion 101 de cierre de evento de prevencion y permiso prevencion:eventos:cerrar (H78)
CP-H78-API-05	Validación de parámetro :id no UUID (400 Bad Request)	Validación Entrada	Integración	Media	Token Encargado válido	POST /api/eventos-atp/prevencion/no-es-uuid/cerrar con Authorization Bearer Encargado y payload válido	Respuesta 400 Bad Request con error en campo id	400 Bad Request verificado en vivo (Ronda 1) y en cerrar/__tests__/route.test.ts (Ronda 3)	APROBADO	2026-12-17 21:48	2026-12-18 11:51	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-06	Validación de body ausente, JSON malformado, arreglo JSON y resumenCierre menor a 10 caracteres	Validación Entrada	Integración	Alta	Token Encargado válido	Payloads {malformed, [1,2,3], {"resumenCierre":"Corto"} y {"resumenCierre":"     abc     "} sobre /cerrar	Respuestas 400 Bad Request rechazando formato o longitud insuficiente tras .trim()	400 Bad Request confirmado en vivo (Ronda 1) y en tests de ruta/servicio (Ronda 3)	APROBADO	2026-12-17 21:37	2026-12-18 11:51	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-07	Validación de consumos duplicados y negativos en esquema Zod (400 Bad Request)	Validación Entrada	Integración	Media	Token Encargado válido	consumos con mismo recursoId repetido y caso separado con cantidadConsumida: -1	Respuesta 400 Bad Request en ambos casos antes de mutar BD	400 Bad Request confirmado en vivo (Ronda 1) y validado en evento-prevencion.cerrar.service.test.ts (Ronda 3)	APROBADO	2026-12-17 21:37	2026-12-18 11:51	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-08	Rechazo de evento inexistente y evento con baja lógica eliminado_en (404 Not Found)	Funcional / Negocio	Integración	Alta	Token Encargado válido; UUID inexistente y evento con eliminado_en=NOW()	POST /cerrar contra 99999999-9999-4999-8999-999999999999 y evento eliminado lógicamente	Respuesta 404 Not Found (El evento de prevención indicado no fue encontrado.)	404 Not Found confirmado en vivo (Ronda 1) y en cerrar.repository.test.ts / cerrar.service.test.ts (Ronda 3)	APROBADO	2026-12-17 21:48	2026-12-18 11:51	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-09	Bloqueo de transición desde estados inválidos (PLANIFICADA, COMPLETADA, CANCELADA) y re-cierre (409 Conflict)	Reglas de Negocio	Integración	Crítica	Eventos semilla en estado PLANIFICADA, COMPLETADA, CANCELADA y evento recién cerrado	POST /api/eventos-atp/prevencion/{id}/cerrar con payload válido en cada estado	Respuesta 409 Conflict preservando el estado previo en BD	409 Conflict reconfirmado en concurrencia/re-cierre (Ronda 3) y en los 3 estados semilla (Ronda 1)	APROBADO	2026-12-17 21:48	2026-12-18 11:53	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-10	Rechazo de consumo mayor a cantidad asignada en recurso a granel (400 Bad Request)	Reglas de Negocio	Integración	Alta	Evento EN_EJECUCION con Sacos de Arena EST	consumos con cantidadConsumida superior a cantidadAsignada	Respuesta 400 Bad Request sin modificar inventarios	400 Bad Request verificado en vivo (Ronda 1) y en evento-prevencion.cerrar.service.test.ts (Ronda 3)	APROBADO	2026-12-17 21:48	2026-12-18 11:51	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-11	Rechazo de consumo > 0 sobre activo individual y de recurso no asignado al evento (400 Bad Request)	Reglas de Negocio	Integración	Alta	Evento EN_EJECUCION con Motobomba Caudal 4 pulgadas (es_individual=true)	consumos con cantidadConsumida: 1 sobre activo individual y con recursoId no asignado	Respuesta 400 Bad Request exigiendo restitución íntegra o rechazando recurso ajeno	400 Bad Request verificado en vivo (Ronda 1) y en evento-prevencion.cerrar.service.test.ts (Ronda 3)	APROBADO	2026-12-17 21:48	2026-12-18 11:51	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-12	Cierre exitoso Happy Path: restitución parcial de granel, consumo total por omisión e integridad de activo individual	Funcional / Integridad BD	Integración	Crítica	Evento EN_EJECUCION con Sacos de Arena EST, Motosierras de despeje EST, Motobomba Caudal 4 pulgadas y PV-H21-QA-01	POST /cerrar enviando consumos de Sacos (parcial) y omitiendo Motosierras	Evento COMPLETADA, devolución exacta de remanente, integridad de activos individuales y mision/patrulla poblados	200 OK reconfirmado en Ronda 3 sobre PREV-2026-9007, PREV-2026-9006 y PREV-2026-9010 con balances exactos en BD	APROBADO	2026-12-17 21:40	2026-12-18 11:53	fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78)
CP-H78-API-13	Persistencia de metadatos de cierre en BD y consulta de detalle (GET /api/eventos-atp/prevencion/[id])	Funcional / Contrato	Integración	Alta	Evento recién cerrado mediante POST /cerrar	GET /api/eventos-atp/prevencion/{id} con Authorization Bearer Encargado	Respuesta 200 OK exponiendo estado='COMPLETADA', fechaCierre, observacionesCierre y cerradoPorId	Atributos persistidos y retornados en respuesta de cierre (PREV-2026-9010) y en GET de detalle	APROBADO	2026-12-17 21:40	2026-12-18 11:53	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-14	Control de concurrencia ante cierres simultáneos (Promise.all con bloqueo FOR UPDATE)	Concurrencia / Atomicidad	Integración	Crítica	Evento EN_EJECUCION único y dos peticiones simultáneas POST /cerrar	Promise.all([POST /cerrar, POST /cerrar]) con Authorization Bearer Encargado y payload válido	Exactamente una solicitud responde 200 OK y la otra 409 Conflict, sin doble restitución	Reconfirmado en Ronda 3 sobre PREV-2026-9007: 1x HTTP 200 OK y 1x HTTP 409 Conflict	APROBADO	2026-12-17 21:40	2026-12-18 11:53	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-15	Liberación de cuadrilla operativa (CUADRILLA), regreso de delegado a 'disponible' y emisión Socket única	Funcional / Integridad BD	Integración	Alta	Evento con Cuadrilla H21 QA aceptada en EN_EJECUCION y delegado delegado.h21@valdivia.cl	POST /api/eventos-atp/prevencion/{id}/cerrar con Authorization Bearer Encargado y clientes Socket.io conectados	Cuadrilla transiciona a DISPONIBLE, misión a COMPLETADA, delegado a 'disponible' y cuadrilla:actualizada: 1	Reconfirmado en Ronda 3: 200 OK, cuadrillasLiberadas: [Cuadrilla H21 QA -> DISPONIBLE], delegado en 'disponible' y cuadrilla:actualizada: 1	APROBADO	2026-12-17 21:41	2026-12-18 11:53	fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78)
CP-H78-API-16	Protección de recursos EN_MANTENCION y de unidades con otras misiones activas simultáneas	Reglas de Negocio	Integración	Alta	Unidades con otras misiones activas (PV-H38-01 / Cuadrilla EST Vías en semillas) y recurso en EN_MANTENCION	POST /cerrar sobre PREV-2026-9006 (PV-H38-01) y PREV-2026-9002 (Cuadrilla EST Vías)	Unidades con otras misiones activas NO transicionan a DISPONIBLE; recurso en EN_MANTENCION preserva estado	Reconfirmado en Ronda 3: patrullasLiberadas: [] en PV-H38-01 y cuadrillasLiberadas: [] en Cuadrilla EST Vías por misiones activas concurrentes	APROBADO	2026-12-17 21:42	2026-12-18 11:53	test(api): cubrir restitucion de recursos, liberacion de unidades y cierre de prevencion (H78)
CP-H78-API-17	Ejecución de pruebas automatizadas dirigidas de HU-78 (migración 105, repositorio, servicio, ruta, misiones, sockets y OpenAPI)	Regresión / Unitaria	Unitaria	Alta	Entorno Node/Vitest instalado en commit final	npx vitest run -t "(H78)" y ejecución de los 7 archivos impactados	Ejecución completa sin fallos ni advertencias bloqueantes	5/5 archivos (46/46 tests) en -t "(H78)" y 7/7 archivos completos (79/79 tests) aprobados en Ronda 3	APROBADO	2026-12-17 21:47	2026-12-18 11:51	fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78)
CP-H78-API-18	Verificación estática integral y build de producción (lint, typegen, tsc, build y suite completa Vitest)	Calidad Estática / Build	Sistema	Alta	Dependencias instaladas tras commit final	npm test && npm run lint && npx next typegen && npx tsc --noEmit && npm run build	Todas las herramientas concluyen con código 0 y las 39 rutas compilan	222/222 archivos (1985/1985 tests), ESLint, next typegen, tsc --noEmit y next build (39/39 páginas) aprobados en Ronda 3	APROBADO	2026-12-17 21:47	2026-12-18 11:51	fix(api): deduplicar cuadrilla actualizada y poblar mision y patrulla al cerrar (H78)
```

---

## 5. Guía de Ejecución Replicable Paso a Paso

### 5.1. Pruebas Automatizadas (Vitest, ESLint, TypeScript y Build — Re-Test Final)

```bash
# 1. Ejecutar los casos filtrados por etiqueta (H78)
npx vitest run -t "(H78)"

# Resultado observado:
#  ✓ src/app/api/eventos-atp/prevencion/[id]/cerrar/__tests__/route.test.ts (10 tests)
#  ✓ src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.service.test.ts (20 tests)
#  ✓ src/lib/socket/__tests__/socket-rooms.test.ts (15 tests | 12 skipped)
#  ✓ src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.repository.test.ts (9 tests)
#  ✓ src/lib/db/migrations/__tests__/105_evento_prevencion_cierre.test.ts (4 tests)
#  Test Files  5 passed | 217 skipped (222)
#       Tests  46 passed | 1939 skipped (1985)

# 2. Ejecutar las 7 suites completas impactadas por HU-78
npx vitest run \
  src/app/api/eventos-atp/prevencion/[id]/cerrar \
  src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.repository.test.ts \
  src/lib/db/migrations/__tests__/105_evento_prevencion_cierre.test.ts \
  src/modules/misiones/__tests__/mision-aceptar.repository.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
# Resultado observado: Test Files 7 passed (7) | Tests 79 passed (79) en 1.44s

# 3. Ejecutar suite completa, linter, generación de tipos Next.js, TypeScript y build de producción
npm test && npm run lint && npx next typegen && npx tsc --noEmit && npm run build
# Resultado observado:
# Vitest: Test Files 222 passed (222) | Tests 1985 passed (1985) en 12.32s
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

### 5.3. Verificación cURL Post-Corrección del Flujo Completo `HU-30 -> HU-36 -> HU-78`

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
  -d '{"nombre":"ReTest R3 CURL HU-30 HU-36 HU-78","descripcion":"Evento con patrulla y verificacion completa","sector":"Angachilla","direccionTexto":"Av. Simpson 300","prioridad":"ALTA","delegacionId":"30000000-0000-4000-8000-000000000002","puntoCriticoId":"40000000-0000-4000-8000-000000000001","latitud":-39.8456,"longitud":-73.2389,"patrullaId":"e2100000-0000-4000-8000-000000000001","recursos":[{"recursoId":"e1e10000-0000-4000-8000-000000000010","cantidad":4},{"recursoId":"d2100000-0000-4000-8000-000000000004","cantidad":1}]}')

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
  -d '{"resumenCierre":"Re-test R3 exitoso tras aceptacion de mision en terreno.","consumos":[{"recursoId":"e1e10000-0000-4000-8000-000000000010","cantidadConsumida":1}]}'
```

Respuestas reales obtenidas (`PREV-2026-9010` / `MIS-2026-9105`):

```json
HTTP/1.1 200 OK
{"message":"Misión aceptada exitosamente. La patrulla se encuentra en trayecto para iniciar la evaluación.","data":{"mision":{"id":"82b8feb3-b82e-4574-a5cd-e82c7a7aa191","codigo":"MIS-2026-9105","titulo":"ReTest R3 CURL HU-30 HU-36 HU-78","descripcion":"Evento con patrulla y verificacion completa","tipoMision":"PREVENCION","estado":"EN_CURSO","prioridad":"ALTA","incidenteId":null,"patrullaId":"e2100000-0000-4000-8000-000000000001","fechaInicio":"2026-12-18T14:53:18.435Z","actualizadoEn":"2026-12-18T14:53:18.435Z"},"patrulla":{"id":"e2100000-0000-4000-8000-000000000001","nombre":"Patrulla Rápida H21-01","estado":"EN_PREVENCION"},"incidente":null,"hito":{"id":"3b871451-2230-4d13-8092-a45f6ad182a0","misionId":"82b8feb3-b82e-4574-a5cd-e82c7a7aa191","hito":"MISION_ACEPTADA","descripcion":"Misión Aceptada por Patrulla","registradoPorId":"b2100000-0000-4000-8000-000000000004","latitud":null,"longitud":null,"creadoEn":"2026-12-18T14:53:18.435Z"}}}

HTTP/1.1 200 OK
{"message":"Evento de prevención finalizado exitosamente.","data":{"evento":{"id":"bcdfa400-fb7c-40a6-b634-dc2d198aebe1","codigo":"PREV-2026-9010","nombre":"ReTest R3 CURL HU-30 HU-36 HU-78","descripcion":"Evento con patrulla y verificacion completa","sector":"Angachilla","direccionTexto":"Av. Simpson 300","prioridad":"ALTA","estado":"COMPLETADA","latitud":-39.8456,"longitud":-73.2389,"puntoCritico":{"id":"40000000-0000-4000-8000-000000000001","codigo":"PC-ANG-01","nombre":"Sector Humedal Angachilla - Pasaje Los Robles"},"delegacion":{"id":"30000000-0000-4000-8000-000000000002","codigo":"DEL_SUR","nombre":"Delegación Municipal Sur"},"mision":{"id":"82b8feb3-b82e-4574-a5cd-e82c7a7aa191","codigo":"MIS-2026-9105","titulo":"ReTest R3 CURL HU-30 HU-36 HU-78","estado":"COMPLETADA","tipoMision":"PREVENCION"},"patrulla":{"id":"e2100000-0000-4000-8000-000000000001","nombre":"Patrulla Rápida H21-01","estado":"DISPONIBLE"},"recursos":[{"recursoId":"d2100000-0000-4000-8000-000000000004","nombre":"Motobomba Caudal 4 pulgadas","cantidadAsignada":1},{"recursoId":"e1e10000-0000-4000-8000-000000000010","nombre":"Sacos de Arena EST","cantidadAsignada":4}],"fechaEstimadaFin":null,"fechaCierre":"2026-12-18T14:53:18.469Z","observacionesCierre":"Re-test R3 exitoso tras aceptacion de mision en terreno.","cerradoPorId":"00000000-0000-4000-8000-000000000003","eventoAtpId":null,"creadoPorId":"00000000-0000-4000-8000-000000000003","actualizadoPorId":"00000000-0000-4000-8000-000000000003","creadoEn":"2026-12-18T14:53:18.323Z","actualizadoEn":"2026-12-18T14:53:18.469Z"},"recursosRestituidos":[{"recursoId":"d2100000-0000-4000-8000-000000000004","nombre":"Motobomba Caudal 4 pulgadas","esIndividual":true,"cantidadAsignada":1,"cantidadConsumida":0,"cantidadDevuelta":1,"cantidadInventario":1,"cantidadEnUso":0,"estadoRecurso":"DISPONIBLE"},{"recursoId":"e1e10000-0000-4000-8000-000000000010","nombre":"Sacos de Arena EST","esIndividual":false,"cantidadAsignada":4,"cantidadConsumida":1,"cantidadDevuelta":3,"cantidadInventario":489,"cantidadEnUso":0,"estadoRecurso":"DISPONIBLE"}],"misionesCerradas":[{"id":"82b8feb3-b82e-4574-a5cd-e82c7a7aa191","codigo":"MIS-2026-9105","estado":"COMPLETADA"}],"patrullaLiberada":{"id":"e2100000-0000-4000-8000-000000000001","nombre":"Patrulla Rápida H21-01","estado":"DISPONIBLE"},"patrullasLiberadas":[{"id":"e2100000-0000-4000-8000-000000000001","nombre":"Patrulla Rápida H21-01","estado":"DISPONIBLE"}],"cuadrillasLiberadas":[]}}
```

### 5.4. Evidencias de Validación de Negocio, Seguridad RBAC y Contrato OpenAPI

```bash
# Seguridad 401 y 403 verificadas contra servidor :3001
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

### 5.5. Evidencia Socket.io en Vivo (Re-Test Final Ronda 3)

- **Cierre con patrulla sobre `PC-ANG-01` (`PREV-2026-9007`):**
  - `sockEnc` (`["sala:encargados"]`): `prevencion:actualizada: 1`, `recurso:actualizado: 3`, `patrulla:actualizada: 1`, `mision:actualizada: 1`, `punto_critico:actualizado: 1`.
  - `sockMulti` (`["sala:encargados","encargado","supervisor","administrador","mapa","patrulla:..."]`): `prevencion:actualizada: 1`, `recurso:actualizado: 3`, `patrulla:actualizada: 1`, `mision:actualizada: 1`, `punto_critico:actualizado: 1`.
  - `sockAnon` (sin JWT): `0` eventos recibidos (`{}`).
  - `punto_critico:actualizado` entregado con `latitud: -39.8456, longitud: -73.2389`, `tipoRiesgo: "Inundación y anegamiento fluvial"`, `prioridad: "ALTA"`, `activo: true`, `delegacionId: "30000000-0000-4000-8000-000000000002"`.
- **Cierre con patrulla limpia (`PV-SUR-02`):**
  - `sockPat` conectado exclusivamente a `["patrulla:f1000000-0000-4000-8000-000000000020"]` recibió `prevencion:actualizada: 1` (`accion: "CERRADA"`, `mision.estado: "COMPLETADA"`, `patrulla.estado: "DISPONIBLE"`), `patrulla:actualizada: 1` y `mision:actualizada: 1`.
- **Cierre liberando cuadrilla (`Cuadrilla H21 QA`):**
  - `sockEnc`: `prevencion:actualizada: 1`, `mision:actualizada: 1`, `cuadrilla:actualizada: 1`, `punto_critico:actualizado: 1`.
  - `sockMulti`: `prevencion:actualizada: 1`, `mision:actualizada: 1`, **`cuadrilla:actualizada: 1`**, `punto_critico:actualizado: 1`.

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio | Descripción del Criterio de Aceptación | Cobertura en `sgrai-api` | Casos / Defectos Asociados | Estado Actual |
|---|---|---|---|---|
| **CA-01** | En el detalle del evento preventivo debe estar disponible la acción `'Finalizar Mitigación'`. | Responsabilidad de interfaz en `sgrai-web`. `sgrai-api` entrega estado y metadatos vía `GET /api/eventos-atp/prevencion/[id]` y protege la acción mediante permiso `prevencion:eventos:cerrar`. | `CP-H78-API-03`, `CP-H78-API-04`, `CP-H78-API-13` | Alcance UI en `sgrai-web` / API `APROBADO` |
| **CA-02** | Al presionar finalizar, se solicita confirmación con un modal de resumen de obras concluidas. | Modal implementado en `sgrai-web`. `sgrai-api` valida `resumenCierre` (10 a 2000 caracteres tras `.trim()`), persiste `observaciones_cierre`, `fecha_cierre` y `cerrado_por_id`, y expone `requestBody.required: true` en OpenAPI. | `CP-H78-API-06`, `CP-H78-API-13`, `BUG-H78-API-05` (`CORREGIDO`) | Alcance UI en `sgrai-web` / API `APROBADO` |
| **CA-03** | Transición atómica: `evento_prevencion.estado = 'COMPLETADA'`, liberación de cuadrillas/patrullas a `DISPONIBLE` y restitución de herramientas. | Transición ACID, flujos `HU-30 -> HU-36 -> HU-78` / `HU-40 -> HU-78`, preservación de `'licencia'` y `disponible_terreno`, vehículos individuales en `DISPONIBLE`, exclusión de bajas lógicas y respuesta completa con `mision`/`patrulla` verificados al 100%. | `BUG-H78-API-01`, `02`, `04`, `06` (`CORREGIDO`), `CP-H78-API-09`..`16` | **`APROBADO`** |
| **CA-04** | Emisión WebSocket `punto_critico:actualizado` al Centro de Mando. | `punto_critico:actualizado` (coords reales), `recurso:actualizado` (`camelCase`), `prevencion:actualizada` (incluyendo sala `patrulla:{id}`), `patrulla:actualizada`, `cuadrilla:actualizada` y `mision:actualizada` emitidos sin duplicación multi-sala ni fuga anónima. | `BUG-H78-API-03`, `06` (`CORREGIDO`) | **`APROBADO`** |

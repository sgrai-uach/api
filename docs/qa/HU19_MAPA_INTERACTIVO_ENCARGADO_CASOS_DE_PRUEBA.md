# Documento Formal de Aseguramiento de Calidad (QA) — HU-19: Mapa Interactivo del Centro de Incidentes (`sgrai-api`)

---

## Ficha Técnica de Auditoría

| Atributo | Detalle |
|---|---|
| **Sistema** | SGRAI — Sistema de Gestión de Recursos para Atención de Incidentes |
| **Organismo Mandante** | Dirección de Gestión de Riesgos de Desastres (DGRD) — Municipalidad de Valdivia |
| **Historia de Usuario** | **HU-19**: Visión cartográfica interactiva con capas conmutables de incidentes, patrullas, cuadrillas y asistentes sociales en terreno para el Encargado |
| **Repositorio / Módulo** | `sgrai-api` (`incidentes`, `recursos-y-personal`, `geolocalizacion`, `seguridad`, `socket`, `openapi`, `db`, `scripts/seed`) |
| **Rama Auditada** | `feature/H19-mapa-interactivo-encargado` |
| **Desarrollador Asignado** | `MayraCarrillo` |
| **Fecha de Auditoría Inicial** | `13/12/2026 22:23 - 22:32` |
| **Fecha de Re-Test** | `14/12/2026 02:20 - 02:37` |
| **Versión / Stack Auditado** | `api@0.14.0` — Next.js 16.3.4 (App Router Route Handlers), TypeScript, Kysely, PostgreSQL 16 + PostGIS 3.4, Redis 7, Socket.io 4.8.3, Zod + OpenAPI 3.0, Vitest 3.2.7 |
| **Estado Final del Dictamen QA** | **🔴 RECHAZADO EN RE-TEST — 2 Defectos Abiertos (`BUG-H19-API-05`, `BUG-H19-API-08`) y 6 Corregidos (`BUG-H19-API-01` a `04`, `06`, `07`)** |

> **Frontera de arquitectura:** El renderizado cartográfico con Leaflet en `/gestion/centro-incidentes`, el selector de vista Kanban/Mapa, los marcadores SVG con `lucide-react` y la paleta institucional sin emojis, el control de capas visual, popups/drawers y las pruebas de rendimiento con más de 100 marcadores simultáneos en navegador corresponden al repositorio **`sgrai-web`**. Este informe cubre exclusivamente la auditoría técnica del backend **`sgrai-api`**.

---

## 1. Resumen Ejecutivo

Se ejecutó la ronda completa de **Re-Test** técnico sobre la rama `feature/H19-mapa-interactivo-encargado` tras la integración de `origin/develop` (`0` commits de atraso y `0` conflictos de fusión) y los fixes aplicados sobre los siete hallazgos iniciales (`BUG-H19-API-01` a `BUG-H19-API-07`). La verificación comprendió chequeo estático (`tsc --noEmit`, `eslint`), compilación de producción (`next build`), migraciones Kysely (`048_indices_mapa_encargado`), planes de ejecución `EXPLAIN` en PostgreSQL 16 + PostGIS, suite unitaria focalizada (`13` archivos / `70` tests), suite completa de regresión (`npm test`), pruebas en vivo HTTP/REST y pruebas WebSocket Engine.IO v4 / Socket.io v4 sobre `http://127.0.0.1:3098`.

El Re-Test confirma la **corrección efectiva de seis (6) de los siete (7) defectos iniciales** (`BUG-H19-API-01`, `02`, `03`, `04`, `06` y `07`): el canal WebSocket `mapa` ya aplica control RBAC dual (`geolocalizacion:mapa:leer` o `incidentes:kanban`) sin fugas hacia sockets anónimos ni duplicación 3x en `patrulla:actualizada`; `PATCH /api/personal/ubicacion` rechaza roles no operativos (`403 Forbidden`) y marcas temporales retrógradas (`409 Conflict`); el rol `SUPERVISOR` (HU-49) recupera acceso `200 OK` en `/api/incidentes/mapa` y `/api/recursos/terreno/mapa`; Redis + `bbox` operan coherentemente; los `bbox` malformados devuelven `400 Bad Request`; y `npm run seed:h19` queda integrado en `scripts/seed/index.ts`.

No obstante, el dictamen permanece **RECHAZADO** debido a **dos (2) hallazgos bloqueantes activos**:
1. **`BUG-H19-API-05` (Persiste Abierto):** aunque se incorporó el filtro `cuadrilla.activo = true`, la contaminación cruzada de coordenadas entre patrullas que comparten `usuario_lider_id` **se reproduce en vivo** tras ejecutar `npm run seed:h19`: `PV-NORTE-100`, `PV-COSTA-01` y `PV-COSTA-02` continúan devolviendo la misma coordenada (`[-73.3892, -39.8655]`), al igual que `HOLA` (`[-73.2145, -39.8112]`) y `PV-SUR-01` (`[-73.2295, -39.8442]`), debido a que `upsertUbicacionPersonal` sobrescribe `personal.ultima_actualizacion_ubicacion` milisegundos después de `patrulla_verificadora.ultima_actualizacion_ubicacion`.
2. **`BUG-H19-API-08` (Nuevo — Regresión Bloqueante en Vitest):** los cambios en `telemetria.handler.ts` (`verificarAlgunPermiso`) y `src/lib/socket/index.ts` (`io.to([...rooms])`) rompieron **2 pruebas de la suite completa** (`src/lib/socket/__tests__/telemetria.test.ts:373` y `src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts:834`), provocando que `npm test -- --reporter=dot` finalice con código de salida `1`.

### Cobertura y Resultados Cuantitativos (Re-Test)

| Métrica de Calidad | Resultado Inicial | Resultado Re-Test | Observaciones Técnicas |
|---|:---:|:---:|---|
| **Total de Registros en Matriz** | **23** | **24** | 8 registros de defectos (`BUG-H19-API-01` a `08`) + 16 casos de validación/integración (`CP-H19-API-01` a `16`) |
| **Defectos Corregidos (`CORREGIDO`)** | **0** | **6** | `BUG-H19-API-01`, `BUG-H19-API-02`, `BUG-H19-API-03`, `BUG-H19-API-04`, `BUG-H19-API-06`, `BUG-H19-API-07` |
| **Defectos Abiertos (`ABIERTO`)** | **7** | **2** | `BUG-H19-API-05` (Alta — clonación multi-patrulla persistente) y `BUG-H19-API-08` (Crítica — 2 fallos en suite Vitest) |
| **Casos Funcionales/Seguridad (`APROBADO` / `FALLIDO`)** | **16 / 0** | **15 / 1** | `CP-H19-API-01..14` y `16` aprobados; `CP-H19-API-15` fallido por los 2 errores en suite completa `npm test` |
| **Suite Completa (`npm test -- --reporter=dot`)** | `139/139` (`1407/1407`) | **🔴 `185/187` (`1703/1705`)** | 2 archivos/tests fallidos (`telemetria.test.ts:373` y `evento-prevencion.asignar.service.test.ts:834`) |
| **Suite Focalizada H19/Geoloc/Socket/OpenAPI** | `11/11` (`52/52`) | **✅ `13/13` (`70/70`)** | Incluye rutas H19 (`route.test.ts`), `incidente-mapa.test.ts`, `socket-rooms.test.ts`, `geolocalizacion` y `openapi` |
| **Filtro `-t` Rutas H19** | `3/3` (`12/12`) | **✅ `3/3` (`17/17`)** | `17 passed \| 1688 skipped (1705)` |
| **Análisis Estático (`tsc` y `eslint`)** | `0` errores | **✅ `0` errores** | `npx next typegen && npx tsc --noEmit` y `npm run lint` con salida `0` |
| **Compilación de Producción (`npm run build`)** | Exitosa (`33/33`) | **✅ Exitosa (`36/36`)** | Next.js 16.3.4 Turbopack compila en `3.3s` con todas las rutas H19 |
| **Sincronización Git y Migraciones** | `153` detrás (`13` conf.) | **✅ `0` detrás (`0` conf.)** | `git rev-list` retorna `0\t8`; migración `048_indices_mapa_encargado` aplicada y `EXPLAIN` usa `Index Scan` |

---

## 2. Registro Técnico de Defectos Detectados

| ID Defecto | Descripción Resumida del Hallazgo | Severidad | Archivos Afectados | Fecha Hallazgo | Solución / Commit (Conventional Commits) | Fecha Re-Test | Estado Actual |
|---|---|:---:|---|:---:|---|:---:|:---:|
| `BUG-H19-API-01` | Sala WebSocket `mapa` y salas operativas sin control RBAC, broadcast global `(io as any).emit(...)` hacia ciudadanos anónimos, entrega duplicada 3x y omisión de `asistencia_social:creada` en `mapa` | Crítica | `src/lib/socket/telemetria.handler.ts`, `src/lib/socket/index.ts`, `docs/api/geolocalizacion.md` | `13/12/2026 22:28` | `merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)` | `14/12/2026 02:34` | `CORREGIDO` |
| `BUG-H19-API-02` | `PATCH /api/personal/ubicacion` omite validar `usuario.activo`, rol/permiso y `disponible_terreno`, sobrescribe timestamps atrasados y diverge del esquema OpenAPI | Crítica | `src/app/api/personal/ubicacion/route.ts`, `src/modules/geolocalizacion/telemetria.service.ts`, `src/modules/geolocalizacion/telemetria.repository.ts`, `src/modules/geolocalizacion/telemetria.schema.ts` | `13/12/2026 22:29` | `merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)` | `14/12/2026 02:35` | `CORREGIDO` |
| `BUG-H19-API-03` | Desincronización de `153` commits frente a `origin/develop` (`13` conflictos), ruptura RBAC/contrato con `SUPERVISOR` (HU-49) en `/api/incidentes/mapa` y migración `048` incompatible | Alta | `src/app/api/incidentes/mapa/route.ts`, `src/modules/incidentes/incidente-mapa.*`, `src/modules/geolocalizacion/*`, `src/lib/socket/index.ts`, `src/lib/openapi/index.ts`, `src/lib/db/migrations/048_indices_mapa_encargado.ts`, `docs/api/*` | `13/12/2026 22:26` | `merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)` | `14/12/2026 02:33` | `CORREGIDO` |
| `BUG-H19-API-04` | Filtro espacial `bbox` en `GET /api/recursos/terreno/mapa` se ejecuta en SQL antes de fusionar telemetría viva de Redis, descartando unidades activas sin ubicación persistida | Alta | `src/modules/recursos-y-personal/terreno-mapa.repository.ts`, `src/modules/recursos-y-personal/terreno-mapa.service.ts`, `src/modules/geolocalizacion/telemetria.repository.ts` | `13/12/2026 22:29` | `merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)` | `14/12/2026 02:34` | `CORREGIDO` |
| `BUG-H19-API-05` | Persiste contaminación cruzada de coordenadas entre patrullas con mismo `usuario_lider_id` (`PV-NORTE-100`, `PV-COSTA-01` y `PV-COSTA-02` retornan `[-73.3892, -39.8655]`); filtro `c.activo = true` sí fue corregido | Alta | `src/modules/recursos-y-personal/terreno-mapa.repository.ts`, `src/modules/geolocalizacion/telemetria.repository.ts`, `scripts/seed-h19-mapa.ts` | `13/12/2026 22:27` | `Pendiente (Rechazado en Code Review)` | `(Pendiente)` | `ABIERTO` |
| `BUG-H19-API-06` | `BboxQueryParamSchema` convierte segmentos vacíos en `0` (`HTTP 200` ante `bbox` malformado) e `incidente-mapa.repository.ts` excluye variantes `'En Atención'` y omite `LIMIT` | Media | `src/modules/geolocalizacion/mapa.schema.ts`, `src/modules/incidentes/incidente-mapa.repository.ts` | `13/12/2026 22:29` | `merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)` | `14/12/2026 02:33` | `CORREGIDO` |
| `BUG-H19-API-07` | `scripts/seed-h19-mapa.ts` no está integrado al orquestador oficial (`scripts/seed/index.ts` / `package.json`) y referencia UUID local inexistente en seeds base | Media | `scripts/seed-h19-mapa.ts`, `scripts/seed/index.ts`, `package.json` | `13/12/2026 22:26` | `merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)` | `14/12/2026 02:35` | `CORREGIDO` |
| `BUG-H19-API-08` | Regresión en suite Vitest (`185/187`): cambios en `telemetria.handler.ts` (`verificarAlgunPermiso`) y `src/lib/socket/index.ts` (`io.to([...rooms])`) rompen `telemetria.test.ts:373` y `evento-prevencion.asignar.service.test.ts:834` | Crítica | `src/lib/socket/__tests__/telemetria.test.ts`, `src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts`, `src/lib/socket/telemetria.handler.ts`, `src/lib/socket/index.ts` | `14/12/2026 02:30` | `Pendiente (Rechazado en Code Review)` | `(Pendiente)` | `ABIERTO` |

### Detalle Forense de Hallazgos Abiertos y Observaciones del Re-Test

#### `BUG-H19-API-05` *(Permanece ABIERTO)* — Contaminación Cruzada de Ubicación entre Patrullas con Mismo `usuario_lider_id`
- **Severidad:** Alta
- **Estado parcial:** La primera parte del hallazgo fue corregida (`listarCuadrillasTerrenoMapaRepo` en `src/modules/recursos-y-personal/terreno-mapa.repository.ts`, líneas 125–126, aplica `.where("c.activo", "=", true)` y `.where("c.eliminado_en", "is", null)`, validado en vivo con `15` cuadrillas activas y exclusión de las `2` inactivas).
- **Causa raíz persistente:**
  1. `scripts/seed-h19-mapa.ts` (líneas 109–131) actualiza primero `patrulla_verificadora.ultima_actualizacion_ubicacion = new Date()` y, acto seguido dentro del mismo ciclo `for`, llama a `upsertUbicacionPersonal` sobre el `usuario_lider_id` con un nuevo `new Date()` (~`4 ms` a `33 ms` posterior). En líderes compartidos (`d1000000-...-0003` para `PV-NORTE-100`, `PV-COSTA-01` y `PV-COSTA-02`; `d1000000-...-0004` para `HOLA` y `PV-CALLE-01`; `d1000000-...-0002` para `PV-SUR-01` y `PV-SUR-02`), la última patrulla procesada deja `personal.ultima_actualizacion_ubicacion` estrictamente posterior a **todas** las patrullas de ese líder.
  2. `listarPatrullasTerrenoMapaRepo` en `src/modules/recursos-y-personal/terreno-mapa.repository.ts` (líneas 51–65) evalúa `pv.ultima_actualizacion_ubicacion >= COALESCE(p.ultima_actualizacion_ubicacion, to_timestamp(0))`. Como `p.ultima_actualizacion_ubicacion` es milisegundos más reciente, la rama `ELSE ST_X(p.ultima_ubicacion)` se activa para todas las patrullas de ese líder, clonando una única coordenada sobre patrullas distintas. El mismo fenómeno ocurre en operación si el líder transmite telemetría sincronizando `personal.ultima_ubicacion` desde una de sus patrullas.
- **Evidencia empírica en Re-Test tras `npm run seed:h19` (`14/12/2026 02:35`):**
  - PostgreSQL (`patrulla_verificadora` vs `personal`): `PV-NORTE-100` (`pv_loc = POINT(-73.2459 -39.8142)`, `pv_ts = 2026-12-14T05:35:22.651Z`), `PV-COSTA-01` (`pv_loc = POINT(-73.3945 -39.8585)`, `pv_ts = ...674Z`), `PV-COSTA-02` (`pv_loc = POINT(-73.3892 -39.8655)`, `pv_ts = ...680Z`), frente a `p_loc = POINT(-73.3892 -39.8655)` (`p_ts = ...684Z`).
  - `GET /api/recursos/terreno/mapa?tipoUnidad=PATRULLA`: `PV-NORTE-100`, `PV-COSTA-01` y `PV-COSTA-02` devolvieron idénticas coordenadas `[-73.3892, -39.8655]` y timestamp `2026-12-14T05:35:22.684Z`. Análogamente, `HOLA` y `PV-CALLE-01` devolvieron `[-73.2145, -39.8112]`, y `PV-SUR-01` y `PV-SUR-02` devolvieron `[-73.2295, -39.8442]`.

#### `BUG-H19-API-08` *(Nuevo — ABIERTO)* — Regresión Bloqueante en la Suite Completa Vitest (`2/187` Archivos Fallidos)
- **Severidad:** Crítica
- **Causa raíz en código:**
  1. En `src/lib/socket/telemetria.handler.ts` (líneas 124–129), la autorización de ingreso a `"mapa"` pasó de `verificarPermiso` a `verificarAlgunPermiso(socketData.userId, [PERMISO_VER_MAPA, PERMISO_KANBAN_INCIDENTES])`. Sin embargo, `src/lib/socket/__tests__/telemetria.test.ts` (líneas 351–376) solo espía/mockea `authService.verificarPermiso`, dejando que la llamada real a `verificarAlgunPermiso` consulte la base/servicio sin mock y rechace al usuario de prueba autorizado en la línea `373` (`expected false to be true`).
  2. En `src/lib/socket/index.ts` (línea 211), `emitirEventoASalas` unificó el broadcast con `(io.to([...rooms]) as any).emit(event, payload)`. La prueba `src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts` (líneas 792–849) define un doble `fakeIo = { to: (room: string) => ... }` que asume llamadas individuales con `string`, registrando un arreglo anidado `[ [ 'sala:encargados', 'encargado', 'mapa', ... ] ]` en lugar de `Array<string>` y fallando la aserción en la línea `834`.
- **Evidencia empírica (`npm test -- --reporter=dot`):** `Test Files  2 failed | 185 passed (187)`, `Tests  2 failed | 1703 passed (1705)` (`exit 1`).

#### Observaciones Menores Documentadas en Re-Test
- En `docs/api/recursos-y-personal.md` (línea 1135), la descripción de `GET /api/recursos/terreno/mapa` continúa indicando únicamente `Requiere permiso incidentes:kanban`, sin reflejar la aceptación alternativa de `geolocalizacion:mapa:leer` implementada en `src/app/api/recursos/terreno/mapa/route.ts`.
- En `src/lib/socket/index.ts`, los métodos `notificarMisionAsignada` y `notificarMisionActualizada` (rutas de eventos de misión dentro de `emitirYPropagarPorRedis`) continúan iterando `for (const room of rooms)` localmente en memoria (aunque sin llamadas globales `(io as any).emit`), mientras `emitirEventoASalas` ya utiliza `io.to([...rooms]).emit(...)`.
- La migración `048_indices_mapa_encargado.ts` mantiene el prefijo `048_` frente a la línea base `099_` de `develop` (funciona mediante `allowUnorderedMigrations: true` y su índice `idx_incidente_mapa_activos` ya coincide con `upper(estado)`).

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `BUG-H19-API-01` | Control RBAC en sala WebSocket mapa, eliminación de broadcast global y deduplicación multi-sala | Seguridad / Tiempo Real | Integración (E2E) | Crítica | Servidor Socket.io activo con Redis Pub/Sub; sockets para Anónimo (`seguimiento:12345678`), `CALL_CENTER`, `BRIGADISTA`, `SUPERVISOR` y `ENCARGADO` (`encargado` + `mapa`) | `join("mapa")` y `join("encargado")` con tokens `CALL_CENTER`/`BRIGADISTA`/`SUPERVISOR` + `PATCH /api/patrullas/f1000000-0000-4000-8000-000000000010/estado` (`{"estado":"DISPONIBLE"}`) | Rechazar `join("mapa")` a roles sin permiso cartográfico; 0 eventos operativos al socket anónimo; 1 copia por socket autorizado; emitir `asistencia_social:creada` a `mapa` | `CALL_CENTER` y `BRIGADISTA` rechazados (`{ok:false}`); `SUPERVISOR` y `ENCARGADO` aceptados (`{ok:true}`); Anónimo `0` eventos; `ENCARGADO` (`encargado`+`mapa`) recibió exactamente `1` evento `patrulla:actualizada`; `SALAS_ASISTENCIA_SOCIAL` incluye `mapa` | `CORREGIDO` | `13/12/2026 22:28` | `14/12/2026 02:34` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `BUG-H19-API-02` | Validación de usuario activo, RBAC/rol y monotonicidad temporal en `PATCH /api/personal/ubicacion` | Seguridad / Integridad | Integración (E2E) | Crítica | Servidor activo; usuarios `BRIGADISTA` (`brigadista.est2a@valdivia.cl`), `PATRULLA_VERIFICADORA` (`pedro.patrulla@valdivia.cl`) y `ASISTENTE_SOCIAL` (`asistente.social@valdivia.cl`) | `PATCH /api/personal/ubicacion` con `TOKEN_BRIGADISTA`, `TOKEN_PEDRO` (`timestamp: 2020-01-01T00:00:00.000Z`) y `TOKEN_AS` (`2026-12-14T06:00:00.000Z` seguido de `05:59:00.000Z`) | Rechazar rol sin permiso (`403`), rechazar timestamp atrasado (`409 Conflict`) y alinear DTO OpenAPI con `nombre`, `rolCodigo`, `403` y `409` | `BRIGADISTA` recibió `HTTP 403`; `pedro.patrulla` recibió `HTTP 409`; `ASISTENTE_SOCIAL` recibió `HTTP 200` (`nombre`, `rolCodigo`) y `409` al retroceder; OpenAPI expone `403`, `409`, `nombre` y `rolCodigo` | `CORREGIDO` | `13/12/2026 22:29` | `14/12/2026 02:35` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `BUG-H19-API-03` | Sincronización con `origin/develop`, compatibilidad RBAC con `SUPERVISOR` (HU-49) y migración 048 | Integración / BD / SCM | Sistema | Alta | Rama `feature/H19-mapa-interactivo-encargado` frente a `origin/develop`; usuario `supervisor@valdivia.cl` con `geolocalizacion:mapa:leer` | `git rev-list --left-right --count origin/develop...HEAD`; `git merge-tree --write-tree`; `GET /api/incidentes/mapa` con `TOKEN_SUPERVISOR`; `EXPLAIN` en PostgreSQL | 0 conflictos de fusión con `develop`, acceso `200 OK` para `SUPERVISOR` (`estandar` y `geojson`) y migración con índice utilizable | `0` commits detrás y `0` conflictos; `SUPERVISOR` obtuvo `HTTP 200` en `/api/incidentes/mapa` (`34` registros) y `/api/recursos/terreno/mapa`; migración `048` aplicada y `EXPLAIN` usa `Index Scan using idx_incidente_mapa_activos` | `CORREGIDO` | `13/12/2026 22:26` | `14/12/2026 02:33` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `BUG-H19-API-04` | Coherencia entre filtro espacial `bbox` y telemetría viva de Redis en `GET /api/recursos/terreno/mapa` | Funcional / Geoespacial | Integración (E2E) | Alta | `CUADRILLA` `c1000000-0000-4000-8000-000000000001` con `personal.ultima_ubicacion = NULL` en BD y clave viva + set `telemetria:unidades_activas` en Redis `(-73.2412, -39.8192)` | `GET /api/recursos/terreno/mapa?tipoUnidad=CUADRILLA&bbox=-73.30,-39.88,-73.18,-39.76` con token `ENCARGADO` | Retornar `HTTP 200` incluyendo la cuadrilla activa dentro del `bbox` (`total >= 1`) | Tanto sin `bbox` como con `bbox` Valdivia retornó `HTTP 200` con `metadata.total: 1` y `coordinates: [-73.2412, -39.8192]` | `CORREGIDO` | `13/12/2026 22:29` | `14/12/2026 02:34` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `BUG-H19-API-05` | Filtro `cuadrilla.activo = true` y aislamiento de ubicación entre patrullas con mismo `usuario_lider_id` | Regla de Negocio / BD | Integración (E2E) | Alta | Cuadrillas inactivas en BD y patrullas con líderes compartidos (`PV-NORTE-100`, `PV-COSTA-01` y `PV-COSTA-02` bajo `d1000000-...-0003`) tras `npm run seed:h19` | `GET /api/recursos/terreno/mapa?tipoUnidad=CUADRILLA` y `?tipoUnidad=PATRULLA` con comparación contra PostgreSQL | Excluir cuadrillas inactivas y mantener coordenadas independientes de cada patrulla aunque compartan líder | `c.activo = true` ya filtra `15` cuadrillas activas, pero `upsertUbicacionPersonal` deja `p_ts` `4–33ms` posterior a `pv_ts` y `PV-NORTE-100`, `PV-COSTA-01` y `PV-COSTA-02` retornan idénticas `[-73.3892, -39.8655]` | `ABIERTO` | `13/12/2026 22:27` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H19-API-06` | Rechazo de `bbox` con segmentos vacíos y soporte de variantes históricas de `estado` en incidentes | Validación / Borde | Integración (API) | Media | Endpoint `GET /api/incidentes/mapa` activo con `REGEX_NUMERO_DECIMAL` y tope `LIMITE_MAXIMO_MAPA` | `GET /api/incidentes/mapa?bbox=-73.30,,-73.18,10` y `?bbox=-73.30,%20,-73.18,10` con token `ENCARGADO` | HTTP `400 Bad Request` detallando formato inválido de `bbox` y soporte de `'EN ATENCIÓN'` con `LIMIT` | Ambos queries con segmentos vacíos retornaron `HTTP 400 Bad Request`; `incidente-mapa.repository.ts` incluye variantes y `LIMIT 2000` cubiertos en unitarios | `CORREGIDO` | `13/12/2026 22:29` | `14/12/2026 02:33` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `BUG-H19-API-07` | Integración del seed cartográfico `seed-h19-mapa.ts` en `npm run db:seed` con usuarios canónicos | Datos de Prueba / DevEx | Sistema | Media | Base de datos PostgreSQL + orquestador `scripts/seed/index.ts` | `npm run seed:h19`, `npm run seed:h25 && npm run seed:h19` y `GET /api/recursos/terreno/mapa` | Módulo `h19` ejecutable desde `db:seed` / `npm run seed:h19` usando usuarios canónicos de `h25` sin UUID locales | `npm run seed:h19` integrado en `package.json` y `scripts/seed/index.ts`; `h25 + h19` pobla `32` unidades (`15` patrullas, `15` cuadrillas, `2` asistentes sociales) | `CORREGIDO` | `13/12/2026 22:26` | `14/12/2026 02:35` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `BUG-H19-API-08` | Regresión en suite completa Vitest tras cambios RBAC de sala `mapa` y `emitirEventoASalas` (`io.to([...rooms])`) | Regresión / Unitaria | Unitaria / Integración | Crítica | Suite Vitest del repositorio completo (`187` archivos, `1705` pruebas) | `npm test -- --reporter=dot` y `npx vitest run src/lib/socket/__tests__/telemetria.test.ts src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts` | `187/187` archivos (`1705/1705` tests) aprobados con código de salida `0` | Fallaron `2` archivos (`185 passed`, `2 failed`): `telemetria.test.ts:373` (mockea `verificarPermiso` en vez de `verificarAlgunPermiso`) y `evento-prevencion.asignar.service.test.ts:834` (`fakeIo.to` espera `string` en vez de `string[]`) | `ABIERTO` | `14/12/2026 02:30` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `CP-H19-API-01` | Rechazar acceso anónimo a `GET /api/incidentes/mapa` y `GET /api/recursos/terreno/mapa` sin cabecera `Authorization` | Seguridad (Auth) | Integración (API) | Crítica | Endpoints cartográficos activos sin enviar token | `GET /api/incidentes/mapa` sin cabecera `Authorization` | HTTP `401 Unauthorized` solicitando `Authorization: Bearer <token>` | HTTP `401` con `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}` | `APROBADO` | `13/12/2026 22:27` | `14/12/2026 02:33` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-02` | Rechazar token JWT inválido o expirado en endpoints cartográficos | Seguridad (Auth) | Integración (API) | Crítica | Token Bearer manipulado con firma inválida | `GET /api/incidentes/mapa` con Header `Authorization: Bearer token.invalido.firma` | HTTP `401 Unauthorized` indicando token inválido o expirado | HTTP `401` con `{"message":"Token de sesión inválido o expirado."}` | `APROBADO` | `13/12/2026 22:30` | `14/12/2026 02:33` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-03` | Denegar acceso en `GET /api/incidentes/mapa` y `GET /api/recursos/terreno/mapa` a rol `CALL_CENTER` sin permisos cartográficos | Seguridad (RBAC) | Integración (API) | Crítica | Usuario `callcenter@valdivia.cl` autenticado vía `POST /api/seguridad/login` | `GET /api/incidentes/mapa` y `GET /api/recursos/terreno/mapa` con Header `Authorization: Bearer <TOKEN_CALL_CENTER>` | HTTP `403 Forbidden` detallando permisos requeridos (`geolocalizacion:mapa:leer` o `incidentes:kanban`) | HTTP `403` en ambos endpoints con `{"message":"No cuenta con ninguno de los permisos requeridos: geolocalizacion:mapa:leer, incidentes:kanban"}` | `APROBADO` | `13/12/2026 22:30` | `14/12/2026 02:33` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `CP-H19-API-04` | Consultar capa GeoJSON EPSG:4326 y estándar de incidentes activos para `ENCARGADO` y `SUPERVISOR` | Funcional (Happy Path) | Integración (E2E) | Crítica | Usuarios `encargado@valdivia.cl` y `supervisor@valdivia.cl` autenticados; 34 incidentes activos en PostgreSQL | `GET /api/incidentes/mapa?formato=geojson` (`ENCARGADO`) y `/api/incidentes/mapa` + `?formato=geojson` (`SUPERVISOR`) | HTTP `200 OK` con `FeatureCollection` (`srid: 4326`) y formato estándar `{ message, data, meta }`, solo estados activos | HTTP `200 OK` retornando `total: 34`, `srid: 4326`, coordenadas `[lng, lat]` y estados `REPORTADO`, `VERIFICANDO`, `EN_ATENCION` | `APROBADO` | `13/12/2026 22:27` | `14/12/2026 02:33` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `CP-H19-API-05` | Filtrar capa GeoJSON de incidentes con requerimiento de ficha FIBE (`requiereAsistenciaSocial=true` y `false`) | Funcional (CA-2) | Integración (E2E) | Alta | Incidentes activos en BD con y sin marca `requiere_asistencia_social` | `GET /api/incidentes/mapa?formato=geojson&requiereAsistenciaSocial=true` y `false` con `TOKEN_ENCARGADO` | HTTP `200 OK` particionando exactamente incidentes FIBE (`true`) y no FIBE (`false`) sin referencias a albergues/DIDECO | `?requiereAsistenciaSocial=true` retornó `total: 6` (100% `true`); `?requiereAsistenciaSocial=false` retornó `total: 28` (100% `false`) | `APROBADO` | `13/12/2026 22:31` | `14/12/2026 02:33` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-06` | Filtrar incidentes por `delegacionId`, `prioridad` y `bbox` válido, y rechazar estado terminal `RESUELTO` | Funcional (CA-6) | Integración (E2E) | Alta | Incidentes georreferenciados activos en PostgreSQL según contrato activo H19/HU-49 | Queries `delegacionId=30000000-...-0001`, `prioridad=CRITICA`, `bbox=-73.30,-39.88,-73.18,-39.76` (`formato=geojson`) y `estado=RESUELTO` | HTTP `200 OK` respetando filtros activos y `400 Bad Request` para estado terminal `RESUELTO` | Norte retornó `4`, `CRITICA` retornó `5`, `bbox` Valdivia retornó `31`; `?estado=RESUELTO` retornó `HTTP 400` con enum activo permitido | `APROBADO` | `13/12/2026 22:31` | `14/12/2026 02:33` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `CP-H19-API-07` | Rechazar parámetros query inválidos en `GET /api/incidentes/mapa` | Validación (Zod) | Integración (API) | Media | Usuario `ENCARGADO` autenticado | Queries `?bbox=invalido&delegacionId=no-uuid`, `?bbox=-73.30,,-73.18,10`, `?bbox=-73.30,%20,-73.18,10` | HTTP `400 Bad Request` detallando campos inválidos en arreglo `errors` | HTTP `400` en todas las combinaciones con mensajes Zod para `bbox` y `delegacionId` | `APROBADO` | `13/12/2026 22:30` | `14/12/2026 02:33` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `CP-H19-API-08` | Consultar capa GeoJSON de unidades en terreno (`GET /api/recursos/terreno/mapa`) por tipo (`PATRULLA`, `CUADRILLA`, `ASISTENTE_SOCIAL`) y estado | Funcional (CA-2 / CA-6) | Integración (E2E) | Alta | Unidades georreferenciadas en PostgreSQL tras `seed:h25` + `seed:h19`; `ENCARGADO` y `SUPERVISOR` autenticados | `GET /api/recursos/terreno/mapa`, `?tipoUnidad=PATRULLA&estado=EN_VERIFICACION`, `?tipoUnidad=CUADRILLA`, `?tipoUnidad=ASISTENTE_SOCIAL` | HTTP `200 OK` con `FeatureCollection` (`srid: 4326`), desglose de los 3 tipos de unidad y filtros consistentes | `EN_VERIFICACION` retornó `3` (`PV-SUR-01`, `PV-COSTA-01`, `PV-NORTE-100`); tras `seed:h25+h19` total `32` (`PATRULLA: 15`, `CUADRILLA: 15`, `ASISTENTE_SOCIAL: 2`) | `APROBADO` | `13/12/2026 22:31` | `14/12/2026 02:35` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `CP-H19-API-09` | Rechazar parámetros query inválidos en `GET /api/recursos/terreno/mapa` | Validación (Zod) | Integración (API) | Media | Usuario `ENCARGADO` autenticado | `?tipoUnidad=DRON` | HTTP `400 Bad Request` indicando catálogo permitido (`PATRULLA`, `CUADRILLA`, `ASISTENTE_SOCIAL`) | HTTP `400` con `errors` detallando `tipoUnidad` inválido | `APROBADO` | `13/12/2026 22:30` | `14/12/2026 02:33` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-10` | Validar rechazo de acceso anónimo y payload inválido en `PATCH /api/personal/ubicacion` | Seguridad / Validación | Integración (API) | Alta | Endpoint `PATCH /api/personal/ubicacion` activo y suite `personal/ubicacion/__tests__/route.test.ts` | `PATCH /api/personal/ubicacion` sin header `Authorization` + pruebas unitarias `route.test.ts` (`5/5`) | HTTP `401` ante ausencia de token y `400` ante JSON/coordenadas inválidas | HTTP `401` (`Se requiere cabecera...`) en vivo y `5/5` tests en `personal/ubicacion/__tests__/route.test.ts` aprobados | `APROBADO` | `13/12/2026 22:28` | `14/12/2026 02:34` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `CP-H19-API-11` | Retornar `HTTP 404` en `PATCH /api/personal/ubicacion` cuando el usuario autenticado no posee ficha en `personal` | Caso de Borde | Integración (API) | Media | Usuarios `encargado@valdivia.cl` y `admin@valdivia.cl` autenticados sin registro en tabla `personal` | `PATCH /api/personal/ubicacion` con `TOKEN_ENCARGADO` y `TOKEN_ADMIN`, body `{"lat":-39.8142,"lng":-73.2459}` | HTTP `404 Not Found` informando ausencia de ficha operativa en `personal` | HTTP `404` para ambos roles con `{"message":"El usuario autenticado no posee una ficha operativa en personal."}` | `APROBADO` | `13/12/2026 22:28` | `14/12/2026 02:34` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-12` | Bloquear suscripción anónima a la sala WebSocket `mapa` manteniendo acceso abierto a `seguimiento:{codigo}` | Seguridad (Auth) | Integración (Socket.io) | Crítica | Servidor Socket.io activo con middleware JWT | Socket sin token emitiendo `join("mapa")` y `join("seguimiento:12345678")` | Rechazar `mapa` con `{ok: false}` solicitando JWT y permitir `seguimiento:{codigo}` (`{ok: true}`) | `join("seguimiento:12345678")` retornó `{ok:true}` y `join("mapa")` anónimo retornó `{ok:false, error:"Se requiere autenticación JWT para suscribirse a la sala 'mapa'."}` | `APROBADO` | `13/12/2026 22:28` | `14/12/2026 02:34` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-13` | Validar transmisión de `telemetria:posicion` en vivo hacia sala `mapa` y documentación de coordenadas base Valdivia | Funcional / Documentación | Integración / Docs | Alta | Suite `telemetria.test.ts`, `COORDENADAS_BASE_VALDIVIA` y archivos `docs/api/*.md` | Simulador Socket.io en `telemetria.test.ts` + revisión de `mapa.schema.ts` y `docs/api/geolocalizacion.md` | Retransmisión en tiempo real hacia `mapa`, pausa por `telemetria:detener` y coordenadas `(-39.8142, -73.2459)` EPSG:4326 documentadas | Tests de retransmisión `telemetria:posicion` y `telemetria:detener` aprobados en `telemetria.test.ts` (`5/6`; el fallo restante es de mock RBAC `BUG-H19-API-08`); falta agregar `geolocalizacion:mapa:leer` en `docs/api/recursos-y-personal.md` | `APROBADO` | `13/12/2026 22:31` | `14/12/2026 02:36` | docs(api): documentar endpoints cartográficos, sala mapa y coordenadas base Valdivia |
| `CP-H19-API-14` | Verificar registro de los endpoints cartográficos H19, unión estándar/GeoJSON y errores en `GET /openapi.json` | Contrato API | Integración (E2E) | Alta | Servidor activo y generador `zod-to-openapi` | `GET /openapi.json` inspeccionando `/api/incidentes/mapa`, `/api/recursos/terreno/mapa` y `/api/personal/ubicacion` | Rutas registradas en OpenAPI 3.0 con `BearerAuth`, `anyOf` estándar/GeoJSON en `/api/incidentes/mapa` y respuestas `200`/`403`/`409` en `/api/personal/ubicacion` | Las 3 rutas cumplen en OpenAPI con `anyOf` en `/api/incidentes/mapa` y `403`, `409`, `nombre` y `rolCodigo` en `/api/personal/ubicacion` | `APROBADO` | `13/12/2026 22:27` | `14/12/2026 02:34` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `CP-H19-API-15` | Ejecutar pruebas unitarias focalizadas H19 (`-t`, `13` archivos) y suite completa de regresión en Vitest | Regresión / Unitaria | Unitaria | Crítica | Dependencias instaladas; entorno Vitest operativo sobre commit `HEAD` | Filtro `-t` sobre rutas H19 (`incidentes/mapa`, `terreno/mapa`, `personal/ubicacion`), suite focalizada (`13` archivos) y `npm test -- --reporter=dot` | 100% de pruebas unitarias aprobadas sin fallos en suites focalizada y completa | `-t` aprobó `3/3` (`17/17`); focalizada aprobó `13/13` (`70/70`); pero `npm test -- --reporter=dot` FALLÓ con `185 passed`, `2 failed` (`187` archivos: `telemetria.test.ts:373` y `evento-prevencion.asignar.service.test.ts:834`) | `FALLIDO` | `13/12/2026 22:31` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `CP-H19-API-16` | Validar chequeo estático TypeScript, ESLint y build de producción Next.js | Calidad Estática / Build | Sistema | Crítica | Código sincronizado de rama `feature/H19-mapa-interactivo-encargado` | `npx next typegen && npx tsc --noEmit && npm run lint && npm run build` | 0 errores de tipado, 0 errores ESLint y compilación Next.js exitosa con rutas H19 | `typegen`, `tsc --noEmit` y `eslint` exit `0`; `next build` compiló en `3.3s` (`✓ Compiled successfully in 3.3s`) generando `36/36` páginas estáticas | `APROBADO` | `13/12/2026 22:30` | `14/12/2026 02:32` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |

---

## 4. Bloque TSV para Importación a Planilla de Control

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H19-API-01	Control RBAC en sala WebSocket mapa, eliminación de broadcast global y deduplicación multi-sala	Seguridad / Tiempo Real	Integración (E2E)	Crítica	Servidor Socket.io activo con Redis Pub/Sub; sockets para Anónimo (seguimiento:12345678), CALL_CENTER, BRIGADISTA, SUPERVISOR y ENCARGADO (encargado + mapa)	join("mapa") y join("encargado") con tokens CALL_CENTER/BRIGADISTA/SUPERVISOR + PATCH /api/patrullas/f1000000-0000-4000-8000-000000000010/estado ({"estado":"DISPONIBLE"})	Rechazar join("mapa") a roles sin permiso cartográfico; 0 eventos operativos al socket anónimo; 1 copia por socket autorizado; emitir asistencia_social:creada a mapa	CALL_CENTER y BRIGADISTA rechazados ({ok:false}); SUPERVISOR y ENCARGADO aceptados ({ok:true}); Anónimo 0 eventos; ENCARGADO (encargado+mapa) recibió exactamente 1 evento patrulla:actualizada; SALAS_ASISTENCIA_SOCIAL incluye mapa	CORREGIDO	13/12/2026 22:28	14/12/2026 02:34	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
BUG-H19-API-02	Validación de usuario activo, RBAC/rol y monotonicidad temporal en PATCH /api/personal/ubicacion	Seguridad / Integridad	Integración (E2E)	Crítica	Servidor activo; usuarios BRIGADISTA (brigadista.est2a@valdivia.cl), PATRULLA_VERIFICADORA (pedro.patrulla@valdivia.cl) y ASISTENTE_SOCIAL (asistente.social@valdivia.cl)	PATCH /api/personal/ubicacion con TOKEN_BRIGADISTA, TOKEN_PEDRO (timestamp: 2020-01-01T00:00:00.000Z) y TOKEN_AS (2026-12-14T06:00:00.000Z seguido de 05:59:00.000Z)	Rechazar rol sin permiso (403), rechazar timestamp atrasado (409 Conflict) y alinear DTO OpenAPI con nombre, rolCodigo, 403 y 409	BRIGADISTA recibió HTTP 403; pedro.patrulla recibió HTTP 409; ASISTENTE_SOCIAL recibió HTTP 200 (nombre, rolCodigo) y 409 al retroceder; OpenAPI expone 403, 409, nombre y rolCodigo	CORREGIDO	13/12/2026 22:29	14/12/2026 02:35	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
BUG-H19-API-03	Sincronización con origin/develop, compatibilidad RBAC con SUPERVISOR (HU-49) y migración 048	Integración / BD / SCM	Sistema	Alta	Rama feature/H19-mapa-interactivo-encargado frente a origin/develop; usuario supervisor@valdivia.cl con geolocalizacion:mapa:leer	git rev-list --left-right --count origin/develop...HEAD; git merge-tree --write-tree; GET /api/incidentes/mapa con TOKEN_SUPERVISOR; EXPLAIN en PostgreSQL	0 conflictos de fusión con develop, acceso 200 OK para SUPERVISOR (estandar y geojson) y migración con índice utilizable	0 commits detrás y 0 conflictos; SUPERVISOR obtuvo HTTP 200 en /api/incidentes/mapa (34 registros) y /api/recursos/terreno/mapa; migración 048 aplicada y EXPLAIN usa Index Scan using idx_incidente_mapa_activos	CORREGIDO	13/12/2026 22:26	14/12/2026 02:33	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
BUG-H19-API-04	Coherencia entre filtro espacial bbox y telemetría viva de Redis en GET /api/recursos/terreno/mapa	Funcional / Geoespacial	Integración (E2E)	Alta	CUADRILLA c1000000-0000-4000-8000-000000000001 con personal.ultima_ubicacion = NULL en BD y clave viva + set telemetria:unidades_activas en Redis (-73.2412, -39.8192)	GET /api/recursos/terreno/mapa?tipoUnidad=CUADRILLA&bbox=-73.30,-39.88,-73.18,-39.76 con token ENCARGADO	Retornar HTTP 200 incluyendo la cuadrilla activa dentro del bbox (total >= 1)	Tanto sin bbox como con bbox Valdivia retornó HTTP 200 con metadata.total: 1 y coordinates: [-73.2412, -39.8192]	CORREGIDO	13/12/2026 22:29	14/12/2026 02:34	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
BUG-H19-API-05	Filtro cuadrilla.activo = true y aislamiento de ubicación entre patrullas con mismo usuario_lider_id	Regla de Negocio / BD	Integración (E2E)	Alta	Cuadrillas inactivas en BD y patrullas con líderes compartidos (PV-NORTE-100, PV-COSTA-01 y PV-COSTA-02 bajo d1000000-...-0003) tras npm run seed:h19	GET /api/recursos/terreno/mapa?tipoUnidad=CUADRILLA y ?tipoUnidad=PATRULLA con comparación contra PostgreSQL	Excluir cuadrillas inactivas y mantener coordenadas independientes de cada patrulla aunque compartan líder	c.activo = true ya filtra 15 cuadrillas activas, pero upsertUbicacionPersonal deja p_ts 4-33ms posterior a pv_ts y PV-NORTE-100, PV-COSTA-01 y PV-COSTA-02 retornan idénticas [-73.3892, -39.8655]	ABIERTO	13/12/2026 22:27	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H19-API-06	Rechazo de bbox con segmentos vacíos y soporte de variantes históricas de estado en incidentes	Validación / Borde	Integración (API)	Media	Endpoint GET /api/incidentes/mapa activo con REGEX_NUMERO_DECIMAL y tope LIMITE_MAXIMO_MAPA	GET /api/incidentes/mapa?bbox=-73.30,,-73.18,10 y ?bbox=-73.30,%20,-73.18,10 con token ENCARGADO	HTTP 400 Bad Request detallando formato inválido de bbox y soporte de 'EN ATENCIÓN' con LIMIT	Ambos queries con segmentos vacíos retornaron HTTP 400 Bad Request; incidente-mapa.repository.ts incluye variantes y LIMIT 2000 cubiertos en unitarios	CORREGIDO	13/12/2026 22:29	14/12/2026 02:33	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
BUG-H19-API-07	Integración del seed cartográfico seed-h19-mapa.ts en npm run db:seed con usuarios canónicos	Datos de Prueba / DevEx	Sistema	Media	Base de datos PostgreSQL + orquestador scripts/seed/index.ts	npm run seed:h19, npm run seed:h25 && npm run seed:h19 y GET /api/recursos/terreno/mapa	Módulo h19 ejecutable desde db:seed / npm run seed:h19 usando usuarios canónicos de h25 sin UUID locales	npm run seed:h19 integrado en package.json y scripts/seed/index.ts; h25 + h19 pobla 32 unidades (15 patrullas, 15 cuadrillas, 2 asistentes sociales)	CORREGIDO	13/12/2026 22:26	14/12/2026 02:35	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
BUG-H19-API-08	Regresión en suite completa Vitest tras cambios RBAC de sala mapa y emitirEventoASalas (io.to([...rooms]))	Regresión / Unitaria	Unitaria / Integración	Crítica	Suite Vitest del repositorio completo (187 archivos, 1705 pruebas)	npm test -- --reporter=dot y npx vitest run src/lib/socket/__tests__/telemetria.test.ts src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts	187/187 archivos (1705/1705 tests) aprobados con código de salida 0	Fallaron 2 archivos (185 passed | 2 failed): telemetria.test.ts:373 (mockea verificarPermiso en vez de verificarAlgunPermiso) y evento-prevencion.asignar.service.test.ts:834 (fakeIo.to espera string en vez de string[])	ABIERTO	14/12/2026 02:30	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H19-API-01	Rechazar acceso anónimo a GET /api/incidentes/mapa y GET /api/recursos/terreno/mapa sin cabecera Authorization	Seguridad (Auth)	Integración (API)	Crítica	Endpoints cartográficos activos sin enviar token	GET /api/incidentes/mapa sin cabecera Authorization	HTTP 401 Unauthorized solicitando Authorization: Bearer <token>	HTTP 401 con {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}	APROBADO	13/12/2026 22:27	14/12/2026 02:33	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-02	Rechazar token JWT inválido o expirado en endpoints cartográficos	Seguridad (Auth)	Integración (API)	Crítica	Token Bearer manipulado con firma inválida	GET /api/incidentes/mapa con Header Authorization: Bearer token.invalido.firma	HTTP 401 Unauthorized indicando token inválido o expirado	HTTP 401 con {"message":"Token de sesión inválido o expirado."}	APROBADO	13/12/2026 22:30	14/12/2026 02:33	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-03	Denegar acceso en GET /api/incidentes/mapa y GET /api/recursos/terreno/mapa a rol CALL_CENTER sin permisos cartográficos	Seguridad (RBAC)	Integración (API)	Crítica	Usuario callcenter@valdivia.cl autenticado vía POST /api/seguridad/login	GET /api/incidentes/mapa y GET /api/recursos/terreno/mapa con Header Authorization: Bearer <TOKEN_CALL_CENTER>	HTTP 403 Forbidden detallando permisos requeridos (geolocalizacion:mapa:leer o incidentes:kanban)	HTTP 403 en ambos endpoints con {"message":"No cuenta con ninguno de los permisos requeridos: geolocalizacion:mapa:leer, incidentes:kanban"}	APROBADO	13/12/2026 22:30	14/12/2026 02:33	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
CP-H19-API-04	Consultar capa GeoJSON EPSG:4326 y estándar de incidentes activos para ENCARGADO y SUPERVISOR	Funcional (Happy Path)	Integración (E2E)	Crítica	Usuarios encargado@valdivia.cl y supervisor@valdivia.cl autenticados; 34 incidentes activos en PostgreSQL	GET /api/incidentes/mapa?formato=geojson (ENCARGADO) y /api/incidentes/mapa + ?formato=geojson (SUPERVISOR)	HTTP 200 OK con FeatureCollection (srid: 4326) y formato estándar { message, data, meta }, solo estados activos	HTTP 200 OK retornando total: 34, srid: 4326, coordenadas [lng, lat] y estados REPORTADO, VERIFICANDO, EN_ATENCION	APROBADO	13/12/2026 22:27	14/12/2026 02:33	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
CP-H19-API-05	Filtrar capa GeoJSON de incidentes con requerimiento de ficha FIBE (requiereAsistenciaSocial=true y false)	Funcional (CA-2)	Integración (E2E)	Alta	Incidentes activos en BD con y sin marca requiere_asistencia_social	GET /api/incidentes/mapa?formato=geojson&requiereAsistenciaSocial=true y false con TOKEN_ENCARGADO	HTTP 200 OK particionando exactamente incidentes FIBE (true) y no FIBE (false) sin referencias a albergues/DIDECO	?requiereAsistenciaSocial=true retornó total: 6 (100% true); ?requiereAsistenciaSocial=false retornó total: 28 (100% false)	APROBADO	13/12/2026 22:31	14/12/2026 02:33	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-06	Filtrar incidentes por delegacionId, prioridad y bbox válido, y rechazar estado terminal RESUELTO	Funcional (CA-6)	Integración (E2E)	Alta	Incidentes georreferenciados activos en PostgreSQL según contrato activo H19/HU-49	Queries delegacionId=30000000-...-0001, prioridad=CRITICA, bbox=-73.30,-39.88,-73.18,-39.76 (formato=geojson) y estado=RESUELTO	HTTP 200 OK respetando filtros activos y 400 Bad Request para estado terminal RESUELTO	Norte retornó 4, CRITICA retornó 5, bbox Valdivia retornó 31; ?estado=RESUELTO retornó HTTP 400 con enum activo permitido	APROBADO	13/12/2026 22:31	14/12/2026 02:33	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
CP-H19-API-07	Rechazar parámetros query inválidos en GET /api/incidentes/mapa	Validación (Zod)	Integración (API)	Media	Usuario ENCARGADO autenticado	Queries ?bbox=invalido&delegacionId=no-uuid, ?bbox=-73.30,,-73.18,10, ?bbox=-73.30,%20,-73.18,10	HTTP 400 Bad Request detallando campos inválidos en arreglo errors	HTTP 400 en todas las combinaciones con mensajes Zod para bbox y delegacionId	APROBADO	13/12/2026 22:30	14/12/2026 02:33	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
CP-H19-API-08	Consultar capa GeoJSON de unidades en terreno (GET /api/recursos/terreno/mapa) por tipo (PATRULLA, CUADRILLA, ASISTENTE_SOCIAL) y estado	Funcional (CA-2 / CA-6)	Integración (E2E)	Alta	Unidades georreferenciadas en PostgreSQL tras seed:h25 + seed:h19; ENCARGADO y SUPERVISOR autenticados	GET /api/recursos/terreno/mapa, ?tipoUnidad=PATRULLA&estado=EN_VERIFICACION, ?tipoUnidad=CUADRILLA, ?tipoUnidad=ASISTENTE_SOCIAL	HTTP 200 OK con FeatureCollection (srid: 4326), desglose de los 3 tipos de unidad y filtros consistentes	EN_VERIFICACION retornó 3 (PV-SUR-01, PV-COSTA-01, PV-NORTE-100); tras seed:h25+h19 total 32 (PATRULLA: 15, CUADRILLA: 15, ASISTENTE_SOCIAL: 2)	APROBADO	13/12/2026 22:31	14/12/2026 02:35	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
CP-H19-API-09	Rechazar parámetros query inválidos en GET /api/recursos/terreno/mapa	Validación (Zod)	Integración (API)	Media	Usuario ENCARGADO autenticado	?tipoUnidad=DRON	HTTP 400 Bad Request indicando catálogo permitido (PATRULLA|CUADRILLA|ASISTENTE_SOCIAL)	HTTP 400 con errors detallando tipoUnidad inválido	APROBADO	13/12/2026 22:30	14/12/2026 02:33	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-10	Validar rechazo de acceso anónimo y payload inválido en PATCH /api/personal/ubicacion	Seguridad / Validación	Integración (API)	Alta	Endpoint PATCH /api/personal/ubicacion activo y suite personal/ubicacion/__tests__/route.test.ts	PATCH /api/personal/ubicacion sin header Authorization + pruebas unitarias route.test.ts (5/5)	HTTP 401 ante ausencia de token y 400 ante JSON/coordenadas inválidas	HTTP 401 (Se requiere cabecera...) en vivo y 5/5 tests en personal/ubicacion/__tests__/route.test.ts aprobados	APROBADO	13/12/2026 22:28	14/12/2026 02:34	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
CP-H19-API-11	Retornar HTTP 404 en PATCH /api/personal/ubicacion cuando el usuario autenticado no posee ficha en personal	Caso de Borde	Integración (API)	Media	Usuarios encargado@valdivia.cl y admin@valdivia.cl autenticados sin registro en tabla personal	PATCH /api/personal/ubicacion con TOKEN_ENCARGADO y TOKEN_ADMIN, body {"lat":-39.8142,"lng":-73.2459}	HTTP 404 Not Found informando ausencia de ficha operativa en personal	HTTP 404 para ambos roles con {"message":"El usuario autenticado no posee una ficha operativa en personal."}	APROBADO	13/12/2026 22:28	14/12/2026 02:34	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-12	Bloquear suscripción anónima a la sala WebSocket mapa manteniendo acceso abierto a seguimiento:{codigo}	Seguridad (Auth)	Integración (Socket.io)	Crítica	Servidor Socket.io activo con middleware JWT	Socket sin token emitiendo join("mapa") y join("seguimiento:12345678")	Rechazar mapa con {ok: false} solicitando JWT y permitir seguimiento:{codigo} ({ok: true})	join("seguimiento:12345678") retornó {ok:true} y join("mapa") anónimo retornó {ok:false, error:"Se requiere autenticación JWT para suscribirse a la sala 'mapa'."}	APROBADO	13/12/2026 22:28	14/12/2026 02:34	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-13	Validar transmisión de telemetria:posicion en vivo hacia sala mapa y documentación de coordenadas base Valdivia	Funcional / Documentación	Integración / Docs	Alta	Suite telemetria.test.ts, COORDENADAS_BASE_VALDIVIA y archivos docs/api/*.md	Simulador Socket.io en telemetria.test.ts + revisión de mapa.schema.ts y docs/api/geolocalizacion.md	Retransmisión en tiempo real hacia mapa, pausa por telemetria:detener y coordenadas (-39.8142, -73.2459) EPSG:4326 documentadas	Tests de retransmisión telemetria:posicion y telemetria:detener aprobados en telemetria.test.ts (5/6; el fallo restante es de mock RBAC BUG-H19-API-08); falta agregar geolocalizacion:mapa:leer en docs/api/recursos-y-personal.md	APROBADO	13/12/2026 22:31	14/12/2026 02:36	docs(api): documentar endpoints cartográficos, sala mapa y coordenadas base Valdivia
CP-H19-API-14	Verificar registro de los endpoints cartográficos H19, unión estándar/GeoJSON y errores en GET /openapi.json	Contrato API	Integración (E2E)	Alta	Servidor activo y generador zod-to-openapi	GET /openapi.json inspeccionando /api/incidentes/mapa, /api/recursos/terreno/mapa y /api/personal/ubicacion	Rutas registradas en OpenAPI 3.0 con BearerAuth, anyOf estándar/GeoJSON en /api/incidentes/mapa y respuestas 200/403/409 en /api/personal/ubicacion	Las 3 rutas cumplen en OpenAPI con anyOf en /api/incidentes/mapa y 403, 409, nombre y rolCodigo en /api/personal/ubicacion	APROBADO	13/12/2026 22:27	14/12/2026 02:34	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
CP-H19-API-15	Ejecutar pruebas unitarias focalizadas H19 (-t, 13 archivos) y suite completa de regresión en Vitest	Regresión / Unitaria	Unitaria	Crítica	Dependencias instaladas; entorno Vitest operativo sobre commit HEAD	npx vitest run -t "GET /api/incidentes/mapa|GET /api/recursos/terreno/mapa|PATCH /api/personal/ubicacion", suite focalizada (13 archivos) y npm test -- --reporter=dot	100% de pruebas unitarias aprobadas sin fallos en suites focalizada y completa	-t aprobó 3/3 (17/17); focalizada aprobó 13/13 (70/70); pero npm test -- --reporter=dot FALLÓ con 185 passed | 2 failed (187) (telemetria.test.ts:373 y evento-prevencion.asignar.service.test.ts:834)	FALLIDO	13/12/2026 22:31	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H19-API-16	Validar chequeo estático TypeScript, ESLint y build de producción Next.js	Calidad Estática / Build	Sistema	Crítica	Código sincronizado de rama feature/H19-mapa-interactivo-encargado	npx next typegen && npx tsc --noEmit && npm run lint && npm run build	0 errores de tipado, 0 errores ESLint y compilación Next.js exitosa con rutas H19	typegen, tsc --noEmit y eslint exit 0; next build compiló en 3.3s (✓ Compiled successfully in 3.3s) generando 36/36 páginas estáticas	APROBADO	13/12/2026 22:30	14/12/2026 02:32	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Reales (Re-Test)

### 5.1. Comandos de Pruebas Automatizadas (Vitest, TypeScript, ESLint, Build, Migraciones y Git)

#### 1) Pruebas unitarias focalizadas de HU-19 con `-t` y suite focalizada (`13` archivos)

```bash
npx vitest run -t "GET /api/incidentes/mapa|GET /api/recursos/terreno/mapa|PATCH /api/personal/ubicacion"
```

Resultado obtenido en Re-Test:

```text
 Test Files  3 passed | 184 skipped (187)
      Tests  17 passed | 1688 skipped (1705)
```

```bash
npx vitest run \
  src/app/api/incidentes/mapa/__tests__/route.test.ts \
  src/app/api/recursos/terreno/mapa/__tests__/route.test.ts \
  src/app/api/personal/ubicacion/__tests__/route.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  src/modules/geolocalizacion/__tests__/ \
  src/modules/incidentes/__tests__/incidente-mapa.test.ts
```

Resultado obtenido en Re-Test: `Test Files  13 passed (13)`, `Tests  70 passed (70)`.

#### 2) Suite completa de regresión (`BUG-H19-API-08`) y reproducción directa de fallos

```bash
npm test -- --reporter=dot
npx vitest run src/lib/socket/__tests__/telemetria.test.ts src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts
```

Resultado obtenido en Re-Test (`exit 1`):

```text
Test Files  2 failed | 185 passed (187)
     Tests  2 failed | 1703 passed (1705)

FAIL  src/lib/socket/__tests__/telemetria.test.ts:373:87
AssertionError: expected false to be true // Object.is equality

FAIL  src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts:834:33
AssertionError: expected [ [ 'sala:encargados', 'encargado', 'mapa', 'patrulla:50000000-0000-4000-8000-000000000001', 'sala:patrulla:50000000-0000-4000-8000-000000000001' ] ] to deeply equal ArrayContaining{…}
```

#### 3) Análisis estático, migración Kysely, `EXPLAIN` PostgreSQL, Git y compilación de producción

```bash
npx next typegen && npx tsc --noEmit && npm run lint
npm run db:migrate
npm run build
git rev-list --left-right --count origin/develop...HEAD
git merge-tree --write-tree origin/develop HEAD
```

Resultado obtenido en Re-Test:
- `typegen`, `tsc --noEmit` y `npm run lint`: salida `0`.
- `npm run db:migrate`: `[OK] Migración Kysely ejecutada con éxito: "048_indices_mapa_encargado"`.
- PostgreSQL `EXPLAIN` (`SET enable_seqscan = off`): emplea `Index Scan using idx_incidente_mapa_activos on incidente i`.
- `npm run build`: `✓ Compiled successfully in 3.3s`, `Finished TypeScript in 56s`, `Generating static pages using 15 workers (36/36)`.
- Git: `0\t8` (`0` commits detrás de `origin/develop`) y `git merge-tree` limpio sin conflictos (`ba45a0a2eea5f6e6dc4550127f65475d0927fdc2`).

---

### 5.2. Reproducción mediante `cURL`, Redis y Socket.io contra Servidor Vivo (`http://127.0.0.1:3098`)

#### Obtención de tokens JWT reales

```bash
export BASE_URL="http://127.0.0.1:3098"

get_token() {
  curl -sS -X POST "${BASE_URL}/api/seguridad/login" \
    -H "Content-Type: application/json" \
    -d "{\"identificador\":\"$1\",\"password\":\"Valdivia2026!\"}" \
    | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data?.token ?? "");'
}

export TOKEN_ENCARGADO=$(get_token "encargado@valdivia.cl")
export TOKEN_ADMIN=$(get_token "admin@valdivia.cl")
export TOKEN_CALL_CENTER=$(get_token "callcenter@valdivia.cl")
export TOKEN_SUPERVISOR=$(get_token "supervisor@valdivia.cl")
export TOKEN_BRIGADISTA=$(get_token "brigadista.est2a@valdivia.cl")
export TOKEN_PEDRO=$(get_token "pedro.patrulla@valdivia.cl")
export TOKEN_AS=$(get_token "asistente.social@valdivia.cl")
```

#### `CP-H19-API-01` a `07`, `BUG-H19-API-03` y `BUG-H19-API-06`: Seguridad, contrato HU-49/H19 y validación de `bbox`

```bash
curl -sS -i "${BASE_URL}/api/incidentes/mapa"
curl -sS -i -H "Authorization: Bearer token.invalido.firma" "${BASE_URL}/api/incidentes/mapa"
curl -sS -i -H "Authorization: Bearer ${TOKEN_CALL_CENTER}" "${BASE_URL}/api/incidentes/mapa"
curl -sS -H "Authorization: Bearer ${TOKEN_SUPERVISOR}" "${BASE_URL}/api/incidentes/mapa"
curl -sS -H "Authorization: Bearer ${TOKEN_SUPERVISOR}" "${BASE_URL}/api/incidentes/mapa?formato=geojson"
curl -sS -i -H "Authorization: Bearer ${TOKEN_ENCARGADO}" "${BASE_URL}/api/incidentes/mapa?estado=RESUELTO"
curl -sS -i -H "Authorization: Bearer ${TOKEN_ENCARGADO}" "${BASE_URL}/api/incidentes/mapa?bbox=-73.30,,-73.18,10"
curl -sS -i -H "Authorization: Bearer ${TOKEN_ENCARGADO}" "${BASE_URL}/api/incidentes/mapa?bbox=-73.30,%20,-73.18,10"
```

Respuestas reales obtenidas en Re-Test:

```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"No cuenta con ninguno de los permisos requeridos: geolocalizacion:mapa:leer, incidentes:kanban"}
```

```json
{
  "message": "Capa de incidentes activos obtenida exitosamente.",
  "data": ["... 34 elementos ..."],
  "meta": { "total": 34, "devueltos": 34, "limite": 2000, "truncado": false }
}
```

```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"bbox","mensaje":"El parámetro bbox debe tener formato 'minLng,minLat,maxLng,maxLat' con coordenadas WGS84 válidas (min < max)."}]}
```

#### `BUG-H19-API-04`: Fusión Redis + `bbox` en `GET /api/recursos/terreno/mapa`

```bash
docker exec grupo1_redis redis-cli SET "telemetria:posicion:CUADRILLA:c1000000-0000-4000-8000-000000000001" '{"unidadId":"c1000000-0000-4000-8000-000000000001","tipoUnidad":"CUADRILLA","lat":-39.8192,"lng":-73.2412,"timestamp":"2026-12-14T02:00:00.000Z","precision":10}' EX 120
docker exec grupo1_redis redis-cli SADD "telemetria:unidades_activas" "CUADRILLA:c1000000-0000-4000-8000-000000000001"

curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" \
  "${BASE_URL}/api/recursos/terreno/mapa?tipoUnidad=CUADRILLA&bbox=-73.30,-39.88,-73.18,-39.76"
```

Respuesta real obtenida (`HTTP 200 OK`): `metadata: { "total": 1, "srid": 4326 }`, feature `c1000000-0000-4000-8000-000000000001` (`Cuadrilla Aguas Lluvias Alfa`) en `[-73.2412, -39.8192]`.

#### `BUG-H19-API-07` y `BUG-H19-API-05`: Seeds H25/H19 y reproducción de clonación multi-patrulla

```bash
npm run seed:h25 && npm run seed:h19
curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" "${BASE_URL}/api/recursos/terreno/mapa"
curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" "${BASE_URL}/api/recursos/terreno/mapa?tipoUnidad=PATRULLA"
```

Resultados reales observados en Re-Test:
- Total consolidado post `seed:h25 && seed:h19`: `total: 32` (`PATRULLA: 15`, `CUADRILLA: 15`, `ASISTENTE_SOCIAL: 2`).
- Reproducción persistente de `BUG-H19-API-05` en `?tipoUnidad=PATRULLA`:

```json
[
  { "cod": "PV-COSTA-02", "coords": [-73.3892, -39.8655], "ts": "2026-12-14T05:35:22.684Z" },
  { "cod": "PV-COSTA-01", "coords": [-73.3892, -39.8655], "ts": "2026-12-14T05:35:22.684Z" },
  { "cod": "PV-NORTE-100", "coords": [-73.3892, -39.8655], "ts": "2026-12-14T05:35:22.684Z" },
  { "cod": "HOLA", "coords": [-73.2145, -39.8112], "ts": "2026-12-14T05:35:22.691Z" },
  { "cod": "PV-CALLE-01", "coords": [-73.2145, -39.8112], "ts": "2026-12-14T05:35:22.691Z" },
  { "cod": "PV-SUR-01", "coords": [-73.2295, -39.8442], "ts": "2026-12-14T05:35:22.729Z" },
  { "cod": "PV-SUR-02", "coords": [-73.2295, -39.8442], "ts": "2026-12-14T05:35:22.729Z" }
]
```

#### `BUG-H19-API-02`: `PATCH /api/personal/ubicacion` (RBAC, happy path y monotonicidad `409`)

```bash
curl -sS -i -X PATCH "${BASE_URL}/api/personal/ubicacion" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${TOKEN_BRIGADISTA}" \
  -d '{"lat":-39.82,"lng":-73.24,"timestamp":"2020-01-01T00:00:00.000Z"}'

curl -sS -i -X PATCH "${BASE_URL}/api/personal/ubicacion" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${TOKEN_AS}" \
  -d '{"lat":-39.8111,"lng":-73.2333,"timestamp":"2026-12-14T06:00:00.000Z"}'

curl -sS -i -X PATCH "${BASE_URL}/api/personal/ubicacion" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${TOKEN_AS}" \
  -d '{"lat":-39.82,"lng":-73.24,"timestamp":"2026-12-14T05:59:00.000Z"}'
```

Respuestas HTTP reales obtenidas en Re-Test:

```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"El usuario no posee rol operativo ni habilitación en terreno para actualizar ubicación."}
```

```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Ubicación personal actualizada exitosamente.","data":{"personalId":"d0fd093f-4349-4aba-95b2-a30bbc097c8e","usuarioId":"00000000-0000-4000-8000-000000000019","nombre":"Claudia Rojas Vidal","rolCodigo":"ASISTENTE_SOCIAL","lat":-39.8111,"lng":-73.2333,"ultimaActualizacionUbicacion":"2026-12-14T06:00:00.000Z"}}
```

```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"La marca temporal recibida es anterior a la última ubicación registrada para este funcionario.","ultimaActualizacionUbicacion":"2026-12-14T06:00:00.000Z"}
```

#### `BUG-H19-API-01`: Evidencia en vivo WebSocket (`ws://127.0.0.1:3098/socket.io/?EIO=4&transport=websocket`)

Resultados observados en Re-Test mediante Engine.IO v4 / Socket.io v4:

```text
Anon join seguimiento:12345678: {"ok":true}
Anon join mapa: {"ok":false,"error":"Se requiere autenticación JWT para suscribirse a la sala 'mapa'."}
CALL_CENTER join mapa: {"ok":false,"error":"No cuenta con ninguno de los permisos requeridos: geolocalizacion:mapa:leer, incidentes:kanban"}
CALL_CENTER join encargado: {"ok":false,"error":"No cuenta con permisos operativos del Centro de Mando para suscribirse a 'encargado'."}
BRIGADISTA join mapa: {"ok":false,"error":"No cuenta con ninguno de los permisos requeridos: geolocalizacion:mapa:leer, incidentes:kanban"}
BRIGADISTA join encargado: {"ok":false,"error":"No cuenta con permisos operativos del Centro de Mando para suscribirse a 'encargado'."}
SUPERVISOR join mapa: {"ok":true}
SUPERVISOR join encargado: {"ok":true}
ENCARGADO join encargado: {"ok":true}
ENCARGADO join mapa: {"ok":true}
```

Tras `PATCH /api/patrullas/f1000000-0000-4000-8000-000000000010/estado` (`{"estado":"DISPONIBLE"}` → `HTTP 200`):

```text
EVENT COUNTS patrulla:actualizada -> Anon: 0 CC: 0 BRIG: 0 SUP(mapa): 1 ENC(encargado+mapa): 1
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (HU-19 — Alcance Backend `sgrai-api`)

| Criterio de Aceptación (CA) | Cobertura Verificada en Backend (`sgrai-api`) | Casos y Defectos Vinculados | Estado Actual |
|---|---|---|---|
| **CA-1 / CA-6:** Soporte geoespacial, coordenadas base DGRD Valdivia (`-39.8142, -73.2459`), recorte `bbox` y filtro rápido por `delegacionId` | `COORDENADAS_BASE_VALDIVIA`, `GET /api/incidentes/mapa`, `GET /api/recursos/terreno/mapa`, `REGEX_NUMERO_DECIMAL` en `bbox`, compatibilidad HU-49 y `048_indices_mapa_encargado.ts` usando `Index Scan` en PostgreSQL | `CP-H19-API-04`, `CP-H19-API-06`, `CP-H19-API-07`, `BUG-H19-API-03`, `BUG-H19-API-04`, `BUG-H19-API-06` | **CUMPLIDO (Re-Test)** |
| **CA-2:** Capas independientes de incidentes activos, patrullas, cuadrillas, asistentes sociales y filtro destacado FIBE (`requiere_asistencia_social = true`) | Filtro FIBE (`6` / `28`), fusión Redis previa a `bbox`, exclusión de cuadrillas inactivas y seed integrado `seed:h19` verificados; pendiente aislar coordenadas de patrullas con líder compartido | `CP-H19-API-05`, `CP-H19-API-08`, `BUG-H19-API-04`, `BUG-H19-API-05`, `BUG-H19-API-07` | **PARCIAL (`BUG-H19-API-05`)** |
| **CA-3 / CA-4:** Marcadores `lucide-react` sin emojis, popups/drawers en `/gestion/centro-incidentes` | Alcance UI en `sgrai-web`; el backend expone atributos resumidos y OpenAPI actualizado (`anyOf` estándar/GeoJSON y DTOs completos) | `CP-H19-API-04`, `CP-H19-API-08`, `CP-H19-API-14` | **CUMPLIDO (Capa API)** |
| **CA-5:** Ubicación consumida desde `personal.ultima_ubicacion` y actualización en tiempo real vía sala WebSocket `mapa` | Sala `mapa` con RBAC, 0 fugas globales, deduplicación en `patrulla:actualizada` y `PATCH /api/personal/ubicacion` con `403`/`409` verificados; persiste clonación por líder compartido y falla `telemetria.test.ts:373` en suite completa | `CP-H19-API-10` a `CP-H19-API-13`, `CP-H19-API-15`, `BUG-H19-API-01`, `BUG-H19-API-02`, `BUG-H19-API-05`, `BUG-H19-API-08` | **INCUMPLIDO (`BUG-H19-API-05`, `08`)** |
| **CA-7:** Acceso protegido por permiso RBAC `incidentes:kanban` (y `geolocalizacion:mapa:leer` para reutilización H49) | Endpoints HTTP y sala WebSocket `mapa` validan `[geolocalizacion:mapa:leer, incidentes:kanban]`; `PATCH /api/personal/ubicacion` valida roles operativos; falta actualizar `telemetria.test.ts` (`BUG-H19-API-08`) y línea 1135 de `docs/api/recursos-y-personal.md` | `CP-H19-API-01` a `CP-H19-API-03`, `CP-H19-API-12`, `BUG-H19-API-01`, `BUG-H19-API-02`, `BUG-H19-API-03`, `BUG-H19-API-08` | **PARCIAL (`BUG-H19-API-08`)** |

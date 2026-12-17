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
| **Fecha de Re-Test Final** | `14/12/2026 17:22 - 17:26` |
| **Versión / Stack Auditado** | `api@0.14.0` — Next.js 16.3.4 (App Router Route Handlers), TypeScript, Kysely, PostgreSQL 16 + PostGIS 3.4, Redis 7, Socket.io 4.8.3, Zod + OpenAPI 3.0, Vitest 3.2.7 |
| **Estado Final del Dictamen QA** | **🟢 APROBADO EN RE-TEST — 8/8 Defectos Corregidos (`BUG-H19-API-01` a `BUG-H19-API-08`) y 16/16 Casos de Prueba Aprobados (`CP-H19-API-01` a `CP-H19-API-16`)** |

> **Frontera de arquitectura:** El renderizado cartográfico con Leaflet en `/gestion/centro-incidentes`, el selector de vista Kanban/Mapa, los marcadores SVG con `lucide-react` y la paleta institucional sin emojis, el control de capas visual, popups/drawers y las pruebas de rendimiento con más de 100 marcadores simultáneos en navegador corresponden al repositorio **`sgrai-web`**. Este informe cubre exclusivamente la auditoría técnica del backend **`sgrai-api`**.

---

## 1. Resumen Ejecutivo

Se ejecutó la ronda final de **Re-Test** técnico sobre la rama `feature/H19-mapa-interactivo-encargado` tras la aplicación de los commits de corrección sobre los dos defectos bloqueantes remanentes (`BUG-H19-API-05` y `BUG-H19-API-08`) y las observaciones menores detectadas en el ciclo anterior. La verificación abarcó chequeo de tipos (`next typegen && tsc --noEmit`), linter (`eslint`), compilación de producción (`next build`), migraciones Kysely (`048_indices_mapa_encargado`), plan de ejecución `EXPLAIN` en PostgreSQL 16 + PostGIS, suite completa de Vitest (`187` archivos / `1705` pruebas), suite focalizada (`13` archivos / `70` pruebas), pruebas en vivo HTTP/REST y pruebas WebSocket Engine.IO v4 / Socket.io v4 contra `http://127.0.0.1:3098`.

El Re-Test final certifica la **subsanación íntegra del 100% de los defectos (`8/8` `CORREGIDO`)** y la **aprobación del 100% de los casos funcionales, de seguridad, geoespaciales, de contrato OpenAPI y de regresión (`16/16` `APROBADO`)**:
1. **`BUG-H19-API-05` Subsanado:** `scripts/seed-h19-mapa.ts` unifica el `timestampSeed` por ejecución y asigna desplazamientos diferenciados a patrullas/cuadrillas sin coordenada fija, mientras `terreno-mapa.repository.ts` preserva la posición y marca temporal propia (`pv.ubicacion` / `c.ubicacion`) cuando un mismo líder o delegado administra más de una unidad activa. Las pruebas en vivo confirmaron coordenadas independientes para `PV-NORTE-100`, `PV-COSTA-01`, `PV-COSTA-02`, `PV-SUR-01`, `PV-SUR-02`, `HOLA` y `PV-CALLE-01`.
2. **`BUG-H19-API-08` Subsanado:** Se actualizaron `src/lib/socket/__tests__/telemetria.test.ts` (`verificarAlgunPermiso`), `src/lib/socket/__tests__/socket-rooms.test.ts` y `src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts` (doble `fakeIo.to` compatible con `string | string[]`), logrando **`187/187` archivos (`1705/1705` pruebas)** en verde con salida `0`.
3. **Observaciones Menores Subsanadas:** `src/lib/socket/index.ts` unificó `notificarMisionAsignada` y `notificarMisionActualizada` bajo `emitirEventoASalas`, y `docs/api/recursos-y-personal.md` (línea `1135`) documentó los permisos alternativos `geolocalizacion:mapa:leer` o `incidentes:kanban` (o rol Administrador). Asimismo, `git merge-tree --write-tree origin/develop HEAD` arrojó `0` conflictos de fusión frente a los `12` commits recientes integrados en `origin/develop`.

### Cobertura y Resultados Cuantitativos (Re-Test Final)

| Métrica de Calidad | Auditoría Inicial | Re-Test 1 | Re-Test Final | Observaciones Técnicas |
|---|:---:|:---:|:---:|---|
| **Total de Registros en Matriz** | **23** | **24** | **24** | 8 defectos históricos (`BUG-H19-API-01` a `08`) + 16 casos (`CP-H19-API-01` a `16`) |
| **Defectos Corregidos (`CORREGIDO`)** | **0** | **6** | **8** | 100% de los hallazgos iniciales y de regresión verificados y subsanados |
| **Defectos Abiertos (`ABIERTO`)** | **7** | **2** | **0** | Cero defectos pendientes |
| **Casos (`APROBADO` / `FALLIDO`)** | **16 / 0** | **15 / 1** | **16 / 0** | 100% aprobados en el ciclo final |
| **Suite Completa (`npm test -- --reporter=dot`)** | `139/139` (`1407/1407`) | `185/187` (`1703/1705`) | **✅ `187/187` (`1705/1705`)** | `0` fallos, `0` pruebas omitidas (`Duration 10.03s`) |
| **Suite Focalizada H19/Geoloc/Socket/OpenAPI** | `11/11` (`52/52`) | `13/13` (`70/70`) | **✅ `13/13` (`70/70`)** | `Duration 1.38s` sobre commit actual |
| **Filtro `-t` Rutas H19** | `3/3` (`12/12`) | `3/3` (`17/17`) | **✅ `3/3` (`17/17`)** | `17 passed \| 1688 skipped (1705)` |
| **Análisis Estático (`tsc` y `eslint`)** | `0` errores | `0` errores | **✅ `0` errores** | `npx next typegen && npx tsc --noEmit && npm run lint` con salida `0` |
| **Compilación de Producción (`npm run build`)** | Exitosa (`33/33`) | Exitosa (`36/36`) | **✅ Exitosa (`36/36`)** | Next.js 16.3.4 Turbopack compila en `2.8s` (`TypeScript 15.0s`) |
| **Migraciones / Plan SQL / Git Merge-Tree** | `153` detrás (`13` conf.) | `0` conf. / `Index Scan` | **✅ `0` conflictos / `Index Scan`** | `048_indices_mapa_encargado` aplicada; `EXPLAIN` usa `idx_incidente_mapa_activos` |

---

## 2. Registro Técnico de Defectos Detectados y Verificación de Corrección

| ID Defecto | Descripción Resumida del Hallazgo | Severidad | Archivos Afectados | Fecha Hallazgo | Solución / Commit (Conventional Commits) | Fecha Re-Test | Estado Actual |
|---|---|:---:|---|:---:|---|:---:|:---:|
| `BUG-H19-API-01` | Sala WebSocket `mapa` y salas operativas sin control RBAC, broadcast global `(io as any).emit(...)` hacia ciudadanos anónimos, entrega duplicada 3x y omisión de `asistencia_social:creada` en `mapa` | Crítica | `src/lib/socket/telemetria.handler.ts`, `src/lib/socket/index.ts`, `docs/api/geolocalizacion.md` | `13/12/2026 22:28` | `merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)` | `14/12/2026 17:25` | `CORREGIDO` |
| `BUG-H19-API-02` | `PATCH /api/personal/ubicacion` omite validar `usuario.activo`, rol/permiso y `disponible_terreno`, sobrescribe timestamps atrasados y diverge del esquema OpenAPI | Crítica | `src/app/api/personal/ubicacion/route.ts`, `src/modules/geolocalizacion/telemetria.service.ts`, `src/modules/geolocalizacion/telemetria.repository.ts`, `src/modules/geolocalizacion/telemetria.schema.ts` | `13/12/2026 22:29` | `merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)` | `14/12/2026 17:25` | `CORREGIDO` |
| `BUG-H19-API-03` | Desincronización de `153` commits frente a `origin/develop` (`13` conflictos), ruptura RBAC/contrato con `SUPERVISOR` (HU-49) en `/api/incidentes/mapa` y migración `048` incompatible | Alta | `src/app/api/incidentes/mapa/route.ts`, `src/modules/incidentes/incidente-mapa.*`, `src/modules/geolocalizacion/*`, `src/lib/socket/index.ts`, `src/lib/openapi/index.ts`, `src/lib/db/migrations/048_indices_mapa_encargado.ts`, `docs/api/*` | `13/12/2026 22:26` | `merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)` | `14/12/2026 17:24` | `CORREGIDO` |
| `BUG-H19-API-04` | Filtro espacial `bbox` en `GET /api/recursos/terreno/mapa` se ejecuta en SQL antes de fusionar telemetría viva de Redis, descartando unidades activas sin ubicación persistida | Alta | `src/modules/recursos-y-personal/terreno-mapa.repository.ts`, `src/modules/recursos-y-personal/terreno-mapa.service.ts`, `src/modules/geolocalizacion/telemetria.repository.ts` | `13/12/2026 22:29` | `merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)` | `14/12/2026 17:25` | `CORREGIDO` |
| `BUG-H19-API-05` | Omisión de `cuadrilla.activo = true` y clonación cruzada de coordenadas entre patrullas/cuadrillas que comparten `usuario_lider_id` o `usuario_delegado_id` | Alta | `src/modules/recursos-y-personal/terreno-mapa.repository.ts`, `scripts/seed-h19-mapa.ts` | `13/12/2026 22:27` | `fix(mapa): corregir regresión Vitest (BUG-H19-API-08) y colisión de coordenadas en líderes compartidos (BUG-H19-API-05)` | `14/12/2026 17:24` | `CORREGIDO` |
| `BUG-H19-API-06` | `BboxQueryParamSchema` convierte segmentos vacíos en `0` (`HTTP 200` ante `bbox` malformado) e `incidente-mapa.repository.ts` excluye variantes `'En Atención'` y omite `LIMIT` | Media | `src/modules/geolocalizacion/mapa.schema.ts`, `src/modules/incidentes/incidente-mapa.repository.ts` | `13/12/2026 22:29` | `merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)` | `14/12/2026 17:24` | `CORREGIDO` |
| `BUG-H19-API-07` | `scripts/seed-h19-mapa.ts` no está integrado al orquestador oficial (`scripts/seed/index.ts` / `package.json`) y referencia UUID local inexistente en seeds base | Media | `scripts/seed-h19-mapa.ts`, `scripts/seed/index.ts`, `package.json` | `13/12/2026 22:26` | `merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)` | `14/12/2026 17:24` | `CORREGIDO` |
| `BUG-H19-API-08` | Regresión en suite Vitest (`185/187`): cambios RBAC de sala `mapa` (`verificarAlgunPermiso`) y `emitirEventoASalas` (`io.to([...rooms])`) rompen `telemetria.test.ts:373` y `evento-prevencion.asignar.service.test.ts:834` | Crítica | `src/lib/socket/__tests__/telemetria.test.ts`, `src/lib/socket/__tests__/socket-rooms.test.ts`, `src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts`, `src/lib/socket/index.ts` | `14/12/2026 02:30` | `fix(mapa): corregir regresión Vitest (BUG-H19-API-08) y colisión de coordenadas en líderes compartidos (BUG-H19-API-05)` | `14/12/2026 17:23` | `CORREGIDO` |

### Verificación Técnica de Cierre de `BUG-H19-API-05`, `BUG-H19-API-08` y Observaciones Menores
- **Aislamiento de líderes compartidos (`BUG-H19-API-05`):** En `src/modules/recursos-y-personal/terreno-mapa.repository.ts`, las consultas de patrullas (líneas `51–78`) y cuadrillas (líneas `121–150`) verifican `(SELECT count(*) ... > 1)` para impedir que `personal.ultima_ubicacion` de un líder o delegado compartido desplace las coordenadas propias (`pv.ubicacion` / `c.ubicacion`) cuando existen múltiples unidades activas bajo el mismo usuario. En `scripts/seed-h19-mapa.ts` (líneas `101–174`), `timestampSeed` es único por ejecución y las patrullas/cuadrillas sin entrada fija reciben coordenadas diferenciadas. Tras ejecutar `npm run seed:h25 && npm run seed:h19`, `GET /api/recursos/terreno/mapa?tipoUnidad=PATRULLA` devolvió posiciones distintas por cada unidad (`PV-SUR-01` `[-73.2355, -39.8261]`, `PV-SUR-02` `[-73.2295, -39.8442]`, `PV-COSTA-01` `[-73.3945, -39.8585]`, `PV-COSTA-02` `[-73.3892, -39.8655]`, `PV-NORTE-100` `[-73.2134, -39.8467]`, `PV-CALLE-01` `[-73.2145, -39.8112]`, `HOLA` `[-73.2109, -39.8492]`).
- **Regresión completa Vitest (`BUG-H19-API-08`):** `telemetria.test.ts` (líneas `351–376`) actualiza el espía a `verificarAlgunPermiso` incluyendo `permisos: [PERMISO_VER_MAPA]`; `evento-prevencion.asignar.service.test.ts` (líneas `792–800`) adapta `fakeIo.to` para `string | string[]`; `socket-rooms.test.ts` (línea `168`) valida `ioMock.to(expect.arrayContaining(["encargado", "mapa"]))`; y `notificarMisionAsignada` / `notificarMisionActualizada` en `src/lib/socket/index.ts` delegan en `emitirEventoASalas`. La ejecución de `npm test -- --reporter=dot` aprobó **`187/187` archivos (`1705/1705` pruebas)**.
- **Documentación API:** `docs/api/recursos-y-personal.md` (línea `1135`) refleja explícitamente el requisito `geolocalizacion:mapa:leer` o `incidentes:kanban` (o rol Administrador).

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `BUG-H19-API-01` | Control RBAC en sala WebSocket mapa, eliminación de broadcast global y deduplicación multi-sala | Seguridad / Tiempo Real | Integración (E2E) | Crítica | Servidor Socket.io activo con Redis Pub/Sub; sockets para Anónimo (`seguimiento:12345678`), `CALL_CENTER`, `BRIGADISTA`, `SUPERVISOR` y `ENCARGADO` (`encargado` + `mapa`) | `join("mapa")` y `join("encargado")` con tokens `CALL_CENTER`/`BRIGADISTA`/`SUPERVISOR` + `PATCH /api/patrullas/f1000000-0000-4000-8000-000000000010/estado` (`{"estado":"DISPONIBLE"}`) | Rechazar `join("mapa")` a roles sin permiso cartográfico; 0 eventos operativos al socket anónimo; 1 copia por socket autorizado; unificar emisiones de misión | `CALL_CENTER` y `BRIGADISTA` rechazados (`{ok:false}`); `SUPERVISOR` y `ENCARGADO` aceptados (`{ok:true}`); Anónimo `0` eventos; `SUP` `1`; `ENC` (`encargado`+`mapa`) recibió `1` evento `patrulla:actualizada` | `CORREGIDO` | `13/12/2026 22:28` | `14/12/2026 17:25` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `BUG-H19-API-02` | Validación de usuario activo, RBAC/rol y monotonicidad temporal en `PATCH /api/personal/ubicacion` | Seguridad / Integridad | Integración (E2E) | Crítica | Servidor activo; usuarios `BRIGADISTA` (`brigadista.est2a@valdivia.cl`), `ASISTENTE_SOCIAL` (`asistente.social@valdivia.cl`) | `PATCH /api/personal/ubicacion` con `TOKEN_BRIGADISTA` y `TOKEN_AS` (`timestamp: 2026-12-14T21:00:00.000Z` seguido de `2026-12-14T20:59:00.000Z`) | Rechazar rol sin permiso (`403`), rechazar timestamp atrasado (`409 Conflict`) y alinear DTO OpenAPI con `nombre`, `rolCodigo`, `403` y `409` | `BRIGADISTA` recibió `HTTP 403`; `ASISTENTE_SOCIAL` recibió `HTTP 200` (`nombre`, `rolCodigo`) y `HTTP 409` al retroceder; OpenAPI expone `/api/personal/ubicacion` | `CORREGIDO` | `13/12/2026 22:29` | `14/12/2026 17:25` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `BUG-H19-API-03` | Sincronización con `origin/develop`, compatibilidad RBAC con `SUPERVISOR` (HU-49) y migración 048 | Integración / BD / SCM | Sistema | Alta | Rama `feature/H19-mapa-interactivo-encargado` frente a `origin/develop`; usuario `supervisor@valdivia.cl` con `geolocalizacion:mapa:leer` | `git merge-tree --write-tree origin/develop HEAD`; `GET /api/incidentes/mapa` con `TOKEN_SUPERVISOR`; `EXPLAIN` en PostgreSQL | 0 conflictos de fusión con `develop`, acceso `200 OK` para `SUPERVISOR` (`estandar` y `geojson`) y migración con índice utilizable | `git merge-tree` limpio sin conflictos; `SUPERVISOR` obtuvo `HTTP 200` en `/api/incidentes/mapa` (`35` registros) y `/api/recursos/terreno/mapa`; migración `048` aplicada y `EXPLAIN` usa `Index Scan using idx_incidente_mapa_activos` | `CORREGIDO` | `13/12/2026 22:26` | `14/12/2026 17:24` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `BUG-H19-API-04` | Coherencia entre filtro espacial `bbox` y telemetría viva de Redis en `GET /api/recursos/terreno/mapa` | Funcional / Geoespacial | Integración (E2E) | Alta | `CUADRILLA` `c1000000-0000-4000-8000-000000000001` con clave viva + set `telemetria:unidades_activas` en Redis `(-73.2412, -39.8192)` | `GET /api/recursos/terreno/mapa?tipoUnidad=CUADRILLA&bbox=-73.30,-39.88,-73.18,-39.76` con token `ENCARGADO` | Retornar `HTTP 200` incluyendo la cuadrilla activa dentro del `bbox` con sus coordenadas Redis | Retornó `HTTP 200` con `total: 15` y coordenada `[-73.2412, -39.8192]` exacta para `c1000000-0000-4000-8000-000000000001` | `CORREGIDO` | `13/12/2026 22:29` | `14/12/2026 17:25` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `BUG-H19-API-05` | Filtro `cuadrilla.activo = true` y aislamiento de ubicación entre patrullas con mismo `usuario_lider_id` | Regla de Negocio / BD | Integración (E2E) | Alta | Cuadrillas inactivas en BD y patrullas con líderes compartidos (`d1000000-...-0002`, `...-0003`, `...-0004`) tras `npm run seed:h19` | `GET /api/recursos/terreno/mapa?tipoUnidad=PATRULLA` y comparación directa con `patrulla_verificadora` en PostgreSQL | Excluir cuadrillas inactivas y mantener coordenadas independientes de cada patrulla aunque compartan líder | Excluye cuadrillas inactivas (`15` activas); `PV-NORTE-100` `[-73.2134, -39.8467]`, `PV-COSTA-01` `[-73.3945, -39.8585]`, `PV-COSTA-02` `[-73.3892, -39.8655]`, `HOLA` `[-73.2109, -39.8492]`, `PV-CALLE-01` `[-73.2145, -39.8112]`, `PV-SUR-01` `[-73.2355, -39.8261]`, `PV-SUR-02` `[-73.2295, -39.8442]` | `CORREGIDO` | `13/12/2026 22:27` | `14/12/2026 17:24` | fix(mapa): corregir regresión Vitest (BUG-H19-API-08) y colisión de coordenadas en líderes compartidos (BUG-H19-API-05) |
| `BUG-H19-API-06` | Rechazo de `bbox` con segmentos vacíos y soporte de variantes históricas de `estado` en incidentes | Validación / Borde | Integración (API) | Media | Endpoint `GET /api/incidentes/mapa` activo con `REGEX_NUMERO_DECIMAL` y tope `LIMITE_MAXIMO_MAPA` | `GET /api/incidentes/mapa?bbox=-73.30,,-73.18,10` con token `ENCARGADO` | HTTP `400 Bad Request` detallando formato inválido de `bbox` y soporte de `'EN ATENCIÓN'` con `LIMIT` | Retornó `HTTP 400 Bad Request`; `incidente-mapa.repository.ts` soporta variantes y `LIMIT 2000` validados en `incidente-mapa.test.ts` | `CORREGIDO` | `13/12/2026 22:29` | `14/12/2026 17:24` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `BUG-H19-API-07` | Integración del seed cartográfico `seed-h19-mapa.ts` en `npm run db:seed` con usuarios canónicos | Datos de Prueba / DevEx | Sistema | Media | Base de datos PostgreSQL + orquestador `scripts/seed/index.ts` | `npm run seed:h25 && npm run seed:h19` y `GET /api/recursos/terreno/mapa` | Módulo `h19` ejecutable desde `db:seed` / `npm run seed:h19` usando usuarios canónicos de `h25` sin UUID locales | `npm run seed:h19` integrado y ejecutable (`exit 0`); `h25 + h19` pobla `32` unidades (`15` patrullas, `15` cuadrillas, `2` asistentes sociales) con timestamps unificados | `CORREGIDO` | `13/12/2026 22:26` | `14/12/2026 17:24` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `BUG-H19-API-08` | Regresión en suite completa Vitest tras cambios RBAC de sala `mapa` y `emitirEventoASalas` (`io.to([...rooms])`) | Regresión / Unitaria | Unitaria / Integración | Crítica | Suite Vitest del repositorio completo (`187` archivos, `1705` pruebas) tras correcciones de tests en socket y eventos ATP | `npm test -- --reporter=dot` | `187/187` archivos (`1705/1705` tests) aprobados con código de salida `0` | `Test Files  187 passed (187)`, `Tests  1705 passed (1705)` en `10.03s` con `0` fallos y `0` omitidos | `CORREGIDO` | `14/12/2026 02:30` | `14/12/2026 17:23` | fix(mapa): corregir regresión Vitest (BUG-H19-API-08) y colisión de coordenadas en líderes compartidos (BUG-H19-API-05) |
| `CP-H19-API-01` | Rechazar acceso anónimo a `GET /api/incidentes/mapa` y `GET /api/recursos/terreno/mapa` sin cabecera `Authorization` | Seguridad (Auth) | Integración (API) | Crítica | Endpoints cartográficos activos sin enviar token | `GET /api/incidentes/mapa` sin cabecera `Authorization` | HTTP `401 Unauthorized` | HTTP `401` retornado | `APROBADO` | `13/12/2026 22:27` | `14/12/2026 17:24` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-02` | Rechazar token JWT inválido o expirado en endpoints cartográficos | Seguridad (Auth) | Integración (API) | Crítica | Token Bearer manipulado con firma inválida | `GET /api/incidentes/mapa` con Header `Authorization: Bearer token.invalido.firma` | HTTP `401 Unauthorized` | HTTP `401` retornado | `APROBADO` | `13/12/2026 22:30` | `14/12/2026 17:24` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-03` | Denegar acceso en `GET /api/incidentes/mapa` y `GET /api/recursos/terreno/mapa` a rol `CALL_CENTER` sin permisos cartográficos | Seguridad (RBAC) | Integración (API) | Crítica | Usuario `callcenter@valdivia.cl` autenticado vía `POST /api/seguridad/login` | `GET /api/incidentes/mapa` y `GET /api/recursos/terreno/mapa` con Header `Authorization: Bearer <TOKEN_CALL_CENTER>` | HTTP `403 Forbidden` en ambos endpoints | HTTP `403` retornado en `/api/incidentes/mapa` y `/api/recursos/terreno/mapa` | `APROBADO` | `13/12/2026 22:30` | `14/12/2026 17:24` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `CP-H19-API-04` | Consultar capa GeoJSON EPSG:4326 y estándar de incidentes activos para `SUPERVISOR` y `ENCARGADO` | Funcional (Happy Path) | Integración (E2E) | Crítica | Usuarios `supervisor@valdivia.cl` y `encargado@valdivia.cl` autenticados; 35 incidentes activos en PostgreSQL | `GET /api/incidentes/mapa` y `?formato=geojson` (`SUPERVISOR`) | HTTP `200 OK` con `{ message, data, meta }` y `FeatureCollection` (`srid: 4326`) | HTTP `200 OK` retornando `total: 35`, `srid: 4326` y catálogo activo (`meta.limite: 2000`, `truncado: false`) | `APROBADO` | `13/12/2026 22:27` | `14/12/2026 17:24` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `CP-H19-API-05` | Filtrar capa GeoJSON de incidentes con requerimiento de ficha FIBE (`requiereAsistenciaSocial=true` y `false`) | Funcional (CA-2) | Integración (E2E) | Alta | Incidentes activos en BD con y sin marca `requiere_asistencia_social` | `GET /api/incidentes/mapa?formato=geojson&requiereAsistenciaSocial=true` y `false` con `TOKEN_ENCARGADO` | HTTP `200 OK` particionando exactamente incidentes FIBE (`true`) y no FIBE (`false`) sin albergues/DIDECO | `true` retornó `7` y `false` retornó `28` (`7 + 28 = 35` exacto) | `APROBADO` | `13/12/2026 22:31` | `14/12/2026 17:24` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-06` | Filtrar incidentes por `delegacionId`, `prioridad` y `bbox` válido, y rechazar estado terminal `RESUELTO` | Funcional (CA-6) | Integración (E2E) | Alta | Incidentes georreferenciados activos en PostgreSQL según contrato activo H19/HU-49 | Queries `delegacionId=30000000-...-0001`, `prioridad=CRITICA`, `bbox=-73.30,-39.88,-73.18,-39.76` (`formato=geojson`) y `estado=RESUELTO` | HTTP `200 OK` respetando filtros activos y `400 Bad Request` para estado terminal `RESUELTO` | Norte retornó `4`, `CRITICA` retornó `5`, `bbox` Valdivia retornó `32`; `?estado=RESUELTO` retornó `HTTP 400` | `APROBADO` | `13/12/2026 22:31` | `14/12/2026 17:25` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `CP-H19-API-07` | Rechazar parámetros query inválidos en `GET /api/incidentes/mapa` | Validación (Zod) | Integración (API) | Media | Usuario `ENCARGADO` autenticado | Queries `?bbox=invalido&delegacionId=no-uuid` y `?bbox=-73.30,,-73.18,10` | HTTP `400 Bad Request` detallando campos inválidos en arreglo `errors` | HTTP `400` en ambos casos con mensajes Zod para `bbox` y `delegacionId` | `APROBADO` | `13/12/2026 22:30` | `14/12/2026 17:25` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `CP-H19-API-08` | Consultar capa GeoJSON de unidades en terreno (`GET /api/recursos/terreno/mapa`) por tipo (`PATRULLA`, `CUADRILLA`, `ASISTENTE_SOCIAL`) y estado | Funcional (CA-2 / CA-6) | Integración (E2E) | Alta | Unidades georreferenciadas en PostgreSQL tras `seed:h25` + `seed:h19`; `ENCARGADO` autenticado | `GET /api/recursos/terreno/mapa` y `?tipoUnidad=PATRULLA&estado=EN_VERIFICACION` | HTTP `200 OK` con `FeatureCollection` (`srid: 4326`), desglose de los 3 tipos de unidad y filtros consistentes | Total `32` (`PATRULLA: 15`, `CUADRILLA: 15`, `ASISTENTE_SOCIAL: 2`); `EN_VERIFICACION` retornó `4` (`PV-SUR-01`, `PV-COSTA-01`, `PV-NORTE-100`, `HOLA`) | `APROBADO` | `13/12/2026 22:31` | `14/12/2026 17:25` | fix(mapa): corregir regresión Vitest (BUG-H19-API-08) y colisión de coordenadas en líderes compartidos (BUG-H19-API-05) |
| `CP-H19-API-09` | Rechazar parámetros query inválidos en `GET /api/recursos/terreno/mapa` | Validación (Zod) | Integración (API) | Media | Usuario `ENCARGADO` autenticado | `?tipoUnidad=DRON` | HTTP `400 Bad Request` | HTTP `400` retornado | `APROBADO` | `13/12/2026 22:30` | `14/12/2026 17:24` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-10` | Validar rechazo de acceso anónimo y payload inválido en `PATCH /api/personal/ubicacion` | Seguridad / Validación | Integración (API) | Alta | Endpoint `PATCH /api/personal/ubicacion` activo y suite `personal/ubicacion/__tests__/route.test.ts` | `PATCH /api/personal/ubicacion` sin header `Authorization` + pruebas unitarias `route.test.ts` | HTTP `401` ante ausencia de token y `400` ante JSON/coordenadas inválidas | HTTP `401` en vivo y suite `personal/ubicacion/__tests__/route.test.ts` aprobada | `APROBADO` | `13/12/2026 22:28` | `14/12/2026 17:24` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `CP-H19-API-11` | Retornar `HTTP 404` en `PATCH /api/personal/ubicacion` cuando el usuario autenticado no posee ficha en `personal` | Caso de Borde | Integración (API) | Media | Usuarios `encargado@valdivia.cl` y `admin@valdivia.cl` autenticados sin registro en `personal` | `PATCH /api/personal/ubicacion` con `TOKEN_ENCARGADO` y `TOKEN_ADMIN`, body `{"lat":-39.8142,"lng":-73.2459}` | HTTP `404 Not Found` | HTTP `404` retornado para ambos roles | `APROBADO` | `13/12/2026 22:28` | `14/12/2026 17:24` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-12` | Bloquear suscripción anónima a la sala WebSocket `mapa` manteniendo acceso abierto a `seguimiento:{codigo}` | Seguridad (Auth) | Integración (Socket.io) | Crítica | Servidor Socket.io activo con middleware JWT | Socket sin token emitiendo `join("mapa")` y `join("seguimiento:12345678")` | Rechazar `mapa` con `{ok: false}` y permitir `seguimiento:{codigo}` (`{ok: true}`) | `join("seguimiento:12345678")` retornó `{ok:true}` y `join("mapa")` anónimo retornó `{ok:false, error:"Se requiere autenticación JWT para suscribirse a la sala 'mapa'."}` | `APROBADO` | `13/12/2026 22:28` | `14/12/2026 17:25` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-13` | Validar transmisión de `telemetria:posicion` en vivo hacia sala `mapa` y documentación API actualizada | Funcional / Documentación | Integración / Docs | Alta | Suite `telemetria.test.ts`, `COORDENADAS_BASE_VALDIVIA` y `docs/api/recursos-y-personal.md` | Ejecución completa de `telemetria.test.ts` + inspección de `docs/api/recursos-y-personal.md` (línea `1135`) | `6/6` tests aprobados en `telemetria.test.ts` y documentación alineada con `[geolocalizacion:mapa:leer, incidentes:kanban]` | `6/6` tests aprobados en `telemetria.test.ts` dentro de `187/187`; `docs/api/recursos-y-personal.md` documenta ambos permisos | `APROBADO` | `13/12/2026 22:31` | `14/12/2026 17:23` | fix(mapa): corregir regresión Vitest (BUG-H19-API-08) y colisión de coordenadas en líderes compartidos (BUG-H19-API-05) |
| `CP-H19-API-14` | Verificar registro de los endpoints cartográficos H19 y contrato en `GET /openapi.json` | Contrato API | Integración (E2E) | Alta | Servidor activo y generador `zod-to-openapi` | `GET /openapi.json` inspeccionando `/api/incidentes/mapa`, `/api/recursos/terreno/mapa` y `/api/personal/ubicacion` | Las 3 rutas registradas en OpenAPI 3.0 con esquemas y seguridad | `OpenAPI paths present: true` para las 3 rutas en el spec vivo | `APROBADO` | `13/12/2026 22:27` | `14/12/2026 17:25` | merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07) |
| `CP-H19-API-15` | Ejecutar pruebas unitarias focalizadas H19 (`-t`, `13` archivos) y suite completa de regresión en Vitest | Regresión / Unitaria | Unitaria | Crítica | Dependencias instaladas; entorno Vitest operativo sobre commit `HEAD` | `npx vitest run -t ...`, suite focalizada (`13` archivos) y `npm test -- --reporter=dot` | 100% de pruebas unitarias aprobadas sin fallos en suites focalizada y completa | `-t` aprobó `3/3` (`17/17`); focalizada aprobó `13/13` (`70/70`); `npm test -- --reporter=dot` aprobó **`187/187` archivos (`1705/1705` pruebas)** | `APROBADO` | `13/12/2026 22:31` | `14/12/2026 17:23` | fix(mapa): corregir regresión Vitest (BUG-H19-API-08) y colisión de coordenadas en líderes compartidos (BUG-H19-API-05) |
| `CP-H19-API-16` | Validar chequeo estático TypeScript, ESLint y build de producción Next.js | Calidad Estática / Build | Sistema | Crítica | Código de rama `feature/H19-mapa-interactivo-encargado` en `HEAD` | `npx next typegen && npx tsc --noEmit && npm run lint && npm run build` | 0 errores de tipado, 0 errores ESLint y compilación Next.js exitosa con rutas H19 | `typegen`, `tsc --noEmit` y `eslint` exit `0`; `next build` compiló en `2.8s` (`TypeScript 15.0s`) generando `36/36` páginas estáticas | `APROBADO` | `13/12/2026 22:30` | `14/12/2026 17:24` | fix(mapa): corregir regresión Vitest (BUG-H19-API-08) y colisión de coordenadas en líderes compartidos (BUG-H19-API-05) |

---

## 4. Bloque TSV para Importación a Planilla de Control

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H19-API-01	Control RBAC en sala WebSocket mapa, eliminación de broadcast global y deduplicación multi-sala	Seguridad / Tiempo Real	Integración (E2E)	Crítica	Servidor Socket.io activo con Redis Pub/Sub; sockets para Anónimo (seguimiento:12345678), CALL_CENTER, BRIGADISTA, SUPERVISOR y ENCARGADO (encargado + mapa)	join("mapa") y join("encargado") con tokens CALL_CENTER/BRIGADISTA/SUPERVISOR + PATCH /api/patrullas/f1000000-0000-4000-8000-000000000010/estado ({"estado":"DISPONIBLE"})	Rechazar join("mapa") a roles sin permiso cartográfico; 0 eventos operativos al socket anónimo; 1 copia por socket autorizado; unificar emisiones de misión	CALL_CENTER y BRIGADISTA rechazados ({ok:false}); SUPERVISOR y ENCARGADO aceptados ({ok:true}); Anónimo 0 eventos; SUP 1; ENC (encargado+mapa) recibió 1 evento patrulla:actualizada	CORREGIDO	13/12/2026 22:28	14/12/2026 17:25	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
BUG-H19-API-02	Validación de usuario activo, RBAC/rol y monotonicidad temporal en PATCH /api/personal/ubicacion	Seguridad / Integridad	Integración (E2E)	Crítica	Servidor activo; usuarios BRIGADISTA (brigadista.est2a@valdivia.cl), ASISTENTE_SOCIAL (asistente.social@valdivia.cl)	PATCH /api/personal/ubicacion con TOKEN_BRIGADISTA y TOKEN_AS (timestamp: 2026-12-14T21:00:00.000Z seguido de 2026-12-14T20:59:00.000Z)	Rechazar rol sin permiso (403), rechazar timestamp atrasado (409 Conflict) y alinear DTO OpenAPI con nombre, rolCodigo, 403 y 409	BRIGADISTA recibió HTTP 403; ASISTENTE_SOCIAL recibió HTTP 200 (nombre, rolCodigo) y HTTP 409 al retroceder; OpenAPI expone /api/personal/ubicacion	CORREGIDO	13/12/2026 22:29	14/12/2026 17:25	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
BUG-H19-API-03	Sincronización con origin/develop, compatibilidad RBAC con SUPERVISOR (HU-49) y migración 048	Integración / BD / SCM	Sistema	Alta	Rama feature/H19-mapa-interactivo-encargado frente a origin/develop; usuario supervisor@valdivia.cl con geolocalizacion:mapa:leer	git merge-tree --write-tree origin/develop HEAD; GET /api/incidentes/mapa con TOKEN_SUPERVISOR; EXPLAIN en PostgreSQL	0 conflictos de fusión con develop, acceso 200 OK para SUPERVISOR (estandar y geojson) y migración con índice utilizable	git merge-tree limpio sin conflictos; SUPERVISOR obtuvo HTTP 200 en /api/incidentes/mapa (35 registros) y /api/recursos/terreno/mapa; migración 048 aplicada y EXPLAIN usa Index Scan using idx_incidente_mapa_activos	CORREGIDO	13/12/2026 22:26	14/12/2026 17:24	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
BUG-H19-API-04	Coherencia entre filtro espacial bbox y telemetría viva de Redis en GET /api/recursos/terreno/mapa	Funcional / Geoespacial	Integración (E2E)	Alta	CUADRILLA c1000000-0000-4000-8000-000000000001 con clave viva + set telemetria:unidades_activas en Redis (-73.2412, -39.8192)	GET /api/recursos/terreno/mapa?tipoUnidad=CUADRILLA&bbox=-73.30,-39.88,-73.18,-39.76 con token ENCARGADO	Retornar HTTP 200 incluyendo la cuadrilla activa dentro del bbox con sus coordenadas Redis	Retornó HTTP 200 con total: 15 y coordenada [-73.2412, -39.8192] exacta para c1000000-0000-4000-8000-000000000001	CORREGIDO	13/12/2026 22:29	14/12/2026 17:25	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
BUG-H19-API-05	Filtro cuadrilla.activo = true y aislamiento de ubicación entre patrullas con mismo usuario_lider_id	Regla de Negocio / BD	Integración (E2E)	Alta	Cuadrillas inactivas en BD y patrullas con líderes compartidos (d1000000-...-0002, ...-0003, ...-0004) tras npm run seed:h19	GET /api/recursos/terreno/mapa?tipoUnidad=PATRULLA y comparación directa con patrulla_verificadora en PostgreSQL	Excluir cuadrillas inactivas y mantener coordenadas independientes de cada patrulla aunque compartan líder	Excluye cuadrillas inactivas (15 activas); PV-NORTE-100 [-73.2134, -39.8467], PV-COSTA-01 [-73.3945, -39.8585], PV-COSTA-02 [-73.3892, -39.8655], HOLA [-73.2109, -39.8492], PV-CALLE-01 [-73.2145, -39.8112], PV-SUR-01 [-73.2355, -39.8261], PV-SUR-02 [-73.2295, -39.8442]	CORREGIDO	13/12/2026 22:27	14/12/2026 17:24	fix(mapa): corregir regresión Vitest (BUG-H19-API-08) y colisión de coordenadas en líderes compartidos (BUG-H19-API-05)
BUG-H19-API-06	Rechazo de bbox con segmentos vacíos y soporte de variantes históricas de estado en incidentes	Validación / Borde	Integración (API)	Media	Endpoint GET /api/incidentes/mapa activo con REGEX_NUMERO_DECIMAL y tope LIMITE_MAXIMO_MAPA	GET /api/incidentes/mapa?bbox=-73.30,,-73.18,10 con token ENCARGADO	HTTP 400 Bad Request detallando formato inválido de bbox y soporte de 'EN ATENCIÓN' con LIMIT	Retornó HTTP 400 Bad Request; incidente-mapa.repository.ts soporta variantes y LIMIT 2000 validados en incidente-mapa.test.ts	CORREGIDO	13/12/2026 22:29	14/12/2026 17:24	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
BUG-H19-API-07	Integración del seed cartográfico seed-h19-mapa.ts en npm run db:seed con usuarios canónicos	Datos de Prueba / DevEx	Sistema	Media	Base de datos PostgreSQL + orquestador scripts/seed/index.ts	npm run seed:h25 && npm run seed:h19 y GET /api/recursos/terreno/mapa	Módulo h19 ejecutable desde db:seed / npm run seed:h19 usando usuarios canónicos de h25 sin UUID locales	npm run seed:h19 integrado y ejecutable (exit 0); h25 + h19 pobla 32 unidades (15 patrullas, 15 cuadrillas, 2 asistentes sociales) con timestamps unificados	CORREGIDO	13/12/2026 22:26	14/12/2026 17:24	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
BUG-H19-API-08	Regresión en suite completa Vitest tras cambios RBAC de sala mapa y emitirEventoASalas (io.to([...rooms]))	Regresión / Unitaria	Unitaria / Integración	Crítica	Suite Vitest del repositorio completo (187 archivos, 1705 pruebas) tras correcciones de tests en socket y eventos ATP	npm test -- --reporter=dot	187/187 archivos (1705/1705 tests) aprobados con código de salida 0	Test Files  187 passed (187), Tests  1705 passed (1705) en 10.03s con 0 fallos y 0 omitidos	CORREGIDO	14/12/2026 02:30	14/12/2026 17:23	fix(mapa): corregir regresión Vitest (BUG-H19-API-08) y colisión de coordenadas en líderes compartidos (BUG-H19-API-05)
CP-H19-API-01	Rechazar acceso anónimo a GET /api/incidentes/mapa y GET /api/recursos/terreno/mapa sin cabecera Authorization	Seguridad (Auth)	Integración (API)	Crítica	Endpoints cartográficos activos sin enviar token	GET /api/incidentes/mapa sin cabecera Authorization	HTTP 401 Unauthorized	HTTP 401 retornado	APROBADO	13/12/2026 22:27	14/12/2026 17:24	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-02	Rechazar token JWT inválido o expirado en endpoints cartográficos	Seguridad (Auth)	Integración (API)	Crítica	Token Bearer manipulado con firma inválida	GET /api/incidentes/mapa con Header Authorization: Bearer token.invalido.firma	HTTP 401 Unauthorized	HTTP 401 retornado	APROBADO	13/12/2026 22:30	14/12/2026 17:24	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-03	Denegar acceso en GET /api/incidentes/mapa y GET /api/recursos/terreno/mapa a rol CALL_CENTER sin permisos cartográficos	Seguridad (RBAC)	Integración (API)	Crítica	Usuario callcenter@valdivia.cl autenticado vía POST /api/seguridad/login	GET /api/incidentes/mapa y GET /api/recursos/terreno/mapa con Header Authorization: Bearer <TOKEN_CALL_CENTER>	HTTP 403 Forbidden en ambos endpoints	HTTP 403 retornado en /api/incidentes/mapa y /api/recursos/terreno/mapa	APROBADO	13/12/2026 22:30	14/12/2026 17:24	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
CP-H19-API-04	Consultar capa GeoJSON EPSG:4326 y estándar de incidentes activos para SUPERVISOR y ENCARGADO	Funcional (Happy Path)	Integración (E2E)	Crítica	Usuarios supervisor@valdivia.cl y encargado@valdivia.cl autenticados; 35 incidentes activos en PostgreSQL	GET /api/incidentes/mapa y ?formato=geojson (SUPERVISOR)	HTTP 200 OK con { message, data, meta } y FeatureCollection (srid: 4326)	HTTP 200 OK retornando total: 35, srid: 4326 y catálogo activo (meta.limite: 2000, truncado: false)	APROBADO	13/12/2026 22:27	14/12/2026 17:24	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
CP-H19-API-05	Filtrar capa GeoJSON de incidentes con requerimiento de ficha FIBE (requiereAsistenciaSocial=true y false)	Funcional (CA-2)	Integración (E2E)	Alta	Incidentes activos en BD con y sin marca requiere_asistencia_social	GET /api/incidentes/mapa?formato=geojson&requiereAsistenciaSocial=true y false con TOKEN_ENCARGADO	HTTP 200 OK particionando exactamente incidentes FIBE (true) y no FIBE (false) sin albergues/DIDECO	true retornó 7 y false retornó 28 (7 + 28 = 35 exacto)	APROBADO	13/12/2026 22:31	14/12/2026 17:24	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-06	Filtrar incidentes por delegacionId, prioridad y bbox válido, y rechazar estado terminal RESUELTO	Funcional (CA-6)	Integración (E2E)	Alta	Incidentes georreferenciados activos en PostgreSQL según contrato activo H19/HU-49	Queries delegacionId=30000000-...-0001, prioridad=CRITICA, bbox=-73.30,-39.88,-73.18,-39.76 (formato=geojson) y estado=RESUELTO	HTTP 200 OK respetando filtros activos y 400 Bad Request para estado terminal RESUELTO	Norte retornó 4, CRITICA retornó 5, bbox Valdivia retornó 32; ?estado=RESUELTO retornó HTTP 400	APROBADO	13/12/2026 22:31	14/12/2026 17:25	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
CP-H19-API-07	Rechazar parámetros query inválidos en GET /api/incidentes/mapa	Validación (Zod)	Integración (API)	Media	Usuario ENCARGADO autenticado	Queries ?bbox=invalido&delegacionId=no-uuid y ?bbox=-73.30,,-73.18,10	HTTP 400 Bad Request detallando campos inválidos en arreglo errors	HTTP 400 en ambos casos con mensajes Zod para bbox y delegacionId	APROBADO	13/12/2026 22:30	14/12/2026 17:25	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
CP-H19-API-08	Consultar capa GeoJSON de unidades en terreno (GET /api/recursos/terreno/mapa) por tipo (PATRULLA, CUADRILLA, ASISTENTE_SOCIAL) y estado	Funcional (CA-2 / CA-6)	Integración (E2E)	Alta	Unidades georreferenciadas en PostgreSQL tras seed:h25 + seed:h19; ENCARGADO autenticado	GET /api/recursos/terreno/mapa y ?tipoUnidad=PATRULLA&estado=EN_VERIFICACION	HTTP 200 OK con FeatureCollection (srid: 4326), desglose de los 3 tipos de unidad y filtros consistentes	Total 32 (PATRULLA: 15, CUADRILLA: 15, ASISTENTE_SOCIAL: 2); EN_VERIFICACION retornó 4 (PV-SUR-01, PV-COSTA-01, PV-NORTE-100, HOLA)	APROBADO	13/12/2026 22:31	14/12/2026 17:25	fix(mapa): corregir regresión Vitest (BUG-H19-API-08) y colisión de coordenadas en líderes compartidos (BUG-H19-API-05)
CP-H19-API-09	Rechazar parámetros query inválidos en GET /api/recursos/terreno/mapa	Validación (Zod)	Integración (API)	Media	Usuario ENCARGADO autenticado	?tipoUnidad=DRON	HTTP 400 Bad Request	HTTP 400 retornado	APROBADO	13/12/2026 22:30	14/12/2026 17:24	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-10	Validar rechazo de acceso anónimo y payload inválido en PATCH /api/personal/ubicacion	Seguridad / Validación	Integración (API)	Alta	Endpoint PATCH /api/personal/ubicacion activo y suite personal/ubicacion/__tests__/route.test.ts	PATCH /api/personal/ubicacion sin header Authorization + pruebas unitarias route.test.ts	HTTP 401 ante ausencia de token y 400 ante JSON/coordenadas inválidas	HTTP 401 en vivo y suite personal/ubicacion/__tests__/route.test.ts aprobada	APROBADO	13/12/2026 22:28	14/12/2026 17:24	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
CP-H19-API-11	Retornar HTTP 404 en PATCH /api/personal/ubicacion cuando el usuario autenticado no posee ficha en personal	Caso de Borde	Integración (API)	Media	Usuarios encargado@valdivia.cl y admin@valdivia.cl autenticados sin registro en personal	PATCH /api/personal/ubicacion con TOKEN_ENCARGADO y TOKEN_ADMIN, body {"lat":-39.8142,"lng":-73.2459}	HTTP 404 Not Found	HTTP 404 retornado para ambos roles	APROBADO	13/12/2026 22:28	14/12/2026 17:24	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-12	Bloquear suscripción anónima a la sala WebSocket mapa manteniendo acceso abierto a seguimiento:{codigo}	Seguridad (Auth)	Integración (Socket.io)	Crítica	Servidor Socket.io activo con middleware JWT	Socket sin token emitiendo join("mapa") y join("seguimiento:12345678")	Rechazar mapa con {ok: false} y permitir seguimiento:{codigo} ({ok: true})	join("seguimiento:12345678") retornó {ok:true} y join("mapa") anónimo retornó {ok:false, error:"Se requiere autenticación JWT para suscribirse a la sala 'mapa'."}	APROBADO	13/12/2026 22:28	14/12/2026 17:25	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-13	Validar transmisión de telemetria:posicion en vivo hacia sala mapa y documentación API actualizada	Funcional / Documentación	Integración / Docs	Alta	Suite telemetria.test.ts, COORDENADAS_BASE_VALDIVIA y docs/api/recursos-y-personal.md	Ejecución completa de telemetria.test.ts + inspección de docs/api/recursos-y-personal.md (línea 1135)	6/6 tests aprobados en telemetria.test.ts y documentación alineada con [geolocalizacion:mapa:leer, incidentes:kanban]	6/6 tests aprobados en telemetria.test.ts dentro de 187/187; docs/api/recursos-y-personal.md documenta ambos permisos	APROBADO	13/12/2026 22:31	14/12/2026 17:23	fix(mapa): corregir regresión Vitest (BUG-H19-API-08) y colisión de coordenadas en líderes compartidos (BUG-H19-API-05)
CP-H19-API-14	Verificar registro de los endpoints cartográficos H19 y contrato en GET /openapi.json	Contrato API	Integración (E2E)	Alta	Servidor activo y generador zod-to-openapi	GET /openapi.json inspeccionando /api/incidentes/mapa, /api/recursos/terreno/mapa y /api/personal/ubicacion	Las 3 rutas registradas en OpenAPI 3.0 con esquemas y seguridad	OpenAPI paths present: true para las 3 rutas en el spec vivo	APROBADO	13/12/2026 22:27	14/12/2026 17:25	merge(develop): sincronizar origin/develop y corregir hallazgos QA (BUG-H19-API-01..07)
CP-H19-API-15	Ejecutar pruebas unitarias focalizadas H19 (-t, 13 archivos) y suite completa de regresión en Vitest	Regresión / Unitaria	Unitaria	Crítica	Dependencias instaladas; entorno Vitest operativo sobre commit HEAD	npx vitest run -t ..., suite focalizada (13 archivos) y npm test -- --reporter=dot	100% de pruebas unitarias aprobadas sin fallos en suites focalizada y completa	-t aprobó 3/3 (17/17); focalizada aprobó 13/13 (70/70); npm test -- --reporter=dot aprobó 187/187 archivos (1705/1705 pruebas)	APROBADO	13/12/2026 22:31	14/12/2026 17:23	fix(mapa): corregir regresión Vitest (BUG-H19-API-08) y colisión de coordenadas en líderes compartidos (BUG-H19-API-05)
CP-H19-API-16	Validar chequeo estático TypeScript, ESLint y build de producción Next.js	Calidad Estática / Build	Sistema	Crítica	Código de rama feature/H19-mapa-interactivo-encargado en HEAD	npx next typegen && npx tsc --noEmit && npm run lint && npm run build	0 errores de tipado, 0 errores ESLint y compilación Next.js exitosa con rutas H19	typegen, tsc --noEmit y eslint exit 0; next build compiló en 2.8s (TypeScript 15.0s) generando 36/36 páginas estáticas	APROBADO	13/12/2026 22:30	14/12/2026 17:24	fix(mapa): corregir regresión Vitest (BUG-H19-API-08) y colisión de coordenadas en líderes compartidos (BUG-H19-API-05)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Reales (Re-Test Final)

### 5.1. Comandos de Pruebas Automatizadas (Vitest, TypeScript, ESLint, Build, Migraciones y Git)

#### 1) Análisis estático y suite completa de regresión (`BUG-H19-API-08` subsanado)

```bash
npx next typegen && npx tsc --noEmit && npm run lint && npm test -- --reporter=dot
```

Resultado obtenido en Re-Test Final (`exit 0`):

```text
✓ Types generated successfully
Test Files  187 passed (187)
     Tests  1705 passed (1705)
  Duration  10.03s (transform 7.69s, setup 0ms, collect 71.15s, tests 11.26s, environment 51ms, prepare 17.95s)
```

#### 2) Pruebas unitarias focalizadas de HU-19 con filtro `-t` y suite focalizada (`13` archivos)

```bash
npx vitest run -t "GET /api/incidentes/mapa|GET /api/recursos/terreno/mapa|PATCH /api/personal/ubicacion"
```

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

```text
 Test Files  13 passed (13)
      Tests  70 passed (70)
   Duration  1.38s
```

#### 3) Migración Kysely, `EXPLAIN` PostgreSQL, Git Merge-Tree y compilación de producción

```bash
npm run db:migrate
npm run build
git merge-tree --write-tree origin/develop HEAD
```

Resultado obtenido en Re-Test Final:
- `npm run db:migrate`: `[OK] Migración Kysely ejecutada con éxito: "048_indices_mapa_encargado"`.
- PostgreSQL `EXPLAIN` (`SET LOCAL enable_seqscan = off`):

```text
Index Scan using idx_incidente_mapa_activos on incidente  (cost=0.14..8.19 rows=1 width=16)
  Index Cond: (requiere_asistencia_social = true)
```

- `npm run build`: `✓ Compiled successfully in 2.8s`, `✓ Finished TypeScript in 15.0s`, `✓ Generating static pages using 15 workers (36/36) in 170ms`.
- `git merge-tree --write-tree origin/develop HEAD`: resolución limpia sin conflictos (`0` archivos en conflicto).

---

### 5.2. Reproducción mediante `cURL`, Redis y Socket.io contra Servidor Vivo (`http://127.0.0.1:3098`)

#### 1) Seeds H25 + H19 y verificación de aislamiento entre líderes compartidos (`BUG-H19-API-05` subsanado)

```bash
npm run seed:h25 && npm run seed:h19
curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" "${BASE_URL}/api/recursos/terreno/mapa"
curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" "${BASE_URL}/api/recursos/terreno/mapa?tipoUnidad=PATRULLA"
```

Respuesta real obtenida en Re-Test Final (`HTTP 200 OK`, `total: 32` — `PATRULLA: 15`, `CUADRILLA: 15`, `ASISTENTE_SOCIAL: 2`):

```json
[
  { "cod": "PV-SUR-02", "coords": [-73.2295, -39.8442], "ts": "2026-12-14T20:24:37.269Z" },
  { "cod": "PV-SUR-01", "coords": [-73.2355, -39.8261], "ts": "2026-12-14T20:24:37.269Z" },
  { "cod": "PV-COSTA-02", "coords": [-73.3892, -39.8655], "ts": "2026-12-14T20:24:37.269Z" },
  { "cod": "PV-COSTA-01", "coords": [-73.3945, -39.8585], "ts": "2026-12-14T20:24:37.269Z" },
  { "cod": "PV-NORTE-100", "coords": [-73.2134, -39.8467], "ts": "2026-12-14T20:24:37.269Z" },
  { "cod": "PV-CALLE-01", "coords": [-73.2145, -39.8112], "ts": "2026-12-14T20:24:37.269Z" },
  { "cod": "HOLA", "coords": [-73.2109, -39.8492], "ts": "2026-12-14T20:24:37.269Z" }
]
```

#### 2) Regresión completa HTTP/REST (`incidentes/mapa`, `recursos/terreno/mapa`, `personal/ubicacion`, Redis y OpenAPI)

```bash
curl -sS -o /dev/null -w "%{http_code}\n" "${BASE_URL}/api/incidentes/mapa" # -> 401
curl -sS -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer token.invalido.firma" "${BASE_URL}/api/incidentes/mapa" # -> 401
curl -sS -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer ${TOKEN_CALL_CENTER}" "${BASE_URL}/api/incidentes/mapa" # -> 403
curl -sS -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer ${TOKEN_CALL_CENTER}" "${BASE_URL}/api/recursos/terreno/mapa" # -> 403
curl -sS -H "Authorization: Bearer ${TOKEN_SUPERVISOR}" "${BASE_URL}/api/incidentes/mapa" # -> meta: { total: 35, devueltos: 35, limite: 2000, truncado: false }
curl -sS -H "Authorization: Bearer ${TOKEN_SUPERVISOR}" "${BASE_URL}/api/incidentes/mapa?formato=geojson" # -> FeatureCollection { total: 35, srid: 4326 }
curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" "${BASE_URL}/api/incidentes/mapa?formato=geojson&requiereAsistenciaSocial=true" # -> { total: 7, srid: 4326 }
curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" "${BASE_URL}/api/incidentes/mapa?formato=geojson&requiereAsistenciaSocial=false" # -> { total: 28, srid: 4326 }
curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" "${BASE_URL}/api/incidentes/mapa?formato=geojson&bbox=-73.30,-39.88,-73.18,-39.76" # -> { total: 32, srid: 4326 }
curl -sS -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer ${TOKEN_ENCARGADO}" "${BASE_URL}/api/incidentes/mapa?estado=RESUELTO" # -> 400
curl -sS -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer ${TOKEN_ENCARGADO}" "${BASE_URL}/api/incidentes/mapa?bbox=-73.30,,-73.18,10" # -> 400
curl -sS -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer ${TOKEN_ENCARGADO}" "${BASE_URL}/api/recursos/terreno/mapa?tipoUnidad=DRON" # -> 400
```

Validación `PATCH /api/personal/ubicacion` en Re-Test Final:

```http
HTTP/1.1 403 Forbidden
{"message":"El usuario no posee rol operativo ni habilitación en terreno para actualizar ubicación."}

HTTP/1.1 200 OK
{"message":"Ubicación personal actualizada exitosamente.","data":{"personalId":"d0fd093f-4349-4aba-95b2-a30bbc097c8e","usuarioId":"00000000-0000-4000-8000-000000000019","nombre":"Claudia Rojas Vidal","rolCodigo":"ASISTENTE_SOCIAL","lat":-39.8111,"lng":-73.2333,"ultimaActualizacionUbicacion":"2026-12-14T21:00:00.000Z"}}

HTTP/1.1 409 Conflict
{"message":"La marca temporal recibida es anterior a la última ubicación registrada para este funcionario.","ultimaActualizacionUbicacion":"2026-12-14T21:00:00.000Z"}
```

Validación Redis + `bbox` (`BUG-H19-API-04`) y WebSocket (`BUG-H19-API-01`):

```text
REDIS_CUADRILLA_BBOX: { total: 15, srid: 4326 } [ [ -73.2412, -39.8192 ] ]
Anon mapa: {"ok":false,"error":"Se requiere autenticación JWT para suscribirse a la sala 'mapa'."} | seg: {"ok":true}
CC mapa: {"ok":false,"error":"No cuenta con ninguno de los permisos requeridos: geolocalizacion:mapa:leer, incidentes:kanban"} | enc: {"ok":false,"error":"No cuenta con permisos operativos del Centro de Mando para suscribirse a 'encargado'."}
BRIG mapa: {"ok":false,"error":"No cuenta con ninguno de los permisos requeridos: geolocalizacion:mapa:leer, incidentes:kanban"} | enc: {"ok":false,"error":"No cuenta con permisos operativos del Centro de Mando para suscribirse a 'encargado'."}
SUP mapa: {"ok":true}
ENC enc+mapa: {"ok":true} {"ok":true}
PATCH status: 200 EVENT COUNTS -> Anon: 0 CC: 0 BRIG: 0 SUP: 1 ENC(encargado+mapa): 1
OpenAPI paths present: true
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (HU-19 — Alcance Backend `sgrai-api`)

| Criterio de Aceptación (CA) | Cobertura Verificada en Backend (`sgrai-api`) | Casos y Defectos Vinculados | Estado Actual |
|---|---|---|---|
| **CA-1 / CA-6:** Soporte geoespacial, coordenadas base DGRD Valdivia (`-39.8142, -73.2459`), recorte `bbox` y filtro rápido por `delegacionId` | `COORDENADAS_BASE_VALDIVIA`, `GET /api/incidentes/mapa`, `GET /api/recursos/terreno/mapa`, `REGEX_NUMERO_DECIMAL` en `bbox`, compatibilidad HU-49 y `048_indices_mapa_encargado.ts` usando `Index Scan` en PostgreSQL | `CP-H19-API-04`, `CP-H19-API-06`, `CP-H19-API-07`, `BUG-H19-API-03`, `BUG-H19-API-04`, `BUG-H19-API-06` | **CUMPLIDO** |
| **CA-2:** Capas independientes de incidentes activos, patrullas, cuadrillas, asistentes sociales y filtro destacado FIBE (`requiere_asistencia_social = true`) | Filtro FIBE (`7` / `28`), fusión Redis previa a `bbox`, exclusión de cuadrillas inactivas, coordenadas independientes entre patrullas con líder compartido y seed integrado `h25 + h19` (`32` unidades) | `CP-H19-API-05`, `CP-H19-API-08`, `BUG-H19-API-04`, `BUG-H19-API-05`, `BUG-H19-API-07` | **CUMPLIDO** |
| **CA-3 / CA-4:** Marcadores `lucide-react` sin emojis, popups/drawers en `/gestion/centro-incidentes` | Alcance UI en `sgrai-web`; el backend expone atributos resumidos y OpenAPI 3.0 completo (`anyOf` estándar/GeoJSON y DTOs) | `CP-H19-API-04`, `CP-H19-API-08`, `CP-H19-API-14` | **CUMPLIDO (Capa API)** |
| **CA-5:** Ubicación consumida desde `personal.ultima_ubicacion` y actualización en tiempo real vía sala WebSocket `mapa` | Sala `mapa` con RBAC, `0` fugas globales, deduplicación `1x` en emisión multi-sala (`emitirEventoASalas`), `PATCH /api/personal/ubicacion` (`200`/`403`/`409`) y suite `187/187` en verde | `CP-H19-API-10` a `CP-H19-API-15`, `BUG-H19-API-01`, `BUG-H19-API-02`, `BUG-H19-API-05`, `BUG-H19-API-08` | **CUMPLIDO** |
| **CA-7:** Acceso protegido por permiso RBAC `incidentes:kanban` (y `geolocalizacion:mapa:leer` para reutilización H49) | Endpoints HTTP y sala WebSocket `mapa` validan `[geolocalizacion:mapa:leer, incidentes:kanban]`; `PATCH /api/personal/ubicacion` valida rol operativo; `docs/api/recursos-y-personal.md` y tests Vitest alineados | `CP-H19-API-01` a `CP-H19-API-03`, `CP-H19-API-12`, `CP-H19-API-13`, `CP-H19-API-15`, `BUG-H19-API-01`, `BUG-H19-API-02`, `BUG-H19-API-03`, `BUG-H19-API-08` | **CUMPLIDO** |

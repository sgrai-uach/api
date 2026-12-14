# Documento Formal de Aseguramiento de Calidad (QA) — HU-19: Mapa Interactivo del Centro de Incidentes (`sgrai-api`)

---

## Ficha Técnica de Auditoría

| Atributo | Detalle |
|---|---|
| **Sistema** | SGRAI — Sistema de Gestión de Recursos para Atención de Incidentes |
| **Organismo Mandante** | Dirección de Gestión de Riesgos de Desastres (DGRD) — Municipalidad de Valdivia |
| **Historia de Usuario** | **HU-19**: Visión cartográfica interactiva con capas conmutables de incidentes, patrullas, cuadrillas y asistentes sociales en terreno para el Encargado |
| **Repositorio / Módulo** | `sgrai-api` (`incidentes`, `recursos-y-personal`, `geolocalizacion`, `seguridad`, `socket`, `openapi`, `db`) |
| **Rama Auditada** | `feature/H19-mapa-interactivo-encargado` |
| **Desarrollador Asignado** | `MayraCarrillo` |
| **Fecha de Auditoría Inicial** | `13/12/2026 22:23 - 22:32` |
| **Fecha de Re-Test** | `(Pendiente)` |
| **Versión / Stack Auditado** | `api@0.13.0` — Next.js 16.3.4 (App Router Route Handlers), TypeScript, Kysely, PostgreSQL 16 + PostGIS 3.4, Redis 7, Socket.io 4.8.3, Zod + OpenAPI 3.0, Vitest 3.2.7 |
| **Estado Final del Dictamen QA** | **🔴 RECHAZADO EN CODE REVIEW — 7 Defectos Abiertos (`BUG-H19-API-01` a `BUG-H19-API-07`)** |

> **Frontera de arquitectura:** El renderizado cartográfico con Leaflet en `/gestion/centro-incidentes`, el selector de vista Kanban/Mapa, los marcadores SVG con `lucide-react` y la paleta institucional sin emojis, el control de capas visual, popups/drawers y las pruebas de rendimiento con más de 100 marcadores simultáneos en navegador corresponden al repositorio **`sgrai-web`**. Este informe cubre exclusivamente la auditoría técnica del backend **`sgrai-api`**.

---

## 1. Resumen Ejecutivo

Se ejecutó la auditoría forense de código fuente, evaluación de seguridad JWT/RBAC, verificación de contrato OpenAPI 3.0, análisis de planes de consulta PostgreSQL/PostGIS, revisión de canales WebSocket Socket.io y pruebas funcionales y de borde en vivo contra PostgreSQL 16 + PostGIS y Redis 7 sobre la rama `feature/H19-mapa-interactivo-encargado`.

Aunque la suite unitaria actual con mocks y el build de producción Next.js finalizan sin errores, la inspección en profundidad y la ejecución real contra servidor vivo (`http://localhost:3098`) revelaron **siete (7) defectos reales** —dos de severidad **Crítica**, tres de severidad **Alta** y dos de severidad **Media**— que impiden aprobar la integración hacia `develop`. Entre los hallazgos principales destacan la ausencia de control RBAC en la sala WebSocket `mapa` con fuga de eventos operativos hacia sockets ciudadanos anónimos, la falta de control de usuario activo/rol/monotonicidad en `PATCH /api/personal/ubicacion`, un desfase de **153 commits** respecto a `origin/develop` con **13 conflictos de fusión** y ruptura del contrato de Supervisor (HU-49), y pérdida de unidades con telemetría activa en Redis al filtrar por `bbox` en `GET /api/recursos/terreno/mapa`.

### Cobertura y Resultados Cuantitativos (Auditoría Inicial)

| Métrica de Calidad | Resultado Observado | Observaciones Técnicas |
|---|:---:|---|
| **Total de Registros en Matriz** | **23** | 7 defectos abiertos (`BUG-H19-API-01` a `07`) + 16 casos funcionales, validación, RBAC, contrato y build (`CP-H19-API-01` a `16`) |
| **Casos Aprobados (`APROBADO`)** | **16** | Validados con cURL en vivo, Vitest y análisis estático |
| **Defectos Abiertos (`ABIERTO`)** | **7** | 2 Críticos (`BUG-H19-API-01`, `02`), 3 Altos (`BUG-H19-API-03`, `04`, `05`) y 2 Medios (`BUG-H19-API-06`, `07`) |
| **Suite Completa (`npm test -- --reporter=dot`)** | **139/139 archivos (`1407/1407` tests)** | Pruebas unitarias con mocks de repositorio/guard; 0 fallos, 0 omitidos |
| **Suite Focalizada H19/Geoloc/Socket/OpenAPI** | **11/11 archivos (`52/52` tests)** | Incluye los 3 archivos nuevos de ruta H19 (`12` tests), telemetría (`26`), socket (`13`) y OpenAPI (`1`) |
| **Análisis Estático (`tsc --noEmit` y `npm run lint`)** | **0 errores** | `npx tsc --noEmit` y `eslint` finalizan con código 0 |
| **Compilación de Producción (`npm run build`)** | **Exitosa** | Next.js 16.3.4 Turbopack compila `33/33` páginas estáticas exponiendo las rutas H19 |
| **Sincronización Git y Migraciones** | **🔴 Bloqueada (`153` commits detrás)** | `git merge-tree origin/develop HEAD` arroja `13` conflictos; migración `048` colisiona con línea base `099` de `develop` |

---

## 2. Registro Técnico de Defectos Detectados

| ID Defecto | Descripción Resumida del Hallazgo | Severidad | Archivos Afectados | Fecha Hallazgo | Commit del Fix (Conventional Commits) | Fecha Re-Test | Estado Actual |
|---|---|:---:|---|:---:|---|:---:|:---:|
| `BUG-H19-API-01` | Sala WebSocket `mapa` y salas operativas sin control RBAC, broadcast global `(io as any).emit(...)` hacia ciudadanos anónimos, entrega duplicada 3x y omisión de `asistencia_social:creada` en `mapa` | Crítica | `src/lib/socket/telemetria.handler.ts`, `src/lib/socket/index.ts`, `docs/api/geolocalizacion.md` | `13/12/2026 22:28` | Pendiente (Rechazado en Code Review) | `(Pendiente)` | `ABIERTO` |
| `BUG-H19-API-02` | `PATCH /api/personal/ubicacion` omite validar `usuario.activo`, rol/permiso y `disponible_terreno`, sobrescribe timestamps atrasados y diverge del esquema OpenAPI | Crítica | `src/app/api/personal/ubicacion/route.ts`, `src/modules/geolocalizacion/telemetria.service.ts`, `src/modules/geolocalizacion/telemetria.repository.ts`, `src/modules/geolocalizacion/telemetria.schema.ts` | `13/12/2026 22:29` | Pendiente (Rechazado en Code Review) | `(Pendiente)` | `ABIERTO` |
| `BUG-H19-API-03` | Desincronización de `153` commits frente a `origin/develop` (`13` conflictos), ruptura RBAC/contrato con `SUPERVISOR` (HU-49) en `/api/incidentes/mapa` y migración `048` incompatible | Alta | `src/app/api/incidentes/mapa/route.ts`, `src/modules/incidentes/incidente-mapa.*`, `src/modules/geolocalizacion/*`, `src/lib/socket/index.ts`, `src/lib/openapi/index.ts`, `src/lib/db/migrations/048_indices_mapa_encargado.ts`, `docs/api/*` | `13/12/2026 22:26` | Pendiente (Rechazado en Code Review) | `(Pendiente)` | `ABIERTO` |
| `BUG-H19-API-04` | Filtro espacial `bbox` en `GET /api/recursos/terreno/mapa` se ejecuta en SQL antes de fusionar telemetría viva de Redis, descartando unidades activas sin ubicación persistida | Alta | `src/modules/recursos-y-personal/terreno-mapa.repository.ts`, `src/modules/recursos-y-personal/terreno-mapa.service.ts`, `src/modules/geolocalizacion/telemetria.repository.ts` | `13/12/2026 22:29` | Pendiente (Rechazado en Code Review) | `(Pendiente)` | `ABIERTO` |
| `BUG-H19-API-05` | `listarCuadrillasTerrenoMapaRepo` omite filtro `c.activo = true` y `listarPatrullasTerrenoMapaRepo` contamina coordenadas entre patrullas que comparten `usuario_lider_id` | Alta | `src/modules/recursos-y-personal/terreno-mapa.repository.ts`, `src/modules/geolocalizacion/telemetria.service.ts` | `13/12/2026 22:27` | Pendiente (Rechazado en Code Review) | `(Pendiente)` | `ABIERTO` |
| `BUG-H19-API-06` | `BboxQueryParamSchema` convierte segmentos vacíos en `0` (`HTTP 200` ante `bbox` malformado) e `incidente-mapa.repository.ts` excluye variantes `'En Atención'` y omite `LIMIT` | Media | `src/modules/geolocalizacion/mapa.schema.ts`, `src/modules/incidentes/incidente-mapa.repository.ts` | `13/12/2026 22:29` | Pendiente (Rechazado en Code Review) | `(Pendiente)` | `ABIERTO` |
| `BUG-H19-API-07` | `scripts/seed-h19-mapa.ts` no está integrado al orquestador oficial (`scripts/seed/index.ts` / `package.json`) y referencia UUID local inexistente en seeds base | Media | `scripts/seed-h19-mapa.ts`, `scripts/seed/index.ts`, `package.json` | `13/12/2026 22:26` | Pendiente (Rechazado en Code Review) | `(Pendiente)` | `ABIERTO` |

### Detalle Forense de los Defectos Abiertos

#### `BUG-H19-API-01` — Ausencia de RBAC en Sala WebSocket `mapa`, Fuga Global por `(io as any).emit`, Duplicación 3x y Omisión de `asistencia_social:creada`
- **Severidad:** Crítica
- **Causa raíz en código:**
  1. `manejarIngresoSala` en `src/lib/socket/telemetria.handler.ts` (líneas 114–136) únicamente valida `if (esSalaRestringida(room) && !socket.data.userId)`. Cualquier sesión JWT válida (sin importar rol o permisos) recibe `{ ok: true }` al unirse a `"mapa"`, `"encargado"` o `"administrador"`.
  2. `src/lib/socket/index.ts` mantiene llamadas globales `(io as any).emit(...)` en `notificarPatrullaActualizada` (línea 823), `notificarMisionAsignada` (línea 999), `notificarPatrullaLiberada` (línea 1147), `notificarPatrullaCreada` (línea 925), `notificarPatrullaDesactivada` (línea 874), `emitirPuntoCriticoCreado` (línea 350), `emitirPuntoCriticoActualizado` (línea 627), `emitirPuntoCriticoEliminado` (línea 666), `emitirRecuperacionCreada` (línea 450), `emitirRecuperacionActualizada` (línea 482), `emitirEventoPrevencionCreado` (línea 713) y `emitirRecursoEliminado` (línea 317), además de iterar `for (const room of rooms)` en lugar de usar emisión deduplicada `io.to([...rooms]).emit(...)`.
  3. `emitirAsistenciaSocialCreada` (`src/lib/socket/index.ts`, línea 540) no incluye `"mapa"` en `salas`, contradiciendo `docs/api/geolocalizacion.md` (línea 30).
  4. `emitirYPropagarPorRedis` (línea 1216) consulta la variable de módulo `ioInstance` en lugar de `getSocketServer()`, anulando el fallback local en memoria cuando se invoca desde Route Handlers Next.js.
- **Evidencia empírica en vivo (`ws://127.0.0.1:3098/socket.io/`):**
  - `CALL_CENTER` (`callcenter@valdivia.cl`) y `BRIGADISTA` (`brigadista.kanban1@valdivia.cl`) obtuvieron `{"ok":true}` en `join("mapa")` y `join("encargado")`.
  - Tras `PATCH /api/patrullas/f1000000-0000-4000-8000-000000000010/estado`, un socket anónimo unido solo a `seguimiento:12345678` recibió el evento operativo `patrulla:actualizada` (`patrullaId`, `nombre`, `delegacionId`, `usuarioLiderId`, `misionActivaId`, `incidenteId`), mientras el socket `ENCARGADO` suscrito a `encargado` + `mapa` recibió **3 copias idénticas** del evento.

#### `BUG-H19-API-02` — Ausencia de Validación de Usuario Activo, RBAC/Aptitud en Terreno y Monotonicidad en `PATCH /api/personal/ubicacion`
- **Severidad:** Crítica
- **Causa raíz en código:**
  1. `src/app/api/personal/ubicacion/route.ts` (línea 15) solo llama `extraerUsuarioId(request)`, decodificando el JWT sin consultar si `usuario.activo = true`, sin verificar rol/permiso ni validar `personal.disponible_terreno = true` (importa `ForbiddenError` en línea 3 sin utilizarlo).
  2. `actualizarUbicacionPersonalDirectaRepo` (`src/modules/geolocalizacion/telemetria.repository.ts`, línea 357) actualiza `personal.ultima_ubicacion` y `personal.ultima_actualizacion_ubicacion` sin restricción temporal contra la marca ya persistida.
  3. `ActualizarUbicacionPersonalResponseSchema` en `src/modules/geolocalizacion/telemetria.schema.ts` (líneas 217–226) omite los campos `nombre` y `rolCodigo` que el servicio sí retorna, y OpenAPI omite la respuesta `403`.
- **Evidencia empírica en vivo:**
  - `PATCH /api/personal/ubicacion` invocado con JWT de `brigadista.est2a@valdivia.cl` (rol `BRIGADISTA` con 0 permisos) y payload `{"lat":-39.82,"lng":-73.24,"timestamp":"2020-01-01T00:00:00.000Z"}` respondió **`HTTP 200 OK`** retornando `nombre: "Brigadista EST Norte Tres"`, `rolCodigo: "BRIGADISTA"` y `ultimaActualizacionUbicacion: "2020-01-01T00:00:00.000Z"` (sobrescritura retrógrada persistida en PostgreSQL).

#### `BUG-H19-API-03` — Desincronización de 153 Commits con `origin/develop`, Ruptura RBAC/Contrato con HU-49 y Migración `048` Incompatible
- **Severidad:** Alta
- **Causa raíz en código y SCM:**
  1. `git rev-list --left-right --count origin/develop...HEAD` muestra `153` commits en `origin/develop` ausentes en la rama y `git merge-tree --write-tree origin/develop HEAD` detecta **13 conflictos de fusión** en `src/app/api/incidentes/mapa/route.ts`, `src/modules/incidentes/incidente-mapa.*`, `src/modules/geolocalizacion/mapa.schema.ts`, `src/modules/geolocalizacion/telemetria.repository.ts`, `src/modules/geolocalizacion/telemetria.service.ts`, `src/lib/socket/index.ts`, `src/lib/openapi/index.ts`, `docs/api/geolocalizacion.md` y `docs/api/incidentes.md`.
  2. En `origin/develop` ya se encuentra integrado PR #70 (HU-49), cuyo contrato en `GET /api/incidentes/mapa` retorna `{ message, data, meta }` y autoriza `[PERMISO_VER_MAPA, PERMISO_KANBAN_INCIDENTES]`. La rama actual restringe `/api/incidentes/mapa` y `/api/recursos/terreno/mapa` únicamente a `incidentes:kanban`, rechazando a `supervisor@valdivia.cl` con **`HTTP 403 Forbidden`**.
  3. `048_indices_mapa_encargado.ts` emplea prefijo `048` en un repositorio cuya línea base `origin/develop` alcanza `099_cuadrilla_ultima_ubicacion.ts`, duplica los índices `idx_incidente_ubicacion` (creado en `004`) e `idx_personal_ultima_ubicacion` (creado en `002`), y define un índice parcial `WHERE estado IN ('REPORTADO', 'VERIFICANDO', 'EN_ATENCION')` incompatible con `upper(incidente.estado)` (`EXPLAIN` en PostgreSQL confirma `Seq Scan`). Además, ejecutar `npm run db:migrate` sobre esta rama desactualizada causaría que `reconciliarMigracionesRenumeradas` elimine de `kysely_migration` las entradas `044..099` ya aplicadas.

#### `BUG-H19-API-04` — Filtro `bbox` en `GET /api/recursos/terreno/mapa` Descarta Unidades con Telemetría Viva en Redis
- **Severidad:** Alta
- **Causa raíz en código:**
  `terreno-mapa.repository.ts` aplica `ST_Intersects(..., ST_MakeEnvelope(...))` sobre columnas persistidas en PostgreSQL (`p.ultima_ubicacion` / `pv.ubicacion`) antes de que `listarRecursosTerrenoMapaService` consulte `obtenerTodasLasPosicionesActivas` en Redis. Adicionalmente, `listarAsistentesSocialesTerrenoMapaRepo` exige `p.ultima_ubicacion IS NOT NULL` en SQL y `verificarPertenenciaUnidadRepo` permite emitir telemetría `ASISTENTE_SOCIAL` usando `usuario_id` como `unidadId` mientras el servicio busca por `personal.id`.
- **Evidencia empírica en vivo:**
  - Con `CUADRILLA:c1000000-0000-4000-8000-000000000001` almacenada en Redis en `(-73.2412, -39.8192)` y `personal.ultima_ubicacion = NULL` en PostgreSQL:
    - `GET /api/recursos/terreno/mapa?tipoUnidad=CUADRILLA` → `metadata.total: 1`, `coordinates: [-73.2412, -39.8192]`.
    - `GET /api/recursos/terreno/mapa?tipoUnidad=CUADRILLA&bbox=-73.30,-39.88,-73.18,-39.76` → `metadata.total: 0`.

#### `BUG-H19-API-05` — Omisión de `c.activo = true` en Cuadrillas y Contaminación Cruzada de Ubicación entre Patrullas con Mismo Líder
- **Severidad:** Alta
- **Causa raíz en código:**
  1. `listarCuadrillasTerrenoMapaRepo` (línea 112) omite `.where("c.activo", "=", true)`.
  2. `listarPatrullasTerrenoMapaRepo` (líneas 50–58) utiliza `COALESCE(ST_X(p.ultima_ubicacion), ST_X(pv.ubicacion), pv.longitud::double precision)` sin comparar fechas entre `p.ultima_actualizacion_ubicacion` y `pv.ultima_actualizacion_ubicacion`. En la base de datos operativa real existen líderes compartidos por múltiples patrullas (`d1000000-...-0003` lidera `PV-NORTE-100`, `PV-COSTA-01` y `PV-COSTA-02`; `d1000000-...-0002` lidera `PV-SUR-01` y `PV-SUR-02`; `d1000000-...-0004` lidera `HOLA` y `PV-CALLE-01`), provocando que la actualización de `personal.ultima_ubicacion` del líder sobrescriba visualmente todas sus patrullas y oculte coordenadas más recientes propias de cada patrulla. Asimismo, si un integrante no líder de `patrulla_personal` o `cuadrilla_personal` transmite telemetría GPS, `sincronizarUbicacionPersonalConThrottle` actualiza su propia fila `personal` y no la del líder/delegado.

#### `BUG-H19-API-06` — `BboxQueryParamSchema` Acepta Segmentos Vacíos como `0` y Tolerancia Incompleta de Estados en `incidente-mapa.repository.ts`
- **Severidad:** Media
- **Causa raíz en código:**
  1. `BboxQueryParamSchema` (`src/modules/geolocalizacion/mapa.schema.ts`, línea 32) ejecuta `val.split(",").map((p) => Number(p.trim()))`. En JavaScript, `Number("")` retorna `0` (`Number.isFinite(0) === true`), permitiendo que `?bbox=-73.30,,-73.18,10` o `?bbox=-73.30,%20,-73.18,10` retornen **`HTTP 200 OK`** filtrando sobre latitud/longitud `0`.
  2. `incidente-mapa.repository.ts` consulta `upper(incidente.estado) IN ('REPORTADO', 'VERIFICANDO', 'EN_ATENCION')`, dejando fuera variantes históricas como `'En Atención'` (`'EN ATENCIÓN'`), y no aplica un tope `LIMIT` de seguridad.

#### `BUG-H19-API-07` — Seed `scripts/seed-h19-mapa.ts` Desacoplado del Orquestador Oficial y Dependiente de UUID Local
- **Severidad:** Media
- **Causa raíz en código:**
  `scripts/seed-h19-mapa.ts` no figura en `scripts/seed/index.ts` ni en `package.json`, referencia el UUID `06b3cf5b-a07b-4891-9ede-4d0ed4fa0c19` ausente de los seeds base del proyecto y no puebla cuadrillas ni asistentes sociales si no se ha ejecutado manualmente un fixture externo previo. En BD limpia/base, `?tipoUnidad=CUADRILLA` y `?tipoUnidad=ASISTENTE_SOCIAL` retornaron `0` elementos.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `BUG-H19-API-01` | Control RBAC en sala WebSocket mapa, eliminación de broadcast global y deduplicación multi-sala | Seguridad / Tiempo Real | Integración (E2E) | Crítica | Servidor Socket.io activo con Redis Pub/Sub; sockets para Anónimo (`seguimiento:12345678`), `CALL_CENTER`, `BRIGADISTA` y `ENCARGADO` (`encargado` + `mapa`) | `join("mapa")` y `join("encargado")` con tokens `CALL_CENTER`/`BRIGADISTA` + `PATCH /api/patrullas/f1000000-0000-4000-8000-000000000010/estado` (`{"estado":"DISPONIBLE"}`) | Rechazar `join("mapa")` a roles sin permiso cartográfico; 0 eventos operativos al socket anónimo; 1 copia por socket autorizado; emitir `asistencia_social:creada` a `mapa` | `CALL_CENTER` y `BRIGADISTA` recibieron `{ok:true}` en `mapa` y `encargado`; ciudadano anónimo recibió `patrulla:actualizada`; `ENCARGADO` recibió 3 copias; `emitirAsistenciaSocialCreada` omite `mapa` | `ABIERTO` | `13/12/2026 22:28` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H19-API-02` | Validación de usuario activo, RBAC/rol y monotonicidad temporal en `PATCH /api/personal/ubicacion` | Seguridad / Integridad | Integración (E2E) | Crítica | Servidor activo; usuario `BRIGADISTA` (`brigadista.est2a@valdivia.cl`, 0 permisos) con fila en `personal` | `PATCH /api/personal/ubicacion`; Header `Authorization: Bearer <TOKEN_BRIGADISTA>`; Payload `{"lat":-39.82,"lng":-73.24,"timestamp":"2020-01-01T00:00:00.000Z"}` | Rechazar rol sin permiso / usuario inactivo (`401`/`403`), rechazar o ignorar timestamp atrasado y alinear DTO OpenAPI | Respondió `HTTP 200 OK` mutando `personal` con timestamp `2020-01-01T00:00:00.000Z` y retornando campos `nombre` y `rolCodigo` omitidos en OpenAPI | `ABIERTO` | `13/12/2026 22:29` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H19-API-03` | Sincronización con `origin/develop`, compatibilidad RBAC con `SUPERVISOR` (HU-49) y migración 048 | Integración / BD / SCM | Sistema | Alta | Rama `feature/H19-mapa-interactivo-encargado` frente a `origin/develop`; usuario `supervisor@valdivia.cl` con permiso `geolocalizacion:mapa:leer` | `git merge-tree --write-tree origin/develop HEAD`; `GET /api/incidentes/mapa` con token `SUPERVISOR`; `EXPLAIN` sobre query de mapa en PostgreSQL | 0 conflictos de fusión con `develop`, acceso `200 OK` para `SUPERVISOR` alineado a HU-49 y migración numerada tras `099` con índice utilizable | `153` commits detrás de `origin/develop` con `13` conflictos; `SUPERVISOR` recibió `HTTP 403 Forbidden`; migración `048` precede a `099` y `EXPLAIN` arroja `Seq Scan` | `ABIERTO` | `13/12/2026 22:26` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H19-API-04` | Coherencia entre filtro espacial `bbox` y telemetría viva de Redis en `GET /api/recursos/terreno/mapa` | Funcional / Geoespacial | Integración (E2E) | Alta | `CUADRILLA` `c1000000-0000-4000-8000-000000000001` con `personal.ultima_ubicacion = NULL` en BD y posición viva en Redis `(-73.2412, -39.8192)` | `GET /api/recursos/terreno/mapa?tipoUnidad=CUADRILLA&bbox=-73.30,-39.88,-73.18,-39.76` con token `ENCARGADO` | Retornar `HTTP 200` incluyendo la cuadrilla activa dentro del `bbox` (`total >= 1`) | Sin `bbox` retornó `total: 1` (`[-73.2412,-39.8192]`), pero con `bbox` retornó `total: 0` por filtrado SQL previo a Redis | `ABIERTO` | `13/12/2026 22:29` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H19-API-05` | Filtro `cuadrilla.activo = true` y aislamiento de ubicación entre patrullas con mismo `usuario_lider_id` | Regla de Negocio / BD | Integración / Inspección | Alta | Cuadrillas y patrullas en PostgreSQL con líderes compartidos (`d1000000-...-0003` en `PV-NORTE-100`, `PV-COSTA-01` y `PV-COSTA-02`) | Consulta de `listarCuadrillasTerrenoMapaRepo` y `listarPatrullasTerrenoMapaRepo` en `terreno-mapa.repository.ts` | Excluir cuadrillas con `activo = false` y priorizar coordenada más reciente propia de cada patrulla sin clonar por líder compartido | `listarCuadrillasTerrenoMapaRepo` omite `c.activo = true` y `COALESCE(p.ultima_ubicacion, pv.ubicacion)` clona la posición del líder sobre todas sus patrullas | `ABIERTO` | `13/12/2026 22:27` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H19-API-06` | Rechazo de `bbox` con segmentos vacíos y soporte de variantes históricas de `estado` en incidentes | Validación / Borde | Integración (API) | Media | Endpoint `GET /api/incidentes/mapa` activo con `BboxQueryParamSchema` | `GET /api/incidentes/mapa?bbox=-73.30,,-73.18,10` y `bbox=-73.30,%20,-73.18,10` con token `ENCARGADO` | HTTP `400 Bad Request` detallando formato inválido de `bbox` | Respondió `HTTP 200 OK` con `FeatureCollection` vacío al convertir `""` y `" "` a `0` mediante `Number(p.trim())` | `ABIERTO` | `13/12/2026 22:29` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H19-API-07` | Integración del seed cartográfico `seed-h19-mapa.ts` en `npm run db:seed` con usuarios canónicos | Datos de Prueba / DevEx | Sistema | Media | Base de datos con seeds base ejecutados (`scripts/seed/index.ts`) | Revisión de `scripts/seed-h19-mapa.ts`, `scripts/seed/index.ts`, `package.json` y consulta `GET /api/recursos/terreno/mapa?tipoUnidad=ASISTENTE_SOCIAL` | Módulo `h19` ejecutable desde `db:seed` usando usuarios canónicos de `h25` sin UUID locales | Script aislado fuera de `package.json` y `scripts/seed/index.ts`, referencia UUID `06b3cf5b-...` inexistente y capas `CUADRILLA`/`ASISTENTE_SOCIAL` vacías (`0`) | `ABIERTO` | `13/12/2026 22:26` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `CP-H19-API-01` | Rechazar acceso anónimo a `GET /api/incidentes/mapa` y `GET /api/recursos/terreno/mapa` sin cabecera `Authorization` | Seguridad (Auth) | Integración (API) | Crítica | Endpoints cartográficos activos sin enviar token | `GET /api/incidentes/mapa` sin cabecera `Authorization` | HTTP `401 Unauthorized` solicitando `Authorization: Bearer <token>` | HTTP `401` con `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}` | `APROBADO` | `13/12/2026 22:27` | `13/12/2026 22:27` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-02` | Rechazar token JWT inválido o expirado en endpoints cartográficos | Seguridad (Auth) | Integración (API) | Crítica | Token Bearer manipulado con firma inválida | `GET /api/incidentes/mapa` con Header `Authorization: Bearer token.invalido.firma` | HTTP `401 Unauthorized` indicando token inválido o expirado | HTTP `401` con `{"message":"Token de sesión inválido o expirado."}` | `APROBADO` | `13/12/2026 22:30` | `13/12/2026 22:30` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-03` | Denegar acceso en `GET /api/incidentes/mapa` y `GET /api/recursos/terreno/mapa` a rol `CALL_CENTER` sin permiso `incidentes:kanban` | Seguridad (RBAC) | Integración (API) | Crítica | Usuario `callcenter@valdivia.cl` autenticado vía `POST /api/seguridad/login` | `GET /api/incidentes/mapa` y `GET /api/recursos/terreno/mapa` con Header `Authorization: Bearer <TOKEN_CALL_CENTER>` | HTTP `403 Forbidden` detallando el permiso requerido `incidentes:kanban` | HTTP `403` en ambos endpoints con `{"message":"No cuenta con el permiso requerido: incidentes:kanban"}` | `APROBADO` | `13/12/2026 22:30` | `13/12/2026 22:30` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-04` | Consultar capa GeoJSON EPSG:4326 de incidentes activos para `ENCARGADO` y `ADMIN` | Funcional (Happy Path) | Integración (E2E) | Crítica | Usuarios `encargado@valdivia.cl` y `admin@valdivia.cl` autenticados; 34 incidentes activos en PostgreSQL | `GET /api/incidentes/mapa` con Header `Authorization: Bearer <TOKEN_ENCARGADO>` y `<TOKEN_ADMIN>` | HTTP `200 OK` con `FeatureCollection`, `srid: 4326` y solo estados `REPORTADO`, `VERIFICANDO`, `EN_ATENCION` | HTTP `200 OK` retornando `total: 34`, `srid: 4326`, coordenadas `[lng, lat]` y estados exclusivos activos | `APROBADO` | `13/12/2026 22:27` | `13/12/2026 22:27` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-05` | Filtrar capa de incidentes con requerimiento de ficha FIBE (`requiereAsistenciaSocial=true` y `false`) | Funcional (CA-2) | Integración (E2E) | Alta | Incidentes activos en BD con y sin marca `requiere_asistencia_social` | `GET /api/incidentes/mapa?requiereAsistenciaSocial=true` y `?requiereAsistenciaSocial=false` con token `ENCARGADO` | HTTP `200 OK` particionando exactamente incidentes FIBE (`true`) y no FIBE (`false`) sin referencias a albergues/DIDECO | `?requiereAsistenciaSocial=true` retornó `total: 6` (100% `true`); `?requiereAsistenciaSocial=false` retornó `total: 28` (100% `false`) | `APROBADO` | `13/12/2026 22:31` | `13/12/2026 22:31` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-06` | Filtrar incidentes por `delegacionId`, `prioridad`, `estado=RESUELTO` y `bbox` válido | Funcional (CA-6) | Integración (E2E) | Alta | Incidentes georreferenciados distribuidos por delegación y prioridad en PostgreSQL | Queries `?delegacionId=30000000-0000-4000-8000-000000000001`, `?prioridad=CRITICA`, `?estado=RESUELTO`, `?bbox=-73.30,-39.88,-73.18,-39.76` | HTTP `200 OK` respetando cada filtro independientemente | Norte retornó `5`, `CRITICA` retornó `5`, `RESUELTO` retornó `4`, `bbox` Valdivia retornó `31` | `APROBADO` | `13/12/2026 22:31` | `13/12/2026 22:31` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-07` | Rechazar parámetros query inválidos en `GET /api/incidentes/mapa` | Validación (Zod) | Integración (API) | Media | Usuario `ENCARGADO` autenticado | Queries `?bbox=invalido&delegacionId=no-uuid`, `?bbox=10,20,5,30`, `?requiereAsistenciaSocial=invalid`, `?estado=NO_EXISTE` | HTTP `400 Bad Request` detallando campos inválidos en arreglo `errors` | HTTP `400` en las 4 combinaciones con mensajes Zod por cada parámetro inválido | `APROBADO` | `13/12/2026 22:30` | `13/12/2026 22:30` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-08` | Consultar capa GeoJSON de unidades en terreno (`GET /api/recursos/terreno/mapa`) con filtros por tipo, estado, delegación y recencia | Funcional (CA-2 / CA-6) | Integración (E2E) | Alta | Patrullas activas georreferenciadas en PostgreSQL; usuario `ENCARGADO` autenticado | `GET /api/recursos/terreno/mapa`, `?tipoUnidad=PATRULLA&estado=EN_VERIFICACION`, `?delegacionId=30000000-...-0001`, `?soloUbicacionReciente=true` | HTTP `200 OK` con `FeatureCollection` (`srid: 4326`), `tipoUnidad`, `ubicacionReciente` y filtros consistentes | Base retornó `12` patrullas; `EN_VERIFICACION` retornó `3` (`PV-SUR-01`, `PV-COSTA-01`, `PV-NORTE-100`); Norte retornó `4`; reciente `0` (datos del `24/11/2026`) | `APROBADO` | `13/12/2026 22:31` | `13/12/2026 22:31` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-09` | Rechazar parámetros query inválidos en `GET /api/recursos/terreno/mapa` | Validación (Zod) | Integración (API) | Media | Usuario `ENCARGADO` autenticado | `?tipoUnidad=DRON` y `?soloUbicacionReciente=invalid` | HTTP `400 Bad Request` indicando catálogo permitido y booleano esperado | HTTP `400` con `errors` para `tipoUnidad` (`PATRULLA\|CUADRILLA\|ASISTENTE_SOCIAL`) y `soloUbicacionReciente` | `APROBADO` | `13/12/2026 22:30` | `13/12/2026 22:30` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-10` | Rechazar `PATCH /api/personal/ubicacion` sin token, con token inválido, JSON malformado o coordenadas fuera de rango WGS84 | Seguridad / Validación | Integración (API) | Alta | Endpoint `PATCH /api/personal/ubicacion` activo | Sin header `Authorization`; con `Bearer invalid.jwt.sig`; body `"{malformado"`; body `{"lat":-95,"lng":200}` | HTTP `401` ante ausencia/invalidez de token y `400` ante JSON inválido o coordenadas fuera de `[-90..90, -180..180]` | HTTP `401` (sin token y token inválido) y `400` (JSON malformado y `lat: -95`, `lng: 200` detallados en `errors`) | `APROBADO` | `13/12/2026 22:28` | `13/12/2026 22:28` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-11` | Retornar `HTTP 404` en `PATCH /api/personal/ubicacion` cuando el usuario autenticado no posee ficha en `personal` | Caso de Borde | Integración (API) | Media | Usuario `encargado@valdivia.cl` autenticado sin registro en tabla `personal` | `PATCH /api/personal/ubicacion` con Header `Authorization: Bearer <TOKEN_ENCARGADO>` y body `{"lat":-39.8142,"lng":-73.2459}` | HTTP `404 Not Found` informando ausencia de ficha operativa en `personal` | HTTP `404` con `{"message":"El usuario autenticado no posee una ficha operativa en personal."}` | `APROBADO` | `13/12/2026 22:28` | `13/12/2026 22:28` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-12` | Bloquear suscripción anónima a la sala WebSocket `mapa` manteniendo acceso abierto a `seguimiento:{codigo}` | Seguridad (Auth) | Integración (Socket.io) | Crítica | Servidor Socket.io activo con middleware JWT | Socket sin token emitiendo `join("mapa")` y `join("seguimiento:12345678")` | Rechazar `mapa` con `{ok: false}` solicitando JWT y permitir `seguimiento:{codigo}` | `join("mapa")` anónimo retornó `{ok:false, error:"Se requiere autenticación JWT para suscribirse a la sala 'mapa'."}` | `APROBADO` | `13/12/2026 22:28` | `13/12/2026 22:28` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-13` | Validar transmisión de `telemetria:posicion` en vivo hacia sala `mapa` y documentación de coordenadas base Valdivia | Funcional / Documentación | Integración / Docs | Alta | Suite `telemetria.test.ts` y archivos `docs/api/geolocalizacion.md`, `incidentes.md`, `recursos-y-personal.md` | Simulador Socket.io emitiendo `telemetria:posicion` + revisión de `COORDENADAS_BASE_VALDIVIA` (`-39.8142, -73.2459`) | Retransmisión en tiempo real hacia `mapa`, pausa por `telemetria:detener` y documentación API actualizada | `6/6` tests en `telemetria.test.ts` aprobados y coordenadas `(-39.8142, -73.2459)` EPSG:4326 registradas en `mapa.schema.ts` y `docs/api/geolocalizacion.md` | `APROBADO` | `13/12/2026 22:31` | `13/12/2026 22:31` | docs(api): documentar endpoints cartográficos, sala mapa y coordenadas base Valdivia |
| `CP-H19-API-14` | Verificar registro de los endpoints cartográficos H19 y esquema `BearerAuth` en `GET /openapi.json` | Contrato API | Integración (E2E) | Alta | Servidor activo y generador `zod-to-openapi` | `GET /openapi.json` inspeccionando `/api/incidentes/mapa`, `/api/recursos/terreno/mapa` y `/api/personal/ubicacion` | Rutas registradas en OpenAPI 3.0 (`v0.13.0`) con `security: [{ BearerAuth: [] }]`, parámetros query y esquemas GeoJSON | Las 3 rutas existen en `paths` con `BearerAuth`, parámetros validados y esquemas `FeatureCollection` | `APROBADO` | `13/12/2026 22:27` | `13/12/2026 22:27` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |
| `CP-H19-API-15` | Ejecutar pruebas unitarias focalizadas H19 (`-t`) y suite completa de regresión en Vitest | Regresión / Unitaria | Unitaria | Crítica | Dependencias instaladas; entorno Vitest operativo | `npm test -- -t "GET /api/incidentes/mapa\|GET /api/recursos/terreno/mapa\|PATCH /api/personal/ubicacion"`, suite focalizada (11 archivos) y `npm test -- --reporter=dot` | 100% de pruebas unitarias aprobadas sin fallos | `-t` aprobó `3/3` archivos (`12/12` tests); focalizada aprobó `11/11` (`52/52`); suite completa aprobó `139/139` (`1407/1407`) | `APROBADO` | `13/12/2026 22:31` | `13/12/2026 22:31` | test(mapa): agregar pruebas unitarias para endpoints geoespaciales y ubicación personal |
| `CP-H19-API-16` | Validar chequeo estático TypeScript, ESLint y build de producción Next.js | Calidad Estática / Build | Sistema | Crítica | Código de rama `feature/H19-mapa-interactivo-encargado` | `npx tsc --noEmit && npm run lint && npm run build` | 0 errores de tipado, 0 errores ESLint y compilación Next.js exitosa con rutas H19 | `tsc` y `lint` exit 0; `next build` compiló en `3.1s` generando `33/33` páginas estáticas con las rutas `/api/incidentes/mapa`, `/api/recursos/terreno/mapa` y `/api/personal/ubicacion` | `APROBADO` | `13/12/2026 22:30` | `13/12/2026 22:30` | feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19) |

---

## 4. Bloque TSV para Importación a Planilla de Control

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H19-API-01	Control RBAC en sala WebSocket mapa, eliminación de broadcast global y deduplicación multi-sala	Seguridad / Tiempo Real	Integración (E2E)	Crítica	Servidor Socket.io activo con Redis Pub/Sub; sockets para Anónimo (seguimiento:12345678), CALL_CENTER, BRIGADISTA y ENCARGADO (encargado + mapa)	join("mapa") y join("encargado") con tokens CALL_CENTER/BRIGADISTA + PATCH /api/patrullas/f1000000-0000-4000-8000-000000000010/estado ({"estado":"DISPONIBLE"})	Rechazar join("mapa") a roles sin permiso cartográfico; 0 eventos operativos al socket anónimo; 1 copia por socket autorizado; emitir asistencia_social:creada a mapa	CALL_CENTER y BRIGADISTA recibieron {ok:true} en mapa y encargado; ciudadano anónimo recibió patrulla:actualizada; ENCARGADO recibió 3 copias; emitirAsistenciaSocialCreada omite mapa	ABIERTO	13/12/2026 22:28	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H19-API-02	Validación de usuario activo, RBAC/rol y monotonicidad temporal en PATCH /api/personal/ubicacion	Seguridad / Integridad	Integración (E2E)	Crítica	Servidor activo; usuario BRIGADISTA (brigadista.est2a@valdivia.cl, 0 permisos) con fila en personal	PATCH /api/personal/ubicacion; Header Authorization: Bearer <TOKEN_BRIGADISTA>; Payload {"lat":-39.82,"lng":-73.24,"timestamp":"2020-01-01T00:00:00.000Z"}	Rechazar rol sin permiso / usuario inactivo (401/403), rechazar o ignorar timestamp atrasado y alinear DTO OpenAPI	Respondió HTTP 200 OK mutando personal con timestamp 2020-01-01T00:00:00.000Z y retornando campos nombre y rolCodigo omitidos en OpenAPI	ABIERTO	13/12/2026 22:29	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H19-API-03	Sincronización con origin/develop, compatibilidad RBAC con SUPERVISOR (HU-49) y migración 048	Integración / BD / SCM	Sistema	Alta	Rama feature/H19-mapa-interactivo-encargado frente a origin/develop; usuario supervisor@valdivia.cl con permiso geolocalizacion:mapa:leer	git merge-tree --write-tree origin/develop HEAD; GET /api/incidentes/mapa con token SUPERVISOR; EXPLAIN sobre query de mapa en PostgreSQL	0 conflictos de fusión con develop, acceso 200 OK para SUPERVISOR alineado a HU-49 y migración numerada tras 099 con índice utilizable	153 commits detrás de origin/develop con 13 conflictos; SUPERVISOR recibió HTTP 403 Forbidden; migración 048 precede a 099 y EXPLAIN arroja Seq Scan	ABIERTO	13/12/2026 22:26	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H19-API-04	Coherencia entre filtro espacial bbox y telemetría viva de Redis en GET /api/recursos/terreno/mapa	Funcional / Geoespacial	Integración (E2E)	Alta	CUADRILLA c1000000-0000-4000-8000-000000000001 con personal.ultima_ubicacion = NULL en BD y posición viva en Redis (-73.2412, -39.8192)	GET /api/recursos/terreno/mapa?tipoUnidad=CUADRILLA&bbox=-73.30,-39.88,-73.18,-39.76 con token ENCARGADO	Retornar HTTP 200 incluyendo la cuadrilla activa dentro del bbox (total >= 1)	Sin bbox retornó total: 1 ([-73.2412,-39.8192]), pero con bbox retornó total: 0 por filtrado SQL previo a Redis	ABIERTO	13/12/2026 22:29	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H19-API-05	Filtro cuadrilla.activo = true y aislamiento de ubicación entre patrullas con mismo usuario_lider_id	Regla de Negocio / BD	Integración / Inspección	Alta	Cuadrillas y patrullas en PostgreSQL con líderes compartidos (d1000000-...-0003 lidera PV-NORTE-100, PV-COSTA-01 y PV-COSTA-02)	Consulta de listarCuadrillasTerrenoMapaRepo y listarPatrullasTerrenoMapaRepo en terreno-mapa.repository.ts	Excluir cuadrillas con activo = false y priorizar coordenada más reciente propia de cada patrulla sin clonar por líder compartido	listarCuadrillasTerrenoMapaRepo omite c.activo = true y COALESCE(p.ultima_ubicacion, pv.ubicacion) clona la posición del líder sobre todas sus patrullas	ABIERTO	13/12/2026 22:27	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H19-API-06	Rechazo de bbox con segmentos vacíos y soporte de variantes históricas de estado en incidentes	Validación / Borde	Integración (API)	Media	Endpoint GET /api/incidentes/mapa activo con BboxQueryParamSchema	GET /api/incidentes/mapa?bbox=-73.30,,-73.18,10 y bbox=-73.30,%20,-73.18,10 con token ENCARGADO	HTTP 400 Bad Request detallando formato inválido de bbox	Respondió HTTP 200 OK con FeatureCollection vacío al convertir "" y " " a 0 mediante Number(p.trim())	ABIERTO	13/12/2026 22:29	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H19-API-07	Integración del seed cartográfico seed-h19-mapa.ts en npm run db:seed con usuarios canónicos	Datos de Prueba / DevEx	Sistema	Media	Base de datos con seeds base ejecutados (scripts/seed/index.ts)	Revisión de scripts/seed-h19-mapa.ts, scripts/seed/index.ts, package.json y consulta GET /api/recursos/terreno/mapa?tipoUnidad=ASISTENTE_SOCIAL	Módulo h19 ejecutable desde db:seed usando usuarios canónicos de h25 sin UUID locales	Script aislado fuera de package.json y scripts/seed/index.ts, referencia UUID 06b3cf5b-... inexistente y capas CUADRILLA/ASISTENTE_SOCIAL vacías (0)	ABIERTO	13/12/2026 22:26	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H19-API-01	Rechazar acceso anónimo a GET /api/incidentes/mapa y GET /api/recursos/terreno/mapa sin cabecera Authorization	Seguridad (Auth)	Integración (API)	Crítica	Endpoints cartográficos activos sin enviar token	GET /api/incidentes/mapa sin cabecera Authorization	HTTP 401 Unauthorized solicitando Authorization: Bearer <token>	HTTP 401 con {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}	APROBADO	13/12/2026 22:27	13/12/2026 22:27	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-02	Rechazar token JWT inválido o expirado en endpoints cartográficos	Seguridad (Auth)	Integración (API)	Crítica	Token Bearer manipulado con firma inválida	GET /api/incidentes/mapa con Header Authorization: Bearer token.invalido.firma	HTTP 401 Unauthorized indicando token inválido o expirado	HTTP 401 con {"message":"Token de sesión inválido o expirado."}	APROBADO	13/12/2026 22:30	13/12/2026 22:30	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-03	Denegar acceso en GET /api/incidentes/mapa y GET /api/recursos/terreno/mapa a rol CALL_CENTER sin permiso incidentes:kanban	Seguridad (RBAC)	Integración (API)	Crítica	Usuario callcenter@valdivia.cl autenticado vía POST /api/seguridad/login	GET /api/incidentes/mapa y GET /api/recursos/terreno/mapa con Header Authorization: Bearer <TOKEN_CALL_CENTER>	HTTP 403 Forbidden detallando el permiso requerido incidentes:kanban	HTTP 403 en ambos endpoints con {"message":"No cuenta con el permiso requerido: incidentes:kanban"}	APROBADO	13/12/2026 22:30	13/12/2026 22:30	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-04	Consultar capa GeoJSON EPSG:4326 de incidentes activos para ENCARGADO y ADMIN	Funcional (Happy Path)	Integración (E2E)	Crítica	Usuarios encargado@valdivia.cl y admin@valdivia.cl autenticados; 34 incidentes activos en PostgreSQL	GET /api/incidentes/mapa con Header Authorization: Bearer <TOKEN_ENCARGADO> y <TOKEN_ADMIN>	HTTP 200 OK con FeatureCollection, srid: 4326 y solo estados REPORTADO, VERIFICANDO, EN_ATENCION	HTTP 200 OK retornando total: 34, srid: 4326, coordenadas [lng, lat] y estados exclusivos activos	APROBADO	13/12/2026 22:27	13/12/2026 22:27	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-05	Filtrar capa de incidentes con requerimiento de ficha FIBE (requiereAsistenciaSocial=true y false)	Funcional (CA-2)	Integración (E2E)	Alta	Incidentes activos en BD con y sin marca requiere_asistencia_social	GET /api/incidentes/mapa?requiereAsistenciaSocial=true y ?requiereAsistenciaSocial=false con token ENCARGADO	HTTP 200 OK particionando exactamente incidentes FIBE (true) y no FIBE (false) sin referencias a albergues/DIDECO	?requiereAsistenciaSocial=true retornó total: 6 (100% true); ?requiereAsistenciaSocial=false retornó total: 28 (100% false)	APROBADO	13/12/2026 22:31	13/12/2026 22:31	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-06	Filtrar incidentes por delegacionId, prioridad, estado=RESUELTO y bbox válido	Funcional (CA-6)	Integración (E2E)	Alta	Incidentes georreferenciados distribuidos por delegación y prioridad en PostgreSQL	Queries ?delegacionId=30000000-0000-4000-8000-000000000001, ?prioridad=CRITICA, ?estado=RESUELTO, ?bbox=-73.30,-39.88,-73.18,-39.76	HTTP 200 OK respetando cada filtro independientemente	Norte retornó 5, CRITICA retornó 5, RESUELTO retornó 4, bbox Valdivia retornó 31	APROBADO	13/12/2026 22:31	13/12/2026 22:31	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-07	Rechazar parámetros query inválidos en GET /api/incidentes/mapa	Validación (Zod)	Integración (API)	Media	Usuario ENCARGADO autenticado	Queries ?bbox=invalido&delegacionId=no-uuid, ?bbox=10,20,5,30, ?requiereAsistenciaSocial=invalid, ?estado=NO_EXISTE	HTTP 400 Bad Request detallando campos inválidos en arreglo errors	HTTP 400 en las 4 combinaciones con mensajes Zod por cada parámetro inválido	APROBADO	13/12/2026 22:30	13/12/2026 22:30	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-08	Consultar capa GeoJSON de unidades en terreno (GET /api/recursos/terreno/mapa) con filtros por tipo, estado, delegación y recencia	Funcional (CA-2 / CA-6)	Integración (E2E)	Alta	Patrullas activas georreferenciadas en PostgreSQL; usuario ENCARGADO autenticado	GET /api/recursos/terreno/mapa, ?tipoUnidad=PATRULLA&estado=EN_VERIFICACION, ?delegacionId=30000000-...-0001, ?soloUbicacionReciente=true	HTTP 200 OK con FeatureCollection (srid: 4326), tipoUnidad, ubicacionReciente y filtros consistentes	Base retornó 12 patrullas; EN_VERIFICACION retornó 3 (PV-SUR-01, PV-COSTA-01, PV-NORTE-100); Norte retornó 4; reciente 0 (datos del 24/11/2026)	APROBADO	13/12/2026 22:31	13/12/2026 22:31	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-09	Rechazar parámetros query inválidos en GET /api/recursos/terreno/mapa	Validación (Zod)	Integración (API)	Media	Usuario ENCARGADO autenticado	?tipoUnidad=DRON y ?soloUbicacionReciente=invalid	HTTP 400 Bad Request indicando catálogo permitido y booleano esperado	HTTP 400 con errors para tipoUnidad (PATRULLA|CUADRILLA|ASISTENTE_SOCIAL) y soloUbicacionReciente	APROBADO	13/12/2026 22:30	13/12/2026 22:30	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-10	Rechazar PATCH /api/personal/ubicacion sin token, con token inválido, JSON malformado o coordenadas fuera de rango WGS84	Seguridad / Validación	Integración (API)	Alta	Endpoint PATCH /api/personal/ubicacion activo	Sin header Authorization; con Bearer invalid.jwt.sig; body "{malformado"; body {"lat":-95,"lng":200}	HTTP 401 ante ausencia/invalidez de token y 400 ante JSON inválido o coordenadas fuera de [-90..90, -180..180]	HTTP 401 (sin token y token inválido) y 400 (JSON malformado y lat: -95, lng: 200 detallados en errors)	APROBADO	13/12/2026 22:28	13/12/2026 22:28	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-11	Retornar HTTP 404 en PATCH /api/personal/ubicacion cuando el usuario autenticado no posee ficha en personal	Caso de Borde	Integración (API)	Media	Usuario encargado@valdivia.cl autenticado sin registro en tabla personal	PATCH /api/personal/ubicacion con Header Authorization: Bearer <TOKEN_ENCARGADO> y body {"lat":-39.8142,"lng":-73.2459}	HTTP 404 Not Found informando ausencia de ficha operativa en personal	HTTP 404 con {"message":"El usuario autenticado no posee una ficha operativa en personal."}	APROBADO	13/12/2026 22:28	13/12/2026 22:28	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-12	Bloquear suscripción anónima a la sala WebSocket mapa manteniendo acceso abierto a seguimiento:{codigo}	Seguridad (Auth)	Integración (Socket.io)	Crítica	Servidor Socket.io activo con middleware JWT	Socket sin token emitiendo join("mapa") y join("seguimiento:12345678")	Rechazar mapa con {ok: false} solicitando JWT y permitir seguimiento:{codigo}	join("mapa") anónimo retornó {ok:false, error:"Se requiere autenticación JWT para suscribirse a la sala 'mapa'."}	APROBADO	13/12/2026 22:28	13/12/2026 22:28	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-13	Validar transmisión de telemetria:posicion en vivo hacia sala mapa y documentación de coordenadas base Valdivia	Funcional / Documentación	Integración / Docs	Alta	Suite telemetria.test.ts y archivos docs/api/geolocalizacion.md, incidentes.md, recursos-y-personal.md	Simulador Socket.io emitiendo telemetria:posicion + revisión de COORDENADAS_BASE_VALDIVIA (-39.8142, -73.2459)	Retransmisión en tiempo real hacia mapa, pausa por telemetria:detener y documentación API actualizada	6/6 tests en telemetria.test.ts aprobados y coordenadas (-39.8142, -73.2459) EPSG:4326 registradas en mapa.schema.ts y docs/api/geolocalizacion.md	APROBADO	13/12/2026 22:31	13/12/2026 22:31	docs(api): documentar endpoints cartográficos, sala mapa y coordenadas base Valdivia
CP-H19-API-14	Verificar registro de los endpoints cartográficos H19 y esquema BearerAuth en GET /openapi.json	Contrato API	Integración (E2E)	Alta	Servidor activo y generador zod-to-openapi	GET /openapi.json inspeccionando /api/incidentes/mapa, /api/recursos/terreno/mapa y /api/personal/ubicacion	Rutas registradas en OpenAPI 3.0 (v0.13.0) con security: [{ BearerAuth: [] }], parámetros query y esquemas GeoJSON	Las 3 rutas existen en paths con BearerAuth, parámetros validados y esquemas FeatureCollection	APROBADO	13/12/2026 22:27	13/12/2026 22:27	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
CP-H19-API-15	Ejecutar pruebas unitarias focalizadas H19 (-t) y suite completa de regresión en Vitest	Regresión / Unitaria	Unitaria	Crítica	Dependencias instaladas; entorno Vitest operativo	npm test -- -t "GET /api/incidentes/mapa|GET /api/recursos/terreno/mapa|PATCH /api/personal/ubicacion", suite focalizada (11 archivos) y npm test -- --reporter=dot	100% de pruebas unitarias aprobadas sin fallos	-t aprobó 3/3 archivos (12/12 tests); focalizada aprobó 11/11 (52/52); suite completa aprobó 139/139 (1407/1407)	APROBADO	13/12/2026 22:31	13/12/2026 22:31	test(mapa): agregar pruebas unitarias para endpoints geoespaciales y ubicación personal
CP-H19-API-16	Validar chequeo estático TypeScript, ESLint y build de producción Next.js	Calidad Estática / Build	Sistema	Crítica	Código de rama feature/H19-mapa-interactivo-encargado	npx tsc --noEmit && npm run lint && npm run build	0 errores de tipado, 0 errores ESLint y compilación Next.js exitosa con rutas H19	tsc y lint exit 0; next build compiló en 3.1s generando 33/33 páginas estáticas con las rutas /api/incidentes/mapa, /api/recursos/terreno/mapa y /api/personal/ubicacion	APROBADO	13/12/2026 22:30	13/12/2026 22:30	feat(mapa): implementar endpoints GeoJSON, sincronización de ubicación y sala mapa (H19)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Reales

### 5.1. Comandos de Pruebas Automatizadas (Vitest, TypeScript, ESLint, Build y Auditoría Git/SQL)

#### 1) Pruebas unitarias focalizadas de HU-19 con filtro `-t`

```bash
npm test -- -t "GET /api/incidentes/mapa|GET /api/recursos/terreno/mapa|PATCH /api/personal/ubicacion"
```

Resultado obtenido:

```text
 ✓ src/app/api/incidentes/mapa/__tests__/route.test.ts (4 tests) 189ms
 ✓ src/app/api/recursos/terreno/mapa/__tests__/route.test.ts (4 tests) 37ms
 ✓ src/app/api/personal/ubicacion/__tests__/route.test.ts (4 tests) 69ms

 Test Files  3 passed | 136 skipped (139)
      Tests  12 passed | 1395 skipped (1407)
```

#### 2) Suite focalizada de Geolocalización, Socket.io y OpenAPI (11 archivos) y suite completa

```bash
npx vitest run \
  src/app/api/incidentes/mapa/__tests__/route.test.ts \
  src/app/api/recursos/terreno/mapa/__tests__/route.test.ts \
  src/app/api/personal/ubicacion/__tests__/route.test.ts \
  src/app/api/geolocalizacion/ \
  src/modules/geolocalizacion/__tests__/ \
  src/lib/socket/__tests__/ \
  src/app/openapi.json/__tests__/route.test.ts
```

Resultado obtenido: `Test Files  11 passed (11)`, `Tests  52 passed (52)`.

```bash
npm test -- --reporter=dot
```

Resultado obtenido: `Test Files  139 passed (139)`, `Tests  1407 passed (1407)` (`0` fallos).

#### 3) Análisis estático y compilación de producción

```bash
npx tsc --noEmit && npm run lint && npm run build
```

Resultado obtenido: `tsc --noEmit` (`exit 0`), `eslint` (`exit 0`), `next build` (`✓ Compiled successfully in 3.1s`, `Generating static pages using 15 workers (33/33)`).

#### 4) Verificación de divergencia Git (`BUG-H19-API-03`) y plan de consulta PostgreSQL

```bash
git rev-list --left-right --count origin/develop...HEAD
git merge-tree --write-tree origin/develop HEAD
```

Resultado obtenido:
- `153	5` (`153` commits en `origin/develop` no integrados en la rama).
- `13` archivos con `CONFLICTO` directo contra `origin/develop` (`docs/api/geolocalizacion.md`, `docs/api/incidentes.md`, `src/app/api/incidentes/mapa/route.ts`, `src/app/api/incidentes/mapa/__tests__/route.test.ts`, `src/lib/openapi/index.ts`, `src/lib/socket/index.ts`, `src/modules/geolocalizacion/mapa.schema.ts`, `src/modules/geolocalizacion/telemetria.repository.ts`, `src/modules/geolocalizacion/telemetria.service.ts`, `src/modules/incidentes/incidente-mapa.repository.ts`, `src/modules/incidentes/incidente-mapa.schema.ts`, `src/modules/incidentes/incidente-mapa.service.ts`).

Plan de ejecución observado en PostgreSQL (`EXPLAIN` sobre filtro equivalente de `listarIncidentesMapaRepo`):

```text
 Hash Left Join  (cost=1.29..5.97 rows=1 width=29)
   Hash Cond: (i.aviso_id = ai.id)
   Filter: (COALESCE(i.delegacion_id, ai.delegacion_id) = '30000000-0000-4000-8000-000000000001'::uuid)
   ->  Seq Scan on incidente i  (cost=0.00..4.67 rows=3 width=61)
         Filter: (upper((estado)::text) = ANY ('{REPORTADO,VERIFICANDO,EN_ATENCION}'::text[]))
```

---

### 5.2. Reproducción mediante `cURL` y Socket.io contra Servidor Vivo (`http://localhost:3098`)

#### Obtención de tokens JWT reales

```bash
export BASE_URL="http://localhost:3098"

export TOKEN_ENCARGADO=$(curl -sS -X POST "${BASE_URL}/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data?.token ?? "");')

export TOKEN_ADMIN=$(curl -sS -X POST "${BASE_URL}/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"admin@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data?.token ?? "");')

export TOKEN_CALL_CENTER=$(curl -sS -X POST "${BASE_URL}/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data?.token ?? "");')

export TOKEN_SUPERVISOR=$(curl -sS -X POST "${BASE_URL}/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data?.token ?? "");')

export TOKEN_BRIGADISTA=$(curl -sS -X POST "${BASE_URL}/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"brigadista.est2a@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(d.data?.token ?? "");')
```

#### `CP-H19-API-01` / `02` / `03` y `BUG-H19-API-03`: Seguridad y RBAC en `/api/incidentes/mapa`

```bash
curl -sS -i "${BASE_URL}/api/incidentes/mapa"
curl -sS -i -H "Authorization: Bearer token.invalido.firma" "${BASE_URL}/api/incidentes/mapa"
curl -sS -i -H "Authorization: Bearer ${TOKEN_CALL_CENTER}" "${BASE_URL}/api/incidentes/mapa"
curl -sS -i -H "Authorization: Bearer ${TOKEN_SUPERVISOR}" "${BASE_URL}/api/incidentes/mapa"
```

Respuestas HTTP reales obtenidas:

```http
HTTP/1.1 401 Unauthorized
content-type: application/json

{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```

```http
HTTP/1.1 401 Unauthorized
content-type: application/json

{"message":"Token de sesión inválido o expirado."}
```

```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"No cuenta con el permiso requerido: incidentes:kanban"}
```

*(Nota sobre `BUG-H19-API-03`: `TOKEN_SUPERVISOR` también recibió `HTTP 403 Forbidden` a pesar de poseer `geolocalizacion:mapa:leer` en `origin/develop`.)*

#### `CP-H19-API-04` / `05` / `06`: Consulta GeoJSON, filtro FIBE, delegación, prioridad y `bbox` válido

```bash
curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" \
  "${BASE_URL}/api/incidentes/mapa"

curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" \
  "${BASE_URL}/api/incidentes/mapa?requiereAsistenciaSocial=true"

curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" \
  "${BASE_URL}/api/incidentes/mapa?delegacionId=30000000-0000-4000-8000-000000000001"

curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" \
  "${BASE_URL}/api/incidentes/mapa?bbox=-73.30,-39.88,-73.18,-39.76"
```

Muestra de respuesta real obtenida (`HTTP 200 OK`):

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "id": "f4130000-0000-4000-8000-000000000003",
      "geometry": { "type": "Point", "coordinates": [-73.375, -39.859] },
      "properties": {
        "id": "f4130000-0000-4000-8000-000000000003",
        "folio": "FOL-H41-0003",
        "codigo": "INC-H41-QA-003",
        "tipoAfectacion": "Inundación",
        "prioridad": "MEDIA",
        "estado": "REPORTADO",
        "direccionTexto": "Ruta T-350 Km 8, Camino a Niebla, Valdivia",
        "requiereAsistenciaSocial": false,
        "delegacionId": "30000000-0000-4000-8000-000000000003",
        "delegacionNombre": "Delegación Municipal Costa",
        "misionActivaId": null,
        "creadoEn": "2026-11-26T19:51:19.590Z"
      }
    }
  ],
  "metadata": { "total": 34, "srid": 4326 }
}
```

#### `CP-H19-API-07` y `BUG-H19-API-06`: Validación de `bbox` y parámetros inválidos

```bash
curl -sS -i -H "Authorization: Bearer ${TOKEN_ENCARGADO}" \
  "${BASE_URL}/api/incidentes/mapa?bbox=invalido&delegacionId=no-uuid"

curl -sS -i -H "Authorization: Bearer ${TOKEN_ENCARGADO}" \
  "${BASE_URL}/api/incidentes/mapa?bbox=-73.30,,-73.18,10"
```

Respuestas HTTP reales obtenidas:

```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Parámetros de consulta inválidos para el mapa de incidentes.","errors":[{"campo":"delegacionId","mensaje":"El identificador de delegación debe ser un UUID válido"},{"campo":"bbox","mensaje":"El parámetro bbox debe tener el formato 'minLng,minLat,maxLng,maxLat'."}]}
```

```http
HTTP/1.1 200 OK
content-type: application/json

{"type":"FeatureCollection","features":[],"metadata":{"total":0,"srid":4326}}
```

#### `CP-H19-API-08` / `09` y `BUG-H19-API-04`: Unidades en terreno y discrepancia `bbox` con Redis

```bash
curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" \
  "${BASE_URL}/api/recursos/terreno/mapa?tipoUnidad=PATRULLA&estado=EN_VERIFICACION"

curl -sS -i -H "Authorization: Bearer ${TOKEN_ENCARGADO}" \
  "${BASE_URL}/api/recursos/terreno/mapa?tipoUnidad=DRON"
```

Respuestas reales obtenidas:

```json
{
  "metadata": { "total": 3, "srid": 4326 },
  "patrullas": [
    { "id": "f1000000-0000-4000-8000-000000000002", "cod": "PV-SUR-01", "est": "EN_VERIFICACION", "coords": [-73.23849, -39.82512] },
    { "id": "f1000000-0000-4000-8000-000000000001", "cod": "PV-COSTA-01", "est": "EN_VERIFICACION", "coords": [-73.39841, -39.86523] },
    { "id": "d157d6dd-75fd-4c8b-8b1f-0d30400696c0", "cod": "PV-NORTE-100", "est": "EN_VERIFICACION", "coords": [-73.2459, -39.8142] }
  ]
}
```

```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Parámetros de consulta inválidos para el mapa de unidades en terreno.","errors":[{"campo":"tipoUnidad","mensaje":"Invalid option: expected one of \"PATRULLA\"|\"CUADRILLA\"|\"ASISTENTE_SOCIAL\""}]}
```

Reproducción `BUG-H19-API-04` con `CUADRILLA` activa en Redis (`telemetria:posicion:CUADRILLA:c1000000-0000-4000-8000-000000000001` en `-39.8192, -73.2412` y `personal.ultima_ubicacion = NULL` en BD):

```bash
curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" \
  "${BASE_URL}/api/recursos/terreno/mapa?tipoUnidad=CUADRILLA"
# -> {"type":"FeatureCollection","features":[...],"metadata":{"total":1,"srid":4326}}

curl -sS -H "Authorization: Bearer ${TOKEN_ENCARGADO}" \
  "${BASE_URL}/api/recursos/terreno/mapa?tipoUnidad=CUADRILLA&bbox=-73.30,-39.88,-73.18,-39.76"
# -> {"type":"FeatureCollection","features":[],"metadata":{"total":0,"srid":4326}}
```

#### `CP-H19-API-10` / `11` y `BUG-H19-API-02`: `PATCH /api/personal/ubicacion`

```bash
curl -sS -i -X PATCH "${BASE_URL}/api/personal/ubicacion" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${TOKEN_ENCARGADO}" \
  -d '{"lat":-39.8142,"lng":-73.2459}'

curl -sS -i -X PATCH "${BASE_URL}/api/personal/ubicacion" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${TOKEN_BRIGADISTA}" \
  -d '{"lat":-39.82,"lng":-73.24,"timestamp":"2020-01-01T00:00:00.000Z"}'
```

Respuestas reales obtenidas:

```http
HTTP/1.1 404 Not Found
content-type: application/json

{"message":"El usuario autenticado no posee una ficha operativa en personal."}
```

```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Ubicación personal actualizada exitosamente.","data":{"personalId":"c1e10000-0000-4000-8000-000000000201","usuarioId":"d1e10000-0000-4000-8000-000000000201","nombre":"Brigadista EST Norte Tres","rolCodigo":"BRIGADISTA","lat":-39.82,"lng":-73.24,"ultimaActualizacionUbicacion":"2020-01-01T00:00:00.000Z"}}
```

#### `CP-H19-API-12` y `BUG-H19-API-01`: Evidencia en vivo WebSocket (`ws://127.0.0.1:3098/socket.io/`)

Resultados observados mediante conexión Engine.IO v4 / Socket.io v4:

```text
Anon join mapa:         {"ok":false,"error":"Se requiere autenticación JWT para suscribirse a la sala 'mapa'."}
CALL_CENTER join mapa:  {"ok":true}
CALL_CENTER join encargado: {"ok":true}
BRIGADISTA join mapa:   {"ok":true}
ENCARGADO join mapa:    {"ok":true}
```

Tras `PATCH /api/patrullas/f1000000-0000-4000-8000-000000000010/estado` con `{"estado":"DISPONIBLE"}`:

```text
Ciudadano anonimo (seguimiento:12345678): 1 evento recibido -> ["patrulla:actualizada", {"patrullaId":"f1000000-0000-4000-8000-000000000010", ...}]
Encargado (salas encargado + mapa):       3 eventos idénticos recibidos -> ["patrulla:actualizada", ...] (duplicación multi-sala + global)
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (HU-19 — Alcance Backend `sgrai-api`)

| Criterio de Aceptación (CA) | Cobertura Verificada en Backend (`sgrai-api`) | Casos y Defectos Vinculados | Estado Actual |
|---|---|---|---|
| **CA-1 / CA-6:** Soporte geoespacial, coordenadas base DGRD Valdivia (`-39.8142, -73.2459`), recorte `bbox` y filtro rápido por `delegacionId` | `COORDENADAS_BASE_VALDIVIA`, `GET /api/incidentes/mapa`, `GET /api/recursos/terreno/mapa`, `docs/api/geolocalizacion.md`; pendiente resolver segmentos vacíos en `bbox` y conflicto con HU-49 | `CP-H19-API-04`, `CP-H19-API-06`, `CP-H19-API-13`, `BUG-H19-API-03`, `BUG-H19-API-04`, `BUG-H19-API-06` | **PARCIAL (`BUG-H19-API-03`, `04`, `06`)** |
| **CA-2:** Capas independientes de incidentes activos, patrullas, cuadrillas, asistentes sociales y filtro destacado FIBE (`requiere_asistencia_social = true`) | Filtro FIBE validado (`6` registros `true` / `28` `false`); capas de cuadrillas y asistentes requieren corregir filtro `c.activo`, integración con Redis/`bbox` y fixture seed oficial | `CP-H19-API-05`, `CP-H19-API-08`, `BUG-H19-API-04`, `BUG-H19-API-05`, `BUG-H19-API-07` | **PARCIAL (`BUG-H19-API-04`, `05`, `07`)** |
| **CA-3 / CA-4:** Marcadores `lucide-react` sin emojis, popups/drawers en `/gestion/centro-incidentes` | Alcance UI en `sgrai-web`; el backend expone atributos resumidos (`codigo`, `folio`, `prioridad`, `estado`, `requiereAsistenciaSocial`, `misionActivaId`, `ultimaActualizacionUbicacion`) | `CP-H19-API-04`, `CP-H19-API-08` | **CUMPLIDO (Capa API)** |
| **CA-5:** Ubicación consumida desde `personal.ultima_ubicacion` y actualización en tiempo real vía sala WebSocket `mapa` | `terreno-mapa.repository.ts`, `telemetria.service.ts` y `PATCH /api/personal/ubicacion`; comprometido por falta de RBAC/fuga global en Socket.io, vulnerabilidades en `PATCH`, contaminación entre patrullas con mismo líder y omisión de `asistencia_social:creada` en `mapa` | `CP-H19-API-10` a `CP-H19-API-13`, `BUG-H19-API-01`, `BUG-H19-API-02`, `BUG-H19-API-05` | **INCUMPLIDO (`BUG-H19-API-01`, `02`, `05`)** |
| **CA-7:** Acceso protegido por permiso RBAC `incidentes:kanban` (y compatibilidad con `geolocalizacion:mapa:leer` para reutilización H49) | `GET /api/incidentes/mapa` y `GET /api/recursos/terreno/mapa` validan `incidentes:kanban` (`401`/`403`), pero falta RBAC en sala `mapa`, falta validación activa/rol en `PATCH /api/personal/ubicacion` y se rompe acceso H49 de `SUPERVISOR` | `CP-H19-API-01` a `CP-H19-API-03`, `BUG-H19-API-01`, `BUG-H19-API-02`, `BUG-H19-API-03` | **INCUMPLIDO (`BUG-H19-API-01`, `02`, `03`)** |

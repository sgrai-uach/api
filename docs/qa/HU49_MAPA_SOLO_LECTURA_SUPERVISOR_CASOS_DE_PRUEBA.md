# Auditoría Técnica y Casos de Prueba — HU-49: Vista Cartográfica de Solo Lectura para Supervisor (`sgrai-api`)

> **Alcance del documento:** Auditoría técnica, verificación funcional/seguridad RBAC, pruebas unitarias y de integración, validación de contrato OpenAPI 3.0, migraciones Kysely (`075`–`077`) y pruebas de humo sobre PostgreSQL + PostGIS + Redis en el repositorio **`sgrai-api`** (`v0.14.0`, rama `feature/h49-mapa-solo-lectura-supervisor`).  
> **Frontera de arquitectura:** La vista interactiva Leaflet (`/gestion/supervisor/mapa`), la parametrización visual `readOnly={true}` de `MapaCentroMando`, los popups informativos con CSS Modules, la iconografía `lucide-react` y las pruebas con Testing Library pertenecen al repositorio **`sgrai-web`**.

---

## 1. Resumen Ejecutivo de Auditoría Técnica y Re-Test

Durante la auditoría integral de la rama `feature/h49-mapa-solo-lectura-supervisor` se inspeccionaron las migraciones Kysely `075`–`077`, los importadores geoespaciales, los cinco endpoints de capas cartográficas, el control RBAC de solo lectura para el rol `SUPERVISOR`, los manejadores Socket.io en tiempo real y el contrato OpenAPI 3.0.

En la primera ronda de inspección técnica se detectaron cuatro (4) defectos reales en el código fuente (`BUG-H49-API-01` a `BUG-H49-API-04`), los cuales fueron subsanados, validados mediante pruebas unitarias de regresión y verificados nuevamente en Re-Test tanto en entorno de pruebas automatizadas (Vitest) como en ejecución viva contra PostgreSQL + PostGIS + Redis y servidor HTTP/Socket.io.

| Verificación Técnica (Re-Test Final) | Resultado Observado |
|---|---|
| **Suite completa Vitest (`npm test -- --reporter=dot`)** | **135 archivos, 1.278 pruebas aprobadas (0 fallos, 0 omitidas)** |
| **Suites específicas de HU-49, Geolocalización, Socket.io y OpenAPI** | **23 archivos, 96 pruebas aprobadas (0 fallos)** |
| **Chequeo estático TypeScript (`npx tsc --noEmit` tras `npx next typegen`)** | **0 errores** |
| **Análisis estático ESLint (`npm run lint`)** | **0 errores** |
| **Build de producción Next.js (`npm run build`)** | **Compilación exitosa** (`next build` + Next.js TypeScript check; expone `/api/incidentes/mapa`, `/api/puntos-criticos/mapa`, `/api/recursos/mapa`, `/api/delegaciones/limites`, `/api/geolocalizacion/posiciones` y `/openapi.json`) |
| **Migraciones `075`–`077` (`up` / `down` / `up`) en PostgreSQL + PostGIS** | **Reversibilidad e idempotencia validadas sin errores** |
| **Pruebas en vivo HTTP + Socket.io (PostgreSQL/PostGIS + Redis)** | **Validado** (34 incidentes activos sin PII, 7 puntos críticos activos, 1 recurso individual disponible tras exclusión de vehículos de patrulla e inventario agotado, 4 polígonos de delegaciones, 3 patrullas en terreno con `senalActiva: false`, `403` en mutaciones de `SUPERVISOR` y bloqueo RBAC en sala Socket.io `'mapa'`) |

---

## 2. Registro Técnico de Defectos Subsanados

### `BUG-H49-API-01` — `GET /api/recursos/mapa` exponía recursos agotados o vehículos asignados a patrullas activas y omitía el recálculo operativo de estado

- **Severidad:** Alta
- **Módulo / Archivos afectados:** `src/modules/recursos-y-personal/recurso-mapa.repository.ts` (`listarRecursosMapaRepo`), `src/modules/recursos-y-personal/recurso-mapa.service.ts` (`listarRecursosMapaService`, `mapearRecursoMapaDTO`), `src/modules/recursos-y-personal/__tests__/recurso-mapa.test.ts`.
- **Descripción y causa raíz:** La consulta de capa logística filtraba por `es_individual = true`, `eliminado_en IS NULL`, `estado NOT IN ('NO_DISPONIBLE', 'ASIGNADO')` y exclusión de `cuadrilla_recurso` activa, pero presentaba tres brechas:
  1. No validaba saldo físico de stock (`cantidad_inventario > 0` y `cantidad_en_uso < cantidad_inventario`), permitiendo mostrar recursos con `estado = 'DISPONIBLE'` pese a tener inventario en cero o consumido.
  2. No excluía vehículos vinculados a patrullas verificadoras activas mediante `patrulla_verificadora.vehiculo_id` (observado en PostgreSQL con `PV-SUR-01` y `PV-COSTA-01` en `EN_VERIFICACION`), duplicando unidades móviles como recursos en dos capas simultáneas.
  3. El mapeador de servicio devolvía el valor crudo de `recurso.estado` en lugar de recalcular el estado efectivo con `calcularDisponibilidadOperativa`.
- **Solución aplicada:** Incorporación de filtros SQL `cantidad_inventario > 0`, `cantidad_en_uso < cantidad_inventario` y `NOT EXISTS` contra `patrulla_verificadora` activa por `vehiculo_id` en `recurso-mapa.repository.ts`, junto con proyección de stock y recálculo en `recurso-mapa.service.ts` mediante `calcularDisponibilidadOperativa` y filtro posterior de estados no disponibles.
- **Resultado del Re-Test:** Validado en pruebas unitarias (`recurso-mapa.test.ts`, 3/3 aprobadas) y en ejecución real sobre PostgreSQL (`GET /api/recursos/mapa`): las camionetas asignadas a `PV-SUR-01` y `PV-COSTA-01` y los insumos agotados fueron excluidos, retornando exclusivamente el recurso individual disponible (`Motobomba de achique 3'' Honda`, estado recalculado `BAJO_STOCK`).

### `BUG-H49-API-02` — Metadatos `meta.total`/`meta.truncado` erróneos, coordenadas vacías y filtro `delegacionId` ignorado en `GET /api/geolocalizacion/posiciones`

- **Severidad:** Media
- **Módulo / Archivos afectados:** `src/modules/geolocalizacion/telemetria.service.ts` (`esCoordenadaPersistidaValida`, `listarPosicionesMapaService`), `src/app/api/geolocalizacion/posiciones/route.ts`, `src/modules/geolocalizacion/__tests__/telemetria.service.test.ts`, `src/app/api/geolocalizacion/posiciones/__tests__/route.test.ts`.
- **Descripción y causa raíz:** `listarPosicionesActivasService` aplicaba `slice(0, limite)` antes de devolver los resultados al Route Handler, por lo que `calcularMetaMapa` recibía un arreglo ya recortado a 2000 elementos, reportando erróneamente `meta.total <= 2000` y `meta.truncado = false` aun cuando existían más unidades. Adicionalmente, la conversión de coordenadas persistidas no descartaba cadenas vacías (`""`) ni valores no finitos, y `delegacionId` no filtraba posiciones activas obtenidas desde Redis cuando se omitía `incluirUltimaPersistida=true`.
- **Solución aplicada:** Extracción de `esCoordenadaPersistidaValida`, creación de `listarPosicionesMapaService` que calcula `{ data, meta }` con el total previo al límite (`calcularMetaMapa`) y aplicación consistente del filtro `delegacionId` tanto sobre posiciones activas de Redis como sobre registros persistidos en BD.
- **Resultado del Re-Test:** Validado en `telemetria.service.test.ts` (9/9 aprobadas), `posiciones/__tests__/route.test.ts` (7/7 aprobadas) y verificación en vivo con `GET /api/geolocalizacion/posiciones?incluirUltimaPersistida=true&delegacionId=30000000-0000-4000-8000-000000000002` retornando únicamente `PV-SUR-01` (`meta.total: 1`).

### `BUG-H49-API-03` — Omisión de sala `'mapa'` en creación/verificación de incidentes, falta de revalidación RBAC al re-unirse y ausencia de *ack* en `leave`/`salir`

- **Severidad:** Alta
- **Módulo / Archivos afectados:** `src/lib/socket/index.ts` (`notificarIncidenteCreado`, `emitirAvisoVerificado`), `src/lib/socket/telemetria.handler.ts` (`registrarHandlersBaseYTelemetria`, `manejarSalidaSala`), `src/lib/socket/types.ts`, `src/lib/socket/__tests__/socket-rooms.test.ts`, `src/lib/socket/__tests__/telemetria.test.ts`.
- **Descripción y causa raíz:**
  1. `notificarIncidenteCreado` emitía `"incidente:creado"` solo a `"sala:encargados"` y `emitirAvisoVerificado` solo a `"encargado"`, dejando sin actualización en vivo a la vista del mapa conectada a `"mapa"`.
  2. La validación de acceso a `"mapa"` en `telemetria.handler.ts` retenía el resultado en `socket.data` durante toda la conexión, omitiendo volver a consultar `verificarPermiso(socket.data.userId, PERMISO_VER_MAPA)` cuando un cliente ejecutaba `leave` y posteriormente reingresaba a `"mapa"`.
  3. Los eventos `"leave"` y `"salir"` no ejecutaban `callback` opcional de confirmación, provocando esperas indefinidas en clientes que enviaban *acknowledgement*.
- **Solución aplicada:** Inclusión de `"mapa"` en `notificarIncidenteCreado` y `emitirAvisoVerificado` preservando `SALAS_RECURSO_ACTUALIZADO` (regresión `BUG-H68-API-06`); ejecución obligatoria de `verificarPermiso(..., PERMISO_VER_MAPA)` en cada `join`/`unirse` a `"mapa"`; y unificación de `leave`/`salir` mediante `manejarSalidaSala` con soporte opcional de `callback`.
- **Resultado del Re-Test:** Validado en `socket-rooms.test.ts` (6/6 aprobadas), `telemetria.test.ts` (6/6 aprobadas) y conexión WebSocket/Engine.IO en vivo sobre puerto `3099` (`SUPERVISOR` admitido en `"mapa"` con `{ ok: true }`; `CALL_CENTER` rechazado con `{ ok: false }`).

### `BUG-H49-API-04` — Validación GeoJSON de límites sin cotas geográficas WGS84 en el importador de delegaciones

- **Severidad:** Media
- **Módulo / Archivos afectados:** `src/modules/geolocalizacion/delegacion-limites.importer.ts` (`PuntoWgs84Schema`, `GeoJsonLimitesFeatureCollectionSchema`), `src/modules/geolocalizacion/__tests__/delegacion-limites.importer.test.ts`.
- **Descripción y causa raíz:** El esquema de validación del importador aceptaba cualquier par de números finitos (`z.number().finite()`), permitiendo longitudes fuera de `[-180, 180]` o latitudes fuera de `[-90, 90]` que superaban `ST_IsValid` en evaluación planar de PostGIS antes de fallar o deformar la cartografía SRID 4326.
- **Solución aplicada:** Creación del esquema `PuntoWgs84Schema` con cotas estrictas `lng` en `[-180, 180]` y `lat` en `[-90, 90]` aplicado a los anillos `Polygon` y `MultiPolygon` de `GeoJsonLimitesFeatureCollectionSchema`.
- **Resultado del Re-Test:** Validado en `delegacion-limites.importer.test.ts` (5/5 aprobadas), confirmando el rechazo antes de abrir transacción en PostgreSQL.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `CP-H49-API-01` | Migración 075: registro y reversión de permiso `geolocalizacion:mapa:leer` | Base de Datos / RBAC | Integración | Crítica | PostgreSQL con tablas `rol`, `permiso`, `rol_permiso` | Migración `075_permiso_geolocalizacion_mapa_leer.ts` (`up` / `down` / `up`) | Registra `geolocalizacion:mapa:leer` para `ADMIN`, `ENCARGADO` y `SUPERVISOR`; `down()` revierte idempotente | Ejecutada `up` / `down` / `up` sin errores; 2/2 tests unitarios en verde | Aprobado | 2026-12-06 14:12 | 2026-12-06 15:36 | `feat(seguridad): registrar permiso geolocalizacion:mapa:leer para SUPERVISOR, ENCARGADO y ADMIN (HU-49)` |
| `CP-H49-API-02` | Migración 076: columna geométrica `delegacion.limite` con GIST y `ST_IsValid` | Base de Datos / Espacial | Integración | Alta | PostGIS activo en BD y tabla `delegacion` | Migración `076_delegacion_limite_geometrico.ts` (`MultiPolygon`, SRID `4326`) | Crea columna nullable `limite`, índice GIST y check `ST_IsValid`; reversible en `down()` | Aplicada y revertida limpiamente en PostgreSQL + PostGIS; 2/2 tests en verde | Aprobado | 2026-12-06 14:13 | 2026-12-06 15:36 | `feat(geolocalizacion): agregar columna limite geometrica a delegacion (HU-49)` |
| `CP-H49-API-03` | Migración 077: última ubicación persistida en `cuadrilla` | Base de Datos / Espacial | Integración | Alta | PostGIS activo y tabla `cuadrilla` | Migración `077_cuadrilla_ultima_ubicacion.ts` (`latitud`, `longitud`, `ubicacion`, `ultima_actualizacion_ubicacion`) | Columnas espaciotemporales e índice GIST creados; reversión limpia en `down()` | Aplicada y revertida sin errores sobre PostgreSQL; 2/2 tests en verde | Aprobado | 2026-12-06 14:14 | 2026-12-06 15:36 | `feat(recursos-y-personal): agregar ultima ubicacion persistida a cuadrilla (HU-49)` |
| `CP-H49-API-04` | Importador GeoJSON de límites de delegaciones y rechazo de coordenadas WGS84 fuera de rango | Funcional / Seguridad | Unitaria | Media | Módulo importador cargado; caché Redis inicializada | GeoJSON con códigos inválidos, CRS != `4326`, duplicados, `ST_IsValid=false` y coordenada `[-181, -39.8]` | Rechazar geometrías inválidas, hacer rollback si `ST_IsValid=false` y rechazar coordenadas fuera de `[-180,180] x [-90,90]` | Inicialmente aceptaba `lng < -180` (`BUG-H49-API-04`); tras `PuntoWgs84Schema`, rechaza correctamente (5/5) | Aprobado | 2026-12-06 14:22 | 2026-12-06 15:35 | `fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)` |
| `CP-H49-API-05` | Bloqueo del seed local aproximado de límites en ambiente de producción | Seguridad | Unitaria | Media | Variable `NODE_ENV=production` | `npm run seed:limites-dev` simulado con `NODE_ENV=production` | Lanzar excepción bloqueando sobrescritura de polígonos oficiales en producción | Bloqueo verificado en `delegacion-limites.importer.test.ts` y carga dev validada con 4 delegaciones | Aprobado | 2026-12-06 14:23 | 2026-12-06 15:35 | `chore(seed): agregar limites aproximados de delegaciones solo para desarrollo local (HU-49)` |
| `CP-H49-API-06` | Validación estricta de parámetros `bbox` WGS84, `delegacionId` y `meta.truncado` | Funcional / Contrato | Unitaria | Alta | Esquemas Zod cartográficos compilados | `bbox=-73.44,-39.89,-73.14,-39.77` válido vs invertido/malformado; `total=2001` | Aceptar `bbox` válido, rechazar malformados/invertidos y reportar `meta.truncado=true` con tope 2000 | 4/4 pruebas aprobadas en `mapa.schema.test.ts` | Aprobado | 2026-12-06 14:25 | 2026-12-06 15:36 | `feat(incidentes): exponer capa cartografica GET /api/incidentes/mapa (HU-49)` |
| `CP-H49-API-07` | Consulta SQL, normalización de estados activos y ausencia de PII en `GET /api/incidentes/mapa` | Seguridad / Privacidad | Unitaria / Integración | Crítica | JWT con rol `SUPERVISOR`; datos de incidentes y avisos | `GET /api/incidentes/mapa` con fila legado `'En Atención'` y filtro GIST `bbox` | Retornar `EN_ATENCION`, aplicar `ST_MakeEnvelope` y omitir por completo PII de informante | 3/3 en `incidente-mapa.test.ts` + 5/5 en `incidentes/mapa/route.test.ts` | Aprobado | 2026-12-06 14:26 | 2026-12-06 15:36 | `feat(incidentes): exponer capa cartografica GET /api/incidentes/mapa (HU-49)` |
| `CP-H49-API-08` | Control RBAC en `GET /api/incidentes/mapa` (`401`, `403`, `400`, `200`) | Seguridad / RBAC | E2E API | Crítica | Servidor levantado con PostgreSQL/PostGIS; usuarios semilla | Sin header; Bearer `$CC_TOKEN`; `bbox=invalido`; Bearer `$SUP_TOKEN` | `401` anónimo, `403` `CALL_CENTER`, `400` `bbox` inválido, `200` `SUPERVISOR` (con y sin `bbox`) | HTTP `401`, `403`, `400`, `200` (`total: 34` sin filtro y `total: 29` con `bbox`) verificados en vivo | Aprobado | 2026-12-06 14:28 | 2026-12-06 15:35 | `feat(incidentes): exponer capa cartografica GET /api/incidentes/mapa (HU-49)` |
| `CP-H49-API-09` | Capa de puntos críticos `GET /api/puntos-criticos/mapa` con prioridades y conteo preventivo | Funcional / RBAC | Integración / E2E | Alta | Puntos críticos activos en tabla `prevencion`; JWT `SUPERVISOR` | `GET /api/puntos-criticos/mapa` + `Authorization: Bearer $SUP_TOKEN` | `200 OK` filtrando `activo=true AND eliminado_en IS NULL` y campo `misionesPreventivasActivas` | 8/8 tests (`punto-critico-mapa` + `route.test.ts`) + `200 OK` en vivo con 7 puntos críticos | Aprobado | 2026-12-06 14:30 | 2026-12-06 15:35 | `feat(eventos-atp): exponer capa GET /api/puntos-criticos/mapa (HU-49)` |
| `CP-H49-API-10` | Capa logística `GET /api/recursos/mapa`: exclusión de stock agotado y vehículos en patrullas activas | Funcional / ICS | Integración / E2E | Crítica | Inventario mixto, patrullas `EN_VERIFICACION` con `vehiculo_id`, cuadrillas activas | `GET /api/recursos/mapa` con Bearer `$SUP_TOKEN` | Excluir `ASIGNADO`, `NO_DISPONIBLE`, stock en 0, `cuadrilla_recurso` y `patrulla_verificadora.vehiculo_id`; recalcular disponibilidad | Inicialmente incluía camionetas de `PV-SUR-01`/`PV-COSTA-01` (`BUG-H49-API-01`); tras fix retorna solo 1 recurso disponible (`BAJO_STOCK`) | Aprobado | 2026-12-06 14:18 | 2026-12-06 15:35 | `fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)` |
| `CP-H49-API-11` | Capa de límites comunales `GET /api/delegaciones/limites`, fallback `geometry: null` y caché Redis | Funcional / Rendimiento | Integración / E2E | Alta | Polígonos cargados en `delegacion.limite`; Redis activo | `GET /api/delegaciones/limites` con Bearer `$SUP_TOKEN` | `200 OK` con `ST_AsGeoJSON(ST_SimplifyPreserveTopology(...))`, caché Redis TTL 3600s y `null` sin polígono | 8/8 tests + `200 OK` en vivo con 4 delegaciones (`DEL_NORTE`, `DEL_SUR`, `DEL_COSTA`, `DEL_CALLE_CALLE`) | Aprobado | 2026-12-06 14:32 | 2026-12-06 15:35 | `feat(geolocalizacion): exponer GET /api/delegaciones/limites y ultima posicion en posiciones (HU-49)` |
| `CP-H49-API-12` | Fusión de telemetría viva Redis y última posición persistida en BD (`GET /api/geolocalizacion/posiciones`) | Funcional / Concurrencia | Integración / E2E | Alta | Patrullas y cuadrillas en BD y caché Redis | Query `incluirUltimaPersistida=true` y `delegacionId=30000000-0000-4000-8000-000000000002` | `senalActiva: true` para Redis vivo, `senalActiva: false` para BD y filtrado efectivo por `delegacionId` | 9/9 en `telemetria.service.test.ts` + `200 OK` en vivo (3 unidades activas y 1 en `DEL_SUR`) | Aprobado | 2026-12-06 14:34 | 2026-12-06 15:35 | `fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)` |
| `CP-H49-API-13` | Cálculo real de `meta.total`/`meta.truncado`, validación de coordenadas no vacías y `delegacionId` en caché Redis | Funcional / Contrato | Unitaria / Integración | Media | Simulación de > 2000 unidades y coordenadas persistidas inválidas | `listarPosicionesMapaService` con límite 2000, `lat=""` y `delegacionId` activo | Reportar `meta.total` real previo al corte (`truncado: true`), omitir `""` y filtrar caché Redis por `delegacionId` | Inicialmente `meta.truncado` devolvía `false` (`BUG-H49-API-02`); tras fix 7/7 en `posiciones/route.test.ts` | Aprobado | 2026-12-06 14:20 | 2026-12-06 15:36 | `fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)` |
| `CP-H49-API-14` | Control de frecuencia de persistencia GPS (`60s` vía Redis `SET NX EX`) y tolerancia a fallos BD | Rendimiento / Resiliencia | Unitaria | Alta | Mock Redis / falla simulada de PostgreSQL | Tramas sucesivas dentro de 60s y error en `persistirUltimaPosicionUnidadRepo` | Persistir máx. 1 vez cada 60s y no interrumpir emisión Socket.io si falla BD | 6/6 en `telemetria-cache.service.test.ts` + 3/3 en `telemetria.repository.test.ts` + 9/9 en `telemetria.service.test.ts` | Aprobado | 2026-12-06 14:35 | 2026-12-06 15:36 | `feat(geolocalizacion): persistir ultima posicion de telemetria con limite de frecuencia (HU-49)` |
| `CP-H49-API-15` | Acceso simultáneo del rol `SUPERVISOR` a las 5 capas cartográficas | Seguridad / RBAC | Integración | Crítica | Usuario `SUPERVISOR` autenticado | JWT `SUPERVISOR` en los 5 endpoints `GET` de capas cartográficas | `200 OK` en los 5 endpoints de consulta cartográfica | Test `debe permitir al SUPERVISOR consultar las 5 capas cartográficas (200 OK)` aprobado | Aprobado | 2026-12-06 14:36 | 2026-12-06 15:36 | `feat(seguridad): registrar permiso geolocalizacion:mapa:leer para SUPERVISOR, ENCARGADO y ADMIN (HU-49)` |
| `CP-H49-API-16` | Bloqueo estricto de solo lectura para `SUPERVISOR` frente a 9 acciones tácticas/mutaciones | Seguridad / RBAC | Integración / E2E | Crítica | JWT `SUPERVISOR` sin permisos de escritura | `POST /api/misiones`, `aceptar`, `rechazar`, `cerrar`, `PUT/DELETE` de `puntos-criticos` y `recursos`, `asignar` recuperación | `403 Forbidden` en los 9 endpoints de mutación/despacho | 2/2 en `supervisor-mapa-readonly.test.ts` + `403 Forbidden` verificado en vivo en `POST /api/misiones` y `DELETE /api/puntos-criticos/{id}` | Aprobado | 2026-12-06 14:37 | 2026-12-06 15:35 | `feat(seguridad): registrar permiso geolocalizacion:mapa:leer para SUPERVISOR, ENCARGADO y ADMIN (HU-49)` |
| `CP-H49-API-17` | Control RBAC Socket.io para ingreso y reingreso a sala `'mapa'` tras revocación de permisos | Seguridad / Tiempo Real | Integración | Crítica | Servidor Socket.io activo con middleware JWT y `verificarPermiso` | WebSocket `join("mapa")` anónimo, con `CALL_CENTER`, con `SUPERVISOR` y `leave` + re-`join("mapa")` tras revocar permiso | Bloquear anónimo y sin permiso; admitir `SUPERVISOR`; revalidar RBAC en re-`join` y responder ack en `leave` | Inicialmente no revalidaba tras `leave` y `emitConAck("leave")` expiraba (`BUG-H49-API-03`); tras fix aprobado (6/6 + vivo) | Aprobado | 2026-12-06 14:24 | 2026-12-06 15:35 | `fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)` |
| `CP-H49-API-18` | Emisión Socket.io en vivo hacia sala `'mapa'` en creación/verificación de incidentes y puntos críticos | Tiempo Real / Funcional | Unitaria | Alta | Servidor Socket.io / Redis Pub/Sub simulado | `notificarIncidenteCreado`, `emitirAvisoVerificado`, `emitirPuntoCritico*`, `emitirRecursoEliminado` | Emitir eventos hacia `'mapa'` tanto en memoria como en Redis Pub/Sub manteniendo aislamiento en `emitirRecursoActualizado` | Inicialmente omitía `'mapa'` en `notificarIncidenteCreado` y `emitirAvisoVerificado` (`BUG-H49-API-03`); tras fix 6/6 en `socket-rooms.test.ts` | Aprobado | 2026-12-06 14:24 | 2026-12-06 15:35 | `fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)` |
| `CP-H49-API-19` | Contrato OpenAPI 3.0 (`v0.14.0`) y presencia de los 5 endpoints de mapa y límites | Contrato / API | Integración / E2E | Alta | Generador `zod-to-openapi` y servidor activo | `GET /openapi.json` en Vitest y cURL vivo | Versión `0.14.0` e inclusión de `/api/incidentes/mapa`, `/api/puntos-criticos/mapa`, `/api/recursos/mapa`, `/api/delegaciones/limites` y `/api/geolocalizacion/posiciones` | `openapi.json/__tests__/route.test.ts` aprobado + JSON vivo `version: "0.14.0"` con las 5 rutas verificado | Aprobado | 2026-12-06 14:38 | 2026-12-06 15:36 | `feat(openapi): registrar esquemas de capas cartograficas (HU-49)` |
| `CP-H49-API-20` | Suite completa de regresión del repositorio (`npm test -- --reporter=dot`) | Regresión | Completa | Crítica | Código con todos los fixes integrados | Ejecución completa de 135 archivos de prueba Vitest | 0 archivos fallidos, 0 pruebas fallidas, 0 pruebas omitidas | 135 archivos aprobados, 1.278 pruebas aprobadas (0 fallos) | Aprobado | 2026-12-06 14:10 | 2026-12-06 15:34 | `fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)` |
| `CP-H49-API-21` | Chequeo de tipos TypeScript (`tsc --noEmit`) y análisis estático ESLint (`npm run lint`) | Calidad Estática | Estática | Alta | `.next/types` regenerado con `npx next typegen` | `npx next typegen && npx tsc --noEmit && npm run lint` | 0 errores de tipado y 0 errores de linter | 0 errores en `npx tsc --noEmit` y 0 errores en `npm run lint` | Aprobado | 2026-12-06 14:10 | 2026-12-06 15:34 | `fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)` |
| `CP-H49-API-22` | Build de producción Next.js (`npm run build`) | Despliegue / Build | Sistema | Crítica | Variables de entorno y código fuente compilable | `npm run build` | Compilación Turbopack + TypeScript sin errores exponiendo todas las rutas API HU-49 | Compilación exitosa (`✓ Compiled successfully`, `✓ Finished TypeScript`) | Aprobado | 2026-12-06 14:40 | 2026-12-06 15:34 | `fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)` |

---

## 4. Bloque TSV Consolidado

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
CP-H49-API-01	Migración 075: registro y reversión de permiso geolocalizacion:mapa:leer	Base de Datos / RBAC	Integración	Crítica	PostgreSQL con tablas rol, permiso y rol_permiso	Migración 075_permiso_geolocalizacion_mapa_leer.ts (up / down / up)	Registra geolocalizacion:mapa:leer para ADMIN, ENCARGADO y SUPERVISOR; down() revierte idempotente	Ejecutada up / down / up sin errores; 2/2 tests unitarios en verde	Aprobado	2026-12-06 14:12	2026-12-06 15:36	feat(seguridad): registrar permiso geolocalizacion:mapa:leer para SUPERVISOR, ENCARGADO y ADMIN (HU-49)
CP-H49-API-02	Migración 076: columna geométrica delegacion.limite con GIST y ST_IsValid	Base de Datos / Espacial	Integración	Alta	PostGIS activo en BD y tabla delegacion	Migración 076_delegacion_limite_geometrico.ts (MultiPolygon, SRID 4326)	Crea columna nullable limite, índice GIST y check ST_IsValid; reversible en down()	Aplicada y revertida limpiamente en PostgreSQL + PostGIS; 2/2 tests en verde	Aprobado	2026-12-06 14:13	2026-12-06 15:36	feat(geolocalizacion): agregar columna limite geometrica a delegacion (HU-49)
CP-H49-API-03	Migración 077: última ubicación persistida en cuadrilla	Base de Datos / Espacial	Integración	Alta	PostGIS activo y tabla cuadrilla	Migración 077_cuadrilla_ultima_ubicacion.ts (latitud, longitud, ubicacion, ultima_actualizacion_ubicacion)	Columnas espaciotemporales e índice GIST creados; reversión limpia en down()	Aplicada y revertida sin errores sobre PostgreSQL; 2/2 tests en verde	Aprobado	2026-12-06 14:14	2026-12-06 15:36	feat(recursos-y-personal): agregar ultima ubicacion persistida a cuadrilla (HU-49)
CP-H49-API-04	Importador GeoJSON de límites de delegaciones y rechazo de coordenadas WGS84 fuera de rango	Funcional / Seguridad	Unitaria	Media	Módulo importador cargado; caché Redis inicializada	GeoJSON con códigos inválidos, CRS != 4326, duplicados, ST_IsValid=false y coordenada [-181, -39.8]	Rechazar geometrías inválidas, hacer rollback si ST_IsValid=false y rechazar coordenadas fuera de [-180,180] x [-90,90]	Inicialmente aceptaba lng < -180 (BUG-H49-API-04); tras PuntoWgs84Schema rechaza correctamente (5/5)	Aprobado	2026-12-06 14:22	2026-12-06 15:35	fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)
CP-H49-API-05	Bloqueo del seed local aproximado de límites en ambiente de producción	Seguridad	Unitaria	Media	Variable NODE_ENV=production	npm run seed:limites-dev simulado con NODE_ENV=production	Lanzar excepción bloqueando sobrescritura de polígonos oficiales en producción	Bloqueo verificado en delegacion-limites.importer.test.ts y carga dev validada con 4 delegaciones	Aprobado	2026-12-06 14:23	2026-12-06 15:35	chore(seed): agregar limites aproximados de delegaciones solo para desarrollo local (HU-49)
CP-H49-API-06	Validación estricta de parámetros bbox WGS84, delegacionId y meta.truncado	Funcional / Contrato	Unitaria	Alta	Esquemas Zod cartográficos compilados	bbox=-73.44,-39.89,-73.14,-39.77 válido vs invertido/malformado; total=2001	Aceptar bbox válido, rechazar malformados/invertidos y reportar meta.truncado=true con tope 2000	4/4 pruebas aprobadas en mapa.schema.test.ts	Aprobado	2026-12-06 14:25	2026-12-06 15:36	feat(incidentes): exponer capa cartografica GET /api/incidentes/mapa (HU-49)
CP-H49-API-07	Consulta SQL, normalización de estados activos y ausencia de PII en GET /api/incidentes/mapa	Seguridad / Privacidad	Unitaria / Integración	Crítica	JWT con rol SUPERVISOR; datos de incidentes y avisos	GET /api/incidentes/mapa con fila legado 'En Atención' y filtro GIST bbox	Retornar EN_ATENCION, aplicar ST_MakeEnvelope y omitir por completo PII de informante	3/3 en incidente-mapa.test.ts + 5/5 en incidentes/mapa/route.test.ts	Aprobado	2026-12-06 14:26	2026-12-06 15:36	feat(incidentes): exponer capa cartografica GET /api/incidentes/mapa (HU-49)
CP-H49-API-08	Control RBAC en GET /api/incidentes/mapa (401, 403, 400, 200)	Seguridad / RBAC	E2E API	Crítica	Servidor levantado con PostgreSQL/PostGIS; usuarios semilla	Sin header; Bearer $CC_TOKEN; bbox=invalido; Bearer $SUP_TOKEN	401 anónimo, 403 CALL_CENTER, 400 bbox inválido, 200 SUPERVISOR (con y sin bbox)	HTTP 401, 403, 400 y 200 (total: 34 sin filtro y total: 29 con bbox) verificados en vivo	Aprobado	2026-12-06 14:28	2026-12-06 15:35	feat(incidentes): exponer capa cartografica GET /api/incidentes/mapa (HU-49)
CP-H49-API-09	Capa de puntos críticos GET /api/puntos-criticos/mapa con prioridades y conteo preventivo	Funcional / RBAC	Integración / E2E	Alta	Puntos críticos activos en tabla prevencion; JWT SUPERVISOR	GET /api/puntos-criticos/mapa con Authorization: Bearer $SUP_TOKEN	200 OK filtrando activo=true AND eliminado_en IS NULL y campo misionesPreventivasActivas	8/8 tests (punto-critico-mapa + route.test.ts) + 200 OK en vivo con 7 puntos críticos	Aprobado	2026-12-06 14:30	2026-12-06 15:35	feat(eventos-atp): exponer capa GET /api/puntos-criticos/mapa (HU-49)
CP-H49-API-10	Capa logística GET /api/recursos/mapa: exclusión de stock agotado y vehículos en patrullas activas	Funcional / ICS	Integración / E2E	Crítica	Inventario mixto, patrullas EN_VERIFICACION con vehiculo_id, cuadrillas activas	GET /api/recursos/mapa con Bearer $SUP_TOKEN	Excluir ASIGNADO, NO_DISPONIBLE, stock en 0, cuadrilla_recurso y patrulla_verificadora.vehiculo_id; recalcular disponibilidad	Inicialmente incluía camionetas de PV-SUR-01/PV-COSTA-01 (BUG-H49-API-01); tras fix retorna solo 1 recurso disponible (BAJO_STOCK)	Aprobado	2026-12-06 14:18	2026-12-06 15:35	fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)
CP-H49-API-11	Capa de límites comunales GET /api/delegaciones/limites, fallback geometry: null y caché Redis	Funcional / Rendimiento	Integración / E2E	Alta	Polígonos cargados en delegacion.limite; Redis activo	GET /api/delegaciones/limites con Bearer $SUP_TOKEN	200 OK con ST_AsGeoJSON(ST_SimplifyPreserveTopology(...)), caché Redis TTL 3600s y null sin polígono	8/8 tests + 200 OK en vivo con 4 delegaciones (DEL_NORTE, DEL_SUR, DEL_COSTA, DEL_CALLE_CALLE)	Aprobado	2026-12-06 14:32	2026-12-06 15:35	feat(geolocalizacion): exponer GET /api/delegaciones/limites y ultima posicion en posiciones (HU-49)
CP-H49-API-12	Fusión de telemetría viva Redis y última posición persistida en BD (GET /api/geolocalizacion/posiciones)	Funcional / Concurrencia	Integración / E2E	Alta	Patrullas y cuadrillas en BD y caché Redis	Query incluirUltimaPersistida=true y delegacionId=30000000-0000-4000-8000-000000000002	senalActiva: true para Redis vivo, senalActiva: false para BD y filtrado efectivo por delegacionId	9/9 en telemetria.service.test.ts + 200 OK en vivo (3 unidades activas y 1 en DEL_SUR)	Aprobado	2026-12-06 14:34	2026-12-06 15:35	fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)
CP-H49-API-13	Cálculo real de meta.total/meta.truncado, validación de coordenadas no vacías y delegacionId en caché Redis	Funcional / Contrato	Unitaria / Integración	Media	Simulación de > 2000 unidades y coordenadas persistidas inválidas	listarPosicionesMapaService con límite 2000, lat="" y delegacionId activo	Reportar meta.total real previo al corte (truncado: true), omitir "" y filtrar caché Redis por delegacionId	Inicialmente meta.truncado devolvía false (BUG-H49-API-02); tras fix 7/7 en posiciones/route.test.ts	Aprobado	2026-12-06 14:20	2026-12-06 15:36	fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)
CP-H49-API-14	Control de frecuencia de persistencia GPS (60s vía Redis SET NX EX) y tolerancia a fallos BD	Rendimiento / Resiliencia	Unitaria	Alta	Mock Redis / falla simulada de PostgreSQL	Tramas sucesivas dentro de 60s y error en persistirUltimaPosicionUnidadRepo	Persistir máx. 1 vez cada 60s y no interrumpir emisión Socket.io si falla BD	6/6 en telemetria-cache.service.test.ts + 3/3 en telemetria.repository.test.ts + 9/9 en telemetria.service.test.ts	Aprobado	2026-12-06 14:35	2026-12-06 15:36	feat(geolocalizacion): persistir ultima posicion de telemetria con limite de frecuencia (HU-49)
CP-H49-API-15	Acceso simultáneo del rol SUPERVISOR a las 5 capas cartográficas	Seguridad / RBAC	Integración	Crítica	Usuario SUPERVISOR autenticado	JWT SUPERVISOR en los 5 endpoints GET de capas cartográficas	200 OK en los 5 endpoints de consulta cartográfica	Test debe permitir al SUPERVISOR consultar las 5 capas cartográficas (200 OK) aprobado	Aprobado	2026-12-06 14:36	2026-12-06 15:36	feat(seguridad): registrar permiso geolocalizacion:mapa:leer para SUPERVISOR, ENCARGADO y ADMIN (HU-49)
CP-H49-API-16	Bloqueo estricto de solo lectura para SUPERVISOR frente a 9 acciones tácticas/mutaciones	Seguridad / RBAC	Integración / E2E	Crítica	JWT SUPERVISOR sin permisos de escritura	POST /api/misiones, aceptar, rechazar, cerrar, PUT/DELETE de puntos-criticos y recursos, asignar recuperación	403 Forbidden en los 9 endpoints de mutación/despacho	2/2 en supervisor-mapa-readonly.test.ts + 403 Forbidden verificado en vivo en POST /api/misiones y DELETE /api/puntos-criticos/{id}	Aprobado	2026-12-06 14:37	2026-12-06 15:35	feat(seguridad): registrar permiso geolocalizacion:mapa:leer para SUPERVISOR, ENCARGADO y ADMIN (HU-49)
CP-H49-API-17	Control RBAC Socket.io para ingreso y reingreso a sala mapa tras revocación de permisos	Seguridad / Tiempo Real	Integración	Crítica	Servidor Socket.io activo con middleware JWT y verificarPermiso	WebSocket join("mapa") anónimo, con CALL_CENTER, con SUPERVISOR y leave + re-join("mapa") tras revocar permiso	Bloquear anónimo y sin permiso; admitir SUPERVISOR; revalidar RBAC en re-join y responder ack en leave	Inicialmente no revalidaba tras leave y emitConAck("leave") expiraba (BUG-H49-API-03); tras fix aprobado (6/6 + vivo)	Aprobado	2026-12-06 14:24	2026-12-06 15:35	fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)
CP-H49-API-18	Emisión Socket.io en vivo hacia sala mapa en creación/verificación de incidentes y puntos críticos	Tiempo Real / Funcional	Unitaria	Alta	Servidor Socket.io / Redis Pub/Sub simulado	notificarIncidenteCreado, emitirAvisoVerificado, emitirPuntoCritico*, emitirRecursoEliminado	Emitir eventos hacia mapa tanto en memoria como en Redis Pub/Sub manteniendo aislamiento en emitirRecursoActualizado	Inicialmente omitía mapa en notificarIncidenteCreado y emitirAvisoVerificado (BUG-H49-API-03); tras fix 6/6 en socket-rooms.test.ts	Aprobado	2026-12-06 14:24	2026-12-06 15:35	fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)
CP-H49-API-19	Contrato OpenAPI 3.0 (v0.14.0) y presencia de los 5 endpoints de mapa y límites	Contrato / API	Integración / E2E	Alta	Generador zod-to-openapi y servidor activo	GET /openapi.json en Vitest y cURL vivo	Versión 0.14.0 e inclusión de /api/incidentes/mapa, /api/puntos-criticos/mapa, /api/recursos/mapa, /api/delegaciones/limites y /api/geolocalizacion/posiciones	openapi.json/__tests__/route.test.ts aprobado + JSON vivo version: "0.14.0" con las 5 rutas verificado	Aprobado	2026-12-06 14:38	2026-12-06 15:36	feat(openapi): registrar esquemas de capas cartograficas (HU-49)
CP-H49-API-20	Suite completa de regresión del repositorio (npm test -- --reporter=dot)	Regresión	Completa	Crítica	Código con todos los fixes integrados	Ejecución completa de 135 archivos de prueba Vitest	0 archivos fallidos, 0 pruebas fallidas, 0 pruebas omitidas	135 archivos aprobados, 1.278 pruebas aprobadas (0 fallos)	Aprobado	2026-12-06 14:10	2026-12-06 15:34	fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)
CP-H49-API-21	Chequeo de tipos TypeScript (tsc --noEmit) y análisis estático ESLint (npm run lint)	Calidad Estática	Estática	Alta	.next/types regenerado con npx next typegen	npx next typegen && npx tsc --noEmit && npm run lint	0 errores de tipado y 0 errores de linter	0 errores en npx tsc --noEmit y 0 errores en npm run lint	Aprobado	2026-12-06 14:10	2026-12-06 15:34	fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)
CP-H49-API-22	Build de producción Next.js (npm run build)	Despliegue / Build	Sistema	Crítica	Variables de entorno y código fuente compilable	npm run build	Compilación Turbopack + TypeScript sin errores exponiendo todas las rutas API HU-49	Compilación exitosa (Compiled successfully, Finished TypeScript)	Aprobado	2026-12-06 14:40	2026-12-06 15:34	fix(geolocalizacion): resolver observaciones QA de HU-49 (BUG-H49-API-01..04)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Reales

### 5.1. Comandos de Pruebas Automatizadas (Vitest, Linter, TypeScript y Build)

```bash
# 1. Regeneración de tipos de ruta Next.js, análisis estático y compilación TypeScript
rm -rf .next/types && npx next typegen && npx tsc --noEmit && npm run lint

# 2. Ejecución de las 23 suites específicas de HU-49, Geolocalización, Socket.io y OpenAPI (96 pruebas)
npx vitest run \
  src/lib/db/migrations/__tests__/075_permiso_geolocalizacion_mapa_leer.test.ts \
  src/lib/db/migrations/__tests__/076_delegacion_limite_geometrico.test.ts \
  src/lib/db/migrations/__tests__/077_cuadrilla_ultima_ubicacion.test.ts \
  src/modules/geolocalizacion/__tests__/ \
  src/modules/incidentes/__tests__/incidente-mapa.test.ts \
  src/modules/eventos-atp/__tests__/punto-critico-mapa.test.ts \
  src/modules/recursos-y-personal/__tests__/recurso-mapa.test.ts \
  src/app/api/incidentes/mapa/__tests__/route.test.ts \
  src/app/api/puntos-criticos/mapa/__tests__/route.test.ts \
  src/app/api/recursos/mapa/__tests__/route.test.ts \
  src/app/api/delegaciones/limites/__tests__/route.test.ts \
  src/app/api/geolocalizacion/ \
  src/app/openapi.json/__tests__/route.test.ts \
  src/lib/socket/__tests__/

# 3. Ejecución dirigida de casos de regresión críticos
npm test -- -t "recalculando disponibilidad efectiva \(BUG-H49-API-01\)"
npm test -- -t "BUG-H49-API-02"
npm test -- -t "BUG-H49-API-03"
npm test -- -t "HU-49: Garantía Backend de Solo Lectura"

# 4. Suite completa y build de producción Next.js
npm test -- --reporter=dot && npm run build
```

Resultados observados en la última ejecución sobre `feature/h49-mapa-solo-lectura-supervisor`:

```text
Test Files  135 passed (135)
     Tests  1278 passed (1278)

✓ Compiled successfully in 2.4s
✓ Finished TypeScript in 12.5s
✓ Generating static pages using 15 workers (34/34) in 202ms
```

### 5.2. Pruebas en Vivo HTTP / cURL contra PostgreSQL + PostGIS + Redis

Precondición: servicios PostgreSQL/PostGIS (`5001`) y Redis (`6001`) activos, migraciones aplicadas (`npm run db:migrate`), polígonos locales cargados (`npm run seed:limites-dev`) y servidor compilado levantado (`PORT=3099 NODE_ENV=production npx tsx src/server.ts`).

```bash
BASE="http://127.0.0.1:3099"

# Autenticación Supervisor y Call Center
SUP_TOKEN=$(curl -s -X POST "$BASE/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.data.token)")

CC_TOKEN=$(curl -s -X POST "$BASE/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.data.token)")

# 1. Control RBAC negativo y validación de parámetros en incidentes/mapa
curl -s -i "$BASE/api/incidentes/mapa"
curl -s -i -H "Authorization: Bearer $CC_TOKEN" "$BASE/api/incidentes/mapa"
curl -s -i -H "Authorization: Bearer $SUP_TOKEN" "$BASE/api/incidentes/mapa?bbox=invalido"

# 2. Consulta de las 5 capas cartográficas con token SUPERVISOR
curl -s -i -H "Authorization: Bearer $SUP_TOKEN" "$BASE/api/incidentes/mapa"
curl -s -i -H "Authorization: Bearer $SUP_TOKEN" "$BASE/api/puntos-criticos/mapa"
curl -s -i -H "Authorization: Bearer $SUP_TOKEN" "$BASE/api/recursos/mapa"
curl -s -i -H "Authorization: Bearer $SUP_TOKEN" "$BASE/api/geolocalizacion/posiciones?incluirUltimaPersistida=true"
curl -s -i -H "Authorization: Bearer $SUP_TOKEN" "$BASE/api/delegaciones/limites"

# 3. Verificación negativa Read-Only con SUPERVISOR
curl -s -i -X POST "$BASE/api/misiones" \
  -H "Authorization: Bearer $SUP_TOKEN" \
  -H "Content-Type: application/json" -d '{}'
curl -s -i -X DELETE "$BASE/api/puntos-criticos/40000000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer $SUP_TOKEN"
```

Evidencias HTTP/JSON reales capturadas en la ejecución en vivo (`127.0.0.1:3099`):

1. **Login `SUPERVISOR` (`200 OK`):**
```json
{"id":"00000000-0000-4000-8000-000000000010","rut":"44444444-4","nombre":"Supervisor Estratégico","email":"supervisor@valdivia.cl","rolCodigo":"SUPERVISOR","permisos":["recursos:leer","misiones:leer","recuperacion:leer","prevencion:eventos:leer","geolocalizacion:mapa:leer","incidentes:leer"]}
```

2. **Sin token (`401 Unauthorized`):**
```text
HTTP/1.1 401 Unauthorized
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```

3. **Rol `CALL_CENTER` sin permiso cartográfico (`403 Forbidden`):**
```text
HTTP/1.1 403 Forbidden
{"message":"No cuenta con ninguno de los permisos requeridos: geolocalizacion:mapa:leer, incidentes:kanban"}
```

4. **Parámetro `bbox` inválido (`400 Bad Request`):**
```text
HTTP/1.1 400 Bad Request
{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"bbox","mensaje":"El parámetro bbox debe tener formato 'minLng,minLat,maxLng,maxLat' con coordenadas WGS84 válidas (min < max)."}]}
```

5. **Capa 1 — `GET /api/incidentes/mapa` (`200 OK`, 34 incidentes activos sin PII y 29 dentro de `bbox=-73.26,-39.84,-73.21,-39.80`):**
```json
{"message":"Capa de incidentes activos obtenida exitosamente.","data":[{"id":"a3800000-0000-4000-8000-000000000002","codigo":"INC-H38-QA-002","folio":"FOL-H38-0002","tipoIncidenteNombre":"Inundación","tipoAfectacion":"Inundación","descripcion":"Filtración severa en dormitorio principal con riesgo eléctrico activo. Adulto mayor electrodependiente en el hogar.","direccion":"Calle Balmaceda 1245, Sector Collico, Valdivia","latitud":-39.8174,"longitud":-73.2145,"estado":"VERIFICANDO","prioridad":"CRITICA","requiereAsistenciaSocial":true,"delegacion":{"id":"30000000-0000-4000-8000-000000000002","codigo":"DEL_SUR","nombre":"Delegación Municipal Sur"},"misionActiva":{"id":"f3800000-0000-4000-8000-000000000002","codigo":"MIS-H38-0002","tipoMision":"VERIFICACION","estado":"EN_CURSO"}}],"meta":{"total":34,"devueltos":34,"limite":2000,"truncado":false}}
```

6. **Capa 2 — `GET /api/puntos-criticos/mapa` (`200 OK`, 7 puntos críticos activos):**
```json
{"message":"Capa de puntos críticos activos obtenida exitosamente.","data":[{"id":"40000000-0000-4000-8000-000000000003","codigo":"PC-NIE-03","nombre":"Camino a Niebla - Curva Los Pelúes","tipoRiesgo":"Remoción en masa y deslizamiento de ladera","prioridad":"CRITICA","latitud":-39.851,"longitud":-73.385,"delegacion":{"id":"30000000-0000-4000-8000-000000000003","codigo":"DEL_COSTA","nombre":"Delegación Municipal Costa"},"misionesPreventivasActivas":1}],"meta":{"total":7,"devueltos":7,"limite":2000,"truncado":false}}
```

7. **Capa 3 — `GET /api/recursos/mapa` (`200 OK`, verificación `BUG-H49-API-01` con exclusión de camionetas en patrulla `PV-SUR-01` / `PV-COSTA-01` y recálculo de estado):**
```json
{"message":"Capa de recursos individuales obtenida exitosamente.","data":[{"id":"461677be-1987-491f-9831-d1b1523454f2","nombre":"Motobomba de achique 3'' Honda","esIndividual":true,"estado":"BAJO_STOCK","descripcion":"Insumo logístico de emergencia: Motobomba de achique 3'' Honda","detalles":{},"latitud":-39.8142,"longitud":-73.2459,"delegacion":null,"actualizadoEn":"2026-11-25T22:13:24.839Z"}],"meta":{"total":1,"devueltos":1,"limite":2000,"truncado":false}}
```

8. **Capa 4 — `GET /api/geolocalizacion/posiciones?incluirUltimaPersistida=true` (`200 OK`, 3 patrullas activas; filtrado por `delegacionId=30000000-0000-4000-8000-000000000002` retorna 1 unidad `PV-SUR-01`):**
```json
{"message":"Posiciones activas obtenidas exitosamente.","data":[{"unidadId":"d157d6dd-75fd-4c8b-8b1f-0d30400696c0","tipoUnidad":"PATRULLA","lat":-39.8142,"lng":-73.2459,"senalActiva":false,"codigo":"PV-NORTE-100","nombre":"Patrulla verificadora alen","estado":"EN_VERIFICACION","misionActiva":{"codigo":"MIS-2026-0101","tipoMision":"RECUPERACION","estado":"EN_CURSO"}},{"unidadId":"f1000000-0000-4000-8000-000000000001","tipoUnidad":"PATRULLA","lat":-39.86523,"lng":-73.39841,"senalActiva":false,"codigo":"PV-COSTA-01","estado":"EN_VERIFICACION"},{"unidadId":"f1000000-0000-4000-8000-000000000002","tipoUnidad":"PATRULLA","lat":-39.82512,"lng":-73.23849,"senalActiva":false,"codigo":"PV-SUR-01","estado":"EN_VERIFICACION"}],"meta":{"total":3,"devueltos":3,"limite":2000,"truncado":false}}
```

9. **Capa 5 — `GET /api/delegaciones/limites` (`200 OK`, 4 polígonos GeoJSON de delegaciones municipales):**
```json
{"message":"Límites de delegaciones municipales obtenidos exitosamente.","data":[{"id":"30000000-0000-4000-8000-000000000004","codigo":"DEL_CALLE_CALLE","nombre":"Delegación Municipal Calle Calle","geometry":{"type":"Polygon","coordinates":[[[-73.3,-39.835],[-73.14,-39.835],[-73.14,-39.81],[-73.3,-39.81],[-73.3,-39.835]]]}},{"id":"30000000-0000-4000-8000-000000000003","codigo":"DEL_COSTA","nombre":"Delegación Municipal Costa"},{"id":"30000000-0000-4000-8000-000000000001","codigo":"DEL_NORTE","nombre":"Delegación Municipal Norte"},{"id":"30000000-0000-4000-8000-000000000002","codigo":"DEL_SUR","nombre":"Delegación Municipal Sur"}],"meta":{"total":4,"devueltos":4,"limite":2000,"truncado":false}}
```

10. **Bloqueos negativos Read-Only con JWT `SUPERVISOR` (`403 Forbidden`):**
```text
HTTP/1.1 403 Forbidden
{"message":"Acceso denegado. Se requiere el perfil de Administrador o el permiso 'misiones:asignar' para despachar misiones operativas."}

HTTP/1.1 403 Forbidden
{"message":"Acceso denegado. Se requiere el perfil de Administrador o permisos de gestión de roles para acceder."}
```

11. **Handshake Socket.io y suscripción a sala `'mapa'` en vivo (`ws://127.0.0.1:3099/socket.io/`):**
```text
wsSup join mapa: {"ok":true}
wsCc join mapa: {"ok":false,"error":"Acceso denegado a la sala 'mapa': se requiere el permiso 'geolocalizacion:mapa:leer'."}
```

12. **Contrato OpenAPI (`GET /openapi.json`):**
```json
{"version":"0.14.0","mapaPaths":["/api/geolocalizacion/posiciones","/api/incidentes/mapa","/api/puntos-criticos/mapa","/api/recursos/mapa","/api/delegaciones/limites"]}
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (HU-49)

| Criterio de Aceptación (CA) | Responsabilidad de `sgrai-api` vs `sgrai-web` | Evidencia / Verificación en `sgrai-api` | Estado |
|---|---|---|---|
| **CA-1:** Proveer vista de mapa interactivo Leaflet en `/gestion/supervisor/mapa` | Interfaz y enrutamiento Leaflet corresponden a `sgrai-web`; `sgrai-api` expone los feeds HTTP/OpenAPI tipados y eventos en tiempo real que alimentan la vista | `CP-H49-API-08`, `CP-H49-API-09`, `CP-H49-API-10`, `CP-H49-API-11`, `CP-H49-API-12`, `CP-H49-API-19` | Cumplido (Backend) |
| **CA-2:** Reutilizar infraestructura cartográfica de H19 en modo estricto de solo lectura (`readOnly={true}`), bloqueando toda acción de asignación, despacho o modificación | El prop `readOnly={true}` en `MapaCentroMando` corresponde a `sgrai-web`; `sgrai-api` garantiza el bloqueo RBAC en el servidor frente a cualquier mutación intentada con JWT `SUPERVISOR` | `CP-H49-API-15`, `CP-H49-API-16` (`403 Forbidden` en los 9 endpoints de despacho/mutación) | Cumplido (Backend) |
| **CA-3:** Desplegar 5 capas conmutables: (1) Incidentes activos, (2) Puntos críticos (`prevencion`), (3) Recursos/vehículos individuales (`recurso`), (4) Despliegue de patrullas/cuadrillas y (5) Límites de las 4 delegaciones | `sgrai-api` entrega las 5 capas normalizadas, con filtro espacial `bbox` GIST, caché Redis en límites/telemetría, exclusión de stock agotado/patrullas y eventos Socket.io hacia sala `'mapa'` | `CP-H49-API-07` a `CP-H49-API-14`, `CP-H49-API-18` (`BUG-H49-API-01..04` resueltos) | Cumplido (Backend) |
| **CA-4:** Al hacer clic en un marcador, mostrar popup informativo con ficha técnica resumida y estado actual sin botones tácticos | Renderizado del popup y CSS Modules corresponden a `sgrai-web`; `sgrai-api` provee `codigo`, `nombre`/`tipoAfectacion`, `descripcion`, `prioridad`, `estado` recalculado, `delegacion`, `misionActiva`, `senalActiva` y omite por completo PII de informantes | `CP-H49-API-07`, `CP-H49-API-09`, `CP-H49-API-10`, `CP-H49-API-12` | Cumplido (Backend) |
| **CA-5:** Iconografía exclusiva de `lucide-react` con paleta municipal, prohibiendo emojis | Responsabilidad íntegra de presentación UI en `sgrai-web`; `sgrai-api` únicamente devuelve identificadores y metadatos estructurados en OpenAPI `0.14.0` | Verificación de contrato en `CP-H49-API-19` (`src/lib/openapi/index.ts`) | N/A en API (`sgrai-web`) |
| **CA-6:** Controles de zoom, centrado en Valdivia y selector de capas conmutables | Controles visuales Leaflet corresponden a `sgrai-web`; `sgrai-api` soporta consultas parciales por `bbox` WGS84, `delegacionId`, `estado` y `prioridad` para filtros independientes por capa | `CP-H49-API-06`, `CP-H49-API-08`, `CP-H49-API-11`, `CP-H49-API-12` | Cumplido (Backend) |
| **CA-7:** Requerir asignación formal de permisos de visualización cartográfica al rol `SUPERVISOR` | `sgrai-api` registra `geolocalizacion:mapa:leer` en migración `075`, lo asigna a `SUPERVISOR`, `ENCARGADO` y `ADMIN`, y lo exige tanto en los 5 Route Handlers HTTP como en `join('mapa')` vía Socket.io | `CP-H49-API-01`, `CP-H49-API-08`, `CP-H49-API-15`, `CP-H49-API-17` | Cumplido (Backend) |

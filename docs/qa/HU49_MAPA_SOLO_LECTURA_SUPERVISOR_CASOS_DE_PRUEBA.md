# Casos de Prueba y Verificación Técnica — HU-49: Vista Cartográfica de Solo Lectura para Supervisor (`sgrai-api`)

> **Alcance del documento:** Pruebas unitarias, de integración RBAC, contratos OpenAPI, migraciones Kysely y smoke test en PostgreSQL + PostGIS + Redis ejecutados sobre el repositorio **`sgrai-api`** (`v0.14.0`, rama `feature/h49-mapa-solo-lectura-supervisor`).  
> **Nota de aislamiento:** La interfaz Leaflet, el modo `readOnly` visual del componente de mapa, los popups con CSS Modules y las pruebas de Testing Library residen en **`sgrai-web`**.

---

## 1. Resumen de Resultados Observados

| Verificación | Resultado |
|---|---|
| **Suite completa Vitest (`npm test`)** | **135 archivos, 1.277 pruebas aprobadas (0 fallos)** |
| **Suites específicas de HU-49, Geolocalización, Socket.io y OpenAPI** | **23 archivos, 95 pruebas aprobadas (0 fallos)** |
| **Chequeo de tipos TypeScript (`npx tsc --noEmit`)** | **0 errores** |
| **Análisis estático ESLint (`npm run lint`)** | **0 errores** |
| **Build de producción Next.js (`npm run build`)** | **Compilación exitosa** (incluye `/api/incidentes/mapa`, `/api/puntos-criticos/mapa`, `/api/recursos/mapa`, `/api/delegaciones/limites` y `/api/geolocalizacion/posiciones`) |
| **Migraciones `075`–`077` (`up` / `down` / `up`) sobre PostgreSQL** | **Ejecutadas y revertidas sin errores** |
| **Smoke test en PostgreSQL + PostGIS + Redis** | **Validado** (34 incidentes activos, 7 puntos críticos, 8 recursos individuales filtrados, 4 límites en desarrollo, 3 patrullas en terreno con `senalActiva: false`) |

---

## 2. Matriz de Casos de Prueba Automatizados (Backend)

| ID | Suite / Archivo | Caso Verificado | Resultado Esperado | Estado |
|---|---|---|---|---|
| `TC-H49-01` | `075_permiso_geolocalizacion_mapa_leer.test.ts` | Registro idempotente de `geolocalizacion:mapa:leer` para `ADMIN`, `ENCARGADO` y `SUPERVISOR` + reversión en `down()` | SQL válido y reversible | Aprobado |
| `TC-H49-02` | `076_delegacion_limite_geometrico.test.ts` | Columna nullable `delegacion.limite geometry(MultiPolygon, 4326)`, índice GIST y `CHECK ST_IsValid` + `down()` | SQL válido y reversible | Aprobado |
| `TC-H49-03` | `077_cuadrilla_ultima_ubicacion.test.ts` | Columnas `latitud`, `longitud`, `ubicacion` (`Point 4326`) y `ultima_actualizacion_ubicacion` en `cuadrilla` + `down()` | SQL válido y reversible | Aprobado |
| `TC-H49-04` | `delegacion-limites.importer.test.ts` | Validación GeoJSON `FeatureCollection` (rechazo de códigos desconocidos, geometría `Point`, CRS != 4326 y duplicados) | Rechaza entradas inválidas | Aprobado |
| `TC-H49-05` | `delegacion-limites.importer.test.ts` | Rollback transaccional si PostGIS reporta `ST_IsValid = false`, commit e invalidación de caché Redis, y bloqueo en `NODE_ENV=production` del seed local | Transacción segura e idempotente | Aprobado |
| `TC-H49-06` | `telemetria-cache.service.test.ts` | Control de frecuencia `adquirirTurnoPersistenciaBD` (TTL 60s) con `Redis SET EX 60 NX` y fallback en memoria | Máximo 1 escritura cada 60s | Aprobado |
| `TC-H49-07` | `telemetria.service.test.ts` / `telemetria.repository.test.ts` | Persistencia en `patrulla_verificadora` / `cuadrilla` con monotonicidad temporal y tolerancia a fallos de PostgreSQL sin interrumpir Socket.io | Retransmisión en vivo intacta | Aprobado |
| `TC-H49-08` | `mapa.schema.test.ts` | Validación estricta de `bbox` WGS84, UUID `delegacionId`, `meta.truncado` al superar `2000` y filtro `estaDentroDeBbox` | Rechaza `bbox` invertidos o fuera de rango | Aprobado |
| `TC-H49-09` | `incidente-mapa.test.ts` / `incidentes/mapa/__tests__/route.test.ts` | Estados activos normalizados (`"En Atención"` → `"EN_ATENCION"`), uso de `ST_MakeEnvelope` GIST, ausencia total de PII de informante y RBAC `401/403/400/200/500` | `200 OK` sin PII para Supervisor | Aprobado |
| `TC-H49-10` | `punto-critico-mapa.test.ts` / `puntos-criticos/mapa/__tests__/route.test.ts` | Filtro `activo = true AND eliminado_en IS NULL`, conteo de misiones preventivas activas y RBAC `401/403/400/200/500` | `200 OK` con prioridad y misiones | Aprobado |
| `TC-H49-11` | `recurso-mapa.test.ts` / `recursos/mapa/__tests__/route.test.ts` | Filtro `es_individual = true`, exclusión de `NO_DISPONIBLE`, `ASIGNADO` y `cuadrilla_recurso` activa; RBAC `401/403/400/200/500` | Omite recursos en bodega asignada | Aprobado |
| `TC-H49-12` | `delegacion-limites.test.ts` / `delegaciones/limites/__tests__/route.test.ts` | Serialización `ST_AsGeoJSON(ST_SimplifyPreserveTopology(...))`, retorno de `geometry: null` cuando falta polígono y caché Redis TTL 3600s | `200 OK` con GeoJSON o `null` | Aprobado |
| `TC-H49-13` | `telemetria.service.test.ts` / `geolocalizacion/posiciones/__tests__/route.test.ts` | Fusión de señal en vivo (`senalActiva: true`) y última posición persistida (`senalActiva: false`) solo para unidades en terreno (`NOT IN ('DISPONIBLE', 'NO_DISPONIBLE')`) cuando `incluirUltimaPersistida=true` | Fusión consistente y `meta` incluida | Aprobado |
| `TC-H49-14` | `supervisor-mapa-readonly.test.ts` | Verificación end-to-end con JWT `SUPERVISOR`: `200 OK` en las 5 capas cartográficas y `403 Forbidden` en 9 rutas de escritura/despacho (`POST /api/misiones`, `aceptar`, `rechazar`, `cerrar`, `PUT/DELETE` de puntos críticos y recursos, `asignar` recuperación) | Solo lectura garantizado en backend | Aprobado |
| `TC-H49-15` | `telemetria.test.ts` / `socket-rooms.test.ts` | Bloqueo de `join("mapa")` sin permiso `geolocalizacion:mapa:leer` y emisión simétrica (memoria + Redis Pub/Sub) hacia `"mapa"` en `punto_critico:creado/actualizado/eliminado` y `recurso:eliminado` | Sala `mapa` protegida y reactiva | Aprobado |
| `TC-H49-16` | `openapi.json/__tests__/route.test.ts` | Inclusión de `/api/incidentes/mapa`, `/api/puntos-criticos/mapa`, `/api/recursos/mapa`, `/api/delegaciones/limites` y esquemas `MapaCapaMeta` / items en `GET /openapi.json` (`0.14.0`) | Contrato OpenAPI 3.0 completo | Aprobado |


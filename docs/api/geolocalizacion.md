# Módulo de Geolocalización y Mapa Interactivo (`sgrai-api`)

Documentación técnica de los endpoints geoespaciales (GeoJSON EPSG:4326), telemetría GPS y canal en tiempo real para el Centro de Incidentes (H19).

---

## Coordenadas de Referencia Comunal (Valdivia / DGRD)

- **Sistema de referencia espacial (SRID):** `EPSG:4326` (WGS84, formato GeoJSON `[longitud, latitud]`).
- **Coordenadas base de referencia comunal (Valdivia):**
  - **Latitud:** `-39.8142`
  - **Longitud:** `-73.2459`
  - **Nota:** Utilizadas como centro inicial del mapa y botón de centrado comunal en los clientes web.

---

## Reglas de Negocio Aplicadas

1. **Incidentes activos en mapa (`GET /api/incidentes/mapa`):**
   - Por defecto retorna únicamente incidentes en estado activo (`REPORTADO`, `VERIFICANDO`, `EN_ATENCION`), excluyendo `RESUELTO` y `NO_ABORDABLE`.
   - Permite filtrar por `requiereAsistenciaSocial=true` para destacar incidentes que requieren levantamiento de **Ficha Básica de Emergencia (FIBE)** (sin módulo de albergues ni DIDECO).
   - Soporta filtro rápido por `delegacionId` y recorte espacial `bbox` (`minLng,minLat,maxLng,maxLat`) usando el índice GiST `idx_incidente_ubicacion`.
   - Requiere permiso RBAC `incidentes:kanban` (o perfil Administrador).
2. **Unidades en terreno (`GET /api/recursos/terreno/mapa`):**
   - Consolida las 3 capas operativas: `PATRULLA` (Patrullas verificadoras), `CUADRILLA` (Cuadrillas operativas) y `ASISTENTE_SOCIAL` (Asistentes sociales habilitados en terreno).
   - Lee la ubicación desde `personal.ultima_ubicacion` (con respaldo en `patrulla_verificadora.ubicacion` y superposición de telemetría viva en Redis cuando sea más reciente).
   - Incluye `ubicacionReciente` (`true` si se actualizó en los últimos 30 minutos) y `ultimaActualizacionUbicacion`.
   - Requiere permiso RBAC `incidentes:kanban` (o perfil Administrador).
3. **Actualización de ubicación en tiempo real:**
   - **WebSocket sala `mapa`** (protegida con JWT): recibe `telemetria:posicion`, `telemetria:inactiva`, `incidente:creado`, `incidente:actualizado`, `patrulla:actualizada`, `patrulla:liberada`, `mision:asignada`, `mision:actualizada`, `asistencia_social:creada`.
   - **`telemetria:posicion`** sincroniza periódicamente `personal.ultima_ubicacion` en PostgreSQL.
   - **`PATCH /api/personal/ubicacion`** permite actualización puntual de `personal.ultima_ubicacion` para personal en terreno (ej. Asistentes Sociales).

---

## Endpoints

- `GET /api/incidentes/mapa` — Capa GeoJSON de incidentes activos y filtro FIBE (H19).
- `GET /api/recursos/terreno/mapa` — Capa GeoJSON de patrullas, cuadrillas y asistentes sociales en terreno desde `personal.ultima_ubicacion` (H19).
- `GET /api/geolocalizacion/posiciones` — Últimas posiciones GPS activas cacheadas en Redis (H70).
- `PATCH /api/personal/ubicacion` — Actualización puntual de `personal.ultima_ubicacion` para el funcionario autenticado (H19).

*(El detalle completo de parámetros y esquemas de respuesta se genera automáticamente en `GET /openapi.json`.)*

---

## Errores Esperables No Obvios

- **`400 Bad Request`** en `/mapa`: `bbox` mal formado (debe cumplir `minLng,minLat,maxLng,maxLat` con `minLng < maxLng` y `minLat < maxLat`) o `delegacionId` no es UUID válido.
- **`403 Forbidden`**: El usuario autenticado no posee `incidentes:kanban` (en `/api/incidentes/mapa` y `/api/recursos/terreno/mapa`) o `misiones:leer` (en `/api/geolocalizacion/posiciones`).
- **`404 Not Found`** en `PATCH /api/personal/ubicacion`: El usuario autenticado no tiene una ficha operativa asociada en la tabla `personal`.

# Módulo: Geolocalización y Capas Cartográficas — Documentación Técnica de API

Documentación técnica de las capas geoespaciales de solo lectura, telemetría GPS en tiempo real y límites territoriales del backend monolítico `sgrai-api`, dirigida a los desarrolladores de `sgrai-web` (Centro de Mando H19 y Mapa de Solo Lectura del Supervisor HU-49) y `sgrai-pwa`.

> **Contrato exacto:** Las estructuras de request/response y códigos HTTP viven en `GET /openapi.json` (generado desde Zod).
> **Trazabilidad con Frontend:** El detalle de interacción visual de esta vista cartográfica se documenta en el Manual de Usuario del Supervisor en el repositorio `sgrai-web` (ruta `/gestion/supervisor/mapa`).

---

## 1. Reglas de Negocio Aplicadas

1. **Garantía Backend de Solo Lectura y RBAC Estricto (`geolocalizacion:mapa:leer`):**
   - El permiso `geolocalizacion:mapa:leer` habilita exclusivamente la consulta de las 5 capas cartográficas y la suscripción a la sala WebSocket `mapa` para perfiles de supervisión y operación (`SUPERVISOR`, `ENCARGADO`, `ADMIN`).
   - La restricción `readOnly` en `sgrai-web` es únicamente visual; la garantía real de integridad recae en el RBAC de `sgrai-api`: el rol `SUPERVISOR` carece de permisos de mutación (`misiones:asignar`, `puntos_criticos:editar/eliminar`, `recursos:editar/eliminar`, etc.), por lo que cualquier intento de despacho o edición retorna `403 Forbidden`.
   - En `GET /api/incidentes/mapa`, `GET /api/puntos-criticos/mapa`, `GET /api/recursos/mapa` y `GET /api/geolocalizacion/posiciones`, se acepta `geolocalizacion:mapa:leer` como alternativa a los permisos de lectura de cada módulo (`incidentes:kanban`, `puntos_criticos:leer`, `recursos:leer`, `misiones:leer`) para no romper integraciones previas.
2. **Privacidad Ciudadana (Sin PII en Incidentes):**
   - `GET /api/incidentes/mapa` omite explícitamente cualquier dato de identificación o contacto del informante ciudadano (`informante`, `telefono`, `rut`, `asterisk_caller_phone`).
   - Filtra únicamente incidentes activos (`REPORTADO`, `VERIFICANDO`, `EN_ATENCION`), tolerando variantes históricas mediante `UPPER(estado)` y normalizándolas a mayúsculas canónicas conforme a la Sección 6 de `GEMINI.md`.
3. **Simbología de Riesgo y Criterio de Activos por Capa:**
   - **Puntos críticos (`prevencion`):** incluye solo registros con `activo = true` y `eliminado_en IS NULL`. La simbología de riesgo se basa en `prioridad` (`BAJA`, `MEDIA`, `ALTA`, `CRITICA`); `tipo_riesgo` se entrega solo como dato informativo.
   - **Recursos (`recurso`):** muestra solo activos individuales (`es_individual = true`) no eliminados, excluyendo `NO_DISPONIBLE`, `ASIGNADO` y aquellos asignados activamente a una cuadrilla (`cuadrilla_recurso`), ya que su coordenada corresponde a bodega.
   - **Unidades en terreno (Patrullas y Cuadrillas):** con `incluirUltimaPersistida=true`, entrega únicamente unidades desplegadas en terreno (`estado NOT IN ('DISPONIBLE', 'NO_DISPONIBLE')`), combinando señal en vivo desde Redis (`senalActiva: true`, TTL 300s) con la última posición persistida en PostgreSQL (`senalActiva: false`) y omitiendo unidades sin coordenadas registradas.
4. **Persistencia Limitada de Telemetría (Throttle 60s):**
   - Al recibir tramas GPS por `telemetria:posicion`, `sgrai-api` retransmite inmediatamente por Socket.io / Redis Pub/Sub y persiste las coordenadas en `patrulla_verificadora` o `cuadrilla` como máximo una vez cada 60 segundos por unidad (controlado vía Redis `SET ... EX 60 NX` con degradación en memoria). Fallos transitorios de PostgreSQL no interrumpen la retransmisión en vivo.
5. **Límites de Delegaciones sin Cartografía Oficial (P1):**
   - La columna `delegacion.limite` (`geometry(MultiPolygon, 4326)`) es `NULL` por defecto en producción hasta cargar polígonos oficiales mediante `npm run db:limites -- <archivo.geojson>`. En desarrollo local se dispone de `npm run seed:limites-dev` (polígonos aproximados **NO OFICIALES** bloqueados automáticamente si `NODE_ENV=production`).
- **Rendimiento Espacial, Filtros H51 y Tope de Seguridad:**
  - Las capas puntuales soportan filtro opcional `bbox=minLng,minLat,maxLng,maxLat` ejecutado con el operador PostGIS `&& ST_MakeEnvelope(..., 4326)` sobre índices `GIST`, ordenan por criticidad/recencia y aplican un tope de `2000` elementos informando `meta: { total, devueltos, limite, truncado }`.
  - Todos los endpoints cartográficos normalizan parámetros de consulta vacíos o compuestos solo por espacios (`normalizarQueryParams`) evitando rechazos `400` desde `URLSearchParams`.
  - `GET /api/incidentes/mapa` incorpora además los filtros homogéneos H51 (`fechaDesde`, `fechaHasta` en `America/Santiago` con máximo 366 días, `eventoAtpId` y `busqueda` sanitizada).
  - `GET /api/delegaciones/limites` se cachea en Redis (TTL 3600s) e invalida automáticamente al ejecutar el importador `db:limites`.

---

## 2. Endpoints de Capas Cartográficas

| Método | Endpoint | Permiso Requerido | Propósito en una línea |
|---|---|---|---|
| `GET` | `/api/incidentes/mapa` | `geolocalizacion:mapa:leer` o `incidentes:kanban` | Obtener capa de incidentes activos georreferenciados sin PII, con misión activa resumida y filtros homogéneos H51 (HU-49 / HU-51). |
| `GET` | `/api/puntos-criticos/mapa` | `geolocalizacion:mapa:leer` o `puntos_criticos:leer` | Obtener capa de puntos críticos activos (`prevencion`) con prioridad de riesgo y misiones preventivas activas (HU-49). |
| `GET` | `/api/recursos/mapa` | `geolocalizacion:mapa:leer` o `recursos:leer` | Obtener capa de recursos individuales disponibles/operativos en base, excluyendo bodega asignada y no disponibles (HU-49). |
| `GET` | `/api/geolocalizacion/posiciones` | `geolocalizacion:mapa:leer` o `misiones:leer` | Obtener posiciones GPS en vivo desde Redis; con `incluirUltimaPersistida=true` incluye patrullas y cuadrillas en terreno en su última posición persistida (HU-70 / HU-49). |
| `GET` | `/api/delegaciones/limites` | `geolocalizacion:mapa:leer` | Obtener las 4 Delegaciones Municipales con su geometría GeoJSON EPSG:4326 simplificada (o `geometry: null` si no hay cartografía oficial) (HU-49). |

---

## 3. Sincronización en Tiempo Real (Socket.io)

- **Restricción de ingreso a sala `mapa`:** El evento `join` / `unirse` hacia la sala `"mapa"` exige un JWT válido cuyo usuario posea el permiso `geolocalizacion:mapa:leer` (o perfil Administrador). Si no lo posee, el ACK responde `{ ok: false, error: "Acceso denegado a la sala 'mapa'..." }`.
- **Eventos emitidos hacia la sala `"mapa"`:**
  - Capa 1 (Incidentes): `incidente:actualizado`, `mision:asignada`, `mision:actualizada`.
  - Capa 2 (Puntos críticos): `punto_critico:creado`, `punto_critico:actualizado`, `punto_critico:eliminado`, `prevencion:creada`, `recuperacion:creada`, `recuperacion:actualizada`, `evento_atp:creado`.
  - Capa 3 (Recursos): `recurso:eliminado` (y `recurso:actualizado` emitido a `encargado`/`supervisor`).
  - Capa 4 (Unidades en terreno): `telemetria:posicion`, `telemetria:inactiva`, `patrulla:creada`, `patrulla:actualizada`, `patrulla:liberada`, `patrulla:desactivada`, `cuadrilla:actualizada`.

---

## 4. Errores y Casos Especiales No Obvios

| Escenario | Respuesta / Comportamiento | Causa y Acción Esperada |
|---|---|---|
| `GET /api/delegaciones/limites` retorna `200` con `geometry: null` | HTTP `200 OK` | No se ha cargado aún un archivo GeoJSON oficial mediante `npm run db:limites -- <archivo.geojson>` (en producción la columna permanece vacía). El frontend debe omitir el trazado del polígono nulo sin fallar. |
| `GET /api/.../mapa` con `meta.truncado === true` | HTTP `200 OK` | Hay más de `2000` registros activos para el filtro actual; la API devolvió los `2000` de mayor prioridad/recencia. El frontend puede acotar por `bbox` o mostrar un aviso al Supervisor. |
| `GET /api/.../mapa?bbox=...` inválido | HTTP `400 Bad Request` | El parámetro `bbox` no tiene 4 números finitos WGS84 ordenados (`minLng < maxLng` y `minLat < maxLat`). |
| Socket.io `join("mapa")` rechazado | ACK `{ ok: false, error }` | El socket no presentó JWT en handshake o el usuario no tiene asignado `geolocalizacion:mapa:leer`. No corresponde a un error HTTP sino a bloqueo RBAC de suscripción. |
| Mutación táctica invocada con token `SUPERVISOR` | HTTP `403 Forbidden` | Confirma la garantía de solo lectura en el backend: el Supervisor solo posee permisos de consulta. |

---

## Extensión H19: Mapa Interactivo del Centro de Incidentes

- **Coordenadas de referencia comunal (Valdivia / DGRD, EPSG:4326):** Latitud `-39.8142`, Longitud `-73.2459`.
- **Sala WebSocket `mapa`:** Requiere autenticación JWT y permiso `geolocalizacion:mapa:leer` o `incidentes:kanban` (o rol Administrador). Recibe `telemetria:posicion`, `telemetria:inactiva`, `incidente:creado`, `incidente:actualizado`, `patrulla:actualizada`, `patrulla:liberada`, `mision:asignada`, `mision:actualizada` y `asistencia_social:creada`.
- **`GET /api/incidentes/mapa`:** Además del formato estándar (HU-49), soporta `requiereAsistenciaSocial=true` (filtro Ficha FIBE) y `formato=geojson` (`FeatureCollection` EPSG:4326).
- **`GET /api/recursos/terreno/mapa`:** Consolida `PATRULLA`, `CUADRILLA` y `ASISTENTE_SOCIAL` en formato GeoJSON (`EPSG:4326`) fusionando `personal.ultima_ubicacion`, `patrulla_verificadora.ubicacion`, `cuadrilla.ubicacion` y telemetría activa en Redis.
- **`PATCH /api/personal/ubicacion`:** Actualización puntual de `personal.ultima_ubicacion` para personal operativo habilitado en terreno (`disponible_terreno = true`), validando usuario activo (`401`), rol/aptitud (`403`) y monotonicidad temporal (`409`).

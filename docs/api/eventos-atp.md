# Módulo: Eventos ATP (Prevención, Puntos Críticos y Recuperación) — Documentación Técnica de API

Este documento describe la operativa técnica de los endpoints y reglas de negocio del módulo de **Eventos ATP** (Alerta Temprana Preventiva, Prevención, Puntos Críticos y Recuperación) en el backend monolítico modular `sgrai-api`, dirigido a los desarrolladores de `sgrai-web` (específicamente la interfaz de Monitoreo del Administrador y Centro de Mando) y `sgrai-pwa`.

---

## 1. Contexto y Reglas de Negocio Aplicadas

El módulo **Eventos ATP** gestiona los puntos críticos, sectores de alta vulnerabilidad, eventos de mitigación/prevención y recuperación en la comuna de Valdivia:

1. **Monitoreo de Puntos Críticos y Sectores Vulnerables (HU-57):**
   - El sistema almacena y cataloga los sectores geográficos vulnerables recurrentes de Valdivia (ej. humedales, riberas de ríos, laderas de cerros propensas a remoción en masa, zonas bajas propensas a anegamiento).
   - Se gestionan en la base de datos relacional mediante la tabla `prevencion`.
2. **Creación de Puntos Críticos con Coordenadas PostGIS (HU-58):**
   - El Administrador puede dar de alta nuevos puntos críticos seleccionando coordenadas en un mapa interactivo.
   - El backend genera de manera automática e incremental el código institucional (`PC-VAL-001`, `PC-SUR-001`, etc.) según la delegación municipal territorial asignada.
   - La coordenada geográfica se almacena en `latitud`, `longitud` y en la columna espacial PostGIS `ubicacion` (`Point EPSG:4326`).
   - Se registra el usuario creador en `creado_por_id` para trazabilidad de auditoría.
3. **Despacho Preventivo sin Incidente Formal Previo:**
   - Conforme a la regla de dominio crítica de `GEMINI.md` (Sección 6), las misiones preventivas de cuadrillas o patrullas pueden despacharse directamente sobre un punto crítico (`mision.prevencion_id`) **sin necesidad de que exista un incidente formal reportado previamente**.
4. **Procedencia Territorial por Delegaciones:**
   - Cada punto crítico puede estar asignado a una de las cuatro delegaciones territoriales de Valdivia:
     - **Delegación Municipal Norte**
     - **Delegación Municipal Sur**
     - **Delegación Municipal Costa**
     - **Delegación Municipal Calle Calle**
   - Aquellos registros sin delegación asignada (`delegacion_id = null`) corresponden a puntos monitoreados por la central comunal de emergencias.
5. **Geolocalización Espacial (PostGIS):**
   - Todo punto crítico almacena sus coordenadas geográficas en EPSG:4326 (`latitud`, `longitud`) y las indexa con GIST sobre la columna geométrica `ubicacion` (`Point`), permitiendo visualizaciones en mapas interactivos y futuros cálculos de proximidad de recursos.
6. **Control de Acceso Basado en Roles (RBAC):**
   - La gestión de puntos críticos (`GET`, `POST`, `PUT`, `DELETE`) está **restringida estrictamente al rol `Administrador`** del sistema (permisos `puntos_criticos:leer`, `puntos_criticos:crear`, `puntos_criticos:editar`, `puntos_criticos:eliminar`).
   - La creación de eventos de recuperación está habilitada para `Encargado de Operaciones` y `Administrador` (permiso `recuperacion:crear`).
   - Cualquier petición anónima es rechazada con `401 Unauthorized`.
   - Cualquier petición proveniente de un usuario sin los permisos requeridos es rechazada con `403 Forbidden`.
   - La autenticación se verifica a través de la cabecera HTTP `X-User-Id: <UUID>` o el token Bearer (`Authorization: Bearer <token>`).
7. **Respuesta ante Lista Vacía (HU-57):**
   - Si no existen puntos críticos registrados en la base de datos (o si los filtros aplicados no retornan coincidencias), la API responde `200 OK` con un arreglo vacío `data: []` y `total: 0`. Esto permite al frontend (`sgrai-web`) desplegar de forma limpia su mensaje de estado vacío sin excepciones.
8. **Edición y Reubicación Dinámica con Notificación en Tiempo Real (HU-55):**
   - El Administrador puede modificar los datos descriptivos y reubicar las coordenadas de un punto crítico en cualquier momento. El backend recalcula la geometría PostGIS y difunde el evento `"punto_critico:actualizado"` vía Socket.io a la central, supervisores y unidades en terreno para su actualización inmediata.
   - El código institucional es inmutable. No se permite editar puntos inactivos (`409 Conflict`).
9. **Borrado Lógico y Auditoría (HU-56):**
   - Para mantener la trazabilidad de eventos preventivos pasados asociados a una coordenada (y el histórico requerido para reportería SENAPRED), la desactivación de un punto crítico **no destruye físicamente el registro**. En su lugar, se actualiza `activo = false`, registrando de forma inmutable la estampa de tiempo `eliminado_en` y el UUID del usuario responsable `eliminado_por_id`.
10. **Protección de Operaciones Activas en Terreno (HU-56):**
    - Si el punto crítico se encuentra vinculado a una misión preventiva activa (estados `PLANIFICADA`, `DESPACHADA` o `EN_CURSO`) o tiene una patrulla/cuadrilla asignada, la API **rechaza la solicitud de eliminación con código HTTP `409 Conflict`**, evitando dejar unidades operativas huérfanas o desarticular el plan de contingencia en curso.
11. **Creación de Eventos de Recuperación y Despacho Directo (HU-29):**
    - El Encargado puede registrar eventos de recuperación en terreno para entregar insumos y asistencia a sectores o familias damnificadas sin necesidad de un incidente formal previo.
    - El sistema valida atómicamente la existencia y disponibilidad de la patrulla verificadora seleccionada (`patrulla_verificadora.estado = 'DISPONIBLE'`).
    - El sistema comprueba mediante bloqueo transaccional (`FOR UPDATE`) que haya stock suficiente en bodega (`cantidad_inventario - cantidad_en_uso >= cantidad_solicitada`).
    - En la misma transacción atómica de Kysely, se descuentan los recursos del inventario disponible (`cantidad_inventario`), se actualiza la patrulla al estado `'EN_RECUPERACION'`, se genera una misión táctica en estado `'DESPACHADA'` y se emite el evento WebSocket `recuperacion:creada` en tiempo real.
12. **Sincronización Reactiva en Tiempo Real (Socket.io):**
    - Al crearse, modificarse o eliminarse lógicamente un punto crítico, o registrarse un evento de recuperación, la API emite eventos dedicados (`"punto_critico:creado"`, `"punto_critico:actualizado"`, `"punto_critico:eliminado"`, `"recuperacion:creada"`) a las salas correspondientes (`"administrador"`, `"encargado"`, `"supervisor"`, `"mapa"`), permitiendo al visor cartográfico de `sgrai-web` actualizar el mapa interactivo y las tablas instantáneamente sin recargar la página.
13. **Marco Oficial del Fenómeno y Alcance Territorial (H61):**
    - El Administrador (o un usuario con el permiso `eventos_atp:crear`) registra un **Evento ATP** con código único, nombre, descripción, tipo de amenaza, nivel de alerta (`VERDE`, `AMARILLA`, `ROJA`), fecha de inicio y término estimado.
    - El evento se persiste en estado `ACTIVO` junto a sus delegaciones afectadas en la tabla puente `evento_atp_delegacion`, dentro de una sola transacción PostgreSQL. Un arreglo vacío de delegaciones representa **alcance comunal centralizado**.
    - El correlativo `ATP-AAAA-####` se genera de forma atómica mediante un advisory lock anual; los códigos manuales con ese mismo formato también toman el lock anual antes del lock por código. Se admite además un código manual único normalizado a mayúsculas.
    - La creación emite el evento WebSocket `evento_atp:creado` a las salas operativas y administrativas.
14. **Vinculación y Desvinculación de Entidades (H60):**
    - Incidentes, eventos de prevención, operativos de recuperación y casos de asistencia social pueden vincularse a un Evento ATP **ACTIVO**. La relación es opcional, reversible y se almacena en `evento_atp_id`.
    - Una entidad puede reasignarse desde otro Evento ATP; la respuesta la informa en `reasignadas`.
    - La desvinculación establece `evento_atp_id = NULL` y **nunca elimina** el registro. Solo afecta entidades que pertenecen al Evento ATP indicado; el resto se informa en `noDesvinculadas`.
    - Los identificadores inexistentes se informan en `noEncontradas` con el tipo real del grupo solicitado (`INCIDENTE`, `EVENTO_PREVENCION`, `RECUPERACION`, `EVENTO_ASISTENCIA_SOCIAL`), sin abortar la operación.
    - Las filas objetivo se bloquean con `FOR UPDATE` en orden determinista y `actualizado_en` se refresca en las cuatro tablas. La respuesta se construye desde los `UPDATE ... RETURNING` reales.
    - Solo se emite `evento_atp:vinculado` cuando hubo filas modificadas, hacia las salas `encargado`, `sala:encargados`, `supervisor` y `mapa`.
    - Estados válidos del Evento ATP: `ACTIVO`, `FINALIZADO`, `CANCELADO`. Solo `ACTIVO` admite nuevas vinculaciones; la desvinculación se permite también en eventos finalizados para corregir asociaciones históricas.
15. **Baja Lógica y Protección de Operaciones Activas (H63):**
    - El Administrador (o un usuario con el permiso `eventos_atp:eliminar`) puede dar de baja un Evento ATP registrado por error o que ya no sea requerido.
    - La baja es **estrictamente lógica**: actualiza `activo = false`, `eliminado_en = CURRENT_TIMESTAMP` y `eliminado_por_id = usuario.id` en `evento_atp`. No ejecuta `DELETE` físico ni altera `evento_atp_id` en las entidades históricas.
    - Antes de aplicar la baja, dentro de una transacción con bloqueo `FOR UPDATE`, se rechaza con `409 Conflict` únicamente si existen operaciones activas vinculadas:
      - incidentes vinculados en estado distinto de `RESUELTO` y `NO_ABORDABLE` (normalizando con `UPPER` y reemplazo de espacios por `_`);
      - eventos de prevención activos (`activo = true`), no eliminados lógicamente (`eliminado_en IS NULL`) y en estado `PLANIFICADA` o `EN_EJECUCION`;
      - operaciones de recuperación no eliminadas lógicamente (`eliminado_en IS NULL`) y en estado `PLANIFICADA` o `EN_EJECUCION`;
      - eventos de asistencia social no eliminados lógicamente (`eliminado_en IS NULL`) y en estado `PENDIENTE`, `ASIGNADO` o `EN_EVALUACION_FIBE`;
      - misiones en estado `PLANIFICADA`, `DESPACHADA` o `EN_CURSO`, vinculadas a través de su incidente, evento de prevención u operación de recuperación vigente.
    - Las entidades ya resueltas, completadas, canceladas, finalizadas o descartadas (`RESUELTO`, `NO_ABORDABLE`, `COMPLETADA`, `CANCELADA`, `FINALIZADO`, `DESCARTADO`) no impiden la baja y conservan su `evento_atp_id` para trazabilidad y reportería SENAPRED.
    - El `409` incluye `detalles` con las entidades vinculadas agrupadas y sus totales.
    - Tras el commit se emite `evento_atp:eliminado` en una sola llamada multi-sala a `admin`, `administrador`, `encargado`, `sala:encargados` y `mapa`, sin broadcast global.
    - Los eventos eliminados se excluyen del listado, detalle, resumen, selectores y de nuevos procesos de vinculación. El código de un evento dado de baja no se reutiliza para preservar la trazabilidad.

---

## 2. Endpoints del Módulo

| Método | Endpoint | Propósito |
|---|---|---|
| `GET` | `/api/puntos-criticos` | Listar los puntos críticos y sectores vulnerables monitoreados con paginación, filtros territoriales/prioridad y datos de delegación asociada (HU-57). |
| `GET` | `/api/puntos-criticos/mapa` | Capa cartográfica de solo lectura con puntos críticos activos, prioridad de riesgo y conteo de misiones preventivas activas (HU-49). Ver detalle en [geolocalizacion.md](./geolocalizacion.md). |
| `POST` | `/api/puntos-criticos` | Registrar un nuevo punto crítico con coordenadas PostGIS, código autogenerado y emisión en tiempo real vía Socket.io (HU-58). |
| `GET` | `/api/puntos-criticos/{id}` | Obtener detalle de un punto crítico con delegación para precargar formulario de edición (HU-55). |
| `PUT` | `/api/puntos-criticos/{id}` | Editar características, factores de riesgo y ubicación geográfica de un punto crítico con PostGIS y Socket.io (HU-55). |
| `GET` | `/api/eventos-atp/prevencion` | Listar eventos y misiones preventivas desplegadas en puntos críticos con paginación y filtros estándar H34 (H76). |
| `GET` | `/api/eventos-atp/prevencion/{id}` | Obtener el detalle integral de un evento de prevención, sus misiones y recursos asignados (HU-33). |
| `PATCH` | `/api/eventos-atp/prevencion/{id}` | Modificar tareas planificadas, nombre, prioridad, fecha estimada de finalización y recursos materiales de un evento de prevención activo (H77). |
| `POST` | `/api/eventos-atp/prevencion/{id}/recursos` | Asignar una patrulla verificadora disponible y recursos logísticos del inventario a un evento de prevención comunal con bloqueo `FOR UPDATE` (HU-33). |
| `POST` | `/api/eventos-atp/prevencion/{id}/cerrar` | Finalizar la mitigación y declarar concluido un evento de prevención en estado `EN_EJECUCION`, restituyendo herramientas al inventario y liberando cuadrillas/patrullas (H78). |
| `GET` | `/api/eventos-atp/recuperacion` | Listar operativos de recuperación post-desastre con paginación H34, filtros territoriales/temporales y desglose de insumos asignados (HU-73). |
| `POST` | `/api/eventos-atp/recuperacion` | Registrar un nuevo evento de recuperación, reservar/descontar stock de bodega y despachar una patrulla verificadora a terreno sin incidente previo (HU-29). |
| `GET` | `/api/eventos-atp/recuperacion/{id}` | Obtener detalle consolidado de un operativo de recuperación para drawer lateral y seguimiento táctico con recursos e historial unificado (HU-32 / HU-73 / HU-74 / HU-75). |
| `PATCH` | `/api/eventos-atp/recuperacion/{id}` | Modificar descripción de tareas, fecha estimada de término, dotación de insumos y/o patrulla asignada de un operativo de recuperación activo (HU-74). |
| `POST` | `/api/eventos-atp/recuperacion/{id}/asignar` | Asignar patrulla verificadora y recursos de bodega a un evento de recuperación con bloqueo transaccional `FOR UPDATE` (§3.6) y RBAC `misiones:asignar` (HU-32). |
| `POST` | `/api/eventos-atp/recuperacion/{id}/cerrar` | Decretar la conclusión formal de un operativo de recuperación en estado `EN_EJECUCION`, reintegrando remanentes al inventario y liberando la patrulla (HU-75). |
| `GET` | `/api/eventos-atp/asistencia-social` | Listar eventos de asistencia social y casos pendientes de levantamiento FIBE con filtros territoriales y paginación (H28). |
| `POST` | `/api/eventos-atp/asistencia-social` | Registrar un nuevo evento excepcional de asistencia social para levantamiento de FIBE sin vincular a un incidente formal (H28). |
| `PATCH` | `/api/eventos-atp/asistencia-social/{id}` | Asignar un asistente social disponible a un evento en estado `PENDIENTE`, transicionando atómicamente a `ASIGNADO` (H31). |
| `PATCH` | `/api/eventos-atp/asistencia-social/{id}` | Cerrar formalmente un caso social en `EN_EVALUACION_FIBE`, registrando fecha de cierre y dictamen final (H72). |
| `PATCH` | `/api/eventos-atp/asistencia-social/{id}/fibe` | Registrar o actualizar los datos oficiales de la Ficha Básica de Emergencia (FIBE), validando unicidad de `folio_fibe` y transicionando a `EN_EVALUACION_FIBE` (HU-71). |
| `POST` | `/api/incidentes/{id}/asistencia-social` | Derivar un incidente en estado `RESUELTO` con afectación de personas o marca social hacia Asistencia Social (DGRD / FIBE), asignando profesional en estado inicial `ASIGNADO` y registrando hito en `mision_hito` (HU-25). |

> **Nota:** el endpoint `PATCH /api/eventos-atp/asistencia-social/{id}` discrimina por cuerpo: `{ "asistenteSocialId": "<uuid>" }` asigna profesional (H31), mientras que `{ "estado": "FINALIZADO", "observacionesCierre": "..." }` cierra el caso social (H72).
| `POST` | `/api/eventos-atp` | Registrar el marco oficial de un Evento de Alerta Temprana Preventiva con alcance territorial, estado `ACTIVO` y notificación Socket.io (H61). |
| `GET` | `/api/eventos-atp` | Listar Eventos ATP con paginación H34, filtros por estado, tipo de amenaza, rango de vigencia, delegación y búsqueda, incluyendo el total de entidades vinculadas (H60 / H62). |
| `GET` | `/api/eventos-atp/{id}/resumen` | Obtener el resumen técnico del Evento ATP y los contadores agregados por tipo de entidad (H62). |
| `GET` | `/api/eventos-atp/{id}` | Obtener el detalle de un Evento ATP y sus entidades vinculadas agrupadas por tipo (H60). |
| `PATCH` | `/api/eventos-atp/{id}` | Editar datos, nivel de alerta, fechas y delegaciones de un Evento ATP ACTIVO, o decretar su cierre oficial con fecha real de término (H64). |
| `POST` | `/api/eventos-atp/{id}/vinculos` | Vincular o reasignar entidades a un Evento ATP ACTIVO (H60). |
| `DELETE` | `/api/eventos-atp/{id}/vinculos` | Desvincular entidades de un Evento ATP sin eliminar sus registros (H60). |
| `DELETE` | `/api/eventos-atp/{id}` | Dar de baja lógicamente un Evento ATP cuando no mantiene operaciones activas; conserva los vínculos históricos para auditoría y reportería SENAPRED (H63). |

> Nota: Los contratos OpenAPI 3.0 se autogeneran a partir de los esquemas Zod y están expuestos públicamente en `GET /openapi.json`.

### Permisos de consulta, vinculación y edición (H60 / H62 / H64)

- `POST` y `DELETE /api/eventos-atp/{id}/vinculos` requieren exclusivamente `eventos_atp:vincular`.
- `GET /api/eventos-atp` y `GET /api/eventos-atp/{id}/resumen` requieren `eventos_atp:leer` o el rol Administrador.
- `GET /api/eventos-atp/{id}` acepta `eventos_atp:leer`, `eventos_atp:vincular` o `eventos_atp:editar` para habilitar la precarga del formulario de edición y mantener compatibilidad con H60.
- La migración `089_evento_atp_lectura.ts` crea `eventos_atp:leer` y lo asigna a **Administrador**, **Encargado del Centro de Mando** y **Supervisor**.
- `PATCH /api/eventos-atp/{id}` requiere exclusivamente `eventos_atp:editar` o el rol Administrador. La migración `104_evento_atp_edicion.ts` crea el permiso y lo asigna al Administrador.
- `GET /api/eventos-atp/prevencion` requiere `prevencion:eventos:leer` o `eventos_atp:vincular`.
- `POST /api/eventos-atp/prevencion/{id}/cerrar` requiere exclusivamente `prevencion:eventos:cerrar` (creado por la migración `105_evento_prevencion_cierre.ts` y asignado a **Administrador** y **Encargado**).
- `GET /api/eventos-atp/recuperacion` y `GET /api/eventos-atp/recuperacion/{id}` aceptan `recuperacion:leer`, `misiones:leer`, `recuperacion:crear`, `misiones:asignar` o `eventos_atp:vincular`.
- Cuando falta autorización en `/vinculos`, el mensaje cita explícitamente el permiso requerido (`eventos_atp:vincular`).
- Cuando falta autorización de lectura, el mensaje cita `eventos_atp:leer`.

### Detalle de Endpoint: `GET /api/eventos-atp` (H62)

Lista paginada de Eventos ATP bajo el estándar H34. Incluye `page`, `limit`, `meta` y los alias raíz `total` y `totalPages`. Si no hay coincidencias responde **HTTP 200** con `data: []` y `total: 0`.

**Parámetros de consulta:**

| Parámetro | Tipo | Requerido | Descripción |
|---|---|---|---|
| `page` | number | No | Página, inicia en 1. Default 1. |
| `limit` | number | No | Elementos por página, máximo 100. Default 20. |
| `estado` | string | No | `ACTIVO`, `FINALIZADO`, `CANCELADO` o `TODOS` (equivale a omitir). |
| `tipoAmenaza` | string | No | Enum homologado H61. |
| `fechaDesde` | string | No | Inicio del rango de vigencia. Acepta `YYYY-MM-DD` o ISO 8601. |
| `fechaHasta` | string | No | Fin del rango de vigencia. Acepta `YYYY-MM-DD` o ISO 8601. |
| `delegacionId` | UUID | No | Delegación afectada. |
| `busqueda` | string | No | Código o nombre del evento, insensible a mayúsculas. |

**Semántica del rango de fechas:** se aplica por **superposición de vigencia**. Un evento coincide si `fecha_inicio <= fechaHasta` y `fecha_termino >= fechaDesde`, aunque haya comenzado antes del rango o finalice después.

**Respuesta 200:**

```json
{
  "message": "Listado de Eventos ATP obtenido exitosamente.",
  "data": [
    {
      "id": "50000000-0000-4000-8000-000000000001",
      "codigo": "ATP-2026-0001",
      "nombre": "Sistema Frontal Mayo 2026",
      "descripcion": "Sistema frontal con precipitaciones intensas.",
      "tipoAmenaza": "METEOROLOGICA",
      "nivelAlerta": "AMARILLA",
      "fechaInicio": "2026-05-01T10:00:00.000Z",
      "fechaTermino": "2026-05-03T18:00:00.000Z",
      "estado": "ACTIVO",
      "delegaciones": [],
      "totalVinculados": 14,
      "creadoPorId": "00000000-0000-4000-8000-000000000001",
      "creadoEn": "2026-05-01T09:55:00.000Z",
      "actualizadoEn": "2026-05-01T09:55:00.000Z"
    }
  ],
  "meta": {
    "total": 1,
    "page": 1,
    "limit": 20,
    "totalPages": 1,
    "hasNext": false,
    "hasPrev": false
  },
  "total": 1,
  "totalPages": 1
}
```

### Detalle de Endpoint: `GET /api/eventos-atp/{id}/resumen` (H62)

Resumen liviano para el drawer administrativo. No carga las entidades completas; solo contadores agregados.

**Respuesta 200:**

```json
{
  "message": "Resumen de Evento ATP obtenido exitosamente.",
  "data": {
    "id": "50000000-0000-4000-8000-000000000001",
    "codigo": "ATP-2026-0001",
    "nombre": "Sistema Frontal Mayo 2026",
    "descripcion": "Sistema frontal con precipitaciones intensas.",
    "tipoAmenaza": "METEOROLOGICA",
    "nivelAlerta": "AMARILLA",
    "fechaInicio": "2026-05-01T10:00:00.000Z",
    "fechaTermino": "2026-05-03T18:00:00.000Z",
    "estado": "ACTIVO",
    "delegaciones": [],
    "creadoPorId": "00000000-0000-4000-8000-000000000001",
    "creadoEn": "2026-05-01T09:55:00.000Z",
    "actualizadoEn": "2026-05-01T09:55:00.000Z",
    "contadores": {
      "incidentes": 8,
      "eventosPrevencion": 3,
      "recuperaciones": 2,
      "eventosAsistenciaSocial": 1,
      "total": 14
    }
  }
}
```

Los contadores se calculan con una consulta de agregación fija por tabla, filtrando registros activos y no eliminados lógicamente. No se consulta una vez por entidad.

**Errores esperados:**

| Código | Situación |
|---|---|
| `400` | UUID inválido en la ruta |
| `401` | Sin autenticación |
| `403` | Sin `eventos_atp:leer` ni rol Administrador |
| `404` | Evento ATP inexistente |
| `500` | Error interno |

---

## 3. Detalle de Endpoint: `GET /api/puntos-criticos` (HU-57)

Retorna una lista paginada de los puntos críticos registrados, incluyendo sus factores de riesgo, prioridad operativa, coordenadas y la delegación municipal responsable.

### Cabeceras Requeridas

| Cabecera | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `X-User-Id` | `UUID` | Sí | Identificador del usuario con rol `Administrador`. |

### Parámetros de Consulta (Query Params)

| Parámetro | Tipo | Requerido | Default | Descripción |
|---|---|---|---|---|
| `pagina` | `number` | No | `1` | Número de página (inicia en 1). |
| `limite` | `number` | No | `10` | Cantidad de elementos por página (máximo: 100). |
| `delegacionId` | `UUID` | No | - | Filtra por identificador de delegación municipal. |
| `activo` | `boolean` | No | - | Filtra por vigencia operativa (`true` o `false`). |
| `prioridad` | `string` | No | - | Filtra por nivel de riesgo (`BAJA`, `MEDIA`, `ALTA`, `CRITICA`). |
| `busqueda` | `string` | No | - | Búsqueda insensible a mayúsculas por código, nombre, tipo de riesgo o descripción. |

### Respuestas HTTP Esperadas

#### `200 OK` — Consulta exitosa con datos
```json
{
  "data": [
    {
      "id": "40000000-0000-4000-8000-000000000001",
      "codigo": "PC-ANG-01",
      "nombre": "Sector Humedal Angachilla - Pasaje Los Robles",
      "descripcion": "Zona baja con riesgo recurrente de anegamiento por desborde en temporada invernal",
      "tipoRiesgo": "Inundación y anegamiento",
      "prioridad": "ALTA",
      "activo": true,
      "estadoTexto": "Activo",
      "latitud": -39.8456,
      "longitud": -73.2389,
      "delegacion": {
        "id": "30000000-0000-4000-8000-000000000002",
        "codigo": "DEL_SUR",
        "nombre": "Delegación Municipal Sur"
      },
      "creadoEn": "2026-06-15T12:00:00.000Z"
    }
  ],
  "meta": {
    "total": 1,
    "pagina": 1,
    "limite": 10,
    "totalPaginas": 1
  }
}
```

#### `403 Forbidden` — Acceso denegado (Rol no autorizado)
```json
{
  "message": "Acceso denegado. Se requiere el perfil de Administrador."
}
```

---

## 4. Detalle de Endpoint: `POST /api/puntos-criticos` (HU-58)

Crea un nuevo punto crítico o sector vulnerable en la base de datos relacional del SGRAI.

### Reglas de Negocio del Endpoint
1. **Generación Automática del Código:** El backend genera atómicamente el código correlativo (`PC-VAL-001`, `PC-NOR-001`, etc.) según la delegación seleccionada.
2. **Geolocalización Espacial PostGIS:** Almacena latitud y longitud numéricas y genera el punto PostGIS `ubicacion = ST_SetSRID(ST_MakePoint(longitud, latitud), 4326)`.
3. **Auditoría de Creación:** Registra `creado_por_id` con el identificador del usuario administrador autenticado.
4. **Notificación en Tiempo Real:** Emite el evento `"punto_critico:creado"` a las salas `"administrador"`, `"encargado"` y `"supervisor"` vía Socket.io.

### Cabeceras Requeridas

| Cabecera | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `X-User-Id` | `UUID` | Sí | Identificador del usuario con rol `Administrador` y permiso `puntos_criticos:crear`. |
| `Content-Type` | `string` | Sí | `application/json` |

### Cuerpo de la Petición (JSON Body)

```json
{
  "nombre": "Sector Humedal Angachilla - Pasaje Los Robles",
  "descripcion": "Zona baja propensa a anegamiento por desborde en temporada invernal",
  "tipoRiesgo": "Inundación y anegamiento",
  "prioridad": "ALTA",
  "delegacionId": "30000000-0000-4000-8000-000000000001",
  "latitud": -39.8456,
  "longitud": -73.2389
}
```

### Respuestas HTTP Esperadas

#### `201 Created` — Punto crítico creado exitosamente
```json
{
  "id": "40000000-0000-4000-8000-000000000001",
  "codigo": "PC-SUR-001",
  "nombre": "Sector Humedal Angachilla - Pasaje Los Robles",
  "descripcion": "Zona baja propensa a anegamiento por desborde en temporada invernal",
  "tipoRiesgo": "Inundación y anegamiento",
  "prioridad": "ALTA",
  "activo": true,
  "estadoTexto": "Activo",
  "latitud": -39.8456,
  "longitud": -73.2389,
  "delegacion": {
    "id": "30000000-0000-4000-8000-000000000001",
    "codigo": "DEL-SUR",
    "nombre": "Delegación Municipal Sur"
  },
  "creadoEn": "2026-10-05T00:30:00.000Z",
  "creadoPorId": "00000000-0000-4000-8000-000000000001"
}
```

#### `400 Bad Request` — Datos inválidos o delegación inexistente
```json
{
  "message": "Parámetros de creación de punto crítico inválidos.",
  "errors": [
    {
      "campo": "latitud",
      "mensaje": "La latitud debe ser mayor o igual a -90."
    }
  ]
}
```

#### `401 Unauthorized` — Sin autenticación
```json
{
  "message": "Cabecera X-User-Id requerida para autenticación."
}
```

#### `403 Forbidden` — Perfil no autorizado
```json
{
  "message": "Acceso denegado. Se requiere el perfil de Administrador con permiso puntos_criticos:crear."
}
```

---

## 5. Detalle de Endpoint: `GET /api/puntos-criticos/{id}` (HU-55)

Retorna la información completa de un punto crítico específico con auditoría y delegación territorial.

### Cabeceras Requeridas

| Cabecera | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `X-User-Id` | `UUID` | Sí | Identificador del usuario con rol `Administrador`. |

### Parámetros de Ruta (Path Params)

| Parámetro | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `id` | `UUID` | Sí | Identificador único del punto crítico. |

### Respuestas HTTP Esperadas

#### `200 OK` — Detalle obtenido exitosamente
```json
{
  "id": "40000000-0000-4000-8000-000000000001",
  "codigo": "PC-ANG-01",
  "nombre": "Sector Humedal Angachilla - Pasaje Los Robles",
  "descripcion": "Zona baja con riesgo de anegamiento por desborde fluvial",
  "tipoRiesgo": "Inundación y anegamiento",
  "prioridad": "ALTA",
  "activo": true,
  "estadoTexto": "Activo",
  "latitud": -39.8456,
  "longitud": -73.2389,
  "delegacion": {
    "id": "30000000-0000-4000-8000-000000000001",
    "codigo": "DEL-SUR",
    "nombre": "Delegación Municipal Sur"
  },
  "creadoEn": "2026-06-15T12:00:00.000Z",
  "actualizadoEn": "2026-10-04T19:00:00.000Z",
  "actualizadoPorId": "00000000-0000-4000-8000-000000000001"
}
```

#### `404 Not Found` — Punto crítico inexistente
```json
{
  "message": "Punto crítico con ID '40000000-0000-4000-8000-000000000001' no encontrado."
}
```

---

## 6. Detalle de Endpoint: `PUT /api/puntos-criticos/{id}` (HU-55)

Permite actualizar los atributos descriptivos, factores de riesgo y coordenadas geográficas de un punto crítico comunal.

### Cabeceras Requeridas

| Cabecera | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `X-User-Id` | `UUID` | Sí | Identificador del usuario con rol `Administrador` y permiso `puntos_criticos:editar`. |
| `Content-Type` | `string` | Sí | `application/json` |

### Reglas de Negocio del Endpoint
1. **Inmutabilidad del Código:** El código institucional (`codigo`) no puede modificarse.
2. **Reubicación Dinámica:** Las coordenadas pueden modificarse en cualquier momento recalculando la columna geométrica PostGIS.
3. **Auditoría de Modificación:** Se actualiza `actualizado_en` y `actualizado_por_id`.
4. **Sincronización Reactiva:** Se emite `"punto_critico:actualizado"` vía Socket.io.

### Cuerpo de la Petición (JSON Body)

```json
{
  "nombre": "Sector Humedal Angachilla - Pasaje Los Robles",
  "descripcion": "Zona baja con riesgo crítico de anegamiento e ingreso de agua a viviendas",
  "tipoRiesgo": "Inundación fluvial y anegamiento",
  "prioridad": "CRITICA",
  "delegacionId": "30000000-0000-4000-8000-000000000001",
  "latitud": -39.8465,
  "longitud": -73.2392
}
```

### Respuestas HTTP Esperadas

#### `200 OK` — Actualización exitosa
Retorna la entidad consolidada con el detalle actualizado y las estampas de auditoría.

#### `400 Bad Request` — Datos de formulario inválidos
```json
{
  "message": "Parámetros de edición de punto crítico inválidos.",
  "errors": [
    {
      "campo": "latitud",
      "mensaje": "La latitud debe ser menor o igual a 90."
    }
  ]
}
```

#### `403 Forbidden` — Permiso insuficiente
```json
{
  "message": "Acceso denegado. Se requiere perfil de Administrador con permiso puntos_criticos:editar."
}
```

#### `404 Not Found` — Punto crítico inexistente
```json
{
  "message": "Punto crítico con ID '40000000-0000-4000-8000-000000000001' no encontrado."
}
```

#### `409 Conflict` — Punto crítico inactivo
```json
{
  "message": "No es posible editar el punto crítico 'Sector Humedal Angachilla' porque se encuentra desactivado del sistema."
}
```

---

## 7. Detalle de Endpoint: `DELETE /api/puntos-criticos/{id}` (HU-56)

Aplica el **borrado lógico** (*soft delete*) de un punto crítico del catálogo comunal. El registro se desactiva (`activo: false`) y se estampan los metadatos de auditoría `eliminado_en` y `eliminado_por_id`.

Si el punto crítico está vinculado a una misión preventiva activa (estados `PLANIFICADA`, `DESPACHADA` o `EN_CURSO`) o tiene personal desplegado en el lugar, la eliminación es rechazada con `409 Conflict`.

### Cabeceras Requeridas

| Cabecera | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `Authorization` | `string` | No | Token Bearer JWT de sesión. |
| `X-User-Id` | `UUID` | No | Identificador del usuario con rol `Administrador` y permiso `puntos_criticos:eliminar`. |

### Parámetros de Ruta (Path Params)

| Parámetro | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `id` | `UUID` | Sí | Identificador único del punto crítico a desactivar. |

### Respuestas HTTP Esperadas

#### `200 OK` — Desactivación lógica exitosa
```json
{
  "message": "Punto crítico desactivado exitosamente del sistema.",
  "id": "40000000-0000-4000-8000-000000000001",
  "codigo": "PC-ANG-01",
  "nombre": "Sector Humedal Angachilla - Pasaje Los Robles",
  "activo": false,
  "eliminadoEn": "2026-10-04T00:30:00.000Z",
  "eliminadoPorId": "00000000-0000-4000-8000-000000000001"
}
```

#### `400 Bad Request` — Identificador UUID inválido
```json
{
  "message": "Identificador de punto crítico inválido."
}
```

#### `401 Unauthorized` — Falta cabecera de autenticación
```json
{
  "message": "Cabecera X-User-Id o token Bearer requerido para autenticación."
}
```

#### `403 Forbidden` — Acceso denegado
```json
{
  "message": "Acceso denegado. Se requiere el perfil de Administrador con permiso puntos_criticos:eliminar."
}
```

#### `404 Not Found` — Punto crítico inexistente
```json
{
  "message": "Punto crítico con ID '40000000-0000-4000-8000-000000000099' no encontrado."
}
```
#### `409 Conflict` — Misiones preventivas o patrullas activas en el lugar
```json
{
  "message": "No es posible eliminar el punto crítico 'Sector Humedal Angachilla - Pasaje Los Robles' porque cuenta con 1 misión(es) preventivas activas o patrullas asignadas en terreno (Misiones asociadas: MIS-2026-004)."
}
```

---

## 8. Detalle de Endpoint: `POST /api/eventos-atp/recuperacion` (HU-29)

Permite al perfil **Encargado de Operaciones** (o Administrador) crear un evento de recuperación territorial y despachar una patrulla verificadora con insumos y recursos logísticos hacia un sector afectado, de forma atómica y sin requerir un incidente formal.

### Cabeceras Requeridas

| Cabecera | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `X-User-Id` | `UUID` | Sí | Identificador del usuario autenticado con permiso `recuperacion:crear` (Encargado o Administrador). |
| `Content-Type` | `string` | Sí | `application/json` |

### Cuerpo de la Solicitud (Payload JSON)

| Campo | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `nombre` | `string` | Sí | Título descriptivo del evento (3 a 150 caracteres). |
| `descripcion` | `string` | No | Detalle o instrucciones para la patrulla (máx. 1000 caracteres). |
| `sector` | `string` | Sí | Sector geográfico o población en Valdivia (ej. `"Collico"`, `"Isla Teja"`). |
| `direccionTexto` | `string` | No | Dirección o punto de referencia en terreno. |
| `prioridad` | `enum` | No | Nivel de urgencia: `'BAJA'`, `'MEDIA'`, `'ALTA'`, `'CRITICA'` (default: `'MEDIA'`). |
| `contactoNombre` | `string` | No | Nombre del referente vecinal o solicitante en terreno. |
| `contactoTelefono` | `string` | No | Teléfono de contacto en terreno. |
| `latitud` | `number` | Sí | Latitud geográfica WGS84 (-90 a 90). |
| `longitud` | `number` | Sí | Longitud geográfica WGS84 (-180 a 180). |
| `delegacionId` | `UUID` | No | Identificador de la delegación territorial (si se omite, se hereda de la patrulla). |
| `patrullaId` | `UUID` | Sí | Identificador de la patrulla verificadora asignada (debe estar en estado `'DISPONIBLE'`). |
| `familiasAfectadas` | `number` | No | Cantidad estimada de familias beneficiarias (default: `0`). |
| `recursos` | `array` | Sí | Arreglo de insumos solicitados con `{ recursoId: UUID, cantidad: number > 0 }` (mínimo 1 elemento). |

#### Ejemplo de Solicitud (Request Body)
```json
{
  "nombre": "Entrega de frazadas y techumbre en Sector Collico",
  "descripcion": "Damnificados por temporal de viento con voladura de techos",
  "sector": "Collico",
  "direccionTexto": "Calle Balmaceda 1245 con Las Palmeras",
  "prioridad": "ALTA",
  "contactoNombre": "Don Juan Pérez",
  "contactoTelefono": "+56912345678",
  "latitud": -39.8142,
  "longitud": -73.2459,
  "delegacionId": "30000000-0000-4000-8000-000000000001",
  "patrullaId": "50000000-0000-4000-8000-000000000001",
  "familiasAfectadas": 4,
  "recursos": [
    {
      "recursoId": "80000000-0000-4000-8000-000000000001",
      "cantidad": 10
    }
  ]
}
```

### Respuestas HTTP Esperadas

#### `201 Created` — Evento registrado y patrulla despachada
```json
{
  "message": "Evento de recuperación registrado y patrulla despachada exitosamente.",
  "data": {
    "id": "70000000-0000-4000-8000-000000000001",
    "codigo": "REC-2026-0001",
    "nombre": "Entrega de frazadas y techumbre en Sector Collico",
    "descripcion": "Damnificados por temporal de viento con voladura de techos",
    "sector": "Collico",
    "direccionTexto": "Calle Balmaceda 1245 con Las Palmeras",
    "prioridad": "ALTA",
    "contactoNombre": "Don Juan Pérez",
    "contactoTelefono": "+56912345678",
    "latitud": -39.8142,
    "longitud": -73.2459,
    "estado": "PLANIFICADA",
    "familiasAfectadas": 4,
    "delegacion": {
      "id": "30000000-0000-4000-8000-000000000001",
      "codigo": "DEL-SUR",
      "nombre": "Delegación Municipal Sur"
    },
    "mision": {
      "id": "60000000-0000-4000-8000-000000000001",
      "codigo": "MIS-2026-0001",
      "titulo": "Entrega de frazadas y techumbre en Sector Collico",
      "estado": "DESPACHADA",
      "tipoMision": "RECUPERACION"
    },
    "patrulla": {
      "id": "50000000-0000-4000-8000-000000000001",
      "nombre": "Patrulla Verificadora Alfa",
      "estado": "EN_RECUPERACION"
    },
    "recursos": [
      {
        "recursoId": "80000000-0000-4000-8000-000000000001",
        "nombre": "Frazadas Térmicas",
        "cantidadAsignada": 10
      }
    ],
    "creadoPorId": "00000000-0000-4000-8000-000000000003",
    "creadoEn": "2026-10-04T22:30:00.000Z",
    "actualizadoEn": "2026-10-04T22:30:00.000Z"
  }
}
```

#### `400 Bad Request` — Fallo de validación de datos
```json
{
  "message": "Datos de entrada inválidos para el evento de recuperación.",
  "errors": [
    {
      "campo": "recursos",
      "mensaje": "Debe asignar al menos un recurso al evento de recuperación"
    }
  ]
}
```

#### `401 Unauthorized` — Usuario no autenticado
```json
{
  "message": "Cabecera X-User-Id requerida para autenticación."
}
```

#### `403 Forbidden` — Falta permiso `recuperacion:crear`
```json
{
  "message": "No posee el permiso requerido: recuperacion:crear"
}
```

#### `404 Not Found` — Patrulla o recurso no encontrado
```json
{
  "message": "La patrulla verificadora indicada no fue encontrada."
}
```

#### `409 Conflict` — Conflicto operativo (Patrulla ocupada o Stock insuficiente)
* **Patrulla no disponible:**
```json
{
  "message": "La patrulla \"Patrulla Verificadora Alfa\" no está disponible para asignación (estado actual: EN_VERIFICACION)."
}
```
* **Stock insuficiente:**
```json
{
  "message": "Stock insuficiente para el recurso \"Frazadas Térmicas\". Solicitado: 10, Disponible: 3."
}
```

---

## 8.1 Detalle de Endpoint: `GET /api/eventos-atp/recuperacion` (H73)

Retorna una lista paginada y filtrable de todos los operativos de recuperación post-desastre registrados en el sistema, diseñada para dar seguimiento al avance de los despliegues en el Centro de Incidentes bajo el estándar de contratos **H34** (`page`, `limit`, `total`, `totalPages`). Incluye el desglose de insumos asignados (`cantidadInsumosAsignados`, `totalTiposInsumos` y `recursosResumen`).

### Cabeceras Requeridas

| Cabecera | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `Authorization` | `string` | Sí | Token Bearer JWT de sesión institucional (`Bearer <token>`). El usuario debe contar con el permiso `recuperacion:leer`, `misiones:leer`, `recuperacion:crear` o `misiones:asignar`. |

### Parámetros de Consulta (Query Params)

| Parámetro | Tipo | Requerido | Default | Descripción |
|---|---|---|---|---|
| `page` / `pagina` | `number` | No | `1` | Número de página actual (inicia en 1). |
| `limit` / `limite` | `number` | No | `20` | Cantidad de elementos por página (máximo: 100). |
| `delegacionId` | `UUID` | No | - | Filtra por identificador de la delegación territorial correspondiente. |
| `estado` | `string` | No | - | Filtra por estado del ciclo de vida (`PLANIFICADA`, `EN_EJECUCION`, `COMPLETADA`, `CANCELADA`). |
| `prioridad` | `string` | No | - | Filtra por nivel de urgencia (`BAJA`, `MEDIA`, `ALTA`, `CRITICA`). |
| `busqueda` | `string` | No | - | Búsqueda textual insensible a mayúsculas por código (`REC-XXXX`), título descriptivo o sector. |
| `fechaDesde` | `string` | No | - | Filtro temporal mínimo en formato ISO 8601. |
| `fechaHasta` | `string` | No | - | Filtro temporal máximo en formato ISO 8601. |
| `ordenarPor` | `string` | No | `creadoEn` | Campo de ordenamiento (`creadoEn`, `codigo`, `prioridad`, `familiasAfectadas`). |
| `orden` | `string` | No | `desc` | Dirección del ordenamiento (`asc` o `desc`). |

### Respuestas HTTP Esperadas

#### `200 OK` — Listado obtenido exitosamente bajo estándar H34
```json
{
  "message": "Listado de operativos de recuperación obtenido exitosamente",
  "data": [
    {
      "id": "70000000-0000-4000-8000-000000000001",
      "codigo": "REC-2026-0001",
      "nombre": "Entrega de frazadas y techumbre en Sector Collico",
      "descripcion": "Familias afectadas por temporal de viento",
      "sector": "Collico",
      "direccionTexto": "Calle Balmaceda 1245 con Las Palmeras",
      "prioridad": "ALTA",
      "estado": "PLANIFICADA",
      "familiasAfectadas": 4,
      "delegacion": {
        "id": "30000000-0000-4000-8000-000000000001",
        "codigo": "DEL-SUR",
        "nombre": "Delegación Municipal Sur"
      },
      "cantidadInsumosAsignados": 15,
      "totalTiposInsumos": 2,
      "recursosResumen": [
        {
          "recursoId": "80000000-0000-4000-8000-000000000001",
          "nombre": "Frazadas Térmicas",
          "cantidadAsignada": 10
        },
        {
          "recursoId": "80000000-0000-4000-8000-000000000002",
          "nombre": "Sacos de Arena 25kg",
          "cantidadAsignada": 5
        }
      ],
      "creadoEn": "2026-11-01T10:00:00.000Z",
      "actualizadoEn": "2026-11-01T10:00:00.000Z",
      "fechaCierre": null
    }
  ],
  "meta": {
    "total": 1,
    "page": 1,
    "limit": 20,
    "totalPages": 1,
    "hasNext": false,
    "hasPrev": false
  }
}
```

#### `400 Bad Request` — Parámetros de consulta inválidos
```json
{
  "message": "Parámetros de consulta de listado inválidos.",
  "errors": [
    {
      "campo": "limit",
      "mensaje": "Number must be less than or equal to 100"
    }
  ]
}
```

#### `401 Unauthorized` — Sin autenticación
```json
{
  "message": "Token de autenticación no proporcionado o inválido."
}
```

#### `403 Forbidden` — Sin permiso de lectura
```json
{
  "message": "No cuenta con el permiso requerido: recuperacion:leer"
}
```

---

## 8.2 Detalle de Endpoint: `GET /api/eventos-atp/recuperacion/{id}` (H73 - Drawer)

Consulta la información exhaustiva de un operativo de recuperación específico para desplegar en el drawer lateral de `sgrai-web`, incluyendo insumos asignados, misión, patrulla y la línea de tiempo unificada de historial.

### Cabeceras Requeridas

| Cabecera | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `Authorization` | `string` | Sí | Token Bearer JWT de sesión institucional (`Bearer <token>`). El usuario debe contar con el permiso `recuperacion:leer`, `misiones:leer`, `recuperacion:crear` o `misiones:asignar`. |

### Parámetros de Ruta (Path Params)

| Parámetro | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `id` | `UUID` | Sí | Identificador único del operativo de recuperación. |

### Respuestas HTTP Esperadas

#### `200 OK` — Detalle obtenido exitosamente
```json
{
  "message": "Detalle de operativo de recuperación obtenido exitosamente.",
  "data": {
    "id": "70000000-0000-4000-8000-000000000001",
    "codigo": "REC-2026-0001",
    "nombre": "Entrega de frazadas y techumbre en Sector Collico",
    "descripcion": "Familias afectadas por temporal de viento",
    "sector": "Collico",
    "direccionTexto": "Calle Balmaceda 1245 con Las Palmeras",
    "prioridad": "ALTA",
    "contactoNombre": "Don Pedro",
    "contactoTelefono": "+56999887766",
    "latitud": -39.8142,
    "longitud": -73.2459,
    "estado": "PLANIFICADA",
    "familiasAfectadas": 4,
    "delegacion": {
      "id": "30000000-0000-4000-8000-000000000001",
      "codigo": "DEL-SUR",
      "nombre": "Delegación Municipal Sur"
    },
    "creadoPor": {
      "id": "00000000-0000-4000-8000-000000000003",
      "nombre": "Encargado de Operaciones"
    },
    "mision": {
      "id": "60000000-0000-4000-8000-000000000001",
      "codigo": "MIS-2026-0001",
      "titulo": "Entrega de frazadas y techumbre en Sector Collico",
      "estado": "DESPACHADA",
      "tipoMision": "RECUPERACION"
    },
    "patrulla": {
      "id": "50000000-0000-4000-8000-000000000001",
      "nombre": "Patrulla Verificadora Alfa",
      "estado": "EN_RECUPERACION"
    },
    "recursos": [
      {
        "recursoId": "80000000-0000-4000-8000-000000000001",
        "nombre": "Frazadas Térmicas",
        "cantidadAsignada": 10
      }
    ],
    "cantidadInsumosAsignados": 10,
    "totalTiposInsumos": 1,
    "historial": [
      {
        "id": "rec-creacion-70000000-0000-4000-8000-000000000001",
        "tipo": "CREACION",
        "titulo": "Operativo Planificado y Despachado",
        "descripcion": "Familias afectadas por temporal de viento",
        "registradoPor": {
          "id": "00000000-0000-4000-8000-000000000003",
          "nombre": "Encargado de Operaciones"
        },
        "creadoEn": "2026-11-01T10:00:00.000Z"
      }
    ],
    "creadoEn": "2026-11-01T10:00:00.000Z",
    "actualizadoEn": "2026-11-01T10:00:00.000Z",
    "fechaCierre": null,
    "observacionesCierre": null
  }
}
```

#### `404 Not Found` — Operativo inexistente
```json
{
  "message": "Operativo de recuperación con ID '70000000-0000-4000-8000-000000000099' no encontrado."
}
```

---

## 8.3 Detalle de Endpoint: `PATCH /api/eventos-atp/recuperacion/{id}` (HU-74)

Permite al **Encargado de Operaciones** (o Administrador con permiso `recuperacion:editar`) modificar la planificación de un operativo de recuperación activo: descripción de tareas, fecha estimada de término (`fechaEstimadaFin`), dotación de insumos/recursos (`recursos`) y/o patrulla verificadora asignada (`patrullaId`).

### Reglas de Negocio Aplicadas
- **Bloqueo por estado culminado:** Si el operativo se encuentra en estado `COMPLETADA` o `CANCELADA`, la edición es rechazada con `409 Conflict`.
- **Auditoría de edición:** Toda actualización persiste `actualizado_en` y `actualizado_por_id` con el UUID del usuario autenticado.
- **Reasignación diferencial de recursos:** Si se envía `recursos`, se calcula la diferencia respecto a `recuperacion_recurso`: se devuelve al inventario lo reducido o removido y se descuenta lo agregado/incrementado previa validación de stock (`409 Conflict` si es insuficiente). Si `recursos` se omite, la dotación actual se mantiene intacta.
- **Reasignación de patrulla verificadora (`patrullaId`):**
  - Valida existencia (`404 Not Found`) y disponibilidad (`estado = DISPONIBLE`, `409 Conflict` si está ocupada).
  - Libera la patrulla anterior a `DISPONIBLE` (y a su líder a `disponible`) siempre que no tenga otra misión activa.
  - Asigna la nueva patrulla a la `mision` vinculada (pasándola a `EN_RECUPERACION` y a su líder a `en_mision`) y registra el hito `REASIGNACION_PATRULLA` en `mision_hito`.
- **Sincronización operativa y tiempo real:** Si se modifica `descripcion`, se sincroniza `mision.descripcion`. Tras el commit, se emite `recuperacion:actualizada` (con el detalle actualizado de `patrulla` y `mision`), `mision:asignada` a la nueva patrulla y `mision:reasignada` a la patrulla liberada.
- **Validación temporal:** Si se envía `fechaEstimadaFin` (ISO-8601), no puede ser anterior a `creado_en` (`400 Bad Request`).

### Errores Esperables No Obvios
- `403 Forbidden`: El usuario no posee el permiso `recuperacion:crear` ni `recuperacion:editar` (ni rol `Encargado` / `Administrador`).
- `404 Not Found`: El operativo, la patrulla o alguno de los recursos no existe (o fue eliminado lógicamente).
- `409 Conflict`: El operativo está en estado `COMPLETADA` o `CANCELADA`, la nueva patrulla no está `DISPONIBLE`, un recurso está en `EN_MANTENCION`/`NO_DISPONIBLE`, o no hay stock suficiente para incrementar un recurso solicitado.

---

## 8.4 Detalle de Endpoint: `POST /api/eventos-atp/recuperacion/{id}/cerrar` (HU-75)

Permite al **Encargado de Operaciones** (o Administrador con permiso `recuperacion:cerrar`) decretar la conclusión formal de un operativo de recuperación en estado `EN_EJECUCION`, registrando el resumen de cierre, reintegrando al inventario los remanentes no consumidos y liberando la patrulla verificadora asignada.

### Reglas de Negocio Aplicadas
- **Estado estricto:** Solo permite cerrar operativos en estado `EN_EJECUCION`. Si el operativo está en `PLANIFICADA`, `CANCELADA` o ya `COMPLETADA`, responde `409 Conflict`.
- **Reintegro de inventario (modelo H74):** Dado que la creación (HU-29) y edición (HU-74) descuentan directamente de `recurso.cantidad_inventario` sin incrementar `cantidad_en_uso`, el cierre calcula `remanente = cantidad_asignada - cantidad_consumida` y suma ese remanente a `recurso.cantidad_inventario` mediante `devolverStockRecurso`, recalculando el `estado` del recurso (`DISPONIBLE`, `BAJO_STOCK`, `NO_DISPONIBLE`) y respetando recursos en `EN_MANTENCION`. No se modifica `cantidad_en_uso`.
- **Consumo omitido:** Si `consumos` no incluye un recurso a granel asignado, se asume consumido por completo (`cantidadConsumida = cantidadAsignada`, `remanente = 0`). Los activos individuales (`es_individual = true`) no son consumibles (`cantidadConsumida` debe ser `0`) y se liberan a `DISPONIBLE`.
- **Cierre de misión y liberación de patrulla:** Las misiones activas (`PLANIFICADA`, `DESPACHADA`, `EN_CURSO`) vinculadas al operativo pasan a `COMPLETADA` con `fecha_cierre` y un hito `OPERATIVO_CONCLUIDO` en `mision_hito`. La patrulla pasa a `DISPONIBLE` (y su líder a `disponible`) solo si no tiene otras misiones activas.
- **Trazabilidad:** Persiste `fecha_cierre`, `observaciones_cierre` y `cerrado_por_id` en `recuperacion`, además de `cantidad_consumida`, `cantidad_devuelta` y `devuelto_en` en `recuperacion_recurso`.
- **Tiempo real:** Tras el commit, emite `recuperacion:actualizada` (con `accion: "CERRADA"`) a las salas `sala:encargados`, `encargado` y `mapa`, además de `recurso:actualizado`, `patrulla:actualizada` y `mision:actualizada`.

### Errores Esperables No Obvios
- `400 Bad Request`: `resumenCierre` ausente o menor a 10 caracteres, `recursoId` duplicado o ajeno al operativo, `cantidadConsumida > cantidadAsignada`, o intento de reportar consumo `> 0` en un activo individual.
- `403 Forbidden`: El usuario no posee el permiso `recuperacion:cerrar`.
- `409 Conflict`: El operativo no se encuentra en estado `EN_EJECUCION` (incluye reintento sobre operativo ya `COMPLETADA`).

> Trazabilidad UI (`sgrai-web`): El botón **"Declarar Concluido"** y su modal de confirmación en el drawer de detalle consumen este endpoint.

---

## 9. Detalle de Endpoint: `POST /api/eventos-atp/prevencion` (HU-30)

Permite al **Encargado de Operaciones** (o Administrador) registrar un nuevo Evento de Prevención georreferenciado sobre un punto crítico o mediante coordenadas libres en una delegación de Valdivia, asignando recursos logísticos opcionales y despachando de manera atómica una misión a una patrulla verificadora disponible.

### Cabeceras Requeridas

| Cabecera | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `Authorization` | `string` | Sí | Token Bearer JWT institucional (`Bearer <token>`). El usuario debe tener rol `ENCARGADO` o `ADMIN`, o poseer el permiso `prevencion:eventos:crear`. |

### Cuerpo de la Petición (Request Body JSON)

```json
{
  "nombre": "Inspección preventiva y limpieza de colectores en Angachilla",
  "descripcion": "Monitoreo preventivo del caudal e inspección de alcantarillas por alerta de temporal.",
  "sector": "Humedal Angachilla",
  "direccionTexto": "Pasaje Los Robles s/n con Av. Simpson",
  "prioridad": "ALTA",
  "delegacionId": "30000000-0000-4000-8000-000000000001",
  "puntoCriticoId": "40000000-0000-4000-8000-000000000001",
  "latitud": -39.8456,
  "longitud": -73.2389,
  "patrullaId": "50000000-0000-4000-8000-000000000001",
  "recursos": [
    {
      "recursoId": "00000000-0000-4000-8000-000000000001",
      "cantidad": 5
    }
  ]
}
```

#### Descripción de Campos

| Campo | Tipo | Requerido | Descripción / Regla de Negocio |
|---|---|---|---|
| `nombre` | `string` | Sí | Nombre o título descriptivo de la operación preventiva (3-150 caracteres). |
| `descripcion` | `string` | Sí | Detalle e instrucciones de la labor en terreno (5-1000 caracteres). **Obligatorio por regla de negocio**. |
| `sector` | `string` | No | Nombre del sector, población o villa en Valdivia. |
| `direccionTexto` | `string` | No | Dirección o punto de referencia en terreno. |
| `prioridad` | `string` | No | Nivel de urgencia (`BAJA`, `MEDIA`, `ALTA`, `CRITICA`). Default: `MEDIA`. |
| `delegacionId` | `UUID` | Sí | Delegación municipal responsable (`Norte`, `Sur`, `Costa` o `Calle Calle`). |
| `puntoCriticoId` | `UUID` | No | Identificador opcional si la prevención se realiza sobre un punto crítico preexistente. |
| `latitud` | `number` | Sí | Coordenada latitud en formato WGS84 (-90 a 90). |
| `longitud` | `number` | Sí | Coordenada longitud en formato WGS84 (-180 a 180). |
| `patrullaId` | `UUID` | Sí | Identificador de la patrulla verificadora. **Debe estar en estado `DISPONIBLE`**. |
| `recursos` | `array` | No | Arreglo de insumos o herramientas del inventario asignados a la patrulla. Default: `[]`. |

---

### Respuestas HTTP

#### `201 Created` — Evento Creado y Misión Despachada
```json
{
  "message": "Evento de prevención creado y patrulla despachada exitosamente.",
  "data": {
    "id": "70000000-0000-4000-8000-000000000001",
    "codigo": "PREV-2026-0001",
    "nombre": "Inspección preventiva y limpieza de colectores en Angachilla",
    "descripcion": "Monitoreo preventivo del caudal e inspección de alcantarillas por alerta de temporal.",
    "sector": "Humedal Angachilla",
    "direccionTexto": "Pasaje Los Robles s/n con Av. Simpson",
    "prioridad": "ALTA",
    "estado": "PLANIFICADA",
    "latitud": -39.8456,
    "longitud": -73.2389,
    "puntoCritico": {
      "id": "40000000-0000-4000-8000-000000000001",
      "codigo": "PC-ANG-01",
      "nombre": "Sector Humedal Angachilla"
    },
    "delegacion": {
      "id": "30000000-0000-4000-8000-000000000001",
      "codigo": "DEL-SUR",
      "nombre": "Delegación Municipal Sur"
    },
    "mision": {
      "id": "60000000-0000-4000-8000-000000000001",
      "codigo": "MIS-2026-0001",
      "titulo": "Inspección preventiva y limpieza de colectores en Angachilla",
      "estado": "DESPACHADA",
      "tipoMision": "PREVENCION"
    },
    "patrulla": {
      "id": "50000000-0000-4000-8000-000000000001",
      "nombre": "Patrulla Verificadora Alfa",
      "estado": "EN_PREVENCION"
    },
    "recursos": [
      {
        "recursoId": "00000000-0000-4000-8000-000000000001",
        "nombre": "Sacos de Arena 25kg",
        "cantidadAsignada": 5
      }
    ],
    "creadoPorId": "00000000-0000-4000-8000-000000000001",
    "creadoEn": "2026-10-05T03:00:00.000Z",
    "actualizadoEn": "2026-10-05T03:00:00.000Z"
  }
}
```

#### `400 Bad Request` — Datos de Entrada Inválidos
```json
{
  "message": "Datos de entrada inválidos para el evento de prevención.",
  "errors": [
    {
      "campo": "descripcion",
      "mensaje": "La descripción debe tener al menos 5 caracteres"
    }
  ]
}
```

#### `401 Unauthorized` — Token Inválido o Ausente
```json
{
  "message": "Token de sesión inválido o expirado."
}
```

#### `403 Forbidden` — Sin Permiso RBAC
```json
{
  "message": "Acceso denegado. Se requiere el permiso 'prevencion:eventos:crear'."
}
```

#### `404 Not Found` — Entidad no encontrada
```json
{
  "message": "La patrulla verificadora indicada no fue encontrada."
}
```

#### `409 Conflict` — Patrulla no disponible o Stock Insuficiente
```json
{
  "message": "La patrulla \"Patrulla Verificadora Alfa\" no está disponible para asignación (estado actual: EN_VERIFICACION)."
}
```

---

## 8. Eventos en Tiempo Real (Socket.io)

### Evento: `prevencion:creada` (HU-30)
Emitido automáticamente tras el registro exitoso de un evento de prevención hacia las siguientes salas:
- `sala:encargados` y `encargado`: Actualización en vivo del listado de misiones preventivas.
- `mapa`: Visualización inmediata del nuevo marcador preventivo en el mapa interactivo.
- `patrulla:<patrullaId>` y `sala:patrulla:<patrullaId>`: Notificación a la patrulla en terreno.

### Evento: `punto_critico:actualizado` (HU-55)
Emitido automáticamente tras la edición o reubicación de un punto crítico hacia las salas `"encargado"`, `"supervisor"` y `"administrador"`.

### Evento: `punto_critico:eliminado` (HU-56)
Emitido automáticamente tras un borrado lógico de punto crítico hacia las salas `"encargado"` y `"supervisor"`, así como por difusión general.## 10. Eventos de Tiempo Real (Socket.io)

### Evento: `punto_critico:creado`

Emitido automáticamente tras el registro exitoso de un nuevo punto crítico hacia las salas `"encargado"`, `"supervisor"` y `"administrador"`.

* **Consumo en Frontend:**
```typescript
socket.on("punto_critico:creado", (nuevoPunto) => {
  // 1. Agregar nuevo marcador en el mapa cartográfico
  mapa.agregarMarcador(nuevoPunto);
  // 2. Insertar fila en la tabla de puntos críticos
  tabla.agregarFila(nuevoPunto);
});
```

### Evento: `punto_critico:actualizado`

Emitido automáticamente tras una actualización exitosa de características o coordenadas hacia las salas `"encargado"`, `"supervisor"` y `"administrador"`.

* **Payload:**
```json
{
  "id": "40000000-0000-4000-8000-000000000001",
  "codigo": "PC-ANG-01",
  "nombre": "Sector Humedal Angachilla - Pasaje Los Robles",
  "descripcion": "Zona baja con riesgo de anegamiento por desborde fluvial",
  "tipoRiesgo": "Inundación y anegamiento",
  "prioridad": "ALTA",
  "activo": true,
  "estadoTexto": "Activo",
  "latitud": -39.8456,
  "longitud": -73.2389,
  "delegacion": {
    "id": "30000000-0000-4000-8000-000000000001",
    "codigo": "DEL-SUR",
    "nombre": "Delegación Municipal Sur"
  },
  "creadoEn": "2026-06-15T12:00:00.000Z",
  "actualizadoEn": "2026-10-04T19:00:00.000Z",
  "actualizadoPorId": "00000000-0000-4000-8000-000000000001"
}
```

* **Consumo en Frontend:**
```typescript
socket.on("punto_critico:actualizado", (puntoActualizado) => {
  // 1. Actualizar el marcador en el mapa cartográfico
  mapa.actualizarMarcador(puntoActualizado);
  // 2. Actualizar la fila en la tabla
  tabla.actualizarFila(puntoActualizado);
});
```

### Evento: `punto_critico:eliminado`

Emitido automáticamente tras un borrado lógico exitoso hacia las salas `"encargado"`, `"supervisor"` y difusión general.

* **Payload:**
```json
{
  "id": "40000000-0000-4000-8000-000000000001",
  "codigo": "PC-ANG-01",
  "nombre": "Sector Humedal Angachilla - Pasaje Los Robles",
  "eliminadoPorId": "00000000-0000-4000-8000-000000000001",
  "eliminadoEn": "2026-10-04T00:30:00.000Z"
}
```

* **Consumo en Frontend:**
```typescript
socket.on("punto_critico:eliminado", ({ id }) => {
  // 1. Remover el marcador Leaflet del mapa interactivo
  mapa.removerMarcadorPuntoCritico(id);
  // 2. Retirar la fila de la tabla de puntos críticos en vivo
  tablaPuntosCriticos.removerFila(id);
});
```

### Evento: `recuperacion:creada`

Al completar exitosamente la transacción de creación del evento, el backend emite:

* **Evento:** `recuperacion:creada`
* **Salas:** `"sala:encargados"`, `"encargado"`, `"mapa"`
* **Payload:** Objeto idéntico a la propiedad `data` de la respuesta `201 Created`.
* **Propósito en Frontend (`sgrai-web`):**
  - Actualizar inmediatamente el mapa interactivo (añadiendo el nuevo marcador del evento con sus coordenadas).
  - Actualizar la tabla de misiones en curso y la lista de patrullas disponibles/ocupadas sin requerir recargar la página.

### Evento: `recuperacion:actualizada`

Al editar la planificación (`PATCH /api/eventos-atp/recuperacion/{id}`) o concluir formalmente un operativo de recuperación (`POST /api/eventos-atp/recuperacion/{id}/cerrar`), el backend emite:

* **Evento:** `recuperacion:actualizada`
* **Salas:** `"sala:encargados"`, `"encargado"`, `"mapa"` (tanto en instancia directa como vía respaldo Redis).
* **Payload:** Objeto `evento` actualizado (al cerrar incluye `accion: "CERRADA"`, `estado: "COMPLETADA"`, `fechaCierre`, `observacionesCierre` y `cerradoPorId`).
* **Propósito en Frontend (`sgrai-web` / `sgrai-pwa`):**
  - Reflejar en vivo los cambios de descripción, fecha estimada de término, dotación de recursos asignados o transición a `COMPLETADA`.

### Evento: `prevencion:creada`

Al completar exitosamente la transacción de creación del evento preventivo, el backend emite:

* **Evento:** `prevencion:creada`
* **Salas:** `"sala:encargados"`, `"encargado"`, `"mapa"`, `"patrulla:<patrullaId>"`
* **Payload:** Objeto idéntico a la propiedad `data` de la respuesta `201 Created`.
* **Propósito en Frontend (`sgrai-web`):**
  - Renderizar en vivo el nuevo marcador de prevención en el mapa territorial.
  - Actualizar el estado de la patrulla a `EN_PREVENCION` en el visor de recursos.
  - Reflejar la nueva misión despachada en el centro de mando.

### Evento: `asistencia_social:creada`

Al registrar exitosamente un evento excepcional de asistencia social (H28) o al derivar un incidente resuelto hacia Asistencia Social (HU-25), el backend emite:

* **Evento:** `asistencia_social:creada`
* **Salas:** `"asistente_social"`, `"encargado"`, `"sala:encargados"`, `"centro_mando"`, `"administrador"` mediante emisión única multi-sala deduplicada en Socket.io y por sala en Redis Pub/Sub (sin difusión global para proteger PII ciudadana).
* **Payload:** Objeto completo del evento social (`EventoAsistenciaSocialResponse`, incluyendo `incidenteId` e `incidenteCodigo` si proviene de HU-25).
* **Propósito en Frontend (`sgrai-web`):**
  - Incorporar de forma inmediata el nuevo caso asignado o pendiente en las bandejas de `encargado` y `asistente_social`.
  - Notificar en tiempo real para iniciar el levantamiento de la Ficha Básica de Emergencia (FIBE) en la DGRD sin recargar la página.

### Evento: `asistencia_social:actualizada`

Al cerrar formalmente un caso de asistencia social (`PATCH /api/eventos-atp/asistencia-social/{id}`), el backend emite:

* **Evento:** `asistencia_social:actualizada`
* **Salas:** `"asistente_social"`, `"centro_mando"`, `"sala:encargados"`, `"encargado"` y `"administrador"` (emisión multi-sala sin broadcast global, con Redis Pub/Sub cuando no hay servidor Socket.io local).
* **Payload:** Objeto del caso actualizado (idéntico a la propiedad `data` del `PATCH`), incluyendo `estado: "FINALIZADO"`, `fechaCierre` y `observacionesCierre`.
* **Propósito en Frontend (`sgrai-web`):**
  - Actualizar el indicador visual del caso a **FINALIZADO** en la tabla sin recargar.
  - Reflejar el cierre en el Centro de Mando y en las vistas de Asistencia Social abiertas.

---

## 9. Detalle de Endpoints: Asistencia Social y FIBE (H28 / H31)

### 9.1 `POST /api/eventos-atp/asistencia-social`

Permite al rol **Encargado** (o Administrador) registrar un caso excepcional que requiere levantamiento urgente de la Ficha Básica de Emergencia (FIBE), **sin necesidad de que provenga de un incidente formal previo**.

#### Reglas de Negocio Aplicadas
- **Desglose familiar opcional y descarte de aproximación (`detallesEvaluacion`):** El cliente puede enviar una estimación aproximada (`personasAfectadas`, `familiasAfectadas`) o bien incluir el objeto estructurado `detallesEvaluacion` homologado con H38/H39. Si `detallesEvaluacion.familias` contiene 1 o más hogares, el servidor recalcula autoritativamente todos los totales demográficos (`familiasAfectadas`, `nucleoFamiliarTotal`, niños, adultos mayores, discapacidad, electrodependientes y mascotas) y **sobrescribe `personasAfectadas` y `familiasAfectadas`**, descartando la estimación aproximada previa.
- **Asignación opcional inmediata al crear (`asistenteSocialId`, Opción A H31):** Si se envía un `asistenteSocialId` válido, la creación se ejecuta atómicamente validando que el usuario exista (`404 Not Found`), esté activo con rol `ASISTENTE_SOCIAL` y en estado `disponible` (`409 Conflict`), registrando el evento directamente en estado `ASIGNADO`.

#### Cabeceras Requeridas
| Cabecera | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `Authorization` | `Bearer <token>` | Sí | Token Bearer del Encargado o Administrador con permiso `asistencia_social:crear`. |

#### Cuerpo de la Petición (Request Body)
```json
{
  "descripcion": "Familia de 5 integrantes con vivienda inundada por desborde secundario fuera de radio de incidente.",
  "tipoAfectacion": "VIVIENDA_ANEGADA",
  "direccionTexto": "Calle Los Alerces 1420, Sector Collico",
  "latitud": -39.8234,
  "longitud": -73.2189,
  "personasAfectadas": 5,
  "familiasAfectadas": 1,
  "prioridad": "ALTA",
  "contactoNombre": "María González",
  "contactoTelefono": "+56912345678",
  "contactoRut": "12.345.678-9",
  "delegacionId": "30000000-0000-4000-8000-000000000001",
  "asistenteSocialId": null,
  "detallesEvaluacion": {
    "nivelCompromisoVivienda": "MODERADO",
    "danosEstimados": "Ingreso de agua en dormitorio principal",
    "familias": [
      {
        "referencia": "Hogar González",
        "nucleoFamiliarTotal": 5,
        "cantidadNinos": 2,
        "cantidadAdultosMayores": 0,
        "personasDiscapacitadas": 1,
        "personasElectrodependientes": 0,
        "mascotasAfectadas": 0,
        "nivelCompromisoVivienda": "MODERADO"
      }
    ]
  }
}
```

#### Respuestas HTTP
* **`201 Created`:**
```json
{
  "message": "Evento de asistencia social registrado exitosamente.",
  "data": {
    "id": "70000000-0000-4000-8000-000000000001",
    "codigo": "AS-2026-0001",
    "descripcion": "Familia de 5 integrantes con vivienda inundada por desborde secundario...",
    "tipoAfectacion": "VIVIENDA_ANEGADA",
    "personasAfectadas": 5,
    "familiasAfectadas": 1,
    "direccionTexto": "Calle Los Alerces 1420, Sector Collico",
    "latitud": -39.8234,
    "longitud": -73.2189,
    "prioridad": "ALTA",
    "estado": "PENDIENTE",
    "contactoNombre": "María González",
    "contactoTelefono": "+56912345678",
    "contactoRut": "12.345.678-9",
    "delegacionId": "30000000-0000-4000-8000-000000000001",
    "delegacionNombre": "Delegación Municipal Costa",
    "incidenteId": null,
    "asistenteSocialId": null,
    "asistenteSocialNombre": null,
    "detallesEvaluacion": {
      "familias": [
        {
          "referencia": "Hogar González",
          "nucleoFamiliarTotal": 5,
          "cantidadNinos": 2,
          "cantidadAdultosMayores": 0,
          "personasDiscapacitadas": 1,
          "personasElectrodependientes": 0,
          "mascotasAfectadas": 0,
          "nivelCompromisoVivienda": "MODERADO"
        }
      ],
      "familiasAfectadas": 1,
      "nucleoFamiliarTotal": 5,
      "cantidadNinos": 2,
      "cantidadAdultosMayores": 0,
      "personasDiscapacitadas": 1,
      "personasElectrodependientes": 0,
      "mascotasAfectadas": 0,
      "nivelCompromisoVivienda": "MODERADO",
      "danosEstimados": "Ingreso de agua en dormitorio principal"
    },
    "creadoPor": {
      "id": "00000000-0000-4000-8000-000000000003",
      "nombre": "Encargado de Operaciones"
    },
    "asignadoPor": null,
    "asignadoEn": null,
    "creadoEn": "2026-10-05T12:00:00.000Z",
    "actualizadoEn": "2026-10-05T12:00:00.000Z"
  }
}
```

* **`400 Bad Request`:** Coordenadas fuera de rango, campos obligatorios vacíos (`descripcion`, `direccionTexto`, `latitud`, `longitud`) o inconsistencia en `detallesEvaluacion.familias` (`cantidadNinos + cantidadAdultosMayores > nucleoFamiliarTotal`).
* **`401 Unauthorized`:** Cabecera de autenticación `Authorization: Bearer <token>` ausente o inválida.
* **`403 Forbidden`:** Usuario no posee permiso `asistencia_social:crear`.
* **`404 Not Found`:** El `asistenteSocialId`, `delegacionId`, `incidenteId` o `eventoAtpId` especificado no existe.
* **`409 Conflict`:** El usuario indicado en `asistenteSocialId` no posee rol `ASISTENTE_SOCIAL` activo o no se encuentra en estado `disponible`.

---

### 9.2 `GET /api/eventos-atp/asistencia-social`

Consulta los eventos de asistencia social con filtros de estado, delegación, prioridad operativa y paginación. Diseñado específicamente para alimentar el **panel de eventos pendientes** previo a la asignación de Asistentes Sociales.

#### Query Params
| Parámetro | Tipo | Requerido | Default | Descripción |
|---|---|---|---|---|
| `pagina` | `number` | No | `1` | Número de página (inicia en 1). |
| `limite` | `number` | No | `10` | Cantidad de elementos por página (máx. 100). |
| `estado` | `string` | No | - | Filtra por estado (`PENDIENTE`, `ASIGNADO`, `EN_EVALUACION_FIBE`, `FINALIZADO`). |
| `delegacionId` | `UUID` | No | - | Filtra por identificador de delegación municipal. |
| `prioridad` | `string` | No | - | Filtra por prioridad (`BAJA`, `MEDIA`, `ALTA`, `CRITICA`). |
| `busqueda` | `string` | No | - | Búsqueda insensible a mayúsculas por código, descripción, dirección o contacto. |

#### Respuestas HTTP
* **`200 OK`:**
```json
{
  "data": [
    {
      "id": "70000000-0000-4000-8000-000000000001",
      "codigo": "AS-2026-0001",
      "descripcion": "Familia de 4 integrantes con vivienda inundada...",
      "tipoAfectacion": "VIVIENDA_ANEGADA",
      "personasAfectadas": 4,
      "familiasAfectadas": 1,
      "direccionTexto": "Calle Los Alerces 1420, Sector Collico",
      "latitud": -39.8234,
      "longitud": -73.2189,
      "prioridad": "ALTA",
      "estado": "PENDIENTE",
      "fechaCierre": null,
      "observacionesCierre": null,
      "contactoNombre": "María González",
      "contactoTelefono": "+56912345678",
      "contactoRut": "12.345.678-9",
      "delegacionId": "30000000-0000-4000-8000-000000000001",
      "delegacionNombre": "Delegación Municipal Costa",
      "incidenteId": null,
      "asistenteSocialId": null,
      "asistenteSocialNombre": null,
      "detallesEvaluacion": null,
      "creadoPor": {
        "id": "00000000-0000-4000-8000-000000000003",
        "nombre": "Encargado de Operaciones"
      },
      "creadoEn": "2026-10-05T12:00:00.000Z",
      "actualizadoEn": "2026-10-05T12:00:00.000Z"
    }
  ],
  "total": 1,
  "pagina": 1,
  "limite": 10,
  "totalPaginas": 1
}
```

---

### 9.3 `PATCH /api/eventos-atp/asistencia-social/{id}` (H72)

Cierra formalmente un caso de asistencia social que se encuentra en evaluación FIBE. La finalización consolida el expediente social y **no modifica** el estado de los incidentes operativos vinculados.

#### Reglas de Negocio

1. **Control de acceso:** requiere el permiso **`asistencia_social:fibe:gestionar`**. Un usuario con rol **Asistente Social** solo puede cerrar casos cuyo `asistente_social_id` coincida con su propio usuario; Administrador y Encargado conservan alcance global. La violación de alcance responde `403 Forbidden`.
2. **Transición única:** solo se permite `EN_EVALUACION_FIBE` → `FINALIZADO`. Cualquier otro estado responde `409 Conflict` con `codigo: "ESTADO_NO_FINALIZABLE"` y `detalles.estadoActual`.
3. **Persistencia atómica y auditoría:** actualiza `estado = 'FINALIZADO'`, `fecha_cierre = CURRENT_TIMESTAMP`, `observaciones_cierre` (opcional), `actualizado_por_id` y `actualizado_en = CURRENT_TIMESTAMP` dentro de una transacción con bloqueo `FOR UPDATE`. Libera al asistente titular a `disponible` solo si no conserva otros casos activos.
4. **Registro inexistente:** si el caso no existe o fue eliminado lógicamente responde `404 Not Found`.
5. **Tiempo real:** tras el commit emite `asistencia_social:actualizada` hacia `asistente_social`, `centro_mando`, `sala:encargados`, `encargado` y `administrador` (emisión multi-sala sin broadcast global). Un fallo del transporte no revierte el cierre ni altera el `200`.
6. **Cuerpo polivalente:** el mismo `PATCH` se usa para asignar (`asistenteSocialId`) o cerrar (`estado`). Enviar ambos o ninguno responde `400 Bad Request`.

#### Cabeceras Requeridas

| Cabecera | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `Authorization` | `Bearer <token>` | Sí | Token del usuario con permiso `asistencia_social:fibe:gestionar`. |

#### Cuerpo de la Petición (JSON Body)

| Campo | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `estado` | `"FINALIZADO"` | Sí | Estado objetivo del cierre. |
| `observacionesCierre` | `string` | No | Resumen del dictamen final. Máximo 2000 caracteres. |

```json
{
  "estado": "FINALIZADO",
  "observacionesCierre": "Se completa la evaluación FIBE en terreno y se consolida el expediente en el archivo DGRD."
}
```

#### Respuestas HTTP

* **`200 OK`:**
```json
{
  "message": "Caso de asistencia social finalizado exitosamente.",
  "data": {
    "id": "70000000-0000-4000-8000-000000000001",
    "codigo": "AS-2026-0001",
    "estado": "FINALIZADO",
    "fechaCierre": "2026-11-20T15:30:00.000Z",
    "observacionesCierre": "Se completa la evaluación FIBE en terreno y se consolida el expediente en el archivo DGRD.",
    "actualizadoEn": "2026-11-20T15:30:00.000Z"
  }
}
```

* **`400 Bad Request`:** UUID inválido, JSON inválido, cuerpo sin `estado`/`asistenteSocialId` o con ambos, `estado` distinto de `FINALIZADO` u `observacionesCierre` superior a 2000 caracteres.
* **`401 Unauthorized`:** sin `Authorization: Bearer <token>` válido. `X-User-Id` no se acepta como autenticación.
* **`403 Forbidden`:** sin permiso `asistencia_social:fibe:gestionar` o, para Asistente Social, caso asignado a otro profesional.
* **`404 Not Found`:** caso inexistente o eliminado lógicamente.
* **`409 Conflict`:** el caso no está en `EN_EVALUACION_FIBE`.
```json
{
  "statusCode": 409,
  "error": "Conflict",
  "codigo": "ESTADO_NO_FINALIZABLE",
  "message": "El caso social 'AS-2026-0001' se encuentra en estado 'PENDIENTE' y no puede finalizarse. Solo se permite el cierre desde 'EN_EVALUACION_FIBE'.",
  "detalles": { "estadoActual": "PENDIENTE" }
}
```

## Detalle de Endpoint: `GET /api/eventos-atp/prevencion` (H76 — Estándar H34)

Retorna el listado paginado de eventos y misiones preventivas activas (excluyendo registros con borrado lógico `activo = false` o `eliminado_en IS NOT NULL`), incluyendo delegación municipal, estado, unidad a cargo (patrulla verificadora o cuadrilla), fechas operativas, recursos asignados y detalle georreferenciado PostGIS del punto crítico asociado.

### Reglas de Negocio Aplicadas
- **Despacho preventivo sin incidente previo** (`GEMINI.md` §6): Los eventos preventivos pueden existir vinculados a un punto crítico (`prevencion`) o mediante coordenadas libres sin incidente formal previo.
- **Control de Acceso (RBAC):** Requiere permiso `prevencion:eventos:leer` (asignado a `Administrador`, `Encargado` y `Supervisor`).
- **Estándar H34 (`docs/api/estandar-filtros-listados.md`):** Paginación mediante `page` (default `1`) y `limit` (default `20`, máximo `100`), devolviendo `data` y `meta`.
- **Lista vacía:** Si no hay registros coincidentes, responde `200 OK` con `data: []` y `meta.total: 0`.

### Parámetros de Consulta (Query Params)

| Parámetro | Tipo | Requerido | Default | Descripción |
|---|---|---|---|---|
| `page` | `number` | No | `1` | Número de página (1-indexed). |
| `limit` | `number` | No | `20` | Cantidad de elementos por página (máximo `100`). |
| `delegacionId` | `UUID` | No | - | Filtra por UUID de la delegación municipal asignada. |
| `estado` | `string` | No | - | Filtra por estado operativo (`PLANIFICADA`, `EN_CURSO`, `COMPLETADA`, `CANCELADA`). |
| `busqueda` | `string` | No | - | Búsqueda case-insensitive sobre código, nombre, sector o código/nombre del punto crítico asociado. |

### Errores Esperables
- `400 Bad Request`: `delegacionId` no es un UUID válido, `estado` fuera del enum permitido, o parámetros de paginación fuera de rango.
- `401 Unauthorized`: Cabecera de autenticación ausente o token inválido.
- `403 Forbidden`: El usuario autenticado no posee el permiso `prevencion:eventos:leer`.


---

## Detalle de Endpoint: `PATCH /api/eventos-atp/prevencion/{id}` (H77)

Permite al Encargado modificar las tareas planificadas (`descripcion`), nombre (`nombre`), prioridad territorial (`prioridad`), fecha estimada de finalización (`fechaEstimadaFin`) y recursos materiales vinculados (`recursos`) de un evento de prevención activo ante alertas meteorológicas o cambios operacionales.

### Reglas de Negocio Aplicadas
- **Control de Acceso (RBAC):** Requiere permiso `prevencion:eventos:crear` (`401 Unauthorized` / `403 Forbidden`).
- **Restricción de Estado (`409 Conflict`):** La edición está bloqueada si el evento se encuentra en estado `COMPLETADA` o `CANCELADA`, o si fue desactivado lógicamente (`activo = false`). Solo son editables eventos activos en estado `PLANIFICADA` o `EN_EJECUCION`.
- **Reasignación Diferencial de Recursos e Inventario:** Si se envía el arreglo `recursos`, el sistema calcula el *delta* respecto a los recursos actualmente asignados en `evento_prevencion_recurso`: devuelve stock a bodega para recursos removidos o reducidos, y valida disponibilidad con bloqueo transaccional (`FOR UPDATE`) antes de descontar incrementos (`409 Conflict` si el stock es insuficiente). Si se omite `recursos`, las asignaciones actuales no se alteran; enviar `recursos: []` desvincula todos los materiales devolviendo su stock.
- **Sincronización con Misión y Tiempo Real:** Los cambios en `nombre`, `descripcion` y `prioridad` se sincronizan con la misión táctica asociada (`mision.evento_prevencion_id`), y tras el commit se emite el evento Socket.io `"prevencion:actualizada"` a las salas operativas (`sala:encargados`, `encargado`, `mapa` y sala de la patrulla asignada).
- **Auditoría:** Cada actualización registra `actualizado_en` y `actualizado_por_id` con el UUID del usuario autenticado.

### Errores Esperables
- `400 Bad Request`: `id` no es UUID válido, cuerpo JSON malformado, payload vacío (sin campos a actualizar) o validaciones Zod fallidas.
- `401 Unauthorized`: Cabecera de autenticación ausente o token inválido.
- `403 Forbidden`: El usuario autenticado no posee el permiso `prevencion:eventos:crear`.
- `404 Not Found`: El evento de prevención o alguno de los recursos solicitados no existe (o fue eliminado).
- `409 Conflict`: El evento se encuentra en estado `COMPLETADA`, `CANCELADA` o `activo = false`, o bien no existe stock suficiente en bodega para incrementar un recurso.

---

## 11. Detalle de Endpoint: `POST /api/eventos-atp` (H61)

Registra el marco oficial de un **Evento de Alerta Temprana Preventiva** y su alcance territorial. El evento queda disponible de inmediato para la coordinación operativa y la visualización cartográfica.

### Reglas de Negocio del Endpoint

1. **Control de acceso:** requiere un usuario autenticado con rol **Administrador** o el permiso explícito **`eventos_atp:crear`**. La validación se realiza con `validarAccesoRoles(usuarioId, [PERMISO_CREAR_EVENTO_ATP], "Acceso denegado. Se requiere el perfil de Administrador o el permiso eventos_atp:crear.")`.
2. **Estado inicial:** todo evento nuevo se persiste como **`ACTIVO`**; el cliente no puede enviar otro estado.
3. **Código único:**
   - Si se omite `codigo` (o se envía vacío, en blanco o `null`), el backend genera el correlativo anual `ATP-AAAA-####` (ej. `ATP-2026-0001`).
   - Si se envía manualmente, se normaliza a mayúsculas, debe cumplir `^[A-Za-z0-9-]+$` y ser único. Un duplicado retorna `409 Conflict`.
   - La generación automática usa un advisory lock por año y considera **solo** los códigos con sufijo numérico de al menos cuatro dígitos (`^ATP-AAAA-[0-9]{4,}$`), de modo que códigos manuales como `ATP-2026-MAYO` o `ATP-2026-99` no alteran la secuencia.
   - La unicidad se verifica **dentro de la misma transacción** (advisory lock por código) y la violación `SQLSTATE 23505` sobre `evento_atp_codigo_key` se traduce a `409 Conflict` en lugar de `500 Internal Server Error`. Si el código manual usa el formato `ATP-AAAA-####`, se toma primero el lock anual compartido con la generación automática para evitar colisiones en concurrencia.
4. **Alcance territorial:** `delegacionIds` es opcional. Un arreglo vacío u omitido representa alcance comunal centralizado. Se permiten una, varias o ninguna delegación, sin duplicados.
5. **Validación de delegaciones:** todos los UUID enviados deben existir **y estar activos** (`delegacion.activo = true`) en la tabla `delegacion`; la comprobación se ejecuta dentro de la misma transacción de inserción. De lo contrario se retorna `400 Bad Request` con el listado de IDs faltantes.
6. **Vigencia:** `fechaTermino` debe ser mayor o igual a `fechaInicio`. Ambas fechas deben cumplir el formato ISO-8601 estricto `YYYY-MM-DDTHH:mm[:ss[.sss]][Z|±HH:mm]` con **fecha calendario real** (se rechazan textos arbitrarios como `"abc 1"`, fechas sin hora como `"2026"` y fechas inexistentes como `"2026-02-30"`). Se normalizan a `Date` en la capa de servicio.
7. **Transacción:** el evento (`evento_atp`) y sus delegaciones (`evento_atp_delegacion`) se insertan en una única transacción PostgreSQL. Si falla cualquier inserción, se revierte todo el conjunto.
8. **Auditoría:** se registra `creado_por_id` con el UUID del usuario autenticado.
9. **Tiempo real:** tras el commit se emite `evento_atp:creado` **exclusivamente** a las salas `sala:encargados`, `encargado`, `supervisor`, `mapa`, `admin` y `administrador` (sin broadcast global ni entregas duplicadas).

### Cabeceras Requeridas

| Cabecera | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `Authorization` | `Bearer <token>` | Sí | Token de sesión del usuario Administrador o portador del permiso `eventos_atp:crear`. |

### Cuerpo de la Petición (JSON Body)

| Campo | Tipo | Obligatorio | Reglas |
|---|---|---|---|
| `codigo` | `string` | No | 3–30 caracteres, solo letras, números y guiones. Si se omite, se envía vacío o `null`, se autogenera `ATP-AAAA-####`. |
| `nombre` | `string` | Sí | 3–150 caracteres. |
| `descripcion` | `string` | Sí | 10–2.000 caracteres. |
| `tipoAmenaza` | `string` | Sí | `METEOROLOGICA`, `MAREJADAS`, `REMOCION_EN_MASA`, `INUNDACION`, `INCENDIO_FORESTAL`, `SISMICA` u `OTRO`. |
| `nivelAlerta` | `string` | Sí | `VERDE`, `AMARILLA` o `ROJA`. |
| `fechaInicio` | `string` | Sí | ISO-8601 estricto `YYYY-MM-DDTHH:mm[:ss[.sss]][Z|±HH:mm]` con fecha calendario real. |
| `fechaTermino` | `string` | Sí | Mismo formato ISO-8601 estricto; debe ser `>= fechaInicio`. |
| `delegacionIds` | `string[]` | No | UUIDs de delegaciones existentes y activas, sin duplicados. Vacío u omitido = alcance comunal. |

#### Ejemplo de Petición

```http
POST /api/eventos-atp HTTP/1.1
Host: localhost:3001
Authorization: Bearer <token>
Content-Type: application/json

{
  "codigo": "ATP-2026-0001",
  "nombre": "Sistema Frontal Mayo 2026",
  "descripcion": "Sistema frontal con precipitaciones intensas y vientos moderados a fuertes durante 48 horas.",
  "tipoAmenaza": "METEOROLOGICA",
  "nivelAlerta": "AMARILLA",
  "fechaInicio": "2026-05-01T10:00",
  "fechaTermino": "2026-05-03T18:00",
  "delegacionIds": [
    "30000000-0000-4000-8000-000000000001",
    "30000000-0000-4000-8000-000000000003"
  ]
}
```

#### Ejemplo de Petición con Alcance Comunal y Código Automático

```json
{
  "nombre": "Alerta Comunal por Marejadas",
  "descripcion": "Oleaje anormal con riesgo de sobrepaso en el borde costero comunal durante las próximas 24 horas.",
  "tipoAmenaza": "MAREJADAS",
  "nivelAlerta": "ROJA",
  "fechaInicio": "2026-06-10T18:00",
  "fechaTermino": "2026-06-11T18:00"
}
```

### Respuestas HTTP Esperadas

#### `201 Created`

```json
{
  "message": "Evento ATP registrado exitosamente.",
  "data": {
    "id": "50000000-0000-4000-8000-000000000001",
    "codigo": "ATP-2026-0001",
    "nombre": "Sistema Frontal Mayo 2026",
    "descripcion": "Sistema frontal con precipitaciones intensas y vientos moderados a fuertes durante 48 horas.",
    "tipoAmenaza": "METEOROLOGICA",
    "nivelAlerta": "AMARILLA",
    "fechaInicio": "2026-05-01T10:00:00.000Z",
    "fechaTermino": "2026-05-03T18:00:00.000Z",
    "estado": "ACTIVO",
    "delegaciones": [
      {
        "id": "30000000-0000-4000-8000-000000000003",
        "codigo": "DEL_COSTA",
        "nombre": "Delegación Municipal Costa"
      },
      {
        "id": "30000000-0000-4000-8000-000000000001",
        "codigo": "DEL_NORTE",
        "nombre": "Delegación Municipal Norte"
      }
    ],
    "creadoPorId": "00000000-0000-4000-8000-000000000001",
    "creadoEn": "2026-05-01T09:55:00.000Z",
    "actualizadoEn": "2026-05-01T09:55:00.000Z"
  }
}
```

#### `400 Bad Request` — Validación de esquema

```json
{
  "message": "Datos de creación de Evento ATP inválidos.",
  "errors": [
    {
      "campo": "fechaTermino",
      "mensaje": "La fecha y hora de término debe ser mayor o igual a la fecha y hora de inicio"
    }
  ]
}
```

#### `400 Bad Request` — JSON malformado

```json
{
  "message": "El cuerpo de la solicitud no es un JSON válido."
}
```

#### `400 Bad Request` — Delegaciones inexistentes

```json
{
  "message": "Las siguientes delegaciones no existen en el sistema: 30000000-0000-4000-8000-999999999999."
}
```

#### `401 Unauthorized`

```json
{
  "message": "Se requiere cabecera de autenticación Authorization: Bearer <token>."
}
```

#### `403 Forbidden`

```json
{
  "message": "Acceso denegado. Se requiere el perfil de Administrador o el permiso eventos_atp:crear."
}
```

#### `409 Conflict` — Código duplicado

```json
{
  "message": "Ya existe un Evento ATP registrado con el código 'ATP-2026-0001'."
}
```

#### `500 Internal Server Error`

```json
{
  "message": "Error interno del servidor al procesar la creación del Evento ATP."
}
```

### Evento WebSocket: `evento_atp:creado`

Al completar exitosamente la transacción, el backend emite:

- **Evento:** `evento_atp:creado`
- **Salas:** `sala:encargados`, `encargado`, `supervisor`, `mapa`, `admin` y `administrador`. La emisión se realiza en una sola llamada multi-sala, **sin broadcast global** y **sin entregas duplicadas** para los sockets que pertenecen a más de una sala.
- **Payload:** objeto idéntico a la propiedad `data` de la respuesta `201 Created`.
- **Propósito en Frontend (`sgrai-web`):**
  - Incorporar el nuevo evento ATP a los tableros operativos y administrativos sin recargar la página.
  - Actualizar el contexto territorial y el mapa comunal con el nivel de alerta vigente.
  - Notificar a Encargados, Supervisores y Administradores para la coordinación de acciones preventivas.

#### Consumo en Frontend

```typescript
socket.on("evento_atp:creado", (eventoAtp) => {
  // 1. Registrar el evento en el estado global de alertas activas
  alertasAtp.agregar(eventoAtp);
  // 2. Refrescar el indicador de nivel de alerta comunal
  mapa.actualizarNivelAlerta(eventoAtp.nivelAlerta, eventoAtp.delegaciones);
});
```

### Contrato OpenAPI

La ruta y sus esquemas quedan publicados en `GET /openapi.json`:

- Operación: `post` sobre `/api/eventos-atp`.
- Seguridad: `security: [{ bearerAuth: [] }]`.
- Esquemas: `CrearEventoAtpInput`, `EventoAtpResponse` y `CrearEventoAtpResponse`.
- Respuestas documentadas: `201`, `400`, `401`, `403`, `409` y `500`.

---

## 12. Detalle de Endpoint: `GET /api/eventos-atp/recuperacion/{id}` (HU-32)

Permite consultar la ficha completa y consolidada de un evento de recuperación comunal, incluyendo sus coordenadas geográficas, estado operativo, delegación municipal, misiones tácticas desplegadas y el historial de recursos logísticos asignados.

### Cabeceras Requeridas

| Cabecera | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `Authorization` | `string` | Sí | Token Bearer JWT (`Bearer <token>`). Requiere permiso `recuperacion:leer`, `misiones:leer`, `recuperacion:crear`, `misiones:asignar` o `eventos_atp:vincular` (Encargado, Administrador o Supervisor). |

### Respuestas HTTP

#### `200 OK` — Consulta Exitosa
```json
{
  "message": "Detalle del evento de recuperación obtenido exitosamente.",
  "data": {
    "id": "70000000-0000-4000-8000-000000000001",
    "codigo": "REC-2026-0001",
    "nombre": "Entrega de frazadas y techumbre en Sector Collico",
    "descripcion": "Familias afectadas por temporal de viento",
    "sector": "Collico",
    "direccionTexto": "Calle Balmaceda 1245 con Las Palmeras",
    "prioridad": "ALTA",
    "contactoNombre": "Juan Pérez (Presidente JJVV)",
    "contactoTelefono": "+56912345678",
    "latitud": -39.8142,
    "longitud": -73.2459,
    "estado": "PLANIFICADA",
    "eventoAtpId": "50000000-0000-4000-8000-000000000001",
    "familiasAfectadas": 4,
    "delegacion": {
      "id": "30000000-0000-4000-8000-000000000001",
      "codigo": "DEL-SUR",
      "nombre": "Delegación Sur"
    },
    "misiones": [
      {
        "id": "60000000-0000-4000-8000-000000000001",
        "codigo": "MIS-2026-0045",
        "titulo": "Despacho operativo: Entrega de frazadas",
        "estado": "DESPACHADA",
        "tipoMision": "RECUPERACION",
        "patrulla": {
          "id": "50000000-0000-4000-8000-000000000001",
          "nombre": "Patrulla Verificadora Alfa",
          "estado": "EN_RECUPERACION"
        },
        "creadoEn": "2026-10-04T12:30:00.000Z"
      }
    ],
    "recursosAsignados": [
      {
        "id": "90000000-0000-4000-8000-000000000001",
        "recursoId": "80000000-0000-4000-8000-000000000001",
        "nombre": "Frazadas Térmicas",
        "esIndividual": false,
        "cantidadAsignada": 10,
        "misionId": "60000000-0000-4000-8000-000000000001",
        "creadoEn": "2026-10-04T12:30:00.000Z"
      }
    ],
    "creadoPorId": "00000000-0000-4000-8000-000000000003",
    "creadoEn": "2026-10-04T12:00:00.000Z",
    "actualizadoEn": "2026-10-04T12:30:00.000Z"
  }
}
```

---

## 13. Detalle de Endpoint: `POST /api/eventos-atp/recuperacion/{id}/asignar` (HU-32)

Permite al **Encargado de Operaciones** asignar una patrulla verificadora disponible y materiales/herramientas del inventario logístico a un evento de recuperación previamente planificado.

### Reglas de Negocio Aplicadas (§3.6 y Operaciones)

1. **Permiso RBAC:** Requiere estrictamente el permiso `misiones:asignar` (asignado a los roles `Encargado de Operaciones` y `Administrador`).
2. **Bloqueo Transaccional Concurrente (`SELECT ... FOR UPDATE`):**
   - La API bloquea a nivel de fila todos los registros involucrados de la tabla `recurso` dentro de una transacción atómica de Kysely, impidiendo que peticiones concurrentes generen sobregiro de stock (colisiones de carrera).
3. **Insumos a Granel (`es_individual = false`):**
   - Se valida que exista stock disponible real: `cantidad_inventario - cantidad_en_uso >= cantidad_solicitada`.
   - Si no alcanza, la transacción aborta inmediatamente retornando `409 Conflict`.
   - Al confirmar, incrementa `cantidad_en_uso` en la tabla `recurso`. Si el remanente disponible llega a 0, transiciona a `NO_DISPONIBLE`; si es $\le$ `cantidad_minima`, transiciona a `BAJO_STOCK`.
4. **Activos Individuales (`es_individual = true`, vehículos, bombas, motosierras):**
   - La cantidad asignada debe ser exactamente 1 (`400 Bad Request` si es mayor).
   - Se prohíbe la asignación si el activo se encuentra en estado `EN_MANTENCION`, `NO_DISPONIBLE` o `ASIGNADO` (`409 Conflict`), o si `cantidad_inventario - cantidad_en_uso < 1`.
   - Al asignarse, incrementa `cantidad_en_uso` en 1. Si el stock disponible remanente llega a 0, transiciona a estado `ASIGNADO` o `NO_DISPONIBLE`.
5. **Transición Táctica de Misión y Patrulla:**
   - La patrulla verificadora seleccionada debe estar en estado `'DISPONIBLE'` (`409 Conflict` si está ocupada o no disponible).
   - Se genera una misión táctica con `tipo_mision = 'RECUPERACION'` en estado `'DESPACHADA'` con `fecha_inicio = null` (inicia al arribar a terreno), registrando el hito inicial en `mision_hito`.
   - La patrulla transiciona automáticamente al estado `'EN_RECUPERACION'`.
   - El funcionario líder pasa a `usuario.estado_operativo = 'en_mision'`.
   - Los materiales asignados se persisten en la tabla `recuperacion_recurso` vinculados a la `mision_id`.
   - El evento de recuperación permanece en estado `PLANIFICADA` hasta que la patrulla confirme la llegada a terreno.
6. **Sincronización en Tiempo Real:**
   - Emite el evento WebSocket `recuperacion:actualizada` hacia las salas `"sala:encargados"`, `"encargado"` y `"mapa"`.
   - Emite el evento WebSocket `recurso:actualizado` por cada recurso modificado en bodega hacia `"encargado"` y `"supervisor"` (payload con nomenclatura camelCase y `cantidadDisponible`).
   - Emite el evento WebSocket `patrulla:actualizada` con el estado `EN_RECUPERACION`.

### Cabeceras Requeridas

| Cabecera | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `Authorization` | `string` | Sí | Token Bearer JWT (`Bearer <token>`). Requiere permiso `misiones:asignar`. |

### Cuerpo de la Petición (Request Body JSON)

```json
{
  "patrullaId": "50000000-0000-4000-8000-000000000001",
  "recursos": [
    {
      "recursoId": "80000000-0000-4000-8000-000000000001",
      "cantidad": 10
    },
    {
      "recursoId": "80000000-0000-4000-8000-000000000002",
      "cantidad": 1
    }
  ]
}
```

### Respuestas HTTP

#### `200 OK` — Asignación Exitosa y Misión Creada
```json
{
  "message": "Patrulla y recursos logísticos asignados exitosamente al evento de recuperación.",
  "data": {
    "evento": {
      "id": "70000000-0000-4000-8000-000000000001",
      "codigo": "REC-2026-0001",
      "nombre": "Entrega de frazadas y techumbre en Sector Collico",
      "estado": "PLANIFICADA"
    },
    "mision": {
      "id": "60000000-0000-4000-8000-000000000001",
      "codigo": "MIS-2026-0045",
      "titulo": "Despacho operativo: Entrega de frazadas y techumbre en Sector Collico",
      "estado": "DESPACHADA",
      "tipoMision": "RECUPERACION"
    },
    "patrulla": {
      "id": "50000000-0000-4000-8000-000000000001",
      "nombre": "Patrulla Verificadora Alfa",
      "estado": "EN_RECUPERACION"
    },
    "recursos": [
      {
        "recursoId": "80000000-0000-4000-8000-000000000001",
        "nombre": "Frazadas Térmicas",
        "esIndividual": false,
        "cantidadAsignada": 10,
        "cantidadEnUso": 15,
        "estadoRecurso": "DISPONIBLE"
      },
      {
        "recursoId": "80000000-0000-4000-8000-000000000002",
        "nombre": "Camioneta 4x4 Patrulla",
        "esIndividual": true,
        "cantidadAsignada": 1,
        "cantidadEnUso": 1,
        "estadoRecurso": "ASIGNADO"
      }
    ],
    "asignadoEn": "2026-10-04T12:30:00.000Z"
  }
}
```

#### `400 Bad Request` — Datos de Entrada Inválidos
```json
{
  "message": "El activo individual o vehículo \"Camioneta 4x4 Patrulla\" solo admite una cantidad asignada de 1 unidad."
}
```

#### `401 Unauthorized` — No Autenticado
```json
{
  "message": "Se requiere cabecera de autenticación Authorization: Bearer <token>."
}
```

#### `403 Forbidden` — Permiso Insuficiente
```json
{
  "message": "No posee el permiso requerido: misiones:asignar"
}
```

#### `404 Not Found` — Entidad No Encontrada
```json
{
  "message": "El evento de recuperación indicado no fue encontrado."
}
```

#### `409 Conflict` — Conflicto Operativo de Stock o Estado
* **Stock insuficiente a granel (§3.6):**
```json
{
  "message": "Stock insuficiente para el recurso \"Frazadas Térmicas\". Solicitado: 10, Disponible: 3."
}
```
* **Activo individual en mantención o no disponible (§3.6):**
```json
{
  "message": "El activo individual \"Camioneta 4x4 Patrulla\" se encuentra en mantención y no puede ser asignado."
}
```
* **Patrulla no disponible:**
```json
{
  "message": "La patrulla \"Patrulla Verificadora Alfa\" no está disponible para asignación (estado actual: EN_VERIFICACION)."
}
```


---

## 14. Detalle de Endpoints de Vinculación (H60)

### `POST /api/eventos-atp/{id}/vinculos`

Vincula en lote una o más entidades al Evento ATP indicado. Si una entidad ya pertenecía a otro Evento ATP, se reasigna y se informa en `reasignadas`.

**Permiso:** `eventos_atp:vincular`.

**Cuerpo de la petición:**

```json
{
  "incidenteIds": ["a0000000-0000-4000-8000-000000000001"],
  "eventoPrevencionIds": [],
  "recuperacionIds": [],
  "eventoAsistenciaSocialIds": []
}
```

Al menos uno de los cuatro arreglos debe contener identificadores. Cada arreglo admite hasta 200 UUIDs.

**Respuesta `200 OK`:**

```json
{
  "message": "Entidades vinculadas al Evento ATP exitosamente.",
  "data": {
    "eventoAtpId": "50000000-0000-4000-8000-000000000001",
    "accion": "VINCULADO",
    "entidades": {
      "incidentes": [
        {
          "tipo": "INCIDENTE",
          "id": "a0000000-0000-4000-8000-000000000001",
          "codigo": "INC-2026-0001",
          "nombre": "Inundación",
          "eventoAtpIdAnterior": null
        }
      ],
      "eventosPrevencion": [],
      "recuperaciones": [],
      "eventosAsistenciaSocial": []
    },
    "reasignadas": [],
    "noEncontradas": [
      {
        "tipo": "EVENTO_PREVENCION",
        "id": "99999999-9999-4999-8999-999999999991"
      }
    ],
    "noDesvinculadas": [],
    "vinculadoPorId": "00000000-0000-4000-8000-000000000003",
    "ocurridoEn": "2026-11-26T12:00:00.000Z"
  }
}
```

**Errores esperados:**

| Código | Causa |
|---|---|
| `400` | UUID inválido, cuerpo JSON inválido, sin entidades o más de 200 identificadores por grupo. La respuesta incluye `{ message, errors: [{ campo, mensaje }] }`. |
| `401` | Sin autenticación. |
| `403` | El usuario no posee `eventos_atp:vincular`; el mensaje cita el permiso. |
| `404` | El Evento ATP indicado no existe. |
| `409` | El Evento ATP está `FINALIZADO` o `CANCELADO` y no admite nuevas vinculaciones. |

### `DELETE /api/eventos-atp/{id}/vinculos`

Establece `evento_atp_id = NULL` en las entidades indicadas que pertenezcan al Evento ATP. Las entidades vinculadas a otro evento se informan en `noDesvinculadas` y no se modifican.

**Permiso:** `eventos_atp:vincular`.

La estructura del cuerpo y de la respuesta es la misma que en `POST`, con `accion: "DESVINCULADO"` y `reasignadas: []`. La desvinculación se permite incluso si el Evento ATP está `FINALIZADO`, para corregir asociaciones históricas.

Solamente se emite `evento_atp:vinculado` cuando al menos una fila fue modificada.

### `GET /api/eventos-atp` y `GET /api/eventos-atp/{id}`

- El listado admite `estado`, `tipoAmenaza`, `fechaDesde`, `fechaHasta`, `delegacionId`, `busqueda`, `page` y `limit`. Cada elemento incluye `totalVinculados`, calculado con una consulta agrupada por tabla para evitar N+1.
- El detalle devuelve `vinculos` agrupados en `incidentes`, `eventosPrevencion`, `recuperaciones` y `eventosAsistenciaSocial`, además de `totalVinculados`.
- El resumen devuelve los contadores agregados por tipo en `contadores`.
- `GET /api/eventos-atp` y `GET /api/eventos-atp/{id}/resumen` aceptan `eventos_atp:leer` o el rol Administrador. `GET /api/eventos-atp/{id}` también acepta `eventos_atp:vincular` por compatibilidad con H60 y `eventos_atp:editar` para la precarga del formulario de edición (H64). La migración `089` asigna lectura a Administrador, Encargado y Supervisor.

---

## 15. Filtros por Evento ATP en Centro de Mando y Operativos (H60)

| Endpoint | Parámetros principales | Respuesta |
|---|---|---|
| `GET /api/incidentes` | `eventoAtpId`, `estado`, `prioridad`, `delegacionId`, `page`, `limit` | Listado paginado H34 con `eventoAtpId` por fila. |
| `GET /api/misiones` | `eventoAtpId`, `estado`, `tipoMision`, `prioridad`, `delegacionId`, `page`, `limit` | Misiones cuya entidad de origen (`incidente`, `evento_prevencion` o `recuperacion`) está vinculada al Evento ATP. |
| `GET /api/eventos-atp/prevencion` | `eventoAtpId`, `estado`, `delegacionId`, `busqueda`, `page`, `limit` | Listado paginado H34 con `eventoAtpId` por fila. |
| `GET /api/eventos-atp/recuperacion` | `eventoAtpId`, `estado`, `prioridad`, `delegacionId`, `page`, `limit` (`pagina`/`limite`) | Listado paginado H34 de operativos con insumos, delegación y `eventoAtpId`. |
| `GET /api/eventos-atp/asistencia-social` | `eventoAtpId`, `estado`, `delegacionId`, `prioridad`, `pagina`, `limite` | Listado paginado de casos vigentes con `eventoAtpId` por fila. |

El filtro `eventoAtpId` se combina con el resto de criterios mediante `AND`. Si no se envía, se retornan todos los registros permitidos por el rol.

---

<!-- NOTA DE MANTENCIÓN: bloque de documentación de prevención duplicado (H76/H77/HU-33). Se conserva sin cambios durante la resolución del merge develop/HU-77; su deduplicación queda pendiente como limpieza documental. -->

## 16. Detalle de Endpoint: `GET /api/eventos-atp/prevencion` (H76 — Estándar H34)

Retorna el listado paginado de eventos y misiones preventivas activas (excluyendo registros con borrado lógico `activo = false` o `eliminado_en IS NOT NULL`), incluyendo delegación municipal, estado, `eventoAtpId` vinculado, unidad a cargo (patrulla verificadora o cuadrilla), fechas operativas, recursos asignados y detalle georreferenciado PostGIS del punto crítico asociado.

### Reglas de Negocio Aplicadas
- **Despacho preventivo sin incidente previo** (`GEMINI.md` §6): Los eventos preventivos pueden existir vinculados a un punto crítico (`prevencion`) o mediante coordenadas libres sin incidente formal previo.
- **Control de Acceso (RBAC):** Requiere permiso `prevencion:eventos:leer` o `eventos_atp:vincular` (asignado a `Administrador`, `Encargado` y `Supervisor`).
- **Estándar H34 (`docs/api/estandar-filtros-listados.md`):** Paginación mediante `page` (default `1`) y `limit` (default `20`, máximo `100`), devolviendo `data` y `meta`.
- **Lista vacía:** Si no hay registros coincidentes, responde `200 OK` con `data: []` y `meta.total: 0`.

### Parámetros de Consulta (Query Params)

| Parámetro | Tipo | Requerido | Default | Descripción |
|---|---|---|---|---|
| `page` | `number` | No | `1` | Número de página (1-indexed). |
| `limit` | `number` | No | `20` | Cantidad de elementos por página (máximo `100`). |
| `delegacionId` | `UUID` | No | - | Filtra por UUID de la delegación municipal asignada. |
| `estado` | `string` | No | - | Filtra por estado operativo (`PLANIFICADA`, `EN_EJECUCION`, `COMPLETADA`, `CANCELADA`). |
| `eventoAtpId` | `UUID` | No | - | Filtra eventos de prevención vinculados al Evento ATP especificado (H60). |
| `busqueda` | `string` | No | - | Búsqueda case-insensitive sobre código, nombre, sector o código/nombre del punto crítico asociado. |

### Errores Esperables
- `400 Bad Request`: `delegacionId` o `eventoAtpId` no es un UUID válido, `estado` fuera del enum permitido, o parámetros de paginación fuera de rango.
- `401 Unauthorized`: Cabecera de autenticación ausente o token inválido.
- `403 Forbidden`: El usuario autenticado no posee el permiso `prevencion:eventos:leer` ni `eventos_atp:vincular`.

---

## 17. Detalle de Endpoint: `DELETE /api/eventos-atp/{id}` (H63)

Aplica la baja lógica de un Evento ATP registrado por error o que ya no sea requerido. La baja es estrictamente lógica: actualiza `activo`, `eliminado_en` y `eliminado_por_id` sin eliminar físicamente el registro ni alterar los vínculos históricos de incidentes, prevenciones, recuperaciones, asistencias sociales o misiones.

Solo se bloquea la baja (`409 Conflict`) cuando el Evento ATP mantiene **operaciones activas** en curso. Las entidades ya resueltas, completadas, canceladas o finalizadas **no** impiden la baja y conservan su `evento_atp_id` para trazabilidad y reportería SENAPRED.

### Permiso

- Rol **Administrador**, o permiso explícito **`eventos_atp:eliminar`**.
- La migración `103_evento_atp_baja_logica.ts` crea el permiso y lo asigna al rol Administrador.

### Reglas de bloqueo (`409 Conflict`)

| Entidad | Condición que impide la baja |
|---|---|
| `incidente` | `evento_atp_id = :id` y estado distinto de `RESUELTO` y `NO_ABORDABLE` (se normaliza con `UPPER` y reemplazo de espacios por `_`). |
| `evento_prevencion` | `evento_atp_id = :id`, `activo = true`, `eliminado_en IS NULL` y estado `PLANIFICADA` o `EN_EJECUCION`. |
| `recuperacion` | `evento_atp_id = :id`, `eliminado_en IS NULL` y estado `PLANIFICADA` o `EN_EJECUCION`. |
| `evento_asistencia_social` | `evento_atp_id = :id`, `eliminado_en IS NULL` y estado `PENDIENTE`, `ASIGNADO` o `EN_EVALUACION_FIBE`. |
| `mision` | `estado IN ('PLANIFICADA','DESPACHADA','EN_CURSO')` y entidad de origen vigente vinculada al ATP (`incidente`, `evento_prevencion` o `recuperacion` no eliminados lógicamente). |

La verificación y la actualización se ejecutan en una única transacción PostgreSQL. El Evento ATP se bloquea con `FOR UPDATE` para serializar la baja con las operaciones de vinculación y creación que usan bloqueo compartido.

### Respuesta `200 OK`

```json
{
  "message": "Evento ATP dado de baja lógicamente exitosamente.",
  "data": {
    "id": "50000000-0000-4000-8000-000000000001",
    "codigo": "ATP-2026-0001",
    "nombre": "Sistema Frontal Mayo 2026",
    "activo": false,
    "eliminadoPorId": "00000000-0000-4000-8000-000000000001",
    "eliminadoEn": "2026-12-04T15:30:00.000Z"
  }
}
```

La baja actualiza `activo = false`, `eliminado_en = CURRENT_TIMESTAMP` y `eliminado_por_id`. No elimina físicamente el registro ni modifica los `evento_atp_id` de las entidades vinculadas: los vínculos históricos permanecen intactos para auditoría y reportería SENAPRED.

### Respuesta `409 Conflict`

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "codigo": "EVENTO_ATP_CON_OPERACIONES_ACTIVAS",
  "message": "No es posible dar de baja el Evento ATP 'ATP-2026-0001' porque mantiene operaciones activas vinculadas: 1 incidente vinculado (INC-2026-0001); 1 evento de asistencia social vinculado (AS-2026-0001); 1 misión vinculada (MIS-2026-0001). Resuelva o desvincule esas operaciones antes de reintentar.",
  "detalles": {
    "incidentes": [
      {
        "id": "a0000000-0000-4000-8000-000000000001",
        "codigo": "INC-2026-0001",
        "nombre": "Inundación",
        "estado": "EN_ATENCION"
      }
    ],
    "eventosPrevencion": [],
    "recuperaciones": [],
    "eventosAsistenciaSocial": [
      {
        "id": "e0000000-0000-4000-8000-000000000001",
        "codigo": "AS-2026-0001",
        "nombre": "Vivienda afectada",
        "estado": "PENDIENTE"
      }
    ],
    "misiones": [
      {
        "id": "d0000000-0000-4000-8000-000000000001",
        "codigo": "MIS-2026-0001",
        "nombre": "Atención de emergencia",
        "estado": "EN_CURSO",
        "tipoMision": "ATENCION_CUADRILLA"
      }
    ],
    "totales": {
      "incidentes": 1,
      "eventosPrevencion": 0,
      "recuperaciones": 0,
      "eventosAsistenciaSocial": 1,
      "misiones": 1,
      "total": 3
    }
  }
}
```

### Otros códigos

| Código | Causa |
|---|---|
| `400` | UUID inválido. |
| `401` | Sin autenticación. |
| `403` | Sin rol Administrador ni permiso `eventos_atp:eliminar`. |
| `404` | Evento inexistente, inactivo o ya dado de baja. |
| `500` | Error interno del servidor. |

### Evento WebSocket: `evento_atp:eliminado`

Tras el commit exitoso se emite en una sola llamada multi-sala a `admin`, `administrador`, `encargado`, `sala:encargados` y `mapa`, sin broadcast global:

```json
{
  "id": "50000000-0000-4000-8000-000000000001",
  "codigo": "ATP-2026-0001",
  "nombre": "Sistema Frontal Mayo 2026",
  "activo": false,
  "eliminadoPorId": "00000000-0000-4000-8000-000000000001",
  "eliminadoEn": "2026-12-04T15:30:00.000Z"
}
```

### Contrato OpenAPI

La operación `delete` sobre `/api/eventos-atp/{id}` queda publicada en `GET /openapi.json` con los esquemas `EliminarEventoAtpResponse` y `EventoAtpConflictoEliminacion`, y las respuestas `200`, `400`, `401`, `403`, `404`, `409` y `500`.

---

## Detalle de Endpoint: `PATCH /api/eventos-atp/prevencion/{id}` (H77)

Permite al Encargado modificar las tareas planificadas (`descripcion`), nombre (`nombre`), prioridad territorial (`prioridad`), fecha estimada de finalización (`fechaEstimadaFin`) y recursos materiales vinculados (`recursos`) de un evento de prevención activo ante alertas meteorológicas o cambios operacionales.

### Reglas de Negocio Aplicadas
- **Control de Acceso (RBAC):** Requiere permiso `prevencion:eventos:crear` (`401 Unauthorized` / `403 Forbidden`).
- **Restricción de Estado (`409 Conflict`):** La edición está bloqueada si el evento se encuentra en estado `COMPLETADA` o `CANCELADA`, o si fue desactivado lógicamente (`activo = false`). Solo son editables eventos activos en estado `PLANIFICADA` o `EN_EJECUCION`.
- **Reasignación Diferencial de Recursos e Inventario:** Si se envía el arreglo `recursos`, el sistema calcula el *delta* respecto a los recursos actualmente asignados en `evento_prevencion_recurso`: devuelve stock a bodega para recursos removidos o reducidos, y valida disponibilidad con bloqueo transaccional (`FOR UPDATE`) antes de descontar incrementos (`409 Conflict` si el stock es insuficiente). Si se omite `recursos`, las asignaciones actuales no se alteran; enviar `recursos: []` desvincula todos los materiales devolviendo su stock.
- **Sincronización con Misión y Tiempo Real:** Los cambios en `nombre`, `descripcion` y `prioridad` se sincronizan con la misión táctica asociada (`mision.evento_prevencion_id`), y tras el commit se emite el evento Socket.io `"prevencion:actualizada"` a las salas operativas (`sala:encargados`, `encargado`, `mapa` y sala de la patrulla asignada).
- **Auditoría:** Cada actualización registra `actualizado_en` y `actualizado_por_id` con el UUID del usuario autenticado.

### Errores Esperables
- `400 Bad Request`: `id` no es UUID válido, cuerpo JSON malformado, payload vacío (sin campos a actualizar) o validaciones Zod fallidas.
- `401 Unauthorized`: Cabecera de autenticación ausente o token inválido.
- `403 Forbidden`: El usuario autenticado no posee el permiso `prevencion:eventos:crear`.
- `404 Not Found`: El evento de prevención o alguno de los recursos solicitados no existe (o fue eliminado).
- `409 Conflict`: El evento se encuentra en estado `COMPLETADA`, `CANCELADA` o `activo = false`, o bien no existe stock suficiente en bodega para incrementar un recurso.

---

## Detalle de Endpoint: `GET /api/eventos-atp/prevencion/{id}` (HU-33)

Consulta la ficha integral de un evento programado de prevención comunal activo (`activo = true` y `eliminado_en IS NULL`), incluyendo los datos georreferenciados PostGIS del punto crítico asociado, delegación municipal, historial de misiones preventivas (`mision`) y detalle de insumos/activos asignados (`evento_prevencion_recurso`).

### Reglas de Negocio Aplicadas
- **Control de Acceso (RBAC):** Requiere alguno de los permisos `prevencion:eventos:leer`, `prevencion:eventos:crear`, `misiones:leer` o `misiones:asignar`.
- **Trazabilidad por Misión:** Cada elemento en `recursosAsignados` incluye `esIndividual` y `misionId` (Migración `060`) para correlacionar el material con la orden táctica correspondiente.

### Errores Esperables
- `400 Bad Request`: `id` no es un UUID válido.
- `401 Unauthorized`: Falta token Bearer o expiró.
- `403 Forbidden`: Usuario sin permisos de lectura o asignación sobre prevención/misiones.
- `404 Not Found`: Evento de prevención inexistente o dado de baja lógicamente.

---

## Detalle de Endpoint: `POST /api/eventos-atp/prevencion/{id}/recursos` (HU-33)

Permite al **Encargado de Operaciones** asignar una patrulla verificadora disponible e insumos o activos del inventario logístico a un evento de prevención programado, despachando una misión preventiva en terreno sin requerir un incidente previo.

### Diagrama de Secuencia

```mermaid
sequenceDiagram
    actor Encargado
    participant API as "POST /api/eventos-atp/prevencion/[id]/recursos"
    participant DB as "PostgreSQL (Kysely TRX)"
    participant WS as "Socket.io / Redis"

    Encargado->>API: POST { patrullaId, recursos[] } (Bearer JWT)
    API->>API: Validar RBAC ('misiones:asignar'), UUID y Zod
    API->>DB: BEGIN + SELECT evento_prevencion FOR UPDATE
    API->>DB: SELECT patrulla_verificadora FOR UPDATE (DISPONIBLE)
    API->>DB: SELECT recurso ORDER BY id ASC FOR UPDATE (§3.6)
    API->>DB: INSERT mision (tipo_mision='PREVENCION', estado='DESPACHADA')
    API->>DB: INSERT evento_prevencion_recurso (con mision_id)
    API->>DB: UPDATE recurso (cantidad_en_uso / estado='ASIGNADO')
    API->>DB: UPDATE patrulla_verificadora SET estado='EN_PREVENCION'
    API->>DB: COMMIT
    API->>WS: Emitir prevencion:actualizada, recurso:actualizado, patrulla:actualizada
    API-->>Encargado: 200 OK { message, data }
```

### Reglas de Negocio Aplicadas (§3.4 y §3.6)
1. **Control de Acceso (RBAC):** Exige estrictamente el permiso **`misiones:asignar`**.
2. **Despacho Preventivo sin Incidente Previo (§3.4):** Crea una nueva fila en `mision` con `tipo_mision = 'PREVENCION'`, `estado = 'DESPACHADA'`, `evento_prevencion_id` poblado, `prevencion_id` heredado de `evento_prevencion.punto_critico_id` (si existe) e `incidente_id = NULL`.
3. **Transición de Patrulla y Líder:** La patrulla debe estar en estado `'DISPONIBLE'` (`409 Conflict` en otro caso) y transiciona atómicamente a `'EN_PREVENCION'`. Si la patrulla posee `usuario_lider_id`, actualiza `usuario.estado_operativo = 'en_mision'` y `personal.disponible_terreno = false`.
4. **Control de Concurrencia e Inventario Híbrido (§3.6):**
   - Bloquea filas involucradas en `recurso` mediante `SELECT ... FOR UPDATE` en orden determinista por `id ASC` dentro de la transacción Kysely.
   - **Insumos a granel (`es_individual = false`):** prohíbe asignación si `estado = 'EN_MANTENCION'` (`409`) y valida disponibilidad efectiva `cantidad_inventario - cantidad_en_uso >= cantidad_solicitada` (`409 Conflict` ante sobregiro). Incrementa atómicamente `cantidad_en_uso` y recalcula `estado` (`NO_DISPONIBLE` si disponible = 0; `BAJO_STOCK` si `cantidad_minima > 0` y disponible ≤ `cantidad_minima`; sino `DISPONIBLE`).
   - **Activos individuales (`es_individual = true`):** exige `cantidad === 1` (`400 Bad Request` si es distinta de 1); prohíbe asignación si está en `EN_MANTENCION`, `NO_DISPONIBLE`, `ASIGNADO` o `cantidad_en_uso >= 1` (`409 Conflict`). Al confirmar pasa a `estado = 'ASIGNADO'` y `cantidad_en_uso = 1`.
5. **Trazabilidad (`evento_prevencion_recurso`):** Persiste la asignación vinculada a `evento_prevencion_id` y `mision_id` (Migración `060`), además de estampar `actualizado_en` y `actualizado_por_id` en `evento_prevencion`.
6. **Eventos WebSocket en Tiempo Real:** Tras confirmar la transacción, emite hacia las salas `"encargado"`, `"sala:encargados"`, `"mapa"` (además de `"supervisor"` y `"patrulla:<patrullaId>"`):
   - `prevencion:actualizada`: payload completo con `{ id, codigo, nombre, evento, mision, patrulla, recursos, asignadoEn }`.
   - `recurso:actualizado`: por cada recurso modificado con sus nuevos valores de `cantidad_en_uso` y `estado`.
   - `patrulla:actualizada`: con `estado: "EN_PREVENCION"` y `misionActivaId`.

### Cuerpo de la Petición (Request Body JSON)
```json
{
  "patrullaId": "50000000-0000-4000-8000-000000000001",
  "recursos": [
    {
      "recursoId": "80000000-0000-4000-8000-000000000001",
      "cantidad": 10
    },
    {
      "recursoId": "80000000-0000-4000-8000-000000000002",
      "cantidad": 1
    }
  ]
}
```

### Respuesta Exitosa (`200 OK`)
```json
{
  "message": "Patrulla y recursos logísticos asignados exitosamente al evento de prevención.",
  "data": {
    "evento": {
      "id": "80000000-0000-4000-8000-000000000010",
      "codigo": "PREV-2026-0001",
      "nombre": "Limpieza preventiva de colectores en Angachilla",
      "estado": "PLANIFICADA"
    },
    "mision": {
      "id": "60000000-0000-4000-8000-000000000099",
      "codigo": "MIS-2026-0099",
      "titulo": "Despacho preventivo: Limpieza preventiva de colectores en Angachilla",
      "estado": "DESPACHADA",
      "tipoMision": "PREVENCION"
    },
    "patrulla": {
      "id": "50000000-0000-4000-8000-000000000001",
      "nombre": "Patrulla Sur 1",
      "estado": "EN_PREVENCION"
    },
    "recursos": [
      {
        "recursoId": "80000000-0000-4000-8000-000000000001",
        "nombre": "Sacos de Arena 25kg",
        "esIndividual": false,
        "cantidadAsignada": 10,
        "cantidadEnUso": 15,
        "estadoRecurso": "DISPONIBLE"
      },
      {
        "recursoId": "80000000-0000-4000-8000-000000000002",
        "nombre": "Motobomba 4 pulgadas",
        "esIndividual": true,
        "cantidadAsignada": 1,
        "cantidadEnUso": 1,
        "estadoRecurso": "ASIGNADO"
      }
    ],
    "asignadoEn": "2026-11-19T21:00:00.000Z"

### Errores Esperables
- `400 Bad Request`: UUID inválido, payload vacío/inválido (ej. `recursos: []`), o activo individual (`es_individual = true`) solicitado con `cantidad !== 1`.
- `401 Unauthorized`: Cabecera de autenticación ausente o token JWT inválido.
- `403 Forbidden`: El usuario autenticado no posee el permiso `misiones:asignar`.
- `404 Not Found`: El evento de prevención, la patrulla o alguno de los recursos solicitados no existe o fue eliminado.
- `409 Conflict`: El evento se encuentra en estado `COMPLETADA`, `CANCELADA` o `activo = false`; la patrulla no está `DISPONIBLE`; un activo individual está en `EN_MANTENCION`, `ASIGNADO` o `NO_DISPONIBLE`; o el stock disponible (`cantidad_inventario - cantidad_en_uso`) no cubre la cantidad solicitada.

---

## Ciclo de Estados y Asignación de Eventos de Asistencia Social (H31 / HU-25)
---

## 18. Ciclo de Estados y Asignación de Eventos de Asistencia Social (H31)

### Ciclo de Vida del Evento de Asistencia Social

```mermaid
stateDiagram-v2
    [*] --> PENDIENTE: Creación manual sin profesional (H28)
    [*] --> ASIGNADO: Derivación post-incidente resuelto (HU-25) o creación con asignación inmediata (H31)
    PENDIENTE --> ASIGNADO: Asignar Asistente Social (H31 PATCH o HU-25 Upsert)
    PENDIENTE --> DESCARTADO: Descarte administrativo
    ASIGNADO --> ASIGNADO: Reasignación o actualización post-incidente antes de FIBE (HU-25)
    ASIGNADO --> EN_EVALUACION_FIBE: Inicio evaluación FIBE
    EN_EVALUACION_FIBE --> FINALIZADO: Cierre de caso social (DGRD)
    FINALIZADO --> [*]
    DESCARTADO --> [*]
```

### Diagrama de Secuencia — Derivación Post-Incidente Resuelto (HU-25)

```mermaid
sequenceDiagram
    actor Encargado
    participant Web as sgrai-web
    participant API as sgrai-api
    participant DB as PostgreSQL / Kysely
    participant WS as Socket.io / Redis PubSub

    Encargado->>Web: Presiona "Derivar a Asistencia Social" en incidente RESUELTO
    Web->>API: GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible
    API-->>Web: 200 OK (profesionales elegibles)
    Encargado->>Web: Selecciona Asistente Social y confirma
    Web->>API: POST /api/incidentes/{id}/asistencia-social { asistenteSocialId, observaciones?, prioridad? }
    API->>API: Auth + verificarPermiso("asistencia_social:crear")
    API->>DB: Transacción FOR UPDATE incidente + reportes + validar ASISTENTE_SOCIAL disponible
    API->>DB: Upsert evento_asistencia_social (estado = ASIGNADO, contacto, dirección, PostGIS, detalles)
    API->>DB: UPDATE incidente.requiere_asistencia_social = true + INSERT mision_hito (DERIVACION_ASISTENCIA_SOCIAL)
    API->>WS: asistencia_social:creada (asistente_social, encargado, sala:encargados, centro_mando, administrador)
    API->>WS: incidente:actualizado (sala:encargados, encargado, mapa)
    API-->>Web: 201 Created / 200 OK { message, accion, data, hito }
```

### Detalle de Endpoint: `POST /api/incidentes/{id}/asistencia-social` (HU-25 / Issue #59)

Deriva formalmente un incidente cerrado en estado **`RESUELTO`** con afectación a personas (`personas_afectadas > 0`) o marca social (`requiere_asistencia_social = true`) hacia `evento_asistencia_social` en estado inicial **`ASIGNADO`**, asignando un profesional con rol `ASISTENTE_SOCIAL` en estado `disponible`.

#### Reglas de Negocio Aplicadas
1. **Control de Acceso RBAC:** Requiere el permiso `asistencia_social:crear` (`Encargado` o `Administrador`).
2. **Elegibilidad del Incidente:** Exige que el incidente se encuentre en estado `RESUELTO` y registre al menos 1 persona damnificada (`personas_afectadas > 0`) o `requiere_asistencia_social = true` (a nivel de incidente o reporte en terreno). En caso contrario retorna `409 Conflict`.
3. **Upsert Transaccional e Índice Único Parcial (Migración `084`):** Dentro de transacción con bloqueo pesimista (`FOR UPDATE` sobre `incidente`), inserta un nuevo registro en `ASIGNADO` (`201 Created`, `accion: "CREADO"`) o actualiza un registro previo en `PENDIENTE`/`ASIGNADO` (`200 OK`, `accion: "ACTUALIZADO"`). Si el evento vinculado ya se encuentra en `EN_EVALUACION_FIBE` o `FINALIZADO`, rechaza con `409 Conflict`.
4. **Copiado de Contacto, Dirección y Catastro Preliminar:** Copia dirección, coordenadas PostGIS (`EPSG:4326`), prioridad y contacto del incidente/reportes (`familias[]`, `informante`, `aviso_incidente`, `asterisk_caller_phone`), fijando `incidente.requiere_asistencia_social = true`.
5. **Trazabilidad en Bitácora (`mision_hito`):** Inserta el hito `DERIVACION_ASISTENCIA_SOCIAL` con el código del evento y profesional asignado (expuesto además en `GET /api/incidentes/{id}` mediante `bitacoraHitos`).
6. **Regla de Negocio §3.5 (Exclusividad FIBE / DGRD):** La gestión social se limita al levantamiento de la **Ficha Básica de Emergencia (FIBE)** y a los beneficios administrados por la **DGRD**; no existen módulos de derivación externa dentro de este flujo.
7. **Notificación en Tiempo Real:** Emite `asistencia_social:creada` (y `asistencia_social:actualizada` cuando `accion === "ACTUALIZADO"`) hacia `asistente_social`, `encargado`, `sala:encargados`, `centro_mando` y `administrador` (Socket.io y Redis Pub/Sub), además de `incidente:actualizado`.

#### Filtros Adicionales en `GET /api/eventos-atp/asistencia-social`
- `incidenteId` (UUID): filtra eventos vinculados a un incidente específico.
- `asistenteSocialId` (UUID): filtra eventos asignados a un profesional de Asistencia Social específico.

### Detalle de Endpoint: `PATCH /api/eventos-atp/asistencia-social/{id}` (H31)

Asigna formalmente un profesional con rol `ASISTENTE_SOCIAL` en estado operativo `disponible` a un evento de asistencia social que se encuentre en estado `PENDIENTE`.

#### Reglas de Negocio Aplicadas
1. **Control de Acceso RBAC:** Requiere el permiso `asistencia_social:crear` (`Encargado` o `Administrador`) autenticado vía `Authorization: Bearer <token>`.
2. **Transición Atómica:** Mediante transacción PostgreSQL con bloqueo de fila (`FOR UPDATE`), verifica que el evento exista, no esté eliminado lógicamente y se encuentre en estado `PENDIENTE`, actualizando `asistente_social_id`, `estado = 'ASIGNADO'`, `asignado_por_id`, `asignado_en = CURRENT_TIMESTAMP`, `actualizado_por_id` y `actualizado_en = CURRENT_TIMESTAMP`.
3. **Reserva del Profesional:** Valida que `asistenteSocialId` corresponda a un usuario activo, con rol `ASISTENTE_SOCIAL`, `estado_operativo = 'disponible'` y sin otro evento activo (`ASIGNADO` o `EN_EVALUACION_FIBE`). En la misma transacción actualiza `usuario.estado_operativo = 'en_mision'`, bloqueando la fila del usuario (`FOR UPDATE`) para impedir asignaciones simultáneas. El asistente deja de aparecer en `GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible`.
4. **Notificación en Tiempo Real:** Emite el evento WebSocket `asistencia_social:actualizada` hacia las salas `asistente_social`, `centro_mando`, `sala:encargados`, `encargado` y `administrador` con la entidad actualizada.

#### Errores Esperables
- `400 Bad Request`: UUID de ruta o `asistenteSocialId` inválido.
- `401 Unauthorized`: Ausencia de cabecera de autenticación.
- `403 Forbidden`: El usuario no cuenta con el permiso `asistencia_social:crear`.
- `404 Not Found`: El evento o el usuario asistente social no existe.
- `409 Conflict`: El evento ya no está en estado `PENDIENTE`, el usuario seleccionado no posee rol `ASISTENTE_SOCIAL` / no está en estado `disponible`, o ya mantiene otro evento de asistencia social activo.

### Detalle de Endpoint: `PATCH /api/eventos-atp/asistencia-social/{id}/fibe` (HU-71)

Permite al rol **Asistente Social** (o **Administrador**) registrar o actualizar la información oficial recopilada en terreno de la **Ficha Básica de Emergencia (FIBE)** para un caso social asignado, formalizando la evaluación de vulnerabilidad exclusivamente en la DGRD.

#### Reglas de Negocio Aplicadas
1. **Control de Acceso RBAC y Pertenencia:** Requiere autenticación JWT (`Authorization: Bearer <token>`), permiso `asistencia_social:fibe:gestionar` (asignado a `ASISTENTE_SOCIAL` y `ADMINISTRADOR`), y que el caso esté asignado al profesional autenticado (`asistente_social_id === usuario.id`), salvo usuarios con rol `Administrador`.
2. **Estados Permitidos y Transición Atómica:** Mediante transacción PostgreSQL con bloqueo de fila (`FOR UPDATE`), exige que el evento esté en estado `ASIGNADO` o `EN_EVALUACION_FIBE`, actualizando su estado a `EN_EVALUACION_FIBE`.
3. **Unicidad de Folio FIBE:** Normaliza `folioFibe` (`TRIM` + `UPPER`, al menos un carácter alfanumérico) y valida que no exista otro expediente activo (`eliminado_en IS NULL`) con el mismo folio, respaldado por el índice único parcial `uq_evento_asistencia_social_folio_fibe` (Migración `047`).
4. **Catálogo Oficial FIBE y Reutilización de Datos Preliminares:** `nivelDanoVivienda` acepta los cuatro niveles oficiales FIBE (`LEVE`, `MODERADO`, `MAYOR_NO_HABITABLE`, `DESTRUCCION_TOTAL`). Si `personasAfectadas` (`1` a `5000`) o `nivelDanoVivienda` se omiten en la petición, el servidor conserva/reutiliza los valores previos del evento social (mapeando `GRAVE_INHABITABLE` preliminar a `MAYOR_NO_HABITABLE`). Si se envían, los actualiza con los datos confirmados en terreno.
5. **Auditoría y Bitácora:** Registra `fibe_registrada_en`, `fibe_registrada_por_id`, `actualizado_en` y `actualizado_por_id` en `evento_asistencia_social`, y si el caso está vinculado a un incidente con misiones, inserta el hito `REGISTRO_FICHA_FIBE` en `mision_hito`.
6. **Notificación en Tiempo Real:** Emite `asistencia_social:actualizada` vía Socket.io / Redis Pub/Sub de forma resiliente (`try/catch`).

#### Errores Esperables
- `400 Bad Request`: UUID inválido, `folioFibe` vacío/sin caracteres alfanuméricos, `personasAfectadas` fuera de rango (`1..5000` o vacío/`null`/booleano) o `nivelDanoVivienda` inválido.
- `401 Unauthorized`: Ausencia o invalidez del token JWT Bearer.
- `403 Forbidden`: El usuario no cuenta con el permiso `asistencia_social:fibe:gestionar` o intenta registrar la FIBE de un caso asignado a otro profesional.
- `404 Not Found`: El evento de asistencia social no existe o fue eliminado.
- `409 Conflict`: El `folio_fibe` ya existe en otro expediente activo, o el evento está en un estado no editable (`PENDIENTE`, `FINALIZADO`, `DESCARTADO`).

### Catastro Preliminar por Familia, Coherencia Demográfica y Alcance frente a la FIBE

> **Nota crítica de dominio:** Todos los datos familiares, demográficos y de contacto capturados en `POST /api/eventos-atp/asistencia-social` (`detallesEvaluacion.familias[]`) son **estrictamente preliminares** y **NO corresponden a la FIBE** (*Ficha Básica de Emergencias*), cuyo levantamiento formal por familia corresponde a una historia de usuario aparte.

- **Coherencia demográfica estricta por familia:** `nucleoFamiliarTotal >= 1`, `cantidadNinos + cantidadAdultosMayores <= nucleoFamiliarTotal`, `personasDiscapacitadas <= nucleoFamiliarTotal`, `personasElectrodependientes <= nucleoFamiliarTotal`, `mascotasAfectadas >= 0`, y `contactoRut` validado con Módulo 11 si se informa.
- **Separación de contacto por familia:** cuando `detallesEvaluacion.familias[]` contiene elementos, cada familia almacena su propio contacto preliminar (`contactoNombre`, `contactoTelefono`, `contactoRut`), se descarta cualquier contacto global aproximado y las columnas raíz `contacto_nombre`, `contacto_telefono` y `contacto_rut` se sincronizan desde la primera familia que registre contacto.
- **Búsqueda en JSONB:** el filtro `busqueda` en `GET /api/eventos-atp/asistencia-social` busca también sobre el texto serializado de `detalles_evaluacion` (`CAST(detalles_evaluacion AS TEXT) ILIKE`).

---

## 18. Detalle de Endpoint: `PATCH /api/eventos-atp/{id}` (H64)

Edita un Evento ATP activo y permite decretar su cierre oficial. El contrato es parcial: se puede enviar cualquier subconjunto de campos editables, pero al menos uno.

### Permiso

- Rol **Administrador**, o permiso explícito **`eventos_atp:editar`**.
- La migración `104_evento_atp_edicion.ts` crea el permiso y lo asigna al Administrador.
- `401` sin autenticación; `403` sin permiso.

### Campos editables

| Campo | Tipo | Regla |
|---|---|---|
| `nombre` | string | 3–150 caracteres. |
| `descripcion` | string | 10–2.000 caracteres. |
| `tipoAmenaza` | enum | Catálogo homologado H61. |
| `nivelAlerta` | enum | `VERDE`, `AMARILLA` o `ROJA`. |
| `fechaInicio` | ISO-8601 | Fecha y hora válida. |
| `fechaTermino` | ISO-8601 | Estimada mientras `ACTIVO`; real y obligatoria al finalizar. |
| `delegacionIds` | UUID[] | Reemplaza el alcance territorial. Arreglo vacío = comunal centralizado. |
| `estado` | enum | Solo `ACTIVO` o `FINALIZADO`. |

El campo `codigo` es inmutable y cualquier intento de enviarlo responde `400`.

### Máquina de estados

```text
ACTIVO ──── edición de datos ───────────────► ACTIVO
ACTIVO ──── estado=FINALIZADO + fecha real ─► FINALIZADO
FINALIZADO ─────────────────────────────────► solo lectura
CANCELADO ──────────────────────────────────► solo lectura / legado
```

- Solo se permite `ACTIVO → FINALIZADO`.
- No se permite reabrir un evento finalizado.
- El cierre no elimina ni desvincula entidades históricas.
- El cierre no se bloquea por operaciones activas; esa validación pertenece a H63.

### Reglas transaccionales

1. Se bloquea la fila del Evento ATP con `FOR UPDATE`.
2. Se valida que el estado actual sea `ACTIVO`.
3. Se fusionan los campos enviados con el registro actual.
4. Se valida `fechaTermino >= fechaInicio` sobre los valores resultantes.
5. Si `estado = FINALIZADO`, se exige que `fechaTermino` venga explícitamente en el payload.
6. Si se envían delegaciones, se validan activas y se sincroniza `evento_atp_delegacion` por diferencia.
7. Se actualiza `actualizado_en = CURRENT_TIMESTAMP` y `actualizado_por_id = usuario.id`.

### Respuesta `200 OK`

```json
{
  "message": "Evento ATP actualizado exitosamente.",
  "data": {
    "id": "50000000-0000-4000-8000-000000000001",
    "codigo": "ATP-2026-0001",
    "nombre": "Sistema Frontal Mayo 2026",
    "descripcion": "Sistema frontal con precipitaciones intensas.",
    "tipoAmenaza": "METEOROLOGICA",
    "nivelAlerta": "ROJA",
    "fechaInicio": "2026-05-01T10:00:00.000Z",
    "fechaTermino": "2026-05-05T18:00:00.000Z",
    "estado": "FINALIZADO",
    "delegaciones": [],
    "creadoPorId": "00000000-0000-4000-8000-000000000001",
    "creadoEn": "2026-05-01T09:55:00.000Z",
    "actualizadoEn": "2026-05-05T19:00:00.000Z"
  }
}
```

### Errores

| Código | Causa |
|---|---|
| `400` | UUID inválido, JSON inválido, payload vacío, fechas inconsistentes, cierre sin fecha real, delegaciones inexistentes o duplicadas, `codigo` en el payload. |
| `401` | Sin autenticación. |
| `403` | Sin permiso `eventos_atp:editar` ni rol Administrador. |
| `404` | Evento inexistente. |
| `409` | Evento `FINALIZADO` o `CANCELADO`; no admite edición. Código `EVENTO_ATP_NO_EDITABLE`. |
| `500` | Error interno. |

### Evento WebSocket: `evento_atp:actualizado`

Tras el commit exitoso se emite en una sola llamada multi-sala a `admin`, `encargado`, `supervisor` y `mapa`, sin broadcast global. El payload es el objeto completo del Evento ATP actualizado, incluyendo `estado`, `fechaTermino`, `delegaciones` y `actualizadoEn`.

### Contrato OpenAPI

La operación `patch` queda publicada en `GET /openapi.json` con los esquemas `ActualizarEventoAtpInput` y `ActualizarEventoAtpResponse`, y las respuestas `200`, `400`, `401`, `403`, `404`, `409` y `500`.

---

## Detalle de Endpoint: `POST /api/eventos-atp/prevencion/{id}/cerrar` (H78)

Declara concluido un evento de prevención en estado **`EN_EJECUCION`** una vez terminadas las faenas de mitigación en el punto crítico, cerrando el ciclo operativo de la misión preventiva.

### Reglas de Negocio Aplicadas

1. **Control de Acceso RBAC:** Requiere el permiso `prevencion:eventos:cerrar` (`Encargado` o `Administrador`). La migración `105_evento_prevencion_cierre.ts` crea el permiso y lo asigna a ambos roles.
2. **Transición Atómica (transacción única):**
   - `evento_prevencion.estado = 'COMPLETADA'` con auditoría `cerrado_por_id`, `observaciones_cierre`, `fecha_cierre` y `actualizado_por_id`.
   - Restitución de recursos asignados (`evento_prevencion_recurso`): los **activos individuales** (vehículos, herramientas) se reintegran íntegros (`cantidad_consumida = 0`); los **recursos a granel** descuentan del inventario solo lo declarado como consumido y devuelven el remanente.
   - Cierre de todas las misiones tácticas preventivas asociadas (`PLANIFICADA`, `DESPACHADA`, `EN_CURSO`) con hito `MITIGACION_CONCLUIDA` en `mision_hito`.
   - Liberación de **patrullas verificadoras** (`EN_PREVENCION → DISPONIBLE`) y **cuadrillas operativas** (`EN_MISION → DISPONIBLE`) solo si no mantienen otras misiones activas; los integrantes vuelven a `usuario.estado_operativo = 'disponible'`.
3. **Balance de consumo opcional:** `consumos[]` permite declarar unidades consumidas o entregadas por recurso. Los recursos a granel omitidos se asumen consumidos por completo (remanente 0), igual que en el cierre de recuperación (H75). Los activos individuales no admiten consumo mayor a 0.
4. **Idempotencia operativa:** un segundo cierre del mismo evento responde `409 Conflict` porque el estado ya no es `EN_EJECUCION`. La migración es idempotente (`IF NOT EXISTS` y `DO $$` para constraints/permiso).
5. **Tiempo real post-commit:** emite `prevencion:actualizada` (`accion: "CERRADA"`), `punto_critico:actualizado` (al Centro de Mando / mapa operativo si el evento tiene punto crítico), `recurso:actualizado`, `patrulla:actualizada`, `cuadrilla:actualizada` y `mision:actualizada`.

### Cuerpo de la Petición

```json
{
  "resumenCierre": "Se completó la limpieza de sumideros y el dragado del canal; herramientas y cuadrilla liberadas.",
  "consumos": [
    { "recursoId": "00000000-0000-4000-8000-000000000001", "cantidadConsumida": 7 }
  ]
}
```

- `resumenCierre`: obligatorio, 10–2000 caracteres.
- `consumos`: opcional, sin recursos duplicados; `cantidadConsumida` entero ≥ 0 y ≤ cantidad asignada.

### Respuesta `200 OK`

```json
{
  "message": "Evento de prevención finalizado exitosamente.",
  "data": {
    "evento": { "id": "...", "codigo": "PREV-2026-0001", "estado": "COMPLETADA", "fechaCierre": "...", "observacionesCierre": "...", "cerradoPorId": "..." },
    "recursosRestituidos": [
      {
        "recursoId": "...",
        "nombre": "Sacos de Arena",
        "esIndividual": false,
        "cantidadAsignada": 10,
        "cantidadConsumida": 7,
        "cantidadDevuelta": 3,
        "cantidadInventario": 43,
        "cantidadEnUso": 0,
        "estadoRecurso": "DISPONIBLE"
      }
    ],
    "misionesCerradas": [{ "id": "...", "codigo": "MIS-2026-0100", "estado": "COMPLETADA" }],
    "patrullaLiberada": { "id": "...", "nombre": "Patrulla Alfa", "estado": "DISPONIBLE" },
    "patrullasLiberadas": [{ "id": "...", "nombre": "Patrulla Alfa", "estado": "DISPONIBLE" }],
    "cuadrillasLiberadas": [{ "id": "...", "nombre": "Cuadrilla Mitigación Sur", "estado": "DISPONIBLE" }]
  }
}
```

### Errores Esperables

- `400 Bad Request`: UUID inválido, body ausente/ inválido, resumen fuera de rango, consumo negativo/duplicado o superior a lo asignado, consumo en activo individual.
- `401 Unauthorized`: sesión ausente o expirada.
- `403 Forbidden`: falta el permiso `prevencion:eventos:cerrar`.
- `404 Not Found`: el evento de prevención no existe.
- `409 Conflict`: el evento está `PLANIFICADA`, `COMPLETADA`, `CANCELADA` o desactivado.
- `500 Internal Server Error`: fallo inesperado de base de datos o infraestructura.

### Relación con el Frontend

El manual de usuario del flujo "Finalizar Mitigación" vive en `sgrai-web`:
[`docs/manuals/H78-cerrar-evento-prevencion.md`](https://github.com/sgrai-uach/sgrai-web/blob/develop/docs/manuals/H78-cerrar-evento-prevencion.md).

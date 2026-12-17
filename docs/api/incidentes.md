# Módulo: Incidentes (Avisos, Ingreso Manual, Verificación Call Center y Tablero Kanban)

Documentación técnica de los endpoints, eventos en tiempo real y lógica de negocio del módulo de **Incidentes**, dirigida a desarrolladores de `sgrai-web` (Call Center, Encargado) y `sgrai-pwa` (Patrullas y Cuadrillas).

---

## 1. Reglas de Negocio y Modelo de Datos (ICS y ERD Alignment)

- **Alineación con Diagrama Entidad-Relación:**
  - Las entidades principales de persistencia son **`Informante`** (ciudadano o testigo) e **`Incidente`** (entidad operativa central del SGRAI).
  - En la recepción preliminar de avisos del Call Center (HU-52), los avisos pueden listarse, verificarse y promoverse a incidente formal o descartarse motivadamente.

- **Ciclo de Vida de los Incidentes (ICS) - Sección 6 de GEMINI.md:**
  - Todo reporte ingresado al sistema se registra con estado inicial **`REPORTADO`**.
  - Al asignarse una patrulla verificadora en terreno, el estado avanza a **`VERIFICANDO`**.
  - Al confirmarse la emergencia y despacharse cuadrillas o recursos logísticos, avanza a **`EN_ATENCION`**.
  - Si la situación fue mitigada satisfactoriamente, culmina en **`RESUELTO`** mediante la acción formal del Encargado del Centro de Mando (HU-86), no de forma automática al cerrar la misión de cuadrilla.
  - Si tras la verificación se constata que no corresponde al ámbito municipal o fue una falsa alarma, se clasifica como **`NO_ABORDABLE`**.

- **Priorización y Tiempos de Espera (HU-52 / HU-54):**
  - La consulta de avisos para el Call Center calcula dinámicamente los minutos en espera (`minutosEnEspera`) para que el frontend resalte los reportes con mayor tiempo sin atención mediante un semáforo de urgencia (`<15m`, `15-30m`, `>30m`).

- **Filtrado Multicriterio en Bandeja de Call Center (HU-54):**
  - Admite filtros combinados con lógica conjuntiva (`AND`):
    - **Delegación Territorial:** `Norte`, `Sur`, `Costa`, `Calle Calle` o `TODAS`. Resuelve tanto delegación asignada formalmente (`delegacion_id`) como manual o inferida por sector, retornando el atributo canónico `delegacionNombre: string | null`. Admite alias como `Calle-Calle`.
    - **Estado Operativo:** `NO_VERIFICADO` (retorna avisos en `NO_VERIFICADO` y `PENDIENTE_VERIFICACION`), `VERIFICADO`, `DESCARTADO` o `TODOS` (omite filtro).
    - **Canal de Origen:** `WEB`, `CHATBOT`, `LLAMADA_TELEFONICA`.
    - **Búsqueda Textual:** Coincidencia libre parcial insensitiva (`busqueda` o `q`) sobre dirección, descripción, nombre de informante o código de seguimiento.
  - Metadatos de paginación (`total`, `totalPages`, `hasNext`, `hasPrev`) reflejan con precisión los filtros aplicados.
  - Respuestas vacías retornan `200 OK` con `data: []` y `total: 0`.

- **Descarte Justificado:**
  - Todo descarte de un aviso exige obligatoriamente un motivo justificado de al menos 5 caracteres.

- **Detección Espacial de Duplicados en Valdivia:**
  - Detección espacial de reportes similares en un radio de 300 metros y ventana de 24 horas vía PostGIS.
  - La API permite verificar duplicados previos (`POST /api/incidentes/verificar-duplicado`) o forzar la creación (`forzarCreacion: true`).

- **Catálogo de Estados y Descripciones Ciudadanas (Sin Jerga Técnica):**
  Para el panel de seguimiento de informantes (`GET /api/incidentes/avisos/seguimiento/{codigo}`), los estados se traducen a explicaciones comprensibles sin tecnicismos ni exposición de datos privados (RUT o teléfono).

- **Contadores Rápidos y Panorama del Día para Encargado (HU-18):**
  - El endpoint `GET /api/incidentes/kpis` consolida los 5 estados canónicos del ICS (`REPORTADO`, `VERIFICANDO`, `EN_ATENCION`, `NO_ABORDABLE`, `RESUELTO`) calculados dinámicamente mediante agregación condicional SQL sobre la tabla `incidente`.
  - El corte temporal del día opera estrictamente bajo la zona horaria chilena (`America/Santiago`), evitando desajustes de fecha con respecto a UTC.
  - Admite filtrado opcional por delegación territorial (`delegacionId`) para segmentar los contadores por sector (Norte, Sur, Costa, Calle Calle) o consolidar el total comunal de Valdivia si no se especifica.
  - Para permitir la navegación fluida desde las tarjetas del dashboard (CA-4), el listado paginado `GET /api/incidentes` admite los parámetros `fecha` (YYYY-MM-DD), `soloHoy` (boolean) y `delegacionId` (UUID).
  - **Filtro por Evento ATP (H60):** `GET /api/incidentes` admite `eventoAtpId` (UUID) para restringir el Kanban a los incidentes vinculados a un Evento ATP. El resumen y el detalle exponen `eventoAtpId: string | null`; `null` indica que el incidente no está agrupado.

  - **Evaluación en Terreno, Matriz de Prioridad Sugerida y Reporte Versionado al Centro de Mando (HU-38):**
    - Una vez que la patrulla verificadora acepta la misión (`estado = EN_CURSO`), completa el formulario de evaluación técnica en terreno indicando: tamaño del núcleo familiar afectado (`nucleoFamiliarTotal`), niños (`cantidadNinos`), adultos mayores (`cantidadAdultosMayores`), personas con discapacidad (`personasDiscapacitadas`), electrodependientes (`personasElectrodependientes`), mascotas (`mascotasAfectadas`), viviendas afectadas (`viviendasAfectadas`), nivel de compromiso de vivienda (`SIN_DANO`, `LEVE`, `MODERADO`, `GRAVE_INHABITABLE`), riesgos activos (`riesgoElectrico`, `riesgoEstructural`, `riesgoQuimicoSanitario`, `aislamientoVial`) y detalles adicionales (`detallesAdicionales`).
    - *(Nota HU-39)*: La solicitud de Ficha FIBE (`requiere_asistencia_social`) fue trasladada desde el reporte de prioridad (HU-38) al Informe Técnico de Verificación y Cierre (`POST /api/misiones/{id}/reporte`), donde además se rescata `personas_afectadas` del reporte de prioridad previo permitiendo su confirmación o ajuste en terreno.
  - **Matriz de Cálculo de `prioridad_sugerida`:**
    - **Reglas de disparo directo a `CRITICA`:** `personasElectrodependientes > 0` o `requiereEvacuacion === true` con presencia de niños, adultos mayores, personas con discapacidad o vivienda `GRAVE_INHABITABLE`.
    - **Puntaje acumulativo:** Núcleo familiar (`1-3`: +5, `4-7`: +12, `>=8`: +20), Niños (+6 c/u, máx 24), Adultos mayores (+7 c/u, máx 28), Discapacitados (+12 c/u, máx 36), Mascotas (`1-3`: +2 c/u, `>=4`: +5 a +10), Compromiso vivienda (`LEVE`: +8, `MODERADO`: +22, `GRAVE_INHABITABLE`: +45), Múltiples viviendas (`3-5`: +10, `>=6`: +20), Evacuación (+35), Riesgo estructural (+25), Riesgo eléctrico (+20), Riesgo químico/sanitario (+15), Aislamiento vial (+15).
    - **Umbrales:** `0-14 pts` = `BAJA` | `15-34 pts` = `MEDIA` | `35-59 pts` = `ALTA` | `>= 60 pts` = `CRITICA`.
  - **Discrepancia y Justificación Obligatoria:** Si la patrulla decide asignar una prioridad distinta de `prioridad_sugerida`, debe ingresar obligatoriamente `justificacion_prioridad` de al menos 5 caracteres (`400 Bad Request` en caso contrario).
  - **Reenvío y Versionado de Reportes:** Si las condiciones cambian en terreno, la patrulla puede modificar y reenviar el reporte; cada envío inserta un nuevo registro en `reporte_terreno` con correlativo `version_reporte` (`1`, `2`, `3`...) y `es_rectificacion` (`true` para envíos $\ge 2$), quedando registro explícito en el Centro de Mando de que se trata un reporte distinto (`PRIORIDAD_ASIGNADA` en el envío #1 y `PRIORIDAD_RECTIFICADA` en envíos posteriores).

- **Resolución Formal del Incidente (HU-86):**
  - El cierre definitivo del ciclo operativo es una acción explícita del Encargado sobre el tablero Kanban (`PATCH /api/incidentes/{id}` con body `{ "estado": "RESUELTO" }`).
  - **Precondición de estado:** el incidente debe encontrarse en `EN_ATENCION`.
  - **Precondición de existencia:** el incidente debe tener al menos una misión táctica registrada. Un incidente sin misiones no ha sido atendido y la API lo rechaza con `409 Conflict` (`codigo: 'INCIDENTE_SIN_MISIONES'`).
  - **Precondición operativa:** todas las misiones tácticas asignadas (patrullas y cuadrillas) deben estar en estado `COMPLETADA` o `CANCELADA`. Si existe una misión `PLANIFICADA`, `DESPACHADA`, `EN_CURSO` o `RECHAZADA`, la API rechaza la operación con `409 Conflict` y detalla las misiones abiertas en `details.misionesAbiertas`.
  - **Persistencia atómica:** actualiza `incidente.estado = 'RESUELTO'`, `incidente.fecha_cierre = CURRENT_TIMESTAMP` y `incidente.actualizado_en = CURRENT_TIMESTAMP`.
  - **Notificación en tiempo real:** emite `incidente:actualizado` con `nuevoEstado: 'RESUELTO'` hacia las salas operativas (`sala:encargados`, `encargado`, `mapa`).
  - El cierre de la misión de cuadrilla (HU-68) **no** resuelve automáticamente el incidente: lo deja en `EN_ATENCION` hasta esta acción formal.

---

## 2. Endpoints del Módulo

| Método | Endpoint | Permiso Requerido | Propósito |
|---|---|---|---|
| `GET` | `/api/incidentes/avisos` | `incidentes:avisos:leer` | Listar avisos paginados con soporte multicriterio: `delegacionId` (UUID, prioritario), `delegacion` (nombre legado), `estado`, `origen` (`WEB`, `CHATBOT`, `LLAMADA_TELEFONICA`), `busqueda`/`q`, `page`, `limit`. Retorna `data`, `meta` y `pagination`. |
| `POST` | `/api/incidentes/avisos` | Público | Registrar reporte ciudadano (Chatbot o Web) con código de seguimiento numérico. |
| `GET` | `/api/incidentes/avisos/{id}` | Call Center / Admin | Obtener el detalle completo de un aviso para su evaluación. |
| `POST` | `/api/incidentes/avisos/{id}/verificar` | `incidentes:avisos:verificar` | Verificar y promover un aviso preliminar a incidente formal ICS (`REPORTADO`). |
| `POST` | `/api/incidentes/avisos/{id}/descartar` | `incidentes:avisos:descartar` | Descartar un aviso con justificación obligatoria. |
| `GET` | `/api/incidentes/avisos/seguimiento/{codigo}` | Público | Consultar estado amigable de seguimiento ciudadano por código de 8 dígitos. |
| `GET` | `/api/incidentes/tipos` | Público | Catálogo oficial de tipos de afectación. Sin parámetros retorna array de nombres (`string[]`); con `?catalogo=true` retorna objetos completos con `id`, `nombre`, `descripcion` y `activo` (HU-37). |
| `PATCH` | `/api/incidentes/{id}/tipologia` | `misiones:terreno:verificar` | Reclasificar técnicamente la tipología del incidente tras la evaluación presencial en terreno (HU-37). Requiere que la misión esté en `EN_CURSO` y justificación obligatoria. |
| `POST` | `/api/incidentes/{id}/prioridad/calcular` | `misiones:terreno:verificar` | Pre-calcular `prioridadSugerida`, puntaje y `factoresGatillantes` a partir del formulario de evaluación en terreno (HU-38). |
| `PATCH` | `/api/incidentes/{id}/prioridad` | `misiones:terreno:verificar` | Asignar o modificar la prioridad del incidente en terreno, validando `justificacion_prioridad` ($\ge 5$ caracteres) si difiere de `prioridad_sugerida`, emitiendo un reporte versionado en `reporte_terreno` (`versionReporte: 1, 2...`), registrando el hito en `mision_hito` y notificando `incidente:actualizado` al Centro de Mando (HU-38). |
| `POST` | `/api/incidentes/manual` | `crear_incidente_manual` | Ingreso manual de incidente desde Call Center o terreno. |
| `POST` | `/api/incidentes/verificar-duplicado` | `crear_incidente_manual` | Consultar coincidencias de incidentes cercanos en Valdivia. |
| `GET` | `/api/incidentes/kpis` | `incidentes:kanban` | Contadores numéricos de incidentes del día agrupados por estado para el panel del Encargado (HU-18). |
| `GET` | `/api/incidentes` | `incidentes:kanban` \| `incidentes:leer` | Listado paginado de incidentes con filtros estándar H34 y filtros homogéneos H51 (`estado`, `prioridad`, `tipoAfectacion`, `delegacionId`, `fuenteOrigen`, `eventoAtpId`, `fecha`, `fechaDesde`, `fechaHasta` en zona `America/Santiago` máx. 366 días, `soloHoy`, `busqueda` sanitizada máx. 120 caracteres incluyendo `codigo`, `folio`, `codigoSeguimiento`, `tipoAfectacion`, `direccion` y `descripcion`, `vista`, `page`, `limit`). Con `vista=kanban` (defecto) mantiene el comportamiento del tablero del Encargado (HU-15/HU-18/HU-35/HU-44/HU-68) proyectando `trazabilidadNotificacion`, `trazabilidadMisionId` y `trazabilidadTipoUnidad` (`PATRULLA` \| `CUADRILLA`) desde `notificaciones_mision` (HU-35), `cuadrillaAceptada` (`true` solo cuando existe una misión de cuadrilla con `cuadrilla_id IS NOT NULL`, `tipo_mision <> 'VERIFICACION'` y estado `EN_CURSO` o `COMPLETADA`, nunca `DESPACHADA` ni `RECHAZADA`; HU-40), indicadores persistentes de cierre de cuadrilla (`faenasCuadrillaCompletadas`, `estadoTerrenoFinal`, `horasHombreRegistradas`, `dictamenTerreno`, `totalReportesTerreno`, HU-68) e indicadores de refuerzo en terreno (`apoyoSolicitado`, `requiereCuadrillaAdicional`, `detalleApoyoRequerido`, HU-44). Con `vista=supervision` (H47) ordena activos primero (`EN_ATENCION → VERIFICANDO → REPORTADO → cerrados`), luego `creado_en DESC`, aplica ventana de 30 días a cerrados si no se pasan fechas explícitas, y utiliza proyección optimizada. Retorna `data` y `meta` (estándar H34). |
| `GET` | `/api/incidentes/mapa` | `geolocalizacion:mapa:leer` o `incidentes:kanban` | Capa cartográfica de solo lectura con incidentes activos georreferenciados sin PII del informante, con soporte para `bbox`, `prioridad` y los 6 filtros homogéneos H51 (`delegacionId`, `estado`, `fechaDesde`, `fechaHasta`, `eventoAtpId`, `busqueda`) (HU-49 / HU-51). Ver detalle completo en [geolocalizacion.md](./geolocalizacion.md). |
| `GET` | `/api/incidentes/{id}` | `incidentes:kanban` \| `incidentes:leer` | Detalle exhaustivo de incidente para puesto de mando o drawer de supervisión solo lectura (informante, misiones, cuadrillas, `ultimoReporte`, `bitacoraHitos`, `personasAfectadas`, `eventoAsistenciaSocial`, `faenasCuadrillaCompletadas`, `estadoTerrenoFinal`, `horasHombreRegistradas`, `dictamenTerreno`, `apoyoSolicitado`, `requiereCuadrillaAdicional`, `detalleApoyoRequerido` de HU-44; `recursosAsociados` filtra únicamente dotaciones activas `cuadrilla_recurso.activo = true AND desvinculado_en IS NULL AND recurso.eliminado_en IS NULL`). Cada elemento de `data.misiones` proyecta `trazabilidadNotificacion` (`PENDIENTE_ENVIO` \| `ENVIADA` \| `RECIBIDA` \| `LEIDA` \| `null`) y `notificacionId` (`UUID | null`) desde `notificaciones_mision` (HU-35). Para perfiles que solo poseen `incidentes:leer` (ej. `SUPERVISOR`), enmascara RUT y teléfono del informante y omite metadatos de Asterisk (H47). |
| `POST` | `/api/incidentes/{id}/asistencia-social` | `asistencia_social:crear` | Deriva un incidente `RESUELTO` con afectación a personas (`personasAfectadas > 0`) o `requiereAsistenciaSocial = true` hacia `evento_asistencia_social` en estado `ASIGNADO`, asignando un profesional `ASISTENTE_SOCIAL` disponible para levantamiento de ficha FIBE (DGRD, Regla §3.5), registrando hito `DERIVACION_ASISTENCIA_SOCIAL` en `mision_hito` y emitiendo `asistencia_social:creada` (HU-25). |
| `PATCH` | `/api/incidentes/{id}` | `incidentes:kanban` | Declarar formalmente el incidente como `RESUELTO` (HU-86). Requiere que el incidente esté en `EN_ATENCION`, tenga al menos una misión táctica registrada, no mantenga misiones activas (`PLANIFICADA`, `DESPACHADA`, `EN_CURSO`) y cuente con al menos una misión efectiva en `COMPLETADA` o `CANCELADA`. Las misiones históricas en estado terminal `RECHAZADA` no bloquean la resolución. Si no tiene misiones, existen misiones abiertas o todas las misiones fueron rechazadas, responde `409 Conflict` con el código de dominio correspondiente. Persiste `estado = 'RESUELTO'`, `fecha_cierre = CURRENT_TIMESTAMP` y emite `incidente:actualizado` a las salas de mando y a las salas de las unidades asociadas. |

---

## 3. Códigos de Estado y Errores Esperables

- **`409 Conflict`:**
  - En `PATCH /api/incidentes/{id}` (HU-86): El incidente no está en `EN_ATENCION`, ya fue resuelto como `RESUELTO` o `NO_ABORDABLE`, no tiene misiones tácticas registradas (`INCIDENTE_SIN_MISIONES`), existe una resolución concurrente, mantiene misiones tácticas abiertas (`PLANIFICADA`, `DESPACHADA`, `EN_CURSO` — `MISIONES_ABIERTAS`) o todas sus misiones están en estado terminal `RECHAZADA` sin ninguna `COMPLETADA`/`CANCELADA` (`INCIDENTE_SIN_MISIONES_EFECTIVAS`). Las misiones `RECHAZADA` son terminales y no bloquean cuando existe una misión efectiva cerrada. La respuesta incluye `codigo` y, para misiones abiertas, `details.misionesAbiertas`.
  - En `POST /api/incidentes/manual`: Se detectaron reportes similares en la zona (requiere confirmación `forzarCreacion: true`).
  - En `POST /api/incidentes/avisos/{id}/verificar` o `descartar`: El aviso ya fue gestionado concurrentemente por otro operador.
  - En `PATCH /api/incidentes/{id}/tipologia`: La patrulla debe haber aceptado la misión previamente (`estado = EN_CURSO`). Si la misión está en `DESPACHADA` o no existe misión de verificación para el incidente, se rechaza la operación.
  - En `POST /api/incidentes/{id}/asistencia-social` (HU-25): El incidente no se encuentra en estado `RESUELTO`, no registra personas afectadas ni `requiere_asistencia_social = true`, el profesional seleccionado no tiene rol `ASISTENTE_SOCIAL` activo en estado `disponible`, o ya existe un evento de asistencia social vinculado en estado `EN_EVALUACION_FIBE` / `FINALIZADO`.
  - En `POST /api/incidentes/{id}/prioridad/calcular` y `PATCH /api/incidentes/{id}/prioridad`: El incidente está cerrado (`RESUELTO` / `NO_ABORDABLE`), no existe misión `VERIFICACION` `EN_CURSO` con `patrulla_id` asignada o la patrulla fue dada de baja.
- **`400 Bad Request`:**
  - Cuerpo JSON inválido, datos requeridos ausentes, o motivo de descarte menor a 5 caracteres.
  - En `GET /api/incidentes`: `vista` distinta de `kanban` / `supervision`, fechas con formato distinto de `YYYY-MM-DD` o fecha de calendario inválida, `fechaDesde` posterior a `fechaHasta`, o rango superior a 366 días (H47).
  - En `PATCH /api/incidentes/{id}/tipologia`: Justificación ausente o menor a 5 caracteres, o tipo de incidente inactivo en base de datos.
  - En `PATCH /api/incidentes/{id}/prioridad`: La prioridad seleccionada difiere de la `prioridad_sugerida` calculada autoritativamente (incluyendo evaluación vía `familias` o `riesgosActivos`) sin `justificacion_prioridad` de al menos 5 caracteres.
- **`401 Unauthorized`:**
  - Cabecera `Authorization: Bearer <token>` ausente, inválida o expirada.
- **`403 Forbidden`:**
  - En `GET /api/incidentes` y `GET /api/incidentes/{id}`: el usuario autenticado no posee `incidentes:kanban` ni `incidentes:leer` (H47).
  - El usuario no posee el rol ni permiso necesario para la operación solicitada (`misiones:terreno:verificar`, `crear_incidente_manual`, `misiones:asignar`, etc.). En particular, el rol `SUPERVISOR` recibe `403` ante cualquier intento de creación manual, reclasificación, cambio de prioridad o despacho de misiones.
  - En `PATCH /api/incidentes/{id}/tipologia`, `POST /api/incidentes/{id}/prioridad/calcular` y `PATCH /api/incidentes/{id}/prioridad`: El funcionario autenticado no forma parte de la patrulla verificadora asignada a la misión.
- **`404 Not Found`:**
  - No existe el recurso o código de seguimiento consultado.
  - En `PATCH /api/incidentes/{id}/tipologia` y `/prioridad`: Incidente, tipo de incidente o misión especificada no existen.
- **`500 Internal Server Error`:**
  - Error no controlado o fallo de conexión a la base de datos.

---

## 4. Integración y Eventos en Tiempo Real (Socket.io)

- **`sala:call-center`:**
  - `aviso:nuevo`: Notifica nuevo aviso preliminar para refrescar la grilla de pendientes.
  - `aviso:verificado`: Notifica promoción a incidente formal `{ avisoId, incidenteId, folio }`.
  - `aviso:descartado`: Notifica descarte del aviso `{ avisoId, motivoDescarte }`.
- **`sala:encargados`:**
  - `incidente:creado`: Nueva tarjeta para la columna "Reportado" en el tablero Kanban. Invalida la caché del dashboard y gatilla el refresco automático de `GET /api/incidentes/kpis`.
  - `incidente:actualizado`: Notifica cambio de estado, despacho/cierre/rechazo multi-cuadrilla, resolución formal o reclasificación tipológica en tiempo real (`REPORTADO`, `VERIFICANDO`, `EN_ATENCION`, `RESUELTO`, etc.). Incluye `{ id, codigo, nuevoEstado, prioridad, cuadrillaAceptada, tieneMisionEnCurso, faenasCuadrillaCompletadas, apoyoSolicitado, requiereCuadrillaAdicional, detalleApoyoRequerido, tipoIncidenteId, tipoAfectacion, justificacion, actualizadoEn }` para actualizar reactivamente la tarjeta en el tablero Kanban. En la resolución formal HU-86 se emite con `nuevoEstado: 'RESUELTO'` y `fechaCierre` en formato ISO 8601 hacia las salas `sala:encargados`, `encargado`, `mapa` y las salas `patrulla:{id}` / `cuadrilla:{id}` de las unidades asociadas al incidente.
  - `mision:apoyo_solicitado`: Alerta prioritaria emitida hacia `encargado`, `sala:encargados` y `supervisor` cuando una cuadrilla en terreno solicita apoyo adicional (`apoyoSolicitado: true`, `requiereCuadrillaAdicional`, `detalleApoyoRequerido`, `prioridadAlerta: "ALTA"` - HU-44).
- **Campos enriquecidos en `GET /api/incidentes/{id}` y `GET /api/incidentes`:**
  - `personasAfectadas`: Cantidad consolidada de personas damnificadas constatadas en terreno (`reporte_terreno`) o en asistencia social vinculada (HU-25).
  - `eventoAsistenciaSocial`: Resumen del evento activo de asistencia social DGRD / FIBE vinculado al incidente (`id`, `codigo`, `estado`, `asistenteSocialId`, `asistenteSocialNombre`, `personasAfectadas`, `familiasAfectadas`, `prioridad`, `actualizadoEn`) o `null` (HU-25).
  - `bitacoraHitos` (solo en `GET /api/incidentes/{id}`): Lista cronológica de hitos de `mision_hito` asociados al incidente, incluyendo `DERIVACION_ASISTENCIA_SOCIAL` con el profesional asignado y metadatos FIBE / DGRD.
  - `reclasificacionTipologia`: `{ hitoId, misionId, misionCodigo, tipoAnterior, tipoNuevo, justificacion, registradoPor, creadoEn } | null` con la trazabilidad del último cambio de afectación en terreno.
  - `ultimoReporte`: `{ origen, reporteId, misionId, misionCodigo, evaluadorNombre, creadoEn, resumen, prioridadAsignada, versionReporte, esRectificacion } | null` con el reporte o constatación más reciente enviado por alguna misión del incidente.
  - Los títulos de misiones `VERIFICACION` se sincronizan automáticamente con `incidente.tipo_afectacion` al reclasificar.
- **`sala:seguimiento:{codigoSeguimiento}`:**
  - `incidente:estado_actualizado`: Actualiza el panel ciudadano con la nueva descripción y etiqueta comprensible.

---

## 5. Cómo Probar (Criterio CA-7 y Pruebas Operativas)

13. **Enriquecimiento dinámico de tiempos de espera y delegación (`200 OK` - CA-7):**
    ```bash
    curl -i "http://localhost:3000/api/incidentes/avisos?estado=TODOS&limit=10" \
      -H "X-User-Id: c1111111-1111-4111-8111-111111111111"
    ```
    *Respuesta esperada: HTTP 200 donde cada objeto retornado en `data` incluye el atributo `minutosEnEspera` (número entero $\ge 0$ calculado en tiempo real según la fecha de creación para alimentar el semáforo de urgencia del Call Center) y la propiedad `delegacionNombre: string | null` debidamente resuelta a partir de la relación territorial (`Norte`, `Sur`, `Costa`, `Calle Calle`).*

14. **Pre-cálculo y asignación de prioridad en terreno (`200 OK` - HU-38):**
    ```bash
    curl -X POST "http://localhost:3000/api/incidentes/{id}/prioridad/calcular" \
      -H "Authorization: Bearer <token_patrulla>" \
      -H "Content-Type: application/json" \
      -d '{"familias":[{"nucleoFamiliarTotal":3,"personasElectrodependientes":1}]}'

    curl -X PATCH "http://localhost:3000/api/incidentes/{id}/prioridad" \
      -H "Authorization: Bearer <token_patrulla>" \
      -H "Content-Type: application/json" \
      -d '{"prioridad":"ALTA","justificacion_prioridad":"Se estabilizó suministro de respaldo para paciente electrodependiente.","familias":[{"nucleoFamiliarTotal":3,"personasElectrodependientes":1}]}'
    ```

15. **Resolución formal de incidente (`200 OK` / `409 Conflict` - HU-86):**

    ```bash
    # Éxito: todas las misiones tácticas están COMPLETADA/CANCELADA (las RECHAZADA históricas no bloquean)
    curl -i -X PATCH "http://localhost:3000/api/incidentes/{id}" \
      -H "Authorization: Bearer <token_encargado>" \
      -H "Content-Type: application/json" \
      -d '{"estado":"RESUELTO"}'
    ```

    *Respuesta esperada `200 OK`:*
    ```json
    {
      "message": "Incidente declarado RESUELTO exitosamente.",
      "data": {
        "id": "a1e10000-0000-4000-8000-000000000004",
        "codigo": "INC-EST-0004",
        "estado": "RESUELTO",
        "fechaCierre": "2026-12-01T17:25:00.000Z",
        "actualizadoEn": "2026-12-01T17:25:00.000Z"
      }
    }
    ```

    ```bash
    # Rechazo: existe al menos una misión abierta
    curl -i -X PATCH "http://localhost:3000/api/incidentes/{id}" \
      -H "Authorization: Bearer <token_encargado>" \
      -H "Content-Type: application/json" \
      -d '{"estado":"RESUELTO"}'
    ```

    *Respuesta esperada `409 Conflict`:*
    ```json
    {
      "message": "No es posible declarar el incidente como RESUELTO: existen misiones tácticas abiertas (MIS-EST-0002 (EN_CURSO)). Todas las misiones deben estar COMPLETADA o CANCELADA.",
      "codigo": "MISIONES_ABIERTAS",
      "details": {
        "misionesAbiertas": [
          {
            "id": "d1e10000-0000-4000-8000-000000000002",
            "codigo": "MIS-EST-0002",
            "estado": "EN_CURSO",
            "tipoMision": "ATENCION_CUADRILLA"
          }
        ]
      }
    }
    ```

---

## 6. Vista de Supervisión en Solo Lectura (H47)

La historia **H47** habilita al rol `SUPERVISOR` para consultar los incidentes de toda la comuna sin permisos operativos ni riesgo de alteraciones accidentales:

- **Control RBAC separado (`incidentes:leer`):** Creado en la migración `063_permiso_incidentes_leer.ts` y asignado a `ADMIN` y `SUPERVISOR`. Permite consultar `GET /api/incidentes`, `GET /api/incidentes/{id}` y `GET /api/evidencia/adjuntos` sin conceder `incidentes:kanban` ni permisos de escritura/despacho (`crear_incidente_manual`, `misiones:asignar`, `misiones:terreno:verificar`).
- **Alcance territorial comunal:** El Supervisor visualiza incidentes de todas las delegaciones de Valdivia y puede filtrar opcionalmente por `delegacionId`, `estado`, `prioridad`, `tipoAfectacion`, `busqueda` (comodines `%`, `_` y `\` saneados según estándar H34) y rango de fechas (`fechaDesde`, `fechaHasta`).
- **Parámetro `vista=supervision`:**
  - Ordena priorizando incidentes activos (`EN_ATENCION` → `VERIFICANDO` → `REPORTADO`) antes que los cerrados (`RESUELTO`, `NO_ABORDABLE`), desempatando por `creado_en DESC` e `id DESC`.
  - Si no se especifican filtros de fecha (`fecha`, `soloHoy`, `fechaDesde`, `fechaHasta`), muestra siempre todos los incidentes activos y limita los cerrados a los últimos **30 días** (`America/Santiago`). Si el cliente envía `fechaDesde` o `fechaHasta`, ese rango prevalece (máximo 366 días).
  - Omite subconsultas exclusivas de tarjetas Kanban para mantener latencia baja. Sin el parámetro `vista` (o con `vista=kanban`), el comportamiento del tablero del Encargado se conserva intacto.
- **Protección de datos personales (PII):** En `GET /api/incidentes/{id}`, cuando el usuario autenticado no es `Administrador` y no posee `incidentes:kanban` (solo `incidentes:leer`), el backend enmascara `informante.rut` (ej. `12.***.***-9`) e `informante.telefono` (ej. `+56 9 **** 3344`), conservando el nombre de pila, y retorna `asteriskCallId: null` y `asteriskCallerPhone: null`.
- **Trazabilidad con `sgrai-web`:** Esta especificación alimenta la vista `/gestion/supervisor/incidentes` y el drawer de solo lectura descritos en el manual de usuario del Supervisor del repositorio `sgrai-web` (donde el tiempo transcurrido se calcula entre `creadoEn` y `fechaCierre` para incidentes cerrados, con respaldo en `actualizadoEn`).

### Ejemplo de consulta de supervisión (`200 OK`)

```bash
curl -i "http://localhost:3001/api/incidentes?vista=supervision&page=1&limit=20" \
  -H "Authorization: Bearer <token_supervisor>"
```

---

## Capa Cartográfica de Incidentes Activos (HU-49 / H19)

- `GET /api/incidentes/mapa`: Soporta `requiereAsistenciaSocial=true` (filtro Ficha FIBE) y `formato=geojson` (además del formato estándar por defecto) para el Centro de Incidentes (H19). Requiere `geolocalizacion:mapa:leer` o `incidentes:kanban`. Ver detalle en [`docs/api/geolocalizacion.md`](./geolocalizacion.md).

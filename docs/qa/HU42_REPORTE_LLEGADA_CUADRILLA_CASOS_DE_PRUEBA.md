# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-42 — Reporte de Llegada a Terreno por Delegado de Cuadrilla (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Misiones / Operaciones Tácticas en Terreno (`sgrai-api` — `POST /api/misiones/{id}/llegada`).  
> **Historia de Usuario:** HU-42 — *"Como Delegado de cuadrilla Quiero reportar la llegada a terreno del equipo capturando la hora y coordenadas geográficas actuales. Para notificar a la central que la brigada ya se encuentra en el lugar y permitir el cálculo preciso de los tiempos de respuesta del servicio."*  
> **Desarrollador Asignado:** `MayraCarrillo`  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/H42-reporte-llegada-cuadrilla`  
> **Fecha de Auditoría Inicial:** 02/12/2026 20:50  
> **Fecha de Re-Test:** *(Pendiente)*  
> **Estado de Certificación:** 🔴 **RECHAZADO EN CODE REVIEW (`Changes Requested` — 5 Defectos Reales Detectados: 1 Crítico, 3 Altos, 1 Medio)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se realizó la auditoría forense integral sobre la rama `feature/H42-reporte-llegada-cuadrilla` mediante revisión de código fuente, análisis de esquema y migraciones Kysely (`npm run db:migrate`), verificación estática (`npx tsc --noEmit` y `npm run lint`), ejecución completa de la suite Vitest (`106` archivos / `1063` pruebas), pruebas en vivo vía HTTP (`cURL` con `Authorization: Bearer <JWT>` y cabecera interna `x-user-id`), verificación transaccional directa contra PostgreSQL 16 + PostGIS (tanto en entorno integrado como en base de datos limpia migrada desde cero) e inspección de publicación de eventos en tiempo real sobre el canal Redis Pub/Sub `sgrai:socket-events`.

Si bien el endpoint `POST /api/misiones/{id}/llegada` resuelve correctamente los controles base de autenticación JWT/RBAC (`401` / `403`), pertenencia de delegado (`403`), validación de rango WGS84 (`400`), serialización concurrente mediante `FOR UPDATE OF mision` (`409`) y exposición en `GET /api/misiones/{id}`, **la rama no es apta para integración a `develop` (`Changes Requested`)** debido a **5 defectos reales** que comprometen la compatibilidad de migraciones en producción, la integridad de telemetría de ex-integrantes, la entrega en tiempo real por Redis Pub/Sub, los invariantes del Sistema de Comando de Incidentes (ICS) y el contrato OpenAPI:

1. **`BUG-H42-API-01` (Crítico — Bloqueante):** `reportarLlegadaCuadrillaRepo` inserta obligatoriamente en la columna `mision_hito.ubicacion`, pero dicha columna no existe en la tabla creada por `028_mision_hito_bitacora.ts` (rama `develop`), provocando **`HTTP 500 Internal Server Error`** al ejecutar el endpoint contra una base de datos integrada previamente migrada. Adicionalmente, la migración `044_mision_hito_y_permiso_llegada_terreno.ts` queda numerada detrás del rango ya ejecutado (`045`–`084`), duplica y sobrescribe el permiso `misiones:terreno:ejecutar` gestionado por `057_permiso_misiones_terreno_ejecutar.ts`, y su método `down()` elimina por completo la tabla `mision_hito` y el permiso RBAC compartido con HU-40 y HU-41.
2. **`BUG-H42-API-02` (Alto — Integridad de Datos y Baja Lógica):** La consulta sobre `cuadrilla_personal` en `reportarLlegadaCuadrillaRepo` omite los filtros `.where("activo", "=", true)` y `.where("desvinculado_en", "is", null)`, y no restringe la actualización a cuentas activas (`usuario.activo = true`), sobrescribiendo las coordenadas GPS y marca temporal de ex-integrantes desvinculados y de usuarios inactivos.
3. **`BUG-H42-API-03` (Alto — Tiempo Real Socket.io / Redis Pub/Sub):** Cuando `ioInstance` es `null` (ejecución estándar desde Route Handlers hacia Redis Pub/Sub), `notificarHitoMisionRegistrado` publica el evento `mision:hito_registrado` exclusivamente en la sala `"encargado"`, omitiendo `"sala:encargados"`, `"supervisor"` y `"mision:{misionId}"`. Cuando `ioInstance` sí está inicializado en memoria, emite además un broadcast global `(ioInstance as any).emit(...)` que duplica entregas y filtra eventos a sockets fuera de sala. En paralelo, `reportarLlegadaCuadrillaService` invoca `notificarMisionActualizada` sin `tipoMision`, `cuadrillaNombre`, `incidenteId`, `incidenteCodigo`, `prioridad` ni `fechaInicio`.
4. **`BUG-H42-API-04` (Alto — Reglas de Negocio ICS):** `reportarLlegadaCuadrillaRepo` no valida que la cuadrilla siga activa (`activo = true`, `eliminado_en IS NULL`, `estado != 'NO_DISPONIBLE'`) ni que el incidente asociado no esté en estado terminal (`RESUELTO` o `NO_ABORDABLE`), permitiendo transicionar a `EN_CURSO` incluso misiones en estado `PLANIFICADA` sin sincronizar el estado de la cuadrilla, su dotación humana ni el incidente. Asimismo, la nueva subconsulta `cuadrilla_en_terreno` en `incidente-kanban.repository.ts` evalúa misiones con estado `NOT IN ('CANCELADA', 'RECHAZADA')`, manteniendo `cuadrillaEnTerreno: true` cuando existe una misión previa `COMPLETADA` y una nueva misión `DESPACHADA` sin arribo.
5. **`BUG-H42-API-05` (Medio — Contrato OpenAPI / Calidad de Pruebas):** El contrato OpenAPI en `GET /openapi.json` declara el header `authorization` como `required: true` (interfiriendo con `BearerAuth` y el header `x-user-id` en entornos de prueba), omite `required: true` en `requestBody` y carece de esquemas de respuesta para códigos de error `4xx`/`5xx`. Además, `npm run lint` reporta una advertencia por importación sin uso (`BadRequestError`) en `src/app/api/misiones/[id]/llegada/__tests__/route.test.ts` y la cobertura unitaria de servicio y repositorio omite resiliencia ante fallo de Redis y estados terminales.

### 1.1 Métricas Consolidadas de Calidad

| Métrica de Calidad | Auditoría Inicial (02/12/2026) | Re-Test | Estado Actual |
|---|:---:|:---:|---|
| **Total de Casos de Prueba en Matriz** | **21** | *(Pendiente)* | 5 Defectos + 16 Casos Funcionales, Seguridad, ICS, DB y Contrato |
| **Casos Aprobados (Passed)** | **16** | *(Pendiente)* | 76.2% de casos verificados en verde |
| **Defectos Abiertos (Open / Failed)** | **5** | *(Pendiente)* | 1 Crítico, 3 Altos, 1 Medio |
| **Defectos Corregidos (Closed)** | **0** | *(Pendiente)* | Pendiente de resolución en rama |
| **Tasa de Aprobación (% Pass)** | **76.2%** | *(Pendiente)* | 🔴 **NO APTO PARA MERGE (`Changes Requested`)** |
| **Suite Automatizada (Vitest Global)** | **106 archivos / 1063 tests pass** | — | Ejecución completa en `15.40s` (pruebas con mocks de BD y socket) |
| **Suite Focalizada HU-42 (Vitest)** | **4 archivos / 21 tests pass** | — | `npm test -- -t "HU-42|ReportarLlegada"` (`1042` skipped) |
| **Chequeo de Tipos (`tsc --noEmit`) y ESLint** | `0` errores `tsc` / `0` errores lint (`3` warnings) | — | 1 warning en `llegada/__tests__/route.test.ts:9` (`BadRequestError`) |
| **Ejecución contra PostgreSQL 16 Integrado** | 🔴 **HTTP 500** (`mision_hito.ubicacion` ausente) | — | Funcional únicamente tras migrar `044` en BD limpia |

---

## 2. Registro Técnico de Defectos

### `BUG-H42-API-01`: Migración `044_mision_hito_y_permiso_llegada_terreno.ts` Fuera de Secuencia Frente a `028`/`057`, Columna `mision_hito.ubicacion` Ausente (`HTTP 500`) y `down()` Destructivo
* **Severidad:** **CRÍTICA** (Bloqueante en Entorno Integrado / Integridad de Migraciones Kysely).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/lib/db/migrations/044_mision_hito_y_permiso_llegada_terreno.ts` (líneas 9–97)
  * `src/modules/misiones/mision.repository.ts` (línea 3107)
* **Descripción Técnica:**  
  `reportarLlegadaCuadrillaRepo` (`src/modules/misiones/mision.repository.ts:3107`) ejecuta un `INSERT INTO mision_hito` especificando la columna `ubicacion`. Sin embargo, la tabla `mision_hito` creada en `develop` por `028_mision_hito_bitacora.ts` no define dicha columna, y el permiso `misiones:terreno:ejecutar` ya es gestionado por `057_permiso_misiones_terreno_ejecutar.ts`. La migración `044_mision_hito_y_permiso_llegada_terreno.ts` de esta rama:
  1. Queda numerada (`044`) por debajo de migraciones ya ejecutadas en entornos integrados (`045`–`084`), por lo que el endpoint falla con **`HTTP 500 Internal Server Error`** si se despliega sobre una base de datos migrada desde `develop` que no haya ejecutado `044`.
  2. Duplica la creación de `mision_hito` (`028`) y sobrescribe mediante `ON CONFLICT (codigo) DO UPDATE` la descripción del permiso `misiones:terreno:ejecutar` (`057`), utilizando además un UUID fijo `'00000000-0000-4000-8000-000000000001'` para `asignado_por_id` sin respaldo.
  3. Su método `down()` ejecuta `DELETE FROM rol_permiso`, `DELETE FROM permiso WHERE codigo = 'misiones:terreno:ejecutar'` y `DROP TABLE IF EXISTS mision_hito`, destruyendo la tabla compartida con `028` / `055` y el permiso utilizado por HU-40 y HU-41.
* **Pasos para Reproducir:**
  1. Utilizar la base de datos integrada `sgrai` con las migraciones `028_mision_hito_bitacora` y `057_permiso_misiones_terreno_ejecutar` aplicadas (`\d mision_hito` sin columna `ubicacion`).
  2. Enviar `POST http://localhost:3001/api/misiones/99990042-0000-4000-8000-000000000051/llegada` con un delegado autorizado y payload WGS84 válido.
* **Resultado Actual vs. Esperado:**  
  * **Actual:** El servidor responde `HTTP 500 Internal Server Error` (`{"message":"Error interno del servidor al procesar el reporte de llegada a terreno."}`).
  * **Esperado:** Una migración incremental dedicada exclusivamente a `mision_hito.ubicacion` (y su índice GIST), numerada en rango libre posterior a `058`, con `down()` seguro (`DROP INDEX IF EXISTS` y `ALTER TABLE mision_hito DROP COLUMN IF EXISTS ubicacion`), permitiendo que el endpoint responda `HTTP 201 Created`.

---

### `BUG-H42-API-02`: Actualización de `personal.ultima_ubicacion` Sobre Ex-Integrantes Desvinculados (`cuadrilla_personal.activo = false` / `desvinculado_en IS NOT NULL`) y Usuarios Inactivos
* **Severidad:** **ALTA** (Corrupción de Telemetría Histórica / Incumplimiento de Baja Lógica de Dotación).
* **Estado:** 🔴 **ABIERTO**
* **Archivo Afectado:** `src/modules/misiones/mision.repository.ts` (líneas 3138–3169)
* **Descripción Técnica:**  
  Al actualizar la ubicación de la brigada tras reportar llegada a terreno, la consulta a `cuadrilla_personal` (líneas 3139–3143):
  ```typescript
  const integrantesCuadrilla = await trx
    .selectFrom("cuadrilla_personal")
    .select("personal_id")
    .where("cuadrilla_id", "=", mision.cuadrilla_id)
    .execute();
  ```
  omite las condiciones `.where("activo", "=", true)` y `.where("desvinculado_en", "is", null)`, contraviniendo el patrón utilizado en `aceptarMisionPatrullaRepo` (`líneas 2064-2065`), `marcarDotacionCuadrillaEnMision` (`líneas 859-860`), `liberarDotacionCuadrillaDeMision` (`líneas 2728-2729`) y lo documentado en `docs/api/misiones.md` (línea 286). Asimismo, `updateTable("personal")` no filtra por cuentas activas (`usuario.activo = true`), actualizando funcionarios deshabilitados del sistema.
* **Pasos para Reproducir:**
  1. Asociar a una cuadrilla un delegado activo, un brigadista activo, un brigadista desvinculado históricamente (`cuadrilla_personal.activo = false`, `desvinculado_en = CURRENT_TIMESTAMP - interval '5 days'`) y un integrante cuyo usuario tenga `usuario.activo = false`.
  2. Invocar `reportarLlegadaCuadrillaService` con coordenadas `(-39.81422, -73.24591)`.
* **Resultado Actual vs. Esperado:**  
  * **Actual:** Retorna `miembrosActualizados: 4` y sobrescribe `ultima_ubicacion = POINT(-73.24591 -39.81422)` y `ultima_actualizacion_ubicacion` tanto del brigadista desvinculado como del usuario inactivo.
  * **Esperado:** Actualizar únicamente al delegado y a los integrantes activos vigentes (`activo = true AND desvinculado_en IS NULL`) con `usuario.activo = true`, retornando `miembrosActualizados: 2`.

---

### `BUG-H42-API-03`: Asimetría de Salas en `notificarHitoMisionRegistrado` (Redis Pub/Sub), Broadcast Global Duplicado en Memoria y Metadatos Omitidos en `notificarMisionActualizada`
* **Severidad:** **ALTA** (Falla de Sincronización en Tiempo Real en el Centro de Mando H23).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/lib/socket/index.ts` (líneas 1031–1074)
  * `src/modules/misiones/mision.service.ts` (líneas 461–468)
* **Descripción Técnica:**  
  1. En `notificarHitoMisionRegistrado` (`src/lib/socket/index.ts:1061-1073`), cuando `ioInstance` es `null` (arquitectura estándar de Route Handlers Next.js comunicándose con `src/server.ts` mediante Redis Pub/Sub), el publicador envía un único mensaje hacia `"room": "encargado"`. Se omiten las salas `"sala:encargados"`, `"supervisor"` y `` `mision:${payload.misionId}` `` documentadas en `docs/api/misiones.md:973` y requeridas para la actualización en vivo de la línea de tiempo del Encargado (H23).
  2. Cuando `ioInstance` está presente (`src/lib/socket/index.ts:1057`), se mantiene una emisión global `(ioInstance as any).emit("mision:hito_registrado", payload)` adicional a las 4 salas, duplicando el evento en los clientes suscritos y exponiéndolo a sockets no autorizados (ej. seguimiento ciudadano).
  3. En `reportarLlegadaCuadrillaService` (`src/modules/misiones/mision.service.ts:461-468`), la llamada a `notificarMisionActualizada` omite `tipoMision`, `cuadrillaNombre`, `incidenteId`, `incidenteCodigo`, `prioridad`, `fechaInicio` y las propiedades `hito.creadoEn` / `hito.registradoPorId` del tipo `MisionActualizadaPayload`.
* **Pasos para Reproducir:**
  1. Suscribirse al canal Redis `sgrai:socket-events` y ejecutar `reportarLlegadaCuadrillaService`.
  2. Observar los mensajes publicados en Redis y comparar las emisiones en memoria con `setSocketServer`.
* **Resultado Actual vs. Esperado:**  
  * **Actual:** En Redis se registra 1 único evento `mision:hito_registrado` para `"room": "encargado"` (frente a 5 publicaciones de `mision:actualizada`), sin alcanzar `sala:encargados`, `supervisor` ni `mision:{id}`. Con `ioInstance` se emiten 5 eventos incluyendo `GLOBAL_ALL_SOCKETS`.
  * **Esperado:** Emisión simétrica en memoria y Redis Pub/Sub hacia `["encargado", "sala:encargados", "supervisor", \`mision:${payload.misionId}\`]` sin broadcast global, junto con el payload completo de `notificarMisionActualizada`.

---

### `BUG-H42-API-04`: Omisión de Invariantes ICS en `reportarLlegadaCuadrillaRepo` (Cuadrilla Dada de Baja, Misión `PLANIFICADA`, Incidente Terminal) y Filtro de `cuadrillaEnTerreno` en Kanban
* **Severidad:** **ALTA** (Violación de Reglas Operativas del Sistema de Comando de Incidentes).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/modules/misiones/mision.repository.ts` (líneas 3041–3080 y 3122–3136)
  * `src/modules/incidentes/incidente-kanban.repository.ts` (líneas 218–231)
* **Descripción Técnica:**  
  1. `reportarLlegadaCuadrillaRepo` no selecciona ni valida `cuadrilla.activo`, `cuadrilla.eliminado_en`, `cuadrilla.estado`, `mision.incidente_id` ni `incidente.estado`. Esto permite registrar un arribo a terreno sobre cuadrillas dadas de baja lógica (`activo = false`, `eliminado_en IS NOT NULL`) o en estado `NO_DISPONIBLE`, sobre incidentes ya cerrados (`RESUELTO` / `NO_ABORDABLE`) e incluso sobre misiones en estado `PLANIFICADA` (no despachadas ni aceptadas), transicionando la misión a `EN_CURSO` sin actualizar `cuadrilla.estado`, `usuario.estado_operativo` ni `incidente.estado`.
  2. En `incidente-kanban.repository.ts:229`, la subconsulta de `cuadrilla_en_terreno` filtra `mision.estado NOT IN ('CANCELADA', 'RECHAZADA')`, por lo que ante un incidente con una misión previa `COMPLETADA` y una nueva cuadrilla en estado `DESPACHADA` (sin llegada reportada aún), el resumen Kanban retorna `cuadrillaEnTerreno: true` junto a `tieneMisionDespachada: true` y `tieneMisionEnCurso: false`.
* **Pasos para Reproducir:**
  1. Crear una misión `PLANIFICADA` (`MIS-QA-H42-3`) asignada a una cuadrilla dada de baja (`activo = false`, `eliminado_en = CURRENT_TIMESTAMP`, `estado = 'NO_DISPONIBLE'`) y vinculada a un incidente en estado `RESUELTO`.
  2. Invocar `reportarLlegadaCuadrillaService` sobre dicha misión.
  3. Para Kanban, marcar una misión con `LLEGADA_TERRENO` como `COMPLETADA` y crear una segunda misión `ATENCION_CUADRILLA` en estado `DESPACHADA` sobre el mismo incidente; consultar `listarIncidentesKanbanService`.
* **Resultado Actual vs. Esperado:**  
  * **Actual:** La misión `PLANIFICADA` transiciona exitosamente a `EN_CURSO` con cuadrilla eliminada e incidente `RESUELTO`; el tablero Kanban reporta `cuadrillaEnTerreno: true` pese a que no existe ninguna cuadrilla en curso en terreno.
  * **Esperado:** Rechazar con `ConflictError` (`HTTP 409`) si la cuadrilla está dada de baja o `NO_DISPONIBLE`, si el incidente está cerrado (`RESUELTO` / `NO_ABORDABLE`) o si la misión no ha sido despachada/aceptada (`PLANIFICADA`), y sincronizar estado de cuadrilla/incidente si transiciona desde `DESPACHADA`. En Kanban, validar misiones activas (`estado = 'EN_CURSO'`) para `cuadrillaEnTerreno`.

---

### `BUG-H42-API-05`: Divergencia de Contrato OpenAPI en `POST /api/misiones/{id}/llegada`, Advertencia ESLint en Test de Ruta y Cobertura Unitaria Incompleta
* **Severidad:** **MEDIA** (Contrato OpenAPI / Calidad de Pruebas).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/lib/openapi/index.ts` (líneas 1614–1656)
  * `src/app/api/misiones/[id]/llegada/__tests__/route.test.ts` (línea 9)
  * `src/modules/misiones/__tests__/mision-llegada.service.test.ts` y `mision-llegada.repository.test.ts`
* **Descripción Técnica:**  
  1. En `src/lib/openapi/index.ts:1615`, la definición del parámetro `authorization` omite `.optional()`, generando en `GET /openapi.json` un parámetro de cabecera `"name": "authorization", "in": "header", "required": true` redundante con `security: [{ BearerAuth: [] }]` e incompatible con clientes que autentican mediante `x-user-id` o esquema estándar Bearer.
  2. En la línea 1625, `request.body` omite `required: true` aunque `latitud` y `longitud` son obligatorios, y las respuestas `400`, `401`, `403`, `404`, `409` y `500` no especifican esquema de cuerpo JSON (`MensajeGenericoResponseSchema`).
  3. `npm run lint` emite una advertencia `@typescript-eslint/no-unused-vars` en `src/app/api/misiones/[id]/llegada/__tests__/route.test.ts:9` (`BadRequestError` importado sin uso).
  4. `mision-llegada.service.test.ts` cuenta con un único caso de prueba (sin verificar tolerancia a fallos del broker Redis/Socket.io), y `mision-llegada.repository.test.ts` no prueba estados terminales (`COMPLETADA`, `CANCELADA`, `RECHAZADA`) ni ausencia de `cuadrilla_id`.
* **Pasos para Reproducir:**
  1. Consultar `GET http://localhost:3001/openapi.json` e inspeccionar `paths['/api/misiones/{id}/llegada'].post`.
  2. Ejecutar `npm run lint`.
* **Resultado Actual vs. Esperado:**  
  * **Actual:** OpenAPI exige parámetro header `authorization` con `required: true`, marca `requestBody` sin `required: true` y omite schemas de error; ESLint muestra warning en `route.test.ts:9`.
  * **Esperado:** Header `authorization` opcional (alineado con `POST /api/misiones` y `POST /api/misiones/{id}/aceptar`), `requestBody` con `required: true`, respuestas de error tipadas, `0` warnings en archivos de HU-42 y pruebas unitarias para resiliencia de sockets y estados inválidos.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H42-API-01` | Migración 044 fuera de secuencia frente a 028/057, columna mision_hito.ubicacion ausente causando HTTP 500 en BD integrada y down() destructivo | Integridad / DB | Migración / API / BD | Crítica | Base de datos migrada con rama develop (028_mision_hito_bitacora y 057_permiso_misiones_terreno_ejecutar) sin columna ubicacion en mision_hito | POST /api/misiones/99990042-0000-4000-8000-000000000051/llegada [x-user-id: 99990042-0000-4000-8000-000000000001] {"latitud":-39.81422,"longitud":-73.24591,"observaciones":"Llegada QA H42"} | Migración incremental idempotente sin colisionar con 028/057 y HTTP 201 Created persistiendo hito LLEGADA_TERRENO | HTTP 500 Internal Server Error en BD integrada por columna ubicacion ausente; 044 sobrescribe permiso 057 y su down() elimina mision_hito | ABIERTO | 02/12/2026 20:47 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H42-API-02` | Actualización indebida de personal.ultima_ubicacion para ex-integrantes desvinculados en cuadrilla_personal y usuarios inactivos | Integridad / Baja Lógica | Repositorio / PostgreSQL | Alta | Cuadrilla con 1 delegado activo, 1 brigadista activo, 1 brigadista desvinculado (activo=false, desvinculado_en!=null) y 1 integrante con usuario.activo=false | reportarLlegadaCuadrillaService("99990042-0000-4000-8000-000000000051", "99990042-0000-4000-8000-000000000001", false, {latitud:-39.81422,longitud:-73.24591}) | Actualiza únicamente a los 2 funcionarios activos vinculados y retorna miembrosActualizados: 2 | Retorna miembrosActualizados: 4 y sobrescribe ultima_ubicacion = POINT(-73.24591 -39.81422) en ex-integrante desvinculado y usuario inactivo | ABIERTO | 02/12/2026 20:47 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H42-API-03` | Asimetría de salas Redis Pub/Sub en notificarHitoMisionRegistrado, emisión global duplicada en ioInstance y payload incompleto en notificarMisionActualizada | Tiempo Real / Socket.io | Socket / Service / Redis | Alta | Route Handler operando vía Redis Pub/Sub (ioInstance null) y verificación directa con setSocketServer | Suscripción Redis a canal sgrai:socket-events durante reportarLlegadaCuadrillaService e invocación con mock ioInstance | mision:hito_registrado emitido simétricamente a encargado, sala:encargados, supervisor y mision:{id} sin broadcast global; notificarMisionActualizada con metadatos completos | En Redis publica únicamente en room "encargado" omitiendo sala:encargados, supervisor y mision:{id}; con ioInstance emite broadcast global duplicado; payload mision:actualizada incompleto | ABIERTO | 02/12/2026 20:47 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H42-API-04` | Omisión de invariantes ICS (cuadrilla dada de baja/NO_DISPONIBLE, misión PLANIFICADA sin sincronizar cuadrilla/incidente e incidente RESUELTO) y filtro de cuadrillaEnTerreno en Kanban | Negocio / ICS | Repositorio / Kanban / BD | Alta | Misión PLANIFICADA asignada a cuadrilla eliminada (activo=false, eliminado_en!=null, estado=NO_DISPONIBLE) e incidente RESUELTO; incidente con misión previa COMPLETADA y nueva DESPACHADA | reportarLlegadaCuadrillaService("99990042-0000-4000-8000-000000000053", ...) y listarIncidentesKanbanService({page:1,limit:10}) | HTTP 409 Conflict bloqueando arribo sobre cuadrilla eliminada, misión PLANIFICADA o incidente cerrado; Kanban cuadrillaEnTerreno=false si la nueva misión está DESPACHADA | reportarLlegadaCuadrillaRepo transiciona la misión PLANIFICADA a EN_CURSO pese a cuadrilla eliminada e incidente RESUELTO; Kanban retorna cuadrillaEnTerreno: true | ABIERTO | 02/12/2026 20:48 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H42-API-05` | Divergencia OpenAPI en POST /api/misiones/{id}/llegada (authorization required y requestBody sin required: true), warning ESLint en route.test.ts y cobertura parcial | Contrato / Calidad | OpenAPI / ESLint / Vitest | Media | Especificación generada en GET /openapi.json y ejecución de npm run lint | GET http://localhost:3001/openapi.json y npm run lint | Parámetro authorization opcional junto a BearerAuth, requestBody con required: true, esquemas de error tipados y 0 warnings en archivos HU-42 | OpenAPI marca header authorization con required: true y requestBody sin required: true ni schemas de error; eslint reporta warning unused-vars en route.test.ts:9 | ABIERTO | 02/12/2026 20:46 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H42-API-01` | Registro exitoso de hito LLEGADA_TERRENO, transición de misión DESPACHADA a EN_CURSO e inicialización de fecha_inicio en BD migrada | Funcional | Servicio / Repositorio / BD | Crítica | Base de datos limpia con todas las migraciones aplicadas (001 a 072, incluyendo 044) y misión ATENCION_CUADRILLA DESPACHADA | reportarLlegadaCuadrillaService("99990042-0000-4000-8000-000000000051", "99990042-0000-4000-8000-000000000001", false, {latitud:-39.81422,longitud:-73.24591,observaciones:"Equipo arribando al punto"}) | Retorna DTO con estadoMision: "EN_CURSO", hito: "LLEGADA_TERRENO", mensaje de éxito y fija mision.fecha_inicio con CURRENT_TIMESTAMP | Servicio retorna hitoId UUID, estadoMision: "EN_CURSO", hito: "LLEGADA_TERRENO", descripcion con observaciones y fecha registradoEn ISO 8601 | APROBADO | 02/12/2026 20:47 | - | feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42) |
| `CP-H42-API-02` | Persistencia de coordenadas WGS84 (latitud, longitud, geometría PostGIS ubicacion) y usuario registrador en mision_hito | Funcional / Geo | Repositorio / PostgreSQL | Crítica | Misión válida de cuadrilla en BD con columna mision_hito.ubicacion disponible | Inserción en mision_hito mediante reportarLlegadaCuadrillaService con latitud: -39.81422 y longitud: -73.24591 | Fila insertada en mision_hito con hito='LLEGADA_TERRENO', registrado_por_id del delegado, latitud/longitud y Point(4326) | Verificado en PostgreSQL: hito persistido con latitud -39.81422, longitud -73.24591 y registradoPor id 99990042-0000-4000-8000-000000000001 | APROBADO | 02/12/2026 20:47 | - | feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42) |
| `CP-H42-API-03` | Actualización atómica de personal.ultima_ubicacion (Point 4326) y ultima_actualizacion_ubicacion para delegado y brigadista activo | Funcional / Telemetría | Repositorio / PostgreSQL | Crítica | Delegado y brigadista activo vinculados a la cuadrilla con filas en tabla personal | Consulta PostGIS ST_AsText(ultima_ubicacion) y ultima_actualizacion_ubicacion tras reportarLlegadaCuadrillaService | Ambos funcionarios activos actualizados con POINT(-73.24591 -39.81422) y timestamp actual | Verificado en PostgreSQL: delegado (...0011) y brigadista activo (...0012) reflejan POINT(-73.24591 -39.81422) y timestamp 2026-12-02T23:47:57.314Z | APROBADO | 02/12/2026 20:47 | - | feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42) |
| `CP-H42-API-04` | Trazabilidad inmediata del hito LLEGADA_TERRENO en la bitácora cronológica de GET /api/misiones/{id} | Integración / Trazabilidad | Servicio / BD | Alta | Misión 99990042-...-0051 con hito LLEGADA_TERRENO recién insertado | obtenerDetalleMisionService("99990042-0000-4000-8000-000000000051") | bitacoraTiempos contiene el registro LLEGADA_TERRENO con fecha, hora, descripción y registradoPor | bitacoraTiempos expone hito "LLEGADA_TERRENO", id UUID, timestamp ISO y registradoPor {id, nombre, email} | APROBADO | 02/12/2026 20:47 | - | feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42) |
| `CP-H42-API-05` | Exposición de indicador cuadrillaEnTerreno: true en resumen del tablero Kanban tras llegada activa | Funcional / Kanban | Servicio / Repositorio | Media | Incidente en atención con misión ATENCION_CUADRILLA EN_CURSO y hito LLEGADA_TERRENO registrado | listarIncidentesKanbanService({page:1,limit:10}) | Incidente INC-QA-H42-1 retorna tieneMisionEnCurso: true y cuadrillaEnTerreno: true | Respuesta del servicio Kanban incluye tieneMisionEnCurso: true y cuadrillaEnTerreno: true | APROBADO | 02/12/2026 20:47 | - | feat(incidentes): exponer cuadrillaEnTerreno en resumen del tablero Kanban |
| `CP-H42-API-06` | Denegación con HTTP 401 Unauthorized ante ausencia de credenciales o token Bearer JWT inválido | Seguridad / Auth | API / AuthGuard | Crítica | Servidor API activo en puerto 3001 | POST /api/misiones/d1000000-0000-4000-8000-000000000002/llegada sin headers y con Authorization: Bearer token-invalido-123 | HTTP 401 Unauthorized rechazando petición anónima o con token manipulado | HTTP 401 Unauthorized en ambos casos ("Se requiere cabecera de autenticación..." y "Token de sesión inválido o expirado.") | APROBADO | 02/12/2026 20:46 | - | feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42) |
| `CP-H42-API-07` | Denegación con HTTP 401 Unauthorized cuando el usuario autenticado se encuentra inactivo en PostgreSQL (activo = false) | Seguridad / Auth | API / AuthService | Alta | Usuario 99990042-0000-4000-8000-000000000004 registrado con activo = false | POST /api/misiones/99990042-0000-4000-8000-000000000051/llegada [x-user-id: 99990042-0000-4000-8000-000000000004] | HTTP 401 Unauthorized bloqueando cuenta desactivada | HTTP 401 Unauthorized: "El usuario especificado se encuentra inactivo en la institución." | APROBADO | 02/12/2026 20:49 | - | feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42) |
| `CP-H42-API-08` | Denegación RBAC con HTTP 403 Forbidden para usuario autenticado sin permiso misiones:terreno:ejecutar (rol CALL_CENTER vía x-user-id y JWT) | Seguridad / RBAC | API / AuthService | Crítica | Usuario callcenter@valdivia.cl (00000000-0000-4000-8000-000000000002) sin permiso misiones:terreno:ejecutar | POST /api/misiones/{id}/llegada con JWT Bearer de callcenter@valdivia.cl y prueba con x-user-id | HTTP 403 Forbidden indicando falta del permiso requerido misiones:terreno:ejecutar | HTTP 403 Forbidden: "No cuenta con el permiso requerido: misiones:terreno:ejecutar" en ambas modalidades | APROBADO | 02/12/2026 20:49 | - | feat(seguridad): definir constante PERMISO_EJECUTAR_MISION_TERRENO (HU-42) |
| `CP-H42-API-09` | Denegación con HTTP 403 Forbidden por pertenencia táctica cuando un Delegado intenta reportar llegada en una misión de otra cuadrilla | Seguridad / Pertenencia | API / Repositorio | Crítica | Delegado válido con permiso misiones:terreno:ejecutar no asignado como usuario_delegado_id de la misión destino | POST /api/misiones/d1000000-0000-4000-8000-000000000002/llegada con JWT de delegado.qah42@valdivia.cl | HTTP 403 Forbidden impidiendo reportar arribo sobre cuadrilla ajena | HTTP 403 Forbidden: "Acceso denegado. Solo el delegado asignado a la cuadrilla de esta misión puede reportar la llegada a terreno." | APROBADO | 02/12/2026 20:49 | - | feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42) |
| `CP-H42-API-10` | Validación HTTP 400 Bad Request para parámetro id no UUID, cuerpo JSON malformado y coordenadas fuera de rango WGS84 | Validación / Contrato | API / Schema Zod | Alta | Usuario autenticado con permiso misiones:terreno:ejecutar | POST /api/misiones/id-invalido/llegada, body "json-malformado-{{{" y {"latitud":-95,"longitud":-73.24591} | HTTP 400 Bad Request rechazando entrada inválida sin invocar repositorio | HTTP 400 Bad Request con mensajes específicos para UUID, JSON malformado y latitud menor a -90 grados | APROBADO | 02/12/2026 20:46 | - | fix(misiones): alinear tipado estatico de hitoId y validacion de coordenadas zod (HU-42) |
| `CP-H42-API-11` | Validación de límites y bordes en ReportarLlegadaBodySchema (extremos WGS84 -90/90 y -180/180, NaN, Infinity, trim y null) | Validación / Borde | Unitaria / Schema | Media | Esquema ReportarLlegadaBodySchema | ReportarLlegadaBodySchema.safeParse con lat=-90/lon=180, lat=90/lon=-180, NaN, Infinity, observaciones null, espacios y 500 chars con padding | Acepta extremos válidos WGS84, aplica trim antes de max(500) y rechaza NaN/Infinity | 8/8 tests en mision-llegada.schema.test.ts y 7/7 verificaciones de borde ejecutadas con éxito | APROBADO | 02/12/2026 20:49 | - | test(misiones): agregar pruebas unitarias e integrales para reporte de llegada a terreno (HU-42) |
| `CP-H42-API-12` | Manejo de HTTP 404 Not Found para misión inexistente y HTTP 400 Bad Request para misión de verificación sin cuadrilla asignada | Manejo de Errores | API / Repositorio | Alta | UUID inexistente en tabla mision y misión VERIFICACION 68abde99-780d-41a9-aee6-f68371d226aa sin cuadrilla_id | POST /api/misiones/60000000-0000-4000-8000-999999999999/llegada (JWT Delegado) y POST /api/misiones/68abde99-780d-41a9-aee6-f68371d226aa/llegada (JWT Admin) | HTTP 404 Not Found y HTTP 400 Bad Request respectivamente | HTTP 404 ("No se encontró ninguna misión...") y HTTP 400 ("La misión no tiene una cuadrilla operativa asignada.") | APROBADO | 02/12/2026 20:49 | - | feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42) |
| `CP-H42-API-13` | Control HTTP 409 Conflict ante misión en estado terminal COMPLETADA y ante intento de doble reporte LLEGADA_TERRENO | Idempotencia / ICS | API / Repositorio | Crítica | Misión d1000000-...-0004 en estado COMPLETADA y misión 99990042-...-0051 con hito LLEGADA_TERRENO previo | POST /api/misiones/d1000000-0000-4000-8000-000000000004/llegada y segunda llamada sobre 99990042-...-0051 | HTTP 409 Conflict / ConflictError impidiendo duplicidad de hitos o mutación sobre estado terminal | HTTP 409 Conflict ("...estado COMPLETADA") y ConflictError ("La llegada a terreno ya fue reportada previamente para esta misión.") | APROBADO | 02/12/2026 20:48 | - | feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42) |
| `CP-H42-API-14` | Bloqueo pesimista FOR UPDATE OF mision sin error PostgreSQL 0A000 en LEFT JOIN y serialización ante peticiones concurrentes | Concurrencia / ACID | Repositorio / PostgreSQL | Crítica | Misión DESPACHADA 99990042-0000-4000-8000-000000000052 con dos invocaciones simultáneas vía Promise.allSettled | Promise.allSettled de dos reportarLlegadaCuadrillaService simultáneos en PostgreSQL 16 real | Una petición confirma el hito LLEGADA_TERRENO y la segunda aborta limpiamente con ConflictError sin error 0A000 ni duplicados | Resultado exacto: ['OK', 'ConflictError: La llegada a terreno ya fue reportada previamente para esta misión.'] | APROBADO | 02/12/2026 20:48 | - | fix(misiones): usar forUpdate('mision') en reportarLlegadaCuadrillaRepo para evitar error 0A000 en PostgreSQL |
| `CP-H42-API-15` | Registro de la ruta POST /api/misiones/{id}/llegada en OpenAPI 3.0 y documentación técnica en docs/api/misiones.md | Documentación / Contrato | OpenAPI / Docs | Media | Endpoint registrado en src/lib/openapi/index.ts y sección 3.3 en docs/api/misiones.md | GET http://localhost:3001/openapi.json y revisión de docs/api/misiones.md | Especificación expone ruta, payload ReportarLlegadaBody, respuesta 201 ReportarLlegadaResponse y reglas documentadas | Verificado en GET /openapi.json (versión 0.12.0) y docs/api/misiones.md | APROBADO | 02/12/2026 20:46 | - | docs(api): documentar endpoint POST /api/misiones/{id}/llegada en openapi y misiones.md (HU-42) |
| `CP-H42-API-16` | Ejecución completa de suite Vitest (106 archivos / 1063 tests) y compilación estricta TypeScript | Build / Regresión | CI / Unitaria | Alta | Árbol de trabajo limpio en feature/H42-reporte-llegada-cuadrilla | npm test -- --run, npm test -- -t "HU-42|ReportarLlegada" y npx next typegen && npx tsc --noEmit | 100% de pruebas automatizadas aprobadas y 0 errores de tipado TypeScript | 106 archivos / 1063 tests pass (21/21 focalizados HU-42), 0 errores tsc | APROBADO | 02/12/2026 20:43 | - | test(misiones): agregar pruebas unitarias e integrales para reporte de llegada a terreno (HU-42) |

---

## 4. Bloque TSV para Google Sheets

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H42-API-01	Migración 044 fuera de secuencia frente a 028/057, columna mision_hito.ubicacion ausente causando HTTP 500 en BD integrada y down() destructivo	Integridad / DB	Migración / API / BD	Crítica	Base de datos migrada con rama develop (028_mision_hito_bitacora y 057_permiso_misiones_terreno_ejecutar) sin columna ubicacion en mision_hito	POST /api/misiones/99990042-0000-4000-8000-000000000051/llegada [x-user-id: 99990042-0000-4000-8000-000000000001] {"latitud":-39.81422,"longitud":-73.24591,"observaciones":"Llegada QA H42"}	Migración incremental idempotente sin colisionar con 028/057 y HTTP 201 Created persistiendo hito LLEGADA_TERRENO	HTTP 500 Internal Server Error en BD integrada por columna ubicacion ausente; 044 sobrescribe permiso 057 y su down() elimina mision_hito	ABIERTO	02/12/2026 20:47	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H42-API-02	Actualización indebida de personal.ultima_ubicacion para ex-integrantes desvinculados en cuadrilla_personal y usuarios inactivos	Integridad / Baja Lógica	Repositorio / PostgreSQL	Alta	Cuadrilla con 1 delegado activo, 1 brigadista activo, 1 brigadista desvinculado (activo=false, desvinculado_en!=null) y 1 integrante con usuario.activo=false	reportarLlegadaCuadrillaService("99990042-0000-4000-8000-000000000051", "99990042-0000-4000-8000-000000000001", false, {latitud:-39.81422,longitud:-73.24591})	Actualiza únicamente a los 2 funcionarios activos vinculados y retorna miembrosActualizados: 2	Retorna miembrosActualizados: 4 y sobrescribe ultima_ubicacion = POINT(-73.24591 -39.81422) en ex-integrante desvinculado y usuario inactivo	ABIERTO	02/12/2026 20:47	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H42-API-03	Asimetría de salas Redis Pub/Sub en notificarHitoMisionRegistrado, emisión global duplicada en ioInstance y payload incompleto en notificarMisionActualizada	Tiempo Real / Socket.io	Socket / Service / Redis	Alta	Route Handler operando vía Redis Pub/Sub (ioInstance null) y verificación directa con setSocketServer	Suscripción Redis a canal sgrai:socket-events durante reportarLlegadaCuadrillaService e invocación con mock ioInstance	mision:hito_registrado emitido simétricamente a encargado, sala:encargados, supervisor y mision:{id} sin broadcast global; notificarMisionActualizada con metadatos completos	En Redis publica únicamente en room "encargado" omitiendo sala:encargados, supervisor y mision:{id}; con ioInstance emite broadcast global duplicado; payload mision:actualizada incompleto	ABIERTO	02/12/2026 20:47	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H42-API-04	Omisión de invariantes ICS (cuadrilla dada de baja/NO_DISPONIBLE, misión PLANIFICADA sin sincronizar cuadrilla/incidente e incidente RESUELTO) y filtro de cuadrillaEnTerreno en Kanban	Negocio / ICS	Repositorio / Kanban / BD	Alta	Misión PLANIFICADA asignada a cuadrilla eliminada (activo=false, eliminado_en!=null, estado=NO_DISPONIBLE) e incidente RESUELTO; incidente con misión previa COMPLETADA y nueva DESPACHADA	reportarLlegadaCuadrillaService("99990042-0000-4000-8000-000000000053", ...) y listarIncidentesKanbanService({page:1,limit:10})	HTTP 409 Conflict bloqueando arribo sobre cuadrilla eliminada, misión PLANIFICADA o incidente cerrado; Kanban cuadrillaEnTerreno=false si la nueva misión está DESPACHADA	reportarLlegadaCuadrillaRepo transiciona la misión PLANIFICADA a EN_CURSO pese a cuadrilla eliminada e incidente RESUELTO; Kanban retorna cuadrillaEnTerreno: true	ABIERTO	02/12/2026 20:48	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H42-API-05	Divergencia OpenAPI en POST /api/misiones/{id}/llegada (authorization required y requestBody sin required: true), warning ESLint en route.test.ts y cobertura parcial	Contrato / Calidad	OpenAPI / ESLint / Vitest	Media	Especificación generada en GET /openapi.json y ejecución de npm run lint	GET http://localhost:3001/openapi.json y npm run lint	Parámetro authorization opcional junto a BearerAuth, requestBody con required: true, esquemas de error tipados y 0 warnings en archivos HU-42	OpenAPI marca header authorization con required: true y requestBody sin required: true ni schemas de error; eslint reporta warning unused-vars en route.test.ts:9	ABIERTO	02/12/2026 20:46	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H42-API-01	Registro exitoso de hito LLEGADA_TERRENO, transición de misión DESPACHADA a EN_CURSO e inicialización de fecha_inicio en BD migrada	Funcional	Servicio / Repositorio / BD	Crítica	Base de datos limpia con todas las migraciones aplicadas (001 a 072, incluyendo 044) y misión ATENCION_CUADRILLA DESPACHADA	reportarLlegadaCuadrillaService("99990042-0000-4000-8000-000000000051", "99990042-0000-4000-8000-000000000001", false, {latitud:-39.81422,longitud:-73.24591,observaciones:"Equipo arribando al punto"})	Retorna DTO con estadoMision: "EN_CURSO", hito: "LLEGADA_TERRENO", mensaje de éxito y fija mision.fecha_inicio con CURRENT_TIMESTAMP	Servicio retorna hitoId UUID, estadoMision: "EN_CURSO", hito: "LLEGADA_TERRENO", descripcion con observaciones y fecha registradoEn ISO 8601	APROBADO	02/12/2026 20:47	-	feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42)
CP-H42-API-02	Persistencia de coordenadas WGS84 (latitud, longitud, geometría PostGIS ubicacion) y usuario registrador en mision_hito	Funcional / Geo	Repositorio / PostgreSQL	Crítica	Misión válida de cuadrilla en BD con columna mision_hito.ubicacion disponible	Inserción en mision_hito mediante reportarLlegadaCuadrillaService con latitud: -39.81422 y longitud: -73.24591	Fila insertada en mision_hito con hito='LLEGADA_TERRENO', registrado_por_id del delegado, latitud/longitud y Point(4326)	Verificado en PostgreSQL: hito persistido con latitud -39.81422, longitud -73.24591 y registradoPor id 99990042-0000-4000-8000-000000000001	APROBADO	02/12/2026 20:47	-	feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42)
CP-H42-API-03	Actualización atómica de personal.ultima_ubicacion (Point 4326) y ultima_actualizacion_ubicacion para delegado y brigadista activo	Funcional / Telemetría	Repositorio / PostgreSQL	Crítica	Delegado y brigadista activo vinculados a la cuadrilla con filas en tabla personal	Consulta PostGIS ST_AsText(ultima_ubicacion) y ultima_actualizacion_ubicacion tras reportarLlegadaCuadrillaService	Ambos funcionarios activos actualizados con POINT(-73.24591 -39.81422) y timestamp actual	Verificado en PostgreSQL: delegado (...0011) y brigadista activo (...0012) reflejan POINT(-73.24591 -39.81422) y timestamp 2026-12-02T23:47:57.314Z	APROBADO	02/12/2026 20:47	-	feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42)
CP-H42-API-04	Trazabilidad inmediata del hito LLEGADA_TERRENO en la bitácora cronológica de GET /api/misiones/{id}	Integración / Trazabilidad	Servicio / BD	Alta	Misión 99990042-...-0051 con hito LLEGADA_TERRENO recién insertado	obtenerDetalleMisionService("99990042-0000-4000-8000-000000000051")	bitacoraTiempos contiene el registro LLEGADA_TERRENO con fecha, hora, descripción y registradoPor	bitacoraTiempos expone hito "LLEGADA_TERRENO", id UUID, timestamp ISO y registradoPor {id, nombre, email}	APROBADO	02/12/2026 20:47	-	feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42)
CP-H42-API-05	Exposición de indicador cuadrillaEnTerreno: true en resumen del tablero Kanban tras llegada activa	Funcional / Kanban	Servicio / Repositorio	Media	Incidente en atención con misión ATENCION_CUADRILLA EN_CURSO y hito LLEGADA_TERRENO registrado	listarIncidentesKanbanService({page:1,limit:10})	Incidente INC-QA-H42-1 retorna tieneMisionEnCurso: true y cuadrillaEnTerreno: true	Respuesta del servicio Kanban incluye tieneMisionEnCurso: true y cuadrillaEnTerreno: true	APROBADO	02/12/2026 20:47	-	feat(incidentes): exponer cuadrillaEnTerreno en resumen del tablero Kanban
CP-H42-API-06	Denegación con HTTP 401 Unauthorized ante ausencia de credenciales o token Bearer JWT inválido	Seguridad / Auth	API / AuthGuard	Crítica	Servidor API activo en puerto 3001	POST /api/misiones/d1000000-0000-4000-8000-000000000002/llegada sin headers y con Authorization: Bearer token-invalido-123	HTTP 401 Unauthorized rechazando petición anónima o con token manipulado	HTTP 401 Unauthorized en ambos casos ("Se requiere cabecera de autenticación..." y "Token de sesión inválido o expirado.")	APROBADO	02/12/2026 20:46	-	feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42)
CP-H42-API-07	Denegación con HTTP 401 Unauthorized cuando el usuario autenticado se encuentra inactivo en PostgreSQL (activo = false)	Seguridad / Auth	API / AuthService	Alta	Usuario 99990042-0000-4000-8000-000000000004 registrado con activo = false	POST /api/misiones/99990042-0000-4000-8000-000000000051/llegada [x-user-id: 99990042-0000-4000-8000-000000000004]	HTTP 401 Unauthorized bloqueando cuenta desactivada	HTTP 401 Unauthorized: "El usuario especificado se encuentra inactivo en la institución."	APROBADO	02/12/2026 20:49	-	feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42)
CP-H42-API-08	Denegación RBAC con HTTP 403 Forbidden para usuario autenticado sin permiso misiones:terreno:ejecutar (rol CALL_CENTER vía x-user-id y JWT)	Seguridad / RBAC	API / AuthService	Crítica	Usuario callcenter@valdivia.cl (00000000-0000-4000-8000-000000000002) sin permiso misiones:terreno:ejecutar	POST /api/misiones/{id}/llegada con JWT Bearer de callcenter@valdivia.cl y prueba con x-user-id	HTTP 403 Forbidden indicando falta del permiso requerido misiones:terreno:ejecutar	HTTP 403 Forbidden: "No cuenta con el permiso requerido: misiones:terreno:ejecutar" en ambas modalidades	APROBADO	02/12/2026 20:49	-	feat(seguridad): definir constante PERMISO_EJECUTAR_MISION_TERRENO (HU-42)
CP-H42-API-09	Denegación con HTTP 403 Forbidden por pertenencia táctica cuando un Delegado intenta reportar llegada en una misión de otra cuadrilla	Seguridad / Pertenencia	API / Repositorio	Crítica	Delegado válido con permiso misiones:terreno:ejecutar no asignado como usuario_delegado_id de la misión destino	POST /api/misiones/d1000000-0000-4000-8000-000000000002/llegada con JWT de delegado.qah42@valdivia.cl	HTTP 403 Forbidden impidiendo reportar arribo sobre cuadrilla ajena	HTTP 403 Forbidden: "Acceso denegado. Solo el delegado asignado a la cuadrilla de esta misión puede reportar la llegada a terreno."	APROBADO	02/12/2026 20:49	-	feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42)
CP-H42-API-10	Validación HTTP 400 Bad Request para parámetro id no UUID, cuerpo JSON malformado y coordenadas fuera de rango WGS84	Validación / Contrato	API / Schema Zod	Alta	Usuario autenticado con permiso misiones:terreno:ejecutar	POST /api/misiones/id-invalido/llegada, body "json-malformado-{{{" y {"latitud":-95,"longitud":-73.24591}	HTTP 400 Bad Request rechazando entrada inválida sin invocar repositorio	HTTP 400 Bad Request con mensajes específicos para UUID, JSON malformado y latitud menor a -90 grados	APROBADO	02/12/2026 20:46	-	fix(misiones): alinear tipado estatico de hitoId y validacion de coordenadas zod (HU-42)
CP-H42-API-11	Validación de límites y bordes en ReportarLlegadaBodySchema (extremos WGS84 -90/90 y -180/180, NaN, Infinity, trim y null)	Validación / Borde	Unitaria / Schema	Media	Esquema ReportarLlegadaBodySchema	ReportarLlegadaBodySchema.safeParse con lat=-90/lon=180, lat=90/lon=-180, NaN, Infinity, observaciones null, espacios y 500 chars con padding	Acepta extremos válidos WGS84, aplica trim antes de max(500) y rechaza NaN/Infinity	8/8 tests en mision-llegada.schema.test.ts y 7/7 verificaciones de borde ejecutadas con éxito	APROBADO	02/12/2026 20:49	-	test(misiones): agregar pruebas unitarias e integrales para reporte de llegada a terreno (HU-42)
CP-H42-API-12	Manejo de HTTP 404 Not Found para misión inexistente y HTTP 400 Bad Request para misión de verificación sin cuadrilla asignada	Manejo de Errores	API / Repositorio	Alta	UUID inexistente en tabla mision y misión VERIFICACION 68abde99-780d-41a9-aee6-f68371d226aa sin cuadrilla_id	POST /api/misiones/60000000-0000-4000-8000-999999999999/llegada (JWT Delegado) y POST /api/misiones/68abde99-780d-41a9-aee6-f68371d226aa/llegada (JWT Admin)	HTTP 404 Not Found y HTTP 400 Bad Request respectivamente	HTTP 404 ("No se encontró ninguna misión...") y HTTP 400 ("La misión no tiene una cuadrilla operativa asignada.")	APROBADO	02/12/2026 20:49	-	feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42)
CP-H42-API-13	Control HTTP 409 Conflict ante misión en estado terminal COMPLETADA y ante intento de doble reporte LLEGADA_TERRENO	Idempotencia / ICS	API / Repositorio	Crítica	Misión d1000000-...-0004 en estado COMPLETADA y misión 99990042-...-0051 con hito LLEGADA_TERRENO previo	POST /api/misiones/d1000000-0000-4000-8000-000000000004/llegada y segunda llamada sobre 99990042-...-0051	HTTP 409 Conflict / ConflictError impidiendo duplicidad de hitos o mutación sobre estado terminal	HTTP 409 Conflict ("...estado COMPLETADA") y ConflictError ("La llegada a terreno ya fue reportada previamente para esta misión.")	APROBADO	02/12/2026 20:48	-	feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42)
CP-H42-API-14	Bloqueo pesimista FOR UPDATE OF mision sin error PostgreSQL 0A000 en LEFT JOIN y serialización ante peticiones concurrentes	Concurrencia / ACID	Repositorio / PostgreSQL	Crítica	Misión DESPACHADA 99990042-0000-4000-8000-000000000052 con dos invocaciones simultáneas vía Promise.allSettled	Promise.allSettled de dos reportarLlegadaCuadrillaService simultáneos en PostgreSQL 16 real	Una petición confirma el hito LLEGADA_TERRENO y la segunda aborta limpiamente con ConflictError sin error 0A000 ni duplicados	Resultado exacto: ['OK', 'ConflictError: La llegada a terreno ya fue reportada previamente para esta misión.']	APROBADO	02/12/2026 20:48	-	fix(misiones): usar forUpdate('mision') en reportarLlegadaCuadrillaRepo para evitar error 0A000 en PostgreSQL
CP-H42-API-15	Registro de la ruta POST /api/misiones/{id}/llegada en OpenAPI 3.0 y documentación técnica en docs/api/misiones.md	Documentación / Contrato	OpenAPI / Docs	Media	Endpoint registrado en src/lib/openapi/index.ts y sección 3.3 en docs/api/misiones.md	GET http://localhost:3001/openapi.json y revisión de docs/api/misiones.md	Especificación expone ruta, payload ReportarLlegadaBody, respuesta 201 ReportarLlegadaResponse y reglas documentadas	Verificado en GET /openapi.json (versión 0.12.0) y docs/api/misiones.md	APROBADO	02/12/2026 20:46	-	docs(api): documentar endpoint POST /api/misiones/{id}/llegada en openapi y misiones.md (HU-42)
CP-H42-API-16	Ejecución completa de suite Vitest (106 archivos / 1063 tests) y compilación estricta TypeScript	Build / Regresión	CI / Unitaria	Alta	Árbol de trabajo limpio en feature/H42-reporte-llegada-cuadrilla	npm test -- --run, npm test -- -t "HU-42|ReportarLlegada" y npx next typegen && npx tsc --noEmit	100% de pruebas automatizadas aprobadas y 0 errores de tipado TypeScript	106 archivos / 1063 tests pass (21/21 focalizados HU-42), 0 errores tsc	APROBADO	02/12/2026 20:43	-	test(misiones): agregar pruebas unitarias e integrales para reporte de llegada a terreno (HU-42)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables

### 5.1 Ejecución de Pruebas Automatizadas (Vitest, TypeScript y ESLint)

#### 5.1.1 Suite Focalizada de HU-42 mediante Filtro `-t`
```bash
npm test -- -t "HU-42|ReportarLlegada"
```

**Salida de Consola:**
```text
 ✓ src/modules/misiones/__tests__/mision-llegada.repository.test.ts (4 tests) 18ms
 ✓ src/modules/misiones/__tests__/mision-llegada.schema.test.ts (8 tests) 7ms
 ✓ src/app/api/misiones/[id]/llegada/__tests__/route.test.ts (8 tests) 16ms
 ✓ src/modules/misiones/__tests__/mision-llegada.service.test.ts (1 test) 5ms

 Test Files  4 passed | 102 skipped (106)
      Tests  21 passed | 1042 skipped (1063)
```

#### 5.1.2 Ejecución Directa de Archivos de HU-42, OpenAPI y Tablero Kanban
```bash
npx vitest run \
  src/modules/misiones/__tests__/mision-llegada.schema.test.ts \
  src/modules/misiones/__tests__/mision-llegada.service.test.ts \
  src/modules/misiones/__tests__/mision-llegada.repository.test.ts \
  "src/app/api/misiones/[id]/llegada/__tests__/route.test.ts" \
  src/app/openapi.json/__tests__/route.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.service.test.ts
```

**Salida de Consola:**
```text
 ✓ src/modules/misiones/__tests__/mision-llegada.schema.test.ts (8 tests) 7ms
 ✓ src/modules/incidentes/__tests__/incidente-kanban.service.test.ts (7 tests) 8ms
 ✓ src/modules/misiones/__tests__/mision-llegada.repository.test.ts (4 tests) 8ms
 ✓ src/app/api/misiones/[id]/llegada/__tests__/route.test.ts (8 tests) 16ms
 ✓ src/modules/misiones/__tests__/mision-llegada.service.test.ts (1 test) 4ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 134ms

 Test Files  6 passed (6)
      Tests  29 passed (29)
```

#### 5.1.3 Suite Completa del Repositorio, Chequeo de Tipos y ESLint
```bash
npm test -- --run
npx next typegen && npx tsc --noEmit && npm run lint
```

**Salida de Consola:**
```text
 Test Files  106 passed (106)
      Tests  1063 passed (1063)

✓ Types generated successfully
/home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/app/api/misiones/[id]/llegada/__tests__/route.test.ts
  9:3  warning  'BadRequestError' is defined but never used  @typescript-eslint/no-unused-vars

✖ 3 problems (0 errors, 3 warnings)
```

---

### 5.2 Pruebas Replicables de Contrato HTTP mediante `cURL`

#### Caso 1: Fallo en Entorno Integrado sin Migración `044` (`500 Internal Server Error` — `BUG-H42-API-01`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/99990042-0000-4000-8000-000000000051/llegada" \
  -H "x-user-id: 99990042-0000-4000-8000-000000000001" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-39.81422,"longitud":-73.24591,"observaciones":"Llegada QA H42"}'
```

**Respuesta HTTP/JSON:**
```http
HTTP/1.1 500 Internal Server Error
content-type: application/json

{"message":"Error interno del servidor al procesar el reporte de llegada a terreno."}
```

#### Caso 2: Rechazo por Ausencia de Autenticación y Token Inválido (`401 Unauthorized` — `CP-H42-API-06`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/d1000000-0000-4000-8000-000000000002/llegada" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-39.81422,"longitud":-73.24591}'

curl -s -i -X POST "http://localhost:3001/api/misiones/d1000000-0000-4000-8000-000000000002/llegada" \
  -H "Authorization: Bearer token-invalido-123" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-39.81422,"longitud":-73.24591}'
```

**Respuestas HTTP/JSON:**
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

#### Caso 3: Rechazo por Usuario Inactivo (`401 Unauthorized` — `CP-H42-API-07`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/99990042-0000-4000-8000-000000000051/llegada" \
  -H "x-user-id: 99990042-0000-4000-8000-000000000004" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-39.81422,"longitud":-73.24591}'
```

**Respuesta HTTP/JSON:**
```http
HTTP/1.1 401 Unauthorized
content-type: application/json

{"message":"El usuario especificado se encuentra inactivo en la institución."}
```

#### Caso 4: Denegación RBAC con JWT Real de Call Center (`403 Forbidden` — `CP-H42-API-08`)
```bash
CALL_TOKEN=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token ?? d.data?.token ?? "");')

curl -s -i -X POST "http://localhost:3001/api/misiones/99990042-0000-4000-8000-000000000051/llegada" \
  -H "Authorization: Bearer $CALL_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-39.81422,"longitud":-73.24591}'
```

**Respuesta HTTP/JSON:**
```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"No cuenta con el permiso requerido: misiones:terreno:ejecutar"}
```

#### Caso 5: Denegación por Intento Sobre Cuadrilla Ajena con JWT de Delegado (`403 Forbidden` — `CP-H42-API-09`)
```bash
DELEG_TOKEN=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"delegado.qah42@valdivia.cl","password":"Valdivia2026!"}' | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token ?? d.data?.token ?? "");')

curl -s -i -X POST "http://localhost:3001/api/misiones/d1000000-0000-4000-8000-000000000002/llegada" \
  -H "Authorization: Bearer $DELEG_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-39.81422,"longitud":-73.24591}'
```

**Respuesta HTTP/JSON:**
```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"Acceso denegado. Solo el delegado asignado a la cuadrilla de esta misión puede reportar la llegada a terreno."}
```

#### Caso 6: Validaciones de Entrada — UUID Inválido, JSON Malformado y Latitud Fuera de Rango (`400 Bad Request` — `CP-H42-API-10`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/id-invalido/llegada" \
  -H "x-user-id: 00000000-0000-4000-8000-000000000005" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-39.81422,"longitud":-73.24591}'

curl -s -i -X POST "http://localhost:3001/api/misiones/d1000000-0000-4000-8000-000000000002/llegada" \
  -H "x-user-id: 00000000-0000-4000-8000-000000000001" \
  -H "Content-Type: application/json" \
  -d 'json-malformado-{{{'

curl -s -i -X POST "http://localhost:3001/api/misiones/d1000000-0000-4000-8000-000000000002/llegada" \
  -H "x-user-id: 00000000-0000-4000-8000-000000000005" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-95,"longitud":-73.24591}'
```

**Respuestas HTTP/JSON:**
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"El identificador de la misión proporcionado no es un UUID válido.","errors":[{"campo":"id","mensaje":"El identificador de la misión debe ser un UUID válido."}]}
```
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"El cuerpo de la petición debe ser un objeto JSON válido."}
```
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Datos de geolocalización o cuerpo de petición inválidos.","errors":[{"campo":"latitud","mensaje":"La latitud no puede ser menor a -90 grados."}]}
```

#### Caso 7: Misión Inexistente (`404 Not Found`), Misión Sin Cuadrilla (`400 Bad Request`) y Misión `COMPLETADA` (`409 Conflict` — `CP-H42-API-12`, `CP-H42-API-13`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/60000000-0000-4000-8000-999999999999/llegada" \
  -H "Authorization: Bearer $DELEG_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-39.81422,"longitud":-73.24591}'

curl -s -i -X POST "http://localhost:3001/api/misiones/68abde99-780d-41a9-aee6-f68371d226aa/llegada" \
  -H "x-user-id: 00000000-0000-4000-8000-000000000001" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-39.81422,"longitud":-73.24591}'

curl -s -i -X POST "http://localhost:3001/api/misiones/d1000000-0000-4000-8000-000000000004/llegada" \
  -H "x-user-id: 00000000-0000-4000-8000-000000000001" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-39.81422,"longitud":-73.24591}'
```

**Respuestas HTTP/JSON:**
```http
HTTP/1.1 404 Not Found
content-type: application/json

{"message":"No se encontró ninguna misión con el identificador proporcionado."}
```
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"La misión no tiene una cuadrilla operativa asignada."}
```
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"No es posible reportar llegada a terreno para una misión con estado COMPLETADA."}
```

---

### 5.3 Verificación Directa contra PostgreSQL 16 + PostGIS y Redis Pub/Sub en Base Limpia (`sgrai_qa_h42_clean`)

```bash
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h42_clean" npm run db:migrate
```

**Salida de Ejecución de Servicio (`CP-H42-API-01`, `CP-H42-API-02`, `CP-H42-API-03`, `BUG-H42-API-02`, `BUG-H42-API-03`):**
```json
{
  "message": "Llegada a terreno reportada exitosamente.",
  "data": {
    "hitoId": "cac93fb5-a10b-41a9-926d-dd10fd5dd33d",
    "misionId": "99990042-0000-4000-8000-000000000051",
    "codigoMision": "MIS-QA-H42-1",
    "hito": "LLEGADA_TERRENO",
    "descripcion": "Llegada a terreno reportada. Equipo arribando al punto",
    "latitud": -39.81422,
    "longitud": -73.24591,
    "registradoEn": "2026-12-02T23:47:57.314Z",
    "registradoPor": {
      "id": "99990042-0000-4000-8000-000000000001",
      "nombre": "Delegado QA H42"
    },
    "estadoMision": "EN_CURSO",
    "miembrosActualizados": 4
  }
}
```

**Evidencia en Redis Pub/Sub (`sgrai:socket-events` — `BUG-H42-API-03`):**
```text
- mision:hito_registrado -> publicado solo en room: "encargado" (omitiendo "sala:encargados", "supervisor" y "mision:99990042-0000-4000-8000-000000000051")
- mision:actualizada     -> publicado en 5 salas ("encargado", "sala:encargados", "supervisor", "mapa", "cuadrilla:99990042-0000-4000-8000-000000000021") sin tipoMision, cuadrillaNombre, incidenteId, incidenteCodigo, prioridad ni fechaInicio
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos de Prueba Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** En la pantalla de misión activa de la PWA, debe existir un botón destacado 'Llegada a Terreno'. | `CP-H42-API-15`, `BUG-H42-API-05` | 🟡 **N/A UI (`sgrai-pwa`) — Contrato API con Observaciones** | La interfaz se implementa en `sgrai-pwa`. El backend expone el contrato en `GET /openapi.json` y `docs/api/misiones.md`, con divergencias en `authorization` y `requestBody` (`BUG-H42-API-05`). |
| **CA-2:** Al presionar el botón, la aplicación debe solicitar las coordenadas GPS actuales del dispositivo móvil mediante la Geolocation API. | `CP-H42-API-10`, `CP-H42-API-11` | 🟢 **CUMPLIDO (Validación Backend)** | La captura GPS pertenece a `sgrai-pwa`. `ReportarLlegadaBodySchema` valida `latitud` `[-90, 90]`, `longitud` `[-180, 180]` y rechaza `NaN`, `Infinity` y coordenadas faltantes con `HTTP 400`. |
| **CA-3:** La PWA debe invocar el endpoint `POST /api/misiones/{id}/llegada` enviando las coordenadas capturadas. | `CP-H42-API-01`, `CP-H42-API-12`, `CP-H42-API-13`, `CP-H42-API-14`, `BUG-H42-API-01`, `BUG-H42-API-04` | 🔴 **BLOQUEADO EN BD INTEGRADA** | Falla con `HTTP 500` cuando la BD migrada desde `develop` carece de `mision_hito.ubicacion` (`BUG-H42-API-01`) y omite guardas ICS sobre cuadrilla eliminada, misión `PLANIFICADA` e incidente cerrado (`BUG-H42-API-04`). |
| **CA-4:** La API debe registrar un hito de tipo `LLEGADA_TERRENO` en la tabla `mision_hito` con: fecha y hora actual (`CURRENT_TIMESTAMP`), latitud, longitud y usuario en sesión. | `CP-H42-API-01`, `CP-H42-API-02`, `CP-H42-API-04`, `BUG-H42-API-01` | 🟡 **CON OBSERVACIONES** | Persiste correctamente `LLEGADA_TERRENO`, `CURRENT_TIMESTAMP`, `latitud`, `longitud` y `registrado_por_id` y se refleja en `GET /api/misiones/{id}` cuando `044` está aplicada, pero requiere corregir la migración de `ubicacion` (`BUG-H42-API-01`). |
| **CA-5:** Debe actualizar el campo `personal.ultima_ubicacion` y `ultima_actualizacion_ubicacion` de los miembros de la cuadrilla en base de datos. | `CP-H42-API-03`, `BUG-H42-API-02` | 🔴 **INCUMPLIMIENTO PARCIAL (`BUG-H42-API-02`)** | Actualiza al delegado y miembros activos con `Point(4326)`, pero también sobrescribe a ex-integrantes desvinculados (`activo = false`, `desvinculado_en IS NOT NULL`) y cuentas inactivas (`usuario.activo = false`). |
| **CA-6:** El sistema debe emitir la notificación WebSocket `mision:hito_registrado` impactando inmediatamente la línea de tiempo vertical del Encargado (H23). | `BUG-H42-API-03` | 🔴 **INCUMPLIMIENTO PARCIAL (`BUG-H42-API-03`)** | Vía Redis Pub/Sub solo publica en `"encargado"` omitiendo `"sala:encargados"`, `"supervisor"` y `"mision:{id}"`; en memoria emite broadcast global duplicado; `notificarMisionActualizada` omite metadatos operativos. |
| **CA-7:** El endpoint debe requerir el permiso RBAC `misiones:terreno:ejecutar`. | `CP-H42-API-06`, `CP-H42-API-07`, `CP-H42-API-08`, `CP-H42-API-09`, `BUG-H42-API-01` | 🟡 **CUMPLIDO CON OBSERVACIÓN EN MIGRACIÓN** | `POST /api/misiones/{id}/llegada` exige JWT válido o `x-user-id`, usuario activo, permiso `misiones:terreno:ejecutar` y pertenencia a la cuadrilla; debe removerse la redefinición duplicada de permiso en `044` (`BUG-H42-API-01`). |


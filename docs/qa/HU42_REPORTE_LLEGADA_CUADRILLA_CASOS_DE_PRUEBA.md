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
> **Fecha de Re-Test:** 05/12/2026 20:48  
> **Estado de Certificación:** 🟢 **CERTIFICADO / APROBADO — 5 Defectos Reales Corregidos y Verificados en Re-Test**

---

## 1. Resumen Ejecutivo de Auditoría Técnica

### 1.1 Dictamen de Re-Test (05/12/2026)

Tras la integración de la rama con `origin/develop` y la aplicación de las correcciones por parte de `MayraCarrillo` en `feature/H42-reporte-llegada-cuadrilla`, se ejecutó la segunda auditoría técnica completa de Re-Test sobre código fuente, migraciones Kysely (`up`, rollback `down` y aplicación incremental sobre esquema base), verificación estática (`next typegen`, `tsc --noEmit` y `npm run lint`), suite completa de Vitest (`135` archivos / `1365` pruebas), pruebas HTTP reales contra los Route Handlers (`POST /api/seguridad/login`, `POST /api/misiones/{id}/llegada`, `GET /api/misiones/{id}`, `GET /api/incidentes` y `GET /openapi.json`), verificación transaccional directa sobre PostgreSQL 16 + PostGIS y suscripción en vivo al canal Redis Pub/Sub `sgrai:socket-events`.

Se certifica que los **5 defectos reales detectados** en la auditoría inicial (`BUG-H42-API-01` a `BUG-H42-API-05`) fueron **subsanados íntegramente** y no presentan regresiones funcionales, de seguridad ni de concurrencia:

1. **Migración Incremental Segura para `mision_hito.ubicacion` (`BUG-H42-API-01` — Resuelto):** Se eliminó la migración conflictiva `044_mision_hito_y_permiso_llegada_terreno.ts` y se reemplazó por `src/lib/db/migrations/044_mision_hito_ubicacion.ts`, dedicada únicamente a `ALTER TABLE mision_hito ADD COLUMN IF NOT EXISTS ubicacion GEOMETRY(Point, 4326)` y al índice `idx_mision_hito_ubicacion` (`USING GIST`), sin duplicar `028_mision_hito_bitacora` ni sobrescribir el permiso `misiones:terreno:ejecutar` de `057_permiso_misiones_terreno_ejecutar`. Se validó ejecución desde cero, `down()` no destructivo y re-aplicación incremental con resultado `HTTP 201 Created` en el endpoint.
2. **Integridad de Baja Lógica en Telemetría de Dotación (`BUG-H42-API-02` — Resuelto):** `reportarLlegadaCuadrillaRepo` (`src/modules/misiones/mision.repository.ts:4183-4218`) filtra ahora `cuadrilla_personal` con `.where("activo", "=", true).where("desvinculado_en", "is", null)` y acota `updateTable("personal")` a cuentas activas (`usuario.activo = true`), impidiendo sobrescribir coordenadas de ex-integrantes desvinculados o usuarios deshabilitados.
3. **Simetría de Salas Socket.io/Redis Pub/Sub y Metadatos Completos (`BUG-H42-API-03` — Resuelto):** `notificarHitoMisionRegistrado` (`src/lib/socket/index.ts:1160-1199`) emite exclusivamente hacia `["encargado", "sala:encargados", "supervisor", \`mision:${payload.misionId}\`]` tanto en memoria como vía Redis `publisher.publish` (eliminando el broadcast global duplicado), y `reportarLlegadaCuadrillaService` (`src/modules/misiones/mision.service.ts:537-550`) propaga `tipoMision`, `cuadrillaNombre`, `incidenteId`, `incidenteCodigo`, `prioridad` y `fechaInicio` en `notificarMisionActualizada`.
4. **Invariantes Operativas ICS y Filtro Kanban `cuadrillaEnTerreno` (`BUG-H42-API-04` — Resuelto):** `reportarLlegadaCuadrillaRepo` (`src/modules/misiones/mision.repository.ts:4026-4180`) rechaza con `HTTP 409 Conflict` misiones no despachadas (`PLANIFICADA`), cuadrillas dadas de baja (`activo = false` o `eliminado_en IS NOT NULL`), cuadrillas `NO_DISPONIBLE` e incidentes en estado terminal (`RESUELTO` / `NO_ABORDABLE`), sincronizando además `cuadrilla.estado = 'EN_MISION'` e `incidente.estado = 'EN_ATENCION'` cuando la misión transiciona desde `DESPACHADA`. En `src/modules/incidentes/incidente-kanban.repository.ts:271`, la subconsulta de `cuadrilla_en_terreno` filtra `mision.estado = 'EN_CURSO'`.
5. **Paridad OpenAPI 3.0, ESLint Limpio y Cobertura Unitaria (`BUG-H42-API-05` — Resuelto):** En `src/lib/openapi/index.ts:1652-1718`, el header `authorization` pasa a opcional, `requestBody` declara `required: true` y los estados `400`, `401`, `403`, `404`, `409` y `500` exponen `MensajeGenericoResponseSchema`. Asimismo, se removió la importación sin uso en `src/app/api/misiones/[id]/llegada/__tests__/route.test.ts` (`0` warnings en `npm run lint`), se amplió `mision-llegada.service.test.ts` (`2` tests), `mision-llegada.repository.test.ts` (`8` tests) y se añadió `mision-hito-socket.test.ts` (`3` tests).

### 1.2 Métricas Consolidadas de Calidad

| Métrica de Calidad | Auditoría Inicial (02/12/2026) | Re-Test Final (05/12/2026) | Estado Actual |
|---|---:|---:|---|
| **Total de Casos de Prueba en Matriz** | **21** | **21** | 5 Defectos Verificados + 16 Casos Funcionales, Seguridad, ICS, DB y Contrato |
| **Casos Base Aprobados (`APROBADO`)** | **16** | **16** | 100% de regresión aprobada sin fallos |
| **Defectos Abiertos (`ABIERTO`)** | **5** | **0** | 0 defectos pendientes |
| **Defectos Subsanados (`CORREGIDO`)** | **0** | **5** | 1 Crítico, 3 Altos y 1 Medio corregidos y verificados |
| **Tasa de Aprobación (% Pass Efectivo)** | **76.2%** | **100.0%** | 🟢 **APROBADO PARA MERGE** |
| **Suite Automatizada Global (Vitest)** | 106 archivos / 1063 tests | **135 archivos / 1365 tests pass** | Ejecución completa en `7.75s` (0 fallos) |
| **Suite Focalizada HU-42 (Vitest)** | 4 archivos / 21 tests | **5 archivos / 29 tests pass** | `npm test -- -t "HU-42\|ReportarLlegada"` (`1336` skipped, `7.00s`) |
| **Chequeo HU-42 + OpenAPI + Kanban** | 6 archivos / 29 tests | **7 archivos / 39 tests pass** | Ejecución directa de archivos relacionados en `4.05s` |
| **Chequeo de Tipos (`tsc`) y ESLint** | 0 errores `tsc` / 3 warnings | **0 errores `tsc` / 0 errores y 0 warnings ESLint** | Limpio con `next typegen` en verde |
| **Migración Kysely + PostgreSQL 16** | Fallo `HTTP 500` sin `044` | **`HTTP 201 Created` + `up`/`down`/incremental `044`** | 81 migraciones ejecutadas (`001` a `081`) y PostGIS `Point(4326)` verificado |

---

## 2. Registro Técnico de Defectos

### `BUG-H42-API-01`: Migración `044_mision_hito_y_permiso_llegada_terreno.ts` Fuera de Secuencia Frente a `028`/`057`, Columna `mision_hito.ubicacion` Ausente (`HTTP 500`) y `down()` Destructivo
* **Severidad:** **CRÍTICA** (Bloqueante en Entorno Integrado / Integridad de Migraciones Kysely).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Modificados:**
  * Eliminado: `src/lib/db/migrations/044_mision_hito_y_permiso_llegada_terreno.ts`
  * Creado: `src/lib/db/migrations/044_mision_hito_ubicacion.ts` (líneas 1–28)
* **Descripción de la Solución Aplicada:**
  Se reemplazó la migración monolítica por `044_mision_hito_ubicacion.ts`, cuya función `up()` ejecuta exclusivamente `ALTER TABLE mision_hito ADD COLUMN IF NOT EXISTS ubicacion GEOMETRY(Point, 4326)` y `CREATE INDEX IF NOT EXISTS idx_mision_hito_ubicacion ON mision_hito USING GIST (ubicacion)`. Su método `down()` revierte únicamente `DROP INDEX IF EXISTS idx_mision_hito_ubicacion` y `ALTER TABLE mision_hito DROP COLUMN IF EXISTS ubicacion`, sin interferir con `028_mision_hito_bitacora.ts`, `055` (`metadatos`) ni `057_permiso_misiones_terreno_ejecutar.ts`.
* **Verificación en Re-Test:**
  1. En base de datos limpia migrada con las 81 migraciones (`001` a `081`), `044_mision_hito_ubicacion` se aplicó sin errores ni colisiones.
  2. Tras ejecutar `down()` de `044` y eliminar su registro de `kysely_migration` para simular una BD proveniente de `develop`, se verificó que la tabla `mision_hito` (con `metadatos`), el permiso `misiones:terreno:ejecutar` y las asignaciones `rol_permiso` (`Administrador` y `Delegado de Cuadrilla`) permanecieron intactos; al correr `npm run db:migrate`, `044_mision_hito_ubicacion` se aplicó incrementalmente restaurando `ubicacion` (`geometry`) e `idx_mision_hito_ubicacion` (`gist`).
  3. Invocando `POST /api/misiones/{id}/llegada` en vivo, el servidor respondió `HTTP 201 Created` persistiendo `POINT(-73.24591 -39.81422)` con `SRID = 4326`.

---

### `BUG-H42-API-02`: Actualización de `personal.ultima_ubicacion` Sobre Ex-Integrantes Desvinculados (`cuadrilla_personal.activo = false` / `desvinculado_en IS NOT NULL`) y Usuarios Inactivos
* **Severidad:** **ALTA** (Corrupción de Telemetría Histórica / Incumplimiento de Baja Lógica de Dotación).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivo Corregido:** `src/modules/misiones/mision.repository.ts` (líneas 4183–4218).
* **Descripción de la Solución Aplicada:**
  En `reportarLlegadaCuadrillaRepo`, la selección sobre `cuadrilla_personal` ahora aplica `.where("activo", "=", true).where("desvinculado_en", "is", null)`, y la actualización posterior sobre `personal` restringe el conjunto destino con `.where("usuario_id", "in", trx.selectFrom("usuario").select("id").where("activo", "=", true))`.
* **Verificación en Re-Test:**
  Se configuró `Cuadrilla H41 Alfa` con `delegado.alfa.h41qa@valdivia.cl` (activo), `brigadista1.alfa.h41qa@valdivia.cl` (activo), `brigadista2.alfa.h41qa@valdivia.cl` (desvinculado: `cp.activo = false`, `desvinculado_en != null`) y `brigadista3.alfa.h41qa@valdivia.cl` (`usuario.activo = false`), todos con `ultima_ubicacion = NULL`. Al ejecutar `POST /api/misiones/42a00000-0000-4000-8000-000000000001/llegada`:
  * La API respondió `HTTP 201 Created` con `"miembrosActualizados": 2`.
  * En PostgreSQL, únicamente el delegado y `brigadista1` registraron `POINT(-73.24591 -39.81422)` y `ultima_actualizacion_ubicacion`, mientras `brigadista2` (desvinculado) y `brigadista3` (usuario inactivo) conservaron `NULL` en ambos campos.

---

### `BUG-H42-API-03`: Asimetría de Salas en `notificarHitoMisionRegistrado` (Redis Pub/Sub), Broadcast Global Duplicado en Memoria y Metadatos Omitidos en `notificarMisionActualizada`
* **Severidad:** **ALTA** (Falla de Sincronización en Tiempo Real en el Centro de Mando H23).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Corregidos:**
  * `src/lib/socket/index.ts` (líneas 1160–1199)
  * `src/modules/misiones/mision.service.ts` (líneas 537–550)
  * `src/lib/socket/__tests__/mision-hito-socket.test.ts` (nuevo archivo con 3 pruebas unitarias)
* **Descripción de la Solución Aplicada:**
  1. `notificarHitoMisionRegistrado` define el arreglo unificado `rooms = ["encargado", "sala:encargados", "supervisor", \`mision:${payload.misionId}\`]` y lo recorre tanto cuando `ioInstance` está presente (sin llamada global `io.emit`) como en la rama Redis `publisher.publish(REDIS_SOCKET_CHANNEL, ...)`.
  2. `reportarLlegadaCuadrillaService` incluye `tipoMision`, `cuadrillaNombre`, `incidenteId`, `incidenteCodigo`, `prioridad` y `fechaInicio` al invocar `notificarMisionActualizada`.
* **Verificación en Re-Test:**
  * En ejecución HTTP en vivo suscrita a Redis `sgrai:socket-events`, el evento `mision:hito_registrado` se publicó exactamente en las 4 salas (`encargado`, `sala:encargados`, `supervisor` y `mision:42a00000-0000-4000-8000-000000000001`), y `mision:actualizada` transportó `"tipoMision": "ATENCION_CUADRILLA"`, `"cuadrillaNombre": "Cuadrilla H41 Alfa"`, `"incidenteId": "42100000-0000-4000-8000-000000000001"`, `"incidenteCodigo": "INC-H42-QA-001"`, `"prioridad": "ALTA"` y `"fechaInicio"`.
  * Con un `SocketIOServer` en memoria, se verificaron 4 emisiones exclusivas por sala y `0` emisiones globales (`io.emit`).
  * `mision-hito-socket.test.ts` pasó `3/3` pruebas unitarias.

---

### `BUG-H42-API-04`: Omisión de Invariantes ICS en `reportarLlegadaCuadrillaRepo` (Cuadrilla Dada de Baja, Misión `PLANIFICADA`, Incidente Terminal) y Filtro de `cuadrillaEnTerreno` en Kanban
* **Severidad:** **ALTA** (Violación de Reglas Operativas del Sistema de Comando de Incidentes).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Corregidos:**
  * `src/modules/misiones/mision.repository.ts` (líneas 4026–4180)
  * `src/modules/incidentes/incidente-kanban.repository.ts` (línea 271)
* **Descripción de la Solución Aplicada:**
  1. `reportarLlegadaCuadrillaRepo` ahora une `incidente`, valida que la cuadrilla exista activa y sin baja lógica (`cuadrilla_eliminado_en === null && cuadrilla_activo !== false`), rechaza cuadrillas en `NO_DISPONIBLE`, bloquea arribos sobre incidentes terminales (`RESUELTO` / `NO_ABORDABLE`) y exige que la misión esté en `["DESPACHADA", "EN_CURSO"]` (rechazando `PLANIFICADA` y terminales con `ConflictError`). Si transiciona desde `DESPACHADA`, sincroniza `cuadrilla.estado = 'EN_MISION'` e `incidente.estado = 'EN_ATENCION'`.
  2. `incidente-kanban.repository.ts` restringe la subconsulta de `cuadrilla_en_terreno` a `.where("mision.estado", "=", "EN_CURSO")`.
* **Verificación en Re-Test:**
  * Mediante peticiones HTTP en vivo se verificó `HTTP 409 Conflict` para misión `PLANIFICADA`, cuadrilla eliminada (`activo = false`, `eliminado_en != null`), cuadrilla `NO_DISPONIBLE` e incidente `RESUELTO`.
  * En arribo exitoso desde `DESPACHADA` (`INC-H42-QA-001` en `VERIFICANDO` con `Cuadrilla H41 Alfa` en `DISPONIBLE`), PostgreSQL reflejó `mision.estado = 'EN_CURSO'`, `cuadrilla.estado = 'EN_MISION'` e `incidente.estado = 'EN_ATENCION'`.
  * En `GET /api/incidentes` (`INC-H42-QA-003` con misión previa `COMPLETADA` + hito `LLEGADA_TERRENO` y nueva misión `DESPACHADA`), se obtuvo `"tieneMisionDespachada": true`, `"tieneMisionEnCurso": false` y `"cuadrillaEnTerreno": false`; tras el arribo en la nueva misión pasó a `"tieneMisionEnCurso": true` y `"cuadrillaEnTerreno": true`.

---

### `BUG-H42-API-05`: Divergencia de Contrato OpenAPI en `POST /api/misiones/{id}/llegada`, Advertencia ESLint en Test de Ruta y Cobertura Unitaria Incompleta
* **Severidad:** **MEDIA** (Contrato OpenAPI / Calidad de Pruebas).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Corregidos:**
  * `src/lib/openapi/index.ts` (líneas 1652–1718)
  * `src/app/api/misiones/[id]/llegada/__tests__/route.test.ts`
  * `src/modules/misiones/__tests__/mision-llegada.service.test.ts`
  * `src/modules/misiones/__tests__/mision-llegada.repository.test.ts`
* **Descripción de la Solución Aplicada:**
  1. Se marcó `authorization` como `.optional()` en el contrato OpenAPI, se configuró `request.body.required: true` y se tiparon todas las respuestas `400`, `401`, `403`, `404`, `409` y `500` con `MensajeGenericoResponseSchema`.
  2. Se eliminó la importación sin uso `BadRequestError` en `route.test.ts`.
  3. Se incorporó la prueba unitaria de resiliencia ante fallo Redis en `mision-llegada.service.test.ts` (`2/2`) y validaciones de estados terminales y ausencia de cuadrilla en `mision-llegada.repository.test.ts` (`8/8`).
* **Verificación en Re-Test:**
  * `GET /openapi.json` retorna `parameters[1]` (`authorization`, `required: false`), `requestBody.required: true` y `$ref: "#/components/schemas/MensajeGenericoResponse"` en `400`–`500`.
  * `npm run lint` finalizó con código `0`, `0` errores y `0` advertencias.
  * Todos los archivos de prueba de HU-42 pasaron al 100% en Vitest.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H42-API-01` | Migración 044 fuera de secuencia frente a 028/057, columna mision_hito.ubicacion ausente causando HTTP 500 en BD integrada y down() destructivo | Integridad / DB | Migración / API / BD | Crítica | Base de datos migrada con rama develop (028_mision_hito_bitacora y 057_permiso_misiones_terreno_ejecutar) sin columna ubicacion en mision_hito | Aplicación de 044_mision_hito_ubicacion, down() incremental, npm run db:migrate y POST /api/misiones/42a00000-0000-4000-8000-000000000001/llegada | Migración incremental idempotente sin colisionar con 028/057, down() no destructivo y HTTP 201 Created persistiendo hito LLEGADA_TERRENO | Migración 044_mision_hito_ubicacion validada (up, down preservando mision_hito y permisos 057, y re-aplicación incremental) y POST /llegada retorna HTTP 201 Created | CORREGIDO | 02/12/2026 20:47 | 05/12/2026 20:41 | fix(misiones): corregir observaciones QA BUG-H42-API-01 a BUG-H42-API-05 (HU-42) |
| `BUG-H42-API-02` | Actualización indebida de personal.ultima_ubicacion para ex-integrantes desvinculados en cuadrilla_personal y usuarios inactivos | Integridad / Baja Lógica | Repositorio / PostgreSQL | Alta | Cuadrilla con 1 delegado activo, 1 brigadista activo, 1 brigadista desvinculado (activo=false, desvinculado_en!=null) y 1 integrante con usuario.activo=false | POST /api/misiones/42a00000-0000-4000-8000-000000000001/llegada [Authorization: Bearer JWT Alfa] {"latitud":-39.81422,"longitud":-73.24591} | Actualiza únicamente a los 2 funcionarios activos vinculados y retorna miembrosActualizados: 2 | HTTP 201 Created retorna miembrosActualizados: 2; en PostgreSQL solo delegado y brigadista1 reciben POINT(-73.24591 -39.81422), brigadista2 desvinculado y brigadista3 inactivo conservan NULL | CORREGIDO | 02/12/2026 20:47 | 05/12/2026 20:46 | fix(misiones): corregir observaciones QA BUG-H42-API-01 a BUG-H42-API-05 (HU-42) |
| `BUG-H42-API-03` | Asimetría de salas Redis Pub/Sub en notificarHitoMisionRegistrado, emisión global duplicada en ioInstance y payload incompleto en notificarMisionActualizada | Tiempo Real / Socket.io | Socket / Service / Redis | Alta | Route Handler operando vía Redis Pub/Sub y verificación en memoria con setSocketServer más suite mision-hito-socket.test.ts | Suscripción Redis a canal sgrai:socket-events durante POST /api/misiones/{id}/llegada y prueba directa de notificarHitoMisionRegistrado | mision:hito_registrado emitido simétricamente a encargado, sala:encargados, supervisor y mision:{id} sin broadcast global; notificarMisionActualizada con metadatos completos | En Redis emite a las 4 salas esperadas sin broadcast global; mision:actualizada incluye tipoMision, cuadrillaNombre, incidenteId, incidenteCodigo, prioridad y fechaInicio; 3/3 tests en mision-hito-socket.test.ts | CORREGIDO | 02/12/2026 20:47 | 05/12/2026 20:46 | fix(misiones): corregir observaciones QA BUG-H42-API-01 a BUG-H42-API-05 (HU-42) |
| `BUG-H42-API-04` | Omisión de invariantes ICS (cuadrilla dada de baja/NO_DISPONIBLE, misión PLANIFICADA sin sincronizar cuadrilla/incidente e incidente RESUELTO) y filtro de cuadrillaEnTerreno en Kanban | Negocio / ICS | Repositorio / Kanban / BD | Alta | Misiones QA en estado PLANIFICADA, con cuadrilla eliminada, NO_DISPONIBLE e incidente RESUELTO; incidente INC-H42-QA-003 con misión previa COMPLETADA y nueva DESPACHADA | POST HTTP a misiones 42a00000-...-0002, -0003, -0004, -0005; arribo en 42a00000-...-0001 y consulta GET /api/incidentes pre y post llegada en INC-H42-QA-003 | HTTP 409 Conflict bloqueando estados inválidos; sincronización de cuadrilla EN_MISION e incidente EN_ATENCION; Kanban cuadrillaEnTerreno false antes y true después del arribo en curso | HTTP 409 en los 4 casos inválidos; arribo transiciona cuadrilla a EN_MISION e incidente a EN_ATENCION; Kanban retorna cuadrillaEnTerreno false mientras está DESPACHADA y true al pasar a EN_CURSO | CORREGIDO | 02/12/2026 20:48 | 05/12/2026 20:46 | fix(misiones): corregir observaciones QA BUG-H42-API-01 a BUG-H42-API-05 (HU-42) |
| `BUG-H42-API-05` | Divergencia OpenAPI en POST /api/misiones/{id}/llegada (authorization required y requestBody sin required: true), warning ESLint en route.test.ts y cobertura parcial | Contrato / Calidad | OpenAPI / ESLint / Vitest | Media | Especificación generada en GET /openapi.json, ejecución de npm run lint y pruebas unitarias HU-42 | GET http://127.0.0.1:3002/openapi.json, npm run lint y npx vitest run | Parámetro authorization opcional junto a BearerAuth, requestBody con required: true, esquemas 400-500 tipados y 0 warnings ESLint | OpenAPI expone authorization required: false, requestBody required: true y MensajeGenericoResponse en 400-500; npm run lint con 0 warnings; service.test.ts (2/2) y repository.test.ts (8/8) verdes | CORREGIDO | 02/12/2026 20:46 | 05/12/2026 20:48 | fix(misiones): corregir observaciones QA BUG-H42-API-01 a BUG-H42-API-05 (HU-42) |
| `CP-H42-API-01` | Registro exitoso de hito LLEGADA_TERRENO, transición de misión DESPACHADA a EN_CURSO e inicialización de fecha_inicio en BD migrada | Funcional | API / Servicio / BD | Crítica | Base de datos migrada (001 a 081, incluyendo 044) y misión ATENCION_CUADRILLA DESPACHADA (42a00000-...-0001) | POST /api/misiones/42a00000-0000-4000-8000-000000000001/llegada [Bearer JWT Delegado Alfa] {"latitud":-39.81422,"longitud":-73.24591,"observaciones":"Equipo presente en terreno con camion aljibe."} | HTTP 201 Created con estadoMision: "EN_CURSO", hito: "LLEGADA_TERRENO", mensaje de éxito y mision.fecha_inicio poblada | HTTP 201 Created con hitoId UUID, estadoMision: "EN_CURSO", hito: "LLEGADA_TERRENO" y fecha_inicio sincronizada en tabla mision | APROBADO | 02/12/2026 20:47 | 05/12/2026 20:46 | feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42) |
| `CP-H42-API-02` | Persistencia de coordenadas WGS84 (latitud, longitud, geometría PostGIS ubicacion) y usuario registrador en mision_hito | Funcional / Geo | Repositorio / PostgreSQL | Crítica | Misión válida de cuadrilla en BD con columna mision_hito.ubicacion disponible | Inserción vía POST /api/misiones/42a00000-0000-4000-8000-000000000001/llegada con latitud: -39.81422 y longitud: -73.24591 | Fila insertada en mision_hito con hito='LLEGADA_TERRENO', registrado_por_id del delegado, latitud/longitud y Point(4326) | Verificado en PostgreSQL: hito persistido con latitud -39.8142200, longitud -73.2459100, ST_AsText = POINT(-73.24591 -39.81422) y SRID = 4326 | APROBADO | 02/12/2026 20:47 | 05/12/2026 20:46 | feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42) |
| `CP-H42-API-03` | Actualización atómica de personal.ultima_ubicacion (Point 4326) y ultima_actualizacion_ubicacion para delegado y brigadista activo | Funcional / Telemetría | Repositorio / PostgreSQL | Crítica | Delegado y brigadista activo vinculados a Cuadrilla H41 Alfa con filas en tabla personal | Consulta PostGIS ST_AsText(ultima_ubicacion) y ultima_actualizacion_ubicacion tras POST /llegada | Ambos funcionarios activos actualizados con POINT(-73.24591 -39.81422) y timestamp actual | Verificado en PostgreSQL: delegado y brigadista1 reflejan POINT(-73.24591 -39.81422) y timestamp 2026-12-05T23:46:18.493Z | APROBADO | 02/12/2026 20:47 | 05/12/2026 20:46 | feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42) |
| `CP-H42-API-04` | Trazabilidad inmediata del hito LLEGADA_TERRENO en la bitácora cronológica de GET /api/misiones/{id} | Integración / Trazabilidad | API / Servicio / BD | Alta | Misión 42a00000-...-0001 con hito LLEGADA_TERRENO recién insertado | GET /api/misiones/42a00000-0000-4000-8000-000000000001 [Authorization: Bearer JWT Encargado] | bitacoraTiempos contiene el registro LLEGADA_TERRENO con fecha, hora, descripción y registradoPor | HTTP 200 OK; data.bitacoraTiempos expone hito "LLEGADA_TERRENO", id UUID, timestamp ISO y registradoPor {id, nombre, email} | APROBADO | 02/12/2026 20:47 | 05/12/2026 20:46 | feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42) |
| `CP-H42-API-05` | Exposición de indicador cuadrillaEnTerreno: true en resumen del tablero Kanban tras llegada activa | Funcional / Kanban | API / Repositorio | Media | Incidente INC-H42-QA-001 en atención con misión ATENCION_CUADRILLA EN_CURSO y hito LLEGADA_TERRENO registrado | GET /api/incidentes?page=1&limit=100 [Authorization: Bearer JWT Encargado] | Incidente INC-H42-QA-001 retorna tieneMisionEnCurso: true y cuadrillaEnTerreno: true | HTTP 200 OK; INC-H42-QA-001 expone estado "EN_ATENCION", tieneMisionEnCurso: true y cuadrillaEnTerreno: true | APROBADO | 02/12/2026 20:47 | 05/12/2026 20:46 | feat(incidentes): exponer cuadrillaEnTerreno en resumen del tablero Kanban |
| `CP-H42-API-06` | Denegación con HTTP 401 Unauthorized ante ausencia de credenciales o token Bearer JWT inválido | Seguridad / Auth | API / AuthGuard | Crítica | Servidor HTTP de pruebas activo en puerto 3002 | POST /api/misiones/42a00000-...-0001/llegada sin headers y con Authorization: Bearer token.invalido.qa | HTTP 401 Unauthorized rechazando petición anónima o con token manipulado | HTTP 401 Unauthorized en ambos casos ("Se requiere cabecera de autenticación..." y "Token de sesión inválido o expirado.") | APROBADO | 02/12/2026 20:46 | 05/12/2026 20:45 | feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42) |
| `CP-H42-API-07` | Denegación con HTTP 401 Unauthorized cuando el usuario autenticado se encuentra inactivo en PostgreSQL (activo = false) | Seguridad / Auth | API / AuthService | Alta | Usuario 42a00000-0000-4000-8000-000000000099 registrado con activo = false | POST /api/misiones/42a00000-...-0001/llegada [x-user-id: 42a00000-0000-4000-8000-000000000099] | HTTP 401 Unauthorized bloqueando cuenta desactivada | HTTP 401 Unauthorized: "El usuario especificado se encuentra inactivo en la institución." | APROBADO | 02/12/2026 20:49 | 05/12/2026 20:45 | feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42) |
| `CP-H42-API-08` | Denegación RBAC con HTTP 403 Forbidden para usuario autenticado sin permiso misiones:terreno:ejecutar (rol Call Center vía JWT) | Seguridad / RBAC | API / AuthService | Crítica | Usuario callcenter@valdivia.cl sin permiso misiones:terreno:ejecutar | POST /api/misiones/42a00000-...-0001/llegada con JWT Bearer de callcenter@valdivia.cl | HTTP 403 Forbidden indicando falta del permiso requerido misiones:terreno:ejecutar | HTTP 403 Forbidden: "No cuenta con el permiso requerido: misiones:terreno:ejecutar" | APROBADO | 02/12/2026 20:49 | 05/12/2026 20:45 | feat(seguridad): definir constante PERMISO_EJECUTAR_MISION_TERRENO (HU-42) |
| `CP-H42-API-09` | Denegación con HTTP 403 Forbidden por pertenencia táctica cuando un Delegado intenta reportar llegada en una misión de otra cuadrilla | Seguridad / Pertenencia | API / Repositorio | Crítica | Delegado Gamma con permiso misiones:terreno:ejecutar intentando arribo sobre misión de Cuadrilla Alfa | POST /api/misiones/42a00000-...-0001/llegada con JWT Bearer de delegado.gamma.h41qa@valdivia.cl | HTTP 403 Forbidden impidiendo reportar arribo sobre cuadrilla ajena | HTTP 403 Forbidden: "Acceso denegado. Solo el delegado asignado a la cuadrilla de esta misión puede reportar la llegada a terreno." | APROBADO | 02/12/2026 20:49 | 05/12/2026 20:45 | feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42) |
| `CP-H42-API-10` | Validación HTTP 400 Bad Request para parámetro id no UUID, cuerpo JSON malformado y coordenadas fuera de rango WGS84 | Validación / Contrato | API / Schema Zod | Alta | Usuario autenticado con permiso misiones:terreno:ejecutar | POST /api/misiones/no-es-uuid/llegada, body "{bad json" y {"latitud":-95.5,"longitud":185.2} con JWT Delegado Alfa | HTTP 400 Bad Request rechazando entrada inválida sin invocar repositorio | HTTP 400 Bad Request con mensajes específicos para UUID, JSON malformado y cotas WGS84 [-90,90]/[-180,180] | APROBADO | 02/12/2026 20:46 | 05/12/2026 20:45 | fix(misiones): alinear tipado estatico de hitoId y validacion de coordenadas zod (HU-42) |
| `CP-H42-API-11` | Validación de límites y bordes en ReportarLlegadaBodySchema (extremos WGS84 -90/90 y -180/180, NaN, Infinity, trim y null) | Validación / Borde | Unitaria / Schema | Media | Esquema ReportarLlegadaBodySchema | npx vitest run src/modules/misiones/__tests__/mision-llegada.schema.test.ts | Acepta extremos válidos WGS84, aplica trim antes de max(500) y rechaza NaN/Infinity | 8/8 tests en mision-llegada.schema.test.ts ejecutados con éxito | APROBADO | 02/12/2026 20:49 | 05/12/2026 20:40 | test(misiones): agregar pruebas unitarias e integrales para reporte de llegada a terreno (HU-42) |
| `CP-H42-API-12` | Manejo de HTTP 404 Not Found para misión inexistente y HTTP 400 Bad Request para misión sin cuadrilla asignada | Manejo de Errores | API / Repositorio | Alta | UUID inexistente en tabla mision y misión DESPACHADA 82000000-0000-4000-8000-000000000005 sin cuadrilla_id | POST /api/misiones/00000000-0000-4000-8000-999999999999/llegada (JWT Alfa) y POST /api/misiones/82000000-...-0005/llegada (JWT Admin) | HTTP 404 Not Found y HTTP 400 Bad Request respectivamente | HTTP 404 ("No se encontró ninguna misión con el identificador proporcionado.") y HTTP 400 ("La misión no tiene una cuadrilla operativa asignada.") | APROBADO | 02/12/2026 20:49 | 05/12/2026 20:45 | feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42) |
| `CP-H42-API-13` | Control HTTP 409 Conflict ante doble reporte LLEGADA_TERRENO y misión preventiva sin incidente previo (regla ICS) | Idempotencia / ICS | API / Repositorio | Crítica | Misión 42a00000-...-0001 ya arribada y misión preventiva 42a00000-...-0006 (incidente_id NULL) | Segunda invocación HTTP POST sobre 42a00000-...-0001 y arribo sobre misión preventiva 42a00000-...-0006 sin incidente | HTTP 409 Conflict ante doble reporte; HTTP 201 Created permitido en misión preventiva sin incidente | HTTP 409 ("La llegada a terreno ya fue reportada previamente para esta misión.") y HTTP 201 Created sobre misión preventiva sin incidente | APROBADO | 02/12/2026 20:48 | 05/12/2026 20:46 | feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42) |
| `CP-H42-API-14` | Bloqueo pesimista FOR UPDATE OF mision sin error PostgreSQL 0A000 en LEFT JOIN y serialización ante peticiones HTTP concurrentes | Concurrencia / ACID | API / PostgreSQL | Crítica | Misión DESPACHADA 42a00000-0000-4000-8000-000000000006 con dos invocaciones HTTP simultáneas vía Promise.all | Dos POST HTTP simultáneos con JWT Delegado Delta hacia /api/misiones/42a00000-...-0006/llegada | Una petición confirma el hito LLEGADA_TERRENO (201) y la segunda aborta limpiamente con 409 Conflict sin error 0A000 | Resultado exacto: petición A retorna HTTP 201 Created y petición B retorna HTTP 409 Conflict sin duplicados | APROBADO | 02/12/2026 20:48 | 05/12/2026 20:46 | fix(misiones): usar forUpdate('mision') en reportarLlegadaCuadrillaRepo para evitar error 0A000 en PostgreSQL |
| `CP-H42-API-15` | Registro de la ruta POST /api/misiones/{id}/llegada en OpenAPI 3.0 y documentación técnica en docs/api/misiones.md | Documentación / Contrato | OpenAPI / Docs | Media | Endpoint registrado en src/lib/openapi/index.ts y sección 3.3 en docs/api/misiones.md | GET http://127.0.0.1:3002/openapi.json y ejecución de openapi.json/__tests__/route.test.ts | Especificación expone ruta, authorization opcional, requestBody requerido, 201 y respuestas 400-500 tipadas | Verificado en GET /openapi.json en vivo y test openapi.json/route.test.ts (1/1 pass) | APROBADO | 02/12/2026 20:46 | 05/12/2026 20:42 | docs(api): documentar endpoint POST /api/misiones/{id}/llegada en openapi y misiones.md (HU-42) |
| `CP-H42-API-16` | Ejecución completa de suite Vitest (135 archivos / 1365 tests), verificación de tipos TypeScript y ESLint | Build / Regresión | CI / Unitaria | Alta | Árbol de trabajo limpio en feature/H42-reporte-llegada-cuadrilla tras Re-Test | npx next typegen && npx tsc --noEmit && npm run lint && npm test -- --run | 100% de pruebas automatizadas aprobadas, 0 errores tsc y 0 errores/warnings ESLint | 135 archivos / 1365 tests pass (29/29 focalizados HU-42), 0 errores tsc y 0 problemas ESLint | APROBADO | 02/12/2026 20:43 | 05/12/2026 20:48 | test(misiones): agregar pruebas unitarias e integrales para reporte de llegada a terreno (HU-42) |

---

## 4. Bloque TSV para Google Sheets

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H42-API-01	Migración 044 fuera de secuencia frente a 028/057, columna mision_hito.ubicacion ausente causando HTTP 500 en BD integrada y down() destructivo	Integridad / DB	Migración / API / BD	Crítica	Base de datos migrada con rama develop (028_mision_hito_bitacora y 057_permiso_misiones_terreno_ejecutar) sin columna ubicacion en mision_hito	Aplicación de 044_mision_hito_ubicacion, down() incremental, npm run db:migrate y POST /api/misiones/42a00000-0000-4000-8000-000000000001/llegada	Migración incremental idempotente sin colisionar con 028/057, down() no destructivo y HTTP 201 Created persistiendo hito LLEGADA_TERRENO	Migración 044_mision_hito_ubicacion validada (up, down preservando mision_hito y permisos 057, y re-aplicación incremental) y POST /llegada retorna HTTP 201 Created	CORREGIDO	02/12/2026 20:47	05/12/2026 20:41	fix(misiones): corregir observaciones QA BUG-H42-API-01 a BUG-H42-API-05 (HU-42)
BUG-H42-API-02	Actualización indebida de personal.ultima_ubicacion para ex-integrantes desvinculados en cuadrilla_personal y usuarios inactivos	Integridad / Baja Lógica	Repositorio / PostgreSQL	Alta	Cuadrilla con 1 delegado activo, 1 brigadista activo, 1 brigadista desvinculado (activo=false, desvinculado_en!=null) y 1 integrante con usuario.activo=false	POST /api/misiones/42a00000-0000-4000-8000-000000000001/llegada [Authorization: Bearer JWT Alfa] {"latitud":-39.81422,"longitud":-73.24591}	Actualiza únicamente a los 2 funcionarios activos vinculados y retorna miembrosActualizados: 2	HTTP 201 Created retorna miembrosActualizados: 2; en PostgreSQL solo delegado y brigadista1 reciben POINT(-73.24591 -39.81422), brigadista2 desvinculado y brigadista3 inactivo conservan NULL	CORREGIDO	02/12/2026 20:47	05/12/2026 20:46	fix(misiones): corregir observaciones QA BUG-H42-API-01 a BUG-H42-API-05 (HU-42)
BUG-H42-API-03	Asimetría de salas Redis Pub/Sub en notificarHitoMisionRegistrado, emisión global duplicada en ioInstance y payload incompleto en notificarMisionActualizada	Tiempo Real / Socket.io	Socket / Service / Redis	Alta	Route Handler operando vía Redis Pub/Sub y verificación en memoria con setSocketServer más suite mision-hito-socket.test.ts	Suscripción Redis a canal sgrai:socket-events durante POST /api/misiones/{id}/llegada y prueba directa de notificarHitoMisionRegistrado	mision:hito_registrado emitido simétricamente a encargado, sala:encargados, supervisor y mision:{id} sin broadcast global; notificarMisionActualizada con metadatos completos	En Redis emite a las 4 salas esperadas sin broadcast global; mision:actualizada incluye tipoMision, cuadrillaNombre, incidenteId, incidenteCodigo, prioridad y fechaInicio; 3/3 tests en mision-hito-socket.test.ts	CORREGIDO	02/12/2026 20:47	05/12/2026 20:46	fix(misiones): corregir observaciones QA BUG-H42-API-01 a BUG-H42-API-05 (HU-42)
BUG-H42-API-04	Omisión de invariantes ICS (cuadrilla dada de baja/NO_DISPONIBLE, misión PLANIFICADA sin sincronizar cuadrilla/incidente e incidente RESUELTO) y filtro de cuadrillaEnTerreno en Kanban	Negocio / ICS	Repositorio / Kanban / BD	Alta	Misiones QA en estado PLANIFICADA, con cuadrilla eliminada, NO_DISPONIBLE e incidente RESUELTO; incidente INC-H42-QA-003 con misión previa COMPLETADA y nueva DESPACHADA	POST HTTP a misiones 42a00000-...-0002, -0003, -0004, -0005; arribo en 42a00000-...-0001 y consulta GET /api/incidentes pre y post llegada en INC-H42-QA-003	HTTP 409 Conflict bloqueando estados inválidos; sincronización de cuadrilla EN_MISION e incidente EN_ATENCION; Kanban cuadrillaEnTerreno false antes y true después del arribo en curso	HTTP 409 en los 4 casos inválidos; arribo transiciona cuadrilla a EN_MISION e incidente a EN_ATENCION; Kanban retorna cuadrillaEnTerreno false mientras está DESPACHADA y true al pasar a EN_CURSO	CORREGIDO	02/12/2026 20:48	05/12/2026 20:46	fix(misiones): corregir observaciones QA BUG-H42-API-01 a BUG-H42-API-05 (HU-42)
BUG-H42-API-05	Divergencia OpenAPI en POST /api/misiones/{id}/llegada (authorization required y requestBody sin required: true), warning ESLint en route.test.ts y cobertura parcial	Contrato / Calidad	OpenAPI / ESLint / Vitest	Media	Especificación generada en GET /openapi.json, ejecución de npm run lint y pruebas unitarias HU-42	GET http://127.0.0.1:3002/openapi.json, npm run lint y npx vitest run	Parámetro authorization opcional junto a BearerAuth, requestBody con required: true, esquemas 400-500 tipados y 0 warnings ESLint	OpenAPI expone authorization required: false, requestBody required: true y MensajeGenericoResponse en 400-500; npm run lint con 0 warnings; service.test.ts (2/2) y repository.test.ts (8/8) verdes	CORREGIDO	02/12/2026 20:46	05/12/2026 20:48	fix(misiones): corregir observaciones QA BUG-H42-API-01 a BUG-H42-API-05 (HU-42)
CP-H42-API-01	Registro exitoso de hito LLEGADA_TERRENO, transición de misión DESPACHADA a EN_CURSO e inicialización de fecha_inicio en BD migrada	Funcional	API / Servicio / BD	Crítica	Base de datos migrada (001 a 081, incluyendo 044) y misión ATENCION_CUADRILLA DESPACHADA (42a00000-...-0001)	POST /api/misiones/42a00000-0000-4000-8000-000000000001/llegada [Bearer JWT Delegado Alfa] {"latitud":-39.81422,"longitud":-73.24591,"observaciones":"Equipo presente en terreno con camion aljibe."}	HTTP 201 Created con estadoMision: "EN_CURSO", hito: "LLEGADA_TERRENO", mensaje de éxito y mision.fecha_inicio poblada	HTTP 201 Created con hitoId UUID, estadoMision: "EN_CURSO", hito: "LLEGADA_TERRENO" y fecha_inicio sincronizada en tabla mision	APROBADO	02/12/2026 20:47	05/12/2026 20:46	feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42)
CP-H42-API-02	Persistencia de coordenadas WGS84 (latitud, longitud, geometría PostGIS ubicacion) y usuario registrador en mision_hito	Funcional / Geo	Repositorio / PostgreSQL	Crítica	Misión válida de cuadrilla en BD con columna mision_hito.ubicacion disponible	Inserción vía POST /api/misiones/42a00000-0000-4000-8000-000000000001/llegada con latitud: -39.81422 y longitud: -73.24591	Fila insertada en mision_hito con hito='LLEGADA_TERRENO', registrado_por_id del delegado, latitud/longitud y Point(4326)	Verificado en PostgreSQL: hito persistido con latitud -39.8142200, longitud -73.2459100, ST_AsText = POINT(-73.24591 -39.81422) y SRID = 4326	APROBADO	02/12/2026 20:47	05/12/2026 20:46	feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42)
CP-H42-API-03	Actualización atómica de personal.ultima_ubicacion (Point 4326) y ultima_actualizacion_ubicacion para delegado y brigadista activo	Funcional / Telemetría	Repositorio / PostgreSQL	Crítica	Delegado y brigadista activo vinculados a Cuadrilla H41 Alfa con filas en tabla personal	Consulta PostGIS ST_AsText(ultima_ubicacion) y ultima_actualizacion_ubicacion tras POST /llegada	Ambos funcionarios activos actualizados con POINT(-73.24591 -39.81422) y timestamp actual	Verificado en PostgreSQL: delegado y brigadista1 reflejan POINT(-73.24591 -39.81422) y timestamp 2026-12-05T23:46:18.493Z	APROBADO	02/12/2026 20:47	05/12/2026 20:46	feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42)
CP-H42-API-04	Trazabilidad inmediata del hito LLEGADA_TERRENO en la bitácora cronológica de GET /api/misiones/{id}	Integración / Trazabilidad	API / Servicio / BD	Alta	Misión 42a00000-...-0001 con hito LLEGADA_TERRENO recién insertado	GET /api/misiones/42a00000-0000-4000-8000-000000000001 [Authorization: Bearer JWT Encargado]	bitacoraTiempos contiene el registro LLEGADA_TERRENO con fecha, hora, descripción y registradoPor	HTTP 200 OK; data.bitacoraTiempos expone hito "LLEGADA_TERRENO", id UUID, timestamp ISO y registradoPor {id, nombre, email}	APROBADO	02/12/2026 20:47	05/12/2026 20:46	feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42)
CP-H42-API-05	Exposición de indicador cuadrillaEnTerreno: true en resumen del tablero Kanban tras llegada activa	Funcional / Kanban	API / Repositorio	Media	Incidente INC-H42-QA-001 en atención con misión ATENCION_CUADRILLA EN_CURSO y hito LLEGADA_TERRENO registrado	GET /api/incidentes?page=1&limit=100 [Authorization: Bearer JWT Encargado]	Incidente INC-H42-QA-001 retorna tieneMisionEnCurso: true y cuadrillaEnTerreno: true	HTTP 200 OK; INC-H42-QA-001 expone estado "EN_ATENCION", tieneMisionEnCurso: true y cuadrillaEnTerreno: true	APROBADO	02/12/2026 20:47	05/12/2026 20:46	feat(incidentes): exponer cuadrillaEnTerreno en resumen del tablero Kanban
CP-H42-API-06	Denegación con HTTP 401 Unauthorized ante ausencia de credenciales o token Bearer JWT inválido	Seguridad / Auth	API / AuthGuard	Crítica	Servidor HTTP de pruebas activo en puerto 3002	POST /api/misiones/42a00000-...-0001/llegada sin headers y con Authorization: Bearer token.invalido.qa	HTTP 401 Unauthorized rechazando petición anónima o con token manipulado	HTTP 401 Unauthorized en ambos casos ("Se requiere cabecera de autenticación..." y "Token de sesión inválido o expirado.")	APROBADO	02/12/2026 20:46	05/12/2026 20:45	feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42)
CP-H42-API-07	Denegación con HTTP 401 Unauthorized cuando el usuario autenticado se encuentra inactivo en PostgreSQL (activo = false)	Seguridad / Auth	API / AuthService	Alta	Usuario 42a00000-0000-4000-8000-000000000099 registrado con activo = false	POST /api/misiones/42a00000-...-0001/llegada [x-user-id: 42a00000-0000-4000-8000-000000000099]	HTTP 401 Unauthorized bloqueando cuenta desactivada	HTTP 401 Unauthorized: "El usuario especificado se encuentra inactivo en la institución."	APROBADO	02/12/2026 20:49	05/12/2026 20:45	feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42)
CP-H42-API-08	Denegación RBAC con HTTP 403 Forbidden para usuario autenticado sin permiso misiones:terreno:ejecutar (rol Call Center vía JWT)	Seguridad / RBAC	API / AuthService	Crítica	Usuario callcenter@valdivia.cl sin permiso misiones:terreno:ejecutar	POST /api/misiones/42a00000-...-0001/llegada con JWT Bearer de callcenter@valdivia.cl	HTTP 403 Forbidden indicando falta del permiso requerido misiones:terreno:ejecutar	HTTP 403 Forbidden: "No cuenta con el permiso requerido: misiones:terreno:ejecutar"	APROBADO	02/12/2026 20:49	05/12/2026 20:45	feat(seguridad): definir constante PERMISO_EJECUTAR_MISION_TERRENO (HU-42)
CP-H42-API-09	Denegación con HTTP 403 Forbidden por pertenencia táctica cuando un Delegado intenta reportar llegada en una misión de otra cuadrilla	Seguridad / Pertenencia	API / Repositorio	Crítica	Delegado Gamma con permiso misiones:terreno:ejecutar intentando arribo sobre misión de Cuadrilla Alfa	POST /api/misiones/42a00000-...-0001/llegada con JWT Bearer de delegado.gamma.h41qa@valdivia.cl	HTTP 403 Forbidden impidiendo reportar arribo sobre cuadrilla ajena	HTTP 403 Forbidden: "Acceso denegado. Solo el delegado asignado a la cuadrilla de esta misión puede reportar la llegada a terreno."	APROBADO	02/12/2026 20:49	05/12/2026 20:45	feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42)
CP-H42-API-10	Validación HTTP 400 Bad Request para parámetro id no UUID, cuerpo JSON malformado y coordenadas fuera de rango WGS84	Validación / Contrato	API / Schema Zod	Alta	Usuario autenticado con permiso misiones:terreno:ejecutar	POST /api/misiones/no-es-uuid/llegada, body "{bad json" y {"latitud":-95.5,"longitud":185.2} con JWT Delegado Alfa	HTTP 400 Bad Request rechazando entrada inválida sin invocar repositorio	HTTP 400 Bad Request con mensajes específicos para UUID, JSON malformado y cotas WGS84 [-90,90]/[-180,180]	APROBADO	02/12/2026 20:46	05/12/2026 20:45	fix(misiones): alinear tipado estatico de hitoId y validacion de coordenadas zod (HU-42)
CP-H42-API-11	Validación de límites y bordes en ReportarLlegadaBodySchema (extremos WGS84 -90/90 y -180/180, NaN, Infinity, trim y null)	Validación / Borde	Unitaria / Schema	Media	Esquema ReportarLlegadaBodySchema	npx vitest run src/modules/misiones/__tests__/mision-llegada.schema.test.ts	Acepta extremos válidos WGS84, aplica trim antes de max(500) y rechaza NaN/Infinity	8/8 tests en mision-llegada.schema.test.ts ejecutados con éxito	APROBADO	02/12/2026 20:49	05/12/2026 20:40	test(misiones): agregar pruebas unitarias e integrales para reporte de llegada a terreno (HU-42)
CP-H42-API-12	Manejo de HTTP 404 Not Found para misión inexistente y HTTP 400 Bad Request para misión sin cuadrilla asignada	Manejo de Errores	API / Repositorio	Alta	UUID inexistente en tabla mision y misión DESPACHADA 82000000-0000-4000-8000-000000000005 sin cuadrilla_id	POST /api/misiones/00000000-0000-4000-8000-999999999999/llegada (JWT Alfa) y POST /api/misiones/82000000-...-0005/llegada (JWT Admin)	HTTP 404 Not Found y HTTP 400 Bad Request respectivamente	HTTP 404 ("No se encontró ninguna misión con el identificador proporcionado.") y HTTP 400 ("La misión no tiene una cuadrilla operativa asignada.")	APROBADO	02/12/2026 20:49	05/12/2026 20:45	feat(misiones): implementar route handler POST /api/misiones/[id]/llegada (HU-42)
CP-H42-API-13	Control HTTP 409 Conflict ante doble reporte LLEGADA_TERRENO y misión preventiva sin incidente previo (regla ICS)	Idempotencia / ICS	API / Repositorio	Crítica	Misión 42a00000-...-0001 ya arribada y misión preventiva 42a00000-...-0006 (incidente_id NULL)	Segunda invocación HTTP POST sobre 42a00000-...-0001 y arribo sobre misión preventiva 42a00000-...-0006 sin incidente	HTTP 409 Conflict ante doble reporte; HTTP 201 Created permitido en misión preventiva sin incidente	HTTP 409 ("La llegada a terreno ya fue reportada previamente para esta misión.") y HTTP 201 Created sobre misión preventiva sin incidente	APROBADO	02/12/2026 20:48	05/12/2026 20:46	feat(misiones): implementar esquemas, transaccion atomica y servicio para llegada de cuadrilla (HU-42)
CP-H42-API-14	Bloqueo pesimista FOR UPDATE OF mision sin error PostgreSQL 0A000 en LEFT JOIN y serialización ante peticiones HTTP concurrentes	Concurrencia / ACID	API / PostgreSQL	Crítica	Misión DESPACHADA 42a00000-0000-4000-8000-000000000006 con dos invocaciones HTTP simultáneas vía Promise.all	Dos POST HTTP simultáneos con JWT Delegado Delta hacia /api/misiones/42a00000-...-0006/llegada	Una petición confirma el hito LLEGADA_TERRENO (201) y la segunda aborta limpiamente con 409 Conflict sin error 0A000	Resultado exacto: petición A retorna HTTP 201 Created y petición B retorna HTTP 409 Conflict sin duplicados	APROBADO	02/12/2026 20:48	05/12/2026 20:46	fix(misiones): usar forUpdate('mision') en reportarLlegadaCuadrillaRepo para evitar error 0A000 en PostgreSQL
CP-H42-API-15	Registro de la ruta POST /api/misiones/{id}/llegada en OpenAPI 3.0 y documentación técnica en docs/api/misiones.md	Documentación / Contrato	OpenAPI / Docs	Media	Endpoint registrado en src/lib/openapi/index.ts y sección 3.3 en docs/api/misiones.md	GET http://127.0.0.1:3002/openapi.json y ejecución de openapi.json/__tests__/route.test.ts	Especificación expone ruta, authorization opcional, requestBody requerido, 201 y respuestas 400-500 tipadas	Verificado en GET /openapi.json en vivo y test openapi.json/route.test.ts (1/1 pass)	APROBADO	02/12/2026 20:46	05/12/2026 20:42	docs(api): documentar endpoint POST /api/misiones/{id}/llegada en openapi y misiones.md (HU-42)
CP-H42-API-16	Ejecución completa de suite Vitest (135 archivos / 1365 tests), verificación de tipos TypeScript y ESLint	Build / Regresión	CI / Unitaria	Alta	Árbol de trabajo limpio en feature/H42-reporte-llegada-cuadrilla tras Re-Test	npx next typegen && npx tsc --noEmit && npm run lint && npm test -- --run	100% de pruebas automatizadas aprobadas, 0 errores tsc y 0 errores/warnings ESLint	135 archivos / 1365 tests pass (29/29 focalizados HU-42), 0 errores tsc y 0 problemas ESLint	APROBADO	02/12/2026 20:43	05/12/2026 20:48	test(misiones): agregar pruebas unitarias e integrales para reporte de llegada a terreno (HU-42)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables (Re-Test 05/12/2026)

### 5.1 Ejecución de Pruebas Automatizadas (Vitest, TypeScript y ESLint)

#### 5.1.1 Suite Focalizada de HU-42 mediante Filtro `-t`
```bash
npm test -- -t "HU-42|ReportarLlegada"
```

**Salida de Consola:**
```text
 ✓ src/lib/socket/__tests__/mision-hito-socket.test.ts (3 tests) 6ms
 ✓ src/modules/misiones/__tests__/mision-llegada.schema.test.ts (8 tests) 15ms
 ✓ src/modules/misiones/__tests__/mision-llegada.repository.test.ts (8 tests) 23ms
 ✓ src/app/api/misiones/[id]/llegada/__tests__/route.test.ts (8 tests) 27ms
 ✓ src/modules/misiones/__tests__/mision-llegada.service.test.ts (2 tests) 7ms

 Test Files  5 passed | 130 skipped (135)
      Tests  29 passed | 1336 skipped (1365)
   Duration  7.00s
```

#### 5.1.2 Ejecución Directa de Archivos de HU-42, Socket, OpenAPI y Tablero Kanban
```bash
npx vitest run \
  src/modules/misiones/__tests__/mision-llegada.schema.test.ts \
  src/modules/misiones/__tests__/mision-llegada.service.test.ts \
  src/modules/misiones/__tests__/mision-llegada.repository.test.ts \
  "src/app/api/misiones/[id]/llegada/__tests__/route.test.ts" \
  src/lib/socket/__tests__/mision-hito-socket.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.service.test.ts
```

**Salida de Consola:**
```text
 ✓ src/lib/socket/__tests__/mision-hito-socket.test.ts (3 tests) 15ms
 ✓ src/modules/misiones/__tests__/mision-llegada.schema.test.ts (8 tests) 17ms
 ✓ src/modules/incidentes/__tests__/incidente-kanban.service.test.ts (9 tests) 26ms
 ✓ src/modules/misiones/__tests__/mision-llegada.repository.test.ts (8 tests) 30ms
 ✓ src/app/api/misiones/[id]/llegada/__tests__/route.test.ts (8 tests) 168ms
 ✓ src/modules/misiones/__tests__/mision-llegada.service.test.ts (2 tests) 29ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 944ms

 Test Files  7 passed (7)
      Tests  39 passed (39)
   Duration  4.05s
```

#### 5.1.3 Suite Completa del Repositorio, Chequeo de Tipos y ESLint
```bash
npx next typegen && npx tsc --noEmit && npm run lint
npm test -- --run
```

**Salida de Consola:**
```text
Generating route types...
✓ Types generated successfully
(0 errores de tsc --noEmit, 0 errores y 0 advertencias de eslint)

 Test Files  135 passed (135)
      Tests  1365 passed (1365)
   Duration  7.75s
```

---

### 5.2 Validación de Migración `044_mision_hito_ubicacion`, Rollback `down()` y Re-Aplicación Incremental

```bash
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h42_retest" npm run db:migrate
```

**Salida de Verificación de Rollback (`down()`) e Incremental:**
```text
AFTER DOWN mision_hito cols: [
  'id', 'mision_id', 'hito', 'descripcion', 'registrado_por_id',
  'latitud', 'longitud', 'creado_en', 'metadatos'
]
PERM intact: [ { codigo: 'misiones:terreno:ejecutar' } ]
ROL_PERM intact: [
  { rol: 'Administrador', permiso: 'misiones:terreno:ejecutar' },
  { rol: 'Delegado de Cuadrilla', permiso: 'misiones:terreno:ejecutar' }
]
[OK] Migración Kysely ejecutada con éxito: "044_mision_hito_ubicacion"
AFTER RE-MIGRATE mision_hito cols: [..., { column_name: 'ubicacion', udt_name: 'geometry' }]
AFTER RE-MIGRATE mision_hito indexes: [..., { indexname: 'idx_mision_hito_ubicacion', indexdef: 'CREATE INDEX idx_mision_hito_ubicacion ON public.mision_hito USING gist (ubicacion)' }]
```

---

### 5.3 Pruebas Replicables de Contrato HTTP mediante `cURL` (Re-Test en Vivo)

#### Caso 1: Contrato OpenAPI 3.0 en `GET /openapi.json` (`BUG-H42-API-05`)
```bash
curl -s http://127.0.0.1:3002/openapi.json | node -e '
const fs = require("fs");
const spec = JSON.parse(fs.readFileSync(0, "utf8"));
console.log(JSON.stringify(spec.paths["/api/misiones/{id}/llegada"]?.post, null, 2));
'
```

**Salida JSON Observada (Extracto):**
```json
{
  "summary": "Reportar llegada a terreno de la cuadrilla (HU-42)",
  "security": [{ "BearerAuth": [] }],
  "parameters": [
    { "name": "id", "in": "path", "required": true },
    { "name": "authorization", "in": "header", "required": false },
    { "name": "x-user-id", "in": "header", "required": false }
  ],
  "requestBody": { "required": true },
  "responses": {
    "201": { "$ref": "#/components/schemas/ReportarLlegadaResponse" },
    "400": { "$ref": "#/components/schemas/MensajeGenericoResponse" },
    "401": { "$ref": "#/components/schemas/MensajeGenericoResponse" },
    "403": { "$ref": "#/components/schemas/MensajeGenericoResponse" },
    "404": { "$ref": "#/components/schemas/MensajeGenericoResponse" },
    "409": { "$ref": "#/components/schemas/MensajeGenericoResponse" },
    "500": { "$ref": "#/components/schemas/MensajeGenericoResponse" }
  }
}
```

#### Caso 2: Autenticación (`401`) y Autorización RBAC / Pertenencia (`403`) (`CP-H42-API-06` a `CP-H42-API-09`)
```bash
# 401 sin credenciales
curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST "http://127.0.0.1:3002/api/misiones/42a00000-0000-4000-8000-000000000001/llegada" \
  -H "Content-Type: application/json" -d '{"latitud":-39.81422,"longitud":-73.24591}'

# 401 JWT inválido
curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST "http://127.0.0.1:3002/api/misiones/42a00000-0000-4000-8000-000000000001/llegada" \
  -H "Content-Type: application/json" -H "Authorization: Bearer token.invalido.qa" \
  -d '{"latitud":-39.81422,"longitud":-73.24591}'

# 401 usuario inactivo
curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST "http://127.0.0.1:3002/api/misiones/42a00000-0000-4000-8000-000000000001/llegada" \
  -H "Content-Type: application/json" -H "x-user-id: 42a00000-0000-4000-8000-000000000099" \
  -d '{"latitud":-39.81422,"longitud":-73.24591}'

# 403 Call Center sin permiso misiones:terreno:ejecutar
JWT_CC=$(curl -s -X POST http://127.0.0.1:3002/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.data.token);')
curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST "http://127.0.0.1:3002/api/misiones/42a00000-0000-4000-8000-000000000001/llegada" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $JWT_CC" \
  -d '{"latitud":-39.81422,"longitud":-73.24591}'

# 403 otro Delegado (Cuadrilla Gamma sobre misión de Cuadrilla Alfa)
JWT_GAMMA=$(curl -s -X POST http://127.0.0.1:3002/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"delegado.gamma.h41qa@valdivia.cl","password":"Valdivia2026!"}' | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.data.token);')
curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST "http://127.0.0.1:3002/api/misiones/42a00000-0000-4000-8000-000000000001/llegada" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $JWT_GAMMA" \
  -d '{"latitud":-39.81422,"longitud":-73.24591}'
```

**Respuestas HTTP/JSON:**
```text
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
HTTP_STATUS:401

{"message":"Token de sesión inválido o expirado."}
HTTP_STATUS:401

{"message":"El usuario especificado se encuentra inactivo en la institución."}
HTTP_STATUS:401

{"message":"No cuenta con el permiso requerido: misiones:terreno:ejecutar"}
HTTP_STATUS:403

{"message":"Acceso denegado. Solo el delegado asignado a la cuadrilla de esta misión puede reportar la llegada a terreno."}
HTTP_STATUS:403
```

#### Caso 3: Validaciones (`400`), Misión Inexistente (`404`) e Invariantes ICS (`409` — `BUG-H42-API-04`)
```bash
# 400 UUID inválido / JSON malformado / coordenadas fuera de rango / sin cuadrilla / 404
curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST "http://127.0.0.1:3002/api/misiones/no-es-uuid/llegada" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $JWT_ALFA" -d '{"latitud":-39.81422,"longitud":-73.24591}'

curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST "http://127.0.0.1:3002/api/misiones/42a00000-0000-4000-8000-000000000001/llegada" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $JWT_ALFA" -d '{bad json'

curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST "http://127.0.0.1:3002/api/misiones/42a00000-0000-4000-8000-000000000001/llegada" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $JWT_ALFA" -d '{"latitud":-95.5,"longitud":185.2}'

curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST "http://127.0.0.1:3002/api/misiones/82000000-0000-4000-8000-000000000005/llegada" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $JWT_ADMIN" -d '{"latitud":-39.81422,"longitud":-73.24591}'

curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST "http://127.0.0.1:3002/api/misiones/00000000-0000-4000-8000-999999999999/llegada" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $JWT_ALFA" -d '{"latitud":-39.81422,"longitud":-73.24591}'

# 409 Invariantes ICS (BUG-H42-API-04): PLANIFICADA, cuadrilla eliminada, NO_DISPONIBLE e incidente RESUELTO
curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST "http://127.0.0.1:3002/api/misiones/42a00000-0000-4000-8000-000000000002/llegada" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $JWT_GAMMA" -d '{"latitud":-39.81422,"longitud":-73.24591}'

curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST "http://127.0.0.1:3002/api/misiones/42a00000-0000-4000-8000-000000000003/llegada" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $JWT_GAMMA" -d '{"latitud":-39.81422,"longitud":-73.24591}'

curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST "http://127.0.0.1:3002/api/misiones/42a00000-0000-4000-8000-000000000004/llegada" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $JWT_GAMMA" -d '{"latitud":-39.81422,"longitud":-73.24591}'

curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST "http://127.0.0.1:3002/api/misiones/42a00000-0000-4000-8000-000000000005/llegada" \
  -H "Content-Type: application/json" -H "Authorization: Bearer $JWT_GAMMA" -d '{"latitud":-39.81422,"longitud":-73.24591}'
```

**Respuestas HTTP/JSON:**
```text
{"message":"El identificador de la misión proporcionado no es un UUID válido.","errors":[{"campo":"id","mensaje":"El identificador de la misión debe ser un UUID válido."}]}
HTTP_STATUS:400

{"message":"El cuerpo de la petición debe ser un objeto JSON válido."}
HTTP_STATUS:400

{"message":"Datos de geolocalización o cuerpo de petición inválidos.","errors":[{"campo":"latitud","mensaje":"La latitud no puede ser menor a -90 grados."},{"campo":"longitud","mensaje":"La longitud no puede ser mayor a 180 grados."}]}
HTTP_STATUS:400

{"message":"La misión no tiene una cuadrilla operativa asignada."}
HTTP_STATUS:400

{"message":"No se encontró ninguna misión con el identificador proporcionado."}
HTTP_STATUS:404

{"message":"No es posible reportar llegada a terreno para una misión con estado PLANIFICADA."}
HTTP_STATUS:409

{"message":"La cuadrilla operativa asignada a la misión ha sido desactivada o dada de baja."}
HTTP_STATUS:409

{"message":"La cuadrilla operativa asignada se encuentra en estado 'NO_DISPONIBLE'."}
HTTP_STATUS:409

{"message":"El incidente asociado no se encuentra en un estado válido para atención (estado actual: 'RESUELTO')."}
HTTP_STATUS:409
```

#### Caso 4: Flujo E2E Exitoso (`201 Created`), Baja Lógica (`BUG-H42-API-02`), Concurrencia HTTP (`409`), Bitácora (`GET /api/misiones/{id}`), Kanban (`GET /api/incidentes`) y Redis Pub/Sub (`BUG-H42-API-03`)

**Respuesta `POST /api/misiones/42a00000-0000-4000-8000-000000000001/llegada` (`HTTP 201 Created`):**
```json
{
  "message": "Llegada a terreno reportada exitosamente.",
  "data": {
    "hitoId": "2a2639fd-6637-4f54-89e7-d5aa3780e711",
    "misionId": "42a00000-0000-4000-8000-000000000001",
    "codigoMision": "MIS-H42-QA-MAIN",
    "hito": "LLEGADA_TERRENO",
    "descripcion": "Llegada a terreno reportada. Equipo presente en terreno con camion aljibe.",
    "latitud": -39.81422,
    "longitud": -73.24591,
    "registradoEn": "2026-12-05T23:46:18.493Z",
    "registradoPor": {
      "id": "f4100000-0000-4000-8000-000000000001",
      "nombre": "Delegado H41 Alfa"
    },
    "estadoMision": "EN_CURSO",
    "miembrosActualizados": 2
  }
}
```

**Verificación Directa en PostgreSQL 16 + PostGIS (`BUG-H42-API-02` y `BUG-H42-API-04`):**
```text
mision_hito  -> hito='LLEGADA_TERRENO', ST_AsText(ubicacion)='POINT(-73.24591 -39.81422)', srid=4326
mision       -> estado='EN_CURSO', fecha_inicio='2026-12-05T23:46:18.493Z'
cuadrilla    -> estado='EN_MISION'
incidente    -> estado='EN_ATENCION'
personal:
  - delegado.alfa.h41qa@valdivia.cl    (activo=true)                    -> wkt_ubicacion='POINT(-73.24591 -39.81422)'
  - brigadista1.alfa.h41qa@valdivia.cl (cp_activo=true, usuario=true)   -> wkt_ubicacion='POINT(-73.24591 -39.81422)'
  - brigadista2.alfa.h41qa@valdivia.cl (cp_activo=false, desvinculado)  -> wkt_ubicacion=null
  - brigadista3.alfa.h41qa@valdivia.cl (usuario_activo=false)           -> wkt_ubicacion=null
```

**Trazabilidad en `GET /api/misiones/42a00000-0000-4000-8000-000000000001` y Tablero Kanban (`GET /api/incidentes`):**
```text
GET /api/misiones/42a00000-0000-4000-8000-000000000001 -> data.bitacoraTiempos[0].hito = "LLEGADA_TERRENO"
INC-H42-QA-003 pre-arribo  (COMPLETADA+hito + nueva DESPACHADA): { tieneMisionDespachada: true, tieneMisionEnCurso: false, cuadrillaEnTerreno: false }
INC-H42-QA-003 post-arribo (DESPACHADA -> EN_CURSO):           { tieneMisionDespachada: false, tieneMisionEnCurso: true, cuadrillaEnTerreno: true }
```

**Evidencia de Concurrencia (`Promise.all` sobre Misión Preventiva sin Incidente) y Canal Redis Pub/Sub (`sgrai:socket-events`):**
```text
Doble reporte HTTP sobre 42a00000-...-0001: 409 {"message":"La llegada a terreno ya fue reportada previamente para esta misión."}
Concurrencia HTTP (42a00000-...-0006): Req 1 -> 201 Created (hitoId: d932a75a-e442-4210-af62-aa77056ffb97), Req 2 -> 409 Conflict
Redis Pub/Sub (sgrai:socket-events):
  - mision:hito_registrado emitido a las 4 salas: "encargado", "sala:encargados", "supervisor", "mision:42a00000-0000-4000-8000-000000000001"
  - mision:actualizada emitido a: "encargado", "sala:encargados", "supervisor", "mapa", "cuadrilla:{id}" con tipoMision, cuadrillaNombre, incidenteId, incidenteCodigo, prioridad y fechaInicio
SocketIOServer en memoria (notificarHitoMisionRegistrado): 4 emisiones ROOM, 0 emisiones GLOBAL
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos de Prueba Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** En la pantalla de misión activa de la PWA, debe existir un botón destacado 'Llegada a Terreno'. | `CP-H42-API-15`, `BUG-H42-API-05` | 🟢 **N/A UI (`sgrai-pwa`) — Contrato API Certificado** | La interfaz se implementa en `sgrai-pwa`. El backend expone el contrato en `GET /openapi.json` (`authorization` opcional, `requestBody.required: true` y esquemas `201`/`400`–`500`) y `docs/api/misiones.md`. |
| **CA-2:** Al presionar el botón, la aplicación debe solicitar las coordenadas GPS actuales del dispositivo móvil mediante la Geolocation API. | `CP-H42-API-10`, `CP-H42-API-11` | 🟢 **CUMPLIDO** | `ReportarLlegadaBodySchema` valida `latitud` `[-90, 90]`, `longitud` `[-180, 180]`, rechaza `NaN`, `Infinity`, JSON malformado y parámetros no UUID con `HTTP 400 Bad Request`. |
| **CA-3:** La PWA debe invocar el endpoint `POST /api/misiones/{id}/llegada` enviando las coordenadas capturadas. | `CP-H42-API-01`, `CP-H42-API-12`, `CP-H42-API-13`, `CP-H42-API-14`, `BUG-H42-API-01`, `BUG-H42-API-04` | 🟢 **CUMPLIDO** | `044_mision_hito_ubicacion.ts` habilita `mision_hito.ubicacion` incrementalmente; se cumplen guardas ICS (`HTTP 409`), sincronización de cuadrilla/incidente, soporte para misiones preventivas sin incidente y serialización concurrente `FOR UPDATE OF mision`. |
| **CA-4:** La API debe registrar un hito de tipo `LLEGADA_TERRENO` en la tabla `mision_hito` con: fecha y hora actual (`CURRENT_TIMESTAMP`), latitud, longitud y usuario en sesión. | `CP-H42-API-01`, `CP-H42-API-02`, `CP-H42-API-04`, `BUG-H42-API-01` | 🟢 **CUMPLIDO** | Persiste `LLEGADA_TERRENO`, `CURRENT_TIMESTAMP`, `latitud`, `longitud`, `Point(4326)` y `registrado_por_id`, reflejándose inmediatamente en `GET /api/misiones/{id}` (`bitacoraTiempos`) y tablero Kanban (`cuadrillaEnTerreno`). |
| **CA-5:** Debe actualizar el campo `personal.ultima_ubicacion` y `ultima_actualizacion_ubicacion` de los miembros de la cuadrilla en base de datos. | `CP-H42-API-03`, `BUG-H42-API-02` | 🟢 **CUMPLIDO** | Actualiza exclusivamente al delegado y miembros activos vigentes (`activo = true AND desvinculado_en IS NULL`) con `usuario.activo = true`, preservando intactos a ex-integrantes e inactivos. |
| **CA-6:** El sistema debe emitir la notificación WebSocket `mision:hito_registrado` impactando inmediatamente la línea de tiempo vertical del Encargado (H23). | `BUG-H42-API-03` | 🟢 **CUMPLIDO** | Emite simétricamente hacia `encargado`, `sala:encargados`, `supervisor` y `mision:{id}` en memoria y Redis Pub/Sub sin broadcast global, junto con `mision:actualizada` con metadatos completos. |
| **CA-7:** El endpoint debe requerir el permiso RBAC `misiones:terreno:ejecutar`. | `CP-H42-API-06`, `CP-H42-API-07`, `CP-H42-API-08`, `CP-H42-API-09`, `BUG-H42-API-01` | 🟢 **CUMPLIDO** | Exige autenticación válida (`401`), cuenta activa (`401`), permiso `misiones:terreno:ejecutar` (`403`) y pertenencia del delegado a la cuadrilla (`403`), sin colisiones en migraciones RBAC (`057`). |

# Auditoría Técnica y Casos de Prueba — HU-44: Solicitar apoyo adicional de recursos materiales o humanos en reporte de terreno

## 1. Resumen Ejecutivo

| Campo | Detalle |
|---|---|
| **Historia de Usuario** | HU-44 — Solicitar apoyo adicional en reporte de terreno |
| **Repositorio** | `sgrai-api` (`api`) |
| **Rama Auditada** | `feature/h44-solicitar-apoyo-adicional-terreno` (`HEAD: 91cef43`, sincronizada con `origin/develop`) |
| **Desarrollador Asignado** | `zetastormy` |
| **Entorno de Ejecución** | Next.js 16.3.4 (`http://localhost:3001`), PostgreSQL + PostGIS (`5001`), Redis (`6001`), Socket.io 4.8.3, Vitest 3.2.7 |
| **Fecha de Auditoría Inicial** | `06/12/2026 01:25` |
| **Fecha de Re-Test** | `06/12/2026 20:38` |
| **Resultado Global** | **Aprobado / Certificado en Re-Test (5 Defectos Corregidos, 20 Casos Aprobados — 0 Defectos Abiertos)** |

### Alcance Verificado

Tras la integración de `origin/develop` con renumeración de migraciones (`089`–`091`) y la aplicación de correcciones en la rama `feature/h44-solicitar-apoyo-adicional-terreno`, se ejecutó la **Ronda de Re-Test Integral**: verificación de sincronización con `origin/develop` (`0` commits detrás, `git merge-tree --write-tree` limpio), migraciones Kysely (`npm run db:migrate`, incluyendo `089_reporte_terreno_detalle_apoyo`, `090_reporte_terreno_requiere_cuadrilla_adicional` y `091_notificaciones_mision_cuadrillas`), generación de tipos y análisis estático (`npx next typegen && npx tsc --noEmit` y `npm run lint`), suite completa Vitest (`159` archivos / `1544` pruebas), contrato OpenAPI (`GET /openapi.json`), pruebas secuenciales y concurrentes sobre PostgreSQL, flujo multi-cuadrilla completo y escucha autenticada de eventos Socket.io en tiempo real.

| Métrica de Calidad | Auditoría Inicial (`06/12/2026 01:25`) | Re-Test Final (`06/12/2026 20:38`) |
|---|---:|---:|
| **Total de Casos en Matriz** | `25` | `25` (`5` defectos + `20` funcionales/regresión) |
| **Defectos Abiertos** | `5` (`1` Crítico, `2` Altos, `2` Medios) | **`0`** |
| **Defectos Corregidos Verificados** | `0` | **`5`** (`100%` subsanados) |
| **Casos Aprobados** | `20` | **`20`** (`100%` sin regresiones) |
| **Suite Global Vitest (`npm test`)** | `125` archivos / `1157` tests | **`159` archivos / `1544` tests aprobados** |
| **Pruebas Filtradas (`HU-44` / `BUG-H44`)** | `29` tests (`HU-44`) | **`33` (`HU-44`) + `5` (`BUG-H44`) aprobados** |
| **Chequeo de Tipos y ESLint** | `0` errores | **`0` errores** (`1` warning previo fuera de HU-44) |

Los criterios visuales de interfaz PWA (`checkbox` en componente React, animación del campo y pruebas con Testing Library) y renderizado del badge en tarjeta Kanban de `sgrai-web` pertenecen a los repositorios frontend respectivos (`sgrai-pwa` y `sgrai-web`) y quedan fuera del alcance directo de `sgrai-api`, certificándose en este repositorio el contrato REST, persistencia relacional, autorización RBAC, ciclo operativo ICS, especificación OpenAPI y emisión WebSocket en tiempo real.

---

## 2. Registro Técnico de Defectos Detectados y Verificados en Re-Test

### BUG-H44-API-01 — Colisión de clave única `uq_reporte_terreno_mision_version` (HTTP 500) al enviar una segunda solicitud de apoyo en la misma misión

* **Severidad:** Crítica
* **Estado en Auditoría Inicial:** `ABIERTO`
* **Estado Post Re-Test (`06/12/2026 20:38`):** `CORREGIDO`
* **Archivos Afectados:**
  * [`src/modules/misiones/mision.repository.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/mision.repository.ts#L5508-L5635) (`registrarSolicitudApoyoMisionRepo`)
  * [`src/modules/misiones/mision.repository.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/mision.repository.ts#L4940-L5025) (`cerrarMisionCuadrillaRepo`)
  * [`src/modules/misiones/__tests__/mision-apoyo.repository.test.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/__tests__/mision-apoyo.repository.test.ts)
* **Hallazgo Original:**
  `registrarSolicitudApoyoMisionRepo` omitía asignar `version_reporte` al insertar en `reporte_terreno` (usando `DEFAULT 1`), provocando error `23505` sobre `"uq_reporte_terreno_mision_version"` (`HTTP 500`) al registrar una segunda solicitud de apoyo sobre la misma misión.
* **Solución Verificada en Re-Test:**
  Se incorporó bloqueo de fila `.forUpdate("mision")` dentro de la transacción y cálculo incremental de `siguienteVersion = COALESCE(MAX(version_reporte), 0) + 1` en `registrarSolicitudApoyoMisionRepo` (y cálculo basado en `MAX(version_reporte)` en `cerrarMisionCuadrillaRepo`). Verificado en vivo en PostgreSQL con solicitudes secuenciales (`201 Created` para `version_reporte = 1`, `version_reporte = 2` y cierre posterior `version_reporte = 3`) y bajo ejecución concurrente simultánea (`Promise.all` de 2 peticiones `POST /api/misiones/{id}/apoyo`, ambas `201 Created` con versiones `1` y `2` sin colisiones).

---

### BUG-H44-API-02 — Indicador `apoyoSolicitado` quedaba bloqueado en `true` en Kanban, Detalle e historial operativo tras cierre sin apoyo, reporte negativo o incidente terminal

* **Severidad:** Alta
* **Estado en Auditoría Inicial:** `ABIERTO`
* **Estado Post Re-Test (`06/12/2026 20:38`):** `CORREGIDO`
* **Archivos Afectados:**
  * [`src/modules/incidentes/incidente-kanban.repository.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/incidentes/incidente-kanban.repository.ts#L408-L515)
  * [`src/modules/incidentes/incidente-kanban.service.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/incidentes/incidente-kanban.service.ts#L658-L715)
  * [`src/modules/misiones/mision.repository.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/mision.repository.ts#L976-L1080) (`calcularEstadoOperativoIncidenteEnTrx`)
  * [`src/modules/misiones/mision.service.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/mision.service.ts#L1522-L1545)
* **Hallazgo Original:**
  El cálculo de `apoyoSolicitado` permanecía en `true` tras cerrar la misión solicitante sin requerimiento de apoyo, tras alcanzar estado `RESUELTO`/`NO_ABORDABLE` o tras enviar un reporte posterior con `requiere_apoyo_adicional: false`.
* **Solución Verificada en Re-Test:**
  Los tres cálculos operativos excluyen ahora incidentes terminales (`RESUELTO`, `NO_ABORDABLE`), misiones finalizadas/inactivas (`COMPLETADA`, `CANCELADA`, `RECHAZADA`) y solicitudes anuladas por un reporte posterior con `requiere_apoyo_adicional = false` (comparando `creado_en` y `version_reporte`). Además, `solicitarApoyoMisionService` emite `incidente:actualizado` al registrar `requiere_apoyo_adicional = false`. Verificado en vivo en `GET /api/incidentes`, `GET /api/incidentes/{id}` y Socket.io (`apoyoSolicitado: false`, `detalleApoyoRequerido: null` en los tres escenarios).

---

### BUG-H44-API-03 — `POST /api/misiones/{id}/apoyo` aceptaba solicitudes y emitía alertas sobre cuadrillas dadas de baja lógica e incidentes terminales (`RESUELTO` / `NO_ABORDABLE`)

* **Severidad:** Alta
* **Estado en Auditoría Inicial:** `ABIERTO`
* **Estado Post Re-Test (`06/12/2026 20:38`):** `CORREGIDO`
* **Archivos Afectados:**
  * [`src/modules/misiones/mision.repository.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/mision.repository.ts#L5530-L5592) (`registrarSolicitudApoyoMisionRepo`)
  * [`src/modules/misiones/__tests__/mision-apoyo.repository.test.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/__tests__/mision-apoyo.repository.test.ts)
* **Hallazgo Original:**
  El repositorio permitía registrar solicitudes (`201 Created`) y emitir alertas cuando la cuadrilla asignada tenía `activo = false` o `eliminado_en IS NOT NULL`, o cuando el incidente vinculado estaba en `RESUELTO` o `NO_ABORDABLE`.
* **Solución Verificada en Re-Test:**
  `registrarSolicitudApoyoMisionRepo` valida `cuadrilla.activo`, `cuadrilla.eliminado_en` e `incidente.estado` y lanza `ConflictError`. Verificado en vivo devolviendo `HTTP 409 Conflict` para los cuatro casos: cuadrilla con `activo = false`, cuadrilla con `eliminado_en IS NOT NULL`, incidente `RESUELTO` e incidente `NO_ABORDABLE`.

---

### BUG-H44-API-04 — Inconsistencia en cierre de misión con `requiere_apoyo_adicional = true`

* **Severidad:** Media
* **Estado en Auditoría Inicial:** `ABIERTO`
* **Estado Post Re-Test (`06/12/2026 20:38`):** `CORREGIDO`
* **Archivos Afectados:**
  * [`src/modules/incidentes/incidente-kanban.repository.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/incidentes/incidente-kanban.repository.ts#L420)
  * [`src/modules/incidentes/incidente-kanban.service.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/incidentes/incidente-kanban.service.ts#L676)
  * [`src/modules/misiones/mision.repository.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/mision.repository.ts#L1014-L1035)
  * [`docs/api/misiones.md`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/docs/api/misiones.md#L1104-L1112)
* **Hallazgo Original:**
  Cerrar una misión mediante `POST /api/misiones/{id}/cerrar` con `requiere_apoyo_adicional: true` encendía `apoyoSolicitado: true` en Kanban con `detalleApoyoRequerido: null` y sin emitir `mision:apoyo_solicitado`.
* **Solución Verificada en Re-Test:**
  Se restringió la activación de `apoyoSolicitado` en Kanban, Detalle y cálculo operativo exclusivamente al tipo `SOLICITUD_APOYO` en misiones operativas activas (documentándose la separación funcional `/apoyo` HU-44 vs `/cerrar` HU-68 en `docs/api/misiones.md`). Verificado en vivo al cerrar `MIS-QA-RT-2` y `MIS-QA-RT-C5` con `requiere_apoyo_adicional: true`: retorna `201`, conserva `requiereApoyoAdicional: true` en `REPORTE_CUADRILLA`, no emite `mision:apoyo_solicitado` y Kanban/Detalle reportan `apoyoSolicitado: false` y `detalleApoyoRequerido: null`.

---

### BUG-H44-API-05 — Discrepancias de contrato OpenAPI en `SolicitarApoyoMisionInput` y rechazo `400` inesperado con `resumen_tecnico: ""` vacío

* **Severidad:** Media
* **Estado en Auditoría Inicial:** `ABIERTO`
* **Estado Post Re-Test (`06/12/2026 20:38`):** `CORREGIDO`
* **Archivos Afectados:**
  * [`src/modules/misiones/mision.schema.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/mision.schema.ts#L1798-L1979)
  * [`src/lib/openapi/index.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/lib/openapi/index.ts#L3970-L4018)
  * [`src/app/openapi.json/__tests__/route.test.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/app/openapi.json/__tests__/route.test.ts#L84-L98)
* **Hallazgo Original:**
  `SolicitarApoyoMisionInput` carecía de `minLength`/`maxLength` en OpenAPI, la documentación `409` omitía misiones `VERIFICACION` o sin cuadrilla, y el envío de `resumen_tecnico: ""` vacío fallaba con `400 Bad Request` en lugar de usar el resumen automático.
* **Solución Verificada en Re-Test:**
  `SolicitarApoyoMisionBodySchema` expone ahora `minLength: 5` y `maxLength: 1000` en `detalleApoyoRequerido`, `detalle_apoyo_requerido`, `resumenTecnico` y `resumen_tecnico` (y `maxLength: 1000` en `observaciones`), junto con descripciones completas para `403` y `409` en `openapi.json`. Asimismo, `SolicitarApoyoMisionInputNormalizedSchema` normaliza `resumenTecnico`/`resumen_tecnico` vacío o `null` a `undefined` y `observaciones` en blanco a `null`. Verificado en vivo con `GET /openapi.json` y `POST /api/misiones/{id}/apoyo` enviando `resumen_tecnico: ""` y `observaciones: "   "` (`201 Created`, `observaciones = null` en PostgreSQL y `resumen_tecnico: "abc"` rechazado con `400`).

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| BUG-H44-API-01 | Colisión de versión de reporte al registrar múltiples solicitudes de apoyo secuenciales o concurrentes en misma misión | Funcional / Concurrencia | Integración | Crítica | Misión `MIS-QA-RT-1` en `EN_CURSO` con una `SOLICITUD_APOYO` previa (`version_reporte=1`) y misión `MIS-QA-RT-7` para concurrencia | `POST /api/misiones/{id}/apoyo` secuencial (`2ª` solicitud) y `Promise.all` de `2` peticiones simultáneas con `Authorization: Bearer <TOKEN_DEL1>` | Calcular `version_reporte` incremental bajo bloqueo `forUpdate("mision")` y responder `201 Created` sin colisión `23505` | Inicial `HTTP 500`; Re-Test devolvió `HTTP 201` en 2ª solicitud (`version_reporte=2`), `201` en cierre (`v3`) y `201/201` en concurrencia (`v1/v2`) | CORREGIDO | 06/12/2026 01:25 | 06/12/2026 20:38 | fix(misiones,incidentes,openapi): resolver observaciones QA BUG-H44-API-01 a 05 |
| BUG-H44-API-02 | Apagado de badge `apoyoSolicitado` en Kanban, Detalle y WS tras cierre sin apoyo, reporte negativo o incidente terminal | Funcional / Regresión | Integración | Alta | Incidente con `SOLICITUD_APOYO` previa tras envío con `requiere_apoyo_adicional:false`, cierre `CONTROLADO` o incidente `RESUELTO`/`NO_ABORDABLE` | `POST /apoyo` (`requiere_apoyo_adicional:false`), `POST /cerrar` (`requiere_apoyo_adicional:false`), `GET /api/incidentes` y `GET /api/incidentes/{id}` | `apoyoSolicitado: false`, `requiereCuadrillaAdicional: false`, `detalleApoyoRequerido: null` y emisión WS `incidente:actualizado` en `false` | Inicial quedó `true`; Re-Test retornó `apoyoSolicitado: false` y `detalle: null` en los tres escenarios y WS `incidente:actualizado` en `false` | CORREGIDO | 06/12/2026 01:25 | 06/12/2026 20:38 | fix(misiones,incidentes,openapi): resolver observaciones QA BUG-H44-API-01 a 05 |
| BUG-H44-API-03 | Bloqueo `409 Conflict` de solicitud de apoyo sobre cuadrilla dada de baja lógica o incidente en estado terminal | Seguridad / Funcional | Integración | Alta | Misiones `EN_CURSO` con cuadrilla `activo=false`, cuadrilla `eliminado_en IS NOT NULL`, incidente `RESUELTO` e incidente `NO_ABORDABLE` | `POST /api/misiones/{id}/apoyo` con `Authorization: Bearer <TOKEN_DEL1>` y detalle válido (`>=5` chars) | Rechazar los cuatro escenarios con `409 Conflict` sin insertar reporte ni emitir alerta WebSocket | Inicial retornó `201`; Re-Test devolvió `HTTP 409 Conflict` con mensajes específicos en los cuatro escenarios | CORREGIDO | 06/12/2026 01:25 | 06/12/2026 20:38 | fix(misiones,incidentes,openapi): resolver observaciones QA BUG-H44-API-01 a 05 |
| BUG-H44-API-04 | Separación entre cierre de misión con `requiere_apoyo_adicional:true` (`REPORTE_CUADRILLA`) e indicador Kanban HU-44 | Funcional / Tiempo Real | Integración | Media | Misión `EN_CURSO` cerrada vía `/cerrar` con `requiere_apoyo_adicional:true` y cliente Socket.io en sala `encargado` | `POST /api/misiones/{id}/cerrar` con `{"resumen_faenas":"...","estado_terreno":"REQUIERE_SEGUIMIENTO","horas_hombre":2,"requiere_apoyo_adicional":true}` y `GET /api/incidentes` | Persistir `requiereApoyoAdicional:true` en `REPORTE_CUADRILLA` sin encender badge HU-44 (`apoyoSolicitado:false`) ni emitir `mision:apoyo_solicitado` | Inicial encendió badge con `detalle:null`; Re-Test cerró `201`, Kanban mantuvo `apoyoSolicitado:false` y no emitió `mision:apoyo_solicitado` | CORREGIDO | 06/12/2026 01:25 | 06/12/2026 20:38 | fix(misiones,incidentes,openapi): resolver observaciones QA BUG-H44-API-01 a 05 |
| BUG-H44-API-05 | Contrato OpenAPI `SolicitarApoyoMisionInput` con restricciones de longitud y normalización de `resumen_tecnico: ""` y `observaciones` | Contrato OpenAPI / Validación | Integración | Media | Servidor activo en `:3001` y misión `EN_CURSO` del delegado | `GET /openapi.json` y `POST /api/misiones/{id}/apoyo` con `resumen_tecnico: ""` + `observaciones: "   "`, y luego `resumen_tecnico: "abc"` | OpenAPI con `minLength:5`/`maxLength:1000` y `409` completo; `""` usa fallback automático (`201`, `observaciones:null`) y `"abc"` falla `400` | Inicial falló `400` con `""`; Re-Test verificó OpenAPI completo, `201` con fallback/`observaciones=null` en BD y `400` para `"abc"` | CORREGIDO | 06/12/2026 01:25 | 06/12/2026 20:38 | fix(misiones,incidentes,openapi): resolver observaciones QA BUG-H44-API-01 a 05 |
| CP-H44-API-01 | Verificación de esquema PostgreSQL y migraciones `089`, `090` y `091` tras sincronización con `develop` | Base de Datos / Migraciones | Integración | Alta | Contenedor PostgreSQL activo con `npm run db:migrate` ejecutado | `\d reporte_terreno`, `\d notificaciones_mision` y pruebas Vitest de migraciones `089`, `090` y `091` | Columnas `detalle_apoyo_requerido` (`text`) y `requiere_cuadrilla_adicional` (`boolean default false`) en `reporte_terreno`, `reportes:crear` asignado y `cuadrilla_id` en `notificaciones_mision` | Migraciones `089`, `090` y `091` aplicadas con código `0` y `2` tests por migración (`6/6`) aprobados en Vitest | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | merge(api): integrar origin/develop y renumerar migraciones H44 (089-091) |
| CP-H44-API-02 | Rechazo `401 Unauthorized` al invocar solicitud de apoyo sin cabecera `Authorization` | Seguridad / Autenticación | Integración | Alta | Misión existente en entorno vivo | `POST /api/misiones/{id}/apoyo` sin cabecera `Authorization` | Responder `401` exigiendo `Authorization: Bearer <token>` | Respondió `HTTP 401` con `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}` | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-03 | Rechazo `401 Unauthorized` con token JWT inválido o usuario dado de baja (`activo=false`) | Seguridad / Autenticación | Integración | Alta | Usuario con `activo=false` y token corrupto | `POST /api/misiones/{id}/apoyo` con `Authorization: Bearer invalid.token` o token de usuario inactivo | Responder `401 Unauthorized` indicando sesión inválida o usuario inactivo | Token inválido respondió `401` (`Token de sesión inválido o expirado.`); usuario inactivo respondió `401` (`El usuario especificado se encuentra inactivo en la institución.`) | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-04 | Control RBAC `403 Forbidden` para roles `Call Center` y `Encargado` sin permiso `reportes:crear` | Seguridad / RBAC | Integración | Crítica | Usuarios autenticados `callcenter@valdivia.cl` y `encargado@valdivia.cl` | `POST /api/misiones/{id}/apoyo` con Bearer token de `Call Center` o `Encargado` y JSON válido | Denegar acceso con `403 Forbidden` exigiendo permiso `reportes:crear` | Ambos roles recibieron `HTTP 403` con `{"message":"No cuenta con el permiso requerido: reportes:crear"}` | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | feat(db): agregar migracion 085 con detalle_apoyo_requerido y permiso reportes:crear (HU-44) |
| CP-H44-API-05 | Control `403 Forbidden` ante intento de Delegado ajeno a la cuadrilla asignada | Seguridad / Autorización | Integración | Crítica | Misión asignada a `Cuadrilla 1` y token de `Delegado 2` | `POST /api/misiones/{MIS_1}/apoyo` con `Authorization: Bearer <TOKEN_DEL2>` y payload válido | Responder `403 Forbidden` bloqueando mutación cruzada entre cuadrillas | Respondió `HTTP 403` con `{"message":"No tiene autorización para registrar solicitudes de apoyo sobre una misión asignada a otra unidad operativa."}` | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-06 | Validación `400 Bad Request` cuando `requiere_apoyo_adicional=true` y falta `detalle_apoyo_requerido` | Validación / Negativo | Integración | Crítica | Misión `MIS_1` en `EN_CURSO` y token de su delegado | `POST /api/misiones/{MIS_1}/apoyo` con `{"requiere_apoyo_adicional":true}` | Responder `400` indicando obligatoriedad de `detalle_apoyo_requerido` (`>= 5` caracteres) | Respondió `HTTP 400` con `errors[0].campo: "detalleApoyoRequerido"` y mensaje mínimo 5 caracteres | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-07 | Validación `400 Bad Request` cuando `detalle_apoyo_requerido` tiene `< 5` caracteres o solo espacios | Validación / Valores Límite | Integración | Alta | Misión `MIS_1` en `EN_CURSO` y token de su delegado | `POST /api/misiones/{MIS_1}/apoyo` con `detalle_apoyo_requerido: "agua"` y `"     "` | Rechazar ambos payloads con `400 Bad Request` tras `trim()` | Retornó `HTTP 400` validando mínimo de 5 caracteres en `detalleApoyoRequerido` | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-08 | Validación `400 Bad Request` por `detalle_apoyo_requerido > 1000` chars, UUID inválido y JSON malformado | Validación / Negativo | Integración | Media | Token de delegado autenticado | `detalle_apoyo_requerido` de 1001 caracteres; parámetro `{id}=no-es-uuid`; body texto `{json roto` | Responder `400 Bad Request` específico para cada error sintáctico o de longitud | Longitud `1001`, UUID inválido y JSON malformado respondieron `HTTP 400` con mensajes descriptivos | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-09 | Rechazo `409 Conflict` para misiones de `VERIFICACION` o sin cuadrilla operativa asignada | Regla de Negocio ICS | Integración | Alta | Misión tipo `VERIFICACION` en curso y token válido autorizado | `POST /api/misiones/{MIS_VERIF}/apoyo` con JSON válido | Responder `409 Conflict` restringiendo el endpoint a misiones con cuadrilla operativa | Respondió `HTTP 409` con mensaje de restricción a misiones con cuadrilla operativa asignada | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-10 | Rechazo `409 Conflict` si la misión está en `DESPACHADA` y `404 Not Found` si no existe | Regla de Negocio ICS | Integración | Alta | Misión `MIS_DESP` en estado `DESPACHADA` y UUID inexistente `00000000-0000-4000-8000-000000009999` | `POST /api/misiones/{id}/apoyo` con payload válido sobre `MIS_DESP` y sobre UUID inexistente | Responder `409` indicando estado actual `'DESPACHADA'` y `404` cuando no existe la misión | `MIS_DESP` retornó `HTTP 409` (`estado actual: 'DESPACHADA'`) y UUID inexistente retornó `HTTP 404` | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-11 | Registro exitoso (`201 Created`) de primera solicitud de apoyo y persistencia en `reporte_terreno` y `mision_hito` | Funcional / Camino Feliz | Integración | Crítica | Misión `EN_CURSO` sin reportes previos asignada al delegado autenticado | `POST /api/misiones/{id}/apoyo` con `{"requiere_apoyo_adicional":true,"requiere_cuadrilla_adicional":true,"detalle_apoyo_requerido":"Se solicita motoniveladora y cuadrilla adicional de despeje"}` | Responder `201`, persistir `tipo_reporte='SOLICITUD_APOYO'`, `requiere_apoyo_adicional=true`, `detalle_apoyo_requerido`, crear hito `APOYO_SOLICITADO` y retornar `alertaEmitida:true` | Retornó `HTTP 201` con `reporteId`, hito `APOYO_SOLICITADO`, `alertaEmitida:true` y registro verificado en PostgreSQL | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-12 | Emisión prioritaria en tiempo real `mision:apoyo_solicitado` hacia sala `encargado` y aislamiento de salas | Tiempo Real / WebSocket | Integración | Crítica | Sockets Socket.io v4 autenticados conectados en salas `encargado`, `cuadrilla:{id}` y `call-center` | Disparo de `POST /api/misiones/{MIS_1}/apoyo` con `requiere_apoyo_adicional:true` | Entregar evento `mision:apoyo_solicitado` (`prioridadAlerta:"ALTA"`) al cliente en sala `encargado` sin enviarlo a `cuadrilla:{id}` ni `call-center` | Cliente `encargado` recibió `mision:apoyo_solicitado` y `incidente:actualizado`; `delegado1` y `callcenter` recibieron cero eventos `mision:apoyo_solicitado` | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-13 | Exposición de `apoyoSolicitado`, `requiereCuadrillaAdicional` y `detalleApoyoRequerido` en Kanban, Detalle de Incidente y Detalle de Misión | Funcional / Lectura | Integración | Crítica | Solicitud de apoyo activa sobre incidente `INC-QA-H44-RT1` y misión `MIS-QA-RT-1` | `GET /api/incidentes`, `GET /api/incidentes/{id}` y `GET /api/misiones/{id}` con `Authorization: Bearer <TOKEN_ENCARGADO>` | Reflejar `apoyoSolicitado:true`, `requiereCuadrillaAdicional` y `detalleApoyoRequerido` en Kanban/Detalle e incluir `SOLICITUD_APOYO` en `reportesTerreno` | Todos los campos coincidieron exactamente en `GET /api/incidentes` y `GET /api/incidentes/{id}` (`200 OK`) | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | feat(incidentes): exponer apoyoSolicitado y detalleApoyoRequerido en Kanban y detalle (HU-44) |
| CP-H44-API-14 | Despacho de segunda cuadrilla con recursos extra tras solicitud de apoyo apaga indicador pendiente en Kanban | Funcional / E2E API | Integración | Alta | Incidente con `apoyoSolicitado:true` y segunda cuadrilla + recurso adicional disponibles | `POST /api/misiones` asignando cuadrilla `C2` con `recursosAdicionales` al mismo incidente seguido de `GET /api/incidentes` | Despacho `201` con `recursosAdicionalesAsignados` y actualización en Kanban a `apoyoSolicitado:false`, `requiereCuadrillaAdicional:false`, `detalleApoyoRequerido:null` | Respondió `201` con `notificacion` a `CUADRILLA` y `recursosAdicionalesAsignados`; Kanban actualizó `apoyoSolicitado=false`, `detalle=null` | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | feat(misiones,incidentes): soportar cuadrilla adicional, despacho multi-cuadrilla y recursos extra (HU-44) |
| CP-H44-API-15 | Rechazo justificado de segunda cuadrilla despachada reactiva `apoyoSolicitado:true` para reasignación | Funcional / Regresión | Integración | Alta | Segunda misión de apoyo `C2` recién despachada (`MIS-2026-9104`) | `POST /api/misiones/{misionC2}/rechazar` con `justificacion_rechazo` seguido de `GET /api/incidentes` | Liberar/actualizar misión (`200 OK`) y reactivar `apoyoSolicitado:true` con el `detalleApoyoRequerido` previo en Kanban | Rechazo respondió `200 OK` y Kanban reactivó `apoyoSolicitado=true` con el detalle original | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | feat(misiones,incidentes): soportar cuadrilla adicional, despacho multi-cuadrilla y recursos extra (HU-44) |
| CP-H44-API-16 | Solicitud de apoyo en misión de `PREVENCION` con cuadrilla asignada y sin incidente previo (`incidente_id=null`) | Regla de Negocio ICS | Integración | Alta | Misión `MIS-QA-RT-8` tipo `PREVENCION` en `EN_CURSO` sin `incidente_id` | `POST /api/misiones/{MIS_PREV}/apoyo` con detalle válido y token del delegado | Registrar reporte e hito `APOYO_SOLICITADO` (`201 Created`) con `incidenteId:null` sin forzar relación a incidente | Retornó `HTTP 201` con `incidenteId:null`, `hito.hito:"APOYO_SOLICITADO"` y `alertaEmitida:true` | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-17 | Registro sin requerimiento de apoyo (`requiere_apoyo_adicional=false`) | Funcional / Frontera | Integración | Media | Misión `EN_CURSO` asignada al delegado | `POST /api/misiones/{id}/apoyo` con `{"requiere_apoyo_adicional":false}` | Responder `201 Created` sin crear hito (`hito:null`), `alertaEmitida:false` y sin emitir `mision:apoyo_solicitado` | Retornó `HTTP 201` con `alertaEmitida:false`, `hito:null`, cero eventos `mision:apoyo_solicitado` y emitida actualización de incidente en `false` | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-18 | Explicitación de `apoyoSolicitado:false` en misiones de `VERIFICACION` sin cuadrilla asignada | Regresión Kanban | Integración | Media | Incidente en verificación por patrulla con trazabilidad activa | Pruebas `incidente-kanban.service.test.ts` y consulta Kanban | Mantener `apoyoSolicitado:false` y `detalleApoyoRequerido:null` cuando no hay cuadrilla operativa asignada | Validado en pruebas unitarias de Kanban (`15/15`) sin regresiones | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | fix(incidentes,misiones): filtrar trazabilidad activa en Kanban y explicitar apoyoSolicitado false en verificacion (HU-44) |
| CP-H44-API-19 | Generación de endpoint y esquemas de apoyo en `GET /openapi.json` y prueba automatizada OpenAPI | Contrato OpenAPI | Integración / Unitaria | Media | Servidor activo en `:3001` y test `src/app/openapi.json/__tests__/route.test.ts` | `GET /openapi.json` y `npx vitest run src/app/openapi.json/__tests__/route.test.ts` | Exponer `/api/misiones/{id}/apoyo`, restricciones en `SolicitarApoyoMisionInput`, respuestas `403`/`409` completas y aprobar test OpenAPI | `route.test.ts` aprobó (`1/1`) y `/openapi.json` en vivo expone restricciones `minLength:5`/`maxLength:1000` y `403`/`409` actualizados | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | fix(misiones,incidentes,openapi): resolver observaciones QA BUG-H44-API-01 a 05 |
| CP-H44-API-20 | Ejecución completa de suite Vitest, análisis de tipos TypeScript y ESLint | Regresión / Calidad | Unitaria / Estática | Alta | Dependencias instaladas y caché `.next` regenerada | `npm test`, `npx vitest run -t "HU-44"`, `npx vitest run -t "BUG-H44"`, `npx next typegen && npx tsc --noEmit`, `npm run lint` | `100%` de tests aprobados sin regresiones, `0` errores TypeScript y `0` errores ESLint | `159/159` archivos (`1544/1544` tests) aprobados; `HU-44` (`33/33`) y `BUG-H44` (`5/5`) aprobados; `tsc` `0` errores; `lint` `0` errores (`1` warning previo) | APROBADO | 06/12/2026 01:25 | 06/12/2026 20:38 | fix(misiones,incidentes,openapi): resolver observaciones QA BUG-H44-API-01 a 05 |

---

## 4. Bloque TSV para Planilla de Seguimiento QA

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H44-API-01	Colisión de versión de reporte al registrar múltiples solicitudes de apoyo secuenciales o concurrentes en misma misión	Funcional / Concurrencia	Integración	Crítica	Misión MIS-QA-RT-1 en EN_CURSO con una SOLICITUD_APOYO previa (version_reporte=1) y misión MIS-QA-RT-7 para concurrencia	POST /api/misiones/{id}/apoyo secuencial (2ª solicitud) y Promise.all de 2 peticiones simultáneas con Authorization: Bearer <TOKEN_DEL1>	Calcular version_reporte incremental bajo bloqueo forUpdate("mision") y responder 201 Created sin colisión 23505	Inicial HTTP 500; Re-Test devolvió HTTP 201 en 2ª solicitud (version_reporte=2), 201 en cierre (v3) y 201/201 en concurrencia (v1/v2)	CORREGIDO	06/12/2026 01:25	06/12/2026 20:38	fix(misiones,incidentes,openapi): resolver observaciones QA BUG-H44-API-01 a 05
BUG-H44-API-02	Apagado de badge apoyoSolicitado en Kanban, Detalle y WS tras cierre sin apoyo, reporte negativo o incidente terminal	Funcional / Regresión	Integración	Alta	Incidente con SOLICITUD_APOYO previa tras envío con requiere_apoyo_adicional:false, cierre CONTROLADO o incidente RESUELTO/NO_ABORDABLE	POST /apoyo (requiere_apoyo_adicional:false), POST /cerrar (requiere_apoyo_adicional:false), GET /api/incidentes y GET /api/incidentes/{id}	apoyoSolicitado: false, requiereCuadrillaAdicional: false, detalleApoyoRequerido: null y emisión WS incidente:actualizado en false	Inicial quedó true; Re-Test retornó apoyoSolicitado: false y detalle: null en los tres escenarios y WS incidente:actualizado en false	CORREGIDO	06/12/2026 01:25	06/12/2026 20:38	fix(misiones,incidentes,openapi): resolver observaciones QA BUG-H44-API-01 a 05
BUG-H44-API-03	Bloqueo 409 Conflict de solicitud de apoyo sobre cuadrilla dada de baja lógica o incidente en estado terminal	Seguridad / Funcional	Integración	Alta	Misiones EN_CURSO con cuadrilla activo=false, cuadrilla eliminado_en IS NOT NULL, incidente RESUELTO e incidente NO_ABORDABLE	POST /api/misiones/{id}/apoyo con Authorization: Bearer <TOKEN_DEL1> y detalle válido (>=5 chars)	Rechazar los cuatro escenarios con 409 Conflict sin insertar reporte ni emitir alerta WebSocket	Inicial retornó 201; Re-Test devolvió HTTP 409 Conflict con mensajes específicos en los cuatro escenarios	CORREGIDO	06/12/2026 01:25	06/12/2026 20:38	fix(misiones,incidentes,openapi): resolver observaciones QA BUG-H44-API-01 a 05
BUG-H44-API-04	Separación entre cierre de misión con requiere_apoyo_adicional:true (REPORTE_CUADRILLA) e indicador Kanban HU-44	Funcional / Tiempo Real	Integración	Media	Misión EN_CURSO cerrada vía /cerrar con requiere_apoyo_adicional:true y cliente Socket.io en sala encargado	POST /api/misiones/{id}/cerrar con {"resumen_faenas":"...","estado_terreno":"REQUIERE_SEGUIMIENTO","horas_hombre":2,"requiere_apoyo_adicional":true} y GET /api/incidentes	Persistir requiereApoyoAdicional:true en REPORTE_CUADRILLA sin encender badge HU-44 (apoyoSolicitado:false) ni emitir mision:apoyo_solicitado	Inicial encendió badge con detalle:null; Re-Test cerró 201, Kanban mantuvo apoyoSolicitado:false y no emitió mision:apoyo_solicitado	CORREGIDO	06/12/2026 01:25	06/12/2026 20:38	fix(misiones,incidentes,openapi): resolver observaciones QA BUG-H44-API-01 a 05
BUG-H44-API-05	Contrato OpenAPI SolicitarApoyoMisionInput con restricciones de longitud y normalización de resumen_tecnico: "" y observaciones	Contrato OpenAPI / Validación	Integración	Media	Servidor activo en :3001 y misión EN_CURSO del delegado	GET /openapi.json y POST /api/misiones/{id}/apoyo con resumen_tecnico: "" + observaciones: "   ", y luego resumen_tecnico: "abc"	OpenAPI con minLength:5/maxLength:1000 y 409 completo; "" usa fallback automático (201, observaciones:null) y "abc" falla 400	Inicial falló 400 con ""; Re-Test verificó OpenAPI completo, 201 con fallback/observaciones=null en BD y 400 para "abc"	CORREGIDO	06/12/2026 01:25	06/12/2026 20:38	fix(misiones,incidentes,openapi): resolver observaciones QA BUG-H44-API-01 a 05
CP-H44-API-01	Verificación de esquema PostgreSQL y migraciones 089, 090 y 091 tras sincronización con develop	Base de Datos / Migraciones	Integración	Alta	Contenedor PostgreSQL activo con npm run db:migrate ejecutado	\d reporte_terreno, \d notificaciones_mision y pruebas Vitest de migraciones 089, 090 y 091	Columnas detalle_apoyo_requerido (text) y requiere_cuadrilla_adicional (boolean default false) en reporte_terreno, reportes:crear asignado y cuadrilla_id en notificaciones_mision	Migraciones 089, 090 y 091 aplicadas con código 0 y 2 tests por migración (6/6) aprobados en Vitest	APROBADO	06/12/2026 01:25	06/12/2026 20:38	merge(api): integrar origin/develop y renumerar migraciones H44 (089-091)
CP-H44-API-02	Rechazo 401 Unauthorized al invocar solicitud de apoyo sin cabecera Authorization	Seguridad / Autenticación	Integración	Alta	Misión existente en entorno vivo	POST /api/misiones/{id}/apoyo sin cabecera Authorization	Responder 401 exigiendo Authorization: Bearer <token>	Respondió HTTP 401 con {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}	APROBADO	06/12/2026 01:25	06/12/2026 20:38	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-03	Rechazo 401 Unauthorized con token JWT inválido o usuario dado de baja (activo=false)	Seguridad / Autenticación	Integración	Alta	Usuario con activo=false y token corrupto	POST /api/misiones/{id}/apoyo con Authorization: Bearer invalid.token o token de usuario inactivo	Responder 401 Unauthorized indicando sesión inválida o usuario inactivo	Token inválido respondió 401 (Token de sesión inválido o expirado.); usuario inactivo respondió 401 (El usuario especificado se encuentra inactivo en la institución.)	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-04	Control RBAC 403 Forbidden para roles Call Center y Encargado sin permiso reportes:crear	Seguridad / RBAC	Integración	Crítica	Usuarios autenticados callcenter@valdivia.cl y encargado@valdivia.cl	POST /api/misiones/{id}/apoyo con Bearer token de Call Center o Encargado y JSON válido	Denegar acceso con 403 Forbidden exigiendo permiso reportes:crear	Ambos roles recibieron HTTP 403 con {"message":"No cuenta con el permiso requerido: reportes:crear"}	APROBADO	06/12/2026 01:25	06/12/2026 20:38	feat(db): agregar migracion 085 con detalle_apoyo_requerido y permiso reportes:crear (HU-44)
CP-H44-API-05	Control 403 Forbidden ante intento de Delegado ajeno a la cuadrilla asignada	Seguridad / Autorización	Integración	Crítica	Misión asignada a Cuadrilla 1 y token de Delegado 2	POST /api/misiones/{MIS_1}/apoyo con Authorization: Bearer <TOKEN_DEL2> y payload válido	Responder 403 Forbidden bloqueando mutación cruzada entre cuadrillas	Respondió HTTP 403 con {"message":"No tiene autorización para registrar solicitudes de apoyo sobre una misión asignada a otra unidad operativa."}	APROBADO	06/12/2026 01:25	06/12/2026 20:38	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-06	Validación 400 Bad Request cuando requiere_apoyo_adicional=true y falta detalle_apoyo_requerido	Validación / Negativo	Integración	Crítica	Misión MIS_1 en EN_CURSO y token de su delegado	POST /api/misiones/{MIS_1}/apoyo con {"requiere_apoyo_adicional":true}	Responder 400 indicando obligatoriedad de detalle_apoyo_requerido (>= 5 caracteres)	Respondió HTTP 400 con errors[0].campo: "detalleApoyoRequerido" y mensaje mínimo 5 caracteres	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-07	Validación 400 Bad Request cuando detalle_apoyo_requerido tiene < 5 caracteres o solo espacios	Validación / Valores Límite	Integración	Alta	Misión MIS_1 en EN_CURSO y token de su delegado	POST /api/misiones/{MIS_1}/apoyo con detalle_apoyo_requerido: "agua" y "     "	Rechazar ambos payloads con 400 Bad Request tras trim()	Retornó HTTP 400 validando mínimo de 5 caracteres en detalleApoyoRequerido	APROBADO	06/12/2026 01:25	06/12/2026 20:38	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-08	Validación 400 Bad Request por detalle_apoyo_requerido > 1000 chars, UUID inválido y JSON malformado	Validación / Negativo	Integración	Media	Token de delegado autenticado	detalle_apoyo_requerido de 1001 caracteres; parámetro {id}=no-es-uuid; body texto {json roto	Responder 400 Bad Request específico para cada error sintáctico o de longitud	Longitud 1001, UUID inválido y JSON malformado respondieron HTTP 400 con mensajes descriptivos	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-09	Rechazo 409 Conflict para misiones de VERIFICACION o sin cuadrilla operativa asignada	Regla de Negocio ICS	Integración	Alta	Misión tipo VERIFICACION en curso y token válido autorizado	POST /api/misiones/{MIS_VERIF}/apoyo con JSON válido	Responder 409 Conflict restringiendo el endpoint a misiones con cuadrilla operativa	Respondió HTTP 409 con mensaje de restricción a misiones con cuadrilla operativa asignada	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-10	Rechazo 409 Conflict si la misión está en DESPACHADA y 404 Not Found si no existe	Regla de Negocio ICS	Integración	Alta	Misión MIS_DESP en estado DESPACHADA y UUID inexistente 00000000-0000-4000-8000-000000009999	POST /api/misiones/{id}/apoyo con payload válido sobre MIS_DESP y sobre UUID inexistente	Responder 409 indicando estado actual 'DESPACHADA' y 404 cuando no existe la misión	MIS_DESP retornó HTTP 409 (estado actual: 'DESPACHADA') y UUID inexistente retornó HTTP 404	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-11	Registro exitoso (201 Created) de primera solicitud de apoyo y persistencia en reporte_terreno y mision_hito	Funcional / Camino Feliz	Integración	Crítica	Misión EN_CURSO sin reportes previos asignada al delegado autenticado	POST /api/misiones/{id}/apoyo con {"requiere_apoyo_adicional":true,"requiere_cuadrilla_adicional":true,"detalle_apoyo_requerido":"Se solicita motoniveladora y cuadrilla adicional de despeje"}	Responder 201, persistir tipo_reporte='SOLICITUD_APOYO', requiere_apoyo_adicional=true, detalle_apoyo_requerido, crear hito APOYO_SOLICITADO y retornar alertaEmitida:true	Retornó HTTP 201 con reporteId, hito APOYO_SOLICITADO, alertaEmitida:true y registro verificado en PostgreSQL	APROBADO	06/12/2026 01:25	06/12/2026 20:38	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-12	Emisión prioritaria en tiempo real mision:apoyo_solicitado hacia sala encargado y aislamiento de salas	Tiempo Real / WebSocket	Integración	Crítica	Sockets Socket.io v4 autenticados conectados en salas encargado, cuadrilla:{id} y call-center	Disparo de POST /api/misiones/{MIS_1}/apoyo con requiere_apoyo_adicional:true	Entregar evento mision:apoyo_solicitado (prioridadAlerta:"ALTA") al cliente en sala encargado sin enviarlo a cuadrilla:{id} ni call-center	Cliente encargado recibió mision:apoyo_solicitado y incidente:actualizado; delegado1 y callcenter recibieron cero eventos mision:apoyo_solicitado	APROBADO	06/12/2026 01:25	06/12/2026 20:38	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-13	Exposición de apoyoSolicitado, requiereCuadrillaAdicional y detalleApoyoRequerido en Kanban, Detalle de Incidente y Detalle de Misión	Funcional / Lectura	Integración	Crítica	Solicitud de apoyo activa sobre incidente INC-QA-H44-RT1 y misión MIS-QA-RT-1	GET /api/incidentes, GET /api/incidentes/{id} y GET /api/misiones/{id} con Authorization: Bearer <TOKEN_ENCARGADO>	Reflejar apoyoSolicitado:true, requiereCuadrillaAdicional y detalleApoyoRequerido en Kanban/Detalle e incluir SOLICITUD_APOYO en reportesTerreno	Todos los campos coincidieron exactamente en GET /api/incidentes y GET /api/incidentes/{id} (200 OK)	APROBADO	06/12/2026 01:25	06/12/2026 20:38	feat(incidentes): exponer apoyoSolicitado y detalleApoyoRequerido en Kanban y detalle (HU-44)
CP-H44-API-14	Despacho de segunda cuadrilla con recursos extra tras solicitud de apoyo apaga indicador pendiente en Kanban	Funcional / E2E API	Integración	Alta	Incidente con apoyoSolicitado:true y segunda cuadrilla + recurso adicional disponibles	POST /api/misiones asignando cuadrilla C2 con recursosAdicionales al mismo incidente seguido de GET /api/incidentes	Despacho 201 con recursosAdicionalesAsignados y actualización en Kanban a apoyoSolicitado:false, requiereCuadrillaAdicional:false, detalleApoyoRequerido:null	Respondió 201 con notificacion a CUADRILLA y recursosAdicionalesAsignados; Kanban actualizó apoyoSolicitado=false, detalle=null	APROBADO	06/12/2026 01:25	06/12/2026 20:38	feat(misiones,incidentes): soportar cuadrilla adicional, despacho multi-cuadrilla y recursos extra (HU-44)
CP-H44-API-15	Rechazo justificado de segunda cuadrilla despachada reactiva apoyoSolicitado:true para reasignación	Funcional / Regresión	Integración	Alta	Segunda misión de apoyo C2 recién despachada (MIS-2026-9104)	POST /api/misiones/{misionC2}/rechazar con justificacion_rechazo seguido de GET /api/incidentes	Liberar/actualizar misión (200 OK) y reactivar apoyoSolicitado:true con el detalleApoyoRequerido previo en Kanban	Rechazo respondió 200 OK y Kanban reactivó apoyoSolicitado=true con el detalle original	APROBADO	06/12/2026 01:25	06/12/2026 20:38	feat(misiones,incidentes): soportar cuadrilla adicional, despacho multi-cuadrilla y recursos extra (HU-44)
CP-H44-API-16	Solicitud de apoyo en misión de PREVENCION con cuadrilla asignada y sin incidente previo (incidente_id=null)	Regla de Negocio ICS	Integración	Alta	Misión MIS-QA-RT-8 tipo PREVENCION en EN_CURSO sin incidente_id	POST /api/misiones/{MIS_PREV}/apoyo con detalle válido y token del delegado	Registrar reporte e hito APOYO_SOLICITADO (201 Created) con incidenteId:null sin forzar relación a incidente	Retornó HTTP 201 con incidenteId:null, hito.hito:"APOYO_SOLICITADO" y alertaEmitida:true	APROBADO	06/12/2026 01:25	06/12/2026 20:38	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-17	Registro sin requerimiento de apoyo (requiere_apoyo_adicional=false)	Funcional / Frontera	Integración	Media	Misión EN_CURSO asignada al delegado	POST /api/misiones/{id}/apoyo con {"requiere_apoyo_adicional":false}	Responder 201 Created sin crear hito (hito:null), alertaEmitida:false y sin emitir mision:apoyo_solicitado	Retornó HTTP 201 con alertaEmitida:false, hito:null, cero eventos mision:apoyo_solicitado y emitida actualización de incidente en false	APROBADO	06/12/2026 01:25	06/12/2026 20:38	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-18	Explicitación de apoyoSolicitado:false en misiones de VERIFICACION sin cuadrilla asignada	Regresión Kanban	Integración	Media	Incidente en verificación por patrulla con trazabilidad activa	Pruebas incidente-kanban.service.test.ts y consulta Kanban	Mantener apoyoSolicitado:false y detalleApoyoRequerido:null cuando no hay cuadrilla operativa asignada	Validado en pruebas unitarias de Kanban (15/15) sin regresiones	APROBADO	06/12/2026 01:25	06/12/2026 20:38	fix(incidentes,misiones): filtrar trazabilidad activa en Kanban y explicitar apoyoSolicitado false en verificacion (HU-44)
CP-H44-API-19	Generación de endpoint y esquemas de apoyo en GET /openapi.json y prueba automatizada OpenAPI	Contrato OpenAPI	Integración / Unitaria	Media	Servidor activo en :3001 y test src/app/openapi.json/__tests__/route.test.ts	GET /openapi.json y npx vitest run src/app/openapi.json/__tests__/route.test.ts	Exponer /api/misiones/{id}/apoyo, restricciones en SolicitarApoyoMisionInput, respuestas 403/409 completas y aprobar test OpenAPI	route.test.ts aprobó (1/1) y /openapi.json en vivo expone restricciones minLength:5/maxLength:1000 y 403/409 actualizados	APROBADO	06/12/2026 01:25	06/12/2026 20:38	fix(misiones,incidentes,openapi): resolver observaciones QA BUG-H44-API-01 a 05
CP-H44-API-20	Ejecución completa de suite Vitest, análisis de tipos TypeScript y ESLint	Regresión / Calidad	Unitaria / Estática	Alta	Dependencias instaladas y caché .next regenerada	npm test, npx vitest run -t "HU-44", npx vitest run -t "BUG-H44", npx next typegen && npx tsc --noEmit, npm run lint	100% de tests aprobados sin regresiones, 0 errores TypeScript y 0 errores ESLint	159/159 archivos (1544/1544 tests) aprobados; HU-44 (33/33) y BUG-H44 (5/5) aprobados; tsc 0 errores; lint 0 errores (1 warning previo)	APROBADO	06/12/2026 01:25	06/12/2026 20:38	fix(misiones,incidentes,openapi): resolver observaciones QA BUG-H44-API-01 a 05
```

---

## 5. Guía de Ejecución Replicable Paso a Paso

### 5.1 Suite Automatizada Vitest y Verificación Estática (Re-Test)

1. **Suite completa del repositorio:**

```bash
npm test
```

Resultado observado en Re-Test: `Test Files 159 passed (159)`, `Tests 1544 passed (1544)`, `Duration 11.08s`.

2. **Filtros específicos HU-44 y regresiones BUG-H44:**

```bash
npx vitest run -t "HU-44"
npx vitest run -t "BUG-H44"
```

Resultados observados en Re-Test:
* `-t "HU-44"`: `Test Files 9 passed | 150 skipped (159)`, `Tests 33 passed | 1511 skipped (1544)`, `Duration 7.80s`.
* `-t "BUG-H44"`: `Test Files 4 passed | 155 skipped (159)`, `Tests 5 passed | 1539 skipped (1544)`.

3. **Suites unitarias directas de HU-44, OpenAPI, Kanban, Misiones y Notificaciones:**

```bash
npx vitest run \
  src/modules/misiones/__tests__/mision-apoyo.schema.test.ts \
  src/modules/misiones/__tests__/mision-apoyo.service.test.ts \
  src/modules/misiones/__tests__/mision-apoyo.repository.test.ts \
  src/app/api/misiones/\[id\]/apoyo/__tests__/route.test.ts \
  src/lib/db/migrations/__tests__/089_reporte_terreno_detalle_apoyo.test.ts \
  src/lib/db/migrations/__tests__/090_reporte_terreno_requiere_cuadrilla_adicional.test.ts \
  src/lib/db/migrations/__tests__/091_notificaciones_mision_cuadrillas.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.service.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.repository.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts
```

Resultado observado en Re-Test: `Test Files 11 passed (11)`, `Tests 55 passed (55)`, `Duration 2.86s`.

```bash
npx vitest run \
  src/modules/misiones/__tests__/mision-asignar-cuadrilla.service.test.ts \
  src/modules/misiones/__tests__/mision-asignar-cuadrilla.repository.test.ts \
  src/modules/misiones/__tests__/notificacion-mision.service.test.ts \
  src/modules/misiones/__tests__/notificacion-mision.repository.test.ts \
  src/modules/misiones/__tests__/mision-cerrar.service.test.ts \
  src/modules/misiones/__tests__/mision.schema.test.ts
```

Resultado observado en Re-Test: `Test Files 6 passed (6)`, `Tests 48 passed (48)`, `Duration 2.83s`.

4. **Verificación de migraciones, tipos TypeScript y ESLint:**

```bash
npm run db:migrate && npx next typegen && npx tsc --noEmit && npm run lint
```

Resultado observado en Re-Test: migraciones `089_reporte_terreno_detalle_apoyo`, `090_reporte_terreno_requiere_cuadrilla_adicional` y `091_notificaciones_mision_cuadrillas` aplicadas en PostgreSQL; `tsc --noEmit` finalizó con código `0` (`0` errores); `npm run lint` finalizó con código `0` (`1` advertencia previa fuera de HU-44 en `src/app/api/misiones/[id]/llegada/__tests__/route.test.ts`).

---

### 5.2 Pruebas Funcionales, Concurrencia y Contrato vía cURL (`http://localhost:3001`)

1. **Autenticación previa (obtención de JWT por rol):**

```bash
curl -sS -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}'
```

2. **CP-H44-API-02, CP-H44-API-04 y CP-H44-API-05 — Autenticación (`401`), RBAC (`403`) y Unidad Ajena (`403`) en Re-Test:**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/99999944-4000-4000-8000-000000000021/apoyo" \
  -H "Content-Type: application/json" \
  -d '{"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"Se solicita motoniveladora adicional"}'
```

Respuesta real obtenida:

```json
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```
`HTTP_STATUS:401`

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/99999944-4000-4000-8000-000000000021/apoyo" \
  -H "Authorization: Bearer <TOKEN_CALLCENTER>" \
  -H "Content-Type: application/json" \
  -d '{"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"Se solicita motoniveladora adicional"}'
```

Respuesta real obtenida:

```json
{"message":"No cuenta con el permiso requerido: reportes:crear"}
```
`HTTP_STATUS:403`

3. **BUG-H44-API-05 + CP-H44-API-11 — Primera solicitud enviando `resumen_tecnico: ""` y `observaciones: "   "` (`201 Created`):**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/99999944-4000-4000-8000-000000000021/apoyo" \
  -H "Authorization: Bearer <TOKEN_DEL1>" \
  -H "Content-Type: application/json" \
  -d '{"requiere_apoyo_adicional":true,"requiere_cuadrilla_adicional":true,"detalle_apoyo_requerido":"Se solicita motoniveladora y cuadrilla adicional de despeje","resumen_tecnico":"","observaciones":"   "}'
```

Respuesta real obtenida:

```json
{"message":"Solicitud de apoyo adicional registrada y alertada al Centro de Mando exitosamente.","data":{"reporteId":"21d590f7-e3f8-44f8-a15f-2ef4715e7aee","misionId":"99999944-4000-4000-8000-000000000021","misionCodigo":"MIS-QA-RT-C1","incidenteId":"99999944-4000-4000-8000-000000000001","requiereApoyoAdicional":true,"requiereCuadrillaAdicional":true,"detalleApoyoRequerido":"Se solicita motoniveladora y cuadrilla adicional de despeje","hito":{"id":"f0686f76-4c30-42c9-a253-1e88dd8ced4a","misionId":"99999944-4000-4000-8000-000000000021","hito":"APOYO_SOLICITADO","descripcion":"Se solicita motoniveladora y cuadrilla adicional de despeje","registradoPorId":"99999944-4000-4000-8000-000000000011","latitud":null,"longitud":null,"creadoEn":"2026-12-06T23:38:17.800Z"},"alertaEmitida":true,"creadoEn":"2026-12-06T23:38:17.800Z"}}
```
`HTTP_STATUS:201`

4. **BUG-H44-API-01 — Segunda solicitud sobre la misma misión (`201 Created`, `version_reporte = 2`):**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/99999944-4000-4000-8000-000000000021/apoyo" \
  -H "Authorization: Bearer <TOKEN_DEL1>" \
  -H "Content-Type: application/json" \
  -d '{"requiere_apoyo_adicional":true,"requiere_cuadrilla_adicional":true,"detalle_apoyo_requerido":"Se requiere además camión aljibe y segunda cuadrilla de apoyo"}'
```

Respuesta real obtenida:

```json
{"message":"Solicitud de apoyo adicional registrada y alertada al Centro de Mando exitosamente.","data":{"reporteId":"c0e7e515-505e-4c49-b43b-810d9de5a6b2","misionId":"99999944-4000-4000-8000-000000000021","misionCodigo":"MIS-QA-RT-C1","incidenteId":"99999944-4000-4000-8000-000000000001","requiereApoyoAdicional":true,"requiereCuadrillaAdicional":true,"detalleApoyoRequerido":"Se requiere además camión aljibe y segunda cuadrilla de apoyo","hito":{"id":"782a3b49-8ddf-47fb-ae26-19a070e3a541","misionId":"99999944-4000-4000-8000-000000000021","hito":"APOYO_SOLICITADO","descripcion":"Se requiere además camión aljibe y segunda cuadrilla de apoyo","registradoPorId":"99999944-4000-4000-8000-000000000011","latitud":null,"longitud":null,"creadoEn":"2026-12-06T23:38:17.844Z"},"alertaEmitida":true,"creadoEn":"2026-12-06T23:38:17.844Z"}}
```
`HTTP_STATUS:201`

5. **BUG-H44-API-03 — Rechazo `409 Conflict` sobre cuadrilla desactivada/eliminada e incidente `RESUELTO`:**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/99999944-4000-4000-8000-000000000023/apoyo" \
  -H "Authorization: Bearer <TOKEN_DEL1>" \
  -H "Content-Type: application/json" \
  -d '{"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"Solicitud sobre cuadrilla inactiva"}'
```

Respuesta real obtenida:

```json
{"message":"No es posible solicitar apoyo adicional porque la cuadrilla asignada se encuentra desactivada o dada de baja."}
```
`HTTP_STATUS:409`

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/99999944-4000-4000-8000-000000000024/apoyo" \
  -H "Authorization: Bearer <TOKEN_DEL1>" \
  -H "Content-Type: application/json" \
  -d '{"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"Solicitud sobre incidente ya resuelto"}'
```

Respuesta real obtenida:

```json
{"message":"No es posible solicitar apoyo adicional porque el incidente asociado se encuentra en estado terminal 'RESUELTO'."}
```
`HTTP_STATUS:409`

6. **CP-H44-API-14 y CP-H44-API-15 — Despacho de segunda cuadrilla con recursos extra y reactivación tras rechazo:**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones" \
  -H "Authorization: Bearer <TOKEN_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{"incidenteId":"99999944-4000-4000-8000-000000000001","cuadrillaId":"99999944-4000-4000-8000-000000000032","tipoMision":"ATENCION_CUADRILLA","prioridad":"ALTA","recursosAdicionales":[{"recursoId":"99999944-4000-4000-8000-000000000041","cantidad":2}]}'
```

Tras este despacho (`201`, `MIS-2026-9104`), `GET /api/incidentes?busqueda=INC-QA-H44-C1` retornó `"apoyoSolicitado":false,"requiereCuadrillaAdicional":false,"detalleApoyoRequerido":null`. Luego al ejecutar:

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/<MISION_C2_ID>/rechazar" \
  -H "Authorization: Bearer <TOKEN_DEL2>" \
  -H "Content-Type: application/json" \
  -d '{"justificacion_rechazo":"Cuadrilla sin disponibilidad mecánica en traslado"}'
```

El rechazo respondió `200 OK`, reactivando en Kanban `"apoyoSolicitado":true,"requiereCuadrillaAdicional":true,"detalleApoyoRequerido":"Se requiere además camión aljibe y segunda cuadrilla de apoyo"`.

7. **BUG-H44-API-02 y BUG-H44-API-04 — Verificación final Kanban tras cierre de `MIS-1` (`requiere_apoyo_adicional: false`), incidente `RESUELTO` y cierre de `MIS-CIE` (`requiere_apoyo_adicional: true`):**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X GET "http://localhost:3001/api/incidentes?busqueda=INC-QA-H44-C" \
  -H "Authorization: Bearer <TOKEN_ENCARGADO>"
```

Fragmentos reales obtenidos (`HTTP_STATUS:200`):

```json
{"codigo":"INC-QA-H44-C3","estado":"EN_ATENCION","faenasCuadrillaCompletadas":true,"apoyoSolicitado":false,"requiereCuadrillaAdicional":false,"detalleApoyoRequerido":null}
{"codigo":"INC-QA-H44-C2","estado":"RESUELTO","apoyoSolicitado":false,"requiereCuadrillaAdicional":false,"detalleApoyoRequerido":null}
{"codigo":"INC-QA-H44-C1","estado":"EN_ATENCION","estadoTerrenoFinal":"CONTROLADO","apoyoSolicitado":false,"requiereCuadrillaAdicional":false,"detalleApoyoRequerido":null}
```

8. **CP-H44-API-12 y BUG-H44-API-02 — Eventos WebSocket verificados en sala `encargado`:**

* Al registrar `POST /api/misiones/{id}/apoyo` con `requiere_apoyo_adicional: true`, la sala `encargado` recibió `mision:apoyo_solicitado` (`prioridadAlerta: "ALTA"`) e `incidente:actualizado` (`apoyoSolicitado: true`), mientras `cuadrilla:{id}` y `call-center` no recibieron `mision:apoyo_solicitado`.
* Al enviar `POST /api/misiones/{id}/apoyo` con `{"requiere_apoyo_adicional": false}`, la sala `encargado` recibió `incidente:actualizado` con:

```json
{"evento":"incidente:actualizado","datos":{"id":"99999944-3000-4000-8000-000000000001","codigo":"INC-QA-H44-RT1","nuevoEstado":"EN_ATENCION","prioridad":"ALTA","apoyoSolicitado":false,"requiereCuadrillaAdicional":false,"detalleApoyoRequerido":null,"actualizadoEn":"2026-12-06T23:33:26.535Z"}}
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (HU-44) | Cobertura en Repositorio `[api]` | Casos / Defectos Asociados | Estado |
|---|---|---|---|
| **CA-01:** Casilla destacada "Requiere apoyo adicional" en formulario de reporte de terreno PWA | UI corresponde al repositorio `sgrai-pwa`; contrato API, esquemas OpenAPI y normalización validados en `sgrai-api` | `CP-H44-API-11`, `CP-H44-API-17`, `CP-H44-API-19`, `BUG-H44-API-05` | Aprobado en capa API (UI en `sgrai-pwa`) |
| **CA-02:** Campo condicional obligatorio "Detalle de apoyo requerido" (`detalle_apoyo_requerido >= 5` caracteres) | Validado condicionalmente en backend mediante Zod y expuesto con `minLength: 5` / `maxLength: 1000` en OpenAPI | `CP-H44-API-06`, `CP-H44-API-07`, `CP-H44-API-08`, `CP-H44-API-19`, `BUG-H44-API-05` | Aprobado (Verificado en Re-Test) |
| **CA-03:** Persistencia en `reporte_terreno` de `requiere_apoyo_adicional` y `detalle_apoyo_requerido` | Migraciones `089`–`091`, incremento seguro de `version_reporte` bajo `forUpdate("mision")` y bloqueo `409` en unidades inactivas o incidentes terminales | `CP-H44-API-01`, `CP-H44-API-11`, `CP-H44-API-16`, `BUG-H44-API-01`, `BUG-H44-API-03` | Aprobado (Verificado en Re-Test) |
| **CA-04:** Emisión de alerta prioritaria en tiempo real hacia sala `encargado` del Centro de Mando | Evento `mision:apoyo_solicitado` entregado únicamente en sala `encargado` vía `/apoyo`, limpieza reactiva en `false` y separación respecto a `/cerrar` | `CP-H44-API-12`, `CP-H44-API-17`, `BUG-H44-API-04` | Aprobado (Verificado en Re-Test) |
| **CA-05:** Indicador "Apoyo Solicitado" en tarjeta del incidente del tablero Kanban | Exposición consistente de `apoyoSolicitado`, `requiereCuadrillaAdicional` y `detalleApoyoRequerido` con ciclo completo de activación, despacho, rechazo, limpieza y cierre | `CP-H44-API-13`, `CP-H44-API-14`, `CP-H44-API-15`, `CP-H44-API-18`, `BUG-H44-API-02` | Aprobado (Verificado en Re-Test) |
| **CA-06:** Exigencia de permiso RBAC `reportes:crear` en endpoint | Guard JWT activo + permiso `reportes:crear` + verificación de delegado de cuadrilla asignada | `CP-H44-API-02`, `CP-H44-API-03`, `CP-H44-API-04`, `CP-H44-API-05` | Aprobado (Verificado en Re-Test) |

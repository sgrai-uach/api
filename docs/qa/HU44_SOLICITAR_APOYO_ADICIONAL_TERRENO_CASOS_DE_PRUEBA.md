# Auditoría Técnica y Casos de Prueba — HU-44: Solicitar apoyo adicional de recursos materiales o humanos en reporte de terreno

## 1. Resumen Ejecutivo

| Campo | Detalle |
|---|---|
| **Historia de Usuario** | HU-44 — Solicitar apoyo adicional en reporte de terreno |
| **Repositorio** | `sgrai-api` (`api`) |
| **Rama Auditada** | `feature/h44-solicitar-apoyo-adicional-terreno` (`HEAD: de4c329`) |
| **Desarrollador Asignado** | `zetastormy` |
| **Entorno de Ejecución** | Next.js 16.3.4 (`http://localhost:3001`), PostgreSQL + PostGIS (`5001`), Redis (`6001`), Socket.io 4.8.3, Vitest 3.2.7 |
| **Fecha de Auditoría** | `06/12/2026 01:25` |
| **Resultado Global** | **Rechazado en Code Review (5 Defectos Abiertos: 1 Crítico, 2 Altos, 2 Medios)** |

### Alcance Verificado

Se realizó inspección forense de código fuente, verificación de esquema PostgreSQL tras migraciones (`085`, `086` y `087`), validación contractual OpenAPI (`/openapi.json`), ejecución de pruebas automatizadas Vitest (`125` archivos / `1157` casos), verificación estática (`tsc --noEmit` y `npm run lint`) y pruebas funcionales/tiempo real vivas sobre `POST /api/misiones/[id]/apoyo`, `POST /api/misiones/[id]/cerrar`, `POST /api/misiones`, `GET /api/incidentes`, `GET /api/incidentes/{id}`, `GET /api/misiones/{id}` y eventos WebSocket en sala `encargado`.

Los criterios visuales de interfaz PWA (`checkbox` en componente React, animación del campo y pruebas con Testing Library) y renderizado del badge en tarjeta Kanban de `sgrai-web` pertenecen a los repositorios frontend respectivos (`sgrai-pwa` y `sgrai-web`) y quedan fuera del alcance directo de `sgrai-api`, evaluándose en este repositorio el contrato REST, persistencia relacional, autorización RBAC, ciclo operativo ICS y emisión WebSocket en tiempo real.

---

## 2. Registro Técnico de Defectos Detectados

### BUG-H44-API-01 — Colisión de clave única `uq_reporte_terreno_mision_version` (HTTP 500) al enviar una segunda solicitud de apoyo en la misma misión

* **Severidad:** Crítica
* **Estado:** `ABIERTO`
* **Archivos Afectados:**
  * [`src/modules/misiones/mision.repository.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/mision.repository.ts#L4586-L4600) (`registrarSolicitudApoyoMisionRepo`)
  * [`src/app/api/misiones/[id]/apoyo/route.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/app/api/misiones/[id]/apoyo/route.ts)
* **Descripción Técnica:**
  La tabla `reporte_terreno` posee la restricción única `"uq_reporte_terreno_mision_version" UNIQUE, btree (mision_id, version_reporte)` con valor por defecto `version_reporte = 1`. Al insertar el reporte `SOLICITUD_APOYO`, `registrarSolicitudApoyoMisionRepo` omite calcular o asignar `version_reporte`, dejando que PostgreSQL aplique `1`. Cuando la cuadrilla envía una segunda solicitud de apoyo sobre la misma misión `EN_CURSO` (o una solicitud posterior a cualquier otro reporte de la misión), PostgreSQL arroja error de unicidad (`23505`) y el endpoint responde `HTTP 500 Internal Server Error`.
* **Pasos para Reproducir:**
  1. Contar con una misión `EN_CURSO` asignada a una cuadrilla (`MIS-QA-CURL-1`).
  2. Ejecutar `POST /api/misiones/{id}/apoyo` con `{"requiere_apoyo_adicional": true, "detalle_apoyo_requerido": "Se solicita motoniveladora y cuadrilla adicional de despeje"}` -> responde `201 Created` (`version_reporte = 1`).
  3. Ejecutar nuevamente `POST /api/misiones/{id}/apoyo` sobre el mismo `{id}` con una solicitud adicional o ampliación -> responde `500 Internal Server Error`.
* **Comportamiento Esperado vs. Actual:**
  * **Esperado:** Calcular `COALESCE(MAX(version_reporte), 0) + 1` dentro de la transacción (con bloqueo de fila sobre la misión mediante `forUpdate()`) y persistir el nuevo reporte incremental (`201 Created`).
  * **Actual:** Retorna `500` con `{"message":"Error interno del servidor al procesar la solicitud de apoyo adicional en terreno."}`.

---

### BUG-H44-API-02 — Indicador `apoyoSolicitado` queda bloqueado en `true` en Kanban, Detalle e historial operativo tras cierre sin apoyo, reporte negativo o incidente terminal

* **Severidad:** Alta
* **Estado:** `ABIERTO`
* **Archivos Afectados:**
  * [`src/modules/incidentes/incidente-kanban.repository.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/incidentes/incidente-kanban.repository.ts#L373-L436)
  * [`src/modules/incidentes/incidente-kanban.service.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/incidentes/incidente-kanban.service.ts#L526-L563)
  * [`src/modules/misiones/mision.repository.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/mision.repository.ts#L858-L967) (`calcularEstadoOperativoIncidenteEnTrx`)
* **Descripción Técnica:**
  La lógica SQL que calcula `apoyo_solicitado`, `requiere_cuadrilla_adicional` y `detalle_apoyo_requerido` comprueba únicamente si existe algún registro `reporte_terreno` con `requiere_apoyo_adicional = true` para el incidente sin una misión posterior de cuadrilla (`m2.creado_en > rt.creado_en`). Esta regla presenta tres fallas verificadas en ejecución viva:
  1. Al cerrar la misión solicitante vía `POST /api/misiones/{id}/cerrar` con `requiere_apoyo_adicional: false` (generando `REPORTE_CUADRILLA` v2 en estado `CONTROLADO`), la tarjeta del incidente en `GET /api/incidentes` y `GET /api/incidentes/{id}` conserva `"apoyoSolicitado": true`.
  2. Cuando el incidente alcanza un estado terminal (`RESUELTO` o `NO_ABORDABLE`), `GET /api/incidentes` sigue devolviendo `"apoyoSolicitado": true`.
  3. Cuando otra misión del mismo incidente envía `POST /api/misiones/{id}/apoyo` con `{"requiere_apoyo_adicional": false}`, la raíz del incidente mantiene `"apoyoSolicitado": true` proveniente del reporte anterior pese a que `ultimoReporte.requiereApoyoAdicional` es `false`.
* **Comportamiento Esperado vs. Actual:**
  * **Esperado:** Apagar `apoyoSolicitado` (`false`) y limpiar `detalleApoyoRequerido` (`null`) cuando el incidente pase a `RESUELTO`/`NO_ABORDABLE`, cuando la misión solicitante concluya sin requerimiento pendiente (`REPORTE_CUADRILLA` con `requiere_apoyo_adicional = false`) o cuando un reporte posterior indique `requiere_apoyo_adicional = false`.
  * **Actual:** El flag `apoyoSolicitado` permanece encendido indefinidamente mientras no se cree una nueva misión `ATENCION_CUADRILLA`.

---

### BUG-H44-API-03 — `POST /api/misiones/{id}/apoyo` acepta solicitudes y emite alertas sobre cuadrillas dadas de baja lógica e incidentes terminales (`RESUELTO` / `NO_ABORDABLE`)

* **Severidad:** Alta
* **Estado:** `ABIERTO`
* **Archivos Afectados:**
  * [`src/modules/misiones/mision.repository.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/mision.repository.ts#L4512-L4566) (`registrarSolicitudApoyoMisionRepo`)
* **Descripción Técnica:**
  `registrarSolicitudApoyoMisionRepo` valida el estado de la misión (`EN_CURSO`) y la titularidad (`cuadrilla_delegado_id`), pero omite validar:
  1. Que la cuadrilla vinculada se encuentre operativamente activa (`cuadrilla.activo === true` y `cuadrilla.eliminado_en === null`).
  2. Que el incidente vinculado (cuando `mision.incidente_id !== null`) no se encuentre en estado terminal (`RESUELTO` o `NO_ABORDABLE`).
* **Pasos para Reproducir:**
  1. Invocar `POST /api/misiones/{id}/apoyo` sobre `MIS-QA-H44-004` vinculada a una cuadrilla con `activo = false` y `eliminado_en IS NOT NULL`.
  2. Invocar `POST /api/misiones/{id}/apoyo` sobre `MIS-QA-CURL-4` cuyo incidente `INC-QA-H44-CURL2` se encuentra en estado `RESUELTO`.
* **Comportamiento Esperado vs. Actual:**
  * **Esperado:** Rechazar ambos escenarios con `409 Conflict` evitando reportes y alertas activas sobre unidades dadas de baja o incidentes cerrados.
  * **Actual:** Ambos casos retornan `201 Created` con `"alertaEmitida": true` y marcan `"apoyoSolicitado": true` incluso en el incidente `RESUELTO`.

---

### BUG-H44-API-04 — Inconsistencia en cierre de misión con `requiere_apoyo_adicional = true`: activa `apoyoSolicitado` con `detalleApoyoRequerido: null` y omite alerta prioritaria `mision:apoyo_solicitado`

* **Severidad:** Media
* **Estado:** `ABIERTO`
* **Archivos Afectados:**
  * [`src/modules/misiones/mision.schema.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/mision.schema.ts#L1200-L1207) (`CerrarMisionCuadrillaBodySchema`)
  * [`src/modules/misiones/mision.service.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/mision.service.ts#L1277-L1404) (`cerrarMisionCuadrillaService`)
  * [`src/modules/incidentes/incidente-kanban.repository.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/incidentes/incidente-kanban.repository.ts#L382)
* **Descripción Técnica:**
  La proyección Kanban incluye `rt.tipo_reporte IN ('SOLICITUD_APOYO', 'REPORTE_CUADRILLA')` para activar `apoyoSolicitado`. Sin embargo, al cerrar una misión vía `POST /api/misiones/{id}/cerrar` enviando `requiere_apoyo_adicional: true`:
  1. El esquema `CerrarMisionCuadrillaBodySchema` no exige ni persiste `detalle_apoyo_requerido` ni `requiere_cuadrilla_adicional`.
  2. `cerrarMisionCuadrillaService` no llama a `notificarApoyoSolicitado`, emitiendo solo `mision:actualizada`, `incidente:actualizado` y `cuadrilla:actualizada`.
  3. El tablero Kanban (`GET /api/incidentes`) pasa a exhibir `"apoyoSolicitado": true, "requiereCuadrillaAdicional": false, "detalleApoyoRequerido": null` sin detalle ni alerta visual prioritaria.
* **Comportamiento Esperado vs. Actual:**
  * **Esperado:** Alinear ambos flujos exigiendo `detalle_apoyo_requerido` (>= 5 caracteres) y emitiendo `mision:apoyo_solicitado` al cerrar con `requiere_apoyo_adicional = true`, o restringir `apoyoSolicitado` exclusivamente al canal `SOLICITUD_APOYO` si el cierre no gestiona detalle ni alerta.
  * **Actual:** Enciende `"apoyoSolicitado": true` en el incidente con `detalleApoyoRequerido: null` y sin evento `mision:apoyo_solicitado`.

---

### BUG-H44-API-05 — Discrepancias de contrato OpenAPI en `SolicitarApoyoMisionInput` y rechazo `400` inesperado con `resumen_tecnico: ""` vacío

* **Severidad:** Media
* **Estado:** `ABIERTO`
* **Archivos Afectados:**
  * [`src/modules/misiones/mision.schema.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/misiones/mision.schema.ts#L1551-L1615)
  * [`src/lib/openapi/index.ts`](file:///home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/lib/openapi/index.ts#L1200-L1750)
* **Descripción Técnica:**
  1. En `GET /openapi.json`, el esquema `SolicitarApoyoMisionInput` exportado no declara campos `required` ni restricciones `minLength: 5` / `maxLength: 1000` en `detalleApoyoRequerido` / `detalle_apoyo_requerido` porque todas las propiedades se declaran `.optional()` en `SolicitarApoyoMisionBodySchema` y las reglas se aplican en `.superRefine()`. Esto debilita los tipos y validaciones generados automáticamente para `sgrai-pwa` / `sgrai-web`.
  2. Cuando el cliente envía `resumen_tecnico: ""` (cadena vacía de un campo controlado opcional), `SolicitarApoyoMisionInputSchema` lo rechaza con `400 Bad Request` (`"El resumen técnico debe contener al menos 5 caracteres"`) en lugar de normalizar cadenas vacías opcionales al fallback automático derivado de `detalleApoyoRequerido`, mientras `observaciones: ""` no se normaliza a `null`.
  3. En `src/lib/openapi/index.ts`, la respuesta `409` documenta únicamente estado distinto de `EN_CURSO`, omitiendo el conflicto de misiones `VERIFICACION` o sin cuadrilla operativa asignada, y la descripción alude genéricamente a `"unidad asignada en terreno"` pese a rechazar patrullas.
* **Comportamiento Esperado vs. Actual:**
  * **Esperado:** Reflejar restricciones longitudinales y descriptivas completas en `SolicitarApoyoMisionInput` y respuestas `409`/`403` de OpenAPI, y normalizar `resumenTecnico`/`resumen_tecnico` vacío a `undefined` (y `observaciones` vacío a `null`).
  * **Actual:** OpenAPI exporta `SolicitarApoyoMisionInput` sin `minLength`/`maxLength` ni `required`, `409` incompleto y `POST` falla con `400` ante `resumen_tecnico: ""`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| BUG-H44-API-01 | Fallo HTTP 500 por colisión de versión de reporte al registrar segunda solicitud de apoyo en misma misión | Funcional / Regresión | Integración | Crítica | Misión `MIS-QA-CURL-1` en `EN_CURSO` con una `SOLICITUD_APOYO` previa (`version_reporte=1`) | `POST /api/misiones/{id}/apoyo` con `Authorization: Bearer <TOKEN_DEL1>` y JSON `{"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"Se requiere además camión aljibe de refuerzo"}` | Calcular `version_reporte` incremental (`version=2`) y responder `201 Created` persistiendo la nueva solicitud | Respondió `HTTP 500` con `{"message":"Error interno del servidor al procesar la solicitud de apoyo adicional en terreno."}` por violación de `uq_reporte_terreno_mision_version` | ABIERTO | 06/12/2026 01:25 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| BUG-H44-API-02 | Persistencia indefinida de badge `apoyoSolicitado` en Kanban tras cierre sin apoyo o incidente `RESUELTO` | Funcional / Regresión | Integración | Alta | Incidente con `SOLICITUD_APOYO` previa cuya misión fue cerrada (`requiere_apoyo_adicional:false`) o cuyo estado es `RESUELTO` | `GET /api/incidentes?busqueda=INC-QA-H44-CURL` y `GET /api/incidentes/{id}` con `Authorization: Bearer <TOKEN_ENCARGADO>` | `apoyoSolicitado: false`, `requiereCuadrillaAdicional: false` y `detalleApoyoRequerido: null` tras cierre sin apoyo o incidente terminado | `GET /api/incidentes` retornó `"apoyoSolicitado":true` tanto post-cierre (`requiere_apoyo_adicional:false`) como sobre incidente `estado:"RESUELTO"` | ABIERTO | 06/12/2026 01:25 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| BUG-H44-API-03 | Aceptación de solicitud de apoyo sobre cuadrilla dada de baja lógica o incidente en estado `RESUELTO` | Seguridad / Funcional | Integración | Alta | Misión `EN_CURSO` con cuadrilla `activo=false` (`eliminado_en IS NOT NULL`) u otra vinculada a incidente `RESUELTO` | `POST /api/misiones/{id}/apoyo` con `Authorization: Bearer <TOKEN_DEL1>` y detalle válido (`>=5` chars) | Rechazar ambas peticiones con `409 Conflict` sin insertar reporte ni emitir alerta WebSocket | Ambas solicitudes respondieron `HTTP 201 Created` con `"alertaEmitida":true` | ABIERTO | 06/12/2026 01:25 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| BUG-H44-API-04 | Cierre de misión con `requiere_apoyo_adicional:true` activa Kanban con detalle nulo y omite alerta `mision:apoyo_solicitado` | Funcional / Tiempo Real | Integración | Media | Misión `MIS-QA-H44-WS2` en `EN_CURSO` sobre `INC-QA-H44-WS2` y cliente Socket.io en sala `encargado` | `POST /api/misiones/{id}/cerrar` con `{"resumen_faenas":"...","estado_terreno":"REQUIERE_SEGUIMIENTO","horas_hombre":2,"requiere_apoyo_adicional":true}` y `GET /api/incidentes` | Exigir `detalle_apoyo_requerido` y emitir `mision:apoyo_solicitado` en sala `encargado`, o no encender el badge sin detalle/alerta | Cerró con `201`, Kanban mostró `"apoyoSolicitado":true,"detalleApoyoRequerido":null` y no se emitió `mision:apoyo_solicitado` | ABIERTO | 06/12/2026 01:25 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| BUG-H44-API-05 | Contrato OpenAPI `SolicitarApoyoMisionInput` sin restricciones y rechazo `400` ante `resumen_tecnico: ""` vacío | Contrato OpenAPI / Validación | Integración | Media | Servidor activo en `:3001` y misión `EN_CURSO` del delegado | `GET /openapi.json` y `POST /api/misiones/{id}/apoyo` con `{"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"Se solicita motoniveladora adicional","resumen_tecnico":""}` | OpenAPI con restricciones (`minLength`/`maxLength`) y respuesta `409` completa; cadena vacía en `resumen_tecnico` normalizada a fallback `201` | OpenAPI omite `required`/`minLength`; `resumen_tecnico: ""` retornó `HTTP 400` con error `"El resumen técnico debe contener al menos 5 caracteres."` | ABIERTO | 06/12/2026 01:25 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| CP-H44-API-01 | Verificación de esquema PostgreSQL y migraciones `085`, `086` y `087` | Base de Datos / Migraciones | Integración | Alta | Contenedor PostgreSQL activo con `npm run db:migrate` ejecutado | `\d reporte_terreno`, `\d notificaciones_mision` y consulta sobre `permiso` + `rol_permiso` para `reportes:crear` | Columnas `detalle_apoyo_requerido` (`text`) y `requiere_cuadrilla_adicional` (`boolean default false`) en `reporte_terreno`, permiso `reportes:crear` asignado y soporte `cuadrilla_id` en `notificaciones_mision` | Esquema e índices parciales verificados en PostgreSQL y `2` tests por migración (`085`, `086`, `087`) aprobados en Vitest | APROBADO | 06/12/2026 01:25 | N/A | feat(db): agregar migracion 085 con detalle_apoyo_requerido y permiso reportes:crear (HU-44) |
| CP-H44-API-02 | Rechazo `401 Unauthorized` al invocar solicitud de apoyo sin cabecera `Authorization` | Seguridad / Autenticación | Integración | Alta | Misión existente en entorno vivo | `POST /api/misiones/{id}/apoyo` sin cabecera `Authorization` | Responder `401` exigiendo `Authorization: Bearer <token>` | Respondió `HTTP 401` con `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}` | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-03 | Rechazo `401 Unauthorized` con token JWT inválido o usuario dado de baja (`activo=false`) | Seguridad / Autenticación | Integración | Alta | Usuario con `activo=false` y token corrupto | `POST /api/misiones/{id}/apoyo` con `Authorization: Bearer invalid.token` o token de usuario inactivo | Responder `401 Unauthorized` indicando sesión inválida o usuario inactivo | Token inválido respondió `401` (`Token de sesión inválido o expirado.`); usuario inactivo respondió `401` (`El usuario especificado se encuentra inactivo en la institución.`) | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-04 | Control RBAC `403 Forbidden` para roles `Call Center` y `Encargado` sin permiso `reportes:crear` | Seguridad / RBAC | Integración | Crítica | Usuarios autenticados `callcenter@valdivia.cl` y `encargado@valdivia.cl` | `POST /api/misiones/{id}/apoyo` con Bearer token de `Call Center` o `Encargado` y JSON válido | Denegar acceso con `403 Forbidden` exigiendo permiso `reportes:crear` | Ambos roles recibieron `HTTP 403` con `{"message":"No cuenta con el permiso requerido: reportes:crear"}` | APROBADO | 06/12/2026 01:25 | N/A | feat(db): agregar migracion 085 con detalle_apoyo_requerido y permiso reportes:crear (HU-44) |
| CP-H44-API-05 | Control `403 Forbidden` ante intento de Delegado ajeno a la cuadrilla asignada | Seguridad / Autorización | Integración | Crítica | Misión asignada a `Cuadrilla 1` (`qa.h44.c1@valdivia.cl`) y token de `Delegado 2` (`qa.h44.c2@valdivia.cl`) | `POST /api/misiones/{MIS_1}/apoyo` con `Authorization: Bearer <TOKEN_DEL2>` y payload válido | Responder `403 Forbidden` bloqueando mutación cruzada entre cuadrillas | Respondió `HTTP 403` con `{"message":"No tiene autorización para registrar solicitudes de apoyo sobre una misión asignada a otra unidad operativa."}` | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-06 | Validación `400 Bad Request` cuando `requiere_apoyo_adicional=true` y falta `detalle_apoyo_requerido` | Validación / Negativo | Integración | Crítica | Misión `MIS_1` en `EN_CURSO` y token de su delegado | `POST /api/misiones/{MIS_1}/apoyo` con `{"requiere_apoyo_adicional":true}` | Responder `400` indicando obligatoriedad de `detalle_apoyo_requerido` (`>= 5` caracteres) | Respondió `HTTP 400` con `errors[0].campo: "detalleApoyoRequerido"` y mensaje mínimo 5 caracteres | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-07 | Validación `400 Bad Request` cuando `detalle_apoyo_requerido` tiene `< 5` caracteres o solo espacios | Validación / Valores Límite | Integración | Alta | Misión `MIS_1` en `EN_CURSO` y token de su delegado | `POST /api/misiones/{MIS_1}/apoyo` con `detalle_apoyo_requerido: "agua"` y luego `"     "` | Rechazar ambos payloads con `400 Bad Request` tras `trim()` | Ambos retornaron `HTTP 400` validando mínimo de 5 caracteres en `detalleApoyoRequerido` | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-08 | Validación `400 Bad Request` por `detalle_apoyo_requerido > 1000` chars, UUID inválido y JSON malformado | Validación / Negativo | Integración | Media | Token de delegado autenticado | `detalle_apoyo_requerido` de 1001 caracteres; parámetro `{id}=no-es-uuid`; body texto `{json roto` | Responder `400 Bad Request` específico para cada error sintáctico o de longitud | Longitud `1001`, UUID inválido y JSON malformado respondieron `HTTP 400` con mensajes descriptivos | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-09 | Rechazo `409 Conflict` para misiones de `VERIFICACION` o sin cuadrilla operativa asignada | Regla de Negocio ICS | Integración | Alta | Misión tipo `VERIFICACION` en curso y token válido autorizado (`Admin` o delegado) | `POST /api/misiones/{MIS_VERIF}/apoyo` con JSON válido | Responder `409 Conflict` restringiendo el endpoint a misiones con cuadrilla operativa | Respondió `HTTP 409` con mensaje de restricción a misiones con cuadrilla operativa asignada | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-10 | Rechazo `409 Conflict` si la misión está en `DESPACHADA` y `404 Not Found` si no existe | Regla de Negocio ICS | Integración | Alta | Misión `MIS_DESP` en estado `DESPACHADA` y UUID inexistente `00000000-0000-4000-8000-000000009999` | `POST /api/misiones/{id}/apoyo` con payload válido sobre `MIS_DESP` y sobre UUID inexistente | Responder `409` indicando estado actual `'DESPACHADA'` y `404` cuando no existe la misión | `MIS_DESP` retornó `HTTP 409` (`estado actual: 'DESPACHADA'`) y UUID inexistente retornó `HTTP 404` | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-11 | Registro exitoso (`201 Created`) de primera solicitud de apoyo y persistencia en `reporte_terreno` y `mision_hito` | Funcional / Camino Feliz | Integración | Crítica | Misión `EN_CURSO` sin reportes previos asignada al delegado autenticado | `POST /api/misiones/{id}/apoyo` con `{"requiere_apoyo_adicional":true,"requiere_cuadrilla_adicional":true,"detalle_apoyo_requerido":"Se solicita motoniveladora y cuadrilla adicional de despeje"}` | Responder `201`, persistir `tipo_reporte='SOLICITUD_APOYO'`, `requiere_apoyo_adicional=true`, `detalle_apoyo_requerido`, crear hito `APOYO_SOLICITADO` y retornar `alertaEmitida:true` | Retornó `HTTP 201` con `reporteId`, hito `APOYO_SOLICITADO`, `alertaEmitida:true` y registro verificado en PostgreSQL | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-12 | Emisión prioritaria en tiempo real `mision:apoyo_solicitado` hacia sala `encargado` y aislamiento de salas | Tiempo Real / WebSocket | Integración | Crítica | Sockets Socket.io v4 autenticados conectados en salas `encargado`, `administrador`, `cuadrilla:{id}` y `call-center` | Disparo de `POST /api/misiones/{MIS_1}/apoyo` con `requiere_apoyo_adicional:true` | Entregar evento `mision:apoyo_solicitado` (`prioridadAlerta:"ALTA"`) al cliente en sala `encargado` sin enviarlo a `cuadrilla:{id}`, `call-center` ni `administrador` | Cliente `encargado` recibió `mision:apoyo_solicitado` y `incidente:actualizado`; los demás clientes no recibieron `mision:apoyo_solicitado` | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-13 | Exposición de `apoyoSolicitado`, `requiereCuadrillaAdicional` y `detalleApoyoRequerido` en Kanban, Detalle de Incidente y Detalle de Misión | Funcional / Lectura | Integración | Crítica | Solicitud de apoyo activa sobre incidente `INC-QA-H44-WS1` y misión `MIS-QA-H44-WS1` | `GET /api/incidentes`, `GET /api/incidentes/{id}` y `GET /api/misiones/{id}` con `Authorization: Bearer <TOKEN_ENCARGADO>` | Reflejar `apoyoSolicitado:true`, `requiereCuadrillaAdicional` y `detalleApoyoRequerido` en Kanban/Detalle e incluir `SOLICITUD_APOYO` en `reportesTerreno` y `APOYO_SOLICITADO` en `bitacoraTiempos` | Todos los campos coincidieron exactamente en `GET /api/incidentes`, `GET /api/incidentes/{id}` y `GET /api/misiones/{id}` (`200 OK`) | APROBADO | 06/12/2026 01:25 | N/A | feat(incidentes): exponer apoyoSolicitado y detalleApoyoRequerido en Kanban y detalle (HU-44) |
| CP-H44-API-14 | Despacho de segunda cuadrilla con recursos extra tras solicitud de apoyo apaga indicador pendiente en Kanban | Funcional / E2E API | Integración | Alta | Incidente con `apoyoSolicitado:true` y segunda cuadrilla + recurso adicional disponibles | `POST /api/misiones` asignando cuadrilla `C2` con `recursos_adicionales` al mismo incidente seguido de `GET /api/incidentes` | Despacho `201` con `recursosAdicionalesAsignados` y actualización en Kanban a `apoyoSolicitado:false`, `requiereCuadrillaAdicional:false`, `detalleApoyoRequerido:null` | Respondió `201` con recursos extra y Kanban actualizó `apoyoSolicitado=false`, `detalle=null` | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones,incidentes): soportar cuadrilla adicional, despacho multi-cuadrilla y recursos extra (HU-44) |
| CP-H44-API-15 | Rechazo justificado de segunda cuadrilla despachada reactiva `apoyoSolicitado:true` para reasignación | Funcional / Regresión | Integración | Alta | Segunda misión de apoyo `C2` recién despachada | `POST /api/misiones/{misionC2}/rechazar` con justificación obligatoria seguido de `GET /api/incidentes` | Liberar cuadrilla `C2` (`200 OK`) y reactivar `apoyoSolicitado:true` con el `detalleApoyoRequerido` previo en Kanban | Rechazo respondió `200 OK` y Kanban reactivó `apoyoSolicitado=true` con el detalle original | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones,incidentes): soportar cuadrilla adicional, despacho multi-cuadrilla y recursos extra (HU-44) |
| CP-H44-API-16 | Solicitud de apoyo en misión de `PREVENCION` con cuadrilla asignada y sin incidente previo (`incidente_id=null`) | Regla de Negocio ICS | Integración | Alta | Misión `MIS-QA-H44-PREV` tipo `PREVENCION` en `EN_CURSO` sin `incidente_id` | `POST /api/misiones/{MIS_PREV}/apoyo` con detalle válido y token del delegado | Registrar reporte e hito `APOYO_SOLICITADO` (`201 Created`) con `incidenteId:null` sin forzar relación a incidente | Retornó `HTTP 201` con `incidenteId:null`, `hito.hito:"APOYO_SOLICITADO"` y `alertaEmitida:true` | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-17 | Registro sin requerimiento de apoyo (`requiere_apoyo_adicional=false`) en misión limpia | Funcional / Frontera | Integración | Media | Misión `EN_CURSO` sin reportes previos | `POST /api/misiones/{id}/apoyo` con `{"requiere_apoyo_adicional":false}` | Responder `201 Created` sin crear hito (`hito:null`) ni emitir alerta WebSocket (`alertaEmitida:false`) | Retornó `HTTP 201` con `alertaEmitida:false`, `hito:null` y cero eventos `mision:apoyo_solicitado` emitidos | APROBADO | 06/12/2026 01:25 | N/A | feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44) |
| CP-H44-API-18 | Explicitación de `apoyoSolicitado:false` en misiones de `VERIFICACION` sin cuadrilla asignada | Regresión Kanban | Integración | Media | Incidente en verificación por patrulla con trazabilidad activa | `POST /api/misiones/{id}/reporte` (o consulta Kanban filtrada) y pruebas `incidente-kanban.service.test.ts` | Mantener `apoyoSolicitado:false` y `detalleApoyoRequerido:null` cuando no hay cuadrilla operativa asignada | Validado en pruebas unitarias de Kanban (`12/12`) y consulta en repositorio | APROBADO | 06/12/2026 01:25 | N/A | fix(incidentes,misiones): filtrar trazabilidad activa en Kanban y explicitar apoyoSolicitado false en verificacion (HU-44) |
| CP-H44-API-19 | Generación de endpoint y esquemas de apoyo en `GET /openapi.json` y prueba automatizada OpenAPI | Contrato OpenAPI | Integración / Unitaria | Media | Servidor activo en `:3001` y test `src/app/openapi.json/__tests__/route.test.ts` | `GET /openapi.json` y `npx vitest run src/app/openapi.json/__tests__/route.test.ts` | Exponer ruta `/api/misiones/{id}/apoyo`, `SolicitarApoyoMisionInput`, `SolicitarApoyoMisionResponse` y aprobar validación OpenAPI | `route.test.ts` aprobó (`1/1`) y `/openapi.json` expone path y esquemas completos en vivo | APROBADO | 06/12/2026 01:25 | N/A | docs(api): documentar POST /api/misiones/{id}/apoyo, openapi y diccionario de datos (HU-44) |
| CP-H44-API-20 | Ejecución completa de suite Vitest, análisis de tipos TypeScript y ESLint | Regresión / Calidad | Unitaria / Estática | Alta | Dependencias instaladas y tipo Next.js generado | `npm test`, `npm test -- -t "HU-44"`, `npx next typegen && npx tsc --noEmit`, `npm run lint` | `100%` de tests aprobados sin regresiones, `0` errores TypeScript y `0` errores ESLint | `125/125` archivos (`1157/1157` tests) aprobados; `HU-44` filtrada (`29/29` ejecutados); `tsc` `0` errores; `lint` `0` errores (`3` warnings previos fuera de HU-44) | APROBADO | 06/12/2026 01:25 | N/A | test(misiones): agregar pruebas unitarias de solicitud de apoyo, migracion 085 y kanban (HU-44) |

---

## 4. Bloque TSV para Planilla de Seguimiento QA

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H44-API-01	Fallo HTTP 500 por colisión de versión de reporte al registrar segunda solicitud de apoyo en misma misión	Funcional / Regresión	Integración	Crítica	Misión MIS-QA-CURL-1 en EN_CURSO con una SOLICITUD_APOYO previa (version_reporte=1)	POST /api/misiones/{id}/apoyo con Authorization: Bearer <TOKEN_DEL1> y JSON {"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"Se requiere además camión aljibe de refuerzo"}	Calcular version_reporte incremental (version=2) y responder 201 Created persistiendo la nueva solicitud	Respondió HTTP 500 con {"message":"Error interno del servidor al procesar la solicitud de apoyo adicional en terreno."} por violación de uq_reporte_terreno_mision_version	ABIERTO	06/12/2026 01:25	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H44-API-02	Persistencia indefinida de badge apoyoSolicitado en Kanban tras cierre sin apoyo o incidente RESUELTO	Funcional / Regresión	Integración	Alta	Incidente con SOLICITUD_APOYO previa cuya misión fue cerrada (requiere_apoyo_adicional:false) o cuyo estado es RESUELTO	GET /api/incidentes?busqueda=INC-QA-H44-CURL y GET /api/incidentes/{id} con Authorization: Bearer <TOKEN_ENCARGADO>	apoyoSolicitado: false, requiereCuadrillaAdicional: false y detalleApoyoRequerido: null tras cierre sin apoyo o incidente terminado	GET /api/incidentes retornó "apoyoSolicitado":true tanto post-cierre (requiere_apoyo_adicional:false) como sobre incidente estado:"RESUELTO"	ABIERTO	06/12/2026 01:25	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H44-API-03	Aceptación de solicitud de apoyo sobre cuadrilla dada de baja lógica o incidente en estado RESUELTO	Seguridad / Funcional	Integración	Alta	Misión EN_CURSO con cuadrilla activo=false (eliminado_en IS NOT NULL) u otra vinculada a incidente RESUELTO	POST /api/misiones/{id}/apoyo con Authorization: Bearer <TOKEN_DEL1> y detalle válido (>=5 chars)	Rechazar ambas peticiones con 409 Conflict sin insertar reporte ni emitir alerta WebSocket	Ambas solicitudes respondieron HTTP 201 Created con "alertaEmitida":true	ABIERTO	06/12/2026 01:25	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H44-API-04	Cierre de misión con requiere_apoyo_adicional:true activa Kanban con detalle nulo y omite alerta mision:apoyo_solicitado	Funcional / Tiempo Real	Integración	Media	Misión MIS-QA-H44-WS2 en EN_CURSO sobre INC-QA-H44-WS2 y cliente Socket.io en sala encargado	POST /api/misiones/{id}/cerrar con {"resumen_faenas":"...","estado_terreno":"REQUIERE_SEGUIMIENTO","horas_hombre":2,"requiere_apoyo_adicional":true} y GET /api/incidentes	Exigir detalle_apoyo_requerido y emitir mision:apoyo_solicitado en sala encargado, o no encender el badge sin detalle/alerta	Cerró con 201, Kanban mostró "apoyoSolicitado":true,"detalleApoyoRequerido":null y no se emitió mision:apoyo_solicitado	ABIERTO	06/12/2026 01:25	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H44-API-05	Contrato OpenAPI SolicitarApoyoMisionInput sin restricciones y rechazo 400 ante resumen_tecnico: "" vacío	Contrato OpenAPI / Validación	Integración	Media	Servidor activo en :3001 y misión EN_CURSO del delegado	GET /openapi.json y POST /api/misiones/{id}/apoyo con {"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"Se solicita motoniveladora adicional","resumen_tecnico":""}	OpenAPI con restricciones (minLength/maxLength) y respuesta 409 completa; cadena vacía en resumen_tecnico normalizada a fallback 201	OpenAPI omite required/minLength; resumen_tecnico: "" retornó HTTP 400 con error "El resumen técnico debe contener al menos 5 caracteres."	ABIERTO	06/12/2026 01:25	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H44-API-01	Verificación de esquema PostgreSQL y migraciones 085, 086 y 087	Base de Datos / Migraciones	Integración	Alta	Contenedor PostgreSQL activo con npm run db:migrate ejecutado	\d reporte_terreno, \d notificaciones_mision y consulta sobre permiso + rol_permiso para reportes:crear	Columnas detalle_apoyo_requerido (text) y requiere_cuadrilla_adicional (boolean default false) en reporte_terreno, permiso reportes:crear asignado y soporte cuadrilla_id en notificaciones_mision	Esquema e índices parciales verificados en PostgreSQL y 2 tests por migración (085, 086, 087) aprobados en Vitest	APROBADO	06/12/2026 01:25	N/A	feat(db): agregar migracion 085 con detalle_apoyo_requerido y permiso reportes:crear (HU-44)
CP-H44-API-02	Rechazo 401 Unauthorized al invocar solicitud de apoyo sin cabecera Authorization	Seguridad / Autenticación	Integración	Alta	Misión existente en entorno vivo	POST /api/misiones/{id}/apoyo sin cabecera Authorization	Responder 401 exigiendo Authorization: Bearer <token>	Respondió HTTP 401 con {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-03	Rechazo 401 Unauthorized con token JWT inválido o usuario dado de baja (activo=false)	Seguridad / Autenticación	Integración	Alta	Usuario con activo=false y token corrupto	POST /api/misiones/{id}/apoyo con Authorization: Bearer invalid.token o token de usuario inactivo	Responder 401 Unauthorized indicando sesión inválida o usuario inactivo	Token inválido respondió 401 (Token de sesión inválido o expirado.); usuario inactivo respondió 401 (El usuario especificado se encuentra inactivo en la institución.)	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-04	Control RBAC 403 Forbidden para roles Call Center y Encargado sin permiso reportes:crear	Seguridad / RBAC	Integración	Crítica	Usuarios autenticados callcenter@valdivia.cl y encargado@valdivia.cl	POST /api/misiones/{id}/apoyo con Bearer token de Call Center o Encargado y JSON válido	Denegar acceso con 403 Forbidden exigiendo permiso reportes:crear	Ambos roles recibieron HTTP 403 con {"message":"No cuenta con el permiso requerido: reportes:crear"}	APROBADO	06/12/2026 01:25	N/A	feat(db): agregar migracion 085 con detalle_apoyo_requerido y permiso reportes:crear (HU-44)
CP-H44-API-05	Control 403 Forbidden ante intento de Delegado ajeno a la cuadrilla asignada	Seguridad / Autorización	Integración	Crítica	Misión asignada a Cuadrilla 1 (qa.h44.c1@valdivia.cl) y token de Delegado 2 (qa.h44.c2@valdivia.cl)	POST /api/misiones/{MIS_1}/apoyo con Authorization: Bearer <TOKEN_DEL2> y payload válido	Responder 403 Forbidden bloqueando mutación cruzada entre cuadrillas	Respondió HTTP 403 con {"message":"No tiene autorización para registrar solicitudes de apoyo sobre una misión asignada a otra unidad operativa."}	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-06	Validación 400 Bad Request cuando requiere_apoyo_adicional=true y falta detalle_apoyo_requerido	Validación / Negativo	Integración	Crítica	Misión MIS_1 en EN_CURSO y token de su delegado	POST /api/misiones/{MIS_1}/apoyo con {"requiere_apoyo_adicional":true}	Responder 400 indicando obligatoriedad de detalle_apoyo_requerido (>= 5 caracteres)	Respondió HTTP 400 con errors[0].campo: "detalleApoyoRequerido" y mensaje mínimo 5 caracteres	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-07	Validación 400 Bad Request cuando detalle_apoyo_requerido tiene < 5 caracteres o solo espacios	Validación / Valores Límite	Integración	Alta	Misión MIS_1 en EN_CURSO y token de su delegado	POST /api/misiones/{MIS_1}/apoyo con detalle_apoyo_requerido: "agua" y luego "     "	Rechazar ambos payloads con 400 Bad Request tras trim()	Ambos retornaron HTTP 400 validando mínimo de 5 caracteres en detalleApoyoRequerido	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-08	Validación 400 Bad Request por detalle_apoyo_requerido > 1000 chars, UUID inválido y JSON malformado	Validación / Negativo	Integración	Media	Token de delegado autenticado	detalle_apoyo_requerido de 1001 caracteres; parámetro {id}=no-es-uuid; body texto {json roto	Responder 400 Bad Request específico para cada error sintáctico o de longitud	Longitud 1001, UUID inválido y JSON malformado respondieron HTTP 400 con mensajes descriptivos	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-09	Rechazo 409 Conflict para misiones de VERIFICACION o sin cuadrilla operativa asignada	Regla de Negocio ICS	Integración	Alta	Misión tipo VERIFICACION en curso y token válido autorizado (Admin o delegado)	POST /api/misiones/{MIS_VERIF}/apoyo con JSON válido	Responder 409 Conflict restringiendo el endpoint a misiones con cuadrilla operativa	Respondió HTTP 409 con mensaje de restricción a misiones con cuadrilla operativa asignada	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-10	Rechazo 409 Conflict si la misión está en DESPACHADA y 404 Not Found si no existe	Regla de Negocio ICS	Integración	Alta	Misión MIS_DESP en estado DESPACHADA y UUID inexistente 00000000-0000-4000-8000-000000009999	POST /api/misiones/{id}/apoyo con payload válido sobre MIS_DESP y sobre UUID inexistente	Responder 409 indicando estado actual 'DESPACHADA' y 404 cuando no existe la misión	MIS_DESP retornó HTTP 409 (estado actual: 'DESPACHADA') y UUID inexistente retornó HTTP 404	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-11	Registro exitoso (201 Created) de primera solicitud de apoyo y persistencia en reporte_terreno y mision_hito	Funcional / Camino Feliz	Integración	Crítica	Misión EN_CURSO sin reportes previos asignada al delegado autenticado	POST /api/misiones/{id}/apoyo con {"requiere_apoyo_adicional":true,"requiere_cuadrilla_adicional":true,"detalle_apoyo_requerido":"Se solicita motoniveladora y cuadrilla adicional de despeje"}	Responder 201, persistir tipo_reporte='SOLICITUD_APOYO', requiere_apoyo_adicional=true, detalle_apoyo_requerido, crear hito APOYO_SOLICITADO y retornar alertaEmitida:true	Retornó HTTP 201 con reporteId, hito APOYO_SOLICITADO, alertaEmitida:true y registro verificado en PostgreSQL	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-12	Emisión prioritaria en tiempo real mision:apoyo_solicitado hacia sala encargado y aislamiento de salas	Tiempo Real / WebSocket	Integración	Crítica	Sockets Socket.io v4 autenticados conectados en salas encargado, administrador, cuadrilla:{id} y call-center	Disparo de POST /api/misiones/{MIS_1}/apoyo con requiere_apoyo_adicional:true	Entregar evento mision:apoyo_solicitado (prioridadAlerta:"ALTA") al cliente en sala encargado sin enviarlo a cuadrilla:{id}, call-center ni administrador	Cliente encargado recibió mision:apoyo_solicitado e incidente:actualizado; los demás clientes no recibieron mision:apoyo_solicitado	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-13	Exposición de apoyoSolicitado, requiereCuadrillaAdicional y detalleApoyoRequerido en Kanban, Detalle de Incidente y Detalle de Misión	Funcional / Lectura	Integración	Crítica	Solicitud de apoyo activa sobre incidente INC-QA-H44-WS1 y misión MIS-QA-H44-WS1	GET /api/incidentes, GET /api/incidentes/{id} y GET /api/misiones/{id} con Authorization: Bearer <TOKEN_ENCARGADO>	Reflejar apoyoSolicitado:true, requiereCuadrillaAdicional y detalleApoyoRequerido en Kanban/Detalle e incluir SOLICITUD_APOYO en reportesTerreno y APOYO_SOLICITADO en bitacoraTiempos	Todos los campos coincidieron exactamente en GET /api/incidentes, GET /api/incidentes/{id} y GET /api/misiones/{id} (200 OK)	APROBADO	06/12/2026 01:25	N/A	feat(incidentes): exponer apoyoSolicitado y detalleApoyoRequerido en Kanban y detalle (HU-44)
CP-H44-API-14	Despacho de segunda cuadrilla con recursos extra tras solicitud de apoyo apaga indicador pendiente en Kanban	Funcional / E2E API	Integración	Alta	Incidente con apoyoSolicitado:true y segunda cuadrilla + recurso adicional disponibles	POST /api/misiones asignando cuadrilla C2 con recursos_adicionales al mismo incidente seguido de GET /api/incidentes	Despacho 201 con recursosAdicionalesAsignados y actualización en Kanban a apoyoSolicitado:false, requiereCuadrillaAdicional:false, detalleApoyoRequerido:null	Respondió 201 con recursos extra y Kanban actualizó apoyoSolicitado=false, detalle=null	APROBADO	06/12/2026 01:25	N/A	feat(misiones,incidentes): soportar cuadrilla adicional, despacho multi-cuadrilla y recursos extra (HU-44)
CP-H44-API-15	Rechazo justificado de segunda cuadrilla despachada reactiva apoyoSolicitado:true para reasignación	Funcional / Regresión	Integración	Alta	Segunda misión de apoyo C2 recién despachada	POST /api/misiones/{misionC2}/rechazar con justificación obligatoria seguido de GET /api/incidentes	Liberar cuadrilla C2 (200 OK) y reactivar apoyoSolicitado:true con el detalleApoyoRequerido previo en Kanban	Rechazo respondió 200 OK y Kanban reactivó apoyoSolicitado=true con el detalle original	APROBADO	06/12/2026 01:25	N/A	feat(misiones,incidentes): soportar cuadrilla adicional, despacho multi-cuadrilla y recursos extra (HU-44)
CP-H44-API-16	Solicitud de apoyo en misión de PREVENCION con cuadrilla asignada y sin incidente previo (incidente_id=null)	Regla de Negocio ICS	Integración	Alta	Misión MIS-QA-H44-PREV tipo PREVENCION en EN_CURSO sin incidente_id	POST /api/misiones/{MIS_PREV}/apoyo con detalle válido y token del delegado	Registrar reporte e hito APOYO_SOLICITADO (201 Created) con incidenteId:null sin forzar relación a incidente	Retornó HTTP 201 con incidenteId:null, hito.hito:"APOYO_SOLICITADO" y alertaEmitida:true	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-17	Registro sin requerimiento de apoyo (requiere_apoyo_adicional=false) en misión limpia	Funcional / Frontera	Integración	Media	Misión EN_CURSO sin reportes previos	POST /api/misiones/{id}/apoyo con {"requiere_apoyo_adicional":false}	Responder 201 Created sin crear hito (hito:null) ni emitir alerta WebSocket (alertaEmitida:false)	Retornó HTTP 201 con alertaEmitida:false, hito:null y cero eventos mision:apoyo_solicitado emitidos	APROBADO	06/12/2026 01:25	N/A	feat(misiones): implementar POST /api/misiones/[id]/apoyo y alerta websocket prioritaria (HU-44)
CP-H44-API-18	Explicitación de apoyoSolicitado:false en misiones de VERIFICACION sin cuadrilla asignada	Regresión Kanban	Integración	Media	Incidente en verificación por patrulla con trazabilidad activa	POST /api/misiones/{id}/reporte (o consulta Kanban filtrada) y pruebas incidente-kanban.service.test.ts	Mantener apoyoSolicitado:false y detalleApoyoRequerido:null cuando no hay cuadrilla operativa asignada	Validado en pruebas unitarias de Kanban (12/12) y consulta en repositorio	APROBADO	06/12/2026 01:25	N/A	fix(incidentes,misiones): filtrar trazabilidad activa en Kanban y explicitar apoyoSolicitado false en verificacion (HU-44)
CP-H44-API-19	Generación de endpoint y esquemas de apoyo en GET /openapi.json y prueba automatizada OpenAPI	Contrato OpenAPI	Integración / Unitaria	Media	Servidor activo en :3001 y test src/app/openapi.json/__tests__/route.test.ts	GET /openapi.json y npx vitest run src/app/openapi.json/__tests__/route.test.ts	Exponer ruta /api/misiones/{id}/apoyo, SolicitarApoyoMisionInput, SolicitarApoyoMisionResponse y aprobar validación OpenAPI	route.test.ts aprobó (1/1) y /openapi.json expone path y esquemas completos en vivo	APROBADO	06/12/2026 01:25	N/A	docs(api): documentar POST /api/misiones/{id}/apoyo, openapi y diccionario de datos (HU-44)
CP-H44-API-20	Ejecución completa de suite Vitest, análisis de tipos TypeScript y ESLint	Regresión / Calidad	Unitaria / Estática	Alta	Dependencias instaladas y tipo Next.js generado	npm test, npm test -- -t "HU-44", npx next typegen && npx tsc --noEmit, npm run lint	100% de tests aprobados sin regresiones, 0 errores TypeScript y 0 errores ESLint	125/125 archivos (1157/1157 tests) aprobados; HU-44 filtrada (29/29 ejecutados); tsc 0 errores; lint 0 errores (3 warnings previos fuera de HU-44)	APROBADO	06/12/2026 01:25	N/A	test(misiones): agregar pruebas unitarias de solicitud de apoyo, migracion 085 y kanban (HU-44)
```

---

## 5. Guía de Ejecución Replicable Paso a Paso

### 5.1 Suite Automatizada Vitest y Verificación Estática

1. **Suite completa del repositorio:**

```bash
npm test
```

Resultado observado: `Test Files 125 passed (125)`, `Tests 1157 passed (1157)`.

2. **Filtro específico HU-44:**

```bash
npm test -- -t "HU-44"
```

Resultado observado: `Test Files 9 passed | 116 skipped (125)`, `Tests 29 passed | 1128 skipped (1157)`, `Duration 12.98s`.

3. **Suites unitarias directas de HU-44, OpenAPI, Kanban y Notificaciones:**

```bash
npx vitest run \
  src/modules/misiones/__tests__/mision-apoyo.schema.test.ts \
  src/modules/misiones/__tests__/mision-apoyo.service.test.ts \
  src/modules/misiones/__tests__/mision-apoyo.repository.test.ts \
  src/app/api/misiones/\[id\]/apoyo/__tests__/route.test.ts \
  src/lib/db/migrations/__tests__/089_reporte_terreno_detalle_apoyo.test.ts \
  src/lib/db/migrations/__tests__/090_reporte_terreno_requiere_cuadrilla_adicional.test.ts \
  src/lib/db/migrations/__tests__/091_notificaciones_mision_cuadrillas.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.service.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.repository.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts
```

Resultado observado: `Test Files 10 passed (10)`, `Tests 44 passed (44)`, `Duration 3.14s`.

```bash
npx vitest run \
  src/app/openapi.json/__tests__/route.test.ts \
  src/modules/misiones/__tests__/mision-cerrar.service.test.ts \
  src/modules/misiones/__tests__/mision.schema.test.ts
```

Resultado observado: `Test Files 3 passed (3)`, `Tests 20 passed (20)`, `Duration 1.61s`.

```bash
npx vitest run \
  src/modules/misiones/__tests__/mision-asignar-cuadrilla.service.test.ts \
  src/modules/misiones/__tests__/mision-asignar-cuadrilla.repository.test.ts \
  src/modules/misiones/__tests__/notificacion-mision.service.test.ts \
  src/modules/misiones/__tests__/notificacion-mision.repository.test.ts
```

Resultado observado: `Test Files 4 passed (4)`, `Tests 29 passed (29)`, `Duration 649ms`.

4. **Verificación de migraciones, tipos TypeScript y ESLint:**

```bash
npm run db:migrate && npx next typegen && npx tsc --noEmit && npm run lint
```

Resultado observado: migraciones `085`, `086` y `087` aplicadas en PostgreSQL; `tsc --noEmit` finalizó con código `0` (`0` errores); `npm run lint` finalizó con código `0` (`3` advertencias previas fuera de HU-44).

---

### 5.2 Pruebas Funcionales y de Contrato vía cURL (`http://localhost:3001`)

1. **Autenticación previa (obtención de JWT por rol):**

```bash
curl -sS -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}'
```

2. **CP-H44-API-02 — Acceso sin autenticación (`401 Unauthorized`):**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/99999944-2000-4000-8000-000000000021/apoyo" \
  -H "Content-Type: application/json" \
  -d '{"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"Se solicita motoniveladora adicional"}'
```

Respuesta real obtenida:

```json
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```
`HTTP_STATUS:401`

3. **CP-H44-API-04 — Control RBAC sin permiso `reportes:crear` (`403 Forbidden`):**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/99999944-2000-4000-8000-000000000021/apoyo" \
  -H "Authorization: Bearer <TOKEN_CALLCENTER>" \
  -H "Content-Type: application/json" \
  -d '{"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"Se solicita motoniveladora adicional"}'
```

Respuesta real obtenida:

```json
{"message":"No cuenta con el permiso requerido: reportes:crear"}
```
`HTTP_STATUS:403`

4. **CP-H44-API-05 — Autorización de cuadrilla asignada (`403 Forbidden` por unidad ajena):**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/99999944-2000-4000-8000-000000000021/apoyo" \
  -H "Authorization: Bearer <TOKEN_DELEGADO_AJENO>" \
  -H "Content-Type: application/json" \
  -d '{"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"Se solicita motoniveladora adicional"}'
```

Respuesta real obtenida:

```json
{"message":"No tiene autorización para registrar solicitudes de apoyo sobre una misión asignada a otra unidad operativa."}
```
`HTTP_STATUS:403`

5. **CP-H44-API-06 y CP-H44-API-07 — Validación condicional de `detalle_apoyo_requerido` (`400 Bad Request`):**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/99999944-2000-4000-8000-000000000021/apoyo" \
  -H "Authorization: Bearer <TOKEN_DELEGADO_ASIGNADO>" \
  -H "Content-Type: application/json" \
  -d '{"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"agua"}'
```

Respuesta real obtenida:

```json
{"message":"Datos de entrada inválidos para la solicitud de apoyo adicional en terreno.","errors":[{"campo":"detalleApoyoRequerido","mensaje":"Debe especificar el detalle de apoyo requerido (mínimo 5 caracteres) cuando requiereApoyoAdicional es true."}]}
```
`HTTP_STATUS:400`

6. **CP-H44-API-10 — Restricción de estado `EN_CURSO` (`409 Conflict` en `DESPACHADA` y `404 Not Found`):**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/99999944-2000-4000-8000-000000000022/apoyo" \
  -H "Authorization: Bearer <TOKEN_DELEGADO_2>" \
  -H "Content-Type: application/json" \
  -d '{"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"Se solicita apoyo previo a llegada"}'
```

Respuesta real obtenida:

```json
{"message":"Solo es posible solicitar apoyo adicional en terreno cuando la misión está en estado 'EN_CURSO' (estado actual: 'DESPACHADA')."}
```
`HTTP_STATUS:409`

7. **CP-H44-API-11 — Primera solicitud de apoyo exitosa (`201 Created`):**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/99999944-2000-4000-8000-000000000021/apoyo" \
  -H "Authorization: Bearer <TOKEN_DELEGADO_ASIGNADO>" \
  -H "Content-Type: application/json" \
  -d '{"requiere_apoyo_adicional":true,"requiere_cuadrilla_adicional":true,"detalle_apoyo_requerido":"Se solicita motoniveladora y cuadrilla adicional de despeje"}'
```

Respuesta real obtenida:

```json
{"message":"Solicitud de apoyo adicional registrada y alertada al Centro de Mando exitosamente.","data":{"reporteId":"a9d9fc6c-e855-4fc5-a85a-8257ff43f40e","misionId":"99999944-2000-4000-8000-000000000021","misionCodigo":"MIS-QA-CURL-1","incidenteId":"99999944-2000-4000-8000-000000000001","requiereApoyoAdicional":true,"requiereCuadrillaAdicional":true,"detalleApoyoRequerido":"Se solicita motoniveladora y cuadrilla adicional de despeje","hito":{"id":"a820351b-aef7-446f-b0d6-219613be915c","misionId":"99999944-2000-4000-8000-000000000021","hito":"APOYO_SOLICITADO","descripcion":"Se solicita motoniveladora y cuadrilla adicional de despeje","registradoPorId":"99999944-2000-4000-8000-000000000011","latitud":null,"longitud":null,"creadoEn":"2026-12-06T04:26:50.027Z"},"alertaEmitida":true,"creadoEn":"2026-12-06T04:26:50.027Z"}}
```
`HTTP_STATUS:201`

8. **BUG-H44-API-01 — Segunda solicitud sobre la misma misión (`500 Internal Server Error`):**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/99999944-2000-4000-8000-000000000021/apoyo" \
  -H "Authorization: Bearer <TOKEN_DELEGADO_ASIGNADO>" \
  -H "Content-Type: application/json" \
  -d '{"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"Se requiere además camión aljibe de refuerzo"}'
```

Respuesta real obtenida:

```json
{"message":"Error interno del servidor al procesar la solicitud de apoyo adicional en terreno."}
```
`HTTP_STATUS:500`

9. **BUG-H44-API-03 — Aceptación sobre cuadrilla inactiva e incidente `RESUELTO` (`201 Created`):**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X POST "http://localhost:3001/api/misiones/99999944-2000-4000-8000-000000000024/apoyo" \
  -H "Authorization: Bearer <TOKEN_DELEGADO_ASIGNADO>" \
  -H "Content-Type: application/json" \
  -d '{"requiere_apoyo_adicional":true,"detalle_apoyo_requerido":"Solicitud sobre incidente ya resuelto"}'
```

Respuesta real obtenida (`INC-QA-H44-CURL2` en estado `RESUELTO`):

```json
{"message":"Solicitud de apoyo adicional registrada y alertada al Centro de Mando exitosamente.","data":{"reporteId":"056d57fc-49ea-48f0-b2ef-68ea5ae823d6","misionId":"99999944-2000-4000-8000-000000000024","misionCodigo":"MIS-QA-CURL-4","incidenteId":"99999944-2000-4000-8000-000000000002","requiereApoyoAdicional":true,"requiereCuadrillaAdicional":false,"detalleApoyoRequerido":"Solicitud sobre incidente ya resuelto","hito":{"id":"a9a140eb-718c-4d69-be72-3f4f741f0224","misionId":"99999944-2000-4000-8000-000000000024","hito":"APOYO_SOLICITADO","descripcion":"Solicitud sobre incidente ya resuelto","registradoPorId":"99999944-2000-4000-8000-000000000011","latitud":null,"longitud":null,"creadoEn":"2026-12-06T04:26:50.219Z"},"alertaEmitida":true,"creadoEn":"2026-12-06T04:26:50.219Z"}}
```
`HTTP_STATUS:201`

10. **BUG-H44-API-02 — Consulta Kanban conservando `apoyoSolicitado: true` sobre incidente `RESUELTO`:**

```bash
curl -sS -w "\nHTTP_STATUS:%{http_code}\n" \
  -X GET "http://localhost:3001/api/incidentes?busqueda=INC-QA-H44-CURL" \
  -H "Authorization: Bearer <TOKEN_ENCARGADO>"
```

Fragmento relevante de respuesta real obtenida (`200 OK`):

```json
{"id":"99999944-2000-4000-8000-000000000002","codigo":"INC-QA-H44-CURL2","estado":"RESUELTO","prioridad":"MEDIA","apoyoSolicitado":true,"requiereCuadrillaAdicional":false,"detalleApoyoRequerido":"Solicitud sobre incidente ya resuelto"}
```

11. **CP-H44-API-12 — Payload WebSocket verificado en sala `encargado` (`ws://localhost:3001/socket.io/?EIO=4&transport=websocket`):**

Tras autenticar con JWT (`40{"token":"..."}`) y suscribir sala (`42["join","encargado"]`), la emisión de `POST /api/misiones/{id}/apoyo` entregó al cliente `encargado`:

```json
{
  "event": "mision:apoyo_solicitado",
  "payload": {
    "reporteId": "22fee96b-be19-4285-9b38-3798e0400d88",
    "misionId": "99999944-1000-4000-8000-000000000021",
    "misionCodigo": "MIS-QA-H44-WS1",
    "incidenteId": "99999944-1000-4000-8000-000000000001",
    "incidenteCodigo": "INC-QA-H44-WS1",
    "cuadrillaId": "99999944-1000-4000-8000-000000000031",
    "cuadrillaNombre": "Cuadrilla QA WS 1",
    "evaluadorId": "99999944-1000-4000-8000-000000000011",
    "evaluadorNombre": "Delegado QA Uno",
    "requiereApoyoAdicional": true,
    "requiereCuadrillaAdicional": true,
    "detalleApoyoRequerido": "Se solicita retroexcavadora y segunda cuadrilla de despeje",
    "prioridadAlerta": "ALTA",
    "solicitadoEn": "2026-12-06T04:24:48.352Z"
  }
}
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (HU-44) | Cobertura en Repositorio `[api]` | Casos / Defectos Asociados | Estado |
|---|---|---|---|
| **CA-01:** Casilla destacada "Requiere apoyo adicional" en formulario de reporte de terreno PWA | UI corresponde al repositorio `sgrai-pwa`; API recibe y valida `requiere_apoyo_adicional` / `requiereApoyoAdicional` | `CP-H44-API-11`, `CP-H44-API-17`, `BUG-H44-API-05` | Parcial (Frontend fuera de alcance; observaciones OpenAPI en API) |
| **CA-02:** Campo condicional obligatorio "Detalle de apoyo requerido" (`detalle_apoyo_requerido >= 5` caracteres) | Validado condicionalmente en backend mediante Zod (camelCase y snake_case) | `CP-H44-API-06`, `CP-H44-API-07`, `CP-H44-API-08`, `BUG-H44-API-05` | Cumple validación runtime (OpenAPI incompleto) |
| **CA-03:** Persistencia en `reporte_terreno` de `requiere_apoyo_adicional` y `detalle_apoyo_requerido` | Migración `085`, `086` y `POST /api/misiones/[id]/apoyo` persisten correctamente la primera solicitud, pero colisionan en segunda solicitud | `CP-H44-API-01`, `CP-H44-API-11`, `CP-H44-API-16`, `BUG-H44-API-01`, `BUG-H44-API-03` | Con defecto crítico (`BUG-H44-API-01`) |
| **CA-04:** Emisión de alerta prioritaria en tiempo real hacia sala `encargado` del Centro de Mando | Evento `mision:apoyo_solicitado` entregado en sala `encargado` vía `POST /apoyo`; omitido al cerrar con apoyo vía `POST /cerrar` | `CP-H44-API-12`, `BUG-H44-API-04` | Con defecto medio (`BUG-H44-API-04`) |
| **CA-05:** Indicador "Apoyo Solicitado" en tarjeta del incidente del tablero Kanban | Campos `apoyoSolicitado`, `requiereCuadrillaAdicional` y `detalleApoyoRequerido` expuestos en Kanban y Detalle, pero permanecen bloqueados en `true` post-cierre o incidente resuelto | `CP-H44-API-13`, `CP-H44-API-14`, `CP-H44-API-15`, `CP-H44-API-18`, `BUG-H44-API-02` | Con defecto alto (`BUG-H44-API-02`) |
| **CA-06:** Exigencia de permiso RBAC `reportes:crear` en endpoint | Guard JWT activo + permiso `reportes:crear` + verificación de delegado de cuadrilla asignada | `CP-H44-API-02`, `CP-H44-API-03`, `CP-H44-API-04`, `CP-H44-API-05` | Aprobado |


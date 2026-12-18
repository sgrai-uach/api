# Auditoría QA y Casos de Prueba — HU-78: Cerrar Evento de Prevención

## 1. Resumen Ejecutivo

| Campo | Detalle |
|---|---|
| **Historia de Usuario** | HU-78 — Declarar concluido un evento de prevención al finalizar faenas de mitigación |
| **Actor Solicitante** | Encargado (habilitado adicionalmente para Administrador vía RBAC) |
| **Desarrollador Asignado** | `Jonaju1` |
| **Repositorio / Rama** | `sgrai-api` / `feature/H78-cerrar-evento-prevencion` |
| **Fecha / Hora de Auditoría** | `2026-12-17 21:48` (UTC-3) |
| **Base de Pruebas Utilizada** | PostgreSQL 16 + PostGIS (`sgrai_qa_h78` aislada, migraciones `001`–`101`, semillas `14/14`) + Redis `6001` |
| **Veredicto Técnico QA** | **NO APROBADO PARA MERGE — 5 Defectos Abiertos (`BUG-H78-API-01` a `BUG-H78-API-05`)** |

### Cobertura y Resultado Global

Durante la auditoría técnica de la historia **HU-78** sobre la rama `feature/H78-cerrar-evento-prevencion`, se verificaron la migración `101_evento_prevencion_cierre.ts`, los esquemas Zod, el contrato OpenAPI, la capa de servicio/repositorio, el route handler `POST /api/eventos-atp/prevencion/[id]/cerrar`, los canales Socket.io y el comportamiento en ejecución real contra PostgreSQL y Redis.

Los Criterios de Aceptación estrictamente visuales (`CA-01` acción `'Finalizar Mitigación'` en la vista de detalle y `CA-02` modal de confirmación con resumen de obras) pertenecen al repositorio cliente `sgrai-web`. En `sgrai-api` se evaluaron la persistencia atómica de cierre, restitución de herramientas e insumos, liberación de patrullas y cuadrillas (`CA-03`), notificaciones en tiempo real (`CA-04`), control de acceso RBAC, concurrencia y contrato OpenAPI.

| Métrica | Resultado Observado |
|---|---|
| **Casos Ejecutados / Auditados** | `23` (`5` defectos `ABIERTO` + `18` casos `APROBADO`) |
| **Defectos Críticos / Altos / Medios** | `1` Crítico (`BUG-H78-API-01`), `3` Altos (`02`, `03`, `05`), `1` Medio (`04`) |
| **Vitest Dirigido (`(H78)`)** | `3/3` archivos, `33/33` tests aprobados (con repositorio y Socket.io mockeados) |
| **Suite Completa Vitest** | `179/179` archivos, `1660/1660` tests aprobados |
| **Lint / Typegen / TypeScript / Build** | `npm run lint`, `npx next typegen`, `npx tsc --noEmit` y `npm run build` exitosos (código `0`, Next.js `16.3.4`, `34` rutas) |
| **Integración Real PostgreSQL + Socket.io** | Reproducción positiva de control de acceso, validaciones, concurrencia (`200` + `409`) y 5 defectos reales no cubiertos por mocks unitarios |
| **Estado frente a `origin/develop`** | `123` commits por detrás de `origin/develop` (`4` commits propios adelante; `git merge-tree` sin colisiones textuales, pero sin migraciones `092`–`095` y `100`) |

---

## 2. Registro Técnico de Defectos

### BUG-H78-API-01 — Incompatibilidad de estado `EN_CURSO` vs `EN_EJECUCION` bloquea el cierre tras flujo real de terreno (`HU-30 -> HU-36 -> HU-78`)

- **Estado:** `ABIERTO`
- **Severidad:** `CRÍTICA`
- **Módulo / Archivos afectados:**
  - `src/modules/misiones/mision.repository.ts` (`aceptarMisionPatrullaRepo`, líneas 2994–3005, y rama de aceptación para cuadrilla, líneas 2680–2899)
  - `src/modules/eventos-atp/evento-prevencion.service.ts` (`cerrarEventoPrevencionService`, líneas 1254–1258)
  - `src/modules/eventos-atp/evento-prevencion.repository.ts` (`cerrarEventoPrevencionEnBd`, línea 1224)
- **Descripción técnica:** Al crear un evento preventivo con despacho inmediato de patrulla (`POST /api/eventos-atp/prevencion`), el evento nace en `PLANIFICADA`. Cuando la patrulla acepta su misión preventiva (`POST /api/misiones/{id}/aceptar`), `aceptarMisionPatrullaRepo` actualiza `evento_prevencion.estado = 'EN_CURSO'`. Adicionalmente, cuando una cuadrilla acepta una misión de tipo `PREVENCION` (caso `PREV-2026-9002` / `MIS-2026-9002`), `evento_prevencion.estado` permanece en `'PLANIFICADA'`. En contraste, `cerrarEventoPrevencionService` y la actualización condicional del repositorio rechazan todo estado distinto a `'EN_EJECUCION'`.
- **Pasos para reproducir:**
  1. Crear evento con patrulla (`POST /api/eventos-atp/prevencion`) -> retorna `201 Created` con `estado: "PLANIFICADA"`.
  2. Aceptar la misión generada con la cuenta de la patrulla asignada (`POST /api/misiones/{misionId}/aceptar`) -> retorna `200 OK`; `evento_prevencion.estado` pasa a `'EN_CURSO'` en PostgreSQL.
  3. Invocar `POST /api/eventos-atp/prevencion/{id}/cerrar` con usuario `Encargado` o `Administrador`.
- **Resultado esperado:** El flujo operativo estándar de aceptación de misión en terreno debe habilitar al evento para su cierre en **HU-78**, permitiendo la transición atómica hacia `COMPLETADA`.
- **Resultado obtenido:** El endpoint responde `HTTP 409 Conflict` con `{"message":"Solo es posible finalizar un evento de prevención en estado EN_EJECUCION (estado actual: EN_CURSO)."}`, bloqueando el cierre operativo real.

---

### BUG-H78-API-02 — Sobrescritura de licencias/descansos a `disponible` y bloqueo persistente de `personal.disponible_terreno = false`

- **Estado:** `ABIERTO`
- **Severidad:** `ALTA`
- **Módulo / Archivos afectados:**
  - `src/modules/eventos-atp/evento-prevencion.repository.ts` (`actualizarEstadoPersonalLider`, líneas 71–94)
  - Referencia contrastada: `src/modules/eventos-atp/recuperacion.repository.ts` (líneas 390–392) y `src/modules/misiones/mision.repository.ts` (línea 1188)
- **Descripción técnica:** Al liberar personal al cierre de un evento preventivo, `actualizarEstadoPersonalLider(trx, usuarioId, "disponible")` actualiza `usuario.estado_operativo = 'disponible'` para todo miembro de la unidad sin filtrar `.where("estado_operativo", "=", "en_mision")`, sobrescribiendo estados administrativos legítimos (`licencia`, `descanso`). Adicionalmente, `actualizarEstadoPersonalLider` fija `personal.disponible_terreno = false` al pasar a `'en_mision'`, pero nunca lo restituye ni respeta la convención vigente donde `personal.disponible_terreno` representa aptitud médica/administrativa para terreno (verificada luego por `cuadrilla.service.ts` al conformar cuadrillas).
- **Pasos para reproducir:**
  1. Asignar `PV-H21-QA-01` al evento (`POST /api/eventos-atp/prevencion/{id}/recursos`): sus integrantes quedan con `personal.disponible_terreno = false`.
  2. Registrar estado `estado_operativo = 'licencia'` en `patrullero2.h21@valdivia.cl` (`b2100000-0000-4000-8000-000000000005`).
  3. Cerrar el evento (`POST /api/eventos-atp/prevencion/{id}/cerrar`).
  4. Consultar `usuario.estado_operativo` y `personal.disponible_terreno` en PostgreSQL.
- **Resultado esperado:** Solo debe volver a `'disponible'` el personal que estaba en `'en_mision'`, preservando `'licencia'`/`'descanso'`, y sin dejar `personal.disponible_terreno = false` como secuela operativa.
- **Resultado obtenido:** `patrullero2.h21@valdivia.cl` pasó erróneamente de `'licencia'` a `'disponible'` y ambos patrulleros permanecieron con `personal.disponible_terreno = false`.

---

### BUG-H78-API-03 — Payloads y salas WebSocket inconsistentes (`recurso:actualizado`, `punto_critico:actualizado`, duplicación y fuga anónima)

- **Estado:** `ABIERTO`
- **Severidad:** `ALTA`
- **Módulo / Archivos afectados:**
  - `src/modules/eventos-atp/evento-prevencion.service.ts` (`cerrarEventoPrevencionService`, líneas 1313 y 1590–1602)
  - `src/lib/socket/index.ts` (`emitirEventoASalas` líneas 201–218, `SALAS_MAPA_OPERATIVO` líneas 526–528, `emitirEventoPrevencionActualizado` líneas 614–621, `notificarPatrullaActualizada` línea 681)
- **Descripción técnica:** Se detectaron cinco desviaciones en la capa de tiempo real al ejecutar el cierre:
  1. `recurso:actualizado` se emite con la fila cruda de base de datos en `snake_case` (`id`, `es_individual`, `cantidad_inventario`, `cantidad_en_uso`, `cantidad_minima`), rompiendo el contrato en `camelCase` (`recursoId`, `esIndividual`, `cantidadInventario`, `cantidadEnUso`, `cantidadDisponible`, `cantidadMinima`, `actualizadoEn`) emitido por `asignarRecursosPrevencionService`.
  2. `punto_critico:actualizado` envía las coordenadas del evento (`eventoCerrado.latitud`/`longitud`) en vez de las del punto crítico (`puntoCritico.latitud`/`longitud`) y omite `tipoRiesgo`, `prioridad`, `activo` y `delegacionId`.
  3. `SALAS_MAPA_OPERATIVO` no incluye `sala:encargados`, por lo que clientes autenticados únicamente en `sala:encargados` reciben `0` eventos `punto_critico:actualizado`.
  4. `emitirEventoASalas` emite por cada sala sin deduplicar por `socket.id`, generando múltiples entregas a clientes del Centro de Mando suscritos a más de una sala operativa.
  5. `notificarPatrullaActualizada` realiza `(io as any).emit("patrulla:actualizada", payload)` a todos los sockets conectados, incluyendo conexiones no autenticadas cuyo `join` fue rechazado.
- **Resultado obtenido en prueba en vivo (`PREV-2026-9007`, evento en `-39.8501, -73.2411` sobre `PC-ANG-01` en `-39.8456, -73.2389`):**
  - `sockEnc` (unido solo a `sala:encargados`): `0` eventos `punto_critico:actualizado`.
  - `sockMulti` (unido a `sala:encargados`, `encargado`, `supervisor`, `administrador`, `mapa`, `patrulla:...`): recibió `prevencion:actualizada` (`4`), `recurso:actualizado` (`12`), `patrulla:actualizada` (`6`), `mision:actualizada` (`5`), `punto_critico:actualizado` (`4`).
  - `punto_critico:actualizado` entregó `"latitud":-39.8501,"longitud":-73.2411`.
  - `sockAnon` (sin JWT): recibió `patrulla:actualizada` (`1`).

---

### BUG-H78-API-04 — Degradación de activos individuales a `BAJO_STOCK`, falta de bloqueo `FOR UPDATE` en patrullas, baja lógica en recursos y omisión de telemetría

- **Estado:** `ABIERTO`
- **Severidad:** `MEDIA`
- **Módulo / Archivos afectados:**
  - `src/modules/eventos-atp/evento-prevencion.repository.ts` (`liberarRecursoIndividualPrevencion`, líneas 1026–1035; `obtenerRecursosParaBloqueo`, línea 127)
  - `src/modules/eventos-atp/evento-prevencion.service.ts` (`cerrarEventoPrevencionService`, líneas 1152–1159 y 1412)
  - `src/modules/eventos-atp/evento-prevencion.schema.ts` (líneas 599, 643–653, 729)
- **Descripción técnica:**
  1. Para activos individuales con `cantidad_inventario = 1` y `cantidad_minima = 1` (como vehículos patrulla), `disponible <= cantidadMinima` evalúa `1 <= 1` y degrada el activo a `BAJO_STOCK` tras su restitución en lugar de `DISPONIBLE` (contrario a `recurso.utils.ts`).
  2. `cerrarEventoPrevencionService` consulta las patrullas con `repo.buscarPatrullaPorId` sin `FOR UPDATE` ni orden canónico en el recorrido de patrullas/cuadrillas, exponiendo condiciones de carrera con despachos simultáneos y deadlocks cruzados.
  3. `obtenerRecursosParaBloqueo` no filtra `eliminado_en IS NULL`, permitiendo mutar a `DISPONIBLE` un recurso dado de baja lógica.
  4. Al liberar patrullas o cuadrillas no se invoca `detenerTelemetriaUnidadService`.
  5. El esquema no normaliza a minúsculas (`.toLowerCase()`) los `recursoId` de `consumos`, y la respuesta expone `patrullaLiberada` singular aunque un evento pueda asociar múltiples misiones preventivas.
- **Resultado obtenido en vivo:** Al cerrar `PREV-2026-9001`, el vehículo individual `Camioneta Toyota Hilux 4x4 Patrulla Norte (Patente: TH-81-22)` (`b1000000-0000-4000-8000-000000000001`, `cantidad_inventario: 1`, `cantidad_minima: 1`) quedó con `cantidadEnUso: 0` y `estadoRecurso: "BAJO_STOCK"`. Asimismo, un recurso con `eliminado_en != null` (`d2100000-0000-4000-8000-000000000006`) fue mutado sin bloqueo a `DISPONIBLE`.

---

### BUG-H78-API-05 — Desfase de rama respecto a `origin/develop`, contrato OpenAPI incompleto, diccionario BD sin actualizar y ausencia de tests de repositorio

- **Estado:** `ABIERTO`
- **Severidad:** `ALTA`
- **Módulo / Archivos afectados:**
  - `src/lib/openapi/index.ts` (línea 2804)
  - `src/app/openapi.json/__tests__/route.test.ts`
  - `docs/database/README.md` (líneas 654–685)
  - Rama Git `feature/H78-cerrar-evento-prevencion`
- **Descripción técnica:**
  1. La rama acumula `123` commits de desfase respecto a `origin/develop` (ausentes migraciones `092`–`095`, `100_cierre_caso_social.ts` y pruebas OpenAPI recientes).
  2. En `src/lib/openapi/index.ts`, la especificación `requestBody` de `/api/eventos-atp/prevencion/{id}/cerrar` omite `required: true`, pese a que el endpoint exige JSON con `resumenCierre` (devolviendo `400` si falta).
  3. `src/app/openapi.json/__tests__/route.test.ts` carece de aserciones de regresión para la ruta y sus esquemas `CerrarEventoPrevencionInput`/`CerrarEventoPrevencionResponse`.
  4. `docs/database/README.md` no documenta las nuevas columnas introducidas por la migración `101` ni el estado operativo `EN_EJECUCION`.
  5. No existe `evento-prevencion.cerrar.repository.test.ts` ejecutando consultas reales sobre Kysely/PostgreSQL.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| BUG-H78-API-01 | Bloqueo de cierre tras flujo real HU-30 -> HU-36 (estado EN_CURSO vs EN_EJECUCION) | Funcional / Flujo E2E | Integración | Crítica | Servidor activo con BD migrada y patrulla DISPONIBLE; evento creado con despacho inmediato (PLANIFICADA) | `POST /api/eventos-atp/prevencion` + `POST /api/misiones/{misionId}/aceptar` + `POST /api/eventos-atp/prevencion/{id}/cerrar` con `Authorization: Bearer <Encargado>` y `{"resumenCierre":"Intento de cierre tras aceptacion de mision en terreno."}` | El evento aceptado en terreno queda habilitado para cierre atómico en `COMPLETADA` (200 OK) | `POST /aceptar` deja `evento_prevencion.estado='EN_CURSO'` y `/cerrar` responde `409 Conflict` (`estado actual: EN_CURSO`) | ABIERTO | 2026-12-17 21:38 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| BUG-H78-API-02 | Sobrescritura de licencia a disponible y secuela personal.disponible_terreno = false | Integridad BD / Regresión | Integración | Alta | Evento `EN_EJECUCION` con `PV-H21-QA-01` asignada (`disponible_terreno=false`) e integrante en `'licencia'` | `POST /api/eventos-atp/prevencion/{id}/cerrar` con `Authorization: Bearer <Encargado>`, `resumenCierre` válido y `consumos` de granel | Solo integrantes en `'en_mision'` vuelven a `'disponible'`; se respeta `'licencia'` y no queda bloqueado `disponible_terreno=false` | `patrullero2.h21@valdivia.cl` sobrescrito a `'disponible'` y ambos patrulleros persisten con `disponible_terreno=false` | ABIERTO | 2026-12-17 21:39 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| BUG-H78-API-03 | Inconsistencia WebSocket (snake_case, coordenadas de punto crítico, sala:encargados, duplicación y canal anónimo) | Tiempo Real / Seguridad | Integración | Alta | Clientes Socket.io conectados (`sockEnc` en `sala:encargados`, `sockMulti` en varias salas, `sockAnon` sin JWT); evento sobre `PC-ANG-01` con coords distintas | `POST /api/eventos-atp/prevencion/{id}/cerrar` sobre evento en `-39.8501,-73.2411` vinculado a `PC-ANG-01` (`-39.8456,-73.2389`) | Emisión en `camelCase`, coords del punto crítico en `punto_critico:actualizado`, entrega única a `sala:encargados` y bloqueo total a anónimos | `recurso:actualizado` en `snake_case`, coords del evento en `punto_critico:actualizado`, `0` eventos en `sockEnc`, hasta `12` duplicados en `sockMulti` y fuga a `sockAnon` | ABIERTO | 2026-12-17 21:40 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| BUG-H78-API-04 | Degradación de activo individual a BAJO_STOCK (`cantidad_minima=1`) y recurso eliminado lógicamente mutado sin bloqueo | Integridad Inventario | Integración | Media | Evento `PREV-2026-9001` (`EN_EJECUCION`) con vehículo `b1000000-...0001` (`es_individual=true`, `inv=1`, `min=1`) y caso con recurso `eliminado_en!=null` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar` con `Authorization: Bearer <Admin>` | Activo individual íntegro vuelve a estado `DISPONIBLE` y recursos eliminados lógicamente no son mutados | Vehículo retornado con `cantidadEnUso=0` y `estadoRecurso='BAJO_STOCK'`; recurso soft-deleted mutado a `DISPONIBLE` | ABIERTO | 2026-12-17 21:41 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| BUG-H78-API-05 | Desfase 123 commits vs origin/develop, OpenAPI `requestBody.required` omitido y `docs/database/README.md` desactualizado | Contrato / Documentación | Sistema | Alta | Repositorio en rama `feature/H78-cerrar-evento-prevencion` y servidor exponiendo `GET /openapi.json` | `git rev-list --left-right --count origin/develop...HEAD` y `GET /openapi.json` (`/api/eventos-atp/prevencion/{id}/cerrar`) | Rama sincronizada con `origin/develop`, `requestBody.required=true`, tests OpenAPI y diccionario BD actualizados | Rama `123` commits atrás, `requestBody.required` ausente en OpenAPI, 0 aserciones en `route.test.ts` y `README.md` sin columnas de migración `101` | ABIERTO | 2026-12-17 21:46 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| CP-H78-API-01 | Ejecución limpia y rollback idempotente de migración `101_evento_prevencion_cierre` | Esquema BD | Unitaria | Alta | BD PostgreSQL de pruebas disponible y entorno Vitest configurado | `npx vitest run src/lib/db/migrations/__tests__/101_evento_prevencion_cierre.test.ts` y `npm run db:migrate` | Columnas `cerrado_por_id`, `observaciones_cierre`, `fecha_cierre`, `cantidad_consumida`, `cantidad_devuelta`, `devuelto_en`, CHECKs y permiso `prevencion:eventos:cerrar` creados y reversibles | `4/4` tests unitarios aprobados y migración `001`–`101` aplicada sin errores en `sgrai_qa_h78` | APROBADO | 2026-12-17 21:35 | N/A | feat(db): agregar migracion 101 de cierre de evento de prevencion y permiso prevencion:eventos:cerrar (H78) |
| CP-H78-API-02 | Rechazo de autenticación sin cabecera Bearer o con JWT inválido (`401 Unauthorized`) | Seguridad | Integración | Crítica | API operativa en `:3001` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar` sin cabecera `Authorization` y con token `invalid.jwt.token` | Respuesta `401 Unauthorized` bloqueando acceso anónimo o corrupto | `401` (`Se requiere cabecera de autenticación Authorization: Bearer <token>.` y `Token de sesión inválido o expirado.`) | APROBADO | 2026-12-17 21:48 | N/A | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-03 | Validación RBAC para roles sin permiso `prevencion:eventos:cerrar` (`403 Forbidden`) | Seguridad / RBAC | Integración | Crítica | Tokens válidos de `Call Center`, `Supervisor`, `Patrulla` y `Delegado` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar` con JWT de cada rol no autorizado | Respuesta `403 Forbidden` indicando ausencia del permiso `prevencion:eventos:cerrar` | `403 Forbidden` (`No cuenta con el permiso requerido: prevencion:eventos:cerrar`) en los 4 perfiles | APROBADO | 2026-12-17 21:48 | N/A | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-04 | Autorización RBAC válida para `Encargado` y `Administrador` | Seguridad / RBAC | Integración | Alta | Tokens válidos de `encargado@valdivia.cl` y `admin@valdivia.cl`; eventos en estado `EN_EJECUCION` | `POST /api/eventos-atp/prevencion/{id}/cerrar` con JWT de Encargado y Administrador y payload válido | Cierre autorizado con respuesta `200 OK` | Ambos roles autorizados correctamente y ejecutaron cierres `200 OK` | APROBADO | 2026-12-17 21:41 | N/A | feat(db): agregar migracion 101 de cierre de evento de prevencion y permiso prevencion:eventos:cerrar (H78) |
| CP-H78-API-05 | Validación de parámetro `:id` no UUID (`400 Bad Request`) | Validación Entrada | Integración | Media | Token `Encargado` válido | `POST /api/eventos-atp/prevencion/no-es-uuid/cerrar` con `Authorization: Bearer <Encargado>` y payload válido | Respuesta `400 Bad Request` con error en campo `id` | `400 Bad Request` (`El identificador del evento de prevención no es un UUID válido.`) | APROBADO | 2026-12-17 21:48 | N/A | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-06 | Validación de body ausente, JSON malformado, arreglo JSON y `resumenCierre` menor a 10 caracteres | Validación Entrada | Integración | Alta | Token `Encargado` válido | Payloads `{malformed`, `[1,2,3]`, `{"resumenCierre":"Corto"}` y `{"resumenCierre":"     abc     "}` sobre `/cerrar` | Respuestas `400 Bad Request` rechazando formato o longitud insuficiente tras `.trim()` | `400 Bad Request` en los 4 casos (`El cuerpo de la solicitud...` y `El resumen de cierre debe tener al menos 10 caracteres`) | APROBADO | 2026-12-17 21:37 | N/A | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-07 | Validación de `consumos` duplicados y negativos en esquema Zod (`400 Bad Request`) | Validación Entrada | Integración | Media | Token `Encargado` válido | `consumos` con mismo `recursoId` repetido y caso separado con `cantidadConsumida: -1` | Respuesta `400 Bad Request` en ambos casos antes de mutar BD | `400 Bad Request` rechazando duplicados y valores negativos | APROBADO | 2026-12-17 21:37 | N/A | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-08 | Rechazo de evento inexistente y evento con baja lógica `eliminado_en` (`404 Not Found`) | Funcional / Negocio | Integración | Alta | Token `Encargado` válido; evento `PREV-2026-9005` marcado con `eliminado_en=NOW()` | `POST /cerrar` contra `99999999-9999-4999-8999-999999999999` y contra `81000000-0000-4000-8000-000000000005` | Respuesta `404 Not Found` (`El evento de prevención indicado no fue encontrado.`) | Ambos devolvieron `404 Not Found` con el mensaje esperado | APROBADO | 2026-12-17 21:48 | N/A | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-09 | Bloqueo de transición desde estados inválidos (`PLANIFICADA`, `COMPLETADA`, `CANCELADA`) y re-cierre (`409 Conflict`) | Reglas de Negocio | Integración | Crítica | Eventos semilla en estado `PLANIFICADA`, `COMPLETADA`, `CANCELADA` y evento recién cerrado | `POST /api/eventos-atp/prevencion/{id}/cerrar` con payload válido en cada estado | Respuesta `409 Conflict` preservando el estado previo en BD | `409 Conflict` con estado actual reportado en cada intento | APROBADO | 2026-12-17 21:48 | N/A | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-10 | Rechazo de consumo mayor a cantidad asignada en recurso a granel (`400 Bad Request`) | Reglas de Negocio | Integración | Alta | Evento `EN_EJECUCION` con `Sacos de Arena EST` (`cantidad_asignada=5`) | `{"resumenCierre":"Consumo excede lo asignado.","consumos":[{"recursoId":"e1e10000-0000-4000-8000-000000000010","cantidadConsumida":9}]}` | Respuesta `400 Bad Request` sin modificar inventarios | `400 Bad Request`: `La cantidad consumida (9) para "Sacos de Arena EST" supera la cantidad asignada (5).` | APROBADO | 2026-12-17 21:48 | N/A | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-11 | Rechazo de consumo > 0 sobre activo individual y de recurso no asignado al evento (`400 Bad Request`) | Reglas de Negocio | Integración | Alta | Evento `EN_EJECUCION` con `Motobomba Caudal 4 pulgadas` (`es_individual=true`) | `consumos` con `cantidadConsumida: 1` sobre la motobomba y otro intento con `recursoId` ajeno `...0009` | Respuesta `400 Bad Request` exigiendo restitución íntegra o rechazando recurso ajeno | `400 Bad Request` exacto en ambos escenarios sin alterar BD | APROBADO | 2026-12-17 21:48 | N/A | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-12 | Cierre exitoso Happy Path: restitución parcial de granel, consumo total por omisión e integridad de activo individual | Funcional / Integridad BD | Integración | Crítica | Evento `EN_EJECUCION` con `Sacos de Arena EST` (`10`), `Motosierras de despeje EST` (`5`), `Motobomba Caudal 4 pulgadas` (`1`) y `PV-H21-QA-01` | `POST /cerrar` enviando `consumos: [{"recursoId":"...0010","cantidadConsumida":6}]` (omitiendo Motosierras) | Evento `COMPLETADA`, `Sacos` devuelve `4` (`inv=494`, `en_uso` `-10`), `Motosierras` asumido consumo `5` (`inv=9`, `en_uso` `-5`), `Motobomba` íntegra (`en_uso=0`, `DISPONIBLE`) | `200 OK` y balances verificados en `recurso`, `evento_prevencion_recurso` (`cantidad_consumida`, `cantidad_devuelta`, `devuelto_en`), `mision` (`COMPLETADA`) y `mision_hito` (`MITIGACION_CONCLUIDA`) | APROBADO | 2026-12-17 21:40 | N/A | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-13 | Persistencia de metadatos de cierre en consulta de detalle (`GET /api/eventos-atp/prevencion/[id]`) | Funcional / Contrato | Integración | Alta | Evento recién cerrado mediante `POST /cerrar` | `GET /api/eventos-atp/prevencion/{id}` con `Authorization: Bearer <Encargado>` | Respuesta `200 OK` exponiendo `estado='COMPLETADA'`, `fechaCierre`, `observacionesCierre` y `cerradoPorId` | `200 OK` con los 4 atributos persistidos y serializados correctamente | APROBADO | 2026-12-17 21:40 | N/A | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-14 | Control de concurrencia ante cierres simultáneos (`Promise.all` con bloqueo `FOR UPDATE`) | Concurrencia / Atomicidad | Integración | Crítica | Evento `EN_EJECUCION` único y dos peticiones simultáneas `POST /cerrar` | `Promise.all([POST /cerrar, POST /cerrar])` con `Authorization: Bearer <Encargado>` y payload válido | Exactamente una solicitud responde `200 OK` y la otra `409 Conflict`, sin doble restitución | `1x HTTP 200 OK` y `1x HTTP 409 Conflict`; restitución aplicada exactamente una vez en PostgreSQL | APROBADO | 2026-12-17 21:40 | N/A | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-15 | Liberación de cuadrilla operativa (`CUADRILLA`) y regreso de delegado a `'disponible'` | Funcional / Integridad BD | Integración | Alta | Evento `PREV-2026-9002` en `EN_EJECUCION` con `Cuadrilla EST Vías y Despeje Urbano` en `EN_MISION` y delegado en `'en_mision'` | `POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/cerrar` con `Authorization: Bearer <Encargado>` | Cuadrilla transiciona a `DISPONIBLE`, misión `MIS-2026-9002` a `COMPLETADA` y delegado a `'disponible'` | `200 OK` con `cuadrillasLiberadas` en `DISPONIBLE`, `misionesCerradas` con `MIS-2026-9002` y delegado en `'disponible'` | APROBADO | 2026-12-17 21:41 | N/A | feat(api): implementar cierre transaccional de evento de prevencion (H78) |
| CP-H78-API-16 | Protección de recursos `EN_MANTENCION` y de unidades con otras misiones activas simultáneas | Reglas de Negocio | Integración | Alta | Activo `d2100000-...0005` en `EN_MANTENCION` asignado al evento; patrulla `PV-H21-QA-02` / `PV-CENTRO-01` con otra misión activa (`MIS-QA-CONC-99` / `MIS-2026-0101`) | `POST /api/eventos-atp/prevencion/{id}/cerrar` sobre eventos con esas dependencias activas | El recurso en `EN_MANTENCION` mantiene su estado (`en_uso=0`) y la unidad con misión concurrente NO pasa a `DISPONIBLE` (`patrullaLiberada: null`) | Comportamiento verificado en PostgreSQL (`EN_MANTENCION` preservado y `PV-H21-QA-02`/`PV-CENTRO-01` retenidas en `EN_PREVENCION` con `patrullaLiberada: null`) | APROBADO | 2026-12-17 21:42 | N/A | test(api): cubrir restitucion de recursos, liberacion de unidades y cierre de prevencion (H78) |
| CP-H78-API-17 | Ejecución de pruebas automatizadas dirigidas de HU-78 (`migración`, `servicio` y `route handler`) | Regresión / Unitaria | Unitaria | Alta | Entorno Node/Vitest instalado | `npm test -- -t "(H78)"` | Ejecución completa sin fallos ni advertencias bloqueantes | `3` archivos (`101_evento_prevencion_cierre.test.ts`, `evento-prevencion.cerrar.service.test.ts`, `cerrar/__tests__/route.test.ts`), `33/33` tests aprobados | APROBADO | 2026-12-17 21:47 | N/A | test(api): cubrir restitucion de recursos, liberacion de unidades y cierre de prevencion (H78) |
| CP-H78-API-18 | Verificación estática integral y build de producción (`lint`, `typegen`, `tsc`, `build` y suite completa Vitest) | Calidad Estática / Build | Sistema | Alta | Dependencias instaladas en el repositorio | `npm test && npm run lint && npx next typegen && npx tsc --noEmit && npm run build` | Todas las herramientas concluyen con código `0` y el route `/api/eventos-atp/prevencion/[id]/cerrar` compila | `179/179` archivos (`1660/1660` tests), ESLint, `next typegen`, `tsc --noEmit` y `next build` (`34/34` páginas) aprobados | APROBADO | 2026-12-17 21:47 | N/A | docs(api): documentar endpoint y casos de prueba de cierre de prevencion (H78) |

---

## 4. Bloque TSV Consolidado

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H78-API-01	Bloqueo de cierre tras flujo real HU-30 -> HU-36 (estado EN_CURSO vs EN_EJECUCION)	Funcional / Flujo E2E	Integración	Crítica	Servidor activo con BD migrada y patrulla DISPONIBLE; evento creado con despacho inmediato (PLANIFICADA)	POST /api/eventos-atp/prevencion + POST /api/misiones/{misionId}/aceptar + POST /api/eventos-atp/prevencion/{id}/cerrar con Authorization Bearer Encargado y resumenCierre válido	El evento aceptado en terreno queda habilitado para cierre atómico en COMPLETADA (200 OK)	POST /aceptar deja evento_prevencion.estado='EN_CURSO' y /cerrar responde 409 Conflict (estado actual: EN_CURSO)	ABIERTO	2026-12-17 21:38	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H78-API-02	Sobrescritura de licencia a disponible y secuela personal.disponible_terreno = false	Integridad BD / Regresión	Integración	Alta	Evento EN_EJECUCION con PV-H21-QA-01 asignada (disponible_terreno=false) e integrante en 'licencia'	POST /api/eventos-atp/prevencion/{id}/cerrar con Authorization Bearer Encargado, resumenCierre válido y consumos de granel	Solo integrantes en 'en_mision' vuelven a 'disponible'; se respeta 'licencia' y no queda bloqueado disponible_terreno=false	patrullero2.h21@valdivia.cl sobrescrito a 'disponible' y ambos patrulleros persisten con disponible_terreno=false	ABIERTO	2026-12-17 21:39	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H78-API-03	Inconsistencia WebSocket (snake_case, coordenadas de punto crítico, sala:encargados, duplicación y canal anónimo)	Tiempo Real / Seguridad	Integración	Alta	Clientes Socket.io conectados (sockEnc en sala:encargados, sockMulti en varias salas, sockAnon sin JWT); evento sobre PC-ANG-01 con coords distintas	POST /api/eventos-atp/prevencion/{id}/cerrar sobre evento en -39.8501,-73.2411 vinculado a PC-ANG-01 (-39.8456,-73.2389)	Emisión en camelCase, coords del punto crítico en punto_critico:actualizado, entrega única a sala:encargados y bloqueo total a anónimos	recurso:actualizado en snake_case, coords del evento en punto_critico:actualizado, 0 eventos en sockEnc, hasta 12 duplicados en sockMulti y fuga a sockAnon	ABIERTO	2026-12-17 21:40	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H78-API-04	Degradación de activo individual a BAJO_STOCK (cantidad_minima=1) y recurso eliminado lógicamente mutado sin bloqueo	Integridad Inventario	Integración	Media	Evento PREV-2026-9001 (EN_EJECUCION) con vehículo b1000000-...0001 (es_individual=true, inv=1, min=1) y caso con recurso eliminado_en!=null	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar con Authorization Bearer Admin	Activo individual íntegro vuelve a estado DISPONIBLE y recursos eliminados lógicamente no son mutados	Vehículo retornado con cantidadEnUso=0 y estadoRecurso='BAJO_STOCK'; recurso soft-deleted mutado a DISPONIBLE	ABIERTO	2026-12-17 21:41	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H78-API-05	Desfase 123 commits vs origin/develop, OpenAPI requestBody.required omitido y docs/database/README.md desactualizado	Contrato / Documentación	Sistema	Alta	Repositorio en rama feature/H78-cerrar-evento-prevencion y servidor exponiendo GET /openapi.json	git rev-list --left-right --count origin/develop...HEAD y GET /openapi.json (/api/eventos-atp/prevencion/{id}/cerrar)	Rama sincronizada con origin/develop, requestBody.required=true, tests OpenAPI y diccionario BD actualizados	Rama 123 commits atrás, requestBody.required ausente en OpenAPI, 0 aserciones en route.test.ts y README.md sin columnas de migración 101	ABIERTO	2026-12-17 21:46	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H78-API-01	Ejecución limpia y rollback idempotente de migración 101_evento_prevencion_cierre	Esquema BD	Unitaria	Alta	BD PostgreSQL de pruebas disponible y entorno Vitest configurado	npx vitest run src/lib/db/migrations/__tests__/101_evento_prevencion_cierre.test.ts y npm run db:migrate	Columnas cerrado_por_id, observaciones_cierre, fecha_cierre, cantidad_consumida, cantidad_devuelta, devuelto_en, CHECKs y permiso prevencion:eventos:cerrar creados y reversibles	4/4 tests unitarios aprobados y migración 001–101 aplicada sin errores en sgrai_qa_h78	APROBADO	2026-12-17 21:35	N/A	feat(db): agregar migracion 101 de cierre de evento de prevencion y permiso prevencion:eventos:cerrar (H78)
CP-H78-API-02	Rechazo de autenticación sin cabecera Bearer o con JWT inválido (401 Unauthorized)	Seguridad	Integración	Crítica	API operativa en :3001	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar sin cabecera Authorization y con token invalid.jwt.token	Respuesta 401 Unauthorized bloqueando acceso anónimo o corrupto	401 (Se requiere cabecera de autenticación Authorization: Bearer <token>. y Token de sesión inválido o expirado.)	APROBADO	2026-12-17 21:48	N/A	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-03	Validación RBAC para roles sin permiso prevencion:eventos:cerrar (403 Forbidden)	Seguridad / RBAC	Integración	Crítica	Tokens válidos de Call Center, Supervisor, Patrulla y Delegado	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar con JWT de cada rol no autorizado	Respuesta 403 Forbidden indicando ausencia del permiso prevencion:eventos:cerrar	403 Forbidden (No cuenta con el permiso requerido: prevencion:eventos:cerrar) en los 4 perfiles	APROBADO	2026-12-17 21:48	N/A	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-04	Autorización RBAC válida para Encargado y Administrador	Seguridad / RBAC	Integración	Alta	Tokens válidos de encargado@valdivia.cl y admin@valdivia.cl; eventos en estado EN_EJECUCION	POST /api/eventos-atp/prevencion/{id}/cerrar con JWT de Encargado y Administrador y payload válido	Cierre autorizado con respuesta 200 OK	Ambos roles autorizados correctamente y ejecutaron cierres 200 OK	APROBADO	2026-12-17 21:41	N/A	feat(db): agregar migracion 101 de cierre de evento de prevencion y permiso prevencion:eventos:cerrar (H78)
CP-H78-API-05	Validación de parámetro :id no UUID (400 Bad Request)	Validación Entrada	Integración	Media	Token Encargado válido	POST /api/eventos-atp/prevencion/no-es-uuid/cerrar con Authorization Bearer Encargado y payload válido	Respuesta 400 Bad Request con error en campo id	400 Bad Request (El identificador del evento de prevención no es un UUID válido.)	APROBADO	2026-12-17 21:48	N/A	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-06	Validación de body ausente, JSON malformado, arreglo JSON y resumenCierre menor a 10 caracteres	Validación Entrada	Integración	Alta	Token Encargado válido	Payloads {malformed, [1,2,3], {"resumenCierre":"Corto"} y {"resumenCierre":"     abc     "} sobre /cerrar	Respuestas 400 Bad Request rechazando formato o longitud insuficiente tras .trim()	400 Bad Request en los 4 casos (El cuerpo de la solicitud... y El resumen de cierre debe tener al menos 10 caracteres)	APROBADO	2026-12-17 21:37	N/A	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-07	Validación de consumos duplicados y negativos en esquema Zod (400 Bad Request)	Validación Entrada	Integración	Media	Token Encargado válido	consumos con mismo recursoId repetido y caso separado con cantidadConsumida: -1	Respuesta 400 Bad Request en ambos casos antes de mutar BD	400 Bad Request rechazando duplicados y valores negativos	APROBADO	2026-12-17 21:37	N/A	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-08	Rechazo de evento inexistente y evento con baja lógica eliminado_en (404 Not Found)	Funcional / Negocio	Integración	Alta	Token Encargado válido; evento PREV-2026-9005 marcado con eliminado_en=NOW()	POST /cerrar contra 99999999-9999-4999-8999-999999999999 y contra 81000000-0000-4000-8000-000000000005	Respuesta 404 Not Found (El evento de prevención indicado no fue encontrado.)	Ambos devolvieron 404 Not Found con el mensaje esperado	APROBADO	2026-12-17 21:48	N/A	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-09	Bloqueo de transición desde estados inválidos (PLANIFICADA, COMPLETADA, CANCELADA) y re-cierre (409 Conflict)	Reglas de Negocio	Integración	Crítica	Eventos semilla en estado PLANIFICADA, COMPLETADA, CANCELADA y evento recién cerrado	POST /api/eventos-atp/prevencion/{id}/cerrar con payload válido en cada estado	Respuesta 409 Conflict preservando el estado previo en BD	409 Conflict con estado actual reportado en cada intento	APROBADO	2026-12-17 21:48	N/A	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-10	Rechazo de consumo mayor a cantidad asignada en recurso a granel (400 Bad Request)	Reglas de Negocio	Integración	Alta	Evento EN_EJECUCION con Sacos de Arena EST (cantidad_asignada=5)	{"resumenCierre":"Consumo excede lo asignado.","consumos":[{"recursoId":"e1e10000-0000-4000-8000-000000000010","cantidadConsumida":9}]}	Respuesta 400 Bad Request sin modificar inventarios	400 Bad Request: La cantidad consumida (9) para "Sacos de Arena EST" supera la cantidad asignada (5).	APROBADO	2026-12-17 21:48	N/A	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-11	Rechazo de consumo > 0 sobre activo individual y de recurso no asignado al evento (400 Bad Request)	Reglas de Negocio	Integración	Alta	Evento EN_EJECUCION con Motobomba Caudal 4 pulgadas (es_individual=true)	consumos con cantidadConsumida: 1 sobre la motobomba y otro intento con recursoId ajeno ...0009	Respuesta 400 Bad Request exigiendo restitución íntegra o rechazando recurso ajeno	400 Bad Request exacto en ambos escenarios sin alterar BD	APROBADO	2026-12-17 21:48	N/A	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-12	Cierre exitoso Happy Path: restitución parcial de granel, consumo total por omisión e integridad de activo individual	Funcional / Integridad BD	Integración	Crítica	Evento EN_EJECUCION con Sacos de Arena EST (10), Motosierras de despeje EST (5), Motobomba Caudal 4 pulgadas (1) y PV-H21-QA-01	POST /cerrar enviando consumos de Sacos=6 (omitiendo Motosierras)	Evento COMPLETADA, Sacos devuelve 4 (inv=494, en_uso -10), Motosierras asumido consumo 5 (inv=9, en_uso -5), Motobomba íntegra (en_uso=0, DISPONIBLE)	200 OK y balances verificados en recurso, evento_prevencion_recurso, mision (COMPLETADA) y mision_hito (MITIGACION_CONCLUIDA)	APROBADO	2026-12-17 21:40	N/A	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-13	Persistencia de metadatos de cierre en consulta de detalle (GET /api/eventos-atp/prevencion/[id])	Funcional / Contrato	Integración	Alta	Evento recién cerrado mediante POST /cerrar	GET /api/eventos-atp/prevencion/{id} con Authorization Bearer Encargado	Respuesta 200 OK exponiendo estado='COMPLETADA', fechaCierre, observacionesCierre y cerradoPorId	200 OK con los 4 atributos persistidos y serializados correctamente	APROBADO	2026-12-17 21:40	N/A	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-14	Control de concurrencia ante cierres simultáneos (Promise.all con bloqueo FOR UPDATE)	Concurrencia / Atomicidad	Integración	Crítica	Evento EN_EJECUCION único y dos peticiones simultáneas POST /cerrar	Promise.all([POST /cerrar, POST /cerrar]) con Authorization Bearer Encargado y payload válido	Exactamente una solicitud responde 200 OK y la otra 409 Conflict, sin doble restitución	1x HTTP 200 OK y 1x HTTP 409 Conflict; restitución aplicada exactamente una vez en PostgreSQL	APROBADO	2026-12-17 21:40	N/A	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-15	Liberación de cuadrilla operativa (CUADRILLA) y regreso de delegado a 'disponible'	Funcional / Integridad BD	Integración	Alta	Evento PREV-2026-9002 en EN_EJECUCION con Cuadrilla EST Vías y Despeje Urbano en EN_MISION y delegado en 'en_mision'	POST /api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000002/cerrar con Authorization Bearer Encargado	Cuadrilla transiciona a DISPONIBLE, misión MIS-2026-9002 a COMPLETADA y delegado a 'disponible'	200 OK con cuadrillasLiberadas en DISPONIBLE, misionesCerradas con MIS-2026-9002 y delegado en 'disponible'	APROBADO	2026-12-17 21:41	N/A	feat(api): implementar cierre transaccional de evento de prevencion (H78)
CP-H78-API-16	Protección de recursos EN_MANTENCION y de unidades con otras misiones activas simultáneas	Reglas de Negocio	Integración	Alta	Activo d2100000-...0005 en EN_MANTENCION asignado al evento; patrulla PV-H21-QA-02 / PV-CENTRO-01 con otra misión activa	POST /api/eventos-atp/prevencion/{id}/cerrar sobre eventos con esas dependencias activas	El recurso en EN_MANTENCION mantiene su estado (en_uso=0) y la unidad con misión concurrente NO pasa a DISPONIBLE (patrullaLiberada: null)	Comportamiento verificado en PostgreSQL (EN_MANTENCION preservado y PV-H21-QA-02/PV-CENTRO-01 retenidas en EN_PREVENCION con patrullaLiberada: null)	APROBADO	2026-12-17 21:42	N/A	test(api): cubrir restitucion de recursos, liberacion de unidades y cierre de prevencion (H78)
CP-H78-API-17	Ejecución de pruebas automatizadas dirigidas de HU-78 (migración, servicio y route handler)	Regresión / Unitaria	Unitaria	Alta	Entorno Node/Vitest instalado	npm test -- -t "(H78)"	Ejecución completa sin fallos ni advertencias bloqueantes	3 archivos (101_evento_prevencion_cierre.test.ts, evento-prevencion.cerrar.service.test.ts, cerrar/__tests__/route.test.ts), 33/33 tests aprobados	APROBADO	2026-12-17 21:47	N/A	test(api): cubrir restitucion de recursos, liberacion de unidades y cierre de prevencion (H78)
CP-H78-API-18	Verificación estática integral y build de producción (lint, typegen, tsc, build y suite completa Vitest)	Calidad Estática / Build	Sistema	Alta	Dependencias instaladas en el repositorio	npm test && npm run lint && npx next typegen && npx tsc --noEmit && npm run build	Todas las herramientas concluyen con código 0 y el route /api/eventos-atp/prevencion/[id]/cerrar compila	179/179 archivos (1660/1660 tests), ESLint, next typegen, tsc --noEmit y next build (34/34 páginas) aprobados	APROBADO	2026-12-17 21:47	N/A	docs(api): documentar endpoint y casos de prueba de cierre de prevencion (H78)
```

---

## 5. Guía de Ejecución Replicable Paso a Paso

### 5.1. Pruebas Automatizadas (Vitest, ESLint, TypeScript y Build)

```bash
# 1. Ejecutar específicamente los casos automatizados de HU-78
npm test -- -t "(H78)"

# Resultado observado:
#  ✓ src/lib/db/migrations/__tests__/101_evento_prevencion_cierre.test.ts (4 tests)
#  ✓ src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.service.test.ts (19 tests)
#  ✓ src/app/api/eventos-atp/prevencion/[id]/cerrar/__tests__/route.test.ts (10 tests)
#  Test Files  3 passed | 176 skipped (179)
#       Tests  33 passed | 1627 skipped (1660)

# 2. Ejecutar suite completa, linter, generación de tipos Next.js, TypeScript y build de producción
npm test && npm run lint && npx next typegen && npx tsc --noEmit && npm run build
```

### 5.2. Preparación de Base de Datos Aislada y Arranque del Servidor

```bash
docker exec grupo1_postgres psql -U sgrai -d postgres -c "CREATE DATABASE sgrai_qa_h78;"
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h78" npm run db:migrate
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h78" npm run db:seed
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h78" \
  REDIS_URL="redis://localhost:6001" PORT=3001 NODE_ENV=production npx tsx src/server.ts
```

### 5.3. Autenticación Multi-Rol con cURL

```bash
BASE="http://localhost:3001"

TOKEN_ENC=$(curl -s -X POST "$BASE/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")

TOKEN_SUP=$(curl -s -X POST "$BASE/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")

TOKEN_PAT=$(curl -s -X POST "$BASE/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"patrullero1.h21@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")
```

### 5.4. Pruebas cURL de Seguridad, Validaciones y Happy Path

#### a) `CP-H78-API-02` — Petición sin token (`401 Unauthorized`)

```bash
curl -s -i -X POST "$BASE/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Resumen valido de prueba sin token."}'
```

Respuesta obtenida:

```json
HTTP/1.1 401 Unauthorized
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```

#### b) `CP-H78-API-03` — Rol sin permiso (`403 Forbidden`)

```bash
curl -s -i -X POST "$BASE/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar" \
  -H "Authorization: Bearer $TOKEN_SUP" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Intento de cierre por Supervisor."}'
```

Respuesta obtenida:

```json
HTTP/1.1 403 Forbidden
{"message":"No cuenta con el permiso requerido: prevencion:eventos:cerrar"}
```

#### c) `CP-H78-API-05` y `CP-H78-API-06` — UUID inválido y resumen insuficiente (`400 Bad Request`)

```bash
curl -s -i -X POST "$BASE/api/eventos-atp/prevencion/no-es-uuid/cerrar" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Resumen valido con UUID invalido."}'

curl -s -i -X POST "$BASE/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000001/cerrar" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Corto"}'
```

Respuestas obtenidas:

```json
HTTP/1.1 400 Bad Request
{"message":"El identificador del evento de prevención no es un UUID válido.","errors":[{"campo":"id","mensaje":"El identificador del evento de prevención debe ser un UUID válido"}]}

HTTP/1.1 400 Bad Request
{"message":"Datos de entrada inválidos para finalizar el evento de prevención.","errors":[{"campo":"resumenCierre","mensaje":"El resumen de cierre debe tener al menos 10 caracteres"}]}
```

#### d) `CP-H78-API-08` — Evento inexistente (`404 Not Found`)

```bash
curl -s -i -X POST "$BASE/api/eventos-atp/prevencion/99999999-9999-4999-8999-999999999999/cerrar" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Evento inexistente en base de datos."}'
```

Respuesta obtenida:

```json
HTTP/1.1 404 Not Found
{"message":"El evento de prevención indicado no fue encontrado."}
```

#### e) `CP-H78-API-09` a `CP-H78-API-12` — Creación, estado `PLANIFICADA` (`409`), validaciones de consumo (`400`), Happy Path (`200 OK`) y re-cierre (`409`)

```bash
CREATE_OUT=$(curl -s -X POST "$BASE/api/eventos-atp/prevencion" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"nombre":"Mitigacion Canal Angachilla QA","descripcion":"Limpieza de sumideros y contencion con sacos","sector":"Angachilla","direccionTexto":"Av. Simpson 250","prioridad":"ALTA","delegacionId":"30000000-0000-4000-8000-000000000002","puntoCriticoId":"40000000-0000-4000-8000-000000000001","latitud":-39.8456,"longitud":-73.2389}')

EV_ID=$(echo "$CREATE_OUT" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.id)")

# Intento en PLANIFICADA -> 409
curl -s -i -X POST "$BASE/api/eventos-atp/prevencion/$EV_ID/cerrar" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Intento de cierre antes de asignar recursos."}'

# Asignar PV-H21-QA-01 + 5 Sacos de Arena EST + 1 Motobomba -> pasa a EN_EJECUCION
curl -s -X POST "$BASE/api/eventos-atp/prevencion/$EV_ID/recursos" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"patrullaId":"e2100000-0000-4000-8000-000000000001","recursos":[{"recursoId":"e1e10000-0000-4000-8000-000000000010","cantidad":5},{"recursoId":"d2100000-0000-4000-8000-000000000004","cantidad":1}]}'

# Consumo mayor que lo asignado -> 400
curl -s -i -X POST "$BASE/api/eventos-atp/prevencion/$EV_ID/cerrar" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Consumo excede lo asignado.","consumos":[{"recursoId":"e1e10000-0000-4000-8000-000000000010","cantidadConsumida":9}]}'

# Consumo > 0 sobre activo individual -> 400
curl -s -i -X POST "$BASE/api/eventos-atp/prevencion/$EV_ID/cerrar" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Consumo sobre activo individual.","consumos":[{"recursoId":"d2100000-0000-4000-8000-000000000004","cantidadConsumida":1}]}'

# Happy Path (200 OK)
curl -s -i -X POST "$BASE/api/eventos-atp/prevencion/$EV_ID/cerrar" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Se completo limpieza de sumideros, contencion con 2 sacos y retiro de motobomba.","consumos":[{"recursoId":"e1e10000-0000-4000-8000-000000000010","cantidadConsumida":2}]}'

# Re-cierre en COMPLETADA -> 409
curl -s -i -X POST "$BASE/api/eventos-atp/prevencion/$EV_ID/cerrar" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Segundo intento de cierre sobre evento ya cerrado."}'
```

Respuestas reales obtenidas:

```json
HTTP/1.1 409 Conflict
{"message":"Solo es posible finalizar un evento de prevención en estado EN_EJECUCION (estado actual: PLANIFICADA)."}

HTTP/1.1 400 Bad Request
{"message":"La cantidad consumida (9) para \"Sacos de Arena EST\" supera la cantidad asignada (5)."}

HTTP/1.1 400 Bad Request
{"message":"El activo individual \"Motobomba Caudal 4 pulgadas\" no es consumible y debe restituirse completo (cantidadConsumida debe ser 0)."}

HTTP/1.1 200 OK
{"message":"Evento de prevención finalizado exitosamente.","data":{"evento":{"id":"769b3f7c-19d4-4034-99a0-f9905fe6fa2c","codigo":"PREV-2026-9010","nombre":"Mitigacion Canal Angachilla QA","descripcion":"Limpieza de sumideros y contencion con sacos","sector":"Angachilla","direccionTexto":"Av. Simpson 250","prioridad":"ALTA","estado":"COMPLETADA","latitud":-39.8456,"longitud":-73.2389,"puntoCritico":{"id":"40000000-0000-4000-8000-000000000001","codigo":"PC-ANG-01","nombre":"Sector Humedal Angachilla - Pasaje Los Robles"},"delegacion":{"id":"30000000-0000-4000-8000-000000000002","codigo":"DEL_SUR","nombre":"Delegación Municipal Sur"},"mision":{"id":"a10676ec-5821-4164-8914-40b218d5cefa","codigo":"MIS-2026-9106","titulo":"Despacho preventivo: Mitigacion Canal Angachilla QA","estado":"COMPLETADA","tipoMision":"PREVENCION"},"patrulla":{"id":"e2100000-0000-4000-8000-000000000001","nombre":"Patrulla Rápida H21-01","estado":"DISPONIBLE"},"recursos":[{"recursoId":"d2100000-0000-4000-8000-000000000004","nombre":"Motobomba Caudal 4 pulgadas","cantidadAsignada":1},{"recursoId":"e1e10000-0000-4000-8000-000000000010","nombre":"Sacos de Arena EST","cantidadAsignada":5}],"fechaEstimadaFin":null,"fechaCierre":"2026-12-18T00:48:25.993Z","observacionesCierre":"Se completo limpieza de sumideros, contencion con 2 sacos y retiro de motobomba.","cerradoPorId":"00000000-0000-4000-8000-000000000003","eventoAtpId":null,"creadoPorId":"00000000-0000-4000-8000-000000000003","actualizadoPorId":"00000000-0000-4000-8000-000000000003","creadoEn":"2026-12-18T00:48:25.862Z","actualizadoEn":"2026-12-18T00:48:25.993Z"},"recursosRestituidos":[{"recursoId":"d2100000-0000-4000-8000-000000000004","nombre":"Motobomba Caudal 4 pulgadas","esIndividual":true,"cantidadAsignada":1,"cantidadConsumida":0,"cantidadDevuelta":1,"cantidadInventario":1,"cantidadEnUso":0,"estadoRecurso":"DISPONIBLE"},{"recursoId":"e1e10000-0000-4000-8000-000000000010","nombre":"Sacos de Arena EST","esIndividual":false,"cantidadAsignada":5,"cantidadConsumida":2,"cantidadDevuelta":3,"cantidadInventario":487,"cantidadEnUso":10,"estadoRecurso":"DISPONIBLE"}],"misionesCerradas":[{"id":"a10676ec-5821-4164-8914-40b218d5cefa","codigo":"MIS-2026-9106","estado":"COMPLETADA"}],"patrullaLiberada":{"id":"e2100000-0000-4000-8000-000000000001","nombre":"Patrulla Rápida H21-01","estado":"DISPONIBLE"},"cuadrillasLiberadas":[]}}

HTTP/1.1 409 Conflict
{"message":"Solo es posible finalizar un evento de prevención en estado EN_EJECUCION (estado actual: COMPLETADA)."}
```

#### f) Reproducción cURL de `BUG-H78-API-01` (Flujo `HU-30 -> HU-36 -> HU-78`)

```bash
CREATE_B1=$(curl -s -X POST "$BASE/api/eventos-atp/prevencion" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"nombre":"Repro BUG-01 Flujo Terreno","descripcion":"Evento con despacho inmediato de patrulla disponible","sector":"Angachilla","direccionTexto":"Av. Simpson 300","prioridad":"ALTA","delegacionId":"30000000-0000-4000-8000-000000000002","puntoCriticoId":"40000000-0000-4000-8000-000000000001","latitud":-39.8456,"longitud":-73.2389,"patrullaId":"e2100000-0000-4000-8000-000000000001","recursos":[{"recursoId":"e1e10000-0000-4000-8000-000000000010","cantidad":3}]}')

EV_B1=$(echo "$CREATE_B1" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')).data; console.log(d.id)")
MIS_B1=$(echo "$CREATE_B1" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')).data; console.log(d.mision.id)")

curl -s -i -X POST "$BASE/api/misiones/$MIS_B1/aceptar" \
  -H "Authorization: Bearer $TOKEN_PAT" \
  -H "Content-Type: application/json" \
  -d "{}"

curl -s -i -X POST "$BASE/api/eventos-atp/prevencion/$EV_B1/cerrar" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Intento de cierre tras aceptacion de mision en terreno."}'
```

Respuestas obtenidas:

```json
HTTP/1.1 200 OK
{"message":"Misión aceptada exitosamente. La patrulla se encuentra en trayecto para iniciar la evaluación.","data":{"mision":{"id":"6ce90976-e819-404f-b985-bd366bb61629","codigo":"MIS-2026-9107","titulo":"Repro BUG-01 Flujo Terreno","descripcion":"Evento con despacho inmediato de patrulla disponible","tipoMision":"PREVENCION","estado":"EN_CURSO","prioridad":"ALTA","incidenteId":null,"patrullaId":"e2100000-0000-4000-8000-000000000001","fechaInicio":"2026-12-18T00:48:26.095Z","actualizadoEn":"2026-12-18T00:48:26.095Z"},"patrulla":{"id":"e2100000-0000-4000-8000-000000000001","nombre":"Patrulla Rápida H21-01","estado":"EN_PREVENCION"},"incidente":null,"hito":{"id":"c44395f4-504c-43f2-b9e3-f04d58e6a19b","misionId":"6ce90976-e819-404f-b985-bd366bb61629","hito":"MISION_ACEPTADA","descripcion":"Misión Aceptada por Patrulla","registradoPorId":"b2100000-0000-4000-8000-000000000004","latitud":null,"longitud":null,"creadoEn":"2026-12-18T00:48:26.095Z"}}}

HTTP/1.1 409 Conflict
{"message":"Solo es posible finalizar un evento de prevención en estado EN_EJECUCION (estado actual: EN_CURSO)."}
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio | Descripción del Criterio de Aceptación | Cobertura en `sgrai-api` | Casos / Defectos Asociados | Estado Actual |
|---|---|---|---|---|
| **CA-01** | En el detalle del evento preventivo debe estar disponible la acción `'Finalizar Mitigación'`. | Responsabilidad de interfaz en `sgrai-web`. `sgrai-api` entrega estado y metadatos vía `GET /api/eventos-atp/prevencion/[id]` y protege la acción mediante permiso `prevencion:eventos:cerrar`. | `CP-H78-API-03`, `CP-H78-API-04`, `CP-H78-API-13` | Alcance UI en `sgrai-web` / API `APROBADO` |
| **CA-02** | Al presionar finalizar, se solicita confirmación con un modal de resumen de obras concluidas. | Modal implementado en `sgrai-web`. `sgrai-api` valida `resumenCierre` (10 a 2000 caracteres tras `.trim()`) y persiste `observaciones_cierre`, `fecha_cierre` y `cerrado_por_id`. | `CP-H78-API-06`, `CP-H78-API-13`, `BUG-H78-API-05` | Alcance UI en `sgrai-web` / Validación API `APROBADO` (con ajuste OpenAPI pendiente) |
| **CA-03** | Transición atómica: `evento_prevencion.estado = 'COMPLETADA'`, liberación de cuadrillas/patrullas a `DISPONIBLE` y restitución de herramientas. | Transacción ACID con `FOR UPDATE` sobre evento y recursos implementada en `cerrarEventoPrevencionService`, pero afectada en producción por bloqueo de estado `EN_CURSO`, sobrescritura de `'licencia'`, `personal.disponible_terreno = false` y `BAJO_STOCK` en vehículos individuales. | `CP-H78-API-09`..`16`, `BUG-H78-API-01`, `BUG-H78-API-02`, `BUG-H78-API-04` | **OBSERVADO / RECHAZADO** (`BUG-01`, `BUG-02`, `BUG-04`) |
| **CA-04** | Emisión WebSocket `punto_critico:actualizado` al Centro de Mando. | Evento emitido tras commit junto a `prevencion:actualizada`, `recurso:actualizado`, `patrulla:actualizada`, `cuadrilla:actualizada` y `mision:actualizada`, pero con desvío de coordenadas, payload `snake_case`, omisión de `sala:encargados`, duplicación multisala y fuga anónima. | `BUG-H78-API-03` | **OBSERVADO / RECHAZADO** (`BUG-03`) |

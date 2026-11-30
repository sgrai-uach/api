# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-31 — Asignar Asistente Social a Eventos Manuales de Asistencia Social (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP / Asistencia Social (`sgrai-api` — `PATCH /api/eventos-atp/asistencia-social/{id}`, `POST /api/eventos-atp/asistencia-social`, `GET /api/eventos-atp/asistencia-social`).  
> **Historia de Usuario:** HU-31 — *"Como Encargado Quiero asignar un asistente social a un evento de asistencia social creado previamente de forma manual (H28). Para atender los casos excepcionales de vulnerabilidad social y coordinar el levantamiento de la ficha FIBE para familias registradas fuera del flujo estándar de incidentes."*  
> **Desarrollador Asignado:** `zetastormy`  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript 5 + Kysely + PostgreSQL 16 + PostGIS 3.4 + Zod 4 + Socket.io 4.8 + Redis 7 + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/h31-asignar-asistente-eventos-manuales`  
> **Fecha de Auditoría Inicial:** 30/11/2026 13:48  
> **Fecha de Re-Test:** (Pendiente)  
> **Estado de Certificación:** 🔴 **RECHAZADO EN CODE REVIEW (`Changes Requested` — 5 Defectos Reales Abiertos)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica

### 1.1 Dictamen de Auditoría Inicial (30/11/2026)

Se realizó la auditoría forense de código fuente, revisión de historial Git y migraciones Kysely, verificación de tipos estáticos y análisis ESLint, ejecución de la batería automatizada Vitest y pruebas funcionales, de seguridad, concurrencia, persistencia relacional y mensajería en tiempo real contra los servicios activos (PostgreSQL 16 + PostGIS, Redis 7 Pub/Sub y servidor Next.js + Socket.io) sobre la rama `feature/h31-asignar-asistente-eventos-manuales`.

La lógica núcleo de la transición transaccional `PENDIENTE → ASIGNADO` con bloqueo pesimista `FOR UPDATE`, validación de elegibilidad del profesional (`rol.codigo = 'ASISTENTE_SOCIAL'`, `activo = true`, `estado_operativo = 'disponible'`), control RBAC sobre `asistencia_social:crear` y regresión sobre H28/H26 opera correctamente en los flujos felices y de contención de estado.

No obstante, se identificaron **5 defectos reales (1 Crítico, 3 Altos y 1 Medio)** que impiden la aprobación del Pull Request hacia `develop`:

1. **`BUG-H31-API-01` (Crítica — Integración Gitflow / Base de Datos):** La rama presenta **13 archivos con conflictos de fusión** respecto a `develop` y reintroduce la migración duplicada `052_permiso_misiones_terreno_verificar.ts` proveniente de un merge de una versión obsoleta de `feature/h39-patrulla-enviar-reporte-cerrar` (anterior al PR #51 ya integrado y corregido en `develop`). Al ejecutar `npm run db:migrate`, `052` convive con `051` y sobrescribe metadatos del permiso `misiones:terreno:verificar`.
2. **`BUG-H31-API-02` (Alta — Incumplimiento Criterio de Aceptación CA-4 / Trazabilidad):** El endpoint `PATCH /api/eventos-atp/asistencia-social/{id}` actualiza `actualizado_en = CURRENT_TIMESTAMP`, pero **descarta por completo el `usuarioId` que ejecutó la asignación**. No existe columna `asignado_por_id` / `actualizado_por_id` ni `asignado_en` en `evento_asistencia_social`, ni registro en tabla de auditoría, impidiendo determinar qué Encargado o Administrador asignó el caso.
3. **`BUG-H31-API-03` (Alta — Seguridad WebSocket / Privacidad PII, Desincronización Redis Pub/Sub y Falta de Resiliencia):** `emitirAsistenciaSocialActualizada` ejecuta un broadcast global sin sala `(ioInstance as any).emit(...)` que filtra datos personales sensibles (RUT, teléfono, dirección, desglose familiar vulnerable) hacia cualquier socket conectado (incluidos ciudadanos anónimos) y produce entregas duplicadas; su rama Redis Pub/Sub omite las salas `encargado` y `administrador`; `emitirAsistenciaSocialCreada` en rama Redis Pub/Sub (usada al asignar inmediatamente vía `POST` Opción A) omite `asistente_social` y `centro_mando`; y la capa de servicio no protege la emisión con `try/catch`, pudiendo devolver `HTTP 500` tras un `COMMIT` exitoso.
4. **`BUG-H31-API-04` (Alta — Contrato OpenAPI 3.0 y Divergencia de Autenticación):** Las operaciones de `/api/eventos-atp/asistencia-social` y `/api/eventos-atp/asistencia-social/{id}` omiten `security: [{ BearerAuth: [] }]` en `/openapi.json`, documentan la cabecera `x-user-id` (pese a que `extraerUsuarioId` la ignora y responde `401 Unauthorized` en runtime), mantienen un mensaje `401` engañoso mencionando `X-User-Id` y no registran `AsignarAsistenteSocialInput` ni `AsignarAsistenteSocialResponse` como componentes nombrados en `components.schemas`.
5. **`BUG-H31-API-05` (Media — Robustez de API / Llaves Foráneas):** Al invocar `POST /api/eventos-atp/asistencia-social` con un UUID válido pero inexistente en `delegacionId` o `incidenteId`, la violación de restricción de llave foránea PostgreSQL (`23503`) no es capturada ni validada, devolviendo `HTTP 500 Internal Server Error` en lugar de `HTTP 404 Not Found`.

### 1.2 Métricas Consolidadas de Calidad

| Métrica de Calidad | Auditoría Inicial (30/11/2026) | Re-Test Final | Estado Actual |
|---|:---:|:---:|:---:|
| **Total de Casos de Prueba en Matriz** | 23 | (Pendiente) | 5 defectos abiertos / 18 aprobados |
| **Casos Aprobados (Passed)** | 18 | (Pendiente) | Cobertura funcional/seguridad base |
| **Defectos Abiertos (Open / Failed)** | **5** | (Pendiente) | 1 Crítico, 3 Altos, 1 Medio |
| **Defectos Subsanados y Verificados (Closed)** | 0 | (Pendiente) | Pendiente de corrección |
| **Tasa de Aprobación (% Pass)** | **78.3%** | (Pendiente) | 🔴 **CAMBIOS REQUERIDOS (`Changes Requested`)** |
| **Suite Automatizada (Vitest)** | 99 archivos / 1027 tests pass (43 módulo H31/H28/OpenAPI) | (Pendiente) | Verde local (con mocks) |
| **Chequeo de Tipos (`tsc --noEmit`) y ESLint** | 0 errores en código fuente | (Pendiente) | Tipado limpio |
| **Integración con `develop` (`merge-tree`)** | 13 archivos con conflictos + migración `052` duplicada | (Pendiente) | 🔴 Bloqueante para merge |
| **Especificación OpenAPI 3.0 (`/openapi.json`)** | Sin `BearerAuth`, `x-user-id` fantasma y 2 schemas sin registrar | (Pendiente) | 🔴 Requiere corrección |

---

## 2. Registro Técnico de Defectos

### `BUG-H31-API-01`: Desincronización Crítica con `develop` (13 Conflictos de Fusión) y Reintroducción de Migración Duplicada `052_permiso_misiones_terreno_verificar.ts`
* **Severidad:** **CRÍTICA** (Integración Gitflow / Integridad de Migraciones Kysely / Regresión sobre `develop`).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/lib/db/migrations/052_permiso_misiones_terreno_verificar.ts` (archivo duplicado de `051_permiso_misiones_terreno_verificar.ts`)
  * 13 archivos con conflictos de fusión frente a `develop`: `docs/api/eventos-atp.md`, `docs/api/misiones.md`, `src/app/api/misiones/[id]/reporte/__tests__/route.test.ts`, `src/app/openapi.json/__tests__/route.test.ts`, `src/lib/db/types.ts`, `src/lib/openapi/index.ts`, `src/lib/socket/types.ts`, `src/modules/incidentes/incidente-kanban.repository.ts`, `src/modules/incidentes/incidente-kanban.service.ts`, `src/modules/misiones/mision.repository.ts`, `src/modules/misiones/mision.schema.ts`, `src/modules/misiones/mision.service.ts`, `src/modules/seguridad/permisos.constants.ts`.
* **Descripción Técnica:**
  La rama integró una versión antigua de `feature/h39-patrulla-enviar-reporte-cerrar` antes de que PR #51 y los PRs posteriores (#52, #53, #54, #55, #56, #67) fueran corregidos y fusionados en `develop`. Esto impide la fusión limpia hacia `develop` y mantiene simultáneamente en disco las migraciones `051_permiso_misiones_terreno_verificar.ts` (versión vigente HU-69) y `052_permiso_misiones_terreno_verificar.ts` (versión anterior HU-36 ya depurada en `develop`), provocando entradas redundantes en `kysely_migration` y sobrescritura regresiva de `permiso.descripcion`.
* **Corrección Requerida:**
  Sincronizar `feature/h31-asignar-asistente-eventos-manuales` con `origin/develop`, eliminar `src/lib/db/migrations/052_permiso_misiones_terreno_verificar.ts`, resolver los 13 conflictos preservando intactas las correcciones ya certificadas en `develop` (`BUG-INT-26` a `BUG-INT-30`) y validar `npm run db:migrate`, `npm test` y `npm run build`.

---

### `BUG-H31-API-02`: Omisión del Registro del Usuario que Realizó la Asignación en Base de Datos y DTO (Incumplimiento Directo de CA-4)
* **Severidad:** **ALTA** (Incumplimiento de Criterio de Aceptación CA-4 / Trazabilidad y Auditoría Operacional).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/modules/eventos-atp/asistencia-social.service.ts` (líneas 393–429)
  * `src/modules/eventos-atp/asistencia-social.repository.ts` (líneas 81–113, 182–237 y 397–468)
  * `src/modules/eventos-atp/asistencia-social.schema.ts` (`EventoAsistenciaSocialResponseSchema`)
  * `src/lib/db/types.ts` (`EventoAsistenciaSocialTable`)
  * Migración Kysely requerida para columnas de trazabilidad en `evento_asistencia_social`
* **Descripción Técnica:**
  El Criterio de Aceptación CA-4 establece explícitamente: *"Se debe registrar la fecha y usuario que realizó la asignación para fines de trazabilidad (`actualizado_en = CURRENT_TIMESTAMP`)."* Sin embargo, en `asignarAsistenteSocialService(eventoId, input, usuarioId)` el identificador `usuarioId` únicamente se utiliza en `verificarPermiso(usuarioId, PERMISO_CREAR_ASISTENCIA_SOCIAL)` y se descarta antes de invocar `asignarAsistenteSocialEventoRepo(eventoId, datosValidados.asistenteSocialId)`. La tabla `evento_asistencia_social` solo almacena `creado_por_id` y `eliminado_por_id` (sin `asignado_por_id`, `actualizado_por_id` ni `asignado_en`). Cuando un Administrador o un Encargado distinto al creador realiza la asignación, no queda trazabilidad persistida del responsable ni del instante específico de la asignación.
* **Corrección Requerida:**
  1. Incorporar una migración Kysely idempotente agregando `asignado_por_id UUID NULL REFERENCES usuario(id) ON DELETE SET NULL`, `asignado_en TIMESTAMPTZ NULL` y `actualizado_por_id UUID NULL REFERENCES usuario(id) ON DELETE SET NULL` en `evento_asistencia_social` (actualizando `src/lib/db/types.ts` y `docs/database/README.md`).
  2. Propagar `usuarioId` desde `asignarAsistenteSocialService` hacia `asignarAsistenteSocialEventoRepo` para persistir `asignado_por_id`, `actualizado_por_id`, `asignado_en = CURRENT_TIMESTAMP` y `actualizado_en = CURRENT_TIMESTAMP` dentro de la misma transacción (y persistir `asignado_por_id` / `asignado_en` también al crear con `asistenteSocialId` en `POST`).
  3. Exponer `asignadoPor` (`{ id, nombre } | null`) y `asignadoEn` (`string | null`) en `EventoAsistenciaSocialResponseSchema`.

---

### `BUG-H31-API-03`: Fuga de PII por Broadcast Global WebSocket, Desincronización de Salas en Redis Pub/Sub y Falta de Resiliencia (`try/catch`) en Servicio
* **Severidad:** **ALTA** (Seguridad de Datos Personales PII / Tiempo Real / Estabilidad Transaccional).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/lib/socket/index.ts` (líneas 438–505)
  * `src/modules/eventos-atp/asistencia-social.service.ts` (líneas 351 y 426)
* **Descripción Técnica:**
  1. **Fuga de PII por broadcast global y duplicidad de eventos:** En `emitirAsistenciaSocialActualizada` (línea 486) y `emitirAsistenciaSocialCreada` (línea 450), la rama `ioInstance` ejecuta 5 emisiones individuales por sala más `(ioInstance as any).emit(...)` hacia **todos los clientes conectados**, exponiendo información sensible del caso social (`contactoNombre`, `contactoTelefono`, `contactoRut`, `direccionTexto`, coordenadas y `detallesEvaluacion` con menores, adultos mayores, discapacidad y electrodependencia) a sesiones no privilegiadas como informantes ciudadanos en salas de seguimiento, además de duplicar la entrega a clientes suscritos a múltiples salas.
  2. **Desincronización de salas en Redis Pub/Sub:** En entornos Next.js Route Handlers (verificado en vivo vía `redis-cli SUBSCRIBE sgrai:socket-events`), `emitirAsistenciaSocialActualizada` solo publica en `["asistente_social", "centro_mando", "sala:encargados"]`, omitiendo `"encargado"` y `"administrador"`. Por su parte, al crear un evento con asignación inmediata (`POST` Opción A con `asistenteSocialId`), `emitirAsistenciaSocialCreada` solo publica en `"sala:encargados"`, dejando sin notificación en tiempo real a las salas `"asistente_social"` y `"centro_mando"`.
  3. **Ausencia de resiliencia post-commit:** En `asignarAsistenteSocialService` (línea 426) y `crearEventoAsistenciaSocialService` (línea 351), la llamada al emisor de sockets no está encapsulada en `try/catch`; si el emisor lanza un error síncrono luego del `COMMIT` en PostgreSQL, la API retorna `HTTP 500` con el evento ya en estado `ASIGNADO`.
* **Corrección Requerida:**
  Eliminar el broadcast global `(ioInstance as any).emit(...)`, unificar la lista de salas (`["asistente_social", "centro_mando", "sala:encargados", "encargado", "administrador"]`) con `ioInstance.to(salas).emit(...)` y el mismo arreglo en el publicador Redis Pub/Sub tanto en `emitirAsistenciaSocialActualizada` como en `emitirAsistenciaSocialCreada` (emitiendo además notificación a `asistente_social` y `centro_mando` en Opción A), y proteger las invocaciones en el servicio dentro de `try/catch`.

---

### `BUG-H31-API-04`: Contrato OpenAPI Sin `BearerAuth`, Cabecera Fantasma `x-user-id` Ignorada en Runtime y Esquemas H31 Sin Registrar en `components.schemas`
* **Severidad:** **ALTA** (Contrato OpenAPI 3.0 / Autenticación JWT / Integración Frontend `openapi-fetch`).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/lib/openapi/index.ts` (líneas 299–305 y 1960–2100)
  * `src/app/api/eventos-atp/asistencia-social/[id]/route.ts` (línea 29)
  * `src/app/api/eventos-atp/asistencia-social/route.ts` (líneas 25 y 84)
  * `docs/api/eventos-atp.md` (línea 861)
* **Descripción Técnica:**
  1. `GET /openapi.json` expone `PATCH /api/eventos-atp/asistencia-social/{id}`, `POST /api/eventos-atp/asistencia-social` y `GET /api/eventos-atp/asistencia-social` con `security: undefined`, omitiendo `security: [{ BearerAuth: [] }]` (en contraste con el estándar adoptado en `develop`, `BUG-INT-26` y `BUG-INT-28`).
  2. El contrato OpenAPI, la documentación `docs/api/eventos-atp.md` y el mensaje de error `401` en `route.ts` afirman que el endpoint acepta la cabecera `X-User-Id`; sin embargo, `extraerUsuarioId(req)` (`src/modules/seguridad/auth.guard.ts`) lee exclusivamente `Authorization: Bearer <token>`, rechazando con `401 Unauthorized` toda petición autenticada solo con `X-User-Id`.
  3. Los esquemas `AsignarAsistenteSocialInputSchema` y `AsignarAsistenteSocialResponseSchema` no fueron registrados mediante `registry.register(...)`, quedando ausentes en `components.schemas` de `/openapi.json` e impidiendo su reutilización directa por `openapi-typescript` en `sgrai-web`.
* **Corrección Requerida:**
  Declarar `security: [{ BearerAuth: [] }]` en las tres operaciones de asistencia social, remover los parámetros manuales `authorization` y `x-user-id` en `request.headers`, registrar `AsignarAsistenteSocialInput` y `AsignarAsistenteSocialResponse` en `registry.register(...)`, y actualizar el mensaje `401` y `docs/api/eventos-atp.md` para documentar únicamente `Authorization: Bearer <token>`.

---

### `BUG-H31-API-05`: Error No Controlado `HTTP 500` por Violación de Llave Foránea (`23503`) en `POST /api/eventos-atp/asistencia-social` ante `delegacionId` o `incidenteId` Inexistente
* **Severidad:** **MEDIA** (Robustez de API / Manejo de Errores de Integridad Referencial).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/modules/eventos-atp/asistencia-social.repository.ts` (`insertarEventoAsistenciaSocial`)
  * `src/modules/eventos-atp/asistencia-social.service.ts` (`crearEventoAsistenciaSocialService`)
  * `src/app/api/eventos-atp/asistencia-social/route.ts` (`POST`)
* **Descripción Técnica:**
  Al enviar `POST /api/eventos-atp/asistencia-social` con un UUID sintácticamente válido pero inexistente en `delegacionId` (ej. `30000000-0000-4000-8000-999999999999`) o `incidenteId`, PostgreSQL aborta el `INSERT` con el código `23503` (`foreign_key_violation`). Al no existir validación previa ni captura del error en el repositorio/servicio, el Route Handler responde `HTTP 500 Internal Server Error` en lugar de un `HTTP 404 Not Found` controlado.
* **Corrección Requerida:**
  Validar la existencia de `delegacionId` e `incidenteId` cuando se informen (o interceptar el código `23503` mapeando el constraint afectado) y responder `HTTP 404 Not Found` con mensaje descriptivo, replicando el comportamiento ya implementado para `asistenteSocialId`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H31-API-01` | Desincronización crítica con develop (13 archivos en conflicto) y migración duplicada 052_permiso_misiones_terreno_verificar.ts | Integración / BD | Git / Migraciones | Crítica | Rama feature/h31-asignar-asistente-eventos-manuales comparada contra develop | git merge-tree --write-tree develop HEAD y npm run db:migrate | Fusión limpia sin conflictos y secuencia lineal sin migraciones duplicadas | 13 archivos con conflictos de fusión; 052 duplica 051 y sobrescribe descripción de permiso | ABIERTO | 30/11/2026 13:41 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H31-API-02` | Ausencia de persistencia del usuario que realizó la asignación (asignado_por_id / asignado_en) incumpliendo CA-4 | Funcional / Auditoría | Repositorio / BD / API | Alta | Evento PENDIENTE creado por Encargado y asignado vía PATCH por Administrador | PATCH /api/eventos-atp/asistencia-social/{id} con Bearer de ADMIN y consulta SQL a evento_asistencia_social | Registrar fecha y usuario ejecutor de la asignación en BD y exponerlo en DTO | usuarioId se descarta tras verificarPermiso; tabla solo actualiza actualizado_en sin columna de asignador | ABIERTO | 30/11/2026 13:48 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H31-API-03` | Fuga de PII por broadcast global WebSocket, desincronización Redis Pub/Sub en PATCH/POST y falta de try/catch en servicio | Seguridad / Tiempo Real | Socket / Redis / Servicio | Alta | Servidor API + Redis 7 suscrito a sgrai:socket-events e inspección de src/lib/socket/index.ts | PATCH /api/eventos-atp/asistencia-social/{id} y POST con asistenteSocialId monitoreando Redis Pub/Sub | Sin broadcast global PII, paridad de salas en Redis (incluyendo asistente_social, centro_mando, encargado, administrador) y try/catch | ioInstance emite broadcast global con PII; Redis en PATCH omite encargado/administrador; Redis en POST Opción A omite asistente_social/centro_mando; sin try/catch | ABIERTO | 30/11/2026 13:48 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H31-API-04` | Contrato OpenAPI sin security BearerAuth, cabecera fantasma x-user-id rechazada con 401 y schemas H31 sin registrar | Contrato / Seguridad | OpenAPI / Route | Alta | Servidor en ejecución exponiendo GET /openapi.json y PATCH /api/eventos-atp/asistencia-social/{id} | GET /openapi.json y PATCH con cabecera X-User-Id: 00000000-0000-4000-8000-000000000003 sin Bearer | security: [{ BearerAuth: [] }], sin x-user-id engañoso y AsignarAsistenteSocialInput/Response en components.schemas | security es undefined; X-User-Id devuelve HTTP 401 pese al spec y mensaje de error; ambos schemas faltan en components.schemas | ABIERTO | 30/11/2026 13:46 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H31-API-05` | Error 500 Internal Server Error por violación FK PostgreSQL (23503) al enviar delegacionId o incidenteId inexistente en POST | Robustez / BD | API / Repositorio | Media | Encargado autenticado con JWT Bearer válido | POST /api/eventos-atp/asistencia-social con delegacionId: "30000000-0000-4000-8000-999999999999" | HTTP 404 Not Found (o 400) controlado indicando delegación o incidente inexistente | HTTP 500 Internal Server Error al no capturar violación FK 23503 de PostgreSQL | ABIERTO | 30/11/2026 13:48 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H31-API-01` | Asignación exitosa (200 OK) de asistente social disponible a evento manual PENDIENTE por Encargado/Administrador | Funcional | API / E2E Local | Crítica | Evento manual H28 en estado PENDIENTE y usuario ASISTENTE_SOCIAL activo en estado disponible | PATCH /api/eventos-atp/asistencia-social/{id} con Bearer ADMIN y {"asistenteSocialId":"e3100000-0000-4000-8000-000000000001"} | HTTP 200 OK con estado ASIGNADO, asistenteSocialId y asistenteSocialNombre poblados | HTTP 200 OK retornando estado ASIGNADO, asistenteSocialId y asistenteSocialNombre "Claudia QA Rojas Disponible" | APROBADO | 30/11/2026 13:48 | - | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-02` | Persistencia transaccional en PostgreSQL de estado ASIGNADO, asistente_social_id y marca actualizado_en > creado_en | Integridad / ACID | Repositorio / BD | Crítica | Evento PENDIENTE persistido en evento_asistencia_social | Ejecución de PATCH y SELECT directo sobre evento_asistencia_social en PostgreSQL | Fila actualizada con estado='ASIGNADO', asistente_social_id asignado y actualizado_en > creado_en | Verificado en PostgreSQL: estado=ASIGNADO, asistente_social_id=e3100000-...-0001 y actualizado_incremento=true | APROBADO | 30/11/2026 13:48 | - | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-03` | Control de concurrencia con bloqueo FOR UPDATE ante dos asignaciones PATCH simultáneas sobre el mismo evento PENDIENTE | Concurrencia / ACID | Repositorio / API | Crítica | Evento PENDIENTE y dos asistentes sociales disponibles distintos | Dos peticiones PATCH paralelas con asistenteSocialId distintos sobre el mismo eventoId | Exactamente 1 respuesta HTTP 200 OK y 1 respuesta HTTP 409 Conflict sin sobrescritura | Respuesta 2 devolvió HTTP 200 OK (ASIGNADO) y Respuesta 1 devolvió HTTP 409 Conflict determinísticamente | APROBADO | 30/11/2026 13:48 | - | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-04` | Denegación de acceso (401 Unauthorized) sin credenciales o con token JWT Bearer inválido en PATCH | Seguridad / Auth | API / AuthGuard | Crítica | Evento existente y petición anónima o con token adulterado | PATCH /api/eventos-atp/asistencia-social/{id} sin headers y con Authorization: Bearer token.jwt.invalido | HTTP 401 Unauthorized bloqueando acceso en ambos casos | HTTP 401 Unauthorized en ambos escenarios ("Token de sesión inválido o expirado.") | APROBADO | 30/11/2026 13:48 | - | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-05` | Revocación de acceso (401 Unauthorized) cuando un Encargado con JWT vigente fue desactivado (usuario.activo = false) | Seguridad / Auth | AuthService / API | Alta | Usuario ENCARGADO autenticado que pasa a activo = false tras emitir JWT | PATCH /api/eventos-atp/asistencia-social/{id} con Bearer del usuario inactivo | HTTP 401 Unauthorized rechazando usuario inactivo en verificarPermiso | HTTP 401 Unauthorized: "El usuario especificado se encuentra inactivo en la institución." | APROBADO | 30/11/2026 13:48 | - | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-06` | Control de acceso RBAC (403 Forbidden) denegando asignación a roles sin permiso asistencia_social:crear (CA-7) | Seguridad / RBAC | API / AuthService | Crítica | Usuarios activos con roles CALL_CENTER y ASISTENTE_SOCIAL | PATCH /api/eventos-atp/asistencia-social/{id} con Bearer de CALL_CENTER y luego Bearer de ASISTENTE_SOCIAL | HTTP 403 Forbidden indicando ausencia del permiso asistencia_social:crear | HTTP 403 Forbidden en ambos perfiles: "No cuenta con el permiso requerido: asistencia_social:crear" | APROBADO | 30/11/2026 13:48 | - | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-07` | Rechazo con HTTP 400 Bad Request ante parámetro de ruta id no UUID y ante cuerpo JSON malformado | Validación / Robustez | API / Route | Alta | Encargado autenticado con JWT Bearer válido | PATCH .../no-es-uuid con body válido y PATCH .../{id} con body "{json-roto" | HTTP 400 Bad Request con mensaje descriptivo en ambos casos | HTTP 400 Bad Request ("Identificador de evento de asistencia social inválido." y "no es un JSON válido.") | APROBADO | 30/11/2026 13:48 | - | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-08` | Rechazo con HTTP 400 Bad Request ante asistenteSocialId no UUID o ausente ({}) en validación Zod | Validación (Zod) | API / Schema | Alta | Encargado autenticado con JWT Bearer válido | PATCH .../{id} con {"asistenteSocialId":"invalido"} y con {} | HTTP 400 Bad Request con arreglo errors detallando campo asistenteSocialId | HTTP 400 Bad Request con errors[{campo:"asistenteSocialId"}] en ambos payloads | APROBADO | 30/11/2026 13:48 | - | test(asistencia-social): agregar pruebas unitarias y de ruta para PATCH asistencia-social (H31) |
| `CP-H31-API-09` | Rechazo con HTTP 404 Not Found cuando el UUID de evento o el UUID de asistente social no existe en BD | Manejo de Errores | Repositorio / API | Alta | UUIDs válidos inexistentes en evento_asistencia_social y usuario | PATCH con eventoId 70000000-...-999999999999 y luego con asistenteSocialId 99999999-...-999999999999 | HTTP 404 Not Found diferenciando evento inexistente y asistente inexistente | HTTP 404 Not Found en ambos casos con mensajes específicos de dominio | APROBADO | 30/11/2026 13:48 | - | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-10` | Protección de baja lógica (404 Not Found) al intentar asignar un evento con eliminado_en IS NOT NULL | Integridad / Baja Lógica | Repositorio / API | Alta | Evento manual marcado con eliminado_en = CURRENT_TIMESTAMP | PATCH /api/eventos-atp/asistencia-social/{eventoEliminadoId} con asistente disponible | HTTP 404 Not Found impidiendo mutar registros eliminados lógicamente | HTTP 404 Not Found: "El evento de asistencia social solicitado no existe." | APROBADO | 30/11/2026 13:48 | - | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-11` | Bloqueo de transición inválida (409 Conflict) al intentar reasignar un evento que ya está en estado ASIGNADO | Máquina de Estados | Repositorio / API | Crítica | Evento previamente asignado en estado ASIGNADO | PATCH /api/eventos-atp/asistencia-social/{id} con segundo asistente disponible | HTTP 409 Conflict indicando que solo puede asignarse desde estado PENDIENTE | HTTP 409 Conflict: "El evento se encuentra en estado 'ASIGNADO' y solo puede asignarse desde estado 'PENDIENTE'." | APROBADO | 30/11/2026 13:48 | - | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-12` | Validación de elegibilidad del profesional (409 Conflict): rechazo de otro rol, estado en_mision y usuario inactivo | Regla de Negocio | Repositorio / API | Crítica | Evento PENDIENTE y tres usuarios no elegibles (ENCARGADO, ASISTENTE_SOCIAL en_mision, ASISTENTE_SOCIAL activo=false) | PATCH con cada uno de los tres UUIDs no elegibles | HTTP 409 Conflict impidiendo asignar usuarios sin rol ASISTENTE_SOCIAL activo o no disponibles | HTTP 409 Conflict en los tres escenarios con mensajes exactos del motivo de inelegibilidad | APROBADO | 30/11/2026 13:48 | - | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-13` | Emisión de evento WebSocket asistencia_social:actualizada hacia salas asistente_social, centro_mando y sala:encargados | Tiempo Real / Socket.io | Servicio / Redis | Alta | Redis 7 suscrito al canal sgrai:socket-events y ejecución de PATCH exitoso | PATCH /api/eventos-atp/asistencia-social/{id} y verificación unitaria en asistencia-social.service.test.ts | Publicación del evento asistencia_social:actualizada con payload íntegro hacia asistente_social y centro_mando | Verificado en Redis Pub/Sub (3 mensajes: asistente_social, centro_mando, sala:encargados) y en mock unitario | APROBADO | 30/11/2026 13:48 | - | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-14` | Regresión H28 y H31 Opción A (201 Created): creación con asistenteSocialId opcional y detallesEvaluacion.familias[] | Regresión / Funcional | API / BD | Alta | Encargado autenticado y asistente social disponible | POST /api/eventos-atp/asistencia-social con asistenteSocialId y familias[1] de 4 integrantes (sobrescribiendo 99 aproximados) | HTTP 201 Created en estado ASIGNADO con personasAfectadas=4, familiasAfectadas=1 y contacto raíz sincronizado | HTTP 201 Created con estado ASIGNADO, totales consolidados (4/1), contacto raíz "Ana Veas" y detallesEvaluacion persistido | APROBADO | 30/11/2026 13:48 | - | feat(asistencia-social): persistir detallesEvaluacion y soportar asistenteSocialId opcional al crear evento (migración 083) |
| `CP-H31-API-15` | Validación de coherencia demográfica y RUT Módulo 11 en catastro preliminar familiar (400 Bad Request) | Validación / Dominio | Schema / API | Alta | Encargado autenticado y payload con familias[] inconsistentes | POST con nucleoFamiliarTotal=3, cantidadNinos=2, cantidadAdultosMayores=2 y pruebas unitarias de RUT | HTTP 400 Bad Request rechazando suma demográfica que excede el núcleo familiar o RUT inválido | HTTP 400 Bad Request: "La suma de niños (2) y adultos mayores (2) no puede superar el total de integrantes del hogar (3)." | APROBADO | 30/11/2026 13:48 | - | feat(api): estandarizar catastro preliminar por familia, contacto condicional H39 y coherencia demográfica |
| `CP-H31-API-16` | Integración de listado filtrado (GET asistencia-social con búsqueda JSONB) y selector H26 de asistentes disponibles | Integración / Regresión | API / BD | Alta | Eventos asignados con detallesEvaluacion y asistentes sociales en BD | GET /api/eventos-atp/asistencia-social?estado=ASIGNADO&busqueda=Ana%20Veas y GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible | HTTP 200 OK retornando el evento filtrado por JSONB y los 2 asistentes disponibles con casos_fibe_asignados actualizados | HTTP 200 OK en ambos endpoints; casos_fibe_asignados refleja 2 y 1 respectivamente tras las asignaciones | APROBADO | 30/11/2026 13:48 | - | feat(asistencia-social): persistir detallesEvaluacion y soportar asistenteSocialId opcional al crear evento (migración 083) |
| `CP-H31-API-17` | Idempotencia DDL de migración 083_evento_asistencia_social_detalles_evaluacion.ts en PostgreSQL y Vitest | Base de Datos | Migración Kysely | Alta | Base de datos PostgreSQL 16 + prueba unitaria de migración 083 | npm run db:migrate y Vitest sobre 083_evento_asistencia_social_detalles_evaluacion.test.ts | Columna detalles_evaluacion JSONB NULL creada con IF NOT EXISTS y down con DROP COLUMN IF EXISTS | Migración 083 aplicada con éxito en PostgreSQL y 2/2 tests unitarios aprobados | APROBADO | 30/11/2026 13:43 | - | test(asistencia-social): cubrir migración 083, detallesEvaluacion, asistenteSocialId opcional y OpenAPI |
| `CP-H31-API-18` | Verificación de suite automatizada completa Vitest, compilación de tipos TypeScript y análisis estático ESLint | Calidad / CI | Unitaria / Estática | Crítica | Repositorio en rama feature/h31-asignar-asistente-eventos-manuales | npm test -- --run, npx next typegen && npx tsc --noEmit y npx eslint sobre archivos H31 | 100% de pruebas Vitest en verde, 0 errores TypeScript y 0 errores/advertencias ESLint | 99/99 archivos (1027/1027 tests pass; 43/43 en H31/H28/OpenAPI); 0 errores en tsc y eslint | APROBADO | 30/11/2026 13:49 | - | test(api): cubrir coherencia demográfica, contacto condicional H39 y contacto por familia |

---

## 4. Bloque TSV para Google Sheets

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H31-API-01	Desincronización crítica con develop (13 archivos en conflicto) y migración duplicada 052_permiso_misiones_terreno_verificar.ts	Integración / BD	Git / Migraciones	Crítica	Rama feature/h31-asignar-asistente-eventos-manuales comparada contra develop	git merge-tree --write-tree develop HEAD y npm run db:migrate	Fusión limpia sin conflictos y secuencia lineal sin migraciones duplicadas	13 archivos con conflictos de fusión; 052 duplica 051 y sobrescribe descripción de permiso	ABIERTO	30/11/2026 13:41	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H31-API-02	Ausencia de persistencia del usuario que realizó la asignación (asignado_por_id / asignado_en) incumpliendo CA-4	Funcional / Auditoría	Repositorio / BD / API	Alta	Evento PENDIENTE creado por Encargado y asignado vía PATCH por Administrador	PATCH /api/eventos-atp/asistencia-social/{id} con Bearer de ADMIN y consulta SQL a evento_asistencia_social	Registrar fecha y usuario ejecutor de la asignación en BD y exponerlo en DTO	usuarioId se descarta tras verificarPermiso; tabla solo actualiza actualizado_en sin columna de asignador	ABIERTO	30/11/2026 13:48	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H31-API-03	Fuga de PII por broadcast global WebSocket, desincronización Redis Pub/Sub en PATCH/POST y falta de try/catch en servicio	Seguridad / Tiempo Real	Socket / Redis / Servicio	Alta	Servidor API + Redis 7 suscrito a sgrai:socket-events e inspección de src/lib/socket/index.ts	PATCH /api/eventos-atp/asistencia-social/{id} y POST con asistenteSocialId monitoreando Redis Pub/Sub	Sin broadcast global PII, paridad de salas en Redis (incluyendo asistente_social, centro_mando, encargado, administrador) y try/catch	ioInstance emite broadcast global con PII; Redis en PATCH omite encargado/administrador; Redis en POST Opción A omite asistente_social/centro_mando; sin try/catch	ABIERTO	30/11/2026 13:48	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H31-API-04	Contrato OpenAPI sin security BearerAuth, cabecera fantasma x-user-id rechazada con 401 y schemas H31 sin registrar	Contrato / Seguridad	OpenAPI / Route	Alta	Servidor en ejecución exponiendo GET /openapi.json y PATCH /api/eventos-atp/asistencia-social/{id}	GET /openapi.json y PATCH con cabecera X-User-Id: 00000000-0000-4000-8000-000000000003 sin Bearer	security: [{ BearerAuth: [] }], sin x-user-id engañoso y AsignarAsistenteSocialInput/Response en components.schemas	security es undefined; X-User-Id devuelve HTTP 401 pese al spec y mensaje de error; ambos schemas faltan en components.schemas	ABIERTO	30/11/2026 13:46	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H31-API-05	Error 500 Internal Server Error por violación FK PostgreSQL (23503) al enviar delegacionId o incidenteId inexistente en POST	Robustez / BD	API / Repositorio	Media	Encargado autenticado con JWT Bearer válido	POST /api/eventos-atp/asistencia-social con delegacionId: "30000000-0000-4000-8000-999999999999"	HTTP 404 Not Found (o 400) controlado indicando delegación o incidente inexistente	HTTP 500 Internal Server Error al no capturar violación FK 23503 de PostgreSQL	ABIERTO	30/11/2026 13:48	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H31-API-01	Asignación exitosa (200 OK) de asistente social disponible a evento manual PENDIENTE por Encargado/Administrador	Funcional	API / E2E Local	Crítica	Evento manual H28 en estado PENDIENTE y usuario ASISTENTE_SOCIAL activo en estado disponible	PATCH /api/eventos-atp/asistencia-social/{id} con Bearer ADMIN y {"asistenteSocialId":"e3100000-0000-4000-8000-000000000001"}	HTTP 200 OK con estado ASIGNADO, asistenteSocialId y asistenteSocialNombre poblados	HTTP 200 OK retornando estado ASIGNADO, asistenteSocialId y asistenteSocialNombre "Claudia QA Rojas Disponible"	APROBADO	30/11/2026 13:48	-	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-02	Persistencia transaccional en PostgreSQL de estado ASIGNADO, asistente_social_id y marca actualizado_en > creado_en	Integridad / ACID	Repositorio / BD	Crítica	Evento PENDIENTE persistido en evento_asistencia_social	Ejecución de PATCH y SELECT directo sobre evento_asistencia_social en PostgreSQL	Fila actualizada con estado='ASIGNADO', asistente_social_id asignado y actualizado_en > creado_en	Verificado en PostgreSQL: estado=ASIGNADO, asistente_social_id=e3100000-...-0001 y actualizado_incremento=true	APROBADO	30/11/2026 13:48	-	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-03	Control de concurrencia con bloqueo FOR UPDATE ante dos asignaciones PATCH simultáneas sobre el mismo evento PENDIENTE	Concurrencia / ACID	Repositorio / API	Crítica	Evento PENDIENTE y dos asistentes sociales disponibles distintos	Dos peticiones PATCH paralelas con asistenteSocialId distintos sobre el mismo eventoId	Exactamente 1 respuesta HTTP 200 OK y 1 respuesta HTTP 409 Conflict sin sobrescritura	Respuesta 2 devolvió HTTP 200 OK (ASIGNADO) y Respuesta 1 devolvió HTTP 409 Conflict determinísticamente	APROBADO	30/11/2026 13:48	-	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-04	Denegación de acceso (401 Unauthorized) sin credenciales o con token JWT Bearer inválido en PATCH	Seguridad / Auth	API / AuthGuard	Crítica	Evento existente y petición anónima o con token adulterado	PATCH /api/eventos-atp/asistencia-social/{id} sin headers y con Authorization: Bearer token.jwt.invalido	HTTP 401 Unauthorized bloqueando acceso en ambos casos	HTTP 401 Unauthorized en ambos escenarios ("Token de sesión inválido o expirado.")	APROBADO	30/11/2026 13:48	-	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-05	Revocación de acceso (401 Unauthorized) cuando un Encargado con JWT vigente fue desactivado (usuario.activo = false)	Seguridad / Auth	AuthService / API	Alta	Usuario ENCARGADO autenticado que pasa a activo = false tras emitir JWT	PATCH /api/eventos-atp/asistencia-social/{id} con Bearer del usuario inactivo	HTTP 401 Unauthorized rechazando usuario inactivo en verificarPermiso	HTTP 401 Unauthorized: "El usuario especificado se encuentra inactivo en la institución."	APROBADO	30/11/2026 13:48	-	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-06	Control de acceso RBAC (403 Forbidden) denegando asignación a roles sin permiso asistencia_social:crear (CA-7)	Seguridad / RBAC	API / AuthService	Crítica	Usuarios activos con roles CALL_CENTER y ASISTENTE_SOCIAL	PATCH /api/eventos-atp/asistencia-social/{id} con Bearer de CALL_CENTER y luego Bearer de ASISTENTE_SOCIAL	HTTP 403 Forbidden indicando ausencia del permiso asistencia_social:crear	HTTP 403 Forbidden en ambos perfiles: "No cuenta con el permiso requerido: asistencia_social:crear"	APROBADO	30/11/2026 13:48	-	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-07	Rechazo con HTTP 400 Bad Request ante parámetro de ruta id no UUID y ante cuerpo JSON malformado	Validación / Robustez	API / Route	Alta	Encargado autenticado con JWT Bearer válido	PATCH .../no-es-uuid con body válido y PATCH .../{id} con body "{json-roto"	HTTP 400 Bad Request con mensaje descriptivo en ambos casos	HTTP 400 Bad Request ("Identificador de evento de asistencia social inválido." y "no es un JSON válido.")	APROBADO	30/11/2026 13:48	-	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-08	Rechazo con HTTP 400 Bad Request ante asistenteSocialId no UUID o ausente ({}) en validación Zod	Validación (Zod)	API / Schema	Alta	Encargado autenticado con JWT Bearer válido	PATCH .../{id} con {"asistenteSocialId":"invalido"} y con {}	HTTP 400 Bad Request con arreglo errors detallando campo asistenteSocialId	HTTP 400 Bad Request con errors[{campo:"asistenteSocialId"}] en ambos payloads	APROBADO	30/11/2026 13:48	-	test(asistencia-social): agregar pruebas unitarias y de ruta para PATCH asistencia-social (H31)
CP-H31-API-09	Rechazo con HTTP 404 Not Found cuando el UUID de evento o el UUID de asistente social no existe en BD	Manejo de Errores	Repositorio / API	Alta	UUIDs válidos inexistentes en evento_asistencia_social y usuario	PATCH con eventoId 70000000-...-999999999999 y luego con asistenteSocialId 99999999-...-999999999999	HTTP 404 Not Found diferenciando evento inexistente y asistente inexistente	HTTP 404 Not Found en ambos casos con mensajes específicos de dominio	APROBADO	30/11/2026 13:48	-	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-10	Protección de baja lógica (404 Not Found) al intentar asignar un evento con eliminado_en IS NOT NULL	Integridad / Baja Lógica	Repositorio / API	Alta	Evento manual marcado con eliminado_en = CURRENT_TIMESTAMP	PATCH /api/eventos-atp/asistencia-social/{eventoEliminadoId} con asistente disponible	HTTP 404 Not Found impidiendo mutar registros eliminados lógicamente	HTTP 404 Not Found: "El evento de asistencia social solicitado no existe."	APROBADO	30/11/2026 13:48	-	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-11	Bloqueo de transición inválida (409 Conflict) al intentar reasignar un evento que ya está en estado ASIGNADO	Máquina de Estados	Repositorio / API	Crítica	Evento previamente asignado en estado ASIGNADO	PATCH /api/eventos-atp/asistencia-social/{id} con segundo asistente disponible	HTTP 409 Conflict indicando que solo puede asignarse desde estado PENDIENTE	HTTP 409 Conflict: "El evento se encuentra en estado 'ASIGNADO' y solo puede asignarse desde estado 'PENDIENTE'."	APROBADO	30/11/2026 13:48	-	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-12	Validación de elegibilidad del profesional (409 Conflict): rechazo de otro rol, estado en_mision y usuario inactivo	Regla de Negocio	Repositorio / API	Crítica	Evento PENDIENTE y tres usuarios no elegibles (ENCARGADO, ASISTENTE_SOCIAL en_mision, ASISTENTE_SOCIAL activo=false)	PATCH con cada uno de los tres UUIDs no elegibles	HTTP 409 Conflict impidiendo asignar usuarios sin rol ASISTENTE_SOCIAL activo o no disponibles	HTTP 409 Conflict en los tres escenarios con mensajes exactos del motivo de inelegibilidad	APROBADO	30/11/2026 13:48	-	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-13	Emisión de evento WebSocket asistencia_social:actualizada hacia salas asistente_social, centro_mando y sala:encargados	Tiempo Real / Socket.io	Servicio / Redis	Alta	Redis 7 suscrito al canal sgrai:socket-events y ejecución de PATCH exitoso	PATCH /api/eventos-atp/asistencia-social/{id} y verificación unitaria en asistencia-social.service.test.ts	Publicación del evento asistencia_social:actualizada con payload íntegro hacia asistente_social y centro_mando	Verificado en Redis Pub/Sub (3 mensajes: asistente_social, centro_mando, sala:encargados) y en mock unitario	APROBADO	30/11/2026 13:48	-	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-14	Regresión H28 y H31 Opción A (201 Created): creación con asistenteSocialId opcional y detallesEvaluacion.familias[]	Regresión / Funcional	API / BD	Alta	Encargado autenticado y asistente social disponible	POST /api/eventos-atp/asistencia-social con asistenteSocialId y familias[1] de 4 integrantes (sobrescribiendo 99 aproximados)	HTTP 201 Created en estado ASIGNADO con personasAfectadas=4, familiasAfectadas=1 y contacto raíz sincronizado	HTTP 201 Created con estado ASIGNADO, totales consolidados (4/1), contacto raíz "Ana Veas" y detallesEvaluacion persistido	APROBADO	30/11/2026 13:48	-	feat(asistencia-social): persistir detallesEvaluacion y soportar asistenteSocialId opcional al crear evento (migración 083)
CP-H31-API-15	Validación de coherencia demográfica y RUT Módulo 11 en catastro preliminar familiar (400 Bad Request)	Validación / Dominio	Schema / API	Alta	Encargado autenticado y payload con familias[] inconsistentes	POST con nucleoFamiliarTotal=3, cantidadNinos=2, cantidadAdultosMayores=2 y pruebas unitarias de RUT	HTTP 400 Bad Request rechazando suma demográfica que excede el núcleo familiar o RUT inválido	HTTP 400 Bad Request: "La suma de niños (2) y adultos mayores (2) no puede superar el total de integrantes del hogar (3)."	APROBADO	30/11/2026 13:48	-	feat(api): estandarizar catastro preliminar por familia, contacto condicional H39 y coherencia demográfica
CP-H31-API-16	Integración de listado filtrado (GET asistencia-social con búsqueda JSONB) y selector H26 de asistentes disponibles	Integración / Regresión	API / BD	Alta	Eventos asignados con detallesEvaluacion y asistentes sociales en BD	GET /api/eventos-atp/asistencia-social?estado=ASIGNADO&busqueda=Ana%20Veas y GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible	HTTP 200 OK retornando el evento filtrado por JSONB y los 2 asistentes disponibles con casos_fibe_asignados actualizados	HTTP 200 OK en ambos endpoints; casos_fibe_asignados refleja 2 y 1 respectivamente tras las asignaciones	APROBADO	30/11/2026 13:48	-	feat(asistencia-social): persistir detallesEvaluacion y soportar asistenteSocialId opcional al crear evento (migración 083)
CP-H31-API-17	Idempotencia DDL de migración 083_evento_asistencia_social_detalles_evaluacion.ts en PostgreSQL y Vitest	Base de Datos	Migración Kysely	Alta	Base de datos PostgreSQL 16 + prueba unitaria de migración 083	npm run db:migrate y Vitest sobre 083_evento_asistencia_social_detalles_evaluacion.test.ts	Columna detalles_evaluacion JSONB NULL creada con IF NOT EXISTS y down con DROP COLUMN IF EXISTS	Migración 083 aplicada con éxito en PostgreSQL y 2/2 tests unitarios aprobados	APROBADO	30/11/2026 13:43	-	test(asistencia-social): cubrir migración 083, detallesEvaluacion, asistenteSocialId opcional y OpenAPI
CP-H31-API-18	Verificación de suite automatizada completa Vitest, compilación de tipos TypeScript y análisis estático ESLint	Calidad / CI	Unitaria / Estática	Crítica	Repositorio en rama feature/h31-asignar-asistente-eventos-manuales	npm test -- --run, npx next typegen && npx tsc --noEmit y npx eslint sobre archivos H31	100% de pruebas Vitest en verde, 0 errores TypeScript y 0 errores/advertencias ESLint	99/99 archivos (1027/1027 tests pass; 43/43 en H31/H28/OpenAPI); 0 errores en tsc y eslint	APROBADO	30/11/2026 13:49	-	test(api): cubrir coherencia demográfica, contacto condicional H39 y contacto por familia
```

---

## 5. Guía de Ejecución y Reproducción Paso a Paso (Evidencias Reales)

### 5.1 Precondición de Autenticación (Obtención de JWT Bearer)

```bash
TOKEN_ENC=$(curl -s -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).token)')

TOKEN_ADM=$(curl -s -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"admin@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).token)')

TOKEN_CC=$(curl -s -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).token)')
```

---

### 5.2 Reproducción de Defectos Abiertos (`BUG-H31-API-01` a `BUG-H31-API-05`)

#### `BUG-H31-API-01`: Conflictos de fusión con `develop` y migración `052` duplicada
* **Comandos de verificación:**
  ```bash
  git merge-tree --write-tree develop HEAD
  npm run db:migrate
  ```
* **Evidencia obtenida:**
  ```text
  CONFLICTO (contenido): Conflicto de fusión en docs/api/eventos-atp.md
  CONFLICTO (contenido): Conflicto de fusión en docs/api/misiones.md
  CONFLICTO (contenido): Conflicto de fusión en src/app/api/misiones/[id]/reporte/__tests__/route.test.ts
  CONFLICTO (contenido): Conflicto de fusión en src/app/openapi.json/__tests__/route.test.ts
  CONFLICTO (contenido): Conflicto de fusión en src/lib/db/types.ts
  CONFLICTO (contenido): Conflicto de fusión en src/lib/openapi/index.ts
  CONFLICTO (contenido): Conflicto de fusión en src/lib/socket/types.ts
  CONFLICTO (contenido): Conflicto de fusión en src/modules/incidentes/incidente-kanban.repository.ts
  ...
  [RECONCILIACIÓN] Migración renumerada actualizada en kysely_migration: "035_permiso_misiones_terreno_verificar" -> "052_permiso_misiones_terreno_verificar"
  [OK] Migración Kysely ejecutada con éxito: "051_permiso_misiones_terreno_verificar"
  ```

#### `BUG-H31-API-02`: Omisión del usuario que realizó la asignación (CA-4)
* **Comando cURL (evento creado por Encargado `00000000-0000-4000-8000-000000000003`, asignado por Administrador `00000000-0000-4000-8000-000000000001`):**
  ```bash
  curl -i -X PATCH http://localhost:3001/api/eventos-atp/asistencia-social/9d6e4e2b-65c2-4430-9537-4194e5b21892 \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN_ADM" \
    -d '{"asistenteSocialId":"e3100000-0000-4000-8000-000000000001"}'
  ```
* **Verificación SQL en PostgreSQL:**
  ```sql
  \d evento_asistencia_social
  SELECT id, codigo, estado, asistente_social_id, creado_por_id, creado_en, actualizado_en
  FROM evento_asistencia_social
  WHERE id = '9d6e4e2b-65c2-4430-9537-4194e5b21892';
  ```
* **Resultado observado (sin registro del usuario asignador `00000000-0000-4000-8000-000000000001`):**
  ```text
                    id                  |    codigo    |  estado  |         asistente_social_id          |            creado_por_id             |           creado_en           |        actualizado_en
  --------------------------------------+--------------+----------+--------------------------------------+--------------------------------------+-------------------------------+-------------------------------
   9d6e4e2b-65c2-4430-9537-4194e5b21892 | AS-2026-0001 | ASIGNADO | e3100000-0000-4000-8000-000000000001 | 00000000-0000-4000-8000-000000000003 | 2026-11-30 16:48:27.261522+00 | 2026-11-30 16:48:29.744374+00
  ```

#### `BUG-H31-API-03`: Desincronización Redis Pub/Sub en `PATCH` y `POST` Opción A
* **Comando de monitoreo Redis Pub/Sub:**
  ```bash
  docker exec grupo1_redis redis-cli SUBSCRIBE sgrai:socket-events
  ```
* **Mensajes capturados en `PATCH /api/eventos-atp/asistencia-social/{id}` (faltan salas `encargado` y `administrador`):**
  ```json
  {"room":"asistente_social","event":"asistencia_social:actualizada","payload":{"id":"9d6e4e2b-65c2-4430-9537-4194e5b21892","estado":"ASIGNADO","asistenteSocialId":"e3100000-0000-4000-8000-000000000001"}}
  {"room":"centro_mando","event":"asistencia_social:actualizada","payload":{"id":"9d6e4e2b-65c2-4430-9537-4194e5b21892","estado":"ASIGNADO","asistenteSocialId":"e3100000-0000-4000-8000-000000000001"}}
  {"room":"sala:encargados","event":"asistencia_social:actualizada","payload":{"id":"9d6e4e2b-65c2-4430-9537-4194e5b21892","estado":"ASIGNADO","asistenteSocialId":"e3100000-0000-4000-8000-000000000001"}}
  ```
* **Mensajes capturados en `POST /api/eventos-atp/asistencia-social` con `asistenteSocialId` (faltan `asistente_social`, `centro_mando`, `encargado` y `administrador`):**
  ```json
  {"room":"sala:encargados","event":"asistencia_social:creada","payload":{"id":"55080238-23a2-4339-8ea7-d544ff9e24f6","estado":"ASIGNADO","asistenteSocialId":"e3100000-0000-4000-8000-000000000001"}}
  ```

#### `BUG-H31-API-04`: Contrato OpenAPI sin `BearerAuth` y cabecera `X-User-Id` rechazada en runtime
* **Comandos cURL:**
  ```bash
  curl -s http://localhost:3001/openapi.json | node -e '
    const s = JSON.parse(require("fs").readFileSync(0,"utf8"));
    console.log("PATCH security:", s.paths["/api/eventos-atp/asistencia-social/{id}"].patch.security);
    console.log("AsignarAsistenteSocialInput:", Boolean(s.components.schemas.AsignarAsistenteSocialInput));
    console.log("AsignarAsistenteSocialResponse:", Boolean(s.components.schemas.AsignarAsistenteSocialResponse));
  '

  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X PATCH http://localhost:3001/api/eventos-atp/asistencia-social/9d6e4e2b-65c2-4430-9537-4194e5b21892 \
    -H "Content-Type: application/json" \
    -H "X-User-Id: 00000000-0000-4000-8000-000000000003" \
    -d '{"asistenteSocialId":"e3100000-0000-4000-8000-000000000001"}'
  ```
* **Resultado observado:**
  ```text
  PATCH security: undefined
  AsignarAsistenteSocialInput: false
  AsignarAsistenteSocialResponse: false

  {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token> o X-User-Id."}
  HTTP_STATUS:401
  ```

#### `BUG-H31-API-05`: Error `500 Internal Server Error` ante `delegacionId` inexistente en `POST`
* **Comando cURL:**
  ```bash
  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST http://localhost:3001/api/eventos-atp/asistencia-social \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN_ENC" \
    -d '{"descripcion":"[QA-H31] Delegación inexistente FK test.","tipoAfectacion":"VIVIENDA_ANEGADA","direccionTexto":"Calle FK Test 100","latitud":-39.81,"longitud":-73.22,"delegacionId":"30000000-0000-4000-8000-999999999999"}'
  ```
* **Resultado observado:**
  ```json
  {"message":"Error interno del servidor al procesar la creación del evento de asistencia social."}
  ```
  `HTTP_STATUS: 500`

---

### 5.3 Evidencias de Casos Aprobados (`CP-H31-API-01` a `CP-H31-API-18`)

#### `CP-H31-API-01` y `CP-H31-API-02`: Asignación exitosa (`200 OK`) y persistencia atómica
* **Comando Vitest:**
  ```bash
  npm test -- --run src/app/api/eventos-atp/asistencia-social/[id]/__tests__/route.test.ts -t "debe responder 200 con el evento en estado ASIGNADO"
  ```
* **Comando cURL:**
  ```bash
  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X PATCH http://localhost:3001/api/eventos-atp/asistencia-social/9d6e4e2b-65c2-4430-9537-4194e5b21892 \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN_ADM" \
    -d '{"asistenteSocialId":"e3100000-0000-4000-8000-000000000001"}'
  ```
* **Respuesta real (`HTTP 200 OK`):**
  ```json
  {
    "message": "Asistente social asignado exitosamente al evento de asistencia social.",
    "data": {
      "id": "9d6e4e2b-65c2-4430-9537-4194e5b21892",
      "codigo": "AS-2026-0001",
      "estado": "ASIGNADO",
      "asistenteSocialId": "e3100000-0000-4000-8000-000000000001",
      "asistenteSocialNombre": "Claudia QA Rojas Disponible",
      "creadoEn": "2026-11-30T16:48:27.261Z",
      "actualizadoEn": "2026-11-30T16:48:29.744Z"
    }
  }
  ```

#### `CP-H31-API-03`: Concurrencia (`SELECT ... FOR UPDATE`)
* **Comandos cURL paralelos:**
  ```bash
  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X PATCH http://localhost:3001/api/eventos-atp/asistencia-social/$EVENTO_2_ID \
    -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_ENC" \
    -d '{"asistenteSocialId":"e3100000-0000-4000-8000-000000000001"}' &
  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X PATCH http://localhost:3001/api/eventos-atp/asistencia-social/$EVENTO_2_ID \
    -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_ENC" \
    -d '{"asistenteSocialId":"e3100000-0000-4000-8000-000000000002"}' &
  wait
  ```
* **Respuestas reales obtenidas:**
  * Petición ganadora: `HTTP 200 OK` (`"estado":"ASIGNADO"`, `"asistenteSocialId":"e3100000-0000-4000-8000-000000000002"`).
  * Petición competidora: `HTTP 409 Conflict` (`{"message":"El evento se encuentra en estado 'ASIGNADO' y solo puede asignarse desde estado 'PENDIENTE'."}`).

#### `CP-H31-API-04`, `CP-H31-API-05` y `CP-H31-API-06`: Seguridad Auth (401) y RBAC (403)
* **Comando Vitest:**
  ```bash
  npm test -- --run src/app/api/eventos-atp/asistencia-social/[id]/__tests__/route.test.ts -t "401|403"
  ```
* **Comandos cURL y respuestas reales:**
  * Sin cabecera / Token inválido (`401`):
    ```json
    {"message":"Token de sesión inválido o expirado."}
    ```
  * Usuario desactivado con JWT vigente (`401`):
    ```json
    {"message":"El usuario especificado se encuentra inactivo en la institución."}
    ```
  * Rol `CALL_CENTER` o `ASISTENTE_SOCIAL` (`403`):
    ```json
    {"message":"No cuenta con el permiso requerido: asistencia_social:crear"}
    ```

#### `CP-H31-API-07` y `CP-H31-API-08`: Validación de UUID, JSON y Zod (`400 Bad Request`)
* **Comando Vitest:**
  ```bash
  npm test -- --run src/app/api/eventos-atp/asistencia-social/[id]/__tests__/route.test.ts -t "400"
  ```
* **Respuestas reales obtenidas (`400`):**
  * ID inválido: `{"message":"Identificador de evento de asistencia social inválido.","errors":[{"campo":"id","mensaje":"El identificador del evento de asistencia social debe ser un UUID válido"}]}`
  * JSON roto: `{"message":"El cuerpo de la solicitud no es un JSON válido."}`
  * `asistenteSocialId` inválido: `{"message":"Datos de asignación de asistente social inválidos.","errors":[{"campo":"asistenteSocialId","mensaje":"El identificador del asistente social debe ser un UUID válido"}]}`

#### `CP-H31-API-09`, `CP-H31-API-10`, `CP-H31-API-11` y `CP-H31-API-12`: Errores de Dominio (`404` / `409`)
* **Comando Vitest:**
  ```bash
  npm test -- --run src/modules/eventos-atp/__tests__/asistencia-social.service.test.ts -t "asignarAsistenteSocialService"
  ```
* **Respuestas reales obtenidas vía cURL:**
  * Evento inexistente o eliminado lógicamente (`404`): `{"message":"El evento de asistencia social solicitado no existe."}`
  * Asistente inexistente (`404`): `{"message":"El asistente social especificado no existe."}`
  * Evento ya en estado `ASIGNADO` (`409`): `{"message":"El evento se encuentra en estado 'ASIGNADO' y solo puede asignarse desde estado 'PENDIENTE'."}`
  * Usuario de otro rol o inactivo (`409`): `{"message":"El usuario seleccionado no está activo o no posee el rol ASISTENTE_SOCIAL."}`
  * Asistente en estado `en_mision` (`409`): `{"message":"El asistente social seleccionado se encuentra en estado 'en_mision' y debe estar 'disponible'."}`

#### `CP-H31-API-14`, `CP-H31-API-15` y `CP-H31-API-16`: Regresión H28/H26, Opción A, Coherencia Demográfica y JSONB
* **Comando Vitest:**
  ```bash
  npm test -- --run src/modules/eventos-atp/__tests__/asistencia-social.schema.test.ts src/app/api/eventos-atp/asistencia-social/__tests__/route.test.ts
  ```
* **Comandos cURL y respuestas reales:**
  * `POST /api/eventos-atp/asistencia-social` con `asistenteSocialId` + `detallesEvaluacion.familias[]`: `HTTP 201 Created`, `estado: "ASIGNADO"`, `personasAfectadas: 4`, `familiasAfectadas: 1`, `contactoNombre: "Ana Veas"`.
  * `POST` con `nucleoFamiliarTotal: 3`, `cantidadNinos: 2`, `cantidadAdultosMayores: 2`: `HTTP 400 Bad Request` (`"La suma de niños (2) y adultos mayores (2) no puede superar el total de integrantes del hogar (3)."`).
  * `GET /api/eventos-atp/asistencia-social?estado=ASIGNADO&busqueda=Ana%20Veas`: `HTTP 200 OK` (`total: 1`).
  * `GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible`: `HTTP 200 OK` (`total: 2`, `casos_fibe_asignados: 2` y `1`).

#### `CP-H31-API-17` y `CP-H31-API-18`: Migración `083`, TypeScript, ESLint y Vitest Completo
* **Comandos ejecutados:**
  ```bash
  npm test -- --run src/app/api/eventos-atp/asistencia-social/ src/modules/eventos-atp/__tests__/asistencia-social.service.test.ts src/modules/eventos-atp/__tests__/asistencia-social.schema.test.ts src/lib/db/migrations/__tests__/083_evento_asistencia_social_detalles_evaluacion.test.ts src/app/openapi.json/__tests__/route.test.ts --reporter=verbose
  npm test -- --run
  npx next typegen && npx tsc --noEmit
  npx eslint src/app/api/eventos-atp/asistencia-social/ src/modules/eventos-atp/asistencia-social* src/lib/socket/ src/lib/openapi/index.ts src/lib/db/migrations/083_evento_asistencia_social_detalles_evaluacion.ts
  ```
* **Salida real consolidada:**
  ```text
  Test Files  6 passed (6)   [Suite específica H31/H28/083/OpenAPI: 43 passed (43)]
  Test Files  99 passed (99) [Suite completa sgrai-api: 1027 passed (1027)]
  tsc --noEmit: 0 errors
  eslint: 0 errors, 0 warnings
  ```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio de Aceptación (HU-31) | Alcance Backend (`sgrai-api`) | Casos de Prueba Vinculados | Estado de Cumplimiento | Observaciones |
|---|---|---|:---:|---|
| **CA-1:** En `/gestion/asistente-social`, los registros `PENDIENTE` muestran acción 'Asignar Asistente'. | Soporte de consulta filtrada `GET /api/eventos-atp/asistencia-social?estado=PENDIENTE`. | `CP-H31-API-16`, `BUG-H31-API-04` | 🟡 Parcial | Funcional en runtime; contrato OpenAPI carece de `BearerAuth`. |
| **CA-2:** Selector modal con profesionales rol `ASISTENTE_SOCIAL` en estado `disponible`. | Compatibilidad con `GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible` y validación estricta en `PATCH`/`POST`. | `CP-H31-API-12`, `CP-H31-API-16` | 🟢 Cumplido | Valida `activo`, `rol_codigo = 'ASISTENTE_SOCIAL'` y `estado_operativo = 'disponible'`. |
| **CA-3:** Actualización atómica en `evento_asistencia_social` (`asistente_social_id = usuario.id` y transición `PENDIENTE → ASIGNADO`). | Transacción Kysely con `SELECT ... FOR UPDATE` y `WHERE estado = 'PENDIENTE'`. | `CP-H31-API-01`, `CP-H31-API-02`, `CP-H31-API-03`, `CP-H31-API-11` | 🟢 Cumplido | Atomicidad y control de concurrencia verificados en PostgreSQL. |
| **CA-4:** Registrar la fecha y usuario que realizó la asignación para trazabilidad (`actualizado_en = CURRENT_TIMESTAMP`). | Persistencia de fecha y de identificador del usuario que ejecuta la asignación. | `BUG-H31-API-02`, `CP-H31-API-02` | 🔴 Incumplido | Solo actualiza `actualizado_en`; no persiste el usuario que asignó (`asignado_por_id` / `actualizado_por_id`). |
| **CA-5:** Emitir notificación WebSocket `asistencia_social:actualizada` hacia sala `asistente_social` y Centro de Mando. | Publicación Socket.io / Redis Pub/Sub segura, sin fuga PII y resiliente. | `BUG-H31-API-03`, `CP-H31-API-13` | 🔴 Defecto Abierto | Emite a `asistente_social` y `centro_mando`, pero tiene broadcast global con PII, salas desincronizadas en Redis y falta de `try/catch`. |
| **CA-6:** Actualización inmediata del badge a `ASIGNADO` sin recargar. | Retorno de entidad actualizada en `200 OK` y notificación en tiempo real. | `CP-H31-API-01`, `CP-H31-API-13`, `BUG-H31-API-03` | 🟡 Parcial | Respuesta HTTP `200` correcta; depende de subsanar `BUG-H31-API-03` para sincronización Redis multi-sala sin fuga PII. |
| **CA-7:** `PATCH /api/eventos-atp/asistencia-social/{id}` requiere permiso RBAC `asistencia_social:crear`. | Validación `verificarPermiso(usuarioId, PERMISO_CREAR_ASISTENCIA_SOCIAL)` y contrato OpenAPI. | `CP-H31-API-04`, `CP-H31-API-05`, `CP-H31-API-06`, `BUG-H31-API-04` | 🟡 Parcial | RBAC runtime 100% operativo (`401`/`403`); pendiente corregir `security: [{ BearerAuth: [] }]` en OpenAPI. |


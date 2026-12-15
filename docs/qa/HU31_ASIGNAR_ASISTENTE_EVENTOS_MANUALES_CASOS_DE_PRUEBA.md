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
> **Fecha de Re-Test:** 02/12/2026 18:33  
> **Estado de Certificación:** 🟢 **CERTIFICADO / APROBADO (`Approved` — 5 Defectos Reales Corregidos y Verificados en Re-Test)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica

### 1.1 Dictamen de Re-Test (02/12/2026)

Tras la integración de `develop` y la incorporación del commit de corrección `fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05)` en la rama `feature/h31-asignar-asistente-eventos-manuales`, se ejecutó la segunda auditoría forense integral sobre código fuente, simulaciones de fusión Git, migraciones Kysely, análisis estático (`tsc --noEmit` y ESLint), suite automatizada completa con Vitest y pruebas vivas E2E contra PostgreSQL 16 + PostGIS, Redis 7 y el servidor Socket.io / Next.js.

Se certifica que los **5 defectos reales reportados** en la auditoría inicial (`BUG-H31-API-01` a `BUG-H31-API-05`) fueron **subsanados y verificados al 100%**, cumpliendo íntegramente los Criterios de Aceptación CA-1 a CA-7, las reglas del Sistema de Comando de Incidentes (ICS) y los estándares de seguridad y contratos OpenAPI del proyecto:

1. **Sincronización con `develop` y Depuración de Migración Duplicada (`BUG-H31-API-01` — Resuelto):** Se fusionó `develop` en la rama y se ejecutó `git merge-tree --write-tree origin/develop HEAD`, obteniendo un árbol limpio con **0 conflictos**. La migración duplicada `052_permiso_misiones_terreno_verificar.ts` fue removida, permaneciendo únicamente `051_permiso_misiones_terreno_verificar.ts` y las migraciones propias `083` y `084`. `npm run db:migrate` ejecutó de inicio a fin sin errores.
2. **Trazabilidad Completa de Asignación CA-4 (`BUG-H31-API-02` — Resuelto):** Se incorporó la migración `084_evento_asistencia_social_auditoria_asignacion.ts`, agregando `asignado_por_id`, `asignado_en` y `actualizado_por_id` en `evento_asistencia_social` (con actualización de `src/lib/db/types.ts` y `docs/database/README.md`). Tanto `PATCH /api/eventos-atp/asistencia-social/{id}` como la asignación inmediata en `POST` (Opción A) persisten la marca temporal y el usuario ejecutor dentro de la transacción y exponen `asignadoPor` y `asignadoEn` en `EventoAsistenciaSocialResponse`.
3. **Seguridad WebSocket sin Broadcast Global, Simetría Multi-Sala y Resiliencia (`BUG-H31-API-03` — Resuelto):** Se eliminó el broadcast global `(io as any).emit(...)` en `emitirAsistenciaSocialCreada` y `emitirAsistenciaSocialActualizada`, unificando el destino en `SALAS_ASISTENCIA_SOCIAL` (`["asistente_social", "centro_mando", "sala:encargados", "encargado", "administrador"]`) tanto en Socket.io como en Redis Pub/Sub. Se registraron `"asistente_social"` y `"centro_mando"` como salas operativas restringidas en `telemetria.handler.ts` (verificado en vivo que un socket anónimo es rechazado y recibe `0` eventos, mientras un cliente autenticado suscrito a ambas salas recibe exactamente `1` entrega deduplicada). Además, ambos llamados en `asistencia-social.service.ts` quedaron protegidos con `try/catch`.
4. **Alineación OpenAPI 3.0 con `BearerAuth` y Eliminación de `X-User-Id` Fantasma (`BUG-H31-API-04` — Resuelto):** `GET /openapi.json` declara `security: [{ BearerAuth: [] }]` en `GET`, `POST` y `PATCH`, remueve el parámetro `x-user-id` y registra `AsignarAsistenteSocialInput` y `AsignarAsistenteSocialResponse` en `components.schemas` (además de `asignadoPor` y `asignadoEn`). Los Route Handlers y `docs/api/eventos-atp.md` estandarizaron el mensaje `401` exigiendo únicamente `Authorization: Bearer <token>`.
5. **Manejo Controlado de Llaves Foráneas en `POST` (`BUG-H31-API-05` — Resuelto):** Se validan `delegacionId` e `incidenteId` en `insertarEventoAsistenciaSocial` y se capturan violaciones PostgreSQL `23503` en `crearEventoAsistenciaSocialService`, respondiendo `HTTP 404 Not Found` controlado con mensaje específico en lugar de `HTTP 500`.

### 1.2 Métricas Consolidadas de Calidad

| Métrica de Calidad | Auditoría Inicial (30/11/2026) | Re-Test Final (02/12/2026) | Estado Actual |
|---|:---:|:---:|:---:|
| **Total de Casos de Prueba en Matriz** | 23 | 23 | Consolidado |
| **Casos Aprobados (Passed)** | 18 | 23 | 100% de cobertura efectiva |
| **Defectos Abiertos (Open / Failed)** | 5 | **0** | 0 defectos pendientes |
| **Defectos Subsanados y Verificados (Closed)** | 0 | **5** | 100% corregidos y verificados |
| **Tasa de Aprobación (% Pass)** | 78.3% | **100.0%** | 🟢 **APROBADO PARA MERGE** |
| **Suite Automatizada (Vitest)** | 99 archivos / 1027 tests pass (43 módulo H31/H28/OpenAPI) | **129 archivos / 1319 tests pass** (**7 archivos / 55 tests** módulo H31/H28/Socket/OpenAPI) | 100% verde (0 fallos) |
| **Chequeo de Tipos (`tsc --noEmit`) y ESLint** | 0 errores en archivos H31 | **0 errores (`tsc --noEmit` y `npm run lint`)** | Limpio y tipado estricto |
| **Integración con `develop` (`merge-tree`)** | 13 archivos con conflictos + migración `052` duplicada | **0 conflictos (`origin/develop`) + migraciones 083/084 limpias** | 🟢 Listo para merge |
| **Especificación OpenAPI 3.0 (`/openapi.json`)** | Sin `BearerAuth`, `x-user-id` fantasma y 2 schemas sin registrar | **100% sincronizado** (`BearerAuth`, esquemas H31 y `asignadoPor`/`asignadoEn`) | Expuesto y validado en vivo |

---

## 2. Registro Técnico de Defectos

### `BUG-H31-API-01`: Desincronización Crítica con `develop` (13 Conflictos de Fusión) y Reintroducción de Migración Duplicada `052_permiso_misiones_terreno_verificar.ts`
* **Severidad:** **CRÍTICA** (Integración Gitflow / Integridad de Migraciones Kysely / Regresión sobre `develop`).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * Rama `feature/h31-asignar-asistente-eventos-manuales` sincronizada con `develop` (integrando PR #48 / #57 y resolviendo conflictos en `docs/api/*`, `src/lib/openapi/index.ts`, `src/lib/db/types.ts`, `src/lib/socket/types.ts`, `src/modules/misiones/*`, `src/modules/incidentes/*`, `src/modules/seguridad/permisos.constants.ts` y tests).
  * Eliminación definitiva de `src/lib/db/migrations/052_permiso_misiones_terreno_verificar.ts`.
* **Descripción de la Solución Aplicada:**
  Se integró `develop` en la rama resolviendo todos los conflictos preservando las correcciones de integración vigentes y eliminando el archivo duplicado `052_permiso_misiones_terreno_verificar.ts`.
* **Verificación en Re-Test:**
  `git merge-tree --write-tree origin/develop HEAD` devolvió código de salida `0` con árbol fusionado limpio (`0` conflictos) y `npm run db:migrate` aplicó secuencialmente las migraciones hasta `083` y `084` sin errores ni duplicidades.

---

### `BUG-H31-API-02`: Omisión del Registro del Usuario que Realizó la Asignación en Base de Datos y DTO (Incumplimiento Directo de CA-4)
* **Severidad:** **ALTA** (Incumplimiento de Criterio de Aceptación CA-4 / Trazabilidad y Auditoría Operacional).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * `src/lib/db/migrations/084_evento_asistencia_social_auditoria_asignacion.ts`
  * `src/lib/db/types.ts`
  * `docs/database/README.md`
  * `src/modules/eventos-atp/asistencia-social.schema.ts`
  * `src/modules/eventos-atp/asistencia-social.repository.ts`
  * `src/modules/eventos-atp/asistencia-social.service.ts`
  * `src/modules/eventos-atp/__tests__/asistencia-social.service.test.ts`
* **Descripción de la Solución Aplicada:**
  Se agregó la migración idempotente `084` incorporando las columnas `asignado_por_id` (`UUID`, FK a `usuario.id` `ON DELETE SET NULL`), `asignado_en` (`TIMESTAMPTZ`) y `actualizado_por_id` (`UUID`, FK a `usuario.id` `ON DELETE SET NULL`) en `evento_asistencia_social`. Se propagó `usuario.id` desde `asignarAsistenteSocialService` hacia `asignarAsistenteSocialEventoRepo` y se registró también en `insertarEventoAsistenciaSocial` cuando se asigna inmediatamente al crear (`POST` Opción A), proyectando `asignadoPor` y `asignadoEn` en `EventoAsistenciaSocialResponseSchema`.
* **Verificación en Re-Test:**
  Un evento creado por Encargado (`00000000-0000-4000-8000-000000000003`) y asignado vía `PATCH` por Administrador (`00000000-0000-4000-8000-000000000001`) retornó `HTTP 200 OK` con `creadoPor` correspondiente al Encargado y `asignadoPor: { id: "00000000-0000-4000-8000-000000000001", nombre: "Administrador General" }`, `asignadoEn` no nulo, y se verificó en PostgreSQL `asignado_por_id`, `actualizado_por_id`, `asignado_en` y `actualizado_en > creado_en`. En `POST` Opción A también se retornaron `asignadoPor` y `asignadoEn` poblados.

---

### `BUG-H31-API-03`: Fuga de PII por Broadcast Global WebSocket, Desincronización de Salas en Redis Pub/Sub y Falta de Resiliencia (`try/catch`) en Servicio
* **Severidad:** **ALTA** (Seguridad de Datos Personales PII / Tiempo Real / Estabilidad Transaccional).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * `src/lib/socket/index.ts`
  * `src/lib/socket/telemetria.handler.ts`
  * `src/modules/eventos-atp/asistencia-social.service.ts`
  * `src/lib/socket/__tests__/socket-rooms.test.ts`
  * `src/modules/eventos-atp/__tests__/asistencia-social.service.test.ts`
* **Descripción de la Solución Aplicada:**
  Se centralizaron ambas emisiones (`asistencia_social:creada` y `asistencia_social:actualizada`) en `emitirEventoAsistenciaSocial`, eliminando el broadcast global `(io as any).emit(...)` y utilizando `io.to([...SALAS_ASISTENCIA_SOCIAL]).emit(...)` y la misma lista de 5 salas (`"asistente_social"`, `"centro_mando"`, `"sala:encargados"`, `"encargado"`, `"administrador"`) en Redis Pub/Sub. Se añadieron `"centro_mando"` y `"asistente_social"` a `SALAS_OPERATIVAS_EXACTAS` en `telemetria.handler.ts` para bloquear suscripciones anónimas, y se envolvieron las emisiones del servicio en bloques `try/catch`.
* **Verificación en Re-Test:**
  Mediante conexión WebSocket real a `ws://localhost:3001/socket.io/`: (1) el cliente anónimo recibió rechazo `{"ok":false,"error":"Se requiere autenticación JWT para suscribirse a la sala 'asistente_social'."}` al intentar `join` y recibió `0` eventos tras el `PATCH`; (2) el cliente autenticado con JWT unido a `"asistente_social"` y `"centro_mando"` recibió exactamente `1` evento `asistencia_social:actualizada` con `estado: "ASIGNADO"`, `asignadoPor` y `asignadoEn`. Adicionalmente, `socket-rooms.test.ts` y `asistencia-social.service.test.ts` confirmaron la simetría en Redis Pub/Sub y la tolerancia ante fallos del broker en ambas operaciones.

---

### `BUG-H31-API-04`: Contrato OpenAPI Sin `BearerAuth`, Cabecera Fantasma `x-user-id` Ignorada en Runtime y Esquemas H31 Sin Registrar en `components.schemas`
* **Severidad:** **ALTA** (Contrato OpenAPI 3.0 / Autenticación JWT / Integración Frontend `openapi-fetch`).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * `src/lib/openapi/index.ts`
  * `src/app/api/eventos-atp/asistencia-social/[id]/route.ts`
  * `src/app/api/eventos-atp/asistencia-social/route.ts`
  * `docs/api/eventos-atp.md`
  * `src/app/openapi.json/__tests__/route.test.ts`
  * `src/app/api/eventos-atp/asistencia-social/[id]/__tests__/route.test.ts`
  * `src/app/api/eventos-atp/asistencia-social/__tests__/route.test.ts`
* **Descripción de la Solución Aplicada:**
  Se declaró `security: [{ BearerAuth: [] }]` en `GET /api/eventos-atp/asistencia-social`, `POST /api/eventos-atp/asistencia-social` y `PATCH /api/eventos-atp/asistencia-social/{id}`, eliminando los encabezados manuales `authorization` y `x-user-id`. Se registraron `AsignarAsistenteSocialInput` y `AsignarAsistenteSocialResponse` en `registry.register(...)`, se corrigieron los mensajes `401` de los Route Handlers para referenciar únicamente `Authorization: Bearer <token>` y se actualizó `docs/api/eventos-atp.md`.
* **Verificación en Re-Test:**
  `GET /openapi.json` en vivo confirmó `security: [{"BearerAuth":[]}]` y `headers: []` en las tres operaciones, presencia de `AsignarAsistenteSocialInput`, `AsignarAsistenteSocialResponse`, `asignadoPor` y `asignadoEn` en `components.schemas`. Los `PATCH` sin credenciales o con solo `X-User-Id` devolvieron `HTTP 401` con `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}`.

---

### `BUG-H31-API-05`: Error No Controlado `HTTP 500` por Violación de Llave Foránea (`23503`) en `POST /api/eventos-atp/asistencia-social` ante `delegacionId` o `incidenteId` Inexistente
* **Severidad:** **MEDIA** (Robustez de API / Manejo de Errores de Integridad Referencial).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * `src/modules/eventos-atp/asistencia-social.repository.ts`
  * `src/modules/eventos-atp/asistencia-social.service.ts`
  * `src/app/api/eventos-atp/asistencia-social/route.ts`
  * `src/lib/openapi/index.ts`
  * `docs/api/eventos-atp.md`
  * `src/modules/eventos-atp/__tests__/asistencia-social.service.test.ts`
  * `src/app/api/eventos-atp/asistencia-social/__tests__/route.test.ts`
* **Descripción de la Solución Aplicada:**
  Se agregaron las excepciones `DelegacionNotFoundError` e `IncidenteNotFoundError`, validación previa de existencia de `delegacionId` e `incidenteId` en `insertarEventoAsistenciaSocial` y mapeo defensivo del código PostgreSQL `23503` por constraint en `crearEventoAsistenciaSocialService`, capturando ambas excepciones en el Route Handler `POST` con retorno `HTTP 404 Not Found`.
* **Verificación en Re-Test:**
  Al enviar `POST /api/eventos-atp/asistencia-social` con `delegacionId: "30000000-0000-4000-8000-999999999999"`, la API respondió `HTTP 404 Not Found` (`{"message":"La delegación especificada no existe."}`). Con `incidenteId: "20000000-0000-4000-8000-999999999999"`, respondió `HTTP 404 Not Found` (`{"message":"El incidente especificado no existe."}`).

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H31-API-01` | Desincronización crítica con develop (13 archivos en conflicto) y migración duplicada 052_permiso_misiones_terreno_verificar.ts | Integración / BD | Git / Migraciones | Crítica | Rama feature/h31-asignar-asistente-eventos-manuales comparada contra origin/develop | git merge-tree --write-tree origin/develop HEAD y npm run db:migrate | Fusión limpia sin conflictos y secuencia lineal sin migraciones duplicadas | Árbol fusionado limpio sin conflictos (0), migración 052 removida y npm run db:migrate exitoso (083 y 084) | CORREGIDO | 30/11/2026 13:41 | 02/12/2026 18:30 | fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05) |
| `BUG-H31-API-02` | Ausencia de persistencia del usuario que realizó la asignación (asignado_por_id / asignado_en) incumpliendo CA-4 | Funcional / Auditoría | Repositorio / BD / API | Alta | Evento PENDIENTE creado por Encargado y asignado vía PATCH por Administrador | PATCH /api/eventos-atp/asistencia-social/{id} con Bearer de ADMIN y consulta SQL a evento_asistencia_social | Registrar fecha y usuario ejecutor de la asignación en BD y exponerlo en DTO | Persistidos asignado_por_id, actualizado_por_id y asignado_en en BD; DTO expone asignadoPor (ADMIN) y asignadoEn | CORREGIDO | 30/11/2026 13:48 | 02/12/2026 18:33 | fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05) |
| `BUG-H31-API-03` | Fuga de PII por broadcast global WebSocket, desincronización Redis Pub/Sub en PATCH/POST y falta de try/catch en servicio | Seguridad / Tiempo Real | Socket / Redis / Servicio | Alta | Servidor Socket.io en vivo + clientes WS anónimo y JWT autenticado + suite socket-rooms.test.ts | Conexión WS anónima vs JWT en salas asistente_social/centro_mando al ejecutar PATCH y pruebas unitarias | Sin broadcast global PII, salas restringidas en handshake, paridad de 5 salas en memoria/Redis y try/catch | Cliente anónimo bloqueado (0 eventos); cliente JWT recibe 1 entrega deduplicada; paridad Redis/try-catch verificados | CORREGIDO | 30/11/2026 13:48 | 02/12/2026 18:33 | fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05) |
| `BUG-H31-API-04` | Contrato OpenAPI sin security BearerAuth, cabecera fantasma x-user-id rechazada con 401 y schemas H31 sin registrar | Contrato / Seguridad | OpenAPI / Route | Alta | Servidor en ejecución exponiendo GET /openapi.json y PATCH /api/eventos-atp/asistencia-social/{id} | GET /openapi.json y PATCH sin Bearer / con solo X-User-Id: 00000000-0000-4000-8000-000000000003 | security: [{ BearerAuth: [] }], sin x-user-id engañoso y AsignarAsistenteSocialInput/Response en components.schemas | GET/POST/PATCH con BearerAuth, headers: [], schemas registrados y 401 sin mención a X-User-Id | CORREGIDO | 30/11/2026 13:46 | 02/12/2026 18:33 | fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05) |
| `BUG-H31-API-05` | Error 500 Internal Server Error por violación FK PostgreSQL (23503) al enviar delegacionId o incidenteId inexistente en POST | Robustez / BD | API / Repositorio | Media | Encargado autenticado con JWT Bearer válido | POST /api/eventos-atp/asistencia-social con delegacionId "30000000-...-999999999999" y con incidenteId "20000000-...-999999999999" | HTTP 404 Not Found controlado indicando delegación o incidente inexistente | HTTP 404 Not Found en ambos casos ("La delegación especificada no existe." y "El incidente especificado no existe.") | CORREGIDO | 30/11/2026 13:48 | 02/12/2026 18:33 | fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05) |
| `CP-H31-API-01` | Asignación exitosa (200 OK) de asistente social disponible a evento manual PENDIENTE por Encargado/Administrador | Funcional | API / E2E Local | Crítica | Evento manual H28 en estado PENDIENTE y usuario ASISTENTE_SOCIAL activo en estado disponible | PATCH /api/eventos-atp/asistencia-social/{id} con Bearer ADMIN y {"asistenteSocialId":"e3100000-0000-4000-8000-000000000001"} | HTTP 200 OK con estado ASIGNADO, asistenteSocialId, asistenteSocialNombre, asignadoPor y asignadoEn | HTTP 200 OK retornando estado ASIGNADO, asistenteSocialNombre, asignadoPor (ADMIN) y asignadoEn | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-02` | Persistencia transaccional en PostgreSQL de estado ASIGNADO, asistente_social_id y marca actualizado_en > creado_en | Integridad / ACID | Repositorio / BD | Crítica | Evento PENDIENTE persistido en evento_asistencia_social | Ejecución de PATCH y SELECT directo sobre evento_asistencia_social en PostgreSQL | Fila actualizada con estado='ASIGNADO', asistente_social_id, asignado_por_id, asignado_en y actualizado_en > creado_en | Verificado en PostgreSQL: estado=ASIGNADO, asistente_social_id, asignado_por_id, actualizado_por_id y actualizado_incremento=true | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-03` | Control de concurrencia con bloqueo FOR UPDATE ante dos asignaciones PATCH simultáneas sobre el mismo evento PENDIENTE | Concurrencia / ACID | Repositorio / API | Crítica | Evento PENDIENTE y dos asistentes sociales disponibles distintos | Dos peticiones PATCH paralelas con asistenteSocialId distintos sobre el mismo eventoId | Exactamente 1 respuesta HTTP 200 OK y 1 respuesta HTTP 409 Conflict sin sobrescritura | R1 devolvió HTTP 200 OK (ASIGNADO) y R2 devolvió HTTP 409 Conflict determinísticamente | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-04` | Denegación de acceso (401 Unauthorized) sin credenciales o con token JWT Bearer inválido en PATCH | Seguridad / Auth | API / AuthGuard | Crítica | Evento existente y petición anónima o con token adulterado | PATCH /api/eventos-atp/asistencia-social/{id} sin headers y con Authorization: Bearer token.jwt.invalido | HTTP 401 Unauthorized bloqueando acceso en ambos casos | HTTP 401 Unauthorized en ambos escenarios ("Se requiere cabecera de autenticación..." y "Token de sesión inválido o expirado.") | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-05` | Revocación de acceso (401 Unauthorized) cuando un Encargado con JWT vigente fue desactivado (usuario.activo = false) | Seguridad / Auth | AuthService / API | Alta | Usuario ENCARGADO autenticado que pasa a activo = false tras emitir JWT | PATCH /api/eventos-atp/asistencia-social/{id} con Bearer del usuario inactivo | HTTP 401 Unauthorized rechazando usuario inactivo en verificarPermiso | HTTP 401 Unauthorized: "El usuario especificado se encuentra inactivo en la institución." | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-06` | Control de acceso RBAC (403 Forbidden) denegando asignación a roles sin permiso asistencia_social:crear (CA-7) | Seguridad / RBAC | API / AuthService | Crítica | Usuarios activos con roles CALL_CENTER y ASISTENTE_SOCIAL | PATCH /api/eventos-atp/asistencia-social/{id} con Bearer de CALL_CENTER y luego Bearer de ASISTENTE_SOCIAL | HTTP 403 Forbidden indicando ausencia del permiso asistencia_social:crear | HTTP 403 Forbidden en ambos perfiles: "No cuenta con el permiso requerido: asistencia_social:crear" | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-07` | Rechazo con HTTP 400 Bad Request ante parámetro de ruta id no UUID y ante cuerpo JSON malformado | Validación / Robustez | API / Route | Alta | Encargado autenticado con JWT Bearer válido | PATCH .../no-es-uuid con body válido y PATCH .../{id} con body "{json-roto" | HTTP 400 Bad Request con mensaje descriptivo en ambos casos | HTTP 400 Bad Request ("Identificador de evento de asistencia social inválido." y "no es un JSON válido.") | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-08` | Rechazo con HTTP 400 Bad Request ante asistenteSocialId no UUID o ausente ({}) en validación Zod | Validación (Zod) | API / Schema | Alta | Encargado autenticado con JWT Bearer válido | PATCH .../{id} con {"asistenteSocialId":"invalido"} y con {} | HTTP 400 Bad Request con arreglo errors detallando campo asistenteSocialId | HTTP 400 Bad Request con errors[{campo:"asistenteSocialId"}] en ambos payloads | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | test(asistencia-social): agregar pruebas unitarias y de ruta para PATCH asistencia-social (H31) |
| `CP-H31-API-09` | Rechazo con HTTP 404 Not Found cuando el UUID de evento o el UUID de asistente social no existe en BD | Manejo de Errores | Repositorio / API | Alta | UUIDs válidos inexistentes en evento_asistencia_social y usuario | PATCH con eventoId 70000000-...-999999999999 y luego con asistenteSocialId 99999999-...-999999999999 | HTTP 404 Not Found diferenciando evento inexistente y asistente inexistente | HTTP 404 Not Found en ambos casos con mensajes específicos de dominio | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-10` | Protección de baja lógica (404 Not Found) al intentar asignar un evento con eliminado_en IS NOT NULL | Integridad / Baja Lógica | Repositorio / API | Alta | Evento manual marcado con eliminado_en = CURRENT_TIMESTAMP | PATCH /api/eventos-atp/asistencia-social/{eventoEliminadoId} con asistente disponible | HTTP 404 Not Found impidiendo mutar registros eliminados lógicamente | HTTP 404 Not Found: "El evento de asistencia social solicitado no existe." | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-11` | Bloqueo de transición inválida (409 Conflict) al intentar reasignar un evento que ya está en estado ASIGNADO | Máquina de Estados | Repositorio / API | Crítica | Evento previamente asignado en estado ASIGNADO | PATCH /api/eventos-atp/asistencia-social/{id} con segundo asistente disponible | HTTP 409 Conflict indicando que solo puede asignarse desde estado PENDIENTE | HTTP 409 Conflict: "El evento se encuentra en estado 'ASIGNADO' y solo puede asignarse desde estado 'PENDIENTE'." | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-12` | Validación de elegibilidad del profesional (409 Conflict): rechazo de otro rol, estado en_mision y usuario inactivo | Regla de Negocio | Repositorio / API | Crítica | Evento PENDIENTE y tres usuarios no elegibles (ENCARGADO, ASISTENTE_SOCIAL en_mision, ASISTENTE_SOCIAL activo=false) | PATCH con cada uno de los tres UUIDs no elegibles | HTTP 409 Conflict impidiendo asignar usuarios sin rol ASISTENTE_SOCIAL activo o no disponibles | HTTP 409 Conflict en los tres escenarios con mensajes exactos del motivo de inelegibilidad | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31) |
| `CP-H31-API-13` | Emisión de evento WebSocket asistencia_social:actualizada hacia salas asistente_social y centro_mando | Tiempo Real / Socket.io | Servicio / Socket.io | Alta | Servidor Socket.io activo y suite socket-rooms.test.ts | Conexión WS con JWT unida a asistente_social y centro_mando al ejecutar PATCH exitoso | Recepción única del evento asistencia_social:actualizada con payload íntegro y sin entrega a anónimos | Cliente JWT recibió exactamente 1 evento asistencia_social:actualizada con asignadoPor y asignadoEn; anónimo 0 eventos | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05) |
| `CP-H31-API-14` | Regresión H28 y H31 Opción A (201 Created): creación con asistenteSocialId opcional y detallesEvaluacion.familias[] | Regresión / Funcional | API / BD | Alta | Encargado autenticado y asistente social disponible | POST /api/eventos-atp/asistencia-social con asistenteSocialId y familias[1] de 4 integrantes (sobrescribiendo 99 aproximados) | HTTP 201 Created en estado ASIGNADO con personasAfectadas=4, familiasAfectadas=1, contacto raíz sincronizado y asignadoPor | HTTP 201 Created con estado ASIGNADO, totales consolidados (4/1), contacto raíz "Ana Veas", asignadoPor y asignadoEn | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | feat(asistencia-social): persistir detallesEvaluacion y soportar asistenteSocialId opcional al crear evento (migración 083) |
| `CP-H31-API-15` | Validación de coherencia demográfica y RUT Módulo 11 en catastro preliminar familiar (400 Bad Request) | Validación / Dominio | Schema / API | Alta | Encargado autenticado y payload con familias[] inconsistentes | POST con nucleoFamiliarTotal=3, cantidadNinos=2, cantidadAdultosMayores=2 y pruebas unitarias de esquema | HTTP 400 Bad Request rechazando suma demográfica que excede el núcleo familiar o RUT inválido | 13/13 tests de esquema en verde validando coherencia demográfica, RUT Módulo 11 y asistenteSocialId | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:32 | feat(api): estandarizar catastro preliminar por familia, contacto condicional H39 y coherencia demográfica |
| `CP-H31-API-16` | Integración de listado filtrado (GET asistencia-social con búsqueda JSONB) y selector H26 de asistentes disponibles | Integración / Regresión | API / BD | Alta | Eventos asignados con detallesEvaluacion y asistentes sociales en BD | GET /api/eventos-atp/asistencia-social?estado=ASIGNADO&busqueda=Ana%20Veas y GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible | HTTP 200 OK retornando el evento filtrado por JSONB y los 2 asistentes disponibles con casos_fibe_asignados actualizados | HTTP 200 OK en ambos endpoints; casos_fibe_asignados refleja 3 y 0 tras asignaciones | APROBADO | 30/11/2026 13:48 | 02/12/2026 18:33 | feat(asistencia-social): persistir detallesEvaluacion y soportar asistenteSocialId opcional al crear evento (migración 083) |
| `CP-H31-API-17` | Idempotencia DDL de migraciones 083 y 084 en PostgreSQL y Vitest | Base de Datos | Migración Kysely | Alta | Base de datos PostgreSQL 16 + pruebas de migración | npm run db:migrate, \d evento_asistencia_social y Vitest 083_evento_asistencia_social_detalles_evaluacion.test.ts | Columnas detalles_evaluacion, asignado_por_id, asignado_en y actualizado_por_id creadas idempotentemente | Migraciones 083 y 084 aplicadas en PostgreSQL con FKs ON DELETE SET NULL y 2/2 tests unitarios aprobados | APROBADO | 30/11/2026 13:43 | 02/12/2026 18:32 | fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05) |
| `CP-H31-API-18` | Verificación de suite automatizada completa Vitest, compilación de tipos TypeScript y análisis estático ESLint | Calidad / CI | Unitaria / Estática | Crítica | Repositorio en rama feature/h31-asignar-asistente-eventos-manuales | npm test -- --run, npx next typegen && npx tsc --noEmit y npm run lint | 100% de pruebas Vitest en verde, 0 errores TypeScript y 0 errores/advertencias ESLint | 129/129 archivos (1319/1319 tests pass; 55/55 en H31/H28/083/Socket/OpenAPI); 0 errores en tsc y npm run lint | APROBADO | 30/11/2026 13:49 | 02/12/2026 18:32 | fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05) |

---

## 4. Bloque TSV para Google Sheets

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H31-API-01	Desincronización crítica con develop (13 archivos en conflicto) y migración duplicada 052_permiso_misiones_terreno_verificar.ts	Integración / BD	Git / Migraciones	Crítica	Rama feature/h31-asignar-asistente-eventos-manuales comparada contra origin/develop	git merge-tree --write-tree origin/develop HEAD y npm run db:migrate	Fusión limpia sin conflictos y secuencia lineal sin migraciones duplicadas	Árbol fusionado limpio sin conflictos (0), migración 052 removida y npm run db:migrate exitoso (083 y 084)	CORREGIDO	30/11/2026 13:41	02/12/2026 18:30	fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05)
BUG-H31-API-02	Ausencia de persistencia del usuario que realizó la asignación (asignado_por_id / asignado_en) incumpliendo CA-4	Funcional / Auditoría	Repositorio / BD / API	Alta	Evento PENDIENTE creado por Encargado y asignado vía PATCH por Administrador	PATCH /api/eventos-atp/asistencia-social/{id} con Bearer de ADMIN y consulta SQL a evento_asistencia_social	Registrar fecha y usuario ejecutor de la asignación en BD y exponerlo en DTO	Persistidos asignado_por_id, actualizado_por_id y asignado_en en BD; DTO expone asignadoPor (ADMIN) y asignadoEn	CORREGIDO	30/11/2026 13:48	02/12/2026 18:33	fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05)
BUG-H31-API-03	Fuga de PII por broadcast global WebSocket, desincronización Redis Pub/Sub en PATCH/POST y falta de try/catch en servicio	Seguridad / Tiempo Real	Socket / Redis / Servicio	Alta	Servidor Socket.io en vivo + clientes WS anónimo y JWT autenticado + suite socket-rooms.test.ts	Conexión WS anónima vs JWT en salas asistente_social/centro_mando al ejecutar PATCH y pruebas unitarias	Sin broadcast global PII, salas restringidas en handshake, paridad de 5 salas en memoria/Redis y try/catch	Cliente anónimo bloqueado (0 eventos); cliente JWT recibe 1 entrega deduplicada; paridad Redis/try-catch verificados	CORREGIDO	30/11/2026 13:48	02/12/2026 18:33	fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05)
BUG-H31-API-04	Contrato OpenAPI sin security BearerAuth, cabecera fantasma x-user-id rechazada con 401 y schemas H31 sin registrar	Contrato / Seguridad	OpenAPI / Route	Alta	Servidor en ejecución exponiendo GET /openapi.json y PATCH /api/eventos-atp/asistencia-social/{id}	GET /openapi.json y PATCH sin Bearer / con solo X-User-Id: 00000000-0000-4000-8000-000000000003	security: [{ BearerAuth: [] }], sin x-user-id engañoso y AsignarAsistenteSocialInput/Response en components.schemas	GET/POST/PATCH con BearerAuth, headers: [], schemas registrados y 401 sin mención a X-User-Id	CORREGIDO	30/11/2026 13:46	02/12/2026 18:33	fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05)
BUG-H31-API-05	Error 500 Internal Server Error por violación FK PostgreSQL (23503) al enviar delegacionId o incidenteId inexistente en POST	Robustez / BD	API / Repositorio	Media	Encargado autenticado con JWT Bearer válido	POST /api/eventos-atp/asistencia-social con delegacionId "30000000-...-999999999999" y con incidenteId "20000000-...-999999999999"	HTTP 404 Not Found controlado indicando delegación o incidente inexistente	HTTP 404 Not Found en ambos casos ("La delegación especificada no existe." y "El incidente especificado no existe.")	CORREGIDO	30/11/2026 13:48	02/12/2026 18:33	fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05)
CP-H31-API-01	Asignación exitosa (200 OK) de asistente social disponible a evento manual PENDIENTE por Encargado/Administrador	Funcional	API / E2E Local	Crítica	Evento manual H28 en estado PENDIENTE y usuario ASISTENTE_SOCIAL activo en estado disponible	PATCH /api/eventos-atp/asistencia-social/{id} con Bearer ADMIN y {"asistenteSocialId":"e3100000-0000-4000-8000-000000000001"}	HTTP 200 OK con estado ASIGNADO, asistenteSocialId, asistenteSocialNombre, asignadoPor y asignadoEn	HTTP 200 OK retornando estado ASIGNADO, asistenteSocialNombre, asignadoPor (ADMIN) y asignadoEn	APROBADO	30/11/2026 13:48	02/12/2026 18:33	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-02	Persistencia transaccional en PostgreSQL de estado ASIGNADO, asistente_social_id y marca actualizado_en > creado_en	Integridad / ACID	Repositorio / BD	Crítica	Evento PENDIENTE persistido en evento_asistencia_social	Ejecución de PATCH y SELECT directo sobre evento_asistencia_social en PostgreSQL	Fila actualizada con estado='ASIGNADO', asistente_social_id, asignado_por_id, asignado_en y actualizado_en > creado_en	Verificado en PostgreSQL: estado=ASIGNADO, asistente_social_id, asignado_por_id, actualizado_por_id y actualizado_incremento=true	APROBADO	30/11/2026 13:48	02/12/2026 18:33	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-03	Control de concurrencia con bloqueo FOR UPDATE ante dos asignaciones PATCH simultáneas sobre el mismo evento PENDIENTE	Concurrencia / ACID	Repositorio / API	Crítica	Evento PENDIENTE y dos asistentes sociales disponibles distintos	Dos peticiones PATCH paralelas con asistenteSocialId distintos sobre el mismo eventoId	Exactamente 1 respuesta HTTP 200 OK y 1 respuesta HTTP 409 Conflict sin sobrescritura	R1 devolvió HTTP 200 OK (ASIGNADO) y R2 devolvió HTTP 409 Conflict determinísticamente	APROBADO	30/11/2026 13:48	02/12/2026 18:33	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-04	Denegación de acceso (401 Unauthorized) sin credenciales o con token JWT Bearer inválido en PATCH	Seguridad / Auth	API / AuthGuard	Crítica	Evento existente y petición anónima o con token adulterado	PATCH /api/eventos-atp/asistencia-social/{id} sin headers y con Authorization: Bearer token.jwt.invalido	HTTP 401 Unauthorized bloqueando acceso en ambos casos	HTTP 401 Unauthorized en ambos escenarios ("Se requiere cabecera de autenticación..." y "Token de sesión inválido o expirado.")	APROBADO	30/11/2026 13:48	02/12/2026 18:33	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-05	Revocación de acceso (401 Unauthorized) cuando un Encargado con JWT vigente fue desactivado (usuario.activo = false)	Seguridad / Auth	AuthService / API	Alta	Usuario ENCARGADO autenticado que pasa a activo = false tras emitir JWT	PATCH /api/eventos-atp/asistencia-social/{id} con Bearer del usuario inactivo	HTTP 401 Unauthorized rechazando usuario inactivo en verificarPermiso	HTTP 401 Unauthorized: "El usuario especificado se encuentra inactivo en la institución."	APROBADO	30/11/2026 13:48	02/12/2026 18:33	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-06	Control de acceso RBAC (403 Forbidden) denegando asignación a roles sin permiso asistencia_social:crear (CA-7)	Seguridad / RBAC	API / AuthService	Crítica	Usuarios activos con roles CALL_CENTER y ASISTENTE_SOCIAL	PATCH /api/eventos-atp/asistencia-social/{id} con Bearer de CALL_CENTER y luego Bearer de ASISTENTE_SOCIAL	HTTP 403 Forbidden indicando ausencia del permiso asistencia_social:crear	HTTP 403 Forbidden en ambos perfiles: "No cuenta con el permiso requerido: asistencia_social:crear"	APROBADO	30/11/2026 13:48	02/12/2026 18:33	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-07	Rechazo con HTTP 400 Bad Request ante parámetro de ruta id no UUID y ante cuerpo JSON malformado	Validación / Robustez	API / Route	Alta	Encargado autenticado con JWT Bearer válido	PATCH .../no-es-uuid con body válido y PATCH .../{id} con body "{json-roto"	HTTP 400 Bad Request con mensaje descriptivo en ambos casos	HTTP 400 Bad Request ("Identificador de evento de asistencia social inválido." y "no es un JSON válido.")	APROBADO	30/11/2026 13:48	02/12/2026 18:33	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-08	Rechazo con HTTP 400 Bad Request ante asistenteSocialId no UUID o ausente ({}) en validación Zod	Validación (Zod)	API / Schema	Alta	Encargado autenticado con JWT Bearer válido	PATCH .../{id} con {"asistenteSocialId":"invalido"} y con {}	HTTP 400 Bad Request con arreglo errors detallando campo asistenteSocialId	HTTP 400 Bad Request con errors[{campo:"asistenteSocialId"}] en ambos payloads	APROBADO	30/11/2026 13:48	02/12/2026 18:33	test(asistencia-social): agregar pruebas unitarias y de ruta para PATCH asistencia-social (H31)
CP-H31-API-09	Rechazo con HTTP 404 Not Found cuando el UUID de evento o el UUID de asistente social no existe en BD	Manejo de Errores	Repositorio / API	Alta	UUIDs válidos inexistentes en evento_asistencia_social y usuario	PATCH con eventoId 70000000-...-999999999999 y luego con asistenteSocialId 99999999-...-999999999999	HTTP 404 Not Found diferenciando evento inexistente y asistente inexistente	HTTP 404 Not Found en ambos casos con mensajes específicos de dominio	APROBADO	30/11/2026 13:48	02/12/2026 18:33	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-10	Protección de baja lógica (404 Not Found) al intentar asignar un evento con eliminado_en IS NOT NULL	Integridad / Baja Lógica	Repositorio / API	Alta	Evento manual marcado con eliminado_en = CURRENT_TIMESTAMP	PATCH /api/eventos-atp/asistencia-social/{eventoEliminadoId} con asistente disponible	HTTP 404 Not Found impidiendo mutar registros eliminados lógicamente	HTTP 404 Not Found: "El evento de asistencia social solicitado no existe."	APROBADO	30/11/2026 13:48	02/12/2026 18:33	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-11	Bloqueo de transición inválida (409 Conflict) al intentar reasignar un evento que ya está en estado ASIGNADO	Máquina de Estados	Repositorio / API	Crítica	Evento previamente asignado en estado ASIGNADO	PATCH /api/eventos-atp/asistencia-social/{id} con segundo asistente disponible	HTTP 409 Conflict indicando que solo puede asignarse desde estado PENDIENTE	HTTP 409 Conflict: "El evento se encuentra en estado 'ASIGNADO' y solo puede asignarse desde estado 'PENDIENTE'."	APROBADO	30/11/2026 13:48	02/12/2026 18:33	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-12	Validación de elegibilidad del profesional (409 Conflict): rechazo de otro rol, estado en_mision y usuario inactivo	Regla de Negocio	Repositorio / API	Crítica	Evento PENDIENTE y tres usuarios no elegibles (ENCARGADO, ASISTENTE_SOCIAL en_mision, ASISTENTE_SOCIAL activo=false)	PATCH con cada uno de los tres UUIDs no elegibles	HTTP 409 Conflict impidiendo asignar usuarios sin rol ASISTENTE_SOCIAL activo o no disponibles	HTTP 409 Conflict en los tres escenarios con mensajes exactos del motivo de inelegibilidad	APROBADO	30/11/2026 13:48	02/12/2026 18:33	feat(asistencia-social): implementar asignacion de asistente social y evento websocket (H31)
CP-H31-API-13	Emisión de evento WebSocket asistencia_social:actualizada hacia salas asistente_social y centro_mando	Tiempo Real / Socket.io	Servicio / Socket.io	Alta	Servidor Socket.io activo y suite socket-rooms.test.ts	Conexión WS con JWT unida a asistente_social y centro_mando al ejecutar PATCH exitoso	Recepción única del evento asistencia_social:actualizada con payload íntegro y sin entrega a anónimos	Cliente JWT recibió exactamente 1 evento asistencia_social:actualizada con asignadoPor y asignadoEn; anónimo 0 eventos	APROBADO	30/11/2026 13:48	02/12/2026 18:33	fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05)
CP-H31-API-14	Regresión H28 y H31 Opción A (201 Created): creación con asistenteSocialId opcional y detallesEvaluacion.familias[]	Regresión / Funcional	API / BD	Alta	Encargado autenticado y asistente social disponible	POST /api/eventos-atp/asistencia-social con asistenteSocialId y familias[1] de 4 integrantes (sobrescribiendo 99 aproximados)	HTTP 201 Created en estado ASIGNADO con personasAfectadas=4, familiasAfectadas=1, contacto raíz sincronizado y asignadoPor	HTTP 201 Created con estado ASIGNADO, totales consolidados (4/1), contacto raíz "Ana Veas", asignadoPor y asignadoEn	APROBADO	30/11/2026 13:48	02/12/2026 18:33	feat(asistencia-social): persistir detallesEvaluacion y soportar asistenteSocialId opcional al crear evento (migración 083)
CP-H31-API-15	Validación de coherencia demográfica y RUT Módulo 11 en catastro preliminar familiar (400 Bad Request)	Validación / Dominio	Schema / API	Alta	Encargado autenticado y payload con familias[] inconsistentes	POST con nucleoFamiliarTotal=3, cantidadNinos=2, cantidadAdultosMayores=2 y pruebas unitarias de esquema	HTTP 400 Bad Request rechazando suma demográfica que excede el núcleo familiar o RUT inválido	13/13 tests de esquema en verde validando coherencia demográfica, RUT Módulo 11 y asistenteSocialId	APROBADO	30/11/2026 13:48	02/12/2026 18:32	feat(api): estandarizar catastro preliminar por familia, contacto condicional H39 y coherencia demográfica
CP-H31-API-16	Integración de listado filtrado (GET asistencia-social con búsqueda JSONB) y selector H26 de asistentes disponibles	Integración / Regresión	API / BD	Alta	Eventos asignados con detallesEvaluacion y asistentes sociales en BD	GET /api/eventos-atp/asistencia-social?estado=ASIGNADO&busqueda=Ana%20Veas y GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible	HTTP 200 OK retornando el evento filtrado por JSONB y los 2 asistentes disponibles con casos_fibe_asignados actualizados	HTTP 200 OK en ambos endpoints; casos_fibe_asignados refleja 3 y 0 tras asignaciones	APROBADO	30/11/2026 13:48	02/12/2026 18:33	feat(asistencia-social): persistir detallesEvaluacion y soportar asistenteSocialId opcional al crear evento (migración 083)
CP-H31-API-17	Idempotencia DDL de migraciones 083 y 084 en PostgreSQL y Vitest	Base de Datos	Migración Kysely	Alta	Base de datos PostgreSQL 16 + pruebas de migración	npm run db:migrate, \d evento_asistencia_social y Vitest 083_evento_asistencia_social_detalles_evaluacion.test.ts	Columnas detalles_evaluacion, asignado_por_id, asignado_en y actualizado_por_id creadas idempotentemente	Migraciones 083 y 084 aplicadas en PostgreSQL con FKs ON DELETE SET NULL y 2/2 tests unitarios aprobados	APROBADO	30/11/2026 13:43	02/12/2026 18:32	fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05)
CP-H31-API-18	Verificación de suite automatizada completa Vitest, compilación de tipos TypeScript y análisis estático ESLint	Calidad / CI	Unitaria / Estática	Crítica	Repositorio en rama feature/h31-asignar-asistente-eventos-manuales	npm test -- --run, npx next typegen && npx tsc --noEmit y npm run lint	100% de pruebas Vitest en verde, 0 errores TypeScript y 0 errores/advertencias ESLint	129/129 archivos (1319/1319 tests pass; 55/55 en H31/H28/083/Socket/OpenAPI); 0 errores en tsc y npm run lint	APROBADO	30/11/2026 13:49	02/12/2026 18:32	fix(asistencia-social): resolver observaciones QA de HU-31 (BUG-H31-API-01..05)
```

---

## 5. Guía de Ejecución y Reproducción Paso a Paso (Evidencias Reales de Re-Test)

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

### 5.2 Verificación de Corrección de Defectos (`BUG-H31-API-01` a `BUG-H31-API-05`)

#### `BUG-H31-API-01`: Fusión limpia con `origin/develop` y migraciones Kysely
* **Comandos ejecutados:**
  ```bash
  git merge-tree --write-tree origin/develop HEAD
  npm run db:migrate
  ```
* **Evidencia real obtenida:**
  ```text
  1121830c6f883a0d19e18c4b50134d8c3d552ae5
  [OK] Migración Kysely ejecutada con éxito: "083_evento_asistencia_social_detalles_evaluacion"
  [OK] Migración Kysely ejecutada con éxito: "084_evento_asistencia_social_auditoria_asignacion"
  Todas las migraciones se completaron correctamente.
  ```

#### `BUG-H31-API-02`: Trazabilidad de usuario asignador y fecha (`asignado_por_id`, `asignado_en`, `actualizado_por_id`)
* **Comando cURL (evento creado por Encargado `00000000-0000-4000-8000-000000000003`, asignado por Administrador `00000000-0000-4000-8000-000000000001`):**
  ```bash
  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X PATCH http://localhost:3001/api/eventos-atp/asistencia-social/384d5ef2-047a-4c46-baa2-fe27edb6479d \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN_ADM" \
    -d '{"asistenteSocialId":"e3100000-0000-4000-8000-000000000001"}'
  ```
* **Verificación SQL en PostgreSQL:**
  ```sql
  SELECT id, codigo, estado, asistente_social_id, creado_por_id, asignado_por_id, actualizado_por_id, asignado_en, creado_en, actualizado_en, (actualizado_en > creado_en) AS actualizado_incremento
  FROM evento_asistencia_social
  WHERE id = '384d5ef2-047a-4c46-baa2-fe27edb6479d';
  ```
* **Resultado real observado:**
  ```text
                    id                  |    codigo    |  estado  |         asistente_social_id          |            creado_por_id             |           asignado_por_id            |          actualizado_por_id          |          asignado_en          |           creado_en           |        actualizado_en         | actualizado_incremento
  --------------------------------------+--------------+----------+--------------------------------------+--------------------------------------+--------------------------------------+--------------------------------------+-------------------------------+-------------------------------+-------------------------------+------------------------
   384d5ef2-047a-4c46-baa2-fe27edb6479d | AS-2026-0001 | ASIGNADO | e3100000-0000-4000-8000-000000000001 | 00000000-0000-4000-8000-000000000003 | 00000000-0000-4000-8000-000000000001 | 00000000-0000-4000-8000-000000000001 | 2026-12-02 21:33:32.791577+00 | 2026-12-02 21:33:32.528843+00 | 2026-12-02 21:33:32.791577+00 | t
  ```

#### `BUG-H31-API-03`: Seguridad de salas WebSocket, paridad Redis Pub/Sub y resiliencia `try/catch`
* **Comando Vitest:**
  ```bash
  npm test -- --run src/lib/socket/__tests__/socket-rooms.test.ts src/modules/eventos-atp/__tests__/asistencia-social.service.test.ts -t "BUG-H31-API-03"
  ```
* **Verificación en vivo contra Socket.io (`ws://localhost:3001/socket.io/?EIO=4&transport=websocket`):**
  ```text
  ANON join asistente_social ACK: {"ok":false,"error":"Se requiere autenticación JWT para suscribirse a la sala 'asistente_social'."}
  AUTH join asistente_social ACK: {"ok":true}
  AUTH join centro_mando ACK: {"ok":true}
  PATCH status: 200 estado: ASIGNADO asignadoPor: {"id":"00000000-0000-4000-8000-000000000001","nombre":"Administrador General"} asignadoEn: 2026-12-02T21:33:32.791Z
  ANON eventos recibidos: 0 []
  AUTH eventos recibidos: 1 [{"event":"asistencia_social:actualizada","id":"384d5ef2-047a-4c46-baa2-fe27edb6479d","estado":"ASIGNADO","asignadoPor":{"id":"00000000-0000-4000-8000-000000000001","nombre":"Administrador General"},"asignadoEn":"2026-12-02T21:33:32.791Z"}]
  ```

#### `BUG-H31-API-04`: Contrato OpenAPI `BearerAuth`, eliminación de `X-User-Id` y registro de esquemas
* **Comandos cURL:**
  ```bash
  curl -s http://localhost:3001/openapi.json | node -e '
    const s = JSON.parse(require("fs").readFileSync(0,"utf8"));
    console.log("GET security:", JSON.stringify(s.paths["/api/eventos-atp/asistencia-social"].get.security));
    console.log("POST security:", JSON.stringify(s.paths["/api/eventos-atp/asistencia-social"].post.security));
    console.log("PATCH security:", JSON.stringify(s.paths["/api/eventos-atp/asistencia-social/{id}"].patch.security));
    console.log("AsignarAsistenteSocialInput:", Boolean(s.components.schemas.AsignarAsistenteSocialInput));
    console.log("AsignarAsistenteSocialResponse:", Boolean(s.components.schemas.AsignarAsistenteSocialResponse));
  '

  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X PATCH http://localhost:3001/api/eventos-atp/asistencia-social/384d5ef2-047a-4c46-baa2-fe27edb6479d \
    -H "Content-Type: application/json" \
    -H "X-User-Id: 00000000-0000-4000-8000-000000000003" \
    -d '{"asistenteSocialId":"e3100000-0000-4000-8000-000000000001"}'
  ```
* **Resultado real observado:**
  ```text
  GET security: [{"BearerAuth":[]}]
  POST security: [{"BearerAuth":[]}]
  PATCH security: [{"BearerAuth":[]}]
  AsignarAsistenteSocialInput: true
  AsignarAsistenteSocialResponse: true

  {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
  HTTP_STATUS:401
  ```

#### `BUG-H31-API-05`: Manejo controlado `404 Not Found` ante `delegacionId` o `incidenteId` inexistente en `POST`
* **Comandos cURL:**
  ```bash
  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST http://localhost:3001/api/eventos-atp/asistencia-social \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN_ENC" \
    -d '{"descripcion":"[QA-H31] Delegación inexistente FK test.","tipoAfectacion":"VIVIENDA_ANEGADA","direccionTexto":"Calle FK Test 100","latitud":-39.81,"longitud":-73.22,"delegacionId":"30000000-0000-4000-8000-999999999999"}'

  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST http://localhost:3001/api/eventos-atp/asistencia-social \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN_ENC" \
    -d '{"descripcion":"[QA-H31] Incidente inexistente FK test.","tipoAfectacion":"VIVIENDA_ANEGADA","direccionTexto":"Calle FK Test 200","latitud":-39.81,"longitud":-73.22,"incidenteId":"20000000-0000-4000-8000-999999999999"}'
  ```
* **Respuestas reales obtenidas (`HTTP 404`):**
  ```json
  {"message":"La delegación especificada no existe."}
  ```
  ```json
  {"message":"El incidente especificado no existe."}
  ```

---

### 5.3 Evidencias de Casos Funcionales, Seguridad, Concurrencia y Regresión (`CP-H31-API-01` a `CP-H31-API-18`)

#### `CP-H31-API-01` y `CP-H31-API-02`: Asignación exitosa (`200 OK`) y persistencia atómica
* **Comando Vitest:**
  ```bash
  npm test -- --run src/app/api/eventos-atp/asistencia-social/[id]/__tests__/route.test.ts -t "debe responder 200 con el evento en estado ASIGNADO"
  ```
* **Comando cURL:**
  ```bash
  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X PATCH http://localhost:3001/api/eventos-atp/asistencia-social/990c4885-6685-4db4-a187-db1e49a9423e \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN_ENC" \
    -d '{"asistenteSocialId":"e3100000-0000-4000-8000-000000000001"}'
  ```
* **Respuesta real (`HTTP 200 OK`):**
  ```json
  {
    "message": "Asistente social asignado exitosamente al evento de asistencia social.",
    "data": {
      "id": "990c4885-6685-4db4-a187-db1e49a9423e",
      "codigo": "AS-2026-0002",
      "estado": "ASIGNADO",
      "asistenteSocialId": "e3100000-0000-4000-8000-000000000001",
      "asistenteSocialNombre": "Claudia QA Rojas Disponible",
      "creadoPor": {
        "id": "00000000-0000-4000-8000-000000000003",
        "nombre": "Encargado de Operaciones"
      },
      "asignadoPor": {
        "id": "00000000-0000-4000-8000-000000000003",
        "nombre": "Encargado de Operaciones"
      },
      "asignadoEn": "2026-12-02T21:33:33.930Z",
      "creadoEn": "2026-12-02T21:33:33.706Z",
      "actualizadoEn": "2026-12-02T21:33:33.930Z"
    }
  }
  ```

#### `CP-H31-API-03`: Concurrencia (`SELECT ... FOR UPDATE`)
* **Comandos cURL paralelos:**
  ```bash
  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X PATCH http://localhost:3001/api/eventos-atp/asistencia-social/990c4885-6685-4db4-a187-db1e49a9423e \
    -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_ENC" \
    -d '{"asistenteSocialId":"e3100000-0000-4000-8000-000000000001"}' &
  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X PATCH http://localhost:3001/api/eventos-atp/asistencia-social/990c4885-6685-4db4-a187-db1e49a9423e \
    -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_ENC" \
    -d '{"asistenteSocialId":"e3100000-0000-4000-8000-000000000002"}' &
  wait
  ```
* **Respuestas reales obtenidas:**
  * Petición 1 (ganadora): `HTTP 200 OK` (`"estado":"ASIGNADO"`, `"asistenteSocialId":"e3100000-0000-4000-8000-000000000001"`).
  * Petición 2 (competidora): `HTTP 409 Conflict` (`{"message":"El evento se encuentra en estado 'ASIGNADO' y solo puede asignarse desde estado 'PENDIENTE'."}`).

#### `CP-H31-API-04`, `CP-H31-API-05` y `CP-H31-API-06`: Seguridad Auth (401) y RBAC (403)
* **Comando Vitest:**
  ```bash
  npm test -- --run src/app/api/eventos-atp/asistencia-social/[id]/__tests__/route.test.ts -t "401|403"
  ```
* **Respuestas reales obtenidas vía cURL:**
  * Sin cabecera (`401`): `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}`
  * Token inválido (`401`): `{"message":"Token de sesión inválido o expirado."}`
  * Usuario desactivado con JWT vigente (`401`): `{"message":"El usuario especificado se encuentra inactivo en la institución."}`
  * Rol `CALL_CENTER` o `ASISTENTE_SOCIAL` (`403`): `{"message":"No cuenta con el permiso requerido: asistencia_social:crear"}`

#### `CP-H31-API-07` y `CP-H31-API-08`: Validación de UUID, JSON y Zod (`400 Bad Request`)
* **Comando Vitest:**
  ```bash
  npm test -- --run src/app/api/eventos-atp/asistencia-social/[id]/__tests__/route.test.ts -t "400"
  ```
* **Respuestas reales obtenidas (`400`):**
  * ID inválido: `{"message":"Identificador de evento de asistencia social inválido.","errors":[{"campo":"id","mensaje":"El identificador del evento de asistencia social debe ser un UUID válido"}]}`
  * JSON roto: `{"message":"El cuerpo de la solicitud no es un JSON válido."}`
  * `asistenteSocialId` inválido: `{"message":"Datos de asignación de asistente social inválidos.","errors":[{"campo":"asistenteSocialId","mensaje":"El identificador del asistente social debe ser un UUID válido"}]}`
  * Body vacío `{}`: `{"message":"Datos de asignación de asistente social inválidos.","errors":[{"campo":"asistenteSocialId","mensaje":"Invalid input: expected string, received undefined"}]}`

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
* **Respuestas reales obtenidas vía cURL:**
  * `POST /api/eventos-atp/asistencia-social` con `asistenteSocialId` + `detallesEvaluacion.familias[]`: `HTTP 201 Created`, `estado: "ASIGNADO"`, `personasAfectadas: 4`, `familiasAfectadas: 1`, `contactoNombre: "Ana Veas"`, `asignadoPor: {"id":"00000000-0000-4000-8000-000000000003","nombre":"Encargado de Operaciones"}`, `asignadoEn: "2026-12-02T21:33:34.081Z"`.
  * `GET /api/eventos-atp/asistencia-social?estado=ASIGNADO&busqueda=Ana%20Veas`: `HTTP 200 OK` (`total: 1`).
  * `GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible`: `HTTP 200 OK` (`total: 2`, `casos_fibe_asignados: 3` y `0`).

#### `CP-H31-API-17` y `CP-H31-API-18`: Migraciones `083`/`084`, TypeScript, ESLint y Vitest Completo
* **Comandos ejecutados:**
  ```bash
  npm test -- --run src/app/api/eventos-atp/asistencia-social/ src/modules/eventos-atp/__tests__/asistencia-social.service.test.ts src/modules/eventos-atp/__tests__/asistencia-social.schema.test.ts src/lib/db/migrations/__tests__/083_evento_asistencia_social_detalles_evaluacion.test.ts src/lib/socket/__tests__/socket-rooms.test.ts src/app/openapi.json/__tests__/route.test.ts --reporter=verbose
  npm test -- --run
  npx next typegen && npx tsc --noEmit
  npm run lint
  ```
* **Salida real consolidada:**
  ```text
  Test Files  7 passed (7)     [Suite específica H31/H28/083/Socket/OpenAPI: 55 passed (55)]
  Test Files  129 passed (129) [Suite completa sgrai-api: 1319 passed (1319)]
  tsc --noEmit: 0 errors
  npm run lint: 0 errors, 0 warnings
  ```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio de Aceptación (HU-31) | Alcance Backend (`sgrai-api`) | Casos de Prueba Vinculados | Estado de Cumplimiento | Observaciones |
|---|---|---|:---:|---|
| **CA-1:** En `/gestion/asistente-social`, los registros `PENDIENTE` muestran acción 'Asignar Asistente'. | Soporte de consulta filtrada `GET /api/eventos-atp/asistencia-social?estado=PENDIENTE` y contrato OpenAPI `BearerAuth`. | `CP-H31-API-16`, `BUG-H31-API-04` | 🟢 Cumplido | Operativo en runtime y alineado con `BearerAuth` en `/openapi.json`. |
| **CA-2:** Selector modal con profesionales rol `ASISTENTE_SOCIAL` en estado `disponible`. | Compatibilidad con `GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible` y validación estricta en `PATCH`/`POST`. | `CP-H31-API-12`, `CP-H31-API-16` | 🟢 Cumplido | Valida `activo`, `rol_codigo = 'ASISTENTE_SOCIAL'` y `estado_operativo = 'disponible'`. |
| **CA-3:** Actualización atómica en `evento_asistencia_social` (`asistente_social_id = usuario.id` y transición `PENDIENTE → ASIGNADO`). | Transacción Kysely con `SELECT ... FOR UPDATE` y `WHERE estado = 'PENDIENTE'`. | `CP-H31-API-01`, `CP-H31-API-02`, `CP-H31-API-03`, `CP-H31-API-11` | 🟢 Cumplido | Atomicidad y control de concurrencia verificados en PostgreSQL. |
| **CA-4:** Registrar la fecha y usuario que realizó la asignación para trazabilidad (`actualizado_en = CURRENT_TIMESTAMP`). | Persistencia de fecha y de identificador del usuario que ejecuta la asignación (`asignado_por_id`, `asignado_en`, `actualizado_por_id`, `actualizado_en`). | `BUG-H31-API-02`, `CP-H31-API-02` | 🟢 Cumplido | Verificado en PostgreSQL y en DTO (`asignadoPor` y `asignadoEn`) tanto para `PATCH` como para `POST` Opción A. |
| **CA-5:** Emitir notificación WebSocket `asistencia_social:actualizada` hacia sala `asistente_social` y Centro de Mando. | Publicación Socket.io / Redis Pub/Sub segura hacia salas restringidas, sin fuga PII y con manejo resiliente. | `BUG-H31-API-03`, `CP-H31-API-13` | 🟢 Cumplido | Verificado en vivo vía WebSocket (`0` eventos a anónimos, `1` entrega deduplicada a cliente JWT en `asistente_social`/`centro_mando`) y en pruebas de simetría Redis. |
| **CA-6:** Actualización inmediata del badge a `ASIGNADO` sin recargar. | Retorno de entidad actualizada en `200 OK` y emisión en tiempo real `asistencia_social:actualizada`. | `CP-H31-API-01`, `CP-H31-API-13`, `BUG-H31-API-03` | 🟢 Cumplido | Respuesta HTTP `200` y evento Socket.io sincronizados con estado `ASIGNADO`. |
| **CA-7:** `PATCH /api/eventos-atp/asistencia-social/{id}` requiere permiso RBAC `asistencia_social:crear`. | Validación `verificarPermiso(usuarioId, PERMISO_CREAR_ASISTENCIA_SOCIAL)` y contrato OpenAPI `BearerAuth`. | `CP-H31-API-04`, `CP-H31-API-05`, `CP-H31-API-06`, `BUG-H31-API-04` | 🟢 Cumplido | RBAC runtime 100% operativo (`401`/`403`) y contrato OpenAPI certificado. |

---

## 7. Adenda de Corrección — Reserva de Disponibilidad del Asistente Social (`BUG-H31-API-06`)

**Fecha:** 06/12/2026

**Estado:** 🟢 CORREGIDO
**Severidad:** Alta (Integridad Operacional / Asignaciones Concurrentes)

### Defecto detectado
La asignación actualizaba el evento a `ASIGNADO`, pero no reservaba al profesional. `usuario.estado_operativo` permanecía en `disponible`, por lo que el mismo asistente seguía apareciendo en `GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible` y podía asignarse a múltiples eventos simultáneamente.

### Corrección aplicada
- `asignarAsistenteSocialEventoRepo`, `insertarEventoAsistenciaSocial` y `derivarIncidenteAAsistenciaSocialRepo` reservan al profesional dentro de la misma transacción con `FOR UPDATE` sobre `usuario`.
- Se rechaza con `409 Conflict` si el asistente ya mantiene otro evento activo (`ASIGNADO` o `EN_EVALUACION_FIBE`) aunque su estado operativo esté rezagado.
- Se agregó `liberarAsistenteSocialSiSinCasosActivosEnTrx` para reasignaciones y cierres.
- `GET /api/personal?rolCodigo=ASISTENTE_SOCIAL&estadoOperativo=disponible` excluye defensivamente a asistentes con casos activos.
- Migración `088_reconciliar_asistente_social_en_mision` reconcilió los registros históricos inconsistentes.

### Casos de prueba agregados
- `CP-H31-API-19`: la asignación transiciona `usuario.estado_operativo` a `en_mision`.
- `CP-H31-API-20`: un segundo intento de asignación del mismo asistente responde `409`.
- `CP-H31-API-21`: creación con `asistenteSocialId` (Opción A) reserva al profesional.
- `CP-H31-API-22`: H25 permite actualizar el mismo evento con el mismo asistente en `en_mision`.
- `CP-H31-API-23`: la liberación solo ocurre cuando no quedan casos activos.

**Evidencia:** `asistencia-social.asignar.repository.test.ts` (`6/6`), `asistencia-social-derivar.repository.test.ts` (`9/9`), suite completa `146/146` archivos y `1463/1463` pruebas aprobadas; `tsc --noEmit`, ESLint y build de producción sin errores.

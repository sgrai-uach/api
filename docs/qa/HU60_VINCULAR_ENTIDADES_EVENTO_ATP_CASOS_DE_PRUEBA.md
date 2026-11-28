# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-60 — Vincular y Desvincular Entidades a Evento ATP (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP e Incidentes (`sgrai-api`).  
> **Historia de Usuario:** HU-60 — *"Como Encargado quiero vincular y desvincular incidentes, eventos de prevención, operativos de recuperación y casos de asistencia social a una Alerta Temprana Preventiva (ATP) activa, para mantener una trazabilidad integral y clasificar todo el despliegue operativo y social desencadenado a partir de un mismo fenómeno o amenaza climática comunal."*  
> **Desarrollador Asignado:** Jonagu1  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/H60-vincular-evento-atp`  
> **Commits Evaluados en la Rama:**  
> * `feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)`  
> * `docs(qa): documentar casos de prueba`  
> * `merge: integrar develop en H60 y resolver observaciones de QA`  
>  
> **Endpoints Auditados:** `GET|POST /api/eventos-atp`, `GET /api/eventos-atp/{id}`, `POST|DELETE /api/eventos-atp/{id}/vinculos`, `GET|POST /api/eventos-atp/prevencion`, `GET|POST /api/eventos-atp/recuperacion`, `GET /api/eventos-atp/recuperacion/{id}`, `GET|POST /api/eventos-atp/asistencia-social`, `GET /api/incidentes`, `GET /api/incidentes/{id}`, `GET /openapi.json`.  
> **Migraciones Evaluadas:** `072_evento_atp_base.ts` y `073_evento_atp_vinculacion.ts`.  
> **Fecha de Auditoría Inicial (Ronda 1):** 18/11/2026 23:43.  
> **Fecha de Re-Test (Ronda 2):** 28/11/2026 19:08.  
> **Estado de Certificación:** 🔴 **RECHAZADO — PENDIENTE DE SUBSANACIÓN (4 Defectos Abiertos en Re-Test; 7 Defectos de Ronda 1 Corregidos)**.

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se ejecutó la segunda ronda de auditoría técnica (Re-Test) sobre la rama `feature/H60-vincular-evento-atp` en `sgrai-api` tras la integración de `develop` y las correcciones aplicadas por el desarrollador en el commit `merge: integrar develop en H60 y resolver observaciones de QA`. La verificación abarcó inspección forense de los 55 archivos diferenciados respecto a la base de fusión con `develop`, chequeo de conflictos con `git merge-tree`, validación de la migración `073_evento_atp_vinculacion.ts` sobre PostgreSQL 16 en escenarios limpio, clonado de `develop` y con datos previos en estado `CERRADO`, ejecución de `tsc --noEmit`, `eslint`, `next build`, suite completa y focalizada en Vitest, inspección del contrato `GET /openapi.json` y pruebas integrales en vivo (HTTP, RBAC por roles, concurrencia paralela y clientes Socket.io sobre servidor compilado con Redis Pub/Sub).

Los **7 defectos reportados en la Ronda 1 (`BUG-H60-API-01` a `BUG-H60-API-07`) fueron subsanados satisfactoriamente y verificados en Re-Test**. Sin embargo, durante la auditoría profunda post-fusión y pruebas de borde sobre PostgreSQL 16, OpenAPI y Socket.io se detectaron **4 nuevos defectos reales** (1 Crítico, 1 Alto y 2 Medios: `BUG-H60-API-08` a `BUG-H60-API-11`), por lo que el dictamen global permanece **RECHAZADO** hasta su corrección y nueva ronda de verificación.

| Métrica de Calidad | Ronda 1 (18/11/2026) | Re-Test Ronda 2 (28/11/2026) | Observaciones Técnicas |
|---|:---:|:---:|---|
| **Total de Casos de Prueba en Matriz** | **27** | **31** | 4 nuevos defectos abiertos (`BUG-H60-API-08` a `11`) + 7 defectos previos corregidos (`BUG-H60-API-01` a `07`) + 20 casos funcionales/seguridad/integración (`CP-H60-API-01` a `20`) |
| **Casos Aprobados / Corregidos** | **20** | **27** | 20 casos base revalidados en vivo + 7 defectos de Ronda 1 subsanados |
| **Defectos Abiertos (Open)** | **7** | **4** | **1 Crítico (`BUG-H60-API-08`), 1 Alto (`BUG-H60-API-09`), 2 Medios (`BUG-H60-API-10`, `BUG-H60-API-11`)** |
| **Casos Bloqueados (Blocked)** | **0** | **0** | PostgreSQL 16 + PostGIS, Redis y servidor Next.js + Socket.io plenamente operativos |
| **Tasa de Aprobación Actual (% Pass)** | **74.1%** | **87.1%** | Se requiere 100.0% (0 defectos abiertos) para certificar integración a `develop` |
| **Suite Focalizada H60 (Vitest)** | **8 archivos / 63 tests** | **15 archivos / 124 tests pass** | Incluye repositorios, servicios, rutas, migración `073`, Socket.io y contrato OpenAPI |
| **Filtro Vitest `-t "\(H60\)"`** | **8 archivos / 39 tests** | **13 archivos / 55 tests pass** | 55 pruebas activas etiquetadas `(H60)` y 1065 omitidas |
| **Suite Completa de la API (Vitest)** | **69 archivos / 804 tests** | **106 archivos / 1120 tests pass** | 100% de la suite unitaria y de rutas en verde |
| **Análisis Estático ESLint (`npm run lint`)** | **0 errores (11 warnings)** | **0 errores / 0 advertencias** | Sin observaciones estáticas |
| **Chequeo de Tipos (`tsc --noEmit`)** | **0 errores** | **0 errores** | Verificado tras `npx next typegen` |
| **Compilación (`npm run build`)** | **Exitosa** | **Exitosa** | Next.js 16.3.4 (Turbopack): compilación en 2.3s y TypeScript en 11.8s |

---

## 2. Registro Técnico de Defectos Detectados

### 2.1. Defectos Abiertos Detectados en Re-Test (28/11/2026)

#### `BUG-H60-API-08`: Fallo Bloqueante de Migración `073_evento_atp_vinculacion.ts` ante Registros Preexistentes en Estado `CERRADO` (`SQLSTATE 23514`)
* **Severidad:** **CRÍTICA** (Integridad de Migraciones Kysely y Despliegue en Staging/Producción).
* **Estado:** 🔴 **`ABIERTO` (Rechazado en Code Review — 28/11/2026)**.
* **Archivos Afectados:**
  * `src/lib/db/migrations/073_evento_atp_vinculacion.ts` (líneas 15-31)
  * `src/lib/db/migrations/__tests__/073_evento_atp_vinculacion.test.ts` (líneas 63-86)
* **Descripción Técnica del Defecto:**  
  En la función `up(db)` de `073_evento_atp_vinculacion.ts`, la sentencia `UPDATE evento_atp SET estado = 'FINALIZADO' WHERE estado = 'CERRADO'` (líneas 16-20) se ejecuta **antes** de eliminar la restricción `CHECK` `evento_atp_estado_valido` creada por la migración `072_evento_atp_base.ts` (`CHECK (estado IN ('ACTIVO', 'CERRADO', 'CANCELADO'))`, eliminada recién en líneas 22-25). En contraste, la función `down(db)` del mismo archivo (líneas 108-123) sí respeta el orden correcto (`DROP CONSTRAINT` -> `UPDATE` -> `ADD CONSTRAINT`). En consecuencia, en cualquier entorno con al menos un Evento ATP histórico en estado `CERRADO`, `npm run db:migrate` falla inmediatamente por violación de restricción `CHECK`, bloqueando la actualización del servicio. El test unitario en `073_evento_atp_vinculacion.test.ts` utiliza un driver simulado (`CapturingDriver`) que verifica presencia de subcadenas SQL sin comprobar el orden relativo ni ejecutar contra PostgreSQL.
* **Pasos para Reproducir:**
  1. Partir de una base de datos PostgreSQL 16 con migraciones `001`–`072` aplicadas (restricción `evento_atp_estado_valido` en `('ACTIVO', 'CERRADO', 'CANCELADO')`).
  2. Insertar un registro válido en `evento_atp` con `estado = 'CERRADO'`.
  3. Ejecutar `up(db)` de `073_evento_atp_vinculacion.ts` (o `npm run db:migrate`).
* **Evidencia Real Obtenida (PostgreSQL 16):**
  ```json
  {
    "code": "23514",
    "constraint": "evento_atp_estado_valido",
    "message": "new row for relation \"evento_atp\" violates check constraint \"evento_atp_estado_valido\"",
    "detail": "Failing row contains (50000000-0000-4000-8000-00000000c001, ATP-2026-CERR1, Evento Cerrado Pre-H60, ..., FINALIZADO, ...)."
  }
  ```
* **Sugerencia Técnica de Corrección:**  
  Mover el bloque `ALTER TABLE evento_atp DROP CONSTRAINT IF EXISTS evento_atp_estado_valido;` **antes** del `UPDATE evento_atp SET estado = 'FINALIZADO' WHERE estado = 'CERRADO';`, y posteriormente recrear la restricción `CHECK (estado IN ('ACTIVO', 'FINALIZADO', 'CANCELADO'))`. Añadir en `073_evento_atp_vinculacion.test.ts` una aserción que valide que el índice de `drop constraint` precede estrictamente al `update evento_atp`.

---

#### `BUG-H60-API-09`: Omisión de `eventoAtpId` en el Endpoint de Detalle de Recuperación (`GET /api/eventos-atp/recuperacion/{id}`), Incumpliendo CA-1
* **Severidad:** **ALTA** (Incumplimiento de Criterio de Aceptación CA-1 y Contrato OpenAPI).
* **Estado:** 🔴 **`ABIERTO` (Rechazado en Code Review — 28/11/2026)**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/recuperacion.repository.ts` (`buscarRecuperacionPorId`, líneas 276-309)
  * `src/modules/eventos-atp/recuperacion.service.ts` (`obtenerDetalleRecuperacionService`, líneas 507-573)
  * `src/modules/eventos-atp/recuperacion.schema.ts` (`RecuperacionDetalleResponseDataSchema`, líneas 286-335)
* **Descripción Técnica del Defecto:**  
  Al integrar `develop` (que incorpora el endpoint `GET /api/eventos-atp/recuperacion/{id}` de HU-32), no se proyectó la columna `evento_atp_id` en el flujo de detalle del operativo de recuperación: `buscarRecuperacionPorId` omite `"evento_atp_id"` en su lista `.select([...])`, `obtenerDetalleRecuperacionService` no incluye la propiedad `eventoAtpId` en el DTO retornado y `RecuperacionDetalleResponseDataSchema` no la declara en el contrato OpenAPI. Esto impide que el drawer de detalle de un evento de recuperación en `sgrai-web` muestre el Evento ATP actualmente vinculado o sincronice el selector exigido por **CA-1**, a diferencia de `GET /api/incidentes/{id}`, que sí expone `eventoAtpId`.
* **Pasos para Reproducir:**
  1. Vincular el operativo `REC-2026-0001` (`c0000000-0000-4000-8000-000000000001`) al Evento ATP activo `50000000-0000-4000-8000-000000000001` mediante `POST /api/eventos-atp/{id}/vinculos`.
  2. Consultar `GET /api/eventos-atp/recuperacion/c0000000-0000-4000-8000-000000000001` con JWT de Encargado.
  3. Inspeccionar `components.schemas.RecuperacionDetalleResponse` en `GET /openapi.json`.
* **Evidencia Real Obtenida (API Live y OpenAPI):**
  * `GET /api/eventos-atp/recuperacion/c0000000-0000-4000-8000-000000000001` devolvió HTTP `200 OK` con llaves `['id','codigo','nombre','descripcion','sector','direccionTexto','prioridad','contactoNombre','contactoTelefono','latitud','longitud','estado','familiasAfectadas','delegacion','misiones','recursosAsignados','creadoPorId','creadoEn','actualizadoEn']`, sin la propiedad `eventoAtpId` (`undefined`).
  * En `GET /openapi.json`, `components.schemas.RecuperacionDetalleResponse.properties.data.properties` no contiene `eventoAtpId`.
* **Sugerencia Técnica de Corrección:**  
  Seleccionar `"evento_atp_id"` en `buscarRecuperacionPorId`, proyectar `eventoAtpId: evento.evento_atp_id ?? null` en `obtenerDetalleRecuperacionService`, declarar `eventoAtpId: z.string().uuid().nullable()` en `RecuperacionDetalleResponseDataSchema` y cubrir el campo en las pruebas de detalle de recuperación.

---

#### `BUG-H60-API-10`: Parámetro `pagina` Ignorado Silenciosamente y Contrato OpenAPI Incompleto en `GET /api/eventos-atp/recuperacion`
* **Severidad:** **MEDIA** (Comportamiento Incorrecto de Paginación y Contrato OpenAPI 3.0).
* **Estado:** 🔴 **`ABIERTO` (Rechazado en Code Review — 28/11/2026)**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/recuperacion.service.ts` (`listarEventosRecuperacionService`, líneas 579-587)
  * `src/modules/eventos-atp/recuperacion.repository.ts` (`listarRecuperacionesRepo`, líneas 503-545)
  * `src/lib/openapi/index.ts` (líneas 1928-1964)
* **Descripción Técnica del Defecto:**  
  1. `ListarRecuperacionesQuerySchema` (líneas 190-198), `GET /openapi.json` y `docs/api/eventos-atp.md` (Sección 13) exponen el parámetro de consulta `pagina` junto a `limite`. Sin embargo, `listarEventosRecuperacionService` solo envía `limite` a `listarRecuperacionesRepo` y descarta `filtros.pagina`, mientras que el repositorio carece de cláusula `.offset(...)`. Así, solicitar páginas posteriores devuelve siempre la página 1.
  2. En `src/lib/openapi/index.ts:1935-1963`, la operación `GET /api/eventos-atp/recuperacion` combina `security: [{ BearerAuth: [] }]` con un parámetro manual obligatorio `headers.authorization` (`required: true`), rompiendo la homogeneidad del cliente tipado `openapi-fetch`, y omite la respuesta `400` pese a que `src/app/api/eventos-atp/recuperacion/route.ts:52-63` responde HTTP `400 Bad Request` ante parámetros de consulta inválidos.
* **Pasos para Reproducir:**
  1. Con al menos 2 operativos en BD (`REC-2026-0001` y `REC-2026-0002`), ejecutar `GET /api/eventos-atp/recuperacion?pagina=1&limite=1` y luego `GET /api/eventos-atp/recuperacion?pagina=2&limite=1`.
  2. Ejecutar `GET /api/eventos-atp/recuperacion?eventoAtpId=invalido` y contrastar con `paths['/api/eventos-atp/recuperacion'].get` en `GET /openapi.json`.
* **Evidencia Real Obtenida (API Live y OpenAPI):**
  * `GET /api/eventos-atp/recuperacion?pagina=1&limite=1` retornó `["REC-2026-0002"]` y `GET /api/eventos-atp/recuperacion?pagina=2&limite=1` retornó nuevamente `["REC-2026-0002"]`.
  * `GET /api/eventos-atp/recuperacion?eventoAtpId=invalido` respondió `400 Bad Request` (`{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"eventoAtpId","mensaje":"El UUID de Evento ATP es inválido"}]}`), mientras que en `/openapi.json` solo se documentan `["200","401","403","500"]` y exige el header manual `authorization(req:true)`.
* **Sugerencia Técnica de Corrección:**  
  Pasar `pagina` a `listarRecuperacionesRepo` y aplicar `.offset((pagina - 1) * limite)` cuando se informen `pagina` y `limite` (o eliminar `pagina` del esquema y documentación si el endpoint de mapa no soporta paginación por offset). En `src/lib/openapi/index.ts`, remover `request.headers.authorization` redundante con `BearerAuth` y registrar la respuesta `400`.

---

#### `BUG-H60-API-11`: Emisión WebSocket Duplicada (hasta 3x) a Clientes Suscritos a Múltiples Salas Operativas en `emitirEventoAtpVinculado`
* **Severidad:** **MEDIA** (Sincronización en Tiempo Real Socket.io y Rendimiento en Clientes Web).
* **Estado:** 🔴 **`ABIERTO` (Rechazado en Code Review — 28/11/2026)**.
* **Archivos Afectados:**
  * `src/lib/socket/index.ts` (líneas 407-433)
  * `src/lib/socket/types.ts` (líneas 138-142)
  * `src/server.ts` (líneas 65-75)
* **Descripción Técnica del Defecto:**  
  A diferencia de `emitirEventoAtpCreado` (ubicado en `src/lib/socket/index.ts:382`, que emplea `(ioInstance.to(salas) as any).emit(...)` precisamente para aprovechar la deduplicación nativa multi-sala de Socket.io), `emitirEventoAtpVinculado` itera con `for (const sala of salas)` invocando `ioInstance.to(sala).emit(...)` de forma individual por sala y publica 4 mensajes independientes en Redis Pub/Sub (que `src/server.ts:70` reemite uno por sala mediante `io.to(room).emit(...)`). Cuando un operador del Centro de Mando está unido simultáneamente a `encargado`, `sala:encargados` y `mapa`, recibe **3 notificaciones idénticas** por cada operación de vinculación o desvinculación, generando recargas redundantes y alertas duplicadas en la interfaz.
* **Pasos para Reproducir:**
  1. Conectar un cliente Socket.io al servidor (`ws://localhost:3099/socket.io/?EIO=4&transport=websocket`) y suscribirlo a las salas `encargado`, `sala:encargados` y `mapa`.
  2. Ejecutar una única petición `POST /api/eventos-atp/50000000-0000-4000-8000-000000000001/vinculos`.
  3. Contabilizar los eventos `evento_atp:vinculado` recibidos por ese cliente.
* **Evidencia Real Obtenida (Cliente Socket.io en Vivo):**
  ```json
  {
    "encargado": 1,
    "salaEncargados": 1,
    "supervisor": 1,
    "mapa": 1,
    "multiRoomClient": 3
  }
  ```
* **Sugerencia Técnica de Corrección:**  
  Reemplazar el bucle en `emitirEventoAtpVinculado` por una única emisión multi-sala `(ioInstance.to(salas) as any).emit("evento_atp:vinculado", payload)` en memoria, y extender `RedisSocketMessage` para admitir `room: string | string[]` de modo que `src/server.ts` ejecute `(io.to(room) as any).emit(event, payload)` con el arreglo completo de salas, permitiendo que Socket.io deduplique los sockets presentes en más de una sala.

---

### 2.2. Defectos de Ronda 1 Verificados y Cerrados en Re-Test (28/11/2026)

| ID Defecto | Severidad Original | Estado Re-Test | Verificación Técnica Ejecutada (28/11/2026) | Commit de Corrección |
|---|:---:|:---:|---|---|
| **`BUG-H60-API-01`** | Crítica | 🟢 **CORREGIDO** | `develop` integrado en la rama; `git merge-tree --write-tree develop HEAD` retorna árbol limpio sin conflictos y `npm run db:migrate` sobre clon de BD `develop` reconcilia y aplica `073_evento_atp_vinculacion` sin errores. | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-02`** | Alta | 🟢 **CORREGIDO** | `construirNoEncontradas` clasifica cada UUID según su grupo real (`EVENTO_PREVENCION`, `RECUPERACION`, `EVENTO_ASISTENCIA_SOCIAL`, incluyendo registros con baja lógica), evita enmascaramiento cruzado y suprime la emisión WebSocket cuando 0 filas son modificadas (`wsCount = 0` en `POST` y `DELETE` no-op). | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-03`** | Alta | 🟢 **CORREGIDO** | `obtenerEntidadesExistentes` bloquea las 4 tablas secuencialmente con `.orderBy("id", "asc").forUpdate()`; los `UPDATE` usan `.returning(...)` y actualizan `actualizado_en` en las 4 tablas (`2026-09-30` -> `2026-11-28`); creación de asistencia social, prevención y recuperación valida `evento_atp` en transacción con `.forShare()`. 10/10 rondas concurrentes `DELETE ATP1` vs `POST ATP2` serializables con 0 anomalías. | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-04`** | Alta | 🟢 **CORREGIDO** | `SUPERVISOR` obtiene HTTP `200 OK` en `GET /api/eventos-atp`, `/api/eventos-atp/{id}`, `/prevencion` y `/recuperacion`, y `403` en `POST /vinculos`; `CALL_CENTER` recibe `403` citando explícitamente el permiso `'eventos_atp:vincular'`. | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-05`** | Alta | 🟢 **CORREGIDO** | `components.securitySchemes.BearerAuth` registrado en `GET /openapi.json` sin referencias colgantes a `bearerAuth`, respuestas `404`/`409` agregadas en `POST /api/eventos-atp/asistencia-social`, cambios ajenos revertidos y 8 aserciones H60 incorporadas en `src/app/openapi.json/__tests__/route.test.ts`. | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-06`** | Media | 🟢 **CORREGIDO** | Sala `sala:encargados` incorporada en `emitirEventoAtpVinculado` (verificada en vivo), emisión post-commit envuelta en `try/catch` en `vinculacion.service.ts` y suprimida ante operaciones sin cambios (la duplicidad multi-sala se registra aparte como `BUG-H60-API-11`). | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-07`** | Media | 🟢 **CORREGIDO** | `docs/api/eventos-atp.md` e `incidentes.md` actualizados, N+1 eliminado con `contarVinculosPorEventoAtp` (`GROUP BY`), formato `400` estandarizado con `{ message, errors: [{ campo, mensaje }] }` en `/vinculos` y cobertura Vitest ampliada a 15 archivos / 124 tests. | `merge: integrar develop en H60 y resolver observaciones de QA` |

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H60-API-08` | Fallo bloqueante de migración 073 ante filas existentes en estado CERRADO por orden invertido de DROP CONSTRAINT | Integración / Migraciones | Base de Datos | Crítica | BD PostgreSQL 16 en estado de migración `072` con registro `ATP-2026-CERR1` en `estado = 'CERRADO'` | Ejecución de `up(db)` de `073_evento_atp_vinculacion.ts` con fila `estado = 'CERRADO'` presente | Eliminar restricción `evento_atp_estado_valido` antes del `UPDATE CERRADO -> FINALIZADO` y recrear `CHECK` sin error | PostgreSQL aborta con `SQLSTATE 23514`: `new row for relation "evento_atp" violates check constraint "evento_atp_estado_valido"` | ABIERTO | 28/11/2026 19:04 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H60-API-09` | Omisión de eventoAtpId en detalle de operativo de recuperación GET /api/eventos-atp/recuperacion/{id} (CA-1) | Funcional / Contrato | API Live / OpenAPI | Alta | Operativo `REC-2026-0001` (`c0000000-...0001`) vinculado al Evento ATP `50000000-...0001` | `GET /api/eventos-atp/recuperacion/c0000000-0000-4000-8000-000000000001` y `GET /openapi.json` | HTTP `200 OK` incluyendo `data.eventoAtpId: "50000000-...0001"` y propiedad declarada en `RecuperacionDetalleResponse` | HTTP `200 OK` omite `eventoAtpId` (`undefined`) y `RecuperacionDetalleResponse` en OpenAPI no declara `eventoAtpId` | ABIERTO | 28/11/2026 19:06 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H60-API-10` | Parámetro pagina ignorado silenciosamente y contrato OpenAPI incompleto en GET /api/eventos-atp/recuperacion | Funcional / Contrato | API Live / OpenAPI | Media | 2 operativos de recuperación en BD (`REC-2026-0001`, `REC-2026-0002`) y servidor exponiendo `/openapi.json` | `GET /api/eventos-atp/recuperacion?pagina=1&limite=1`, `?pagina=2&limite=1`, `?eventoAtpId=invalido` y `GET /openapi.json` | Página 2 retorna `REC-2026-0001`; OpenAPI usa solo `BearerAuth` (sin header manual `authorization`) y documenta respuesta `400` | `pagina=1` y `pagina=2` devuelven ambos `["REC-2026-0002"]`; OpenAPI exige `authorization(req:true)` y omite respuesta `400` | ABIERTO | 28/11/2026 19:06 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H60-API-11` | Emisión WebSocket duplicada (3x) a clientes suscritos a múltiples salas operativas en emitirEventoAtpVinculado | Tiempo Real / Socket.io | Integración Live | Media | Cliente Socket.io único suscrito simultáneamente a `encargado`, `sala:encargados` y `mapa` | `POST /api/eventos-atp/50000000-...0001/vinculos` con `{"incidenteIds":["a0000000-...0001"]}` | El cliente multi-sala recibe exactamente 1 evento `evento_atp:vinculado` deduplicado por Socket.io | El cliente multi-sala recibió 3 eventos `evento_atp:vinculado` idénticos por una sola vinculación | ABIERTO | 28/11/2026 19:06 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H60-API-01` | Desfase bloqueante de rama frente a develop con 5 conflictos de fusión y migraciones faltantes | Integración / Migraciones | Git / Base de Datos | Crítica | Rama `feature/H60-vincular-evento-atp` comparada contra `develop` y BD clonada de `develop` | `git merge-tree --write-tree develop HEAD` y `npm run db:migrate` en `sgrai_qa_h60_devclone` | Fusión limpia sin conflictos y migración `073` ejecutada sin errores sobre BD `develop` | Fusión limpia sin conflictos (`0` conflictos) y `db:migrate` reconciliado y exitoso (`001`–`073`) | CORREGIDO | 18/11/2026 23:36 | 28/11/2026 19:04 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-02` | Clasificación errónea de noEncontradas hardcodeada a INCIDENTE y emisión WebSocket sin entidades modificadas | Funcional / Contrato | Service / API Live | Alta | Evento ATP `ACTIVO` (`50000000-...0001`), UUIDs inexistentes por tipo y registro social con baja lógica | `POST /vinculos` con IDs inexistentes en 3 grupos + baja lógica + cruce `INC1` en `eventoPrevencionIds`; `DELETE` no-op | Reportar cada ID con su `tipo` real, sin enmascaramiento cruzado y con 0 emisiones WS ante 0 cambios | `noEncontradas` clasifica cada tipo real (`EVENTO_PREVENCION`, `RECUPERACION`, `EVENTO_ASISTENCIA_SOCIAL`), sin cruce y `wsCount = 0` en no-op | CORREGIDO | 18/11/2026 23:39 | 28/11/2026 19:07 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-03` | Condición de carrera TOCTOU entre Eventos ATP distintos, respuesta falsa en DELETE concurrente y omisión de actualizado_en | Concurrencia / Auditoría | Repository / API Live | Alta | `INC-2026-0001` vinculado a `ATP1` y segundo evento `ATP2` `ACTIVO`; fechas iniciales `2026-09-30` | 10 rondas `Promise.all([DELETE /ATP1/vinculos, POST /ATP2/vinculos])` y consulta de `actualizado_en` en las 4 tablas | Serialización mediante `.forUpdate()`, respuestas consistentes con filas mutadas y `actualizado_en` actualizado en las 4 tablas | 10/10 rondas estrictamente serializables (0 anomalías) y `actualizado_en` refrescado en las 4 tablas (`2026-11-28T22:06:51.064Z`) | CORREGIDO | 18/11/2026 23:41 | 28/11/2026 19:06 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-04` | Control RBAC restrictivo en listados de prevención y recuperación y mensajes 403 imprecisos | Seguridad / RBAC | Service / API Live | Alta | Usuarios `SUPERVISOR` y `CALL_CENTER` autenticados con JWT firmado | `GET /api/eventos-atp`, `/{id}`, `/prevencion`, `/recuperacion` con JWT `SUPERVISOR`; `POST/DELETE /vinculos` con `CALL_CENTER` | `SUPERVISOR` recibe `200 OK` en consultas y `403` en mutaciones; `403` cita explícitamente `'eventos_atp:vincular'` | `SUPERVISOR` obtuvo `200 OK` en los 4 `GET` y `403` en `POST /vinculos`; todos los `403` citan `'eventos_atp:vincular'` | CORREGIDO | 18/11/2026 23:41 | 28/11/2026 19:06 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-05` | Especificación OpenAPI 3.0 inválida con securitySchemes undefined y respuestas 404/409 omitidas en asistencia social | Contrato API / OpenAPI | OpenAPI Spec | Alta | Servidor activo exponiendo `GET /openapi.json` y suite `openapi.json/route.test.ts` | `GET /openapi.json` inspeccionando `components.securitySchemes`, `security` y `POST /asistencia-social` | `BearerAuth` definido en `securitySchemes`, 0 refs a `bearerAuth`, `404`/`409` en `POST /asistencia-social` y tests OpenAPI H60 | `BearerAuth` registrado, 0 refs minúsculas, `POST /asistencia-social` documenta `404`/`409` y 8 aserciones H60 pasando | CORREGIDO | 18/11/2026 23:41 | 28/11/2026 19:06 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-06` | Omisión de sala sala:encargados en emitirEventoAtpVinculado y ausencia de try/catch post-commit | Tiempo Real / Resiliencia | Socket.io / Service | Media | Clientes Socket.io individuales en `encargado`, `sala:encargados`, `supervisor` y `mapa` | `POST /api/eventos-atp/50000000-...0001/vinculos` y prueba unitaria con falla simulada de emisión | `sala:encargados` recibe `evento_atp:vinculado` y error de emisión post-commit queda contenido en `try/catch` | Las 4 salas individuales (`encargado`, `sala:encargados`, `supervisor`, `mapa`) recibieron `evento_atp:vinculado` y `try/catch` verificado | CORREGIDO | 18/11/2026 23:42 | 28/11/2026 19:06 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-07` | Documentación docs/api desactualizada, consulta N+1 en listado ATP, formato 400 sin errors y brechas en tests | Documentación / Rendimiento | Docs / Service / Tests | Media | Revisión de `docs/api/`, `evento-atp.repository.ts`, `vinculos/route.ts` y suites Vitest | Inspección de `docs/api/eventos-atp.md`, `incidentes.md`, `contarVinculosPorEventoAtp`, `400` en `/vinculos` y Vitest | Documentación actualizada, conteo agregado `GROUP BY`, `{ message, errors }` en `400` y cobertura completa en tests | `docs/api/` actualizados, `contarVinculosPorEventoAtp` en 4 queries fijas, `400` con `{ message, errors }` y 15 archivos / 124 tests pass | CORREGIDO | 18/11/2026 23:43 | 28/11/2026 19:06 | merge: integrar develop en H60 y resolver observaciones de QA |
| `CP-H60-API-01` | Listado de Eventos ATP filtrando exclusivamente estado ACTIVO para el selector (CA-2) | Funcional / Consulta | API Live / Integration | Crítica | Eventos ATP registrados en estados `ACTIVO` (2), `FINALIZADO` (1) y `CANCELADO` (1) | `GET /api/eventos-atp?estado=ACTIVO` con `Authorization: Bearer <token_encargado>` | HTTP `200 OK` retornando únicamente los eventos en estado `ACTIVO` y excluyendo `FINALIZADO`/`CANCELADO` | HTTP `200 OK` retornando exclusivamente los 2 registros `ACTIVO` (`ATP-2026-MAYO`, `ATP-2026-0001`) con `meta.total: 2` | APROBADO | 18/11/2026 23:38 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-02` | Búsqueda textual y filtrado por delegación en catálogo de Eventos ATP | Funcional / Consulta | API Live | Media | Eventos `ATP-2026-MAYO` (Sur) y `ATP-2026-0001` (Norte) registrados en BD | `GET /api/eventos-atp?busqueda=MAYO` y `?delegacionId=30000000-...0001` con JWT Encargado | HTTP `200 OK` filtrando por coincidencia parcial `ilike` y por relación `evento_atp_delegacion` | HTTP `200 OK`: `busqueda=MAYO` retornó `ATP-2026-MAYO` (`total: 1`); `delegacionId=NORTE` retornó `total: 1` | APROBADO | 18/11/2026 23:42 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-03` | Consulta de detalle de Evento ATP con vínculos agrupados y totalVinculados (CA-3) | Funcional / Consulta | API Live | Alta | Evento ATP `50000000-...0001` con 4 entidades vinculadas (una por cada tabla) | `GET /api/eventos-atp/50000000-0000-4000-8000-000000000001` con JWT Encargado | HTTP `200 OK` con `data.vinculos` agrupado en 4 arreglos y `totalVinculados: 4` | HTTP `200 OK` exponiendo las 4 listas pobladas y `totalVinculados: 4` | APROBADO | 18/11/2026 23:38 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-04` | Vinculación en lote simultánea de incidente, prevención, recuperación y asistencia social (CA-3, CA-4) | Funcional / Transaccional | API Live / BD | Crítica | Evento ATP `ACTIVO` y 1 registro de cada una de las 4 tablas | `POST /api/eventos-atp/50000000-...0001/vinculos` con `incidenteIds`, `eventoPrevencionIds`, `recuperacionIds` y `eventoAsistenciaSocialIds` | HTTP `200 OK`, `accion: "VINCULADO"` y persistencia atómica de `evento_atp_id` y `actualizado_en` en las 4 tablas | HTTP `200 OK` vinculando las 4 entidades atómicamente en `db.transaction()` con `actualizado_en` actualizado | APROBADO | 18/11/2026 23:38 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-05` | Reasignación de entidad vinculada previamente a otro Evento ATP reportada en reasignadas | Funcional / Negocio | API Live | Alta | `INC-2026-0001` vinculado previamente a `ATP1` (`50000000-...0001`) | `POST /api/eventos-atp/50000000-...0002/vinculos` con `{"incidenteIds":["a0000000-...0001"]}` | HTTP `200 OK` actualizando `evento_atp_id` hacia `ATP2` e informando `eventoAtpIdAnterior` en `reasignadas` | HTTP `200 OK` con `reasignadas[0].eventoAtpIdAnterior: "50000000-0000-4000-8000-000000000001"` | APROBADO | 18/11/2026 23:39 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-06` | Desvinculación de entidades estableciendo evento_atp_id = NULL sin destruir el registro (CA-5) | Funcional / Integridad | API Live / BD | Crítica | `INC-2026-0001` vinculado a `ATP2` (`50000000-...0002`) | `DELETE /api/eventos-atp/50000000-...0002/vinculos` con `{"incidenteIds":["a0000000-...0001"]}` | HTTP `200 OK` con `accion: "DESVINCULADO"`, `evento_atp_id = NULL`, `actualizado_en` actualizado y entidad intacta | HTTP `200 OK` y `GET /api/incidentes/a0000000-...0001` retorna `eventoAtpId: null` con datos preservados y `actualizadoEn` refrescado | APROBADO | 18/11/2026 23:39 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-07` | Preservación de vínculos pertenecientes a otro Evento ATP reportados en noDesvinculadas | Funcional / Negocio | API Live | Alta | `INC-2026-0001` vinculado a `ATP2` mientras `PREV1`, `REC1` y `AS1` pertenecen a `ATP1` | `DELETE /api/eventos-atp/50000000-...0001/vinculos` enviando las 4 entidades | Desvincula solo las de `ATP1` y reporta `INC-2026-0001` en `noDesvinculadas` sin alterar su vínculo a `ATP2` | HTTP `200 OK`: desvinculó `PREV1`, `REC1`, `AS1` y reportó `INC-2026-0001` en `noDesvinculadas` con `eventoAtpIdAnterior: ATP2` | APROBADO | 18/11/2026 23:39 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-08` | Bloqueo HTTP 409 Conflict al intentar vincular entidades a Evento ATP FINALIZADO o CANCELADO | Regla de Negocio | API Live / Service | Crítica | Eventos `ATP-2026-FIN1` (`FINALIZADO`) y `ATP-2026-CAN1` (`CANCELADO`) | `POST /vinculos` sobre `50000000-...0099` (`FINALIZADO`) y `50000000-...0098` (`CANCELADO`) | HTTP `409 Conflict` impidiendo nuevas vinculaciones sobre eventos no activos | HTTP `409 Conflict` en ambos casos indicando estado `FINALIZADO` / `CANCELADO` | APROBADO | 18/11/2026 23:38 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-09` | Bloqueo HTTP 409 Conflict al crear asistencia social, recuperación o prevención vinculada a Evento ATP FINALIZADO | Regla de Negocio | API Live | Alta | Evento `ATP-2026-FIN1` en estado `FINALIZADO`, patrulla disponible y recurso con stock | `POST /asistencia-social`, `POST /recuperacion` y `POST /prevencion` con `eventoAtpId: "50000000-...0099"` | HTTP `409 Conflict` rechazando la creación vinculada dentro de transacción con bloqueo `.forShare()` | HTTP `409 Conflict` en los tres endpoints: `"El Evento ATP 'ATP-2026-FIN1' no está ACTIVO y no admite vinculaciones."` | APROBADO | 18/11/2026 23:42 | 28/11/2026 19:06 | merge: integrar develop en H60 y resolver observaciones de QA |
| `CP-H60-API-10` | Filtro rápido por eventoAtpId en tablero Kanban de incidentes (CA-6) | Funcional / Filtro | API Live | Crítica | `INC-2026-0001` vinculado a `ATP1` y `INC-2026-0002` sin vincular | `GET /api/incidentes?eventoAtpId=50000000-0000-4000-8000-000000000001` | HTTP `200 OK` retornando exclusivamente incidentes asociados al Evento ATP solicitado | HTTP `200 OK` con `count: 1` (`INC-2026-0001`) | APROBADO | 18/11/2026 23:39 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-11` | Filtro por eventoAtpId en listado de eventos de prevención (CA-6) | Funcional / Filtro | API Live | Alta | `PREV-2026-0001` vinculado a `ATP1` y `PREV-2026-0002` sin vincular | `GET /api/eventos-atp/prevencion?eventoAtpId=50000000-0000-4000-8000-000000000001` | HTTP `200 OK` filtrando eventos de prevención por `eventoAtpId` | HTTP `200 OK` con `count: 1` (`PREV-2026-0001`) | APROBADO | 18/11/2026 23:39 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-12` | Filtro por eventoAtpId en listado de operativos de recuperación (CA-6) | Funcional / Filtro | API Live | Alta | `REC-2026-0001` vinculado a `ATP1` y `REC-2026-0002` sin vincular | `GET /api/eventos-atp/recuperacion?eventoAtpId=50000000-0000-4000-8000-000000000001` | HTTP `200 OK` filtrando operativos de recuperación por `eventoAtpId` | HTTP `200 OK` con `count: 1` (`REC-2026-0001`) | APROBADO | 18/11/2026 23:39 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-13` | Filtro por eventoAtpId en listado de eventos de asistencia social (CA-6) | Funcional / Filtro | API Live | Alta | `AS-2026-0001` vinculado a `ATP1` y `AS-2026-0002` dado de baja lógica | `GET /api/eventos-atp/asistencia-social?eventoAtpId=50000000-0000-4000-8000-000000000001` | HTTP `200 OK` filtrando casos vigentes de asistencia social por `eventoAtpId` | HTTP `200 OK` con `count: 1` (`AS-2026-0001`) | APROBADO | 18/11/2026 23:39 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-14` | Exposición de eventoAtpId en detalle de incidente GET /api/incidentes/{id} (CA-1) | Funcional / Contrato | API Live / Schema | Alta | Incidente `INC-2026-0001` consultado antes y después de desvincular | `GET /api/incidentes/a0000000-0000-4000-8000-000000000001` | HTTP `200 OK` incluyendo `eventoAtpId` (`UUID` mientras está vinculado y `null` al desvincular) | HTTP `200 OK` con `"eventoAtpId": "50000000-...0002"` y luego `"eventoAtpId": null` tras `DELETE` | APROBADO | 18/11/2026 23:39 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-15` | Emisión WebSocket evento_atp:vinculado a salas encargado, sala:encargados, supervisor y mapa (CA-7) | Tiempo Real / Socket.io | Integración Live | Crítica | Servidor Socket.io activo y 4 clientes individuales en `encargado`, `sala:encargados`, `supervisor` y `mapa` | `POST /api/eventos-atp/50000000-...0001/vinculos` con las 4 entidades | Los 4 clientes individuales reciben el evento `evento_atp:vinculado` | Confirmado en vivo: `encargado: 1`, `salaEncargados: 1`, `supervisor: 1`, `mapa: 1` | APROBADO | 18/11/2026 23:42 | 28/11/2026 19:06 | merge: integrar develop en H60 y resolver observaciones de QA |
| `CP-H60-API-16` | Rechazo HTTP 401 Unauthorized sin token Bearer JWT en rutas protegidas de H60 (CA-8) | Seguridad / Auth | API Live / Route | Crítica | Petición sin cabecera `Authorization` | `POST /api/eventos-atp/50000000-...0001/vinculos` sin cabeceras de autenticación | HTTP `401 Unauthorized` rechazando acceso anónimo | HTTP `401 Unauthorized`: `"Se requiere cabecera de autenticación Authorization: Bearer <token>."` | APROBADO | 18/11/2026 23:38 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-17` | Rechazo HTTP 403 Forbidden para usuario autenticado sin permiso eventos_atp:vincular (CA-8) | Seguridad / RBAC | API Live / Vitest | Crítica | Usuarios `callcenter@valdivia.cl` y `supervisor@valdivia.cl` sin permiso `eventos_atp:vincular` | `POST` y `DELETE /api/eventos-atp/50000000-...0001/vinculos` con JWT de Call Center y Supervisor | HTTP `403 Forbidden` citando explícitamente el permiso `'eventos_atp:vincular'` | HTTP `403 Forbidden`: `"Acceso denegado. Se requiere el permiso 'eventos_atp:vincular' para vincular o desvincular entidades de un Evento ATP."` | APROBADO | 18/11/2026 23:38 | 28/11/2026 19:06 | merge: integrar develop en H60 y resolver observaciones de QA |
| `CP-H60-API-18` | Validación Zod HTTP 400 Bad Request con arreglo estructurado errors ante UUID inválido, JSON malformado o payload vacío | Validación / Borde | API Live / Schema | Media | Token Encargado válido | `POST /no-es-uuid/vinculos`, JSON `{invalid`, payload `{}` y `{"incidenteIds":["no-es-uuid"]}` | HTTP `400 Bad Request` con `{ message, errors: [{ campo, mensaje }] }` en todos los escenarios | HTTP `400 Bad Request` retornando `{ message, errors }` estructurado en los 4 escenarios | APROBADO | 18/11/2026 23:42 | 28/11/2026 19:06 | merge: integrar develop en H60 y resolver observaciones de QA |
| `CP-H60-API-19` | Rechazo HTTP 404 Not Found cuando el Evento ATP indicado no existe | Manejo de Errores | API Live | Alta | UUID de Evento ATP inexistente (`50000000-0000-4000-8000-999999999999`) | `POST /api/eventos-atp/50000000-...9999/vinculos` y `POST /asistencia-social` con `eventoAtpId` inexistente | HTTP `404 Not Found` indicando que el Evento ATP no existe | HTTP `404 Not Found` en ambos endpoints | APROBADO | 18/11/2026 23:42 | 28/11/2026 19:06 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-20` | Ejecución de migración 073 sobre BD vacía y verificación de suites Vitest, ESLint, TypeScript y Next Build | Integridad BD / Automatización | Migración / CI | Crítica | BD limpia con `001`–`073` (sin filas `CERRADO` previas) y entorno Node/Vitest | `npm run db:migrate`, `npx tsc --noEmit`, `npm run lint`, `npm run build` y `npm test` | Compilación limpia, 0 errores estáticos, 124/124 tests focalizados H60 y 1120/1120 tests globales | `db:migrate` limpio en BD virgen, `0` errores `tsc`/`eslint`, `build` exitoso, `124/124` H60 y `1120/1120` globales aprobados | APROBADO | 18/11/2026 23:43 | 28/11/2026 19:03 | merge: integrar develop en H60 y resolver observaciones de QA |

---

## 4. Bloque TSV

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H60-API-08	Fallo bloqueante de migración 073 ante filas existentes en estado CERRADO por orden invertido de DROP CONSTRAINT	Integración / Migraciones	Base de Datos	Crítica	BD PostgreSQL 16 en estado de migración 072 con registro ATP-2026-CERR1 en estado = 'CERRADO'	Ejecución de up(db) de 073_evento_atp_vinculacion.ts con fila estado = 'CERRADO' presente	Eliminar restricción evento_atp_estado_valido antes del UPDATE CERRADO -> FINALIZADO y recrear CHECK sin error	PostgreSQL aborta con SQLSTATE 23514: new row for relation "evento_atp" violates check constraint "evento_atp_estado_valido"	ABIERTO	28/11/2026 19:04	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H60-API-09	Omisión de eventoAtpId en detalle de operativo de recuperación GET /api/eventos-atp/recuperacion/{id} (CA-1)	Funcional / Contrato	API Live / OpenAPI	Alta	Operativo REC-2026-0001 (c0000000-...0001) vinculado al Evento ATP 50000000-...0001	GET /api/eventos-atp/recuperacion/c0000000-0000-4000-8000-000000000001 y GET /openapi.json	HTTP 200 OK incluyendo data.eventoAtpId: "50000000-...0001" y propiedad declarada en RecuperacionDetalleResponse	HTTP 200 OK omite eventoAtpId (undefined) y RecuperacionDetalleResponse en OpenAPI no declara eventoAtpId	ABIERTO	28/11/2026 19:06	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H60-API-10	Parámetro pagina ignorado silenciosamente y contrato OpenAPI incompleto en GET /api/eventos-atp/recuperacion	Funcional / Contrato	API Live / OpenAPI	Media	2 operativos de recuperación en BD (REC-2026-0001, REC-2026-0002) y servidor exponiendo /openapi.json	GET /api/eventos-atp/recuperacion?pagina=1&limite=1, ?pagina=2&limite=1, ?eventoAtpId=invalido y GET /openapi.json	Página 2 retorna REC-2026-0001; OpenAPI usa solo BearerAuth (sin header manual authorization) y documenta respuesta 400	pagina=1 y pagina=2 devuelven ambos ["REC-2026-0002"]; OpenAPI exige authorization(req:true) y omite respuesta 400	ABIERTO	28/11/2026 19:06	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H60-API-11	Emisión WebSocket duplicada (3x) a clientes suscritos a múltiples salas operativas en emitirEventoAtpVinculado	Tiempo Real / Socket.io	Integración Live	Media	Cliente Socket.io único suscrito simultáneamente a encargado, sala:encargados y mapa	POST /api/eventos-atp/50000000-...0001/vinculos con {"incidenteIds":["a0000000-...0001"]}	El cliente multi-sala recibe exactamente 1 evento evento_atp:vinculado deduplicado por Socket.io	El cliente multi-sala recibió 3 eventos evento_atp:vinculado idénticos por una sola vinculación	ABIERTO	28/11/2026 19:06	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H60-API-01	Desfase bloqueante de rama frente a develop con 5 conflictos de fusión y migraciones faltantes	Integración / Migraciones	Git / Base de Datos	Crítica	Rama feature/H60-vincular-evento-atp comparada contra develop y BD clonada de develop	git merge-tree --write-tree develop HEAD y npm run db:migrate en sgrai_qa_h60_devclone	Fusión limpia sin conflictos y migración 073 ejecutada sin errores sobre BD develop	Fusión limpia sin conflictos (0 conflictos) y db:migrate reconciliado y exitoso (001–073)	CORREGIDO	18/11/2026 23:36	28/11/2026 19:04	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-02	Clasificación errónea de noEncontradas hardcodeada a INCIDENTE y emisión WebSocket sin entidades modificadas	Funcional / Contrato	Service / API Live	Alta	Evento ATP ACTIVO (50000000-...0001), UUIDs inexistentes por tipo y registro social con baja lógica	POST /vinculos con IDs inexistentes en 3 grupos + baja lógica + cruce INC1 en eventoPrevencionIds; DELETE no-op	Reportar cada ID con su tipo real, sin enmascaramiento cruzado y con 0 emisiones WS ante 0 cambios	noEncontradas clasifica cada tipo real (EVENTO_PREVENCION, RECUPERACION, EVENTO_ASISTENCIA_SOCIAL), sin cruce y wsCount = 0 en no-op	CORREGIDO	18/11/2026 23:39	28/11/2026 19:07	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-03	Condición de carrera TOCTOU entre Eventos ATP distintos, respuesta falsa en DELETE concurrente y omisión de actualizado_en	Concurrencia / Auditoría	Repository / API Live	Alta	INC-2026-0001 vinculado a ATP1 y segundo evento ATP2 ACTIVO; fechas iniciales 2026-09-30	10 rondas Promise.all([DELETE /ATP1/vinculos, POST /ATP2/vinculos]) y consulta de actualizado_en en las 4 tablas	Serialización mediante .forUpdate(), respuestas consistentes con filas mutadas y actualizado_en actualizado en las 4 tablas	10/10 rondas estrictamente serializables (0 anomalías) y actualizado_en refrescado en las 4 tablas (2026-11-28T22:06:51.064Z)	CORREGIDO	18/11/2026 23:41	28/11/2026 19:06	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-04	Control RBAC restrictivo en listados de prevención y recuperación y mensajes 403 imprecisos	Seguridad / RBAC	Service / API Live	Alta	Usuarios SUPERVISOR y CALL_CENTER autenticados con JWT firmado	GET /api/eventos-atp, /{id}, /prevencion, /recuperacion con JWT SUPERVISOR; POST/DELETE /vinculos con CALL_CENTER	SUPERVISOR recibe 200 OK en consultas y 403 en mutaciones; 403 cita explícitamente 'eventos_atp:vincular'	SUPERVISOR obtuvo 200 OK en los 4 GET y 403 en POST /vinculos; todos los 403 citan 'eventos_atp:vincular'	CORREGIDO	18/11/2026 23:41	28/11/2026 19:06	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-05	Especificación OpenAPI 3.0 inválida con securitySchemes undefined y respuestas 404/409 omitidas en asistencia social	Contrato API / OpenAPI	OpenAPI Spec	Alta	Servidor activo exponiendo GET /openapi.json y suite openapi.json/route.test.ts	GET /openapi.json inspeccionando components.securitySchemes, security y POST /asistencia-social	BearerAuth definido en securitySchemes, 0 refs a bearerAuth, 404/409 en POST /asistencia-social y tests OpenAPI H60	BearerAuth registrado, 0 refs minúsculas, POST /asistencia-social documenta 404/409 y 8 aserciones H60 pasando	CORREGIDO	18/11/2026 23:41	28/11/2026 19:06	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-06	Omisión de sala sala:encargados en emitirEventoAtpVinculado y ausencia de try/catch post-commit	Tiempo Real / Resiliencia	Socket.io / Service	Media	Clientes Socket.io individuales en encargado, sala:encargados, supervisor y mapa	POST /api/eventos-atp/50000000-...0001/vinculos y prueba unitaria con falla simulada de emisión	sala:encargados recibe evento_atp:vinculado y error de emisión post-commit queda contenido en try/catch	Las 4 salas individuales (encargado, sala:encargados, supervisor, mapa) recibieron evento_atp:vinculado y try/catch verificado	CORREGIDO	18/11/2026 23:42	28/11/2026 19:06	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-07	Documentación docs/api desactualizada, consulta N+1 en listado ATP, formato 400 sin errors y brechas en tests	Documentación / Rendimiento	Docs / Service / Tests	Media	Revisión de docs/api/, evento-atp.repository.ts, vinculos/route.ts y suites Vitest	Inspección de docs/api/eventos-atp.md, incidentes.md, contarVinculosPorEventoAtp, 400 en /vinculos y Vitest	Documentación actualizada, conteo agregado GROUP BY, { message, errors } en 400 y cobertura completa en tests	docs/api/ actualizados, contarVinculosPorEventoAtp en 4 queries fijas, 400 con { message, errors } y 15 archivos / 124 tests pass	CORREGIDO	18/11/2026 23:43	28/11/2026 19:06	merge: integrar develop en H60 y resolver observaciones de QA
CP-H60-API-01	Listado de Eventos ATP filtrando exclusivamente estado ACTIVO para el selector (CA-2)	Funcional / Consulta	API Live / Integration	Crítica	Eventos ATP registrados en estados ACTIVO (2), FINALIZADO (1) y CANCELADO (1)	GET /api/eventos-atp?estado=ACTIVO con Authorization: Bearer <token_encargado>	HTTP 200 OK retornando únicamente los eventos en estado ACTIVO y excluyendo FINALIZADO/CANCELADO	HTTP 200 OK retornando exclusivamente los 2 registros ACTIVO (ATP-2026-MAYO, ATP-2026-0001) con meta.total: 2	APROBADO	18/11/2026 23:38	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-02	Búsqueda textual y filtrado por delegación en catálogo de Eventos ATP	Funcional / Consulta	API Live	Media	Eventos ATP-2026-MAYO (Sur) y ATP-2026-0001 (Norte) registrados en BD	GET /api/eventos-atp?busqueda=MAYO y ?delegacionId=30000000-...0001 con JWT Encargado	HTTP 200 OK filtrando por coincidencia parcial ilike y por relación evento_atp_delegacion	HTTP 200 OK: busqueda=MAYO retornó ATP-2026-MAYO (total: 1); delegacionId=NORTE retornó total: 1	APROBADO	18/11/2026 23:42	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-03	Consulta de detalle de Evento ATP con vínculos agrupados y totalVinculados (CA-3)	Funcional / Consulta	API Live	Alta	Evento ATP 50000000-...0001 con 4 entidades vinculadas (una por cada tabla)	GET /api/eventos-atp/50000000-0000-4000-8000-000000000001 con JWT Encargado	HTTP 200 OK con data.vinculos agrupado en 4 arreglos y totalVinculados: 4	HTTP 200 OK exponiendo las 4 listas pobladas y totalVinculados: 4	APROBADO	18/11/2026 23:38	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-04	Vinculación en lote simultánea de incidente, prevención, recuperación y asistencia social (CA-3, CA-4)	Funcional / Transaccional	API Live / BD	Crítica	Evento ATP ACTIVO y 1 registro de cada una de las 4 tablas	POST /api/eventos-atp/50000000-...0001/vinculos con incidenteIds, eventoPrevencionIds, recuperacionIds y eventoAsistenciaSocialIds	HTTP 200 OK, accion: "VINCULADO" y persistencia atómica de evento_atp_id y actualizado_en en las 4 tablas	HTTP 200 OK vinculando las 4 entidades atómicamente en db.transaction() con actualizado_en actualizado	APROBADO	18/11/2026 23:38	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-05	Reasignación de entidad vinculada previamente a otro Evento ATP reportada en reasignadas	Funcional / Negocio	API Live	Alta	INC-2026-0001 vinculado previamente a ATP1 (50000000-...0001)	POST /api/eventos-atp/50000000-...0002/vinculos con {"incidenteIds":["a0000000-...0001"]}	HTTP 200 OK actualizando evento_atp_id hacia ATP2 e informando eventoAtpIdAnterior en reasignadas	HTTP 200 OK con reasignadas[0].eventoAtpIdAnterior: "50000000-0000-4000-8000-000000000001"	APROBADO	18/11/2026 23:39	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-06	Desvinculación de entidades estableciendo evento_atp_id = NULL sin destruir el registro (CA-5)	Funcional / Integridad	API Live / BD	Crítica	INC-2026-0001 vinculado a ATP2 (50000000-...0002)	DELETE /api/eventos-atp/50000000-...0002/vinculos con {"incidenteIds":["a0000000-...0001"]}	HTTP 200 OK con accion: "DESVINCULADO", evento_atp_id = NULL, actualizado_en actualizado y entidad intacta	HTTP 200 OK y GET /api/incidentes/a0000000-...0001 retorna eventoAtpId: null con datos preservados y actualizadoEn refrescado	APROBADO	18/11/2026 23:39	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-07	Preservación de vínculos pertenecientes a otro Evento ATP reportados en noDesvinculadas	Funcional / Negocio	API Live	Alta	INC-2026-0001 vinculado a ATP2 mientras PREV1, REC1 y AS1 pertenecen a ATP1	DELETE /api/eventos-atp/50000000-...0001/vinculos enviando las 4 entidades	Desvincula solo las de ATP1 y reporta INC-2026-0001 en noDesvinculadas sin alterar su vínculo a ATP2	HTTP 200 OK: desvinculó PREV1, REC1, AS1 y reportó INC-2026-0001 en noDesvinculadas con eventoAtpIdAnterior: ATP2	APROBADO	18/11/2026 23:39	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-08	Bloqueo HTTP 409 Conflict al intentar vincular entidades a Evento ATP FINALIZADO o CANCELADO	Regla de Negocio	API Live / Service	Crítica	Eventos ATP-2026-FIN1 (FINALIZADO) y ATP-2026-CAN1 (CANCELADO)	POST /vinculos sobre 50000000-...0099 (FINALIZADO) y 50000000-...0098 (CANCELADO)	HTTP 409 Conflict impidiendo nuevas vinculaciones sobre eventos no activos	HTTP 409 Conflict en ambos casos indicando estado FINALIZADO / CANCELADO	APROBADO	18/11/2026 23:38	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-09	Bloqueo HTTP 409 Conflict al crear asistencia social, recuperación o prevención vinculada a Evento ATP FINALIZADO	Regla de Negocio	API Live	Alta	Evento ATP-2026-FIN1 en estado FINALIZADO, patrulla disponible y recurso con stock	POST /asistencia-social, POST /recuperacion y POST /prevencion con eventoAtpId: "50000000-...0099"	HTTP 409 Conflict rechazando la creación vinculada dentro de transacción con bloqueo .forShare()	HTTP 409 Conflict en los tres endpoints: "El Evento ATP 'ATP-2026-FIN1' no está ACTIVO y no admite vinculaciones."	APROBADO	18/11/2026 23:42	28/11/2026 19:06	merge: integrar develop en H60 y resolver observaciones de QA
CP-H60-API-10	Filtro rápido por eventoAtpId en tablero Kanban de incidentes (CA-6)	Funcional / Filtro	API Live	Crítica	INC-2026-0001 vinculado a ATP1 y INC-2026-0002 sin vincular	GET /api/incidentes?eventoAtpId=50000000-0000-4000-8000-000000000001	HTTP 200 OK retornando exclusivamente incidentes asociados al Evento ATP solicitado	HTTP 200 OK con count: 1 (INC-2026-0001)	APROBADO	18/11/2026 23:39	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-11	Filtro por eventoAtpId en listado de eventos de prevención (CA-6)	Funcional / Filtro	API Live	Alta	PREV-2026-0001 vinculado a ATP1 y PREV-2026-0002 sin vincular	GET /api/eventos-atp/prevencion?eventoAtpId=50000000-0000-4000-8000-000000000001	HTTP 200 OK filtrando eventos de prevención por eventoAtpId	HTTP 200 OK con count: 1 (PREV-2026-0001)	APROBADO	18/11/2026 23:39	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-12	Filtro por eventoAtpId en listado de operativos de recuperación (CA-6)	Funcional / Filtro	API Live	Alta	REC-2026-0001 vinculado a ATP1 y REC-2026-0002 sin vincular	GET /api/eventos-atp/recuperacion?eventoAtpId=50000000-0000-4000-8000-000000000001	HTTP 200 OK filtrando operativos de recuperación por eventoAtpId	HTTP 200 OK con count: 1 (REC-2026-0001)	APROBADO	18/11/2026 23:39	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-13	Filtro por eventoAtpId en listado de eventos de asistencia social (CA-6)	Funcional / Filtro	API Live	Alta	AS-2026-0001 vinculado a ATP1 y AS-2026-0002 dado de baja lógica	GET /api/eventos-atp/asistencia-social?eventoAtpId=50000000-0000-4000-8000-000000000001	HTTP 200 OK filtrando casos vigentes de asistencia social por eventoAtpId	HTTP 200 OK con count: 1 (AS-2026-0001)	APROBADO	18/11/2026 23:39	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-14	Exposición de eventoAtpId en detalle de incidente GET /api/incidentes/{id} (CA-1)	Funcional / Contrato	API Live / Schema	Alta	Incidente INC-2026-0001 consultado antes y después de desvincular	GET /api/incidentes/a0000000-0000-4000-8000-000000000001	HTTP 200 OK incluyendo eventoAtpId (UUID mientras está vinculado y null al desvincular)	HTTP 200 OK con "eventoAtpId": "50000000-...0002" y luego "eventoAtpId": null tras DELETE	APROBADO	18/11/2026 23:39	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-15	Emisión WebSocket evento_atp:vinculado a salas encargado, sala:encargados, supervisor y mapa (CA-7)	Tiempo Real / Socket.io	Integración Live	Crítica	Servidor Socket.io activo y 4 clientes individuales en encargado, sala:encargados, supervisor y mapa	POST /api/eventos-atp/50000000-...0001/vinculos con las 4 entidades	Los 4 clientes individuales reciben el evento evento_atp:vinculado	Confirmado en vivo: encargado: 1, salaEncargados: 1, supervisor: 1, mapa: 1	APROBADO	18/11/2026 23:42	28/11/2026 19:06	merge: integrar develop en H60 y resolver observaciones de QA
CP-H60-API-16	Rechazo HTTP 401 Unauthorized sin token Bearer JWT en rutas protegidas de H60 (CA-8)	Seguridad / Auth	API Live / Route	Crítica	Petición sin cabecera Authorization	POST /api/eventos-atp/50000000-...0001/vinculos sin cabeceras de autenticación	HTTP 401 Unauthorized rechazando acceso anónimo	HTTP 401 Unauthorized: "Se requiere cabecera de autenticación Authorization: Bearer <token>."	APROBADO	18/11/2026 23:38	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-17	Rechazo HTTP 403 Forbidden para usuario autenticado sin permiso eventos_atp:vincular (CA-8)	Seguridad / RBAC	API Live / Vitest	Crítica	Usuarios callcenter@valdivia.cl y supervisor@valdivia.cl sin permiso eventos_atp:vincular	POST y DELETE /api/eventos-atp/50000000-...0001/vinculos con JWT de Call Center y Supervisor	HTTP 403 Forbidden citando explícitamente el permiso 'eventos_atp:vincular'	HTTP 403 Forbidden: "Acceso denegado. Se requiere el permiso 'eventos_atp:vincular' para vincular o desvincular entidades de un Evento ATP."	APROBADO	18/11/2026 23:38	28/11/2026 19:06	merge: integrar develop en H60 y resolver observaciones de QA
CP-H60-API-18	Validación Zod HTTP 400 Bad Request con arreglo estructurado errors ante UUID inválido, JSON malformado o payload vacío	Validación / Borde	API Live / Schema	Media	Token Encargado válido	POST /no-es-uuid/vinculos, JSON {invalid, payload {} y {"incidenteIds":["no-es-uuid"]}	HTTP 400 Bad Request con { message, errors: [{ campo, mensaje }] } en todos los escenarios	HTTP 400 Bad Request retornando { message, errors } estructurado en los 4 escenarios	APROBADO	18/11/2026 23:42	28/11/2026 19:06	merge: integrar develop en H60 y resolver observaciones de QA
CP-H60-API-19	Rechazo HTTP 404 Not Found cuando el Evento ATP indicado no existe	Manejo de Errores	API Live	Alta	UUID de Evento ATP inexistente (50000000-0000-4000-8000-999999999999)	POST /api/eventos-atp/50000000-...9999/vinculos y POST /asistencia-social con eventoAtpId inexistente	HTTP 404 Not Found indicando que el Evento ATP no existe	HTTP 404 Not Found en ambos endpoints	APROBADO	18/11/2026 23:42	28/11/2026 19:06	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-20	Ejecución de migración 073 sobre BD vacía y verificación de suites Vitest, ESLint, TypeScript y Next Build	Integridad BD / Automatización	Migración / CI	Crítica	BD limpia con 001–073 (sin filas CERRADO previas) y entorno Node/Vitest	npm run db:migrate, npx tsc --noEmit, npm run lint, npm run build y npm test	Compilación limpia, 0 errores estáticos, 124/124 tests focalizados H60 y 1120/1120 tests globales	db:migrate limpio en BD virgen, 0 errores tsc/eslint, build exitoso, 124/124 H60 y 1120/1120 globales aprobados	APROBADO	18/11/2026 23:43	28/11/2026 19:03	merge: integrar develop en H60 y resolver observaciones de QA
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Reales

### 5.1. Verificación Estática, Compilación y Suites Automatizadas (Vitest)

```bash
# 1. Regeneración de tipos Next.js y chequeo estático TypeScript
rm -rf .next/types .next/dev && npx next typegen && npx tsc --noEmit
# Resultado observado: ✓ Types generated successfully (0 errores, código de salida 0)

# 2. Análisis estático ESLint
npm run lint
# Resultado observado: 0 errores, 0 advertencias

# 3. Compilación de producción
npm run build
# Resultado observado: ✓ Compiled successfully in 2.3s / ✓ Finished TypeScript in 11.8s

# 4. Ejecución filtrada por HU-60 con Vitest
npm test -- -t "\(H60\)"
# Resultado observado: Test Files 13 passed | 93 skipped (106), Tests 55 passed | 1065 skipped (1120)

# 5. Ejecución dirigida de los 15 archivos cubiertos en H60
npx vitest run \
  src/modules/eventos-atp/__tests__/vinculacion.schema.test.ts \
  src/modules/eventos-atp/__tests__/vinculacion.service.test.ts \
  src/modules/eventos-atp/__tests__/vinculacion.repository.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts \
  src/app/api/eventos-atp/__tests__/route.test.ts \
  "src/app/api/eventos-atp/[id]/__tests__/route.test.ts" \
  "src/app/api/eventos-atp/[id]/vinculos/__tests__/route.test.ts" \
  src/app/api/eventos-atp/prevencion/__tests__/route.test.ts \
  src/app/api/eventos-atp/recuperacion/__tests__/route.test.ts \
  src/lib/db/migrations/__tests__/073_evento_atp_vinculacion.test.ts \
  src/lib/socket/__tests__/evento-atp.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.schema.test.ts \
  src/modules/eventos-atp/__tests__/asistencia-social.schema.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
# Resultado observado: Test Files 15 passed (15), Tests 124 passed (124)

# 6. Suite completa de la API
npm test
# Resultado observado: Test Files 106 passed (106), Tests 1120 passed (1120)
```

### 5.2. Verificación de Integración Git y Migración `073` en PostgreSQL 16

```bash
# 1. Verificación de fusión limpia contra develop (Re-Test de BUG-H60-API-01)
git merge-tree --write-tree develop HEAD
# Resultado observado: código de salida 0 (árbol de fusión limpio, 0 conflictos)

# 2. Verificación de migraciones sobre copia de la BD en estado develop
docker exec grupo1_postgres psql -U sgrai -d postgres -c "CREATE DATABASE sgrai_qa_h60_devclone TEMPLATE sgrai;"
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h60_devclone" npm run db:migrate
# Salida observada:
# [OK] Migración Kysely ejecutada con éxito: "073_evento_atp_vinculacion"
# Todas las migraciones se completaron correctamente.

# 3. Reproducción de BUG-H60-API-08 (migración 073 con registro preexistente en estado 'CERRADO')
# Tras revertir 073 con down(db), insertar una fila válida bajo migración 072:
docker exec grupo1_postgres psql -U sgrai -d sgrai_qa_h60_retest -c "
  INSERT INTO evento_atp (id, codigo, nombre, descripcion, tipo_amenaza, nivel_alerta, fecha_inicio, fecha_termino, estado, creado_por_id)
  VALUES ('50000000-0000-4000-8000-00000000c001', 'ATP-2026-CERR1', 'Evento Cerrado Pre-H60', 'Registro historico en estado CERRADO.', 'METEOROLOGICA', 'AMARILLA', '2026-04-01T10:00:00Z', '2026-04-02T18:00:00Z', 'CERRADO', '00000000-0000-4000-8000-000000000001');
"
# Al invocar up(db) de src/lib/db/migrations/073_evento_atp_vinculacion.ts:
# Error PostgreSQL 23514: new row for relation "evento_atp" violates check constraint "evento_atp_estado_valido"
```

### 5.3. Pruebas HTTP Replicables mediante cURL

Los comandos siguientes fueron ejecutados contra el servidor compilado en `http://localhost:3099` (`NODE_ENV=production tsx src/server.ts`) conectado a PostgreSQL 16 (`sgrai_qa_h60_retest`) y Redis (`redis://localhost:6001`).

#### Caso 1: Selector de Eventos ATP Activos (`200 OK` — `CP-H60-API-01`)
```bash
curl -s -i "http://localhost:3099/api/eventos-atp?estado=ACTIVO" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>"
```
**Respuesta HTTP/JSON obtenida:**
```http
HTTP/1.1 200 OK
content-type: application/json

{
  "message": "Listado de Eventos ATP obtenido exitosamente.",
  "data": [
    {
      "id": "50000000-0000-4000-8000-000000000002",
      "codigo": "ATP-2026-MAYO",
      "nombre": "Evento Manual Mayo",
      "estado": "ACTIVO",
      "totalVinculados": 0
    },
    {
      "id": "50000000-0000-4000-8000-000000000001",
      "codigo": "ATP-2026-0001",
      "nombre": "Sistema Frontal Valdivia",
      "estado": "ACTIVO",
      "totalVinculados": 0
    }
  ],
  "meta": { "total": 2, "page": 1, "limit": 20, "totalPages": 1, "hasNext": false, "hasPrev": false }
}
```

#### Caso 2: Vinculación en Lote de las 4 Entidades y Auditoría de `actualizado_en` (`200 OK` — `CP-H60-API-04`, Re-Test `BUG-H60-API-03`)
```bash
curl -s -i -X POST "http://localhost:3099/api/eventos-atp/50000000-0000-4000-8000-000000000001/vinculos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{
    "incidenteIds": ["a0000000-0000-4000-8000-000000000001"],
    "eventoPrevencionIds": ["b0000000-0000-4000-8000-000000000001"],
    "recuperacionIds": ["c0000000-0000-4000-8000-000000000001"],
    "eventoAsistenciaSocialIds": ["d0000000-0000-4000-8000-000000000001"]
  }'
```
**Respuesta HTTP/JSON obtenida:**
```http
HTTP/1.1 200 OK
content-type: application/json

{
  "message": "Entidades vinculadas al Evento ATP exitosamente.",
  "data": {
    "eventoAtpId": "50000000-0000-4000-8000-000000000001",
    "accion": "VINCULADO",
    "entidades": {
      "incidentes": [{"tipo":"INCIDENTE","id":"a0000000-0000-4000-8000-000000000001","codigo":"INC-2026-0001","nombre":"Caída de árbol"}],
      "eventosPrevencion": [{"tipo":"EVENTO_PREVENCION","id":"b0000000-0000-4000-8000-000000000001","codigo":"PREV-2026-0001","nombre":"Limpieza de sumideros Angachilla"}],
      "recuperaciones": [{"tipo":"RECUPERACION","id":"c0000000-0000-4000-8000-000000000001","codigo":"REC-2026-0001","nombre":"Entrega frazadas Collico"}],
      "eventosAsistenciaSocial": [{"tipo":"EVENTO_ASISTENCIA_SOCIAL","id":"d0000000-0000-4000-8000-000000000001","codigo":"AS-2026-0001","nombre":"VIVIENDA_ANEGADA"}]
    },
    "reasignadas": [],
    "noEncontradas": [],
    "noDesvinculadas": [],
    "vinculadoPorId": "00000000-0000-4000-8000-000000000003",
    "ocurridoEn": "2026-11-28T22:06:51.075Z"
  }
}
```
*(En base de datos, las cuatro tablas actualizaron `actualizado_en` desde `2026-09-30T02:16:49.522Z` a `2026-11-28T22:06:51.064Z`.)*

#### Caso 3: Verificación Re-Test `BUG-H60-API-02` — `noEncontradas` Clasificadas por Tipo Real y Baja Lógica
```bash
curl -s -i -X POST "http://localhost:3099/api/eventos-atp/50000000-0000-4000-8000-000000000001/vinculos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{
    "eventoPrevencionIds": ["99999999-9999-4999-8999-999999999992"],
    "recuperacionIds": ["99999999-9999-4999-8999-999999999991"],
    "eventoAsistenciaSocialIds": ["99999999-9999-4999-8999-999999999993", "d0000000-0000-4000-8000-000000000002"]
  }'
```
**Respuesta HTTP/JSON obtenida:**
```http
HTTP/1.1 200 OK
content-type: application/json

{
  "message": "Entidades vinculadas al Evento ATP exitosamente.",
  "data": {
    "eventoAtpId": "50000000-0000-4000-8000-000000000001",
    "accion": "VINCULADO",
    "entidades": { "incidentes": [], "eventosPrevencion": [], "recuperaciones": [], "eventosAsistenciaSocial": [] },
    "reasignadas": [],
    "noEncontradas": [
      {"tipo":"EVENTO_PREVENCION","id":"99999999-9999-4999-8999-999999999992"},
      {"tipo":"RECUPERACION","id":"99999999-9999-4999-8999-999999999991"},
      {"tipo":"EVENTO_ASISTENCIA_SOCIAL","id":"99999999-9999-4999-8999-999999999993"},
      {"tipo":"EVENTO_ASISTENCIA_SOCIAL","id":"d0000000-0000-4000-8000-000000000002"}
    ],
    "noDesvinculadas": [],
    "vinculadoPorId": "00000000-0000-4000-8000-000000000003",
    "ocurridoEn": "2026-11-28T22:06:51.474Z"
  }
}
```
*(Emisiones WebSocket registradas: `0` en las 4 salas.)*

#### Caso 4: Reproducción de `BUG-H60-API-09` — Ausencia de `eventoAtpId` en `GET /api/eventos-atp/recuperacion/{id}`
```bash
curl -s -i "http://localhost:3099/api/eventos-atp/recuperacion/c0000000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>"
```
**Respuesta HTTP/JSON obtenida:**
```http
HTTP/1.1 200 OK
content-type: application/json

{
  "message": "Detalle del evento de recuperación obtenido exitosamente.",
  "data": {
    "id": "c0000000-0000-4000-8000-000000000001",
    "codigo": "REC-2026-0001",
    "nombre": "Entrega frazadas Collico",
    "estado": "PLANIFICADA",
    "misiones": [],
    "recursosAsignados": []
  }
}
```
*(Propiedad `eventoAtpId` ausente pese a que el registro está vinculado a `50000000-0000-4000-8000-000000000001` en BD.)*

#### Caso 5: Reproducción de `BUG-H60-API-10` — `pagina` Ignorado y `400` sin Documentar en `GET /api/eventos-atp/recuperacion`
```bash
curl -s -i "http://localhost:3099/api/eventos-atp/recuperacion?pagina=1&limite=1" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>"

curl -s -i "http://localhost:3099/api/eventos-atp/recuperacion?pagina=2&limite=1" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>"

curl -s -i "http://localhost:3099/api/eventos-atp/recuperacion?eventoAtpId=invalido" \
  -H "Authorization: Bearer <TOKEN_JWT_SUPERVISOR>"
```
**Respuestas HTTP/JSON obtenidas:**
* `pagina=1&limite=1` y `pagina=2&limite=1` retornaron ambos HTTP `200 OK` con `data[0].codigo = "REC-2026-0002"`.
* `eventoAtpId=invalido` retornó HTTP `400 Bad Request`: `{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"eventoAtpId","mensaje":"El UUID de Evento ATP es inválido"}]}` (respuesta no declarada en `GET /openapi.json`).

#### Caso 6: Verificación Re-Test `BUG-H60-API-04` — RBAC de Supervisor y Call Center
```bash
curl -s -i "http://localhost:3099/api/eventos-atp/prevencion" \
  -H "Authorization: Bearer <TOKEN_JWT_SUPERVISOR>"

curl -s -i -X POST "http://localhost:3099/api/eventos-atp/50000000-0000-4000-8000-000000000001/vinculos" \
  -H "Authorization: Bearer <TOKEN_JWT_CALL_CENTER>" \
  -H "Content-Type: application/json" \
  -d '{"incidenteIds":["a0000000-0000-4000-8000-000000000001"]}'
```
**Respuestas HTTP/JSON obtenidas:**
* `SUPERVISOR` en `GET /prevencion`: `HTTP/1.1 200 OK` (`"Listado de eventos de prevención obtenido exitosamente."`).
* `CALL_CENTER` en `POST /vinculos`: `HTTP/1.1 403 Forbidden` (`{"message":"Acceso denegado. Se requiere el permiso 'eventos_atp:vincular' para vincular o desvincular entidades de un Evento ATP."}`).

#### Caso 7: Validación Estructurada `400 Bad Request` y Bloqueo `409 Conflict` (`CP-H60-API-08`, `CP-H60-API-18`)
```bash
curl -s -i -X POST "http://localhost:3099/api/eventos-atp/50000000-0000-4000-8000-000000000099/vinculos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{"incidenteIds":["a0000000-0000-4000-8000-000000000001"]}'

curl -s -i -X POST "http://localhost:3099/api/eventos-atp/50000000-0000-4000-8000-000000000001/vinculos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{"incidenteIds":["no-es-uuid"]}'
```
**Respuestas HTTP/JSON obtenidas:**
* Sobre `ATP-2026-FIN1` (`FINALIZADO`): `HTTP/1.1 409 Conflict` — `{"message":"El Evento ATP 'ATP-2026-FIN1' se encuentra en estado FINALIZADO y no admite nuevas vinculaciones."}`.
* Con UUID malformado: `HTTP/1.1 400 Bad Request` — `{"message":"Datos de entrada inválidos.","errors":[{"campo":"incidenteIds.0","mensaje":"Cada identificador debe ser un UUID válido"}]}`.

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (Alcance Backend API)

| Criterio de Aceptación (CA) | Cobertura en `sgrai-api` | Casos / Defectos Asociados | Estado QA |
|---|---|---|:---:|
| **CA-1:** Selector de vinculación en drawer de incidente, prevención, recuperación y asistencia social | `GET /api/incidentes/{id}` y listados exponen `eventoAtpId`, pero `GET /api/eventos-atp/recuperacion/{id}` omite `eventoAtpId` en respuesta y esquema OpenAPI; selector UI corresponde a `sgrai-web` | `CP-H60-API-04`, `CP-H60-API-14`, `BUG-H60-API-09` | **PARCIAL (OBSERVADO)** |
| **CA-2:** El selector lista únicamente Eventos ATP en estado `ACTIVO` y bloquea `FINALIZADO` | `GET /api/eventos-atp?estado=ACTIVO` y bloqueos `409` operativos; sin embargo, la migración `073` falla con `SQLSTATE 23514` si existen registros previos en estado `CERRADO` | `CP-H60-API-01`, `CP-H60-API-08`, `CP-H60-API-09`, `BUG-H60-API-08` | **PARCIAL (OBSERVADO)** |
| **CA-3:** Desde detalle de Evento ATP permitir vinculación múltiple/en lote | `GET /api/eventos-atp/{id}` expone vínculos agrupados y `POST /api/eventos-atp/{id}/vinculos` procesa lotes con clasificación correcta de `noEncontradas` y `reasignadas` | `CP-H60-API-03`, `CP-H60-API-04`, `CP-H60-API-05`, `BUG-H60-API-02` (Cerrado) | **CUMPLIDO EN API** |
| **CA-4:** Al confirmar vinculación actualizar `evento_atp_id` en las cuatro tablas | Actualización atómica con bloqueo `FOR UPDATE`, `RETURNING` y refresco de `actualizado_en` en `incidente`, `evento_prevencion`, `recuperacion` y `evento_asistencia_social` | `CP-H60-API-04`, `BUG-H60-API-03` (Cerrado) | **CUMPLIDO EN API** |
| **CA-5:** Permitir desvincular estableciendo `evento_atp_id = NULL` sin destruir el registro | `DELETE /api/eventos-atp/{id}/vinculos` fija `evento_atp_id = NULL`, actualiza `actualizado_en` y preserva el registro íntegro con serialización concurrente verificada | `CP-H60-API-06`, `CP-H60-API-07`, `BUG-H60-API-03` (Cerrado) | **CUMPLIDO EN API** |
| **CA-6:** Filtro rápido por `eventoAtpId` en tablero Kanban de incidentes y listados del Centro de Mando | Query param `eventoAtpId` operativo y accesible por Encargado y Supervisor en los 4 listados; en `GET /api/eventos-atp/recuperacion` el parámetro `pagina` es ignorado y falta `400` en OpenAPI | `CP-H60-API-10` a `13`, `BUG-H60-API-01`/`04`/`07` (Cerrados), `BUG-H60-API-10` | **PARCIAL (OBSERVADO)** |
| **CA-7:** Emitir evento WebSocket `evento_atp:vinculado` a `encargado`, `supervisor` y `mapa` | Emisión verificada en `encargado`, `sala:encargados`, `supervisor` y `mapa` con `try/catch` y supresión en no-op, pero un cliente suscrito a múltiples salas recibe el evento duplicado (3x) | `CP-H60-API-15`, `BUG-H60-API-06` (Cerrado), `BUG-H60-API-11` | **PARCIAL (OBSERVADO)** |
| **CA-8:** Requerir permiso RBAC `eventos_atp:vincular` | Migración `073` crea el permiso y lo asigna a Administrador y Encargado; validación `401`/`403` operativa con mensajes explícitos y contrato `BearerAuth` registrado en OpenAPI | `CP-H60-API-16`, `CP-H60-API-17`, `CP-H60-API-20`, `BUG-H60-API-04`/`05` (Cerrados) | **CUMPLIDO EN API** |

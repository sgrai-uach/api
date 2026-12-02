# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-40 — Aceptar Asignación de Misión por Cuadrilla (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Misiones / Operaciones de Terreno y Despliegue (`sgrai-api` — `POST /api/misiones/[id]/aceptar`).  
> **Historia de Usuario:** HU-40 — *"Como Delegado de cuadrilla Quiero aceptar la solicitud de asignación a un incidente desde el dispositivo móvil para confirmar que la cuadrilla se hará cargo de los trabajos. Para notificar a la central de operaciones que la brigada inicia el desplazamiento y asume formalmente la atención de la emergencia."*  
> **Desarrollador Asignado:** `zetastormy`  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/h40-cuadrilla-aceptar-asignacion`  
> **Commits Evaluados en la Rama:**  
> * `feat(socket): enriquecer mision:actualizada con prioridad y patrullaNombre para toasts (HU-40)`  
> * `feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)`  
> * `test(misiones): agregar pruebas unitarias e integrales de aceptacion por cuadrilla (HU-40)`  
> * `docs(api): actualizar openapi, misiones.md y diccionario de datos para HU-40 con H68`  
> * `fix(incidentes,misiones): omitir campos de faena en reportes de patrulla y explicitar tipoReporte en evaluacion`  
> * `test(incidentes,misiones): agregar pruebas de regresion para reportes EVALUACION_PRIORIDAD sin campos de faena`  
>  
> **Fecha de Auditoría Inicial:** 02/12/2026 19:32  
> **Fecha de Re-Test:** (Pendiente)  
> **Estado de Certificación:** 🔴 **RECHAZADO EN CODE REVIEW (`Changes Requested` — 4 Defectos Reales Abiertos)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Tras ejecutar la auditoría integral sobre la rama `feature/h40-cuadrilla-aceptar-asignacion` frente a `develop`, incluyendo inspección forense de código fuente, contraste de contratos OpenAPI 3.0, análisis de integración GitFlow, chequeo de tipos (`npx next typegen && npx tsc --noEmit`), análisis estático ESLint (`npm run lint`), ejecución completa de suites Vitest (`npm test`), verificación de concurrencia pesimista (`FOR UPDATE OF mision`) y transacciones ACID contra PostgreSQL 16, peticiones HTTP reales (`cURL` / JWT Bearer) sobre el servidor activo en puerto `3001` y observación directa de eventos en vivo mediante clientes Socket.io, se dictamina el estado **RECHAZADO (`Changes Requested`)** al detectarse **4 defectos reales** (`BUG-H40-API-01` a `BUG-H40-API-04`), dos de severidad **CRÍTICA**, uno de severidad **ALTA** y uno de severidad **MEDIA**.

Si bien la transición atómica en base de datos para una misión `ATENCION_CUADRILLA` (`DESPACHADA` → `EN_CURSO`, fijación de `fecha_inicio`, `cuadrilla.estado = 'EN_MISION'`, `usuario.estado_operativo = 'en_mision'`, `incidente.estado = 'EN_ATENCION'`, registro del hito `'Asignación Aceptada por Cuadrilla'` en `mision_hito`), el control de concurrencia sobre la fila `mision` y el contrato de respuesta OpenAPI operan correctamente en flujo nominal, las pruebas de seguridad, integración y tiempo real revelaron fallos bloqueantes:

1. **Bypass de permiso RBAC `misiones:terreno:verificar` (`BUG-H40-API-01`):** Un usuario con permiso `misiones:terreno:ejecutar` (`Delegado de Cuadrilla`) que carece de `misiones:terreno:verificar` omite la validación RBAC de patrulla cuando `soloVerificacionPatrulla` es `false` en `src/app/api/misiones/[id]/aceptar/route.ts`, permitiendo aceptar misiones `VERIFICACION` con `HTTP 200 OK` si integra una patrulla, además de invertir el orden de validación RBAC frente a invariantes `409`.
2. **Regresión de autenticación en producción y desfase de 198 commits con `develop` (`BUG-H40-API-02`):** La rama admite el fallback `x-user-id` sin restringir `process.env.NODE_ENV !== "production"` (suplantación de identidad en producción), mantiene `x-user-id` en el esquema OpenAPI, presenta 198 commits de atraso respecto a `develop`, arrastra 5 conflictos de fusión bloqueantes y desalineación de numeración en migraciones Kysely (`052_`/`058_`/`059_` frente a `051_`/`073_`/`074_`).
3. **Difusión WebSocket global no segmentada de `incidente:actualizado` (`BUG-H40-API-03`):** En `src/lib/socket/index.ts`, la función `notificarIncidenteActualizado` ejecuta `(io as any).emit("incidente:actualizado", payload)`, filtrando actualizaciones operativas hacia clientes WebSocket no unidos a ninguna sala del Centro de Mando y generando duplicación de mensajes en memoria respecto a Redis Pub/Sub.
4. **Falta de validación transaccional ante desactivación concurrente de cuadrilla (`BUG-H40-API-04`):** En `aceptarMisionPatrullaRepo`, la actualización condicional sobre `cuadrilla` no verifica si `cuadrillaActualizada` retornó `undefined`, confirmando la transacción y devolviendo `"EN_MISION"` aunque la cuadrilla haya sido desactivada concurrentemente.

| Métrica de Calidad | Auditoría Inicial (02/12/2026) | Observaciones Técnicas |
|---|:---:|---|
| **Total de Casos de Prueba en Matriz** | **22** | 4 Defectos Abiertos (`BUG-H40-API-01` a `04`) + 18 Casos Aprobados (`CP-H40-API-01` a `18`) |
| **Casos Aprobados (Passed)** | **18** | Flujo funcional, transacción ACID base, concurrencia sobre `mision`, bitácora, validaciones Zod y OpenAPI |
| **Defectos Abiertos (Failed / Open)** | **4** | 2 Críticos (`BUG-H40-API-01`, `BUG-H40-API-02`), 1 Alto (`BUG-H40-API-03`), 1 Medio (`BUG-H40-API-04`) |
| **Casos Bloqueados (Blocked)** | **0** | Entorno local PostgreSQL 16 + PostGIS, Redis 7 y servidor Next.js + Socket.io operativos |
| **Tasa de Aprobación (% Pass)** | **81.8%** | Bloqueado para merge a `develop` hasta subsanar los 4 defectos abiertos |
| **Suite Directa HU-40 + Socket + OpenAPI (Vitest)** | **34/34 tests pass** | 5 archivos (`aceptar/route.test.ts`, `mision-aceptar.service.test.ts`, `mision-aceptar.repository.test.ts`, `socket-rooms.test.ts`, `openapi.json/route.test.ts`) |
| **Suite Misiones + Socket + OpenAPI (Vitest)** | **193/193 tests pass** | 27 archivos ejecutados en `2.36s` |
| **Suite Global del Repositorio (`npm test`)** | **1000/1000 tests pass** | 101 archivos ejecutados en `6.01s`; las pruebas de `mision-aceptar` emplean mocks y no cubren los 4 fallos detectados en vivo |
| **Chequeo de Tipos y ESLint (`tsc` / `lint`)** | **0 errores** | `npx next typegen && npx tsc --noEmit` limpio; `npm run lint` con `0 errors` (`1 warning` preexistente en `tipologia/__tests__/route.test.ts`) |
| **Integración GitFlow (`develop` vs Rama)** | 🔴 **5 conflictos** | 198 commits de desfase respecto a `develop` y desalineación de migraciones `052_`/`058_`/`059_` |

---

## 2. Registro Técnico de Defectos

### `BUG-H40-API-01`: Bypass de Permiso RBAC `misiones:terreno:verificar` para Usuarios con `misiones:terreno:ejecutar` y Evaluación Tardía de Permisos en `aceptarMisionPatrullaRepo`
* **Severidad:** **CRÍTICA** (Brecha de Control de Acceso Basado en Roles — RBAC y Exposición de Estado Interno).
* **Estado Actual (02/12/2026 19:32):** 🔴 **`ABIERTO`** (Rechazado en Code Review).
* **Archivos Afectados:**
  * `src/app/api/misiones/[id]/aceptar/route.ts` (Líneas 46-81 y 134-147)
  * `src/modules/misiones/mision.repository.ts` (Líneas 2066-2074 y 2280-2289)
* **Descripción Técnica del Defecto:**
  En `POST /api/misiones/[id]/aceptar`, el handler verifica primero `PERMISO_EJECUTAR_MISION_TERRENO`. Cuando el usuario autenticado posee ese permiso (por ejemplo, rol `Delegado de Cuadrilla`, que **no** tiene asignado `misiones:terreno:verificar`), `soloVerificacionPatrulla` permanece en `false` y el handler invoca `aceptarMisionService(..., undefined)` omitiendo `opcionesPermiso`.  
  Dentro de `aceptarMisionPatrullaRepo`, la rama de patrulla verificadora (`!esMisionCuadrilla`, línea 2280) evalúa `if (!esAdmin && opcionesPermiso && opcionesPermiso.puedeVerificarPatrulla === false)`. Como `opcionesPermiso` llega como `undefined`, dicha guarda RBAC es omitida por completo.  
  En consecuencia, un `Delegado de Cuadrilla` sin permiso `misiones:terreno:verificar` que figure en `patrulla_verificadora.usuario_lider_id` o `patrulla_personal` puede aceptar una misión `VERIFICACION` obteniendo `HTTP 200 OK`. Si no pertenece a la patrulla, recibe `403` por pertenencia (`"No está autorizado para aceptar una misión asignada a otra patrulla verificadora."`) en vez de denegación RBAC (`misiones:terreno:verificar`).  
  De forma análoga, en la rama de cuadrilla (línea 2066), la validación de existencia de `cuadrilla_id` (`409 Conflict`) precede a la validación del permiso `puedeEjecutarCuadrilla === false` (línea 2072), exponiendo `409 Conflict` a usuarios con rol `Patrulla Verificadora` sin permiso `misiones:terreno:ejecutar`.
* **Pasos para Reproducir:**
  1. Verificar en `rol_permiso` que el rol `Delegado de Cuadrilla` posee `misiones:terreno:ejecutar` y carece de `misiones:terreno:verificar`.
  2. Enviar `POST /api/misiones/{mision_verificacion_id}/aceptar` con JWT Bearer del usuario `00000000-0000-4000-8000-000000000006` (asignado como líder o integrante de patrulla) o `00000000-0000-4000-8000-000000000005` sobre una misión `VERIFICACION` en estado `DESPACHADA`.
  3. Enviar `POST /api/misiones/{mision_cuadrilla_sin_unidad_id}/aceptar` con JWT Bearer de `Patrulla Verificadora` (`d1000000-0000-4000-8000-000000000001`).
* **Resultado Esperado vs. Obtenido:**
  * **Esperado:** `HTTP 403 Forbidden` indicando `"No cuenta con el permiso requerido: misiones:terreno:verificar"` en el caso 2 y `"No cuenta con el permiso requerido: misiones:terreno:ejecutar"` en el caso 3.
  * **Obtenido:** `HTTP 200 OK` aceptando la misión de patrulla sin permiso RBAC cuando el delegado integra la patrulla (`"Misión aceptada exitosamente. La patrulla se encuentra en trayecto..."`), o `403` de pertenencia si es ajeno; y `HTTP 409 Conflict` (`"La misión indicada no tiene una cuadrilla operativa asignada."`) en el caso 3 antes de validar RBAC.
* **Corrección Sugerida:**
  Evaluar ambos permisos (`PERMISO_EJECUTAR_MISION_TERRENO` y `PERMISO_VERIFICAR_MISION_TERRENO`) en `route.ts` para construir y pasar siempre el objeto explícito `{ puedeEjecutarCuadrilla, puedeVerificarPatrulla }` hacia `aceptarMisionService`, y validar `puedeEjecutarCuadrilla === false` / `puedeVerificarPatrulla === false` **antes** de verificar `misionExistente.cuadrilla_id` o `misionExistente.patrulla_id` dentro de `aceptarMisionPatrullaRepo`.

---

### `BUG-H40-API-02`: Regresión de Seguridad Permitiendo Fallback `x-user-id` en Producción, Desfase de 198 Commits con `develop`, 5 Conflictos de Fusión y Desalineación de Migraciones
* **Severidad:** **CRÍTICA** (Brecha de Autenticación en Producción y Bloqueo de Integración GitFlow).
* **Estado Actual (02/12/2026 19:32):** 🔴 **`ABIERTO`** (Rechazado en Code Review).
* **Archivos Afectados:**
  * `src/app/api/misiones/[id]/aceptar/route.ts` (Líneas 42-44)
  * `src/lib/openapi/index.ts` (Líneas 1492-1496)
  * `src/lib/socket/types.ts`, `src/lib/socket/__tests__/socket-rooms.test.ts`, `docs/api/misiones.md`, `src/modules/incidentes/__tests__/incidente-kanban.service.test.ts`
  * `src/lib/db/migrations/` (`052_`, `058_`, `059_` frente a `051_`, `073_`, `074_` y `041_`/`043_`/`045_`/`046_`/`072_`/`075_` en `develop`)
* **Descripción Técnica del Defecto:**
  La rama `feature/h40-cuadrilla-aceptar-asignacion` parte de una bifurcación previa al cierre de HU-68/HU-41/HU-39/HU-70/HU-43/HU-73/HU-74/HU-76/HU-60 en `develop`, acumulando **198 commits de atraso**. Esta desactualización introduce dos fallos bloqueantes:
  1. **Regresión de autenticación en producción:** En `src/app/api/misiones/[id]/aceptar/route.ts:43`, el código lee incondicionalmente `request.headers.get("x-user-id")` sin verificar `process.env.NODE_ENV !== "production"`, revirtiendo el endurecimiento de seguridad integrado en `develop`. Esto permite en producción suplantar a cualquier usuario (incluido `Administrador` o `Delegado de Cuadrilla`) sin portar un token JWT Bearer válido. Asimismo, `src/lib/openapi/index.ts:1492-1496` continúa exponiendo `x-user-id` como parámetro en la especificación OpenAPI.
  2. **Conflictos de fusión y desfase de migraciones:** Al ejecutar `git merge-tree --write-tree develop HEAD`, Git reporta **5 conflictos de contenido** bloqueantes (`src/app/api/misiones/[id]/aceptar/route.ts`, `src/lib/socket/types.ts`, `src/lib/socket/__tests__/socket-rooms.test.ts`, `docs/api/misiones.md`, `src/modules/incidentes/__tests__/incidente-kanban.service.test.ts`) y desfase de migraciones (`052_`, `058_`, `059_` frente a `051_`, `073_`, `074_` en `develop`), lo que provoca discrepancias al ejecutar `npm run db:migrate` en entornos sincronizados con `develop`.
* **Pasos para Reproducir:**
  1. Inspeccionar `src/app/api/misiones/[id]/aceptar/route.ts` líneas 42-44 y comparar con `develop`.
  2. Ejecutar `git rev-list --count HEAD..develop` y `git merge-tree --write-tree develop HEAD`.
  3. Consultar `GET http://localhost:3001/openapi.json` inspeccionando `paths["/api/misiones/{id}/aceptar"].post.parameters`.
* **Resultado Esperado vs. Obtenido:**
  * **Esperado:** Rama sincronizada con `develop` (0 conflictos de fusión, migraciones alineadas), restricción estricta `process.env.NODE_ENV !== "production"` para `x-user-id` y contrato OpenAPI autenticado exclusivamente mediante `BearerAuth`.
  * **Obtenido:** Rama con 198 commits de desfase, 5 conflictos de fusión, fallback `x-user-id` activo sin guarda de entorno y expuesto en `/openapi.json`.
* **Corrección Sugerida:**
  Integrar `develop` en `feature/h40-cuadrilla-aceptar-asignacion`, resolver los 5 conflictos preservando las mejoras de seguridad (`NODE_ENV !== "production"` para `x-user-id` y `BearerAuth` en OpenAPI), adoptar las migraciones renumeradas de `develop` y verificar compilación limpia con `npm run build` y `npm test`.

---

### `BUG-H40-API-03`: Difusión Global Indiscriminada de `incidente:actualizado` a Sockets No Autorizados y Duplicación de Eventos en Memoria (`src/lib/socket/index.ts:208`)
* **Severidad:** **ALTA** (Fuga de Información Operativa en Tiempo Real y Desincronización Memoria vs. Redis Pub/Sub).
* **Estado Actual (02/12/2026 19:32):** 🔴 **`ABIERTO`** (Rechazado en Code Review).
* **Archivo Afectado:** `src/lib/socket/index.ts` (Líneas 192-248, específicamente línea 208).
* **Descripción Técnica del Defecto:**
  En `notificarIncidenteActualizado`, la rama de ejecución en memoria (`if (io)`) emite hacia `sala:encargados`, `encargado`, `mapa` y adicionalmente ejecuta un broadcast global no segmentado `(io as any).emit("incidente:actualizado", payload)` (línea 208).  
  Esta emisión global provoca que cualquier cliente Socket.io conectado (incluidos clientes sin suscripción a salas del Centro de Mando, portales de informante o terminales de Call Center) reciba en tiempo real los cambios de estado y prioridad de los incidentes (`nuevoEstado: "EN_ATENCION"`, `codigo`, `prioridad`), a la vez que los clientes unidos a `encargado` o `mapa` reciben el evento duplicado en memoria, rompiendo la simetría con la rama Redis Pub/Sub (líneas 216-245).
* **Pasos para Reproducir:**
  1. Conectar al servidor Socket.io (`http://localhost:3001`) un cliente `sockMando` unido a `encargado` y un cliente `sockPublico` sin unirse a ninguna sala.
  2. Ejecutar `POST /api/misiones/{id}/aceptar` con JWT de `Delegado de Cuadrilla` sobre una misión `ATENCION_CUADRILLA` vinculada a un incidente.
  3. Registrar los eventos recibidos en ambos sockets.
* **Resultado Esperado vs. Obtenido:**
  * **Esperado:** Solo los clientes suscritos a `sala:encargados`, `encargado` y `mapa` deben recibir una única instancia de `incidente:actualizado`; `sockPublico` no debe recibir eventos operativos.
  * **Obtenido:** `sockPublico` recibió `1` evento `incidente:actualizado` con `{ codigo: "INC-QA40-001", nuevoEstado: "EN_ATENCION", prioridad: "ALTA" }` y `sockMando` recibió `2` copias idénticas del mismo evento `incidente:actualizado`.
* **Corrección Sugerida:**
  Eliminar `(io as any).emit("incidente:actualizado", payload)` en `src/lib/socket/index.ts` (alineándose con el helper `emitirEventoASalas(["sala:encargados", "encargado", "mapa"], ...)` implementado en `develop`) para garantizar aislamiento por sala y simetría entre memoria y Redis Pub/Sub.

---

### `BUG-H40-API-04`: Ausencia de Bloqueo Pesimista y Validación de Filas Afectadas al Actualizar `cuadrilla` en `aceptarMisionPatrullaRepo`
* **Severidad:** **MEDIA** (Integridad Transaccional ante Baja Lógica Concurrente de la Cuadrilla).
* **Estado Actual (02/12/2026 19:32):** 🔴 **`ABIERTO`** (Rechazado en Code Review).
* **Archivo Afectado:** `src/modules/misiones/mision.repository.ts` (Líneas 2051, 2153-2183 y 2255-2261).
* **Descripción Técnica del Defecto:**
  La consulta inicial de `aceptarMisionPatrullaRepo` bloquea exclusivamente la tabla `mision` (`.forUpdate("mision")`, línea 2051), sin bloquear la fila de `cuadrilla` debido al `LEFT JOIN`. Posteriormente, las líneas 2153-2170 ejecutan `UPDATE cuadrilla SET estado = 'EN_MISION' ... WHERE id = ... AND activo = true AND eliminado_en IS NULL`.  
  Si una transacción concurrente desactiva o elimina lógicamente la cuadrilla entre el `SELECT` inicial y el `UPDATE`, `cuadrillaActualizada` devuelve `undefined` (0 filas modificadas). A diferencia del control aplicado sobre `incidenteActualizado` (líneas 2199-2203, que lanza `ConflictError`), el código continúa sin validar `if (!cuadrillaActualizada)`, persiste `mision.estado = 'EN_CURSO'` e `incidente.estado = 'EN_ATENCION'` y retorna `cuadrilla.estado = "EN_MISION"` apoyándose en valores de respaldo (`misionExistente.cuadrilla_nombre`).
* **Pasos para Reproducir:**
  1. Inspeccionar `src/modules/misiones/mision.repository.ts` líneas 2051 y 2153-2183.
  2. Simular o ejecutar concurrentemente una desactivación de cuadrilla (`activo = false, eliminado_en = CURRENT_TIMESTAMP`) mientras la transacción de aceptación lee la misión antes de ejecutar el `UPDATE cuadrilla`.
* **Resultado Esperado vs. Obtenido:**
  * **Esperado:** La transacción debe abortar con `ConflictError` (`HTTP 409 Conflict`) si la cuadrilla dejó de estar activa (`!cuadrillaActualizada`), revirtiendo la transición de `mision` e `incidente`.
  * **Obtenido:** El `UPDATE` retorna `undefined` silenciosamente, se consolida la misión como `EN_CURSO` y se responde `200 OK` reportando `cuadrilla.estado: "EN_MISION"` sobre una unidad desactivada.
* **Corrección Sugerida:**
  Realizar un `SELECT ... FOR UPDATE` específico sobre `cuadrilla` dentro de la transacción o verificar explícitamente `if (!cuadrillaActualizada)` tras el `UPDATE` para lanzar `ConflictError("La cuadrilla operativa asignada fue desactivada o modificada concurrentemente.")`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H40-API-01` | Bypass de permiso RBAC `misiones:terreno:verificar` para usuario con `misiones:terreno:ejecutar` y evaluación tardía de permiso en cuadrilla sin unidad | Seguridad / RBAC | API / Repositorio | Crítica | Usuario `Delegado de Cuadrilla` (`misiones:terreno:ejecutar`, sin `misiones:terreno:verificar`) vinculado a patrulla con misión `VERIFICACION` `DESPACHADA`; misión `ATENCION_CUADRILLA` con `cuadrilla_id = NULL` consultada por `Patrulla Verificadora` | `POST /api/misiones/e4000000-0000-4000-8000-000000000006/aceptar` con JWT de `Delegado de Cuadrilla` (`00000000-...-000000000006`); y `POST /api/misiones/e4000000-0000-4000-8000-000000000007/aceptar` con JWT de `Patrulla Verificadora` | HTTP 403 Forbidden indicando ausencia de `misiones:terreno:verificar` y `misiones:terreno:ejecutar` respectivamente | HTTP 200 OK aceptando misión `VERIFICACION` sin permiso `misiones:terreno:verificar`; y HTTP 409 Conflict (`"La misión indicada no tiene una cuadrilla operativa asignada."`) antes del 403 RBAC | ABIERTO | 02/12/2026 19:30 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H40-API-02` | Exposición de fallback `x-user-id` en producción, desfase de 198 commits con `develop`, 5 conflictos de fusión y desalineación de migraciones Kysely | Seguridad / Integración | Auth / GitFlow / OpenAPI | Crítica | Rama `feature/h40-cuadrilla-aceptar-asignacion` comparada contra `develop` | Inspección de `src/app/api/misiones/[id]/aceptar/route.ts:42-44`, `GET /openapi.json` y ejecución de `git merge-tree --write-tree develop HEAD` | Restricción `NODE_ENV !== "production"` en `x-user-id`, 0 conflictos con `develop`, migraciones alineadas y contrato OpenAPI basado en `BearerAuth` | `x-user-id` aceptado sin guarda de entorno productivo y expuesto en OpenAPI; 198 commits de atraso, 5 conflictos de fusión y migraciones `052_`/`058_`/`059_` desalineadas | ABIERTO | 02/12/2026 19:27 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H40-API-03` | Difusión WebSocket global indiscriminada de `incidente:actualizado` mediante `(io as any).emit(...)` hacia clientes no suscritos al Centro de Mando | Tiempo Real / Seguridad | Socket.io / Integración | Alta | Servidor `src/server.ts` con Socket.io activo y dos clientes conectados (`sockMando` en sala `encargado`, `sockPublico` sin salas) | `POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar` con JWT de `Delegado de Cuadrilla` y escucha en `sockMando` y `sockPublico` | Emisión exclusiva de `incidente:actualizado` a `sala:encargados`, `encargado` y `mapa` sin duplicidad y sin recepción en `sockPublico` | `sockPublico` (sin salas) recibió 1 evento `incidente:actualizado` (`EN_ATENCION`) y `sockMando` recibió 2 copias duplicadas del mismo evento | ABIERTO | 02/12/2026 19:30 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H40-API-04` | Omisión de bloqueo pesimista y de validación de filas afectadas (`!cuadrillaActualizada`) al actualizar `cuadrilla` tras baja lógica concurrente | Concurrencia / Integridad ACID | Repositorio / BD | Media | Misión `ATENCION_CUADRILLA` `DESPACHADA` cuya cuadrilla es desactivada concurrentemente entre el `SELECT` y el `UPDATE` en `aceptarMisionPatrullaRepo` | Inspección de `src/modules/misiones/mision.repository.ts:2051, 2153-2183` y evaluación del retorno `cuadrillaActualizada` | Bloqueo `FOR UPDATE` sobre `cuadrilla` o lanzamiento de `ConflictError` (`409`) si `cuadrillaActualizada` es `undefined` | Si `UPDATE cuadrilla` afecta 0 filas, el repositorio ignora `undefined`, confirma `mision = EN_CURSO` y retorna `cuadrilla.estado = "EN_MISION"` | ABIERTO | 02/12/2026 19:30 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H40-API-01` | Aceptación exitosa de asignación de cuadrilla (`ATENCION_CUADRILLA`) en estado `DESPACHADA` por Delegado con JWT Bearer y coordenadas GPS (`200 OK`) | Funcional / Positiva | E2E / API REST | Crítica | Misión `ATENCION_CUADRILLA` en estado `DESPACHADA`, cuadrilla activa y Delegado autorizado (`00000000-0000-4000-8000-000000000006`) | `POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar` con `Authorization: Bearer <JWT_DELEGADO>` y `{"latitud":-39.819588,"longitud":-73.245209}` | HTTP 200 OK con `mision.estado: "EN_CURSO"`, `fechaInicio` ISO 8601, `cuadrilla.estado: "EN_MISION"`, `incidente.estado: "EN_ATENCION"` e hito `"Asignación Aceptada por Cuadrilla"` | HTTP 200 OK con todos los objetos y estados esperados más coordenadas `-39.819588, -73.245209` persistidas en `data.hito` | APROBADO | 02/12/2026 19:30 | - | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-02` | Aceptación exitosa de asignación de cuadrilla sin cuerpo JSON (body vacío o `{}`) registrando coordenadas GPS nulas (`200 OK`) | Funcional / Positiva | E2E / API REST | Alta | Misión `ATENCION_CUADRILLA` `DESPACHADA` con incidente en estado `REPORTADO` | `POST /api/misiones/e4010000-0000-4000-8000-000000000006/aceptar` con `Authorization: Bearer <JWT_DELEGADO>` sin body | HTTP 200 OK transicionando incidente de `REPORTADO` a `EN_ATENCION` y `hito.latitud: null`, `hito.longitud: null` | HTTP 200 OK retornando `incidente.estado: "EN_ATENCION"`, `latitud: null`, `longitud: null` en `data.hito` | APROBADO | 02/12/2026 19:31 | - | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-03` | Persistencia transaccional ACID en PostgreSQL: `mision=EN_CURSO`, `fecha_inicio`, `cuadrilla=EN_MISION`, `usuario.estado_operativo=en_mision`, `incidente=EN_ATENCION` e hito en `mision_hito` | Integridad / BD | Repositorio / PostgreSQL | Crítica | Ejecución exitosa de `POST /api/misiones/{id}/aceptar` sobre `MIS-QA40-001` | Consulta SQL directa sobre `mision`, `cuadrilla`, `incidente`, `usuario` y `mision_hito` tras la aceptación | Todas las tablas actualizadas atómicamente con glosa `'Asignación Aceptada por Cuadrilla'` y código `'MISION_ACEPTADA'` | Verificado en PostgreSQL: `m_estado="EN_CURSO"`, `fecha_inicio` fijada, `c_estado="EN_MISION"`, `i_estado="EN_ATENCION"`, `u_estado="en_mision"` e hito insertado | APROBADO | 02/12/2026 19:30 | - | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-04` | Emisión de eventos WebSocket `mision:actualizada` (`EN_CURSO`, `cuadrillaNombre`, `incidenteCodigo`, `prioridad`) y `cuadrilla:actualizada` (`EN_MISION`) | Tiempo Real / Socket.io | Servicio / Socket.io | Crítica | Cliente `sockMando` conectado a `http://localhost:3001` en salas `encargado` y `cuadrilla:{id}` | `POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar` y captura de eventos en `sockMando` + suite `socket-rooms.test.ts` | Recepción de `mision:actualizada` con `cuadrillaNombre`, `incidenteCodigo`, `prioridad` e hito, además de `cuadrilla:actualizada` (`EN_MISION`) | `sockMando` recibió `mision:actualizada` (`EN_CURSO`, `cuadrillaNombre: "Cuadrilla QA40 Test"`, `incidenteCodigo: "INC-QA40-001"`, `prioridad: "ALTA"`) y `cuadrilla:actualizada` (`EN_MISION`) | APROBADO | 02/12/2026 19:30 | - | feat(socket): enriquecer mision:actualizada con prioridad y patrullaNombre para toasts (HU-40) |
| `CP-H40-API-05` | Emisión de `incidente:actualizado` (`EN_ATENCION`) y reflejo inmediato del estado `EN_ATENCION` en consulta de detalle de incidente (`GET /api/incidentes/{id}`) | Tiempo Real / Flujo ICS | E2E / API REST | Crítica | Misión aceptada sobre incidente `INC-QA40-001` inicialmente en `VERIFICANDO` | Evento `incidente:actualizado` en `sockMando` y `GET /api/incidentes/e4000000-0000-4000-8000-000000000001` con JWT de `Encargado` | Evento con `nuevoEstado: "EN_ATENCION"` y `GET /api/incidentes/{id}` devolviendo `data.estado === "EN_ATENCION"` | Evento recibido con `nuevoEstado: "EN_ATENCION"` y `GET /api/incidentes/{id}` respondió `200 OK` con `estado: "EN_ATENCION"` | APROBADO | 02/12/2026 19:30 | - | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-06` | Trazabilidad cronológica del hito `'Asignación Aceptada por Cuadrilla'` en `GET /api/misiones/{id}` y filtrado de listado en `GET /api/misiones?cuadrillaId=...` | Funcional / Trazabilidad | API REST / Servicio | Alta | Misión aceptada por Delegado de Cuadrilla y JWT de `Encargado` / `Delegado` | `GET /api/misiones/e4000000-0000-4000-8000-000000000003` y `GET /api/misiones?cuadrillaId=e4010000-0000-4000-8000-000000000003` | `bitacoraTiempos` incluye `MISION_ACEPTADA` (`"Asignación Aceptada por Cuadrilla"`) con `registradoPor` y `GET /api/misiones` retorna la misión en estado `EN_CURSO` | HTTP 200 OK en ambos endpoints exponiendo cronológicamente `CUADRILLA_DESPACHADA` y `MISION_ACEPTADA` con datos del registrador | APROBADO | 02/12/2026 19:31 | - | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-07` | Control de concurrencia e idempotencia (`FOR UPDATE OF mision`): dos peticiones paralelas simultáneas (`Promise.all`) sobre la misma misión | Concurrencia / ACID | E2E / PostgreSQL | Crítica | Misión `ATENCION_CUADRILLA` en estado `DESPACHADA` | Dos llamadas paralelas `Promise.all` a `POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar` | Una petición finaliza con `200 OK` y la concurrente es rechazada con `409 Conflict` sin duplicar hitos en `mision_hito` | Petición R2 retornó `200 OK` y petición R1 retornó `409 Conflict` (`estado actual es 'EN_CURSO'`); 1 solo hito `MISION_ACEPTADA` insertado | APROBADO | 02/12/2026 19:30 | - | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-08` | Rechazo de petición sin credenciales de autenticación o con identificador de usuario inexistente (`401 Unauthorized`) | Seguridad / Autenticación | API REST | Crítica | Petición sin `Authorization` ni `x-user-id`, y petición con UUID de usuario inexistente en BD | `POST /api/misiones/f4140000-0000-4000-8000-000000000001/aceptar` sin cabeceras y con `x-user-id: 00000000-0000-4000-8000-000000000017` | HTTP 401 Unauthorized en ambos casos | HTTP 401 Unauthorized (`"Se requiere cabecera de autenticación Authorization: Bearer <token>."` y `"Usuario con ID ... no existe..."`) | APROBADO | 02/12/2026 19:28 | - | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-09` | Rechazo RBAC (`403 Forbidden`) para usuario `Call Center` sin permisos de terreno y para `Patrulla Verificadora` intentando aceptar misión de cuadrilla | Seguridad / RBAC | API REST | Crítica | Usuario `Call Center` (`c1111111-...`) y usuario `Patrulla Verificadora` (`d1000000-...-000000000001`) frente a misión `MIS-H41-QA-001` | `POST /api/misiones/f4140000-0000-4000-8000-000000000001/aceptar` con usuario Call Center y con usuario Patrulla Verificadora | HTTP 403 Forbidden en ambos intentos | HTTP 403 Forbidden (`Call Center` rechazado y `Patrulla Verificadora` rechazada con `"No cuenta con el permiso requerido: misiones:terreno:ejecutar"`) | APROBADO | 02/12/2026 19:29 | - | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-10` | Control de acceso horizontal (`403 Forbidden`) para delegado de otra cuadrilla y autorización de rol `Administrador` (`200 OK`) | Seguridad / Autorización | E2E / API REST | Crítica | Misión `MIS-H41-QA-001` asignada a `Cuadrilla H41 Beta`, invocada por delegado ajeno (`00000000-...-000000000005`); y misión `MIS-QA40E-02` invocada por `Administrador` | `POST /api/misiones/f4140000-.../aceptar` con `x-user-id: 00000000-...-000000000005` y `POST /api/misiones/e4010000-...-000000000007/aceptar` con JWT `Administrador` | HTTP 403 Forbidden para delegado ajeno y HTTP 200 OK para `Administrador` | Delegado ajeno recibió `403 Forbidden` (`"No está autorizado para aceptar una misión asignada a otra cuadrilla operativa."`) y `Administrador` recibió `200 OK` | APROBADO | 02/12/2026 19:31 | - | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-11` | Autorización de integrante activo registrado en `cuadrilla_personal` distinto del `usuario_delegado_id` | Seguridad / Autorización | Repositorio (Unit) | Alta | Misión `ATENCION_CUADRILLA` `DESPACHADA` con fila activa en `cuadrilla_personal` vinculada a `integranteId` | Ejecución de `mision-aceptar.repository.test.ts` caso integrante activo en `cuadrilla_personal` | Repositorio autoriza la transición a `EN_CURSO` y registra `registradoPorId = integranteId` | Prueba unitaria aprobada (`res.mision.estado === "EN_CURSO"` y `res.hito.registradoPorId === integranteId`) | APROBADO | 02/12/2026 19:31 | - | test(misiones): agregar pruebas unitarias e integrales de aceptacion por cuadrilla (HU-40) |
| `CP-H40-API-12` | Validación de entrada (`400 Bad Request`): parámetro `id` no UUID, JSON malformado, coordenadas GPS fuera de rango WGS84 y falta de paridad GPS | Validación / Contrato Zod | API REST | Media | Peticiones con ID no UUID, JSON inválido, `latitud: -95` y `latitud` sin `longitud` | `POST /api/misiones/id-invalido/aceptar`, body `"{bad-json"`, `'{"latitud":-95,"longitud":-73.24}'` y `'{"latitud":-39.819}'` | HTTP 400 Bad Request con mensajes descriptivos y detalle en `errors` | Todos los casos retornaron HTTP 400 Bad Request con los mensajes y campos esperados | APROBADO | 02/12/2026 19:31 | - | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-13` | Rechazo cuando el identificador UUID de la misión no existe en base de datos (`404 Not Found`) | Funcional / Negativa | API REST | Alta | UUID inexistente `99999999-9999-4999-8999-999999999999` | `POST /api/misiones/99999999-9999-4999-8999-999999999999/aceptar` con usuario autorizado | HTTP 404 Not Found (`"No se encontró ninguna misión con el identificador proporcionado."`) | HTTP 404 Not Found con el mensaje esperado | APROBADO | 02/12/2026 19:28 | - | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-14` | Rechazo de transición cuando la misión ya está `EN_CURSO` o cuando el incidente asociado se encuentra en estado terminal `RESUELTO` (`409 Conflict`) | Regla de Negocio ICS | API REST | Alta | Misión `MIS-EST-0002` en `EN_CURSO` y misión `MIS-QA40E-05` vinculada a incidente en estado `RESUELTO` | `POST /api/misiones/d1e10000-...-000000000002/aceptar` y `POST /api/misiones/e4010000-...-000000000010/aceptar` | HTTP 409 Conflict bloqueando ambas transiciones | HTTP 409 Conflict indicando `'EN_CURSO'` y `'RESUELTO'` respectivamente | APROBADO | 02/12/2026 19:31 | - | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-15` | Rechazo de invariantes ICS (`409 Conflict`) cuando la cuadrilla asignada está en `NO_DISPONIBLE` o desactivada (`activo = false` / `eliminado_en != null`) | Regla de Negocio ICS | API REST / Repositorio | Alta | Misiones `MIS-QA40E-03` (cuadrilla `NO_DISPONIBLE`) y `MIS-QA40E-04` (cuadrilla dada de baja) | `POST /api/misiones/e4010000-...-000000000008/aceptar` y `POST /api/misiones/e4010000-...-000000000009/aceptar` con JWT de Delegado | HTTP 409 Conflict rechazando la aceptación en ambos casos | HTTP 409 Conflict (`"se encuentra en estado 'NO_DISPONIBLE'"` y `"ha sido desactivada o dada de baja"`) | APROBADO | 02/12/2026 19:31 | - | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-16` | Aceptación exitosa de misión de cuadrilla sin incidente formal (`incidenteId: null`) y resiliencia ante fallo del emisor WebSocket | Robustez / Regla ICS | E2E / Servicio | Media | Misión `MIS-QA40E-02` con `incidente_id: null` y prueba unitaria con error lanzado en `notificarMisionActualizada` | `POST /api/misiones/e4010000-...-000000000007/aceptar` y `mision-aceptar.service.test.ts` | HTTP 200 OK con `data.incidente: null` y confirmación de transacción aun ante fallo de Redis/Socket | HTTP 200 OK con `incidente: null`; test de resiliencia en `mision-aceptar.service.test.ts` aprobado (`6/6`) | APROBADO | 02/12/2026 19:31 | - | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-17` | Actualización de especificación OpenAPI 3.0 (`AceptarMisionResponse`, `MisionHitoRegistrado`), `docs/api/misiones.md` y `docs/database/README.md` | Documentación / Contrato | OpenAPI / Docs | Alta | Esquemas Zod en `mision.schema.ts`, `src/lib/openapi/index.ts` y archivos en `docs/` | `GET /openapi.json`, `src/app/openapi.json/__tests__/route.test.ts` e inspección de `docs/api/misiones.md` y `docs/database/README.md` | Contrato OpenAPI expone `cuadrilla`, `cuadrillaId`, `EN_ATENCION` y `Asignación Aceptada por Cuadrilla`; documentación sincronizada | Verificado en `GET /openapi.json` (versión `0.12.0`), `docs/api/misiones.md` (sección 3.5 y eventos WS) y `docs/database/README.md` | APROBADO | 02/12/2026 19:28 | - | docs(api): actualizar openapi, misiones.md y diccionario de datos para HU-40 con H68 |
| `CP-H40-API-18` | Ejecución completa de suites Vitest, generación de tipos Next.js, chequeo TypeScript (`tsc --noEmit`) y ESLint | Automatización / Calidad Estática | Unit / Build / Lint | Alta | Dependencias instaladas en `sgrai-api` | `npm test`, `npm test -- src/modules/misiones src/app/api/misiones src/lib/socket src/app/openapi.json`, `npx next typegen && npx tsc --noEmit` y `npm run lint` | 100% de tests en verde, 0 errores TypeScript y 0 errores ESLint | `101/101` archivos (`1000/1000` tests) en `6.01s`; `27/27` archivos (`193/193` tests) en Misiones/Socket/OpenAPI; `tsc` 0 errores; `eslint` 0 errores (`1` warning ajeno) | APROBADO | 02/12/2026 19:31 | - | test(misiones): agregar pruebas unitarias e integrales de aceptacion por cuadrilla (HU-40) |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H40-API-01	Bypass de permiso RBAC misiones:terreno:verificar para usuario con misiones:terreno:ejecutar y evaluación tardía de permiso en cuadrilla sin unidad	Seguridad / RBAC	API / Repositorio	Crítica	Usuario Delegado de Cuadrilla (misiones:terreno:ejecutar, sin misiones:terreno:verificar) vinculado a patrulla con misión VERIFICACION DESPACHADA; misión ATENCION_CUADRILLA con cuadrilla_id NULL consultada por Patrulla Verificadora	POST /api/misiones/e4000000-0000-4000-8000-000000000006/aceptar con JWT de Delegado de Cuadrilla; y POST /api/misiones/e4000000-0000-4000-8000-000000000007/aceptar con JWT de Patrulla Verificadora	HTTP 403 Forbidden indicando ausencia de misiones:terreno:verificar y misiones:terreno:ejecutar respectivamente	HTTP 200 OK aceptando misión VERIFICACION sin permiso misiones:terreno:verificar; y HTTP 409 Conflict ("La misión indicada no tiene una cuadrilla operativa asignada.") antes del 403 RBAC	ABIERTO	02/12/2026 19:30	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H40-API-02	Exposición de fallback x-user-id en producción, desfase de 198 commits con develop, 5 conflictos de fusión y desalineación de migraciones Kysely	Seguridad / Integración	Auth / GitFlow / OpenAPI	Crítica	Rama feature/h40-cuadrilla-aceptar-asignacion comparada contra develop	Inspección de src/app/api/misiones/[id]/aceptar/route.ts:42-44, GET /openapi.json y ejecución de git merge-tree --write-tree develop HEAD	Restricción NODE_ENV !== "production" en x-user-id, 0 conflictos con develop, migraciones alineadas y contrato OpenAPI basado en BearerAuth	x-user-id aceptado sin guarda de entorno productivo y expuesto en OpenAPI; 198 commits de atraso, 5 conflictos de fusión y migraciones 052_/058_/059_ desalineadas	ABIERTO	02/12/2026 19:27	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H40-API-03	Difusión WebSocket global indiscriminada de incidente:actualizado mediante (io as any).emit(...) hacia clientes no suscritos al Centro de Mando	Tiempo Real / Seguridad	Socket.io / Integración	Alta	Servidor src/server.ts con Socket.io activo y dos clientes conectados (sockMando en sala encargado, sockPublico sin salas)	POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar con JWT de Delegado de Cuadrilla y escucha en sockMando y sockPublico	Emisión exclusiva de incidente:actualizado a sala:encargados, encargado y mapa sin duplicidad y sin recepción en sockPublico	sockPublico (sin salas) recibió 1 evento incidente:actualizado (EN_ATENCION) y sockMando recibió 2 copias duplicadas del mismo evento	ABIERTO	02/12/2026 19:30	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H40-API-04	Omisión de bloqueo pesimista y de validación de filas afectadas (!cuadrillaActualizada) al actualizar cuadrilla tras baja lógica concurrente	Concurrencia / Integridad ACID	Repositorio / BD	Media	Misión ATENCION_CUADRILLA DESPACHADA cuya cuadrilla es desactivada concurrentemente entre el SELECT y el UPDATE en aceptarMisionPatrullaRepo	Inspección de src/modules/misiones/mision.repository.ts:2051, 2153-2183 y evaluación del retorno cuadrillaActualizada	Bloqueo FOR UPDATE sobre cuadrilla o lanzamiento de ConflictError (409) si cuadrillaActualizada es undefined	Si UPDATE cuadrilla afecta 0 filas, el repositorio ignora undefined, confirma mision = EN_CURSO y retorna cuadrilla.estado = "EN_MISION"	ABIERTO	02/12/2026 19:30	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H40-API-01	Aceptación exitosa de asignación de cuadrilla (ATENCION_CUADRILLA) en estado DESPACHADA por Delegado con JWT Bearer y coordenadas GPS (200 OK)	Funcional / Positiva	E2E / API REST	Crítica	Misión ATENCION_CUADRILLA en estado DESPACHADA, cuadrilla activa y Delegado autorizado (00000000-0000-4000-8000-000000000006)	POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar con Authorization: Bearer <JWT_DELEGADO> y {"latitud":-39.819588,"longitud":-73.245209}	HTTP 200 OK con mision.estado: "EN_CURSO", fechaInicio ISO 8601, cuadrilla.estado: "EN_MISION", incidente.estado: "EN_ATENCION" e hito "Asignación Aceptada por Cuadrilla"	HTTP 200 OK con todos los objetos y estados esperados más coordenadas -39.819588, -73.245209 persistidas en data.hito	APROBADO	02/12/2026 19:30	-	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-02	Aceptación exitosa de asignación de cuadrilla sin cuerpo JSON (body vacío o {}) registrando coordenadas GPS nulas (200 OK)	Funcional / Positiva	E2E / API REST	Alta	Misión ATENCION_CUADRILLA DESPACHADA con incidente en estado REPORTADO	POST /api/misiones/e4010000-0000-4000-8000-000000000006/aceptar con Authorization: Bearer <JWT_DELEGADO> sin body	HTTP 200 OK transicionando incidente de REPORTADO a EN_ATENCION y hito.latitud: null, hito.longitud: null	HTTP 200 OK retornando incidente.estado: "EN_ATENCION", latitud: null, longitud: null en data.hito	APROBADO	02/12/2026 19:31	-	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-03	Persistencia transaccional ACID en PostgreSQL: mision=EN_CURSO, fecha_inicio, cuadrilla=EN_MISION, usuario.estado_operativo=en_mision, incidente=EN_ATENCION e hito en mision_hito	Integridad / BD	Repositorio / PostgreSQL	Crítica	Ejecución exitosa de POST /api/misiones/{id}/aceptar sobre MIS-QA40-001	Consulta SQL directa sobre mision, cuadrilla, incidente, usuario y mision_hito tras la aceptación	Todas las tablas actualizadas atómicamente con glosa 'Asignación Aceptada por Cuadrilla' y código 'MISION_ACEPTADA'	Verificado en PostgreSQL: m_estado="EN_CURSO", fecha_inicio fijada, c_estado="EN_MISION", i_estado="EN_ATENCION", u_estado="en_mision" e hito insertado	APROBADO	02/12/2026 19:30	-	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-04	Emisión de eventos WebSocket mision:actualizada (EN_CURSO, cuadrillaNombre, incidenteCodigo, prioridad) y cuadrilla:actualizada (EN_MISION)	Tiempo Real / Socket.io	Servicio / Socket.io	Crítica	Cliente sockMando conectado a http://localhost:3001 en salas encargado y cuadrilla:{id}	POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar y captura de eventos en sockMando + suite socket-rooms.test.ts	Recepción de mision:actualizada con cuadrillaNombre, incidenteCodigo, prioridad e hito, además de cuadrilla:actualizada (EN_MISION)	sockMando recibió mision:actualizada (EN_CURSO, cuadrillaNombre: "Cuadrilla QA40 Test", incidenteCodigo: "INC-QA40-001", prioridad: "ALTA") y cuadrilla:actualizada (EN_MISION)	APROBADO	02/12/2026 19:30	-	feat(socket): enriquecer mision:actualizada con prioridad y patrullaNombre para toasts (HU-40)
CP-H40-API-05	Emisión de incidente:actualizado (EN_ATENCION) y reflejo inmediato del estado EN_ATENCION en consulta de detalle de incidente (GET /api/incidentes/{id})	Tiempo Real / Flujo ICS	E2E / API REST	Crítica	Misión aceptada sobre incidente INC-QA40-001 inicialmente en VERIFICANDO	Evento incidente:actualizado en sockMando y GET /api/incidentes/e4000000-0000-4000-8000-000000000001 con JWT de Encargado	Evento con nuevoEstado: "EN_ATENCION" y GET /api/incidentes/{id} devolviendo data.estado === "EN_ATENCION"	Evento recibido con nuevoEstado: "EN_ATENCION" y GET /api/incidentes/{id} respondió 200 OK con estado: "EN_ATENCION"	APROBADO	02/12/2026 19:30	-	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-06	Trazabilidad cronológica del hito 'Asignación Aceptada por Cuadrilla' en GET /api/misiones/{id} y filtrado de listado en GET /api/misiones?cuadrillaId=...	Funcional / Trazabilidad	API REST / Servicio	Alta	Misión aceptada por Delegado de Cuadrilla y JWT de Encargado / Delegado	GET /api/misiones/e4000000-0000-4000-8000-000000000003 y GET /api/misiones?cuadrillaId=e4010000-0000-4000-8000-000000000003	bitacoraTiempos incluye MISION_ACEPTADA ("Asignación Aceptada por Cuadrilla") con registradoPor y GET /api/misiones retorna la misión en estado EN_CURSO	HTTP 200 OK en ambos endpoints exponiendo cronológicamente CUADRILLA_DESPACHADA y MISION_ACEPTADA con datos del registrador	APROBADO	02/12/2026 19:31	-	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-07	Control de concurrencia e idempotencia (FOR UPDATE OF mision): dos peticiones paralelas simultáneas (Promise.all) sobre la misma misión	Concurrencia / ACID	E2E / PostgreSQL	Crítica	Misión ATENCION_CUADRILLA en estado DESPACHADA	Dos llamadas paralelas Promise.all a POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar	Una petición finaliza con 200 OK y la concurrente es rechazada con 409 Conflict sin duplicar hitos en mision_hito	Petición R2 retornó 200 OK y petición R1 retornó 409 Conflict (estado actual es 'EN_CURSO'); 1 solo hito MISION_ACEPTADA insertado	APROBADO	02/12/2026 19:30	-	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-08	Rechazo de petición sin credenciales de autenticación o con identificador de usuario inexistente (401 Unauthorized)	Seguridad / Autenticación	API REST	Crítica	Petición sin Authorization ni x-user-id, y petición con UUID de usuario inexistente en BD	POST /api/misiones/f4140000-0000-4000-8000-000000000001/aceptar sin cabeceras y con x-user-id: 00000000-0000-4000-8000-000000000017	HTTP 401 Unauthorized en ambos casos	HTTP 401 Unauthorized ("Se requiere cabecera de autenticación Authorization: Bearer <token>." y "Usuario con ID ... no existe...")	APROBADO	02/12/2026 19:28	-	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-09	Rechazo RBAC (403 Forbidden) para usuario Call Center sin permisos de terreno y para Patrulla Verificadora intentando aceptar misión de cuadrilla	Seguridad / RBAC	API REST	Crítica	Usuario Call Center (c1111111-...) y usuario Patrulla Verificadora (d1000000-...-000000000001) frente a misión MIS-H41-QA-001	POST /api/misiones/f4140000-0000-4000-8000-000000000001/aceptar con usuario Call Center y con usuario Patrulla Verificadora	HTTP 403 Forbidden en ambos intentos	HTTP 403 Forbidden (Call Center rechazado y Patrulla Verificadora rechazada con "No cuenta con el permiso requerido: misiones:terreno:ejecutar")	APROBADO	02/12/2026 19:29	-	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-10	Control de acceso horizontal (403 Forbidden) para delegado de otra cuadrilla y autorización de rol Administrador (200 OK)	Seguridad / Autorización	E2E / API REST	Crítica	Misión MIS-H41-QA-001 asignada a Cuadrilla H41 Beta, invocada por delegado ajeno (00000000-...-000000000005); y misión MIS-QA40E-02 invocada por Administrador	POST /api/misiones/f4140000-.../aceptar con x-user-id: 00000000-...-000000000005 y POST /api/misiones/e4010000-...-000000000007/aceptar con JWT Administrador	HTTP 403 Forbidden para delegado ajeno y HTTP 200 OK para Administrador	Delegado ajeno recibió 403 Forbidden ("No está autorizado para aceptar una misión asignada a otra cuadrilla operativa.") y Administrador recibió 200 OK	APROBADO	02/12/2026 19:31	-	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-11	Autorización de integrante activo registrado en cuadrilla_personal distinto del usuario_delegado_id	Seguridad / Autorización	Repositorio (Unit)	Alta	Misión ATENCION_CUADRILLA DESPACHADA con fila activa en cuadrilla_personal vinculada a integranteId	Ejecución de mision-aceptar.repository.test.ts caso integrante activo en cuadrilla_personal	Repositorio autoriza la transición a EN_CURSO y registra registradoPorId = integranteId	Prueba unitaria aprobada (res.mision.estado === "EN_CURSO" y res.hito.registradoPorId === integranteId)	APROBADO	02/12/2026 19:31	-	test(misiones): agregar pruebas unitarias e integrales de aceptacion por cuadrilla (HU-40)
CP-H40-API-12	Validación de entrada (400 Bad Request): parámetro id no UUID, JSON malformado, coordenadas GPS fuera de rango WGS84 y falta de paridad GPS	Validación / Contrato Zod	API REST	Media	Peticiones con ID no UUID, JSON inválido, latitud: -95 y latitud sin longitud	POST /api/misiones/id-invalido/aceptar, body "{bad-json", '{"latitud":-95,"longitud":-73.24}' y '{"latitud":-39.819}'	HTTP 400 Bad Request con mensajes descriptivos y detalle en errors	Todos los casos retornaron HTTP 400 Bad Request con los mensajes y campos esperados	APROBADO	02/12/2026 19:31	-	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-13	Rechazo cuando el identificador UUID de la misión no existe en base de datos (404 Not Found)	Funcional / Negativa	API REST	Alta	UUID inexistente 99999999-9999-4999-8999-999999999999	POST /api/misiones/99999999-9999-4999-8999-999999999999/aceptar con usuario autorizado	HTTP 404 Not Found ("No se encontró ninguna misión con el identificador proporcionado.")	HTTP 404 Not Found con el mensaje esperado	APROBADO	02/12/2026 19:28	-	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-14	Rechazo de transición cuando la misión ya está EN_CURSO o cuando el incidente asociado se encuentra en estado terminal RESUELTO (409 Conflict)	Regla de Negocio ICS	API REST	Alta	Misión MIS-EST-0002 en EN_CURSO y misión MIS-QA40E-05 vinculada a incidente en estado RESUELTO	POST /api/misiones/d1e10000-...-000000000002/aceptar y POST /api/misiones/e4010000-...-000000000010/aceptar	HTTP 409 Conflict bloqueando ambas transiciones	HTTP 409 Conflict indicando 'EN_CURSO' y 'RESUELTO' respectivamente	APROBADO	02/12/2026 19:31	-	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-15	Rechazo de invariantes ICS (409 Conflict) cuando la cuadrilla asignada está en NO_DISPONIBLE o desactivada (activo = false / eliminado_en != null)	Regla de Negocio ICS	API REST / Repositorio	Alta	Misiones MIS-QA40E-03 (cuadrilla NO_DISPONIBLE) y MIS-QA40E-04 (cuadrilla dada de baja)	POST /api/misiones/e4010000-...-000000000008/aceptar y POST /api/misiones/e4010000-...-000000000009/aceptar con JWT de Delegado	HTTP 409 Conflict rechazando la aceptación en ambos casos	HTTP 409 Conflict ("se encuentra en estado 'NO_DISPONIBLE'" y "ha sido desactivada o dada de baja")	APROBADO	02/12/2026 19:31	-	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-16	Aceptación exitosa de misión de cuadrilla sin incidente formal (incidenteId: null) y resiliencia ante fallo del emisor WebSocket	Robustez / Regla ICS	E2E / Servicio	Media	Misión MIS-QA40E-02 con incidente_id: null y prueba unitaria con error lanzado en notificarMisionActualizada	POST /api/misiones/e4010000-...-000000000007/aceptar y mision-aceptar.service.test.ts	HTTP 200 OK con data.incidente: null y confirmación de transacción aun ante fallo de Redis/Socket	HTTP 200 OK con incidente: null; test de resiliencia en mision-aceptar.service.test.ts aprobado (6/6)	APROBADO	02/12/2026 19:31	-	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-17	Actualización de especificación OpenAPI 3.0 (AceptarMisionResponse, MisionHitoRegistrado), docs/api/misiones.md y docs/database/README.md	Documentación / Contrato	OpenAPI / Docs	Alta	Esquemas Zod en mision.schema.ts, src/lib/openapi/index.ts y archivos en docs/	GET /openapi.json, src/app/openapi.json/__tests__/route.test.ts e inspección de docs/api/misiones.md y docs/database/README.md	Contrato OpenAPI expone cuadrilla, cuadrillaId, EN_ATENCION y Asignación Aceptada por Cuadrilla; documentación sincronizada	Verificado en GET /openapi.json (versión 0.12.0), docs/api/misiones.md (sección 3.5 y eventos WS) y docs/database/README.md	APROBADO	02/12/2026 19:28	-	docs(api): actualizar openapi, misiones.md y diccionario de datos para HU-40 con H68
CP-H40-API-18	Ejecución completa de suites Vitest, generación de tipos Next.js, chequeo TypeScript (tsc --noEmit) y ESLint	Automatización / Calidad Estática	Unit / Build / Lint	Alta	Dependencias instaladas en sgrai-api	npm test, npm test -- src/modules/misiones src/app/api/misiones src/lib/socket src/app/openapi.json, npx next typegen && npx tsc --noEmit y npm run lint	100% de tests en verde, 0 errores TypeScript y 0 errores ESLint	101/101 archivos (1000/1000 tests) en 6.01s; 27/27 archivos (193/193 tests) en Misiones/Socket/OpenAPI; tsc 0 errores; eslint 0 errores (1 warning ajeno)	APROBADO	02/12/2026 19:31	-	test(misiones): agregar pruebas unitarias e integrales de aceptacion por cuadrilla (HU-40)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencia Técnica Replicable

### 5.1 Pruebas Automatizadas (Vitest), Chequeo de Tipos, ESLint e Integración GitFlow

```bash
# 1. Suite focalizada de aceptación de misión, Socket.io y OpenAPI (HU-40 / HU-36)
npm test -- src/app/api/misiones/[id]/aceptar/__tests__/route.test.ts \
  src/modules/misiones/__tests__/mision-aceptar.service.test.ts \
  src/modules/misiones/__tests__/mision-aceptar.repository.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts \
  src/app/openapi.json/__tests__/route.test.ts

# Resultado observado:
#  ✓ src/lib/socket/__tests__/socket-rooms.test.ts (4 tests) 23ms
#  ✓ src/modules/misiones/__tests__/mision-aceptar.repository.test.ts (13 tests) 46ms
#  ✓ src/modules/misiones/__tests__/mision-aceptar.service.test.ts (6 tests) 21ms
#  ✓ src/app/api/misiones/[id]/aceptar/__tests__/route.test.ts (10 tests) 55ms
#  ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 188ms
#  Test Files  5 passed (5)
#       Tests  34 passed (34)
#    Duration  2.59s

# 2. Pruebas filtradas por nombre para flujo de Cuadrilla (HU-40)
npm test -- -t "Cuadrilla|cuadrilla"

# 3. Suite transversal de Misiones, Socket.io y OpenAPI
npm test -- src/modules/misiones src/app/api/misiones src/lib/socket src/app/openapi.json
# Resultado observado: Test Files 27 passed (27) | Tests 193 passed (193) | Duration 2.36s

# 4. Suite global del repositorio
npm test
# Resultado observado: Test Files 101 passed (101) | Tests 1000 passed (1000) | Duration 6.01s

# 5. Chequeo de tipos y análisis estático ESLint
rm -rf .next/types && npx next typegen && npx tsc --noEmit
# Resultado observado: exit code 0 (0 errores)
npm run lint
# Resultado observado: exit code 0 (✖ 1 problem: 0 errors, 1 warning preexistente fuera de HU-40)

# 6. Auditoría de integración y conflictos contra develop
git rev-list --count HEAD..develop
# Resultado observado: 198
git merge-tree --write-tree develop HEAD
# Resultado observado:
#   CONFLICTO (contenido): Conflicto de fusión en docs/api/misiones.md
#   CONFLICTO (contenido): Conflicto de fusión en src/app/api/misiones/[id]/aceptar/route.ts
#   CONFLICTO (contenido): Conflicto de fusión en src/lib/socket/__tests__/socket-rooms.test.ts
#   CONFLICTO (contenido): Conflicto de fusión en src/lib/socket/types.ts
#   CONFLICTO (contenido): Conflicto de fusión en src/modules/incidentes/__tests__/incidente-kanban.service.test.ts
```

---

### 5.2 Pruebas Replicables de Contrato HTTP mediante cURL (`http://localhost:3001`)

#### Caso 1: Rechazo por Falta de Autenticación (`401 Unauthorized` — `CP-H40-API-08`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/f4140000-0000-4000-8000-000000000001/aceptar"
```

**Respuesta HTTP/JSON:**
```http
HTTP/1.1 401 Unauthorized
content-type: application/json

{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```

#### Caso 2: Rechazo RBAC para Patrulla Verificadora sobre Misión de Cuadrilla (`403 Forbidden` — `CP-H40-API-09`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/f4140000-0000-4000-8000-000000000001/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_PATRULLA_VERIFICADORA>"
```

**Respuesta HTTP/JSON:**
```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"No cuenta con el permiso requerido: misiones:terreno:ejecutar"}
```

#### Caso 3: Rechazo Horizontal para Delegado de Otra Cuadrilla (`403 Forbidden` — `CP-H40-API-10`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/f4140000-0000-4000-8000-000000000001/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_AJENO>"
```

**Respuesta HTTP/JSON:**
```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"No está autorizado para aceptar una misión asignada a otra cuadrilla operativa."}
```

#### Caso 4: Reproducción de Bypass RBAC `misiones:terreno:verificar` desde `Delegado de Cuadrilla` (`BUG-H40-API-01`)
```bash
# Caso A: Delegado de Cuadrilla sobre misión VERIFICACION de patrulla ajena (no valida permiso misiones:terreno:verificar)
curl -s -i -X POST "http://localhost:3001/api/misiones/74200000-0000-4000-8000-000000000002/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>"
```

**Respuesta HTTP/JSON (Actual Defectuosa):**
```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"No está autorizado para aceptar una misión asignada a otra patrulla verificadora."}
```

```bash
# Caso B: Delegado de Cuadrilla (sin misiones:terreno:verificar) con vínculo en la patrulla logra HTTP 200 OK
curl -s -i -X POST "http://localhost:3001/api/misiones/e4000000-0000-4000-8000-000000000006/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>"
```

**Respuesta HTTP/JSON (Actual Defectuosa — Bypass RBAC):**
```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Misión aceptada exitosamente. La patrulla se encuentra en trayecto para iniciar la evaluación.","data":{"mision":{"id":"e4000000-0000-4000-8000-000000000006","codigo":"MIS-QA40-002","tipoMision":"VERIFICACION","estado":"EN_CURSO",...}}}
```

#### Caso 5: Validaciones de Entrada (`400 Bad Request` — `CP-H40-API-12`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/id-invalido/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>"

curl -s -i -X POST "http://localhost:3001/api/misiones/f4140000-0000-4000-8000-000000000001/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-95,"longitud":-73.24}'

curl -s -i -X POST "http://localhost:3001/api/misiones/f4140000-0000-4000-8000-000000000001/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-39.819}'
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

{"message":"Datos de entrada inválidos.","errors":[{"campo":"latitud","mensaje":"La latitud no puede ser menor a -90."}]}
```
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Datos de entrada inválidos.","errors":[{"campo":"longitud","mensaje":"Debe proporcionar tanto latitud como longitud si incluye coordenadas GPS."}]}
```

#### Caso 6: Misión Inexistente (`404 Not Found`) y Conflictos de Estado (`409 Conflict` — `CP-H40-API-13/14/15`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/99999999-9999-4999-8999-999999999999/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>"

curl -s -i -X POST "http://localhost:3001/api/misiones/d1e10000-0000-4000-8000-000000000002/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>"
```

**Respuestas HTTP/JSON:**
```http
HTTP/1.1 404 Not Found
content-type: application/json

{"message":"No se encontró ninguna misión con el identificador proporcionado."}
```
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"La misión no puede ser aceptada porque su estado actual es 'EN_CURSO'. Solo se pueden aceptar misiones en estado 'DESPACHADA'."}
```

#### Caso 7: Aceptación Exitosa de Cuadrilla (`200 OK`), Concurrencia (`409`), Bitácora y Difusión WebSocket (`CP-H40-API-01/03/04/05/06/07`, `BUG-H40-API-03`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/e4000000-0000-4000-8000-000000000003/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-39.819588,"longitud":-73.245209}'
```

**Respuesta HTTP/JSON (`POST /aceptar` — Petición Ganadora):**
```http
HTTP/1.1 200 OK
content-type: application/json

{
  "message": "Asignación de misión aceptada exitosamente. La cuadrilla inicia el desplazamiento y asume la atención del incidente.",
  "data": {
    "mision": {
      "id": "e4000000-0000-4000-8000-000000000003",
      "codigo": "MIS-QA40-001",
      "titulo": "Atención QA40 Cuadrilla",
      "descripcion": "Despeje QA40",
      "tipoMision": "ATENCION_CUADRILLA",
      "estado": "EN_CURSO",
      "prioridad": "ALTA",
      "incidenteId": "e4000000-0000-4000-8000-000000000001",
      "patrullaId": null,
      "cuadrillaId": "e4000000-0000-4000-8000-000000000002",
      "fechaInicio": "2026-12-02T22:30:41.343Z",
      "actualizadoEn": "2026-12-02T22:30:41.343Z"
    },
    "cuadrilla": {
      "id": "e4000000-0000-4000-8000-000000000002",
      "nombre": "Cuadrilla QA40 Test",
      "estado": "EN_MISION",
      "delegacionId": null
    },
    "patrulla": null,
    "incidente": {
      "id": "e4000000-0000-4000-8000-000000000001",
      "codigo": "INC-QA40-001",
      "estado": "EN_ATENCION",
      "prioridad": "ALTA"
    },
    "hito": {
      "id": "cd37bb3b-8d7e-473c-9f55-f08d1b337ac0",
      "misionId": "e4000000-0000-4000-8000-000000000003",
      "hito": "MISION_ACEPTADA",
      "descripcion": "Asignación Aceptada por Cuadrilla",
      "registradoPorId": "00000000-0000-4000-8000-000000000006",
      "latitud": -39.819588,
      "longitud": -73.245209,
      "creadoEn": "2026-12-02T22:30:41.343Z"
    }
  }
}
```

**Consulta de Bitácora en Centro de Mando (`GET /api/misiones/e4000000-0000-4000-8000-000000000003`):**
```bash
curl -s -i -X GET "http://localhost:3001/api/misiones/e4000000-0000-4000-8000-000000000003" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>"
```

```json
{
  "bitacoraTiempos": [
    {
      "id": "b1eee046-d111-457e-b60e-e61fcd875761",
      "hito": "CUADRILLA_DESPACHADA",
      "fecha": "2026-12-02",
      "hora": "22:30:41",
      "timestamp": "2026-12-02T22:30:41.078Z",
      "descripcion": "Cuadrilla despachada a terreno",
      "registradoPor": {
        "id": "00000000-0000-4000-8000-000000000003",
        "nombre": "Encargado de Operaciones",
        "email": "encargado@valdivia.cl"
      },
      "metadatos": null
    },
    {
      "id": "cd37bb3b-8d7e-473c-9f55-f08d1b337ac0",
      "hito": "MISION_ACEPTADA",
      "fecha": "2026-12-02",
      "hora": "22:30:41",
      "timestamp": "2026-12-02T22:30:41.343Z",
      "descripcion": "Asignación Aceptada por Cuadrilla",
      "registradoPor": {
        "id": "00000000-0000-4000-8000-000000000006",
        "nombre": "Andrés Morales Ríos",
        "email": "andres.morales@valdivia.cl"
      },
      "metadatos": null
    }
  ]
}
```

**Eventos Socket.io Observados en Vivo (`sockMando` vs. `sockPublico`):**
```text
sockMando (salas: encargado, cuadrilla:e4000000-0000-4000-8000-000000000002):
  1) mision:actualizada    -> estado: "EN_CURSO", cuadrillaNombre: "Cuadrilla QA40 Test", incidenteCodigo: "INC-QA40-001", prioridad: "ALTA" (sala encargado)
  2) mision:actualizada    -> mismo payload (sala cuadrilla:e4000000-0000-4000-8000-000000000002)
  3) incidente:actualizado -> datos.nuevoEstado: "EN_ATENCION", datos.codigo: "INC-QA40-001" (sala encargado)
  4) incidente:actualizado -> duplicado por broadcast global (BUG-H40-API-03)
  5) cuadrilla:actualizada -> id: "e4000000-...", estado: "EN_MISION" (sala encargado)

sockPublico (sin suscripción a salas):
  1) incidente:actualizado -> fuga global emitida por (io as any).emit(...) (BUG-H40-API-03)
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos de Prueba Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** La aplicación móvil de cuadrilla (`sgrai-pwa`) debe mostrar la pantalla de solicitud de misión con el detalle del incidente a atender. | `CP-H40-API-06` *(UI en `sgrai-pwa`)* | ⚪ **N/A EN API (SOPORTE OK)** | La vista pertenece a `sgrai-pwa`; el backend expone el listado y detalle mediante `GET /api/misiones` y `GET /api/misiones/{id}` con `misiones:leer` / `misiones:terreno:ejecutar`. |
| **CA-2:** Debe proveer un botón principal y accesible 'Aceptar Asignación'. | *(Alcance Frontend `sgrai-pwa`)* | ⚪ **N/A EN API** | Responsabilidad exclusiva de interfaz de usuario en `sgrai-pwa`. |
| **CA-3:** Al presionar 'Aceptar Asignación', la PWA debe llamar al endpoint `POST /api/misiones/{id}/aceptar`. | `CP-H40-API-01`, `CP-H40-API-02`, `CP-H40-API-12` a `17` | 🟢 **CUMPLIDO** | Endpoint `POST /api/misiones/{id}/aceptar` extendido para `ATENCION_CUADRILLA` y documentado en OpenAPI 3.0 y `docs/api/misiones.md`. |
| **CA-4:** La API debe ejecutar una transacción atómica: (1) Actualizar `mision.estado` de `DESPACHADA` a `EN_CURSO` fijando `fecha_inicio = CURRENT_TIMESTAMP`, (2) Actualizar `cuadrilla.estado = 'EN_MISION'`, (3) Actualizar `incidente.estado = 'EN_ATENCION'`, y (4) Registrar el hito 'Asignación Aceptada por Cuadrilla' en `mision_hito`. | `CP-H40-API-03`, `CP-H40-API-06`, `CP-H40-API-07`, `CP-H40-API-15`, `BUG-H40-API-04` | 🟡 **PARCIAL (CON DEFECTO)** | Flujo nominal y bloqueo `FOR UPDATE OF mision` verificados en PostgreSQL 16, pero falta validar `!cuadrillaActualizada` ante desactivación concurrente (`BUG-H40-API-04`). |
| **CA-5:** El sistema debe emitir la notificación WebSocket `incidente:actualizado` y `mision:actualizada` al Centro de Mando. | `CP-H40-API-04`, `CP-H40-API-05`, `CP-H40-API-16`, `BUG-H40-API-03` | 🔴 **CON DEFECTO** | `mision:actualizada` e `incidente:actualizado` llegan al Centro de Mando, pero `notificarIncidenteActualizado` difunde globalmente `(io as any).emit(...)` a clientes fuera del Centro de Mando (`BUG-H40-API-03`). |
| **CA-6:** La PWA debe cambiar a la pantalla de misión activa en terreno habilitando el registro de llegada y reportes. | `CP-H40-API-01`, `CP-H40-API-02` *(UI en `sgrai-pwa`)* | ⚪ **N/A EN API (SOPORTE OK)** | El backend entrega `data.mision.estado = "EN_CURSO"`, `fechaInicio` y `data.incidente.estado = "EN_ATENCION"` para habilitar la transición en `sgrai-pwa`. |
| **CA-7:** El endpoint debe requerir el permiso RBAC `misiones:terreno:ejecutar`. | `CP-H40-API-08`, `CP-H40-API-09`, `CP-H40-API-10`, `CP-H40-API-11`, `BUG-H40-API-01`, `BUG-H40-API-02` | 🔴 **CON DEFECTO** | Exige `misiones:terreno:ejecutar` para cuadrillas, pero omite `puedeVerificarPatrulla: false` cuando el usuario tiene `misiones:terreno:ejecutar` (`BUG-H40-API-01`), permite `x-user-id` sin restringir `NODE_ENV !== "production"` y presenta conflictos con `develop` (`BUG-H40-API-02`). |


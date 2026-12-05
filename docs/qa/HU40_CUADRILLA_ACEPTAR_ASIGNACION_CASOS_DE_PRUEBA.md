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
> * `docs(qa): actualizar casos de prueba`  
> * `chore(git): integrar origin/develop y resolver conflictos`  
> * `fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id`  
> * `test(misiones,openapi): agregar pruebas de regresion RBAC, concurrencia cuadrilla y spec OpenAPI`  
>  
> **Fecha de Auditoría Inicial:** 02/12/2026 19:32  
> **Fecha de Re-Test:** 05/12/2026 20:30  
> **Estado de Certificación:** 🟢 **CERTIFICADO / APROBADO (Re-Test Exitoso — 4/4 Defectos Subsanados, 0 Defectos Abiertos)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica

En la auditoría inicial efectuada el `02/12/2026` sobre la rama `feature/h40-cuadrilla-aceptar-asignacion`, la verificación técnica identificó **4 defectos reales** (`BUG-H40-API-01` a `BUG-H40-API-04`: 2 de severidad Crítica, 1 de severidad Alta y 1 de severidad Media) que impedían certificar la integración hacia `develop`.

Tras la aplicación de los commits de corrección y pruebas de regresión por parte del desarrollador asignado (`chore(git): integrar origin/develop y resolver conflictos`, `fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id` y `test(misiones,openapi): agregar pruebas de regresion RBAC, concurrencia cuadrilla y spec OpenAPI`), se ejecutó el ciclo completo de **Re-Test** el `05/12/2026` comprendiendo: revisión de código fuente, sincronización GitFlow (`0` commits de atraso y `0` conflictos contra `develop` y `origin/develop`), migraciones PostgreSQL (`npm run db:migrate`), generación de tipos Next.js + `tsc --noEmit`, ESLint, suite completa Vitest (`npm test`), validación del contrato vivo `GET /openapi.json` (`v0.13.0`), pruebas HTTP en vivo (`localhost:3001`), simulación de carrera concurrente en PostgreSQL 16 y escucha en tiempo real mediante clientes Socket.io autenticados y no autenticados.

Todas las brechas detectadas fueron corregidas satisfactoriamente:

1. **Endurecimiento RBAC integral (`BUG-H40-API-01` — Corregido):** `src/app/api/misiones/[id]/aceptar/route.ts` (líneas `47-82` y `135-141`) evalúa ambos permisos (`PERMISO_EJECUTAR_MISION_TERRENO` y `PERMISO_VERIFICAR_MISION_TERRENO`) enviando explícitamente `{ puedeEjecutarCuadrilla, puedeVerificarPatrulla }` a `aceptarMisionService`. En `src/modules/misiones/mision.repository.ts` (líneas `2148-2156` y `2369-2371`), el control RBAC se ejecuta antes de comprobar `cuadrilla_id` o `patrulla_id`, retornando `HTTP 403 Forbidden` en todos los escenarios cruzados.
2. **Sincronización con `develop`, guarda de producción `x-user-id` y contrato OpenAPI (`BUG-H40-API-02` — Corregido):** La rama queda al día (`0` commits atrás de `develop` y `origin/develop`, `0` conflictos), `src/app/api/misiones/[id]/aceptar/route.ts` (líneas `43-44`) restringe `x-user-id` a `process.env.NODE_ENV !== "production"`, `npm run db:migrate` ejecuta limpio tras reconciliar migraciones y `GET /openapi.json` (`v0.13.0`) expone únicamente los parámetros `id` (path) y `authorization` (header).
3. **Aislamiento estricto por salas WebSocket (`BUG-H40-API-03` — Corregido):** `src/lib/socket/index.ts` (líneas `198-252`) delega `notificarIncidenteActualizado` en `emitirEventoASalas(["sala:encargados", "encargado", "mapa"], "incidente:actualizado", payload)` sin difusión global no segmentada. En pruebas en vivo, el cliente autorizado en sala `encargado` recibió exactamente `3` eventos únicos (`mision:actualizada`, `incidente:actualizado` y `cuadrilla:actualizada`) mientras el cliente no unido recibió `0` eventos.
4. **Control transaccional ante desactivación o cambio concurrente de cuadrilla (`BUG-H40-API-04` — Corregido):** En `src/modules/misiones/mision.repository.ts` (líneas `2235-2259`), la actualización `UPDATE cuadrilla` añade `.where("estado", "!=", "NO_DISPONIBLE")` y valida `!cuadrillaActualizada` lanzando `ConflictError("La cuadrilla operativa asignada fue desactivada o modificada concurrentemente.")`. La prueba en vivo de carrera concurrente retornó `HTTP 409 Conflict` y revirtió limpiamente `mision` a `DESPACHADA` con `fecha_inicio = null`.

| Métrica de Calidad | Auditoría Inicial (02/12/2026) | Re-Test Final (05/12/2026) | Observaciones Técnicas |
|---|:---:|:---:|---|
| **Total de Casos de Prueba en Matriz** | **22** | **22** | 4 Defectos (`BUG-H40-API-01` a `04`) + 18 Casos de Verificación (`CP-H40-API-01` a `18`) |
| **Casos Aprobados / Corregidos** | **18** | **22** | `4/4` defectos en estado `CORREGIDO` y `18/18` casos en estado `APROBADO` |
| **Defectos Abiertos (Failed / Open)** | **4** | **0** | 0 Críticos, 0 Altos, 0 Medios, 0 Bajos |
| **Casos Bloqueados (Blocked)** | **0** | **0** | PostgreSQL 16 + PostGIS, Redis 7 y servidor Next.js + Socket.io (`localhost:3001`) operativos |
| **Tasa de Aprobación (% Pass)** | **81.8%** | **100.0%** | Rama certificada y habilitada para merge hacia `develop` |
| **Suite Directa HU-40 + Socket + OpenAPI (Vitest)** | **34/34 tests pass** | **41/41 tests pass** | 5 archivos (`aceptar/route.test.ts` 11, `mision-aceptar.service.test.ts` 6, `mision-aceptar.repository.test.ts` 17, `socket-rooms.test.ts` 6, `openapi.json/route.test.ts` 1) |
| **Suite Misiones + Socket + OpenAPI (Vitest)** | **193/193 tests pass** | **253/253 tests pass** | 29 archivos ejecutados en `3.15s` |
| **Suite Filtrada `-t "Cuadrilla\|cuadrilla"`** | *Ejecución nominal* | **197/197 tests pass** | 30 archivos ejecutados (`106` archivos / `1215` tests omitidos por filtro) en `7.83s` |
| **Suite Global del Repositorio (`npm test`)** | **1000/1000 tests pass** | **1412/1412 tests pass** | 136 archivos ejecutados en `9.89s`, 0 fallos, 0 omitidos |
| **Chequeo de Tipos y ESLint (`tsc` / `lint`)** | **0 errores** | **0 errores / 0 warnings** | `npx next typegen && npx tsc --noEmit` y `npm run lint` con código de salida `0` |
| **Integración GitFlow (`develop` / `origin/develop`)** | 🔴 **5 conflictos** | 🟢 **0 conflictos** | `0` commits atrás de `develop` y `origin/develop`; `npm run db:migrate` completado sin errores |

---

## 2. Registro Técnico de Defectos

### `BUG-H40-API-01`: Bypass de Permiso RBAC `misiones:terreno:verificar` para Usuarios con `misiones:terreno:ejecutar` y Evaluación Tardía de Permisos en `aceptarMisionPatrullaRepo`
* **Severidad:** **CRÍTICA** (Brecha de Control de Acceso Basado en Roles — RBAC y Exposición de Estado Interno).
* **Estado Actual (05/12/2026 20:30):** 🟢 **`CORREGIDO`** (Verificado en Re-Test).
* **Archivos Afectados:**
  * `src/app/api/misiones/[id]/aceptar/route.ts` (Líneas `47-82` y `135-141`)
  * `src/modules/misiones/mision.repository.ts` (Líneas `2148-2156` y `2369-2371`)
* **Descripción Técnica del Defecto (Auditoría Inicial 02/12/2026):**
  En `POST /api/misiones/[id]/aceptar`, el handler evaluaba primero `PERMISO_EJECUTAR_MISION_TERRENO`. Cuando el usuario poseía ese permiso (`Delegado de Cuadrilla`), `soloVerificacionPatrulla` quedaba en `false` y el repositorio recibía `opcionesPermiso = undefined`, omitiendo la verificación de `puedeVerificarPatrulla` y permitiendo aceptar misiones `VERIFICACION` si el delegado figuraba en una patrulla, además de anteponer validaciones `409 Conflict` (`cuadrilla_id IS NULL`) a la denegación RBAC `403 Forbidden`.
* **Corrección Verificada en Re-Test (05/12/2026):**
  1. En `src/app/api/misiones/[id]/aceptar/route.ts`, se evalúan ambos permisos (`puedeEjecutarCuadrilla` y `puedeVerificarPatrulla`), exigiendo al menos uno al ingreso (`403` con `"No cuenta con el permiso requerido: misiones:terreno:ejecutar o misiones:terreno:verificar"`) y pasando siempre el objeto `{ puedeEjecutarCuadrilla, puedeVerificarPatrulla }` a `aceptarMisionService`.
  2. En `src/modules/misiones/mision.repository.ts`, tanto la rama `esMisionCuadrilla` (`2148-2156`) como `!esMisionCuadrilla` (`2369-2371`) validan el flag RBAC correspondiente **antes** de verificar `cuadrilla_id` o `patrulla_id`.
  3. Evidencia en vivo (`localhost:3001`): `Delegado de Cuadrilla` sobre misión `VERIFICACION` obtuvo `HTTP 403 Forbidden` (`"No cuenta con el permiso requerido: misiones:terreno:verificar"`), `Patrulla Verificadora` sobre misión `ATENCION_CUADRILLA` con `cuadrilla_id = NULL` obtuvo `HTTP 403 Forbidden` (`"No cuenta con el permiso requerido: misiones:terreno:ejecutar"`) y `Call Center` obtuvo `HTTP 403 Forbidden` (`"No cuenta con el permiso requerido: misiones:terreno:ejecutar o misiones:terreno:verificar"`).
* **Solución Aplicada (Commit):** `fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id` y pruebas en `test(misiones,openapi): agregar pruebas de regresion RBAC, concurrencia cuadrilla y spec OpenAPI`.

---

### `BUG-H40-API-02`: Regresión de Seguridad Permitiendo Fallback `x-user-id` en Producción, Desfase de 198 Commits con `develop`, 5 Conflictos de Fusión y Desalineación de Migraciones
* **Severidad:** **CRÍTICA** (Brecha de Autenticación en Producción y Bloqueo de Integración GitFlow).
* **Estado Actual (05/12/2026 20:30):** 🟢 **`CORREGIDO`** (Verificado en Re-Test).
* **Archivos Afectados:**
  * `src/app/api/misiones/[id]/aceptar/route.ts` (Líneas `43-44`)
  * `src/lib/openapi/index.ts` (Eliminación del parámetro de cabecera `x-user-id` en `/api/misiones/{id}/aceptar`)
  * `src/lib/db/migrations/` (Reconciliación completa con `origin/develop`)
* **Descripción Técnica del Defecto (Auditoría Inicial 02/12/2026):**
  La rama acumulaba `198` commits de atraso frente a `develop`, presentaba `5` conflictos de fusión bloqueantes, desalineación de numeración en migraciones, aceptación incondicional de `x-user-id` sin comprobar `NODE_ENV !== "production"` y exposición de `x-user-id` en `GET /openapi.json`.
* **Corrección Verificada en Re-Test (05/12/2026):**
  1. Integración de `origin/develop` con resolución limpia de conflictos (`0` commits atrás de `develop` y `origin/develop`).
  2. `src/app/api/misiones/[id]/aceptar/route.ts` (líneas `43-44`) restringe `x-user-id` mediante `process.env.NODE_ENV !== "production"`.
  3. `GET http://localhost:3001/openapi.json` (versión `0.13.0`) expone en `/api/misiones/{id}/aceptar` exclusivamente `id` (`path`) y `authorization` (`header`), sin presencia de `x-user-id`.
  4. `npm run db:migrate` ejecutó con código de salida `0` (`Todas las migraciones se completaron correctamente.`).
* **Solución Aplicada (Commits):** `chore(git): integrar origin/develop y resolver conflictos` y `fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id`.

---

### `BUG-H40-API-03`: Difusión Global Indiscriminada de `incidente:actualizado` a Sockets No Autorizados y Duplicación de Eventos en Memoria (`src/lib/socket/index.ts`)
* **Severidad:** **ALTA** (Fuga de Información Operativa en Tiempo Real y Desincronización Memoria vs. Redis Pub/Sub).
* **Estado Actual (05/12/2026 20:30):** 🟢 **`CORREGIDO`** (Verificado en Re-Test).
* **Archivo Afectado:** `src/lib/socket/index.ts` (Líneas `198-252`).
* **Descripción Técnica del Defecto (Auditoría Inicial 02/12/2026):**
  `notificarIncidenteActualizado` ejecutaba `(io as any).emit("incidente:actualizado", payload)`, filtrando cambios operativos de incidentes a clientes conectados fuera de las salas autorizadas y generando eventos duplicados respecto al adaptador Redis Pub/Sub.
* **Corrección Verificada en Re-Test (05/12/2026):**
  1. En `src/lib/socket/index.ts`, `notificarIncidenteActualizado` delega en `emitirEventoASalas(["sala:encargados", "encargado", "mapa"], "incidente:actualizado", payload)` manteniendo simetría entre modo memoria y Redis Pub/Sub.
  2. En prueba Socket.io en vivo sobre `localhost:3001`, el cliente autenticado (`Encargado`) unido a sala `encargado` (`ACK: {"ok":true}`) recibió exactamente `3` eventos únicos (`mision:actualizada`, `incidente:actualizado`, `cuadrilla:actualizada`), mientras un socket público no unido a salas recibió `0` eventos.
  3. Suite `src/lib/socket/__tests__/socket-rooms.test.ts`: `6/6` pruebas aprobadas en `22ms`.
* **Solución Aplicada (Commit):** `fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id`.

---

### `BUG-H40-API-04`: Ausencia de Bloqueo Pesimista y Validación de Filas Afectadas al Actualizar `cuadrilla` en `aceptarMisionPatrullaRepo`
* **Severidad:** **MEDIA** (Integridad Transaccional ante Baja Lógica Concurrente de la Cuadrilla).
* **Estado Actual (05/12/2026 20:30):** 🟢 **`CORREGIDO`** (Verificado en Re-Test).
* **Archivo Afectado:** `src/modules/misiones/mision.repository.ts` (Líneas `2235-2259`).
* **Descripción Técnica del Defecto (Auditoría Inicial 02/12/2026):**
  Tras el `UPDATE cuadrilla ... WHERE activo = true AND eliminado_en IS NULL`, el repositorio no comprobaba si `cuadrillaActualizada` retornaba `undefined` ante una desactivación o modificación concurrente de la cuadrilla, confirmando la transacción indebidamente.
* **Corrección Verificada en Re-Test (05/12/2026):**
  1. `UPDATE cuadrilla` añade `.where("estado", "!=", "NO_DISPONIBLE")` y evalúa explícitamente `if (!cuadrillaActualizada)` para lanzar `ConflictError("La cuadrilla operativa asignada fue desactivada o modificada concurrentemente.")`.
  2. Simulación de carrera real en PostgreSQL 16 (transacción A ejecutando `UPDATE cuadrilla SET activo = false` seguida de `POST /api/misiones/{id}/aceptar` concurrente antes del commit final): la API retornó `HTTP 409 Conflict` (`"La cuadrilla operativa asignada fue desactivada o modificada concurrentemente."`) y la tabla `mision` permaneció íntegra en `estado = 'DESPACHADA'`, `fecha_inicio = null`.
  3. Cubierto por prueba de regresión en `src/modules/misiones/__tests__/mision-aceptar.repository.test.ts` (`17/17` aprobadas).
* **Solución Aplicada (Commit):** `fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H40-API-01` | Bypass de permiso RBAC `misiones:terreno:verificar` para usuario con `misiones:terreno:ejecutar` y evaluación tardía de permiso en cuadrilla sin unidad | Seguridad / RBAC | API / Repositorio | Crítica | Usuario `Delegado de Cuadrilla` (`misiones:terreno:ejecutar`, sin `misiones:terreno:verificar`) vinculado a patrulla con misión `VERIFICACION` `DESPACHADA`; misión `ATENCION_CUADRILLA` con `cuadrilla_id = NULL` consultada por `Patrulla Verificadora` | `POST /api/misiones/e4000000-0000-4000-8000-000000000006/aceptar` con JWT de `Delegado de Cuadrilla`; y `POST /api/misiones/e4000000-0000-4000-8000-000000000007/aceptar` con JWT de `Patrulla Verificadora` | HTTP 403 Forbidden indicando ausencia de `misiones:terreno:verificar` y `misiones:terreno:ejecutar` respectivamente antes de validar asignación | Re-Test OK: `Delegado` sobre `VERIFICACION` recibió `403` (`misiones:terreno:verificar`) y `Patrulla` sobre `cuadrilla_id=NULL` recibió `403` (`misiones:terreno:ejecutar`) | CORREGIDO | 02/12/2026 19:30 | 05/12/2026 20:30 | fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id |
| `BUG-H40-API-02` | Exposición de fallback `x-user-id` en producción, desfase con `develop`, 5 conflictos de fusión y desalineación de migraciones Kysely | Seguridad / Integración | Auth / GitFlow / OpenAPI | Crítica | Rama `feature/h40-cuadrilla-aceptar-asignacion` comparada contra `develop` y `origin/develop` | Inspección de `src/app/api/misiones/[id]/aceptar/route.ts:43-44`, `GET /openapi.json` y `npm run db:migrate` | Restricción `NODE_ENV !== "production"` en `x-user-id`, `0` conflictos con `develop`, migraciones al día y OpenAPI solo con `id` y `authorization` | Re-Test OK: `0` commits atrás y `0` conflictos con `develop`; guarda `NODE_ENV !== "production"` activa; `GET /openapi.json` `v0.13.0` sin `x-user-id`; `db:migrate` OK | CORREGIDO | 02/12/2026 19:27 | 05/12/2026 20:30 | chore(git): integrar origin/develop y resolver conflictos; fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id |
| `BUG-H40-API-03` | Difusión WebSocket global indiscriminada de `incidente:actualizado` mediante `(io as any).emit(...)` hacia clientes no suscritos al Centro de Mando | Tiempo Real / Seguridad | Socket.io / Integración | Alta | Servidor `src/server.ts` con Socket.io activo, cliente `sockMando` (`encargado`) autenticado y cliente `sockPublico` no suscrito | `POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar` con JWT de `Delegado de Cuadrilla` y escucha en `sockMando` y `sockPublico` | Emisión exclusiva de `incidente:actualizado` a `sala:encargados`, `encargado` y `mapa` sin duplicidad y con `0` eventos en `sockPublico` | Re-Test OK: `sockMando` recibió `3` eventos únicos (`mision:actualizada`, `incidente:actualizado`, `cuadrilla:actualizada`) y `sockPublico` recibió `0` eventos; `socket-rooms.test.ts` `6/6` | CORREGIDO | 02/12/2026 19:30 | 05/12/2026 20:30 | fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id |
| `BUG-H40-API-04` | Omisión de validación de filas afectadas (`!cuadrillaActualizada`) al actualizar `cuadrilla` tras desactivación o cambio concurrente | Concurrencia / Integridad ACID | Repositorio / BD | Media | Misión `ATENCION_CUADRILLA` `DESPACHADA` cuya cuadrilla es desactivada concurrentemente en PostgreSQL mientras ocurre el `POST /aceptar` | Carrera concurrente `UPDATE cuadrilla SET activo = false` sin commit previo + `POST /api/misiones/e4000000-0000-4000-8000-000000000009/aceptar` | Lanzamiento de `ConflictError` (`HTTP 409 Conflict`) y rollback íntegro manteniendo `mision.estado = 'DESPACHADA'` y `fecha_inicio = null` | Re-Test OK: retornó `HTTP 409 Conflict` (`"La cuadrilla operativa asignada fue desactivada o modificada concurrentemente."`) y `mision` quedó en `DESPACHADA` (`fecha_inicio: null`) | CORREGIDO | 02/12/2026 19:30 | 05/12/2026 20:30 | fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id |
| `CP-H40-API-01` | Aceptación exitosa de asignación de cuadrilla (`ATENCION_CUADRILLA`) en estado `DESPACHADA` por Delegado con JWT Bearer y coordenadas GPS (`200 OK`) | Funcional / Positiva | E2E / API REST | Crítica | Misión `ATENCION_CUADRILLA` en estado `DESPACHADA`, cuadrilla activa y Delegado autorizado (`00000000-0000-4000-8000-000000000006`) | `POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar` con `Authorization: Bearer <JWT_DELEGADO>` y `{"latitud":-39.819588,"longitud":-73.245209}` | HTTP 200 OK con `mision.estado: "EN_CURSO"`, `fechaInicio` ISO 8601, `cuadrilla.estado: "EN_MISION"`, `incidente.estado: "EN_ATENCION"` e hito `"Asignación Aceptada por Cuadrilla"` | Re-Test OK (`200 OK`): retornó `mision.estado="EN_CURSO"`, `cuadrilla.estado="EN_MISION"`, `incidente.estado="EN_ATENCION"`, `latitud:-39.819588`, `longitud:-73.245209` | APROBADO | 02/12/2026 19:30 | 05/12/2026 20:30 | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-02` | Aceptación exitosa de asignación de cuadrilla sin cuerpo JSON (body vacío o `{}`) registrando coordenadas GPS nulas (`200 OK`) | Funcional / Positiva | E2E / API REST | Alta | Misión `ATENCION_CUADRILLA` `DESPACHADA` con incidente en estado `REPORTADO` | `POST /api/misiones/{id}/aceptar` con `Authorization: Bearer <JWT_DELEGADO>` sin body | HTTP 200 OK transicionando incidente de `REPORTADO` a `EN_ATENCION` y `hito.latitud: null`, `hito.longitud: null` | Re-Test OK (`200 OK`): incidente pasó de `REPORTADO` a `EN_ATENCION`, `fechaInicio` asignada y `latitud: null`, `longitud: null` en `data.hito` | APROBADO | 02/12/2026 19:31 | 05/12/2026 20:30 | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-03` | Persistencia transaccional ACID en PostgreSQL: `mision=EN_CURSO`, `fecha_inicio`, `cuadrilla=EN_MISION`, `usuario.estado_operativo=en_mision`, `incidente=EN_ATENCION` e hito en `mision_hito` | Integridad / BD | Repositorio / PostgreSQL | Crítica | Ejecución de `POST /api/misiones/{id}/aceptar` sobre misión `ATENCION_CUADRILLA` y suite `mision-aceptar.repository.test.ts` | Respuesta transaccional en BD + verificación en `mision-aceptar.repository.test.ts` (`17/17`) y `mision-dotacion.repository.test.ts` | Todas las tablas actualizadas atómicamente con glosa `'Asignación Aceptada por Cuadrilla'` y código `'MISION_ACEPTADA'` | Verificado en PostgreSQL en auditoría inicial (`u_estado="en_mision"`) y revalidado en Re-Test (`200 OK` en vivo, rollback ante `409` y `17/17` tests de repositorio) | APROBADO | 02/12/2026 19:30 | 05/12/2026 20:30 | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-04` | Emisión de eventos WebSocket `mision:actualizada` (`EN_CURSO`, `cuadrillaNombre`, `incidenteCodigo`, `prioridad`) y `cuadrilla:actualizada` (`EN_MISION`) | Tiempo Real / Socket.io | Servicio / Socket.io | Crítica | Cliente `sockMando` autenticado conectado a `http://localhost:3001` en sala `encargado` | `POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar` y captura de eventos en `sockMando` + `socket-rooms.test.ts` | Recepción de `mision:actualizada` e `cuadrilla:actualizada` (`EN_MISION`) en salas del Centro de Mando | Re-Test OK: `sockMando` recibió `1` `mision:actualizada` y `1` `cuadrilla:actualizada` (dentro de `3` eventos totales); `socket-rooms.test.ts` `6/6` | APROBADO | 02/12/2026 19:30 | 05/12/2026 20:30 | feat(socket): enriquecer mision:actualizada con prioridad y patrullaNombre para toasts (HU-40) |
| `CP-H40-API-05` | Emisión de `incidente:actualizado` (`EN_ATENCION`) y reflejo del estado `EN_ATENCION` en incidente tras aceptación | Tiempo Real / Flujo ICS | E2E / API REST | Crítica | Misión aceptada sobre incidente `INC-QA40-001` inicialmente en `VERIFICANDO` | Evento `incidente:actualizado` en `sockMando`, respuesta `data.incidente.estado` y consulta `GET /api/incidentes/{id}` | Evento emitido con `EN_ATENCION` e incidente persistido y visible en `EN_ATENCION` para tablero Kanban | Re-Test OK: evento `incidente:actualizado` recibido en `sockMando` (`incidente.estado="EN_ATENCION"` en `POST /aceptar`, `GET /api/incidentes` validado en auditoría inicial) | APROBADO | 02/12/2026 19:30 | 05/12/2026 20:30 | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-06` | Trazabilidad cronológica del hito `'Asignación Aceptada por Cuadrilla'` en `GET /api/misiones/{id}` y filtrado en `GET /api/misiones?cuadrillaId=...` | Funcional / Trazabilidad | API REST / Servicio | Alta | Misión aceptada por Delegado de Cuadrilla y JWT autorizado | `GET /api/misiones?cuadrillaId=...`, `GET /api/misiones/{id}` y pruebas de ruta/servicio | `bitacoraTiempos` incluye `MISION_ACEPTADA` (`"Asignación Aceptada por Cuadrilla"`) y `GET /api/misiones?cuadrillaId=...` lista misiones de la cuadrilla | Re-Test OK: `GET /api/misiones?cuadrillaId=...` retornó `200 OK` en vivo y suite de Misiones (`29/29` archivos, `253/253` tests) pasó sin regresiones | APROBADO | 02/12/2026 19:31 | 05/12/2026 20:30 | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-07` | Control de concurrencia e idempotencia (`FOR UPDATE OF mision`): dos peticiones paralelas simultáneas (`Promise.all`) sobre la misma misión | Concurrencia / ACID | E2E / PostgreSQL | Crítica | Misión `ATENCION_CUADRILLA` en estado `DESPACHADA` | Dos llamadas paralelas `Promise.all` a `POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar` | Una petición finaliza con `200 OK` y la concurrente es rechazada con `409 Conflict` sin duplicar hitos en `mision_hito` | Re-Test OK: petición R1 retornó `200 OK` y petición R2 retornó `409 Conflict` (`"estado actual es 'EN_CURSO'"`) sin duplicidad | APROBADO | 02/12/2026 19:30 | 05/12/2026 20:30 | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-08` | Rechazo de petición sin credenciales de autenticación, con JWT inválido o usuario inexistente (`401 Unauthorized`) | Seguridad / Autenticación | API REST | Crítica | Petición sin `Authorization` ni fallback y petición con JWT malformado/inválido | `POST /api/misiones/{id}/aceptar` sin cabeceras y con token `Bearer` inválido | HTTP 401 Unauthorized en ambos casos | Re-Test OK: retornó `401` (`"Se requiere cabecera de autenticación Authorization: Bearer <token>."`) y `401` (`"Token de sesión inválido o expirado."`) | APROBADO | 02/12/2026 19:28 | 05/12/2026 20:30 | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-09` | Rechazo RBAC (`403 Forbidden`) para usuario `Call Center` sin permisos de terreno y para `Patrulla Verificadora` intentando aceptar misión de cuadrilla | Seguridad / RBAC | API REST | Crítica | Usuario `Call Center` (`c1111111-...`) y `Patrulla Verificadora` (`d1000000-...`) frente a misión `ATENCION_CUADRILLA` | `POST /api/misiones/{id}/aceptar` con JWT `Call Center` y JWT `Patrulla Verificadora` | HTTP 403 Forbidden en ambos intentos | Re-Test OK: `Call Center` recibió `403` (`"...misiones:terreno:ejecutar o misiones:terreno:verificar"`) y `Patrulla` recibió `403` (`"...misiones:terreno:ejecutar"`) | APROBADO | 02/12/2026 19:29 | 05/12/2026 20:30 | fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id |
| `CP-H40-API-10` | Control de acceso horizontal (`403 Forbidden`) para delegado de otra cuadrilla y autorización de rol `Administrador` (`200 OK`) | Seguridad / Autorización | E2E / API REST | Crítica | Misión asignada a cuadrilla distinta del solicitante; y misión `ATENCION_CUADRILLA` invocada por `Administrador` | `POST /api/misiones/{id}/aceptar` con delegado ajeno y `POST /api/misiones/{id}/aceptar` con JWT `Administrador` | HTTP 403 Forbidden para delegado ajeno y HTTP 200 OK para `Administrador` | Re-Test OK: `Administrador` retornó `200 OK` en vivo sobre misión sin incidente; delegado ajeno cubierto en auditoría inicial (`403`) y `mision-aceptar.repository.test.ts` (`17/17`) | APROBADO | 02/12/2026 19:31 | 05/12/2026 20:30 | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-11` | Autorización de integrante activo registrado en `cuadrilla_personal` distinto del `usuario_delegado_id` | Seguridad / Autorización | Repositorio (Unit) | Alta | Misión `ATENCION_CUADRILLA` `DESPACHADA` con fila activa en `cuadrilla_personal` vinculada a `integranteId` | Ejecución de `mision-aceptar.repository.test.ts` caso integrante activo en `cuadrilla_personal` | Repositorio autoriza la transición a `EN_CURSO` y registra `registradoPorId = integranteId` | Re-Test OK: `mision-aceptar.repository.test.ts` (`17/17` pruebas aprobadas en `39ms`) | APROBADO | 02/12/2026 19:31 | 05/12/2026 20:30 | test(misiones): agregar pruebas unitarias e integrales de aceptacion por cuadrilla (HU-40) |
| `CP-H40-API-12` | Validación de entrada (`400 Bad Request`): parámetro `id` no UUID, JSON malformado, coordenadas GPS fuera de rango WGS84 y falta de paridad GPS | Validación / Contrato Zod | API REST | Media | Peticiones autenticadas con ID no UUID, JSON inválido, `latitud: -95` y `latitud` sin `longitud` | `POST /api/misiones/id-invalido/aceptar`, body `"{bad-json"`, `'{"latitud":-95,"longitud":-73.24}'` y `'{"latitud":-39.819}'` | HTTP 400 Bad Request con mensajes descriptivos y detalle en `errors` | Re-Test OK: las 4 variantes retornaron `HTTP 400 Bad Request` en vivo con los mensajes esperados | APROBADO | 02/12/2026 19:31 | 05/12/2026 20:30 | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-13` | Rechazo cuando el identificador UUID de la misión no existe en base de datos (`404 Not Found`) | Funcional / Negativa | API REST | Alta | UUID inexistente `99999999-9999-4999-8999-999999999999` | `POST /api/misiones/99999999-9999-4999-8999-999999999999/aceptar` con JWT autorizado | HTTP 404 Not Found (`"No se encontró ninguna misión con el identificador proporcionado."`) | Re-Test OK: retornó `HTTP 404 Not Found` en vivo con el mensaje esperado | APROBADO | 02/12/2026 19:28 | 05/12/2026 20:30 | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-14` | Rechazo de transición cuando la misión ya está `EN_CURSO` o cuando el incidente asociado se encuentra en estado terminal `RESUELTO` (`409 Conflict`) | Regla de Negocio ICS | API REST | Alta | Misión ya aceptada en `EN_CURSO` y misión vinculada a incidente en estado `RESUELTO` | `POST /api/misiones/{id_en_curso}/aceptar` y `POST /api/misiones/{id_incidente_resuelto}/aceptar` | HTTP 409 Conflict bloqueando ambas transiciones | Re-Test OK: ambas pruebas retornaron `HTTP 409 Conflict` en vivo indicando `'EN_CURSO'` y `'RESUELTO'` | APROBADO | 02/12/2026 19:31 | 05/12/2026 20:30 | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-15` | Rechazo de invariantes ICS (`409 Conflict`) cuando la cuadrilla asignada está en `NO_DISPONIBLE` o desactivada (`activo = false` / `eliminado_en != null`) | Regla de Negocio ICS | API REST / Repositorio | Alta | Misiones asignadas a cuadrilla `NO_DISPONIBLE` y cuadrilla dada de baja | `POST /api/misiones/{id_no_disp}/aceptar` y `POST /api/misiones/{id_baja}/aceptar` con JWT de Delegado | HTTP 409 Conflict rechazando la aceptación en ambos casos | Re-Test OK: retornaron `HTTP 409 Conflict` en vivo (`"se encuentra en estado 'NO_DISPONIBLE'"` y `"ha sido desactivada o dada de baja"`) | APROBADO | 02/12/2026 19:31 | 05/12/2026 20:30 | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-16` | Aceptación exitosa de misión de cuadrilla sin incidente formal (`incidenteId: null`) y resiliencia ante fallo del emisor WebSocket | Robustez / Regla ICS | E2E / Servicio | Media | Misión con `incidente_id: null` y prueba unitaria con error lanzado en `notificarMisionActualizada` | `POST /api/misiones/{id_sin_incidente}/aceptar` y `mision-aceptar.service.test.ts` | HTTP 200 OK con `data.incidente: null` y confirmación de transacción aun ante fallo de Redis/Socket | Re-Test OK: `200 OK` en vivo con `incidente: null`; `mision-aceptar.service.test.ts` `6/6` pruebas aprobadas en `25ms` | APROBADO | 02/12/2026 19:31 | 05/12/2026 20:30 | feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40) |
| `CP-H40-API-17` | Actualización de especificación OpenAPI 3.0 (`AceptarMisionResponse`, `MisionHitoRegistrado`), `docs/api/misiones.md` y limpieza de `x-user-id` | Documentación / Contrato | OpenAPI / Docs | Alta | Esquemas Zod en `mision.schema.ts`, `src/lib/openapi/index.ts` y archivos en `docs/` | `GET /openapi.json` y `src/app/openapi.json/__tests__/route.test.ts` | Contrato OpenAPI `BearerAuth` sin `x-user-id`, con esquema de cuadrilla y hito `Asignación Aceptada por Cuadrilla` | Re-Test OK: `GET /openapi.json` (`v0.13.0`) expone solo `id` y `authorization` sin `x-user-id`; `openapi.json/__tests__/route.test.ts` aprobado | APROBADO | 02/12/2026 19:28 | 05/12/2026 20:30 | fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id |
| `CP-H40-API-18` | Ejecución completa de suites Vitest (regresión RBAC/concurrencia/OpenAPI), generación de tipos Next.js, chequeo TypeScript (`tsc --noEmit`) y ESLint | Automatización / Calidad Estática | Unit / Build / Lint | Alta | Dependencias instaladas en `sgrai-api` tras commits de corrección | `npm test`, suite Misiones/Socket/OpenAPI, suite directa 5 archivos, `npx next typegen && npx tsc --noEmit` y `npm run lint` | 100% de tests en verde, `0` errores TypeScript y `0` errores/warnings ESLint | Re-Test OK: `136/136` archivos (`1412/1412` tests) en `9.89s`; `29/29` archivos (`253/253` tests); `5/5` archivos (`41/41` tests); `tsc` `0` errores; `eslint` `0` errores / `0` warnings | APROBADO | 02/12/2026 19:31 | 05/12/2026 20:30 | test(misiones,openapi): agregar pruebas de regresion RBAC, concurrencia cuadrilla y spec OpenAPI |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H40-API-01	Bypass de permiso RBAC misiones:terreno:verificar para usuario con misiones:terreno:ejecutar y evaluación tardía de permiso en cuadrilla sin unidad	Seguridad / RBAC	API / Repositorio	Crítica	Usuario Delegado de Cuadrilla (misiones:terreno:ejecutar, sin misiones:terreno:verificar) vinculado a patrulla con misión VERIFICACION DESPACHADA; misión ATENCION_CUADRILLA con cuadrilla_id = NULL consultada por Patrulla Verificadora	POST /api/misiones/e4000000-0000-4000-8000-000000000006/aceptar con JWT de Delegado de Cuadrilla; y POST /api/misiones/e4000000-0000-4000-8000-000000000007/aceptar con JWT de Patrulla Verificadora	HTTP 403 Forbidden indicando ausencia de misiones:terreno:verificar y misiones:terreno:ejecutar respectivamente antes de validar asignación	Re-Test OK: Delegado sobre VERIFICACION recibió 403 (misiones:terreno:verificar) y Patrulla sobre cuadrilla_id=NULL recibió 403 (misiones:terreno:ejecutar)	CORREGIDO	02/12/2026 19:30	05/12/2026 20:30	fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id
BUG-H40-API-02	Exposición de fallback x-user-id en producción, desfase con develop, 5 conflictos de fusión y desalineación de migraciones Kysely	Seguridad / Integración	Auth / GitFlow / OpenAPI	Crítica	Rama feature/h40-cuadrilla-aceptar-asignacion comparada contra develop y origin/develop	Inspección de src/app/api/misiones/[id]/aceptar/route.ts:43-44, GET /openapi.json y npm run db:migrate	Restricción NODE_ENV !== "production" en x-user-id, 0 conflictos con develop, migraciones al día y OpenAPI solo con id y authorization	Re-Test OK: 0 commits atrás y 0 conflictos con develop; guarda NODE_ENV !== "production" activa; GET /openapi.json v0.13.0 sin x-user-id; db:migrate OK	CORREGIDO	02/12/2026 19:27	05/12/2026 20:30	chore(git): integrar origin/develop y resolver conflictos; fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id
BUG-H40-API-03	Difusión WebSocket global indiscriminada de incidente:actualizado mediante (io as any).emit(...) hacia clientes no suscritos al Centro de Mando	Tiempo Real / Seguridad	Socket.io / Integración	Alta	Servidor src/server.ts con Socket.io activo, cliente sockMando (encargado) autenticado y cliente sockPublico no suscrito	POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar con JWT de Delegado de Cuadrilla y escucha en sockMando y sockPublico	Emisión exclusiva de incidente:actualizado a sala:encargados, encargado y mapa sin duplicidad y con 0 eventos en sockPublico	Re-Test OK: sockMando recibió 3 eventos únicos (mision:actualizada, incidente:actualizado, cuadrilla:actualizada) y sockPublico recibió 0 eventos; socket-rooms.test.ts 6/6	CORREGIDO	02/12/2026 19:30	05/12/2026 20:30	fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id
BUG-H40-API-04	Omisión de validación de filas afectadas (!cuadrillaActualizada) al actualizar cuadrilla tras desactivación o cambio concurrente	Concurrencia / Integridad ACID	Repositorio / BD	Media	Misión ATENCION_CUADRILLA DESPACHADA cuya cuadrilla es desactivada concurrentemente en PostgreSQL mientras ocurre el POST /aceptar	Carrera concurrente UPDATE cuadrilla SET activo = false sin commit previo + POST /api/misiones/e4000000-0000-4000-8000-000000000009/aceptar	Lanzamiento de ConflictError (HTTP 409 Conflict) y rollback íntegro manteniendo mision.estado = 'DESPACHADA' y fecha_inicio = null	Re-Test OK: retornó HTTP 409 Conflict ("La cuadrilla operativa asignada fue desactivada o modificada concurrentemente.") y mision quedó en DESPACHADA (fecha_inicio: null)	CORREGIDO	02/12/2026 19:30	05/12/2026 20:30	fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id
CP-H40-API-01	Aceptación exitosa de asignación de cuadrilla (ATENCION_CUADRILLA) en estado DESPACHADA por Delegado con JWT Bearer y coordenadas GPS (200 OK)	Funcional / Positiva	E2E / API REST	Crítica	Misión ATENCION_CUADRILLA en estado DESPACHADA, cuadrilla activa y Delegado autorizado (00000000-0000-4000-8000-000000000006)	POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar con Authorization: Bearer <JWT_DELEGADO> y {"latitud":-39.819588,"longitud":-73.245209}	HTTP 200 OK con mision.estado: "EN_CURSO", fechaInicio ISO 8601, cuadrilla.estado: "EN_MISION", incidente.estado: "EN_ATENCION" e hito "Asignación Aceptada por Cuadrilla"	Re-Test OK (200 OK): retornó mision.estado="EN_CURSO", cuadrilla.estado="EN_MISION", incidente.estado="EN_ATENCION", latitud:-39.819588, longitud:-73.245209	APROBADO	02/12/2026 19:30	05/12/2026 20:30	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-02	Aceptación exitosa de asignación de cuadrilla sin cuerpo JSON (body vacío o {}) registrando coordenadas GPS nulas (200 OK)	Funcional / Positiva	E2E / API REST	Alta	Misión ATENCION_CUADRILLA DESPACHADA con incidente en estado REPORTADO	POST /api/misiones/{id}/aceptar con Authorization: Bearer <JWT_DELEGADO> sin body	HTTP 200 OK transicionando incidente de REPORTADO a EN_ATENCION y hito.latitud: null, hito.longitud: null	Re-Test OK (200 OK): incidente pasó de REPORTADO a EN_ATENCION, fechaInicio asignada y latitud: null, longitud: null en data.hito	APROBADO	02/12/2026 19:31	05/12/2026 20:30	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-03	Persistencia transaccional ACID en PostgreSQL: mision=EN_CURSO, fecha_inicio, cuadrilla=EN_MISION, usuario.estado_operativo=en_mision, incidente=EN_ATENCION e hito en mision_hito	Integridad / BD	Repositorio / PostgreSQL	Crítica	Ejecución de POST /api/misiones/{id}/aceptar sobre misión ATENCION_CUADRILLA y suite mision-aceptar.repository.test.ts	Respuesta transaccional en BD + verificación en mision-aceptar.repository.test.ts (17/17) y mision-dotacion.repository.test.ts	Todas las tablas actualizadas atómicamente con glosa 'Asignación Aceptada por Cuadrilla' y código 'MISION_ACEPTADA'	Verificado en PostgreSQL en auditoría inicial (u_estado="en_mision") y revalidado en Re-Test (200 OK en vivo, rollback ante 409 y 17/17 tests de repositorio)	APROBADO	02/12/2026 19:30	05/12/2026 20:30	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-04	Emisión de eventos WebSocket mision:actualizada (EN_CURSO, cuadrillaNombre, incidenteCodigo, prioridad) y cuadrilla:actualizada (EN_MISION)	Tiempo Real / Socket.io	Servicio / Socket.io	Crítica	Cliente sockMando autenticado conectado a http://localhost:3001 en sala encargado	POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar y captura de eventos en sockMando + socket-rooms.test.ts	Recepción de mision:actualizada e cuadrilla:actualizada (EN_MISION) en salas del Centro de Mando	Re-Test OK: sockMando recibió 1 mision:actualizada y 1 cuadrilla:actualizada (dentro de 3 eventos totales); socket-rooms.test.ts 6/6	APROBADO	02/12/2026 19:30	05/12/2026 20:30	feat(socket): enriquecer mision:actualizada con prioridad y patrullaNombre para toasts (HU-40)
CP-H40-API-05	Emisión de incidente:actualizado (EN_ATENCION) y reflejo del estado EN_ATENCION en incidente tras aceptación	Tiempo Real / Flujo ICS	E2E / API REST	Crítica	Misión aceptada sobre incidente INC-QA40-001 inicialmente en VERIFICANDO	Evento incidente:actualizado en sockMando, respuesta data.incidente.estado y consulta GET /api/incidentes/{id}	Evento emitido con EN_ATENCION e incidente persistido y visible en EN_ATENCION para tablero Kanban	Re-Test OK: evento incidente:actualizado recibido en sockMando (incidente.estado="EN_ATENCION" en POST /aceptar, GET /api/incidentes validado en auditoría inicial)	APROBADO	02/12/2026 19:30	05/12/2026 20:30	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-06	Trazabilidad cronológica del hito 'Asignación Aceptada por Cuadrilla' en GET /api/misiones/{id} y filtrado en GET /api/misiones?cuadrillaId=...	Funcional / Trazabilidad	API REST / Servicio	Alta	Misión aceptada por Delegado de Cuadrilla y JWT autorizado	GET /api/misiones?cuadrillaId=..., GET /api/misiones/{id} y pruebas de ruta/servicio	bitacoraTiempos incluye MISION_ACEPTADA ("Asignación Aceptada por Cuadrilla") y GET /api/misiones?cuadrillaId=... lista misiones de la cuadrilla	Re-Test OK: GET /api/misiones?cuadrillaId=... retornó 200 OK en vivo y suite de Misiones (29/29 archivos, 253/253 tests) pasó sin regresiones	APROBADO	02/12/2026 19:31	05/12/2026 20:30	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-07	Control de concurrencia e idempotencia (FOR UPDATE OF mision): dos peticiones paralelas simultáneas (Promise.all) sobre la misma misión	Concurrencia / ACID	E2E / PostgreSQL	Crítica	Misión ATENCION_CUADRILLA en estado DESPACHADA	Dos llamadas paralelas Promise.all a POST /api/misiones/e4000000-0000-4000-8000-000000000003/aceptar	Una petición finaliza con 200 OK y la concurrente es rechazada con 409 Conflict sin duplicar hitos en mision_hito	Re-Test OK: petición R1 retornó 200 OK y petición R2 retornó 409 Conflict ("estado actual es 'EN_CURSO'") sin duplicidad	APROBADO	02/12/2026 19:30	05/12/2026 20:30	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-08	Rechazo de petición sin credenciales de autenticación, con JWT inválido o usuario inexistente (401 Unauthorized)	Seguridad / Autenticación	API REST	Crítica	Petición sin Authorization ni fallback y petición con JWT malformado/inválido	POST /api/misiones/{id}/aceptar sin cabeceras y con token Bearer inválido	HTTP 401 Unauthorized en ambos casos	Re-Test OK: retornó 401 ("Se requiere cabecera de autenticación Authorization: Bearer <token>.") y 401 ("Token de sesión inválido o expirado.")	APROBADO	02/12/2026 19:28	05/12/2026 20:30	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-09	Rechazo RBAC (403 Forbidden) para usuario Call Center sin permisos de terreno y para Patrulla Verificadora intentando aceptar misión de cuadrilla	Seguridad / RBAC	API REST	Crítica	Usuario Call Center (c1111111-...) y Patrulla Verificadora (d1000000-...) frente a misión ATENCION_CUADRILLA	POST /api/misiones/{id}/aceptar con JWT Call Center y JWT Patrulla Verificadora	HTTP 403 Forbidden en ambos intentos	Re-Test OK: Call Center recibió 403 ("...misiones:terreno:ejecutar o misiones:terreno:verificar") y Patrulla recibió 403 ("...misiones:terreno:ejecutar")	APROBADO	02/12/2026 19:29	05/12/2026 20:30	fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id
CP-H40-API-10	Control de acceso horizontal (403 Forbidden) para delegado de otra cuadrilla y autorización de rol Administrador (200 OK)	Seguridad / Autorización	E2E / API REST	Crítica	Misión asignada a cuadrilla distinta del solicitante; y misión ATENCION_CUADRILLA invocada por Administrador	POST /api/misiones/{id}/aceptar con delegado ajeno y POST /api/misiones/{id}/aceptar con JWT Administrador	HTTP 403 Forbidden para delegado ajeno y HTTP 200 OK para Administrador	Re-Test OK: Administrador retornó 200 OK en vivo sobre misión sin incidente; delegado ajeno cubierto en auditoría inicial (403) y mision-aceptar.repository.test.ts (17/17)	APROBADO	02/12/2026 19:31	05/12/2026 20:30	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-11	Autorización de integrante activo registrado en cuadrilla_personal distinto del usuario_delegado_id	Seguridad / Autorización	Repositorio (Unit)	Alta	Misión ATENCION_CUADRILLA DESPACHADA con fila activa en cuadrilla_personal vinculada a integranteId	Ejecución de mision-aceptar.repository.test.ts caso integrante activo en cuadrilla_personal	Repositorio autoriza la transición a EN_CURSO y registra registradoPorId = integranteId	Re-Test OK: mision-aceptar.repository.test.ts (17/17 pruebas aprobadas en 39ms)	APROBADO	02/12/2026 19:31	05/12/2026 20:30	test(misiones): agregar pruebas unitarias e integrales de aceptacion por cuadrilla (HU-40)
CP-H40-API-12	Validación de entrada (400 Bad Request): parámetro id no UUID, JSON malformado, coordenadas GPS fuera de rango WGS84 y falta de paridad GPS	Validación / Contrato Zod	API REST	Media	Peticiones autenticadas con ID no UUID, JSON inválido, latitud: -95 y latitud sin longitud	POST /api/misiones/id-invalido/aceptar, body "{bad-json", '{"latitud":-95,"longitud":-73.24}' y '{"latitud":-39.819}'	HTTP 400 Bad Request con mensajes descriptivos y detalle en errors	Re-Test OK: las 4 variantes retornaron HTTP 400 Bad Request en vivo con los mensajes esperados	APROBADO	02/12/2026 19:31	05/12/2026 20:30	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-13	Rechazo cuando el identificador UUID de la misión no existe en base de datos (404 Not Found)	Funcional / Negativa	API REST	Alta	UUID inexistente 99999999-9999-4999-8999-999999999999	POST /api/misiones/99999999-9999-4999-8999-999999999999/aceptar con JWT autorizado	HTTP 404 Not Found ("No se encontró ninguna misión con el identificador proporcionado.")	Re-Test OK: retornó HTTP 404 Not Found en vivo con el mensaje esperado	APROBADO	02/12/2026 19:28	05/12/2026 20:30	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-14	Rechazo de transición cuando la misión ya está EN_CURSO o cuando el incidente asociado se encuentra en estado terminal RESUELTO (409 Conflict)	Regla de Negocio ICS	API REST	Alta	Misión ya aceptada en EN_CURSO y misión vinculada a incidente en estado RESUELTO	POST /api/misiones/{id_en_curso}/aceptar y POST /api/misiones/{id_incidente_resuelto}/aceptar	HTTP 409 Conflict bloqueando ambas transiciones	Re-Test OK: ambas pruebas retornaron HTTP 409 Conflict en vivo indicando 'EN_CURSO' y 'RESUELTO'	APROBADO	02/12/2026 19:31	05/12/2026 20:30	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-15	Rechazo de invariantes ICS (409 Conflict) cuando la cuadrilla asignada está en NO_DISPONIBLE o desactivada (activo = false / eliminado_en != null)	Regla de Negocio ICS	API REST / Repositorio	Alta	Misiones asignadas a cuadrilla NO_DISPONIBLE y cuadrilla dada de baja	POST /api/misiones/{id_no_disp}/aceptar y POST /api/misiones/{id_baja}/aceptar con JWT de Delegado	HTTP 409 Conflict rechazando la aceptación en ambos casos	Re-Test OK: retornaron HTTP 409 Conflict en vivo ("se encuentra en estado 'NO_DISPONIBLE'" y "ha sido desactivada o dada de baja")	APROBADO	02/12/2026 19:31	05/12/2026 20:30	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-16	Aceptación exitosa de misión de cuadrilla sin incidente formal (incidenteId: null) y resiliencia ante fallo del emisor WebSocket	Robustez / Regla ICS	E2E / Servicio	Media	Misión con incidente_id: null y prueba unitaria con error lanzado en notificarMisionActualizada	POST /api/misiones/{id_sin_incidente}/aceptar y mision-aceptar.service.test.ts	HTTP 200 OK con data.incidente: null y confirmación de transacción aun ante fallo de Redis/Socket	Re-Test OK: 200 OK en vivo con incidente: null; mision-aceptar.service.test.ts 6/6 pruebas aprobadas en 25ms	APROBADO	02/12/2026 19:31	05/12/2026 20:30	feat(misiones): extender esquemas, transaccion atomica y endpoint aceptar para cuadrilla (HU-40)
CP-H40-API-17	Actualización de especificación OpenAPI 3.0 (AceptarMisionResponse, MisionHitoRegistrado), docs/api/misiones.md y limpieza de x-user-id	Documentación / Contrato	OpenAPI / Docs	Alta	Esquemas Zod en mision.schema.ts, src/lib/openapi/index.ts y archivos en docs/	GET /openapi.json y src/app/openapi.json/__tests__/route.test.ts	Contrato OpenAPI BearerAuth sin x-user-id, con esquema de cuadrilla y hito Asignación Aceptada por Cuadrilla	Re-Test OK: GET /openapi.json (v0.13.0) expone solo id y authorization sin x-user-id; openapi.json/__tests__/route.test.ts aprobado	APROBADO	02/12/2026 19:28	05/12/2026 20:30	fix(misiones,socket,openapi): reforzar RBAC aceptar mision, validar concurrencia cuadrilla y limpiar x-user-id
CP-H40-API-18	Ejecución completa de suites Vitest (regresión RBAC/concurrencia/OpenAPI), generación de tipos Next.js, chequeo TypeScript (tsc --noEmit) y ESLint	Automatización / Calidad Estática	Unit / Build / Lint	Alta	Dependencias instaladas en sgrai-api tras commits de corrección	npm test, suite Misiones/Socket/OpenAPI, suite directa 5 archivos, npx next typegen && npx tsc --noEmit y npm run lint	100% de tests en verde, 0 errores TypeScript y 0 errores/warnings ESLint	Re-Test OK: 136/136 archivos (1412/1412 tests) en 9.89s; 29/29 archivos (253/253 tests); 5/5 archivos (41/41 tests); tsc 0 errores; eslint 0 errores / 0 warnings	APROBADO	02/12/2026 19:31	05/12/2026 20:30	test(misiones,openapi): agregar pruebas de regresion RBAC, concurrencia cuadrilla y spec OpenAPI
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencia Técnica Replicable

### 5.1 Pruebas Automatizadas (Vitest), Chequeo de Tipos, ESLint, Migraciones e Integración GitFlow (Re-Test 05/12/2026)

```bash
# 1. Suite focalizada de aceptación de misión, Socket.io y OpenAPI (5 archivos)
npx vitest run src/app/api/misiones/[id]/aceptar/__tests__/route.test.ts \
  src/modules/misiones/__tests__/mision-aceptar.service.test.ts \
  src/modules/misiones/__tests__/mision-aceptar.repository.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts \
  src/app/openapi.json/__tests__/route.test.ts

# Resultado observado en Re-Test:
#  ✓ src/lib/socket/__tests__/socket-rooms.test.ts (6 tests) 22ms
#  ✓ src/app/api/misiones/[id]/aceptar/__tests__/route.test.ts (11 tests) 36ms
#  ✓ src/modules/misiones/__tests__/mision-aceptar.repository.test.ts (17 tests) 39ms
#  ✓ src/modules/misiones/__tests__/mision-aceptar.service.test.ts (6 tests) 25ms
#  ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 407ms
#  Test Files  5 passed (5)
#       Tests  41 passed (41)
#    Duration  2.10s

# 2. Pruebas filtradas por nombre para flujo de Cuadrilla (HU-40)
npx vitest run -t "Cuadrilla|cuadrilla" --reporter=verbose
# Resultado observado: Test Files  30 passed | 106 skipped (136)
#                      Tests       197 passed | 1215 skipped (1412)
#                      Duration    7.83s

# 3. Suite transversal de Misiones, Socket.io y OpenAPI
npm test -- src/modules/misiones src/app/api/misiones src/lib/socket src/app/openapi.json
# Resultado observado: Test Files 29 passed (29) | Tests 253 passed (253) | Duration 3.15s

# 4. Suite global del repositorio
npm test
# Resultado observado: Test Files 136 passed (136) | Tests 1412 passed (1412) | Duration 9.89s

# 5. Chequeo de tipos, análisis estático ESLint y migraciones PostgreSQL
npx next typegen && npx tsc --noEmit && npm run lint
# Resultado observado: exit code 0 (0 errores TypeScript, 0 errores y 0 warnings ESLint)

npm run db:migrate
# Resultado observado: exit code 0 (Todas las migraciones se completaron correctamente.)

# 6. Sincronización GitFlow contra develop y origin/develop
git rev-list --count HEAD..develop && git rev-list --count HEAD..origin/develop
# Resultado observado: 0 / 0 (0 conflictos de fusión)
```

---

### 5.2 Pruebas Replicables de Contrato HTTP, Concurrencia y Socket.io (`http://localhost:3001`, Re-Test 05/12/2026)

#### Caso 1: Rechazo por Falta de Autenticación y Token Inválido (`401 Unauthorized` — `CP-H40-API-08`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/00000000-0000-4000-8000-000000000001/aceptar"

curl -s -i -X POST "http://localhost:3001/api/misiones/99999999-9999-4999-8999-999999999999/aceptar" \
  -H "Authorization: Bearer <TOKEN_INVALIDO_O_EXPIRADO>"
```

**Respuestas HTTP/JSON observadas:**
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

#### Caso 2: Verificación RBAC Endurecida (`403 Forbidden` — `BUG-H40-API-01` Corregido y `CP-H40-API-09`)
```bash
# A. Call Center sin permisos de terreno
curl -s -i -X POST "http://localhost:3001/api/misiones/e4000000-0000-4000-8000-000000000003/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_CALL_CENTER>"

# B. Delegado de Cuadrilla sobre misión VERIFICACION (aun vinculado a patrulla)
curl -s -i -X POST "http://localhost:3001/api/misiones/e4000000-0000-4000-8000-000000000006/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>"

# C. Patrulla Verificadora sobre misión ATENCION_CUADRILLA con cuadrilla_id = NULL
curl -s -i -X POST "http://localhost:3001/api/misiones/e4000000-0000-4000-8000-000000000007/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_PATRULLA_VERIFICADORA>"
```

**Respuestas HTTP/JSON observadas:**
```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"No cuenta con el permiso requerido: misiones:terreno:ejecutar o misiones:terreno:verificar"}
```
```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"No cuenta con el permiso requerido: misiones:terreno:verificar"}
```
```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"No cuenta con el permiso requerido: misiones:terreno:ejecutar"}
```

#### Caso 3: Contrato OpenAPI `GET /openapi.json` sin `x-user-id` (`BUG-H40-API-02` Corregido y `CP-H40-API-17`)
```bash
curl -s "http://localhost:3001/openapi.json"
```

**Parámetros verificados en `paths["/api/misiones/{id}/aceptar"].post.parameters` (`info.version: "0.13.0"`):**
```json
[
  {
    "schema": {
      "type": "string",
      "format": "uuid",
      "description": "Identificador único UUID de la misión",
      "example": "60000000-0000-4000-8000-000000000001"
    },
    "required": true,
    "description": "Identificador único UUID de la misión",
    "name": "id",
    "in": "path"
  },
  {
    "schema": {
      "type": "string",
      "description": "Token Bearer JWT de sesión de terreno (Delegado de Cuadrilla o Patrulla)"
    },
    "required": false,
    "description": "Token Bearer JWT de sesión de terreno (Delegado de Cuadrilla o Patrulla)",
    "name": "authorization",
    "in": "header"
  }
]
```

#### Caso 4: Carrera Concurrente de Desactivación de Cuadrilla en PostgreSQL (`409 Conflict` — `BUG-H40-API-04` Corregido)
```bash
# Transacción A (no confirmada aún): UPDATE cuadrilla SET activo = false WHERE id = 'e4000000-0000-4000-8000-000000000008'
# Petición concurrente mientras Transacción A retiene bloqueo sobre cuadrilla y luego confirma COMMIT:
curl -s -i -X POST "http://localhost:3001/api/misiones/e4000000-0000-4000-8000-000000000009/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>"
```

**Respuesta HTTP/JSON y verificación posterior en `mision`:**
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"La cuadrilla operativa asignada fue desactivada o modificada concurrentemente."}
```
```json
{"estado":"DESPACHADA","fecha_inicio":null}
```

#### Caso 5: Validaciones de Entrada (`400 Bad Request` — `CP-H40-API-12`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/id-invalido/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>"

curl -s -i -X POST "http://localhost:3001/api/misiones/99999999-9999-4999-8999-999999999999/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-95,"longitud":-73.24}'

curl -s -i -X POST "http://localhost:3001/api/misiones/99999999-9999-4999-8999-999999999999/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-39.819}'

curl -s -i -X POST "http://localhost:3001/api/misiones/99999999-9999-4999-8999-999999999999/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>" \
  -H "Content-Type: application/json" \
  -d '{bad-json'
```

**Respuestas HTTP/JSON observadas:**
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
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"El cuerpo de la petición no es un JSON válido."}
```

#### Caso 6: Misión Inexistente (`404 Not Found`) e Invariantes ICS (`409 Conflict` — `CP-H40-API-13/14/15`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/99999999-9999-4999-8999-999999999999/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>"

curl -s -i -X POST "http://localhost:3001/api/misiones/{id_cuadrilla_no_disponible}/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>"

curl -s -i -X POST "http://localhost:3001/api/misiones/{id_cuadrilla_baja}/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>"

curl -s -i -X POST "http://localhost:3001/api/misiones/{id_incidente_resuelto}/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>"
```

**Respuestas HTTP/JSON observadas:**
```http
HTTP/1.1 404 Not Found
content-type: application/json

{"message":"No se encontró ninguna misión con el identificador proporcionado."}
```
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"La cuadrilla operativa asignada se encuentra en estado 'NO_DISPONIBLE'."}
```
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"La cuadrilla operativa asignada a la misión ha sido desactivada o dada de baja."}
```
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"El incidente asociado no se encuentra en un estado válido para atención (estado actual: 'RESUELTO')."}
```

#### Caso 7: Aceptación Exitosa de Cuadrilla (`200 OK`), Concurrencia (`409 Conflict`) y Aislamiento Socket.io (`CP-H40-API-01/04/05/07`, `BUG-H40-API-03` Corregido)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/e4000000-0000-4000-8000-000000000003/aceptar" \
  -H "Authorization: Bearer <TOKEN_JWT_DELEGADO_CUADRILLA>" \
  -H "Content-Type: application/json" \
  -d '{"latitud":-39.819588,"longitud":-73.245209}'
```

**Respuesta HTTP/JSON (`POST /aceptar` — Petición R1 Ganadora y R2 Concurrente):**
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
      "fechaInicio": "2026-12-05T23:27:48.098Z",
      "actualizadoEn": "2026-12-05T23:27:48.098Z"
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
      "id": "0b8f360d-7f3e-49b5-9d5b-3fa3f2d6679e",
      "misionId": "e4000000-0000-4000-8000-000000000003",
      "hito": "MISION_ACEPTADA",
      "descripcion": "Asignación Aceptada por Cuadrilla",
      "registradoPorId": "00000000-0000-4000-8000-000000000006",
      "latitud": -39.819588,
      "longitud": -73.245209,
      "creadoEn": "2026-12-05T23:27:48.098Z"
    }
  }
}
```
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"La misión no puede ser aceptada porque su estado actual es 'EN_CURSO'. Solo se pueden aceptar misiones en estado 'DESPACHADA'."}
```

**Eventos Socket.io Observados en Vivo (`sockMando` vs. `sockPublico` en Re-Test):**
```text
SOCKET MANDO JOIN encargado ACK: {"ok":true}
SOCKET MANDO EVENTS COUNT: 3
  1) mision:actualizada    -> una única emisión en sala encargado (sin duplicidad)
  2) incidente:actualizado -> una única emisión en sala encargado (sin broadcast global)
  3) cuadrilla:actualizada -> estado "EN_MISION" en sala encargado

SOCKET PUBLICO (UNJOINED) EVENTS COUNT: 0
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos de Prueba Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** La aplicación móvil de cuadrilla (`sgrai-pwa`) debe mostrar la pantalla de solicitud de misión con el detalle del incidente a atender. | `CP-H40-API-06` *(UI en `sgrai-pwa`)* | ⚪ **N/A EN API (SOPORTE OK)** | La vista pertenece a `sgrai-pwa`; el backend expone el listado y detalle mediante `GET /api/misiones` y `GET /api/misiones/{id}` con `misiones:leer` / `misiones:terreno:ejecutar`. |
| **CA-2:** Debe proveer un botón principal y accesible 'Aceptar Asignación'. | *(Alcance Frontend `sgrai-pwa`)* | ⚪ **N/A EN API** | Responsabilidad exclusiva de interfaz de usuario en `sgrai-pwa`. |
| **CA-3:** Al presionar 'Aceptar Asignación', la PWA debe llamar al endpoint `POST /api/misiones/{id}/aceptar`. | `CP-H40-API-01`, `CP-H40-API-02`, `CP-H40-API-12` a `17`, `BUG-H40-API-02` | 🟢 **CUMPLIDO** | Endpoint `POST /api/misiones/{id}/aceptar` extendido para `ATENCION_CUADRILLA`, sincronizado con `develop` y documentado en OpenAPI `v0.13.0` (`id` + `authorization`, sin `x-user-id`). |
| **CA-4:** La API debe ejecutar una transacción atómica: (1) Actualizar `mision.estado` de `DESPACHADA` a `EN_CURSO` fijando `fecha_inicio = CURRENT_TIMESTAMP`, (2) Actualizar `cuadrilla.estado = 'EN_MISION'`, (3) Actualizar `incidente.estado = 'EN_ATENCION'`, y (4) Registrar el hito 'Asignación Aceptada por Cuadrilla' en `mision_hito`. | `CP-H40-API-03`, `CP-H40-API-06`, `CP-H40-API-07`, `CP-H40-API-15`, `BUG-H40-API-04` | 🟢 **CUMPLIDO** | Transacción ACID verificada con bloqueo pesimista `FOR UPDATE OF mision`, validación `!cuadrillaActualizada` ante desactivación concurrente (`409` con rollback verificado en PostgreSQL) e hito `MISION_ACEPTADA` único. |
| **CA-5:** El sistema debe emitir la notificación WebSocket `incidente:actualizado` y `mision:actualizada` al Centro de Mando. | `CP-H40-API-04`, `CP-H40-API-05`, `CP-H40-API-16`, `BUG-H40-API-03` | 🟢 **CUMPLIDO** | Emisión segmentada mediante `emitirEventoASalas` hacia salas autorizadas (`sala:encargados`, `encargado`, `mapa`), `3` eventos únicos en cliente autenticado y `0` eventos en clientes no suscritos. |
| **CA-6:** La PWA debe cambiar a la pantalla de misión activa en terreno habilitando el registro de llegada y reportes. | `CP-H40-API-01`, `CP-H40-API-02` *(UI en `sgrai-pwa`)* | ⚪ **N/A EN API (SOPORTE OK)** | El backend entrega `data.mision.estado = "EN_CURSO"`, `fechaInicio` y `data.incidente.estado = "EN_ATENCION"` para habilitar la transición en `sgrai-pwa`. |
| **CA-7:** El endpoint debe requerir el permiso RBAC `misiones:terreno:ejecutar`. | `CP-H40-API-08`, `CP-H40-API-09`, `CP-H40-API-10`, `CP-H40-API-11`, `BUG-H40-API-01`, `BUG-H40-API-02` | 🟢 **CUMPLIDO** | Validación estricta de `misiones:terreno:ejecutar` (cuadrillas) y `misiones:terreno:verificar` (patrullas) evaluada antes de comprobar asignación, con guarda `NODE_ENV !== "production"` para `x-user-id` y aislamiento horizontal entre cuadrillas. |

# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-86 — Resolución Formal de Incidentes como RESUELTO (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Incidentes / Tablero Kanban (`sgrai-api` — `PATCH /api/incidentes/[id]`).  
> **Historia de Usuario:** HU-86 — *"Como Encargado Quiero declarar formalmente un incidente como resuelto en el tablero Kanban una vez atendida la emergencia. Para cerrar el ciclo operativo del incidente, confirmar el retorno seguro de los equipos de terreno y archivar el caso en las estadísticas comunales."*  
> **Desarrollador Asignado:** Jonagu1  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/H86-resolucion-formal-de-incidentes-resueltos`  
> **Commits Evaluados en la Rama (Conventional Commits):**  
> * `feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)`  
> * `fix(incidentes): rechazar resolucion de incidentes sin misiones (HU-86)`  
> * `Merge branch 'develop' into feature/H86-resolucion-formal-de-incidentes-resueltos`  
>  
> **Endpoint Principal Auditado:** `PATCH /api/incidentes/{id}` (y verificación cruzada con `GET /api/incidentes`, `GET /api/incidentes/{id}`, `GET /api/incidentes/kpis`, `GET /api/incidentes/avisos/seguimiento/{codigo}`, `GET /openapi.json` y Socket.io).  
> **Fecha de Ejecución de Auditoría:** 13/12/2026 20:41.  
> **Estado de Certificación:** 🔴 **RECHAZADO — NO APTO PARA INTEGRACIÓN (3 Defectos Abiertos: 2 Altos, 1 Medio; 16 Casos Aprobados)**.

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se ejecutó la auditoría técnica integral sobre la rama `feature/H86-resolucion-formal-de-incidentes-resueltos` para validar los criterios de aceptación backend de la historia **HU-86**. La inspección abarcó los 11 archivos modificados respecto a la rama base local, análisis de sincronización e integración frente a `origin/develop` (`git rev-list` y `git merge-tree`), pruebas automatizadas en Vitest (`128/128` archivos / `1299/1299` tests globales; `7/7` archivos / `40/40` tests bajo filtro `-t "HU-86"`), análisis estático ESLint (`0` errores, `0` advertencias), generación de rutas y chequeo de tipos (`npx next typegen && npx tsc --noEmit` con `0` errores), pruebas vivas HTTP/cURL contra `sgrai-api` (`http://localhost:3001`), verificación directa en PostgreSQL 16 + PostGIS (`localhost:5001`), escucha WebSocket en vivo (`Socket.io` sobre salas `sala:encargados`, `encargado`, `mapa` y `supervisor`) y pruebas de concurrencia simultánea (`Promise.all`).

Durante la auditoría se identificaron **3 defectos reales bloqueantes para la integración hacia `develop`**:

1. **`BUG-H86-API-01` (Severidad Alta):** `resolverIncidenteRepo` considera el estado terminal `RECHAZADA` de una misión como misión abierta (`MISIONES_ABIERTAS`). Como `POST /api/misiones/{id}/rechazar` (HU-41 / HU-69) persiste `mision.estado = 'RECHAZADA'` con `fecha_cierre` y no existe transición posterior hacia `CANCELADA` o `COMPLETADA`, todo incidente que haya tenido al menos un rechazo de patrulla o cuadrilla en su ciclo queda bloqueado permanentemente en `EN_ATENCION` sin poder resolverse, incluso tras haberse reasignado y completado las misiones de reemplazo.
2. **`BUG-H86-API-02` (Severidad Alta):** La rama presenta un desfase de **200 commits** frente a `origin/develop` (`200 3`) con **2 conflictos reales de fusión** en `src/app/api/incidentes/[id]/route.ts` y `docs/api/incidentes.md`, conservando una versión obsoleta del handler `GET /api/incidentes/[id]` sin soporte de `incidentes:leer` ni enmascaramiento de PII para `SUPERVISOR` (HU-47) y documentación desactualizada de `401 Unauthorized` (`X-User-Id`).
3. **`BUG-H86-API-03` (Severidad Media):** El registro OpenAPI de `PATCH /api/incidentes/{id}` en `src/lib/openapi/index.ts` omite `required: true` en `request.body`, generando un cuerpo opcional para los clientes tipados, y `src/app/openapi.json/__tests__/route.test.ts` carece de aserciones contractuales para la ruta `PATCH`.

| Métrica de Calidad | Resultado Auditoría (13/12/2026) | Observaciones Técnicas |
|---|:---:|---|
| **Total de Casos de Prueba en Matriz** | **19** | 3 Defectos Abiertos (`BUG-H86-API-01` a `03`) + 16 Casos Funcionales, Seguridad/RBAC, ICS, BD, WebSocket, Concurrencia y Automatización (`CP-H86-API-01` a `16`) |
| **Casos Aprobados (`APROBADO`)** | **16** | Cobertura funcional, RBAC, validaciones Zod, persistencia `fecha_cierre`, KPIs, seguimiento ciudadano, Socket.io y concurrencia `FOR UPDATE` |
| **Defectos Abiertos (`ABIERTO`)** | **3** | 2 defectos de severidad **Alta** (`BUG-H86-API-01`, `BUG-H86-API-02`) y 1 de severidad **Media** (`BUG-H86-API-03`) |
| **Casos Bloqueados (`BLOQUEADO`)** | **0** | PostgreSQL 16 + PostGIS (`:5001`), Redis (`:6001`) y `sgrai-api` (`:3001`) operativos |
| **Tasa de Aprobación Actual (% Pass)** | **84.2%** | Condicionada a la subsanación de los 3 defectos antes del merge a `develop` |
| **Suite Directa HU-86 (`-t "HU-86"`)** | **40/40 tests pass** | 7 archivos ejecutados y 121 omitidos (1259 tests omitidos) en `9.68s` |
| **Suite Focalizada (`route` + `service` + `repo` + `openapi` + `socket`)** | **30/30 tests pass** | 5 archivos (`9` repo, `3` service, `13` route `[id]`, `1` OpenAPI, `4` socket-rooms) en `1.38s` |
| **Suite Global del Repositorio (`npm test`)** | **1299/1299 tests pass** | 128 archivos ejecutados en `13.57s` |
| **ESLint (`npm run lint`) y Tipos (`next typegen && tsc --noEmit`)** | **0 errors / 0 warnings** | Exige ejecutar `npx next typegen` previamente cuando existen tipos residuales de otra rama en `.next/types/` |
| **Integración con `origin/develop`** | 🔴 **200 atrás / 2 conflictos** | Conflictos en `src/app/api/incidentes/[id]/route.ts` y `docs/api/incidentes.md` |

---

## 2. Registro Técnico de Defectos Detectados

### `BUG-H86-API-01`: Bloqueo Permanente de Resolución (`409 MISIONES_ABIERTAS`) ante Misiones Históricas en Estado `RECHAZADA`
* **Severidad:** **ALTA** (Regla de Negocio ICS / Bloqueo Operativo Irreversible en Tablero Kanban).
* **Estado:** 🔴 **`ABIERTO`** *(Re-Test pendiente)*.
* **Archivos Afectados:**
  * `src/modules/incidentes/resolucion-incidente.repository.ts` (Líneas 19–22 y 83–117)
  * `src/lib/openapi/index.ts` (Línea 1090)
  * `docs/api/incidentes.md` (Líneas 63 y 96)
  * `src/modules/incidentes/__tests__/resolucion-incidente.repository.test.ts`
* **Descripción Técnica del Defecto:**  
  La función `misionEstaCerrada()` solo reconoce los estados `"COMPLETADA"` y `"CANCELADA"`. Al filtrar `!misionEstaCerrada(mision.estado)`, cualquier misión en estado `"RECHAZADA"` queda clasificada dentro de `misionesAbiertas` y provoca el rechazo `409 Conflict` (`codigo: "MISIONES_ABIERTAS"`). Sin embargo, en el flujo operativo de SGRAI (`HU-41` y `HU-69` — `POST /api/misiones/{id}/rechazar` en `src/modules/misiones/mision.repository.ts`), cuando una patrulla verificadora o una cuadrilla rechaza una asignación con justificación obligatoria, esa fila `mision` transiciona de forma terminal e inmutable a `'RECHAZADA'` con `fecha_cierre = CURRENT_TIMESTAMP`, liberando la unidad y retornando el incidente para reasignar una nueva unidad (creando una nueva fila `mision`). No existe ningún endpoint en `sgrai-api` para mutar una misión `'RECHAZADA'` hacia `'CANCELADA'` o `'COMPLETADA'`.
* **Comportamiento Actual vs. Esperado:**  
  * **Actual:** En un incidente `EN_ATENCION` con historial de rechazo previo (`MIS-QA86-05` `RECHAZADA` + `MIS-QA86-06` `COMPLETADA` + `MIS-QA86-07` `RECHAZADA` + `MIS-QA86-08` `COMPLETADA`), aunque `GET /api/incidentes` ya reporta `faenasCuadrillaCompletadas: true`, `PATCH /api/incidentes/{id}` responde `409 Conflict` (`MISIONES_ABIERTAS`) citando las misiones `RECHAZADA`, dejando el incidente permanentemente atrapado en `EN_ATENCION`.
  * **Esperado:** Solo las misiones activas/pendientes (`PLANIFICADA`, `DESPACHADA`, `EN_CURSO`) deben impedir la resolución (`409 MISIONES_ABIERTAS`). Una misión histórica `RECHAZADA` es un estado terminal cerrado de asignación y no debe bloquear la resolución cuando las misiones activas/reemplazantes hayan finalizado (`COMPLETADA` o `CANCELADA`), validando a la vez que exista al menos una misión efectiva en `COMPLETADA` o `CANCELADA` (evitando resolver un incidente cuyas únicas misiones hayan sido todas `RECHAZADA`).
* **Evidencia Real Obtenida:**  
  `PATCH /api/incidentes/{id}` sobre `INC-CURL-8603` (con `MIS-CURL-8603` en `RECHAZADA` y `MIS-CURL-8604` en `COMPLETADA`) retornó `HTTP/1.1 409 Conflict`:
  ```json
  {"message":"No es posible declarar el incidente como RESUELTO: existen misiones tácticas abiertas (MIS-CURL-8603 (RECHAZADA)). Todas las misiones deben estar COMPLETADA o CANCELADA.","codigo":"MISIONES_ABIERTAS","details":{"misionesAbiertas":[{"id":"86100000-0000-4000-8000-000000000003","codigo":"MIS-CURL-8603","estado":"RECHAZADA","tipoMision":"ATENCION_CUADRILLA"}]}}
  ```

---

### `BUG-H86-API-02`: Desfase de 200 Commits frente a `origin/develop`, 2 Conflictos de Fusión y Regresión de HU-47 (`incidentes:leer` + Enmascaramiento PII)
* **Severidad:** **ALTA** (Bloqueo de Integración Gitflow, Conflictos de Merge y Regresión Funcional/Seguridad en `GET /api/incidentes/[id]`).
* **Estado:** 🔴 **`ABIERTO`** *(Re-Test pendiente)*.
* **Archivos Afectados:**
  * `src/app/api/incidentes/[id]/route.ts` (Líneas 1–70)
  * `src/app/api/incidentes/[id]/__tests__/route.test.ts` (Líneas 1–158)
  * `docs/api/incidentes.md` (Líneas 17, 59–66, 89, 96, 105–106, 126, 158–206)
* **Descripción Técnica del Defecto:**  
  1. `git rev-list --left-right --count origin/develop...HEAD` arroja `200 3` (200 commits por detrás de `origin/develop`).
  2. `git merge-tree --write-tree origin/develop HEAD` detecta conflictos de contenido en `src/app/api/incidentes/[id]/route.ts` y `docs/api/incidentes.md`.
  3. En `origin/develop`, `HU-47` actualizó `GET /api/incidentes/[id]` para utilizar `verificarAlgunPermiso(usuarioId, [PERMISO_KANBAN_INCIDENTES, PERMISO_LEER_INCIDENTES])` y pasar `{ enmascararPii: true }` cuando el usuario es de solo lectura (`SUPERVISOR`). La rama `feature/H86` conserva el código anterior de `GET` (exige únicamente `incidentes:kanban` y no enmascara PII).
  4. En `docs/api/incidentes.md`, se entra en conflicto con las secciones de `HU-25`, `HU-44` y `HU-47`, manteniendo además el texto obsoleto de `401 Unauthorized` (`Cabecera X-User-Id ausente...`) cuando el endpoint ya opera exclusivamente con `Authorization: Bearer <token>`.
* **Evidencia Real Obtenida:**  
  Salida de `git merge-tree --write-tree origin/develop HEAD`:
  ```text
  Auto-fusionando docs/api/incidentes.md
  CONFLICTO (contenido): Conflicto de fusión en docs/api/incidentes.md
  Auto-fusionando src/app/api/incidentes/[id]/route.ts
  CONFLICTO (contenido): Conflicto de fusión en src/app/api/incidentes/[id]/route.ts
  ```

---

### `BUG-H86-API-03`: Omisión de `requestBody.required: true` en Especificación OpenAPI 3.0 de `PATCH /api/incidentes/{id}` y Falta de Cobertura en Test de Contrato
* **Severidad:** **MEDIA** (Contrato OpenAPI 3.0 para Clientes Generados `sgrai-web` / `sgrai-pwa`).
* **Estado:** 🔴 **`ABIERTO`** *(Re-Test pendiente)*.
* **Archivos Afectados:**
  * `src/lib/openapi/index.ts` (Líneas 1094–1103)
  * `src/app/openapi.json/__tests__/route.test.ts` (Líneas 172–174)
* **Descripción Técnica del Defecto:**  
  El registro `registry.registerPath` de `PATCH /api/incidentes/{id}` define `request.body` sin la propiedad `required: true`. En `GET /openapi.json`, `paths["/api/incidentes/{id}"].patch.requestBody` carece de `"required": true`, haciendo que la generación automática de tipos en `sgrai-web` trate el cuerpo JSON como opcional aun cuando el Route Handler devuelve `400 Bad Request` ante su ausencia o invalidez. Además, `src/app/openapi.json/__tests__/route.test.ts` no valida la existencia del método `patch`, su seguridad `BearerAuth`, `requestBody.required` ni los esquemas `ResolverIncidenteInput`, `ResolverIncidenteResponse` y `ResolverIncidenteConflicto`.
* **Evidencia Real Obtenida:**  
  Inspección directa de `GET http://localhost:3001/openapi.json`:
  ```json
  "requestBody": {
    "description": "Estado terminal al que se desea transicionar el incidente",
    "content": {
      "application/json": {
        "schema": { "$ref": "#/components/schemas/ResolverIncidenteInput" }
      }
    }
  }
  ```

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H86-API-01` | Bloqueo permanente de resolución (`409 MISIONES_ABIERTAS`) ante misiones históricas en estado `RECHAZADA` | Regla de Negocio ICS / Regresión | Repositorio / Endpoint | Alta | Incidente `EN_ATENCION` con misión previa `RECHAZADA` (`fecha_cierre` poblada) y misiones de reemplazo `COMPLETADA` | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` y JWT `ENCARGADO` sobre `INC-QA86-REC` e `INC-CURL-8603` | `HTTP 200 OK` permitiendo resolver al no existir misiones activas (`PLANIFICADA`, `DESPACHADA`, `EN_CURSO`) | `HTTP 409 Conflict` (`MISIONES_ABIERTAS`) listando `MIS-QA86-05 (RECHAZADA)` y `MIS-QA86-07 (RECHAZADA)`, pese a `faenasCuadrillaCompletadas: true` | ABIERTO | 13/12/2026 20:40 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H86-API-02` | Desfase de 200 commits frente a `origin/develop`, 2 conflictos de fusión y regresión de `HU-47` en `GET /api/incidentes/[id]` | Integración / Seguridad RBAC | Control de Versiones / Route | Alta | Rama `feature/H86-resolucion-formal-de-incidentes-resueltos` comparada con `origin/develop` | `git rev-list --left-right --count origin/develop...HEAD` y `git merge-tree --write-tree origin/develop HEAD` | `0` commits de atraso, `0` conflictos de fusión y preservación de `incidentes:leer` + `enmascararPii` en `GET` | `200 3` contra `origin/develop` y conflictos en `src/app/api/incidentes/[id]/route.ts` y `docs/api/incidentes.md` | ABIERTO | 13/12/2026 20:41 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H86-API-03` | Omisión de `requestBody.required: true` en OpenAPI 3.0 para `PATCH /api/incidentes/{id}` y falta de test contractual | Contrato API / OpenAPI | Especificación OpenAPI | Media | Servidor activo en `:3001` y suite `src/app/openapi.json/__tests__/route.test.ts` | `GET /openapi.json` inspeccionando `paths["/api/incidentes/{id}"].patch.requestBody` | `requestBody.required === true` y aserciones contractuales en `route.test.ts` | `requestBody.required` ausente (`undefined`) en `/openapi.json` y sin cobertura para `.patch` en `route.test.ts` | ABIERTO | 13/12/2026 20:38 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H86-API-01` | Rechazo de petición sin token JWT (`401 Unauthorized`) y bloqueo de suplantación mediante cabecera `x-user-id` | Seguridad / Autenticación | Endpoint / Route Handler | Crítica | Servidor activo y petición sin cabecera `Authorization: Bearer` (incluyendo prueba con `x-user-id` de Admin) | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` sin `Authorization` y con `-H "x-user-id: 00000000-...-0001"` | `HTTP 401 Unauthorized` rechazando peticiones anónimas y descartando `x-user-id` | `HTTP/1.1 401 Unauthorized`: `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}` en ambos casos | APROBADO | 13/12/2026 20:40 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-02` | Rechazo ante token JWT malformado o inválido (`401 Unauthorized`) | Seguridad / Autenticación | Endpoint / Guard JWT | Crítica | Servidor activo y token Bearer adulterado | `PATCH /api/incidentes/{id}` con `-H "Authorization: Bearer invalid.jwt.token"` | `HTTP 401 Unauthorized` indicando token inválido o expirado | `HTTP/1.1 401 Unauthorized`: `{"message":"Token de sesión inválido o expirado."}` | APROBADO | 13/12/2026 20:40 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-03` | Rechazo RBAC (`403 Forbidden`) para perfiles sin permiso `incidentes:kanban` (`SUPERVISOR`, `CALL_CENTER`, `PATRULLA`, `DELEGADO`) | Seguridad / RBAC | Endpoint / Auth | Crítica | Usuarios reales autenticados sin `incidentes:kanban` (`supervisor@valdivia.cl` posee solo `incidentes:leer`) | `PATCH /api/incidentes/{id}` con `Authorization: Bearer <TOKEN_ROL>` para los 4 roles no habilitados | `HTTP 403 Forbidden` citando ausencia del permiso `incidentes:kanban` | `HTTP/1.1 403 Forbidden`: `{"message":"No cuenta con el permiso requerido: incidentes:kanban"}` en los 4 perfiles | APROBADO | 13/12/2026 20:40 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-04` | Autorización exitosa para perfiles `ENCARGADO` (`incidentes:kanban`) y `ADMIN` (`200 OK`) | Seguridad / RBAC | Endpoint / Integración | Crítica | Incidentes `INC-QA86-OK1` e `INC-QA86-ADM` en `EN_ATENCION` con misiones `COMPLETADA` | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` usando JWT de `encargado@valdivia.cl` y `admin@valdivia.cl` | `HTTP 200 OK` resolviendo el incidente para ambos perfiles autorizados | `HTTP/1.1 200 OK` en ambos casos con `data.estado: "RESUELTO"` y `fechaCierre` ISO 8601 | APROBADO | 13/12/2026 20:40 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-05` | Rechazo ante identificador de incidente con formato no UUID (`400 Bad Request`) | Validación / Contrato | Route Handler / Zod | Media | JWT válido de `encargado@valdivia.cl` | `PATCH /api/incidentes/no-es-uuid` con `{"estado":"RESUELTO"}` | `HTTP 400 Bad Request` reportando identificador UUID inválido | `HTTP/1.1 400 Bad Request`: `{"message":"El identificador de incidente proporcionado no es un UUID válido."}` | APROBADO | 13/12/2026 20:40 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-06` | Rechazo de JSON malformado, objeto vacío `{}` y `estado` distinto de `RESUELTO` (`400 Bad Request`) | Validación / Esquema Zod | Route Handler / Schema | Alta | JWT válido de `encargado@valdivia.cl` | Payloads `{malformed`, `{}` y `{"estado":"EN_ATENCION"}` hacia `PATCH /api/incidentes/{id}` | `HTTP 400 Bad Request` detallando error de parseo JSON o arreglo `errors` sobre `estado` | `HTTP/1.1 400 Bad Request` en los 3 casos con arreglo `errors` (`campo: "estado"`) y mensaje de JSON inválido | APROBADO | 13/12/2026 20:40 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-07` | Rechazo por incidente inexistente en base de datos (`404 Not Found`) | Dominio / Persistencia | Endpoint / Repositorio | Media | JWT válido de `encargado@valdivia.cl` y UUID v4 no registrado | `PATCH /api/incidentes/99999999-9999-4999-8999-999999999999` con `{"estado":"RESUELTO"}` | `HTTP 404 Not Found` sin mutaciones en base de datos | `HTTP/1.1 404 Not Found`: `{"message":"No se encontró ningún incidente con el identificador proporcionado."}` | APROBADO | 13/12/2026 20:40 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-08` | Rechazo de transición inválida desde estados `REPORTADO` y `VERIFICANDO` (`409 TRANSICION_INVALIDA`) | Regla de Negocio ICS | Endpoint / Repositorio | Alta | Incidentes `INC-QA86-REP` (`REPORTADO`) e `INC-QA86-VER` (`VERIFICANDO`) | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` y JWT `ENCARGADO` | `HTTP 409 Conflict` con `codigo: "TRANSICION_INVALIDA"` | `HTTP/1.1 409 Conflict` (`codigo: "TRANSICION_INVALIDA"`) indicando que solo puede declararse desde `EN_ATENCION` | APROBADO | 13/12/2026 20:40 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-09` | Rechazo sobre incidentes en estados terminales `RESUELTO` (`INCIDENTE_YA_RESUELTO`) y `NO_ABORDABLE` (`INCIDENTE_CERRADO_NO_ABORDABLE`) | Regla de Negocio ICS | Endpoint / Repositorio | Alta | Incidentes `INC-QA86-RES` (`RESUELTO`) e `INC-QA86-NOA` (`NO_ABORDABLE`) | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` y JWT `ENCARGADO` | `HTTP 409 Conflict` con códigos `INCIDENTE_YA_RESUELTO` e `INCIDENTE_CERRADO_NO_ABORDABLE` | `HTTP/1.1 409 Conflict` con ambos códigos canónicos exactos sin modificar los registros | APROBADO | 13/12/2026 20:40 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-10` | Rechazo cuando un incidente `EN_ATENCION` no posee misiones tácticas registradas (`409 INCIDENTE_SIN_MISIONES`) | Regla de Negocio ICS | Endpoint / Repositorio | Crítica | Incidente `INC-QA86-SIN` en `EN_ATENCION` sin filas asociadas en tabla `mision` | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` y JWT `ENCARGADO` | `HTTP 409 Conflict` con `codigo: "INCIDENTE_SIN_MISIONES"` sin mutar el incidente | `HTTP/1.1 409 Conflict`: `{"message":"...no tiene misiones tácticas asignadas.","codigo":"INCIDENTE_SIN_MISIONES"}` | APROBADO | 13/12/2026 20:40 | - | fix(incidentes): rechazar resolucion de incidentes sin misiones (HU-86) |
| `CP-H86-API-11` | Rechazo cuando existen misiones abiertas (`EN_CURSO`, `DESPACHADA`, `PLANIFICADA`) exponiendo `details.misionesAbiertas` (`409 MISIONES_ABIERTAS`) | Regla de Negocio ICS | Endpoint / Repositorio | Crítica | Incidentes `INC-QA86-CUR` (`COMPLETADA` + `EN_CURSO`) e `INC-QA86-PLD` (`PLANIFICADA` + `DESPACHADA`) | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` y JWT `ENCARGADO` | `HTTP 409 Conflict` (`codigo: "MISIONES_ABIERTAS"`) listando `id`, `codigo`, `estado` y `tipoMision` de cada misión abierta | `HTTP/1.1 409 Conflict` en ambos escenarios detallando exactamente `MIS-QA86-02 (EN_CURSO)` y `MIS-QA86-03 (PLANIFICADA)` + `MIS-QA86-04 (DESPACHADA)` | APROBADO | 13/12/2026 20:40 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-12` | Resolución exitosa (`200 OK`) cuando todas las misiones están `COMPLETADA` o combinación `COMPLETADA` + `CANCELADA` | Funcional / Positiva | Endpoint / Integración | Crítica | Incidentes `INC-QA86-OK1` (`COMPLETADA` + `COMPLETADA`) e `INC-QA86-MIX` (`COMPLETADA` + `CANCELADA`) en `EN_ATENCION` | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` y JWT `ENCARGADO` | `HTTP 200 OK` con `data.estado = "RESUELTO"`, `fechaCierre` y `actualizadoEn` en ISO 8601 | `HTTP/1.1 200 OK` en ambos incidentes con payload completo y timestamps ISO 8601 | APROBADO | 13/12/2026 20:40 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-13` | Persistencia atómica en PostgreSQL (`estado = 'RESUELTO'`, `fecha_cierre`) y coherencia en KPIs, detalle y seguimiento ciudadano | Base de Datos / Integración | BD / Endpoints Lectura | Crítica | Resolución exitosa de `INC-QA86-OK1` (`codigo_seguimiento = 86000010`) | Consulta SQL sobre `incidente`, `GET /api/incidentes/kpis`, `GET /api/incidentes/{id}` y `GET /api/incidentes/avisos/seguimiento/86000010` | `incidente.estado = 'RESUELTO'`, `fecha_cierre` no nula, `kpis.enAtencion` (`8->7`) y `kpis.resueltos` (`1->2`), seguimiento en `Resuelto` | PostgreSQL confirma `fecha_cierre = 2026-12-13T23:40:23.522Z`, KPIs actualizados (`8->7` / `1->2`), detalle con `fechaCierre` y seguimiento ciudadano en `RESUELTO` | APROBADO | 13/12/2026 20:40 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-14` | Emisión en tiempo real de `incidente:actualizado` (`nuevoEstado: 'RESUELTO'`, `fechaCierre`) a salas operativas y tolerancia a fallo Socket/Redis | Tiempo Real / Robustez | Socket.io / Servicio | Alta | Clientes Socket.io autenticados suscritos a `sala:encargados`, `encargado` y `mapa`, más `resolucion-incidente.service.test.ts` | Resolución en vivo de `INC-QA86-OK1` y `npx vitest run src/modules/incidentes/__tests__/resolucion-incidente.service.test.ts` | Recepción de `incidente:actualizado` con `{ id, codigo, nuevoEstado: "RESUELTO", prioridad, fechaCierre, actualizadoEn }` sin abortar HTTP ante fallo Socket | Salas `sala:encargados`, `encargado` y `mapa` recibieron `incidente:actualizado` en vivo en `~15ms` (`2026-12-13T23:40:23.538Z`); `service.test.ts` (`3/3` pass) | APROBADO | 13/12/2026 20:40 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-15` | Control de concurrencia bajo `READ COMMITTED` (`FOR UPDATE`) ante 5 solicitudes simultáneas sobre un mismo incidente | Concurrencia / ACID | Repositorio / BD / Endpoint | Alta | Incidente `INC-QA86-CON` en `EN_ATENCION` con misión `COMPLETADA` | `Promise.all` con 5 peticiones `PATCH /api/incidentes/{id}` simultáneas (`{"estado":"RESUELTO"}`) | Exactamente 1 petición retorna `200 OK` y las 4 restantes retornan `409 Conflict` (`INCIDENTE_YA_RESUELTO`) | `1` respuesta `200 OK` (`2026-12-13T23:40:25.119Z`) y `4` respuestas `409 Conflict` (`INCIDENTE_YA_RESUELTO`) | APROBADO | 13/12/2026 20:40 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-16` | Ejecución de suite Vitest (`-t "HU-86"` y global), ESLint y verificación de tipos TypeScript | Automatización / Calidad Estática | Unit / Service / Route / Repo | Alta | Entorno Node/Vitest/ESLint/Next.js operativo en `sgrai-api` | `npm test -- -t "HU-86"`, `npm test`, `npm run lint` y `npx next typegen && npx tsc --noEmit` | 100% de pruebas aprobadas, `0` errores ESLint y `0` errores TypeScript | `-t "HU-86"`: `40/40` pass (`7` archivos); suite global: `1299/1299` pass (`128` archivos); `eslint`: `0` errores/warnings; `tsc --noEmit`: `0` errores | APROBADO | 13/12/2026 20:41 | - | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H86-API-01	Bloqueo permanente de resolución (409 MISIONES_ABIERTAS) ante misiones históricas en estado RECHAZADA	Regla de Negocio ICS / Regresión	Repositorio / Endpoint	Alta	Incidente EN_ATENCION con misión previa RECHAZADA (fecha_cierre poblada) y misiones de reemplazo COMPLETADA	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} y JWT ENCARGADO sobre INC-QA86-REC e INC-CURL-8603	HTTP 200 OK permitiendo resolver al no existir misiones activas (PLANIFICADA, DESPACHADA, EN_CURSO)	HTTP 409 Conflict (MISIONES_ABIERTAS) listando MIS-QA86-05 (RECHAZADA) y MIS-QA86-07 (RECHAZADA), pese a faenasCuadrillaCompletadas: true	ABIERTO	13/12/2026 20:40	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H86-API-02	Desfase de 200 commits frente a origin/develop, 2 conflictos de fusión y regresión de HU-47 en GET /api/incidentes/[id]	Integración / Seguridad RBAC	Control de Versiones / Route	Alta	Rama feature/H86-resolucion-formal-de-incidentes-resueltos comparada con origin/develop	git rev-list --left-right --count origin/develop...HEAD y git merge-tree --write-tree origin/develop HEAD	0 commits de atraso, 0 conflictos de fusión y preservación de incidentes:leer + enmascararPii en GET	200 3 contra origin/develop y conflictos en src/app/api/incidentes/[id]/route.ts y docs/api/incidentes.md	ABIERTO	13/12/2026 20:41	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H86-API-03	Omisión de requestBody.required: true en OpenAPI 3.0 para PATCH /api/incidentes/{id} y falta de test contractual	Contrato API / OpenAPI	Especificación OpenAPI	Media	Servidor activo en :3001 y suite src/app/openapi.json/__tests__/route.test.ts	GET /openapi.json inspeccionando paths["/api/incidentes/{id}"].patch.requestBody	requestBody.required === true y aserciones contractuales en route.test.ts	requestBody.required ausente (undefined) en /openapi.json y sin cobertura para .patch en route.test.ts	ABIERTO	13/12/2026 20:38	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H86-API-01	Rechazo de petición sin token JWT (401 Unauthorized) y bloqueo de suplantación mediante cabecera x-user-id	Seguridad / Autenticación	Endpoint / Route Handler	Crítica	Servidor activo y petición sin cabecera Authorization: Bearer (incluyendo prueba con x-user-id de Admin)	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} sin Authorization y con -H "x-user-id: 00000000-...-0001"	HTTP 401 Unauthorized rechazando peticiones anónimas y descartando x-user-id	HTTP/1.1 401 Unauthorized: {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."} en ambos casos	APROBADO	13/12/2026 20:40	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-02	Rechazo ante token JWT malformado o inválido (401 Unauthorized)	Seguridad / Autenticación	Endpoint / Guard JWT	Crítica	Servidor activo y token Bearer adulterado	PATCH /api/incidentes/{id} con -H "Authorization: Bearer invalid.jwt.token"	HTTP 401 Unauthorized indicando token inválido o expirado	HTTP/1.1 401 Unauthorized: {"message":"Token de sesión inválido o expirado."}	APROBADO	13/12/2026 20:40	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-03	Rechazo RBAC (403 Forbidden) para perfiles sin permiso incidentes:kanban (SUPERVISOR, CALL_CENTER, PATRULLA, DELEGADO)	Seguridad / RBAC	Endpoint / Auth	Crítica	Usuarios reales autenticados sin incidentes:kanban (supervisor@valdivia.cl posee solo incidentes:leer)	PATCH /api/incidentes/{id} con Authorization: Bearer <TOKEN_ROL> para los 4 roles no habilitados	HTTP 403 Forbidden citando ausencia del permiso incidentes:kanban	HTTP/1.1 403 Forbidden: {"message":"No cuenta con el permiso requerido: incidentes:kanban"} en los 4 perfiles	APROBADO	13/12/2026 20:40	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-04	Autorización exitosa para perfiles ENCARGADO (incidentes:kanban) y ADMIN (200 OK)	Seguridad / RBAC	Endpoint / Integración	Crítica	Incidentes INC-QA86-OK1 e INC-QA86-ADM en EN_ATENCION con misiones COMPLETADA	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} usando JWT de encargado@valdivia.cl y admin@valdivia.cl	HTTP 200 OK resolviendo el incidente para ambos perfiles autorizados	HTTP/1.1 200 OK en ambos casos con data.estado: "RESUELTO" y fechaCierre ISO 8601	APROBADO	13/12/2026 20:40	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-05	Rechazo ante identificador de incidente con formato no UUID (400 Bad Request)	Validación / Contrato	Route Handler / Zod	Media	JWT válido de encargado@valdivia.cl	PATCH /api/incidentes/no-es-uuid con {"estado":"RESUELTO"}	HTTP 400 Bad Request reportando identificador UUID inválido	HTTP/1.1 400 Bad Request: {"message":"El identificador de incidente proporcionado no es un UUID válido."}	APROBADO	13/12/2026 20:40	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-06	Rechazo de JSON malformado, objeto vacío {} y estado distinto de RESUELTO (400 Bad Request)	Validación / Esquema Zod	Route Handler / Schema	Alta	JWT válido de encargado@valdivia.cl	Payloads {malformed, {} y {"estado":"EN_ATENCION"} hacia PATCH /api/incidentes/{id}	HTTP 400 Bad Request detallando error de parseo JSON o arreglo errors sobre estado	HTTP/1.1 400 Bad Request en los 3 casos con arreglo errors (campo: "estado") y mensaje de JSON inválido	APROBADO	13/12/2026 20:40	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-07	Rechazo por incidente inexistente en base de datos (404 Not Found)	Dominio / Persistencia	Endpoint / Repositorio	Media	JWT válido de encargado@valdivia.cl y UUID v4 no registrado	PATCH /api/incidentes/99999999-9999-4999-8999-999999999999 con {"estado":"RESUELTO"}	HTTP 404 Not Found sin mutaciones en base de datos	HTTP/1.1 404 Not Found: {"message":"No se encontró ningún incidente con el identificador proporcionado."}	APROBADO	13/12/2026 20:40	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-08	Rechazo de transición inválida desde estados REPORTADO y VERIFICANDO (409 TRANSICION_INVALIDA)	Regla de Negocio ICS	Endpoint / Repositorio	Alta	Incidentes INC-QA86-REP (REPORTADO) e INC-QA86-VER (VERIFICANDO)	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} y JWT ENCARGADO	HTTP 409 Conflict con codigo: "TRANSICION_INVALIDA"	HTTP/1.1 409 Conflict (codigo: "TRANSICION_INVALIDA") indicando que solo puede declararse desde EN_ATENCION	APROBADO	13/12/2026 20:40	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-09	Rechazo sobre incidentes en estados terminales RESUELTO (INCIDENTE_YA_RESUELTO) y NO_ABORDABLE (INCIDENTE_CERRADO_NO_ABORDABLE)	Regla de Negocio ICS	Endpoint / Repositorio	Alta	Incidentes INC-QA86-RES (RESUELTO) e INC-QA86-NOA (NO_ABORDABLE)	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} y JWT ENCARGADO	HTTP 409 Conflict con códigos INCIDENTE_YA_RESUELTO e INCIDENTE_CERRADO_NO_ABORDABLE	HTTP/1.1 409 Conflict con ambos códigos canónicos exactos sin modificar los registros	APROBADO	13/12/2026 20:40	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-10	Rechazo cuando un incidente EN_ATENCION no posee misiones tácticas registradas (409 INCIDENTE_SIN_MISIONES)	Regla de Negocio ICS	Endpoint / Repositorio	Crítica	Incidente INC-QA86-SIN en EN_ATENCION sin filas asociadas en tabla mision	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} y JWT ENCARGADO	HTTP 409 Conflict con codigo: "INCIDENTE_SIN_MISIONES" sin mutar el incidente	HTTP/1.1 409 Conflict: {"message":"...no tiene misiones tácticas asignadas.","codigo":"INCIDENTE_SIN_MISIONES"}	APROBADO	13/12/2026 20:40	-	fix(incidentes): rechazar resolucion de incidentes sin misiones (HU-86)
CP-H86-API-11	Rechazo cuando existen misiones abiertas (EN_CURSO, DESPACHADA, PLANIFICADA) exponiendo details.misionesAbiertas (409 MISIONES_ABIERTAS)	Regla de Negocio ICS	Endpoint / Repositorio	Crítica	Incidentes INC-QA86-CUR (COMPLETADA + EN_CURSO) e INC-QA86-PLD (PLANIFICADA + DESPACHADA)	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} y JWT ENCARGADO	HTTP 409 Conflict (codigo: "MISIONES_ABIERTAS") listando id, codigo, estado y tipoMision de cada misión abierta	HTTP/1.1 409 Conflict en ambos escenarios detallando exactamente MIS-QA86-02 (EN_CURSO) y MIS-QA86-03 (PLANIFICADA) + MIS-QA86-04 (DESPACHADA)	APROBADO	13/12/2026 20:40	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-12	Resolución exitosa (200 OK) cuando todas las misiones están COMPLETADA o combinación COMPLETADA + CANCELADA	Funcional / Positiva	Endpoint / Integración	Crítica	Incidentes INC-QA86-OK1 (COMPLETADA + COMPLETADA) e INC-QA86-MIX (COMPLETADA + CANCELADA) en EN_ATENCION	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} y JWT ENCARGADO	HTTP 200 OK con data.estado = "RESUELTO", fechaCierre y actualizadoEn en ISO 8601	HTTP/1.1 200 OK en ambos incidentes con payload completo y timestamps ISO 8601	APROBADO	13/12/2026 20:40	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-13	Persistencia atómica en PostgreSQL (estado = 'RESUELTO', fecha_cierre) y coherencia en KPIs, detalle y seguimiento ciudadano	Base de Datos / Integración	BD / Endpoints Lectura	Crítica	Resolución exitosa de INC-QA86-OK1 (codigo_seguimiento = 86000010)	Consulta SQL sobre incidente, GET /api/incidentes/kpis, GET /api/incidentes/{id} y GET /api/incidentes/avisos/seguimiento/86000010	incidente.estado = 'RESUELTO', fecha_cierre no nula, kpis.enAtencion (8->7) y kpis.resueltos (1->2), seguimiento en Resuelto	PostgreSQL confirma fecha_cierre = 2026-12-13T23:40:23.522Z, KPIs actualizados (8->7 / 1->2), detalle con fechaCierre y seguimiento ciudadano en RESUELTO	APROBADO	13/12/2026 20:40	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-14	Emisión en tiempo real de incidente:actualizado (nuevoEstado: 'RESUELTO', fechaCierre) a salas operativas y tolerancia a fallo Socket/Redis	Tiempo Real / Robustez	Socket.io / Servicio	Alta	Clientes Socket.io autenticados suscritos a sala:encargados, encargado y mapa, más resolucion-incidente.service.test.ts	Resolución en vivo de INC-QA86-OK1 y npx vitest run src/modules/incidentes/__tests__/resolucion-incidente.service.test.ts	Recepción de incidente:actualizado con { id, codigo, nuevoEstado: "RESUELTO", prioridad, fechaCierre, actualizadoEn } sin abortar HTTP ante fallo Socket	Salas sala:encargados, encargado y mapa recibieron incidente:actualizado en vivo en ~15ms (2026-12-13T23:40:23.538Z); service.test.ts (3/3 pass)	APROBADO	13/12/2026 20:40	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-15	Control de concurrencia bajo READ COMMITTED (FOR UPDATE) ante 5 solicitudes simultáneas sobre un mismo incidente	Concurrencia / ACID	Repositorio / BD / Endpoint	Alta	Incidente INC-QA86-CON en EN_ATENCION con misión COMPLETADA	Promise.all con 5 peticiones PATCH /api/incidentes/{id} simultáneas ({"estado":"RESUELTO"})	Exactamente 1 petición retorna 200 OK y las 4 restantes retornan 409 Conflict (INCIDENTE_YA_RESUELTO)	1 respuesta 200 OK (2026-12-13T23:40:25.119Z) y 4 respuestas 409 Conflict (INCIDENTE_YA_RESUELTO)	APROBADO	13/12/2026 20:40	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-16	Ejecución de suite Vitest (-t "HU-86" y global), ESLint y verificación de tipos TypeScript	Automatización / Calidad Estática	Unit / Service / Route / Repo	Alta	Entorno Node/Vitest/ESLint/Next.js operativo en sgrai-api	npm test -- -t "HU-86", npm test, npm run lint y npx next typegen && npx tsc --noEmit	100% de pruebas aprobadas, 0 errores ESLint y 0 errores TypeScript	-t "HU-86": 40/40 pass (7 archivos); suite global: 1299/1299 pass (128 archivos); eslint: 0 errores/warnings; tsc --noEmit: 0 errores	APROBADO	13/12/2026 20:41	-	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables

### 5.1 Verificación de Integración Git (`BUG-H86-API-02`)

```bash
git fetch --all --quiet
git rev-list --left-right --count origin/develop...HEAD
git merge-tree --write-tree origin/develop HEAD
```

**Salida Real Obtenida:**

```text
200	3
ca93c6bda39c6cb21b35eb032adad8edebd2a467
...
Auto-fusionando docs/api/incidentes.md
CONFLICTO (contenido): Conflicto de fusión en docs/api/incidentes.md
Auto-fusionando docs/api/misiones.md
Auto-fusionando src/app/api/incidentes/[id]/__tests__/route.test.ts
Auto-fusionando src/app/api/incidentes/[id]/route.ts
CONFLICTO (contenido): Conflicto de fusión en src/app/api/incidentes/[id]/route.ts
Auto-fusionando src/lib/openapi/index.ts
```

---

### 5.2 Pruebas Automatizadas (Vitest), ESLint y TypeScript (`CP-H86-API-16`)

#### 5.2.1 Ejecución Filtrada por `HU-86`

```bash
npm test -- -t "HU-86"
```

**Salida Real Obtenida:**

```text
 ✓ src/modules/incidentes/__tests__/resolucion-incidente.repository.test.ts (9 tests) 23ms
 ✓ src/modules/misiones/__tests__/mision-reporte.service.test.ts (2 tests) 14ms
 ✓ src/lib/db/migrations/__tests__/056_reporte_verificacion_cierre_y_no_abordable.test.ts (2 tests) 17ms
 (incluye además los bloques HU-86 en route.test.ts y resolucion-incidente.service.test.ts)

 Test Files  7 passed | 121 skipped (128)
      Tests  40 passed | 1259 skipped (1299)
   Duration  9.68s
```

#### 5.2.2 Suite Directa de Módulos Auditados, Suite Global, Lint y Tipado

```bash
npx vitest run \
  src/modules/incidentes/__tests__/resolucion-incidente.repository.test.ts \
  src/modules/incidentes/__tests__/resolucion-incidente.service.test.ts \
  "src/app/api/incidentes/[id]/__tests__/route.test.ts" \
  src/app/openapi.json/__tests__/route.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts

npm test
npm run lint
npx next typegen && npx tsc --noEmit
```

**Salida Real Obtenida:**

```text
# Suite focalizada (5 archivos)
 ✓ src/lib/socket/__tests__/socket-rooms.test.ts (4 tests) 13ms
 ✓ src/modules/incidentes/__tests__/resolucion-incidente.repository.test.ts (9 tests) 11ms
 ✓ src/modules/incidentes/__tests__/resolucion-incidente.service.test.ts (3 tests) 12ms
 ✓ src/app/api/incidentes/[id]/__tests__/route.test.ts (13 tests) 22ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 229ms
 Test Files  5 passed (5) | Tests  30 passed (30) | Duration  1.38s

# Suite global (npm test)
 Test Files  128 passed (128) | Tests  1299 passed (1299) | Duration  13.57s

# Análisis estático y tipos
eslint               -> exit code 0 (0 errors, 0 warnings)
npx next typegen     -> ✓ Types generated successfully
npx tsc --noEmit     -> exit code 0 (0 errors)
```

---

### 5.3 Verificación HTTP/cURL en Vivo contra `http://localhost:3001` (`CP-H86-API-01` a `CP-H86-API-12` y `BUG-H86-API-01`)

#### 5.3.1 Obtención de Tokens JWT Institucionales

```bash
TOKEN_ENCARGADO=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.data.token)")

TOKEN_SUPERVISOR=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.data.token)")
```

#### 5.3.2 Rechazo sin Autenticación (`401 Unauthorized` — `CP-H86-API-01`)

```bash
curl -s -i -X PATCH "http://localhost:3001/api/incidentes/86000000-0000-4000-8000-000000000001" \
  -H "Content-Type: application/json" \
  -d '{"estado":"RESUELTO"}'
```

**Respuesta Real Obtenida:**

```http
HTTP/1.1 401 Unauthorized
content-type: application/json

{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```

#### 5.3.3 Rechazo RBAC para Rol sin `incidentes:kanban` (`403 Forbidden` — `CP-H86-API-03`)

```bash
curl -s -i -X PATCH "http://localhost:3001/api/incidentes/86000000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer $TOKEN_SUPERVISOR" \
  -H "Content-Type: application/json" \
  -d '{"estado":"RESUELTO"}'
```

**Respuesta Real Obtenida:**

```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"No cuenta con el permiso requerido: incidentes:kanban"}
```

#### 5.3.4 Rechazo por Misión Abierta `EN_CURSO` (`409 Conflict` — `CP-H86-API-11`)

```bash
curl -s -i -X PATCH "http://localhost:3001/api/incidentes/86000000-0000-4000-8000-000000000002" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO" \
  -H "Content-Type: application/json" \
  -d '{"estado":"RESUELTO"}'
```

**Respuesta Real Obtenida:**

```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"No es posible declarar el incidente como RESUELTO: existen misiones tácticas abiertas (MIS-CURL-8602 (EN_CURSO)). Todas las misiones deben estar COMPLETADA o CANCELADA.","codigo":"MISIONES_ABIERTAS","details":{"misionesAbiertas":[{"id":"86100000-0000-4000-8000-000000000002","codigo":"MIS-CURL-8602","estado":"EN_CURSO","tipoMision":"ATENCION_CUADRILLA"}]}}
```

#### 5.3.5 Reproducción en Vivo del Defecto `BUG-H86-API-01` (Misión Histórica `RECHAZADA` + Reemplazo `COMPLETADA`)

```bash
curl -s -i -X PATCH "http://localhost:3001/api/incidentes/86000000-0000-4000-8000-000000000003" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO" \
  -H "Content-Type: application/json" \
  -d '{"estado":"RESUELTO"}'
```

**Respuesta Real Obtenida (Defecto Activo):**

```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"No es posible declarar el incidente como RESUELTO: existen misiones tácticas abiertas (MIS-CURL-8603 (RECHAZADA)). Todas las misiones deben estar COMPLETADA o CANCELADA.","codigo":"MISIONES_ABIERTAS","details":{"misionesAbiertas":[{"id":"86100000-0000-4000-8000-000000000003","codigo":"MIS-CURL-8603","estado":"RECHAZADA","tipoMision":"ATENCION_CUADRILLA"}]}}
```

#### 5.3.6 Resolución Formal Exitosa (`200 OK` — `CP-H86-API-12`)

```bash
curl -s -i -X PATCH "http://localhost:3001/api/incidentes/86000000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO" \
  -H "Content-Type: application/json" \
  -d '{"estado":"RESUELTO"}'
```

**Respuesta Real Obtenida:**

```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Incidente declarado RESUELTO exitosamente.","data":{"id":"86000000-0000-4000-8000-000000000001","codigo":"INC-CURL-8601","estado":"RESUELTO","fechaCierre":"2026-12-13T23:41:03.283Z","actualizadoEn":"2026-12-13T23:41:03.283Z"}}
```

---

### 5.4 Verificación en PostgreSQL, KPIs, Seguimiento Ciudadano, WebSocket y Concurrencia (`CP-H86-API-13` a `CP-H86-API-15`)

1. **PostgreSQL (`incidente` post-resolución de `INC-QA86-OK1`):**
   ```sql
   SELECT id, codigo, estado, fecha_cierre, actualizado_en
   FROM incidente
   WHERE id = '92e9e57e-f667-4b87-8ef3-fb16ed6b2261';
   ```
   Resultado verificado: `estado = 'RESUELTO'`, `fecha_cierre = 2026-12-13T23:40:23.522Z`, `actualizado_en = 2026-12-13T23:40:23.522Z`.

2. **KPIs (`GET /api/incidentes/kpis`) y Seguimiento Ciudadano (`GET /api/incidentes/avisos/seguimiento/86000010`):**
   * KPIs antes: `enAtencion: 8, resueltos: 1` → KPIs después: `enAtencion: 7, resueltos: 2` (`total: 12`, zona horaria `America/Santiago`).
   * Detalle (`GET /api/incidentes/{id}`): `data.estado = "RESUELTO"`, `data.fechaCierre = "2026-12-13T23:40:23.522Z"`.
   * Seguimiento ciudadano: `estado: "RESUELTO"`, `estadoEtiqueta: "Resuelto"`.

3. **Evento WebSocket `incidente:actualizado` en Vivo:**
   Suscripción autenticada vía handshake JWT hacia `ws://localhost:3001/socket.io/?EIO=4&transport=websocket` en salas `sala:encargados`, `encargado` y `mapa`:
   ```json
   {
     "evento": "incidente:actualizado",
     "datos": {
       "id": "92e9e57e-f667-4b87-8ef3-fb16ed6b2261",
       "codigo": "INC-QA86-OK1",
       "nuevoEstado": "RESUELTO",
       "prioridad": "ALTA",
       "fechaCierre": "2026-12-13T23:40:23.522Z",
       "actualizadoEn": "2026-12-13T23:40:23.522Z"
     },
     "emitidoEn": "2026-12-13T23:40:23.537Z"
   }
   ```
   *(Nota de arquitectura observada: la emisión hacia `SALAS_INCIDENTE_ACTUALIZADO = ["sala:encargados", "encargado", "mapa"]` entrega el evento a las 3 salas esperadas por `socket-rooms.test.ts`; no emite hacia la sala `supervisor`, puesto que en `develop` el rol Supervisor recibe la actualización en tiempo real del mapa a través de la sala `mapa`.)*

4. **Prueba de Concurrencia (`5` solicitudes `PATCH` simultáneas sobre `INC-QA86-CON`):**
   * `1` solicitud completó con `HTTP 200 OK` (`fechaCierre: "2026-12-13T23:40:25.119Z"`).
   * `4` solicitudes fueron serializadas por `SELECT ... FOR UPDATE` sobre `incidente` y rechazadas con `HTTP 409 Conflict` (`codigo: "INCIDENTE_YA_RESUELTO"`).

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio de Aceptación (HU-86) | Casos de Prueba Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** En la columna 'En Atención' del tablero Kanban (`/gestion/centro-incidentes`), debe estar habilitada la acción o arrastre a la columna 'Resuelto'. | *(Alcance Frontend `sgrai-web`)* | ⚪ **N/A EN API** | La interacción visual de tarjetas en `/gestion/centro-incidentes` corresponde al repositorio `sgrai-web`. |
| **CA-2:** Validación estricta en backend: el incidente solo puede transicionar a `RESUELTO` si todas las misiones tácticas asignadas (patrullas y cuadrillas) se encuentran en estado `COMPLETADA` o `CANCELADA`. Si existen misiones en curso (`EN_CURSO` o `DESPACHADA`), la API debe rechazar la acción con `409 Conflict`. | `CP-H86-API-08` a `CP-H86-API-12`, `CP-H86-API-15`, `BUG-H86-API-01` | 🔴 **OBSERVADO (`BUG-H86-API-01`)** | El rechazo `409` ante `PLANIFICADA`/`DESPACHADA`/`EN_CURSO` y ausencia de misiones funciona, pero `misionEstaCerrada()` bloquea erróneamente incidentes con misiones históricas en estado terminal `RECHAZADA` (`HU-41`/`HU-69`), impidiendo resolver incidentes reasignados y atendidos. |
| **CA-3:** Al confirmar la resolución, el incidente transiciona a `incidente.estado = 'RESUELTO'` y registra `fecha_cierre = CURRENT_TIMESTAMP`. | `CP-H86-API-12`, `CP-H86-API-13`, `CP-H86-API-15` | 🟢 **CUMPLIDO** | Persistencia transaccional atómica con `FOR UPDATE` verificada en PostgreSQL (`estado = 'RESUELTO'`, `fecha_cierre` y `actualizado_en` poblados), reflejada en Kanban, detalle, KPIs y seguimiento. |
| **CA-4:** El sistema debe emitir la notificación WebSocket `incidente:actualizado` (`{ id, codigo, nuevoEstado: 'RESUELTO' }`) hacia todas las salas operativas. | `CP-H86-API-14` | 🟢 **CUMPLIDO** | Emisión en vivo verificada hacia `sala:encargados`, `encargado` y `mapa` con tolerancia a fallos de Socket/Redis. |
| **CA-5:** El endpoint `PATCH /api/incidentes/{id}` debe requerir permiso `incidentes:kanban`. | `CP-H86-API-01` a `CP-H86-API-04`, `BUG-H86-API-02`, `BUG-H86-API-03` | 🟡 **PARCIAL** | `PATCH` exige JWT Bearer válido y permiso `incidentes:kanban` (`401`/`403` correctos), pero la rama mantiene conflictos con `origin/develop` (`HU-47` en el mismo `route.ts`) y omite `requestBody.required: true` en OpenAPI 3.0. |

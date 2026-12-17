# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-86 — Resolución Formal de Incidentes como RESUELTO (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Incidentes / Tablero Kanban (`sgrai-api` — `PATCH /api/incidentes/[id]`).  
> **Historia de Usuario:** HU-86 — *"Como Encargado Quiero declarar formalmente un incidente como resuelto en el tablero Kanban una vez atendida la emergencia. Para cerrar el ciclo operativo del incidente, confirmar el retorno seguro de los equipos de terreno y archivar el caso en las estadísticas comunales."*  
> **Desarrollador Asignado:** Jonagu1  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/H86-resolucion-formal-de-incidentes-resueltos`  
> **Commits Evaluados en la Rama (Conventional Commits / Merge):**  
> * `feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)`  
> * `fix(incidentes): rechazar resolucion de incidentes sin misiones (HU-86)`  
> * `Merge branch 'develop' into feature/H86-resolucion-formal-de-incidentes-resueltos`  
> * `docs(qa): documentar casos de prueba`  
> * `Merge remote-tracking branch 'origin/develop' into feature/H86-resolucion-formal-de-incidentes-resueltos`  
> * `fix(incidentes): corregir resolucion HU-86 con misiones rechazadas, OpenAPI y salas de unidades`  
>  
> **Endpoint Principal Auditado:** `PATCH /api/incidentes/{id}` (y verificación cruzada con `GET /api/incidentes`, `GET /api/incidentes/{id}`, `GET /api/incidentes/kpis`, `GET /api/incidentes/avisos/seguimiento/{codigo}`, `GET /openapi.json` y Socket.io).  
> **Fecha de Auditoría Inicial:** 13/12/2026 20:41.  
> **Fecha de Re-Test Integral:** 15/12/2026 15:45.  
> **Estado de Certificación:** 🟢 **APROBADO EN RE-TEST — APTO PARA INTEGRACIÓN EN `develop` (3 Defectos Verificados y Corregidos; 18 Casos Aprobados; 0 Defectos Abiertos)**.

---

## 1. Resumen Ejecutivo de Auditoría y Re-Test

Se ejecutó la auditoría técnica inicial (13/12/2026) y el **Re-Test integral (15/12/2026)** sobre la rama `feature/H86-resolucion-formal-de-incidentes-resueltos` para certificar la historia de usuario **HU-86** en `sgrai-api`. El alcance de la verificación posterior a los commits correctivos abarcó los **14 archivos modificados** respecto a `origin/develop`, el análisis de sincronización y fusión sin conflictos frente a `origin/develop` (`0` commits por detrás, `6` por delante, `0` conflictos), las pruebas automatizadas en Vitest (**192/192 archivos / 1751/1751 tests globales aprobados**; **8/8 archivos / 46/46 tests** bajo filtro `-t "HU-86"`; **5/5 archivos / 43/43 tests** en la suite focalizada), análisis estático ESLint (`0` errores, `0` advertencias), chequeo de tipos (`npx next typegen && npx tsc --noEmit` con `0` errores), pruebas vivas HTTP/cURL contra `sgrai-api` (`http://localhost:3001`), verificación directa en PostgreSQL 16 + PostGIS (`localhost:5001`), verificación WebSocket en vivo sobre Socket.io (`sala:encargados`, `encargado`, `mapa`, `patrulla:<id>`, `cuadrilla:<id>` y `supervisor`) y pruebas de concurrencia simultánea (`Promise.all`).

Los **3 defectos bloqueantes** detectados en la auditoría inicial fueron subsanados y verificados en Re-Test:

1. **`BUG-H86-API-01` — `CORREGIDO`:** `resolucion-incidente.repository.ts` separa ahora los estados terminales de misión (`COMPLETADA`, `CANCELADA`, `RECHAZADA`) de las misiones efectivas (`COMPLETADA`, `CANCELADA`). Las misiones activas (`PLANIFICADA`, `DESPACHADA`, `EN_CURSO`) siguen bloqueando con `409 MISIONES_ABIERTAS`; las misiones históricas `RECHAZADA` ya no bloquean cuando existe una misión efectiva cerrada (`200 OK`); y si todas las misiones son `RECHAZADA` sin misión efectiva, la API rechaza con `409 INCIDENTE_SIN_MISIONES_EFECTIVAS`.
2. **`BUG-H86-API-02` — `CORREGIDO`:** Se integró `origin/develop` dejando la rama en `0` commits de atraso (`0\t6`) y **`0` conflictos de fusión** (`git merge-tree --write-tree`), preservando intacta la funcionalidad `HU-47` en `GET /api/incidentes/[id]` (`verificarAlgunPermiso` con `incidentes:kanban` o `incidentes:leer` + enmascaramiento de PII para `SUPERVISOR`), manteniendo `PATCH /api/incidentes/[id]` restringido a `incidentes:kanban` (`403` para `SUPERVISOR`), y actualizando la documentación de autenticación a `Authorization: Bearer <token>`.
3. **`BUG-H86-API-03` — `CORREGIDO`:** Se agregó `required: true` en `request.body` dentro de `src/lib/openapi/index.ts` (verificado en vivo en `GET /openapi.json`) y se incorporaron aserciones contractuales completas para `patch`, `BearerAuth`, `requestBody.required`, `$ref`, respuestas `200..500` y los esquemas `HU-86` en `src/app/openapi.json/__tests__/route.test.ts`.
4. **Cobertura adicional incorporada en la corrección (`5a359cd`):** `resolverIncidenteRepo` recopila `salasUnidad` (`patrulla:{id}`, `cuadrilla:{id}`) y `notificarIncidenteActualizado` emite `incidente:actualizado` tanto a `sala:encargados`, `encargado` y `mapa` como a las salas de las unidades asociadas sin duplicados, validado en `socket-rooms.test.ts` y en pruebas en vivo.

### Resumen Comparativo Auditoría Inicial vs. Re-Test

| Métrica de Calidad | Auditoría Inicial (13/12/2026) | Re-Test Final (15/12/2026) | Observaciones Técnicas |
|---|:---:|:---:|---|
| **Total de Casos en Matriz** | **19** | **21** | 3 Defectos (`BUG-H86-API-01..03`) + 18 Casos Funcionales, RBAC, ICS, BD, WebSocket, Concurrencia y Regresión (`CP-H86-API-01..18`) |
| **Defectos Corregidos / Casos Aprobados** | **16** (`APROBADO`) | **21** (`3 CORREGIDO` + `18 APROBADO`) | Todos los defectos subsanados y todos los casos ejecutados nuevamente tras los commits de corrección |
| **Defectos Abiertos (`ABIERTO`)** | **3** (`2 Alta`, `1 Media`) | **0** | Sin defectos bloqueantes ni medios abiertos |
| **Casos Bloqueados (`BLOQUEADO`)** | **0** | **0** | PostgreSQL 16 + PostGIS (`:5001`), Redis (`:6001`) y `sgrai-api` (`:3001`) operativos |
| **Tasa de Aprobación (% Pass)** | **84.2%** | **100.0%** | Criterios de aceptación backend (`CA-2` a `CA-5`) y regresión verificados al 100% |
| **Suite Directa HU-86 (`-t "HU-86"`)** | `40/40` (`7` archivos) | **46/46 tests pass** | 8 archivos ejecutados, 184 archivos omitidos (1705 tests omitidos) en `11.70s` |
| **Suite Focalizada (5 archivos)** | `30/30` (`5` archivos) | **43/43 tests pass** | Repo (`12`), Service (`3`), Route `[id]` (`15`), Socket (`12`), OpenAPI (`1`) en `2.13s` |
| **Suite Global (`npm test`)** | `1299/1299` (`128` archivos) | **1751/1751 tests pass** | 192 archivos ejecutados en `11.71s`, `0` fallos, `0` omitidos en ejecución global |
| **ESLint (`npm run lint`) y Tipado (`tsc`)** | `0 errors / 0 warnings` | **0 errors / 0 warnings** | `npx next typegen && npx tsc --noEmit` con código de salida `0` |
| **Integración con `origin/develop`** | 🔴 `200 atrás / 2 conflictos` | 🟢 **0 atrás / 0 conflictos** | `git rev-list` = `0\t6`; `git merge-tree --write-tree` exitoso (`0` conflictos) |

> **Observación Documental No Bloqueante (Severidad Baja):** En `docs/api/incidentes.md`, las líneas `91`, `98` y `170` reflejan correctamente que las misiones terminales en estado `RECHAZADA` no bloquean la resolución cuando existe una misión efectiva cerrada; sin embargo, el párrafo heredado en la línea `63` (sección *Reglas de Negocio*) aún enumera `"PLANIFICADA, DESPACHADA, EN_CURSO o RECHAZADA"` en la lista de bloqueo `409 Conflict`, y los comentarios JSDoc de cabecera en `src/app/api/incidentes/[id]/route.ts` (línea `95`) y `src/modules/incidentes/resolucion-incidente.repository.ts` (líneas `42–43`) mencionan únicamente `COMPLETADA o CANCELADA` sin aludir al caso `RECHAZADA`. Esta inconsistencia textual menor no impacta el comportamiento del endpoint, el esquema OpenAPI ni las pruebas automatizadas, y se recomienda alinearla en un commit de limpieza documental.

---

## 2. Registro Técnico de Defectos (Ciclo Auditoría -> Re-Test)

### `BUG-H86-API-01`: Bloqueo Permanente de Resolución (`409 MISIONES_ABIERTAS`) ante Misiones Históricas en Estado `RECHAZADA`
* **Severidad:** **ALTA** (Regla de Negocio ICS / Bloqueo Operativo Irreversible en Tablero Kanban).
* **Estado:** 🟢 **`CORREGIDO`** *(Verificado en Re-Test el 15/12/2026)*.
* **Archivos Modificados en Fix:**
  * `src/modules/incidentes/resolucion-incidente.repository.ts`
  * `src/lib/openapi/index.ts`
  * `docs/api/incidentes.md` (líneas `91`, `98` y `170`)
  * `src/modules/incidentes/__tests__/resolucion-incidente.repository.test.ts`
* **Causa Raíz Inicial y Corrección Aplicada:**  
  En la versión inicial, `misionEstaCerrada()` reconocía únicamente `COMPLETADA` y `CANCELADA`, clasificando misiones terminales históricas en estado `RECHAZADA` (`HU-41` / `HU-69`) dentro de `misionesAbiertas` (`409 MISIONES_ABIERTAS`). En el commit `fix(incidentes): corregir resolucion HU-86 con misiones rechazadas, OpenAPI y salas de unidades`, se introdujeron `ESTADOS_MISION_TERMINALES` (`COMPLETADA`, `CANCELADA`, `RECHAZADA`) y `ESTADOS_MISION_EFECTIVOS` (`COMPLETADA`, `CANCELADA`), permitiendo resolver cuando existen rechazos previos junto con al menos una misión efectiva cerrada (`COMPLETADA` o `CANCELADA`), y rechazando con `409 INCIDENTE_SIN_MISIONES_EFECTIVAS` cuando todas las misiones son `RECHAZADA`.
* **Evidencia Real Obtenida en Re-Test (15/12/2026):**  
  1. Sobre `INC-QA86R-REC` (misiones `RECHAZADA` + `COMPLETADA` + `RECHAZADA` + `COMPLETADA`) e `INC-CURL-86R1` (`RECHAZADA` + `COMPLETADA`), `PATCH /api/incidentes/{id}` respondió `HTTP/1.1 200 OK` (`fechaCierre: "2026-12-15T18:44:11.866Z"` y `"2026-12-15T18:44:37.134Z"`).
  2. Sobre `INC-QA86R-RON` e `INC-CURL-86R2` (`RECHAZADA` únicamente), respondió `HTTP/1.1 409 Conflict` (`codigo: "INCIDENTE_SIN_MISIONES_EFECTIVAS"`).
  3. Sobre `INC-QA86R-RDE` (`RECHAZADA` + `DESPACHADA`), respondió `HTTP/1.1 409 Conflict` (`codigo: "MISIONES_ABIERTAS"`) listando exclusivamente `MIS-QA86R-07 (DESPACHADA)`.

---

### `BUG-H86-API-02`: Desfase de 200 Commits frente a `origin/develop`, 2 Conflictos de Fusión y Regresión de HU-47 (`incidentes:leer` + Enmascaramiento PII)
* **Severidad:** **ALTA** (Bloqueo de Integración Gitflow, Conflictos de Merge y Regresión Funcional/Seguridad en `GET /api/incidentes/[id]`).
* **Estado:** 🟢 **`CORREGIDO`** *(Verificado en Re-Test el 15/12/2026)*.
* **Archivos Verificados en Fix:**
  * `src/app/api/incidentes/[id]/route.ts`
  * `src/app/api/incidentes/[id]/__tests__/route.test.ts`
  * `docs/api/incidentes.md`
* **Causa Raíz Inicial y Corrección Aplicada:**  
  La rama acumulaba `200` commits de desfase con `origin/develop`, `2` conflictos en `src/app/api/incidentes/[id]/route.ts` y `docs/api/incidentes.md`, y carecía de la lógica `HU-47` (`verificarAlgunPermiso` + `enmascararPii`) en `GET`. El commit `Merge remote-tracking branch 'origin/develop' into feature/H86-resolucion-formal-de-incidentes-resueltos` (complementado por el commit de ajuste posterior) sincronizó completamente la rama y unificó `GET` (HU-47) con `PATCH` (HU-86).
* **Evidencia Real Obtenida en Re-Test (15/12/2026):**  
  1. `git rev-list --left-right --count origin/develop...HEAD` retornó `0	6` y `git merge-tree --write-tree origin/develop HEAD` finalizó con código `0` y árbol `27ae08fc3cb6c311f60b704e5f45b74cd7063082` sin conflictos.
  2. `GET /api/incidentes/{id}` con JWT de `supervisor@valdivia.cl` (`incidentes:leer`) respondió `HTTP/1.1 200 OK` con PII enmascarada (`informante.rut: "12.***.***-5"`, `informante.telefono: "+56 9 **** 2233"`), mientras que `PATCH` con el mismo token respondió `403 Forbidden`.

---

### `BUG-H86-API-03`: Omisión de `requestBody.required: true` en Especificación OpenAPI 3.0 de `PATCH /api/incidentes/{id}` y Falta de Cobertura en Test de Contrato
* **Severidad:** **MEDIA** (Contrato OpenAPI 3.0 para Clientes Generados `sgrai-web` / `sgrai-pwa`).
* **Estado:** 🟢 **`CORREGIDO`** *(Verificado en Re-Test el 15/12/2026)*.
* **Archivos Modificados en Fix:**
  * `src/lib/openapi/index.ts`
  * `src/app/openapi.json/__tests__/route.test.ts`
* **Causa Raíz Inicial y Corrección Aplicada:**  
  En `registry.registerPath` para `PATCH /api/incidentes/{id}`, `request.body` omitía `required: true` y el test contractual `src/app/openapi.json/__tests__/route.test.ts` no validaba la operación `.patch`. El commit `fix(incidentes): corregir resolucion HU-86 con misiones rechazadas, OpenAPI y salas de unidades` añadió `required: true` y aserciones contractuales sobre seguridad `BearerAuth`, `requestBody.required`, códigos de respuesta y esquemas.
* **Evidencia Real Obtenida en Re-Test (15/12/2026):**  
  `GET http://localhost:3001/openapi.json` (`paths["/api/incidentes/{id}"].patch`) retorna `"requestBody": { "required": true, ... }` y `src/app/openapi.json/__tests__/route.test.ts` supera todas las aserciones (`1/1` pass).

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H86-API-01` | Bloqueo permanente de resolución (`409 MISIONES_ABIERTAS`) ante misiones históricas en estado `RECHAZADA` | Regla de Negocio ICS / Regresión | Repositorio / Endpoint | Alta | Incidente `EN_ATENCION` con misión previa `RECHAZADA` (`fecha_cierre` poblada) y misiones de reemplazo `COMPLETADA` | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` y JWT `ENCARGADO` sobre `INC-QA86R-REC` e `INC-CURL-86R1` | `HTTP 200 OK` permitiendo resolver al no existir misiones activas (`PLANIFICADA`, `DESPACHADA`, `EN_CURSO`) y existir misión efectiva cerrada | Re-Test exitoso: `HTTP/1.1 200 OK` en `INC-QA86R-REC` (`2026-12-15T18:44:11.866Z`) e `INC-CURL-86R1` (`2026-12-15T18:44:37.134Z`) | CORREGIDO | 13/12/2026 20:40 | 15/12/2026 15:44 | fix(incidentes): corregir resolucion HU-86 con misiones rechazadas, OpenAPI y salas de unidades |
| `BUG-H86-API-02` | Desfase de 200 commits frente a `origin/develop`, 2 conflictos de fusión y regresión de `HU-47` en `GET /api/incidentes/[id]` | Integración / Seguridad RBAC | Control de Versiones / Route | Alta | Rama `feature/H86-resolucion-formal-de-incidentes-resueltos` comparada con `origin/develop` | `git rev-list --left-right --count origin/develop...HEAD`, `git merge-tree --write-tree origin/develop HEAD` y `GET` con JWT `SUPERVISOR` | `0` commits de atraso, `0` conflictos de fusión y preservación de `incidentes:leer` + `enmascararPii` en `GET` | Re-Test exitoso: `0 6` frente a `origin/develop`, `0` conflictos (`27ae08fc...`) y `GET` devuelve `200 OK` con PII enmascarada para `SUPERVISOR` | CORREGIDO | 13/12/2026 20:41 | 15/12/2026 15:44 | Merge remote-tracking branch 'origin/develop' into feature/H86-resolucion-formal-de-incidentes-resueltos |
| `BUG-H86-API-03` | Omisión de `requestBody.required: true` en OpenAPI 3.0 para `PATCH /api/incidentes/{id}` y falta de test contractual | Contrato API / OpenAPI | Especificación OpenAPI | Media | Servidor activo en `:3001` y suite `src/app/openapi.json/__tests__/route.test.ts` | `GET /openapi.json` inspeccionando `paths["/api/incidentes/{id}"].patch.requestBody` | `requestBody.required === true` y aserciones contractuales en `route.test.ts` | Re-Test exitoso: `requestBodyRequired === true` en `/openapi.json`, `security: [{"BearerAuth":[]}]` y `route.test.ts` `1/1` pass | CORREGIDO | 13/12/2026 20:38 | 15/12/2026 15:44 | fix(incidentes): corregir resolucion HU-86 con misiones rechazadas, OpenAPI y salas de unidades |
| `CP-H86-API-01` | Rechazo de petición sin token JWT (`401 Unauthorized`) y bloqueo de suplantación mediante cabecera `x-user-id` | Seguridad / Autenticación | Endpoint / Route Handler | Crítica | Servidor activo y petición sin cabecera `Authorization: Bearer` (incluyendo prueba con `x-user-id` de Admin) | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` sin `Authorization` y con `-H "x-user-id: 00000000-...-0001"` | `HTTP 401 Unauthorized` rechazando peticiones anónimas y descartando `x-user-id` | `HTTP/1.1 401 Unauthorized`: `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}` en ambos casos | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-02` | Rechazo ante token JWT malformado o inválido (`401 Unauthorized`) | Seguridad / Autenticación | Endpoint / Guard JWT | Crítica | Servidor activo y token Bearer adulterado | `PATCH /api/incidentes/{id}` con `-H "Authorization: Bearer invalid.jwt.token"` | `HTTP 401 Unauthorized` indicando token inválido o expirado | `HTTP/1.1 401 Unauthorized`: `{"message":"Token de sesión inválido o expirado."}` | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-03` | Rechazo RBAC (`403 Forbidden`) para perfiles sin permiso `incidentes:kanban` (`SUPERVISOR`, `CALL_CENTER`, `PATRULLA`, `DELEGADO`) | Seguridad / RBAC | Endpoint / Auth | Crítica | Usuarios reales autenticados sin `incidentes:kanban` (`supervisor@valdivia.cl` posee solo `incidentes:leer`) | `PATCH /api/incidentes/{id}` con `Authorization: Bearer <TOKEN_ROL>` para los 4 roles no habilitados | `HTTP 403 Forbidden` citando ausencia del permiso `incidentes:kanban` | `HTTP/1.1 403 Forbidden`: `{"message":"No cuenta con el permiso requerido: incidentes:kanban"}` en los 4 perfiles | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-04` | Autorización exitosa para perfiles `ENCARGADO` (`incidentes:kanban`) y `ADMIN` (`200 OK`) | Seguridad / RBAC | Endpoint / Integración | Crítica | Incidentes `INC-QA86R-OK1` e `INC-QA86R-ADM` en `EN_ATENCION` con misiones `COMPLETADA` | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` usando JWT de `encargado@valdivia.cl` y `admin@valdivia.cl` | `HTTP 200 OK` resolviendo el incidente para ambos perfiles autorizados | `HTTP/1.1 200 OK` en ambos casos con `data.estado: "RESUELTO"` y `fechaCierre` ISO 8601 | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-05` | Rechazo ante identificador de incidente con formato no UUID (`400 Bad Request`) | Validación / Contrato | Route Handler / Zod | Media | JWT válido de `encargado@valdivia.cl` | `PATCH /api/incidentes/no-es-uuid` con `{"estado":"RESUELTO"}` | `HTTP 400 Bad Request` reportando identificador UUID inválido | `HTTP/1.1 400 Bad Request`: `{"message":"El identificador de incidente proporcionado no es un UUID válido."}` | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-06` | Rechazo de JSON malformado, objeto vacío `{}` y `estado` distinto de `RESUELTO` (`400 Bad Request`) | Validación / Esquema Zod | Route Handler / Schema | Alta | JWT válido de `encargado@valdivia.cl` | Payloads `{malformed`, `{}` y `{"estado":"EN_ATENCION"}` hacia `PATCH /api/incidentes/{id}` | `HTTP 400 Bad Request` detallando error de parseo JSON o arreglo `errors` sobre `estado` | `HTTP/1.1 400 Bad Request` en los 3 casos con arreglo `errors` (`campo: "estado"`) y mensaje de JSON inválido | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-07` | Rechazo por incidente inexistente en base de datos (`404 Not Found`) | Dominio / Persistencia | Endpoint / Repositorio | Media | JWT válido de `encargado@valdivia.cl` y UUID v4 no registrado | `PATCH /api/incidentes/99999999-9999-4999-8999-999999999999` con `{"estado":"RESUELTO"}` | `HTTP 404 Not Found` sin mutaciones en base de datos | `HTTP/1.1 404 Not Found`: `{"message":"No se encontró ningún incidente con el identificador proporcionado."}` | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-08` | Rechazo de transición inválida desde estados `REPORTADO` y `VERIFICANDO` (`409 TRANSICION_INVALIDA`) | Regla de Negocio ICS | Endpoint / Repositorio | Alta | Incidentes `INC-QA86R-REP` (`REPORTADO`) e `INC-QA86R-VER` (`VERIFICANDO`) | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` y JWT `ENCARGADO` | `HTTP 409 Conflict` con `codigo: "TRANSICION_INVALIDA"` | `HTTP/1.1 409 Conflict` (`codigo: "TRANSICION_INVALIDA"`) indicando que solo puede declararse desde `EN_ATENCION` | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-09` | Rechazo sobre incidentes en estados terminales `RESUELTO` (`INCIDENTE_YA_RESUELTO`) y `NO_ABORDABLE` (`INCIDENTE_CERRADO_NO_ABORDABLE`) | Regla de Negocio ICS | Endpoint / Repositorio | Alta | Incidentes `INC-QA86R-RES` (`RESUELTO`) e `INC-QA86R-NOA` (`NO_ABORDABLE`) | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` y JWT `ENCARGADO` | `HTTP 409 Conflict` con códigos `INCIDENTE_YA_RESUELTO` e `INCIDENTE_CERRADO_NO_ABORDABLE` | `HTTP/1.1 409 Conflict` con ambos códigos canónicos exactos sin modificar los registros | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-10` | Rechazo cuando un incidente `EN_ATENCION` no posee misiones tácticas registradas (`409 INCIDENTE_SIN_MISIONES`) | Regla de Negocio ICS | Endpoint / Repositorio | Crítica | Incidente `INC-QA86R-SIN` en `EN_ATENCION` sin filas asociadas en tabla `mision` | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` y JWT `ENCARGADO` | `HTTP 409 Conflict` con `codigo: "INCIDENTE_SIN_MISIONES"` sin mutar el incidente | `HTTP/1.1 409 Conflict`: `{"message":"...no tiene misiones tácticas asignadas.","codigo":"INCIDENTE_SIN_MISIONES"}` | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | fix(incidentes): rechazar resolucion de incidentes sin misiones (HU-86) |
| `CP-H86-API-11` | Rechazo cuando existen misiones abiertas (`EN_CURSO`, `DESPACHADA`, `PLANIFICADA`) exponiendo `details.misionesAbiertas` (`409 MISIONES_ABIERTAS`) | Regla de Negocio ICS | Endpoint / Repositorio | Crítica | Incidentes `INC-QA86R-CUR` (`COMPLETADA` + `EN_CURSO`) e `INC-QA86R-PLD` (`PLANIFICADA` + `DESPACHADA`) | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` y JWT `ENCARGADO` | `HTTP 409 Conflict` (`codigo: "MISIONES_ABIERTAS"`) listando `id`, `codigo`, `estado` y `tipoMision` de cada misión abierta | `HTTP/1.1 409 Conflict` en ambos escenarios detallando `MIS-QA86R-02 (EN_CURSO)` y `MIS-QA86R-03 (PLANIFICADA)` + `MIS-QA86R-04 (DESPACHADA)` | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-12` | Resolución exitosa (`200 OK`) cuando todas las misiones están `COMPLETADA` o combinación `COMPLETADA` + `CANCELADA` | Funcional / Positiva | Endpoint / Integración | Crítica | Incidentes `INC-QA86R-OK1` (`COMPLETADA` + `COMPLETADA`) e `INC-QA86R-MIX` (`COMPLETADA` + `CANCELADA`) en `EN_ATENCION` | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` y JWT `ENCARGADO` | `HTTP 200 OK` con `data.estado = "RESUELTO"`, `fechaCierre` y `actualizadoEn` en ISO 8601 | `HTTP/1.1 200 OK` en ambos incidentes con payload completo y timestamps ISO 8601 (`2026-12-15T18:44:11.929Z` y `13.457Z`) | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-13` | Persistencia atómica en PostgreSQL (`estado = 'RESUELTO'`, `fecha_cierre`) y coherencia en KPIs, detalle y seguimiento ciudadano | Base de Datos / Integración | BD / Endpoints Lectura | Crítica | Resolución exitosa de `INC-QA86R-OK1` (`codigo_seguimiento = 86100012`) | Consulta SQL sobre `incidente`, `GET /api/incidentes/kpis`, `GET /api/incidentes/{id}` y `GET /api/incidentes/avisos/seguimiento/86100012` | `incidente.estado = 'RESUELTO'`, `fecha_cierre` no nula, `kpis.enAtencion` (`9->8`) y `kpis.resueltos` (`2->3`), seguimiento en `Resuelto` | PostgreSQL confirma `fecha_cierre = 2026-12-15T18:44:11.929Z`, KPIs actualizados (`9->8` / `2->3`, `total: 14`), detalle y seguimiento en `RESUELTO` | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-14` | Emisión en tiempo real de `incidente:actualizado` (`nuevoEstado: 'RESUELTO'`, `fechaCierre`) a salas operativas y salas de unidades asociadas | Tiempo Real / Robustez | Socket.io / Servicio | Alta | Clientes Socket.io suscritos a `sala:encargados`, `encargado`, `mapa`, `patrulla:{id}` y `cuadrilla:{id}`, más suites unitarias | Resolución en vivo de `INC-QA86R-OK1`, `resolucion-incidente.service.test.ts` y `socket-rooms.test.ts` | Recepción de `incidente:actualizado` en salas de mando, mapa y unidades asociadas sin duplicados y sin abortar HTTP ante fallo Socket | Entrega en vivo (`~6ms`) en `sala:encargados`, `encargado`, `mapa`, `patrulla:...030` y `cuadrilla:...002`; `0` en `supervisor`; `service.test.ts` `3/3` y `socket-rooms.test.ts` `12/12` pass | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | fix(incidentes): corregir resolucion HU-86 con misiones rechazadas, OpenAPI y salas de unidades |
| `CP-H86-API-15` | Control de concurrencia bajo `READ COMMITTED` (`FOR UPDATE`) ante 5 solicitudes simultáneas sobre un mismo incidente | Concurrencia / ACID | Repositorio / BD / Endpoint | Alta | Incidente `INC-QA86R-CON` en `EN_ATENCION` con misión `COMPLETADA` | `Promise.all` con 5 peticiones `PATCH /api/incidentes/{id}` simultáneas (`{"estado":"RESUELTO"}`) | Exactamente 1 petición retorna `200 OK` y las 4 restantes retornan `409 Conflict` (`INCIDENTE_YA_RESUELTO`) | `1` respuesta `200 OK` (`2026-12-15T18:44:13.538Z`) y `4` respuestas `409 Conflict` (`INCIDENTE_YA_RESUELTO`) | APROBADO | 13/12/2026 20:40 | 15/12/2026 15:44 | feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86) |
| `CP-H86-API-16` | Ejecución de suite Vitest (`-t "HU-86"` y global), ESLint y verificación de tipos TypeScript | Automatización / Calidad Estática | Unit / Service / Route / Repo | Alta | Entorno Node/Vitest/ESLint/Next.js operativo en `sgrai-api` tras los commits de corrección | `npm test -- -t "HU-86"`, `npm test`, `npm run lint` y `npx next typegen && npx tsc --noEmit` | 100% de pruebas aprobadas, `0` errores ESLint y `0` errores TypeScript | `-t "HU-86"`: `46/46` pass (`8` archivos); global: `1751/1751` pass (`192` archivos); focalizada: `43/43` pass (`5` archivos); `eslint`: `0` errores; `tsc`: `0` errores | APROBADO | 13/12/2026 20:41 | 15/12/2026 15:45 | fix(incidentes): corregir resolucion HU-86 con misiones rechazadas, OpenAPI y salas de unidades |
| `CP-H86-API-17` | Rechazo cuando todas las misiones son `RECHAZADA` (`INCIDENTE_SIN_MISIONES_EFECTIVAS`) y filtrado exclusivo de abiertas en coexistencia `RECHAZADA` + `DESPACHADA` | Regla de Negocio ICS / Borde | Repositorio / Endpoint | Alta | Incidentes `INC-QA86R-RON` (`[RECHAZADA]`) e `INC-QA86R-RDE` (`[RECHAZADA, DESPACHADA]`) en `EN_ATENCION` | `PATCH /api/incidentes/{id}` con `{"estado":"RESUELTO"}` y JWT `ENCARGADO` | `409 INCIDENTE_SIN_MISIONES_EFECTIVAS` en el primero; `409 MISIONES_ABIERTAS` listando solo la misión `DESPACHADA` en el segundo | Ambos escenarios validaron exactamente los códigos y detalles esperados sin incluir misiones `RECHAZADA` en `details.misionesAbiertas` | APROBADO | 15/12/2026 15:44 | - | fix(incidentes): corregir resolucion HU-86 con misiones rechazadas, OpenAPI y salas de unidades |
| `CP-H86-API-18` | Coexistencia de `HU-47` en `GET /api/incidentes/{id}` con enmascaramiento de PII para `SUPERVISOR` y bloqueo en `PATCH` | Seguridad RBAC / Regresión | Endpoint / Auth / Detalle | Alta | Incidente `INC-QA86R-OK1` con informante `12.345.678-5` / `+56991112233` y tokens `SUPERVISOR` vs `ENCARGADO` | `GET /api/incidentes/{id}` con token `SUPERVISOR` vs `ENCARGADO` y `PATCH /api/incidentes/{id}` con token `SUPERVISOR` | `GET` `200 OK` en ambos (enmascarado solo para `SUPERVISOR`); `PATCH` `403 Forbidden` para `SUPERVISOR` | `GET` retornó `12.***.***-5` / `+56 9 **** 2233` para `SUPERVISOR` vs PII íntegra para `ENCARGADO`, y `PATCH` retornó `403` para `SUPERVISOR` | APROBADO | 15/12/2026 15:44 | - | Merge remote-tracking branch 'origin/develop' into feature/H86-resolucion-formal-de-incidentes-resueltos |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H86-API-01	Bloqueo permanente de resolución (409 MISIONES_ABIERTAS) ante misiones históricas en estado RECHAZADA	Regla de Negocio ICS / Regresión	Repositorio / Endpoint	Alta	Incidente EN_ATENCION con misión previa RECHAZADA (fecha_cierre poblada) y misiones de reemplazo COMPLETADA	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} y JWT ENCARGADO sobre INC-QA86R-REC e INC-CURL-86R1	HTTP 200 OK permitiendo resolver al no existir misiones activas (PLANIFICADA, DESPACHADA, EN_CURSO) y existir misión efectiva cerrada	Re-Test exitoso: HTTP/1.1 200 OK en INC-QA86R-REC (2026-12-15T18:44:11.866Z) e INC-CURL-86R1 (2026-12-15T18:44:37.134Z)	CORREGIDO	13/12/2026 20:40	15/12/2026 15:44	fix(incidentes): corregir resolucion HU-86 con misiones rechazadas, OpenAPI y salas de unidades
BUG-H86-API-02	Desfase de 200 commits frente a origin/develop, 2 conflictos de fusión y regresión de HU-47 en GET /api/incidentes/[id]	Integración / Seguridad RBAC	Control de Versiones / Route	Alta	Rama feature/H86-resolucion-formal-de-incidentes-resueltos comparada con origin/develop	git rev-list --left-right --count origin/develop...HEAD, git merge-tree --write-tree origin/develop HEAD y GET con JWT SUPERVISOR	0 commits de atraso, 0 conflictos de fusión y preservación de incidentes:leer + enmascararPii en GET	Re-Test exitoso: 0 6 frente a origin/develop, 0 conflictos (27ae08fc...) y GET devuelve 200 OK con PII enmascarada para SUPERVISOR	CORREGIDO	13/12/2026 20:41	15/12/2026 15:44	Merge remote-tracking branch 'origin/develop' into feature/H86-resolucion-formal-de-incidentes-resueltos
BUG-H86-API-03	Omisión de requestBody.required: true en OpenAPI 3.0 para PATCH /api/incidentes/{id} y falta de test contractual	Contrato API / OpenAPI	Especificación OpenAPI	Media	Servidor activo en :3001 y suite src/app/openapi.json/__tests__/route.test.ts	GET /openapi.json inspeccionando paths["/api/incidentes/{id}"].patch.requestBody	requestBody.required === true y aserciones contractuales en route.test.ts	Re-Test exitoso: requestBodyRequired === true en /openapi.json, security: [{"BearerAuth":[]}] y route.test.ts 1/1 pass	CORREGIDO	13/12/2026 20:38	15/12/2026 15:44	fix(incidentes): corregir resolucion HU-86 con misiones rechazadas, OpenAPI y salas de unidades
CP-H86-API-01	Rechazo de petición sin token JWT (401 Unauthorized) y bloqueo de suplantación mediante cabecera x-user-id	Seguridad / Autenticación	Endpoint / Route Handler	Crítica	Servidor activo y petición sin cabecera Authorization: Bearer (incluyendo prueba con x-user-id de Admin)	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} sin Authorization y con -H "x-user-id: 00000000-...-0001"	HTTP 401 Unauthorized rechazando peticiones anónimas y descartando x-user-id	HTTP/1.1 401 Unauthorized: {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."} en ambos casos	APROBADO	13/12/2026 20:40	15/12/2026 15:44	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-02	Rechazo ante token JWT malformado o inválido (401 Unauthorized)	Seguridad / Autenticación	Endpoint / Guard JWT	Crítica	Servidor activo y token Bearer adulterado	PATCH /api/incidentes/{id} con -H "Authorization: Bearer invalid.jwt.token"	HTTP 401 Unauthorized indicando token inválido o expirado	HTTP/1.1 401 Unauthorized: {"message":"Token de sesión inválido o expirado."}	APROBADO	13/12/2026 20:40	15/12/2026 15:44	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-03	Rechazo RBAC (403 Forbidden) para perfiles sin permiso incidentes:kanban (SUPERVISOR, CALL_CENTER, PATRULLA, DELEGADO)	Seguridad / RBAC	Endpoint / Auth	Crítica	Usuarios reales autenticados sin incidentes:kanban (supervisor@valdivia.cl posee solo incidentes:leer)	PATCH /api/incidentes/{id} con Authorization: Bearer <TOKEN_ROL> para los 4 roles no habilitados	HTTP 403 Forbidden citando ausencia del permiso incidentes:kanban	HTTP/1.1 403 Forbidden: {"message":"No cuenta con el permiso requerido: incidentes:kanban"} en los 4 perfiles	APROBADO	13/12/2026 20:40	15/12/2026 15:44	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-04	Autorización exitosa para perfiles ENCARGADO (incidentes:kanban) y ADMIN (200 OK)	Seguridad / RBAC	Endpoint / Integración	Crítica	Incidentes INC-QA86R-OK1 e INC-QA86R-ADM en EN_ATENCION con misiones COMPLETADA	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} usando JWT de encargado@valdivia.cl y admin@valdivia.cl	HTTP 200 OK resolviendo el incidente para ambos perfiles autorizados	HTTP/1.1 200 OK en ambos casos con data.estado: "RESUELTO" y fechaCierre ISO 8601	APROBADO	13/12/2026 20:40	15/12/2026 15:44	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-05	Rechazo ante identificador de incidente con formato no UUID (400 Bad Request)	Validación / Contrato	Route Handler / Zod	Media	JWT válido de encargado@valdivia.cl	PATCH /api/incidentes/no-es-uuid con {"estado":"RESUELTO"}	HTTP 400 Bad Request reportando identificador UUID inválido	HTTP/1.1 400 Bad Request: {"message":"El identificador de incidente proporcionado no es un UUID válido."}	APROBADO	13/12/2026 20:40	15/12/2026 15:44	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-06	Rechazo de JSON malformado, objeto vacío {} y estado distinto de RESUELTO (400 Bad Request)	Validación / Esquema Zod	Route Handler / Schema	Alta	JWT válido de encargado@valdivia.cl	Payloads {malformed, {} y {"estado":"EN_ATENCION"} hacia PATCH /api/incidentes/{id}	HTTP 400 Bad Request detallando error de parseo JSON o arreglo errors sobre estado	HTTP/1.1 400 Bad Request en los 3 casos con arreglo errors (campo: "estado") y mensaje de JSON inválido	APROBADO	13/12/2026 20:40	15/12/2026 15:44	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-07	Rechazo por incidente inexistente en base de datos (404 Not Found)	Dominio / Persistencia	Endpoint / Repositorio	Media	JWT válido de encargado@valdivia.cl y UUID v4 no registrado	PATCH /api/incidentes/99999999-9999-4999-8999-999999999999 con {"estado":"RESUELTO"}	HTTP 404 Not Found sin mutaciones en base de datos	HTTP/1.1 404 Not Found: {"message":"No se encontró ningún incidente con el identificador proporcionado."}	APROBADO	13/12/2026 20:40	15/12/2026 15:44	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-08	Rechazo de transición inválida desde estados REPORTADO y VERIFICANDO (409 TRANSICION_INVALIDA)	Regla de Negocio ICS	Endpoint / Repositorio	Alta	Incidentes INC-QA86R-REP (REPORTADO) e INC-QA86R-VER (VERIFICANDO)	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} y JWT ENCARGADO	HTTP 409 Conflict con codigo: "TRANSICION_INVALIDA"	HTTP/1.1 409 Conflict (codigo: "TRANSICION_INVALIDA") indicando que solo puede declararse desde EN_ATENCION	APROBADO	13/12/2026 20:40	15/12/2026 15:44	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-09	Rechazo sobre incidentes en estados terminales RESUELTO (INCIDENTE_YA_RESUELTO) y NO_ABORDABLE (INCIDENTE_CERRADO_NO_ABORDABLE)	Regla de Negocio ICS	Endpoint / Repositorio	Alta	Incidentes INC-QA86R-RES (RESUELTO) e INC-QA86R-NOA (NO_ABORDABLE)	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} y JWT ENCARGADO	HTTP 409 Conflict con códigos INCIDENTE_YA_RESUELTO e INCIDENTE_CERRADO_NO_ABORDABLE	HTTP/1.1 409 Conflict con ambos códigos canónicos exactos sin modificar los registros	APROBADO	13/12/2026 20:40	15/12/2026 15:44	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-10	Rechazo cuando un incidente EN_ATENCION no posee misiones tácticas registradas (409 INCIDENTE_SIN_MISIONES)	Regla de Negocio ICS	Endpoint / Repositorio	Crítica	Incidente INC-QA86R-SIN en EN_ATENCION sin filas asociadas en tabla mision	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} y JWT ENCARGADO	HTTP 409 Conflict con codigo: "INCIDENTE_SIN_MISIONES" sin mutar el incidente	HTTP/1.1 409 Conflict: {"message":"...no tiene misiones tácticas asignadas.","codigo":"INCIDENTE_SIN_MISIONES"}	APROBADO	13/12/2026 20:40	15/12/2026 15:44	fix(incidentes): rechazar resolucion de incidentes sin misiones (HU-86)
CP-H86-API-11	Rechazo cuando existen misiones abiertas (EN_CURSO, DESPACHADA, PLANIFICADA) exponiendo details.misionesAbiertas (409 MISIONES_ABIERTAS)	Regla de Negocio ICS	Endpoint / Repositorio	Crítica	Incidentes INC-QA86R-CUR (COMPLETADA + EN_CURSO) e INC-QA86R-PLD (PLANIFICADA + DESPACHADA)	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} y JWT ENCARGADO	HTTP 409 Conflict (codigo: "MISIONES_ABIERTAS") listando id, codigo, estado y tipoMision de cada misión abierta	HTTP/1.1 409 Conflict en ambos escenarios detallando MIS-QA86R-02 (EN_CURSO) y MIS-QA86R-03 (PLANIFICADA) + MIS-QA86R-04 (DESPACHADA)	APROBADO	13/12/2026 20:40	15/12/2026 15:44	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-12	Resolución exitosa (200 OK) cuando todas las misiones están COMPLETADA o combinación COMPLETADA + CANCELADA	Funcional / Positiva	Endpoint / Integración	Crítica	Incidentes INC-QA86R-OK1 (COMPLETADA + COMPLETADA) e INC-QA86R-MIX (COMPLETADA + CANCELADA) en EN_ATENCION	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} y JWT ENCARGADO	HTTP 200 OK con data.estado = "RESUELTO", fechaCierre y actualizadoEn en ISO 8601	HTTP/1.1 200 OK en ambos incidentes con payload completo y timestamps ISO 8601 (2026-12-15T18:44:11.929Z y 13.457Z)	APROBADO	13/12/2026 20:40	15/12/2026 15:44	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-13	Persistencia atómica en PostgreSQL (estado = 'RESUELTO', fecha_cierre) y coherencia en KPIs, detalle y seguimiento ciudadano	Base de Datos / Integración	BD / Endpoints Lectura	Crítica	Resolución exitosa de INC-QA86R-OK1 (codigo_seguimiento = 86100012)	Consulta SQL sobre incidente, GET /api/incidentes/kpis, GET /api/incidentes/{id} y GET /api/incidentes/avisos/seguimiento/86100012	incidente.estado = 'RESUELTO', fecha_cierre no nula, kpis.enAtencion (9->8) y kpis.resueltos (2->3), seguimiento en Resuelto	PostgreSQL confirma fecha_cierre = 2026-12-15T18:44:11.929Z, KPIs actualizados (9->8 / 2->3, total: 14), detalle y seguimiento en RESUELTO	APROBADO	13/12/2026 20:40	15/12/2026 15:44	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-14	Emisión en tiempo real de incidente:actualizado (nuevoEstado: 'RESUELTO', fechaCierre) a salas operativas y salas de unidades asociadas	Tiempo Real / Robustez	Socket.io / Servicio	Alta	Clientes Socket.io suscritos a sala:encargados, encargado, mapa, patrulla:{id} y cuadrilla:{id}, más suites unitarias	Resolución en vivo de INC-QA86R-OK1, resolucion-incidente.service.test.ts y socket-rooms.test.ts	Recepción de incidente:actualizado en salas de mando, mapa y unidades asociadas sin duplicados y sin abortar HTTP ante fallo Socket	Entrega en vivo (~6ms) en sala:encargados, encargado, mapa, patrulla:...030 y cuadrilla:...002; 0 en supervisor; service.test.ts 3/3 y socket-rooms.test.ts 12/12 pass	APROBADO	13/12/2026 20:40	15/12/2026 15:44	fix(incidentes): corregir resolucion HU-86 con misiones rechazadas, OpenAPI y salas de unidades
CP-H86-API-15	Control de concurrencia bajo READ COMMITTED (FOR UPDATE) ante 5 solicitudes simultáneas sobre un mismo incidente	Concurrencia / ACID	Repositorio / BD / Endpoint	Alta	Incidente INC-QA86R-CON en EN_ATENCION con misión COMPLETADA	Promise.all con 5 peticiones PATCH /api/incidentes/{id} simultáneas ({"estado":"RESUELTO"})	Exactamente 1 petición retorna 200 OK y las 4 restantes retornan 409 Conflict (INCIDENTE_YA_RESUELTO)	1 respuesta 200 OK (2026-12-15T18:44:13.538Z) y 4 respuestas 409 Conflict (INCIDENTE_YA_RESUELTO)	APROBADO	13/12/2026 20:40	15/12/2026 15:44	feat(incidentes): implementar resolucion formal de incidentes como RESUELTO (HU-86)
CP-H86-API-16	Ejecución de suite Vitest (-t "HU-86" y global), ESLint y verificación de tipos TypeScript	Automatización / Calidad Estática	Unit / Service / Route / Repo	Alta	Entorno Node/Vitest/ESLint/Next.js operativo en sgrai-api tras los commits de corrección	npm test -- -t "HU-86", npm test, npm run lint y npx next typegen && npx tsc --noEmit	100% de pruebas aprobadas, 0 errores ESLint y 0 errores TypeScript	-t "HU-86": 46/46 pass (8 archivos); global: 1751/1751 pass (192 archivos); focalizada: 43/43 pass (5 archivos); eslint: 0 errores; tsc: 0 errores	APROBADO	13/12/2026 20:41	15/12/2026 15:45	fix(incidentes): corregir resolucion HU-86 con misiones rechazadas, OpenAPI y salas de unidades
CP-H86-API-17	Rechazo cuando todas las misiones son RECHAZADA (INCIDENTE_SIN_MISIONES_EFECTIVAS) y filtrado exclusivo de abiertas en coexistencia RECHAZADA + DESPACHADA	Regla de Negocio ICS / Borde	Repositorio / Endpoint	Alta	Incidentes INC-QA86R-RON ([RECHAZADA]) e INC-QA86R-RDE ([RECHAZADA, DESPACHADA]) en EN_ATENCION	PATCH /api/incidentes/{id} con {"estado":"RESUELTO"} y JWT ENCARGADO	409 INCIDENTE_SIN_MISIONES_EFECTIVAS en el primero; 409 MISIONES_ABIERTAS listando solo la misión DESPACHADA en el segundo	Ambos escenarios validaron exactamente los códigos y detalles esperados sin incluir misiones RECHAZADA en details.misionesAbiertas	APROBADO	15/12/2026 15:44	-	fix(incidentes): corregir resolucion HU-86 con misiones rechazadas, OpenAPI y salas de unidades
CP-H86-API-18	Coexistencia de HU-47 en GET /api/incidentes/{id} con enmascaramiento de PII para SUPERVISOR y bloqueo en PATCH	Seguridad RBAC / Regresión	Endpoint / Auth / Detalle	Alta	Incidente INC-QA86R-OK1 con informante 12.345.678-5 / +56991112233 y tokens SUPERVISOR vs ENCARGADO	GET /api/incidentes/{id} con token SUPERVISOR vs ENCARGADO y PATCH /api/incidentes/{id} con token SUPERVISOR	GET 200 OK en ambos (enmascarado solo para SUPERVISOR); PATCH 403 Forbidden para SUPERVISOR	GET retornó 12.***.***-5 / +56 9 **** 2233 para SUPERVISOR vs PII íntegra para ENCARGADO, y PATCH retornó 403 para SUPERVISOR	APROBADO	15/12/2026 15:44	-	Merge remote-tracking branch 'origin/develop' into feature/H86-resolucion-formal-de-incidentes-resueltos
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables (Re-Test)

### 5.1 Verificación de Integración Git (`BUG-H86-API-02`)

```bash
git fetch --all --quiet
git rev-list --left-right --count origin/develop...HEAD
git merge-tree --write-tree origin/develop HEAD
```

**Salida Real Obtenida (15/12/2026):**

```text
0	6
27ae08fc3cb6c311f60b704e5f45b74cd7063082
```

*(Código de salida `0` sin mensajes de `CONFLICTO`.)*

---

### 5.2 Pruebas Automatizadas (Vitest), ESLint y TypeScript (`CP-H86-API-16`)

#### 5.2.1 Suite Directa de Módulos Auditados

```bash
npx vitest run \
  src/modules/incidentes/__tests__/resolucion-incidente.repository.test.ts \
  src/modules/incidentes/__tests__/resolucion-incidente.service.test.ts \
  "src/app/api/incidentes/[id]/__tests__/route.test.ts" \
  src/app/openapi.json/__tests__/route.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts
```

**Salida Real Obtenida:**

```text
 ✓ src/modules/incidentes/__tests__/resolucion-incidente.repository.test.ts (12 tests) 22ms
 ✓ src/modules/incidentes/__tests__/resolucion-incidente.service.test.ts (3 tests) 17ms
 ✓ src/app/api/incidentes/[id]/__tests__/route.test.ts (15 tests) 36ms
 ✓ src/lib/socket/__tests__/socket-rooms.test.ts (12 tests) 25ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 416ms

 Test Files  5 passed (5)
      Tests  43 passed (43)
   Duration  2.13s
```

#### 5.2.2 Ejecución Filtrada por `HU-86`, Suite Global, Lint y Tipado

```bash
npm test -- -t "HU-86"
npm test
npm run lint
npx next typegen && npx tsc --noEmit
```

**Salida Real Obtenida:**

```text
# Filtro HU-86 (npm test -- -t "HU-86")
 Test Files  8 passed | 184 skipped (192)
      Tests  46 passed | 1705 skipped (1751)
   Duration  11.70s

# Suite global (npm test)
 Test Files  192 passed (192)
      Tests  1751 passed (1751)
   Duration  11.71s

# Análisis estático y tipos
npm run lint         -> exit code 0 (0 errors, 0 warnings)
npx next typegen     -> ✓ Types generated successfully
npx tsc --noEmit     -> exit code 0 (0 errors)
```

---

### 5.3 Verificación Contractual OpenAPI 3.0 en Vivo (`BUG-H86-API-03`)

```bash
curl -s http://localhost:3001/openapi.json | node -e '
const d = JSON.parse(require("fs").readFileSync(0, "utf8"));
console.log(JSON.stringify({
  security: d.paths["/api/incidentes/{id}"].patch.security,
  requestBody: d.paths["/api/incidentes/{id}"].patch.requestBody
}, null, 2));
'
```

**Respuesta Real Obtenida:**

```json
{
  "security": [
    {
      "BearerAuth": []
    }
  ],
  "requestBody": {
    "required": true,
    "description": "Estado terminal al que se desea transicionar el incidente",
    "content": {
      "application/json": {
        "schema": {
          "$ref": "#/components/schemas/ResolverIncidenteInput"
        }
      }
    }
  }
}
```

---

### 5.4 Verificación HTTP/cURL en Vivo contra `http://localhost:3001`

#### 5.4.1 Obtención de Tokens JWT Institucionales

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

#### 5.4.2 Re-Test `BUG-H86-API-01`: Misión Histórica `RECHAZADA` + Reemplazo `COMPLETADA` (`200 OK`)

```bash
curl -s -i -X PATCH "http://localhost:3001/api/incidentes/86200000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO" \
  -H "Content-Type: application/json" \
  -d '{"estado":"RESUELTO"}'
```

**Respuesta Real Obtenida:**

```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Incidente declarado RESUELTO exitosamente.","data":{"id":"86200000-0000-4000-8000-000000000001","codigo":"INC-CURL-86R1","estado":"RESUELTO","fechaCierre":"2026-12-15T18:44:37.134Z","actualizadoEn":"2026-12-15T18:44:37.134Z"}}
```

#### 5.4.3 Re-Test Guardia de Negocio: Todas las Misiones `RECHAZADA` sin Misión Efectiva (`409 Conflict`)

```bash
curl -s -i -X PATCH "http://localhost:3001/api/incidentes/86200000-0000-4000-8000-000000000002" \
  -H "Authorization: Bearer $TOKEN_ENCARGADO" \
  -H "Content-Type: application/json" \
  -d '{"estado":"RESUELTO"}'
```

**Respuesta Real Obtenida:**

```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"No es posible declarar el incidente como RESUELTO: no registra misiones efectivas en estado COMPLETADA o CANCELADA.","codigo":"INCIDENTE_SIN_MISIONES_EFECTIVAS"}
```

#### 5.4.4 Re-Test `BUG-H86-API-02`: `GET /api/incidentes/{id}` por `SUPERVISOR` con Enmascaramiento PII (`HU-47`)

```bash
curl -s -i -X GET "http://localhost:3001/api/incidentes/86200000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer $TOKEN_SUPERVISOR"
```

**Respuesta Real Obtenida (extracto de cabecera e informante):**

```http
HTTP/1.1 200 OK
content-type: application/json
```

```json
{
  "informante": {
    "id": "b1000000-0000-4000-8000-000000000001",
    "rut": "12.***.***-5",
    "nombre": "Juan Pérez González",
    "telefono": "+56 9 **** 2233"
  }
}
```

#### 5.4.5 Casos Complementarios Verificados por API (`CP-H86-API-01` a `CP-H86-API-18`)

* **Seguridad (`CP-H86-API-01` a `CP-H86-API-03`):**
  * Sin `Authorization` o con `-H "x-user-id: 00000000-...-0001"`: `HTTP 401` (`"Se requiere cabecera de autenticación Authorization: Bearer <token>."`).
  * Token inválido: `HTTP 401` (`"Token de sesión inválido o expirado."`).
  * `SUPERVISOR`, `CALL_CENTER`, `PATRULLA`, `DELEGADO`: `HTTP 403` (`"No cuenta con el permiso requerido: incidentes:kanban"`).
* **Validación Zod y Dominio (`CP-H86-API-05` a `CP-H86-API-11` y `CP-H86-API-17`):**
  * UUID inválido, JSON malformado, `{}` y `{"estado":"EN_ATENCION"}`: `HTTP 400`.
  * UUID inexistente: `HTTP 404`.
  * `REPORTADO` / `VERIFICANDO`: `HTTP 409` (`TRANSICION_INVALIDA`).
  * `RESUELTO` / `NO_ABORDABLE`: `HTTP 409` (`INCIDENTE_YA_RESUELTO` / `INCIDENTE_CERRADO_NO_ABORDABLE`).
  * Sin misiones: `HTTP 409` (`INCIDENTE_SIN_MISIONES`).
  * Misiones activas (`EN_CURSO`, `PLANIFICADA`, `DESPACHADA`): `HTTP 409` (`MISIONES_ABIERTAS` con `details.misionesAbiertas`).
  * Coexistencia `[RECHAZADA, DESPACHADA]` (`INC-QA86R-RDE`): `HTTP 409` (`MISIONES_ABIERTAS`) exponiendo exclusivamente `MIS-QA86R-07 (DESPACHADA)`.

---

### 5.5 Verificación en PostgreSQL, KPIs, Seguimiento Ciudadano, WebSocket y Concurrencia (`CP-H86-API-13` a `CP-H86-API-15`)

1. **PostgreSQL (`incidente` post-resolución de `INC-QA86R-OK1`):**
   ```sql
   SELECT id, codigo, estado, fecha_cierre, actualizado_en
   FROM incidente
   WHERE id = 'b32cb4e0-82d5-45cc-b228-fcf3b9048763';
   ```
   Resultado verificado: `estado = 'RESUELTO'`, `fecha_cierre = '2026-12-15T18:44:11.929Z'`, `actualizado_en = '2026-12-15T18:44:11.929Z'`.

2. **KPIs (`GET /api/incidentes/kpis`) y Seguimiento Ciudadano (`GET /api/incidentes/avisos/seguimiento/86100012`):**
   * KPIs antes: `enAtencion: 9, resueltos: 2` → KPIs después: `enAtencion: 8, resueltos: 3` (`total: 14`, zona horaria `America/Santiago`).
   * Detalle (`GET /api/incidentes/{id}`): `data.estado = "RESUELTO"`, `data.fechaCierre = "2026-12-15T18:44:11.929Z"`.
   * Seguimiento ciudadano (`86100012`): `estado: "RESUELTO"`, `estadoEtiqueta: "Resuelto"`.

3. **Evento WebSocket `incidente:actualizado` en Vivo (Centro de Mando, Mapa y Salas de Unidades):**
   Suscripción autenticada vía handshake JWT hacia `ws://localhost:3001/socket.io/?EIO=4&transport=websocket` en salas `sala:encargados`, `encargado`, `mapa`, `patrulla:f1000000-0000-4000-8000-000000000030`, `cuadrilla:c1000000-0000-4000-8000-000000000002` y `supervisor`:
   ```json
   {
     "evento": "incidente:actualizado",
     "datos": {
       "id": "b32cb4e0-82d5-45cc-b228-fcf3b9048763",
       "codigo": "INC-QA86R-OK1",
       "nuevoEstado": "RESUELTO",
       "prioridad": "ALTA",
       "fechaCierre": "2026-12-15T18:44:11.929Z",
       "actualizadoEn": "2026-12-15T18:44:11.929Z"
     },
     "emitidoEn": "2026-12-15T18:44:11.934Z"
   }
   ```
   El evento se recibió en ~`6ms` en `sala:encargados`, `encargado`, `mapa`, `patrulla:f1000000-0000-4000-8000-000000000030` y `cuadrilla:c1000000-0000-4000-8000-000000000002`; la sala `supervisor` recibió `0` emisiones directas conforme al diseño de canales del módulo.

4. **Prueba de Concurrencia (`5` solicitudes `PATCH` simultáneas sobre `INC-QA86R-CON`):**
   * `1` solicitud completó con `HTTP 200 OK` (`fechaCierre: "2026-12-15T18:44:13.538Z"`).
   * `4` solicitudes fueron serializadas por `SELECT ... FOR UPDATE` sobre `incidente` y rechazadas con `HTTP 409 Conflict` (`codigo: "INCIDENTE_YA_RESUELTO"`).

5. **Limpieza Posterior al Re-Test:**  
   Todos los registros sintéticos creados para las pruebas (`INC-QA86R-*`, `INC-CURL-86R*` y sus misiones) fueron eliminados al término de la ejecución (`Residual QA/CURL incidents in DB: 0`).

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio de Aceptación (HU-86) | Casos de Prueba Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** En la columna 'En Atención' del tablero Kanban (`/gestion/centro-incidentes`), debe estar habilitada la acción o arrastre a la columna 'Resuelto'. | *(Alcance Frontend `sgrai-web`)* | ⚪ **N/A EN API** | La interacción visual de tarjetas en `/gestion/centro-incidentes` corresponde al repositorio `sgrai-web`. |
| **CA-2:** Validación estricta en backend: el incidente solo puede transicionar a `RESUELTO` si todas las misiones tácticas asignadas (patrullas y cuadrillas) se encuentran en estado `COMPLETADA` o `CANCELADA`. Si existen misiones en curso (`EN_CURSO` o `DESPACHADA`), la API debe rechazar la acción con `409 Conflict`. | `BUG-H86-API-01`, `CP-H86-API-08` a `CP-H86-API-12`, `CP-H86-API-15`, `CP-H86-API-17` | 🟢 **CUMPLIDO** | Rechaza `409` ante ausencia de misiones (`INCIDENTE_SIN_MISIONES`), misiones abiertas (`PLANIFICADA`, `DESPACHADA`, `EN_CURSO` — `MISIONES_ABIERTAS`) y ausencia de misiones efectivas (`INCIDENTE_SIN_MISIONES_EFECTIVAS`); permite resolver con historial `RECHAZADA` y al menos una misión `COMPLETADA`/`CANCELADA`. |
| **CA-3:** Al confirmar la resolución, el incidente transiciona a `incidente.estado = 'RESUELTO'` y registra `fecha_cierre = CURRENT_TIMESTAMP`. | `CP-H86-API-12`, `CP-H86-API-13`, `CP-H86-API-15` | 🟢 **CUMPLIDO** | Persistencia transaccional atómica con `FOR UPDATE` verificada en PostgreSQL (`estado = 'RESUELTO'`, `fecha_cierre` y `actualizado_en` poblados), reflejada en Kanban, detalle, KPIs y seguimiento ciudadano. |
| **CA-4:** El sistema debe emitir la notificación WebSocket `incidente:actualizado` (`{ id, codigo, nuevoEstado: 'RESUELTO' }`) hacia todas las salas operativas. | `CP-H86-API-14` | 🟢 **CUMPLIDO** | Emisión en vivo verificada hacia `sala:encargados`, `encargado`, `mapa` y salas de unidades asociadas (`patrulla:{id}`, `cuadrilla:{id}`), sin duplicados y con tolerancia a fallos de Socket/Redis. |
| **CA-5:** El endpoint `PATCH /api/incidentes/{id}` debe requerir permiso `incidentes:kanban`. | `CP-H86-API-01` a `CP-H86-API-04`, `BUG-H86-API-02`, `BUG-H86-API-03`, `CP-H86-API-18` | 🟢 **CUMPLIDO** | `PATCH` exige JWT Bearer válido y permiso `incidentes:kanban` (`401`/`403`), coexiste sin conflictos con `HU-47` (`GET` con `incidentes:leer` y enmascaramiento PII) sobre `origin/develop` y declara `requestBody.required: true` en OpenAPI 3.0. |

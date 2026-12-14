# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA) — HU-72: Cierre Oficial de Caso Social (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres (DGRD), Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP / Asistencia Social (`sgrai-api` — `PATCH /api/eventos-atp/asistencia-social/{id}`).  
> **Historia de Usuario:** HU-72 — *"Como Asistente social quiero decretar el cierre oficial de un caso de asistencia social una vez completada la evaluación de terreno, para dar por finalizada la intervención social de emergencia y consolidar el expediente en el archivo comunal de la DGRD."*  
> **Desarrollador Asignado:** `Jonagu1`  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Redis + Socket.io 4.8.3 + Zod + OpenAPI 3.0 + Vitest 3.2.7).  
> **Rama Git Auditada:** `feature/H72-cierre-caso-social`  
> **Fecha de Auditoría Inicial:** `13/12/2026 21:08 - 21:16`  
> **Estado Global del Dictamen QA:** 🔴 **RECHAZADO EN CODE REVIEW (`CHANGES REQUESTED`) — 6 Defectos Abiertos (3 Críticos, 1 Alto, 2 Medios)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se ejecutó la auditoría técnica integral sobre la rama `feature/H72-cierre-caso-social` mediante inspección forense de código fuente, verificación de convergencia Git contra `origin/develop`, validación de migraciones Kysely (`077_cierre_caso_social.ts`) desde base limpia e incremental, chequeo estático (`tsc --noEmit` y `eslint`), compilación de producción (`next build`), ejecución de suites Vitest, pruebas HTTP/JSON en vivo contra PostgreSQL 16 + PostGIS, pruebas de concurrencia simultánea (`Promise.all`), captura en vivo sobre Socket.io e inspección del contrato OpenAPI 3.0 (`GET /openapi.json`).

### 1.1 Hallazgos Principales

Si bien la transición básica `EN_EVALUACION_FIBE -> FINALIZADO`, la persistencia de `fecha_cierre`/`observaciones_cierre`, el bloqueo `FOR UPDATE` ante cierres concurrentes, la independencia respecto al incidente operativo vinculado y la reversibilidad DDL de la migración `077` operan según lo esperado en pruebas aisladas, la rama **no es apta para integración hacia `develop`** debido a seis defectos reales detectados:

1. **Desfase severo con `origin/develop` (`156` commits detrás), `5` conflictos de fusión bloqueantes y pérdida de liberación/auditoría de Asistente Social (`BUG-H72-API-01` — Crítica):** La rama fue fusionada contra `feature/h25-asignar-asistencia-social-post-incidente` en lugar de `origin/develop`, careciendo de las migraciones `087` y `088` y de la lógica `liberarAsistenteSocialSiSinCasosActivosEnTrx`. Al cerrar un caso en el flujo integrado de `develop`, el profesional queda bloqueado en `usuario.estado_operativo = 'en_mision'` e inhabilitado para futuras asignaciones.
2. **Escalamiento horizontal de privilegios / IDOR entre Asistentes Sociales (`BUG-H72-API-02` — Crítica):** `finalizarCasoSocialRepo` no verifica `asistente_social_id`, permitiendo en servidor vivo que un segundo usuario `ASISTENTE_SOCIAL` (`asistente.social@valdivia.cl`) finalice expedientes asignados a otro profesional (`HTTP 200 OK`).
3. **Exposición anónima de PII en salas WebSocket `centro_mando` y `asistente_social` y falta de resiliencia post-commit (`BUG-H72-API-03` — Crítica):** `esSalaRestringida` en `src/lib/socket/telemetria.handler.ts` omite las salas `"centro_mando"` y `"asistente_social"`, permitiendo que un cliente WebSocket sin token JWT se suscriba (`{"ok":true}`) y reciba el payload completo `asistencia_social:actualizada` con nombre, teléfono, RUT y dirección de ciudadanos damnificados. Adicionalmente, `finalizarCasoSocialService` invoca `emitirAsistenciaSocialActualizada` sin bloque `try/catch`.
4. **Violación de Regla de Negocio §3.5 / Exclusión de DIDECO y Albergues (`BUG-H72-API-04` — Alta):** Se incorporaron menciones explícitas a `"DIDECO"` y `"albergue temporal"` en los ejemplos de esquemas Zod/OpenAPI (`asistencia-social.schema.ts`), `docs/api/eventos-atp.md`, `scripts/seed/h72.ts` y pruebas unitarias.
5. **Contradicción de autenticación `X-User-Id` vs `BearerAuth`, contrato OpenAPI incompleto y dispatch ambiguo en `route.ts` (`BUG-H72-API-05` — Media):** El mensaje `401` de `route.ts` y los parámetros OpenAPI anuncian la cabecera `X-User-Id` rechazada en runtime, se omite `required: true` en `requestBody` OpenAPI, `docs/api/eventos-atp.md` documenta erróneamente difusión general sin `centro_mando`, y enviar `{"observacionesCierre":"..."}` sin `estado` produce un error de validación de `asistenteSocialId`.
6. **Colisión del fixture `seed:h72` ante índice único `084`, advertencias de ESLint y omisión en `docs/database/README.md` (`BUG-H72-API-06` — Media):** `scripts/seed/h72.ts` selecciona un incidente `EN_ATENCION` sin verificar si posee un caso social activo (`SQLSTATE 23505` en `uq_evento_asistencia_social_incidente_activo`), existen 2 advertencias nuevas en `npm run lint` y el índice maestro de `docs/database/README.md` omite registrar la migración `077`.

### 1.2 Cobertura y Resultados Cuantitativos (Auditoría Inicial)

| Métrica de Calidad | Resultado Obtenido | Observaciones Técnicas |
|---|:---:|---|
| **Total de Registros en Matriz** | **28** | 6 defectos abiertos (`BUG-H72-API-01` a `06`) + 22 casos funcionales, RBAC, validación, concurrencia, migración y regresión (`CP-H72-API-01` a `22`) |
| **Casos Aprobados (`APROBADO`)** | **22** | 78.6% (`22/28`) considerando todos los registros evaluados |
| **Defectos Abiertos (`ABIERTO`)** | **6** | 3 Críticos, 1 Alto, 2 Medios |
| **Casos Bloqueados (`BLOQUEADO`)** | **0** | Entorno PostgreSQL 16 + PostGIS y Redis 7 activos durante toda la auditoría |
| **Suite Focalizada HU-72 (Vitest)** | **5/5 archivos (`34/34` tests)** | `schema`, `service`, `repository`, `route` (H72+H31) y migración `077` (con mocks unitarios) |
| **Suite Completa del Repositorio (`npm test -- --run`)** | **140/140 archivos (`1421/1421` tests)** | 0 fallos, 0 omitidos |
| **Chequeo de Tipos (`npx tsc --noEmit`)** | **0 errores** | Exit code `0` |
| **Análisis Estático (`npm run lint`)** | **0 errores / 2 advertencias** | Advertencias en `scripts/seed/h72.ts:79` y `asistencia-social.finalizar.service.test.ts:1` |
| **Compilación de Producción (`npm run build`)** | **Exitosa** | Next.js 16.3.4 Turbopack compila sin errores y genera `30/30` páginas estáticas |
| **Sincronización Git / `origin/develop`** | 🔴 **156 detrás / 5 conflictos** | `git rev-list --left-right --count origin/develop...HEAD` → `156\t3`; `git merge-tree` falla con 5 conflictos |

---

## 2. Registro Técnico de Defectos Detectados

| ID Defecto | Descripción Resumida | Severidad | Archivos Afectados | Fecha Hallazgo | Estado |
|---|---|:---:|---|:---:|:---:|
| `BUG-H72-API-01` | Desfase de `156` commits frente a `origin/develop`, `5` conflictos de fusión bloqueantes y omisión de liberación `estado_operativo = 'disponible'` / auditoría `actualizado_por_id` (`087`/`088`) | Crítica | Rama Git, `src/modules/eventos-atp/asistencia-social.repository.ts`, `asistencia-social.service.ts`, `asistencia-social.schema.ts`, `route.ts`, `src/lib/openapi/index.ts`, `scripts/seed/h72.ts` | `13/12/2026 21:08` | `ABIERTO` |
| `BUG-H72-API-02` | Ausencia de validación de pertenencia (`asistente_social_id`) en `finalizarCasoSocialRepo` permite cierre horizontal de casos ajenos entre asistentes sociales (IDOR) | Crítica | `src/modules/eventos-atp/asistencia-social.repository.ts`, `src/modules/eventos-atp/asistencia-social.service.ts` | `13/12/2026 21:13` | `ABIERTO` |
| `BUG-H72-API-03` | Salas WebSocket `"centro_mando"` y `"asistente_social"` sin protección JWT en `esSalaRestringida` exponen PII ciudadana a clientes anónimos, y emisión Socket sin `try/catch` en `finalizarCasoSocialService` | Crítica | `src/lib/socket/telemetria.handler.ts`, `src/modules/eventos-atp/asistencia-social.service.ts`, `src/lib/socket/index.ts` | `13/12/2026 21:13` | `ABIERTO` |
| `BUG-H72-API-04` | Referencias explícitas a `DIDECO` y `albergue temporal` en esquemas Zod/OpenAPI, documentación API, fixture `seed:h72` y pruebas unitarias (violación Regla §3.5) | Alta | `src/modules/eventos-atp/asistencia-social.schema.ts`, `docs/api/eventos-atp.md`, `scripts/seed/h72.ts`, `src/modules/eventos-atp/__tests__/asistencia-social.finalizar.service.test.ts` | `13/12/2026 21:09` | `ABIERTO` |
| `BUG-H72-API-05` | Contradicción `X-User-Id` en `401` y OpenAPI, omisión de `requestBody.required: true`, documentación errónea de broadcast general en `docs/api/eventos-atp.md` y dispatch ambiguo en `route.ts` | Media | `src/app/api/eventos-atp/asistencia-social/[id]/route.ts`, `src/lib/openapi/index.ts`, `docs/api/eventos-atp.md` | `13/12/2026 21:12` | `ABIERTO` |
| `BUG-H72-API-06` | Colisión `23505` en `scripts/seed/h72.ts` ante incidente con evento social activo previo (`uq_evento_asistencia_social_incidente_activo`), `2` warnings ESLint y omisión de `077` en `docs/database/README.md` | Media | `scripts/seed/h72.ts`, `src/modules/eventos-atp/__tests__/asistencia-social.finalizar.service.test.ts`, `docs/database/README.md` | `13/12/2026 21:09` | `ABIERTO` |

### 2.1 Detalle Forense de Hallazgos

#### `BUG-H72-API-01` — Desfase con `origin/develop`, Conflictos de Fusión y Pérdida de Liberación/Auditoría de Asistente Social
* **Evidencia técnica:**
  * `git rev-list --left-right --count origin/develop...HEAD` retorna `156\t3`.
  * `git merge-tree --write-tree origin/develop HEAD` aborta con conflictos en `docs/api/eventos-atp.md`, `package.json`, `scripts/seed/index.ts`, `src/app/api/eventos-atp/asistencia-social/[id]/route.ts` y `src/lib/openapi/index.ts`.
  * `origin/develop` introdujo las migraciones `087_evento_asistencia_social_auditoria_asignacion.ts` (`asignado_por_id`, `asignado_en`, `actualizado_por_id`) y `088_reconciliar_asistente_social_en_mision.ts` (`reservarAsistenteSocialEnTrx` establece `usuario.estado_operativo = 'en_mision'` al asignar un caso y `liberarAsistenteSocialSiSinCasosActivosEnTrx` exige liberar al profesional a `'disponible'` al reasignar o cerrar casos).
  * `finalizarCasoSocialRepo` (`src/modules/eventos-atp/asistencia-social.repository.ts`, líneas 1232–1241) no acepta `usuarioId`, no actualiza `actualizado_por_id` y no invoca `liberarAsistenteSocialSiSinCasosActivosEnTrx`, dejando al asistente social bloqueado en `'en_mision'` tras cerrar su único caso activo. Además, `EventoAsistenciaSocialResponseSchema` omite `asignadoPor`/`asignadoEn` presentes en `origin/develop` y vuelve requeridos no opcionales `fechaCierre` y `observacionesCierre`.

#### `BUG-H72-API-02` — Escalamiento Horizontal de Privilegios (IDOR) entre Asistentes Sociales
* **Evidencia empírica en vivo:**
  * `AS-QA-H72-02` (`a7200000-0000-4000-8000-000000000012`) está asignado exclusivamente a `Andrea H72 Asistente Social` (`a7200000-0000-4000-8000-000000000001`).
  * Al autenticar a `asistente.social@valdivia.cl` (`00000000-0000-4000-8000-000000000019`, `Claudia Rojas Vidal`, rol `ASISTENTE_SOCIAL`) y ejecutar `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000012`, el backend respondió **`HTTP 200 OK`** persistiendo `"observacionesCierre": "Cerrado por tercero no asignado"`.
  * Causa raíz: `finalizarCasoSocialRepo` (línea 1213) selecciona únicamente `["id", "codigo", "estado", "eliminado_en"]` sin consultar `asistente_social_id`, ni `finalizarCasoSocialService` valida pertenencia del expediente cuando el usuario actúa con rol `ASISTENTE_SOCIAL`.

#### `BUG-H72-API-03` — Exposición WebSocket Anónima de PII en `centro_mando` / `asistente_social` y Falta de Resiliencia
* **Evidencia empírica en vivo:**
  * `SALAS_OPERATIVAS_EXACTAS` en `src/lib/socket/telemetria.handler.ts` (líneas 24–33) protege `"mapa"`, `"encargado"`, `"sala:encargados"`, `"supervisor"`, `"operaciones"`, `"call-center"`, `"admin"`, `"administrador"`, omitiendo `"centro_mando"` y `"asistente_social"`.
  * Un socket sin credenciales JWT recibió `{"ok":false,"error":"Se requiere autenticación JWT para suscribirse a la sala 'encargado'."}` al intentar unirse a `"encargado"`, pero recibió **`{"ok":true}`** al unirse a `"centro_mando"` y `"asistente_social"`.
  * Al finalizar `AS-QA-H72-01`, el socket anónimo recibió el evento `"asistencia_social:actualizada"` con datos personales del afectado (`"contactoNombre":"Rosa Morales"`, `"contactoTelefono":"+56911223344"`, `"contactoRut":"14.567.890-1"`, `"direccionTexto":"Pasaje Los Canelos 145, Guacamayo, Valdivia"`, coordenadas y dictamen).
  * Adicionalmente, `finalizarCasoSocialService` (línea 521) llama a `emitirAsistenciaSocialActualizada(respuesta)` sin `try/catch`, por lo que un error síncrono en el emisor propagaría `HTTP 500` después del `COMMIT`.

#### `BUG-H72-API-04` — Referencias a `DIDECO` y `albergue temporal` (Violación Regla §3.5)
* **Evidencia en código y OpenAPI en vivo:**
  * `GET /openapi.json` publica `"example": "Se entrega kit de emergencia y se deriva a DIDECO para seguimiento habitacional."` dentro de `FinalizarCasoSocialInput` y `EventoAsistenciaSocialResponse` (`src/modules/eventos-atp/asistencia-social.schema.ts`, líneas 366 y 437).
  * `scripts/seed/h72.ts` (línea 192) siembra en `AS-QA-H72-05`: `"Se entrega kit de emergencia, se coordina albergue temporal y se deriva a DIDECO para seguimiento habitacional."`.
  * `docs/api/eventos-atp.md` (líneas 1330 y 1345) y `src/modules/eventos-atp/__tests__/asistencia-social.finalizar.service.test.ts` (líneas 35, 94, 101, 106) replican la misma referencia prohibida.

#### `BUG-H72-API-05` — Inconsistencia de Contrato Auth (`X-User-Id`), OpenAPI, Documentación y Dispatch `route.ts`
* **Evidencia empírica en vivo:**
  * Enviar `X-User-Id: a7200000-0000-4000-8000-000000000001` sin `Authorization` devuelve `HTTP 401` con `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token> o X-User-Id."}`, contradiciendo la implementación real de `extraerUsuarioId`.
  * `GET /openapi.json` declara parámetros de cabecera `authorization` y `x-user-id` junto a `security: [{"BearerAuth":[]}]` y omite `requestBody.required: true`.
  * `docs/api/eventos-atp.md` (línea 1312) afirma `"hacia sala:encargados, encargado, asistente_social, administrador y difusión general"`, contradiciendo la línea 1119 (`asistente_social`, `centro_mando`, `sala:encargados`, `encargado`, `administrador`, sin broadcast global).
  * Enviar `{"observacionesCierre":"dictamen sin estado"}` a `PATCH /api/eventos-atp/asistencia-social/{id}` responde `HTTP 400` con `{"message":"Datos de asignación de asistente social inválidos.","errors":[{"campo":"asistenteSocialId","mensaje":"Invalid input: expected string, received undefined"}]}` porque la bifurcación en `route.ts` (línea 82) verifica únicamente `"estado" in bodyJson`.

#### `BUG-H72-API-06` — Colisión en `seed:h72`, Warnings ESLint y Catálogo de Migraciones
* **Evidencia empírica en vivo:**
  * Al existir un registro activo en `evento_asistencia_social` asociado al incidente `EN_ATENCION` seleccionado por `scripts/seed/h72.ts` (líneas 257–264), `npm run seed:h72` falla con `error: duplicate key value violates unique constraint "uq_evento_asistencia_social_incidente_activo"` (`SQLSTATE 23505`).
  * `npm run lint` reporta 2 advertencias: `'incidenteId' is defined but never used` (`scripts/seed/h72.ts:79:25`) y `Unused eslint-disable directive` (`src/modules/eventos-atp/__tests__/asistencia-social.finalizar.service.test.ts:1:1`).
  * `docs/database/README.md` (líneas 102 y 609) no enumera la migración `077` en el listado de migraciones de `evento_asistencia_social`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H72-API-01` | Desfase de 156 commits con origin/develop, 5 conflictos de fusión y omisión de liberación estado_operativo = 'disponible' / actualizado_por_id (087/088) | Integración / SCM / BD | Sistema | Crítica | Rama `feature/H72-cierre-caso-social` comparada contra `origin/develop`; migraciones `087` y `088` vigentes en `develop` | `git rev-list --left-right --count origin/develop...HEAD` y `git merge-tree --write-tree origin/develop HEAD` + inspección de `finalizarCasoSocialRepo` | `0` commits detrás de `origin/develop`, `0` conflictos de fusión, actualización de `actualizado_por_id` y liberación atómica de `usuario.estado_operativo` a `disponible` al finalizar | `156` commits detrás (`156 3`), `5` conflictos (`package.json`, `scripts/seed/index.ts`, `docs/api/eventos-atp.md`, `route.ts`, `openapi/index.ts`), sin `liberarAsistenteSocialSiSinCasosActivosEnTrx` ni `actualizado_por_id` | `ABIERTO` | `13/12/2026 21:08` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H72-API-02` | Escalamiento horizontal (IDOR): cualquier ASISTENTE_SOCIAL puede cerrar casos asignados a otro profesional | Seguridad (Autorización) | Integración (E2E) | Crítica | Caso `AS-QA-H72-02` en `EN_EVALUACION_FIBE` asignado a `Andrea H72` (`a7200000-...-0001`); segundo usuario `ASISTENTE_SOCIAL` (`asistente.social@valdivia.cl`) | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000012`; Header `Authorization: Bearer <TOKEN_OTRO_ASISTENTE>`; Body `{"estado":"FINALIZADO","observacionesCierre":"Cerrado por tercero no asignado"}` | `HTTP 403 Forbidden` impidiendo cerrar expedientes no asignados al asistente social solicitante | `HTTP 200 OK` transicionando `AS-QA-H72-02` a `FINALIZADO` pese a pertenecer a otro `asistenteSocialId` | `ABIERTO` | `13/12/2026 21:13` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H72-API-03` | Exposición anónima de PII ciudadana en salas WebSocket centro_mando y asistente_social y emisión sin try/catch | Seguridad / Tiempo Real | Integración (E2E) | Crítica | Servidor Socket.io activo; cliente WebSocket anónimo (sin JWT) ejecutando `join` a `centro_mando` y `asistente_social` antes de cerrar `AS-QA-H72-01` | Socket sin token: `["join","centro_mando"]` y `["join","asistente_social"]`; luego `PATCH .../a7200000-...-0011` con `{"estado":"FINALIZADO","observacionesCierre":"Se completa evaluación FIBE en terreno."}` | Rechazo `{ok:false}` para cliente anónimo en `centro_mando`/`asistente_social` (`0` eventos recibidos) y emisión protegida con `try/catch` post-commit | Cliente anónimo obtuvo `{ok:true}` en ambas salas y recibió `asistencia_social:actualizada` con `Rosa Morales`, `+56911223344` y `14.567.890-1`; `finalizarCasoSocialService` carece de `try/catch` | `ABIERTO` | `13/12/2026 21:13` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H72-API-04` | Violación de Regla de Negocio §3.5: referencias explícitas a DIDECO y albergue temporal en esquemas OpenAPI, docs, seed y tests | Regla de Negocio §3.5 | Contrato / Código | Alta | Código fuente y servidor activo exponiendo `GET /openapi.json` y fixture `seed:h72` | `rg -in "dideco\|albergue" src/ docs/api/ scripts/seed/h72.ts` y `GET /openapi.json` | Cero referencias operativas a DIDECO o albergues en esquemas Zod/OpenAPI, seeds, pruebas y ejemplos API | Coincidencias activas en `asistencia-social.schema.ts` (líneas 366, 437 -> visibles en `/openapi.json`), `scripts/seed/h72.ts` (línea 192), `docs/api/eventos-atp.md` (1330, 1345) y test de servicio | `ABIERTO` | `13/12/2026 21:09` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H72-API-05` | Contradicción X-User-Id en HTTP 401 y OpenAPI, omisión de requestBody.required: true, error en docs y dispatch ambiguo | Contrato / OpenAPI | Integración | Media | Servidor activo en puerto 3099 y especificación `GET /openapi.json` | `PATCH` con Header `X-User-Id` sin `Authorization`; `PATCH` con `{"observacionesCierre":"dictamen sin estado"}`; inspección de `/openapi.json` y `docs/api/eventos-atp.md` | `401` pidiendo solo `Bearer <token>`, OpenAPI sin `x-user-id` y con `requestBody.required: true`, docs sin difusión general y error claro sobre `estado` faltante | `401` anuncia `o X-User-Id`; OpenAPI expone header `x-user-id` y `requestBody.required: undefined`; `docs/api` menciona difusión general; payload sin `estado` exige `asistenteSocialId` | `ABIERTO` | `13/12/2026 21:12` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `BUG-H72-API-06` | Colisión SQLSTATE 23505 en seed:h72 por índice 084, 2 warnings ESLint y omisión de migración 077 en catálogo docs/database | Infraestructura / Calidad | Sistema | Media | Incidente `INC-EST-0004` (`EN_ATENCION`) con evento social activo previo (`AS-PREV-9999`) en PostgreSQL | `npm run seed:h72`; `npm run lint`; revisión de `docs/database/README.md` | `seed:h72` elige incidente elegible sin evento activo previo, `npm run lint` con `0` warnings y migración `077` listada en `docs/database/README.md` | `seed:h72` falla con `duplicate key value violates unique constraint "uq_evento_asistencia_social_incidente_activo"` (`23505`); `lint` reporta 2 warnings; `docs/database/README.md` omite `077` | `ABIERTO` | `13/12/2026 21:09` | `(Pendiente)` | Pendiente (Rechazado en Code Review) |
| `CP-H72-API-01` | Cierre exitoso de caso en EN_EVALUACION_FIBE vinculado a incidente con dictamen final (CA-3) | Funcional (Happy Path) | Integración (E2E) | Crítica | Caso `AS-QA-H72-01` (`a7200000-...-0011`) en `EN_EVALUACION_FIBE` tras `npm run seed:h72`; JWT de `asistente.social.h72@valdivia.cl` | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000011`; Body `{"estado":"FINALIZADO","observacionesCierre":"Evaluación FIBE completada en terreno y expediente consolidado en archivo DGRD."}` | `HTTP 200 OK`, `estado = "FINALIZADO"`, `fechaCierre` no nula, `observacionesCierre` y `actualizadoEn` persistidos en PostgreSQL | `HTTP 200 OK` con `estado: "FINALIZADO"`, `fechaCierre: "2026-12-14T00:14:48.384Z"` y dictamen persistido en `evento_asistencia_social` | `APROBADO` | `13/12/2026 21:14` | `13/12/2026 21:14` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-02` | Cierre exitoso omitiendo observacionesCierre o enviando null explícito (CA-2) | Funcional | Integración (E2E) | Alta | Caso `AS-QA-H72-02` (`a7200000-...-0012`) en `EN_EVALUACION_FIBE` | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000012` con `{"estado":"FINALIZADO"}` y con `{"estado":"FINALIZADO","observacionesCierre":null}` | `HTTP 200 OK`, `estado = "FINALIZADO"`, `fechaCierre` poblada y `observacionesCierre = null` | Ambos casos respondieron `HTTP 200 OK` con `estado: "FINALIZADO"`, `fechaCierre` poblada y `observacionesCierre: null` | `APROBADO` | `13/12/2026 21:14` | `13/12/2026 21:14` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-03` | Normalización de dictamen compuesto solo por espacios y aceptación de cota máxima de 2000 caracteres | Caso de Borde / Validación | Integración (E2E) | Media | Casos `AS-QA-H72-02` y `AS-QA-H72-01` en `EN_EVALUACION_FIBE` | `PATCH` con `observacionesCierre: "   "` (sobre `AS-QA-H72-02`) y con string de `2000` caracteres (`"x".repeat(2000)` sobre `AS-QA-H72-01`) | `HTTP 200 OK` en ambos: espacios normalizados a `observacionesCierre: null` y string de `2000` caracteres persistido íntegro | `HTTP 200 OK` con `observacionesCierre: null` para `"   "` y `HTTP 200 OK` persistiendo los `2000` caracteres exactos | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:14` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-04` | Rechazar cierre de caso en estado PENDIENTE con HTTP 409 ESTADO_NO_FINALIZABLE (CA-1) | Regla de Negocio | Integración (API) | Crítica | Caso `AS-QA-H72-03` (`a7200000-...-0013`) en estado `PENDIENTE` | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000013`; Body `{"estado":"FINALIZADO"}` | `HTTP 409 Conflict` con `codigo = "ESTADO_NO_FINALIZABLE"` y `detalles.estadoActual = "PENDIENTE"` | `HTTP 409` con `{"statusCode":409,"error":"Conflict","codigo":"ESTADO_NO_FINALIZABLE",...,"detalles":{"estadoActual":"PENDIENTE"}}` | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:13` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-05` | Rechazar cierre de caso en estado ASIGNADO con HTTP 409 ESTADO_NO_FINALIZABLE (CA-1) | Regla de Negocio | Integración (API) | Crítica | Caso `AS-QA-H72-04` (`a7200000-...-0014`) en estado `ASIGNADO` | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000014`; Body `{"estado":"FINALIZADO"}` | `HTTP 409 Conflict` con `codigo = "ESTADO_NO_FINALIZABLE"` y `detalles.estadoActual = "ASIGNADO"` | `HTTP 409` con `codigo: "ESTADO_NO_FINALIZABLE"` y `detalles: {"estadoActual":"ASIGNADO"}` | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:13` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-06` | Rechazar cierre reiterado sobre caso ya FINALIZADO preservando fecha_cierre original (CA-4) | Regla de Negocio / Idempotencia | Integración (E2E) | Alta | Caso `AS-QA-H72-05` (`a7200000-...-0015`) en estado `FINALIZADO` con `fecha_cierre` previa | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000015`; Body `{"estado":"FINALIZADO","observacionesCierre":"Intento sobreescribir"}` | `HTTP 409 Conflict` (`ESTADO_NO_FINALIZABLE`, `estadoActual = "FINALIZADO"`) y conservación intacta de `fechaCierre` original | `HTTP 409` (`ESTADO_NO_FINALIZABLE`); consulta antes y después confirmó `fechaCierre` idéntica (`2026-12-12T00:13:29.788Z`) | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:13` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-07` | Rechazar cierre de caso en estado DESCARTADO con HTTP 409 ESTADO_NO_FINALIZABLE | Regla de Negocio | Integración (API) | Alta | Caso `AS-QA-H72-06` (`a7200000-...-0016`) en estado `DESCARTADO` | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000016`; Body `{"estado":"FINALIZADO"}` | `HTTP 409 Conflict` con `codigo = "ESTADO_NO_FINALIZABLE"` y `detalles.estadoActual = "DESCARTADO"` | `HTTP 409` con `codigo: "ESTADO_NO_FINALIZABLE"` y `detalles: {"estadoActual":"DESCARTADO"}` | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:13` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-08` | Rechazar con HTTP 404 Not Found un UUID válido sin registro en evento_asistencia_social | Integridad Referencial | Integración (API) | Alta | UUID válido `99999999-9999-4999-8999-999999999999` inexistente en base de datos | `PATCH /api/eventos-atp/asistencia-social/99999999-9999-4999-8999-999999999999`; Body `{"estado":"FINALIZADO"}` | `HTTP 404 Not Found` informando caso no encontrado | `HTTP 404` con `{"message":"Caso de asistencia social con ID '99999999-9999-4999-8999-999999999999' no encontrado."}` | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:13` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-09` | Rechazar con HTTP 404 Not Found un caso eliminado lógicamente (eliminado_en IS NOT NULL) | Integridad / Soft Delete | Integración (E2E) | Alta | Registro `a7200000-...-0012` marcado en PostgreSQL con `eliminado_en = NOW()` | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000012`; Body `{"estado":"FINALIZADO"}` | `HTTP 404 Not Found` impidiendo cerrar registros con baja lógica | `HTTP 404` con `{"message":"Caso de asistencia social con ID 'a7200000-0000-4000-8000-000000000012' no encontrado."}` | `APROBADO` | `13/12/2026 21:14` | `13/12/2026 21:14` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-10` | Rechazar parámetro de ruta id con formato no UUID (HTTP 400) | Validación | Integración (API) | Media | Usuario autenticado con permiso `asistencia_social:fibe:gestionar` | `PATCH /api/eventos-atp/asistencia-social/abc`; Body `{"estado":"FINALIZADO"}` | `HTTP 400 Bad Request` detallando error en campo `id` | `HTTP 400` con `errors: [{"campo":"id","mensaje":"El identificador del evento de asistencia social debe ser un UUID válido"}]` | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:13` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-11` | Rechazar cuerpo JSON sintácticamente malformado (HTTP 400) | Validación / Robustez | Integración (API) | Media | Usuario autenticado con permiso `asistencia_social:fibe:gestionar` | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000011`; Body crudo `"{malformado"` | `HTTP 400 Bad Request` informando JSON inválido | `HTTP 400` con `{"message":"El cuerpo de la solicitud no es un JSON válido."}` | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:13` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-12` | Rechazar estado distinto de FINALIZADO, dictamen superior a 2000 caracteres o tipo no string (HTTP 400) | Validación Zod | Integración (API) | Alta | Usuario autenticado con permiso `asistencia_social:fibe:gestionar` | `PATCH` con `{"estado":"DESCARTADO"}`, con `observacionesCierre` de `2001` caracteres y con `observacionesCierre: 123` | `HTTP 400 Bad Request` en los 3 escenarios sin modificar la base de datos | Los 3 payloads respondieron `HTTP 400 Bad Request` reportando los errores exactos en `errors` | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:13` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-13` | Rechazar solicitudes sin cabecera Authorization o con token JWT inválido (HTTP 401) | Seguridad (Auth) | Integración (API) | Crítica | Endpoint activo en puerto 3099 | `PATCH .../a7200000-...-0011` sin headers y con `Authorization: Bearer token.invalido.firma` | `HTTP 401 Unauthorized` en ambos escenarios | Ambos retornaron `HTTP 401 Unauthorized` (observación de texto `X-User-Id` registrada en `BUG-H72-API-05`) | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:13` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-14` | Denegar cierre con HTTP 403 a roles sin permiso asistencia_social:fibe:gestionar | Seguridad (RBAC) | Integración (API) | Crítica | Usuarios activos `CALL_CENTER`, `SUPERVISOR` y `PATRULLA_VERIFICADORA` autenticados | `PATCH .../a7200000-...-0011` con tokens de `patricia.valenzuela@valdivia.cl`, `supervisor@valdivia.cl` y `pedro.patrulla@valdivia.cl` | `HTTP 403 Forbidden` detallando el permiso requerido `asistencia_social:fibe:gestionar` | Los 3 roles recibieron `HTTP 403` con `{"message":"No cuenta con el permiso requerido: asistencia_social:fibe:gestionar"}` | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:13` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-15` | Autorizar cierre con HTTP 200 a perfiles con permiso asistencia_social:fibe:gestionar (Asistente asignada, Encargado, Admin) | Seguridad (RBAC) | Integración (E2E) | Crítica | Casos en `EN_EVALUACION_FIBE` (`AS-QA-H72-01` y `AS-QA-H72-02`) con tokens de `ASISTENTE_SOCIAL`, `ENCARGADO` y `ADMIN` | `PATCH` ejecutado con JWT de `asistente.social.h72@valdivia.cl`, `encargado@valdivia.cl` y `admin@valdivia.cl` | `HTTP 200 OK` y transición a `FINALIZADO` para los tres perfiles autorizados | Los 3 perfiles retornaron `HTTP 200 OK` persistiendo `FINALIZADO` (falta de guarda de pertenencia entre asistentes en `BUG-H72-API-02`) | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:14` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-16` | Serialización transaccional FOR UPDATE ante dos cierres simultáneos del mismo caso (Concurrencia) | Concurrencia / ACID | Integración (E2E) | Crítica | Caso `AS-QA-H72-01` en `EN_EVALUACION_FIBE` tras reset `seed:h72` | `Promise.all` de 2 `PATCH .../a7200000-...-0011` simultáneos con dictámenes distintos (`A` y `B`) | Exactamente un `HTTP 200 OK` y un `HTTP 409 Conflict` (`ESTADO_NO_FINALIZABLE`), una sola `fecha_cierre` | Una solicitud retornó `HTTP 200 OK` (`2026-12-14T00:13:41.760Z`) y la concurrente `HTTP 409 Conflict` (`estadoActual: "FINALIZADO"`) | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:13` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-17` | Emisión WebSocket en vivo del evento asistencia_social:actualizada al Centro de Mando tras cierre (CA-5) | Tiempo Real / Socket.io | Integración (E2E) | Alta | Cliente Socket.io autenticado (`ENCARGADO`) suscrito a `encargado` y `centro_mando` | `PATCH .../a7200000-...-0011` con `{"estado":"FINALIZADO","observacionesCierre":"Se completa evaluación FIBE en terreno."}` | Recepción en vivo de `asistencia_social:actualizada` con `estado: "FINALIZADO"`, `fechaCierre` y `observacionesCierre` | Cliente autenticado recibió `asistencia_social:actualizada` con DTO completo `FINALIZADO` (fuga a anónimos abierta en `BUG-H72-API-03`) | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:13` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-18` | Independencia funcional: el cierre del caso social no altera el incidente operativo ni sus misiones vinculadas | Regresión / Dominio | Integración (E2E) | Crítica | Caso `AS-QA-H72-01` finalizado estando vinculado a incidente `INC-EST-0004` (`EN_ATENCION`) y misión `MIS-EST-0002` (`EN_CURSO`) | `GET /api/incidentes/a1e10000-0000-4000-8000-000000000004` y consulta SQL sobre `incidente` y `mision` | `incidente.estado = 'EN_ATENCION'`, `mision.estado = 'EN_CURSO'`, `mision.fecha_cierre IS NULL` e incidente expone resumen `FINALIZADO` | `INC-EST-0004` conservó `EN_ATENCION`, `MIS-EST-0002` conservó `EN_CURSO` (`fecha_cierre` nula) y detalle expuso `eventoAsistenciaSocial.estado: "FINALIZADO"` | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:13` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-19` | Migración 077_cierre_caso_social.ts: aplicación limpia, incremental sobre esquema develop y reversibilidad down/up | Base de Datos / DDL | Sistema | Alta | BD limpia y clon de esquema `develop` (`001`–`099`) | `npm run db:migrate` en BD limpia, `up(db)` sobre clon `develop`, y `down(db)` -> `up(db)` | Columnas `fecha_cierre` / `observaciones_cierre` y permiso `asistencia_social:fibe:gestionar` (`ADMIN`, `ENCARGADO`, `ASISTENTE_SOCIAL`) creados y reversibles | `55` migraciones en BD limpia; `up(db)` limpio sobre clon `develop`; `down(db)` y `up(db)` ejecutados sin errores | `APROBADO` | `13/12/2026 21:14` | `13/12/2026 21:14` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-20` | Regresión de listado FINALIZADO, ruta polimórfica H31 (PENDIENTE -> ASIGNADO) y bloqueo de reasignación sobre caso archivado | Regresión / Archivo | Integración (E2E) | Alta | `AS-QA-H72-01` cerrado, `AS-QA-H72-03` en `PENDIENTE` y `AS-QA-H72-05` en `FINALIZADO` | `GET /api/eventos-atp/asistencia-social?estado=FINALIZADO`; `PATCH .../0013` con `asistenteSocialId`; `PATCH .../0015` con `asistenteSocialId` | Listado muestra `FINALIZADO` con `fechaCierre` y dictamen; `H31` transiciona `PENDIENTE -> ASIGNADO` (`200`); `FINALIZADO` rechaza reasignación (`409`) | Listado expuso los casos cerrados con `fechaCierre`; `AS-QA-H72-03` pasó a `ASIGNADO` (`200`); `AS-QA-H72-05` rechazó reasignación con `HTTP 409` | `APROBADO` | `13/12/2026 21:14` | `13/12/2026 21:14` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-21` | Ejecución de suites Vitest focalizadas y globales, chequeo estricto de tipos TypeScript y build de producción Next.js | Automatización / Build | Unitaria / Sistema | Alta | Entorno Node/Vitest/Next.js configurado sobre la rama `feature/H72-cierre-caso-social` | `npm test -- --run` (focalizada y global), `npx tsc --noEmit` y `npm run build` | `100%` tests pasando, `tsc` con código `0` y build productivo exitoso | `5/5` archivos H72 (`34/34` tests), `140/140` archivos globales (`1421/1421` tests), `tsc` (`exit 0`) y `next build` (`30/30` páginas) aprobados | `APROBADO` | `13/12/2026 21:10` | `13/12/2026 21:10` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-22` | Ejecución idempotente de npm run seed:h72 sin colisión previa en el incidente objetivo | Infraestructura / Seed | Sistema | Media | Base de datos migrada y sin caso social previo activo distinto del fixture sobre el incidente objetivo | Ejecutar `npm run seed:h72` dos veces consecutivas y consultar `evento_asistencia_social` | `6` casos `AS-QA-H72-01..06` sembrados sin duplicados restaurando `EN_EVALUACION_FIBE` | Ambas ejecuciones finalizaron con `6` registros exactos y restauración a `EN_EVALUACION_FIBE` (colisión ante evento previo documentada en `BUG-H72-API-06`) | `APROBADO` | `13/12/2026 21:13` | `13/12/2026 21:13` | chore(seed): agregar fixture de casos sociales para H72 |

---

## 4. Bloque TSV para Importación a Planilla de Control (Google Sheets)

Contenido tabulado de 13 columnas compatible con importación directa en hoja de cálculo desde la columna A.

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H72-API-01	Desfase de 156 commits con origin/develop, 5 conflictos de fusión y omisión de liberación estado_operativo = 'disponible' / actualizado_por_id (087/088)	Integración / SCM / BD	Sistema	Crítica	Rama feature/H72-cierre-caso-social comparada contra origin/develop; migraciones 087 y 088 vigentes en develop	git rev-list --left-right --count origin/develop...HEAD y git merge-tree --write-tree origin/develop HEAD + inspección de finalizarCasoSocialRepo	0 commits detrás de origin/develop, 0 conflictos de fusión, actualización de actualizado_por_id y liberación atómica de usuario.estado_operativo a disponible al finalizar	156 commits detrás (156 3), 5 conflictos (package.json, scripts/seed/index.ts, docs/api/eventos-atp.md, route.ts, openapi/index.ts), sin liberarAsistenteSocialSiSinCasosActivosEnTrx ni actualizado_por_id	ABIERTO	13/12/2026 21:08	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H72-API-02	Escalamiento horizontal (IDOR): cualquier ASISTENTE_SOCIAL puede cerrar casos asignados a otro profesional	Seguridad (Autorización)	Integración (E2E)	Crítica	Caso AS-QA-H72-02 en EN_EVALUACION_FIBE asignado a Andrea H72 (a7200000-...-0001); segundo usuario ASISTENTE_SOCIAL (asistente.social@valdivia.cl)	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000012; Header Authorization: Bearer <TOKEN_OTRO_ASISTENTE>; Body {"estado":"FINALIZADO","observacionesCierre":"Cerrado por tercero no asignado"}	HTTP 403 Forbidden impidiendo cerrar expedientes no asignados al asistente social solicitante	HTTP 200 OK transicionando AS-QA-H72-02 a FINALIZADO pese a pertenecer a otro asistenteSocialId	ABIERTO	13/12/2026 21:13	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H72-API-03	Exposición anónima de PII ciudadana en salas WebSocket centro_mando y asistente_social y emisión sin try/catch	Seguridad / Tiempo Real	Integración (E2E)	Crítica	Servidor Socket.io activo; cliente WebSocket anónimo (sin JWT) ejecutando join a centro_mando y asistente_social antes de cerrar AS-QA-H72-01	Socket sin token: ["join","centro_mando"] y ["join","asistente_social"]; luego PATCH .../a7200000-...-0011 con {"estado":"FINALIZADO","observacionesCierre":"Se completa evaluación FIBE en terreno."}	Rechazo {ok:false} para cliente anónimo en centro_mando/asistente_social (0 eventos recibidos) y emisión protegida con try/catch post-commit	Cliente anónimo obtuvo {ok:true} en ambas salas y recibió asistencia_social:actualizada con Rosa Morales, +56911223344 y 14.567.890-1; finalizarCasoSocialService carece de try/catch	ABIERTO	13/12/2026 21:13	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H72-API-04	Violación de Regla de Negocio §3.5: referencias explícitas a DIDECO y albergue temporal en esquemas OpenAPI, docs, seed y tests	Regla de Negocio §3.5	Contrato / Código	Alta	Código fuente y servidor activo exponiendo GET /openapi.json y fixture seed:h72	rg -in "dideco|albergue" src/ docs/api/ scripts/seed/h72.ts y GET /openapi.json	Cero referencias operativas a DIDECO o albergues en esquemas Zod/OpenAPI, seeds, pruebas y ejemplos API	Coincidencias activas en asistencia-social.schema.ts (líneas 366, 437 -> visibles en /openapi.json), scripts/seed/h72.ts (línea 192), docs/api/eventos-atp.md (1330, 1345) y test de servicio	ABIERTO	13/12/2026 21:09	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H72-API-05	Contradicción X-User-Id en HTTP 401 y OpenAPI, omisión de requestBody.required: true, error en docs y dispatch ambiguo	Contrato / OpenAPI	Integración	Media	Servidor activo en puerto 3099 y especificación GET /openapi.json	PATCH con Header X-User-Id sin Authorization; PATCH con {"observacionesCierre":"dictamen sin estado"}; inspección de /openapi.json y docs/api/eventos-atp.md	401 pidiendo solo Bearer <token>, OpenAPI sin x-user-id y con requestBody.required: true, docs sin difusión general y error claro sobre estado faltante	401 anuncia o X-User-Id; OpenAPI expone header x-user-id y requestBody.required: undefined; docs/api menciona difusión general; payload sin estado exige asistenteSocialId	ABIERTO	13/12/2026 21:12	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H72-API-06	Colisión SQLSTATE 23505 en seed:h72 por índice 084, 2 warnings ESLint y omisión de migración 077 en catálogo docs/database	Infraestructura / Calidad	Sistema	Media	Incidente INC-EST-0004 (EN_ATENCION) con evento social activo previo (AS-PREV-9999) en PostgreSQL	npm run seed:h72; npm run lint; revisión de docs/database/README.md	seed:h72 elige incidente elegible sin evento activo previo, npm run lint con 0 warnings y migración 077 listada en docs/database/README.md	seed:h72 falla con duplicate key value violates unique constraint "uq_evento_asistencia_social_incidente_activo" (23505); lint reporta 2 warnings; docs/database/README.md omite 077	ABIERTO	13/12/2026 21:09	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H72-API-01	Cierre exitoso de caso en EN_EVALUACION_FIBE vinculado a incidente con dictamen final (CA-3)	Funcional (Happy Path)	Integración (E2E)	Crítica	Caso AS-QA-H72-01 (a7200000-...-0011) en EN_EVALUACION_FIBE tras npm run seed:h72; JWT de asistente.social.h72@valdivia.cl	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000011; Body {"estado":"FINALIZADO","observacionesCierre":"Evaluación FIBE completada en terreno y expediente consolidado en archivo DGRD."}	HTTP 200 OK, estado = "FINALIZADO", fechaCierre no nula, observacionesCierre y actualizadoEn persistidos en PostgreSQL	HTTP 200 OK con estado: "FINALIZADO", fechaCierre: "2026-12-14T00:14:48.384Z" y dictamen persistido en evento_asistencia_social	APROBADO	13/12/2026 21:14	13/12/2026 21:14	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-02	Cierre exitoso omitiendo observacionesCierre o enviando null explícito (CA-2)	Funcional	Integración (E2E)	Alta	Caso AS-QA-H72-02 (a7200000-...-0012) en EN_EVALUACION_FIBE	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000012 con {"estado":"FINALIZADO"} y con {"estado":"FINALIZADO","observacionesCierre":null}	HTTP 200 OK, estado = "FINALIZADO", fechaCierre poblada y observacionesCierre = null	Ambos casos respondieron HTTP 200 OK con estado: "FINALIZADO", fechaCierre poblada y observacionesCierre: null	APROBADO	13/12/2026 21:14	13/12/2026 21:14	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-03	Normalización de dictamen compuesto solo por espacios y aceptación de cota máxima de 2000 caracteres	Caso de Borde / Validación	Integración (E2E)	Media	Casos AS-QA-H72-02 y AS-QA-H72-01 en EN_EVALUACION_FIBE	PATCH con observacionesCierre: "   " (sobre AS-QA-H72-02) y con string de 2000 caracteres ("x".repeat(2000) sobre AS-QA-H72-01)	HTTP 200 OK en ambos: espacios normalizados a observacionesCierre: null y string de 2000 caracteres persistido íntegro	HTTP 200 OK con observacionesCierre: null para "   " y HTTP 200 OK persistiendo los 2000 caracteres exactos	APROBADO	13/12/2026 21:13	13/12/2026 21:14	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-04	Rechazar cierre de caso en estado PENDIENTE con HTTP 409 ESTADO_NO_FINALIZABLE (CA-1)	Regla de Negocio	Integración (API)	Crítica	Caso AS-QA-H72-03 (a7200000-...-0013) en estado PENDIENTE	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000013; Body {"estado":"FINALIZADO"}	HTTP 409 Conflict con codigo = "ESTADO_NO_FINALIZABLE" y detalles.estadoActual = "PENDIENTE"	HTTP 409 con {"statusCode":409,"error":"Conflict","codigo":"ESTADO_NO_FINALIZABLE",...,"detalles":{"estadoActual":"PENDIENTE"}}	APROBADO	13/12/2026 21:13	13/12/2026 21:13	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-05	Rechazar cierre de caso en estado ASIGNADO con HTTP 409 ESTADO_NO_FINALIZABLE (CA-1)	Regla de Negocio	Integración (API)	Crítica	Caso AS-QA-H72-04 (a7200000-...-0014) en estado ASIGNADO	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000014; Body {"estado":"FINALIZADO"}	HTTP 409 Conflict con codigo = "ESTADO_NO_FINALIZABLE" y detalles.estadoActual = "ASIGNADO"	HTTP 409 con codigo: "ESTADO_NO_FINALIZABLE" y detalles: {"estadoActual":"ASIGNADO"}	APROBADO	13/12/2026 21:13	13/12/2026 21:13	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-06	Rechazar cierre reiterado sobre caso ya FINALIZADO preservando fecha_cierre original (CA-4)	Regla de Negocio / Idempotencia	Integración (E2E)	Alta	Caso AS-QA-H72-05 (a7200000-...-0015) en estado FINALIZADO con fecha_cierre previa	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000015; Body {"estado":"FINALIZADO","observacionesCierre":"Intento sobreescribir"}	HTTP 409 Conflict (ESTADO_NO_FINALIZABLE, estadoActual = "FINALIZADO") y conservación intacta de fechaCierre original	HTTP 409 (ESTADO_NO_FINALIZABLE); consulta antes y después confirmó fechaCierre idéntica (2026-12-12T00:13:29.788Z)	APROBADO	13/12/2026 21:13	13/12/2026 21:13	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-07	Rechazar cierre de caso en estado DESCARTADO con HTTP 409 ESTADO_NO_FINALIZABLE	Regla de Negocio	Integración (API)	Alta	Caso AS-QA-H72-06 (a7200000-...-0016) en estado DESCARTADO	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000016; Body {"estado":"FINALIZADO"}	HTTP 409 Conflict con codigo = "ESTADO_NO_FINALIZABLE" y detalles.estadoActual = "DESCARTADO"	HTTP 409 con codigo: "ESTADO_NO_FINALIZABLE" y detalles: {"estadoActual":"DESCARTADO"}	APROBADO	13/12/2026 21:13	13/12/2026 21:13	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-08	Rechazar con HTTP 404 Not Found un UUID válido sin registro en evento_asistencia_social	Integridad Referencial	Integración (API)	Alta	UUID válido 99999999-9999-4999-8999-999999999999 inexistente en base de datos	PATCH /api/eventos-atp/asistencia-social/99999999-9999-4999-8999-999999999999; Body {"estado":"FINALIZADO"}	HTTP 404 Not Found informando caso no encontrado	HTTP 404 con {"message":"Caso de asistencia social con ID '99999999-9999-4999-8999-999999999999' no encontrado."}	APROBADO	13/12/2026 21:13	13/12/2026 21:13	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-09	Rechazar con HTTP 404 Not Found un caso eliminado lógicamente (eliminado_en IS NOT NULL)	Integridad / Soft Delete	Integración (E2E)	Alta	Registro a7200000-...-0012 marcado en PostgreSQL con eliminado_en = NOW()	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000012; Body {"estado":"FINALIZADO"}	HTTP 404 Not Found impidiendo cerrar registros con baja lógica	HTTP 404 con {"message":"Caso de asistencia social con ID 'a7200000-0000-4000-8000-000000000012' no encontrado."}	APROBADO	13/12/2026 21:14	13/12/2026 21:14	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-10	Rechazar parámetro de ruta id con formato no UUID (HTTP 400)	Validación	Integración (API)	Media	Usuario autenticado con permiso asistencia_social:fibe:gestionar	PATCH /api/eventos-atp/asistencia-social/abc; Body {"estado":"FINALIZADO"}	HTTP 400 Bad Request detallando error en campo id	HTTP 400 con errors: [{"campo":"id","mensaje":"El identificador del evento de asistencia social debe ser un UUID válido"}]	APROBADO	13/12/2026 21:13	13/12/2026 21:13	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-11	Rechazar cuerpo JSON sintácticamente malformado (HTTP 400)	Validación / Robustez	Integración (API)	Media	Usuario autenticado con permiso asistencia_social:fibe:gestionar	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000011; Body crudo "{malformado"	HTTP 400 Bad Request informando JSON inválido	HTTP 400 con {"message":"El cuerpo de la solicitud no es un JSON válido."}	APROBADO	13/12/2026 21:13	13/12/2026 21:13	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-12	Rechazar estado distinto de FINALIZADO, dictamen superior a 2000 caracteres o tipo no string (HTTP 400)	Validación Zod	Integración (API)	Alta	Usuario autenticado con permiso asistencia_social:fibe:gestionar	PATCH con {"estado":"DESCARTADO"}, con observacionesCierre de 2001 caracteres y con observacionesCierre: 123	HTTP 400 Bad Request en los 3 escenarios sin modificar la base de datos	Los 3 payloads respondieron HTTP 400 Bad Request reportando los errores exactos en errors	APROBADO	13/12/2026 21:13	13/12/2026 21:13	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-13	Rechazar solicitudes sin cabecera Authorization o con token JWT inválido (HTTP 401)	Seguridad (Auth)	Integración (API)	Crítica	Endpoint activo en puerto 3099	PATCH .../a7200000-...-0011 sin headers y con Authorization: Bearer token.invalido.firma	HTTP 401 Unauthorized en ambos escenarios	Ambos retornaron HTTP 401 Unauthorized (observación de texto X-User-Id registrada en BUG-H72-API-05)	APROBADO	13/12/2026 21:13	13/12/2026 21:13	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-14	Denegar cierre con HTTP 403 a roles sin permiso asistencia_social:fibe:gestionar	Seguridad (RBAC)	Integración (API)	Crítica	Usuarios activos CALL_CENTER, SUPERVISOR y PATRULLA_VERIFICADORA autenticados	PATCH .../a7200000-...-0011 con tokens de patricia.valenzuela@valdivia.cl, supervisor@valdivia.cl y pedro.patrulla@valdivia.cl	HTTP 403 Forbidden detallando el permiso requerido asistencia_social:fibe:gestionar	Los 3 roles recibieron HTTP 403 con {"message":"No cuenta con el permiso requerido: asistencia_social:fibe:gestionar"}	APROBADO	13/12/2026 21:13	13/12/2026 21:13	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-15	Autorizar cierre con HTTP 200 a perfiles con permiso asistencia_social:fibe:gestionar (Asistente asignada, Encargado, Admin)	Seguridad (RBAC)	Integración (E2E)	Crítica	Casos en EN_EVALUACION_FIBE (AS-QA-H72-01 y AS-QA-H72-02) con tokens de ASISTENTE_SOCIAL, ENCARGADO y ADMIN	PATCH ejecutado con JWT de asistente.social.h72@valdivia.cl, encargado@valdivia.cl y admin@valdivia.cl	HTTP 200 OK y transición a FINALIZADO para los tres perfiles autorizados	Los 3 perfiles retornaron HTTP 200 OK persistiendo FINALIZADO (falta de guarda de pertenencia entre asistentes en BUG-H72-API-02)	APROBADO	13/12/2026 21:13	13/12/2026 21:14	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-16	Serialización transaccional FOR UPDATE ante dos cierres simultáneos del mismo caso (Concurrencia)	Concurrencia / ACID	Integración (E2E)	Crítica	Caso AS-QA-H72-01 en EN_EVALUACION_FIBE tras reset seed:h72	Promise.all de 2 PATCH .../a7200000-...-0011 simultáneos con dictámenes distintos (A y B)	Exactamente un HTTP 200 OK y un HTTP 409 Conflict (ESTADO_NO_FINALIZABLE), una sola fecha_cierre	Una solicitud retornó HTTP 200 OK (2026-12-14T00:13:41.760Z) y la concurrente HTTP 409 Conflict (estadoActual: "FINALIZADO")	APROBADO	13/12/2026 21:13	13/12/2026 21:13	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-17	Emisión WebSocket en vivo del evento asistencia_social:actualizada al Centro de Mando tras cierre (CA-5)	Tiempo Real / Socket.io	Integración (E2E)	Alta	Cliente Socket.io autenticado (ENCARGADO) suscrito a encargado y centro_mando	PATCH .../a7200000-...-0011 con {"estado":"FINALIZADO","observacionesCierre":"Se completa evaluación FIBE en terreno."}	Recepción en vivo de asistencia_social:actualizada con estado: "FINALIZADO", fechaCierre y observacionesCierre	Cliente autenticado recibió asistencia_social:actualizada con DTO completo FINALIZADO (fuga a anónimos abierta en BUG-H72-API-03)	APROBADO	13/12/2026 21:13	13/12/2026 21:13	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-18	Independencia funcional: el cierre del caso social no altera el incidente operativo ni sus misiones vinculadas	Regresión / Dominio	Integración (E2E)	Crítica	Caso AS-QA-H72-01 finalizado estando vinculado a incidente INC-EST-0004 (EN_ATENCION) y misión MIS-EST-0002 (EN_CURSO)	GET /api/incidentes/a1e10000-0000-4000-8000-000000000004 y consulta SQL sobre incidente y mision	incidente.estado = 'EN_ATENCION', mision.estado = 'EN_CURSO', mision.fecha_cierre IS NULL e incidente expone resumen FINALIZADO	INC-EST-0004 conservó EN_ATENCION, MIS-EST-0002 conservó EN_CURSO (fecha_cierre nula) y detalle expuso eventoAsistenciaSocial.estado: "FINALIZADO"	APROBADO	13/12/2026 21:13	13/12/2026 21:13	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-19	Migración 077_cierre_caso_social.ts: aplicación limpia, incremental sobre esquema develop y reversibilidad down/up	Base de Datos / DDL	Sistema	Alta	BD limpia y clon de esquema develop (001–099)	npm run db:migrate en BD limpia, up(db) sobre clon develop, y down(db) -> up(db)	Columnas fecha_cierre / observaciones_cierre y permiso asistencia_social:fibe:gestionar (ADMIN, ENCARGADO, ASISTENTE_SOCIAL) creados y reversibles	55 migraciones en BD limpia; up(db) limpio sobre clon develop; down(db) y up(db) ejecutados sin errores	APROBADO	13/12/2026 21:14	13/12/2026 21:14	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-20	Regresión de listado FINALIZADO, ruta polimórfica H31 (PENDIENTE -> ASIGNADO) y bloqueo de reasignación sobre caso archivado	Regresión / Archivo	Integración (E2E)	Alta	AS-QA-H72-01 cerrado, AS-QA-H72-03 en PENDIENTE y AS-QA-H72-05 en FINALIZADO	GET /api/eventos-atp/asistencia-social?estado=FINALIZADO; PATCH .../0013 con asistenteSocialId; PATCH .../0015 con asistenteSocialId	Listado muestra FINALIZADO con fechaCierre y dictamen; H31 transiciona PENDIENTE -> ASIGNADO (200); FINALIZADO rechaza reasignación (409)	Listado expuso los casos cerrados con fechaCierre; AS-QA-H72-03 pasó a ASIGNADO (200); AS-QA-H72-05 rechazó reasignación con HTTP 409	APROBADO	13/12/2026 21:14	13/12/2026 21:14	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-21	Ejecución de suites Vitest focalizadas y globales, chequeo estricto de tipos TypeScript y build de producción Next.js	Automatización / Build	Unitaria / Sistema	Alta	Entorno Node/Vitest/Next.js configurado sobre la rama feature/H72-cierre-caso-social	npm test -- --run (focalizada y global), npx tsc --noEmit y npm run build	100% tests pasando, tsc con código 0 y build productivo exitoso	5/5 archivos H72 (34/34 tests), 140/140 archivos globales (1421/1421 tests), tsc (exit 0) y next build (30/30 páginas) aprobados	APROBADO	13/12/2026 21:10	13/12/2026 21:10	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-22	Ejecución idempotente de npm run seed:h72 sin colisión previa en el incidente objetivo	Infraestructura / Seed	Sistema	Media	Base de datos migrada y sin caso social previo activo distinto del fixture sobre el incidente objetivo	Ejecutar npm run seed:h72 dos veces consecutivas y consultar evento_asistencia_social	6 casos AS-QA-H72-01..06 sembrados sin duplicados restaurando EN_EVALUACION_FIBE	Ambas ejecuciones finalizaron con 6 registros exactos y restauración a EN_EVALUACION_FIBE (colisión ante evento previo documentada en BUG-H72-API-06)	APROBADO	13/12/2026 21:13	13/12/2026 21:13	chore(seed): agregar fixture de casos sociales para H72
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables

### 5.1 Verificación Git, Análisis Estático, Build y Suites Vitest

#### 1) Auditoría Git respecto a `origin/develop` (`BUG-H72-API-01`)

```bash
git rev-list --left-right --count origin/develop...HEAD
git merge-tree --write-tree origin/develop HEAD
```

Salida real observada:

```text
156	3
Auto-fusionando docs/api/eventos-atp.md
CONFLICTO (contenido): Conflicto de fusión en docs/api/eventos-atp.md
Auto-fusionando docs/database/README.md
Auto-fusionando package.json
CONFLICTO (contenido): Conflicto de fusión en package.json
Auto-fusionando scripts/seed/index.ts
CONFLICTO (contenido): Conflicto de fusión en scripts/seed/index.ts
Auto-fusionando src/app/api/eventos-atp/asistencia-social/[id]/route.ts
CONFLICTO (contenido): Conflicto de fusión en src/app/api/eventos-atp/asistencia-social/[id]/route.ts
Auto-fusionando src/lib/openapi/index.ts
CONFLICTO (contenido): Conflicto de fusión en src/lib/openapi/index.ts
```

#### 2) Pruebas unitarias focalizadas de HU-72 y regresión completa (Vitest)

```bash
npm test -- --run \
  src/modules/eventos-atp/__tests__/asistencia-social.finalizar.schema.test.ts \
  src/modules/eventos-atp/__tests__/asistencia-social.finalizar.service.test.ts \
  src/modules/eventos-atp/__tests__/asistencia-social.finalizar.repository.test.ts \
  'src/app/api/eventos-atp/asistencia-social/[id]/__tests__/route.test.ts' \
  src/lib/db/migrations/__tests__/077_cierre_caso_social.test.ts

npm test -- -t "H72|finalizarCasoSocialRepo"
npm test -- --run
```

Salida real observada:

```text
 ✓ src/lib/db/migrations/__tests__/077_cierre_caso_social.test.ts (4 tests) 4ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social.finalizar.schema.test.ts (5 tests) 5ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social.finalizar.repository.test.ts (5 tests) 6ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social.finalizar.service.test.ts (5 tests) 6ms
 ✓ src/app/api/eventos-atp/asistencia-social/[id]/__tests__/route.test.ts (15 tests) 17ms

 Test Files  5 passed (5)
      Tests  34 passed (34)

Suite global (npm test -- --run):
 Test Files  140 passed (140)
      Tests  1421 passed (1421)
   Duration  10.31s
```

#### 3) Chequeo de tipos, ESLint, build y verificación de regla §3.5 (`BUG-H72-API-04`, `BUG-H72-API-06`)

```bash
npx tsc --noEmit
npm run lint
npm run build
rg -n -i -e "dideco" -e "albergue" src/ docs/api/ docs/database/ scripts/
```

Salida real observada:

```text
npx tsc --noEmit -> exit code 0

npm run lint:
/home/ds2fery/Documentos/Proyecto/sgrai-uach/api/scripts/seed/h72.ts
  79:25  warning  'incidenteId' is defined but never used  @typescript-eslint/no-unused-vars
/home/ds2fery/Documentos/Proyecto/sgrai-uach/api/src/modules/eventos-atp/__tests__/asistencia-social.finalizar.service.test.ts
  1:1  warning  Unused eslint-disable directive (no problems were reported from '@typescript-eslint/no-explicit-any')
✖ 2 problems (0 errors, 2 warnings)

npm run build:
✓ Compiled successfully in 8.7s
✓ Finished TypeScript in 12.5s
✓ Generating static pages using 15 workers (30/30) in 166ms

rg -n -i -e "dideco" -e "albergue" ...:
scripts/seed/h72.ts:192: "Se entrega kit de emergencia, se coordina albergue temporal y se deriva a DIDECO para seguimiento habitacional."
docs/api/eventos-atp.md:1330,1345: "Se entrega kit de emergencia y se deriva a DIDECO para seguimiento habitacional."
src/modules/eventos-atp/asistencia-social.schema.ts:366,437: example: "Se entrega kit de emergencia y se deriva a DIDECO para seguimiento habitacional."
src/modules/eventos-atp/__tests__/asistencia-social.finalizar.service.test.ts:35,94,101,106: "...y se deriva a DIDECO."
```

---

### 5.2 Reproducción en Vivo (`cURL`, Concurrencia, WebSocket y PostgreSQL)

#### 1) Migración limpia, seed y obtención de tokens JWT

```bash
export DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h72"
export REDIS_URL="redis://localhost:6001"
export BASE_URL="http://localhost:3099"

npm run db:migrate && npm run db:seed

export TOKEN_ASISTENTE=$(curl -sS -X POST "${BASE_URL}/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"asistente.social.h72@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')

export TOKEN_OTRO_ASISTENTE=$(curl -sS -X POST "${BASE_URL}/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"asistente.social@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')

export TOKEN_CALL_CENTER=$(curl -sS -X POST "${BASE_URL}/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"patricia.valenzuela@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')
```

#### 2) Cierre exitoso (`CP-H72-API-01`) e independencia de incidente (`CP-H72-API-18`)

```bash
curl -sS -i -X PATCH "${BASE_URL}/api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000011" \
  -H "Authorization: Bearer ${TOKEN_ASISTENTE}" \
  -H "Content-Type: application/json" \
  -d '{"estado":"FINALIZADO","observacionesCierre":"Evaluación FIBE completada en terreno y expediente consolidado en archivo DGRD."}'
```

Respuesta HTTP real obtenida:

```json
HTTP/1.1 200 OK
{
  "message": "Caso de asistencia social finalizado exitosamente.",
  "data": {
    "id": "a7200000-0000-4000-8000-000000000011",
    "codigo": "AS-QA-H72-01",
    "estado": "FINALIZADO",
    "fechaCierre": "2026-12-14T00:14:48.384Z",
    "observacionesCierre": "Evaluación FIBE completada en terreno y expediente consolidado en archivo DGRD.",
    "incidenteId": "a1e10000-0000-4000-8000-000000000004",
    "incidenteCodigo": "INC-EST-0004",
    "asistenteSocialId": "a7200000-0000-4000-8000-000000000001",
    "asistenteSocialNombre": "Andrea H72 Asistente Social"
  }
}
```

Verificación en PostgreSQL del incidente y misión vinculados (`CP-H72-API-18`):

```sql
SELECT id, codigo, estado FROM incidente WHERE id = 'a1e10000-0000-4000-8000-000000000004';
-- Resultado: a1e10000-0000-4000-8000-000000000004 | INC-EST-0004 | EN_ATENCION

SELECT id, codigo, estado, fecha_cierre FROM mision WHERE incidente_id = 'a1e10000-0000-4000-8000-000000000004';
-- Resultado: d1e10000-0000-4000-8000-000000000002 | MIS-EST-0002 | EN_CURSO | NULL
```

#### 3) Rechazos de estado, RBAC, validación y `X-User-Id` (`CP-H72-API-04`..`14`, `BUG-H72-API-05`)

```bash
# Caso en PENDIENTE (409 ESTADO_NO_FINALIZABLE)
curl -sS -i -X PATCH "${BASE_URL}/api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000013" \
  -H "Authorization: Bearer ${TOKEN_ASISTENTE}" \
  -H "Content-Type: application/json" \
  -d '{"estado":"FINALIZADO"}'

# Rol CALL_CENTER sin permiso asistencia_social:fibe:gestionar (403 Forbidden)
curl -sS -i -X PATCH "${BASE_URL}/api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000011" \
  -H "Authorization: Bearer ${TOKEN_CALL_CENTER}" \
  -H "Content-Type: application/json" \
  -d '{"estado":"FINALIZADO"}'

# Cabecera X-User-Id sin Authorization (BUG-H72-API-05 -> 401 contradictorio)
curl -sS -i -X PATCH "${BASE_URL}/api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000011" \
  -H "X-User-Id: a7200000-0000-4000-8000-000000000001" \
  -H "Content-Type: application/json" \
  -d '{"estado":"FINALIZADO"}'
```

Respuestas reales obtenidas:

```json
// 1) HTTP 409 Conflict (PENDIENTE)
{"statusCode":409,"error":"Conflict","codigo":"ESTADO_NO_FINALIZABLE","message":"El caso social 'AS-QA-H72-03' se encuentra en estado 'PENDIENTE' y no puede finalizarse. Solo se permite el cierre desde 'EN_EVALUACION_FIBE'.","detalles":{"estadoActual":"PENDIENTE"}}

// 2) HTTP 403 Forbidden (CALL_CENTER)
{"message":"No cuenta con el permiso requerido: asistencia_social:fibe:gestionar"}

// 3) HTTP 401 Unauthorized (X-User-Id)
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token> o X-User-Id."}
```

#### 4) Reproducción de IDOR (`BUG-H72-API-02`), fuga WebSocket anónima (`BUG-H72-API-03`) y concurrencia (`CP-H72-API-16`)

```bash
# Reproducción BUG-H72-API-02: segundo asistente social cierra AS-QA-H72-02 asignado a Andrea H72
curl -sS -i -X PATCH "${BASE_URL}/api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000012" \
  -H "Authorization: Bearer ${TOKEN_OTRO_ASISTENTE}" \
  -H "Content-Type: application/json" \
  -d '{"estado":"FINALIZADO","observacionesCierre":"Cerrado por tercero no asignado"}'
```

Salida real observada (`BUG-H72-API-02`):

```text
HTTP/1.1 200 OK
{"message":"Caso de asistencia social finalizado exitosamente.","data":{"id":"a7200000-0000-4000-8000-000000000012","codigo":"AS-QA-H72-02","estado":"FINALIZADO",...,"asistenteSocialId":"a7200000-0000-4000-8000-000000000001"}}
```

Evidencia WebSocket (`BUG-H72-API-03`) y concurrencia (`CP-H72-API-16`):

```text
WS_JOINS (sin JWT):
  encargado        -> [{"ok":false,"error":"Se requiere autenticación JWT para suscribirse a la sala 'encargado'."}]
  centro_mando     -> [{"ok":true}]
  asistente_social -> [{"ok":true}]

WS_ANON_EVENTS (recibidos tras cierre de AS-QA-H72-01):
  [{"event":"asistencia_social:actualizada","data":{"id":"a7200000-0000-4000-8000-000000000011","codigo":"AS-QA-H72-01","estado":"FINALIZADO","contactoNombre":"Rosa Morales","contactoTelefono":"+56911223344","contactoRut":"14.567.890-1",...}}]

Concurrencia Promise.all sobre AS-QA-H72-01:
  CONCURRENT_1: 409 El caso social 'AS-QA-H72-01' se encuentra en estado 'FINALIZADO'... { estadoActual: 'FINALIZADO' }
  CONCURRENT_2: 200 Caso de asistencia social finalizado exitosamente. 2026-12-14T00:13:41.760Z
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (HU-72)

| Criterio de Aceptación / Requisito | Cobertura en Backend (`sgrai-api`) | Casos y Defectos Vinculados | Estado en Auditoría |
|---|---|---|:---:|
| **CA-1:** Habilitar acción 'Finalizar Caso Social' solo cuando el caso esté en `EN_EVALUACION_FIBE` | Rechazo `409 ESTADO_NO_FINALIZABLE` para `PENDIENTE`, `ASIGNADO`, `FINALIZADO` y `DESCARTADO` (`finalizarCasoSocialRepo`) | `CP-H72-API-01`, `CP-H72-API-04`, `05`, `06`, `07` | 🟢 **CUMPLIDO** |
| **CA-2:** Permitir ingreso opcional de resumen de dictamen final al confirmar el cierre | `observacionesCierre` opcional/nullable (`max 2000`), trim y normalización de espacios a `null` (`FinalizarCasoSocialInputSchema`, servicio) | `CP-H72-API-02`, `CP-H72-API-03`, `CP-H72-API-12`, `BUG-H72-API-04` | 🟡 **CON OBSERVACIONES (`BUG-H72-API-04`)** |
| **CA-3:** Transicionar `evento_asistencia_social.estado` a `FINALIZADO` y registrar `fecha_cierre` | Transacción `FOR UPDATE`, `fecha_cierre = CURRENT_TIMESTAMP`, migración `077`; falta liberar `estado_operativo` y auditar `actualizado_por_id` frente a `develop` | `CP-H72-API-01`, `CP-H72-API-16`, `CP-H72-API-19`, `BUG-H72-API-01` | 🔴 **BLOQUEADO (`BUG-H72-API-01`)** |
| **CA-4:** Reflejar estado `FINALIZADO` y archivado de lectura en tabla | Listado `GET /api/eventos-atp/asistencia-social` expone `FINALIZADO`, `fechaCierre` y `observacionesCierre`; bloquea reasignación (`409`) y re-cierre (`409`) | `CP-H72-API-06`, `CP-H72-API-20` | 🟢 **CUMPLIDO** |
| **CA-5:** Emitir evento WebSocket `asistencia_social:actualizada` hacia el Centro de Mando | Emisión multi-sala a `asistente_social`, `centro_mando`, `sala:encargados`, `encargado` y `administrador`, con exposición anónima en `centro_mando`/`asistente_social` y sin `try/catch` | `CP-H72-API-17`, `BUG-H72-API-03`, `BUG-H72-API-05` | 🔴 **BLOQUEADO (`BUG-H72-API-03`)** |
| **Seguridad RBAC (`asistencia_social:fibe:gestionar`):** Permiso y pertenencia del expediente | Validación RBAC `401`/`403` operativa por permiso, pero sin validación de pertenencia (`asistente_social_id`) ni alineación OpenAPI `BearerAuth` | `CP-H72-API-13`, `14`, `15`, `BUG-H72-API-02`, `BUG-H72-API-05` | 🔴 **BLOQUEADO (`BUG-H72-API-02`)** |
| **Nota Adicional:** Independencia del incidente operativo vinculado | El cierre de `AS-QA-H72-01` mantiene intacto `INC-EST-0004` (`EN_ATENCION`) y `MIS-EST-0002` (`EN_CURSO`) | `CP-H72-API-18` | 🟢 **CUMPLIDO** |

---

## 7. Referencia de Fixture Seed (`npm run seed:h72`)

El módulo `h72` (`scripts/seed/h72.ts`) siembra un usuario Asistente Social dedicado (`asistente.social.h72@valdivia.cl` / `Valdivia2026!`) y seis casos con códigos fijos:

| Código | Estado | Uso en QA |
|---|---|---|
| `AS-QA-H72-01` | `EN_EVALUACION_FIBE` | Cierre exitoso; vinculado al incidente `EN_ATENCION` más reciente si existe |
| `AS-QA-H72-02` | `EN_EVALUACION_FIBE` | Cierre de caso independiente |
| `AS-QA-H72-03` | `PENDIENTE` | Control de estado no finalizable |
| `AS-QA-H72-04` | `ASIGNADO` | Control de estado no finalizable |
| `AS-QA-H72-05` | `FINALIZADO` | Control de archivo de lectura con fecha y dictamen |
| `AS-QA-H72-06` | `DESCARTADO` | Control de registro histórico sin cierre |

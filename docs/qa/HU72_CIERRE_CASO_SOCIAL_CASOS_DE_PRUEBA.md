# Informe de Auditoría Técnica, Re-Test y Matriz de Casos de Prueba (QA) — HU-72: Cierre Oficial de Caso Social (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres (DGRD), Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP / Asistencia Social (`sgrai-api` — `PATCH /api/eventos-atp/asistencia-social/{id}`).  
> **Historia de Usuario:** HU-72 — *"Como Asistente social quiero decretar el cierre oficial de un caso de asistencia social una vez completada la evaluación de terreno, para dar por finalizada la intervención social de emergencia y consolidar el expediente en el archivo comunal de la DGRD."*  
> **Desarrollador Asignado:** `Jonagu1`  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Redis + Socket.io 4.8.3 + Zod + OpenAPI 3.0 + Vitest 3.2.7).  
> **Rama Git Auditada:** `feature/H72-cierre-caso-social`  
> **Fecha de Auditoría Inicial:** `13/12/2026 21:08 - 21:16`  
> **Fecha de Re-Test Integral:** `15/12/2026 23:03 - 23:07`  
> **Estado Global del Dictamen QA:** 🟢 **APROBADO EN RE-TEST — 6 Defectos Corregidos / 0 Defectos Abiertos (`30/30` registros validados)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica y Re-Test

Se ejecutó la auditoría técnica inicial (`13/12/2026`) y el posterior **Re-Test integral (`15/12/2026`)** sobre la rama `feature/H72-cierre-caso-social` tras la integración con `origin/develop` y la aplicación de las correcciones comprometidas. El proceso incluyó inspección forense de código fuente, verificación de convergencia Git contra `origin/develop`, ejecución de análisis estático (`next typegen && tsc --noEmit`, `eslint`), compilación de producción (`next build`), suites automatizadas Vitest focalizadas y globales, validación de migraciones Kysely (`100_cierre_caso_social.ts`) desde base limpia y rollback `down/up`, pruebas de resiliencia del seed `seed:h72`, ejecución HTTP/JSON y WebSocket en vivo contra PostgreSQL 16 + PostGIS + Redis 7, concurrencia (`Promise.all`) y verificación del contrato OpenAPI 3.0 (`GET /openapi.json`).

### 1.1 Síntesis de Verificación de Defectos (Re-Test)

Los **6 defectos reales** levantados en la auditoría inicial quedaron **resueltos y verificados empíricamente** durante el Re-Test:

1. **Convergencia Git con `origin/develop`, migración `100`, liberación operativa y auditoría (`BUG-H72-API-01` — `CORREGIDO`):** La rama se encuentra sincronizada a `0` commits detrás de `origin/develop` (`0\t6`) y con `0` conflictos de fusión (`git merge-tree --write-tree` con código de salida `0`), incorporando HU-71 y las migraciones `047`, `087` y `088`. La migración fue renumerada a `100_cierre_caso_social.ts`. `finalizarCasoSocialRepo` registra `actualizado_por_id = actor.id` e invoca `liberarAsistenteSocialSiSinCasosActivosEnTrx`: se comprobó en vivo que al cerrar uno de múltiples casos activos el titular conserva `estado_operativo = 'en_mision'`, y al finalizar su último caso activo (ya sea por el propio asistente o por `ENCARGADO`/`ADMIN`) se libera atómicamente a `'disponible'`. `EventoAsistenciaSocialResponseSchema` expone `asignadoPor`, `asignadoEn` y los campos FIBE (`folioFibe`, `nivelDanoVivienda`, `observacionesFibe`, `fibeRegistradaEn`, `fibeRegistradaPorId`).
2. **Mitigación de escalamiento horizontal / IDOR (`BUG-H72-API-02` — `CORREGIDO`):** `finalizarCasoSocialRepo` restringe la operación cuando `actor.rol === "Asistente Social"` verificando `caso.asistente_social_id === actor.id`. En vivo, un segundo usuario con rol `ASISTENTE_SOCIAL` (`asistente.social@valdivia.cl`) intentando finalizar `AS-QA-H72-02` recibió `HTTP 403 Forbidden`, mientras que `ENCARGADO` y `ADMIN` conservaron alcance global (`HTTP 200 OK`).
3. **Protección JWT/RBAC en salas Socket.io y resiliencia post-commit (`BUG-H72-API-03` — `CORREGIDO`):** `SALAS_OPERATIVAS_EXACTAS` en `src/lib/socket/telemetria.handler.ts` incorporó `"centro_mando"` y `"asistente_social"`, exigiendo JWT válido y pertenencia al rol autorizado en `verificarAutorizacionSala`. En vivo, un cliente anónimo y un usuario `PATRULLA_VERIFICADORA` recibieron `{"ok":false,...}` y `0` eventos al intentar unirse, mientras que `ENCARGADO` y `ASISTENTE_SOCIAL` autenticados recibieron `asistencia_social:actualizada`. Además, `finalizarCasoSocialService` envuelve `emitirAsistenciaSocialActualizada` en `try/catch`.
4. **Cumplimiento de Regla de Negocio §3.5 / Exclusión de DIDECO y Albergues (`BUG-H72-API-04` — `CORREGIDO`):** Se eliminaron las menciones operativas a DIDECO y albergues temporales de `asistencia-social.schema.ts`, `/openapi.json`, `scripts/seed/h72.ts`, `docs/api/eventos-atp.md` y pruebas unitarias. La inspección sobre `GET /openapi.json` en vivo arrojó `0` coincidencias para `/dideco|albergue/i`.
5. **Alineación de autenticación `BearerAuth`, contrato OpenAPI y dispatch de `PATCH` (`BUG-H72-API-05` — `CORREGIDO`):** `route.ts` exige únicamente `Authorization: Bearer <token>` en el mensaje `401`; `/openapi.json` elimina el parámetro `x-user-id` y declara `requestBody.required: true`; `docs/api/eventos-atp.md` documenta la emisión multi-sala sin broadcast global; y el dispatch polimórfico responde `HTTP 400` específico tanto ante solicitudes sin `estado` ni `asistenteSocialId` (`{"campo":"solicitud"}`) como ante combinaciones ambiguas de ambos campos.
6. **Resiliencia del fixture `seed:h72`, limpieza de ESLint y catálogo DDL (`BUG-H72-API-06` — `CORREGIDO`):** `scripts/seed/h72.ts` limpia previamente `AS-QA-H72-*` y filtra incidentes `EN_ATENCION` sin eventos sociales activos no descartados (`eliminado_en IS NULL AND estado <> 'DESCARTADO'`), evitando colisiones `SQLSTATE 23505` frente al índice `084` incluso con un evento previo activo en `INC-EST-0004`. `npm run lint` culmina con `0` errores y `0` advertencias, y `docs/database/README.md` documenta `fecha_cierre`, `observaciones_cierre` y la migración `100_cierre_caso_social.ts`.

### 1.2 Cobertura y Resultados Cuantitativos (Re-Test `15/12/2026`)

| Métrica de Calidad | Resultado Inicial | Resultado Re-Test | Observaciones Técnicas |
|---|:---:|:---:|---|
| **Total de Registros en Matriz** | **28** | **30** | 6 defectos verificados (`BUG-H72-API-01` a `06`) + 24 casos funcionales, RBAC, validación, concurrencia, E2E y archivo (`CP-H72-API-01` a `24`) |
| **Defectos Corregidos / Casos Aprobados** | **22/28** (`78.6%`) | **30/30 (`100%`)** | 6 en estado `CORREGIDO` + 24 en estado `APROBADO` |
| **Defectos Abiertos (`ABIERTO`)** | **6** | **0** | 0 Críticos, 0 Altos, 0 Medios pendientes |
| **Casos Bloqueados (`BLOQUEADO`)** | **0** | **0** | Entorno PostgreSQL 16 + PostGIS y Redis 7 activos durante todo el Re-Test |
| **Suite Focalizada HU-72 / OpenAPI / Vínculos** | **5/5 (`34/34`)** | **7/7 archivos (`56/56` tests)** | `100_cierre_caso_social` (4), `schema` (5), `repository` (7), `service` (6), `route` H72+H31 (18), `vinculacion` (15), `openapi` (1) |
| **Suite Socket.io (`src/lib/socket/`)** | — | **6/6 archivos (`28/28` tests)** | Salas operativas, telemetría, hitos y eventos ATP/recuperación |
| **Suite Completa (`npm test -- --run`)** | **140/140 (`1421/1421`)** | **194/194 archivos (`1762/1762` tests)** | 0 fallos, 0 omitidos (`Duration: 14.09s`) |
| **Chequeo de Tipos (`npm run typecheck`)** | **0 errores** | **0 errores** | `next typegen && tsc --noEmit` (Exit code `0`) |
| **Análisis Estático (`npm run lint`)** | **0 errores / 2 warnings** | **0 errores / 0 warnings** | Sin errores ni advertencias |
| **Compilación (`npm run build`)** | **Exitosa (`30/30`)** | **Exitosa (`34/34` páginas)** | Next.js 16.3.4 Turbopack (`Compiled successfully in 4.8s`, TS `17.5s`) |
| **Sincronización Git / `origin/develop`** | **156 detrás / 5 conflictos** | 🟢 **0 detrás / 0 conflictos** | `git rev-list --left-right --count origin/develop...HEAD` → `0\t6`; `git merge-tree` exit code `0` |

---

## 2. Registro Técnico de Defectos y Verificación de Cierre

| ID Defecto | Descripción Resumida | Severidad | Archivos Afectados | Fecha Hallazgo | Fecha Re-Test | Estado |
|---|---|:---:|---|:---:|:---:|:---:|
| `BUG-H72-API-01` | Desfase de `156` commits con `origin/develop`, `5` conflictos de fusión y omisión de liberación `estado_operativo = 'disponible'` / auditoría `actualizado_por_id` (`087`/`088`) | Crítica | Rama Git, `src/lib/db/migrations/100_cierre_caso_social.ts`, `src/modules/eventos-atp/asistencia-social.repository.ts`, `asistencia-social.schema.ts`, `asistencia-social.service.ts` | `13/12/2026 21:08` | `15/12/2026 23:07` | `CORREGIDO` |
| `BUG-H72-API-02` | Ausencia de validación de pertenencia (`asistente_social_id`) en `finalizarCasoSocialRepo` permitía cierre horizontal entre asistentes sociales (IDOR) | Crítica | `src/modules/eventos-atp/asistencia-social.repository.ts`, `src/modules/eventos-atp/asistencia-social.service.ts` | `13/12/2026 21:13` | `15/12/2026 23:06` | `CORREGIDO` |
| `BUG-H72-API-03` | Salas WebSocket `"centro_mando"` y `"asistente_social"` sin protección JWT en `esSalaRestringida` y emisión Socket sin `try/catch` en `finalizarCasoSocialService` | Crítica | `src/lib/socket/telemetria.handler.ts`, `src/modules/eventos-atp/asistencia-social.service.ts` | `13/12/2026 21:13` | `15/12/2026 23:06` | `CORREGIDO` |
| `BUG-H72-API-04` | Referencias explícitas a `DIDECO` y `albergue temporal` en esquemas Zod/OpenAPI, documentación API, fixture `seed:h72` y pruebas unitarias | Alta | `src/modules/eventos-atp/asistencia-social.schema.ts`, `docs/api/eventos-atp.md`, `scripts/seed/h72.ts`, `src/modules/eventos-atp/__tests__/asistencia-social.finalizar.service.test.ts` | `13/12/2026 21:09` | `15/12/2026 23:06` | `CORREGIDO` |
| `BUG-H72-API-05` | Contradicción `X-User-Id` en `401` y OpenAPI, omisión de `requestBody.required: true`, error en docs y dispatch ambiguo en `route.ts` | Media | `src/app/api/eventos-atp/asistencia-social/[id]/route.ts`, `src/lib/openapi/index.ts`, `docs/api/eventos-atp.md` | `13/12/2026 21:12` | `15/12/2026 23:06` | `CORREGIDO` |
| `BUG-H72-API-06` | Colisión `23505` en `scripts/seed/h72.ts` ante incidente con evento social activo previo (`084`), `2` warnings ESLint y omisión en `docs/database/README.md` | Media | `scripts/seed/h72.ts`, `src/modules/eventos-atp/__tests__/asistencia-social.finalizar.service.test.ts`, `docs/database/README.md` | `13/12/2026 21:09` | `15/12/2026 23:05` | `CORREGIDO` |

### 2.1 Evidencia Forense de Corrección en Re-Test

* **`BUG-H72-API-01` (`CORREGIDO`):** Se ejecutó flujo multi-caso (`AS-QA-H72-02` cerrado por `ADMIN` mientras `AS-QA-H72-04` seguía activo → `estado_operativo` permaneció `'en_mision'`), seguido del cierre del último caso activo `AS-QA-H72-04` por `ADMIN` → PostgreSQL registró transición automática a `estado_operativo = 'disponible'`. En el flujo `H28 → H31 → H71 → H72`, tras cerrar el único caso de `asistente.social@valdivia.cl`, quedó habilitada para recibir una nueva asignación H31 (`HTTP 200 OK`). `actualizado_por_id` almacenó exactamente el UUID del actor en todos los cierres.
* **`BUG-H72-API-02` (`CORREGIDO`):** Al autenticar a `asistente.social@valdivia.cl` (`00000000-...-0019`, rol `ASISTENTE_SOCIAL`) y ejecutar `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000012` (asignado a `Andrea H72`), el servidor devolvió `HTTP 403 Forbidden` con `{"message":"No está autorizado para finalizar un caso asignado a otro profesional."}`.
* **`BUG-H72-API-03` (`CORREGIDO`):** Al conectar un cliente WebSocket sin token JWT y otro con rol `PATRULLA_VERIFICADORA`, `join` a `"centro_mando"` y `"asistente_social"` fue rechazado (`{"ok":false,...}`) recibiendo `0` eventos al cerrarse `AS-QA-H72-01`. En paralelo, los sockets autenticados de `ENCARGADO` y `ASISTENTE_SOCIAL` recibieron el evento `asistencia_social:actualizada` íntegro. La prueba unitaria en `asistencia-social.finalizar.service.test.ts` verifica además que un fallo síncrono en `emitirAsistenciaSocialActualizada` no revierte ni convierte en `500` la respuesta HTTP.
* **`BUG-H72-API-04` (`CORREGIDO`):** `rg -n -i -e "dideco" -e "albergue" src/ docs/api/ docs/database/ scripts/` retornó cero coincidencias dentro del alcance de HU-72 y OpenAPI (`GET /openapi.json` validado en vivo con `!/dideco|albergue/i`).
* **`BUG-H72-API-05` (`CORREGIDO`):** `GET /openapi.json` expone `security: [{"BearerAuth":[]}]`, únicamente el parámetro `id` y `requestBody.required: true`. Enviar `X-User-Id` sin JWT responde `401` exigiendo exclusivamente `Authorization: Bearer <token>`. Enviar `{"observacionesCierre":"dictamen sin estado"}` o `{}` responde `400` (`campo: "solicitud"`), y combinar `estado` con `asistenteSocialId` responde `400` informando ambigüedad.
* **`BUG-H72-API-06` (`CORREGIDO`):** Se insertó manualmente un caso activo previo (`AS-PREV-9999`) vinculado a `INC-EST-0004` (`EN_ATENCION`) y se ejecutó `npm run seed:h72`: el script completó con código `0`, esquivó la colisión `23505` y vinculó `AS-QA-H72-01` al siguiente incidente elegible sin evento activo (`INC-QA-H25-03`). `npm run lint` arrojó `0` errores y `0` advertencias, y `docs/database/README.md` (líneas 646, 647 y 838) refleja columnas y migración `100_cierre_caso_social.ts`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H72-API-01` | Convergencia Git con origin/develop, migración 100, liberación estado_operativo = 'disponible' y auditoría actualizado_por_id | Integración / SCM / BD | Sistema | Crítica | Rama `feature/H72-cierre-caso-social` sincronizada con `origin/develop`; migraciones `047`, `087`, `088` y `100` aplicadas | `git rev-list --left-right --count origin/develop...HEAD`, `git merge-tree --write-tree origin/develop HEAD` y cierre multi-caso y final con validación SQL | `0` commits detrás de `origin/develop`, `0` conflictos, `actualizado_por_id` persistido y liberación atómica de `estado_operativo` a `disponible` solo al cerrar el último caso activo | `0` detrás (`0 6`), `0` conflictos (`merge-tree` exit 0); `en_mision` conservado con `0014` activo y liberado a `disponible` tras cerrar `0014`; `actualizado_por_id` persistido | `CORREGIDO` | `13/12/2026 21:08` | `15/12/2026 23:07` | fix(api): corregir cierre de caso social y contrato HU-72 |
| `BUG-H72-API-02` | Prevención de escalamiento horizontal (IDOR) entre Asistentes Sociales al finalizar expedientes ajenos | Seguridad (Autorización) | Integración (E2E) | Crítica | Caso `AS-QA-H72-02` en `EN_EVALUACION_FIBE` asignado a `Andrea H72` (`a7200000-...-0001`); usuario `asistente.social@valdivia.cl` (`ASISTENTE_SOCIAL`) | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000012`; Header `Authorization: Bearer <TOKEN_OTRO_ASISTENTE>`; Body `{"estado":"FINALIZADO","observacionesCierre":"Cerrado por tercero no asignado"}` | `HTTP 403 Forbidden` impidiendo cerrar expedientes no asignados al asistente social solicitante | `HTTP 403 Forbidden` con `{"message":"No está autorizado para finalizar un caso asignado a otro profesional."}` | `CORREGIDO` | `13/12/2026 21:13` | `15/12/2026 23:06` | fix(api): corregir cierre de caso social y contrato HU-72 |
| `BUG-H72-API-03` | Bloqueo JWT/RBAC en salas WebSocket centro_mando y asistente_social y emisión resiliente con try/catch | Seguridad / Tiempo Real | Integración (E2E) | Crítica | Servidor Socket.io activo; clientes anónimo (sin JWT) y `PATRULLA` ejecutando `join` a `centro_mando` y `asistente_social` | Sockets sin JWT y `PATRULLA`: `["join","centro_mando"]` y `["join","asistente_social"]`; luego cierre `AS-QA-H72-01` | Rechazo `{ok:false}` para anónimo y rol sin permisos (`0` eventos recibidos) y emisión protegida con `try/catch` post-commit | Anónimo y `PATRULLA` recibieron `{ok:false,...}` y `0` eventos; `ENCARGADO` y `ASISTENTE_SOCIAL` autenticados recibieron `asistencia_social:actualizada` | `CORREGIDO` | `13/12/2026 21:13` | `15/12/2026 23:06` | fix(api): corregir cierre de caso social y contrato HU-72 |
| `BUG-H72-API-04` | Cumplimiento de Regla de Negocio §3.5: eliminación total de referencias a DIDECO y albergues en HU-72 y OpenAPI | Regla de Negocio §3.5 | Contrato / Código | Alta | Código fuente, documentación API, seed `h72` y endpoint vivo `GET /openapi.json` | `rg -in "dideco\|albergue" src/ docs/api/ docs/database/ scripts/seed/h72.ts` y `GET /openapi.json` | Cero referencias operativas a DIDECO o albergues en esquemas Zod/OpenAPI, `seed:h72`, pruebas HU-72 y `docs/api/eventos-atp.md` | Cero coincidencias en alcance HU-72 y validación en vivo sobre `GET /openapi.json` con `!/dideco\|albergue/i === true` | `CORREGIDO` | `13/12/2026 21:09` | `15/12/2026 23:06` | fix(api): corregir cierre de caso social y contrato HU-72 |
| `BUG-H72-API-05` | Alineación de Auth BearerAuth en 401/OpenAPI, requestBody.required: true, docs de salas y dispatch sin ambigüedad | Contrato / OpenAPI | Integración | Media | Servidor activo en puerto 3099 y especificación `GET /openapi.json` | `PATCH` solo con `X-User-Id`; `PATCH` con `{"observacionesCierre":"dictamen sin estado"}`, `{}` y cuerpo mixto; inspección `/openapi.json` | `401` exigiendo solo `Bearer <token>`, OpenAPI sin `x-user-id` y con `required: true`, y `400` específico de `solicitud` sin exigir `asistenteSocialId` | `401` pide solo `Authorization: Bearer <token>`; OpenAPI sin `x-user-id` y `required: true`; `400` claro con `campo: "solicitud"` en ambos casos | `CORREGIDO` | `13/12/2026 21:12` | `15/12/2026 23:06` | fix(api): corregir cierre de caso social y contrato HU-72 |
| `BUG-H72-API-06` | Resiliencia de seed:h72 ante índice único 084, 0 warnings ESLint y documentación de migración 100 en README DDL | Infraestructura / Calidad | Sistema | Media | Incidente `INC-EST-0004` (`EN_ATENCION`) bloqueado por evento social activo previo `AS-PREV-9999` en PostgreSQL | `npm run seed:h72` con `AS-PREV-9999` activo; `npm run lint`; verificación en `docs/database/README.md` | `seed:h72` selecciona incidente elegible sin evento activo previo (`0` error `23505`), `npm run lint` con `0` warnings y migración `100` documentada | `seed:h72` esquivó `INC-EST-0004` y vinculó a `INC-QA-H25-03`; `lint` reportó `0` errores / `0` warnings; `docs/database/README.md` documenta `100_cierre_caso_social.ts` | `CORREGIDO` | `13/12/2026 21:09` | `15/12/2026 23:05` | fix(api): corregir cierre de caso social y contrato HU-72 |
| `CP-H72-API-01` | Cierre exitoso de caso en EN_EVALUACION_FIBE vinculado a incidente con dictamen final (CA-3) | Funcional (Happy Path) | Integración (E2E) | Crítica | Caso `AS-QA-H72-01` (`a7200000-...-0011`) en `EN_EVALUACION_FIBE` tras `npm run seed:h72`; JWT de `asistente.social.h72@valdivia.cl` | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000011`; Body `{"estado":"FINALIZADO","observacionesCierre":"Evaluación FIBE completada en terreno y expediente consolidado en archivo DGRD."}` | `HTTP 200 OK`, `estado = "FINALIZADO"`, `fechaCierre` no nula, `observacionesCierre`, `actualizadoEn` y `actualizado_por_id` persistidos en PostgreSQL | `HTTP 200 OK` con `estado: "FINALIZADO"`, `fechaCierre: "2026-12-16T02:06:53.743Z"`, dictamen y `actualizado_por_id` persistidos en BD | `APROBADO` | `13/12/2026 21:14` | `15/12/2026 23:06` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-02` | Cierre exitoso omitiendo observacionesCierre o enviando null explícito (CA-2) | Funcional | Integración (E2E) | Alta | Casos en `EN_EVALUACION_FIBE` tras flujo H31 -> H71 en `sgrai_qa_h72` | `PATCH` con `{"estado":"FINALIZADO"}` y con `{"estado":"FINALIZADO","observacionesCierre":null}` | `HTTP 200 OK`, `estado = "FINALIZADO"`, `fechaCierre` poblada y `observacionesCierre = null` | Ambos casos respondieron `HTTP 200 OK` con `estado: "FINALIZADO"`, `fechaCierre` poblada y `observacionesCierre: null` | `APROBADO` | `13/12/2026 21:14` | `15/12/2026 23:07` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-03` | Normalización de dictamen compuesto solo por espacios y aceptación de cota máxima de 2000 caracteres | Caso de Borde / Validación | Integración (E2E) | Media | Casos `AS-QA-H72-02` en `EN_EVALUACION_FIBE` con tokens `ENCARGADO` y `ADMIN` | `PATCH` con `observacionesCierre: "   "` y con string de `2000` caracteres (`"x".repeat(2000)`) tras reset | `HTTP 200 OK` en ambos: espacios normalizados a `observacionesCierre: null` y string de `2000` caracteres persistido íntegro | `HTTP 200 OK` con `observacionesCierre: null` para `"   "` y `HTTP 200 OK` con longitud `2000` verificada en la respuesta | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:07` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-04` | Rechazar cierre de caso en estado PENDIENTE con HTTP 409 ESTADO_NO_FINALIZABLE (CA-1) | Regla de Negocio | Integración (API) | Crítica | Caso `AS-QA-H72-03` (`a7200000-...-0013`) en estado `PENDIENTE` | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000013`; Body `{"estado":"FINALIZADO"}` | `HTTP 409 Conflict` con `codigo = "ESTADO_NO_FINALIZABLE"` y `detalles.estadoActual = "PENDIENTE"` | `HTTP 409` con `codigo: "ESTADO_NO_FINALIZABLE"` y `detalles: {"estadoActual":"PENDIENTE"}` | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:06` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-05` | Rechazar cierre de caso en estado ASIGNADO con HTTP 409 ESTADO_NO_FINALIZABLE (CA-1) | Regla de Negocio | Integración (API) | Crítica | Caso `AS-QA-H72-04` (`a7200000-...-0014`) en estado `ASIGNADO` | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000014`; Body `{"estado":"FINALIZADO"}` | `HTTP 409 Conflict` con `codigo = "ESTADO_NO_FINALIZABLE"` y `detalles.estadoActual = "ASIGNADO"` | `HTTP 409` con `codigo: "ESTADO_NO_FINALIZABLE"` y `detalles: {"estadoActual":"ASIGNADO"}` | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:06` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-06` | Rechazar cierre reiterado sobre caso ya FINALIZADO preservando fecha_cierre original (CA-4) | Regla de Negocio / Idempotencia | Integración (E2E) | Alta | Caso `AS-QA-H72-05` (`a7200000-...-0015`) en estado `FINALIZADO` con `fecha_cierre` previa | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000015`; Body `{"estado":"FINALIZADO","observacionesCierre":"Intento sobreescribir"}` | `HTTP 409 Conflict` (`ESTADO_NO_FINALIZABLE`, `estadoActual = "FINALIZADO"`) y conservación intacta de `fechaCierre` original | `HTTP 409` (`ESTADO_NO_FINALIZABLE`); verificación antes y después confirmó `fechaCierre` idéntica (`2026-12-14T02:07:23.080Z`) | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:07` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-07` | Rechazar cierre de caso en estado DESCARTADO con HTTP 409 ESTADO_NO_FINALIZABLE | Regla de Negocio | Integración (API) | Alta | Caso `AS-QA-H72-06` (`a7200000-...-0016`) en estado `DESCARTADO` | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000016`; Body `{"estado":"FINALIZADO"}` | `HTTP 409 Conflict` con `codigo = "ESTADO_NO_FINALIZABLE"` y `detalles.estadoActual = "DESCARTADO"` | `HTTP 409` con `codigo: "ESTADO_NO_FINALIZABLE"` y `detalles: {"estadoActual":"DESCARTADO"}` | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:06` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-08` | Rechazar con HTTP 404 Not Found un UUID válido sin registro en evento_asistencia_social | Integridad Referencial | Integración (API) | Alta | UUID válido `99999999-9999-4999-8999-999999999999` inexistente en base de datos | `PATCH /api/eventos-atp/asistencia-social/99999999-9999-4999-8999-999999999999`; Body `{"estado":"FINALIZADO"}` | `HTTP 404 Not Found` informando caso no encontrado | `HTTP 404` con `{"message":"Caso de asistencia social con ID '99999999-9999-4999-8999-999999999999' no encontrado."}` | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:06` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-09` | Rechazar con HTTP 404 Not Found un caso eliminado lógicamente (eliminado_en IS NOT NULL) | Integridad / Soft Delete | Integración (E2E) | Alta | Registro `a7200000-...-0012` marcado en PostgreSQL con `eliminado_en = NOW()` | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000012`; Body `{"estado":"FINALIZADO"}` | `HTTP 404 Not Found` impidiendo cerrar registros con baja lógica | `HTTP 404 Not Found` devolviendo caso de asistencia social no encontrado | `APROBADO` | `13/12/2026 21:14` | `15/12/2026 23:07` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-10` | Rechazar parámetro de ruta id con formato no UUID (HTTP 400) | Validación | Integración (API) | Media | Usuario autenticado con permiso `asistencia_social:fibe:gestionar` | `PATCH /api/eventos-atp/asistencia-social/abc`; Body `{"estado":"FINALIZADO"}` | `HTTP 400 Bad Request` detallando error en campo `id` | `HTTP 400` con `errors: [{"campo":"id","mensaje":"El identificador del evento de asistencia social debe ser un UUID válido"}]` | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:06` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-11` | Rechazar cuerpo JSON sintácticamente malformado (HTTP 400) | Validación / Robustez | Integración (API) | Media | Usuario autenticado con permiso `asistencia_social:fibe:gestionar` | `PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000011`; Body crudo `"{malformado"` | `HTTP 400 Bad Request` informando JSON inválido | `HTTP 400` con `{"message":"El cuerpo de la solicitud no es un JSON válido."}` | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:06` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-12` | Rechazar estado distinto de FINALIZADO, dictamen superior a 2000 caracteres o tipo no string (HTTP 400) | Validación Zod | Integración (API) | Alta | Usuario autenticado con permiso `asistencia_social:fibe:gestionar` | `PATCH` con `{"estado":"DESCARTADO"}`, con `observacionesCierre` de `2001` caracteres y con `observacionesCierre: 123` | `HTTP 400 Bad Request` en los 3 escenarios sin modificar la base de datos | Los 3 payloads respondieron `HTTP 400 Bad Request` reportando los errores exactos en `errors` | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:06` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-13` | Rechazar solicitudes sin cabecera Authorization o con token JWT inválido (HTTP 401) | Seguridad (Auth) | Integración (API) | Crítica | Endpoint activo en puerto 3099 | `PATCH .../a7200000-...-0011` sin headers, solo `X-User-Id`, y con `Authorization: Bearer token.invalido.firma` | `HTTP 401 Unauthorized` solicitando `Authorization: Bearer <token>` en los 3 escenarios | Los 3 escenarios retornaron `HTTP 401` con `Se requiere cabecera de autenticación Authorization: Bearer <token>.` / `Token de sesión inválido o expirado.` | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:06` | fix(api): corregir cierre de caso social y contrato HU-72 |
| `CP-H72-API-14` | Denegar cierre con HTTP 403 a roles sin permiso asistencia_social:fibe:gestionar | Seguridad (RBAC) | Integración (API) | Crítica | Usuarios activos `CALL_CENTER`, `SUPERVISOR` y `PATRULLA_VERIFICADORA` autenticados | `PATCH .../a7200000-...-0011` con tokens de `patricia.valenzuela@valdivia.cl`, `supervisor@valdivia.cl` y `pedro.patrulla@valdivia.cl` | `HTTP 403 Forbidden` detallando el permiso requerido `asistencia_social:fibe:gestionar` | Los 3 roles recibieron `HTTP 403` con `{"message":"No cuenta con el permiso requerido: asistencia_social:fibe:gestionar"}` | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:06` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-15` | Autorizar cierre con HTTP 200 a perfiles con permiso asistencia_social:fibe:gestionar (titular, Encargado, Admin) | Seguridad (RBAC) | Integración (E2E) | Crítica | Casos en `EN_EVALUACION_FIBE` (`AS-QA-H72-01` y `AS-QA-H72-02`) con tokens de titular `ASISTENTE_SOCIAL`, `ENCARGADO` y `ADMIN` | `PATCH` ejecutado con JWT de `asistente.social.h72@valdivia.cl`, `encargado@valdivia.cl` y `admin@valdivia.cl` | `HTTP 200 OK`, transición a `FINALIZADO` y `403` para otro asistente social ajeno al caso | Titular, `ENCARGADO` y `ADMIN` retornaron `HTTP 200 OK` persistiendo `FINALIZADO` y `actualizado_por_id` del actor | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:07` | fix(api): corregir cierre de caso social y contrato HU-72 |
| `CP-H72-API-16` | Serialización transaccional FOR UPDATE ante dos cierres simultáneos del mismo caso (Concurrencia) | Concurrencia / ACID | Integración (E2E) | Crítica | Caso `AS-QA-H72-01` en `EN_EVALUACION_FIBE` tras reset `seed:h72` | `Promise.all` de 2 `PATCH .../a7200000-...-0011` simultáneos con dictámenes distintos (`A` y `B`) | Exactamente un `HTTP 200 OK` y un `HTTP 409 Conflict` (`ESTADO_NO_FINALIZABLE`), una sola `fecha_cierre` | Solicitud 1 retornó `HTTP 200 OK` (`2026-12-16T02:07:24.017Z`) y la concurrente `HTTP 409 Conflict` (`estadoActual: "FINALIZADO"`) | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:07` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-17` | Emisión WebSocket en vivo de asistencia_social:actualizada al Centro de Mando y Asistente Social tras cierre (CA-5) | Tiempo Real / Socket.io | Integración (E2E) | Alta | Clientes Socket.io autenticados (`ENCARGADO` y `ASISTENTE_SOCIAL`) suscritos a `encargado`, `centro_mando` y `asistente_social` | `PATCH .../a7200000-...-0011` con `{"estado":"FINALIZADO","observacionesCierre":"Evaluación FIBE completada en terreno..."}` | Recepción en vivo de `asistencia_social:actualizada` exclusivamente en clientes autorizados con DTO `FINALIZADO` | `ENCARGADO` y `ASISTENTE_SOCIAL` recibieron el evento con DTO `FINALIZADO`; anónimo y `PATRULLA` fueron rechazados con `{ok:false}` | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:06` | fix(api): corregir cierre de caso social y contrato HU-72 |
| `CP-H72-API-18` | Independencia funcional: el cierre del caso social no altera el incidente operativo ni sus misiones vinculadas | Regresión / Dominio | Integración (E2E) | Crítica | Caso `AS-QA-H72-01` finalizado estando vinculado a incidente `INC-EST-0004` (`EN_ATENCION`) y misión `MIS-EST-0002` (`EN_CURSO`) | `GET /api/incidentes/a1e10000-0000-4000-8000-000000000004` y consulta SQL sobre `incidente` y `mision` | `incidente.estado = 'EN_ATENCION'`, `mision.estado = 'EN_CURSO'`, `mision.fecha_cierre IS NULL` e incidente expone resumen `FINALIZADO` | `INC-EST-0004` conservó `EN_ATENCION`, `MIS-EST-0002` conservó `EN_CURSO` (`fecha_cierre` nula) y detalle expuso `eventoAsistenciaSocial.estado: "FINALIZADO"` | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:06` | feat(asistencia-social): implementar cierre formal de casos sociales (HU-72) |
| `CP-H72-API-19` | Migración 100_cierre_caso_social.ts: aplicación limpia sobre develop (001-100) y reversibilidad down/up | Base de Datos / DDL | Sistema | Alta | BD limpia `sgrai_qa_h72` con extensión PostGIS | `npm run db:migrate` en BD limpia, verificación de permisos (`ADMIN`, `ENCARGADO`, `ASISTENTE_SOCIAL`) y ciclo `down(db)` -> `up(db)` | `72` migraciones limpias (`001`–`100`), permiso `asistencia_social:fibe:gestionar` asignado a 3 roles y reversión `down`/`up` sin errores | `72` migraciones aplicadas; `3` roles verificados; `down` (`false false`) y `up` (`true true`) ejecutados limpiamente | `APROBADO` | `13/12/2026 21:14` | `15/12/2026 23:05` | chore(merge): integrar develop en feature/H72-cierre-caso-social |
| `CP-H72-API-20` | Regresión de listado FINALIZADO, ruta polimórfica H31 (PENDIENTE -> ASIGNADO) y bloqueo de reasignación en archivo | Regresión / Archivo | Integración (E2E) | Alta | `AS-QA-H72-01` cerrado, `AS-QA-H72-03` en `PENDIENTE` y `AS-QA-H72-05` en `FINALIZADO` | `GET /api/eventos-atp/asistencia-social?estado=FINALIZADO`; `PATCH .../0013` con `asistenteSocialId`; `PATCH .../0015` con `asistenteSocialId` | Listado expone `FINALIZADO` con `fechaCierre` y dictamen; H31 asigna `0013` con `asignadoPor`/`asignadoEn`; `0015` rechaza reasignación (`409`) | Listado expuso los casos finalizados con dictamen; H31 asignó `0013` (`200`) poblando `asignadoPor`/`asignadoEn`; `0015` respondió `HTTP 409` | `APROBADO` | `13/12/2026 21:14` | `15/12/2026 23:07` | fix(api): corregir cierre de caso social y contrato HU-72 |
| `CP-H72-API-21` | Ejecución de suites Vitest focalizadas y globales, typecheck, ESLint (0 warnings) y build Next.js | Automatización / Build | Unitaria / Sistema | Alta | Entorno Node/Vitest/Next.js configurado sobre `feature/H72-cierre-caso-social` | Suites Vitest focalizadas H72+Socket, `npm test -- --run`, `npm run typecheck`, `npm run lint` y `npm run build` | `100%` tests pasando, `typecheck` exit `0`, `0` warnings ESLint y build productivo exitoso | `7/7` archivos H72+contrato (`56/56`), `6/6` Socket (`28/28`), `194/194` globales (`1762/1762`), `typecheck` exit `0`, `lint` 0 warnings y `next build` (`34/34` páginas) | `APROBADO` | `13/12/2026 21:10` | `15/12/2026 23:04` | fix(api): corregir cierre de caso social y contrato HU-72 |
| `CP-H72-API-22` | Ejecución idempotente de npm run seed:h72 restaurando estado inicial sin duplicados | Infraestructura / Seed | Sistema | Media | Base de datos migrada y sembrada con `npm run db:seed` | Ejecutar `npm run seed:h72` dos veces consecutivas y consultar `evento_asistencia_social` | `6` casos `AS-QA-H72-01..06` sembrados sin duplicados restaurando `EN_EVALUACION_FIBE` | Ambas ejecuciones finalizaron con `6` registros exactos y restauración de `AS-QA-H72-01..02` a `EN_EVALUACION_FIBE` | `APROBADO` | `13/12/2026 21:13` | `15/12/2026 23:05` | chore(seed): agregar fixture de casos sociales para H72 |
| `CP-H72-API-23` | Flujo integrado E2E H28 / H31 -> H71 (FIBE) -> H72 (Cierre) -> liberación y reasignación H31 | Integración / E2E | Sistema | Crítica | Asistente `asistente.social@valdivia.cl` en estado `disponible`; caso `AS-QA-H72-03` en `PENDIENTE` | `PATCH` H31 (`asistenteSocialId`) -> `PATCH .../fibe` H71 (`folioFibe: "FIBE-QA-H72-001"`) -> `PATCH` H72 (`FINALIZADO`) -> nuevo `PATCH` H31 | Transiciones `PENDIENTE -> ASIGNADO ('en_mision') -> EN_EVALUACION_FIBE -> FINALIZADO ('disponible')`, folio FIBE conservado y profesional reasignable | H31 `200` (`ASIGNADO`), H71 `200` (`EN_EVALUACION_FIBE`, `folioFibe` guardado), H72 `200` (`FINALIZADO`, `estado_operativo = 'disponible'`), nueva H31 `200` | `APROBADO` | `15/12/2026 23:07` | `15/12/2026 23:07` | fix(api): corregir cierre de caso social y contrato HU-72 |
| `CP-H72-API-24` | Bloqueo de vinculación (POST) y desvinculación (DELETE) con Evento ATP sobre expedientes archivados (FINALIZADO/DESCARTADO) | Regresión / Archivo | Integración (E2E) | Alta | Casos `AS-QA-H72-05` (`FINALIZADO`) y `AS-QA-H72-06` (`DESCARTADO`) y Evento ATP activo `7a620000-...-0001` | `POST` y `DELETE /api/eventos-atp/7a620000-0000-4000-8000-000000000001/vinculos` con `eventoAsistenciaSocialIds` | `HTTP 409 Conflict` (`CASO_SOCIAL_ARCHIVADO`) impidiendo alterar vínculos ATP de casos sociales archivados | `POST` sobre `0015` (`FINALIZADO`) y `0016` (`DESCARTADO`) y `DELETE` sobre `0015` vinculado respondieron `HTTP 409 Conflict` | `APROBADO` | `15/12/2026 23:07` | `15/12/2026 23:07` | fix(api): corregir cierre de caso social y contrato HU-72 |

---

## 4. Bloque TSV para Importación a Planilla de Control (Google Sheets)

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H72-API-01	Convergencia Git con origin/develop, migración 100, liberación estado_operativo = 'disponible' y auditoría actualizado_por_id	Integración / SCM / BD	Sistema	Crítica	Rama feature/H72-cierre-caso-social sincronizada con origin/develop; migraciones 047, 087, 088 y 100 aplicadas	git rev-list --left-right --count origin/develop...HEAD, git merge-tree --write-tree origin/develop HEAD y cierre multi-caso y final con validación SQL	0 commits detrás de origin/develop, 0 conflictos, actualizado_por_id persistido y liberación atómica de estado_operativo a disponible solo al cerrar el último caso activo	0 detrás (0 6), 0 conflictos (merge-tree exit 0); en_mision conservado con 0014 activo y liberado a disponible tras cerrar 0014; actualizado_por_id persistido	CORREGIDO	13/12/2026 21:08	15/12/2026 23:07	fix(api): corregir cierre de caso social y contrato HU-72
BUG-H72-API-02	Prevención de escalamiento horizontal (IDOR) entre Asistentes Sociales al finalizar expedientes ajenos	Seguridad (Autorización)	Integración (E2E)	Crítica	Caso AS-QA-H72-02 en EN_EVALUACION_FIBE asignado a Andrea H72 (a7200000-...-0001); usuario asistente.social@valdivia.cl (ASISTENTE_SOCIAL)	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000012; Header Authorization: Bearer <TOKEN_OTRO_ASISTENTE>; Body {"estado":"FINALIZADO","observacionesCierre":"Cerrado por tercero no asignado"}	HTTP 403 Forbidden impidiendo cerrar expedientes no asignados al asistente social solicitante	HTTP 403 Forbidden con {"message":"No está autorizado para finalizar un caso asignado a otro profesional."}	CORREGIDO	13/12/2026 21:13	15/12/2026 23:06	fix(api): corregir cierre de caso social y contrato HU-72
BUG-H72-API-03	Bloqueo JWT/RBAC en salas WebSocket centro_mando y asistente_social y emisión resiliente con try/catch	Seguridad / Tiempo Real	Integración (E2E)	Crítica	Servidor Socket.io activo; clientes anónimo (sin JWT) y PATRULLA ejecutando join a centro_mando y asistente_social	Sockets sin JWT y PATRULLA: ["join","centro_mando"] y ["join","asistente_social"]; luego cierre AS-QA-H72-01	Rechazo {ok:false} para anónimo y rol sin permisos (0 eventos recibidos) y emisión protegida con try/catch post-commit	Anónimo y PATRULLA recibieron {ok:false,...} y 0 eventos; ENCARGADO y ASISTENTE_SOCIAL autenticados recibieron asistencia_social:actualizada	CORREGIDO	13/12/2026 21:13	15/12/2026 23:06	fix(api): corregir cierre de caso social y contrato HU-72
BUG-H72-API-04	Cumplimiento de Regla de Negocio §3.5: eliminación total de referencias a DIDECO y albergues en HU-72 y OpenAPI	Regla de Negocio §3.5	Contrato / Código	Alta	Código fuente, documentación API, seed h72 y endpoint vivo GET /openapi.json	rg -in "dideco|albergue" src/ docs/api/ docs/database/ scripts/seed/h72.ts y GET /openapi.json	Cero referencias operativas a DIDECO o albergues en esquemas Zod/OpenAPI, seed:h72, pruebas HU-72 y docs/api/eventos-atp.md	Cero coincidencias en alcance HU-72 y validación en vivo sobre GET /openapi.json con !/dideco|albergue/i === true	CORREGIDO	13/12/2026 21:09	15/12/2026 23:06	fix(api): corregir cierre de caso social y contrato HU-72
BUG-H72-API-05	Alineación de Auth BearerAuth en 401/OpenAPI, requestBody.required: true, docs de salas y dispatch sin ambigüedad	Contrato / OpenAPI	Integración	Media	Servidor activo en puerto 3099 y especificación GET /openapi.json	PATCH solo con X-User-Id; PATCH con {"observacionesCierre":"dictamen sin estado"}, {} y cuerpo mixto; inspección /openapi.json	401 exigiendo solo Bearer <token>, OpenAPI sin x-user-id y con required: true, y 400 específico de solicitud sin exigir asistenteSocialId	401 pide solo Authorization: Bearer <token>; OpenAPI sin x-user-id y required: true; 400 claro con campo: "solicitud" en ambos casos	CORREGIDO	13/12/2026 21:12	15/12/2026 23:06	fix(api): corregir cierre de caso social y contrato HU-72
BUG-H72-API-06	Resiliencia de seed:h72 ante índice único 084, 0 warnings ESLint y documentación de migración 100 en README DDL	Infraestructura / Calidad	Sistema	Media	Incidente INC-EST-0004 (EN_ATENCION) bloqueado por evento social activo previo AS-PREV-9999 en PostgreSQL	npm run seed:h72 con AS-PREV-9999 activo; npm run lint; verificación en docs/database/README.md	seed:h72 selecciona incidente elegible sin evento activo previo (0 error 23505), npm run lint con 0 warnings y migración 100 documentada	seed:h72 esquivó INC-EST-0004 y vinculó a INC-QA-H25-03; lint reportó 0 errores / 0 warnings; docs/database/README.md documenta 100_cierre_caso_social.ts	CORREGIDO	13/12/2026 21:09	15/12/2026 23:05	fix(api): corregir cierre de caso social y contrato HU-72
CP-H72-API-01	Cierre exitoso de caso en EN_EVALUACION_FIBE vinculado a incidente con dictamen final (CA-3)	Funcional (Happy Path)	Integración (E2E)	Crítica	Caso AS-QA-H72-01 (a7200000-...-0011) en EN_EVALUACION_FIBE tras npm run seed:h72; JWT de asistente.social.h72@valdivia.cl	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000011; Body {"estado":"FINALIZADO","observacionesCierre":"Evaluación FIBE completada en terreno y expediente consolidado en archivo DGRD."}	HTTP 200 OK, estado = "FINALIZADO", fechaCierre no nula, observacionesCierre, actualizadoEn y actualizado_por_id persistidos en PostgreSQL	HTTP 200 OK con estado: "FINALIZADO", fechaCierre: "2026-12-16T02:06:53.743Z", dictamen y actualizado_por_id persistidos en BD	APROBADO	13/12/2026 21:14	15/12/2026 23:06	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-02	Cierre exitoso omitiendo observacionesCierre o enviando null explícito (CA-2)	Funcional	Integración (E2E)	Alta	Casos en EN_EVALUACION_FIBE tras flujo H31 -> H71 en sgrai_qa_h72	PATCH con {"estado":"FINALIZADO"} y con {"estado":"FINALIZADO","observacionesCierre":null}	HTTP 200 OK, estado = "FINALIZADO", fechaCierre poblada y observacionesCierre = null	Ambos casos respondieron HTTP 200 OK con estado: "FINALIZADO", fechaCierre poblada y observacionesCierre: null	APROBADO	13/12/2026 21:14	15/12/2026 23:07	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-03	Normalización de dictamen compuesto solo por espacios y aceptación de cota máxima de 2000 caracteres	Caso de Borde / Validación	Integración (E2E)	Media	Casos AS-QA-H72-02 en EN_EVALUACION_FIBE con tokens ENCARGADO y ADMIN	PATCH con observacionesCierre: "   " y con string de 2000 caracteres ("x".repeat(2000)) tras reset	HTTP 200 OK en ambos: espacios normalizados a observacionesCierre: null y string de 2000 caracteres persistido íntegro	HTTP 200 OK con observacionesCierre: null para "   " y HTTP 200 OK con longitud 2000 verificada en la respuesta	APROBADO	13/12/2026 21:13	15/12/2026 23:07	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-04	Rechazar cierre de caso en estado PENDIENTE con HTTP 409 ESTADO_NO_FINALIZABLE (CA-1)	Regla de Negocio	Integración (API)	Crítica	Caso AS-QA-H72-03 (a7200000-...-0013) en estado PENDIENTE	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000013; Body {"estado":"FINALIZADO"}	HTTP 409 Conflict con codigo = "ESTADO_NO_FINALIZABLE" y detalles.estadoActual = "PENDIENTE"	HTTP 409 con codigo: "ESTADO_NO_FINALIZABLE" y detalles: {"estadoActual":"PENDIENTE"}	APROBADO	13/12/2026 21:13	15/12/2026 23:06	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-05	Rechazar cierre de caso en estado ASIGNADO con HTTP 409 ESTADO_NO_FINALIZABLE (CA-1)	Regla de Negocio	Integración (API)	Crítica	Caso AS-QA-H72-04 (a7200000-...-0014) en estado ASIGNADO	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000014; Body {"estado":"FINALIZADO"}	HTTP 409 Conflict con codigo = "ESTADO_NO_FINALIZABLE" y detalles.estadoActual = "ASIGNADO"	HTTP 409 con codigo: "ESTADO_NO_FINALIZABLE" y detalles: {"estadoActual":"ASIGNADO"}	APROBADO	13/12/2026 21:13	15/12/2026 23:06	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-06	Rechazar cierre reiterado sobre caso ya FINALIZADO preservando fecha_cierre original (CA-4)	Regla de Negocio / Idempotencia	Integración (E2E)	Alta	Caso AS-QA-H72-05 (a7200000-...-0015) en estado FINALIZADO con fecha_cierre previa	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000015; Body {"estado":"FINALIZADO","observacionesCierre":"Intento sobreescribir"}	HTTP 409 Conflict (ESTADO_NO_FINALIZABLE, estadoActual = "FINALIZADO") y conservación intacta de fechaCierre original	HTTP 409 (ESTADO_NO_FINALIZABLE); verificación antes y después confirmó fechaCierre idéntica (2026-12-14T02:07:23.080Z)	APROBADO	13/12/2026 21:13	15/12/2026 23:07	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-07	Rechazar cierre de caso en estado DESCARTADO con HTTP 409 ESTADO_NO_FINALIZABLE	Regla de Negocio	Integración (API)	Alta	Caso AS-QA-H72-06 (a7200000-...-0016) en estado DESCARTADO	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000016; Body {"estado":"FINALIZADO"}	HTTP 409 Conflict con codigo = "ESTADO_NO_FINALIZABLE" y detalles.estadoActual = "DESCARTADO"	HTTP 409 con codigo: "ESTADO_NO_FINALIZABLE" y detalles: {"estadoActual":"DESCARTADO"}	APROBADO	13/12/2026 21:13	15/12/2026 23:06	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-08	Rechazar con HTTP 404 Not Found un UUID válido sin registro en evento_asistencia_social	Integridad Referencial	Integración (API)	Alta	UUID válido 99999999-9999-4999-8999-999999999999 inexistente en base de datos	PATCH /api/eventos-atp/asistencia-social/99999999-9999-4999-8999-999999999999; Body {"estado":"FINALIZADO"}	HTTP 404 Not Found informando caso no encontrado	HTTP 404 con {"message":"Caso de asistencia social con ID '99999999-9999-4999-8999-999999999999' no encontrado."}	APROBADO	13/12/2026 21:13	15/12/2026 23:06	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-09	Rechazar con HTTP 404 Not Found un caso eliminado lógicamente (eliminado_en IS NOT NULL)	Integridad / Soft Delete	Integración (E2E)	Alta	Registro a7200000-...-0012 marcado en PostgreSQL con eliminado_en = NOW()	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000012; Body {"estado":"FINALIZADO"}	HTTP 404 Not Found impidiendo cerrar registros con baja lógica	HTTP 404 Not Found devolviendo caso de asistencia social no encontrado	APROBADO	13/12/2026 21:14	15/12/2026 23:07	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-10	Rechazar parámetro de ruta id con formato no UUID (HTTP 400)	Validación	Integración (API)	Media	Usuario autenticado con permiso asistencia_social:fibe:gestionar	PATCH /api/eventos-atp/asistencia-social/abc; Body {"estado":"FINALIZADO"}	HTTP 400 Bad Request detallando error en campo id	HTTP 400 con errors: [{"campo":"id","mensaje":"El identificador del evento de asistencia social debe ser un UUID válido"}]	APROBADO	13/12/2026 21:13	15/12/2026 23:06	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-11	Rechazar cuerpo JSON sintácticamente malformado (HTTP 400)	Validación / Robustez	Integración (API)	Media	Usuario autenticado con permiso asistencia_social:fibe:gestionar	PATCH /api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000011; Body crudo "{malformado"	HTTP 400 Bad Request informando JSON inválido	HTTP 400 con {"message":"El cuerpo de la solicitud no es un JSON válido."}	APROBADO	13/12/2026 21:13	15/12/2026 23:06	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-12	Rechazar estado distinto de FINALIZADO, dictamen superior a 2000 caracteres o tipo no string (HTTP 400)	Validación Zod	Integración (API)	Alta	Usuario autenticado con permiso asistencia_social:fibe:gestionar	PATCH con {"estado":"DESCARTADO"}, con observacionesCierre de 2001 caracteres y con observacionesCierre: 123	HTTP 400 Bad Request en los 3 escenarios sin modificar la base de datos	Los 3 payloads respondieron HTTP 400 Bad Request reportando los errores exactos en errors	APROBADO	13/12/2026 21:13	15/12/2026 23:06	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-13	Rechazar solicitudes sin cabecera Authorization o con token JWT inválido (HTTP 401)	Seguridad (Auth)	Integración (API)	Crítica	Endpoint activo en puerto 3099	PATCH .../a7200000-...-0011 sin headers, solo X-User-Id, y con Authorization: Bearer token.invalido.firma	HTTP 401 Unauthorized solicitando Authorization: Bearer <token> en los 3 escenarios	Los 3 escenarios retornaron HTTP 401 con Se requiere cabecera de autenticación Authorization: Bearer <token>. / Token de sesión inválido o expirado.	APROBADO	13/12/2026 21:13	15/12/2026 23:06	fix(api): corregir cierre de caso social y contrato HU-72
CP-H72-API-14	Denegar cierre con HTTP 403 a roles sin permiso asistencia_social:fibe:gestionar	Seguridad (RBAC)	Integración (API)	Crítica	Usuarios activos CALL_CENTER, SUPERVISOR y PATRULLA_VERIFICADORA autenticados	PATCH .../a7200000-...-0011 con tokens de patricia.valenzuela@valdivia.cl, supervisor@valdivia.cl y pedro.patrulla@valdivia.cl	HTTP 403 Forbidden detallando el permiso requerido asistencia_social:fibe:gestionar	Los 3 roles recibieron HTTP 403 con {"message":"No cuenta con el permiso requerido: asistencia_social:fibe:gestionar"}	APROBADO	13/12/2026 21:13	15/12/2026 23:06	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-15	Autorizar cierre con HTTP 200 a perfiles con permiso asistencia_social:fibe:gestionar (titular, Encargado, Admin)	Seguridad (RBAC)	Integración (E2E)	Crítica	Casos en EN_EVALUACION_FIBE (AS-QA-H72-01 y AS-QA-H72-02) con tokens de titular ASISTENTE_SOCIAL, ENCARGADO y ADMIN	PATCH ejecutado con JWT de asistente.social.h72@valdivia.cl, encargado@valdivia.cl y admin@valdivia.cl	HTTP 200 OK, transición a FINALIZADO y 403 para otro asistente social ajeno al caso	Titular, ENCARGADO y ADMIN retornaron HTTP 200 OK persistiendo FINALIZADO y actualizado_por_id del actor	APROBADO	13/12/2026 21:13	15/12/2026 23:07	fix(api): corregir cierre de caso social y contrato HU-72
CP-H72-API-16	Serialización transaccional FOR UPDATE ante dos cierres simultáneos del mismo caso (Concurrencia)	Concurrencia / ACID	Integración (E2E)	Crítica	Caso AS-QA-H72-01 en EN_EVALUACION_FIBE tras reset seed:h72	Promise.all de 2 PATCH .../a7200000-...-0011 simultáneos con dictámenes distintos (A y B)	Exactamente un HTTP 200 OK y un HTTP 409 Conflict (ESTADO_NO_FINALIZABLE), una sola fecha_cierre	Solicitud 1 retornó HTTP 200 OK (2026-12-16T02:07:24.017Z) y la concurrente HTTP 409 Conflict (estadoActual: "FINALIZADO")	APROBADO	13/12/2026 21:13	15/12/2026 23:07	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-17	Emisión WebSocket en vivo de asistencia_social:actualizada al Centro de Mando y Asistente Social tras cierre (CA-5)	Tiempo Real / Socket.io	Integración (E2E)	Alta	Clientes Socket.io autenticados (ENCARGADO y ASISTENTE_SOCIAL) suscritos a encargado, centro_mando y asistente_social	PATCH .../a7200000-...-0011 con {"estado":"FINALIZADO","observacionesCierre":"Evaluación FIBE completada en terreno..."}	Recepción en vivo de asistencia_social:actualizada exclusivamente en clientes autorizados con DTO FINALIZADO	ENCARGADO y ASISTENTE_SOCIAL recibieron el evento con DTO FINALIZADO; anónimo y PATRULLA fueron rechazados con {ok:false}	APROBADO	13/12/2026 21:13	15/12/2026 23:06	fix(api): corregir cierre de caso social y contrato HU-72
CP-H72-API-18	Independencia funcional: el cierre del caso social no altera el incidente operativo ni sus misiones vinculadas	Regresión / Dominio	Integración (E2E)	Crítica	Caso AS-QA-H72-01 finalizado estando vinculado a incidente INC-EST-0004 (EN_ATENCION) y misión MIS-EST-0002 (EN_CURSO)	GET /api/incidentes/a1e10000-0000-4000-8000-000000000004 y consulta SQL sobre incidente y mision	incidente.estado = 'EN_ATENCION', mision.estado = 'EN_CURSO', mision.fecha_cierre IS NULL e incidente expone resumen FINALIZADO	INC-EST-0004 conservó EN_ATENCION, MIS-EST-0002 conservó EN_CURSO (fecha_cierre nula) y detalle expuso eventoAsistenciaSocial.estado: "FINALIZADO"	APROBADO	13/12/2026 21:13	15/12/2026 23:06	feat(asistencia-social): implementar cierre formal de casos sociales (HU-72)
CP-H72-API-19	Migración 100_cierre_caso_social.ts: aplicación limpia sobre develop (001-100) y reversibilidad down/up	Base de Datos / DDL	Sistema	Alta	BD limpia sgrai_qa_h72 con extensión PostGIS	npm run db:migrate en BD limpia, verificación de permisos (ADMIN, ENCARGADO, ASISTENTE_SOCIAL) y ciclo down(db) -> up(db)	72 migraciones limpias (001–100), permiso asistencia_social:fibe:gestionar asignado a 3 roles y reversión down/up sin errores	72 migraciones aplicadas; 3 roles verificados; down (false false) y up (true true) ejecutados limpiamente	APROBADO	13/12/2026 21:14	15/12/2026 23:05	chore(merge): integrar develop en feature/H72-cierre-caso-social
CP-H72-API-20	Regresión de listado FINALIZADO, ruta polimórfica H31 (PENDIENTE -> ASIGNADO) y bloqueo de reasignación en archivo	Regresión / Archivo	Integración (E2E)	Alta	AS-QA-H72-01 cerrado, AS-QA-H72-03 en PENDIENTE y AS-QA-H72-05 en FINALIZADO	GET /api/eventos-atp/asistencia-social?estado=FINALIZADO; PATCH .../0013 con asistenteSocialId; PATCH .../0015 con asistenteSocialId	Listado expone FINALIZADO con fechaCierre y dictamen; H31 asigna 0013 con asignadoPor/asignadoEn; 0015 rechaza reasignación (409)	Listado expuso los casos finalizados con dictamen; H31 asignó 0013 (200) poblando asignadoPor/asignadoEn; 0015 respondió HTTP 409	APROBADO	13/12/2026 21:14	15/12/2026 23:07	fix(api): corregir cierre de caso social y contrato HU-72
CP-H72-API-21	Ejecución de suites Vitest focalizadas y globales, typecheck, ESLint (0 warnings) y build Next.js	Automatización / Build	Unitaria / Sistema	Alta	Entorno Node/Vitest/Next.js configurado sobre feature/H72-cierre-caso-social	Suites Vitest focalizadas H72+Socket, npm test -- --run, npm run typecheck, npm run lint y npm run build	100% tests pasando, typecheck exit 0, 0 warnings ESLint y build productivo exitoso	7/7 archivos H72+contrato (56/56), 6/6 Socket (28/28), 194/194 globales (1762/1762), typecheck exit 0, lint 0 warnings y next build (34/34 páginas)	APROBADO	13/12/2026 21:10	15/12/2026 23:04	fix(api): corregir cierre de caso social y contrato HU-72
CP-H72-API-22	Ejecución idempotente de npm run seed:h72 restaurando estado inicial sin duplicados	Infraestructura / Seed	Sistema	Media	Base de datos migrada y sembrada con npm run db:seed	Ejecutar npm run seed:h72 dos veces consecutivas y consultar evento_asistencia_social	6 casos AS-QA-H72-01..06 sembrados sin duplicados restaurando EN_EVALUACION_FIBE	Ambas ejecuciones finalizaron con 6 registros exactos y restauración de AS-QA-H72-01..02 a EN_EVALUACION_FIBE	APROBADO	13/12/2026 21:13	15/12/2026 23:05	chore(seed): agregar fixture de casos sociales para H72
CP-H72-API-23	Flujo integrado E2E H28 / H31 -> H71 (FIBE) -> H72 (Cierre) -> liberación y reasignación H31	Integración / E2E	Sistema	Crítica	Asistente asistente.social@valdivia.cl en estado disponible; caso AS-QA-H72-03 en PENDIENTE	PATCH H31 (asistenteSocialId) -> PATCH .../fibe H71 (folioFibe: "FIBE-QA-H72-001") -> PATCH H72 (FINALIZADO) -> nuevo PATCH H31	Transiciones PENDIENTE -> ASIGNADO ('en_mision') -> EN_EVALUACION_FIBE -> FINALIZADO ('disponible'), folio FIBE conservado y profesional reasignable	H31 200 (ASIGNADO), H71 200 (EN_EVALUACION_FIBE, folioFibe guardado), H72 200 (FINALIZADO, estado_operativo = 'disponible'), nueva H31 200	APROBADO	15/12/2026 23:07	15/12/2026 23:07	fix(api): corregir cierre de caso social y contrato HU-72
CP-H72-API-24	Bloqueo de vinculación (POST) y desvinculación (DELETE) con Evento ATP sobre expedientes archivados (FINALIZADO/DESCARTADO)	Regresión / Archivo	Integración (E2E)	Alta	Casos AS-QA-H72-05 (FINALIZADO) y AS-QA-H72-06 (DESCARTADO) y Evento ATP activo 7a620000-...-0001	POST y DELETE /api/eventos-atp/7a620000-0000-4000-8000-000000000001/vinculos con eventoAsistenciaSocialIds	HTTP 409 Conflict (CASO_SOCIAL_ARCHIVADO) impidiendo alterar vínculos ATP de casos sociales archivados	POST sobre 0015 (FINALIZADO) y 0016 (DESCARTADO) y DELETE sobre 0015 vinculado respondieron HTTP 409 Conflict	APROBADO	15/12/2026 23:07	15/12/2026 23:07	fix(api): corregir cierre de caso social y contrato HU-72
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables (Re-Test `15/12/2026`)

### 5.1 Verificación Git, Análisis Estático, Build y Suites Vitest

#### 1) Convergencia Git respecto a `origin/develop` (`BUG-H72-API-01`)

```bash
git fetch origin
git rev-list --left-right --count origin/develop...HEAD
git merge-tree --write-tree origin/develop HEAD
```

Salida real observada:

```text
0	6
Exit code: 0 (sin conflictos de fusión entre origin/develop y HEAD)
```

#### 2) Pruebas automatizadas Vitest (HU-72, OpenAPI, Vinculación, Socket.io y regresión global)

```bash
npx vitest run \
  src/modules/eventos-atp/__tests__/asistencia-social.finalizar.schema.test.ts \
  src/modules/eventos-atp/__tests__/asistencia-social.finalizar.service.test.ts \
  src/modules/eventos-atp/__tests__/asistencia-social.finalizar.repository.test.ts \
  'src/app/api/eventos-atp/asistencia-social/[id]/__tests__/route.test.ts' \
  src/lib/db/migrations/__tests__/100_cierre_caso_social.test.ts \
  src/modules/eventos-atp/__tests__/vinculacion.service.test.ts \
  src/app/openapi.json/__tests__/route.test.ts

npx vitest run src/lib/socket/
npm test -- --run
```

Salida real observada:

```text
Suite focalizada HU-72 + contrato OpenAPI + vinculación:
 ✓ src/lib/db/migrations/__tests__/100_cierre_caso_social.test.ts (4 tests) 6ms
 ✓ src/modules/eventos-atp/__tests__/vinculacion.service.test.ts (15 tests) 26ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social.finalizar.schema.test.ts (5 tests) 8ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social.finalizar.repository.test.ts (7 tests) 10ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social.finalizar.service.test.ts (6 tests) 9ms
 ✓ src/app/api/eventos-atp/asistencia-social/[id]/__tests__/route.test.ts (18 tests) 31ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 230ms
 Test Files  7 passed (7)
      Tests  56 passed (56)

Suite Socket.io (src/lib/socket/):
 Test Files  6 passed (6)
      Tests  28 passed (28)

Suite global (npm test -- --run):
 Test Files  194 passed (194)
      Tests  1762 passed (1762)
   Duration  14.09s
```

#### 3) Chequeo de tipos, ESLint, build de producción y regla §3.5 (`BUG-H72-API-04`, `BUG-H72-API-06`)

```bash
npm run typecheck
npm run lint
npm run build
rg -n -i -e "dideco" -e "albergue" src/ docs/api/ docs/database/ scripts/
```

Salida real observada:

```text
npm run typecheck -> ✓ Types generated successfully, tsc --noEmit exit code 0
npm run lint      -> 0 errors, 0 warnings
npm run build     -> ✓ Compiled successfully in 4.8s, ✓ Finished TypeScript in 17.5s, Generating static pages (34/34)

rg -n -i -e "dideco" -e "albergue" ...:
scripts/seed/h38.ts:384,418 (preexistente de HU-38)
src/app/openapi.json/__tests__/route.test.ts:500 (expect(JSON.stringify(spec)).not.toMatch(/dideco|albergue/i))
```

---

### 5.2 Reproducción en Vivo (`cURL`, Concurrencia, WebSocket y PostgreSQL)

#### 1) Migración limpia (`001`–`100`), reversibilidad `down/up`, seeds y resiliencia ante índice `084`

```bash
export DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h72"
export REDIS_URL="redis://localhost:6001"
export BASE_URL="http://localhost:3099"

npm run db:migrate && npm run db:seed && npm run seed:h72
```

Verificación SQL de migraciones, permisos, ciclo `down/up` de `100_cierre_caso_social.ts` y prueba de no-colisión con `AS-PREV-9999`:

```text
migraciones: 72
permiso asistencia_social:fibe:gestionar -> ADMIN, ASISTENTE_SOCIAL, ENCARGADO (3 rows)
HAS_COLUMNS_AFTER_DOWN: false false
HAS_COLUMNS_AFTER_UP:   true  true
Con AS-PREV-9999 activo en INC-EST-0004: seed:h72 vincula AS-QA-H72-01 a INC-QA-H25-03 sin error 23505.
```

#### 2) Obtención de tokens JWT, validación de autenticación, IDOR (`BUG-H72-API-02`) y dispatch (`BUG-H72-API-05`)

```bash
export TOKEN_ASISTENTE=$(curl -sS -X POST "${BASE_URL}/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"asistente.social.h72@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')

export TOKEN_OTRO_ASISTENTE=$(curl -sS -X POST "${BASE_URL}/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"asistente.social@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')

# 1. X-User-Id sin JWT (HTTP 401 alineado a BearerAuth)
curl -sS -i -X PATCH "${BASE_URL}/api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000011" \
  -H "X-User-Id: a7200000-0000-4000-8000-000000000001" \
  -H "Content-Type: application/json" \
  -d '{"estado":"FINALIZADO"}'

# 2. Dictamen sin estado ni asistenteSocialId (HTTP 400 sin ambigüedad)
curl -sS -i -X PATCH "${BASE_URL}/api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000011" \
  -H "Authorization: Bearer ${TOKEN_ASISTENTE}" \
  -H "Content-Type: application/json" \
  -d '{"observacionesCierre":"dictamen sin estado"}'

# 3. Bloqueo IDOR (otro ASISTENTE_SOCIAL intenta cerrar AS-QA-H72-02)
curl -sS -i -X PATCH "${BASE_URL}/api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000012" \
  -H "Authorization: Bearer ${TOKEN_OTRO_ASISTENTE}" \
  -H "Content-Type: application/json" \
  -d '{"estado":"FINALIZADO","observacionesCierre":"Cerrado por tercero no asignado"}'
```

Respuestas HTTP reales obtenidas:

```json
// 1) HTTP 401 Unauthorized (X-User-Id)
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}

// 2) HTTP 400 Bad Request (observacionesCierre sin estado)
{"message":"Debe indicar 'estado': 'FINALIZADO' para cerrar el caso o 'asistenteSocialId' para asignar un asistente social.","errors":[{"campo":"solicitud","mensaje":"Falta 'estado' (cierre) o 'asistenteSocialId' (asignación)."}]}

// 3) HTTP 403 Forbidden (IDOR bloqueado)
{"message":"No está autorizado para finalizar un caso asignado a otro profesional."}
```

#### 3) Cierre exitoso (`CP-H72-API-01`), protección WebSocket (`BUG-H72-API-03`) e independencia de incidente (`CP-H72-API-18`)

```bash
curl -sS -i -X PATCH "${BASE_URL}/api/eventos-atp/asistencia-social/a7200000-0000-4000-8000-000000000011" \
  -H "Authorization: Bearer ${TOKEN_ASISTENTE}" \
  -H "Content-Type: application/json" \
  -d '{"estado":"FINALIZADO","observacionesCierre":"Evaluación FIBE completada en terreno y expediente consolidado en archivo DGRD."}'
```

Salida real observada (HTTP + Socket.io + PostgreSQL):

```text
HTTP/1.1 200 OK
{"message":"Caso de asistencia social finalizado exitosamente.","data":{"id":"a7200000-0000-4000-8000-000000000011","codigo":"AS-QA-H72-01","estado":"FINALIZADO","fechaCierre":"2026-12-16T02:06:53.743Z","observacionesCierre":"Evaluación FIBE completada en terreno y expediente consolidado en archivo DGRD.",...}}

WS_JOINS:
  encargado (ENCARGADO)             -> [{"ok":true}]
  centro_mando (ENCARGADO)          -> [{"ok":true}]
  asistente_social (ASISTENTE_SOC.) -> [{"ok":true}]
  encargado (Anónimo)               -> [{"ok":false,"error":"Se requiere autenticación JWT para suscribirse a la sala 'encargado'."}]
  centro_mando (Anónimo)            -> [{"ok":false,"error":"Se requiere autenticación JWT para suscribirse a la sala 'centro_mando'."}]
  asistente_social (Anónimo)        -> [{"ok":false,"error":"Se requiere autenticación JWT para suscribirse a la sala 'asistente_social'."}]
  centro_mando (PATRULLA)           -> [{"ok":false,"error":"No cuenta con permisos operativos del Centro de Mando para suscribirse a 'centro_mando'."}]
  asistente_social (PATRULLA)       -> [{"ok":false,"error":"No está autorizado para suscribirse a la sala 'asistente_social'."}]

WS_AUTH_EVENTS_COUNT: 1 | WS_ASIST_EVENTS_COUNT: 1 | WS_ANON_EVENTS_COUNT: 0 | WS_PATRULLA_EVENTS_COUNT: 0

PostgreSQL (CP-H72-API-18):
  INC-EST-0004 | EN_ATENCION | MIS-EST-0002 | EN_CURSO | fecha_cierre IS NULL
```

#### 4) Flujo E2E `H31 -> H71 -> H72`, liberación `estado_operativo`, concurrencia y archivo (`BUG-H72-API-01`, `CP-H72-API-16`, `CP-H72-API-23`, `CP-H72-API-24`)

```text
H31_ASSIGN:        200 estado: ASIGNADO | asignadoPor: {"id":"00000000-...-0003","nombre":"Encargado de Operaciones"}
H71_REGISTER_FIBE: 200 estado: EN_EVALUACION_FIBE | folioFibe: FIBE-QA-H72-001
H72_CHAIN_CLOSE:   200 estado: FINALIZADO | fechaCierre: 2026-12-16T02:06:54.319Z
MULTI-CASE (0012 cerrado con 0014 ASIGNADO): estado_operativo -> en_mision
LAST CASE  (0014 cerrado por ADMIN):        estado_operativo -> disponible

Concurrencia Promise.all sobre AS-QA-H72-01:
  CONCURRENT_1: 200 Caso de asistencia social finalizado exitosamente. 2026-12-16T02:07:24.017Z
  CONCURRENT_2: 409 ESTADO_NO_FINALIZABLE { estadoActual: 'FINALIZADO' }

Vínculos ATP sobre casos archivados (POST y DELETE /api/eventos-atp/{id}/vinculos):
  409 Conflict: "El caso social 'AS-QA-H72-05' se encuentra en estado FINALIZADO y está archivado como solo lectura; no admite cambios de vínculo con Eventos ATP."
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (HU-72)

| Criterio de Aceptación / Requisito | Cobertura en Backend (`sgrai-api`) | Casos y Defectos Vinculados | Estado Final |
|---|---|---|:---:|
| **CA-1:** Habilitar acción 'Finalizar Caso Social' solo cuando el caso esté en `EN_EVALUACION_FIBE` | Rechazo `409 ESTADO_NO_FINALIZABLE` para `PENDIENTE`, `ASIGNADO`, `FINALIZADO` y `DESCARTADO` (`finalizarCasoSocialRepo`) | `CP-H72-API-01`, `CP-H72-API-04`, `05`, `06`, `07` | 🟢 **CUMPLIDO** |
| **CA-2:** Permitir ingreso opcional de resumen de dictamen final al confirmar el cierre | `observacionesCierre` opcional/nullable (`max 2000`), trim, normalización de espacios a `null` y ejemplos alineados a §3.5 | `CP-H72-API-02`, `CP-H72-API-03`, `CP-H72-API-12`, `BUG-H72-API-04` | 🟢 **CUMPLIDO** |
| **CA-3:** Transicionar `evento_asistencia_social.estado` a `FINALIZADO` y registrar `fecha_cierre` | Transacción `FOR UPDATE`, `fecha_cierre = CURRENT_TIMESTAMP`, `actualizado_por_id`, liberación a `disponible` sin otros casos activos y migración `100` | `CP-H72-API-01`, `CP-H72-API-16`, `CP-H72-API-19`, `CP-H72-API-23`, `BUG-H72-API-01` | 🟢 **CUMPLIDO** |
| **CA-4:** Reflejar estado `FINALIZADO` y archivado de lectura en tabla | Listado `GET /api/eventos-atp/asistencia-social` expone `FINALIZADO`, `fechaCierre` y `observacionesCierre`; bloquea reasignación, re-cierre y cambios de vínculo ATP (`409`) | `CP-H72-API-06`, `CP-H72-API-20`, `CP-H72-API-24` | 🟢 **CUMPLIDO** |
| **CA-5:** Emitir evento WebSocket `asistencia_social:actualizada` hacia el Centro de Mando | Emisión multi-sala protegida por JWT/RBAC en `centro_mando`, `asistente_social`, `sala:encargados`, `encargado` y `administrador`, con `try/catch` post-commit | `CP-H72-API-17`, `BUG-H72-API-03`, `BUG-H72-API-05` | 🟢 **CUMPLIDO** |
| **Seguridad RBAC (`asistencia_social:fibe:gestionar`):** Permiso, pertenencia y OpenAPI `BearerAuth` | Validación `401`/`403`, bloqueo IDOR entre asistentes sociales, alcance global `ENCARGADO`/`ADMIN` y contrato `/openapi.json` consistente | `CP-H72-API-13`, `14`, `15`, `BUG-H72-API-02`, `BUG-H72-API-05` | 🟢 **CUMPLIDO** |
| **Nota Adicional:** Independencia del incidente operativo vinculado | El cierre de `AS-QA-H72-01` mantiene intacto `INC-EST-0004` (`EN_ATENCION`) y `MIS-EST-0002` (`EN_CURSO`) | `CP-H72-API-18` | 🟢 **CUMPLIDO** |

---

## 7. Referencia de Fixture Seed (`npm run seed:h72`)

El módulo `h72` (`scripts/seed/h72.ts`) limpia previamente `AS-QA-H72-*`, selecciona de forma segura un incidente `EN_ATENCION` sin evento social activo previo, asegura el usuario Asistente Social dedicado (`asistente.social.h72@valdivia.cl` / `Valdivia2026!`) y siembra seis casos con códigos fijos:

| Código | Estado | Uso en QA |
|---|---|---|
| `AS-QA-H72-01` | `EN_EVALUACION_FIBE` | Cierre exitoso; vinculado al incidente `EN_ATENCION` elegible más reciente si existe |
| `AS-QA-H72-02` | `EN_EVALUACION_FIBE` | Cierre de caso independiente y pruebas de alcance RBAC / IDOR |
| `AS-QA-H72-03` | `PENDIENTE` | Control de estado no finalizable y punto de partida para flujo `H31 -> H71 -> H72` |
| `AS-QA-H72-04` | `ASIGNADO` | Control de estado no finalizable y control multi-caso activo |
| `AS-QA-H72-05` | `FINALIZADO` | Control de archivo de lectura con fecha y dictamen (bloqueo `409` en re-cierre, reasignación y vínculos ATP) |
| `AS-QA-H72-06` | `DESCARTADO` | Control de registro histórico sin acciones ni cambios de vínculo ATP |

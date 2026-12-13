# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-71 — Registro de Ficha Básica de Emergencia (FIBE) en Caso Social Asignado (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres (DGRD), Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP / Asistencia Social (`sgrai-api` — `PATCH /api/eventos-atp/asistencia-social/{id}/fibe`).  
> **Historia de Usuario:** HU-71 — *"Como Asistente social Quiero ingresar la información oficial recopilada en terreno de la Ficha Básica de Emergencia (FIBE) para un caso social asignado Para formalizar la evaluación de vulnerabilidad de las familias damnificadas y registrar el número de folio oficial en el expediente de la DGRD."*  
> **Desarrollador Asignado:** `MayraCarillo`  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 App Router + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + OpenAPI 3.0 + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/H71-registro-ficha-fibe`  
> **Fecha de Auditoría Inicial:** 09/12/2026 20:35 – 20:44  
> **Fecha de Re-Test:** 13/12/2026 19:42 – 19:46  
> **Estado de Certificación:** 🟢 **CERTIFICADO / APROBADO (100% Criterios de Aceptación Backend Cumplidos — 5 Defectos Subsanados en Re-Test)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica

### 1.1 Dictamen de Re-Test (13/12/2026)
Habiendo recibido la integración de `origin/develop` y los commits de corrección implementados por `MayraCarillo` en la rama `feature/H71-registro-ficha-fibe`, se ejecutó el ciclo completo de Re-Test sobre el repositorio `sgrai-api`: inspección forense del código fuente modificado, validación de convergencia Git frente a `origin/develop`, chequeo estático (`next typegen`, `tsc --noEmit`, `eslint`), compilación de producción (`next build`), suites automatizadas Vitest (focalizada y regresión global), pruebas DDL limpias e incrementales en PostgreSQL 16 + PostGIS (`sgrai_qa_test`), ejecución idempotente del fixture `seed:h71` y batería integral de peticiones HTTP/JSON en vivo mediante `cURL`.

Se certifica que los **5 defectos reales** identificados en la auditoría inicial (`BUG-H71-API-01` a `BUG-H71-API-05`) fueron **subsanados satisfactoriamente**, sin regresiones ni pendientes bloqueantes:

1. **Catálogo Oficial CA-2 de Nivel de Daño en Vivienda (`BUG-H71-API-01` — Resuelto):** Se incorporó `NivelDanoViviendaFibeSchema` (`LEVE`, `MODERADO`, `MAYOR_NO_HABITABLE`, `DESTRUCCION_TOTAL`) en `asistencia-social.schema.ts`, actualizando OpenAPI, `docs/api/eventos-atp.md` y `scripts/seed-h71.ts` (`AS-H71-0003` alineado con `MAYOR_NO_HABITABLE`). El servicio/repositorio rechaza valores legados como entrada directa (`400 Bad Request`) y normaliza automáticamente `GRAVE_INHABITABLE → MAYOR_NO_HABITABLE` y `SIN_DANO → null` al heredar evaluación preliminar.
2. **Autorización de Pertenencia por `asistente_social_id` (`BUG-H71-API-02` — Resuelto):** `registrarFichaFibeService` propaga `esAdmin` (`usuario.rol?.toLowerCase() === "administrador"`) y `registrarFichaFibeRepo` selecciona `asistente_social_id`, bloqueando con `HTTP 403 Forbidden` los intentos de otro `ASISTENTE_SOCIAL` o sobre expedientes sin profesional asignado (`NULL`), manteniendo el bypass autorizado para `Administrador`.
3. **Sincronización con `develop`, Contratos Vigentes y Resiliencia Socket (`BUG-H71-API-03` — Resuelto):** La rama integró `origin/develop` quedando con `0` commits por detrás y `0` conflictos en `git merge-tree --write-tree origin/develop HEAD`. Se preservaron `eventoAtpId`, `asignadoPor`, `asignadoEn` y los campos de auditoría, se eliminó la regresión en `src/lib/socket/index.ts` (diferencia vacía respecto a `develop`) y se envolvió `emitirAsistenciaSocialActualizada(respuesta)` en `try/catch`. La migración `047_evento_asistencia_social_fibe.ts` mantiene un prefijo sin colisión entre `046` y `051` y opera idempotente tanto en instalación limpia (70/70 migraciones) como de forma incremental sobre un esquema `develop` con `087` previamente aplicada bajo `allowUnorderedMigrations: true`.
4. **Validación Estricta de `personasAfectadas` y `folioFibe` (`BUG-H71-API-04` — Resuelto):** `personasAfectadas` aplica `z.preprocess` rechazando `""`, `null` y booleanos con `HTTP 400 Bad Request`, restringe el entero al rango `[1, 5000]` eliminando el `HTTP 500` por desbordamiento `INTEGER` (`99999999999`), y `folioFibe` exige `/^(?=.*[A-Za-z0-9])[A-Za-z0-9-]+$/`, rechazando `"---"`.
5. **Coherencia de Autenticación OpenAPI / `route.ts` (`BUG-H71-API-05` — Resuelto):** Se retiraron las cabeceras manuales `x-user-id` y `authorization` de `src/lib/openapi/index.ts`, dejando exclusivamente `security: [{ BearerAuth: [] }]` (el parámetro de ruta `id` como único parámetro explícito), y la respuesta `401` de `route.ts` solicita únicamente `"Se requiere cabecera de autenticación Authorization: Bearer <token>."`.

### 1.2 Métricas Consolidadas de Calidad

| Métrica de Calidad | Auditoría Inicial (09/12/2026) | Re-Test Final (13/12/2026) | Estado Actual / Observaciones |
|---|:---:|:---:|---|
| **Total de Registros en Matriz** | **21** | **21** | 5 defectos (`BUG-H71-API-01` a `05`) + 16 casos (`CP-H71-API-01` a `16`) |
| **Casos Aprobados (`APROBADO`)** | **16** | **16** | 100% de casos funcionales, seguridad, concurrencia y DDL en verde |
| **Defectos Abiertos (`ABIERTO`)** | **5** | **0** | 0 defectos pendientes |
| **Defectos Subsanados (`CORREGIDO`)** | **0** | **5** | 3 Críticos, 1 Alto, 1 Medio cerrados con evidencia en vivo |
| **Tasa de Aprobación (% Pass)** | **76.2%** | **100.0%** | 🟢 **Aprobado para Integración** |
| **Suite Focalizada HU-71 (`npm test -- --run -t "HU-71"`)** | **3/3 archivos (`19/19`)** | **3/3 archivos (`21/21`)** | `asistencia-social-fibe.test.ts` (11), `route.test.ts` (8), `047...test.ts` (2) |
| **Suite Directa HU-71 + OpenAPI (`npx vitest run ...`)** | **4/4 archivos (`20/20`)** | **4/4 archivos (`22/22`)** | Incluye `src/app/openapi.json/__tests__/route.test.ts` (1) |
| **Suite Completa del Repositorio (`npm test -- --run`)** | **117/117 (`1133/1133`)** | **188/188 (`1714/1714`)** | 100% verde tras integración con `develop` |
| **Chequeo de Tipos (`npx next typegen && npx tsc --noEmit`)** | **0 errores** | **0 errores** | Limpio y tipado estricto |
| **Linter (`npx eslint`) y Build (`npm run build`)** | **0 errores / `29/29`** | **0 errores / `34/34`** | Next.js 16.3.4 Turbopack compilado en 5.3s sin advertencias |
| **Alineación con `origin/develop`** | 🔴 **299 commits atrás** | 🟢 **`0` commits atrás (`0 10`)** | `git merge-tree` código 0 (`0` conflictos); 70/70 migraciones limpias |

---

## 2. Registro Técnico de Defectos

### `BUG-H71-API-01`: Catálogo Incompleto e Incompatible de Nivel de Daño en Vivienda (`DESTRUCCION_TOTAL` y `MAYOR_NO_HABITABLE` Ausentes — Incumplimiento CA-2)
* **Severidad:** **CRÍTICA** (Incumplimiento de Criterio de Aceptación CA-2 / Bloqueo de Integración Frontend).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * `src/modules/eventos-atp/asistencia-social.schema.ts`
  * `src/modules/eventos-atp/asistencia-social.repository.ts`
  * `src/modules/eventos-atp/asistencia-social.service.ts`
  * `src/modules/eventos-atp/__tests__/asistencia-social-fibe.test.ts`
  * `scripts/seed-h71.ts` y `docs/api/eventos-atp.md`
* **Descripción Original:**
  `RegistrarFichaFibeInputSchema` reutilizaba `NivelCompromisoViviendaSchema` (`SIN_DANO`, `LEVE`, `MODERADO`, `GRAVE_INHABITABLE`), rechazando `"DESTRUCCION_TOTAL"` y `"MAYOR_NO_HABITABLE"` exigidos por CA-2.
* **Solución Implementada:**
  Se creó `NivelDanoViviendaFibeSchema = z.enum(["LEVE", "MODERADO", "MAYOR_NO_HABITABLE", "DESTRUCCION_TOTAL"])` para entrada FIBE y DTO de respuesta; se implementó `normalizarNivelDanoFibe` en repositorio y mapeo en `mapearFilaEventoAsistenciaSocial` (`GRAVE_INHABITABLE → MAYOR_NO_HABITABLE`, `SIN_DANO → null`), y se actualizó `AS-H71-0003` en `seed-h71.ts`.
* **Verificación en Re-Test (13/12/2026):**
  Peticiones en vivo con `"DESTRUCCION_TOTAL"`, `"MAYOR_NO_HABITABLE"`, `"LEVE"` y `"MODERADO"` responden `HTTP 200 OK`; `"GRAVE_INHABITABLE"` y `"SIN_DANO"` como entrada directa se rechazan con `HTTP 400 Bad Request`; al omitir `nivelDanoVivienda` sobre caso preliminar con `GRAVE_INHABITABLE` (`AS-H71-PRE-01`) persiste y retorna `"MAYOR_NO_HABITABLE"`.

---

### `BUG-H71-API-02`: Omisión de Validación de Pertenencia del Caso Social (`asistente_social_id`) en `registrarFichaFibeRepo` (Escalamiento Horizontal de Privilegios)
* **Severidad:** **CRÍTICA** (Seguridad RBAC / Integridad Operativa de Expedientes FIBE).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * `src/modules/eventos-atp/asistencia-social.service.ts`
  * `src/modules/eventos-atp/asistencia-social.repository.ts`
  * `src/lib/openapi/index.ts`
  * `src/modules/eventos-atp/__tests__/asistencia-social-fibe.test.ts`
* **Descripción Original:**
  No se seleccionaba ni validaba `evento.asistente_social_id`, permitiendo que cualquier `ASISTENTE_SOCIAL` modificara casos asignados a terceros.
* **Solución Implementada:**
  `registrarFichaFibeService` calcula `esAdmin = usuario.rol?.toLowerCase() === "administrador"` y lo transfiere a `registrarFichaFibeRepo`, que selecciona `asistente_social_id` y devuelve `motivo: "NO_ASIGNADO_AL_USUARIO"` → `ForbiddenError` (`HTTP 403 Forbidden`) cuando `!input.esAdmin && evento.asistente_social_id !== input.usuarioId`.
* **Verificación en Re-Test (13/12/2026):**
  Un segundo usuario activo `ASISTENTE_SOCIAL` (`asistente.social2@valdivia.cl`) sobre `AS-H71-0001` recibe `HTTP 403 Forbidden` (*"No está autorizado para registrar la Ficha FIBE de un caso asignado a otro profesional."*). Un caso `ASIGNADO` con `asistente_social_id IS NULL` también retorna `403` para `asistente.social@valdivia.cl`, mientras `admin@valdivia.cl` ejecuta bypass autorizado (`HTTP 200 OK`).

---

### `BUG-H71-API-03`: Desfase de 299 Commits Respecto a `develop`, Secuencia de Migración Obsoleta (`047`), Pérdida de Campos de Contrato y Emisión Socket No Resiliente
* **Severidad:** **CRÍTICA** (Integración Git / Migraciones Kysely / Contratos de API y Tiempo Real).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * Rama `feature/H71-registro-ficha-fibe` (merge limpio con `origin/develop`)
  * `src/modules/eventos-atp/asistencia-social.schema.ts`, `asistencia-social.service.ts`, `asistencia-social.repository.ts`
  * `src/lib/socket/index.ts`, `src/lib/db/types.ts`, `src/modules/seguridad/permisos.constants.ts`, `src/lib/openapi/index.ts`
* **Descripción Original:**
  Rama 299 commits por detrás de `origin/develop`, conflictos en 7 archivos, ausencia de `eventoAtpId`/`asignadoPor`/`asignadoEn`, regresión en `socket/index.ts` y ausencia de `try/catch` en `emitirAsistenciaSocialActualizada`.
* **Solución Implementada:**
  Se integró `origin/develop`, preservando íntegramente `eventoAtpId`, `asignadoPor`, `asignadoEn` y `estado_operativo` en reserva de asistentes sociales; se restauró `src/lib/socket/index.ts` de `develop`; se envolvió `emitirAsistenciaSocialActualizada(respuesta)` en `try/catch` en `registrarFichaFibeService`; y la migración `047_evento_asistencia_social_fibe.ts` mantiene un prefijo único sin colisión entre `046` y `051` compatible con `allowUnorderedMigrations: true`.
* **Verificación en Re-Test (13/12/2026):**
  `git rev-list --left-right --count origin/develop...HEAD` retorna `0 10`; `git merge-tree --write-tree origin/develop HEAD` finaliza en `0` sin conflictos; `git diff origin/develop...HEAD -- src/lib/socket/` resulta vacío; las 70 migraciones aplican sin error desde BD vacía y `047` aplica limpiamente de forma incremental sobre `087`; `asistencia-social-fibe.test.ts` confirma resiliencia ante error síncrono de Socket y las respuestas HTTP incluyen `eventoAtpId`, `asignadoPor` y `asignadoEn`.

---

### `BUG-H71-API-04`: Coerción de `""`/`null` a `0` y Desbordamiento `HTTP 500` en `personasAfectadas`, más Aceptación de Folio `"---"`
* **Severidad:** **ALTA** (Validación de Datos / Estabilidad `HTTP 500` / Integridad de Expediente).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * `src/modules/eventos-atp/asistencia-social.schema.ts`
  * `src/modules/eventos-atp/__tests__/asistencia-social-fibe.test.ts`
* **Descripción Original:**
  `z.coerce.number().int().min(0)` convertía `""`, `null` y booleanos a `0`/`1`, permitía enteros fuera de rango `INTEGER` provocando `HTTP 500`, y `/^[A-Za-z0-9-]+$/` aceptaba `"---"`.
* **Solución Implementada:**
  Se protegió `personasAfectadas` mediante `z.preprocess((val) => val === "" || val === null || typeof val === "boolean" ? Number.NaN : val, z.coerce.number().int(...).min(1, ...).max(5000, ...)).optional()` y se reforzó `folioFibe` con `/^(?=.*[A-Za-z0-9])[A-Za-z0-9-]+$/`.
* **Verificación en Re-Test (13/12/2026):**
  En servidor vivo y pruebas unitarias, `99999999999`, `5001`, `0`, `-1`, `""`, `null`, `true`, `[]` en `personasAfectadas` y `"---"` en `folioFibe` retornan `HTTP 400 Bad Request` preservando el registro intacto en BD; las cotas `1` y `5000`, así como la omisión del campo, responden `HTTP 200 OK`; `GET /openapi.json` expone `"type": "integer", "minimum": 1, "maximum": 5000` y el patrón actualizado de `folioFibe`.

---

### `BUG-H71-API-05`: Contradicción de Autenticación entre `route.ts` / OpenAPI (`X-User-Id`) y Guardia `extraerUsuarioId`
* **Severidad:** **MEDIA** (Contrato OpenAPI 3.0 / Consistencia de API).
* **Estado:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST**
* **Archivos Afectados / Corregidos:**
  * `src/app/api/eventos-atp/asistencia-social/[id]/fibe/route.ts`
  * `src/lib/openapi/index.ts`
  * `src/app/api/eventos-atp/asistencia-social/[id]/fibe/__tests__/route.test.ts`
* **Descripción Original:**
  El mensaje `401` de `route.ts` y la definición de cabeceras en `src/lib/openapi/index.ts` anunciaban `X-User-Id` pese a que `extraerUsuarioId` solo valida `Authorization: Bearer <token>`.
* **Solución Implementada:**
  Se removieron las cabeceras manuales `authorization` y `x-user-id` en `src/lib/openapi/index.ts` manteniendo únicamente `security: [{ BearerAuth: [] }]`, y se actualizó el mensaje `401` en `route.ts` a `"Se requiere cabecera de autenticación Authorization: Bearer <token>."`.
* **Verificación en Re-Test (13/12/2026):**
  `GET /openapi.json` publica exclusivamente el parámetro de ruta `id` y `security: [{ BearerAuth: [] }]`; invocar el endpoint con cabecera `X-User-Id` sin `Authorization` responde `HTTP 401 Unauthorized` con `"Se requiere cabecera de autenticación Authorization: Bearer <token>."`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H71-API-01` | Validación de catálogo oficial CA-2 en `nivelDanoVivienda` (`DESTRUCCION_TOTAL` y `MAYOR_NO_HABITABLE`) | Validación / Contrato | Schema / API / BD | Crítica | Caso `AS-H71-0001` y `AS-H71-0002` en estado `ASIGNADO` y token JWT de `asistente.social@valdivia.cl` | `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe` con `DESTRUCCION_TOTAL`, `MAYOR_NO_HABITABLE`, `LEVE`, `MODERADO` vs `GRAVE_INHABITABLE` / `SIN_DANO` | HTTP 200 OK aceptando los 4 niveles de CA-2 (`LEVE`, `MODERADO`, `MAYOR_NO_HABITABLE`, `DESTRUCCION_TOTAL`) y mapeo preliminar `GRAVE_INHABITABLE -> MAYOR_NO_HABITABLE` | HTTP 200 OK para los 4 valores oficiales CA-2 y herencia mapeada a `MAYOR_NO_HABITABLE`; rechazo HTTP 400 para `GRAVE_INHABITABLE`/`SIN_DANO` directos | CORREGIDO | 09/12/2026 20:41 | 13/12/2026 19:46 | fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71) |
| `BUG-H71-API-02` | Bloqueo de escalamiento horizontal cuando otro Asistente Social intenta registrar FIBE en caso asignado a tercero | Seguridad / RBAC | Repositorio / API | Crítica | Caso `AS-H71-0001` asignado a `00000000-0000-4000-8000-000000000019`; segundo usuario `ASISTENTE_SOCIAL` (`00000000-0000-4000-8000-000000000098`) | `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe` con token Bearer de `asistente.social2@valdivia.cl` y `{"folioFibe":"FIBE-SEC-HIJACK-01","nivelDanoVivienda":"LEVE"}` | HTTP 403 Forbidden impidiendo registrar/modificar FIBE de un expediente asignado a otro profesional o sin asignar | HTTP 403 Forbidden: `"No está autorizado para registrar la Ficha FIBE de un caso asignado a otro profesional."`; bypass HTTP 200 OK validado para `admin@valdivia.cl` | CORREGIDO | 09/12/2026 20:41 | 13/12/2026 19:45 | fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71) |
| `BUG-H71-API-03` | Sincronización de rama con `develop`, secuencia de migración (`047`), contratos vigentes y resiliencia Socket | Integración / BD / Tiempo Real | Git / Migración / Servicio | Crítica | Comparativa de `feature/H71-registro-ficha-fibe` frente a `origin/develop` | `git rev-list --left-right --count origin/develop...HEAD`, `git merge-tree --write-tree origin/develop HEAD`, `npm run db:migrate` limpio e incremental sobre `087` | Rama actualizada con `develop` (`0` atrás, `0` conflictos), migración compatible con `develop`, contratos `eventoAtpId`/`asignadoPor`/`asignadoEn` y Socket con `try/catch` sin broadcast global | `0 10` frente a `origin/develop`, `0` conflictos, `socket/index.ts` alineado, `try/catch` activo, DTO completo y 70/70 migraciones limpias + incremental `047` tras `087` OK | CORREGIDO | 09/12/2026 20:35 | 13/12/2026 19:46 | fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71) |
| `BUG-H71-API-04` | Validación de límites de `personasAfectadas` (evitando `500` y coerción de `""`/`null` a `0`) y formato estricto de `folioFibe` (rechazando `"---"`) | Validación / Robustez | Schema / API / BD | Alta | Caso `AS-H71-0001` (`personas_afectadas=4`) en estado `ASIGNADO` | Payloads con `personasAfectadas`: `99999999999`, `5001`, `0`, `-1`, `""`, `null`, `true`, `[]`, `"folioFibe":"---"`, y cotas válidas `1` y `5000` | HTTP 400 Bad Request para enteros fuera de `[1,5000]`, `null`/`""`/booleanos/`[]` y folio `"---"`; HTTP 200 OK para `1`, `5000` y omisión | Todos los casos inválidos retornan HTTP 400 Bad Request preservando BD intacta; `1`, `5000` y omisión responden HTTP 200 OK | CORREGIDO | 09/12/2026 20:41 | 13/12/2026 19:45 | fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71) |
| `BUG-H71-API-05` | Coherencia entre especificación OpenAPI, mensaje `401` de `route.ts` y soporte exclusivo `BearerAuth` | Contrato / Auth | Route / OpenAPI | Media | Servidor activo en `:3099` y ruta registrada en `src/lib/openapi/index.ts` | `GET /openapi.json` y `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe` con `-H "X-User-Id: 00000000-0000-4000-8000-000000000019"` sin Bearer | Contrato OpenAPI y respuesta `401` coherentes exclusivamente con `BearerAuth`, sin anunciar cabecera `X-User-Id` no soportada | OpenAPI expone solo `BearerAuth` y parámetro path `id` (sin `x-user-id`); respuesta `401` indica `"Se requiere cabecera de autenticación Authorization: Bearer <token>."` | CORREGIDO | 09/12/2026 20:41 | 13/12/2026 19:45 | fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71) |
| `CP-H71-API-01` | Registro exitoso (`200 OK`) de Ficha FIBE en caso `ASIGNADO` con transición a `EN_EVALUACION_FIBE` y auditoría | Funcional | API / BD (E2E) | Crítica | Caso `AS-H71-0002` en estado `ASIGNADO` con `asistente.social@valdivia.cl` | `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe` con `{"folioFibe":"FIBE-2026-0100","personasAfectadas":5000,"nivelDanoVivienda":"MAYOR_NO_HABITABLE","observacionesSociales":"Vivienda con daño mayor no habitable."}` | HTTP 200 OK, `estado = EN_EVALUACION_FIBE`, auditoría `fibeRegistradaEn`, `fibeRegistradaPorId` y `actualizadoEn` persistidas | HTTP 200 OK retornando DTO completo con `estado: "EN_EVALUACION_FIBE"`, `folioFibe: "FIBE-2026-0100"`, `nivelDanoVivienda: "MAYOR_NO_HABITABLE"` y auditoría persistida | APROBADO | 09/12/2026 20:41 | 13/12/2026 19:46 | fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71) |
| `CP-H71-API-02` | Normalización de `folioFibe` (`trim` + mayúsculas) y reutilización automática de `nivelCompromisoVivienda` preliminar | Funcional / Negocio | Schema / API / BD | Alta | Caso `AS-H71-0001` (`ASIGNADO`) con `detalles_evaluacion.nivelCompromisoVivienda = "MODERADO"` y `nivel_dano_vivienda = NULL` | `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe` con `{"folioFibe":" fibe-2026-0099 ","personasAfectadas":4,"observacionesSociales":"Familia evaluada en terreno."}` | HTTP 200 OK normalizando `folioFibe` a `"FIBE-2026-0099"` y heredando `nivelDanoVivienda: "MODERADO"` | HTTP 200 OK retornando `folioFibe: "FIBE-2026-0099"`, `nivelDanoVivienda: "MODERADO"` y campos `eventoAtpId`/`asignadoPor`/`asignadoEn` | APROBADO | 09/12/2026 20:41 | 13/12/2026 19:46 | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-03` | Actualización de expediente ya en estado `EN_EVALUACION_FIBE` conservando su mismo folio y auditoría inicial | Funcional / Negocio | API / BD (E2E) | Alta | Caso `AS-H71-0003` en estado `EN_EVALUACION_FIBE` con folio `FIBE-2026-0001` | `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000003/fibe` con `{"folioFibe":"FIBE-2026-0001","personasAfectadas":6,"nivelDanoVivienda":"MODERADO","observacionesSociales":"Actualización tras segunda visita social."}` | HTTP 200 OK permitiendo mantener el propio folio (`id <> eventoId`) y preservando `fibeRegistradaEn`/`fibeRegistradaPorId` originales | HTTP 200 OK actualizando `personasAfectadas: 6`, `nivelDanoVivienda: "MODERADO"` y preservando `fibe_registrada_en` original mientras actualiza `actualizado_en` | APROBADO | 09/12/2026 20:42 | 13/12/2026 19:46 | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-04` | Validación de unicidad de `folio_fibe` rechazando duplicado insensible a mayúsculas y espacios (`409 Conflict`) | Negocio / Integridad | Repositorio / API / BD | Crítica | Caso `AS-H71-0003` con folio `FIBE-2026-0001` activo | `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe` con `{"folioFibe":" fibe-2026-0001 "}` | HTTP 409 Conflict indicando que el folio ya existe en otro expediente (`AS-H71-0003`) | HTTP 409 Conflict: `{"message":"El folio FIBE FIBE-2026-0001 ya se encuentra registrado en otro expediente (AS-H71-0003)."}` | APROBADO | 09/12/2026 20:42 | 13/12/2026 19:45 | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-05` | Control de concurrencia real ante peticiones simultáneas con mismo `folioFibe` mediante índice único parcial | Concurrencia / ACID | API / PostgreSQL | Crítica | Casos `AS-H71-0001` y `AS-H71-0002` en estado `ASIGNADO` sin folio tras reset `seed:h71` | Dos peticiones `PATCH` paralelas sobre `AS-H71-0001` y `AS-H71-0002` con `{"folioFibe":"FIBE-RACE-2026"}` | Exactamente una petición exitosa (`200 OK`) y la colisión concurrente capturada (`23505` -> `409 Conflict`), sin `500` | Petición 2 retornó `200 OK` (`AS-H71-0002`) y Petición 1 retornó `409 Conflict`: `"El folio FIBE FIBE-RACE-2026 ya se encuentra registrado en otro expediente."` | APROBADO | 09/12/2026 20:42 | 13/12/2026 19:46 | feat(db): agregar migracion 047 con campos FIBE, auditoria y permiso asistencia_social:fibe:gestionar (HU-71) |
| `CP-H71-API-06` | Denegación con `HTTP 401 Unauthorized` ante ausencia de cabecera `Authorization` o token JWT inválido | Seguridad / Auth | API / AuthGuard | Crítica | Servidor activo en `:3099` | `PATCH` sin headers y con `Authorization: Bearer token-invalido-123` | HTTP 401 Unauthorized en ambos casos | HTTP 401 Unauthorized en ambos escenarios (`Se requiere cabecera de autenticación Authorization: Bearer <token>.` / `Token de sesión inválido o expirado.`) | APROBADO | 09/12/2026 20:41 | 13/12/2026 19:45 | fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71) |
| `CP-H71-API-07` | Denegación con `HTTP 401 Unauthorized` cuando un usuario con JWT válido está desactivado (`activo = false`) | Seguridad / Auth | Auth / API | Alta | Usuario `asistente.inactivo@valdivia.cl` (`activo = false`) con JWT firmado | `PATCH` con token JWT del usuario inactivo | HTTP 401 Unauthorized rechazando usuarios inactivos en `verificarPermiso` | HTTP 401 Unauthorized: `{"message":"El usuario especificado se encuentra inactivo en la institución."}` | APROBADO | 09/12/2026 20:42 | 13/12/2026 19:45 | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-08` | Control de acceso RBAC exigiendo permiso `asistencia_social:fibe:gestionar` (`403` Encargado / `200` Asistente Social y Admin) | Seguridad / RBAC | API / AuthService | Crítica | Usuarios `encargado@valdivia.cl` (sin permiso), `asistente.social@valdivia.cl` (con permiso) y `admin@valdivia.cl` | `PATCH` con token de `ENCARGADO` vs tokens de `ASISTENTE_SOCIAL` y `ADMIN` | `403 Forbidden` para `ENCARGADO`; acceso concedido (`200 OK`) para `ASISTENTE_SOCIAL` asignado y `ADMIN` | `ENCARGADO` recibe `403 Forbidden` (`No cuenta con el permiso requerido: asistencia_social:fibe:gestionar`); `ASISTENTE_SOCIAL` y `ADMIN` obtienen `200 OK` | APROBADO | 09/12/2026 20:41 | 13/12/2026 19:46 | fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71) |
| `CP-H71-API-09` | Rechazo con `HTTP 400 Bad Request` ante UUID de ruta inválido o JSON malformado | Validación / Contrato | Route Handler | Media | Usuario autenticado con permiso `asistencia_social:fibe:gestionar` | `PATCH .../no-es-uuid/fibe` y `PATCH .../{id}/fibe` con cuerpo `"{bad-json"` | HTTP 400 Bad Request detallando UUID inválido y JSON malformado | HTTP 400 Bad Request en ambos casos con mensajes estructurados | APROBADO | 09/12/2026 20:41 | 13/12/2026 19:45 | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-10` | Rechazo en esquema Zod ante `folioFibe` vacío/espacios, solo guiones, caracteres inválidos o `personasAfectadas` fuera de rango | Validación (Zod) | Unitaria / Schema | Alta | Esquema `RegistrarFichaFibeInputSchema` | `{ folioFibe: "   " }`, `{ folioFibe: "---" }`, `{ folioFibe: "FIBE 2026!" }`, `{ folioFibe: "FIBE-1", personasAfectadas: 0 / -1 / 5001 / 99999999999 / "" / null / true }` | Lanzamiento de `ZodError` rechazando folios inválidos y valores fuera de `[1,5000]` o no numéricos | 11/11 pruebas en `asistencia-social-fibe.test.ts` aprueban rechazando todos los casos inválidos | APROBADO | 09/12/2026 20:44 | 13/12/2026 19:42 | fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71) |
| `CP-H71-API-11` | Respuesta `HTTP 404 Not Found` cuando el identificador de evento no existe o fue eliminado lógicamente | Manejo de Errores | Repositorio / API | Alta | UUID válido inexistente en `evento_asistencia_social` | `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-999999999999/fibe` | HTTP 404 Not Found: `"El evento de asistencia social especificado no existe."` | HTTP 404 Not Found retornado con el mensaje esperado | APROBADO | 09/12/2026 20:41 | 13/12/2026 19:45 | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-12` | Bloqueo con `HTTP 409 Conflict` para eventos en estado `PENDIENTE` (`AS-H71-0004`) o `FINALIZADO` (`AS-H71-0005`) | Regla de Negocio | Repositorio / API | Crítica | Casos `AS-H71-0004` (`PENDIENTE`) y `AS-H71-0005` (`FINALIZADO`) | `PATCH` con `{"folioFibe":"FIBE-2026-0404"}` sobre `AS-H71-0004` (`ADMIN`) y `{"folioFibe":"FIBE-2026-0505"}` sobre `AS-H71-0005` | HTTP 409 Conflict impidiendo captura FIBE fuera de `ASIGNADO` o `EN_EVALUACION_FIBE` | HTTP 409 Conflict en ambos casos detallando el estado actual no editable | APROBADO | 09/12/2026 20:42 | 13/12/2026 19:45 | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-13` | Inserción automática de hito `REGISTRO_FICHA_FIBE` en `mision_hito` cuando el caso deriva de un incidente | Trazabilidad / ICS | Repositorio / BD | Alta | Incidente `INC-QA-H71-01` con misión `MIS-QA-H71-01` vinculado al caso `AS-H71-INC-01` | `PATCH` sobre `77100000-0000-4000-8000-000000000103` con `{"folioFibe":"FIBE-INC-2026-01","personasAfectadas":3,"nivelDanoVivienda":"MODERADO"}` | Inserción atómica en `mision_hito` con `hito = 'REGISTRO_FICHA_FIBE'` y `metadatos` del folio | Verificado en PostgreSQL fila en `mision_hito` con `hito: "REGISTRO_FICHA_FIBE"`, `folioFibe: "FIBE-INC-2026-01"`, `registrado_por_id` y `asignadoPor` correcto | APROBADO | 09/12/2026 20:42 | 13/12/2026 19:46 | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-14` | Exposición de campos FIBE y contratos de `develop` en `GET /api/eventos-atp/asistencia-social` y exclusión de DIDECO | Contrato / Negocio | API / Docs | Media | Casos actualizados tras registro FIBE y revisión de diff contra `origin/develop` | `GET /api/eventos-atp/asistencia-social?pagina=1&limite=10` y `git diff origin/develop...HEAD \| grep -i dideco` | Listado expone `folioFibe`, `nivelDanoVivienda`, `observacionesFibe`, `fibeRegistradaEn`, `fibeRegistradaPorId`, `eventoAtpId`, `asignadoPor`, `asignadoEn`; 0 lógica DIDECO | Listado HTTP 200 expone los campos FIBE y contratos de `develop`; única mención a DIDECO es exclusión documental explícita en `docs/api/eventos-atp.md` | APROBADO | 09/12/2026 20:42 | 13/12/2026 19:46 | docs(api): documentar endpoint PATCH /api/eventos-atp/asistencia-social/{id}/fibe (HU-71) |
| `CP-H71-API-15` | Idempotencia DDL (`up`/`down`) de migración `047_evento_asistencia_social_fibe.ts` y ejecución de `seed:h71` (`--clean`) | Base de Datos | Migración / Seed | Alta | PostgreSQL 16 + PostGIS limpio (`sgrai_qa_test`) en puerto `5001` | `npm run db:migrate`, incremental `047` tras `087`, `npm run seed:h71`, `npm run seed:h71 -- --clean`, y `down()` -> `up()` -> `up()` | Migraciones (`70`), seed alineado (`MAYOR_NO_HABITABLE`), limpieza y rollback/reaplicación DDL ejecutan sin errores | 70/70 migraciones aplicadas, incremental tras `087` limpio, `seed:h71` y `--clean` limpios, `down` + doble `up` de `047` ejecutados sin error | APROBADO | 09/12/2026 20:43 | 13/12/2026 19:44 | chore(seed): alinear texto de observaciones FIBE en seed-h71 |
| `CP-H71-API-16` | Suite automatizada Vitest, chequeo estático TypeScript, ESLint y compilación de producción Next.js | Regresión / Build | Unitaria / CI | Alta | Dependencias instaladas en `sgrai-api` tras integración con `develop` | `npm test -- --run`, `npm test -- --run -t "HU-71"`, `npx next typegen && npx tsc --noEmit`, `npx eslint ...`, `npm run build` | 100% suites verdes, 0 errores TypeScript/ESLint y build exitoso | 188/188 archivos (`1714/1714` tests), `21/21` focalizados `-t "HU-71"`, `22/22` HU-71 + OpenAPI, 0 errores `tsc`/`eslint`, `next build` genera `34/34` páginas | APROBADO | 09/12/2026 20:44 | 13/12/2026 19:43 | fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71) |

---

## 4. Bloque TSV para Google Sheets

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H71-API-01	Validación de catálogo oficial CA-2 en nivelDanoVivienda (DESTRUCCION_TOTAL y MAYOR_NO_HABITABLE)	Validación / Contrato	Schema / API / BD	Crítica	Caso AS-H71-0001 y AS-H71-0002 en estado ASIGNADO y token JWT de asistente.social@valdivia.cl	PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe con DESTRUCCION_TOTAL, MAYOR_NO_HABITABLE, LEVE, MODERADO vs GRAVE_INHABITABLE / SIN_DANO	HTTP 200 OK aceptando los 4 niveles de CA-2 (LEVE, MODERADO, MAYOR_NO_HABITABLE, DESTRUCCION_TOTAL) y mapeo preliminar GRAVE_INHABITABLE -> MAYOR_NO_HABITABLE	HTTP 200 OK para los 4 valores oficiales CA-2 y herencia mapeada a MAYOR_NO_HABITABLE; rechazo HTTP 400 para GRAVE_INHABITABLE/SIN_DANO directos	CORREGIDO	09/12/2026 20:41	13/12/2026 19:46	fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71)
BUG-H71-API-02	Bloqueo de escalamiento horizontal cuando otro Asistente Social intenta registrar FIBE en caso asignado a tercero	Seguridad / RBAC	Repositorio / API	Crítica	Caso AS-H71-0001 asignado a 00000000-0000-4000-8000-000000000019; segundo usuario ASISTENTE_SOCIAL (00000000-0000-4000-8000-000000000098)	PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe con token Bearer de asistente.social2@valdivia.cl y {"folioFibe":"FIBE-SEC-HIJACK-01","nivelDanoVivienda":"LEVE"}	HTTP 403 Forbidden impidiendo registrar/modificar FIBE de un expediente asignado a otro profesional o sin asignar	HTTP 403 Forbidden: "No está autorizado para registrar la Ficha FIBE de un caso asignado a otro profesional."; bypass HTTP 200 OK validado para admin@valdivia.cl	CORREGIDO	09/12/2026 20:41	13/12/2026 19:45	fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71)
BUG-H71-API-03	Sincronización de rama con develop, secuencia de migración (047), contratos vigentes y resiliencia Socket	Integración / BD / Tiempo Real	Git / Migración / Servicio	Crítica	Comparativa de feature/H71-registro-ficha-fibe frente a origin/develop	git rev-list --left-right --count origin/develop...HEAD, git merge-tree --write-tree origin/develop HEAD, npm run db:migrate limpio e incremental sobre 087	Rama actualizada con develop (0 atrás, 0 conflictos), migración compatible con develop, contratos eventoAtpId/asignadoPor/asignadoEn y Socket con try/catch sin broadcast global	0 10 frente a origin/develop, 0 conflictos, socket/index.ts alineado, try/catch activo, DTO completo y 70/70 migraciones limpias + incremental 047 tras 087 OK	CORREGIDO	09/12/2026 20:35	13/12/2026 19:46	fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71)
BUG-H71-API-04	Validación de límites de personasAfectadas (evitando 500 y coerción de ""/null a 0) y formato estricto de folioFibe (rechazando "---")	Validación / Robustez	Schema / API / BD	Alta	Caso AS-H71-0001 (personas_afectadas=4) en estado ASIGNADO	Payloads con personasAfectadas: 99999999999, 5001, 0, -1, "", null, true, [], "folioFibe":"---", y cotas válidas 1 y 5000	HTTP 400 Bad Request para enteros fuera de [1,5000], null/""/booleanos/[] y folio "---"; HTTP 200 OK para 1, 5000 y omisión	Todos los casos inválidos retornan HTTP 400 Bad Request preservando BD intacta; 1, 5000 y omisión responden HTTP 200 OK	CORREGIDO	09/12/2026 20:41	13/12/2026 19:45	fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71)
BUG-H71-API-05	Coherencia entre especificación OpenAPI, mensaje 401 de route.ts y soporte exclusivo BearerAuth	Contrato / Auth	Route / OpenAPI	Media	Servidor activo en :3099 y ruta registrada en src/lib/openapi/index.ts	GET /openapi.json y PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe con -H "X-User-Id: 00000000-0000-4000-8000-000000000019" sin Bearer	Contrato OpenAPI y respuesta 401 coherentes exclusivamente con BearerAuth, sin anunciar cabecera X-User-Id no soportada	OpenAPI expone solo BearerAuth y parámetro path id (sin x-user-id); respuesta 401 indica "Se requiere cabecera de autenticación Authorization: Bearer <token>."	CORREGIDO	09/12/2026 20:41	13/12/2026 19:45	fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71)
CP-H71-API-01	Registro exitoso (200 OK) de Ficha FIBE en caso ASIGNADO con transición a EN_EVALUACION_FIBE y auditoría	Funcional	API / BD (E2E)	Crítica	Caso AS-H71-0002 en estado ASIGNADO con asistente.social@valdivia.cl	PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe con {"folioFibe":"FIBE-2026-0100","personasAfectadas":5000,"nivelDanoVivienda":"MAYOR_NO_HABITABLE","observacionesSociales":"Vivienda con daño mayor no habitable."}	HTTP 200 OK, estado = EN_EVALUACION_FIBE, auditoría fibeRegistradaEn, fibeRegistradaPorId y actualizadoEn persistidas	HTTP 200 OK retornando DTO completo con estado: "EN_EVALUACION_FIBE", folioFibe: "FIBE-2026-0100", nivelDanoVivienda: "MAYOR_NO_HABITABLE" y auditoría persistida	APROBADO	09/12/2026 20:41	13/12/2026 19:46	fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71)
CP-H71-API-02	Normalización de folioFibe (trim + mayúsculas) y reutilización automática de nivelCompromisoVivienda preliminar	Funcional / Negocio	Schema / API / BD	Alta	Caso AS-H71-0001 (ASIGNADO) con detalles_evaluacion.nivelCompromisoVivienda = "MODERADO" y nivel_dano_vivienda = NULL	PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe con {"folioFibe":" fibe-2026-0099 ","personasAfectadas":4,"observacionesSociales":"Familia evaluada en terreno."}	HTTP 200 OK normalizando folioFibe a "FIBE-2026-0099" y heredando nivelDanoVivienda: "MODERADO"	HTTP 200 OK retornando folioFibe: "FIBE-2026-0099", nivelDanoVivienda: "MODERADO" y campos eventoAtpId/asignadoPor/asignadoEn	APROBADO	09/12/2026 20:41	13/12/2026 19:46	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-03	Actualización de expediente ya en estado EN_EVALUACION_FIBE conservando su mismo folio y auditoría inicial	Funcional / Negocio	API / BD (E2E)	Alta	Caso AS-H71-0003 en estado EN_EVALUACION_FIBE con folio FIBE-2026-0001	PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000003/fibe con {"folioFibe":"FIBE-2026-0001","personasAfectadas":6,"nivelDanoVivienda":"MODERADO","observacionesSociales":"Actualización tras segunda visita social."}	HTTP 200 OK permitiendo mantener el propio folio (id <> eventoId) y preservando fibeRegistradaEn/fibeRegistradaPorId originales	HTTP 200 OK actualizando personasAfectadas: 6, nivelDanoVivienda: "MODERADO" y preservando fibe_registrada_en original mientras actualiza actualizado_en	APROBADO	09/12/2026 20:42	13/12/2026 19:46	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-04	Validación de unicidad de folio_fibe rechazando duplicado insensible a mayúsculas y espacios (409 Conflict)	Negocio / Integridad	Repositorio / API / BD	Crítica	Caso AS-H71-0003 con folio FIBE-2026-0001 activo	PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe con {"folioFibe":" fibe-2026-0001 "}	HTTP 409 Conflict indicando que el folio ya existe en otro expediente (AS-H71-0003)	HTTP 409 Conflict: {"message":"El folio FIBE FIBE-2026-0001 ya se encuentra registrado en otro expediente (AS-H71-0003)."}	APROBADO	09/12/2026 20:42	13/12/2026 19:45	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-05	Control de concurrencia real ante peticiones simultáneas con mismo folioFibe mediante índice único parcial	Concurrencia / ACID	API / PostgreSQL	Crítica	Casos AS-H71-0001 y AS-H71-0002 en estado ASIGNADO sin folio tras reset seed:h71	Dos peticiones PATCH paralelas sobre AS-H71-0001 y AS-H71-0002 con {"folioFibe":"FIBE-RACE-2026"}	Exactamente una petición exitosa (200 OK) y la colisión concurrente capturada (23505 -> 409 Conflict), sin 500	Petición 2 retornó 200 OK (AS-H71-0002) y Petición 1 retornó 409 Conflict: "El folio FIBE FIBE-RACE-2026 ya se encuentra registrado en otro expediente."	APROBADO	09/12/2026 20:42	13/12/2026 19:46	feat(db): agregar migracion 047 con campos FIBE, auditoria y permiso asistencia_social:fibe:gestionar (HU-71)
CP-H71-API-06	Denegación con HTTP 401 Unauthorized ante ausencia de cabecera Authorization o token JWT inválido	Seguridad / Auth	API / AuthGuard	Crítica	Servidor activo en :3099	PATCH sin headers y con Authorization: Bearer token-invalido-123	HTTP 401 Unauthorized en ambos casos	HTTP 401 Unauthorized en ambos escenarios (Se requiere cabecera de autenticación Authorization: Bearer <token>. / Token de sesión inválido o expirado.)	APROBADO	09/12/2026 20:41	13/12/2026 19:45	fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71)
CP-H71-API-07	Denegación con HTTP 401 Unauthorized cuando un usuario con JWT válido está desactivado (activo = false)	Seguridad / Auth	Auth / API	Alta	Usuario asistente.inactivo@valdivia.cl (activo = false) con JWT firmado	PATCH con token JWT del usuario inactivo	HTTP 401 Unauthorized rechazando usuarios inactivos en verificarPermiso	HTTP 401 Unauthorized: {"message":"El usuario especificado se encuentra inactivo en la institución."}	APROBADO	09/12/2026 20:42	13/12/2026 19:45	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-08	Control de acceso RBAC exigiendo permiso asistencia_social:fibe:gestionar (403 Encargado / 200 Asistente Social y Admin)	Seguridad / RBAC	API / AuthService	Crítica	Usuarios encargado@valdivia.cl (sin permiso), asistente.social@valdivia.cl (con permiso) y admin@valdivia.cl	PATCH con token de ENCARGADO vs tokens de ASISTENTE_SOCIAL y ADMIN	403 Forbidden para ENCARGADO; acceso concedido (200 OK) para ASISTENTE_SOCIAL asignado y ADMIN	ENCARGADO recibe 403 Forbidden (No cuenta con el permiso requerido: asistencia_social:fibe:gestionar); ASISTENTE_SOCIAL y ADMIN obtienen 200 OK	APROBADO	09/12/2026 20:41	13/12/2026 19:46	fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71)
CP-H71-API-09	Rechazo con HTTP 400 Bad Request ante UUID de ruta inválido o JSON malformado	Validación / Contrato	Route Handler	Media	Usuario autenticado con permiso asistencia_social:fibe:gestionar	PATCH .../no-es-uuid/fibe y PATCH .../{id}/fibe con cuerpo "{bad-json"	HTTP 400 Bad Request detallando UUID inválido y JSON malformado	HTTP 400 Bad Request en ambos casos con mensajes estructurados	APROBADO	09/12/2026 20:41	13/12/2026 19:45	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-10	Rechazo en esquema Zod ante folioFibe vacío/espacios, solo guiones, caracteres inválidos o personasAfectadas fuera de rango	Validación (Zod)	Unitaria / Schema	Alta	Esquema RegistrarFichaFibeInputSchema	{ folioFibe: "   " }, { folioFibe: "---" }, { folioFibe: "FIBE 2026!" }, { folioFibe: "FIBE-1", personasAfectadas: 0 / -1 / 5001 / 99999999999 / "" / null / true }	Lanzamiento de ZodError rechazando folios inválidos y valores fuera de [1,5000] o no numéricos	11/11 pruebas en asistencia-social-fibe.test.ts aprueban rechazando todos los casos inválidos	APROBADO	09/12/2026 20:44	13/12/2026 19:42	fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71)
CP-H71-API-11	Respuesta HTTP 404 Not Found cuando el identificador de evento no existe o fue eliminado lógicamente	Manejo de Errores	Repositorio / API	Alta	UUID válido inexistente en evento_asistencia_social	PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-999999999999/fibe	HTTP 404 Not Found: "El evento de asistencia social especificado no existe."	HTTP 404 Not Found retornado con el mensaje esperado	APROBADO	09/12/2026 20:41	13/12/2026 19:45	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-12	Bloqueo con HTTP 409 Conflict para eventos en estado PENDIENTE (AS-H71-0004) o FINALIZADO (AS-H71-0005)	Regla de Negocio	Repositorio / API	Crítica	Casos AS-H71-0004 (PENDIENTE) y AS-H71-0005 (FINALIZADO)	PATCH con {"folioFibe":"FIBE-2026-0404"} sobre AS-H71-0004 (ADMIN) y {"folioFibe":"FIBE-2026-0505"} sobre AS-H71-0005	HTTP 409 Conflict impidiendo captura FIBE fuera de ASIGNADO o EN_EVALUACION_FIBE	HTTP 409 Conflict en ambos casos detallando el estado actual no editable	APROBADO	09/12/2026 20:42	13/12/2026 19:45	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-13	Inserción automática de hito REGISTRO_FICHA_FIBE en mision_hito cuando el caso deriva de un incidente	Trazabilidad / ICS	Repositorio / BD	Alta	Incidente INC-QA-H71-01 con misión MIS-QA-H71-01 vinculado al caso AS-H71-INC-01	PATCH sobre 77100000-0000-4000-8000-000000000103 con {"folioFibe":"FIBE-INC-2026-01","personasAfectadas":3,"nivelDanoVivienda":"MODERADO"}	Inserción atómica en mision_hito con hito = 'REGISTRO_FICHA_FIBE' y metadatos del folio	Verificado en PostgreSQL fila en mision_hito con hito: "REGISTRO_FICHA_FIBE", folioFibe: "FIBE-INC-2026-01", registrado_por_id y asignadoPor correcto	APROBADO	09/12/2026 20:42	13/12/2026 19:46	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-14	Exposición de campos FIBE y contratos de develop en GET /api/eventos-atp/asistencia-social y exclusión de DIDECO	Contrato / Negocio	API / Docs	Media	Casos actualizados tras registro FIBE y revisión de diff contra origin/develop	GET /api/eventos-atp/asistencia-social?pagina=1&limite=10 y git diff origin/develop...HEAD | grep -i dideco	Listado expone folioFibe, nivelDanoVivienda, observacionesFibe, fibeRegistradaEn, fibeRegistradaPorId, eventoAtpId, asignadoPor, asignadoEn; 0 lógica DIDECO	Listado HTTP 200 expone los campos FIBE y contratos de develop; única mención a DIDECO es exclusión documental explícita en docs/api/eventos-atp.md	APROBADO	09/12/2026 20:42	13/12/2026 19:46	docs(api): documentar endpoint PATCH /api/eventos-atp/asistencia-social/{id}/fibe (HU-71)
CP-H71-API-15	Idempotencia DDL (up/down) de migración 047_evento_asistencia_social_fibe.ts y ejecución de seed:h71 (--clean)	Base de Datos	Migración / Seed	Alta	PostgreSQL 16 + PostGIS limpio (sgrai_qa_test) en puerto 5001	npm run db:migrate, incremental 047 tras 087, npm run seed:h71, npm run seed:h71 -- --clean, y down() -> up() -> up()	Migraciones (70), seed alineado (MAYOR_NO_HABITABLE), limpieza y rollback/reaplicación DDL ejecutan sin errores	70/70 migraciones aplicadas, incremental tras 087 limpio, seed:h71 y --clean limpios, down + doble up de 047 ejecutados sin error	APROBADO	09/12/2026 20:43	13/12/2026 19:44	chore(seed): alinear texto de observaciones FIBE en seed-h71
CP-H71-API-16	Suite automatizada Vitest, chequeo estático TypeScript, ESLint y compilación de producción Next.js	Regresión / Build	Unitaria / CI	Alta	Dependencias instaladas en sgrai-api tras integración con develop	npm test -- --run, npm test -- --run -t "HU-71", npx next typegen && npx tsc --noEmit, npx eslint ..., npm run build	100% suites verdes, 0 errores TypeScript/ESLint y build exitoso	188/188 archivos (1714/1714 tests), 21/21 focalizados -t "HU-71", 22/22 HU-71 + OpenAPI, 0 errores tsc/eslint, next build genera 34/34 páginas	APROBADO	09/12/2026 20:44	13/12/2026 19:43	fix(eventos-atp): resolver observaciones QA BUG-H71-API-01 a BUG-H71-API-05 (HU-71)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables (Re-Test 13/12/2026)

### 5.1 Pruebas Automatizadas (Vitest), Análisis Estático y Build

#### 5.1.1 Suite Focalizada de HU-71 mediante Filtro `-t`
```bash
npm test -- --run -t "HU-71"
```

**Salida de Consola:**
```text
 ✓ src/lib/db/migrations/__tests__/047_evento_asistencia_social_fibe.test.ts (2 tests)
 ✓ src/modules/eventos-atp/__tests__/asistencia-social-fibe.test.ts (11 tests)
 ✓ src/app/api/eventos-atp/asistencia-social/[id]/fibe/__tests__/route.test.ts (8 tests)

 Test Files  3 passed | 185 skipped (188)
      Tests  21 passed | 1693 skipped (1714)
```

#### 5.1.2 Ejecución Directa de Archivos de Prueba HU-71 y OpenAPI
```bash
npx vitest run \
  src/lib/db/migrations/__tests__/047_evento_asistencia_social_fibe.test.ts \
  src/modules/eventos-atp/__tests__/asistencia-social-fibe.test.ts \
  src/app/api/eventos-atp/asistencia-social/\[id\]/fibe/__tests__/route.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
```

**Salida de Consola:**
```text
 RUN  v3.2.7 /home/ds2fery/Documentos/Proyecto/sgrai-uach/api

 ✓ src/lib/db/migrations/__tests__/047_evento_asistencia_social_fibe.test.ts (2 tests) 29ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social-fibe.test.ts (11 tests) 119ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 804ms
 ✓ src/app/api/eventos-atp/asistencia-social/[id]/fibe/__tests__/route.test.ts (8 tests) 696ms

 Test Files  4 passed (4)
      Tests  22 passed (22)
```

#### 5.1.3 Suite Completa, TypeScript, ESLint y Build de Producción
```bash
npx next typegen && npx tsc --noEmit
npx eslint src/app/api/eventos-atp/asistencia-social/\[id\]/fibe/route.ts src/app/api/eventos-atp/asistencia-social/\[id\]/fibe/__tests__/route.test.ts src/lib/db/migrations/047_evento_asistencia_social_fibe.ts src/lib/db/migrations/__tests__/047_evento_asistencia_social_fibe.test.ts src/lib/db/types.ts src/lib/openapi/index.ts src/modules/eventos-atp/__tests__/asistencia-social-fibe.test.ts src/modules/eventos-atp/asistencia-social.repository.ts src/modules/eventos-atp/asistencia-social.schema.ts src/modules/eventos-atp/asistencia-social.service.ts src/modules/seguridad/permisos.constants.ts scripts/seed-h71.ts
npm test -- --run
npm run build
```

**Salida de Consola:**
```text
✓ Types generated successfully (0 errores tsc / 0 errores eslint)
 Test Files  188 passed (188)
      Tests  1714 passed (1714)
▲ Next.js 16.3.4 (Turbopack) — Compiled successfully in 5.3s (34/34 static pages)
```

#### 5.1.4 Auditoría de Convergencia Git contra `origin/develop` (`BUG-H71-API-03`)
```bash
git rev-list --left-right --count origin/develop...HEAD
git merge-tree --write-tree origin/develop HEAD
git diff origin/develop...HEAD -- src/lib/socket/
```

**Salida de Consola:**
```text
0	10
2354ac0479a77ef5993697f4da9a83333ff74152
(sin diferencias en src/lib/socket/)
```

---

### 5.2 Setup Limpio e Incremental de Base de Datos, Migración `047` y Fixture `seed:h71`

```bash
psql "postgresql://sgrai:sgrai_dev@localhost:5001/postgres" -c "DROP DATABASE IF EXISTS sgrai_qa_test;" -c "CREATE DATABASE sgrai_qa_test;"
export DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_test"
npm run db:migrate
npm run seed:h71
npm run seed:h71 -- --clean
npm run seed:h71
```

**Salida de Consola:**
```text
[OK] Migración Kysely ejecutada con éxito: "047_evento_asistencia_social_fibe"
...
[OK] Migración Kysely ejecutada con éxito: "099_cuadrilla_ultima_ubicacion"
Todas las migraciones se completaron correctamente. (70 migraciones aplicadas)
[seed:h71] Fixture HU-71 sembrado exitosamente:
  - Usuarios (clave dev: Valdivia2026!):
    * asistente.social@valdivia.cl (00000000-0000-4000-8000-000000000019) [con asistencia_social:fibe:gestionar]
    * admin@valdivia.cl            (00000000-0000-4000-8000-000000000001) [con asistencia_social:fibe:gestionar]
    * encargado@valdivia.cl        (00000000-0000-4000-8000-000000000003) [sin asistencia_social:fibe:gestionar]
  - Casos en evento_asistencia_social:
    * AS-H71-0001 -> ASIGNADO (con detalles_evaluacion MODERADO, 4 personas)
    * AS-H71-0002 -> ASIGNADO (sin detalles_evaluacion, 2 personas)
    * AS-H71-0003 -> EN_EVALUACION_FIBE (folio FIBE-2026-0001, MAYOR_NO_HABITABLE)
    * AS-H71-0004 -> PENDIENTE (sin asignar)
    * AS-H71-0005 -> FINALIZADO (folio FIBE-2026-0002, LEVE)
```

---

### 5.3 Pruebas Replicables de Contrato HTTP mediante `cURL` (Re-Test)

#### Autenticación Previa (`POST /api/seguridad/login`)
```bash
TOKEN_AS1=$(curl -s -X POST "http://localhost:3099/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"asistente.social@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.data?.token||"");')

TOKEN_AS2=$(curl -s -X POST "http://localhost:3099/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"asistente.social2@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.data?.token||"");')

TOKEN_ADMIN=$(curl -s -X POST "http://localhost:3099/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"admin@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.data?.token||"");')

TOKEN_ENC=$(curl -s -X POST "http://localhost:3099/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.data?.token||"");')
```

#### Caso 1: Aceptación de `DESTRUCCION_TOTAL`, `MAYOR_NO_HABITABLE` y Rechazo de Valores Legados (`BUG-H71-API-01`)
```bash
curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-QA-DEST-01","personasAfectadas":1,"nivelDanoVivienda":"DESTRUCCION_TOTAL","observacionesSociales":"Vivienda con destrucción total."}'

curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-2026-0100","personasAfectadas":5000,"nivelDanoVivienda":"MAYOR_NO_HABITABLE","observacionesSociales":"Vivienda con daño mayor no habitable."}'

curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-OLD-ENUM-1","nivelDanoVivienda":"GRAVE_INHABITABLE"}'
```

**Respuestas HTTP/JSON:**
```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Ficha FIBE registrada exitosamente en el expediente de asistencia social.","data":{"id":"77100000-0000-4000-8000-000000000001","codigo":"AS-H71-0001","personasAfectadas":1,"estado":"EN_EVALUACION_FIBE","eventoAtpId":null,"folioFibe":"FIBE-QA-DEST-01","nivelDanoVivienda":"DESTRUCCION_TOTAL","observacionesFibe":"Vivienda con destrucción total.","asignadoPor":null,"asignadoEn":null}}
```
```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Ficha FIBE registrada exitosamente en el expediente de asistencia social.","data":{"id":"77100000-0000-4000-8000-000000000002","codigo":"AS-H71-0002","personasAfectadas":5000,"estado":"EN_EVALUACION_FIBE","folioFibe":"FIBE-2026-0100","nivelDanoVivienda":"MAYOR_NO_HABITABLE","observacionesFibe":"Vivienda con daño mayor no habitable."}}
```
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Datos de Ficha FIBE inválidos.","errors":[{"campo":"nivelDanoVivienda","mensaje":"Invalid option: expected one of \"LEVE\"|\"MODERADO\"|\"MAYOR_NO_HABITABLE\"|\"DESTRUCCION_TOTAL\""}]}
```

#### Caso 2: Bloqueo de Escalamiento Horizontal y Bypass de Administrador (`BUG-H71-API-02`)
```bash
curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_AS2" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-SEC-HIJACK-01","nivelDanoVivienda":"LEVE"}'

curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe" \
  -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-2026-0100","personasAfectadas":2,"nivelDanoVivienda":"MODERADO","observacionesSociales":"Ajuste administrativo DGRD."}'
```

**Respuestas HTTP/JSON:**
```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"No está autorizado para registrar la Ficha FIBE de un caso asignado a otro profesional."}
```
```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Ficha FIBE registrada exitosamente en el expediente de asistencia social.","data":{"id":"77100000-0000-4000-8000-000000000002","codigo":"AS-H71-0002","personasAfectadas":2,"estado":"EN_EVALUACION_FIBE","folioFibe":"FIBE-2026-0100","nivelDanoVivienda":"MODERADO","observacionesFibe":"Ajuste administrativo DGRD."}}
```

#### Caso 3: Rechazo Controlado de Overflow `INTEGER`, `""`/`null`/`true`/`[]` y Folio `"---"` (`BUG-H71-API-04`)
```bash
curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-QA-OVERFLOW","personasAfectadas":99999999999,"nivelDanoVivienda":"MODERADO"}'

curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-QA-NULL","personasAfectadas":null}'

curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"---","personasAfectadas":2}'
```

**Respuestas HTTP/JSON:**
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Datos de Ficha FIBE inválidos.","errors":[{"campo":"personasAfectadas","mensaje":"La cantidad de integrantes familiares evaluados excede el máximo permitido"}]}
```
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Datos de Ficha FIBE inválidos.","errors":[{"campo":"personasAfectadas","mensaje":"Invalid input: expected number, received NaN"}]}
```
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Datos de Ficha FIBE inválidos.","errors":[{"campo":"folioFibe","mensaje":"El folio oficial de Ficha FIBE debe ser alfanumérico (contener letras o números; se permiten guiones)"}]}
```

#### Caso 4: Autenticación Exclusiva Bearer en OpenAPI y `401` (`BUG-H71-API-05`) y RBAC (`CP-H71-API-08`)
```bash
curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "X-User-Id: 00000000-0000-4000-8000-000000000019" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-QA-001"}'

curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-QA-001"}'
```

**Respuestas HTTP/JSON:**
```http
HTTP/1.1 401 Unauthorized
content-type: application/json

{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```
```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"No cuenta con el permiso requerido: asistencia_social:fibe:gestionar"}
```

#### Caso 5: Herencia Preliminar (`CP-H71-API-02`), Hito `REGISTRO_FICHA_FIBE` (`CP-H71-API-13`) y Concurrencia Real (`CP-H71-API-05`)
```bash
curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":" fibe-2026-0099 ","personasAfectadas":4,"observacionesSociales":"Familia evaluada en terreno."}'

npm run seed:h71 >/dev/null
curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" -H "Content-Type: application/json" -d '{"folioFibe":"FIBE-RACE-2026"}' > /tmp/qa_race1.out &
curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" -H "Content-Type: application/json" -d '{"folioFibe":"FIBE-RACE-2026"}' > /tmp/qa_race2.out &
wait
```

**Respuestas Obtenidas:**
```text
--- Peticion 1 (AS-H71-0001) ---
{"message":"El folio FIBE FIBE-RACE-2026 ya se encuentra registrado en otro expediente."}
HTTP_STATUS:409
--- Peticion 2 (AS-H71-0002) ---
{"message":"Ficha FIBE registrada exitosamente en el expediente de asistencia social.","data":{"id":"77100000-0000-4000-8000-000000000002","codigo":"AS-H71-0002","personasAfectadas":2,"estado":"EN_EVALUACION_FIBE","folioFibe":"FIBE-RACE-2026",...}}
HTTP_STATUS:200
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos de Prueba y Defectos Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** En la consola de Asistencia Social (`/gestion/asistente-social`), los casos asignados deben presentar la acción 'Registrar Ficha FIBE'. | `CP-H71-API-14`, `CP-H71-API-16`, `BUG-H71-API-02`, `BUG-H71-API-05` | 🟢 **CUMPLIDO** | `sgrai-api` expone `PATCH /api/eventos-atp/asistencia-social/{id}/fibe` y los campos FIBE + contratos `develop` en `GET /api/eventos-atp/asistencia-social`, con validación de pertenencia (`asistente_social_id` o `Administrador`) y OpenAPI alineado exclusivamente a `BearerAuth`. |
| **CA-2:** El formulario debe capturar: Folio oficial de Ficha FIBE (`folio_fibe`, obligatorio, formato alfanumérico), Cantidad de integrantes familiares evaluados (`personas_afectadas`), Nivel de daño en vivienda (Leve, Moderado, Mayor no habitable, Destrucción total) y Observaciones sociales de la emergencia. | `CP-H71-API-02`, `CP-H71-API-10`, `BUG-H71-API-01`, `BUG-H71-API-04` | 🟢 **CUMPLIDO** | `RegistrarFichaFibeInputSchema` acepta exclusivamente los cuatro niveles oficiales CA-2 (`LEVE`, `MODERADO`, `MAYOR_NO_HABITABLE`, `DESTRUCCION_TOTAL`), normaliza `folioFibe` exigiendo carácter alfanumérico, valida `personasAfectadas` entero `[1, 5000]` sin coerción silenciosa de `""`/`null`/booleanos, y mapea herencia preliminar `GRAVE_INHABITABLE → MAYOR_NO_HABITABLE`. |
| **CA-3:** Al guardar, el registro en `evento_asistencia_social` debe actualizarse y transicionar a estado `EN_EVALUACION_FIBE`. | `CP-H71-API-01`, `CP-H71-API-03`, `CP-H71-API-12`, `CP-H71-API-13`, `BUG-H71-API-03` | 🟢 **CUMPLIDO** | Transición atómica en PostgreSQL a `EN_EVALUACION_FIBE`, auditoría `fibe_registrada_*` / `actualizado_*`, inserción de hito `REGISTRO_FICHA_FIBE`, emisión WebSocket resiliente (`try/catch`) sin broadcast global y rama sincronizada al día con `origin/develop`. |
| **CA-4:** Se debe validar que el `folio_fibe` sea único en el sistema para evitar duplicidad de registros. | `CP-H71-API-04`, `CP-H71-API-05`, `CP-H71-API-15` | 🟢 **CUMPLIDO** | Validación previa en transacción (`UPPER(TRIM(folio_fibe))`) más índice único parcial `uq_evento_asistencia_social_folio_fibe` capturando `SQLSTATE 23505` como `409 Conflict` incluso bajo peticiones simultáneas concurrentes. |
| **CA-5:** El endpoint `PATCH /api/eventos-atp/asistencia-social/{id}/fibe` debe exigir permiso `asistencia_social:fibe:gestionar`. | `CP-H71-API-06`, `CP-H71-API-07`, `CP-H71-API-08`, `BUG-H71-API-02` | 🟢 **CUMPLIDO** | Exige token JWT válido de usuario activo (`401`), permiso RBAC `asistencia_social:fibe:gestionar` (`403` para `ENCARGADO`) y pertenencia del caso asignado al profesional autenticado o rol `Administrador`. |

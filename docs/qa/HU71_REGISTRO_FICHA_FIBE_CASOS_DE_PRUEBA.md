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
> **Estado de Certificación:** 🔴 **RECHAZADO EN CODE REVIEW (`Changes Requested` — 5 Defectos Reales Abiertos)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se ejecutó la auditoría técnica integral sobre la rama `feature/H71-registro-ficha-fibe` del repositorio `sgrai-api`, abarcando inspección de código fuente, verificación de divergencia respecto a `origin/develop`, validación de migraciones y base de datos en instancia PostgreSQL 16 + PostGIS limpia (`sgrai_qa_test`), ejecución de fixture `seed:h71`, batería automatizada Vitest, análisis estático (`tsc --noEmit`, ESLint), compilación productiva (`next build`) y pruebas funcionales HTTP reales mediante `cURL` contra el servidor en ejecución.

Durante la auditoría se identificaron **5 defectos reales** (**3 críticos**, **1 alto** y **1 medio**) que impiden la aprobación del Pull Request para integración en `develop`:

1. **Incumplimiento de Criterio de Aceptación CA-2 en niveles de daño (`BUG-H71-API-01` — Crítica):** El esquema `RegistrarFichaFibeInputSchema` reutiliza `NivelCompromisoViviendaSchema` (`SIN_DANO`, `LEVE`, `MODERADO`, `GRAVE_INHABITABLE`) en lugar de contemplar el catálogo exigido por CA-2 (*Leve, Moderado, Mayor no habitable, Destrucción total*). Al enviar `"DESTRUCCION_TOTAL"` o `"MAYOR_NO_HABITABLE"`, el endpoint rechaza la operación con `HTTP 400 Bad Request`.
2. **Brecha de seguridad RBAC por omisión de pertenencia (`BUG-H71-API-02` — Crítica):** `registrarFichaFibeRepo` no proyecta ni valida `evento.asistente_social_id`, permitiendo que un usuario con rol `ASISTENTE_SOCIAL` modifique o registre la Ficha FIBE de un expediente asignado exclusivamente a otro profesional (`HTTP 200 OK` observado en prueba real entre dos asistentes sociales).
3. **Desfase severo de 299 commits contra `develop`, colisión de secuencia en migración `047` y regresión en Socket/contratos (`BUG-H71-API-03` — Crítica):** La rama fue abierta desde un ancestro antiguo de `feature/h25`, quedando 299 commits por detrás de `origin/develop`. La migración `047_evento_asistencia_social_fibe.ts` queda fuera de secuencia respecto a `087`/`088`/`099` de `develop`, el esquema de respuesta omite campos vigentes en `develop` (`eventoAtpId`, `asignadoPor`, `asignadoEn`), se arrastra emisión Socket global sin aislamiento de salas en `src/lib/socket/index.ts`, y `registrarFichaFibeService` no protege `emitirAsistenciaSocialActualizada` con `try/catch`.
4. **Fallo de robustez `HTTP 500` y coerción silenciosa a `0` en `personasAfectadas`, más folio `"---"` (`BUG-H71-API-04` — Alta):** `z.coerce.number()` en `personasAfectadas` convierte `""` y `null` a `0` (sobrescribiendo la dotación real en base de datos), carece de límite máximo para `INTEGER` en PostgreSQL provocando `HTTP 500 Internal Server Error` con `99999999999`, y el regex `/^[A-Za-z0-9-]+$/` admite `"---"` como folio válido.
5. **Contradicción de autenticación con cabecera `X-User-Id` en `route.ts` y OpenAPI (`BUG-H71-API-05` — Media):** Tanto la respuesta `401` de `route.ts` como `src/lib/openapi/index.ts` declaran soporte de `X-User-Id`, pero `extraerUsuarioId` únicamente acepta `Authorization: Bearer <token>`, rechazando con `401 Unauthorized` las peticiones que siguen la documentación OpenAPI.

### 1.1 Métricas Consolidadas de Auditoría

| Métrica de Calidad | Resultado Auditoría Inicial (09/12/2026) | Estado / Observaciones |
|---|:---:|---|
| **Total de Registros en Matriz** | **21** | 5 defectos abiertos (`BUG-H71-API-01` a `05`) + 16 casos verificados (`CP-H71-API-01` a `16`) |
| **Casos Aprobados (`APROBADO`)** | **16** | Flujo base, unicidad concurrente, `mision_hito`, RBAC de rol y auditoría verificados |
| **Defectos Abiertos (`ABIERTO`)** | **5** | 3 Críticos, 1 Alto, 1 Medio (bloquean merge) |
| **Tasa de Aprobación (% Pass)** | **76.2%** | Rechazado (`Changes Requested`) |
| **Suite Focalizada HU-71 (`npm test -- --run -t "HU-71"`)** | **3/3 archivos (`19/19` tests)** | Con mocks de repositorio, auth y socket (`route.test.ts` 8, `asistencia-social-fibe.test.ts` 9, `047...test.ts` 2) |
| **Suite Directa HU-71 + OpenAPI (`npx vitest run ...`)** | **4/4 archivos (`20/20` tests)** | Incluye `src/app/openapi.json/__tests__/route.test.ts` |
| **Suite Completa del Repositorio (`npm test -- --run`)** | **117/117 archivos (`1133/1133` tests)** | 0 fallidos en rama aislada (sin integración de `develop`) |
| **Chequeo de Tipos (`npx next typegen && npx tsc --noEmit`)** | **0 errores** | Limpio tras depuración de caché `.next/dev` |
| **Linter (`npx eslint`) y Build (`npm run build`)** | **0 errores / `29/29` rutas** | Compilación Next.js 16.3.4 Turbopack exitosa |
| **Alineación con `origin/develop`** | 🔴 **299 commits por detrás** | Requiere merge/rebase de `develop` y renumeración de migración |

---

## 2. Registro Técnico de Defectos

### `BUG-H71-API-01`: Catálogo Incompleto e Incompatible de Nivel de Daño en Vivienda (`DESTRUCCION_TOTAL` y `MAYOR_NO_HABITABLE` Ausentes — Incumplimiento CA-2)
* **Severidad:** **CRÍTICA** (Incumplimiento de Criterio de Aceptación CA-2 / Bloqueo de Integración Frontend).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/modules/eventos-atp/asistencia-social.schema.ts` (líneas 29, 360, 610)
  * `src/modules/eventos-atp/asistencia-social.repository.ts` (líneas 1202–1207, 1311–1315)
  * `src/modules/eventos-atp/asistencia-social.service.ts` (líneas 303–308)
  * `docs/api/eventos-atp.md` (línea 1313)
* **Descripción:**
  El Criterio de Aceptación CA-2 establece explícitamente cuatro niveles oficiales de daño en vivienda para la Ficha FIBE: **Leve**, **Moderado**, **Mayor no habitable** y **Destrucción total**. Sin embargo, el esquema `RegistrarFichaFibeInputSchema` reutiliza `NivelCompromisoViviendaSchema` (el catálogo preliminar de patrullas de H38/H39: `SIN_DANO`, `LEVE`, `MODERADO`, `GRAVE_INHABITABLE`), omitiendo **`DESTRUCCION_TOTAL`** y el código **`MAYOR_NO_HABITABLE`**.
* **Pasos para Reproducir:**
  1. Autenticarse como Asistente Social (`asistente.social@valdivia.cl`) vía `POST /api/seguridad/login`.
  2. Enviar `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe` con `{"folioFibe":"FIBE-QA-DEST-01","personasAfectadas":4,"nivelDanoVivienda":"DESTRUCCION_TOTAL","observacionesSociales":"Vivienda colapsada."}` (o con `"MAYOR_NO_HABITABLE"`).
* **Comportamiento Actual:**
  El endpoint rechaza ambos valores con `HTTP 400 Bad Request`: `{"message":"Datos de Ficha FIBE inválidos.","errors":[{"campo":"nivelDanoVivienda","mensaje":"Invalid option: expected one of \"SIN_DANO\"|\"LEVE\"|\"MODERADO\"|\"GRAVE_INHABITABLE\""}]}`.
* **Comportamiento Esperado:**
  El endpoint debe aceptar los cuatro valores oficiales de la Ficha FIBE definidos en CA-2 (`LEVE`, `MODERADO`, `MAYOR_NO_HABITABLE`, `DESTRUCCION_TOTAL`), normalizando o manteniendo compatibilidad controlada al heredar valores preliminares desde `detalles_evaluacion.nivelCompromisoVivienda` (ej. mapear `GRAVE_INHABITABLE` → `MAYOR_NO_HABITABLE` cuando se omita en el primer registro, o admitir el catálogo FIBE completo en entrada/respuesta, OpenAPI y `docs/api/eventos-atp.md`).

---

### `BUG-H71-API-02`: Omisión de Validación de Pertenencia del Caso Social (`asistente_social_id`) en `registrarFichaFibeRepo` (Escalamiento Horizontal de Privilegios)
* **Severidad:** **CRÍTICA** (Seguridad RBAC / Integridad Operativa de Expedientes FIBE).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/modules/eventos-atp/asistencia-social.service.ts` (líneas 631–650)
  * `src/modules/eventos-atp/asistencia-social.repository.ts` (líneas 1182–1189, 1251–1286)
* **Descripción:**
  Tanto la historia de usuario (*"para un caso social asignado"*) como CA-1 restringen la operación al profesional asignado al expediente (o a un Administrador). Sin embargo, `registrarFichaFibeService` únicamente verifica el permiso general `asistencia_social:fibe:gestionar` mediante `verificarPermiso`, y `registrarFichaFibeRepo` ni siquiera selecciona `asistente_social_id` en el `SELECT ... FOR UPDATE`, omitiendo toda validación de pertenencia (`evento.asistente_social_id === usuario.id`).
* **Pasos para Reproducir:**
  1. Disponer del caso `AS-H71-0001` (`77100000-0000-4000-8000-000000000001`) en estado `ASIGNADO` al usuario `00000000-0000-4000-8000-000000000019` (`asistente.social@valdivia.cl`).
  2. Autenticarse como un segundo usuario activo con rol `ASISTENTE_SOCIAL` (`asistente.social2@valdivia.cl`, ID `00000000-0000-4000-8000-000000000098`).
  3. Ejecutar `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe` con el token Bearer de `asistente.social2@valdivia.cl`.
* **Comportamiento Actual:**
  El sistema responde `HTTP 200 OK`, transiciona el caso ajeno a `EN_EVALUACION_FIBE` y sobrescribe `folio_fibe`, `nivel_dano_vivienda` y `fibe_registrada_por_id` con el UUID del usuario ajeno.
* **Comportamiento Esperado:**
  El servicio debe propagar `esAdmin: usuario.rol === "Administrador"` al repositorio, seleccionar `asistente_social_id` en la transacción y rechazar con `HTTP 403 Forbidden` cuando `!esAdmin && evento.asistente_social_id !== usuarioId`, protegiendo los expedientes asignados a terceros y los casos sin profesional asignado.

---

### `BUG-H71-API-03`: Desfase de 299 Commits Respecto a `develop`, Secuencia de Migración Obsoleta (`047`), Pérdida de Campos de Contrato y Emisión Socket No Resiliente
* **Severidad:** **CRÍTICA** (Integración Git / Migraciones Kysely / Contratos de API y Tiempo Real).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/lib/db/migrations/047_evento_asistencia_social_fibe.ts` y `src/lib/db/migrations/__tests__/047_evento_asistencia_social_fibe.test.ts`
  * `src/modules/eventos-atp/asistencia-social.schema.ts`, `asistencia-social.service.ts`, `asistencia-social.repository.ts`
  * `src/lib/db/types.ts`, `src/modules/seguridad/permisos.constants.ts`, `src/lib/openapi/index.ts`, `src/lib/socket/index.ts`
* **Descripción:**
  Al verificar el historial contra `origin/develop` (`git rev-list --left-right --count develop...HEAD`), la rama presenta **299 commits de desfase** por haber sido bifurcada desde una versión preliminar de `feature/h25`. Esto ocasiona cuatro incompatibilidades directas de integración:
  1. **Migración fuera de orden cronológico:** `develop` ya llega a `099_cuadrilla_ultima_ubicacion.ts`, incluyendo `087_evento_asistencia_social_auditoria_asignacion.ts` (que también introduce `actualizado_por_id` en `evento_asistencia_social`) y `088_reconciliar_asistente_social_en_mision.ts`. El prefijo `047` queda insertado en medio del historial histórico anterior a H25/H60/H75.
  2. **Conflictos y pérdida de contratos vigentes en `develop`:** En `develop`, `EventoAsistenciaSocialResponseSchema` y `mapearFilaEventoAsistenciaSocial` ya exponen `eventoAtpId`, `asignadoPor`, `asignadoEn` y reserva exclusiva de disponibilidad del asistente social (`estado_operativo = 'en_mision'`), ausentes en esta rama.
  3. **Regresión en aislamiento Socket.io:** La rama conserva la implementación previa de `emitirAsistenciaSocialActualizada` en `src/lib/socket/index.ts` con broadcast global `(io as any).emit(...)` y emisión en bucle por sala, ya corregida en `develop` mediante `io.to([...SALAS_ASISTENCIA_SOCIAL]).emit(...)`.
  4. **Emisión Socket sin manejo de excepciones:** En `registrarFichaFibeService` (línea 666), `emitirAsistenciaSocialActualizada(respuesta)` se invoca sin `try/catch`, a diferencia del patrón resiliente de `develop` en el mismo archivo, pudiendo abortar la respuesta `200 OK` post-commit si falla la inicialización o publicación síncrona del cliente Socket/Redis.
* **Pasos para Reproducir:**
  1. Ejecutar `git rev-list --left-right --count develop...HEAD` (`299 5`).
  2. Comparar `git ls-tree -r --name-only develop src/lib/db/migrations/` y `git diff HEAD..develop -- src/modules/eventos-atp/`.
* **Comportamiento Actual:**
  Rama desfasada con conflictos directos en 7 archivos compartidos y migración numerada como `047` cuando `develop` va en `099`.
* **Comportamiento Esperado:**
  Integrar `origin/develop` en `feature/H71-registro-ficha-fibe`, resolver conflictos preservando todos los contratos de `develop`, envolver `emitirAsistenciaSocialActualizada(respuesta)` en `try/catch`, y renumerar la migración (y su test) al siguiente correlativo disponible sobre `develop` (`100_evento_asistencia_social_fibe.ts`).

---

### `BUG-H71-API-04`: Coerción de `""`/`null` a `0` y Desbordamiento `HTTP 500` en `personasAfectadas`, más Aceptación de Folio `"---"`
* **Severidad:** **ALTA** (Validación de Datos / Estabilidad `HTTP 500` / Integridad de Expediente).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/modules/eventos-atp/asistencia-social.schema.ts` (líneas 585–609)
* **Descripción:**
  `RegistrarFichaFibeInputSchema` presenta tres defectos de validación en los campos de entrada:
  1. **Error `HTTP 500` por desbordamiento de `INTEGER`:** `personasAfectadas` define `z.coerce.number().int().min(0).optional()` sin cota máxima (`.max(...)`). Valores superiores a `2147483647` pasan Zod y provocan error SQL `22003` (`numeric value out of range`) en PostgreSQL, devolviendo `HTTP 500`.
  2. **Coerción silenciosa de `""` y `null` a `0`:** Por efecto de `z.coerce.number()`, enviar `"personasAfectadas": ""` o `"personasAfectadas": null` evalúa `Number("") === 0` y `Number(null) === 0`, sobrescribiendo el conteo previo del evento (`4` o `2` integrantes) con `0` y persistiendo en BD con `HTTP 200 OK`.
  3. **Folio sin caracteres alfanuméricos:** El regex `/^[A-Za-z0-9-]+$/` acepta cadenas compuestas exclusivamente por guiones como `"folioFibe": "---"`, infringiendo el formato alfanumérico requerido por CA-2.
* **Pasos para Reproducir:**
  1. Enviar `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe` con `{"folioFibe":"FIBE-QA-OVERFLOW","personasAfectadas":99999999999,"nivelDanoVivienda":"MODERADO"}`.
  2. Enviar `{"folioFibe":"---","personasAfectadas":null}` sobre `77100000-0000-4000-8000-000000000002`.
* **Comportamiento Actual:**
  El caso 1 responde `HTTP 500 Internal Server Error` (`"Error interno del servidor al registrar Ficha FIBE."`). El caso 2 responde `HTTP 200 OK`, persiste `folioFibe: "---"` y sobrescribe `personasAfectadas` de `2` a `0`.
* **Comportamiento Esperado:**
  Rechazar con `HTTP 400 Bad Request` valores no numéricos (`""`, `null`, booleanos), acotar `personasAfectadas` (ej. entero mínimo `1` y máximo `5000`, homologado con `FamiliaAfectadaInputSchema`) y exigir al menos un carácter alfanumérico en `folioFibe` (`/^(?=.*[A-Za-z0-9])[A-Za-z0-9-]+$/`).

---

### `BUG-H71-API-05`: Contradicción de Autenticación entre `route.ts` / OpenAPI (`X-User-Id`) y Guardia `extraerUsuarioId`
* **Severidad:** **MEDIA** (Contrato OpenAPI 3.0 / Consistencia de API).
* **Estado:** 🔴 **ABIERTO**
* **Archivos Afectados:**
  * `src/app/api/eventos-atp/asistencia-social/[id]/fibe/route.ts` (líneas 25–34)
  * `src/lib/openapi/index.ts` (líneas 2133–2145)
* **Descripción:**
  El guardia `extraerUsuarioId(req)` en `src/modules/seguridad/auth.guard.ts` valida únicamente la cabecera `Authorization: Bearer <token>`. No obstante, `route.ts` retorna `"Se requiere cabecera de autenticación Authorization: Bearer <token> o X-User-Id."` ante ausencia de sesión, y `src/lib/openapi/index.ts` declara el parámetro manual de cabecera `"x-user-id"` junto a `security: [{ BearerAuth: [] }]`.
* **Pasos para Reproducir:**
  1. Consultar `GET /openapi.json` en `paths['/api/eventos-atp/asistencia-social/{id}/fibe'].patch.parameters`.
  2. Invocar `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe` enviando únicamente `-H "X-User-Id: 00000000-0000-4000-8000-000000000019"` y cuerpo `{"folioFibe":"FIBE-QA-001"}`.
* **Comportamiento Actual:**
  El servidor responde `HTTP 401 Unauthorized` indicando `"Se requiere cabecera de autenticación Authorization: Bearer <token> o X-User-Id."`, pese a haber enviado `X-User-Id`.
* **Comportamiento Esperado:**
  Alinear el contrato OpenAPI y la respuesta `401` con el resto de rutas de `asistencia-social` en `develop`: declarar exclusivamente `security: [{ BearerAuth: [] }]` (sin parámetro manual `x-user-id` ni `authorization` en `request.headers`) y retornar `"Se requiere cabecera de autenticación Authorization: Bearer <token>."`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H71-API-01` | Validación de catálogo oficial CA-2 en `nivelDanoVivienda` (`DESTRUCCION_TOTAL` y `MAYOR_NO_HABITABLE`) | Validación / Contrato | Schema / API / BD | Crítica | Caso `AS-H71-0001` en estado `ASIGNADO` y token JWT de `asistente.social@valdivia.cl` | `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe` con `{"folioFibe":"FIBE-QA-DEST-01","personasAfectadas":4,"nivelDanoVivienda":"DESTRUCCION_TOTAL"}` y variante `"MAYOR_NO_HABITABLE"` | HTTP 200 OK aceptando los 4 niveles de CA-2 (`LEVE`, `MODERADO`, `MAYOR_NO_HABITABLE`, `DESTRUCCION_TOTAL`) | HTTP 400 Bad Request: `Invalid option` restringido a `SIN_DANO`, `LEVE`, `MODERADO`, `GRAVE_INHABITABLE` para ambos valores | ABIERTO | 09/12/2026 20:41 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H71-API-02` | Bloqueo de escalamiento horizontal cuando otro Asistente Social intenta registrar FIBE en caso asignado a tercero | Seguridad / RBAC | Repositorio / API | Crítica | Caso `AS-H71-0001` asignado a `00000000-0000-4000-8000-000000000019`; segundo usuario `ASISTENTE_SOCIAL` (`00000000-0000-4000-8000-000000000098`) | `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe` con token Bearer de `asistente.social2@valdivia.cl` y `{"folioFibe":"FIBE-SEC-HIJACK-01","nivelDanoVivienda":"LEVE"}` | HTTP 403 Forbidden impidiendo registrar/modificar FIBE de un expediente asignado a otro profesional | HTTP 200 OK: sobrescribe `folioFibe`, `nivelDanoVivienda` y `fibeRegistradaPorId` del expediente ajeno | ABIERTO | 09/12/2026 20:41 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H71-API-03` | Sincronización de rama con `develop`, secuencia de migración (`047` vs `099`), contratos vigentes y resiliencia Socket | Integración / BD / Tiempo Real | Git / Migración / Servicio | Crítica | Comparativa de `feature/H71-registro-ficha-fibe` frente a `origin/develop` | `git rev-list --left-right --count develop...HEAD`, `git ls-tree develop src/lib/db/migrations/`, `git diff HEAD..develop` | Rama actualizada con `develop`, migración >= 100 sin colisión con `087`/`088`, contratos `eventoAtpId`/`asignadoPor` y Socket con `try/catch` sin broadcast global | Desfase de 299 commits detrás de `develop`, migración en `047`, omisión de `eventoAtpId`/`asignadoPor`/`asignadoEn`, regresión en `socket/index.ts` y sin `try/catch` en `registrarFichaFibeService` | ABIERTO | 09/12/2026 20:35 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H71-API-04` | Validación de límites de `personasAfectadas` (evitando `500` y coerción de `""`/`null` a `0`) y formato estricto de `folioFibe` (rechazando `"---"`) | Validación / Robustez | Schema / API / BD | Alta | Caso `AS-H71-0001` (`personas_afectadas=4`) y `AS-H71-0002` (`personas_afectadas=2`) en estado `ASIGNADO` | Payloads `{"folioFibe":"FIBE-QA-OVERFLOW","personasAfectadas":99999999999,"nivelDanoVivienda":"MODERADO"}` y `{"folioFibe":"---","personasAfectadas":null}` | HTTP 400 Bad Request para entero fuera de rango, `null`/`""` en `personasAfectadas` y folio sin caracteres alfanuméricos `"---"` | `99999999999` provoca HTTP 500 Internal Server Error; `""`/`null` y `"---"` responden HTTP 200 OK sobrescribiendo `personasAfectadas` a `0` y guardando `folioFibe: "---"` | ABIERTO | 09/12/2026 20:41 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H71-API-05` | Coherencia entre especificación OpenAPI, mensaje `401` de `route.ts` y soporte real de cabecera `X-User-Id` | Contrato / Auth | Route / OpenAPI | Media | Servidor activo y ruta registrada en `src/lib/openapi/index.ts` | `GET /openapi.json` y `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe` con `-H "X-User-Id: 00000000-0000-4000-8000-000000000019"` sin Bearer | Contrato OpenAPI y respuesta `401` coherentes exclusivamente con `BearerAuth`, sin anunciar cabecera `X-User-Id` no soportada | OpenAPI declara parámetro `x-user-id` y respuesta `401` solicita `"Authorization: Bearer <token> o X-User-Id."`, rechazando la petición con `X-User-Id` con HTTP 401 | ABIERTO | 09/12/2026 20:41 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H71-API-01` | Registro exitoso (`200 OK`) de Ficha FIBE en caso `ASIGNADO` con transición a `EN_EVALUACION_FIBE` y auditoría | Funcional | API / BD (E2E) | Crítica | Caso `AS-H71-0002` en estado `ASIGNADO` con `asistente.social@valdivia.cl` | `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe` con `{"folioFibe":"FIBE-2026-0100","personasAfectadas":2,"nivelDanoVivienda":"GRAVE_INHABITABLE","observacionesSociales":"Vivienda con daño estructural mayor."}` | HTTP 200 OK, `estado = EN_EVALUACION_FIBE`, auditoría `fibeRegistradaEn`, `fibeRegistradaPorId` y `actualizadoPorId` persistidas | HTTP 200 OK retornando DTO completo con `estado: "EN_EVALUACION_FIBE"`, `folioFibe: "FIBE-2026-0100"`, `nivelDanoVivienda: "GRAVE_INHABITABLE"` y auditoría persistida | APROBADO | 09/12/2026 20:41 | - | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-02` | Normalización de `folioFibe` (`trim` + mayúsculas) y reutilización automática de `nivelCompromisoVivienda` preliminar | Funcional / Negocio | Schema / API / BD | Alta | Caso `AS-H71-0001` (`ASIGNADO`) con `detalles_evaluacion.nivelCompromisoVivienda = "MODERADO"` y `nivel_dano_vivienda = NULL` | `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe` con `{"folioFibe":" fibe-2026-0099 ","personasAfectadas":4,"observacionesSociales":"Familia evaluada en terreno."}` | HTTP 200 OK normalizando `folioFibe` a `"FIBE-2026-0099"` y heredando `nivelDanoVivienda: "MODERADO"` | HTTP 200 OK retornando `folioFibe: "FIBE-2026-0099"` y `nivelDanoVivienda: "MODERADO"` heredado de `detalles_evaluacion` | APROBADO | 09/12/2026 20:41 | - | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-03` | Actualización de expediente ya en estado `EN_EVALUACION_FIBE` conservando su mismo folio y auditoría inicial | Funcional / Negocio | API / BD (E2E) | Alta | Caso `AS-H71-0003` en estado `EN_EVALUACION_FIBE` con folio `FIBE-2026-0001` | `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000003/fibe` con `{"folioFibe":"FIBE-2026-0001","personasAfectadas":6,"nivelDanoVivienda":"MODERADO","observacionesSociales":"Actualización tras segunda visita social."}` | HTTP 200 OK permitiendo mantener el propio folio (`id <> eventoId`) y preservando `fibeRegistradaEn`/`fibeRegistradaPorId` originales | HTTP 200 OK actualizando `personasAfectadas: 6`, `nivelDanoVivienda: "MODERADO"` y preservando `fibeRegistradaEn` original mientras actualiza `actualizadoEn` | APROBADO | 09/12/2026 20:42 | - | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-04` | Validación de unicidad de `folio_fibe` rechazando duplicado insensible a mayúsculas y espacios (`409 Conflict`) | Negocio / Integridad | Repositorio / API / BD | Crítica | Caso `AS-H71-0003` con folio `FIBE-2026-0001` activo | `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe` con `{"folioFibe":" fibe-2026-0001 "}` | HTTP 409 Conflict indicando que el folio ya existe en otro expediente (`AS-H71-0003`) | HTTP 409 Conflict: `{"message":"El folio FIBE FIBE-2026-0001 ya se encuentra registrado en otro expediente (AS-H71-0003)."}` | APROBADO | 09/12/2026 20:42 | - | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-05` | Control de concurrencia real ante peticiones simultáneas con mismo `folioFibe` mediante índice único parcial | Concurrencia / ACID | API / PostgreSQL | Crítica | Casos `AS-H71-0001` y `AS-H71-0002` en estado `ASIGNADO` sin folio | Dos peticiones `PATCH` paralelas sobre `AS-H71-0001` y `AS-H71-0002` con `{"folioFibe":"FIBE-RACE-2026"}` | Exactamente una petición exitosa (`200 OK`) y la colisión concurrente capturada (`23505` -> `409 Conflict`), sin `500` | Primera petición retornó `200 OK` (`AS-H71-0001`) y la segunda `409 Conflict`: `"El folio FIBE FIBE-RACE-2026 ya se encuentra registrado en otro expediente."` | APROBADO | 09/12/2026 20:42 | - | feat(db): agregar migracion 047 con campos FIBE, auditoria y permiso asistencia_social:fibe:gestionar (HU-71) |
| `CP-H71-API-06` | Denegación con `HTTP 401 Unauthorized` ante ausencia de cabecera `Authorization` o token JWT inválido | Seguridad / Auth | API / AuthGuard | Crítica | Servidor en ejecución | `PATCH` sin headers y con `Authorization: Bearer token-invalido-123` | HTTP 401 Unauthorized en ambos casos | HTTP 401 Unauthorized en ambos escenarios verificados vía `cURL` | APROBADO | 09/12/2026 20:41 | - | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-07` | Denegación con `HTTP 401 Unauthorized` cuando un usuario con JWT válido está desactivado (`activo = false`) | Seguridad / Auth | Auth / API | Alta | Usuario `asistente.inactivo@valdivia.cl` (`activo = false`) con JWT firmado | `PATCH` con token JWT del usuario inactivo | HTTP 401 Unauthorized rechazando usuarios inactivos en `verificarPermiso` | HTTP 401 Unauthorized: `{"message":"El usuario especificado se encuentra inactivo en la institución."}` | APROBADO | 09/12/2026 20:42 | - | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-08` | Control de acceso RBAC exigiendo permiso `asistencia_social:fibe:gestionar` (`403` Encargado / `200` Asistente Social y Admin) | Seguridad / RBAC | API / AuthService | Crítica | Usuarios `encargado@valdivia.cl` (sin permiso), `asistente.social@valdivia.cl` (con permiso) y `admin@valdivia.cl` | `PATCH` con token de `ENCARGADO` vs tokens de `ASISTENTE_SOCIAL` y `ADMIN` | `403 Forbidden` para `ENCARGADO`; acceso concedido (`200 OK`) para `ASISTENTE_SOCIAL` y `ADMIN` | `ENCARGADO` recibe `403 Forbidden` (`No cuenta con el permiso requerido: asistencia_social:fibe:gestionar`); `ASISTENTE_SOCIAL` y `ADMIN` obtienen `200 OK` | APROBADO | 09/12/2026 20:41 | - | feat(db): agregar migracion 047 con campos FIBE, auditoria y permiso asistencia_social:fibe:gestionar (HU-71) |
| `CP-H71-API-09` | Rechazo con `HTTP 400 Bad Request` ante UUID de ruta inválido o JSON malformado | Validación / Contrato | Route Handler | Media | Usuario autenticado con permiso `asistencia_social:fibe:gestionar` | `PATCH .../no-es-uuid/fibe` y `PATCH .../{id}/fibe` con cuerpo `"{bad-json"` | HTTP 400 Bad Request detallando UUID inválido y JSON malformado | HTTP 400 Bad Request en ambos casos con mensajes estructurados | APROBADO | 09/12/2026 20:41 | - | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-10` | Rechazo en esquema Zod ante `folioFibe` vacío/espacios, caracteres inválidos o `personasAfectadas` negativa (`-1`) | Validación (Zod) | Unitaria / Schema | Alta | Esquema `RegistrarFichaFibeInputSchema` | `{ folioFibe: "   " }`, `{ folioFibe: "FIBE 2026!" }`, `{ folioFibe: "FIBE-1", personasAfectadas: -1 }` | Lanzamiento de `ZodError` rechazando folios vacíos, caracteres no alfanuméricos o conteos negativos | Pruebas unitarias en `asistencia-social-fibe.test.ts` aprueban rechazando los 3 casos inválidos | APROBADO | 09/12/2026 20:44 | - | test(asistencia-social): agregar pruebas unitarias de migracion 047, servicio, ruta y openapi (HU-71) |
| `CP-H71-API-11` | Respuesta `HTTP 404 Not Found` cuando el identificador de evento no existe o fue eliminado lógicamente | Manejo de Errores | Repositorio / API | Alta | UUID válido inexistente en `evento_asistencia_social` | `PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-999999999999/fibe` | HTTP 404 Not Found: `"El evento de asistencia social especificado no existe."` | HTTP 404 Not Found retornado con el mensaje esperado | APROBADO | 09/12/2026 20:41 | - | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-12` | Bloqueo con `HTTP 409 Conflict` para eventos en estado `PENDIENTE` (`AS-H71-0004`) o `FINALIZADO` (`AS-H71-0005`) | Regla de Negocio | Repositorio / API | Crítica | Casos `AS-H71-0004` (`PENDIENTE`) y `AS-H71-0005` (`FINALIZADO`) | `PATCH` con `{"folioFibe":"FIBE-2026-0404"}` sobre `AS-H71-0004` y `{"folioFibe":"FIBE-2026-0505"}` sobre `AS-H71-0005` | HTTP 409 Conflict impidiendo captura FIBE fuera de `ASIGNADO` o `EN_EVALUACION_FIBE` | HTTP 409 Conflict en ambos casos detallando el estado actual no editable | APROBADO | 09/12/2026 20:42 | - | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-13` | Inserción automática de hito `REGISTRO_FICHA_FIBE` en `mision_hito` cuando el caso deriva de un incidente | Trazabilidad / ICS | Repositorio / BD | Alta | Incidente `INC-QA-H71-01` con misión `MIS-QA-H71-01` vinculado al caso `AS-H71-INC-01` | `PATCH` sobre `77100000-0000-4000-8000-000000000103` con `{"folioFibe":"FIBE-INC-2026-01","personasAfectadas":3,"nivelDanoVivienda":"MODERADO"}` | Inserción atómica en `mision_hito` con `hito = 'REGISTRO_FICHA_FIBE'` y `metadatos` del folio | Verificado en PostgreSQL fila en `mision_hito` con `hito: "REGISTRO_FICHA_FIBE"`, `folioFibe: "FIBE-INC-2026-01"` y `registrado_por_id` correcto | APROBADO | 09/12/2026 20:42 | - | feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71) |
| `CP-H71-API-14` | Exposición de campos FIBE en `GET /api/eventos-atp/asistencia-social` y exclusión de DIDECO en alcance DGRD | Contrato / Negocio | API / Docs | Media | Casos actualizados tras registro FIBE y revisión de diff | `GET /api/eventos-atp/asistencia-social?pagina=1&limite=10` y búsqueda de `dideco` en `git diff develop...HEAD` | Listado expone `folioFibe`, `nivelDanoVivienda`, `observacionesFibe`, `fibeRegistradaEn`, `fibeRegistradaPorId`; 0 lógica DIDECO | Listado HTTP 200 expone los 5 campos FIBE; única mención a DIDECO es exclusión documental explícita en `docs/api/eventos-atp.md` | APROBADO | 09/12/2026 20:42 | - | docs(api): documentar endpoint PATCH /api/eventos-atp/asistencia-social/{id}/fibe (HU-71) |
| `CP-H71-API-15` | Idempotencia DDL (`up`/`down`) de migración `047_evento_asistencia_social_fibe.ts` y ejecución de `seed:h71` (`--clean`) | Base de Datos | Migración / Seed | Alta | PostgreSQL 16 + PostGIS limpio (`sgrai_qa_test`) | `npm run db:migrate`, `npm run seed:h71`, `npm run seed:h71 -- --clean`, y ejecución directa `down()` -> `up()` -> `up()` | Migraciones, seed idempotente, limpieza y rollback/reaplicación DDL ejecutan sin errores | 49 migraciones aplicadas, `seed:h71` y `--clean` limpios, `down` + doble `up` de `047` ejecutados sin error | APROBADO | 09/12/2026 20:43 | - | chore(seed): agregar fixture QA idempotente para HU-71 (seed:h71) |
| `CP-H71-API-16` | Suite automatizada Vitest, chequeo estático TypeScript, ESLint y compilación de producción Next.js | Regresión / Build | Unitaria / CI | Alta | Dependencias instaladas en `sgrai-api` | `npm test -- --run`, `npx next typegen && npx tsc --noEmit`, `npx eslint ...`, `npm run build` | 100% suites verdes, 0 errores TypeScript/ESLint y build exitoso | 117/117 archivos (1133/1133 tests), 19/19 focalizados `-t "HU-71"`, 0 errores `tsc`/`eslint`, `next build` genera 29/29 rutas | APROBADO | 09/12/2026 20:44 | - | test(asistencia-social): agregar pruebas unitarias de migracion 047, servicio, ruta y openapi (HU-71) |

---

## 4. Bloque TSV para Google Sheets

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H71-API-01	Validación de catálogo oficial CA-2 en nivelDanoVivienda (DESTRUCCION_TOTAL y MAYOR_NO_HABITABLE)	Validación / Contrato	Schema / API / BD	Crítica	Caso AS-H71-0001 en estado ASIGNADO y token JWT de asistente.social@valdivia.cl	PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe con {"folioFibe":"FIBE-QA-DEST-01","personasAfectadas":4,"nivelDanoVivienda":"DESTRUCCION_TOTAL"} y variante "MAYOR_NO_HABITABLE"	HTTP 200 OK aceptando los 4 niveles de CA-2 (LEVE, MODERADO, MAYOR_NO_HABITABLE, DESTRUCCION_TOTAL)	HTTP 400 Bad Request: Invalid option: expected one of "SIN_DANO"|"LEVE"|"MODERADO"|"GRAVE_INHABITABLE" para ambos valores	ABIERTO	09/12/2026 20:41	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H71-API-02	Bloqueo de escalamiento horizontal cuando otro Asistente Social intenta registrar FIBE en caso asignado a tercero	Seguridad / RBAC	Repositorio / API	Crítica	Caso AS-H71-0001 asignado a 00000000-0000-4000-8000-000000000019; segundo usuario ASISTENTE_SOCIAL (00000000-0000-4000-8000-000000000098)	PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe con token Bearer de asistente.social2@valdivia.cl y {"folioFibe":"FIBE-SEC-HIJACK-01","nivelDanoVivienda":"LEVE"}	HTTP 403 Forbidden impidiendo registrar/modificar FIBE de un expediente asignado a otro profesional	HTTP 200 OK: sobrescribe folioFibe, nivelDanoVivienda y fibeRegistradaPorId del expediente ajeno	ABIERTO	09/12/2026 20:41	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H71-API-03	Sincronización de rama con develop, secuencia de migración (047 vs 099), contratos vigentes y resiliencia Socket	Integración / BD / Tiempo Real	Git / Migración / Servicio	Crítica	Comparativa de feature/H71-registro-ficha-fibe frente a origin/develop	git rev-list --left-right --count develop...HEAD, git ls-tree develop src/lib/db/migrations/, git diff HEAD..develop	Rama actualizada con develop, migración >= 100 sin colisión con 087/088, contratos eventoAtpId/asignadoPor y Socket con try/catch sin broadcast global	Desfase de 299 commits detrás de develop, migración en 047, omisión de eventoAtpId/asignadoPor/asignadoEn, regresión en socket/index.ts y sin try/catch en registrarFichaFibeService	ABIERTO	09/12/2026 20:35	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H71-API-04	Validación de límites de personasAfectadas (evitando 500 y coerción de ""/null a 0) y formato estricto de folioFibe (rechazando "---")	Validación / Robustez	Schema / API / BD	Alta	Caso AS-H71-0001 (personas_afectadas=4) y AS-H71-0002 (personas_afectadas=2) en estado ASIGNADO	Payloads {"folioFibe":"FIBE-QA-OVERFLOW","personasAfectadas":99999999999,"nivelDanoVivienda":"MODERADO"} y {"folioFibe":"---","personasAfectadas":null}	HTTP 400 Bad Request para entero fuera de rango, null/"" en personasAfectadas y folio sin caracteres alfanuméricos "---"	99999999999 provoca HTTP 500 Internal Server Error; ""/null y "---" responden HTTP 200 OK sobrescribiendo personasAfectadas a 0 y guardando folioFibe: "---"	ABIERTO	09/12/2026 20:41	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H71-API-05	Coherencia entre especificación OpenAPI, mensaje 401 de route.ts y soporte real de cabecera X-User-Id	Contrato / Auth	Route / OpenAPI	Media	Servidor activo y ruta registrada en src/lib/openapi/index.ts	GET /openapi.json y PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe con -H "X-User-Id: 00000000-0000-4000-8000-000000000019" sin Bearer	Contrato OpenAPI y respuesta 401 coherentes exclusivamente con BearerAuth, sin anunciar cabecera X-User-Id no soportada	OpenAPI declara parámetro x-user-id y respuesta 401 solicita "Authorization: Bearer <token> o X-User-Id.", rechazando la petición con X-User-Id con HTTP 401	ABIERTO	09/12/2026 20:41	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H71-API-01	Registro exitoso (200 OK) de Ficha FIBE en caso ASIGNADO con transición a EN_EVALUACION_FIBE y auditoría	Funcional	API / BD (E2E)	Crítica	Caso AS-H71-0002 en estado ASIGNADO con asistente.social@valdivia.cl	PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe con {"folioFibe":"FIBE-2026-0100","personasAfectadas":2,"nivelDanoVivienda":"GRAVE_INHABITABLE","observacionesSociales":"Vivienda con daño estructural mayor."}	HTTP 200 OK, estado = EN_EVALUACION_FIBE, auditoría fibeRegistradaEn, fibeRegistradaPorId y actualizadoPorId persistidas	HTTP 200 OK retornando DTO completo con estado: "EN_EVALUACION_FIBE", folioFibe: "FIBE-2026-0100", nivelDanoVivienda: "GRAVE_INHABITABLE" y auditoría persistida	APROBADO	09/12/2026 20:41	-	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-02	Normalización de folioFibe (trim + mayúsculas) y reutilización automática de nivelCompromisoVivienda preliminar	Funcional / Negocio	Schema / API / BD	Alta	Caso AS-H71-0001 (ASIGNADO) con detalles_evaluacion.nivelCompromisoVivienda = "MODERADO" y nivel_dano_vivienda = NULL	PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe con {"folioFibe":" fibe-2026-0099 ","personasAfectadas":4,"observacionesSociales":"Familia evaluada en terreno."}	HTTP 200 OK normalizando folioFibe a "FIBE-2026-0099" y heredando nivelDanoVivienda: "MODERADO"	HTTP 200 OK retornando folioFibe: "FIBE-2026-0099" y nivelDanoVivienda: "MODERADO" heredado de detalles_evaluacion	APROBADO	09/12/2026 20:41	-	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-03	Actualización de expediente ya en estado EN_EVALUACION_FIBE conservando su mismo folio y auditoría inicial	Funcional / Negocio	API / BD (E2E)	Alta	Caso AS-H71-0003 en estado EN_EVALUACION_FIBE con folio FIBE-2026-0001	PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000003/fibe con {"folioFibe":"FIBE-2026-0001","personasAfectadas":6,"nivelDanoVivienda":"MODERADO","observacionesSociales":"Actualización tras segunda visita social."}	HTTP 200 OK permitiendo mantener el propio folio (id <> eventoId) y preservando fibeRegistradaEn/fibeRegistradaPorId originales	HTTP 200 OK actualizando personasAfectadas: 6, nivelDanoVivienda: "MODERADO" y preservando fibeRegistradaEn original mientras actualiza actualizadoEn	APROBADO	09/12/2026 20:42	-	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-04	Validación de unicidad de folio_fibe rechazando duplicado insensible a mayúsculas y espacios (409 Conflict)	Negocio / Integridad	Repositorio / API / BD	Crítica	Caso AS-H71-0003 con folio FIBE-2026-0001 activo	PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe con {"folioFibe":" fibe-2026-0001 "}	HTTP 409 Conflict indicando que el folio ya existe en otro expediente (AS-H71-0003)	HTTP 409 Conflict: {"message":"El folio FIBE FIBE-2026-0001 ya se encuentra registrado en otro expediente (AS-H71-0003)."}	APROBADO	09/12/2026 20:42	-	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-05	Control de concurrencia real ante peticiones simultáneas con mismo folioFibe mediante índice único parcial	Concurrencia / ACID	API / PostgreSQL	Crítica	Casos AS-H71-0001 y AS-H71-0002 en estado ASIGNADO sin folio	Dos peticiones PATCH paralelas sobre AS-H71-0001 y AS-H71-0002 con {"folioFibe":"FIBE-RACE-2026"}	Exactamente una petición exitosa (200 OK) y la colisión concurrente capturada (23505 -> 409 Conflict), sin 500	Primera petición retornó 200 OK (AS-H71-0001) y la segunda 409 Conflict: "El folio FIBE FIBE-RACE-2026 ya se encuentra registrado en otro expediente."	APROBADO	09/12/2026 20:42	-	feat(db): agregar migracion 047 con campos FIBE, auditoria y permiso asistencia_social:fibe:gestionar (HU-71)
CP-H71-API-06	Denegación con HTTP 401 Unauthorized ante ausencia de cabecera Authorization o token JWT inválido	Seguridad / Auth	API / AuthGuard	Crítica	Servidor en ejecución	PATCH sin headers y con Authorization: Bearer token-invalido-123	HTTP 401 Unauthorized en ambos casos	HTTP 401 Unauthorized en ambos escenarios verificados vía cURL	APROBADO	09/12/2026 20:41	-	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-07	Denegación con HTTP 401 Unauthorized cuando un usuario con JWT válido está desactivado (activo = false)	Seguridad / Auth	Auth / API	Alta	Usuario asistente.inactivo@valdivia.cl (activo = false) con JWT firmado	PATCH con token JWT del usuario inactivo	HTTP 401 Unauthorized rechazando usuarios inactivos en verificarPermiso	HTTP 401 Unauthorized: {"message":"El usuario especificado se encuentra inactivo en la institución."}	APROBADO	09/12/2026 20:42	-	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-08	Control de acceso RBAC exigiendo permiso asistencia_social:fibe:gestionar (403 Encargado / 200 Asistente Social y Admin)	Seguridad / RBAC	API / AuthService	Crítica	Usuarios encargado@valdivia.cl (sin permiso), asistente.social@valdivia.cl (con permiso) y admin@valdivia.cl	PATCH con token de ENCARGADO vs tokens de ASISTENTE_SOCIAL y ADMIN	403 Forbidden para ENCARGADO; acceso concedido (200 OK) para ASISTENTE_SOCIAL y ADMIN	ENCARGADO recibe 403 Forbidden (No cuenta con el permiso requerido: asistencia_social:fibe:gestionar); ASISTENTE_SOCIAL y ADMIN obtienen 200 OK	APROBADO	09/12/2026 20:41	-	feat(db): agregar migracion 047 con campos FIBE, auditoria y permiso asistencia_social:fibe:gestionar (HU-71)
CP-H71-API-09	Rechazo con HTTP 400 Bad Request ante UUID de ruta inválido o JSON malformado	Validación / Contrato	Route Handler	Media	Usuario autenticado con permiso asistencia_social:fibe:gestionar	PATCH .../no-es-uuid/fibe y PATCH .../{id}/fibe con cuerpo "{bad-json"	HTTP 400 Bad Request detallando UUID inválido y JSON malformado	HTTP 400 Bad Request en ambos casos con mensajes estructurados	APROBADO	09/12/2026 20:41	-	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-10	Rechazo en esquema Zod ante folioFibe vacío/espacios, caracteres inválidos o personasAfectadas negativa (-1)	Validación (Zod)	Unitaria / Schema	Alta	Esquema RegistrarFichaFibeInputSchema	{ folioFibe: "   " }, { folioFibe: "FIBE 2026!" }, { folioFibe: "FIBE-1", personasAfectadas: -1 }	Lanzamiento de ZodError rechazando folios vacíos, caracteres no alfanuméricos o conteos negativos	Pruebas unitarias en asistencia-social-fibe.test.ts aprueban rechazando los 3 casos inválidos	APROBADO	09/12/2026 20:44	-	test(asistencia-social): agregar pruebas unitarias de migracion 047, servicio, ruta y openapi (HU-71)
CP-H71-API-11	Respuesta HTTP 404 Not Found cuando el identificador de evento no existe o fue eliminado lógicamente	Manejo de Errores	Repositorio / API	Alta	UUID válido inexistente en evento_asistencia_social	PATCH /api/eventos-atp/asistencia-social/77100000-0000-4000-8000-999999999999/fibe	HTTP 404 Not Found: "El evento de asistencia social especificado no existe."	HTTP 404 Not Found retornado con el mensaje esperado	APROBADO	09/12/2026 20:41	-	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-12	Bloqueo con HTTP 409 Conflict para eventos en estado PENDIENTE (AS-H71-0004) o FINALIZADO (AS-H71-0005)	Regla de Negocio	Repositorio / API	Crítica	Casos AS-H71-0004 (PENDIENTE) y AS-H71-0005 (FINALIZADO)	PATCH con {"folioFibe":"FIBE-2026-0404"} sobre AS-H71-0004 y {"folioFibe":"FIBE-2026-0505"} sobre AS-H71-0005	HTTP 409 Conflict impidiendo captura FIBE fuera de ASIGNADO o EN_EVALUACION_FIBE	HTTP 409 Conflict en ambos casos detallando el estado actual no editable	APROBADO	09/12/2026 20:42	-	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-13	Inserción automática de hito REGISTRO_FICHA_FIBE en mision_hito cuando el caso deriva de un incidente	Trazabilidad / ICS	Repositorio / BD	Alta	Incidente INC-QA-H71-01 con misión MIS-QA-H71-01 vinculado al caso AS-H71-INC-01	PATCH sobre 77100000-0000-4000-8000-000000000103 con {"folioFibe":"FIBE-INC-2026-01","personasAfectadas":3,"nivelDanoVivienda":"MODERADO"}	Inserción atómica en mision_hito con hito = 'REGISTRO_FICHA_FIBE' y metadatos del folio	Verificado en PostgreSQL fila en mision_hito con hito: "REGISTRO_FICHA_FIBE", folioFibe: "FIBE-INC-2026-01" y registrado_por_id correcto	APROBADO	09/12/2026 20:42	-	feat(eventos-atp): implementar endpoint PATCH /api/eventos-atp/asistencia-social/[id]/fibe (HU-71)
CP-H71-API-14	Exposición de campos FIBE en GET /api/eventos-atp/asistencia-social y exclusión de DIDECO en alcance DGRD	Contrato / Negocio	API / Docs	Media	Casos actualizados tras registro FIBE y revisión de diff	GET /api/eventos-atp/asistencia-social?pagina=1&limite=10 y git diff develop...HEAD | grep -i dideco	Listado expone folioFibe, nivelDanoVivienda, observacionesFibe, fibeRegistradaEn, fibeRegistradaPorId; 0 lógica DIDECO	Listado HTTP 200 expone los 5 campos FIBE; única mención a DIDECO es exclusión documental explícita en docs/api/eventos-atp.md	APROBADO	09/12/2026 20:42	-	docs(api): documentar endpoint PATCH /api/eventos-atp/asistencia-social/{id}/fibe (HU-71)
CP-H71-API-15	Idempotencia DDL (up/down) de migración 047_evento_asistencia_social_fibe.ts y ejecución de seed:h71 (--clean)	Base de Datos	Migración / Seed	Alta	PostgreSQL 16 + PostGIS limpio (sgrai_qa_test)	npm run db:migrate, npm run seed:h71, npm run seed:h71 -- --clean, y ejecución directa down() -> up() -> up()	Migraciones, seed idempotente, limpieza y rollback/reaplicación DDL ejecutan sin errores	49 migraciones aplicadas, seed:h71 y --clean limpios, down + doble up de 047 ejecutados sin error	APROBADO	09/12/2026 20:43	-	chore(seed): agregar fixture QA idempotente para HU-71 (seed:h71)
CP-H71-API-16	Suite automatizada Vitest, chequeo estático TypeScript, ESLint y compilación de producción Next.js	Regresión / Build	Unitaria / CI	Alta	Dependencias instaladas en sgrai-api	npm test -- --run, npx next typegen && npx tsc --noEmit, npx eslint ..., npm run build	100% suites verdes, 0 errores TypeScript/ESLint y build exitoso	117/117 archivos (1133/1133 tests), 19/19 focalizados -t "HU-71", 0 errores tsc/eslint, next build genera 29/29 rutas	APROBADO	09/12/2026 20:44	-	test(asistencia-social): agregar pruebas unitarias de migracion 047, servicio, ruta y openapi (HU-71)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables

### 5.1 Pruebas Automatizadas (Vitest), Análisis Estático y Build

#### 5.1.1 Suite Focalizada de HU-71 mediante Filtro `-t`
```bash
npm test -- --run -t "HU-71"
```

**Salida de Consola:**
```text
 ✓ src/modules/eventos-atp/__tests__/asistencia-social-fibe.test.ts (9 tests) 11ms
 ✓ src/lib/db/migrations/__tests__/047_evento_asistencia_social_fibe.test.ts (2 tests) 7ms
 ✓ src/app/api/eventos-atp/asistencia-social/[id]/fibe/__tests__/route.test.ts (8 tests)

 Test Files  3 passed | 114 skipped (117)
      Tests  19 passed | 1114 skipped (1133)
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

 ✓ src/lib/db/migrations/__tests__/047_evento_asistencia_social_fibe.test.ts (2 tests) 5ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social-fibe.test.ts (9 tests) 11ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 155ms
 ✓ src/app/api/eventos-atp/asistencia-social/[id]/fibe/__tests__/route.test.ts (8 tests) 142ms

 Test Files  4 passed (4)
      Tests  20 passed (20)
```

#### 5.1.3 Suite Completa, TypeScript, ESLint y Build de Producción
```bash
npm test -- --run
npx next typegen && npx tsc --noEmit
npx eslint src/app/api/eventos-atp/asistencia-social/\[id\]/fibe/route.ts src/app/api/eventos-atp/asistencia-social/\[id\]/fibe/__tests__/route.test.ts src/lib/db/migrations/047_evento_asistencia_social_fibe.ts src/lib/db/migrations/__tests__/047_evento_asistencia_social_fibe.test.ts src/lib/db/types.ts src/lib/openapi/index.ts src/modules/eventos-atp/__tests__/asistencia-social-fibe.test.ts src/modules/eventos-atp/asistencia-social.repository.ts src/modules/eventos-atp/asistencia-social.schema.ts src/modules/eventos-atp/asistencia-social.service.ts src/modules/seguridad/permisos.constants.ts scripts/seed-h71.ts
npm run build
```

**Salida de Consola:**
```text
 Test Files  117 passed (117)
      Tests  1133 passed (1133)
✓ Types generated successfully (0 errores tsc / 0 errores eslint)
▲ Next.js 16.3.4 (Turbopack) — Compiled successfully in 6.1s (29/29 static pages)
```

#### 5.1.4 Auditoría de Divergencia Git contra `origin/develop` (`BUG-H71-API-03`)
```bash
git rev-list --left-right --count develop...HEAD
```

**Salida de Consola:**
```text
299	5
```

---

### 5.2 Setup Limpio de Base de Datos, Migración y Fixture `seed:h71`

```bash
export DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5432/sgrai_qa_test"
npm run db:migrate
npm run seed:h71
```

**Salida de Consola:**
```text
[OK] Migración Kysely ejecutada con éxito: "047_evento_asistencia_social_fibe"
Todas las migraciones se completaron correctamente.
[seed:h71] Fixture HU-71 sembrado exitosamente:
  - Usuarios (clave dev: Valdivia2026!):
    * asistente.social@valdivia.cl (00000000-0000-4000-8000-000000000019) [con asistencia_social:fibe:gestionar]
    * admin@valdivia.cl            (00000000-0000-4000-8000-000000000001) [con asistencia_social:fibe:gestionar]
    * encargado@valdivia.cl        (00000000-0000-4000-8000-000000000003) [sin asistencia_social:fibe:gestionar]
  - Casos en evento_asistencia_social:
    * AS-H71-0001 -> ASIGNADO (con detalles_evaluacion MODERADO, 4 personas)
    * AS-H71-0002 -> ASIGNADO (sin detalles_evaluacion, 2 personas)
    * AS-H71-0003 -> EN_EVALUACION_FIBE (folio FIBE-2026-0001, GRAVE_INHABITABLE)
    * AS-H71-0004 -> PENDIENTE (sin asignar)
    * AS-H71-0005 -> FINALIZADO (folio FIBE-2026-0002, LEVE)
```

---

### 5.3 Pruebas Replicables de Contrato HTTP mediante `cURL`

#### Autenticación Previa (`POST /api/seguridad/login`)
```bash
TOKEN_AS1=$(curl -s -X POST "http://localhost:3099/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"asistente.social@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.data?.token||"");')

TOKEN_ENC=$(curl -s -X POST "http://localhost:3099/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.data?.token||"");')
```

#### Caso 1: Rechazo de `DESTRUCCION_TOTAL` y `MAYOR_NO_HABITABLE` (`BUG-H71-API-01` — `400 Bad Request`)
```bash
curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-QA-DEST-01","personasAfectadas":4,"nivelDanoVivienda":"DESTRUCCION_TOTAL","observacionesSociales":"Vivienda colapsada."}'
```

**Respuesta HTTP/JSON:**
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Datos de Ficha FIBE inválidos.","errors":[{"campo":"nivelDanoVivienda","mensaje":"Invalid option: expected one of \"SIN_DANO\"|\"LEVE\"|\"MODERADO\"|\"GRAVE_INHABITABLE\""}]}
```

#### Caso 2: Escalamiento Horizontal por Otro Asistente Social (`BUG-H71-API-02` — `200 OK` Indebido)
```bash
curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_AS2" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-SEC-HIJACK-01","personasAfectadas":"","nivelDanoVivienda":"LEVE","observacionesSociales":"Modificado por otro asistente social no asignado"}'
```

**Respuesta HTTP/JSON (Evidencia conjunta de `BUG-H71-API-02` y coerción `"" -> 0` de `BUG-H71-API-04`):**
```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Ficha FIBE registrada exitosamente en el expediente de asistencia social.","data":{"id":"77100000-0000-4000-8000-000000000001","codigo":"AS-H71-0001","personasAfectadas":0,"estado":"EN_EVALUACION_FIBE","asistenteSocialId":"00000000-0000-4000-8000-000000000019","folioFibe":"FIBE-SEC-HIJACK-01","nivelDanoVivienda":"LEVE","fibeRegistradaPorId":"00000000-0000-4000-8000-000000000098"}}
```

#### Caso 3: Desbordamiento `INTEGER` (`BUG-H71-API-04` — `500 Internal Server Error`) y Folio `"---"` (`200 OK`)
```bash
curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-QA-OVERFLOW","personasAfectadas":99999999999,"nivelDanoVivienda":"MODERADO"}'

curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"---","personasAfectadas":null}'
```

**Respuestas HTTP/JSON:**
```http
HTTP/1.1 500 Internal Server Error
content-type: application/json

{"message":"Error interno del servidor al registrar Ficha FIBE."}
```
```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Ficha FIBE registrada exitosamente en el expediente de asistencia social.","data":{"id":"77100000-0000-4000-8000-000000000002","codigo":"AS-H71-0002","personasAfectadas":0,"estado":"EN_EVALUACION_FIBE","folioFibe":"---","nivelDanoVivienda":null}}
```

#### Caso 4: Autenticación con `X-User-Id` Según OpenAPI (`BUG-H71-API-05` — `401 Unauthorized`)
```bash
curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "X-User-Id: 00000000-0000-4000-8000-000000000019" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-QA-001"}'
```

**Respuesta HTTP/JSON:**
```http
HTTP/1.1 401 Unauthorized
content-type: application/json

{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token> o X-User-Id."}
```

#### Caso 5: Denegación RBAC Sin Permiso `asistencia_social:fibe:gestionar` (`CP-H71-API-08` — `403 Forbidden`)
```bash
curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-QA-001"}'
```

**Respuesta HTTP/JSON:**
```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"No cuenta con el permiso requerido: asistencia_social:fibe:gestionar"}
```

#### Caso 6: Registro Exitoso (`200 OK`) y Herencia Preliminar (`CP-H71-API-01`, `CP-H71-API-02`)
```bash
curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":" fibe-2026-0099 ","personasAfectadas":4,"observacionesSociales":"Familia evaluada en terreno."}'

curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-2026-0100","personasAfectadas":2,"nivelDanoVivienda":"GRAVE_INHABITABLE","observacionesSociales":"Vivienda con daño estructural mayor."}'
```

**Respuestas HTTP/JSON:**
```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Ficha FIBE registrada exitosamente en el expediente de asistencia social.","data":{"id":"77100000-0000-4000-8000-000000000001","codigo":"AS-H71-0001","personasAfectadas":4,"estado":"EN_EVALUACION_FIBE","folioFibe":"FIBE-2026-0099","nivelDanoVivienda":"MODERADO","observacionesFibe":"Familia evaluada en terreno.","fibeRegistradaPorId":"00000000-0000-4000-8000-000000000019"}}
```
```http
HTTP/1.1 200 OK
content-type: application/json

{"message":"Ficha FIBE registrada exitosamente en el expediente de asistencia social.","data":{"id":"77100000-0000-4000-8000-000000000002","codigo":"AS-H71-0002","personasAfectadas":2,"estado":"EN_EVALUACION_FIBE","folioFibe":"FIBE-2026-0100","nivelDanoVivienda":"GRAVE_INHABITABLE","observacionesFibe":"Vivienda con daño estructural mayor.","fibeRegistradaPorId":"00000000-0000-4000-8000-000000000019"}}
```

#### Caso 7: Rechazo por Folio Duplicado Case-Insensitive (`CP-H71-API-04` — `409 Conflict`) y Estado No Editable (`CP-H71-API-12`)
```bash
curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":" fibe-2026-0001 "}'

curl -s -i -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000004/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-2026-0404"}'
```

**Respuestas HTTP/JSON:**
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"El folio FIBE FIBE-2026-0001 ya se encuentra registrado en otro expediente (AS-H71-0003)."}
```
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"No se puede registrar la Ficha FIBE porque el evento se encuentra en estado PENDIENTE. Debe estar en ASIGNADO o EN_EVALUACION_FIBE."}
```

#### Caso 8: Concurrencia Real de Folio Único (`CP-H71-API-05` — `200 OK` + `409 Conflict`)
```bash
curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000001/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-RACE-2026"}' &
curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X PATCH "http://localhost:3099/api/eventos-atp/asistencia-social/77100000-0000-4000-8000-000000000002/fibe" \
  -H "Authorization: Bearer $TOKEN_AS1" \
  -H "Content-Type: application/json" \
  -d '{"folioFibe":"FIBE-RACE-2026"}' &
wait
```

**Respuestas Obtenidas:**
```text
--- Petición 1 (AS-H71-0001) ---
HTTP_STATUS:200
--- Petición 2 (AS-H71-0002) ---
{"message":"El folio FIBE FIBE-RACE-2026 ya se encuentra registrado en otro expediente."}
HTTP_STATUS:409
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos de Prueba y Defectos Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** En la consola de Asistencia Social (`/gestion/asistente-social`), los casos asignados deben presentar la acción 'Registrar Ficha FIBE'. | `CP-H71-API-14`, `CP-H71-API-16`, `BUG-H71-API-02`, `BUG-H71-API-05` | 🟡 **PARCIAL / OBSERVADO** | `sgrai-api` expone `PATCH /api/eventos-atp/asistencia-social/{id}/fibe` y los campos FIBE en `GET /api/eventos-atp/asistencia-social`. Sin embargo, falta validación de pertenencia (`asistente_social_id`) en backend (`BUG-H71-API-02`) y coherencia de cabeceras en OpenAPI (`BUG-H71-API-05`). |
| **CA-2:** El formulario debe capturar: Folio oficial de Ficha FIBE (`folio_fibe`, obligatorio, formato alfanumérico), Cantidad de integrantes familiares evaluados (`personas_afectadas`), Nivel de daño en vivienda (Leve, Moderado, Mayor no habitable, Destrucción total) y Observaciones sociales de la emergencia. | `CP-H71-API-02`, `CP-H71-API-10`, `BUG-H71-API-01`, `BUG-H71-API-04` | 🔴 **NO CUMPLIDO** | Faltan `DESTRUCCION_TOTAL` y `MAYOR_NO_HABITABLE` en `RegistrarFichaFibeInputSchema` (`BUG-H71-API-01`). Adicionalmente, `personasAfectadas` sufre coerción `""`/`null -> 0`, produce `500` por overflow entero y se admite `"---"` en `folioFibe` (`BUG-H71-API-04`). |
| **CA-3:** Al guardar, el registro en `evento_asistencia_social` debe actualizarse y transicionar a estado `EN_EVALUACION_FIBE`. | `CP-H71-API-01`, `CP-H71-API-03`, `CP-H71-API-12`, `CP-H71-API-13`, `BUG-H71-API-03` | 🟡 **PARCIAL / OBSERVADO** | La transición atómica a `EN_EVALUACION_FIBE`, persistencia de auditoría e inserción de hito `REGISTRO_FICHA_FIBE` funcionan correctamente en la rama aislada, pero la rama está desfasada 299 commits de `develop` (`BUG-H71-API-03`). |
| **CA-4:** Se debe validar que el `folio_fibe` sea único en el sistema para evitar duplicidad de registros. | `CP-H71-API-04`, `CP-H71-API-05`, `CP-H71-API-15` | 🟢 **CUMPLIDO** | Validación previa en transacción (`UPPER(TRIM(folio_fibe))`) + índice único parcial `uq_evento_asistencia_social_folio_fibe` capturando `SQLSTATE 23505` como `409 Conflict` incluso bajo concurrencia simultánea. |
| **CA-5:** El endpoint `PATCH /api/eventos-atp/asistencia-social/{id}/fibe` debe exigir permiso `asistencia_social:fibe:gestionar`. | `CP-H71-API-06`, `CP-H71-API-07`, `CP-H71-API-08`, `BUG-H71-API-02` | 🟡 **PARCIAL / OBSERVADO** | Exige `asistencia_social:fibe:gestionar` y rechaza `ENCARGADO` (`403`) y usuarios inactivos (`401`), pero no verifica que el Asistente Social autenticado sea el asignado al caso (`BUG-H71-API-02`). |

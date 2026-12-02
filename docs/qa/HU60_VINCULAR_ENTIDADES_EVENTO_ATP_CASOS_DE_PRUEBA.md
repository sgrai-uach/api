# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-60 — Vincular y Desvincular Entidades a Evento ATP (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP, Incidentes y Misiones (`sgrai-api`).  
> **Historia de Usuario:** HU-60 — *"Como Encargado quiero vincular y desvincular incidentes, eventos de prevención, operativos de recuperación y casos de asistencia social a una Alerta Temprana Preventiva (ATP) activa, para mantener una trazabilidad integral y clasificar todo el despliegue operativo y social desencadenado a partir de un mismo fenómeno o amenaza climática comunal."*  
> **Desarrollador Asignado:** Jonaju1  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/H60-vincular-evento-atp`  
> **Commits Evaluados en la Rama:**  
> * `feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)`  
> * `docs(qa): documentar casos de prueba`  
> * `merge: integrar develop en H60 y resolver observaciones de QA`  
> * `merge: integrar develop en feature/H60-vincular-evento-atp`  
> * `fix(db): reordenar migracion 073 para renombrar CERRADO antes del CHECK`  
> * `fix(socket): emitir evento_atp:vinculado en una sola sala multiple`  
> * `test(eventos-atp): adaptar pruebas de listado al servicio unificado`  
> * `docs(qa): actualizar informe de auditoria y casos de prueba para HU60`  
> * `feat(misiones): filtrar listado por Evento ATP de la entidad de origen`  
> * `merge: integrar origin/develop en feature/H60-vincular-evento-atp y renumerar migracion 075`  
> * `test(incidentes): completar evento_atp_id en mocks Kanban tras merge con develop`  
> * `fix(eventos-atp): alinear RBAC de prevencion y recuperacion con contrato OpenAPI`  
> * `fix(eventos-atp): filtrar bajas logicas de prevencion y recuperacion en vinculacion`  
> * `docs(api): actualizar misiones, eventos-atp y diccionario DB para HU-60`  
>  
> **Endpoints Auditados:** `GET|POST /api/eventos-atp`, `GET /api/eventos-atp/{id}`, `POST|DELETE /api/eventos-atp/{id}/vinculos`, `GET|POST /api/eventos-atp/prevencion`, `GET|POST /api/eventos-atp/recuperacion`, `GET /api/eventos-atp/recuperacion/{id}`, `GET|POST /api/eventos-atp/asistencia-social`, `GET /api/incidentes`, `GET /api/incidentes/{id}`, `GET /api/misiones`, `GET /openapi.json`.  
> **Migraciones Evaluadas:** `072_evento_atp_base.ts`, `073_permiso_reportes_crear_y_adjuntos.ts`, `074_cierre_mision_cuadrilla_campos_reporte.ts`, `075_evento_atp_vinculacion.ts`.  
> **Fecha de Auditoría Inicial (Ronda 1):** 18/11/2026 23:43.  
> **Fecha de Re-Test (Ronda 2):** 28/11/2026 19:08.  
> **Fecha de Re-Test (Ronda 3):** 01/12/2026 13:15.  
> **Fecha de Re-Test Final (Ronda 4):** 01/12/2026 14:40.  
> **Estado de Certificación:** 🟢 **APROBADO / CERTIFICADO — LISTO PARA INTEGRACIÓN A `develop` (0 Defectos Abiertos en Re-Test Ronda 4; 16 Defectos Históricos Subsanados)**.

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se completó la cuarta y última ronda de auditoría técnica, corrección y certificación (Re-Test Final Ronda 4) sobre la rama `feature/H60-vincular-evento-atp` en `sgrai-api`. Durante esta etapa se subsanaron integralmente los cuatro defectos levantados en Ronda 3 (`BUG-H60-API-12` a `BUG-H60-API-15`) y se resolvió adicionalmente un hallazgo complementario de integridad identificado durante las pruebas de borde sobre bajas lógicas (`BUG-H60-API-16`, exclusión explícita de registros `evento_prevencion` inactivos/eliminados y `recuperacion` eliminados en operaciones de vinculación, desvinculación y conteo de vínculos).

La verificación final cubrió los 62 archivos diferenciados respecto a `origin/develop`, validación de fusión limpia sin conflictos mediante `git merge-tree --write-tree origin/develop HEAD`, ejecución secuencial de migraciones hasta `075_evento_atp_vinculacion` en PostgreSQL 16 + PostGIS (incluyendo conversión histórica `CERRADO -> FINALIZADO` y reconciliación desde historial `074`), generación de tipos Next.js (`npx next typegen`), chequeo estático (`npx tsc --noEmit` y `npm run lint`), compilación de producción (`npm run build`), ejecución completa y focalizada en Vitest (`126/126` archivos / `1279/1279` pruebas), inspección contractual sobre `GET /openapi.json` y pruebas en vivo contra el servidor compilado (`src/server.ts` + Redis Pub/Sub + Socket.io con handshake JWT y 10 rondas de concurrencia). Con **37 casos de prueba aprobados/corregidos de un total de 37 (100.0%) y 0 defectos abiertos**, la historia de usuario **HU-60 queda certificada** en alcance Backend API.

| Métrica de Calidad | Ronda 1 (18/11/2026) | Ronda 2 (28/11/2026) | Ronda 3 (01/12/2026) | Ronda 4 Final (01/12/2026) | Observaciones Técnicas |
|---|:---:|:---:|:---:|:---:|---|
| **Total de Casos de Prueba en Matriz** | **27** | **31** | **36** | **37** | `BUG-H60-API-01` a `16` + `CP-H60-API-01` a `21` |
| **Casos Aprobados / Corregidos** | **20** | **27** | **32** | **37** | 21 casos funcionales/integración/seguridad aprobados + 16 defectos subsanados |
| **Defectos Abiertos (Open)** | **7** | **4** | **4** | **0** | 0 defectos críticos, altos, medios o bajos pendientes |
| **Casos Bloqueados (Blocked)** | **0** | **0** | **0** | **0** | PostgreSQL 16 + PostGIS, Redis Pub/Sub y servidor HTTP/Socket.io plenamente operativos |
| **Tasa de Aprobación Actual (% Pass)** | **74.1%** | **87.1%** | **88.9%** | **100.0%** | Criterio de certificación integral alcanzado para merge a `develop` |
| **Suite Focalizada H60 (Vitest)** | **8 archivos / 63 tests** | **15 archivos / 124 tests** | **19 archivos / 188 tests** | **21 archivos / 233 tests** | Cubre `eventos-atp`, `incidentes`, `misiones`, migración `075`, Socket.io y OpenAPI |
| **Filtro Vitest `-t "\(H60\)"`** | **8 archivos / 39 tests** | **13 archivos / 55 tests** | **12 archivos / 54 tests** | **12 archivos / 54 tests** | 54 pruebas etiquetadas `(H60)` aprobadas y 1225 omitidas sobre el total de 1279 |
| **Suite Completa de la API (Vitest)** | **69 archivos / 804 tests** | **106 archivos / 1120 tests** | **120 archivos / 1240 tests** | **126 archivos / 1279 tests** | 100% de la suite unitaria y de rutas en verde (`0` fallos) |
| **Análisis Estático ESLint (`npm run lint`)** | **0 errores (11 warnings)** | **0 errores / 0 advertencias** | **0 errores / 0 advertencias** | **0 errores / 0 advertencias** | Código limpio sin advertencias |
| **Chequeo de Tipos (`tsc --noEmit`)** | **0 errores** | **0 errores** | **0 errores** | **0 errores** | Verificado tras `npx next typegen` y commits finales |
| **Compilación (`npm run build`)** | **Exitosa** | **Exitosa** | **Exitosa** | **Exitosa** | Next.js 16.3.4 (Turbopack): compilación en `451ms`, TypeScript en `3.9s` y 30 páginas en `325ms` |

---

## 2. Registro Técnico de Defectos Detectados

### 2.1. Defectos Abiertos en Re-Test Ronda 4 (01/12/2026)

*No se registran defectos abiertos en la ronda de certificación final (`0` defectos bloqueantes, críticos, altos, medios o bajos pendientes).*

---

### 2.2. Defectos Detectados y Subsanados en Rondas 3 y 4 (`BUG-H60-API-12` a `BUG-H60-API-16`)

#### `BUG-H60-API-16`: Inclusión Potencial de Registros con Baja Lógica en `evento_prevencion` y `recuperacion` al Vincular, Desvincular o Contar Vínculos
* **Severidad:** **ALTA** (Integridad de Datos y Consistencia frente a Bajas Lógicas).
* **Estado:** 🟢 **`CORREGIDO` (Verificado en Re-Test Ronda 4 — 01/12/2026)**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/vinculacion.repository.ts`
  * `src/modules/eventos-atp/evento-atp.repository.ts`
  * `src/modules/eventos-atp/__tests__/vinculacion.repository.test.ts`
  * `src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts`
* **Descripción del Defecto:**  
  Las consultas de `vinculacion.repository.ts` (`obtenerEventosPrevencion`, `obtenerRecuperaciones`, `actualizarEventoAtpDeEntidades` y `desvincularEntidadesDelEvento`) y los agregados de `evento-atp.repository.ts` (`contarVinculosPorEventoAtp` y `obtenerVinculosEventoAtp`) filtraban correctamente `eliminado_en IS NULL` para `incidente` y `evento_asistencia_social`, pero omitían la exclusión de baja lógica sobre `evento_prevencion` (`activo = true` y `eliminado_en IS NULL`) y `recuperacion` (`eliminado_en IS NULL`). Esto permitía vincular, desvincular o contabilizar en `totalVinculados` y `vinculos` registros eliminados lógicamente.
* **Resolución Implementada:**  
  Se incorporaron cláusulas `.where("activo", "=", true).where("eliminado_en", "is", null)` sobre `evento_prevencion` y `.where("eliminado_en", "is", null)` sobre `recuperacion` tanto en el repositorio de vinculación como en el conteo/detalle de Eventos ATP, junto a nuevas aserciones unitarias en ambos archivos de test.
* **Evidencia Real de Re-Test:**  
  * `POST /api/eventos-atp/{id}/vinculos` enviando `PREV_DEL` (`b0000000-...0003`) y `REC_DEL` (`c0000000-...0003`) devuelve ambos UUID en `noEncontradas` con `0` emisiones WebSocket.
  * `DELETE /api/eventos-atp/{id}/vinculos` enviando `PREV_DEL` y `REC_DEL` (pre-vinculados en semilla) rechaza la mutación clasificándolos en `noEncontradas` sin alterar registros eliminados, y `GET /api/eventos-atp/{id}` reporta `totalVinculados: 0`.
* **Commit de Corrección:** `fix(eventos-atp): filtrar bajas logicas de prevencion y recuperacion en vinculacion`.

---

#### `BUG-H60-API-12`: Conflicto de Fusión frente a `origin/develop` en `docs/api/incidentes.md` y Colisión de Prefijo Numérico `073_` en Migración Kysely
* **Severidad:** **ALTA** (Bloqueante de Integración Git / Pull Request y Secuencia de Migraciones Kysely).
* **Estado:** 🟢 **`CORREGIDO` (Verificado en Re-Test Ronda 4 — 01/12/2026)**.
* **Archivos Afectados:**
  * `docs/api/incidentes.md`
  * `src/lib/db/migrations/075_evento_atp_vinculacion.ts` (antes `073_evento_atp_vinculacion.ts`)
  * `src/lib/db/migrations/__tests__/075_evento_atp_vinculacion.test.ts` (antes `073_evento_atp_vinculacion.test.ts`)
  * `src/modules/incidentes/__tests__/incidente-kanban.service.test.ts`
* **Resolución Implementada:**  
  Se integró `origin/develop` en `feature/H60-vincular-evento-atp` resolviendo el conflicto de `docs/api/incidentes.md` (preservando tanto el filtro `eventoAtpId` de HU-60 como los atributos de cierre de cuadrilla de HU-68), se renumeró la migración y su suite de prueba al correlativo `075_evento_atp_vinculacion` (posterior a `073_permiso_reportes_crear_y_adjuntos` y `074_cierre_mision_cuadrilla_campos_reporte`) y se añadió `evento_atp_id: null` en los mocks Kanban incorporados desde `develop`.
* **Evidencia Real de Re-Test:**  
  * `git merge-tree --write-tree origin/develop HEAD` finaliza con código de salida `0` (`ea028be3ad9f5b393c51573380ae25f78c6fcbac`) y `0` conflictos.
  * `npm run db:migrate` en base limpia PostgreSQL 16 ejecuta en orden estricto `073_permiso_reportes_crear_y_adjuntos` -> `074_cierre_mision_cuadrilla_campos_reporte` -> `075_evento_atp_vinculacion`, manteniendo reconciliación histórica hacia `075` y conversión `CERRADO -> FINALIZADO`.
* **Commits de Corrección:** `merge: integrar origin/develop en feature/H60-vincular-evento-atp y renumerar migracion 075`, `test(incidentes): completar evento_atp_id en mocks Kanban tras merge con develop`.

---

#### `BUG-H60-API-13`: Registro Duplicado de `GET /api/eventos-atp/prevencion` en `src/lib/openapi/index.ts` y Discrepancia RBAC Ruta vs Servicio
* **Severidad:** **MEDIA** (Contrato OpenAPI 3.0 y Consistencia RBAC).
* **Estado:** 🟢 **`CORREGIDO` (Verificado en Re-Test Ronda 4 — 01/12/2026)**.
* **Archivos Afectados:**
  * `src/lib/openapi/index.ts`
  * `src/modules/eventos-atp/evento-prevencion.service.ts`
  * `src/app/api/eventos-atp/prevencion/route.ts`
  * `src/app/openapi.json/__tests__/route.test.ts`
* **Resolución Implementada:**  
  Se eliminó el registro duplicado de `GET /api/eventos-atp/prevencion` en `src/lib/openapi/index.ts`, consolidando una sola definición unificada H76/H34 + H60 (con `queryParams` completos incluyendo `eventoAtpId` y respuesta `403` exacta `"Acceso denegado. Se requiere permiso 'prevencion:eventos:leer' o 'eventos_atp:vincular'"`), y se alineó `listarEventosPrevencionService` para validar exactamente `[PERMISO_LEER_EVENTOS_PREVENCION, PERMISO_VINCULAR_EVENTO_ATP]` en simetría con el route handler.
* **Evidencia Real de Re-Test:**  
  * `GET /openapi.json` expone un único path `GET /api/eventos-atp/prevencion` (`summary`: `"Listar eventos y misiones de prevención con paginación y filtros (H76 / H34)"`, parámetro `eventoAtpId` presente y descripción `403` consistente).
  * `VINCULADOR_ATP` (con único permiso `eventos_atp:vincular`) obtiene `HTTP 200 OK` y `CALL_CENTER` obtiene `HTTP 403 Forbidden` citando `'prevencion:eventos:leer' o 'eventos_atp:vincular'`.
* **Commit de Corrección:** `fix(eventos-atp): alinear RBAC de prevencion y recuperacion con contrato OpenAPI`.

---

#### `BUG-H60-API-14`: Contradicción RBAC/OpenAPI en `GET /api/eventos-atp/recuperacion` y `GET /api/eventos-atp/recuperacion/{id}`
* **Severidad:** **MEDIA** (Seguridad RBAC, Contrato OpenAPI 3.0 y Consistencia Operativa).
* **Estado:** 🟢 **`CORREGIDO` (Verificado en Re-Test Ronda 4 — 01/12/2026)**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/recuperacion.service.ts`
  * `src/modules/eventos-atp/evento-atp.service.ts`
  * `src/app/api/eventos-atp/recuperacion/route.ts`
  * `src/app/api/eventos-atp/recuperacion/[id]/route.ts`
  * `src/lib/openapi/index.ts`
  * `src/modules/eventos-atp/__tests__/recuperacion.service.test.ts`
  * `src/app/openapi.json/__tests__/route.test.ts`
* **Resolución Implementada:**  
  Se incorporó `PERMISO_VINCULAR_EVENTO_ATP` dentro de `PERMISOS_LECTURA_RECUPERACION` (junto a `recuperacion:leer`, `misiones:leer`, `recuperacion:crear`, `misiones:asignar`), unificando `listarRecuperacionesService` sobre `verificarAutorizacionLecturaRecuperacion(usuarioId)`. Además, se añadieron `PERMISO_LEER_EVENTOS_PREVENCION` y `PERMISO_LEER_RECUPERACION` a `PERMISOS_CONSULTA_EVENTO_ATP`, se sincronizó el texto de respuesta `403` en ambos endpoints de recuperación en `src/lib/openapi/index.ts` y se normalizó `security: [{ BearerAuth: [] }]` en `GET /api/misiones` y `GET|POST /api/eventos-atp/asistencia-social`.
* **Evidencia Real de Re-Test:**  
  * Usuario `VINCULADOR_ATP` (`eventos_atp:vincular`) obtiene `HTTP 200 OK` en `GET /api/eventos-atp`, `GET /api/eventos-atp/prevencion`, `GET /api/eventos-atp/recuperacion` y `GET /api/eventos-atp/recuperacion/{id}`.
  * `CALL_CENTER` recibe `HTTP 403 Forbidden` con mensaje uniforme citando los 5 permisos aceptados, coincidente con `GET /openapi.json`.
* **Commit de Corrección:** `fix(eventos-atp): alinear RBAC de prevencion y recuperacion con contrato OpenAPI`.

---

#### `BUG-H60-API-15`: Documentación `/docs/api/` y Diccionario de Datos Desactualizados tras Integración H60 + Misiones + Migración `075`
* **Severidad:** **BAJA** (Documentación Técnica de API para Clientes `sgrai-web` / `sgrai-pwa`).
* **Estado:** 🟢 **`CORREGIDO` (Verificado en Re-Test Ronda 4 — 01/12/2026)**.
* **Archivos Afectados:**
  * `docs/api/misiones.md`
  * `docs/api/eventos-atp.md`
  * `docs/database/README.md`
* **Resolución Implementada:**  
  Se documentó `eventoAtpId` en `docs/api/misiones.md` (§2 matriz de endpoints y §3.1 tabla de query parameters de `GET /api/misiones`); se renumeraron secuencialmente sin duplicados las secciones finales de `docs/api/eventos-atp.md` (§12 a §16), actualizando §2 RBAC, añadiendo `eventoAtpId` al ejemplo JSON de `GET /api/eventos-atp/recuperacion/{id}` (§12) y actualizando parámetros `page`/`limit` de `/prevencion` y el filtro de `GET /api/misiones` (§15–§16); finalmente se actualizó la referencia de migración a `075_evento_atp_vinculacion.ts` en `docs/database/README.md`.
* **Commit de Corrección:** `docs(api): actualizar misiones, eventos-atp y diccionario DB para HU-60`.

---

### 2.3. Defectos Históricos de Rondas 1 y 2 Verificados y Cerrados (`BUG-H60-API-01` a `BUG-H60-API-11`)

| ID Defecto | Ronda Origen | Severidad Original | Estado Re-Test | Verificación Técnica Ejecutada | Commit de Corrección |
|---|:---:|:---:|:---:|---|---|
| **`BUG-H60-API-08`** | Ronda 2 | Crítica | 🟢 **CORREGIDO** | Revalidado en migración renumerada `075_evento_atp_vinculacion.ts`: `up(db)` ejecuta `DROP CONSTRAINT IF EXISTS evento_atp_estado_valido` antes de `UPDATE evento_atp SET estado = 'FINALIZADO' WHERE estado = 'CERRADO'` y recrea la restricción `CHECK` sin errores SQLSTATE `23514`. | `fix(db): reordenar migracion 073 para renombrar CERRADO antes del CHECK` |
| **`BUG-H60-API-09`** | Ronda 2 | Alta | 🟢 **CORREGIDO** | Revalidado en Ronda 4: `GET /api/eventos-atp/recuperacion/{id}` expone `"eventoAtpId": "50000000-0000-4000-8000-000000000001"` cuando está vinculado y `null` en `REC2` sin vínculo; propiedad declarada en OpenAPI. | `merge: integrar develop en feature/H60-vincular-evento-atp` |
| **`BUG-H60-API-10`** | Ronda 2 | Media | 🟢 **CORREGIDO** | Revalidado en Ronda 4: `pagina=1&limite=1` retorna `REC-2026-0002`, `pagina=2&limite=1` retorna `REC-2026-0001` (`meta` H34), `page=2&limit=1` compatible y `eventoAtpId=invalido` retorna `400 Bad Request`. | `merge: integrar develop en feature/H60-vincular-evento-atp` |
| **`BUG-H60-API-11`** | Ronda 2 | Media | 🟢 **CORREGIDO** | Revalidado en Ronda 4 (Socket.io + Redis Pub/Sub con handshake JWT): cliente multi-sala suscrito simultáneamente a `encargado`, `sala:encargados` y `mapa` recibe exactamente `1` evento `evento_atp:vinculado` por operación. | `fix(socket): emitir evento_atp:vinculado en una sola sala multiple` |
| **`BUG-H60-API-01`** | Ronda 1 | Crítica | 🟢 **CORREGIDO** | Fusión con `develop` y posterior sincronización definitiva frente a `origin/develop` (`0` conflictos en `merge-tree` y migración `075` en orden correlativo). | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-02`** | Ronda 1 | Alta | 🟢 **CORREGIDO** | Revalidado en Ronda 4: `noEncontradas` clasifica cada tipo real (`EVENTO_PREVENCION`, `RECUPERACION`, `EVENTO_ASISTENCIA_SOCIAL`, incluyendo cruce entre tablas y bajas lógicas en las 3 familias) y suprime emisiones WebSocket ante mutaciones vacías (`wsEmitted: 0`). | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-03`** | Ronda 1 | Alta | 🟢 **CORREGIDO** | Revalidado en Ronda 4: bloqueo `.forUpdate()` ordenado, actualización de `actualizado_en` (`2026-09-30` -> `2026-12-01T17:37:17.067Z`) en las 4 tablas y `10/10` rondas concurrentes `Promise.all([DELETE ATP1, POST ATP2])` serializables con `0` anomalías. | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-04`** | Ronda 1 | Alta | 🟢 **CORREGIDO** | Revalidado en Ronda 4: `SUPERVISOR` obtiene `200 OK` en consultas y `403` en `POST /vinculos`; `CALL_CENTER` recibe `403` citando `'eventos_atp:vincular'`; `VINCULADOR_ATP` accede en lectura a prevención y recuperación con `200 OK`. | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-05`** | Ronda 1 | Alta | 🟢 **CORREGIDO** | Revalidado en Ronda 4: `BearerAuth` definido en `securitySchemes`, `0` referencias `"bearerAuth"` minúsculas, `/prevencion` unificado, `security: [{ BearerAuth: [] }]` uniforme en `misiones`/`asistencia-social` y `404`/`409` en creación vinculada. | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-06`** | Ronda 1 | Media | 🟢 **CORREGIDO** | Revalidado en Ronda 4: clientes individuales en `encargado`, `sala:encargados`, `supervisor` y `mapa` reciben `evento_atp:vinculado` con JWT en handshake (`anon` rechazado) y `try/catch` post-commit cubierto en Vitest. | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-07`** | Ronda 1 | Media | 🟢 **CORREGIDO** | Revalidado en Ronda 4: `contarVinculosPorEventoAtp` agregado mediante `GROUP BY` (excluyendo bajas lógicas), `400` con `{ message, errors }` en 4 escenarios y documentación `/docs/api/` completa. | `merge: integrar develop en H60 y resolver observaciones de QA` |

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H60-API-16` | Exclusión de registros con baja lógica en evento_prevencion y recuperacion al vincular, desvincular y contar vínculos | Integridad de Datos / Borde | Repository / API Live | Alta | Registros `PREV_DEL` (`activo=false`, `eliminado_en!=null`) y `REC_DEL` (`eliminado_en!=null`) pre-vinculados a `ATP1` en BD | `POST` y `DELETE /api/eventos-atp/50000000-...0001/vinculos` con `PREV_DEL`, `REC_DEL`, `AS_DEL`; `GET /api/eventos-atp/50000000-...0001` | Reportar registros eliminados en `noEncontradas`, omitir mutaciones (`wsEmitted: 0`) y excluirlos de `totalVinculados` y `vinculos` | `POST` y `DELETE` devuelven `PREV_DEL`, `REC_DEL` y `AS_DEL` en `noEncontradas` sin emitir WS; `GET /api/eventos-atp/ATP1` retorna `totalVinculados: 0` | CORREGIDO | 01/12/2026 14:30 | 01/12/2026 14:38 | fix(eventos-atp): filtrar bajas logicas de prevencion y recuperacion en vinculacion |
| `BUG-H60-API-12` | Conflicto de fusión frente a origin/develop en docs/api/incidentes.md y colisión de prefijo 073_ en migración Kysely | Integración / Migraciones | Git / Base de Datos | Alta | Rama `feature/H60-vincular-evento-atp` comparada con `origin/develop` y BD con historial `074` | `git merge-tree --write-tree origin/develop HEAD`, `npm run db:migrate` en `sgrai_qa_h60_r4` y mocks Kanban post-merge | Árbol de fusión limpio (`0` conflictos) y migración H60 correlativa posterior a `074` (`075_evento_atp_vinculacion`) | `merge-tree` exitoso (código `0`, árbol `ea028be...`); `db:migrate` ejecuta `073`->`074`->`075` en orden sin eliminar `074` | CORREGIDO | 01/12/2026 13:13 | 01/12/2026 14:40 | merge: integrar origin/develop en feature/H60-vincular-evento-atp y renumerar migracion 075 |
| `BUG-H60-API-13` | Registro duplicado de GET /api/eventos-atp/prevencion en OpenAPI y discrepancia RBAC entre ruta y servicio | Contrato API / Seguridad | OpenAPI / Route | Media | Servidor exponiendo `GET /openapi.json` y usuarios `VINCULADOR_ATP` y `CALL_CENTER` | `GET /openapi.json` (`paths["/api/eventos-atp/prevencion"].get`) y `GET /api/eventos-atp/prevencion` con `VINCULADOR_ATP` y `CALL_CENTER` | Una sola definición OpenAPI unificada H76+H60 y permisos idénticos en ruta, servicio y respuesta `403` | Unificado bajo resumen H76/H34 con `eventoAtpId`; `403` declara `'prevencion:eventos:leer' o 'eventos_atp:vincular'`; `VINCULADOR_ATP` `200`, `CALL_CENTER` `403` | CORREGIDO | 01/12/2026 13:11 | 01/12/2026 14:38 | fix(eventos-atp): alinear RBAC de prevencion y recuperacion con contrato OpenAPI |
| `BUG-H60-API-14` | Contradicción RBAC frente a OpenAPI y documentación en GET /api/eventos-atp/recuperacion y /{id} | Seguridad / Contrato | RBAC / API Live / OpenAPI | Media | Rol `VINCULADOR_ATP` con único permiso `eventos_atp:vincular` y `CALL_CENTER` sin acceso | `GET /api/eventos-atp/recuperacion`, `GET /recuperacion/REC1` con `VINCULADOR_ATP`/`CALL_CENTER` y `GET /openapi.json` | Comportamiento RBAC, OpenAPI `403` y `docs/api/eventos-atp.md` consistentes en listado y detalle | `VINCULADOR_ATP` obtiene `200 OK` en `/recuperacion` y `/recuperacion/{id}`; `CALL_CENTER` recibe `403` coincidente con OpenAPI en ambos endpoints | CORREGIDO | 01/12/2026 13:14 | 01/12/2026 14:38 | fix(eventos-atp): alinear RBAC de prevencion y recuperacion con contrato OpenAPI |
| `BUG-H60-API-15` | Documentación docs/api/ y diccionario BD desactualizados tras filtro eventoAtpId en misiones y migración 075 | Documentación Técnica | Docs / OpenAPI | Baja | Revisión de `docs/api/misiones.md`, `docs/api/eventos-atp.md`, `docs/database/README.md` y `GET /openapi.json` | Inspección de parámetros `GET /api/misiones`, numeración `eventos-atp.md`, ejemplo `/recuperacion/{id}` y `BearerAuth` | Documentación sin encabezados duplicados, `eventoAtpId` en `misiones.md`, `BearerAuth` uniforme y referencia `075` | `misiones.md` documenta `eventoAtpId`; `eventos-atp.md` renumerado §12–§16 con `page/limit` y `eventoAtpId`; `README.md` cita `075`; `openapi.json` uniforme | CORREGIDO | 01/12/2026 13:12 | 01/12/2026 14:38 | docs(api): actualizar misiones, eventos-atp y diccionario DB para HU-60 |
| `BUG-H60-API-08` | Fallo bloqueante de migración ante filas existentes en estado CERRADO por orden invertido de DROP CONSTRAINT | Integración / Migraciones | Base de Datos | Crítica | BD PostgreSQL 16 en estado de migración `072` con registro `ATP-2026-CERR1` en `estado = 'CERRADO'` | Ejecución de `up(db)` de `075_evento_atp_vinculacion.ts` con fila `estado = 'CERRADO'` presente y suite Vitest `075_evento_atp_vinculacion.test.ts` | Eliminar restricción `evento_atp_estado_valido` antes del `UPDATE CERRADO -> FINALIZADO` y recrear `CHECK` sin error | `075.up(db)` elimina primero el `CHECK`, migra `ATP-2026-CERR1` a `FINALIZADO` sin errores y recrea `CHECK` válido | CORREGIDO | 28/11/2026 19:04 | 01/12/2026 14:40 | fix(db): reordenar migracion 073 para renombrar CERRADO antes del CHECK |
| `BUG-H60-API-09` | Omisión de eventoAtpId en detalle de operativo de recuperación GET /api/eventos-atp/recuperacion/{id} (CA-1) | Funcional / Contrato | API Live / OpenAPI | Alta | Operativo `REC-2026-0001` (`c0000000-...0001`) vinculado al Evento ATP `50000000-...0001` y `REC2` sin vínculo | `GET /api/eventos-atp/recuperacion/c0000000-...0001`, `GET /recuperacion/c0000000-...0002` y `GET /openapi.json` | HTTP `200 OK` incluyendo `data.eventoAtpId` (`UUID` o `null`) y propiedad declarada en `RecuperacionDetalleResponse` | `REC1` retorna `"eventoAtpId":"50000000-...0001"`, `REC2` retorna `null` y OpenAPI declara `eventoAtpId: true` | CORREGIDO | 28/11/2026 19:06 | 01/12/2026 14:37 | merge: integrar develop en feature/H60-vincular-evento-atp |
| `BUG-H60-API-10` | Parámetro pagina ignorado silenciosamente y contrato OpenAPI incompleto en GET /api/eventos-atp/recuperacion | Funcional / Contrato | API Live / OpenAPI | Media | 2 operativos de recuperación en BD (`REC-2026-0001`, `REC-2026-0002`) y servidor exponiendo `/openapi.json` | `GET /api/eventos-atp/recuperacion?pagina=1&limite=1`, `?pagina=2&limite=1`, `?eventoAtpId=invalido` y `GET /openapi.json` | Página 2 retorna `REC-2026-0001` con `meta` H34; OpenAPI sin header manual `authorization` y con respuesta `400` | `pagina=1` retorna `REC-2026-0002` y `pagina=2` retorna `REC-2026-0001`; OpenAPI sin `headerParams` manuales y documenta `400` | CORREGIDO | 28/11/2026 19:06 | 01/12/2026 14:37 | merge: integrar develop en feature/H60-vincular-evento-atp |
| `BUG-H60-API-11` | Emisión WebSocket duplicada (3x) a clientes suscritos a múltiples salas operativas en emitirEventoAtpVinculado | Tiempo Real / Socket.io | Integración Live | Media | Cliente Socket.io autenticado con JWT suscrito simultáneamente a `encargado`, `sala:encargados` y `mapa` | `POST /api/eventos-atp/50000000-...0001/vinculos` con las 4 entidades | El cliente multi-sala recibe exactamente `1` evento `evento_atp:vinculado` deduplicado por Socket.io | Cliente `multiRoomClient` recibió exactamente `1` evento `evento_atp:vinculado` por operación | CORREGIDO | 28/11/2026 19:06 | 01/12/2026 14:37 | fix(socket): emitir evento_atp:vinculado en una sola sala multiple |
| `BUG-H60-API-01` | Desfase bloqueante de rama frente a develop con conflictos de fusión y migraciones faltantes | Integración / Migraciones | Git / Base de Datos | Crítica | Rama `feature/H60-vincular-evento-atp` sincronizada con rama de integración y BD limpia | `git merge-tree --write-tree origin/develop HEAD` y `npm run db:migrate` | Fusión limpia sin conflictos y migraciones ejecutadas en secuencia completa | Árbol de fusión limpio (`0` conflictos) y migraciones ejecutadas hasta `075` | CORREGIDO | 18/11/2026 23:36 | 01/12/2026 14:40 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-02` | Clasificación errónea de noEncontradas hardcodeada a INCIDENTE y emisión WebSocket sin entidades modificadas | Funcional / Contrato | Service / API Live | Alta | Evento ATP `ACTIVO` (`50000000-...0001`), UUIDs inexistentes por tipo y bajas lógicas en prevención, recuperación y social | `POST /vinculos` con IDs inexistentes y bajas lógicas en 3 grupos + cruce `INC1` en prevención; `DELETE` no-op | Reportar cada ID con su `tipo` real, sin enmascaramiento cruzado y con `0` emisiones WS ante `0` cambios | `noEncontradas` clasifica cada tipo real (`EVENTO_PREVENCION`, `RECUPERACION`, `EVENTO_ASISTENCIA_SOCIAL`), sin cruce y `wsEmitted: 0` en no-op | CORREGIDO | 18/11/2026 23:39 | 01/12/2026 14:37 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-03` | Condición de carrera TOCTOU entre Eventos ATP distintos, respuesta falsa en DELETE concurrente y omisión de actualizado_en | Concurrencia / Auditoría | Repository / API Live | Alta | `INC-2026-0001` vinculado a `ATP1` y segundo evento `ATP2` `ACTIVO`; fechas iniciales `2026-09-30` | 10 rondas `Promise.all([DELETE /ATP1/vinculos, POST /ATP2/vinculos])` y consulta de `actualizado_en` en las 4 tablas | Serialización mediante `.forUpdate()`, respuestas consistentes con filas mutadas y `actualizado_en` actualizado en las 4 tablas | 10/10 rondas estrictamente serializables (`0` anomalías) y `actualizado_en` refrescado en las 4 tablas (`2026-12-01T17:37:17.067Z`) | CORREGIDO | 18/11/2026 23:41 | 01/12/2026 14:37 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-04` | Control RBAC restrictivo en listados de prevención y recuperación y mensajes 403 imprecisos | Seguridad / RBAC | Service / API Live | Alta | Usuarios `SUPERVISOR`, `VINCULADOR_ATP` y `CALL_CENTER` autenticados con JWT firmado | `GET /api/eventos-atp`, `/{id}`, `/prevencion`, `/recuperacion` con `SUPERVISOR`/`VINCULADOR_ATP`; mutaciones con `CALL_CENTER` | `SUPERVISOR` y `VINCULADOR_ATP` reciben `200 OK` en consultas y `403` sin `eventos_atp:vincular` en mutaciones | `SUPERVISOR` y `VINCULADOR_ATP` obtienen `200 OK` en los listados; todos los `403` de vinculación citan `'eventos_atp:vincular'` | CORREGIDO | 18/11/2026 23:41 | 01/12/2026 14:37 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-05` | Especificación OpenAPI 3.0 inválida con securitySchemes undefined y respuestas 404/409 omitidas en asistencia social | Contrato API / OpenAPI | OpenAPI Spec | Alta | Servidor activo exponiendo `GET /openapi.json` y suite `openapi.json/__tests__/route.test.ts` | `GET /openapi.json` inspeccionando `components.securitySchemes`, `security`, `/prevencion`, `/misiones` y `/asistencia-social` | `BearerAuth` definido en `securitySchemes`, `0` refs minúsculas, `404`/`409` en `POST /asistencia-social` y endpoints unificados | `BearerAuth` registrado en todos los endpoints evaluados, `0` refs minúsculas y respuestas `403`/`404`/`409` alineadas | CORREGIDO | 18/11/2026 23:41 | 01/12/2026 14:37 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-06` | Omisión de sala sala:encargados en emitirEventoAtpVinculado y ausencia de try/catch post-commit | Tiempo Real / Resiliencia | Socket.io / Service | Media | Clientes Socket.io individuales autenticados con JWT en `encargado`, `sala:encargados`, `supervisor` y `mapa` | `POST /api/eventos-atp/50000000-...0001/vinculos` y prueba unitaria con falla simulada de emisión | `sala:encargados` recibe `evento_atp:vinculado` y error de emisión post-commit queda contenido en `try/catch` | Las 4 salas individuales recibieron `evento_atp:vinculado`, cliente anónimo bloqueado y `try/catch` verificado | CORREGIDO | 18/11/2026 23:42 | 01/12/2026 14:37 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-07` | Documentación docs/api desactualizada, consulta N+1 en listado ATP, formato 400 sin errors y brechas en tests | Documentación / Rendimiento | Docs / Service / Tests | Media | Revisión de `docs/api/`, `evento-atp.repository.ts`, `vinculos/route.ts` y suites Vitest | Inspección de `contarVinculosPorEventoAtp`, respuestas `400` en `/vinculos` y ejecución focalizada Vitest | Conteo agregado `GROUP BY`, `{ message, errors }` en `400`, docs actualizados y cobertura completa | `contarVinculosPorEventoAtp` en 4 queries fijas sin bajas lógicas, `400` con `{ message, errors }` en 4 escenarios y `21/21` suites H60 pass | CORREGIDO | 18/11/2026 23:43 | 01/12/2026 14:40 | merge: integrar develop en H60 y resolver observaciones de QA |
| `CP-H60-API-01` | Listado de Eventos ATP filtrando exclusivamente estado ACTIVO para el selector (CA-2) | Funcional / Consulta | API Live / Integration | Crítica | Eventos ATP registrados en estados `ACTIVO` (2), `FINALIZADO` (1) y `CANCELADO` (1) | `GET /api/eventos-atp?estado=ACTIVO` con `Authorization: Bearer <token_encargado>` | HTTP `200 OK` retornando únicamente los eventos en estado `ACTIVO` y excluyendo `FINALIZADO`/`CANCELADO` | HTTP `200 OK` retornando exclusivamente los 2 registros `ACTIVO` (`ATP-2026-MAYO`, `ATP-2026-0001`) con `meta.total: 2` | APROBADO | 18/11/2026 23:38 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-02` | Búsqueda textual y filtrado por delegación en catálogo de Eventos ATP | Funcional / Consulta | API Live | Media | Eventos `ATP-2026-MAYO` (Sur) y `ATP-2026-0001` (Norte) registrados en BD | `GET /api/eventos-atp?busqueda=MAYO` y `?delegacionId=30000000-...0001` con JWT Encargado | HTTP `200 OK` filtrando por coincidencia parcial `ilike` y por relación `evento_atp_delegacion` | HTTP `200 OK`: `busqueda=MAYO` retornó `ATP-2026-MAYO` (`total: 1`); `delegacionId=NORTE` retornó `total: 1` | APROBADO | 18/11/2026 23:42 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-03` | Consulta de detalle de Evento ATP con vínculos agrupados y totalVinculados (CA-3) | Funcional / Consulta | API Live | Alta | Evento ATP `50000000-...0001` con 4 entidades activas vinculadas y 2 registros en baja lógica | `GET /api/eventos-atp/50000000-0000-4000-8000-000000000001` con JWT Encargado | HTTP `200 OK` con `data.vinculos` agrupado en 4 arreglos vigentes y `totalVinculados: 4` | HTTP `200 OK` exponiendo únicamente las 4 entidades activas vinculadas y `totalVinculados: 4` | APROBADO | 18/11/2026 23:38 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-04` | Vinculación en lote simultánea de incidente, prevención, recuperación y asistencia social (CA-3, CA-4) | Funcional / Transaccional | API Live / BD | Crítica | Evento ATP `ACTIVO` y 1 registro de cada una de las 4 tablas | `POST /api/eventos-atp/50000000-...0001/vinculos` con `incidenteIds`, `eventoPrevencionIds`, `recuperacionIds` y `eventoAsistenciaSocialIds` | HTTP `200 OK`, `accion: "VINCULADO"` y persistencia atómica de `evento_atp_id` y `actualizado_en` en las 4 tablas | HTTP `200 OK` vinculando las 4 entidades atómicamente en `db.transaction()` con `actualizado_en` actualizado | APROBADO | 18/11/2026 23:38 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-05` | Reasignación de entidad vinculada previamente a otro Evento ATP reportada en reasignadas | Funcional / Negocio | API Live | Alta | `INC-2026-0001` vinculado previamente a `ATP1` (`50000000-...0001`) | `POST /api/eventos-atp/50000000-...0002/vinculos` con `{"incidenteIds":["a0000000-...0001"]}` | HTTP `200 OK` actualizando `evento_atp_id` hacia `ATP2` e informando `eventoAtpIdAnterior` en `reasignadas` | HTTP `200 OK` con `reasignadas[0].eventoAtpIdAnterior: "50000000-0000-4000-8000-000000000001"` | APROBADO | 18/11/2026 23:39 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-06` | Desvinculación de entidades estableciendo evento_atp_id = NULL sin destruir el registro (CA-5) | Funcional / Integridad | API Live / BD | Crítica | `INC-2026-0001` vinculado a `ATP2` (`50000000-...0002`) | `DELETE /api/eventos-atp/50000000-...0002/vinculos` con `{"incidenteIds":["a0000000-...0001"]}` | HTTP `200 OK` con `accion: "DESVINCULADO"`, `evento_atp_id = NULL`, `actualizado_en` actualizado y entidad intacta | HTTP `200 OK` y `GET /api/incidentes/a0000000-...0001` retorna `eventoAtpId: null` con datos preservados y `actualizadoEn: 2026-12-01T17:37:18.707Z` | APROBADO | 18/11/2026 23:39 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-07` | Preservación de vínculos pertenecientes a otro Evento ATP reportados en noDesvinculadas | Funcional / Negocio | API Live | Alta | `INC-2026-0001` vinculado a `ATP2` mientras `PREV1`, `REC1` y `AS1` pertenecen a `ATP1` | `DELETE /api/eventos-atp/50000000-...0001/vinculos` enviando las 4 entidades | Desvincula solo las de `ATP1` y reporta `INC-2026-0001` en `noDesvinculadas` sin alterar su vínculo a `ATP2` | HTTP `200 OK`: desvinculó `PREV1`, `REC1`, `AS1` y reportó `INC-2026-0001` en `noDesvinculadas` con `eventoAtpIdAnterior: ATP2` | APROBADO | 18/11/2026 23:39 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-08` | Bloqueo HTTP 409 Conflict al intentar vincular entidades a Evento ATP FINALIZADO o CANCELADO | Regla de Negocio | API Live / Service | Crítica | Eventos `ATP-2026-FIN1` (`FINALIZADO`) y `ATP-2026-CAN1` (`CANCELADO`) | `POST /vinculos` sobre `50000000-...0099` (`FINALIZADO`) y `50000000-...0098` (`CANCELADO`) | HTTP `409 Conflict` impidiendo nuevas vinculaciones sobre eventos no activos | HTTP `409 Conflict` en ambos casos indicando estado `FINALIZADO` / `CANCELADO` | APROBADO | 18/11/2026 23:38 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-09` | Bloqueo HTTP 409 Conflict al crear asistencia social, recuperación o prevención vinculada a Evento ATP FINALIZADO | Regla de Negocio | API Live | Alta | Evento `ATP-2026-FIN1` en estado `FINALIZADO`, patrulla disponible y recurso con stock | `POST /asistencia-social`, `POST /recuperacion` y `POST /prevencion` con `eventoAtpId: "50000000-...0099"` | HTTP `409 Conflict` rechazando la creación vinculada dentro de transacción con bloqueo `.forShare()` | HTTP `409 Conflict` en los tres endpoints: `"El Evento ATP 'ATP-2026-FIN1' no está ACTIVO y no admite vinculaciones."` | APROBADO | 18/11/2026 23:42 | 01/12/2026 14:37 | merge: integrar develop en H60 y resolver observaciones de QA |
| `CP-H60-API-10` | Filtro rápido por eventoAtpId en tablero Kanban de incidentes (CA-6) | Funcional / Filtro | API Live | Crítica | `INC-2026-0001` vinculado a `ATP1` y `INC-2026-0002` sin vincular | `GET /api/incidentes?eventoAtpId=50000000-0000-4000-8000-000000000001` | HTTP `200 OK` retornando exclusivamente incidentes asociados al Evento ATP solicitado | HTTP `200 OK` con `count: 1` (`INC-2026-0001`) | APROBADO | 18/11/2026 23:39 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-11` | Filtro por eventoAtpId en listado de eventos de prevención (CA-6) | Funcional / Filtro | API Live | Alta | `PREV-2026-0001` vinculado a `ATP1` y `PREV-2026-0002` sin vincular | `GET /api/eventos-atp/prevencion?eventoAtpId=50000000-0000-4000-8000-000000000001` | HTTP `200 OK` filtrando eventos de prevención por `eventoAtpId` | HTTP `200 OK` con `count: 1` (`PREV-2026-0001`) | APROBADO | 18/11/2026 23:39 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-12` | Filtro por eventoAtpId en listado de operativos de recuperación (CA-6) | Funcional / Filtro | API Live | Alta | `REC-2026-0001` vinculado a `ATP1` y `REC-2026-0002` sin vincular | `GET /api/eventos-atp/recuperacion?eventoAtpId=50000000-0000-4000-8000-000000000001` | HTTP `200 OK` filtrando operativos de recuperación por `eventoAtpId` | HTTP `200 OK` con `count: 1` (`REC-2026-0001`) | APROBADO | 18/11/2026 23:39 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-13` | Filtro por eventoAtpId en listado de eventos de asistencia social (CA-6) | Funcional / Filtro | API Live | Alta | `AS-2026-0001` vinculado a `ATP1` y `AS-2026-0002` dado de baja lógica | `GET /api/eventos-atp/asistencia-social?eventoAtpId=50000000-0000-4000-8000-000000000001` | HTTP `200 OK` filtrando casos vigentes de asistencia social por `eventoAtpId` | HTTP `200 OK` con `count: 1` (`AS-2026-0001`) | APROBADO | 18/11/2026 23:39 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-14` | Exposición de eventoAtpId en detalle de incidente GET /api/incidentes/{id} (CA-1) | Funcional / Contrato | API Live / Schema | Alta | Incidente `INC-2026-0001` consultado antes y después de desvincular | `GET /api/incidentes/a0000000-0000-4000-8000-000000000001` | HTTP `200 OK` incluyendo `eventoAtpId` (`UUID` mientras está vinculado y `null` al desvincular) | HTTP `200 OK` con `"eventoAtpId": "50000000-...0002"` y luego `"eventoAtpId": null` tras `DELETE` | APROBADO | 18/11/2026 23:39 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-15` | Emisión WebSocket evento_atp:vinculado a salas encargado, sala:encargados, supervisor y mapa (CA-7) | Tiempo Real / Socket.io | Integración Live | Crítica | Servidor Socket.io activo con auth JWT en handshake y clientes autenticados en las 4 salas operativas | `POST /api/eventos-atp/50000000-...0001/vinculos` con las 4 entidades | Los 4 clientes autenticados reciben `1` evento `evento_atp:vinculado`; cliente anónimo rechazado | Confirmado en vivo: `encargado: 1`, `salaEncargados: 1`, `supervisor: 1`, `mapa: 1`, `multiRoomClient: 1` y `anon: ok=false` | APROBADO | 18/11/2026 23:42 | 01/12/2026 14:37 | fix(socket): emitir evento_atp:vinculado en una sola sala multiple |
| `CP-H60-API-16` | Rechazo HTTP 401 Unauthorized sin token Bearer JWT en rutas protegidas de H60 (CA-8) | Seguridad / Auth | API Live / Route | Crítica | Petición sin cabecera `Authorization` | `POST /api/eventos-atp/50000000-...0001/vinculos` sin cabeceras de autenticación | HTTP `401 Unauthorized` rechazando acceso anónimo | HTTP `401 Unauthorized`: `"Se requiere cabecera de autenticación Authorization: Bearer <token>."` | APROBADO | 18/11/2026 23:38 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-17` | Rechazo HTTP 403 Forbidden para usuario autenticado sin permiso eventos_atp:vincular (CA-8) | Seguridad / RBAC | API Live / Vitest | Crítica | Usuarios `callcenter@valdivia.cl` y `supervisor@valdivia.cl` sin permiso `eventos_atp:vincular` | `POST` y `DELETE /api/eventos-atp/50000000-...0001/vinculos` con JWT de Call Center y Supervisor | HTTP `403 Forbidden` citando explícitamente el permiso `'eventos_atp:vincular'` | HTTP `403 Forbidden`: `"Acceso denegado. Se requiere el permiso 'eventos_atp:vincular' para vincular o desvincular entidades de un Evento ATP."` | APROBADO | 18/11/2026 23:38 | 01/12/2026 14:37 | merge: integrar develop en H60 y resolver observaciones de QA |
| `CP-H60-API-18` | Validación Zod HTTP 400 Bad Request con arreglo estructurado errors ante UUID inválido, JSON malformado o payload vacío | Validación / Borde | API Live / Schema | Media | Token Encargado válido | `POST /no-es-uuid/vinculos`, JSON `{invalid`, payload `{}` y `{"incidenteIds":["no-es-uuid"]}` | HTTP `400 Bad Request` con `{ message, errors: [{ campo, mensaje }] }` en todos los escenarios | HTTP `400 Bad Request` retornando `{ message, errors }` estructurado en los 4 escenarios | APROBADO | 18/11/2026 23:42 | 01/12/2026 14:37 | merge: integrar develop en H60 y resolver observaciones de QA |
| `CP-H60-API-19` | Rechazo HTTP 404 Not Found cuando el Evento ATP indicado no existe | Manejo de Errores | API Live | Alta | UUID de Evento ATP inexistente (`50000000-0000-4000-8000-999999999999`) | `POST /api/eventos-atp/50000000-...9999/vinculos` y `POST /asistencia-social` con `eventoAtpId` inexistente | HTTP `404 Not Found` indicando que el Evento ATP no existe | HTTP `404 Not Found` en ambos endpoints | APROBADO | 18/11/2026 23:42 | 01/12/2026 14:37 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-20` | Ejecución de migración 075 sobre BD limpia y verificación de suites Vitest, ESLint, TypeScript y Next Build | Integridad BD / Automatización | Migración / CI | Crítica | BD limpia con `001`–`075` y entorno Node/Vitest tras commits finales | `npm run db:migrate`, `npx tsc --noEmit`, `npm run lint`, `npm run build` y `npm test` | Compilación limpia, `0` errores estáticos, suites focalizadas H60 y suite global en verde | `db:migrate` limpio (`001`–`075`), `0` errores `tsc`/`eslint`, `build` en `451ms`/`3.9s`, `21/21` H60 (`233` tests) y `126/126` globales (`1279` tests) | APROBADO | 18/11/2026 23:43 | 01/12/2026 14:40 | merge: integrar origin/develop en feature/H60-vincular-evento-atp y renumerar migracion 075 |
| `CP-H60-API-21` | Filtro por eventoAtpId en listado de misiones GET /api/misiones y validación UUID (CA-6) | Funcional / Filtro | API Live / Vitest | Alta | Misiones asociadas a `INC1`, `PREV1`, `REC1` vinculados a `ATP1` y `INC2` sin vínculo | `GET /api/misiones?eventoAtpId=50000000-...0001` y `?eventoAtpId=no-es-uuid` | HTTP `200 OK` retornando `MIS-INC-001`, `MIS-PREV-001` y `MIS-REC-001` (excluyendo `MIS-INC-002`), y `400` ante UUID inválido | HTTP `200 OK` con `['MIS-REC-001', 'MIS-PREV-001', 'MIS-INC-001']` y `400 Bad Request` (`Invalid UUID`) | APROBADO | 01/12/2026 13:12 | 01/12/2026 14:37 | feat(misiones): filtrar listado por Evento ATP de la entidad de origen |

---

## 4. Bloque TSV

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H60-API-16	Exclusión de registros con baja lógica en evento_prevencion y recuperacion al vincular, desvincular y contar vínculos	Integridad de Datos / Borde	Repository / API Live	Alta	Registros PREV_DEL (activo=false, eliminado_en!=null) y REC_DEL (eliminado_en!=null) pre-vinculados a ATP1 en BD	POST y DELETE /api/eventos-atp/50000000-...0001/vinculos con PREV_DEL, REC_DEL, AS_DEL; GET /api/eventos-atp/50000000-...0001	Reportar registros eliminados en noEncontradas, omitir mutaciones (wsEmitted: 0) y excluirlos de totalVinculados y vinculos	POST y DELETE devuelven PREV_DEL, REC_DEL y AS_DEL en noEncontradas sin emitir WS; GET /api/eventos-atp/ATP1 retorna totalVinculados: 0	CORREGIDO	01/12/2026 14:30	01/12/2026 14:38	fix(eventos-atp): filtrar bajas logicas de prevencion y recuperacion en vinculacion
BUG-H60-API-12	Conflicto de fusión frente a origin/develop en docs/api/incidentes.md y colisión de prefijo 073_ en migración Kysely	Integración / Migraciones	Git / Base de Datos	Alta	Rama feature/H60-vincular-evento-atp comparada con origin/develop y BD con historial 074	git merge-tree --write-tree origin/develop HEAD, npm run db:migrate en sgrai_qa_h60_r4 y mocks Kanban post-merge	Árbol de fusión limpio (0 conflictos) y migración H60 correlativa posterior a 074 (075_evento_atp_vinculacion)	merge-tree exitoso (código 0, árbol ea028be...); db:migrate ejecuta 073->074->075 en orden sin eliminar 074	CORREGIDO	01/12/2026 13:13	01/12/2026 14:40	merge: integrar origin/develop en feature/H60-vincular-evento-atp y renumerar migracion 075
BUG-H60-API-13	Registro duplicado de GET /api/eventos-atp/prevencion en OpenAPI y discrepancia RBAC entre ruta y servicio	Contrato API / Seguridad	OpenAPI / Route	Media	Servidor exponiendo GET /openapi.json y usuarios VINCULADOR_ATP y CALL_CENTER	GET /openapi.json (paths["/api/eventos-atp/prevencion"].get) y GET /api/eventos-atp/prevencion con VINCULADOR_ATP y CALL_CENTER	Una sola definición OpenAPI unificada H76+H60 y permisos idénticos en ruta, servicio y respuesta 403	Unificado bajo resumen H76/H34 con eventoAtpId; 403 declara 'prevencion:eventos:leer' o 'eventos_atp:vincular'; VINCULADOR_ATP 200, CALL_CENTER 403	CORREGIDO	01/12/2026 13:11	01/12/2026 14:38	fix(eventos-atp): alinear RBAC de prevencion y recuperacion con contrato OpenAPI
BUG-H60-API-14	Contradicción RBAC frente a OpenAPI y documentación en GET /api/eventos-atp/recuperacion y /{id}	Seguridad / Contrato	RBAC / API Live / OpenAPI	Media	Rol VINCULADOR_ATP con único permiso eventos_atp:vincular y CALL_CENTER sin acceso	GET /api/eventos-atp/recuperacion, GET /recuperacion/REC1 con VINCULADOR_ATP/CALL_CENTER y GET /openapi.json	Comportamiento RBAC, OpenAPI 403 y docs/api/eventos-atp.md consistentes en listado y detalle	VINCULADOR_ATP obtiene 200 OK en /recuperacion y /recuperacion/{id}; CALL_CENTER recibe 403 coincidente con OpenAPI en ambos endpoints	CORREGIDO	01/12/2026 13:14	01/12/2026 14:38	fix(eventos-atp): alinear RBAC de prevencion y recuperacion con contrato OpenAPI
BUG-H60-API-15	Documentación docs/api/ y diccionario BD desactualizados tras filtro eventoAtpId en misiones y migración 075	Documentación Técnica	Docs / OpenAPI	Baja	Revisión de docs/api/misiones.md, docs/api/eventos-atp.md, docs/database/README.md y GET /openapi.json	Inspección de parámetros GET /api/misiones, numeración eventos-atp.md, ejemplo /recuperacion/{id} y BearerAuth	Documentación sin encabezados duplicados, eventoAtpId en misiones.md, BearerAuth uniforme y referencia 075	misiones.md documenta eventoAtpId; eventos-atp.md renumerado §12–§16 con page/limit y eventoAtpId; README.md cita 075; openapi.json uniforme	CORREGIDO	01/12/2026 13:12	01/12/2026 14:38	docs(api): actualizar misiones, eventos-atp y diccionario DB para HU-60
BUG-H60-API-08	Fallo bloqueante de migración ante filas existentes en estado CERRADO por orden invertido de DROP CONSTRAINT	Integración / Migraciones	Base de Datos	Crítica	BD PostgreSQL 16 en estado de migración 072 con registro ATP-2026-CERR1 en estado = 'CERRADO'	Ejecución de up(db) de 075_evento_atp_vinculacion.ts con fila estado = 'CERRADO' presente y suite Vitest 075_evento_atp_vinculacion.test.ts	Eliminar restricción evento_atp_estado_valido antes del UPDATE CERRADO -> FINALIZADO y recrear CHECK sin error	075.up(db) elimina primero el CHECK, migra ATP-2026-CERR1 a FINALIZADO sin errores y recrea CHECK válido	CORREGIDO	28/11/2026 19:04	01/12/2026 14:40	fix(db): reordenar migracion 073 para renombrar CERRADO antes del CHECK
BUG-H60-API-09	Omisión de eventoAtpId en detalle de operativo de recuperación GET /api/eventos-atp/recuperacion/{id} (CA-1)	Funcional / Contrato	API Live / OpenAPI	Alta	Operativo REC-2026-0001 (c0000000-...0001) vinculado al Evento ATP 50000000-...0001 y REC2 sin vínculo	GET /api/eventos-atp/recuperacion/c0000000-...0001, GET /recuperacion/c0000000-...0002 y GET /openapi.json	HTTP 200 OK incluyendo data.eventoAtpId (UUID o null) y propiedad declarada en RecuperacionDetalleResponse	REC1 retorna "eventoAtpId":"50000000-...0001", REC2 retorna null y OpenAPI declara eventoAtpId: true	CORREGIDO	28/11/2026 19:06	01/12/2026 14:37	merge: integrar develop en feature/H60-vincular-evento-atp
BUG-H60-API-10	Parámetro pagina ignorado silenciosamente y contrato OpenAPI incompleto en GET /api/eventos-atp/recuperacion	Funcional / Contrato	API Live / OpenAPI	Media	2 operativos de recuperación en BD (REC-2026-0001, REC-2026-0002) y servidor exponiendo /openapi.json	GET /api/eventos-atp/recuperacion?pagina=1&limite=1, ?pagina=2&limite=1, ?eventoAtpId=invalido y GET /openapi.json	Página 2 retorna REC-2026-0001 con meta H34; OpenAPI sin header manual authorization y con respuesta 400	pagina=1 retorna REC-2026-0002 y pagina=2 retorna REC-2026-0001; OpenAPI sin headerParams manuales y documenta 400	CORREGIDO	28/11/2026 19:06	01/12/2026 14:37	merge: integrar develop en feature/H60-vincular-evento-atp
BUG-H60-API-11	Emisión WebSocket duplicada (3x) a clientes suscritos a múltiples salas operativas en emitirEventoAtpVinculado	Tiempo Real / Socket.io	Integración Live	Media	Cliente Socket.io autenticado con JWT suscrito simultáneamente a encargado, sala:encargados y mapa	POST /api/eventos-atp/50000000-...0001/vinculos con las 4 entidades	El cliente multi-sala recibe exactamente 1 evento evento_atp:vinculado deduplicado por Socket.io	Cliente multiRoomClient recibió exactamente 1 evento evento_atp:vinculado por operación	CORREGIDO	28/11/2026 19:06	01/12/2026 14:37	fix(socket): emitir evento_atp:vinculado en una sola sala multiple
BUG-H60-API-01	Desfase bloqueante de rama frente a develop con conflictos de fusión y migraciones faltantes	Integración / Migraciones	Git / Base de Datos	Crítica	Rama feature/H60-vincular-evento-atp sincronizada con rama de integración y BD limpia	git merge-tree --write-tree origin/develop HEAD y npm run db:migrate	Fusión limpia sin conflictos y migraciones ejecutadas en secuencia completa	Árbol de fusión limpio (0 conflictos) y migraciones ejecutadas hasta 075	CORREGIDO	18/11/2026 23:36	01/12/2026 14:40	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-02	Clasificación errónea de noEncontradas hardcodeada a INCIDENTE y emisión WebSocket sin entidades modificadas	Funcional / Contrato	Service / API Live	Alta	Evento ATP ACTIVO (50000000-...0001), UUIDs inexistentes por tipo y bajas lógicas en prevención, recuperación y social	POST /vinculos con IDs inexistentes y bajas lógicas en 3 grupos + cruce INC1 en prevención; DELETE no-op	Reportar cada ID con su tipo real, sin enmascaramiento cruzado y con 0 emisiones WS ante 0 cambios	noEncontradas clasifica cada tipo real (EVENTO_PREVENCION, RECUPERACION, EVENTO_ASISTENCIA_SOCIAL), sin cruce y wsEmitted: 0 en no-op	CORREGIDO	18/11/2026 23:39	01/12/2026 14:37	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-03	Condición de carrera TOCTOU entre Eventos ATP distintos, respuesta falsa en DELETE concurrente y omisión de actualizado_en	Concurrencia / Auditoría	Repository / API Live	Alta	INC-2026-0001 vinculado a ATP1 y segundo evento ATP2 ACTIVO; fechas iniciales 2026-09-30	10 rondas Promise.all([DELETE /ATP1/vinculos, POST /ATP2/vinculos]) y consulta de actualizado_en en las 4 tablas	Serialización mediante .forUpdate(), respuestas consistentes con filas mutadas y actualizado_en actualizado en las 4 tablas	10/10 rondas estrictamente serializables (0 anomalías) y actualizado_en refrescado en las 4 tablas (2026-12-01T17:37:17.067Z)	CORREGIDO	18/11/2026 23:41	01/12/2026 14:37	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-04	Control RBAC restrictivo en listados de prevención y recuperación y mensajes 403 imprecisos	Seguridad / RBAC	Service / API Live	Alta	Usuarios SUPERVISOR, VINCULADOR_ATP y CALL_CENTER autenticados con JWT firmado	GET /api/eventos-atp, /{id}, /prevencion, /recuperacion con SUPERVISOR/VINCULADOR_ATP; mutaciones con CALL_CENTER	SUPERVISOR y VINCULADOR_ATP reciben 200 OK en consultas y 403 sin eventos_atp:vincular en mutaciones	SUPERVISOR y VINCULADOR_ATP obtienen 200 OK en los listados; todos los 403 de vinculación citan 'eventos_atp:vincular'	CORREGIDO	18/11/2026 23:41	01/12/2026 14:37	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-05	Especificación OpenAPI 3.0 inválida con securitySchemes undefined y respuestas 404/409 omitidas en asistencia social	Contrato API / OpenAPI	OpenAPI Spec	Alta	Servidor activo exponiendo GET /openapi.json y suite openapi.json/__tests__/route.test.ts	GET /openapi.json inspeccionando components.securitySchemes, security, /prevencion, /misiones y /asistencia-social	BearerAuth definido en securitySchemes, 0 refs minúsculas, 404/409 en POST /asistencia-social y endpoints unificados	BearerAuth registrado en todos los endpoints evaluados, 0 refs minúsculas y respuestas 403/404/409 alineadas	CORREGIDO	18/11/2026 23:41	01/12/2026 14:37	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-06	Omisión de sala sala:encargados en emitirEventoAtpVinculado y ausencia de try/catch post-commit	Tiempo Real / Resiliencia	Socket.io / Service	Media	Clientes Socket.io individuales autenticados con JWT en encargado, sala:encargados, supervisor y mapa	POST /api/eventos-atp/50000000-...0001/vinculos y prueba unitaria con falla simulada de emisión	sala:encargados recibe evento_atp:vinculado y error de emisión post-commit queda contenido en try/catch	Las 4 salas individuales recibieron evento_atp:vinculado, cliente anónimo bloqueado y try/catch verificado	CORREGIDO	18/11/2026 23:42	01/12/2026 14:37	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-07	Documentación docs/api desactualizada, consulta N+1 en listado ATP, formato 400 sin errors y brechas en tests	Documentación / Rendimiento	Docs / Service / Tests	Media	Revisión de docs/api/, evento-atp.repository.ts, vinculos/route.ts y suites Vitest	Inspección de contarVinculosPorEventoAtp, respuestas 400 en /vinculos y ejecución focalizada Vitest	Conteo agregado GROUP BY, { message, errors } en 400, docs actualizados y cobertura completa	contarVinculosPorEventoAtp en 4 queries fijas sin bajas lógicas, 400 con { message, errors } en 4 escenarios y 21/21 suites H60 pass	CORREGIDO	18/11/2026 23:43	01/12/2026 14:40	merge: integrar develop en H60 y resolver observaciones de QA
CP-H60-API-01	Listado de Eventos ATP filtrando exclusivamente estado ACTIVO para el selector (CA-2)	Funcional / Consulta	API Live / Integration	Crítica	Eventos ATP registrados en estados ACTIVO (2), FINALIZADO (1) y CANCELADO (1)	GET /api/eventos-atp?estado=ACTIVO con Authorization: Bearer <token_encargado>	HTTP 200 OK retornando únicamente los eventos en estado ACTIVO y excluyendo FINALIZADO/CANCELADO	HTTP 200 OK retornando exclusivamente los 2 registros ACTIVO (ATP-2026-MAYO, ATP-2026-0001) con meta.total: 2	APROBADO	18/11/2026 23:38	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-02	Búsqueda textual y filtrado por delegación en catálogo de Eventos ATP	Funcional / Consulta	API Live	Media	Eventos ATP-2026-MAYO (Sur) y ATP-2026-0001 (Norte) registrados en BD	GET /api/eventos-atp?busqueda=MAYO y ?delegacionId=30000000-...0001 con JWT Encargado	HTTP 200 OK filtrando por coincidencia parcial ilike y por relación evento_atp_delegacion	HTTP 200 OK: busqueda=MAYO retornó ATP-2026-MAYO (total: 1); delegacionId=NORTE retornó total: 1	APROBADO	18/11/2026 23:42	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-03	Consulta de detalle de Evento ATP con vínculos agrupados y totalVinculados (CA-3)	Funcional / Consulta	API Live	Alta	Evento ATP 50000000-...0001 con 4 entidades activas vinculadas y 2 registros en baja lógica	GET /api/eventos-atp/50000000-0000-4000-8000-000000000001 con JWT Encargado	HTTP 200 OK con data.vinculos agrupado en 4 arreglos vigentes y totalVinculados: 4	HTTP 200 OK exponiendo únicamente las 4 entidades activas vinculadas y totalVinculados: 4	APROBADO	18/11/2026 23:38	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-04	Vinculación en lote simultánea de incidente, prevención, recuperación y asistencia social (CA-3, CA-4)	Funcional / Transaccional	API Live / BD	Crítica	Evento ATP ACTIVO y 1 registro de cada una de las 4 tablas	POST /api/eventos-atp/50000000-...0001/vinculos con incidenteIds, eventoPrevencionIds, recuperacionIds y eventoAsistenciaSocialIds	HTTP 200 OK, accion: "VINCULADO" y persistencia atómica de evento_atp_id y actualizado_en en las 4 tablas	HTTP 200 OK vinculando las 4 entidades atómicamente en db.transaction() con actualizado_en actualizado	APROBADO	18/11/2026 23:38	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-05	Reasignación de entidad vinculada previamente a otro Evento ATP reportada en reasignadas	Funcional / Negocio	API Live	Alta	INC-2026-0001 vinculado previamente a ATP1 (50000000-...0001)	POST /api/eventos-atp/50000000-...0002/vinculos con {"incidenteIds":["a0000000-...0001"]}	HTTP 200 OK actualizando evento_atp_id hacia ATP2 e informando eventoAtpIdAnterior en reasignadas	HTTP 200 OK con reasignadas[0].eventoAtpIdAnterior: "50000000-0000-4000-8000-000000000001"	APROBADO	18/11/2026 23:39	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-06	Desvinculación de entidades estableciendo evento_atp_id = NULL sin destruir el registro (CA-5)	Funcional / Integridad	API Live / BD	Crítica	INC-2026-0001 vinculado a ATP2 (50000000-...0002)	DELETE /api/eventos-atp/50000000-...0002/vinculos con {"incidenteIds":["a0000000-...0001"]}	HTTP 200 OK con accion: "DESVINCULADO", evento_atp_id = NULL, actualizado_en actualizado y entidad intacta	HTTP 200 OK y GET /api/incidentes/a0000000-...0001 retorna eventoAtpId: null con datos preservados y actualizadoEn: 2026-12-01T17:37:18.707Z	APROBADO	18/11/2026 23:39	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-07	Preservación de vínculos pertenecientes a otro Evento ATP reportados en noDesvinculadas	Funcional / Negocio	API Live	Alta	INC-2026-0001 vinculado a ATP2 mientras PREV1, REC1 y AS1 pertenecen a ATP1	DELETE /api/eventos-atp/50000000-...0001/vinculos enviando las 4 entidades	Desvincula solo las de ATP1 y reporta INC-2026-0001 en noDesvinculadas sin alterar su vínculo a ATP2	HTTP 200 OK: desvinculó PREV1, REC1, AS1 y reportó INC-2026-0001 en noDesvinculadas con eventoAtpIdAnterior: ATP2	APROBADO	18/11/2026 23:39	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-08	Bloqueo HTTP 409 Conflict al intentar vincular entidades a Evento ATP FINALIZADO o CANCELADO	Regla de Negocio	API Live / Service	Crítica	Eventos ATP-2026-FIN1 (FINALIZADO) y ATP-2026-CAN1 (CANCELADO)	POST /vinculos sobre 50000000-...0099 (FINALIZADO) y 50000000-...0098 (CANCELADO)	HTTP 409 Conflict impidiendo nuevas vinculaciones sobre eventos no activos	HTTP 409 Conflict en ambos casos indicando estado FINALIZADO / CANCELADO	APROBADO	18/11/2026 23:38	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-09	Bloqueo HTTP 409 Conflict al crear asistencia social, recuperación o prevención vinculada a Evento ATP FINALIZADO	Regla de Negocio	API Live	Alta	Evento ATP-2026-FIN1 en estado FINALIZADO, patrulla disponible y recurso con stock	POST /asistencia-social, POST /recuperacion y POST /prevencion con eventoAtpId: "50000000-...0099"	HTTP 409 Conflict rechazando la creación vinculada dentro de transacción con bloqueo .forShare()	HTTP 409 Conflict en los tres endpoints: "El Evento ATP 'ATP-2026-FIN1' no está ACTIVO y no admite vinculaciones."	APROBADO	18/11/2026 23:42	01/12/2026 14:37	merge: integrar develop en H60 y resolver observaciones de QA
CP-H60-API-10	Filtro rápido por eventoAtpId en tablero Kanban de incidentes (CA-6)	Funcional / Filtro	API Live	Crítica	INC-2026-0001 vinculado a ATP1 y INC-2026-0002 sin vincular	GET /api/incidentes?eventoAtpId=50000000-0000-4000-8000-000000000001	HTTP 200 OK retornando exclusivamente incidentes asociados al Evento ATP solicitado	HTTP 200 OK con count: 1 (INC-2026-0001)	APROBADO	18/11/2026 23:39	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-11	Filtro por eventoAtpId en listado de eventos de prevención (CA-6)	Funcional / Filtro	API Live	Alta	PREV-2026-0001 vinculado a ATP1 y PREV-2026-0002 sin vincular	GET /api/eventos-atp/prevencion?eventoAtpId=50000000-0000-4000-8000-000000000001	HTTP 200 OK filtrando eventos de prevención por eventoAtpId	HTTP 200 OK con count: 1 (PREV-2026-0001)	APROBADO	18/11/2026 23:39	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-12	Filtro por eventoAtpId en listado de operativos de recuperación (CA-6)	Funcional / Filtro	API Live	Alta	REC-2026-0001 vinculado a ATP1 y REC-2026-0002 sin vincular	GET /api/eventos-atp/recuperacion?eventoAtpId=50000000-0000-4000-8000-000000000001	HTTP 200 OK filtrando operativos de recuperación por eventoAtpId	HTTP 200 OK con count: 1 (REC-2026-0001)	APROBADO	18/11/2026 23:39	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-13	Filtro por eventoAtpId en listado de eventos de asistencia social (CA-6)	Funcional / Filtro	API Live	Alta	AS-2026-0001 vinculado a ATP1 y AS-2026-0002 dado de baja lógica	GET /api/eventos-atp/asistencia-social?eventoAtpId=50000000-0000-4000-8000-000000000001	HTTP 200 OK filtrando casos vigentes de asistencia social por eventoAtpId	HTTP 200 OK con count: 1 (AS-2026-0001)	APROBADO	18/11/2026 23:39	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-14	Exposición de eventoAtpId en detalle de incidente GET /api/incidentes/{id} (CA-1)	Funcional / Contrato	API Live / Schema	Alta	Incidente INC-2026-0001 consultado antes y después de desvincular	GET /api/incidentes/a0000000-0000-4000-8000-000000000001	HTTP 200 OK incluyendo eventoAtpId (UUID mientras está vinculado y null al desvincular)	HTTP 200 OK con "eventoAtpId": "50000000-...0002" y luego "eventoAtpId": null tras DELETE	APROBADO	18/11/2026 23:39	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-15	Emisión WebSocket evento_atp:vinculado a salas encargado, sala:encargados, supervisor y mapa (CA-7)	Tiempo Real / Socket.io	Integración Live	Crítica	Servidor Socket.io activo con auth JWT en handshake y clientes autenticados en las 4 salas operativas	POST /api/eventos-atp/50000000-...0001/vinculos con las 4 entidades	Los 4 clientes autenticados reciben 1 evento evento_atp:vinculado; cliente anónimo rechazado	Confirmado en vivo: encargado: 1, salaEncargados: 1, supervisor: 1, mapa: 1, multiRoomClient: 1 y anon: ok=false	APROBADO	18/11/2026 23:42	01/12/2026 14:37	fix(socket): emitir evento_atp:vinculado en una sola sala multiple
CP-H60-API-16	Rechazo HTTP 401 Unauthorized sin token Bearer JWT en rutas protegidas de H60 (CA-8)	Seguridad / Auth	API Live / Route	Crítica	Petición sin cabecera Authorization	POST /api/eventos-atp/50000000-...0001/vinculos sin cabeceras de autenticación	HTTP 401 Unauthorized rechazando acceso anónimo	HTTP 401 Unauthorized: "Se requiere cabecera de autenticación Authorization: Bearer <token>."	APROBADO	18/11/2026 23:38	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-17	Rechazo HTTP 403 Forbidden para usuario autenticado sin permiso eventos_atp:vincular (CA-8)	Seguridad / RBAC	API Live / Vitest	Crítica	Usuarios callcenter@valdivia.cl y supervisor@valdivia.cl sin permiso eventos_atp:vincular	POST y DELETE /api/eventos-atp/50000000-...0001/vinculos con JWT de Call Center y Supervisor	HTTP 403 Forbidden citando explícitamente el permiso 'eventos_atp:vincular'	HTTP 403 Forbidden: "Acceso denegado. Se requiere el permiso 'eventos_atp:vincular' para vincular o desvincular entidades de un Evento ATP."	APROBADO	18/11/2026 23:38	01/12/2026 14:37	merge: integrar develop en H60 y resolver observaciones de QA
CP-H60-API-18	Validación Zod HTTP 400 Bad Request con arreglo estructurado errors ante UUID inválido, JSON malformado o payload vacío	Validación / Borde	API Live / Schema	Media	Token Encargado válido	POST /no-es-uuid/vinculos, JSON {invalid, payload {} y {"incidenteIds":["no-es-uuid"]}	HTTP 400 Bad Request con { message, errors: [{ campo, mensaje }] } en todos los escenarios	HTTP 400 Bad Request retornando { message, errors } estructurado en los 4 escenarios	APROBADO	18/11/2026 23:42	01/12/2026 14:37	merge: integrar develop en H60 y resolver observaciones de QA
CP-H60-API-19	Rechazo HTTP 404 Not Found cuando el Evento ATP indicado no existe	Manejo de Errores	API Live	Alta	UUID de Evento ATP inexistente (50000000-0000-4000-8000-999999999999)	POST /api/eventos-atp/50000000-...9999/vinculos y POST /asistencia-social con eventoAtpId inexistente	HTTP 404 Not Found indicando que el Evento ATP no existe	HTTP 404 Not Found en ambos endpoints	APROBADO	18/11/2026 23:42	01/12/2026 14:37	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-20	Ejecución de migración 075 sobre BD limpia y verificación de suites Vitest, ESLint, TypeScript y Next Build	Integridad BD / Automatización	Migración / CI	Crítica	BD limpia con 001–075 y entorno Node/Vitest tras commits finales	npm run db:migrate, npx tsc --noEmit, npm run lint, npm run build y npm test	Compilación limpia, 0 errores estáticos, suites focalizadas H60 y suite global en verde	db:migrate limpio (001–075), 0 errores tsc/eslint, build en 451ms/3.9s, 21/21 H60 (233 tests) y 126/126 globales (1279 tests)	APROBADO	18/11/2026 23:43	01/12/2026 14:40	merge: integrar origin/develop en feature/H60-vincular-evento-atp y renumerar migracion 075
CP-H60-API-21	Filtro por eventoAtpId en listado de misiones GET /api/misiones y validación UUID (CA-6)	Funcional / Filtro	API Live / Vitest	Alta	Misiones asociadas a INC1, PREV1, REC1 vinculados a ATP1 y INC2 sin vínculo	GET /api/misiones?eventoAtpId=50000000-...0001 y ?eventoAtpId=no-es-uuid	HTTP 200 OK retornando MIS-INC-001, MIS-PREV-001 y MIS-REC-001 (excluyendo MIS-INC-002), y 400 ante UUID inválido	HTTP 200 OK con ['MIS-REC-001', 'MIS-PREV-001', 'MIS-INC-001'] y 400 Bad Request (Invalid UUID)	APROBADO	01/12/2026 13:12	01/12/2026 14:37	feat(misiones): filtrar listado por Evento ATP de la entidad de origen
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
# Resultado observado: 0 errores, 0 advertencias (código de salida 0)

# 3. Compilación de producción
npm run build
# Resultado observado: ✓ Compiled successfully in 451ms / Finished TypeScript in 3.9s / ✓ Generating static pages using 15 workers (30/30) in 325ms

# 4. Ejecución filtrada por HU-60 con Vitest
npm test -- -t "\(H60\)"
# Resultado observado: Test Files 12 passed | 114 skipped (126), Tests 54 passed | 1225 skipped (1279)

# 5. Ejecución dirigida de los 21 archivos relacionados con H60
npx vitest run \
  src/modules/eventos-atp/__tests__/vinculacion.schema.test.ts \
  src/modules/eventos-atp/__tests__/vinculacion.service.test.ts \
  src/modules/eventos-atp/__tests__/vinculacion.repository.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.test.ts \
  src/modules/eventos-atp/__tests__/recuperacion.service.test.ts \
  src/modules/eventos-atp/__tests__/asistencia-social.schema.test.ts \
  src/modules/misiones/__tests__/mision-listado.test.ts \
  src/app/api/eventos-atp/__tests__/route.test.ts \
  "src/app/api/eventos-atp/[id]/__tests__/route.test.ts" \
  "src/app/api/eventos-atp/[id]/vinculos/__tests__/route.test.ts" \
  src/app/api/eventos-atp/prevencion/__tests__/route.test.ts \
  src/app/api/eventos-atp/recuperacion/__tests__/route.test.ts \
  "src/app/api/eventos-atp/recuperacion/[id]/__tests__/route.test.ts" \
  src/app/api/misiones/__tests__/route.test.ts \
  src/lib/db/migrations/__tests__/075_evento_atp_vinculacion.test.ts \
  src/lib/socket/__tests__/evento-atp.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.schema.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.service.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
# Resultado observado: Test Files 21 passed (21), Tests 233 passed (233)

# 6. Suite completa de la API
npm test
# Resultado observado: Test Files 126 passed (126), Tests 1279 passed (1279)
```

### 5.2. Verificación de Integración Git y Migración `075` en PostgreSQL 16

```bash
# 1. Verificación de fusión limpia frente a origin/develop (Re-Test BUG-H60-API-12)
git merge-tree --write-tree origin/develop HEAD
# Resultado observado: código de salida 0 — árbol ea028be3ad9f5b393c51573380ae25f78c6fcbac (0 conflictos)

# 2. Verificación de migraciones en base de datos limpia PostgreSQL 16 + PostGIS
docker exec grupo1_postgres psql -U sgrai -d postgres -c "CREATE DATABASE sgrai_qa_h60_r4 TEMPLATE template_postgis;"
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h60_r4" npm run db:migrate
# Salida observada (extracto final):
# [OK] Migración Kysely ejecutada con éxito: "072_evento_atp_base"
# [OK] Migración Kysely ejecutada con éxito: "073_permiso_reportes_crear_y_adjuntos"
# [OK] Migración Kysely ejecutada con éxito: "074_cierre_mision_cuadrilla_campos_reporte"
# [OK] Migración Kysely ejecutada con éxito: "075_evento_atp_vinculacion"
# Todas las migraciones se completaron correctamente.
```

### 5.3. Pruebas HTTP Replicables mediante cURL

Los comandos siguientes fueron ejecutados el `01/12/2026` entre `14:37` y `14:38` contra el servidor compilado en `http://localhost:3099` (`NODE_ENV=production npx tsx src/server.ts`) conectado a PostgreSQL 16 (`sgrai_qa_h60_r4`) y Redis (`redis://localhost:6001`).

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

#### Caso 2: Vinculación en Lote de las 4 Entidades (`200 OK` — `CP-H60-API-04`, `CP-H60-API-15`)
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
    "ocurridoEn": "2026-12-01T17:37:17.078Z"
  }
}
```
*(Emisiones WebSocket autenticadas registradas en vivo: `encargado: 1`, `salaEncargados: 1`, `supervisor: 1`, `mapa: 1`, `multiRoomClient: 1`.)*

#### Caso 3: Exclusión de Bajas Lógicas en Prevención, Recuperación y Asistencia Social (`BUG-H60-API-16`)
```bash
curl -s -i -X DELETE "http://localhost:3099/api/eventos-atp/50000000-0000-4000-8000-000000000001/vinculos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{
    "eventoPrevencionIds": ["b0000000-0000-4000-8000-000000000003"],
    "recuperacionIds": ["c0000000-0000-4000-8000-000000000003"]
  }'
```
**Respuesta HTTP/JSON obtenida:**
```http
HTTP/1.1 200 OK
content-type: application/json

{
  "message": "Entidades desvinculadas del Evento ATP exitosamente.",
  "data": {
    "eventoAtpId": "50000000-0000-4000-8000-000000000001",
    "accion": "DESVINCULADO",
    "entidades": {"incidentes":[],"eventosPrevencion":[],"recuperaciones":[],"eventosAsistenciaSocial":[]},
    "reasignadas": [],
    "noEncontradas": [
      {"tipo":"EVENTO_PREVENCION","id":"b0000000-0000-4000-8000-000000000003"},
      {"tipo":"RECUPERACION","id":"c0000000-0000-4000-8000-000000000003"}
    ],
    "noDesvinculadas": [],
    "vinculadoPorId": "00000000-0000-4000-8000-000000000003",
    "ocurridoEn": "2026-12-01T17:38:45.702Z"
  }
}
```
*(Posteriormente `GET /api/eventos-atp/50000000-0000-4000-8000-000000000001` retornó `totalVinculados: 0`.)*

#### Caso 4: Control RBAC `VINCULADOR_ATP` y Consistencia OpenAPI (`BUG-H60-API-13`, `BUG-H60-API-14`)
```bash
curl -s -i "http://localhost:3099/api/eventos-atp/prevencion?limit=2" \
  -H "Authorization: Bearer <TOKEN_JWT_VINCULADOR_ATP>"

curl -s -i "http://localhost:3099/api/eventos-atp/recuperacion?limit=2" \
  -H "Authorization: Bearer <TOKEN_JWT_VINCULADOR_ATP>"

curl -s -i "http://localhost:3099/api/eventos-atp/recuperacion/c0000000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer <TOKEN_JWT_VINCULADOR_ATP>"

curl -s "http://localhost:3099/openapi.json" | jq -c '{
  prevencion403: .paths["/api/eventos-atp/prevencion"].get.responses["403"].description,
  recuperacion403: .paths["/api/eventos-atp/recuperacion"].get.responses["403"].description,
  recuperacionId403: .paths["/api/eventos-atp/recuperacion/{id}"].get.responses["403"].description,
  misionesSecurity: .paths["/api/misiones"].get.security
}'
```
**Respuestas HTTP/JSON obtenidas:**
* `GET /api/eventos-atp/prevencion`: `HTTP/1.1 200 OK` (`"Eventos de prevención obtenidos exitosamente."`).
* `GET /api/eventos-atp/recuperacion`: `HTTP/1.1 200 OK` (`"Operativos de recuperación obtenidos exitosamente."`).
* `GET /api/eventos-atp/recuperacion/{id}`: `HTTP/1.1 200 OK` (`"Detalle de operativo de recuperación obtenido exitosamente."`).
* `GET /openapi.json`:
  ```json
  {"prevencion403":"Acceso denegado. Se requiere permiso 'prevencion:eventos:leer' o 'eventos_atp:vincular'","recuperacion403":"Acceso denegado. Se requiere permiso 'recuperacion:leer', 'misiones:leer', 'recuperacion:crear', 'misiones:asignar' o 'eventos_atp:vincular'","recuperacionId403":"Acceso denegado. Se requiere permiso 'recuperacion:leer', 'misiones:leer', 'recuperacion:crear', 'misiones:asignar' o 'eventos_atp:vincular'","misionesSecurity":[{"BearerAuth":[]}]}
  ```

#### Caso 5: Filtro `eventoAtpId` en Misiones (`CP-H60-API-21`), Paginación en Recuperación (`BUG-H60-API-10`) y Bloqueo `FINALIZADO` (`CP-H60-API-08`)
```bash
curl -s -i "http://localhost:3099/api/misiones?eventoAtpId=50000000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>"

curl -s -i "http://localhost:3099/api/eventos-atp/recuperacion?pagina=2&limite=1" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>"

curl -s -i -X POST "http://localhost:3099/api/eventos-atp/50000000-0000-4000-8000-000000000099/vinculos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{"incidenteIds":["a0000000-0000-4000-8000-000000000001"]}'
```
**Respuestas HTTP/JSON obtenidas:**
* `GET /api/misiones?eventoAtpId=ATP1` (con `INC1`, `PREV1`, `REC1` vinculados): `HTTP/1.1 200 OK` retornando `['MIS-REC-001', 'MIS-PREV-001', 'MIS-INC-001']`; tras desvincular las entidades retorna `data: []` (`meta.total: 0`).
* `GET /api/eventos-atp/recuperacion?pagina=2&limite=1`: `HTTP/1.1 200 OK` retornando `['REC-2026-0001']` (`meta: {"total":2,"page":2,"limit":1,"totalPages":2,"hasNext":false,"hasPrev":true}`).
* `POST /vinculos` sobre `ATP-2026-FIN1` (`FINALIZADO`): `HTTP/1.1 409 Conflict` -> `{"message":"El Evento ATP 'ATP-2026-FIN1' se encuentra en estado FINALIZADO y no admite nuevas vinculaciones."}`.

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (Alcance Backend API)

| Criterio de Aceptación (CA) | Cobertura en `sgrai-api` | Casos / Defectos Asociados | Estado QA |
|---|---|---|:---:|
| **CA-1:** Selector de vinculación en drawer de incidente, prevención, recuperación y asistencia social | `GET /api/incidentes/{id}`, `GET /api/eventos-atp/recuperacion/{id}` y los 4 listados exponen `eventoAtpId` con OpenAPI y RBAC alineados para roles con `eventos_atp:vincular` (el selector visual pertenece a `sgrai-web`) | `CP-H60-API-04`, `CP-H60-API-14`, `BUG-H60-API-09`, `BUG-H60-API-13`, `BUG-H60-API-14` | **CUMPLIDO EN API** |
| **CA-2:** El selector lista únicamente Eventos ATP en estado `ACTIVO` y bloquea `FINALIZADO` | `GET /api/eventos-atp?estado=ACTIVO`, bloqueos `409` en vinculación y creación directa, y migración `075_evento_atp_vinculacion.ts` verificados sobre PostgreSQL 16 sin conflictos frente a `origin/develop` | `CP-H60-API-01`, `CP-H60-API-08`, `CP-H60-API-09`, `BUG-H60-API-08`, `BUG-H60-API-12` | **CUMPLIDO EN API** |
| **CA-3:** Desde detalle de Evento ATP permitir vinculación múltiple/en lote | `GET /api/eventos-atp/{id}` expone vínculos agrupados y `POST /api/eventos-atp/{id}/vinculos` procesa lotes con clasificación exacta de `noEncontradas` (incluyendo bajas lógicas) y `reasignadas` | `CP-H60-API-03`, `CP-H60-API-04`, `CP-H60-API-05`, `BUG-H60-API-02`, `BUG-H60-API-16` | **CUMPLIDO EN API** |
| **CA-4:** Al confirmar vinculación actualizar `evento_atp_id` en las cuatro tablas | Actualización atómica transaccional con bloqueo `.forUpdate()`, `RETURNING`, exclusión de bajas lógicas y refresco de `actualizado_en` en `incidente`, `evento_prevencion`, `recuperacion` y `evento_asistencia_social` | `CP-H60-API-04`, `BUG-H60-API-03`, `BUG-H60-API-16` | **CUMPLIDO EN API** |
| **CA-5:** Permitir desvincular estableciendo `evento_atp_id = NULL` sin destruir el registro | `DELETE /api/eventos-atp/{id}/vinculos` fija `evento_atp_id = NULL`, actualiza `actualizado_en` y preserva el registro íntegro con serialización concurrente verificada (`10/10` rondas) | `CP-H60-API-06`, `CP-H60-API-07`, `BUG-H60-API-03`, `BUG-H60-API-16` | **CUMPLIDO EN API** |
| **CA-6:** Filtro rápido por `eventoAtpId` en tablero Kanban de incidentes y listados del Centro de Mando | Filtro `eventoAtpId` operativo y documentado en `incidentes`, `prevencion`, `recuperacion` (con paginación `pagina/limite` y `page/limit`), `asistencia-social` y `misiones`, con OpenAPI unificado | `CP-H60-API-10` a `13`, `CP-H60-API-21`, `BUG-H60-API-10`, `BUG-H60-API-13` a `15` | **CUMPLIDO EN API** |
| **CA-7:** Emitir evento WebSocket `evento_atp:vinculado` a `encargado`, `supervisor` y `mapa` | Emisión multi-sala deduplicada (`1` evento por cliente multi-sala) a `encargado`, `sala:encargados`, `supervisor` y `mapa`, autenticación JWT en handshake y `try/catch` post-commit verificados en vivo | `CP-H60-API-15`, `BUG-H60-API-06`, `BUG-H60-API-11` | **CUMPLIDO EN API** |
| **CA-8:** Requerir permiso RBAC `eventos_atp:vincular` | Permiso migrado y asignado a Administrador y Encargado; validación `401`/`403` operativa en `/vinculos` y acceso de lectura consistente para roles con `eventos_atp:vincular` en catálogos de soporte | `CP-H60-API-16`, `CP-H60-API-17`, `CP-H60-API-20`, `BUG-H60-API-04`, `BUG-H60-API-05`, `BUG-H60-API-13`, `BUG-H60-API-14` | **CUMPLIDO EN API** |

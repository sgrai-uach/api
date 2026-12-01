# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-60 — Vincular y Desvincular Entidades a Evento ATP (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP, Incidentes y Misiones (`sgrai-api`).  
> **Historia de Usuario:** HU-60 — *"Como Encargado quiero vincular y desvincular incidentes, eventos de prevención, operativos de recuperación y casos de asistencia social a una Alerta Temprana Preventiva (ATP) activa, para mantener una trazabilidad integral y clasificar todo el despliegue operativo y social desencadenado a partir de un mismo fenómeno o amenaza climática comunal."*  
> **Desarrollador Asignado:** Jonagu1  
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
>  
> **Endpoints Auditados:** `GET|POST /api/eventos-atp`, `GET /api/eventos-atp/{id}`, `POST|DELETE /api/eventos-atp/{id}/vinculos`, `GET|POST /api/eventos-atp/prevencion`, `GET|POST /api/eventos-atp/recuperacion`, `GET /api/eventos-atp/recuperacion/{id}`, `GET|POST /api/eventos-atp/asistencia-social`, `GET /api/incidentes`, `GET /api/incidentes/{id}`, `GET /api/misiones`, `GET /openapi.json`.  
> **Migraciones Evaluadas:** `072_evento_atp_base.ts`, `073_evento_atp_vinculacion.ts`, `073_permiso_reportes_crear_y_adjuntos.ts`.  
> **Fecha de Auditoría Inicial (Ronda 1):** 18/11/2026 23:43.  
> **Fecha de Re-Test (Ronda 2):** 28/11/2026 19:08.  
> **Fecha de Re-Test (Ronda 3):** 01/12/2026 13:15.  
> **Estado de Certificación:** 🔴 **RECHAZADO — PENDIENTE DE SUBSANACIÓN (4 Defectos Abiertos en Re-Test Ronda 3; 11 Defectos de Rondas 1 y 2 Corregidos)**.

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se ejecutó la tercera ronda de auditoría técnica (Re-Test Ronda 3) sobre la rama `feature/H60-vincular-evento-atp` en `sgrai-api` tras la incorporación de los commits orientados a subsanar los defectos `BUG-H60-API-08` a `BUG-H60-API-11` y el filtrado por `eventoAtpId` en `GET /api/misiones`. La auditoría comprendió inspección forense de los 58 archivos diferenciados respecto a `origin/develop` y `develop`, simulación de fusión mediante `git merge-tree --write-tree origin/develop HEAD`, ejecución de migraciones sobre PostgreSQL 16 + PostGIS en base limpia, base con registros históricos en estado `CERRADO` y simulación de historial con migración `074`, validación estática (`npx next typegen`, `tsc --noEmit`, `npm run lint`), compilación de producción (`npm run build`), ejecución completa y focalizada de suites en Vitest, inspección del contrato `GET /openapi.json` y pruebas en vivo sobre el servidor compilado (`src/server.ts` + Redis Pub/Sub + Socket.io con autenticación JWT en handshake y clientes multi-sala).

Los **4 defectos abiertos de Ronda 2 (`BUG-H60-API-08`, `BUG-H60-API-09`, `BUG-H60-API-10` y `BUG-H60-API-11`) fueron corregidos y verificados en vivo**. No obstante, durante el Re-Test se detectaron **4 nuevos hallazgos reales** derivados de la integración parcial con `develop`, el avance de `origin/develop`, registros duplicados en OpenAPI y omisiones documentales (`BUG-H60-API-12` a `BUG-H60-API-15`), por lo que la historia permanece en estado **RECHAZADO** hasta resolver dichas observaciones.

| Métrica de Calidad | Ronda 1 (18/11/2026) | Ronda 2 (28/11/2026) | Ronda 3 (01/12/2026) | Observaciones Técnicas |
|---|:---:|:---:|:---:|---|
| **Total de Casos de Prueba en Matriz** | **27** | **31** | **36** | 4 nuevos defectos (`BUG-H60-API-12` a `15`) + 11 defectos cerrados (`01` a `11`) + 21 casos funcionales/seguridad/integración (`CP-H60-API-01` a `21`) |
| **Casos Aprobados / Corregidos** | **20** | **27** | **32** | 21 casos funcionales/integración/seguridad aprobados + 11 defectos subsanados |
| **Defectos Abiertos (Open)** | **7** | **4** | **4** | **1 Alto (`BUG-H60-API-12`), 2 Medios (`BUG-H60-API-13`, `BUG-H60-API-14`), 1 Bajo (`BUG-H60-API-15`)** |
| **Casos Bloqueados (Blocked)** | **0** | **0** | **0** | PostgreSQL 16 + PostGIS, Redis Pub/Sub y servidor HTTP/Socket.io plenamente operativos |
| **Tasa de Aprobación Actual (% Pass)** | **74.1%** | **87.1%** | **88.9%** | Se requiere 100.0% (0 defectos abiertos) para certificar integración a `develop` |
| **Suite Focalizada H60 (Vitest)** | **8 archivos / 63 tests** | **15 archivos / 124 tests** | **19 archivos / 188 tests** | Incluye módulos `eventos-atp`, `incidentes`, `misiones`, migración `073`, Socket.io y OpenAPI |
| **Filtro Vitest `-t "\(H60\)"`** | **8 archivos / 39 tests** | **13 archivos / 55 tests** | **12 archivos / 54 tests** | 54 pruebas etiquetadas `(H60)` aprobadas y 1186 omitidas (en H76 se renombró el `describe` de prevención) |
| **Suite Completa de la API (Vitest)** | **69 archivos / 804 tests** | **106 archivos / 1120 tests** | **120 archivos / 1240 tests** | 100% de la suite unitaria y de rutas en verde |
| **Análisis Estático ESLint (`npm run lint`)** | **0 errores (11 warnings)** | **0 errores / 0 advertencias** | **0 errores / 0 advertencias** | Sin observaciones estáticas |
| **Chequeo de Tipos (`tsc --noEmit`)** | **0 errores** | **0 errores** | **0 errores** | Verificado tras `npx next typegen` |
| **Compilación (`npm run build`)** | **Exitosa** | **Exitosa** | **Exitosa** | Next.js 16.3.4 (Turbopack): compilación en 2.2s y TypeScript en 12.5s |

---

## 2. Registro Técnico de Defectos Detectados

### 2.1. Defectos Abiertos Detectados en Re-Test Ronda 3 (01/12/2026)

#### `BUG-H60-API-12`: Conflicto de Fusión frente a `origin/develop` en `docs/api/incidentes.md` y Colisión de Prefijo Numérico `073_` en Migración Kysely
* **Severidad:** **ALTA** (Bloqueante de Integración Git / Pull Request y Secuencia de Migraciones Kysely).
* **Estado:** 🔴 **`ABIERTO` (Rechazado en Code Review — 01/12/2026)**.
* **Archivos Afectados:**
  * `docs/api/incidentes.md` (línea 78)
  * `src/lib/db/migrations/073_evento_atp_vinculacion.ts`
  * `src/lib/db/migrations/073_permiso_reportes_crear_y_adjuntos.ts`
* **Descripción Técnica del Defecto:**  
  La rama `feature/H60-vincular-evento-atp` integró una revisión anterior de `develop` (`merge: integrar develop en feature/H60-vincular-evento-atp`), quedando desfasada en 16 commits respecto a `origin/develop`. Al evaluar la fusión real contra `origin/develop`, Git reporta conflicto de contenido en `docs/api/incidentes.md` (tabla §2, fila `GET /api/incidentes`, modificada por H60 y por el cierre de misión de cuadrilla en `origin/develop`). Adicionalmente, la rama mantiene el archivo `073_evento_atp_vinculacion.ts` colisionando en prefijo numérico con `073_permiso_reportes_crear_y_adjuntos.ts` (proveniente de `develop`), mientras `origin/develop` ya ocupa el prefijo `074` (`074_cierre_mision_cuadrilla_campos_reporte.ts`). En simulación de base de datos en estado `origin/develop`, la ejecución de `npm run db:migrate` elimina la entrada `074_cierre_mision_cuadrilla_campos_reporte` por reconciliación huérfana y posiciona lexicográficamente `073_evento_atp_vinculacion` antes que `073_permiso_reportes_crear_y_adjuntos`.
* **Pasos para Reproducir:**
  1. Ejecutar `git merge-tree --write-tree origin/develop HEAD`.
  2. Listar archivos en `src/lib/db/migrations/` y ejecutar `npm run db:migrate` sobre una base con historial de `origin/develop` (`073_permiso_reportes_crear_y_adjuntos` y `074_cierre_mision_cuadrilla_campos_reporte`).
* **Evidencia Real Obtenida:**
  ```text
  CONFLICTO (contenido): Conflicto de fusión en docs/api/incidentes.md
  [RECONCILIACIÓN] Eliminada entrada huérfana en kysely_migration: "074_cierre_mision_cuadrilla_campos_reporte" (archivo ausente en la rama actual)
  [OK] Migración Kysely ejecutada con éxito: "073_evento_atp_vinculacion"
  ```
* **Sugerencia Técnica de Corrección:**  
  Integrar `origin/develop` en `feature/H60-vincular-evento-atp` resolviendo el conflicto en `docs/api/incidentes.md` preservando ambos cambios (`eventoAtpId` de H60 y los campos de cierre de cuadrilla), y renumerar `073_evento_atp_vinculacion.ts` (y su suite de prueba) al siguiente correlativo disponible tras `074` (ej. `075_evento_atp_vinculacion.ts`).

---

#### `BUG-H60-API-13`: Registro Duplicado de `GET /api/eventos-atp/prevencion` en `src/lib/openapi/index.ts` y Discrepancia RBAC Ruta vs Servicio
* **Severidad:** **MEDIA** (Contrato OpenAPI 3.0 y Consistencia RBAC).
* **Estado:** 🔴 **`ABIERTO` (Rechazado en Code Review — 01/12/2026)**.
* **Archivos Afectados:**
  * `src/lib/openapi/index.ts` (líneas 2291–2324 vs líneas 3320–3345)
  * `src/app/api/eventos-atp/prevencion/route.ts` (líneas 42–46)
  * `src/modules/eventos-atp/evento-prevencion.service.ts` (líneas 305–314)
* **Descripción Técnica del Defecto:**  
  Tras la integración con `develop`, `src/lib/openapi/index.ts` registra dos veces el endpoint `GET /api/eventos-atp/prevencion` mediante `registry.registerPath`: primero en la sección H76/H34 (líneas 2291–2324, con resumen `"Listar eventos y misiones de prevención con paginación y filtros (H76 / H34)"` y `403` `"Acceso denegado. Se requiere permiso 'prevencion:eventos:leer'"`) y nuevamente en la sección H60 (líneas 3320–3345). En la especificación generada por `GET /openapi.json`, el bloque H60 sobrescribe silenciosamente la documentación H76 y declara como `403` `"Acceso denegado. Requiere permiso eventos_atp:vincular o un permiso de consulta del módulo"`. Sin embargo, la capa de ruta (`prevencion/route.ts:42-46`) únicamente autoriza `prevencion:eventos:leer` o `eventos_atp:vincular`, bloqueando antes de llegar al servicio otros permisos de consulta (`prevencion:eventos:crear`, `misiones:leer`) que sí figuran en `listarEventosPrevencionService`.
* **Pasos para Reproducir:**
  1. Consultar `GET /openapi.json` e inspeccionar `paths["/api/eventos-atp/prevencion"].get`.
  2. Comparar los arreglos de permisos en `src/app/api/eventos-atp/prevencion/route.ts:44` y `src/modules/eventos-atp/evento-prevencion.service.ts:307-311`.
* **Evidencia Real Obtenida (`GET /openapi.json`):**
  ```json
  {
    "summary": "Listar eventos de prevención",
    "responses": {
      "403": {
        "description": "Acceso denegado. Requiere permiso eventos_atp:vincular o un permiso de consulta del módulo"
      }
    }
  }
  ```
* **Sugerencia Técnica de Corrección:**  
  Consolidar un único `registry.registerPath` para `GET /api/eventos-atp/prevencion` en `src/lib/openapi/index.ts` (eliminando el registro duplicado de líneas 3320–3345 y manteniendo la documentación unificada H76 + H60 `eventoAtpId`), y alinear exactamente la lista de permisos aceptados entre el route handler y el servicio con la descripción `403` de OpenAPI.

---

#### `BUG-H60-API-14`: Contradicción RBAC/OpenAPI en `GET /api/eventos-atp/recuperacion` y `GET /api/eventos-atp/recuperacion/{id}`
* **Severidad:** **MEDIA** (Seguridad RBAC, Contrato OpenAPI 3.0 y Consistencia Operativa).
* **Estado:** 🔴 **`ABIERTO` (Rechazado en Code Review — 01/12/2026)**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/recuperacion.service.ts` (líneas 606–630, 641, 672)
  * `src/app/api/eventos-atp/recuperacion/route.ts` (línea 54)
  * `src/lib/openapi/index.ts` (líneas 1988 y 2028)
  * `docs/api/eventos-atp.md` (líneas 97)
* **Descripción Técnica del Defecto:**  
  Al unificar `GET /api/eventos-atp/recuperacion` con `listarRecuperacionesService`, el servicio aplica `verificarPermiso(usuarioId, PERMISO_LEER_RECUPERACION)` (línea 641), restringiendo estrictamente el listado al permiso `'recuperacion:leer'` y rechazando incluso roles que poseen `'eventos_atp:vincular'` o `'misiones:leer'`. En contradicción directa:
  1. `src/lib/openapi/index.ts:1988` documenta el `403` de `GET /api/eventos-atp/recuperacion` como `"Acceso denegado. Se requiere permiso 'recuperacion:leer', 'misiones:leer', 'recuperacion:crear' o 'misiones:asignar'"`.
  2. `docs/api/eventos-atp.md:97` afirma que los `GET` de prevención y recuperación aceptan `'eventos_atp:vincular'` o permisos de consulta del módulo.
  3. De manera inversa, `GET /api/eventos-atp/recuperacion/{id}` llama a `verificarAutorizacionLecturaRecuperacion` (que sí acepta `'recuperacion:leer'`, `'misiones:leer'`, `'recuperacion:crear'` o `'misiones:asignar'`), pero `src/lib/openapi/index.ts:2028` documenta únicamente `"Se requiere permiso 'recuperacion:leer'"`.
* **Pasos para Reproducir:**
  1. Autenticarse con un rol que posea `'eventos_atp:vincular'` y `'misiones:leer'` (sin `'recuperacion:leer'`).
  2. Ejecutar `GET /api/eventos-atp/recuperacion` y `GET /api/eventos-atp/recuperacion/c0000000-0000-4000-8000-000000000001`.
  3. Comparar con `GET /openapi.json` (`responses["403"]` en ambos endpoints).
* **Evidencia Real Obtenida (API Live):**
  * `GET /api/eventos-atp/recuperacion` -> `HTTP/1.1 403 Forbidden`: `{"message":"No cuenta con el permiso requerido: recuperacion:leer"}`.
  * `GET /api/eventos-atp/recuperacion/c0000000-0000-4000-8000-000000000001` -> `HTTP/1.1 200 OK`.
* **Sugerencia Técnica de Corrección:**  
  Alinear el control RBAC de `listarRecuperacionesService` (habilitando `eventos_atp:vincular` / permisos de lectura declarados en OpenAPI y `docs/api/eventos-atp.md`, o ajustando explícitamente el contrato si solo debe permitirse `recuperacion:leer`) y corregir ambas descripciones `403` en `src/lib/openapi/index.ts` para que reflejen exactamente los permisos evaluados en ejecución.

---

#### `BUG-H60-API-15`: Documentación `/docs/api/` Desactualizada tras la Incorporación de Filtro en Misiones e Integración con `develop`
* **Severidad:** **BAJA** (Documentación Técnica de API para Clientes `sgrai-web` / `sgrai-pwa`).
* **Estado:** 🔴 **`ABIERTO` (Rechazado en Code Review — 01/12/2026)**.
* **Archivos Afectados:**
  * `docs/api/misiones.md` (líneas 44, 69–82)
  * `docs/api/eventos-atp.md` (líneas 90, 1439, 1455–1504, 1509, 1661, 1746–1756)
  * `src/lib/openapi/index.ts` (líneas 1398–1424)
* **Descripción Técnica del Defecto:**  
  Con posterioridad a la fusión de `develop` y la incorporación del filtro `eventoAtpId` en `GET /api/misiones` (`feat(misiones): filtrar listado por Evento ATP de la entidad de origen`), la documentación de consumo en `/docs/api/` presenta brechas concretas:
  1. `docs/api/misiones.md` no incorpora `eventoAtpId` en la tabla de Query Params de `GET /api/misiones` (líneas 69–82) ni en la matriz §2, y la descripción OpenAPI de `GET /api/misiones` en `src/lib/openapi/index.ts:1403` no menciona el nuevo filtro (además de mantener cabecera manual `authorization` en lugar de `BearerAuth`).
  2. `docs/api/eventos-atp.md` conserva numeración de secciones duplicada (`## 12.` en líneas 1439 y 1661; `## 13.` en líneas 1509, 1746 y 1756), la tabla §13 de H60 (líneas 1750–1751) continúa listando parámetros legados `pagina, limite` para `/prevencion` en lugar de `page, limit` y omite `GET /api/misiones`, mientras que el ejemplo JSON de `GET /api/eventos-atp/recuperacion/{id}` (líneas 1455–1504) omite el atributo `eventoAtpId`.
* **Pasos para Reproducir:**
  1. Inspeccionar la tabla de parámetros de `GET /api/misiones` en `docs/api/misiones.md:69-82`.
  2. Inspeccionar encabezados y secciones 12–13 de `docs/api/eventos-atp.md`.
* **Evidencia Real Obtenida:**
  * Búsqueda de `eventoAtpId` en `docs/api/misiones.md`: `0` coincidencias.
  * Encabezados en `docs/api/eventos-atp.md`: líneas `1439` (`## 12.`), `1509` (`## 13.`), `1661` (`## 12.`), `1746` (`## 13.`) y `1756` (`## 13.`).
* **Sugerencia Técnica de Corrección:**  
  Documentar `eventoAtpId` en `docs/api/misiones.md` y en la descripción OpenAPI de `GET /api/misiones`; renumerar sin duplicados las secciones finales de `docs/api/eventos-atp.md`, actualizar la tabla de filtros H60 con `page`/`limit` y `GET /api/misiones?eventoAtpId=...`, e incluir `eventoAtpId` en el ejemplo de respuesta de `GET /api/eventos-atp/recuperacion/{id}`.

---

### 2.2. Defectos de Rondas 1 y 2 Verificados y Cerrados en Re-Test

| ID Defecto | Ronda Origen | Severidad Original | Estado Re-Test | Verificación Técnica Ejecutada | Commit de Corrección |
|---|:---:|:---:|:---:|---|---|
| **`BUG-H60-API-08`** | Ronda 2 | Crítica | 🟢 **CORREGIDO** | Re-Test `test-mig-073.ts` sobre PostgreSQL 16 (01/12/2026): `up(db)` ejecuta `DROP CONSTRAINT IF EXISTS evento_atp_estado_valido` antes de `UPDATE evento_atp SET estado = 'FINALIZADO' WHERE estado = 'CERRADO'`. Fila `ATP-2026-CERR1` convertida a `FINALIZADO` sin `SQLSTATE 23514` y restricción `CHECK` recreada correctamente. Aserción de orden relativo agregada en `073_evento_atp_vinculacion.test.ts`. | `fix(db): reordenar migracion 073 para renombrar CERRADO antes del CHECK` |
| **`BUG-H60-API-09`** | Ronda 2 | Alta | 🟢 **CORREGIDO** | `GET /api/eventos-atp/recuperacion/c0000000-0000-4000-8000-000000000001` (vinculado a `ATP1`) retorna `eventoAtpId: "50000000-0000-4000-8000-000000000001"`; `REC2` (sin vínculo) retorna `eventoAtpId: null`. Propiedad declarada en `RecuperacionDetalleResponseDataSchema` y verificada en `GET /openapi.json`. | `merge: integrar develop en feature/H60-vincular-evento-atp` |
| **`BUG-H60-API-10`** | Ronda 2 | Media | 🟢 **CORREGIDO** | `GET /api/eventos-atp/recuperacion?pagina=1&limite=1` retorna `["REC-2026-0002"]` (`meta.page: 1, hasNext: true`) y `?pagina=2&limite=1` retorna `["REC-2026-0001"]` (`meta.page: 2, hasPrev: true`). En OpenAPI se eliminó `headerParams: authorization(req:true)` y se incorporó respuesta `400` (la discrepancia de descripción `403` RBAC se registra en `BUG-H60-API-14`). | `merge: integrar develop en feature/H60-vincular-evento-atp` |
| **`BUG-H60-API-11`** | Ronda 2 | Media | 🟢 **CORREGIDO** | Re-Test Socket.io + Redis Pub/Sub con handshake JWT (01/12/2026): cliente `sMulti` suscrito simultáneamente a `encargado`, `sala:encargados` y `mapa` recibió exactamente `1` evento `evento_atp:vinculado` por operación gracias a emisión multi-sala `(ioInstance.to(salas) as any).emit(...)` y un único mensaje Redis con arreglo `room`. | `fix(socket): emitir evento_atp:vinculado en una sola sala multiple` |
| **`BUG-H60-API-01`** | Ronda 1 | Crítica | 🟢 **CORREGIDO** | `develop` integrado en la rama y `db:migrate` reconciliado en Ronda 2 (el nuevo desfase posterior con `origin/develop` se registra aparte como `BUG-H60-API-12`). | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-02`** | Ronda 1 | Alta | 🟢 **CORREGIDO** | Revalidado en Ronda 3 (01/12/2026): `noEncontradas` clasifica cada tipo real (`EVENTO_PREVENCION`, `RECUPERACION`, `EVENTO_ASISTENCIA_SOCIAL`, incluyendo baja lógica y cruce de tablas) y suprime emisiones WebSocket ante `POST`/`DELETE` sin cambios (`wsEmitted: 0, multiEmitted: 0`). | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-03`** | Ronda 1 | Alta | 🟢 **CORREGIDO** | Revalidado en Ronda 3 (01/12/2026): bloqueo `FOR UPDATE` ordenado en las 4 tablas, actualización verificada de `actualizado_en` (`2026-09-30` -> `2026-12-01`) y 10/10 rondas concurrentes `Promise.all([DELETE ATP1, POST ATP2])` serializables con `0` anomalías. | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-04`** | Ronda 1 | Alta | 🟢 **CORREGIDO** | Revalidado en Ronda 3 (01/12/2026): `SUPERVISOR` obtiene `200 OK` en las 4 consultas y `403` en `POST /vinculos`; `CALL_CENTER` recibe `403` citando explícitamente `'eventos_atp:vincular'` (la discrepancia puntual RBAC/OpenAPI de recuperación se registra en `BUG-H60-API-14`). | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-05`** | Ronda 1 | Alta | 🟢 **CORREGIDO** | `components.securitySchemes.BearerAuth` registrado en `GET /openapi.json`, `0` referencias a `"bearerAuth"` minúsculas y respuestas `404`/`409` en `POST /asistencia-social` vigentes en Ronda 3 (la duplicación de `/prevencion` post-merge se registra como `BUG-H60-API-13`). | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-06`** | Ronda 1 | Media | 🟢 **CORREGIDO** | Revalidado en Ronda 3 (01/12/2026): salas `encargado`, `sala:encargados`, `supervisor` y `mapa` reciben `evento_atp:vinculado` con autenticación JWT en handshake (`anon` bloqueado con `{ ok: false }`) y `try/catch` post-commit cubierto en Vitest. | `merge: integrar develop en H60 y resolver observaciones de QA` |
| **`BUG-H60-API-07`** | Ronda 1 | Media | 🟢 **CORREGIDO** | Conteo `contarVinculosPorEventoAtp` mediante `GROUP BY`, formato `400` con `{ message, errors }` verificado en vivo en 4 escenarios y cobertura Vitest ampliada (las brechas documentales post-Ronda 2 se registran como `BUG-H60-API-15`). | `merge: integrar develop en H60 y resolver observaciones de QA` |

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H60-API-12` | Conflicto de fusión frente a origin/develop en docs/api/incidentes.md y colisión de prefijo 073_ en migración Kysely | Integración / Migraciones | Git / Base de Datos | Alta | Rama `feature/H60-vincular-evento-atp` comparada con `origin/develop` y BD con historial `074` | `git merge-tree --write-tree origin/develop HEAD` y `npm run db:migrate` en `sgrai_qa_h60_dev3` | Árbol de fusión limpio sin conflictos y migración H60 con prefijo único posterior a `074` | `CONFLICTO (contenido)` en `docs/api/incidentes.md`; prefijo `073_` duplicado y reconciliación elimina `074_cierre_mision_cuadrilla_campos_reporte` | ABIERTO | 01/12/2026 13:13 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H60-API-13` | Registro duplicado de GET /api/eventos-atp/prevencion en OpenAPI y discrepancia RBAC entre ruta y servicio | Contrato API / Seguridad | OpenAPI / Route | Media | Servidor exponiendo `GET /openapi.json` e inspección de `src/lib/openapi/index.ts` y `prevencion/route.ts` | `GET /openapi.json` (`paths["/api/eventos-atp/prevencion"].get`) y revisión de `prevencion/route.ts:44` vs servicio `307` | Una sola definición OpenAPI unificada H76+H60 y permisos idénticos en ruta, servicio y respuesta `403` | Registro H60 sobrescribe H76 y `403` cita permisos de consulta del módulo que `prevencion/route.ts:44` bloquea | ABIERTO | 01/12/2026 13:11 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H60-API-14` | Contradicción RBAC frente a OpenAPI y documentación en GET /api/eventos-atp/recuperacion y /{id} | Seguridad / Contrato | RBAC / API Live / OpenAPI | Media | Rol `VINCULADOR_ATP` con permisos `eventos_atp:vincular` y `misiones:leer` (sin `recuperacion:leer`) | `GET /api/eventos-atp/recuperacion`, `GET /recuperacion/REC1` con JWT `VINCULADOR_ATP` y `GET /openapi.json` | Comportamiento RBAC, OpenAPI `403` y `docs/api/eventos-atp.md` consistentes en listado y detalle | Listado devuelve `403` (`recuperacion:leer`) mientras OpenAPI declara 4 permisos y `/{id}` responde `200` mientras OpenAPI declara solo 1 | ABIERTO | 01/12/2026 13:14 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H60-API-15` | Documentación docs/api/ desactualizada tras filtro eventoAtpId en misiones y fusión con develop | Documentación Técnica | Docs / OpenAPI | Baja | Revisión de `docs/api/misiones.md`, `docs/api/eventos-atp.md` y `src/lib/openapi/index.ts` | Búsqueda de `eventoAtpId` en `misiones.md`, encabezados en `eventos-atp.md` y `GET /api/misiones` en OpenAPI | Documentación sin encabezados duplicados, con `eventoAtpId` en `misiones.md` y ejemplos/parámetros actualizados | `misiones.md` omite `eventoAtpId`; `eventos-atp.md` duplica `## 12.`/`## 13.`, mantiene `pagina/limite` y omite `eventoAtpId` en ejemplo `/{id}` | ABIERTO | 01/12/2026 13:12 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H60-API-08` | Fallo bloqueante de migración 073 ante filas existentes en estado CERRADO por orden invertido de DROP CONSTRAINT | Integración / Migraciones | Base de Datos | Crítica | BD PostgreSQL 16 en estado de migración `072` con registro `ATP-2026-CERR1` en `estado = 'CERRADO'` | Ejecución de `up(db)` de `073_evento_atp_vinculacion.ts` con fila `estado = 'CERRADO'` presente | Eliminar restricción `evento_atp_estado_valido` antes del `UPDATE CERRADO -> FINALIZADO` y recrear `CHECK` sin error | `073.up(db)` elimina primero el `CHECK`, migra `ATP-2026-CERR1` a `FINALIZADO` sin errores y recrea `CHECK` válido | CORREGIDO | 28/11/2026 19:04 | 01/12/2026 13:08 | fix(db): reordenar migracion 073 para renombrar CERRADO antes del CHECK |
| `BUG-H60-API-09` | Omisión de eventoAtpId en detalle de operativo de recuperación GET /api/eventos-atp/recuperacion/{id} (CA-1) | Funcional / Contrato | API Live / OpenAPI | Alta | Operativo `REC-2026-0001` (`c0000000-...0001`) vinculado al Evento ATP `50000000-...0001` y `REC2` sin vínculo | `GET /api/eventos-atp/recuperacion/c0000000-...0001`, `GET /recuperacion/c0000000-...0002` y `GET /openapi.json` | HTTP `200 OK` incluyendo `data.eventoAtpId` (`UUID` o `null`) y propiedad declarada en `RecuperacionDetalleResponse` | `REC1` retorna `"eventoAtpId":"50000000-...0001"`, `REC2` retorna `null` y OpenAPI declara `eventoAtpId` | CORREGIDO | 28/11/2026 19:06 | 01/12/2026 13:12 | merge: integrar develop en feature/H60-vincular-evento-atp |
| `BUG-H60-API-10` | Parámetro pagina ignorado silenciosamente y contrato OpenAPI incompleto en GET /api/eventos-atp/recuperacion | Funcional / Contrato | API Live / OpenAPI | Media | 2 operativos de recuperación en BD (`REC-2026-0001`, `REC-2026-0002`) y servidor exponiendo `/openapi.json` | `GET /api/eventos-atp/recuperacion?pagina=1&limite=1`, `?pagina=2&limite=1`, `?eventoAtpId=invalido` y `GET /openapi.json` | Página 2 retorna `REC-2026-0001` con `meta` H34; OpenAPI sin header manual `authorization` y con respuesta `400` | `pagina=1` retorna `REC-2026-0002` y `pagina=2` retorna `REC-2026-0001`; OpenAPI sin `headerParams` manuales y documenta `400` | CORREGIDO | 28/11/2026 19:06 | 01/12/2026 13:12 | merge: integrar develop en feature/H60-vincular-evento-atp |
| `BUG-H60-API-11` | Emisión WebSocket duplicada (3x) a clientes suscritos a múltiples salas operativas en emitirEventoAtpVinculado | Tiempo Real / Socket.io | Integración Live | Media | Cliente Socket.io autenticado con JWT suscrito simultáneamente a `encargado`, `sala:encargados` y `mapa` | `POST /api/eventos-atp/50000000-...0001/vinculos` con las 4 entidades | El cliente multi-sala recibe exactamente 1 evento `evento_atp:vinculado` deduplicado por Socket.io | Cliente `multiRoomClient` recibió exactamente `1` evento `evento_atp:vinculado` por operación | CORREGIDO | 28/11/2026 19:06 | 01/12/2026 13:12 | fix(socket): emitir evento_atp:vinculado en una sola sala multiple |
| `BUG-H60-API-01` | Desfase bloqueante de rama frente a develop con 5 conflictos de fusión y migraciones faltantes | Integración / Migraciones | Git / Base de Datos | Crítica | Rama `feature/H60-vincular-evento-atp` comparada contra `develop` y BD clonada de `develop` | `git merge-tree --write-tree develop HEAD` y `npm run db:migrate` en `sgrai_qa_h60_devclone` | Fusión limpia sin conflictos y migración `073` ejecutada sin errores sobre BD `develop` | Fusión limpia frente a `develop` de esa ronda y `db:migrate` exitoso (`001`–`073`) | CORREGIDO | 18/11/2026 23:36 | 28/11/2026 19:04 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-02` | Clasificación errónea de noEncontradas hardcodeada a INCIDENTE y emisión WebSocket sin entidades modificadas | Funcional / Contrato | Service / API Live | Alta | Evento ATP `ACTIVO` (`50000000-...0001`), UUIDs inexistentes por tipo y registro social con baja lógica | `POST /vinculos` con IDs inexistentes en 3 grupos + baja lógica + cruce `INC1` en `eventoPrevencionIds`; `DELETE` no-op | Reportar cada ID con su `tipo` real, sin enmascaramiento cruzado y con 0 emisiones WS ante 0 cambios | `noEncontradas` clasifica cada tipo real (`EVENTO_PREVENCION`, `RECUPERACION`, `EVENTO_ASISTENCIA_SOCIAL`), sin cruce y `wsEmitted: 0` en no-op | CORREGIDO | 18/11/2026 23:39 | 01/12/2026 13:12 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-03` | Condición de carrera TOCTOU entre Eventos ATP distintos, respuesta falsa en DELETE concurrente y omisión de actualizado_en | Concurrencia / Auditoría | Repository / API Live | Alta | `INC-2026-0001` vinculado a `ATP1` y segundo evento `ATP2` `ACTIVO`; fechas iniciales `2026-09-30` | 10 rondas `Promise.all([DELETE /ATP1/vinculos, POST /ATP2/vinculos])` y consulta de `actualizado_en` en las 4 tablas | Serialización mediante `.forUpdate()`, respuestas consistentes con filas mutadas y `actualizado_en` actualizado en las 4 tablas | 10/10 rondas estrictamente serializables (`0` anomalías) y `actualizado_en` refrescado en las 4 tablas (`2026-12-01T16:11:19.916Z`) | CORREGIDO | 18/11/2026 23:41 | 01/12/2026 13:11 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-04` | Control RBAC restrictivo en listados de prevención y recuperación y mensajes 403 imprecisos | Seguridad / RBAC | Service / API Live | Alta | Usuarios `SUPERVISOR` y `CALL_CENTER` autenticados con JWT firmado | `GET /api/eventos-atp`, `/{id}`, `/prevencion`, `/recuperacion` con JWT `SUPERVISOR`; `POST/DELETE /vinculos` con `CALL_CENTER` | `SUPERVISOR` recibe `200 OK` en consultas y `403` en mutaciones; `403` cita explícitamente `'eventos_atp:vincular'` | `SUPERVISOR` obtuvo `200 OK` en los 4 `GET` y `403` en `POST /vinculos`; todos los `403` de vinculación citan `'eventos_atp:vincular'` | CORREGIDO | 18/11/2026 23:41 | 01/12/2026 13:11 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-05` | Especificación OpenAPI 3.0 inválida con securitySchemes undefined y respuestas 404/409 omitidas en asistencia social | Contrato API / OpenAPI | OpenAPI Spec | Alta | Servidor activo exponiendo `GET /openapi.json` y suite `openapi.json/__tests__/route.test.ts` | `GET /openapi.json` inspeccionando `components.securitySchemes`, `security` y `POST /asistencia-social` | `BearerAuth` definido en `securitySchemes`, 0 refs a `bearerAuth`, `404`/`409` en `POST /asistencia-social` y tests OpenAPI H60 | `BearerAuth` registrado, `0` refs minúsculas y `POST /asistencia-social` documenta `404`/`409` | CORREGIDO | 18/11/2026 23:41 | 01/12/2026 13:11 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-06` | Omisión de sala sala:encargados en emitirEventoAtpVinculado y ausencia de try/catch post-commit | Tiempo Real / Resiliencia | Socket.io / Service | Media | Clientes Socket.io individuales autenticados con JWT en `encargado`, `sala:encargados`, `supervisor` y `mapa` | `POST /api/eventos-atp/50000000-...0001/vinculos` y prueba unitaria con falla simulada de emisión | `sala:encargados` recibe `evento_atp:vinculado` y error de emisión post-commit queda contenido en `try/catch` | Las 4 salas individuales recibieron `evento_atp:vinculado`, cliente anónimo bloqueado y `try/catch` verificado | CORREGIDO | 18/11/2026 23:42 | 01/12/2026 13:12 | merge: integrar develop en H60 y resolver observaciones de QA |
| `BUG-H60-API-07` | Documentación docs/api desactualizada, consulta N+1 en listado ATP, formato 400 sin errors y brechas en tests | Documentación / Rendimiento | Docs / Service / Tests | Media | Revisión de `docs/api/`, `evento-atp.repository.ts`, `vinculos/route.ts` y suites Vitest | Inspección de `contarVinculosPorEventoAtp`, respuestas `400` en `/vinculos` y ejecución focalizada Vitest | Conteo agregado `GROUP BY`, `{ message, errors }` en `400` y cobertura completa en tests | `contarVinculosPorEventoAtp` en 4 queries fijas, `400` con `{ message, errors }` en 4 escenarios y `19` archivos / `188` tests pass | CORREGIDO | 18/11/2026 23:43 | 01/12/2026 13:11 | merge: integrar develop en H60 y resolver observaciones de QA |
| `CP-H60-API-01` | Listado de Eventos ATP filtrando exclusivamente estado ACTIVO para el selector (CA-2) | Funcional / Consulta | API Live / Integration | Crítica | Eventos ATP registrados en estados `ACTIVO` (2), `FINALIZADO` (1) y `CANCELADO` (1) | `GET /api/eventos-atp?estado=ACTIVO` con `Authorization: Bearer <token_encargado>` | HTTP `200 OK` retornando únicamente los eventos en estado `ACTIVO` y excluyendo `FINALIZADO`/`CANCELADO` | HTTP `200 OK` retornando exclusivamente los 2 registros `ACTIVO` (`ATP-2026-MAYO`, `ATP-2026-0001`) con `meta.total: 2` | APROBADO | 18/11/2026 23:38 | 01/12/2026 13:12 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-02` | Búsqueda textual y filtrado por delegación en catálogo de Eventos ATP | Funcional / Consulta | API Live | Media | Eventos `ATP-2026-MAYO` (Sur) y `ATP-2026-0001` (Norte) registrados en BD | `GET /api/eventos-atp?busqueda=MAYO` y `?delegacionId=30000000-...0001` con JWT Encargado | HTTP `200 OK` filtrando por coincidencia parcial `ilike` y por relación `evento_atp_delegacion` | HTTP `200 OK`: `busqueda=MAYO` retornó `ATP-2026-MAYO` (`total: 1`); `delegacionId=NORTE` retornó `total: 1` | APROBADO | 18/11/2026 23:42 | 01/12/2026 13:11 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-03` | Consulta de detalle de Evento ATP con vínculos agrupados y totalVinculados (CA-3) | Funcional / Consulta | API Live | Alta | Evento ATP `50000000-...0001` con 4 entidades vinculadas (una por cada tabla) | `GET /api/eventos-atp/50000000-0000-4000-8000-000000000001` con JWT Encargado | HTTP `200 OK` con `data.vinculos` agrupado en 4 arreglos y `totalVinculados: 4` | HTTP `200 OK` exponiendo las 4 listas pobladas y `totalVinculados: 4` | APROBADO | 18/11/2026 23:38 | 01/12/2026 13:11 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-04` | Vinculación en lote simultánea de incidente, prevención, recuperación y asistencia social (CA-3, CA-4) | Funcional / Transaccional | API Live / BD | Crítica | Evento ATP `ACTIVO` y 1 registro de cada una de las 4 tablas | `POST /api/eventos-atp/50000000-...0001/vinculos` con `incidenteIds`, `eventoPrevencionIds`, `recuperacionIds` y `eventoAsistenciaSocialIds` | HTTP `200 OK`, `accion: "VINCULADO"` y persistencia atómica de `evento_atp_id` y `actualizado_en` en las 4 tablas | HTTP `200 OK` vinculando las 4 entidades atómicamente en `db.transaction()` con `actualizado_en` actualizado | APROBADO | 18/11/2026 23:38 | 01/12/2026 13:12 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-05` | Reasignación de entidad vinculada previamente a otro Evento ATP reportada en reasignadas | Funcional / Negocio | API Live | Alta | `INC-2026-0001` vinculado previamente a `ATP1` (`50000000-...0001`) | `POST /api/eventos-atp/50000000-...0002/vinculos` con `{"incidenteIds":["a0000000-...0001"]}` | HTTP `200 OK` actualizando `evento_atp_id` hacia `ATP2` e informando `eventoAtpIdAnterior` en `reasignadas` | HTTP `200 OK` con `reasignadas[0].eventoAtpIdAnterior: "50000000-0000-4000-8000-000000000001"` | APROBADO | 18/11/2026 23:39 | 01/12/2026 13:11 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-06` | Desvinculación de entidades estableciendo evento_atp_id = NULL sin destruir el registro (CA-5) | Funcional / Integridad | API Live / BD | Crítica | `INC-2026-0001` vinculado a `ATP2` (`50000000-...0002`) | `DELETE /api/eventos-atp/50000000-...0002/vinculos` con `{"incidenteIds":["a0000000-...0001"]}` | HTTP `200 OK` con `accion: "DESVINCULADO"`, `evento_atp_id = NULL`, `actualizado_en` actualizado y entidad intacta | HTTP `200 OK` y `GET /api/incidentes/a0000000-...0001` retorna `eventoAtpId: null` con datos preservados y `actualizadoEn` refrescado | APROBADO | 18/11/2026 23:39 | 01/12/2026 13:15 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-07` | Preservación de vínculos pertenecientes a otro Evento ATP reportados en noDesvinculadas | Funcional / Negocio | API Live | Alta | `INC-2026-0001` vinculado a `ATP2` mientras `PREV1`, `REC1` y `AS1` pertenecen a `ATP1` | `DELETE /api/eventos-atp/50000000-...0001/vinculos` enviando las 4 entidades | Desvincula solo las de `ATP1` y reporta `INC-2026-0001` en `noDesvinculadas` sin alterar su vínculo a `ATP2` | HTTP `200 OK`: desvinculó `PREV1`, `REC1`, `AS1` y reportó `INC-2026-0001` en `noDesvinculadas` con `eventoAtpIdAnterior: ATP2` | APROBADO | 18/11/2026 23:39 | 01/12/2026 13:12 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-08` | Bloqueo HTTP 409 Conflict al intentar vincular entidades a Evento ATP FINALIZADO o CANCELADO | Regla de Negocio | API Live / Service | Crítica | Eventos `ATP-2026-FIN1` (`FINALIZADO`) y `ATP-2026-CAN1` (`CANCELADO`) | `POST /vinculos` sobre `50000000-...0099` (`FINALIZADO`) y `50000000-...0098` (`CANCELADO`) | HTTP `409 Conflict` impidiendo nuevas vinculaciones sobre eventos no activos | HTTP `409 Conflict` en ambos casos indicando estado `FINALIZADO` / `CANCELADO` | APROBADO | 18/11/2026 23:38 | 01/12/2026 13:15 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-09` | Bloqueo HTTP 409 Conflict al crear asistencia social, recuperación o prevención vinculada a Evento ATP FINALIZADO | Regla de Negocio | API Live | Alta | Evento `ATP-2026-FIN1` en estado `FINALIZADO`, patrulla disponible y recurso con stock | `POST /asistencia-social`, `POST /recuperacion` y `POST /prevencion` con `eventoAtpId: "50000000-...0099"` | HTTP `409 Conflict` rechazando la creación vinculada dentro de transacción con bloqueo `.forShare()` | HTTP `409 Conflict` en los tres endpoints: `"El Evento ATP 'ATP-2026-FIN1' no está ACTIVO y no admite vinculaciones."` | APROBADO | 18/11/2026 23:42 | 01/12/2026 13:11 | merge: integrar develop en H60 y resolver observaciones de QA |
| `CP-H60-API-10` | Filtro rápido por eventoAtpId en tablero Kanban de incidentes (CA-6) | Funcional / Filtro | API Live | Crítica | `INC-2026-0001` vinculado a `ATP1` y `INC-2026-0002` sin vincular | `GET /api/incidentes?eventoAtpId=50000000-0000-4000-8000-000000000001` | HTTP `200 OK` retornando exclusivamente incidentes asociados al Evento ATP solicitado | HTTP `200 OK` con `count: 1` (`INC-2026-0001`) | APROBADO | 18/11/2026 23:39 | 01/12/2026 13:11 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-11` | Filtro por eventoAtpId en listado de eventos de prevención (CA-6) | Funcional / Filtro | API Live | Alta | `PREV-2026-0001` vinculado a `ATP1` y `PREV-2026-0002` sin vincular | `GET /api/eventos-atp/prevencion?eventoAtpId=50000000-0000-4000-8000-000000000001` | HTTP `200 OK` filtrando eventos de prevención por `eventoAtpId` | HTTP `200 OK` con `count: 1` (`PREV-2026-0001`) | APROBADO | 18/11/2026 23:39 | 01/12/2026 13:11 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-12` | Filtro por eventoAtpId en listado de operativos de recuperación (CA-6) | Funcional / Filtro | API Live | Alta | `REC-2026-0001` vinculado a `ATP1` y `REC-2026-0002` sin vincular | `GET /api/eventos-atp/recuperacion?eventoAtpId=50000000-0000-4000-8000-000000000001` | HTTP `200 OK` filtrando operativos de recuperación por `eventoAtpId` | HTTP `200 OK` con `count: 1` (`REC-2026-0001`) | APROBADO | 18/11/2026 23:39 | 01/12/2026 13:11 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-13` | Filtro por eventoAtpId en listado de eventos de asistencia social (CA-6) | Funcional / Filtro | API Live | Alta | `AS-2026-0001` vinculado a `ATP1` y `AS-2026-0002` dado de baja lógica | `GET /api/eventos-atp/asistencia-social?eventoAtpId=50000000-0000-4000-8000-000000000001` | HTTP `200 OK` filtrando casos vigentes de asistencia social por `eventoAtpId` | HTTP `200 OK` con `count: 1` (`AS-2026-0001`) | APROBADO | 18/11/2026 23:39 | 01/12/2026 13:11 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-14` | Exposición de eventoAtpId en detalle de incidente GET /api/incidentes/{id} (CA-1) | Funcional / Contrato | API Live / Schema | Alta | Incidente `INC-2026-0001` consultado antes y después de desvincular | `GET /api/incidentes/a0000000-0000-4000-8000-000000000001` | HTTP `200 OK` incluyendo `eventoAtpId` (`UUID` mientras está vinculado y `null` al desvincular) | HTTP `200 OK` con `"eventoAtpId": "50000000-...0002"` y luego `"eventoAtpId": null` tras `DELETE` | APROBADO | 18/11/2026 23:39 | 01/12/2026 13:11 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-15` | Emisión WebSocket evento_atp:vinculado a salas encargado, sala:encargados, supervisor y mapa (CA-7) | Tiempo Real / Socket.io | Integración Live | Crítica | Servidor Socket.io activo con auth JWT en handshake y clientes autenticados en las 4 salas operativas | `POST /api/eventos-atp/50000000-...0001/vinculos` con las 4 entidades | Los 4 clientes autenticados reciben 1 evento `evento_atp:vinculado`; cliente anónimo rechazado | Confirmado en vivo: `encargado: 1`, `salaEncargados: 1`, `supervisor: 1`, `mapa: 1`, `multiRoomClient: 1` y `anon: ok=false` | APROBADO | 18/11/2026 23:42 | 01/12/2026 13:12 | fix(socket): emitir evento_atp:vinculado en una sola sala multiple |
| `CP-H60-API-16` | Rechazo HTTP 401 Unauthorized sin token Bearer JWT en rutas protegidas de H60 (CA-8) | Seguridad / Auth | API Live / Route | Crítica | Petición sin cabecera `Authorization` | `POST /api/eventos-atp/50000000-...0001/vinculos` sin cabeceras de autenticación | HTTP `401 Unauthorized` rechazando acceso anónimo | HTTP `401 Unauthorized`: `"Se requiere cabecera de autenticación Authorization: Bearer <token>."` | APROBADO | 18/11/2026 23:38 | 01/12/2026 13:11 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-17` | Rechazo HTTP 403 Forbidden para usuario autenticado sin permiso eventos_atp:vincular (CA-8) | Seguridad / RBAC | API Live / Vitest | Crítica | Usuarios `callcenter@valdivia.cl` y `supervisor@valdivia.cl` sin permiso `eventos_atp:vincular` | `POST` y `DELETE /api/eventos-atp/50000000-...0001/vinculos` con JWT de Call Center y Supervisor | HTTP `403 Forbidden` citando explícitamente el permiso `'eventos_atp:vincular'` | HTTP `403 Forbidden`: `"Acceso denegado. Se requiere el permiso 'eventos_atp:vincular' para vincular o desvincular entidades de un Evento ATP."` | APROBADO | 18/11/2026 23:38 | 01/12/2026 13:15 | merge: integrar develop en H60 y resolver observaciones de QA |
| `CP-H60-API-18` | Validación Zod HTTP 400 Bad Request con arreglo estructurado errors ante UUID inválido, JSON malformado o payload vacío | Validación / Borde | API Live / Schema | Media | Token Encargado válido | `POST /no-es-uuid/vinculos`, JSON `{invalid`, payload `{}` y `{"incidenteIds":["no-es-uuid"]}` | HTTP `400 Bad Request` con `{ message, errors: [{ campo, mensaje }] }` en todos los escenarios | HTTP `400 Bad Request` retornando `{ message, errors }` estructurado en los 4 escenarios | APROBADO | 18/11/2026 23:42 | 01/12/2026 13:11 | merge: integrar develop en H60 y resolver observaciones de QA |
| `CP-H60-API-19` | Rechazo HTTP 404 Not Found cuando el Evento ATP indicado no existe | Manejo de Errores | API Live | Alta | UUID de Evento ATP inexistente (`50000000-0000-4000-8000-999999999999`) | `POST /api/eventos-atp/50000000-...9999/vinculos` y `POST /asistencia-social` con `eventoAtpId` inexistente | HTTP `404 Not Found` indicando que el Evento ATP no existe | HTTP `404 Not Found` en ambos endpoints | APROBADO | 18/11/2026 23:42 | 01/12/2026 13:11 | feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60) |
| `CP-H60-API-20` | Ejecución de migración 073 sobre BD limpia y verificación de suites Vitest, ESLint, TypeScript y Next Build | Integridad BD / Automatización | Migración / CI | Crítica | BD limpia con `001`–`073` y entorno Node/Vitest | `npm run db:migrate`, `npx tsc --noEmit`, `npm run lint`, `npm run build` y `npm test` | Compilación limpia, `0` errores estáticos, suites focalizadas H60 y suite global en verde | `db:migrate` limpio, `0` errores `tsc`/`eslint`, `build` en 2.2s, `19/19` H60 (`188` tests) y `120/120` globales (`1240` tests) | APROBADO | 18/11/2026 23:43 | 01/12/2026 13:08 | merge: integrar develop en feature/H60-vincular-evento-atp |
| `CP-H60-API-21` | Filtro por eventoAtpId en listado de misiones GET /api/misiones y validación UUID (CA-6) | Funcional / Filtro | API Live / Vitest | Alta | Misiones asociadas a `INC1`, `PREV1`, `REC1` vinculados a `ATP1` y `INC2` sin vínculo | `GET /api/misiones?eventoAtpId=50000000-...0001` y `?eventoAtpId=no-es-uuid` | HTTP `200 OK` retornando `MIS-INC-001`, `MIS-PREV-001` y `MIS-REC-001` (excluyendo `MIS-INC-002`), y `400` ante UUID inválido | HTTP `200 OK` con las 3 misiones esperadas (`meta.total: 3`) y `400 Bad Request` (`Invalid UUID`) | APROBADO | 01/12/2026 13:12 | 01/12/2026 13:12 | feat(misiones): filtrar listado por Evento ATP de la entidad de origen |

---

## 4. Bloque TSV

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H60-API-12	Conflicto de fusión frente a origin/develop en docs/api/incidentes.md y colisión de prefijo 073_ en migración Kysely	Integración / Migraciones	Git / Base de Datos	Alta	Rama feature/H60-vincular-evento-atp comparada con origin/develop y BD con historial 074	git merge-tree --write-tree origin/develop HEAD y npm run db:migrate en sgrai_qa_h60_dev3	Árbol de fusión limpio sin conflictos y migración H60 con prefijo único posterior a 074	CONFLICTO (contenido) en docs/api/incidentes.md; prefijo 073_ duplicado y reconciliación elimina 074_cierre_mision_cuadrilla_campos_reporte	ABIERTO	01/12/2026 13:13	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H60-API-13	Registro duplicado de GET /api/eventos-atp/prevencion en OpenAPI y discrepancia RBAC entre ruta y servicio	Contrato API / Seguridad	OpenAPI / Route	Media	Servidor exponiendo GET /openapi.json e inspección de src/lib/openapi/index.ts y prevencion/route.ts	GET /openapi.json (paths["/api/eventos-atp/prevencion"].get) y revisión de prevencion/route.ts:44 vs servicio 307	Una sola definición OpenAPI unificada H76+H60 y permisos idénticos en ruta, servicio y respuesta 403	Registro H60 sobrescribe H76 y 403 cita permisos de consulta del módulo que prevencion/route.ts:44 bloquea	ABIERTO	01/12/2026 13:11	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H60-API-14	Contradicción RBAC frente a OpenAPI y documentación en GET /api/eventos-atp/recuperacion y /{id}	Seguridad / Contrato	RBAC / API Live / OpenAPI	Media	Rol VINCULADOR_ATP con permisos eventos_atp:vincular y misiones:leer (sin recuperacion:leer)	GET /api/eventos-atp/recuperacion, GET /recuperacion/REC1 con JWT VINCULADOR_ATP y GET /openapi.json	Comportamiento RBAC, OpenAPI 403 y docs/api/eventos-atp.md consistentes en listado y detalle	Listado devuelve 403 (recuperacion:leer) mientras OpenAPI declara 4 permisos y /{id} responde 200 mientras OpenAPI declara solo 1	ABIERTO	01/12/2026 13:14	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H60-API-15	Documentación docs/api/ desactualizada tras filtro eventoAtpId en misiones y fusión con develop	Documentación Técnica	Docs / OpenAPI	Baja	Revisión de docs/api/misiones.md, docs/api/eventos-atp.md y src/lib/openapi/index.ts	Búsqueda de eventoAtpId en misiones.md, encabezados en eventos-atp.md y GET /api/misiones en OpenAPI	Documentación sin encabezados duplicados, con eventoAtpId en misiones.md y ejemplos/parámetros actualizados	misiones.md omite eventoAtpId; eventos-atp.md duplica ## 12./## 13., mantiene pagina/limite y omite eventoAtpId en ejemplo /{id}	ABIERTO	01/12/2026 13:12	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H60-API-08	Fallo bloqueante de migración 073 ante filas existentes en estado CERRADO por orden invertido de DROP CONSTRAINT	Integración / Migraciones	Base de Datos	Crítica	BD PostgreSQL 16 en estado de migración 072 con registro ATP-2026-CERR1 en estado = 'CERRADO'	Ejecución de up(db) de 073_evento_atp_vinculacion.ts con fila estado = 'CERRADO' presente	Eliminar restricción evento_atp_estado_valido antes del UPDATE CERRADO -> FINALIZADO y recrear CHECK sin error	073.up(db) elimina primero el CHECK, migra ATP-2026-CERR1 a FINALIZADO sin errores y recrea CHECK válido	CORREGIDO	28/11/2026 19:04	01/12/2026 13:08	fix(db): reordenar migracion 073 para renombrar CERRADO antes del CHECK
BUG-H60-API-09	Omisión de eventoAtpId en detalle de operativo de recuperación GET /api/eventos-atp/recuperacion/{id} (CA-1)	Funcional / Contrato	API Live / OpenAPI	Alta	Operativo REC-2026-0001 (c0000000-...0001) vinculado al Evento ATP 50000000-...0001 y REC2 sin vínculo	GET /api/eventos-atp/recuperacion/c0000000-...0001, GET /recuperacion/c0000000-...0002 y GET /openapi.json	HTTP 200 OK incluyendo data.eventoAtpId (UUID o null) y propiedad declarada en RecuperacionDetalleResponse	REC1 retorna "eventoAtpId":"50000000-...0001", REC2 retorna null y OpenAPI declara eventoAtpId	CORREGIDO	28/11/2026 19:06	01/12/2026 13:12	merge: integrar develop en feature/H60-vincular-evento-atp
BUG-H60-API-10	Parámetro pagina ignorado silenciosamente y contrato OpenAPI incompleto en GET /api/eventos-atp/recuperacion	Funcional / Contrato	API Live / OpenAPI	Media	2 operativos de recuperación en BD (REC-2026-0001, REC-2026-0002) y servidor exponiendo /openapi.json	GET /api/eventos-atp/recuperacion?pagina=1&limite=1, ?pagina=2&limite=1, ?eventoAtpId=invalido y GET /openapi.json	Página 2 retorna REC-2026-0001 con meta H34; OpenAPI sin header manual authorization y con respuesta 400	pagina=1 retorna REC-2026-0002 y pagina=2 retorna REC-2026-0001; OpenAPI sin headerParams manuales y documenta 400	CORREGIDO	28/11/2026 19:06	01/12/2026 13:12	merge: integrar develop en feature/H60-vincular-evento-atp
BUG-H60-API-11	Emisión WebSocket duplicada (3x) a clientes suscritos a múltiples salas operativas en emitirEventoAtpVinculado	Tiempo Real / Socket.io	Integración Live	Media	Cliente Socket.io autenticado con JWT suscrito simultáneamente a encargado, sala:encargados y mapa	POST /api/eventos-atp/50000000-...0001/vinculos con las 4 entidades	El cliente multi-sala recibe exactamente 1 evento evento_atp:vinculado deduplicado por Socket.io	Cliente multiRoomClient recibió exactamente 1 evento evento_atp:vinculado por operación	CORREGIDO	28/11/2026 19:06	01/12/2026 13:12	fix(socket): emitir evento_atp:vinculado en una sola sala multiple
BUG-H60-API-01	Desfase bloqueante de rama frente a develop con 5 conflictos de fusión y migraciones faltantes	Integración / Migraciones	Git / Base de Datos	Crítica	Rama feature/H60-vincular-evento-atp comparada contra develop y BD clonada de develop	git merge-tree --write-tree develop HEAD y npm run db:migrate en sgrai_qa_h60_devclone	Fusión limpia sin conflictos y migración 073 ejecutada sin errores sobre BD develop	Fusión limpia frente a develop de esa ronda y db:migrate exitoso (001–073)	CORREGIDO	18/11/2026 23:36	28/11/2026 19:04	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-02	Clasificación errónea de noEncontradas hardcodeada a INCIDENTE y emisión WebSocket sin entidades modificadas	Funcional / Contrato	Service / API Live	Alta	Evento ATP ACTIVO (50000000-...0001), UUIDs inexistentes por tipo y registro social con baja lógica	POST /vinculos con IDs inexistentes en 3 grupos + baja lógica + cruce INC1 en eventoPrevencionIds; DELETE no-op	Reportar cada ID con su tipo real, sin enmascaramiento cruzado y con 0 emisiones WS ante 0 cambios	noEncontradas clasifica cada tipo real (EVENTO_PREVENCION, RECUPERACION, EVENTO_ASISTENCIA_SOCIAL), sin cruce y wsEmitted: 0 en no-op	CORREGIDO	18/11/2026 23:39	01/12/2026 13:12	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-03	Condición de carrera TOCTOU entre Eventos ATP distintos, respuesta falsa en DELETE concurrente y omisión de actualizado_en	Concurrencia / Auditoría	Repository / API Live	Alta	INC-2026-0001 vinculado a ATP1 y segundo evento ATP2 ACTIVO; fechas iniciales 2026-09-30	10 rondas Promise.all([DELETE /ATP1/vinculos, POST /ATP2/vinculos]) y consulta de actualizado_en en las 4 tablas	Serialización mediante .forUpdate(), respuestas consistentes con filas mutadas y actualizado_en actualizado en las 4 tablas	10/10 rondas estrictamente serializables (0 anomalías) y actualizado_en refrescado en las 4 tablas (2026-12-01T16:11:19.916Z)	CORREGIDO	18/11/2026 23:41	01/12/2026 13:11	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-04	Control RBAC restrictivo en listados de prevención y recuperación y mensajes 403 imprecisos	Seguridad / RBAC	Service / API Live	Alta	Usuarios SUPERVISOR y CALL_CENTER autenticados con JWT firmado	GET /api/eventos-atp, /{id}, /prevencion, /recuperacion con JWT SUPERVISOR; POST/DELETE /vinculos con CALL_CENTER	SUPERVISOR recibe 200 OK en consultas y 403 en mutaciones; 403 cita explícitamente 'eventos_atp:vincular'	SUPERVISOR obtuvo 200 OK en los 4 GET y 403 en POST /vinculos; todos los 403 de vinculación citan 'eventos_atp:vincular'	CORREGIDO	18/11/2026 23:41	01/12/2026 13:11	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-05	Especificación OpenAPI 3.0 inválida con securitySchemes undefined y respuestas 404/409 omitidas en asistencia social	Contrato API / OpenAPI	OpenAPI Spec	Alta	Servidor activo exponiendo GET /openapi.json y suite openapi.json/__tests__/route.test.ts	GET /openapi.json inspeccionando components.securitySchemes, security y POST /asistencia-social	BearerAuth definido en securitySchemes, 0 refs a bearerAuth, 404/409 en POST /asistencia-social y tests OpenAPI H60	BearerAuth registrado, 0 refs minúsculas y POST /asistencia-social documenta 404/409	CORREGIDO	18/11/2026 23:41	01/12/2026 13:11	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-06	Omisión de sala sala:encargados en emitirEventoAtpVinculado y ausencia de try/catch post-commit	Tiempo Real / Resiliencia	Socket.io / Service	Media	Clientes Socket.io individuales autenticados con JWT en encargado, sala:encargados, supervisor y mapa	POST /api/eventos-atp/50000000-...0001/vinculos y prueba unitaria con falla simulada de emisión	sala:encargados recibe evento_atp:vinculado y error de emisión post-commit queda contenido en try/catch	Las 4 salas individuales recibieron evento_atp:vinculado, cliente anónimo bloqueado y try/catch verificado	CORREGIDO	18/11/2026 23:42	01/12/2026 13:12	merge: integrar develop en H60 y resolver observaciones de QA
BUG-H60-API-07	Documentación docs/api desactualizada, consulta N+1 en listado ATP, formato 400 sin errors y brechas en tests	Documentación / Rendimiento	Docs / Service / Tests	Media	Revisión de docs/api/, evento-atp.repository.ts, vinculos/route.ts y suites Vitest	Inspección de contarVinculosPorEventoAtp, respuestas 400 en /vinculos y ejecución focalizada Vitest	Conteo agregado GROUP BY, { message, errors } en 400 y cobertura completa en tests	contarVinculosPorEventoAtp en 4 queries fijas, 400 con { message, errors } en 4 escenarios y 19 archivos / 188 tests pass	CORREGIDO	18/11/2026 23:43	01/12/2026 13:11	merge: integrar develop en H60 y resolver observaciones de QA
CP-H60-API-01	Listado de Eventos ATP filtrando exclusivamente estado ACTIVO para el selector (CA-2)	Funcional / Consulta	API Live / Integration	Crítica	Eventos ATP registrados en estados ACTIVO (2), FINALIZADO (1) y CANCELADO (1)	GET /api/eventos-atp?estado=ACTIVO con Authorization: Bearer <token_encargado>	HTTP 200 OK retornando únicamente los eventos en estado ACTIVO y excluyendo FINALIZADO/CANCELADO	HTTP 200 OK retornando exclusivamente los 2 registros ACTIVO (ATP-2026-MAYO, ATP-2026-0001) con meta.total: 2	APROBADO	18/11/2026 23:38	01/12/2026 13:12	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-02	Búsqueda textual y filtrado por delegación en catálogo de Eventos ATP	Funcional / Consulta	API Live	Media	Eventos ATP-2026-MAYO (Sur) y ATP-2026-0001 (Norte) registrados en BD	GET /api/eventos-atp?busqueda=MAYO y ?delegacionId=30000000-...0001 con JWT Encargado	HTTP 200 OK filtrando por coincidencia parcial ilike y por relación evento_atp_delegacion	HTTP 200 OK: busqueda=MAYO retornó ATP-2026-MAYO (total: 1); delegacionId=NORTE retornó total: 1	APROBADO	18/11/2026 23:42	01/12/2026 13:11	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-03	Consulta de detalle de Evento ATP con vínculos agrupados y totalVinculados (CA-3)	Funcional / Consulta	API Live	Alta	Evento ATP 50000000-...0001 con 4 entidades vinculadas (una por cada tabla)	GET /api/eventos-atp/50000000-0000-4000-8000-000000000001 con JWT Encargado	HTTP 200 OK con data.vinculos agrupado en 4 arreglos y totalVinculados: 4	HTTP 200 OK exponiendo las 4 listas pobladas y totalVinculados: 4	APROBADO	18/11/2026 23:38	01/12/2026 13:11	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-04	Vinculación en lote simultánea de incidente, prevención, recuperación y asistencia social (CA-3, CA-4)	Funcional / Transaccional	API Live / BD	Crítica	Evento ATP ACTIVO y 1 registro de cada una de las 4 tablas	POST /api/eventos-atp/50000000-...0001/vinculos con incidenteIds, eventoPrevencionIds, recuperacionIds y eventoAsistenciaSocialIds	HTTP 200 OK, accion: "VINCULADO" y persistencia atómica de evento_atp_id y actualizado_en en las 4 tablas	HTTP 200 OK vinculando las 4 entidades atómicamente en db.transaction() con actualizado_en actualizado	APROBADO	18/11/2026 23:38	01/12/2026 13:12	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-05	Reasignación de entidad vinculada previamente a otro Evento ATP reportada en reasignadas	Funcional / Negocio	API Live	Alta	INC-2026-0001 vinculado previamente a ATP1 (50000000-...0001)	POST /api/eventos-atp/50000000-...0002/vinculos con {"incidenteIds":["a0000000-...0001"]}	HTTP 200 OK actualizando evento_atp_id hacia ATP2 e informando eventoAtpIdAnterior en reasignadas	HTTP 200 OK con reasignadas[0].eventoAtpIdAnterior: "50000000-0000-4000-8000-000000000001"	APROBADO	18/11/2026 23:39	01/12/2026 13:11	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-06	Desvinculación de entidades estableciendo evento_atp_id = NULL sin destruir el registro (CA-5)	Funcional / Integridad	API Live / BD	Crítica	INC-2026-0001 vinculado a ATP2 (50000000-...0002)	DELETE /api/eventos-atp/50000000-...0002/vinculos con {"incidenteIds":["a0000000-...0001"]}	HTTP 200 OK con accion: "DESVINCULADO", evento_atp_id = NULL, actualizado_en actualizado y entidad intacta	HTTP 200 OK y GET /api/incidentes/a0000000-...0001 retorna eventoAtpId: null con datos preservados y actualizadoEn refrescado	APROBADO	18/11/2026 23:39	01/12/2026 13:15	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-07	Preservación de vínculos pertenecientes a otro Evento ATP reportados en noDesvinculadas	Funcional / Negocio	API Live	Alta	INC-2026-0001 vinculado a ATP2 mientras PREV1, REC1 y AS1 pertenecen a ATP1	DELETE /api/eventos-atp/50000000-...0001/vinculos enviando las 4 entidades	Desvincula solo las de ATP1 y reporta INC-2026-0001 en noDesvinculadas sin alterar su vínculo a ATP2	HTTP 200 OK: desvinculó PREV1, REC1, AS1 y reportó INC-2026-0001 en noDesvinculadas con eventoAtpIdAnterior: ATP2	APROBADO	18/11/2026 23:39	01/12/2026 13:12	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-08	Bloqueo HTTP 409 Conflict al intentar vincular entidades a Evento ATP FINALIZADO o CANCELADO	Regla de Negocio	API Live / Service	Crítica	Eventos ATP-2026-FIN1 (FINALIZADO) y ATP-2026-CAN1 (CANCELADO)	POST /vinculos sobre 50000000-...0099 (FINALIZADO) y 50000000-...0098 (CANCELADO)	HTTP 409 Conflict impidiendo nuevas vinculaciones sobre eventos no activos	HTTP 409 Conflict en ambos casos indicando estado FINALIZADO / CANCELADO	APROBADO	18/11/2026 23:38	01/12/2026 13:15	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-09	Bloqueo HTTP 409 Conflict al crear asistencia social, recuperación o prevención vinculada a Evento ATP FINALIZADO	Regla de Negocio	API Live	Alta	Evento ATP-2026-FIN1 en estado FINALIZADO, patrulla disponible y recurso con stock	POST /asistencia-social, POST /recuperacion y POST /prevencion con eventoAtpId: "50000000-...0099"	HTTP 409 Conflict rechazando la creación vinculada dentro de transacción con bloqueo .forShare()	HTTP 409 Conflict en los tres endpoints: "El Evento ATP 'ATP-2026-FIN1' no está ACTIVO y no admite vinculaciones."	APROBADO	18/11/2026 23:42	01/12/2026 13:11	merge: integrar develop en H60 y resolver observaciones de QA
CP-H60-API-10	Filtro rápido por eventoAtpId en tablero Kanban de incidentes (CA-6)	Funcional / Filtro	API Live	Crítica	INC-2026-0001 vinculado a ATP1 y INC-2026-0002 sin vincular	GET /api/incidentes?eventoAtpId=50000000-0000-4000-8000-000000000001	HTTP 200 OK retornando exclusivamente incidentes asociados al Evento ATP solicitado	HTTP 200 OK con count: 1 (INC-2026-0001)	APROBADO	18/11/2026 23:39	01/12/2026 13:11	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-11	Filtro por eventoAtpId en listado de eventos de prevención (CA-6)	Funcional / Filtro	API Live	Alta	PREV-2026-0001 vinculado a ATP1 y PREV-2026-0002 sin vincular	GET /api/eventos-atp/prevencion?eventoAtpId=50000000-0000-4000-8000-000000000001	HTTP 200 OK filtrando eventos de prevención por eventoAtpId	HTTP 200 OK con count: 1 (PREV-2026-0001)	APROBADO	18/11/2026 23:39	01/12/2026 13:11	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-12	Filtro por eventoAtpId en listado de operativos de recuperación (CA-6)	Funcional / Filtro	API Live	Alta	REC-2026-0001 vinculado a ATP1 y REC-2026-0002 sin vincular	GET /api/eventos-atp/recuperacion?eventoAtpId=50000000-0000-4000-8000-000000000001	HTTP 200 OK filtrando operativos de recuperación por eventoAtpId	HTTP 200 OK con count: 1 (REC-2026-0001)	APROBADO	18/11/2026 23:39	01/12/2026 13:11	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-13	Filtro por eventoAtpId en listado de eventos de asistencia social (CA-6)	Funcional / Filtro	API Live	Alta	AS-2026-0001 vinculado a ATP1 y AS-2026-0002 dado de baja lógica	GET /api/eventos-atp/asistencia-social?eventoAtpId=50000000-0000-4000-8000-000000000001	HTTP 200 OK filtrando casos vigentes de asistencia social por eventoAtpId	HTTP 200 OK con count: 1 (AS-2026-0001)	APROBADO	18/11/2026 23:39	01/12/2026 13:11	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-14	Exposición de eventoAtpId en detalle de incidente GET /api/incidentes/{id} (CA-1)	Funcional / Contrato	API Live / Schema	Alta	Incidente INC-2026-0001 consultado antes y después de desvincular	GET /api/incidentes/a0000000-0000-4000-8000-000000000001	HTTP 200 OK incluyendo eventoAtpId (UUID mientras está vinculado y null al desvincular)	HTTP 200 OK con "eventoAtpId": "50000000-...0002" y luego "eventoAtpId": null tras DELETE	APROBADO	18/11/2026 23:39	01/12/2026 13:11	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-15	Emisión WebSocket evento_atp:vinculado a salas encargado, sala:encargados, supervisor y mapa (CA-7)	Tiempo Real / Socket.io	Integración Live	Crítica	Servidor Socket.io activo con auth JWT en handshake y clientes autenticados en las 4 salas operativas	POST /api/eventos-atp/50000000-...0001/vinculos con las 4 entidades	Los 4 clientes autenticados reciben 1 evento evento_atp:vinculado; cliente anónimo rechazado	Confirmado en vivo: encargado: 1, salaEncargados: 1, supervisor: 1, mapa: 1, multiRoomClient: 1 y anon: ok=false	APROBADO	18/11/2026 23:42	01/12/2026 13:12	fix(socket): emitir evento_atp:vinculado en una sola sala multiple
CP-H60-API-16	Rechazo HTTP 401 Unauthorized sin token Bearer JWT en rutas protegidas de H60 (CA-8)	Seguridad / Auth	API Live / Route	Crítica	Petición sin cabecera Authorization	POST /api/eventos-atp/50000000-...0001/vinculos sin cabeceras de autenticación	HTTP 401 Unauthorized rechazando acceso anónimo	HTTP 401 Unauthorized: "Se requiere cabecera de autenticación Authorization: Bearer <token>."	APROBADO	18/11/2026 23:38	01/12/2026 13:11	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-17	Rechazo HTTP 403 Forbidden para usuario autenticado sin permiso eventos_atp:vincular (CA-8)	Seguridad / RBAC	API Live / Vitest	Crítica	Usuarios callcenter@valdivia.cl y supervisor@valdivia.cl sin permiso eventos_atp:vincular	POST y DELETE /api/eventos-atp/50000000-...0001/vinculos con JWT de Call Center y Supervisor	HTTP 403 Forbidden citando explícitamente el permiso 'eventos_atp:vincular'	HTTP 403 Forbidden: "Acceso denegado. Se requiere el permiso 'eventos_atp:vincular' para vincular o desvincular entidades de un Evento ATP."	APROBADO	18/11/2026 23:38	01/12/2026 13:15	merge: integrar develop en H60 y resolver observaciones de QA
CP-H60-API-18	Validación Zod HTTP 400 Bad Request con arreglo estructurado errors ante UUID inválido, JSON malformado o payload vacío	Validación / Borde	API Live / Schema	Media	Token Encargado válido	POST /no-es-uuid/vinculos, JSON {invalid, payload {} y {"incidenteIds":["no-es-uuid"]}	HTTP 400 Bad Request con { message, errors: [{ campo, mensaje }] } en todos los escenarios	HTTP 400 Bad Request retornando { message, errors } estructurado en los 4 escenarios	APROBADO	18/11/2026 23:42	01/12/2026 13:11	merge: integrar develop en H60 y resolver observaciones de QA
CP-H60-API-19	Rechazo HTTP 404 Not Found cuando el Evento ATP indicado no existe	Manejo de Errores	API Live	Alta	UUID de Evento ATP inexistente (50000000-0000-4000-8000-999999999999)	POST /api/eventos-atp/50000000-...9999/vinculos y POST /asistencia-social con eventoAtpId inexistente	HTTP 404 Not Found indicando que el Evento ATP no existe	HTTP 404 Not Found en ambos endpoints	APROBADO	18/11/2026 23:42	01/12/2026 13:11	feat(eventos-atp): implementar vinculacion de entidades a eventos ATP (H60)
CP-H60-API-20	Ejecución de migración 073 sobre BD limpia y verificación de suites Vitest, ESLint, TypeScript y Next Build	Integridad BD / Automatización	Migración / CI	Crítica	BD limpia con 001–073 y entorno Node/Vitest	npm run db:migrate, npx tsc --noEmit, npm run lint, npm run build y npm test	Compilación limpia, 0 errores estáticos, suites focalizadas H60 y suite global en verde	db:migrate limpio, 0 errores tsc/eslint, build en 2.2s, 19/19 H60 (188 tests) y 120/120 globales (1240 tests)	APROBADO	18/11/2026 23:43	01/12/2026 13:08	merge: integrar develop en feature/H60-vincular-evento-atp
CP-H60-API-21	Filtro por eventoAtpId en listado de misiones GET /api/misiones y validación UUID (CA-6)	Funcional / Filtro	API Live / Vitest	Alta	Misiones asociadas a INC1, PREV1, REC1 vinculados a ATP1 y INC2 sin vínculo	GET /api/misiones?eventoAtpId=50000000-...0001 y ?eventoAtpId=no-es-uuid	HTTP 200 OK retornando MIS-INC-001, MIS-PREV-001 y MIS-REC-001 (excluyendo MIS-INC-002), y 400 ante UUID inválido	HTTP 200 OK con las 3 misiones esperadas (meta.total: 3) y 400 Bad Request (Invalid UUID)	APROBADO	01/12/2026 13:12	01/12/2026 13:12	feat(misiones): filtrar listado por Evento ATP de la entidad de origen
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
# Resultado observado: ✓ Compiled successfully in 2.2s / ✓ Finished TypeScript in 12.5s

# 4. Ejecución filtrada por HU-60 con Vitest
npm test -- -t "\(H60\)"
# Resultado observado: Test Files 12 passed | 108 skipped (120), Tests 54 passed | 1186 skipped (1240)

# 5. Ejecución dirigida de los 19 archivos relacionados con H60
npx vitest run \
  src/modules/eventos-atp/__tests__/vinculacion.schema.test.ts \
  src/modules/eventos-atp/__tests__/vinculacion.service.test.ts \
  src/modules/eventos-atp/__tests__/vinculacion.repository.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.test.ts \
  src/modules/eventos-atp/__tests__/asistencia-social.schema.test.ts \
  src/modules/misiones/__tests__/mision-listado.test.ts \
  src/app/api/eventos-atp/__tests__/route.test.ts \
  "src/app/api/eventos-atp/[id]/__tests__/route.test.ts" \
  "src/app/api/eventos-atp/[id]/vinculos/__tests__/route.test.ts" \
  src/app/api/eventos-atp/prevencion/__tests__/route.test.ts \
  src/app/api/eventos-atp/recuperacion/__tests__/route.test.ts \
  "src/app/api/eventos-atp/recuperacion/[id]/__tests__/route.test.ts" \
  src/app/api/misiones/__tests__/route.test.ts \
  src/lib/db/migrations/__tests__/073_evento_atp_vinculacion.test.ts \
  src/lib/socket/__tests__/evento-atp.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.schema.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
# Resultado observado: Test Files 19 passed (19), Tests 188 passed (188)

# 6. Suite completa de la API
npm test
# Resultado observado: Test Files 120 passed (120), Tests 1240 passed (1240)
```

### 5.2. Verificación de Integración Git y Migración `073` en PostgreSQL 16

```bash
# 1. Verificación de fusión frente a origin/develop (Detección de BUG-H60-API-12)
git merge-tree --write-tree origin/develop HEAD
# Resultado observado: código de salida 1
# CONFLICTO (contenido): Conflicto de fusión en docs/api/incidentes.md

# 2. Verificación de migraciones en base de datos limpia PostgreSQL 16 + PostGIS
docker exec grupo1_postgres psql -U sgrai -d postgres -c "CREATE DATABASE sgrai_qa_h60_r3 TEMPLATE template_postgis;"
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h60_r3" npm run db:migrate
# Salida observada (extracto final):
# [OK] Migración Kysely ejecutada con éxito: "072_evento_atp_base"
# [OK] Migración Kysely ejecutada con éxito: "073_evento_atp_vinculacion"
# [OK] Migración Kysely ejecutada con éxito: "073_permiso_reportes_crear_y_adjuntos"
# Todas las migraciones se completaron correctamente.

# 3. Verificación Re-Test BUG-H60-API-08 (migración 073 con registro preexistente en estado 'CERRADO')
# Tras revertir 073 con down(db), insertar fila histórica 'ATP-2026-CERR1' en estado 'CERRADO' y ejecutar up(db):
# Resultado observado:
# Converted historical row after 073.up(db): [{"codigo":"ATP-2026-CERR1","estado":"FINALIZADO"}]
# Constraint after clean up: [{"conname":"evento_atp_estado_valido","def":"CHECK (((estado)::text = ANY ((ARRAY['ACTIVO'::character varying, 'FINALIZADO'::character varying, 'CANCELADO'::character varying])::text[])))"}]
```

### 5.3. Pruebas HTTP Replicables mediante cURL

Los comandos siguientes fueron ejecutados el `01/12/2026` contra el servidor compilado en `http://localhost:3099` (`NODE_ENV=production npx tsx src/server.ts`) conectado a PostgreSQL 16 (`sgrai_qa_h60_r3`) y Redis (`redis://localhost:6001`).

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
      "totalVinculados": 1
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

#### Caso 2: Vinculación en Lote de las 4 Entidades y Reasignación (`200 OK` — `CP-H60-API-04`, `CP-H60-API-05`)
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
    "reasignadas": [{"tipo":"INCIDENTE","id":"a0000000-0000-4000-8000-000000000001","codigo":"INC-2026-0001","nombre":"Caída de árbol","eventoAtpIdAnterior":"50000000-0000-4000-8000-000000000002"}],
    "noEncontradas": [],
    "noDesvinculadas": [],
    "vinculadoPorId": "00000000-0000-4000-8000-000000000003",
    "ocurridoEn": "2026-12-01T16:12:18.355Z"
  }
}
```
*(Emisiones WebSocket autenticadas registradas en la prueba en vivo sobre las 4 tablas: `encargado: 1`, `salaEncargados: 1`, `supervisor: 1`, `mapa: 1`, `multiRoomClient: 1`.)*

#### Caso 3: Verificación Re-Test `BUG-H60-API-09` — Exposición de `eventoAtpId` en `GET /api/eventos-atp/recuperacion/{id}`
```bash
curl -s -i "http://localhost:3099/api/eventos-atp/recuperacion/c0000000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>"
```
**Respuesta HTTP/JSON obtenida:**
```http
HTTP/1.1 200 OK
content-type: application/json

{
  "message": "Detalle de operativo de recuperación obtenido exitosamente.",
  "data": {
    "id": "c0000000-0000-4000-8000-000000000001",
    "codigo": "REC-2026-0001",
    "nombre": "Entrega frazadas Collico",
    "estado": "PLANIFICADA",
    "eventoAtpId": "50000000-0000-4000-8000-000000000001",
    "actualizadoEn": "2026-12-01T16:12:18.353Z"
  }
}
```

#### Caso 4: Verificación Re-Test `BUG-H60-API-10` — Paginación Real `pagina` / `limite` en `GET /api/eventos-atp/recuperacion`
```bash
curl -s -i "http://localhost:3099/api/eventos-atp/recuperacion?pagina=1&limite=1" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>"

curl -s -i "http://localhost:3099/api/eventos-atp/recuperacion?pagina=2&limite=1" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>"
```
**Respuestas HTTP/JSON obtenidas:**
* `pagina=1&limite=1`: `HTTP/1.1 200 OK` -> `data[0].codigo: "REC-2026-0002"`, `meta: {"total":2,"page":1,"limit":1,"totalPages":2,"hasNext":true,"hasPrev":false}`.
* `pagina=2&limite=1`: `HTTP/1.1 200 OK` -> `data[0].codigo: "REC-2026-0001"`, `meta: {"total":2,"page":2,"limit":1,"totalPages":2,"hasNext":false,"hasPrev":true}`.

#### Caso 5: Filtro `eventoAtpId` en Listado de Misiones (`CP-H60-API-21`)
```bash
curl -s -i "http://localhost:3099/api/misiones?eventoAtpId=50000000-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>"

curl -s -i "http://localhost:3099/api/misiones?eventoAtpId=no-es-uuid" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>"
```
**Respuestas HTTP/JSON obtenidas:**
* Filtro válido: `HTTP/1.1 200 OK` -> retorna `["MIS-REC-001", "MIS-PREV-001", "MIS-INC-001"]` (`meta.total: 3`).
* UUID inválido: `HTTP/1.1 400 Bad Request` -> `{"message":"Parámetros de consulta inválidos.","errors":[{"campo":"eventoAtpId","mensaje":"Invalid UUID"}]}`.

#### Caso 6: Desvinculación (`CP-H60-API-06`), Control RBAC (`CP-H60-API-17`, `BUG-H60-API-14`) y Bloqueo `FINALIZADO` (`CP-H60-API-08`)
```bash
curl -s -i -X DELETE "http://localhost:3099/api/eventos-atp/50000000-0000-4000-8000-000000000001/vinculos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{"incidenteIds":["a0000000-0000-4000-8000-000000000001"]}'

curl -s -i -X POST "http://localhost:3099/api/eventos-atp/50000000-0000-4000-8000-000000000001/vinculos" \
  -H "Authorization: Bearer <TOKEN_JWT_CALL_CENTER>" \
  -H "Content-Type: application/json" \
  -d '{"incidenteIds":["a0000000-0000-4000-8000-000000000001"]}'

curl -s -i "http://localhost:3099/api/eventos-atp/recuperacion" \
  -H "Authorization: Bearer <TOKEN_JWT_VINCULADOR_ATP>"

curl -s -i -X POST "http://localhost:3099/api/eventos-atp/50000000-0000-4000-8000-000000000099/vinculos" \
  -H "Authorization: Bearer <TOKEN_JWT_ENCARGADO>" \
  -H "Content-Type: application/json" \
  -d '{"incidenteIds":["a0000000-0000-4000-8000-000000000001"]}'
```
**Respuestas HTTP/JSON obtenidas:**
* `DELETE /vinculos`: `HTTP/1.1 200 OK` -> `"accion":"DESVINCULADO"`, `"vinculadoPorId":"00000000-0000-4000-8000-000000000003"`.
* `CALL_CENTER` en `POST /vinculos`: `HTTP/1.1 403 Forbidden` -> `{"message":"Acceso denegado. Se requiere el permiso 'eventos_atp:vincular' para vincular o desvincular entidades de un Evento ATP."}`.
* `VINCULADOR_ATP` (`eventos_atp:vincular`, `misiones:leer`) en `GET /recuperacion`: `HTTP/1.1 403 Forbidden` -> `{"message":"No cuenta con el permiso requerido: recuperacion:leer"}` (`BUG-H60-API-14`).
* Sobre `ATP-2026-FIN1` (`FINALIZADO`): `HTTP/1.1 409 Conflict` -> `{"message":"El Evento ATP 'ATP-2026-FIN1' se encuentra en estado FINALIZADO y no admite nuevas vinculaciones."}`.

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (Alcance Backend API)

| Criterio de Aceptación (CA) | Cobertura en `sgrai-api` | Casos / Defectos Asociados | Estado QA |
|---|---|---|:---:|
| **CA-1:** Selector de vinculación en drawer de incidente, prevención, recuperación y asistencia social | `GET /api/incidentes/{id}`, `GET /api/eventos-atp/recuperacion/{id}` y los 4 listados exponen `eventoAtpId` y la propiedad consta en OpenAPI (el selector UI corresponde a `sgrai-web`); existe contradicción OpenAPI/docs respecto a permisos de lectura de recuperación | `CP-H60-API-04`, `CP-H60-API-14`, `BUG-H60-API-09` (Cerrado), `BUG-H60-API-14` | **PARCIAL (OBSERVADO)** |
| **CA-2:** El selector lista únicamente Eventos ATP en estado `ACTIVO` y bloquea `FINALIZADO` | `GET /api/eventos-atp?estado=ACTIVO`, bloqueos `409` y migración `073` con registros `CERRADO` verificados en PostgreSQL 16; permanece colisión de prefijo `073_` frente a `origin/develop` (`074`) | `CP-H60-API-01`, `CP-H60-API-08`, `CP-H60-API-09`, `BUG-H60-API-08` (Cerrado), `BUG-H60-API-12` | **PARCIAL (OBSERVADO)** |
| **CA-3:** Desde detalle de Evento ATP permitir vinculación múltiple/en lote | `GET /api/eventos-atp/{id}` expone vínculos agrupados y `POST /api/eventos-atp/{id}/vinculos` procesa lotes con clasificación exacta de `noEncontradas` y `reasignadas` | `CP-H60-API-03`, `CP-H60-API-04`, `CP-H60-API-05`, `BUG-H60-API-02` (Cerrado) | **CUMPLIDO EN API** |
| **CA-4:** Al confirmar vinculación actualizar `evento_atp_id` en las cuatro tablas | Actualización atómica con bloqueo `FOR UPDATE`, `RETURNING` y refresco de `actualizado_en` en `incidente`, `evento_prevencion`, `recuperacion` y `evento_asistencia_social` | `CP-H60-API-04`, `BUG-H60-API-03` (Cerrado) | **CUMPLIDO EN API** |
| **CA-5:** Permitir desvincular estableciendo `evento_atp_id = NULL` sin destruir el registro | `DELETE /api/eventos-atp/{id}/vinculos` fija `evento_atp_id = NULL`, actualiza `actualizado_en` y preserva el registro íntegro con serialización concurrente verificada | `CP-H60-API-06`, `CP-H60-API-07`, `BUG-H60-API-03` (Cerrado) | **CUMPLIDO EN API** |
| **CA-6:** Filtro rápido por `eventoAtpId` en tablero Kanban de incidentes y listados del Centro de Mando | Filtro `eventoAtpId` operativo en `incidentes`, `prevencion`, `recuperacion` (incluyendo paginación `pagina/limite`), `asistencia-social` y `misiones`; con observaciones contractuales en OpenAPI (`/prevencion` duplicado, `403` recuperación) y `docs/api/` | `CP-H60-API-10` a `13`, `CP-H60-API-21`, `BUG-H60-API-10` (Cerrado), `BUG-H60-API-13`, `14`, `15` | **PARCIAL (OBSERVADO)** |
| **CA-7:** Emitir evento WebSocket `evento_atp:vinculado` a `encargado`, `supervisor` y `mapa` | Emisión multi-sala deduplicada (`1` evento por cliente multi-sala) a `encargado`, `sala:encargados`, `supervisor` y `mapa`, autenticación JWT en handshake y `try/catch` post-commit verificados en vivo | `CP-H60-API-15`, `BUG-H60-API-06`/`11` (Cerrados) | **CUMPLIDO EN API** |
| **CA-8:** Requerir permiso RBAC `eventos_atp:vincular` | Permiso creado en migración y asignado a Administrador y Encargado; validación `401`/`403` operativa en `/vinculos` con citas explícitas al permiso | `CP-H60-API-16`, `CP-H60-API-17`, `CP-H60-API-20`, `BUG-H60-API-04`/`05` (Cerrados) | **CUMPLIDO EN API** |

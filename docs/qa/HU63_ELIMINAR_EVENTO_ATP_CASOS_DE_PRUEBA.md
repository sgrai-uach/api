# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-63 — Baja Lógica de Eventos ATP (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP (`sgrai-api` — `DELETE /api/eventos-atp/{id}`).  
> **Historia de Usuario:** HU-63 — *"Como Administrador quiero eliminar mediante baja lógica un evento ATP que haya sido registrado por error o ya no sea requerido, para mantener el sistema con registros depurados y consistentes, preservando la trazabilidad histórica e impidiendo la eliminación accidental de alertas con operaciones activas."*  
> **Desarrollador Asignado:** Jonagu1  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/h63-eliminar-evento-atp`  
> **Commits Evaluados en la Rama (Conventional Commits):**  
> * `feat(db): agregar baja logica y permiso de eventos ATP (H63)`  
> * `feat(api): implementar baja logica de eventos ATP (H63)`  
> * `test(api): cubrir baja logica y conflictos de eventos ATP (H63)`  
> * `docs(api): documentar baja logica de eventos ATP (H63)`  
> * `fix(api): corregir RBAC y correlativos de eventos ATP (H60/H61/H62)`  
> * `fix(api): bloquear baja de eventos ATP con vinculos`  
> * `Eliminar redundancia para el QA`  
>  
> **Entorno de Pruebas:** Local (Docker PostgreSQL 16 + PostGIS + Redis 7 / Node.js / Servidor API en `http://localhost:3001`)  
> **Fecha de Auditoría Inicial:** 14/12/2026 02:08  
> **Estado de Dictamen:** 🔴 **RECHAZADO EN CODE REVIEW (4 DEFECTOS ABIERTOS: 1 CRÍTICO, 1 ALTO, 2 MEDIOS)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se ejecutó la auditoría forense integral de código, pruebas automatizadas, integración de base de datos, concurrencia, seguridad RBAC, mensajería en tiempo real (Socket.io / Redis) y contrato OpenAPI sobre la rama `feature/h63-eliminar-evento-atp` para la historia de usuario **HU-63**.

Aunque la estructura base del endpoint `DELETE /api/eventos-atp/{id}`, la migración `077_evento_atp_baja_logica.ts`, el control transaccional con bloqueo `FOR UPDATE` y el control RBAC funcionan en escenarios sin dependencias, la auditoría detectó **cuatro defectos reales** que impiden aprobar la integración hacia `develop`:

1. **Bloqueo erróneo sobre entidades resueltas o en estado terminal (`BUG-H63-API-01` — Crítica):** El commit `fix(api): bloquear baja de eventos ATP con vinculos` eliminó los filtros de estado activo en `obtenerDependenciasActivasEventoAtp()`, rechazando con `409 Conflict` Eventos ATP que solo mantienen incidentes `RESUELTO`/`NO_ABORDABLE` u operativos `COMPLETADA`/`CANCELADA`/`FINALIZADO`/`DESCARTADO`, e instruyendo al usuario a desvincularlos (`evento_atp_id = NULL`), lo que vulnera los Criterios de Aceptación CA-3 y CA-5 (preservación histórica para auditoría y reportería SENAPRED).
2. **Desincronización y conflictos de fusión con `origin/develop` (`BUG-H63-API-02` — Alta):** La rama presenta **6 conflictos de fusión** al evaluarse contra `origin/develop`, conserva la migración obsoleta `076_evento_atp_lectura.ts` (renumerada en `develop` a `089_evento_atp_lectura.ts` con alcance adicional para `Supervisor`), ubica `077_evento_atp_baja_logica.ts` por debajo del correlativo vigente (`099_cuadrilla_ultima_ubicacion.ts`) y omite correcciones de RBAC y filtros de fecha integradas en `develop` para HU-62.
3. **Omisión de salas alias institucionales en `evento_atp:eliminado` (`BUG-H63-API-03` — Media):** `emitirEventoAtpEliminado` solo emite hacia `["admin", "encargado", "mapa"]`, excluyendo las salas estándar `administrador` y `sala:encargados` utilizadas en el resto de eventos del módulo (`emitirEventoAtpCreado`, `emitirEventoAtpVinculado`, `SALAS_MAPA_OPERATIVO`).
4. **Inconsistencia del filtro `activo = true` y brechas menores de pruebas/documentación (`BUG-H63-API-04` — Media):** `eliminarEventoAtpLogicoRepo` no filtra `.where("activo", "=", true)` en contraste con `obtenerEventoAtpPorId` (provocando `GET` -> `404` mientras `DELETE` -> `200`); `src/app/openapi.json/__tests__/route.test.ts` carece de aserciones para `DELETE /api/eventos-atp/{id}`; y `docs/api/eventos-atp.md` presenta filas duplicadas y un estado `"ENTREGADA"` inválido en el ejemplo `409`.

| Métrica de Calidad | Resultado Auditoría Inicial (14/12/2026) | Observaciones Técnicas |
|---|:---:|---|
| **Total de Casos de Prueba en Matriz** | **19** | 4 Defectos Abiertos (`BUG-H63-API-01` a `04`) + 15 Casos Funcionales, RBAC, Concurrencia, BD y Contrato (`CP-H63-API-01` a `15`) |
| **Casos Aprobados (`APROBADO`)** | **15** | Auth 401, RBAC 403/200, UUID 400, 404, 409 activo, concurrencia `FOR UPDATE`, exclusión en lecturas, migración 077 y build |
| **Defectos Abiertos (`ABIERTO`)** | **4** | 1 Crítico (`BUG-H63-API-01`), 1 Alto (`BUG-H63-API-02`), 2 Medios (`BUG-H63-API-03`, `BUG-H63-API-04`) |
| **Casos Bloqueados (`BLOQUEADO`)** | **0** | Entorno PostgreSQL 16 + PostGIS, Redis 7 y servidor HTTP/Socket.io plenamente operativos |
| **Tasa de Aprobación Inicial (% Pass)** | **78.9%** | `15` aprobados / `19` registros evaluados (requiere Re-Test tras correcciones) |
| **Suite Focalizada H63 (Vitest)** | **7 archivos / 59 tests pass** | Refleja cobertura unitaria sobre mocks alineados al comportamiento actual del código, no detecta `BUG-H63-API-01..04` |
| **Filtro Vitest `-t "(H63)"`** | **5 archivos / 21 tests pass** | `21` ejecutados y aprobados (`1298` omitidos sobre `1319` totales) |
| **Suite Completa de la API (Vitest)** | **130 archivos / 1319 tests pass** | Sin regresiones de compilación o pruebas mockeadas en la rama aislada |
| **Chequeo de Tipos (`tsc --noEmit`) y ESLint** | **0 errores** | `npx tsc --noEmit` y `npm run lint` finalizan con código `0` |
| **Compilación de Producción (`npm run build`)** | **Exitosa** | Next.js 16.3.4 (Turbopack) compila 30 páginas/rutas sin errores |
| **Fusión Simulada contra `origin/develop`** | 🔴 **Conflicto (`exit 1`)** | 6 archivos en conflicto mediante `git merge-tree --write-tree origin/develop HEAD` |

---

## 2. Registro Técnico de Defectos Detectados

### `BUG-H63-API-01`: Bloqueo `409 Conflict` Ante Incidentes Resueltos (`RESUELTO`/`NO_ABORDABLE`) o Entidades Terminales, Violando CA-3 y CA-5
* **Severidad:** **CRÍTICA** (Regla de Negocio CA-3 y Preservación Histórica SENAPRED CA-5).
* **Estado:** 🔴 **`ABIERTO`** *(Detectado en Auditoría Inicial: `14/12/2026 02:08`)*
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-atp.repository.ts` (`obtenerDependenciasActivasEventoAtp`, líneas 852–966; `construirMensajeDependenciasActivas`, líneas 797–832)
  * `src/modules/eventos-atp/evento-atp.schema.ts` (líneas 634–637 y 695–698)
  * `src/modules/eventos-atp/evento-atp.service.ts` (líneas 275–277)
  * `src/modules/eventos-atp/__tests__/evento-atp.eliminacion.repository.test.ts` (líneas 152–248)
  * `src/lib/openapi/index.ts` (líneas 3257–3258)
  * `docs/api/eventos-atp.md` (líneas 68–73, 102, 1897 y 1906–1980)
* **Descripción Técnica del Defecto:**  
  El commit `fix(api): bloquear baja de eventos ATP con vinculos` eliminó todas las condiciones de estado en `obtenerDependenciasActivasEventoAtp()`. Como resultado, `DELETE /api/eventos-atp/{id}` rechaza con `409 Conflict` cualquier Evento ATP que posea incidentes vinculados en estado `RESUELTO` o `NO_ABORDABLE`, eventos de prevención `COMPLETADA`/`CANCELADA`, operativos de recuperación `COMPLETADA`/`CANCELADA` o casos de asistencia social `FINALIZADO`/`DESCARTADO`. Además, el mensaje devuelto exige al Administrador desvincular dichas entidades antes de reintentar, forzando el borrado de `evento_atp_id` (`NULL`) en registros históricos.
* **Impacto Funcional y de Negocio:**  
  1. Contradice **CA-3**: la validación debe bloquear únicamente operaciones activas en curso (incidentes distintos de `RESUELTO`/`NO_ABORDABLE`, prevenciones activas `PLANIFICADA`/`EN_EJECUCION`, recuperaciones en ejecución/activas, asistencias sociales abiertas y misiones `PLANIFICADA`/`DESPACHADA`/`EN_CURSO`).
  2. Contradice **CA-5**: al impedir la baja lógica mientras existan entidades terminales vinculadas, obliga a destruir el vínculo histórico `evento_atp_id` requerido para trazabilidad y reportería SENAPRED, a pesar de que la baja lógica (`activo = false`, `eliminado_en`, `eliminado_por_id`) conserva intacta la fila padre en `evento_atp` sin generar referencias huérfanas.
* **Pasos para Reproducir:**  
  1. Crear un Evento ATP (`ATP-2026-HIST`) y vincular un incidente en estado `RESUELTO` (`INC-2026-QA63R`) y una recuperación en estado `COMPLETADA` (`REC-2026-QA63C`), sin misiones activas.
  2. Enviar `DELETE /api/eventos-atp/{id}` autenticado como `admin@valdivia.cl`.
  3. Observar respuesta `HTTP 409 Conflict` con `codigo: "EVENTO_ATP_CON_OPERACIONES_ACTIVAS"` solicitando desvincular las entidades históricas.
* **Solución Técnica Sugerida:**  
  Restaurar en `obtenerDependenciasActivasEventoAtp()` el filtrado estricto de entidades activas:
  * `incidente`: `REPLACE(UPPER(COALESCE(estado, '')), ' ', '_') NOT IN ('RESUELTO', 'NO_ABORDABLE')`.
  * `evento_prevencion`: `activo = true AND eliminado_en IS NULL AND estado IN ('PLANIFICADA', 'EN_EJECUCION')`.
  * `recuperacion`: `eliminado_en IS NULL AND estado IN ('PLANIFICADA', 'EN_EJECUCION')` (o `EN_EJECUCION`, cubriendo misiones activas vía tabla `mision` y excluyendo `COMPLETADA`/`CANCELADA`).
  * `evento_asistencia_social`: `eliminado_en IS NULL AND estado IN ('PENDIENTE', 'ASIGNADO', 'EN_EVALUACION_FIBE')` (excluyendo `FINALIZADO`/`DESCARTADO`).
  * `mision`: mantener `estado IN ('PLANIFICADA', 'DESPACHADA', 'EN_CURSO')` y excluir orígenes preventivos/recuperación ya eliminados lógicamente.
  * Actualizar `construirMensajeDependenciasActivas()`, la especificación OpenAPI, `docs/api/eventos-atp.md` y los tests unitarios para certificar `200 OK` con preservación intacta de `evento_atp_id` en entidades terminales.

---

### `BUG-H63-API-02`: Desincronización con `origin/develop`: 6 Conflictos de Fusión, Colisión de Migración `076`/`089` y Regresión de Fixes H62
* **Severidad:** **ALTA** (Bloqueante de Integración Git / Secuencia de Migraciones Kysely).
* **Estado:** 🔴 **`ABIERTO`** *(Detectado en Auditoría Inicial: `14/12/2026 02:08`)*
* **Archivos Afectados:**
  * `src/lib/db/migrations/076_evento_atp_lectura.ts` (en `origin/develop` fue renumerada a `089_evento_atp_lectura.ts` e incluye asignación al rol `Supervisor`)
  * `src/lib/db/migrations/077_evento_atp_baja_logica.ts` (en `origin/develop` la secuencia vigente alcanza `099_cuadrilla_ultima_ubicacion.ts`)
  * `src/lib/socket/types.ts` (conflicto de fusión contra `origin/develop`)
  * `src/modules/eventos-atp/evento-atp.repository.ts` (conflicto de fusión contra `origin/develop`)
  * `src/modules/eventos-atp/evento-atp.service.ts` (mantiene `PERMISO_VINCULAR_EVENTO_ATP` en listado/resumen en lugar de `PERMISO_LEER_EVENTO_ATP` corregido en `develop`)
  * `src/modules/eventos-atp/__tests__/evento-atp.service.test.ts` (conflicto de fusión contra `origin/develop`)
  * `docs/api/eventos-atp.md`, `docs/database/README.md`, `docs/qa/HU62_LISTADO_EVENTOS_ATP_CASOS_DE_PRUEBA.md` (conflictos de fusión contra `origin/develop`)
* **Descripción Técnica del Defecto:**  
  La rama `feature/h63-eliminar-evento-atp` diverge de `origin/develop` porque se originó sobre una versión preliminar de H62 previa a sus correcciones de QA y merge a `develop`. Al simular la integración con `git merge-tree --write-tree origin/develop HEAD`, Git falla con 6 conflictos de contenido. Además, la rama conserva `076_evento_atp_lectura.ts` sin el permiso para `Supervisor` presente en `089_evento_atp_lectura.ts` de `develop`, y al ejecutar `npm run db:migrate` contra una copia de la base de `develop`, el reconciliador revierte `089_evento_atp_lectura` a `076_evento_atp_lectura` y elimina 21 registros de `kysely_migration`.
* **Solución Técnica Sugerida:**  
  Integrar `origin/develop` en `feature/h63-eliminar-evento-atp` resolviendo los 6 conflictos sin perder las correcciones de `develop` (`089_evento_atp_lectura.ts`, RBAC estricto y normalizadores de fechas H62, contratos Socket.io y RBAC de salas), eliminar la migración antigua `076_evento_atp_lectura.ts` y renumerar `077_evento_atp_baja_logica.ts` a un prefijo libre posterior a `099` (por ejemplo `100_evento_atp_baja_logica.ts`) junto con su prueba unitaria y documentación en `docs/database/README.md` y `docs/api/eventos-atp.md`.

---

### `BUG-H63-API-03`: Emisión WebSocket `evento_atp:eliminado` Omite Salas Alias Institucionales (`administrador` y `sala:encargados`)
* **Severidad:** **MEDIA** (Tiempo Real / Consistencia entre Clientes WebSocket).
* **Estado:** 🔴 **`ABIERTO`** *(Detectado en Auditoría Inicial: `14/12/2026 02:08`)*
* **Archivos Afectados:**
  * `src/lib/socket/index.ts` (`emitirEventoAtpEliminado`, líneas 429–454)
  * `src/lib/socket/__tests__/evento-atp.test.ts` (líneas 46–78)
* **Descripción Técnica del Defecto:**  
  `emitirEventoAtpEliminado` envía el evento exclusivamente a `["admin", "encargado", "mapa"]`. En contraste, `emitirEventoAtpCreado` (H61) emite hacia `["sala:encargados", "encargado", "supervisor", "mapa", "admin", "administrador"]` y las demás notificaciones del repositorio (`SALAS_MAPA_OPERATIVO`, `SALAS_ASISTENCIA_SOCIAL`, `emitirEventoAtpVinculado`) utilizan `"administrador"` y `"sala:encargados"`. En ejecución en vivo sobre `ws://localhost:3001/socket.io/`, clientes conectados a `"administrador"` y `"sala:encargados"` recibieron `evento_atp:creado`, pero no recibieron `evento_atp:eliminado`.
* **Solución Técnica Sugerida:**  
  Incluir `["admin", "administrador", "encargado", "sala:encargados", "mapa"]` en la emisión multi-sala de `emitirEventoAtpEliminado` (manteniendo una sola llamada `io.to(salas).emit(...)` con deduplicación nativa de Socket.io) y actualizar `src/lib/socket/__tests__/evento-atp.test.ts` y `docs/api/eventos-atp.md`.

---

### `BUG-H63-API-04`: Omisión de `activo = true` en `eliminarEventoAtpLogicoRepo`, Falta de Cobertura OpenAPI en Tests y Errores Menores en Documentación
* **Severidad:** **MEDIA** (Consistencia de Baja Lógica, Cobertura Contractual y Documentación).
* **Estado:** 🔴 **`ABIERTO`** *(Detectado en Auditoría Inicial: `14/12/2026 02:08`)*
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-atp.repository.ts` (`eliminarEventoAtpLogicoRepo`, líneas 985–986 y 1014–1015)
  * `src/app/openapi.json/__tests__/route.test.ts`
  * `docs/api/eventos-atp.md` (líneas 88–89 vs 103–104 y línea 1958)
* **Descripción Técnica del Defecto:**  
  1. Mientras `obtenerEventoAtpPorId`, `listarEventosAtpPaginadosRepo`, `obtenerEstadoEventoAtp` y `buscarEventoAtpParaVinculacion` filtran `.where("activo", "=", true).where("eliminado_en", "is", null)`, `eliminarEventoAtpLogicoRepo` solo verifica `.where("eliminado_en", "is", null)`. Al probar un registro con `activo = false` y `eliminado_en IS NULL`, `GET /api/eventos-atp/{id}` respondió `HTTP 404 Not Found` mientras `DELETE /api/eventos-atp/{id}` respondió `HTTP 200 OK`.
  2. `src/app/openapi.json/__tests__/route.test.ts` no contiene aserciones para `DELETE /api/eventos-atp/{id}` ni para los esquemas `EliminarEventoAtpResponse` y `EventoAtpConflictoEliminacion`.
  3. `docs/api/eventos-atp.md` duplica las filas `GET /api/eventos-atp/prevencion` y `GET /api/eventos-atp/recuperacion` en la tabla de endpoints (líneas 88–89 y 103–104) e incluye `"estado": "ENTREGADA"` en el ejemplo JSON de asistencia social (línea 1958), valor ajeno a `EstadoEventoAsistenciaSocialSchema` (`PENDIENTE`, `ASIGNADO`, `EN_EVALUACION_FIBE`, `FINALIZADO`, `DESCARTADO`).
* **Solución Técnica Sugerida:**  
  Agregar `.where("activo", "=", true)` en el `SELECT ... FOR UPDATE` y en el `UPDATE` de `eliminarEventoAtpLogicoRepo`; incorporar aserciones explícitas para `DELETE /api/eventos-atp/{id}` en `src/app/openapi.json/__tests__/route.test.ts`; y corregir la tabla duplicada y el ejemplo JSON en `docs/api/eventos-atp.md`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H63-API-01` | Bloqueo 409 erróneo al intentar dar de baja Evento ATP con incidentes RESUELTO/NO_ABORDABLE u operativos COMPLETADA/FINALIZADO | Regla de Negocio CA-3/CA-5 | Repository / API Live | Crítica | Evento ATP ATP-2026-HIST con incidente INC-2026-QA63R (RESUELTO) y recuperación REC-2026-QA63C (COMPLETADA) sin operaciones activas | DELETE /api/eventos-atp/7b5a50d1-f399-41da-969c-dde42935b8ad con Bearer JWT de admin@valdivia.cl | HTTP 200 OK aplicando baja lógica en evento_atp y preservando evento_atp_id intacto en entidades históricas | HTTP 409 Conflict (EVENTO_ATP_CON_OPERACIONES_ACTIVAS) exigiendo desvincular las entidades históricas | ABIERTO | 14/12/2026 02:08 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H63-API-02` | Desincronización con origin/develop: 6 conflictos de fusión, migración 076 vs 089 y secuencia 077 desfasada frente a 099 | Integración Git / BD | Branch / Migraciones | Alta | Rama feature/h63-eliminar-evento-atp comparada contra origin/develop | git merge-tree --write-tree origin/develop HEAD y npm run db:migrate sobre copia de BD de develop | Fusión limpia sin conflictos, sin migraciones duplicadas 076/089 y migración H63 sobre correlativo posterior a 099 | Falla git merge-tree (exit 1) con 6 conflictos; 076_evento_atp_lectura colisiona con 089 y reconciliador borra 21 entradas de kysely_migration | ABIERTO | 14/12/2026 02:08 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H63-API-03` | Emisión WebSocket evento_atp:eliminado omite salas alias institucionales administrador y sala:encargados | Tiempo Real / Socket.io | WebSocket Live / Unitaria | Media | Clientes WS conectados en admin, administrador, encargado, sala:encargados, mapa y call-center | DELETE /api/eventos-atp/02dafbc5-b9a3-44ea-83c2-90aafbcc88f8 tras suscripción a las 6 salas | Salas admin, administrador, encargado, sala:encargados y mapa reciben evento_atp:eliminado sin broadcast global | admin, encargado y mapa reciben evento_atp:eliminado; administrador y sala:encargados reciben 0 eventos de baja | ABIERTO | 14/12/2026 02:08 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H63-API-04` | Omisión de filtro activo=true en eliminarEventoAtpLogicoRepo, ausencia de test OpenAPI DELETE y errores en docs/api/eventos-atp.md | Integridad / Contrato / Docs | Repository / Test / Docs | Media | Evento ATP-2026-INAC con activo=false y eliminado_en=NULL; revisión de openapi.json/route.test.ts y docs/api/eventos-atp.md | GET y DELETE /api/eventos-atp/2f5555fc-a97b-4dbc-a7e9-3a72b4b0042b; inspección de tests OpenAPI y docs | Predicado activo=true consistente (404 en GET y DELETE), cobertura DELETE en route.test.ts y documentación sin duplicados ni estado ENTREGADA | GET responde 404 pero DELETE responde 200; falta aserción DELETE en openapi.json/__tests__/route.test.ts; tabla duplicada y estado ENTREGADA en docs | ABIERTO | 14/12/2026 02:08 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H63-API-01` | Baja lógica exitosa (200 OK) de Evento ATP sin entidades vinculadas verificando persistencia en PostgreSQL | Funcional / CA-4 | API Live / PostgreSQL | Crítica | Evento ATP ATP-2026-QA63 activo sin entidades vinculadas y JWT de Administrador | DELETE /api/eventos-atp/1de25622-9201-4eff-ac93-0d3730f793e2 con Bearer JWT de admin@valdivia.cl | HTTP 200 OK con activo=false, eliminadoPorId y eliminadoEn; fila preservada en tabla evento_atp | HTTP 200 OK; PostgreSQL confirma activo=f, eliminado_en no nulo y eliminado_por_id=00000000-0000-4000-8000-000000000001 | APROBADO | 14/12/2026 02:08 | N/A | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-02` | Rechazo HTTP 401 Unauthorized sin cabecera Authorization o con token JWT inválido | Seguridad / Auth | API Live / AuthGuard | Crítica | Endpoint DELETE /api/eventos-atp/{id} desplegado | Petición sin Authorization y con Authorization: Bearer token.invalido.123 | HTTP 401 Unauthorized impidiendo acceso no autenticado | HTTP 401 Unauthorized en ambos escenarios con mensaje de autenticación requerido/inválido | APROBADO | 14/12/2026 02:08 | N/A | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-03` | Rechazo HTTP 403 Forbidden para usuarios sin rol Administrador ni permiso eventos_atp:eliminar | Seguridad / RBAC CA-1/CA-7 | API Live / Service | Crítica | Usuarios encargado@valdivia.cl y callcenter@valdivia.cl sin permiso eventos_atp:eliminar | DELETE /api/eventos-atp/50000000-0000-4000-8000-000000000001 con Bearer JWT de Encargado y Call Center | HTTP 403 Forbidden indicando requerimiento de perfil Administrador o permiso eventos_atp:eliminar | HTTP 403 Forbidden con mensaje institucional exacto para ambos perfiles | APROBADO | 14/12/2026 02:08 | N/A | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-04` | Autorización exitosa (200 OK) para usuario no Administrador con permiso delegado eventos_atp:eliminar | Seguridad / RBAC CA-7 | API Live / PostgreSQL | Alta | Permiso eventos_atp:eliminar asignado temporalmente al rol ENCARGADO en tabla rol_permiso | DELETE /api/eventos-atp/0b24bae1-6723-44bc-a464-b5b453147f0b con Bearer JWT de encargado@valdivia.cl | HTTP 200 OK registrando eliminadoPorId del usuario delegado | HTTP 200 OK con eliminadoPorId=00000000-0000-4000-8000-000000000003 | APROBADO | 14/12/2026 02:08 | N/A | feat(db): agregar baja logica y permiso de eventos ATP (H63) |
| `CP-H63-API-05` | Rechazo HTTP 400 Bad Request cuando el parámetro de ruta id no cumple formato UUID | Validación / Contrato | Route Handler / API Live | Media | Usuario Administrador autenticado | DELETE /api/eventos-atp/no-es-uuid con Bearer JWT de admin@valdivia.cl | HTTP 400 Bad Request indicando identificador UUID inválido | HTTP 400 Bad Request: "El identificador del Evento ATP proporcionado no es un UUID válido." | APROBADO | 14/12/2026 02:08 | N/A | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-06` | Rechazo HTTP 404 Not Found ante UUID inexistente o Evento ATP previamente dado de baja | Manejo de Errores / Idempotencia | API Live / Repository | Alta | UUID inexistente (99999999-...) y evento ATP-2026-QA63 ya eliminado lógicamente | DELETE sobre UUID inexistente y segundo DELETE sobre 1de25622-9201-4eff-ac93-0d3730f793e2 | HTTP 404 Not Found indicando que el Evento ATP no existe o ya fue dado de baja | HTTP 404 Not Found en ambos casos con mensaje institucional consistente | APROBADO | 14/12/2026 02:08 | N/A | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-07` | Rechazo HTTP 409 Conflict con detalle estructurado ante incidente EN_ATENCION y misión EN_CURSO vinculados | Regla de Negocio CA-3 | API Live / PostgreSQL | Crítica | Evento ATP ATP-2026-ACTV con incidente INC-2026-QA63A (EN_ATENCION) y misión MIS-2026-QA63A (EN_CURSO) | DELETE /api/eventos-atp/10c7b4c0-4c73-45bd-949e-8e3dda23eb25 con Bearer JWT de Administrador | HTTP 409 Conflict con codigo EVENTO_ATP_CON_OPERACIONES_ACTIVAS y detalles.incidentes/misiones poblados | HTTP 409 Conflict retornando detalles completos, totales.total=2 y evento_atp intacto | APROBADO | 14/12/2026 02:08 | N/A | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-08` | Rechazo HTTP 409 Conflict ante recuperación EN_EJECUCION o prevención PLANIFICADA vinculada | Regla de Negocio CA-3 | Repository / Vitest | Crítica | Mock de transacción Kysely con recuperación EN_EJECUCION y evento de prevención PLANIFICADA | eliminarEventoAtpLogicoRepo en evento-atp.eliminacion.repository.test.ts | Lanza ConflictError sin ejecutar UPDATE ni DELETE en evento_atp | ConflictError verificado con detalles de recuperaciones y eventosPrevencion; 0 mutaciones | APROBADO | 14/12/2026 02:08 | N/A | test(api): cubrir baja logica y conflictos de eventos ATP (H63) |
| `CP-H63-API-09` | Exclusión de Evento ATP dado de baja en listado, detalle, resumen, vinculación y creación de asistencia social | Integridad / Regresión | API Live / Cross-Module | Alta | Evento ATP-2026-QA63 (1de25622-9201-4eff-ac93-0d3730f793e2) dado de baja lógicamente | GET /api/eventos-atp?busqueda=ATP-2026-QA63, GET /{id}, GET /{id}/resumen, POST /{id}/vinculos y POST /asistencia-social | Listado retorna data: [] y total: 0; detalle, resumen, vínculos y asistencia social retornan 404 | Comportamiento verificado en vivo en los 5 endpoints sin exponer ni vincular el evento eliminado | APROBADO | 14/12/2026 02:08 | N/A | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-10` | Preservación de unicidad de código (409 Conflict) impidiendo reutilizar código de Evento ATP eliminado | Integridad de Datos | API Live / PostgreSQL | Alta | Evento ATP-2026-QA63 eliminado lógicamente en BD | POST /api/eventos-atp con {"codigo":"ATP-2026-QA63", ...} | HTTP 409 Conflict evitando colisión o reutilización de código histórico | HTTP 409 Conflict: "Ya existe un Evento ATP registrado con el código 'ATP-2026-QA63'." | APROBADO | 14/12/2026 02:08 | N/A | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-11` | Serialización concurrente FOR UPDATE ante dos DELETE simultáneos sobre el mismo Evento ATP | Concurrencia / ACID | API Live / PostgreSQL | Crítica | Evento ATP limpio ATP-2026-CONC y dos peticiones paralelas | Ejecución concurrente en paralelo de DELETE /api/eventos-atp/f61c4532-4e41-4b8b-813b-c394546352cc | Una petición retorna 200 OK y la segunda 404 Not Found sin errores 500 | R1: HTTP 200 OK; R2: HTTP 404 Not Found ("no existe o ya fue dado de baja") | APROBADO | 14/12/2026 02:08 | N/A | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-12` | Emisión WebSocket evento_atp:eliminado hacia admin, encargado y mapa sin broadcast global | Tiempo Real CA-6 | WebSocket Live / Unitaria | Alta | Servidor Socket.io activo con clientes en admin, encargado, mapa y call-center | DELETE /api/eventos-atp/02dafbc5-b9a3-44ea-83c2-90aafbcc88f8 y suite src/lib/socket/__tests__/evento-atp.test.ts | Emisión multi-sala a admin, encargado y mapa con payload completo; call-center recibe 0 eventos | Salas admin, encargado y mapa reciben payload completo; call-center recibe 0 eventos; 3/3 tests Socket en verde | APROBADO | 14/12/2026 02:08 | N/A | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-13` | Reversibilidad DDL (up y down) de migración 077_evento_atp_baja_logica.ts e idempotencia del permiso en PostgreSQL 16 | Integridad BD | Migración / PostgreSQL | Crítica | PostgreSQL 16 activo con esquema SGRAI | Ejecución de up(db), down(db) y up(db) de 077_evento_atp_baja_logica.ts más consulta SQL de esquema | Agrega activo, eliminado_en, eliminado_por_id, idx_evento_atp_eliminado_en y permiso eventos_atp:eliminar para ADMIN; down revierte limpio | up/down/up exitosos en PostgreSQL 16 real; 2/2 tests unitarios de migración aprobados | APROBADO | 14/12/2026 02:08 | N/A | feat(db): agregar baja logica y permiso de eventos ATP (H63) |
| `CP-H63-API-14` | Publicación de ruta DELETE /api/eventos-atp/{id} y esquemas H63 en GET /openapi.json en vivo | Contrato OpenAPI | OpenAPI 3.0 / API Live | Alta | Servidor API activo exponiendo /openapi.json | GET http://localhost:3001/openapi.json | Operación delete, BearerAuth, EliminarEventoAtpResponse, EventoAtpConflictoEliminacion y códigos 200/400/401/403/404/409/500 expuestos | Ruta y ambos esquemas presentes y válidos en GET /openapi.json en vivo | APROBADO | 14/12/2026 02:08 | N/A | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-15` | Ejecución completa de suite Vitest, filtro H63, TypeScript, ESLint y compilación Next.js | Regresión / Build | Suite Completa / CI | Alta | Entorno Node.js, Vitest, ESLint y Next.js 16.3.4 configurados | npx tsc --noEmit && npm run lint && npm test && npm test -- -t "(H63)" && npm run build | 0 errores de tipos/ESLint, build exitoso y 100% de pruebas unitarias pasando | 0 errores tsc/lint; build exitoso (30 rutas); 130 archivos / 1319 tests pass; filtro (H63) 21/21 pass | APROBADO | 14/12/2026 02:08 | N/A | test(api): cubrir baja logica y conflictos de eventos ATP (H63) |

---

## 4. Bloque TSV para Hojas de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H63-API-01	Bloqueo 409 erróneo al intentar dar de baja Evento ATP con incidentes RESUELTO/NO_ABORDABLE u operativos COMPLETADA/FINALIZADO	Regla de Negocio CA-3/CA-5	Repository / API Live	Crítica	Evento ATP ATP-2026-HIST con incidente INC-2026-QA63R (RESUELTO) y recuperación REC-2026-QA63C (COMPLETADA) sin operaciones activas	DELETE /api/eventos-atp/7b5a50d1-f399-41da-969c-dde42935b8ad con Bearer JWT de admin@valdivia.cl	HTTP 200 OK aplicando baja lógica en evento_atp y preservando evento_atp_id intacto en entidades históricas	HTTP 409 Conflict (EVENTO_ATP_CON_OPERACIONES_ACTIVAS) exigiendo desvincular las entidades históricas	ABIERTO	14/12/2026 02:08	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H63-API-02	Desincronización con origin/develop: 6 conflictos de fusión, migración 076 vs 089 y secuencia 077 desfasada frente a 099	Integración Git / BD	Branch / Migraciones	Alta	Rama feature/h63-eliminar-evento-atp comparada contra origin/develop	git merge-tree --write-tree origin/develop HEAD y npm run db:migrate sobre copia de BD de develop	Fusión limpia sin conflictos, sin migraciones duplicadas 076/089 y migración H63 sobre correlativo posterior a 099	Falla git merge-tree (exit 1) con 6 conflictos; 076_evento_atp_lectura colisiona con 089 y reconciliador borra 21 entradas de kysely_migration	ABIERTO	14/12/2026 02:08	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H63-API-03	Emisión WebSocket evento_atp:eliminado omite salas alias institucionales administrador y sala:encargados	Tiempo Real / Socket.io	WebSocket Live / Unitaria	Media	Clientes WS conectados en admin, administrador, encargado, sala:encargados, mapa y call-center	DELETE /api/eventos-atp/02dafbc5-b9a3-44ea-83c2-90aafbcc88f8 tras suscripción a las 6 salas	Salas admin, administrador, encargado, sala:encargados y mapa reciben evento_atp:eliminado sin broadcast global	admin, encargado y mapa reciben evento_atp:eliminado; administrador y sala:encargados reciben 0 eventos de baja	ABIERTO	14/12/2026 02:08	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H63-API-04	Omisión de filtro activo=true en eliminarEventoAtpLogicoRepo, ausencia de test OpenAPI DELETE y errores en docs/api/eventos-atp.md	Integridad / Contrato / Docs	Repository / Test / Docs	Media	Evento ATP-2026-INAC con activo=false y eliminado_en=NULL; revisión de openapi.json/route.test.ts y docs/api/eventos-atp.md	GET y DELETE /api/eventos-atp/2f5555fc-a97b-4dbc-a7e9-3a72b4b0042b; inspección de tests OpenAPI y docs	Predicado activo=true consistente (404 en GET y DELETE), cobertura DELETE en route.test.ts y documentación sin duplicados ni estado ENTREGADA	GET responde 404 pero DELETE responde 200; falta aserción DELETE en openapi.json/__tests__/route.test.ts; tabla duplicada y estado ENTREGADA en docs	ABIERTO	14/12/2026 02:08	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H63-API-01	Baja lógica exitosa (200 OK) de Evento ATP sin entidades vinculadas verificando persistencia en PostgreSQL	Funcional / CA-4	API Live / PostgreSQL	Crítica	Evento ATP ATP-2026-QA63 activo sin entidades vinculadas y JWT de Administrador	DELETE /api/eventos-atp/1de25622-9201-4eff-ac93-0d3730f793e2 con Bearer JWT de admin@valdivia.cl	HTTP 200 OK con activo=false, eliminadoPorId y eliminadoEn; fila preservada en tabla evento_atp	HTTP 200 OK; PostgreSQL confirma activo=f, eliminado_en no nulo y eliminado_por_id=00000000-0000-4000-8000-000000000001	APROBADO	14/12/2026 02:08	N/A	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-02	Rechazo HTTP 401 Unauthorized sin cabecera Authorization o con token JWT inválido	Seguridad / Auth	API Live / AuthGuard	Crítica	Endpoint DELETE /api/eventos-atp/{id} desplegado	Petición sin Authorization y con Authorization: Bearer token.invalido.123	HTTP 401 Unauthorized impidiendo acceso no autenticado	HTTP 401 Unauthorized en ambos escenarios con mensaje de autenticación requerido/inválido	APROBADO	14/12/2026 02:08	N/A	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-03	Rechazo HTTP 403 Forbidden para usuarios sin rol Administrador ni permiso eventos_atp:eliminar	Seguridad / RBAC CA-1/CA-7	API Live / Service	Crítica	Usuarios encargado@valdivia.cl y callcenter@valdivia.cl sin permiso eventos_atp:eliminar	DELETE /api/eventos-atp/50000000-0000-4000-8000-000000000001 con Bearer JWT de Encargado y Call Center	HTTP 403 Forbidden indicando requerimiento de perfil Administrador o permiso eventos_atp:eliminar	HTTP 403 Forbidden con mensaje institucional exacto para ambos perfiles	APROBADO	14/12/2026 02:08	N/A	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-04	Autorización exitosa (200 OK) para usuario no Administrador con permiso delegado eventos_atp:eliminar	Seguridad / RBAC CA-7	API Live / PostgreSQL	Alta	Permiso eventos_atp:eliminar asignado temporalmente al rol ENCARGADO en tabla rol_permiso	DELETE /api/eventos-atp/0b24bae1-6723-44bc-a464-b5b453147f0b con Bearer JWT de encargado@valdivia.cl	HTTP 200 OK registrando eliminadoPorId del usuario delegado	HTTP 200 OK con eliminadoPorId=00000000-0000-4000-8000-000000000003	APROBADO	14/12/2026 02:08	N/A	feat(db): agregar baja logica y permiso de eventos ATP (H63)
CP-H63-API-05	Rechazo HTTP 400 Bad Request cuando el parámetro de ruta id no cumple formato UUID	Validación / Contrato	Route Handler / API Live	Media	Usuario Administrador autenticado	DELETE /api/eventos-atp/no-es-uuid con Bearer JWT de admin@valdivia.cl	HTTP 400 Bad Request indicando identificador UUID inválido	HTTP 400 Bad Request: "El identificador del Evento ATP proporcionado no es un UUID válido."	APROBADO	14/12/2026 02:08	N/A	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-06	Rechazo HTTP 404 Not Found ante UUID inexistente o Evento ATP previamente dado de baja	Manejo de Errores / Idempotencia	API Live / Repository	Alta	UUID inexistente (99999999-...) y evento ATP-2026-QA63 ya eliminado lógicamente	DELETE sobre UUID inexistente y segundo DELETE sobre 1de25622-9201-4eff-ac93-0d3730f793e2	HTTP 404 Not Found indicando que el Evento ATP no existe o ya fue dado de baja	HTTP 404 Not Found en ambos casos con mensaje institucional consistente	APROBADO	14/12/2026 02:08	N/A	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-07	Rechazo HTTP 409 Conflict con detalle estructurado ante incidente EN_ATENCION y misión EN_CURSO vinculados	Regla de Negocio CA-3	API Live / PostgreSQL	Crítica	Evento ATP ATP-2026-ACTV con incidente INC-2026-QA63A (EN_ATENCION) y misión MIS-2026-QA63A (EN_CURSO)	DELETE /api/eventos-atp/10c7b4c0-4c73-45bd-949e-8e3dda23eb25 con Bearer JWT de Administrador	HTTP 409 Conflict con codigo EVENTO_ATP_CON_OPERACIONES_ACTIVAS y detalles.incidentes/misiones poblados	HTTP 409 Conflict retornando detalles completos, totales.total=2 y evento_atp intacto	APROBADO	14/12/2026 02:08	N/A	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-08	Rechazo HTTP 409 Conflict ante recuperación EN_EJECUCION o prevención PLANIFICADA vinculada	Regla de Negocio CA-3	Repository / Vitest	Crítica	Mock de transacción Kysely con recuperación EN_EJECUCION y evento de prevención PLANIFICADA	eliminarEventoAtpLogicoRepo en evento-atp.eliminacion.repository.test.ts	Lanza ConflictError sin ejecutar UPDATE ni DELETE en evento_atp	ConflictError verificado con detalles de recuperaciones y eventosPrevencion; 0 mutaciones	APROBADO	14/12/2026 02:08	N/A	test(api): cubrir baja logica y conflictos de eventos ATP (H63)
CP-H63-API-09	Exclusión de Evento ATP dado de baja en listado, detalle, resumen, vinculación y creación de asistencia social	Integridad / Regresión	API Live / Cross-Module	Alta	Evento ATP-2026-QA63 (1de25622-9201-4eff-ac93-0d3730f793e2) dado de baja lógicamente	GET /api/eventos-atp?busqueda=ATP-2026-QA63, GET /{id}, GET /{id}/resumen, POST /{id}/vinculos y POST /asistencia-social	Listado retorna data: [] y total: 0; detalle, resumen, vínculos y asistencia social retornan 404	Comportamiento verificado en vivo en los 5 endpoints sin exponer ni vincular el evento eliminado	APROBADO	14/12/2026 02:08	N/A	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-10	Preservación de unicidad de código (409 Conflict) impidiendo reutilizar código de Evento ATP eliminado	Integridad de Datos	API Live / PostgreSQL	Alta	Evento ATP-2026-QA63 eliminado lógicamente en BD	POST /api/eventos-atp con {"codigo":"ATP-2026-QA63", ...}	HTTP 409 Conflict evitando colisión o reutilización de código histórico	HTTP 409 Conflict: "Ya existe un Evento ATP registrado con el código 'ATP-2026-QA63'."	APROBADO	14/12/2026 02:08	N/A	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-11	Serialización concurrente FOR UPDATE ante dos DELETE simultáneos sobre el mismo Evento ATP	Concurrencia / ACID	API Live / PostgreSQL	Crítica	Evento ATP limpio ATP-2026-CONC y dos peticiones paralelas	Ejecución concurrente en paralelo de DELETE /api/eventos-atp/f61c4532-4e41-4b8b-813b-c394546352cc	Una petición retorna 200 OK y la segunda 404 Not Found sin errores 500	R1: HTTP 200 OK; R2: HTTP 404 Not Found ("no existe o ya fue dado de baja")	APROBADO	14/12/2026 02:08	N/A	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-12	Emisión WebSocket evento_atp:eliminado hacia admin, encargado y mapa sin broadcast global	Tiempo Real CA-6	WebSocket Live / Unitaria	Alta	Servidor Socket.io activo con clientes en admin, encargado, mapa y call-center	DELETE /api/eventos-atp/02dafbc5-b9a3-44ea-83c2-90aafbcc88f8 y suite src/lib/socket/__tests__/evento-atp.test.ts	Emisión multi-sala a admin, encargado y mapa con payload completo; call-center recibe 0 eventos	Salas admin, encargado y mapa reciben payload completo; call-center recibe 0 eventos; 3/3 tests Socket en verde	APROBADO	14/12/2026 02:08	N/A	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-13	Reversibilidad DDL (up y down) de migración 077_evento_atp_baja_logica.ts e idempotencia del permiso en PostgreSQL 16	Integridad BD	Migración / PostgreSQL	Crítica	PostgreSQL 16 activo con esquema SGRAI	Ejecución de up(db), down(db) y up(db) de 077_evento_atp_baja_logica.ts más consulta SQL de esquema	Agrega activo, eliminado_en, eliminado_por_id, idx_evento_atp_eliminado_en y permiso eventos_atp:eliminar para ADMIN; down revierte limpio	up/down/up exitosos en PostgreSQL 16 real; 2/2 tests unitarios de migración aprobados	APROBADO	14/12/2026 02:08	N/A	feat(db): agregar baja logica y permiso de eventos ATP (H63)
CP-H63-API-14	Publicación de ruta DELETE /api/eventos-atp/{id} y esquemas H63 en GET /openapi.json en vivo	Contrato OpenAPI	OpenAPI 3.0 / API Live	Alta	Servidor API activo exponiendo /openapi.json	GET http://localhost:3001/openapi.json	Operación delete, BearerAuth, EliminarEventoAtpResponse, EventoAtpConflictoEliminacion y códigos 200/400/401/403/404/409/500 expuestos	Ruta y ambos esquemas presentes y válidos en GET /openapi.json en vivo	APROBADO	14/12/2026 02:08	N/A	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-15	Ejecución completa de suite Vitest, filtro H63, TypeScript, ESLint y compilación Next.js	Regresión / Build	Suite Completa / CI	Alta	Entorno Node.js, Vitest, ESLint y Next.js 16.3.4 configurados	npx tsc --noEmit && npm run lint && npm test && npm test -- -t "(H63)" && npm run build	0 errores de tipos/ESLint, build exitoso y 100% de pruebas unitarias pasando	0 errores tsc/lint; build exitoso (30 rutas); 130 archivos / 1319 tests pass; filtro (H63) 21/21 pass	APROBADO	14/12/2026 02:08	N/A	test(api): cubrir baja logica y conflictos de eventos ATP (H63)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables

### 5.1 Pruebas Automatizadas (Vitest, TypeScript, ESLint y Build)

#### 5.1.1 Suite Focalizada del Módulo H63, Migración `077`, Socket.io y OpenAPI
```bash
npx vitest run \
  src/app/api/eventos-atp/\[id\]/__tests__/route.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.eliminacion.repository.test.ts \
  src/lib/socket/__tests__/evento-atp.test.ts \
  src/lib/db/migrations/__tests__/077_evento_atp_baja_logica.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
```

**Salida de Consola:**
```text
 ✓ src/lib/db/migrations/__tests__/077_evento_atp_baja_logica.test.ts (2 tests) 9ms
 ✓ src/lib/socket/__tests__/evento-atp.test.ts (3 tests) 13ms
 ✓ src/modules/eventos-atp/__tests__/evento-atp.eliminacion.repository.test.ts (8 tests) 17ms
 ✓ src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts (17 tests) 23ms
 ✓ src/modules/eventos-atp/__tests__/evento-atp.service.test.ts (17 tests) 32ms
 ✓ src/app/api/eventos-atp/[id]/__tests__/route.test.ts (11 tests) 34ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 394ms

 Test Files  7 passed (7)
      Tests  59 passed (59)
   Duration  1.84s
```

#### 5.1.2 Filtro Vitest por Etiqueta `(H63)`
```bash
npm test -- -t "(H63)"
```

**Salida de Consola:**
```text
 Test Files  5 passed | 125 skipped (130)
      Tests  21 passed | 1298 skipped (1319)
   Duration  7.31s
```

#### 5.1.3 Suite Completa, Chequeo Estático y Compilación
```bash
npx tsc --noEmit && npm run lint && npm test && npm run build
```

**Salida de Consola:**
```text
Test Files  130 passed (130)
     Tests  1319 passed (1319)
  Duration  7.42s

✓ Compiled successfully in 4.1s
✓ Finished TypeScript in 4.3s
✓ Generating static pages using 15 workers (30/30) in 396ms
```

#### 5.1.4 Validación de Integración con `origin/develop`
```bash
git merge-tree --write-tree origin/develop HEAD
```

**Salida de Consola (`exit 1`):**
```text
CONFLICTO (contenido): Conflicto de fusión en docs/api/eventos-atp.md
CONFLICTO (contenido): Conflicto de fusión en docs/database/README.md
CONFLICTO (contenido): Conflicto de fusión en docs/qa/HU62_LISTADO_EVENTOS_ATP_CASOS_DE_PRUEBA.md
CONFLICTO (contenido): Conflicto de fusión en src/lib/socket/types.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/eventos-atp/__tests__/evento-atp.service.test.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/eventos-atp/evento-atp.repository.ts
```

---

### 5.2 Pruebas HTTP en Vivo mediante `cURL` y Verificación en PostgreSQL (`http://localhost:3001`)

#### 5.2.1 Obtención de Tokens de Sesión
```bash
TOKEN_ADMIN=$(curl -s -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"admin@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token ?? d.accessToken ?? d.data?.token ?? "")')

TOKEN_ENC=$(curl -s -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token ?? d.accessToken ?? d.data?.token ?? "")')

TOKEN_CC=$(curl -s -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token ?? d.accessToken ?? d.data?.token ?? "")')
```

#### 5.2.2 Autenticación, RBAC y Validación de Parámetros (`401`, `403`, `400`, `404`)
```bash
curl -s -i -X DELETE http://localhost:3001/api/eventos-atp/50000000-0000-4000-8000-000000000001
curl -s -i -X DELETE http://localhost:3001/api/eventos-atp/50000000-0000-4000-8000-000000000001 \
  -H "Authorization: Bearer token.invalido.123"
curl -s -i -X DELETE http://localhost:3001/api/eventos-atp/no-es-uuid \
  -H "Authorization: Bearer $TOKEN_ADMIN"
curl -s -i -X DELETE http://localhost:3001/api/eventos-atp/50000000-0000-4000-8000-000000000001 \
  -H "Authorization: Bearer $TOKEN_ENC"
curl -s -i -X DELETE http://localhost:3001/api/eventos-atp/99999999-9999-4999-8999-999999999999 \
  -H "Authorization: Bearer $TOKEN_ADMIN"
```

**Respuestas HTTP/JSON Obtenidas:**
```http
HTTP/1.1 401 Unauthorized
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}

HTTP/1.1 401 Unauthorized
{"message":"Token de sesión inválido o expirado."}

HTTP/1.1 400 Bad Request
{"message":"El identificador del Evento ATP proporcionado no es un UUID válido."}

HTTP/1.1 403 Forbidden
{"message":"Acceso denegado. Se requiere el perfil de Administrador o el permiso eventos_atp:eliminar."}

HTTP/1.1 404 Not Found
{"message":"El Evento ATP '99999999-9999-4999-8999-999999999999' no existe o ya fue dado de baja."}
```

#### 5.2.3 Baja Lógica Exitosa (`200 OK`), Verificación en BD, Exclusión en Lecturas y No Reutilización de Código
```bash
CREATE_RESP=$(curl -s -X POST http://localhost:3001/api/eventos-atp \
  -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{
    "codigo": "ATP-2026-QA63",
    "nombre": "Evento Prueba Baja Logica H63",
    "descripcion": "Evento ATP de prueba sin operaciones vinculadas para validar baja logica.",
    "tipoAmenaza": "METEOROLOGICA",
    "nivelAlerta": "VERDE",
    "fechaInicio": "2026-12-01T10:00",
    "fechaTermino": "2026-12-02T18:00",
    "delegacionIds": []
  }')

QA_ID=$(echo "$CREATE_RESP" | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.data.id)')

curl -s -i -X DELETE "http://localhost:3001/api/eventos-atp/$QA_ID" \
  -H "Authorization: Bearer $TOKEN_ADMIN"

curl -s -i -X DELETE "http://localhost:3001/api/eventos-atp/$QA_ID" \
  -H "Authorization: Bearer $TOKEN_ADMIN"

curl -s "http://localhost:3001/api/eventos-atp?busqueda=ATP-2026-QA63" \
  -H "Authorization: Bearer $TOKEN_ADMIN"

curl -s -i "http://localhost:3001/api/eventos-atp/$QA_ID" \
  -H "Authorization: Bearer $TOKEN_ADMIN"

curl -s -i -X POST http://localhost:3001/api/eventos-atp \
  -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{
    "codigo": "ATP-2026-QA63",
    "nombre": "Reintento Codigo Eliminado",
    "descripcion": "Validacion de no reutilizacion de codigo tras baja logica.",
    "tipoAmenaza": "METEOROLOGICA",
    "nivelAlerta": "VERDE",
    "fechaInicio": "2026-12-01T10:00",
    "fechaTermino": "2026-12-02T18:00",
    "delegacionIds": []
  }'
```

**Respuestas HTTP/JSON y SQL Obtenidas:**
```http
HTTP/1.1 200 OK
{"message":"Evento ATP dado de baja lógicamente exitosamente.","data":{"id":"1de25622-9201-4eff-ac93-0d3730f793e2","codigo":"ATP-2026-QA63","nombre":"Evento Prueba Baja Logica H63","activo":false,"eliminadoPorId":"00000000-0000-4000-8000-000000000001","eliminadoEn":"2026-12-14T05:07:38.451Z"}}

HTTP/1.1 404 Not Found
{"message":"El Evento ATP '1de25622-9201-4eff-ac93-0d3730f793e2' no existe o ya fue dado de baja."}

HTTP/1.1 200 OK (GET /api/eventos-atp?busqueda=ATP-2026-QA63)
{"message":"Listado de Eventos ATP obtenido exitosamente.","data":[],"meta":{"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false},"total":0,"totalPages":0}

HTTP/1.1 404 Not Found (GET /api/eventos-atp/{id})
{"message":"El Evento ATP '1de25622-9201-4eff-ac93-0d3730f793e2' no existe en el sistema."}

HTTP/1.1 409 Conflict (POST reutilizando código)
{"message":"Ya existe un Evento ATP registrado con el código 'ATP-2026-QA63'."}
```

```sql
SELECT id, codigo, activo, eliminado_en IS NOT NULL AS tiene_eliminado_en, eliminado_por_id
FROM evento_atp
WHERE id = '1de25622-9201-4eff-ac93-0d3730f793e2';
-- 1de25622-9201-4eff-ac93-0d3730f793e2 | ATP-2026-QA63 | f | t | 00000000-0000-4000-8000-000000000001
```

#### 5.2.4 Reproducción en Vivo de `BUG-H63-API-01` (Entidades Terminales Bloqueadas con `409`)
```bash
curl -s -i -X DELETE "http://localhost:3001/api/eventos-atp/$HIST_ID" \
  -H "Authorization: Bearer $TOKEN_ADMIN"
```

**Respuesta Obtenida (Fallo — Defecto `BUG-H63-API-01`):**
```http
HTTP/1.1 409 Conflict

{
  "statusCode": 409,
  "error": "Conflict",
  "codigo": "EVENTO_ATP_CON_OPERACIONES_ACTIVAS",
  "message": "No es posible dar de baja el Evento ATP 'ATP-2026-HIST' porque mantiene entidades vinculadas: 1 incidente vinculado (INC-2026-QA63R); 1 operación de recuperación vinculada (REC-2026-QA63C). Desvincule esas entidades desde el detalle del Evento ATP antes de reintentar.",
  "detalles": {
    "incidentes": [
      {
        "id": "f6300000-0000-4000-8000-000000000001",
        "codigo": "INC-2026-QA63R",
        "nombre": "Inundación",
        "estado": "RESUELTO"
      }
    ],
    "eventosPrevencion": [],
    "recuperaciones": [
      {
        "id": "f6300000-0000-4000-8000-000000000002",
        "codigo": "REC-2026-QA63C",
        "nombre": "Recuperacion completada QA",
        "estado": "COMPLETADA"
      }
    ],
    "eventosAsistenciaSocial": [],
    "misiones": [],
    "totales": {
      "incidentes": 1,
      "eventosPrevencion": 0,
      "recuperaciones": 1,
      "eventosAsistenciaSocial": 0,
      "misiones": 0,
      "total": 2
    }
  }
}
```

#### 5.2.5 Rechazo `409 Conflict` con Operaciones Activas (`EN_ATENCION` y Misión `EN_CURSO`)
```bash
curl -s -i -X DELETE "http://localhost:3001/api/eventos-atp/$ACT_ID" \
  -H "Authorization: Bearer $TOKEN_ADMIN"
```

**Respuesta Obtenida:**
```http
HTTP/1.1 409 Conflict

{
  "statusCode": 409,
  "error": "Conflict",
  "codigo": "EVENTO_ATP_CON_OPERACIONES_ACTIVAS",
  "message": "No es posible dar de baja el Evento ATP 'ATP-2026-ACTV' porque mantiene entidades vinculadas: 1 incidente vinculado (INC-2026-QA63A); 1 misión vinculada (MIS-2026-QA63A). Desvincule esas entidades desde el detalle del Evento ATP antes de reintentar.",
  "detalles": {
    "incidentes": [
      {
        "id": "f6300000-0000-4000-8000-000000000011",
        "codigo": "INC-2026-QA63A",
        "nombre": "Anegamiento",
        "estado": "EN_ATENCION"
      }
    ],
    "eventosPrevencion": [],
    "recuperaciones": [],
    "eventosAsistenciaSocial": [],
    "misiones": [
      {
        "id": "f6300000-0000-4000-8000-000000000012",
        "codigo": "MIS-2026-QA63A",
        "nombre": "Mision en curso QA",
        "estado": "EN_CURSO",
        "tipoMision": "ATENCION_CUADRILLA"
      }
    ],
    "totales": {
      "incidentes": 1,
      "eventosPrevencion": 0,
      "recuperaciones": 0,
      "eventosAsistenciaSocial": 0,
      "misiones": 1,
      "total": 2
    }
  }
}
```

#### 5.2.6 Concurrencia (Doble `DELETE` Simultáneo) y Verificación WebSocket Multi-Sala (`BUG-H63-API-03`)
```bash
curl -s -o /tmp/conc1.txt -w "R1:%{http_code}\n" -X DELETE "http://localhost:3001/api/eventos-atp/$CONC_ID" -H "Authorization: Bearer $TOKEN_ADMIN" &
curl -s -o /tmp/conc2.txt -w "R2:%{http_code}\n" -X DELETE "http://localhost:3001/api/eventos-atp/$CONC_ID" -H "Authorization: Bearer $TOKEN_ADMIN" &
wait
```

**Resultado Concurrencia:**
```text
R1:200
R2:404
Body1: {"message":"Evento ATP dado de baja lógicamente exitosamente.","data":{"id":"f61c4532-4e41-4b8b-813b-c394546352cc","codigo":"ATP-2026-CONC","nombre":"Evento ATP Concurrencia","activo":false,"eliminadoPorId":"00000000-0000-4000-8000-000000000001","eliminadoEn":"2026-12-14T05:07:56.578Z"}}
Body2: {"message":"El Evento ATP 'f61c4532-4e41-4b8b-813b-c394546352cc' no existe o ya fue dado de baja."}
```

**Resultado WebSocket en Vivo (`ws://localhost:3001/socket.io/?EIO=4&transport=websocket`):**
```text
DELETE status: 200 {"message":"Evento ATP dado de baja lógicamente exitosamente.","data":{"id":"02dafbc5-b9a3-44ea-83c2-90aafbcc88f8","codigo":"ATP-2026-WS01","nombre":"Evento WebSocket H63","activo":false,"eliminadoPorId":"00000000-0000-4000-8000-000000000001","eliminadoEn":"2026-12-14T05:08:20.930Z"}}
Room [admin] (admin-room) received 2 event(s): evento_atp:creado, evento_atp:eliminado
Room [administrador] (administrador-room) received 1 event(s): evento_atp:creado (0 evento_atp:eliminado)
Room [encargado] (encargado-room) received 2 event(s): evento_atp:creado, evento_atp:eliminado
Room [sala:encargados] (sala-encargados-room) received 1 event(s): evento_atp:creado (0 evento_atp:eliminado)
Room [mapa] (mapa-room) received 2 event(s): evento_atp:creado, evento_atp:eliminado
Room [call-center] (call-center-room) received 0 event(s): []
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos y Defectos Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** Proveer acción de eliminación en el listado y detalle del evento ATP, restringida al rol Administrador. | `CP-H63-API-03`, `CP-H63-API-14` | 🟡 **PARCIAL (Alcance Backend Cumplido)** | El backend provee `DELETE /api/eventos-atp/{id}` restringido al rol Administrador (`eventos_atp:eliminar`) y contrato OpenAPI. El renderizado de acciones en listado y detalle corresponde al frontend `sgrai-web`. |
| **CA-2:** Mostrar modal de confirmación advirtiendo sobre el impacto de la acción y solicitando confirmación explícita. | — | ⚪ **FUERA DE ALCANCE BACKEND** | Comportamiento de interfaz de usuario perteneciente exclusivamente al repositorio `sgrai-web`. El backend provee los datos de conflicto `409` (`detalles`) para mostrar entidades activas en la UI. |
| **CA-3:** Si existen entidades vinculadas activas (incidentes no en `RESUELTO`/`NO_ABORDABLE`, recuperaciones en ejecución o misiones en curso), rechazar con `409 Conflict` y detalle de elementos activos. | `CP-H63-API-07`, `CP-H63-API-08`, `BUG-H63-API-01` | 🔴 **NO CUMPLIDO** | Rechaza correctamente operaciones activas, pero también bloquea con `409` los incidentes `RESUELTO`/`NO_ABORDABLE` y entidades `COMPLETADA`/`CANCELADA`/`FINALIZADO`/`DESCARTADO`. |
| **CA-4:** Si no existen operaciones activas, aplicar baja estrictamente lógica con `eliminado_en = CURRENT_TIMESTAMP`, `eliminado_por_id = usuario.id` y `activo = false` en `evento_atp`. | `CP-H63-API-01`, `CP-H63-API-06`, `CP-H63-API-11`, `CP-H63-API-13`, `BUG-H63-API-04` | 🟡 **PARCIAL** | Aplica correctamente `activo = false`, `eliminado_en`, `eliminado_por_id` y bloqueo `FOR UPDATE` cuando no hay vínculos; falta validar `activo = true` de forma consistente y permitir la baja cuando solo hay operaciones cerradas. |
| **CA-5:** Preservar íntegras las relaciones históricas de incidentes o eventos resueltos con `evento_atp_id` para auditoría y reportería SENAPRED. | `BUG-H63-API-01`, `CP-H63-API-09`, `CP-H63-API-10` | 🔴 **NO CUMPLIDO** | Al bloquear con `409` cualquier entidad vinculada independientemente de su estado y exigir desvincularla (`evento_atp_id = NULL`), impide conservar la trazabilidad histórica hacia `evento_atp` tras la baja. |
| **CA-6:** Emitir el evento WebSocket `evento_atp:eliminado` a las salas `admin`, `encargado` y `mapa`. | `CP-H63-API-12`, `BUG-H63-API-03` | 🟡 **PARCIAL** | Emite `evento_atp:eliminado` a `admin`, `encargado` y `mapa` sin broadcast global, pero omite las salas alias institucionales `administrador` y `sala:encargados`. |
| **CA-7:** El endpoint `DELETE /api/eventos-atp/{id}` debe requerir el permiso RBAC `eventos_atp:eliminar`. | `CP-H63-API-02`, `CP-H63-API-03`, `CP-H63-API-04`, `CP-H63-API-13` | 🟢 **CUMPLIDO** | Migración `077` (requiere renumeración por `BUG-H63-API-02`) registra `eventos_atp:eliminar` y lo asigna a `ADMIN`; `eliminarEventoAtpService` exige rol Administrador o `eventos_atp:eliminar`. |


# Informe de Auditoría Técnica, Re-Test y Matriz de Casos de Prueba (QA): HU-63 — Baja Lógica de Eventos ATP (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP (`sgrai-api` — `DELETE /api/eventos-atp/{id}`).  
> **Historia de Usuario:** HU-63 — *"Como Administrador quiero eliminar mediante baja lógica un evento ATP que haya sido registrado por error o ya no sea requerido, para mantener el sistema con registros depurados y consistentes, preservando la trazabilidad histórica e impidiendo la eliminación accidental de alertas con operaciones activas."*  
> **Desarrollador Asignado:** Jonagu1  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/h63-eliminar-evento-atp`  
> **Commits Evaluados — Auditoría Inicial (Conventional Commits):**  
> * `feat(db): agregar baja logica y permiso de eventos ATP (H63)`  
> * `feat(api): implementar baja logica de eventos ATP (H63)`  
> * `test(api): cubrir baja logica y conflictos de eventos ATP (H63)`  
> * `docs(api): documentar baja logica de eventos ATP (H63)`  
> * `fix(api): corregir RBAC y correlativos de eventos ATP (H60/H61/H62)`  
> * `fix(api): bloquear baja de eventos ATP con vinculos`  
> * `Eliminar redundancia para el QA`  
>  
> **Commits Evaluados — Ciclo de Re-Test (Conventional Commits):**  
> * `chore(api): integrar origin/develop en la rama HU-63 y resolver conflictos`  
> * `fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)`  
> * `fix(api): renumerar la migracion H63 a 101 para evitar colision de correlativo`  
>  
> **Entorno de Pruebas:** Local (Docker PostgreSQL 16 + PostGIS + Redis 7 / Node.js / Servidor API en `http://localhost:3001`)  
> **Fecha de Auditoría Inicial:** 14/12/2026 02:08  
> **Fecha de Re-Test:** 16/12/2026 19:02  
> **Estado de Dictamen Actual:** 🔴 **RECHAZADO EN RE-TEST (4 DEFECTOS CORREGIDOS, 2 HALLAZGOS RESIDUALES ABIERTOS: 1 ALTO, 1 MEDIO)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica y Re-Test

Tras las correcciones aplicadas en la rama `feature/h63-eliminar-evento-atp`, se ejecutó el **Re-Test integral** validando la lógica de dominio, persistencia transaccional en PostgreSQL 16, control de acceso RBAC, emisión multi-sala WebSocket / Redis, reversibilidad de migración, contrato OpenAPI y compatibilidad de integración contra `origin/develop`.

### Resultado de la Verificación de Correcciones (Re-Test `16/12/2026`)
Los **cuatro defectos levantados en la auditoría inicial (`BUG-H63-API-01` a `BUG-H63-API-04`) fueron subsanados en el código fuente y migración**:
1. **`BUG-H63-API-01` (`CORREGIDO` — Crítica):** `obtenerDependenciasActivasEventoAtp()` filtró nuevamente por operaciones activas (`incidente` distinto de `RESUELTO`/`NO_ABORDABLE`, `evento_prevencion` y `recuperacion` en `PLANIFICADA`/`EN_EJECUCION`, `evento_asistencia_social` en `PENDIENTE`/`ASIGNADO`/`EN_EVALUACION_FIBE` y `mision` en `PLANIFICADA`/`DESPACHADA`/`EN_CURSO`). En prueba en vivo con entidades exclusivamente terminales/resueltas, `DELETE /api/eventos-atp/{id}` respondió `200 OK` preservando íntegro `evento_atp_id` en todas las tablas históricas (CA-3 y CA-5 cumplidos).
2. **`BUG-H63-API-02` (`CORREGIDO` — Alta):** Se integró `origin/develop` base (`c204b01`), resolviendo los 6 conflictos iniciales, eliminando `076_evento_atp_lectura.ts` en favor de `089_evento_atp_lectura.ts` (conservando el permiso de `Supervisor` y los filtros/RBAC de H62) y renumerando la migración de baja lógica a `101_evento_atp_baja_logica.ts`.
3. **`BUG-H63-API-03` (`CORREGIDO` — Media):** `emitirEventoAtpEliminado()` ahora emite en una sola llamada multi-sala a `["admin", "administrador", "encargado", "sala:encargados", "mapa"]` sin broadcast global, validado en vivo sobre `ws://localhost:3001/socket.io/`.
4. **`BUG-H63-API-04` (`CORREGIDO` — Media):** `eliminarEventoAtpLogicoRepo()` incorpora `.where("activo", "=", true)` en el `SELECT ... FOR UPDATE` y el `UPDATE` (respondiendo `404` consistente en `GET` y `DELETE` cuando `activo = false`), `src/app/openapi.json/__tests__/route.test.ts` cubre `DELETE /api/eventos-atp/{id}`, y se corrigió la tabla duplicada y el estado `ENTREGADA` en `docs/api/eventos-atp.md`.

### Nuevos Hallazgos Residuales Bloqueantes del Merge (`Re-Test 16/12/2026`)
Pese a que toda la implementación funcional y las pruebas unitarias/en vivo aprobaron sin errores, persisten **dos hallazgos documentales / de integración Git** que impiden certificar la fusión inmediata hacia `develop`:
1. **`BUG-H63-API-05` (`ABIERTO` — Alta):** Tras la integración del PR #73 (`feature/H72-cierre-caso-social`, migración `100_cierre_caso_social.ts`) en `origin/develop`, `git merge-tree --write-tree origin/develop HEAD` falla con código `1` por **1 conflicto de contenido en `docs/database/README.md`** (sección de correlativos de migración).
2. **`BUG-H63-API-06` (`ABIERTO` — Media):** En `docs/api/eventos-atp.md`, **Sección 1 (Regla 15, líneas 68–75)** continúa describiendo las reglas obsoletas anteriores al fix (afirma que el `409 Conflict` bloquea incidentes `RESUELTO`/`NO_ABORDABLE` y entidades cerradas `"sin importar su estado"`, y señala emisión a `admin`, `encargado` y `mapa` omitiendo `administrador` y `sala:encargados`), contradiciendo la Sección 17 y el código implementado.

| Métrica de Calidad | Auditoría Inicial (14/12/2026) | Re-Test (16/12/2026) | Observaciones Técnicas |
|---|:---:|:---:|---|
| **Total de Casos en Matriz** | **19** | **22** | 4 Defectos Corregidos + 2 Nuevos Defectos Abiertos + 16 Casos Funcionales, RBAC, Concurrencia y BD |
| **Casos Aprobados / Corregidos** | **15** | **20** | `BUG-H63-API-01`..`04` corregidos + `CP-H63-API-01`..`16` aprobados |
| **Defectos Abiertos (`ABIERTO`)** | **4** | **2** | 1 Alto (`BUG-H63-API-05` conflicto en `docs/database/README.md`), 1 Medio (`BUG-H63-API-06` contradicción en `docs/api/eventos-atp.md`) |
| **Casos Bloqueados (`BLOQUEADO`)** | **0** | **0** | Entorno PostgreSQL 16 + PostGIS, Redis 7 y servidor HTTP/Socket.io plenamente operativos |
| **Tasa de Aprobación (% Pass)** | **78.9%** | **90.9%** | `20` aprobados/corregidos / `22` registros evaluados |
| **Suite Focalizada H63 (Vitest)** | **7 archivos / 59 tests** | 🟢 **8 archivos / 62 tests** | Incluye `evento-atp.eliminacion.dependencias.repository.test.ts` (SQL compilado) y `route.test.ts` de OpenAPI |
| **Filtro Vitest `-t "(H63)"`** | **5 archivos / 21 tests** | 🟢 **6 archivos / 24 tests** | `24` ejecutados y aprobados (`1728` omitidos sobre `1752` totales) en `9.96s` |
| **Suite Completa de la API (Vitest)** | **130 archivos / 1319 tests** | 🟢 **193 archivos / 1752 tests** | `100%` de archivos y pruebas aprobados en `11.28s` sin regresiones |
| **TypeCheck (`npm run typecheck`) y ESLint** | **0 errores** | 🟢 **0 errores** | `next typegen && tsc --noEmit` (previa limpieza `.next`) y `npm run lint` con salida `0` |
| **Compilación de Producción (`npm run build`)** | **Exitosa (30 rutas)** | 🟢 **Exitosa (34 páginas)** | Next.js 16.3.4 (Turbopack) compila y finaliza TypeScript sin errores |
| **Fusión Simulada contra `origin/develop`** | 🔴 **Conflicto (6 archivos)** | 🔴 **Conflicto (1 archivo)** | `0` conflictos en código o migraciones; **1 conflicto residual** en `docs/database/README.md` (`exit 1`) |

---

## 2. Registro Técnico de Defectos Detectados

### `BUG-H63-API-05`: Nuevo Conflicto de Fusión en `docs/database/README.md` contra `origin/develop` tras Integración de `100_cierre_caso_social.ts`
* **Severidad:** **ALTA** (Bloqueante de Merge en Pull Request).
* **Estado:** 🔴 **`ABIERTO`** *(Detectado en Re-Test: `16/12/2026 19:02`)*
* **Archivo Afectado:**
  * `docs/database/README.md` (Sección 7.1 *Correr Migraciones*, líneas 833–840 frente a `origin/develop`).
* **Descripción Técnica del Defecto:**  
  Posteriormente a que la rama integrara `origin/develop` (`c204b01`) y renumerara la migración H63 a `101_evento_atp_baja_logica.ts`, el PR #73 (`feature/H72-cierre-caso-social`) se integró en `origin/develop` incorporando `100_cierre_caso_social.ts` y modificando las mismas líneas de documentación sobre el rango correlativo de migraciones en `docs/database/README.md`. Al ejecutar `git merge-tree --write-tree origin/develop HEAD`, Git falla con código `1` por conflicto de contenido en ese archivo. En el código fuente y migraciones (`100_cierre_caso_social.ts` vs `101_evento_atp_baja_logica.ts`) **no existen colisiones**.
* **Pasos para Reproducir:**  
  1. Actualizar referencias remotas con `git fetch origin`.
  2. Ejecutar `git merge-tree --write-tree origin/develop HEAD`.
  3. Observar salida `CONFLICTO (contenido): Conflicto de fusión en docs/database/README.md` con código de salida `1`.
* **Solución Técnica Sugerida:**  
  Integrar nuevamente `origin/develop` sobre `feature/h63-eliminar-evento-atp` resolviendo el conflicto en `docs/database/README.md` para conservar tanto la documentación de `100_cierre_caso_social.ts` (HU-72) como la de `101_evento_atp_baja_logica.ts` (HU-63) e incorporar los cambios vigentes de `src/lib/db/types.ts` y `vinculacion.service.ts`.

---

### `BUG-H63-API-06`: Contradicción Documental Residual en `docs/api/eventos-atp.md` (Sección 1, Regla 15)
* **Severidad:** **MEDIA** (Inconsistencia en Documentación Técnica Oficial de la API).
* **Estado:** 🔴 **`ABIERTO`** *(Detectado en Re-Test: `16/12/2026 19:02`)*
* **Archivo Afectado:**
  * `docs/api/eventos-atp.md` (Sección 1 *Contexto y Reglas de Negocio Aplicadas*, ítem 15, líneas 65–76).
* **Descripción Técnica del Defecto:**  
  Aunque la Sección 17 (`## 17. Detalle de Endpoint: DELETE /api/eventos-atp/{id} (H63)`, líneas 2036–2153) y la especificación OpenAPI fueron actualizadas tras los fixes de `BUG-H63-API-01` y `BUG-H63-API-03`, la **Regla 15 de la Sección 1 (líneas 68–75)** continúa documentando la versión previa al fix:
  1. Indica que el `409 Conflict` se dispara ante *"incidentes vinculados en cualquier estado, incluidos `RESUELTO` y `NO_ABORDABLE`"*, *"eventos de prevención activos y no eliminados, sin importar su estado"*, *"operaciones de recuperación no eliminadas, sin importar su estado"* y *"eventos de asistencia social no eliminados, sin importar su estado"*.
  2. Señala que `evento_atp:eliminado` se emite únicamente *"a las salas `admin`, `encargado` y `mapa`"*, omitiendo `administrador` y `sala:encargados`.
* **Pasos para Reproducir:**  
  1. Comparar las líneas 65–76 con las líneas 2036–2153 de `docs/api/eventos-atp.md`.
  2. Contrastar con `obtenerDependenciasActivasEventoAtp()` en `src/modules/eventos-atp/evento-atp.repository.ts` y `emitirEventoAtpEliminado()` en `src/lib/socket/index.ts`.
* **Solución Técnica Sugerida:**  
  Actualizar la Regla 15 en `docs/api/eventos-atp.md` (líneas 65–76) para alinearla con Sección 17: especificar que el `409 Conflict` aplica únicamente sobre operaciones activas (`incidente` distinto de `RESUELTO` y `NO_ABORDABLE`, prevención y recuperación en `PLANIFICADA` o `EN_EJECUCION`, asistencia social en `PENDIENTE`, `ASIGNADO` o `EN_EVALUACION_FIBE`, y misión en `PLANIFICADA`, `DESPACHADA` o `EN_CURSO`), remarcar que las operaciones cerradas preservan su `evento_atp_id`, e incluir las salas `admin`, `administrador`, `encargado`, `sala:encargados` y `mapa`.

---

### `BUG-H63-API-01`: Bloqueo `409 Conflict` Ante Incidentes Resueltos (`RESUELTO`/`NO_ABORDABLE`) o Entidades Terminales, Violando CA-3 y CA-5
* **Severidad:** **CRÍTICA** (Regla de Negocio CA-3 y Preservación Histórica SENAPRED CA-5).
* **Estado:** 🟢 **`CORREGIDO`** *(Detectado: `14/12/2026 02:08` | Verificado en Re-Test: `16/12/2026 19:02`)*
* **Verificación en Re-Test:**  
  * En `src/modules/eventos-atp/evento-atp.repository.ts`, `obtenerDependenciasActivasEventoAtp()` aplica filtros SQL de operaciones activas: `REPLACE(UPPER(COALESCE(estado, '')), ' ', '_') NOT IN ('RESUELTO', 'NO_ABORDABLE')` en `incidente`; `activo = true AND eliminado_en IS NULL AND estado IN ('PLANIFICADA', 'EN_EJECUCION')` en `evento_prevencion`; `eliminado_en IS NULL AND estado IN ('PLANIFICADA', 'EN_EJECUCION')` en `recuperacion`; `eliminado_en IS NULL AND estado IN ('PENDIENTE', 'ASIGNADO', 'EN_EVALUACION_FIBE')` en `evento_asistencia_social`; y `estado IN ('PLANIFICADA', 'DESPACHADA', 'EN_CURSO')` sobre orígenes vigentes en `mision`.
  * En prueba en vivo sobre `ATP-2026-HIST` vinculado simultáneamente a incidentes `RESUELTO`, `NO_ABORDABLE` y legado `"Resuelto"`, prevenciones `COMPLETADA`/`CANCELADA`, recuperaciones `COMPLETADA`/`CANCELADA`, asistencias sociales `FINALIZADO`/`DESCARTADO` y misiones cerradas (`COMPLETADA`, `CANCELADA`, `RECHAZADA`), `DELETE /api/eventos-atp/{id}` retornó **`HTTP 200 OK`**.
  * La consulta posterior en PostgreSQL confirmó que las **9 entidades históricas** conservaron íntegro su `evento_atp_id` y las consultas `GET /api/misiones?eventoAtpId=...` y `GET /api/incidentes/{id}` respondieron `200 OK`.

---

### `BUG-H63-API-02`: Desincronización Inicial con `origin/develop`: 6 Conflictos de Fusión, Colisión de Migración `076`/`089` y Secuencia `077` Desfasada frente a `099`
* **Severidad:** **ALTA** (Bloqueante de Integración Git / Secuencia de Migraciones Kysely).
* **Estado:** 🟢 **`CORREGIDO`** *(Detectado: `14/12/2026 02:08` | Verificado en Re-Test: `16/12/2026 19:02`)*
* **Verificación en Re-Test:**  
  * Se integró `origin/develop` base (`c204b01`), resolviendo los 6 conflictos iniciales sin pérdida de lógica, eliminando la migración obsoleta `076_evento_atp_lectura.ts` en favor de `089_evento_atp_lectura.ts` (con permiso `eventos_atp:leer` verificado en `ADMIN`, `ENCARGADO` y `SUPERVISOR`) y manteniendo operativos los filtros y RBAC de H62 (`SUP GET /api/eventos-atp` = `200 OK`).
  * La migración de baja lógica se renumeró a `101_evento_atp_baja_logica.ts`, ejecutando sin colisiones sobre `099_cuadrilla_ultima_ubicacion` y evitando conflictos con `100_cierre_caso_social.ts` de `origin/develop`. *(El conflicto documental posterior en `docs/database/README.md` tras el merge del PR #73 queda registrado en `BUG-H63-API-05`.)*

---

### `BUG-H63-API-03`: Emisión WebSocket `evento_atp:eliminado` Omite Salas Alias Institucionales (`administrador` y `sala:encargados`)
* **Severidad:** **MEDIA** (Tiempo Real / Consistencia entre Clientes WebSocket).
* **Estado:** 🟢 **`CORREGIDO`** *(Detectado: `14/12/2026 02:08` | Verificado en Re-Test: `16/12/2026 19:02`)*
* **Verificación en Re-Test:**  
  * `emitirEventoAtpEliminado()` en `src/lib/socket/index.ts` emite hacia `["admin", "administrador", "encargado", "sala:encargados", "mapa"]` en una sola llamada `io.to(salas).emit(...)` con fallback Redis Pub/Sub.
  * En ejecución en vivo sobre `ws://localhost:3001/socket.io/`, los 5 clientes suscritos a dichas salas recibieron `evento_atp:eliminado` con idéntico payload (`activo: false`), mientras `call-center` recibió `0` eventos.

---

### `BUG-H63-API-04`: Omisión de `activo = true` en `eliminarEventoAtpLogicoRepo`, Falta de Cobertura OpenAPI en Tests y Errores Menores de Tabla/Estado en `docs/api/eventos-atp.md`
* **Severidad:** **MEDIA** (Consistencia de Baja Lógica, Cobertura Contractual y Documentación).
* **Estado:** 🟢 **`CORREGIDO`** *(Detectado: `14/12/2026 02:08` | Verificado en Re-Test: `16/12/2026 19:02`)*
* **Verificación en Re-Test:**  
  * `eliminarEventoAtpLogicoRepo()` filtra `.where("activo", "=", true)` tanto en `SELECT ... FOR UPDATE` como en `UPDATE`. En prueba en vivo con `ATP-2026-INAC` (`activo = false`, `eliminado_en IS NULL`), tanto `GET /api/eventos-atp/{id}` como `DELETE /api/eventos-atp/{id}` respondieron consistentemente `HTTP 404 Not Found`.
  * `src/app/openapi.json/__tests__/route.test.ts` incorpora aserciones explícitas sobre `DELETE /api/eventos-atp/{id}`, `BearerAuth`, códigos `200`/`400`/`401`/`403`/`404`/`409`/`500`, `EliminarEventoAtpResponse` y `EventoAtpConflictoEliminacion`.
  * En `docs/api/eventos-atp.md` se depuraron las filas duplicadas de `prevencion`/`recuperacion` en la Sección 2 y se reemplazó `"ENTREGADA"` por `"PENDIENTE"` en el ejemplo `409` de la Sección 17. *(La contradicción residual en la Sección 1, Regla 15 se registra por separado como `BUG-H63-API-06`.)*

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H63-API-05` | Nuevo conflicto de fusión en docs/database/README.md contra origin/develop tras merge de 100_cierre_caso_social.ts | Integración Git | Branch / Docs | Alta | Rama feature/h63-eliminar-evento-atp frente a origin/develop actualizado (PR #73) | git merge-tree --write-tree origin/develop HEAD | Fusión limpia con exit 0 sin conflictos de contenido en ningún archivo | Falla git merge-tree (exit 1): CONFLICTO (contenido) en docs/database/README.md | ABIERTO | 16/12/2026 19:02 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H63-API-06` | Contradicción documental residual en docs/api/eventos-atp.md (Sección 1 Regla 15) sobre bloqueo de cerrados y salas WS | Documentación / Contrato | Docs | Media | Revisión de docs/api/eventos-atp.md frente al código fuente y OpenAPI vigentes | Comparación entre líneas 65-76 (Regla 15) y líneas 2036-2153 (Sección 17) de docs/api/eventos-atp.md | Regla 15 alineada a operaciones activas y 5 salas WS (admin, administrador, encargado, sala:encargados, mapa) | Regla 15 sigue describiendo bloqueo de RESUELTO/NO_ABORDABLE y omite salas administrador y sala:encargados | ABIERTO | 16/12/2026 19:02 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H63-API-01` | Bloqueo 409 erróneo al intentar dar de baja Evento ATP con incidentes RESUELTO/NO_ABORDABLE u operativos COMPLETADA/FINALIZADO | Regla de Negocio CA-3/CA-5 | Repository / API Live | Crítica | Evento ATP ATP-2026-HIST con incidentes RESUELTO/NO_ABORDABLE/Resuelto, prevenciones/recuperaciones COMPLETADA/CANCELADA, asistencias FINALIZADO/DESCARTADO y misiones cerradas | DELETE /api/eventos-atp/81b1d4f4-e16f-4559-83b8-912185372d81 con Bearer JWT de admin@valdivia.cl | HTTP 200 OK aplicando baja lógica en evento_atp y preservando evento_atp_id intacto en entidades históricas | HTTP 200 OK con activo=false y 9 entidades históricas conservando intacto evento_atp_id; SQL compilado y unit tests aprobados | CORREGIDO | 14/12/2026 02:08 | 16/12/2026 19:02 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `BUG-H63-API-02` | Desincronización con origin/develop: 6 conflictos de fusión, migración 076 vs 089 y secuencia 077 desfasada frente a 099 | Integración Git / BD | Branch / Migraciones | Alta | Rama feature/h63-eliminar-evento-atp sincronizada con origin/develop base y migración 101_evento_atp_baja_logica.ts | Integración de develop base, verificación de 089_evento_atp_lectura para Supervisor y npm run db:migrate en BD aislada | Eliminación de 076 duplicado, conservación de RBAC/filtros H62 y migración H63 sobre correlativo posterior a 099/100 | 0 conflictos de código/migraciones; 089_evento_atp_lectura y filtros H62 preservados (SUP 200 OK); migración 101 ejecutada limpio | CORREGIDO | 14/12/2026 02:08 | 16/12/2026 19:02 | chore(api): integrar origin/develop en la rama HU-63 y resolver conflictos / fix(api): renumerar la migracion H63 a 101 para evitar colision de correlativo |
| `BUG-H63-API-03` | Emisión WebSocket evento_atp:eliminado omite salas alias institucionales administrador y sala:encargados | Tiempo Real / Socket.io | WebSocket Live / Unitaria | Media | Clientes WS conectados en admin, administrador, encargado, sala:encargados, mapa y call-center | DELETE /api/eventos-atp/9e6ae663-f3d5-4357-a619-5399e7918481 tras suscripción a las 6 salas | Salas admin, administrador, encargado, sala:encargados y mapa reciben evento_atp:eliminado sin broadcast global | Las 5 salas autorizadas reciben evento_atp:eliminado con payload completo; call-center recibe 0 eventos | CORREGIDO | 14/12/2026 02:08 | 16/12/2026 19:02 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `BUG-H63-API-04` | Omisión de filtro activo=true en eliminarEventoAtpLogicoRepo, ausencia de test OpenAPI DELETE y errores en tabla/ejemplo de docs | Integridad / Contrato / Docs | Repository / Test / Docs | Media | Evento ATP-2026-INAC con activo=false y eliminado_en=NULL; revisión de openapi.json/route.test.ts y docs/api/eventos-atp.md | GET y DELETE /api/eventos-atp/a6854fe6-9ecc-4962-8ce4-49161209eb04; ejecución de openapi.json/__tests__/route.test.ts | Predicado activo=true consistente (404 en GET y DELETE), cobertura DELETE en route.test.ts y tabla/ejemplo 409 corregidos | GET y DELETE responden 404 consistentemente; route.test.ts cubre DELETE y esquemas H63; tabla sin duplicados y ejemplo usa PENDIENTE | CORREGIDO | 14/12/2026 02:08 | 16/12/2026 19:02 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `CP-H63-API-01` | Baja lógica exitosa (200 OK) de Evento ATP sin entidades vinculadas verificando persistencia en PostgreSQL | Funcional / CA-4 | API Live / PostgreSQL | Crítica | Evento ATP ATP-2026-QA63 activo sin entidades vinculadas y JWT de Administrador | DELETE /api/eventos-atp/01b226b5-ef08-42c1-a168-0ddf3dfed757 con Bearer JWT de admin@valdivia.cl | HTTP 200 OK con activo=false, eliminadoPorId y eliminadoEn; fila preservada en tabla evento_atp | HTTP 200 OK; PostgreSQL confirma activo=f, eliminado_en no nulo y eliminado_por_id=00000000-0000-4000-8000-000000000001 | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-02` | Rechazo HTTP 401 Unauthorized sin cabecera Authorization o con token JWT inválido | Seguridad / Auth | API Live / AuthGuard | Crítica | Endpoint DELETE /api/eventos-atp/{id} desplegado | Petición sin Authorization y con Authorization: Bearer token.invalido.123 | HTTP 401 Unauthorized impidiendo acceso no autenticado | HTTP 401 Unauthorized en ambos escenarios con mensaje de autenticación requerido/inválido | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-03` | Rechazo HTTP 403 Forbidden para usuarios sin rol Administrador ni permiso eventos_atp:eliminar | Seguridad / RBAC CA-1/CA-7 | API Live / Service | Crítica | Usuarios encargado@valdivia.cl, supervisor@valdivia.cl y callcenter@valdivia.cl sin permiso eventos_atp:eliminar | DELETE /api/eventos-atp/9ee56b03-c2ad-4fdf-9fc1-012c84d6c531 con Bearer JWT de Encargado, Supervisor y Call Center | HTTP 403 Forbidden indicando requerimiento de perfil Administrador o permiso eventos_atp:eliminar | HTTP 403 Forbidden con mensaje institucional exacto para los tres perfiles | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-04` | Autorización exitosa (200 OK) para usuario no Administrador con permiso delegado eventos_atp:eliminar | Seguridad / RBAC CA-7 | API Live / PostgreSQL | Alta | Permiso eventos_atp:eliminar asignado temporalmente al rol ENCARGADO en tabla rol_permiso | DELETE /api/eventos-atp/75265099-b5b1-401b-8674-3ac443c2429d con Bearer JWT de encargado@valdivia.cl | HTTP 200 OK registrando eliminadoPorId del usuario delegado | HTTP 200 OK con eliminadoPorId=00000000-0000-4000-8000-000000000003 | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | feat(db): agregar baja logica y permiso de eventos ATP (H63) |
| `CP-H63-API-05` | Rechazo HTTP 400 Bad Request cuando el parámetro de ruta id no cumple formato UUID | Validación / Contrato | Route Handler / API Live | Media | Usuario Administrador autenticado | DELETE /api/eventos-atp/no-es-uuid con Bearer JWT de admin@valdivia.cl | HTTP 400 Bad Request indicando identificador UUID inválido | HTTP 400 Bad Request: "El identificador del Evento ATP proporcionado no es un UUID válido." | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-06` | Rechazo HTTP 404 Not Found ante UUID inexistente o Evento ATP previamente dado de baja | Manejo de Errores / Idempotencia | API Live / Repository | Alta | UUID inexistente (99999999-...) y evento ATP-2026-QA63 ya eliminado lógicamente | DELETE sobre UUID inexistente y segundo DELETE sobre 01b226b5-ef08-42c1-a168-0ddf3dfed757 | HTTP 404 Not Found indicando que el Evento ATP no existe o ya fue dado de baja | HTTP 404 Not Found en ambos casos con mensaje institucional consistente | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-07` | Rechazo HTTP 409 Conflict con detalle estructurado ante incidente EN_ATENCION y misión EN_CURSO vinculados | Regla de Negocio CA-3 | API Live / PostgreSQL | Crítica | Evento ATP ATP-2026-ACTV con operaciones activas vinculadas (incidente EN_ATENCION y misión EN_CURSO) | DELETE /api/eventos-atp/9a68811f-6280-4bf9-a101-9eeab9766f84 con Bearer JWT de Administrador | HTTP 409 Conflict con codigo EVENTO_ATP_CON_OPERACIONES_ACTIVAS y detalles poblados | HTTP 409 Conflict retornando detalles completos, totales.total=5 y evento_atp intacto | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `CP-H63-API-08` | Rechazo HTTP 409 Conflict ante prevención PLANIFICADA, recuperación EN_EJECUCION y asistencia EN_EVALUACION_FIBE | Regla de Negocio CA-3 | Repository / Vitest | Crítica | Suites evento-atp.eliminacion.repository.test.ts y evento-atp.eliminacion.dependencias.repository.test.ts | Validación de predicados SQL compilados y simulación Kysely en memoria | Lanza ConflictError solo con estados activos y ejecuta UPDATE cuando entidades están cerradas | 10/10 pruebas de repositorio y 1/1 suite SQL compilado aprobadas; 0 mutaciones en 409 | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `CP-H63-API-09` | Exclusión de Evento ATP dado de baja en listado, detalle, resumen, vinculación y creación de asistencia social | Integridad / Regresión | API Live / Cross-Module | Alta | Evento ATP-2026-QA63 (01b226b5-ef08-42c1-a168-0ddf3dfed757) dado de baja lógicamente | GET /api/eventos-atp?busqueda=ATP-2026-QA63, GET /{id}, GET /{id}/resumen, POST /{id}/vinculos y POST /asistencia-social | Listado retorna data: [] y total: 0; detalle, resumen, vínculos y asistencia social retornan 404 | Comportamiento verificado en vivo en los 5 endpoints sin exponer ni vincular el evento eliminado | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-10` | Preservación de unicidad de código (409 Conflict) impidiendo reutilizar código de Evento ATP eliminado | Integridad de Datos | API Live / PostgreSQL | Alta | Evento ATP-2026-QA63 eliminado lógicamente en BD | POST /api/eventos-atp con {"codigo":"ATP-2026-QA63", ...} | HTTP 409 Conflict evitando colisión o reutilización de código histórico | HTTP 409 Conflict: "Ya existe un Evento ATP registrado con el código 'ATP-2026-QA63'." | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-11` | Serialización concurrente FOR UPDATE ante dos DELETE simultáneos sobre el mismo Evento ATP | Concurrencia / ACID | API Live / PostgreSQL | Crítica | Evento ATP limpio ATP-2026-CONC y dos peticiones paralelas | Ejecución concurrente en paralelo de DELETE /api/eventos-atp/9959f6e1-6755-4cbb-baac-f44f679e4be8 | Una petición retorna 200 OK y la segunda 404 Not Found sin errores 500 | R1: HTTP 200 OK; R2: HTTP 404 Not Found ("no existe o ya fue dado de baja") | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-12` | Emisión WebSocket evento_atp:eliminado hacia admin, administrador, encargado, sala:encargados y mapa sin broadcast global | Tiempo Real CA-6 | WebSocket Live / Unitaria | Alta | Servidor Socket.io activo con clientes en las 5 salas autorizadas y call-center | DELETE /api/eventos-atp/9e6ae663-f3d5-4357-a619-5399e7918481 y suite src/lib/socket/__tests__/evento-atp.test.ts | Emisión multi-sala a las 5 salas con payload completo; call-center recibe 0 eventos | Las 5 salas reciben payload completo; call-center recibe 0 eventos; 3/3 tests Socket en verde | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `CP-H63-API-13` | Reversibilidad DDL (up y down) de migración 101_evento_atp_baja_logica.ts e idempotencia del permiso en PostgreSQL 16 | Integridad BD | Migración / PostgreSQL | Crítica | PostgreSQL 16 activo con esquema SGRAI | Ejecución de up(db), down(db) y up(db) de 101_evento_atp_baja_logica.ts más consulta SQL de esquema | Agrega activo, eliminado_en, eliminado_por_id, idx_evento_atp_eliminado_en y permiso eventos_atp:eliminar para ADMIN; down revierte limpio | up/down/up exitosos en PostgreSQL 16 real; 2/2 tests unitarios de migración aprobados | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | fix(api): renumerar la migracion H63 a 101 para evitar colision de correlativo |
| `CP-H63-API-14` | Publicación de ruta DELETE /api/eventos-atp/{id} y esquemas H63 en GET /openapi.json en vivo y test contractual | Contrato OpenAPI | OpenAPI 3.0 / API Live | Alta | Servidor API activo exponiendo /openapi.json | GET http://localhost:3001/openapi.json y src/app/openapi.json/__tests__/route.test.ts | Operación delete, BearerAuth, EliminarEventoAtpResponse, EventoAtpConflictoEliminacion y códigos 200/400/401/403/404/409/500 expuestos | Ruta, esquemas y aserciones de route.test.ts válidos tanto en suite Vitest como en vivo | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `CP-H63-API-15` | Ejecución completa de suite Vitest, filtro H63, typecheck, ESLint y compilación Next.js | Regresión / Build | Suite Completa / CI | Alta | Entorno Node.js, Vitest, ESLint y Next.js 16.3.4 configurados | npm run typecheck && npm run lint && npm test && npm test -- -t "(H63)" && npm run build | 0 errores de tipos/ESLint, build exitoso y 100% de pruebas unitarias pasando | 0 errores typecheck/lint; build exitoso (34 páginas); 193 archivos / 1752 tests pass; filtro (H63) 24/24 pass | APROBADO | 14/12/2026 02:08 | 16/12/2026 19:02 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `CP-H63-API-16` | Bloqueo 409 en vivo ante las 5 categorías de operaciones activas y compatibilidad de lectura H62 con Supervisor tras baja | Regla de Negocio CA-3 / Regresión | API Live / PostgreSQL | Crítica | ATP-2026-ACTV con 5 operaciones activas; Supervisor consultando H62 y POST H60 | DELETE sobre ATP-2026-ACTV; GET /api/eventos-atp con fechaDesde/fechaHasta como Supervisor; GET /api/misiones y /api/incidentes tras baja | 409 con totales.total=5 en ATP activo; Supervisor obtiene 200 OK en listado/resumen H62; endpoints históricos responden 200 OK | 409 con totales.total=5 (1 de cada categoría); Supervisor GET 200 OK; misiones e incidentes históricos 200 OK | APROBADO | 16/12/2026 19:02 | 16/12/2026 19:02 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |

---

## 4. Bloque TSV para Hojas de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H63-API-05	Nuevo conflicto de fusión en docs/database/README.md contra origin/develop tras merge de 100_cierre_caso_social.ts	Integración Git	Branch / Docs	Alta	Rama feature/h63-eliminar-evento-atp frente a origin/develop actualizado (PR #73)	git merge-tree --write-tree origin/develop HEAD	Fusión limpia con exit 0 sin conflictos de contenido en ningún archivo	Falla git merge-tree (exit 1): CONFLICTO (contenido) en docs/database/README.md	ABIERTO	16/12/2026 19:02	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H63-API-06	Contradicción documental residual en docs/api/eventos-atp.md (Sección 1 Regla 15) sobre bloqueo de cerrados y salas WS	Documentación / Contrato	Docs	Media	Revisión de docs/api/eventos-atp.md frente al código fuente y OpenAPI vigentes	Comparación entre líneas 65-76 (Regla 15) y líneas 2036-2153 (Sección 17) de docs/api/eventos-atp.md	Regla 15 alineada a operaciones activas y 5 salas WS (admin, administrador, encargado, sala:encargados, mapa)	Regla 15 sigue describiendo bloqueo de RESUELTO/NO_ABORDABLE y omite salas administrador y sala:encargados	ABIERTO	16/12/2026 19:02	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H63-API-01	Bloqueo 409 erróneo al intentar dar de baja Evento ATP con incidentes RESUELTO/NO_ABORDABLE u operativos COMPLETADA/FINALIZADO	Regla de Negocio CA-3/CA-5	Repository / API Live	Crítica	Evento ATP ATP-2026-HIST con incidentes RESUELTO/NO_ABORDABLE/Resuelto, prevenciones/recuperaciones COMPLETADA/CANCELADA, asistencias FINALIZADO/DESCARTADO y misiones cerradas	DELETE /api/eventos-atp/81b1d4f4-e16f-4559-83b8-912185372d81 con Bearer JWT de admin@valdivia.cl	HTTP 200 OK aplicando baja lógica en evento_atp y preservando evento_atp_id intacto en entidades históricas	HTTP 200 OK con activo=false y 9 entidades históricas conservando intacto evento_atp_id; SQL compilado y unit tests aprobados	CORREGIDO	14/12/2026 02:08	16/12/2026 19:02	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
BUG-H63-API-02	Desincronización con origin/develop: 6 conflictos de fusión, migración 076 vs 089 y secuencia 077 desfasada frente a 099	Integración Git / BD	Branch / Migraciones	Alta	Rama feature/h63-eliminar-evento-atp sincronizada con origin/develop base y migración 101_evento_atp_baja_logica.ts	Integración de develop base, verificación de 089_evento_atp_lectura para Supervisor y npm run db:migrate en BD aislada	Eliminación de 076 duplicado, conservación de RBAC/filtros H62 y migración H63 sobre correlativo posterior a 099/100	0 conflictos de código/migraciones; 089_evento_atp_lectura y filtros H62 preservados (SUP 200 OK); migración 101 ejecutada limpio	CORREGIDO	14/12/2026 02:08	16/12/2026 19:02	chore(api): integrar origin/develop en la rama HU-63 y resolver conflictos / fix(api): renumerar la migracion H63 a 101 para evitar colision de correlativo
BUG-H63-API-03	Emisión WebSocket evento_atp:eliminado omite salas alias institucionales administrador y sala:encargados	Tiempo Real / Socket.io	WebSocket Live / Unitaria	Media	Clientes WS conectados en admin, administrador, encargado, sala:encargados, mapa y call-center	DELETE /api/eventos-atp/9e6ae663-f3d5-4357-a619-5399e7918481 tras suscripción a las 6 salas	Salas admin, administrador, encargado, sala:encargados y mapa reciben evento_atp:eliminado sin broadcast global	Las 5 salas autorizadas reciben evento_atp:eliminado con payload completo; call-center recibe 0 eventos	CORREGIDO	14/12/2026 02:08	16/12/2026 19:02	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
BUG-H63-API-04	Omisión de filtro activo=true en eliminarEventoAtpLogicoRepo, ausencia de test OpenAPI DELETE y errores en tabla/ejemplo de docs	Integridad / Contrato / Docs	Repository / Test / Docs	Media	Evento ATP-2026-INAC con activo=false y eliminado_en=NULL; revisión de openapi.json/route.test.ts y docs/api/eventos-atp.md	GET y DELETE /api/eventos-atp/a6854fe6-9ecc-4962-8ce4-49161209eb04; ejecución de openapi.json/__tests__/route.test.ts	Predicado activo=true consistente (404 en GET y DELETE), cobertura DELETE en route.test.ts y tabla/ejemplo 409 corregidos	GET y DELETE responden 404 consistentemente; route.test.ts cubre DELETE y esquemas H63; tabla sin duplicados y ejemplo usa PENDIENTE	CORREGIDO	14/12/2026 02:08	16/12/2026 19:02	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
CP-H63-API-01	Baja lógica exitosa (200 OK) de Evento ATP sin entidades vinculadas verificando persistencia en PostgreSQL	Funcional / CA-4	API Live / PostgreSQL	Crítica	Evento ATP ATP-2026-QA63 activo sin entidades vinculadas y JWT de Administrador	DELETE /api/eventos-atp/01b226b5-ef08-42c1-a168-0ddf3dfed757 con Bearer JWT de admin@valdivia.cl	HTTP 200 OK con activo=false, eliminadoPorId y eliminadoEn; fila preservada en tabla evento_atp	HTTP 200 OK; PostgreSQL confirma activo=f, eliminado_en no nulo y eliminado_por_id=00000000-0000-4000-8000-000000000001	APROBADO	14/12/2026 02:08	16/12/2026 19:02	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-02	Rechazo HTTP 401 Unauthorized sin cabecera Authorization o con token JWT inválido	Seguridad / Auth	API Live / AuthGuard	Crítica	Endpoint DELETE /api/eventos-atp/{id} desplegado	Petición sin Authorization y con Authorization: Bearer token.invalido.123	HTTP 401 Unauthorized impidiendo acceso no autenticado	HTTP 401 Unauthorized en ambos escenarios con mensaje de autenticación requerido/inválido	APROBADO	14/12/2026 02:08	16/12/2026 19:02	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-03	Rechazo HTTP 403 Forbidden para usuarios sin rol Administrador ni permiso eventos_atp:eliminar	Seguridad / RBAC CA-1/CA-7	API Live / Service	Crítica	Usuarios encargado@valdivia.cl, supervisor@valdivia.cl y callcenter@valdivia.cl sin permiso eventos_atp:eliminar	DELETE /api/eventos-atp/9ee56b03-c2ad-4fdf-9fc1-012c84d6c531 con Bearer JWT de Encargado, Supervisor y Call Center	HTTP 403 Forbidden indicando requerimiento de perfil Administrador o permiso eventos_atp:eliminar	HTTP 403 Forbidden con mensaje institucional exacto para los tres perfiles	APROBADO	14/12/2026 02:08	16/12/2026 19:02	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-04	Autorización exitosa (200 OK) para usuario no Administrador con permiso delegado eventos_atp:eliminar	Seguridad / RBAC CA-7	API Live / PostgreSQL	Alta	Permiso eventos_atp:eliminar asignado temporalmente al rol ENCARGADO en tabla rol_permiso	DELETE /api/eventos-atp/75265099-b5b1-401b-8674-3ac443c2429d con Bearer JWT de encargado@valdivia.cl	HTTP 200 OK registrando eliminadoPorId del usuario delegado	HTTP 200 OK con eliminadoPorId=00000000-0000-4000-8000-000000000003	APROBADO	14/12/2026 02:08	16/12/2026 19:02	feat(db): agregar baja logica y permiso de eventos ATP (H63)
CP-H63-API-05	Rechazo HTTP 400 Bad Request cuando el parámetro de ruta id no cumple formato UUID	Validación / Contrato	Route Handler / API Live	Media	Usuario Administrador autenticado	DELETE /api/eventos-atp/no-es-uuid con Bearer JWT de admin@valdivia.cl	HTTP 400 Bad Request indicando identificador UUID inválido	HTTP 400 Bad Request: "El identificador del Evento ATP proporcionado no es un UUID válido."	APROBADO	14/12/2026 02:08	16/12/2026 19:02	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-06	Rechazo HTTP 404 Not Found ante UUID inexistente o Evento ATP previamente dado de baja	Manejo de Errores / Idempotencia	API Live / Repository	Alta	UUID inexistente (99999999-...) y evento ATP-2026-QA63 ya eliminado lógicamente	DELETE sobre UUID inexistente y segundo DELETE sobre 01b226b5-ef08-42c1-a168-0ddf3dfed757	HTTP 404 Not Found indicando que el Evento ATP no existe o ya fue dado de baja	HTTP 404 Not Found en ambos casos con mensaje institucional consistente	APROBADO	14/12/2026 02:08	16/12/2026 19:02	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-07	Rechazo HTTP 409 Conflict con detalle estructurado ante incidente EN_ATENCION y misión EN_CURSO vinculados	Regla de Negocio CA-3	API Live / PostgreSQL	Crítica	Evento ATP ATP-2026-ACTV con operaciones activas vinculadas (incidente EN_ATENCION y misión EN_CURSO)	DELETE /api/eventos-atp/9a68811f-6280-4bf9-a101-9eeab9766f84 con Bearer JWT de Administrador	HTTP 409 Conflict con codigo EVENTO_ATP_CON_OPERACIONES_ACTIVAS y detalles poblados	HTTP 409 Conflict retornando detalles completos, totales.total=5 y evento_atp intacto	APROBADO	14/12/2026 02:08	16/12/2026 19:02	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
CP-H63-API-08	Rechazo HTTP 409 Conflict ante prevención PLANIFICADA, recuperación EN_EJECUCION y asistencia EN_EVALUACION_FIBE	Regla de Negocio CA-3	Repository / Vitest	Crítica	Suites evento-atp.eliminacion.repository.test.ts y evento-atp.eliminacion.dependencias.repository.test.ts	Validación de predicados SQL compilados y simulación Kysely en memoria	Lanza ConflictError solo con estados activos y ejecuta UPDATE cuando entidades están cerradas	10/10 pruebas de repositorio y 1/1 suite SQL compilado aprobadas; 0 mutaciones en 409	APROBADO	14/12/2026 02:08	16/12/2026 19:02	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
CP-H63-API-09	Exclusión de Evento ATP dado de baja en listado, detalle, resumen, vinculación y creación de asistencia social	Integridad / Regresión	API Live / Cross-Module	Alta	Evento ATP-2026-QA63 (01b226b5-ef08-42c1-a168-0ddf3dfed757) dado de baja lógicamente	GET /api/eventos-atp?busqueda=ATP-2026-QA63, GET /{id}, GET /{id}/resumen, POST /{id}/vinculos y POST /asistencia-social	Listado retorna data: [] y total: 0; detalle, resumen, vínculos y asistencia social retornan 404	Comportamiento verificado en vivo en los 5 endpoints sin exponer ni vincular el evento eliminado	APROBADO	14/12/2026 02:08	16/12/2026 19:02	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-10	Preservación de unicidad de código (409 Conflict) impidiendo reutilizar código de Evento ATP eliminado	Integridad de Datos	API Live / PostgreSQL	Alta	Evento ATP-2026-QA63 eliminado lógicamente en BD	POST /api/eventos-atp con {"codigo":"ATP-2026-QA63", ...}	HTTP 409 Conflict evitando colisión o reutilización de código histórico	HTTP 409 Conflict: "Ya existe un Evento ATP registrado con el código 'ATP-2026-QA63'."	APROBADO	14/12/2026 02:08	16/12/2026 19:02	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-11	Serialización concurrente FOR UPDATE ante dos DELETE simultáneos sobre el mismo Evento ATP	Concurrencia / ACID	API Live / PostgreSQL	Crítica	Evento ATP limpio ATP-2026-CONC y dos peticiones paralelas	Ejecución concurrente en paralelo de DELETE /api/eventos-atp/9959f6e1-6755-4cbb-baac-f44f679e4be8	Una petición retorna 200 OK y la segunda 404 Not Found sin errores 500	R1: HTTP 200 OK; R2: HTTP 404 Not Found ("no existe o ya fue dado de baja")	APROBADO	14/12/2026 02:08	16/12/2026 19:02	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-12	Emisión WebSocket evento_atp:eliminado hacia admin, administrador, encargado, sala:encargados y mapa sin broadcast global	Tiempo Real CA-6	WebSocket Live / Unitaria	Alta	Servidor Socket.io activo con clientes en las 5 salas autorizadas y call-center	DELETE /api/eventos-atp/9e6ae663-f3d5-4357-a619-5399e7918481 y suite src/lib/socket/__tests__/evento-atp.test.ts	Emisión multi-sala a las 5 salas con payload completo; call-center recibe 0 eventos	Las 5 salas reciben payload completo; call-center recibe 0 eventos; 3/3 tests Socket en verde	APROBADO	14/12/2026 02:08	16/12/2026 19:02	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
CP-H63-API-13	Reversibilidad DDL (up y down) de migración 101_evento_atp_baja_logica.ts e idempotencia del permiso en PostgreSQL 16	Integridad BD	Migración / PostgreSQL	Crítica	PostgreSQL 16 activo con esquema SGRAI	Ejecución de up(db), down(db) y up(db) de 101_evento_atp_baja_logica.ts más consulta SQL de esquema	Agrega activo, eliminado_en, eliminado_por_id, idx_evento_atp_eliminado_en y permiso eventos_atp:eliminar para ADMIN; down revierte limpio	up/down/up exitosos en PostgreSQL 16 real; 2/2 tests unitarios de migración aprobados	APROBADO	14/12/2026 02:08	16/12/2026 19:02	fix(api): renumerar la migracion H63 a 101 para evitar colision de correlativo
CP-H63-API-14	Publicación de ruta DELETE /api/eventos-atp/{id} y esquemas H63 en GET /openapi.json en vivo y test contractual	Contrato OpenAPI	OpenAPI 3.0 / API Live	Alta	Servidor API activo exponiendo /openapi.json	GET http://localhost:3001/openapi.json y src/app/openapi.json/__tests__/route.test.ts	Operación delete, BearerAuth, EliminarEventoAtpResponse, EventoAtpConflictoEliminacion y códigos 200/400/401/403/404/409/500 expuestos	Ruta, esquemas y aserciones de route.test.ts válidos tanto en suite Vitest como en vivo	APROBADO	14/12/2026 02:08	16/12/2026 19:02	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
CP-H63-API-15	Ejecución completa de suite Vitest, filtro H63, typecheck, ESLint y compilación Next.js	Regresión / Build	Suite Completa / CI	Alta	Entorno Node.js, Vitest, ESLint y Next.js 16.3.4 configurados	npm run typecheck && npm run lint && npm test && npm test -- -t "(H63)" && npm run build	0 errores de tipos/ESLint, build exitoso y 100% de pruebas unitarias pasando	0 errores typecheck/lint; build exitoso (34 páginas); 193 archivos / 1752 tests pass; filtro (H63) 24/24 pass	APROBADO	14/12/2026 02:08	16/12/2026 19:02	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
CP-H63-API-16	Bloqueo 409 en vivo ante las 5 categorías de operaciones activas y compatibilidad de lectura H62 con Supervisor tras baja	Regla de Negocio CA-3 / Regresión	API Live / PostgreSQL	Crítica	ATP-2026-ACTV con 5 operaciones activas; Supervisor consultando H62 y POST H60	DELETE sobre ATP-2026-ACTV; GET /api/eventos-atp con fechaDesde/fechaHasta como Supervisor; GET /api/misiones y /api/incidentes tras baja	409 con totales.total=5 en ATP activo; Supervisor obtiene 200 OK en listado/resumen H62; endpoints históricos responden 200 OK	409 con totales.total=5 (1 de cada categoría); Supervisor GET 200 OK; misiones e incidentes históricos 200 OK	APROBADO	16/12/2026 19:02	16/12/2026 19:02	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables (Re-Test `16/12/2026`)

### 5.1 Pruebas Automatizadas (Vitest, TypeScript, ESLint y Build)

#### 5.1.1 Suite Focalizada del Módulo H63, Migración `101`, Socket.io y OpenAPI
```bash
npx vitest run \
  src/app/api/eventos-atp/\[id\]/__tests__/route.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.eliminacion.repository.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.eliminacion.dependencias.repository.test.ts \
  src/lib/socket/__tests__/evento-atp.test.ts \
  src/lib/db/migrations/__tests__/101_evento_atp_baja_logica.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
```

**Salida de Consola:**
```text
 ✓ src/lib/db/migrations/__tests__/101_evento_atp_baja_logica.test.ts (2 tests) 4ms
 ✓ src/lib/socket/__tests__/evento-atp.test.ts (3 tests) 5ms
 ✓ src/modules/eventos-atp/__tests__/evento-atp.service.test.ts (17 tests) 20ms
 ✓ src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts (17 tests) 19ms
 ✓ src/modules/eventos-atp/__tests__/evento-atp.eliminacion.repository.test.ts (10 tests) 14ms
 ✓ src/modules/eventos-atp/__tests__/evento-atp.eliminacion.dependencias.repository.test.ts (1 test) 7ms
 ✓ src/app/api/eventos-atp/[id]/__tests__/route.test.ts (11 tests) 15ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 195ms

 Test Files  8 passed (8)
      Tests  62 passed (62)
   Duration  1.24s
```

#### 5.1.2 Filtro Vitest por Etiqueta `(H63)`
```bash
npm test -- -t "(H63)"
```

**Salida de Consola:**
```text
 Test Files  6 passed | 187 skipped (193)
      Tests  24 passed | 1728 skipped (1752)
   Duration  9.96s
```

#### 5.1.3 Suite Completa, TypeCheck, ESLint y Compilación
```bash
npm run typecheck && npm run lint && npm test && npm run build
```

**Salida de Consola:**
```text
Test Files  193 passed (193)
     Tests  1752 passed (1752)
  Duration  11.28s

✓ Compiled successfully in 1501ms
✓ Finished TypeScript in 12.0s
✓ Generating static pages using 15 workers (34/34) in 175ms
```

#### 5.1.4 Validación de Integración con `origin/develop` (`BUG-H63-API-05`)
```bash
git merge-tree --write-tree origin/develop HEAD
```

**Salida de Consola (`exit 1`):**
```text
CONFLICTO (contenido): Conflicto de fusión en docs/database/README.md
```

---

### 5.2 Pruebas HTTP en Vivo mediante `cURL` y Verificación en PostgreSQL (`http://localhost:3001`)

#### 5.2.1 Migración `101_evento_atp_baja_logica.ts` y Reversibilidad DDL (`up` / `down` / `up`)
```bash
npm run db:migrate
```
**Resultado en PostgreSQL 16:**
```sql
SELECT p.codigo, r.codigo AS rol
FROM rol_permiso rp
JOIN permiso p ON p.id = rp.permiso_id
JOIN rol r ON r.id = rp.rol_id
WHERE p.codigo IN ('eventos_atp:leer','eventos_atp:crear','eventos_atp:vincular','eventos_atp:eliminar')
ORDER BY p.codigo, r.codigo;
-- eventos_atp:crear    | ADMIN
-- eventos_atp:eliminar | ADMIN
-- eventos_atp:leer     | ADMIN
-- eventos_atp:leer     | ENCARGADO
-- eventos_atp:leer     | SUPERVISOR
-- eventos_atp:vincular | ADMIN
-- eventos_atp:vincular | ENCARGADO
```
```text
DOWN has activo: false eliminado_en: false
UP has activo: true eliminado_en: true eliminado_por_id: true
```

#### 5.2.2 Autenticación, RBAC (`ADMIN`, `ENCARGADO`, `SUPERVISOR`, `CALL_CENTER`) y Validación (`401`, `403`, `400`, `404`)
```bash
TOKEN_ADMIN=$(curl -s -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"admin@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token ?? d.accessToken ?? d.data?.token ?? "")')

TOKEN_ENC=$(curl -s -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token ?? d.accessToken ?? d.data?.token ?? "")')

TOKEN_SUP=$(curl -s -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token ?? d.accessToken ?? d.data?.token ?? "")')

curl -s -i -X DELETE http://localhost:3001/api/eventos-atp/9ee56b03-c2ad-4fdf-9fc1-012c84d6c531
curl -s -i -X DELETE http://localhost:3001/api/eventos-atp/9ee56b03-c2ad-4fdf-9fc1-012c84d6c531 -H "Authorization: Bearer token.invalido.123"
curl -s -i -X DELETE http://localhost:3001/api/eventos-atp/no-es-uuid -H "Authorization: Bearer $TOKEN_ADMIN"
curl -s -i -X DELETE http://localhost:3001/api/eventos-atp/9ee56b03-c2ad-4fdf-9fc1-012c84d6c531 -H "Authorization: Bearer $TOKEN_ENC"
curl -s -i -X DELETE http://localhost:3001/api/eventos-atp/9ee56b03-c2ad-4fdf-9fc1-012c84d6c531 -H "Authorization: Bearer $TOKEN_SUP"
curl -s -i -X DELETE http://localhost:3001/api/eventos-atp/99999999-9999-4999-8999-999999999999 -H "Authorization: Bearer $TOKEN_ADMIN"
```

**Respuestas HTTP/JSON Obtenidas:**
```http
HTTP/1.1 401 Unauthorized
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}

HTTP/1.1 401 Unauthorized
{"message":"Token de sesión inválido o expirado."}

HTTP/1.1 400 Bad Request
{"message":"El identificador del Evento ATP proporcionado no es un UUID válido."}

HTTP/1.1 403 Forbidden (ENCARGADO / SUPERVISOR / CALL_CENTER)
{"message":"Acceso denegado. Se requiere el perfil de Administrador o el permiso eventos_atp:eliminar."}

HTTP/1.1 404 Not Found
{"message":"El Evento ATP '99999999-9999-4999-8999-999999999999' no existe o ya fue dado de baja."}
```

#### 5.2.3 Baja Lógica Exitosa (`200 OK`), Exclusión en Lecturas/Vínculos, Permiso Delegado y No Reutilización de Código
```bash
curl -s -i -X DELETE "http://localhost:3001/api/eventos-atp/$QA_ID" -H "Authorization: Bearer $TOKEN_ADMIN"
curl -s -i -X DELETE "http://localhost:3001/api/eventos-atp/$QA_ID" -H "Authorization: Bearer $TOKEN_ADMIN"
curl -s "http://localhost:3001/api/eventos-atp?busqueda=ATP-2026-QA63" -H "Authorization: Bearer $TOKEN_ADMIN"
curl -s -i "http://localhost:3001/api/eventos-atp/$QA_ID" -H "Authorization: Bearer $TOKEN_ADMIN"
curl -s -i "http://localhost:3001/api/eventos-atp/$QA_ID/resumen" -H "Authorization: Bearer $TOKEN_ADMIN"
curl -s -i -X POST "http://localhost:3001/api/eventos-atp/$QA_ID/vinculos" -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"incidenteIds":["8eba9228-87ab-4c06-840a-b889dd0d5d5b"],"eventoPrevencionIds":[],"recuperacionIds":[],"eventoAsistenciaSocialIds":[]}'
curl -s -i -X POST http://localhost:3001/api/eventos-atp -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"codigo":"ATP-2026-QA63","nombre":"Reintento Codigo Eliminado","descripcion":"Validacion no reutilizacion codigo tras baja logica.","tipoAmenaza":"METEOROLOGICA","nivelAlerta":"VERDE","fechaInicio":"2026-12-01T10:00","fechaTermino":"2026-12-02T18:00","delegacionIds":[]}'
```

**Respuestas HTTP/JSON y SQL Obtenidas:**
```http
HTTP/1.1 200 OK
{"message":"Evento ATP dado de baja lógicamente exitosamente.","data":{"id":"01b226b5-ef08-42c1-a168-0ddf3dfed757","codigo":"ATP-2026-QA63","nombre":"Evento Prueba Baja Logica H63","activo":false,"eliminadoPorId":"00000000-0000-4000-8000-000000000001","eliminadoEn":"2026-12-16T22:01:33.192Z"}}

HTTP/1.1 404 Not Found (segundo DELETE)
{"message":"El Evento ATP '01b226b5-ef08-42c1-a168-0ddf3dfed757' no existe o ya fue dado de baja."}

HTTP/1.1 200 OK (GET /api/eventos-atp?busqueda=ATP-2026-QA63)
{"message":"Listado de Eventos ATP obtenido exitosamente.","data":[],"meta":{"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false},"total":0,"totalPages":0}

HTTP/1.1 404 Not Found (GET detalle / resumen)
{"message":"El Evento ATP '01b226b5-ef08-42c1-a168-0ddf3dfed757' no existe en el sistema."}

HTTP/1.1 404 Not Found (POST /vinculos)
{"message":"El Evento ATP '01b226b5-ef08-42c1-a168-0ddf3dfed757' no existe en el sistema."}

HTTP/1.1 409 Conflict (POST reutilizando código)
{"message":"Ya existe un Evento ATP registrado con el código 'ATP-2026-QA63'."}
```

#### 5.2.4 Verificación Re-Test `BUG-H63-API-01`: Baja Exitosa (`200 OK`) con Entidades Terminales y Preservación Histórica (`CA-5`)
```bash
curl -s -i -X DELETE "http://localhost:3001/api/eventos-atp/$HIST_ID" -H "Authorization: Bearer $TOKEN_ADMIN"
```

**Respuesta HTTP/JSON Obtenida:**
```http
HTTP/1.1 200 OK
{"message":"Evento ATP dado de baja lógicamente exitosamente.","data":{"id":"81b1d4f4-e16f-4559-83b8-912185372d81","codigo":"ATP-2026-HIST","nombre":"Evento Historico Resuelto H63","activo":false,"eliminadoPorId":"00000000-0000-4000-8000-000000000001","eliminadoEn":"2026-12-16T22:01:51.851Z"}}
```

**Preservación Verificada en PostgreSQL (`CA-5`) y Endpoints de Consulta (`200 OK`):**
```text
evento_asistencia_social | AS-2026-QA63D   | DESCARTADO   | 81b1d4f4-e16f-4559-83b8-912185372d81
evento_asistencia_social | AS-2026-QA63F   | FINALIZADO   | 81b1d4f4-e16f-4559-83b8-912185372d81
evento_atp               | ATP-2026-HIST   | activo=false | eliminado_en=true | 00000000-0000-4000-8000-000000000001
evento_prevencion        | PREV-2026-QA63C | COMPLETADA   | 81b1d4f4-e16f-4559-83b8-912185372d81
evento_prevencion        | PREV-2026-QA63X | CANCELADA    | 81b1d4f4-e16f-4559-83b8-912185372d81
incidente                | INC-2026-QA63L  | Resuelto     | 81b1d4f4-e16f-4559-83b8-912185372d81
incidente                | INC-2026-QA63N  | NO_ABORDABLE | 81b1d4f4-e16f-4559-83b8-912185372d81
incidente                | INC-2026-QA63R  | RESUELTO     | 81b1d4f4-e16f-4559-83b8-912185372d81
recuperacion             | REC-2026-QA63C  | COMPLETADA   | 81b1d4f4-e16f-4559-83b8-912185372d81
recuperacion             | REC-2026-QA63X  | CANCELADA    | 81b1d4f4-e16f-4559-83b8-912185372d81

GET /api/misiones?eventoAtpId=81b1d4f4-e16f-4559-83b8-912185372d81: 200
GET /api/incidentes/f6300000-0000-4000-8000-000000000001: 200
```

#### 5.2.5 Rechazo `409 Conflict` con Operaciones Activas en las 5 Categorías y Consistencia `activo = false` (`BUG-H63-API-04`)
```bash
curl -s -i -X DELETE "http://localhost:3001/api/eventos-atp/$ACT_ID" -H "Authorization: Bearer $TOKEN_ADMIN"
curl -s -i "http://localhost:3001/api/eventos-atp/$INAC_ID" -H "Authorization: Bearer $TOKEN_ADMIN"
curl -s -i -X DELETE "http://localhost:3001/api/eventos-atp/$INAC_ID" -H "Authorization: Bearer $TOKEN_ADMIN"
```

**Respuestas Obtenidas:**
```http
HTTP/1.1 409 Conflict
{"statusCode":409,"error":"Conflict","codigo":"EVENTO_ATP_CON_OPERACIONES_ACTIVAS","message":"No es posible dar de baja el Evento ATP 'ATP-2026-ACTV' porque mantiene operaciones activas vinculadas: 1 incidente vinculado (INC-2026-QA63A); 1 evento de prevención vinculado (PREV-2026-QA63A); 1 operación de recuperación vinculada (REC-2026-QA63A); 1 evento de asistencia social vinculado (AS-2026-QA63A); 1 misión vinculada (MIS-2026-QA63A). Resuelva o desvincule esas operaciones desde el detalle del Evento ATP antes de reintentar.","detalles":{"incidentes":[{"id":"f6300000-0000-4000-8000-000000000021","codigo":"INC-2026-QA63A","nombre":"Anegamiento","estado":"EN_ATENCION"}],"eventosPrevencion":[{"id":"f6300000-0000-4000-8000-000000000022","codigo":"PREV-2026-QA63A","nombre":"Prevencion planificada QA","estado":"PLANIFICADA"}],"recuperaciones":[{"id":"f6300000-0000-4000-8000-000000000023","codigo":"REC-2026-QA63A","nombre":"Recuperacion ejecucion QA","estado":"EN_EJECUCION"}],"eventosAsistenciaSocial":[{"id":"f6300000-0000-4000-8000-000000000024","codigo":"AS-2026-QA63A","nombre":"Vivienda anegada","estado":"EN_EVALUACION_FIBE"}],"misiones":[{"id":"f6300000-0000-4000-8000-000000000025","codigo":"MIS-2026-QA63A","nombre":"Mision en curso QA","estado":"EN_CURSO","tipoMision":"ATENCION_CUADRILLA"}],"totales":{"incidentes":1,"eventosPrevencion":1,"recuperaciones":1,"eventosAsistenciaSocial":1,"misiones":1,"total":5}}}

HTTP/1.1 404 Not Found (GET ATP-2026-INAC con activo=false)
{"message":"El Evento ATP 'a6854fe6-9ecc-4962-8ce4-49161209eb04' no existe en el sistema."}

HTTP/1.1 404 Not Found (DELETE ATP-2026-INAC con activo=false)
{"message":"El Evento ATP 'a6854fe6-9ecc-4962-8ce4-49161209eb04' no existe o ya fue dado de baja."}
```

#### 5.2.6 Concurrencia (`FOR UPDATE`), OpenAPI y WebSocket Multi-Sala (`BUG-H63-API-03`)
```bash
curl -s -o /tmp/h63_conc1.txt -w "R1:%{http_code}\n" -X DELETE "http://localhost:3001/api/eventos-atp/$CONC_ID" -H "Authorization: Bearer $TOKEN_ADMIN" &
curl -s -o /tmp/h63_conc2.txt -w "R2:%{http_code}\n" -X DELETE "http://localhost:3001/api/eventos-atp/$CONC_ID" -H "Authorization: Bearer $TOKEN_ADMIN" &
wait
```

**Resultado Concurrencia:**
```text
R1:200
R2:404
Body1: {"message":"Evento ATP dado de baja lógicamente exitosamente.","data":{"id":"9959f6e1-6755-4cbb-baac-f44f679e4be8","codigo":"ATP-2026-CONC","nombre":"Evento ATP Concurrencia","activo":false,"eliminadoPorId":"00000000-0000-4000-8000-000000000001","eliminadoEn":"2026-12-16T22:02:09.234Z"}}
Body2: {"message":"El Evento ATP '9959f6e1-6755-4cbb-baac-f44f679e4be8' no existe o ya fue dado de baja."}
```

**Resultado WebSocket en Vivo (`ws://localhost:3001/socket.io/?EIO=4&transport=websocket`):**
```text
DELETE status: 200 {"message":"Evento ATP dado de baja lógicamente exitosamente.","data":{"id":"9e6ae663-f3d5-4357-a619-5399e7918481","codigo":"ATP-2026-WS01","nombre":"Evento WebSocket H63","activo":false,"eliminadoPorId":"00000000-0000-4000-8000-000000000001","eliminadoEn":"2026-12-16T22:02:18.018Z"}}
Room [admin] (admin-room) received 2 event(s): evento_atp:creado, evento_atp:eliminado
Room [administrador] (administrador-room) received 2 event(s): evento_atp:creado, evento_atp:eliminado
Room [encargado] (encargado-room) received 2 event(s): evento_atp:creado, evento_atp:eliminado
Room [sala:encargados] (sala-encargados-room) received 2 event(s): evento_atp:creado, evento_atp:eliminado
Room [mapa] (mapa-room) received 2 event(s): evento_atp:creado, evento_atp:eliminado
Room [call-center] (call-center-room) received 0 event(s): []
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos y Defectos Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** Proveer acción de eliminación en el listado y detalle del evento ATP, restringida al rol Administrador. | `CP-H63-API-03`, `CP-H63-API-14` | 🟡 **PARCIAL (Alcance Backend Cumplido)** | El backend provee `DELETE /api/eventos-atp/{id}` restringido al rol Administrador (`eventos_atp:eliminar`) y contrato OpenAPI. El renderizado de acciones en listado y detalle corresponde al frontend `sgrai-web`. |
| **CA-2:** Mostrar modal de confirmación advirtiendo sobre el impacto de la acción y solicitando confirmación explícita. | — | ⚪ **FUERA DE ALCANCE BACKEND** | Comportamiento de interfaz de usuario perteneciente exclusivamente al repositorio `sgrai-web`. El backend provee el detalle `409` (`detalles`) para desplegar entidades activas en la UI. |
| **CA-3:** Si existen entidades vinculadas activas (incidentes no en `RESUELTO`/`NO_ABORDABLE`, recuperaciones en ejecución o misiones en curso), rechazar con `409 Conflict` y detalle de elementos activos. | `BUG-H63-API-01`, `CP-H63-API-07`, `CP-H63-API-08`, `CP-H63-API-16` | 🟢 **CUMPLIDO** | Rechaza con `409 Conflict` (`EVENTO_ATP_CON_OPERACIONES_ACTIVAS`) exclusivamente ante operaciones activas en cualquiera de las 5 entidades y permite la baja cuando solo hay operaciones resueltas o terminales. |
| **CA-4:** Si no existen operaciones activas, aplicar baja estrictamente lógica con `eliminado_en = CURRENT_TIMESTAMP`, `eliminado_por_id = usuario.id` y `activo = false` en `evento_atp`. | `BUG-H63-API-04`, `CP-H63-API-01`, `CP-H63-API-06`, `CP-H63-API-11`, `CP-H63-API-13` | 🟢 **CUMPLIDO** | Aplica atómicamente `activo = false`, `eliminado_en = CURRENT_TIMESTAMP` y `eliminado_por_id = usuario.id` bajo `FOR UPDATE`, manteniendo consistencia de `activo = true` en `GET` y `DELETE`. |
| **CA-5:** Preservar íntegras las relaciones históricas de incidentes o eventos resueltos con `evento_atp_id` para auditoría y reportería SENAPRED. | `BUG-H63-API-01`, `CP-H63-API-09`, `CP-H63-API-10`, `CP-H63-API-16` | 🟢 **CUMPLIDO** | Verificado en PostgreSQL 16 y en consultas históricas de incidentes/misiones: los vínculos `evento_atp_id` de entidades resueltas/terminales permanecen íntegros tras la baja lógica. |
| **CA-6:** Emitir el evento WebSocket `evento_atp:eliminado` a las salas `admin`, `encargado` y `mapa`. | `BUG-H63-API-03`, `CP-H63-API-12` | 🟢 **CUMPLIDO** | Emite `evento_atp:eliminado` en una sola difusión multi-sala a `admin`, `administrador`, `encargado`, `sala:encargados` y `mapa` sin broadcast global. |
| **CA-7:** El endpoint `DELETE /api/eventos-atp/{id}` debe requerir el permiso RBAC `eventos_atp:eliminar`. | `CP-H63-API-02`, `CP-H63-API-03`, `CP-H63-API-04`, `CP-H63-API-13` | 🟢 **CUMPLIDO** | Migración `101_evento_atp_baja_logica.ts` registra `eventos_atp:eliminar` y lo asigna a `ADMIN`; `eliminarEventoAtpService` exige rol Administrador o `eventos_atp:eliminar`. |
| **Integración CI / Contrato Documental (`origin/develop` y `docs/`)** | `BUG-H63-API-02`, `BUG-H63-API-05`, `BUG-H63-API-06` | 🔴 **PENDIENTE (2 BLOQUEANTES MENORES)** | Código, migración `101` y pruebas están en verde; resta resolver el conflicto en `docs/database/README.md` frente al PR #73 de `origin/develop` y alinear la Regla 15 en `docs/api/eventos-atp.md`. |

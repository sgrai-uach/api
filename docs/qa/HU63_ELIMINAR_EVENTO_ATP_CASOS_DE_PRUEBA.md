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
> **Commits Evaluados — Ciclos de Re-Test y Cierre (Conventional Commits):**  
> * `chore(api): integrar origin/develop en la rama HU-63 y resolver conflictos`  
> * `fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)`  
> * `fix(api): renumerar la migracion H63 a 101 para evitar colision de correlativo`  
> * `chore(api): integrar origin/develop y resolver conflicto de documentacion (H63)`  
> * `docs(api): alinear Regla 15 de baja logica de Eventos ATP con operaciones activas (H63)`  
> * `Merge branch 'develop' into feature/h63-eliminar-evento-atp`  
>  
> **Entorno de Pruebas:** Local (Docker PostgreSQL 16 + PostGIS + Redis 7 / Node.js / Servidor API en `http://localhost:3001`)  
> **Fecha de Auditoría Inicial:** 14/12/2026 02:08  
> **Fecha de Primer Re-Test:** 16/12/2026 19:02  
> **Fecha de Re-Test Final y Cierre:** 17/12/2026 21:27  
> **Estado de Dictamen Final:** 🟢 **APROBADO Y CERTIFICADO PARA INTEGRACIÓN (100.0% PASS — 6/6 DEFECTOS CORREGIDOS, 0 ABIERTOS)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica y Cierre de Re-Test

Tras la segunda ronda de correcciones e integración continua sobre la rama `feature/h63-eliminar-evento-atp`, se ejecutó la **certificación final de Re-Test** el `17/12/2026 21:27`, validando la resolución completa de los hallazgos residuales `BUG-H63-API-05` y `BUG-H63-API-06`, además de una regresión completa tras la fusión de `origin/develop` (PR #84 de HU-45 y PR #73 de HU-72).

### Resumen de Subsanación Integral (`BUG-H63-API-01` a `BUG-H63-API-06`)
1. **`BUG-H63-API-01` (`CORREGIDO` — Crítica):** `obtenerDependenciasActivasEventoAtp()` restringe el bloqueo `409 Conflict` exclusivamente a operaciones activas. Incidentes `RESUELTO`/`NO_ABORDABLE`/legacy `"Resuelto"`, prevenciones/recuperaciones `COMPLETADA`/`CANCELADA`, asistencias `FINALIZADO`/`DESCARTADO` y misiones cerradas permiten `DELETE` (`200 OK`) y conservan íntegro `evento_atp_id` (CA-3 y CA-5).
2. **`BUG-H63-API-02` (`CORREGIDO` — Alta):** Rama sincronizada sin conflictos con `origin/develop`, migración duplicada `076_evento_atp_lectura.ts` removida en favor de `089_evento_atp_lectura.ts` (permisos/filtros H62 para `Supervisor` vigentes) y migración de baja lógica renumerada a `103_evento_atp_baja_logica.ts`.
3. **`BUG-H63-API-03` (`CORREGIDO` — Media):** `emitirEventoAtpEliminado()` difunde `evento_atp:eliminado` en una sola emisión multi-sala hacia `admin`, `administrador`, `encargado`, `sala:encargados` y `mapa`, sin broadcast global.
4. **`BUG-H63-API-04` (`CORREGIDO` — Media):** `eliminarEventoAtpLogicoRepo()` aplica `.where("activo", "=", true)` en `SELECT ... FOR UPDATE` y `UPDATE` (`404` consistente entre `GET` y `DELETE`), `src/app/openapi.json/__tests__/route.test.ts` cubre `DELETE /api/eventos-atp/{id}` y la tabla/ejemplo `409` en `docs/api/eventos-atp.md` quedó depurada.
5. **`BUG-H63-API-05` (`CORREGIDO` — Alta):** Se integró `origin/develop` vigente (PR #73 con `100_cierre_caso_social.ts` y PR #84 con `094`/`095`) resolviendo el conflicto de `docs/database/README.md`. `git merge-tree --write-tree origin/develop HEAD` finaliza con código `0` y cero conflictos.
6. **`BUG-H63-API-06` (`CORREGIDO` — Media):** La Regla 15 en `docs/api/eventos-atp.md` (Sección 1, líneas 65–77) quedó alineada con la Sección 17 y con el comportamiento real del endpoint (bloqueo exclusivo por operaciones activas, preservación de `evento_atp_id` y salas `admin`, `administrador`, `encargado`, `sala:encargados` y `mapa`).

| Métrica de Calidad | Auditoría Inicial (14/12) | Re-Test R1 (16/12) | Re-Test Final (17/12) | Observaciones Técnicas |
|---|:---:|:---:|:---:|---|
| **Total de Casos en Matriz** | **19** | **22** | **22** | 6 Defectos Formalizados (`BUG-H63-API-01..06`) + 16 Casos Funcionales, RBAC, Concurrencia y BD |
| **Casos Aprobados / Corregidos** | **15** | **20** | **22** | `BUG-H63-API-01..06` corregidos + `CP-H63-API-01..16` aprobados |
| **Defectos Abiertos (`ABIERTO`)** | **4** | **2** | **0** | Sin defectos abiertos ni bloqueantes pendientes |
| **Casos Bloqueados (`BLOQUEADO`)** | **0** | **0** | **0** | PostgreSQL 16 + PostGIS, Redis 7 y servidor HTTP/Socket.io operativos |
| **Tasa de Aprobación (% Pass)** | **78.9%** | **90.9%** | **100.0%** | `22` aprobados/corregidos / `22` registros evaluados |
| **Suite Focalizada H63 (Vitest)** | **7 archivos / 59 tests** | **8 archivos / 62 tests** | 🟢 **8 archivos / 62 tests** | Ejecutado en `1.28s` tras el merge con `develop` |
| **Filtro Vitest `-t "(H63)"`** | **5 archivos / 21 tests** | **6 archivos / 24 tests** | 🟢 **6 archivos / 24 tests** | `24` ejecutados y aprobados (`1850` omitidos sobre `1874` totales) en `11.49s` |
| **Suite Completa de la API (Vitest)** | **130 archivos / 1319 tests** | **193 archivos / 1752 tests** | 🟢 **208 archivos / 1874 tests** | `100%` de archivos y pruebas aprobados en `12.12s` sin regresiones |
| **TypeCheck (`npm run typecheck`) y ESLint** | **0 errores** | **0 errores** | 🟢 **0 errores** | `next typegen && tsc --noEmit` y `npm run lint` con salida `0` |
| **Compilación de Producción (`npm run build`)** | **Exitosa (30 rutas)** | **Exitosa (34 páginas)** | 🟢 **Exitosa (37 páginas)** | Next.js 16.3.4 (Turbopack) compila y finaliza TypeScript sin errores |
| **Fusión Simulada contra `origin/develop`** | 🔴 **Conflicto (6 archivos)** | 🔴 **Conflicto (1 archivo)** | 🟢 **Limpia (`exit 0`)** | `0` conflictos con `git merge-tree --write-tree origin/develop HEAD` |

---

## 2. Registro Técnico de Defectos Detectados (Todos Cerrados)

### `BUG-H63-API-01`: Bloqueo `409 Conflict` Ante Incidentes Resueltos (`RESUELTO`/`NO_ABORDABLE`) o Entidades Terminales, Violando CA-3 y CA-5
* **Severidad:** **CRÍTICA** (Regla de Negocio CA-3 y Preservación Histórica SENAPRED CA-5).
* **Estado:** 🟢 **`CORREGIDO`** *(Detectado: `14/12/2026 02:08` | Verificado R1: `16/12/2026 19:02` | Confirmado Cierre: `17/12/2026 21:27`)*
* **Verificación:** `obtenerDependenciasActivasEventoAtp()` en `src/modules/eventos-atp/evento-atp.repository.ts` filtra únicamente operaciones activas. En PostgreSQL 16 en vivo sobre `ATP-2026-HIST` (con incidentes `RESUELTO`, `NO_ABORDABLE` y `"Resuelto"`, prevenciones/recuperaciones `COMPLETADA`/`CANCELADA`, asistencias `FINALIZADO`/`DESCARTADO` y misión `COMPLETADA`), `DELETE /api/eventos-atp/{id}` retornó `HTTP 200 OK`, preservando los `evento_atp_id` históricos (`3` incidentes, `2` prevenciones, `2` recuperaciones, `2` asistencias) y manteniendo respuestas `200 OK` en `GET /api/misiones?eventoAtpId=...` y `GET /api/dashboard/estadisticas?eventoAtpId=...`.

---

### `BUG-H63-API-02`: Desincronización Inicial con `origin/develop`: 6 Conflictos de Fusión, Colisión de Migración `076`/`089` y Secuencia `077` Desfasada frente a `099`
* **Severidad:** **ALTA** (Bloqueante de Integración Git / Secuencia de Migraciones Kysely).
* **Estado:** 🟢 **`CORREGIDO`** *(Detectado: `14/12/2026 02:08` | Verificado R1: `16/12/2026 19:02` | Confirmado Cierre: `17/12/2026 21:27`)*
* **Verificación:** Eliminada la migración duplicada `076`, preservada `089_evento_atp_lectura.ts` con permisos para `ADMIN`, `ENCARGADO` y `SUPERVISOR` (`200 OK` en listado y resumen H62), y migración H63 consolidada en `103_evento_atp_baja_logica.ts`.

---

### `BUG-H63-API-03`: Emisión WebSocket `evento_atp:eliminado` Omite Salas Alias Institucionales (`administrador` y `sala:encargados`)
* **Severidad:** **MEDIA** (Tiempo Real / Consistencia entre Clientes WebSocket).
* **Estado:** 🟢 **`CORREGIDO`** *(Detectado: `14/12/2026 02:08` | Verificado R1: `16/12/2026 19:02` | Confirmado Cierre: `17/12/2026 21:27`)*
* **Verificación:** `emitirEventoAtpEliminado()` en `src/lib/socket/index.ts` emite a `["admin", "administrador", "encargado", "sala:encargados", "mapa"]` sin broadcast global. En prueba en vivo sobre `ws://localhost:3001/socket.io/`, los 5 clientes suscritos recibieron `evento_atp:eliminado` y `call-center` recibió `0`.

---

### `BUG-H63-API-04`: Omisión de `activo = true` en `eliminarEventoAtpLogicoRepo`, Falta de Cobertura OpenAPI en Tests y Errores Menores de Tabla/Estado en `docs/api/eventos-atp.md`
* **Severidad:** **MEDIA** (Consistencia de Baja Lógica, Cobertura Contractual y Documentación).
* **Estado:** 🟢 **`CORREGIDO`** *(Detectado: `14/12/2026 02:08` | Verificado R1: `16/12/2026 19:02` | Confirmado Cierre: `17/12/2026 21:27`)*
* **Verificación:** `eliminarEventoAtpLogicoRepo()` exige `activo = true` en `SELECT ... FOR UPDATE` y `UPDATE` (`404` consistente en `GET` y `DELETE` cuando `activo = false` y `eliminado_en IS NULL`), `src/app/openapi.json/__tests__/route.test.ts` cubre `DELETE /api/eventos-atp/{id}` y la tabla de endpoints/ejemplo `409` en `docs/api/eventos-atp.md` quedó corregida.

---

### `BUG-H63-API-05`: Nuevo Conflicto de Fusión en `docs/database/README.md` contra `origin/develop` tras Integración de `100_cierre_caso_social.ts`
* **Severidad:** **ALTA** (Bloqueante de Merge en Pull Request).
* **Estado:** 🟢 **`CORREGIDO`** *(Detectado: `16/12/2026 19:02` | Verificado en Cierre: `17/12/2026 21:27`)*
* **Verificación:** Se integró `origin/develop` resolviendo `docs/database/README.md` (Sección 7.1, líneas 835–844, conservando `089`, `094`, `095`, `097`–`099`, `100_cierre_caso_social.ts` y `103_evento_atp_baja_logica.ts`) y fusionando limpiamente PR #84. `git merge-tree --write-tree origin/develop HEAD` finaliza con código `0` sin conflictos.

---

### `BUG-H63-API-06`: Contradicción Documental Residual en `docs/api/eventos-atp.md` (Sección 1, Regla 15)
* **Severidad:** **MEDIA** (Inconsistencia en Documentación Técnica Oficial de la API).
* **Estado:** 🟢 **`CORREGIDO`** *(Detectado: `16/12/2026 19:02` | Verificado en Cierre: `17/12/2026 21:27`)*
* **Verificación:** En `docs/api/eventos-atp.md` (Sección 1, Regla 15, líneas 65–77), se reemplazó la redacción previa por los criterios vigentes de operaciones activas (incidentes distintos de `RESUELTO` y `NO_ABORDABLE`, prevención/recuperación `PLANIFICADA`/`EN_EJECUCION`, asistencia social `PENDIENTE`/`ASIGNADO`/`EN_EVALUACION_FIBE` y misiones `PLANIFICADA`/`DESPACHADA`/`EN_CURSO`), explicitando la preservación histórica de `evento_atp_id` y la emisión a `admin`, `administrador`, `encargado`, `sala:encargados` y `mapa`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H63-API-01` | Bloqueo 409 erróneo al intentar dar de baja Evento ATP con incidentes RESUELTO/NO_ABORDABLE u operativos COMPLETADA/FINALIZADO | Regla de Negocio CA-3/CA-5 | Repository / API Live | Crítica | Evento ATP ATP-2026-HIST con incidentes RESUELTO/NO_ABORDABLE/Resuelto, prevenciones/recuperaciones COMPLETADA/CANCELADA, asistencias FINALIZADO/DESCARTADO y mision COMPLETADA | DELETE /api/eventos-atp/677ef0ed-0171-40f7-b46a-ec0622da4c5a con Bearer JWT de admin@valdivia.cl | HTTP 200 OK aplicando baja lógica en evento_atp y preservando evento_atp_id intacto en entidades históricas | HTTP 200 OK con activo=false, 9 entidades históricas conservando evento_atp_id y consultas históricas (misiones y dashboard H45) en 200 OK | CORREGIDO | 14/12/2026 02:08 | 17/12/2026 21:27 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `BUG-H63-API-02` | Desincronización con origin/develop: 6 conflictos de fusión, migración 076 vs 089 y secuencia 077 desfasada frente a 099 | Integración Git / BD | Branch / Migraciones | Alta | Rama feature/h63-eliminar-evento-atp sincronizada con develop y migración 103_evento_atp_baja_logica.ts | Integración de develop, verificación de 089_evento_atp_lectura para Supervisor y npm run db:migrate en BD aislada | Eliminación de 076 duplicado, conservación de RBAC/filtros H62 y migración H63 sobre correlativo posterior a 099/100 | 0 conflictos de código/migraciones; 089_evento_atp_lectura y filtros H62 preservados (SUP 200 OK); migraciones 100 y 103 ejecutadas limpio | CORREGIDO | 14/12/2026 02:08 | 17/12/2026 21:27 | chore(api): integrar origin/develop en la rama HU-63 y resolver conflictos / fix(api): renumerar la migracion H63 a 101 para evitar colision de correlativo |
| `BUG-H63-API-03` | Emisión WebSocket evento_atp:eliminado omite salas alias institucionales administrador y sala:encargados | Tiempo Real / Socket.io | WebSocket Live / Unitaria | Media | Clientes WS conectados en admin, administrador, encargado, sala:encargados, mapa y call-center | DELETE /api/eventos-atp/74667e9e-3478-4eba-a331-77e1dddba990 tras suscripción a las 6 salas | Salas admin, administrador, encargado, sala:encargados y mapa reciben evento_atp:eliminado sin broadcast global | Las 5 salas autorizadas reciben evento_atp:eliminado con payload completo; call-center recibe 0 eventos | CORREGIDO | 14/12/2026 02:08 | 17/12/2026 21:27 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `BUG-H63-API-04` | Omisión de filtro activo=true en eliminarEventoAtpLogicoRepo, ausencia de test OpenAPI DELETE y errores en tabla/ejemplo de docs | Integridad / Contrato / Docs | Repository / Test / Docs | Media | Evento ATP-2026-INAC con activo=false y eliminado_en=NULL; revisión de openapi.json/route.test.ts y docs/api/eventos-atp.md | GET y DELETE /api/eventos-atp/62dfb894-f0a4-46ee-af79-d7d8c8c8da58; ejecución de openapi.json/__tests__/route.test.ts | Predicado activo=true consistente (404 en GET y DELETE), cobertura DELETE en route.test.ts y tabla/ejemplo 409 corregidos | GET y DELETE responden 404 consistentemente; route.test.ts cubre DELETE y esquemas H63; tabla sin duplicados y ejemplo usa PENDIENTE | CORREGIDO | 14/12/2026 02:08 | 17/12/2026 21:27 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `BUG-H63-API-05` | Nuevo conflicto de fusión en docs/database/README.md contra origin/develop tras merge de 100_cierre_caso_social.ts | Integración Git | Branch / Docs | Alta | Rama feature/h63-eliminar-evento-atp fusionada con origin/develop vigente (PR #73 y PR #84) | git merge-tree --write-tree origin/develop HEAD e inspección de docs/database/README.md | Fusión limpia con exit 0 conservando documentación de migraciones 094, 095, 100, 101, 102 y 103 | git merge-tree finaliza con exit 0 (0 conflictos); docs/database/README.md alinea correlativos 100 a 103 sin omisiones | CORREGIDO | 16/12/2026 19:02 | 17/12/2026 21:27 | chore(api): integrar origin/develop y resolver conflicto de documentacion (H63) |
| `BUG-H63-API-06` | Contradicción documental residual en docs/api/eventos-atp.md (Sección 1 Regla 15) sobre bloqueo de cerrados y salas WS | Documentación / Contrato | Docs | Media | Revisión de docs/api/eventos-atp.md frente al código fuente y OpenAPI vigentes | Comparación entre líneas 65-77 (Regla 15) y Sección 17 de docs/api/eventos-atp.md más grep de términos obsoletos | Regla 15 alineada a operaciones activas, preservación histórica y 5 salas WS (admin, administrador, encargado, sala:encargados, mapa) | Regla 15 refleja exactamente operaciones activas, preservación de evento_atp_id y las 5 salas; 0 términos obsoletos | CORREGIDO | 16/12/2026 19:02 | 17/12/2026 21:27 | docs(api): alinear Regla 15 de baja logica de Eventos ATP con operaciones activas (H63) |
| `CP-H63-API-01` | Baja lógica exitosa (200 OK) de Evento ATP sin entidades vinculadas verificando persistencia en PostgreSQL | Funcional / CA-4 | API Live / PostgreSQL | Crítica | Evento ATP ATP-2026-QA63 activo sin entidades vinculadas y JWT de Administrador | DELETE /api/eventos-atp/c7997933-fa73-4d6a-bd32-8cb69ea772f0 con Bearer JWT de admin@valdivia.cl | HTTP 200 OK con activo=false, eliminadoPorId y eliminadoEn; fila preservada en tabla evento_atp | HTTP 200 OK; PostgreSQL confirma activo=f, eliminado_en no nulo y eliminado_por_id=00000000-0000-4000-8000-000000000001 | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-02` | Rechazo HTTP 401 Unauthorized sin cabecera Authorization o con token JWT inválido | Seguridad / Auth | API Live / AuthGuard | Crítica | Endpoint DELETE /api/eventos-atp/{id} desplegado | Petición sin Authorization y con Authorization: Bearer token.invalido.123 | HTTP 401 Unauthorized impidiendo acceso no autenticado | HTTP 401 Unauthorized en ambos escenarios con mensaje de autenticación requerido/inválido | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-03` | Rechazo HTTP 403 Forbidden para usuarios sin rol Administrador ni permiso eventos_atp:eliminar | Seguridad / RBAC CA-1/CA-7 | API Live / Service | Crítica | Usuarios encargado@valdivia.cl, supervisor@valdivia.cl y callcenter@valdivia.cl sin permiso eventos_atp:eliminar | DELETE /api/eventos-atp/9ee56b03-c2ad-4fdf-9fc1-012c84d6c531 con Bearer JWT de Encargado, Supervisor y Call Center | HTTP 403 Forbidden indicando requerimiento de perfil Administrador o permiso eventos_atp:eliminar | HTTP 403 Forbidden con mensaje institucional exacto para los tres perfiles | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-04` | Autorización exitosa (200 OK) para usuario no Administrador con permiso delegado eventos_atp:eliminar | Seguridad / RBAC CA-7 | API Live / PostgreSQL | Alta | Permiso eventos_atp:eliminar asignado temporalmente al rol ENCARGADO en tabla rol_permiso | DELETE /api/eventos-atp/91bfa6b9-44da-4bb9-bd05-716fdab09f6b con Bearer JWT de encargado@valdivia.cl | HTTP 200 OK registrando eliminadoPorId del usuario delegado | HTTP 200 OK con eliminadoPorId=00000000-0000-4000-8000-000000000003 | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | feat(db): agregar baja logica y permiso de eventos ATP (H63) |
| `CP-H63-API-05` | Rechazo HTTP 400 Bad Request cuando el parámetro de ruta id no cumple formato UUID | Validación / Contrato | Route Handler / API Live | Media | Usuario Administrador autenticado | DELETE /api/eventos-atp/no-es-uuid con Bearer JWT de admin@valdivia.cl | HTTP 400 Bad Request indicando identificador UUID inválido | HTTP 400 Bad Request: "El identificador del Evento ATP proporcionado no es un UUID válido." | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-06` | Rechazo HTTP 404 Not Found ante UUID inexistente o Evento ATP previamente dado de baja | Manejo de Errores / Idempotencia | API Live / Repository | Alta | UUID inexistente (99999999-...) y evento ATP-2026-QA63 ya eliminado lógicamente | DELETE sobre UUID inexistente y segundo DELETE sobre c7997933-fa73-4d6a-bd32-8cb69ea772f0 | HTTP 404 Not Found indicando que el Evento ATP no existe o ya fue dado de baja | HTTP 404 Not Found en ambos casos con mensaje institucional consistente | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-07` | Rechazo HTTP 409 Conflict con detalle estructurado ante incidente EN_ATENCION y misión EN_CURSO vinculados | Regla de Negocio CA-3 | API Live / PostgreSQL | Crítica | Evento ATP ATP-2026-ACTV con operaciones activas vinculadas (incidente EN_ATENCION y misión EN_CURSO) | DELETE /api/eventos-atp/{id} de ATP-2026-ACTV con Bearer JWT de Administrador | HTTP 409 Conflict con codigo EVENTO_ATP_CON_OPERACIONES_ACTIVAS y detalles poblados | HTTP 409 Conflict retornando detalles completos, totales.total=5 y evento_atp intacto | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `CP-H63-API-08` | Rechazo HTTP 409 Conflict ante prevención PLANIFICADA, recuperación EN_EJECUCION y asistencia EN_EVALUACION_FIBE | Regla de Negocio CA-3 | Repository / Vitest | Crítica | Suites evento-atp.eliminacion.repository.test.ts y evento-atp.eliminacion.dependencias.repository.test.ts | Validación de predicados SQL compilados y simulación Kysely en memoria | Lanza ConflictError solo con estados activos y ejecuta UPDATE cuando entidades están cerradas | 10/10 pruebas de repositorio y 1/1 suite SQL compilado aprobadas; 0 mutaciones en 409 | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `CP-H63-API-09` | Exclusión de Evento ATP dado de baja en listado, detalle, resumen, vinculación y creación de asistencia social | Integridad / Regresión | API Live / Cross-Module | Alta | Evento ATP-2026-QA63 (c7997933-fa73-4d6a-bd32-8cb69ea772f0) dado de baja lógicamente | GET /api/eventos-atp?busqueda=ATP-2026-QA63, GET /{id}, GET /{id}/resumen, POST /{id}/vinculos y POST /asistencia-social | Listado retorna data: [] y total: 0; detalle, resumen, vínculos y asistencia social retornan 404 | Comportamiento verificado en vivo en los 5 endpoints sin exponer ni vincular el evento eliminado | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-10` | Preservación de unicidad de código (409 Conflict) impidiendo reutilizar código de Evento ATP eliminado | Integridad de Datos | API Live / PostgreSQL | Alta | Evento ATP-2026-QA63 eliminado lógicamente en BD | POST /api/eventos-atp con {"codigo":"ATP-2026-QA63", ...} | HTTP 409 Conflict evitando colisión o reutilización de código histórico | HTTP 409 Conflict: "Ya existe un Evento ATP registrado con el código 'ATP-2026-QA63'." | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-11` | Serialización concurrente FOR UPDATE ante dos DELETE simultáneos sobre el mismo Evento ATP | Concurrencia / ACID | API Live / PostgreSQL | Crítica | Evento ATP limpio ATP-2026-CONC y dos peticiones paralelas | Ejecución concurrente en paralelo de DELETE /api/eventos-atp/1ee775c7-4c57-4fbe-ac77-ae26f5e8c902 | Una petición retorna 200 OK y la segunda 404 Not Found sin errores 500 | R1: HTTP 200 OK; R2: HTTP 404 Not Found ("no existe o ya fue dado de baja") | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | feat(api): implementar baja logica de eventos ATP (H63) |
| `CP-H63-API-12` | Emisión WebSocket evento_atp:eliminado hacia admin, administrador, encargado, sala:encargados y mapa sin broadcast global | Tiempo Real CA-6 | WebSocket Live / Unitaria | Alta | Servidor Socket.io activo con clientes en las 5 salas autorizadas y call-center | DELETE /api/eventos-atp/74667e9e-3478-4eba-a331-77e1dddba990 y suite src/lib/socket/__tests__/evento-atp.test.ts | Emisión multi-sala a las 5 salas con payload completo; call-center recibe 0 eventos | Las 5 salas reciben payload completo; call-center recibe 0 eventos; 3/3 tests Socket en verde | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `CP-H63-API-13` | Reversibilidad DDL (up y down) de migración 103_evento_atp_baja_logica.ts e idempotencia del permiso en PostgreSQL 16 | Integridad BD | Migración / PostgreSQL | Crítica | PostgreSQL 16 activo con esquema SGRAI | Ejecución de up(db), down(db) y up(db) de 103_evento_atp_baja_logica.ts más consulta SQL de esquema | Agrega activo, eliminado_en, eliminado_por_id, idx_evento_atp_eliminado_en y permiso eventos_atp:eliminar para ADMIN; down revierte limpio | up/down/up exitosos en PostgreSQL 16 real; 2/2 tests unitarios de migración aprobados | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | fix(api): renumerar la migracion H63 a 101 para evitar colision de correlativo |
| `CP-H63-API-14` | Publicación de ruta DELETE /api/eventos-atp/{id} y esquemas H63 en GET /openapi.json en vivo y test contractual | Contrato OpenAPI | OpenAPI 3.0 / API Live | Alta | Servidor API activo exponiendo /openapi.json | GET http://localhost:3001/openapi.json y src/app/openapi.json/__tests__/route.test.ts | Operación delete, BearerAuth, EliminarEventoAtpResponse, EventoAtpConflictoEliminacion y códigos 200/400/401/403/404/409/500 expuestos | Ruta, esquemas y aserciones de route.test.ts válidos tanto en suite Vitest como en vivo | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |
| `CP-H63-API-15` | Ejecución completa de suite Vitest, filtro H63, typecheck, ESLint y compilación Next.js | Regresión / Build | Suite Completa / CI | Alta | Entorno Node.js, Vitest, ESLint y Next.js 16.3.4 configurados | npm run typecheck && npm run lint && npm test && npm test -- -t "(H63)" && npm run build | 0 errores de tipos/ESLint, build exitoso y 100% de pruebas unitarias pasando | 0 errores typecheck/lint; build exitoso (37 páginas); 208 archivos / 1874 tests pass; filtro (H63) 24/24 pass | APROBADO | 14/12/2026 02:08 | 17/12/2026 21:27 | Merge branch 'develop' into feature/h63-eliminar-evento-atp |
| `CP-H63-API-16` | Bloqueo 409 en vivo ante las 5 categorías de operaciones activas y compatibilidad H62/H45 tras baja lógica | Regla de Negocio CA-3 / Regresión | API Live / PostgreSQL | Crítica | ATP-2026-ACTV con 5 operaciones activas; Supervisor consultando H62 y dashboard H45 | DELETE sobre ATP-2026-ACTV; GET /api/eventos-atp con fechaDesde/fechaHasta como Supervisor; GET /api/dashboard/estadisticas?eventoAtpId=677ef0ed-0171-40f7-b46a-ec0622da4c5a | 409 con totales.total=5 en ATP activo; Supervisor obtiene 200 OK en listado/resumen H62 y dashboard estadístico H45 | 409 con totales.total=5 (1 de cada categoría); Supervisor GET 200 OK en listado, resumen y dashboard H45 | APROBADO | 16/12/2026 19:02 | 17/12/2026 21:27 | fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63) |

---

## 4. Bloque TSV para Hojas de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H63-API-01	Bloqueo 409 erróneo al intentar dar de baja Evento ATP con incidentes RESUELTO/NO_ABORDABLE u operativos COMPLETADA/FINALIZADO	Regla de Negocio CA-3/CA-5	Repository / API Live	Crítica	Evento ATP ATP-2026-HIST con incidentes RESUELTO/NO_ABORDABLE/Resuelto, prevenciones/recuperaciones COMPLETADA/CANCELADA, asistencias FINALIZADO/DESCARTADO y mision COMPLETADA	DELETE /api/eventos-atp/677ef0ed-0171-40f7-b46a-ec0622da4c5a con Bearer JWT de admin@valdivia.cl	HTTP 200 OK aplicando baja lógica en evento_atp y preservando evento_atp_id intacto en entidades históricas	HTTP 200 OK con activo=false, 9 entidades históricas conservando evento_atp_id y consultas históricas (misiones y dashboard H45) en 200 OK	CORREGIDO	14/12/2026 02:08	17/12/2026 21:27	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
BUG-H63-API-02	Desincronización con origin/develop: 6 conflictos de fusión, migración 076 vs 089 y secuencia 077 desfasada frente a 099	Integración Git / BD	Branch / Migraciones	Alta	Rama feature/h63-eliminar-evento-atp sincronizada con develop y migración 103_evento_atp_baja_logica.ts	Integración de develop, verificación de 089_evento_atp_lectura para Supervisor y npm run db:migrate en BD aislada	Eliminación de 076 duplicado, conservación de RBAC/filtros H62 y migración H63 sobre correlativo posterior a 099/100	0 conflictos de código/migraciones; 089_evento_atp_lectura y filtros H62 preservados (SUP 200 OK); migraciones 100 y 103 ejecutadas limpio	CORREGIDO	14/12/2026 02:08	17/12/2026 21:27	chore(api): integrar origin/develop en la rama HU-63 y resolver conflictos / fix(api): renumerar la migracion H63 a 101 para evitar colision de correlativo
BUG-H63-API-03	Emisión WebSocket evento_atp:eliminado omite salas alias institucionales administrador y sala:encargados	Tiempo Real / Socket.io	WebSocket Live / Unitaria	Media	Clientes WS conectados en admin, administrador, encargado, sala:encargados, mapa y call-center	DELETE /api/eventos-atp/74667e9e-3478-4eba-a331-77e1dddba990 tras suscripción a las 6 salas	Salas admin, administrador, encargado, sala:encargados y mapa reciben evento_atp:eliminado sin broadcast global	Las 5 salas autorizadas reciben evento_atp:eliminado con payload completo; call-center recibe 0 eventos	CORREGIDO	14/12/2026 02:08	17/12/2026 21:27	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
BUG-H63-API-04	Omisión de filtro activo=true en eliminarEventoAtpLogicoRepo, ausencia de test OpenAPI DELETE y errores en tabla/ejemplo de docs	Integridad / Contrato / Docs	Repository / Test / Docs	Media	Evento ATP-2026-INAC con activo=false y eliminado_en=NULL; revisión de openapi.json/route.test.ts y docs/api/eventos-atp.md	GET y DELETE /api/eventos-atp/62dfb894-f0a4-46ee-af79-d7d8c8c8da58; ejecución de openapi.json/__tests__/route.test.ts	Predicado activo=true consistente (404 en GET y DELETE), cobertura DELETE en route.test.ts y tabla/ejemplo 409 corregidos	GET y DELETE responden 404 consistentemente; route.test.ts cubre DELETE y esquemas H63; tabla sin duplicados y ejemplo usa PENDIENTE	CORREGIDO	14/12/2026 02:08	17/12/2026 21:27	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
BUG-H63-API-05	Nuevo conflicto de fusión en docs/database/README.md contra origin/develop tras merge de 100_cierre_caso_social.ts	Integración Git	Branch / Docs	Alta	Rama feature/h63-eliminar-evento-atp fusionada con origin/develop vigente (PR #73 y PR #84)	git merge-tree --write-tree origin/develop HEAD e inspección de docs/database/README.md	Fusión limpia con exit 0 conservando documentación de migraciones 094, 095, 100, 101, 102 y 103	git merge-tree finaliza con exit 0 (0 conflictos); docs/database/README.md alinea correlativos 100 a 103 sin omisiones	CORREGIDO	16/12/2026 19:02	17/12/2026 21:27	chore(api): integrar origin/develop y resolver conflicto de documentacion (H63)
BUG-H63-API-06	Contradicción documental residual en docs/api/eventos-atp.md (Sección 1 Regla 15) sobre bloqueo de cerrados y salas WS	Documentación / Contrato	Docs	Media	Revisión de docs/api/eventos-atp.md frente al código fuente y OpenAPI vigentes	Comparación entre líneas 65-77 (Regla 15) y Sección 17 de docs/api/eventos-atp.md más grep de términos obsoletos	Regla 15 alineada a operaciones activas, preservación histórica y 5 salas WS (admin, administrador, encargado, sala:encargados, mapa)	Regla 15 refleja exactamente operaciones activas, preservación de evento_atp_id y las 5 salas; 0 términos obsoletos	CORREGIDO	16/12/2026 19:02	17/12/2026 21:27	docs(api): alinear Regla 15 de baja logica de Eventos ATP con operaciones activas (H63)
CP-H63-API-01	Baja lógica exitosa (200 OK) de Evento ATP sin entidades vinculadas verificando persistencia en PostgreSQL	Funcional / CA-4	API Live / PostgreSQL	Crítica	Evento ATP ATP-2026-QA63 activo sin entidades vinculadas y JWT de Administrador	DELETE /api/eventos-atp/c7997933-fa73-4d6a-bd32-8cb69ea772f0 con Bearer JWT de admin@valdivia.cl	HTTP 200 OK con activo=false, eliminadoPorId y eliminadoEn; fila preservada en tabla evento_atp	HTTP 200 OK; PostgreSQL confirma activo=f, eliminado_en no nulo y eliminado_por_id=00000000-0000-4000-8000-000000000001	APROBADO	14/12/2026 02:08	17/12/2026 21:27	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-02	Rechazo HTTP 401 Unauthorized sin cabecera Authorization o con token JWT inválido	Seguridad / Auth	API Live / AuthGuard	Crítica	Endpoint DELETE /api/eventos-atp/{id} desplegado	Petición sin Authorization y con Authorization: Bearer token.invalido.123	HTTP 401 Unauthorized impidiendo acceso no autenticado	HTTP 401 Unauthorized en ambos escenarios con mensaje de autenticación requerido/inválido	APROBADO	14/12/2026 02:08	17/12/2026 21:27	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-03	Rechazo HTTP 403 Forbidden para usuarios sin rol Administrador ni permiso eventos_atp:eliminar	Seguridad / RBAC CA-1/CA-7	API Live / Service	Crítica	Usuarios encargado@valdivia.cl, supervisor@valdivia.cl y callcenter@valdivia.cl sin permiso eventos_atp:eliminar	DELETE /api/eventos-atp/9ee56b03-c2ad-4fdf-9fc1-012c84d6c531 con Bearer JWT de Encargado, Supervisor y Call Center	HTTP 403 Forbidden indicando requerimiento de perfil Administrador o permiso eventos_atp:eliminar	HTTP 403 Forbidden con mensaje institucional exacto para los tres perfiles	APROBADO	14/12/2026 02:08	17/12/2026 21:27	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-04	Autorización exitosa (200 OK) para usuario no Administrador con permiso delegado eventos_atp:eliminar	Seguridad / RBAC CA-7	API Live / PostgreSQL	Alta	Permiso eventos_atp:eliminar asignado temporalmente al rol ENCARGADO en tabla rol_permiso	DELETE /api/eventos-atp/91bfa6b9-44da-4bb9-bd05-716fdab09f6b con Bearer JWT de encargado@valdivia.cl	HTTP 200 OK registrando eliminadoPorId del usuario delegado	HTTP 200 OK con eliminadoPorId=00000000-0000-4000-8000-000000000003	APROBADO	14/12/2026 02:08	17/12/2026 21:27	feat(db): agregar baja logica y permiso de eventos ATP (H63)
CP-H63-API-05	Rechazo HTTP 400 Bad Request cuando el parámetro de ruta id no cumple formato UUID	Validación / Contrato	Route Handler / API Live	Media	Usuario Administrador autenticado	DELETE /api/eventos-atp/no-es-uuid con Bearer JWT de admin@valdivia.cl	HTTP 400 Bad Request indicando identificador UUID inválido	HTTP 400 Bad Request: "El identificador del Evento ATP proporcionado no es un UUID válido."	APROBADO	14/12/2026 02:08	17/12/2026 21:27	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-06	Rechazo HTTP 404 Not Found ante UUID inexistente o Evento ATP previamente dado de baja	Manejo de Errores / Idempotencia	API Live / Repository	Alta	UUID inexistente (99999999-...) y evento ATP-2026-QA63 ya eliminado lógicamente	DELETE sobre UUID inexistente y segundo DELETE sobre c7997933-fa73-4d6a-bd32-8cb69ea772f0	HTTP 404 Not Found indicando que el Evento ATP no existe o ya fue dado de baja	HTTP 404 Not Found en ambos casos con mensaje institucional consistente	APROBADO	14/12/2026 02:08	17/12/2026 21:27	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-07	Rechazo HTTP 409 Conflict con detalle estructurado ante incidente EN_ATENCION y misión EN_CURSO vinculados	Regla de Negocio CA-3	API Live / PostgreSQL	Crítica	Evento ATP ATP-2026-ACTV con operaciones activas vinculadas (incidente EN_ATENCION y misión EN_CURSO)	DELETE /api/eventos-atp/{id} de ATP-2026-ACTV con Bearer JWT de Administrador	HTTP 409 Conflict con codigo EVENTO_ATP_CON_OPERACIONES_ACTIVAS y detalles poblados	HTTP 409 Conflict retornando detalles completos, totales.total=5 y evento_atp intacto	APROBADO	14/12/2026 02:08	17/12/2026 21:27	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
CP-H63-API-08	Rechazo HTTP 409 Conflict ante prevención PLANIFICADA, recuperación EN_EJECUCION y asistencia EN_EVALUACION_FIBE	Regla de Negocio CA-3	Repository / Vitest	Crítica	Suites evento-atp.eliminacion.repository.test.ts y evento-atp.eliminacion.dependencias.repository.test.ts	Validación de predicados SQL compilados y simulación Kysely en memoria	Lanza ConflictError solo con estados activos y ejecuta UPDATE cuando entidades están cerradas	10/10 pruebas de repositorio y 1/1 suite SQL compilado aprobadas; 0 mutaciones en 409	APROBADO	14/12/2026 02:08	17/12/2026 21:27	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
CP-H63-API-09	Exclusión de Evento ATP dado de baja en listado, detalle, resumen, vinculación y creación de asistencia social	Integridad / Regresión	API Live / Cross-Module	Alta	Evento ATP-2026-QA63 (c7997933-fa73-4d6a-bd32-8cb69ea772f0) dado de baja lógicamente	GET /api/eventos-atp?busqueda=ATP-2026-QA63, GET /{id}, GET /{id}/resumen, POST /{id}/vinculos y POST /asistencia-social	Listado retorna data: [] y total: 0; detalle, resumen, vínculos y asistencia social retornan 404	Comportamiento verificado en vivo en los 5 endpoints sin exponer ni vincular el evento eliminado	APROBADO	14/12/2026 02:08	17/12/2026 21:27	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-10	Preservación de unicidad de código (409 Conflict) impidiendo reutilizar código de Evento ATP eliminado	Integridad de Datos	API Live / PostgreSQL	Alta	Evento ATP-2026-QA63 eliminado lógicamente en BD	POST /api/eventos-atp con {"codigo":"ATP-2026-QA63", ...}	HTTP 409 Conflict evitando colisión o reutilización de código histórico	HTTP 409 Conflict: "Ya existe un Evento ATP registrado con el código 'ATP-2026-QA63'."	APROBADO	14/12/2026 02:08	17/12/2026 21:27	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-11	Serialización concurrente FOR UPDATE ante dos DELETE simultáneos sobre el mismo Evento ATP	Concurrencia / ACID	API Live / PostgreSQL	Crítica	Evento ATP limpio ATP-2026-CONC y dos peticiones paralelas	Ejecución concurrente en paralelo de DELETE /api/eventos-atp/1ee775c7-4c57-4fbe-ac77-ae26f5e8c902	Una petición retorna 200 OK y la segunda 404 Not Found sin errores 500	R1: HTTP 200 OK; R2: HTTP 404 Not Found ("no existe o ya fue dado de baja")	APROBADO	14/12/2026 02:08	17/12/2026 21:27	feat(api): implementar baja logica de eventos ATP (H63)
CP-H63-API-12	Emisión WebSocket evento_atp:eliminado hacia admin, administrador, encargado, sala:encargados y mapa sin broadcast global	Tiempo Real CA-6	WebSocket Live / Unitaria	Alta	Servidor Socket.io activo con clientes en las 5 salas autorizadas y call-center	DELETE /api/eventos-atp/74667e9e-3478-4eba-a331-77e1dddba990 y suite src/lib/socket/__tests__/evento-atp.test.ts	Emisión multi-sala a las 5 salas con payload completo; call-center recibe 0 eventos	Las 5 salas reciben payload completo; call-center recibe 0 eventos; 3/3 tests Socket en verde	APROBADO	14/12/2026 02:08	17/12/2026 21:27	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
CP-H63-API-13	Reversibilidad DDL (up y down) de migración 103_evento_atp_baja_logica.ts e idempotencia del permiso en PostgreSQL 16	Integridad BD	Migración / PostgreSQL	Crítica	PostgreSQL 16 activo con esquema SGRAI	Ejecución de up(db), down(db) y up(db) de 103_evento_atp_baja_logica.ts más consulta SQL de esquema	Agrega activo, eliminado_en, eliminado_por_id, idx_evento_atp_eliminado_en y permiso eventos_atp:eliminar para ADMIN; down revierte limpio	up/down/up exitosos en PostgreSQL 16 real; 2/2 tests unitarios de migración aprobados	APROBADO	14/12/2026 02:08	17/12/2026 21:27	fix(api): renumerar la migracion H63 a 101 para evitar colision de correlativo
CP-H63-API-14	Publicación de ruta DELETE /api/eventos-atp/{id} y esquemas H63 en GET /openapi.json en vivo y test contractual	Contrato OpenAPI	OpenAPI 3.0 / API Live	Alta	Servidor API activo exponiendo /openapi.json	GET http://localhost:3001/openapi.json y src/app/openapi.json/__tests__/route.test.ts	Operación delete, BearerAuth, EliminarEventoAtpResponse, EventoAtpConflictoEliminacion y códigos 200/400/401/403/404/409/500 expuestos	Ruta, esquemas y aserciones de route.test.ts válidos tanto en suite Vitest como en vivo	APROBADO	14/12/2026 02:08	17/12/2026 21:27	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
CP-H63-API-15	Ejecución completa de suite Vitest, filtro H63, typecheck, ESLint y compilación Next.js	Regresión / Build	Suite Completa / CI	Alta	Entorno Node.js, Vitest, ESLint y Next.js 16.3.4 configurados	npm run typecheck && npm run lint && npm test && npm test -- -t "(H63)" && npm run build	0 errores de tipos/ESLint, build exitoso y 100% de pruebas unitarias pasando	0 errores typecheck/lint; build exitoso (37 páginas); 208 archivos / 1874 tests pass; filtro (H63) 24/24 pass	APROBADO	14/12/2026 02:08	17/12/2026 21:27	Merge branch 'develop' into feature/h63-eliminar-evento-atp
CP-H63-API-16	Bloqueo 409 en vivo ante las 5 categorías de operaciones activas y compatibilidad H62/H45 tras baja lógica	Regla de Negocio CA-3 / Regresión	API Live / PostgreSQL	Crítica	ATP-2026-ACTV con 5 operaciones activas; Supervisor consultando H62 y dashboard H45	DELETE sobre ATP-2026-ACTV; GET /api/eventos-atp con fechaDesde/fechaHasta como Supervisor; GET /api/dashboard/estadisticas?eventoAtpId=677ef0ed-0171-40f7-b46a-ec0622da4c5a	409 con totales.total=5 en ATP activo; Supervisor obtiene 200 OK en listado/resumen H62 y dashboard estadístico H45	409 con totales.total=5 (1 de cada categoría); Supervisor GET 200 OK en listado, resumen y dashboard H45	APROBADO	16/12/2026 19:02	17/12/2026 21:27	fix(api): corregir bloqueos y salas de la baja logica de Eventos ATP (H63)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables (Cierre `17/12/2026`)

### 5.1 Pruebas Automatizadas (Vitest, TypeScript, ESLint, Build y Merge Git)

#### 5.1.1 Suite Focalizada del Módulo H63, Migración `103`, Socket.io y OpenAPI
```bash
npx vitest run \
  src/app/api/eventos-atp/\[id\]/__tests__/route.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.eliminacion.repository.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.eliminacion.dependencias.repository.test.ts \
  src/lib/socket/__tests__/evento-atp.test.ts \
  src/lib/db/migrations/__tests__/103_evento_atp_baja_logica.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
```

**Salida de Consola:**
```text
 ✓ src/lib/db/migrations/__tests__/103_evento_atp_baja_logica.test.ts (2 tests) 5ms
 ✓ src/lib/socket/__tests__/evento-atp.test.ts (3 tests) 6ms
 ✓ src/modules/eventos-atp/__tests__/evento-atp.service.test.ts (17 tests) 25ms
 ✓ src/modules/eventos-atp/__tests__/evento-atp.eliminacion.repository.test.ts (10 tests) 15ms
 ✓ src/modules/eventos-atp/__tests__/evento-atp.repository.test.ts (17 tests) 17ms
 ✓ src/modules/eventos-atp/__tests__/evento-atp.eliminacion.dependencias.repository.test.ts (1 test) 10ms
 ✓ src/app/api/eventos-atp/[id]/__tests__/route.test.ts (11 tests) 15ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 211ms

 Test Files  8 passed (8)
      Tests  62 passed (62)
   Duration  1.28s
```

#### 5.1.2 Filtro Vitest por Etiqueta `(H63)`
```bash
npm test -- -t "(H63)"
```

**Salida de Consola:**
```text
 Test Files  6 passed | 202 skipped (208)
      Tests  24 passed | 1850 skipped (1874)
   Duration  11.49s
```

#### 5.1.3 Suite Completa, TypeCheck, ESLint y Compilación
```bash
npm run typecheck && npm run lint && npm test && npm run build
```

**Salida de Consola:**
```text
Test Files  208 passed (208)
     Tests  1874 passed (1874)
  Duration  12.12s

✓ Compiled successfully in 1940ms
✓ Finished TypeScript in 15.8s
✓ Generating static pages using 15 workers (37/37) in 147ms
```

#### 5.1.4 Validación Limpia de Integración con `origin/develop` (`BUG-H63-API-05`)
```bash
git merge-tree --write-tree origin/develop HEAD
```

**Salida de Consola (`exit 0`):**
```text
50aa267ff9ba356e266a74e66e1cf68e4f43660a
```

---

### 5.2 Pruebas HTTP en Vivo mediante `cURL` y Verificación en PostgreSQL (`http://localhost:3001`)

#### 5.2.1 Migración Completa (`048`, `100`, `101`, `102`, `103`) y Reversibilidad DDL (`up` / `down` / `up`)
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
[OK] Migración Kysely ejecutada con éxito: "048_indices_mapa_encargado"
[OK] Migración Kysely ejecutada con éxito: "100_cierre_caso_social"
[OK] Migración Kysely ejecutada con éxito: "103_evento_atp_baja_logica"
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
{"message":"Evento ATP dado de baja lógicamente exitosamente.","data":{"id":"c7997933-fa73-4d6a-bd32-8cb69ea772f0","codigo":"ATP-2026-QA63","nombre":"Evento Prueba Baja Logica H63","activo":false,"eliminadoPorId":"00000000-0000-4000-8000-000000000001","eliminadoEn":"2026-12-18T00:26:51.842Z"}}

HTTP/1.1 404 Not Found (segundo DELETE)
{"message":"El Evento ATP 'c7997933-fa73-4d6a-bd32-8cb69ea772f0' no existe o ya fue dado de baja."}

HTTP/1.1 200 OK (GET /api/eventos-atp?busqueda=ATP-2026-QA63)
{"message":"Listado de Eventos ATP obtenido exitosamente.","data":[],"meta":{"total":0,"page":1,"limit":20,"totalPages":0,"hasNext":false,"hasPrev":false},"total":0,"totalPages":0}

HTTP/1.1 404 Not Found (GET detalle / resumen / POST vinculos)
{"message":"El Evento ATP 'c7997933-fa73-4d6a-bd32-8cb69ea772f0' no existe en el sistema."}

HTTP/1.1 404 Not Found (POST asistencia-social)
{"message":"El Evento ATP indicado no fue encontrado."}

HTTP/1.1 409 Conflict (POST reutilizando código)
{"message":"Ya existe un Evento ATP registrado con el código 'ATP-2026-QA63'."}
```

#### 5.2.4 Baja Exitosa con Entidades Terminales (`BUG-H63-API-01`), Preservación Histórica (`CA-5`) y Regresión H45
```bash
curl -s -i -X DELETE "http://localhost:3001/api/eventos-atp/$HIST_ID" -H "Authorization: Bearer $TOKEN_ADMIN"
curl -s -o /dev/null -w "GET /api/misiones?eventoAtpId=$HIST_ID: %{http_code}\n" "http://localhost:3001/api/misiones?eventoAtpId=$HIST_ID" -H "Authorization: Bearer $TOKEN_ADMIN"
curl -s -o /dev/null -w "GET /api/dashboard/estadisticas?eventoAtpId=$HIST_ID (SUP): %{http_code}\n" "http://localhost:3001/api/dashboard/estadisticas?eventoAtpId=$HIST_ID" -H "Authorization: Bearer $TOKEN_SUP"
```

**Respuestas Obtenidas:**
```http
HTTP/1.1 200 OK
{"message":"Evento ATP dado de baja lógicamente exitosamente.","data":{"id":"677ef0ed-0171-40f7-b46a-ec0622da4c5a","codigo":"ATP-2026-HIST","nombre":"Evento Historico Resuelto H63","activo":false,"eliminadoPorId":"00000000-0000-4000-8000-000000000001","eliminadoEn":"2026-12-18T00:26:52.465Z"}}
```
```text
Conteo de vínculos preservados para evento_atp_id = 677ef0ed-0171-40f7-b46a-ec0622da4c5a:
incidente: 3 | evento_prevencion: 2 | recuperacion: 2 | evento_asistencia_social: 2
GET /api/misiones?eventoAtpId=677ef0ed-0171-40f7-b46a-ec0622da4c5a: 200
GET /api/dashboard/estadisticas?eventoAtpId=677ef0ed-0171-40f7-b46a-ec0622da4c5a (SUP): 200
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
{"message":"El Evento ATP '62dfb894-f0a4-46ee-af79-d7d8c8c8da58' no existe en el sistema."}

HTTP/1.1 404 Not Found (DELETE ATP-2026-INAC con activo=false)
{"message":"El Evento ATP '62dfb894-f0a4-46ee-af79-d7d8c8c8da58' no existe o ya fue dado de baja."}
```

#### 5.2.6 Concurrencia (`FOR UPDATE`), OpenAPI y WebSocket Multi-Sala (`BUG-H63-API-03`)
```bash
curl -s -o /tmp/h63_c1.txt -w "R1:%{http_code}\n" -X DELETE "http://localhost:3001/api/eventos-atp/$CONC_ID" -H "Authorization: Bearer $TOKEN_ADMIN" &
curl -s -o /tmp/h63_c2.txt -w "R2:%{http_code}\n" -X DELETE "http://localhost:3001/api/eventos-atp/$CONC_ID" -H "Authorization: Bearer $TOKEN_ADMIN" &
wait
```

**Resultado Concurrencia y OpenAPI:**
```text
R1:200
R2:404
Body1: {"message":"Evento ATP dado de baja lógicamente exitosamente.","data":{"id":"1ee775c7-4c57-4fbe-ac77-ae26f5e8c902","codigo":"ATP-2026-CONC","nombre":"Evento ATP Concurrencia","activo":false,"eliminadoPorId":"00000000-0000-4000-8000-000000000001","eliminadoEn":"2026-12-18T00:26:53.010Z"}}
Body2: {"message":"El Evento ATP '1ee775c7-4c57-4fbe-ac77-ae26f5e8c902' no existe o ya fue dado de baja."}
OPENAPI DELETE: true 200,400,401,403,404,409,500
```

**Resultado WebSocket en Vivo (`ws://localhost:3001/socket.io/?EIO=4&transport=websocket`):**
```text
DELETE status: 200 {"message":"Evento ATP dado de baja lógicamente exitosamente.","data":{"id":"74667e9e-3478-4eba-a331-77e1dddba990","codigo":"ATP-2026-WS01","nombre":"Evento WebSocket H63","activo":false,"eliminadoPorId":"00000000-0000-4000-8000-000000000001","eliminadoEn":"2026-12-18T00:27:00.512Z"}}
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
| **CA-5:** Preservar íntegras las relaciones históricas de incidentes o eventos resueltos con `evento_atp_id` para auditoría y reportería SENAPRED. | `BUG-H63-API-01`, `CP-H63-API-09`, `CP-H63-API-10`, `CP-H63-API-16` | 🟢 **CUMPLIDO** | Verificado en PostgreSQL 16 y en consultas históricas de misiones y dashboard estadístico H45: los vínculos `evento_atp_id` de entidades resueltas/terminales permanecen íntegros tras la baja lógica. |
| **CA-6:** Emitir el evento WebSocket `evento_atp:eliminado` a las salas `admin`, `encargado` y `mapa`. | `BUG-H63-API-03`, `CP-H63-API-12` | 🟢 **CUMPLIDO** | Emite `evento_atp:eliminado` en una sola difusión multi-sala a `admin`, `administrador`, `encargado`, `sala:encargados` y `mapa` sin broadcast global. |
| **CA-7:** El endpoint `DELETE /api/eventos-atp/{id}` debe requerir el permiso RBAC `eventos_atp:eliminar`. | `CP-H63-API-02`, `CP-H63-API-03`, `CP-H63-API-04`, `CP-H63-API-13` | 🟢 **CUMPLIDO** | Migración `103_evento_atp_baja_logica.ts` registra `eventos_atp:eliminar` y lo asigna a `ADMIN`; `eliminarEventoAtpService` exige rol Administrador o `eventos_atp:eliminar`. |
| **Integración CI / Contrato Documental (`origin/develop` y `docs/`)** | `BUG-H63-API-02`, `BUG-H63-API-05`, `BUG-H63-API-06` | 🟢 **CUMPLIDO** | `git merge-tree --write-tree origin/develop HEAD` finaliza con `exit 0` (`0` conflictos), migración `103` convive con `100_cierre_caso_social` y las migraciones `101`–`102` de H46 y `docs/api/eventos-atp.md` / `docs/database/README.md` se encuentran alineados. |

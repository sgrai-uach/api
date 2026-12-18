# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-64 — Editar Datos, Nivel de Alerta y Estado de Evento ATP (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP (`sgrai-api` — `PATCH /api/eventos-atp/{id}`, `GET /api/eventos-atp/{id}`, `GET /openapi.json`).  
> **Historia de Usuario:** HU-64 — *"Como Administrador Quiero editar los datos, nivel de alerta y estado de un evento ATP registrado. Para mantener la información actualizada ante variaciones en la intensidad de las alertas climáticas o decretar el cierre oficial del evento comunal."*  
> **Desarrollador Asignado:** Jonaju1  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/h64-editar-evento-atp`  
> **Commits Evaluados en la Rama:**  
> * `feat(db): agregar auditoria y permiso de edicion de Eventos ATP (H64)`  
> * `feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)`  
> * `feat(socket): emitir evento_atp:actualizado a salas operativas (H64)`  
> * `test(api): cubrir edicion, cierre y auditoria de Eventos ATP (H64)`  
> * `docs(api): documentar PATCH y cierre de Eventos ATP (H64)`  
> * `docs(qa): documentar casos de prueba con formato oficial`  
> * `Merge remote-tracking branch 'origin/develop' into feature/h64-editar-evento-atp`  
> * `fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03)`  
>  
> **Endpoints Auditados:** `PATCH /api/eventos-atp/{id}`, `GET /api/eventos-atp/{id}`, `GET /api/eventos-atp`, `POST /api/eventos-atp/{id}/vinculos`, `GET /openapi.json`.  
> **Migración Evaluada:** `103_evento_atp_edicion.ts`.  
> **Nota de Integración (18/12/2026):** Tras la integración de H63 en `origin/develop`, la migración de edición de H64 fue renumerada de `103_evento_atp_edicion.ts` a `104_evento_atp_edicion.ts` para evitar colisión con `103_evento_atp_baja_logica.ts`. Las referencias históricas a `103_evento_atp_edicion.ts` en este informe corresponden a la evidencia QA previa a dicha renumeración.
> **Entorno de Pruebas:** Local (Docker PostgreSQL 16 + PostGIS + Redis 7 / Node.js v26.15.0 / Servidor compilado contra base limpia `sgrai_qa_h64_r2` en `http://127.0.0.1:3099`).  
> **Fecha de Auditoría Inicial (Ronda 1):** 16/12/2026 19:51  
> **Fecha de Re-Test Final:** 17/12/2026 23:54  
> **Estado de Certificación:** 🟢 **APROBADO / CERTIFICADO — LISTO PARA INTEGRACIÓN A `develop` (0 Defectos Abiertos en Re-Test; 3 Defectos Subsanados)**.

---

## 1. Resumen Ejecutivo de Auditoría Técnica y Re-Test Final

Se completó el Re-Test integral de auditoría técnica sobre la rama `feature/h64-editar-evento-atp` en `sgrai-api` tras la sincronización con `origin/develop` y la incorporación del commit de correcciones `fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03)`. La verificación abarcó la inspección Git frente a `origin/develop` (`0` commits detrás, fusión limpia sin conflictos con `git merge-tree --write-tree`), ejecución limpia de migraciones Kysely (`001` a `103_evento_atp_edicion`), prueba de reversibilidad e idempotencia (`down` y doble `up`) en base de datos limpia (`sgrai_qa_h64_r2`), siembra completa de los 17 módulos (`npm run db:seed`), validación estática (`npx next typegen`, `npx tsc --noEmit`, `npm run lint`), compilación de producción (`npm run build`), ejecución focalizada/filtrada/completa en Vitest, verificación de concurrencia (`FOR UPDATE`), contrato OpenAPI (`GET /openapi.json`), pruebas funcionales y RBAC vía HTTP/`cURL` en `http://127.0.0.1:3099` y pruebas en vivo de WebSockets (Socket.io) tanto en modo en memoria (`REDIS_URL=""`) como con Redis Pub/Sub activo (`REDIS_URL="redis://localhost:6001"`).

Los **3 defectos detectados en la Auditoría Inicial (`BUG-H64-API-01` a `BUG-H64-API-03`) fueron corregidos y verificados en Re-Test** sin regresiones sobre HU-60, HU-61, HU-62 ni sobre el resto de los módulos integrados desde `origin/develop`: la rama quedó sin conflictos y con migración `103_evento_atp_edicion.ts` correlativa posterior a `102_informe_alfa_senapred_oficial.ts`; `emitirEventoAtpActualizado` resuelve `getSocketServer()` y entrega exactamente `1` evento `evento_atp:actualizado` por sala (`admin`, `encargado`, `supervisor` y `mapa`) tanto en memoria sin Redis como vía Redis Pub/Sub (deduplicado en clientes multi-sala y bloqueando anónimos/`call-center`); y `GET /api/eventos-atp/{id}` autoriza `eventos_atp:editar` para habilitar la precarga del formulario de edición en paridad con `eventos_atp:vincular`. Con **30 de 30 registros en estado `APROBADO` / `CORREGIDO` (100.0%) y 0 defectos abiertos**, **HU-64 queda certificada** en alcance Backend API.

| Métrica de Calidad | Ronda 1 (16/12/2026) | Re-Test Final (17/12/2026) | Observaciones Técnicas |
|---|:---:|:---:|---|
| **Total de Registros en Matriz** | **30** | **30** | 3 Defectos (`BUG-H64-API-01` a `03`) + 27 Casos Funcionales, RBAC, Concurrencia, BD, Socket y CI (`CP-H64-API-01` a `27`) |
| **Casos Aprobados / Corregidos** | **25** | **30** | 27 casos `APROBADO` + 3 defectos verificados como `CORREGIDO` |
| **Defectos Abiertos (Open)** | **3** | **0** | 0 defectos críticos, altos, medios o bajos pendientes |
| **Casos Fallidos (Failed)** | **2** | **0** | `CP-H64-API-21` y `CP-H64-API-27` subsanados y aprobados en Re-Test |
| **Casos Bloqueados (Blocked)** | **0** | **0** | PostgreSQL 16 + PostGIS, Redis 7 y servidor Next.js compilado plenamente operativos |
| **Tasa de Aprobación Actual (% Pass)** | **83.3%** | **100.0%** | Criterio de certificación integral alcanzado para integración en `develop` |
| **Filtro Vitest `-t "H64"`** | **6 archivos / 30 tests** | **6 archivos / 32 tests** | 32 pruebas etiquetadas `H64` aprobadas y 1881 omitidas sobre un total de 1913 |
| **Suite Focalizada H64 + OpenAPI** | **7 archivos / 70 tests** | **7 archivos / 72 tests** | 100% verde (`103_evento_atp_edicion`, `schema`, `service`, `edicion.repository`, `[id]/route`, `socket/evento-atp`, `openapi.json`) |
| **Suite Completa de la API (Vitest)** | **165 archivos / 1589 tests** | **215 archivos / 1913 tests** | 100% de las suites en verde (`0` fallos tras merge con `origin/develop`) |
| **Chequeo de Tipos (`tsc --noEmit`) y ESLint** | **0 errores** | **0 errores** | Verificado con `npx next typegen && npx tsc --noEmit && npm run lint` |
| **Compilación (`npm run build`)** | **Exitosa** | **Exitosa** | Next.js 16.3.4 (Turbopack): compilación en `2.2s`, TypeScript en `13.5s`, 39 páginas en `160ms` |

---

## 2. Registro Técnico de Defectos Detectados

### 2.1. Defectos Abiertos en Re-Test Final (17/12/2026)

*No se registran defectos abiertos tras la verificación en Re-Test (`0` defectos críticos, altos, medios o bajos pendientes).*

---

### 2.2. Defectos Detectados en Auditoría Inicial y Subsanados en Re-Test (`BUG-H64-API-01` a `BUG-H64-API-03`)

#### `BUG-H64-API-01`: Desfase de 135 Commits frente a `origin/develop`, Conflicto en `docs/database/README.md` y Colisión de Migración `100_evento_atp_edicion.ts` con `100_cierre_caso_social.ts`
* **Severidad:** **ALTA / BLOQUEANTE** (Integración Gitflow y Secuencia de Migraciones Kysely).
* **Estado:** 🟢 **`CORREGIDO` (Verificado en Re-Test — 17/12/2026)**.
* **Archivos Afectados:**
  * `src/lib/db/migrations/103_evento_atp_edicion.ts` (renumerada desde `100_evento_atp_edicion.ts`)
  * `src/lib/db/migrations/__tests__/103_evento_atp_edicion.test.ts` (renumerada desde `100_evento_atp_edicion.test.ts`)
  * `docs/database/README.md`, `docs/api/eventos-atp.md`, `CHANGELOG.md`
* **Descripción del Defecto (Ronda 1):**  
  La rama partía con `135` commits de desfase respecto a `origin/develop`, generaba conflicto de fusión en `docs/database/README.md` y ubicaba su migración como `100_evento_atp_edicion.ts`, colisionando en prefijo con `100_cierre_caso_social.ts` ya integrada en `origin/develop`.
* **Resolución Implementada:**  
  Se integró `origin/develop` mediante el commit de merge resolviendo el conflicto en `docs/database/README.md`, se renumeró la migración H64 y su suite unitaria a `103_evento_atp_edicion.ts` / `103_evento_atp_edicion.test.ts` (posterior a `102_informe_alfa_senapred_oficial.ts`) y se actualizaron las referencias en `docs/database/README.md`, `docs/api/eventos-atp.md` y `CHANGELOG.md`.
* **Evidencia Real de Re-Test:**  
  * `git rev-list --count HEAD..origin/develop` retorna `0`.
  * `git merge-tree --write-tree origin/develop HEAD` finaliza con código de salida `0` (`0` conflictos).
  * `npm run db:migrate` en `sgrai_qa_h64_r2` aplica correlativamente desde `001_seguridad_y_organizacion_base` hasta `102_informe_alfa_senapred_oficial` y concluye con `103_evento_atp_edicion`.
* **Commit de Corrección:** `fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03)`.

---

#### `BUG-H64-API-02`: Omisión Silenciosa de Emisión WebSocket `evento_atp:actualizado` en Servidor Compilado Next.js sin Redis (`ioInstance` vs `getSocketServer()`)
* **Severidad:** **ALTA** (Sincronización en Tiempo Real CA-6 y Operación en Memoria de `src/server.ts`).
* **Estado:** 🟢 **`CORREGIDO` (Verificado en Re-Test — 17/12/2026)**.
* **Archivos Afectados:**
  * `src/lib/socket/index.ts` (`emitirEventoAtpActualizado`, línea 396)
  * `src/lib/socket/__tests__/evento-atp.test.ts`
* **Descripción del Defecto (Ronda 1):**  
  `emitirEventoAtpActualizado` evaluaba `if (ioInstance)` en lugar de `const io = getSocketServer(); if (io)`. En los Route Handlers compilados de Next.js ejecutados bajo `src/server.ts`, `ioInstance` del ámbito del bundle permanecía en `null`, omitiendo silenciosamente la emisión WebSocket cuando `REDIS_URL` no estaba configurado.
* **Resolución Implementada:**  
  Se actualizó `emitirEventoAtpActualizado` para resolver `const io = getSocketServer();` y se añadieron pruebas unitarias en `src/lib/socket/__tests__/evento-atp.test.ts` cubriendo tanto el fallback vía `globalThis.__sgraiSocketIo` como la rama Redis Pub/Sub.
* **Evidencia Real de Re-Test:**  
  * En servidor iniciado en memoria (`REDIS_URL=""`, sin Redis): tras `PATCH /api/eventos-atp/7a620000-0000-4000-8000-000000000001` (`200 OK`), los clientes en `admin`, `encargado`, `supervisor`, `mapa` y el cliente multi-sala conectado a las 4 salas recibieron exactamente `1` evento `evento_atp:actualizado` cada uno con el payload completo actualizado, mientras `call-center` y anónimo recibieron `0`.
  * En servidor iniciado con `REDIS_URL="redis://localhost:6001"`: idéntica entrega (`1` evento por sala objetivo y multi-sala, `0` en `call-center` y anónimo).
* **Commit de Corrección:** `fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03)`.

---

#### `BUG-H64-API-03`: Brecha RBAC de Precarga del Formulario de Edición en `GET /api/eventos-atp/{id}` para Perfiles con Permiso `eventos_atp:editar`
* **Severidad:** **MEDIA** (Consistencia RBAC entre CA-1 y CA-7).
* **Estado:** 🟢 **`CORREGIDO` (Verificado en Re-Test — 17/12/2026)**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/evento-atp.service.ts` (`PERMISOS_DETALLE_EVENTO_ATP`, líneas 149-159)
  * `src/modules/eventos-atp/__tests__/evento-atp.service.test.ts`
  * `docs/api/eventos-atp.md` (líneas 109 y 2058)
* **Descripción del Defecto (Ronda 1):**  
  `PERMISOS_DETALLE_EVENTO_ATP` solo admitía `eventos_atp:leer` y `eventos_atp:vincular`, bloqueando con `HTTP 403` la precarga vía `GET /api/eventos-atp/{id}` para perfiles no administradores a los que se asignara exclusivamente `eventos_atp:editar`.
* **Resolución Implementada:**  
  Se incorporó `PERMISO_EDITAR_EVENTO_ATP` en `PERMISOS_DETALLE_EVENTO_ATP`, se actualizó `MENSAJE_ACCESO_DENEGADO_DETALLE_ATP`, la prueba unitaria de `evento-atp.service.test.ts` y la documentación en `docs/api/eventos-atp.md`.
* **Evidencia Real de Re-Test:**  
  * Tras asignar únicamente `eventos_atp:editar` al rol `CALL_CENTER` (`callcenter@valdivia.cl`) vía `PUT /api/seguridad/roles/20000000-0000-4000-8000-000000000002/permisos`, `GET /api/eventos-atp/{id}` responde **`HTTP 200 OK`** retornando los datos completos del Evento ATP y `PATCH /api/eventos-atp/{id}` responde `HTTP 200 OK` persistiendo `actualizado_por_id = 00000000-0000-4000-8000-000000000002`.
* **Commit de Corrección:** `fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03)`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H64-API-01` | Desfase de 135 commits frente a origin/develop, conflicto en docs/database/README.md y colisión de migración 100_evento_atp_edicion.ts con 100_cierre_caso_social.ts | Integración / Migraciones | Git / Base de Datos | Alta | Rama `feature/h64-editar-evento-atp` sincronizada con `origin/develop` y BD limpia `sgrai_qa_h64_r2` | `git rev-list --count HEAD..origin/develop`, `git merge-tree --write-tree origin/develop HEAD`, `npm run db:migrate` (`001`–`103`) | Rama sincronizada (`0` conflictos) y migración H64 renumerada a `103_evento_atp_edicion.ts` posterior a `102` | `0` commits detrás; `merge-tree` código `0`; `db:migrate` ejecuta `001`–`103` en orden limpio | CORREGIDO | 16/12/2026 19:53 | 17/12/2026 23:51 | fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03) |
| `BUG-H64-API-02` | Omisión silenciosa de emisión WebSocket evento_atp:actualizado en servidor compilado Next.js sin Redis (ioInstance vs getSocketServer) | Tiempo Real / WebSocket | Integración Live | Alta | Servidor compilado en `:3099` iniciado con `REDIS_URL=""` y con `REDIS_URL="redis://localhost:6001"` | `PATCH /api/eventos-atp/7a620000-...0001` con `{"nombre":"Sistema Frontal Vigente — Prueba Socket Live","nivelAlerta":"ROJA"}` | Entrega de `1` evento `evento_atp:actualizado` en `admin`, `encargado`, `supervisor` y `mapa` aun sin Redis | Tanto con `REDIS_URL=""` como con Redis activo entrega exactamente `1` evento en cada sala y multi-sala (`0` en `call-center`/anónimo) | CORREGIDO | 16/12/2026 19:56 | 17/12/2026 23:53 | fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03) |
| `BUG-H64-API-03` | Brecha RBAC de precarga en GET /api/eventos-atp/{id} para usuario con permiso eventos_atp:editar sin eventos_atp:leer ni eventos_atp:vincular | Seguridad / RBAC | API Live / Service | Media | Rol `CALL_CENTER` (`callcenter@valdivia.cl`) con `eventos_atp:editar` asignado vía HU-5 sin `eventos_atp:leer` ni `eventos_atp:vincular` | `GET /api/eventos-atp/{id}` y `PATCH /api/eventos-atp/{id}` (`{"nivelAlerta":"AMARILLA"}`) [Header: `Bearer <TOKEN_CC>`] | `GET /api/eventos-atp/{id}` responde `HTTP 200 OK` habilitando la precarga del formulario de edición (CA-1 + CA-7) | `GET /api/eventos-atp/{id}` responde `HTTP 200 OK` con el detalle completo y `PATCH` responde `HTTP 200 OK` persistiendo `actualizado_por_id` | CORREGIDO | 16/12/2026 19:58 | 17/12/2026 23:53 | fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03) |
| `CP-H64-API-01` | Edición parcial de nombre, descripción, tipo de amenaza y nivel de alerta preservando campos no enviados | Funcional / Edición | API Live | Crítica | Evento `ACTIVO` (`ATP-2026-0001`) y JWT de Administrador | `PATCH /api/eventos-atp/{id}` con `{"nombre":"Sistema Frontal Junio 2026 — Alerta Roja","nivelAlerta":"ROJA"}` [Header: `Bearer <TOKEN_ADM>`] | `HTTP 200 OK` con `nombre` y `nivelAlerta` actualizados; `codigo`, `descripcion`, `tipoAmenaza` y fechas intactos | `HTTP 200 OK`; campos solicitados actualizados, `codigo: "ATP-2026-0001"` y resto preservado | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:54 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-02` | Edición válida de descripción, tipoAmenaza y ventana de fechas estimadas (fechaInicio y fechaTermino) | Funcional / Edición | API Live | Alta | Evento `ACTIVO` (`2026-07-01T10:00Z`..`2026-07-05T18:00Z`) y JWT de Administrador | `PATCH /api/eventos-atp/{id}` con `{"descripcion":"Descripcion actualizada...","tipoAmenaza":"INUNDACION","fechaInicio":"2026-07-02T08:00:00.000Z","fechaTermino":"2026-07-08T20:00:00.000Z"}` | `HTTP 200 OK` con nuevas fechas y tipo de amenaza persistidos | `HTTP 200 OK`; `tipoAmenaza: "INUNDACION"`, `fechaInicio: "2026-07-02T08:00:00.000Z"`, `fechaTermino: "2026-07-08T20:00:00.000Z"` | APROBADO | 16/12/2026 20:00 | — | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-03` | Sincronización transaccional por diferencia de delegaciones en evento_atp_delegacion | Funcional / Integridad BD | API Live / PostgreSQL | Alta | Evento `ACTIVO` vinculado a `[DEL_NORTE]` | `PATCH /api/eventos-atp/{id}` con `{"delegacionIds":["30000000-...0002","30000000-...0003"]}` [Header: `Bearer <TOKEN_ADM>`] | `HTTP 200 OK`; tabla puente `evento_atp_delegacion` reemplaza Norte por Sur y Costa | `HTTP 200 OK` con `[DEL_COSTA, DEL_SUR]`; verificación `psql` confirma exactamente 2 filas (`0002`, `0003`) | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:54 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-04` | Limpieza de delegaciones con arreglo vacío estableciendo alcance comunal centralizado | Funcional / Edición | API Live / PostgreSQL | Alta | Evento `ACTIVO` con delegaciones asociadas | `PATCH /api/eventos-atp/{id}` con `{"delegacionIds":[]}` [Header: `Bearer <TOKEN_ADM>`] | `HTTP 200 OK` con `delegaciones: []` y `0` filas en `evento_atp_delegacion` | `HTTP 200 OK` con `delegaciones: []`; `SELECT count(*) FROM evento_atp_delegacion` retorna `0` | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:54 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-05` | Rechazo HTTP 400 ante delegación inexistente sin aplicar mutaciones parciales (atomicidad) | Validación / Atomicidad | API Live / Repository | Alta | Evento `ACTIVO` vigente en BD | `PATCH /api/eventos-atp/{id}` con `{"delegacionIds":["30000000-0000-4000-8000-999999999999"]}` | `HTTP 400 Bad Request` informando delegación inexistente y sin actualizar el evento | `HTTP 400 Bad Request` (`"Las siguientes delegaciones no existen en el sistema: 30000000-0000-4000-8000-999999999999."`); BD intacta | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:53 | test(api): cubrir edicion, cierre y auditoria de Eventos ATP (H64) |
| `CP-H64-API-06` | Rechazo HTTP 400 ante identificadores de delegación duplicados | Validación | API Live / Schema | Media | Evento `ACTIVO` y JWT de Administrador | `PATCH /api/eventos-atp/{id}` con `{"delegacionIds":["30000000-...0002","30000000-...0002"]}` | `HTTP 400 Bad Request` rechazando duplicados en `delegacionIds` | `HTTP 400 Bad Request` (`"Datos de entrada inválidos para editar el Evento ATP."`) | APROBADO | 16/12/2026 19:58 | 17/12/2026 23:53 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-07` | Cierre oficial válido (ACTIVO -> FINALIZADO) con fechaTermino real >= fechaInicio y caso límite fechaTermino == fechaInicio | Funcional / Borde CA-3/CA-4 | API Live | Crítica | Evento `ACTIVO` con `fechaInicio = 2026-06-01T10:00:00.000Z` | `PATCH` con `{"estado":"FINALIZADO","fechaTermino":"2026-06-04T19:30:00.000Z"}` y caso límite `"2026-06-01T10:00:00.000Z"` | `HTTP 200 OK` con `estado: "FINALIZADO"` y `fechaTermino` real persistida en ambos casos | Ambos retornan `HTTP 200 OK` con `estado: "FINALIZADO"` y `fechaTermino` real exacta | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:54 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-08` | Rechazo HTTP 400 al intentar finalizar (estado=FINALIZADO) omitiendo fechaTermino real | Validación CA-4 | API Live / Schema | Crítica | Evento `ACTIVO` y JWT de Administrador | `PATCH /api/eventos-atp/{id}` con `{"estado":"FINALIZADO"}` | `HTTP 400 Bad Request` con error en campo `fechaTermino` exigiendo fecha real | `HTTP 400 Bad Request` (`campo: "fechaTermino"`, `"Debe ingresar la fecha y hora real de término para finalizar el evento"`) | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:53 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-09` | Rechazo HTTP 400 por fechaTermino anterior a fechaInicio cuando ambas fechas vienen en el payload y ante fecha calendario inválida | Validación / Borde | API Live / Schema | Alta | Evento `ACTIVO` y JWT de Administrador | `{"fechaInicio":"2026-06-10T10:00Z","fechaTermino":"2026-06-05T10:00Z"}` y `{"fechaTermino":"2026-02-29T10:00"}` | `HTTP 400 Bad Request` rechazando rango invertido y fecha inexistente sin rollover | `HTTP 400 Bad Request` en ambos payloads | APROBADO | 16/12/2026 19:58 | 17/12/2026 23:53 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-10` | Validación cruzada de fechas en edición parcial (solo fechaTermino < inicio actual o solo fechaInicio > término actual) | Validación / Borde | API Live / Repository | Alta | Evento `ACTIVO` (`2026-06-01T10:00Z`..`2026-06-05T18:00Z`) | `{"fechaTermino":"2026-05-30T10:00:00.000Z"}` y `{"fechaInicio":"2026-06-10T10:00:00.000Z"}` | `HTTP 400 Bad Request` validando contra las fechas persistidas en BD | `HTTP 400 Bad Request` (`"La fecha y hora de término debe ser mayor o igual a la fecha y hora de inicio."`) en ambos | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:53 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-11` | Bloqueo HTTP 409 EVENTO_ATP_NO_EDITABLE al editar o intentar reabrir un evento FINALIZADO | Regla de Negocio / Estados | API Live | Crítica | Evento en estado `FINALIZADO` | `PATCH /api/eventos-atp/{id}` con `{"nombre":"Intento post cierre"}` y `{"estado":"ACTIVO"}` | `HTTP 409 Conflict` con `codigo: "EVENTO_ATP_NO_EDITABLE"` | `HTTP 409 Conflict` (`{"statusCode":409,"error":"Conflict","codigo":"EVENTO_ATP_NO_EDITABLE","message":"No es posible editar un Evento ATP en estado FINALIZADO."}`) | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:54 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-12` | Bloqueo HTTP 409 EVENTO_ATP_NO_EDITABLE al intentar editar un evento en estado legado CANCELADO | Regla de Negocio / Estados | API Live | Alta | Evento en BD con `estado = 'CANCELADO'` | `PATCH /api/eventos-atp/{cancelId}` con `{"nivelAlerta":"ROJA"}` | `HTTP 409 Conflict` con `codigo: "EVENTO_ATP_NO_EDITABLE"` | `HTTP 409 Conflict` (`"codigo":"EVENTO_ATP_NO_EDITABLE"`, `"No es posible editar un Evento ATP en estado CANCELADO."`) | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:54 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-13` | Rechazo HTTP 400 al enviar estado=CANCELADO en payload de edición | Validación / Estados | API Live / Schema | Alta | Evento `ACTIVO` y JWT de Administrador | `PATCH /api/eventos-atp/{id}` con `{"estado":"CANCELADO"}` | `HTTP 400 Bad Request` rechazando estado no admitido en H64 | `HTTP 400 Bad Request` (`"Datos de entrada inválidos para editar el Evento ATP."`) | APROBADO | 16/12/2026 19:58 | 17/12/2026 23:53 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-14` | Inmutabilidad del campo codigo y rechazo estricto de propiedades desconocidas | Validación / Contrato | API Live / Schema | Alta | Evento `ACTIVO` y JWT de Administrador | `{"codigo":"ATP-2026-9999","nombre":"Cambio"}` y `{"campoExtra":"x"}` | `HTTP 400 Bad Request` rechazando `codigo` y llaves no permitidas por `.strict()` | `HTTP 400 Bad Request` (`"Unrecognized key: \"codigo\""` y `"Unrecognized key: \"campoExtra\""`) | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:53 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-15` | Rechazo HTTP 400 ante identificador de ruta no UUID | Validación | API Live / Route | Alta | JWT de Administrador válido | `PATCH /api/eventos-atp/no-uuid` con `{"nivelAlerta":"ROJA"}` | `HTTP 400 Bad Request` indicando UUID inválido | `HTTP 400 Bad Request` (`"El identificador del Evento ATP proporcionado no es un UUID válido."`) | APROBADO | 16/12/2026 19:58 | 17/12/2026 23:53 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-16` | Rechazo HTTP 400 ante JSON malformado, arreglo JSON o cuerpo objeto vacío {} | Validación | API Live / Route | Alta | Evento `ACTIVO` y JWT de Administrador | `{broken`, `[]` y `{}` | `HTTP 400 Bad Request` en los tres payloads | `HTTP 400 Bad Request` (`"El cuerpo de la solicitud (payload JSON) es requerido."` y `"Datos de entrada inválidos..."`) | APROBADO | 16/12/2026 19:58 | 17/12/2026 23:53 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-17` | Rechazo HTTP 401 Unauthorized sin cabecera Bearer, con esquema Basic o con JWT inválido | Seguridad / Auth | API Live / Route | Crítica | Endpoint `PATCH /api/eventos-atp/{id}` activo | Sin `Authorization`, `Authorization: Basic abc`, `Authorization: Bearer bad.jwt.token` | `HTTP 401 Unauthorized` en los tres escenarios | `HTTP 401 Unauthorized` (`"Se requiere cabecera..."`, `"Formato de autorización no válido..."`, `"Token de sesión inválido o expirado."`) | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:53 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-18` | Denegación HTTP 403 Forbidden para roles sin permiso eventos_atp:editar (Encargado, Supervisor, Call Center) | Seguridad / RBAC CA-7 | API Live / Service | Crítica | JWT válidos de `encargado@valdivia.cl`, `supervisor@valdivia.cl` y `callcenter@valdivia.cl` | `PATCH /api/eventos-atp/{id}` con `{"nivelAlerta":"ROJA"}` [Header: `Bearer <TOKEN>`] | `HTTP 403 Forbidden` citando explícitamente el permiso `eventos_atp:editar` | `HTTP 403 Forbidden` (`"Acceso denegado. Se requiere el permiso 'eventos_atp:editar' o el rol Administrador para editar Eventos ATP."`) en los 3 roles | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:53 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-19` | Rechazo HTTP 404 Not Found ante Evento ATP inexistente con UUID válido | Manejo de Errores | API Live / Repository | Alta | JWT de Administrador válido | `PATCH /api/eventos-atp/50000000-0000-4000-8000-999999999999` con `{"nivelAlerta":"ROJA"}` | `HTTP 404 Not Found` | `HTTP 404 Not Found` (`"El Evento ATP '50000000-0000-4000-8000-999999999999' no existe en el sistema."`) | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:54 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-20` | Registro de auditoría en PostgreSQL (actualizado_en = CURRENT_TIMESTAMP y actualizado_por_id = usuario.id) | Auditoría BD CA-5 | PostgreSQL / Live | Crítica | Edición y cierre ejecutados por Administrador (`00000000-...0001`) y usuario autorizado (`...0002`) | `SELECT id, codigo, estado, fecha_termino, actualizado_en, actualizado_por_id FROM evento_atp` | `actualizado_en > creado_en` y `actualizado_por_id` igual al UUID del editor autenticado | Verificado en `psql`: `actualizado_en` actualizado al instante de cierre (`2026-12-18 02:54:11.651242+00`) y `actualizado_por_id` exacto (`...0001` y `...0002`) | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:54 | feat(db): agregar auditoria y permiso de edicion de Eventos ATP (H64) |
| `CP-H64-API-21` | Emisión WebSocket evento_atp:actualizado hacia salas admin, encargado, supervisor y mapa (sin broadcast global ni a otras salas) | Tiempo Real / WebSocket CA-6 | Integración Live / Socket.io | Crítica | Clientes conectados a `admin`, `encargado`, `supervisor`, `mapa`, `call-center` y anónimo en modos con y sin Redis | `PATCH /api/eventos-atp/{id}` con `REDIS_URL="redis://localhost:6001"` y con `REDIS_URL=""` | `1` evento `evento_atp:actualizado` por sala objetivo (deduplicado en multi-sala) en ambos modos; `0` en `call-center`/anónimo | En ambos modos (`REDIS_URL=""` y Redis activo) entrega exactamente `1` evento `evento_atp:actualizado` en cada sala objetivo y multi-sala (`0` en `call-center`/anónimo) | APROBADO | 16/12/2026 19:57 | 17/12/2026 23:53 | fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03) |
| `CP-H64-API-22` | Tolerancia a fallos de Socket.io sin revertir la transacción de actualización en BD | Resiliencia | Service / Unit | Alta | Suite `evento-atp.service.test.ts` | Mock de `emitirEventoAtpActualizado` lanzando `Error("socket caído")` | La función resuelve el evento actualizado sin lanzar excepción ni revertir persistencia | Verificado en Vitest (`17/17`): resuelve `{ estado: "FINALIZADO" }` y registra `console.error` | APROBADO | 16/12/2026 19:53 | 17/12/2026 23:52 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-23` | Cierre oficial excluye el evento de filtros activos H60, bloquea nuevas vinculaciones (409) y conserva asociaciones históricas | Integración H60 / Regla | API Live / PostgreSQL | Crítica | Evento `ACTIVO` con incidente `INC-ALFA-06` vinculado vía `POST /vinculos`, luego cerrado a `FINALIZADO` | `GET /api/eventos-atp?estado=ACTIVO&busqueda=ATP-2026-0001`, `POST /vinculos` y `GET /api/eventos-atp/{id}` | Excluido de `?estado=ACTIVO` (`total: 0`), `POST /vinculos` responde `409 Conflict`, y `GET /{id}` conserva `totalVinculados: 1` | `?estado=ACTIVO` retorna `total: 0`; `POST /vinculos` retorna `HTTP 409`; `GET /{id}` conserva `totalVinculados: 1` con `INC-ALFA-06` | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:54 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-24` | Ejecución DDL idempotente y reversible (down y doble up) de migración 103_evento_atp_edicion.ts en PostgreSQL 16 | Integridad BD | Migración / PostgreSQL | Crítica | BD `sgrai_qa_h64_r2` migrada hasta `103_evento_atp_edicion` | `down(db)` y doble `up(db)` sobre `103_evento_atp_edicion.ts` y verificación en `information_schema` y `rol_permiso` | `down` elimina columna, índice y permiso; doble `up` recrea idempotentemente `actualizado_por_id` y `eventos_atp:editar` para `ADMIN` | `down` deja `[]`; doble `up` crea columna y asigna `ADMIN -> eventos_atp:editar` sin error | APROBADO | 16/12/2026 19:55 | 17/12/2026 23:53 | fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03) |
| `CP-H64-API-25` | Serialización transaccional (FOR UPDATE) ante cierre oficial, edición y vinculación H60 concurrentes | Concurrencia / BD | API Live / PostgreSQL | Alta | Evento `ACTIVO` (`ATP-2026-0002`) y 3 peticiones simultáneas vía `Promise.all` | 1 `PATCH` cierre `FINALIZADO` + 1 `PATCH` cambio alerta + 1 `POST /vinculos` concurrentes | Bloqueo `FOR UPDATE` serializa transacciones sin deadlock ni sobreescritura sucia (`200`, `409`, `409` tras cierre) | Resultado observado `[200, 409, 409]`: cierre `FINALIZADO` persiste y las otras dos peticiones rechazan con `409` limpio | APROBADO | 16/12/2026 19:58 | 17/12/2026 23:53 | feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64) |
| `CP-H64-API-26` | Validación estática (tsc --noEmit, ESLint), compilación Next.js, OpenAPI y batería completa Vitest | Regresión / Contrato CI | Suite Completa / OpenAPI | Crítica | Repositorio en rama `feature/h64-editar-evento-atp` y servidor en `:3099` | `npx next typegen && npx tsc --noEmit && npm run lint && npm run build && npm test && npm test -- -t "H64"` + `GET /openapi.json` | 0 errores TS/ESLint, build exitoso, 100% Vitest en verde y `PATCH /api/eventos-atp/{id}` con `BearerAuth` en OpenAPI | `tsc` y `lint` `0` errores; `build` `2.2s`; Vitest `215/215` (`1913/1913`), `-t "H64"` `6/215` (`32/1913`), focalizada `7/7` (`72/72`); OpenAPI completo | APROBADO | 16/12/2026 19:59 | 17/12/2026 23:52 | fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03) |
| `CP-H64-API-27` | Precarga GET /api/eventos-atp/{id} para perfil no administrador autorizado únicamente con eventos_atp:editar | Seguridad / RBAC CA-1/CA-7 | API Live | Media | Usuario `callcenter@valdivia.cl` con permiso `eventos_atp:editar` asignado vía HU-5 sin `eventos_atp:leer` ni `eventos_atp:vincular` | `GET /api/eventos-atp/{id}` [Header: `Bearer <TOKEN_CC>`] | `HTTP 200 OK` permitiendo precargar los datos del Evento ATP en `/gestion/admin/eventos-atp/{id}/editar` | `HTTP 200 OK` retornando detalle completo y delegaciones del Evento ATP para precarga | APROBADO | 16/12/2026 19:58 | 17/12/2026 23:53 | fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03) |

---

## 4. Bloque TSV

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H64-API-01	Desfase de 135 commits frente a origin/develop, conflicto en docs/database/README.md y colisión de migración 100_evento_atp_edicion.ts con 100_cierre_caso_social.ts	Integración / Migraciones	Git / Base de Datos	Alta	Rama feature/h64-editar-evento-atp sincronizada con origin/develop y BD limpia sgrai_qa_h64_r2	git rev-list --count HEAD..origin/develop, git merge-tree --write-tree origin/develop HEAD, npm run db:migrate (001–103)	Rama sincronizada (0 conflictos) y migración H64 renumerada a 103_evento_atp_edicion.ts posterior a 102	0 commits detrás; merge-tree código 0; db:migrate ejecuta 001–103 en orden limpio	CORREGIDO	16/12/2026 19:53	17/12/2026 23:51	fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03)
BUG-H64-API-02	Omisión silenciosa de emisión WebSocket evento_atp:actualizado en servidor compilado Next.js sin Redis (ioInstance vs getSocketServer)	Tiempo Real / WebSocket	Integración Live	Alta	Servidor compilado en :3099 iniciado con REDIS_URL="" y con REDIS_URL="redis://localhost:6001"	PATCH /api/eventos-atp/7a620000-...0001 con {"nombre":"Sistema Frontal Vigente — Prueba Socket Live","nivelAlerta":"ROJA"}	Entrega de 1 evento evento_atp:actualizado en admin, encargado, supervisor y mapa aun sin Redis	Tanto con REDIS_URL="" como con Redis activo entrega exactamente 1 evento en cada sala y multi-sala (0 en call-center/anónimo)	CORREGIDO	16/12/2026 19:56	17/12/2026 23:53	fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03)
BUG-H64-API-03	Brecha RBAC de precarga en GET /api/eventos-atp/{id} para usuario con permiso eventos_atp:editar sin eventos_atp:leer ni eventos_atp:vincular	Seguridad / RBAC	API Live / Service	Media	Rol CALL_CENTER (callcenter@valdivia.cl) con eventos_atp:editar asignado vía HU-5 sin eventos_atp:leer ni eventos_atp:vincular	GET /api/eventos-atp/{id} y PATCH /api/eventos-atp/{id} ({"nivelAlerta":"AMARILLA"}) [Header: Bearer <TOKEN_CC>]	GET /api/eventos-atp/{id} responde HTTP 200 OK habilitando la precarga del formulario de edición (CA-1 + CA-7)	GET /api/eventos-atp/{id} responde HTTP 200 OK con el detalle completo y PATCH responde HTTP 200 OK persistiendo actualizado_por_id	CORREGIDO	16/12/2026 19:58	17/12/2026 23:53	fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03)
CP-H64-API-01	Edición parcial de nombre, descripción, tipo de amenaza y nivel de alerta preservando campos no enviados	Funcional / Edición	API Live	Crítica	Evento ACTIVO (ATP-2026-0001) y JWT de Administrador	PATCH /api/eventos-atp/{id} con {"nombre":"Sistema Frontal Junio 2026 — Alerta Roja","nivelAlerta":"ROJA"} [Header: Bearer <TOKEN_ADM>]	HTTP 200 OK con nombre y nivelAlerta actualizados; codigo, descripcion, tipoAmenaza y fechas intactos	HTTP 200 OK; campos solicitados actualizados, codigo: "ATP-2026-0001" y resto preservado	APROBADO	16/12/2026 19:59	17/12/2026 23:54	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-02	Edición válida de descripción, tipoAmenaza y ventana de fechas estimadas (fechaInicio y fechaTermino)	Funcional / Edición	API Live	Alta	Evento ACTIVO (2026-07-01T10:00Z..2026-07-05T18:00Z) y JWT de Administrador	PATCH /api/eventos-atp/{id} con {"descripcion":"Descripcion actualizada...","tipoAmenaza":"INUNDACION","fechaInicio":"2026-07-02T08:00:00.000Z","fechaTermino":"2026-07-08T20:00:00.000Z"}	HTTP 200 OK con nuevas fechas y tipo de amenaza persistidos	HTTP 200 OK; tipoAmenaza: "INUNDACION", fechaInicio: "2026-07-02T08:00:00.000Z", fechaTermino: "2026-07-08T20:00:00.000Z"	APROBADO	16/12/2026 20:00	—	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-03	Sincronización transaccional por diferencia de delegaciones en evento_atp_delegacion	Funcional / Integridad BD	API Live / PostgreSQL	Alta	Evento ACTIVO vinculado a [DEL_NORTE]	PATCH /api/eventos-atp/{id} con {"delegacionIds":["30000000-...0002","30000000-...0003"]} [Header: Bearer <TOKEN_ADM>]	HTTP 200 OK; tabla puente evento_atp_delegacion reemplaza Norte por Sur y Costa	HTTP 200 OK con [DEL_COSTA, DEL_SUR]; verificación psql confirma exactamente 2 filas (0002, 0003)	APROBADO	16/12/2026 19:59	17/12/2026 23:54	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-04	Limpieza de delegaciones con arreglo vacío estableciendo alcance comunal centralizado	Funcional / Edición	API Live / PostgreSQL	Alta	Evento ACTIVO con delegaciones asociadas	PATCH /api/eventos-atp/{id} con {"delegacionIds":[]} [Header: Bearer <TOKEN_ADM>]	HTTP 200 OK con delegaciones: [] y 0 filas en evento_atp_delegacion	HTTP 200 OK con delegaciones: []; SELECT count(*) FROM evento_atp_delegacion retorna 0	APROBADO	16/12/2026 19:59	17/12/2026 23:54	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-05	Rechazo HTTP 400 ante delegación inexistente sin aplicar mutaciones parciales (atomicidad)	Validación / Atomicidad	API Live / Repository	Alta	Evento ACTIVO vigente en BD	PATCH /api/eventos-atp/{id} con {"delegacionIds":["30000000-0000-4000-8000-999999999999"]}	HTTP 400 Bad Request informando delegación inexistente y sin actualizar el evento	HTTP 400 Bad Request ("Las siguientes delegaciones no existen en el sistema: 30000000-0000-4000-8000-999999999999."); BD intacta	APROBADO	16/12/2026 19:59	17/12/2026 23:53	test(api): cubrir edicion, cierre y auditoria de Eventos ATP (H64)
CP-H64-API-06	Rechazo HTTP 400 ante identificadores de delegación duplicados	Validación	API Live / Schema	Media	Evento ACTIVO y JWT de Administrador	PATCH /api/eventos-atp/{id} con {"delegacionIds":["30000000-...0002","30000000-...0002"]}	HTTP 400 Bad Request rechazando duplicados en delegacionIds	HTTP 400 Bad Request ("Datos de entrada inválidos para editar el Evento ATP.")	APROBADO	16/12/2026 19:58	17/12/2026 23:53	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-07	Cierre oficial válido (ACTIVO -> FINALIZADO) con fechaTermino real >= fechaInicio y caso límite fechaTermino == fechaInicio	Funcional / Borde CA-3/CA-4	API Live	Crítica	Evento ACTIVO con fechaInicio = 2026-06-01T10:00:00.000Z	PATCH con {"estado":"FINALIZADO","fechaTermino":"2026-06-04T19:30:00.000Z"} y caso límite "2026-06-01T10:00:00.000Z"	HTTP 200 OK con estado: "FINALIZADO" y fechaTermino real persistida en ambos casos	Ambos retornan HTTP 200 OK con estado: "FINALIZADO" y fechaTermino real exacta	APROBADO	16/12/2026 19:59	17/12/2026 23:54	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-08	Rechazo HTTP 400 al intentar finalizar (estado=FINALIZADO) omitiendo fechaTermino real	Validación CA-4	API Live / Schema	Crítica	Evento ACTIVO y JWT de Administrador	PATCH /api/eventos-atp/{id} con {"estado":"FINALIZADO"}	HTTP 400 Bad Request con error en campo fechaTermino exigiendo fecha real	HTTP 400 Bad Request (campo: "fechaTermino", "Debe ingresar la fecha y hora real de término para finalizar el evento")	APROBADO	16/12/2026 19:59	17/12/2026 23:53	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-09	Rechazo HTTP 400 por fechaTermino anterior a fechaInicio cuando ambas fechas vienen en el payload y ante fecha calendario inválida	Validación / Borde	API Live / Schema	Alta	Evento ACTIVO y JWT de Administrador	{"fechaInicio":"2026-06-10T10:00Z","fechaTermino":"2026-06-05T10:00Z"} y {"fechaTermino":"2026-02-29T10:00"}	HTTP 400 Bad Request rechazando rango invertido y fecha inexistente sin rollover	HTTP 400 Bad Request en ambos payloads	APROBADO	16/12/2026 19:58	17/12/2026 23:53	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-10	Validación cruzada de fechas en edición parcial (solo fechaTermino < inicio actual o solo fechaInicio > término actual)	Validación / Borde	API Live / Repository	Alta	Evento ACTIVO (2026-06-01T10:00Z..2026-06-05T18:00Z)	{"fechaTermino":"2026-05-30T10:00:00.000Z"} y {"fechaInicio":"2026-06-10T10:00:00.000Z"}	HTTP 400 Bad Request validando contra las fechas persistidas en BD	HTTP 400 Bad Request ("La fecha y hora de término debe ser mayor o igual a la fecha y hora de inicio.") en ambos	APROBADO	16/12/2026 19:59	17/12/2026 23:53	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-11	Bloqueo HTTP 409 EVENTO_ATP_NO_EDITABLE al editar o intentar reabrir un evento FINALIZADO	Regla de Negocio / Estados	API Live	Crítica	Evento en estado FINALIZADO	PATCH /api/eventos-atp/{id} con {"nombre":"Intento post cierre"} y {"estado":"ACTIVO"}	HTTP 409 Conflict con codigo: "EVENTO_ATP_NO_EDITABLE"	HTTP 409 Conflict ({"statusCode":409,"error":"Conflict","codigo":"EVENTO_ATP_NO_EDITABLE","message":"No es posible editar un Evento ATP en estado FINALIZADO."})	APROBADO	16/12/2026 19:59	17/12/2026 23:54	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-12	Bloqueo HTTP 409 EVENTO_ATP_NO_EDITABLE al intentar editar un evento en estado legado CANCELADO	Regla de Negocio / Estados	API Live	Alta	Evento en BD con estado = 'CANCELADO'	PATCH /api/eventos-atp/{cancelId} con {"nivelAlerta":"ROJA"}	HTTP 409 Conflict con codigo: "EVENTO_ATP_NO_EDITABLE"	HTTP 409 Conflict ("codigo":"EVENTO_ATP_NO_EDITABLE", "No es posible editar un Evento ATP en estado CANCELADO.")	APROBADO	16/12/2026 19:59	17/12/2026 23:54	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-13	Rechazo HTTP 400 al enviar estado=CANCELADO en payload de edición	Validación / Estados	API Live / Schema	Alta	Evento ACTIVO y JWT de Administrador	PATCH /api/eventos-atp/{id} con {"estado":"CANCELADO"}	HTTP 400 Bad Request rechazando estado no admitido en H64	HTTP 400 Bad Request ("Datos de entrada inválidos para editar el Evento ATP.")	APROBADO	16/12/2026 19:58	17/12/2026 23:53	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-14	Inmutabilidad del campo codigo y rechazo estricto de propiedades desconocidas	Validación / Contrato	API Live / Schema	Alta	Evento ACTIVO y JWT de Administrador	{"codigo":"ATP-2026-9999","nombre":"Cambio"} y {"campoExtra":"x"}	HTTP 400 Bad Request rechazando codigo y llaves no permitidas por .strict()	HTTP 400 Bad Request ("Unrecognized key: \"codigo\"" y "Unrecognized key: \"campoExtra\"")	APROBADO	16/12/2026 19:59	17/12/2026 23:53	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-15	Rechazo HTTP 400 ante identificador de ruta no UUID	Validación	API Live / Route	Alta	JWT de Administrador válido	PATCH /api/eventos-atp/no-uuid con {"nivelAlerta":"ROJA"}	HTTP 400 Bad Request indicando UUID inválido	HTTP 400 Bad Request ("El identificador del Evento ATP proporcionado no es un UUID válido.")	APROBADO	16/12/2026 19:58	17/12/2026 23:53	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-16	Rechazo HTTP 400 ante JSON malformado, arreglo JSON o cuerpo objeto vacío {}	Validación	API Live / Route	Alta	Evento ACTIVO y JWT de Administrador	{broken, [] y {}	HTTP 400 Bad Request en los tres payloads	HTTP 400 Bad Request ("El cuerpo de la solicitud (payload JSON) es requerido." y "Datos de entrada inválidos...")	APROBADO	16/12/2026 19:58	17/12/2026 23:53	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-17	Rechazo HTTP 401 Unauthorized sin cabecera Bearer, con esquema Basic o con JWT inválido	Seguridad / Auth	API Live / Route	Crítica	Endpoint PATCH /api/eventos-atp/{id} activo	Sin Authorization, Authorization: Basic abc, Authorization: Bearer bad.jwt.token	HTTP 401 Unauthorized en los tres escenarios	HTTP 401 Unauthorized ("Se requiere cabecera...", "Formato de autorización no válido...", "Token de sesión inválido o expirado.")	APROBADO	16/12/2026 19:59	17/12/2026 23:53	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-18	Denegación HTTP 403 Forbidden para roles sin permiso eventos_atp:editar (Encargado, Supervisor, Call Center)	Seguridad / RBAC CA-7	API Live / Service	Crítica	JWT válidos de encargado@valdivia.cl, supervisor@valdivia.cl y callcenter@valdivia.cl	PATCH /api/eventos-atp/{id} con {"nivelAlerta":"ROJA"} [Header: Bearer <TOKEN>]	HTTP 403 Forbidden citando explícitamente el permiso eventos_atp:editar	HTTP 403 Forbidden ("Acceso denegado. Se requiere el permiso 'eventos_atp:editar' o el rol Administrador para editar Eventos ATP.") en los 3 roles	APROBADO	16/12/2026 19:59	17/12/2026 23:53	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-19	Rechazo HTTP 404 Not Found ante Evento ATP inexistente con UUID válido	Manejo de Errores	API Live / Repository	Alta	JWT de Administrador válido	PATCH /api/eventos-atp/50000000-0000-4000-8000-999999999999 con {"nivelAlerta":"ROJA"}	HTTP 404 Not Found	HTTP 404 Not Found ("El Evento ATP '50000000-0000-4000-8000-999999999999' no existe en el sistema.")	APROBADO	16/12/2026 19:59	17/12/2026 23:54	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-20	Registro de auditoría en PostgreSQL (actualizado_en = CURRENT_TIMESTAMP y actualizado_por_id = usuario.id)	Auditoría BD CA-5	PostgreSQL / Live	Crítica	Edición y cierre ejecutados por Administrador (00000000-...0001) y usuario autorizado (...0002)	SELECT id, codigo, estado, fecha_termino, actualizado_en, actualizado_por_id FROM evento_atp	actualizado_en > creado_en y actualizado_por_id igual al UUID del editor autenticado	Verificado en psql: actualizado_en actualizado al instante de cierre (2026-12-18 02:54:11.651242+00) y actualizado_por_id exacto (...0001 y ...0002)	APROBADO	16/12/2026 19:59	17/12/2026 23:54	feat(db): agregar auditoria y permiso de edicion de Eventos ATP (H64)
CP-H64-API-21	Emisión WebSocket evento_atp:actualizado hacia salas admin, encargado, supervisor y mapa (sin broadcast global ni a otras salas)	Tiempo Real / WebSocket CA-6	Integración Live / Socket.io	Crítica	Clientes conectados a admin, encargado, supervisor, mapa, call-center y anónimo en modos con y sin Redis	PATCH /api/eventos-atp/{id} con REDIS_URL="redis://localhost:6001" y con REDIS_URL=""	1 evento evento_atp:actualizado por sala objetivo (deduplicado en multi-sala) en ambos modos; 0 en call-center/anónimo	En ambos modos (REDIS_URL="" y Redis activo) entrega exactamente 1 evento evento_atp:actualizado en cada sala objetivo y multi-sala (0 en call-center/anónimo)	APROBADO	16/12/2026 19:57	17/12/2026 23:53	fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03)
CP-H64-API-22	Tolerancia a fallos de Socket.io sin revertir la transacción de actualización en BD	Resiliencia	Service / Unit	Alta	Suite evento-atp.service.test.ts	Mock de emitirEventoAtpActualizado lanzando Error("socket caído")	La función resuelve el evento actualizado sin lanzar excepción ni revertir persistencia	Verificado en Vitest (17/17): resuelve { estado: "FINALIZADO" } y registra console.error	APROBADO	16/12/2026 19:53	17/12/2026 23:52	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-23	Cierre oficial excluye el evento de filtros activos H60, bloquea nuevas vinculaciones (409) y conserva asociaciones históricas	Integración H60 / Regla	API Live / PostgreSQL	Crítica	Evento ACTIVO con incidente INC-ALFA-06 vinculado vía POST /vinculos, luego cerrado a FINALIZADO	GET /api/eventos-atp?estado=ACTIVO&busqueda=ATP-2026-0001, POST /vinculos y GET /api/eventos-atp/{id}	Excluido de ?estado=ACTIVO (total: 0), POST /vinculos responde 409 Conflict, y GET /{id} conserva totalVinculados: 1	?estado=ACTIVO retorna total: 0; POST /vinculos retorna HTTP 409; GET /{id} conserva totalVinculados: 1 con INC-ALFA-06	APROBADO	16/12/2026 19:59	17/12/2026 23:54	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-24	Ejecución DDL idempotente y reversible (down y doble up) de migración 103_evento_atp_edicion.ts en PostgreSQL 16	Integridad BD	Migración / PostgreSQL	Crítica	BD sgrai_qa_h64_r2 migrada hasta 103_evento_atp_edicion	down(db) y doble up(db) sobre 103_evento_atp_edicion.ts y verificación en information_schema y rol_permiso	down elimina columna, índice y permiso; doble up recrea idempotentemente actualizado_por_id y eventos_atp:editar para ADMIN	down deja []; doble up crea columna y asigna ADMIN -> eventos_atp:editar sin error	APROBADO	16/12/2026 19:55	17/12/2026 23:53	fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03)
CP-H64-API-25	Serialización transaccional (FOR UPDATE) ante cierre oficial, edición y vinculación H60 concurrentes	Concurrencia / BD	API Live / PostgreSQL	Alta	Evento ACTIVO (ATP-2026-0002) y 3 peticiones simultáneas vía Promise.all	1 PATCH cierre FINALIZADO + 1 PATCH cambio alerta + 1 POST /vinculos concurrentes	Bloqueo FOR UPDATE serializa transacciones sin deadlock ni sobreescritura sucia (200, 409, 409 tras cierre)	Resultado observado [200, 409, 409]: cierre FINALIZADO persiste y las otras dos peticiones rechazan con 409 limpio	APROBADO	16/12/2026 19:58	17/12/2026 23:53	feat(api): implementar edicion transaccional y cierre de Eventos ATP (H64)
CP-H64-API-26	Validación estática (tsc --noEmit, ESLint), compilación Next.js, OpenAPI y batería completa Vitest	Regresión / Contrato CI	Suite Completa / OpenAPI	Crítica	Repositorio en rama feature/h64-editar-evento-atp y servidor en :3099	npx next typegen && npx tsc --noEmit && npm run lint && npm run build && npm test && npm test -- -t "H64" + GET /openapi.json	0 errores TS/ESLint, build exitoso, 100% Vitest en verde y PATCH /api/eventos-atp/{id} con BearerAuth en OpenAPI	tsc y lint 0 errores; build 2.2s; Vitest 215/215 (1913/1913), -t "H64" 6/215 (32/1913), focalizada 7/7 (72/72); OpenAPI completo	APROBADO	16/12/2026 19:59	17/12/2026 23:52	fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03)
CP-H64-API-27	Precarga GET /api/eventos-atp/{id} para perfil no administrador autorizado únicamente con eventos_atp:editar	Seguridad / RBAC CA-1/CA-7	API Live	Media	Usuario callcenter@valdivia.cl con permiso eventos_atp:editar asignado vía HU-5 sin eventos_atp:leer ni eventos_atp:vincular	GET /api/eventos-atp/{id} [Header: Bearer <TOKEN_CC>]	HTTP 200 OK permitiendo precargar los datos del Evento ATP en /gestion/admin/eventos-atp/{id}/editar	HTTP 200 OK retornando detalle completo y delegaciones del Evento ATP para precarga	APROBADO	16/12/2026 19:58	17/12/2026 23:53	fix(eventos-atp): resolver observaciones QA H64 y renumerar migración a 103 (BUG-H64-API-01..03)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables

### 5.1 Verificación Estática, Compilación y Suites Automatizadas (Vitest)

```bash
# 1. Generación de tipos de ruta Next.js, chequeo TypeScript estricto y análisis ESLint
npx next typegen && npx tsc --noEmit && npm run lint
# Salida observada:
# ✓ Types generated successfully
# (0 errores tsc, 0 errores ESLint, código de salida 0)

# 2. Compilación de producción Next.js
npm run build
# Salida observada:
# ✓ Compiled successfully in 2.2s
# ✓ Finished TypeScript in 13.5s
# ✓ Generating static pages using 15 workers (39/39) in 160ms

# 3. Ejecución focalizada de H64 + contrato OpenAPI
npx vitest run \
  src/lib/db/migrations/__tests__/103_evento_atp_edicion.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.schema.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.edicion.repository.test.ts \
  "src/app/api/eventos-atp/[id]/__tests__/route.test.ts" \
  src/lib/socket/__tests__/evento-atp.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
# Salida observada:
# Test Files  7 passed (7)
#      Tests  72 passed (72)

# 4. Ejecución filtrada por H64 en Vitest
npm test -- -t "H64"
# Salida observada:
# Test Files  6 passed | 209 skipped (215)
#      Tests  32 passed | 1881 skipped (1913)

# 5. Suite completa del repositorio
npm test
# Salida observada:
# Test Files  215 passed (215)
#      Tests  1913 passed (1913)
```

### 5.2 Verificación Gitflow, Base Limpia, Migración `103`, Reversibilidad y Permisos en PostgreSQL 16

```bash
# 1. Auditoría de sincronización frente a origin/develop (BUG-H64-API-01)
git rev-list --count HEAD..origin/develop
# Salida observada: 0

git merge-tree --write-tree origin/develop HEAD
# Salida observada: 00c29d1434070705b5f9c89c41b994c02f58c754 (código 0, 0 conflictos)

# 2. Creación de base limpia aislada, migraciones (001 a 103) y semillas
docker exec grupo1_postgres psql -U sgrai -d postgres -c "CREATE DATABASE sgrai_qa_h64_r2 TEMPLATE template_postgis;"
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h64_r2" npm run db:migrate
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h64_r2" npm run db:seed

# 3. Verificación de reversibilidad (down) e idempotencia (doble up) de 103_evento_atp_edicion
DATABASE_URL="postgresql://sgrai:sgrai_dev@localhost:5001/sgrai_qa_h64_r2" npx tsx -e '
import { db } from "./src/lib/db";
import { sql } from "kysely";
import * as mig103 from "./src/lib/db/migrations/103_evento_atp_edicion";
async function main() {
  await mig103.down(db);
  const colAfterDown = await sql`SELECT column_name FROM information_schema.columns WHERE table_name = '\''evento_atp'\'' AND column_name = '\''actualizado_por_id'\''`.execute(db);
  const permAfterDown = await db.selectFrom("permiso").select("id").where("codigo", "=", "eventos_atp:editar").execute();
  await mig103.up(db);
  await mig103.up(db);
  const colAfterUp = await sql`SELECT column_name FROM information_schema.columns WHERE table_name = '\''evento_atp'\'' AND column_name = '\''actualizado_por_id'\''`.execute(db);
  const rpAfterUp = await db.selectFrom("rol_permiso as rp").innerJoin("permiso as p","p.id","rp.permiso_id").innerJoin("rol as r","r.id","rp.rol_id").where("p.codigo","=","eventos_atp:editar").select(["r.codigo as rol","p.codigo as permiso"]).execute();
  console.log(JSON.stringify({ colAfterDown: colAfterDown.rows, permAfterDown, colAfterUp: colAfterUp.rows, rpAfterUp }));
  await db.destroy();
}
main().catch((e) => { console.error(e); process.exit(1); });'
# Salida observada:
# {"colAfterDown":[],"permAfterDown":[],"colAfterUp":[{"column_name":"actualizado_por_id"}],"rpAfterUp":[{"rol":"ADMIN","permiso":"eventos_atp:editar"}]}

# 4. Verificación SQL de rol_permiso para eventos_atp%
docker exec grupo1_postgres psql -U sgrai -d sgrai_qa_h64_r2 -c "
  SELECT r.codigo AS rol, p.codigo AS permiso
  FROM rol_permiso rp
  JOIN rol r ON r.id = rp.rol_id
  JOIN permiso p ON p.id = rp.permiso_id
  WHERE p.codigo LIKE 'eventos_atp%'
  ORDER BY p.codigo, r.codigo;"
```

**Salida SQL Observada:**
```text
    rol     |       permiso
------------+----------------------
 ADMIN      | eventos_atp:crear
 ADMIN      | eventos_atp:editar
 ADMIN      | eventos_atp:leer
 ENCARGADO  | eventos_atp:leer
 SUPERVISOR | eventos_atp:leer
 ADMIN      | eventos_atp:vincular
 ENCARGADO  | eventos_atp:vincular
(7 rows)
```

### 5.3 Pruebas HTTP Replicables mediante `cURL` (Servidor en `http://127.0.0.1:3099`)

#### Obtención de Tokens de Sesión y Evento de Prueba
```bash
TOKEN_ADMIN=$(curl -s -X POST http://127.0.0.1:3099/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"admin@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.data.token)')

TOKEN_ENC=$(curl -s -X POST http://127.0.0.1:3099/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.data.token)')

EVENTO_ID=$(curl -s -X POST http://127.0.0.1:3099/api/eventos-atp \
  -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"nombre":"Evento QA H64 Replicable","descripcion":"Evento de prueba funcional y cierre oficial H64.","tipoAmenaza":"METEOROLOGICA","nivelAlerta":"VERDE","fechaInicio":"2026-06-01T10:00:00.000Z","fechaTermino":"2026-06-05T18:00:00.000Z","delegacionIds":["30000000-0000-4000-8000-000000000001"]}' \
  | node -e 'const d=JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.data.id)')
```

#### Caso A: Seguridad (`401` / `403`) y Validaciones de Contrato (`400` / `404`)
```bash
# 1. Sin autenticación (CP-H64-API-17)
curl -s -i -X PATCH "http://127.0.0.1:3099/api/eventos-atp/$EVENTO_ID" \
  -H "Content-Type: application/json" \
  -d '{"nivelAlerta":"ROJA"}'

# 2. Encargado sin permiso eventos_atp:editar (CP-H64-API-18)
curl -s -i -X PATCH "http://127.0.0.1:3099/api/eventos-atp/$EVENTO_ID" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"nivelAlerta":"ROJA"}'

# 3. Código inmutable (CP-H64-API-14)
curl -s -i -X PATCH "http://127.0.0.1:3099/api/eventos-atp/$EVENTO_ID" \
  -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"codigo":"ATP-2026-9999","nombre":"Cambio"}'

# 4. Cierre sin fecha real de término (CP-H64-API-08)
curl -s -i -X PATCH "http://127.0.0.1:3099/api/eventos-atp/$EVENTO_ID" \
  -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"estado":"FINALIZADO"}'

# 5. Edición parcial con fechaTermino anterior al inicio actual (CP-H64-API-10)
curl -s -i -X PATCH "http://127.0.0.1:3099/api/eventos-atp/$EVENTO_ID" \
  -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"fechaTermino":"2026-05-30T10:00:00.000Z"}'

# 6. Delegación inexistente (CP-H64-API-05)
curl -s -i -X PATCH "http://127.0.0.1:3099/api/eventos-atp/$EVENTO_ID" \
  -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"delegacionIds":["30000000-0000-4000-8000-999999999999"]}'

# 7. Evento inexistente (CP-H64-API-19)
curl -s -i -X PATCH "http://127.0.0.1:3099/api/eventos-atp/50000000-0000-4000-8000-999999999999" \
  -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"nivelAlerta":"ROJA"}'
```
**Respuestas HTTP/JSON Obtenidas:**
* Sin token: `HTTP/1.1 401 Unauthorized` -> `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}`
* Encargado sin permiso: `HTTP/1.1 403 Forbidden` -> `{"message":"Acceso denegado. Se requiere el permiso 'eventos_atp:editar' o el rol Administrador para editar Eventos ATP."}`
* Código inmutable: `HTTP/1.1 400 Bad Request` -> `{"message":"Datos de entrada inválidos para editar el Evento ATP.","errors":[{"campo":"","mensaje":"Unrecognized key: \"codigo\""}]}`
* Cierre sin fecha real: `HTTP/1.1 400 Bad Request` -> `{"message":"Datos de entrada inválidos para editar el Evento ATP.","errors":[{"campo":"fechaTermino","mensaje":"Debe ingresar la fecha y hora real de término para finalizar el evento"}]}`
* Término anterior al inicio actual: `HTTP/1.1 400 Bad Request` -> `{"message":"La fecha y hora de término debe ser mayor o igual a la fecha y hora de inicio."}`
* Delegación inexistente: `HTTP/1.1 400 Bad Request` -> `{"message":"Las siguientes delegaciones no existen en el sistema: 30000000-0000-4000-8000-999999999999."}`
* Evento inexistente: `HTTP/1.1 404 Not Found` -> `{"message":"El Evento ATP '50000000-0000-4000-8000-999999999999' no existe en el sistema."}`

#### Caso B: Edición Parcial, Sincronización de Delegaciones, Cierre Oficial y Reglas de Solo Lectura / H60 (`CP-H64-API-01`, `03`, `04`, `07`, `11`, `20`, `23`)
```bash
# 1. Edición parcial + reemplazo de delegaciones
curl -s -i -X PATCH "http://127.0.0.1:3099/api/eventos-atp/$EVENTO_ID" \
  -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"nombre":"Sistema Frontal Junio 2026 — Alerta Roja","nivelAlerta":"ROJA","delegacionIds":["30000000-0000-4000-8000-000000000002","30000000-0000-4000-8000-000000000003"]}'

# 2. Limpieza de delegaciones (alcance comunal centralizado)
curl -s -i -X PATCH "http://127.0.0.1:3099/api/eventos-atp/$EVENTO_ID" \
  -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"delegacionIds":[]}'

# 3. Cierre oficial ACTIVO -> FINALIZADO con fecha real de término
curl -s -i -X PATCH "http://127.0.0.1:3099/api/eventos-atp/$EVENTO_ID" \
  -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"estado":"FINALIZADO","fechaTermino":"2026-06-04T19:30:00.000Z"}'

# 4. Verificación SQL de auditoría posterior al cierre
docker exec grupo1_postgres psql -U sgrai -d sgrai_qa_h64_r2 -c \
  "SELECT id, codigo, estado, fecha_termino, actualizado_en, actualizado_por_id FROM evento_atp WHERE id = '$EVENTO_ID';"

# 5. Intento de edición posterior al cierre (409) y vinculación H60 sobre evento finalizado (409)
curl -s -i -X PATCH "http://127.0.0.1:3099/api/eventos-atp/$EVENTO_ID" \
  -H "Authorization: Bearer $TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"nombre":"Intento post cierre"}'

curl -s -i -X POST "http://127.0.0.1:3099/api/eventos-atp/$EVENTO_ID/vinculos" \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"incidenteIds":["46010000-0000-4000-8000-000000000006"]}'
```
**Respuestas HTTP/JSON y Salida SQL Obtenidas:**
```http
HTTP/1.1 200 OK
content-type: application/json

{
  "message": "Evento ATP actualizado exitosamente.",
  "data": {
    "id": "157d02ec-00d2-4274-8500-9df57a63c9be",
    "codigo": "ATP-2026-0001",
    "nombre": "Sistema Frontal Junio 2026 — Alerta Roja",
    "descripcion": "Evento de prueba funcional y cierre oficial H64.",
    "tipoAmenaza": "METEOROLOGICA",
    "nivelAlerta": "ROJA",
    "fechaInicio": "2026-06-01T10:00:00.000Z",
    "fechaTermino": "2026-06-04T19:30:00.000Z",
    "estado": "FINALIZADO",
    "delegaciones": [],
    "creadoPorId": "00000000-0000-4000-8000-000000000001",
    "creadoEn": "2026-12-18T02:54:11.448Z",
    "actualizadoEn": "2026-12-18T02:54:11.651Z"
  }
}
```
```text
                  id                  |    codigo     |   estado   |     fecha_termino      |        actualizado_en         |          actualizado_por_id          
--------------------------------------+---------------+------------+------------------------+-------------------------------+--------------------------------------
 157d02ec-00d2-4274-8500-9df57a63c9be | ATP-2026-0001 | FINALIZADO | 2026-06-04 19:30:00+00 | 2026-12-18 02:54:11.651242+00 | 00000000-0000-4000-8000-000000000001
```
```http
# Edición posterior al cierre -> HTTP/1.1 409 Conflict
{"statusCode":409,"error":"Conflict","codigo":"EVENTO_ATP_NO_EDITABLE","message":"No es posible editar un Evento ATP en estado FINALIZADO."}

# Nueva vinculación H60 sobre evento finalizado -> HTTP/1.1 409 Conflict
{"message":"El Evento ATP 'ATP-2026-0001' se encuentra en estado FINALIZADO y no admite nuevas vinculaciones."}
```

#### Caso C: Verificación en Vivo de Emisión WebSocket (`BUG-H64-API-02`) y Precarga RBAC (`BUG-H64-API-03`)
* **WebSocket en memoria (`REDIS_URL=""`) y con Redis (`REDIS_URL="redis://localhost:6001"`):**
  * Clientes conectados a `admin`, `encargado`, `supervisor`, `mapa` y cliente multi-sala suscrito a las 4 salas recibieron cada uno `1` evento `evento_atp:actualizado` tras `PATCH /api/eventos-atp/7a620000-0000-4000-8000-000000000001` (`200 OK`); cliente en `call-center` y cliente anónimo recibieron `0` eventos (`join` anónimo a `admin` rechazado con `ok: false`).
* **Precarga RBAC con `eventos_atp:editar` sin `eventos_atp:leer` ni `eventos_atp:vincular`:**
  * `GET /api/eventos-atp/{id}` con `TOKEN_CC` (rol `CALL_CENTER` tras asignarle `eventos_atp:editar`): **`HTTP 200 OK`** (`"Evento ATP obtenido exitosamente."`); `PATCH /api/eventos-atp/{id}`: **`HTTP 200 OK`** con `actualizado_por_id = 00000000-0000-4000-8000-000000000002`.

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Cobertura en `sgrai-api` | Casos / Defectos Asociados | Estado QA |
|---|---|---|:---:|
| **CA-1:** Formulario de edición precargado con la información actual del Evento ATP en `/gestion/admin/eventos-atp/{id}/editar` | La vista pertenece a `sgrai-web`; `GET /api/eventos-atp/{id}` provee la precarga y delegaciones autorizando `eventos_atp:leer`, `eventos_atp:vincular`, `eventos_atp:editar` o rol Administrador | `CP-H64-API-27`, `BUG-H64-API-03` | **Aplica a `sgrai-web` (Contrato API Cumplido)** |
| **CA-2:** Permite modificar nombre, descripción, tipo de amenaza, nivel de alerta, fechas estimadas y delegaciones municipales involucradas | `PATCH /api/eventos-atp/{id}` permite edición parcial/total, valida delegaciones activas y sincroniza `evento_atp_delegacion` por diferencia en transacción | `CP-H64-API-01` a `06`, `CP-H64-API-09`, `CP-H64-API-10`, `CP-H64-API-14` | **CUMPLIDO EN API** |
| **CA-3:** Permite realizar la transición de estado de `ACTIVO` a `FINALIZADO` de forma explícita | Solo admite `ACTIVO → FINALIZADO`; eventos `FINALIZADO` o `CANCELADO` rechazan edición/reapertura con `409 EVENTO_ATP_NO_EDITABLE`; el cierre conserva vínculos históricos y bloquea nuevas vinculaciones H60 | `CP-H64-API-07`, `CP-H64-API-11` a `13`, `CP-H64-API-23`, `CP-H64-API-25` | **CUMPLIDO EN API** |
| **CA-4:** Si el evento se marca como `FINALIZADO`, exigir obligatoriamente `fecha_termino` real y validar que sea posterior o igual a `fecha_inicio` | Validado en `ActualizarEventoAtpInputSchema` (`superRefine`) y en `actualizarEventoAtpRepo` fusionando fechas parciales contra BD | `CP-H64-API-07` a `10` | **CUMPLIDO EN API** |
| **CA-5:** Cada edición registra auditoría en BD (`actualizado_en = CURRENT_TIMESTAMP`, `actualizado_por_id = usuario.id`) | Migración `103_evento_atp_edicion.ts` incorpora `actualizado_por_id` y `actualizarEventoAtpRepo` actualiza ambos campos en cada edición | `CP-H64-API-20`, `CP-H64-API-24`, `BUG-H64-API-01` | **CUMPLIDO EN API** |
| **CA-6:** El backend emite el evento WebSocket `evento_atp:actualizado` hacia las salas `admin`, `encargado`, `supervisor` y `mapa` | `emitirEventoAtpActualizado` resuelve `getSocketServer()` y emite en una llamada multi-sala sin broadcast global, operando tanto en memoria sin Redis como con Redis Pub/Sub | `CP-H64-API-21`, `CP-H64-API-22`, `BUG-H64-API-02` | **CUMPLIDO EN API** |
| **CA-7:** El endpoint `PATCH /api/eventos-atp/{id}` requiere el permiso RBAC `eventos_atp:editar` | `actualizarEventoAtpService` exige `eventos_atp:editar` (o rol `Administrador`), retornando `401` sin sesión y `403` sin permiso | `CP-H64-API-17`, `CP-H64-API-18`, `CP-H64-API-24` | **CUMPLIDO EN API** |

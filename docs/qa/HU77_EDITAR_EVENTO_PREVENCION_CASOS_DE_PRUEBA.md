# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-77 — Editar Evento de Prevención Activo (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP / Prevención (`sgrai-api` — `PATCH /api/eventos-atp/prevencion/{id}`).  
> **Historia de Usuario:** HU-77 — *"Como Encargado Quiero modificar las tareas planificadas, fechas y recursos asignados a un evento de prevención activo. Para ajustar las labores de mitigación ante alertas meteorológicas inminentes o cambios en la prioridad territorial."*  
> **Desarrollador Asignado:** `MayraCarrillo`  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript 5 + Kysely + PostgreSQL 16 + PostGIS + Zod 4 + Socket.io + Redis 7 + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/H77-editar-evento-prevencion`  
> **Commits Evaluados en la Rama (Conventional Commits):**  
> * `feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)`  
> * `merge: sincronizar origin/develop en feature/H77-editar-evento-prevencion`  
> * `docs(qa): documentar casos de prueba`  
> * `Merge remote-tracking branch 'origin/develop' into feature/H77-editar-evento-prevencion`  
> * `fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)`  
> * `fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)`  
> * `Merge remote-tracking branch 'origin/feature/H77-editar-evento-prevencion' into feature/H77-editar-evento-prevencion`  
> * `Merge remote-tracking branch 'origin/develop' into feature/H77-editar-evento-prevencion`  
> **Entorno de Pruebas:** Local (Docker PostgreSQL 16 + PostGIS + Redis 7 / Node.js / Servidor API en `http://localhost:3001`)  
> **Fecha de Auditoría Inicial:** 02/12/2026 21:20  
> **Fecha de Primer Re-Test:** 05/12/2026 21:08  
> **Fecha de Re-Test Final:** 07/12/2026 15:05  
> **Estado de Certificación:** 🟢 **APROBADO EN RE-TEST FINAL — 5 Defectos Corregidos y Verificados / 100.0% Casos Conformes (`22/22`)**

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se completó el segundo ciclo de verificación (**Re-Test Final — `07/12/2026`**) sobre la rama `feature/H77-editar-evento-prevencion`, tras la incorporación del commit `fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)` y la sincronización con `origin/develop`.

La verificación en profundidad incluyó ejecución de migraciones Kysely (`npm run db:migrate`), compilación de tipos (`next typegen && tsc --noEmit`), análisis estático (`npm run lint`), ejecución completa de la suite Vitest (`147` archivos / `1488` tests), auditoría de concurrencia ACID real en PostgreSQL 16 (`Promise.all`), validación del modelo de inventario híbrido (`cantidad_inventario`, `cantidad_en_uso`, `es_individual`, `estado`, `mision_id`), verificación en vivo mediante cliente WebSocket conectado a Socket.io e inspección del contrato `/openapi.json`.

Los **3 defectos bloqueantes pendientes del ciclo anterior (`BUG-H77-API-01`, `BUG-H77-API-02` y `BUG-H77-API-04`)** —junto a los ya subsanados **`BUG-H77-API-03`** y **`BUG-H77-API-05`**— quedaron **100% corregidos y validados en ambiente en vivo**, restableciéndose íntegramente el cumplimiento de los criterios de aceptación aplicables al backend (`CA-1` a `CA-5`). El endpoint se encuentra certificado como apto para su integración a `develop`.

### Métricas Consolidadas de Calidad

| Métrica de Calidad | Auditoría Inicial (02/12/2026) | Primer Re-Test (05/12/2026) | Re-Test Final (07/12/2026) | Observaciones Técnicas |
|---|:---:|:---:|:---:|---|
| **Total de Casos de Prueba en Matriz** | **22** | **22** | **22** | 5 Defectos (`BUG-H77-API-01` a `05`) + 17 Casos Funcionales, RBAC, Validación, Contrato y Suite (`CP-H77-API-01` a `17`) |
| **Casos Aprobados (`APROBADO`)** | **17** | **10** | **17** | Recuperados los 7 casos funcionales, de stock, límites Zod, `404` de recurso y contrato OpenAPI |
| **Defectos Corregidos (`CORREGIDO`)** | **0** | **2** | **5** | `BUG-H77-API-01` a `05` cerrados y verificados en vivo |
| **Defectos Abiertos (`ABIERTO`)** | **5** | **3** | **0** | Sin defectos abiertos |
| **Casos Fallidos (`FALLIDO`)** | **0** | **7** | **0** | Sin casos fallidos ni regresiones pendientes |
| **Tasa de Aprobación Global (`APROBADO` + `CORREGIDO`)** | **77.3%** | **54.5%** | **100.0%** | **22/22 casos conformes**; apto para integración a `develop` |
| **Suite Automatizada Vitest (Focalizada `H77`)** | **1 archivo / 11 tests** | **2 archivos / 12 tests** | **2 archivos / 16 tests** | `npm test -- -t "H77"` (`16 passed \| 1472 skipped (1488)` en `147` archivos) |
| **Suite Directa Prevención + 081 + OpenAPI + Socket** | **3 archivos / 30 tests** | **6 archivos / 47 tests** | **6 archivos / 54 tests** | Incluye pruebas unitarias de inventario híbrido, `EN_MANTENCION`, `es_individual` y Socket.io |
| **Suite Completa del Repositorio (Vitest)** | **84 archivos / 950 tests** | **131 archivos / 1340 tests** | **147 archivos / 1488 tests** | `npm test` 100% verde (`147 passed`, `1488 passed`) |
| **Chequeo de Tipos y Linter (`tsc` / `lint`)** | **0 errores** | **0 errores** | **0 errores** | `npx next typegen && npx tsc --noEmit && npm run lint` y `npm run db:migrate` exit `0` |
| **Sincronización Git frente a `origin/develop`** | 🔴 **217 commits detrás** | 🟢 **Sincronizado** | 🟢 **0 commits detrás** | Rama al día con `origin/develop` (`0	8` en `git rev-list --left-right --count`) |

---

## 2. Registro Técnico de Defectos

### `BUG-H77-API-01`: Ausencia de Bloqueo Pesimista `FOR UPDATE` Efectivo en `PATCH` y Regresión de Edición de `recursos`
* **Severidad:** **CRÍTICA** (Concurrencia ACID / Cumplimiento Funcional CA-2).
* **Estado en Re-Test Final:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST (`07/12/2026`)**.
* **Commit de Corrección:** `fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)`
* **Verificación de Cierre:**
  * `EditarEventoPrevencionInputSchema` (`src/modules/eventos-atp/evento-prevencion.schema.ts:381-395`) restauró `recursos: z.array(ItemRecursoPrevencionSchema).optional()` dentro del esquema y del refinamiento `.refine(...)`.
  * `editarEventoPrevencionService` (`src/modules/eventos-atp/evento-prevencion.service.ts:731-803`) invoca `repo.obtenerRecursosParaBloqueo(trx, recursoIds)` con `.orderBy("id", "asc").forUpdate()` dentro de la transacción `db.transaction()`.
  * **Prueba de Concurrencia Real en Vivo (`8` peticiones `Promise.all` contra PostgreSQL 16):** Con stock `cantidad_inventario = 5, cantidad_en_uso = 0, cantidad_minima = 1` y `8` eventos solicitando `cantidad: 4` simultáneamente, el servidor respondió **`1` x `200 OK` y `7` x `409 Conflict` (0 errores `HTTP 500`)**, dejando en BD `{ estado: "BAJO_STOCK", cantidad_inventario: 5, cantidad_en_uso: 4 }`.

---

### `BUG-H77-API-02`: Código Obsoleto (`descontarStockRecurso`/`devolverStockRecurso`) y Gestión Híbrida de Inventario (`es_individual`, `EN_MANTENCION`, `NO_DISPONIBLE`, `recurso.estado`)
* **Severidad:** **CRÍTICA** (Integridad Logística / Reglas de Negocio).
* **Estado en Re-Test Final:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST (`07/12/2026`)**.
* **Commit de Corrección:** `fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)`
* **Verificación de Cierre:**
  * Se eliminaron las funciones obsoletas `descontarStockRecurso` y `devolverStockRecurso` de `src/modules/eventos-atp/evento-prevencion.repository.ts`, incorporándose `actualizarRecursoIndividualDisponible` (líneas 757–776) junto a `actualizarRecursoGranelUso` (líneas 690–734) y `actualizarRecursoIndividualAsignado` (líneas 736–755).
  * En `src/modules/eventos-atp/evento-prevencion.service.ts` (`validarEdicionRecursosPrevencion`, líneas 153–212) y `src/app/api/eventos-atp/prevencion/[id]/route.ts` (líneas 180–194), verificado en vivo:
    * Recurso en `EN_MANTENCION` (`delta > 0`) -> **`409 Conflict`**: `"El recurso \"QA Generador Mant H77\" se encuentra en mantención y no puede ser asignado."`
    * Recurso en `NO_DISPONIBLE` (`delta > 0`) -> **`409 Conflict`**: `"El recurso \"QA Motobomba NoDisp H77\" no se encuentra disponible."`
    * Activo `es_individual` ya `ASIGNADO` (`delta > 0`) -> **`409 Conflict`**: `"El activo individual \"QA Drone Asig H77\" ya se encuentra asignado a otra misión u operación activa."`
    * Activo `es_individual` con `cantidad: 2` -> **`400 Bad Request`**: `"El activo individual o vehículo \"QA Camioneta Ind H77\" solo admite una cantidad asignada de 1 unidad."`
    * Asignación de activo `es_individual` (`cantidad: 1`) preserva `cantidad_inventario = 1` y actualiza `cantidad_en_uso = 1, estado = 'ASIGNADO'`; su posterior remoción restaura `cantidad_en_uso = 0, estado = 'DISPONIBLE'`.
    * Consumibles ajustan `cantidad_en_uso` y recalculan `recurso.estado` (`20/20 -> NO_DISPONIBLE`, `19/20 con min=2 -> BAJO_STOCK`, `0/20 -> DISPONIBLE`), preservando `mision_id` en `evento_prevencion_recurso`.

---

### `BUG-H77-API-03`: Colisión de Prefijo de Migración `072_`, Archivo Residual `035_` y Desfase Frente a `origin/develop` (`EN_EJECUCION` y `GET /{id}`)
* **Severidad:** **CRÍTICA** (Base de Datos / Integración GitFlow / Contrato de Estados).
* **Estado en Re-Test Final:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST (`07/12/2026`)**.
* **Commit de Corrección:** `fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)`
* **Verificación de Cierre:**
  * Rama sincronizada al día con `origin/develop` (`0` commits detrás), migración canónica `081_evento_prevencion_edicion_auditoria.ts` validada con su prueba unitaria y `npm run db:migrate` exitoso (`exit 0`).
  * `GET /api/eventos-atp/prevencion?estado=EN_EJECUCION`, `PATCH` sobre eventos `EN_EJECUCION` y `GET /api/eventos-atp/prevencion/{id}` retornan `200 OK`; `src/lib/openapi/index.ts` (línea 2543) y `docs/api/eventos-atp.md` (líneas 1344 y 1921) alineados a `PLANIFICADA o EN_EJECUCION`.

---

### `BUG-H77-API-04`: Broadcast Global en Socket.io (`ioInstance.emit`), Salas en Redis Pub/Sub y Emisión de `emitirRecursoActualizado`
* **Severidad:** **ALTA** (Seguridad en Tiempo Real / Socket.io / Redis Pub/Sub).
* **Estado en Re-Test Final:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST (`07/12/2026`)**.
* **Commit de Corrección:** `fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)`
* **Verificación de Cierre:**
  * `emitirEventoPrevencionActualizado` utiliza `emitirEventoASalas` con tipado estricto en `ServerToClientEvents` (`socket-rooms.test.ts` aprobado).
  * `editarEventoPrevencionService` (líneas 890–894) invoca `emitirRecursoActualizado(recurso)` después del commit transaccional para cada recurso cuyo stock o estado haya cambiado (`construirPayloadRecursoSocket`).
  * **Evidencia en Vivo (Cliente WebSocket Engine.IO v4 autenticado en `"sala:encargados"`):** Al ejecutar las ediciones con cambios de recursos, el cliente recibió tanto `"prevencion:actualizada"` como `"recurso:actualizado"` con los valores actualizados (`estado`, `cantidadEnUso`, `cantidadInventario`), sin emitir notificaciones de recursos cuando se omitió `recursos`.

---

### `BUG-H77-API-05`: Mensaje `403 Forbidden` Genérico, Offset ISO 8601 (`-03:00`), Misiones Históricas `RECHAZADA` y Pruebas OpenAPI
* **Severidad:** **MEDIA** (Seguridad RBAC / Contrato HTTP / Integridad Histórica).
* **Estado en Re-Test Final:** 🟢 **CORREGIDO Y VERIFICADO EN RE-TEST (`07/12/2026`)**.
* **Commit de Corrección:** `fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)`
* **Verificación de Cierre:**
  * `SUPERVISOR` y `CALL_CENTER` reciben `403 Forbidden`: `{"message":"Acceso denegado. Se requiere el permiso 'prevencion:eventos:crear'."}`.
  * Fechas con offset `-03:00` (`"2026-11-26T20:00:00-03:00"`) retornan `200 OK` normalizado en UTC (`"2026-11-26T23:00:00.000Z"`).
  * Misión histórica `MIS-QA-7700` (`RECHAZADA`) se mantiene inalterada mientras `MIS-QA-7701` (`DESPACHADA`) se sincroniza con los nuevos datos; `src/app/openapi.json/__tests__/route.test.ts` cubre `PATCH /api/eventos-atp/prevencion/{id}`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H77-API-01` | Bloqueo pesimista `FOR UPDATE` efectivo en `obtenerRecursosParaBloqueo` serializando peticiones concurrentes sin `HTTP 500` | Concurrencia / ACID | Repository / Service / API Live | Crítica | `8` eventos `PLANIFICADA` activos y recurso consumible con `cantidad_inventario = 5, en_uso = 0, minima = 1` | `Promise.all` con `8` peticiones `PATCH /api/eventos-atp/prevencion/{id}` solicitando `cantidad: 4` | `1` petición `200 OK` y `7` peticiones `409 Conflict`, cero `500` y `cantidad_en_uso = 4` | Verificado en vivo: `1` x `200 OK`, `7` x `409 Conflict`, `0` x `500`; BD `{ estado: "BAJO_STOCK", inv: 5, en_uso: 4 }` | CORREGIDO | 02/12/2026 21:17 | 07/12/2026 15:04 | fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77) |
| `BUG-H77-API-02` | Validación logística e inventario híbrido en `PATCH`: bloqueo `EN_MANTENCION`/`NO_DISPONIBLE`, activos `es_individual`, recálculo de `estado` y eliminación de código muerto | Integridad Logística / Reglas de Negocio | Service / Repository / BD | Crítica | Recursos `EN_MANTENCION`, `NO_DISPONIBLE`, `ASIGNADO`, `es_individual = true` (`DISPONIBLE`) y consumible con `minima = 2` | `PATCH` asignando cada escenario y transicionando consumibles (`20 -> 19 -> 0`) e individuales (`cantidad: 2` / `1` / `[]`) | `409` en no disponibles/asignados, `400` en individual > `1`, `cantidad_inventario` intacto en `es_individual` y recálculo exacto de `estado` | Verificado en vivo y en código: `409`/`400` exactos, `es_individual` alterna `ASIGNADO`/`DISPONIBLE` sin tocar `inventario`, consumibles recalculan `NO_DISPONIBLE`/`BAJO_STOCK`/`DISPONIBLE` | CORREGIDO | 02/12/2026 21:17 | 07/12/2026 15:04 | fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77) |
| `BUG-H77-API-03` | Colisión de prefijo `072_` en migraciones, residual `035_` y sincronización con `origin/develop` (`EN_EJECUCION` y `GET /{id}`) | Integración GitFlow / BD | Migraciones / Schema / API Live | Crítica | Rama `feature/H77-editar-evento-prevencion` actualizada con `origin/develop` y evento `PREV-2026-9001` (`EN_EJECUCION`) | `git rev-list --left-right --count origin/develop...HEAD`, `npm run db:migrate` y `GET ?estado=EN_EJECUCION` | Rama sin atraso (`0` detrás), migración canónica `081_` con test/docs y soporte de `EN_EJECUCION` y `GET /{id}` | `0` commits detrás de `origin/develop`, `db:migrate` exit `0`, `081_` única activa, `GET ?estado=EN_EJECUCION` y `PATCH` retornan `200 OK` | CORREGIDO | 02/12/2026 21:19 | 07/12/2026 15:04 | fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77) |
| `BUG-H77-API-04` | Emisión multi-sala segura de `prevencion:actualizada` y emisión real de `recurso:actualizado` (`emitirRecursoActualizado`) tras editar recursos | Seguridad / Tiempo Real | Socket.io / Service | Alta | Cliente WebSocket Socket.io autenticado (`ENCARGADO`) unido a sala `"sala:encargados"` | Ejecución de `PATCH` con modificación de recursos y observación de tramas WebSocket entrantes | Recepción de `"prevencion:actualizada"` y `"recurso:actualizado"` con inventario actualizado sin broadcast global | Cliente WebSocket recibió ambos eventos (`prevencion:actualizada` y `recurso:actualizado`) con `estado`, `cantidadEnUso` y `cantidadInventario` exactos | CORREGIDO | 02/12/2026 21:17 | 07/12/2026 15:04 | fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77) |
| `BUG-H77-API-05` | Mensaje `403` específico (`prevencion:eventos:crear`), ISO 8601 con offset `-03:00`, preservación de misiones `RECHAZADA` y test OpenAPI para `PATCH` | RBAC / Contrato / Integridad | Route / Schema / Repo / Test | Media | `supervisor@valdivia.cl`, `callcenter@valdivia.cl` y evento con misión `RECHAZADA` más misión `DESPACHADA` | `PATCH` con `SUPERVISOR`/`CALL_CENTER`, `fechaEstimadaFin: "2026-11-26T20:00:00-03:00"`, cambio de título/prioridad y `openapi.json/__tests__/route.test.ts` | `403` citando `'prevencion:eventos:crear'`, offset `-03:00` en `200 OK`, `MIS-QA-7700` intacta y test OpenAPI verde | Verificado en vivo: `403` exacto, `-03:00` persiste `23:00:00.000Z`, `MIS-QA-7700` intacta (`BAJA`, `RECHAZADA`) y suite OpenAPI aprobada | CORREGIDO | 02/12/2026 21:17 | 07/12/2026 15:04 | fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77) |
| `CP-H77-API-01` | Edición exitosa (`200 OK`) de evento activo modificando `nombre`, `descripcion`, `prioridad`, `fechaEstimadaFin` y `recursos` (CA-1, CA-2) | Funcional | API / E2E Local | Crítica | Evento de prevención activo con recurso A (`cantidadAsignada: 5`) y usuario `ENCARGADO` autenticado con JWT | `PATCH /api/eventos-atp/prevencion/{id}` con `nombre`, `descripcion`, `prioridad`, `fechaEstimadaFin` (`-03:00`) y `recursos: [{A, 8}, {B, 3}, {Ind, 1}]` | `HTTP 200 OK` actualizando todos los campos solicitados y retornando `recursos` actualizado (`A=8, B=3, Ind=1`) | `HTTP 200 OK` con entidad actualizada, `fechaEstimadaFin: "2026-11-26T23:00:00.000Z"` y `recursos` (`A=8, B=3, Ind=1`) | APROBADO | 02/12/2026 21:17 | 07/12/2026 15:04 | fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77) |
| `CP-H77-API-02` | Edición exitosa (`200 OK`) de evento de prevención activo en estado `EN_EJECUCION` (alineado con `origin/develop`) (CA-1, CA-2) | Funcional | API / E2E Local | Crítica | Evento de prevención activo en estado `EN_EJECUCION` | `PATCH /api/eventos-atp/prevencion/{id}` actualizando `nombre`, `descripcion`, `prioridad`, `fechaEstimadaFin` y `recursos` | `HTTP 200 OK` actualizando el evento y conservando estado `EN_EJECUCION` | `HTTP 200 OK` retornando `estado: "EN_EJECUCION"` y reflejando cambios en BD y Socket.io | APROBADO | 02/12/2026 21:17 | 07/12/2026 15:04 | fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77) |
| `CP-H77-API-03` | Registro automático de auditoría en PostgreSQL (`actualizado_por_id` y `actualizado_en`) al editar con `ENCARGADO` y `ADMIN` (CA-4) | Auditoría / Persistencia | API / PostgreSQL | Crítica | Evento activo editado sucesivamente por `encargado@valdivia.cl` (`...0003`) y `admin@valdivia.cl` (`...0001`) | `PATCH` con JWT de `encargado` seguido de `PATCH` con JWT de `admin`, verificando `actualizadoPorId` | `actualizado_por_id` refleja el UUID del último editor y `actualizado_en` se actualiza | `actualizadoPorId` cambia de `...0003` (`S1`) a `...0001` (`S2`), con migración `081_` aplicada | APROBADO | 02/12/2026 21:17 | 07/12/2026 15:04 | fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77) |
| `CP-H77-API-04` | Reasignación diferencial de recursos: incremento (`delta > 0`), reducción (`delta < 0`), agotamiento y preservación de `mision_id` (CA-2) | Funcional / Lógica de Stock | Service / BD | Crítica | Recurso A (`inv=20, en_uso=5, min=2`), B libre (`inv=10, en_uso=0`) e individual (`inv=1, en_uso=0`) | 1) `[{A,8},{B,3},{Ind,1}]`<br>2) `[{A,20}]` (agota A y libera B/Ind)<br>3) `[{A,19}]` (`BAJO_STOCK`) | Ajuste transaccional en `cantidad_en_uso`, estados `ASIGNADO`/`NO_DISPONIBLE`/`BAJO_STOCK`/`DISPONIBLE` y conservación de `mision_id` | Verificado en PostgreSQL: `A` `en_uso` pasa `8 -> 20 (NO_DISPONIBLE) -> 19 (BAJO_STOCK)`; `B` e `Ind` vuelven a `0 (DISPONIBLE)` y `epr.mision_id` se conserva | APROBADO | 02/12/2026 21:17 | 07/12/2026 15:04 | fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77) |
| `CP-H77-API-05` | Desvinculación total enviando únicamente `{"recursos": []}` y preservación de asignaciones al omitir `recursos` (CA-2) | Funcional / Borde | Service / BD | Alta | Evento con recursos asignados (`A=8, B=3, Ind=1` y luego `A=19`) | 1) `PATCH` omitiendo `recursos` (`{"descripcion":...,"fechaEstimadaFin":null}`)<br>2) `PATCH` enviando `{"recursos": []}` | 1) Mantiene `A=8, B=3, Ind=1`<br>2) Devuelve `en_uso=0`, `estado="DISPONIBLE"` y retorna `recursos: []` | Paso 1 conserva intactos `A=8, B=3, Ind=1`; paso 2 retorna `200 OK` con `recursos: []` y BD `en_uso: 0, estado: "DISPONIBLE"` | APROBADO | 02/12/2026 21:17 | 07/12/2026 15:04 | fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77) |
| `CP-H77-API-06` | Limpieza explícita de fecha estimada mediante `fechaEstimadaFin: null` persistiendo `NULL` en PostgreSQL (CA-2) | Funcional / Borde | Schema / BD | Media | Evento activo con `fecha_estimada_fin` poblada previamente | `PATCH /api/eventos-atp/prevencion/{id}` con `{"descripcion": ..., "fechaEstimadaFin": null}` | `HTTP 200 OK` con `data.fechaEstimadaFin: null` | Retorna `HTTP 200 OK` con `fechaEstimadaFin: null` persistido en base de datos | APROBADO | 02/12/2026 21:17 | 07/12/2026 15:04 | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-07` | Sincronización de `nombre`, `descripcion` y `prioridad` con misión activa `DESPACHADA` sin alterar misión `RECHAZADA` y consulta `GET /{id}` | Integración | Repository / API Live | Alta | Evento activo con misión `RECHAZADA` (`MIS-QA-7700`) y misión `DESPACHADA` (`MIS-QA-7701`) | `PATCH` actualizando `nombre`, `descripcion` y `prioridad`, seguido de consulta BD en tabla `mision` | Solo `MIS-QA-7701` refleja nuevos valores (`Limpieza colectores Retest2`, `CRITICA`) y `MIS-QA-7700` queda intacta | Verificado en PostgreSQL: `MIS-QA-7701` actualizada a `CRITICA`, `MIS-QA-7700` (`RECHAZADA`, `BAJA`) intacta | APROBADO | 02/12/2026 21:17 | 07/12/2026 15:04 | fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77) |
| `CP-H77-API-08` | Bloqueo con `HTTP 409 Conflict` cuando el evento se encuentra en estado `COMPLETADA` o `CANCELADA` (CA-3) | Regla de Negocio / Estado | Service / API Live | Crítica | Eventos `81000000-...-0003` (`COMPLETADA`) y `81000000-...-0004` (`CANCELADA`) | `PATCH /api/eventos-atp/prevencion/{id}` con JWT de `ENCARGADO` y descripción válida | `HTTP 409 Conflict` indicando imposibilidad de edición en estado `COMPLETADA` o `CANCELADA` | `HTTP 409 Conflict` en ambos casos (`"No es posible editar el evento de prevención en estado COMPLETADA."` / `CANCELADA`) | APROBADO | 02/12/2026 21:16 | 07/12/2026 15:04 | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-09` | Bloqueo con `HTTP 409 Conflict` cuando el evento se encuentra desactivado (`activo = false`, `eliminado_en IS NULL`) | Regla de Negocio / Baja Lógica | Service / API Live | Alta | Evento con `activo = false` y `eliminado_en IS NULL` | `PATCH /api/eventos-atp/prevencion/{id}` con JWT de `ENCARGADO` | `HTTP 409 Conflict` bloqueando edición sobre evento desactivado | `HTTP 409 Conflict`: `"No es posible editar el evento de prevención \"QA Inactivo\" porque se encuentra desactivado del sistema."` | APROBADO | 02/12/2026 21:17 | 07/12/2026 15:04 | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-10` | Bloqueo con `HTTP 409 Conflict` cuando el incremento solicitado supera el stock disponible (con reversión transaccional atómica) | Validación / ACID | Service / API Live | Crítica | Recurso A con `inv=20, en_uso=5` (`disponible=15`) asignado con `cantidad=5` | `PATCH` solicitando `recursos: [{recursoId: A, cantidad: 999}]` | `HTTP 409 Conflict` detallando solicitado adicional (`994`) vs disponible (`15`) sin mutar BD | `HTTP 409 Conflict`: `"Stock insuficiente para el recurso \"QA Sacos H77\". Solicitado adicional: 994, Disponible: 15."` | APROBADO | 02/12/2026 21:17 | 07/12/2026 15:04 | fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77) |
| `CP-H77-API-11` | Autenticación JWT estricta (`401 Unauthorized`): sin cabecera, bypass `x-user-id`, token inválido y usuario inactivo (`activo = false`) | Seguridad / Auth | AuthGuard / API Live | Crítica | Endpoint protegido y suite `route.test.ts` | `PATCH` sin `Authorization`, con solo `x-user-id`, con `Bearer token.invalido.qa` y prueba unitaria de cuenta inactiva | `HTTP 401 Unauthorized` en todos los escenarios | `HTTP 401 Unauthorized` verificados en vivo (`Se requiere cabecera...` / `Token de sesión inválido o expirado.`) y en `route.test.ts` | APROBADO | 02/12/2026 21:17 | 07/12/2026 15:04 | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-12` | Control de acceso RBAC exigiendo permiso `prevencion:eventos:crear` (`200 OK` para `ENCARGADO`/`ADMIN` y `403` para `SUPERVISOR`/`CALL_CENTER`) (CA-5) | Seguridad / RBAC | Route / Auth / API Live | Crítica | Usuarios `encargado@valdivia.cl`, `admin@valdivia.cl`, `supervisor@valdivia.cl` y `callcenter@valdivia.cl` | `PATCH /api/eventos-atp/prevencion/{id}` con JWT de cada perfil | `200 OK` para `ENCARGADO`/`ADMIN`; `403 Forbidden` citando `'prevencion:eventos:crear'` para `SUPERVISOR`/`CALL_CENTER` | `ENCARGADO`/`ADMIN` acceden con `200 OK`; `SUPERVISOR` y `CALL_CENTER` retornan `403`: `"Acceso denegado. Se requiere el permiso 'prevencion:eventos:crear'."` | APROBADO | 02/12/2026 21:16 | 07/12/2026 15:04 | fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77) |
| `CP-H77-API-13` | Rechazo `400 Bad Request` ante parámetro `id` no UUID, cuerpo JSON malformado y cuerpo vacío `{}` | Validación / HTTP | Route / Schema / API Live | Alta | Usuario autenticado con permiso `prevencion:eventos:crear` | `PATCH` con `id="id-no-uuid"`, body `"{json-roto"` y body `"{}"` | `HTTP 400 Bad Request` con errores estructurados en los 3 casos | Verificado en vivo: los 3 escenarios retornaron `HTTP 400 Bad Request` con mensajes exactos incluyendo `recursos` | APROBADO | 02/12/2026 21:16 | 07/12/2026 15:04 | feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77) |
| `CP-H77-API-14` | Validación de límites Zod (`400 Bad Request`): `descripcion` < 5 con `.trim()`, `cantidad <= 0`, `es_individual` > 1 y fecha `2026-02-30` | Validación / Límite | Schema / API Live | Alta | Usuario autenticado con permiso `prevencion:eventos:crear` | `PATCH` con `descripcion: "   ab   "`, `fechaEstimadaFin: "2026-02-30T10:00:00.000Z"`, `cantidad: 0` y activo individual con `cantidad: 2` | `HTTP 400 Bad Request` reportando errores por campo y regla de negocio | Todos los payloads inválidos fueron rechazados con `HTTP 400 Bad Request` (`recursos.0.cantidad`, `descripcion`, `fechaEstimadaFin`, `es_individual`) | APROBADO | 02/12/2026 21:20 | 07/12/2026 15:04 | fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77) |
| `CP-H77-API-15` | Respuesta `404 Not Found` ante UUID de evento inexistente, evento eliminado (`eliminado_en IS NOT NULL`) o `recursoId` inexistente | Robustez / DAL | Repository / API Live | Alta | UUID inexistente, evento con `eliminado_en` no nulo y `recursoId` ausente en `recurso` | `PATCH` hacia UUID inexistente, hacia evento eliminado y enviando `recursoId` inexistente | `HTTP 404 Not Found` en los 3 casos sin mutar inventario | Los 3 escenarios retornaron `HTTP 404 Not Found` en vivo con mensajes específicos | APROBADO | 02/12/2026 21:17 | 07/12/2026 15:04 | fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77) |
| `CP-H77-API-16` | Coherencia de contrato `PATCH /api/eventos-atp/prevencion/{id}` en `GET /openapi.json` y `docs/api/eventos-atp.md` | Contrato / Documentación | OpenAPI / Docs | Alta | Servidor local en `:3001` y archivo `docs/api/eventos-atp.md` | Consulta `GET http://localhost:3001/openapi.json` e inspección de `src/lib/openapi/index.ts` y `docs/api/eventos-atp.md` | `EditarEventoPrevencionInput` con las 5 propiedades (incluida `recursos`), descripción `EN_EJECUCION` y docs sincronizadas | Verificado en vivo en `/openapi.json`: expone `["nombre","descripcion","prioridad","fechaEstimadaFin","recursos"]`, ruta `GET/{id}` y `EN_EJECUCION` | APROBADO | 02/12/2026 21:13 | 07/12/2026 15:04 | fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77) |
| `CP-H77-API-17` | Ejecución de suite Vitest completa (`147/147` archivos, `1488/1488` tests), `tsc --noEmit`, `npm run lint` y `npm run db:migrate` | Regresión / Calidad | Suite Completa / CI | Alta | Entorno Node.js, Vitest 3.2.7, TypeScript 5, ESLint 9 y PostgreSQL 16 | `npm run db:migrate`, `npx next typegen && npx tsc --noEmit && npm run lint`, `npm test -- -t "H77"`, suite de 6 archivos y `npm test` | 100% de pruebas aprobadas, migraciones limpias y 0 errores de tipos o linter | `147/147` archivos (`1488/1488` pass), `16/16` `H77` pass, `54/54` en 6 archivos clave, `0` errores `tsc`/`eslint` y `db:migrate` exit `0` | APROBADO | 02/12/2026 21:18 | 07/12/2026 15:03 | fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77) |

---

## 4. Bloque TSV Consolidado

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H77-API-01	Bloqueo pesimista FOR UPDATE efectivo en obtenerRecursosParaBloqueo serializando peticiones concurrentes sin HTTP 500	Concurrencia / ACID	Repository / Service / API Live	Crítica	8 eventos PLANIFICADA activos y recurso consumible con cantidad_inventario = 5, en_uso = 0, minima = 1	Promise.all con 8 peticiones PATCH /api/eventos-atp/prevencion/{id} solicitando cantidad: 4	1 petición 200 OK y 7 peticiones 409 Conflict, cero 500 y cantidad_en_uso = 4	Verificado en vivo: 1 x 200 OK, 7 x 409 Conflict, 0 x 500; BD { estado: "BAJO_STOCK", inv: 5, en_uso: 4 }	CORREGIDO	02/12/2026 21:17	07/12/2026 15:04	fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)
BUG-H77-API-02	Validación logística e inventario híbrido en PATCH: bloqueo EN_MANTENCION/NO_DISPONIBLE, activos es_individual, recálculo de estado y eliminación de código muerto	Integridad Logística / Reglas de Negocio	Service / Repository / BD	Crítica	Recursos EN_MANTENCION, NO_DISPONIBLE, ASIGNADO, es_individual = true (DISPONIBLE) y consumible con minima = 2	PATCH asignando cada escenario y transicionando consumibles (20 -> 19 -> 0) e individuales (cantidad: 2 / 1 / [])	409 en no disponibles/asignados, 400 en individual > 1, cantidad_inventario intacto en es_individual y recálculo exacto de estado	Verificado en vivo y en código: 409/400 exactos, es_individual alterna ASIGNADO/DISPONIBLE sin tocar inventario, consumibles recalculan NO_DISPONIBLE/BAJO_STOCK/DISPONIBLE	CORREGIDO	02/12/2026 21:17	07/12/2026 15:04	fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)
BUG-H77-API-03	Colisión de prefijo 072_ en migraciones, residual 035_ y sincronización con origin/develop (EN_EJECUCION y GET /{id})	Integración GitFlow / BD	Migraciones / Schema / API Live	Crítica	Rama feature/H77-editar-evento-prevencion actualizada con origin/develop y evento PREV-2026-9001 (EN_EJECUCION)	git rev-list --left-right --count origin/develop...HEAD, npm run db:migrate y GET ?estado=EN_EJECUCION	Rama sin atraso (0 detrás), migración canónica 081_ con test/docs y soporte de EN_EJECUCION y GET /{id}	0 commits detrás de origin/develop, db:migrate exit 0, 081_ única activa, GET ?estado=EN_EJECUCION y PATCH retornan 200 OK	CORREGIDO	02/12/2026 21:19	07/12/2026 15:04	fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)
BUG-H77-API-04	Emisión multi-sala segura de prevencion:actualizada y emisión real de recurso:actualizado (emitirRecursoActualizado) tras editar recursos	Seguridad / Tiempo Real	Socket.io / Service	Alta	Cliente WebSocket Socket.io autenticado (ENCARGADO) unido a sala "sala:encargados"	Ejecución de PATCH con modificación de recursos y observación de tramas WebSocket entrantes	Recepción de "prevencion:actualizada" y "recurso:actualizado" con inventario actualizado sin broadcast global	Cliente WebSocket recibió ambos eventos (prevencion:actualizada y recurso:actualizado) con estado, cantidadEnUso y cantidadInventario exactos	CORREGIDO	02/12/2026 21:17	07/12/2026 15:04	fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)
BUG-H77-API-05	Mensaje 403 específico (prevencion:eventos:crear), ISO 8601 con offset -03:00, preservación de misiones RECHAZADA y test OpenAPI para PATCH	RBAC / Contrato / Integridad	Route / Schema / Repo / Test	Media	supervisor@valdivia.cl, callcenter@valdivia.cl y evento con misión RECHAZADA más misión DESPACHADA	PATCH con SUPERVISOR/CALL_CENTER, fechaEstimadaFin: "2026-11-26T20:00:00-03:00", cambio de título/prioridad y openapi.json/__tests__/route.test.ts	403 citando 'prevencion:eventos:crear', offset -03:00 en 200 OK, MIS-QA-7700 intacta y test OpenAPI verde	Verificado en vivo: 403 exacto, -03:00 persiste 23:00:00.000Z, MIS-QA-7700 intacta (BAJA, RECHAZADA) y suite OpenAPI aprobada	CORREGIDO	02/12/2026 21:17	07/12/2026 15:04	fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)
CP-H77-API-01	Edición exitosa (200 OK) de evento activo modificando nombre, descripcion, prioridad, fechaEstimadaFin y recursos (CA-1, CA-2)	Funcional	API / E2E Local	Crítica	Evento de prevención activo con recurso A (cantidadAsignada: 5) y usuario ENCARGADO autenticado con JWT	PATCH /api/eventos-atp/prevencion/{id} con nombre, descripcion, prioridad, fechaEstimadaFin (-03:00) y recursos: [{A, 8}, {B, 3}, {Ind, 1}]	HTTP 200 OK actualizando todos los campos solicitados y retornando recursos actualizado (A=8, B=3, Ind=1)	HTTP 200 OK con entidad actualizada, fechaEstimadaFin: "2026-11-26T23:00:00.000Z" y recursos (A=8, B=3, Ind=1)	APROBADO	02/12/2026 21:17	07/12/2026 15:04	fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)
CP-H77-API-02	Edición exitosa (200 OK) de evento de prevención activo en estado EN_EJECUCION (alineado con origin/develop) (CA-1, CA-2)	Funcional	API / E2E Local	Crítica	Evento de prevención activo en estado EN_EJECUCION	PATCH /api/eventos-atp/prevencion/{id} actualizando nombre, descripcion, prioridad, fechaEstimadaFin y recursos	HTTP 200 OK actualizando el evento y conservando estado EN_EJECUCION	HTTP 200 OK retornando estado: "EN_EJECUCION" y reflejando cambios en BD y Socket.io	APROBADO	02/12/2026 21:17	07/12/2026 15:04	fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)
CP-H77-API-03	Registro automático de auditoría en PostgreSQL (actualizado_por_id y actualizado_en) al editar con ENCARGADO y ADMIN (CA-4)	Auditoría / Persistencia	API / PostgreSQL	Crítica	Evento activo editado sucesivamente por encargado@valdivia.cl (...0003) y admin@valdivia.cl (...0001)	PATCH con JWT de encargado seguido de PATCH con JWT de admin, verificando actualizadoPorId	actualizado_por_id refleja el UUID del último editor y actualizado_en se actualiza	actualizadoPorId cambia de ...0003 (S1) a ...0001 (S2), con migración 081_ aplicada	APROBADO	02/12/2026 21:17	07/12/2026 15:04	fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)
CP-H77-API-04	Reasignación diferencial de recursos: incremento (delta > 0), reducción (delta < 0), agotamiento y preservación de mision_id (CA-2)	Funcional / Lógica de Stock	Service / BD	Crítica	Recurso A (inv=20, en_uso=5, min=2), B libre (inv=10, en_uso=0) e individual (inv=1, en_uso=0)	1) [{A,8},{B,3},{Ind,1}]; 2) [{A,20}] (agota A y libera B/Ind); 3) [{A,19}] (BAJO_STOCK)	Ajuste transaccional en cantidad_en_uso, estados ASIGNADO/NO_DISPONIBLE/BAJO_STOCK/DISPONIBLE y conservación de mision_id	Verificado en PostgreSQL: A en_uso pasa 8 -> 20 (NO_DISPONIBLE) -> 19 (BAJO_STOCK); B e Ind vuelven a 0 (DISPONIBLE) y epr.mision_id se conserva	APROBADO	02/12/2026 21:17	07/12/2026 15:04	fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)
CP-H77-API-05	Desvinculación total enviando únicamente {"recursos": []} y preservación de asignaciones al omitir recursos (CA-2)	Funcional / Borde	Service / BD	Alta	Evento con recursos asignados (A=8, B=3, Ind=1 y luego A=19)	1) PATCH omitiendo recursos ({"descripcion":...,"fechaEstimadaFin":null}); 2) PATCH enviando {"recursos": []}	1) Mantiene A=8, B=3, Ind=1; 2) Devuelve en_uso=0, estado="DISPONIBLE" y retorna recursos: []	Paso 1 conserva intactos A=8, B=3, Ind=1; paso 2 retorna 200 OK con recursos: [] y BD en_uso: 0, estado: "DISPONIBLE"	APROBADO	02/12/2026 21:17	07/12/2026 15:04	fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)
CP-H77-API-06	Limpieza explícita de fecha estimada mediante fechaEstimadaFin: null persistiendo NULL en PostgreSQL (CA-2)	Funcional / Borde	Schema / BD	Media	Evento activo con fecha_estimada_fin poblada previamente	PATCH /api/eventos-atp/prevencion/{id} con {"descripcion": ..., "fechaEstimadaFin": null}	HTTP 200 OK con data.fechaEstimadaFin: null	Retorna HTTP 200 OK con fechaEstimadaFin: null persistido en base de datos	APROBADO	02/12/2026 21:17	07/12/2026 15:04	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-07	Sincronización de nombre, descripcion y prioridad con misión activa DESPACHADA sin alterar misión RECHAZADA y consulta GET /{id}	Integración	Repository / API Live	Alta	Evento activo con misión RECHAZADA (MIS-QA-7700) y misión DESPACHADA (MIS-QA-7701)	PATCH actualizando nombre, descripcion y prioridad, seguido de consulta BD en tabla mision	Solo MIS-QA-7701 refleja nuevos valores (Limpieza colectores Retest2, CRITICA) y MIS-QA-7700 queda intacta	Verificado en PostgreSQL: MIS-QA-7701 actualizada a CRITICA, MIS-QA-7700 (RECHAZADA, BAJA) intacta	APROBADO	02/12/2026 21:17	07/12/2026 15:04	fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)
CP-H77-API-08	Bloqueo con HTTP 409 Conflict cuando el evento se encuentra en estado COMPLETADA o CANCELADA (CA-3)	Regla de Negocio / Estado	Service / API Live	Crítica	Eventos 81000000-...-0003 (COMPLETADA) y 81000000-...-0004 (CANCELADA)	PATCH /api/eventos-atp/prevencion/{id} con JWT de ENCARGADO y descripción válida	HTTP 409 Conflict indicando imposibilidad de edición en estado COMPLETADA o CANCELADA	HTTP 409 Conflict en ambos casos ("No es posible editar el evento de prevención en estado COMPLETADA." / CANCELADA)	APROBADO	02/12/2026 21:16	07/12/2026 15:04	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-09	Bloqueo con HTTP 409 Conflict cuando el evento se encuentra desactivado (activo = false, eliminado_en IS NULL)	Regla de Negocio / Baja Lógica	Service / API Live	Alta	Evento con activo = false y eliminado_en IS NULL	PATCH /api/eventos-atp/prevencion/{id} con JWT de ENCARGADO	HTTP 409 Conflict bloqueando edición sobre evento desactivado	HTTP 409 Conflict: "No es posible editar el evento de prevención \"QA Inactivo\" porque se encuentra desactivado del sistema."	APROBADO	02/12/2026 21:17	07/12/2026 15:04	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-10	Bloqueo con HTTP 409 Conflict cuando el incremento solicitado supera el stock disponible (con reversión transaccional atómica)	Validación / ACID	Service / API Live	Crítica	Recurso A con inv=20, en_uso=5 (disponible=15) asignado con cantidad=5	PATCH solicitando recursos: [{recursoId: A, cantidad: 999}]	HTTP 409 Conflict detallando solicitado adicional (994) vs disponible (15) sin mutar BD	HTTP 409 Conflict: "Stock insuficiente para el recurso \"QA Sacos H77\". Solicitado adicional: 994, Disponible: 15."	APROBADO	02/12/2026 21:17	07/12/2026 15:04	fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)
CP-H77-API-11	Autenticación JWT estricta (401 Unauthorized): sin cabecera, bypass x-user-id, token inválido y usuario inactivo (activo = false)	Seguridad / Auth	AuthGuard / API Live	Crítica	Endpoint protegido y suite route.test.ts	PATCH sin Authorization, con solo x-user-id, con Bearer token.invalido.qa y prueba unitaria de cuenta inactiva	HTTP 401 Unauthorized en todos los escenarios	HTTP 401 Unauthorized verificados en vivo (Se requiere cabecera... / Token de sesión inválido o expirado.) y en route.test.ts	APROBADO	02/12/2026 21:17	07/12/2026 15:04	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-12	Control de acceso RBAC exigiendo permiso prevencion:eventos:crear (200 OK para ENCARGADO/ADMIN y 403 para SUPERVISOR/CALL_CENTER) (CA-5)	Seguridad / RBAC	Route / Auth / API Live	Crítica	Usuarios encargado@valdivia.cl, admin@valdivia.cl, supervisor@valdivia.cl y callcenter@valdivia.cl	PATCH /api/eventos-atp/prevencion/{id} con JWT de cada perfil	200 OK para ENCARGADO/ADMIN; 403 Forbidden citando 'prevencion:eventos:crear' para SUPERVISOR/CALL_CENTER	ENCARGADO/ADMIN acceden con 200 OK; SUPERVISOR y CALL_CENTER retornan 403: "Acceso denegado. Se requiere el permiso 'prevencion:eventos:crear'."	APROBADO	02/12/2026 21:16	07/12/2026 15:04	fix(eventos-atp): resolver observaciones QA de edicion de eventos de prevencion (HU-77)
CP-H77-API-13	Rechazo 400 Bad Request ante parámetro id no UUID, cuerpo JSON malformado y cuerpo vacío {}	Validación / HTTP	Route / Schema / API Live	Alta	Usuario autenticado con permiso prevencion:eventos:crear	PATCH con id="id-no-uuid", body "{json-roto" y body "{}"	HTTP 400 Bad Request con errores estructurados en los 3 casos	Verificado en vivo: los 3 escenarios retornaron HTTP 400 Bad Request con mensajes exactos incluyendo recursos	APROBADO	02/12/2026 21:16	07/12/2026 15:04	feat(eventos-atp): implementar edicion de eventos de prevencion activos (H77)
CP-H77-API-14	Validación de límites Zod (400 Bad Request): descripcion < 5 con .trim(), cantidad <= 0, es_individual > 1 y fecha 2026-02-30	Validación / Límite	Schema / API Live	Alta	Usuario autenticado con permiso prevencion:eventos:crear	PATCH con descripcion: "   ab   ", fechaEstimadaFin: "2026-02-30T10:00:00.000Z", cantidad: 0 y activo individual con cantidad: 2	HTTP 400 Bad Request reportando errores por campo y regla de negocio	Todos los payloads inválidos fueron rechazados con HTTP 400 Bad Request (recursos.0.cantidad, descripcion, fechaEstimadaFin, es_individual)	APROBADO	02/12/2026 21:20	07/12/2026 15:04	fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)
CP-H77-API-15	Respuesta 404 Not Found ante UUID de evento inexistente, evento eliminado (eliminado_en IS NOT NULL) o recursoId inexistente	Robustez / DAL	Repository / API Live	Alta	UUID inexistente, evento con eliminado_en no nulo y recursoId ausente en recurso	PATCH hacia UUID inexistente, hacia evento eliminado y enviando recursoId inexistente	HTTP 404 Not Found en los 3 casos sin mutar inventario	Los 3 escenarios retornaron HTTP 404 Not Found en vivo con mensajes específicos	APROBADO	02/12/2026 21:17	07/12/2026 15:04	fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)
CP-H77-API-16	Coherencia de contrato PATCH /api/eventos-atp/prevencion/{id} en GET /openapi.json y docs/api/eventos-atp.md	Contrato / Documentación	OpenAPI / Docs	Alta	Servidor local en :3001 y archivo docs/api/eventos-atp.md	Consulta GET http://localhost:3001/openapi.json e inspección de src/lib/openapi/index.ts y docs/api/eventos-atp.md	EditarEventoPrevencionInput con las 5 propiedades (incluida recursos), descripción EN_EJECUCION y docs sincronizadas	Verificado en vivo en /openapi.json: expone ["nombre","descripcion","prioridad","fechaEstimadaFin","recursos"], ruta GET/{id} y EN_EJECUCION	APROBADO	02/12/2026 21:13	07/12/2026 15:04	fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)
CP-H77-API-17	Ejecución de suite Vitest completa (147/147 archivos, 1488/1488 tests), tsc --noEmit, npm run lint y npm run db:migrate	Regresión / Calidad	Suite Completa / CI	Alta	Entorno Node.js, Vitest 3.2.7, TypeScript 5, ESLint 9 y PostgreSQL 16	npm run db:migrate, npx next typegen && npx tsc --noEmit && npm run lint, npm test -- -t "H77", suite de 6 archivos y npm test	100% de pruebas aprobadas, migraciones limpias y 0 errores de tipos o linter	147/147 archivos (1488/1488 pass), 16/16 H77 pass, 54/54 en 6 archivos clave, 0 errores tsc/eslint y db:migrate exit 0	APROBADO	02/12/2026 21:18	07/12/2026 15:03	fix(eventos-atp): restaurar edicion de recursos con inventario hibrido y emitir recurso:actualizado (HU-77)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables

### 5.1 Pruebas Automatizadas en Re-Test Final (`07/12/2026`)

#### 5.1.1 Sincronización Git, Migraciones Kysely, Tipos y ESLint
```bash
git rev-list --left-right --count origin/develop...HEAD
npm run db:migrate
npx next typegen && npx tsc --noEmit && npm run lint
```

**Salida de Consola:**
```text
0	8
Todas las migraciones se completaron correctamente.
✓ Types generated successfully
(0 errores tsc / 0 errores y 0 warnings en npm run lint)
```

#### 5.1.2 Suite Focalizada de HU-77 mediante Filtro `-t` y Archivos Relacionados
```bash
npm test -- -t "H77"

npx vitest run \
  src/app/api/eventos-atp/prevencion/\[id\]/__tests__/route.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.repository.test.ts \
  src/lib/db/migrations/__tests__/081_evento_prevencion_edicion_auditoria.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts
```

**Salida de Consola:**
```text
 Test Files  2 passed | 145 skipped (147)
      Tests  16 passed | 1472 skipped (1488)
   Duration  8.90s

 Test Files  6 passed (6)
      Tests  54 passed (54)
   Duration  3.59s
```

#### 5.1.3 Suite Completa del Repositorio
```bash
npm test
```

**Salida de Consola:**
```text
 Test Files  147 passed (147)
      Tests  1488 passed (1488)
   Duration  25.05s
```

---

### 5.2 Pruebas Replicables de Contrato HTTP, Inventario Híbrido, Concurrencia y Tiempo Real (En Vivo — `07/12/2026`)

#### Obtención Previa de Tokens JWT
```bash
ENC_TOKEN=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')

ADM_TOKEN=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"admin@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')

SUP_TOKEN=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')

CC_TOKEN=$(curl -s -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).data.token)')
```

#### Caso 1: Seguridad (`401` / `403`), Estados Terminales (`409`) y Validación de Límites (`400` / `404`)
```bash
curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/id-no-uuid" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Prueba"}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "Authorization: Bearer $SUP_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Sup test"}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000003" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Completado test"}'

curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/81000000-0000-4000-8000-000000000004" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"descripcion":"Cancelado test"}'
```

**Respuestas HTTP/JSON Obtenidas:**
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Identificador de evento de prevención inválido.","errors":[{"campo":"id","mensaje":"El identificador del evento de prevención debe ser un UUID válido"}]}
```
```http
HTTP/1.1 400 Bad Request
content-type: application/json

{"message":"Datos de entrada inválidos para editar el evento de prevención.","errors":[{"campo":"","mensaje":"Debe proporcionar al menos un campo para actualizar (nombre, descripcion, prioridad, fechaEstimadaFin o recursos)."}]}
```
```http
HTTP/1.1 403 Forbidden
content-type: application/json

{"message":"Acceso denegado. Se requiere el permiso 'prevencion:eventos:crear'."}
```
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"No es posible editar el evento de prevención en estado COMPLETADA."}
```
```http
HTTP/1.1 409 Conflict
content-type: application/json

{"message":"No es posible editar el evento de prevención en estado CANCELADA."}
```

#### Caso 2: Reglas de Inventario Híbrido (`EN_MANTENCION`, `NO_DISPONIBLE`, `ASIGNADO`, `es_individual > 1` y Stock Insuficiente — `BUG-H77-API-02`)
```bash
# Recurso EN_MANTENCION -> 409
{"message":"El recurso \"QA Generador Mant H77\" se encuentra en mantención y no puede ser asignado."}

# Recurso NO_DISPONIBLE -> 409
{"message":"El recurso \"QA Motobomba NoDisp H77\" no se encuentra disponible."}

# Activo individual ya ASIGNADO -> 409
{"message":"El activo individual \"QA Drone Asig H77\" ya se encuentra asignado a otra misión u operación activa."}

# Activo individual con cantidad > 1 -> 400
{"message":"El activo individual o vehículo \"QA Camioneta Ind H77\" solo admite una cantidad asignada de 1 unidad."}

# Solicitud adicional sobre disponible (999 sobre 5 ya asignados, disponible 15) -> 409
{"message":"Stock insuficiente para el recurso \"QA Sacos H77\". Solicitado adicional: 994, Disponible: 15."}
```

#### Caso 3: Edición Diferencial en `EN_EJECUCION`, Activo Individual, Offset `-03:00`, Auditoría, Misiones y Eventos Socket.io (`CP-H77-API-01`..`07`, `BUG-H77-API-04`)
```bash
curl -s -i -X PATCH "http://localhost:3001/api/eventos-atp/prevencion/99770000-0000-4000-8000-000000000021" \
  -H "Authorization: Bearer $ENC_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "nombre": "Limpieza colectores Retest2",
    "descripcion": "Ajuste diferencial mas activo individual por temporal.",
    "prioridad": "CRITICA",
    "fechaEstimadaFin": "2026-11-26T20:00:00-03:00",
    "recursos": [
      { "recursoId": "99770000-0000-4000-8000-000000000101", "cantidad": 8 },
      { "recursoId": "99770000-0000-4000-8000-000000000102", "cantidad": 3 },
      { "recursoId": "99770000-0000-4000-8000-000000000103", "cantidad": 1 }
    ]
  }'
```

**Evidencias Verificadas en BD y Socket.io (`sala:encargados`):**
```json
// Tabla recurso tras asignación:
[
  {"id":"99770000-0000-4000-8000-000000000101","es_individual":false,"estado":"DISPONIBLE","cantidad_inventario":20,"cantidad_en_uso":8},
  {"id":"99770000-0000-4000-8000-000000000102","es_individual":false,"estado":"DISPONIBLE","cantidad_inventario":10,"cantidad_en_uso":3},
  {"id":"99770000-0000-4000-8000-000000000103","es_individual":true,"estado":"ASIGNADO","cantidad_inventario":1,"cantidad_en_uso":1}
]

// Tabla mision (MIS-QA-7700 RECHAZADA preservada intacta):
[
  {"codigo":"MIS-QA-7700","titulo":"Mision Rechazada Previa","prioridad":"BAJA","estado":"RECHAZADA"},
  {"codigo":"MIS-QA-7701","titulo":"Limpieza colectores Retest2","prioridad":"CRITICA","estado":"DESPACHADA"}
]

// Eventos WebSocket recibidos en cliente conectado a sala:encargados:
[
  {"event":"prevencion:actualizada","id":"99770000-0000-4000-8000-000000000021","estado":"EN_EJECUCION"},
  {"event":"recurso:actualizado","id":"99770000-0000-4000-8000-000000000101","estado":"DISPONIBLE","enUso":8,"inv":20},
  {"event":"recurso:actualizado","id":"99770000-0000-4000-8000-000000000102","estado":"DISPONIBLE","enUso":3,"inv":10},
  {"event":"recurso:actualizado","id":"99770000-0000-4000-8000-000000000103","estado":"ASIGNADO","enUso":1,"inv":1}
]
```

#### Caso 4: Prueba de Concurrencia ACID (`8` Peticiones Simultáneas `Promise.all` — `BUG-H77-API-01`)
```text
Tally HTTP: {"200":1,"409":7}  (0 respuestas HTTP 500)
Estado final en recurso: {"estado":"BAJO_STOCK","cantidad_inventario":5,"cantidad_en_uso":4}
```

#### Caso 5: Verificación de Contrato OpenAPI (`/openapi.json` — `CP-H77-API-16`)
```bash
curl -s "http://localhost:3001/openapi.json" | node -e '
const oa = JSON.parse(require("fs").readFileSync(0, "utf8"));
console.log(JSON.stringify({
  hasPatch: Boolean(oa.paths?.["/api/eventos-atp/prevencion/{id}"]?.patch),
  hasGetId: Boolean(oa.paths?.["/api/eventos-atp/prevencion/{id}"]?.get),
  inputProps: Object.keys(oa.components?.schemas?.EditarEventoPrevencionInput?.properties || {}),
  patchDesc: oa.paths?.["/api/eventos-atp/prevencion/{id}"]?.patch?.description
}));'
```

**Respuesta JSON Obtenida:**
```json
{"hasPatch":true,"hasGetId":true,"inputProps":["nombre","descripcion","prioridad","fechaEstimadaFin","recursos"],"patchDesc":"Permite modificar nombre, descripción de tareas, prioridad, fecha estimada de finalización y recursos materiales vinculados a un evento de prevención activo (PLANIFICADA o EN_EJECUCION). Bloquea con 409 Conflict si el evento está COMPLETADA, CANCELADA o inactivo. Registra auditoría (actualizado_en, actualizado_por_id) y sincroniza inventario y misión asociada."}
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos de Prueba / Defectos Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** En el detalle del evento de prevención, debe existir la opción 'Editar Preventivo'. | `CP-H77-API-01`, `CP-H77-API-02`, `CP-H77-API-16`, `BUG-H77-API-03` | 🟢 **CUMPLIDO (Backend API / Contrato)** | La rama integra `GET /api/eventos-atp/prevencion/{id}`, expone `PATCH /api/eventos-atp/prevencion/{id}` con todas sus propiedades y `EN_EJECUCION` en `/openapi.json` y `docs/api/eventos-atp.md`. La opción visual en UI corresponde a `sgrai-web`. |
| **CA-2:** El modal debe permitir modificar: descripción de tareas, fecha estimada de finalización y recursos materiales vinculados. | `CP-H77-API-01`, `CP-H77-API-04`, `CP-H77-API-05`, `CP-H77-API-06`, `CP-H77-API-10`, `CP-H77-API-14`, `CP-H77-API-15`, `BUG-H77-API-01`, `BUG-H77-API-02`, `BUG-H77-API-04` | 🟢 **CUMPLIDO** | `PATCH` permite modificar `nombre`, `descripcion`, `prioridad`, `fechaEstimadaFin` (incluyendo offset `-03:00` y `null`) y `recursos` (tanto de forma aislada como combinada) con bloqueo `FOR UPDATE`, lógica híbrida de stock y emisión Socket.io de `prevencion:actualizada` y `recurso:actualizado`. El modal visual corresponde a `sgrai-web`. |
| **CA-3:** La acción debe estar bloqueada con `409 Conflict` si el evento se encuentra en estado `COMPLETADA` o `CANCELADA`. | `CP-H77-API-08`, `CP-H77-API-09`, `BUG-H77-API-03` | 🟢 **CUMPLIDO** | Bloquea determinísticamente con `409 Conflict` eventos en estado `COMPLETADA`, `CANCELADA` o desactivados (`activo = false`), permitiendo edición sobre `PLANIFICADA` y `EN_EJECUCION`. |
| **CA-4:** Cada actualización debe registrar auditoría (`actualizado_en`, `actualizado_por_id`). | `CP-H77-API-03`, `CP-H77-API-07`, `BUG-H77-API-03`, `BUG-H77-API-05` | 🟢 **CUMPLIDO** | Migración canónica `081_evento_prevencion_edicion_auditoria.ts` validada con su prueba unitaria; `actualizado_por_id` y `actualizado_en` se persisten correctamente para `ENCARGADO` y `ADMIN`, manteniendo intactas las misiones históricas en estado `RECHAZADA`. |
| **CA-5:** El endpoint `PATCH /api/eventos-atp/prevencion/{id}` debe requerir permiso `prevencion:eventos:crear`. | `CP-H77-API-11`, `CP-H77-API-12`, `BUG-H77-API-05` | 🟢 **CUMPLIDO** | Rechaza con `401` credenciales ausentes/inválidas y con `403` perfiles sin `prevencion:eventos:crear` (`SUPERVISOR`, `CALL_CENTER`), entregando el mensaje específico `"Acceso denegado. Se requiere el permiso 'prevencion:eventos:crear'."`. |

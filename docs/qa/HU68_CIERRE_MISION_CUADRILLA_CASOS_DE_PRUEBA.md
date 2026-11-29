# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-68 — Informe Técnico Final y Cierre de Misión de Cuadrilla en Terreno (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Misiones / Operaciones de Terreno y Despliegue (`sgrai-api` — `POST /api/misiones/[id]/cerrar`).  
> **Historia de Usuario:** HU-68 — *"Como Delegado de cuadrilla Quiero completar y enviar el informe técnico final de resolución de la emergencia desde la aplicación de terreno al culminar los trabajos. Para documentar las faenas ejecutadas, registrar los recursos materiales consumidos, transicionar la misión a estado completado y notificar al Centro de Mando que la cuadrilla vuelve a estar disponible."*  
> **Desarrollador Asignado:** zetastormy  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/H68-cierre-mision-cuadrilla`  
> **Commits Evaluados en la Rama:**  
> * `feat(db): agregar migracion 059 con horas_hombre, materiales_consumidos y permiso recursos:leer (HU-68)`  
> * `feat(socket): emitir mision:actualizada y cuadrilla:actualizada a salas encargado y mapa (HU-68)`  
> * `feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)`  
> * `test(misiones): agregar pruebas unitarias para cierre de mision de cuadrilla, migracion 059 y salas WebSocket (HU-68)`  
> * `docs(api): documentar endpoint POST /api/misiones/{id}/cerrar y migracion 059 en diccionario de datos (HU-68)`  
> * `fix(seed): resolver delegaciones por codigo y sembrar usuarios delegados de cuadrilla`  
> * `fix(evidencia): exponer adjuntos preliminares de incidente en detalle de incidente y mision (HU-43/HU-68)`  
> * `fix(kanban): persistir estado post-cierre cuadrilla y asegurar emision socket/redis`  
>  
> **Fecha de Auditoría Inicial:** 29/11/2026 00:32.  
> **Fecha de Re-Test:** (Pendiente).  
> **Estado de Certificación:** 🔴 **RECHAZADO / CHANGES REQUESTED (6 Defectos Abiertos: 2 Críticos, 2 Altos, 2 Medios)**.

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Tras ejecutar la auditoría técnica integral sobre la rama `feature/H68-cierre-mision-cuadrilla` mediante inspección forense de código fuente, verificación de seguridad y control de acceso RBAC, simulación de integración contra `develop` (`git rev-list` y `git merge-tree`), ejecución de migraciones Kysely (`npm run db:migrate`), análisis estático ESLint (`npm run lint`), chequeo de tipos (`npx tsc --noEmit`), ejecución completa de la suite Vitest (`101` archivos / `987` pruebas), verificación del contrato OpenAPI 3.0 y pruebas vivas extremo a extremo contra PostgreSQL 16 y `sgrai-api` en puerto `3001`, se determina el estado **RECHAZADO (Changes Requested)** debido a la detección de **6 defectos reales** (`BUG-H68-API-01` a `BUG-H68-API-06`) que comprometen la seguridad de autenticación en producción, la integridad forense de evidencias multimedia, la integrabilidad con `develop`, la concurrencia transaccional en PostgreSQL y la validación estricta de contratos y salas WebSocket.

### Hallazgos Principales de la Auditoría Inicial (29/11/2026 00:32)
1. **Bypass de Autenticación en Producción mediante Cabecera `x-user-id` (`BUG-H68-API-01` — Crítica):** `POST /api/misiones/[id]/cerrar` acepta incondicionalmente la cabecera `x-user-id` sin restringirla a entornos no productivos (`process.env.NODE_ENV !== "production"`), permitiendo a un cliente sin JWT suplantar al Administrador (`esAdmin = true`) y cerrar cualquier misión activa.
2. **Secuestro de Evidencia Multimedia entre Incidentes (IDOR) y Envenenamiento de Transacción PostgreSQL (`BUG-H68-API-02` — Crítica):** La vinculación de `adjunto_ids` y `adjuntos[].id` ejecuta `UPDATE adjunto SET reporte_terreno_id = ..., incidente_id = ... WHERE id IN (...)` sin validar pertenencia previa ni ausencia de vínculo, permitiendo robar adjuntos de incidentes ajenos. Adicionalmente, múltiples bloques `try/catch` envuelven consultas SQL dentro de `db.transaction()` sin `SAVEPOINT`, arriesgando el estado `25P02` (transacción abortada).
3. **Desfase de 130 Commits respecto a `develop`, 13 Conflictos de Fusión y Colisión de Migraciones (`BUG-H68-API-03` — Alta):** La rama fue creada sobre `feature/h43-adjuntar-evidencia-multimedia` y no desde `develop`, presentando 13 archivos con conflictos de fusión y colisión/duplicidad de numeración en migraciones (`052_` vs `051_` y `058_` vs `073_`).
4. **Condición de Carrera `READ COMMITTED` en Liberación de Cuadrilla y Consumo de Recursos en `EN_MANTENCION` (`BUG-H68-API-04` — Alta):** `cerrarMisionCuadrillaRepo` bloquea únicamente `mision` (`.forUpdate("mision")`) sin bloquear la fila `cuadrilla`, exponiendo el cierre concurrente de misiones a dejar la cuadrilla atascada en `EN_MISION`. Además, permite descontar inventario de insumos cuyo estado operativo es `EN_MANTENCION`.
5. **Bypass de Validaciones Zod en `horas_hombre` y Duplicidad Case-Sensitive en `materiales_consumidos` (`BUG-H68-API-05` — Media):** Valores como `horas_hombre: 0.001` superan la validación `> 0` y luego se redondean a `0.00` en `.transform()`, persistiendo `0.00` horas en PostgreSQL. Asimismo, la detección de UUID duplicados en `materiales_consumidos` es sensible a mayúsculas/minúsculas, permitiendo descontar el mismo recurso dos veces en la misma transacción.
6. **Broadcast Global Indiscriminado en `notificarIncidenteActualizado` y Asimetría de Salas en `emitirRecursoActualizado` (`BUG-H68-API-06` — Media):** `notificarIncidenteActualizado` ejecuta `(io as any).emit(...)` filtrando el reporte técnico interno a todos los sockets conectados, mientras `emitirRecursoActualizado` omite la sala `supervisor` al publicar por Redis Pub/Sub.

| Métrica de Calidad | Auditoría Inicial (29/11/2026) | Observaciones Técnicas |
|---|:---:|---|
| **Total de Casos de Prueba en Matriz** | **26** | 6 Defectos Abiertos (`BUG-H68-API-01` a `06`) + 20 Casos Funcionales, RBAC, ICS, BD, OpenAPI y Automatización (`CP-H68-API-01` a `20`) |
| **Casos Aprobados (Pass)** | **20** | Funcionalidad base de cierre, descuento de stock, liberación condicional, detalle de misión, Kanban y suite Vitest operativos |
| **Defectos Abiertos / Fallidos (Open / Fail)** | **6** | 2 Críticos, 2 Altos y 2 Medios reproducidos en vivo y en análisis estático |
| **Casos Bloqueados (Blocked)** | **0** | Servicios locales PostgreSQL 16 (`:5001`), Redis (`:6001`) y `sgrai-api` (`:3001`) operativos |
| **Tasa de Aprobación Global (% Pass)** | **76.9%** | Bloqueado para merge a `develop` hasta subsanar los 6 defectos y ejecutar Re-Test completo |
| **Suite Directa HU-68 (Vitest)** | **59/59 tests pass** | 10 archivos de prueba ejecutados en `1.38s` (cierre de cuadrilla, migración 059, sockets, OpenAPI, detalle de misión y Kanban) |
| **Suite Global del Repositorio (`npm test`)** | **987/987 tests pass** | 101 archivos de prueba ejecutados en `7.10s` sin fallos |
| **Análisis Estático ESLint (`npm run lint`)** | **0 errors / 1 warning** | 1 warning preexistente en `src/app/api/incidentes/[id]/tipologia/__tests__/route.test.ts` |
| **Integración con `develop` (`git merge-tree`)** | 🔴 **13 conflictos** | Rama atrasada 130 commits respecto a `develop` con duplicidad de migraciones `052`/`058` frente a `051`/`073` |

---

## 2. Registro Técnico de Defectos Detectados

### `BUG-H68-API-01`: Bypass de Autenticación JWT y Escalación a Administrador en Producción mediante Cabecera `x-user-id`
* **Severidad:** **CRÍTICA** (Brecha de Seguridad de Autenticación / Suplantación de Identidad y Escalación de Privilegios).
* **Estado Actual (29/11/2026 00:32):** 🔴 **`ABIERTO`**.
* **Archivo Afectado:** `src/app/api/misiones/[id]/cerrar/route.ts` (Líneas 45-47).
* **Descripción Técnica del Defecto:**  
  El Route Handler extrae el identificador de usuario combinando el token JWT con la cabecera arbitraria `x-user-id` sin verificar `process.env.NODE_ENV !== "production"`:
  ```typescript
  const tokenUserId = await extraerUsuarioId(request);
  const headerUserId = request.headers.get("x-user-id");
  const usuarioId = tokenUserId || headerUserId;
  ```
  A diferencia de los endpoints ya unificados en `develop` (ej. `POST /api/misiones/[id]/aceptar` y `POST /api/misiones/[id]/rechazar`), cualquier cliente no autenticado puede omitir `Authorization: Bearer <token>` e inyectar `x-user-id: 00000000-0000-4000-8000-000000000001` (UUID del Administrador semilla), activando `esAdmin = true`, evadiendo tanto la validación de firma JWT como la comprobación de pertenencia a la cuadrilla, descontando inventario de bodega y cerrando cualquier misión activa en producción.
* **Evidencia Reproducida en Vivo:**  
  Al ejecutar `POST /api/misiones/00000000-0000-4000-8000-999999999999/cerrar` sin cabecera `Authorization` y únicamente con `-H "x-user-id: 00000000-0000-4000-8000-000000000001"`, la API omite el rechazo `401 Unauthorized`, autentica la petición como Administrador y alcanza la consulta de base de datos retornando `HTTP 404 Not Found` (`{"message":"No se encontró ninguna misión con el identificador proporcionado."}`).
* **Solución Requerida:**  
  Restringir la lectura de `x-user-id` exclusivamente fuera de producción (`const headerUserId = process.env.NODE_ENV !== "production" ? request.headers.get("x-user-id") : null;`), o exigir estrictamente `exigirUsuarioId(request)` basado en JWT firmado en todo entorno, alineado con los endpoints vigentes en `develop`.

---

### `BUG-H68-API-02`: Vulnerabilidad IDOR de Secuestro de Evidencia Multimedia (`adjunto`) entre Incidentes y Riesgo de Envenenamiento de Transacción PostgreSQL (`25P02`)
* **Severidad:** **CRÍTICA** (Integridad Forense de Evidencia / Control de Acceso Horizontal IDOR / Estabilidad Transaccional ACID).
* **Estado Actual (29/11/2026 00:32):** 🔴 **`ABIERTO`**.
* **Archivo Afectado:** `src/modules/misiones/mision.repository.ts` (Líneas 2887-2896, 2947-3050 y 3182-3193).
* **Descripción Técnica del Defecto:**  
  1. **Secuestro de Adjuntos entre Incidentes (IDOR):** Al vincular evidencias pasadas en `adjunto_ids` o `adjuntos[].id`, `cerrarMisionCuadrillaRepo` ejecuta:
     ```typescript
     await trx
       .updateTable("adjunto")
       .set({
         reporte_terreno_id: reporteInsertado.id,
         ...(misionExistente.incidente_id ? { incidente_id: misionExistente.incidente_id } : {}),
       })
       .where("id", "in", adjuntoIds)
       .returningAll()
       .execute();
     ```
     No se verifica que el adjunto carezca de reporte previo (`reporte_terreno_id IS NULL`) ni que su `incidente_id` sea nulo o coincida con `misionExistente.incidente_id`. Cualquier delegado de cuadrilla puede enviar el UUID de un archivo perteneciente a otro incidente/reporte y apropiárselo, sobrescribiendo su relación y rompiendo la cadena de custodia de evidencia oficial. Además, en la creación directa de `adjuntos` sin `id` (líneas 3010-3048), `AdjuntoReporteInputSchema` admite cadenas arbitrarias en `url` sin validar protocolo permitido (`https://`, `http://` o ruta relativa `/uploads/...`).
  2. **Envenenamiento de Transacción PostgreSQL (`25P02`):** Cinco bloques `try { ... } catch {}` ejecutan sentencias SQL directamente sobre `trx` sin utilizar `SAVEPOINT`. En PostgreSQL, si cualquier consulta dentro de una transacción falla, toda la transacción queda marcada como abortada (`current transaction is aborted`), provocando que la siguiente sentencia (`UPDATE mision`) falle con error `500 Internal Server Error`.
* **Evidencia Reproducida en Vivo:**  
  Con el adjunto `f6840000-0000-4000-8000-000000000099` (`evidencia_otro_incidente.jpg`) originalmente vinculado al incidente ajeno `INC-QA-AJENO-99` (`f6800000-0000-4000-8000-000000000099`), el envío de `POST /api/misiones/f6830000-0000-4000-8000-000000000002/cerrar` con `"adjunto_ids": ["f6840000-0000-4000-8000-000000000099"]` retornó `HTTP 201 Created` y reescribió en PostgreSQL `adjunto.incidente_id = 'f6800000-0000-4000-8000-000000000001'` y `adjunto.reporte_terreno_id = '8db01860-c8fe-4ab3-b917-c98285ae4ff9'`.
* **Solución Requerida:**  
  Antes de actualizar `adjunto`, consultar los registros por `id` verificando existencia, que `reporte_terreno_id IS NULL` y que `incidente_id IS NULL OR incidente_id = misionExistente.incidente_id`; ante violación, lanzar `ForbiddenError` (`403`) o `ConflictError` (`409`) y `NotFoundError` (`404`) si un UUID no existe. Validar el esquema de `url` en `AdjuntoReporteInputSchema` permitiendo únicamente `/uploads/...`, `http://` o `https://`. Eliminar los `catch {}` mudos sobre `trx` (o encapsular únicamente mediante `SAVEPOINT` cuando corresponda).

---

### `BUG-H68-API-03`: Desfase de 130 Commits con `develop`, 13 Conflictos de Fusión y Colisión/Duplicidad de Migraciones Kysely (`052_` vs `051_` y `058_` vs `073_`)
* **Severidad:** **ALTA** (Bloqueo de Integración Continua, Incumplimiento de Gitflow y Corrupción del Árbol de Migraciones).
* **Estado Actual (29/11/2026 00:32):** 🔴 **`ABIERTO`**.
* **Archivos Afectados:**
  * `src/lib/db/migrations/052_permiso_misiones_terreno_verificar.ts` (colisiona con `051_` en `develop`)
  * `src/lib/db/migrations/058_permiso_reportes_crear_y_adjuntos.ts` (duplica `073_` en `develop`)
  * `src/lib/db/migrations/059_cierre_mision_cuadrilla_campos_reporte.ts` (numeración desfasada respecto al techo `073_` de `develop`)
  * 13 archivos con conflictos de contenido frente a `develop`: `docs/api/misiones.md`, `docs/database/README.md`, `src/app/api/misiones/[id]/__tests__/route.test.ts`, `src/lib/db/seed-kanban.ts`, `src/lib/socket/index.ts`, `src/modules/incidentes/__tests__/incidente-kanban.service.test.ts`, `src/modules/incidentes/incidente-kanban.repository.ts`, `src/modules/incidentes/incidente-kanban.schema.ts`, `src/modules/incidentes/incidente-kanban.service.ts`, `src/modules/incidentes/prioridad.repository.ts`, `src/modules/misiones/mision.repository.ts`, `src/modules/misiones/mision.schema.ts`, `src/modules/misiones/mision.service.ts`.
* **Descripción Técnica del Defecto:**  
  La rama `feature/H68-cierre-mision-cuadrilla` se desprendió desde `feature/h43-adjuntar-evidencia-multimedia` en lugar de `develop`, quedando **130 commits atrasada**. Al ejecutar `npm run db:migrate` sobre una base sincronizada con `develop`, el migrador se vio forzado a renombrar entradas históricas (`051 -> 052` y `073 -> 058`). Un merge hacia `develop` dejaría coexisitiendo archivos duplicados (`051`+`052` y `058`+`073`) y 13 conflictos activos, además de no incluir migraciones ya integradas (`041_`, `043_`, `045_`, `072_`, `073_`).
* **Evidencia Reproducida:**  
  `git rev-list --left-right --count develop...HEAD` reporta `130 8` y `git merge-tree --write-tree develop HEAD` reporta 13 `CONFLICTO (contenido)`.
* **Solución Requerida:**  
  Sincronizar la rama integrando `develop` (merge o rebase limpio), resolver los 13 conflictos preservando las correcciones de seguridad y migraciones de `develop` (`051_` y `073_`), eliminar los duplicados `052_` y `058_`, y renumerar la migración propia de HU-68 a un correlativo posterior a `073_` (ej. `074_cierre_mision_cuadrilla_campos_reporte.ts`) actualizando su prueba unitaria y `docs/database/README.md`.

---

### `BUG-H68-API-04`: Condición de Carrera (`READ COMMITTED`) en Liberación de Cuadrilla por Ausencia de Bloqueo sobre `cuadrilla` y Consumo Permitido de Recursos en Estado `EN_MANTENCION`
* **Severidad:** **ALTA** (Concurrencia Transaccional ICS / Integridad de Inventario Logístico).
* **Estado Actual (29/11/2026 00:32):** 🔴 **`ABIERTO`**.
* **Archivo Afectado:** `src/modules/misiones/mision.repository.ts` (Líneas 2688, 2751-2830 y 3077-3118).
* **Descripción Técnica del Defecto:**  
  1. **Carrera al liberar la cuadrilla:** La consulta inicial aplica `.forUpdate("mision")`, bloqueando exclusivamente la fila de `mision` y no la fila de `cuadrilla`. Si una cuadrilla tiene dos misiones `EN_CURSO` (`M1` y `M2`) que se cierran concurrentemente bajo el nivel de aislamiento por defecto de PostgreSQL (`READ COMMITTED`), ambas transacciones ejecutan `UPDATE mision SET estado = 'COMPLETADA'` y luego consultan `otraMisionActiva` antes del commit de la otra transacción; cada una observa la misión hermana aún en `EN_CURSO` y ninguna ejecuta la transición `cuadrilla.estado = 'DISPONIBLE'` ni `liberarDotacionCuadrillaDeMision(...)`, dejando la cuadrilla y su dotación atascadas indefinidamente en `EN_MISION`.
  2. **Consumo de recursos en `EN_MANTENCION`:** El ciclo de descuento de insumos valida `!recurso`, `recurso.es_individual` y `item.cantidad > totalConsumible`, pero omite validar `recurso.estado === "EN_MANTENCION"`, permitiendo rebajar inventario de insumos bloqueados por mantención o cuarentena.
* **Evidencia Reproducida en Vivo:**  
  Al cerrar la misión `f6830000-0000-4000-8000-000000000002` declarando consumo sobre el recurso `f6820000-0000-4000-8000-000000000002` (`Cal Viva 20kg QA Mantencion`, `estado = 'EN_MANTENCION'`, `cantidad_inventario = 20`), la API retornó `HTTP 201 Created` y redujo su inventario a `13` manteniendo el estado `EN_MANTENCION`.
* **Solución Requerida:**  
  1. Adquirir bloqueo pesimista sobre la fila de la cuadrilla (`SELECT id FROM cuadrilla WHERE id = ... FOR UPDATE`) antes de evaluar `otraMisionActiva` y transicionar `cuadrilla.estado = 'DISPONIBLE'` (manteniendo orden determinista de bloqueos `mision -> recurso -> cuadrilla` para prevenir deadlocks).
  2. Rechazar con `ConflictError` (`409 Conflict`) cualquier intento de consumir un recurso cuyo estado sea `EN_MANTENCION` (salvo que exista asignación activa previa de la cuadrilla si el negocio así lo explicita, debiendo quedar documentado).

---

### `BUG-H68-API-05`: Bypass de Validación Zod en `CerrarMisionCuadrillaInputSchema`: Redondeo de `horas_hombre` a `0.00` y Duplicidad Case-Sensitive en `materiales_consumidos[].recurso_id`
* **Severidad:** **MEDIA** (Validación de Contrato / Consistencia de Datos y Doble Descuento de Inventario).
* **Estado Actual (29/11/2026 00:32):** 🔴 **`ABIERTO`**.
* **Archivo Afectado:** `src/modules/misiones/mision.schema.ts` (Líneas 1238-1345).
* **Descripción Técnica del Defecto:**  
  1. **Redondeo a cero en `horas_hombre`:** `.superRefine()` valida `horasRaw <= 0`, por lo que cualquier valor en el intervalo `(0, 0.005)` (ej. `0.001` o `0.004`) supera la validación y posteriormente `.transform()` ejecuta `Math.round(horasNum * 100) / 100`, produciendo `0`. Como la restricción de BD es `horas_hombre >= 0`, PostgreSQL persiste `0.00` horas infringiendo la regla de negocio `"Las horas hombre invertidas deben ser mayores a 0"`.
  2. **Deduplicación case-sensitive de UUID en `materiales_consumidos`:** En la línea 1275-1289, `recursosVistos.has(recursoId)` compara cadenas sin normalizar a minúsculas (`.toLowerCase()`). Al enviar el mismo UUID en minúsculas y mayúsculas dentro del mismo arreglo, la validación Zod aprueba el payload y el repositorio procesa y descuenta el mismo recurso dos veces en la misma transacción, generando entradas duplicadas en `reporte_terreno.materiales_consumidos` y `recursosActualizados`.
* **Evidencia Reproducida en Vivo:**  
  Enviando `"horas_hombre": 0.001` y dos ítems con `"recurso_id": "f6820000-0000-4000-8000-000000000002"` (`cantidad: 3`) y `"recurso_id": "F6820000-0000-4000-8000-000000000002"` (`cantidad: 4`), la API retornó `HTTP 201 Created`, persistió `horas_hombre = 0.00` en `reporte_terreno`, reflejó `"horasHombreRegistradas": 0` en `GET /api/incidentes` y aplicó doble rebaja de inventario (`20 -> 17 -> 13`) con `2` ítems duplicados en `materiales_consumidos`.
* **Solución Requerida:**  
  1. Validar que el valor redondeado a 2 decimales sea estrictamente mayor a cero (`Math.round(horasRaw * 100) / 100 <= 0`, o exigir mínimo `0.01` tanto en `CerrarMisionCuadrillaInputSchema` como en `CerrarMisionCuadrillaBodySchema`).
  2. Normalizar `recursoId` con `.trim().toLowerCase()` antes de verificar `recursosVistos.has(...)` y al construir `MaterialConsumidoInput`.

---

### `BUG-H68-API-06`: Exposición Global de Datos Internos en `notificarIncidenteActualizado` y Asimetría de Salas Redis/Memoria en `emitirRecursoActualizado`
* **Severidad:** **MEDIA** (Seguridad de Tiempo Real / Duplicación de Eventos / Consistencia Arquitectura WebSocket-Redis).
* **Estado Actual (29/11/2026 00:32):** 🔴 **`ABIERTO`**.
* **Archivo Afectado:** `src/lib/socket/index.ts` (Líneas 192-248 y 284-309).
* **Descripción Técnica del Defecto:**  
  1. En `notificarIncidenteActualizado` (línea 208), la rama en memoria ejecuta un broadcast global sin sala `(io as any).emit("incidente:actualizado", payload)` adicionalmente a `sala:encargados`, `encargado` y `mapa`. Esto provoca dos problemas: (a) fuga de datos internos del `reporteTerreno` (incluyendo correo y RUT del evaluador, `observaciones`, `danosEstimados`, `requiereAsistenciaSocial` y `materialesConsumidos`) hacia cualquier cliente conectado (como informantes de seguimiento ciudadano u otros roles), y (b) entrega múltiple del mismo evento a clientes suscritos a `encargado`/`mapa`, rompiendo la simetría con la rama Redis Pub/Sub.
  2. En `emitirRecursoActualizado` (líneas 284-309), la rama en memoria emite hacia `encargado`, `supervisor` y broadcast global `(io as any).emit(...)`, mientras que la rama Redis Pub/Sub publica exclusivamente en la sala `"encargado"`, omitiendo la sala `"supervisor"` documentada en `docs/api/misiones.md` (sección 5).
* **Evidencia Verificada en Código:**  
  `src/lib/socket/index.ts:202-209` y `286-308` frente a la especificación de salas en `docs/api/misiones.md` y el Criterio de Aceptación 4.
* **Solución Requerida:**  
  1. Eliminar `(io as any).emit(...)` en `notificarIncidenteActualizado` y `emitirRecursoActualizado`, utilizando un arreglo único de salas compartido entre memoria y Redis (`["encargado", "sala:encargados", "mapa"]` para `incidente:actualizado` y `["encargado", "supervisor"]` para `recurso:actualizado`).
  2. Agregar aserciones en `src/lib/socket/__tests__/socket-rooms.test.ts` verificando la ausencia de broadcast global y la paridad exacta entre memoria y Redis para ambos emisores.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H68-API-01` | Bypass de autenticación JWT y escalación a Administrador en producción mediante cabecera `x-user-id` en `POST /api/misiones/{id}/cerrar` | Seguridad / Autenticación | Route Handler / Endpoint | Crítica | Petición sin cabecera `Authorization: Bearer` inyectando UUID de Administrador en `x-user-id` | `POST /api/misiones/00000000-0000-4000-8000-999999999999/cerrar` con `-H "x-user-id: 00000000-0000-4000-8000-000000000001"` sin JWT | HTTP 401 Unauthorized (en producción `x-user-id` debe ser ignorada y exigirse JWT válido) | Código acepta `x-user-id` sin verificar `NODE_ENV !== "production"`; petición sin JWT es autenticada como Admin (`esAdmin = true`) y alcanza el repositorio retornando HTTP 404 | ABIERTO | 29/11/2026 00:30 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H68-API-02` | Secuestro de evidencia multimedia (`adjunto`) de incidentes ajenos (IDOR) y envenenamiento de transacción PostgreSQL (`25P02`) en bloques `try/catch` sin `SAVEPOINT` | Seguridad / Integridad ACID | Repositorio / BD | Crítica | Adjunto `f6840000-0000-4000-8000-000000000099` perteneciente al incidente ajeno `INC-QA-AJENO-99` (`f6800000-...-0099`) | `POST /api/misiones/f6830000-0000-4000-8000-000000000002/cerrar` con `adjunto_ids: ["f6840000-0000-4000-8000-000000000099"]` y JWT de delegado | HTTP 403 Forbidden o 409 Conflict impidiendo reasignar evidencias de otro incidente o reporte, y sin `catch {}` mudos sobre `trx` | HTTP 201 Created; la API sobrescribe en PostgreSQL `adjunto.incidente_id = f6800000-...-0001` y `reporte_terreno_id = 8db01860-...` robando la evidencia del incidente ajeno | ABIERTO | 29/11/2026 00:32 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H68-API-03` | Desfase de 130 commits respecto a `develop`, 13 conflictos de fusión y duplicidad de migraciones Kysely (`052_` vs `051_` y `058_` vs `073_`) | Integración / Base de Datos | Control de Versiones / Migraciones | Alta | Rama `feature/H68-cierre-mision-cuadrilla` comparada contra `develop` y BD sincronizada con `develop` | `git rev-list --left-right --count develop...HEAD`, `git merge-tree --write-tree develop HEAD` y `npm run db:migrate` | Rama sincronizada con `develop` sin conflictos de fusión y migración HU-68 numerada sobre `073_` sin duplicar `051_`/`073_` | 130 commits atrás de `develop`, 13 archivos con `CONFLICTO (contenido)` y migraciones `052_`/`058_` colisionando con `051_`/`073_` de `develop` | ABIERTO | 29/11/2026 00:27 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H68-API-04` | Condición de carrera (`READ COMMITTED`) en liberación de cuadrilla por falta de bloqueo pesimista sobre `cuadrilla` y consumo permitido de insumos en estado `EN_MANTENCION` | Concurrencia / Regla de Negocio ICS | Repositorio / BD | Alta | Recurso `f6820000-0000-4000-8000-000000000002` en estado `EN_MANTENCION` (`stock: 20`) y cierre concurrente de misiones de una misma cuadrilla | `POST /api/misiones/f6830000-0000-4000-8000-000000000002/cerrar` consumiendo recurso `EN_MANTENCION` e inspección de `mision.repository.ts:2688,3077-3118` | Bloqueo `FOR UPDATE` sobre `cuadrilla` antes de evaluar `otraMisionActiva` y rechazo `409 Conflict` al consumir recursos en `EN_MANTENCION` | HTTP 201 Created descontando inventario de recurso `EN_MANTENCION` (`20 -> 13`) y ausencia de `.forUpdate()` sobre `cuadrilla` exponiendo bloqueo permanente en `EN_MISION` | ABIERTO | 29/11/2026 00:32 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H68-API-05` | Bypass de validación Zod en `CerrarMisionCuadrillaInputSchema`: `horas_hombre: 0.001` se redondea a `0.00` y duplicidad case-sensitive de `recurso_id` permite doble descuento | Validación / Esquema Zod | Schema / Repositorio | Media | Misión `f6830000-0000-4000-8000-000000000002` en `EN_CURSO` y JWT del delegado asignado | `POST /api/misiones/f6830000-0000-4000-8000-000000000002/cerrar` con `horas_hombre: 0.001` y `materiales_consumidos` repitiendo UUID en minúsculas y mayúsculas | HTTP 400 Bad Request rechazando `horas_hombre` que redondee a `0` y rechazando UUID duplicado sin distinguir mayúsculas/minúsculas | HTTP 201 Created persistiendo `horas_hombre = 0.00` en `reporte_terreno`, mostrando `horasHombreRegistradas: 0` en Kanban y descontando el mismo recurso dos veces (`3 + 4 = 7`) | ABIERTO | 29/11/2026 00:32 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H68-API-06` | Broadcast global sin filtro de salas en `notificarIncidenteActualizado` (exposición de reporte interno) y omisión de sala `supervisor` en Redis para `emitirRecursoActualizado` | Tiempo Real / Seguridad WebSocket | Socket / Redis | Media | Revisión de `notificarIncidenteActualizado` y `emitirRecursoActualizado` en `src/lib/socket/index.ts` | Inspección de `src/lib/socket/index.ts:192-248, 284-309` frente a `docs/api/misiones.md` y CA-4 | Difusión restringida únicamente a salas autorizadas (`encargado`, `sala:encargados`, `mapa` / `supervisor`) sin `(io as any).emit(...)` y con simetría total entre memoria y Redis | `notificarIncidenteActualizado` ejecuta `(io as any).emit(...)` filtrando `reporteTerreno` a todos los sockets y `emitirRecursoActualizado` solo publica en `encargado` vía Redis omitiendo `supervisor` | ABIERTO | 29/11/2026 00:26 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H68-API-01` | Cierre exitoso de misión de cuadrilla `EN_CURSO` con materiales consumidos, horas hombre, GPS y derivación social (`201 Created`) | Funcional / Positiva | Integración / Endpoint | Crítica | Misión `MIS-QA-H68-01` (`EN_CURSO`), cuadrilla `Cuadrilla QA H68 Alfa`, recurso consumible con stock 40 (15 asignados) y JWT de `delegado.kanban1@valdivia.cl` | `POST /api/misiones/f6830000-0000-4000-8000-000000000001/cerrar` con `resumen_faenas` (>=15 chars), `materiales_consumidos` (15 sacos), `horas_hombre: 6.5`, `estado_terreno: "CONTROLADO"`, `requiere_asistencia_social: true`, `latitud`, `longitud` | HTTP 201 Created creando `reporte_terreno` (`REPORTE_CUADRILLA`), actualizando `mision.estado = COMPLETADA`, `fecha_cierre`, hito `MISION_COMPLETADA` y descontando stock | HTTP 201 Created con reporte `75174f10-...`, `mision.estado: "COMPLETADA"`, `fechaCierre` ISO 8601, `recursosActualizados` (`40 -> 25`, `enUso: 0`) e hito `MISION_COMPLETADA` | APROBADO | 29/11/2026 00:32 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-02` | Cierre exitoso de misión sin materiales consumidos (`materiales_consumidos: []`) y sin incidente asociado (`PREVENCION`), liberando cuadrilla a `DISPONIBLE` | Funcional / Regla ICS | Integración / Endpoint | Crítica | Misión preventiva `MIS-QA-H68-03` (`incidente_id: null`, `EN_CURSO`) como última misión activa de `Cuadrilla QA H68 Alfa` | `POST /api/misiones/f6830000-0000-4000-8000-000000000003/cerrar` con `materiales_consumidos: []`, `horas_hombre: 2.25`, `estado_terreno: "ESTABLE"` y JWT del delegado | HTTP 201 Created con `incidente: null`, `recursosActualizados: []`, `mision.estado: "COMPLETADA"` y `cuadrilla.estado: "DISPONIBLE"` | HTTP 201 Created; PostgreSQL confirma `mision.estado = COMPLETADA`, `cuadrilla.estado = DISPONIBLE`, `incidente = null` y `reporte_terreno` con `materiales_consumidos = []` | APROBADO | 29/11/2026 00:32 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-03` | Desvinculación lógica automática en `cuadrilla_recurso` al agotar la totalidad de insumos asignados a la cuadrilla respetando `CHECK (cantidad_asignada > 0)` | Integridad / Base de Datos | Repositorio / Transacción | Alta | Asignación activa en `cuadrilla_recurso` (`cantidad_asignada: 15`) para recurso `Sacos de Arena QA H68` (`inventario: 40`, `en_uso: 15`) | Consumo de exactamente `15` unidades en `POST /api/misiones/f6830000-0000-4000-8000-000000000001/cerrar` | `recurso.cantidad_inventario = 25`, `cantidad_en_uso = 0` y `cuadrilla_recurso.activo = false` con `desvinculado_en IS NOT NULL` sin violar constraint | Verificado en PostgreSQL: `recurso` en `25 / 0 / DISPONIBLE` y `cuadrilla_recurso` con `activo = f` y `desvinculado_en` poblado | APROBADO | 29/11/2026 00:32 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-04` | Preservación del incidente en estado `EN_ATENCION` sin cierre automático (evaluación final diferida a H86) y propagación de `requiere_asistencia_social = true` | Regla de Negocio ICS | Repositorio / BD | Crítica | Incidente `INC-QA-H68-01` en estado `EN_ATENCION` con `requiere_asistencia_social = false` | Cierre de `MIS-QA-H68-01` con `requiere_asistencia_social: true` | `incidente.estado` permanece en `EN_ATENCION` (`fecha_cierre` nulo) y `requiere_asistencia_social` se actualiza a `true` | Verificado en respuesta JSON y PostgreSQL: `INC-QA-H68-01` mantiene `estado = EN_ATENCION` con `requiere_asistencia_social = t` | APROBADO | 29/11/2026 00:32 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-05` | Retención de `cuadrilla.estado = EN_MISION` cuando la cuadrilla posee otra misión activa simultánea pendiente | Regla de Negocio ICS | Repositorio / Integración | Alta | `Cuadrilla QA H68 Alfa` asignada simultáneamente a `MIS-QA-H68-01` y `MIS-QA-H68-03` (`EN_CURSO`) | Cierre de `MIS-QA-H68-01` mientras `MIS-QA-H68-03` sigue `EN_CURSO` | HTTP 201 Created manteniendo `cuadrilla.estado = EN_MISION` con mensaje informando misiones activas pendientes | HTTP 201 Created retornando `cuadrilla.estado: "EN_MISION"` y mensaje `"La cuadrilla mantiene misiones activas pendientes."` | APROBADO | 29/11/2026 00:32 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-06` | Rechazo de petición sin credenciales de autenticación (`401 Unauthorized`) | Seguridad / Autenticación | Route Handler | Crítica | Petición sin cabeceras `Authorization` ni `x-user-id` | `POST /api/misiones/d1000000-0000-4000-8000-000000000002/cerrar` sin cabeceras de autenticación | HTTP 401 Unauthorized con mensaje `"Se requiere cabecera de autenticación Authorization: Bearer <token>."` | HTTP 401 Unauthorized con el mensaje exacto esperado | APROBADO | 29/11/2026 00:30 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-07` | Rechazo RBAC para usuario con rol sin permiso `misiones:terreno:ejecutar` (`403 Forbidden`) | Seguridad / RBAC | Route Handler / Auth | Crítica | JWT válido de usuario `callcenter@valdivia.cl` (rol `Call Center`) | `POST /api/misiones/d1000000-0000-4000-8000-000000000002/cerrar` con `Authorization: Bearer <TOKEN_CALL>` | HTTP 403 Forbidden indicando ausencia del permiso `misiones:terreno:ejecutar` | HTTP 403 Forbidden: `{"message":"No cuenta con el permiso requerido: misiones:terreno:ejecutar"}` | APROBADO | 29/11/2026 00:30 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-08` | Rechazo horizontal cuando un Delegado de Cuadrilla intenta cerrar la misión asignada a otra cuadrilla (`403 Forbidden`) | Seguridad / Autorización | Repositorio / Endpoint | Crítica | JWT válido de `delegado.kanban2@valdivia.cl` intentando cerrar misión de `Cuadrilla Aguas Lluvias Alfa` | `POST /api/misiones/d1000000-0000-4000-8000-000000000002/cerrar` con `Authorization: Bearer <TOKEN_DEL2>` | HTTP 403 Forbidden bloqueando la operación y sin modificar la misión | HTTP 403 Forbidden: `{"message":"No está autorizado para enviar el informe técnico final ni cerrar una misión asignada a otra cuadrilla operativa."}` | APROBADO | 29/11/2026 00:30 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-09` | Rechazo por identificador `id` de misión con formato UUID inválido y por cuerpo JSON malformado (`400 Bad Request`) | Validación / Contrato | Route Handler / Zod | Media | JWT válido de `delegado.kanban1@valdivia.cl` | `POST /api/misiones/no-es-uuid/cerrar` (`{}`) y `POST /api/misiones/d1000000-.../cerrar` (`{malformed`) | HTTP 400 Bad Request detallando error en campo `id` y error de parseo JSON respectivamente | HTTP 400 Bad Request en ambos casos con mensajes estructurados esperados | APROBADO | 29/11/2026 00:30 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-10` | Rechazo de validación Zod ante `resumen_faenas` < 15 caracteres, `horas_hombre <= 0`, `estado_terreno` inválido y coordenada GPS sin paridad (`400 Bad Request`) | Validación / Esquema Zod | Route Handler / Schema | Alta | JWT válido de `delegado.kanban1@valdivia.cl` | Payload `{"resumen_faenas":"Muy corto","horas_hombre":0,"estado_terreno":"INVALIDO","latitud":-39.81}` | HTTP 400 Bad Request reportando los 4 errores en `errors` (`resumen_faenas`, `horas_hombre`, `estado_terreno`, `longitud`) | HTTP 400 Bad Request devolviendo los 4 errores exactos en el arreglo `errors` | APROBADO | 29/11/2026 00:30 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-11` | Rechazo por intento de consumir un recurso individual (vehículo o maquinaria con `es_individual = true`) (`400 Bad Request`) | Regla de Negocio / Inventario | Repositorio / Endpoint | Alta | Recurso `e1000000-0000-4000-8000-000000000001` (`Motobomba Caudal 4"`, `es_individual = true`) | `POST /api/misiones/d1000000-...-0002/cerrar` con `materiales_consumidos: [{"recurso_id":"e1000000-...-0001","cantidad":1}]` | HTTP 400 Bad Request impidiendo descontar vehículos o maquinaria como insumo consumible | HTTP 400 Bad Request: `"El recurso 'Motobomba Caudal 4\"' es un vehículo o maquinaria individual y no puede descontarse como insumo consumible."` | APROBADO | 29/11/2026 00:30 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-12` | Rechazo cuando un recurso consumido no existe (`404 Not Found`) o presenta stock insuficiente (`409 Conflict`) con rollback atómico | Integridad / Transacción | Repositorio / Endpoint | Alta | Recurso inexistente `b9999999-...-0099` y recurso `Sacos de Arena de Contención Fluvial` con `stock: 240` | Envío de `recurso_id` inexistente y envío de `cantidad: 9999` sobre `e1000000-...-0004` | HTTP 404 Not Found para recurso inexistente y HTTP 409 Conflict por stock insuficiente sin alterar misión ni stock | HTTP 404 Not Found y HTTP 409 Conflict (`consumo reportado: 9999, disponible para consumo: 240`) con integridad preservada | APROBADO | 29/11/2026 00:30 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-13` | Rechazo de cierre sobre misión sin cuadrilla asignada (`VERIFICACION`), misión en estado `DESPACHADA` y doble cierre de misión `COMPLETADA` (`409 Conflict`) | Regla de Negocio / Concurrencia | Repositorio / Endpoint | Crítica | Misiones `f3800000-...-0001` (`VERIFICACION`), `f4140000-...-0001` (`DESPACHADA`) y `f6830000-...-0001` (`COMPLETADA`) | `POST /api/misiones/{id}/cerrar` sobre cada una de las 3 misiones con JWT autorizado | HTTP 409 Conflict con mensajes específicos para falta de cuadrilla, estado `DESPACHADA` y misión ya completada | HTTP 409 Conflict exacto en los 3 escenarios bloqueando toda transición indebida | APROBADO | 29/11/2026 00:32 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-14` | Exposición del informe técnico final de cuadrilla, hito `MISION_COMPLETADA`, `horasHombre`, `materialesConsumidos` y `evaluaciones.reporteCuadrillaEnviado` en `GET /api/misiones/{id}` | Funcional / Trazabilidad | Servicio / Endpoint | Alta | Misión `f6830000-0000-4000-8000-000000000001` cerrada y permiso `misiones:terreno:ejecutar` habilitado en `GET /api/misiones/[id]` | `GET /api/misiones/f6830000-0000-4000-8000-000000000001` con `Authorization: Bearer <TOKEN_DEL1>` | HTTP 200 OK exponiendo `estado: COMPLETADA`, `evaluaciones.reporteCuadrillaEnviado: true`, `bitacoraTiempos` con `MISION_COMPLETADA` y `reportesTerreno[0]` completo | HTTP 200 OK retornando todos los campos de informe, materiales (`40 -> 25`), horas (`6.5`) e hito de cierre | APROBADO | 29/11/2026 00:32 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-15` | Proyección persistente post-cierre en Kanban (`GET /api/incidentes`): `faenasCuadrillaCompletadas`, `estadoTerrenoFinal`, `horasHombreRegistradas` y `totalReportesTerreno` | Funcional / Integración Kanban | Repositorio / Servicio | Alta | Incidente `INC-QA-H68-01` con misión de cuadrilla cerrada y sin otras misiones de cuadrilla activas | `GET /api/incidentes?busqueda=INC-QA-H68-01` con `Authorization: Bearer <TOKEN_ADMIN>` | HTTP 200 OK manteniendo `estado: "EN_ATENCION"` con `faenasCuadrillaCompletadas: true`, `estadoTerrenoFinal: "CONTROLADO"` y `requiereAsistenciaSocial: true` | HTTP 200 OK proyectando `faenasCuadrillaCompletadas: true`, `estadoTerrenoFinal: "CONTROLADO"`, `totalReportesTerreno: 2` y `estado: "EN_ATENCION"` | APROBADO | 29/11/2026 00:32 | (N/A) | fix(kanban): persistir estado post-cierre cuadrilla y asegurar emision socket/redis |
| `CP-H68-API-16` | Emisión de eventos WebSocket `mision:actualizada`, `incidente:actualizado`, `cuadrilla:actualizada` y `recurso:actualizado` hacia salas `encargado` y `mapa`, y tolerancia a fallos de Socket/Redis | Tiempo Real / Robustez | Servicio / Socket | Alta | Pruebas unitarias en `mision-cerrar.service.test.ts` y `socket-rooms.test.ts` | `npm test -- src/modules/misiones/__tests__/mision-cerrar.service.test.ts src/lib/socket/__tests__/socket-rooms.test.ts` | Emisión de los 4 eventos en cierre exitoso hacia salas `encargado` y `mapa` sin abortar respuesta HTTP si Redis/Socket falla | 6/6 pruebas aprobadas (`3` en servicio de cierre + `3` en salas WebSocket incluyendo fallback Redis y no-bloqueo ante error de socket) | APROBADO | 29/11/2026 00:28 | (N/A) | feat(socket): emitir mision:actualizada y cuadrilla:actualizada a salas encargado y mapa (HU-68) |
| `CP-H68-API-17` | Migración `059_cierre_mision_cuadrilla_campos_reporte.ts`: creación de `horas_hombre`, `materiales_consumidos`, constraint `chk_reporte_terreno_horas_hombre` y permisos RBAC | Base de Datos / Esquema | Migración / PostgreSQL | Alta | PostgreSQL 16 activo y migración `059` ejecutada | `npm run db:migrate`, verificación en `rol_permiso` y `npm test -- src/lib/db/migrations/__tests__/059_cierre_mision_cuadrilla_campos_reporte.test.ts` | Columnas `horas_hombre` (`NUMERIC(6,2)`), `materiales_consumidos` (`JSONB`) y permisos `misiones:terreno:ejecutar` + `recursos:leer` activos para `Delegado de Cuadrilla` | Migración aplicada, permisos confirmados en `rol_permiso` para `Administrador` y `Delegado de Cuadrilla`, y `2/2` tests unitarios aprobados | APROBADO | 29/11/2026 00:29 | (N/A) | feat(db): agregar migracion 059 con horas_hombre, materiales_consumidos y permiso recursos:leer (HU-68) |
| `CP-H68-API-18` | Registro del contrato OpenAPI 3.0 para `POST /api/misiones/{id}/cerrar` y esquemas `CerrarMisionCuadrillaBody`, `CerrarMisionCuadrillaResponse` y `RecursoConsumidoActualizado` | Contrato API / OpenAPI | Especificación OpenAPI | Alta | Servidor en puerto `3001` y generador en `src/lib/openapi/index.ts` | `GET http://localhost:3001/openapi.json` y `npm test -- src/app/openapi.json/__tests__/route.test.ts` | Ruta `/api/misiones/{id}/cerrar` documentada con `BearerAuth`, respuestas `201`, `400`, `401`, `403`, `404`, `409`, `500` y esquemas Zod registrados | `GET /openapi.json` expone el path y sus componentes correctamente; test de contrato OpenAPI aprobado (`1/1`) | APROBADO | 29/11/2026 00:29 | (N/A) | feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68) |
| `CP-H68-API-19` | Documentación técnica del endpoint `POST /api/misiones/{id}/cerrar`, eventos en tiempo real y diccionario de datos en `docs/api/misiones.md`, `docs/api/incidentes.md` y `docs/database/README.md` | Documentación | Documentación Técnica | Media | Archivos de documentación actualizados en la rama | Inspección de `git diff 147f2d4..HEAD -- docs/` | Reglas de negocio ICS, payload, errores HTTP, eventos WebSocket y columnas `horas_hombre` / `materiales_consumidos` documentados | Documentación actualizada en `docs/api/misiones.md`, `docs/api/incidentes.md` y `docs/database/README.md` | APROBADO | 29/11/2026 00:26 | (N/A) | docs(api): documentar endpoint POST /api/misiones/{id}/cerrar y migracion 059 en diccionario de datos (HU-68) |
| `CP-H68-API-20` | Ejecución completa de suites automatizadas Vitest (HU-68 y global) y análisis estático ESLint | Automatización / Calidad Estática | Unit / Service / Route / Repo | Alta | Entorno de pruebas Vitest y ESLint en `sgrai-api` | Ejecución de las 10 suites de HU-68, suite global `npm test` y `npm run lint` | 100% de pruebas unitarias aprobadas sin errores de ESLint | `59/59` tests directos de HU-68 (`10` archivos), `987/987` tests globales (`101` archivos en `7.10s`) y `0` errores en ESLint | APROBADO | 29/11/2026 00:28 | (N/A) | test(misiones): agregar pruebas unitarias para cierre de mision de cuadrilla, migracion 059 y salas WebSocket (HU-68) |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H68-API-01	Bypass de autenticación JWT y escalación a Administrador en producción mediante cabecera x-user-id en POST /api/misiones/{id}/cerrar	Seguridad / Autenticación	Route Handler / Endpoint	Crítica	Petición sin cabecera Authorization: Bearer inyectando UUID de Administrador en x-user-id	POST /api/misiones/00000000-0000-4000-8000-999999999999/cerrar con -H "x-user-id: 00000000-0000-4000-8000-000000000001" sin JWT	HTTP 401 Unauthorized (en producción x-user-id debe ser ignorada y exigirse JWT válido)	Código acepta x-user-id sin verificar NODE_ENV !== "production"; petición sin JWT es autenticada como Admin (esAdmin = true) y alcanza el repositorio retornando HTTP 404	ABIERTO	29/11/2026 00:30	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H68-API-02	Secuestro de evidencia multimedia (adjunto) de incidentes ajenos (IDOR) y envenenamiento de transacción PostgreSQL (25P02) en bloques try/catch sin SAVEPOINT	Seguridad / Integridad ACID	Repositorio / BD	Crítica	Adjunto f6840000-0000-4000-8000-000000000099 perteneciente al incidente ajeno INC-QA-AJENO-99 (f6800000-...-0099)	POST /api/misiones/f6830000-0000-4000-8000-000000000002/cerrar con adjunto_ids: ["f6840000-0000-4000-8000-000000000099"] y JWT de delegado	HTTP 403 Forbidden o 409 Conflict impidiendo reasignar evidencias de otro incidente o reporte, y sin catch {} mudos sobre trx	HTTP 201 Created; la API sobrescribe en PostgreSQL adjunto.incidente_id = f6800000-...-0001 y reporte_terreno_id = 8db01860-... robando la evidencia del incidente ajeno	ABIERTO	29/11/2026 00:32	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H68-API-03	Desfase de 130 commits respecto a develop, 13 conflictos de fusión y duplicidad de migraciones Kysely (052_ vs 051_ y 058_ vs 073_)	Integración / Base de Datos	Control de Versiones / Migraciones	Alta	Rama feature/H68-cierre-mision-cuadrilla comparada contra develop y BD sincronizada con develop	git rev-list --left-right --count develop...HEAD, git merge-tree --write-tree develop HEAD y npm run db:migrate	Rama sincronizada con develop sin conflictos de fusión y migración HU-68 numerada sobre 073_ sin duplicar 051_/073_	130 commits atrás de develop, 13 archivos con CONFLICTO (contenido) y migraciones 052_/058_ colisionando con 051_/073_ de develop	ABIERTO	29/11/2026 00:27	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H68-API-04	Condición de carrera (READ COMMITTED) en liberación de cuadrilla por falta de bloqueo pesimista sobre cuadrilla y consumo permitido de insumos en estado EN_MANTENCION	Concurrencia / Regla de Negocio ICS	Repositorio / BD	Alta	Recurso f6820000-0000-4000-8000-000000000002 en estado EN_MANTENCION (stock: 20) y cierre concurrente de misiones de una misma cuadrilla	POST /api/misiones/f6830000-0000-4000-8000-000000000002/cerrar consumiendo recurso EN_MANTENCION e inspección de mision.repository.ts:2688,3077-3118	Bloqueo FOR UPDATE sobre cuadrilla antes de evaluar otraMisionActiva y rechazo 409 Conflict al consumir recursos en EN_MANTENCION	HTTP 201 Created descontando inventario de recurso EN_MANTENCION (20 -> 13) y ausencia de .forUpdate() sobre cuadrilla exponiendo bloqueo permanente en EN_MISION	ABIERTO	29/11/2026 00:32	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H68-API-05	Bypass de validación Zod en CerrarMisionCuadrillaInputSchema: horas_hombre: 0.001 se redondea a 0.00 y duplicidad case-sensitive de recurso_id permite doble descuento	Validación / Esquema Zod	Schema / Repositorio	Media	Misión f6830000-0000-4000-8000-000000000002 en EN_CURSO y JWT del delegado asignado	POST /api/misiones/f6830000-0000-4000-8000-000000000002/cerrar con horas_hombre: 0.001 y materiales_consumidos repitiendo UUID en minúsculas y mayúsculas	HTTP 400 Bad Request rechazando horas_hombre que redondee a 0 y rechazando UUID duplicado sin distinguir mayúsculas/minúsculas	HTTP 201 Created persistiendo horas_hombre = 0.00 en reporte_terreno, mostrando horasHombreRegistradas: 0 en Kanban y descontando el mismo recurso dos veces (3 + 4 = 7)	ABIERTO	29/11/2026 00:32	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H68-API-06	Broadcast global sin filtro de salas en notificarIncidenteActualizado (exposición de reporte interno) y omisión de sala supervisor en Redis para emitirRecursoActualizado	Tiempo Real / Seguridad WebSocket	Socket / Redis	Media	Revisión de notificarIncidenteActualizado y emitirRecursoActualizado en src/lib/socket/index.ts	Inspección de src/lib/socket/index.ts:192-248, 284-309 frente a docs/api/misiones.md y CA-4	Difusión restringida únicamente a salas autorizadas (encargado, sala:encargados, mapa / supervisor) sin (io as any).emit(...) y con simetría total entre memoria y Redis	notificarIncidenteActualizado ejecuta (io as any).emit(...) filtrando reporteTerreno a todos los sockets y emitirRecursoActualizado solo publica en encargado vía Redis omitiendo supervisor	ABIERTO	29/11/2026 00:26	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H68-API-01	Cierre exitoso de misión de cuadrilla EN_CURSO con materiales consumidos, horas hombre, GPS y derivación social (201 Created)	Funcional / Positiva	Integración / Endpoint	Crítica	Misión MIS-QA-H68-01 (EN_CURSO), cuadrilla Cuadrilla QA H68 Alfa, recurso consumible con stock 40 (15 asignados) y JWT de delegado.kanban1@valdivia.cl	POST /api/misiones/f6830000-0000-4000-8000-000000000001/cerrar con resumen_faenas (>=15 chars), materiales_consumidos (15 sacos), horas_hombre: 6.5, estado_terreno: "CONTROLADO", requiere_asistencia_social: true, latitud, longitud	HTTP 201 Created creando reporte_terreno (REPORTE_CUADRILLA), actualizando mision.estado = COMPLETADA, fecha_cierre, hito MISION_COMPLETADA y descontando stock	HTTP 201 Created con reporte 75174f10-..., mision.estado: "COMPLETADA", fechaCierre ISO 8601, recursosActualizados (40 -> 25, enUso: 0) e hito MISION_COMPLETADA	APROBADO	29/11/2026 00:32	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-02	Cierre exitoso de misión sin materiales consumidos (materiales_consumidos: []) y sin incidente asociado (PREVENCION), liberando cuadrilla a DISPONIBLE	Funcional / Regla ICS	Integración / Endpoint	Crítica	Misión preventiva MIS-QA-H68-03 (incidente_id: null, EN_CURSO) como última misión activa de Cuadrilla QA H68 Alfa	POST /api/misiones/f6830000-0000-4000-8000-000000000003/cerrar con materiales_consumidos: [], horas_hombre: 2.25, estado_terreno: "ESTABLE" y JWT del delegado	HTTP 201 Created con incidente: null, recursosActualizados: [], mision.estado: "COMPLETADA" y cuadrilla.estado: "DISPONIBLE"	HTTP 201 Created; PostgreSQL confirma mision.estado = COMPLETADA, cuadrilla.estado = DISPONIBLE, incidente = null y reporte_terreno con materiales_consumidos = []	APROBADO	29/11/2026 00:32	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-03	Desvinculación lógica automática en cuadrilla_recurso al agotar la totalidad de insumos asignados a la cuadrilla respetando CHECK (cantidad_asignada > 0)	Integridad / Base de Datos	Repositorio / Transacción	Alta	Asignación activa en cuadrilla_recurso (cantidad_asignada: 15) para recurso Sacos de Arena QA H68 (inventario: 40, en_uso: 15)	Consumo de exactamente 15 unidades en POST /api/misiones/f6830000-0000-4000-8000-000000000001/cerrar	recurso.cantidad_inventario = 25, cantidad_en_uso = 0 y cuadrilla_recurso.activo = false con desvinculado_en IS NOT NULL sin violar constraint	Verificado en PostgreSQL: recurso en 25 / 0 / DISPONIBLE y cuadrilla_recurso con activo = f y desvinculado_en poblado	APROBADO	29/11/2026 00:32	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-04	Preservación del incidente en estado EN_ATENCION sin cierre automático (evaluación final diferida a H86) y propagación de requiere_asistencia_social = true	Regla de Negocio ICS	Repositorio / BD	Crítica	Incidente INC-QA-H68-01 en estado EN_ATENCION con requiere_asistencia_social = false	Cierre de MIS-QA-H68-01 con requiere_asistencia_social: true	incidente.estado permanece en EN_ATENCION (fecha_cierre nulo) y requiere_asistencia_social se actualiza a true	Verificado en respuesta JSON y PostgreSQL: INC-QA-H68-01 mantiene estado = EN_ATENCION con requiere_asistencia_social = t	APROBADO	29/11/2026 00:32	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-05	Retención de cuadrilla.estado = EN_MISION cuando la cuadrilla posee otra misión activa simultánea pendiente	Regla de Negocio ICS	Repositorio / Integración	Alta	Cuadrilla QA H68 Alfa asignada simultáneamente a MIS-QA-H68-01 y MIS-QA-H68-03 (EN_CURSO)	Cierre de MIS-QA-H68-01 mientras MIS-QA-H68-03 sigue EN_CURSO	HTTP 201 Created manteniendo cuadrilla.estado = EN_MISION con mensaje informando misiones activas pendientes	HTTP 201 Created retornando cuadrilla.estado: "EN_MISION" y mensaje "La cuadrilla mantiene misiones activas pendientes."	APROBADO	29/11/2026 00:32	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-06	Rechazo de petición sin credenciales de autenticación (401 Unauthorized)	Seguridad / Autenticación	Route Handler	Crítica	Petición sin cabeceras Authorization ni x-user-id	POST /api/misiones/d1000000-0000-4000-8000-000000000002/cerrar sin cabeceras de autenticación	HTTP 401 Unauthorized con mensaje "Se requiere cabecera de autenticación Authorization: Bearer <token>."	HTTP 401 Unauthorized con el mensaje exacto esperado	APROBADO	29/11/2026 00:30	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-07	Rechazo RBAC para usuario con rol sin permiso misiones:terreno:ejecutar (403 Forbidden)	Seguridad / RBAC	Route Handler / Auth	Crítica	JWT válido de usuario callcenter@valdivia.cl (rol Call Center)	POST /api/misiones/d1000000-0000-4000-8000-000000000002/cerrar con Authorization: Bearer <TOKEN_CALL>	HTTP 403 Forbidden indicando ausencia del permiso misiones:terreno:ejecutar	HTTP 403 Forbidden: {"message":"No cuenta con el permiso requerido: misiones:terreno:ejecutar"}	APROBADO	29/11/2026 00:30	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-08	Rechazo horizontal cuando un Delegado de Cuadrilla intenta cerrar la misión asignada a otra cuadrilla (403 Forbidden)	Seguridad / Autorización	Repositorio / Endpoint	Crítica	JWT válido de delegado.kanban2@valdivia.cl intentando cerrar misión de Cuadrilla Aguas Lluvias Alfa	POST /api/misiones/d1000000-0000-4000-8000-000000000002/cerrar con Authorization: Bearer <TOKEN_DEL2>	HTTP 403 Forbidden bloqueando la operación y sin modificar la misión	HTTP 403 Forbidden: {"message":"No está autorizado para enviar el informe técnico final ni cerrar una misión asignada a otra cuadrilla operativa."}	APROBADO	29/11/2026 00:30	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-09	Rechazo por identificador id de misión con formato UUID inválido y por cuerpo JSON malformado (400 Bad Request)	Validación / Contrato	Route Handler / Zod	Media	JWT válido de delegado.kanban1@valdivia.cl	POST /api/misiones/no-es-uuid/cerrar ({}) y POST /api/misiones/d1000000-.../cerrar ({malformed)	HTTP 400 Bad Request detallando error en campo id y error de parseo JSON respectivamente	HTTP 400 Bad Request en ambos casos con mensajes estructurados esperados	APROBADO	29/11/2026 00:30	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-10	Rechazo de validación Zod ante resumen_faenas < 15 caracteres, horas_hombre <= 0, estado_terreno inválido y coordenada GPS sin paridad (400 Bad Request)	Validación / Esquema Zod	Route Handler / Schema	Alta	JWT válido de delegado.kanban1@valdivia.cl	Payload {"resumen_faenas":"Muy corto","horas_hombre":0,"estado_terreno":"INVALIDO","latitud":-39.81}	HTTP 400 Bad Request reportando los 4 errores en errors (resumen_faenas, horas_hombre, estado_terreno, longitud)	HTTP 400 Bad Request devolviendo los 4 errores exactos en el arreglo errors	APROBADO	29/11/2026 00:30	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-11	Rechazo por intento de consumir un recurso individual (vehículo o maquinaria con es_individual = true) (400 Bad Request)	Regla de Negocio / Inventario	Repositorio / Endpoint	Alta	Recurso e1000000-0000-4000-8000-000000000001 (Motobomba Caudal 4", es_individual = true)	POST /api/misiones/d1000000-...-0002/cerrar con materiales_consumidos: [{"recurso_id":"e1000000-...-0001","cantidad":1}]	HTTP 400 Bad Request impidiendo descontar vehículos o maquinaria como insumo consumible	HTTP 400 Bad Request: "El recurso 'Motobomba Caudal 4\"' es un vehículo o maquinaria individual y no puede descontarse como insumo consumible."	APROBADO	29/11/2026 00:30	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-12	Rechazo cuando un recurso consumido no existe (404 Not Found) o presenta stock insuficiente (409 Conflict) con rollback atómico	Integridad / Transacción	Repositorio / Endpoint	Alta	Recurso inexistente b9999999-...-0099 y recurso Sacos de Arena de Contención Fluvial con stock: 240	Envío de recurso_id inexistente y envío de cantidad: 9999 sobre e1000000-...-0004	HTTP 404 Not Found para recurso inexistente y HTTP 409 Conflict por stock insuficiente sin alterar misión ni stock	HTTP 404 Not Found y HTTP 409 Conflict (consumo reportado: 9999, disponible para consumo: 240) con integridad preservada	APROBADO	29/11/2026 00:30	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-13	Rechazo de cierre sobre misión sin cuadrilla asignada (VERIFICACION), misión en estado DESPACHADA y doble cierre de misión COMPLETADA (409 Conflict)	Regla de Negocio / Concurrencia	Repositorio / Endpoint	Crítica	Misiones f3800000-...-0001 (VERIFICACION), f4140000-...-0001 (DESPACHADA) y f6830000-...-0001 (COMPLETADA)	POST /api/misiones/{id}/cerrar sobre cada una de las 3 misiones con JWT autorizado	HTTP 409 Conflict con mensajes específicos para falta de cuadrilla, estado DESPACHADA y misión ya completada	HTTP 409 Conflict exacto en los 3 escenarios bloqueando toda transición indebida	APROBADO	29/11/2026 00:32	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-14	Exposición del informe técnico final de cuadrilla, hito MISION_COMPLETADA, horasHombre, materialesConsumidos y evaluaciones.reporteCuadrillaEnviado en GET /api/misiones/{id}	Funcional / Trazabilidad	Servicio / Endpoint	Alta	Misión f6830000-0000-4000-8000-000000000001 cerrada y permiso misiones:terreno:ejecutar habilitado en GET /api/misiones/[id]	GET /api/misiones/f6830000-0000-4000-8000-000000000001 con Authorization: Bearer <TOKEN_DEL1>	HTTP 200 OK exponiendo estado: COMPLETADA, evaluaciones.reporteCuadrillaEnviado: true, bitacoraTiempos con MISION_COMPLETADA y reportesTerreno[0] completo	HTTP 200 OK retornando todos los campos de informe, materiales (40 -> 25), horas (6.5) e hito de cierre	APROBADO	29/11/2026 00:32	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-15	Proyección persistente post-cierre en Kanban (GET /api/incidentes): faenasCuadrillaCompletadas, estadoTerrenoFinal, horasHombreRegistradas y totalReportesTerreno	Funcional / Integración Kanban	Repositorio / Servicio	Alta	Incidente INC-QA-H68-01 con misión de cuadrilla cerrada y sin otras misiones de cuadrilla activas	GET /api/incidentes?busqueda=INC-QA-H68-01 con Authorization: Bearer <TOKEN_ADMIN>	HTTP 200 OK manteniendo estado: "EN_ATENCION" con faenasCuadrillaCompletadas: true, estadoTerrenoFinal: "CONTROLADO" y requiereAsistenciaSocial: true	HTTP 200 OK proyectando faenasCuadrillaCompletadas: true, estadoTerrenoFinal: "CONTROLADO", totalReportesTerreno: 2 y estado: "EN_ATENCION"	APROBADO	29/11/2026 00:32	(N/A)	fix(kanban): persistir estado post-cierre cuadrilla y asegurar emision socket/redis
CP-H68-API-16	Emisión de eventos WebSocket mision:actualizada, incidente:actualizado, cuadrilla:actualizada y recurso:actualizado hacia salas encargado y mapa, y tolerancia a fallos de Socket/Redis	Tiempo Real / Robustez	Servicio / Socket	Alta	Pruebas unitarias en mision-cerrar.service.test.ts y socket-rooms.test.ts	npm test -- src/modules/misiones/__tests__/mision-cerrar.service.test.ts src/lib/socket/__tests__/socket-rooms.test.ts	Emisión de los 4 eventos en cierre exitoso hacia salas encargado y mapa sin abortar respuesta HTTP si Redis/Socket falla	6/6 pruebas aprobadas (3 en servicio de cierre + 3 en salas WebSocket incluyendo fallback Redis y no-bloqueo ante error de socket)	APROBADO	29/11/2026 00:28	(N/A)	feat(socket): emitir mision:actualizada y cuadrilla:actualizada a salas encargado y mapa (HU-68)
CP-H68-API-17	Migración 059_cierre_mision_cuadrilla_campos_reporte.ts: creación de horas_hombre, materiales_consumidos, constraint chk_reporte_terreno_horas_hombre y permisos RBAC	Base de Datos / Esquema	Migración / PostgreSQL	Alta	PostgreSQL 16 activo y migración 059 ejecutada	npm run db:migrate, verificación en rol_permiso y npm test -- src/lib/db/migrations/__tests__/059_cierre_mision_cuadrilla_campos_reporte.test.ts	Columnas horas_hombre (NUMERIC(6,2)), materiales_consumidos (JSONB) y permisos misiones:terreno:ejecutar + recursos:leer activos para Delegado de Cuadrilla	Migración aplicada, permisos confirmados en rol_permiso para Administrador y Delegado de Cuadrilla, y 2/2 tests unitarios aprobados	APROBADO	29/11/2026 00:29	(N/A)	feat(db): agregar migracion 059 con horas_hombre, materiales_consumidos y permiso recursos:leer (HU-68)
CP-H68-API-18	Registro del contrato OpenAPI 3.0 para POST /api/misiones/{id}/cerrar y esquemas CerrarMisionCuadrillaBody, CerrarMisionCuadrillaResponse y RecursoConsumidoActualizado	Contrato API / OpenAPI	Especificación OpenAPI	Alta	Servidor en puerto 3001 y generador en src/lib/openapi/index.ts	GET http://localhost:3001/openapi.json y npm test -- src/app/openapi.json/__tests__/route.test.ts	Ruta /api/misiones/{id}/cerrar documentada con BearerAuth, respuestas 201, 400, 401, 403, 404, 409, 500 y esquemas Zod registrados	GET /openapi.json expone el path y sus componentes correctamente; test de contrato OpenAPI aprobado (1/1)	APROBADO	29/11/2026 00:29	(N/A)	feat(misiones): implementar informe tecnico final, consumo de insumos y endpoint POST /api/misiones/[id]/cerrar (HU-68)
CP-H68-API-19	Documentación técnica del endpoint POST /api/misiones/{id}/cerrar, eventos en tiempo real y diccionario de datos en docs/api/misiones.md, docs/api/incidentes.md y docs/database/README.md	Documentación	Documentación Técnica	Media	Archivos de documentación actualizados en la rama	Inspección de git diff 147f2d4..HEAD -- docs/	Reglas de negocio ICS, payload, errores HTTP, eventos WebSocket y columnas horas_hombre / materiales_consumidos documentados	Documentación actualizada en docs/api/misiones.md, docs/api/incidentes.md y docs/database/README.md	APROBADO	29/11/2026 00:26	(N/A)	docs(api): documentar endpoint POST /api/misiones/{id}/cerrar y migracion 059 en diccionario de datos (HU-68)
CP-H68-API-20	Ejecución completa de suites automatizadas Vitest (HU-68 y global) y análisis estático ESLint	Automatización / Calidad Estática	Unit / Service / Route / Repo	Alta	Entorno de pruebas Vitest y ESLint en sgrai-api	Ejecución de las 10 suites de HU-68, suite global npm test y npm run lint	100% de pruebas unitarias aprobadas sin errores de ESLint	59/59 tests directos de HU-68 (10 archivos), 987/987 tests globales (101 archivos en 7.10s) y 0 errores en ESLint	APROBADO	29/11/2026 00:28	(N/A)	test(misiones): agregar pruebas unitarias para cierre de mision de cuadrilla, migracion 059 y salas WebSocket (HU-68)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables

### 5.1 Auditoría de Integración Git, Migraciones Kysely, Vitest y ESLint

#### 5.1.1 Verificación de Divergencia y Conflictos contra `develop` (`BUG-H68-API-03`)
```bash
git rev-list --left-right --count develop...HEAD
git merge-tree --write-tree develop HEAD | grep "CONFLICTO"
```

**Salida de Consola:**
```text
130	8
CONFLICTO (contenido): Conflicto de fusión en docs/api/misiones.md
CONFLICTO (contenido): Conflicto de fusión en docs/database/README.md
CONFLICTO (contenido): Conflicto de fusión en src/app/api/misiones/[id]/__tests__/route.test.ts
CONFLICTO (contenido): Conflicto de fusión en src/lib/db/seed-kanban.ts
CONFLICTO (contenido): Conflicto de fusión en src/lib/socket/index.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/incidentes/__tests__/incidente-kanban.service.test.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/incidentes/incidente-kanban.repository.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/incidentes/incidente-kanban.schema.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/incidentes/incidente-kanban.service.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/incidentes/prioridad.repository.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/misiones/mision.repository.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/misiones/mision.schema.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/misiones/mision.service.ts
```

#### 5.1.2 Ejecución de Migraciones Kysely (`CP-H68-API-17` y `BUG-H68-API-03`)
```bash
npm run db:migrate
```

**Salida de Consola:**
```text
Ejecutando migraciones Kysely de base de datos...
[RECONCILIACIÓN] Migración renumerada actualizada en kysely_migration: "051_permiso_misiones_terreno_verificar" -> "052_permiso_misiones_terreno_verificar"
[RECONCILIACIÓN] Migración renumerada actualizada en kysely_migration: "073_permiso_reportes_crear_y_adjuntos" -> "058_permiso_reportes_crear_y_adjuntos"
[OK] Migración Kysely ejecutada con éxito: "059_cierre_mision_cuadrilla_campos_reporte"
Todas las migraciones se completaron correctamente.
```

#### 5.1.3 Suite Directa de Pruebas Automatizadas HU-68 (`CP-H68-API-16/17/18/20`)
```bash
npm test -- \
  src/app/api/misiones/[id]/cerrar/__tests__/route.test.ts \
  src/modules/misiones/__tests__/mision-cerrar.schema.test.ts \
  src/modules/misiones/__tests__/mision-cerrar.service.test.ts \
  src/modules/misiones/__tests__/mision-cerrar.repository.test.ts \
  src/lib/db/migrations/__tests__/059_cierre_mision_cuadrilla_campos_reporte.test.ts \
  src/lib/socket/__tests__/socket-rooms.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  src/app/api/misiones/[id]/__tests__/route.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.schema.test.ts \
  src/modules/incidentes/__tests__/incidente-kanban.service.test.ts
```

**Salida de Consola:**
```text
 RUN  v3.2.7 /home/ds2fery/Documentos/Proyecto/sgrai-uach/api

 ✓ src/lib/socket/__tests__/socket-rooms.test.ts (3 tests) 15ms
 ✓ src/modules/incidentes/__tests__/incidente-kanban.service.test.ts (7 tests) 15ms
 ✓ src/lib/db/migrations/__tests__/059_cierre_mision_cuadrilla_campos_reporte.test.ts (2 tests) 8ms
 ✓ src/modules/misiones/__tests__/mision-cerrar.schema.test.ts (7 tests) 20ms
 ✓ src/modules/incidentes/__tests__/incidente-kanban.schema.test.ts (12 tests) 22ms
 ✓ src/app/api/misiones/[id]/cerrar/__tests__/route.test.ts (6 tests) 41ms
 ✓ src/modules/misiones/__tests__/mision-cerrar.repository.test.ts (10 tests) 21ms
 ✓ src/modules/misiones/__tests__/mision-cerrar.service.test.ts (3 tests) 22ms
 ✓ src/app/api/misiones/[id]/__tests__/route.test.ts (8 tests) 19ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 182ms

 Test Files  10 passed (10)
      Tests  59 passed (59)
   Duration  1.38s
```

#### 5.1.4 Suite Global y ESLint (`CP-H68-API-20`)
```bash
npm test && npm run lint
```

**Salida Resumida:**
```text
 Test Files  101 passed (101)
      Tests  987 passed (987)
   Duration  7.10s

eslint -> ✖ 1 problem (0 errors, 1 warning — fuera del alcance de HU-68)
```

---

### 5.2 Pruebas Replicables HTTP mediante cURL (`POST /api/misiones/[id]/cerrar`)

#### Obtención de Tokens JWT Reales
```bash
TOKEN_DEL1=$(curl -sS -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"delegado.kanban1@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d = JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token);')

TOKEN_DEL2=$(curl -sS -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"delegado.kanban2@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d = JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token);')

TOKEN_CALL=$(curl -sS -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d = JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token);')

TOKEN_ADMIN=$(curl -sS -X POST "http://localhost:3001/api/seguridad/login" \
  -H "Content-Type: application/json" \
  -d '{"identificador":"admin@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e 'const d = JSON.parse(require("fs").readFileSync(0,"utf8")); console.log(d.token);')
```

#### Caso 1: Rechazo Sin Autenticación (`401 Unauthorized` — `CP-H68-API-06`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/d1000000-0000-4000-8000-000000000002/cerrar" \
  -H "Content-Type: application/json" \
  -d '{"resumen_faenas":"Despeje completo de sumidero obstruido en sector norte.","horas_hombre":4,"estado_terreno":"CONTROLADO"}'
```

**Respuesta HTTP/JSON:**
```http
HTTP/1.1 401 Unauthorized
content-type: application/json

{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
```

#### Caso 2: Reproducción de Bypass de Autenticación vía `x-user-id` Sin JWT (`BUG-H68-API-01`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/00000000-0000-4000-8000-999999999999/cerrar" \
  -H "Content-Type: application/json" \
  -H "x-user-id: 00000000-0000-4000-8000-000000000001" \
  -d '{"resumen_faenas":"Despeje completo de sumidero obstruido en sector norte.","horas_hombre":4,"estado_terreno":"CONTROLADO"}'
```

**Respuesta Obtenida (Defecto Confirmado — Omite `401` y Autentica como Administrador):**
```http
HTTP/1.1 404 Not Found
content-type: application/json

{"message":"No se encontró ninguna misión con el identificador proporcionado."}
```

#### Caso 3: Rechazo RBAC y Rechazo Horizontal de Otra Cuadrilla (`403 Forbidden` — `CP-H68-API-07` y `CP-H68-API-08`)
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/d1000000-0000-4000-8000-000000000002/cerrar" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_CALL" \
  -d '{"resumen_faenas":"Despeje completo de sumidero obstruido en sector norte.","horas_hombre":4,"estado_terreno":"CONTROLADO"}'

curl -s -i -X POST "http://localhost:3001/api/misiones/d1000000-0000-4000-8000-000000000002/cerrar" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_DEL2" \
  -d '{"resumen_faenas":"Despeje completo de sumidero obstruido en sector norte.","horas_hombre":4,"estado_terreno":"CONTROLADO"}'
```

**Respuestas HTTP/JSON:**
```http
HTTP/1.1 403 Forbidden
{"message":"No cuenta con el permiso requerido: misiones:terreno:ejecutar"}
```
```http
HTTP/1.1 403 Forbidden
{"message":"No está autorizado para enviar el informe técnico final ni cerrar una misión asignada a otra cuadrilla operativa."}
```

#### Caso 4: Validaciones Zod, Recurso Individual, Recurso Inexistente y Conflictos de Estado/Stock (`CP-H68-API-09` a `CP-H68-API-13`)
```bash
# Validación múltiple Zod (400)
curl -s -i -X POST "http://localhost:3001/api/misiones/d1000000-0000-4000-8000-000000000002/cerrar" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_DEL1" \
  -d '{"resumen_faenas":"Muy corto","horas_hombre":0,"estado_terreno":"INVALIDO","latitud":-39.81}'

# Consumo de maquinaria individual (400)
curl -s -i -X POST "http://localhost:3001/api/misiones/d1000000-0000-4000-8000-000000000002/cerrar" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_DEL1" \
  -d '{"resumen_faenas":"Despeje completo de sumidero obstruido en sector norte.","horas_hombre":4,"estado_terreno":"CONTROLADO","materiales_consumidos":[{"recurso_id":"e1000000-0000-4000-8000-000000000001","cantidad":1}]}'

# Stock insuficiente (409)
curl -s -i -X POST "http://localhost:3001/api/misiones/d1000000-0000-4000-8000-000000000002/cerrar" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_DEL1" \
  -d '{"resumen_faenas":"Despeje completo de sumidero obstruido en sector norte.","horas_hombre":4,"estado_terreno":"CONTROLADO","materiales_consumidos":[{"recurso_id":"e1000000-0000-4000-8000-000000000004","cantidad":9999}]}'

# Misión sin cuadrilla - VERIFICACION (409) y Misión DESPACHADA (409)
curl -s -i -X POST "http://localhost:3001/api/misiones/f3800000-0000-4000-8000-000000000001/cerrar" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_DEL1" \
  -d '{"resumen_faenas":"Despeje completo de sumidero obstruido en sector norte.","horas_hombre":4,"estado_terreno":"CONTROLADO"}'

curl -s -i -X POST "http://localhost:3001/api/misiones/f4140000-0000-4000-8000-000000000001/cerrar" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ADMIN" \
  -d '{"resumen_faenas":"Despeje completo de sumidero obstruido en sector norte.","horas_hombre":4,"estado_terreno":"CONTROLADO"}'
```

**Respuestas HTTP/JSON Obtenidas:**
```http
HTTP/1.1 400 Bad Request
{"message":"Datos de entrada inválidos para el informe técnico final y cierre de misión.","errors":[{"campo":"resumen_faenas","mensaje":"El resumen de faenas ejecutadas es obligatorio y debe contener al menos 15 caracteres."},{"campo":"horas_hombre","mensaje":"Las horas hombre invertidas deben ser mayores a 0."},{"campo":"estado_terreno","mensaje":"Debe seleccionar una evaluación válida para el estado final del terreno (CONTROLADO, ESTABLE, FINALIZADO, REQUIERE_SEGUIMIENTO, CRITICO o INACCESIBLE)."},{"campo":"longitud","mensaje":"Debe proporcionar tanto latitud como longitud si incluye coordenadas GPS."}]}
```
```http
HTTP/1.1 400 Bad Request
{"message":"El recurso 'Motobomba Caudal 4\"' es un vehículo o maquinaria individual y no puede descontarse como insumo consumible.","errors":[{"campo":"cierre","mensaje":"El recurso 'Motobomba Caudal 4\"' es un vehículo o maquinaria individual y no puede descontarse como insumo consumible."}]}
```
```http
HTTP/1.1 409 Conflict
{"message":"Stock insuficiente para el recurso 'Sacos de Arena de Contención Fluvial' (consumo reportado: 9999, disponible para consumo: 240)."}
```
```http
HTTP/1.1 409 Conflict
{"message":"La misión indicada no tiene una cuadrilla operativa asignada para ser cerrada."}
```
```http
HTTP/1.1 409 Conflict
{"message":"La cuadrilla debe reportar llegada o iniciar la misión antes de enviar el informe técnico final y cerrarla."}
```

#### Caso 5: Cierre Exitoso con Insumos, Doble Cierre (`409`) y Cierre Sin Insumos Liberando Cuadrilla (`CP-H68-API-01` a `CP-H68-API-05`, `CP-H68-API-14/15`)
```bash
# Cierre con 15 sacos consumidos, GPS y asistencia social
curl -s -i -X POST "http://localhost:3001/api/misiones/f6830000-0000-4000-8000-000000000001/cerrar" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_DEL1" \
  -d '{
    "resumen_faenas": "Despeje completo de sumidero obstruido e instalacion de barrera de 15 sacos de arena en Av. Picarte 900.",
    "materiales_consumidos": [
      {"recurso_id": "f6820000-0000-4000-8000-000000000001", "cantidad": 15, "observacion": "Contencion perimetral"}
    ],
    "horas_hombre": 6.5,
    "estado_terreno": "CONTROLADO",
    "observaciones": "Calzada habilitada al transito.",
    "requiere_asistencia_social": true,
    "latitud": -39.819588,
    "longitud": -73.245209
  }'
```

**Fragmento de Respuesta (`HTTP 201 Created`):**
```json
{
  "message": "Informe técnico final registrado y misión cerrada exitosamente. La cuadrilla mantiene misiones activas pendientes.",
  "data": {
    "reporteTerreno": {
      "id": "75174f10-ad3c-4496-8bac-107d1a99550a",
      "tipoReporte": "REPORTE_CUADRILLA",
      "estadoTerreno": "CONTROLADO",
      "horasHombre": 6.5,
      "requiereAsistenciaSocial": true,
      "materialesConsumidos": [
        {
          "recursoId": "f6820000-0000-4000-8000-000000000001",
          "nombre": "Sacos de Arena QA H68",
          "cantidad": 15,
          "unidad": "sacos",
          "stockAnterior": 40,
          "stockPosterior": 25
        }
      ]
    },
    "mision": {
      "codigo": "MIS-QA-H68-01",
      "estado": "COMPLETADA",
      "fechaCierre": "2026-11-29T03:32:27.263Z"
    },
    "cuadrilla": {
      "nombre": "Cuadrilla QA H68 Alfa",
      "estado": "EN_MISION"
    },
    "incidente": {
      "codigo": "INC-QA-H68-01",
      "estado": "EN_ATENCION",
      "requiereAsistenciaSocial": true
    },
    "recursosActualizados": [
      {
        "id": "f6820000-0000-4000-8000-000000000001",
        "cantidadConsumida": 15,
        "cantidadInventarioAnterior": 40,
        "cantidadInventarioActual": 25,
        "cantidadEnUsoActual": 0,
        "estado": "DISPONIBLE"
      }
    ],
    "hito": {
      "hito": "MISION_COMPLETADA",
      "latitud": -39.819588,
      "longitud": -73.245209
    }
  }
}
```

#### Caso 6: Reproducción Conjunta de `BUG-H68-API-02`, `BUG-H68-API-04` y `BUG-H68-API-05`
```bash
curl -s -i -X POST "http://localhost:3001/api/misiones/f6830000-0000-4000-8000-000000000002/cerrar" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_DEL1" \
  -d '{
    "resumen_faenas": "Reproduccion QA de secuestro de adjunto ajeno, horas 0.001 y duplicado case-sensitive en recurso en mantencion.",
    "materiales_consumidos": [
      {"recurso_id": "f6820000-0000-4000-8000-000000000002", "cantidad": 3},
      {"recurso_id": "F6820000-0000-4000-8000-000000000002", "cantidad": 4}
    ],
    "horas_hombre": 0.001,
    "estado_terreno": "CONTROLADO",
    "adjunto_ids": ["f6840000-0000-4000-8000-000000000099"]
  }'
```

**Evidencia en PostgreSQL Post-Ejecución (Defectos Confirmados):**
```text
recurso:
  f6820000-0000-4000-8000-000000000002 | Cal Viva 20kg QA Mantencion | cantidad_inventario: 13 (desde 20) | estado: EN_MANTENCION

adjunto:
  f6840000-0000-4000-8000-000000000099 | evidencia_otro_incidente.jpg | incidente_id: f6800000-0000-4000-8000-000000000001 (robado de ...0099) | reporte_terreno_id: 8db01860-c8fe-4ab3-b917-c98285ae4ff9

reporte_terreno:
  f6830000-0000-4000-8000-000000000002 | REPORTE_CUADRILLA | horas_hombre: 0.00 | n_mat: 2 | estado_terreno: CONTROLADO
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación

| Criterio de Aceptación (CA) | Casos de Prueba Asociados | Estado en Backend (`sgrai-api`) | Observaciones Técnicas |
|---|---|:---:|---|
| **CA-1:** La PWA debe proveer una interfaz accesible para el Delegado de Cuadrilla con la opción 'Finalizar Misión e Informe Técnico'. | *(Alcance Frontend `sgrai-pwa`)* | ⚪ **N/A EN API** | Responsabilidad de interfaz de usuario en el repositorio `sgrai-pwa`. |
| **CA-2:** El formulario debe capturar: Resumen de faenas ejecutadas (`resumen_faenas`, obligatorio, mín 15 caracteres), Listado de materiales consumidos con desglose de cantidades, Horas hombre invertidas y evaluación del estado final del terreno. | `CP-H68-API-01`, `CP-H68-API-02`, `CP-H68-API-09` a `12`, `CP-H68-API-18`, `BUG-H68-API-04`, `BUG-H68-API-05` | 🟡 **PARCIAL** | Contrato Zod/OpenAPI operativo en flujos nominales, pero afectado por redondeo de `horas_hombre` a `0.00`, duplicidad case-sensitive de `recurso_id` (`BUG-H68-API-05`) y consumo sobre recursos `EN_MANTENCION` (`BUG-H68-API-04`). |
| **CA-3:** Al enviar el informe, la API debe ejecutar una transacción atómica: (1) Crear registro en `reporte_terreno` vinculado a la misión, (2) Actualizar `mision.estado = 'COMPLETADA'` con `fecha_cierre = CURRENT_TIMESTAMP`, (3) Transicionar `cuadrilla.estado = 'DISPONIBLE'`, y (4) Registrar el hito de término en `mision_hito`. | `CP-H68-API-01` a `05`, `CP-H68-API-13` a `15`, `CP-H68-API-17`, `BUG-H68-API-02`, `BUG-H68-API-03`, `BUG-H68-API-04` | 🔴 **NO CUMPLIDO** | Flujo atómico nominal validado (incluyendo preservación del incidente para H86), pero bloqueado por IDOR en `adjunto` y `try/catch` sin `SAVEPOINT` (`BUG-H68-API-02`), falta de bloqueo `FOR UPDATE` sobre `cuadrilla` (`BUG-H68-API-04`) y conflictos de migraciones con `develop` (`BUG-H68-API-03`). |
| **CA-4:** El sistema debe emitir los eventos WebSocket `mision:actualizada` e `incidente:actualizado` hacia las salas `encargado` y `mapa`. | `CP-H68-API-16`, `BUG-H68-API-06` | 🟡 **PARCIAL** | Los eventos se emiten hacia `encargado` y `mapa`, pero `notificarIncidenteActualizado` filtra datos internos por broadcast global `(io as any).emit` y `emitirRecursoActualizado` omite `supervisor` en Redis (`BUG-H68-API-06`). |
| **CA-5:** El endpoint `POST /api/misiones/{id}/cerrar` debe requerir permiso RBAC `misiones:terreno:ejecutar`. | `CP-H68-API-06`, `CP-H68-API-07`, `CP-H68-API-08`, `CP-H68-API-17`, `BUG-H68-API-01` | 🔴 **NO CUMPLIDO** | Aunque el permiso RBAC y el control horizontal funcionan con JWT, la aceptación incondicional de `x-user-id` en producción permite evadir la autenticación y escalar a Administrador (`BUG-H68-API-01`). |


# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-75 — Cerrar Operativo de Recuperación (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP / Recuperación y Misiones (`sgrai-api` — `POST /api/eventos-atp/recuperacion/[id]/cerrar` y `POST /api/misiones/[id]/reportar-cierre-recuperacion`).  
> **Historia de Usuario:** HU-75 — *"Como Encargado Quiero decretar la conclusión formal de un operativo de recuperación una vez entregadas las ayudas o rehabilitado el sector. Para cerrar el evento en el sistema, liberar los recursos y devolver al inventario los insumos remanentes no consumidos."*  
> **Desarrollador Asignado:** zetastormy  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/H75-cerrar-operativo-recuperacion`  
> **Commits Evaluados en la Rama:**  
> * `feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75)`  
> * `feat(eventos-atp): definir esquemas zod y contrato openapi para cierre de recuperacion (HU-75)`  
> * `fix(socket): publicar recuperacion:actualizada en salas encargado y mapa via redis (HU-75)`  
> * `feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)`  
> * `feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75)`  
> * `test(eventos-atp): pruebas de recalculo de inventario, servicio, ruta y migracion de cierre (HU-75)`  
> * `chore(seed): agregar fixture seed:h75 para cierre de operativos`  
> * `docs(api): documentar cierre de operativo de recuperacion (HU-75)`  
> * `fix(misiones): validar estado de patrulla segun tipo_mision al aceptar mision`  
> * `test(misiones): cubrir aceptacion de mision RECUPERACION en mision-aceptar.repository`  
> * `fix(misiones): incluir mision.tipo_mision en select de aceptarMisionPatrullaRepo y corregir tipado en test`  
> * `feat(misiones): habilitar transicion a EN_EJECUCION al aceptar y endpoint de reporte de cierre desde patrulla`  
> * `fix(socket): deduplicar emision de recuperacion:actualizada entre salas operativas`  
>  
> **Fecha de Auditoría Inicial:** 30/11/2026 13:24.  
> **Fecha de Re-Test:** (Pendiente).  
> **Estado de Certificación:** 🔴 **RECHAZADO / CAMBIOS SOLICITADOS (6 Defectos Reales Abiertos: 3 Críticos, 2 Altos, 1 Medio)**.

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se ejecutó la auditoría técnica integral sobre la rama `feature/H75-cerrar-operativo-recuperacion` mediante inspección forense de código fuente, contraste contra la rama de integración `develop`, verificación de migraciones Kysely (`npm run db:migrate`), ejecución del fixture `npm run seed:h75`, análisis estático ESLint (`npm run lint`), ejecución de pruebas automatizadas Vitest (suite dirigida de HU-75/OpenAPI y suite global), validación de contratos OpenAPI 3.0 (`GET /openapi.json`), pruebas funcionales y negativas en vivo sobre PostgreSQL 16 y verificación de emisión WebSocket en tiempo real sobre Socket.io (`encargado`, `mapa` y `sala:encargados`).

Si bien el flujo base de cierre para un operativo unitario con recursos a granel del modelo HU-29/HU-74 responde `HTTP 200 OK`, persiste trazabilidad (`fecha_cierre`, `observaciones_cierre`, `cerrado_por_id`, `cantidad_consumida`, `cantidad_devuelta`, `devuelto_en`) y emite `recuperacion:actualizada` deduplicado hacia `encargado`, `mapa` y `sala:encargados`, la auditoría detectó **6 defectos reales** —tres de severidad **CRÍTICA**, dos **ALTA** y uno **MEDIA**— que impiden certificar la historia para su integración en `develop`:

1. **Inconsistencia de Inventario (`BUG-H75-API-01` — Crítica):** Al cerrar operativos con activos individuales (`es_individual = true`), `liberarRecursoIndividual` cambia `estado = 'DISPONIBLE'` sin decrementar `recurso.cantidad_en_uso`, dejando el activo permanentemente bloqueado (`disponible_real = 0`). Además, ante recursos a granel reservados vía HU-32 (modelo ya integrado en `develop` mediante `cantidad_en_uso` y `recuperacion_recurso.mision_id`), el cierre suma el remanente a `cantidad_inventario` sin liberar `cantidad_en_uso`, generando stock fantasma (`50 -> 56`) y fuga permanente en `cantidad_en_uso = 10`.
2. **Cierre Incompleto Multi-Misión / Multi-Patrulla (`BUG-H75-API-02` — Crítica):** `buscarMisionParaCierrePorRecuperacionId` utiliza `.executeTakeFirst()` sin `ORDER BY` ni `.forUpdate()`. En operativos con más de una misión/patrulla (o con una misión previa `RECHAZADA`), únicamente se cierra una misión y se libera una patrulla, dejando el resto huérfanas en `EN_CURSO` y `EN_RECUPERACION`.
3. **Desfase con `develop` y Fallo de Fixture (`BUG-H75-API-03` — Crítica):** La rama acumula **181 commits de desfase** respecto a `develop` con **9 conflictos de contenido** en archivos troncales (`git merge-tree`). Adicionalmente, `npm run seed:h75` aborta con error SQL `42703` (`column "creado_por_id" of relation "patrulla_verificadora" does not exist`) dejando datos parciales al carecer de transacción.
4. **Cierre de Registros con Baja Lógica y Reactivación de Patrullas Desactivadas (`BUG-H75-API-04` — Alta):** `bloquearRecuperacionPorId` no filtra `eliminado_en IS NULL`, permitiendo cerrar operativos eliminados lógicamente (`HTTP 200`). Asimismo, `cerrarRecuperacionService` actualiza `patrulla_verificadora.estado = 'DISPONIBLE'` incluso si la patrulla fue dada de baja (`activo = false`, `eliminado_en IS NOT NULL`) o estaba en `NO_DISPONIBLE`, y `actualizarEstadoPersonalLider` sobrescribe `usuario.estado_operativo` y `personal.disponible_terreno` sin resguardos.
5. **Defectos en Endpoint Complementario `POST /api/misiones/[id]/reportar-cierre-recuperacion` (`BUG-H75-API-05` — Alta):** Acepta `HTTP 200` con consumo `> 0` sobre activos individuales, `recursoId` duplicados y coordenadas GPS sin paridad (`latitud` huérfana); omite las columnas de migración `082` en `src/lib/db/types.ts` (evadiendo tipado con `as never`); sobrescribe `fechaInicio: null` en `mision:actualizada`; carece de pruebas automatizadas y de documentación en `/docs/api/`.
6. **Contrato OpenAPI, Bloqueo `FOR UPDATE` e Historial (`BUG-H75-API-06` — Media):** Ambos endpoints omiten `security: [{ BearerAuth: [] }]` y anuncian el header `x-user-id` (que responde `401 Unauthorized` al invocarse); `listarAsignacionesPendientesDevolucion` ejecuta `.forUpdate()` sin tabla calificada ni orden sobre un `INNER JOIN` anulando la prevención de deadlocks; y `GET /api/eventos-atp/recuperacion/[id]` expone `registradoPor: null` en el evento de cierre pese a existir `cerrado_por_id`.

| Métrica de Calidad | Auditoría Inicial (30/11/2026) | Observaciones Técnicas |
|---|:---:|---|
| **Total de Casos de Prueba en Matriz** | **26** | 6 Defectos Abiertos (`BUG-H75-API-01` a `06`) + 20 Casos Funcionales, RBAC, Validación, Persistencia y WebSocket (`CP-H75-API-01` a `20`) |
| **Casos Aprobados (Pass)** | **20** | Flujo unitario granel HU-29/74, RBAC, validaciones Zod/negocio, idempotencia `409`, migración `081`, Socket.io salas `encargado`/`mapa` y suites Vitest |
| **Defectos Abiertos (Failed)** | **6** | 3 Críticos (`BUG-01`, `BUG-02`, `BUG-03`), 2 Altos (`BUG-04`, `BUG-05`), 1 Medio (`BUG-06`) |
| **Casos Bloqueados (Blocked)** | **0** | Sin bloqueos de infraestructura externa (PostgreSQL 16 y Redis activos localmente) |
| **Tasa de Aprobación Global (% Pass)** | **76.9%** | Insuficiente para aprobación; se requieren correcciones antes de integrar en `develop` |
| **Suite Dirigida HU-75 y OpenAPI (Vitest)** | **38/38 tests pass** | 5 archivos (`route.test.ts` 9, `recuperacion.cerrar.service.test.ts` 17, `081` 2, `mision-aceptar.repository.test.ts` 9, `openapi` 1) |
| **Suite Global del Repositorio (`npm test`)** | **911/911 tests pass** | 76 archivos ejecutados en `7.64s` sin fallos (sin cobertura para `reportar-cierre-recuperacion`) |
| **Análisis Estático (`npm run lint`)** | **0 errores** | Ejecución limpia sin errores ESLint |
| **Migraciones Kysely (`npm run db:migrate`)** | **Exit code 0** | `081_recuperacion_cierre_inventario` y `082_recuperacion_reporte_patrulla` aplicadas correctamente |
| **Fixture QA (`npm run seed:h75`)** | 🔴 **Exit code 1** | Error PostgreSQL `42703`: columna `creado_por_id` inexistente en `patrulla_verificadora` |
| **Integración con `develop` (`merge-tree`)** | 🔴 **9 conflictos** | Rama `181` commits detrás de `develop` |

---

## 2. Registro Técnico de Defectos Abiertos

### `BUG-H75-API-01`: Inconsistencia de Stock al Reintegrar Activos Individuales (`cantidad_en_uso` Sin Decrementar) e Incompatibilidad con Reservas de HU-32 (`cantidad_en_uso` vs `cantidad_inventario`)
* **Severidad:** **CRÍTICA** (Corrupción de Inventario Logístico, Bloqueo Permanente de Activos e Incumplimiento del Criterio de Aceptación 3).
* **Estado:** 🔴 **`ABIERTO`** (Pendiente de corrección y Re-Test).
* **Archivos Afectados:**
  * `src/modules/eventos-atp/recuperacion.repository.ts` (Líneas 161-222 y 503-523)
  * `src/modules/eventos-atp/recuperacion.service.ts` (Líneas 865-903)
* **Descripción Técnica:**  
  1. **Activos individuales (`es_individual = true`):** Al asignar un activo individual (tanto en el modelo HU-29/HU-74 de `develop` como en HU-32), `recurso.cantidad_en_uso` se incrementa en `1` y `estado` pasa a `'ASIGNADO'`. Al cerrar el operativo en HU-75, `liberarRecursoIndividual` únicamente ejecuta `SET estado = 'DISPONIBLE'` sin decrementar `cantidad_en_uso`. Como resultado, el activo queda con `cantidad_inventario = 1`, `cantidad_en_uso = 1` y `disponible_real = 0`, quedando bloqueado para cualquier asignación futura. Adicionalmente, el guard `if (recurso.estado !== "ASIGNADO") return recurso;` omite liberar activos en estado `'BAJO_STOCK'` con unidades en uso.
  2. **Recursos no serializados asignados mediante HU-32 (`POST /api/eventos-atp/recuperacion/[id]/asignar`, ya integrado en `develop`):** Las asignaciones de HU-32 registran `recuperacion_recurso.mision_id` e incrementan `recurso.cantidad_en_uso` sin descontar `recurso.cantidad_inventario` al despacho. Al cerrar el operativo, `cerrarRecuperacionService` invoca `devolverStockRecursoConDetalle` sumando el remanente a `cantidad_inventario` sin decrementar `cantidad_en_uso`, generando inventario fantasma y dejando `cantidad_en_uso` permanentemente bloqueado.
* **Evidencia Reproducida en Vivo:**  
  Cierre de operativo `REC-2026-9755` (`75910000-0000-4000-8000-000000000005`) con `Motobomba Honda QA-H75` (`es_individual = true`, `inv = 1`, `en_uso = 1`, `ASIGNADO`) y `Sacos Arena H32 QA-H75` (`es_individual = false`, `inv = 50`, `en_uso = 10`, `asignado = 10`, `consumido = 4`, `remanente = 6`):
  * Resultado real en PostgreSQL post-cierre:
    * `Motobomba Honda QA-H75`: `estado = DISPONIBLE`, `cantidad_inventario = 1`, `cantidad_en_uso = 1`, `disponible_real = 0`.
    * `Sacos Arena H32 QA-H75`: `estado = DISPONIBLE`, `cantidad_inventario = 56` (+6 unidades inexistentes), `cantidad_en_uso = 10` (sin liberar), `disponible_real = 46`.
* **Comportamiento Esperado:**  
  * Para activos individuales: `cantidad_en_uso` debe decrementarse en la cantidad asignada (`GREATEST(0, cantidad_en_uso - cantidadAsignada)`) y recalcularse `estado` (`DISPONIBLE` / `BAJO_STOCK` / `ASIGNADO`, respetando `EN_MANTENCION`), resultando en `cantidad_inventario = 1`, `cantidad_en_uso = 0`, `disponible_real = 1`.
  * Para recursos no serializados reservados vía `cantidad_en_uso` (HU-32 / `mision_id IS NOT NULL`): decrementar `cantidad_en_uso` en `cantidad_asignada` (`10 -> 0`), rebajar de `cantidad_inventario` únicamente `cantidad_consumida` (`50 -> 46`) y recalcular `estado`, resultando en `cantidad_inventario = 46`, `cantidad_en_uso = 0`, `disponible_real = 46`. Para filas descontadas directamente al crear (HU-29/HU-74 con `mision_id IS NULL`), sumar el remanente a `cantidad_inventario` manteniendo coherencia con `cantidad_en_uso`.

---

### `BUG-H75-API-02`: Cierre Incompleto en Operativos Multi-Misión / Multi-Patrulla o con Misiones Previas Rechazadas (`buscarMisionParaCierrePorRecuperacionId` Usa `.executeTakeFirst()` Sin Orden ni Bloqueo)
* **Severidad:** **CRÍTICA** (Violación del Criterio de Aceptación 3 e Inconsistencia Operativa ICS con Patrullas Atrapadas en `EN_RECUPERACION`).
* **Estado:** 🔴 **`ABIERTO`** (Pendiente de corrección y Re-Test).
* **Archivos Afectados:**
  * `src/modules/eventos-atp/recuperacion.repository.ts` (Líneas 307-325)
  * `src/modules/eventos-atp/recuperacion.service.ts` (Líneas 906-1006)
* **Descripción Técnica:**  
  `buscarMisionParaCierrePorRecuperacionId` consulta `mision WHERE recuperacion_id = $1` con `.executeTakeFirst()`, sin `.forUpdate()` y sin `ORDER BY`. En SGRAI un operativo de recuperación puede tener múltiples misiones (despachos adicionales de HU-32 o reemplazo tras una misión `RECHAZADA`/`CANCELADA`). Al cerrar el operativo, solo se procesa una fila arbitraria de `mision`, dejando las demás misiones abiertas en `EN_CURSO` y sus patrullas bloqueadas en `EN_RECUPERACION`.
* **Evidencia Reproducida en Vivo:**  
  Cierre de operativo `REC-2026-9756` (`75910000-0000-4000-8000-000000000006`) con dos misiones activas (`MIS-2026-9753` con `PAT-QA75-02` y `MIS-2026-9754` con `PAT-QA75-03`). Tras `POST /cerrar` (`HTTP 200`):
  * `MIS-2026-9753`: `COMPLETADA` | `PAT-QA75-02`: `DISPONIBLE`.
  * `MIS-2026-9754`: **`EN_CURSO`** | `PAT-QA75-03`: **`EN_RECUPERACION`** (huérfanas; incluso el propio campo `data.evento.mision` en la respuesta retornó `MIS-2026-9754` en estado `EN_CURSO`).
* **Comportamiento Esperado:**  
  Consultar y bloquear con `.forUpdate()` todas las misiones vinculadas a `recuperacion_id` ordenadas determinísticamente; completar todas las misiones en estado `PLANIFICADA`, `DESPACHADA` o `EN_CURSO` registrando el hito `OPERATIVO_CONCLUIDO`; y evaluar/liberar cada patrulla distinta asignada excluyendo todas las misiones cerradas del operativo actual.

---

### `BUG-H75-API-03`: Desfase de 181 Commits respecto a `develop` con 9 Conflictos de Fusión y Fallo Crítico en `npm run seed:h75` por Columna Inexistente `creado_por_id`
* **Severidad:** **CRÍTICA** (Bloqueo de Integración en `develop` y Fallo de Ejecución del Fixture Oficial de Pruebas).
* **Estado:** 🔴 **`ABIERTO`** (Pendiente de corrección y Re-Test).
* **Archivos Afectados:**
  * Rama `feature/H75-cerrar-operativo-recuperacion` (conflictos con `develop` en `docs/api/eventos-atp.md`, `src/lib/openapi/index.ts`, `src/lib/socket/index.ts`, `src/modules/eventos-atp/recuperacion.{repository,schema,service}.ts`, `src/modules/misiones/mision.{repository,schema,service}.ts`)
  * `scripts/seed-h75.ts` (Líneas 60-100)
* **Descripción Técnica:**  
  1. La rama está 181 commits detrás de `develop`, careciendo de migraciones integradas (`041_recuperacion_recurso_mision_id.ts`, `046_`, `051_`, `053_` a `057_`, `072_`, `073_`) y presentando 9 conflictos de fusión de contenido comprobados con `git merge-tree --write-tree develop HEAD`.
  2. `scripts/seed-h75.ts` intenta insertar en `patrulla_verificadora` usando la columna `creado_por_id` (inexistente en el esquema físico de PostgreSQL), abortando `npm run seed:h75` con error `42703` y dejando recursos huérfanos en `recurso` al no ejecutarse dentro de una transacción.
* **Evidencia Reproducida en Vivo:**  
  * `git rev-list --count HEAD..develop` → `181`; `git merge-tree --write-tree develop HEAD` → `CONFLICTO (contenido)` en 9 archivos.
  * `npm run seed:h75` → Exit code `1`: `Error al ejecutar fixture H75: error: column "creado_por_id" of relation "patrulla_verificadora" does not exist`.
* **Comportamiento Esperado:**  
  Rama sincronizada con `develop` sin conflictos de fusión ni pérdida de funcionalidades previas (HU-32, HU-43, HU-70, HU-73, HU-74, HU-76) y script `npm run seed:h75` ejecutable de forma atómica e idempotente (exit code `0`).

---

### `BUG-H75-API-04`: Cierre Permitido sobre Operativos con Baja Lógica (`eliminado_en`), Reactivación de Patrullas Desactivadas/`NO_DISPONIBLE` y Mutación Incorrecta de Disponibilidad del Líder
* **Severidad:** **ALTA** (Violación de Integridad de Ciclo de Vida ICS y Corrupción de Estados de Unidades Operativas).
* **Estado:** 🔴 **`ABIERTO`** (Pendiente de corrección y Re-Test).
* **Archivos Afectados:**
  * `src/modules/eventos-atp/recuperacion.repository.ts` (Líneas 224-262 y 456-463)
  * `src/modules/eventos-atp/recuperacion.service.ts` (Líneas 975-986)
* **Descripción Técnica:**  
  1. `bloquearRecuperacionPorId` no filtra `eliminado_en IS NULL` (a diferencia de los listados/detalles de HU-73), permitiendo cerrar operativos dados de baja lógicamente.
  2. En `cerrarRecuperacionService` (líneas 976-977), aunque `buscarPatrullaPorId` retorna `undefined` cuando una patrulla está inactiva (`activo = false`) o eliminada (`eliminado_en IS NOT NULL`), la línea siguiente ejecuta incondicionalmente `actualizarEstadoPatrulla(trx, misionActual.patrulla_id, "DISPONIBLE")`. Tampoco verifica si `patrulla.estado === "NO_DISPONIBLE"` ni actualiza `actualizado_en`.
  3. `actualizarEstadoPersonalLider` sobrescribe `usuario.estado_operativo = 'disponible'` sin verificar que el usuario esté activo y en estado `'en_mision'` (sobrescribiendo `'licencia'`, `'descanso'` o `'inactivo'`), y modifica `personal.disponible_terreno = true` (atributo de aptitud física para terreno, no de disponibilidad operativa).
* **Evidencia Reproducida en Vivo:**  
  `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000007/cerrar` (operativo `REC-2026-9757` con `eliminado_en IS NOT NULL` y patrulla `PAT-QA75-04` con `activo = false`, `eliminado_en IS NOT NULL`, `estado = 'NO_DISPONIBLE'`) respondió `HTTP 200 OK`, marcó `REC-2026-9757` como `COMPLETADA` y cambió `PAT-QA75-04` a `estado = 'DISPONIBLE'` pese a estar eliminada e inactiva.
* **Comportamiento Esperado:**  
  Retornar `404 Not Found` para operativos con `eliminado_en IS NOT NULL`; liberar únicamente patrullas activas (`activo = true`, `eliminado_en IS NULL`) cuyo estado no sea `NO_DISPONIBLE` actualizando `actualizado_en`; y actualizar `usuario.estado_operativo` solo cuando `activo = true` y `estado_operativo = 'en_mision'` sin alterar `personal.disponible_terreno`.

---

### `BUG-H75-API-05`: Defectos de Validación, Integridad de Datos, Tipado y Cobertura en `POST /api/misiones/[id]/reportar-cierre-recuperacion` y Transición de Aceptación
* **Severidad:** **ALTA** (Persistencia de Reportes de Terreno Corruptos, Incumplimiento de Documentación Técnica y Ausencia de Cobertura de Pruebas).
* **Estado:** 🔴 **`ABIERTO`** (Pendiente de corrección y Re-Test).
* **Archivos Afectados:**
  * `src/modules/misiones/mision.schema.ts` (Líneas 558-583)
  * `src/modules/misiones/mision.repository.ts` (Líneas 1292-1312 y 1402-1574)
  * `src/modules/misiones/mision.service.ts` (Líneas 530-586)
  * `src/lib/db/types.ts` (Líneas 253-278)
  * `docs/api/misiones.md` (Endpoint no documentado)
* **Descripción Técnica:**  
  1. `ReportarCierreRecuperacionInputSchema` no rechaza `recursoId` duplicados en `consumos` ni exige paridad de coordenadas GPS (`latitud`/`longitud`).
  2. `reportarCierreRecuperacionRepo` no hace join con `recurso` para rechazar `cantidadConsumida > 0` sobre activos individuales (`es_individual = true`), sobrescribe en vez de sumar filas repetidas del mismo `recurso_id` en `asignadosMap`, no valida que la patrulla esté activa/no eliminada y recurre a `as never` porque las 4 columnas de la migración `082_recuperacion_reporte_patrulla.ts` no están tipadas en `RecuperacionTable` (`src/lib/db/types.ts`).
  3. `reportarCierreRecuperacionService` emite `notificarMisionActualizada` con `fechaInicio: null` sobre una misión `EN_CURSO`.
  4. `aceptarMisionPatrullaRepo` no valida que la `recuperacion` vinculada siga en `PLANIFICADA` o `EN_EJECUCION` (permitiendo aceptar misiones sobre operativos ya `COMPLETADA`/`CANCELADA`).
  5. El endpoint introducido en la rama carece de pruebas automatizadas (`0` tests) y de documentación en `docs/api/misiones.md` o `docs/api/eventos-atp.md`.
* **Evidencia Reproducida en Vivo:**  
  `POST /api/misiones/75920000-0000-4000-8000-000000000002/reportar-cierre-recuperacion` con `cantidadConsumida: 1` en `Motobomba Honda QA-H75` (`es_individual = true`), dos entradas duplicadas para `75900000-...0004` y `latitud: -39.8142` sin `longitud` respondió `HTTP 200 OK`, persistiendo el reporte corrupto y un hito con `latitud: -39.8142, longitud: null`.
* **Comportamiento Esperado:**  
  Rechazar con `400 Bad Request` duplicados en `consumos`, GPS parcial y consumo `> 0` en activos individuales; sumar asignaciones múltiples por `recurso_id`; tipar los campos de migración `082` en `RecuperacionTable` eliminando `as never`; propagar `fecha_inicio` real en Socket.io; validar estado de `recuperacion` en `aceptarMisionPatrullaRepo`; y agregar pruebas unitarias y documentación en `docs/api/misiones.md`.

---

### `BUG-H75-API-06`: Discrepancia en Contrato OpenAPI 3.0 (Falta `BearerAuth` y Header `x-user-id` Inoperante), Bloqueo `FOR UPDATE` No Determinista en `INNER JOIN` y `registradoPor: null` en Historial de Cierre
* **Severidad:** **MEDIA** (Inconsistencia de Contrato API para Frontends, Riesgo de Deadlock bajo Concurrencia y Pérdida de Trazabilidad en Auditoría).
* **Estado:** 🔴 **`ABIERTO`** (Pendiente de corrección y Re-Test).
* **Archivos Afectados:**
  * `src/lib/openapi/index.ts` (Líneas 1474-1512 y 2077-2136)
  * `src/modules/eventos-atp/recuperacion.repository.ts` (Líneas 465-483 y 917-929)
* **Descripción Técnica:**  
  1. En OpenAPI (`GET /openapi.json`), tanto `POST /api/eventos-atp/recuperacion/{id}/cerrar` como `POST /api/misiones/{id}/reportar-cierre-recuperacion` tienen `security: null` y documentan el header `x-user-id` como mecanismo de autenticación, contradiciendo el estándar `BearerAuth` del repositorio y el comportamiento real del route handler (enviar `x-user-id` sin JWT retorna `HTTP 401`).
  2. `listarAsignacionesPendientesDevolucion` ejecuta `.forUpdate()` sin especificar tabla (`"rr"`) ni `ORDER BY` sobre un `INNER JOIN` con `recurso`, bloqueando filas de `recurso` en orden no determinista antes de `obtenerRecursosParaBloqueo` (paso 3), lo que anula la prevención de deadlocks ante cierres concurrentes que comparten insumos.
  3. En `obtenerRecuperacionDetallePorIdRepo` (líneas 917-929), el ítem `ESTADO_OPERATIVO` (`"Operativo Completado"`) fija `registradoPor: null` pese a que `recuperacion.cerrado_por_id` está disponible.
* **Evidencia Reproducida en Vivo:**  
  * `GET /openapi.json` → `{"security":null,"headerParams":["authorization","x-user-id"]}` para ambos endpoints; petición `POST /cerrar` con `x-user-id` → `HTTP 401 Unauthorized`.
  * `GET /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001` post-cierre → `historial[2]` (`"Operativo Completado"`) retorna `"registradoPor": null` mientras `data.cerradoPorId` es `"00000000-0000-4000-8000-000000000003"`.
* **Comportamiento Esperado:**  
  Declarar `security: [{ BearerAuth: [] }]` removiendo `x-user-id`/`authorization` manuales en OpenAPI; calificar `.forUpdate("rr")` y `.orderBy("rr.id", "asc")` en `listarAsignacionesPendientesDevolucion`; y poblar `registradoPor` en el evento de cierre del historial con el usuario de `cerrado_por_id`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H75-API-01` | Reintegro de activo individual (`es_individual=true`) sin decrementar `cantidad_en_uso` e incompatibilidad con reservas HU-32 (`cantidad_en_uso`) | Integridad / Regla de Negocio ICS | Repositorio / Transacción | Crítica | Operativo `REC-2026-9755` en `EN_EJECUCION` con `Motobomba` (`es_individual=true`, `inv=1`, `en_uso=1`, `ASIGNADO`) y `Sacos H32` (`inv=50`, `en_uso=10`, `asignado=10`) | `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000005/cerrar` con `Authorization: Bearer <token_encargado>` y `consumos: [{"recursoId":"75900000-...0004","cantidadConsumida":4}]` | `Motobomba` con `cantidad_en_uso=0` (`disponible=1`) y `Sacos H32` con `cantidad_en_uso=0` y `cantidad_inventario=46` sin stock fantasma | `Motobomba` quedó en `DISPONIBLE` con `cantidad_en_uso=1` (`disponible_real=0`) y `Sacos H32` infló `cantidad_inventario` de `50` a `56` con `cantidad_en_uso=10` sin liberar | ABIERTO | 30/11/2026 13:21 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H75-API-02` | Cierre incompleto de operativos con múltiples misiones y patrullas asignadas (`executeTakeFirst()` sin orden ni bloqueo) | Regla de Negocio ICS / Concurrencia | Repositorio / Servicio | Crítica | Operativo `REC-2026-9756` en `EN_EJECUCION` con 2 misiones `EN_CURSO` (`MIS-2026-9753` / `PAT-QA75-02` y `MIS-2026-9754` / `PAT-QA75-03`) | `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000006/cerrar` con `Authorization: Bearer <token_encargado>` y `{"resumenCierre":"Cierre de operativo con dos misiones y dos patrullas activas."}` | Ambas misiones pasan a `COMPLETADA` y ambas patrullas (`PAT-QA75-02` y `PAT-QA75-03`) transicionan a `DISPONIBLE` | Solo `MIS-2026-9753` cerró y `PAT-QA75-02` pasó a `DISPONIBLE`; `MIS-2026-9754` permaneció en `EN_CURSO` y `PAT-QA75-03` quedó atrapada en `EN_RECUPERACION` | ABIERTO | 30/11/2026 13:21 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H75-API-03` | Desfase de 181 commits respecto a `develop` con 9 conflictos de fusión y fallo crítico de `npm run seed:h75` por columna inexistente `creado_por_id` | Integración / Base de Datos | Git / Fixture QA | Crítica | Rama `feature/H75-cerrar-operativo-recuperacion` frente a `develop` y PostgreSQL 16 con migraciones aplicadas | `git rev-list --count HEAD..develop`, `git merge-tree --write-tree develop HEAD` y `npm run seed:h75` | Fusión limpia sin conflictos con `develop` y ejecución exitosa de `npm run seed:h75` (código de salida `0`) | 181 commits de desfase, 9 conflictos de contenido y `npm run seed:h75` falla con código `1`: `column "creado_por_id" of relation "patrulla_verificadora" does not exist` | ABIERTO | 30/11/2026 13:17 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H75-API-04` | Cierre permitido sobre operativo con baja lógica (`eliminado_en IS NOT NULL`) y reactivación de patrulla desactivada en estado `NO_DISPONIBLE` | Integridad / Regla de Negocio ICS | Repositorio / Servicio | Alta | Operativo `REC-2026-9757` con `estado='EN_EJECUCION'`, `eliminado_en=NOW()` y patrulla `PAT-QA75-04` con `activo=false`, `eliminado_en=NOW()`, `estado='NO_DISPONIBLE'` | `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000007/cerrar` con `Authorization: Bearer <token_encargado>` | HTTP `404 Not Found` ante operativo eliminado lógicamente y preservación del estado de patrullas inactivas o `NO_DISPONIBLE` | HTTP `200 OK`; `REC-2026-9757` cambió a `COMPLETADA` y `PAT-QA75-04` pasó a `estado='DISPONIBLE'` pese a `activo=false` y `eliminado_en IS NOT NULL` | ABIERTO | 30/11/2026 13:21 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H75-API-05` | Aceptación de consumos inválidos en activo individual, `recursoId` duplicados y GPS sin paridad en `POST /api/misiones/[id]/reportar-cierre-recuperacion`, falta de tipado `082`, pruebas y documentación | Validación / Contrato / Cobertura | Endpoint / Repositorio / Docs | Alta | Misión `MIS-2026-9752` (`75920000-...0002`) en `EN_CURSO` vinculada a `REC-2026-9755` con activo individual y JWT de `PATRULLA_VERIFICADORA` | `POST /api/misiones/75920000-0000-4000-8000-000000000002/reportar-cierre-recuperacion` con consumo `1` en activo individual, `recursoId` duplicado y `latitud:-39.8142` sin `longitud` | HTTP `400 Bad Request` rechazando payload corrupto, tipado Kysely sin `as never`, pruebas unitarias y documentación en `docs/api/misiones.md` | HTTP `200 OK` persistiendo reporte corrupto e hito con `longitud: null`; 0 pruebas unitarias; endpoint ausente en `docs/api/` y columnas `082` omitidas en `types.ts` | ABIERTO | 30/11/2026 13:21 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H75-API-06` | Omisión de `BearerAuth` y publicación de header `x-user-id` inoperante en OpenAPI, `forUpdate()` no determinista en `INNER JOIN` y `registradoPor: null` en historial de cierre | Contrato API / Concurrencia / Auditoría | OpenAPI / Repositorio | Media | Spec OpenAPI generado en `GET /openapi.json` y operativo `REC-2026-9751` cerrado con `cerrado_por_id` | `GET /openapi.json`, `POST /cerrar` con solo `x-user-id` y `GET /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001` | OpenAPI declara `security: [{ BearerAuth: [] }]` sin `x-user-id`; `.forUpdate("rr")` ordenado; historial de cierre expone `registradoPor` | OpenAPI retorna `security: null` y anuncia `x-user-id` (que responde `401`); `.forUpdate()` bloquea `recurso` en orden arbitrario; `historial` retorna `registradoPor: null` | ABIERTO | 30/11/2026 13:21 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H75-API-01` | Cierre exitoso de operativo en estado `EN_EJECUCION` con devolución parcial de insumos a granel y consumo total de recurso omitido (`200 OK`) | Funcional / Positiva | Integración / Endpoint | Crítica | Operativo `REC-2026-9751` en `EN_EJECUCION` con `Kits` (asignado `10`, `inv=8`, `BAJO_STOCK`) y `Frazadas` (asignado `5`, `inv=25`) | `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar` con `Authorization: Bearer <token_encargado>` y `consumos: [{"recursoId":"...0001","cantidadConsumida":6}]` | HTTP `200 OK`, `evento.estado="COMPLETADA"`, `Kits` sube a `inv=12` (`DISPONIBLE`), `Frazadas` queda en `inv=25` (`consumida=5`, `devuelta=0`) | HTTP `200 OK` con `estado="COMPLETADA"`, `Kits` en `cantidad_inventario=12` (`DISPONIBLE`) y `Frazadas` con `cantidad_consumida=5`, `cantidad_devuelta=0` | APROBADO | 30/11/2026 13:21 | N/A | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-02` | Persistencia de trazabilidad de cierre en `recuperacion` y `recuperacion_recurso` (`fecha_cierre`, `observaciones_cierre`, `cerrado_por_id`, `devuelto_en`) | Integridad / Base de Datos | Repositorio / BD | Crítica | Operativo `REC-2026-9751` cerrado mediante `CP-H75-API-01` | Consulta SQL sobre `recuperacion` y `recuperacion_recurso` para `75910000-0000-4000-8000-000000000001` | Columnas `fecha_cierre`, `observaciones_cierre`, `cerrado_por_id`, `cantidad_consumida`, `cantidad_devuelta` y `devuelto_en` persistidas con consistencia | Verificado en PostgreSQL 16: todas las columnas de auditoría y devolución persistidas con timestamp `2026-11-30T16:21:32.646Z` y `cerrado_por_id` del Encargado | APROBADO | 30/11/2026 13:21 | N/A | feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75) |
| `CP-H75-API-03` | Cierre automático de misión táctica asociada (`EN_CURSO` -> `COMPLETADA`) y registro de hito `OPERATIVO_CONCLUIDO` en `mision_hito` | Funcional / Auditoría ICS | Repositorio / Transacción | Crítica | Operativo `REC-2026-9751` con misión `MIS-2026-9751` en estado `EN_CURSO` | Consulta SQL en `mision` y `mision_hito` tras cierre de `REC-2026-9751` | `MIS-2026-9751` pasa a `COMPLETADA` con `fecha_cierre` y registra hito `OPERATIVO_CONCLUIDO` con el resumen de cierre | `MIS-2026-9751` actualizada a `COMPLETADA` (`cerrada=t`) e hito `OPERATIVO_CONCLUIDO` registrado en `mision_hito` | APROBADO | 30/11/2026 13:21 | N/A | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-04` | Preservación de estado `EN_RECUPERACION` de patrulla cuando mantiene otra misión activa simultánea | Regla de Negocio ICS | Servicio / BD | Alta | Patrulla `PAT-QA75-01` asignada simultáneamente a `MIS-2026-9751` y `MIS-2026-9752` (ambas `EN_CURSO`) | `POST /cerrar` sobre `REC-2026-9751` mientras `MIS-2026-9752` sigue `EN_CURSO` | `patrullaLiberada: null` y `PAT-QA75-01` permanece en `EN_RECUPERACION` hasta concluir su otra misión activa | HTTP `200 OK` con `patrullaLiberada: null` y `PAT-QA75-01` preservada en `EN_RECUPERACION` en PostgreSQL | APROBADO | 30/11/2026 13:21 | N/A | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-05` | Liberación de patrulla a `DISPONIBLE` cuando concluye su última misión activa | Regla de Negocio ICS | Servicio / BD | Crítica | Patrulla `PAT-QA75-01` sin otras misiones activas al cerrar `REC-2026-9755` (`MIS-2026-9752`) | `POST /cerrar` sobre `REC-2026-9755` tras haber concluido `MIS-2026-9751` | `patrullaLiberada.estado="DISPONIBLE"` y `patrulla_verificadora.estado='DISPONIBLE'` en BD | HTTP `200 OK` con `patrullaLiberada.estado="DISPONIBLE"` y actualización confirmada en `patrulla_verificadora` | APROBADO | 30/11/2026 13:21 | N/A | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-06` | Emisión WebSocket en tiempo real de `recuperacion:actualizada` (`accion: "CERRADA"`) en salas `encargado` y `mapa` con deduplicación multi-sala | Tiempo Real / Socket.io | Integración / WebSocket | Crítica | Servidor Socket.io activo en `http://localhost:3001` con 3 clientes suscritos a `["encargado"]`, `["mapa"]` y `["sala:encargados","encargado","mapa"]` | `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar` | Clientes en `encargado` y `mapa` reciben `recuperacion:actualizada` (`estado:"COMPLETADA"`, `accion:"CERRADA"`) y el cliente multi-sala recibe exactamente 1 evento | Los 3 clientes recibieron exactamente 1 evento `recuperacion:actualizada` con `id`, `estado:"COMPLETADA"` y `accion:"CERRADA"` | APROBADO | 30/11/2026 13:23 | N/A | fix(socket): deduplicar emision de recuperacion:actualizada entre salas operativas |
| `CP-H75-API-07` | Rechazo por ausencia de credenciales de autenticación (`401 Unauthorized`) | Seguridad / Autenticación | Route Handler | Crítica | Petición sin cabecera `Authorization` | `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar` sin headers de auth | HTTP `401 Unauthorized` solicitando `Authorization: Bearer <token>` | HTTP `401`: `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}` | APROBADO | 30/11/2026 13:20 | N/A | feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75) |
| `CP-H75-API-08` | Rechazo RBAC para usuarios sin permiso `recuperacion:cerrar` (`Call Center`, `Supervisor Estratégico` y `Patrulla Verificadora`) (`403 Forbidden`) | Seguridad / RBAC | Route Handler / Auth | Crítica | Tokens JWT válidos de `callcenter@valdivia.cl`, `supervisor@valdivia.cl` y `pedro.patrulla@valdivia.cl` | `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar` con cada token | HTTP `403 Forbidden` indicando ausencia del permiso `recuperacion:cerrar` para los tres roles | HTTP `403`: `{"message":"No cuenta con el permiso requerido: recuperacion:cerrar"}` en los 3 roles evaluados | APROBADO | 30/11/2026 13:20 | N/A | feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75) |
| `CP-H75-API-09` | Rechazo por parámetro de ruta `[id]` con formato UUID inválido (`400 Bad Request`) | Validación / Contrato | Route Handler / Zod | Media | Token JWT de `Encargado` y parámetro `no-es-uuid` | `POST /api/eventos-atp/recuperacion/no-es-uuid/cerrar` con `Authorization: Bearer <token_encargado>` | HTTP `400 Bad Request` con error en campo `id` | HTTP `400`: `{"message":"El identificador del operativo de recuperación no es un UUID válido.","errors":[{"campo":"id",...}]}` | APROBADO | 30/11/2026 13:20 | N/A | feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75) |
| `CP-H75-API-10` | Rechazo por cuerpo JSON malformado o no estructurado (`400 Bad Request`) | Validación / Robustez | Route Handler | Media | Token JWT de `Encargado` y body `{malformed` | `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar` con `-d '{malformed'` | HTTP `400 Bad Request` indicando payload JSON requerido | HTTP `400`: `{"message":"El cuerpo de la solicitud (payload JSON) es requerido."}` | APROBADO | 30/11/2026 13:20 | N/A | feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75) |
| `CP-H75-API-11` | Rechazo por `resumenCierre` inferior a 10 caracteres (`400 Bad Request`) | Validación / Esquema Zod | Route Handler / Schema | Alta | Token JWT de `Encargado` y `{"resumenCierre":"Corto"}` | `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar` con `{"resumenCierre":"Corto"}` | HTTP `400 Bad Request` indicando longitud mínima de 10 caracteres en `resumenCierre` | HTTP `400`: `{"message":"Datos de entrada inválidos para concluir el operativo de recuperación.","errors":[{"campo":"resumenCierre","mensaje":"El resumen de cierre debe tener al menos 10 caracteres"}]}` | APROBADO | 30/11/2026 13:20 | N/A | feat(eventos-atp): definir esquemas zod y contrato openapi para cierre de recuperacion (HU-75) |
| `CP-H75-API-12` | Rechazo por `recursoId` duplicado en el arreglo `consumos` (`400 Bad Request`) | Validación / Esquema Zod | Route Handler / Schema | Alta | Payload con dos entradas para el mismo `recursoId` `75900000-...0001` | `POST /cerrar` con `consumos` duplicado (`cantidadConsumida: 2` y `3`) | HTTP `400 Bad Request` señalando duplicidad en `consumos.1.recursoId` | HTTP `400` con `errors[0].campo = "consumos.1.recursoId"` indicando recurso duplicado | APROBADO | 30/11/2026 13:20 | N/A | feat(eventos-atp): definir esquemas zod y contrato openapi para cierre de recuperacion (HU-75) |
| `CP-H75-API-13` | Rechazo por reporte de consumo sobre un recurso no asignado al operativo (`400 Bad Request`) | Validación / Regla de Negocio | Servicio / Endpoint | Alta | Operativo `REC-2026-9751` sin recurso `75900000-...0004` asignado | `POST /cerrar` con `consumos: [{"recursoId":"75900000-...0004","cantidadConsumida":1}]` | HTTP `400 Bad Request` (`ConsumoInvalidoError`) indicando que el recurso no pertenece al operativo | HTTP `400`: `{"message":"El recurso '75900000-0000-4000-8000-000000000004' no está asignado a este operativo de recuperación."}` | APROBADO | 30/11/2026 13:20 | N/A | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-14` | Rechazo cuando `cantidadConsumida` supera la `cantidadAsignada` del recurso (`400 Bad Request`) | Validación / Regla de Negocio | Servicio / Endpoint | Crítica | Operativo `REC-2026-9751` con `Kits` (`cantidad_asignada = 10`) | `POST /cerrar` con `consumos: [{"recursoId":"75900000-...0001","cantidadConsumida":11}]` | HTTP `400 Bad Request` impidiendo generar remanente negativo | HTTP `400`: `{"message":"La cantidad consumida (11) para \"Kits Emergencia QA-H75\" supera la cantidad asignada (10)."}` | APROBADO | 30/11/2026 13:20 | N/A | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-15` | Rechazo cuando se reporta `cantidadConsumida > 0` para un activo individual (`es_individual=true`) en `/cerrar` (`400 Bad Request`) | Validación / Regla de Negocio | Servicio / Endpoint | Alta | Operativo `REC-2026-9755` con `Motobomba` (`es_individual=true`) | `POST /cerrar` con `consumos: [{"recursoId":"75900000-...0003","cantidadConsumida":1}]` | HTTP `400 Bad Request` indicando que el activo individual no es consumible | HTTP `400`: `{"message":"El activo individual \"Motobomba Honda QA-H75\" no es consumible y debe reintegrarse completo (cantidadConsumida debe ser 0)."}` | APROBADO | 30/11/2026 13:21 | N/A | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-16` | Rechazo cuando el identificador UUID del operativo no existe en base de datos (`404 Not Found`) | Funcional / Negativa | Repositorio / Endpoint | Alta | UUID `75910000-0000-4000-8000-000000000999` inexistente en `recuperacion` | `POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000999/cerrar` con `Authorization: Bearer <token_encargado>` | HTTP `404 Not Found` indicando operativo no encontrado | HTTP `404`: `{"message":"El operativo de recuperación indicado no fue encontrado."}` | APROBADO | 30/11/2026 13:20 | N/A | feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75) |
| `CP-H75-API-17` | Rechazo de cierre para operativos en estados no cerrables (`PLANIFICADA`, `COMPLETADA`, `CANCELADA`) e idempotencia post-cierre (`409 Conflict`) | Regla de Negocio / Concurrencia | Servicio / Endpoint | Crítica | Operativos `REC-2026-9752` (`PLANIFICADA`), `REC-2026-9753` (`COMPLETADA`), `REC-2026-9754` (`CANCELADA`) y reintento sobre `REC-2026-9751` | `POST /cerrar` sobre cada uno de los 4 operativos con `Authorization: Bearer <token_encargado>` | HTTP `409 Conflict` en los 4 escenarios exigiendo estado `EN_EJECUCION` | HTTP `409 Conflict` en los 4 casos (`estado actual: PLANIFICADA`, `COMPLETADA`, `CANCELADA` y reintento sobre `COMPLETADA`) | APROBADO | 30/11/2026 13:21 | N/A | feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75) |
| `CP-H75-API-18` | Aplicación de migraciones `081_recuperacion_cierre_inventario` y `082_recuperacion_reporte_patrulla` con restricciones CHECK y permiso RBAC `recuperacion:cerrar` | Base de Datos / Esquema | Migración / PostgreSQL | Alta | Base de datos PostgreSQL 16 accesible en puerto `5001` | `npm run db:migrate` e inspección `\d recuperacion`, `\d recuperacion_recurso` y `rol_permiso` | Migraciones ejecutadas sin errores, CHECKs activos y permiso `recuperacion:cerrar` asignado a `Administrador` y `Encargado` | `npm run db:migrate` finalizó con exit code `0`; CHECKs `chk_recuperacion_recurso_consumida`/`devuelta` y `rol_permiso` verificados en PostgreSQL | APROBADO | 30/11/2026 13:17 | N/A | feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75) |
| `CP-H75-API-19` | Documentación técnica del endpoint `POST /api/eventos-atp/recuperacion/{id}/cerrar` en `docs/api/eventos-atp.md` | Documentación | Documentación Técnica | Media | Archivo `docs/api/eventos-atp.md` en la rama | Inspección de tabla de endpoints y sección `8.4 Detalle de Endpoint` en `docs/api/eventos-atp.md` | Reglas de estado, devolución, cierre de misión, liberación de patrulla, errores HTTP y salas WebSocket documentados | Sección `8.4` presente y completa para `/api/eventos-atp/recuperacion/{id}/cerrar` | APROBADO | 30/11/2026 13:14 | N/A | docs(api): documentar cierre de operativo de recuperacion (HU-75) |
| `CP-H75-API-20` | Ejecución de la suite de pruebas automatizadas Vitest (HU-75, OpenAPI y suite global) y análisis estático ESLint | Automatización / Calidad Estática | Unit / Service / Route / Lint | Alta | Entorno Node/Vitest en `sgrai-api` | `npm test` (dirigida y global) y `npm run lint` | 100% de pruebas existentes aprobadas y `0` errores ESLint | `38/38` tests dirigidos HU-75/OpenAPI pass, `911/911` tests globales pass (`76` archivos en `7.64s`) y `npm run lint` con `0` errores | APROBADO | 30/11/2026 13:17 | N/A | test(eventos-atp): pruebas de recalculo de inventario, servicio, ruta y migracion de cierre (HU-75) |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H75-API-01	Reintegro de activo individual (es_individual=true) sin decrementar cantidad_en_uso e incompatibilidad con reservas HU-32 (cantidad_en_uso)	Integridad / Regla de Negocio ICS	Repositorio / Transacción	Crítica	Operativo REC-2026-9755 en EN_EJECUCION con Motobomba (es_individual=true, inv=1, en_uso=1, ASIGNADO) y Sacos H32 (inv=50, en_uso=10, asignado=10)	POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000005/cerrar con Authorization: Bearer <token_encargado> y consumos: [{"recursoId":"75900000-...0004","cantidadConsumida":4}]	Motobomba con cantidad_en_uso=0 (disponible=1) y Sacos H32 con cantidad_en_uso=0 y cantidad_inventario=46 sin stock fantasma	Motobomba quedó en DISPONIBLE con cantidad_en_uso=1 (disponible_real=0) y Sacos H32 infló cantidad_inventario de 50 a 56 con cantidad_en_uso=10 sin liberar	ABIERTO	30/11/2026 13:21	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H75-API-02	Cierre incompleto de operativos con múltiples misiones y patrullas asignadas (executeTakeFirst() sin orden ni bloqueo)	Regla de Negocio ICS / Concurrencia	Repositorio / Servicio	Crítica	Operativo REC-2026-9756 en EN_EJECUCION con 2 misiones EN_CURSO (MIS-2026-9753 / PAT-QA75-02 y MIS-2026-9754 / PAT-QA75-03)	POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000006/cerrar con Authorization: Bearer <token_encargado> y {"resumenCierre":"Cierre de operativo con dos misiones y dos patrullas activas."}	Ambas misiones pasan a COMPLETADA y ambas patrullas (PAT-QA75-02 y PAT-QA75-03) transicionan a DISPONIBLE	Solo MIS-2026-9753 cerró y PAT-QA75-02 pasó a DISPONIBLE; MIS-2026-9754 permaneció en EN_CURSO y PAT-QA75-03 quedó atrapada en EN_RECUPERACION	ABIERTO	30/11/2026 13:21	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H75-API-03	Desfase de 181 commits respecto a develop con 9 conflictos de fusión y fallo crítico de npm run seed:h75 por columna inexistente creado_por_id	Integración / Base de Datos	Git / Fixture QA	Crítica	Rama feature/H75-cerrar-operativo-recuperacion frente a develop y PostgreSQL 16 con migraciones aplicadas	git rev-list --count HEAD..develop, git merge-tree --write-tree develop HEAD y npm run seed:h75	Fusión limpia sin conflictos con develop y ejecución exitosa de npm run seed:h75 (código de salida 0)	181 commits de desfase, 9 conflictos de contenido y npm run seed:h75 falla con código 1: column "creado_por_id" of relation "patrulla_verificadora" does not exist	ABIERTO	30/11/2026 13:17	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H75-API-04	Cierre permitido sobre operativo con baja lógica (eliminado_en IS NOT NULL) y reactivación de patrulla desactivada en estado NO_DISPONIBLE	Integridad / Regla de Negocio ICS	Repositorio / Servicio	Alta	Operativo REC-2026-9757 con estado='EN_EJECUCION', eliminado_en=NOW() y patrulla PAT-QA75-04 con activo=false, eliminado_en=NOW(), estado='NO_DISPONIBLE'	POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000007/cerrar con Authorization: Bearer <token_encargado>	HTTP 404 Not Found ante operativo eliminado lógicamente y preservación del estado de patrullas inactivas o NO_DISPONIBLE	HTTP 200 OK; REC-2026-9757 cambió a COMPLETADA y PAT-QA75-04 pasó a estado='DISPONIBLE' pese a activo=false y eliminado_en IS NOT NULL	ABIERTO	30/11/2026 13:21	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H75-API-05	Aceptación de consumos inválidos en activo individual, recursoId duplicados y GPS sin paridad en POST /api/misiones/[id]/reportar-cierre-recuperacion, falta de tipado 082, pruebas y documentación	Validación / Contrato / Cobertura	Endpoint / Repositorio / Docs	Alta	Misión MIS-2026-9752 (75920000-...0002) en EN_CURSO vinculada a REC-2026-9755 con activo individual y JWT de PATRULLA_VERIFICADORA	POST /api/misiones/75920000-0000-4000-8000-000000000002/reportar-cierre-recuperacion con consumo 1 en activo individual, recursoId duplicado y latitud:-39.8142 sin longitud	HTTP 400 Bad Request rechazando payload corrupto, tipado Kysely sin as never, pruebas unitarias y documentación en docs/api/misiones.md	HTTP 200 OK persistiendo reporte corrupto e hito con longitud: null; 0 pruebas unitarias; endpoint ausente en docs/api/ y columnas 082 omitidas en types.ts	ABIERTO	30/11/2026 13:21	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H75-API-06	Omisión de BearerAuth y publicación de header x-user-id inoperante en OpenAPI, forUpdate() no determinista en INNER JOIN y registradoPor: null en historial de cierre	Contrato API / Concurrencia / Auditoría	OpenAPI / Repositorio	Media	Spec OpenAPI generado en GET /openapi.json y operativo REC-2026-9751 cerrado con cerrado_por_id	GET /openapi.json, POST /cerrar con solo x-user-id y GET /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001	OpenAPI declara security: [{ BearerAuth: [] }] sin x-user-id; .forUpdate("rr") ordenado; historial de cierre expone registradoPor	OpenAPI retorna security: null y anuncia x-user-id (que responde 401); .forUpdate() bloquea recurso en orden arbitrario; historial retorna registradoPor: null	ABIERTO	30/11/2026 13:21	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H75-API-01	Cierre exitoso de operativo en estado EN_EJECUCION con devolución parcial de insumos a granel y consumo total de recurso omitido (200 OK)	Funcional / Positiva	Integración / Endpoint	Crítica	Operativo REC-2026-9751 en EN_EJECUCION con Kits (asignado 10, inv=8, BAJO_STOCK) y Frazadas (asignado 5, inv=25)	POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar con Authorization: Bearer <token_encargado> y consumos: [{"recursoId":"...0001","cantidadConsumida":6}]	HTTP 200 OK, evento.estado="COMPLETADA", Kits sube a inv=12 (DISPONIBLE), Frazadas queda en inv=25 (consumida=5, devuelta=0)	HTTP 200 OK con estado="COMPLETADA", Kits en cantidad_inventario=12 (DISPONIBLE) y Frazadas con cantidad_consumida=5, cantidad_devuelta=0	APROBADO	30/11/2026 13:21	N/A	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-02	Persistencia de trazabilidad de cierre en recuperacion y recuperacion_recurso (fecha_cierre, observaciones_cierre, cerrado_por_id, devuelto_en)	Integridad / Base de Datos	Repositorio / BD	Crítica	Operativo REC-2026-9751 cerrado mediante CP-H75-API-01	Consulta SQL sobre recuperacion y recuperacion_recurso para 75910000-0000-4000-8000-000000000001	Columnas fecha_cierre, observaciones_cierre, cerrado_por_id, cantidad_consumida, cantidad_devuelta y devuelto_en persistidas con consistencia	Verificado en PostgreSQL 16: todas las columnas de auditoría y devolución persistidas con timestamp 2026-11-30T16:21:32.646Z y cerrado_por_id del Encargado	APROBADO	30/11/2026 13:21	N/A	feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75)
CP-H75-API-03	Cierre automático de misión táctica asociada (EN_CURSO -> COMPLETADA) y registro de hito OPERATIVO_CONCLUIDO en mision_hito	Funcional / Auditoría ICS	Repositorio / Transacción	Crítica	Operativo REC-2026-9751 con misión MIS-2026-9751 en estado EN_CURSO	Consulta SQL en mision y mision_hito tras cierre de REC-2026-9751	MIS-2026-9751 pasa a COMPLETADA con fecha_cierre y registra hito OPERATIVO_CONCLUIDO con el resumen de cierre	MIS-2026-9751 actualizada a COMPLETADA (cerrada=t) e hito OPERATIVO_CONCLUIDO registrado en mision_hito	APROBADO	30/11/2026 13:21	N/A	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-04	Preservación de estado EN_RECUPERACION de patrulla cuando mantiene otra misión activa simultánea	Regla de Negocio ICS	Servicio / BD	Alta	Patrulla PAT-QA75-01 asignada simultáneamente a MIS-2026-9751 y MIS-2026-9752 (ambas EN_CURSO)	POST /cerrar sobre REC-2026-9751 mientras MIS-2026-9752 sigue EN_CURSO	patrullaLiberada: null y PAT-QA75-01 permanece en EN_RECUPERACION hasta concluir su otra misión activa	HTTP 200 OK con patrullaLiberada: null y PAT-QA75-01 preservada en EN_RECUPERACION en PostgreSQL	APROBADO	30/11/2026 13:21	N/A	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-05	Liberación de patrulla a DISPONIBLE cuando concluye su última misión activa	Regla de Negocio ICS	Servicio / BD	Crítica	Patrulla PAT-QA75-01 sin otras misiones activas al cerrar REC-2026-9755 (MIS-2026-9752)	POST /cerrar sobre REC-2026-9755 tras haber concluido MIS-2026-9751	patrullaLiberada.estado="DISPONIBLE" y patrulla_verificadora.estado='DISPONIBLE' en BD	HTTP 200 OK con patrullaLiberada.estado="DISPONIBLE" y actualización confirmada en patrulla_verificadora	APROBADO	30/11/2026 13:21	N/A	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-06	Emisión WebSocket en tiempo real de recuperacion:actualizada (accion: "CERRADA") en salas encargado y mapa con deduplicación multi-sala	Tiempo Real / Socket.io	Integración / WebSocket	Crítica	Servidor Socket.io activo en http://localhost:3001 con 3 clientes suscritos a ["encargado"], ["mapa"] y ["sala:encargados","encargado","mapa"]	POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar	Clientes en encargado y mapa reciben recuperacion:actualizada (estado:"COMPLETADA", accion:"CERRADA") y el cliente multi-sala recibe exactamente 1 evento	Los 3 clientes recibieron exactamente 1 evento recuperacion:actualizada con id, estado:"COMPLETADA" y accion:"CERRADA"	APROBADO	30/11/2026 13:23	N/A	fix(socket): deduplicar emision de recuperacion:actualizada entre salas operativas
CP-H75-API-07	Rechazo por ausencia de credenciales de autenticación (401 Unauthorized)	Seguridad / Autenticación	Route Handler	Crítica	Petición sin cabecera Authorization	POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar sin headers de auth	HTTP 401 Unauthorized solicitando Authorization: Bearer <token>	HTTP 401: {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}	APROBADO	30/11/2026 13:20	N/A	feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75)
CP-H75-API-08	Rechazo RBAC para usuarios sin permiso recuperacion:cerrar (Call Center, Supervisor Estratégico y Patrulla Verificadora) (403 Forbidden)	Seguridad / RBAC	Route Handler / Auth	Crítica	Tokens JWT válidos de callcenter@valdivia.cl, supervisor@valdivia.cl y pedro.patrulla@valdivia.cl	POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar con cada token	HTTP 403 Forbidden indicando ausencia del permiso recuperacion:cerrar para los tres roles	HTTP 403: {"message":"No cuenta con el permiso requerido: recuperacion:cerrar"} en los 3 roles evaluados	APROBADO	30/11/2026 13:20	N/A	feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75)
CP-H75-API-09	Rechazo por parámetro de ruta [id] con formato UUID inválido (400 Bad Request)	Validación / Contrato	Route Handler / Zod	Media	Token JWT de Encargado y parámetro no-es-uuid	POST /api/eventos-atp/recuperacion/no-es-uuid/cerrar con Authorization: Bearer <token_encargado>	HTTP 400 Bad Request con error en campo id	HTTP 400: {"message":"El identificador del operativo de recuperación no es un UUID válido.","errors":[{"campo":"id",...}]}	APROBADO	30/11/2026 13:20	N/A	feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75)
CP-H75-API-10	Rechazo por cuerpo JSON malformado o no estructurado (400 Bad Request)	Validación / Robustez	Route Handler	Media	Token JWT de Encargado y body {malformed	POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar con -d '{malformed'	HTTP 400 Bad Request indicando payload JSON requerido	HTTP 400: {"message":"El cuerpo de la solicitud (payload JSON) es requerido."}	APROBADO	30/11/2026 13:20	N/A	feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75)
CP-H75-API-11	Rechazo por resumenCierre inferior a 10 caracteres (400 Bad Request)	Validación / Esquema Zod	Route Handler / Schema	Alta	Token JWT de Encargado y {"resumenCierre":"Corto"}	POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar con {"resumenCierre":"Corto"}	HTTP 400 Bad Request indicando longitud mínima de 10 caracteres en resumenCierre	HTTP 400: {"message":"Datos de entrada inválidos para concluir el operativo de recuperación.","errors":[{"campo":"resumenCierre","mensaje":"El resumen de cierre debe tener al menos 10 caracteres"}]}	APROBADO	30/11/2026 13:20	N/A	feat(eventos-atp): definir esquemas zod y contrato openapi para cierre de recuperacion (HU-75)
CP-H75-API-12	Rechazo por recursoId duplicado en el arreglo consumos (400 Bad Request)	Validación / Esquema Zod	Route Handler / Schema	Alta	Payload con dos entradas para el mismo recursoId 75900000-...0001	POST /cerrar con consumos duplicado (cantidadConsumida: 2 y 3)	HTTP 400 Bad Request señalando duplicidad en consumos.1.recursoId	HTTP 400 con errors[0].campo = "consumos.1.recursoId" indicando recurso duplicado	APROBADO	30/11/2026 13:20	N/A	feat(eventos-atp): definir esquemas zod y contrato openapi para cierre de recuperacion (HU-75)
CP-H75-API-13	Rechazo por reporte de consumo sobre un recurso no asignado al operativo (400 Bad Request)	Validación / Regla de Negocio	Servicio / Endpoint	Alta	Operativo REC-2026-9751 sin recurso 75900000-...0004 asignado	POST /cerrar con consumos: [{"recursoId":"75900000-...0004","cantidadConsumida":1}]	HTTP 400 Bad Request (ConsumoInvalidoError) indicando que el recurso no pertenece al operativo	HTTP 400: {"message":"El recurso '75900000-0000-4000-8000-000000000004' no está asignado a este operativo de recuperación."}	APROBADO	30/11/2026 13:20	N/A	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-14	Rechazo cuando cantidadConsumida supera la cantidadAsignada del recurso (400 Bad Request)	Validación / Regla de Negocio	Servicio / Endpoint	Crítica	Operativo REC-2026-9751 con Kits (cantidad_asignada = 10)	POST /cerrar con consumos: [{"recursoId":"75900000-...0001","cantidadConsumida":11}]	HTTP 400 Bad Request impidiendo generar remanente negativo	HTTP 400: {"message":"La cantidad consumida (11) para \"Kits Emergencia QA-H75\" supera la cantidad asignada (10)."}	APROBADO	30/11/2026 13:20	N/A	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-15	Rechazo cuando se reporta cantidadConsumida > 0 para un activo individual (es_individual=true) en /cerrar (400 Bad Request)	Validación / Regla de Negocio	Servicio / Endpoint	Alta	Operativo REC-2026-9755 con Motobomba (es_individual=true)	POST /cerrar con consumos: [{"recursoId":"75900000-...0003","cantidadConsumida":1}]	HTTP 400 Bad Request indicando que el activo individual no es consumible	HTTP 400: {"message":"El activo individual \"Motobomba Honda QA-H75\" no es consumible y debe reintegrarse completo (cantidadConsumida debe ser 0)."}	APROBADO	30/11/2026 13:21	N/A	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-16	Rechazo cuando el identificador UUID del operativo no existe en base de datos (404 Not Found)	Funcional / Negativa	Repositorio / Endpoint	Alta	UUID 75910000-0000-4000-8000-000000000999 inexistente en recuperacion	POST /api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000999/cerrar con Authorization: Bearer <token_encargado>	HTTP 404 Not Found indicando operativo no encontrado	HTTP 404: {"message":"El operativo de recuperación indicado no fue encontrado."}	APROBADO	30/11/2026 13:20	N/A	feat(api): route handler POST /api/eventos-atp/recuperacion/[id]/cerrar (HU-75)
CP-H75-API-17	Rechazo de cierre para operativos en estados no cerrables (PLANIFICADA, COMPLETADA, CANCELADA) e idempotencia post-cierre (409 Conflict)	Regla de Negocio / Concurrencia	Servicio / Endpoint	Crítica	Operativos REC-2026-9752 (PLANIFICADA), REC-2026-9753 (COMPLETADA), REC-2026-9754 (CANCELADA) y reintento sobre REC-2026-9751	POST /cerrar sobre cada uno de los 4 operativos con Authorization: Bearer <token_encargado>	HTTP 409 Conflict en los 4 escenarios exigiendo estado EN_EJECUCION	HTTP 409 Conflict en los 4 casos (estado actual: PLANIFICADA, COMPLETADA, CANCELADA y reintento sobre COMPLETADA)	APROBADO	30/11/2026 13:21	N/A	feat(eventos-atp): implementar transaccion atomica de cierre y reintegro de remanentes (HU-75)
CP-H75-API-18	Aplicación de migraciones 081_recuperacion_cierre_inventario y 082_recuperacion_reporte_patrulla con restricciones CHECK y permiso RBAC recuperacion:cerrar	Base de Datos / Esquema	Migración / PostgreSQL	Alta	Base de datos PostgreSQL 16 accesible en puerto 5001	npm run db:migrate e inspección \d recuperacion, \d recuperacion_recurso y rol_permiso	Migraciones ejecutadas sin errores, CHECKs activos y permiso recuperacion:cerrar asignado a Administrador y Encargado	npm run db:migrate finalizó con exit code 0; CHECKs chk_recuperacion_recurso_consumida/devuelta y rol_permiso verificados en PostgreSQL	APROBADO	30/11/2026 13:17	N/A	feat(db): agregar migracion 081 de cierre de recuperacion y permiso recuperacion:cerrar (HU-75)
CP-H75-API-19	Documentación técnica del endpoint POST /api/eventos-atp/recuperacion/{id}/cerrar en docs/api/eventos-atp.md	Documentación	Documentación Técnica	Media	Archivo docs/api/eventos-atp.md en la rama	Inspección de tabla de endpoints y sección 8.4 Detalle de Endpoint en docs/api/eventos-atp.md	Reglas de estado, devolución, cierre de misión, liberación de patrulla, errores HTTP y salas WebSocket documentados	Sección 8.4 presente y completa para /api/eventos-atp/recuperacion/{id}/cerrar	APROBADO	30/11/2026 13:14	N/A	docs(api): documentar cierre de operativo de recuperacion (HU-75)
CP-H75-API-20	Ejecución de la suite de pruebas automatizadas Vitest (HU-75, OpenAPI y suite global) y análisis estático ESLint	Automatización / Calidad Estática	Unit / Service / Route / Lint	Alta	Entorno Node/Vitest en sgrai-api	npm test (dirigida y global) y npm run lint	100% de pruebas existentes aprobadas y 0 errores ESLint	38/38 tests dirigidos HU-75/OpenAPI pass, 911/911 tests globales pass (76 archivos en 7.64s) y npm run lint con 0 errores	APROBADO	30/11/2026 13:17	N/A	test(eventos-atp): pruebas de recalculo de inventario, servicio, ruta y migracion de cierre (HU-75)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Reales

### 5.1. Suite Automatizada Vitest y Calidad Estática (`CP-H75-API-20`)

```bash
# Suite dirigida HU-75 y contrato OpenAPI
npm test -- \
  src/app/api/eventos-atp/recuperacion/[id]/cerrar/__tests__/route.test.ts \
  src/modules/eventos-atp/__tests__/recuperacion.cerrar.service.test.ts \
  src/lib/db/migrations/__tests__/081_recuperacion_cierre_inventario.test.ts \
  src/modules/misiones/__tests__/mision-aceptar.repository.test.ts \
  src/app/openapi.json/__tests__/route.test.ts

# Suite completa del repositorio y ESLint
npm test
npm run lint
```

**Evidencia obtenida:**
```text
 ✓ src/lib/db/migrations/__tests__/081_recuperacion_cierre_inventario.test.ts (2 tests) 4ms
 ✓ src/modules/misiones/__tests__/mision-aceptar.repository.test.ts (9 tests) 13ms
 ✓ src/modules/eventos-atp/__tests__/recuperacion.cerrar.service.test.ts (17 tests) 18ms
 ✓ src/app/api/eventos-atp/recuperacion/[id]/cerrar/__tests__/route.test.ts (9 tests) 23ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 173ms
 Test Files  5 passed (5) | Tests  38 passed (38)

Suite global: Test Files  76 passed (76) | Tests  911 passed (911) | Duration 7.64s
ESLint: 0 errors
```

### 5.2. Migraciones Kysely, Fixture `seed:h75` y Divergencia con `develop` (`CP-H75-API-18`, `BUG-H75-API-03`)

```bash
npm run db:migrate
npm run seed:h75
git rev-list --count HEAD..develop
git merge-tree --write-tree develop HEAD
```

**Evidencia obtenida:**
```text
[OK] Migración Kysely ejecutada con éxito: "081_recuperacion_cierre_inventario"
[OK] Migración Kysely ejecutada con éxito: "082_recuperacion_reporte_patrulla"

$ npm run seed:h75
Error al ejecutar fixture H75: error: column "creado_por_id" of relation "patrulla_verificadora" does not exist

$ git rev-list --count HEAD..develop
181

$ git merge-tree --write-tree develop HEAD
CONFLICTO (contenido): Conflicto de fusión en docs/api/eventos-atp.md
CONFLICTO (contenido): Conflicto de fusión en src/lib/openapi/index.ts
CONFLICTO (contenido): Conflicto de fusión en src/lib/socket/index.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/eventos-atp/recuperacion.repository.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/eventos-atp/recuperacion.schema.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/eventos-atp/recuperacion.service.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/misiones/mision.repository.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/misiones/mision.schema.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/misiones/mision.service.ts
```

### 5.3. Autenticación, RBAC, Validación y Reglas de Estado (`CP-H75-API-07` a `CP-H75-API-17`)

```bash
# Obtener JWT de Encargado, Call Center, Supervisor y Patrulla
TOKEN_ENC=$(curl -sS -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")

# 401 sin credenciales
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Resumen valido de prueba sin token."}'

# 403 con rol Call Center / Supervisor / Patrulla
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar \
  -H "Authorization: Bearer $TOKEN_CC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Resumen valido de prueba call center."}'

# 400 resumenCierre < 10 caracteres
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Corto"}'

# 400 sobreconsumo (> cantidad_asignada)
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Resumen con sobreconsumo no permitido.","consumos":[{"recursoId":"75900000-0000-4000-8000-000000000001","cantidadConsumida":11}]}'

# 409 operativo en PLANIFICADA
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000002/cerrar \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Intento de cierre en estado invalido."}'
```

**Respuestas reales obtenidas:**
```json
// 401 Unauthorized
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}

// 403 Forbidden
{"message":"No cuenta con el permiso requerido: recuperacion:cerrar"}

// 400 Bad Request (resumenCierre < 10)
{"message":"Datos de entrada inválidos para concluir el operativo de recuperación.","errors":[{"campo":"resumenCierre","mensaje":"El resumen de cierre debe tener al menos 10 caracteres"}]}

// 400 Bad Request (sobreconsumo)
{"message":"La cantidad consumida (11) para \"Kits Emergencia QA-H75\" supera la cantidad asignada (10)."}

// 409 Conflict (PLANIFICADA)
{"message":"Solo es posible declarar concluido un operativo en estado EN_EJECUCION (estado actual: PLANIFICADA)."}
```

### 5.4. Flujo Positivo, Reintegro Parcial y Emisión WebSocket (`CP-H75-API-01` a `CP-H75-API-06`)

```bash
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000001/cerrar \
  -H "Authorization: Bearer $TOKEN_ENC" \
  -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Se entregaron 6 kits y 5 frazadas en Niebla; 4 kits devueltos a bodega.","consumos":[{"recursoId":"75900000-0000-4000-8000-000000000001","cantidadConsumida":6}]}'
```

**Respuesta real obtenida (`HTTP 200`):**
```json
{
  "message": "Operativo de recuperación concluido exitosamente.",
  "data": {
    "evento": {
      "id": "75910000-0000-4000-8000-000000000001",
      "codigo": "REC-2026-9751",
      "estado": "COMPLETADA",
      "fechaCierre": "2026-11-30T16:21:32.646Z",
      "observacionesCierre": "Se entregaron 6 kits y 5 frazadas en Niebla; 4 kits devueltos a bodega.",
      "cerradoPorId": "00000000-0000-4000-8000-000000000003"
    },
    "recursosReintegrados": [
      {
        "recursoId": "75900000-0000-4000-8000-000000000001",
        "nombre": "Kits Emergencia QA-H75",
        "esIndividual": false,
        "cantidadAsignada": 10,
        "cantidadConsumida": 6,
        "cantidadDevuelta": 4,
        "cantidadInventario": 12,
        "cantidadEnUso": 0,
        "estadoRecurso": "DISPONIBLE"
      },
      {
        "recursoId": "75900000-0000-4000-8000-000000000002",
        "nombre": "Frazadas Termicas QA-H75",
        "esIndividual": false,
        "cantidadAsignada": 5,
        "cantidadConsumida": 5,
        "cantidadDevuelta": 0,
        "cantidadInventario": 25,
        "cantidadEnUso": 0,
        "estadoRecurso": "DISPONIBLE"
      }
    ],
    "mision": {
      "id": "75920000-0000-4000-8000-000000000001",
      "codigo": "MIS-2026-9751",
      "estado": "COMPLETADA"
    },
    "patrullaLiberada": null
  }
}
```

**Evidencia WebSocket (clientes conectados a `encargado`, `mapa` y multi-sala `["sala:encargados","encargado","mapa"]`):**
```text
CLOSE_HTTP: 200
ROOM_ENCARGADO: [{"event":"recuperacion:actualizada","id":"75910000-0000-4000-8000-000000000001","estado":"COMPLETADA","accion":"CERRADA"}]
ROOM_MAPA: [{"event":"recuperacion:actualizada","id":"75910000-0000-4000-8000-000000000001","estado":"COMPLETADA","accion":"CERRADA"}]
ROOM_MULTI_DEDUP: [{"event":"recuperacion:actualizada","id":"75910000-0000-4000-8000-000000000001","estado":"COMPLETADA","accion":"CERRADA"}]
```

### 5.5. Reproducción en Vivo de Defectos (`BUG-H75-API-01`, `02`, `04`, `05`, `06`)

```bash
# BUG-H75-API-01: Cierre con activo individual (en_uso=1) y recurso reservado vía HU-32 (inv=50, en_uso=10)
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000005/cerrar \
  -H "Authorization: Bearer $TOKEN_ENC" -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Cierre con activo individual y recurso reservado por H32.","consumos":[{"recursoId":"75900000-0000-4000-8000-000000000004","cantidadConsumida":4}]}'

# BUG-H75-API-02: Cierre sobre operativo con 2 misiones EN_CURSO y 2 patrullas EN_RECUPERACION
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000006/cerrar \
  -H "Authorization: Bearer $TOKEN_ENC" -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Cierre de operativo con dos misiones y dos patrullas activas."}'

# BUG-H75-API-04: Cierre sobre operativo eliminado logicamente y patrulla desactivada NO_DISPONIBLE
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/eventos-atp/recuperacion/75910000-0000-4000-8000-000000000007/cerrar \
  -H "Authorization: Bearer $TOKEN_ENC" -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Intento de cierre sobre operativo eliminado logicamente."}'

# BUG-H75-API-05: Reporte de terreno con activo individual consumido=1, recursoId duplicado y GPS sin longitud
curl -sS -w "\nHTTP:%{http_code}\n" -X POST \
  http://localhost:3001/api/misiones/75920000-0000-4000-8000-000000000002/reportar-cierre-recuperacion \
  -H "Authorization: Bearer $TOKEN_PAT" -H "Content-Type: application/json" \
  -d '{"resumenCierre":"Reporte terreno con activo individual consumido y GPS incompleto.","consumos":[{"recursoId":"75900000-0000-4000-8000-000000000003","cantidadConsumida":1},{"recursoId":"75900000-0000-4000-8000-000000000004","cantidadConsumida":2},{"recursoId":"75900000-0000-4000-8000-000000000004","cantidadConsumida":4}],"latitud":-39.8142}'

# BUG-H75-API-06: Contrato OpenAPI (security y headers)
curl -sS http://localhost:3001/openapi.json | node -e "
const spec = JSON.parse(require('fs').readFileSync(0,'utf8'));
for (const p of ['/api/eventos-atp/recuperacion/{id}/cerrar', '/api/misiones/{id}/reportar-cierre-recuperacion']) {
  const op = spec.paths[p]?.post;
  console.log(p, JSON.stringify({ security: op?.security ?? null, headerParams: (op?.parameters ?? []).filter(x => x.in === 'header').map(x => x.name) }));
}
"
```

**Evidencias SQL y HTTP obtenidas:**
```text
-- BUG-H75-API-01 (PostgreSQL post-cierre):
         nombre         | es_individual |   estado   | cantidad_inventario | cantidad_en_uso | disponible_real
------------------------+---------------+------------+---------------------+-----------------+-----------------
 Motobomba Honda QA-H75 | t             | DISPONIBLE |                   1 |               1 |               0
 Sacos Arena H32 QA-H75 | f             | DISPONIBLE |                  56 |              10 |              46

-- BUG-H75-API-02 (PostgreSQL post-cierre):
    mision     | estado_mision |  patrulla   | estado_patrulla
---------------+---------------+-------------+-----------------
 MIS-2026-9753 | COMPLETADA    | PAT-QA75-02 | DISPONIBLE
 MIS-2026-9754 | EN_CURSO      | PAT-QA75-03 | EN_RECUPERACION

-- BUG-H75-API-04 (PostgreSQL post-cierre tras HTTP 200):
    codigo     |   estado   | eliminado
---------------+------------+-----------
 REC-2026-9757 | COMPLETADA | t

   codigo    |   estado   | activo | eliminado
-------------+------------+--------+-----------
 PAT-QA75-04 | DISPONIBLE | f      | t

-- BUG-H75-API-05 (HTTP 200 aceptando reporte corrupto):
{"message":"Reporte de cierre enviado al Centro de Mando. Pendiente de confirmación formal.","data":{"misionId":"75920000-0000-4000-8000-000000000002","recuperacionId":"75910000-0000-4000-8000-000000000005","reportePatrulla":{"resumen":"Reporte terreno con activo individual consumido y GPS incompleto.","consumos":[{"recursoId":"75900000-0000-4000-8000-000000000003","cantidadConsumida":1},{"recursoId":"75900000-0000-4000-8000-000000000004","cantidadConsumida":2},{"recursoId":"75900000-0000-4000-8000-000000000004","cantidadConsumida":4}]},"hito":{"hito":"REPORTE_CIERRE_RECUPERACION","latitud":-39.8142,"longitud":null}}}

-- BUG-H75-API-06 (OpenAPI):
/api/eventos-atp/recuperacion/{id}/cerrar {"security":null,"headerParams":["authorization","x-user-id"]}
/api/misiones/{id}/reportar-cierre-recuperacion {"security":null,"headerParams":["authorization","x-user-id"]}
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio de Aceptación / Requisito HU-75 | Alcance Backend API | Casos de Prueba Asociados | Defectos Condicionantes | Estado |
|---|---|---|---|:---:|
| **CA-1:** Acción 'Declarar Concluido' disponible para operativo en estado `EN_EJECUCION` | Validación estricta de precondición `recuperacion.estado === 'EN_EJECUCION'`, RBAC `recuperacion:cerrar` y rechazo `409 Conflict` en otros estados | `CP-H75-API-01`, `CP-H75-API-07`, `CP-H75-API-08`, `CP-H75-API-16`, `CP-H75-API-17` | `BUG-H75-API-04` (permite cerrar operativos con baja lógica) | ⚠️ **PARCIAL** |
| **CA-2:** Confirmación explícita requiriendo resumen de cierre | Validación obligatoria Zod de `resumenCierre` (10 a 2000 caracteres) y persistencia en `observaciones_cierre` y `mision_hito` | `CP-H75-API-02`, `CP-H75-API-03`, `CP-H75-API-10`, `CP-H75-API-11` | `BUG-H75-API-05` (validación incompleta en reporte de patrulla) | ⚠️ **PARCIAL** |
| **CA-3 (1):** Actualizar atómicamente `recuperacion.estado = 'COMPLETADA'` | Transacción Kysely con `FOR UPDATE`, `fecha_cierre`, `observaciones_cierre` y `cerrado_por_id` | `CP-H75-API-01`, `CP-H75-API-02`, `CP-H75-API-18` | `BUG-H75-API-04`, `BUG-H75-API-06` (`registradoPor: null` en historial) | ⚠️ **PARCIAL** |
| **CA-3 (2):** Reintegrar recursos no utilizados al inventario (`recurso.cantidad_en_uso`) | Devolución atómica sin fuga de stock ni bloqueo de activos individuales en modelos HU-29/HU-74 y HU-32 | `CP-H75-API-01`, `CP-H75-API-12`, `CP-H75-API-13`, `CP-H75-API-14`, `CP-H75-API-15` | `BUG-H75-API-01` (Crítico: `cantidad_en_uso` sin decrementar y stock fantasma con HU-32) | 🔴 **FALLIDO** |
| **CA-3 (3):** Transicionar patrullas asignadas a `DISPONIBLE` | Cierre de todas las misiones activas del operativo y liberación de todas las patrullas asignadas sin otras misiones activas | `CP-H75-API-03`, `CP-H75-API-04`, `CP-H75-API-05` | `BUG-H75-API-02` (Crítico: solo libera 1 misión/patrulla), `BUG-H75-API-04` (reactiva patrulla desactivada/`NO_DISPONIBLE`) | 🔴 **FALLIDO** |
| **CA-4:** Emitir notificación WebSocket `recuperacion:actualizada` a salas `encargado` y `mapa` | Emisión post-commit deduplicada a `["sala:encargados", "encargado", "mapa"]` y publicación simétrica en Redis Pub/Sub | `CP-H75-API-06`, `CP-H75-API-20` | Ninguno | 🟢 **CUMPLIDO** |
| **Contrato OpenAPI, Documentación y Control de Versiones** | Esquema OpenAPI 3.0 con `BearerAuth`, documentación en `docs/api/`, fixture `seed:h75` funcional y rama sincronizada con `develop` | `CP-H75-API-18`, `CP-H75-API-19`, `CP-H75-API-20` | `BUG-H75-API-03` (181 commits detrás, 9 conflictos, `seed:h75` roto), `BUG-H75-API-05` (sin docs/tests en `reportar-cierre-recuperacion`), `BUG-H75-API-06` (`BearerAuth` ausente en OpenAPI) | 🔴 **FALLIDO** |


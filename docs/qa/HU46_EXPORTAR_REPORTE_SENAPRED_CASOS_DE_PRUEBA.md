# Informe de Auditoría Técnica, Re-Test y Matriz de Casos de Prueba (QA): HU-46 — Exportar Informe Alfa 37G para SENAPRED (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Reportería y Analítica (`sgrai-api` — `GET /api/reportes/senapred/alfa37g`).  
> **Historia de Usuario:** HU-46 — *"Como Supervisor Quiero generar y exportar un reporte consolidado de gestión en el formato estandarizado Informe Alfa 37G exigido por SENAPRED. Para cumplir oportunamente con las obligaciones de reportería oficial ante el organismo nacional de emergencias sobre incidentes, damnificados y recursos comunales movilizados."*  
> **Desarrollador Asignado:** `zetastormy`  
> **Responsable de Auditoría:** Liderazgo de Aseguramiento de Calidad (QA Lead) — Proyecto SGRAI  
> **Servicio Backend Auditado:** `sgrai-api` (Next.js 16.3.4 Route Handlers + TypeScript 5 + Kysely + PostgreSQL 16 + PostGIS 3.4 + Zod 4 + Vitest 3.2.7).  
> **Rama Git Evaluada:** `feature/h46-exportar-reporte-senapred`  
> **Commits Evaluados en la Rama (HU-46):**  
> * `feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)`  
> * `docs(api): documentar endpoint SENAPRED Alfa 37G, mapeo taxonomico y auditoria de exportaciones (H46)`  
> * `fix(reporteria): eliminar doble alias LATERAL en consulta de misiones Alfa 37G y agregar test de regresion SQL (H46)`  
> * `fix(reporteria): redisenar layout PDF/CSV Alfa 37G sin solapamientos, destacar fecha de emision y reemplazar seccion VI por datos del emisor (H46)`  
> * `chore(git): integrar origin/develop y fixes QA de H48/H51 en H45`  
> * `chore(git): integrar origin/feature/h45-dashboard-estadistico-supervisor en feature/h46`  
> * `chore(git): integrar origin/develop en feature/h46`  
> * `fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)`  
>  
> **Fecha de Auditoría Inicial:** 14/12/2026 11:09  
> **Fecha de Re-Test Final:** 14/12/2026 14:06  
> **Estado de Certificación:** 🟢 **CERTIFICADO / APROBADO PARA MERGE A `develop` — 5/5 DEFECTOS CORREGIDOS, 21/21 CASOS APROBADOS/CORREGIDOS**

---

## 1. Resumen Ejecutivo de Auditoría Técnica y Re-Test

El **14/12/2026 (11:09)** se ejecutó la auditoría técnica inicial sobre `feature/h46-exportar-reporte-senapred`, identificándose **5 defectos reales** (`BUG-H46-API-01` a `BUG-H46-API-05`) que bloquearon la integración a `develop`. Posteriormente, tras la integración de `origin/develop` y el commit de correcciones del desarrollador (`fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)`), el **14/12/2026 (14:06)** se ejecutó el ciclo completo de **Re-Test** mediante inspección de código fuente, simulación de fusión GitFlow (`git merge-tree --write-tree`), migraciones Kysely en PostgreSQL 16 (`npm run db:migrate`), verificación estática (`npx next typegen && npx tsc --noEmit && npm run lint`), suite completa Vitest (`npm test`), validación del contrato vivo `GET /openapi.json` y pruebas end-to-end contra `http://localhost:3001`.

Los resultados del Re-Test confirman la subsanación íntegra de los **5 defectos reportados** y la ausencia de regresiones en el resto del sistema:

1. **`BUG-H46-API-01` (CRÍTICA — CORREGIDO):** `feature/h46-exportar-reporte-senapred` registra **`0` commits de atraso** frente a `origin/develop` (`0\t29` en `git rev-list`), fusión completamente limpia (`MERGE_TREE_CLEAN`, `0` conflictos en `git merge-tree --write-tree origin/develop HEAD`), preservación del permiso `PERMISO_LEER_EVENTO_ATP` (`eventos_atp:leer` de H62) en `src/modules/eventos-atp/evento-atp.service.ts` (`GET /api/eventos-atp` con `SUPERVISOR` responde `HTTP 200`), y migración renumerada secuencialmente como `100_supervisor_permiso_senapred_y_auditoria.ts` por encima de `099_cuadrilla_ultima_ubicacion.ts`.
2. **`BUG-H46-API-02` (CRÍTICA — CORREGIDO):** `senapred-alfa37g.utils.ts` acepta tanto `recursoId` (camelCase persistido por `cerrarMisionCuadrillaRepo`) como `recurso_id`; `senapred-alfa37g.repository.ts` incluye asignaciones históricas de `cuadrilla_recurso` desvinculadas dentro del rango (`desvinculado_en`) cuando el insumo se agotó al 100% (`activo = false`) y consulta `recuperacion_recurso.cantidad_consumida`. En escenario controlado `2026-06-15`, el CSV consolidó `Sacos QA H46;Delegación Municipal Norte;10;10;Disponible` y `Kits QA H46;Delegación Municipal Norte;10;4;Disponible`.
3. **`BUG-H46-API-03` (ALTA — CORREGIDO):** `senapred-alfa37g.repository.ts` ordena los reportes de terreno por `creado_en DESC` y `senapred-alfa37g.utils.ts` aplica precedencia cronológica real (`creado_en` antes que `version_reporte`), inspecciona recursivamente `detalles_evaluacion.evaluacionPrioridadPrevia` cuando `VERIFICACION_CIERRE` omite `familias[]`, y corrige el respaldo de `familiasFallback` para asignar `1` familia cuando `personas > 0` y no existe conteo explícito. En la base semilla (`2026-01-01..2026-12-31`) el consolidado ascendió de `33` a `37` personas afectadas, de `5` a `9` familias afectadas y `11` viviendas evaluadas.
4. **`BUG-H46-API-04` (ALTA — CORREGIDO):** Secciones II y V excluyen operativos en estado `CANCELADA`, misiones con baja lógica (`eliminado_en IS NOT NULL`) en `evento_prevencion` / `recuperacion`, y misiones no desplegadas (`CANCELADA`, `RECHAZADA`, `PLANIFICADA`) mediante `ESTADOS_MISION_DESPLEGADA`. En `2026-06-16` aislado todas las métricas de despliegue retornaron `0`; en la base semilla, `Operativos de Prevencion` ajustó de `6` a `5` y `Motobomba Caudal 4"` de `21` a `17` al excluir `PREV-2026-9004` (`CANCELADA`).
5. **`BUG-H46-API-05` (BAJA — CORREGIDO):** `GET /openapi.json` (`version: 0.14.0`) expone `FormatoSenapred` con `"enum": ["pdf", "csv"]` sin `null`; la Sección I del CSV elimina la fila duplicada `Fecha Emision (Chile)` dejando únicamente `Fecha y Hora de Emision (Chile)`; y `docs/api/reporteria-y-analitica.md` (línea 40) documenta ambos permisos (`dashboard:estadisticas:leer` y `reportes:senapred:exportar`) en `403 Forbidden`.

| Métrica de Calidad | Auditoría Inicial (14/12/2026 11:09) | Re-Test Final (14/12/2026 14:06) | Observaciones Técnicas de Re-Test |
|---|:---:|:---:|---|
| **Total de Casos en Matriz** | **21** | **21** | 5 Defectos subsanados (`BUG-H46-API-01` a `05`) + 16 Casos Funcionales, RBAC, Validación, BD y Contrato (`CP-H46-API-01` a `16`) |
| **Casos Aprobados (`APROBADO`) / Corregidos (`CORREGIDO`)** | **16** (`76.2%`) | **21** (`100.0%`) | 5 Defectos en estado `CORREGIDO` + 16 Casos en estado `APROBADO` |
| **Defectos Abiertos (`ABIERTO`)** | **5** (2 Críticos, 2 Altos, 1 Bajo) | **0** | Todos los defectos verificados con evidencia en código, pruebas automatizadas y endpoints en vivo |
| **Casos Bloqueados (`BLOQUEADO`)** | **0** | **0** | PostgreSQL 16 + PostGIS (`5001`), Redis 7 (`6001`) y servidor Next.js (`3001`) operativos |
| **Suite Dirigida HU-46 y OpenAPI (Vitest)** | 🟢 **27/27 pass** (`1.13s`) | 🟢 **31/31 pass** (`4.14s`) | 7 archivos (`route` 7, `generators` 4, `repository` 4, `service` 4, `utils` 8, `100` 3, `openapi` 1) |
| **Suite Filtrada `-t "alfa37g\|Alfa 37G\|Migración 100"`** | 🟢 **26/26 pass** (`9.10s`) | 🟢 **30/30 pass** (`39.27s`) | 6 archivos ejecutados (`194` archivos / `1755` tests omitidos por filtro) |
| **Suite Global del Repositorio (`npm test`)** | 🟢 **1546/1546 pass** (`10.24s`) | 🟢 **1785/1785 pass** (`27.61s`) | `200/200` archivos ejecutados con `0` fallos y `0` tests omitidos |
| **Chequeo de Tipos y ESLint (`tsc` / `lint`)** | 🟢 **0 errores** | 🟢 **0 errores** | `npx next typegen && npx tsc --noEmit && npm run lint` finalizados con código de salida `0` |
| **Migración en PostgreSQL (`npm run db:migrate`)** | 🟢 **Migración `096` aplicada** | 🟢 **Migración `100` aplicada** | `093`, `094`, `095` y `100_supervisor_permiso_senapred_y_auditoria` aplicadas; `ADMIN` y `SUPERVISOR` con `reportes:senapred:exportar` |
| **Integración GitFlow (`origin/develop`)** | 🔴 **10 conflictos / 109 atrás** | 🟢 **0 conflictos / 0 atrás** | `git rev-list` = `0\t29`; `git merge-tree --write-tree` limpio (árbol `b8dc636602060f18676d5c3160decf09af8fc5d4`) |

---

## 2. Registro Técnico de Defectos Detectados y Verificación de Correcciones (Re-Test)

### `BUG-H46-API-01`: Desincronización de 109 Commits con `origin/develop`, 10 Archivos en Conflicto de Fusión (Colisión RBAC con H62) y Desalineación de Migraciones (`093`-`096` vs `097`-`099`)
* **Severidad:** **CRÍTICA** (Integración GitFlow, Integridad de Migraciones Kysely y Contrato RBAC).
* **Estado Inicial (14/12/2026 11:09):** 🔴 **ABIERTO**.
* **Estado Re-Test (14/12/2026 14:06):** 🟢 **CORREGIDO**.
* **Archivos Afectados / Corregidos:**
  * Integración Git en rama `feature/h46-exportar-reporte-senapred` (`chore(git): integrar origin/develop en feature/h46`)
  * `src/modules/eventos-atp/evento-atp.service.ts` (preserva `PERMISOS_CONSULTA_EVENTO_ATP = [PERMISO_LEER_EVENTO_ATP]`)
  * `src/lib/db/migrations/100_supervisor_permiso_senapred_y_auditoria.ts` (renumerada tras `099_cuadrilla_ultima_ubicacion.ts`)
  * `src/lib/db/migrations/__tests__/100_supervisor_permiso_senapred_y_auditoria.test.ts` (`3/3` tests)
* **Hallazgo Inicial:** `feature/h46-exportar-reporte-senapred` acumulaba `109` commits de atraso frente a `origin/develop`, `10` archivos en conflicto al simular fusión (incluyendo sobrescritura de `PERMISOS_CONSULTA_EVENTO_ATP` de H62 en `evento-atp.service.ts`) y migraciones `093`-`096` por detrás de `097`-`099` de `develop`.
* **Verificación en Re-Test:**
  1. `git rev-list --left-right --count origin/develop...HEAD` retornó `0\t29` (`0` commits detrás de `origin/develop`).
  2. `git merge-tree --write-tree origin/develop HEAD` finalizó limpio con salida de árbol `b8dc636602060f18676d5c3160decf09af8fc5d4` (`0` conflictos).
  3. En `src/modules/eventos-atp/evento-atp.service.ts`, `PERMISOS_CONSULTA_EVENTO_ATP` conserva `[PERMISO_LEER_EVENTO_ATP]` y `SUPERVISOR GET /api/eventos-atp` respondió `HTTP 200 OK`.
  4. `npm run db:migrate` aplicó `093_...`, `094_...`, `095_...` y `100_supervisor_permiso_senapred_y_auditoria` con salida `0`; consulta sobre `rol_permiso` confirmó que tanto `ADMIN` como `SUPERVISOR` poseen `reportes:senapred:exportar`.

---

### `BUG-H46-API-02`: Omisión Total de Materiales Consumidos por Cuadrillas (`recursoId` vs `recurso_id`), Exclusión de `cuadrilla_recurso` Agotados (`activo = false`) y Omisión de `recuperacion_recurso.cantidad_consumida`
* **Severidad:** **CRÍTICA** (Pérdida de Integridad de Datos en Sección V del Informe Oficial SENAPRED).
* **Estado Inicial (14/12/2026 11:09):** 🔴 **ABIERTO**.
* **Estado Re-Test (14/12/2026 14:06):** 🟢 **CORREGIDO**.
* **Archivos Afectados / Corregidos:**
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.utils.ts` (acepta `mat.recursoId ?? mat.recurso_id` y aplica `max(cantidadMovilizada, cantidadConsumida)`)
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.repository.ts` (incluye `cuadrilla_recurso` inactivos cuyo `desvinculado_en` está en el período y selecciona `recuperacion_recurso.cantidad_consumida`)
  * `src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.utils.test.ts` y `senapred-alfa37g.repository.test.ts`
* **Hallazgo Inicial:** `senapred-alfa37g.utils.ts` leía únicamente `mat.recurso_id` ignorando `recursoId` camelCase; recursos consumidos al 100% (`cuadrilla_recurso.activo = false`) desaparecían de Sección V; y `recuperacion_recurso.cantidad_consumida` se reportaba en `0`.
* **Verificación en Re-Test:** En prueba E2E sobre escenario controlado `2026-06-15` (`ATP-QA-H46`, eliminando datos temporales tras verificar) con `10` `Sacos QA H46` consumidos al 100% (`recursoId`, `cuadrilla_recurso.activo = false` con `desvinculado_en` en rango) y `REC-QA-H46-1` (`cantidad_asignada = 10`, `cantidad_consumida = 4` en `Kits QA H46`), el endpoint retornó exactamente:
  * `Sacos QA H46;Delegación Municipal Norte;10;10;Disponible`
  * `Kits QA H46;Delegación Municipal Norte;10;4;Disponible`

---

### `BUG-H46-API-03`: Pérdida de Conteo de `familiasAfectadas` (`0` por `enteroNoNegativo(0, 1)`), Pérdida de Desglose en `VERIFICACION_CIERRE` y Precedencia Errónea de `version_reporte` Entre Misiones
* **Severidad:** **ALTA** (Exactitud del Catastro Demográfico y Evaluación Habitacional SENAPRED — CA-4).
* **Estado Inicial (14/12/2026 11:09):** 🔴 **ABIERTO**.
* **Estado Re-Test (14/12/2026 14:06):** 🟢 **CORREGIDO**.
* **Archivos Afectados / Corregidos:**
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.repository.ts` (`orderBy created_en desc` en reportes de terreno)
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.utils.ts` (precedencia cronológica por `creado_en`, lectura recursiva de `evaluacionPrioridadPrevia` y corrección de `familiasFallback` ante `personas > 0`)
* **Hallazgo Inicial:** `enteroNoNegativo(familiasFallback, personas > 0 ? 1 : 0)` con `familiasFallback = 0` retornaba `0`; `VERIFICACION_CIERRE` sin `familias[]` ignoraba `evaluacionPrioridadPrevia`; y `version_reporte` se comparaba antes que `creado_en`.
* **Verificación en Re-Test:**
  1. Escenario E2E `2026-06-15` (`REPORTE_CUADRILLA v1` cronológicamente posterior a `VERIFICACION_CIERRE v2`): retornó `Personas Afectadas;9`, `Familias Afectadas;2`, `Ninos y Ninas (<14);3`, `Adultos Mayores (>=65);2`, `Dano Mayor (No Habitable);1`, `Destruida / Inhabitable;1`, `Total Viviendas con Dano;2`, `Total Viviendas Evaluadas;2`.
  2. Escenario E2E `2026-06-17` (`EVALUACION_PRIORIDAD v1` -> `VERIFICACION_CIERRE v2` sin `familias[]` en raíz, heredando `evaluacionPrioridadPrevia`): retornó `Personas Afectadas;6`, `Familias Afectadas;2`, `Ninos y Ninas (<14);2`, `Adultos Mayores (>=65);1`, `Dano Mayor (No Habitable);1`, `Destruida / Inhabitable;1`.
  3. Base de datos semilla (`2026-01-01..2026-12-31`, folio `4f15ff91-c83a-43db-9c75-f2a335346238`): consolidó `Personas Afectadas;37`, `Familias Afectadas;9` y `Total Viviendas Evaluadas;11`.

---

### `BUG-H46-API-04`: Contabilización de Misiones `CANCELADA`/`RECHAZADA`/`PLANIFICADA` y Operativos `CANCELADA` como Despliegue Efectivo y Recursos Movilizados, más Joins sin Filtro `eliminado_en IS NULL`
* **Severidad:** **ALTA** (Veracidad Operacional del Reporte Oficial SENAPRED — Secciones II y V).
* **Estado Inicial (14/12/2026 11:09):** 🔴 **ABIERTO**.
* **Estado Re-Test (14/12/2026 14:06):** 🟢 **CORREGIDO**.
* **Archivos Afectados / Corregidos:**
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.repository.ts` (exclusión de `CANCELADA` en `qPrevencion`, `qRecuperacion`, `qRecPrevencion` y `qRecRecuperacion`, y filtro `eliminado_en IS NULL` en joins de `qMisiones`)
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.utils.ts` (`ESTADOS_MISION_DESPLEGADA` restringido a misiones efectivamente desplegadas)
* **Hallazgo Inicial:** Operativos `CANCELADA` (como `PREV-2026-9004`), misiones `CANCELADA`/`RECHAZADA`/`PLANIFICADA` y registros de prevención/recuperación con `eliminado_en` no nulo se contabilizaban como despliegue real.
* **Verificación en Re-Test:**
  1. Escenario E2E `2026-06-16` con únicamente `PREV-QA-H46-C` (`CANCELADA`), `REC-QA-H46-C` (`CANCELADA`), `MIS-QA-H46-RECH` (`RECHAZADA`) y `MIS-QA-H46-CANC` (`CANCELADA`): retornó `0` para `Operativos de Prevencion`, `Operativos de Recuperacion`, `Total Misiones Desplegadas`, `Cuadrillas Movilizadas` y `Patrullas Verificadoras Movilizadas`, y tablas vacías de cuadrillas y recursos.
  2. Base de datos semilla (`2026-01-01..2026-12-31`): `Operativos de Prevencion` disminuyó de `6` a `5` y `"Motobomba Caudal 4""";Sin delegación;17;0;Disponible` disminuyó de `21` a `17` unidades (excluyendo las `4` de `PREV-2026-9004` `CANCELADA`).

---

### `BUG-H46-API-05`: `FormatoSenapred` con `enum: ["pdf", "csv", null]` en OpenAPI, Fila de Fecha Duplicada en CSV Sección I y Sección 3 Parcial en `docs/api/reporteria-y-analitica.md`
* **Severidad:** **BAJA** (Calidad de Contrato OpenAPI, Consistencia de Salida CSV y Documentación).
* **Estado Inicial (14/12/2026 11:09):** 🔴 **ABIERTO**.
* **Estado Re-Test (14/12/2026 14:06):** 🟢 **CORREGIDO**.
* **Archivos Afectados / Corregidos:**
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.schema.ts` (`.openapi("FormatoSenapred", { type: "string", enum: [...FORMATOS_SENAPRED_PERMITIDOS], ... })`)
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.csv.ts` (eliminación de fila redundante `Fecha Emision (Chile)`)
  * `docs/api/reporteria-y-analitica.md` (línea 40 actualizada con `reportes:senapred:exportar`)
* **Hallazgo Inicial:** `FormatoSenapred` exponía `enum: ["pdf", "csv", null]` en `/openapi.json`; el CSV repetía fecha de emisión en dos filas dentro de Sección I; y la documentación API omitía `reportes:senapred:exportar` en `403 Forbidden`.
* **Verificación en Re-Test:**
  1. `GET http://localhost:3001/openapi.json` (`version: 0.14.0`) expone `"FormatoSenapred":{"type":"string","enum":["pdf","csv"],"description":"Formato de archivo descargable del Informe Alfa 37G (por defecto 'pdf')","example":"pdf"}`.
  2. El CSV emitido presenta únicamente `Fecha y Hora de Emision (Chile)` sin la fila duplicada `Fecha Emision (Chile)`.
  3. `docs/api/reporteria-y-analitica.md:40` detalla explícitamente `dashboard:estadisticas:leer` y `reportes:senapred:exportar` en `403 Forbidden`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H46-API-01` | Sincronización de rama con `origin/develop`, fusión sin conflictos (H62 en `evento-atp.service.ts`) y secuencia lineal de migraciones (`100_supervisor_permiso_senapred_y_auditoria.ts`) | Integración / GitFlow | Git / Migraciones / RBAC | Crítica | Rama `feature/h46-exportar-reporte-senapred` comparada contra `origin/develop` | `git rev-list --left-right --count origin/develop...HEAD`, `git merge-tree --write-tree origin/develop HEAD`, `npm run db:migrate` y `GET /api/eventos-atp` con `SUPERVISOR` | Rama al día con `origin/develop`, `0` conflictos de fusión, paridad RBAC H62 y migración posterior a `099_` | Re-Test OK: `0` commits atrás (`29` adelante), `0` conflictos en `merge-tree` (árbol limpio), `evento-atp.service.ts` conserva `eventos_atp:leer` (`HTTP 200` `SUPERVISOR`) y migración `100_` aplicada en BD (`ADMIN` y `SUPERVISOR` con permiso) | CORREGIDO | 14/12/2026 11:04 | 14/12/2026 14:06 | chore(git): integrar origin/develop en feature/h46; fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI) |
| `BUG-H46-API-02` | Consolidación de `materiales_consumidos` (`recursoId` camelCase) en `REPORTE_CUADRILLA`, `cuadrilla_recurso` agotados (`activo=false`) y `recuperacion_recurso.cantidad_consumida` | Integridad / Regla de Negocio | Repositorio / Utils / E2E | Crítica | Misión `ATENCION_CUADRILLA` con consumo total (`10` Sacos QA H46, `recursoId`, `activo=false`) y `recuperacion_recurso` con `cantidad_consumida = 4` (`10` Kits QA H46) | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-06-15&fechaHasta=2026-06-15&eventoAtpId=96460000-...0001&formato=csv` con Bearer `SUPERVISOR` | Sección V muestra `Sacos QA H46` con `Consumido: 10` y `Kits QA H46` con `Movilizado: 10, Consumido: 4` | Re-Test OK: CSV emite `Sacos QA H46;Delegación Municipal Norte;10;10;Disponible` y `Kits QA H46;Delegación Municipal Norte;10;4;Disponible` | CORREGIDO | 14/12/2026 11:08 | 14/12/2026 14:06 | fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI) |
| `BUG-H46-API-03` | Extracción de `familiasAfectadas` sin `familias[]` (`familiasFallback`), respaldo en `evaluacionPrioridadPrevia` y precedencia cronológica entre misiones (`creado_en`) | Integridad / Regla de Negocio | Utils / E2E BD | Alta | Incidente con `EVALUACION_PRIORIDAD (v1)` -> `VERIFICACION_CIERRE (v2)` -> `REPORTE_CUADRILLA (v1, posterior)` (`2026-06-15`), cierre con `evaluacionPrioridadPrevia` (`2026-06-17`) y BD semilla | `GET /api/reportes/senapred/alfa37g` para `2026-06-15`, `2026-06-17` y `2026-01-01..2026-12-31` (`formato=csv`) | Prevalece reporte cronológicamente más reciente, hereda `evaluacionPrioridadPrevia` y evita `familias=0` ante `personas>0` | Re-Test OK: `2026-06-15` (`9` pers., `2` fam., `3` niños, `2` adultos mayores, `1` Daño Mayor, `1` Destruida); `2026-06-17` (`6` pers., `2` fam.); BD semilla (`37` pers., `9` fam., `11` viv. evaluadas) | CORREGIDO | 14/12/2026 11:08 | 14/12/2026 14:06 | fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI) |
| `BUG-H46-API-04` | Exclusión de misiones `CANCELADA`/`RECHAZADA`/`PLANIFICADA`, operativos `CANCELADA` y bajas lógicas (`eliminado_en`) en Secciones II y V | Regla de Negocio ICS | Repositorio / Utils / E2E | Alta | Fecha `2026-06-16` con `PREV-QA-H46-C` (`CANCELADA`), `REC-QA-H46-C` (`CANCELADA`), `MIS-QA-H46-RECH` (`RECHAZADA`), `MIS-QA-H46-CANC` (`CANCELADA`) y BD semilla (`PREV-2026-9004`) | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-06-16&fechaHasta=2026-06-16&formato=csv` y `2026-01-01..2026-12-31` con Bearer `SUPERVISOR` | `0` operativos activos, `0` cuadrillas/patrullas movilizadas y `0` recursos movilizados en `2026-06-16` | Re-Test OK: `2026-06-16` retorna `0` en operativos, misiones, cuadrillas y patrullas movilizadas y tablas vacías; BD semilla ajusta `Operativos de Prevencion: 5` y `Motobomba Caudal 4": 17` | CORREGIDO | 14/12/2026 11:08 | 14/12/2026 14:06 | fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI) |
| `BUG-H46-API-05` | Contrato OpenAPI de `FormatoSenapred` sin `null` en `enum`, eliminación de fila fecha duplicada en CSV Sección I y actualización de sección 3 en `docs/api/reporteria-y-analitica.md` | Contrato / Docs / Salida | OpenAPI / CSV / Docs | Baja | Servidor exponiendo `GET /openapi.json` (`0.14.0`) y archivo CSV descargado en vivo | `GET /openapi.json`, `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&formato=csv` e inspección de `docs/api/reporteria-y-analitica.md` | `FormatoSenapred` con `enum: ["pdf", "csv"]`, una sola fila de emisión en Sección I CSV y `403` completo en docs | Re-Test OK: `FormatoSenapred` expone `enum: ["pdf","csv"]`; CSV emite solo `Fecha y Hora de Emision (Chile)`; `docs/api/reporteria-y-analitica.md:40` incluye `reportes:senapred:exportar` | CORREGIDO | 14/12/2026 11:06 | 14/12/2026 14:06 | fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI) |
| `CP-H46-API-01` | Exportación exitosa en formato PDF por defecto para rol `SUPERVISOR` con cabeceras de descarga y folio de auditoría (`200 OK`) | Funcional / Positiva | E2E / Endpoint | Crítica | Usuario `supervisor@valdivia.cl` con permiso `reportes:senapred:exportar` vigente en BD | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31` con `Authorization: Bearer <TOKEN_SUPERVISOR>` | HTTP `200 OK`, `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="informe-alfa-37g-comuna-valdivia-2026-01-01_a_2026-12-31.pdf"`, `X-Reporte-Auditoria-Id` UUID y binario `%PDF-1.4` | Re-Test OK: HTTP `200 OK` (`36485` bytes, `%PDF-1.4`, `3` págs A4), `Content-Disposition` exacto y `X-Reporte-Auditoria-Id: 7c746e3f-e87e-4bb4-85f7-840a42a69f1d` | APROBADO | 14/12/2026 11:06 | 14/12/2026 14:06 | fix(reporteria): redisenar layout PDF/CSV Alfa 37G sin solapamientos, destacar fecha de emision y reemplazar seccion VI por datos del emisor (H46) |
| `CP-H46-API-02` | Exportación exitosa en formato CSV UTF-8 con BOM, delimitador `;` y mitigación contra CSV Formula Injection (`200 OK`) | Funcional / Seguridad | E2E / Generador CSV | Crítica | Usuario `SUPERVISOR` autenticado y suite `senapred-alfa37g.generators.test.ts` | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&formato=csv` y pruebas de `escaparCeldaCsv` | HTTP `200 OK`, `Content-Type: text/csv; charset=utf-8`, BOM `\uFEFF`, secciones I a VI completas y fórmulas prefijadas con `'` | Re-Test OK: HTTP `200 OK` CSV (`X-Reporte-Auditoria-Id: 4f15ff91-c83a-43db-9c75-f2a335346238`, `Personas Afectadas;37`, `Familias Afectadas;9`, `Total Viviendas Evaluadas;11`) y `4/4` tests de `generators.test.ts` aprobados (`63ms`) | APROBADO | 14/12/2026 11:06 | 14/12/2026 14:06 | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-03` | Autorización para rol `ADMIN` (`200 OK`) y tolerancia a parámetros opcionales vacíos o `formato=CSV` en mayúsculas | Funcional / RBAC | E2E / Schema | Alta | Usuario `admin@valdivia.cl` (`ADMIN`) y usuario `supervisor@valdivia.cl` | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&delegacionId=30000000-...0001&formato=csv` (`ADMIN`) y `?delegacionId=&eventoAtpId=&formato=CSV` (`SUPERVISOR`) | HTTP `200 OK` en ambos casos normalizando `formato` a `csv` y tratando vacíos como consolidado comunal | Re-Test OK (`ADMIN`): HTTP `200 OK` (`Solicitante;Administrador General (Administrador)`, folio `8adabc46-879c-408b-884d-ec18ef5017b4`); inicial `formato=CSV` y vacíos `200 OK` | APROBADO | 14/12/2026 11:06 | 14/12/2026 14:06 | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-04` | Filtrado por `delegacionId` y por `eventoAtpId` (con datos y sin registros vinculados), incluyendo nombre de archivo sanitizado | Funcional / Filtros | E2E / API REST | Alta | Delegación Norte (`30000000-...0001`), Evento ATP `ATP-2026-MAYO` (`52d1ce84-...`) y Evento ATP QA (`96460000-...0001`) | `GET /api/reportes/senapred/alfa37g` con `delegacionId` (`DEL_NORTE`) y con `eventoAtpId` (`ATP-2026-MAYO` y `ATP-QA-H46`) | HTTP `200 OK` aislando métricas de la delegación/ATP y generando `filename` sanitizado | Re-Test OK: `DEL_NORTE` (`ADMIN`) y `ATP-QA-H46` (`2026-06-15`) aislaron métricas correctamente; inicial `ATP-2026-MAYO` `200 OK` PDF (`16398` bytes) | APROBADO | 14/12/2026 11:09 | 14/12/2026 14:06 | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-05` | Registro persistente de auditoría en `auditoria_exportacion_reporte` (usuario, fecha/hora, filtros, métricas y archivo — CA-5) | Auditoría / BD | Repositorio / PostgreSQL | Crítica | Exportaciones ejecutadas vía HTTP `GET /api/reportes/senapred/alfa37g` por `SUPERVISOR` y `ADMIN` | Verificación de `X-Reporte-Auditoria-Id` y fila emitida `Folio Auditoria` tras migración `100` | Fila persistida con `usuario_id`, `formato`, `fecha_desde`, `fecha_hasta`, `delegacion_id`, `evento_atp_id`, `filtros_aplicados`, `resumen_metricas`, `nombre_archivo` y `creado_en` | Re-Test OK: Folios generados y validados (`7c746e3f-e87e-4bb4-85f7-840a42a69f1d` PDF `SUPERVISOR`, `4f15ff91-c83a-43db-9c75-f2a335346238` CSV `SUPERVISOR`, `8adabc46-879c-408b-884d-ec18ef5017b4` CSV `ADMIN`) | APROBADO | 14/12/2026 11:09 | 14/12/2026 14:06 | fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI) |
| `CP-H46-API-06` | Regla anti-doble conteo entre `evento_asistencia_social` y `reporte_terreno` e inclusión de casos sociales sin `incidente_id` | Regla de Negocio / Integridad | Utils / E2E | Crítica | Incidente `inc-1` con reporte preliminar (`99` pers.) y ficha social (`6` pers.), más caso social `soc-2` sin `incidente_id` (`2` pers.) y `INC-QA-H25-02` en BD | Ejecución de `senapred-alfa37g.utils.test.ts` (`8/8` tests) | `evento_asistencia_social` prevalece sobre `reporte_terreno` para el mismo `incidente_id` y suma casos excepcionales sin doble conteo | Re-Test OK: `senapred-alfa37g.utils.test.ts` aprobó `8/8` tests en `61ms` manteniendo la regla anti-doble conteo y los nuevos casos de precedencia y consumos | APROBADO | 14/12/2026 11:06 | 14/12/2026 14:06 | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-07` | Precisión de zona horaria `America/Santiago` en rango diario (`2026-12-14`) y frontera exacta de `366` días (`200 OK`) | Funcional / Límite | Repositorio / E2E | Alta | `3` incidentes registrados el `2026-12-14` (`04:50 UTC` = `01:50` Chile) y rango `2026-01-01..2027-01-02` (`366` días) | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-12-14&fechaHasta=2026-12-14&formato=csv` y `?fechaDesde=2026-01-01&fechaHasta=2027-01-02&formato=csv` | HTTP `200 OK` capturando exactamente los `3` incidentes del día en hora chilena y aceptando rango de `366` días | `2026-12-14`: HTTP `200 OK` con `Total Incidentes;3` (`2` Resuelto, `1` En Atención); `366` días: HTTP `200 OK` | APROBADO | 14/12/2026 11:08 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-08` | Rechazo de peticiones sin autenticación, con token JWT inválido o con usuario desactivado (`activo = false`) (`401 Unauthorized`) | Seguridad / Auth | E2E / AuthGuard | Crítica | Petición anónima, token adulterado y usuario `SUPERVISOR` temporalmente en `activo = false` | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-12-31` sin header, con `Bearer invalid.token.here` y con JWT de usuario inactivo | HTTP `401 Unauthorized` bloqueando los 3 escenarios | Re-Test OK: Petición sin token retornó HTTP `401 Unauthorized` (`"Se requiere cabecera de autenticación Authorization: Bearer <token>."`), más `route.test.ts` `7/7` (`56ms`) | APROBADO | 14/12/2026 11:09 | 14/12/2026 14:06 | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-09` | Control de acceso RBAC exigiendo permiso `reportes:senapred:exportar` (`403 Forbidden` para `CALL_CENTER` y `ENCARGADO` — CA-6) | Seguridad / RBAC | E2E / AuthService | Crítica | Usuarios `callcenter@valdivia.cl` (`CALL_CENTER`) y `encargado@valdivia.cl` (`ENCARGADO`) sin `reportes:senapred:exportar` | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-12-31` con Bearer de `CALL_CENTER` y `ENCARGADO` | HTTP `403 Forbidden` indicando permiso requerido `reportes:senapred:exportar` | Re-Test OK: `callcenter@valdivia.cl` retornó HTTP `403 Forbidden`: `{"message":"No cuenta con el permiso requerido: reportes:senapred:exportar"}` | APROBADO | 14/12/2026 11:06 | 14/12/2026 14:06 | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-10` | Validación de rango temporal obligatorio, fechas inexistentes (`2026-02-30`), `fechaDesde > fechaHasta` y rango superior a `366` días (`400 Bad Request`) | Validación / Schema | E2E / Zod | Alta | JWT `SUPERVISOR` válido | Peticiones sin fechas, `2026-02-30..2026-03-01`, `2026-11-01..2026-10-01` y `2026-01-01..2027-01-03` (`367` días) | HTTP `400 Bad Request` detallando errores en arreglo `errors` | Re-Test OK: `2026-01-01..2027-01-03` (`367` días) retornó HTTP `400 Bad Request` (`"El rango entre fechaDesde y fechaHasta no puede superar los 366 días."`); todos los casos en `route.test.ts` `7/7` | APROBADO | 14/12/2026 11:08 | 14/12/2026 14:06 | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-11` | Validación de UUID en `delegacionId`/`eventoAtpId` y enumeración de `formato` (`xlsx` rechazado) (`400 Bad Request`) | Validación / Contrato | E2E / Zod | Media | JWT `SUPERVISOR` válido | `?delegacionId=no-uuid&eventoAtpId=tampoco` y `?formato=xlsx` | HTTP `400 Bad Request` detallando errores para `delegacionId`, `eventoAtpId` y `formato` | Ambas peticiones retornaron HTTP `400 Bad Request` con los errores estructurados en `errors` | APROBADO | 14/12/2026 11:09 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-12` | Manejo controlado de inexistencia de `delegacionId` o `eventoAtpId` en base de datos (`404 Not Found`) | Funcional / Negativa | E2E / Servicio | Alta | UUIDs válidos no registrados (`30000000-...0099` y `50000000-...0099`) | `GET /api/reportes/senapred/alfa37g` con `delegacionId=30000000-0000-4000-8000-000000000099` y luego `eventoAtpId=50000000-...0099` | HTTP `404 Not Found` indicando la entidad inexistente sin generar auditoría | Re-Test OK: `delegacionId=30000000-0000-4000-8000-000000000099` retornó HTTP `404 Not Found` (`"La delegación municipal '30000000-0000-4000-8000-000000000099' no existe en el sistema."`) | APROBADO | 14/12/2026 11:06 | 14/12/2026 14:06 | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-13` | Estructura visual del PDF 1.4 A4: portada con fecha destacada, Secciones I-VI, envoltura de texto sin truncamientos y pie de página | Funcional / Layout PDF | Generador PDF / Visual | Alta | PDF descargado (`36485` bytes en Re-Test) | `pdfinfo`, `pdftotext -layout` y renderizado `pdftoppm -png -r 150` de las 3 páginas | PDF 1.4 válido (`595 x 842 pts`), cero solapamientos, texto completo sin `...` y Sección VI con datos del emisor | Re-Test OK: `pdfinfo` confirmó `Pages: 3`, `Page size: 595 x 842 pts (A4)`, `File size: 36485 bytes`, `PDF version: 1.4` con diseño A4 verificado | APROBADO | 14/12/2026 11:07 | 14/12/2026 14:06 | fix(reporteria): redisenar layout PDF/CSV Alfa 37G sin solapamientos, destacar fecha de emision y reemplazar seccion VI por datos del emisor (H46) |
| `CP-H46-API-14` | Ejecución de migración `100_supervisor_permiso_senapred_y_auditoria.ts` y verificación física de tabla `auditoria_exportacion_reporte` y permiso `SUPERVISOR`/`ADMIN` | Base de Datos / DDL | Migración / PostgreSQL | Crítica | Base de datos PostgreSQL 16 operativa en puerto `5001` tras integración de `develop` | `npm run db:migrate`, consulta `rol_permiso` y `100_supervisor_permiso_senapred_y_auditoria.test.ts` | Migración aplicada sin errores tras `099_`, tabla con FKs/CHECK/índices y `reportes:senapred:exportar` asignado a `SUPERVISOR` y `ADMIN` | Re-Test OK: `100_supervisor_permiso_senapred_y_auditoria` ejecutada con salida `0`, permiso asignado a `ADMIN` y `SUPERVISOR` en `rol_permiso` y test `100` (`3/3`) aprobado (`17ms`) | APROBADO | 14/12/2026 11:06 | 14/12/2026 14:06 | fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI) |
| `CP-H46-API-15` | Acceso del perfil `SUPERVISOR` a catálogos de apoyo (`GET /api/catalogos` y `GET /api/eventos-atp`) para poblar filtros del formulario | Integración / RBAC | E2E / API REST | Media | Usuario `supervisor@valdivia.cl` autenticado y H62 integrado | `GET /api/catalogos` y `GET /api/eventos-atp` con Bearer `SUPERVISOR` | HTTP `200 OK` en ambos endpoints devolviendo delegaciones y Eventos ATP | Re-Test OK: `SUPERVISOR GET /api/eventos-atp` retornó HTTP `200 OK` conservando `eventos_atp:leer` (H62) tras la fusión con `origin/develop` | APROBADO | 14/12/2026 11:06 | 14/12/2026 14:06 | chore(git): integrar origin/develop en feature/h46 |
| `CP-H46-API-16` | Ejecución completa de suites Vitest (global, filtrada H46 y dirigida), chequeo estático TypeScript (`tsc --noEmit`) y ESLint (`npm run lint`) | Automatización / Calidad Estática | Unit / Build / Lint | Alta | Entorno Node/Vitest en rama `feature/h46-exportar-reporte-senapred` actualizada | `npm test`, `npm test -- -t "alfa37g\|Alfa 37G\|Migración 100"`, suite dirigida (7 archivos), `npx next typegen && npx tsc --noEmit && npm run lint` | `100%` de pruebas aprobadas, `0` errores TypeScript y `0` errores ESLint | Re-Test OK: `200/200` archivos (`1785/1785` tests) en `27.61s`; filtro H46 `6/6` (`30/30` tests, `194` omitidos) en `39.27s`; dirigida `7/7` (`31/31` tests) en `4.14s`; `tsc` `0` errores; `eslint` `0` errores | APROBADO | 14/12/2026 11:09 | 14/12/2026 14:06 | fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI) |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H46-API-01	Sincronización de rama con origin/develop, fusión sin conflictos (H62 en evento-atp.service.ts) y secuencia lineal de migraciones (100_supervisor_permiso_senapred_y_auditoria.ts)	Integración / GitFlow	Git / Migraciones / RBAC	Crítica	Rama feature/h46-exportar-reporte-senapred comparada contra origin/develop	git rev-list --left-right --count origin/develop...HEAD, git merge-tree --write-tree origin/develop HEAD, npm run db:migrate y GET /api/eventos-atp con SUPERVISOR	Rama al día con origin/develop, 0 conflictos de fusión, paridad RBAC H62 y migración posterior a 099_	Re-Test OK: 0 commits atrás (29 adelante), 0 conflictos en merge-tree (árbol b8dc636602060f18676d5c3160decf09af8fc5d4), evento-atp.service.ts conserva eventos_atp:leer (HTTP 200 SUPERVISOR) y migración 100_ aplicada en BD (ADMIN y SUPERVISOR con permiso)	CORREGIDO	14/12/2026 11:04	14/12/2026 14:06	chore(git): integrar origin/develop en feature/h46; fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)
BUG-H46-API-02	Consolidación de materiales_consumidos (recursoId camelCase) en REPORTE_CUADRILLA, cuadrilla_recurso agotados (activo=false) y recuperacion_recurso.cantidad_consumida	Integridad / Regla de Negocio	Repositorio / Utils / E2E	Crítica	Misión ATENCION_CUADRILLA con consumo total (10 Sacos QA H46, recursoId, activo=false) y recuperacion_recurso con cantidad_consumida = 4 (10 Kits QA H46)	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-06-15&fechaHasta=2026-06-15&eventoAtpId=96460000-...0001&formato=csv con Bearer SUPERVISOR	Sección V muestra Sacos QA H46 con Consumido: 10 y Kits QA H46 con Movilizado: 10, Consumido: 4	Re-Test OK: CSV emite Sacos QA H46;Delegación Municipal Norte;10;10;Disponible y Kits QA H46;Delegación Municipal Norte;10;4;Disponible	CORREGIDO	14/12/2026 11:08	14/12/2026 14:06	fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)
BUG-H46-API-03	Extracción de familiasAfectadas sin familias[] (familiasFallback), respaldo en evaluacionPrioridadPrevia y precedencia cronológica entre misiones (creado_en)	Integridad / Regla de Negocio	Utils / E2E BD	Alta	Incidente con EVALUACION_PRIORIDAD (v1) -> VERIFICACION_CIERRE (v2) -> REPORTE_CUADRILLA (v1, posterior) (2026-06-15), cierre con evaluacionPrioridadPrevia (2026-06-17) y BD semilla	GET /api/reportes/senapred/alfa37g para 2026-06-15, 2026-06-17 y 2026-01-01..2026-12-31 (formato=csv)	Prevalece reporte cronológicamente más reciente, hereda evaluacionPrioridadPrevia y evita familias=0 ante personas>0	Re-Test OK: 2026-06-15 (9 pers., 2 fam., 3 niños, 2 adultos mayores, 1 Daño Mayor, 1 Destruida); 2026-06-17 (6 pers., 2 fam.); BD semilla (37 pers., 9 fam., 11 viv. evaluadas)	CORREGIDO	14/12/2026 11:08	14/12/2026 14:06	fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)
BUG-H46-API-04	Exclusión de misiones CANCELADA/RECHAZADA/PLANIFICADA, operativos CANCELADA y bajas lógicas (eliminado_en) en Secciones II y V	Regla de Negocio ICS	Repositorio / Utils / E2E	Alta	Fecha 2026-06-16 con PREV-QA-H46-C (CANCELADA), REC-QA-H46-C (CANCELADA), MIS-QA-H46-RECH (RECHAZADA), MIS-QA-H46-CANC (CANCELADA) y BD semilla (PREV-2026-9004)	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-06-16&fechaHasta=2026-06-16&formato=csv y 2026-01-01..2026-12-31 con Bearer SUPERVISOR	0 operativos activos, 0 cuadrillas/patrullas movilizadas y 0 recursos movilizados en 2026-06-16	Re-Test OK: 2026-06-16 retorna 0 en operativos, misiones, cuadrillas y patrullas movilizadas y tablas vacías; BD semilla ajusta Operativos de Prevencion: 5 y Motobomba Caudal 4": 17	CORREGIDO	14/12/2026 11:08	14/12/2026 14:06	fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)
BUG-H46-API-05	Contrato OpenAPI de FormatoSenapred sin null en enum, eliminación de fila fecha duplicada en CSV Sección I y actualización de sección 3 en docs/api/reporteria-y-analitica.md	Contrato / Docs / Salida	OpenAPI / CSV / Docs	Baja	Servidor exponiendo GET /openapi.json (0.14.0) y archivo CSV descargado en vivo	GET /openapi.json, GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&formato=csv e inspección de docs/api/reporteria-y-analitica.md	FormatoSenapred con enum: ["pdf", "csv"], una sola fila de emisión en Sección I CSV y 403 completo en docs	Re-Test OK: FormatoSenapred expone enum: ["pdf","csv"]; CSV emite solo Fecha y Hora de Emision (Chile); docs/api/reporteria-y-analitica.md:40 incluye reportes:senapred:exportar	CORREGIDO	14/12/2026 11:06	14/12/2026 14:06	fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)
CP-H46-API-01	Exportación exitosa en formato PDF por defecto para rol SUPERVISOR con cabeceras de descarga y folio de auditoría (200 OK)	Funcional / Positiva	E2E / Endpoint	Crítica	Usuario supervisor@valdivia.cl con permiso reportes:senapred:exportar vigente en BD	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31 con Authorization: Bearer <TOKEN_SUPERVISOR>	HTTP 200 OK, Content-Type: application/pdf, Content-Disposition: attachment; filename="informe-alfa-37g-comuna-valdivia-2026-01-01_a_2026-12-31.pdf", X-Reporte-Auditoria-Id UUID y binario %PDF-1.4	Re-Test OK: HTTP 200 OK (36485 bytes, %PDF-1.4, 3 págs A4), Content-Disposition exacto y X-Reporte-Auditoria-Id: 7c746e3f-e87e-4bb4-85f7-840a42a69f1d	APROBADO	14/12/2026 11:06	14/12/2026 14:06	fix(reporteria): redisenar layout PDF/CSV Alfa 37G sin solapamientos, destacar fecha de emision y reemplazar seccion VI por datos del emisor (H46)
CP-H46-API-02	Exportación exitosa en formato CSV UTF-8 con BOM, delimitador ; y mitigación contra CSV Formula Injection (200 OK)	Funcional / Seguridad	E2E / Generador CSV	Crítica	Usuario SUPERVISOR autenticado y suite senapred-alfa37g.generators.test.ts	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&formato=csv y pruebas de escaparCeldaCsv	HTTP 200 OK, Content-Type: text/csv; charset=utf-8, BOM \uFEFF, secciones I a VI completas y fórmulas prefijadas con '	Re-Test OK: HTTP 200 OK CSV (X-Reporte-Auditoria-Id: 4f15ff91-c83a-43db-9c75-f2a335346238, Personas Afectadas;37, Familias Afectadas;9, Total Viviendas Evaluadas;11) y 4/4 tests de generators.test.ts aprobados (63ms)	APROBADO	14/12/2026 11:06	14/12/2026 14:06	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-03	Autorización para rol ADMIN (200 OK) y tolerancia a parámetros opcionales vacíos o formato=CSV en mayúsculas	Funcional / RBAC	E2E / Schema	Alta	Usuario admin@valdivia.cl (ADMIN) y usuario supervisor@valdivia.cl	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&delegacionId=30000000-...0001&formato=csv (ADMIN) y ?delegacionId=&eventoAtpId=&formato=CSV (SUPERVISOR)	HTTP 200 OK en ambos casos normalizando formato a csv y tratando vacíos como consolidado comunal	Re-Test OK (ADMIN): HTTP 200 OK (Solicitante;Administrador General (Administrador), folio 8adabc46-879c-408b-884d-ec18ef5017b4); inicial formato=CSV y vacíos 200 OK	APROBADO	14/12/2026 11:06	14/12/2026 14:06	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-04	Filtrado por delegacionId y por eventoAtpId (con datos y sin registros vinculados), incluyendo nombre de archivo sanitizado	Funcional / Filtros	E2E / API REST	Alta	Delegación Norte (30000000-...0001), Evento ATP ATP-2026-MAYO (52d1ce84-...) y Evento ATP QA (96460000-...0001)	GET /api/reportes/senapred/alfa37g con delegacionId (DEL_NORTE) y con eventoAtpId (ATP-2026-MAYO y ATP-QA-H46)	HTTP 200 OK aislando métricas de la delegación/ATP y generando filename sanitizado	Re-Test OK: DEL_NORTE (ADMIN) y ATP-QA-H46 (2026-06-15) aislaron métricas correctamente; inicial ATP-2026-MAYO 200 OK PDF (16398 bytes)	APROBADO	14/12/2026 11:09	14/12/2026 14:06	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-05	Registro persistente de auditoría en auditoria_exportacion_reporte (usuario, fecha/hora, filtros, métricas y archivo — CA-5)	Auditoría / BD	Repositorio / PostgreSQL	Crítica	Exportaciones ejecutadas vía HTTP GET /api/reportes/senapred/alfa37g por SUPERVISOR y ADMIN	Verificación de X-Reporte-Auditoria-Id y fila emitida Folio Auditoria tras migración 100	Fila persistida con usuario_id, formato, fecha_desde, fecha_hasta, delegacion_id, evento_atp_id, filtros_aplicados, resumen_metricas, nombre_archivo y creado_en	Re-Test OK: Folios generados y validados (7c746e3f-e87e-4bb4-85f7-840a42a69f1d PDF SUPERVISOR, 4f15ff91-c83a-43db-9c75-f2a335346238 CSV SUPERVISOR, 8adabc46-879c-408b-884d-ec18ef5017b4 CSV ADMIN)	APROBADO	14/12/2026 11:09	14/12/2026 14:06	fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)
CP-H46-API-06	Regla anti-doble conteo entre evento_asistencia_social y reporte_terreno e inclusión de casos sociales sin incidente_id	Regla de Negocio / Integridad	Utils / E2E	Crítica	Incidente inc-1 con reporte preliminar (99 pers.) y ficha social (6 pers.), más caso social soc-2 sin incidente_id (2 pers.) y INC-QA-H25-02 en BD	Ejecución de senapred-alfa37g.utils.test.ts (8/8 tests)	evento_asistencia_social prevalece sobre reporte_terreno para el mismo incidente_id y suma casos excepcionales sin doble conteo	Re-Test OK: senapred-alfa37g.utils.test.ts aprobó 8/8 tests en 61ms manteniendo la regla anti-doble conteo y los nuevos casos de precedencia y consumos	APROBADO	14/12/2026 11:06	14/12/2026 14:06	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-07	Precisión de zona horaria America/Santiago en rango diario (2026-12-14) y frontera exacta de 366 días (200 OK)	Funcional / Límite	Repositorio / E2E	Alta	3 incidentes registrados el 2026-12-14 (04:50 UTC = 01:50 Chile) y rango 2026-01-01..2027-01-02 (366 días)	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-12-14&fechaHasta=2026-12-14&formato=csv y ?fechaDesde=2026-01-01&fechaHasta=2027-01-02&formato=csv	HTTP 200 OK capturando exactamente los 3 incidentes del día en hora chilena y aceptando rango de 366 días	2026-12-14: HTTP 200 OK con Total Incidentes;3 (2 Resuelto, 1 En Atención); 366 días: HTTP 200 OK	APROBADO	14/12/2026 11:08	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-08	Rechazo de peticiones sin autenticación, con token JWT inválido o con usuario desactivado (activo = false) (401 Unauthorized)	Seguridad / Auth	E2E / AuthGuard	Crítica	Petición anónima, token adulterado y usuario SUPERVISOR temporalmente en activo = false	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-12-31 sin header, con Bearer invalid.token.here y con JWT de usuario inactivo	HTTP 401 Unauthorized bloqueando los 3 escenarios	Re-Test OK: Petición sin token retornó HTTP 401 Unauthorized ("Se requiere cabecera de autenticación Authorization: Bearer <token>."), más route.test.ts 7/7 (56ms)	APROBADO	14/12/2026 11:09	14/12/2026 14:06	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-09	Control de acceso RBAC exigiendo permiso reportes:senapred:exportar (403 Forbidden para CALL_CENTER y ENCARGADO — CA-6)	Seguridad / RBAC	E2E / AuthService	Crítica	Usuarios callcenter@valdivia.cl (CALL_CENTER) y encargado@valdivia.cl (ENCARGADO) sin reportes:senapred:exportar	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-12-31 con Bearer de CALL_CENTER y ENCARGADO	HTTP 403 Forbidden indicando permiso requerido reportes:senapred:exportar	Re-Test OK: callcenter@valdivia.cl retornó HTTP 403 Forbidden: {"message":"No cuenta con el permiso requerido: reportes:senapred:exportar"}	APROBADO	14/12/2026 11:06	14/12/2026 14:06	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-10	Validación de rango temporal obligatorio, fechas inexistentes (2026-02-30), fechaDesde > fechaHasta y rango superior a 366 días (400 Bad Request)	Validación / Schema	E2E / Zod	Alta	JWT SUPERVISOR válido	Peticiones sin fechas, 2026-02-30..2026-03-01, 2026-11-01..2026-10-01 y 2026-01-01..2027-01-03 (367 días)	HTTP 400 Bad Request detallando errores en arreglo errors	Re-Test OK: 2026-01-01..2027-01-03 (367 días) retornó HTTP 400 Bad Request ("El rango entre fechaDesde y fechaHasta no puede superar los 366 días."); todos los casos en route.test.ts 7/7	APROBADO	14/12/2026 11:08	14/12/2026 14:06	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-11	Validación de UUID en delegacionId/eventoAtpId y enumeración de formato (xlsx rechazado) (400 Bad Request)	Validación / Contrato	E2E / Zod	Media	JWT SUPERVISOR válido	?delegacionId=no-uuid&eventoAtpId=tampoco y ?formato=xlsx	HTTP 400 Bad Request detallando errores para delegacionId, eventoAtpId y formato	Ambas peticiones retornaron HTTP 400 Bad Request con los errores estructurados en errors	APROBADO	14/12/2026 11:09	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-12	Manejo controlado de inexistencia de delegacionId o eventoAtpId en base de datos (404 Not Found)	Funcional / Negativa	E2E / Servicio	Alta	UUIDs válidos no registrados (30000000-...0099 y 50000000-...0099)	GET /api/reportes/senapred/alfa37g con delegacionId=30000000-0000-4000-8000-000000000099 y luego eventoAtpId=50000000-...0099	HTTP 404 Not Found indicando la entidad inexistente sin generar auditoría	Re-Test OK: delegacionId=30000000-0000-4000-8000-000000000099 retornó HTTP 404 Not Found ("La delegación municipal '30000000-0000-4000-8000-000000000099' no existe en el sistema.")	APROBADO	14/12/2026 11:06	14/12/2026 14:06	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-13	Estructura visual del PDF 1.4 A4: portada con fecha destacada, Secciones I-VI, envoltura de texto sin truncamientos y pie de página	Funcional / Layout PDF	Generador PDF / Visual	Alta	PDF descargado (36485 bytes en Re-Test)	pdfinfo, pdftotext -layout y renderizado pdftoppm -png -r 150 de las 3 páginas	PDF 1.4 válido (595 x 842 pts), cero solapamientos, texto completo sin ... y Sección VI con datos del emisor	Re-Test OK: pdfinfo confirmó Pages: 3, Page size: 595 x 842 pts (A4), File size: 36485 bytes, PDF version: 1.4 con diseño A4 verificado	APROBADO	14/12/2026 11:07	14/12/2026 14:06	fix(reporteria): redisenar layout PDF/CSV Alfa 37G sin solapamientos, destacar fecha de emision y reemplazar seccion VI por datos del emisor (H46)
CP-H46-API-14	Ejecución de migración 100_supervisor_permiso_senapred_y_auditoria.ts y verificación física de tabla auditoria_exportacion_reporte y permiso SUPERVISOR/ADMIN	Base de Datos / DDL	Migración / PostgreSQL	Crítica	Base de datos PostgreSQL 16 operativa en puerto 5001 tras integración de develop	npm run db:migrate, consulta rol_permiso y 100_supervisor_permiso_senapred_y_auditoria.test.ts	Migración aplicada sin errores tras 099_, tabla con FKs/CHECK/índices y reportes:senapred:exportar asignado a SUPERVISOR y ADMIN	Re-Test OK: 100_supervisor_permiso_senapred_y_auditoria ejecutada con salida 0, permiso asignado a ADMIN y SUPERVISOR en rol_permiso y test 100 (3/3) aprobado (17ms)	APROBADO	14/12/2026 11:06	14/12/2026 14:06	fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)
CP-H46-API-15	Acceso del perfil SUPERVISOR a catálogos de apoyo (GET /api/catalogos y GET /api/eventos-atp) para poblar filtros del formulario	Integración / RBAC	E2E / API REST	Media	Usuario supervisor@valdivia.cl autenticado y H62 integrado	GET /api/catalogos y GET /api/eventos-atp con Bearer SUPERVISOR	HTTP 200 OK en ambos endpoints devolviendo delegaciones y Eventos ATP	Re-Test OK: SUPERVISOR GET /api/eventos-atp retornó HTTP 200 OK conservando eventos_atp:leer (H62) tras la fusión con origin/develop	APROBADO	14/12/2026 11:06	14/12/2026 14:06	chore(git): integrar origin/develop en feature/h46
CP-H46-API-16	Ejecución completa de suites Vitest (global, filtrada H46 y dirigida), chequeo estático TypeScript (tsc --noEmit) y ESLint (npm run lint)	Automatización / Calidad Estática	Unit / Build / Lint	Alta	Entorno Node/Vitest en rama feature/h46-exportar-reporte-senapred actualizada	npm test, npm test -- -t "alfa37g|Alfa 37G|Migración 100", suite dirigida (7 archivos), npx next typegen && npx tsc --noEmit && npm run lint	100% de pruebas aprobadas, 0 errores TypeScript y 0 errores ESLint	Re-Test OK: 200/200 archivos (1785/1785 tests) en 27.61s; filtro H46 6/6 (30/30 tests, 194 omitidos) en 39.27s; dirigida 7/7 (31/31 tests) en 4.14s; tsc 0 errores; eslint 0 errores	APROBADO	14/12/2026 11:09	14/12/2026 14:06	fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables (Re-Test Final)

### 5.1. Verificación de Integración GitFlow, Migraciones, Vitest y Calidad Estática (`BUG-H46-API-01`, `CP-H46-API-14`, `CP-H46-API-16`)

```bash
git rev-list --left-right --count origin/develop...HEAD
git merge-tree --write-tree origin/develop HEAD
npm run db:migrate
npx vitest run \
  src/app/api/reportes/senapred/alfa37g/__tests__/route.test.ts \
  src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.generators.test.ts \
  src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.repository.test.ts \
  src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.service.test.ts \
  src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.utils.test.ts \
  src/lib/db/migrations/__tests__/100_supervisor_permiso_senapred_y_auditoria.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
npm test -- -t "alfa37g|Alfa 37G|Migración 100"
npm test
npx next typegen && npx tsc --noEmit && npm run lint
```

**Evidencias reales obtenidas en Re-Test:**
```text
# Sincronización GitFlow (origin/develop...HEAD):
0       29
# (0 commits detrás de origin/develop; 29 commits integrados/adelante)

# git merge-tree --write-tree origin/develop HEAD:
b8dc636602060f18676d5c3160decf09af8fc5d4
# (Fusión completamente limpia, 0 conflictos)

# Migraciones Kysely (npm run db:migrate):
[OK] Migraciones aplicadas: 093_..., 094_..., 095_... y 100_supervisor_permiso_senapred_y_auditoria -> exit code 0

# Pruebas dirigidas (7 archivos):
 ✓ src/lib/db/migrations/__tests__/100_supervisor_permiso_senapred_y_auditoria.test.ts (3 tests) 17ms
 ✓ src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.generators.test.ts (4 tests) 63ms
 ✓ src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.utils.test.ts (8 tests) 61ms
 ✓ src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.repository.test.ts (4 tests) 96ms
 ✓ src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.service.test.ts (4 tests) 112ms
 ✓ src/app/api/reportes/senapred/alfa37g/__tests__/route.test.ts (7 tests) 56ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 727ms
 Test Files  7 passed (7) | Tests  31 passed (31) | Duration  4.14s

# Filtro Vitest (`npm test -- -t "alfa37g|Alfa 37G|Migración 100"`):
 Test Files  6 passed | 194 skipped (200)
      Tests  30 passed | 1755 skipped (1785) | Duration  39.27s

# Suite Global (`npm test`):
 Test Files  200 passed (200) | Tests  1785 passed (1785) | Duration  27.61s

# TypeScript & ESLint:
npx next typegen && npx tsc --noEmit && npm run lint -> exit code 0 (0 errores TS, 0 errores ESLint)
```

---

### 5.2. Autenticación, Control de Acceso RBAC (401/403), Paridad H62 y Validaciones de Entrada (400/404) (`CP-H46-API-08` a `12`, `CP-H46-API-15`)

```bash
TOKEN_SUP=$(curl -sS -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")

TOKEN_CC=$(curl -sS -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")

# 401 sin autenticación
curl -sS -w "\nHTTP:%{http_code}\n" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31"

# 403 RBAC para Call Center (sin reportes:senapred:exportar)
curl -sS -w "\nHTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_CC" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31"

# 400 rango > 366 días (367 días)
curl -sS -w "\nHTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_SUP" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2027-01-03"

# 404 Delegación inexistente
curl -sS -w "\nHTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_SUP" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&delegacionId=30000000-0000-4000-8000-000000000099"

# 200 OK SUPERVISOR en GET /api/eventos-atp (paridad RBAC H62)
curl -sS -o /dev/null -w "HTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_SUP" "http://localhost:3001/api/eventos-atp"
```

**Respuestas reales obtenidas en Re-Test:**
```text
# 401 sin token:
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
HTTP:401

# 403 Call Center:
{"message":"No cuenta con el permiso requerido: reportes:senapred:exportar"}
HTTP:403

# 400 > 366 días (2026-01-01 a 2027-01-03):
{"message":"Parámetros de exportación inválidos.","errors":[{"campo":"fechaHasta","mensaje":"El rango entre fechaDesde y fechaHasta no puede superar los 366 días."}]}
HTTP:400

# 404 delegación inexistente:
{"message":"La delegación municipal '30000000-0000-4000-8000-000000000099' no existe en el sistema."}
HTTP:404

# 200 GET /api/eventos-atp (SUPERVISOR — paridad H62):
HTTP:200
```

---

### 5.3. Descarga Exitosa PDF/CSV, Cabeceras HTTP, Auditoría y OpenAPI en Re-Test (`CP-H46-API-01` a `05`, `CP-H46-API-13`, `BUG-H46-API-05`)

```bash
# Descarga PDF por defecto (SUPERVISOR) e inspección
curl -sS -D /tmp/h46_retest_pdf_headers.txt -H "Authorization: Bearer $TOKEN_SUP" \
  "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31" \
  -o /tmp/h46_retest_reporte.pdf
pdfinfo /tmp/h46_retest_reporte.pdf

# Descarga CSV (SUPERVISOR) y CSV filtrado por delegación (ADMIN)
curl -sS -D /tmp/h46_retest_csv_headers.txt -H "Authorization: Bearer $TOKEN_SUP" \
  "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&formato=csv" \
  -o /tmp/h46_retest_reporte.csv

TOKEN_ADMIN=$(curl -sS -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"admin@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")

curl -sS -H "Authorization: Bearer $TOKEN_ADMIN" \
  "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&delegacionId=30000000-0000-4000-8000-000000000001&formato=csv"

# Inspección del esquema FormatoSenapred en OpenAPI vivo
curl -sS http://localhost:3001/openapi.json | jq '.components.schemas.FormatoSenapred'
```

**Evidencias reales obtenidas en Re-Test:**
```http
# Cabeceras HTTP PDF (SUPERVISOR):
content-type: application/pdf
content-length: 36485
content-disposition: attachment; filename="informe-alfa-37g-comuna-valdivia-2026-01-01_a_2026-12-31.pdf"
x-reporte-auditoria-id: 7c746e3f-e87e-4bb4-85f7-840a42a69f1d

# pdfinfo /tmp/h46_retest_reporte.pdf:
Pages:          3
Page size:      595 x 842 pts (A4)
File size:      36485 bytes
PDF version:    1.4
```

```csv
# Extracto CSV emitido sobre base semilla (SUPERVISOR — folio 4f15ff91-c83a-43db-9c75-f2a335346238):
Operativos de Prevencion;5
Personas Afectadas;37
Familias Afectadas;9
Total Viviendas Evaluadas;11
Motobomba Caudal 4""";Sin delegación;17;0;Disponible

# Extracto CSV ADMIN (Delegación Municipal Norte):
Folio Auditoria;8adabc46-879c-408b-884d-ec18ef5017b4
Solicitante;Administrador General (Administrador)
```

```json
// GET http://localhost:3001/openapi.json (version: 0.14.0) -> components.schemas.FormatoSenapred
{
  "type": "string",
  "enum": ["pdf", "csv"],
  "description": "Formato de archivo descargable del Informe Alfa 37G (por defecto 'pdf')",
  "example": "pdf"
}
```

---

### 5.4. Validación en Vivo de Correcciones `BUG-H46-API-02`, `BUG-H46-API-03` y `BUG-H46-API-04` (Escenarios E2E Aislados)

**Evidencia real obtenida en Re-Test — Escenario `2026-06-15` (`BUG-H46-API-02` y `BUG-H46-API-03`):**
* Precondición controlada (limpiada tras la prueba): `REPORTE_CUADRILLA (v1)` posterior a `VERIFICACION_CIERRE (v2)`, con consumo total de `10` `Sacos QA H46` (`recursoId` camelCase, `cuadrilla_recurso.activo = false` y `desvinculado_en` en el período) y `REC-QA-H46-1` (`cantidad_asignada = 10`, `cantidad_consumida = 4` para `Kits QA H46`).
```csv
Personas Afectadas;9
Familias Afectadas;2
Ninos y Ninas (<14);3
Adultos Mayores (>=65);2
Dano Mayor (No Habitable);1
Destruida / Inhabitable;1
Total Viviendas con Dano;2
Total Viviendas Evaluadas;2
Sacos QA H46;Delegación Municipal Norte;10;10;Disponible
Kits QA H46;Delegación Municipal Norte;10;4;Disponible
```

**Evidencia real obtenida en Re-Test — Escenario `2026-06-17` (`BUG-H46-API-03` herencia `evaluacionPrioridadPrevia`):**
* Precondición controlada: `EVALUACION_PRIORIDAD (v1)` -> `VERIFICACION_CIERRE (v2)` sin arreglo `familias[]` en raíz, manteniendo los datos bajo `detalles_evaluacion.evaluacionPrioridadPrevia`.
```csv
Personas Afectadas;6
Familias Afectadas;2
Ninos y Ninas (<14);2
Adultos Mayores (>=65);1
Dano Mayor (No Habitable);1
Destruida / Inhabitable;1
```

**Evidencia real obtenida en Re-Test — Escenario `2026-06-16` (`BUG-H46-API-04` filtros de despliegue):**
* Precondición controlada: únicamente `PREV-QA-H46-C` (`CANCELADA`), `REC-QA-H46-C` (`CANCELADA`), `MIS-QA-H46-RECH` (`RECHAZADA`) y `MIS-QA-H46-CANC` (`CANCELADA`).
```csv
Operativos de Prevencion;0
Operativos de Recuperacion;0
Total Misiones Desplegadas;0
Cuadrillas Movilizadas;0
Patrullas Verificadoras Movilizadas;0
```
*(Tablas de Cuadrillas Movilizadas y Recursos Logísticos vacías, sin filas fantasma de operativos cancelados ni misiones rechazadas/canceladas).*

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio de Aceptación (HU-46) | Alcance Backend API (`sgrai-api`) | Casos de Prueba Asociados | Defectos Asociados (Re-Test) | Estado Final |
|---|---|---|---|:---:|
| **CA-1:** Formulario de 'Informe Alfa (SENAPRED)' en `/gestion/reportes` | Fuera de alcance directo de `sgrai-api` (implementación frontend en `sgrai-web`, enlazada desde `docs/api/reporteria-y-analitica.md`) | `CP-H46-API-15` (catálogos soporte) | Ninguno | ⚪ **N/A (Frontend)** |
| **CA-2:** Selector obligatorio de Período (`fechaDesde` / `fechaHasta`) y opcionales de Delegación municipal y Evento ATP | Validación Zod `ExportarSenapredAlfa37gQuerySchema` (H51), `404` ante UUID inexistente, filtrado de consultas y acceso de `SUPERVISOR` a `/api/catalogos` y `/api/eventos-atp` | `CP-H46-API-03`, `CP-H46-API-04`, `CP-H46-API-07`, `CP-H46-API-10`, `CP-H46-API-11`, `CP-H46-API-12`, `CP-H46-API-15` | `BUG-H46-API-01` (🟢 Corregido) | 🟢 **CUMPLIDO** |
| **CA-3:** Invocación a `GET /api/reportes/senapred/alfa37g` y descarga de archivo formateado PDF o CSV estándar Alfa 37G | Route Handler `GET /api/reportes/senapred/alfa37g`, generadores PDF 1.4 A4 y CSV UTF-8 con BOM, cabeceras `Content-Disposition` y especificación OpenAPI | `CP-H46-API-01`, `CP-H46-API-02`, `CP-H46-API-13` | `BUG-H46-API-05` (🟢 Corregido) | 🟢 **CUMPLIDO** |
| **CA-4:** Consolidación de Resumen comunal de eventos, Catastro de personas y familias, Detalle de viviendas con daño mayor/menor y Despliegue de recursos y cuadrillas | Consultas agregadas Kysely (`senapred-alfa37g.repository.ts`) y consolidación anti-doble conteo (`senapred-alfa37g.utils.ts`) | `CP-H46-API-06`, `CP-H46-API-16`, `BUG-H46-API-02`, `BUG-H46-API-03`, `BUG-H46-API-04` | `BUG-H46-API-02` (🟢 Corregido), `BUG-H46-API-03` (🟢 Corregido), `BUG-H46-API-04` (🟢 Corregido) | 🟢 **CUMPLIDO** |
| **CA-5:** Registro de auditoría de cada exportación generada (usuario solicitante, fecha y hora, y filtros aplicados) | Tabla `auditoria_exportacion_reporte` (migración `100`), persistencia de `usuario_id`, `creado_en`, `filtros_aplicados`, `resumen_metricas` y cabecera `X-Reporte-Auditoria-Id` | `CP-H46-API-05`, `CP-H46-API-14` | Ninguno | 🟢 **CUMPLIDO** |
| **CA-6:** Permiso RBAC `reportes:senapred:exportar` exigido por el endpoint y asignado al rol `SUPERVISOR` | Migración `100_supervisor_permiso_senapred_y_auditoria.ts`, constante `PERMISO_REPORTES_SENAPRED_EXPORTAR`, `extraerUsuarioId` JWT y `verificarPermiso` | `CP-H46-API-08`, `CP-H46-API-09`, `CP-H46-API-14` | `BUG-H46-API-01` (🟢 Corregido) | 🟢 **CUMPLIDO** |

# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): HU-46 — Exportar Informe Alfa 37G para SENAPRED (Backend API)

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
>  
> **Fecha de Auditoría Inicial:** 14/12/2026 11:09  
> **Estado de Certificación:** 🔴 **RECHAZADO EN CODE REVIEW (`Changes Requested`) — 5 DEFECTOS REALES ABIERTOS PENDIENTES DE CORRECCIÓN**

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se ejecutó la auditoría forense de código fuente, verificación de integración GitFlow contra `origin/develop`, aplicación de migraciones Kysely en PostgreSQL 16 (`npm run db:migrate`), generación de tipos y chequeo estático (`npx next typegen && npx tsc --noEmit`, `npm run lint`), suite automatizada Vitest (`npm test`), inspección del contrato OpenAPI vivo (`GET /openapi.json`), revisión visual del PDF A4 generado (`pdftoppm`) y pruebas end-to-end contra el servidor local (`http://localhost:3001`) y PostgreSQL 16 sobre la rama `feature/h46-exportar-reporte-senapred`.

Si bien la arquitectura general del endpoint `GET /api/reportes/senapred/alfa37g`, el control de acceso RBAC (`reportes:senapred:exportar`), la auditoría persistente en `auditoria_exportacion_reporte`, la validación de filtros H51 y el diseño visual del PDF 1.4 y CSV UTF-8 muestran una base sólida, la auditoría detectó **5 defectos reales** (**2 de severidad CRÍTICA**, **2 de severidad ALTA** y **1 de severidad BAJA**) que bloquean la aprobación para merge a `develop`:

1. **Desincronización Crítica con `origin/develop` (`BUG-H46-API-01` — CRÍTICA):** La rama acumula **109 commits de atraso** frente a `origin/develop` (ramificada desde el stack previo `H48 -> H51 -> H45`), produce **10 archivos con conflictos de fusión** al simular `git merge-tree --write-tree origin/develop HEAD` —incluyendo colisión directa con H62 en `src/modules/eventos-atp/evento-atp.service.ts`— y mantiene numeración de migraciones (`093`-`096`) por detrás de las migraciones ya integradas en `origin/develop` (`097`-`099`).
2. **Omisión Total de Materiales Consumidos en Sección V (`BUG-H46-API-02` — CRÍTICA):** `senapred-alfa37g.utils.ts` lee únicamente `mat.recurso_id` en `reporte_terreno.materiales_consumidos`, pero `cerrarMisionCuadrillaRepo` persiste siempre la clave camelCase `recursoId`. Adicionalmente, cuando una cuadrilla consume el 100% de un recurso, `cuadrilla_recurso` queda con `activo = false` y la consulta de `senapred-alfa37g.repository.ts` lo excluye, desapareciendo por completo del informe. Asimismo, `recuperacion_recurso.cantidad_consumida` (HU-75) es ignorada en la consulta de recuperación, reportando `Cantidad Consumida = 0`.
3. **Pérdida de Familias Afectadas y Desglose Habitacional/Demográfico (`BUG-H46-API-03` — ALTA):** Al llamar `extraerAfectacionDesdeDetalles(..., 0)` para `reporte_terreno`, `enteroNoNegativo(0, 1)` devuelve `0` en lugar de `1`, provocando subconteo en producción (`Familias Afectadas: 5` frente a `33` personas y `10` viviendas evaluadas en la base actual). Sumado a ello, cuando `VERIFICACION_CIERRE` hereda datos sin reenviar `familias[]`, el desglose queda anidado en `evaluacionPrioridadPrevia` y se pierde; y la comparación `version_reporte > previo.version_reporte` antes que `creado_en` hace que un cierre de patrulla (`v=2`) desplace a un reporte posterior de cuadrilla (`v=1`).
4. **Conteo de Misiones y Operativos Cancelados/Rechazados como Despliegue Efectivo (`BUG-H46-API-04` — ALTA):** Secciones II y V contabilizan operativos `CANCELADA` y misiones en estado `CANCELADA`, `RECHAZADA` y `PLANIFICADA` dentro de `Total Misiones Desplegadas`, `Cuadrillas Movilizadas`, `Patrullas Verificadoras Movilizadas` y `Recursos Logísticos Movilizados`, además de omitir `eliminado_en IS NULL` en los joins de `evento_prevencion` y `recuperacion` dentro de `qMisiones`.
5. **Detalles de Contrato OpenAPI, Duplicidad de Fila en CSV y Documentación (`BUG-H46-API-05` — BAJA):** `FormatoSenapred` expone `enum: ["pdf", "csv", null]` en `/openapi.json` por el uso de `z.preprocess`, la Sección I del CSV duplica la fila de fecha de emisión (`Fecha y Hora de Emision (Chile)` y `Fecha Emision (Chile)`) y la sección 3 de `docs/api/reporteria-y-analitica.md` omite mencionar `reportes:senapred:exportar` en el literal `403 Forbidden`.

| Métrica de Calidad | Resultado de Auditoría Inicial (14/12/2026) | Observaciones Técnicas |
|---|:---:|---|
| **Total de Casos de Prueba en Matriz** | **21** | 5 Defectos (`BUG-H46-API-01` a `05`) + 16 Casos Funcionales, RBAC, Validación, BD y Contrato (`CP-H46-API-01` a `16`) |
| **Casos Aprobados (`APROBADO`)** | **16** | Flujo PDF/CSV, RBAC `reportes:senapred:exportar`, auditoría, anti-doble conteo FIBE, límites H51 y zona horaria Chile |
| **Defectos Abiertos (`ABIERTO`)** | **5** | 2 Críticos (`01`, `02`), 2 Altos (`03`, `04`) y 1 Bajo (`05`) documentados en Sección 2 |
| **Casos Bloqueados (`BLOQUEADO`)** | **0** | PostgreSQL 16 + PostGIS (`5001`), Redis 7 (`6001`) y servidor Next.js (`3001`) operativos |
| **Tasa de Aprobación Actual (% Pass)** | **76.2%** | Se requiere subsanar los defectos y certificar el 100% en Re-Test antes de integrar a `develop` |
| **Suite Dirigida HU-46 y OpenAPI (Vitest)** | 🟢 **27/27 tests pass** | 7 archivos ejecutados en `1.13s` (`route.test.ts` 7, `generators` 4, `repository` 4, `service` 4, `utils` 4, `096` 3, `openapi` 1) |
| **Suite Filtrada `-t "alfa37g\|Alfa 37G\|Migración 096"`** | 🟢 **26/26 tests pass** | 6 archivos ejecutados (`153` archivos / `1520` tests omitidos por filtro) en `9.10s` |
| **Suite Global del Repositorio (`npm test`)** | 🟢 **1546/1546 tests pass** | 159 archivos ejecutados en `10.24s` sin fallos ni omisiones |
| **Chequeo de Tipos y ESLint (`tsc` / `lint`)** | 🟢 **0 errores** | `npx next typegen && npx tsc --noEmit` y `npm run lint` finalizados con código de salida `0` |
| **Migración `096` en PostgreSQL (`npm run db:migrate`)** | 🟢 **Aplicada** | Permiso `reportes:senapred:exportar`, asignación a `SUPERVISOR` y tabla `auditoria_exportacion_reporte` creados |
| **Integración GitFlow (`origin/develop`)** | 🔴 **10 conflictos / 109 commits atrás** | Fusión fallida en `git merge-tree --write-tree` y numeración `093`-`096` detrás de `097`-`099` |

---

## 2. Registro Técnico de Defectos Detectados

### `BUG-H46-API-01`: Desincronización de 109 Commits con `origin/develop`, 10 Archivos en Conflicto de Fusión (Colisión RBAC con H62) y Desalineación de Migraciones (`093`-`096` vs `097`-`099`)
* **Severidad:** **CRÍTICA** (Integración GitFlow, Integridad de Migraciones Kysely y Contrato RBAC).
* **Estado Actual:** 🔴 **ABIERTO**.
* **Archivos Afectados:**
  * Rama `feature/h46-exportar-reporte-senapred` (base desfasada sobre `feature/h45-dashboard-estadistico-supervisor` -> `H51` -> `H48`)
  * `docs/api/incidentes.md`, `docs/api/seguridad.md`
  * `src/app/api/incidentes/route.ts`, `src/app/api/incidentes/__tests__/route.test.ts`
  * `src/app/openapi.json/__tests__/route.test.ts`, `src/lib/openapi/index.ts`
  * `src/modules/eventos-atp/evento-atp.service.ts`
  * `src/modules/incidentes/incidente-kanban.repository.ts`, `src/modules/incidentes/incidente-kanban.schema.ts`
  * `src/modules/seguridad/permisos.constants.ts`
  * `src/lib/db/migrations/093_permiso_misiones_leer_supervisor_e_indices.ts` a `096_supervisor_permiso_senapred_y_auditoria.ts`
* **Descripción Técnica:**  
  1. `feature/h46-exportar-reporte-senapred` se encuentra **109 commits detrás de `origin/develop`** y arrastra 6 commits de ramas previas no integradas (`H48`, `H51`, `H45`). Al ejecutar `git merge-tree --write-tree origin/develop HEAD`, se producen conflictos de contenido en **10 archivos**.
  2. En `origin/develop` (H62, migración `089_evento_atp_lectura.ts`), `GET /api/eventos-atp` exige estrictamente `PERMISO_LEER_EVENTO_ATP` (`eventos_atp:leer`), el cual ya fue asignado al rol `SUPERVISOR`. Sin embargo, la rama evaluada modifica `PERMISOS_CONSULTA_EVENTO_ATP` en `src/modules/eventos-atp/evento-atp.service.ts:142-152` agregando `PERMISO_REPORTES_SENAPRED_EXPORTAR` sobre la definición previa a H62, colisionando con el modelo RBAC vigente en `develop`.
  3. En `origin/develop` ya existen las migraciones `097_permiso_geolocalizacion_mapa_leer.ts`, `098_delegacion_limite_geometrico.ts` y `099_cuadrilla_ultima_ubicacion.ts`, mientras que esta rama introduce `093_` a `096_supervisor_permiso_senapred_y_auditoria.ts` con numeración previa al tope de `develop`.
* **Pasos para Reproducir:**
  1. Ejecutar `git rev-list --left-right --count origin/develop...HEAD`.
  2. Ejecutar `git merge-tree --write-tree origin/develop HEAD`.
  3. Comparar `ls -1 src/lib/db/migrations/` contra `git ls-tree --name-only origin/develop src/lib/db/migrations/`.
* **Comportamiento Actual:** `109` commits de atraso, `10` archivos en conflicto de fusión (`exit code 1`) y migración `096_` numerada por debajo de `097_`-`099_`.
* **Comportamiento Esperado:** Rama sincronizada con `origin/develop` (o con su cadena base integrada previamente), `0` conflictos en `git merge-tree`, respeto del diseño `eventos_atp:leer` de H62 en `evento-atp.service.ts` y migraciones renumeradas secuencialmente por encima del último correlativo en `develop` (`100+`).
* **Sugerencia Técnica de Corrección:** Integrar `origin/develop` en la rama (coordinando previamente el orden de fusión de `H48`/`H51`/`H45` o consolidando sus migraciones tras `099_`), resolver los 10 conflictos preservando H47, H62, H49, H42, H44 y H23, y mantener `eventos_atp:leer` para `GET /api/eventos-atp` en `evento-atp.service.ts`.

---

### `BUG-H46-API-02`: Omisión Total de Materiales Consumidos por Cuadrillas (`recursoId` vs `recurso_id`), Exclusión de `cuadrilla_recurso` Agotados (`activo = false`) y Omisión de `recuperacion_recurso.cantidad_consumida`
* **Severidad:** **CRÍTICA** (Pérdida de Integridad de Datos en Sección V del Informe Oficial SENAPRED).
* **Estado Actual:** 🔴 **ABIERTO**.
* **Archivos Afectados:**
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.utils.ts` (Líneas 538-557)
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.repository.ts` (Líneas 369-398 y 484-521)
* **Descripción Técnica:**  
  1. En `cerrarMisionCuadrillaRepo` (`src/modules/misiones/mision.repository.ts:4214-4222` y `4359`), los elementos almacenados en `reporte_terreno.materiales_consumidos` utilizan la clave camelCase **`recursoId`** (y `nombre`, `cantidad`), conforme a `MaterialConsumidoDetalleSchema`. Sin embargo, `senapred-alfa37g.utils.ts:541` consulta únicamente `mat.recurso_id` (snake_case):
     ```ts
     const recId = typeof mat.recurso_id === "string" ? mat.recurso_id : "";
     ```
     En consecuencia, todo consumo real registrado al cerrar una misión de cuadrilla se descarta (`recId === ""`) y se reporta con `Cantidad Consumida = 0`.
  2. Cuando una cuadrilla consume el 100% de un insumo asignado (`mision.repository.ts:4194-4203`), `cuadrilla_recurso` marca `activo = false` por la restricción `CHECK (cantidad_asignada > 0)`. Como `senapred-alfa37g.repository.ts:491-496` filtra `cuadrilla_recurso.activo IS NULL OR cuadrilla_recurso.activo = true`, y además falla la lectura de `materiales_consumidos`, el recurso consumido al 100% desaparece por completo de `RECURSOS LOGISTICOS MOVILIZADOS Y CONSUMIDOS`.
  3. En `senapred-alfa37g.repository.ts:369-383`, la consulta a `recuperacion_recurso` únicamente selecciona `cantidad_asignada`, ignorando la columna `cantidad_consumida` (incorporada en la migración `082_recuperacion_cierre_inventario.ts` para el cierre de operativos de recuperación HU-75).
* **Pasos para Reproducir:**
  1. Registrar una misión `ATENCION_CUADRILLA` cerrada con consumo total de `10` unidades de un recurso en `reporte_terreno.materiales_consumidos` (`[{"recursoId": "<ID>", "nombre": "Sacos QA H46", "cantidad": 10}]`) y `cuadrilla_recurso.activo = false`.
  2. Registrar un operativo de recuperación `COMPLETADA` con `recuperacion_recurso.cantidad_asignada = 10` y `cantidad_consumida = 4`.
  3. Invocar `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-06-15&fechaHasta=2026-06-15&formato=csv`.
* **Comportamiento Actual:** En la respuesta CSV/PDF real, `Sacos QA H46` no aparece en absoluto en la tabla de recursos, y `Kits QA H46` (de recuperación) muestra `Cantidad Movilizada: 10; Cantidad Consumida: 0` en lugar de `4`.
* **Comportamiento Esperado:** `Sacos QA H46` debe figurar con `Cantidad Consumida: 10` (y movilizada `>= 10`), y `Kits QA H46` debe consolidar `Cantidad Movilizada: 10` y `Cantidad Consumida: 4`.
* **Sugerencia Técnica de Corrección:**
  - En `senapred-alfa37g.utils.ts:541`, resolver el identificador aceptando ambos formatos: `const recId = typeof mat.recursoId === "string" ? mat.recursoId : typeof mat.recurso_id === "string" ? mat.recurso_id : "";` y usar `mat.nombre` como respaldo si el recurso no figura en `catalogoRecursosMap`.
  - Incluir `recuperacion_recurso.cantidad_consumida` en `qRecRecuperacion` y sumarla en `mapaRecursos[recId].cantidadConsumida`.
  - Evaluar la inclusión de asignaciones históricas de `cuadrilla_recurso` desvinculadas dentro del período o derivadas de `materiales_consumidos` para no ocultar recursos totalmente consumidos.

---

### `BUG-H46-API-03`: Pérdida de Conteo de `familiasAfectadas` (`0` por `enteroNoNegativo(0, 1)`), Pérdida de Desglose en `VERIFICACION_CIERRE` y Precedencia Errónea de `version_reporte` Entre Misiones
* **Severidad:** **ALTA** (Exactitud del Catastro Demográfico y Evaluación Habitacional SENAPRED — CA-4).
* **Estado Actual:** 🔴 **ABIERTO**.
* **Archivos Afectados:**
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.utils.ts` (Líneas 101-177, 360-370 y 461-465)
* **Descripción Técnica:**  
  1. En `senapred-alfa37g.utils.ts:464`, para cada último reporte de terreno se invoca `extraerAfectacionDesdeDetalles(rep.detalles_evaluacion, rep.personas_afectadas, 0)`. Dentro de `extraerAfectacionDesdeDetalles` (`líneas 170-173`):
     ```ts
     const familias = enteroNoNegativo(
       obj.familiasAfectadas ?? obj.familias_afectadas,
       enteroNoNegativo(familiasFallback, personas > 0 ? 1 : 0)
     );
     ```
     Dado que `familiasFallback` vale `0` (`typeof 0 === "number"`), `enteroNoNegativo(0, 1)` retorna siempre `0` y anula la expresión `personas > 0 ? 1 : 0`. Esto se manifiesta directamente sobre los datos semilla actuales de la base de datos: 3 incidentes evaluados (`a2100000-...0002`, `a2100000-...0003` y `a1e10000-...0013`) suman `18` personas y `5` viviendas evaluadas (incluyendo `3` con Daño Mayor), pero aportan **`0` familias** al catastro (`Personas Afectadas: 33`, `Familias Afectadas: 5`).
  2. Cuando una patrulla emite `EVALUACION_PRIORIDAD` (`version_reporte = 1`) con `familias[]` y posteriormente cierra la verificación mediante `POST /api/misiones/[id]/reporte` (`VERIFICACION_CIERRE`, `version_reporte = 2`) sin reenviar `familias[]`, `mision.repository.ts:1669-1695` guarda la evaluación anterior bajo `detalles_evaluacion.evaluacionPrioridadPrevia`. Al elegir `version_reporte = 2` y no inspeccionar `evaluacionPrioridadPrevia`, `extraerAfectacionDesdeDetalles` pierde niños, adultos mayores, discapacidad, electrodependientes y la severidad habitacional (`LEVE`/`MODERADO`/`GRAVE_INHABITABLE`), degradando la vivienda a `Sin Daño`.
  3. En `cerrarMisionCuadrillaRepo` (`mision.repository.ts:4302`), `version_reporte` se calcula por `mision_id`, de modo que `REPORTE_CUADRILLA` recibe `version_reporte = 1`. Sin embargo, `senapred-alfa37g.utils.ts:362-367` prioriza `rep.version_reporte > previo.version_reporte` antes que `rep.creado_en`, haciendo que una verificación previa (`v=2`) sobrescriba un reporte posterior de cuadrilla (`v=1`).
* **Pasos para Reproducir:**
  1. Consultar `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&formato=csv` sobre los datos semilla vigentes o reproducir el ciclo `EVALUACION_PRIORIDAD (v1)` -> `VERIFICACION_CIERRE (v2)` -> `REPORTE_CUADRILLA (v1 posterior)`.
* **Comportamiento Actual:** En la prueba reproducida del `2026-06-15`, teniendo `REPORTE_CUADRILLA` posterior con `9` personas, `2` familias, `3` niños, `2` adultos mayores, `1` Daño Mayor y `1` Destruida, el reporte arrojó `Personas Afectadas: 6`, `Familias Afectadas: 0`, `Niños: 0`, `Adultos Mayores: 0` y `Sin Daño: 1`.
* **Comportamiento Esperado:** Debe tomarse cronológicamente el reporte más reciente del incidente (`creado_en`), inspeccionar `evaluacionPrioridadPrevia` cuando `VERIFICACION_CIERRE` no redefina `familias`, y utilizar `personas > 0 ? 1 : 0` cuando `familiasFallback` sea `0` o ausente sin `familiasAfectadas` explícito.
* **Sugerencia Técnica de Corrección:**
  - En `senapred-alfa37g.utils.ts:362-367`, ordenar/seleccionar por `rep.creado_en.getTime()` descendente (usando `version_reporte` solo como desempate cuando las marcas temporales coincidan).
  - En `extraerAfectacionDesdeDetalles`, si `!familiasRaw` y existe `obj.evaluacionPrioridadPrevia`, delegar recursivamente o extraer `familias` de allí; y corregir el fallback cuando `familiasFallback <= 0` para aplicar `personas > 0 ? 1 : 0`.

---

### `BUG-H46-API-04`: Contabilización de Misiones `CANCELADA`/`RECHAZADA`/`PLANIFICADA` y Operativos `CANCELADA` como Despliegue Efectivo y Recursos Movilizados, más Joins sin Filtro `eliminado_en IS NULL`
* **Severidad:** **ALTA** (Veracidad Operacional del Reporte Oficial SENAPRED — Secciones II y V).
* **Estado Actual:** 🔴 **ABIERTO**.
* **Archivos Afectados:**
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.repository.ts` (Líneas 297-433)
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.utils.ts` (Líneas 509-575)
* **Descripción Técnica:**  
  1. `qPrevencion`, `qRecuperacion`, `qRecPrevencion` y `qRecRecuperacion` en `senapred-alfa37g.repository.ts` no excluyen registros en estado `'CANCELADA'`. En los datos actuales de PostgreSQL, `PREV-2026-9004` (`CANCELADA`) aporta `4` unidades a `Motobomba Caudal 4"` (inflando `17 -> 21`) y suma en `Operativos de Prevención` (`6`), al igual que `REC-2026-7404` (`CANCELADA`) suma en `Operativos de Recuperación` (`8`).
  2. `qMisiones` (`líneas 326-344`) y `consolidarInformeAlfa37g` (`utils.ts:509-535`) incluyen misiones `'CANCELADA'`, `'RECHAZADA'` y `'PLANIFICADA'` dentro de `totalMisiones`, `totalPatrullasMovilizadas`, `totalCuadrillasMovilizadas`, `cuadrilla.misionesAsignadas` y la extracción de `cuadrillaIds` para `cuadrilla_recurso`. Una cuadrilla que rechazó una misión (regla ICS) o cuya misión fue cancelada aparece movilizada con todo su equipamiento.
  3. En `qMisiones`, los `leftJoin` a `evento_prevencion` y `recuperacion` no filtran `eliminado_en IS NULL` cuando la misión proviene de un operativo dado de baja lógica.
* **Pasos para Reproducir:**
  1. En una fecha aislada (`2026-06-16`), crear únicamente `PREV-QA-H46-C` (`CANCELADA`, `10` sacos), `REC-QA-H46-C` (`CANCELADA`), `MIS-QA-H46-RECH` (`RECHAZADA`, cuadrilla con `15` kits) y `MIS-QA-H46-CANC` (`CANCELADA`, patrulla).
  2. Ejecutar `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-06-16&fechaHasta=2026-06-16&formato=csv`.
* **Comportamiento Actual:** Reporta `Operativos de Prevencion: 1`, `Operativos de Recuperacion: 1`, `Total Misiones Desplegadas: 2`, `Cuadrillas Movilizadas: 1`, `Patrullas Verificadoras Movilizadas: 1` y `25` unidades logísticas movilizadas.
* **Comportamiento Esperado:** Los operativos y misiones `CANCELADA` (y misiones `RECHAZADA` o `PLANIFICADA` no desplegadas) no deben contabilizarse como unidades movilizadas ni recursos desplegados a terreno, ni deben considerarse operativos con baja lógica.
* **Sugerencia Técnica de Corrección:** Filtrar `estado <> 'CANCELADA'` en `qPrevencion`, `qRecuperacion`, `qRecPrevencion` y `qRecRecuperacion`; en `qMisiones`, excluir misiones de `evento_prevencion`/`recuperacion` con `eliminado_en IS NOT NULL`; y en `utils.ts`, computar patrullas, cuadrillas y `cuadrillaIds` únicamente sobre misiones efectivamente desplegadas (`estado IN ('DESPACHADA', 'EN_CURSO', 'COMPLETADA')`).

---

### `BUG-H46-API-05`: `FormatoSenapred` con `enum: ["pdf", "csv", null]` en OpenAPI, Fila de Fecha Duplicada en CSV Sección I y Sección 3 Parcial en `docs/api/reporteria-y-analitica.md`
* **Severidad:** **BAJA** (Calidad de Contrato OpenAPI, Consistencia de Salida CSV y Documentación).
* **Estado Actual:** 🔴 **ABIERTO**.
* **Archivos Afectados:**
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.schema.ts` (Líneas 13-28)
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.csv.ts` (Líneas 57 y 76)
  * `docs/api/reporteria-y-analitica.md` (Líneas 36-41)
* **Descripción Técnica:**  
  1. En `senapred-alfa37g.schema.ts:13-28`, `z.preprocess(...)` provoca que `@asteasolutions/zod-to-openapi` genere `"nullable": true, "enum": ["pdf", "csv", null]` en `GET /openapi.json` para `FormatoSenapred`, exponiendo `null` como valor permitido en clientes generados (`openapi-typescript`), pese a que el endpoint solo admite `'pdf'` o `'csv'`.
  2. En `senapred-alfa37g.csv.ts`, la Sección I incluye dos filas redundantes para la misma marca temporal: `Fecha y Hora de Emision (Chile)` (línea 57) y `Fecha Emision (Chile)` (línea 76).
  3. En `docs/api/reporteria-y-analitica.md:40`, la Sección 3 (`Errores Esperables`) indica únicamente `dashboard:estadisticas:leer` para `403 Forbidden`, sin incluir `reportes:senapred:exportar`.
* **Pasos para Reproducir:**
  1. Consultar `GET http://localhost:3001/openapi.json` e inspeccionar `components.schemas.FormatoSenapred`.
  2. Descargar `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&formato=csv` e inspeccionar las líneas 5 a 16.
* **Comportamiento Actual:** `FormatoSenapred` incluye `null` en `enum`; el CSV repite la fecha de emisión en dos filas distintas dentro de Sección I.
* **Comportamiento Esperado:** `FormatoSenapred` con `enum: ["pdf", "csv"]` sin `null`, una sola fila de fecha/hora de emisión en Sección I del CSV y sección 3 de `docs/api/reporteria-y-analitica.md` actualizada.
* **Sugerencia Técnica de Corrección:** Utilizar `z.enum(FORMATOS_SENAPRED_PERMITIDOS)` con transformación/normalización en `.transform()` o en el controlador antes de `safeParse` (o `.openapi({ enum: ["pdf", "csv"] })`), eliminar la línea 76 redundante de `senapred-alfa37g.csv.ts` y actualizar la línea 40 de `docs/api/reporteria-y-analitica.md`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H46-API-01` | Sincronización de rama con `origin/develop`, fusión sin conflictos (H62 en `evento-atp.service.ts`) y secuencia lineal de migraciones (`093`-`096` vs `097`-`099`) | Integración / GitFlow | Git / Migraciones / RBAC | Crítica | Rama `feature/h46-exportar-reporte-senapred` comparada contra `origin/develop` | `git rev-list --left-right --count origin/develop...HEAD` y `git merge-tree --write-tree origin/develop HEAD` | Rama al día con `origin/develop`, `0` conflictos de fusión, paridad RBAC H62 y migraciones posteriores a `099_` | Rama `109` commits detrás de `origin/develop`, `10` archivos en conflicto (incluyendo `evento-atp.service.ts`) y migraciones `093`-`096` por debajo de `097`-`099` | ABIERTO | 14/12/2026 11:04 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H46-API-02` | Consolidación de `materiales_consumidos` (`recursoId` camelCase) en `REPORTE_CUADRILLA`, `cuadrilla_recurso` agotados (`activo=false`) y `recuperacion_recurso.cantidad_consumida` | Integridad / Regla de Negocio | Repositorio / Utils / E2E | Crítica | Misión `ATENCION_CUADRILLA` con consumo total (`10` Sacos QA H46, `recursoId`) y `recuperacion_recurso` con `cantidad_consumida = 4` (`10` Kits QA H46) | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-06-15&fechaHasta=2026-06-15&eventoAtpId=96460000-...0001&formato=csv` con Bearer `SUPERVISOR` | Sección V muestra `Sacos QA H46` con `Consumido: 10` y `Kits QA H46` con `Movilizado: 10, Consumido: 4` | `Sacos QA H46` desaparece de Sección V y `Kits QA H46` reporta `Cantidad Consumida: 0` en CSV | ABIERTO | 14/12/2026 11:08 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H46-API-03` | Extracción de `familiasAfectadas` sin `familias[]` (`enteroNoNegativo(0,1)`), respaldo en `evaluacionPrioridadPrevia` y precedencia cronológica entre misiones | Integridad / Regla de Negocio | Utils / E2E BD | Alta | Incidente con `EVALUACION_PRIORIDAD (v1)` -> `VERIFICACION_CIERRE (v2)` -> `REPORTE_CUADRILLA (v1, posterior)` y registros semilla sin `familias[]` | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-06-15&fechaHasta=2026-06-15&eventoAtpId=96460000-...0001&formato=csv` y rango `2026-01-01..2026-12-31` | Prevalece `REPORTE_CUADRILLA` cronológicamente más reciente (`9` personas, `2` familias, `1` Daño Mayor, `1` Destruida) y sin `familias=0` ante `personas>0` | Retorna `Personas: 6, Familias: 0, Niños: 0, Adultos Mayores: 0, Sin Daño: 1`; en BD semilla `3` incidentes evaluados suman `0` familias (`5` vs `8`) | ABIERTO | 14/12/2026 11:08 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H46-API-04` | Exclusión de misiones `CANCELADA`/`RECHAZADA`/`PLANIFICADA`, operativos `CANCELADA` y bajas lógicas en Secciones II y V | Regla de Negocio ICS | Repositorio / Utils / E2E | Alta | Fecha `2026-06-16` con `PREV-QA-H46-C` (`CANCELADA`), `REC-QA-H46-C` (`CANCELADA`), `MIS-QA-H46-RECH` (`RECHAZADA`) y `MIS-QA-H46-CANC` (`CANCELADA`) | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-06-16&fechaHasta=2026-06-16&formato=csv` con Bearer `SUPERVISOR` | `0` operativos activos, `0` cuadrillas/patrullas movilizadas y `0` recursos movilizados | Reporta `Operativos Prevención: 1`, `Recuperación: 1`, `Misiones: 2`, `Cuadrillas: 1`, `Patrullas: 1` y `25` recursos movilizados | ABIERTO | 14/12/2026 11:08 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H46-API-05` | Contrato OpenAPI de `FormatoSenapred` sin `null` en `enum`, eliminación de fila fecha duplicada en CSV Sección I y actualización de sección 3 en `docs/api/reporteria-y-analitica.md` | Contrato / Docs / Salida | OpenAPI / CSV / Docs | Baja | Servidor exponiendo `GET /openapi.json` y archivo CSV descargado en vivo | `GET /openapi.json` y `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&formato=csv` | `FormatoSenapred` con `enum: ["pdf", "csv"]`, una sola fila de emisión en Sección I CSV y `403` completo en docs | `FormatoSenapred` expone `enum: ["pdf", "csv", null]`; CSV incluye `Fecha y Hora de Emision (Chile)` y `Fecha Emision (Chile)` duplicadas; docs sección 3 omite permiso | ABIERTO | 14/12/2026 11:06 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `CP-H46-API-01` | Exportación exitosa en formato PDF por defecto para rol `SUPERVISOR` con cabeceras de descarga y folio de auditoría (`200 OK`) | Funcional / Positiva | E2E / Endpoint | Crítica | Usuario `supervisor@valdivia.cl` con permiso `reportes:senapred:exportar` vigente en BD | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31` con `Authorization: Bearer <TOKEN_SUPERVISOR>` | HTTP `200 OK`, `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="informe-alfa-37g-comuna-valdivia-2026-01-01_a_2026-12-31.pdf"`, `X-Reporte-Auditoria-Id` UUID y binario `%PDF-1.4` | HTTP `200 OK` (`33509` bytes, `%PDF-1.4`, `%%EOF`), `Cache-Control: no-store, max-age=0`, `X-Content-Type-Options: nosniff`, `X-Reporte-Auditoria-Id: b25e1e5c-089e-4ea6-8cc0-08d1e51091a6` | APROBADO | 14/12/2026 11:06 | - | fix(reporteria): redisenar layout PDF/CSV Alfa 37G sin solapamientos, destacar fecha de emision y reemplazar seccion VI por datos del emisor (H46) |
| `CP-H46-API-02` | Exportación exitosa en formato CSV UTF-8 con BOM, delimitador `;` y mitigación contra CSV Formula Injection (`200 OK`) | Funcional / Seguridad | E2E / Generador CSV | Crítica | Usuario `SUPERVISOR` autenticado y suite `senapred-alfa37g.generators.test.ts` | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&formato=csv` y pruebas de `escaparCeldaCsv` | HTTP `200 OK`, `Content-Type: text/csv; charset=utf-8`, BOM `\uFEFF`, secciones I a VI completas y fórmulas prefijadas con `'` | HTTP `200 OK` (`4823` bytes, BOM UTF-8, `X-Reporte-Auditoria-Id: eeb3bf42-bab2-4097-8453-803dfadd4ef1`), 4/4 tests de generador aprobados protegiendo `=`, `+`, `@` y comillas RFC 4180 | APROBADO | 14/12/2026 11:06 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-03` | Autorización para rol `ADMIN` (`200 OK`) y tolerancia a parámetros opcionales vacíos o `formato=CSV` en mayúsculas | Funcional / RBAC | E2E / Schema | Alta | Usuario `admin@valdivia.cl` (`ADMIN`) y usuario `supervisor@valdivia.cl` | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&delegacionId=30000000-...0001&formato=csv` (`ADMIN`) y `?delegacionId=&eventoAtpId=&formato=CSV` (`SUPERVISOR`) | HTTP `200 OK` en ambos casos normalizando `formato` a `csv` y tratando vacíos como consolidado comunal | `ADMIN` retornó HTTP `200 OK` (`4099` bytes, `informe-alfa-37g-del-norte-...csv`); parámetros vacíos con `formato=CSV` retornaron HTTP `200 OK` (`text/csv; charset=utf-8`) | APROBADO | 14/12/2026 11:06 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-04` | Filtrado por `delegacionId` y por `eventoAtpId` (con datos y sin registros vinculados), incluyendo nombre de archivo sanitizado | Funcional / Filtros | E2E / API REST | Alta | Delegación Norte (`30000000-...0001`), Evento ATP `ATP-2026-MAYO` (`52d1ce84-...`) y Evento ATP QA (`96460000-...0001`) | `GET /api/reportes/senapred/alfa37g` con `delegacionId` (`DEL_NORTE`) y con `eventoAtpId` (`ATP-2026-MAYO` y `ATP-QA-H46`) | HTTP `200 OK` aislando métricas de la delegación/ATP y generando `filename` sanitizado | `DEL_NORTE`: `Total Incidentes=4`; `ATP-2026-MAYO`: `200 OK` PDF (`16398` bytes, `informe-alfa-37g-atp-2026-mayo-2026-05-01_a_2026-05-03.pdf`); `ATP-QA-H46`: `informe-alfa-37g-atp-qa-h46-...csv` | APROBADO | 14/12/2026 11:09 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-05` | Registro persistente de auditoría en `auditoria_exportacion_reporte` (usuario, fecha/hora, filtros, métricas y archivo — CA-5) | Auditoría / BD | Repositorio / PostgreSQL | Crítica | Exportaciones ejecutadas vía HTTP `GET /api/reportes/senapred/alfa37g` por `SUPERVISOR` y `ADMIN` | Consulta SQL sobre `auditoria_exportacion_reporte` contrastando `id` con `X-Reporte-Auditoria-Id` | Fila persistida con `usuario_id`, `formato`, `fecha_desde`, `fecha_hasta`, `delegacion_id`, `evento_atp_id`, `filtros_aplicados`, `resumen_metricas`, `nombre_archivo` y `creado_en` | Verificados folios reales en PostgreSQL (`79db15c4-...`, `077f4c57-...`, `6d243110-...`, `b25e1e5c-...`, `eeb3bf42-...`, `a3abfc48-...`) con JSONB y `usuario_id` exactos | APROBADO | 14/12/2026 11:09 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-06` | Regla anti-doble conteo entre `evento_asistencia_social` y `reporte_terreno` e inclusión de casos sociales sin `incidente_id` | Regla de Negocio / Integridad | Utils / E2E | Crítica | Incidente `inc-1` con reporte preliminar (`99` pers.) y ficha social (`6` pers.), más caso social `soc-2` sin `incidente_id` (`2` pers.) y `INC-QA-H25-02` en BD | Ejecución de `senapred-alfa37g.utils.test.ts` y verificación sobre `AS-QA-H25-01` (`incidente_id=NULL`) y `AS-QA-H25-02` (`incidente_id=a2500000-...0002`) en BD | `evento_asistencia_social` prevalece sobre `reporte_terreno` para el mismo `incidente_id` y suma casos excepcionales sin doble conteo | `senapred-alfa37g.utils.test.ts` consolidó `11` personas (`6+2+3`) sin sumar `99`; en BD viva `AS-QA-H25-01` y `AS-QA-H25-02` sumaron `5` personas sin duplicación | APROBADO | 14/12/2026 11:06 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-07` | Precisión de zona horaria `America/Santiago` en rango diario (`2026-12-14`) y frontera exacta de `366` días (`200 OK`) | Funcional / Límite | Repositorio / E2E | Alta | `3` incidentes registrados el `2026-12-14` (`04:50 UTC` = `01:50` Chile) y rango `2026-01-01..2027-01-02` (`366` días) | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-12-14&fechaHasta=2026-12-14&formato=csv` y `?fechaDesde=2026-01-01&fechaHasta=2027-01-02&formato=csv` | HTTP `200 OK` capturando exactamente los `3` incidentes del día en hora chilena y aceptando rango de `366` días | `2026-12-14`: HTTP `200 OK` con `Total Incidentes;3` (`2` Resuelto, `1` En Atención); `366` días: HTTP `200 OK` | APROBADO | 14/12/2026 11:08 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-08` | Rechazo de peticiones sin autenticación, con token JWT inválido o con usuario desactivado (`activo = false`) (`401 Unauthorized`) | Seguridad / Auth | E2E / AuthGuard | Crítica | Petición anónima, token adulterado y usuario `SUPERVISOR` temporalmente en `activo = false` | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-12-31` sin header, con `Bearer invalid.token.here` y con JWT de usuario inactivo | HTTP `401 Unauthorized` bloqueando los 3 escenarios | Los 3 escenarios retornaron HTTP `401 Unauthorized` (`"Se requiere cabecera..."`, `"Token de sesión inválido o expirado."` y `"El usuario especificado se encuentra inactivo en la institución."`) | APROBADO | 14/12/2026 11:09 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-09` | Control de acceso RBAC exigiendo permiso `reportes:senapred:exportar` (`403 Forbidden` para `CALL_CENTER` y `ENCARGADO` — CA-6) | Seguridad / RBAC | E2E / AuthService | Crítica | Usuarios `callcenter@valdivia.cl` (`CALL_CENTER`) y `encargado@valdivia.cl` (`ENCARGADO`) sin `reportes:senapred:exportar` | `GET /api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-12-31` con Bearer de `CALL_CENTER` y `ENCARGADO` | HTTP `403 Forbidden` indicando permiso requerido `reportes:senapred:exportar` | Ambos perfiles recibieron HTTP `403 Forbidden`: `{"message":"No cuenta con el permiso requerido: reportes:senapred:exportar"}` | APROBADO | 14/12/2026 11:06 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-10` | Validación de rango temporal obligatorio, fechas inexistentes (`2026-02-30`), `fechaDesde > fechaHasta` y rango superior a `366` días (`400 Bad Request`) | Validación / Schema | E2E / Zod | Alta | JWT `SUPERVISOR` válido | Peticiones sin fechas, `2026-02-30..2026-03-01`, `2026-11-01..2026-10-01` y `2026-01-01..2027-01-03` (`367` días) | HTTP `400 Bad Request` detallando errores en arreglo `errors` | Las 4 peticiones retornaron HTTP `400 Bad Request` con mensajes específicos por campo (`fechaDesde` / `fechaHasta`) | APROBADO | 14/12/2026 11:08 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-11` | Validación de UUID en `delegacionId`/`eventoAtpId` y enumeración de `formato` (`xlsx` rechazado) (`400 Bad Request`) | Validación / Contrato | E2E / Zod | Media | JWT `SUPERVISOR` válido | `?delegacionId=no-uuid&eventoAtpId=tampoco` y `?formato=xlsx` | HTTP `400 Bad Request` detallando errores para `delegacionId`, `eventoAtpId` y `formato` | Ambas peticiones retornaron HTTP `400 Bad Request` con los errores estructurados en `errors` | APROBADO | 14/12/2026 11:09 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-12` | Manejo controlado de inexistencia de `delegacionId` o `eventoAtpId` en base de datos (`404 Not Found`) | Funcional / Negativa | E2E / Servicio | Alta | UUIDs válidos no registrados (`30000000-...0099` y `50000000-...0099`) | `GET /api/reportes/senapred/alfa37g` con `delegacionId=30000000-...0099` y luego `eventoAtpId=50000000-...0099` | HTTP `404 Not Found` indicando la entidad inexistente sin generar auditoría | Ambos casos retornaron HTTP `404 Not Found` (`"La delegación municipal '...' no existe en el sistema."` y `"El Evento ATP '...' no existe en el sistema."`) | APROBADO | 14/12/2026 11:06 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-13` | Estructura visual del PDF 1.4 A4: portada con fecha destacada, Secciones I-VI, envoltura de texto sin truncamientos y pie de página | Funcional / Layout PDF | Generador PDF / Visual | Alta | PDF descargado en `/tmp/h46_reporte.pdf` (`33509` bytes) | `pdfinfo`, `pdftotext -layout` y renderizado `pdftoppm -png -r 150` de las 3 páginas | PDF 1.4 válido (`595 x 842 pts`), cero solapamientos, texto completo sin `...` y Sección VI con datos del emisor | Verificado visualmente en 3 páginas A4: fecha destacada en cabecera, envoltura correcta de nombres largos de vehículos, Sección VI completa y numeración `Página 1..3 de 3` | APROBADO | 14/12/2026 11:07 | - | fix(reporteria): redisenar layout PDF/CSV Alfa 37G sin solapamientos, destacar fecha de emision y reemplazar seccion VI por datos del emisor (H46) |
| `CP-H46-API-14` | Ejecución de migración `096_supervisor_permiso_senapred_y_auditoria.ts` y verificación física de tabla `auditoria_exportacion_reporte` y permiso `SUPERVISOR` | Base de Datos / DDL | Migración / PostgreSQL | Crítica | Base de datos PostgreSQL 16 operativa en puerto `5001` | `npm run db:migrate`, `\d auditoria_exportacion_reporte` y consulta `rol_permiso` para `SUPERVISOR` | Migración aplicada sin errores, tabla con FKs/CHECK/índices y `reportes:senapred:exportar` asignado a `SUPERVISOR` | `096_supervisor_permiso_senapred_y_auditoria` ejecutada con éxito, `auditoria_exportacion_reporte` y 2 índices creados, y test unitario `096` (`3/3`) aprobado | APROBADO | 14/12/2026 11:06 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-15` | Acceso del perfil `SUPERVISOR` a catálogos de apoyo (`GET /api/catalogos` y `GET /api/eventos-atp`) para poblar filtros del formulario | Integración / RBAC | E2E / API REST | Media | Usuario `supervisor@valdivia.cl` autenticado | `GET /api/catalogos` y `GET /api/eventos-atp` con Bearer `SUPERVISOR` | HTTP `200 OK` en ambos endpoints devolviendo delegaciones y Eventos ATP | `GET /api/catalogos` y `GET /api/eventos-atp` retornaron HTTP `200 OK` con catálogos válidos | APROBADO | 14/12/2026 11:06 | - | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-16` | Ejecución completa de suites Vitest (global y filtrada H46), chequeo estático TypeScript (`tsc --noEmit`) y ESLint (`npm run lint`) | Automatización / Calidad Estática | Unit / Build / Lint | Alta | Entorno Node/Vitest en rama `feature/h46-exportar-reporte-senapred` | `npm test`, `npm test -- -t "alfa37g\|Alfa 37G\|Migración 096"`, `npx next typegen && npx tsc --noEmit` y `npm run lint` | `100%` de pruebas aprobadas, `0` errores TypeScript y `0` errores ESLint | `159/159` archivos (`1546/1546` tests) en `10.24s`; filtro H46 `6/6` archivos (`26/26` tests); `7` archivos dirigidos (`27/27` tests); `tsc` `0` errores; `eslint` `0` errores | APROBADO | 14/12/2026 11:09 | - | fix(reporteria): eliminar doble alias LATERAL en consulta de misiones Alfa 37G y agregar test de regresion SQL (H46) |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H46-API-01	Sincronización de rama con origin/develop, fusión sin conflictos (H62 en evento-atp.service.ts) y secuencia lineal de migraciones (093-096 vs 097-099)	Integración / GitFlow	Git / Migraciones / RBAC	Crítica	Rama feature/h46-exportar-reporte-senapred comparada contra origin/develop	git rev-list --left-right --count origin/develop...HEAD y git merge-tree --write-tree origin/develop HEAD	Rama al día con origin/develop, 0 conflictos de fusión, paridad RBAC H62 y migraciones posteriores a 099_	Rama 109 commits detrás de origin/develop, 10 archivos en conflicto (incluyendo evento-atp.service.ts) y migraciones 093-096 por debajo de 097-099	ABIERTO	14/12/2026 11:04	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H46-API-02	Consolidación de materiales_consumidos (recursoId camelCase) en REPORTE_CUADRILLA, cuadrilla_recurso agotados (activo=false) y recuperacion_recurso.cantidad_consumida	Integridad / Regla de Negocio	Repositorio / Utils / E2E	Crítica	Misión ATENCION_CUADRILLA con consumo total (10 Sacos QA H46, recursoId) y recuperacion_recurso con cantidad_consumida = 4 (10 Kits QA H46)	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-06-15&fechaHasta=2026-06-15&eventoAtpId=96460000-...0001&formato=csv con Bearer SUPERVISOR	Sección V muestra Sacos QA H46 con Consumido: 10 y Kits QA H46 con Movilizado: 10, Consumido: 4	Sacos QA H46 desaparece de Sección V y Kits QA H46 reporta Cantidad Consumida: 0 en CSV	ABIERTO	14/12/2026 11:08	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H46-API-03	Extracción de familiasAfectadas sin familias[] (enteroNoNegativo(0,1)), respaldo en evaluacionPrioridadPrevia y precedencia cronológica entre misiones	Integridad / Regla de Negocio	Utils / E2E BD	Alta	Incidente con EVALUACION_PRIORIDAD (v1) -> VERIFICACION_CIERRE (v2) -> REPORTE_CUADRILLA (v1, posterior) y registros semilla sin familias[]	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-06-15&fechaHasta=2026-06-15&eventoAtpId=96460000-...0001&formato=csv y rango 2026-01-01..2026-12-31	Prevalece REPORTE_CUADRILLA cronológicamente más reciente (9 personas, 2 familias, 1 Daño Mayor, 1 Destruida) y sin familias=0 ante personas>0	Retorna Personas: 6, Familias: 0, Niños: 0, Adultos Mayores: 0, Sin Daño: 1; en BD semilla 3 incidentes evaluados suman 0 familias (5 vs 8)	ABIERTO	14/12/2026 11:08	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H46-API-04	Exclusión de misiones CANCELADA/RECHAZADA/PLANIFICADA, operativos CANCELADA y bajas lógicas en Secciones II y V	Regla de Negocio ICS	Repositorio / Utils / E2E	Alta	Fecha 2026-06-16 con PREV-QA-H46-C (CANCELADA), REC-QA-H46-C (CANCELADA), MIS-QA-H46-RECH (RECHAZADA) y MIS-QA-H46-CANC (CANCELADA)	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-06-16&fechaHasta=2026-06-16&formato=csv con Bearer SUPERVISOR	0 operativos activos, 0 cuadrillas/patrullas movilizadas y 0 recursos movilizados	Reporta Operativos Prevención: 1, Recuperación: 1, Misiones: 2, Cuadrillas: 1, Patrullas: 1 y 25 recursos movilizados	ABIERTO	14/12/2026 11:08	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H46-API-05	Contrato OpenAPI de FormatoSenapred sin null en enum, eliminación de fila fecha duplicada en CSV Sección I y actualización de sección 3 en docs/api/reporteria-y-analitica.md	Contrato / Docs / Salida	OpenAPI / CSV / Docs	Baja	Servidor exponiendo GET /openapi.json y archivo CSV descargado en vivo	GET /openapi.json y GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&formato=csv	FormatoSenapred con enum: ["pdf", "csv"], una sola fila de emisión en Sección I CSV y 403 completo en docs	FormatoSenapred expone enum: ["pdf", "csv", null]; CSV incluye Fecha y Hora de Emision (Chile) y Fecha Emision (Chile) duplicadas; docs sección 3 omite permiso	ABIERTO	14/12/2026 11:06	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H46-API-01	Exportación exitosa en formato PDF por defecto para rol SUPERVISOR con cabeceras de descarga y folio de auditoría (200 OK)	Funcional / Positiva	E2E / Endpoint	Crítica	Usuario supervisor@valdivia.cl con permiso reportes:senapred:exportar vigente en BD	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31 con Authorization: Bearer <TOKEN_SUPERVISOR>	HTTP 200 OK, Content-Type: application/pdf, Content-Disposition: attachment; filename="informe-alfa-37g-comuna-valdivia-2026-01-01_a_2026-12-31.pdf", X-Reporte-Auditoria-Id UUID y binario %PDF-1.4	HTTP 200 OK (33509 bytes, %PDF-1.4, %%EOF), Cache-Control: no-store, max-age=0, X-Content-Type-Options: nosniff, X-Reporte-Auditoria-Id: b25e1e5c-089e-4ea6-8cc0-08d1e51091a6	APROBADO	14/12/2026 11:06	-	fix(reporteria): redisenar layout PDF/CSV Alfa 37G sin solapamientos, destacar fecha de emision y reemplazar seccion VI por datos del emisor (H46)
CP-H46-API-02	Exportación exitosa en formato CSV UTF-8 con BOM, delimitador ; y mitigación contra CSV Formula Injection (200 OK)	Funcional / Seguridad	E2E / Generador CSV	Crítica	Usuario SUPERVISOR autenticado y suite senapred-alfa37g.generators.test.ts	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&formato=csv y pruebas de escaparCeldaCsv	HTTP 200 OK, Content-Type: text/csv; charset=utf-8, BOM \uFEFF, secciones I a VI completas y fórmulas prefijadas con '	HTTP 200 OK (4823 bytes, BOM UTF-8, X-Reporte-Auditoria-Id: eeb3bf42-bab2-4097-8453-803dfadd4ef1), 4/4 tests de generador aprobados protegiendo =, +, @ y comillas RFC 4180	APROBADO	14/12/2026 11:06	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-03	Autorización para rol ADMIN (200 OK) y tolerancia a parámetros opcionales vacíos o formato=CSV en mayúsculas	Funcional / RBAC	E2E / Schema	Alta	Usuario admin@valdivia.cl (ADMIN) y usuario supervisor@valdivia.cl	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&delegacionId=30000000-...0001&formato=csv (ADMIN) y ?delegacionId=&eventoAtpId=&formato=CSV (SUPERVISOR)	HTTP 200 OK en ambos casos normalizando formato a csv y tratando vacíos como consolidado comunal	ADMIN retornó HTTP 200 OK (4099 bytes, informe-alfa-37g-del-norte-...csv); parámetros vacíos con formato=CSV retornaron HTTP 200 OK (text/csv; charset=utf-8)	APROBADO	14/12/2026 11:06	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-04	Filtrado por delegacionId y por eventoAtpId (con datos y sin registros vinculados), incluyendo nombre de archivo sanitizado	Funcional / Filtros	E2E / API REST	Alta	Delegación Norte (30000000-...0001), Evento ATP ATP-2026-MAYO (52d1ce84-...) y Evento ATP QA (96460000-...0001)	GET /api/reportes/senapred/alfa37g con delegacionId (DEL_NORTE) y con eventoAtpId (ATP-2026-MAYO y ATP-QA-H46)	HTTP 200 OK aislando métricas de la delegación/ATP y generando filename sanitizado	DEL_NORTE: Total Incidentes=4; ATP-2026-MAYO: 200 OK PDF (16398 bytes, informe-alfa-37g-atp-2026-mayo-2026-05-01_a_2026-05-03.pdf); ATP-QA-H46: informe-alfa-37g-atp-qa-h46-...csv	APROBADO	14/12/2026 11:09	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-05	Registro persistente de auditoría en auditoria_exportacion_reporte (usuario, fecha/hora, filtros, métricas y archivo — CA-5)	Auditoría / BD	Repositorio / PostgreSQL	Crítica	Exportaciones ejecutadas vía HTTP GET /api/reportes/senapred/alfa37g por SUPERVISOR y ADMIN	Consulta SQL sobre auditoria_exportacion_reporte contrastando id con X-Reporte-Auditoria-Id	Fila persistida con usuario_id, formato, fecha_desde, fecha_hasta, delegacion_id, evento_atp_id, filtros_aplicados, resumen_metricas, nombre_archivo y creado_en	Verificados folios reales en PostgreSQL (79db15c4-..., 077f4c57-..., 6d243110-..., b25e1e5c-..., eeb3bf42-..., a3abfc48-...) con JSONB y usuario_id exactos	APROBADO	14/12/2026 11:09	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-06	Regla anti-doble conteo entre evento_asistencia_social y reporte_terreno e inclusión de casos sociales sin incidente_id	Regla de Negocio / Integridad	Utils / E2E	Crítica	Incidente inc-1 con reporte preliminar (99 pers.) y ficha social (6 pers.), más caso social soc-2 sin incidente_id (2 pers.) y INC-QA-H25-02 en BD	Ejecución de senapred-alfa37g.utils.test.ts y verificación sobre AS-QA-H25-01 (incidente_id=NULL) y AS-QA-H25-02 (incidente_id=a2500000-...0002) en BD	evento_asistencia_social prevalece sobre reporte_terreno para el mismo incidente_id y suma casos excepcionales sin doble conteo	senapred-alfa37g.utils.test.ts consolidó 11 personas (6+2+3) sin sumar 99; en BD viva AS-QA-H25-01 y AS-QA-H25-02 sumaron 5 personas sin duplicación	APROBADO	14/12/2026 11:06	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-07	Precisión de zona horaria America/Santiago en rango diario (2026-12-14) y frontera exacta de 366 días (200 OK)	Funcional / Límite	Repositorio / E2E	Alta	3 incidentes registrados el 2026-12-14 (04:50 UTC = 01:50 Chile) y rango 2026-01-01..2027-01-02 (366 días)	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-12-14&fechaHasta=2026-12-14&formato=csv y ?fechaDesde=2026-01-01&fechaHasta=2027-01-02&formato=csv	HTTP 200 OK capturando exactamente los 3 incidentes del día en hora chilena y aceptando rango de 366 días	2026-12-14: HTTP 200 OK con Total Incidentes;3 (2 Resuelto, 1 En Atención); 366 días: HTTP 200 OK	APROBADO	14/12/2026 11:08	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-08	Rechazo de peticiones sin autenticación, con token JWT inválido o con usuario desactivado (activo = false) (401 Unauthorized)	Seguridad / Auth	E2E / AuthGuard	Crítica	Petición anónima, token adulterado y usuario SUPERVISOR temporalmente en activo = false	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-12-31 sin header, con Bearer invalid.token.here y con JWT de usuario inactivo	HTTP 401 Unauthorized bloqueando los 3 escenarios	Los 3 escenarios retornaron HTTP 401 Unauthorized ("Se requiere cabecera...", "Token de sesión inválido o expirado." y "El usuario especificado se encuentra inactivo en la institución.")	APROBADO	14/12/2026 11:09	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-09	Control de acceso RBAC exigiendo permiso reportes:senapred:exportar (403 Forbidden para CALL_CENTER y ENCARGADO — CA-6)	Seguridad / RBAC	E2E / AuthService	Crítica	Usuarios callcenter@valdivia.cl (CALL_CENTER) y encargado@valdivia.cl (ENCARGADO) sin reportes:senapred:exportar	GET /api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-12-31 con Bearer de CALL_CENTER y ENCARGADO	HTTP 403 Forbidden indicando permiso requerido reportes:senapred:exportar	Ambos perfiles recibieron HTTP 403 Forbidden: {"message":"No cuenta con el permiso requerido: reportes:senapred:exportar"}	APROBADO	14/12/2026 11:06	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-10	Validación de rango temporal obligatorio, fechas inexistentes (2026-02-30), fechaDesde > fechaHasta y rango superior a 366 días (400 Bad Request)	Validación / Schema	E2E / Zod	Alta	JWT SUPERVISOR válido	Peticiones sin fechas, 2026-02-30..2026-03-01, 2026-11-01..2026-10-01 y 2026-01-01..2027-01-03 (367 días)	HTTP 400 Bad Request detallando errores en arreglo errors	Las 4 peticiones retornaron HTTP 400 Bad Request con mensajes específicos por campo (fechaDesde / fechaHasta)	APROBADO	14/12/2026 11:08	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-11	Validación de UUID en delegacionId/eventoAtpId y enumeración de formato (xlsx rechazado) (400 Bad Request)	Validación / Contrato	E2E / Zod	Media	JWT SUPERVISOR válido	?delegacionId=no-uuid&eventoAtpId=tampoco y ?formato=xlsx	HTTP 400 Bad Request detallando errores para delegacionId, eventoAtpId y formato	Ambas peticiones retornaron HTTP 400 Bad Request con los errores estructurados en errors	APROBADO	14/12/2026 11:09	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-12	Manejo controlado de inexistencia de delegacionId o eventoAtpId en base de datos (404 Not Found)	Funcional / Negativa	E2E / Servicio	Alta	UUIDs válidos no registrados (30000000-...0099 y 50000000-...0099)	GET /api/reportes/senapred/alfa37g con delegacionId=30000000-...0099 y luego eventoAtpId=50000000-...0099	HTTP 404 Not Found indicando la entidad inexistente sin generar auditoría	Ambos casos retornaron HTTP 404 Not Found ("La delegación municipal '...' no existe en el sistema." y "El Evento ATP '...' no existe en el sistema.")	APROBADO	14/12/2026 11:06	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-13	Estructura visual del PDF 1.4 A4: portada con fecha destacada, Secciones I-VI, envoltura de texto sin truncamientos y pie de página	Funcional / Layout PDF	Generador PDF / Visual	Alta	PDF descargado en /tmp/h46_reporte.pdf (33509 bytes)	pdfinfo, pdftotext -layout y renderizado pdftoppm -png -r 150 de las 3 páginas	PDF 1.4 válido (595 x 842 pts), cero solapamientos, texto completo sin ... y Sección VI con datos del emisor	Verificado visualmente en 3 páginas A4: fecha destacada en cabecera, envoltura correcta de nombres largos de vehículos, Sección VI completa y numeración Página 1..3 de 3	APROBADO	14/12/2026 11:07	-	fix(reporteria): redisenar layout PDF/CSV Alfa 37G sin solapamientos, destacar fecha de emision y reemplazar seccion VI por datos del emisor (H46)
CP-H46-API-14	Ejecución de migración 096_supervisor_permiso_senapred_y_auditoria.ts y verificación física de tabla auditoria_exportacion_reporte y permiso SUPERVISOR	Base de Datos / DDL	Migración / PostgreSQL	Crítica	Base de datos PostgreSQL 16 operativa en puerto 5001	npm run db:migrate, \d auditoria_exportacion_reporte y consulta rol_permiso para SUPERVISOR	Migración aplicada sin errores, tabla con FKs/CHECK/índices y reportes:senapred:exportar asignado a SUPERVISOR	096_supervisor_permiso_senapred_y_auditoria ejecutada con éxito, auditoria_exportacion_reporte y 2 índices creados, y test unitario 096 (3/3) aprobado	APROBADO	14/12/2026 11:06	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-15	Acceso del perfil SUPERVISOR a catálogos de apoyo (GET /api/catalogos y GET /api/eventos-atp) para poblar filtros del formulario	Integración / RBAC	E2E / API REST	Media	Usuario supervisor@valdivia.cl autenticado	GET /api/catalogos y GET /api/eventos-atp con Bearer SUPERVISOR	HTTP 200 OK en ambos endpoints devolviendo delegaciones y Eventos ATP	GET /api/catalogos y GET /api/eventos-atp retornaron HTTP 200 OK con catálogos válidos	APROBADO	14/12/2026 11:06	-	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-16	Ejecución completa de suites Vitest (global y filtrada H46), chequeo estático TypeScript (tsc --noEmit) y ESLint (npm run lint)	Automatización / Calidad Estática	Unit / Build / Lint	Alta	Entorno Node/Vitest en rama feature/h46-exportar-reporte-senapred	npm test, npm test -- -t "alfa37g|Alfa 37G|Migración 096", npx next typegen && npx tsc --noEmit y npm run lint	100% de pruebas aprobadas, 0 errores TypeScript y 0 errores ESLint	159/159 archivos (1546/1546 tests) en 10.24s; filtro H46 6/6 archivos (26/26 tests); 7 archivos dirigidos (27/27 tests); tsc 0 errores; eslint 0 errores	APROBADO	14/12/2026 11:09	-	fix(reporteria): eliminar doble alias LATERAL en consulta de misiones Alfa 37G y agregar test de regresion SQL (H46)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables

### 5.1. Verificación de Integración GitFlow, Migraciones y Calidad Estática (`BUG-H46-API-01`, `CP-H46-API-14`, `CP-H46-API-16`)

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
  src/lib/db/migrations/__tests__/096_supervisor_permiso_senapred_y_auditoria.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
npm test -- -t "alfa37g|Alfa 37G|Migración 096"
npm test
npx next typegen && npx tsc --noEmit && npm run lint
```

**Evidencias reales obtenidas:**
```text
# Sincronización GitFlow:
109     10
# (109 commits detrás de origin/develop; 10 commits adelante del ancestro común)

# git merge-tree --write-tree origin/develop HEAD:
CONFLICTO (contenido): Conflicto de fusión en docs/api/incidentes.md
CONFLICTO (contenido): Conflicto de fusión en docs/api/seguridad.md
CONFLICTO (contenido): Conflicto de fusión en src/app/api/incidentes/__tests__/route.test.ts
CONFLICTO (contenido): Conflicto de fusión en src/app/api/incidentes/route.ts
CONFLICTO (contenido): Conflicto de fusión en src/app/openapi.json/__tests__/route.test.ts
CONFLICTO (contenido): Conflicto de fusión en src/lib/openapi/index.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/eventos-atp/evento-atp.service.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/incidentes/incidente-kanban.repository.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/incidentes/incidente-kanban.schema.ts
CONFLICTO (contenido): Conflicto de fusión en src/modules/seguridad/permisos.constants.ts

# Migraciones Kysely (npm run db:migrate):
[OK] Migración Kysely ejecutada con éxito: "093_permiso_misiones_leer_supervisor_e_indices"
[OK] Migración Kysely ejecutada con éxito: "094_indices_filtros_homogeneos_supervisor"
[OK] Migración Kysely ejecutada con éxito: "095_supervisor_permisos_estadisticas"
[OK] Migración Kysely ejecutada con éxito: "096_supervisor_permiso_senapred_y_auditoria"
Todas las migraciones se completaron correctamente.

# Pruebas dirigidas (7 archivos):
 ✓ src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.generators.test.ts (4 tests) 10ms
 ✓ src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.utils.test.ts (4 tests) 21ms
 ✓ src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.service.test.ts (4 tests) 28ms
 ✓ src/lib/db/migrations/__tests__/096_supervisor_permiso_senapred_y_auditoria.test.ts (3 tests) 5ms
 ✓ src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.repository.test.ts (4 tests) 13ms
 ✓ src/app/api/reportes/senapred/alfa37g/__tests__/route.test.ts (7 tests) 26ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 198ms
 Test Files  7 passed (7) | Tests  27 passed (27) | Duration  1.13s

# Filtro Vitest (`npm test -- -t "alfa37g|Alfa 37G|Migración 096"`):
 Test Files  6 passed | 153 skipped (159)
      Tests  26 passed | 1520 skipped (1546) | Duration  9.10s

# Suite Global (`npm test`):
 Test Files  159 passed (159) | Tests  1546 passed (1546) | Duration  10.24s

# TypeScript & ESLint:
npx next typegen && npx tsc --noEmit -> exit code 0
npm run lint -> exit code 0
```

---

### 5.2. Autenticación, Control de Acceso RBAC (401/403) y Validaciones de Entrada (400/404) (`CP-H46-API-08` a `12`)

```bash
TOKEN_SUP=$(curl -sS -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")

TOKEN_CC=$(curl -sS -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")

TOKEN_ENC=$(curl -sS -X POST http://localhost:3001/api/seguridad/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")

# 401 sin token / token inválido
curl -sS -w "\nHTTP:%{http_code}\n" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-12-31"
curl -sS -w "\nHTTP:%{http_code}\n" -H "Authorization: Bearer invalid.token.here" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-12-31"

# 403 RBAC para Call Center y Encargado
curl -sS -w "\nHTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_CC" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-12-31"
curl -sS -w "\nHTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_ENC" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-12-31"

# 400 Validaciones (sin fechas, 2026-02-30, rango invertido, > 366 días, formato=xlsx, UUID inválido)
curl -sS -w "\nHTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_SUP" "http://localhost:3001/api/reportes/senapred/alfa37g"
curl -sS -w "\nHTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_SUP" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-02-30&fechaHasta=2026-03-01"
curl -sS -w "\nHTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_SUP" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-11-01&fechaHasta=2026-10-01"
curl -sS -w "\nHTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_SUP" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2027-01-03"
curl -sS -w "\nHTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_SUP" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-10-31&formato=xlsx"
curl -sS -w "\nHTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_SUP" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-10-31&delegacionId=no-uuid&eventoAtpId=tampoco"

# 404 Delegación y Evento ATP inexistentes
curl -sS -w "\nHTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_SUP" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-10-31&delegacionId=30000000-0000-4000-8000-000000000099"
curl -sS -w "\nHTTP:%{http_code}\n" -H "Authorization: Bearer $TOKEN_SUP" "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-10-01&fechaHasta=2026-10-31&eventoAtpId=50000000-0000-4000-8000-000000000099"
```

**Respuestas reales obtenidas:**
```text
# 401 sin token:
{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
HTTP:401

# 401 token inválido:
{"message":"Token de sesión inválido o expirado."}
HTTP:401

# 401 usuario inactivo (activo = false):
{"message":"El usuario especificado se encuentra inactivo en la institución."}
HTTP:401

# 403 Call Center y Encargado:
{"message":"No cuenta con el permiso requerido: reportes:senapred:exportar"}
HTTP:403

# 400 sin fechas:
{"message":"Parámetros de exportación inválidos.","errors":[{"campo":"fechaDesde","mensaje":"Invalid input: expected string, received undefined"},{"campo":"fechaHasta","mensaje":"Invalid input: expected string, received undefined"}]}
HTTP:400

# 400 2026-02-30:
{"message":"Parámetros de exportación inválidos.","errors":[{"campo":"fechaDesde","mensaje":"fechaDesde no corresponde a una fecha de calendario válida."}]}
HTTP:400

# 400 fechaDesde > fechaHasta:
{"message":"Parámetros de exportación inválidos.","errors":[{"campo":"fechaDesde","mensaje":"fechaDesde no puede ser posterior a fechaHasta."}]}
HTTP:400

# 400 > 366 días (2026-01-01 a 2027-01-03 = 367 días):
{"message":"Parámetros de exportación inválidos.","errors":[{"campo":"fechaHasta","mensaje":"El rango entre fechaDesde y fechaHasta no puede superar los 366 días."}]}
HTTP:400

# 400 formato=xlsx:
{"message":"Parámetros de exportación inválidos.","errors":[{"campo":"formato","mensaje":"El formato de exportación debe ser 'pdf' o 'csv'."}]}
HTTP:400

# 400 UUIDs inválidos:
{"message":"Parámetros de exportación inválidos.","errors":[{"campo":"delegacionId","mensaje":"El identificador de delegación debe ser un UUID válido"},{"campo":"eventoAtpId","mensaje":"El identificador de Evento ATP debe ser un UUID válido"}]}
HTTP:400

# 404 delegación / evento ATP:
{"message":"La delegación municipal '30000000-0000-4000-8000-000000000099' no existe en el sistema."}
HTTP:404
{"message":"El Evento ATP '50000000-0000-4000-8000-000000000099' no existe en el sistema."}
HTTP:404
```

---

### 5.3. Descarga Exitosa PDF/CSV, Cabeceras HTTP, Auditoría en PostgreSQL y Validación Visual (`CP-H46-API-01` a `07`, `CP-H46-API-13`, `CP-H46-API-15`)

```bash
# Descarga CSV (SUPERVISOR)
curl -sS -D /tmp/h46_csv_headers.txt -H "Authorization: Bearer $TOKEN_SUP" \
  "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31&formato=csv" \
  -o /tmp/h46_reporte.csv

# Descarga PDF por defecto (SUPERVISOR) e inspección
curl -sS -D /tmp/h46_pdf_headers.txt -H "Authorization: Bearer $TOKEN_SUP" \
  "http://localhost:3001/api/reportes/senapred/alfa37g?fechaDesde=2026-01-01&fechaHasta=2026-12-31" \
  -o /tmp/h46_reporte.pdf
pdfinfo /tmp/h46_reporte.pdf
pdftotext -layout /tmp/h46_reporte.pdf - | head -n 45

# Consulta de auditoría en PostgreSQL 16
docker exec grupo1_postgres psql -U sgrai -d sgrai -c \
  "SELECT id, tipo_reporte, formato, usuario_id, fecha_desde, fecha_hasta, delegacion_id, evento_atp_id, nombre_archivo FROM auditoria_exportacion_reporte ORDER BY creado_en DESC LIMIT 3;"
```

**Evidencias reales obtenidas:**
```http
# Cabeceras HTTP PDF:
HTTP/1.1 200 OK
access-control-expose-headers: Content-Disposition, X-Reporte-Auditoria-Id
cache-control: no-store, max-age=0
content-disposition: attachment; filename="informe-alfa-37g-comuna-valdivia-2026-01-01_a_2026-12-31.pdf"
content-length: 33509
content-type: application/pdf
x-content-type-options: nosniff
x-reporte-auditoria-id: b25e1e5c-089e-4ea6-8cc0-08d1e51091a6

# Cabeceras HTTP CSV:
HTTP/1.1 200 OK
access-control-expose-headers: Content-Disposition, X-Reporte-Auditoria-Id
cache-control: no-store, max-age=0
content-disposition: attachment; filename="informe-alfa-37g-comuna-valdivia-2026-01-01_a_2026-12-31.csv"
content-length: 4823
content-type: text/csv; charset=utf-8
x-content-type-options: nosniff
x-reporte-auditoria-id: eeb3bf42-bab2-4097-8453-803dfadd4ef1

# pdfinfo /tmp/h46_reporte.pdf:
Pages:           3
Page size:       595 x 842 pts (A4)
File size:       33509 bytes
PDF version:     1.4
```

**Extracto real del CSV emitido sobre la base semilla (evidencia parcial de `BUG-H46-API-03` y `BUG-H46-API-04`):**
```csv
SECCION III - CATASTRO DE PERSONAS Y FAMILIAS AFECTADAS
Variable Demografica / Social;Cantidad
Personas Afectadas;33
Familias Afectadas;5
...
SECCION IV - EVALUACION HABITACIONAL (TAXONOMIA SENAPRED)
Categoria Habitacional;Cantidad Viviendas
Sin Dano;6
Dano Menor (Habitable);0
Dano Mayor (No Habitable);3
Destruida / Inhabitable;1
Total Viviendas con Dano;4
Total Viviendas Evaluadas;10
```

---

### 5.4. Reproducción en Vivo de Defectos `BUG-H46-API-02`, `BUG-H46-API-03`, `BUG-H46-API-04` y `BUG-H46-API-05`

**Evidencia real obtenida en escenario controlado `2026-06-15` (`BUG-H46-API-02` y `BUG-H46-API-03`):**
* Precondición en PostgreSQL: incidente `INC-QA-H46-1` (`ATP-QA-H46`) con `EVALUACION_PRIORIDAD (v1)` -> `VERIFICACION_CIERRE (v2, evaluacionPrioridadPrevia)` -> `REPORTE_CUADRILLA (v1 posterior)` con `9` personas, `2` familias (`MODERADO` + `GRAVE_INHABITABLE`), `3` niños, `2` adultos mayores y consumo total de `10` `Sacos QA H46` (`recursoId`, `cuadrilla_recurso.activo = false`), más `REC-QA-H46-1` con `10` `Kits QA H46` asignados y `cantidad_consumida = 4`.
```text
HTTP: 200 Disposition: attachment; filename="informe-alfa-37g-atp-qa-h46-2026-06-15_a_2026-06-15.csv"
Personas Afectadas;6
Familias Afectadas;0
Ninos y Ninas (<14);0
Adultos Mayores (>=65);0
Sin Dano;1
Dano Mayor (No Habitable);0
Destruida / Inhabitable;0
Total Viviendas con Dano;0
...
RECURSOS LOGISTICOS MOVILIZADOS Y CONSUMIDOS;Delegacion;Cantidad Movilizada;Cantidad Consumida;Estado Actual
Kits QA H46;Delegación Municipal Norte;10;0;Disponible
(Sacos QA H46 omitido por completo de la tabla)
```

**Evidencia real obtenida en escenario controlado `2026-06-16` (`BUG-H46-API-04`):**
* Precondición en PostgreSQL: `PREV-QA-H46-C` (`CANCELADA`, `10` sacos), `REC-QA-H46-C` (`CANCELADA`), `MIS-QA-H46-RECH` (`RECHAZADA`, cuadrilla con `15` kits) y `MIS-QA-H46-CANC` (`CANCELADA`, patrulla).
```text
Operativos de Prevencion;1
Operativos de Recuperacion;1
Total Misiones Desplegadas;2
Cuadrillas Movilizadas;1
Patrullas Verificadoras Movilizadas;1
CUADRILLAS MOVILIZADAS;Delegacion;Misiones;Horas-Hombre
Cuadrilla QA H46 Rechazo;Delegación Municipal Norte;1;0
RECURSOS LOGISTICOS MOVILIZADOS Y CONSUMIDOS;Delegacion;Cantidad Movilizada;Cantidad Consumida;Estado Actual
Kits QA H46;Delegación Municipal Norte;15;0;Disponible
Sacos QA H46;Delegación Municipal Norte;10;0;Disponible
```

**Evidencia real de `GET /openapi.json` (`BUG-H46-API-05`):**
```json
"FormatoSenapred": {
  "type": "string",
  "nullable": true,
  "enum": ["pdf", "csv", null],
  "description": "Formato de archivo descargable del Informe Alfa 37G (por defecto 'pdf')",
  "example": "pdf"
}
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio de Aceptación (HU-46) | Alcance Backend API (`sgrai-api`) | Casos de Prueba Asociados | Defectos Condicionantes | Estado Actual |
|---|---|---|---|:---:|
| **CA-1:** Formulario de 'Informe Alfa (SENAPRED)' en `/gestion/reportes` | Fuera de alcance directo de `sgrai-api` (implementación frontend en `sgrai-web`, enlazada desde `docs/api/reporteria-y-analitica.md`) | `CP-H46-API-15` (catálogos soporte) | Ninguno en API | ⚪ **N/A (Frontend)** |
| **CA-2:** Selector obligatorio de Período (`fechaDesde` / `fechaHasta`) y opcionales de Delegación municipal y Evento ATP | Validación Zod `ExportarSenapredAlfa37gQuerySchema` (H51), `404` ante UUID inexistente, filtrado de consultas y acceso de `SUPERVISOR` a `/api/catalogos` y `/api/eventos-atp` | `CP-H46-API-03`, `CP-H46-API-04`, `CP-H46-API-07`, `CP-H46-API-10`, `CP-H46-API-11`, `CP-H46-API-12`, `CP-H46-API-15` | `BUG-H46-API-01` (conflicto RBAC H62 en `evento-atp.service.ts`) | 🟡 **PARCIAL (Condicionado por `BUG-H46-API-01`)** |
| **CA-3:** Invocación a `GET /api/reportes/senapred/alfa37g` y descarga de archivo formateado PDF o CSV estándar Alfa 37G | Route Handler `GET /api/reportes/senapred/alfa37g`, generadores PDF 1.4 A4 y CSV UTF-8 con BOM, cabeceras `Content-Disposition` y especificación OpenAPI | `CP-H46-API-01`, `CP-H46-API-02`, `CP-H46-API-13` | `BUG-H46-API-05` (`FormatoSenapred` con `null` en OpenAPI y fecha duplicada en CSV) | 🟡 **PARCIAL (Observaciones menores en `BUG-H46-API-05`)** |
| **CA-4:** Consolidación de Resumen comunal de eventos, Catastro de personas y familias, Detalle de viviendas con daño mayor/menor y Despliegue de recursos y cuadrillas | Consultas agregadas Kysely (`senapred-alfa37g.repository.ts`) y consolidación anti-doble conteo (`senapred-alfa37g.utils.ts`) | `CP-H46-API-06`, `CP-H46-API-16`, `BUG-H46-API-02`, `BUG-H46-API-03`, `BUG-H46-API-04` | `BUG-H46-API-02` (Crítica), `BUG-H46-API-03` (Alta), `BUG-H46-API-04` (Alta) | 🔴 **INCUMPLIDO (Requiere Fixes)** |
| **CA-5:** Registro de auditoría de cada exportación generada (usuario solicitante, fecha y hora, y filtros aplicados) | Tabla `auditoria_exportacion_reporte` (migración `096`), persistencia de `usuario_id`, `creado_en`, `filtros_aplicados`, `resumen_metricas` y cabecera `X-Reporte-Auditoria-Id` | `CP-H46-API-05`, `CP-H46-API-14` | Ninguno | 🟢 **CUMPLIDO** |
| **CA-6:** Permiso RBAC `reportes:senapred:exportar` exigido por el endpoint y asignado al rol `SUPERVISOR` | Migración `096_supervisor_permiso_senapred_y_auditoria.ts`, constante `PERMISO_REPORTES_SENAPRED_EXPORTAR`, `extraerUsuarioId` JWT y `verificarPermiso` | `CP-H46-API-08`, `CP-H46-API-09`, `CP-H46-API-14` | `BUG-H46-API-01` (renumeración de migración `096` tras `099` de `develop`) | 🟡 **PARCIAL (Condicionado por `BUG-H46-API-01`)** |


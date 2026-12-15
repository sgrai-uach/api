# Informe de Auditoría Técnica, Re-Test y Matriz de Casos de Prueba (QA): HU-46 — Exportar Informe Alfa 37G / ALFA Oficial SENAPRED (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Reportería y Analítica (`sgrai-api` — `GET /api/reportes/senapred/alfa37g/borrador`, `GET|POST /api/reportes/senapred/alfa37g`).  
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
> * `merge: rama 'develop' hacia feature/h46-exportar-reporte-senapred`  
> * `feat(shared,incidentes,asistencia-social): agregar desglose de integrantes con sexo y edad en familias afectadas (H46)`  
> * `feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46)`  
> * `chore(seed): agregar fixture idempotente h46 para Informe ALFA oficial SENAPRED`  
>  
> **Fecha de Auditoría Inicial:** 14/12/2026 11:09  
> **Fecha de Re-Test Ronda 1:** 14/12/2026 14:06  
> **Fecha de Re-Test Ronda 2 (Evolución Informe ALFA 10 Secciones + Integrantes Sexo/Edad):** 15/12/2026 19:08  
> **Estado de Certificación:** 🔴 **RECHAZADO EN RE-TEST — 4 NUEVOS DEFECTOS REALES ABIERTOS (`BUG-H46-API-06` a `BUG-H46-API-09`) PENDIENTES DE CORRECCIÓN**

---

## 1. Resumen Ejecutivo de Auditoría Técnica y Re-Test (Ronda 2)

El **15/12/2026 (19:08)** se ejecutó una segunda ronda de auditoría forense y Re-Test sobre `feature/h46-exportar-reporte-senapred` tras la integración de `develop` (HU-71 Ficha FIBE y HU-48) y la incorporación de tres commits evolutivos que adaptan HU-46 al **Informe ALFA oficial de 10 secciones de SENAPRED** vinculado a un Evento ATP, con borrador editable (`GET /api/reportes/senapred/alfa37g/borrador`), emisión oficial (`POST /api/reportes/senapred/alfa37g`), exportación directa (`GET /api/reportes/senapred/alfa37g`), desglose sexo/edad en familias (`IntegranteFamilia`), migración `101_informe_alfa_senapred_oficial.ts` y semilla idempotente `npm run seed:h46`.

La verificación confirma que los **5 defectos de la ronda previa (`BUG-H46-API-01` a `BUG-H46-API-05`) permanecen subsanados**, la fusión con `origin/develop` está limpia (`0` conflictos y `0` commits detrás), el PDF A4 Landscape de 1 página con logo SENAPRED y el CSV UTF-8 de 10 secciones funcionan correctamente, y las pruebas unitarias/estáticas (`204/204` archivos Vitest, `tsc --noEmit`, `eslint`) pasan sin errores. Sin embargo, las pruebas de borde e integración en vivo detectaron **4 defectos reales nuevos de severidad ALTA** introducidos en esta iteración:

1. **`BUG-H46-API-06` (ALTA — ABIERTO):** `validarCorteFechasOpcional` en `senapred-alfa37g.schema.ts:209-219` invoca `validarRangoFechasSupervisor` solo cuando se envían **ambas** fechas (`fechaDesde && fechaHasta`). Enviar únicamente `fechaDesde=2026-02-30` o `fechaHasta=2026-02-30` en `/borrador`, `GET /alfa37g` o `POST /alfa37g` evita la validación de calendario real, traslada la cadena inválida a PostgreSQL y colapsa con **`HTTP 500 Internal Server Error`** (`DateTimeParseError 22008`).
2. **`BUG-H46-API-07` (ALTA — ABIERTO):** `IntegranteFamiliaSchema.edad` (`src/modules/shared/familia-afectada.schema.ts:50-54`) utiliza `z.coerce.number().int().min(0).max(120)`, provocando que cadenas vacías (`""`), `null` o booleanos (`false`) sean aceptados como `edad: 0` (sumando falsos NNA `<18` en el Informe ALFA) en lugar de devolver `400 Bad Request` —reproducido en vivo vía `PATCH /api/eventos-atp/asistencia-social/[id]/fibe` con `HTTP 200`— y exponiendo `"nullable": true` en `components.schemas.IntegranteFamilia.properties.edad` de `/openapi.json`.
3. **`BUG-H46-API-08` (ALTA — ABIERTO):** `senapred-alfa37g.repository.ts:566-581` condiciona la inclusión de asignaciones agotadas de `cuadrilla_recurso` (`activo = false`) a que existan ambos parámetros `inicio && fin`. Al convertirse `fechaDesde`/`fechaHasta` en opcionales (siendo el flujo principal exportar el Evento ATP completo sin rango de fechas) y omitir `construirBorradorInformeAlfa` los `mision.materiales_consumidos`, todo insumo consumido al 100% por una cuadrilla desaparece de la Sección 7 (`recursosInvolucrados`), reproduciendo en vivo la regresión parcial de `BUG-H46-API-02`.
4. **`BUG-H46-API-09` (ALTA — ABIERTO):** `registrarFichaFibeRepo` (`src/modules/eventos-atp/asistencia-social.repository.ts:1588-1664`), al recibir `integrantes[]` sin `personasAfectadas` en expedientes multifamiliares como `AS-ALFA-02` (`2` familias, `7` personas), sobreescribe `personas_afectadas` con `integrantes.length` (`2`) manteniendo intacta `familias[1]` (`3` personas) y corrompiendo la sumatoria social; tampoco valida coherencia cuando `personasAfectadas` difiere de `integrantes.length`. Adicionalmente, `scripts/seed/h46.ts` almacena `"nivelCompromisoVivienda": "MAYOR_NO_HABITABLE"` en `detallesAs2`, valor rechazado por `DetallesEvaluacionSocialSchema`, haciendo que `GET /api/eventos-atp/asistencia-social` y `PATCH .../fibe` retornen **`detallesEvaluacion: null`** para `AS-ALFA-02`.

| Métrica de Calidad | Re-Test Ronda 1 (14/12/2026) | Re-Test Ronda 2 (15/12/2026 19:08) | Observaciones Técnicas de Ronda 2 |
|---|:---:|:---:|---|
| **Total de Casos en Matriz** | **21** | **25** | 4 Defectos nuevos abiertos (`06`–`09`) + 5 Defectos previos corregidos (`01`–`05`) + 16 Casos Funcionales/RBAC/BD/Contrato (`CP-H46-API-01` a `16`) |
| **Casos Aprobados (`APROBADO`) / Corregidos (`CORREGIDO`)** | **21** (`100.0%`) | **21** (`84.0%`) | 5 `CORREGIDO` + 16 `APROBADO` |
| **Defectos Abiertos (`ABIERTO`)** | **0** | **4** (4 Altos) | `BUG-H46-API-06`, `BUG-H46-API-07`, `BUG-H46-API-08`, `BUG-H46-API-09` reproducidos en vivo |
| **Casos Bloqueados (`BLOQUEADO`)** | **0** | **0** | PostgreSQL 16 + PostGIS (`5001`), Redis 7 (`6001`) y Next.js API (`3001`) operativos |
| **Suite Dirigida HU-46 y OpenAPI (Vitest)** | 🟢 **31/31 pass** (`4.14s`) | 🟢 **25/25 pass** (`3.78s`) | 8 archivos (`route` 3, `generators` 3, `repository` 4, `service` 4, `utils` 5, `100` 3, `101` 2, `openapi` 1) |
| **Suite Filtrada `-t "alfa37g\|ALFA\|Migración 100\|Migración 101"`** | 🟢 **30/30 pass** (`39.27s`) | 🟢 **24/24 pass** (`14.78s`) | 7 archivos ejecutados (`197` archivos / `1776` tests omitidos por filtro) |
| **Suite Global del Repositorio (`npm test`)** | 🟢 **1785/1785 pass** (`27.61s`) | 🟢 **1800/1800 pass** (`13.25s`) | `204/204` archivos ejecutados con `0` fallos y `0` tests omitidos |
| **Chequeo de Tipos y ESLint (`tsc` / `lint`)** | 🟢 **0 errores** | 🟢 **0 errores** | `npx next typegen && npx tsc --noEmit && npm run lint` finalizados con código `0` |
| **Migraciones (`npm run db:migrate`) y `seed:h46`** | 🟢 **Migración `100`** | 🟢 **Migración `101` + `seed:h46`** | Columnas `numero_informe`, `anio_informe`, `correlativo_anual`, `payload_informe` y `seed:h46` idempotente (2 corridas seguidas) |
| **Integración GitFlow (`origin/develop`)** | 🟢 **0 conflictos / 0 atrás** | 🟢 **0 conflictos / 0 atrás** | `git rev-list` = `0\t28`; `git merge-tree --write-tree` limpio (`f408717d8fcfc0fcf7c0f6961d560c366d9f9629`) |

---

## 2. Registro Técnico de Defectos (Abiertos en Ronda 2 y Corregidos Previos)

### `BUG-H46-API-06`: Error Interno `HTTP 500` (`DateTimeParseError`) al Enviar Únicamente `fechaDesde` o `fechaHasta` con Fecha Calendario Inválida (`2026-02-30`)
* **Severidad:** **ALTA** (Fallo no controlado `500 Internal Server Error` ante parámetro de consulta/cuerpo inválido).
* **Estado Actual (15/12/2026 19:08):** 🔴 **ABIERTO**.
* **Archivos Afectados:**
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.schema.ts` (Líneas 209-219, función `validarCorteFechasOpcional`)
  * Endpoints impactados: `GET /api/reportes/senapred/alfa37g/borrador`, `GET /api/reportes/senapred/alfa37g` y `POST /api/reportes/senapred/alfa37g`
* **Descripción Técnica:**  
  `FechaIsoCortaSchema` valida únicamente el patrón sintáctico `^\d{4}-\d{2}-\d{2}$`. La verificación de fecha calendario real (`esFechaCalendarioIsoValida`, ej. rechazo de `2026-02-30` o `2026-04-31`) reside en `validarRangoFechasSupervisor`. Sin embargo, `validarCorteFechasOpcional` condiciona su ejecución a que existan ambos extremos simultáneamente:
  ```ts
  function validarCorteFechasOpcional(
    datos: { fechaDesde?: string; fechaHasta?: string },
    ctx: z.RefinementCtx
  ) {
    if (datos.fechaDesde && datos.fechaHasta) {
      validarRangoFechasSupervisor(
        { fechaDesde: datos.fechaDesde, fechaHasta: datos.fechaHasta },
        ctx
      );
    }
  }
  ```
  Al enviar solo `fechaDesde=2026-02-30` o solo `fechaHasta=2026-02-30`, Zod da paso a la cadena y PostgreSQL falla al evaluar `'2026-02-30'::date AT TIME ZONE 'America/Santiago'` con error PostgreSQL `22008` (`DateTimeParseError`).
* **Pasos para Reproducir:**
  1. Ejecutar `GET /api/reportes/senapred/alfa37g/borrador?eventoAtpId=46000000-0000-4000-8000-000000000001&fechaDesde=2026-02-30`.
  2. Ejecutar `GET /api/reportes/senapred/alfa37g/borrador?eventoAtpId=46000000-0000-4000-8000-000000000001&fechaHasta=2026-02-30`.
  3. Ejecutar `GET /api/reportes/senapred/alfa37g?eventoAtpId=46000000-0000-4000-8000-000000000001&fechaDesde=2026-02-30` o `POST /api/reportes/senapred/alfa37g` con `"fechaDesde": "2026-02-30"` sin `fechaHasta`.
* **Comportamiento Actual:** Los 4 escenarios responden `HTTP 500` (`Error interno del servidor...` + excepción PostgreSQL `code: '22008'`).
* **Comportamiento Esperado:** Todos los endpoints deben responder `HTTP 400 Bad Request` indicando que la fecha no corresponde a una fecha de calendario válida.
* **Sugerencia Técnica de Corrección:** Invocar `validarRangoFechasSupervisor({ fechaDesde: datos.fechaDesde, fechaHasta: datos.fechaHasta }, ctx)` incondicionalmente dentro de `validarCorteFechasOpcional` (eliminando el `if (datos.fechaDesde && datos.fechaHasta)`, ya que `validarRangoFechasSupervisor` soporta fechas individuales).

---

### `BUG-H46-API-07`: Coerción Silenciosa de `edad: ""` / `null` a `edad: 0` (Falso NNA) en `IntegranteFamiliaSchema` y Exposición `nullable: true` en OpenAPI
* **Severidad:** **ALTA** (Corrupción demográfica silenciosa Adultas/NNA en SENAPRED y discrepancia de contrato OpenAPI).
* **Estado Actual (15/12/2026 19:08):** 🔴 **ABIERTO**.
* **Archivos Afectados:**
  * `src/modules/shared/familia-afectada.schema.ts` (Líneas 46-57, `IntegranteFamiliaSchema`)
  * `src/lib/openapi/index.ts` (esquema `IntegranteFamilia` en `GET /openapi.json`)
  * Endpoints consumidores: `PATCH /api/eventos-atp/asistencia-social/[id]/fibe`, `POST /api/eventos-atp/asistencia-social`, endpoints de reporte/prioridad en misiones
* **Descripción Técnica:**  
  En `IntegranteFamiliaSchema`, `edad` se definió con `z.coerce.number().int().min(0).max(120)`. En JavaScript, `Number("") === 0`, `Number(null) === 0` y `Number(false) === 0`. En consecuencia, si el frontend o PWA envía un campo sin completar (`""` o `null`), Zod no rechaza la petición y convierte el valor en `edad: 0`, clasificándolo automáticamente en el Informe ALFA como un menor recién nacido (`nnaH` / `nnaM` con `edad < 18`). Además, `@asteasolutions/zod-to-openapi` serializa `z.coerce.number()` en `/openapi.json` como `{"type":"integer","nullable":true,"minimum":0,"maximum":120}`, generando tipos `number | null` erróneos en clientes Tipados (`openapi-typescript`).
* **Pasos para Reproducir:**
  1. Autenticarse como Asistente Social (`asistente.social@valdivia.cl`).
  2. Enviar `PATCH /api/eventos-atp/asistencia-social/46030000-0000-4000-8000-000000000004/fibe` con `{"folioFibe":"FIBE-QA-COERCE-01","integrantes":[{"sexo":"H","edad":""},{"sexo":"M","edad":null}]}`.
  3. Inspeccionar `components.schemas.IntegranteFamilia.properties.edad` en `GET /openapi.json`.
* **Comportamiento Actual:** La petición `PATCH` retorna `HTTP 200 OK` y persiste `"integrantes":[{"sexo":"H","edad":0},{"sexo":"M","edad":0}]` (`cantidadNinos: 2`); y `/openapi.json` expone `"nullable": true` en `edad`.
* **Comportamiento Esperado:** Valores `""`, `null` o booleanos en `edad` deben rechazarse con `HTTP 400 Bad Request`, y `IntegranteFamilia.properties.edad` en OpenAPI no debe llevar `"nullable": true`.
* **Sugerencia Técnica de Corrección:** Validar `edad` aceptando únicamente `number` o cadena numérica no vacía mediante `z.preprocess` estricto sobre `z.number().int().min(0).max(120)` (rechazando `null`, `""`, espacios o booleanos) y anotar `.openapi({ type: "integer", minimum: 0, maximum: 120 })`.

---

### `BUG-H46-API-08`: Omisión de Recursos Agotados (`cuadrilla_recurso.activo = false`) sin Rango de Fechas y Omisión de `materiales_consumidos` en Sección 7 (`recursosInvolucrados`)
* **Severidad:** **ALTA** (Pérdida de recursos logísticos realmente consumidos en el Informe ALFA bajo el flujo principal por Evento ATP).
* **Estado Actual (15/12/2026 19:08):** 🔴 **ABIERTO**.
* **Archivos Afectados:**
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.repository.ts` (Líneas 566-588)
  * `src/modules/reporteria-y-analitica/senapred-alfa37g.utils.ts` (Líneas 616-623)
* **Descripción Técnica:**  
  Al desvincular el rango obligatorio de fechas (`fechaDesde` y `fechaHasta` opcionales) para exportar todo un Evento ATP completo, el filtro de `cuadrilla_recurso` en `senapred-alfa37g.repository.ts:567` mantuvo la condición `inicio && fin ? ... : (activo IS NULL OR activo = true)`. Por otro lado, `construirBorradorInformeAlfa` en `senapred-alfa37g.utils.ts:616-623` construye `recursosNombres` únicamente desde `recursosCuadrillas`, `recursosRecuperacion` y `recursosPrevencion`, omitiendo los ítems registrados en `mision.materiales_consumidos` (`reporte_terreno.materiales_consumidos`) a pesar de que el repositorio sí los consulta y adjunta a cada misión. En consecuencia, cuando una cuadrilla consume el 100% de un insumo (lo cual marca `cuadrilla_recurso.activo = false`), ese recurso desaparece por completo de la Sección 7 al consultar `/borrador` o `GET /alfa37g` sin fechas (o con solo una fecha).
* **Pasos para Reproducir:**
  1. En un Evento ATP (`ATP-QA-CONS-100`), vincular un incidente con una misión `COMPLETADA` cuya cuadrilla consumió 10 unidades (`activo = false`, `desvinculado_en = '2026-07-08T16:00:00Z'`) de `Sacos Consumidos QA 100%` y lo registró en `reporte_terreno.materiales_consumidos`.
  2. Consultar `GET /api/reportes/senapred/alfa37g/borrador?eventoAtpId=46990000-0000-4000-8000-000000000001` (sin `fechaDesde`/`fechaHasta`).
* **Comportamiento Actual:** `recursosInvolucrados` responde `"Cuadrillas municipales operarias en terreno (Cuadrilla QA Consumo)."` omitiendo `Sacos Consumidos QA 100%` (mientras que con `fechaDesde` y `fechaHasta` sí lo incluye).
* **Comportamiento Esperado:** Todos los recursos movilizados y consumidos durante las misiones desplegadas del Evento ATP (incluyendo consumos totales con `activo = false` y `materiales_consumidos`) deben figurar en Sección 7 independientemente de si se especifican `fechaDesde`/`fechaHasta`.
* **Sugerencia Técnica de Corrección:** En `senapred-alfa37g.repository.ts`, cuando no haya fechas o haya límite parcial usar la ventana `[fecha_inicio, fecha_termino]` del Evento ATP o el límite provisto (`>= inicio` / `< fin`) para incluir `cuadrilla_recurso.activo = false`; y en `senapred-alfa37g.utils.ts:616-623`, extraer los nombres de materiales consumidos desde `m.materiales_consumidos` (resolviendo por `recursoId`/`recurso_id` en `catalogoRecursos` o `mat.nombre`).

---

### `BUG-H46-API-09`: Sobreescritura de `personas_afectadas` en Expedientes FIBE Multifamiliares (`PATCH .../fibe`) y Valores `MAYOR_NO_HABITABLE` en Seed H46 Causando `detallesEvaluacion: null` en `AS-ALFA-02`
* **Severidad:** **ALTA** (Integridad referencial de datos sociales FIBE/ALFA y falla de lectura en el fixture oficial H46).
* **Estado Actual (15/12/2026 19:08):** 🔴 **ABIERTO**.
* **Archivos Afectados:**
  * `src/modules/eventos-atp/asistencia-social.repository.ts` (Líneas 1588-1664, `registrarFichaFibeRepo`)
  * `src/modules/eventos-atp/asistencia-social.schema.ts` (Líneas 677-686, `RegistrarFichaFibeInputSchema`)
  * `scripts/seed/h46.ts` (Líneas 672, 683, 696, 745 y 765)
* **Descripción Técnica:**  
  1. En `registrarFichaFibeRepo`, si el caso social posee más de una familia preliminar en `detalles_evaluacion.familias[]` (ej. `AS-ALFA-02` con `familias_afectadas = 2`, `4 + 3 = 7` personas) y el Asistente Social envía `integrantes[]` en `PATCH /api/eventos-atp/asistencia-social/[id]/fibe` sin enviar `personasAfectadas`, el cálculo `personasFinal = integrantesNormalizados.length` reemplaza `personas_afectadas` por la longitud del primer hogar (`2`) mientras conserva intacta `familiasPrevias[1]` (`3` personas) y además escribe `nucleoFamiliarTotal = resumenInt.total` (`2`) en la raíz de `detalles_evaluacion`. Adicionalmente, si se envían `personasAfectadas` e `integrantes[]` con valores distintos en expedientes de 1 familia, se persisten valores contradictorios sin validar coherencia.
  2. En `scripts/seed/h46.ts`, `detallesAs2` (`AS-ALFA-02`) inserta `"nivelCompromisoVivienda": "MAYOR_NO_HABITABLE"`, enumeración que no existe en `NivelCompromisoViviendaSchema` (`SIN_DANO | LEVE | MODERADO | GRAVE_INHABITABLE`), por lo que `DetallesEvaluacionSocialSchema.safeParse` en `asistencia-social.service.ts:179` descarta silenciosamente el objeto completo y la API de Asistencia Social retorna `"detallesEvaluacion": null` para `AS-ALFA-02`.
* **Pasos para Reproducir:**
  1. Ejecutar `GET /api/eventos-atp/asistencia-social?busqueda=AS-ALFA-02` tras correr `npm run seed:h46`.
  2. Ejecutar `PATCH /api/eventos-atp/asistencia-social/46030000-0000-4000-8000-000000000002/fibe` con `{"folioFibe":"FIBE-ALFA-2026-002","integrantes":[{"sexo":"H","edad":40},{"sexo":"M","edad":38}]}` (sin `personasAfectadas`).
* **Comportamiento Actual:** `GET /api/eventos-atp/asistencia-social` retorna `"detallesEvaluacion": null` para `AS-ALFA-02`; y `PATCH .../fibe` responde `HTTP 200 OK` reduciendo `personasAfectadas` de `7` a `2` manteniendo `familiasAfectadas: 2`.
* **Comportamiento Esperado:** `detallesAs2` debe emplear valores válidos de `NivelCompromisoViviendaSchema` (`MODERADO`) para exponer `detallesEvaluacion` en la API; y `registrarFichaFibeRepo` debe sumar el total de todas las familias de `nuevasFamilias` al recalcular `personas_afectadas` y validar coherencia entre `personasAfectadas` e `integrantes[]`.
* **Sugerencia Técnica de Corrección:** En `scripts/seed/h46.ts`, reemplazar `"MAYOR_NO_HABITABLE"` por `"MODERADO"` dentro de `detallesAs2` (manteniendo `MAYOR_NO_HABITABLE` en la columna `nivel_dano_vivienda`). En `asistencia-social.repository.ts`, sumar los integrantes de todas las familias en `nuevasFamilias` al calcular `personasFinal` y `detalles_evaluacion.nucleoFamiliarTotal` (e idealmente validar discrepancias explícitas entre `personasAfectadas` e `integrantes`).

---

### Defectos Previos Verificados como Corregidos (`BUG-H46-API-01` a `BUG-H46-API-05`)

* **`BUG-H46-API-01` (CRÍTICA — 🟢 `CORREGIDO`, verificado 15/12/2026):** `feature/h46-exportar-reporte-senapred` acumula `0` commits detrás de `origin/develop` (`0\t28`), `git merge-tree --write-tree origin/develop HEAD` resulta limpio (`0` conflictos), `evento-atp.service.ts` mantiene H62 (`HTTP 200` con `SUPERVISOR`) y las migraciones `100` y `101` avanzan correlativamente tras `099`.
* **`BUG-H46-API-02` (CRÍTICA — 🟢 `CORREGIDO` en Ronda 1 14/12/2026):** La lectura de `materiales_consumidos` (`recursoId`/`recurso_id`) y `recuperacion_recurso.cantidad_consumida` fue corregida y probada en la matriz de repositorio; los puntos pendientes tras el cambio de flujo sin fechas quedan registrados bajo `BUG-H46-API-08`.
* **`BUG-H46-API-03` (ALTA — 🟢 `CORREGIDO`, verificado 15/12/2026):** En `construirBorradorInformeAlfa` e `extraerAfectacionInformeAlfa` (`senapred-alfa37g.utils.ts`), prevalece el orden cronológico `creado_en DESC`, se hereda recursivamente `evaluacionPrioridadPrevia` y se evita `familias=0` cuando `personas > 0`.
* **`BUG-H46-API-04` (ALTA — 🟢 `CORREGIDO`, verificado 15/12/2026):** `senapred-alfa37g.repository.ts` y `senapred-alfa37g.utils.ts` continúan excluyendo operativos `CANCELADA`, bajas lógicas `eliminado_en IS NOT NULL` y misiones `CANCELADA`/`RECHAZADA`/`PLANIFICADA` (`ESTADOS_MISION_DESPLEGADA`).
* **`BUG-H46-API-05` (BAJA — 🟢 `CORREGIDO`, verificado 15/12/2026):** `GET /openapi.json` (`0.14.0`) expone `FormatoSenapred` con `enum: ["pdf", "csv"]` sin `null` y `docs/api/reporteria-y-analitica.md` documenta los 3 endpoints y el permiso `reportes:senapred:exportar`.

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|:---:|:---:|:---:|---|
| `BUG-H46-API-06` | Validación de fecha calendario inexistente (`2026-02-30`) al enviar únicamente `fechaDesde` o únicamente `fechaHasta` (`400` vs `500`) | Validación / Borde | E2E / Schema / BD | Alta | JWT `SUPERVISOR` válido y Evento ATP `ATP-2026-ALFA-01` (`46000000-...0001`) | `GET .../borrador?eventoAtpId=46000000-...0001&fechaDesde=2026-02-30`, `?fechaHasta=2026-02-30`, `GET /alfa37g?...&fechaDesde=2026-02-30` y `POST /alfa37g` con `fechaDesde:"2026-02-30"` | HTTP `400 Bad Request` indicando que la fecha no corresponde a una fecha de calendario válida | Los 4 llamados omitieron `validarRangoFechasSupervisor` y retornaron HTTP `500 Internal Server Error` (PostgreSQL `DateTimeParseError 22008`) | ABIERTO | 15/12/2026 19:06 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H46-API-07` | Rechazo de `edad` vacía (`""`), `null` o booleana en `IntegranteFamiliaSchema` y eliminación de `nullable: true` en OpenAPI | Validación / Contrato | E2E / Schema / OpenAPI | Alta | Caso `AS-ALFA-04` (`ASIGNADO`) y JWT `asistente.social@valdivia.cl` | `PATCH /api/eventos-atp/asistencia-social/46030000-...0004/fibe` con `integrantes:[{"sexo":"H","edad":""},{"sexo":"M","edad":null}]` y `GET /openapi.json` | HTTP `400 Bad Request` rechazando `""` / `null` y `IntegranteFamilia.properties.edad` sin `nullable: true` | `PATCH` retornó HTTP `200 OK` persistiendo `edad: 0` (`cantidadNinos: 2`); `GET /openapi.json` expone `"nullable": true` en `edad` | ABIERTO | 15/12/2026 19:06 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H46-API-08` | Inclusión en Sección 7 (`recursosInvolucrados`) de insumos consumidos al 100% (`cuadrilla_recurso.activo=false` y `materiales_consumidos`) sin filtro de fechas | Integridad / Regla de Negocio | Repositorio / Utils / E2E | Alta | Evento ATP `ATP-QA-CONS-100` con `10` `Sacos Consumidos QA 100%` consumidos al 100% (`activo=false` + `materiales_consumidos`) | `GET /api/reportes/senapred/alfa37g/borrador?eventoAtpId=46990000-...0001` sin fechas vs `&fechaDesde=2026-07-07&fechaHasta=2026-07-09` | `recursosInvolucrados` incluye `Sacos Consumidos QA 100%` en ambos llamados | Sin fechas omite por completo `Sacos Consumidos QA 100%`; solo aparece al enviar simultáneamente `fechaDesde` y `fechaHasta` | ABIERTO | 15/12/2026 19:07 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H46-API-09` | Coherencia de `personas_afectadas` multifamiliar en `PATCH .../fibe` y validez de `detallesEvaluacion` en `AS-ALFA-02` (`MAYOR_NO_HABITABLE`) | Integridad / Seed / E2E | Repositorio / Servicio / Seed | Alta | Fixture `npm run seed:h46` (`AS-ALFA-02` con `2` familias y `7` personas) | `GET /api/eventos-atp/asistencia-social?busqueda=AS-ALFA-02` y `PATCH .../46030000-...0002/fibe` con `2` integrantes sin `personasAfectadas` | `GET` expone `detallesEvaluacion` con las `2` familias y `PATCH` conserva el total combinado de familias | `GET` retorna `detallesEvaluacion: null` (falla `MAYOR_NO_HABITABLE` en `DetallesEvaluacionSocialSchema`) y `PATCH` rebaja `personasAfectadas` de `7` a `2` | ABIERTO | 15/12/2026 19:06 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| `BUG-H46-API-01` | Sincronización de rama con `origin/develop`, fusión sin conflictos (H62 en `evento-atp.service.ts`) y secuencia de migraciones (`100` y `101`) | Integración / GitFlow | Git / Migraciones / RBAC | Crítica | Rama `feature/h46-exportar-reporte-senapred` tras integrar `develop` (HU-71/HU-48) | `git rev-list --left-right --count origin/develop...HEAD`, `git merge-tree --write-tree origin/develop HEAD`, `npm run db:migrate` y `GET /api/eventos-atp` | `0` commits detrás de `develop`, `0` conflictos y migraciones `100`–`101` aplicadas tras `099` | Re-Test R2 OK: `0` commits atrás (`0\t28`), `merge-tree` limpio (`f408717d...`), `SUPERVISOR GET /api/eventos-atp` `200 OK` y migraciones `100`/`101` aplicadas | CORREGIDO | 14/12/2026 11:04 | 15/12/2026 19:05 | chore(git): integrar origin/develop en feature/h46; fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI) |
| `BUG-H46-API-02` | Consolidación de `materiales_consumidos` (`recursoId` camelCase), `cuadrilla_recurso` agotados (con rango) y `recuperacion_recurso.cantidad_consumida` | Integridad / Regla de Negocio | Repositorio / Utils | Crítica | Query de recuperación y `cuadrilla_recurso` con rango en `senapred-alfa37g.repository.ts` | `senapred-alfa37g.repository.test.ts` y verificación en Ronda 1 (`2026-06-15`) | Extracción de `cantidad_consumida` y `recursoId` operativa | Corregido en Ronda 1 (`14/12/2026`) y test `repository` (`4/4`) verde en Ronda 2; omisión sin fechas escalada a `BUG-H46-API-08` | CORREGIDO | 14/12/2026 11:08 | 14/12/2026 14:06 | fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI) |
| `BUG-H46-API-03` | Extracción sin `familias[]`, respaldo en `evaluacionPrioridadPrevia` y precedencia cronológica `creado_en` entre reportes | Integridad / Regla de Negocio | Repositorio / Utils | Alta | `senapred-alfa37g.repository.ts` (`orderBy creado_en desc`) y `senapred-alfa37g.utils.ts` | Inspección de `construirBorradorInformeAlfa` y `extraerAfectacionInformeAlfa` más tests unitarios `utils` | Prevalece reporte cronológicamente más reciente y hereda `evaluacionPrioridadPrevia` | Re-Test R2 OK: Lógica cronológica por `creado_en`, herencia `evaluacionPrioridadPrevia` y `familiasFallback` preservadas (`5/5` tests `utils`) | CORREGIDO | 14/12/2026 11:08 | 15/12/2026 19:05 | fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI) |
| `BUG-H46-API-04` | Exclusión de misiones `CANCELADA`/`RECHAZADA`/`PLANIFICADA`, operativos `CANCELADA` y bajas lógicas `eliminado_en` | Regla de Negocio ICS | Repositorio / Utils | Alta | Filtros SQL en `senapred-alfa37g.repository.ts` y `ESTADOS_MISION_DESPLEGADA` | Inspección SQL y `senapred-alfa37g.repository.test.ts` (`RECHAZADA` excluida de `cuadrilla_recurso`) | Operativos cancelados, bajas lógicas y misiones rechazadas excluidas | Re-Test R2 OK: Filtros `CANCELADA`, `eliminado_en is null` y `ESTADOS_MISION_DESPLEGADA` preservados y verificados en tests de repositorio | CORREGIDO | 14/12/2026 11:08 | 15/12/2026 19:05 | fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI) |
| `BUG-H46-API-05` | Contrato OpenAPI `FormatoSenapred` sin `null` en `enum`, CSV limpio y documentación completa de endpoints en `docs/api/reporteria-y-analitica.md` | Contrato / Docs / Salida | OpenAPI / CSV / Docs | Baja | `GET /openapi.json`, CSV oficial 10 secciones y `docs/api/reporteria-y-analitica.md` | `curl -sS http://localhost:3001/openapi.json` y revisión de `docs/api/reporteria-y-analitica.md` | `FormatoSenapred.enum === ["pdf","csv"]` y docs actualizados | Re-Test R2 OK: `FormatoSenapred` limpio (`["pdf","csv"]`), CSV sin fila duplicada y `docs/api/reporteria-y-analitica.md` documenta los 3 endpoints | CORREGIDO | 14/12/2026 11:06 | 15/12/2026 19:05 | fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI) |
| `CP-H46-API-01` | Consolidación de borrador editable (`GET /api/reportes/senapred/alfa37g/borrador`) con 10 secciones para `ATP-2026-ALFA-01` y `ATP-2026-ALFA-02` | Funcional / Positiva | E2E / Endpoint | Crítica | Fixture `seed:h46` y token Bearer `SUPERVISOR` | `GET /api/reportes/senapred/alfa37g/borrador?eventoAtpId=46000000-...0001` y `?eventoAtpId=46000000-...0002` | HTTP `200 OK` prellenando secciones 1–10, correlativo `1 A/2026`, `tipoEvento` y `referenciaSgrai` | HTTP `200 OK`: `ATP1` (`METEOROLOGICO`, `AFECTADAS=17`, `DAMNIFICADAS=11`, `EVACUADAS=2`, `danoViviendas=6/2/1`, `personasTotal=33`); `ATP2` (`REMOCION_EN_MASA`, `danoMayor=2`) | APROBADO | 15/12/2026 19:06 | - | feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46) |
| `CP-H46-API-02` | Emisión oficial en PDF (`POST /api/reportes/senapred/alfa37g`) con datos editados y cabeceras oficiales (`200 OK`) | Funcional / Positiva | E2E / Endpoint | Crítica | Borrador de `ATP-2026-ALFA-01` y token Bearer `SUPERVISOR` | `POST /api/reportes/senapred/alfa37g` con las 10 secciones editables y `formato: "pdf"` | HTTP `200 OK`, `application/pdf`, `Content-Disposition` sanitizado, `X-Reporte-Auditoria-Id` y `X-Reporte-Numero-Informe` | HTTP `200 OK` (`34553` bytes), `filename="informe-alfa-1-a-2026-atp-2026-alfa-01.pdf"`, `X-Reporte-Numero-Informe: 1 A/2026`, `X-Reporte-Auditoria-Id` UUID válido | APROBADO | 15/12/2026 19:06 | - | feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46) |
| `CP-H46-API-03` | Emisión en CSV UTF-8 con BOM, delimitador `;`, 10 secciones completas y protección CSV Formula Injection (`=SUM(A1)`) | Funcional / Seguridad | E2E / Generador CSV | Crítica | Payload ALFA en `POST /api/reportes/senapred/alfa37g` y suite `generators.test.ts` | `POST /api/reportes/senapred/alfa37g` con `numeroInforme: "36 B/2026"`, `decisiones: "=SUM(A1)"`, `formato: "csv"` | HTTP `200 OK`, `text/csv; charset=utf-8`, BOM `\uFEFF`, secciones 1–10 y fórmula prefijada `'=SUM(A1)` | HTTP `200 OK`, cabecera `36 B/2026`, sección 6 emitida como `'=SUM(A1)`, total matriz `8;11;5;6;30` y `generators.test.ts` (`3/3`) aprobado | APROBADO | 15/12/2026 19:06 | - | feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46) |
| `CP-H46-API-04` | Exportación directa por `GET /api/reportes/senapred/alfa37g`, acceso rol `ADMIN` en `/borrador` y filtrado por `delegacionId` (`DEL_SUR`) | Funcional / Filtros | E2E / API REST | Alta | Tokens `SUPERVISOR` y `ADMIN`, y `DEL_SUR` (`30000000-...0002`) | `GET /alfa37g?eventoAtpId=ATP1&formato=pdf` (`SUPERVISOR`), `GET /borrador?eventoAtpId=ATP1&delegacionId=DEL_SUR` (`ADMIN`) | HTTP `200 OK` aislando incidentes/viviendas de `DEL_SUR` y emitiendo PDF directo con correlativo incremental | `DEL_SUR`: `200 OK` (`2` incidentes, `11` personas, `3` viviendas daño menor); `GET /alfa37g`: `200 OK` (`34555` bytes, `100 A/2026`) | APROBADO | 15/12/2026 19:06 | - | feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46) |
| `CP-H46-API-05` | Auditoría persistente en `auditoria_exportacion_reporte` (correlativo anual secuencial, `payload_informe` y fechas nullables — CA-5) | Auditoría / BD | Repositorio / PostgreSQL | Crítica | Tabla `auditoria_exportacion_reporte` tras migración `101` | Emisiones sucesivas (`1 A/2026`, `36 B/2026`, `99 A/2026`) + `GET /borrador` siguiente y SQL en PostgreSQL | Se incrementa `max(correlativo_anual)+1`, persiste `payload_informe`, `anio_informe` y `fecha_desde NULL` | Tras `99 A/2026`, `/borrador` sugirió `100 A/2026`; filas verificadas físicamente en PostgreSQL con `anio_informe=2026` y `fecha_desde NULL` | APROBADO | 15/12/2026 19:07 | - | feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46) |
| `CP-H46-API-06` | Regla anti-doble conteo FIBE H71 vs `reporte_terreno` e inclusión de casos sociales sin `incidente_id` (`AS-ALFA-04`) | Regla de Negocio / Integridad | Utils / E2E | Crítica | `ATP-2026-ALFA-01` (`INC-ALFA-01` con `AS-ALFA-01`, `AS-ALFA-04` `incidente_id=NULL`) y `utils.test.ts` | `GET /borrador?eventoAtpId=46000000-...0001` y `senapred-alfa37g.utils.test.ts` (`5/5`) | `AS-ALFA-01..03` reemplazan a `reporte_terreno` evitando doble conteo y suman `AS-ALFA-04` (`4` pers.) | `personasTotalSgrai = 33` (`11+7+4+4+7` sin duplicar reportes preliminares) y `utils.test.ts` (`5/5` en `53ms`) aprobado | APROBADO | 15/12/2026 19:06 | - | feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46) |
| `CP-H46-API-07` | Desagregación automática sexo (`H`/`M`) y edad (`Adultas >= 18` / `NNA < 18`) hacia las 10 categorías SENAPRED | Regla de Negocio / Datos | Utils / Schema / E2E | Crítica | Familias con `integrantes[]` en `AS-ALFA-01..05` y `rt4` (`Hogar 1` con sexo/edad y `Hogar 2` sin desglose) | `GET /borrador?eventoAtpId=46000000-...0001` y `extraerAfectacionInformeAlfa` en `utils.test.ts` | Distribuye exacto por fila/columna SENAPRED y separa `personasSinDesgloseSexoEdad` sin inventar géneros | `AFECTADAS=17` (`5/6/2/4`), `DAMNIFICADAS=11` (`3/4/2/2`), `EVACUADAS=2` (`0/1/1/0`), `personasDesagregadasAuto=30`, `personasSinDesgloseSexoEdad=3` | APROBADO | 15/12/2026 19:06 | - | feat(shared,incidentes,asistencia-social): agregar desglose de integrantes con sexo y edad en familias afectadas (H46) |
| `CP-H46-API-08` | Rechazo de peticiones sin autenticación JWT (`401 Unauthorized`) en los 3 endpoints (`GET /borrador`, `GET /alfa37g`, `POST /alfa37g`) | Seguridad / Auth | E2E / AuthGuard | Crítica | Peticiones anónimas contra servidor `localhost:3001` y `route.test.ts` | Llamados sin cabecera `Authorization` a `/borrador`, `GET /alfa37g` y `POST /alfa37g` | HTTP `401 Unauthorized` en los 3 endpoints | Los 3 endpoints retornaron HTTP `401`: `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}` | APROBADO | 15/12/2026 19:06 | - | feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46) |
| `CP-H46-API-09` | Control de acceso RBAC exigiendo `reportes:senapred:exportar` (`403 Forbidden` para `CALL_CENTER` y `ENCARGADO` — CA-6) | Seguridad / RBAC | E2E / AuthService | Crítica | Tokens de `callcenter@valdivia.cl` y `encargado@valdivia.cl` | `GET /borrador` (`CALL_CENTER`), `POST /alfa37g` (`ENCARGADO`) y `GET /alfa37g` (`ENCARGADO`) | HTTP `403 Forbidden` exigiendo `reportes:senapred:exportar` | Los 3 llamados retornaron HTTP `403 Forbidden`: `{"message":"No cuenta con el permiso requerido: reportes:senapred:exportar"}` | APROBADO | 15/12/2026 19:06 | 15/12/2026 19:08 | feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46) |
| `CP-H46-API-10` | Validaciones de entrada: `eventoAtpId` obligatorio, `formato=xlsx`, JSON malformado, `OTRO` sin texto, `fechaDesde > fechaHasta` y frontera `366`/`>366` días | Validación / Schema | E2E / Zod | Alta | JWT `SUPERVISOR` válido | Pruebas negativas (`400`) en `/borrador`, `GET` y `POST`, más rango `2026-01-01..2027-01-02` (`366` días) vs `2027-01-03` | HTTP `400 Bad Request` en inválidos y HTTP `200 OK` en exactamente `366` días | Todos los inválidos retornaron `400` con detalle en `errors` (`OTRO` validado en `route.test.ts` + JSON malformado en vivo); `366` días `200 OK` | APROBADO | 15/12/2026 19:06 | 15/12/2026 19:08 | feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46) |
| `CP-H46-API-11` | Manejo controlado de inexistencia de `eventoAtpId` o `delegacionId` en base de datos (`404 Not Found`) | Funcional / Negativa | E2E / Servicio | Alta | UUIDs válidos no registrados (`46000000-...0099` y `30000000-...0099`) | `GET /borrador` con `eventoAtpId` inexistente y `delegacionId` inexistente (`POST` cubierto en `route.test.ts`) | HTTP `404 Not Found` indicando la entidad inexistente | Ambos retornaron HTTP `404`: `"El Evento ATP '...' no existe en el sistema."` y `"La delegación municipal '...' no existe en el sistema."` | APROBADO | 15/12/2026 19:06 | - | feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46) |
| `CP-H46-API-12` | Estructura visual del PDF 1.4 A4 Landscape (1 página `842 x 595 pts`), logo SENAPRED (`DCTDecode`), 10 secciones y casilla `OTRO` | Funcional / Layout PDF | Generador PDF / Visual | Alta | PDFs generados (`1 A/2026` y `99 A/2026` con `OTRO`) | `pdfinfo`, `pdftotext -layout` y renderizado visual `pdftoppm -png -r 150` | 1 página A4 Landscape válida, logo SENAPRED renderizado, matriz 10x4 legible y casilla `OTRO` marcada | Verificado visualmente en PNGs: 1 pág. A4 Landscape (`842 x 595 pts`, PDF 1.4), logo nitido, Secciones 1–10 completas y `X` / `OTRO` alineados | APROBADO | 15/12/2026 19:07 | - | feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46) |
| `CP-H46-API-13` | Migración `101_informe_alfa_senapred_oficial.ts` (`\d auditoria_exportacion_reporte`) e idempotencia del fixture `npm run seed:h46` | Base de Datos / DDL / Seed | Migración / PostgreSQL | Crítica | PostgreSQL 16 operativo en puerto `5001` | `npm run db:migrate`, `\d auditoria_exportacion_reporte` y 2 ejecuciones seguidas de `npm run seed:h46` | Migraciones `100` y `101` aplicadas con nuevas columnas/índices y `seed:h46` idempotente sin duplicados | `100` y `101` aplicadas; `numero_informe`, `anio_informe`, `correlativo_anual`, `payload_informe` e índices creados; 2 corridas de `seed:h46` exitosas | APROBADO | 15/12/2026 19:04 | - | chore(seed): agregar fixture idempotente h46 para Informe ALFA oficial SENAPRED |
| `CP-H46-API-14` | Acceso del perfil `SUPERVISOR` a catálogos de apoyo (`GET /api/catalogos` y `GET /api/eventos-atp`) tras merge de HU-71 y HU-48 | Integración / RBAC | E2E / API REST | Media | Usuario `supervisor@valdivia.cl` autenticado | `GET /api/catalogos` y `GET /api/eventos-atp` con Bearer `SUPERVISOR` | HTTP `200 OK` en ambos endpoints | Ambos retornaron HTTP `200 OK` | APROBADO | 15/12/2026 19:08 | - | merge: rama 'develop' hacia feature/h46-exportar-reporte-senapred |
| `CP-H46-API-15` | Contrato OpenAPI 3.0 de los 3 endpoints H46 y nuevos esquemas (`TipoEventoSenapred`, `MatrizAfectacionPersonas`, `EmitirInformeAlfaBody`, `FormatoSenapred`) | Contrato / OpenAPI | E2E / OpenAPI | Alta | Servidor exponiendo `GET /openapi.json` (`0.14.0`) | `GET http://localhost:3001/openapi.json` + `src/app/openapi.json/__tests__/route.test.ts` | Rutas `borrador` GET y `alfa37g` GET/POST registradas con `BearerAuth`, respuestas y `FormatoSenapred.enum=["pdf","csv"]` | Verificado en especificación viva y en test automatizado `openapi.json/__tests__/route.test.ts` (`1/1` pass) | APROBADO | 15/12/2026 19:05 | - | feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46) |
| `CP-H46-API-16` | Ejecución completa de suites Vitest (global, filtrada H46 y dirigida), chequeo estático TypeScript (`tsc --noEmit`) y ESLint (`npm run lint`) | Automatización / Calidad Estática | Unit / Build / Lint | Alta | Rama `feature/h46-exportar-reporte-senapred` en último commit | `npm test`, `npm test -- -t "alfa37g\|ALFA\|Migración 100\|Migración 101"`, dirigida (8 archivos), `npx next typegen && npx tsc --noEmit && npm run lint` | `100%` tests pass, `0` errores TypeScript y `0` errores ESLint | Global `204/204` (`1800/1800` tests, `13.25s`), filtrada `7/7` (`24/24`, `197` omitidos, `14.78s`), dirigida `8/8` (`25/25`, `3.78s`), `tsc` `0`, `eslint` `0` | APROBADO | 15/12/2026 19:05 | - | feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46) |

---

## 4. Bloque TSV para Hoja de Cálculo

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H46-API-06	Validación de fecha calendario inexistente (2026-02-30) al enviar únicamente fechaDesde o únicamente fechaHasta (400 vs 500)	Validación / Borde	E2E / Schema / BD	Alta	JWT SUPERVISOR válido y Evento ATP ATP-2026-ALFA-01 (46000000-...0001)	GET .../borrador?eventoAtpId=46000000-...0001&fechaDesde=2026-02-30, ?fechaHasta=2026-02-30, GET /alfa37g?...&fechaDesde=2026-02-30 y POST /alfa37g con fechaDesde:"2026-02-30"	HTTP 400 Bad Request indicando que la fecha no corresponde a una fecha de calendario válida	Los 4 llamados omitieron validarRangoFechasSupervisor y retornaron HTTP 500 Internal Server Error (PostgreSQL DateTimeParseError 22008)	ABIERTO	15/12/2026 19:06	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H46-API-07	Rechazo de edad vacía (""), null o booleana en IntegranteFamiliaSchema y eliminación de nullable: true en OpenAPI	Validación / Contrato	E2E / Schema / OpenAPI	Alta	Caso AS-ALFA-04 (ASIGNADO) y JWT asistente.social@valdivia.cl	PATCH /api/eventos-atp/asistencia-social/46030000-...0004/fibe con integrantes:[{"sexo":"H","edad":""},{"sexo":"M","edad":null}] y GET /openapi.json	HTTP 400 Bad Request rechazando "" / null y IntegranteFamilia.properties.edad sin nullable: true	PATCH retornó HTTP 200 OK persistiendo edad: 0 (cantidadNinos: 2); GET /openapi.json expone "nullable": true en edad	ABIERTO	15/12/2026 19:06	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H46-API-08	Inclusión en Sección 7 (recursosInvolucrados) de insumos consumidos al 100% (cuadrilla_recurso.activo=false y materiales_consumidos) sin filtro de fechas	Integridad / Regla de Negocio	Repositorio / Utils / E2E	Alta	Evento ATP ATP-QA-CONS-100 con 10 Sacos Consumidos QA 100% consumidos al 100% (activo=false + materiales_consumidos)	GET /api/reportes/senapred/alfa37g/borrador?eventoAtpId=46990000-...0001 sin fechas vs &fechaDesde=2026-07-07&fechaHasta=2026-07-09	recursosInvolucrados incluye Sacos Consumidos QA 100% en ambos llamados	Sin fechas omite por completo Sacos Consumidos QA 100%; solo aparece al enviar simultáneamente fechaDesde y fechaHasta	ABIERTO	15/12/2026 19:07	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H46-API-09	Coherencia de personas_afectadas multifamiliar en PATCH .../fibe y validez de detallesEvaluacion en AS-ALFA-02 (MAYOR_NO_HABITABLE)	Integridad / Seed / E2E	Repositorio / Servicio / Seed	Alta	Fixture npm run seed:h46 (AS-ALFA-02 con 2 familias y 7 personas)	GET /api/eventos-atp/asistencia-social?busqueda=AS-ALFA-02 y PATCH .../46030000-...0002/fibe con 2 integrantes sin personasAfectadas	GET expone detallesEvaluacion con las 2 familias y PATCH conserva el total combinado de familias	GET retorna detallesEvaluacion: null (falla MAYOR_NO_HABITABLE en DetallesEvaluacionSocialSchema) y PATCH rebaja personasAfectadas de 7 a 2	ABIERTO	15/12/2026 19:06	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H46-API-01	Sincronización de rama con origin/develop, fusión sin conflictos (H62 en evento-atp.service.ts) y secuencia de migraciones (100 y 101)	Integración / GitFlow	Git / Migraciones / RBAC	Crítica	Rama feature/h46-exportar-reporte-senapred tras integrar develop (HU-71/HU-48)	git rev-list --left-right --count origin/develop...HEAD, git merge-tree --write-tree origin/develop HEAD, npm run db:migrate y GET /api/eventos-atp	0 commits detrás de develop, 0 conflictos y migraciones 100–101 aplicadas tras 099	Re-Test R2 OK: 0 commits atrás (0 atras / 28 adelante), merge-tree limpio (f408717d...), SUPERVISOR GET /api/eventos-atp 200 OK y migraciones 100/101 aplicadas	CORREGIDO	14/12/2026 11:04	15/12/2026 19:05	chore(git): integrar origin/develop en feature/h46; fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)
BUG-H46-API-02	Consolidación de materiales_consumidos (recursoId camelCase), cuadrilla_recurso agotados (con rango) y recuperacion_recurso.cantidad_consumida	Integridad / Regla de Negocio	Repositorio / Utils	Crítica	Query de recuperación y cuadrilla_recurso con rango en senapred-alfa37g.repository.ts	senapred-alfa37g.repository.test.ts y verificación en Ronda 1 (2026-06-15)	Extracción de cantidad_consumida y recursoId operativa	Corregido en Ronda 1 (14/12/2026) y test repository (4/4) verde en Ronda 2; omisión sin fechas escalada a BUG-H46-API-08	CORREGIDO	14/12/2026 11:08	14/12/2026 14:06	fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)
BUG-H46-API-03	Extracción sin familias[], respaldo en evaluacionPrioridadPrevia y precedencia cronológica creado_en entre reportes	Integridad / Regla de Negocio	Repositorio / Utils	Alta	senapred-alfa37g.repository.ts (orderBy creado_en desc) y senapred-alfa37g.utils.ts	Inspección de construirBorradorInformeAlfa y extraerAfectacionInformeAlfa más tests unitarios utils	Prevalece reporte cronológicamente más reciente y hereda evaluacionPrioridadPrevia	Re-Test R2 OK: Lógica cronológica por creado_en, herencia evaluacionPrioridadPrevia y familiasFallback preservadas (5/5 tests utils)	CORREGIDO	14/12/2026 11:08	15/12/2026 19:05	fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)
BUG-H46-API-04	Exclusión de misiones CANCELADA/RECHAZADA/PLANIFICADA, operativos CANCELADA y bajas lógicas eliminado_en	Regla de Negocio ICS	Repositorio / Utils	Alta	Filtros SQL en senapred-alfa37g.repository.ts y ESTADOS_MISION_DESPLEGADA	Inspección SQL y senapred-alfa37g.repository.test.ts (RECHAZADA excluida de cuadrilla_recurso)	Operativos cancelados, bajas lógicas y misiones rechazadas excluidas	Re-Test R2 OK: Filtros CANCELADA, eliminado_en is null y ESTADOS_MISION_DESPLEGADA preservados y verificados en tests de repositorio	CORREGIDO	14/12/2026 11:08	15/12/2026 19:05	fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)
BUG-H46-API-05	Contrato OpenAPI FormatoSenapred sin null en enum, CSV limpio y documentación completa de endpoints en docs/api/reporteria-y-analitica.md	Contrato / Docs / Salida	OpenAPI / CSV / Docs	Baja	GET /openapi.json, CSV oficial 10 secciones y docs/api/reporteria-y-analitica.md	curl -sS http://localhost:3001/openapi.json y revisión de docs/api/reporteria-y-analitica.md	FormatoSenapred.enum === ["pdf","csv"] y docs actualizados	Re-Test R2 OK: FormatoSenapred limpio (["pdf","csv"]), CSV sin fila duplicada y docs/api/reporteria-y-analitica.md documenta los 3 endpoints	CORREGIDO	14/12/2026 11:06	15/12/2026 19:05	fix(reporteria): resolver observaciones QA H46 (migracion 100, consumos, afectacion, filtros de despliegue y OpenAPI)
CP-H46-API-01	Consolidación de borrador editable (GET /api/reportes/senapred/alfa37g/borrador) con 10 secciones para ATP-2026-ALFA-01 y ATP-2026-ALFA-02	Funcional / Positiva	E2E / Endpoint	Crítica	Fixture seed:h46 y token Bearer SUPERVISOR	GET /api/reportes/senapred/alfa37g/borrador?eventoAtpId=46000000-...0001 y ?eventoAtpId=46000000-...0002	HTTP 200 OK prellenando secciones 1–10, correlativo 1 A/2026, tipoEvento y referenciaSgrai	HTTP 200 OK: ATP1 (METEOROLOGICO, AFECTADAS=17, DAMNIFICADAS=11, EVACUADAS=2, danoViviendas=6/2/1, personasTotal=33); ATP2 (REMOCION_EN_MASA, danoMayor=2)	APROBADO	15/12/2026 19:06	-	feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46)
CP-H46-API-02	Emisión oficial en PDF (POST /api/reportes/senapred/alfa37g) con datos editados y cabeceras oficiales (200 OK)	Funcional / Positiva	E2E / Endpoint	Crítica	Borrador de ATP-2026-ALFA-01 y token Bearer SUPERVISOR	POST /api/reportes/senapred/alfa37g con las 10 secciones editables y formato: "pdf"	HTTP 200 OK, application/pdf, Content-Disposition sanitizado, X-Reporte-Auditoria-Id y X-Reporte-Numero-Informe	HTTP 200 OK (34553 bytes), filename="informe-alfa-1-a-2026-atp-2026-alfa-01.pdf", X-Reporte-Numero-Informe: 1 A/2026, X-Reporte-Auditoria-Id UUID válido	APROBADO	15/12/2026 19:06	-	feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46)
CP-H46-API-03	Emisión en CSV UTF-8 con BOM, delimitador ;, 10 secciones completas y protección CSV Formula Injection (=SUM(A1))	Funcional / Seguridad	E2E / Generador CSV	Crítica	Payload ALFA en POST /api/reportes/senapred/alfa37g y suite generators.test.ts	POST /api/reportes/senapred/alfa37g con numeroInforme: "36 B/2026", decisiones: "=SUM(A1)", formato: "csv"	HTTP 200 OK, text/csv; charset=utf-8, BOM \uFEFF, secciones 1–10 y fórmula prefijada '=SUM(A1)	HTTP 200 OK, cabecera 36 B/2026, sección 6 emitida como '=SUM(A1), total matriz 8;11;5;6;30 y generators.test.ts (3/3) aprobado	APROBADO	15/12/2026 19:06	-	feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46)
CP-H46-API-04	Exportación directa por GET /api/reportes/senapred/alfa37g, acceso rol ADMIN en /borrador y filtrado por delegacionId (DEL_SUR)	Funcional / Filtros	E2E / API REST	Alta	Tokens SUPERVISOR y ADMIN, y DEL_SUR (30000000-...0002)	GET /alfa37g?eventoAtpId=ATP1&formato=pdf (SUPERVISOR), GET /borrador?eventoAtpId=ATP1&delegacionId=DEL_SUR (ADMIN)	HTTP 200 OK aislando incidentes/viviendas de DEL_SUR y emitiendo PDF directo con correlativo incremental	DEL_SUR: 200 OK (2 incidentes, 11 personas, 3 viviendas daño menor); GET /alfa37g: 200 OK (34555 bytes, 100 A/2026)	APROBADO	15/12/2026 19:06	-	feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46)
CP-H46-API-05	Auditoría persistente en auditoria_exportacion_reporte (correlativo anual secuencial, payload_informe y fechas nullables — CA-5)	Auditoría / BD	Repositorio / PostgreSQL	Crítica	Tabla auditoria_exportacion_reporte tras migración 101	Emisiones sucesivas (1 A/2026, 36 B/2026, 99 A/2026) + GET /borrador siguiente y SQL en PostgreSQL	Se incrementa max(correlativo_anual)+1, persiste payload_informe, anio_informe y fecha_desde NULL	Tras 99 A/2026, /borrador sugirió 100 A/2026; filas verificadas físicamente en PostgreSQL con anio_informe=2026 y fecha_desde NULL	APROBADO	15/12/2026 19:07	-	feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46)
CP-H46-API-06	Regla anti-doble conteo FIBE H71 vs reporte_terreno e inclusión de casos sociales sin incidente_id (AS-ALFA-04)	Regla de Negocio / Integridad	Utils / E2E	Crítica	ATP-2026-ALFA-01 (INC-ALFA-01 con AS-ALFA-01, AS-ALFA-04 incidente_id=NULL) y utils.test.ts	GET /borrador?eventoAtpId=46000000-...0001 y senapred-alfa37g.utils.test.ts (5/5)	AS-ALFA-01..03 reemplazan a reporte_terreno evitando doble conteo y suman AS-ALFA-04 (4 pers.)	personasTotalSgrai = 33 (11+7+4+4+7 sin duplicar reportes preliminares) y utils.test.ts (5/5 en 53ms) aprobado	APROBADO	15/12/2026 19:06	-	feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46)
CP-H46-API-07	Desagregación automática sexo (H/M) y edad (Adultas >= 18 / NNA < 18) hacia las 10 categorías SENAPRED	Regla de Negocio / Datos	Utils / Schema / E2E	Crítica	Familias con integrantes[] en AS-ALFA-01..05 y rt4 (Hogar 1 con sexo/edad y Hogar 2 sin desglose)	GET /borrador?eventoAtpId=46000000-...0001 y extraerAfectacionInformeAlfa en utils.test.ts	Distribuye exacto por fila/columna SENAPRED y separa personasSinDesgloseSexoEdad sin inventar géneros	AFECTADAS=17 (5/6/2/4), DAMNIFICADAS=11 (3/4/2/2), EVACUADAS=2 (0/1/1/0), personasDesagregadasAuto=30, personasSinDesgloseSexoEdad=3	APROBADO	15/12/2026 19:06	-	feat(shared,incidentes,asistencia-social): agregar desglose de integrantes con sexo y edad en familias afectadas (H46)
CP-H46-API-08	Rechazo de peticiones sin autenticación JWT (401 Unauthorized) en los 3 endpoints (GET /borrador, GET /alfa37g, POST /alfa37g)	Seguridad / Auth	E2E / AuthGuard	Crítica	Peticiones anónimas contra servidor localhost:3001 y route.test.ts	Llamados sin cabecera Authorization a /borrador, GET /alfa37g y POST /alfa37g	HTTP 401 Unauthorized en los 3 endpoints	Los 3 endpoints retornaron HTTP 401: {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}	APROBADO	15/12/2026 19:06	-	feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46)
CP-H46-API-09	Control de acceso RBAC exigiendo reportes:senapred:exportar (403 Forbidden para CALL_CENTER y ENCARGADO — CA-6)	Seguridad / RBAC	E2E / AuthService	Crítica	Tokens de callcenter@valdivia.cl y encargado@valdivia.cl	GET /borrador (CALL_CENTER), POST /alfa37g (ENCARGADO) y GET /alfa37g (ENCARGADO)	HTTP 403 Forbidden exigiendo reportes:senapred:exportar	Los 3 llamados retornaron HTTP 403 Forbidden: {"message":"No cuenta con el permiso requerido: reportes:senapred:exportar"}	APROBADO	15/12/2026 19:06	15/12/2026 19:08	feat(reporteria): implementar exportacion Informe Alfa 37G SENAPRED (PDF/CSV), migracion 096 RBAC/auditoria y OpenAPI (H46)
CP-H46-API-10	Validaciones de entrada: eventoAtpId obligatorio, formato=xlsx, JSON malformado, OTRO sin texto, fechaDesde > fechaHasta y frontera 366/>366 días	Validación / Schema	E2E / Zod	Alta	JWT SUPERVISOR válido	Pruebas negativas (400) en /borrador, GET y POST, más rango 2026-01-01..2027-01-02 (366 días) vs 2027-01-03	HTTP 400 Bad Request en inválidos y HTTP 200 OK en exactamente 366 días	Todos los inválidos retornaron 400 con detalle en errors (OTRO validado en route.test.ts + JSON malformado en vivo); 366 días 200 OK	APROBADO	15/12/2026 19:06	15/12/2026 19:08	feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46)
CP-H46-API-11	Manejo controlado de inexistencia de eventoAtpId o delegacionId en base de datos (404 Not Found)	Funcional / Negativa	E2E / Servicio	Alta	UUIDs válidos no registrados (46000000-...0099 y 30000000-...0099)	GET /borrador con eventoAtpId inexistente y delegacionId inexistente (POST cubierto en route.test.ts)	HTTP 404 Not Found indicando la entidad inexistente	Ambos retornaron HTTP 404: "El Evento ATP '...' no existe en el sistema." y "La delegación municipal '...' no existe en el sistema."	APROBADO	15/12/2026 19:06	-	feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46)
CP-H46-API-12	Estructura visual del PDF 1.4 A4 Landscape (1 página 842 x 595 pts), logo SENAPRED (DCTDecode), 10 secciones y casilla OTRO	Funcional / Layout PDF	Generador PDF / Visual	Alta	PDFs generados (1 A/2026 y 99 A/2026 con OTRO)	pdfinfo, pdftotext -layout y renderizado visual pdftoppm -png -r 150	1 página A4 Landscape válida, logo SENAPRED renderizado, matriz 10x4 legible y casilla OTRO marcada	Verificado visualmente en PNGs: 1 pág. A4 Landscape (842 x 595 pts, PDF 1.4), logo nitido, Secciones 1–10 completas y X / OTRO alineados	APROBADO	15/12/2026 19:07	-	feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46)
CP-H46-API-13	Migración 101_informe_alfa_senapred_oficial.ts (\d auditoria_exportacion_reporte) e idempotencia del fixture npm run seed:h46	Base de Datos / DDL / Seed	Migración / PostgreSQL	Crítica	PostgreSQL 16 operativo en puerto 5001	npm run db:migrate, \d auditoria_exportacion_reporte y 2 ejecuciones seguidas de npm run seed:h46	Migraciones 100 y 101 aplicadas con nuevas columnas/índices y seed:h46 idempotente sin duplicados	100 y 101 aplicadas; numero_informe, anio_informe, correlativo_anual, payload_informe e índices creados; 2 corridas de seed:h46 exitosas	APROBADO	15/12/2026 19:04	-	chore(seed): agregar fixture idempotente h46 para Informe ALFA oficial SENAPRED
CP-H46-API-14	Acceso del perfil SUPERVISOR a catálogos de apoyo (GET /api/catalogos y GET /api/eventos-atp) tras merge de HU-71 y HU-48	Integración / RBAC	E2E / API REST	Media	Usuario supervisor@valdivia.cl autenticado	GET /api/catalogos y GET /api/eventos-atp con Bearer SUPERVISOR	HTTP 200 OK en ambos endpoints	Ambos retornaron HTTP 200 OK	APROBADO	15/12/2026 19:08	-	merge: rama 'develop' hacia feature/h46-exportar-reporte-senapred
CP-H46-API-15	Contrato OpenAPI 3.0 de los 3 endpoints H46 y nuevos esquemas (TipoEventoSenapred, MatrizAfectacionPersonas, EmitirInformeAlfaBody, FormatoSenapred)	Contrato / OpenAPI	E2E / OpenAPI	Alta	Servidor exponiendo GET /openapi.json (0.14.0)	GET http://localhost:3001/openapi.json + src/app/openapi.json/__tests__/route.test.ts	Rutas borrador GET y alfa37g GET/POST registradas con BearerAuth, respuestas y FormatoSenapred.enum=["pdf","csv"]	Verificado en especificación viva y en test automatizado openapi.json/__tests__/route.test.ts (1/1 pass)	APROBADO	15/12/2026 19:05	-	feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46)
CP-H46-API-16	Ejecución completa de suites Vitest (global, filtrada H46 y dirigida), chequeo estático TypeScript (tsc --noEmit) y ESLint (npm run lint)	Automatización / Calidad Estática	Unit / Build / Lint	Alta	Rama feature/h46-exportar-reporte-senapred en último commit	npm test, npm test -- -t "alfa37g|ALFA|Migración 100|Migración 101", dirigida (8 archivos), npx next typegen && npx tsc --noEmit && npm run lint	100% tests pass, 0 errores TypeScript y 0 errores ESLint	Global 204/204 (1800/1800 tests, 13.25s), filtrada 7/7 (24/24, 197 omitidos, 14.78s), dirigida 8/8 (25/25, 3.78s), tsc 0, eslint 0	APROBADO	15/12/2026 19:05	-	feat(reporteria): adaptar Informe ALFA oficial SENAPRED 10 secciones vinculado a Evento ATP con logo y borrador editable (H46)
```

---

## 5. Guía de Ejecución Paso a Paso y Evidencias Replicables (Re-Test Ronda 2)

### 5.1. Integración GitFlow, Migración `101`, Seed `h46`, Vitest y Chequeo Estático

```bash
git rev-list --left-right --count origin/develop...HEAD
git merge-tree --write-tree origin/develop HEAD
npm run db:migrate
npm run seed:h46 && npm run seed:h46
npx vitest run \
  src/app/api/reportes/senapred/alfa37g/__tests__/route.test.ts \
  src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.generators.test.ts \
  src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.repository.test.ts \
  src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.service.test.ts \
  src/modules/reporteria-y-analitica/__tests__/senapred-alfa37g.utils.test.ts \
  src/lib/db/migrations/__tests__/100_supervisor_permiso_senapred_y_auditoria.test.ts \
  src/lib/db/migrations/__tests__/101_informe_alfa_senapred_oficial.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
npm test -- -t "alfa37g|ALFA|Migración 100|Migración 101"
npm test
npx next typegen && npx tsc --noEmit && npm run lint
```

**Evidencias reales obtenidas (`15/12/2026 19:04–19:05`):**
```text
# Sincronización GitFlow (origin/develop...HEAD):
0       28
# git merge-tree --write-tree origin/develop HEAD:
f408717d8fcfc0fcf7c0f6961d560c366d9f9629  (0 conflictos)

# Migraciones Kysely (npm run db:migrate):
[OK] Migración Kysely ejecutada con éxito: "100_supervisor_permiso_senapred_y_auditoria"
[OK] Migración Kysely ejecutada con éxito: "101_informe_alfa_senapred_oficial"

# Fixture H46 (npm run seed:h46 x2):
[OK] Fixture HU-46 sembrado: ATP-2026-ALFA-01, ATP-2026-ALFA-02, INC-ALFA-01..06, AS-ALFA-01..05, MIS-ALFA-V5 (idempotente)

# Vitest Dirigida (8 archivos):
 Test Files  8 passed (8) | Tests  25 passed (25) | Duration  3.78s

# Vitest Filtrada (-t "alfa37g|ALFA|Migración 100|Migración 101"):
 Test Files  7 passed | 197 skipped (204) | Tests  24 passed | 1776 skipped (1800) | Duration  14.78s

# Vitest Global (npm test):
 Test Files  204 passed (204) | Tests  1800 passed (1800) | Duration  13.25s

# TypeScript y ESLint:
npx next typegen && npx tsc --noEmit && npm run lint -> exit code 0 (0 errores)
```

---

### 5.2. Pruebas E2E en Vivo: Borrador, Emisión PDF/CSV, Seguridad y Validaciones

```bash
BASE="http://localhost:3001"
TOKEN_SUP=$(curl -sS -X POST "$BASE/api/seguridad/login" -H "Content-Type: application/json" \
  -d '{"identificador":"supervisor@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")
TOKEN_CC=$(curl -sS -X POST "$BASE/api/seguridad/login" -H "Content-Type: application/json" \
  -d '{"identificador":"callcenter@valdivia.cl","password":"Valdivia2026!"}' \
  | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.token)")
ATP1="46000000-0000-4000-8000-000000000001"

# 1. Consolidar borrador editable
curl -sS -H "Authorization: Bearer $TOKEN_SUP" "$BASE/api/reportes/senapred/alfa37g/borrador?eventoAtpId=$ATP1"

# 2. Emitir Informe ALFA oficial en PDF y CSV
curl -sS -D /tmp/post_pdf.hdr -H "Authorization: Bearer $TOKEN_SUP" -H "Content-Type: application/json" \
  -X POST "$BASE/api/reportes/senapred/alfa37g" -d @/tmp/post_pdf.json -o /tmp/informe_alfa.pdf
pdfinfo /tmp/informe_alfa.pdf

# 3. Exportación directa GET + RBAC 401/403
curl -sS -D /tmp/get_pdf.hdr -H "Authorization: Bearer $TOKEN_SUP" "$BASE/api/reportes/senapred/alfa37g?eventoAtpId=$ATP1&formato=pdf" -o /tmp/get_alfa.pdf
curl -sS -H "Authorization: Bearer $TOKEN_CC" -w "|HTTP:%{http_code}\n" "$BASE/api/reportes/senapred/alfa37g/borrador?eventoAtpId=$ATP1"
```

**Evidencias reales obtenidas (`15/12/2026 19:06–19:08`):**
```text
# GET /borrador?eventoAtpId=ATP-2026-ALFA-01:
numeroInformeSugerido: "1 A/2026", tipoEvento: "METEOROLOGICO", danoViviendas: { danoMenor: 6, danoMayor: 2, destruida: 1 }
afectacionPersonas: AFECTADAS={adultasH:5,adultasM:6,nnaH:2,nnaM:4,total:17}, DAMNIFICADAS={adultasH:3,adultasM:4,nnaH:2,nnaM:2,total:11}, EVACUADAS={adultasH:0,adultasM:1,nnaH:1,nnaM:0,total:2}
referenciaSgrai: { totalIncidentes: 5, casosAsistenciaSocial: 4, casosFibeRegistrados: 3, casosFibePendientes: 1, personasTotalSgrai: 33, personasDesagregadasAuto: 30, personasSinDesgloseSexoEdad: 3 }

# POST /api/reportes/senapred/alfa37g (PDF A4 Landscape):
HTTP/1.1 200 OK
content-type: application/pdf
content-disposition: attachment; filename="informe-alfa-1-a-2026-atp-2026-alfa-01.pdf"
content-length: 34553
x-reporte-numero-informe: 1 A/2026
pdfinfo -> Pages: 1 | Page size: 842 x 595 pts (A4) | PDF version: 1.4

# POST /api/reportes/senapred/alfa37g (CSV UTF-8 con Formula Injection):
6. DECISIONES (Acciones y soluciones inmediatas);'=SUM(A1)
TOTAL GENERAL;8;11;5;6;30

# RBAC 401/403:
Sin token en borrador / GET / POST -> HTTP 401
CALL_CENTER / ENCARGADO           -> HTTP 403 {"message":"No cuenta con el permiso requerido: reportes:senapred:exportar"}
```

---

### 5.3. Evidencia de Reproducción de Defectos Abiertos (`BUG-H46-API-06` a `BUG-H46-API-09`)

```bash
# BUG-H46-API-06: fechaDesde o fechaHasta individual inválida (2026-02-30) -> HTTP 500
curl -sS -H "Authorization: Bearer $TOKEN_SUP" -w "|HTTP:%{http_code}\n" \
  "$BASE/api/reportes/senapred/alfa37g/borrador?eventoAtpId=$ATP1&fechaDesde=2026-02-30"
curl -sS -H "Authorization: Bearer $TOKEN_SUP" -w "|HTTP:%{http_code}\n" \
  "$BASE/api/reportes/senapred/alfa37g?eventoAtpId=$ATP1&fechaDesde=2026-02-30"

# BUG-H46-API-07: IntegranteFamilia acepta edad="" y edad=null convirtiéndolas a edad=0
curl -sS -X PATCH -H "Authorization: Bearer $TOKEN_ASIS" -H "Content-Type: application/json" -w "\nHTTP:%{http_code}\n" \
  "$BASE/api/eventos-atp/asistencia-social/46030000-0000-4000-8000-000000000004/fibe" \
  -d '{"folioFibe":"FIBE-QA-COERCE-01","observacionesSociales":"Prueba coercion","integrantes":[{"sexo":"H","edad":""},{"sexo":"M","edad":null}]}'

# BUG-H46-API-08: Recurso agotado al 100% (activo=false) omitido sin fechas
curl -sS -H "Authorization: Bearer $TOKEN_SUP" \
  "$BASE/api/reportes/senapred/alfa37g/borrador?eventoAtpId=46990000-0000-4000-8000-000000000001"

# BUG-H46-API-09: AS-ALFA-02 detallesEvaluacion null + reducción destructiva personasAfectadas 7 -> 2
curl -sS -H "Authorization: Bearer $TOKEN_ASIS" "$BASE/api/eventos-atp/asistencia-social?busqueda=AS-ALFA-02"
curl -sS -X PATCH -H "Authorization: Bearer $TOKEN_ASIS" -H "Content-Type: application/json" -w "\nHTTP:%{http_code}\n" \
  "$BASE/api/eventos-atp/asistencia-social/46030000-0000-4000-8000-000000000002/fibe" \
  -d '{"folioFibe":"FIBE-ALFA-2026-002","observacionesSociales":"Multi-fam test","integrantes":[{"sexo":"H","edad":40},{"sexo":"M","edad":38}]}'
```

**Respuestas reales capturadas:**
```text
# BUG-H46-API-06:
{"message":"Error interno del servidor al consolidar el borrador del Informe ALFA."}|HTTP:500
{"message":"Error interno del servidor al generar el Informe ALFA oficial."}|HTTP:500

# BUG-H46-API-07:
{"message":"Ficha FIBE registrada exitosamente...", "data":{"personasAfectadas":2,"detallesEvaluacion":{"familias":[...,{"integrantes":[{"sexo":"H","edad":0},{"sexo":"M","edad":0}]}],"cantidadNinos":2}}}
HTTP:200

# BUG-H46-API-08:
Sin fechas -> "recursosInvolucrados": "Cuadrillas municipales operarias en terreno (Cuadrilla QA Consumo)."
Con fechas -> "recursosInvolucrados": "Cuadrillas municipales operarias en terreno (Cuadrilla QA Consumo), equipamiento y recursos: Sacos Consumidos QA 100%."

# BUG-H46-API-09:
GET AS-ALFA-02 -> {"codigo":"AS-ALFA-02","personasAfectadas":7,"familiasAfectadas":2,"nivelDanoVivienda":"MAYOR_NO_HABITABLE","detallesEvaluacion":null}
PATCH AS-ALFA-02 -> {"data":{"personasAfectadas":2,"familiasAfectadas":2,"detallesEvaluacion":null}} | HTTP:200
```

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio de Aceptación (HU-46) | Alcance Backend API (`sgrai-api`) | Casos de Prueba Asociados | Defectos Condicionantes | Estado Actual |
|---|---|---|---|---|
| **CA-1:** Formulario de 'Informe Alfa (SENAPRED)' en `/gestion/reportes` | Fuera de alcance directo de `sgrai-api` (vista frontend en `sgrai-web`, enlazada desde `docs/api/reporteria-y-analitica.md`) | `CP-H46-API-14` (catálogos soporte) | Ninguno en API | ⚪ **N/A (Frontend)** |
| **CA-2:** Selectores de Evento ATP, Delegación municipal y corte de Período | Esquemas `BorradorInformeAlfaQuerySchema` / `ExportarSenapredAlfa37gQuerySchema`, `404` ante UUID inexistente y catálogos `SUPERVISOR` | `CP-H46-API-01`, `CP-H46-API-04`, `CP-H46-API-10`, `CP-H46-API-11`, `CP-H46-API-14`, `BUG-H46-API-06` | `BUG-H46-API-06` (🔴 `500` en fecha individual inválida) | 🔴 **CONDICIONADO (`BUG-H46-API-06`)** |
| **CA-3:** Invocación a `GET|POST /api/reportes/senapred/alfa37g` y descarga PDF/CSV oficial SENAPRED | Route Handlers `/borrador` + `/alfa37g`, PDF 1 pág. A4 Landscape con logo SENAPRED, CSV 10 secciones y contrato OpenAPI | `CP-H46-API-02`, `CP-H46-API-03`, `CP-H46-API-12`, `CP-H46-API-15` | `BUG-H46-API-07` (`nullable: true` en OpenAPI `IntegranteFamilia.edad`) | 🟡 **PARCIAL (`BUG-H46-API-07`)** |
| **CA-4:** Consolidación de evento, afectación a personas (`Adultas`/`NNA` `H`/`M`), daño viviendas y recursos movilizados | Consolidación en `senapred-alfa37g.repository.ts`, `senapred-alfa37g.utils.ts`, `familia-afectada.schema.ts` y `asistencia-social` | `CP-H46-API-06`, `CP-H46-API-07`, `CP-H46-API-16`, `BUG-H46-API-07`, `BUG-H46-API-08`, `BUG-H46-API-09` | `BUG-H46-API-07`, `BUG-H46-API-08`, `BUG-H46-API-09` (🔴 Todos abiertos) | 🔴 **INCUMPLIDO (Requiere Fixes)** |
| **CA-5:** Registro de auditoría de cada exportación generada | Tabla `auditoria_exportacion_reporte` (migraciones `100` y `101`), correlativo anual, `payload_informe` y `X-Reporte-Auditoria-Id` | `CP-H46-API-05`, `CP-H46-API-13` | Ninguno | 🟢 **CUMPLIDO** |
| **CA-6:** Permiso RBAC `reportes:senapred:exportar` exigido por los endpoints y asignado al rol `SUPERVISOR` | Migración `100`, constante `PERMISO_REPORTES_SENAPRED_EXPORTAR`, `extraerUsuarioId` JWT y `verificarPermiso` | `CP-H46-API-08`, `CP-H46-API-09`, `BUG-H46-API-01` | Ninguno (`BUG-H46-API-01` corregido) | 🟢 **CUMPLIDO** |

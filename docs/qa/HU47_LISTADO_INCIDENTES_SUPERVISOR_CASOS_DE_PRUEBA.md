# Casos de Prueba (QA) — HU-47: Listado de Incidentes para Supervisor (Solo Lectura)

Documento de validación técnica y funcional de la historia **HU-47** (Issue #63) en el repositorio backend `sgrai-api`.

---

## 1. Ficha Técnica de la Historia de Usuario

| Parámetro | Detalle |
|---|---|
| **Proyecto** | Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) |
| **Módulo** | Incidentes / Seguridad (RBAC) |
| **Historia de Usuario (HU)** | HU-47: Consultar listado completo de incidentes comunales en vista de solo lectura (Supervisor) |
| **Issue Asociado** | #63 |
| **Rama Git** | `feature/H47-listado-incidentes-supervisor` |
| **Entorno de Pruebas** | Local (PostgreSQL 16 + PostGIS + Redis en Docker / Node.js v26 / Vitest v3.2.7) |
| **Fecha de Ejecución** | 06/12/2026 |
| **Estado Global** | 🟢 CERTIFICADO (Backend `sgrai-api`) |

---

## 2. Resumen Ejecutivo de Ejecución

| Métrica | Valor |
|---|:---:|
| Total Casos de Prueba Diseñados | 12 |
| Casos Aprobados (Passed) | 12 |
| Casos Fallidos (Failed) | 0 |
| Casos Bloqueados (Blocked) | 0 |
| **Porcentaje de Éxito (% Pass)** | **100%** |

---

## 3. Matriz Detallada de Casos de Prueba

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Params / Contexto) | Resultado Esperado | Resultado Obtenido | Estado |
|---|---|---|---|---|---|---|---|---|:---:|
| `CP-H47-API-01` | Migración `063_permiso_incidentes_leer` registra y asigna permiso a `ADMIN` y `SUPERVISOR` | Integración / BD | Migración | Crítica | BD PostgreSQL activa con esquema base | `npm run db:migrate` y test unitario `063_permiso_incidentes_leer.test.ts` | Permiso `incidentes:leer` creado y asignado idempotente a `ADMIN` y `SUPERVISOR`; `down()` revierte solo lo agregado | Aplicada con `[OK]` en PostgreSQL; `SELECT` confirma 2 asignaciones (`ADMIN`, `SUPERVISOR`); 2/2 tests unitarios en verde | ✅ APROBADO |
| `CP-H47-API-02` | Acceso autorizado de `SUPERVISOR` (`incidentes:leer`) a `GET /api/incidentes?vista=supervision` | Seguridad (RBAC) / Funcional | API / Route | Crítica | Rol `SUPERVISOR` con `incidentes:leer` (sin `incidentes:kanban`) | `GET /api/incidentes?vista=supervision&page=1&limit=20` | `200 OK` con `data` y `meta` estándar H34 (`total`, `page`, `limit`, `totalPages`, `hasNext`, `hasPrev`) | `200 OK`, contrato H34 validado en `route.test.ts` | ✅ APROBADO |
| `CP-H47-API-03` | Rechazo de acceso a rol sin `incidentes:leer` ni `incidentes:kanban` | Seguridad (RBAC) | API / Guard | Crítica | Usuario autenticado sin permisos de lectura de incidentes | `GET /api/incidentes` y `GET /api/incidentes/{id}` | `403 Forbidden` indicando ausencia de `incidentes:kanban, incidentes:leer` | `403 Forbidden` en listado y detalle | ✅ APROBADO |
| `CP-H47-API-04` | Bloqueo de acciones operativas/mutaciones para rol `SUPERVISOR` (Solo Lectura estricto) | Seguridad (RBAC) | API / Route | Crítica | Perfil `SUPERVISOR` con su set real de permisos de consulta | `POST /api/incidentes/manual`, `PATCH /api/incidentes/{id}/prioridad`, `PATCH /api/incidentes/{id}/tipologia`, `POST /api/misiones` | `403 Forbidden` en los 4 endpoints | `403 Forbidden` en los 4 endpoints (`supervisor-rbac.test.ts`: 4/4) | ✅ APROBADO |
| `CP-H47-API-05` | Filtrado multicriterio combinado y paginación en `GET /api/incidentes` | Funcional | Repositorio / Schema | Alta | Consulta Kysely en `vista=supervision` | `delegacionId`, `estado=EN_ATENCION`, `prioridad=ALTA`, `tipoAfectacion=Inundación`, `busqueda=50%_Picarte`, `page=2`, `limit=15` | Cláusulas SQL `AND` correctas, `LIMIT 15 OFFSET 15` y saneamiento de `%` y `_` | Parámetros `%50\%\_Picarte%`, `limit=15`, `offset=15` verificados (`incidente-kanban.repository.test.ts`) | ✅ APROBADO |
| `CP-H47-API-06` | Saneamiento de comodines `ILIKE` (`%`, `_`, `\`) según H34 §1.4 | Seguridad / Límite | Unitaria | Alta | Helper `sanearPatronBusqueda` | `"  100% Picarte_Sur\\A  "` | Retorna `"%100\\% Picarte\\_Sur\\\\A%"` | Resultado exacto verificado en Vitest | ✅ APROBADO |
| `CP-H47-API-07` | Ordenamiento de supervisión: activos por actividad (`EN_ATENCION` → `VERIFICANDO` → `REPORTADO`) antes de cerrados | Funcional | Repositorio | Alta | `vista=supervision` sin fechas explícitas | `page=1&limit=20&vista=supervision` | `ORDER BY CASE upper(estado) WHEN 'EN_ATENCION' THEN 1 WHEN 'VERIFICANDO' THEN 2 WHEN 'REPORTADO' THEN 3 ELSE 4 END ASC, creado_en DESC, id DESC` | Cláusula SQL y plan `EXPLAIN ANALYZE` (`0.174 ms`) validados | ✅ APROBADO |
| `CP-H47-API-08` | Ventana por defecto de 30 días para cerrados manteniendo activos siempre visibles | Funcional | Repositorio | Alta | `vista=supervision` sin `fechaDesde` ni `fechaHasta` | `vista=supervision` | Activos siempre incluidos (`NOT IN ('RESUELTO', 'NO_ABORDABLE')`), cerrados filtrados a últimos 30 días (`America/Santiago`) | Cláusula verificada en SQL y PostgreSQL real | ✅ APROBADO |
| `CP-H47-API-09` | Precedencia de rango explícito `fechaDesde`/`fechaHasta` y validaciones de borde (400) | Funcional / Límite | Schema / API | Media | `vista=supervision` con rango explícito | Rango válido (`2026-01-01`..`2026-03-31`); invertido (`2026-11-10`..`2026-11-01`); >366 días; fecha inválida (`2026-02-30`) | Rango válido reemplaza ventana de 30 días; inválidos responden `400 Bad Request` | 16/16 tests de esquema y validaciones 400 aprobados | ✅ APROBADO |
| `CP-H47-API-10` | Enmascaramiento automático de PII del informante en `GET /api/incidentes/{id}` para solo lectura | Seguridad / Privacidad | Servicio / Route | Crítica | Usuario con solo `incidentes:leer` (sin `incidentes:kanban` ni `ADMIN`) | Informante RUT `"12.345.678-k"`, teléfono `"+56987654321"`, Asterisk `"CALL-AST-901"` | `rut: "12.***.***-K"`, `telefono: "+56 9 **** 4321"`, `asteriskCallId: null`, `asteriskCallerPhone: null`; `nombre` preservado | Verificado en `incidente-kanban.service.test.ts` y `[id]/route.test.ts` | ✅ APROBADO |
| `CP-H47-API-11` | Regresión Kanban y visibilidad completa de PII para Encargado/Administrador | Regresión | Repositorio / Route | Crítica | Petición sin `vista` (o `vista=kanban`) y consulta de detalle con `incidentes:kanban` o `ADMIN` | `GET /api/incidentes` y `GET /api/incidentes/{id}` | Comportamiento del tablero Kanban intacto; PII sin enmascarar para Encargado y Admin | Verificado en suite completa (149 archivos / 1484 tests en verde) | ✅ APROBADO |
| `CP-H47-API-12` | Contrato OpenAPI (`/openapi.json`) publica los nuevos parámetros y descripciones RBAC | Contrato | Integración | Alta | Generador `generarOpenAPISpec()` | Inspección de `paths["/api/incidentes"]` y `paths["/api/incidentes/{id}"]` | Expone `vista`, `fechaDesde`, `fechaHasta` junto a los filtros H34 y documentación de `incidentes:leer` | Verificado mediante ejecución directa de `generarOpenAPISpec()` | ✅ APROBADO |

---

## 4. Evidencia Técnica de Ejecución

```bash
# 1. Migración aplicada contra PostgreSQL local
npm run db:migrate
# [OK] Migración Kysely ejecutada con éxito: "063_permiso_incidentes_leer"

# 2. Suite específica H47 y suite completa del backend
npx vitest run
# Test Files  149 passed (149)
# Tests      1484 passed (1484)
```

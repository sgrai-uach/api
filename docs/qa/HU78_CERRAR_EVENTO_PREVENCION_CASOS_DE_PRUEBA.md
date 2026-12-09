# Informe de Auditoría Técnica y Matriz de Casos de Prueba (QA): H78 — Cerrar Evento de Prevención (Backend API)

> **Documento Oficial de Aseguramiento de Calidad (QA) — Backend API**  
> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Dirección de Gestión de Riesgos de Desastres, Municipalidad de Valdivia.  
> **Módulo:** Eventos ATP / Prevención (`sgrai-api` — `POST /api/eventos-atp/prevencion/[id]/cerrar`).  
> **Historia de Usuario:** H78 — *"Como Encargado quiero declarar concluido un evento de prevención al terminar las faenas de mitigación en el punto crítico, para cerrar la misión preventiva en el sistema, liberar las cuadrillas y reintegrar herramientas al inventario disponible."*
> **Rama Git Evaluada:** `feature/H78-cerrar-evento-prevencion`  
> **Base:** `origin/develop`  
> **Issue:** [sgrai-uach/docs#90](https://github.com/sgrai-uach/docs/issues/90)  
> **Servicio Backend:** Next.js 16 Route Handlers + TypeScript + Kysely + PostgreSQL 16 + PostGIS + Zod + Socket.io + Redis + Vitest.

---

## 1. Alcance de la Verificación

| Artefacto | Ruta |
|---|---|
| Migración | `src/lib/db/migrations/101_evento_prevencion_cierre.ts` |
| Permiso RBAC | `prevencion:eventos:cerrar` en `src/modules/seguridad/permisos.constants.ts` |
| Esquemas Zod | `src/modules/eventos-atp/evento-prevencion.schema.ts` |
| Repositorio | `src/modules/eventos-atp/evento-prevencion.repository.ts` |
| Servicio | `src/modules/eventos-atp/evento-prevencion.service.ts` (`cerrarEventoPrevencionService`, `calcularRestitucionPrevencion`) |
| Route Handler | `src/app/api/eventos-atp/prevencion/[id]/cerrar/route.ts` |
| OpenAPI | `src/lib/openapi/index.ts` (`POST /api/eventos-atp/prevencion/{id}/cerrar`) |
| Pruebas | `src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.service.test.ts`, `src/app/api/eventos-atp/prevencion/[id]/cerrar/__tests__/route.test.ts`, `src/lib/db/migrations/__tests__/101_evento_prevencion_cierre.test.ts` |

### Transacción de cierre (resumen)

1. `SELECT ... FOR UPDATE` sobre `evento_prevencion` (serializa cierres y ediciones concurrentes).
2. Exige `estado = 'EN_EJECUCION'`, `activo = true` y `eliminado_en IS NULL`.
3. `SELECT ... FOR UPDATE` de `evento_prevencion_recurso` pendientes de devolución (`devuelto_en IS NULL`).
4. Bloqueo determinista de recursos por `id`.
5. Restitución:
   - Activo individual: `cantidad_en_uso -= asignada`, `estado` recalculado (`DISPONIBLE`/`BAJO_STOCK`/`ASIGNADO`), `cantidad_inventario` intacta.
   - Granel: `cantidad_en_uso -= asignada`, `cantidad_inventario -= consumida`, `estado` recalculado.
   - `cantidad_consumida`, `cantidad_devuelta`, `devuelto_en` persistidos por fila.
6. Cierre de misiones `PLANIFICADA|DESPACHADA|EN_CURSO` con `fecha_cierre` e hito `MITIGACION_CONCLUIDA`.
7. Liberación de patrulla y cuadrilla a `DISPONIBLE` solo si no tienen otras misiones activas; integrantes a `disponible`.
8. `evento_prevencion.estado = 'COMPLETADA'`, `observaciones_cierre`, `cerrado_por_id`, `fecha_cierre`.
9. Emisión WebSocket **después del commit**.

---

## 2. Matriz de Casos de Prueba

| ID | Categoría | Caso | Resultado Esperado | Automatizado en |
|---|---|---|---|---|
| CP-H78-API-01 | Migración | `up()` agrega auditoría de cierre e índice | `cerrado_por_id`, `observaciones_cierre`, `fecha_cierre`, `idx_evento_prevencion_cerrado_por` | `101_evento_prevencion_cierre.test.ts` |
| CP-H78-API-02 | Migración | `up()` agrega trazabilidad de restitución y constraints | `cantidad_consumida`, `cantidad_devuelta`, `devuelto_en`, `chk_evento_prevencion_recurso_consumida/devuelta` | `101_evento_prevencion_cierre.test.ts` |
| CP-H78-API-03 | RBAC | Permiso `prevencion:eventos:cerrar` creado y asignado | Asignado a Administrador y Encargado, idempotente (`ON CONFLICT DO NOTHING`) | `101_evento_prevencion_cierre.test.ts` |
| CP-H78-API-04 | Migración | `down()` revierte todo | Elimina permiso, rol_permiso, constraints, índice y columnas | `101_evento_prevencion_cierre.test.ts` |
| CP-H78-API-05 | Validación | Payload válido con consumos opcionales | `success = true`, `consumos` default `[]` | Service test (Zod) |
| CP-H78-API-06 | Validación | Resumen < 10 caracteres | `400 Bad Request` | Service + route test |
| CP-H78-API-07 | Validación | Recurso duplicado en `consumos` | `400` por `superRefine` | Service test (Zod) |
| CP-H78-API-08 | Validación | Consumo superior a lo asignado | `ConsumoInvalidoError` → `400` | Service test (cálculo puro) |
| CP-H78-API-09 | Validación | Consumo > 0 en activo individual | `ConsumoInvalidoError` → `400` | Service test (cálculo puro) |
| CP-H78-API-10 | Validación | Recurso ajeno al evento en `consumos` | `ConsumoInvalidoError` → `400` | Service test (cálculo puro) |
| CP-H78-API-11 | Cálculo | Recurso a granel omitido | Se asume consumido total (remanente 0) | Service test (cálculo puro) |
| CP-H78-API-12 | Cálculo | Múltiples filas del mismo recurso | Distribución proporcional de consumo/devolución por fila | Service test (cálculo puro) |
| CP-H78-API-13 | Cálculo | Activo individual omitido | Restitución íntegra (`cantidadDevuelta = asignada`) | Service test (cálculo puro) |
| CP-H78-API-14 | Servicio | Evento inexistente | `NotFoundError` → `404` | Service + route test |
| CP-H78-API-15 | Servicio | Estado distinto de `EN_EJECUCION` | `EventoPrevencionNoCerrableError` → `409` (PLANIFICADA, COMPLETADA, CANCELADA) | Service + route test |
| CP-H78-API-16 | Servicio | Evento desactivado (`activo = false`) | `EventoPrevencionNoCerrableError` → `409` | Service test |
| CP-H78-API-17 | Servicio | Cierre exitoso con recursos mixtos | Restitución granel (solo consumo descuenta inventario) + individual íntegro; misión `COMPLETADA`; patrulla y cuadrilla `DISPONIBLE`; `evento.estado = COMPLETADA` con auditoría | Service test |
| CP-H78-API-18 | Servicio | Unidad con otra misión activa | No se libera patrulla ni cuadrilla (`patrullaLiberada = null`, `cuadrillasLiberadas = []`) | Service test |
| CP-H78-API-19 | Servicio | Fallo de transacción | No emite sockets y propaga el error (rollback) | Service test |
| CP-H78-API-20 | WebSocket | Cierre con punto crítico | Emite `prevencion:actualizada` (`accion: CERRADA`), `punto_critico:actualizado`, `recurso:actualizado`, `patrulla:actualizada`, `cuadrilla:actualizada`, `mision:actualizada` post-commit | Service test |
| CP-H78-API-21 | Ruta | Sin sesión | `401` | Route test |
| CP-H78-API-22 | Ruta | Sin permiso `prevencion:eventos:cerrar` | `403` y verificación del permiso solicitado | Route test |
| CP-H78-API-23 | Ruta | UUID inválido / body no objeto | `400` | Route test |
| CP-H78-API-24 | Ruta | Error inesperado | `500` | Route test |
| CP-H78-API-25 | OpenAPI | Contrato expuesto | Path registrado con `BearerAuth`, 200/400/401/403/404/409/500 | `src/lib/openapi/index.ts` |
| CP-H78-API-26 | Regresión | Suite global API | `npm test` sin fallos; `tsc --noEmit`, `lint` y `build` limpios | CI / verificación local |

---

## 3. Eventos WebSocket Emitidos

| Evento | Salas | Cuándo |
|---|---|---|
| `prevencion:actualizada` | `sala:encargados`, `encargado`, `mapa` (+ `patrulla:<id>`, `sala:patrulla:<id>` si aplica) | Siempre, con `accion: "CERRADA"` y el evento `COMPLETADA` |
| `punto_critico:actualizado` | `SALAS_MAPA_OPERATIVO` (`encargado`, `supervisor`, `administrador`, `mapa`) | Solo si el evento tiene `punto_critico_id` |
| `recurso:actualizado` | `encargado`, `sala:encargados`, `supervisor`, `mapa` | Por cada recurso restituido |
| `patrulla:actualizada` | `encargado`, `sala:encargados`, `supervisor`, `mapa`, `patrulla:<id>` | Si se libera una patrulla |
| `cuadrilla:actualizada` | `operaciones`, `encargado`, `sala:encargados`, `supervisor`, `mapa` | Si se libera una cuadrilla |
| `mision:actualizada` | `encargado`, `sala:encargados`, `supervisor`, `mapa` (+ unidad) | Por cada misión cerrada |

---

## 4. Casos de Borde Verificados

- Cierre repetido del mismo evento: segundo intento → `409`.
- Evento sin misión ni recursos: cierra correctamente con `misionesCerradas = []` y `recursosRestituidos = []`.
- Evento con punto crítico nulo: no emite `punto_critico:actualizado`.
- Activo individual en mantención: se preserva `EN_MANTENCION` al recalcular estado.
- Recurso eliminado lógicamente entre asignación y cierre: la restitución actualiza el registro sin bloquear el cierre.
- Cuadrilla `NO_DISPONIBLE`: no se fuerza su liberación.

---

## 5. Trazabilidad de Automatización

```
npx vitest run \
  src/app/api/eventos-atp/prevencion/[id]/cerrar \
  src/modules/eventos-atp/__tests__/evento-prevencion.cerrar.service.test.ts \
  src/lib/db/migrations/__tests__/101_evento_prevencion_cierre.test.ts
```

Resultado esperado: **33 pruebas aprobadas** (10 ruta + 19 servicio + 4 migración).

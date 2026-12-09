# Casos de Prueba — H64: Editar Evento ATP

> **Módulo:** Administración y Gestión Territorial / Eventos ATP  
> **Endpoint:** `PATCH /api/eventos-atp/{id}`  
> **Permiso:** `eventos_atp:editar` o rol Administrador  
> **Rama de referencia:** `feature/h64-editar-evento-atp`  
> **Base:** `develop` con H62 integrado

---

## 1. Alcance

Validar la edición parcial/total de un Evento ATP, la sincronización de delegaciones, la transición explícita `ACTIVO → FINALIZADO`, la validación de la fecha real de término, la auditoría y la emisión WebSocket `evento_atp:actualizado`.

## 2. Casos de prueba

| ID | Caso | Precondición | Acción | Resultado esperado |
|---|---|---|---|---|
| CP-H64-API-01 | Edición parcial de datos | Evento `ACTIVO` | `PATCH` con `nombre` y `nivelAlerta` | `200`; campos actualizados y resto conservado |
| CP-H64-API-02 | Edición de fechas estimadas | Evento `ACTIVO` | `PATCH` con `fechaInicio` y `fechaTermino` válidas | `200`; fechas persistidas |
| CP-H64-API-03 | Reemplazo de delegaciones | Evento con delegación Norte | `PATCH` con `delegacionIds: [Sur]` | `200`; tabla puente queda solo con Sur |
| CP-H64-API-04 | Limpieza de delegaciones | Evento con delegaciones | `PATCH` con `delegacionIds: []` | `200`; alcance comunal centralizado |
| CP-H64-API-05 | Delegación inexistente | Evento `ACTIVO` | `PATCH` con UUID inexistente | `400`; no se actualiza nada |
| CP-H64-API-06 | Delegaciones duplicadas | Evento `ACTIVO` | `PATCH` con IDs repetidos | `400` |
| CP-H64-API-07 | Cierre oficial válido | Evento `ACTIVO` | `PATCH` con `estado: FINALIZADO` y `fechaTermino` real >= inicio | `200`; `estado = FINALIZADO` y fecha persistida |
| CP-H64-API-08 | Cierre sin fecha real | Evento `ACTIVO` | `PATCH` con `estado: FINALIZADO` sin `fechaTermino` | `400`; mensaje que exige fecha real |
| CP-H64-API-09 | Cierre con término anterior al inicio | Evento `ACTIVO` | `PATCH` con `estado: FINALIZADO` y fecha anterior | `400` |
| CP-H64-API-10 | Edición con término anterior al inicio | Evento `ACTIVO` | `PATCH` parcial con solo `fechaTermino` anterior | `400`; valida contra la fecha de inicio actual |
| CP-H64-API-11 | Edición de evento finalizado | Evento `FINALIZADO` | `PATCH` con `nombre` | `409` con código `EVENTO_ATP_NO_EDITABLE` |
| CP-H64-API-12 | Edición de evento cancelado | Evento `CANCELADO` | `PATCH` con `nivelAlerta` | `409` |
| CP-H64-API-13 | Estado CANCELADO en payload | Evento `ACTIVO` | `PATCH` con `estado: CANCELADO` | `400` |
| CP-H64-API-14 | Código inmutable | Evento `ACTIVO` | `PATCH` con `codigo` | `400` por campo no editable |
| CP-H64-API-15 | UUID inválido | — | `PATCH /api/eventos-atp/no-uuid` | `400` |
| CP-H64-API-16 | JSON inválido o cuerpo vacío | — | `PATCH` con JSON roto o `{}` | `400` |
| CP-H64-API-17 | Sin autenticación | — | `PATCH` sin `Authorization` | `401` |
| CP-H64-API-18 | Sin permiso | Usuario sin `eventos_atp:editar` | `PATCH` | `403` citando el permiso |
| CP-H64-API-19 | Evento inexistente | — | `PATCH` con UUID válido inexistente | `404` |
| CP-H64-API-20 | Auditoría de edición | Evento `ACTIVO` | `PATCH` exitoso | `actualizado_en = CURRENT_TIMESTAMP` y `actualizado_por_id = usuario.id` |
| CP-H64-API-21 | WebSocket de actualización | Evento `ACTIVO` | `PATCH` exitoso | `evento_atp:actualizado` a `admin`, `encargado`, `supervisor` y `mapa` |
| CP-H64-API-22 | Fallo de socket | Evento `ACTIVO` | `PATCH` exitoso con socket caído | `200`; la edición no se revierte |
| CP-H64-API-23 | Cierre conserva vínculos | Evento con entidades vinculadas | `PATCH` a `FINALIZADO` | Entidades mantienen `evento_atp_id`; H60 no permite nuevas vinculaciones |
| CP-H64-API-24 | Migración 100 idempotente | BD con migraciones previas | `npm run db:migrate` | Columna, índice y permiso creados sin error |

## 3. Comandos de verificación

```bash
npm run db:migrate
npx vitest run \
  src/lib/db/migrations/__tests__/100_evento_atp_edicion.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.schema.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-atp.edicion.repository.test.ts \
  "src/app/api/eventos-atp/[id]/__tests__/route.test.ts" \
  src/lib/socket/__tests__/evento-atp.test.ts
npm test
npx tsc --noEmit
npm run lint
npm run build
```

## 4. Consulta de auditoría sugerida

```sql
SELECT
  id,
  codigo,
  estado,
  fecha_termino,
  actualizado_en,
  actualizado_por_id
FROM evento_atp
WHERE id = '50000000-0000-4000-8000-000000000001';
```

## 5. Contrato relacionado

- OpenAPI: `GET /openapi.json` → `patch /api/eventos-atp/{id}`.
- Documentación: `api/docs/api/eventos-atp.md` sección 18.
- Migración: `100_evento_atp_edicion.ts`.

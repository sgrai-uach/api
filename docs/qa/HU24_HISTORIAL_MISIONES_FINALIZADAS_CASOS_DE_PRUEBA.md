# Casos de Prueba — HU-24: Historial de Misiones Finalizadas (API)

**Historia:** H24 (Issue #60)  
**Endpoint principal:** `GET /api/misiones?estado=COMPLETADA`  
**Permiso RBAC:** `misiones:leer`

## 1. Matriz de pruebas

| ID | Categoría | Caso | Entrada | Resultado esperado | Estado |
|---|---|---|---|---|---|
| CP-H24-API-01 | RBAC | Token ausente | `GET /api/misiones` sin `Authorization` | `401 Unauthorized` | Pendiente |
| CP-H24-API-02 | RBAC | Usuario sin permiso | Usuario sin `misiones:leer` | `403 Forbidden` con mensaje de permiso | Pendiente |
| CP-H24-API-03 | RBAC | Encargado autorizado | Usuario con `misiones:leer` | `200 OK` | Pendiente |
| CP-H24-API-04 | Listado | Filtro por estado | `estado=COMPLETADA` | Solo misiones `COMPLETADA` | Pendiente |
| CP-H24-API-05 | Paginación | H34 | `page=2&limit=10` | `meta` con total, página, límite y totalPages | Pendiente |
| CP-H24-API-06 | Fechas | Rango inclusivo | `fechaDesde=2026-11-01&fechaHasta=2026-11-30` | Filtra por `mision.fecha_cierre` en `America/Santiago` | Pendiente |
| CP-H24-API-07 | Fechas | Rango invertido | `fechaDesde=2026-11-30&fechaHasta=2026-11-01` | `400 Bad Request` | Pendiente |
| CP-H24-API-08 | Fechas | Rango > 366 días | `2025-01-01` a `2026-06-01` | `400 Bad Request` | Pendiente |
| CP-H24-API-09 | Orden | Cierre descendente | `ordenarPor=fechaCierre&orden=desc` | Orden por `fecha_cierre` con `NULLS LAST` | Pendiente |
| CP-H24-API-10 | Contrato | Evaluador | Misión con reporte final | `evaluadorId` y `evaluadorNombre` del último `reporte_terreno` | Pendiente |
| CP-H24-API-11 | Detalle | Informe íntegro | `GET /api/misiones/{id}` | `reportesTerreno[]` con resumen, acciones, personas, daños, observaciones y estado | Pendiente |
| CP-H24-API-12 | Detalle | Adjuntos | `GET /api/misiones/{id}` con evidencia | `adjuntos[]` vinculados al `reporte_terreno` | Pendiente |
| CP-H24-API-13 | Compatibilidad PWA | Consulta por unidad | `patrullaId=...` con `misiones:terreno:verificar` | `200 OK` sin exigir `misiones:leer` | Pendiente |
| CP-H24-API-14 | OpenAPI | Contrato | `GET /openapi.json` | Query `fechaDesde`, `fechaHasta`, `ordenarPor`; respuesta con evaluador; `403` documentado | Pendiente |

## 2. Pruebas automatizadas

```bash
cd api
npx vitest run \
  src/modules/misiones/__tests__/mision-listado.test.ts \
  src/modules/misiones/__tests__/mision-listado.repository.test.ts \
  src/modules/misiones/__tests__/mision.service.test.ts \
  src/app/api/misiones/__tests__/route.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
```

## 3. Verificación manual sugerida

```bash
TOKEN=$(curl -s -X POST http://localhost:3001/api/seguridad/login \
  -H 'Content-Type: application/json' \
  -d '{"identificador":"encargado@valdivia.cl","password":"Valdivia2026!"}' | jq -r '.token')

curl -s "http://localhost:3001/api/misiones?estado=COMPLETADA&ordenarPor=fechaCierre&orden=desc&page=1&limit=10" \
  -H "Authorization: Bearer $TOKEN" | jq
```

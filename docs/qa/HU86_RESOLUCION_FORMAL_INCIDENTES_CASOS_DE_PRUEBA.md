# Matriz de Casos de Prueba (QA): HU-86 — Resolución Formal de Incidentes como RESUELTO (Backend API)

> **Proyecto:** Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) — Municipalidad de Valdivia.  
> **Módulo:** Incidentes / Tablero Kanban (`sgrai-api` — `PATCH /api/incidentes/[id]`).  
> **Historia de Usuario:** HU-86 — Declarar formalmente un incidente como resuelto una vez atendida la emergencia.  
> **Rama Git Evaluada:** `feature/H86-resolucion-formal-de-incidentes-resueltos`.  
> **Stack Auditado:** Next.js 16 Route Handlers, TypeScript, Kysely, PostgreSQL 16, Zod, Socket.io, Redis y Vitest 3.2.7.  
> **Permiso RBAC:** `incidentes:kanban`.

---

## 1. Resumen Ejecutivo

La resolución formal se implementa mediante `PATCH /api/incidentes/{id}` con body `{ "estado": "RESUELTO" }`. El endpoint valida que el incidente esté en `EN_ATENCION`, que tenga al menos una misión táctica registrada y que todas las misiones estén en `COMPLETADA` o `CANCELADA`. Si no tiene misiones, responde `409 Conflict` con `INCIDENTE_SIN_MISIONES`; si existe una misión abierta, responde `409 Conflict` con `details.misionesAbiertas`. En caso exitoso, persiste `estado = 'RESUELTO'`, `fecha_cierre = CURRENT_TIMESTAMP` y emite `incidente:actualizado` con `nuevoEstado: 'RESUELTO'`.

| Métrica | Resultado |
|---|---|
| Casos automatizados de repositorio | 9/9 aprobados |
| Casos automatizados de servicio | 3/3 aprobados |
| Casos automatizados de route handler | 8/8 aprobados |
| Cobertura funcional | 200, 400, 401, 403, 404, 409 y WebSocket |
| Estado | APROBADO en suite local; verificación E2E pendiente de CI/CD |

---

## 2. Matriz de Casos de Prueba

| ID | Caso | Tipo | Precondición | Acción | Resultado Esperado | Estado |
|---|---|---|---|---|---|---|
| `CP-H86-API-01` | Rechazo sin autenticación | Seguridad | Sin token Bearer | `PATCH /api/incidentes/{id}` | `401 Unauthorized` | APROBADO |
| `CP-H86-API-02` | Rechazo sin permiso `incidentes:kanban` | RBAC | Usuario sin permiso | `PATCH /api/incidentes/{id}` | `403 Forbidden` | APROBADO |
| `CP-H86-API-03` | UUID inválido | Validación | Usuario autorizado | `PATCH /api/incidentes/no-uuid` | `400 Bad Request` | APROBADO |
| `CP-H86-API-04` | Body inválido | Validación | Usuario autorizado | `PATCH` con `{ estado: "EN_ATENCION" }` | `400 Bad Request` con `errors` | APROBADO |
| `CP-H86-API-05` | Incidente inexistente | Dominio | Usuario autorizado | `PATCH` sobre UUID no registrado | `404 Not Found` | APROBADO |
| `CP-H86-API-06` | Incidente ya `RESUELTO` | Dominio | Incidente terminal | `PATCH` con `{ estado: "RESUELTO" }` | `409 Conflict`, código `INCIDENTE_YA_RESUELTO` | APROBADO |
| `CP-H86-API-07` | Incidente `NO_ABORDABLE` | Dominio | Incidente terminal | `PATCH` con `{ estado: "RESUELTO" }` | `409 Conflict`, código `INCIDENTE_CERRADO_NO_ABORDABLE` | APROBADO |
| `CP-H86-API-08` | Incidente fuera de `EN_ATENCION` | Dominio | Incidente `VERIFICANDO` | `PATCH` con `{ estado: "RESUELTO" }` | `409 Conflict`, código `TRANSICION_INVALIDA` | APROBADO |
| `CP-H86-API-09` | Misión `EN_CURSO` | Regla ICS | Incidente `EN_ATENCION` con misión `EN_CURSO` | `PATCH` | `409 Conflict`, código `MISIONES_ABIERTAS`, `details.misionesAbiertas` | APROBADO |
| `CP-H86-API-10` | Misiones `PLANIFICADA` / `DESPACHADA` | Regla ICS | Incidente con misiones no cerradas | `PATCH` | `409 Conflict` y sin actualización | APROBADO |
| `CP-H86-API-11` | Todas las misiones `COMPLETADA` | Éxito | Incidente `EN_ATENCION`, misiones cerradas | `PATCH` | `200 OK`, `estado: 'RESUELTO'`, `fechaCierre` presente | APROBADO |
| `CP-H86-API-12` | Misiones `CANCELADA` | Éxito | Incidente `EN_ATENCION`, misiones canceladas | `PATCH` | `200 OK`, `estado: 'RESUELTO'` | APROBADO |
| `CP-H86-API-13` | Persistencia de `fecha_cierre` | Base de datos | Resolución exitosa | Consultar PostgreSQL | `fecha_cierre` no nula y `actualizado_en` actualizado | PENDIENTE E2E |
| `CP-H86-API-14` | Evento WebSocket | Tiempo real | Resolución exitosa | Observar Socket.io/Redis | `incidente:actualizado` con `nuevoEstado: 'RESUELTO'`, `fechaCierre` y salas `sala:encargados`, `encargado`, `mapa` | APROBADO en unitarias |
| `CP-H86-API-15` | Resolución concurrente | Concurrencia | Dos solicitudes simultáneas | `PATCH` en paralelo | Una responde `200` y la otra `409 Conflict` | PENDIENTE E2E |
| `CP-H86-API-16` | Incidente sin misiones tácticas | Regla de negocio | Incidente `EN_ATENCION` con `misiones = []` | `PATCH` con `{ estado: "RESUELTO" }` | `409 Conflict`, código `INCIDENTE_SIN_MISIONES`, sin actualización | APROBADO |

---

## 3. Comandos de Ejecución

```bash
cd api

# Pruebas directas de la resolución formal
npx vitest run \
  src/modules/incidentes/__tests__/resolucion-incidente.repository.test.ts \
  src/modules/incidentes/__tests__/resolucion-incidente.service.test.ts \
  src/app/api/incidentes/[id]/__tests__/route.test.ts

# Suite completa
npm test

# Análisis estático y tipos
npm run lint
npx tsc --noEmit
```

---

## 4. Ejemplos de Verificación Manual

### 4.1 Resolución exitosa

```bash
curl -i -X PATCH "http://localhost:3000/api/incidentes/{id}" \
  -H "Authorization: Bearer <token_encargado>" \
  -H "Content-Type: application/json" \
  -d '{"estado":"RESUELTO"}'
```

Resultado esperado: `200 OK` con `data.estado = 'RESUELTO'` y `data.fechaCierre` en ISO 8601.

### 4.2 Rechazo por misión abierta

```bash
curl -i -X PATCH "http://localhost:3000/api/incidentes/{id}" \
  -H "Authorization: Bearer <token_encargado>" \
  -H "Content-Type: application/json" \
  -d '{"estado":"RESUELTO"}'
```

Resultado esperado: `409 Conflict` con `codigo: 'MISIONES_ABIERTAS'` y `details.misionesAbiertas`.

### 4.3 Verificación en PostgreSQL

```sql
SELECT id, codigo, estado, fecha_cierre, actualizado_en
FROM incidente
WHERE id = '{id}';
```

Resultado esperado: `estado = 'RESUELTO'` y `fecha_cierre` no nula.

---

## 5. Criterios de Aceptación Backend

- [x] `PATCH /api/incidentes/{id}` requiere `incidentes:kanban`.
- [x] Solo permite la transición desde `EN_ATENCION`.
- [x] Exige al menos una misión táctica registrada.
- [x] Exige todas las misiones en `COMPLETADA` o `CANCELADA`.
- [x] Responde `409 Conflict` con misiones abiertas.
- [x] Persiste `estado = 'RESUELTO'` y `fecha_cierre = CURRENT_TIMESTAMP`.
- [x] Emite `incidente:actualizado` con `nuevoEstado: 'RESUELTO'`.
- [x] Documentado en `docs/api/incidentes.md` y `docs/api/misiones.md`.

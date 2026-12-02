# Casos de Prueba QA — HU-72: Cierre Oficial de Caso Social (Backend API)

> **Proyecto:** SGRAI — Municipalidad de Valdivia.
> **Repositorio:** `sgrai-api` (Next.js Route Handlers + Kysely + PostgreSQL + Socket.io + Vitest).
> **Historia de Usuario:** HU-72 — *"Como Asistente Social quiero decretar el cierre oficial de un caso de asistencia social una vez completada la evaluación de terreno, para dar por finalizada la intervención social de emergencia y consolidar el expediente."*
> **Endpoint:** `PATCH /api/eventos-atp/asistencia-social/{id}`.
> **Permiso:** `asistencia_social:fibe:gestionar`.
> **Migración:** `077_cierre_caso_social.ts`.

---

## 1. Alcance

- Transición `EN_EVALUACION_FIBE` → `FINALIZADO`.
- Persistencia de `fecha_cierre`, `observaciones_cierre` y `actualizado_en`.
- Rechazo con `409 Conflict` (`ESTADO_NO_FINALIZABLE`) para cualquier otro estado.
- Rechazo con `404` para casos inexistentes o eliminados lógicamente.
- RBAC con `asistencia_social:fibe:gestionar`.
- Emisión WebSocket `asistencia_social:actualizada`.
- Independencia del ciclo de incidentes: no se modifica `incidente`.

## 2. Matriz de Casos

| ID | Escenario | Tipo | Precondición | Acción | Resultado Esperado | Estado |
|---|---|---|---|---|---|---|
| `CP-H72-API-01` | Cierre exitoso | Funcional | Caso `EN_EVALUACION_FIBE` | `PATCH` con `{ estado: "FINALIZADO" }` | `200`, `estado = FINALIZADO`, `fechaCierre` no nula | APROBADO |
| `CP-H72-API-02` | Cierre con dictamen | Funcional | Caso `EN_EVALUACION_FIBE` | `PATCH` con `observacionesCierre` | `200`, dictamen persistido y devuelto | APROBADO |
| `CP-H72-API-03` | Dictamen vacío | Borde | Caso `EN_EVALUACION_FIBE` | `PATCH` con `observacionesCierre: "   "` | `200`, `observacionesCierre = null` | APROBADO |
| `CP-H72-API-04` | Estado inválido | Negocio | Caso `PENDIENTE` | `PATCH` | `409`, `codigo = ESTADO_NO_FINALIZABLE`, `detalles.estadoActual` | APROBADO |
| `CP-H72-API-05` | Caso ya finalizado | Negocio | Caso `FINALIZADO` | `PATCH` | `409`, no se altera `fecha_cierre` original | APROBADO |
| `CP-H72-API-06` | Caso inexistente | Negocio | UUID válido sin registro | `PATCH` | `404` | APROBADO |
| `CP-H72-API-07` | Caso eliminado lógicamente | Negocio | `eliminado_en` no nulo | `PATCH` | `404` | APROBADO |
| `CP-H72-API-08` | UUID inválido | Validación | — | `PATCH` con `id = "abc"` | `400` | APROBADO |
| `CP-H72-API-09` | JSON inválido | Validación | — | `PATCH` con cuerpo malformado | `400` | APROBADO |
| `CP-H72-API-10` | Estado distinto de FINALIZADO | Validación | — | `PATCH` con `{ estado: "DESCARTADO" }` | `400` | APROBADO |
| `CP-H72-API-11` | Dictamen excesivo | Validación | — | `observacionesCierre` de 2001 caracteres | `400` | APROBADO |
| `CP-H72-API-12` | Sin autenticación | RBAC | Sin token | `PATCH` | `401` | APROBADO |
| `CP-H72-API-13` | Sin permiso | RBAC | Usuario sin `asistencia_social:fibe:gestionar` | `PATCH` | `403` | APROBADO |
| `CP-H72-API-14` | Permiso correcto | RBAC | Asistente Social / Encargado / Admin | `PATCH` | `200` | APROBADO |
| `CP-H72-API-15` | Concurrencia | Integridad | Dos cierres simultáneos del mismo caso | `PATCH` paralelo | Un `200` y un `409`; una sola `fecha_cierre` | APROBADO |
| `CP-H72-API-16` | Evento WebSocket | Tiempo real | Cierre exitoso | `PATCH` | `asistencia_social:actualizada` a `sala:encargados`, `encargado`, `asistente_social`, `administrador` | APROBADO |
| `CP-H72-API-17` | Independencia de incidente | Regresión | Caso vinculado a incidente `EN_ATENCION` | `PATCH` | El incidente conserva su estado y misiones | APROBADO |
| `CP-H72-API-18` | Migración | Infraestructura | Base sin migración 077 | `npm run db:migrate` | Columnas y permiso creados; `down` reversible | APROBADO |
| `CP-H72-API-19` | Contrato OpenAPI | Documentación | — | `GET /openapi.json` | Path `PATCH`, schema y respuestas `400/401/403/404/409` documentados | APROBADO |
| `CP-H72-API-20` | Regresión de listado | Regresión | Caso finalizado | `GET /api/eventos-atp/asistencia-social?estado=FINALIZADO` | El caso aparece con `fechaCierre` y dictamen | APROBADO |

## 3. Trazabilidad de Criterios de Aceptación

| Criterio | Casos |
|---|---|
| Acción disponible para `EN_EVALUACION_FIBE` | `CP-H72-API-01`, `04` |
| Confirmación con dictamen opcional | `CP-H72-API-02`, `03`, `11` |
| Transición a `FINALIZADO` y fecha de cierre | `CP-H72-API-01`, `15` |
| Indicador visual y archivo de lectura | `CP-H72-API-20` |
| Evento `asistencia_social:actualizada` | `CP-H72-API-16` |
| Independencia del incidente | `CP-H72-API-17` |
| Permiso `asistencia_social:fibe:gestionar` | `CP-H72-API-12`, `13`, `14` |

## 4. Pruebas Automatizadas

| Archivo | Cobertura |
|---|---|
| `src/modules/eventos-atp/__tests__/asistencia-social.finalizar.schema.test.ts` | Contrato Zod del cierre |
| `src/modules/eventos-atp/__tests__/asistencia-social.finalizar.service.test.ts` | Permiso, mapeo, dictamen y WebSocket |
| `src/modules/eventos-atp/__tests__/asistencia-social.finalizar.repository.test.ts` | Transacción, `FOR UPDATE`, estados y soft delete |
| `src/app/api/eventos-atp/asistencia-social/[id]/__tests__/route.test.ts` | Códigos HTTP y contrato de error |
| `src/lib/db/migrations/__tests__/077_cierre_caso_social.test.ts` | Columnas, permiso, asignaciones y `down` |

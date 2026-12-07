# Auditoría QA y Casos de Prueba — HU-23: Timeline Vertical Cronológico de Hitos de Misión

> **Historia de Usuario:** HU-23 — Línea de tiempo vertical de hitos en curso (`Issue #26`)  
> **Módulo:** Misiones / Tiempo Real (`Socket.io` + Redis Pub/Sub) / Base de Datos (`Kysely`)  
> **Endpoint Auditado:** `GET /api/misiones/{id}/hitos`  
> **Evento WebSocket:** `mision:hito_registrado`  
> **Rama Auditada:** `feature/h23-timeline-mision-hitos`  
> **Rama Base Comparada:** `origin/develop`  
> **Responsable de Desarrollo:** `@DsAlenRupailaf`  
> **Auditor QA:** Ingeniería de Aseguramiento de Calidad (QA Lead)  
> **Fecha de Ejecución Inicial:** 06/12/2026 23:26 (`America/Santiago`)  
> **Fecha de Re-Test:** 06/12/2026 23:43 (`America/Santiago`)  
> **Dictamen de Auditoría:** **APROBADO (Re-Test Exitoso)** — Los **3 defectos detectados** durante la auditoría inicial (`BUG-H23-API-01`, `BUG-H23-API-02` y `BUG-H23-API-03`) fueron corregidos y verificados positivamente mediante fusión limpia con `origin/develop`, chequeo estricto `tsc --noEmit` (`0` errores), `ESLint` limpio, **151 archivos / 1491 pruebas Vitest aprobadas** y pruebas funcionales en vivo contra PostgreSQL, REST API y Socket.io.

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se realizó una auditoría forense integral y su correspondiente ciclo de Re-Test sobre la rama `feature/h23-timeline-mision-hitos`, validando compilación TypeScript (`next typegen` + `tsc --noEmit`), análisis estático (`ESLint`), pruebas unitarias e integración (`Vitest`), comportamiento transaccional y de índices en PostgreSQL 16 + PostGIS (`localhost:5001/sgrai`), especificación OpenAPI 3.0, respuestas HTTP reales (`http://127.0.0.1:3001`) y control de acceso en tiempo real mediante Socket.io + Redis Pub/Sub.

### Ciclo de Auditoría y Subsanación Ejecutado
1. **Integración con `origin/develop` y Cobertura Transversal de `mision:hito_registrado` (`BUG-H23-API-01` — Resuelto):**
   - La auditoría inicial detectó **10 conflictos de fusión** al comparar contra `origin/develop` y la ausencia de emisión `mision:hito_registrado` en los flujos recientemente fusionados en `develop` (`HU-68`, `HU-25`, `HU-75` y compatibilidad de patrulla opcional en `HU-33`).
   - Se completó la fusión de `origin/develop` sin pérdida de reglas de negocio, manteniendo `patrullaId` opcional en prevención (`crearEventoPrevencionService`), integrando `emitirMisionHitoRegistrado` en `cerrarMisionCuadrillaService` (`MISION_COMPLETADA`, HU-68), `reportarCierreRecuperacionService` (`REPORTE_CIERRE_RECUPERACION`, HU-75), `cerrarRecuperacionService` (`OPERATIVO_CONCLUIDO`, HU-75), `asignarRecursosPrevencionService` (`DESPACHADA`, HU-33) y `derivarIncidenteAAsistenciaSocialService` (`DERIVACION_ASISTENCIA_SOCIAL`, HU-25).
2. **Catálogo Canónico y Etiquetado Institucional en Español (`BUG-H23-API-02` — Resuelto):**
   - La auditoría inicial detectó en vivo etiquetas sin tildes (`"Patrulla En Transito"`, `"Evaluacion Completada"`).
   - Se ampliaron `HITO_MISION_CODIGOS` y `ETIQUETAS_HITO_MISION` en `src/modules/misiones/mision-hito.schema.ts` incorporando `PATRULLA_EN_TRANSITO`, `EVALUACION_COMPLETADA`, `REPORTE_EMITIDO`, `EVALUACION_FINALIZADA`, `REPORTE_TERRENO_REGISTRADO`, `MISION_COMPLETADA`, `DERIVACION_ASISTENCIA_SOCIAL`, `REPORTE_CIERRE_RECUPERACION`, `OPERATIVO_CONCLUIDO` y `PLANIFICACION`, además de evitar la capitalización indebida de preposiciones en códigos futuros. Verificado en vivo devolviendo `"Patrulla en Tránsito"` y `"Evaluación Completada"`.
3. **Control RBAC en Suscripción a Salas Socket.io (`BUG-H23-API-03` — Resuelto):**
   - La auditoría inicial comprobó que un token `CALL_CENTER` bloqueado con `HTTP 403` en REST obtenía `{"ok":true}` al ejecutar `join` sobre `mision:{id}`, `encargado` y `administrador` en Socket.io.
   - Se implementó `verificarAutorizacionSala` en `src/lib/socket/telemetria.handler.ts`, validando `PERMISO_LEER_MISION` (`misiones:leer`) mediante `verificarPermiso` (con respaldo en rol firmado JWT ante entornos unitarios sin BD) para `mision:{id}`, además de restringir `encargado`/`sala:encargados`/`supervisor` al Centro de Mando y `admin`/`administrador` al perfil Administrador. Verificado en vivo rechazando a `CALL_CENTER` y `BRIGADISTA` y autorizando a `ENCARGADO` y `ADMIN`.
4. **Estabilidad Técnica y Regresiva Final:**
   - `npx next typegen && npx tsc --noEmit`: `0` errores.
   - `npm run lint`: salida `0` sin errores.
   - `npm test`: **151/151 archivos aprobados (`1491/1491` pruebas en `10.13s`)**.

---

## 2. Registro Técnico de Defectos

| ID Defecto | Severidad | Componente / Archivo Afectado | Descripción Técnica del Fallo | Solución Implementada y Verificada en Re-Test | Estado |
|---|---|---|---|---|---|
| **BUG-H23-API-01** | **Crítica** | `evento-prevencion.service.ts`, `evento-prevencion.repository.ts`, `recuperacion.service.ts`, `recuperacion.repository.ts`, `mision.service.ts`, `mision.schema.ts`, `asistencia-social.service.ts`, `asistencia-social.repository.ts`, `docs/api/misiones.md` | Al comparar contra `origin/develop` surgieron **10 conflictos de fusión**; `crearEventoPrevencionService` asumía patrulla obligatoria (rompiendo HU-33) y los flujos mergeados en `develop` (`HU-68`, `HU-25`, `HU-75`) persistían hitos en `mision_hito` sin emitir `mision:hito_registrado`. | Se fusionó `origin/develop` conservando `patrullaId` opcional en prevención (HU-33) e integrando `emitirMisionHitoRegistrado` en `cerrarMisionCuadrillaService`, `reportarCierreRecuperacionService`, `cerrarRecuperacionService`, `asignarRecursosPrevencionService` y `derivarIncidenteAAsistenciaSocialService` (incluyendo `latitud`/`longitud`). | **RESUELTO** |
| **BUG-H23-API-02** | **Media** | `src/modules/misiones/mision-hito.schema.ts`, `src/modules/misiones/__tests__/mision-hito.service.test.ts`, `docs/database/README.md` | Códigos reales presentes en BD, semillas y `origin/develop` (`PATRULLA_EN_TRANSITO`, `EVALUACION_COMPLETADA`, `MISION_COMPLETADA`, `DERIVACION_ASISTENCIA_SOCIAL`, `REPORTE_CIERRE_RECUPERACION`, `OPERATIVO_CONCLUIDO`, `PLANIFICACION`) faltaban en `ETIQUETAS_HITO_MISION`, retornando en vivo `"Patrulla En Transito"` y `"Evaluacion Completada"` sin tildes. | Se registraron todos los códigos canónicos con ortografía institucional española en `HITO_MISION_CODIGOS` y `ETIQUETAS_HITO_MISION` y se respetaron conectores en minúscula en el formateo de respaldo. Re-test en vivo sobre `:3001` devolvió `"Patrulla en Tránsito"` y `"Evaluación Completada"`. | **RESUELTO** |
| **BUG-H23-API-03** | **Media** | `src/lib/socket/telemetria.handler.ts`, `src/lib/socket/__tests__/mision-hito.test.ts`, `docs/api/misiones.md` | `manejarIngresoSala` solo comprobaba `!socket.data.userId`, permitiendo que un usuario autenticado sin `misiones:leer` (ej. `CALL_CENTER`) recibiera `{"ok":true}` al unirse a `mision:{id}`, `encargado` o `administrador` y capturara eventos `mision:hito_registrado`. | Se incorporó `verificarAutorizacionSala` validando permiso `misiones:leer` en `mision:{id}` y control por rol en salas de Centro de Mando/Administrador. Re-test en vivo rechazó a `CALL_CENTER` y `BRIGADISTA` y permitió a `ENCARGADO` y `ADMIN`. | **RESUELTO** |

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **BUG-H23-API-01** | Compatibilidad de fusión con `origin/develop` y cobertura en tiempo real de hitos HU-68 / HU-25 / HU-75 / HU-33 | Regresión / Integración | Repositorio / Servicios | Crítica | Rama `feature/h23-timeline-mision-hitos` integrada con `origin/develop` | Ejecución de pruebas unitarias de `cerrarMisionCuadrillaService`, `reportarCierreRecuperacionService`, `cerrarRecuperacionService`, `derivarIncidenteAAsistenciaSocialService` y prevención sin/con patrulla + `npm test` | Fusión limpia sin conflictos y emisión de `mision:hito_registrado` tras cada operación táctica integrada en `develop` | Inicialmente `exit 1` con 10 conflictos. **[Re-Test 06/12/2026 23:43]**: Conflictos resueltos; flujos HU-68, HU-75, HU-25 y HU-33 cubiertos y verificados (`12/12` suites específicas y `151/151` suites globales aprobadas) | **APROBADO** | 06/12/2026 23:26 | 06/12/2026 23:43 | merge: integrar origin/develop en H23 y corregir BUG-H23-API-01, BUG-H23-API-02 y BUG-H23-API-03 |
| **BUG-H23-API-02** | Proyección ortográfica correcta de etiquetas en español para códigos de hitos reales en BD y `origin/develop` | Funcional / Contrato | API / Schema | Media | Misiones reales con hitos `PATRULLA_EN_TRANSITO` (`d1e10000-...-0001`) y `EVALUACION_COMPLETADA` (`d1e10000-...-0005`) en PostgreSQL | `GET /api/misiones/d1e10000-0000-4000-8000-000000000001/hitos` y `GET /api/misiones/d1e10000-0000-4000-8000-000000000005/hitos` (`Bearer <JWT_SUPERVISOR>`) | `etiqueta` institucional con tildes y preposiciones correctas (`"Patrulla en Tránsito"`, `"Evaluación Completada"`, `"Misión Completada"`) | Inicialmente `"Patrulla En Transito"` y `"Evaluacion Completada"`. **[Re-Test 06/12/2026 23:43]**: HTTP `200 OK` retorna `"Patrulla en Tránsito"` y `"Evaluación Completada"` exactamente | **APROBADO** | 06/12/2026 23:26 | 06/12/2026 23:43 | merge: integrar origin/develop en H23 y corregir BUG-H23-API-01, BUG-H23-API-02 y BUG-H23-API-03 |
| **BUG-H23-API-03** | Bloqueo RBAC de suscripción WebSocket a `mision:{id}` y salas de Centro de Mando para roles sin `misiones:leer` | Seguridad / RBAC | Socket.io | Media | Servidor Socket.io con middleware JWT y `verificarAutorizacionSala`; tokens de `CALL_CENTER`, `BRIGADISTA`, `ENCARGADO` y `ADMIN` | WebSocket `join` hacia `"mision:f3800000-0000-4000-8000-000000000002"`, `"encargado"`, `"administrador"` y `"call-center"` | Rechazo `{ ok: false }` a `CALL_CENTER`/`BRIGADISTA` en `mision:{id}` y Centro de Mando; aceptación `{ ok: true }` a roles autorizados | Inicialmente `CALL_CENTER` obtenía `{"ok":true}`. **[Re-Test 06/12/2026 23:43]**: `CALL_CENTER` y `BRIGADISTA` rechazados (`No cuenta con el permiso requerido: misiones:leer`); `ENCARGADO` aceptado en `mision:{id}`/`encargado` y rechazado en `administrador`; `ADMIN` aceptado en todas | **APROBADO** | 06/12/2026 23:26 | 06/12/2026 23:43 | merge: integrar origin/develop en H23 y corregir BUG-H23-API-01, BUG-H23-API-02 y BUG-H23-API-03 |
| **CP-H23-API-01** | Creación y reversión idempotente del índice compuesto cronológico `idx_mision_hito_mision_creado_id` | Migración / BD | Base de Datos | Alta | Migración `062_mision_hito_indice_compuesto.ts` y Kysely query compiler en pruebas | Ejecución unitaria `up(db)` y `down(db)` + verificación `pg_indexes` en PostgreSQL | SQL emite `CREATE INDEX IF NOT EXISTS idx_mision_hito_mision_creado_id ON mision_hito (mision_id, creado_en ASC, id ASC)` y `DROP INDEX IF EXISTS` en `down` | SQL generado y estructura en índice vivo verificados en PostgreSQL (`btree (mision_id, creado_en, id)`) | **APROBADO** | 06/12/2026 23:26 | - | perf(db): agregar indice compuesto cronologico en mision_hito (H23) |
| **CP-H23-API-02** | Rechazo por ausencia de token Bearer JWT en `GET /api/misiones/{id}/hitos` | Seguridad / Auth | HTTP / Route | Crítica | Servidor API activo en `127.0.0.1:3001` | `GET /api/misiones/f3800000-0000-4000-8000-000000000002/hitos` sin cabecera `Authorization` | Respuesta `401 Unauthorized` indicando obligatoriedad de cabecera `Authorization: Bearer` | HTTP `401` con `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}` | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23) |
| **CP-H23-API-03** | Exigencia estricta del permiso RBAC `misiones:leer` en `GET /api/misiones/{id}/hitos` (CA-7) | Seguridad / RBAC | HTTP / Route | Crítica | Usuarios activos `CALL_CENTER` y `BRIGADISTA` sin `misiones:leer` | `GET /api/misiones/f3800000-0000-4000-8000-000000000002/hitos` con header `Authorization: Bearer <JWT_CALL_CENTER>` y `<JWT_BRIGADISTA>` | Respuesta `403 Forbidden` en ambos roles no autorizados | Ambos retornaron HTTP `403` con `{"message":"No cuenta con el permiso requerido: misiones:leer"}` | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23) |
| **CP-H23-API-04** | Validación de parámetro de ruta `id` no UUID en `GET /api/misiones/{id}/hitos` | Validación / Contrato | HTTP / Route | Media | Sesión JWT válida con rol `ENCARGADO` | `GET /api/misiones/no-es-uuid/hitos` + `Bearer <JWT_ENCARGADO>` | Respuesta `400 Bad Request` con detalle del campo `id` inválido | HTTP `400` con `errors: [{"campo":"id","mensaje":"El identificador de la misión debe ser un UUID válido."}]` | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23) |
| **CP-H23-API-05** | Respuesta `404 Not Found` cuando la misión consultada no existe en `mision` | Funcional / Negocio | HTTP / Repository | Alta | Sesión JWT válida con rol `ENCARGADO` y UUID inexistente | `GET /api/misiones/99999999-9999-4999-8999-999999999999/hitos` + `Bearer <JWT_ENCARGADO>` | Respuesta `404 Not Found` sin exponer filas huérfanas | HTTP `404` con `{"message":"No se encontró ninguna misión con el identificador proporcionado."}` | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23) |
| **CP-H23-API-06** | Estado vacío fiel a BD cuando la misión existe sin registros en `mision_hito` | Funcional / Negocio | HTTP / Repository | Alta | Misión existente sin hitos (`MIS-EST-0004`: `d1e10000-...-0004`) | `GET /api/misiones/d1e10000-0000-4000-8000-000000000004/hitos` + `Bearer <JWT_ENCARGADO>` | Respuesta `200 OK` con `data: []` sin sintetizar hitos falsos | HTTP `200` con `{"message":"Hitos cronológicos de la misión obtenidos exitosamente.","data":[]}` | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23) |
| **CP-H23-API-07** | Ordenamiento cronológico ascendente y desempate determinista ante inserciones concurrentes (`creado_en ASC, id ASC`) | Concurrencia / BD | PostgreSQL / Repo | Crítica | Misión sin hitos en transacción PostgreSQL con rollback limpio | Inserción simultánea de 2 hitos con idéntico `creado_en = 2026-12-01T15:00:00.000Z` y UUID `...aaa2` antes que `...aaa1` + consulta con `obtenerHitosPorMisionIdRepo` | Retorno ordenado estrictamente por `(creado_en ASC, id ASC)`: primero `...aaa1`, luego `...aaa2`, sin persistir residuos tras rollback | Orden exacto `...aaa1 -> ...aaa2 -> MISION_CERRADA` y conteo posterior al rollback igual a `0` | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): definir schemas zod y repositorio de hitos cronologicos (H23) |
| **CP-H23-API-08** | Conversión exacta a hora local chilena (`America/Santiago`) en verano, medianoche e invierno | Funcional / Fechas | Service | Alta | Función `formatearFechaHoraChile` bajo zona IANA `America/Santiago` | Inputs UTC: `2026-12-01T02:45:09.000Z` (verano -03:00), `2026-12-01T03:00:00.000Z` (medianoche) y `2026-07-15T16:10:05.000Z` (invierno -04:00) | Respectivamente: `30-11-2026 23:45:09`, `01-12-2026 00:00:00` (sin hora `24`) y `15-07-2026 12:10:05` | Todos los casos validados exactamente en Vitest y verificados en respuesta REST (`26-11-2026 16:29:39` para `19:29:39Z`) | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): implementar servicio transversal y formateo chileno de hitos (H23) |
| **CP-H23-API-09** | Atribución del funcionario responsable (`registradoPorId`, `registradoPor`) y detalle descriptivo | Funcional / Contrato | API / Service | Alta | Misión `MIS-H38-0002` con hitos asociados a `Paula H38 Verificadora` | `GET /api/misiones/f3800000-0000-4000-8000-000000000002/hitos` + `Bearer <JWT_ENCARGADO>` | Hitos ordenados (`MISION_ACEPTADA`, `PRIORIDAD_ASIGNADA`) con `registradoPor: { id, nombre, email, rolNombre }` y descripción íntegra | HTTP `200` devuelve 2 hitos con `registradoPor.nombre = "Paula H38 Verificadora"`, `rolNombre = "Patrulla Verificadora"` y descripciones completas | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): definir schemas zod y repositorio de hitos cronologicos (H23) |
| **CP-H23-API-10** | Proyección de coordenadas GPS WGS84 (`latitud`, `longitud`, `tieneCoordenadas`) y validación de paridad | Funcional / Validación | Service / Repo | Alta | Hitos con coordenadas (`-39.8174, -73.2145`), coordenada `0`, nulos y paridad incompleta en `registrarHitoMisionEnTrx` | `latitud: "0", longitud: "-73.2458900"` en servicio y `latitud: -39.81422` sin `longitud` en repositorio | `tieneCoordenadas: true` incluso con latitud `0`; `BadRequestError` cuando falta longitud o latitud | Coordenadas numéricas proyectadas correctamente en HTTP (`tieneCoordenadas: true`) y `BadRequestError` lanzado ante paridad incompleta | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): definir schemas zod y repositorio de hitos cronologicos (H23) |
| **CP-H23-API-11** | Emisión Socket.io de `mision:hito_registrado`, replicación Redis Pub/Sub y rechazo de conexión anónima | Tiempo Real / Red | Socket.io / Redis | Crítica | Servidor Socket.io con `registrarMiddlewareAuthSocket` y `registrarHandlersBaseYTelemetria` | Cliente anónimo vs `ENCARGADO` autenticado ejecutando `join` a `mision:{id}`; emisión de `notificarMisionHitoRegistrado(payload)` y `procesarMensajeRedisSocket` | Bloqueo `{ ok: false }` a anónimo; emisión segmentada a Centro de Mando y `mision:{id}` con replicación multi-instancia sin duplicados locales | Verificado en test real Socket.io (`ws`) y probe en vivo (`ENCARGADO` `{ ok: true }`, anónimo `{ ok: false }`) | **APROBADO** | 06/12/2026 23:26 | 06/12/2026 23:43 | feat(socket): implementar evento en tiempo real mision:hito_registrado (H23) |
| **CP-H23-API-12** | Emisión transversal no bloqueante de `mision:hito_registrado` desde todas las operaciones tácticas del sistema | Integración | Services | Alta | Operaciones de despacho, aceptación, reclasificación, prioridad, reportes, cierre de cuadrilla/recuperación, asistencia social y rechazo | Ejecución de las 12 suites de servicio y endpoints integrados (`HU-20`, `HU-21`, `HU-25`, `HU-29`, `HU-30`, `HU-32`, `HU-33`, `HU-36`, `HU-37`, `HU-38`, `HU-39`, `HU-41`, `HU-68`, `HU-69`, `HU-74`, `HU-75`) | Invocación de `emitirMisionHitoRegistrado` con `MisionHitoTimelineItem` sin propagar errores del broker Redis/Socket.io | Todas las suites de servicio integradas aprobadas (`12/12` archivos / `121/121` pruebas en `2.32s`) | **APROBADO** | 06/12/2026 23:26 | 06/12/2026 23:43 | merge: integrar origin/develop en H23 y corregir BUG-H23-API-01, BUG-H23-API-02 y BUG-H23-API-03 |
| **CP-H23-API-13** | Registro del endpoint `GET /api/misiones/{id}/hitos` y esquemas asociados en `GET /openapi.json` | Contrato / OpenAPI | API / OpenAPI | Alta | Servidor API y suite `src/app/openapi.json/__tests__/route.test.ts` | `GET /openapi.json` inspeccionando `paths["/api/misiones/{id}/hitos"]` y `components.schemas` | Ruta documentada con `BearerAuth`, respuestas `200/400/401/403/404/500` y esquemas `RegistradoPorHito`, `MisionHitoTimelineItem`, `ListarHitosMisionResponse` | Ruta y esquemas confirmados en especificación `openapi 3.0.0` en vivo y en test Vitest | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): integrar emision de hitos en operaciones tacticas y OpenAPI (H23) |
| **CP-H23-API-14** | Actualización documental (`/docs/api/misiones.md`, `/docs/database/README.md`) y estabilidad final (`next typegen`, `tsc`, `eslint`, `npm test`) | Documentación / Regresión | Cross-Module | Alta | Rama `feature/h23-timeline-mision-hitos` tras fusión con `origin/develop` | Ejecución de `npx next typegen && npx tsc --noEmit && npm run lint && npm test` | Documentación completa de endpoint, evento `mision:hito_registrado` y catálogo `mision_hito`; compilación y suite regresiva `100%` aprobadas | `tsc --noEmit` sin errores; `ESLint` limpio; `151/151` archivos (`1491/1491` tests) aprobados en `10.13s` | **APROBADO** | 06/12/2026 23:26 | 06/12/2026 23:43 | docs(api): documentar endpoint de hitos, evento mision:hito_registrado y tabla mision_hito (H23) |

---

## 4. Exportación Tabulada (TSV) para Hoja de Cálculo Institucional

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H23-API-01	Compatibilidad de fusión con origin/develop y cobertura en tiempo real de hitos HU-68 / HU-25 / HU-75 / HU-33	Regresión / Integración	Repositorio / Servicios	Crítica	Rama feature/h23-timeline-mision-hitos integrada con origin/develop	Ejecución de pruebas de cerrarMisionCuadrillaService, reportarCierreRecuperacionService, cerrarRecuperacionService, derivarIncidenteAAsistenciaSocialService y prevención sin/con patrulla + npm test	Fusión limpia sin conflictos y emisión de mision:hito_registrado tras cada operación táctica integrada en develop	Inicialmente exit 1 con 10 conflictos. [Re-Test 06/12/2026 23:43]: Conflictos resueltos; flujos HU-68, HU-75, HU-25 y HU-33 cubiertos (12/12 suites específicas y 151/151 suites globales aprobadas)	APROBADO	06/12/2026 23:26	06/12/2026 23:43	merge: integrar origin/develop en H23 y corregir BUG-H23-API-01, BUG-H23-API-02 y BUG-H23-API-03
BUG-H23-API-02	Proyección ortográfica correcta de etiquetas en español para códigos de hitos reales en BD y origin/develop	Funcional / Contrato	API / Schema	Media	Misiones reales con hitos PATRULLA_EN_TRANSITO (d1e10000-...-0001) y EVALUACION_COMPLETADA (d1e10000-...-0005) en PostgreSQL	GET /api/misiones/d1e10000-0000-4000-8000-000000000001/hitos y GET /api/misiones/d1e10000-0000-4000-8000-000000000005/hitos (Bearer <JWT_SUPERVISOR>)	etiqueta institucional con tildes y preposiciones correctas ("Patrulla en Tránsito", "Evaluación Completada", "Misión Completada")	Inicialmente "Patrulla En Transito" y "Evaluacion Completada". [Re-Test 06/12/2026 23:43]: HTTP 200 OK retorna "Patrulla en Tránsito" y "Evaluación Completada" exactamente	APROBADO	06/12/2026 23:26	06/12/2026 23:43	merge: integrar origin/develop en H23 y corregir BUG-H23-API-01, BUG-H23-API-02 y BUG-H23-API-03
BUG-H23-API-03	Bloqueo RBAC de suscripción WebSocket a mision:{id} y salas de Centro de Mando para roles sin misiones:leer	Seguridad / RBAC	Socket.io	Media	Servidor Socket.io con middleware JWT y verificarAutorizacionSala; tokens de CALL_CENTER, BRIGADISTA, ENCARGADO y ADMIN	WebSocket join hacia "mision:f3800000-0000-4000-8000-000000000002", "encargado", "administrador" y "call-center"	Rechazo { ok: false } a CALL_CENTER/BRIGADISTA en mision:{id} y Centro de Mando; aceptación { ok: true } a roles autorizados	Inicialmente CALL_CENTER obtenía {"ok":true}. [Re-Test 06/12/2026 23:43]: CALL_CENTER y BRIGADISTA rechazados (No cuenta con el permiso requerido: misiones:leer); ENCARGADO aceptado en mision:{id}/encargado y rechazado en administrador; ADMIN aceptado en todas	APROBADO	06/12/2026 23:26	06/12/2026 23:43	merge: integrar origin/develop en H23 y corregir BUG-H23-API-01, BUG-H23-API-02 y BUG-H23-API-03
CP-H23-API-01	Creación y reversión idempotente del índice compuesto cronológico idx_mision_hito_mision_creado_id	Migración / BD	Base de Datos	Alta	Migración 062_mision_hito_indice_compuesto.ts y Kysely query compiler en pruebas	Ejecución unitaria up(db) y down(db) + verificación pg_indexes en PostgreSQL	SQL emite CREATE INDEX IF NOT EXISTS idx_mision_hito_mision_creado_id ON mision_hito (mision_id, creado_en ASC, id ASC) y DROP INDEX IF EXISTS en down	SQL generado y estructura en índice vivo verificados en PostgreSQL (btree (mision_id, creado_en, id))	APROBADO	06/12/2026 23:26	-	perf(db): agregar indice compuesto cronologico en mision_hito (H23)
CP-H23-API-02	Rechazo por ausencia de token Bearer JWT en GET /api/misiones/{id}/hitos	Seguridad / Auth	HTTP / Route	Crítica	Servidor API activo en 127.0.0.1:3001	GET /api/misiones/f3800000-0000-4000-8000-000000000002/hitos sin cabecera Authorization	Respuesta 401 Unauthorized indicando obligatoriedad de cabecera Authorization: Bearer	HTTP 401 con {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}	APROBADO	06/12/2026 23:26	-	feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23)
CP-H23-API-03	Exigencia estricta del permiso RBAC misiones:leer en GET /api/misiones/{id}/hitos (CA-7)	Seguridad / RBAC	HTTP / Route	Crítica	Usuarios activos CALL_CENTER y BRIGADISTA sin misiones:leer	GET /api/misiones/f3800000-0000-4000-8000-000000000002/hitos con header Authorization: Bearer <JWT_CALL_CENTER> y <JWT_BRIGADISTA>	Respuesta 403 Forbidden en ambos roles no autorizados	Ambos retornaron HTTP 403 con {"message":"No cuenta con el permiso requerido: misiones:leer"}	APROBADO	06/12/2026 23:26	-	feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23)
CP-H23-API-04	Validación de parámetro de ruta id no UUID en GET /api/misiones/{id}/hitos	Validación / Contrato	HTTP / Route	Media	Sesión JWT válida con rol ENCARGADO	GET /api/misiones/no-es-uuid/hitos + Bearer <JWT_ENCARGADO>	Respuesta 400 Bad Request con detalle del campo id inválido	HTTP 400 con errors: [{"campo":"id","mensaje":"El identificador de la misión debe ser un UUID válido."}]	APROBADO	06/12/2026 23:26	-	feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23)
CP-H23-API-05	Respuesta 404 Not Found cuando la misión consultada no existe en mision	Funcional / Negocio	HTTP / Repository	Alta	Sesión JWT válida con rol ENCARGADO y UUID inexistente	GET /api/misiones/99999999-9999-4999-8999-999999999999/hitos + Bearer <JWT_ENCARGADO>	Respuesta 404 Not Found sin exponer filas huérfanas	HTTP 404 con {"message":"No se encontró ninguna misión con el identificador proporcionado."}	APROBADO	06/12/2026 23:26	-	feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23)
CP-H23-API-06	Estado vacío fiel a BD cuando la misión existe sin registros en mision_hito	Funcional / Negocio	HTTP / Repository	Alta	Misión existente sin hitos (MIS-EST-0004: d1e10000-...-0004)	GET /api/misiones/d1e10000-0000-4000-8000-000000000004/hitos + Bearer <JWT_ENCARGADO>	Respuesta 200 OK con data: [] sin sintetizar hitos falsos	HTTP 200 con {"message":"Hitos cronológicos de la misión obtenidos exitosamente.","data":[]}	APROBADO	06/12/2026 23:26	-	feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23)
CP-H23-API-07	Ordenamiento cronológico ascendente y desempate determinista ante inserciones concurrentes (creado_en ASC, id ASC)	Concurrencia / BD	PostgreSQL / Repo	Crítica	Misión sin hitos en transacción PostgreSQL con rollback limpio	Inserción simultánea de 2 hitos con idéntico creado_en = 2026-12-01T15:00:00.000Z y UUID ...aaa2 antes que ...aaa1 + consulta con obtenerHitosPorMisionIdRepo	Retorno ordenado estrictamente por (creado_en ASC, id ASC): primero ...aaa1, luego ...aaa2, sin persistir residuos tras rollback	Orden exacto ...aaa1 -> ...aaa2 -> MISION_CERRADA y conteo posterior al rollback igual a 0	APROBADO	06/12/2026 23:26	-	feat(misiones): definir schemas zod y repositorio de hitos cronologicos (H23)
CP-H23-API-08	Conversión exacta a hora local chilena (America/Santiago) en verano, medianoche e invierno	Funcional / Fechas	Service	Alta	Función formatearFechaHoraChile bajo zona IANA America/Santiago	Inputs UTC: 2026-12-01T02:45:09.000Z (verano -03:00), 2026-12-01T03:00:00.000Z (medianoche) y 2026-07-15T16:10:05.000Z (invierno -04:00)	Respectivamente: 30-11-2026 23:45:09, 01-12-2026 00:00:00 (sin hora 24) y 15-07-2026 12:10:05	Todos los casos validados exactamente en Vitest y verificados en respuesta REST (26-11-2026 16:29:39 para 19:29:39Z)	APROBADO	06/12/2026 23:26	-	feat(misiones): implementar servicio transversal y formateo chileno de hitos (H23)
CP-H23-API-09	Atribución del funcionario responsable (registradoPorId, registradoPor) y detalle descriptivo	Funcional / Contrato	API / Service	Alta	Misión MIS-H38-0002 con hitos asociados a Paula H38 Verificadora	GET /api/misiones/f3800000-0000-4000-8000-000000000002/hitos + Bearer <JWT_ENCARGADO>	Hitos ordenados (MISION_ACEPTADA, PRIORIDAD_ASIGNADA) con registradoPor: { id, nombre, email, rolNombre } y descripción íntegra	HTTP 200 devuelve 2 hitos con registradoPor.nombre = "Paula H38 Verificadora", rolNombre = "Patrulla Verificadora" y descripciones completas	APROBADO	06/12/2026 23:26	-	feat(misiones): definir schemas zod y repositorio de hitos cronologicos (H23)
CP-H23-API-10	Proyección de coordenadas GPS WGS84 (latitud, longitud, tieneCoordenadas) y validación de paridad	Funcional / Validación	Service / Repo	Alta	Hitos con coordenadas (-39.8174, -73.2145), coordenada 0, nulos y paridad incompleta en registrarHitoMisionEnTrx	latitud: "0", longitud: "-73.2458900" en servicio y latitud: -39.81422 sin longitud en repositorio	tieneCoordenadas: true incluso con latitud 0; BadRequestError cuando falta longitud o latitud	Coordenadas numéricas proyectadas correctamente en HTTP (tieneCoordenadas: true) y BadRequestError lanzado ante paridad incompleta	APROBADO	06/12/2026 23:26	-	feat(misiones): definir schemas zod y repositorio de hitos cronologicos (H23)
CP-H23-API-11	Emisión Socket.io de mision:hito_registrado, replicación Redis Pub/Sub y rechazo de conexión anónima	Tiempo Real / Red	Socket.io / Redis	Crítica	Servidor Socket.io con registrarMiddlewareAuthSocket y registrarHandlersBaseYTelemetria	Cliente anónimo vs ENCARGADO autenticado ejecutando join a mision:{id}; emisión de notificarMisionHitoRegistrado(payload) y procesarMensajeRedisSocket	Bloqueo { ok: false } a anónimo; emisión segmentada a Centro de Mando y mision:{id} con replicación multi-instancia sin duplicados locales	Verificado en test real Socket.io (ws) y probe en vivo (ENCARGADO { ok: true }, anónimo { ok: false })	APROBADO	06/12/2026 23:26	06/12/2026 23:43	feat(socket): implementar evento en tiempo real mision:hito_registrado (H23)
CP-H23-API-12	Emisión transversal no bloqueante de mision:hito_registrado desde todas las operaciones tácticas del sistema	Integración	Services	Alta	Operaciones de despacho, aceptación, reclasificación, prioridad, reportes, cierre de cuadrilla/recuperación, asistencia social y rechazo	Ejecución de las 12 suites de servicio y endpoints integrados (HU-20, HU-21, HU-25, HU-29, HU-30, HU-32, HU-33, HU-36, HU-37, HU-38, HU-39, HU-41, HU-68, HU-69, HU-74, HU-75)	Invocación de emitirMisionHitoRegistrado con MisionHitoTimelineItem sin propagar errores del broker Redis/Socket.io	Todas las suites de servicio integradas aprobadas (12/12 archivos / 121/121 pruebas en 2.32s)	APROBADO	06/12/2026 23:26	06/12/2026 23:43	merge: integrar origin/develop en H23 y corregir BUG-H23-API-01, BUG-H23-API-02 y BUG-H23-API-03
CP-H23-API-13	Registro del endpoint GET /api/misiones/{id}/hitos y esquemas asociados en GET /openapi.json	Contrato / OpenAPI	API / OpenAPI	Alta	Servidor API y suite src/app/openapi.json/__tests__/route.test.ts	GET /openapi.json inspeccionando paths["/api/misiones/{id}/hitos"] y components.schemas	Ruta documentada con BearerAuth, respuestas 200/400/401/403/404/500 y esquemas RegistradoPorHito, MisionHitoTimelineItem, ListarHitosMisionResponse	Ruta y esquemas confirmados en especificación openapi 3.0.0 en vivo y en test Vitest	APROBADO	06/12/2026 23:26	-	feat(misiones): integrar emision de hitos en operaciones tacticas y OpenAPI (H23)
CP-H23-API-14	Actualización documental (/docs/api/misiones.md, /docs/database/README.md) y estabilidad final (next typegen, tsc, eslint, npm test)	Documentación / Regresión	Cross-Module	Alta	Rama feature/h23-timeline-mision-hitos tras fusión con origin/develop	Ejecución de npx next typegen && npx tsc --noEmit && npm run lint && npm test	Documentación completa de endpoint, evento mision:hito_registrado y catálogo mision_hito; compilación y suite regresiva 100% aprobadas	tsc --noEmit sin errores; ESLint limpio; 151/151 archivos (1491/1491 tests) aprobados en 10.13s	APROBADO	06/12/2026 23:26	06/12/2026 23:43	docs(api): documentar endpoint de hitos, evento mision:hito_registrado y tabla mision_hito (H23)
```

---

## 5. Guía de Ejecución Replicable Paso a Paso

### 5.1. Validación TypeScript, ESLint y Pruebas Automatizadas (Re-Test Final)

```bash
npx next typegen
npx tsc --noEmit
npm run lint
npm test
```

Resultados reales observados tras las correcciones:
- `npx next typegen`: `Types generated successfully`.
- `npx tsc --noEmit`: `exit 0` (`0` errores).
- `npm run lint`: `exit 0` (`ESLint` sin errores).
- `npm test`: `Test Files  151 passed (151)`, `Tests  1491 passed (1491)`, duración `10.13s`.

#### Suites específicas de HU-23 y flujos integrados de `develop`
```bash
npx vitest run --reporter=verbose \
  src/lib/db/migrations/__tests__/062_mision_hito_indice_compuesto.test.ts \
  src/modules/misiones/__tests__/mision-hito.repository.test.ts \
  src/modules/misiones/__tests__/mision-hito.service.test.ts \
  src/app/api/misiones/[id]/hitos/__tests__/route.test.ts \
  src/lib/socket/__tests__/mision-hito.test.ts \
  src/app/openapi.json/__tests__/route.test.ts \
  src/modules/misiones/__tests__/mision-cerrar.service.test.ts \
  src/modules/misiones/__tests__/mision-reportar-cierre-recuperacion.test.ts \
  src/modules/eventos-atp/__tests__/asistencia-social.service.test.ts \
  src/modules/eventos-atp/__tests__/recuperacion.cerrar.service.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.test.ts \
  src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts
```

Salida real resumida:
```text
 ✓ src/lib/db/migrations/__tests__/062_mision_hito_indice_compuesto.test.ts (2 tests) 7ms
 ✓ src/modules/misiones/__tests__/mision-hito.repository.test.ts (5 tests) 33ms
 ✓ src/app/api/misiones/[id]/hitos/__tests__/route.test.ts (7 tests) 40ms
 ✓ src/modules/misiones/__tests__/mision-hito.service.test.ts (9 tests)
 ✓ src/lib/socket/__tests__/mision-hito.test.ts (4 tests)
 ✓ src/modules/misiones/__tests__/mision-cerrar.service.test.ts (3 tests)
 ✓ src/modules/misiones/__tests__/mision-reportar-cierre-recuperacion.test.ts (4 tests) 71ms
 ✓ src/modules/eventos-atp/__tests__/asistencia-social.service.test.ts
 ✓ src/modules/eventos-atp/__tests__/recuperacion.cerrar.service.test.ts
 ✓ src/modules/eventos-atp/__tests__/evento-prevencion.test.ts
 ✓ src/modules/eventos-atp/__tests__/evento-prevencion.asignar.service.test.ts (24 tests) 126ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 358ms

 Test Files  12 passed (12)
      Tests  121 passed (121)
   Duration  2.32s
```

---

### 5.2. Pruebas Funcionales Reales sobre HTTP REST (`http://127.0.0.1:3001`)

```bash
# 1) Sin token Bearer -> 401
curl -s -w "\nHTTP:%{http_code}\n" \
  http://127.0.0.1:3001/api/misiones/f3800000-0000-4000-8000-000000000002/hitos
# {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."} -> 401

# 2) Usuario CALL_CENTER (sin permiso misiones:leer) -> 403
curl -s -w "\nHTTP:%{http_code}\n" \
  -H "Authorization: Bearer <JWT_CALL_CENTER>" \
  http://127.0.0.1:3001/api/misiones/f3800000-0000-4000-8000-000000000002/hitos
# {"message":"No cuenta con el permiso requerido: misiones:leer"} -> 403

# 3) Usuario BRIGADISTA (sin permiso misiones:leer) -> 403
curl -s -w "\nHTTP:%{http_code}\n" \
  -H "Authorization: Bearer <JWT_BRIGADISTA>" \
  http://127.0.0.1:3001/api/misiones/f3800000-0000-4000-8000-000000000002/hitos
# {"message":"No cuenta con el permiso requerido: misiones:leer"} -> 403

# 4) Identificador no UUID -> 400
curl -s -w "\nHTTP:%{http_code}\n" \
  -H "Authorization: Bearer <JWT_ENCARGADO>" \
  http://127.0.0.1:3001/api/misiones/no-es-uuid/hitos
# {"message":"El identificador de la misión proporcionado no es un UUID válido.","errors":[{"campo":"id","mensaje":"El identificador de la misión debe ser un UUID válido."}]} -> 400

# 5) Misión inexistente -> 404
curl -s -w "\nHTTP:%{http_code}\n" \
  -H "Authorization: Bearer <JWT_ENCARGADO>" \
  http://127.0.0.1:3001/api/misiones/99999999-9999-4999-8999-999999999999/hitos
# {"message":"No se encontró ninguna misión con el identificador proporcionado."} -> 404

# 6) Misión existente sin hitos (MIS-EST-0004) -> 200 data: []
curl -s -w "\nHTTP:%{http_code}\n" \
  -H "Authorization: Bearer <JWT_ENCARGADO>" \
  http://127.0.0.1:3001/api/misiones/d1e10000-0000-4000-8000-000000000004/hitos
# {"message":"Hitos cronológicos de la misión obtenidos exitosamente.","data":[]} -> 200

# 7) Re-Test BUG-H23-API-02: Misión MIS-EST-0001 (PATRULLA_EN_TRANSITO) -> 200
curl -s -H "Authorization: Bearer <JWT_SUPERVISOR>" \
  http://127.0.0.1:3001/api/misiones/d1e10000-0000-4000-8000-000000000001/hitos

# 8) Re-Test BUG-H23-API-02: Misión MIS-EST-0005 (EVALUACION_COMPLETADA) -> 200
curl -s -H "Authorization: Bearer <JWT_SUPERVISOR>" \
  http://127.0.0.1:3001/api/misiones/d1e10000-0000-4000-8000-000000000005/hitos
```

Respuestas reales obtenidas tras la corrección (`HTTP 200`):
```json
{
  "message": "Hitos cronológicos de la misión obtenidos exitosamente.",
  "data": [
    {
      "id": "2ef4c78c-ec81-4950-b298-8668c6eed218",
      "misionId": "d1e10000-0000-4000-8000-000000000001",
      "hito": "PATRULLA_EN_TRANSITO",
      "etiqueta": "Patrulla en Tránsito",
      "descripcion": "Patrulla Rápida Costa-1 en desplazamiento hacia el lugar de la contingencia",
      "registradoPorId": "00000000-0000-4000-8000-000000000003",
      "registradoPor": {
        "id": "00000000-0000-4000-8000-000000000003",
        "nombre": "Encargado de Operaciones",
        "email": "encargado@valdivia.cl",
        "rolNombre": "Encargado"
      },
      "latitud": -39.859,
      "longitud": -73.375,
      "tieneCoordenadas": true,
      "metadatos": null,
      "creadoEn": "2026-11-26T19:40:39.328Z",
      "fechaLocal": "26-11-2026",
      "horaLocal": "16:40:39",
      "fechaHoraChile": "26-11-2026 16:40:39",
      "zonaHoraria": "America/Santiago"
    }
  ]
}
```
Y para `d1e10000-0000-4000-8000-000000000005` (`EVALUACION_COMPLETADA`): `"etiqueta": "Evaluación Completada"`.

---

### 5.3. Re-Test en Vivo de Control RBAC WebSocket (`BUG-H23-API-03`) y Desempate en PostgreSQL

1. **Verificación real Socket.io con `registrarMiddlewareAuthSocket` + `registrarHandlersBaseYTelemetria` + PostgreSQL:**
   - **Anónimo (`join` a `mision:...` y `encargado`):**
     `{"ok":false,"error":"Se requiere autenticación JWT para suscribirse a la sala '...'."}`
   - **`CALL_CENTER` (sin `misiones:leer`):**
     - `mision:f3800000-0000-4000-8000-000000000002`: `{"ok":false,"error":"No cuenta con el permiso requerido: misiones:leer"}`
     - `encargado`: `{"ok":false,"error":"No cuenta con permisos operativos del Centro de Mando para suscribirse a 'encargado'."}`
     - `administrador`: `{"ok":false,"error":"Se requiere perfil Administrador para suscribirse a 'administrador'."}`
     - `call-center`: `{"ok":true}`
   - **`BRIGADISTA` (sin `misiones:leer`):**
     - `mision:f3800000-0000-4000-8000-000000000002`: `{"ok":false,"error":"No cuenta con el permiso requerido: misiones:leer"}`
     - `encargado`: `{"ok":false,"error":"No cuenta con permisos operativos del Centro de Mando para suscribirse a 'encargado'."}`
   - **`ENCARGADO` (con `misiones:leer`):**
     - `mision:...`, `encargado`, `sala:encargados`: `{"ok":true}`
     - `administrador`: `{"ok":false,"error":"Se requiere perfil Administrador para suscribirse a 'administrador'."}`
   - **`ADMIN`:**
     - `mision:...`, `encargado`, `administrador`: `{"ok":true}`

2. **Desempate cronológico concurrente en PostgreSQL (`ROLLBACK` automático sin mutar datos):**
   - Inserción simultánea en transacción de `...aaa2` (`REPORTE_PARCIAL`) antes que `...aaa1` (`LLEGADA_TERRENO`) con mismo `creado_en = 2026-12-01T15:00:00.000Z`.
   - Resultado consultado por `obtenerHitosPorMisionIdRepo`: `[...aaa1 (LLEGADA_TERRENO), ...aaa2 (REPORTE_PARCIAL), MISION_CERRADA]`; conteo posterior al rollback `= 0`.

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio / Subtarea Backend HU-23 | Cobertura de Implementación Observada | Evidencia / Casos Asociados | Estado Final |
|---|---|---|---|
| **CA-1 / UI (Centro de Mando):** Componente visual `MisionTimeline` con CSS Modules sin emojis | Fuera de alcance directo del repositorio `api` (corresponde a `sgrai-web`, habilitado por contrato OpenAPI y DTO `MisionHitoTimelineItem`). | Contrato expuesto en `GET /openapi.json` (`CP-H23-API-13`). | **N/A (Frontend Web)** |
| **CA-2:** Consultar hitos de `mision_hito` asociados al `mision_id`, ordenados cronológicamente | `obtenerHitosPorMisionIdRepo` ordena por `(creado_en ASC, id ASC)` respaldado por migración `062` (`idx_mision_hito_mision_creado_id`). | `CP-H23-API-01`, `CP-H23-API-06`, `CP-H23-API-07`. | **CUMPLIDO** |
| **CA-3:** Registrar y mostrar fecha/hora local chilena, tipo de hito legible, responsable (`registrado_por_id`) y descripción | `formatearFechaHoraChile` (`America/Santiago`), `registradoPor`, `descripcion` y catálogo completo de códigos/etiquetas en español con ortografía institucional verificada. | `CP-H23-API-08`, `CP-H23-API-09`, **`BUG-H23-API-02`** (Resuelto). | **CUMPLIDO** |
| **CA-4:** Coordenadas GPS para visualizar posición en mapa | Proyección de `latitud`, `longitud`, `tieneCoordenadas: boolean` y validación de paridad en `RegistrarHitoMisionInputSchema`. | `CP-H23-API-10`. | **CUMPLIDO** |
| **CA-5:** Emisión WebSocket en tiempo real `mision:hito_registrado` sin recargar página | Emitido tras commit en todas las operaciones tácticas (incluyendo flujos de `origin/develop`: `HU-25`, `HU-33`, `HU-68`, `HU-75`) con propagación Redis Pub/Sub y control RBAC en salas. | `CP-H23-API-11`, `CP-H23-API-12`, **`BUG-H23-API-01`** (Resuelto), **`BUG-H23-API-03`** (Resuelto). | **CUMPLIDO** |
| **CA-6 / UI:** Estilos CSS Modules basados en tokens institucionales sin emojis | Fuera de alcance directo del repositorio `api` (corresponde a `sgrai-web`); el backend provee etiquetas textuales sobrias sin emojis (`etiqueta`). | `CP-H23-API-09`. | **N/A (Frontend Web)** |
| **CA-7:** El endpoint `GET /api/misiones/{id}/hitos` debe requerir permiso RBAC `misiones:leer` | Validación estricta en REST (`exigirUsuarioId` + `verificarPermiso(usuarioId, "misiones:leer")`) y en suscripción WebSocket a salas `mision:{id}`. | `CP-H23-API-02`, `CP-H23-API-03`, `CP-H23-API-04`, `CP-H23-API-05`, **`BUG-H23-API-03`** (Resuelto). | **CUMPLIDO** |
| **Subtarea Docs / OpenAPI:** Documentación de tabla, API y catálogo WebSocket | `docs/database/README.md`, `docs/api/misiones.md` (§3.9, §3.12, §3.X y §5.11) y `/openapi.json` actualizados y sin conflictos tras fusión con `origin/develop`. | `CP-H23-API-13`, `CP-H23-API-14`, **`BUG-H23-API-01`** (Resuelto). | **CUMPLIDO** |

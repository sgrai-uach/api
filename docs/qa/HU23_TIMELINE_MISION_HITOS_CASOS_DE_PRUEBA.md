# Auditoría QA y Casos de Prueba — HU-23: Timeline Vertical Cronológico de Hitos de Misión

> **Historia de Usuario:** HU-23 — Línea de tiempo vertical de hitos en curso (`Issue #26`)  
> **Módulo:** Misiones / Tiempo Real (`Socket.io` + Redis Pub/Sub) / Base de Datos (`Kysely`)  
> **Endpoint Auditado:** `GET /api/misiones/{id}/hitos`  
> **Evento WebSocket:** `mision:hito_registrado`  
> **Rama Auditada:** `feature/h23-timeline-mision-hitos`  
> **Rama Base Comparada:** `origin/develop`  
> **Responsable de Desarrollo:** `@DsAlenRupailaf`  
> **Auditor QA:** Ingeniería de Aseguramiento de Calidad (QA Lead)  
> **Fecha de Auditoría:** 06/12/2026 23:26 (`America/Santiago`)  
> **Dictamen de Auditoría:** **RECHAZADO (Cambios Solicitados)** — Existen **3 defectos reales** (`1` Crítico / Bloqueante y `2` Medios) detectados mediante inspección de código, verificación de fusión contra `origin/develop` y pruebas en vivo contra PostgreSQL, REST API y Socket.io.

---

## 1. Resumen Ejecutivo de Auditoría Técnica

Se realizó una auditoría forense integral sobre los cambios implementados en la rama `feature/h23-timeline-mision-hitos` (7 commits sobre el ancestro común con `origin/develop`), verificando su compilación, análisis estático (`ESLint`), pruebas unitarias e integración (`Vitest`), comportamiento transaccional y de índices sobre PostgreSQL 16 + PostGIS (`localhost:5001/sgrai`), especificación OpenAPI 3.0, respuestas HTTP reales (`http://localhost:3001`) y suscripción en tiempo real por WebSockets (`Socket.io`).

### Aspectos Validados Satisfactoriamente
1. **Esquema y Optimización Cronológica (`062_mision_hito_indice_compuesto.ts` y `mision-hito.repository.ts`):** La migración utiliza el rango `61–70` acordado (`062`), crea de forma idempotente el índice compuesto `idx_mision_hito_mision_creado_id` sobre `(mision_id, creado_en ASC, id ASC)` y garantiza orden determinista incluso ante inserciones concurrentes con idéntico `creado_en` (comprobado en PostgreSQL mediante transacción revertida).
2. **Formateo Horario Chileno (`America/Santiago`) y Georreferenciación (`mision-hito.service.ts`):** Convierte adecuadamente timestamps UTC a horario de verano (`-03:00`), horario estándar de invierno (`-04:00`) y medianoche (`00:00:00` en formato 24h sin generar `24:xx:xx`), exponiendo además `creadoEn` UTC canónico, `latitud`, `longitud` y `tieneCoordenadas`.
3. **Contrato REST `GET /api/misiones/{id}/hitos` y OpenAPI 3.0:** Valida sesión Bearer JWT (`401`), permiso RBAC `misiones:leer` en capa HTTP (`403` verificado con `CALL_CENTER` y `BRIGADISTA`), formato UUID (`400`), existencia de misión (`404`) y estado vacío fiel sin hitos sintéticos (`200` con `data: []`). El contrato queda correctamente expuesto en `GET /openapi.json`.
4. **Estabilidad Regresiva Local:** La suite completa de Vitest en la rama ejecuta **119 archivos de prueba / 1208 casos aprobados** (incluidos **6 archivos / 27 casos** específicos de HU-23) y `npm run lint` culmina sin errores ni advertencias bloqueantes.

### Hallazgos Bloqueantes y Funcionales Detectados
1. **`BUG-H23-API-01` (Crítico / Bloqueante):** La rama está desincronizada respecto de `origin/develop`, generando **10 archivos en conflicto** en `git merge-tree --write-tree origin/develop HEAD`, y deja sin emisión de `mision:hito_registrado` a cuatro flujos ya fusionados en `origin/develop` (`HU-68` cierre de cuadrilla con hito `MISION_COMPLETADA`, `HU-75` reporte/cierre de recuperación con `REPORTE_CIERRE_RECUPERACION` y `OPERATIVO_CONCLUIDO`, `HU-25` derivación FIBE con `DERIVACION_ASISTENCIA_SOCIAL`, y `HU-33` patrulla opcional en prevención).
2. **`BUG-H23-API-02` (Medio):** El diccionario `HITO_MISION_CODIGOS` / `ETIQUETAS_HITO_MISION` en `src/modules/misiones/mision-hito.schema.ts` omite códigos activos presentes en la base de datos y en `origin/develop`, provocando que el endpoint devuelva en vivo etiquetas sin acentuación ortográfica (`"Patrulla En Transito"`, `"Evaluacion Completada"`, y `"Mision Completada"` en HU-68).
3. **`BUG-H23-API-03` (Medio):** El servidor Socket.io (`src/lib/socket/telemetria.handler.ts`) permite a cualquier usuario autenticado sin permiso `misiones:leer` (verificado en vivo con rol `CALL_CENTER`) suscribirse exitosamente a `mision:{id}`, `encargado` y `administrador`, exponiendo eventos `mision:hito_registrado` por WebSocket pese al bloqueo `403` existente en REST.

*(Nota operativa de verificación local: `npx tsc --noEmit` reportó inicialmente 9 errores únicamente sobre archivos generados en caché local `.next/types/validator.ts` pertenecientes a rutas de `origin/develop` previas al cambio de rama, sin errores tipográficos dentro de `src/`).*

---

## 2. Registro Técnico de Defectos

| ID Defecto | Severidad | Componente / Archivo Afectado | Descripción Técnica del Fallo | Impacto Operativo | Estado |
|---|---|---|---|---|---|
| **BUG-H23-API-01** | **Crítica** | `evento-prevencion.service.ts`, `evento-prevencion.repository.ts`, `recuperacion.service.ts`, `recuperacion.repository.ts`, `mision.service.ts`, `mision.schema.ts`, `docs/api/misiones.md`, `origin/develop` (`asistencia-social.service.ts`, `cerrarMisionCuadrillaService`, `reportarCierreRecuperacionService`, `cerrarRecuperacionService`) | `git merge-tree --write-tree origin/develop HEAD` arroja **10 conflictos de fusión**; la rama mantiene obligatoria la patrulla en `crearEventoPrevencionService` (incompatible con HU-33 en `origin/develop`) y no integra `emitirMisionHitoRegistrado` en los cierres/derivaciones ya mergeados en `origin/develop` (`MISION_COMPLETADA` en HU-68, `REPORTE_CIERRE_RECUPERACION` y `OPERATIVO_CONCLUIDO` en HU-75, `DERIVACION_ASISTENCIA_SOCIAL` en HU-25). | Impide hacer merge a `develop` sin resolución manual y provoca puntos ciegos en tiempo real del timeline cuando una cuadrilla cierra una misión o se deriva un caso social FIBE. | **ABIERTO** |
| **BUG-H23-API-02** | **Media** | `src/modules/misiones/mision-hito.schema.ts` (líneas 8–64) | Faltan códigos vigentes en BD/semillas y `origin/develop` (`EVALUACION_COMPLETADA`, `PATRULLA_EN_TRANSITO`, `MISION_COMPLETADA`, `DERIVACION_ASISTENCIA_SOCIAL`, `REPORTE_CIERRE_RECUPERACION`, `OPERATIVO_CONCLUIDO`, `PLANIFICACION`) dentro de `HITO_MISION_CODIGOS` y `ETIQUETAS_HITO_MISION`. El respaldo `obtenerEtiquetaHito()` produce en vivo `"Patrulla En Transito"` y `"Evaluacion Completada"` sin tildes y con preposición capitalizada. | Degradación de calidad institucional del texto visible al Encargado de Operaciones en el Centro de Mando. | **ABIERTO** |
| **BUG-H23-API-03** | **Media** | `src/lib/socket/telemetria.handler.ts` (líneas 114–136) y `src/lib/socket/index.ts` (líneas 1132–1141) | `manejarIngresoSala` solo valida `!socket.data.userId` para salas restringidas (`mision:{id}`, `encargado`, `sala:encargados`, `supervisor`, `administrador`) sin comprobar rol autorizado o permiso `misiones:leer`. Un token JWT válido de `CALL_CENTER` recibe `403` en HTTP REST pero `{"ok":true}` en WebSocket `join`. | Brecha de autorización RBAC en tiempo real (elevación horizontal/lectura no autorizada de bitácoras tácticas, GPS y datos de funcionarios vía Socket.io). | **ABIERTO** |

---

## 3. Matriz Consolidada de Casos de Prueba (13 Columnas)

| ID Caso | Título del Caso de Prueba | Tipo de Prueba | Nivel | Prioridad | Precondición | Datos de Prueba (Payload / Headers / Query) | Resultado Esperado | Resultado Obtenido | Estado | Fecha / Hora Ejecución | Fecha / Hora Re-Test | Solución / Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **BUG-H23-API-01** | Compatibilidad de fusión con `origin/develop` y cobertura en tiempo real de hitos HU-68 / HU-25 / HU-75 / HU-33 | Regresión / Integración | Repositorio / Servicios | Crítica | Rama `feature/h23-timeline-mision-hitos` comparada contra `origin/develop` | `git merge-tree --write-tree origin/develop HEAD` + auditoría de `cerrarMisionCuadrillaService`, `derivarIncidenteAAsistenciaSocialService`, `reportarCierreRecuperacionService` y `cerrarRecuperacionService` en `origin/develop` | Fusión limpia (`exit 0`) y emisión de `mision:hito_registrado` en todas las operaciones tácticas integradas en `develop` | `exit 1` con **10 conflictos de fusión**; además HU-68 (`MISION_COMPLETADA`), HU-25 (`DERIVACION_ASISTENCIA_SOCIAL`) y HU-75 (`REPORTE_CIERRE_RECUPERACION` / `OPERATIVO_CONCLUIDO`) no emiten `mision:hito_registrado`, y HU-33 choca en `evento-prevencion.service.ts` | **ABIERTO** | 06/12/2026 23:26 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| **BUG-H23-API-02** | Proyección ortográfica correcta de etiquetas en español para códigos de hitos reales en BD y `origin/develop` | Funcional / Contrato | API / Schema | Media | Misiones reales con hitos `PATRULLA_EN_TRANSITO` (`d1e10000-...-0001`) y `EVALUACION_COMPLETADA` (`d1e10000-...-0005`) en PostgreSQL | `GET /api/misiones/d1e10000-0000-4000-8000-000000000001/hitos` y `GET /api/misiones/d1e10000-0000-4000-8000-000000000005/hitos` (`Bearer <SUPERVISOR>`) | `etiqueta` institucional con ortografía correcta (`"Patrulla en Tránsito"`, `"Evaluación Completada"`, `"Misión Completada"`) mapeada en `ETIQUETAS_HITO_MISION` | HTTP `200 OK` retorna `"etiqueta": "Patrulla En Transito"` y `"etiqueta": "Evaluacion Completada"` sin tildes debido a la ausencia de esos códigos en `ETIQUETAS_HITO_MISION` | **ABIERTO** | 06/12/2026 23:26 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| **BUG-H23-API-03** | Bloqueo RBAC de suscripción WebSocket a `mision:{id}` y salas de Centro de Mando para roles sin `misiones:leer` | Seguridad / RBAC | Socket.io | Media | Servidor Socket.io activo en `:3001`; usuario `CALL_CENTER` activo sin permiso `misiones:leer` | WebSocket `join` con JWT de `CALL_CENTER` hacia `"mision:f3800000-0000-4000-8000-000000000002"`, `"encargado"` y `"administrador"` | Rechazo del servidor con `{ ok: false }` equivalente al bloqueo `403` de HTTP REST | El servidor responde `{"ok":true}` en las 3 salas restringidas, permitiendo al rol `CALL_CENTER` recibir eventos `mision:hito_registrado` | **ABIERTO** | 06/12/2026 23:26 | (Pendiente) | Pendiente (Rechazado en Code Review) |
| **CP-H23-API-01** | Creación y reversión idempotente del índice compuesto cronológico `idx_mision_hito_mision_creado_id` | Migración / BD | Base de Datos | Alta | Migración `062_mision_hito_indice_compuesto.ts` y Kysely query compiler en pruebas | Ejecución unitaria `up(db)` y `down(db)` + verificación `pg_indexes` en PostgreSQL | SQL emite `CREATE INDEX IF NOT EXISTS idx_mision_hito_mision_creado_id ON mision_hito (mision_id, creado_en ASC, id ASC)` y `DROP INDEX IF EXISTS` en `down` | SQL generado y estructura en índice vivo verificados en PostgreSQL (`btree (mision_id, creado_en, id)`) | **APROBADO** | 06/12/2026 23:26 | - | perf(db): agregar indice compuesto cronologico en mision_hito (H23) |
| **CP-H23-API-02** | Rechazo por ausencia de token Bearer JWT en `GET /api/misiones/{id}/hitos` | Seguridad / Auth | HTTP / Route | Crítica | Servidor API activo en `localhost:3001` | `GET /api/misiones/f3800000-0000-4000-8000-000000000002/hitos` sin cabecera `Authorization` | Respuesta `401 Unauthorized` indicando obligatoriedad de cabecera `Authorization: Bearer` | HTTP `401` con `{"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}` | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23) |
| **CP-H23-API-03** | Exigencia estricta del permiso RBAC `misiones:leer` en `GET /api/misiones/{id}/hitos` (CA-7) | Seguridad / RBAC | HTTP / Route | Crítica | Usuarios activos `CALL_CENTER` y `BRIGADISTA` sin `misiones:leer` | `GET /api/misiones/f3800000-0000-4000-8000-000000000002/hitos` con header `Authorization: Bearer <TOKEN_CALL_CENTER>` y `<TOKEN_BRIGADISTA>` | Respuesta `403 Forbidden` en ambos roles no autorizados | Ambos retornaron HTTP `403` con `{"message":"No cuenta con el permiso requerido: misiones:leer"}` | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23) |
| **CP-H23-API-04** | Validación de parámetro de ruta `id` no UUID en `GET /api/misiones/{id}/hitos` | Validación / Contrato | HTTP / Route | Media | Sesión JWT válida con rol `ENCARGADO` | `GET /api/misiones/no-es-uuid/hitos` + `Bearer <TOKEN_ENCARGADO>` | Respuesta `400 Bad Request` con detalle del campo `id` inválido | HTTP `400` con `errors: [{"campo":"id","mensaje":"El identificador de la misión debe ser un UUID válido."}]` | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23) |
| **CP-H23-API-05** | Respuesta `404 Not Found` cuando la misión consultada no existe en `mision` | Funcional / Negocio | HTTP / Repository | Alta | Sesión JWT válida con rol `ENCARGADO` y UUID inexistente | `GET /api/misiones/99999999-9999-4999-8999-999999999999/hitos` + `Bearer <TOKEN_ENCARGADO>` | Respuesta `404 Not Found` sin exponer filas huérfanas | HTTP `404` con `{"message":"No se encontró ninguna misión con el identificador proporcionado."}` | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23) |
| **CP-H23-API-06** | Estado vacío fiel a BD cuando la misión existe sin registros en `mision_hito` | Funcional / Negocio | HTTP / Repository | Alta | Misión existente sin hitos (`MIS-EST-0004`: `d1e10000-...-0004`) | `GET /api/misiones/d1e10000-0000-4000-8000-000000000004/hitos` + `Bearer <TOKEN_ENCARGADO>` | Respuesta `200 OK` con `data: []` sin sintetizar hitos falsos | HTTP `200` con `{"message":"Hitos cronológicos de la misión obtenidos exitosamente.","data":[]}` | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23) |
| **CP-H23-API-07** | Ordenamiento cronológico ascendente y desempate determinista ante inserciones concurrentes (`creado_en ASC, id ASC`) | Concurrencia / BD | PostgreSQL / Repo | Crítica | Misión sin hitos en transacción PostgreSQL con rollback limpio | Inserción simultánea de 2 hitos con idéntico `creado_en = 2026-12-01T15:00:00.000Z` y UUID `...aaa2` antes que `...aaa1` + consulta con `obtenerHitosPorMisionIdRepo` | Retorno ordenado estrictamente por `(creado_en ASC, id ASC)`: primero `...aaa1`, luego `...aaa2`, sin persistir residuos tras rollback | Orden exacto `...aaa1 -> ...aaa2 -> MISION_CERRADA` y conteo posterior al rollback igual a `0` | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): definir schemas zod y repositorio de hitos cronologicos (H23) |
| **CP-H23-API-08** | Conversión exacta a hora local chilena (`America/Santiago`) en verano, medianoche e invierno | Funcional / Fechas | Service | Alta | Función `formatearFechaHoraChile` bajo zona IANA `America/Santiago` | Inputs UTC: `2026-12-01T02:45:09.000Z` (verano -03:00), `2026-12-01T03:00:00.000Z` (medianoche) y `2026-07-15T16:10:05.000Z` (invierno -04:00) | Respectivamente: `30-11-2026 23:45:09`, `01-12-2026 00:00:00` (sin hora `24`) y `15-07-2026 12:10:05` | Todos los casos validados exactamente en Vitest y verificados en respuesta REST (`26-11-2026 16:29:39` para `19:29:39Z`) | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): implementar servicio transversal y formateo chileno de hitos (H23) |
| **CP-H23-API-09** | Atribución del funcionario responsable (`registradoPorId`, `registradoPor`) y detalle descriptivo | Funcional / Contrato | API / Service | Alta | Misión `MIS-H38-0002` con hitos asociados a `Paula H38 Verificadora` | `GET /api/misiones/f3800000-0000-4000-8000-000000000002/hitos` + `Bearer <TOKEN_ENCARGADO>` | Hitos ordenados (`MISION_ACEPTADA`, `PRIORIDAD_ASIGNADA`) con `registradoPor: { id, nombre, email, rolNombre }` y descripción íntegra | HTTP `200` devuelve 2 hitos con `registradoPor.nombre = "Paula H38 Verificadora"`, `rolNombre = "Patrulla Verificadora"` y descripciones completas | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): definir schemas zod y repositorio de hitos cronologicos (H23) |
| **CP-H23-API-10** | Proyección de coordenadas GPS WGS84 (`latitud`, `longitud`, `tieneCoordenadas`) y validación de paridad | Funcional / Validación | Service / Repo | Alta | Hitos con coordenadas (`-39.8174, -73.2145`), coordenada `0`, nulos y paridad incompleta en `registrarHitoMisionEnTrx` | `latitud: "0", longitud: "-73.2458900"` en servicio y `latitud: -39.81422` sin `longitud` en repositorio | `tieneCoordenadas: true` incluso con latitud `0`; `BadRequestError` cuando falta longitud o latitud | Coordenadas numéricas proyectadas correctamente en HTTP (`tieneCoordenadas: true`) y `BadRequestError` lanzado ante paridad incompleta | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): definir schemas zod y repositorio de hitos cronologicos (H23) |
| **CP-H23-API-11** | Emisión Socket.io de `mision:hito_registrado`, replicación Redis Pub/Sub y rechazo de conexión anónima | Tiempo Real / Red | Socket.io / Redis | Crítica | Servidor Socket.io con `registrarMiddlewareAuthSocket` y `registrarHandlersBaseYTelemetria` | Cliente anónimo vs `ENCARGADO` autenticado ejecutando `join` a `mision:{id}`; emisión de `notificarMisionHitoRegistrado(payload)` y `procesarMensajeRedisSocket` | Bloqueo `{ ok: false }` a anónimo; emisión segmentada a Centro de Mando y `mision:{id}` con replicación multi-instancia sin duplicados locales | Verificado en test real Socket.io (`ws`) y probe en `:3001` (`ENCARGADO` `{ ok: true }`, anónimo `{ ok: false }`) | **APROBADO** | 06/12/2026 23:26 | - | feat(socket): implementar evento en tiempo real mision:hito_registrado (H23) |
| **CP-H23-API-12** | Emisión transversal no bloqueante de `mision:hito_registrado` desde operaciones tácticas activas en la rama | Integración | Services | Alta | Operaciones de despacho, aceptación, reclasificación, prioridad, reporte, rechazo, prevención y recuperación en rama actual | Ejecución de suites unitarias de servicio (`mision-aceptar`, `mision-rechazar`, `mision-reporte`, `mision-asignar-cuadrilla`, `mision.service`, `prioridad.service`, `tipologia.service`, `evento-prevencion`, `recuperacion.service`) + fallo simulado de Redis | Se invoca `emitirMisionHitoRegistrado` con `MisionHitoTimelineItem` y un fallo en broker no aborta la transacción ni el servicio | Todos los flujos presentes en la rama actual emiten el hito sin propagar errores de socket (suites unitarias aprobadas) | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): integrar emision de hitos en operaciones tacticas y OpenAPI (H23) |
| **CP-H23-API-13** | Registro del endpoint `GET /api/misiones/{id}/hitos` y esquemas asociados en `GET /openapi.json` | Contrato / OpenAPI | API / OpenAPI | Alta | Servidor API y suite `src/app/openapi.json/__tests__/route.test.ts` | `GET /openapi.json` inspeccionando `paths["/api/misiones/{id}/hitos"]` y `components.schemas` | Ruta documentada con `BearerAuth`, respuestas `200/400/401/403/404/500` y esquemas `RegistradoPorHito`, `MisionHitoTimelineItem`, `ListarHitosMisionResponse` | Ruta y esquemas confirmados en especificación `openapi 3.0.0` en vivo y en test Vitest | **APROBADO** | 06/12/2026 23:26 | - | feat(misiones): integrar emision de hitos en operaciones tacticas y OpenAPI (H23) |
| **CP-H23-API-14** | Actualización documental (`/docs/api/misiones.md`, `/docs/database/README.md`) y estabilidad de regresión (`npm test` + `eslint`) | Documentación / Regresión | Cross-Module | Alta | Repositorio limpio respecto de `src/` y documentación actualizada en commit final | Ejecución de `npm run lint` y `npm test` (119 archivos) + lectura de `docs/api/misiones.md` §3.12 / §5.10 y `docs/database/README.md` | Documentación completa de endpoint, evento `mision:hito_registrado` y tabla `mision_hito`; suite regresiva `100%` aprobada | `ESLint` limpio; `119/119` archivos (`1208/1208` tests) aprobados en `9.94s`; documentación presente en ambos archivos | **APROBADO** | 06/12/2026 23:26 | - | docs(api): documentar endpoint de hitos, evento mision:hito_registrado y tabla mision_hito (H23) |

---

## 4. Exportación Tabulada (TSV) para Hoja de Cálculo Institucional

```tsv
ID Caso	Título del Caso de Prueba	Tipo de Prueba	Nivel	Prioridad	Precondición	Datos de Prueba (Payload / Headers / Query)	Resultado Esperado	Resultado Obtenido	Estado	Fecha / Hora Ejecución	Fecha / Hora Re-Test	Solución / Commit
BUG-H23-API-01	Compatibilidad de fusión con origin/develop y cobertura en tiempo real de hitos HU-68 / HU-25 / HU-75 / HU-33	Regresión / Integración	Repositorio / Servicios	Crítica	Rama feature/h23-timeline-mision-hitos comparada contra origin/develop	git merge-tree --write-tree origin/develop HEAD + auditoría de cerrarMisionCuadrillaService, derivarIncidenteAAsistenciaSocialService, reportarCierreRecuperacionService y cerrarRecuperacionService en origin/develop	Fusión limpia (exit 0) y emisión de mision:hito_registrado en todas las operaciones tácticas integradas en develop	exit 1 con 10 conflictos de fusión; además HU-68 (MISION_COMPLETADA), HU-25 (DERIVACION_ASISTENCIA_SOCIAL) y HU-75 (REPORTE_CIERRE_RECUPERACION / OPERATIVO_CONCLUIDO) no emiten mision:hito_registrado, y HU-33 choca en evento-prevencion.service.ts	ABIERTO	06/12/2026 23:26	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H23-API-02	Proyección ortográfica correcta de etiquetas en español para códigos de hitos reales en BD y origin/develop	Funcional / Contrato	API / Schema	Media	Misiones reales con hitos PATRULLA_EN_TRANSITO (d1e10000-...-0001) y EVALUACION_COMPLETADA (d1e10000-...-0005) en PostgreSQL	GET /api/misiones/d1e10000-0000-4000-8000-000000000001/hitos y GET /api/misiones/d1e10000-0000-4000-8000-000000000005/hitos (Bearer <SUPERVISOR>)	etiqueta institucional con ortografía correcta ("Patrulla en Tránsito", "Evaluación Completada", "Misión Completada") mapeada en ETIQUETAS_HITO_MISION	HTTP 200 OK retorna "etiqueta": "Patrulla En Transito" y "etiqueta": "Evaluacion Completada" sin tildes debido a la ausencia de esos códigos en ETIQUETAS_HITO_MISION	ABIERTO	06/12/2026 23:26	(Pendiente)	Pendiente (Rechazado en Code Review)
BUG-H23-API-03	Bloqueo RBAC de suscripción WebSocket a mision:{id} y salas de Centro de Mando para roles sin misiones:leer	Seguridad / RBAC	Socket.io	Media	Servidor Socket.io activo en :3001; usuario CALL_CENTER activo sin permiso misiones:leer	WebSocket join con JWT de CALL_CENTER hacia "mision:f3800000-0000-4000-8000-000000000002", "encargado" y "administrador"	Rechazo del servidor con { ok: false } equivalente al bloqueo 403 de HTTP REST	El servidor responde {"ok":true} en las 3 salas restringidas, permitiendo al rol CALL_CENTER recibir eventos mision:hito_registrado	ABIERTO	06/12/2026 23:26	(Pendiente)	Pendiente (Rechazado en Code Review)
CP-H23-API-01	Creación y reversión idempotente del índice compuesto cronológico idx_mision_hito_mision_creado_id	Migración / BD	Base de Datos	Alta	Migración 062_mision_hito_indice_compuesto.ts y Kysely query compiler en pruebas	Ejecución unitaria up(db) y down(db) + verificación pg_indexes en PostgreSQL	SQL emite CREATE INDEX IF NOT EXISTS idx_mision_hito_mision_creado_id ON mision_hito (mision_id, creado_en ASC, id ASC) y DROP INDEX IF EXISTS en down	SQL generado y estructura en índice vivo verificados en PostgreSQL (btree (mision_id, creado_en, id))	APROBADO	06/12/2026 23:26	-	perf(db): agregar indice compuesto cronologico en mision_hito (H23)
CP-H23-API-02	Rechazo por ausencia de token Bearer JWT en GET /api/misiones/{id}/hitos	Seguridad / Auth	HTTP / Route	Crítica	Servidor API activo en localhost:3001	GET /api/misiones/f3800000-0000-4000-8000-000000000002/hitos sin cabecera Authorization	Respuesta 401 Unauthorized indicando obligatoriedad de cabecera Authorization: Bearer	HTTP 401 con {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}	APROBADO	06/12/2026 23:26	-	feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23)
CP-H23-API-03	Exigencia estricta del permiso RBAC misiones:leer en GET /api/misiones/{id}/hitos (CA-7)	Seguridad / RBAC	HTTP / Route	Crítica	Usuarios activos CALL_CENTER y BRIGADISTA sin misiones:leer	GET /api/misiones/f3800000-0000-4000-8000-000000000002/hitos con header Authorization: Bearer <TOKEN_CALL_CENTER> y <TOKEN_BRIGADISTA>	Respuesta 403 Forbidden en ambos roles no autorizados	Ambos retornaron HTTP 403 con {"message":"No cuenta con el permiso requerido: misiones:leer"}	APROBADO	06/12/2026 23:26	-	feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23)
CP-H23-API-04	Validación de parámetro de ruta id no UUID en GET /api/misiones/{id}/hitos	Validación / Contrato	HTTP / Route	Media	Sesión JWT válida con rol ENCARGADO	GET /api/misiones/no-es-uuid/hitos + Bearer <TOKEN_ENCARGADO>	Respuesta 400 Bad Request con detalle del campo id inválido	HTTP 400 con errors: [{"campo":"id","mensaje":"El identificador de la misión debe ser un UUID válido."}]	APROBADO	06/12/2026 23:26	-	feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23)
CP-H23-API-05	Respuesta 404 Not Found cuando la misión consultada no existe en mision	Funcional / Negocio	HTTP / Repository	Alta	Sesión JWT válida con rol ENCARGADO y UUID inexistente	GET /api/misiones/99999999-9999-4999-8999-999999999999/hitos + Bearer <TOKEN_ENCARGADO>	Respuesta 404 Not Found sin exponer filas huérfanas	HTTP 404 con {"message":"No se encontró ninguna misión con el identificador proporcionado."}	APROBADO	06/12/2026 23:26	-	feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23)
CP-H23-API-06	Estado vacío fiel a BD cuando la misión existe sin registros en mision_hito	Funcional / Negocio	HTTP / Repository	Alta	Misión existente sin hitos (MIS-EST-0004: d1e10000-...-0004)	GET /api/misiones/d1e10000-0000-4000-8000-000000000004/hitos + Bearer <TOKEN_ENCARGADO>	Respuesta 200 OK con data: [] sin sintetizar hitos falsos	HTTP 200 con {"message":"Hitos cronológicos de la misión obtenidos exitosamente.","data":[]}	APROBADO	06/12/2026 23:26	-	feat(misiones): implementar endpoint GET /api/misiones/[id]/hitos con rbac misiones:leer (H23)
CP-H23-API-07	Ordenamiento cronológico ascendente y desempate determinista ante inserciones concurrentes (creado_en ASC, id ASC)	Concurrencia / BD	PostgreSQL / Repo	Crítica	Misión sin hitos en transacción PostgreSQL con rollback limpio	Inserción simultánea de 2 hitos con idéntico creado_en = 2026-12-01T15:00:00.000Z y UUID ...aaa2 antes que ...aaa1 + consulta con obtenerHitosPorMisionIdRepo	Retorno ordenado estrictamente por (creado_en ASC, id ASC): primero ...aaa1, luego ...aaa2, sin persistir residuos tras rollback	Orden exacto ...aaa1 -> ...aaa2 -> MISION_CERRADA y conteo posterior al rollback igual a 0	APROBADO	06/12/2026 23:26	-	feat(misiones): definir schemas zod y repositorio de hitos cronologicos (H23)
CP-H23-API-08	Conversión exacta a hora local chilena (America/Santiago) en verano, medianoche e invierno	Funcional / Fechas	Service	Alta	Función formatearFechaHoraChile bajo zona IANA America/Santiago	Inputs UTC: 2026-12-01T02:45:09.000Z (verano -03:00), 2026-12-01T03:00:00.000Z (medianoche) y 2026-07-15T16:10:05.000Z (invierno -04:00)	Respectivamente: 30-11-2026 23:45:09, 01-12-2026 00:00:00 (sin hora 24) y 15-07-2026 12:10:05	Todos los casos validados exactamente en Vitest y verificados en respuesta REST (26-11-2026 16:29:39 para 19:29:39Z)	APROBADO	06/12/2026 23:26	-	feat(misiones): implementar servicio transversal y formateo chileno de hitos (H23)
CP-H23-API-09	Atribución del funcionario responsable (registradoPorId, registradoPor) y detalle descriptivo	Funcional / Contrato	API / Service	Alta	Misión MIS-H38-0002 con hitos asociados a Paula H38 Verificadora	GET /api/misiones/f3800000-0000-4000-8000-000000000002/hitos + Bearer <TOKEN_ENCARGADO>	Hitos ordenados (MISION_ACEPTADA, PRIORIDAD_ASIGNADA) con registradoPor: { id, nombre, email, rolNombre } y descripción íntegra	HTTP 200 devuelve 2 hitos con registradoPor.nombre = "Paula H38 Verificadora", rolNombre = "Patrulla Verificadora" y descripciones completas	APROBADO	06/12/2026 23:26	-	feat(misiones): definir schemas zod y repositorio de hitos cronologicos (H23)
CP-H23-API-10	Proyección de coordenadas GPS WGS84 (latitud, longitud, tieneCoordenadas) y validación de paridad	Funcional / Validación	Service / Repo	Alta	Hitos con coordenadas (-39.8174, -73.2145), coordenada 0, nulos y paridad incompleta en registrarHitoMisionEnTrx	latitud: "0", longitud: "-73.2458900" en servicio y latitud: -39.81422 sin longitud en repositorio	tieneCoordenadas: true incluso con latitud 0; BadRequestError cuando falta longitud o latitud	Coordenadas numéricas proyectadas correctamente en HTTP (tieneCoordenadas: true) y BadRequestError lanzado ante paridad incompleta	APROBADO	06/12/2026 23:26	-	feat(misiones): definir schemas zod y repositorio de hitos cronologicos (H23)
CP-H23-API-11	Emisión Socket.io de mision:hito_registrado, replicación Redis Pub/Sub y rechazo de conexión anónima	Tiempo Real / Red	Socket.io / Redis	Crítica	Servidor Socket.io con registrarMiddlewareAuthSocket y registrarHandlersBaseYTelemetria	Cliente anónimo vs ENCARGADO autenticado ejecutando join a mision:{id}; emisión de notificarMisionHitoRegistrado(payload) y procesarMensajeRedisSocket	Bloqueo { ok: false } a anónimo; emisión segmentada a Centro de Mando y mision:{id} con replicación multi-instancia sin duplicados locales	Verificado en test real Socket.io (ws) y probe en :3001 (ENCARGADO { ok: true }, anónimo { ok: false })	APROBADO	06/12/2026 23:26	-	feat(socket): implementar evento en tiempo real mision:hito_registrado (H23)
CP-H23-API-12	Emisión transversal no bloqueante de mision:hito_registrado desde operaciones tácticas activas en la rama	Integración	Services	Alta	Operaciones de despacho, aceptación, reclasificación, prioridad, reporte, rechazo, prevención y recuperación en rama actual	Ejecución de suites unitarias de servicio (mision-aceptar, mision-rechazar, mision-reporte, mision-asignar-cuadrilla, mision.service, prioridad.service, tipologia.service, evento-prevencion, recuperacion.service) + fallo simulado de Redis	Se invoca emitirMisionHitoRegistrado con MisionHitoTimelineItem y un fallo en broker no aborta la transacción ni el servicio	Todos los flujos presentes en la rama actual emiten el hito sin propagar errores de socket (suites unitarias aprobadas)	APROBADO	06/12/2026 23:26	-	feat(misiones): integrar emision de hitos en operaciones tacticas y OpenAPI (H23)
CP-H23-API-13	Registro del endpoint GET /api/misiones/{id}/hitos y esquemas asociados en GET /openapi.json	Contrato / OpenAPI	API / OpenAPI	Alta	Servidor API y suite src/app/openapi.json/__tests__/route.test.ts	GET /openapi.json inspeccionando paths["/api/misiones/{id}/hitos"] y components.schemas	Ruta documentada con BearerAuth, respuestas 200/400/401/403/404/500 y esquemas RegistradoPorHito, MisionHitoTimelineItem, ListarHitosMisionResponse	Ruta y esquemas confirmados en especificación openapi 3.0.0 en vivo y en test Vitest	APROBADO	06/12/2026 23:26	-	feat(misiones): integrar emision de hitos en operaciones tacticas y OpenAPI (H23)
CP-H23-API-14	Actualización documental (/docs/api/misiones.md, /docs/database/README.md) y estabilidad de regresión (npm test + eslint)	Documentación / Regresión	Cross-Module	Alta	Repositorio limpio respecto de src/ y documentación actualizada en commit final	Ejecución de npm run lint y npm test (119 archivos) + lectura de docs/api/misiones.md §3.12 / §5.10 y docs/database/README.md	Documentación completa de endpoint, evento mision:hito_registrado y tabla mision_hito; suite regresiva 100% aprobada	ESLint limpio; 119/119 archivos (1208/1208 tests) aprobados en 9.94s; documentación presente en ambos archivos	APROBADO	06/12/2026 23:26	-	docs(api): documentar endpoint de hitos, evento mision:hito_registrado y tabla mision_hito (H23)
```

---

## 5. Guía de Ejecución Replicable Paso a Paso

### 5.1. Verificación de Mergeabilidad vs `origin/develop` (`BUG-H23-API-01`)

```bash
git merge-tree --write-tree origin/develop HEAD
```

Resultado real observado (código de salida `1` — **10 conflictos de fusión**):
- `docs/api/misiones.md`
- `src/modules/eventos-atp/__tests__/evento-prevencion.test.ts`
- `src/modules/eventos-atp/evento-prevencion.repository.ts`
- `src/modules/eventos-atp/evento-prevencion.service.ts`
- `src/modules/eventos-atp/recuperacion.repository.ts`
- `src/modules/eventos-atp/recuperacion.service.ts`
- `src/modules/misiones/__tests__/mision-aceptar.service.test.ts`
- `src/modules/misiones/__tests__/mision-reporte.service.test.ts`
- `src/modules/misiones/mision.schema.ts`
- `src/modules/misiones/mision.service.ts`

### 5.2. Análisis Estático (`ESLint`) y Pruebas Automatizadas (`Vitest`)

#### Ejecución de suites específicas de HU-23
```bash
npx vitest run --reporter=verbose \
  src/lib/db/migrations/__tests__/062_mision_hito_indice_compuesto.test.ts \
  src/modules/misiones/__tests__/mision-hito.repository.test.ts \
  src/modules/misiones/__tests__/mision-hito.service.test.ts \
  src/app/api/misiones/[id]/hitos/__tests__/route.test.ts \
  src/lib/socket/__tests__/mision-hito.test.ts \
  src/app/openapi.json/__tests__/route.test.ts
```

Salida real observada:
```text
 ✓ src/lib/db/migrations/__tests__/062_mision_hito_indice_compuesto.test.ts (2 tests) 8ms
   ✓ Migración 062 - Índice compuesto cronológico en mision_hito (HU-23) (2)
     ✓ debe crear el índice compuesto (mision_id, creado_en ASC, id ASC) 5ms
     ✓ debe eliminar el índice en down de manera idempotente 1ms
 ✓ src/modules/misiones/__tests__/mision-hito.repository.test.ts (5 tests) 26ms
   ✓ MisionHito Repository (HU-23) (5)
     ✓ debe retornar null si la misión no existe 5ms
     ✓ debe retornar array vacío si la misión existe pero no tiene hitos 2ms
     ✓ debe consultar hitos ordenados cronológicamente por (creado_en ASC, id ASC) 3ms
     ✓ debe insertar hito en UPPER_SNAKE_CASE y resolver datos del registrador dentro de trx 10ms
     ✓ debe lanzar BadRequestError si se proporciona latitud sin longitud 3ms
 ✓ src/app/api/misiones/[id]/hitos/__tests__/route.test.ts (7 tests) 33ms
   ✓ Route Handler GET /api/misiones/[id]/hitos (HU-23) (7)
     ✓ debe retornar 401 si falta token Bearer válido 16ms
     ✓ debe retornar 403 si el usuario carece del permiso RBAC misiones:leer 5ms
     ✓ debe retornar 400 si el parámetro id no es un UUID válido 3ms
     ✓ debe retornar 404 si la misión no existe 2ms
     ✓ debe retornar 200 con lista vacía cuando la misión existe sin hitos 2ms
     ✓ debe retornar 200 con los hitos cronológicos formateados en hora chilena y coordenadas 2ms
     ✓ debe retornar 500 ante un error inesperado 2ms
 ✓ src/modules/misiones/__tests__/mision-hito.service.test.ts (9 tests) 16ms
   ✓ MisionHito Service (HU-23) (9)
     ✓ formatearFechaHoraChile (3)
       ✓ debe convertir correctamente UTC a hora local chilena en horario de verano (-03:00) 3ms
       ✓ debe manejar medianoche chilena sin producir hora 24:xx:xx 1ms
       ✓ debe convertir correctamente en horario estándar de invierno (-04:00) 0ms
     ✓ obtenerEtiquetaHito (1)
       ✓ debe resolver códigos canónicos conocidos y formatear códigos futuros desconocidos 1ms
     ✓ listarHitosMisionService (3)
       ✓ debe retornar null cuando la misión no existe 1ms
       ✓ debe retornar lista vacía cuando la misión existe pero no tiene hitos 1ms
       ✓ debe mapear hitos con coordenadas GPS, hora local chilena, metadatos y responsable 3ms
     ✓ registrarHitoMisionService y emitirMisionHitoRegistrado (2)
       ✓ debe persistir el hito y emitir el evento WebSocket mision:hito_registrado 2ms
       ✓ debe enriquecer al registrador y no propagar errores si el socket falla 2ms
 ✓ src/lib/socket/__tests__/mision-hito.test.ts (3 tests) 90ms
   ✓ Socket.io mision:hito_registrado (HU-23) (3)
     ✓ debe emitir mision:hito_registrado solo a salas de Centro de Mando y mision:{id}, sin broadcast global 10ms
     ✓ debe publicar en Redis Pub/Sub cuando ioInstance es null y replicar entre instancias 3ms
     ✓ debe proteger la sala mision:{id} con JWT y entregar mision:hito_registrado al cliente autenticado 76ms
 ✓ src/app/openapi.json/__tests__/route.test.ts (1 test) 329ms
   ✓ Endpoint GET /openapi.json (1)
     ✓ debe retornar la especificación OpenAPI 3.0 con la ruta /api/recursos  327ms

 Test Files  6 passed (6)
      Tests  27 passed (27)
   Start at  23:26:04
   Duration  1.75s
```

#### Suite completa y ESLint
```bash
npm run lint
npm test
```
Resultado real observado:
- `npm run lint`: salida `0` sin errores.
- `npm test`: `Test Files  119 passed (119)`, `Tests  1208 passed (1208)`, duración `9.94s`.

---

### 5.3. Pruebas Funcionales Reales sobre HTTP REST (`curl` contra `http://localhost:3001`)

#### A. Seguridad y Validaciones de Entrada (`401`, `403`, `400`, `404`)
```bash
# 1) Sin token Bearer -> 401
curl -s -w "\nHTTP:%{http_code}\n" \
  http://localhost:3001/api/misiones/f3800000-0000-4000-8000-000000000002/hitos
# {"message":"Se requiere cabecera de autenticación Authorization: Bearer <token>."}
# HTTP:401

# 2) Usuario CALL_CENTER (sin permiso misiones:leer) -> 403
curl -s -w "\nHTTP:%{http_code}\n" \
  -H "Authorization: Bearer <JWT_CALL_CENTER>" \
  http://localhost:3001/api/misiones/f3800000-0000-4000-8000-000000000002/hitos
# {"message":"No cuenta con el permiso requerido: misiones:leer"}
# HTTP:403

# 3) Usuario BRIGADISTA (sin permiso misiones:leer) -> 403
curl -s -w "\nHTTP:%{http_code}\n" \
  -H "Authorization: Bearer <JWT_BRIGADISTA>" \
  http://localhost:3001/api/misiones/f3800000-0000-4000-8000-000000000002/hitos
# {"message":"No cuenta con el permiso requerido: misiones:leer"}
# HTTP:403

# 4) Identificador no UUID -> 400
curl -s -w "\nHTTP:%{http_code}\n" \
  -H "Authorization: Bearer <JWT_ENCARGADO>" \
  http://localhost:3001/api/misiones/no-es-uuid/hitos
# {"message":"El identificador de la misión proporcionado no es un UUID válido.","errors":[{"campo":"id","mensaje":"El identificador de la misión debe ser un UUID válido."}]}
# HTTP:400

# 5) Misión inexistente -> 404
curl -s -w "\nHTTP:%{http_code}\n" \
  -H "Authorization: Bearer <JWT_ENCARGADO>" \
  http://localhost:3001/api/misiones/99999999-9999-4999-8999-999999999999/hitos
# {"message":"No se encontró ninguna misión con el identificador proporcionado."}
# HTTP:404
```

#### B. Misión sin hitos y Misión con trazabilidad GPS y hora chilena (`200 OK`)
```bash
# 6) Misión existente sin hitos (MIS-EST-0004) -> 200 data: []
curl -s -w "\nHTTP:%{http_code}\n" \
  -H "Authorization: Bearer <JWT_ENCARGADO>" \
  http://localhost:3001/api/misiones/d1e10000-0000-4000-8000-000000000004/hitos
# {"message":"Hitos cronológicos de la misión obtenidos exitosamente.","data":[]}
# HTTP:200

# 7) Misión MIS-H38-0002 con 2 hitos cronológicos, responsable y coordenadas GPS -> 200
curl -s -w "\nHTTP:%{http_code}\n" \
  -H "Authorization: Bearer <JWT_ENCARGADO>" \
  http://localhost:3001/api/misiones/f3800000-0000-4000-8000-000000000002/hitos
```

Respuesta real obtenida (`HTTP 200`):
```json
{
  "message": "Hitos cronológicos de la misión obtenidos exitosamente.",
  "data": [
    {
      "id": "b3800000-0000-4000-8000-000000000003",
      "misionId": "f3800000-0000-4000-8000-000000000002",
      "hito": "MISION_ACEPTADA",
      "etiqueta": "Misión Aceptada",
      "descripcion": "Patrulla Verificadora H38 aceptó la misión de evaluación y rectificación.",
      "registradoPorId": "d3800000-0000-4000-8000-000000000001",
      "registradoPor": {
        "id": "d3800000-0000-4000-8000-000000000001",
        "nombre": "Paula H38 Verificadora",
        "email": "patrulla.h38@valdivia.cl",
        "rolNombre": "Patrulla Verificadora"
      },
      "latitud": -39.8174,
      "longitud": -73.2145,
      "tieneCoordenadas": true,
      "metadatos": null,
      "creadoEn": "2026-11-26T19:29:39.697Z",
      "fechaLocal": "26-11-2026",
      "horaLocal": "16:29:39",
      "fechaHoraChile": "26-11-2026 16:29:39",
      "zonaHoraria": "America/Santiago"
    },
    {
      "id": "b3800000-0000-4000-8000-000000000004",
      "misionId": "f3800000-0000-4000-8000-000000000002",
      "hito": "PRIORIDAD_ASIGNADA",
      "etiqueta": "Prioridad Asignada",
      "descripcion": "Reporte de evaluación #1: Prioridad asignada en terreno a CRITICA (Sugerida: ALTA). Justificación: Se eleva a CRITICA por riesgo eléctrico activo y adulto mayor electrodependiente.",
      "registradoPorId": "d3800000-0000-4000-8000-000000000001",
      "registradoPor": {
        "id": "d3800000-0000-4000-8000-000000000001",
        "nombre": "Paula H38 Verificadora",
        "email": "patrulla.h38@valdivia.cl",
        "rolNombre": "Patrulla Verificadora"
      },
      "latitud": -39.8174,
      "longitud": -73.2145,
      "tieneCoordenadas": true,
      "metadatos": null,
      "creadoEn": "2026-11-26T19:43:39.697Z",
      "fechaLocal": "26-11-2026",
      "horaLocal": "16:43:39",
      "fechaHoraChile": "26-11-2026 16:43:39",
      "zonaHoraria": "America/Santiago"
    }
  ]
}
```

#### C. Reproducción en vivo de `BUG-H23-API-02` (Etiquetas sin tilde en BD real)
```bash
# 8) Misión MIS-EST-0001 (PATRULLA_EN_TRANSITO)
curl -s -H "Authorization: Bearer <JWT_SUPERVISOR>" \
  http://localhost:3001/api/misiones/d1e10000-0000-4000-8000-000000000001/hitos

# 9) Misión MIS-EST-0005 (EVALUACION_COMPLETADA)
curl -s -H "Authorization: Bearer <JWT_SUPERVISOR>" \
  http://localhost:3001/api/misiones/d1e10000-0000-4000-8000-000000000005/hitos
```
Fragmentos reales observados (`HTTP 200`):
- `"hito": "PATRULLA_EN_TRANSITO"`, `"etiqueta": "Patrulla En Transito"`
- `"hito": "EVALUACION_COMPLETADA"`, `"etiqueta": "Evaluacion Completada"`

---

### 5.4. Verificación en Vivo de Salas Socket.io (`BUG-H23-API-03`) y Desempate Concurrente en PostgreSQL

1. **Suscripción en vivo contra `ws://127.0.0.1:3001/socket.io/?EIO=4&transport=websocket`:**
   - Cliente **anónimo** intentando `join` a `mision:f3800000-0000-4000-8000-000000000002` y `encargado`:
     `{"ok":false,"error":"Se requiere autenticación JWT para suscribirse a la sala '...'."}`
   - Cliente **`ENCARGADO`** autenticado ejecutando `join` a `mision:f3800000-0000-4000-8000-000000000002`, `encargado`, `sala:encargados`:
     `{"ok":true}` en todas.
   - Cliente **`CALL_CENTER`** (rol sin permiso `misiones:leer`, rechazado con `403` vía REST) ejecutando `join` a `mision:f3800000-0000-4000-8000-000000000002`, `encargado` y `administrador`:
     `{"ok":true}` en las tres salas (**confirma `BUG-H23-API-03`**).

2. **Desempate cronológico concurrente en PostgreSQL (`ROLLBACK` automático sin mutar datos):**
   - Inserción en transacción de `...aaa2` (`REPORTE_PARCIAL`, `2026-12-01T15:00:00.000Z`) antes que `...aaa1` (`LLEGADA_TERRENO`, `2026-12-01T15:00:00.000Z`), más `registrarHitoMisionEnTrx` con `"mision_cerrada"`.
   - Salida observada:
     - `INSERTADO_TRX: {"hito":"MISION_CERRADA","registrador":"Encargado de Operaciones","rol":"Encargado"}`
     - `ORDEN_CONCURRENTE_POSTGRES: [{"id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1","hito":"LLEGADA_TERRENO",...},{"id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2","hito":"REPORTE_PARCIAL",...},{"id":"a1040503-a7cd-4435-94ae-1ac3cfb5f8c0","hito":"MISION_CERRADA",...}]`
     - `POST_ROLLBACK_COUNT: 0`

---

## 6. Matriz de Trazabilidad de Criterios de Aceptación (CA)

| Criterio / Subtarea Backend HU-23 | Cobertura de Implementación Observada | Evidencia / Casos Asociados | Estado Final |
|---|---|---|---|
| **CA-1 / UI (Centro de Mando):** Componente visual `MisionTimeline` con CSS Modules sin emojis | Fuera de alcance directo del repositorio `api` (corresponde a `sgrai-web`, habilitado por contrato OpenAPI y DTO `MisionHitoTimelineItem`). | Contrato expuesto en `GET /openapi.json` (`CP-H23-API-13`). | **N/A (Frontend Web)** |
| **CA-2:** Consultar hitos de `mision_hito` asociados al `mision_id`, ordenados cronológicamente | `obtenerHitosPorMisionIdRepo` ordena por `(creado_en ASC, id ASC)` respaldado por migración `062` (`idx_mision_hito_mision_creado_id`). | `CP-H23-API-01`, `CP-H23-API-06`, `CP-H23-API-07`. | **CUMPLIDO** |
| **CA-3:** Registrar y mostrar fecha/hora local chilena, tipo de hito legible, responsable (`registrado_por_id`) y descripción | `formatearFechaHoraChile` (`America/Santiago`), `registradoPor`, `descripcion` e `hito/etiqueta` implementados; **con brecha ortográfica** en etiquetas ausentes del catálogo (`PATRULLA_EN_TRANSITO`, `EVALUACION_COMPLETADA`, `MISION_COMPLETADA`). | `CP-H23-API-08`, `CP-H23-API-09`, **`BUG-H23-API-02`**. | **PARCIAL (`BUG-H23-API-02`)** |
| **CA-4:** Coordenadas GPS para visualizar posición en mapa | Proyección de `latitud`, `longitud`, `tieneCoordenadas: boolean` y validación de paridad en `RegistrarHitoMisionInputSchema`. | `CP-H23-API-10`. | **CUMPLIDO** |
| **CA-5:** Emisión WebSocket en tiempo real `mision:hito_registrado` sin recargar página | Emitido en operaciones presentes en la rama (`CP-H23-API-12`) con Redis Pub/Sub; **incompleto frente a flujos de `origin/develop` (`HU-68`, `HU-25`, `HU-75`)** y **sin filtro RBAC `misiones:leer` en salas Socket.io**. | `CP-H23-API-11`, `CP-H23-API-12`, **`BUG-H23-API-01`**, **`BUG-H23-API-03`**. | **PARCIAL (`BUG-H23-API-01`, `BUG-H23-API-03`)** |
| **CA-6 / UI:** Estilos CSS Modules basados en tokens institucionales sin emojis | Fuera de alcance directo del repositorio `api` (corresponde a `sgrai-web`); el backend provee etiquetas textuales sobrias sin emojis (`etiqueta`). | `CP-H23-API-09` (revisado junto a `BUG-H23-API-02`). | **N/A (Frontend Web)** |
| **CA-7:** El endpoint `GET /api/misiones/{id}/hitos` debe requerir permiso RBAC `misiones:leer` | Validación estricta en REST (`exigirUsuarioId` + `verificarPermiso(usuarioId, "misiones:leer")`), comprobado con `401` y `403`. | `CP-H23-API-02`, `CP-H23-API-03`, `CP-H23-API-04`, `CP-H23-API-05`. | **CUMPLIDO (REST)** |
| **Subtarea Docs / OpenAPI:** Documentación de tabla, API y catálogo WebSocket | `docs/database/README.md`, `docs/api/misiones.md` (§3.12 y §5.10) y `/openapi.json` actualizados; `docs/api/misiones.md` requiere resolver conflicto con `origin/develop`. | `CP-H23-API-13`, `CP-H23-API-14`, **`BUG-H23-API-01`**. | **PARCIAL (`BUG-H23-API-01`)** |

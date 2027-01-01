# AGENTS.md — `sgrai-api` (`api/`)

Este archivo define el contexto arquitectónico, la estructura interna y las reglas operativas para cualquier asistente de IA que trabaje sobre `sgrai-api` (`api@0.14.0`), el **backend monolítico** del Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI) de la Dirección de Gestión de Riesgos de Desastres (DGRD) de la Ilustre Municipalidad de Valdivia.

---

## 1. Rol del Repositorio y Naturaleza Monolítica

`sgrai-api` es el **único backend** del sistema. Es un **monolito modular** contra una única base de datos relacional (`PostgreSQL 16 + PostGIS`). Toda regla de negocio, autorización RBAC, validación canónica, cálculo y persistencia vive aquí.

Dos clientes de presentación consumen esta API por HTTPS/REST y Socket.IO, sin contener lógica de negocio propia:
- `sgrai-web` (`../web/`) — Portal Ciudadano, Call Center, Centro de Mando, Dashboard Estratégico, Administración y Asistencia Social.
- `sgrai-pwa` (`../web-app/`) — App móvil de terreno (Patrulla Verificadora y Delegado de Cuadrilla).

> No dividas este repositorio en microservicios separados por módulo sin una decisión arquitectónica explícita y documentada.

---

## 2. Stack Tecnológico y Estructura Interna

- **Runtime & Framework:** Node `24.11.1`, Next.js `16.5.3` (`output: "standalone"`, `agentRules: false`) con servidor custom `src/server.ts` (Next.js + Socket.IO + Redis Pub/Sub) y `src/proxy.ts` (middleware Next.js 16).
- **Base de Datos:** PostgreSQL 16 + PostGIS mediante **Kysely** (query builder tipado, sin ORM).
- **Caché y Tiempo Real:** Redis 7 (`ioredis`, canal `sgrai:socket-events`) y `socket.io` (con degradación elegante a PostgreSQL/memoria si Redis no está disponible).
- **Validación y Contrato:** Zod v4 + `@asteasolutions/zod-to-openapi` (spec en `src/lib/openapi/index.ts`, expuesto en `GET /openapi.json`).
- **Seguridad:** JWT (`jose`, `HttpOnly` cookie `sgrai_auth_token` para web y `Authorization: Bearer` para PWA/API), `bcryptjs`, revocación de sesiones, rate-limiting distribuido, auditoría de seguridad (`src/lib/logging/`) y escaneo antivirus (ClamAV).
- **Testing:** Vitest (`npm test`).

### Organización de `src/`

- `src/server.ts`: Arranque del servidor HTTP + Next.js + Socket.IO.
- `src/proxy.ts`: Interceptación de peticiones (cabeceras, CORS/seguridad).
- `src/lib/`: Infraestructura transversal (`config`, `db`, `logging`, `mail`, `openapi`, `redis`, `security`, `shared`, `socket`, `test-utils`).
- `src/modules/` (**11 módulos de dominio**):
  | Módulo | Responsabilidad |
  |---|---|
  | `incidentes` | Avisos, registro manual/ciudadano, clasificación tipológica, prioridad base por grupo familiar, derivación a cuadrante y ciclo ICS |
  | `misiones` | Despacho, aceptación/rechazo motivado, hitos, llegadas GPS, reportes de terreno y cierre de misiones |
  | `recursos-y-personal` | Inventario logístico (incl. clase/tipo COGRID), personal, cuadrantes, patrullas verificadoras y cuadrillas |
  | `eventos-atp` | Eventos de Alerta Temprana Preventiva, prevención (puntos críticos), recuperación y asistencia social (FIBE) |
  | `evidencia` | Carga, validación y resguardo de adjuntos multimedia |
  | `geolocalizacion` | Límites de cuadrantes, mapas operativos y telemetría |
  | `notificaciones` | Alertas internas y notificaciones de terreno |
  | `seguridad` | Autenticación, recuperación de contraseña, RBAC, CRUD de roles y asignación atómica de permisos |
  | `sistema` | Información operativa del sistema/servicios (`/api/sistema/info`) y CRUD de tipos de afectación (`tipo_incidente`) |
  | `reporteria-y-analitica` | Estadísticas de dashboard y generación de informes oficiales SENAPRED (Informe Alfa 37G PDF/CSV) |
  | `shared` | Utilidades y tipos compartidos de dominio |
- `src/app/api/` (**18 grupos de rutas**): `catalogos`, `cuadrantes`, `cuadrillas`, `dashboard`, `eventos-atp`, `evidencia`, `geolocalizacion`, `health`, `incidentes`, `misiones`, `patrullas`, `personal`, `puntos-criticos`, `recursos`, `reportes`, `seguridad`, `sistema`, `terreno`.

---

## 3. Modelo de Datos y Migraciones Kysely (`001`–`006` v1.0)

- **Esquema tipado:** `src/lib/db/types.ts` y migrador estricto en `src/lib/db/migrator.ts` (`allowUnorderedMigrations: false`).
- **6 migraciones fundacionales** en `src/lib/db/migrations/`:
  - `001_esquema_seguridad_y_organizacion.ts`
  - `002_esquema_incidentes_y_evidencia.ts`
  - `003_esquema_operaciones_terreno_y_recursos.ts`
  - `004_esquema_atp_prevencion_recuperacion_y_social.ts`
  - `005_catalogos_base_y_matriz_rbac.ts` (4 cuadrantes base, 9 roles con `es_sistema = true`, 63 permisos, 44 implicaciones y 128 asignaciones `rol_permiso`)
  - `006_integridad_auditoria.ts` (`integrity_hash` en `auditoria_seguridad` y `ON DELETE RESTRICT` en `log_cambios_usuarios`).
- **Reglas de persistencia y ciberseguridad (`PCG-CIB-001`):**
  - **Cero usuarios y credenciales en migraciones:** las migraciones nunca deben insertar usuarios, hashes bcrypt ni `DEFAULT` en `usuario.password_hash`; `rol_permiso.asignado_por_id` debe omitirse (`NULL`) en migraciones del sistema.
  - Usa `.forUpdate()` en transacciones con riesgo de concurrencia.
  - Nunca absorbas errores SQL dentro de `db.transaction()` (evita estado abortado `25P02`).
  - Documenta cambios de tablas/columnas en [../docs/base-de-datos/diccionario-de-datos.md](../docs/base-de-datos/diccionario-de-datos.md).

---

## 4. Reglas de Negocio Críticas

- **Sistema de Comando de Incidentes (ICS):** Operaciones (completa) y Logística (parcial). Planificación y Finanzas fuera de alcance.
- **Ciclo de vida de incidente (`incidente.estado`, siempre en mayúsculas):**
  `REPORTADO → DERIVADO_CUADRANTE → VERIFICANDO → EN_ATENCION → NO_ABORDABLE / RESUELTO`.
- **Liberación de Patrulla Verificadora:** Al escalar y despachar una cuadrilla u otro recurso, la patrulla verificadora queda automáticamente liberada (`DISPONIBLE`).
- **Rechazo motivado:** Las cuadrillas y patrullas deben ingresar justificación obligatoria al rechazar una misión.
- **Prevención y Recuperación:** Se pueden despachar operativos sobre puntos críticos sin exigir un incidente formal previo.
- **Alerta Temprana Preventiva (ATP):** Agrupa transversalmente incidentes, prevención, recuperación y asistencia social bajo una misma contingencia.
- **Asistencia Social y Exclusión de DIDECO:** No existe módulo de albergues ni integración con DIDECO. La vulnerabilidad social usa `requiere_asistencia_social` y deriva al levantamiento de la Ficha FIBE por la Asistente Social de la DGRD.
- **Reportería SENAPRED:** Generación de Informe Alfa 37G (PDF/CSV) con auditoría.
- **Roles y Configuración del Sistema:**
  - Permisos granulares: `seguridad:roles:leer`, `seguridad:roles:gestionar`, `seguridad:roles:crear`, `seguridad:roles:eliminar`, `sistema:configuracion:leer`, `sistema:configuracion:editar`.
  - Todos los roles del sistema (`es_sistema = true`) están protegidos contra eliminación (`403 Forbidden`); roles con usuarios asignados retornan `409 Conflict`.
  - Un tipo de afectación (`tipo_incidente`) referenciado por incidentes no puede eliminarse físicamente (`409 Conflict`) y debe desactivarse vía `PATCH`.

---

## 5. Contrato OpenAPI y Comandos Esenciales

Todo endpoint nuevo o modificado debe validar con **Zod** y registrarse en `src/lib/openapi/index.ts` para que `/openapi.json` sea la única fuente de verdad para `web/` y `web-app/`.

### Entorno Local y Scripts

- **Docker local (`docker-compose.yml`):** PostgreSQL en `127.0.0.1:5001` (`sgrai` / `sgrai_dev`, BD `sgrai`), Redis en `127.0.0.1:6001` (`sgrai_redis_dev`), API en `:4001`.
- **Comandos clave (ejecutar dentro de `api/`):**
  ```bash
  docker compose up -d postgres redis   # Levantar BD y Redis locales
  npm run db:migrate                    # Aplicar migraciones Kysely (001–006, sin usuarios)
  npm run db:migrate:status             # Consultar estado de migraciones
  npm run db:migrate:down -- --confirm  # Revertir última migración (contingencia)
  npm run db:apply-privileges           # Aplicar 3 roles BD y matriz tabla por tabla
  npm run db:bootstrap-admin            # Crear 1er ADMIN real en producción (BOOTSTRAP_ADMIN_*)
  npm run db:purge-demo-users           # Auditar (--dry-run) o purgar (--apply) cuentas demo heredadas
  npm run db:seed                       # Semillas dev + QA (bloqueado en NODE_ENV=production)
  npm run arco:export                   # Exportación ARCO (--rut <RUT>)
  npm run arco:anonymize                # Anonimización ARCO (--rut <RUT> --ticket <ID> [--apply])
  npm run dev                           # Servidor dev (tsx watch src/server.ts)
  npm test                              # Suite Vitest
  npm run typecheck                     # next typegen + tsc --noEmit
  npm run lint                          # ESLint
  npm run build                         # Build de producción
  ```

---

## 6. Referencias a Documentación (`sgrai-docs`)

- **Índice y rutas API:** [../docs/api/README.md](../docs/api/README.md) · [../docs/api/inventario-rutas.md](../docs/api/inventario-rutas.md) · [../docs/api/estandar-filtros-listados.md](../docs/api/estandar-filtros-listados.md)
- **Especificaciones por dominio:** [../docs/api/seguridad.md](../docs/api/seguridad.md) · [../docs/api/sistema.md](../docs/api/sistema.md) · [../docs/api/incidentes.md](../docs/api/incidentes.md) · [../docs/api/misiones.md](../docs/api/misiones.md) · [../docs/api/eventos-atp.md](../docs/api/eventos-atp.md) · [../docs/api/recursos-y-personal.md](../docs/api/recursos-y-personal.md) · [../docs/api/evidencia.md](../docs/api/evidencia.md) · [../docs/api/geolocalizacion.md](../docs/api/geolocalizacion.md) · [../docs/api/asistencia-social.md](../docs/api/asistencia-social.md) · [../docs/api/reporteria-y-analitica.md](../docs/api/reporteria-y-analitica.md) · [../docs/api/contratos-terreno.md](../docs/api/contratos-terreno.md)
- **Base de datos y seguridad:** [../docs/base-de-datos/diccionario-de-datos.md](../docs/base-de-datos/diccionario-de-datos.md) · [../docs/ciberseguridad/AUTENTICACION_Y_CLIENTES.md](../docs/ciberseguridad/AUTENTICACION_Y_CLIENTES.md) · [../docs/ciberseguridad/MATRIZ_ROLES_Y_PERMISOS_RBAC.md](../docs/ciberseguridad/MATRIZ_ROLES_Y_PERMISOS_RBAC.md)
- **Operaciones y QA:** [../docs/operaciones/manual-devops.md](../docs/operaciones/manual-devops.md) · [../docs/qa/registro-defectos-api.md](../docs/qa/registro-defectos-api.md)

---

## 7. Flujo de Desarrollo

- **Ramas:** Git Flow (`develop` como rama base).
- **Commits:** Conventional Commits firmados con GPG (`git commit -S`).
- **Documentación:** Todo cambio de endpoints debe reflejarse en `../docs/api/` dentro del mismo PR.

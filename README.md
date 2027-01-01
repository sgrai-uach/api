# sgrai-api

Backend monolitico del Sistema de Gestion de Recursos para Atencion de Incidentes (SGRAI), desarrollado para la Direccion de Gestion de Riesgos de Desastres de la Municipalidad de Valdivia.

Este repositorio concentra toda la logica de negocio del sistema. Los clientes de presentacion (`sgrai-web` y `sgrai-pwa`) consumen esta API exclusivamente por HTTPS/REST y Socket.io, sin implementar logica de negocio propia.

---

## Stack tecnologico

| Componente | Tecnologia |
|---|---|
| Framework | Next.js (API Routes / Route Handlers) con TypeScript |
| Base de datos | PostgreSQL con extension PostGIS (datos espaciales) |
| Query builder | Kysely |
| Validacion | Zod |
| Cache y colas | Redis (ioredis) |
| Tiempo real | Socket.io |
| Especificacion API | OpenAPI generado automaticamente desde Zod (zod-to-openapi) |
| Infraestructura | Docker + Docker Compose, Caddy como reverse proxy |

---

## Requisitos previos

- Node.js 20 o superior
- npm
- Docker y Docker Compose (para levantar PostgreSQL y Redis)

---

## Inicio rapido

1. Clonar el repositorio:

```bash
git clone git@github.com:sgrai-uach/api.git
cd api
```

2. Instalar dependencias:

```bash
npm install
```

3. Configurar variables de entorno:

```bash
cp .env.example .env
```

Generar un secreto JWT aleatorio (`openssl rand -base64 48`) y asignarlo en `JWT_SECRET=` dentro de `.env` (debe ser **exactamente el mismo** que en `web/.env` y `web-app/.env`). Si vas a levantar la API con Docker (`docker compose up -d --build`) o en producción, genera también `DATA_ENCRYPTION_KEY=` (`openssl rand -hex 32`).

4. Levantar servicios de infraestructura (PostgreSQL, Redis, Mailpit y ClamAV):

```bash
docker compose up -d postgres redis mailpit clamav
```

5. Aplicar migraciones y semillas desde el host (solo desarrollo/QA; bloqueado automáticamente si `NODE_ENV=production`), e iniciar el servidor de desarrollo:

```bash
npm run db:migrate && npm run db:seed   # Esquema v1.0 (001–006, 0 usuarios) + seeds base/QA (o `npm run db:seed:base` para datos limpios)
npm run dev
```

> **Provisión inicial en producción (sin seeds):** tras `npm run db:migrate` (que crea únicamente esquema y catálogos con **0 usuarios**), ejecutar `npm run db:apply-privileges` y `npm run db:bootstrap-admin` pasando `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_RUT`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_ADMIN_NOMBRES` y `BOOTSTRAP_ADMIN_APELLIDOS` por variables de entorno efímeras. Para sanear cuentas demo heredadas existe `npm run db:purge-demo-users` (`--dry-run` / `--apply`).

El servidor estará disponible en `http://localhost:4001`. Verificar con `GET /api/health`.

> **Credenciales de desarrollo (`Valdivia2026!`):** `admin@valdivia.cl` (`ADMIN`), `encargado@valdivia.cl` (`ENCARGADO`), `supervisor@valdivia.cl` (`SUPERVISOR` / Encargado Comunal), `callcenter@valdivia.cl` (`CALL_CENTER`), `lider.{norte,sur,costa,callecalle}@valdivia.cl` (`LIDER_CUADRANTE`), `delegado@valdivia.cl` (`CAPATAZ_CUADRILLA`), `pedro.patrulla@valdivia.cl` (`PATRULLA_VERIFICADORA`) y `asistente.social@valdivia.cl` (`ASISTENTE_SOCIAL`).

### Scripts operativos principales

| Comando | Descripción |
|---|---|
| `npm run db:migrate` / `db:migrate:status` / `db:migrate:down -- --confirm` | Ejecuta, consulta estado o revierte migraciones Kysely (`001`–`006`) |
| `npm run db:apply-privileges` | Aplica matriz de mínimo privilegio (3 roles BD y auditoría *append-only*) |
| `npm run db:bootstrap-admin` | Crea el primer `ADMIN` real en producción por variables efímeras |
| `npm run db:purge-demo-users -- --dry-run \| --apply` | Audita o elimina/neutraliza cuentas demo heredadas |
| `npm run db:seed` / `db:seed:base` | Pobla datos de desarrollo/QA (bloqueado si `NODE_ENV=production`) |
| `npm run arco:export` / `arco:anonymize` | Exportación y anonimización ARCO (`--rut`, `--ticket`, `--apply`) |

---

## Estructura del proyecto

```
src/
  app/
    api/
      health/route.ts         Endpoint de health check
  lib/
    db/                       Configuracion de Kysely (PostgreSQL + PostGIS)
    redis/                    Configuracion de ioredis
    socket/                   Configuracion de Socket.io
    openapi/                  Generacion del spec OpenAPI desde Zod
  modules/
    incidentes/               Registro, clasificacion y gestion de incidentes
    misiones/                 Asignacion de misiones, bitacora, informes finales
    recursos-y-personal/      Gestion de recursos, personal, cuadrillas y delegaciones
    eventos-atp/              Eventos de recuperacion, prevencion y asistencia social
    evidencia/                Adjuntos y reportes de terreno
    notificaciones/           Envio de notificaciones
    geolocalizacion/          Ubicacion y mapa interactivo
    seguridad/                Autenticacion, roles, permisos e informantes
    reporteria-y-analitica/   Informes y estadisticas (incluye Informe Alfa 37G)
docs/
  api/                        Documentacion tecnica de la API por modulo
```

---

## Infraestructura con Docker

Antes de levantar los contenedores, asegúrate de haber creado `.env` desde `.env.example` y completado `JWT_SECRET` (idéntico en `api/.env`, `web/.env` y `web-app/.env`) y `DATA_ENCRYPTION_KEY`.

Para levantar todo el stack de backend (`API + PostgreSQL + Redis + Mailpit + ClamAV`) y crear la red compartida `red_taller_software`:

```bash
docker compose up -d --build
```

Para levantar solo los servicios de infraestructura durante desarrollo local:

```bash
docker compose up -d postgres redis mailpit clamav
```

Puertos locales expuestos: API `:4001`, PostgreSQL `:5001` (`sgrai`/`sgrai_dev`), Redis `:6001` (`sgrai_redis_dev`), Mailpit UI `:9001` / SMTP `:9101`, ClamAV `:8001`.

---

## Flujo de trabajo de desarrollo

- **Ramas:** Gitflow (`main`, `develop`, `feature/*`, `release/*`, `hotfix/*`).
- **Versionado:** SemVer.
- **Commits:** Conventional Commits.
- **Integracion:** toda funcionalidad nace en una rama `feature/*` desde `develop`, pasa por PR con Pair Review y PO Review obligatorias antes de merge.

---

## Contrato con los frontends

Los clientes `sgrai-web` y `sgrai-pwa` dependen de esta API. El contrato se mantiene mediante:

1. Esquemas Zod en cada endpoint que validan request/response.
2. Spec OpenAPI generado automaticamente desde esos esquemas.
3. El spec se expone en `GET /openapi.json` para que los frontends generen tipos automaticamente.

Cualquier cambio breaking requiere coordinacion explicita con los equipos de frontend antes de mergear.

---

## Documentacion de la API

La documentacion tecnica de cada modulo se encuentra en `sgrai-docs` (`docs/api/`). Se crea y actualiza como parte del mismo PR que agrega o modifica endpoints.

---

## Licencia

Uso interno. Municipalidad de Valdivia -- Direccion de Gestion de Riesgos de Desastres.

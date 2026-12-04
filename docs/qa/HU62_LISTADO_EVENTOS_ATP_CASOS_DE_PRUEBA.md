# Casos de Prueba API — HU-62 Listado de Eventos ATP

> **Historia:** H62 — Listado de Eventos ATP con resumen de entidades  
> **Repositorio:** `sgrai-api`  
> **Rama:** `feature/h62-listado-eventos-atp`

## Alcance del issue

H62 incorpora el permiso `eventos_atp:leer` y lo asigna formalmente al rol **Administrador** y al **Encargado del Centro de Mando**. Esta asignación es parte de los criterios de aceptación de la historia, no una configuración opcional.

La lectura del listado, del detalle y del resumen queda separada de `eventos_atp:crear`. Se acepta `eventos_atp:leer` o `eventos_atp:vincular` para mantener la compatibilidad con los selectores y paneles del contrato H60. Las mutaciones de vinculación mantienen su propio permiso.

## Preparación

1. Aplicar migraciones: `npm run db:migrate`.
2. Verificar la migración `076_evento_atp_lectura.ts`.
3. Contar con un usuario Administrador y un usuario Encargado activos.
4. Contar con al menos un Evento ATP con entidades vinculadas de los cuatro tipos y otro evento sin entidades.

## Casos de prueba

### CP-API-H62-01 — Migración del permiso

- **Dado** un entorno con la migración `076` aplicada,
- **cuando** se consulta la tabla `permiso`,
- **entonces** existe `eventos_atp:leer`.
- **Y** existe una asignación en `rol_permiso` para Administrador y Encargado.

### CP-API-H62-02 — Acceso del Administrador

- **Dado** un JWT de Administrador,
- **cuando** se llama `GET /api/eventos-atp`,
- **entonces** responde `200`.

### CP-API-H62-03 — Acceso del Encargado

- **Dado** un JWT de Encargado con `eventos_atp:leer`,
- **cuando** se llama `GET /api/eventos-atp`, `GET /api/eventos-atp/{id}` y `GET /api/eventos-atp/{id}/resumen`,
- **entonces** los tres responden `200`.

### CP-API-H62-04 — Acceso denegado

- **Dado** un usuario autenticado sin `eventos_atp:leer` ni `eventos_atp:vincular` y sin rol Administrador,
- **cuando** se llama cualquiera de los tres endpoints de lectura,
- **entonces** responde `403` con un mensaje que menciona ambos permisos.

### CP-API-H62-05 — Listado vacío

- **Dado** un conjunto de filtros sin coincidencias,
- **cuando** se llama `GET /api/eventos-atp`,
- **entonces** responde `200`,
- **y** `data` es `[]`,
- **y** `total` es `0`,
- **y** `meta.total` es `0`.
- **Nunca** responde `404`.

### CP-API-H62-06 — Filtro por estado

- **Cuando** se consulta `?estado=ACTIVO`, `?estado=FINALIZADO` o `?estado=TODOS`,
- **entonces** el listado se restringe al estado solicitado o no filtra en el caso de `TODOS`.

### CP-API-H62-07 — Filtro por tipo de amenaza

- **Cuando** se consulta `?tipoAmenaza=METEOROLOGICA`,
- **entonces** solo se devuelven eventos de esa amenaza.
- **Y** un valor fuera del enum responde `400`.

### CP-API-H62-08 — Filtro por vigencia

- **Dado** un evento cuya vigencia intersecta el rango,
- **cuando** se consulta `?fechaDesde=2026-05-01&fechaHasta=2026-05-31`,
- **entonces** el evento aparece aunque haya comenzado antes del rango.
- **Y** un evento cuya vigencia no intersecta el rango no aparece.
- **Y** `fechaDesde > fechaHasta` responde `400`.

### CP-API-H62-09 — Búsqueda textual

- **Cuando** se consulta `?busqueda=frontal`,
- **entonces** se buscan coincidencias por `codigo` o `nombre` sin distinguir mayúsculas.
- **Y** los comodines `%` y `_` se tratan como texto, no como patrones.

### CP-API-H62-10 — Paginación H34

- **Cuando** se consulta `?page=2&limit=10`,
- **entonces** la respuesta incluye `meta.page = 2`, `meta.limit = 10`, `meta.total`, `meta.totalPages`, `total` y `totalPages` coherentes.

### CP-API-H62-11 — Resumen con contadores

- **Dado** un evento con 8 incidentes, 3 eventos de prevención, 2 recuperaciones y 1 asistencia social,
- **cuando** se llama `GET /api/eventos-atp/{id}/resumen`,
- **entonces** responde `200` y `contadores` contiene:
  - `incidentes: 8`
  - `eventosPrevencion: 3`
  - `recuperaciones: 2`
  - `eventosAsistenciaSocial: 1`
  - `total: 14`.

### CP-API-H62-12 — Resumen sin entidades

- **Dado** un evento sin entidades vinculadas,
- **cuando** se llama al resumen,
- **entonces** todos los contadores y el total son `0`.

### CP-API-H62-13 — Resumen inexistente

- **Cuando** se llama al resumen con un UUID que no existe,
- **entonces** responde `404`.

### CP-API-H62-14 — UUID inválido

- **Cuando** se llama al resumen con un identificador no UUID,
- **entonces** responde `400`.

### CP-API-H62-15 — Contadores y borrado lógico

- **Dado** un evento de prevención inactivo o con `eliminado_en`,
- **cuando** se calcula el resumen,
- **entonces** no se cuenta.
- **Y** los registros de recuperación y asistencia social con `eliminado_en` tampoco se cuentan.

### CP-API-H62-16 — Sin N+1

- **Cuando** se lista una página con múltiples eventos,
- **entonces** el total de entidades se obtiene con consultas agrupadas por tabla, sin una consulta por evento.

## Evidencia requerida

- Salida de `npm run test` con los casos H62.
- Salida de `npx tsc --noEmit`.
- Salida de `npm run lint`.
- Consulta SQL de verificación de `rol_permiso` para Administrador y Encargado.
- Respuesta real de `GET /api/eventos-atp` vacío y de `GET /api/eventos-atp/{id}/resumen`.

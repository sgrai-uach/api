# API de Reportería y Analítica (Dashboard Estadístico)

Este documento describe el módulo de **Reportería y Analítica** de `sgrai-api`, encargado de consolidar indicadores estratégicos de gestión para el rol **Supervisor Estratégico** (y **Administrador**).

---

## 1. Endpoint Disponible

| Método | Ruta | Propósito | Permiso RBAC Requerido |
|---|---|---|---|
| `GET` | `/api/dashboard/estadisticas` | Retorna KPIs consolidados, nivel de consumo de inventario y alertas `BAJO_STOCK`, incidentes mensuales por estado y tipología, y tiempos promedio de respuesta/resolución por delegación municipal. | `dashboard:estadisticas:leer` |

El detalle completo de parámetros de consulta (`periodo`, `delegacionId`, `estado`, `fechaDesde`, `fechaHasta`, `eventoAtpId`, `busqueda`) y estructura de respuesta vive en la especificación OpenAPI generada (`GET /openapi.json`).

---

## 2. Reglas de Negocio y Cálculos Aplicados

1. **Zona horaria y rango temporal (`America/Santiago`):**
   - Si no se envían `fechaDesde` ni `fechaHasta`, el endpoint aplica el preset `mes_actual` (desde el día `1` del mes en curso hasta la fecha actual en Chile) o el preset solicitado (`mes_actual`, `trimestre` de últimos 3 meses calendario, `anio` desde el 1 de enero).
   - Si se envía `fechaDesde` sin `fechaHasta`, se valida el rango efectivo `[fechaDesde, hoy]` en `America/Santiago`, rechazando con `400 Bad Request` fechas posteriores a hoy o rangos mayores a **366 días**.
   - El rango total entre `fechaDesde` y `fechaHasta` no puede superar los **366 días** (estándar H51).
2. **Inventario y alertas `BAJO_STOCK`:**
   - Se calculan sobre recursos activos (`eliminado_en IS NULL`) aplicando la disponibilidad operativa (`calcularDisponibilidadOperativa`): un recurso está en `BAJO_STOCK` cuando su stock disponible (`cantidad_inventario - cantidad_en_uso`) es mayor que `0` y menor o igual a `cantidad_minima` (con `cantidad_minima > 0`), o cuando su estado base registrado es `BAJO_STOCK`.
   - El listado `alertasBajoStock` se ordena priorizando los recursos con menor stock disponible y mayor porcentaje de uso.
3. **Incidentes mensuales por estado y tipología:**
   - Se rellenan todos los meses calendario del rango (`YYYY-MM`) para mantener series continuas en los gráficos.
   - La tipología prioriza `tipo_incidente.nombre` y hace fallback a `incidente.tipo_afectacion`.
4. **Tiempos promedio de respuesta y resolución:**
   - **Respuesta:** diferencia en minutos entre `incidente.creado_en` y la primera misión asociada no cancelada ni rechazada (`mision.estado NOT IN ('CANCELADA', 'RECHAZADA')`, usando `COALESCE(mision.fecha_inicio, mision.creado_en)`).
   - **Resolución:** para incidentes en estado `RESUELTO`, diferencia en minutos entre `incidente.creado_en` y `COALESCE(incidente.fecha_cierre, MAX(mision.fecha_cierre), incidente.actualizado_en)`.
   - Los KPIs globales de tiempo se calculan como promedios ponderados por el número de incidentes medidos en cada delegación.

---

## 3. Errores Esperables

- **`400 Bad Request`**: `delegacionId` o `eventoAtpId` con formato UUID inválido, fecha inexistente (ej. `2026-02-30`), `fechaDesde > fechaHasta` o rango mayor a 366 días.
- **`401 Unauthorized`**: Token JWT ausente, inválido o expirado.
- **`403 Forbidden`**: El usuario autenticado no posee el permiso `dashboard:estadisticas:leer`.

---

## 4. Trazabilidad con Frontends

- **Vista Web (`sgrai-web`):** `/gestion/dashboard` — ver manual de usuario [`H45-dashboard-estadistico-supervisor.md`](../../../web/docs/manuals/H45-dashboard-estadistico-supervisor.md).

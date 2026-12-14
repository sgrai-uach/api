# API de Reportería y Analítica (Dashboard Estadístico)

Este documento describe el módulo de **Reportería y Analítica** de `sgrai-api`, encargado de consolidar indicadores estratégicos de gestión para el rol **Supervisor Estratégico** (y **Administrador**).

---

## 1. Endpoint Disponible

| Método | Ruta | Propósito | Permiso RBAC Requerido |
|---|---|---|---|
| `GET` | `/api/dashboard/estadisticas` | Retorna KPIs consolidados, nivel de consumo de inventario y alertas `BAJO_STOCK`, incidentes mensuales por estado y tipología, y tiempos promedio de respuesta/resolución por delegación municipal. | `dashboard:estadisticas:leer` |
| `GET` | `/api/reportes/senapred/alfa37g` | Genera y descarga el Informe Alfa 37G oficial para SENAPRED en formato PDF (`formato=pdf`) o CSV (`formato=csv`), registrando auditoría persistente en `auditoria_exportacion_reporte`. | `reportes:senapred:exportar` |

El detalle completo de parámetros de consulta (`periodo`, `delegacionId`, `estado`, `fechaDesde`, `fechaHasta`, `eventoAtpId`, `busqueda`) y estructura de respuesta vive en la especificación OpenAPI generada (`GET /openapi.json`).

---

## 2. Reglas de Negocio y Cálculos Aplicados

1. **Zona horaria y rango temporal (`America/Santiago`):**
   - Si no se envían `fechaDesde` ni `fechaHasta`, el endpoint aplica el preset `mes_actual` (desde el día `1` del mes en curso hasta la fecha actual en Chile) o el preset solicitado (`mes_actual`, `trimestre` de últimos 3 meses calendario, `anio` desde el 1 de enero).
   - El rango total entre `fechaDesde` y `fechaHasta` no puede superar los **366 días** (estándar H51).
2. **Inventario y alertas `BAJO_STOCK`:**
   - Se calculan sobre recursos activos (`eliminado_en IS NULL`) aplicando la disponibilidad operativa (`calcularDisponibilidadOperativa`): un recurso está en `BAJO_STOCK` cuando su stock disponible (`cantidad_inventario - cantidad_en_uso`) es mayor que `0` y menor o igual a `cantidad_minima` (con `cantidad_minima > 0`), o cuando su estado base registrado es `BAJO_STOCK`.
   - El listado `alertasBajoStock` se ordena priorizando los recursos con menor stock disponible y mayor porcentaje de uso.
3. **Incidentes mensuales por estado y tipología:**
   - Se rellenan todos los meses calendario del rango (`YYYY-MM`) para mantener series continuas en los gráficos.
   - La tipología prioriza `tipo_incidente.nombre` y hace fallback a `incidente.tipo_afectacion`.
4. **Tiempos promedio de respuesta y resolución:**
   - **Respuesta:** diferencia en minutos entre `incidente.creado_en` y la primera misión asociada no cancelada (`COALESCE(mision.fecha_inicio, mision.creado_en)`).
   - **Resolución:** para incidentes en estado `RESUELTO`, diferencia en minutos entre `incidente.creado_en` y `COALESCE(incidente.fecha_cierre, MAX(mision.fecha_cierre), incidente.actualizado_en)`.
   - Los KPIs globales de tiempo se calculan como promedios ponderados por el número de incidentes medidos en cada delegación.

---

## 3. Errores Esperables

- **`400 Bad Request`**: `delegacionId` o `eventoAtpId` con formato UUID inválido, fecha inexistente (ej. `2026-02-30`), `fechaDesde > fechaHasta` o rango mayor a 366 días.
- **`401 Unauthorized`**: Token JWT ausente, inválido o expirado.
- **`403 Forbidden`**: El usuario autenticado no posee el permiso requerido para el endpoint (`dashboard:estadisticas:leer` para `/api/dashboard/estadisticas` o `reportes:senapred:exportar` para `/api/reportes/senapred/alfa37g`).

---

## 4. Trazabilidad con Frontends

- **Vista Web (`sgrai-web`):** `/gestion/dashboard` — ver manual de usuario [`H45-dashboard-estadistico-supervisor.md`](../../../web/docs/manuals/H45-dashboard-estadistico-supervisor.md).
- **Vista Web (`sgrai-web`):** `/gestion/reportes` — ver manual de usuario [`H46-exportar-reporte-senapred.md`](../../../web/docs/manuals/H46-exportar-reporte-senapred.md).

---

## 5. Exportación Informe Alfa 37G (SENAPRED — H46)

### 5.1 Parámetros y Cabeceras de Respuesta (`GET /api/reportes/senapred/alfa37g`)

- **Query params:**
  - `fechaDesde` (**obligatorio**, `YYYY-MM-DD`, zona `America/Santiago`).
  - `fechaHasta` (**obligatorio**, `YYYY-MM-DD`, zona `America/Santiago`, máximo **366 días**).
  - `delegacionId` (opcional, UUID v4).
  - `eventoAtpId` (opcional, UUID v4).
  - `formato` (opcional, `'pdf' | 'csv'`, por defecto `'pdf'`).
- **Cabeceras de descarga (`200 OK`):**
  - `Content-Type`: `application/pdf` o `text/csv; charset=utf-8` (con BOM UTF-8 y delimitador `;`).
  - `Content-Disposition`: `attachment; filename="informe-alfa-37g-<alcance>-<fechaDesde>_a_<fechaHasta>.<pdf|csv>"`.
  - `X-Reporte-Auditoria-Id`: UUID del registro persistente en `auditoria_exportacion_reporte`.
  - `Cache-Control: no-store, max-age=0` y `X-Content-Type-Options: nosniff`.
- **Errores esperables adicionales:**
  - `404 Not Found`: `delegacionId` o `eventoAtpId` indicado no existe en base de datos.

### 5.2 Mapeo Oficial SGRAI → Taxonomía SENAPRED Informe Alfa 37G

| Sección Alfa 37G | Fuente en SGRAI (`PostgreSQL`) | Regla de Consolidación / Mapeo |
|---|---|---|
| **I. Identificación y Alcance** | `delegacion`, `evento_atp`, `usuario`, `auditoria_exportacion_reporte` | Región de Los Ríos, Provincia de Valdivia, Comuna de Valdivia, rango en `America/Santiago`, solicitante y Folio de Auditoría. |
| **II. Resumen Comunal de Eventos** | `incidente`, `tipo_incidente`, `evento_prevencion`, `recuperacion` | Conteo por estado ICS (`REPORTADO`, `VERIFICANDO`, `EN_ATENCION`, `RESUELTO`, `NO_ABORDABLE`), prioridad, tipología (`COALESCE(tipo_incidente.nombre, tipo_afectacion)`), delegación y operativos de prevención/recuperación activos. |
| **III. Catastro de Personas y Familias** | `evento_asistencia_social` y `reporte_terreno` (`detalles_evaluacion`) | **Regla anti-doble conteo:** Si un `incidente_id` posee ficha en `evento_asistencia_social` (`estado <> 'DESCARTADO'`), sus cifras prevalecen sobre el último `reporte_terreno`. Consolida personas, familias, niños (`<14`), adultos mayores (`>=65`), discapacidad, electrodependientes y mascotas. |
| **IV. Evaluación Habitacional** | `detalles_evaluacion.familias[].nivelCompromisoVivienda` o campo raíz `nivelCompromisoVivienda` | `SIN_DANO` → Sin daño · `LEVE` → **Daño Menor (habitable)** · `MODERADO` → **Daño Mayor (no habitable)** · `GRAVE_INHABITABLE` → **Destruida / Inhabitable**. |
| **V. Despliegue de Recursos y Cuadrillas** | `mision`, `cuadrilla`, `patrulla_verificadora`, `cuadrilla_recurso`, `recuperacion_recurso`, `evento_prevencion_recurso`, `reporte_terreno` | Misiones por tipo/estado, cuadrillas movilizadas con suma de `horas_hombre`, patrullas movilizadas y recursos logísticos movilizados/consumidos (`materiales_consumidos`). |

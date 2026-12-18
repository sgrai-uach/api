# API de Reportería y Analítica (Dashboard Estadístico)

Este documento describe el módulo de **Reportería y Analítica** de `sgrai-api`, encargado de consolidar indicadores estratégicos de gestión para el rol **Supervisor Estratégico** (y **Administrador**).

---

## 1. Endpoint Disponible

| Método | Ruta | Propósito | Permiso RBAC Requerido |
|---|---|---|---|
| `GET` | `/api/dashboard/estadisticas` | Retorna KPIs consolidados, nivel de consumo de inventario y alertas `BAJO_STOCK`, incidentes mensuales por estado y tipología, y tiempos promedio de respuesta/resolución por delegación municipal. | `dashboard:estadisticas:leer` |
| `GET` | `/api/reportes/senapred/alfa37g/borrador` | Consolida un Evento ATP y retorna el borrador prellenado de las 10 secciones del Informe ALFA oficial SENAPRED. | `reportes:senapred:exportar` |
| `POST` | `/api/reportes/senapred/alfa37g` | Emite y descarga el Informe ALFA oficial (PDF 1 página horizontal con logo SENAPRED o CSV UTF-8) con datos revisados y auditoría persistente. | `reportes:senapred:exportar` |
| `GET` | `/api/reportes/senapred/alfa37g` | Emite directamente el Informe ALFA oficial consolidando automáticamente el Evento ATP especificado. | `reportes:senapred:exportar` |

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
- **`403 Forbidden`**: El usuario autenticado no posee el permiso requerido para el endpoint (`dashboard:estadisticas:leer` para `/api/dashboard/estadisticas` o `reportes:senapred:exportar` para `/api/reportes/senapred/alfa37g`).

---

## 4. Trazabilidad con Frontends

- **Vista Web (`sgrai-web`):** `/gestion/dashboard` — ver manual de usuario [`H45-dashboard-estadistico-supervisor.md`](../../../web/docs/manuals/H45-dashboard-estadistico-supervisor.md).
- **Vista Web (`sgrai-web`):** `/gestion/reportes` — ver manual de usuario [`H46-exportar-reporte-senapred.md`](../../../web/docs/manuals/H46-exportar-reporte-senapred.md).

---

## 5. Exportación Informe ALFA Oficial (SENAPRED — H46)

### 5.1 Flujo y Parámetros (`borrador` + `alfa37g`)

- **`GET /api/reportes/senapred/alfa37g/borrador`:**
  - `eventoAtpId` (**obligatorio**, UUID v4).
  - `fechaDesde` / `fechaHasta` (opcionales, `YYYY-MM-DD`, corte parcial en zona `America/Santiago`, máximo **366 días** si se envían ambos).
  - `delegacionId` (opcional, UUID v4).
- **`POST /api/reportes/senapred/alfa37g`:**
  - Recibe las 10 secciones del Informe ALFA oficial revisadas por el Supervisor (`numeroInforme`, `contacto`, `fechaOcurrencia`, `horaOcurrencia`, `tipoEvento`, `afectacionPersonas`, `danoViviendas`, `decisiones`, `recursosInvolucrados`, `evaluacionNecesidades`, `observaciones`, `responsableNombre`, `formato`).
- **Cabeceras de descarga (`200 OK`):**
  - `Content-Type`: `application/pdf` (1 página A4 Horizontal con logo oficial SENAPRED) o `text/csv; charset=utf-8` (con BOM UTF-8 y delimitador `;`).
  - `Content-Disposition`: `attachment; filename="informe-alfa-<numero>-<eventoAtpCodigo>.<pdf|csv>"`.
  - `X-Reporte-Auditoria-Id`: UUID del registro persistente en `auditoria_exportacion_reporte`.
  - `X-Reporte-Numero-Informe`: Correlativo anual emitido (ej. `36 A/2026`).
  - `Cache-Control: no-store, max-age=0` y `X-Content-Type-Options: nosniff`.
- **Errores esperables adicionales:**
  - `404 Not Found`: `eventoAtpId` o `delegacionId` indicado no existe en base de datos.

### 5.2 Mapeo Oficial SGRAI → Formato Informe ALFA SENAPRED

| Sección Informe ALFA | Fuente en SGRAI (`PostgreSQL`) | Regla de Consolidación / Mapeo |
|---|---|---|
| **Encabezado (`N°`) y 1. Identificación** | `auditoria_exportacion_reporte`, `usuario` | Correlativo anual `<N> A/<AÑO>` autogenerado (editable), Región de Los Ríos, Provincia Valdivia, Comuna Valdivia, Fuente DGRD y Contacto (`nombre - teléfono`). |
| **2. Ocurrencia y 3. Tipo de Evento** | `evento_atp` | Fecha/hora de `evento_atp.fecha_inicio` en `America/Santiago`; mapeo de `tipo_amenaza` a las 19 casillas oficiales (ej. `METEOROLOGICA` → `METEOROLÓGICO`). |
| **4. Afectación a Personas** | `evento_asistencia_social` y `reporte_terreno` (`detalles_evaluacion.familias[].integrantes[]`) | **Regla anti-doble conteo:** `evento_asistencia_social` (`estado <> 'DESCARTADO'`) prevalece sobre `reporte_terreno`. Desagrega `ADULTAS (>=18)` y `NNA* (<18)` por sexo (`H`/`M`) en las 10 clasificaciones excluyentes. |
| **5. Daño a Viviendas** | `evento_asistencia_social.nivel_dano_vivienda` (H71) y `detalles_evaluacion` | `LEVE` → **Daño Menor** · `MODERADO` / `MAYOR_NO_HABITABLE` → **Daño Mayor** · `DESTRUCCION_TOTAL` / `GRAVE_INHABITABLE` → **Destruida**. |
| **6–10. Decisiones, Recursos, Necesidades, Observaciones y Responsable** | `reporte_terreno`, `mision`, `cuadrilla`, `patrulla_verificadora`, `evento_prevencion`, `recuperacion`, `usuario` | Redacción automática editable de acciones inmediatas, personal/maquinaria desplegados, necesidades de apoyo y corte FIBE. |

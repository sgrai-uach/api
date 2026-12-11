import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

export const MAX_DIAS_RANGO_FECHAS_SUPERVISOR = 366;
export const FECHA_ISO_CORTA_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Valida que una cadena YYYY-MM-DD corresponda a una fecha de calendario real
 * (rechazando valores inexistentes como 2026-02-30 o 2026-13-01).
 */
export function esFechaCalendarioIsoValida(valor: string): boolean {
  if (!FECHA_ISO_CORTA_REGEX.test(valor)) {
    return false;
  }

  const [anioStr, mesStr, diaStr] = valor.split("-");
  const anio = Number(anioStr);
  const mes = Number(mesStr);
  const dia = Number(diaStr);

  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
}

/**
 * Escapa comodines especiales de PostgreSQL ILIKE (\, % y _) para evitar
 * búsquedas degeneradas o patrones accidentales en texto libre.
 */
export function sanitizarPatronBusquedaIlike(valor: string): string {
  return valor.trim().replace(/[\\%_]/g, "\\$&");
}

/**
 * Extrae parámetros de consulta no vacíos desde URLSearchParams,
 * aplicando `.trim()` y omitiendo cadenas vacías o solo espacios.
 */
export function normalizarQueryParams(
  searchParams: URLSearchParams,
  clavesPermitidas?: readonly string[]
): Record<string, string> {
  const queryRaw: Record<string, string> = {};
  if (clavesPermitidas && clavesPermitidas.length > 0) {
    for (const clave of clavesPermitidas) {
      const valor = searchParams.get(clave)?.trim();
      if (valor && valor.length > 0) {
        queryRaw[clave] = valor;
      }
    }
    return queryRaw;
  }

  for (const [clave, valor] of searchParams.entries()) {
    const valorLimpio = valor.trim();
    if (valorLimpio.length > 0) {
      queryRaw[clave] = valorLimpio;
    }
  }
  return queryRaw;
}

export const FechaIsoCortaSchema = z
  .string()
  .regex(FECHA_ISO_CORTA_REGEX, "El formato de fecha debe ser YYYY-MM-DD")
  .openapi({
    description: "Fecha calendario en formato ISO corto YYYY-MM-DD",
    example: "2026-10-01",
  });

export const FiltrosSupervisorBaseFields = {
  delegacionId: z
    .string()
    .uuid("El identificador de delegación debe ser un UUID válido")
    .optional()
    .openapi({
      description: "Filtrar por UUID de delegación territorial",
      example: "30000000-0000-4000-8000-000000000001",
    }),
  fechaDesde: FechaIsoCortaSchema.optional().openapi({
    description:
      "Inicio inclusivo del rango de fechas en zona America/Santiago (YYYY-MM-DD)",
    example: "2026-10-01",
  }),
  fechaHasta: FechaIsoCortaSchema.optional().openapi({
    description:
      "Fin inclusivo del rango de fechas en zona America/Santiago (YYYY-MM-DD). Máximo 366 días respecto a fechaDesde.",
    example: "2026-10-31",
  }),
  eventoAtpId: z
    .string()
    .uuid("El identificador de Evento ATP debe ser un UUID válido")
    .optional()
    .openapi({
      description: "Filtrar registros vinculados a un Evento ATP específico",
      example: "50000000-0000-4000-8000-000000000001",
    }),
  busqueda: z
    .string()
    .trim()
    .max(120, "La búsqueda no puede superar 120 caracteres")
    .optional()
    .openapi({
      description: "Búsqueda textual libre sanitizada sobre códigos, títulos o descripciones",
      example: "Valdivia",
    }),
};

/**
 * Valida consistencia de rango temporal en filtros de supervisión:
 * - Fechas de calendario reales
 * - fechaDesde <= fechaHasta
 * - Diferencia máxima de 366 días
 */
export function validarRangoFechasSupervisor(
  datos: { fechaDesde?: string; fechaHasta?: string },
  ctx: z.RefinementCtx
): void {
  const desdeValida = datos.fechaDesde ? esFechaCalendarioIsoValida(datos.fechaDesde) : true;
  const hastaValida = datos.fechaHasta ? esFechaCalendarioIsoValida(datos.fechaHasta) : true;

  if (datos.fechaDesde && !desdeValida) {
    ctx.addIssue({
      code: "custom",
      path: ["fechaDesde"],
      message: "fechaDesde no corresponde a una fecha de calendario válida.",
    });
  }

  if (datos.fechaHasta && !hastaValida) {
    ctx.addIssue({
      code: "custom",
      path: ["fechaHasta"],
      message: "fechaHasta no corresponde a una fecha de calendario válida.",
    });
  }

  if (datos.fechaDesde && datos.fechaHasta && desdeValida && hastaValida) {
    const desdeMs = Date.parse(`${datos.fechaDesde}T00:00:00Z`);
    const hastaMs = Date.parse(`${datos.fechaHasta}T00:00:00Z`);

    if (desdeMs > hastaMs) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaDesde"],
        message: "fechaDesde no puede ser posterior a fechaHasta.",
      });
      return;
    }

    const diferenciaDias = (hastaMs - desdeMs) / 86_400_000;
    if (diferenciaDias > MAX_DIAS_RANGO_FECHAS_SUPERVISOR) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaHasta"],
        message: `El rango entre fechaDesde y fechaHasta no puede superar los ${MAX_DIAS_RANGO_FECHAS_SUPERVISOR} días.`,
      });
    }
  }
}

/**
 * Esquema reutilizable de filtros homogéneos del módulo de Supervisión (H51),
 * preparado para endpoints analíticos y listados (ej. /api/dashboard/estadisticas).
 */
export const FiltrosSupervisorQuerySchema = z
  .object({
    ...FiltrosSupervisorBaseFields,
    estado: z
      .string()
      .trim()
      .min(1)
      .optional()
      .openapi({
        description: "Estado operativo canónico de la entidad consultada (en MAYÚSCULAS)",
        example: "EN_CURSO",
      }),
  })
  .superRefine(validarRangoFechasSupervisor);

export type FiltrosSupervisorQuery = z.infer<typeof FiltrosSupervisorQuerySchema>;

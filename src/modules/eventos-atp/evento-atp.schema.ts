import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  PaginationMetaSchema,
  PaginationQuerySchema,
} from "@/lib/shared/pagination.schema";
import {
  EntidadVinculadaResumenSchema,
  VinculoNoEncontradoSchema,
} from "./vinculacion.schema";

extendZodWithOpenApi(z);

/**
 * Tipos de amenaza comunal homologados para los Eventos ATP (H61).
 * El catálogo es extensible: "OTRO" permite registrar fenómenos no clasificados.
 */
export const TipoAmenazaEventoAtpSchema = z.enum([
  "METEOROLOGICA",
  "MAREJADAS",
  "REMOCION_EN_MASA",
  "INUNDACION",
  "INCENDIO_FORESTAL",
  "SISMICA",
  "OTRO",
]);

export type TipoAmenazaEventoAtp = z.infer<typeof TipoAmenazaEventoAtpSchema>;

/**
 * Niveles oficiales de alerta comunal definidos por SENAPRED.
 */
export const NivelAlertaEventoAtpSchema = z.enum(["VERDE", "AMARILLA", "ROJA"]);

export type NivelAlertaEventoAtp = z.infer<typeof NivelAlertaEventoAtpSchema>;

/**
 * Estados del ciclo de vida de un Evento ATP.
 * Todo evento nuevo se persiste en estado ACTIVO.
 */
export const EstadoEventoAtpSchema = z.enum(["ACTIVO", "FINALIZADO", "CANCELADO"]);

export type EstadoEventoAtp = z.infer<typeof EstadoEventoAtpSchema>;

/**
 * Patrón ISO-8601 estricto para fecha y hora.
 *
 * Acepta `YYYY-MM-DDTHH:mm`, con segundos y/o milisegundos opcionales y con
 * zona horaria opcional (`Z` o `±HH:mm`). No acepta fechas sin hora, textos
 * arbitrarios ni fechas calendario inexistentes (por ejemplo `2026-02-30`).
 */
const REGEX_FECHA_HORA_ISO =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?$/;

/**
 * Verifica que una fecha/hora cumpla el formato ISO-8601 estricto y que
 * represente una fecha calendario real (sin rollover silencioso de V8).
 */
export function esFechaHoraEventoAtpValida(valor: string): boolean {
  const coincidencia = REGEX_FECHA_HORA_ISO.exec(valor.trim());

  if (!coincidencia) {
    return false;
  }

  const [, anio, mes, dia, hora, minuto, segundo, milisegundo, zona] =
    coincidencia;

  const anioNum = Number(anio);
  const mesNum = Number(mes);
  const diaNum = Number(dia);
  const horaNum = Number(hora);
  const minutoNum = Number(minuto);
  const segundoNum = segundo === undefined ? 0 : Number(segundo);
  const milisegundoNum =
    milisegundo === undefined ? 0 : Number(milisegundo.padEnd(3, "0"));

  if (mesNum < 1 || mesNum > 12) return false;
  if (diaNum < 1 || diaNum > 31) return false;
  if (horaNum > 23 || minutoNum > 59 || segundoNum > 59) return false;

  if (zona && zona !== "Z") {
    const offsetHora = Number(zona.slice(1, 3));
    const offsetMinuto = Number(zona.slice(4, 6));
    if (offsetHora > 23 || offsetMinuto > 59) return false;
  }

  const fecha = new Date(
    Date.UTC(
      anioNum,
      mesNum - 1,
      diaNum,
      horaNum,
      minutoNum,
      segundoNum,
      milisegundoNum
    )
  );

  return (
    fecha.getUTCFullYear() === anioNum &&
    fecha.getUTCMonth() === mesNum - 1 &&
    fecha.getUTCDate() === diaNum
  );
}

const REGEX_FECHA_CALENDARIO_EVENTO_ATP = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Verifica que una fecha `YYYY-MM-DD` represente un día calendario real.
 */
export function esFechaCalendarioEventoAtpValida(valor: string): boolean {
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor.trim());

  if (!coincidencia) {
    return false;
  }

  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const dia = Number(coincidencia[3]);

  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) {
    return false;
  }

  const fecha = new Date(Date.UTC(anio, mes - 1, dia));

  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
}

/**
 * Valida una fecha de filtro: fecha calendario o fecha/hora ISO-8601 estricta.
 */
export function esFechaFiltroEventoAtpValida(valor: string): boolean {
  const texto = valor.trim();

  if (REGEX_FECHA_CALENDARIO_EVENTO_ATP.test(texto)) {
    return esFechaCalendarioEventoAtpValida(texto);
  }

  return esFechaHoraEventoAtpValida(texto);
}

/**
 * Normaliza el límite inferior de un filtro. Las fechas calendario se expanden
 * al inicio del día UTC; las fechas/hora conservan su instante.
 */
export function normalizarFechaDesdeEventoAtp(valor: string): Date {
  const texto = valor.trim();
  const fecha = new Date(texto);

  if (REGEX_FECHA_CALENDARIO_EVENTO_ATP.test(texto)) {
    fecha.setUTCHours(0, 0, 0, 0);
  }

  return fecha;
}

/**
 * Normaliza el límite superior de un filtro. Las fechas calendario se expanden
 * al final del día UTC para incluir el día completo.
 */
export function normalizarFechaHastaEventoAtp(valor: string): Date {
  const texto = valor.trim();
  const fecha = new Date(texto);

  if (REGEX_FECHA_CALENDARIO_EVENTO_ATP.test(texto)) {
    fecha.setUTCHours(23, 59, 59, 999);
  }

  return fecha;
}

/** Convierte cadenas vacías de query string en filtros omitidos. */
const vacioAUndefined = (valor: unknown): unknown =>
  typeof valor === "string" && valor.trim() === "" ? undefined : valor;

/**
 * Fecha/hora estricta para formularios web (datetime-local) y clientes API.
 *
 * Rechaza cualquier cadena que no sea ISO-8601 válido con fecha calendario
 * real. Se normaliza a Date en la capa de servicio.
 */
export const FechaHoraEventoAtpSchema = z
  .string()
  .trim()
  .min(1, "La fecha y hora es obligatoria")
  .refine(
    (valor) => esFechaHoraEventoAtpValida(valor),
    "El formato de fecha y hora no es válido"
  )
  .openapi({
    type: "string",
    format: "date-time",
    description:
      "Fecha y hora en formato ISO-8601 (YYYY-MM-DDTHH:mm[:ss[.sss]][Z|±HH:mm])",
    example: "2026-05-01T10:00",
  });

/**
 * Código identificador opcional del Evento ATP.
 *
 * Los valores `null`, `""` o solo espacios se normalizan a `undefined` para
 * disparar la autogeneración del correlativo `ATP-AAAA-####`.
 */
const CodigoEventoAtpSchema = z
  .preprocess(
    (valor) =>
      valor === null || (typeof valor === "string" && valor.trim() === "")
        ? undefined
        : valor,
    z
      .string()
      .trim()
      .min(3, "El código debe tener al menos 3 caracteres")
      .max(30, "El código no puede superar los 30 caracteres")
      .regex(
        /^[A-Za-z0-9-]+$/,
        "El código solo puede contener letras, números y guiones"
      )
      .optional()
  )
  .openapi({
    description:
      "Código identificador único. Si se omite (o se envía vacío), se genera automáticamente con formato ATP-YYYY-####",
    example: "ATP-2026-0001",
  });

/**
 * Cuadrante municipal afectada por el Evento ATP.
 */
export const CuadranteEventoAtpSchema = z.object({
  id: z.string().uuid().openapi({
    description: "Identificador único de la cuadrante municipal",
    example: "30000000-0000-4000-8000-000000000001",
  }),
  codigo: z.string().openapi({
    description: "Código institucional de la cuadrante",
    example: "CUA_NORTE",
  }),
  nombre: z.string().openapi({
    description: "Nombre legible de la cuadrante",
    example: "Cuadrante Norte",
  }),
});

export type CuadranteEventoAtp = z.infer<typeof CuadranteEventoAtpSchema>;

/**
 * Entrada para crear un Evento ATP (H61).
 *
 * - `codigo` es opcional: si se omite, el backend genera ATP-YYYY-####.
 * - `cuadranteIds` vacío representa alcance comunal centralizado.
 */
export const CrearEventoAtpInputSchema = z
  .object({
    codigo: CodigoEventoAtpSchema,
    nombre: z
      .string()
      .trim()
      .min(3, "El nombre del evento debe tener al menos 3 caracteres")
      .max(150, "El nombre del evento no puede superar los 150 caracteres")
      .openapi({
        description: "Nombre descriptivo del fenómeno o evento",
        example: "Sistema Frontal Mayo 2026",
      }),
    descripcion: z
      .string()
      .trim()
      .min(10, "La descripción debe tener al menos 10 caracteres")
      .max(2000, "La descripción no puede superar los 2000 caracteres")
      .openapi({
        description: "Descripción detallada del fenómeno y su impacto esperado",
        example:
          "Sistema frontal con precipitaciones intensas y vientos moderados a fuertes durante 48 horas.",
      }),
    tipoAmenaza: TipoAmenazaEventoAtpSchema.openapi({
      description: "Clasificación principal de la amenaza",
      example: "METEOROLOGICA",
    }),
    nivelAlerta: NivelAlertaEventoAtpSchema.openapi({
      description: "Nivel oficial de alerta comunal",
      example: "AMARILLA",
    }),
    fechaInicio: FechaHoraEventoAtpSchema.openapi({
      description: "Fecha y hora de inicio del evento",
      example: "2026-05-01T10:00",
    }),
    fechaTermino: FechaHoraEventoAtpSchema.openapi({
      description: "Fecha y hora estimada de término del evento",
      example: "2026-05-03T18:00",
    }),
    cuadranteIds: z
      .array(
        z
          .string()
          .uuid("El identificador de cuadrante debe ser un UUID válido")
      )
      .optional()
      .default([])
      .openapi({
        description:
          "Cuadrantes municipales afectadas. Arreglo vacío u omitido representa alcance comunal centralizado",
        example: ["30000000-0000-4000-8000-000000000001"],
      }),
  })
  .superRefine((datos, ctx) => {
    const fechasValidas =
      esFechaHoraEventoAtpValida(datos.fechaInicio) &&
      esFechaHoraEventoAtpValida(datos.fechaTermino);

    if (
      fechasValidas &&
      Date.parse(datos.fechaTermino) < Date.parse(datos.fechaInicio)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaTermino"],
        message:
          "La fecha y hora de término debe ser mayor o igual a la fecha y hora de inicio",
      });
    }

    const cuadrantesUnicas = new Set(datos.cuadranteIds ?? []);
    if (cuadrantesUnicas.size !== (datos.cuadranteIds ?? []).length) {
      ctx.addIssue({
        code: "custom",
        path: ["cuadranteIds"],
        message: "No se puede repetir una misma cuadrante en el evento",
      });
    }
  });

export type CrearEventoAtpInput = z.infer<typeof CrearEventoAtpInputSchema>;

/**
 * Respuesta canónica de un Evento ATP.
 */
export const EventoAtpResponseSchema = z.object({
  id: z.string().uuid().openapi({
    description: "Identificador único del Evento ATP",
    example: "50000000-0000-4000-8000-000000000001",
  }),
  codigo: z.string().openapi({
    description: "Código único del Evento ATP",
    example: "ATP-2026-0001",
  }),
  nombre: z.string().openapi({
    description: "Nombre del evento",
    example: "Sistema Frontal Mayo 2026",
  }),
  descripcion: z.string().openapi({
    description: "Descripción detallada del evento",
  }),
  tipoAmenaza: TipoAmenazaEventoAtpSchema.openapi({
    description: "Tipo de amenaza del evento",
    example: "METEOROLOGICA",
  }),
  nivelAlerta: NivelAlertaEventoAtpSchema.openapi({
    description: "Nivel de alerta comunal",
    example: "AMARILLA",
  }),
  fechaInicio: z.string().datetime().openapi({
    description: "Fecha y hora de inicio en formato ISO-8601",
    example: "2026-05-01T10:00:00.000Z",
  }),
  fechaTermino: z.string().datetime().openapi({
    description:
      "Fecha y hora de término en formato ISO-8601. Es estimada mientras el evento está ACTIVO y representa la fecha real de cierre cuando está FINALIZADO.",
    example: "2026-05-03T18:00:00.000Z",
  }),
  estado: EstadoEventoAtpSchema.openapi({
    description: "Estado actual del Evento ATP",
    example: "ACTIVO",
  }),
  cuadrantes: z.array(CuadranteEventoAtpSchema).openapi({
    description:
      "Cuadrantes municipales afectadas. Arreglo vacío indica alcance comunal centralizado",
  }),
  creadoPorId: z.string().uuid().nullable().openapi({
    description: "Identificador del usuario que registró el evento",
    example: "00000000-0000-4000-8000-000000000001",
  }),
  creadoEn: z.string().datetime().openapi({
    description: "Fecha y hora de creación en formato ISO-8601",
    example: "2026-05-01T09:55:00.000Z",
  }),
  actualizadoEn: z.string().datetime().openapi({
    description: "Fecha y hora de última actualización en formato ISO-8601",
    example: "2026-05-01T09:55:00.000Z",
  }),
});

export type EventoAtpResponse = z.infer<typeof EventoAtpResponseSchema>;

/**
 * Respuesta de creación con mensaje institucional.
 */
export const CrearEventoAtpResponseSchema = z.object({
  message: z.string().openapi({
    example: "Evento ATP registrado exitosamente.",
  }),
  data: EventoAtpResponseSchema,
});

export type CrearEventoAtpResponse = z.infer<
  typeof CrearEventoAtpResponseSchema
>;

/* ==========================================================================
   H60 - Listado, detalle y vinculación de entidades
   ========================================================================== */

/**
 * Estados admitidos por el filtro del catálogo. `TODOS` equivale a omitir el
 * filtro y se mantiene explícito para que la interfaz pueda representarlo.
 */
export const EstadoEventoAtpFiltroSchema = z.enum([
  "ACTIVO",
  "FINALIZADO",
  "CANCELADO",
  "TODOS",
]);

export type EstadoEventoAtpFiltro = z.infer<typeof EstadoEventoAtpFiltroSchema>;

/**
 * Fechas opcionales de filtro. Acepta fecha calendario (`YYYY-MM-DD`) o una
 * fecha/hora ISO 8601 estricta con fecha calendario real. Los valores vacíos
 * se normalizan a `undefined`.
 */
const FechaFiltroEventoAtpSchema = z
  .string()
  .trim()
  .refine(
    (valor) => valor === "" || esFechaFiltroEventoAtpValida(valor),
    "El formato de fecha no es válido. Se espera YYYY-MM-DD o una fecha ISO 8601."
  )
  .transform((valor) => (valor === "" ? undefined : valor))
  .optional();

/**
 * Parámetros de consulta del catálogo de Eventos ATP (H60 / H62).
 *
 * El filtro de fechas se interpreta por superposición de vigencia: se incluyen
 * los eventos cuyo período `[fechaInicio, fechaTermino]` intersecta el rango
 * solicitado.
 */
export const ListarEventosAtpQuerySchema = PaginationQuerySchema.extend({
  estado: z
    .preprocess(vacioAUndefined, EstadoEventoAtpFiltroSchema.optional())
    .openapi({
      description:
        "Filtrar por estado del ciclo de vida. Usar TODOS u omitir para no filtrar",
      example: "ACTIVO",
    }),
  tipoAmenaza: z
    .preprocess(vacioAUndefined, TipoAmenazaEventoAtpSchema.optional())
    .openapi({
      description: "Filtrar por tipo de amenaza homologado",
      example: "METEOROLOGICA",
    }),
  fechaDesde: FechaFiltroEventoAtpSchema.openapi({
    description:
      "Inicio del rango de vigencia (fecha calendario o ISO 8601). Se incluyen eventos cuyo término sea igual o posterior",
    example: "2026-05-01",
  }),
  fechaHasta: FechaFiltroEventoAtpSchema.openapi({
    description:
      "Fin del rango de vigencia (fecha calendario o ISO 8601). Se incluyen eventos cuyo inicio sea igual o anterior",
    example: "2026-05-31",
  }),
  cuadranteId: z
    .preprocess(
      vacioAUndefined,
      z
        .string()
        .uuid("El identificador de cuadrante debe ser un UUID válido")
        .optional()
    )
    .openapi({
      description: "Filtrar por cuadrante territorial afectada",
      example: "30000000-0000-4000-8000-000000000001",
    }),
  busqueda: z.string().trim().max(150).optional().openapi({
    description: "Búsqueda textual por código o nombre del evento",
    example: "Sistema frontal",
  }),
  ordenarPor: z
    .enum(["codigo", "nombre", "nivelAlerta", "fechaInicio", "estado", "creadoEn"])
    .optional()
    .openapi({
      description: "Campo de ordenamiento del listado de Eventos ATP",
      example: "fechaInicio",
    }),
  orden: z.enum(["asc", "desc"]).optional().openapi({
    description: "Dirección de ordenamiento ('asc' | 'desc')",
    example: "desc",
  }),
}).refine(
  (datos) => {
    if (!datos.fechaDesde || !datos.fechaHasta) {
      return true;
    }

    if (
      !esFechaFiltroEventoAtpValida(datos.fechaDesde) ||
      !esFechaFiltroEventoAtpValida(datos.fechaHasta)
    ) {
      return true;
    }

    return (
      normalizarFechaDesdeEventoAtp(datos.fechaDesde).getTime() <=
      normalizarFechaHastaEventoAtp(datos.fechaHasta).getTime()
    );
  },
  {
    message: "fechaDesde debe ser menor o igual a fechaHasta.",
    path: ["fechaDesde"],
  }
);

export type ListarEventosAtpQuery = z.infer<typeof ListarEventosAtpQuerySchema>;

/**
 * Entidad vinculable resumida para el detalle de un Evento ATP.
 */
export const EntidadVinculadaEventoAtpSchema = z.object({
  id: z.string().uuid(),
  codigo: z.string(),
  nombre: z.string().nullable(),
  estado: z.string().nullable(),
  creadoEn: z.string().datetime(),
});

export type EntidadVinculadaEventoAtp = z.infer<
  typeof EntidadVinculadaEventoAtpSchema
>;

/**
 * Conjunto de entidades vinculadas a un Evento ATP, agrupadas por tipo.
 */
export const VinculosEventoAtpSchema = z.object({
  incidentes: z.array(EntidadVinculadaEventoAtpSchema),
  eventosPrevencion: z.array(EntidadVinculadaEventoAtpSchema),
  recuperaciones: z.array(EntidadVinculadaEventoAtpSchema),
  eventosAsistenciaSocial: z.array(EntidadVinculadaEventoAtpSchema),
});

export type VinculosEventoAtp = z.infer<typeof VinculosEventoAtpSchema>;

/**
 * Resumen de Evento ATP para listados y selectores.
 */
export const EventoAtpResumenSchema = EventoAtpResponseSchema.extend({
  totalVinculados: z.number().int().openapi({
    description: "Cantidad total de entidades vinculadas al Evento ATP",
    example: 12,
  }),
});

export type EventoAtpResumen = z.infer<typeof EventoAtpResumenSchema>;

/**
 * Detalle de Evento ATP con sus entidades vinculadas.
 */
export const EventoAtpDetalleSchema = EventoAtpResponseSchema.extend({
  vinculos: VinculosEventoAtpSchema,
  totalVinculados: z.number().int(),
});

export type EventoAtpDetalle = z.infer<typeof EventoAtpDetalleSchema>;

export const ListarEventosAtpResponseSchema = z.object({
  message: z.string().openapi({
    example: "Listado de Eventos ATP obtenido exitosamente.",
  }),
  data: z.array(EventoAtpResumenSchema),
  meta: PaginationMetaSchema,
  total: z.number().int().openapi({
    description: "Total general de registros coincidentes (alias raíz H34)",
    example: 1,
  }),
  totalPages: z.number().int().openapi({
    description: "Cantidad total de páginas (alias raíz H34)",
    example: 1,
  }),
});

export type ListarEventosAtpResponse = z.infer<
  typeof ListarEventosAtpResponseSchema
>;

/**
 * Contadores agregados de entidades asociadas a un Evento ATP (H62).
 */
export const ContadoresEntidadesEventoAtpSchema = z.object({
  incidentes: z.number().int().nonnegative().openapi({
    description: "Cantidad de incidentes vinculados al Evento ATP",
    example: 8,
  }),
  eventosPrevencion: z.number().int().nonnegative().openapi({
    description: "Cantidad de eventos de prevención vinculados",
    example: 3,
  }),
  recuperaciones: z.number().int().nonnegative().openapi({
    description: "Cantidad de operativos de recuperación vinculados",
    example: 2,
  }),
  eventosAsistenciaSocial: z.number().int().nonnegative().openapi({
    description: "Cantidad de eventos de asistencia social vinculados",
    example: 1,
  }),
  total: z.number().int().nonnegative().openapi({
    description: "Suma total de entidades vinculadas",
    example: 14,
  }),
});

export type ContadoresEntidadesEventoAtp = z.infer<
  typeof ContadoresEntidadesEventoAtpSchema
>;

/**
 * Resumen liviano de un Evento ATP para el drawer lateral de H62.
 */
export const EventoAtpResumenEntidadesSchema = EventoAtpResponseSchema.extend({
  contadores: ContadoresEntidadesEventoAtpSchema,
});

export type EventoAtpResumenEntidades = z.infer<
  typeof EventoAtpResumenEntidadesSchema
>;

export const ObtenerResumenEventoAtpResponseSchema = z.object({
  message: z.string().openapi({
    example: "Resumen de Evento ATP obtenido exitosamente.",
  }),
  data: EventoAtpResumenEntidadesSchema,
});

export type ObtenerResumenEventoAtpResponse = z.infer<
  typeof ObtenerResumenEventoAtpResponseSchema
>;

export const ObtenerEventoAtpResponseSchema = z.object({
  message: z.string().openapi({
    example: "Evento ATP obtenido exitosamente.",
  }),
  data: EventoAtpDetalleSchema,
});

export type ObtenerEventoAtpResponse = z.infer<
  typeof ObtenerEventoAtpResponseSchema
>;

/**
 * Resultado de una operación de vinculación o desvinculación en lote.
 */
export const ResultadoVinculacionSchema = z.object({
  eventoAtpId: z.string().uuid(),
  accion: z.enum(["VINCULADO", "DESVINCULADO"]),
  entidades: z.object({
    incidentes: z.array(EntidadVinculadaResumenSchema),
    eventosPrevencion: z.array(EntidadVinculadaResumenSchema),
    recuperaciones: z.array(EntidadVinculadaResumenSchema),
    eventosAsistenciaSocial: z.array(EntidadVinculadaResumenSchema),
  }),
  reasignadas: z.array(EntidadVinculadaResumenSchema),
  noEncontradas: z.array(VinculoNoEncontradoSchema),
  noDesvinculadas: z.array(EntidadVinculadaResumenSchema),
  vinculadoPorId: z.string().uuid(),
  ocurridoEn: z.string().datetime(),
});

export type ResultadoVinculacion = z.infer<typeof ResultadoVinculacionSchema>;

export const VincularEntidadesResponseSchema = z.object({
  message: z.string().openapi({
    example: "Entidades vinculadas al Evento ATP exitosamente.",
  }),
  data: ResultadoVinculacionSchema,
});

export type VincularEntidadesResponse = z.infer<
  typeof VincularEntidadesResponseSchema
>;

/* ==========================================================================
   H64 - Edición y cierre de Eventos ATP
   ========================================================================== */

/**
 * Estados admitidos en la edición de un Evento ATP.
 *
 * H64 solo implementa la transición explícita ACTIVO -> FINALIZADO. El estado
 * CANCELADO se conserva como legado y no se puede asignar desde este endpoint.
 */
export const EstadoEventoAtpEditableSchema = z.enum([
  "ACTIVO",
  "FINALIZADO",
]);

export type EstadoEventoAtpEditable = z.infer<
  typeof EstadoEventoAtpEditableSchema
>;

/**
 * Entrada para editar un Evento ATP (H64).
 *
 * El contrato es parcial: cualquier subconjunto de campos editables. El
 * servicio fusiona el payload con el registro actual antes de validar fechas
 * y estado. `codigo` no es editable y su envío se rechaza por `.strict()`.
 */
export const ActualizarEventoAtpInputSchema = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(3, "El nombre del evento debe tener al menos 3 caracteres")
      .max(150, "El nombre del evento no puede superar los 150 caracteres")
      .optional()
      .openapi({
        description: "Nuevo nombre descriptivo del fenómeno",
        example: "Sistema Frontal Mayo 2026 - Actualizado",
      }),
    descripcion: z
      .string()
      .trim()
      .min(10, "La descripción debe tener al menos 10 caracteres")
      .max(2000, "La descripción no puede superar los 2000 caracteres")
      .optional()
      .openapi({
        description: "Nueva descripción detallada del fenómeno",
      }),
    tipoAmenaza: TipoAmenazaEventoAtpSchema.optional().openapi({
      description: "Nuevo tipo de amenaza homologado",
      example: "METEOROLOGICA",
    }),
    nivelAlerta: NivelAlertaEventoAtpSchema.optional().openapi({
      description: "Nuevo nivel oficial de alerta comunal",
      example: "ROJA",
    }),
    fechaInicio: FechaHoraEventoAtpSchema.optional().openapi({
      description: "Nueva fecha y hora de inicio del evento",
      example: "2026-05-01T10:00",
    }),
    fechaTermino: FechaHoraEventoAtpSchema.optional().openapi({
      description:
        "Nueva fecha y hora de término. Mientras el evento está ACTIVO es estimada; al pasar a FINALIZADO debe enviarse obligatoriamente como fecha real de cierre.",
      example: "2026-05-04T18:00",
    }),
    cuadranteIds: z
      .array(
        z
          .string()
          .uuid("El identificador de cuadrante debe ser un UUID válido")
      )
      .optional()
      .openapi({
        description:
          "Conjunto completo de cuadrantes afectadas. Un arreglo vacío representa alcance comunal centralizado.",
        example: ["30000000-0000-4000-8000-000000000001"],
      }),
    estado: EstadoEventoAtpEditableSchema.optional().openapi({
      description:
        "Estado objetivo. Solo se permite ACTIVO o la transición explícita a FINALIZADO.",
      example: "FINALIZADO",
    }),
  })
  .strict()
  .superRefine((datos, ctx) => {
    if (Object.keys(datos).length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "Debe proporcionar al menos un campo para actualizar.",
      });
      return;
    }

    if (
      datos.estado === "FINALIZADO" &&
      datos.fechaTermino === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaTermino"],
        message:
          "Debe ingresar la fecha y hora real de término para finalizar el evento",
      });
    }

    if (
      datos.fechaInicio !== undefined &&
      datos.fechaTermino !== undefined &&
      esFechaHoraEventoAtpValida(datos.fechaInicio) &&
      esFechaHoraEventoAtpValida(datos.fechaTermino) &&
      Date.parse(datos.fechaTermino) < Date.parse(datos.fechaInicio)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaTermino"],
        message:
          "La fecha y hora de término debe ser mayor o igual a la fecha y hora de inicio",
      });
    }

    if (datos.cuadranteIds) {
      const unicas = new Set(datos.cuadranteIds);
      if (unicas.size !== datos.cuadranteIds.length) {
        ctx.addIssue({
          code: "custom",
          path: ["cuadranteIds"],
          message: "No se puede repetir una misma cuadrante en el evento",
        });
      }
    }
  });

export type ActualizarEventoAtpInput = z.infer<
  typeof ActualizarEventoAtpInputSchema
>;

/**
 * Respuesta HTTP 200 de la edición de un Evento ATP.
 */
export const ActualizarEventoAtpResponseSchema = z.object({
  message: z.string().openapi({
    example: "Evento ATP actualizado exitosamente.",
  }),
  data: EventoAtpResponseSchema,
});

export type ActualizarEventoAtpResponse = z.infer<
  typeof ActualizarEventoAtpResponseSchema
>;


/* ==========================================================================
   H63 - Baja lógica de Eventos ATP
   ========================================================================== */

/**
 * Entidad vinculada que impide la baja lógica de un Evento ATP.
 */
export const DependenciaActivaEventoAtpSchema = z.object({
  id: z.string().uuid().openapi({
    description: "Identificador de la entidad vinculada",
  }),
  codigo: z.string().openapi({
    description: "Código institucional de la entidad",
    example: "INC-2026-0001",
  }),
  nombre: z.string().nullable().openapi({
    description: "Nombre o clasificación descriptiva de la entidad",
    example: "Inundación",
  }),
  estado: z.string().openapi({
    description: "Estado operativo actual de la entidad",
    example: "EN_ATENCION",
  }),
});

export type DependenciaActivaEventoAtp = z.infer<
  typeof DependenciaActivaEventoAtpSchema
>;

/**
 * Misión activa vinculada indirectamente al Evento ATP a través de su entidad
 * de origen (incidente, evento de prevención o recuperación).
 */
export const MisionActivaEventoAtpSchema = DependenciaActivaEventoAtpSchema.extend({
  tipoMision: z.string().openapi({
    description: "Tipo de misión táctica",
    example: "ATENCION_CUADRILLA",
  }),
});

export type MisionActivaEventoAtp = z.infer<
  typeof MisionActivaEventoAtpSchema
>;

/**
 * Conjunto detallado de operaciones activas que bloquean la baja del Evento ATP.
 *
 * Solo se incluyen las entidades vigentes: los incidentes `RESUELTO` o
 * `NO_ABORDABLE` y las entidades ya completadas, canceladas o finalizadas no
 * impiden la baja y conservan su vínculo histórico.
 */
export const DependenciasActivasEventoAtpSchema = z.object({
  incidentes: z.array(DependenciaActivaEventoAtpSchema),
  eventosPrevencion: z.array(DependenciaActivaEventoAtpSchema),
  recuperaciones: z.array(DependenciaActivaEventoAtpSchema),
  eventosAsistenciaSocial: z.array(DependenciaActivaEventoAtpSchema),
  misiones: z.array(MisionActivaEventoAtpSchema),
  totales: z.object({
    incidentes: z.number().int().nonnegative(),
    eventosPrevencion: z.number().int().nonnegative(),
    recuperaciones: z.number().int().nonnegative(),
    eventosAsistenciaSocial: z.number().int().nonnegative(),
    misiones: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }),
});

export type DependenciasActivasEventoAtp = z.infer<
  typeof DependenciasActivasEventoAtpSchema
>;

/**
 * Payload institucional emitido por WebSocket tras una baja lógica exitosa.
 */
export const EventoAtpEliminadoPayloadSchema = z.object({
  id: z.string().uuid(),
  codigo: z.string(),
  nombre: z.string(),
  activo: z.literal(false),
  eliminadoPorId: z.string().uuid(),
  eliminadoEn: z.string().datetime(),
});

export type EventoAtpEliminadoPayload = z.infer<
  typeof EventoAtpEliminadoPayloadSchema
>;

/**
 * Respuesta HTTP 200 de la baja lógica de un Evento ATP.
 */
export const EliminarEventoAtpResponseSchema = z.object({
  message: z.string().openapi({
    example: "Evento ATP dado de baja lógicamente exitosamente.",
  }),
  data: EventoAtpEliminadoPayloadSchema,
});

export type EliminarEventoAtpResponse = z.infer<
  typeof EliminarEventoAtpResponseSchema
>;

/**
 * Cuerpo HTTP 409 con el detalle de las entidades vinculadas que impiden la baja.
 */
export const EventoAtpConflictoEliminacionSchema = z.object({
  statusCode: z.literal(409),
  error: z.literal("Conflict"),
  codigo: z.literal("EVENTO_ATP_CON_OPERACIONES_ACTIVAS"),
  message: z.string().openapi({
    example:
      "No es posible dar de baja el Evento ATP 'ATP-2026-0001' porque mantiene operaciones activas vinculadas.",
  }),
  detalles: DependenciasActivasEventoAtpSchema,
});

export type EventoAtpConflictoEliminacion = z.infer<
  typeof EventoAtpConflictoEliminacionSchema
>;

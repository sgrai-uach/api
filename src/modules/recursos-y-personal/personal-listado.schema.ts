import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  PaginationQuerySchema,
  PaginationMetaSchema,
} from "@/lib/shared/pagination.schema";

extendZodWithOpenApi(z);

export const EstadoOperativoPersonalEnum = z.enum([
  "disponible",
  "en_mision",
  "en_patrulla",
  "descanso",
  "licencia",
  "inactivo",
]);

/**
 * En H11 la disponibilidad se normalizó a `usuario.estado_operativo`.
 * Se mantiene el alias histórico para no romper imports de otros módulos.
 */
export const EstadoOperativoEnum = EstadoOperativoPersonalEnum;

/**
 * Esquema de consulta para listar personal/empleados con paginación y filtros.
 */
export const ListarPersonalQuerySchema = PaginationQuerySchema.extend({
  cuadranteId: z.string().uuid().optional().openapi({
    description: "Filtrar por UUID de cuadrante territorial",
    example: "30000000-0000-4000-8000-000000000001",
  }),
  cuadrante_id: z.string().uuid().optional(),
  rolId: z.string().uuid().optional().openapi({
    description: "Filtrar por UUID de rol",
  }),
  rol_id: z.string().uuid().optional(),
  rolCodigo: z.string().trim().optional().openapi({
    description: "Filtrar por código de rol canónico (ej. ASISTENTE_SOCIAL)",
    example: "ASISTENTE_SOCIAL",
  }),
  rol_codigo: z.string().trim().optional(),
  permiso: z.string().trim().optional().openapi({
    description:
      "Filtrar por uno o más códigos de permiso RBAC separados por coma (ej. terreno:patrulla:asignable)",
    example: "terreno:patrulla:asignable",
  }),
  estadoOperativo: EstadoOperativoEnum.optional().openapi({
    description: "Filtrar por estado operativo (disponibilidad actual) del funcionario",
    example: "disponible",
  }),
  estado_operativo: EstadoOperativoEnum.optional(),
  cargo: z.string().trim().optional().openapi({
    description: "Filtrar por cargo funcional de personal",
    example: "Conductor",
  }),
  especialidad: z.string().trim().optional().openapi({
    description: "Filtrar por especialidad técnica de personal",
    example: "Motosierrista",
  }),
  soloPersonal: z
    .preprocess((val) => val === "true" || val === true, z.boolean().optional())
    .openapi({
      description: "Si es true, solo retorna usuarios con ficha operativa en personal",
    }),
  solo_personal: z.preprocess(
    (val) => val === "true" || val === true,
    z.boolean().optional()
  ),
  sinAsignacionCuadrilla: z
    .preprocess((val) => val === "true" || val === true, z.boolean().optional())
    .openapi({
      description:
        "Si es true, excluye a los funcionarios que ya lideran o integran una cuadrilla operativa activa (aptos como candidatos a delegado o dotación de cuadrilla).",
      example: true,
    }),
  sin_asignacion_cuadrilla: z.preprocess(
    (val) => val === "true" || val === true,
    z.boolean().optional()
  ),
  excluirCuadrillaId: z
    .string()
    .uuid()
    .optional()
    .openapi({
      description:
        "Cuadrilla a considerar durante la exclusión de asignaciones (flujo de edición: mantiene visibles los integrantes de la cuadrilla que se está editando).",
      example: "50000000-0000-4000-8000-000000000001",
    }),
  excluir_cuadrilla_id: z.string().uuid().optional(),
  busqueda: z.string().trim().optional().openapi({
    description: "Búsqueda textual sobre RUT, nombres, apellidos o email",
    example: "Pérez",
  }),
  q: z.string().trim().optional().openapi({
    description: "Alias rápido para búsqueda textual",
  }),
  pagina: z.coerce.number().int().min(1).optional().openapi({
    description: "Alias legado de 'page'",
  }),
  limite: z.coerce.number().int().min(1).max(100).optional().openapi({
    description: "Alias legado de 'limit'",
  }),
  incluirInactivos: z
    .preprocess((val) => val === "true" || val === true, z.boolean().optional())
    .openapi({
      description: "Si es true, incluye funcionarios inactivos (activo = false)",
    }),
  incluir_inactivos: z.preprocess(
    (val) => val === "true" || val === true,
    z.boolean().optional()
  ),
  estado: z.enum(["activo", "inactivo", "todos"]).optional().openapi({
    description: "Filtrar por estado activo/inactivo/todos de usuario",
    example: "activo",
  }),
  ordenarPor: z
    .enum(["apellidos", "nombres", "rut", "estadoOperativo"])
    .default("apellidos")
    .openapi({
      description: "Campo de ordenamiento",
      example: "apellidos",
    }),
  ordenar_por: z.enum(["apellidos", "nombres", "rut", "estadoOperativo"]).optional(),
  orden: z.enum(["asc", "desc"]).default("asc").openapi({
    description: "Dirección del ordenamiento",
    example: "asc",
  }),
});

export type ListarPersonalQuery = z.infer<typeof ListarPersonalQuerySchema>;

export const PersonalItemSchema = z.object({
  usuario_id: z.string().uuid(),
  rut: z.string(),
  nombres: z.string(),
  apellidos: z.string(),
  email: z.string().email(),
  telefono: z.string().nullable(),
  usuario_activo: z.boolean(),
  fecha_ingreso: z.string().nullable().optional(),
  fecha_salida: z.string().nullable().optional(),
  rol_id: z.string().uuid().nullable(),
  rol_codigo: z.string().nullable(),
  rol_nombre: z.string().nullable(),
  cuadrante_id: z.string().uuid().nullable(),
  cuadrante_codigo: z.string().nullable(),
  cuadrante_nombre: z.string().nullable(),
  personal_id: z.string().uuid().nullable(),
  especialidad: z.string().nullable(),
  cargo: z.string().nullable(),
  estado_operativo: EstadoOperativoEnum.openapi({
    description:
      "Disponibilidad actual del funcionario. Siempre presente: reside en `usuario.estado_operativo`.",
    example: "disponible",
  }),
  disponible_terreno: z
    .boolean()
    .nullable()
    .openapi({
      description:
        "Capacidad/aptitud para salir a terreno. `null` indica que el usuario no possui ficha de terreno (no aplica).",
      example: true,
    }),
  observaciones: z.string().nullable(),
  personal_updated_at: z.date().nullable().optional(),
  es_personal: z.boolean(),
  casos_fibe_asignados: z.number().int().nonnegative().default(0).openapi({
    description: "Cantidad de casos FIBE activos asignados al asistente social",
    example: 2,
  }),
});

export type PersonalItem = z.infer<typeof PersonalItemSchema>;

export const ListarPersonalResponseSchema = z.object({
  data: z.array(PersonalItemSchema),
  meta: PaginationMetaSchema,
});

export type ListarPersonalResponse = z.infer<typeof ListarPersonalResponseSchema>;

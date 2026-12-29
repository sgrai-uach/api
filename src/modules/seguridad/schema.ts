import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { validarRutChileno } from "@/lib/shared/chilean-formats";

extendZodWithOpenApi(z);

/**
 * Esquema de permiso asignado a un perfil, incluyendo datos de auditoría.
 */
export const PermisoAsignadoSchema = z
  .object({
    id: z.string().uuid().openapi({
      description: "UUID del permiso",
      example: "10000000-0000-0000-0000-000000000003",
    }),
    codigo: z.string().openapi({
      description: "Código único de autorización del permiso",
      example: "seguridad:roles:leer",
    }),
    nombre: z.string().openapi({
      description: "Nombre legible del permiso",
      example: "Visualizar Roles y Permisos",
    }),
    descripcion: z.string().nullable().openapi({
      description: "Descripción detallada de la acción permitida",
      example: "Permite consultar el listado y detalle de perfiles y sus permisos actuales",
    }),
    modulo: z.string().openapi({
      description: "Módulo funcional al que pertenece el permiso",
      example: "Seguridad",
    }),
    asignadoEn: z.string().openapi({
      description: "Fecha y hora ISO de la asignación del permiso al rol",
      example: "2026-09-13T23:00:00.000Z",
    }),
    asignadoPorId: z.string().uuid().nullable().openapi({
      description: "UUID del usuario administrador que realizó la asignación",
      example: "00000000-0000-0000-0000-000000000001",
    }),
  })
  .openapi("PermisoAsignado");

export type PermisoAsignado = z.infer<typeof PermisoAsignadoSchema>;

/**
 * Esquema de un Perfil/Rol con su lista de permisos y metadatos de auditoría.
 */
export const RolItemSchema = z
  .object({
    id: z.string().uuid().openapi({
      description: "UUID del rol/perfil",
      example: "20000000-0000-0000-0000-000000000001",
    }),
    nombre: z.string().openapi({
      description: "Nombre del perfil institucional",
      example: "Administrador",
    }),
    descripcion: z.string().nullable().openapi({
      description: "Descripción de las responsabilidades del perfil",
      example: "Acceso total y configuración del sistema",
    }),
    activo: z.boolean().openapi({
      description: "Indica si el perfil se encuentra activo en el sistema",
      example: true,
    }),
    esSistema: z.boolean().openapi({
      description: "Indica si es un perfil base protegido del sistema",
      example: true,
    }),
    esGlobal: z.boolean().openapi({
      description: "Indica si el rol tiene alcance global comunal (sin cuadrante asignado)",
      example: false,
    }),
    cantidadPermisos: z.number().int().nonnegative().openapi({
      description: "Total de permisos actualmente asignados al rol",
      example: 9,
    }),
    permisos: z.array(PermisoAsignadoSchema).openapi({
      description: "Lista de permisos asignados. Si no posee ninguno, retorna un arreglo vacío",
    }),
    creadoEn: z.string().openapi({
      description: "Fecha y hora ISO de creación del perfil",
      example: "2026-09-13T23:00:00.000Z",
    }),
    actualizadoEn: z.string().openapi({
      description: "Fecha y hora ISO de la última actualización del perfil",
      example: "2026-09-13T23:00:00.000Z",
    }),
  })
  .openapi("RolItem");

export type RolItem = z.infer<typeof RolItemSchema>;

/**
 * Esquema de respuesta para el listado de roles y permisos.
 */
export const ListarRolesResponseSchema = z
  .object({
    data: z.array(RolItemSchema).openapi({
      description: "Colección de perfiles con sus permisos asignados",
    }),
    total: z.number().int().nonnegative().openapi({
      description: "Cantidad total de perfiles registrados",
      example: 8,
    }),
  })
  .openapi("ListarRolesResponse");

export type ListarRolesResponse = z.infer<typeof ListarRolesResponseSchema>;

/**
 * Esquema de respuesta para el detalle de un rol específico.
 */
export const RolDetalleResponseSchema = z
  .object({
    data: RolItemSchema.openapi({
      description: "Detalle del perfil y sus permisos asignados",
    }),
  })
  .openapi("RolDetalleResponse");

export type RolDetalleResponse = z.infer<typeof RolDetalleResponseSchema>;

/**
 * Esquema de un ítem del catálogo general de permisos clasificado por módulo.
 */
export const PermisoCatalogoItemSchema = z
  .object({
    id: z.string().uuid().openapi({
      description: "UUID del permiso",
      example: "10000000-0000-4000-8000-000000000001",
    }),
    codigo: z.string().openapi({
      description: "Código único de autorización del permiso",
      example: "recursos:crear",
    }),
    nombre: z.string().openapi({
      description: "Nombre legible del permiso",
      example: "Crear Recursos",
    }),
    descripcion: z.string().nullable().openapi({
      description: "Descripción detallada de la acción permitida",
      example: "Permite crear nuevos recursos en el inventario logístico",
    }),
    modulo: z.string().openapi({
      description: "Módulo funcional al que pertenece el permiso",
      example: "Recursos y Personal",
    }),
    subpermisosIds: z.array(z.string().uuid()).optional().default([]).openapi({
      description: "UUIDs de los subpermisos entregados automáticamente por implicación transitiva",
    }),
    subpermisosCodigos: z.array(z.string()).optional().default([]).openapi({
      description: "Códigos de los subpermisos entregados automáticamente por implicación transitiva",
    }),
  })
  .openapi("PermisoCatalogoItem");

export type PermisoCatalogoItem = z.infer<typeof PermisoCatalogoItemSchema>;

/**
 * Esquema de respuesta para el catálogo completo de permisos del sistema.
 */
export const ListarPermisosResponseSchema = z
  .object({
    data: z.array(PermisoCatalogoItemSchema).openapi({
      description: "Colección completa de permisos clasificados por módulo funcional",
    }),
    total: z.number().int().nonnegative().openapi({
      description: "Cantidad total de permisos registrados en el catálogo",
      example: 9,
    }),
  })
  .openapi("ListarPermisosResponse");

export type ListarPermisosResponse = z.infer<typeof ListarPermisosResponseSchema>;

/**
 * Esquema de entrada para actualizar atómicamente los permisos asignados a un rol.
 */
export const ActualizarPermisosRolInputSchema = z
  .object({
    permisoIds: z.array(z.string().uuid()).openapi({
      description: "Lista de UUIDs de permisos a asignar al perfil (reemplazo masivo atómico)",
      example: [
        "10000000-0000-4000-8000-000000000001",
        "10000000-0000-4000-8000-000000000003",
      ],
    }),
  })
  .openapi("ActualizarPermisosRolInput");

export type ActualizarPermisosRolInput = z.infer<
  typeof ActualizarPermisosRolInputSchema
>;

/**
 * Esquema de respuesta tras la actualización exitosa de permisos de un perfil.
 */
export const ActualizarPermisosRolResponseSchema = z
  .object({
    message: z.string().openapi({
      description: "Mensaje confirmando la actualización atómica en la base de datos",
      example: "Permisos actualizados correctamente en la base de datos",
    }),
    data: RolItemSchema.openapi({
      description: "Detalle del perfil y sus permisos asignados actualizados",
    }),
  })
  .openapi("ActualizarPermisosRolResponse");

export type ActualizarPermisosRolResponse = z.infer<
  typeof ActualizarPermisosRolResponseSchema
>;

/**
 * Esquema de entrada para crear un nuevo rol/perfil personalizado.
 */
export const CrearRolInputSchema = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(2, "El nombre del rol debe tener al menos 2 caracteres.")
      .max(100, "El nombre del rol no puede exceder los 100 caracteres.")
      .openapi({
        description: "Nombre único del rol",
        example: "Coordinador Logístico",
      }),
    codigo: z
      .string()
      .trim()
      .min(2, "El código del rol debe tener al menos 2 caracteres.")
      .max(50, "El código del rol no puede exceder los 50 caracteres.")
      .optional()
      .openapi({
        description: "Código identificador único (si se omite, se genera automáticamente desde el nombre)",
        example: "COORDINADOR_LOGISTICO",
      }),
    descripcion: z
      .string()
      .trim()
      .max(500, "La descripción no puede exceder los 500 caracteres.")
      .nullable()
      .optional()
      .openapi({
        description: "Descripción opcional de las responsabilidades del rol",
        example: "Coordina despacho y reposición de insumos de emergencia",
      }),
    permisoIds: z
      .array(z.string().uuid("Cada identificador de permiso debe ser un UUID válido."))
      .optional()
      .default([])
      .openapi({
        description: "Lista opcional de UUIDs de permisos iniciales a asignar al nuevo rol",
        example: ["10000000-0000-4000-8000-000000000001"],
      }),
    esGlobal: z
      .boolean()
      .optional()
      .default(false)
      .openapi({
        description: "Indica si el rol opera a nivel global comunal sin cuadrante asignado",
        example: false,
      }),
  })
  .openapi("CrearRolInput");

export type CrearRolInput = z.infer<typeof CrearRolInputSchema>;

/**
 * Esquema de respuesta tras la creación exitosa de un rol.
 */
export const CrearRolResponseSchema = z
  .object({
    message: z.string().openapi({
      description: "Mensaje de confirmación de creación",
      example: "Rol creado exitosamente.",
    }),
    data: RolItemSchema.openapi({
      description: "Detalle del rol recién creado con sus permisos iniciales",
    }),
  })
  .openapi("CrearRolResponse");

export type CrearRolResponse = z.infer<typeof CrearRolResponseSchema>;

/**
 * Esquema de respuesta tras la eliminación exitosa de un rol.
 */
export const EliminarRolResponseSchema = z
  .object({
    message: z.string().openapi({
      description: "Mensaje de confirmación de eliminación",
      example: "Rol eliminado exitosamente.",
    }),
    id: z.string().uuid().openapi({
      description: "UUID del rol eliminado",
      example: "20000000-0000-4000-8000-000000000099",
    }),
  })
  .openapi("EliminarRolResponse");

export type EliminarRolResponse = z.infer<typeof EliminarRolResponseSchema>;

/**
 * Esquema de validación para el parámetro de ruta 'id' del rol (UUID RFC 4122).
 */
export const RolIdParamSchema = z
  .string()
  .uuid("El identificador de rol proporcionado no es un UUID válido.")
  .openapi({
    description: "UUID del rol/perfil institucional",
    example: "20000000-0000-4000-8000-000000000001",
  });

export type RolIdParam = z.infer<typeof RolIdParamSchema>;

/**
 * Esquema del rol asignado al usuario activo en sesión.
 */
export const UsuarioActivoRolSchema = z
  .object({
    id: z.string().uuid().openapi({
      description: "UUID del rol asignado",
      example: "20000000-0000-4000-8000-000000000001",
    }),
    nombre: z.string().openapi({
      description: "Nombre del rol institucional",
      example: "Administrador",
    }),
    codigo: z.string().openapi({
      description: "Código identificador del rol",
      example: "ADMIN",
    }),
    esAdmin: z.boolean().openapi({
      description: "Indica si el usuario tiene privilegios de Administrador global",
      example: true,
    }),
    esGlobal: z.boolean().optional().default(false).openapi({
      description: "Indica si el rol tiene alcance global comunal",
      example: true,
    }),
  })
  .openapi("UsuarioActivoRol");

export type UsuarioActivoRol = z.infer<typeof UsuarioActivoRolSchema>;

/**
 * Esquema del ítem consolidado de usuario activo con sus permisos dinámicos.
 */
export const UsuarioActivoItemSchema = z
  .object({
    id: z.string().uuid().openapi({
      description: "UUID del usuario autenticado",
      example: "00000000-0000-4000-8000-000000000001",
    }),
    rut: z.string().openapi({
      description: "RUT del funcionario o informante autenticado",
      example: "11111111-1",
    }),
    nombre: z.string().openapi({
      description: "Nombre y apellidos del usuario",
      example: "Administrador Municipal",
    }),
    email: z.email().openapi({
      description: "Correo del usuario",
      example: "admin@valdivia.cl",
    }),
    activo: z.boolean().openapi({
      description: "Indica si la cuenta del usuario está habilitada",
      example: true,
    }),
    cuadranteId: z.string().uuid().nullable().optional().openapi({
      description: "UUID del cuadrante territorial al que pertenece (si aplica)",
      example: "30000000-0000-4000-8000-000000000001",
    }),
    cuadranteNombre: z.string().nullable().optional().openapi({
      description: "Nombre del cuadrante territorial adscrito",
      example: "Cuadrante Norte",
    }),
    rol: UsuarioActivoRolSchema.openapi({
      description: "Información del rol institucional asignado",
    }),
    permisos: z.array(z.string()).openapi({
      description: "Lista de códigos de permisos asignados en tiempo real al usuario",
      example: ["seguridad:roles:leer", "seguridad:roles:gestionar"],
    }),
    puedeAccederTerreno: z.boolean().optional().default(false).openapi({
      description: "Indica si el usuario tiene acceso a la aplicación de terreno (terreno:app:acceder)",
      example: false,
    }),
    soloTerreno: z.boolean().optional().default(false).openapi({
      description: "Indica si el usuario opera exclusivamente en la aplicación de terreno (sin acceso web de gestión)",
      example: false,
    }),
    unidadId: z.string().uuid().nullable().optional().openapi({
      description: "UUID de la unidad táctica u operativa asignada (patrulla o cuadrilla)",
      example: "40000000-0000-4000-8000-000000000001",
    }),
    unidadNombre: z.string().nullable().optional().openapi({
      description: "Nombre de la unidad táctica u operativa asignada",
      example: "Patrulla Verificadora Alfa",
    }),
    unidadTipo: z.enum(["PATRULLA", "CUADRILLA"]).nullable().optional().openapi({
      description: "Tipo de unidad operativa asignada al usuario en terreno",
      example: "PATRULLA",
    }),
    unidadActiva: z.boolean().optional().openapi({
      description: "Indica si la unidad operativa se encuentra activa (false si fue dada de baja mediante baja lógica)",
      example: true,
    }),
    esLiderUnidad: z.boolean().optional().openapi({
      description: "Indica si el usuario es líder o delegado titular de la unidad operativa asignada",
      example: true,
    }),
  })
  .openapi("UsuarioActivoItem");

export type UsuarioActivoItem = z.infer<typeof UsuarioActivoItemSchema>;

/**
 * Esquema de respuesta para GET /api/seguridad/usuario-activo.
 */
export const UsuarioActivoResponseSchema = z
  .object({
    data: UsuarioActivoItemSchema.openapi({
      description: "Datos del usuario activo y sus permisos dinámicos",
    }),
  })
  .openapi("UsuarioActivoResponse");

export type UsuarioActivoResponse = z.infer<typeof UsuarioActivoResponseSchema>;

/**
 * Esquema de entrada para autenticación de usuario (login).
 */
export const LoginRequestSchema = z
  .object({
    identificador: z
      .string()
      .trim()
      .min(1, "El identificador (correo o RUT) es obligatorio")
      .openapi({
        description: "Correo electrónico corporativo (@valdivia.cl) o RUT chileno del funcionario",
        example: "admin@valdivia.cl",
      }),
    password: z
      .string()
      .min(1, "La contraseña es obligatoria")
      .openapi({
        description: "Contraseña en texto plano para autenticación",
        example: "<ContrasenaSegura1!>",
      }),
  })
  .openapi("LoginRequest");

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

/**
 * Esquema del perfil de usuario autenticado retornado en la sesión.
 */
export const UsuarioPerfilSesionSchema = z
  .object({
    id: z.string().uuid().openapi({
      description: "UUID del usuario autenticado",
      example: "00000000-0000-4000-8000-000000000001",
    }),
    rut: z.string().openapi({
      description: "RUT chileno del usuario",
      example: "11111111-1",
    }),
    nombre: z.string().openapi({
      description: "Nombre completo consolidado",
      example: "Administrador General",
    }),
    email: z.string().email().openapi({
      description: "Correo corporativo",
      example: "admin@valdivia.cl",
    }),
    rolId: z.string().uuid().openapi({
      description: "UUID del rol asignado",
      example: "20000000-0000-4000-8000-000000000001",
    }),
    rolNombre: z.string().openapi({
      description: "Nombre del rol",
      example: "Administrador",
    }),
    rolCodigo: z.string().openapi({
      description: "Código canónico del rol",
      example: "ADMIN",
    }),
    rolEsGlobal: z.boolean().optional().default(false).openapi({
      description: "Indica si el rol del usuario tiene alcance global comunal",
      example: true,
    }),
    cuadranteId: z.string().uuid().nullable().openapi({
      description: "UUID del cuadrante territorial asignado (si aplica)",
      example: "30000000-0000-4000-8000-000000000001",
    }),
    cuadranteNombre: z.string().nullable().optional().openapi({
      description: "Nombre del cuadrante territorial asignado (si aplica)",
      example: "Cuadrante Calle Calle",
    }),
    permisos: z.array(z.string()).openapi({
      description: "Lista de códigos de permisos activos del usuario",
      example: ["seguridad:roles:leer", "seguridad:roles:gestionar"],
    }),
    puedeAccederTerreno: z.boolean().optional().default(false).openapi({
      description: "Indica si el usuario tiene acceso a la aplicación de terreno (terreno:app:acceder)",
      example: false,
    }),
    soloTerreno: z.boolean().optional().default(false).openapi({
      description: "Indica si el usuario opera exclusivamente en la aplicación de terreno (sin acceso web de gestión)",
      example: false,
    }),
    unidadId: z.string().uuid().nullable().optional().openapi({
      description: "UUID de la unidad táctica u operativa asignada (patrulla o cuadrilla)",
      example: "40000000-0000-4000-8000-000000000001",
    }),
    unidadNombre: z.string().nullable().optional().openapi({
      description: "Nombre de la unidad táctica u operativa asignada",
      example: "Patrulla Verificadora Alfa",
    }),
    unidadTipo: z.enum(["PATRULLA", "CUADRILLA"]).nullable().optional().openapi({
      description: "Tipo de unidad operativa asignada al usuario en terreno",
      example: "PATRULLA",
    }),
    unidadActiva: z.boolean().optional().openapi({
      description: "Indica si la unidad operativa se encuentra activa (false si fue dada de baja mediante baja lógica)",
      example: true,
    }),
    esLiderUnidad: z.boolean().optional().openapi({
      description: "Indica si el usuario es líder o delegado titular de la unidad operativa asignada",
      example: true,
    }),
  })
  .openapi("UsuarioPerfilSesion");

export type UsuarioPerfilSesion = z.infer<typeof UsuarioPerfilSesionSchema>;

/**
 * Datos internos de la respuesta de inicio de sesión exitoso.
 */
export const LoginDataSchema = z
  .object({
    token: z
      .string()
      .optional()
      .openapi({
        description:
          "Token JWT de sesión (solo se retorna en cuerpo JSON para clientes no-navegador con cabecera X-Auth-Mode: bearer)",
        example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      }),
    tipoToken: z
      .literal("Bearer")
      .optional()
      .openapi({
        description: "Tipo de token para uso en cabecera HTTP (solo modo bearer)",
        example: "Bearer",
      }),
    tipoSesion: z
      .enum(["cookie", "bearer"])
      .optional()
      .openapi({
        description: "Mecanismo de transporte de sesión emitido por el servidor",
        example: "cookie",
      }),
    expiraEn: z.string().openapi({
      description: "Fecha y hora ISO de expiración del token",
      example: "2026-10-01T04:00:00.000Z",
    }),
    usuario: UsuarioPerfilSesionSchema,
  })
  .openapi("LoginData");

export type LoginData = z.infer<typeof LoginDataSchema>;

/**
 * Esquema de respuesta para POST /api/seguridad/login.
 */
export const LoginResponseSchema = z
  .object({
    data: LoginDataSchema,
  })
  .openapi("LoginResponse");

export type LoginResponse = z.infer<typeof LoginResponseSchema>;

/**
 * Esquema de validación para la fortaleza de contraseñas institucionales.
 * Mínimo 10 caracteres, máximo 72 bytes UTF-8 (límite bcrypt), mayúscula, minúscula, dígito y carácter especial.
 */
export const PoliticaPasswordSchema = z
  .string()
  .min(10, "La contraseña debe tener al menos 10 caracteres")
  .max(72, "La contraseña no puede exceder 72 caracteres")
  .refine((val) => Buffer.byteLength(val, "utf8") <= 72, {
    message: "La contraseña no puede superar los 72 bytes UTF-8",
  })
  .regex(/[A-Z]/, "La contraseña debe contener al menos una letra mayúscula")
  .regex(/[a-z]/, "La contraseña debe contener al menos una letra minúscula")
  .regex(/\d/, "La contraseña debe contener al menos un número")
  .regex(/[^A-Za-z0-9]/, "La contraseña debe contener al menos un carácter especial")
  .openapi({
    description:
      "Contraseña segura: 10-72 bytes, con mayúsculas, minúsculas, dígitos y caracteres especiales",
    example: "<ContrasenaSegura1!>",
  });

/**
 * Esquema de solicitud para solicitar recuperación de contraseña.
 * Requiere un correo @valdivia.cl o un RUT chileno válido.
 */
export const RecuperarContrasenaRequestSchema = z
  .object({
    identificador: z
      .string()
      .trim()
      .min(1, "El identificador es obligatorio")
      .refine(
        (val) => {
          const esEmailValdivia = /^[a-zA-Z0-9._%+-]+@valdivia\.cl$/i.test(val);
          const esRut = validarRutChileno(val);
          return esEmailValdivia || esRut;
        },
        {
          message:
            "El identificador debe ser un correo institucional (@valdivia.cl) o un RUT chileno válido",
        }
      )
      .openapi({
        description: "Correo institucional (@valdivia.cl) o RUT chileno del funcionario",
        example: "carlos.miranda@valdivia.cl",
      }),
  })
  .openapi("RecuperarContrasenaRequest");

export type RecuperarContrasenaRequest = z.infer<typeof RecuperarContrasenaRequestSchema>;

/**
 * Esquema de solicitud para restablecer contraseña mediante token criptográfico.
 */
export const RestablecerContrasenaRequestSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(1, "El token de recuperación es obligatorio")
      .openapi({
        description: "Token criptográfico efímero recibido por correo institucional",
        example: "N2ZmNGViMGQzYjYw...",
      }),
    nuevaPassword: PoliticaPasswordSchema,
    confirmacionPassword: z
      .string()
      .min(1, "La confirmación de contraseña es obligatoria")
      .openapi({
        description: "Confirmación idéntica de la nueva contraseña",
        example: "<ContrasenaSegura1!>",
      }),
  })
  .refine((data) => data.nuevaPassword === data.confirmacionPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmacionPassword"],
  })
  .openapi("RestablecerContrasenaRequest");

export type RestablecerContrasenaRequest = z.infer<typeof RestablecerContrasenaRequestSchema>;

/**
 * Esquema de respuesta con mensaje descriptivo para operaciones de seguridad.
 */
export const MensajeGenericoResponseSchema = z
  .object({
    message: z.string().openapi({
      description: "Mensaje descriptivo del resultado de la operación",
      example: "Si el identificador corresponde a una cuenta registrada, se enviará un enlace de recuperación.",
    }),
  })
  .openapi("MensajeGenericoResponse");

export type MensajeGenericoResponse = z.infer<typeof MensajeGenericoResponseSchema>;

/**
 * Esquema de entrada para actualizar el alcance territorial (`esGlobal`) de un rol personalizado.
 */
export const ActualizarRolInputSchema = z
  .object({
    esGlobal: z.boolean().openapi({
      description: "Indica si el rol opera a nivel global comunal",
      example: true,
    }),
    cuadranteIdPorDefecto: z
      .string()
      .uuid("cuadranteIdPorDefecto debe ser un UUID válido.")
      .optional()
      .openapi({
        description:
          "Cuadrante por defecto a asignar a funcionarios existentes sin cuadrante al pasar de rol global a territorial",
        example: "30000000-0000-4000-8000-000000000001",
      }),
  })
  .openapi("ActualizarRolInput");

export type ActualizarRolInput = z.infer<typeof ActualizarRolInputSchema>;

/**
 * Esquema de respuesta tras actualizar el alcance territorial de un rol personalizado.
 */
export const ActualizarRolResponseSchema = z
  .object({
    message: z.string().openapi({
      description: "Mensaje de confirmación de actualización",
      example: "Alcance territorial del rol actualizado exitosamente.",
    }),
    data: RolItemSchema.openapi({
      description: "Detalle completo del rol actualizado",
    }),
    usuariosActualizados: z.number().int().nonnegative().openapi({
      description: "Cantidad de funcionarios cuyo cuadrante fue actualizado durante la transición",
      example: 0,
    }),
  })
  .openapi("ActualizarRolResponse");

export type ActualizarRolResponse = z.infer<typeof ActualizarRolResponseSchema>;


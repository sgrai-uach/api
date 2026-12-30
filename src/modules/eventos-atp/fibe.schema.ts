import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  validarRutChileno,
  normalizarRutChileno,
  validarTelefonoChileno,
  normalizarTelefonoChileno,
} from "@/lib/shared/chilean-formats";
import {
  ClasificacionAfectacionPersonaSenapredSchema,
  type IntegranteFamilia,
} from "@/modules/shared/familia-afectada.schema";

extendZodWithOpenApi(z);

export const NivelDanoViviendaFibeSchema = z.enum([
  "NO_AFECTADA",
  "LEVE",
  "MODERADO",
  "MAYOR_NO_HABITABLE",
  "DESTRUCCION_TOTAL",
]);

export type NivelDanoViviendaFibe = z.infer<typeof NivelDanoViviendaFibeSchema>;

export const ZonaHogarFibeSchema = z.enum(["URBANA", "RURAL"]);
export type ZonaHogarFibe = z.infer<typeof ZonaHogarFibeSchema>;

export const NacionalidadFibeSchema = z.enum(["CH", "EXT"]);
export type NacionalidadFibe = z.infer<typeof NacionalidadFibeSchema>;

export const GeneroFibeSchema = z.enum(["F", "M", "OTRO"]);
export type GeneroFibe = z.infer<typeof GeneroFibeSchema>;

export const RUBROS_FIBE_CATALOGO = [
  { value: "1", label: "1. No aplica" },
  { value: "2", label: "2. Agricultura, ganadería, caza y silvicultura" },
  { value: "3", label: "3. Pesca y acuicultura" },
  { value: "4", label: "4. Explotación de minas y canteras" },
  { value: "5", label: "5. Industria manufacturera" },
  { value: "6", label: "6. Construcción" },
  { value: "7", label: "7. Comercio" },
  { value: "8", label: "8. Transporte y almacenamiento" },
  { value: "9", label: "9. Alojamiento y servicios de comida" },
  { value: "10", label: "10. Otros servicios / Independiente" },
] as const;

export const NecesidadBasicaCategoriaFibeSchema = z.enum([
  "ALIMENTOS",
  "AGUA",
  "ALIMENTACION_LACTANTES",
  "COLCHONES_FRAZADAS",
  "ARTICULOS_HIGIENE_PERSONAL",
  "SOLUCION_HABITACIONAL_TRANSITORIA",
  "PANALES",
  "VESTUARIO",
  "CALEFACCION",
  "ARTICULOS_ASEO",
  "MATERIALES_COCINA",
  "MATERIALES_CONSTRUCCION",
]);
export type NecesidadBasicaCategoriaFibe = z.infer<
  typeof NecesidadBasicaCategoriaFibeSchema
>;

export const TipoPanalesFibeSchema = z.enum(["ADULTO", "NINO", "AMBOS"]);
export type TipoPanalesFibe = z.infer<typeof TipoPanalesFibeSchema>;

export const TipoViviendaFibeSchema = z.enum([
  "CASA",
  "DEPARTAMENTO",
  "MEDIAGUA",
  "OTRO",
]);
export type TipoViviendaFibe = z.infer<typeof TipoViviendaFibeSchema>;

export const OcupacionSitioFibeSchema = z.enum([
  "PROPIO",
  "ARRENDADO",
  "CEDIDO_O_ALLEGADO",
  "OCUPACION_IRREGULAR",
  "OTRO",
]);
export type OcupacionSitioFibe = z.infer<typeof OcupacionSitioFibeSchema>;

export const DondeDuermeFibeSchema = z.enum([
  "DOMICILIO",
  "RECINTO_TRANSITORIO",
  "OTRO_DOMICILIO",
  "VIA_PUBLICA",
]);
export type DondeDuermeFibe = z.infer<typeof DondeDuermeFibeSchema>;

export const AfectacionEnseresFibeSchema = z.enum([
  "NO_AFECTADOS",
  "POCO_AFECTADOS",
  "MEDIANAMENTE_AFECTADOS",
  "MUY_AFECTADOS",
]);
export type AfectacionEnseresFibe = z.infer<typeof AfectacionEnseresFibeSchema>;

export const AfectacionViviendaFibeSchema = z.enum([
  "NO_AFECTADA",
  "POCO_AFECTADA",
  "MEDIANAMENTE_AFECTADA",
  "MUY_AFECTADA",
  "DESTRUIDA",
]);
export type AfectacionViviendaFibe = z.infer<typeof AfectacionViviendaFibeSchema>;

export const TipoAyudaRedesFibeSchema = z.enum([
  "CUIDADO_INTEGRANTE",
  "RECUPERACION_ENSERES",
  "REPARACION_VIVIENDA",
  "AYUDA_ECONOMICA",
  "USO_TECNOLOGIAS",
  "EMPLEO",
]);
export type TipoAyudaRedesFibe = z.infer<typeof TipoAyudaRedesFibeSchema>;

const fechaIsoOpcionalSchema = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .refine(
    (v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v),
    "La fecha debe tener formato YYYY-MM-DD."
  )
  .nullable()
  .optional();

function crearTelefonoOpcionalFibeSchema() {
  return z
    .string()
    .trim()
    .max(50, "El teléfono no puede superar 50 caracteres.")
    .transform((v) => (v === "" ? null : v))
    .refine(
      (v) => v === null || validarTelefonoChileno(v),
      "Debe ser un teléfono chileno válido (ej. +56912345678)."
    )
    .transform((v) => (typeof v === "string" ? normalizarTelefonoChileno(v) : v))
    .nullable()
    .optional();
}

export const EncabezadoFibeSchema = z.object({
  nombreEmergencia: z
    .string()
    .trim()
    .max(200, "El nombre de la emergencia no puede superar 200 caracteres.")
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  fechaEvento: fechaIsoOpcionalSchema,
  fechaEncuestaje: fechaIsoOpcionalSchema,
  fechaDigitacion: fechaIsoOpcionalSchema,
});

export const DireccionHogarFibeSchema = z.object({
  region: z.string().trim().min(1, "La región es obligatoria.").max(100),
  comuna: z.string().trim().min(1, "La comuna es obligatoria.").max(100),
  ciudadLocalidad: z
    .string()
    .trim()
    .min(1, "La ciudad o localidad es obligatoria.")
    .max(120),
  poblacionSectorVilla: z
    .string()
    .trim()
    .max(120)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  unidadVecinal: z
    .string()
    .trim()
    .max(60)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  calle: z
    .string()
    .trim()
    .min(1, "La calle/avenida/camino/pasaje es obligatoria.")
    .max(180),
  numero: z.string().trim().min(1, "El número es obligatorio.").max(30),
  departamento: z
    .string()
    .trim()
    .max(30)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  block: z
    .string()
    .trim()
    .max(30)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  telefono1: crearTelefonoOpcionalFibeSchema(),
  telefono2: crearTelefonoOpcionalFibeSchema(),
  utmHuso: z
    .string()
    .trim()
    .max(10)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  utmEste: z
    .string()
    .trim()
    .max(30)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  utmNorte: z
    .string()
    .trim()
    .max(30)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional(),
  zona: ZonaHogarFibeSchema,
});

export const IntegranteFibeSchema = z
  .object({
    id: z.string().trim().max(100).optional(),
    numero: z.coerce.number().int().min(1).max(500),
    documentoIdentidad: z
      .string()
      .trim()
      .min(1, "El documento de identidad es obligatorio.")
      .max(30, "El documento no puede superar 30 caracteres."),
    nombres: z.string().trim().min(1, "El nombre es obligatorio.").max(100),
    primerApellido: z
      .string()
      .trim()
      .min(1, "El primer apellido es obligatorio.")
      .max(80),
    segundoApellido: z
      .string()
      .trim()
      .min(1, "El segundo apellido es obligatorio.")
      .max(80),
    nacionalidad: NacionalidadFibeSchema,
    genero: GeneroFibeSchema,
    edad: z.coerce
      .number()
      .int("La edad debe ser un entero.")
      .min(0, "La edad mínima es 0.")
      .max(120, "La edad máxima es 120."),
    estudia: z.boolean(),
    trabaja: z.boolean(),
    perdidaTrabajo: z.boolean(),
    rubro: z.string().trim().min(1, "El rubro es obligatorio.").max(100),
    discapacidad: z.boolean(),
    dependencia: z.boolean(),
    parentesco: z
      .string()
      .trim()
      .min(1, "El parentesco es obligatorio.")
      .max(80),
    clasificacionSenapred: ClasificacionAfectacionPersonaSenapredSchema.optional(),
  })
  .superRefine((item, ctx) => {
    if (item.nacionalidad === "CH") {
      if (!validarRutChileno(item.documentoIdentidad)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["documentoIdentidad"],
          message: "El RUT ingresado para nacionalidad chilena (CH) no es válido.",
        });
      }
    } else if (item.documentoIdentidad.trim().length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["documentoIdentidad"],
        message: "El documento de identidad debe tener al menos 3 caracteres.",
      });
    }
  })
  .transform((item) => ({
    ...item,
    documentoIdentidad:
      item.nacionalidad === "CH"
        ? normalizarRutChileno(item.documentoIdentidad)
        : item.documentoIdentidad.trim(),
  }));

export type IntegranteFibe = z.infer<typeof IntegranteFibeSchema>;

export const ComposicionHogarFibeSchema = z
  .object({
    integrantes: z
      .array(IntegranteFibeSchema)
      .min(1, "Debe registrar al menos 1 integrante en la composición del hogar.")
      .max(500, "No puede registrar más de 500 integrantes."),
    numeroEmbarazadas: z.coerce
      .number()
      .int("Debe ser un número entero.")
      .min(0, "No puede ser negativo."),
    numeroEnfermosCronicos: z.coerce
      .number()
      .int("Debe ser un número entero.")
      .min(0, "No puede ser negativo."),
    observaciones: z
      .string()
      .trim()
      .max(2000, "Las observaciones no pueden superar 2000 caracteres.")
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .optional(),
  })
  .superRefine((comp, ctx) => {
    if (comp.numeroEmbarazadas > comp.integrantes.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["numeroEmbarazadas"],
        message:
          "El número de embarazadas no puede superar el total de integrantes del hogar.",
      });
    }
    if (comp.numeroEnfermosCronicos > comp.integrantes.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["numeroEnfermosCronicos"],
        message:
          "El número de enfermos crónicos no puede superar el total de integrantes del hogar.",
      });
    }
  });

export const CuidadoEspecialFibeSchema = z
  .object({
    noSeRequiere: z.boolean(),
    atencionSaludGeneral: z.coerce.number().int().min(0).max(500),
    apoyoSaludMental: z.coerce.number().int().min(0).max(500),
    ayudaTecnicaDiscapacidad: z.coerce.number().int().min(0).max(500),
    otroCantidad: z.coerce.number().int().min(0).max(500),
    otroDetalle: z
      .string()
      .trim()
      .max(150)
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .optional(),
  })
  .superRefine((c, ctx) => {
    const suma =
      c.atencionSaludGeneral +
      c.apoyoSaludMental +
      c.ayudaTecnicaDiscapacidad +
      c.otroCantidad;
    if (c.noSeRequiere && suma > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["noSeRequiere"],
        message:
          "Si marca 'No se requiere cuidado', todas las cantidades deben ser 0.",
      });
    }
    if (!c.noSeRequiere && suma === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["noSeRequiere"],
        message:
          "Marque 'No se requiere cuidado' o indique al menos una cantidad mayor a 0.",
      });
    }
    if (c.otroCantidad > 0 && !c.otroDetalle) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["otroDetalle"],
        message: "Especifique el detalle para 'Otro' cuidado especial.",
      });
    }
  });

export const DependenciasFibeSchema = z
  .object({
    noPresenta: z.boolean(),
    electroDependencia: z.coerce.number().int().min(0).max(500),
    oxigenoDependencia: z.coerce.number().int().min(0).max(500),
    insulinaDependencia: z.coerce.number().int().min(0).max(500),
    otroCantidad: z.coerce.number().int().min(0).max(500),
    otroDetalle: z
      .string()
      .trim()
      .max(150)
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .optional(),
  })
  .superRefine((d, ctx) => {
    const suma =
      d.electroDependencia +
      d.oxigenoDependencia +
      d.insulinaDependencia +
      d.otroCantidad;
    if (d.noPresenta && suma > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["noPresenta"],
        message:
          "Si marca 'No se presenta dependencia', todas las cantidades deben ser 0.",
      });
    }
    if (!d.noPresenta && suma === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["noPresenta"],
        message:
          "Marque 'No se presenta dependencia' o indique al menos una cantidad mayor a 0.",
      });
    }
    if (d.otroCantidad > 0 && !d.otroDetalle) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["otroDetalle"],
        message: "Especifique el detalle para 'Otra' dependencia.",
      });
    }
  });

export const NecesidadBasicaPrioritariaFibeSchema = z
  .object({
    prioridad: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    categoria: NecesidadBasicaCategoriaFibeSchema,
    tipoPanales: TipoPanalesFibeSchema.nullable().optional(),
  })
  .superRefine((n, ctx) => {
    if (n.categoria === "PANALES" && !n.tipoPanales) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tipoPanales"],
        message: "Debe indicar si los pañales son para Adulto o Niño.",
      });
    }
  });

export const NecesidadesEspecialesFibeSchema = z.object({
  cuidadoEspecial: CuidadoEspecialFibeSchema,
  dependencias: DependenciasFibeSchema,
  necesidadesBasicasPrioritarias: z
    .array(NecesidadBasicaPrioritariaFibeSchema)
    .max(3, "Puede priorizar un máximo de 3 necesidades básicas.")
    .superRefine((lista, ctx) => {
      const prioridades = new Set<number>();
      const categorias = new Set<string>();
      for (const item of lista) {
        if (prioridades.has(item.prioridad)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["necesidadesBasicasPrioritarias"],
            message: "No puede repetir el mismo número de prioridad (1, 2 o 3).",
          });
          break;
        }
        prioridades.add(item.prioridad);
        if (categorias.has(item.categoria)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["necesidadesBasicasPrioritarias"],
            message: "No puede seleccionar la misma necesidad básica dos veces.",
          });
          break;
        }
        categorias.add(item.categoria);
      }
    }),
});

export const InformacionViviendaFibeSchema = z
  .object({
    tipoVivienda: TipoViviendaFibeSchema,
    tipoViviendaOtro: z
      .string()
      .trim()
      .max(120)
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .optional(),
    tieneSeguroHogar: z.boolean(),
    masDeUnaViviendaEnSitio: z.boolean(),
    ocupacionSitio: OcupacionSitioFibeSchema,
    ocupacionSitioOtro: z
      .string()
      .trim()
      .max(120)
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .optional(),
    perdidaServicios: z.object({
      aguaPotable: z.boolean(),
      electricidad: z.boolean(),
      alcantarillado: z.boolean(),
      gas: z.boolean(),
    }),
    dondeDuermeActualmente: DondeDuermeFibeSchema,
  })
  .superRefine((v, ctx) => {
    if (v.tipoVivienda === "OTRO" && !v.tipoViviendaOtro) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tipoViviendaOtro"],
        message: "Debe especificar el tipo de vivienda.",
      });
    }
    if (v.ocupacionSitio === "OTRO" && !v.ocupacionSitioOtro) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ocupacionSitioOtro"],
        message: "Debe especificar el tipo de ocupación del sitio.",
      });
    }
  });

export const ApreciacionDanoFibeSchema = z.object({
  afectacionEnseres: AfectacionEnseresFibeSchema,
  afectacionVivienda: AfectacionViviendaFibeSchema,
  danoSignificativoVivienda: z.boolean(),
  viviendaPuedeSerHabitada: z.boolean(),
});

export const RedesParticipacionFibeSchema = z
  .object({
    puedeRecibirAyudaCortoPlazo: z.boolean(),
    tiposAyuda: z.array(TipoAyudaRedesFibeSchema),
    participacionOrganizaciones: z.object({
      noHaParticipado: z.boolean(),
      juntaVecinosOTerritorial: z.boolean(),
      clubDeportivoORecreativo: z.boolean(),
      organizacionReligiosaOIglesia: z.boolean(),
      agrupacionJuvenilAdultoMayorOMujeres: z.boolean(),
      otro: z.boolean(),
      otroDetalle: z
        .string()
        .trim()
        .max(150)
        .transform((v) => (v === "" ? null : v))
        .nullable()
        .optional(),
    }),
  })
  .superRefine((r, ctx) => {
    if (!r.puedeRecibirAyudaCortoPlazo && r.tiposAyuda.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tiposAyuda"],
        message:
          "Si indicó que no puede recibir ayuda a corto plazo, no marque tipos de ayuda.",
      });
    }
    const org = r.participacionOrganizaciones;
    const algunaOrg =
      org.juntaVecinosOTerritorial ||
      org.clubDeportivoORecreativo ||
      org.organizacionReligiosaOIglesia ||
      org.agrupacionJuvenilAdultoMayorOMujeres ||
      org.otro;
    if (org.noHaParticipado && algunaOrg) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["participacionOrganizaciones", "noHaParticipado"],
        message:
          "Si marca 'No ha participado', no puede seleccionar otras organizaciones.",
      });
    }
    if (!org.noHaParticipado && !algunaOrg) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["participacionOrganizaciones", "noHaParticipado"],
        message:
          "Marque 'No ha participado' o seleccione al menos una organización.",
      });
    }
    if (org.otro && !org.otroDetalle) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["participacionOrganizaciones", "otroDetalle"],
        message: "Especifique la otra organización en la que participó.",
      });
    }
  });

export const FirmasFibeSchema = z.object({
  encuestadoRut: z
    .string()
    .trim()
    .min(1, "El RUT del encuestado/a es obligatorio.")
    .refine(validarRutChileno, "El RUT del encuestado/a no es válido.")
    .transform(normalizarRutChileno),
  encuestadoNombreCompleto: z
    .string()
    .trim()
    .min(2, "El nombre completo del encuestado/a es obligatorio.")
    .max(150),
  encuestadoCorreo: z
    .string()
    .trim()
    .max(150)
    .transform((v) => (v === "" ? null : v))
    .refine(
      (v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
      "El correo electrónico del encuestado/a no es válido."
    )
    .nullable()
    .optional(),
  encuestadoDeclaraJuramento: z.boolean().refine((v) => v === true, {
    message: "Debe confirmar la declaración jurada y firma del encuestado/a.",
  }),
  encuestadorRut: z
    .string()
    .trim()
    .min(1, "El RUT del encuestador/a es obligatorio.")
    .refine(validarRutChileno, "El RUT del encuestador/a no es válido.")
    .transform(normalizarRutChileno),
  encuestadorNombreCompleto: z
    .string()
    .trim()
    .min(2, "El nombre completo del encuestador/a es obligatorio.")
    .max(150),
  encuestadorFirmaConfirmada: z.boolean().refine((v) => v === true, {
    message: "Debe confirmar la firma del encuestador/a.",
  }),
});

const DatosFichaFibeBaseSchema = z
  .object({
    encabezado: EncabezadoFibeSchema,
    direccionHogar: DireccionHogarFibeSchema,
    composicionHogar: ComposicionHogarFibeSchema,
    necesidadesEspeciales: NecesidadesEspecialesFibeSchema,
    informacionVivienda: InformacionViviendaFibeSchema,
    apreciacionDano: ApreciacionDanoFibeSchema,
    redesParticipacion: RedesParticipacionFibeSchema,
    firmas: FirmasFibeSchema,
  })
  .openapi("DatosFichaFibe");

export const DatosFichaFibeSchema = DatosFichaFibeBaseSchema.superRefine(
  (datos, ctx) => {
    const totalIntegrantes = datos.composicionHogar.integrantes.length;
    const ce = datos.necesidadesEspeciales.cuidadoEspecial;
    const dep = datos.necesidadesEspeciales.dependencias;

    const camposCuidado: Array<[keyof typeof ce, string]> = [
      ["atencionSaludGeneral", "Atención de salud general"],
      ["apoyoSaludMental", "Apoyo en salud mental"],
      ["ayudaTecnicaDiscapacidad", "Ayuda técnica por discapacidad"],
      ["otroCantidad", "Otro cuidado especial"],
    ];
    for (const [campo, etiqueta] of camposCuidado) {
      const val = Number(ce[campo] ?? 0);
      if (val > totalIntegrantes) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["necesidadesEspeciales", "cuidadoEspecial", campo],
          message: `${etiqueta} (${val}) no puede superar el total de integrantes (${totalIntegrantes}).`,
        });
      }
    }

    const camposDep: Array<[keyof typeof dep, string]> = [
      ["electroDependencia", "Electro dependencia"],
      ["oxigenoDependencia", "Oxígeno dependencia"],
      ["insulinaDependencia", "Insulina dependencia"],
      ["otroCantidad", "Otra dependencia"],
    ];
    for (const [campo, etiqueta] of camposDep) {
      const val = Number(dep[campo] ?? 0);
      if (val > totalIntegrantes) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["necesidadesEspeciales", "dependencias", campo],
          message: `${etiqueta} (${val}) no puede superar el total de integrantes (${totalIntegrantes}).`,
        });
      }
    }
  }
).transform((datos) => ({
  ...datos,
  necesidadesEspeciales: {
    ...datos.necesidadesEspeciales,
    cuidadoEspecial: {
      ...datos.necesidadesEspeciales.cuidadoEspecial,
      otroDetalle:
        datos.necesidadesEspeciales.cuidadoEspecial.otroCantidad > 0
          ? (datos.necesidadesEspeciales.cuidadoEspecial.otroDetalle ?? null)
          : null,
    },
    dependencias: {
      ...datos.necesidadesEspeciales.dependencias,
      otroDetalle:
        datos.necesidadesEspeciales.dependencias.otroCantidad > 0
          ? (datos.necesidadesEspeciales.dependencias.otroDetalle ?? null)
          : null,
    },
  },
  informacionVivienda: {
    ...datos.informacionVivienda,
    tipoViviendaOtro:
      datos.informacionVivienda.tipoVivienda === "OTRO"
        ? (datos.informacionVivienda.tipoViviendaOtro ?? null)
        : null,
    ocupacionSitioOtro:
      datos.informacionVivienda.ocupacionSitio === "OTRO"
        ? (datos.informacionVivienda.ocupacionSitioOtro ?? null)
        : null,
  },
  redesParticipacion: {
    ...datos.redesParticipacion,
    tiposAyuda: datos.redesParticipacion.puedeRecibirAyudaCortoPlazo
      ? datos.redesParticipacion.tiposAyuda
      : [],
    participacionOrganizaciones: {
      ...datos.redesParticipacion.participacionOrganizaciones,
      otroDetalle: datos.redesParticipacion.participacionOrganizaciones.otro
        ? (datos.redesParticipacion.participacionOrganizaciones.otroDetalle ?? null)
        : null,
    },
  },
}));

export type DatosFichaFibe = z.infer<typeof DatosFichaFibeSchema>;

/**
 * Mapea la escala oficial de afectación de vivienda de FIBE (Sección 5)
 * al catálogo `NivelDanoViviendaFibe` usado en SGRAI y SENAPRED ALFA 37G.
 */
export function mapearAfectacionViviendaFibeANivelDano(
  afectacion: AfectacionViviendaFibe
): NivelDanoViviendaFibe {
  switch (afectacion) {
    case "NO_AFECTADA":
      return "NO_AFECTADA";
    case "POCO_AFECTADA":
      return "LEVE";
    case "MEDIANAMENTE_AFECTADA":
      return "MODERADO";
    case "MUY_AFECTADA":
      return "MAYOR_NO_HABITABLE";
    case "DESTRUIDA":
      return "DESTRUCCION_TOTAL";
  }
}

/**
 * Convierte integrantes de FIBE (Sección 2) al formato resumido SENAPRED (`sexo: H | M`, `edad`).
 * Los registros con género `OTRO` se omiten del desglose binario H/M para mantener compatibilidad estricta.
 */
export function mapearIntegrantesFibeAIntegrantesSenapred(
  integrantes: IntegranteFibe[]
): IntegranteFamilia[] {
  const resultado: IntegranteFamilia[] = [];
  for (const item of integrantes) {
    if (item.genero !== "F" && item.genero !== "M") continue;
    resultado.push({
      ...(item.id ? { id: item.id } : {}),
      sexo: item.genero === "M" ? "H" : "M",
      edad: Math.trunc(item.edad),
      ...(item.clasificacionSenapred
        ? { clasificacionSenapred: item.clasificacionSenapred }
        : {}),
    });
  }
  return resultado;
}

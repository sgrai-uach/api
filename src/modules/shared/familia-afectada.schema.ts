import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  validarRutChileno,
  normalizarRutSiValido,
  validarTelefonoChileno,
  normalizarTelefonoSiValido,
} from "@/lib/shared/chilean-formats";

extendZodWithOpenApi(z);

export const NivelCompromisoViviendaSchema = z.enum([
  "SIN_DANO",
  "LEVE",
  "MODERADO",
  "GRAVE_INHABITABLE",
]);

export type NivelCompromisoVivienda = z.infer<typeof NivelCompromisoViviendaSchema>;

export const SEXO_PERSONA_VALUES = ["H", "M"] as const;

export const SexoPersonaSchema = z.enum(SEXO_PERSONA_VALUES).openapi("SexoPersona", {
  description: "Sexo de la persona según desagregación SENAPRED (H: Hombre, M: Mujer)",
});

export type SexoPersona = z.infer<typeof SexoPersonaSchema>;

export const CLASIFICACIONES_AFECTACION_PERSONA_SENAPRED = [
  "AFECTADAS",
  "AISLADAS",
  "ALBERGADAS",
  "DAMNIFICADAS",
  "DAMNIFICADAS_LABORALES",
  "DESAPARECIDAS",
  "EVACUADAS",
  "EXTRAVIADAS",
  "FALLECIDAS",
  "LESIONADAS",
] as const;

export const ClasificacionAfectacionPersonaSenapredSchema = z
  .enum(CLASIFICACIONES_AFECTACION_PERSONA_SENAPRED)
  .openapi("ClasificacionAfectacionPersonaSenapred", {
    description: "Clasificación excluyente de afectación a personas según Informe ALFA SENAPRED",
  });

export type ClasificacionAfectacionPersonaSenapred = z.infer<
  typeof ClasificacionAfectacionPersonaSenapredSchema
>;

const edadIntegranteSchema = z
  .preprocess(
    (val) => {
      if (typeof val === "number") return val;
      if (typeof val === "string") {
        const trimmed = val.trim();
        if (trimmed === "") return val;
        if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
        return val;
      }
      return val;
    },
    z
      .number({ message: "La edad debe ser un número entero entre 0 y 120." })
      .int("La edad debe ser un número entero.")
      .min(0, "La edad no puede ser negativa.")
      .max(120, "La edad no puede superar 120 años.")
  )
  .openapi({
    type: "integer",
    minimum: 0,
    maximum: 120,
    description:
      "Edad de la persona en años cumplidos (0 a 120; menores de 18 cuentan como NNA*).",
    example: 32,
  });

export const IntegranteFamiliaSchema = z
  .object({
    id: z.string().trim().max(100).optional(),
    sexo: SexoPersonaSchema,
    edad: edadIntegranteSchema,
    clasificacionSenapred: ClasificacionAfectacionPersonaSenapredSchema.optional(),
  })
  .openapi("IntegranteFamilia");

export type IntegranteFamilia = z.infer<typeof IntegranteFamiliaSchema>;

export interface ResumenIntegrantesFamilia {
  total: number;
  ninos: number;
  adultosMayores: number;
  adultasH: number;
  adultasM: number;
  nnaH: number;
  nnaM: number;
}

export function normalizarIntegrantesFamilia(raw: unknown): IntegranteFamilia[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const normalizados: IntegranteFamilia[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const sexoRaw = String(obj.sexo ?? "").trim().toUpperCase();
    const sexo: SexoPersona | null =
      sexoRaw === "H" || sexoRaw === "M" ? (sexoRaw as SexoPersona) : null;
    const edadRaw = obj.edad;
    const edadNum =
      typeof edadRaw === "number"
        ? edadRaw
        : typeof edadRaw === "string" && edadRaw.trim() !== ""
          ? Number(edadRaw.trim())
          : Number.NaN;
    if (!sexo || !Number.isFinite(edadNum) || edadNum < 0 || edadNum > 120) {
      continue;
    }

    const edad = Math.trunc(edadNum);
    const id = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim() : undefined;
    const clasifRaw = String(
      obj.clasificacionSenapred ?? obj.clasificacion_senapred ?? ""
    )
      .trim()
      .toUpperCase();
    const clasificacionSenapred = (
      CLASIFICACIONES_AFECTACION_PERSONA_SENAPRED as readonly string[]
    ).includes(clasifRaw)
      ? (clasifRaw as ClasificacionAfectacionPersonaSenapred)
      : undefined;

    normalizados.push({
      ...(id ? { id } : {}),
      sexo,
      edad,
      ...(clasificacionSenapred ? { clasificacionSenapred } : {}),
    });
  }

  return normalizados;
}

export function resumirIntegrantesFamilia(
  integrantes: IntegranteFamilia[]
): ResumenIntegrantesFamilia {
  const res: ResumenIntegrantesFamilia = {
    total: integrantes.length,
    ninos: 0,
    adultosMayores: 0,
    adultasH: 0,
    adultasM: 0,
    nnaH: 0,
    nnaM: 0,
  };

  for (const intg of integrantes) {
    const esNna = intg.edad < 18;
    if (esNna) {
      res.ninos += 1;
      if (intg.sexo === "H") res.nnaH += 1;
      else res.nnaM += 1;
    } else {
      if (intg.edad >= 65) {
        res.adultosMayores += 1;
      }
      if (intg.sexo === "H") res.adultasH += 1;
      else res.adultasM += 1;
    }
  }

  return res;
}

export { validarRutChileno };

/**
 * Esquema de entrada de una familia afectada preliminar (compartido entre H38, H39 y H28/H31).
 * Estos antecedentes son estrictamente preliminares y NO corresponden a la FIBE formal.
 */
export const FamiliaAfectadaInputSchema = z
  .object({
    id: z.string().trim().max(100).optional(),
    referencia: z
      .string()
      .trim()
      .max(120, "La referencia del hogar no puede superar 120 caracteres.")
      .optional(),
    nucleoFamiliarTotal: z
      .number()
      .int("El total de integrantes debe ser un número entero.")
      .min(0, "El total de integrantes no puede ser negativo.")
      .max(5000, "El total de integrantes excede el máximo permitido.")
      .optional(),
    nucleo_familiar_total: z.number().int().min(0).max(5000).optional(),
    cantidadNinos: z
      .number()
      .int("La cantidad de niños debe ser un número entero.")
      .min(0, "La cantidad de niños no puede ser negativa.")
      .max(1000)
      .optional(),
    cantidad_ninos: z.number().int().min(0).max(1000).optional(),
    cantidadAdultosMayores: z
      .number()
      .int("La cantidad de adultos mayores debe ser un número entero.")
      .min(0, "La cantidad de adultos mayores no puede ser negativa.")
      .max(1000)
      .optional(),
    cantidad_adultos_mayores: z.number().int().min(0).max(1000).optional(),
    personasDiscapacitadas: z
      .number()
      .int("La cantidad de personas con discapacidad debe ser un número entero.")
      .min(0, "La cantidad de personas con discapacidad no puede ser negativa.")
      .max(1000)
      .optional(),
    personas_discapacitadas: z.number().int().min(0).max(1000).optional(),
    personasElectrodependientes: z
      .number()
      .int("La cantidad de electrodependientes debe ser un número entero.")
      .min(0, "La cantidad de personas electrodependientes no puede ser negativa.")
      .max(500)
      .optional(),
    personas_electrodependientes: z.number().int().min(0).max(500).optional(),
    mascotasAfectadas: z
      .number()
      .int("La cantidad de mascotas debe ser un número entero.")
      .min(0, "La cantidad de mascotas afectadas no puede ser negativa.")
      .max(1000)
      .optional(),
    mascotas_afectadas: z.number().int().min(0).max(1000).optional(),
    nivelCompromisoVivienda: NivelCompromisoViviendaSchema.nullable().optional(),
    nivel_compromiso_vivienda: NivelCompromisoViviendaSchema.nullable().optional(),
    contactoNombre: z
      .string()
      .trim()
      .max(150, "El nombre de contacto preliminar no puede superar 150 caracteres.")
      .nullable()
      .optional(),
    contacto_nombre: z.string().trim().max(150).nullable().optional(),
    contactoTelefono: z
      .string()
      .trim()
      .max(50, "El teléfono de contacto preliminar no puede superar 50 caracteres.")
      .nullable()
      .optional(),
    contacto_telefono: z.string().trim().max(50).nullable().optional(),
    contactoRut: z
      .string()
      .trim()
      .max(20, "El RUT de contacto preliminar no puede superar 20 caracteres.")
      .nullable()
      .optional(),
    contacto_rut: z.string().trim().max(20).nullable().optional(),
    integrantes: z.array(IntegranteFamiliaSchema).max(500).optional(),
  })
  .openapi("FamiliaAfectadaInput");

export type FamiliaAfectadaInput = z.infer<typeof FamiliaAfectadaInputSchema>;

export const FamiliaAfectadaCanonicaSchema = z.object({
  id: z.string().optional(),
  referencia: z.string().optional(),
  nucleoFamiliarTotal: z.number().int().min(0),
  cantidadNinos: z.number().int().min(0),
  cantidadAdultosMayores: z.number().int().min(0),
  personasDiscapacitadas: z.number().int().min(0),
  personasElectrodependientes: z.number().int().min(0),
  mascotasAfectadas: z.number().int().min(0),
  nivelCompromisoVivienda: NivelCompromisoViviendaSchema.nullable().optional(),
  contactoNombre: z.string().nullable().optional(),
  contactoTelefono: z.string().nullable().optional(),
  contactoRut: z.string().nullable().optional(),
  integrantes: z.array(IntegranteFamiliaSchema).optional(),
});

export type FamiliaAfectadaCanonica = z.infer<typeof FamiliaAfectadaCanonicaSchema>;

function leerEntero(val: unknown, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) {
    return Math.max(0, Math.trunc(val));
  }
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.trunc(parsed));
    }
  }
  return fallback;
}

function leerTextoOpcional(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const limpio = val.trim();
  return limpio.length > 0 ? limpio : null;
}

export interface OpcionesCoherenciaFamilia {
  minimoIntegrantes?: number;
  validarRutSiExiste?: boolean;
}

/**
 * Valida la coherencia demográfica estricta de una familia preliminar:
 * - nucleoFamiliarTotal >= minimoIntegrantes
 * - cantidadNinos + cantidadAdultosMayores <= nucleoFamiliarTotal
 * - personasDiscapacitadas <= nucleoFamiliarTotal
 * - personasElectrodependientes <= nucleoFamiliarTotal
 * - mascotasAfectadas >= 0 (sin tope por integrantes)
 * - Si se ingresa contactoRut no vacío, valida dígito verificador Módulo 11.
 */
export function validarCoherenciaFamilia(
  familia: Record<string, unknown>,
  ctx: z.RefinementCtx,
  pathPrefix: Array<string | number>,
  opciones: OpcionesCoherenciaFamilia = {}
): void {
  const minimoIntegrantes = opciones.minimoIntegrantes ?? 0;
  const validarRutSiExiste = opciones.validarRutSiExiste ?? true;

  const integrantesRaw = normalizarIntegrantesFamilia(familia.integrantes);
  const tieneIntegrantes = integrantesRaw.length > 0;
  const resumenInt = tieneIntegrantes
    ? resumirIntegrantesFamilia(integrantesRaw)
    : null;

  const total = resumenInt
    ? resumenInt.total
    : leerEntero(
        familia.nucleoFamiliarTotal ?? familia.nucleo_familiar_total,
        0
      );
  const ninos = resumenInt
    ? resumenInt.ninos
    : leerEntero(familia.cantidadNinos ?? familia.cantidad_ninos, 0);
  const adultosMayores = resumenInt
    ? resumenInt.adultosMayores
    : leerEntero(
        familia.cantidadAdultosMayores ?? familia.cantidad_adultos_mayores,
        0
      );
  const discapacitadas = leerEntero(
    familia.personasDiscapacitadas ?? familia.personas_discapacitadas,
    0
  );
  const electrodependientes = leerEntero(
    familia.personasElectrodependientes ?? familia.personas_electrodependientes,
    0
  );

  if (total < minimoIntegrantes) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [...pathPrefix, "nucleoFamiliarTotal"],
      message: `Cada familia debe registrar al menos ${minimoIntegrantes} integrante(s).`,
    });
  }

  if (ninos + adultosMayores > total) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [...pathPrefix, "cantidadNinos"],
      message: `La suma de niños (${ninos}) y adultos mayores (${adultosMayores}) no puede superar el total de integrantes del hogar (${total}).`,
    });
  }

  if (discapacitadas > total) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [...pathPrefix, "personasDiscapacitadas"],
      message: `La cantidad de personas con discapacidad (${discapacitadas}) no puede superar el total de integrantes del hogar (${total}).`,
    });
  }

  if (electrodependientes > total) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [...pathPrefix, "personasElectrodependientes"],
      message: `La cantidad de personas electrodependientes (${electrodependientes}) no puede superar el total de integrantes del hogar (${total}).`,
    });
  }

  if (validarRutSiExiste) {
    const rut = leerTextoOpcional(familia.contactoRut ?? familia.contacto_rut);
    if (rut && !validarRutChileno(rut)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [...pathPrefix, "contactoRut"],
        message: "El RUT preliminar ingresado no es válido.",
      });
    }
  }

  const telefono = leerTextoOpcional(
    familia.contactoTelefono ?? familia.contacto_telefono
  );
  if (telefono && !validarTelefonoChileno(telefono)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [...pathPrefix, "contactoTelefono"],
      message:
        "El teléfono preliminar debe ser un número chileno válido (ej. +56912345678 o +56632288600).",
    });
  }
}

/**
 * Valida obligatoriedad condicional de familias y contacto preliminar cuando la patrulla
 * constata que el caso requerirá evaluación social / levantamiento posterior de FIBE (H39).
 * Estos datos son estrictamente preliminares y no constituyen una FIBE.
 */
export function validarContactosFamiliasFibe(
  familias: Array<Record<string, unknown>> | undefined | null,
  ctx: z.RefinementCtx,
  pathBase: Array<string | number> = ["familias"]
): void {
  if (!Array.isArray(familias) || familias.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: pathBase,
      message:
        "Cuando se indica requerimiento de asistencia social / FIBE, debe declarar al menos una familia afectada con sus datos de contacto preliminares.",
    });
    return;
  }

  familias.forEach((fam, idx) => {
    validarCoherenciaFamilia(fam, ctx, [...pathBase, idx], {
      minimoIntegrantes: 1,
      validarRutSiExiste: true,
    });

    const nombre = leerTextoOpcional(fam.contactoNombre ?? fam.contacto_nombre);
    if (!nombre || nombre.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [...pathBase, idx, "contactoNombre"],
        message: `Familia #${idx + 1}: el nombre de contacto preliminar es obligatorio (mínimo 2 caracteres) cuando requiere asistencia social.`,
      });
    }

    const telefono = leerTextoOpcional(
      fam.contactoTelefono ?? fam.contacto_telefono
    );
    if (!telefono || !validarTelefonoChileno(telefono)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [...pathBase, idx, "contactoTelefono"],
        message: `Familia #${idx + 1}: el teléfono de contacto preliminar es obligatorio y debe ser un número chileno válido (ej. +56912345678).`,
      });
    }
  });
}

const COMPROMISOS_VALIDOS: NivelCompromisoVivienda[] = [
  "SIN_DANO",
  "LEVE",
  "MODERADO",
  "GRAVE_INHABITABLE",
];

const ORDEN_COMPROMISO: Record<NivelCompromisoVivienda, number> = {
  SIN_DANO: 0,
  LEVE: 1,
  MODERADO: 2,
  GRAVE_INHABITABLE: 3,
};

export interface ConsolidadoFamiliasCanonicas {
  familias: FamiliaAfectadaCanonica[];
  familiasAfectadas: number;
  nucleoFamiliarTotal: number;
  cantidadNinos: number;
  cantidadAdultosMayores: number;
  personasDiscapacitadas: number;
  personasElectrodependientes: number;
  mascotasAfectadas: number;
  nivelCompromisoVivienda: NivelCompromisoVivienda;
}

/**
 * Normaliza un listado de familias preliminares sin inflar `nucleoFamiliarTotal`
 * con la suma de subgrupos vulnerables no disjuntos.
 */
export function consolidarFamiliasCanonicas(
  familiasRaw: Array<Record<string, unknown>>
): ConsolidadoFamiliasCanonicas {
  let nucleoFamiliarTotal = 0;
  let cantidadNinos = 0;
  let cantidadAdultosMayores = 0;
  let personasDiscapacitadas = 0;
  let personasElectrodependientes = 0;
  let mascotasAfectadas = 0;
  let nivelCompromisoVivienda: NivelCompromisoVivienda = "SIN_DANO";

  const familias: FamiliaAfectadaCanonica[] = familiasRaw.map((f, idx) => {
    const integrantes = normalizarIntegrantesFamilia(f.integrantes);
    const resumenInt =
      integrantes.length > 0 ? resumirIntegrantesFamilia(integrantes) : null;

    const fTotal = resumenInt
      ? resumenInt.total
      : leerEntero(f.nucleoFamiliarTotal ?? f.nucleo_familiar_total, 0);
    const fNinos = resumenInt
      ? resumenInt.ninos
      : leerEntero(f.cantidadNinos ?? f.cantidad_ninos, 0);
    const fAdultos = resumenInt
      ? resumenInt.adultosMayores
      : leerEntero(
          f.cantidadAdultosMayores ?? f.cantidad_adultos_mayores,
          0
        );
    const fDiscap = leerEntero(
      f.personasDiscapacitadas ?? f.personas_discapacitadas,
      0
    );
    const fElectro = leerEntero(
      f.personasElectrodependientes ?? f.personas_electrodependientes,
      0
    );
    const fMascotas = leerEntero(
      f.mascotasAfectadas ?? f.mascotas_afectadas,
      0
    );

    const compRaw = String(
      f.nivelCompromisoVivienda ?? f.nivel_compromiso_vivienda ?? "SIN_DANO"
    ).toUpperCase();
    const fComp: NivelCompromisoVivienda = COMPROMISOS_VALIDOS.includes(
      compRaw as NivelCompromisoVivienda
    )
      ? (compRaw as NivelCompromisoVivienda)
      : "SIN_DANO";

    const id = leerTextoOpcional(f.id) ?? `fam-${idx + 1}`;
    const referencia = leerTextoOpcional(f.referencia) ?? undefined;
    const contactoNombre = leerTextoOpcional(
      f.contactoNombre ?? f.contacto_nombre
    );
    const contactoTelefonoRaw = leerTextoOpcional(
      f.contactoTelefono ?? f.contacto_telefono
    );
    const contactoTelefono = contactoTelefonoRaw
      ? normalizarTelefonoSiValido(contactoTelefonoRaw)
      : null;
    const contactoRutRaw = leerTextoOpcional(f.contactoRut ?? f.contacto_rut);
    const contactoRut = contactoRutRaw ? normalizarRutSiValido(contactoRutRaw) : null;

    nucleoFamiliarTotal += fTotal;
    cantidadNinos += fNinos;
    cantidadAdultosMayores += fAdultos;
    personasDiscapacitadas += fDiscap;
    personasElectrodependientes += fElectro;
    mascotasAfectadas += fMascotas;
    if (ORDEN_COMPROMISO[fComp] > ORDEN_COMPROMISO[nivelCompromisoVivienda]) {
      nivelCompromisoVivienda = fComp;
    }

    return {
      id,
      ...(referencia ? { referencia } : {}),
      nucleoFamiliarTotal: fTotal,
      cantidadNinos: fNinos,
      cantidadAdultosMayores: fAdultos,
      personasDiscapacitadas: fDiscap,
      personasElectrodependientes: fElectro,
      mascotasAfectadas: fMascotas,
      nivelCompromisoVivienda: fComp,
      contactoNombre,
      contactoTelefono,
      contactoRut,
      ...(integrantes.length > 0 ? { integrantes } : {}),
    };
  });

  return {
    familias,
    familiasAfectadas: familias.length,
    nucleoFamiliarTotal,
    cantidadNinos,
    cantidadAdultosMayores,
    personasDiscapacitadas,
    personasElectrodependientes,
    mascotasAfectadas,
    nivelCompromisoVivienda,
  };
}

/**
 * Obtiene los datos de contacto preliminar de la primera familia que registre
 * al menos nombre, teléfono o RUT, para compatibilidad con columnas raíz en listados.
 */
export function extraerContactoPrincipalDesdeFamilias(
  familias?: Array<Partial<FamiliaAfectadaCanonica>> | null
): {
  contactoNombre: string | null;
  contactoTelefono: string | null;
  contactoRut: string | null;
} {
  if (!Array.isArray(familias) || familias.length === 0) {
    return { contactoNombre: null, contactoTelefono: null, contactoRut: null };
  }

  for (const fam of familias) {
    const nombre = leerTextoOpcional(fam.contactoNombre);
    const telefono = leerTextoOpcional(fam.contactoTelefono);
    const rut = leerTextoOpcional(fam.contactoRut);
    if (nombre || telefono || rut) {
      return {
        contactoNombre: nombre,
        contactoTelefono: telefono,
        contactoRut: rut,
      };
    }
  }

  return { contactoNombre: null, contactoTelefono: null, contactoRut: null };
}

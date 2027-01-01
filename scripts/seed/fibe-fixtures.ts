import {
  DatosFichaFibeSchema,
  type AfectacionEnseresFibe,
  type AfectacionViviendaFibe,
  type DatosFichaFibe,
  type IntegranteFibe,
} from "../../src/modules/eventos-atp/fibe.schema";
import { normalizarRutSeed } from "./core";

export interface ParametrosDatosFibeSeed {
  nombreEmergencia: string;
  fechaEvento?: string;
  fechaEncuestaje?: string;
  fechaDigitacion?: string;
  calle: string;
  numero: string;
  poblacionSectorVilla?: string | null;
  telefono1?: string | null;
  zona?: "URBANA" | "RURAL";
  utmEste?: string;
  utmNorte?: string;
  encuestadoNombre: string;
  encuestadoRut: string;
  encuestadorNombre: string;
  encuestadorRut: string;
  afectacionVivienda: AfectacionViviendaFibe;
  afectacionEnseres?: AfectacionEnseresFibe;
  cantidadIntegrantes?: number;
  observaciones?: string | null;
}

function formatearFechaIsoSeed(diasOffset: number): string {
  const fecha = new Date(Date.now() + diasOffset * 24 * 60 * 60 * 1000);
  return fecha.toISOString().slice(0, 10);
}

function separarNombreCompletoSeed(nombreCompleto: string): {
  nombres: string;
  primerApellido: string;
  segundoApellido: string;
} {
  const partes = nombreCompleto.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) {
    return { nombres: "María", primerApellido: "González", segundoApellido: "—" };
  }
  if (partes.length === 1) {
    return { nombres: partes[0], primerApellido: "Sin Apellido", segundoApellido: "—" };
  }
  if (partes.length === 2) {
    return { nombres: partes[0], primerApellido: partes[1], segundoApellido: "—" };
  }
  if (partes.length === 3) {
    return { nombres: partes[0], primerApellido: partes[1], segundoApellido: partes[2] };
  }
  return {
    nombres: partes.slice(0, -2).join(" "),
    primerApellido: partes[partes.length - 2],
    segundoApellido: partes[partes.length - 1],
  };
}

/**
 * Construye un objeto `DatosFichaFibe` completo (Cabecera, Secciones 1–6 y Firmas)
 * validado contra `DatosFichaFibeSchema` para poblar `evento_asistencia_social.datos_fibe`.
 */
export function construirDatosFibeSeed(params: ParametrosDatosFibeSeed): DatosFichaFibe {
  const fechaEvento = params.fechaEvento ?? formatearFechaIsoSeed(-2);
  const fechaEncuestaje = params.fechaEncuestaje ?? formatearFechaIsoSeed(-1);
  const fechaDigitacion = params.fechaDigitacion ?? formatearFechaIsoSeed(0);

  const rutEncuestado = normalizarRutSeed(params.encuestadoRut);
  const rutEncuestador = normalizarRutSeed(params.encuestadorRut);
  const {
    nombres: nombresJefe,
    primerApellido: apellido1Jefe,
    segundoApellido: apellido2Jefe,
  } = separarNombreCompletoSeed(params.encuestadoNombre);

  const totalIntegrantes = Math.max(1, params.cantidadIntegrantes ?? 2);
  const integrantes: IntegranteFibe[] = [];

  for (let i = 0; i < totalIntegrantes; i++) {
    const numero = i + 1;
    const esJefe = i === 0;
    const esPareja = i === 1;
    const esMenor = i >= 2 && i % 2 === 0;
    const rutBase = esJefe
      ? rutEncuestado
      : normalizarRutSeed(`${22000100 + i}-0`);
    const parentesco = esJefe
      ? "Jefatura hogar"
      : esPareja
        ? "Cónyuge / Pareja"
        : i >= 4 && !esMenor
          ? "Familiar"
          : "Hijo/a";

    integrantes.push({
      numero,
      documentoIdentidad: rutBase,
      nombres: esJefe ? nombresJefe : esMenor ? `Sofía ${numero}` : `Carlos ${numero}`,
      primerApellido: apellido1Jefe,
      segundoApellido: apellido2Jefe,
      nacionalidad: "CH",
      genero: i % 2 === 0 ? "F" : "M",
      edad: esJefe ? 38 : esPareja ? 41 : esMenor ? 11 : i >= 4 ? 67 : 19,
      estudia: esMenor,
      trabaja: !esMenor && !(i >= 4),
      perdidaTrabajo: esJefe && params.afectacionVivienda !== "NO_AFECTADA",
      rubro: esMenor ? "1" : "7",
      discapacidad: false,
      dependencia: false,
      parentesco,
    });
  }

  const esGraveODestruida =
    params.afectacionVivienda === "MUY_AFECTADA" ||
    params.afectacionVivienda === "DESTRUIDA";

  const payload = {
    encabezado: {
      nombreEmergencia: params.nombreEmergencia,
      fechaEvento,
      fechaEncuestaje,
      fechaDigitacion,
    },
    direccionHogar: {
      region: "Región de Los Ríos",
      comuna: "Valdivia",
      ciudadLocalidad: "Valdivia",
      poblacionSectorVilla: params.poblacionSectorVilla ?? "Sector Urbano Valdivia",
      unidadVecinal: "UV-12",
      calle: params.calle,
      numero: params.numero,
      departamento: null,
      block: null,
      telefono1: params.telefono1 ?? "+56912345678",
      telefono2: null,
      utmHuso: "18H",
      utmEste: params.utmEste ?? "651240",
      utmNorte: params.utmNorte ?? "5590180",
      zona: params.zona ?? "URBANA",
    },
    composicionHogar: {
      integrantes,
      numeroEmbarazadas: 0,
      numeroEnfermosCronicos: totalIntegrantes >= 3 ? 1 : 0,
      observaciones: params.observaciones ?? null,
    },
    necesidadesEspeciales: {
      cuidadoEspecial: {
        noSeRequiere: true,
        atencionSaludGeneral: 0,
        apoyoSaludMental: 0,
        ayudaTecnicaDiscapacidad: 0,
        otroCantidad: 0,
        otroDetalle: null,
      },
      dependencias: {
        noPresenta: true,
        electroDependencia: 0,
        oxigenoDependencia: 0,
        insulinaDependencia: 0,
        otroCantidad: 0,
        otroDetalle: null,
      },
      necesidadesBasicasPrioritarias: [
        { prioridad: 1 as const, categoria: "ALIMENTOS" as const },
        { prioridad: 2 as const, categoria: "COLCHONES_FRAZADAS" as const },
        { prioridad: 3 as const, categoria: "ARTICULOS_ASEO" as const },
      ],
    },
    informacionVivienda: {
      tipoVivienda: "CASA" as const,
      tipoViviendaOtro: null,
      tieneSeguroHogar: false,
      masDeUnaViviendaEnSitio: false,
      ocupacionSitio: "PROPIO" as const,
      ocupacionSitioOtro: null,
      perdidaServicios: {
        aguaPotable: false,
        electricidad: params.afectacionVivienda !== "NO_AFECTADA",
        alcantarillado: false,
        gas: false,
      },
      dondeDuermeActualmente: esGraveODestruida
        ? ("OTRO_DOMICILIO" as const)
        : ("DOMICILIO" as const),
    },
    apreciacionDano: {
      afectacionEnseres:
        params.afectacionEnseres ??
        (params.afectacionVivienda === "NO_AFECTADA"
          ? "NO_AFECTADOS"
          : esGraveODestruida
            ? "MUY_AFECTADOS"
            : "MEDIANAMENTE_AFECTADOS"),
      afectacionVivienda: params.afectacionVivienda,
      danoSignificativoVivienda:
        params.afectacionVivienda !== "NO_AFECTADA" &&
        params.afectacionVivienda !== "POCO_AFECTADA",
      viviendaPuedeSerHabitada: !esGraveODestruida,
    },
    redesParticipacion: {
      puedeRecibirAyudaCortoPlazo: true,
      tiposAyuda: ["RECUPERACION_ENSERES" as const],
      participacionOrganizaciones: {
        noHaParticipado: false,
        juntaVecinosOTerritorial: true,
        clubDeportivoORecreativo: false,
        organizacionReligiosaOIglesia: false,
        agrupacionJuvenilAdultoMayorOMujeres: false,
        otro: false,
        otroDetalle: null,
      },
    },
    firmas: {
      encuestadoRut: rutEncuestado,
      encuestadoNombreCompleto: params.encuestadoNombre,
      encuestadoCorreo: null,
      encuestadoDeclaraJuramento: true,
      encuestadorRut: rutEncuestador,
      encuestadorNombreCompleto: params.encuestadorNombre,
      encuestadorFirmaConfirmada: true,
    },
  };

  return DatosFichaFibeSchema.parse(payload);
}

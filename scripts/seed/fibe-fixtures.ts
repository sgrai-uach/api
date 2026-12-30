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

/**
 * Construye un objeto `DatosFichaFibe` completo (Cabecera, Secciones 1–6 y Firmas)
 * validado contra `DatosFichaFibeSchema` para poblar `evento_asistencia_social.datos_fibe`.
 */
export function construirDatosFibeSeed(params: ParametrosDatosFibeSeed): DatosFichaFibe {
  const fechaEvento = params.fechaEvento ?? "2026-10-05";
  const fechaEncuestaje = params.fechaEncuestaje ?? "2026-10-06";
  const fechaDigitacion = params.fechaDigitacion ?? "2026-10-06";

  const rutEncuestado = normalizarRutSeed(params.encuestadoRut);
  const rutEncuestador = normalizarRutSeed(params.encuestadorRut);
  const partesNombre = params.encuestadoNombre.trim().split(/\s+/);
  const nombresJefe = partesNombre[0] || "María";
  const apellido1Jefe = partesNombre[1] || "González";
  const apellido2Jefe = partesNombre[2] || "Pérez";

  const totalIntegrantes = Math.max(1, params.cantidadIntegrantes ?? 2);
  const integrantes: IntegranteFibe[] = [];

  for (let i = 0; i < totalIntegrantes; i++) {
    const numero = i + 1;
    const esJefe = i === 0;
    const esMenor = i >= 2 && i % 2 === 0;
    const rutBase = esJefe
      ? rutEncuestado
      : normalizarRutSeed(`${22000100 + i}-0`);

    integrantes.push({
      numero,
      documentoIdentidad: rutBase,
      nombres: esJefe ? nombresJefe : esMenor ? `Sofía ${numero}` : `Carlos ${numero}`,
      primerApellido: apellido1Jefe,
      segundoApellido: apellido2Jefe,
      nacionalidad: "CH",
      genero: i % 2 === 0 ? "F" : "M",
      edad: esJefe ? 38 : esMenor ? 11 : 41,
      estudia: esMenor,
      trabaja: !esMenor,
      perdidaTrabajo: esJefe && params.afectacionVivienda !== "NO_AFECTADA",
      rubro: esMenor ? "1" : "7",
      discapacidad: false,
      dependencia: false,
      parentesco: esJefe ? "Jefatura hogar" : esMenor ? "Hijo/a" : "Cónyuge / Pareja",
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

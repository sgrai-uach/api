import { describe, it, expect } from "vitest";
import {
  DatosFichaFibeSchema,
  mapearAfectacionViviendaFibeANivelDano,
  mapearIntegrantesFibeAIntegrantesSenapred,
  type DatosFichaFibe,
} from "../fibe.schema";
import { RegistrarFichaFibeInputSchema } from "../asistencia-social.schema";

export function crearDatosFibeValidos(
  overrides: Partial<DatosFichaFibe> = {}
): DatosFichaFibe {
  return {
    encabezado: {
      nombreEmergencia: "Sistema Frontal Valdivia 2026",
      fechaEvento: "2026-10-05",
      fechaEncuestaje: "2026-10-06",
      fechaDigitacion: "2026-10-06",
    },
    direccionHogar: {
      region: "Región de Los Ríos",
      comuna: "Valdivia",
      ciudadLocalidad: "Valdivia",
      poblacionSectorVilla: "Sector Collico",
      unidadVecinal: "UV-12",
      calle: "Calle Los Alerces",
      numero: "1420",
      departamento: null,
      block: null,
      telefono1: "+56 9 1234 5678",
      telefono2: null,
      utmHuso: "18G",
      utmEste: "652100",
      utmNorte: "5590200",
      zona: "URBANA",
    },
    composicionHogar: {
      integrantes: [
        {
          numero: 1,
          documentoIdentidad: "12.345.678-5",
          nombres: "María Elena",
          primerApellido: "González",
          segundoApellido: "Pérez",
          nacionalidad: "CH",
          genero: "F",
          edad: 38,
          estudia: false,
          trabaja: true,
          perdidaTrabajo: false,
          rubro: "7",
          discapacidad: false,
          dependencia: false,
          parentesco: "Jefatura hogar",
        },
      ],
      numeroEmbarazadas: 0,
      numeroEnfermosCronicos: 1,
      observaciones: "Hogar con adulta con enfermedad crónica.",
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
        { prioridad: 1, categoria: "ALIMENTOS" },
        { prioridad: 2, categoria: "COLCHONES_FRAZADAS" },
        { prioridad: 3, categoria: "PANALES", tipoPanales: "NINO" },
      ],
    },
    informacionVivienda: {
      tipoVivienda: "CASA",
      tipoViviendaOtro: null,
      tieneSeguroHogar: false,
      masDeUnaViviendaEnSitio: false,
      ocupacionSitio: "PROPIO",
      ocupacionSitioOtro: null,
      perdidaServicios: {
        aguaPotable: false,
        electricidad: true,
        alcantarillado: false,
        gas: false,
      },
      dondeDuermeActualmente: "DOMICILIO",
    },
    apreciacionDano: {
      afectacionEnseres: "MEDIANAMENTE_AFECTADOS",
      afectacionVivienda: "MEDIANAMENTE_AFECTADA",
      danoSignificativoVivienda: true,
      viviendaPuedeSerHabitada: true,
    },
    redesParticipacion: {
      puedeRecibirAyudaCortoPlazo: true,
      tiposAyuda: ["RECUPERACION_ENSERES", "REPARACION_VIVIENDA"],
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
      encuestadoRut: "12.345.678-5",
      encuestadoNombreCompleto: "María Elena González Pérez",
      encuestadoCorreo: "maria@example.cl",
      encuestadoDeclaraJuramento: true,
      encuestadorRut: "11.111.111-1",
      encuestadorNombreCompleto: "Claudia Rojas Vidal",
      encuestadorFirmaConfirmada: true,
    },
    ...overrides,
  };
}

describe("fibe.schema - Validación integral Ficha FIBE", () => {
  it("acepta folio oficial con puntos (01.05.000001) y rechaza solo puntos o espacios", () => {
    const ok = RegistrarFichaFibeInputSchema.parse({
      folioFibe: "01.05.000001",
      datosFibe: crearDatosFibeValidos(),
    });
    expect(ok.folioFibe).toBe("01.05.000001");
    expect(ok.datosFibe?.direccionHogar.telefono1).toBe("+56912345678");
    expect(ok.datosFibe?.composicionHogar.integrantes[0]?.documentoIdentidad).toBe(
      "12345678-5"
    );

    expect(() =>
      RegistrarFichaFibeInputSchema.parse({ folioFibe: "..." })
    ).toThrow();
    expect(() =>
      RegistrarFichaFibeInputSchema.parse({ folioFibe: "01 05 000001" })
    ).toThrow();
  });

  it("valida RUT chileno para nacionalidad CH y permite documento alfanumérico para EXT", () => {
    const base = crearDatosFibeValidos();
    base.composicionHogar.integrantes[0]!.documentoIdentidad = "12345678-0";
    expect(() => DatosFichaFibeSchema.parse(base)).toThrow(/RUT/i);

    base.composicionHogar.integrantes[0]!.nacionalidad = "EXT";
    base.composicionHogar.integrantes[0]!.documentoIdentidad = "PASS-998877";
    expect(() => DatosFichaFibeSchema.parse(base)).not.toThrow();
  });

  it("rechaza embarazadas o enfermos crónicos mayores que la cantidad de integrantes", () => {
    const base = crearDatosFibeValidos();
    base.composicionHogar.numeroEmbarazadas = 2;
    expect(() => DatosFichaFibeSchema.parse(base)).toThrow(/embarazadas/i);
  });

  it("exige exclusividad en cuidados/dependencias y tipoPanales cuando se elige PANALES", () => {
    const base = crearDatosFibeValidos();
    base.necesidadesEspeciales.cuidadoEspecial.atencionSaludGeneral = 1;
    expect(() => DatosFichaFibeSchema.parse(base)).toThrow(/No se requiere cuidado/i);

    const base2 = crearDatosFibeValidos();
    base2.necesidadesEspeciales.necesidadesBasicasPrioritarias = [
      { prioridad: 1, categoria: "PANALES", tipoPanales: null },
    ];
    expect(() => DatosFichaFibeSchema.parse(base2)).toThrow(/pañales/i);

    const baseAmbos = crearDatosFibeValidos();
    baseAmbos.necesidadesEspeciales.necesidadesBasicasPrioritarias = [
      { prioridad: 1, categoria: "PANALES", tipoPanales: "AMBOS" },
    ];
    expect(
      DatosFichaFibeSchema.parse(baseAmbos).necesidadesEspeciales
        .necesidadesBasicasPrioritarias[0]?.tipoPanales
    ).toBe("AMBOS");

    const baseSinCuidado = crearDatosFibeValidos();
    baseSinCuidado.necesidadesEspeciales.cuidadoEspecial.noSeRequiere = false;
    expect(() => DatosFichaFibeSchema.parse(baseSinCuidado)).toThrow(
      /No se requiere cuidado/i
    );

    const baseExcesoCuidado = crearDatosFibeValidos();
    baseExcesoCuidado.necesidadesEspeciales.cuidadoEspecial = {
      noSeRequiere: false,
      atencionSaludGeneral: 2,
      apoyoSaludMental: 0,
      ayudaTecnicaDiscapacidad: 0,
      otroCantidad: 0,
      otroDetalle: null,
    };
    expect(() => DatosFichaFibeSchema.parse(baseExcesoCuidado)).toThrow(
      /superar el total de integrantes/i
    );
  });

  it("rechaza organizaciones marcadas junto a noHaParticipado y tiposAyuda cuando no puede recibir ayuda", () => {
    const base = crearDatosFibeValidos();
    base.redesParticipacion.puedeRecibirAyudaCortoPlazo = false;
    expect(() => DatosFichaFibeSchema.parse(base)).toThrow(/corto plazo/i);

    const base2 = crearDatosFibeValidos();
    base2.redesParticipacion.participacionOrganizaciones.noHaParticipado = true;
    expect(() => DatosFichaFibeSchema.parse(base2)).toThrow(/No ha participado/i);
  });

  it("mapea correctamente afectación de vivienda e integrantes para SENAPRED ALFA 37G", () => {
    expect(mapearAfectacionViviendaFibeANivelDano("NO_AFECTADA")).toBe("NO_AFECTADA");
    expect(mapearAfectacionViviendaFibeANivelDano("POCO_AFECTADA")).toBe("LEVE");
    expect(mapearAfectacionViviendaFibeANivelDano("MEDIANAMENTE_AFECTADA")).toBe("MODERADO");
    expect(mapearAfectacionViviendaFibeANivelDano("MUY_AFECTADA")).toBe("MAYOR_NO_HABITABLE");
    expect(mapearAfectacionViviendaFibeANivelDano("DESTRUIDA")).toBe("DESTRUCCION_TOTAL");

    const senapred = mapearIntegrantesFibeAIntegrantesSenapred([
      ...crearDatosFibeValidos().composicionHogar.integrantes,
      {
        ...crearDatosFibeValidos().composicionHogar.integrantes[0]!,
        numero: 2,
        genero: "M",
        edad: 10,
      },
      {
        ...crearDatosFibeValidos().composicionHogar.integrantes[0]!,
        numero: 3,
        genero: "OTRO",
        edad: 25,
      },
    ]);
    expect(senapred).toEqual([
      { sexo: "M", edad: 38 },
      { sexo: "H", edad: 10 },
    ]);
  });
});

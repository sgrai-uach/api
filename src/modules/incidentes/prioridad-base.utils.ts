import type { PrioridadIncidente } from "./aviso-incidente.schema";

export interface DatosGrupoFamiliarInput {
  tamanoGrupoFamiliar?: number;
  adultosMayores?: number;
  ninos?: number;
  personasConDiscapacidad?: number;
  personasPostradas?: boolean;
  viviendaAfectada?: boolean;
}

export interface ResultadoPrioridadBase {
  puntaje: number;
  prioridadBase: PrioridadIncidente;
}

/**
 * Calcula la prioridad base de un incidente en Call Center a partir de factores
 * cerrados del grupo familiar y vulnerabilidad habitacional.
 */
export function calcularPrioridadBaseGrupoFamiliar(
  datos: DatosGrupoFamiliarInput
): ResultadoPrioridadBase {
  let puntaje = 0;

  const tamano = Math.max(0, Math.floor(datos.tamanoGrupoFamiliar ?? 0));
  if (tamano >= 6) {
    puntaje += 3;
  } else if (tamano >= 3) {
    puntaje += 2;
  } else if (tamano >= 1) {
    puntaje += 1;
  }

  const adultosMayores = Math.max(0, Math.floor(datos.adultosMayores ?? 0));
  if (adultosMayores >= 2) {
    puntaje += 3;
  } else if (adultosMayores === 1) {
    puntaje += 2;
  }

  const ninos = Math.max(0, Math.floor(datos.ninos ?? 0));
  if (ninos >= 1) {
    puntaje += 1;
  }

  const discapacidad = Math.max(0, Math.floor(datos.personasConDiscapacidad ?? 0));
  if (discapacidad >= 1) {
    puntaje += 3;
  }

  if (datos.personasPostradas) {
    puntaje += 4;
  }

  if (datos.viviendaAfectada) {
    puntaje += 3;
  }

  let prioridadBase: PrioridadIncidente = "BAJA";
  if (puntaje >= 10) {
    prioridadBase = "CRITICA";
  } else if (puntaje >= 6) {
    prioridadBase = "ALTA";
  } else if (puntaje >= 3) {
    prioridadBase = "MEDIA";
  }

  return { puntaje, prioridadBase };
}

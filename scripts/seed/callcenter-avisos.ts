import { sql } from "kysely";
import { db } from "../../src/lib/db";
import {
  calcularPrioridadBaseGrupoFamiliar,
  type DatosGrupoFamiliarInput,
} from "../../src/modules/incidentes/prioridad-base.utils";
import { resolverCuadrante, resolverUsuario } from "./core";

interface AvisoSeedDef {
  id: string;
  codigoSeguimiento: string;
  tipoAfectacion: string;
  direccionTexto: string;
  referenciaUbicacion: string | null;
  latitud: number;
  longitud: number;
  descripcion: string;
  datosGrupoFamiliar: DatosGrupoFamiliarInput;
  informanteNombre: string;
  informanteRut: string;
  informanteTelefono: string;
  origenReporte: "WEB" | "CHATBOT" | "LLAMADA_TELEFONICA";
  estado: "PENDIENTE_VERIFICACION" | "NO_VERIFICADO" | "VERIFICADO" | "DESCARTADO";
  esDuplicado: boolean;
  avisoOriginalId: string | null;
  motivoDescarte: string | null;
  cuadranteCodigo: "CUA_NORTE" | "CUA_SUR" | "CUA_COSTA" | "CUA_CALLE_CALLE";
  asociarOperador?: boolean;
  asociarIncidente?: boolean;
}

const AVISO_ORIGINAL_ID = "a8000000-0000-4000-8000-000000000001";

const AVISOS_SEED: readonly AvisoSeedDef[] = [
  {
    id: AVISO_ORIGINAL_ID,
    codigoSeguimiento: "AVI-2026-8001",
    tipoAfectacion: "Inundación",
    direccionTexto: "Pasaje Los Laureles 418, Población Menzel Sur, Valdivia",
    referenciaUbicacion: "Frente a sede vecinal Menzel, portón verde",
    latitud: -39.841,
    longitud: -73.2265,
    descripcion: "Ingreso de agua servida y lluvia al primer piso; adultos mayores requieren evaluación.",
    datosGrupoFamiliar: {
      tamanoGrupoFamiliar: 5,
      adultosMayores: 2,
      ninos: 1,
      personasConDiscapacidad: 0,
      personasPostradas: true,
      viviendaAfectada: true,
    },
    informanteNombre: "Rosa Muñoz Contreras",
    informanteRut: "10345678-9",
    informanteTelefono: "+56982341122",
    origenReporte: "WEB",
    estado: "PENDIENTE_VERIFICACION",
    esDuplicado: false,
    avisoOriginalId: null,
    motivoDescarte: null,
    cuadranteCodigo: "CUA_SUR",
  },
  {
    id: "a8000000-0000-4000-8000-000000000002",
    codigoSeguimiento: "AVI-2026-8002",
    tipoAfectacion: "Deslizamiento de tierra",
    direccionTexto: "Camino a Niebla Km 9, Sector Cutipay Bajo",
    referenciaUbicacion: "200 m antes del puente Cutipay, ladera norte junto a paradero",
    latitud: -39.8542,
    longitud: -73.3389,
    descripcion: "Desprendimiento parcial de talud sobre acceso vecinal rural tras lluvias continuas.",
    datosGrupoFamiliar: {
      tamanoGrupoFamiliar: 3,
      adultosMayores: 1,
      ninos: 0,
      personasConDiscapacidad: 1,
      personasPostradas: false,
      viviendaAfectada: false,
    },
    informanteNombre: "Héctor Saldivia Pérez",
    informanteRut: "13654321-0",
    informanteTelefono: "+56977112233",
    origenReporte: "LLAMADA_TELEFONICA",
    estado: "PENDIENTE_VERIFICACION",
    esDuplicado: false,
    avisoOriginalId: null,
    motivoDescarte: null,
    cuadranteCodigo: "CUA_COSTA",
  },
  {
    id: "a8000000-0000-4000-8000-000000000003",
    codigoSeguimiento: "AVI-2026-8003",
    tipoAfectacion: "Inundación",
    direccionTexto: "Pasaje Los Laureles 420, Población Menzel Sur, Valdivia",
    referenciaUbicacion: "Casa colindante al pasaje inundado",
    latitud: -39.8411,
    longitud: -73.2266,
    descripcion: "Vecino reporta la misma anegación en el pasaje Los Laureles.",
    datosGrupoFamiliar: {
      tamanoGrupoFamiliar: 2,
      adultosMayores: 0,
      ninos: 0,
      personasConDiscapacidad: 0,
      personasPostradas: false,
      viviendaAfectada: true,
    },
    informanteNombre: "Luis Navarro Soto",
    informanteRut: "15112233-7",
    informanteTelefono: "+56966554433",
    origenReporte: "WEB",
    estado: "PENDIENTE_VERIFICACION",
    esDuplicado: true,
    avisoOriginalId: AVISO_ORIGINAL_ID,
    motivoDescarte: null,
    cuadranteCodigo: "CUA_SUR",
  },
  {
    id: "a8000000-0000-4000-8000-000000000004",
    codigoSeguimiento: "AVI-2026-8004",
    tipoAfectacion: "Caída de árbol",
    direccionTexto: "Sector Cabo Blanco, Camino Interior Parcela 14",
    referenciaUbicacion: "A 350 m de cruce Cabo Blanco hacia el río",
    latitud: -39.7885,
    longitud: -73.2355,
    descripcion: "Rama de gran tamaño obstruyendo media calzada, reportado por chatbot municipal.",
    datosGrupoFamiliar: {
      tamanoGrupoFamiliar: 1,
      adultosMayores: 0,
      ninos: 0,
      personasConDiscapacidad: 0,
      personasPostradas: false,
      viviendaAfectada: false,
    },
    informanteNombre: "Claudia Riquelme Vera",
    informanteRut: "17445566-K",
    informanteTelefono: "+56991234567",
    origenReporte: "CHATBOT",
    estado: "NO_VERIFICADO",
    esDuplicado: false,
    avisoOriginalId: null,
    motivoDescarte: null,
    cuadranteCodigo: "CUA_NORTE",
  },
  {
    id: "a8000000-0000-4000-8000-000000000005",
    codigoSeguimiento: "AVI-2026-8005",
    tipoAfectacion: "Anegamiento de calzada",
    direccionTexto: "Av. Picarte Sur 2450, Sector Regional, Valdivia",
    referenciaUbicacion: "Esquina con calle Errázuriz, frente a paradero",
    latitud: -39.843,
    longitud: -73.232,
    descripcion: "Aviso verificado por Call Center y vinculado a incidente activo en terreno.",
    datosGrupoFamiliar: {
      tamanoGrupoFamiliar: 4,
      adultosMayores: 1,
      ninos: 2,
      personasConDiscapacidad: 0,
      personasPostradas: false,
      viviendaAfectada: true,
    },
    informanteNombre: "Patricia Gómez Aguilar",
    informanteRut: "14223344-4",
    informanteTelefono: "+56988776655",
    origenReporte: "WEB",
    estado: "VERIFICADO",
    esDuplicado: false,
    avisoOriginalId: null,
    motivoDescarte: null,
    cuadranteCodigo: "CUA_SUR",
    asociarOperador: true,
    asociarIncidente: true,
  },
  {
    id: "a8000000-0000-4000-8000-000000000006",
    codigoSeguimiento: "AVI-2026-8006",
    tipoAfectacion: "Corte de energía",
    direccionTexto: "Sector Collico, Pasaje El Bosque 88",
    referenciaUbicacion: "Detrás de escuela rural",
    latitud: -39.8185,
    longitud: -73.213,
    descripcion: "Llamada duplicada de corte sectorial ya atendido por empresa distribuidora.",
    datosGrupoFamiliar: {
      tamanoGrupoFamiliar: 2,
      adultosMayores: 0,
      ninos: 0,
      personasConDiscapacidad: 0,
      personasPostradas: false,
      viviendaAfectada: false,
    },
    informanteNombre: "Jorge Valenzuela Mora",
    informanteRut: "12998877-0",
    informanteTelefono: "+56955443322",
    origenReporte: "LLAMADA_TELEFONICA",
    estado: "DESCARTADO",
    esDuplicado: false,
    avisoOriginalId: null,
    motivoDescarte: "Falla exclusiva de red eléctrica externa derivada a SAESA.",
    cuadranteCodigo: "CUA_CALLE_CALLE",
    asociarOperador: true,
  },
];

/**
 * Siembra avisos ciudadanos (aviso_incidente) representativos para Call Center y Seguimiento Ciudadano.
 */
export async function sembrarAvisosCallcenter(): Promise<void> {
  console.log("📞 Sembrando avisos ciudadanos (Call Center / prioridad base)...");

  const operador = await resolverUsuario("callcenter@valdivia.cl");
  const cuadranteSur = await resolverCuadrante("CUA_SUR");
  const incidenteExistente =
    (await db
      .selectFrom("incidente")
      .select("id")
      .where("id", "=", "a1000000-0000-4000-8000-000000000001")
      .executeTakeFirst()) ??
    (await db
      .selectFrom("incidente")
      .select("id")
      .where("cuadrante_id", "=", cuadranteSur.id)
      .orderBy("creado_en", "asc")
      .executeTakeFirst());

  for (const aviso of AVISOS_SEED) {
    const cuadrante = await resolverCuadrante(aviso.cuadranteCodigo);
    const { puntaje, prioridadBase } = calcularPrioridadBaseGrupoFamiliar(aviso.datosGrupoFamiliar);
    const operadorId = aviso.asociarOperador ? operador.id : null;
    const incidenteId =
      aviso.asociarIncidente && incidenteExistente ? incidenteExistente.id : null;

    await db
      .insertInto("aviso_incidente")
      .values({
        id: aviso.id,
        codigo_seguimiento: aviso.codigoSeguimiento,
        tipo_afectacion: aviso.tipoAfectacion,
        direccion_texto: aviso.direccionTexto,
        referencia_ubicacion: aviso.referenciaUbicacion,
        latitud: aviso.latitud,
        longitud: aviso.longitud,
        ubicacion: sql`ST_SetSRID(ST_MakePoint(${aviso.longitud}, ${aviso.latitud}), 4326)`,
        descripcion: aviso.descripcion,
        prioridad_base: prioridadBase,
        puntaje_prioridad_base: puntaje,
        datos_grupo_familiar: aviso.datosGrupoFamiliar as Record<string, unknown>,
        informante_nombre: aviso.informanteNombre,
        informante_rut: aviso.informanteRut,
        informante_telefono: aviso.informanteTelefono,
        origen_reporte: aviso.origenReporte,
        estado: aviso.estado,
        es_duplicado: aviso.esDuplicado,
        aviso_original_id: aviso.avisoOriginalId,
        motivo_descarte: aviso.motivoDescarte,
        operador_id: operadorId,
        incidente_id: incidenteId,
        cuadrante_id: cuadrante.id,
      })
      .onConflict((oc) =>
        oc.column("id").doUpdateSet({
          codigo_seguimiento: aviso.codigoSeguimiento,
          tipo_afectacion: aviso.tipoAfectacion,
          direccion_texto: aviso.direccionTexto,
          referencia_ubicacion: aviso.referenciaUbicacion,
          latitud: aviso.latitud,
          longitud: aviso.longitud,
          ubicacion: sql`ST_SetSRID(ST_MakePoint(${aviso.longitud}, ${aviso.latitud}), 4326)`,
          descripcion: aviso.descripcion,
          prioridad_base: prioridadBase,
          puntaje_prioridad_base: puntaje,
          datos_grupo_familiar: aviso.datosGrupoFamiliar as Record<string, unknown>,
          informante_nombre: aviso.informanteNombre,
          informante_rut: aviso.informanteRut,
          informante_telefono: aviso.informanteTelefono,
          origen_reporte: aviso.origenReporte,
          estado: aviso.estado,
          es_duplicado: aviso.esDuplicado,
          aviso_original_id: aviso.avisoOriginalId,
          motivo_descarte: aviso.motivoDescarte,
          operador_id: operadorId,
          incidente_id: incidenteId,
          cuadrante_id: cuadrante.id,
        })
      )
      .execute();
  }

  console.log(`   ✅ ${AVISOS_SEED.length} avisos ciudadanos sembrados.`);
}

if (require.main === module) {
  sembrarAvisosCallcenter()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ Error en seed callcenter-avisos:", err);
      process.exit(1);
    });
}

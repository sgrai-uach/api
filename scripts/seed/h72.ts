import {
  HASH_VALDIVIA_2026,
  db,
  sql,
  resolverCuadrante,
  resolverRol,
  resolverUsuario,
  upsertPersonalSeed,
  upsertUsuarioSeed,
} from "./core";
import { construirDatosFibeSeed } from "./fibe-fixtures";

/**
 * Fixture de datos QA para HU-72 — Cierre oficial de un caso de asistencia social.
 *
 * Deja la base lista para probar el flujo completo desde `sgrai-web`:
 *   1. Usuario ASISTENTE_SOCIAL con contraseña institucional de desarrollo.
 *   2. Dos casos EN_EVALUACION_FIBE listos para finalizar (uno vinculado a un
 *      incidente EN_ATENCION si existe, y otro independiente).
 *   3. Un caso PENDIENTE y uno ASIGNADO que no deben mostrar la acción.
 *   4. Un caso FINALIZADO con fecha y dictamen para validar el archivo de lectura.
 *   5. Un caso DESCARTADO.
 *
 * El módulo es idempotente y **resetea** el fixture en cada ejecución: elimina los
 * códigos AS-QA-H72-* y los vuelve a insertar. Así, si durante la prueba se cierra
 * un caso, basta con reejecutar el seed para recuperar el estado EN_EVALUACION_FIBE.
 *
 * Uso:
 *   npm run seed:h72
 *   npm run seed -- --only=h72
 *
 * Credenciales institucionales de desarrollo: Valdivia2026!
 */

const EMAIL_ASISTENTE_H72 = "asistente.social.h72@valdivia.cl";
const RUT_ASISTENTE_H72 = "20720001-8";

const IDS = {
  asistenteSocial: "a7200000-0000-4000-8000-000000000001",
  casos: {
    enEvaluacionVinculado: "a7200000-0000-4000-8000-000000000011",
    enEvaluacionIndependiente: "a7200000-0000-4000-8000-000000000012",
    pendiente: "a7200000-0000-4000-8000-000000000013",
    asignado: "a7200000-0000-4000-8000-000000000014",
    finalizado: "a7200000-0000-4000-8000-000000000015",
    descartado: "a7200000-0000-4000-8000-000000000016",
  },
} as const;

const CODIGOS_FIXTURE = [
  "AS-QA-H72-01",
  "AS-QA-H72-02",
  "AS-QA-H72-03",
  "AS-QA-H72-04",
  "AS-QA-H72-05",
  "AS-QA-H72-06",
] as const;

interface CasoSocialSeed {
  id: string;
  codigo: string;
  descripcion: string;
  tipoAfectacion: string;
  personasAfectadas: number;
  familiasAfectadas: number;
  direccionTexto: string;
  latitud: number;
  longitud: number;
  prioridad: "BAJA" | "MEDIA" | "ALTA" | "CRITICA";
  estado: "PENDIENTE" | "ASIGNADO" | "EN_EVALUACION_FIBE" | "FINALIZADO" | "DESCARTADO";
  contactoNombre: string | null;
  contactoTelefono: string | null;
  contactoRut: string | null;
  asignado: boolean;
  incidenteVinculado: boolean;
  folioFibe: string | null;
  nivelDanoVivienda: "NO_AFECTADA" | "LEVE" | "MODERADO" | "MAYOR_NO_HABITABLE" | "DESTRUCCION_TOTAL" | null;
  observacionesFibe: string | null;
  fechaCierre: Date | null;
  observacionesCierre: string | null;
  horasAtras: number;
}

function construirCasos(): CasoSocialSeed[] {
  const ahora = Date.now();
  const haceDosDias = new Date(ahora - 48 * 60 * 60 * 1000);

  const casos: CasoSocialSeed[] = [
    {
      id: IDS.casos.enEvaluacionVinculado,
      codigo: "AS-QA-H72-01",
      descripcion:
        "Familia de 4 integrantes con vivienda anegada en Guacamayo. Evaluación FIBE completada y lista para dictamen final.",
      tipoAfectacion: "VIVIENDA_ANEGADA",
      personasAfectadas: 4,
      familiasAfectadas: 1,
      direccionTexto: "Pasaje Los Canelos 145, Guacamayo, Valdivia",
      latitud: -39.8456,
      longitud: -73.2389,
      prioridad: "ALTA",
      estado: "EN_EVALUACION_FIBE",
      contactoNombre: "Rosa Morales",
      contactoTelefono: "+56911223344",
      contactoRut: "14567890-0",
      asignado: true,
      incidenteVinculado: true,
      folioFibe: "FIBE-H72-0001",
      nivelDanoVivienda: "MODERADO",
      observacionesFibe: "Evaluación FIBE completada en terreno.",
      fechaCierre: null,
      observacionesCierre: null,
      horasAtras: 2,
    },
    {
      id: IDS.casos.enEvaluacionIndependiente,
      codigo: "AS-QA-H72-02",
      descripcion:
        "Adulto mayor con acceso peatonal anegado en Angachilla. Caso excepcional sin incidente asociado, listo para cierre formal.",
      tipoAfectacion: "AISLAMIENTO_HOGAR",
      personasAfectadas: 1,
      familiasAfectadas: 1,
      direccionTexto: "Calle Angachilla 820, Valdivia",
      latitud: -39.8567,
      longitud: -73.2456,
      prioridad: "CRITICA",
      estado: "EN_EVALUACION_FIBE",
      contactoNombre: "Juan Carlos Pérez",
      contactoTelefono: "+56987654321",
      contactoRut: "8765432-K",
      asignado: true,
      incidenteVinculado: false,
      folioFibe: "01.05.000072",
      nivelDanoVivienda: "LEVE",
      observacionesFibe: "Caso excepcional con FIBE registrada.",
      fechaCierre: null,
      observacionesCierre: null,
      horasAtras: 4,
    },
    {
      id: IDS.casos.pendiente,
      codigo: "AS-QA-H72-03",
      descripcion:
        "Caso social pendiente de asignación de Asistente Social. No debe ofrecer la acción de finalización.",
      tipoAfectacion: "DANO_ESTRUCTURAL",
      personasAfectadas: 3,
      familiasAfectadas: 1,
      direccionTexto: "Pasaje Río Calle Calle 30, Valdivia",
      latitud: -39.8234,
      longitud: -73.2189,
      prioridad: "MEDIA",
      estado: "PENDIENTE",
      contactoNombre: "María González",
      contactoTelefono: "+56912345678",
      contactoRut: "12345678-5",
      asignado: false,
      incidenteVinculado: false,
      folioFibe: null,
      nivelDanoVivienda: null,
      observacionesFibe: null,
      fechaCierre: null,
      observacionesCierre: null,
      horasAtras: 6,
    },
    {
      id: IDS.casos.asignado,
      codigo: "AS-QA-H72-04",
      descripcion:
        "Caso social asignado a Asistente Social, aún sin iniciar evaluación FIBE. No debe ofrecer la acción de finalización.",
      tipoAfectacion: "REMOCION_MASA",
      personasAfectadas: 5,
      familiasAfectadas: 2,
      direccionTexto: "Camino Costero Km 12, Sector Costa, Valdivia",
      latitud: -39.795,
      longitud: -73.38,
      prioridad: "ALTA",
      estado: "ASIGNADO",
      contactoNombre: "Pedro Antillanca",
      contactoTelefono: "+56922334455",
      contactoRut: "11222333-9",
      asignado: true,
      incidenteVinculado: false,
      folioFibe: null,
      nivelDanoVivienda: null,
      observacionesFibe: null,
      fechaCierre: null,
      observacionesCierre: null,
      horasAtras: 8,
    },
    {
      id: IDS.casos.finalizado,
      codigo: "AS-QA-H72-05",
      descripcion:
        "Caso social finalizado previamente. Debe visualizarse como archivo de lectura con fecha y dictamen de cierre.",
      tipoAfectacion: "INCENDIO_HABITACIONAL",
      personasAfectadas: 2,
      familiasAfectadas: 1,
      direccionTexto: "Pasaje Los Robles 45, Isla Teja, Valdivia",
      latitud: -39.8142,
      longitud: -73.2459,
      prioridad: "CRITICA",
      estado: "FINALIZADO",
      contactoNombre: "Ana Valdivia",
      contactoTelefono: "+56933445566",
      contactoRut: "13444555-6",
      asignado: true,
      incidenteVinculado: false,
      folioFibe: "FIBE-H72-0005",
      nivelDanoVivienda: "DESTRUCCION_TOTAL",
      observacionesFibe: "Vivienda con destrucción total; ficha FIBE archivada.",
      fechaCierre: haceDosDias,
      observacionesCierre:
        "Evaluación FIBE completada en terreno; expediente consolidado en el archivo comunal de la DGRD.",
      horasAtras: 72,
    },
    {
      id: IDS.casos.descartado,
      codigo: "AS-QA-H72-06",
      descripcion:
        "Caso social descartado tras verificación territorial. Debe permanecer como registro histórico sin acciones.",
      tipoAfectacion: "OTRO_EXCEPCIONAL",
      personasAfectadas: 0,
      familiasAfectadas: 0,
      direccionTexto: "Sector Cabo Blanco, Valdivia",
      latitud: -39.7885,
      longitud: -73.2355,
      prioridad: "BAJA",
      estado: "DESCARTADO",
      contactoNombre: null,
      contactoTelefono: null,
      contactoRut: null,
      asignado: false,
      incidenteVinculado: false,
      folioFibe: null,
      nivelDanoVivienda: null,
      observacionesFibe: null,
      fechaCierre: null,
      observacionesCierre: null,
      horasAtras: 96,
    },
  ];

  return casos;
}

async function limpiarFixtureH72(): Promise<void> {
  await sql`
    DELETE FROM evento_asistencia_social
    WHERE codigo IN (${sql.join(CODIGOS_FIXTURE.map((codigo) => sql`${codigo}`))})
       OR UPPER(TRIM(folio_fibe)) IN ('FIBE-H72-0001', '01.05.000072', 'FIBE-H72-0005')
       OR id IN (${sql.join(
         Object.values(IDS.casos).map((id) => sql`${id}::uuid`)
       )})
  `.execute(db);
}

export async function sembrarFixtureH72(): Promise<void> {
  console.log("Iniciando fixture de pruebas HU-72 (cierre de casos sociales)...");

  const [cuadranteSur, cuadranteNorte, cuadranteCosta, cuadranteCalle, rolAsistenteSocial, encargado] =
    await Promise.all([
      resolverCuadrante("CUA_SUR"),
      resolverCuadrante("CUA_NORTE"),
      resolverCuadrante("CUA_COSTA"),
      resolverCuadrante("CUA_CALLE_CALLE"),
      resolverRol("ASISTENTE_SOCIAL"),
      resolverUsuario("encargado@valdivia.cl"),
    ]);

  const cuadrantePorCaso: Record<string, string> = {
    "AS-QA-H72-01": cuadranteSur.id,
    "AS-QA-H72-02": cuadranteSur.id,
    "AS-QA-H72-03": cuadranteCalle.id,
    "AS-QA-H72-04": cuadranteCosta.id,
    "AS-QA-H72-05": cuadranteCalle.id,
    "AS-QA-H72-06": cuadranteNorte.id,
  };

  // 1. Usuario Asistente Social dedicado para probar el cierre FIBE (con ficha en personal y en_mision).
  const asistenteSocialId = await upsertUsuarioSeed({
    id: IDS.asistenteSocial,
    rut: RUT_ASISTENTE_H72,
    nombres: "Andrea",
    apellidos: "H72 Asistente Social",
    email: EMAIL_ASISTENTE_H72,
    rolId: rolAsistenteSocial.id,
    cuadranteId: cuadranteSur.id,
    passwordHash: HASH_VALDIVIA_2026,
    telefono: "+56972000001",
    activo: true,
    estadoOperativo: "en_mision",
  });
  await upsertPersonalSeed({
    id: "a7200000-0000-4000-8000-000000000002",
    usuarioId: asistenteSocialId,
    cuadranteId: cuadranteSur.id,
    cargo: "Asistente Social",
    especialidad: "Evaluación Social y Cierre FIBE",
    disponibleTerreno: true,
  });

  // 2. Reset del fixture antes de elegir incidente: libera el vínculo del
  //    propio fixture sin tocar casos ajenos y evita colisiones con el índice
  //    único parcial uq_evento_asistencia_social_incidente_activo (060).
  await limpiarFixtureH72();
  console.log("Fixture H72 anterior limpiado.");

  // 3. Incidente opcional elegible para comprobar que H72 no altera su estado.
  //    Solo se considera un incidente EN_ATENCION sin ningún evento social
  //    vigente (no eliminado y no DESCARTADO), espejo del índice único.
  const incidente = await db
    .selectFrom("incidente")
    .select(["incidente.id"])
    .where("incidente.estado", "=", "EN_ATENCION")
    .where(({ not, exists, selectFrom }) =>
      not(
        exists(
          selectFrom("evento_asistencia_social as evento_social")
            .select("evento_social.id")
            .whereRef("evento_social.incidente_id", "=", "incidente.id")
            .where("evento_social.eliminado_en", "is", null)
            .where("evento_social.estado", "<>", "DESCARTADO")
        )
      )
    )
    .orderBy("incidente.creado_en", "desc")
    .executeTakeFirst();

  const incidenteId = incidente?.id ?? null;
  const casos = construirCasos();

  for (const caso of casos) {
    const creadoEn = new Date(Date.now() - caso.horasAtras * 60 * 60 * 1000);
    const actualizadoEn = caso.fechaCierre ?? creadoEn;
    const partePrincipal = (caso.direccionTexto.split(",")[0] ?? "Calle Principal").trim();
    const matchDireccion = partePrincipal.match(/^(.*?)\s+(\d[\w-]*)$/);
    const calle = matchDireccion?.[1]?.trim() || partePrincipal;
    const numero = matchDireccion?.[2]?.trim() || "S/N";
    const mapaAfectacion = {
      NO_AFECTADA: "NO_AFECTADA",
      LEVE: "POCO_AFECTADA",
      MODERADO: "MEDIANAMENTE_AFECTADA",
      MAYOR_NO_HABITABLE: "MUY_AFECTADA",
      DESTRUCCION_TOTAL: "DESTRUIDA",
    } as const;
    const cuadranteCasoId = cuadrantePorCaso[caso.codigo] ?? cuadranteSur.id;

    const datosFibeJson =
      caso.folioFibe && caso.nivelDanoVivienda
        ? JSON.stringify(
            construirDatosFibeSeed({
              nombreEmergencia: `Contingencia Social ${caso.codigo}`,
              calle,
              numero,
              telefono1: caso.contactoTelefono,
              encuestadoNombre: caso.contactoNombre ?? "Encuestado DGRD",
              encuestadoRut: caso.contactoRut ?? "14567890-0",
              encuestadorNombre: "Andrea H72 Asistente Social",
              encuestadorRut: RUT_ASISTENTE_H72,
              afectacionVivienda: mapaAfectacion[caso.nivelDanoVivienda],
              cantidadIntegrantes: Math.max(1, caso.personasAfectadas),
              observaciones: caso.observacionesFibe,
            })
          )
        : null;

    await sql`
      INSERT INTO evento_asistencia_social (
        id, codigo, descripcion, tipo_afectacion, personas_afectadas,
        familias_afectadas, direccion_texto, latitud, longitud, ubicacion,
        contacto_nombre, contacto_telefono, contacto_rut, prioridad, estado,
        incidente_id, cuadrante_id, asistente_social_id, asignado_por_id, asignado_en,
        evento_atp_id, folio_fibe, nivel_dano_vivienda, observaciones_fibe,
        fibe_registrada_en, fibe_registrada_por_id, datos_fibe,
        fecha_cierre, observaciones_cierre, creado_por_id, creado_en, actualizado_en
      )
      VALUES (
        ${caso.id}::uuid,
        ${caso.codigo},
        ${caso.descripcion},
        ${caso.tipoAfectacion},
        ${caso.personasAfectadas},
        ${caso.familiasAfectadas},
        ${caso.direccionTexto},
        ${caso.latitud},
        ${caso.longitud},
        ST_SetSRID(ST_MakePoint(${caso.longitud}, ${caso.latitud}), 4326),
        ${caso.contactoNombre},
        ${caso.contactoTelefono},
        ${caso.contactoRut},
        ${caso.prioridad},
        ${caso.estado},
        ${caso.incidenteVinculado ? incidenteId : null}::uuid,
        ${cuadranteCasoId}::uuid,
        ${caso.asignado ? asistenteSocialId : null}::uuid,
        ${caso.asignado ? encargado.id : null}::uuid,
        ${caso.asignado ? creadoEn : null},
        NULL::uuid,
        ${caso.folioFibe},
        ${caso.nivelDanoVivienda},
        ${caso.observacionesFibe},
        ${caso.folioFibe ? creadoEn : null},
        ${caso.folioFibe ? asistenteSocialId : null}::uuid,
        ${datosFibeJson}::jsonb,
        ${caso.fechaCierre},
        ${caso.observacionesCierre},
        ${encargado.id}::uuid,
        ${creadoEn},
        ${actualizadoEn}
      )
    `.execute(db);
  }

  const total = await db
    .selectFrom("evento_asistencia_social")
    .select(sql<number>`count(*)::int`.as("total"))
    .where("codigo", "in", [...CODIGOS_FIXTURE])
    .executeTakeFirst();

  console.log("");
  console.log("────────────────────────────────────────────────────────────");
  console.log(` Fixture HU-72 sembrado: ${Number(total?.total ?? 0)} casos sociales`);
  console.log("────────────────────────────────────────────────────────────");
  console.log(" Casos listos para cierre:");
  console.log(`   AS-QA-H72-01  EN_EVALUACION_FIBE  ${incidenteId ? "vinculado a incidente" : "independiente"}`);
  console.log("   AS-QA-H72-02  EN_EVALUACION_FIBE  independiente");
  console.log(" Casos de control:");
  console.log("   AS-QA-H72-03  PENDIENTE           no muestra acción");
  console.log("   AS-QA-H72-04  ASIGNADO            no muestra acción");
  console.log("   AS-QA-H72-05  FINALIZADO          archivo de lectura con dictamen");
  console.log("   AS-QA-H72-06  DESCARTADO          archivo de lectura");
  console.log("");
  console.log(" Credenciales de Asistente Social:");
  console.log(`   Email      : ${EMAIL_ASISTENTE_H72}`);
  console.log("   Contraseña : Valdivia2026!");
  console.log("");
  console.log(" Usuarios de apoyo: Admin y Encargado institucionales.");
  console.log(" Reejecute `npm run seed:h72` para restaurar los casos EN_EVALUACION_FIBE.");
  console.log("────────────────────────────────────────────────────────────");
  console.log("");
}

const EJECUTADO_DIRECTAMENTE =
  typeof require !== "undefined" &&
  typeof module !== "undefined" &&
  require.main === module;

if (EJECUTADO_DIRECTAMENTE || /seed[\\/]h72/.test(process.argv[1] ?? "")) {
  sembrarFixtureH72()
    .then(async () => {
      await db.destroy();
      process.exit(0);
    })
    .catch(async (error: unknown) => {
      console.error("Error al sembrar el fixture HU-72:", error);
      await db.destroy();
      process.exit(1);
    });
}

import {
  HASH_VALDIVIA_2026,
  db,
  sql,
  resolverDelegacion,
  resolverRol,
  resolverUsuario,
  upsertUsuarioSeed,
} from "./core";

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
const RUT_ASISTENTE_H72 = "20720001-1";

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
      contactoRut: "14.567.890-1",
      asignado: true,
      incidenteVinculado: true,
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
      contactoRut: "8.765.432-1",
      asignado: true,
      incidenteVinculado: false,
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
      contactoRut: "12.345.678-9",
      asignado: false,
      incidenteVinculado: false,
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
      direccionTexto: "Camino a Curiñanco Km 12, Valdivia",
      latitud: -39.75,
      longitud: -73.35,
      prioridad: "ALTA",
      estado: "ASIGNADO",
      contactoNombre: "Pedro Antillanca",
      contactoTelefono: "+56922334455",
      contactoRut: "11.222.333-4",
      asignado: true,
      incidenteVinculado: false,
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
      contactoRut: "13.444.555-6",
      asignado: true,
      incidenteVinculado: false,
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
      latitud: -39.8333,
      longitud: -73.3,
      prioridad: "BAJA",
      estado: "DESCARTADO",
      contactoNombre: null,
      contactoTelefono: null,
      contactoRut: null,
      asignado: false,
      incidenteVinculado: false,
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
       OR id IN (${sql.join(
         Object.values(IDS.casos).map((id) => sql`${id}::uuid`)
       )})
  `.execute(db);
}

export async function sembrarFixtureH72(): Promise<void> {
  console.log("Iniciando fixture de pruebas HU-72 (cierre de casos sociales)...");

  const [delegacion, rolAsistenteSocial, encargado] = await Promise.all([
    resolverDelegacion("DEL_SUR"),
    resolverRol("ASISTENTE_SOCIAL"),
    resolverUsuario("encargado@valdivia.cl"),
  ]);

  // 1. Usuario Asistente Social dedicado para probar el cierre FIBE.
  const asistenteSocialId = await upsertUsuarioSeed({
    id: IDS.asistenteSocial,
    rut: RUT_ASISTENTE_H72,
    nombres: "Andrea",
    apellidos: "H72 Asistente Social",
    email: EMAIL_ASISTENTE_H72,
    rolId: rolAsistenteSocial.id,
    delegacionId: delegacion.id,
    passwordHash: HASH_VALDIVIA_2026,
    telefono: "+56972000001",
    activo: true,
    estadoOperativo: "disponible",
  });

  // 2. Reset del fixture antes de elegir incidente: libera el vínculo del
  //    propio fixture sin tocar casos ajenos y evita colisiones con el índice
  //    único parcial uq_evento_asistencia_social_incidente_activo (084).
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

    await sql`
      INSERT INTO evento_asistencia_social (
        id, codigo, descripcion, tipo_afectacion, personas_afectadas,
        familias_afectadas, direccion_texto, latitud, longitud, ubicacion,
        contacto_nombre, contacto_telefono, contacto_rut, prioridad, estado,
        incidente_id, delegacion_id, asistente_social_id, evento_atp_id,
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
        ${delegacion.id}::uuid,
        ${caso.asignado ? asistenteSocialId : null}::uuid,
        NULL::uuid,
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

if (EJECUTADO_DIRECTAMENTE || process.argv[1]?.includes("seed/h72")) {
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

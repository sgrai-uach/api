import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { db } from "../src/lib/db";
import { sql } from "kysely";
import type { PrioridadIncidente, EstadoMision } from "../src/lib/db/types";
import type { EstadoRecuperacion } from "../src/modules/eventos-atp/recuperacion.schema";
import {
  HASH_VALDIVIA_2026,
  recalcularEstadoRecursoSeed,
  resolverRol,
  upsertPersonalSeed,
  upsertUsuarioSeed,
  verificarEntornoSeedPermitido,
} from "./seed/core";

export async function sembrarEventosRecuperacion() {
  console.log("Iniciando siembra de eventos de recuperación georreferenciados para el mapa operativo...");

  // 1. Obtener usuario creador (Encargado o Admin)
  const usuario = await db
    .selectFrom("usuario")
    .innerJoin("rol", "rol.id", "usuario.rol_id")
    .select(["usuario.id as id"])
    .where("rol.codigo", "in", ["ENCARGADO", "ADMIN"])
    .where("usuario.activo", "=", true)
    .orderBy("usuario.creado_en", "asc")
    .executeTakeFirst();
  const usuarioId = usuario?.id || "00000000-0000-4000-8000-000000000001";

  // 2. Obtener cuadrantes
  const cuadrantes = await db.selectFrom("cuadrante").selectAll().execute();
  const delNorte = cuadrantes.find((d) => d.codigo === "CUA_NORTE")?.id || cuadrantes[0]?.id || null;
  const delSur = cuadrantes.find((d) => d.codigo === "CUA_SUR")?.id || cuadrantes[1]?.id || null;
  const delCalleCalle = cuadrantes.find((d) => d.codigo === "CUA_CALLE_CALLE")?.id || cuadrantes[3]?.id || null;

  // 3. Crear 4 patrullas verificadoras dedicadas (1 por cada evento de recuperación, sin doble misión activa)
  const rolPatrullaId = (await resolverRol("PATRULLA_VERIFICADORA")).id;
  const patrullasRecDef = [
    {
      patrullaId: "f7000000-0000-4000-8000-000000000001",
      codigo: "PV-REC-01",
      nombre: "Patrulla Recuperación Norte-1",
      cuadranteId: delNorte,
      usuarioId: "d7000000-0000-4000-8000-000000000001",
      personalId: "a7000000-0000-4000-8000-000000000001",
      rut: "18700001-7",
      email: "patrulla.rec1@valdivia.cl",
      telefono: "+56970000101",
      nombres: "Nicolás",
      apellidos: "Salgado (Rec. Norte)",
      latitud: -39.8045,
      longitud: -73.2285,
    },
    {
      patrullaId: "f7000000-0000-4000-8000-000000000002",
      codigo: "PV-REC-02",
      nombre: "Patrulla Recuperación Calle Calle-1",
      cuadranteId: delCalleCalle,
      usuarioId: "d7000000-0000-4000-8000-000000000002",
      personalId: "a7000000-0000-4000-8000-000000000002",
      rut: "18700002-5",
      email: "patrulla.rec2@valdivia.cl",
      telefono: "+56970000102",
      nombres: "Camila",
      apellidos: "Vargas (Rec. Calle Calle)",
      latitud: -39.8174,
      longitud: -73.2145,
    },
    {
      patrullaId: "f7000000-0000-4000-8000-000000000003",
      codigo: "PV-REC-03",
      nombre: "Patrulla Recuperación Calle Calle-2",
      cuadranteId: delCalleCalle,
      usuarioId: "d7000000-0000-4000-8000-000000000003",
      personalId: "a7000000-0000-4000-8000-000000000003",
      rut: "18700003-3",
      email: "patrulla.rec3@valdivia.cl",
      telefono: "+56970000103",
      nombres: "Sebastián",
      apellidos: "Mora (Rec. Isla Teja)",
      latitud: -39.812,
      longitud: -73.2511,
    },
    {
      patrullaId: "f7000000-0000-4000-8000-000000000004",
      codigo: "PV-REC-04",
      nombre: "Patrulla Recuperación Sur-1",
      cuadranteId: delSur,
      usuarioId: "d7000000-0000-4000-8000-000000000004",
      personalId: "a7000000-0000-4000-8000-000000000004",
      rut: "18700004-1",
      email: "patrulla.rec4@valdivia.cl",
      telefono: "+56970000104",
      nombres: "Daniela",
      apellidos: "Peña (Rec. Sur)",
      latitud: -39.845,
      longitud: -73.235,
    },
  ];

  for (const p of patrullasRecDef) {
    const uid = await upsertUsuarioSeed({
      id: p.usuarioId,
      rut: p.rut,
      nombres: p.nombres,
      apellidos: p.apellidos,
      email: p.email,
      telefono: p.telefono,
      rolId: rolPatrullaId,
      cuadranteId: p.cuadranteId,
      passwordHash: HASH_VALDIVIA_2026,
      activo: true,
      estadoOperativo: "en_mision",
    });
    const pid = await upsertPersonalSeed({
      id: p.personalId,
      usuarioId: uid,
      cuadranteId: p.cuadranteId,
      cargo: "Inspector de Recuperación",
      especialidad: "Apoyo logístico y entrega de insumos",
      disponibleTerreno: true,
    });
    await sql`
      INSERT INTO patrulla_verificadora (
        id, codigo, nombre, estado, cuadrante_id, usuario_lider_id,
        latitud, longitud, ubicacion, activo, eliminado_en, creado_en, actualizado_en
      )
      VALUES (
        ${p.patrullaId}::uuid,
        ${p.codigo},
        ${p.nombre},
        'EN_RECUPERACION',
        ${p.cuadranteId}::uuid,
        ${uid}::uuid,
        ${p.latitud},
        ${p.longitud},
        ST_SetSRID(ST_MakePoint(${p.longitud}, ${p.latitud}), 4326),
        true,
        NULL,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      )
      ON CONFLICT (id) DO UPDATE SET
        codigo = EXCLUDED.codigo,
        nombre = EXCLUDED.nombre,
        estado = 'EN_RECUPERACION',
        cuadrante_id = EXCLUDED.cuadrante_id,
        usuario_lider_id = EXCLUDED.usuario_lider_id,
        latitud = EXCLUDED.latitud,
        longitud = EXCLUDED.longitud,
        ubicacion = EXCLUDED.ubicacion,
        activo = true,
        eliminado_en = NULL,
        actualizado_en = CURRENT_TIMESTAMP;
    `.execute(db);

    await db.deleteFrom("patrulla_personal").where("patrulla_id", "=", p.patrullaId).execute();
    await db
      .insertInto("patrulla_personal")
      .values({
        patrulla_id: p.patrullaId,
        personal_id: pid,
        rol_en_patrulla: "LIDER",
      })
      .execute();
  }

  // 4. Asegurar recursos dedicados con IDs deterministas, cantidad_en_uso exacto y coords en CUA_SUR
  async function asegurarRecurso(
    id: string,
    nombre: string,
    clase: string,
    tipoRecurso: string,
    esIndividual: boolean,
    inventario: number,
    enUso: number,
    minimo = 5
  ) {
    const estadoCalculado = recalcularEstadoRecursoSeed(esIndividual, inventario, enUso, minimo);
    return await db
      .insertInto("recurso")
      .values({
        id,
        nombre,
        clase,
        tipo_recurso: tipoRecurso,
        descripcion: `Insumo logístico de emergencia: ${nombre}`,
        es_individual: esIndividual,
        cantidad_inventario: inventario,
        cantidad_en_uso: enUso,
        cantidad_minima: minimo,
        latitud: -39.845,
        longitud: -73.235,
        ubicacion: sql`ST_SetSRID(ST_MakePoint(-73.235, -39.845), 4326)`,
        estado: estadoCalculado,
        cuadrante_id: delSur,
        creado_por_id: usuarioId,
        creado_en: new Date(),
        actualizado_en: new Date(),
      })
      .onConflict((oc) =>
        oc.column("id").doUpdateSet({
          nombre,
          clase,
          tipo_recurso: tipoRecurso,
          es_individual: esIndividual,
          cantidad_inventario: inventario,
          cantidad_en_uso: enUso,
          cantidad_minima: minimo,
          latitud: -39.845,
          longitud: -73.235,
          ubicacion: sql`ST_SetSRID(ST_MakePoint(-73.235, -39.845), 4326)`,
          estado: estadoCalculado,
          cuadrante_id: delSur,
          eliminado_en: null,
          actualizado_en: new Date(),
        })
      )
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  const zinc = await asegurarRecurso(
    "e7000000-0000-4000-8000-000000000001",
    "Planchas de Zinc 3.66m",
    "Material de Construcción",
    "Plancha de Zinc",
    false,
    150,
    24
  );
  const carbon = await asegurarRecurso(
    "e7000000-0000-4000-8000-000000000002",
    "Carbón vegetal 5kg",
    "Insumo de Emergencia",
    "Combustible / Calefacción",
    false,
    200,
    12
  );
  const sacos = await asegurarRecurso(
    "e7000000-0000-4000-8000-000000000003",
    "Sacos de Arena 25kg",
    "Insumo de Emergencia",
    "Sacos de Contención",
    false,
    300,
    80
  );
  const motobomba = await asegurarRecurso(
    "e7000000-0000-4000-8000-000000000004",
    "Motobomba de achique 3'' Honda",
    "Maquinaria",
    "Motobomba",
    false,
    5,
    1,
    1
  );
  const frazadas = await asegurarRecurso(
    "e7000000-0000-4000-8000-000000000005",
    "Frazadas térmicas polares",
    "Asistencia Social",
    "Ropa de Cama",
    false,
    80,
    12
  );
  const alimentos = await asegurarRecurso(
    "e7000000-0000-4000-8000-000000000006",
    "Cajas Alimentos Emergencia",
    "Asistencia Social",
    "Canasta de Alimentos",
    false,
    50,
    6
  );
  const nylon = await asegurarRecurso(
    "e7000000-0000-4000-8000-000000000007",
    "Nylon pesado impermeable 100m",
    "Material de Construcción",
    "Cubierta Impermeable",
    false,
    30,
    4
  );

  // 5. Datos de eventos de recuperación georreferenciados en Valdivia
  const eventos = [
    {
      id: "70000000-0000-4000-8000-000000000001",
      codigo: "REC-2026-0001",
      nombre: "Entrega de planchas de zinc y carbón en Las Ánimas",
      descripcion: "Familias con voladura de techumbre por ráfagas de viento costeras en población El Laurel.",
      sector: "Las Ánimas",
      direccion_texto: "Avenida Pedro Aguirre Cerda 1420",
      prioridad: "ALTA",
      contacto_nombre: "Marta Gómez (Delegada Vecinal)",
      contacto_telefono: "+56987654321",
      latitud: -39.8052,
      longitud: -73.2295,
      estado: "EN_EJECUCION",
      familias_afectadas: 6,
      cuadrante_id: delNorte,
      patrulla_id: "f7000000-0000-4000-8000-000000000001",
      mision_codigo: "MIS-2026-0101",
      mision_titulo: "Distribución de Techumbre y Calefacción Las Ánimas",
      mision_estado: "EN_CURSO",
      recursos_asignados: [
        { recurso_id: zinc.id, cantidad: 24 },
        { recurso_id: carbon.id, cantidad: 12 },
      ],
    },
    {
      id: "70000000-0000-4000-8000-000000000002",
      codigo: "REC-2026-0002",
      nombre: "Mitigación y diques con sacos de arena en Borde Río Collico",
      descripcion: "Desborde de cauce ribereño amenazando 12 viviendas en sector bajo de Collico.",
      sector: "Collico",
      direccion_texto: "Calle Balmaceda 1245 con Ribera",
      prioridad: "CRITICA",
      contacto_nombre: "Carlos Valenzuela (Junta de Vecinos)",
      contacto_telefono: "+56976543210",
      latitud: -39.8174,
      longitud: -73.2145,
      estado: "EN_EJECUCION",
      familias_afectadas: 12,
      cuadrante_id: delCalleCalle,
      patrulla_id: "f7000000-0000-4000-8000-000000000002",
      mision_codigo: "MIS-2026-0102",
      mision_titulo: "Instalación de Contención Fluvial y Bombeo Collico",
      mision_estado: "EN_CURSO",
      recursos_asignados: [
        { recurso_id: sacos.id, cantidad: 60 },
        { recurso_id: motobomba.id, cantidad: 1 },
      ],
    },
    {
      id: "70000000-0000-4000-8000-000000000003",
      codigo: "REC-2026-0003",
      nombre: "Asistencia de abrigo y kits de alimentos en Isla Teja",
      descripcion: "Viviendas con filtraciones de agua lluvia y adultos mayores afectados en Los Pelúes.",
      sector: "Isla Teja",
      direccion_texto: "Los Lingues 430 con Calle Los Laureles",
      prioridad: "MEDIA",
      contacto_nombre: "Raquel Soto",
      contacto_telefono: "+56965432109",
      latitud: -39.812,
      longitud: -73.2511,
      estado: "PLANIFICADA",
      familias_afectadas: 3,
      cuadrante_id: delCalleCalle,
      patrulla_id: "f7000000-0000-4000-8000-000000000003",
      mision_codigo: "MIS-2026-0103",
      mision_titulo: "Entrega de Abrigo y Víveres Isla Teja",
      mision_estado: "DESPACHADA",
      recursos_asignados: [
        { recurso_id: frazadas.id, cantidad: 12 },
        { recurso_id: alimentos.id, cantidad: 6 },
      ],
    },
    {
      id: "70000000-0000-4000-8000-000000000004",
      codigo: "REC-2026-0004",
      nombre: "Impermeabilización de techumbres con nylon en Angachilla",
      descripcion: "Anegamiento de patio y filtraciones en 8 viviendas del Pasaje Los Robles.",
      sector: "Angachilla",
      direccion_texto: "Pasaje Los Robles 512, Sector Humedal",
      prioridad: "ALTA",
      contacto_nombre: "Héctor Cárdenas",
      contacto_telefono: "+56954321098",
      latitud: -39.8450,
      longitud: -73.2350,
      estado: "EN_EJECUCION",
      familias_afectadas: 8,
      cuadrante_id: delSur,
      patrulla_id: "f7000000-0000-4000-8000-000000000004",
      mision_codigo: "MIS-2026-0104",
      mision_titulo: "Operativo Protección Impermeable Angachilla",
      mision_estado: "EN_CURSO",
      recursos_asignados: [
        { recurso_id: nylon.id, cantidad: 4 },
        { recurso_id: sacos.id, cantidad: 20 },
      ],
    },
  ];

  for (const ev of eventos) {
    // Upsert evento de recuperación
    const existe = await db
      .selectFrom("recuperacion")
      .select("id")
      .where("codigo", "=", ev.codigo)
      .executeTakeFirst();

    let recId = ev.id;
    if (existe) {
      recId = existe.id;
      await db
        .updateTable("recuperacion")
        .set({
          nombre: ev.nombre,
          descripcion: ev.descripcion,
          sector: ev.sector,
          direccion_texto: ev.direccion_texto,
          prioridad: ev.prioridad as PrioridadIncidente,
          contacto_nombre: ev.contacto_nombre,
          contacto_telefono: ev.contacto_telefono,
          latitud: ev.latitud,
          longitud: ev.longitud,
          ubicacion: sql`ST_SetSRID(ST_MakePoint(${ev.longitud}, ${ev.latitud}), 4326)`,
          estado: ev.estado as EstadoRecuperacion,
          familias_afectadas: ev.familias_afectadas,
          cuadrante_id: ev.cuadrante_id,
          eliminado_en: null,
          actualizado_en: new Date(),
        })
        .where("id", "=", recId)
        .execute();
      console.log(`Evento ${ev.codigo} actualizado.`);
    } else {
      await db
        .insertInto("recuperacion")
        .values({
          id: ev.id,
          codigo: ev.codigo,
          nombre: ev.nombre,
          descripcion: ev.descripcion,
          sector: ev.sector,
          direccion_texto: ev.direccion_texto,
          prioridad: ev.prioridad as PrioridadIncidente,
          contacto_nombre: ev.contacto_nombre,
          contacto_telefono: ev.contacto_telefono,
          latitud: ev.latitud,
          longitud: ev.longitud,
          ubicacion: sql`ST_SetSRID(ST_MakePoint(${ev.longitud}, ${ev.latitud}), 4326)`,
          estado: ev.estado as EstadoRecuperacion,
          familias_afectadas: ev.familias_afectadas,
          cuadrante_id: ev.cuadrante_id,
          creado_por_id: usuarioId,
          creado_en: new Date(),
          actualizado_en: new Date(),
        })
        .execute();
      console.log(`Evento ${ev.codigo} creado en sector ${ev.sector}.`);
    }

    // Upsert misión vinculada
    const misionExiste = await db
      .selectFrom("mision")
      .select("id")
      .where("codigo", "=", ev.mision_codigo)
      .executeTakeFirst();

    let misId: string;
    if (misionExiste) {
      misId = misionExiste.id;
      await db
        .updateTable("mision")
        .set({
          titulo: ev.mision_titulo,
          descripcion: ev.descripcion,
          estado: ev.mision_estado as EstadoMision,
          prioridad: ev.prioridad as PrioridadIncidente,
          recuperacion_id: recId,
          patrulla_id: ev.patrulla_id,
          fecha_inicio: ev.mision_estado === "DESPACHADA" ? null : new Date(),
          actualizado_en: new Date(),
        })
        .where("id", "=", misId)
        .execute();
    } else {
      const nuevaMision = await db
        .insertInto("mision")
        .values({
          codigo: ev.mision_codigo,
          titulo: ev.mision_titulo,
          descripcion: ev.descripcion,
          tipo_mision: "RECUPERACION",
          estado: ev.mision_estado as EstadoMision,
          prioridad: ev.prioridad as PrioridadIncidente,
          patrulla_id: ev.patrulla_id,
          recuperacion_id: recId,
          encargado_id: usuarioId,
          creado_por_id: usuarioId,
          fecha_inicio: ev.mision_estado === "DESPACHADA" ? null : new Date(),
          creado_en: new Date(),
          actualizado_en: new Date(),
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      misId = nuevaMision.id;
    }

    // Vincular recursos asignados (descontado_de_uso = true porque el stock se reserva en cantidad_en_uso)
    await db.deleteFrom("recuperacion_recurso").where("recuperacion_id", "=", recId).execute();
    for (const r of ev.recursos_asignados) {
      await db
        .insertInto("recuperacion_recurso")
        .values({
          recuperacion_id: recId,
          recurso_id: r.recurso_id,
          mision_id: misId,
          descontado_de_uso: true,
          cantidad_asignada: r.cantidad,
          creado_en: new Date(),
        })
        .execute();
    }
  }

  console.log("Siembra de eventos de recuperación finalizada con éxito.");
}

async function main() {
  try {
    await sembrarEventosRecuperacion();
    process.exit(0);
  } catch (error) {
    console.error("Error sembrando eventos de recuperación:", error);
    process.exit(1);
  } finally {
    await db.destroy();
  }
}

if (require.main === module) {
  verificarEntornoSeedPermitido(false);
  main();
}

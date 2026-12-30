import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { sql } from "kysely";
import { db } from "../src/lib/db";
import {
  HASH_VALDIVIA_2026,
  resolverRol,
  upsertPersonalSeed,
  upsertUsuarioSeed,
  verificarEntornoSeedPermitido,
} from "./seed/core";

export async function sembrarEventosPrevencion() {
  console.log("Iniciando inserción de eventos de prevención de prueba (H76)...");

  // 1. Obtener cuadrantes territoriales
  const cuadrantes = await db.selectFrom("cuadrante").selectAll().execute();
  const delNorte =
    cuadrantes.find((d) => d.codigo === "CUA_NORTE")?.id ||
    "30000000-0000-4000-8000-000000000001";
  const delSur =
    cuadrantes.find((d) => d.codigo === "CUA_SUR")?.id ||
    "30000000-0000-4000-8000-000000000002";
  const delCosta =
    cuadrantes.find((d) => d.codigo === "CUA_COSTA")?.id ||
    "30000000-0000-4000-8000-000000000003";
  const delCalleCalle =
    cuadrantes.find((d) => d.codigo === "CUA_CALLE_CALLE")?.id ||
    "30000000-0000-4000-8000-000000000004";

  // 2. Obtener usuario creador con rol ENCARGADO o ADMIN (BUG-H76-API-03)
  const usuario = await db
    .selectFrom("usuario as u")
    .innerJoin("rol as r", "r.id", "u.rol_id")
    .select("u.id")
    .where("u.activo", "=", true)
    .where("r.codigo", "in", ["ENCARGADO", "ADMIN"])
    .orderBy(sql`CASE WHEN r.codigo = 'ENCARGADO' THEN 0 ELSE 1 END`, "asc")
    .executeTakeFirst();
  const usuarioId = usuario?.id || "00000000-0000-4000-8000-000000000003";

  // 3. Obtener puntos críticos existentes (si existen de seed:puntos-criticos)
  const puntosCriticos = await db
    .selectFrom("prevencion")
    .select(["id", "codigo"])
    .where("activo", "=", true)
    .where("eliminado_en", "is", null)
    .execute();

  const pcMap = new Map(puntosCriticos.map((pc) => [pc.codigo, pc.id]));

  // 4. Crear recurso a granel propio para prevención (sin comprometer Motobomba Caudal 4" individual)
  const recursoPrevencionId = "e7600000-0000-4000-8000-000000000001";
  await sql`
    INSERT INTO recurso (
      id, nombre, clase, tipo_recurso, es_individual, estado,
      cantidad_inventario, cantidad_en_uso, cantidad_minima,
      latitud, longitud, ubicacion, descripcion, cuadrante_id, creado_por_id,
      creado_en, actualizado_en
    )
    VALUES (
      ${recursoPrevencionId}::uuid,
      'Kit de Contención y Despeje Preventivo',
      'Insumo de Emergencia',
      'Kit Preventivo',
      false,
      'DISPONIBLE',
      40,
      12,
      5,
      -39.8456,
      -73.2389,
      ST_SetSRID(ST_MakePoint(-73.2389, -39.8456), 4326),
      'Insumos preventivos para despeje de sumideros, zanjas y fajas cortafuego (H76)',
      ${delSur}::uuid,
      ${usuarioId}::uuid,
      CURRENT_TIMESTAMP,
      CURRENT_TIMESTAMP
    )
    ON CONFLICT (id) DO UPDATE SET
      nombre = EXCLUDED.nombre,
      clase = EXCLUDED.clase,
      tipo_recurso = EXCLUDED.tipo_recurso,
      es_individual = false,
      estado = 'DISPONIBLE',
      cantidad_inventario = 40,
      cantidad_en_uso = 12,
      cantidad_minima = 5,
      latitud = EXCLUDED.latitud,
      longitud = EXCLUDED.longitud,
      ubicacion = EXCLUDED.ubicacion,
      cuadrante_id = EXCLUDED.cuadrante_id,
      eliminado_en = NULL,
      actualizado_en = CURRENT_TIMESTAMP;
  `.execute(db);

  // 4.1 Patrullas y cuadrilla dedicadas (evita colisiones y doble misión activa con otros seeds)
  const rolPatrullaId = (await resolverRol("PATRULLA_VERIFICADORA")).id;
  const rolDelegadoId = (await resolverRol("DELEGADO_CUADRILLA")).id;

  const patPrev1Uid = await upsertUsuarioSeed({
    id: "d7600000-0000-4000-8000-000000000001",
    rut: "18760001-4",
    nombres: "Felipe",
    apellidos: "Navarro (Prev. Sur-1)",
    email: "patrulla.prev1@valdivia.cl",
    telefono: "+56976000101",
    rolId: rolPatrullaId,
    cuadranteId: delSur,
    passwordHash: HASH_VALDIVIA_2026,
    estadoOperativo: "en_mision",
  });
  const patPrev1Pid = await upsertPersonalSeed({
    id: "a7600000-0000-4000-8000-000000000001",
    usuarioId: patPrev1Uid,
    cuadranteId: delSur,
    cargo: "Inspector Preventivo",
    especialidad: "Inspección de puntos críticos",
    disponibleTerreno: true,
  });

  const patPrev2Uid = await upsertUsuarioSeed({
    id: "d7600000-0000-4000-8000-000000000002",
    rut: "18760002-2",
    nombres: "Valeria",
    apellidos: "Ríos (Prev. Sur-2)",
    email: "patrulla.prev2@valdivia.cl",
    telefono: "+56976000102",
    rolId: rolPatrullaId,
    cuadranteId: delSur,
    passwordHash: HASH_VALDIVIA_2026,
    estadoOperativo: "en_mision",
  });
  const patPrev2Pid = await upsertPersonalSeed({
    id: "a7600000-0000-4000-8000-000000000002",
    usuarioId: patPrev2Uid,
    cuadranteId: delSur,
    cargo: "Inspector Preventivo",
    especialidad: "Mitigación de drenajes urbanos",
    disponibleTerreno: true,
  });

  const delPrevCostaUid = await upsertUsuarioSeed({
    id: "d7600000-0000-4000-8000-000000000003",
    rut: "18760003-0",
    nombres: "Gonzalo",
    apellidos: "Soto (Prev. Costa)",
    email: "delegado.prev.costa@valdivia.cl",
    telefono: "+56976000103",
    rolId: rolDelegadoId,
    cuadranteId: delCosta,
    passwordHash: HASH_VALDIVIA_2026,
    estadoOperativo: "en_mision",
  });
  await upsertPersonalSeed({
    id: "a7600000-0000-4000-8000-000000000003",
    usuarioId: delPrevCostaUid,
    cuadranteId: delCosta,
    cargo: "Delegado de Cuadrilla Preventiva",
    especialidad: "Desmalezado y fajas cortafuego",
    disponibleTerreno: true,
  });

  const patrullaPrev1Id = "f7600000-0000-4000-8000-000000000001";
  const patrullaPrev2Id = "f7600000-0000-4000-8000-000000000002";
  const cuadrillaPrevCostaId = "c7600000-0000-4000-8000-000000000001";

  for (const pv of [
    { id: patrullaPrev1Id, codigo: "PV-PREV-01", nombre: "Patrulla Preventiva Sur-1", uid: patPrev1Uid, pid: patPrev1Pid, lat: -39.8456, lng: -73.2389 },
    { id: patrullaPrev2Id, codigo: "PV-PREV-02", nombre: "Patrulla Preventiva Sur-2", uid: patPrev2Uid, pid: patPrev2Pid, lat: -39.864, lng: -73.2295 },
  ]) {
    await sql`
      INSERT INTO patrulla_verificadora (
        id, codigo, nombre, estado, cuadrante_id, usuario_lider_id,
        latitud, longitud, ubicacion, activo, eliminado_en, creado_en, actualizado_en
      )
      VALUES (
        ${pv.id}::uuid, ${pv.codigo}, ${pv.nombre}, 'EN_PREVENCION', ${delSur}::uuid, ${pv.uid}::uuid,
        ${pv.lat}, ${pv.lng}, ST_SetSRID(ST_MakePoint(${pv.lng}, ${pv.lat}), 4326),
        true, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
      )
      ON CONFLICT (id) DO UPDATE SET
        codigo = EXCLUDED.codigo,
        nombre = EXCLUDED.nombre,
        estado = 'EN_PREVENCION',
        cuadrante_id = EXCLUDED.cuadrante_id,
        usuario_lider_id = EXCLUDED.usuario_lider_id,
        latitud = EXCLUDED.latitud,
        longitud = EXCLUDED.longitud,
        ubicacion = EXCLUDED.ubicacion,
        activo = true,
        eliminado_en = NULL,
        actualizado_en = CURRENT_TIMESTAMP;
    `.execute(db);
    await db.deleteFrom("patrulla_personal").where("patrulla_id", "=", pv.id).execute();
    await db.insertInto("patrulla_personal").values({
      patrulla_id: pv.id,
      personal_id: pv.pid,
      rol_en_patrulla: "LIDER",
    }).execute();
  }

  await sql`
    INSERT INTO cuadrilla (
      id, nombre, estado, cuadrante_id, usuario_delegado_id,
      latitud, longitud, ubicacion, creado_por_id, activo, eliminado_en, creado_en, actualizado_en
    )
    VALUES (
      ${cuadrillaPrevCostaId}::uuid,
      'Cuadrilla Preventiva Costa',
      'EN_MISION',
      ${delCosta}::uuid,
      ${delPrevCostaUid}::uuid,
      -39.851,
      -73.385,
      ST_SetSRID(ST_MakePoint(-73.385, -39.851), 4326),
      ${usuarioId}::uuid,
      true,
      NULL,
      CURRENT_TIMESTAMP,
      CURRENT_TIMESTAMP
    )
    ON CONFLICT (id) DO UPDATE SET
      nombre = EXCLUDED.nombre,
      estado = 'EN_MISION',
      cuadrante_id = EXCLUDED.cuadrante_id,
      usuario_delegado_id = EXCLUDED.usuario_delegado_id,
      latitud = EXCLUDED.latitud,
      longitud = EXCLUDED.longitud,
      ubicacion = EXCLUDED.ubicacion,
      activo = true,
      eliminado_en = NULL,
      actualizado_en = CURRENT_TIMESTAMP;
  `.execute(db);

  const ahoraMs = Date.now();
  const diasAtras = (dias: number) => new Date(ahoraMs - dias * 24 * 60 * 60 * 1000);

  // 5. Eventos de prevención (deja PC-ANG-01 y PC-NIE-03 libres para QA de borrado de puntos críticos)
  const eventosPrueba = [
    {
      id: "81000000-0000-4000-8000-000000000001",
      codigo: "PREV-2026-9001",
      nombre: "Limpieza preventiva de sumideros en Guacamayo",
      descripcion:
        "Despeje de colectores y rejillas de aguas lluvias previo a sistema frontal.",
      prioridad: "ALTA",
      estado: "EN_EJECUCION",
      sector: "Guacamayo",
      direccionTexto: "Pasaje Los Canelos s/n con Av. Simpson",
      puntoCriticoId: pcMap.get("PC-GUA-06") ?? null,
      cuadranteId: delSur,
      latitud: -39.862,
      longitud: -73.231,
      esCompromisoCogrid: true,
      estadoCompromisoCogrid: "PENDIENTE",
      observacionCogrid: "Compromiso acta COGRID comunal — despeje previo a sistema frontal",
      fechaCierre: null as Date | null,
      cerradoPorId: null as string | null,
      observacionesCierre: null as string | null,
      mision: {
        id: "82000000-0000-4000-8000-000000000001",
        codigo: "MIS-PREV-2026-9001",
        estado: "EN_CURSO",
        patrullaId: patrullaPrev1Id,
        cuadrillaId: null as string | null,
        fechaInicio: diasAtras(1) as Date | null,
        fechaCierre: null as Date | null,
      },
      cantidadAsignada: 4,
      cerrada: false,
    },
    {
      id: "81000000-0000-4000-8000-000000000002",
      codigo: "PREV-2026-9002",
      nombre: "Faja cortafuego y desmalezado Camino a Niebla",
      descripcion:
        "Construcción y mantención de faja cortafuego preventiva en ladera boscosa.",
      prioridad: "CRITICA",
      estado: "PLANIFICADA",
      sector: "Sector Costero Norte",
      direccionTexto: "Ruta T-350 km 6",
      puntoCriticoId: null,
      cuadranteId: delCosta,
      latitud: -39.851,
      longitud: -73.385,
      esCompromisoCogrid: false,
      estadoCompromisoCogrid: null,
      observacionCogrid: null,
      fechaCierre: null as Date | null,
      cerradoPorId: null as string | null,
      observacionesCierre: null as string | null,
      mision: {
        id: "82000000-0000-4000-8000-000000000002",
        codigo: "MIS-PREV-2026-9002",
        estado: "DESPACHADA",
        patrullaId: null as string | null,
        cuadrillaId: cuadrillaPrevCostaId,
        fechaInicio: null as Date | null,
        fechaCierre: null as Date | null,
      },
      cantidadAsignada: 4,
      cerrada: false,
    },
    {
      id: "81000000-0000-4000-8000-000000000003",
      codigo: "PREV-2026-9003",
      nombre: "Despeje de colectores en Las Ánimas",
      descripcion:
        "Mantención preventiva de cámaras y sumideros en intersección crítica.",
      prioridad: "MEDIA",
      estado: "COMPLETADA",
      sector: "Las Ánimas",
      direccionTexto: "Calle Sedeño con Bombero Schade",
      puntoCriticoId: pcMap.get("PC-ANIM-04") ?? null,
      cuadranteId: delNorte,
      latitud: -39.8055,
      longitud: -73.2325,
      esCompromisoCogrid: true,
      estadoCompromisoCogrid: "CUMPLIDO",
      observacionCogrid: "Ejecutado y verificado en terreno dentro del plazo acordado en COGRID",
      fechaCierre: diasAtras(3),
      cerradoPorId: usuarioId,
      observacionesCierre: "Sumideros despejados al 100% y verificación fotográfica completada.",
      mision: {
        id: "82000000-0000-4000-8000-000000000003",
        codigo: "MIS-PREV-2026-9003",
        estado: "COMPLETADA",
        patrullaId: patrullaPrev1Id,
        cuadrillaId: null as string | null,
        fechaInicio: diasAtras(4) as Date | null,
        fechaCierre: diasAtras(3) as Date | null,
      },
      cantidadAsignada: 4,
      cerrada: true,
      consumida: 3,
      devuelta: 1,
    },
    {
      id: "81000000-0000-4000-8000-000000000004",
      codigo: "PREV-2026-9004",
      nombre: "Inspección preventiva de ribera en Collico",
      descripcion:
        "Monitoreo de borde fluvial y verificación de defensas ribereñas.",
      prioridad: "MEDIA",
      estado: "CANCELADA",
      sector: "Collico",
      direccionTexto: "Borde Río Calle Calle s/n",
      puntoCriticoId: null,
      cuadranteId: delCalleCalle,
      latitud: -39.8182,
      longitud: -73.212,
      esCompromisoCogrid: true,
      estadoCompromisoCogrid: "NO_CUMPLIDO",
      observacionCogrid: "Reprogramado por crecida de marea en borde fluvial",
      fechaCierre: diasAtras(5),
      cerradoPorId: usuarioId,
      observacionesCierre: "Cancelado por condiciones hidrometeorológicas adversas; se reprograma.",
      mision: {
        id: "82000000-0000-4000-8000-000000000004",
        codigo: "MIS-PREV-2026-9004",
        estado: "CANCELADA",
        patrullaId: patrullaPrev2Id,
        cuadrillaId: null as string | null,
        fechaInicio: diasAtras(5) as Date | null,
        fechaCierre: diasAtras(5) as Date | null,
      },
      cantidadAsignada: 4,
      cerrada: true,
      consumida: 0,
      devuelta: 4,
    },
    {
      id: "81000000-0000-4000-8000-000000000005",
      codigo: "PREV-2026-9005",
      nombre: "Operativo preventivo sin punto crítico catalogado (Guacamayo)",
      descripcion:
        "Limpieza de zanja de evacuación con coordenadas directas de terreno.",
      prioridad: "BAJA",
      estado: "PLANIFICADA",
      sector: "Guacamayo",
      direccionTexto: "Av. Circunvalación Sur altura 2400",
      puntoCriticoId: null,
      cuadranteId: delSur,
      latitud: -39.864,
      longitud: -73.2295,
      esCompromisoCogrid: false,
      estadoCompromisoCogrid: null,
      observacionCogrid: null,
      fechaCierre: null as Date | null,
      cerradoPorId: null as string | null,
      observacionesCierre: null as string | null,
      mision: {
        id: "82000000-0000-4000-8000-000000000005",
        codigo: "MIS-PREV-2026-9005",
        estado: "DESPACHADA",
        patrullaId: patrullaPrev2Id,
        cuadrillaId: null as string | null,
        fechaInicio: null as Date | null,
        fechaCierre: null as Date | null,
      },
      cantidadAsignada: 4,
      cerrada: false,
    },
  ];

  for (const ev of eventosPrueba) {
    const resEv = await sql<{ id: string }>`
      INSERT INTO evento_prevencion (
        id, codigo, nombre, descripcion, prioridad, estado, sector, direccion_texto,
        punto_critico_id, cuadrante_id, latitud, longitud, ubicacion,
        es_compromiso_cogrid, estado_compromiso_cogrid, observacion_cogrid,
        fecha_cierre, cerrado_por_id, observaciones_cierre,
        creado_por_id, activo, eliminado_en, creado_en, actualizado_en
      )
      VALUES (
        ${ev.id},
        ${ev.codigo},
        ${ev.nombre},
        ${ev.descripcion},
        ${ev.prioridad},
        ${ev.estado},
        ${ev.sector},
        ${ev.direccionTexto},
        ${ev.puntoCriticoId},
        ${ev.cuadranteId},
        ${ev.latitud},
        ${ev.longitud},
        ST_SetSRID(ST_MakePoint(${ev.longitud}, ${ev.latitud}), 4326),
        ${ev.esCompromisoCogrid},
        ${ev.estadoCompromisoCogrid},
        ${ev.observacionCogrid},
        ${ev.fechaCierre},
        ${ev.cerradoPorId},
        ${ev.observacionesCierre},
        ${usuarioId},
        true,
        NULL,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      )
      ON CONFLICT (codigo) DO UPDATE SET
        nombre = EXCLUDED.nombre,
        descripcion = EXCLUDED.descripcion,
        prioridad = EXCLUDED.prioridad,
        estado = EXCLUDED.estado,
        sector = EXCLUDED.sector,
        direccion_texto = EXCLUDED.direccion_texto,
        punto_critico_id = EXCLUDED.punto_critico_id,
        cuadrante_id = EXCLUDED.cuadrante_id,
        latitud = EXCLUDED.latitud,
        longitud = EXCLUDED.longitud,
        ubicacion = EXCLUDED.ubicacion,
        es_compromiso_cogrid = EXCLUDED.es_compromiso_cogrid,
        estado_compromiso_cogrid = EXCLUDED.estado_compromiso_cogrid,
        observacion_cogrid = EXCLUDED.observacion_cogrid,
        fecha_cierre = EXCLUDED.fecha_cierre,
        cerrado_por_id = EXCLUDED.cerrado_por_id,
        observaciones_cierre = EXCLUDED.observaciones_cierre,
        activo = true,
        eliminado_en = NULL,
        actualizado_en = CURRENT_TIMESTAMP
      RETURNING id;
    `.execute(db);

    const eventoIdReal = resEv.rows[0]?.id ?? ev.id;

    const resMis = await sql<{ id: string }>`
      INSERT INTO mision (
        id, codigo, titulo, descripcion, tipo_mision, estado, prioridad,
        evento_prevencion_id, prevencion_id, patrulla_id, cuadrilla_id,
        encargado_id, creado_por_id, fecha_inicio, fecha_cierre, creado_en, actualizado_en
      )
      VALUES (
        ${ev.mision.id},
        ${ev.mision.codigo},
        ${ev.nombre},
        ${ev.descripcion},
        'PREVENCION',
        ${ev.mision.estado},
        ${ev.prioridad},
        ${eventoIdReal},
        ${ev.puntoCriticoId},
        ${ev.mision.patrullaId},
        ${ev.mision.cuadrillaId},
        ${usuarioId},
        ${usuarioId},
        ${ev.mision.fechaInicio},
        ${ev.mision.fechaCierre},
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      )
      ON CONFLICT (codigo) DO UPDATE SET
        titulo = EXCLUDED.titulo,
        descripcion = EXCLUDED.descripcion,
        prioridad = EXCLUDED.prioridad,
        estado = EXCLUDED.estado,
        evento_prevencion_id = EXCLUDED.evento_prevencion_id,
        prevencion_id = EXCLUDED.prevencion_id,
        patrulla_id = EXCLUDED.patrulla_id,
        cuadrilla_id = EXCLUDED.cuadrilla_id,
        fecha_inicio = EXCLUDED.fecha_inicio,
        fecha_cierre = EXCLUDED.fecha_cierre,
        actualizado_en = CURRENT_TIMESTAMP
      RETURNING id;
    `.execute(db);

    const misionIdReal = resMis.rows[0]?.id ?? ev.mision.id;

    await db
      .deleteFrom("evento_prevencion_recurso")
      .where("evento_prevencion_id", "=", eventoIdReal)
      .execute();

    await db
      .insertInto("evento_prevencion_recurso")
      .values({
        evento_prevencion_id: eventoIdReal,
        recurso_id: recursoPrevencionId,
        mision_id: misionIdReal,
        cantidad_asignada: ev.cantidadAsignada,
        cantidad_consumida: ev.cerrada ? (ev.consumida ?? 0) : null,
        cantidad_devuelta: ev.cerrada ? (ev.devuelta ?? 0) : null,
        devuelto_en: ev.cerrada ? ev.fechaCierre : null,
      })
      .execute();
  }

  console.log(
    `✅ ${eventosPrueba.length} eventos de prevención de prueba sembrados correctamente.`
  );
}

if (require.main === module) {
  verificarEntornoSeedPermitido(false);
  sembrarEventosPrevencion()
    .then(async () => {
      await db.destroy();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Error al sembrar eventos de prevención:", err);
      await db.destroy();
      process.exit(1);
    });
}

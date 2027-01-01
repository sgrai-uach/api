import {
  db,
  sql,
  resolverCuadrante,
  resolverUsuario,
  verificarEntornoSeedPermitido,
} from "./core";

const IDS = {
  recursoGenerador: "95000000-0000-4000-8000-000000000001",
  solPendiente: "95000000-0000-4000-8000-000000000011",
  solAprobada: "95000000-0000-4000-8000-000000000012",
  solRechazada: "95000000-0000-4000-8000-000000000013",
  asigTemporal: "95000000-0000-4000-8000-000000000101",
  notifEncargado: "95000000-0000-4000-8000-000000000201",
  notifLiderSur: "95000000-0000-4000-8000-000000000202",
  notifLiderCalle: "95000000-0000-4000-8000-000000000203",
} as const;

/**
 * Siembra datos base coherentes para el módulo de Solicitudes de Apoyo
 * inter-cuadrante, asignaciones temporales y notificaciones (Migración 095).
 */
export async function sembrarSolicitudesApoyo(): Promise<void> {
  console.log("🤝 Sembrando solicitudes de apoyo inter-cuadrante y notificaciones (095)...");

  const [
    delNorte,
    delSur,
    delCosta,
    delCalleCalle,
    admin,
    encargado,
    liderNorte,
    liderSur,
    liderCosta,
    liderCalle,
  ] = await Promise.all([
    resolverCuadrante("CUA_NORTE"),
    resolverCuadrante("CUA_SUR"),
    resolverCuadrante("CUA_COSTA"),
    resolverCuadrante("CUA_CALLE_CALLE"),
    resolverUsuario("admin@valdivia.cl"),
    resolverUsuario("encargado@valdivia.cl"),
    resolverUsuario("lider.norte@valdivia.cl"),
    resolverUsuario("lider.sur@valdivia.cl"),
    resolverUsuario("lider.costa@valdivia.cl"),
    resolverUsuario("lider.callecalle@valdivia.cl"),
  ]);

  // 1. Recurso cedente propio en Cuadrante Calle Calle (1 de 4 prestado temporalmente)
  await sql`
    INSERT INTO recurso (
      id, nombre, clase, tipo_recurso, es_individual, estado,
      cantidad_inventario, cantidad_en_uso, cantidad_minima,
      latitud, longitud, ubicacion, descripcion, cuadrante_id, creado_por_id,
      creado_en, actualizado_en
    )
    VALUES (
      ${IDS.recursoGenerador}::uuid,
      'Generador Eléctrico Portátil 10kVA',
      'Maquinaria',
      'Generador Eléctrico',
      false,
      'DISPONIBLE',
      4,
      1,
      1,
      -39.8180,
      -73.2140,
      ST_SetSRID(ST_MakePoint(-73.2140, -39.8180), 4326),
      'Generador de respaldo para emergencias con corte de suministro (disponible para apoyo inter-cuadrante)',
      ${delCalleCalle.id}::uuid,
      ${admin.id}::uuid,
      CURRENT_TIMESTAMP,
      CURRENT_TIMESTAMP
    )
    ON CONFLICT (id) DO UPDATE SET
      nombre = EXCLUDED.nombre,
      clase = EXCLUDED.clase,
      tipo_recurso = EXCLUDED.tipo_recurso,
      es_individual = false,
      estado = 'DISPONIBLE',
      cantidad_inventario = 4,
      cantidad_en_uso = 1,
      cantidad_minima = 1,
      latitud = EXCLUDED.latitud,
      longitud = EXCLUDED.longitud,
      ubicacion = EXCLUDED.ubicacion,
      cuadrante_id = EXCLUDED.cuadrante_id,
      eliminado_en = NULL,
      actualizado_en = CURRENT_TIMESTAMP;
  `.execute(db);

  // Resolver incidentes base (de seed-estados-incidentes / seed-kanban)
  const [incNorte, incSur, incCosta] = await Promise.all([
    db.selectFrom("incidente").select("id").where("id", "=", "a1e10000-0000-4000-8000-000000000021").executeTakeFirst(),
    db.selectFrom("incidente").select("id").where("id", "=", "a1e10000-0000-4000-8000-000000000022").executeTakeFirst(),
    db.selectFrom("incidente").select("id").where("id", "=", "a1e10000-0000-4000-8000-000000000003").executeTakeFirst(),
  ]);

  if (!incNorte || !incSur || !incCosta) {
    console.warn("   ⚠️ Faltan incidentes base EST para vincular solicitudes de apoyo; omitiendo inserción.");
    return;
  }

  // 2. Tres solicitudes de apoyo (PENDIENTE, APROBADA, RECHAZADA)
  await sql`
    INSERT INTO solicitud_apoyo_recurso (
      id, codigo, incidente_id, cuadrante_solicitante_id, solicitado_por_id,
      clase_recurso, tipo_recurso, cantidad_solicitada, urgencia, duracion_estimada_horas,
      justificacion, estado, resuelto_por_id, resuelto_en, motivo_rechazo,
      creado_en, actualizado_en
    )
    VALUES
      (
        ${IDS.solPendiente}::uuid,
        'SOL-2026-0001',
        ${incNorte.id}::uuid,
        ${delNorte.id}::uuid,
        ${liderNorte.id}::uuid,
        'Maquinaria',
        'Motobomba',
        1,
        'ALTA',
        6,
        'Se requiere motobomba adicional para evacuación rápida de colector obstruido en Las Ánimas.',
        'PENDIENTE',
        NULL,
        NULL,
        NULL,
        CURRENT_TIMESTAMP - interval '30 minutes',
        CURRENT_TIMESTAMP - interval '30 minutes'
      ),
      (
        ${IDS.solAprobada}::uuid,
        'SOL-2026-0002',
        ${incSur.id}::uuid,
        ${delSur.id}::uuid,
        ${liderSur.id}::uuid,
        'Maquinaria',
        'Generador Eléctrico',
        1,
        'CRITICA',
        8,
        'Apoyo de energía portátil para faena nocturna de despeje de árbol en Av. Circunvalación Sur.',
        'APROBADA',
        ${encargado.id}::uuid,
        CURRENT_TIMESTAMP - interval '20 minutes',
        NULL,
        CURRENT_TIMESTAMP - interval '45 minutes',
        CURRENT_TIMESTAMP - interval '20 minutes'
      ),
      (
        ${IDS.solRechazada}::uuid,
        'SOL-2026-0003',
        ${incCosta.id}::uuid,
        ${delCosta.id}::uuid,
        ${liderCosta.id}::uuid,
        'Maquinaria',
        'Retroexcavadora',
        1,
        'MEDIA',
        12,
        'Despeje preventivo de material en berma de camino costero ruta T-350.',
        'RECHAZADA',
        ${encargado.id}::uuid,
        CURRENT_TIMESTAMP - interval '15 minutes',
        'Stock de retroexcavadoras comprometido en emergencia crítica prioritaria; reevaluar en 4 horas.',
        CURRENT_TIMESTAMP - interval '1 hour',
        CURRENT_TIMESTAMP - interval '15 minutes'
      )
    ON CONFLICT (id) DO UPDATE SET
      incidente_id = EXCLUDED.incidente_id,
      cuadrante_solicitante_id = EXCLUDED.cuadrante_solicitante_id,
      solicitado_por_id = EXCLUDED.solicitado_por_id,
      clase_recurso = EXCLUDED.clase_recurso,
      tipo_recurso = EXCLUDED.tipo_recurso,
      cantidad_solicitada = EXCLUDED.cantidad_solicitada,
      urgencia = EXCLUDED.urgencia,
      duracion_estimada_horas = EXCLUDED.duracion_estimada_horas,
      justificacion = EXCLUDED.justificacion,
      estado = EXCLUDED.estado,
      resuelto_por_id = EXCLUDED.resuelto_por_id,
      resuelto_en = EXCLUDED.resuelto_en,
      motivo_rechazo = EXCLUDED.motivo_rechazo,
      actualizado_en = EXCLUDED.actualizado_en;
  `.execute(db);

  // 3. Asignación temporal ACTIVA asociada a SOL-2026-0002
  await sql`
    INSERT INTO asignacion_temporal_recurso (
      id, solicitud_apoyo_id, recurso_id, incidente_id,
      cuadrante_origen_id, cuadrante_destino_id, es_consumible,
      cantidad_asignada, cantidad_en_cuadrilla, cantidad_consumida, cantidad_devuelta,
      estado, asignado_por_id, asignado_en, fecha_estimada_retorno
    )
    VALUES (
      ${IDS.asigTemporal}::uuid,
      ${IDS.solAprobada}::uuid,
      ${IDS.recursoGenerador}::uuid,
      ${incSur.id}::uuid,
      ${delCalleCalle.id}::uuid,
      ${delSur.id}::uuid,
      false,
      1,
      0,
      0,
      0,
      'ACTIVA',
      ${encargado.id}::uuid,
      CURRENT_TIMESTAMP - interval '20 minutes',
      CURRENT_TIMESTAMP + interval '8 hours'
    )
    ON CONFLICT (id) DO UPDATE SET
      estado = 'ACTIVA',
      cantidad_asignada = 1,
      cantidad_en_cuadrilla = 0,
      cantidad_consumida = 0,
      cantidad_devuelta = 0,
      devuelto_en = NULL,
      devuelto_por_id = NULL,
      fecha_estimada_retorno = EXCLUDED.fecha_estimada_retorno;
  `.execute(db);

  // 4. Notificaciones operativas persistentes (roles Web)
  await sql`
    INSERT INTO notificacion_operativa (
      id, usuario_destino_id, cuadrante_id, tipo, titulo, mensaje,
      entidad_tipo, entidad_id, metadatos, leida, creado_en
    )
    VALUES
      (
        ${IDS.notifEncargado}::uuid,
        ${encargado.id}::uuid,
        ${delNorte.id}::uuid,
        'SOLICITUD_APOYO_CREADA',
        'Nueva solicitud de apoyo SOL-2026-0001',
        'El Líder de Cuadrante Norte solicitó 1 Motobomba (urgencia ALTA) para INC-EST-0021.',
        'solicitud_apoyo_recurso',
        ${IDS.solPendiente}::uuid,
        '{"origenSeed":"solicitudes-apoyo","codigo":"SOL-2026-0001"}'::jsonb,
        false,
        CURRENT_TIMESTAMP - interval '30 minutes'
      ),
      (
        ${IDS.notifLiderSur}::uuid,
        ${liderSur.id}::uuid,
        ${delSur.id}::uuid,
        'SOLICITUD_APOYO_APROBADA',
        'Solicitud SOL-2026-0002 aprobada',
        'Se asignó temporalmente 1 Generador Eléctrico Portátil 10kVA desde Cuadrante Calle Calle.',
        'solicitud_apoyo_recurso',
        ${IDS.solAprobada}::uuid,
        '{"origenSeed":"solicitudes-apoyo","codigo":"SOL-2026-0002"}'::jsonb,
        false,
        CURRENT_TIMESTAMP - interval '20 minutes'
      ),
      (
        ${IDS.notifLiderCalle}::uuid,
        ${liderCalle.id}::uuid,
        ${delCalleCalle.id}::uuid,
        'RECURSO_PRESTADO_SALIENTE',
        'Préstamo temporal de Generador Eléctrico 10kVA',
        '1 unidad del Generador Eléctrico Portátil 10kVA fue asignada temporalmente a Cuadrante Sur (SOL-2026-0002).',
        'asignacion_temporal_recurso',
        ${IDS.asigTemporal}::uuid,
        '{"origenSeed":"solicitudes-apoyo","codigo":"SOL-2026-0002"}'::jsonb,
        false,
        CURRENT_TIMESTAMP - interval '20 minutes'
      )
    ON CONFLICT (id) DO UPDATE SET
      usuario_destino_id = EXCLUDED.usuario_destino_id,
      cuadrante_id = EXCLUDED.cuadrante_id,
      tipo = EXCLUDED.tipo,
      titulo = EXCLUDED.titulo,
      mensaje = EXCLUDED.mensaje,
      leida = false,
      creado_en = EXCLUDED.creado_en;
  `.execute(db);

  // 5. Notificaciones de misión idempotentes para las misiones activas base
  const misionesActivas = await db
    .selectFrom("mision")
    .select(["id", "codigo", "patrulla_id", "cuadrilla_id", "estado"])
    .where("codigo", "in", [
      "MIS-2026-0001",
      "MIS-2026-0002",
      "MIS-2026-0003",
      "MIS-EST-0001",
      "MIS-EST-0002",
    ])
    .execute();

  for (const m of misionesActivas) {
    if (!m.patrulla_id && !m.cuadrilla_id) continue;
    const existente = await db
      .selectFrom("notificaciones_mision")
      .select("id")
      .where("mision_id", "=", m.id)
      .executeTakeFirst();
    if (!existente) {
      await db
        .insertInto("notificaciones_mision")
        .values({
          mision_id: m.id,
          patrulla_id: m.patrulla_id,
          cuadrilla_id: m.cuadrilla_id,
          estado: m.estado === "EN_CURSO" ? "LEIDA" : "ENVIADA",
          intentos_envio: 1,
          enviada_at: new Date(Date.now() - 25 * 60 * 1000),
          recibida_at: m.estado === "EN_CURSO" ? new Date(Date.now() - 24 * 60 * 1000) : null,
          leida_at: m.estado === "EN_CURSO" ? new Date(Date.now() - 23 * 60 * 1000) : null,
        })
        .execute();
    }
  }

  console.log("   ✅ Solicitudes de apoyo, asignación temporal y notificaciones sembradas.");
}

if (require.main === module) {
  verificarEntornoSeedPermitido(false);
  sembrarSolicitudesApoyo()
    .then(async () => {
      await db.destroy();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("❌ Error en seed solicitudes-apoyo:", err);
      await db.destroy();
      process.exit(1);
    });
}

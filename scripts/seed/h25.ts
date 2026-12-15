import {
  HASH_VALDIVIA_2026,
  db,
  sql,
  resolverDelegacion,
  resolverFuenteIncidente,
  resolverRol,
  resolverTipoIncidente,
  resolverUsuario,
  upsertUsuarioSeed,
} from "./core";

/**
 * Fixture de datos QA para HU-25 — Asignar asistencia social post-incidente resuelto.
 *
 * El módulo es idempotente y resetea el escenario antes de sembrarlo:
 *   1. Dos profesionales ASISTENTE_SOCIAL disponibles, uno en descanso y uno inactivo.
 *   2. INC-2026-0006 restaurado a RESUELTO y sin evento social activo, para repetir
 *      el happy path de derivación desde el Centro de Mando.
 *   3. Caso PENDIENTE independiente para probar la asignación directa (H31).
 *   4. Incidente RESUELTO con evento social PENDIENTE para validar el banner
 *      "FIBE Pendiente" y la asignación desde la tarjeta/drawer.
 *   5. Incidentes no elegibles (EN_ATENCION y RESUELTO sin afectación).
 *
 * Uso:
 *   npm run seed:h25
 *   npm run seed -- --only=h25
 *
 * Credenciales institucionales de desarrollo: Valdivia2026!
 */

const INCIDENTE_HAPPY_PATH_ID = "a1000000-0000-4000-8000-000000000006";

const IDS = {
  asistentes: {
    claudia: "00000000-0000-4000-8000-000000000019",
    marcos: "00000000-0000-4000-8000-000000000020",
    descanso: "00000000-0000-4000-8000-000000000021",
    inactivo: "00000000-0000-4000-8000-000000000022",
  },
  informantes: {
    pendiente: "b2500000-0000-4000-8000-000000000001",
    enAtencion: "b2500000-0000-4000-8000-000000000002",
    sinAfectacion: "b2500000-0000-4000-8000-000000000003",
  },
  incidentes: {
    pendiente: "a2500000-0000-4000-8000-000000000002",
    enAtencion: "a2500000-0000-4000-8000-000000000003",
    sinAfectacion: "a2500000-0000-4000-8000-000000000004",
  },
  eventos: {
    pendienteIndependiente: "a2500000-0000-4000-8000-000000000011",
    pendienteVinculado: "a2500000-0000-4000-8000-000000000012",
  },
} as const;

async function limpiarFixtureH25(): Promise<void> {
  // Elimina la bitácora de derivación asociada al happy path y a los incidentes fixture.
  await sql`
    DELETE FROM mision_hito
    WHERE hito = 'DERIVACION_ASISTENCIA_SOCIAL'
      AND mision_id IN (
        SELECT id
        FROM mision
        WHERE incidente_id IN (
          ${INCIDENTE_HAPPY_PATH_ID}::uuid,
          ${IDS.incidentes.pendiente}::uuid,
          ${IDS.incidentes.enAtencion}::uuid,
          ${IDS.incidentes.sinAfectacion}::uuid
        )
      )
  `.execute(db);

  // Elimina eventos previos del happy path y de los fixtures para restaurar el escenario.
  await sql`
    DELETE FROM evento_asistencia_social
    WHERE incidente_id IN (
      ${INCIDENTE_HAPPY_PATH_ID}::uuid,
      ${IDS.incidentes.pendiente}::uuid,
      ${IDS.incidentes.enAtencion}::uuid,
      ${IDS.incidentes.sinAfectacion}::uuid
    )
    OR codigo IN ('AS-QA-H25-01', 'AS-QA-H25-02')
  `.execute(db);

  // Restaura el incidente canónico del QA de HU-25.
  await sql`
    UPDATE incidente
    SET estado = 'RESUELTO',
        requiere_asistencia_social = true,
        actualizado_en = CURRENT_TIMESTAMP
    WHERE id = ${INCIDENTE_HAPPY_PATH_ID}::uuid
  `.execute(db);
}

export async function sembrarFixtureH25(): Promise<void> {
  console.log("Iniciando fixture de pruebas HU-25 (asignar asistencia social post-incidente)...");

  const [delegacion, rolAsistenteSocial, admin, encargado, tipoIncidente, fuente] =
    await Promise.all([
      resolverDelegacion("DEL_SUR"),
      resolverRol("ASISTENTE_SOCIAL"),
      resolverUsuario("admin@valdivia.cl"),
      resolverUsuario("encargado@valdivia.cl"),
      resolverTipoIncidente("inundac", "anegam"),
      resolverFuenteIncidente("CHATBOT"),
    ]);

  await limpiarFixtureH25();
  console.log("Fixture H25 anterior limpiado y estado de incidentes restaurado.");

  // 1. Profesionales del área social: dos disponibles y dos no elegibles.
  const claudiaId = await upsertUsuarioSeed({
    id: IDS.asistentes.claudia,
    rut: "17.444.555-6",
    nombres: "Claudia",
    apellidos: "Rojas Vidal",
    email: "asistente.social@valdivia.cl",
    rolId: rolAsistenteSocial.id,
    delegacionId: delegacion.id,
    passwordHash: HASH_VALDIVIA_2026,
    activo: true,
    estadoOperativo: "disponible",
  });

  const marcosId = await upsertUsuarioSeed({
    id: IDS.asistentes.marcos,
    rut: "20.020.002-2",
    nombres: "Marcos",
    apellidos: "Araya Muñoz",
    email: "marcos.araya@valdivia.cl",
    rolId: rolAsistenteSocial.id,
    delegacionId: delegacion.id,
    passwordHash: HASH_VALDIVIA_2026,
    activo: true,
    estadoOperativo: "disponible",
  });

  await upsertUsuarioSeed({
    id: IDS.asistentes.descanso,
    rut: "20.021.003-3",
    nombres: "Paula",
    apellidos: "Descanso Pérez",
    email: "profesional.descanso@valdivia.cl",
    rolId: rolAsistenteSocial.id,
    delegacionId: delegacion.id,
    passwordHash: HASH_VALDIVIA_2026,
    activo: true,
    estadoOperativo: "descanso",
  });

  await upsertUsuarioSeed({
    id: IDS.asistentes.inactivo,
    rut: "20.022.004-4",
    nombres: "Iván",
    apellidos: "Inactivo Rojas",
    email: "profesional.inactivo@valdivia.cl",
    rolId: rolAsistenteSocial.id,
    delegacionId: delegacion.id,
    passwordHash: HASH_VALDIVIA_2026,
    activo: false,
    estadoOperativo: "inactivo",
  });

  // 2. Informantes propios del fixture para no depender de otros seeds.
  await sql`
    INSERT INTO informante (id, rut, nombre, telefono)
    VALUES
      (${IDS.informantes.pendiente}::uuid, '19.250.001-1', 'María Rodríguez Soto', '+56925000001'),
      (${IDS.informantes.enAtencion}::uuid, '19.250.002-2', 'Carlos Muñoz Silva', '+56925000002'),
      (${IDS.informantes.sinAfectacion}::uuid, '19.250.003-3', 'Ana Valenzuela Morales', '+56925000003')
    ON CONFLICT (id) DO UPDATE SET
      rut = EXCLUDED.rut,
      nombre = EXCLUDED.nombre,
      telefono = EXCLUDED.telefono
  `.execute(db);

  // 3. Incidentes fixture: uno con evento pendiente, uno en atención y uno sin afectación.
  await sql`
    INSERT INTO incidente (
      id, codigo, codigo_seguimiento, informante_id, tipo_incidente_id,
      delegacion_id, fuente_incidente_id, tipo_afectacion, descripcion,
      direccion_texto, latitud, longitud, ubicacion, estado, prioridad,
      requiere_asistencia_social, fuente_origen, creado_por_id, encargado_id,
      creado_en, actualizado_en
    )
    VALUES
      (
        ${IDS.incidentes.pendiente}::uuid,
        'INC-QA-H25-02',
        '25000002',
        ${IDS.informantes.pendiente}::uuid,
        ${tipoIncidente.id}::uuid,
        ${delegacion.id}::uuid,
        ${fuente.id}::uuid,
        'Inundación',
        'Incidente resuelto con marca social y evento de asistencia pendiente de asignación.',
        'Pasaje Los Canelos 145, Guacamayo, Valdivia',
        -39.8456,
        -73.2389,
        ST_SetSRID(ST_MakePoint(-73.2389, -39.8456), 4326),
        'RESUELTO',
        'ALTA',
        true,
        'CHATBOT',
        ${admin.id}::uuid,
        ${encargado.id}::uuid,
        CURRENT_TIMESTAMP - interval '45 minutes',
        CURRENT_TIMESTAMP - interval '15 minutes'
      ),
      (
        ${IDS.incidentes.enAtencion}::uuid,
        'INC-QA-H25-03',
        '25000003',
        ${IDS.informantes.enAtencion}::uuid,
        ${tipoIncidente.id}::uuid,
        ${delegacion.id}::uuid,
        ${fuente.id}::uuid,
        'Inundación',
        'Incidente aún en atención; no debe permitir derivación a Asistencia Social.',
        'Av. Francia 520, Valdivia',
        -39.8275,
        -73.2405,
        ST_SetSRID(ST_MakePoint(-73.2405, -39.8275), 4326),
        'EN_ATENCION',
        'MEDIA',
        true,
        'CHATBOT',
        ${admin.id}::uuid,
        ${encargado.id}::uuid,
        CURRENT_TIMESTAMP - interval '2 hours',
        CURRENT_TIMESTAMP - interval '30 minutes'
      ),
      (
        ${IDS.incidentes.sinAfectacion}::uuid,
        'INC-QA-H25-04',
        '25000004',
        ${IDS.informantes.sinAfectacion}::uuid,
        ${tipoIncidente.id}::uuid,
        ${delegacion.id}::uuid,
        ${fuente.id}::uuid,
        'Inundación',
        'Incidente resuelto sin personas afectadas ni marca de requerimiento social.',
        'Calle Baquedano 890, Valdivia',
        -39.821,
        -73.245,
        ST_SetSRID(ST_MakePoint(-73.245, -39.821), 4326),
        'RESUELTO',
        'BAJA',
        false,
        'CHATBOT',
        ${admin.id}::uuid,
        ${encargado.id}::uuid,
        CURRENT_TIMESTAMP - interval '3 hours',
        CURRENT_TIMESTAMP - interval '1 hour'
      )
    ON CONFLICT (id) DO UPDATE SET
      codigo = EXCLUDED.codigo,
      informante_id = EXCLUDED.informante_id,
      tipo_incidente_id = EXCLUDED.tipo_incidente_id,
      delegacion_id = EXCLUDED.delegacion_id,
      fuente_incidente_id = EXCLUDED.fuente_incidente_id,
      tipo_afectacion = EXCLUDED.tipo_afectacion,
      descripcion = EXCLUDED.descripcion,
      direccion_texto = EXCLUDED.direccion_texto,
      latitud = EXCLUDED.latitud,
      longitud = EXCLUDED.longitud,
      ubicacion = EXCLUDED.ubicacion,
      estado = EXCLUDED.estado,
      prioridad = EXCLUDED.prioridad,
      requiere_asistencia_social = EXCLUDED.requiere_asistencia_social,
      fuente_origen = EXCLUDED.fuente_origen,
      actualizado_en = CURRENT_TIMESTAMP
  `.execute(db);

  // 4. Caso PENDIENTE independiente (H31) y evento PENDIENTE vinculado a INC-QA-H25-02.
  await sql`
    INSERT INTO evento_asistencia_social (
      id, codigo, descripcion, tipo_afectacion, personas_afectadas,
      familias_afectadas, direccion_texto, latitud, longitud, ubicacion,
      contacto_nombre, contacto_telefono, contacto_rut, prioridad, estado,
      incidente_id, delegacion_id, asistente_social_id, creado_por_id,
      creado_en, actualizado_en
    )
    VALUES
      (
        ${IDS.eventos.pendienteIndependiente}::uuid,
        'AS-QA-H25-01',
        'Caso social excepcional pendiente de asignación de Asistente Social (H31).',
        'VIVIENDA_ANEGADA',
        3,
        1,
        'Calle Los Alerces 1420, Valdivia',
        -39.8234,
        -73.2189,
        ST_SetSRID(ST_MakePoint(-73.2189, -39.8234), 4326),
        'María González',
        '+56912345678',
        '12.345.678-9',
        'ALTA',
        'PENDIENTE',
        NULL,
        ${delegacion.id}::uuid,
        NULL,
        ${encargado.id}::uuid,
        CURRENT_TIMESTAMP - interval '30 minutes',
        CURRENT_TIMESTAMP - interval '30 minutes'
      ),
      (
        ${IDS.eventos.pendienteVinculado}::uuid,
        'AS-QA-H25-02',
        'Evento social pendiente vinculado a INC-QA-H25-02 para validar el banner FIBE Pendiente.',
        'VIVIENDA_ANEGADA',
        2,
        1,
        'Pasaje Los Canelos 145, Guacamayo, Valdivia',
        -39.8456,
        -73.2389,
        ST_SetSRID(ST_MakePoint(-73.2389, -39.8456), 4326),
        'María Rodríguez Soto',
        '+56925000001',
        '19.250.001-1',
        'ALTA',
        'PENDIENTE',
        ${IDS.incidentes.pendiente}::uuid,
        ${delegacion.id}::uuid,
        NULL,
        ${encargado.id}::uuid,
        CURRENT_TIMESTAMP - interval '15 minutes',
        CURRENT_TIMESTAMP - interval '15 minutes'
      )
    ON CONFLICT (id) DO UPDATE SET
      descripcion = EXCLUDED.descripcion,
      tipo_afectacion = EXCLUDED.tipo_afectacion,
      personas_afectadas = EXCLUDED.personas_afectadas,
      familias_afectadas = EXCLUDED.familias_afectadas,
      direccion_texto = EXCLUDED.direccion_texto,
      latitud = EXCLUDED.latitud,
      longitud = EXCLUDED.longitud,
      ubicacion = EXCLUDED.ubicacion,
      contacto_nombre = EXCLUDED.contacto_nombre,
      contacto_telefono = EXCLUDED.contacto_telefono,
      contacto_rut = EXCLUDED.contacto_rut,
      prioridad = EXCLUDED.prioridad,
      estado = EXCLUDED.estado,
      incidente_id = EXCLUDED.incidente_id,
      delegacion_id = EXCLUDED.delegacion_id,
      asistente_social_id = NULL,
      actualizado_en = CURRENT_TIMESTAMP
  `.execute(db);

  console.log("");
  console.log("✔ Fixture HU-25 sembrado correctamente.");
  console.log("  Login Encargado : encargado@valdivia.cl / Valdivia2026!");
  console.log("  Login Admin     : admin@valdivia.cl / Valdivia2026!");
  console.log(`  Happy path      : INC-2026-0006 restaurado a RESUELTO sin evento social.`);
  console.log(`  Caso PENDIENTE  : AS-QA-H25-01 (${IDS.eventos.pendienteIndependiente}).`);
  console.log(`  Evento pendiente vinculado: AS-QA-H25-02 -> INC-QA-H25-02 (${IDS.eventos.pendienteVinculado}).`);
  console.log(`  Asistentes disponibles: Claudia Rojas (${claudiaId}) y Marcos Araya (${marcosId}).`);
  console.log("  No elegibles    : INC-QA-H25-03 (EN_ATENCION) e INC-QA-H25-04 (sin afectación).");
  console.log("");
}

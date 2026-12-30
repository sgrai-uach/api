import { db } from "./index";
import { sql } from "kysely";
import { HASH_VALDIVIA_2026, upsertUsuarioSeed } from "../../../scripts/seed/core";
import { calcularPrioridadBaseGrupoFamiliar } from "../../modules/incidentes/prioridad-base.utils";

export async function sembrarDatosKanban() {
  console.log("Iniciando inserción de datos de prueba para el Tablero Kanban...");

  // 1. Obtener IDs de cuadrantes maestras (por código oficial o coincidencia parcial de nombre)
  const cuadrantes = await db.selectFrom("cuadrante").selectAll().execute();
  const delNorte = cuadrantes.find((d) => d.codigo === "CUA_NORTE" || d.nombre.includes("Norte"))?.id;
  const delSur = cuadrantes.find((d) => d.codigo === "CUA_SUR" || d.nombre.includes("Sur"))?.id;
  const delCosta = cuadrantes.find((d) => d.codigo === "CUA_COSTA" || d.nombre.includes("Costa"))?.id;
  const delCalleCalle = cuadrantes.find((d) => d.codigo === "CUA_CALLE_CALLE" || d.nombre.includes("Calle Calle"))?.id;

  // 2. Obtener IDs de tipos de incidente
  const tipos = await db.selectFrom("tipo_incidente").selectAll().execute();
  const tipoInundacion =
    tipos.find((t) => t.nombre === "Inundación")?.id ??
    tipos.find((t) => t.nombre.toLowerCase().includes("inundac"))?.id;
  const tipoArbol =
    tipos.find((t) => t.nombre === "Caída de árbol")?.id ??
    tipos.find((t) => t.nombre.toLowerCase().includes("árbol") || t.nombre.toLowerCase().includes("arbol"))?.id;
  const tipoDeslizamiento =
    tipos.find((t) => t.nombre === "Deslizamiento de tierra")?.id ??
    tipos.find((t) => t.nombre.toLowerCase().includes("deslizam"))?.id;
  const tipoAnegamiento =
    tipos.find((t) => t.nombre === "Anegamiento de calzada")?.id ??
    tipos.find((t) => t.nombre.toLowerCase().includes("anegam"))?.id;
  const tipoOtro =
    tipos.find((t) => t.nombre === "Otro")?.id ??
    tipos.find((t) => t.nombre.toLowerCase().includes("otro"))?.id;

  // 3. Obtener IDs de fuentes
  const fuentes = await db.selectFrom("fuente_incidente").selectAll().execute();
  const fuenteChatbot = fuentes.find((f) => f.nombre === "CHATBOT")?.id;
  const fuenteLlamada = fuentes.find((f) => f.nombre === "LLAMADA_TELEFONICA")?.id;
  const fuenteTerreno = fuentes.find((f) => f.nombre === "FUNCIONARIO_TERRENO")?.id;

  // 4. Usuario Administrador y Encargado
  const usuarioAdmin = await db
    .selectFrom("usuario")
    .where("email", "=", "admin@valdivia.cl")
    .selectAll()
    .executeTakeFirst();
  const adminId = usuarioAdmin?.id ?? "00000000-0000-4000-8000-000000000001";

  const usuarioEncargado = await db
    .selectFrom("usuario")
    .where("email", "=", "encargado@valdivia.cl")
    .selectAll()
    .executeTakeFirst();
  const encargadoId = usuarioEncargado?.id ?? "00000000-0000-4000-8000-000000000003";

  // 4.1 Rol brigadista y delegado
  const rolBrigadista = await db
    .selectFrom("rol")
    .select("id")
    .where("codigo", "=", "BRIGADISTA")
    .executeTakeFirst();
  const rolBrigadistaId =
    rolBrigadista?.id ?? "20000000-0000-4000-8000-000000000009";

  const rolDelegado = await db
    .selectFrom("rol")
    .select("id")
    .where("codigo", "=", "DELEGADO_CUADRILLA")
    .executeTakeFirst();
  const rolDelegadoId =
    rolDelegado?.id ?? "20000000-0000-4000-8000-000000000005";

  // 5. Informantes Ciudadanos
  await sql`
    INSERT INTO informante (id, rut, nombre, telefono)
    VALUES
      ('b1000000-0000-4000-8000-000000000001', '12345678-5', 'Juan Pérez González', '+56991112233'),
      ('b1000000-0000-4000-8000-000000000002', '15678901-1', 'María Rodríguez Soto', '+56992223344'),
      ('b1000000-0000-4000-8000-000000000003', '18901234-9', 'Carlos Muñoz Silva', '+56993334455'),
      ('b1000000-0000-4000-8000-000000000004', '9876543-3', 'Ana Valenzuela Morales', '+56994445566'),
      ('b1000000-0000-4000-8000-000000000005', '14567890-0', 'Roberto Gómez Castro', '+56995556677')
    ON CONFLICT (id) DO NOTHING;
  `.execute(db);

  // 6. Inventario Logístico de Recursos (alineados con las cuadrillas y patrullas Kanban)
  await sql`
    INSERT INTO recurso (
      id, nombre, clase, tipo_recurso, es_individual, estado, cantidad_inventario, cantidad_en_uso, cantidad_minima,
      latitud, longitud, ubicacion, descripcion, cuadrante_id, creado_por_id
    )
    VALUES
      (
        'e1000000-0000-4000-8000-000000000001',
        'Motobomba Caudal 4"',
        'Maquinaria',
        'Motobomba',
        false,
        'DISPONIBLE',
        3,
        1,
        1,
        -39.8450,
        -73.2350,
        ST_SetSRID(ST_MakePoint(-73.2350, -39.8450), 4326),
        'Motobomba diésel de alta succión para anegamientos urbanos',
        ${delSur ?? null},
        ${adminId}
      ),
      (
        'e1000000-0000-4000-8000-000000000002',
        'Camioneta 4x4 Cuadrilla Navara (Patente: CD-FG-23)',
        'Vehículo',
        'Camioneta 4x4',
        false,
        'DISPONIBLE',
        4,
        1,
        1,
        -39.8460,
        -73.2360,
        ST_SetSRID(ST_MakePoint(-73.2360, -39.8460), 4326),
        'Vehículo de tracción para traslado de cuadrillas y equipos pesados',
        ${delSur ?? null},
        ${adminId}
      ),
      (
        'e1000000-0000-4000-8000-000000000003',
        'Motosierra Stihl MS 382 Profesional',
        'Herramienta',
        'Motosierra',
        false,
        'DISPONIBLE',
        6,
        2,
        2,
        -39.8050,
        -73.2290,
        ST_SetSRID(ST_MakePoint(-73.2290, -39.8050), 4326),
        'Herramienta de poda y trozado de árboles caídos en calzadas',
        ${delNorte ?? null},
        ${adminId}
      ),
      (
        'e1000000-0000-4000-8000-000000000004',
        'Sacos de Arena de Contención Fluvial',
        'Insumo de Emergencia',
        'Sacos de Contención',
        false,
        'DISPONIBLE',
        250,
        50,
        50,
        -39.8470,
        -73.2340,
        ST_SetSRID(ST_MakePoint(-73.2340, -39.8470), 4326),
        'Sacos para diques provisionales de desborde y protección domiciliaria',
        ${delSur ?? null},
        ${adminId}
      ),
      (
        'e1000000-0000-4000-8000-000000000011',
        'Camioneta 4x4 Patrulla Costa-1 (Patente: KB-CO-01)',
        'Vehículo',
        'Camioneta 4x4',
        true,
        'ASIGNADO',
        1,
        1,
        1,
        -39.8650,
        -73.3950,
        ST_SetSRID(ST_MakePoint(-73.3950, -39.8650), 4326),
        'Vehículo dedicado para Patrulla Rápida Costa-1 (Kanban)',
        ${delCosta ?? null},
        ${adminId}
      ),
      (
        'e1000000-0000-4000-8000-000000000012',
        'Camioneta 4x4 Patrulla Centro-Sur (Patente: KB-SU-01)',
        'Vehículo',
        'Camioneta 4x4',
        true,
        'ASIGNADO',
        1,
        1,
        1,
        -39.8465,
        -73.2335,
        ST_SetSRID(ST_MakePoint(-73.2335, -39.8465), 4326),
        'Vehículo dedicado para Patrulla Rápida Centro-Sur (Kanban)',
        ${delSur ?? null},
        ${adminId}
      )
    ON CONFLICT (id) DO UPDATE SET
      nombre = EXCLUDED.nombre,
      clase = EXCLUDED.clase,
      tipo_recurso = EXCLUDED.tipo_recurso,
      es_individual = EXCLUDED.es_individual,
      estado = EXCLUDED.estado,
      cantidad_inventario = EXCLUDED.cantidad_inventario,
      cantidad_en_uso = EXCLUDED.cantidad_en_uso,
      cantidad_minima = EXCLUDED.cantidad_minima,
      latitud = EXCLUDED.latitud,
      longitud = EXCLUDED.longitud,
      ubicacion = EXCLUDED.ubicacion,
      cuadrante_id = EXCLUDED.cuadrante_id;
  `.execute(db);

  // 7. Usuarios Operativos de Terreno y Equipos Operativos (Patrullas Verificadoras, Cuadrillas y Asistencia Social)
  const rolPatrulla = await db
    .selectFrom("rol")
    .select("id")
    .where("codigo", "=", "PATRULLA_VERIFICADORA")
    .executeTakeFirst();
  const rolPatrullaId =
    rolPatrulla?.id ?? "20000000-0000-4000-8000-000000000004";
  const rolAsistenteSocial = await db
    .selectFrom("rol")
    .select("id")
    .where("codigo", "=", "ASISTENTE_SOCIAL")
    .executeTakeFirst();
  const rolAsistenteSocialId =
    rolAsistenteSocial?.id ?? "20000000-0000-4000-8000-000000000006";

  const delegadoSurId = "00000000-0000-4000-8000-000000000005";
  const delegadoNorteId = "00000000-0000-4000-8000-000000000006";
  const delegadoCostaId = "00000000-0000-4000-8000-000000000011";
  const brigadista1Id = "00000000-0000-4000-8000-000000000009";
  const brigadista2Id = "00000000-0000-4000-8000-000000000013";
  const patrullaCostaLiderId = "00000000-0000-4000-8000-000000000017";
  const patrullaSurLiderId = "00000000-0000-4000-8000-000000000018";
  const asistenteSocialId = "00000000-0000-4000-8000-000000000019";

  const usuariosOperativos = [
    {
      id: delegadoSurId,
      rut: "15111222-6",
      nombres: "Carlos",
      apellidos: "Delegado",
      email: "delegado@valdivia.cl",
      rolId: rolDelegadoId,
      cuadranteId: delSur ?? null,
    },
    {
      id: delegadoNorteId,
      rut: "16789012-1",
      nombres: "Andrés",
      apellidos: "Morales Ríos",
      email: "delegado.norte@valdivia.cl",
      rolId: rolDelegadoId,
      cuadranteId: delNorte ?? null,
    },
    {
      id: delegadoCostaId,
      rut: "18123789-9",
      nombres: "Matías",
      apellidos: "Oyarzún Vera",
      email: "delegado.costa@valdivia.cl",
      rolId: rolDelegadoId,
      cuadranteId: delCosta ?? null,
    },
    {
      id: brigadista1Id,
      rut: "16222333-K",
      nombres: "Pedro",
      apellidos: "Obrero",
      email: "brigadista1@valdivia.cl",
      rolId: rolBrigadistaId,
      cuadranteId: delNorte ?? null,
      estadoOperativo: "en_mision",
    },
    {
      id: brigadista2Id,
      rut: "17333444-3",
      nombres: "Jorge",
      apellidos: "Almonacid",
      email: "brigadista2@valdivia.cl",
      rolId: rolBrigadistaId,
      cuadranteId: delSur ?? null,
      estadoOperativo: "en_mision",
    },
    {
      id: patrullaCostaLiderId,
      rut: "19411222-K",
      nombres: "Matías",
      apellidos: "Alarcón (Patrulla Costa)",
      email: "patrulla.costa@valdivia.cl",
      rolId: rolPatrullaId,
      cuadranteId: delCosta ?? null,
      estadoOperativo: "en_patrulla",
    },
    {
      id: patrullaSurLiderId,
      rut: "18499000-8",
      nombres: "Loreto",
      apellidos: "Sánchez (Patrulla Sur)",
      email: "patrulla.sur@valdivia.cl",
      rolId: rolPatrullaId,
      cuadranteId: delSur ?? null,
      estadoOperativo: "en_patrulla",
    },
    {
      id: asistenteSocialId,
      rut: "17444555-9",
      nombres: "Claudia",
      apellidos: "Rojas Vidal",
      email: "asistente.social@valdivia.cl",
      rolId: rolAsistenteSocialId,
      cuadranteId: delSur ?? null,
      telefono: "+56984000001",
    },
  ];

  for (const usuario of usuariosOperativos) {
    await upsertUsuarioSeed(usuario);
  }

  // Obtener los IDs reales de los usuarios por email (por si algún usuario preexistía con otro ID)
  const usuariosTerreno = await db
    .selectFrom("usuario")
    .select(["id", "email"])
    .where("email", "in", [
      "delegado@valdivia.cl",
      "delegado.norte@valdivia.cl",
      "delegado.costa@valdivia.cl",
      "brigadista1@valdivia.cl",
      "brigadista2@valdivia.cl",
      "patrulla.costa@valdivia.cl",
      "patrulla.sur@valdivia.cl",
      "asistente.social@valdivia.cl",
    ])
    .execute();

  const idPorEmail = new Map(usuariosTerreno.map((u) => [u.email, u.id]));
  const realDelegadoSurId = idPorEmail.get("delegado@valdivia.cl") ?? delegadoSurId;
  const realDelegadoNorteId = idPorEmail.get("delegado.norte@valdivia.cl") ?? delegadoNorteId;
  const realDelegadoCostaId = idPorEmail.get("delegado.costa@valdivia.cl") ?? delegadoCostaId;
  const realBrigadista1Id = idPorEmail.get("brigadista1@valdivia.cl") ?? brigadista1Id;
  const realBrigadista2Id = idPorEmail.get("brigadista2@valdivia.cl") ?? brigadista2Id;
  const realPatrullaCostaId = idPorEmail.get("patrulla.costa@valdivia.cl") ?? patrullaCostaLiderId;
  const realPatrullaSurId = idPorEmail.get("patrulla.sur@valdivia.cl") ?? patrullaSurLiderId;
  const realAsistenteSocialId = idPorEmail.get("asistente.social@valdivia.cl") ?? asistenteSocialId;

  if (delSur && delNorte && delCosta) {
    await sql`
      INSERT INTO personal (id, usuario_id, cuadrante_id, especialidad, cargo, disponible_terreno)
      VALUES
        ('40000000-0000-4000-8000-000000000010', ${realDelegadoSurId}, ${delSur}, 'Mando y coordinación de cuadrilla', 'Delegado de Cuadrilla', true),
        ('40000000-0000-4000-8000-000000000011', ${realDelegadoNorteId}, ${delNorte}, 'Mando y coordinación de cuadrilla', 'Delegado de Cuadrilla', true),
        ('40000000-0000-4000-8000-000000000012', ${realDelegadoCostaId}, ${delCosta}, 'Mando y coordinación de cuadrilla', 'Delegado de Cuadrilla', true),
        ('40000000-0000-4000-8000-000000000001', ${realBrigadista1Id}, ${delNorte}, 'Poda de Altura y Despeje', 'Motosierrista', true),
        ('40000000-0000-4000-8000-000000000002', ${realBrigadista2Id}, ${delSur}, 'Operación de Motobomba y Achique', 'Operario', true),
        ('40000000-0000-4000-8000-000000000013', ${realPatrullaCostaId}, ${delCosta}, 'Evaluación y Diagnóstico Rápido', 'Inspector Técnico de Terreno', true),
        ('40000000-0000-4000-8000-000000000014', ${realPatrullaSurId}, ${delSur}, 'Evaluación y Diagnóstico Rápido', 'Inspector Técnico de Terreno', true),
        ('40000000-0000-4000-8000-000000000019', ${realAsistenteSocialId}, ${delSur}, 'Evaluación Social y Ficha FIBE', 'Asistente Social', true)
      ON CONFLICT (usuario_id) DO UPDATE SET
        cuadrante_id = EXCLUDED.cuadrante_id,
        especialidad = EXCLUDED.especialidad,
        cargo = EXCLUDED.cargo,
        disponible_terreno = true;
    `.execute(db);
  }

  // Dotación de apoyo y delegados adicionales Kanban para que las cuadrillas demo tengan
  // personal y encargados utilizables desde la PWA de terreno.
  await sql`
    INSERT INTO usuario (
      id, rut, nombres, apellidos, email, password_hash, rol_id, cuadrante_id, activo, estado_operativo
    )
    VALUES
      (
        'd1000000-0000-4000-8000-000000000006',
        '19555001-8',
        'Brigadista',
        'Kanban Sur',
        'brigadista.kanban1@valdivia.cl',
        ${HASH_VALDIVIA_2026},
        ${rolBrigadistaId},
        ${delSur ?? null},
        true,
        'en_mision'
      ),
      (
        'd1000000-0000-4000-8000-000000000007',
        '19555002-6',
        'Brigadista',
        'Kanban Norte',
        'brigadista.kanban2@valdivia.cl',
        ${HASH_VALDIVIA_2026},
        ${rolBrigadistaId},
        ${delNorte ?? null},
        true,
        'en_mision'
      ),
      (
        'd1000000-0000-4000-8000-000000000008',
        '19555003-4',
        'Delegado',
        'Kanban Sur',
        'delegado.kanban1@valdivia.cl',
        ${HASH_VALDIVIA_2026},
        ${rolDelegadoId},
        ${delSur ?? null},
        true,
        'en_mision'
      ),
      (
        'd1000000-0000-4000-8000-000000000009',
        '19555004-2',
        'Delegado',
        'Kanban Norte',
        'delegado.kanban2@valdivia.cl',
        ${HASH_VALDIVIA_2026},
        ${rolDelegadoId},
        ${delNorte ?? null},
        true,
        'en_mision'
      ),
      (
        'd1000000-0000-4000-8000-000000000010',
        '19555005-0',
        'Brigadista',
        'Kanban Sur Dos',
        'brigadista.kanban3@valdivia.cl',
        ${HASH_VALDIVIA_2026},
        ${rolBrigadistaId},
        ${delSur ?? null},
        true,
        'en_mision'
      ),
      (
        'd1000000-0000-4000-8000-000000000011',
        '19555006-9',
        'Brigadista',
        'Kanban Sur Tres',
        'brigadista.kanban4@valdivia.cl',
        ${HASH_VALDIVIA_2026},
        ${rolBrigadistaId},
        ${delSur ?? null},
        true,
        'en_mision'
      ),
      (
        'd1000000-0000-4000-8000-000000000012',
        '19555007-7',
        'Brigadista',
        'Kanban Norte Dos',
        'brigadista.kanban5@valdivia.cl',
        ${HASH_VALDIVIA_2026},
        ${rolBrigadistaId},
        ${delNorte ?? null},
        true,
        'en_mision'
      ),
      (
        'd1000000-0000-4000-8000-000000000013',
        '19555008-5',
        'Brigadista',
        'Kanban Norte Tres',
        'brigadista.kanban6@valdivia.cl',
        ${HASH_VALDIVIA_2026},
        ${rolBrigadistaId},
        ${delNorte ?? null},
        true,
        'en_mision'
      )
    ON CONFLICT (id) DO UPDATE SET
      password_hash = COALESCE(usuario.password_hash, EXCLUDED.password_hash),
      rol_id = EXCLUDED.rol_id,
      cuadrante_id = EXCLUDED.cuadrante_id,
      activo = true,
      estado_operativo = EXCLUDED.estado_operativo;
  `.execute(db);

  await sql`
    INSERT INTO personal (id, usuario_id, cuadrante_id, especialidad, cargo, disponible_terreno)
    VALUES
      (
        'c1000000-0000-4000-8000-000000000006',
        'd1000000-0000-4000-8000-000000000006',
        ${delSur ?? null},
        'Despeje, bombeo y mitigación',
        'Brigadista Operativo',
        true
      ),
      (
        'c1000000-0000-4000-8000-000000000007',
        'd1000000-0000-4000-8000-000000000007',
        ${delNorte ?? null},
        'Despeje, bombeo y mitigación',
        'Brigadista Operativo',
        true
      ),
      (
        'c1000000-0000-4000-8000-000000000008',
        'd1000000-0000-4000-8000-000000000008',
        ${delSur ?? null},
        'Mando y coordinación de cuadrilla',
        'Delegado de Cuadrilla',
        true
      ),
      (
        'c1000000-0000-4000-8000-000000000009',
        'd1000000-0000-4000-8000-000000000009',
        ${delNorte ?? null},
        'Mando y coordinación de cuadrilla',
        'Delegado de Cuadrilla',
        true
      ),
      (
        'c1000000-0000-4000-8000-000000000010',
        'd1000000-0000-4000-8000-000000000010',
        ${delSur ?? null},
        'Control de tránsito y perímetro',
        'Brigadista Operativo',
        true
      ),
      (
        'c1000000-0000-4000-8000-000000000011',
        'd1000000-0000-4000-8000-000000000011',
        ${delSur ?? null},
        'Operación de motobomba y achique',
        'Brigadista Operativo',
        true
      ),
      (
        'c1000000-0000-4000-8000-000000000012',
        'd1000000-0000-4000-8000-000000000012',
        ${delNorte ?? null},
        'Control de tránsito y perímetro',
        'Brigadista Operativo',
        true
      ),
      (
        'c1000000-0000-4000-8000-000000000013',
        'd1000000-0000-4000-8000-000000000013',
        ${delNorte ?? null},
        'Operación de motobomba y achique',
        'Brigadista Operativo',
        true
      )
    ON CONFLICT (usuario_id) DO UPDATE SET
      cuadrante_id = EXCLUDED.cuadrante_id,
      especialidad = EXCLUDED.especialidad,
      cargo = EXCLUDED.cargo,
      disponible_terreno = true;
  `.execute(db);

  await sql`
    INSERT INTO patrulla_verificadora (
      id, codigo, nombre, estado, cuadrante_id, usuario_lider_id,
      vehiculo_id, latitud, longitud, ubicacion,
      activo, eliminado_en, creado_en, actualizado_en
    )
    VALUES
      (
        'f1000000-0000-4000-8000-000000000001',
        'PV-COSTA-01',
        'Patrulla Rápida Costa-1',
        'EN_VERIFICACION',
        ${delCosta ?? null},
        ${realPatrullaCostaId},
        'e1000000-0000-4000-8000-000000000011',
        -39.8580,
        -73.3740,
        ST_SetSRID(ST_MakePoint(-73.3740, -39.8580), 4326),
        true,
        NULL,
        CURRENT_TIMESTAMP - interval '3 days',
        CURRENT_TIMESTAMP
      ),
      (
        'f1000000-0000-4000-8000-000000000002',
        'PV-CENTROSUR-01',
        'Patrulla Rápida Centro-Sur',
        'DISPONIBLE',
        ${delSur ?? null},
        ${realPatrullaSurId},
        'e1000000-0000-4000-8000-000000000012',
        -39.8465,
        -73.2335,
        ST_SetSRID(ST_MakePoint(-73.2335, -39.8465), 4326),
        true,
        NULL,
        CURRENT_TIMESTAMP - interval '3 days',
        CURRENT_TIMESTAMP
      )
    ON CONFLICT (id) DO UPDATE SET
      codigo = COALESCE(patrulla_verificadora.codigo, EXCLUDED.codigo),
      nombre = EXCLUDED.nombre,
      estado = EXCLUDED.estado,
      cuadrante_id = EXCLUDED.cuadrante_id,
      usuario_lider_id = EXCLUDED.usuario_lider_id,
      vehiculo_id = EXCLUDED.vehiculo_id,
      latitud = EXCLUDED.latitud,
      longitud = EXCLUDED.longitud,
      ubicacion = EXCLUDED.ubicacion,
      activo = true,
      eliminado_en = NULL,
      actualizado_en = CURRENT_TIMESTAMP;
  `.execute(db);

  const personalPatrullasKanban = await db
    .selectFrom("personal")
    .select(["id", "usuario_id"])
    .where("usuario_id", "in", [realPatrullaCostaId, realPatrullaSurId])
    .execute();
  const personalPatMap = new Map(personalPatrullasKanban.map((p) => [p.usuario_id, p.id]));

  await db
    .deleteFrom("patrulla_personal")
    .where("patrulla_id", "in", [
      "f1000000-0000-4000-8000-000000000001",
      "f1000000-0000-4000-8000-000000000002",
    ])
    .execute();

  const pCostaId = personalPatMap.get(realPatrullaCostaId);
  if (pCostaId) {
    await db
      .insertInto("patrulla_personal")
      .values({
        patrulla_id: "f1000000-0000-4000-8000-000000000001",
        personal_id: pCostaId,
        rol_en_patrulla: "LIDER",
      })
      .execute();
  }
  const pSurId = personalPatMap.get(realPatrullaSurId);
  if (pSurId) {
    await db
      .insertInto("patrulla_personal")
      .values({
        patrulla_id: "f1000000-0000-4000-8000-000000000002",
        personal_id: pSurId,
        rol_en_patrulla: "LIDER",
      })
      .execute();
  }

  await sql`
    INSERT INTO cuadrilla (
      id, nombre, estado, cuadrante_id, usuario_delegado_id,
      latitud, longitud, ubicacion,
      creado_por_id, creado_en, actualizado_por_id, actualizado_en,
      eliminado_en, activo
    )
    VALUES
      (
        'c1000000-0000-4000-8000-000000000001',
        'Cuadrilla Aguas Lluvias Alfa',
        'EN_MISION',
        ${delSur ?? null},
        'd1000000-0000-4000-8000-000000000008',
        -39.8455,
        -73.2352,
        ST_SetSRID(ST_MakePoint(-73.2352, -39.8455), 4326),
        ${adminId},
        CURRENT_TIMESTAMP - interval '3 days',
        ${adminId},
        CURRENT_TIMESTAMP,
        NULL,
        true
      ),
      (
        'c1000000-0000-4000-8000-000000000002',
        'Cuadrilla Vías y Despeje Urbano',
        'EN_MISION',
        ${delNorte ?? null},
        'd1000000-0000-4000-8000-000000000009',
        -39.8048,
        -73.2285,
        ST_SetSRID(ST_MakePoint(-73.2285, -39.8048), 4326),
        ${adminId},
        CURRENT_TIMESTAMP - interval '3 days',
        ${adminId},
        CURRENT_TIMESTAMP,
        NULL,
        true
      )
    ON CONFLICT (id) DO UPDATE SET
      nombre = EXCLUDED.nombre,
      estado = EXCLUDED.estado,
      cuadrante_id = EXCLUDED.cuadrante_id,
      usuario_delegado_id = EXCLUDED.usuario_delegado_id,
      latitud = EXCLUDED.latitud,
      longitud = EXCLUDED.longitud,
      ubicacion = EXCLUDED.ubicacion,
      actualizado_por_id = EXCLUDED.actualizado_por_id,
      actualizado_en = CURRENT_TIMESTAMP,
      eliminado_en = NULL,
      activo = true;
  `.execute(db);

  await sql`
    INSERT INTO cuadrilla_personal (cuadrilla_id, personal_id, activo)
    VALUES
      ('c1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000006', true),
      ('c1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000010', true),
      ('c1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000011', true),
      ('c1000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000007', true),
      ('c1000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000012', true),
      ('c1000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000013', true)
    ON CONFLICT (cuadrilla_id, personal_id) WHERE desvinculado_en IS NULL DO UPDATE SET
      activo = true;
  `.execute(db);

  // Asignación de Personal Operativo a Cuadrillas
  const personalBrigadistas = await db
    .selectFrom("personal")
    .select(["id", "usuario_id"])
    .where("usuario_id", "in", [realBrigadista1Id, realBrigadista2Id])
    .execute();
  const personalPorUsuario = new Map(personalBrigadistas.map((p) => [p.usuario_id, p.id]));
  const personalBrig1 = personalPorUsuario.get(realBrigadista1Id);
  const personalBrig2 = personalPorUsuario.get(realBrigadista2Id);

  if (personalBrig2) {
    await sql`
      INSERT INTO cuadrilla_personal (id, cuadrilla_id, personal_id, activo, desvinculado_en)
      VALUES ('ce100000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', ${personalBrig2}, true, NULL)
      ON CONFLICT (id) DO UPDATE SET
        cuadrilla_id = EXCLUDED.cuadrilla_id,
        personal_id = EXCLUDED.personal_id,
        activo = true,
        desvinculado_en = NULL;
    `.execute(db);
  }

  if (personalBrig1) {
    await sql`
      INSERT INTO cuadrilla_personal (id, cuadrilla_id, personal_id, activo, desvinculado_en)
      VALUES ('ce100000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000002', ${personalBrig1}, true, NULL)
      ON CONFLICT (id) DO UPDATE SET
        cuadrilla_id = EXCLUDED.cuadrilla_id,
        personal_id = EXCLUDED.personal_id,
        activo = true,
        desvinculado_en = NULL;
    `.execute(db);
  }

  // 8. Asignación de Recursos a Cuadrillas
  await sql`
    INSERT INTO cuadrilla_recurso (id, cuadrilla_id, recurso_id, cantidad_asignada, activo)
    VALUES
      ('cd100000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001', 1, true),
      ('cd100000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000002', 1, true),
      ('cd100000-0000-4000-8000-000000000003', 'c1000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-000000000003', 2, true),
      ('cd100000-0000-4000-8000-000000000004', 'c1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000004', 50, true)
    ON CONFLICT (id) DO UPDATE SET
      cantidad_asignada = EXCLUDED.cantidad_asignada,
      activo = true;
  `.execute(db);

  // 9. Incidentes de Prueba (Cubriendo todos los estados del Tablero Kanban)
  const gf1 = { tamanoGrupoFamiliar: 4, adultosMayores: 1, ninos: 1, viviendaAfectada: true };
  const pb1 = calcularPrioridadBaseGrupoFamiliar(gf1);
  const gf3 = { tamanoGrupoFamiliar: 5, adultosMayores: 2, personasPostradas: true, viviendaAfectada: true };
  const pb3 = calcularPrioridadBaseGrupoFamiliar(gf3);
  const gf5 = { tamanoGrupoFamiliar: 6, ninos: 3, personasConDiscapacidad: 1, viviendaAfectada: true };
  const pb5 = calcularPrioridadBaseGrupoFamiliar(gf5);

  await sql`
    INSERT INTO incidente (
      id, codigo, codigo_seguimiento, informante_id, tipo_incidente_id, cuadrante_id, fuente_incidente_id,
      tipo_afectacion, descripcion, direccion_texto, referencia_ubicacion, latitud, longitud, ubicacion,
      estado, prioridad, prioridad_base, puntaje_prioridad_base, datos_grupo_familiar,
      requiere_asistencia_social, fuente_origen, creado_por_id, encargado_id,
      derivado_cuadrante_en, derivado_por_id, fecha_cierre, motivo_no_abordable,
      creado_en, actualizado_en
    )
    VALUES
      -- 1. REPORTADO (Pendiente de Derivación)
      (
        'a1000000-0000-4000-8000-000000000001',
        'INC-2026-0001',
        '10000001',
        'b1000000-0000-4000-8000-000000000001',
        ${tipoInundacion ?? null},
        ${delSur ?? null},
        ${fuenteChatbot ?? null},
        'Inundación',
        'Acumulación desmedida de aguas lluvias en vereda y calzada, amenazando con ingresar a antejardines',
        'Av. Ramón Picarte Sur 1850, Sector Regional, Valdivia',
        'Frente a paradero Liceo Industrial',
        -39.8425000,
        -73.2356000,
        ST_SetSRID(ST_MakePoint(-73.2356000, -39.8425000), 4326),
        'REPORTADO',
        'ALTA',
        ${pb1.prioridadBase},
        ${pb1.puntaje},
        ${JSON.stringify(gf1)}::jsonb,
        false,
        'CHATBOT',
        ${adminId},
        ${encargadoId},
        NULL,
        NULL,
        NULL,
        NULL,
        CURRENT_TIMESTAMP - interval '15 minutes',
        CURRENT_TIMESTAMP - interval '15 minutes'
      ),
      -- 2. REPORTADO (Pendiente de Derivación)
      (
        'a1000000-0000-4000-8000-000000000002',
        'INC-2026-0002',
        '10000002',
        'b1000000-0000-4000-8000-000000000002',
        ${tipoArbol ?? null},
        ${delCosta ?? null},
        ${fuenteLlamada ?? null},
        'Caída de árbol',
        'Rama gruesa desgajada de un roble sobre vereda costera, bloquea paso peatonal frente a plaza comunitaria',
        'Camino Costero Los Molinos 420, Valdivia',
        'A 50 m de plaza Los Molinos',
        -39.8485000,
        -73.3852000,
        ST_SetSRID(ST_MakePoint(-73.3852000, -39.8485000), 4326),
        'REPORTADO',
        'MEDIA',
        NULL,
        NULL,
        NULL,
        false,
        'LLAMADA_TELEFONICA',
        ${adminId},
        ${encargadoId},
        NULL,
        NULL,
        NULL,
        NULL,
        CURRENT_TIMESTAMP - interval '30 minutes',
        CURRENT_TIMESTAMP - interval '30 minutes'
      ),
      -- 3. VERIFICANDO (Patrulla Despachada / Evaluando en Terreno)
      (
        'a1000000-0000-4000-8000-000000000003',
        'INC-2026-0003',
        '10000003',
        'b1000000-0000-4000-8000-000000000003',
        ${tipoDeslizamiento ?? null},
        ${delCosta ?? null},
        ${fuenteTerreno ?? null},
        'Deslizamiento de tierra',
        'Desprendimiento parcial de ladera de barro sobre berma del camino costero con riesgo de corte de ruta',
        'Ruta T-350 Km 8, Camino a Niebla, Valdivia',
        'Sector curva cerrada antes de mirador Cutipay',
        -39.8590000,
        -73.3750000,
        ST_SetSRID(ST_MakePoint(-73.3750000, -39.8590000), 4326),
        'VERIFICANDO',
        'CRITICA',
        ${pb3.prioridadBase},
        ${pb3.puntaje},
        ${JSON.stringify(gf3)}::jsonb,
        true,
        'FUNCIONARIO_TERRENO',
        ${adminId},
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '40 minutes',
        ${encargadoId},
        NULL,
        NULL,
        CURRENT_TIMESTAMP - interval '45 minutes',
        CURRENT_TIMESTAMP - interval '20 minutes'
      ),
      -- 4. EN_ATENCION (Cuadrilla Sur Operando en Terreno)
      (
        'a1000000-0000-4000-8000-000000000004',
        'INC-2026-0004',
        '10000004',
        'b1000000-0000-4000-8000-000000000004',
        ${tipoAnegamiento ?? null},
        ${delSur ?? null},
        ${fuenteChatbot ?? null},
        'Anegamiento de calzada',
        'Sumideros tapados por hojas y basura, calzada inundada frente a locales comerciales del sector sur',
        'Av. Francia Sur 780, Sector Angachilla, Valdivia',
        NULL,
        -39.8450000,
        -73.2370000,
        ST_SetSRID(ST_MakePoint(-73.2370000, -39.8450000), 4326),
        'EN_ATENCION',
        'ALTA',
        NULL,
        NULL,
        NULL,
        false,
        'CHATBOT',
        ${adminId},
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '1 hour 45 minutes',
        ${encargadoId},
        NULL,
        NULL,
        CURRENT_TIMESTAMP - interval '2 hours',
        CURRENT_TIMESTAMP - interval '25 minutes'
      ),
      -- 5. EN_ATENCION (Cuadrilla Norte / Emergencia con Asistencia Social)
      (
        'a1000000-0000-4000-8000-000000000005',
        'INC-2026-0005',
        '10000005',
        'b1000000-0000-4000-8000-000000000005',
        ${tipoArbol ?? null},
        ${delNorte ?? null},
        ${fuenteLlamada ?? null},
        'Caída de árbol',
        'Árbol añoso colapsó sobre techumbre de vivienda social en Las Ánimas, familia afectada requiere ficha FIBE urgente',
        'Calle Los Pelúes Norte 230, Sector Las Ánimas, Valdivia',
        'Pasaje interior al final de calle Bombero Hernández',
        -39.8035000,
        -73.2250000,
        ST_SetSRID(ST_MakePoint(-73.2250000, -39.8035000), 4326),
        'EN_ATENCION',
        'CRITICA',
        ${pb5.prioridadBase},
        ${pb5.puntaje},
        ${JSON.stringify(gf5)}::jsonb,
        true,
        'LLAMADA_TELEFONICA',
        ${adminId},
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '2 hours 45 minutes',
        ${encargadoId},
        NULL,
        NULL,
        CURRENT_TIMESTAMP - interval '3 hours',
        CURRENT_TIMESTAMP - interval '40 minutes'
      ),
      -- 6. RESUELTO (Operación Cerrada Exitosamente)
      (
        'a1000000-0000-4000-8000-000000000006',
        'INC-2026-0006',
        '10000006',
        'b1000000-0000-4000-8000-000000000001',
        ${tipoInundacion ?? null},
        ${delSur ?? null},
        ${fuenteChatbot ?? null},
        'Inundación',
        'Desobstrucción de colector principal y extracción de agua mediante motobomba, vía habilitada al 100%',
        'Av. Pedro Montt Sur 1100, Valdivia',
        NULL,
        -39.8415000,
        -73.2380000,
        ST_SetSRID(ST_MakePoint(-73.2380000, -39.8415000), 4326),
        'RESUELTO',
        'MEDIA',
        NULL,
        NULL,
        NULL,
        true,
        'CHATBOT',
        ${adminId},
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '4 hours 45 minutes',
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '1 hour',
        NULL,
        CURRENT_TIMESTAMP - interval '5 hours',
        CURRENT_TIMESTAMP - interval '1 hour'
      ),
      -- 7. NO_ABORDABLE (Fuera de Ámbito Municipal / Derivado a Empresa Eléctrica)
      (
        'a1000000-0000-4000-8000-000000000007',
        'INC-2026-0007',
        '10000007',
        'b1000000-0000-4000-8000-000000000003',
        ${tipoOtro ?? null},
        ${delCosta ?? null},
        ${fuenteLlamada ?? null},
        'Otro',
        'Falla interna en empalme eléctrico particular de vivienda, derivado a cuadrilla técnica de SAESA',
        'Sector Niebla Bajo 145, Valdivia',
        NULL,
        -39.8640000,
        -73.3940000,
        ST_SetSRID(ST_MakePoint(-73.3940000, -39.8640000), 4326),
        'NO_ABORDABLE',
        'BAJA',
        NULL,
        NULL,
        NULL,
        false,
        'LLAMADA_TELEFONICA',
        ${adminId},
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '5 hours 30 minutes',
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '2 hours',
        'Falla exclusiva de instalación eléctrica interior particular fuera del ámbito municipal; derivado a SAESA.',
        CURRENT_TIMESTAMP - interval '6 hours',
        CURRENT_TIMESTAMP - interval '2 hours'
      ),
      -- 8. INCIDENTE HISTÓRICO (Ayer - RESUELTO)
      (
        'a1000000-0000-4000-8000-000000000008',
        'INC-2026-0008',
        '10000008',
        'b1000000-0000-4000-8000-000000000001',
        ${tipoInundacion ?? null},
        ${delSur ?? null},
        ${fuenteChatbot ?? null},
        'Inundación',
        'Acumulación de agua en pasaje interior, canalizado hacia sumidero principal',
        'Pasaje El Canelo 45, Sector Guacamayo, Valdivia',
        NULL,
        -39.8400000,
        -73.2300000,
        ST_SetSRID(ST_MakePoint(-73.2300000, -39.8400000), 4326),
        'RESUELTO',
        'BAJA',
        NULL,
        NULL,
        NULL,
        false,
        'CHATBOT',
        ${adminId},
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '1 day 2 hours 40 minutes',
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '1 day 1 hour',
        NULL,
        CURRENT_TIMESTAMP - interval '1 day 3 hours',
        CURRENT_TIMESTAMP - interval '1 day 1 hour'
      ),
      -- 9. INCIDENTE HISTÓRICO (Ayer - DERIVADO_CUADRANTE)
      (
        'a1000000-0000-4000-8000-000000000009',
        'INC-2026-0009',
        '10000009',
        'b1000000-0000-4000-8000-000000000002',
        ${tipoArbol ?? null},
        ${delNorte ?? null},
        ${fuenteLlamada ?? null},
        'Caída de árbol',
        'Despeje preventivo de ramas sobre tendido secundario de alumbrado público pendiente de despacho en cuadrante',
        'Av. Pedro Aguirre Cerda 1200, Las Ánimas, Valdivia',
        NULL,
        -39.7990000,
        -73.2180000,
        ST_SetSRID(ST_MakePoint(-73.2180000, -39.7990000), 4326),
        'DERIVADO_CUADRANTE',
        'MEDIA',
        NULL,
        NULL,
        NULL,
        false,
        'LLAMADA_TELEFONICA',
        ${adminId},
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '1 day 4 hours',
        ${encargadoId},
        NULL,
        NULL,
        CURRENT_TIMESTAMP - interval '1 day 6 hours',
        CURRENT_TIMESTAMP - interval '1 day 2 hours'
      ),
      -- 10. INCIDENTE HISTÓRICO (Hace 2 días - NO_ABORDABLE)
      (
        'a1000000-0000-4000-8000-000000000010',
        'INC-2026-0010',
        '10000010',
        'b1000000-0000-4000-8000-000000000004',
        ${tipoOtro ?? null},
        ${delCosta ?? null},
        ${fuenteTerreno ?? null},
        'Otro',
        'Aviso de escombros en predio particular cercado, no corresponde a vía pública',
        'Sector Cutipay Alto S/N, Valdivia',
        NULL,
        -39.8450000,
        -73.3400000,
        ST_SetSRID(ST_MakePoint(-73.3400000, -39.8450000), 4326),
        'NO_ABORDABLE',
        'BAJA',
        NULL,
        NULL,
        NULL,
        false,
        'FUNCIONARIO_TERRENO',
        ${adminId},
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '2 days 3 hours',
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '2 days 1 hour',
        'Escombros ubicados dentro de propiedad privada cerrada sin afectación a vía pública ni drenaje comunal.',
        CURRENT_TIMESTAMP - interval '2 days 4 hours',
        CURRENT_TIMESTAMP - interval '2 days 1 hour'
      ),
      -- 11. INCIDENTE HISTÓRICO (Hace 3 días - RESUELTO)
      (
        'a1000000-0000-4000-8000-000000000011',
        'INC-2026-0011',
        '10000011',
        'b1000000-0000-4000-8000-000000000003',
        ${tipoAnegamiento ?? null},
        ${delCalleCalle ?? null},
        ${fuenteChatbot ?? null},
        'Anegamiento de calzada',
        'Drenaje de foso colector colapsado en acceso a villa, solucionado con motobomba',
        'Calle Balmaceda 2340, Sector Collico, Valdivia',
        NULL,
        -39.8210000,
        -73.2150000,
        ST_SetSRID(ST_MakePoint(-73.2150000, -39.8210000), 4326),
        'RESUELTO',
        'ALTA',
        NULL,
        NULL,
        NULL,
        false,
        'CHATBOT',
        ${adminId},
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '3 days 4 hours',
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '3 days 1 hour',
        NULL,
        CURRENT_TIMESTAMP - interval '3 days 5 hours',
        CURRENT_TIMESTAMP - interval '3 days 1 hour'
      ),
      -- 12. INCIDENTE HISTÓRICO (Hace 4 días - REPORTADO pendiente)
      (
        'a1000000-0000-4000-8000-000000000012',
        'INC-2026-0012',
        '10000012',
        'b1000000-0000-4000-8000-000000000005',
        ${tipoOtro ?? null},
        ${delSur ?? null},
        ${fuenteLlamada ?? null},
        'Otro',
        'Revisión preventiva de muro de contención agrietado',
        'Calle Baquedano Sur 890, Valdivia',
        NULL,
        -39.8470000,
        -73.2450000,
        ST_SetSRID(ST_MakePoint(-73.2450000, -39.8470000), 4326),
        'REPORTADO',
        'BAJA',
        NULL,
        NULL,
        NULL,
        false,
        'LLAMADA_TELEFONICA',
        ${adminId},
        ${encargadoId},
        NULL,
        NULL,
        NULL,
        NULL,
        CURRENT_TIMESTAMP - interval '4 days 2 hours',
        CURRENT_TIMESTAMP - interval '4 days 2 hours'
      )
    ON CONFLICT (id) DO UPDATE SET
      creado_en = EXCLUDED.creado_en,
      estado = EXCLUDED.estado,
      prioridad = EXCLUDED.prioridad,
      direccion_texto = EXCLUDED.direccion_texto,
      referencia_ubicacion = EXCLUDED.referencia_ubicacion,
      latitud = EXCLUDED.latitud,
      longitud = EXCLUDED.longitud,
      ubicacion = EXCLUDED.ubicacion,
      prioridad_base = EXCLUDED.prioridad_base,
      puntaje_prioridad_base = EXCLUDED.puntaje_prioridad_base,
      datos_grupo_familiar = EXCLUDED.datos_grupo_familiar,
      tipo_incidente_id = EXCLUDED.tipo_incidente_id,
      cuadrante_id = EXCLUDED.cuadrante_id,
      fuente_incidente_id = EXCLUDED.fuente_incidente_id,
      requiere_asistencia_social = EXCLUDED.requiere_asistencia_social,
      derivado_cuadrante_en = EXCLUDED.derivado_cuadrante_en,
      derivado_por_id = EXCLUDED.derivado_por_id,
      fecha_cierre = EXCLUDED.fecha_cierre,
      motivo_no_abordable = EXCLUDED.motivo_no_abordable,
      actualizado_en = EXCLUDED.actualizado_en;
  `.execute(db);

  // 10. Misiones Tácticas Asociadas
  await sql`
    INSERT INTO mision (
      id, codigo, titulo, descripcion, tipo_mision, estado, prioridad,
      incidente_id, patrulla_id, cuadrilla_id, encargado_id, creado_por_id,
      fecha_inicio, fecha_cierre, creado_en, actualizado_en
    )
    VALUES
      -- Misión de verificación para incidente 3
      (
        'd1000000-0000-4000-8000-000000000001',
        'MIS-2026-0001',
        'Evaluación preliminar de riesgo de derrumbe en ruta T-350',
        'Acudir en patrulla rápida, delimitar perímetro con conos y evaluar estabilidad del terreno',
        'VERIFICACION',
        'EN_CURSO',
        'CRITICA',
        'a1000000-0000-4000-8000-000000000003',
        'f1000000-0000-4000-8000-000000000001',
        NULL,
        ${encargadoId},
        ${adminId},
        CURRENT_TIMESTAMP - interval '25 minutes',
        NULL,
        CURRENT_TIMESTAMP - interval '30 minutes',
        CURRENT_TIMESTAMP - interval '5 minutes'
      ),
      -- Misión de desagüe con motobomba para incidente 4
      (
        'd1000000-0000-4000-8000-000000000002',
        'MIS-2026-0002',
        'Desagüe y limpieza de sumideros en Av. Alemania',
        'Instalación de motobomba de 4 pulgadas y sacos de contención para evitar ingreso a comercios',
        'ATENCION_CUADRILLA',
        'EN_CURSO',
        'ALTA',
        'a1000000-0000-4000-8000-000000000004',
        NULL,
        'c1000000-0000-4000-8000-000000000001',
        ${encargadoId},
        ${adminId},
        CURRENT_TIMESTAMP - interval '1 hour',
        NULL,
        CURRENT_TIMESTAMP - interval '1 hour 15 minutes',
        CURRENT_TIMESTAMP - interval '10 minutes'
      ),
      -- Misión de trozado de árbol para incidente 5
      (
        'd1000000-0000-4000-8000-000000000003',
        'MIS-2026-0003',
        'Trozado y despeje de ramas sobre vivienda en Collico',
        'Corte con motosierras, aseguramiento de perímetro y apoyo para rescate de enseres',
        'ATENCION_CUADRILLA',
        'EN_CURSO',
        'CRITICA',
        'a1000000-0000-4000-8000-000000000005',
        NULL,
        'c1000000-0000-4000-8000-000000000002',
        ${encargadoId},
        ${adminId},
        CURRENT_TIMESTAMP - interval '2 hours',
        NULL,
        CURRENT_TIMESTAMP - interval '2 hours 15 minutes',
        CURRENT_TIMESTAMP - interval '15 minutes'
      ),
      -- Misión completada para incidente 6
      (
        'd1000000-0000-4000-8000-000000000004',
        'MIS-2026-0004',
        'Mitigación y succión en Av. Pedro Montt',
        'Trabajos finalizados con éxito, escurrimiento normalizado y retiro de escombros',
        'ATENCION_CUADRILLA',
        'COMPLETADA',
        'MEDIA',
        'a1000000-0000-4000-8000-000000000006',
        NULL,
        'c1000000-0000-4000-8000-000000000001',
        ${encargadoId},
        ${adminId},
        CURRENT_TIMESTAMP - interval '4 hours',
        CURRENT_TIMESTAMP - interval '1 hour',
        CURRENT_TIMESTAMP - interval '4 hours 30 minutes',
        CURRENT_TIMESTAMP - interval '1 hour'
      ),
      -- Misión completada histórica para incidente 8
      (
        'd1000000-0000-4000-8000-000000000018',
        'MIS-2026-0008',
        'Canalización de aguas lluvias en Guacamayo',
        'Limpieza y canalización hacia sumidero principal completada',
        'ATENCION_CUADRILLA',
        'COMPLETADA',
        'BAJA',
        'a1000000-0000-4000-8000-000000000008',
        NULL,
        'c1000000-0000-4000-8000-000000000001',
        ${encargadoId},
        ${adminId},
        CURRENT_TIMESTAMP - interval '1 day 2 hours',
        CURRENT_TIMESTAMP - interval '1 day 1 hour',
        CURRENT_TIMESTAMP - interval '1 day 2 hours 30 minutes',
        CURRENT_TIMESTAMP - interval '1 day 1 hour'
      ),
      -- Misión completada histórica para incidente 11
      (
        'd1000000-0000-4000-8000-000000000019',
        'MIS-2026-0011',
        'Drenaje de colector en Sector Collico',
        'Extracción con motobomba y reapertura de acceso vecinal',
        'ATENCION_CUADRILLA',
        'COMPLETADA',
        'ALTA',
        'a1000000-0000-4000-8000-000000000011',
        NULL,
        'c1000000-0000-4000-8000-000000000002',
        ${encargadoId},
        ${adminId},
        CURRENT_TIMESTAMP - interval '3 days 3 hours',
        CURRENT_TIMESTAMP - interval '3 days 1 hour',
        CURRENT_TIMESTAMP - interval '3 days 3 hours 30 minutes',
        CURRENT_TIMESTAMP - interval '3 days 1 hour'
      )
    ON CONFLICT (id) DO UPDATE SET
      codigo = EXCLUDED.codigo,
      titulo = EXCLUDED.titulo,
      descripcion = EXCLUDED.descripcion,
      tipo_mision = EXCLUDED.tipo_mision,
      estado = EXCLUDED.estado,
      prioridad = EXCLUDED.prioridad,
      incidente_id = EXCLUDED.incidente_id,
      patrulla_id = EXCLUDED.patrulla_id,
      cuadrilla_id = EXCLUDED.cuadrilla_id,
      encargado_id = EXCLUDED.encargado_id,
      fecha_inicio = EXCLUDED.fecha_inicio,
      fecha_cierre = EXCLUDED.fecha_cierre,
      actualizado_en = CURRENT_TIMESTAMP;
  `.execute(db);

  // 11. Informe final de cuadrilla con afectación social para INC-2026-0006 (RESUELTO / HU-25)
  await sql`
    INSERT INTO reporte_terreno (
      id, mision_id, evaluador_id, tipo_reporte, requiere_asistencia_social,
      version_reporte, es_rectificacion, resumen_tecnico, acciones_realizadas,
      danos_estimados, observaciones, personas_afectadas, estado_terreno, horas_hombre
    )
    VALUES (
      'e2000000-0000-4000-8000-000000000004',
      'd1000000-0000-4000-8000-000000000004',
      'd1000000-0000-4000-8000-000000000008',
      'REPORTE_CUADRILLA',
      true,
      1,
      false,
      'Desobstrucción de colector y evacuación de aguas completada. Se constata grupo familiar con pérdida de enseres que requiere ficha FIBE (DGRD).',
      'Succión con motobomba 4 pulgadas y habilitación de drenaje.',
      'Anegamiento de primer nivel en vivienda colindante.',
      'Caso elegible para derivación inmediata a Asistencia Social post-cierre.',
      4,
      'FINALIZADO',
      4.5
    )
    ON CONFLICT (id) DO UPDATE SET
      evaluador_id = EXCLUDED.evaluador_id,
      personas_afectadas = EXCLUDED.personas_afectadas,
      requiere_asistencia_social = EXCLUDED.requiere_asistencia_social,
      resumen_tecnico = EXCLUDED.resumen_tecnico;
  `.execute(db);

  console.log("¡Datos de prueba para el Tablero Kanban sembrados exitosamente!");
}

if (process.argv[1]?.includes("seed-kanban")) {
  sembrarDatosKanban()
    .then(async () => {
      await db.destroy();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Error al sembrar datos:", err);
      await db.destroy();
      process.exit(1);
    });
}

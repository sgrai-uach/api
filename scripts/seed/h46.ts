import {
  HASH_VALDIVIA_2026,
  db,
  sql,
  resolverCuadrante,
  resolverFuenteIncidente,
  resolverRol,
  resolverTipoIncidente,
  resolverUsuario,
  upsertUsuarioSeed,
} from "./core";
import { construirDatosFibeSeed } from "./fibe-fixtures";

/**
 * Fixture de datos QA para HU-46 — Informe ALFA oficial de SENAPRED.
 *
 * Crea un escenario completo e idempotente para probar de punta a punta:
 *   1. Teléfono institucional en emisores (`supervisor@valdivia.cl`, `admin@valdivia.cl`).
 *   2. Dos Eventos ATP:
 *      - `ATP-2026-ALFA-01` (ACTIVO, METEOROLOGICA, Alerta Amarilla) con 5 incidentes,
 *        misiones de verificación y cuadrilla, reportes de terreno (incluyendo 1 misión
 *        abierta `MIS-ALFA-V5` para probar captura de sexo/edad en `web-app` PWA),
 *        4 casos FIBE/Asistencia Social (con `integrantes[]` completos, daños LEVE,
 *        MAYOR_NO_HABITABLE y DESTRUCCION_TOTAL, y 1 caso pendiente de FIBE),
 *        1 operativo de prevención y 1 operativo de recuperación con recursos.
 *      - `ATP-2026-ALFA-02` (FINALIZADO, REMOCION_EN_MASA, Alerta Roja) con 1 incidente
 *        y 1 caso FIBE cerrado, para validar el cambio de tipo de evento y filtros históricos.
 *
 * Uso:
 *   npm run seed:h46
 *   npm run db:seed -- --only=h46
 */

const IDS = {
  atp: {
    meteo: "46000000-0000-4000-8000-000000000001",
    remocion: "46000000-0000-4000-8000-000000000002",
  },
  incidentes: {
    inc1: "46010000-0000-4000-8000-000000000001",
    inc2: "46010000-0000-4000-8000-000000000002",
    inc3: "46010000-0000-4000-8000-000000000003",
    inc4: "46010000-0000-4000-8000-000000000004",
    inc5: "46010000-0000-4000-8000-000000000005",
    inc6: "46010000-0000-4000-8000-000000000006",
  },
  misiones: {
    v1: "46020000-0000-4000-8000-000000000001",
    c1: "46020000-0000-4000-8000-000000000002",
    v2: "46020000-0000-4000-8000-000000000003",
    c2: "46020000-0000-4000-8000-000000000004",
    v3: "46020000-0000-4000-8000-000000000005",
    c3: "46020000-0000-4000-8000-000000000006",
    v4: "46020000-0000-4000-8000-000000000007",
    c4: "46020000-0000-4000-8000-000000000008",
    v5: "46020000-0000-4000-8000-000000000009",
    v6: "46020000-0000-4000-8000-000000000010",
  },
  asistencia: {
    as1: "46030000-0000-4000-8000-000000000001",
    as2: "46030000-0000-4000-8000-000000000002",
    as3: "46030000-0000-4000-8000-000000000003",
    as4: "46030000-0000-4000-8000-000000000004",
    as5: "46030000-0000-4000-8000-000000000005",
  },
  prevencion: {
    prev1: "46040000-0000-4000-8000-000000000001",
  },
  recuperacion: {
    rec1: "46050000-0000-4000-8000-000000000001",
  },
} as const;

export const DETALLES_EVALUACION_SEED_H46 = {
  rt1: {
    familias: [
      {
        referencia: "Hogar 1",
        nucleoFamiliarTotal: 2,
        cantidadNinos: 0,
        cantidadAdultosMayores: 0,
        nivelCompromisoVivienda: "LEVE",
        integrantes: [
          { sexo: "H", edad: 42, clasificacionSenapred: "AFECTADAS" },
          { sexo: "M", edad: 40, clasificacionSenapred: "AFECTADAS" },
        ],
      },
    ],
    familiasAfectadas: 1,
    nucleoFamiliarTotal: 2,
    nivelCompromisoVivienda: "LEVE",
  },
  rt4: {
    familias: [
      {
        referencia: "Hogar 1 (Con desglose sexo/edad)",
        nucleoFamiliarTotal: 4,
        cantidadNinos: 2,
        cantidadAdultosMayores: 0,
        nivelCompromisoVivienda: "LEVE",
        contactoNombre: "Roberto Paredes",
        contactoTelefono: "+56971112233",
        integrantes: [
          { sexo: "H", edad: 39, clasificacionSenapred: "AFECTADAS" },
          { sexo: "M", edad: 36, clasificacionSenapred: "AFECTADAS" },
          { sexo: "H", edad: 11, clasificacionSenapred: "AFECTADAS" },
          { sexo: "M", edad: 7, clasificacionSenapred: "AFECTADAS" },
        ],
      },
      {
        referencia: "Hogar 2 (Registro rápido sin desglose)",
        nivelCompromisoVivienda: "LEVE",
        nucleoFamiliarTotal: 3,
        cantidadNinos: 1,
        cantidadAdultosMayores: 1,
        personasDiscapacitadas: 0,
        personasElectrodependientes: 0,
        mascotasAfectadas: 1,
      },
    ],
    familiasAfectadas: 2,
    nucleoFamiliarTotal: 7,
    cantidadNinos: 3,
    cantidadAdultosMayores: 1,
    nivelCompromisoVivienda: "LEVE",
  },
  as1: {
    familias: [
      {
        referencia: "Hogar 1",
        nucleoFamiliarTotal: 4,
        cantidadNinos: 2,
        cantidadAdultosMayores: 0,
        nivelCompromisoVivienda: "LEVE",
        contactoNombre: "Rosa Cárcamo",
        contactoTelefono: "+56911110001",
        integrantes: [
          { sexo: "H", edad: 44, clasificacionSenapred: "AFECTADAS" },
          { sexo: "M", edad: 41, clasificacionSenapred: "AFECTADAS" },
          { sexo: "H", edad: 14, clasificacionSenapred: "AFECTADAS" },
          { sexo: "M", edad: 9, clasificacionSenapred: "AFECTADAS" },
        ],
      },
      {
        referencia: "Hogar 2",
        nucleoFamiliarTotal: 4,
        cantidadNinos: 1,
        cantidadAdultosMayores: 2,
        nivelCompromisoVivienda: "LEVE",
        contactoNombre: "Luis Mancilla",
        contactoTelefono: "+56911110002",
        integrantes: [
          { sexo: "H", edad: 68, clasificacionSenapred: "AFECTADAS" },
          { sexo: "M", edad: 65, clasificacionSenapred: "AFECTADAS" },
          { sexo: "M", edad: 34, clasificacionSenapred: "EVACUADAS" },
          { sexo: "H", edad: 5, clasificacionSenapred: "EVACUADAS" },
        ],
      },
      {
        referencia: "Hogar 3",
        nucleoFamiliarTotal: 3,
        cantidadNinos: 1,
        cantidadAdultosMayores: 0,
        nivelCompromisoVivienda: "LEVE",
        contactoNombre: "Patricia Oyarzún",
        contactoTelefono: "+56911110003",
        integrantes: [
          { sexo: "H", edad: 52, clasificacionSenapred: "AFECTADAS" },
          { sexo: "M", edad: 49, clasificacionSenapred: "AFECTADAS" },
          { sexo: "M", edad: 16, clasificacionSenapred: "AFECTADAS" },
        ],
      },
    ],
    familiasAfectadas: 3,
    nucleoFamiliarTotal: 11,
    cantidadNinos: 4,
    cantidadAdultosMayores: 2,
    nivelCompromisoVivienda: "LEVE",
  },
  as2: {
    familias: [
      {
        referencia: "Hogar 1",
        nucleoFamiliarTotal: 4,
        cantidadNinos: 2,
        cantidadAdultosMayores: 0,
        nivelCompromisoVivienda: "MODERADO",
        contactoNombre: "Sergio Huenchullán",
        integrantes: [
          { sexo: "H", edad: 38, clasificacionSenapred: "DAMNIFICADAS" },
          { sexo: "M", edad: 35, clasificacionSenapred: "DAMNIFICADAS" },
          { sexo: "H", edad: 12, clasificacionSenapred: "DAMNIFICADAS" },
          { sexo: "M", edad: 6, clasificacionSenapred: "DAMNIFICADAS" },
        ],
      },
      {
        referencia: "Hogar 2",
        nucleoFamiliarTotal: 3,
        cantidadNinos: 0,
        cantidadAdultosMayores: 2,
        nivelCompromisoVivienda: "MODERADO",
        contactoNombre: "Elena Márquez",
        integrantes: [
          { sexo: "H", edad: 70, clasificacionSenapred: "DAMNIFICADAS" },
          { sexo: "M", edad: 67, clasificacionSenapred: "DAMNIFICADAS" },
          { sexo: "M", edad: 29, clasificacionSenapred: "DAMNIFICADAS" },
        ],
      },
    ],
    familiasAfectadas: 2,
    nucleoFamiliarTotal: 7,
    cantidadNinos: 2,
    cantidadAdultosMayores: 2,
    nivelCompromisoVivienda: "MODERADO",
  },
  as3: {
    familias: [
      {
        referencia: "Hogar 1",
        nucleoFamiliarTotal: 4,
        cantidadNinos: 2,
        cantidadAdultosMayores: 0,
        nivelCompromisoVivienda: "GRAVE_INHABITABLE",
        contactoNombre: "Daniela Ríos",
        integrantes: [
          { sexo: "H", edad: 31, clasificacionSenapred: "DAMNIFICADAS" },
          { sexo: "M", edad: 30, clasificacionSenapred: "DAMNIFICADAS" },
          { sexo: "H", edad: 8, clasificacionSenapred: "DAMNIFICADAS" },
          { sexo: "M", edad: 4, clasificacionSenapred: "DAMNIFICADAS" },
        ],
      },
    ],
    familiasAfectadas: 1,
    nucleoFamiliarTotal: 4,
    cantidadNinos: 2,
    cantidadAdultosMayores: 0,
    nivelCompromisoVivienda: "GRAVE_INHABITABLE",
  },
  as4: {
    familias: [
      {
        referencia: "Hogar 1",
        nucleoFamiliarTotal: 4,
        cantidadNinos: 1,
        cantidadAdultosMayores: 0,
        nivelCompromisoVivienda: "LEVE",
        contactoNombre: "Héctor Navarro",
        integrantes: [
          { sexo: "H", edad: 46, clasificacionSenapred: "AFECTADAS" },
          { sexo: "M", edad: 43, clasificacionSenapred: "AFECTADAS" },
          { sexo: "M", edad: 21, clasificacionSenapred: "AFECTADAS" },
          { sexo: "M", edad: 13, clasificacionSenapred: "AFECTADAS" },
        ],
      },
    ],
    familiasAfectadas: 1,
    nucleoFamiliarTotal: 4,
    cantidadNinos: 1,
    cantidadAdultosMayores: 0,
    nivelCompromisoVivienda: "LEVE",
  },
  as5: {
    familias: [
      {
        referencia: "Hogar 1 Cutipay",
        nucleoFamiliarTotal: 3,
        cantidadNinos: 1,
        cantidadAdultosMayores: 0,
        nivelCompromisoVivienda: "MODERADO",
        integrantes: [
          { sexo: "H", edad: 50, clasificacionSenapred: "DAMNIFICADAS" },
          { sexo: "M", edad: 48, clasificacionSenapred: "DAMNIFICADAS" },
          { sexo: "H", edad: 15, clasificacionSenapred: "DAMNIFICADAS" },
        ],
      },
      {
        referencia: "Hogar 2 Cutipay",
        nucleoFamiliarTotal: 3,
        cantidadNinos: 1,
        cantidadAdultosMayores: 0,
        nivelCompromisoVivienda: "MODERADO",
        integrantes: [
          { sexo: "H", edad: 62, clasificacionSenapred: "DAMNIFICADAS" },
          { sexo: "M", edad: 59, clasificacionSenapred: "DAMNIFICADAS" },
          { sexo: "M", edad: 10, clasificacionSenapred: "DAMNIFICADAS" },
        ],
      },
    ],
    familiasAfectadas: 2,
    nucleoFamiliarTotal: 6,
    cantidadNinos: 2,
    cantidadAdultosMayores: 0,
    nivelCompromisoVivienda: "MODERADO",
  },
} as const;

const DIAS_MS = 24 * 60 * 60 * 1000;

function fechaHaceDias(diasAtras: number, horaUtc = 14, minutoUtc = 0): Date {
  const base = new Date(Date.now() - diasAtras * DIAS_MS);
  base.setUTCHours(horaUtc, minutoUtc, 0, 0);
  return base;
}

function fechaEnDias(diasAdelante: number, horaUtc = 23, minutoUtc = 59): Date {
  const base = new Date(Date.now() + diasAdelante * DIAS_MS);
  base.setUTCHours(horaUtc, minutoUtc, 0, 0);
  return base;
}

async function limpiarRegistrosOperacionalesFixture(): Promise<void> {
  await sql`
    DELETE FROM reporte_terreno
    WHERE mision_id IN (
      SELECT id FROM mision WHERE codigo LIKE 'MIS-ALFA-%'
    )
  `.execute(db);

  await sql`
    DELETE FROM mision_hito
    WHERE mision_id IN (
      SELECT id FROM mision WHERE codigo LIKE 'MIS-ALFA-%'
    )
  `.execute(db);

  await sql`
    DELETE FROM notificaciones_mision
    WHERE mision_id IN (
      SELECT id FROM mision WHERE codigo LIKE 'MIS-ALFA-%'
    )
  `.execute(db);

  await sql`
    DELETE FROM mision
    WHERE codigo LIKE 'MIS-ALFA-%'
       OR incidente_id IN (SELECT id FROM incidente WHERE codigo LIKE 'INC-ALFA-%')
  `.execute(db);

  await sql`
    DELETE FROM evento_asistencia_social
    WHERE codigo LIKE 'AS-ALFA-%'
       OR UPPER(TRIM(folio_fibe)) LIKE 'FIBE-ALFA-2026-%'
       OR incidente_id IN (SELECT id FROM incidente WHERE codigo LIKE 'INC-ALFA-%')
  `.execute(db);

  await sql`
    DELETE FROM evento_prevencion_recurso
    WHERE evento_prevencion_id IN (
      SELECT id FROM evento_prevencion WHERE codigo LIKE 'PREV-ALFA-%'
    )
  `.execute(db);

  await sql`
    DELETE FROM evento_prevencion
    WHERE codigo LIKE 'PREV-ALFA-%'
  `.execute(db);

  await sql`
    DELETE FROM recuperacion_recurso
    WHERE recuperacion_id IN (
      SELECT id FROM recuperacion WHERE codigo LIKE 'REC-ALFA-%'
    )
  `.execute(db);

  await sql`
    DELETE FROM recuperacion
    WHERE codigo LIKE 'REC-ALFA-%'
  `.execute(db);

  await sql`
    DELETE FROM incidente
    WHERE codigo LIKE 'INC-ALFA-%'
  `.execute(db);
}

async function upsertEventoAtpFixture(params: {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string;
  tipoAmenaza: string;
  nivelAlerta: "VERDE" | "AMARILLA" | "ROJA";
  fechaInicio: Date;
  fechaTermino: Date;
  estado: "ACTIVO" | "FINALIZADO";
  creadoPorId: string;
  cuadranteIds: string[];
}): Promise<string> {
  const res = await sql<{ id: string }>`
    INSERT INTO evento_atp (
      id, codigo, nombre, descripcion, tipo_amenaza, nivel_alerta,
      fecha_inicio, fecha_termino, estado, creado_por_id, creado_en, actualizado_en
    )
    VALUES (
      ${params.id}::uuid,
      ${params.codigo},
      ${params.nombre},
      ${params.descripcion},
      ${params.tipoAmenaza},
      ${params.nivelAlerta},
      ${params.fechaInicio},
      ${params.fechaTermino},
      ${params.estado},
      ${params.creadoPorId}::uuid,
      CURRENT_TIMESTAMP,
      CURRENT_TIMESTAMP
    )
    ON CONFLICT (codigo) DO UPDATE SET
      nombre = EXCLUDED.nombre,
      descripcion = EXCLUDED.descripcion,
      tipo_amenaza = EXCLUDED.tipo_amenaza,
      nivel_alerta = EXCLUDED.nivel_alerta,
      fecha_inicio = EXCLUDED.fecha_inicio,
      fecha_termino = EXCLUDED.fecha_termino,
      estado = EXCLUDED.estado,
      actualizado_en = CURRENT_TIMESTAMP
    RETURNING id
  `.execute(db);

  const eventoId = res.rows[0]?.id ?? params.id;

  await sql`
    DELETE FROM evento_atp_cuadrante
    WHERE evento_atp_id = ${eventoId}::uuid
  `.execute(db);

  for (const delId of params.cuadranteIds) {
    await sql`
      INSERT INTO evento_atp_cuadrante (evento_atp_id, cuadrante_id)
      VALUES (${eventoId}::uuid, ${delId}::uuid)
      ON CONFLICT (evento_atp_id, cuadrante_id) DO NOTHING
    `.execute(db);
  }

  return eventoId;
}

export async function sembrarFixtureH46(): Promise<void> {
  console.log("Iniciando fixture QA HU-46 (Informe ALFA oficial SENAPRED)...");

  // 1. Teléfono de contacto para emisores (Sección 1 CONTACTO) si aún no tienen
  await sql`
    UPDATE usuario
    SET telefono = '+56632288600'
    WHERE email IN ('supervisor@valdivia.cl', 'admin@valdivia.cl')
      AND (telefono IS NULL OR TRIM(telefono) = '' OR telefono LIKE '% %')
  `.execute(db);

  // 2. Resolver cuadrantes y usuarios base
  const [delNorte, delSur, delCosta, delCalleCalle] = await Promise.all([
    resolverCuadrante("CUA_NORTE"),
    resolverCuadrante("CUA_SUR"),
    resolverCuadrante("CUA_COSTA"),
    resolverCuadrante("CUA_CALLE_CALLE"),
  ]);

  const [admin, encargado, rolAsistente] = await Promise.all([
    resolverUsuario("admin@valdivia.cl"),
    resolverUsuario("encargado@valdivia.cl"),
    resolverRol("ASISTENTE_SOCIAL"),
  ]);

  const asistenteSocial1Id = await upsertUsuarioSeed({
    id: "00000000-0000-4000-8000-000000000019",
    rut: "17444555-9",
    nombres: "Claudia",
    apellidos: "Rojas Vidal",
    email: "asistente.social@valdivia.cl",
    rolId: rolAsistente.id,
    cuadranteId: delSur.id,
    passwordHash: HASH_VALDIVIA_2026,
    telefono: "+56984000001",
    activo: true,
    estadoOperativo: "disponible",
  });

  const asistente2 = await db
    .selectFrom("usuario")
    .select(["id"])
    .where("email", "=", "asistente.social2@valdivia.cl")
    .executeTakeFirst();
  const asistenteSocial2Id = asistente2?.id ?? asistenteSocial1Id;

  const [
    tipoInundacion,
    tipoDeslizamiento,
    tipoArbol,
    tipoAnegamiento,
    fuenteLlamada,
    fuenteChatbot,
    fuenteTerreno,
  ] = await Promise.all([
    resolverTipoIncidente("inundac"),
    resolverTipoIncidente("desliz"),
    resolverTipoIncidente("árbol", "arbol"),
    resolverTipoIncidente("anegam"),
    resolverFuenteIncidente("LLAMADA_TELEFONICA"),
    resolverFuenteIncidente("CHATBOT"),
    resolverFuenteIncidente("FUNCIONARIO_TERRENO"),
  ]);

  // 3. Resolver patrullas, cuadrillas y recursos existentes (con fallback seguro)
  const [patrullas, cuadrillas, recursos] = await Promise.all([
    db
      .selectFrom("patrulla_verificadora")
      .select(["id", "codigo", "cuadrante_id", "usuario_lider_id"])
      .where("eliminado_en", "is", null)
      .execute(),
    db
      .selectFrom("cuadrilla")
      .select(["id", "nombre", "cuadrante_id"])
      .where("eliminado_en", "is", null)
      .execute(),
    db
      .selectFrom("recurso")
      .select(["id", "nombre"])
      .where("eliminado_en", "is", null)
      .execute(),
  ]);

  const patrullaPorDel = (delId: string) =>
    patrullas.find((p) => p.cuadrante_id === delId) ?? patrullas[0] ?? null;
  const cuadrillaPorDel = (delId: string) =>
    cuadrillas.find((c) => c.cuadrante_id === delId) ?? cuadrillas[0] ?? null;

  const patSur = patrullaPorDel(delSur.id);
  const patNorte = patrullaPorDel(delNorte.id);
  const patCalle = patrullaPorDel(delCalleCalle.id);
  const patCosta = patrullaPorDel(delCosta.id);

  const cuadSur = cuadrillaPorDel(delSur.id);
  const cuadNorte = cuadrillaPorDel(delNorte.id);
  const cuadCalle = cuadrillaPorDel(delCalleCalle.id);
  const cuadCosta = cuadrillaPorDel(delCosta.id);

  const recursoMotobomba =
    recursos.find((r) => r.nombre.toLowerCase().includes("motobomba")) ?? recursos[0] ?? null;
  const recursoGenerador =
    recursos.find((r) => r.nombre.toLowerCase().includes("generador")) ??
    recursos[1] ??
    recursos[0] ??
    null;

  // 4. Limpiar datos operacionales previos del fixture H46
  await limpiarRegistrosOperacionalesFixture();

  // 5. Upsert de los 2 Eventos ATP
  // Hace 2 días a las 05:00 hora local Chile (aprox 08:00 UTC en verano CLST / 09:00 UTC en invierno CLT)
  const fechaInicioAtp1 = fechaHaceDias(2, 8, 0);
  const fechaTerminoAtp1 = fechaEnDias(5, 23, 59);

  const atp1Id = await upsertEventoAtpFixture({
    id: IDS.atp.meteo,
    codigo: "ATP-2026-ALFA-01",
    nombre: "Lluvias intensas y vientos moderados",
    descripcion:
      "Sistema frontal frío con precipitaciones intensas y vientos moderados en la comuna de Valdivia, generando anegamientos de viviendas, caída de árboles y puntos críticos viales.",
    tipoAmenaza: "METEOROLOGICA",
    nivelAlerta: "AMARILLA",
    fechaInicio: fechaInicioAtp1,
    fechaTermino: fechaTerminoAtp1,
    estado: "ACTIVO",
    creadoPorId: admin.id,
    cuadranteIds: [delNorte.id, delSur.id, delCosta.id, delCalleCalle.id],
  });

  const atp2Id = await upsertEventoAtpFixture({
    id: IDS.atp.remocion,
    codigo: "ATP-2026-ALFA-02",
    nombre: "Remoción en masa sector Niebla - Cutipay",
    descripcion:
      "Deslizamiento de ladera saturada por lluvias previas afectando viviendas y conectividad en el borde costero de Valdivia.",
    tipoAmenaza: "REMOCION_EN_MASA",
    nivelAlerta: "ROJA",
    fechaInicio: fechaHaceDias(20, 11, 30),
    fechaTermino: fechaHaceDias(15, 22, 0),
    estado: "FINALIZADO",
    creadoPorId: admin.id,
    cuadranteIds: [delCosta.id],
  });

  // 6. Insertar 6 incidentes (5 en ATP-2026-ALFA-01 + 1 en ATP-2026-ALFA-02)
  const hace2Dias = fechaHaceDias(2, 10, 15);
  const hace1Dia = fechaHaceDias(1, 14, 30);
  const hoy = new Date();
  const hace19Dias = fechaHaceDias(19, 13, 0);

  await sql`
    INSERT INTO incidente (
      id, codigo, codigo_seguimiento, folio, tipo_incidente_id, cuadrante_id,
      fuente_incidente_id, tipo_afectacion, descripcion, direccion_texto,
      latitud, longitud, ubicacion, estado, prioridad, prioridad_sugerida,
      requiere_asistencia_social, fuente_origen, creado_por_id, encargado_id,
      evento_atp_id, creado_en, actualizado_en
    )
    VALUES
      (
        ${IDS.incidentes.inc1}::uuid, 'INC-ALFA-01', 'ALFA0001', 'FOL-ALFA-01',
        ${tipoInundacion.id}::uuid, ${delSur.id}::uuid, ${fuenteLlamada.id}::uuid,
        'Anegamiento de viviendas',
        'Anegamiento en pasaje residencial por colapso de colector de aguas lluvias.',
        'Pasaje Los Robles 240, Sector Angachilla, Valdivia',
        -39.8456, -73.2389, ST_SetSRID(ST_MakePoint(-73.2389, -39.8456), 4326),
        'RESUELTO', 'ALTA', 'ALTA', true, 'LLAMADA_TELEFONICA',
        ${admin.id}::uuid, ${encargado.id}::uuid, ${atp1Id}::uuid,
        ${hace2Dias}, ${hace1Dia}
      ),
      (
        ${IDS.incidentes.inc2}::uuid, 'INC-ALFA-02', 'ALFA0002', 'FOL-ALFA-02',
        ${tipoAnegamiento.id}::uuid, ${delNorte.id}::uuid, ${fuenteChatbot.id}::uuid,
        'Inundación por desborde de canal',
        'Ingreso de agua a viviendas de primer piso en población El Laurel.',
        'Av. Pedro Aguirre Cerda 1420, Las Ánimas, Valdivia',
        -39.8052, -73.2295, ST_SetSRID(ST_MakePoint(-73.2295, -39.8052), 4326),
        'EN_ATENCION', 'CRITICA', 'CRITICA', true, 'CHATBOT',
        ${admin.id}::uuid, ${encargado.id}::uuid, ${atp1Id}::uuid,
        ${hace1Dia}, ${hoy}
      ),
      (
        ${IDS.incidentes.inc3}::uuid, 'INC-ALFA-03', 'ALFA0003', 'FOL-ALFA-03',
        ${tipoArbol.id}::uuid, ${delCalleCalle.id}::uuid, ${fuenteTerreno.id}::uuid,
        'Caída de árbol sobre vivienda',
        'Árbol de gran envergadura derribado por rachas de viento sobre techumbre.',
        'Calle Los Alerces 1420, Sector Collico, Valdivia',
        -39.8174, -73.2145, ST_SetSRID(ST_MakePoint(-73.2145, -39.8174), 4326),
        'RESUELTO', 'ALTA', 'ALTA', true, 'FUNCIONARIO_TERRENO',
        ${admin.id}::uuid, ${encargado.id}::uuid, ${atp1Id}::uuid,
        ${hace1Dia}, ${hoy}
      ),
      (
        ${IDS.incidentes.inc4}::uuid, 'INC-ALFA-04', 'ALFA0004', 'FOL-ALFA-04',
        ${tipoAnegamiento.id}::uuid, ${delCosta.id}::uuid, ${fuenteLlamada.id}::uuid,
        'Anegamiento de calzada y acceso domiciliario',
        'Agua acumulada en acceso a viviendas sector costero sin daño estructural mayor.',
        'Camino a Niebla Km 4, Sector Torobayo, Valdivia',
        -39.8451, -73.2812, ST_SetSRID(ST_MakePoint(-73.2812, -39.8451), 4326),
        'EN_ATENCION', 'MEDIA', 'MEDIA', false, 'LLAMADA_TELEFONICA',
        ${admin.id}::uuid, ${encargado.id}::uuid, ${atp1Id}::uuid,
        ${hace1Dia}, ${hoy}
      ),
      (
        ${IDS.incidentes.inc5}::uuid, 'INC-ALFA-05', 'ALFA0005', 'FOL-ALFA-05',
        ${tipoInundacion.id}::uuid, ${delSur.id}::uuid, ${fuenteChatbot.id}::uuid,
        'Filtración y anegamiento en verificación',
        'Incidente abierto para prueba en terreno de captura de sexo y edad desde la PWA.',
        'Av. Circunvalación Sur 1850, Valdivia',
        -39.8492, -73.2318, ST_SetSRID(ST_MakePoint(-73.2318, -39.8492), 4326),
        'VERIFICANDO', 'MEDIA', NULL, false, 'CHATBOT',
        ${admin.id}::uuid, ${encargado.id}::uuid, ${atp1Id}::uuid,
        ${hoy}, ${hoy}
      ),
      (
        ${IDS.incidentes.inc6}::uuid, 'INC-ALFA-06', 'ALFA0006', 'FOL-ALFA-06',
        ${tipoDeslizamiento.id}::uuid, ${delCosta.id}::uuid, ${fuenteTerreno.id}::uuid,
        'Remoción en masa sobre viviendas',
        'Deslizamiento de tierra en ladera afectando dos viviendas en sector Cutipay.',
        'Ruta T-350 Km 11, Sector Cutipay, Valdivia',
        -39.8562, -73.3321, ST_SetSRID(ST_MakePoint(-73.3321, -39.8562), 4326),
        'RESUELTO', 'CRITICA', 'CRITICA', true, 'FUNCIONARIO_TERRENO',
        ${admin.id}::uuid, ${encargado.id}::uuid, ${atp2Id}::uuid,
        ${hace19Dias}, ${hace19Dias}
      )
  `.execute(db);

  // 7. Insertar misiones (verificación + cuadrilla, incluyendo MIS-ALFA-V5 EN_CURSO para PWA)
  await sql`
    INSERT INTO mision (
      id, codigo, titulo, descripcion, tipo_mision, estado, prioridad,
      incidente_id, patrulla_id, cuadrilla_id, encargado_id, creado_por_id,
      fecha_inicio, fecha_cierre, creado_en, actualizado_en
    )
    VALUES
      (
        ${IDS.misiones.v1}::uuid, 'MIS-ALFA-V1', 'Verificación Angachilla',
        'Verificación en terreno INC-ALFA-01', 'VERIFICACION', 'COMPLETADA', 'ALTA',
        ${IDS.incidentes.inc1}::uuid, ${patSur?.id ?? null}::uuid, NULL,
        ${encargado.id}::uuid, ${encargado.id}::uuid, ${hace2Dias}, ${hace2Dias}, ${hace2Dias}, ${hace2Dias}
      ),
      (
        ${IDS.misiones.c1}::uuid, 'MIS-ALFA-C1', 'Achique de aguas Angachilla',
        'Despliegue motobomba INC-ALFA-01', 'ATENCION_CUADRILLA', 'COMPLETADA', 'ALTA',
        ${IDS.incidentes.inc1}::uuid, NULL, ${cuadSur?.id ?? null}::uuid,
        ${encargado.id}::uuid, ${encargado.id}::uuid, ${hace2Dias}, ${hace1Dia}, ${hace2Dias}, ${hace1Dia}
      ),
      (
        ${IDS.misiones.v2}::uuid, 'MIS-ALFA-V2', 'Verificación Las Ánimas',
        'Verificación en terreno INC-ALFA-02', 'VERIFICACION', 'COMPLETADA', 'CRITICA',
        ${IDS.incidentes.inc2}::uuid, ${patNorte?.id ?? null}::uuid, NULL,
        ${encargado.id}::uuid, ${encargado.id}::uuid, ${hace1Dia}, ${hace1Dia}, ${hace1Dia}, ${hace1Dia}
      ),
      (
        ${IDS.misiones.c2}::uuid, 'MIS-ALFA-C2', 'Despeje de colectores Las Ánimas',
        'Atención cuadrilla INC-ALFA-02', 'ATENCION_CUADRILLA', 'EN_CURSO', 'CRITICA',
        ${IDS.incidentes.inc2}::uuid, NULL, ${cuadNorte?.id ?? null}::uuid,
        ${encargado.id}::uuid, ${encargado.id}::uuid, ${hace1Dia}, NULL, ${hace1Dia}, ${hoy}
      ),
      (
        ${IDS.misiones.v3}::uuid, 'MIS-ALFA-V3', 'Verificación Collico',
        'Verificación en terreno INC-ALFA-03', 'VERIFICACION', 'COMPLETADA', 'ALTA',
        ${IDS.incidentes.inc3}::uuid, ${patCalle?.id ?? null}::uuid, NULL,
        ${encargado.id}::uuid, ${encargado.id}::uuid, ${hace1Dia}, ${hace1Dia}, ${hace1Dia}, ${hace1Dia}
      ),
      (
        ${IDS.misiones.c3}::uuid, 'MIS-ALFA-C3', 'Retiro de árbol Collico',
        'Trozado y retiro de árbol INC-ALFA-03', 'ATENCION_CUADRILLA', 'COMPLETADA', 'ALTA',
        ${IDS.incidentes.inc3}::uuid, NULL, ${cuadCalle?.id ?? null}::uuid,
        ${encargado.id}::uuid, ${encargado.id}::uuid, ${hace1Dia}, ${hoy}, ${hace1Dia}, ${hoy}
      ),
      (
        ${IDS.misiones.v4}::uuid, 'MIS-ALFA-V4', 'Verificación Torobayo',
        'Verificación en terreno INC-ALFA-04', 'VERIFICACION', 'COMPLETADA', 'MEDIA',
        ${IDS.incidentes.inc4}::uuid, ${patCosta?.id ?? null}::uuid, NULL,
        ${encargado.id}::uuid, ${encargado.id}::uuid, ${hace1Dia}, ${hace1Dia}, ${hace1Dia}, ${hace1Dia}
      ),
      (
        ${IDS.misiones.c4}::uuid, 'MIS-ALFA-C4', 'Canalización aguas Torobayo',
        'Atención cuadrilla INC-ALFA-04', 'ATENCION_CUADRILLA', 'EN_CURSO', 'MEDIA',
        ${IDS.incidentes.inc4}::uuid, NULL, ${cuadCosta?.id ?? null}::uuid,
        ${encargado.id}::uuid, ${encargado.id}::uuid, ${hace1Dia}, NULL, ${hace1Dia}, ${hoy}
      ),
      (
        ${IDS.misiones.v5}::uuid, 'MIS-ALFA-V5', 'Verificación Circunvalación Sur (Prueba PWA)',
        'Misión abierta para probar captura de sexo/edad en terreno desde web-app.',
        'VERIFICACION', 'EN_CURSO', 'MEDIA',
        ${IDS.incidentes.inc5}::uuid, ${patSur?.id ?? null}::uuid, NULL,
        ${encargado.id}::uuid, ${encargado.id}::uuid, ${hoy}, NULL, ${hoy}, ${hoy}
      ),
      (
        ${IDS.misiones.v6}::uuid, 'MIS-ALFA-V6', 'Verificación remoción en masa Cutipay',
        'Verificación en terreno INC-ALFA-06', 'VERIFICACION', 'COMPLETADA', 'CRITICA',
        ${IDS.incidentes.inc6}::uuid, ${patCosta?.id ?? null}::uuid, NULL,
        ${encargado.id}::uuid, ${encargado.id}::uuid, ${hace19Dias}, ${hace19Dias}, ${hace19Dias}, ${hace19Dias}
      )
  `.execute(db);

  // 8. Reportes de terreno (con detalles_evaluacion, narrativas y horas_hombre)
  const detallesRt1 = JSON.stringify(DETALLES_EVALUACION_SEED_H46.rt1);
  const detallesRt4 = JSON.stringify(DETALLES_EVALUACION_SEED_H46.rt4);

  const evalSurId = patSur?.usuario_lider_id ?? encargado.id;
  const evalNorteId = patNorte?.usuario_lider_id ?? encargado.id;
  const evalCalleId = patCalle?.usuario_lider_id ?? encargado.id;
  const evalCostaId = patCosta?.usuario_lider_id ?? encargado.id;

  await sql`
    INSERT INTO reporte_terreno (
      mision_id, evaluador_id, tipo_reporte, dictamen, requiere_asistencia_social,
      resumen_tecnico, acciones_realizadas, requiere_apoyo_adicional,
      detalle_apoyo_requerido, danos_estimados, observaciones,
      personas_afectadas, estado_terreno, version_reporte, es_rectificacion,
      prioridad_sugerida, prioridad_asignada, detalles_evaluacion, horas_hombre,
      creado_en, actualizado_en
    )
    VALUES
      (
        ${IDS.misiones.v1}::uuid, ${evalSurId}::uuid, 'EVALUACION_PRIORIDAD', 'REQUIERE_CUADRILLA', true,
        'Anegamiento de patio y primer nivel por obstrucción de cámara de aguas lluvias.',
        'Evacuación de aguas lluvias de viviendas afectadas mediante motobombas',
        true, '12 kit de aseo y desinfección - 12 cajas de alimento',
        'Humedad en pisos y zócalos de 3 viviendas', 'Derivado a Asistencia Social para FIBE.',
        11, 'CRITICO', 1, false, 'ALTA', 'ALTA', ${detallesRt1}::jsonb, 6,
        ${hace2Dias}, ${hace2Dias}
      ),
      (
        ${IDS.misiones.v2}::uuid, ${evalNorteId}::uuid, 'EVALUACION_PRIORIDAD', 'REQUIERE_CUADRILLA', true,
        'Desborde de canal interior con ingreso de agua servida y lluvia a 2 viviendas.',
        'Despeje de colectores y aseguramiento perimetral de viviendas',
        true, '5 kit de habitabilidad - 8 cajas de alimento',
        'Daño mayor en tabiquería y enseres', 'Familias requieren ficha FIBE prioritaria.',
        7, 'CRITICO', 1, false, 'CRITICA', 'CRITICA', '{}'::jsonb, 8,
        ${hace1Dia}, ${hace1Dia}
      ),
      (
        ${IDS.misiones.v3}::uuid, ${evalCalleId}::uuid, 'EVALUACION_PRIORIDAD', 'REQUIERE_CUADRILLA', true,
        'Caída de pino sobre cubierta de vivienda provocando colapso parcial de techumbre.',
        'Trozado y retiro de árbol sobre techumbre e instalación de polietileno de emergencia',
        true, '10 kit hombre - 12 kit mujer - 8 kit infantil',
        'Destrucción total de techumbre y daño estructural en vivienda', 'Vivienda inhabitable.',
        4, 'CRITICO', 1, false, 'ALTA', 'ALTA', '{}'::jsonb, 5,
        ${hace1Dia}, ${hace1Dia}
      ),
      (
        ${IDS.misiones.v4}::uuid, ${evalCostaId}::uuid, 'EVALUACION_PRIORIDAD', 'REQUIERE_CUADRILLA', false,
        'Anegamiento leve en acceso a dos viviendas en Torobayo.',
        'Habilitación de zanja de drenaje superficial',
        false, NULL, 'Sin daño estructural en viviendas', 'Monitoreo durante marea alta.',
        7, 'ESTABLE', 1, false, 'MEDIA', 'MEDIA', ${detallesRt4}::jsonb, 4,
        ${hace1Dia}, ${hace1Dia}
      ),
      (
        ${IDS.misiones.v6}::uuid, ${evalCostaId}::uuid, 'EVALUACION_PRIORIDAD', 'REQUIERE_CUADRILLA', true,
        'Deslizamiento de tierra sobre patio trasero y muro de contención.',
        'Aislamiento preventivo del perímetro y retiro de material desplazado',
        true, '6 cajas de alimento - 2 kit de habitabilidad',
        'Compromiso moderado en muro posterior de dos viviendas', 'Evento cerrado tras evaluación.',
        6, 'CONTROLADO', 1, false, 'CRITICA', 'CRITICA', '{}'::jsonb, 10,
        ${hace19Dias}, ${hace19Dias}
      )
  `.execute(db);

  // 9. Casos de Asistencia Social / FIBE con integrantes sexo/edad
  const detallesAs1 = JSON.stringify(DETALLES_EVALUACION_SEED_H46.as1);
  const detallesAs2 = JSON.stringify(DETALLES_EVALUACION_SEED_H46.as2);
  const detallesAs3 = JSON.stringify(DETALLES_EVALUACION_SEED_H46.as3);
  const detallesAs4 = JSON.stringify(DETALLES_EVALUACION_SEED_H46.as4);
  const detallesAs5 = JSON.stringify(DETALLES_EVALUACION_SEED_H46.as5);

  const datosFibeAs1 = JSON.stringify(
    construirDatosFibeSeed({
      nombreEmergencia: "Sistema Frontal Otoño-Invierno Valdivia 2026",
      calle: "Pasaje Los Robles",
      numero: "240",
      poblacionSectorVilla: "Sector Angachilla",
      telefono1: "+56911110001",
      encuestadoNombre: "Rosa Cárcamo",
      encuestadoRut: "14555111-0",
      encuestadorNombre: "Claudia Rojas Vidal",
      encuestadorRut: "17444555-9",
      afectacionVivienda: "POCO_AFECTADA",
      cantidadIntegrantes: 4,
      observaciones: "Fichas FIBE levantadas en terreno; se entregan kits de aseo y cajas de alimento.",
    })
  );
  const datosFibeAs2 = JSON.stringify(
    construirDatosFibeSeed({
      nombreEmergencia: "Sistema Frontal Otoño-Invierno Valdivia 2026",
      calle: "Av. Pedro Aguirre Cerda",
      numero: "1420",
      poblacionSectorVilla: "Las Ánimas",
      telefono1: "+56922220002",
      encuestadoNombre: "Sergio Huenchullán",
      encuestadoRut: "15333222-3",
      encuestadorNombre: "Claudia Rojas Vidal",
      encuestadorRut: "17444555-9",
      afectacionVivienda: "MUY_AFECTADA",
      cantidadIntegrantes: 4,
      observaciones: "Viviendas con daño mayor no habitable; familias acogidas en red de apoyo familiar.",
    })
  );
  const datosFibeAs3 = JSON.stringify(
    construirDatosFibeSeed({
      nombreEmergencia: "Sistema Frontal Otoño-Invierno Valdivia 2026",
      calle: "Calle Los Alerces",
      numero: "1420",
      poblacionSectorVilla: "Sector Collico",
      telefono1: "+56933330003",
      encuestadoNombre: "Daniela Ríos",
      encuestadoRut: "17888999-0",
      encuestadorNombre: "Claudia Rojas Vidal",
      encuestadorRut: "17444555-9",
      afectacionVivienda: "DESTRUIDA",
      cantidadIntegrantes: 4,
      observaciones: "Vivienda destruida por caída de árbol; ficha FIBE cerrada y remitida a DGRD.",
    })
  );
  const datosFibeAs5 = JSON.stringify(
    construirDatosFibeSeed({
      nombreEmergencia: "Remoción en Masa Sector Costero",
      calle: "Ruta T-350",
      numero: "Km 11",
      poblacionSectorVilla: "Sector Cutipay",
      telefono1: "+56955550005",
      zona: "RURAL",
      encuestadoNombre: "Marta Gómez",
      encuestadoRut: "12999888-1",
      encuestadorNombre: "Claudia Rojas Vidal",
      encuestadorRut: "17444555-9",
      afectacionVivienda: "MEDIANAMENTE_AFECTADA",
      cantidadIntegrantes: 3,
      observaciones: "Evaluación FIBE cerrada para remoción en masa sector costero.",
    })
  );

  await sql`
    INSERT INTO evento_asistencia_social (
      id, codigo, descripcion, tipo_afectacion, personas_afectadas, familias_afectadas,
      direccion_texto, latitud, longitud, ubicacion,
      contacto_nombre, contacto_telefono, contacto_rut,
      prioridad, estado, incidente_id, cuadrante_id, asistente_social_id, evento_atp_id,
      detalles_evaluacion, datos_fibe, folio_fibe, nivel_dano_vivienda, observaciones_fibe,
      fibe_registrada_en, fibe_registrada_por_id, creado_por_id, actualizado_por_id,
      creado_en, actualizado_en
    )
    VALUES
      (
        ${IDS.asistencia.as1}::uuid, 'AS-ALFA-01',
        'Tres familias afectadas por anegamiento en Pasaje Los Robles, Angachilla.',
        'VIVIENDA_ANEGADA', 11, 3,
        'Pasaje Los Robles 240, Sector Angachilla, Valdivia',
        -39.8456, -73.2389, ST_SetSRID(ST_MakePoint(-73.2389, -39.8456), 4326),
        'Rosa Cárcamo', '+56911110001', '14555111-0',
        'ALTA', 'EN_EVALUACION_FIBE', ${IDS.incidentes.inc1}::uuid, ${delSur.id}::uuid,
        ${asistenteSocial1Id}::uuid, ${atp1Id}::uuid,
        ${detallesAs1}::jsonb, ${datosFibeAs1}::jsonb, 'FIBE-ALFA-2026-001', 'LEVE',
        'Fichas FIBE levantadas en terreno; se entregan kits de aseo y cajas de alimento.',
        ${hace1Dia}, ${asistenteSocial1Id}::uuid, ${encargado.id}::uuid, ${asistenteSocial1Id}::uuid,
        ${hace2Dias}, ${hace1Dia}
      ),
      (
        ${IDS.asistencia.as2}::uuid, 'AS-ALFA-02',
        'Dos familias damnificadas por desborde de canal en Las Ánimas.',
        'VIVIENDA_ANEGADA', 7, 2,
        'Av. Pedro Aguirre Cerda 1420, Las Ánimas, Valdivia',
        -39.8052, -73.2295, ST_SetSRID(ST_MakePoint(-73.2295, -39.8052), 4326),
        'Sergio Huenchullán', '+56922220002', '15333222-3',
        'CRITICA', 'EN_EVALUACION_FIBE', ${IDS.incidentes.inc2}::uuid, ${delNorte.id}::uuid,
        ${asistenteSocial1Id}::uuid, ${atp1Id}::uuid,
        ${detallesAs2}::jsonb, ${datosFibeAs2}::jsonb, 'FIBE-ALFA-2026-002', 'MAYOR_NO_HABITABLE',
        'Viviendas con daño mayor no habitable; familias acogidas en red de apoyo familiar.',
        ${hace1Dia}, ${asistenteSocial1Id}::uuid, ${encargado.id}::uuid, ${asistenteSocial1Id}::uuid,
        ${hace1Dia}, ${hoy}
      ),
      (
        ${IDS.asistencia.as3}::uuid, 'AS-ALFA-03',
        'Familia damnificada por caída de árbol con destrucción total de vivienda en Collico.',
        'VOLADURA_TECHUMBRE', 4, 1,
        'Calle Los Alerces 1420, Sector Collico, Valdivia',
        -39.8174, -73.2145, ST_SetSRID(ST_MakePoint(-73.2145, -39.8174), 4326),
        'Daniela Ríos', '+56933330003', '17888999-0',
        'ALTA', 'FINALIZADO', ${IDS.incidentes.inc3}::uuid, ${delCalleCalle.id}::uuid,
        ${asistenteSocial2Id}::uuid, ${atp1Id}::uuid,
        ${detallesAs3}::jsonb, ${datosFibeAs3}::jsonb, 'FIBE-ALFA-2026-003', 'DESTRUCCION_TOTAL',
        'Vivienda destruida por caída de árbol; ficha FIBE cerrada y remitida a DGRD.',
        ${hoy}, ${asistenteSocial2Id}::uuid, ${encargado.id}::uuid, ${asistenteSocial2Id}::uuid,
        ${hace1Dia}, ${hoy}
      ),
      (
        ${IDS.asistencia.as4}::uuid, 'AS-ALFA-04',
        'Caso asignado pendiente de registro FIBE para probar alerta en Observaciones y modal FIBE.',
        'ANEGAMIENTO', 4, 1,
        'Av. España 890, Las Ánimas, Valdivia',
        -39.8065, -73.2261, ST_SetSRID(ST_MakePoint(-73.2261, -39.8065), 4326),
        'Héctor Navarro', '+56944440004', '13444555-6',
        'MEDIA', 'ASIGNADO', NULL, ${delNorte.id}::uuid,
        ${asistenteSocial1Id}::uuid, ${atp1Id}::uuid,
        ${detallesAs4}::jsonb, NULL, NULL, NULL, NULL,
        NULL, NULL, ${encargado.id}::uuid, NULL,
        ${hoy}, ${hoy}
      ),
      (
        ${IDS.asistencia.as5}::uuid, 'AS-ALFA-05',
        'Dos familias damnificadas por remoción en masa en Cutipay.',
        'DANO_ESTRUCTURAL', 6, 2,
        'Ruta T-350 Km 11, Sector Cutipay, Valdivia',
        -39.8562, -73.3321, ST_SetSRID(ST_MakePoint(-73.3321, -39.8562), 4326),
        'Marta Gómez', '+56955550005', '12999888-1',
        'CRITICA', 'FINALIZADO', ${IDS.incidentes.inc6}::uuid, ${delCosta.id}::uuid,
        ${asistenteSocial1Id}::uuid, ${atp2Id}::uuid,
        ${detallesAs5}::jsonb, ${datosFibeAs5}::jsonb, 'FIBE-ALFA-2026-005', 'MODERADO',
        'Evaluación FIBE cerrada para remoción en masa sector costero.',
        ${hace19Dias}, ${asistenteSocial1Id}::uuid, ${encargado.id}::uuid, ${asistenteSocial1Id}::uuid,
        ${hace19Dias}, ${hace19Dias}
      )
  `.execute(db);

  // 10. Operativos de prevención y recuperación vinculados a ATP-2026-ALFA-01
  await sql`
    INSERT INTO evento_prevencion (
      id, codigo, nombre, descripcion, prioridad, estado, sector, direccion_texto,
      cuadrante_id, latitud, longitud, ubicacion, evento_atp_id, creado_por_id,
      activo, creado_en, actualizado_en
    )
    VALUES (
      ${IDS.prevencion.prev1}::uuid,
      'PREV-ALFA-01',
      'Despeje preventivo de sumideros Angachilla',
      'Limpieza de sumideros y ductos de aguas lluvias durante sistema frontal.',
      'ALTA', 'EN_EJECUCION', 'Angachilla', 'Av. Simpson con Los Robles, Valdivia',
      ${delSur.id}::uuid, -39.845, -73.238,
      ST_SetSRID(ST_MakePoint(-73.238, -39.845), 4326),
      ${atp1Id}::uuid, ${encargado.id}::uuid, true, ${hace1Dia}, ${hoy}
    )
  `.execute(db);

  if (recursoMotobomba) {
    await sql`
      INSERT INTO evento_prevencion_recurso (evento_prevencion_id, recurso_id, cantidad_asignada)
      VALUES (${IDS.prevencion.prev1}::uuid, ${recursoMotobomba.id}::uuid, 1)
    `.execute(db);
  }

  await sql`
    INSERT INTO recuperacion (
      id, codigo, nombre, descripcion, sector, direccion_texto, prioridad,
      contacto_nombre, contacto_telefono, latitud, longitud, ubicacion,
      estado, familias_afectadas, cuadrante_id, evento_atp_id, creado_por_id,
      creado_en, actualizado_en
    )
    VALUES (
      ${IDS.recuperacion.rec1}::uuid,
      'REC-ALFA-01',
      'Habilitación de drenaje y entrega de apoyo en Las Ánimas',
      'Recuperación post-anegamiento y soporte eléctrico temporal.',
      'Las Ánimas', 'Av. Pedro Aguirre Cerda 1420, Valdivia', 'ALTA',
      'Junta de Vecinos El Laurel', '+56987654321',
      -39.8052, -73.2295, ST_SetSRID(ST_MakePoint(-73.2295, -39.8052), 4326),
      'EN_EJECUCION', 2, ${delNorte.id}::uuid, ${atp1Id}::uuid, ${encargado.id}::uuid,
      ${hace1Dia}, ${hoy}
    )
  `.execute(db);

  if (recursoGenerador) {
    await sql`
      INSERT INTO recuperacion_recurso (recuperacion_id, recurso_id, cantidad_asignada, cantidad_consumida)
      VALUES (${IDS.recuperacion.rec1}::uuid, ${recursoGenerador.id}::uuid, 1, 0)
    `.execute(db);
  }

  console.log("[OK] Fixture HU-46 sembrado:");
  console.log("  - Evento ATP 1 (ACTIVO, METEOROLOGICA):   ATP-2026-ALFA-01");
  console.log("  - Evento ATP 2 (FINALIZADO, REMOCION):   ATP-2026-ALFA-02");
  console.log("  - Incidentes: 6 (INC-ALFA-01 .. INC-ALFA-06)");
  console.log("  - Casos FIBE/Social: 5 (AS-ALFA-01 .. AS-ALFA-05)");
  console.log("  - Misión PWA abierta: MIS-ALFA-V5 (patrulla.sur@valdivia.cl)");
}

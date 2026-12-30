import { db, sql } from "./core";

/**
 * Seed de Eventos ATP para desarrollo y QA (H62).
 *
 * Crea dos eventos idempotentes:
 *   1. Un evento presente, ACTIVO y vigente.
 *   2. Un evento pasado, FINALIZADO y fuera de vigencia.
 *
 * Uso:
 *   npm run seed:eventos-atp
 *   npm run db:seed -- --only=eventos-atp
 */

const IDS = {
  presente: "7a620000-0000-4000-8000-000000000001",
  pasado: "7a620000-0000-4000-8000-000000000002",
} as const;

const CODIGOS = {
  presente: "ATP-2026-9001",
  pasado: "ATP-2026-9002",
} as const;

const DIAS_MS = 24 * 60 * 60 * 1000;

function desplazarDias(dias: number): Date {
  return new Date(Date.now() + dias * DIAS_MS);
}

async function resolverUsuarioCreador(): Promise<string> {
  const admin = await db
    .selectFrom("usuario")
    .select("id")
    .where("email", "=", "admin@valdivia.cl")
    .executeTakeFirst();

  const encargado = await db
    .selectFrom("usuario")
    .select("id")
    .where("email", "=", "encargado@valdivia.cl")
    .executeTakeFirst();

  return admin?.id ?? encargado?.id ?? "00000000-0000-4000-8000-000000000001";
}

async function resolverCuadranteId(codigo: string): Promise<string> {
  const cuadrante = await db
    .selectFrom("cuadrante")
    .select("id")
    .where("codigo", "=", codigo)
    .executeTakeFirst();

  if (!cuadrante) {
    throw new Error(
      `No se encontró la cuadrante '${codigo}'. Ejecute 'npm run db:migrate' antes del seed.`
    );
  }

  return cuadrante.id;
}

async function upsertEventoAtp(params: {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string;
  tipoAmenaza: string;
  nivelAlerta: string;
  fechaInicio: Date;
  fechaTermino: Date;
  estado: "ACTIVO" | "FINALIZADO";
  creadoPorId: string;
}): Promise<string> {
  const resultado = await sql<{ id: string }>`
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
      activo = true,
      eliminado_en = NULL,
      eliminado_por_id = NULL,
      actualizado_en = CURRENT_TIMESTAMP
    RETURNING id
  `.execute(db);

  const id = resultado.rows[0]?.id;

  if (!id) {
    throw new Error(`No fue posible insertar o actualizar el Evento ATP '${params.codigo}'.`);
  }

  return id;
}

async function reemplazarCuadrantes(
  eventoAtpId: string,
  cuadranteIds: string[]
): Promise<void> {
  await sql`
    DELETE FROM evento_atp_cuadrante
    WHERE evento_atp_id = ${eventoAtpId}::uuid
  `.execute(db);

  for (const cuadranteId of cuadranteIds) {
    await sql`
      INSERT INTO evento_atp_cuadrante (evento_atp_id, cuadrante_id)
      VALUES (${eventoAtpId}::uuid, ${cuadranteId}::uuid)
      ON CONFLICT (evento_atp_id, cuadrante_id) DO NOTHING
    `.execute(db);
  }
}

export async function sembrarEventosAtp(): Promise<void> {
  console.log("Iniciando inserción de Eventos ATP de prueba (H62)...");

  const creadoPorId = await resolverUsuarioCreador();
  const delNorte = await resolverCuadranteId("CUA_NORTE");
  const delSur = await resolverCuadranteId("CUA_SUR");
  const delCosta = await resolverCuadranteId("CUA_COSTA");
  const delCalleCalle = await resolverCuadranteId("CUA_CALLE_CALLE");

  const ahora = new Date();

  const presente = {
    id: IDS.presente,
    codigo: CODIGOS.presente,
    nombre: "Sistema Frontal Vigente — Seed H62",
    descripcion:
      "Evento ATP de prueba vigente para validar el listado, los filtros y el resumen del catálogo administrativo.",
    tipoAmenaza: "METEOROLOGICA",
    nivelAlerta: "AMARILLA",
    fechaInicio: desplazarDias(-2),
    fechaTermino: desplazarDias(7),
    estado: "ACTIVO" as const,
    creadoPorId,
  };

  const pasado = {
    id: IDS.pasado,
    codigo: CODIGOS.pasado,
    nombre: "Sistema Frontal Histórico — Seed H62",
    descripcion:
      "Evento ATP de prueba finalizado para validar filtros históricos, estados y consultas por rango de fechas.",
    tipoAmenaza: "INUNDACION",
    nivelAlerta: "ROJA",
    fechaInicio: desplazarDias(-90),
    fechaTermino: desplazarDias(-60),
    estado: "FINALIZADO" as const,
    creadoPorId,
  };

  const presenteId = await upsertEventoAtp(presente);
  await reemplazarCuadrantes(presenteId, [delNorte, delSur]);

  const pasadoId = await upsertEventoAtp(pasado);
  await reemplazarCuadrantes(pasadoId, [delCosta, delCalleCalle]);

  console.log(`[OK] Evento ATP presente y ACTIVO: ${presente.codigo} (${presente.nombre})`);
  console.log(`[OK] Evento ATP pasado y FINALIZADO: ${pasado.codigo} (${pasado.nombre})`);
  console.log(
    `     Vigencia presente: ${presente.fechaInicio.toISOString()} → ${presente.fechaTermino.toISOString()}`
  );
  console.log(
    `     Vigencia pasada: ${pasado.fechaInicio.toISOString()} → ${pasado.fechaTermino.toISOString()}`
  );
  console.log(`     Fecha actual del seed: ${ahora.toISOString()}`);
}

import { sql } from "kysely";
import { db } from "@/lib/db";

export interface RelacionIncidenteDTO {
  id: string;
  incidenteId: string;
  codigo: string | null;
  codigoSeguimiento: string | null;
  tipoAfectacion: string | null;
  direccion: string | null;
  estado: string | null;
  tipoRelacion: "DUPLICADO" | "RELACIONADO";
  observacion: string | null;
  creadoEn: string;
}

export async function listarIncidentesRelacionados(
  incidenteId: string
): Promise<RelacionIncidenteDTO[]> {
  const filas = await sql<{
    id: string;
    incidente_relacionado_id: string;
    codigo: string | null;
    codigo_seguimiento: string | null;
    tipo_afectacion: string | null;
    direccion_texto: string | null;
    estado: string | null;
    tipo_relacion: "DUPLICADO" | "RELACIONADO";
    observacion: string | null;
    creado_en: Date | string;
  }>`
    SELECT
      r.id,
      CASE
        WHEN r.incidente_origen_id = ${incidenteId} THEN r.incidente_destino_id
        ELSE r.incidente_origen_id
      END AS incidente_relacionado_id,
      i.codigo,
      i.codigo_seguimiento,
      i.tipo_afectacion,
      i.direccion_texto,
      i.estado,
      r.tipo_relacion,
      r.observacion,
      r.creado_en
    FROM incidente_relacion r
    INNER JOIN incidente i
      ON i.id = CASE
        WHEN r.incidente_origen_id = ${incidenteId} THEN r.incidente_destino_id
        ELSE r.incidente_origen_id
      END
    WHERE r.incidente_origen_id = ${incidenteId}
       OR r.incidente_destino_id = ${incidenteId}
    ORDER BY r.creado_en DESC
  `.execute(db);

  return filas.rows.map((row) => ({
    id: row.id,
    incidenteId: row.incidente_relacionado_id,
    codigo: row.codigo,
    codigoSeguimiento: row.codigo_seguimiento,
    tipoAfectacion: row.tipo_afectacion,
    direccion: row.direccion_texto,
    estado: row.estado,
    tipoRelacion: row.tipo_relacion,
    observacion: row.observacion,
    creadoEn:
      typeof row.creado_en === "string" ? row.creado_en : row.creado_en.toISOString(),
  }));
}

export async function crearRelacionIncidente(params: {
  incidenteOrigenId: string;
  incidenteDestinoId: string;
  tipoRelacion: "DUPLICADO" | "RELACIONADO";
  observacion?: string | null;
  creadoPorId: string;
}) {
  if (params.incidenteOrigenId === params.incidenteDestinoId) {
    throw new Error("NO_MISMO_INCIDENTE");
  }

  const existentes = await db
    .selectFrom("incidente")
    .select("id")
    .where("id", "in", [params.incidenteOrigenId, params.incidenteDestinoId])
    .execute();

  if (existentes.length < 2) {
    throw new Error("INCIDENTE_NOT_FOUND");
  }

  const insertado = await db
    .insertInto("incidente_relacion")
    .values({
      incidente_origen_id: params.incidenteOrigenId,
      incidente_destino_id: params.incidenteDestinoId,
      tipo_relacion: params.tipoRelacion,
      observacion: params.observacion ?? null,
      creado_por_id: params.creadoPorId,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return insertado;
}

export async function eliminarRelacionIncidente(
  incidenteId: string,
  destinoId: string
) {
  const resultado = await db
    .deleteFrom("incidente_relacion")
    .where((eb) =>
      eb.or([
        eb.and([
          eb("incidente_origen_id", "=", incidenteId),
          eb("incidente_destino_id", "=", destinoId),
        ]),
        eb.and([
          eb("incidente_origen_id", "=", destinoId),
          eb("incidente_destino_id", "=", incidenteId),
        ]),
      ])
    )
    .executeTakeFirst();

  return Number(resultado.numDeletedRows ?? 0) > 0;
}

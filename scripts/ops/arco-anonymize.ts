import { sql } from "kysely";
import { db } from "../../src/lib/db";
import { registrarAuditoriaSeguridad } from "../../src/lib/logging/security-logger";
import { normalizarRutChileno } from "../../src/lib/shared/chilean-formats";

function leerArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1].trim();
  }
  return undefined;
}

async function main() {
  const rutRaw = leerArg("--rut");
  const ticket = leerArg("--ticket");
  const apply = process.argv.includes("--apply");

  if (!rutRaw || !ticket) {
    console.error("Uso: npm run arco:anonymize -- --rut <RUT> --ticket <OIRS-ID> [--apply]");
    process.exit(1);
  }

  const rutNorm = normalizarRutChileno(rutRaw);
  const marca = `[ANONIMIZADO-ARCO:${ticket}]`;

  try {
    if (!apply) {
      const [inf, avi, soc] = await Promise.all([
        db.selectFrom("informante").select(sql<number>`count(*)::int`.as("n")).where("rut", "=", rutNorm).executeTakeFirst(),
        db.selectFrom("aviso_incidente").select(sql<number>`count(*)::int`.as("n")).where("informante_rut", "=", rutNorm).executeTakeFirst(),
        db.selectFrom("evento_asistencia_social").select(sql<number>`count(*)::int`.as("n")).where("contacto_rut", "=", rutNorm).executeTakeFirst(),
      ]);
      console.log(
        JSON.stringify(
          {
            modo: "DRY_RUN",
            ticket,
            afectados: {
              informante: inf?.n ?? 0,
              aviso_incidente: avi?.n ?? 0,
              evento_asistencia_social: soc?.n ?? 0,
            },
          },
          null,
          2
        )
      );
      return;
    }

    const resumen = await db.transaction().execute(async (trx) => {
      const r1 = await trx
        .updateTable("informante")
        .set({ nombre: marca, rut: null, telefono: null })
        .where("rut", "=", rutNorm)
        .executeTakeFirst();

      const r2 = await trx
        .updateTable("aviso_incidente")
        .set({
          informante_nombre: marca,
          informante_rut: "ANONIMIZADO-ARCO",
          informante_telefono: "000000000",
          direccion_texto: marca,
        })
        .where("informante_rut", "=", rutNorm)
        .executeTakeFirst();

      const r3 = await trx
        .updateTable("evento_asistencia_social")
        .set({
          contacto_nombre: marca,
          contacto_rut: null,
          contacto_telefono: null,
          direccion_texto: marca,
          datos_fibe: null,
          observaciones_fibe: marca,
        })
        .where("contacto_rut", "=", rutNorm)
        .executeTakeFirst();

      return {
        informante: Number(r1.numUpdatedRows ?? 0),
        aviso_incidente: Number(r2.numUpdatedRows ?? 0),
        evento_asistencia_social: Number(r3.numUpdatedRows ?? 0),
      };
    });

    await registrarAuditoriaSeguridad({
      evento: "ARCO_ANONIMIZACION",
      severidad: "HIGH",
      modulo: "SEGURIDAD",
      accion: "DESACTIVAR",
      entidadTipo: "titular",
      entidadId: ticket,
      resumen: `Anonimización ARCO aplicada para ticket ${ticket}`,
      detalle: { ticket, registrosAnonimizados: resumen },
    });

    console.log(JSON.stringify({ modo: "APPLIED", ticket, resumen }, null, 2));
  } finally {
    await db.destroy();
  }
}

main().catch((err) => {
  console.error("Error en anonimización ARCO:", err instanceof Error ? err.message : err);
  process.exit(1);
});

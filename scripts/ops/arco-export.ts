import { db } from "../../src/lib/db";
import { descifrarJsonSensible } from "../../src/lib/security/data-encryption";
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
  const ticket = leerArg("--ticket") ?? "SIN_TICKET";
  if (!rutRaw) {
    console.error("Uso: npm run arco:export -- --rut <RUT> [--ticket <OIRS-ID>]");
    process.exit(1);
  }

  const rutNorm = normalizarRutChileno(rutRaw);

  try {
    const [informantes, avisos, casosSociales, usuarios] = await Promise.all([
      db.selectFrom("informante").selectAll().where("rut", "=", rutNorm).execute(),
      db.selectFrom("aviso_incidente").selectAll().where("informante_rut", "=", rutNorm).execute(),
      db
        .selectFrom("evento_asistencia_social")
        .selectAll()
        .where("contacto_rut", "=", rutNorm)
        .execute(),
      db
        .selectFrom("usuario")
        .select(["id", "rut", "nombres", "apellidos", "email", "telefono", "activo", "fecha_ingreso"])
        .where("rut", "=", rutNorm)
        .execute(),
    ]);

    const casosDescifrados = casosSociales.map((c) => ({
      ...c,
      datos_fibe: c.datos_fibe
        ? descifrarJsonSensible(c.datos_fibe, "evento_asistencia_social:datos_fibe")
        : null,
    }));

    await registrarAuditoriaSeguridad({
      evento: "ARCO_EXPORTACION",
      severidad: "INFO",
      modulo: "SEGURIDAD",
      accion: "EXPORTAR",
      entidadTipo: "titular",
      entidadId: ticket,
      resumen: `Exportación ARCO ejecutada para ticket ${ticket}`,
      detalle: {
        ticket,
        coincidencias: {
          informantes: informantes.length,
          avisos: avisos.length,
          casosSociales: casosDescifrados.length,
          usuarios: usuarios.length,
        },
      },
    });

    console.log(
      JSON.stringify(
        {
          ticket,
          generadoEn: new Date().toISOString(),
          informantes,
          avisos,
          casosSociales: casosDescifrados,
          usuarios,
        },
        null,
        2
      )
    );
  } finally {
    await db.destroy();
  }
}

main().catch((err) => {
  console.error("Error en exportación ARCO:", err instanceof Error ? err.message : err);
  process.exit(1);
});

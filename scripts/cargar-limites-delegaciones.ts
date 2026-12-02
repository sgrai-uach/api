import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { db } from "../src/lib/db";
import { importarLimitesDelegacionesGeoJson } from "../src/modules/geolocalizacion/delegacion-limites.importer";

async function main() {
  const rutaArchivo = process.argv[2];
  if (!rutaArchivo) {
    console.error(
      "Uso: npm run db:limites -- <ruta-al-archivo.geojson>\n" +
        "Cada Feature debe incluir properties.codigo en [DEL_NORTE, DEL_SUR, DEL_COSTA, DEL_CALLE_CALLE] y geometría Polygon/MultiPolygon en EPSG:4326."
    );
    process.exit(1);
  }

  const rutaAbsoluta = path.resolve(process.cwd(), rutaArchivo);
  const contenido = await readFile(rutaAbsoluta, "utf8");
  const geojson = JSON.parse(contenido) as unknown;

  const resultado = await importarLimitesDelegacionesGeoJson(geojson);
  console.log(
    `[db:limites] Límites actualizados (${resultado.actualizadas}): ${resultado.codigosActualizados.join(", ")}`
  );
}

main()
  .then(async () => {
    await db.destroy();
    process.exit(0);
  })
  .catch(async (error: unknown) => {
    console.error(
      "[db:limites] Error al importar límites:",
      error instanceof Error ? error.message : error
    );
    await db.destroy();
    process.exit(1);
  });

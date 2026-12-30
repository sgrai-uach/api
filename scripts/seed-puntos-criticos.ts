import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { db } from "../src/lib/db";
import { sql } from "kysely";
import { verificarEntornoSeedPermitido } from "./seed/core";

export async function sembrarPuntosCriticos() {
  console.log("Iniciando inserción de puntos críticos de prueba...");

  // 1. Obtener cuadrantes
  const cuadrantes = await db.selectFrom("cuadrante").selectAll().execute();
  const delNorte = cuadrantes.find((d) => d.codigo === "CUA_NORTE")?.id || "30000000-0000-4000-8000-000000000001";
  const delSur = cuadrantes.find((d) => d.codigo === "CUA_SUR")?.id || "30000000-0000-4000-8000-000000000002";
  const delCosta = cuadrantes.find((d) => d.codigo === "CUA_COSTA")?.id || "30000000-0000-4000-8000-000000000003";
  const delCalleCalle = cuadrantes.find((d) => d.codigo === "CUA_CALLE_CALLE")?.id || "30000000-0000-4000-8000-000000000004";

  // 2. Obtener un usuario creador institucional (Admin o Encargado)
  const admin = await db
    .selectFrom("usuario")
    .select(["id"])
    .where("email", "=", "admin@valdivia.cl")
    .executeTakeFirst();
  const encargado = await db
    .selectFrom("usuario")
    .select(["id"])
    .where("email", "=", "encargado@valdivia.cl")
    .executeTakeFirst();
  const usuarioId = admin?.id ?? encargado?.id ?? "00000000-0000-4000-8000-000000000001";

  // 3. Puntos Críticos de prueba
  const puntosCriticos = [
    {
      id: "40000000-0000-4000-8000-000000000001",
      codigo: "PC-ANG-01",
      nombre: "Sector Humedal Angachilla - Pasaje Los Robles",
      descripcion: "Zona baja susceptible a inundación fluvial y anegamiento en periodo invernal",
      tipo_riesgo: "Inundación y anegamiento",
      prioridad: "ALTA",
      latitud: -39.8456,
      longitud: -73.2389,
      cuadrante_id: delSur,
      activo: true,
    },
    {
      id: "40000000-0000-4000-8000-000000000002",
      codigo: "PC-COL-02",
      nombre: "Sector Collico - Borde Río Calle Calle",
      descripcion: "Sector ribereño con riesgo de desborde y anegamiento de calzada por crecida de marea",
      tipo_riesgo: "Desborde de cauce / humedal",
      prioridad: "MEDIA",
      latitud: -39.8182,
      longitud: -73.2120,
      cuadrante_id: delCalleCalle,
      activo: true,
    },
    {
      id: "40000000-0000-4000-8000-000000000003",
      codigo: "PC-NIE-03",
      nombre: "Camino a Niebla - Curva Los Pelúes",
      descripcion: "Ladera de cerro con historial de remoción en masa y caída de árboles sobre la ruta T-350",
      tipo_riesgo: "Deslizamiento / Remoción en masa",
      prioridad: "CRITICA",
      latitud: -39.8510,
      longitud: -73.3850,
      cuadrante_id: delCosta,
      activo: true,
    },
    {
      id: "40000000-0000-4000-8000-000000000004",
      codigo: "PC-ANIM-04",
      nombre: "Las Ánimas - Calle Sedeño con Bombero Schade",
      descripcion: "Intersección urbana con reiterado colapso de sumideros de aguas lluvias",
      tipo_riesgo: "Inundación y anegamiento",
      prioridad: "MEDIA",
      latitud: -39.8055,
      longitud: -73.2325,
      cuadrante_id: delNorte,
      activo: true,
    },
    {
      id: "40000000-0000-4000-8000-000000000005",
      codigo: "PC-ISLA-05",
      nombre: "Isla Teja - Humedal Prochelle / Los Robles",
      descripcion: "Saturación freática con anegamiento de áreas verdes y accesos peatonales",
      tipo_riesgo: "Desborde de cauce / humedal",
      prioridad: "BAJA",
      latitud: -39.8120,
      longitud: -73.2540,
      cuadrante_id: delCalleCalle,
      activo: true,
    },
    {
      id: "40000000-0000-4000-8000-000000000006",
      codigo: "PC-GUA-06",
      nombre: "Sector Guacamayo - Pasaje Los Canelos",
      descripcion: "Punto crítico de anegamiento de patios y riesgo de ingreso de agua a viviendas",
      tipo_riesgo: "Inundación y anegamiento",
      prioridad: "ALTA",
      latitud: -39.8620,
      longitud: -73.2310,
      cuadrante_id: delSur,
      activo: true,
    },
  ];

  const idsPorCodigo = new Map<string, string>();
  for (const pc of puntosCriticos) {
    const res = await sql<{ id: string }>`
      INSERT INTO prevencion (
        id, codigo, nombre, descripcion, tipo_riesgo, prioridad,
        latitud, longitud, ubicacion, cuadrante_id, activo, creado_por_id,
        creado_en, actualizado_en
      )
      VALUES (
        ${pc.id},
        ${pc.codigo},
        ${pc.nombre},
        ${pc.descripcion},
        ${pc.tipo_riesgo},
        ${pc.prioridad},
        ${pc.latitud},
        ${pc.longitud},
        ST_SetSRID(ST_MakePoint(${pc.longitud}, ${pc.latitud}), 4326),
        ${pc.cuadrante_id},
        ${pc.activo},
        ${usuarioId},
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      )
      ON CONFLICT (codigo) DO UPDATE SET
        nombre = EXCLUDED.nombre,
        descripcion = EXCLUDED.descripcion,
        tipo_riesgo = EXCLUDED.tipo_riesgo,
        prioridad = EXCLUDED.prioridad,
        latitud = EXCLUDED.latitud,
        longitud = EXCLUDED.longitud,
        ubicacion = EXCLUDED.ubicacion,
        cuadrante_id = EXCLUDED.cuadrante_id,
        activo = true,
        eliminado_en = NULL,
        eliminado_por_id = NULL,
        actualizado_en = CURRENT_TIMESTAMP
      RETURNING id;
    `.execute(db);
    if (res.rows[0]?.id) {
      idsPorCodigo.set(pc.codigo, res.rows[0].id);
    }
  }

  console.log(`[OK] ${puntosCriticos.length} puntos críticos insertados/actualizados.`);

  // 4. Insertar una misión preventiva activa asociada a PC-COL-02 para probar el bloqueo 409 Conflict
  const misionPreventivaId = "50000000-0000-4000-8000-000000000001";
  const pcCol02Id = idsPorCodigo.get("PC-COL-02") ?? "40000000-0000-4000-8000-000000000002";
  const encargadoId = encargado?.id ?? usuarioId;
  const patrullaCalle = await db
    .selectFrom("patrulla_verificadora")
    .select(["id", "usuario_lider_id"])
    .where("id", "=", "f1000000-0000-4000-8000-000000000040")
    .where("eliminado_en", "is", null)
    .executeTakeFirst();

  if (patrullaCalle) {
    await db
      .updateTable("patrulla_verificadora")
      .set({ estado: "EN_PREVENCION", actualizado_en: new Date() })
      .where("id", "=", patrullaCalle.id)
      .execute();
    if (patrullaCalle.usuario_lider_id) {
      await db
        .updateTable("usuario")
        .set({ estado_operativo: "en_mision", actualizado_en: new Date() })
        .where("id", "=", patrullaCalle.usuario_lider_id)
        .execute();
    }
  }

  await sql`
    INSERT INTO mision (
      id, codigo, titulo, descripcion, tipo_mision, estado, prioridad,
      prevencion_id, patrulla_id, encargado_id, creado_por_id,
      fecha_inicio, creado_en, actualizado_en
    )
    VALUES (
      ${misionPreventivaId},
      'MIS-PREV-2026-001',
      'Monitoreo y limpieza preventiva de sumideros en Collico',
      'Despliegue operativo preventivo de cuadrilla para despeje de alcantarillado previo a frente de mal tiempo',
      'PREVENCION',
      'EN_CURSO',
      'MEDIA',
      ${pcCol02Id},
      ${patrullaCalle?.id ?? null},
      ${encargadoId},
      ${usuarioId},
      CURRENT_TIMESTAMP - interval '1 hour',
      CURRENT_TIMESTAMP - interval '2 hours',
      CURRENT_TIMESTAMP
    )
    ON CONFLICT (codigo) DO UPDATE SET
      estado = 'EN_CURSO',
      prevencion_id = EXCLUDED.prevencion_id,
      patrulla_id = EXCLUDED.patrulla_id,
      encargado_id = EXCLUDED.encargado_id,
      fecha_inicio = EXCLUDED.fecha_inicio,
      actualizado_en = CURRENT_TIMESTAMP;
  `.execute(db);

  console.log("[OK] Misión preventiva activa (MIS-PREV-2026-001 en estado EN_CURSO) vinculada a PC-COL-02.");
  console.log("\n--- Resumen para pruebas de interfaz ---");
  console.log("1. Puntos listos para eliminar con éxito (200 OK):");
  console.log("   - PC-ANG-01 (Sector Humedal Angachilla)");
  console.log("   - PC-NIE-03 (Camino a Niebla - Curva Los Pelúes)");
  console.log("   - PC-ANIM-04 (Las Ánimas)");
  console.log("   - PC-ISLA-05 (Isla Teja)");
  console.log("   - PC-GUA-06 (Sector Guacamayo)");
  console.log("\n2. Punto con misión activa para probar bloqueo (409 Conflict):");
  console.log("   - PC-COL-02 (Sector Collico - Borde Río Calle Calle): tiene la misión MIS-PREV-2026-001 en curso.");
}

if (process.argv[1]?.includes("seed-puntos-criticos")) {
  verificarEntornoSeedPermitido(false);
  sembrarPuntosCriticos()
    .then(async () => {
      await db.destroy();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Error al sembrar puntos críticos:", err);
      await db.destroy();
      process.exit(1);
    });
}

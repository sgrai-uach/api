import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { db } from "../src/lib/db";
import { sql } from "kysely";
import {
  HASH_VALDIVIA_2026,
  resolverCuadrante,
  resolverRol,
  resolverUsuario,
  upsertPersonalSeed,
  upsertUsuarioSeed,
  verificarEntornoSeedPermitido,
} from "./seed/core";

export async function sembrarPatrullasVerificadoras() {
  console.log("Iniciando inserción de patrullas verificadoras de prueba...");

  // 1. Cuadrantes Municipales de Valdivia y rol dinámico
  const delNorte = (await resolverCuadrante("CUA_NORTE")).id;
  const delSur = (await resolverCuadrante("CUA_SUR")).id;
  const delCosta = (await resolverCuadrante("CUA_COSTA")).id;
  const delCalleCalle = (await resolverCuadrante("CUA_CALLE_CALLE")).id;
  const rolPatrullaId = (await resolverRol("PATRULLA_VERIFICADORA")).id;
  const admin = await resolverUsuario("admin@valdivia.cl");

  // 2. Crear usuarios operativos con rol PATRULLA_VERIFICADORA
  const usuariosPatrulla = [
    {
      id: "d1000000-0000-4000-8000-000000000001",
      personalId: "a1000000-0000-4000-8000-000000000001",
      rut: "17888999-0",
      nombres: "Pedro",
      apellidos: "Valenzuela",
      email: "pedro.patrulla@valdivia.cl",
      cuadrante_id: delNorte,
    },
    {
      id: "d1000000-0000-4000-8000-000000000002",
      personalId: "a1000000-0000-4000-8000-000000000002",
      rut: "18999000-6",
      nombres: "Loreto",
      apellidos: "Sánchez",
      email: "loreto.patrulla@valdivia.cl",
      cuadrante_id: delSur,
    },
    {
      id: "d1000000-0000-4000-8000-000000000003",
      personalId: "a1000000-0000-4000-8000-000000000003",
      rut: "19111222-9",
      nombres: "Matías",
      apellidos: "Alarcón",
      email: "matias.patrulla@valdivia.cl",
      cuadrante_id: delCosta,
    },
    {
      id: "d1000000-0000-4000-8000-000000000004",
      personalId: "a1000000-0000-4000-8000-000000000004",
      rut: "16333444-5",
      nombres: "Ignacio",
      apellidos: "Cárdenas",
      email: "ignacio.patrulla@valdivia.cl",
      cuadrante_id: delCalleCalle,
    },
    {
      id: "d1000000-0000-4000-8000-000000000005",
      personalId: "a1000000-0000-4000-8000-000000000005",
      rut: "15444555-2",
      nombres: "Francisca",
      apellidos: "Morales",
      email: "francisca.patrulla@valdivia.cl",
      cuadrante_id: delSur,
    },
  ];

  const personalPorUsuarioId = new Map<string, string>();
  const usuarioIdsPatrulla: string[] = [];

  for (const u of usuariosPatrulla) {
    const usuarioId = await upsertUsuarioSeed({
      id: u.id,
      rut: u.rut,
      nombres: u.nombres,
      apellidos: u.apellidos,
      email: u.email,
      rolId: rolPatrullaId,
      cuadranteId: u.cuadrante_id,
      passwordHash: HASH_VALDIVIA_2026,
      activo: true,
      estadoOperativo: "en_patrulla",
    });

    const personalId = await upsertPersonalSeed({
      id: u.personalId,
      usuarioId,
      cuadranteId: u.cuadrante_id,
      cargo: "Inspector Técnico de Terreno",
      especialidad: "Evaluación y Diagnóstico Rápido de Emergencias",
      disponibleTerreno: true,
    });

    usuarioIdsPatrulla.push(usuarioId);
    personalPorUsuarioId.set(usuarioId, personalId);
  }

  console.log("Usuarios con rol PATRULLA_VERIFICADORA y fichas de personal creados.");

  // 3. Crear vehículos institucionales para asignación de patrulla (asignados 1/1)
  const vehiculos = [
    {
      id: "b1000000-0000-4000-8000-000000000001",
      nombre: "Camioneta Toyota Hilux 4x4 Patrulla Norte (Patente: TH-81-22)",
      tipoRecurso: "Camioneta 4x4",
      cuadrante_id: delNorte,
      latitud: -39.8052,
      longitud: -73.2295,
    },
    {
      id: "b1000000-0000-4000-8000-000000000002",
      nombre: "Camioneta Nissan Navara 4x4 Patrulla Sur (Patente: NN-45-67)",
      tipoRecurso: "Camioneta 4x4",
      cuadrante_id: delSur,
      latitud: -39.848,
      longitud: -73.231,
    },
    {
      id: "b1000000-0000-4000-8000-000000000003",
      nombre: "Furgón Hyundai H-1 Patrulla Costa (Patente: HH-90-12)",
      tipoRecurso: "Furgón",
      cuadrante_id: delCosta,
      latitud: -39.8652,
      longitud: -73.3984,
    },
    {
      id: "b1000000-0000-4000-8000-000000000004",
      nombre: "Camioneta Mitsubishi L200 Patrulla Calle Calle (Patente: ML-34-56)",
      tipoRecurso: "Camioneta 4x4",
      cuadrante_id: delCalleCalle,
      latitud: -39.8174,
      longitud: -73.2145,
    },
  ];

  for (const v of vehiculos) {
    await sql`
      INSERT INTO recurso (
        id, nombre, clase, tipo_recurso, es_individual, estado, cantidad_inventario, cantidad_en_uso, cantidad_minima,
        latitud, longitud, ubicacion, descripcion, cuadrante_id, creado_por_id
      )
      VALUES (
        ${v.id},
        ${v.nombre},
        'Vehículo',
        ${v.tipoRecurso},
        true,
        'ASIGNADO',
        1,
        1,
        1,
        ${v.latitud},
        ${v.longitud},
        ST_SetSRID(ST_MakePoint(${v.longitud}, ${v.latitud}), 4326),
        'Vehículo de inspección y transporte ágil de patrulla verificadora',
        ${v.cuadrante_id},
        ${admin.id}
      )
      ON CONFLICT (id) DO UPDATE SET
        nombre = EXCLUDED.nombre,
        clase = EXCLUDED.clase,
        tipo_recurso = EXCLUDED.tipo_recurso,
        cuadrante_id = EXCLUDED.cuadrante_id,
        es_individual = true,
        cantidad_inventario = 1,
        cantidad_en_uso = 1,
        cantidad_minima = 1,
        latitud = EXCLUDED.latitud,
        longitud = EXCLUDED.longitud,
        ubicacion = EXCLUDED.ubicacion,
        estado = 'ASIGNADO';
    `.execute(db);
  }

  console.log("Vehículos individuales asignables creados.");

  // 4. Sembrar Patrullas Verificadoras de prueba en todas las cuadrantes de Valdivia
  const patrullas = [
    {
      id: "f1000000-0000-4000-8000-000000000010",
      codigo: "PV-NORTE-01",
      nombre: "Patrulla Rápida Las Ánimas",
      estado: "DISPONIBLE",
      cuadrante_id: delNorte,
      usuario_lider_id: usuarioIdsPatrulla[0],
      vehiculo_id: "b1000000-0000-4000-8000-000000000001",
      latitud: -39.8052,
      longitud: -73.2295,
    },
    {
      id: "f1000000-0000-4000-8000-000000000020",
      codigo: "PV-SUR-02",
      nombre: "Patrulla Rápida Angachilla",
      estado: "DISPONIBLE",
      cuadrante_id: delSur,
      usuario_lider_id: usuarioIdsPatrulla[1],
      vehiculo_id: "b1000000-0000-4000-8000-000000000002",
      latitud: -39.848,
      longitud: -73.231,
    },
    {
      id: "f1000000-0000-4000-8000-000000000030",
      codigo: "PV-COSTA-02",
      nombre: "Patrulla Rápida Niebla-Costa",
      estado: "DISPONIBLE",
      cuadrante_id: delCosta,
      usuario_lider_id: usuarioIdsPatrulla[2],
      vehiculo_id: "b1000000-0000-4000-8000-000000000003",
      latitud: -39.8652,
      longitud: -73.3984,
    },
    {
      id: "f1000000-0000-4000-8000-000000000040",
      codigo: "PV-CALLE-01",
      nombre: "Patrulla Rápida Collico-Corvi",
      estado: "DISPONIBLE",
      cuadrante_id: delCalleCalle,
      usuario_lider_id: usuarioIdsPatrulla[3],
      vehiculo_id: "b1000000-0000-4000-8000-000000000004",
      latitud: -39.8174,
      longitud: -73.2145,
    },
    {
      id: "f1000000-0000-4000-8000-000000000050",
      codigo: "PV-CENTRO-01",
      nombre: "Patrulla Central Sur - Sector Regional",
      estado: "DISPONIBLE",
      cuadrante_id: delSur,
      usuario_lider_id: usuarioIdsPatrulla[4],
      vehiculo_id: null,
      latitud: -39.842,
      longitud: -73.241,
    },
  ];

  for (const p of patrullas) {
    await sql`
      INSERT INTO patrulla_verificadora (
        id, codigo, nombre, estado, cuadrante_id, usuario_lider_id, vehiculo_id,
        latitud, longitud, ubicacion, eliminado_en
      )
      VALUES (
        ${p.id},
        ${p.codigo},
        ${p.nombre},
        ${p.estado},
        ${p.cuadrante_id},
        ${p.usuario_lider_id},
        ${p.vehiculo_id},
        ${p.latitud},
        ${p.longitud},
        ST_SetSRID(ST_MakePoint(${p.longitud}, ${p.latitud}), 4326),
        NULL
      )
      ON CONFLICT (id) DO UPDATE SET
        codigo = EXCLUDED.codigo,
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

    await db
      .deleteFrom("patrulla_personal")
      .where("patrulla_id", "=", p.id)
      .execute();

    const personalLiderId = personalPorUsuarioId.get(p.usuario_lider_id);
    if (personalLiderId) {
      await db
        .insertInto("patrulla_personal")
        .values({
          patrulla_id: p.id,
          personal_id: personalLiderId,
          rol_en_patrulla: "LIDER",
        })
        .execute();
    }
  }

  console.log("Patrullas verificadoras de prueba sembradas exitosamente.");

  // Mostrar resumen de patrullas disponibles actuales
  const listado = await db
    .selectFrom("patrulla_verificadora")
    .select(["id", "codigo", "nombre", "estado", "cuadrante_id"])
    .where("eliminado_en", "is", null)
    .execute();

  console.table(listado);
}

// Ejecutar si es invocado directamente por línea de comandos
if (require.main === module || process.argv[1]?.includes("seed-patrullas")) {
  verificarEntornoSeedPermitido(false);
  sembrarPatrullasVerificadoras()
    .then(async () => {
      console.log("Proceso de siembra finalizado exitosamente.");
      await db.destroy();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error("Error al sembrar patrullas verificadoras:", error);
      await db.destroy();
      process.exit(1);
    });
}

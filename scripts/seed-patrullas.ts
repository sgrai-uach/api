import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { db } from "../src/lib/db";
import { sql } from "kysely";
import {
  HASH_VALDIVIA_2026,
  resolverDelegacion,
  resolverRol,
  resolverUsuario,
  upsertPersonalSeed,
  upsertUsuarioSeed,
} from "./seed/core";

export async function sembrarPatrullasVerificadoras() {
  console.log("Iniciando inserción de patrullas verificadoras de prueba...");

  // 1. Delegaciones Municipales de Valdivia y rol dinámico
  const delNorte = (await resolverDelegacion("DEL_NORTE")).id;
  const delSur = (await resolverDelegacion("DEL_SUR")).id;
  const delCosta = (await resolverDelegacion("DEL_COSTA")).id;
  const delCalleCalle = (await resolverDelegacion("DEL_CALLE_CALLE")).id;
  const rolPatrullaId = (await resolverRol("PATRULLA_VERIFICADORA")).id;
  const admin = await resolverUsuario("admin@valdivia.cl");

  // 2. Crear usuarios operativos con rol PATRULLA_VERIFICADORA
  const usuariosPatrulla = [
    {
      id: "d1000000-0000-4000-8000-000000000001",
      personalId: "a1000000-0000-4000-8000-000000000001",
      rut: "17.888.999-1",
      nombres: "Pedro",
      apellidos: "Valenzuela",
      email: "pedro.patrulla@valdivia.cl",
      delegacion_id: delNorte,
    },
    {
      id: "d1000000-0000-4000-8000-000000000002",
      personalId: "a1000000-0000-4000-8000-000000000002",
      rut: "18.999.000-2",
      nombres: "Loreto",
      apellidos: "Sánchez",
      email: "loreto.patrulla@valdivia.cl",
      delegacion_id: delSur,
    },
    {
      id: "d1000000-0000-4000-8000-000000000003",
      personalId: "a1000000-0000-4000-8000-000000000003",
      rut: "19.111.222-3",
      nombres: "Matías",
      apellidos: "Alarcón",
      email: "matias.patrulla@valdivia.cl",
      delegacion_id: delCosta,
    },
    {
      id: "d1000000-0000-4000-8000-000000000004",
      personalId: "a1000000-0000-4000-8000-000000000004",
      rut: "16.333.444-5",
      nombres: "Ignacio",
      apellidos: "Cárdenas",
      email: "ignacio.patrulla@valdivia.cl",
      delegacion_id: delCalleCalle,
    },
    {
      id: "d1000000-0000-4000-8000-000000000005",
      personalId: "a1000000-0000-4000-8000-000000000005",
      rut: "15.444.555-6",
      nombres: "Francisca",
      apellidos: "Morales",
      email: "francisca.patrulla@valdivia.cl",
      delegacion_id: delSur,
    },
  ];

  for (const u of usuariosPatrulla) {
    const usuarioId = await upsertUsuarioSeed({
      id: u.id,
      rut: u.rut,
      nombres: u.nombres,
      apellidos: u.apellidos,
      email: u.email,
      rolId: rolPatrullaId,
      delegacionId: u.delegacion_id,
      passwordHash: HASH_VALDIVIA_2026,
      activo: true,
      estadoOperativo: "disponible",
    });

    await upsertPersonalSeed({
      id: u.personalId,
      usuarioId,
      delegacionId: u.delegacion_id,
      cargo: "Inspector Técnico de Terreno",
      especialidad: "Evaluación y Diagnóstico Rápido de Emergencias",
      disponibleTerreno: true,
    });
  }

  console.log("Usuarios con rol PATRULLA_VERIFICADORA y fichas de personal creados.");

  // 3. Crear vehículos institucionales para asignación de patrulla
  const vehiculos = [
    {
      id: "b1000000-0000-4000-8000-000000000001",
      nombre: "Camioneta Toyota Hilux 4x4 Patrulla Norte (Patente: TH-81-22)",
      tipoRecurso: "Camioneta 4x4",
      delegacion_id: delNorte,
    },
    {
      id: "b1000000-0000-4000-8000-000000000002",
      nombre: "Camioneta Nissan Navara 4x4 Patrulla Sur (Patente: NN-45-67)",
      tipoRecurso: "Camioneta 4x4",
      delegacion_id: delSur,
    },
    {
      id: "b1000000-0000-4000-8000-000000000003",
      nombre: "Furgón Hyundai H-1 Patrulla Costa (Patente: HH-90-12)",
      tipoRecurso: "Furgón",
      delegacion_id: delCosta,
    },
    {
      id: "b1000000-0000-4000-8000-000000000004",
      nombre: "Camioneta Mitsubishi L200 Patrulla Calle Calle (Patente: ML-34-56)",
      tipoRecurso: "Camioneta 4x4",
      delegacion_id: delCalleCalle,
    },
  ];

  for (const v of vehiculos) {
    await sql`
      INSERT INTO recurso (
        id, nombre, clase, tipo_recurso, es_individual, estado, cantidad_inventario, cantidad_en_uso, cantidad_minima,
        latitud, longitud, ubicacion, descripcion, delegacion_id, creado_por_id
      )
      VALUES (
        ${v.id},
        ${v.nombre},
        'Vehículo',
        ${v.tipoRecurso},
        true,
        'DISPONIBLE',
        1,
        0,
        1,
        -39.8142,
        -73.2459,
        ST_SetSRID(ST_MakePoint(-73.2459, -39.8142), 4326),
        'Vehículo de inspección y transporte ágil de patrulla verificadora',
        ${v.delegacion_id},
        ${admin.id}
      )
      ON CONFLICT (id) DO UPDATE SET
        nombre = EXCLUDED.nombre,
        clase = EXCLUDED.clase,
        tipo_recurso = EXCLUDED.tipo_recurso,
        delegacion_id = EXCLUDED.delegacion_id,
        estado = 'DISPONIBLE';
    `.execute(db);
  }

  console.log("Vehículos individuales asignables creados.");

  // 4. Sembrar Patrullas Verificadoras de prueba en todas las delegaciones de Valdivia
  const patrullas = [
    {
      id: "f1000000-0000-4000-8000-000000000010",
      codigo: "PV-NORTE-01",
      nombre: "Patrulla Rápida Las Ánimas",
      estado: "DISPONIBLE",
      delegacion_id: delNorte,
      usuario_lider_id: "d1000000-0000-4000-8000-000000000001",
      vehiculo_id: "b1000000-0000-4000-8000-000000000001",
      latitud: -39.8052,
      longitud: -73.2295,
    },
    {
      id: "f1000000-0000-4000-8000-000000000020",
      codigo: "PV-SUR-02",
      nombre: "Patrulla Rápida Angachilla",
      estado: "DISPONIBLE",
      delegacion_id: delSur,
      usuario_lider_id: "d1000000-0000-4000-8000-000000000002",
      vehiculo_id: "b1000000-0000-4000-8000-000000000002",
      latitud: -39.8310,
      longitud: -73.2289,
    },
    {
      id: "f1000000-0000-4000-8000-000000000030",
      codigo: "PV-COSTA-02",
      nombre: "Patrulla Rápida Niebla-Costa",
      estado: "DISPONIBLE",
      delegacion_id: delCosta,
      usuario_lider_id: "d1000000-0000-4000-8000-000000000003",
      vehiculo_id: "b1000000-0000-4000-8000-000000000003",
      latitud: -39.8652,
      longitud: -73.3984,
    },
    {
      id: "f1000000-0000-4000-8000-000000000040",
      codigo: "PV-CALLE-01",
      nombre: "Patrulla Rápida Collico-Corvi",
      estado: "DISPONIBLE",
      delegacion_id: delCalleCalle,
      usuario_lider_id: "d1000000-0000-4000-8000-000000000004",
      vehiculo_id: "b1000000-0000-4000-8000-000000000004",
      latitud: -39.8174,
      longitud: -73.2145,
    },
    {
      id: "f1000000-0000-4000-8000-000000000050",
      codigo: "PV-CENTRO-01",
      nombre: "Patrulla Central Urbana - Isla Teja",
      estado: "DISPONIBLE",
      delegacion_id: delSur,
      usuario_lider_id: "d1000000-0000-4000-8000-000000000005",
      vehiculo_id: null,
      latitud: -39.8142,
      longitud: -73.2459,
    },
  ];

  for (const p of patrullas) {
    await sql`
      INSERT INTO patrulla_verificadora (
        id, codigo, nombre, estado, delegacion_id, usuario_lider_id, vehiculo_id,
        latitud, longitud, ubicacion, eliminado_en
      )
      VALUES (
        ${p.id},
        ${p.codigo},
        ${p.nombre},
        ${p.estado},
        ${p.delegacion_id},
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
        delegacion_id = EXCLUDED.delegacion_id,
        usuario_lider_id = EXCLUDED.usuario_lider_id,
        vehiculo_id = EXCLUDED.vehiculo_id,
        latitud = EXCLUDED.latitud,
        longitud = EXCLUDED.longitud,
        ubicacion = EXCLUDED.ubicacion,
        activo = true,
        eliminado_en = NULL,
        actualizado_en = CURRENT_TIMESTAMP;
    `.execute(db);
  }

  console.log("Patrullas verificadoras de prueba sembradas exitosamente.");

  // Mostrar resumen de patrullas disponibles actuales
  const listado = await db
    .selectFrom("patrulla_verificadora")
    .select(["id", "codigo", "nombre", "estado", "delegacion_id"])
    .where("eliminado_en", "is", null)
    .execute();

  console.table(listado);
}

// Ejecutar si es invocado directamente por línea de comandos
if (require.main === module || process.argv[1]?.includes("seed-patrullas")) {
  sembrarPatrullasVerificadoras()
    .then(() => {
      console.log("Proceso de siembra finalizado exitosamente.");
      process.exit(0);
    })
    .catch((error) => {
      console.error("Error al sembrar patrullas verificadoras:", error);
      process.exit(1);
    });
}

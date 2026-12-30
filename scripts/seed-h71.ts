/**
 * Fixture de datos QA para HU-71 — Registro de Ficha Básica de Emergencia (FIBE).
 *
 * Objetivo:
 *   Dejar la base de datos con los usuarios RBAC y 6 casos en `evento_asistencia_social`
 *   necesarios para probar de punta a punta la consola de Asistencia Social en `sgrai-web`:
 *   1. Usuarios RBAC (`asistente.social@valdivia.cl`, `admin@valdivia.cl`, `encargado@valdivia.cl`).
 *   2. AS-H71-0001 (`ASIGNADO` con `detalles_evaluacion` y `nivelCompromisoVivienda: "MODERADO"`).
 *   3. AS-H71-0002 (`ASIGNADO` sin `detalles_evaluacion` ni folio, para probar selector vacío y 409 duplicado).
 *   4. AS-H71-0003 (`EN_EVALUACION_FIBE` con folio `FIBE-2026-0001`, `MAYOR_NO_HABITABLE` y observaciones).
 *   5. AS-H71-0004 (`PENDIENTE` sin asignar).
 *   6. AS-H71-0005 (`FINALIZADO` con folio cerrado `FIBE-2026-0002` y fecha de cierre).
 *   7. AS-H71-0006 (`EN_EVALUACION_FIBE` con folio oficial `01.05.000001` y vivienda `NO_AFECTADA`).
 *
 * Uso:
 *   npm run seed:h71            # Siembra (limpia y recrea el fixture)
 *   npm run db:seed -- --only=h71 --clean # Limpia y recrea el fixture
 */

import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { sql } from "kysely";
import { db } from "../src/lib/db";
import {
  HASH_VALDIVIA_2026,
  resolverCuadrante,
  resolverRol,
  resolverUsuario,
  upsertPersonalSeed,
  upsertUsuarioSeed,
} from "./seed/core";
import { construirDatosFibeSeed } from "./seed/fibe-fixtures";

const FIXTURE_EVENT_IDS = [
  "77100000-0000-4000-8000-000000000001",
  "77100000-0000-4000-8000-000000000002",
  "77100000-0000-4000-8000-000000000003",
  "77100000-0000-4000-8000-000000000004",
  "77100000-0000-4000-8000-000000000005",
  "77100000-0000-4000-8000-000000000006",
] as const;

async function limpiarEventosFixture() {
  await sql`
    DELETE FROM evento_asistencia_social
    WHERE id IN (${sql.join(FIXTURE_EVENT_IDS.map((id) => sql`${id}::uuid`))})
       OR codigo IN ('AS-H71-0001', 'AS-H71-0002', 'AS-H71-0003', 'AS-H71-0004', 'AS-H71-0005', 'AS-H71-0006')
       OR UPPER(TRIM(folio_fibe)) IN ('FIBE-2026-0001', 'FIBE-2026-0002', '01.05.000001');
  `.execute(db);
}

export async function sembrarFixtureH71(
  options: { cleanOnly?: boolean } = {}
): Promise<void> {
  if (options.cleanOnly) {
    await limpiarEventosFixture();
    console.log("[seed:h71] Fixture HU-71 eliminado correctamente.");
    return;
  }

  await limpiarEventosFixture();

  // 1. Resolver cuadrantes y usuarios RBAC sin colisionar con cuentas base
  const [cuadranteSur, cuadranteNorte, cuadranteCosta, cuadranteCalle, rolAsistenteSocial, admin, encargado] =
    await Promise.all([
      resolverCuadrante("CUA_SUR"),
      resolverCuadrante("CUA_NORTE"),
      resolverCuadrante("CUA_COSTA"),
      resolverCuadrante("CUA_CALLE_CALLE"),
      resolverRol("ASISTENTE_SOCIAL"),
      resolverUsuario("admin@valdivia.cl"),
      resolverUsuario("encargado@valdivia.cl"),
    ]);

  const asistenteSocialId = await upsertUsuarioSeed({
    id: "00000000-0000-4000-8000-000000000019",
    rut: "17444555-9",
    nombres: "Claudia",
    apellidos: "Rojas Vidal",
    email: "asistente.social@valdivia.cl",
    telefono: "+56984000001",
    rolId: rolAsistenteSocial.id,
    cuadranteId: cuadranteSur.id,
    passwordHash: HASH_VALDIVIA_2026,
    activo: true,
    estadoOperativo: "en_mision",
  });

  await upsertPersonalSeed({
    id: "40000000-0000-4000-8000-000000000019",
    usuarioId: asistenteSocialId,
    cuadranteId: cuadranteSur.id,
    cargo: "Asistente Social",
    especialidad: "Evaluación Social y Ficha FIBE",
    disponibleTerreno: true,
  });

  const adminId = admin.id;
  const encargadoId = encargado.id;

  // 2. Insertar los 6 casos en evento_asistencia_social (coordenadas alineadas a cuadrantes dev)
  const detallesCaso1 = JSON.stringify({
    familias: [
      {
        referencia: "Hogar 1",
        nucleoFamiliarTotal: 4,
        cantidadNinos: 1,
        cantidadAdultosMayores: 1,
        personasDiscapacitadas: 0,
        personasElectrodependientes: 0,
        mascotasAfectadas: 1,
        nivelCompromisoVivienda: "MODERADO",
        contactoNombre: "María González",
        contactoTelefono: "+56912345678",
      },
    ],
    familiasAfectadas: 1,
    nucleoFamiliarTotal: 4,
    cantidadNinos: 1,
    cantidadAdultosMayores: 1,
    personasDiscapacitadas: 0,
    personasElectrodependientes: 0,
    mascotasAfectadas: 1,
    nivelCompromisoVivienda: "MODERADO",
    danosEstimados: "Filtración en techumbre y humedad en dormitorio principal.",
  });

  const datosFibeCaso3 = JSON.stringify(
    construirDatosFibeSeed({
      nombreEmergencia: "Sistema Frontal Valdivia — Las Ánimas",
      calle: "Av. España",
      numero: "890",
      poblacionSectorVilla: "Las Ánimas",
      telefono1: "+56955551111",
      encuestadoNombre: "Camila Soto",
      encuestadoRut: "15444555-2",
      encuestadorNombre: "Claudia Rojas Vidal",
      encuestadorRut: "17444555-9",
      afectacionVivienda: "MUY_AFECTADA",
      cantidadIntegrantes: 5,
      observaciones: "Grupo familiar evaluado en terreno; vivienda con daño mayor no habitable.",
    })
  );

  const datosFibeCaso5 = JSON.stringify(
    construirDatosFibeSeed({
      nombreEmergencia: "Vientos Fuertes Sector Costero",
      calle: "Camino a Niebla",
      numero: "Km 3",
      poblacionSectorVilla: "Torobayo",
      telefono1: "+56977773333",
      zona: "RURAL",
      encuestadoNombre: "Javiera Morales",
      encuestadoRut: "18111222-0",
      encuestadorNombre: "Claudia Rojas Vidal",
      encuestadorRut: "17444555-9",
      afectacionVivienda: "POCO_AFECTADA",
      cantidadIntegrantes: 2,
      observaciones: "Caso cerrado tras entrega de ayuda inicial en DGRD.",
    })
  );

  const datosFibeCaso6 = JSON.stringify(
    construirDatosFibeSeed({
      nombreEmergencia: "Anegamiento Preventivo Sector Sur",
      calle: "Av. Simpson",
      numero: "450",
      poblacionSectorVilla: "Sector Sur",
      telefono1: "+56988884444",
      encuestadoNombre: "Luis Hernández",
      encuestadoRut: "16222333-K",
      encuestadorNombre: "Claudia Rojas Vidal",
      encuestadorRut: "17444555-9",
      afectacionVivienda: "NO_AFECTADA",
      cantidadIntegrantes: 3,
      observaciones: "Vivienda sin daño estructural; se registra FIBE completa con folio oficial.",
    })
  );

  await sql`
    INSERT INTO evento_asistencia_social (
      id, codigo, descripcion, tipo_afectacion, personas_afectadas, familias_afectadas,
      direccion_texto, latitud, longitud, ubicacion,
      contacto_nombre, contacto_telefono, contacto_rut,
      prioridad, estado, cuadrante_id, asistente_social_id,
      asignado_por_id, asignado_en,
      detalles_evaluacion, datos_fibe, folio_fibe, nivel_dano_vivienda, observaciones_fibe,
      fibe_registrada_en, fibe_registrada_por_id, fecha_cierre, observaciones_cierre,
      creado_por_id, actualizado_por_id
    )
    VALUES
      (
        ${FIXTURE_EVENT_IDS[0]}::uuid,
        'AS-H71-0001',
        'Caso asignado con evaluación preliminar de patrulla verificadora para precarga FIBE.',
        'VIVIENDA_ANEGADA',
        4,
        1,
        'Calle Los Alerces 1420, Sector Collico',
        -39.8174,
        -73.2145,
        ST_SetSRID(ST_MakePoint(-73.2145, -39.8174), 4326),
        'María González',
        '+56912345678',
        '12345678-5',
        'ALTA',
        'ASIGNADO',
        ${cuadranteCalle.id},
        ${asistenteSocialId},
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '3 hours',
        ${detallesCaso1}::jsonb,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        ${encargadoId},
        NULL
      ),
      (
        ${FIXTURE_EVENT_IDS[1]}::uuid,
        'AS-H71-0002',
        'Caso asignado sin evaluación preliminar previa (ideal para probar selector vacío y 409 folio duplicado).',
        'DANO_ESTRUCTURAL',
        2,
        1,
        'Av. Ramón Picarte 1520, Valdivia',
        -39.8245,
        -73.2312,
        ST_SetSRID(ST_MakePoint(-73.2312, -39.8245), 4326),
        'Juan Pérez',
        '+56987654321',
        '14222333-3',
        'MEDIA',
        'ASIGNADO',
        ${cuadranteCalle.id},
        ${asistenteSocialId},
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '2 hours',
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        ${encargadoId},
        NULL
      ),
      (
        ${FIXTURE_EVENT_IDS[2]}::uuid,
        'AS-H71-0003',
        'Caso con Ficha FIBE ya registrada en terreno, listo para edición y validación de folio único.',
        'VIVIENDA_ANEGADA',
        5,
        1,
        'Av. España 890, Las Ánimas',
        -39.8052,
        -73.2295,
        ST_SetSRID(ST_MakePoint(-73.2295, -39.8052), 4326),
        'Camila Soto',
        '+56955551111',
        '15444555-2',
        'CRITICA',
        'EN_EVALUACION_FIBE',
        ${cuadranteNorte.id},
        ${asistenteSocialId},
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '4 hours',
        NULL,
        ${datosFibeCaso3}::jsonb,
        'FIBE-2026-0001',
        'MAYOR_NO_HABITABLE',
        'Grupo familiar evaluado en terreno; vivienda con daño mayor no habitable.',
        CURRENT_TIMESTAMP,
        ${asistenteSocialId},
        NULL,
        NULL,
        ${encargadoId},
        ${asistenteSocialId}
      ),
      (
        ${FIXTURE_EVENT_IDS[3]}::uuid,
        'AS-H71-0004',
        'Caso pendiente sin asistente social asignado (no debe habilitar acción FIBE).',
        'ANEGAMIENTO',
        3,
        1,
        'General Lagos 1190, Valdivia',
        -39.8221,
        -73.2498,
        ST_SetSRID(ST_MakePoint(-73.2498, -39.8221), 4326),
        'Rodrigo Fuentes',
        '+56966662222',
        '16777888-7',
        'MEDIA',
        'PENDIENTE',
        ${cuadranteCalle.id},
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        ${encargadoId},
        NULL
      ),
      (
        ${FIXTURE_EVENT_IDS[4]}::uuid,
        'AS-H71-0005',
        'Caso finalizado con Ficha FIBE cerrada (no debe permitir registro ni edición).',
        'VOLADURA_TECHUMBRE',
        2,
        1,
        'Camino a Niebla Km 3, Sector Costa',
        -39.8451,
        -73.3200,
        ST_SetSRID(ST_MakePoint(-73.3200, -39.8451), 4326),
        'Javiera Morales',
        '+56977773333',
        '18111222-0',
        'BAJA',
        'FINALIZADO',
        ${cuadranteCosta.id},
        ${asistenteSocialId},
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '2 days',
        NULL,
        ${datosFibeCaso5}::jsonb,
        'FIBE-2026-0002',
        'LEVE',
        'Caso cerrado tras entrega de ayuda inicial en DGRD.',
        CURRENT_TIMESTAMP - interval '1 day',
        ${asistenteSocialId},
        CURRENT_TIMESTAMP - interval '1 day',
        'Caso social concluido y archivado tras entrega de ayuda inicial en DGRD.',
        ${adminId},
        ${asistenteSocialId}
      ),
      (
        ${FIXTURE_EVENT_IDS[5]}::uuid,
        'AS-H71-0006',
        'Caso en evaluación FIBE con folio oficial numérico con puntos (01.05.000001) y vivienda NO_AFECTADA.',
        'VIVIENDA_ANEGADA',
        3,
        1,
        'Av. Simpson Sur 450, Sector Sur',
        -39.8421,
        -73.2355,
        ST_SetSRID(ST_MakePoint(-73.2355, -39.8421), 4326),
        'Luis Hernández',
        '+56988884444',
        '16222333-K',
        'MEDIA',
        'EN_EVALUACION_FIBE',
        ${cuadranteSur.id},
        ${asistenteSocialId},
        ${encargadoId},
        CURRENT_TIMESTAMP - interval '5 hours',
        NULL,
        ${datosFibeCaso6}::jsonb,
        '01.05.000001',
        'NO_AFECTADA',
        'Vivienda sin daño estructural; se registra FIBE completa con folio oficial.',
        CURRENT_TIMESTAMP,
        ${asistenteSocialId},
        NULL,
        NULL,
        ${encargadoId},
        ${asistenteSocialId}
      );
  `.execute(db);

  console.log("[seed:h71] Fixture HU-71 sembrado exitosamente:");
  console.log("  - Usuarios (clave dev: Valdivia2026!):");
  console.log(`    * asistente.social@valdivia.cl (${asistenteSocialId}) [con asistencia_social:fibe:gestionar]`);
  console.log(`    * admin@valdivia.cl            (${adminId}) [con asistencia_social:fibe:gestionar]`);
  console.log(`    * encargado@valdivia.cl        (${encargadoId}) [con asistencia_social:fibe:gestionar]`);
  console.log("  - Casos en evento_asistencia_social:");
  console.log("    * AS-H71-0001 -> ASIGNADO (con detalles_evaluacion MODERADO, 4 personas)");
  console.log("    * AS-H71-0002 -> ASIGNADO (sin detalles_evaluacion, 2 personas)");
  console.log("    * AS-H71-0003 -> EN_EVALUACION_FIBE (folio FIBE-2026-0001, MAYOR_NO_HABITABLE)");
  console.log("    * AS-H71-0004 -> PENDIENTE (sin asignar)");
  console.log("    * AS-H71-0005 -> FINALIZADO (folio FIBE-2026-0002, LEVE)");
  console.log("    * AS-H71-0006 -> EN_EVALUACION_FIBE (folio 01.05.000001, NO_AFECTADA)");
}

if (require.main === module || process.argv[1]?.includes("seed-h71")) {
  sembrarFixtureH71({ cleanOnly: process.argv.includes("--clean") })
    .catch((err) => {
      console.error("[seed:h71] Error al ejecutar el fixture HU-71:", err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await db.destroy();
    });
}

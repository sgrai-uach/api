import {
  db,
  parseSeedArgs,
  preflightSchema,
  sincronizarRolesGlobalesBase,
  verificarEntornoSeedPermitido,
  type SeedCliOptions,
} from "./core";
import { sembrarUsuariosBase, sembrarUsuariosQa } from "./usuarios-base";
import { sembrarPatrullasVerificadoras } from "../seed-patrullas";
import { sembrarLideresCuadrante } from "./lideres-cuadrante";
import { sembrarDatosKanban } from "../../src/lib/db/seed-kanban";
import { sembrarEstadosIncidentes } from "../seed-estados-incidentes";
import { sembrarAvisosCallcenter } from "./callcenter-avisos";
import { sembrarPuntosCriticos } from "../seed-puntos-criticos";
import { sembrarEventosAtp } from "./eventos-atp";
import { sembrarEventosRecuperacion } from "../seed-recuperacion";
import { sembrarEventosPrevencion } from "../seed-eventos-prevencion";
import { sembrarFixtureH21 } from "../seed-h21";
import { sembrarFixtureH25 } from "./h25";
import { sembrarFixtureH38 } from "./h38";
import { sembrarFixtureH41 } from "./h41";
import { sembrarFixtureH46 } from "./h46";
import { sembrarFixtureH71 } from "../seed-h71";
import { sembrarFixtureH73 } from "../seed-h73";
import { sembrarFixtureH74 } from "../seed-h74";
import { sembrarFixtureH75 } from "../seed-h75";
import { sembrarFixtureH72 } from "./h72";
import { sembrarUbicacionesMapaH19 } from "../seed-h19-mapa";
import { sembrarLimitesCuadrantesAproximados } from "./limites-cuadrantes-dev";
import { sembrarAuditoriaSistema } from "./auditoria-sistema";
import { sembrarSolicitudesApoyo } from "./solicitudes-apoyo";

interface SeedModule {
  id: string;
  tier: "base" | "qa";
  descripcion: string;
  run: (options: SeedCliOptions) => Promise<void>;
}

/**
 * Orquestador único de seeds del SGRAI.
 *
 * `npm run db:seed` ejecuta todos los módulos (base + QA) en orden.
 * `npm run db:seed:base` ejecuta solo los módulos operativos base (--profile=base).
 * Los módulos son idempotentes y bloquean ejecución accidental en NODE_ENV=production.
 */
const MODULES: SeedModule[] = [
  {
    id: "usuarios-base",
    tier: "base",
    descripcion: "4 usuarios institucionales base (ADMIN, CALL_CENTER, ENCARGADO, SUPERVISOR)",
    run: () => sembrarUsuariosBase(),
  },
  {
    id: "roles-globales",
    tier: "base",
    descripcion: "Sincronización de roles globales (es_global) y limpieza de cuadrante en cuentas globales",
    run: () => sincronizarRolesGlobalesBase(),
  },
  {
    id: "usuarios-qa",
    tier: "qa",
    descripcion: "3 usuarios QA de Call Center (operador.qa, carlos.miranda, patricia.valenzuela)",
    run: () => sembrarUsuariosQa(),
  },
  {
    id: "patrullas",
    tier: "base",
    descripcion: "Usuarios PATRULLA, personal, vehículos y patrullas verificadoras base",
    run: () => sembrarPatrullasVerificadoras(),
  },
  {
    id: "lideres-cuadrante",
    tier: "base",
    descripcion: "Líderes de cuadrante (LIDER_CUADRANTE) en los 4 cuadrantes",
    run: () => sembrarLideresCuadrante(),
  },
  {
    id: "kanban",
    tier: "base",
    descripcion: "Incidentes, misiones, cuadrillas y recursos del tablero Kanban",
    run: () => sembrarDatosKanban(),
  },
  {
    id: "h25",
    tier: "qa",
    descripcion: "Fixture QA HU-25: derivar incidente resuelto a Asistencia Social",
    run: () => sembrarFixtureH25(),
  },
  {
    id: "estados",
    tier: "base",
    descripcion: "Incidentes (incluye DERIVADO_CUADRANTE), relaciones y misiones",
    run: () => sembrarEstadosIncidentes(),
  },
  {
    id: "solicitudes-apoyo",
    tier: "base",
    descripcion: "Solicitudes de apoyo inter-cuadrante, asignaciones temporales y notificaciones (095)",
    run: () => sembrarSolicitudesApoyo(),
  },
  {
    id: "callcenter-avisos",
    tier: "base",
    descripcion: "Avisos ciudadanos (aviso_incidente) con prioridad base y grupo familiar",
    run: () => sembrarAvisosCallcenter(),
  },
  {
    id: "puntos-criticos",
    tier: "base",
    descripcion: "Puntos críticos de prevención y misión preventiva activa",
    run: () => sembrarPuntosCriticos(),
  },
  {
    id: "eventos-atp",
    tier: "base",
    descripcion: "Eventos ATP presente y pasado para el catálogo H62",
    run: () => sembrarEventosAtp(),
  },
  {
    id: "recuperacion",
    tier: "base",
    descripcion: "Eventos de recuperación, misiones e insumos asociados",
    run: () => sembrarEventosRecuperacion(),
  },
  {
    id: "eventos-prevencion",
    tier: "base",
    descripcion: "Eventos de prevención en puntos críticos, COGRID y misiones (H76)",
    run: () => sembrarEventosPrevencion(),
  },
  {
    id: "h21",
    tier: "qa",
    descripcion: "Fixture QA HU-21: asignar cuadrilla y liberar patrulla",
    run: async (options) => {
      if (options.clean) {
        await sembrarFixtureH21({ cleanOnly: true });
      }
      await sembrarFixtureH21();
    },
  },
  {
    id: "h38",
    tier: "qa",
    descripcion: "Fixture QA HU-38: evaluar terreno y asignar/modificar prioridad",
    run: () => sembrarFixtureH38(),
  },
  {
    id: "h41",
    tier: "qa",
    descripcion: "Fixture QA HU-41: cuadrillas con dotación y rechazo de misión",
    run: async (options) => {
      if (options.clean) {
        await sembrarFixtureH41({ cleanOnly: true });
      }
      await sembrarFixtureH41();
    },
  },
  {
    id: "h46",
    tier: "qa",
    descripcion: "Fixture QA HU-46: Eventos ATP, integrantes sexo/edad, FIBE y datos completos para Informe ALFA SENAPRED",
    run: () => sembrarFixtureH46(),
  },
  {
    id: "h71",
    tier: "qa",
    descripcion: "Fixture QA HU-71: registro de Ficha Básica de Emergencia (FIBE)",
    run: async (options) => {
      if (options.clean) {
        await sembrarFixtureH71({ cleanOnly: true });
      }
      await sembrarFixtureH71();
    },
  },
  {
    id: "h73",
    tier: "qa",
    descripcion: "Fixture QA HU-73: operativos de recuperación post-desastre",
    run: () => sembrarFixtureH73(),
  },
  {
    id: "h74",
    tier: "qa",
    descripcion: "Fixture QA HU-74: planificación y reasignación de operativos",
    run: () => sembrarFixtureH74(),
  },
  {
    id: "h75",
    tier: "qa",
    descripcion: "Fixture QA HU-75: cierre formal de operativo de recuperación",
    run: () => sembrarFixtureH75(),
  },
  {
    id: "h72",
    tier: "qa",
    descripcion: "Fixture QA HU-72: casos sociales FIBE, finalizados y descartados",
    run: () => sembrarFixtureH72(),
  },
  {
    id: "h19",
    tier: "qa",
    descripcion: "Ubicaciones georreferenciadas de prueba para mapa interactivo (H19)",
    run: () => sembrarUbicacionesMapaH19(),
  },
  {
    id: "limites-dev",
    tier: "base",
    descripcion: "Límites aproximados de cuadrantes (NO OFICIAL - solo desarrollo local)",
    run: async () => {
      await sembrarLimitesCuadrantesAproximados();
    },
  },
  {
    id: "auditoria-sistema",
    tier: "base",
    descripcion: "Eventos de auditoría estructurada del sistema (Migración 090)",
    run: () => sembrarAuditoriaSistema(),
  },
];

function imprimirAyuda(): void {
  console.log("");
  console.log("Orquestador de seeds SGRAI");
  console.log("");
  console.log("Uso:");
  console.log("  npm run db:seed                      Ejecuta todos los módulos (base + QA)");
  console.log("  npm run db:seed:base                 Ejecuta solo los módulos operativos base");
  console.log("  npm run db:seed -- --profile=base    Equivalente a db:seed:base");
  console.log("  npm run db:seed -- --only=h38        Ejecuta solo el módulo indicado");
  console.log("  npm run db:seed -- --only=h21,h38    Ejecuta varios módulos");
  console.log("  npm run db:seed -- --skip=estados    Omite módulos");
  console.log("  npm run db:seed -- --clean           Limpia fixtures QA y vuelve a sembrar");
  console.log("");
  console.log("Módulos disponibles:");
  for (const modulo of MODULES) {
    console.log(`  - ${modulo.id.padEnd(18)} [${modulo.tier}] ${modulo.descripcion}`);
  }
  console.log("");
  console.log("Sembrador REST aleatorio (requiere API levantada):");
  console.log("  npm run seed:legacy -- [cantidad] [--promover]");
  console.log("");
}

async function main(): Promise<void> {
  const options = parseSeedArgs();

  if (options.help) {
    imprimirAyuda();
    return;
  }

  verificarEntornoSeedPermitido(options.forceProduction);
  await preflightSchema();

  const idsDisponibles = new Set(MODULES.map((m) => m.id));

  if (options.only) {
    const desconocidos = options.only.filter((id) => !idsDisponibles.has(id));
    if (desconocidos.length > 0) {
      throw new Error(
        `Módulos desconocidos: ${desconocidos.join(", ")}. Disponibles: ${[...idsDisponibles].join(", ")}.`
      );
    }
  }

  const modulosSeleccionados = MODULES.filter((modulo) => {
    if (options.only && !options.only.includes(modulo.id)) return false;
    if (!options.only && options.profile === "base" && modulo.tier !== "base") return false;
    if (options.skip.includes(modulo.id)) return false;
    return true;
  });

  if (modulosSeleccionados.length === 0) {
    console.log("No hay módulos seleccionados para ejecutar.");
    return;
  }

  if (options.clean) {
    console.log(
      "Modo --clean: los fixtures QA se limpian y recrean. " +
        "Los módulos de datos base se actualizan por upsert."
    );
  }

  console.log("");
  console.log("════════════════════════════════════════════════════════════");
  console.log(` SGRAI — Orquestador de seeds (perfil: ${options.only ? "only" : options.profile})`);
  console.log("════════════════════════════════════════════════════════════");
  console.log(` Módulos: ${modulosSeleccionados.map((m) => m.id).join(" → ")}`);
  console.log("════════════════════════════════════════════════════════════");

  for (const [indice, modulo] of modulosSeleccionados.entries()) {
    console.log("");
    console.log(
      `[${indice + 1}/${modulosSeleccionados.length}] ${modulo.id.toUpperCase()} — ${modulo.descripcion}`
    );
    console.log("────────────────────────────────────────────────────────────");
    await modulo.run(options);
  }

  console.log("");
  console.log("════════════════════════════════════════════════════════════");
  console.log(" Seeds ejecutados correctamente.");
  console.log(" Credenciales dev (contraseña: Valdivia2026!):");
  console.log("   - admin@valdivia.cl           (ADMIN)");
  console.log("   - encargado@valdivia.cl       (ENCARGADO)");
  console.log("   - supervisor@valdivia.cl      (SUPERVISOR / Encargado Comunal)");
  console.log("   - callcenter@valdivia.cl      (CALL_CENTER)");
  console.log("   - lider.norte@valdivia.cl     (LIDER_CUADRANTE - Norte)");
  console.log("   - lider.sur@valdivia.cl       (LIDER_CUADRANTE - Sur)");
  console.log("   - lider.costa@valdivia.cl     (LIDER_CUADRANTE - Costa)");
  console.log("   - lider.callecalle@valdivia.cl(LIDER_CUADRANTE - Calle Calle)");
  console.log("   - delegado@valdivia.cl        (CAPATAZ_CUADRILLA)");
  console.log("   - pedro.patrulla@valdivia.cl  (PATRULLA_VERIFICADORA)");
  console.log("   - asistente.social@valdivia.cl(ASISTENTE_SOCIAL)");
  console.log("════════════════════════════════════════════════════════════");
  console.log("");
}

main()
  .then(async () => {
    await db.destroy();
    process.exit(0);
  })
  .catch(async (error: unknown) => {
    console.error("");
    console.error("Error ejecutando los seeds:", error);
    await db.destroy();
    process.exit(1);
  });

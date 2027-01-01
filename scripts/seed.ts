/**
 * Script para insertar N cantidad de avisos / incidentes vía API REST.
 * 
 * Uso:
 *   npx tsx scripts/seed.ts [cantidad] [--promover]
 * 
 * Ejemplos:
 *   npx tsx scripts/seed.ts 5              # Crea 5 avisos pendientes para el Call Center
 *   npx tsx scripts/seed.ts 3 --promover   # Crea 3 avisos y los promueve a la tabla incidente
 */

import { loadEnvConfig } from "@next/env";
import { db } from "../src/lib/db";

loadEnvConfig(process.cwd());

async function resolveApiBaseUrl(): Promise<string> {
  if (process.env.API_BASE_URL) {
    return process.env.API_BASE_URL;
  }
  const candidatePorts = [process.env.PORT, "3000", "3001"].filter(Boolean) as string[];
  for (const port of Array.from(new Set(candidatePorts))) {
    try {
      const res = await fetch(`http://localhost:${port}/api/health`, { signal: AbortSignal.timeout(800) });
      if (res.ok) {
        return `http://localhost:${port}`;
      }
    } catch {
      // continuar
    }
  }
  return `http://localhost:${process.env.PORT || "3000"}`;
}

// Datos georreferenciados realistas en Valdivia
const UBICACIONES_VALDIVIA = [
  { direccion: "Av. Ramón Picarte 1520", latitud: -39.8245, longitud: -73.2312 },
  { direccion: "Av. Alemania 640", latitud: -39.8189, longitud: -73.2384 },
  { direccion: "Los Robles con Los Laureles, Isla Teja", latitud: -39.8105, longitud: -73.2511 },
  { direccion: "Costanera Arturo Prat 420", latitud: -39.8123, longitud: -73.2467 },
  { direccion: "Av. Pedro Montt con Simpson", latitud: -39.8310, longitud: -73.2289 },
  { direccion: "Av. España con Circunvalación, Las Ánimas", latitud: -39.8052, longitud: -73.2295 },
  { direccion: "Av. Francia con San Jorge", latitud: -39.8362, longitud: -73.2351 },
  { direccion: "General Lagos 1190", latitud: -39.8221, longitud: -73.2498 },
  { direccion: "Camino a Niebla Km 3, Torobayo", latitud: -39.8451, longitud: -73.2812 },
  { direccion: "Av. Balmaceda 180, Collico", latitud: -39.8174, longitud: -73.2145 },
];

const TIPOS_Y_DESCRIPCIONES = [
  {
    tipo: "Caída de árbol",
    descripcion: "Árbol de gran tamaño desplomado sobre el tendido eléctrico obstaculizando ambas pistas.",
  },
  {
    tipo: "Anegamiento",
    descripcion: "Colapso de sumideros y acumulación importante de aguas lluvias impidiendo el paso peatonal.",
  },
  {
    tipo: "Deslizamiento",
    descripcion: "Desprendimiento de material rocoso y barro en ladera cerca de la calzada principal.",
  },
  {
    tipo: "Corte de energía",
    descripcion: "Interrupción de suministro eléctrico por caída de postes y cables cortados.",
  },
  {
    tipo: "Daño estructural",
    descripcion: "Voladura de techumbres y daño severo en estructura de vivienda por temporal.",
  },
  {
    tipo: "Corte de agua potable",
    descripcion: "Rotura de matriz en calzada afectando abastecimiento a vecinos del sector.",
  },
  {
    tipo: "Otro",
    descripcion: "Emergencia comunal en vía pública que requiere evaluación técnica municipal.",
  },
];

const NOMBRES = [
  "Juan Pérez", "Camila Soto", "Rodrigo Fuentes", "María González",
  "Cristián Muñoz", "Javiera Morales", "Andrés Castro", "Valentina Rojas"
];

const ORIGENES = ["WEB", "CHATBOT", "LLAMADA_TELEFONICA"] as const;

async function autenticarCallCenter(apiBaseUrl: string): Promise<string> {
  const identificador = process.env.SEED_CALLCENTER_EMAIL ?? "callcenter@valdivia.cl";
  const password = process.env.SEED_PASSWORD ?? "Valdivia2026!";

  const res = await fetch(`${apiBaseUrl}/api/seguridad/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Auth-Mode": "bearer",
    },
    body: JSON.stringify({ identificador, password }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`No se pudo autenticar en /api/seguridad/login (${res.status}): ${errText}`);
  }

  const json = await res.json();
  const token: string | undefined = json?.data?.token;
  if (!token) {
    throw new Error("La respuesta de login no incluyó un token Bearer.");
  }
  return token;
}

interface TipoIncidenteApi {
  id: string;
  nombre: string;
}

function randomChoice<T>(array: readonly T[] | T[]): T {
  return array[Math.floor(Math.random() * array.length)];
}

function generarRutAleatorio(): string {
  const num = Math.floor(10000000 + Math.random() * 12000000);
  let suma = 0;
  let mul = 2;
  const numStr = num.toString();
  for (let i = numStr.length - 1; i >= 0; i--) {
    suma += parseInt(numStr[i], 10) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  const res = 11 - (suma % 11);
  const dv = res === 11 ? "0" : res === 10 ? "K" : res.toString();
  return `${num}-${dv}`;
}

async function main() {
  const args = process.argv.slice(2);
  const countArg = args.find((a) => !a.startsWith("--"));
  const count = countArg ? parseInt(countArg, 10) : 5;
  const promoverAIncidente = args.includes("--promover");

  if (isNaN(count) || count <= 0) {
    console.error("❌ Por favor indica una cantidad válida mayor a 0.");
    process.exit(1);
  }

  const API_BASE_URL = await resolveApiBaseUrl();

  console.log(`\n🚀 Iniciando inserción de ${count} registros vía API (${API_BASE_URL})...\n`);

  let tiposDisponibles: TipoIncidenteApi[] = [];
  let bearerToken: string | null = null;
  if (promoverAIncidente) {
    bearerToken = await autenticarCallCenter(API_BASE_URL);
    try {
      tiposDisponibles = await db
        .selectFrom("tipo_incidente")
        .select(["id", "nombre"])
        .where("activo", "=", true)
        .execute();
    } catch (e) {
      console.warn("⚠️ No se pudo consultar tipo_incidente desde la base de datos:", e);
    }
  }

  let creadosExito = 0;
  let promovidosExito = 0;

  for (let i = 1; i <= count; i++) {
    const ubicacion = randomChoice(UBICACIONES_VALDIVIA);
    const tipo = randomChoice(TIPOS_Y_DESCRIPCIONES);
    const informante = randomChoice(NOMBRES);
    const origen = randomChoice(ORIGENES);

    const payloadAviso = {
      tipoAfectacion: tipo.tipo,
      direccion: ubicacion.direccion,
      descripcion: `${tipo.descripcion} (Generado automáticamente #${i})`,
      informanteNombre: informante,
      informanteRut: generarRutAleatorio(),
      informanteTelefono: `+569${Math.floor(10000000 + Math.random() * 90000000)}`,
      latitud: ubicacion.latitud + (Math.random() - 0.5) * 0.005,
      longitud: ubicacion.longitud + (Math.random() - 0.5) * 0.005,
      origenReporte: origen,
    };

    try {
      // 1. Crear Aviso preliminar (POST /api/incidentes/avisos)
      const resAviso = await fetch(`${API_BASE_URL}/api/incidentes/avisos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadAviso),
      });

      if (resAviso.status === 429) {
        const retryAfter = resAviso.headers.get("retry-after") ?? "600";
        console.warn(
          `⏳ [${i}/${count}] Rate limit alcanzado en POST /api/incidentes/avisos (Retry-After: ${retryAfter}s). Deteniendo envío.`
        );
        break;
      }

      if (!resAviso.ok) {
        const errorText = await resAviso.text();
        console.error(`❌ [${i}/${count}] Error creando aviso: ${resAviso.status} - ${errorText}`);
        continue;
      }

      const jsonAviso = await resAviso.json();
      const aviso = jsonAviso.data;
      creadosExito++;

      const direccionVisible = aviso.direccion ?? aviso.direccionTexto ?? payloadAviso.direccion;
      console.log(
        `✅ [${i}/${count}] Aviso creado: ID=${aviso.id.slice(0, 8)}... | Código=${aviso.codigoSeguimiento} | Tipo: "${aviso.tipoAfectacion}" | Lugar: "${direccionVisible}"`
      );

      // 2. Si se solicitó --promover, verificar y transformar a Incidente formal
      if (promoverAIncidente && bearerToken) {
        const tipoMatch = tiposDisponibles.find((t) =>
          t.nombre && t.nombre.toLowerCase().includes(aviso.tipoAfectacion.toLowerCase())
        ) || tiposDisponibles[0];

        if (!tipoMatch) {
          console.error("   ⚠️ No hay tipos de incidente disponibles en la base de datos para promover.");
          continue;
        }

        const resVerificar = await fetch(`${API_BASE_URL}/api/incidentes/avisos/${aviso.id}/verificar`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${bearerToken}`,
          },
          body: JSON.stringify({
            tipoIncidenteId: tipoMatch.id,
            descripcion: `Incidente formal verificado: ${aviso.descripcion}`,
            requiereAsistenciaSocial: Math.random() > 0.7,
          }),
        });

        if (!resVerificar.ok) {
          const errorText = await resVerificar.text();
          console.error(`   ⚠️ Error promoviendo a Incidente formal: ${resVerificar.status} - ${errorText}`);
        } else {
          const jsonVerif = await resVerificar.json();
          promovidosExito++;
          console.log(
            `   🎉 Promovido a Incidente Formal -> Folio: ${jsonVerif.incidente.folio} (Estado: ${jsonVerif.incidente.estado})`
          );
        }
      }
    } catch (err: unknown) {
      console.error(`❌ [${i}/${count}] Error de conexión:`, (err as Error).message);
    }
  }

  console.log(`\n-----------------------------------------------------`);
  console.log(`Resumen:`);
  console.log(`- Avisos registrados con éxito: ${creadosExito}/${count}`);
  if (promoverAIncidente) {
    console.log(`- Promovidos a tabla Incidente: ${promovidosExito}/${count}`);
  } else {
    console.log(`- Estado de los avisos: PENDIENTE_VERIFICACION (visibles en /callcenter)`);
  }
  console.log(`-----------------------------------------------------\n`);
  await db.destroy();
}

main().catch(console.error);

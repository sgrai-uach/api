import { createServer } from "http";
import next from "next";
import { Server as SocketIOServer } from "socket.io";
import Redis from "ioredis";
import { loadEnvConfig } from "@next/env";
import { validarConfiguracionSeguridad } from "./lib/config/env";
import { ensureRedisReady } from "./lib/redis";
import { esOrigenPermitido } from "./lib/security/cors";
import { setSocketServer, REDIS_SOCKET_CHANNEL } from "./lib/socket";
import { puedeSupervisarTerreno } from "./modules/seguridad/permisos.constants";
import { seguridadRepository } from "./modules/seguridad/repository";
import {
  registrarMiddlewareAuthSocket,
  registrarHandlersBaseYTelemetria,
  procesarMensajeRedisSocket,
} from "./lib/socket/telemetria.handler";
import { actualizarEstadoNotificacionService } from "./modules/misiones/notificacion-mision.service";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
} from "./lib/socket/types";

// Cargar variables de entorno desde .env, .env.local, etc.
loadEnvConfig(process.cwd());

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "0.0.0.0";
const port = parseInt(process.env.PORT || "3001", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

async function bootstrap() {
  validarConfiguracionSeguridad();
  const redisConectado = await ensureRedisReady(1500);
  if (!redisConectado && process.env.REDIS_URL) {
    console.warn("> Advertencia: Redis principal no disponible al arranque; operando con fallback compartido PostgreSQL.");
  }
  await app.prepare();

  const httpServer = createServer((req, res) => {
    if (req.url?.startsWith("/api/socket.io")) {
      return;
    }
    handle(req, res);
  });

  const io = new SocketIOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(httpServer, {
    path: "/api/socket.io/",
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      if (!origin || esOrigenPermitido(origin)) {
        callback(null, true);
        return;
      }
      const forwardedHost = req.headers["x-forwarded-host"];
      const rawForwarded = Array.isArray(forwardedHost)
        ? forwardedHost[0]
        : forwardedHost?.split(",")[0];
      const host = (rawForwarded || req.headers.host || "").trim().toLowerCase();
      try {
        const parsed = new URL(origin);
        if (host && parsed.host.toLowerCase() === host) {
          callback(null, true);
          return;
        }
      } catch {
        // Ignorar origin malformado
      }
      callback("Origen no autorizado por CORS", false);
    },
    cors: {
      origin: (origin, callback) => {
        if (!origin || esOrigenPermitido(origin)) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      methods: ["GET", "POST"],
      credentials: true,
    },
    // Recuperación de estado de conexión tras microcortes (revalidando middlewares JWT)
    connectionStateRecovery: {
      maxDisconnectionDuration: 2 * 60 * 1000,
      skipMiddlewares: false,
    },
  });

  // Suscribirse al canal de Redis para recibir eventos de Workers / Route Handlers / otras instancias
  if (process.env.REDIS_URL) {
    try {
      const redisSubscriber = new Redis(process.env.REDIS_URL, {
        maxRetriesPerRequest: 3,
        retryStrategy: (times: number) => Math.min(times * 500, 5000),
        lazyConnect: true,
      });
      redisSubscriber.on("error", () => {});
      redisSubscriber.on("ready", () => {
        void redisSubscriber.subscribe(REDIS_SOCKET_CHANNEL).catch(() => {});
      });

      await redisSubscriber.connect();
      await redisSubscriber.subscribe(REDIS_SOCKET_CHANNEL);

      redisSubscriber.on("message", (channel, message) => {
        if (channel === REDIS_SOCKET_CHANNEL) {
          procesarMensajeRedisSocket(io, message);
        }
      });
      console.log("> Conectado a Redis Pub/Sub para eventos de Socket.io.");
    } catch {
      console.warn("> Advertencia: Redis no disponible para Socket.io, operando en memoria.");
    }
  }

  // Middleware JWT y handlers desacoplados de salas y telemetría GPS (HU-70)
  registrarMiddlewareAuthSocket(io);
  registrarHandlersBaseYTelemetria(io);

  // Handler de acuse de lectura de notificaciones tácticas (HU-35)
  io.on("connection", (socket) => {
    socket.on("notificacion:ack", async (payload, callback) => {
      try {
        if (!payload || !payload.notificacionId || !["RECIBIDA", "LEIDA"].includes(payload.estado)) {
          callback?.({ ok: false, error: "Payload inválido para notificacion:ack." });
          return;
        }

        if (!socket.data?.userId) {
          callback?.({
            ok: false,
            error: "Se requiere autenticación JWT para confirmar notificaciones tácticas.",
          });
          return;
        }

        const usuarioId = socket.data.userId;
        const actor = await seguridadRepository.obtenerUsuarioCompletoConPermisos(usuarioId);
        const esSupervisorTerreno = puedeSupervisarTerreno(actor?.permisos);

        const resultado = await actualizarEstadoNotificacionService(
          payload.notificacionId,
          payload.estado,
          usuarioId,
          esSupervisorTerreno
        );

        callback?.({ ok: true, message: resultado.message });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Error al procesar acuse de notificación.";
        callback?.({ ok: false, error: msg });
      }
    });
  });

  setSocketServer(io);

  httpServer.listen(port, hostname, () => {
    console.log(`> Servidor SGRAI API + WebSockets listo en http://${hostname}:${port}`);
  });
}

bootstrap().catch((err) => {
  console.error("Error al inicializar el servidor:", err);
  process.exit(1);
});

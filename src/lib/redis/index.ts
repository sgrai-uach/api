import Redis, { type RedisOptions } from "ioredis";

let redisClient: Redis | null = null;
let isTestingClientOverride = false;
let pendingConnectPromise: Promise<boolean> | null = null;

const DEFAULT_REDIS_OPTIONS: RedisOptions = {
  maxRetriesPerRequest: 2,
  connectTimeout: 2000,
  enableOfflineQueue: false,
  retryStrategy(times: number) {
    // Reintento exponencial con tope de 3 segundos
    return Math.min(times * 150, 3000);
  },
  lazyConnect: true,
};

/**
 * Retorna la instancia compartida de cliente Redis para operaciones de caché y almacenamiento rápido.
 * Si Redis no está configurado o falla la conexión, retorna null permitiendo degradación elegante.
 */
export function getRedisClient(): Redis | null {
  if (isTestingClientOverride) {
    if (redisClient && redisClient.status === "end") {
      redisClient = null;
      isTestingClientOverride = false;
    } else {
      return redisClient;
    }
  }

  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    return null;
  }

  if (redisClient && redisClient.status === "end") {
    redisClient = null;
  }

  if (!redisClient) {
    try {
      redisClient = new Redis(redisUrl, {
        ...DEFAULT_REDIS_OPTIONS,
      });

      redisClient.on("error", (err) => {
        // Log silencioso para evitar caídas de servidor si Redis se reinicia
        console.warn("[Redis Client Warning]:", err?.message || err);
      });

      redisClient.on("connect", () => {
        console.log("> Cliente Redis de caché conectado exitosamente.");
      });
    } catch (error) {
      console.warn("[Redis Init Error]:", error);
      redisClient = null;
    }
  }

  return redisClient;
}

/**
 * Crea una nueva conexión Redis independiente (ideal para suscriptores Pub/Sub dedicados).
 */
export function createRedisClient(customOptions?: RedisOptions): Redis | null {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    return null;
  }

  try {
    const client = new Redis(redisUrl, {
      ...DEFAULT_REDIS_OPTIONS,
      ...customOptions,
    });
    client.on("error", (err) => {
      console.warn("[Redis Dedicated Client Warning]:", err?.message || err);
    });
    return client;
  } catch (error) {
    console.warn("[Redis Dedicated Client Init Error]:", error);
    return null;
  }
}

/**
 * Garantiza que el cliente Redis compartido intente conectarse si `lazyConnect`
 * lo dejó en espera (`wait`) o desconectado, sin bloquear indefinidamente.
 */
export async function ensureRedisReady(timeoutMs = 300): Promise<boolean> {
  const client = getRedisClient();
  if (!client) return false;
  if (client.status === "ready") return true;

  if (pendingConnectPromise) {
    return pendingConnectPromise;
  }

  pendingConnectPromise = (async () => {
    try {
      if (
        client.status === "wait" ||
        client.status === "close" ||
        client.status === "end"
      ) {
        await Promise.race([
          client.connect().catch(() => undefined),
          new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
        ]);
      } else if (client.status === "connecting" || client.status === "reconnecting") {
        await new Promise<void>((resolve) => setTimeout(resolve, Math.min(timeoutMs, 150)));
      }
      return client.status === "ready";
    } catch {
      return false;
    } finally {
      pendingConnectPromise = null;
    }
  })();

  return pendingConnectPromise;
}

/**
 * Permite inyectar un cliente Redis (o null) en entornos de prueba unitaria.
 */
export function setRedisClientForTesting(client: Redis | null): void {
  redisClient = client;
  isTestingClientOverride = client !== null;
  pendingConnectPromise = null;
}

/**
 * Cierra la conexión del cliente Redis compartido.
 */
export async function closeRedisClient(): Promise<void> {
  isTestingClientOverride = false;
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    } finally {
      redisClient = null;
    }
  }
}

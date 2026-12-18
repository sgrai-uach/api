import net from "net";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import { BadRequestError } from "@/modules/seguridad/errors";

export interface ResultadoEscaneoAntivirus {
  limpio: boolean;
  omitido?: boolean;
  firma?: string;
}

export class MalwareDetectedError extends BadRequestError {
  constructor(message = "El archivo adjunto fue rechazado por detección de código malicioso.") {
    super(message);
    this.name = "MalwareDetectedError";
  }
}

/**
 * Envía un buffer al demonio ClamAV (`clamd`) mediante el protocolo TCP `zINSTREAM\0`.
 */
export function escanearConClamdTcp(
  buffer: Buffer,
  options: { host: string; port: number; timeoutMs: number }
): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({
      host: options.host,
      port: options.port,
    });

    let respuesta = "";
    let finalizado = false;

    const terminarError = (err: Error) => {
      if (finalizado) return;
      finalizado = true;
      socket.destroy();
      reject(err);
    };

    socket.setTimeout(options.timeoutMs, () => {
      terminarError(new Error("Tiempo de espera agotado al escanear con ClamAV."));
    });

    socket.on("error", (err) => {
      terminarError(err);
    });

    socket.on("data", (chunk) => {
      respuesta += chunk.toString("utf8");
    });

    socket.on("end", () => {
      if (finalizado) return;
      finalizado = true;
      resolve(respuesta.replace(/\0/g, "").trim());
    });

    socket.on("connect", () => {
      socket.write("zINSTREAM\0");

      const CHUNK_SIZE = 64 * 1024;
      for (let offset = 0; offset < buffer.length; offset += CHUNK_SIZE) {
        const slice = buffer.subarray(
          offset,
          Math.min(offset + CHUNK_SIZE, buffer.length)
        );
        const lenBuf = Buffer.alloc(4);
        lenBuf.writeUInt32BE(slice.length, 0);
        socket.write(lenBuf);
        socket.write(slice);
      }

      const endBuf = Buffer.alloc(4);
      endBuf.writeUInt32BE(0, 0);
      socket.write(endBuf);
    });
  });
}

let customScannerForTest:
  | ((buffer: Buffer) => Promise<string>)
  | null = null;

export function setClamavScannerForTest(
  fn: ((buffer: Buffer) => Promise<string>) | null
): void {
  customScannerForTest = fn;
}

/**
 * Escanea un archivo en memoria con ClamAV antes de escribirlo en disco.
 * En producción (`NODE_ENV === "production"`) opera en modo fail-closed por defecto.
 */
export async function escanearBufferAntivirus(
  buffer: Buffer,
  nombreArchivo: string,
  usuarioId?: string | null
): Promise<ResultadoEscaneoAntivirus> {
  const isProd = process.env.NODE_ENV === "production";
  const enabled = isProd
    ? process.env.ANTIVIRUS_ENABLED !== "false"
    : process.env.ANTIVIRUS_ENABLED === "true";

  if (!enabled && !customScannerForTest) {
    return { limpio: true, omitido: true };
  }

  const host = process.env.CLAMAV_HOST || "grupo1_clamav";
  const port = Number(process.env.CLAMAV_PORT || "3310");
  const timeoutMs = Number(process.env.CLAMAV_TIMEOUT_MS || "10000");
  const failOpen = !isProd && process.env.ANTIVIRUS_FAIL_OPEN === "true";

  try {
    const rawResult = customScannerForTest
      ? await customScannerForTest(buffer)
      : await escanearConClamdTcp(buffer, { host, port, timeoutMs });

    if (rawResult.endsWith("OK")) {
      return { limpio: true };
    }

    if (rawResult.includes("FOUND")) {
      const firma = rawResult.replace(/^stream:\s*/i, "").replace(/\s*FOUND$/i, "").trim();
      await registrarAuditoriaSeguridad({
        evento: "MALWARE_DETECTADO",
        severidad: "CRITICAL",
        usuarioId: usuarioId ?? null,
        ruta: "/api/evidencia/adjuntos",
        metodo: "POST",
        codigoHttp: 422,
        detalle: { nombreArchivo, firma },
      });
      throw new MalwareDetectedError(
        `El archivo fue rechazado por el antivirus documental (${firma || "amenaza detectada"}).`
      );
    }

    throw new Error(`Respuesta inesperada de ClamAV: ${rawResult}`);
  } catch (error) {
    if (error instanceof MalwareDetectedError) {
      throw error;
    }
    if (failOpen) {
      return { limpio: true, omitido: true };
    }
    await registrarAuditoriaSeguridad({
      evento: "ANTIVIRUS_NO_DISPONIBLE",
      severidad: "HIGH",
      usuarioId: usuarioId ?? null,
      ruta: "/api/evidencia/adjuntos",
      metodo: "POST",
      codigoHttp: 503,
      detalle: {
        error: error instanceof Error ? error.message : "Error de conexión con ClamAV",
      },
    });
    throw new BadRequestError(
      "El servicio de escaneo antivirus documental no se encuentra disponible. Intente nuevamente."
    );
  }
}

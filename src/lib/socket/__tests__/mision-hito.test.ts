/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServer, type Server as HttpServer } from "http";
import type { AddressInfo } from "net";
import { Server as SocketIOServer } from "socket.io";
import WebSocket from "ws";
import type Redis from "ioredis";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { generarTokenJwt } from "@/modules/seguridad/jwt";
import * as authService from "@/modules/seguridad/auth.service";
import { ForbiddenError } from "@/modules/seguridad/errors";
import {
  setSocketServer,
  setRedisPublisherForTesting,
  notificarMisionHitoRegistrado,
  REDIS_SOCKET_CHANNEL,
  SOCKET_INSTANCE_ID,
} from "../index";
import {
  esSalaRestringida,
  registrarMiddlewareAuthSocket,
  registrarHandlersBaseYTelemetria,
  procesarMensajeRedisSocket,
  type TypedSocketIOServer,
} from "../telemetria.handler";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
  MisionHitoRegistradoPayload,
} from "../types";

function crearPayloadHitoEjemplo(misionId: string): MisionHitoRegistradoPayload {
  return {
    id: "70000000-0000-4000-8000-000000000001",
    misionId,
    hito: "LLEGADA_TERRENO",
    etiqueta: "Llegada a Terreno",
    descripcion: "Cuadrilla arribó al punto de emergencia.",
    registradoPorId: "00000000-0000-4000-8000-000000000005",
    registradoPor: {
      id: "00000000-0000-4000-8000-000000000005",
      nombre: "Carlos Gómez",
      email: "carlos@valdivia.cl",
      rolNombre: "Delegado de Cuadrilla",
    },
    latitud: -39.819588,
    longitud: -73.245209,
    tieneCoordenadas: true,
    metadatos: null,
    creadoEn: "2026-11-30T23:00:00.000Z",
    fechaLocal: "30-11-2026",
    horaLocal: "20:00:00",
    fechaHoraChile: "30-11-2026 20:00:00",
    zonaHoraria: "America/Santiago",
  };
}

class ClienteSocketPrueba {
  private ws: WebSocket;
  private ackCounter = 1;
  private ackResolvers = new Map<number, (payload: unknown) => void>();
  private eventListeners = new Map<string, Array<(payload: unknown) => void>>();

  private constructor(ws: WebSocket) {
    this.ws = ws;
  }

  static conectar(port: number, token?: string): Promise<ClienteSocketPrueba> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`);
      const client = new ClienteSocketPrueba(ws);
      let resuelto = false;

      ws.on("message", (raw) => {
        const msg = raw.toString();
        if (msg.startsWith("0")) {
          const authPayload = token ? JSON.stringify({ token }) : "";
          ws.send(`40${authPayload}`);
          return;
        }
        if (msg === "2") {
          ws.send("3");
          return;
        }
        if (msg.startsWith("44")) {
          if (!resuelto) {
            resuelto = true;
            reject(new Error(msg.slice(2)));
          }
          return;
        }
        if (msg.startsWith("40")) {
          if (!resuelto) {
            resuelto = true;
            resolve(client);
          }
          return;
        }
        if (msg.startsWith("43")) {
          const match = /^43(\d+)(.*)$/.exec(msg);
          if (match) {
            const id = Number(match[1]);
            const args = JSON.parse(match[2]) as unknown[];
            const resolver = client.ackResolvers.get(id);
            if (resolver) {
              client.ackResolvers.delete(id);
              resolver(args[0]);
            }
          }
          return;
        }
        if (msg.startsWith("42")) {
          const [event, payload] = JSON.parse(msg.slice(2)) as [string, unknown];
          for (const listener of client.eventListeners.get(event) ?? []) {
            listener(payload);
          }
        }
      });

      ws.on("error", (err) => {
        if (!resuelto) {
          resuelto = true;
          reject(err);
        }
      });
    });
  }

  emitConAck<T>(event: string, payload: unknown): Promise<T> {
    return new Promise((resolve) => {
      const id = this.ackCounter++;
      this.ackResolvers.set(id, (resp) => resolve(resp as T));
      this.ws.send(`42${id}${JSON.stringify([event, payload])}`);
    });
  }

  esperarEvento<T>(event: string): Promise<T> {
    return new Promise((resolve) => {
      const list = this.eventListeners.get(event) ?? [];
      list.push((payload) => resolve(payload as T));
      this.eventListeners.set(event, list);
    });
  }

  cerrar(): Promise<void> {
    return new Promise((resolve) => {
      if (this.ws.readyState === WebSocket.CLOSED) {
        resolve();
        return;
      }
      this.ws.once("close", () => resolve());
      this.ws.close();
    });
  }
}

describe("Socket.io mision:hito_registrado (HU-23)", () => {
  const misionId = "60000000-0000-4000-8000-000000000001";

  beforeEach(() => {
    vi.clearAllMocks();
    setSocketServer(null);
    setRedisPublisherForTesting(null);
  });

  afterEach(() => {
    setSocketServer(null);
    setRedisPublisherForTesting(null);
  });

  it("debe emitir mision:hito_registrado solo a salas de Centro de Mando y mision:{id}, sin broadcast global", () => {
    const emit = vi.fn();
    const to = vi.fn(() => ({ emit }));
    const emitGlobal = vi.fn();
    setSocketServer({ to, emit: emitGlobal } as any);

    const payload = crearPayloadHitoEjemplo(misionId);
    notificarMisionHitoRegistrado(payload);

    expect(to).toHaveBeenCalledTimes(1);
    expect(to).toHaveBeenCalledWith([
      "encargado",
      "sala:encargados",
      "supervisor",
      "administrador",
      `mision:${misionId}`,
    ]);
    expect(emit).toHaveBeenCalledWith("mision:hito_registrado", payload);
    expect(emitGlobal).not.toHaveBeenCalled();
  });

  it("debe publicar en Redis Pub/Sub cuando ioInstance es null y replicar entre instancias", () => {
    const publishMock = vi.fn().mockResolvedValue(1);
    setRedisPublisherForTesting({ publish: publishMock } as unknown as Redis);

    const payload = crearPayloadHitoEjemplo(misionId);
    notificarMisionHitoRegistrado(payload);

    expect(publishMock).toHaveBeenCalledTimes(1);
    const [canal, rawMsg] = publishMock.mock.calls[0];
    expect(canal).toBe(REDIS_SOCKET_CHANNEL);
    const msg = JSON.parse(rawMsg);
    expect(msg.event).toBe("mision:hito_registrado");
    expect(msg.originInstanceId).toBe(SOCKET_INSTANCE_ID);
    expect(msg.room).toEqual([
      "encargado",
      "sala:encargados",
      "supervisor",
      "administrador",
      `mision:${misionId}`,
    ]);

    // Replicación en otra instancia
    const emitMock = vi.fn();
    const toMock = vi.fn().mockReturnValue({ emit: emitMock });
    const mockIo = { to: toMock } as unknown as TypedSocketIOServer;

    expect(
      procesarMensajeRedisSocket(
        mockIo,
        JSON.stringify({ ...msg, originInstanceId: "otra-instancia" }),
        SOCKET_INSTANCE_ID
      )
    ).toBe(true);
    expect(toMock).toHaveBeenCalledWith(msg.room);
    expect(emitMock).toHaveBeenCalledWith("mision:hito_registrado", payload);
  });

  it("debe proteger la sala mision:{id} con JWT y entregar mision:hito_registrado al cliente autenticado", async () => {
    expect(esSalaRestringida(`mision:${misionId}`)).toBe(true);

    const httpServer: HttpServer = createServer();
    const io: TypedSocketIOServer = new SocketIOServer<
      ClientToServerEvents,
      ServerToClientEvents,
      InterServerEvents,
      SocketData
    >(httpServer, { path: "/socket.io/" });

    registrarMiddlewareAuthSocket(io);
    registrarHandlersBaseYTelemetria(io);
    setSocketServer(io);

    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", () => resolve()));
    const port = (httpServer.address() as AddressInfo).port;

    const { token } = await generarTokenJwt({
      sub: "00000000-0000-4000-8000-000000000003",
      rut: "33333333-3",
      email: "encargado@valdivia.cl",
      rolId: "20000000-0000-4000-8000-000000000003",
      rolCodigo: "ENCARGADO",
      rolNombre: "Encargado",
      cuadranteId: null,
    });

    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(authService, "verificarAlgunPermiso").mockResolvedValue({
      id: "00000000-0000-4000-8000-000000000003",
      nombre: "Encargado",
      rol: "Encargado",
      esAdmin: false,
      permisos: ["misiones:leer", "misiones:asignar"],
    });
    const anonimo = await ClienteSocketPrueba.conectar(port);
    const joinAnon = await anonimo.emitConAck<{ ok: boolean }>("join", `mision:${misionId}`);
    expect(joinAnon.ok).toBe(false);

    const encargado = await ClienteSocketPrueba.conectar(port, token);
    const joinEnc = await encargado.emitConAck<{ ok: boolean }>("join", `mision:${misionId}`);
    expect(joinEnc.ok).toBe(true);

    const promesaEvento = encargado.esperarEvento<MisionHitoRegistradoPayload>(
      "mision:hito_registrado"
    );
    const payload = crearPayloadHitoEjemplo(misionId);
    notificarMisionHitoRegistrado(payload);

    const recibido = await promesaEvento;
    expect(recibido.id).toBe(payload.id);
    expect(recibido.hito).toBe("LLEGADA_TERRENO");
    expect(recibido.tieneCoordenadas).toBe(true);

    await anonimo.cerrar();
    await encargado.cerrar();
    await new Promise<void>((resolve) => io.close(() => resolve()));
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  it("debe rechazar suscripción WebSocket a mision:{id}, encargado y administrador para roles sin permiso misiones:leer (BUG-H23-API-03)", async () => {
    const httpServer: HttpServer = createServer();
    const io: TypedSocketIOServer = new SocketIOServer<
      ClientToServerEvents,
      ServerToClientEvents,
      InterServerEvents,
      SocketData
    >(httpServer, { path: "/socket.io/" });

    registrarMiddlewareAuthSocket(io);
    registrarHandlersBaseYTelemetria(io);
    setSocketServer(io);

    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", () => resolve()));
    const port = (httpServer.address() as AddressInfo).port;

    const { token: tokenCallCenter } = await generarTokenJwt({
      sub: "00000000-0000-4000-8000-000000000002",
      rut: "22222222-2",
      email: "callcenter@valdivia.cl",
      rolId: "20000000-0000-4000-8000-000000000002",
      rolCodigo: "CALL_CENTER",
      rolNombre: "Call Center",
      cuadranteId: null,
    });

    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(authService, "verificarAlgunPermiso").mockImplementation(async (_uid, permisos) => {
      if (
        permisos.includes("incidentes:avisos:leer") ||
        permisos.includes("crear_incidente_manual")
      ) {
        return {
          id: "00000000-0000-4000-8000-000000000002",
          nombre: "Call Center",
          rol: "Call Center",
          esAdmin: false,
          permisos: ["incidentes:avisos:leer", "crear_incidente_manual"],
        };
      }
      throw new ForbiddenError(`No cuenta con los permisos requeridos: ${permisos.join(", ")}`);
    });
    const callCenter = await ClienteSocketPrueba.conectar(port, tokenCallCenter);

    const joinMision = await callCenter.emitConAck<{ ok: boolean; error?: string }>(
      "join",
      `mision:${misionId}`
    );
    expect(joinMision.ok).toBe(false);
    expect(joinMision.error).toContain("misiones:leer");

    const joinEncargado = await callCenter.emitConAck<{ ok: boolean; error?: string }>(
      "join",
      "encargado"
    );
    expect(joinEncargado.ok).toBe(false);

    const joinAdmin = await callCenter.emitConAck<{ ok: boolean; error?: string }>(
      "join",
      "administrador"
    );
    expect(joinAdmin.ok).toBe(false);

    const joinCallCenter = await callCenter.emitConAck<{ ok: boolean }>("join", "call-center");
    expect(joinCallCenter.ok).toBe(true);

    await callCenter.cerrar();
    await new Promise<void>((resolve) => io.close(() => resolve()));
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });
});

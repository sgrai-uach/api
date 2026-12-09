import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { setRedisClientForTesting } from "@/lib/redis";
import * as socketModule from "@/lib/socket";
import * as authService from "@/modules/seguridad/auth.service";
import { ForbiddenError } from "@/modules/seguridad/errors";
import * as telemetriaRepo from "../telemetria.repository";
import {
  limpiarCacheTelemetria,
  obtenerPosicionUnidad,
  guardarPosicionUnidad,
} from "../telemetria-cache.service";
import {
  procesarTelemetriaPosicionService,
  detenerTelemetriaUnidadService,
  procesarDetencionTelemetriaClienteService,
  listarPosicionesActivasService,
  listarPosicionesMapaService,
} from "../telemetria.service";

describe("Telemetria Service — Reglas ICS, Seguridad y RBAC (HU-70)", () => {
  const originalRedisUrl = process.env.REDIS_URL;
  const patrullaId = "f1000000-0000-4000-8000-000000000010";
  const liderId = "d1000000-0000-4000-8000-000000000001";

  beforeEach(async () => {
    delete process.env.REDIS_URL;
    setRedisClientForTesting(null);
    await limpiarCacheTelemetria();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalRedisUrl !== undefined) {
      process.env.REDIS_URL = originalRedisUrl;
    } else {
      delete process.env.REDIS_URL;
    }
  });

  it("debe rechazar telemetría si el socket no está autenticado (BUG-H70-API-01)", async () => {
    const spyEmit = vi.spyOn(socketModule, "notificarTelemetriaPosicion").mockImplementation(() => {});

    const res = await procesarTelemetriaPosicionService(
      {
        unidadId: patrullaId,
        tipoUnidad: "PATRULLA",
        lat: -39.81422,
        lng: -73.24589,
        timestamp: "2026-11-24T15:00:00.000Z",
      },
      {}
    );

    expect(res.ok).toBe(false);
    expect(res.codigo).toBe("NO_AUTENTICADO");
    expect(spyEmit).not.toHaveBeenCalled();
  });

  it("debe rechazar telemetría si el usuario autenticado no pertenece a la unidad (BUG-H70-API-01)", async () => {
    vi.spyOn(telemetriaRepo, "verificarHabilitacionTelemetriaUnidadRepo").mockResolvedValueOnce({
      habilitada: false,
      codigo: "SIN_PERTENENCIA_UNIDAD",
      mensaje: "El usuario autenticado no pertenece a la patrulla verificadora indicada.",
    });
    const spyEmit = vi.spyOn(socketModule, "notificarTelemetriaPosicion").mockImplementation(() => {});

    const res = await procesarTelemetriaPosicionService(
      {
        unidadId: patrullaId,
        tipoUnidad: "PATRULLA",
        lat: -39.81422,
        lng: -73.24589,
        timestamp: "2026-11-24T15:00:00.000Z",
      },
      { usuarioId: "d1000000-0000-4000-8000-000000000099", rolCodigo: "PATRULLA_VERIFICADORA" }
    );

    expect(res.ok).toBe(false);
    expect(res.codigo).toBe("SIN_PERTENENCIA_UNIDAD");
    expect(spyEmit).not.toHaveBeenCalled();
  });

  it("debe rechazar telemetría, purgar Redis y emitir telemetria:inactiva si la unidad volvió a DISPONIBLE (CA-4 / BUG-H70-API-01)", async () => {
    await guardarPosicionUnidad({
      unidadId: patrullaId,
      tipoUnidad: "PATRULLA",
      lat: -39.81422,
      lng: -73.24589,
      timestamp: "2026-11-24T15:00:00.000Z",
    });

    vi.spyOn(telemetriaRepo, "verificarHabilitacionTelemetriaUnidadRepo").mockResolvedValueOnce({
      habilitada: false,
      codigo: "UNIDAD_DISPONIBLE",
      mensaje: "La patrulla verificadora se encuentra en estado DISPONIBLE.",
    });
    const spyInactiva = vi
      .spyOn(socketModule, "notificarTelemetriaInactiva")
      .mockImplementation(() => {});

    const res = await procesarTelemetriaPosicionService(
      {
        unidadId: patrullaId,
        tipoUnidad: "PATRULLA",
        lat: -39.815,
        lng: -73.246,
        timestamp: "2026-11-24T15:01:00.000Z",
      },
      { usuarioId: liderId, rolCodigo: "PATRULLA_VERIFICADORA" }
    );

    expect(res.ok).toBe(false);
    expect(res.codigo).toBe("UNIDAD_DISPONIBLE");
    expect(spyInactiva).toHaveBeenCalledWith(
      expect.objectContaining({
        unidadId: patrullaId,
        tipoUnidad: "PATRULLA",
        motivo: "UNIDAD_DISPONIBLE",
      })
    );
    expect(await obtenerPosicionUnidad("PATRULLA", patrullaId)).toBeNull();
  });

  it("debe persistir y retransmitir telemetría cuando la unidad tiene misión EN_CURSO y usuario autorizado", async () => {
    vi.spyOn(telemetriaRepo, "verificarHabilitacionTelemetriaUnidadRepo").mockResolvedValueOnce({
      habilitada: true,
      misionActivaId: "60000000-0000-4000-8000-000000000001",
      unidadNombre: "Patrulla Rápida Las Ánimas",
    });
    const spyPersistir = vi
      .spyOn(telemetriaRepo, "persistirUltimaPosicionUnidadRepo")
      .mockResolvedValueOnce(undefined);
    const spyEmit = vi.spyOn(socketModule, "notificarTelemetriaPosicion").mockImplementation(() => {});

    const res = await procesarTelemetriaPosicionService(
      {
        unidadId: patrullaId,
        tipoUnidad: "PATRULLA",
        lat: -39.81422,
        lng: -73.24589,
        timestamp: "2026-11-24T15:00:00.000Z",
        rumbo: 145,
        precision: 9.2,
      },
      { usuarioId: liderId, rolCodigo: "PATRULLA_VERIFICADORA" }
    );

    expect(res.ok).toBe(true);
    expect(res.omitidaPorObsoleta).toBe(false);
    expect(spyEmit).toHaveBeenCalledTimes(1);
    expect(spyPersistir).toHaveBeenCalledTimes(1);
    expect(await obtenerPosicionUnidad("PATRULLA", patrullaId)).not.toBeNull();
  });

  it("debe persistir en BD solo una vez dentro de la ventana de 60s y tolerar fallos de PostgreSQL (HU-49)", async () => {
    vi.spyOn(telemetriaRepo, "verificarHabilitacionTelemetriaUnidadRepo").mockResolvedValue({
      habilitada: true,
      misionActivaId: "60000000-0000-4000-8000-000000000001",
      unidadNombre: "Cuadrilla Sur",
    });
    const spyPersistir = vi
      .spyOn(telemetriaRepo, "persistirUltimaPosicionUnidadRepo")
      .mockResolvedValue(undefined);
    const spyEmit = vi.spyOn(socketModule, "notificarTelemetriaPosicion").mockImplementation(() => {});

    const cuadrillaId = "c1000000-0000-4000-8000-000000000010";
    const r1 = await procesarTelemetriaPosicionService(
      {
        unidadId: cuadrillaId,
        tipoUnidad: "CUADRILLA",
        lat: -39.82,
        lng: -73.24,
        timestamp: "2026-11-24T15:00:00.000Z",
      },
      { usuarioId: liderId, rolCodigo: "DELEGADO_CUADRILLA" }
    );
    const r2 = await procesarTelemetriaPosicionService(
      {
        unidadId: cuadrillaId,
        tipoUnidad: "CUADRILLA",
        lat: -39.821,
        lng: -73.241,
        timestamp: "2026-11-24T15:00:10.000Z",
      },
      { usuarioId: liderId, rolCodigo: "DELEGADO_CUADRILLA" }
    );

    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(spyEmit).toHaveBeenCalledTimes(2);
    expect(spyPersistir).toHaveBeenCalledTimes(1);

    // Tolerar fallo de BD sin interrumpir la retransmisión WebSocket
    await limpiarCacheTelemetria();
    spyPersistir.mockRejectedValueOnce(new Error("PostgreSQL connection refused"));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const r3 = await procesarTelemetriaPosicionService(
      {
        unidadId: cuadrillaId,
        tipoUnidad: "CUADRILLA",
        lat: -39.822,
        lng: -73.242,
        timestamp: "2026-11-24T15:02:00.000Z",
      },
      { usuarioId: liderId, rolCodigo: "DELEGADO_CUADRILLA" }
    );

    expect(r3.ok).toBe(true);
    expect(spyEmit).toHaveBeenCalledTimes(3);
    expect(warnSpy).toHaveBeenCalled();
  });

  it("debe permitir detención explícita de telemetría (telemetria:detener) al integrante autorizado", async () => {
    await guardarPosicionUnidad({
      unidadId: patrullaId,
      tipoUnidad: "PATRULLA",
      lat: -39.81422,
      lng: -73.24589,
      timestamp: "2026-11-24T15:00:00.000Z",
    });

    vi.spyOn(telemetriaRepo, "verificarPertenenciaUnidadRepo").mockResolvedValueOnce({
      autorizada: true,
      unidadNombre: "Patrulla Rápida Las Ánimas",
    });
    const spyInactiva = vi
      .spyOn(socketModule, "notificarTelemetriaInactiva")
      .mockImplementation(() => {});

    const res = await procesarDetencionTelemetriaClienteService(
      { unidadId: patrullaId, tipoUnidad: "PATRULLA", motivo: "MISION_COMPLETADA" },
      { usuarioId: liderId }
    );

    expect(res.ok).toBe(true);
    expect(spyInactiva).toHaveBeenCalledTimes(1);
    expect(await obtenerPosicionUnidad("PATRULLA", patrullaId)).toBeNull();
  });

  it("debe exigir permiso RBAC 'geolocalizacion:mapa:leer' o 'misiones:leer' en listarPosicionesActivasService", async () => {
    vi.spyOn(authService, "verificarAlgunPermiso").mockRejectedValueOnce(
      new ForbiddenError("No cuenta con ninguno de los permisos requeridos")
    );

    await expect(
      listarPosicionesActivasService("00000000-0000-4000-8000-000000000002")
    ).rejects.toThrow(ForbiddenError);
  });

  it("debe fusionar telemetría activa en Redis (senalActiva: true) con última posición persistida en BD (senalActiva: false) cuando incluirUltimaPersistida=true (HU-49)", async () => {
    const patrullaLiveId = "f1000000-0000-4000-8000-000000000001";
    const cuadrillaPersistidaId = "c1000000-0000-4000-8000-000000000001";
    const cuadrillaSinCoordsId = "c1000000-0000-4000-8000-000000000002";

    await guardarPosicionUnidad({
      unidadId: patrullaLiveId,
      tipoUnidad: "PATRULLA",
      lat: -39.865,
      lng: -73.398,
      timestamp: "2026-12-01T15:00:00.000Z",
    });

    vi.spyOn(authService, "verificarAlgunPermiso").mockResolvedValueOnce({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
      permisos: ["geolocalizacion:mapa:leer"],
    });

    vi.spyOn(telemetriaRepo, "listarUnidadesEnTerrenoMapaRepo").mockResolvedValueOnce([
      {
        unidad_id: patrullaLiveId,
        tipo_unidad: "PATRULLA",
        codigo: "PV-COSTA-01",
        nombre: "Patrulla Costa 1",
        estado: "EN_VERIFICACION",
        latitud: "-39.860",
        longitud: "-73.390",
        ultima_actualizacion_ubicacion: new Date("2026-12-01T14:55:00.000Z"),
        actualizado_en: new Date("2026-12-01T14:55:00.000Z"),
        delegacion_id: "30000000-0000-4000-8000-000000000003",
        delegacion_codigo: "DEL_COSTA",
        delegacion_nombre: "Delegación Municipal Costa",
        mision_id: "70000000-0000-4000-8000-000000000001",
        mision_codigo: "MIS-2026-0001",
        mision_tipo: "VERIFICACION",
        mision_estado: "EN_CURSO",
      },
      {
        unidad_id: cuadrillaPersistidaId,
        tipo_unidad: "CUADRILLA",
        codigo: null,
        nombre: "Cuadrilla Aguas Lluvias Alfa",
        estado: "EN_MISION",
        latitud: "-39.825",
        longitud: "-73.238",
        ultima_actualizacion_ubicacion: new Date("2026-12-01T14:40:00.000Z"),
        actualizado_en: new Date("2026-12-01T14:40:00.000Z"),
        delegacion_id: "30000000-0000-4000-8000-000000000002",
        delegacion_codigo: "DEL_SUR",
        delegacion_nombre: "Delegación Municipal Sur",
        mision_id: "70000000-0000-4000-8000-000000000002",
        mision_codigo: "MIS-2026-0002",
        mision_tipo: "ATENCION_CUADRILLA",
        mision_estado: "EN_CURSO",
      },
      {
        unidad_id: cuadrillaSinCoordsId,
        tipo_unidad: "CUADRILLA",
        codigo: null,
        nombre: "Cuadrilla Sin Señal",
        estado: "EN_MISION",
        latitud: null,
        longitud: null,
        ultima_actualizacion_ubicacion: null,
        actualizado_en: new Date("2026-12-01T14:45:00.000Z"),
        delegacion_id: null,
        delegacion_codigo: null,
        delegacion_nombre: null,
        mision_id: null,
        mision_codigo: null,
        mision_tipo: null,
        mision_estado: null,
      },
    ]);

    const res = await listarPosicionesActivasService(
      "00000000-0000-4000-8000-000000000010",
      { incluirUltimaPersistida: true }
    );

    expect(res).toHaveLength(2);
    expect(res[0]).toMatchObject({
      unidadId: patrullaLiveId,
      lat: -39.865,
      lng: -73.398,
      senalActiva: true,
      codigo: "PV-COSTA-01",
      estado: "EN_VERIFICACION",
    });
    expect(res[1]).toMatchObject({
      unidadId: cuadrillaPersistidaId,
      lat: -39.825,
      lng: -73.238,
      senalActiva: false,
      estado: "EN_MISION",
    });

    // BUG-H49-API-02: ignorar coordenadas vacías/no numéricas y filtrar delegacionId en vivo
    vi.spyOn(authService, "verificarAlgunPermiso").mockResolvedValueOnce({
      id: "00000000-0000-4000-8000-000000000010",
      nombre: "Supervisor",
      rol: "Supervisor Estratégico",
      permisos: ["geolocalizacion:mapa:leer"],
    });
    vi.spyOn(telemetriaRepo, "listarUnidadesEnTerrenoMapaRepo").mockResolvedValueOnce([
      {
        unidad_id: cuadrillaSinCoordsId,
        tipo_unidad: "CUADRILLA",
        codigo: null,
        nombre: "Cuadrilla Coordenada Corrupta",
        estado: "EN_MISION",
        latitud: "",
        longitud: "-73.238",
        ultima_actualizacion_ubicacion: null,
        actualizado_en: new Date("2026-12-01T14:45:00.000Z"),
        delegacion_id: null,
        delegacion_codigo: null,
        delegacion_nombre: null,
        mision_id: null,
        mision_codigo: null,
        mision_tipo: null,
        mision_estado: null,
      },
    ]);
    const resCorrupta = await listarPosicionesMapaService(
      "00000000-0000-4000-8000-000000000010",
      { incluirUltimaPersistida: true }
    );
    expect(resCorrupta.data).toHaveLength(0);
    expect(resCorrupta.meta.total).toBe(0);
  });

  it("detenerTelemetriaUnidadService no debe emitir telemetria:inactiva si la unidad no tenía posición activa", async () => {
    const spyInactiva = vi
      .spyOn(socketModule, "notificarTelemetriaInactiva")
      .mockImplementation(() => {});

    const res = await detenerTelemetriaUnidadService("PATRULLA", patrullaId, "UNIDAD_DISPONIBLE");
    expect(res.eliminada).toBe(false);
    expect(spyInactiva).not.toHaveBeenCalled();
  });
});


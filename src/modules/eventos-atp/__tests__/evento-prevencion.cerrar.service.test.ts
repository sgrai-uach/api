import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  CerrarEventoPrevencionInputSchema,
  type CerrarEventoPrevencionResponseData,
} from "../evento-prevencion.schema";
import {
  calcularRestitucionPrevencion,
  cerrarEventoPrevencionService,
  EventoPrevencionNoCerrableError,
  NotFoundError,
} from "../evento-prevencion.service";
import * as repo from "../evento-prevencion.repository";
import * as recuperacionRepo from "../recuperacion.repository";
import * as misionRepo from "@/modules/misiones/mision.repository";
import { ConsumoInvalidoError } from "../recuperacion.service";
import { db } from "@/lib/db";
import * as socketModule from "@/lib/socket";
import { detenerTelemetriaUnidadService } from "@/modules/geolocalizacion/telemetria.service";

vi.mock("@/modules/geolocalizacion/telemetria.service", () => ({
  detenerTelemetriaUnidadService: vi.fn().mockResolvedValue({ eliminada: false }),
}));

describe("Módulo Eventos ATP - Cierre de Evento de Prevención (H78)", () => {
  const eventoId = "80000000-0000-4000-8000-000000000001";
  const usuarioId = "00000000-0000-4000-8000-000000000003";
  const recursoGranel = "00000000-0000-4000-8000-000000000001";
  const recursoIndividual = "00000000-0000-4000-8000-000000000009";
  const misionId = "60000000-0000-4000-8000-000000000001";
  const patrullaId = "50000000-0000-4000-8000-000000000001";
  const cuadrillaId = "70000000-0000-4000-8000-000000000001";
  const liderId = "00000000-0000-4000-8000-000000000010";
  const puntoCriticoId = "40000000-0000-4000-8000-000000000001";

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("1. Validación de Esquemas Zod", () => {
    it("debe aceptar un resumen válido con consumos opcionales", () => {
      const res = CerrarEventoPrevencionInputSchema.safeParse({
        resumenCierre: "Se completó la limpieza de sumideros en el sector.",
        consumos: [{ recursoId: recursoGranel, cantidadConsumida: 7 }],
      });
      expect(res.success).toBe(true);
    });

    it("debe aceptar omitir consumos (default [])", () => {
      const res = CerrarEventoPrevencionInputSchema.safeParse({
        resumenCierre: "Mitigación concluida sin consumos declarados.",
      });
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.consumos).toEqual([]);
      }
    });

    it("debe rechazar resumenCierre menor a 10 caracteres", () => {
      const res = CerrarEventoPrevencionInputSchema.safeParse({
        resumenCierre: "Listo",
      });
      expect(res.success).toBe(false);
    });

    it("debe normalizar recursoId en mayúsculas a minúsculas en consumos", () => {
      const res = CerrarEventoPrevencionInputSchema.safeParse({
        resumenCierre: "Mitigación concluida con UUID en mayúsculas.",
        consumos: [{ recursoId: `  ${recursoGranel.toUpperCase()}  `, cantidadConsumida: 2 }],
      });
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.consumos[0]?.recursoId).toBe(recursoGranel);
      }
    });

    it("debe rechazar recursoId duplicado en consumos", () => {
      const res = CerrarEventoPrevencionInputSchema.safeParse({
        resumenCierre: "Mitigación concluida con detalle duplicado.",
        consumos: [
          { recursoId: recursoGranel, cantidadConsumida: 2 },
          { recursoId: recursoGranel, cantidadConsumida: 3 },
        ],
      });
      expect(res.success).toBe(false);
    });
  });

  describe("2. Cálculo puro de restitución (calcularRestitucionPrevencion)", () => {
    const asignacionesBase = [
      {
        id: "fila-1",
        recursoId: recursoGranel,
        nombre: "Sacos de Arena",
        esIndividual: false,
        cantidadAsignada: 10,
      },
      {
        id: "fila-2",
        recursoId: "00000000-0000-4000-8000-000000000002",
        nombre: "Kits de limpieza",
        esIndividual: false,
        cantidadAsignada: 5,
      },
    ];

    it("debe calcular remanente parcial, total y nulo correctamente", () => {
      const resultado = calcularRestitucionPrevencion(asignacionesBase, [
        { recursoId: recursoGranel, cantidadConsumida: 6 },
        { recursoId: "00000000-0000-4000-8000-000000000002", cantidadConsumida: 0 },
      ]);

      expect(resultado).toHaveLength(2);
      expect(resultado[0]).toMatchObject({
        recursoId: recursoGranel,
        cantidadAsignada: 10,
        cantidadConsumida: 6,
        remanente: 4,
      });
      expect(resultado[1]).toMatchObject({
        cantidadAsignada: 5,
        cantidadConsumida: 0,
        remanente: 5,
      });
    });

    it("debe asumir consumido completo (remanente 0) cuando un recurso a granel se omite", () => {
      const resultado = calcularRestitucionPrevencion(asignacionesBase, [
        { recursoId: recursoGranel, cantidadConsumida: 3 },
      ]);

      expect(resultado[0].remanente).toBe(7);
      expect(resultado[1].cantidadConsumida).toBe(5);
      expect(resultado[1].remanente).toBe(0);
    });

    it("debe restituir íntegro un activo individual (camioneta/herramienta) aunque se omita", () => {
      const resultado = calcularRestitucionPrevencion(
        [
          {
            id: "fila-ind",
            recursoId: recursoIndividual,
            nombre: "Camioneta Municipal",
            esIndividual: true,
            cantidadAsignada: 1,
          },
        ],
        []
      );

      expect(resultado[0]).toMatchObject({
        cantidadAsignada: 1,
        cantidadConsumida: 0,
        remanente: 1,
      });
    });

    it("debe rechazar consumo mayor a 0 en un activo individual", () => {
      expect(() =>
        calcularRestitucionPrevencion(
          [
            {
              id: "fila-ind",
              recursoId: recursoIndividual,
              nombre: "Camioneta Municipal",
              esIndividual: true,
              cantidadAsignada: 1,
            },
          ],
          [{ recursoId: recursoIndividual, cantidadConsumida: 1 }]
        )
      ).toThrow(ConsumoInvalidoError);
    });

    it("debe rechazar consumo superior a la cantidad asignada", () => {
      expect(() =>
        calcularRestitucionPrevencion(asignacionesBase, [
          { recursoId: recursoGranel, cantidadConsumida: 11 },
        ])
      ).toThrow(ConsumoInvalidoError);
    });

    it("debe rechazar un recurso que no pertenece al evento", () => {
      expect(() =>
        calcularRestitucionPrevencion(asignacionesBase, [
          { recursoId: recursoIndividual, cantidadConsumida: 0 },
        ])
      ).toThrow(ConsumoInvalidoError);
    });

    it("debe agrupar múltiples filas de un mismo recurso y distribuir consumo/devolución", () => {
      const filasDuplicadas = [
        { id: "f1", recursoId: recursoGranel, nombre: "Sacos", esIndividual: false, cantidadAsignada: 6 },
        { id: "f2", recursoId: recursoGranel, nombre: "Sacos", esIndividual: false, cantidadAsignada: 4 },
      ];

      const resultado = calcularRestitucionPrevencion(filasDuplicadas, [
        { recursoId: recursoGranel, cantidadConsumida: 7 },
      ]);

      expect(resultado).toHaveLength(1);
      expect(resultado[0].cantidadAsignada).toBe(10);
      expect(resultado[0].cantidadConsumida).toBe(7);
      expect(resultado[0].remanente).toBe(3);
      expect(resultado[0].filas).toEqual([
        { id: "f1", cantidadAsignada: 6, cantidadConsumida: 6, cantidadDevuelta: 0 },
        { id: "f2", cantidadAsignada: 4, cantidadConsumida: 1, cantidadDevuelta: 3 },
      ]);
    });
  });

  describe("3. Orquestación transaccional (cerrarEventoPrevencionService)", () => {
    const fakeTrx = {} as repo.Trx;

    function mockTransaccionExitosa() {
      vi.spyOn(db, "transaction").mockReturnValue({
        execute: async (cb: (trx: repo.Trx) => Promise<unknown>) => cb(fakeTrx),
      } as never);
    }

    const eventoEnEjecucion = {
      id: eventoId,
      codigo: "PREV-2026-0001",
      nombre: "Limpieza de sumideros en Angachilla",
      descripcion: "Despeje preventivo de rejillas",
      prioridad: "ALTA" as const,
      estado: "EN_EJECUCION",
      sector: "Angachilla",
      direccion_texto: "Pasaje Los Robles s/n",
      punto_critico_id: puntoCriticoId,
      delegacion_id: "30000000-0000-4000-8000-000000000001",
      latitud: -39.8456,
      longitud: -73.2389,
      ubicacion: null,
      evento_atp_id: null,
      activo: true,
      eliminado_en: null,
      eliminado_por_id: null,
      creado_por_id: usuarioId,
      actualizado_por_id: null,
      cerrado_por_id: null,
      observaciones_cierre: null,
      fecha_estimada_fin: null,
      fecha_cierre: null,
      es_compromiso_cogrid: false,
      estado_compromiso_cogrid: null,
      observacion_cogrid: null,
      creado_en: new Date("2026-11-18T10:00:00Z"),
      actualizado_en: new Date("2026-11-18T10:00:00Z"),
    };

    const misionBase = {
      id: misionId,
      codigo: "MIS-2026-0100",
      titulo: "Despacho preventivo: Limpieza de sumideros",
      estado: "EN_CURSO",
      tipo_mision: "PREVENCION",
      patrulla_id: patrullaId,
      cuadrilla_id: cuadrillaId,
      fecha_inicio: new Date("2026-11-18T10:05:00Z"),
    };

    it("debe lanzar NotFoundError si el evento no existe", async () => {
      mockTransaccionExitosa();
      vi.spyOn(repo, "buscarEventoPrevencionParaCierre").mockResolvedValueOnce(undefined);

      await expect(
        cerrarEventoPrevencionService(
          eventoId,
          { resumenCierre: "Mitigación finalizada en terreno.", consumos: [] },
          usuarioId
        )
      ).rejects.toThrow(NotFoundError);
    });

    it.each(["PLANIFICADA", "COMPLETADA", "CANCELADA"] as const)(
      "debe lanzar EventoPrevencionNoCerrableError si el estado es %s",
      async (estadoInvalido) => {
        mockTransaccionExitosa();
        vi.spyOn(repo, "buscarEventoPrevencionParaCierre").mockResolvedValueOnce({
          ...eventoEnEjecucion,
          estado: estadoInvalido,
        });

        await expect(
          cerrarEventoPrevencionService(
            eventoId,
            { resumenCierre: "Mitigación finalizada en terreno.", consumos: [] },
            usuarioId
          )
        ).rejects.toThrow(EventoPrevencionNoCerrableError);
      }
    );

    it("debe lanzar EventoPrevencionNoCerrableError si el evento está desactivado", async () => {
      mockTransaccionExitosa();
      vi.spyOn(repo, "buscarEventoPrevencionParaCierre").mockResolvedValueOnce({
        ...eventoEnEjecucion,
        activo: false,
      });

      await expect(
        cerrarEventoPrevencionService(
          eventoId,
          { resumenCierre: "Mitigación finalizada en terreno.", consumos: [] },
          usuarioId
        )
      ).rejects.toThrow(EventoPrevencionNoCerrableError);
    });

    it("debe restituir recursos, cerrar misión, liberar patrulla y cuadrilla, y emitir sockets post-commit", async () => {
      mockTransaccionExitosa();
      vi.spyOn(repo, "buscarEventoPrevencionParaCierre").mockResolvedValueOnce(eventoEnEjecucion);
      vi.spyOn(repo, "listarAsignacionesPendientesDevolucionPrevencion").mockResolvedValueOnce([
        {
          id: "fila-granel",
          recursoId: recursoGranel,
          misionId,
          cantidadAsignada: 10,
          nombre: "Sacos de Arena",
          esIndividual: false,
        },
        {
          id: "fila-ind",
          recursoId: recursoIndividual,
          misionId,
          cantidadAsignada: 1,
          nombre: "Camioneta Municipal",
          esIndividual: true,
        },
      ]);
      vi.spyOn(repo, "obtenerRecursosParaBloqueo").mockResolvedValueOnce([]);

      const spyLiberarGranel = vi
        .spyOn(repo, "liberarReservaGranelPrevencion")
        .mockResolvedValueOnce({
          id: recursoGranel,
          nombre: "Sacos de Arena",
          es_individual: false,
          estado: "DISPONIBLE",
          cantidad_inventario: 43,
          cantidad_en_uso: 0,
          cantidad_minima: 5,
        } as never);
      const spyLiberarIndividual = vi
        .spyOn(repo, "liberarRecursoIndividualPrevencion")
        .mockResolvedValueOnce({
          id: recursoIndividual,
          nombre: "Camioneta Municipal",
          es_individual: true,
          estado: "DISPONIBLE",
          cantidad_inventario: 1,
          cantidad_en_uso: 0,
          cantidad_minima: 0,
        } as never);
      const spyMarcarDevolucion = vi
        .spyOn(repo, "marcarDevolucionAsignacionPrevencion")
        .mockResolvedValue();

      vi.spyOn(repo, "listarMisionesParaCierrePorEventoPrevencionId").mockResolvedValue([
        misionBase as never,
      ]);
      const spyCompletarMision = vi
        .spyOn(repo, "completarMisionPrevencion")
        .mockResolvedValueOnce({
          ...misionBase,
          estado: "COMPLETADA",
          fecha_cierre: new Date(),
        } as never);
      vi.spyOn(repo, "registrarHitoCierrePrevencion").mockResolvedValueOnce({
        id: "hito-1",
        hito: "MITIGACION_CONCLUIDA",
        descripcion: "Mitigación concluida por Encargado: Se completó la limpieza.",
        registrado_por_id: usuarioId,
        creado_en: new Date(),
      } as never);

      vi.spyOn(recuperacionRepo, "contarOtrasMisionesActivasPatrulla").mockResolvedValueOnce(0);
      vi.spyOn(repo, "buscarPatrullaParaBloqueo").mockResolvedValue({
        id: patrullaId,
        nombre: "Patrulla Alfa",
        estado: "EN_PREVENCION",
        delegacion_id: null,
        usuario_lider_id: liderId,
      });
      const spyPatrullaEstado = vi.spyOn(repo, "actualizarEstadoPatrulla").mockResolvedValue({
        id: patrullaId,
        nombre: "Patrulla Alfa",
        estado: "DISPONIBLE",
        delegacion_id: null,
        usuario_lider_id: liderId,
      });
      vi.spyOn(repo, "listarIntegrantesPatrullaIds").mockResolvedValueOnce([]);
      vi.spyOn(recuperacionRepo, "contarOtrasAsignacionesActivasUsuario").mockResolvedValueOnce(0);
      const spyLiderEstado = vi
        .spyOn(repo, "actualizarEstadoPersonalLider")
        .mockResolvedValue();

      vi.spyOn(repo, "buscarCuadrillaParaBloqueo").mockResolvedValueOnce({
        id: cuadrillaId,
        nombre: "Cuadrilla Mitigación Sur",
        estado: "EN_MISION",
        activo: true,
        eliminado_en: null,
        delegacion_id: null,
        usuario_delegado_id: liderId,
      });
      vi.spyOn(repo, "contarOtrasMisionesActivasCuadrilla").mockResolvedValueOnce(0);
      const spyCuadrillaEstado = vi
        .spyOn(repo, "actualizarEstadoCuadrillaDisponible")
        .mockResolvedValueOnce({
          id: cuadrillaId,
          nombre: "Cuadrilla Mitigación Sur",
          estado: "DISPONIBLE",
          delegacion_id: null,
        });
      const spyLiberarDotacion = vi
        .spyOn(misionRepo, "liberarDotacionCuadrillaDeMision")
        .mockResolvedValue();

      vi.spyOn(repo, "cerrarEventoPrevencion").mockResolvedValueOnce({
        ...eventoEnEjecucion,
        estado: "COMPLETADA",
        observaciones_cierre: "Se completó la limpieza de sumideros y el dragado del canal.",
        fecha_cierre: new Date(),
        cerrado_por_id: usuarioId,
      } as never);
      vi.spyOn(repo, "buscarDelegacionPorId").mockResolvedValueOnce({
        id: "30000000-0000-4000-8000-000000000001",
        codigo: "DEL-SUR",
        nombre: "Delegación Sur",
      } as never);
      vi.spyOn(repo, "buscarPuntoCriticoPorId").mockResolvedValueOnce({
        id: puntoCriticoId,
        codigo: "PC-ANG-01",
        nombre: "Colector Angachilla",
        descripcion: "Zona baja propensa a anegamiento",
        tipo_riesgo: "Inundación",
        prioridad: "ALTA",
        activo: true,
        latitud: -39.8456,
        longitud: -73.2389,
        delegacion_id: "30000000-0000-4000-8000-000000000002",
      } as never);
      const spyMisionActiva = vi
        .spyOn(repo, "obtenerMisionYPatrullaDeEventoPrevencion")
        .mockResolvedValueOnce(undefined);
      vi.spyOn(
        repo,
        "obtenerMisionYPatrullaDeEventoPrevencionParaCierre"
      ).mockResolvedValueOnce({
        m_id: misionId,
        m_codigo: "MIS-2026-0100",
        m_titulo: "Despacho preventivo: Limpieza de sumideros",
        m_estado: "COMPLETADA",
        m_tipo_mision: "PREVENCION",
        pv_id: patrullaId,
        pv_nombre: "Patrulla Alfa",
        pv_estado: "DISPONIBLE",
      } as never);
      vi.spyOn(repo, "listarRecursosAsignadosPrevencion").mockResolvedValueOnce([
        { recursoId: recursoGranel, nombre: "Sacos de Arena", cantidadAsignada: 10 },
        { recursoId: recursoIndividual, nombre: "Camioneta Municipal", cantidadAsignada: 1 },
      ] as never);

      const spySocketPrevencion = vi
        .spyOn(socketModule, "emitirEventoPrevencionActualizado")
        .mockImplementation(() => {});
      const spySocketRecurso = vi
        .spyOn(socketModule, "emitirRecursoActualizado")
        .mockImplementation(() => {});
      const spySocketPatrulla = vi
        .spyOn(socketModule, "notificarPatrullaActualizada")
        .mockImplementation(() => {});
      const spySocketMision = vi
        .spyOn(socketModule, "notificarMisionActualizada")
        .mockImplementation(() => {});
      const spySocketCuadrilla = vi
        .spyOn(socketModule, "emitirCuadrillaActualizada")
        .mockImplementation(() => {});
      const spySocketPuntoCritico = vi
        .spyOn(socketModule, "emitirPuntoCriticoActualizado")
        .mockImplementation(() => {});

      const res: CerrarEventoPrevencionResponseData = await cerrarEventoPrevencionService(
        eventoId,
        {
          resumenCierre: "Se completó la limpieza de sumideros y el dragado del canal.",
          consumos: [{ recursoId: recursoGranel, cantidadConsumida: 7 }],
        },
        usuarioId
      );

      expect(res.evento.estado).toBe("COMPLETADA");
      expect(res.evento.observacionesCierre).toBe(
        "Se completó la limpieza de sumideros y el dragado del canal."
      );
      expect(res.evento.cerradoPorId).toBe(usuarioId);
      expect(res.evento.fechaCierre).not.toBeNull();
      expect(spyMisionActiva).not.toHaveBeenCalled();
      expect(res.evento.mision).toMatchObject({
        id: misionId,
        codigo: "MIS-2026-0100",
        estado: "COMPLETADA",
        tipoMision: "PREVENCION",
      });
      expect(res.evento.patrulla).toMatchObject({
        id: patrullaId,
        nombre: "Patrulla Alfa",
        estado: "DISPONIBLE",
      });

      // Restitución: granel descuenta solo lo consumido; individual se restituye íntegro
      expect(spyLiberarGranel).toHaveBeenCalledWith(fakeTrx, recursoGranel, 10, 7);
      expect(spyLiberarIndividual).toHaveBeenCalledWith(fakeTrx, recursoIndividual, 1);
      expect(spyMarcarDevolucion).toHaveBeenCalledTimes(2);
      expect(res.recursosRestituidos[0]).toMatchObject({
        recursoId: recursoGranel,
        cantidadAsignada: 10,
        cantidadConsumida: 7,
        cantidadDevuelta: 3,
        cantidadInventario: 43,
        estadoRecurso: "DISPONIBLE",
      });
      expect(res.recursosRestituidos[1]).toMatchObject({
        recursoId: recursoIndividual,
        esIndividual: true,
        cantidadAsignada: 1,
        cantidadConsumida: 0,
        cantidadDevuelta: 1,
      });

      // Misión y unidades
      expect(spyCompletarMision).toHaveBeenCalledTimes(1);
      expect(spyPatrullaEstado).toHaveBeenCalledWith(fakeTrx, patrullaId, "DISPONIBLE", null);
      expect(spyLiderEstado).toHaveBeenCalledWith(fakeTrx, liderId, "disponible");
      expect(spyCuadrillaEstado).toHaveBeenCalledWith(fakeTrx, cuadrillaId, usuarioId);
      expect(spyLiberarDotacion).toHaveBeenCalledWith(fakeTrx, cuadrillaId, liderId);
      expect(res.patrullaLiberada).toEqual({
        id: patrullaId,
        nombre: "Patrulla Alfa",
        estado: "DISPONIBLE",
      });
      expect(res.patrullasLiberadas).toEqual([
        { id: patrullaId, nombre: "Patrulla Alfa", estado: "DISPONIBLE" },
      ]);
      expect(res.cuadrillasLiberadas).toEqual([
        { id: cuadrillaId, nombre: "Cuadrilla Mitigación Sur", estado: "DISPONIBLE" },
      ]);

      // Sockets post-commit
      expect(spySocketPrevencion).toHaveBeenCalledWith(
        expect.objectContaining({
          id: eventoId,
          estado: "COMPLETADA",
          accion: "CERRADA",
          mision: expect.objectContaining({ id: misionId, estado: "COMPLETADA" }),
          patrulla: expect.objectContaining({ id: patrullaId, estado: "DISPONIBLE" }),
        })
      );
      expect(spySocketRecurso).toHaveBeenCalledTimes(2);
      expect(spySocketRecurso).toHaveBeenCalledWith(
        expect.objectContaining({
          id: recursoGranel,
          recursoId: recursoGranel,
          esIndividual: false,
          cantidadInventario: 43,
          cantidadEnUso: 0,
          cantidadDisponible: 43,
          cantidadMinima: 5,
          actualizadoEn: expect.any(String),
        })
      );
      const payloadRecurso = spySocketRecurso.mock.calls[0]?.[0] as Record<string, unknown>;
      expect(payloadRecurso).not.toHaveProperty("es_individual");
      expect(payloadRecurso).not.toHaveProperty("cantidad_en_uso");
      expect(spySocketPatrulla).toHaveBeenCalledWith(
        expect.objectContaining({ patrullaId, estado: "DISPONIBLE", misionActivaId: null })
      );
      expect(spySocketMision).toHaveBeenCalledWith(
        expect.objectContaining({ misionId, estado: "COMPLETADA" })
      );
      expect(spySocketCuadrilla).toHaveBeenCalledWith(
        expect.objectContaining({ id: cuadrillaId, estado: "DISPONIBLE" })
      );
      expect(spySocketPuntoCritico).toHaveBeenCalledWith(
        expect.objectContaining({
          id: puntoCriticoId,
          eventoPrevencionId: eventoId,
          estadoEvento: "COMPLETADA",
          accion: "EVENTO_PREVENCION_CERRADO",
          tipoRiesgo: "Inundación",
          prioridad: "ALTA",
          activo: true,
          latitud: -39.8456,
          longitud: -73.2389,
          delegacionId: "30000000-0000-4000-8000-000000000002",
        })
      );
      expect(detenerTelemetriaUnidadService).toHaveBeenCalledWith(
        "PATRULLA",
        patrullaId,
        "UNIDAD_DISPONIBLE"
      );
      expect(detenerTelemetriaUnidadService).toHaveBeenCalledWith(
        "CUADRILLA",
        cuadrillaId,
        "UNIDAD_DISPONIBLE"
      );
    });

    it("no debe liberar patrulla ni cuadrilla si mantienen otra misión activa", async () => {
      mockTransaccionExitosa();
      vi.spyOn(repo, "buscarEventoPrevencionParaCierre").mockResolvedValueOnce(eventoEnEjecucion);
      vi.spyOn(repo, "listarAsignacionesPendientesDevolucionPrevencion").mockResolvedValueOnce([]);
      vi.spyOn(repo, "obtenerRecursosParaBloqueo").mockResolvedValueOnce([]);
      vi.spyOn(repo, "listarMisionesParaCierrePorEventoPrevencionId").mockResolvedValue([
        misionBase as never,
      ]);
      vi.spyOn(repo, "completarMisionPrevencion").mockResolvedValueOnce({
        ...misionBase,
        estado: "COMPLETADA",
        fecha_cierre: new Date(),
      } as never);
      vi.spyOn(repo, "registrarHitoCierrePrevencion").mockResolvedValueOnce({
        id: "hito-1",
        hito: "MITIGACION_CONCLUIDA",
        descripcion: "Mitigación concluida.",
      } as never);
      vi.spyOn(recuperacionRepo, "contarOtrasMisionesActivasPatrulla").mockResolvedValueOnce(1);
      const spyPatrullaEstado = vi
        .spyOn(repo, "actualizarEstadoPatrulla")
        .mockResolvedValue(undefined);
      vi.spyOn(repo, "buscarCuadrillaParaBloqueo").mockResolvedValueOnce({
        id: cuadrillaId,
        nombre: "Cuadrilla Mitigación Sur",
        estado: "EN_MISION",
        activo: true,
        eliminado_en: null,
        delegacion_id: null,
        usuario_delegado_id: null,
      });
      vi.spyOn(repo, "contarOtrasMisionesActivasCuadrilla").mockResolvedValueOnce(1);
      const spyCuadrillaEstado = vi
        .spyOn(repo, "actualizarEstadoCuadrillaDisponible")
        .mockResolvedValue(undefined);
      vi.spyOn(repo, "cerrarEventoPrevencion").mockResolvedValueOnce({
        ...eventoEnEjecucion,
        estado: "COMPLETADA",
        observaciones_cierre: "Cierre.",
        fecha_cierre: new Date(),
        cerrado_por_id: usuarioId,
      } as never);
      vi.spyOn(repo, "buscarDelegacionPorId").mockResolvedValueOnce(undefined);
      vi.spyOn(repo, "buscarPuntoCriticoPorId").mockResolvedValueOnce(undefined);
      vi.spyOn(
        repo,
        "obtenerMisionYPatrullaDeEventoPrevencionParaCierre"
      ).mockResolvedValueOnce(undefined);
      vi.spyOn(repo, "listarRecursosAsignadosPrevencion").mockResolvedValueOnce([]);

      const spySocketPuntoCritico = vi
        .spyOn(socketModule, "emitirPuntoCriticoActualizado")
        .mockImplementation(() => {});
      vi.spyOn(socketModule, "emitirEventoPrevencionActualizado").mockImplementation(() => {});
      vi.spyOn(socketModule, "notificarPatrullaActualizada").mockImplementation(() => {});
      vi.spyOn(socketModule, "notificarMisionActualizada").mockImplementation(() => {});
      vi.spyOn(socketModule, "emitirCuadrillaActualizada").mockImplementation(() => {});

      const res = await cerrarEventoPrevencionService(
        eventoId,
        { resumenCierre: "Mitigación finalizada en terreno.", consumos: [] },
        usuarioId
      );

      expect(spyPatrullaEstado).not.toHaveBeenCalled();
      expect(spyCuadrillaEstado).not.toHaveBeenCalled();
      expect(res.patrullaLiberada).toBeNull();
      expect(res.cuadrillasLiberadas).toEqual([]);
      // Sin punto crítico asociado no se emite punto_critico:actualizado
      expect(spySocketPuntoCritico).not.toHaveBeenCalled();
    });

    it("no debe emitir sockets si la transacción falla", async () => {
      mockTransaccionExitosa();
      vi.spyOn(repo, "buscarEventoPrevencionParaCierre").mockResolvedValueOnce(eventoEnEjecucion);
      vi.spyOn(repo, "listarAsignacionesPendientesDevolucionPrevencion").mockResolvedValueOnce([]);
      vi.spyOn(repo, "obtenerRecursosParaBloqueo").mockResolvedValueOnce([]);
      vi.spyOn(repo, "listarMisionesParaCierrePorEventoPrevencionId").mockResolvedValueOnce([]);
      vi.spyOn(repo, "cerrarEventoPrevencion").mockRejectedValueOnce(
        new Error("Fallo DB simulado")
      );

      const spySocketPrevencion = vi
        .spyOn(socketModule, "emitirEventoPrevencionActualizado")
        .mockImplementation(() => {});

      await expect(
        cerrarEventoPrevencionService(
          eventoId,
          { resumenCierre: "Mitigación finalizada en terreno.", consumos: [] },
          usuarioId
        )
      ).rejects.toThrow("Fallo DB simulado");

      expect(spySocketPrevencion).not.toHaveBeenCalled();
    });
  });
});

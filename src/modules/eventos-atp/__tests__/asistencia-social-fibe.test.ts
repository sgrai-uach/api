import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  DetallesEvaluacionSocialSchema,
  RegistrarFichaFibeInputSchema,
} from "../asistencia-social.schema";

const mockVerificarPermiso = vi.fn();
const mockRegistrarFichaFibeRepo = vi.fn();
const mockEmitirAsistenciaSocialActualizada = vi.fn();

vi.mock("@/modules/seguridad/auth.service", () => ({
  verificarPermiso: (...args: unknown[]) => mockVerificarPermiso(...args),
}));

vi.mock("../asistencia-social.repository", () => ({
  generarSiguienteCodigoAsistenciaSocial: vi.fn(),
  insertarEventoAsistenciaSocial: vi.fn(),
  listarEventosAsistenciaSocialPaginados: vi.fn(),
  contarEventosAsistenciaSocial: vi.fn(),
  asignarAsistenteSocialEventoRepo: vi.fn(),
  derivarIncidenteAAsistenciaSocialRepo: vi.fn(),
  registrarFichaFibeRepo: (...args: unknown[]) => mockRegistrarFichaFibeRepo(...args),
  AsistenteSocialRepoError: class extends Error {
    constructor(public motivo: string, message: string) {
      super(message);
    }
  },
}));

vi.mock("@/lib/socket", () => ({
  emitirAsistenciaSocialCreada: vi.fn(),
  emitirAsistenciaSocialActualizada: (...args: unknown[]) =>
    mockEmitirAsistenciaSocialActualizada(...args),
  notificarIncidenteActualizado: vi.fn(),
}));

vi.mock("@/../scripts/seed/core", () => ({
  HASH_VALDIVIA_2026: "",
  db: {},
  sql: vi.fn(),
  resolverCuadrante: vi.fn(),
  resolverFuenteIncidente: vi.fn(),
  resolverRol: vi.fn(),
  resolverTipoIncidente: vi.fn(),
  resolverUsuario: vi.fn(),
  upsertUsuarioSeed: vi.fn(),
}));

import { DETALLES_EVALUACION_SEED_H46 } from "@/../scripts/seed/h46";
import {
  DatosFichaFibeInconsistentesError,
  parsearDetallesEvaluacionFila,
  registrarFichaFibeService,
  EventoAsistenciaSocialNotFoundError,
  EstadoEventoAsistenciaSocialInvalidoError,
  FolioFibeDuplicadoError,
} from "../asistencia-social.service";
import { ForbiddenError } from "@/modules/seguridad/auth.errors";
import { PERMISO_GESTIONAR_FIBE } from "@/modules/seguridad/permisos.constants";

const EVENTO_ID = "70000000-0000-4000-8000-000000000001";
const USUARIO_ID = "00000000-0000-4000-8000-000000000019";

function crearFilaEventoMock(overrides: Record<string, unknown> = {}) {
  return {
    id: EVENTO_ID,
    codigo: "AS-2026-0001",
    descripcion: "Familia damnificada por anegamiento.",
    tipo_afectacion: "VIVIENDA_ANEGADA",
    personas_afectadas: 4,
    familias_afectadas: 1,
    direccion_texto: "Calle Los Alerces 1420",
    latitud: -39.8234,
    longitud: -73.2189,
    prioridad: "ALTA",
    estado: "EN_EVALUACION_FIBE",
    contacto_nombre: "María González",
    contacto_telefono: "+56912345678",
    contacto_rut: "12.345.678-9",
    cuadrante_id: "30000000-0000-4000-8000-000000000001",
    cuadrante_nombre: "Cuadrante Costa",
    incidente_id: null,
    incidente_codigo: null,
    asistente_social_id: USUARIO_ID,
    asistente_social_nombre: "Claudia Rojas",
    detalles_evaluacion: null,
    folio_fibe: "FIBE-2026-0001",
    nivel_dano_vivienda: "MODERADO",
    observaciones_fibe: "Requiere apoyo de enseres",
    fibe_registrada_en: new Date("2026-11-24T15:00:00.000Z"),
    fibe_registrada_por_id: USUARIO_ID,
    creado_por_id: "00000000-0000-4000-8000-000000000003",
    creado_por_nombre: "Encargado",
    creado_en: new Date("2026-11-24T12:00:00.000Z"),
    actualizado_en: new Date("2026-11-24T15:00:00.000Z"),
    ...overrides,
  };
}

describe("HU-71 - Registro de Ficha FIBE (Schema y Servicio)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("RegistrarFichaFibeInputSchema", () => {
    it("valida correctamente un payload completo con niveles oficiales FIBE y normaliza folioFibe", () => {
      for (const nivel of [
        "LEVE",
        "MODERADO",
        "MAYOR_NO_HABITABLE",
        "DESTRUCCION_TOTAL",
      ] as const) {
        const parsed = RegistrarFichaFibeInputSchema.parse({
          folioFibe: " fibe-2026-0042 ",
          personasAfectadas: 5,
          nivelDanoVivienda: nivel,
          observacionesSociales: "Familia con adulto mayor.",
        });

        expect(parsed).toEqual({
          folioFibe: "FIBE-2026-0042",
          personasAfectadas: 5,
          nivelDanoVivienda: nivel,
          observacionesSociales: "Familia con adulto mayor.",
        });
      }
    });

    it("permite omitir personasAfectadas, nivelDanoVivienda y observacionesSociales para reutilizar valores del evento", () => {
      const parsed = RegistrarFichaFibeInputSchema.parse({
        folioFibe: "ABC123",
      });

      expect(parsed.folioFibe).toBe("ABC123");
      expect(parsed.personasAfectadas).toBeUndefined();
      expect(parsed.nivelDanoVivienda).toBeUndefined();
    });

    it("rechaza folioFibe vacío, solo guiones ('---') o con caracteres no alfanuméricos", () => {
      expect(() =>
        RegistrarFichaFibeInputSchema.parse({ folioFibe: "   " })
      ).toThrow();
      expect(() =>
        RegistrarFichaFibeInputSchema.parse({ folioFibe: "---" })
      ).toThrow();
      expect(() =>
        RegistrarFichaFibeInputSchema.parse({ folioFibe: "FIBE 2026!" })
      ).toThrow();
    });

    it("rechaza nivelDanoVivienda fuera del catálogo FIBE y valores inválidos en personasAfectadas", () => {
      expect(() =>
        RegistrarFichaFibeInputSchema.parse({
          folioFibe: "FIBE-1",
          nivelDanoVivienda: "INEXISTENTE",
        })
      ).toThrow();

      for (const invalido of [0, -1, 5001, 99999999999, "", null, true]) {
        expect(() =>
          RegistrarFichaFibeInputSchema.parse({
            folioFibe: "FIBE-1",
            personasAfectadas: invalido,
          })
        ).toThrow();
      }
    });
  });

  describe("registrarFichaFibeService", () => {
    it("exige permiso asistencia_social:fibe:gestionar", async () => {
      mockVerificarPermiso.mockRejectedValueOnce(
        new ForbiddenError("Acceso denegado")
      );

      await expect(
        registrarFichaFibeService(
          EVENTO_ID,
          { folioFibe: "FIBE-2026-0001" },
          USUARIO_ID
        )
      ).rejects.toThrow(ForbiddenError);

      expect(mockVerificarPermiso).toHaveBeenCalledWith(
        USUARIO_ID,
        PERMISO_GESTIONAR_FIBE
      );
      expect(mockRegistrarFichaFibeRepo).not.toHaveBeenCalled();
    });

    it("lanza FolioFibeDuplicadoError cuando el folio ya existe en otro expediente", async () => {
      mockVerificarPermiso.mockResolvedValueOnce({ id: USUARIO_ID });
      mockRegistrarFichaFibeRepo.mockResolvedValueOnce({
        ok: false,
        motivo: "FOLIO_DUPLICADO",
        detalle: "El folio FIBE FIBE-2026-0001 ya existe.",
      });

      await expect(
        registrarFichaFibeService(
          EVENTO_ID,
          { folioFibe: "FIBE-2026-0001" },
          USUARIO_ID
        )
      ).rejects.toThrow(FolioFibeDuplicadoError);
    });

    it("lanza EstadoEventoAsistenciaSocialInvalidoError cuando el evento está en estado PENDIENTE o FINALIZADO", async () => {
      mockVerificarPermiso.mockResolvedValueOnce({ id: USUARIO_ID });
      mockRegistrarFichaFibeRepo.mockResolvedValueOnce({
        ok: false,
        motivo: "ESTADO_INVALIDO",
        detalle: "Estado inválido",
      });

      await expect(
        registrarFichaFibeService(
          EVENTO_ID,
          { folioFibe: "FIBE-2026-0001" },
          USUARIO_ID
        )
      ).rejects.toThrow(EstadoEventoAsistenciaSocialInvalidoError);
    });

    it("lanza EventoAsistenciaSocialNotFoundError cuando el evento no existe", async () => {
      mockVerificarPermiso.mockResolvedValueOnce({ id: USUARIO_ID });
      mockRegistrarFichaFibeRepo.mockResolvedValueOnce({
        ok: false,
        motivo: "EVENTO_NO_ENCONTRADO",
        detalle: "No existe",
      });

      await expect(
        registrarFichaFibeService(
          EVENTO_ID,
          { folioFibe: "FIBE-2026-0001" },
          USUARIO_ID
        )
      ).rejects.toThrow(EventoAsistenciaSocialNotFoundError);
    });

    it("lanza ForbiddenError cuando el caso está asignado a otro asistente social", async () => {
      mockVerificarPermiso.mockResolvedValueOnce({
        id: USUARIO_ID,
        rol: "Asistente Social",
        esAdmin: false,
      });
      mockRegistrarFichaFibeRepo.mockResolvedValueOnce({
        ok: false,
        motivo: "NO_ASIGNADO_AL_USUARIO",
        detalle:
          "No está autorizado para registrar la Ficha FIBE de un caso asignado a otro profesional.",
      });

      await expect(
        registrarFichaFibeService(
          EVENTO_ID,
          { folioFibe: "FIBE-2026-0001" },
          USUARIO_ID
        )
      ).rejects.toThrow(ForbiddenError);

      expect(mockRegistrarFichaFibeRepo).toHaveBeenCalledWith(
        expect.objectContaining({ esAdmin: false })
      );
    });

    it("permite bypass de pertenencia cuando el usuario es Administrador", async () => {
      mockVerificarPermiso.mockResolvedValueOnce({
        id: USUARIO_ID,
        rol: "Administrador",
        esAdmin: true,
        permisos: ["terreno:unidades:supervisar"],
      });
      mockRegistrarFichaFibeRepo.mockResolvedValueOnce({
        ok: true,
        evento: crearFilaEventoMock({ nivel_dano_vivienda: "DESTRUCCION_TOTAL" }),
      });

      const res = await registrarFichaFibeService(
        EVENTO_ID,
        { folioFibe: "FIBE-2026-0001", nivelDanoVivienda: "DESTRUCCION_TOTAL" },
        USUARIO_ID
      );

      expect(mockRegistrarFichaFibeRepo).toHaveBeenCalledWith(
        expect.objectContaining({ esAdmin: true })
      );
      expect(res.nivelDanoVivienda).toBe("DESTRUCCION_TOTAL");
    });

    it("persiste la Ficha FIBE, tolera fallo de Socket.io y emite asistencia_social:actualizada", async () => {
      mockVerificarPermiso.mockResolvedValueOnce({ id: USUARIO_ID, esAdmin: false });
      mockRegistrarFichaFibeRepo.mockResolvedValueOnce({
        ok: true,
        evento: crearFilaEventoMock(),
      });
      mockEmitirAsistenciaSocialActualizada.mockImplementationOnce(() => {
        throw new Error("Redis caído");
      });

      const res = await registrarFichaFibeService(
        EVENTO_ID,
        {
          folioFibe: "fibe-2026-0001",
          personasAfectadas: 4,
          nivelDanoVivienda: "MODERADO",
          observacionesSociales: "Requiere apoyo de enseres",
        },
        USUARIO_ID
      );

      expect(res.estado).toBe("EN_EVALUACION_FIBE");
      expect(res.folioFibe).toBe("FIBE-2026-0001");
      expect(res.nivelDanoVivienda).toBe("MODERADO");
      expect(res.observacionesFibe).toBe("Requiere apoyo de enseres");
      expect(mockEmitirAsistenciaSocialActualizada).toHaveBeenCalledWith(res);
    });

    it("rechaza edades vacías, nulas o booleanas en RegistrarFichaFibeInputSchema (BUG-H46-API-07)", () => {
      const res = RegistrarFichaFibeInputSchema.safeParse({
        folioFibe: "FIBE-2026-0099",
        integrantes: [
          { sexo: "H", edad: "" },
          { sexo: "M", edad: null },
          { sexo: "H", edad: false },
        ],
      });
      expect(res.success).toBe(false);
    });

    it("soporta familias[] multifamiliares y lanza DatosFichaFibeInconsistentesError ante desajuste (BUG-H46-API-09)", async () => {
      const validacion = RegistrarFichaFibeInputSchema.safeParse({
        folioFibe: "FIBE-2026-0100",
        personasAfectadas: 3,
        familias: [
          { id: "fam-1", integrantes: [{ sexo: "H", edad: 35 }, { sexo: "M", edad: 33 }] },
          { id: "fam-2", integrantes: [{ sexo: "H", edad: 10 }] },
        ],
      });
      expect(validacion.success).toBe(true);

      const desajuste = RegistrarFichaFibeInputSchema.safeParse({
        folioFibe: "FIBE-2026-0101",
        personasAfectadas: 2,
        familias: [
          { id: "fam-1", integrantes: [{ sexo: "H", edad: 35 }, { sexo: "M", edad: 33 }] },
          { id: "fam-2", integrantes: [{ sexo: "H", edad: 10 }] },
        ],
      });
      expect(desajuste.success).toBe(false);

      mockVerificarPermiso.mockResolvedValueOnce({ id: USUARIO_ID, esAdmin: false });
      mockRegistrarFichaFibeRepo.mockResolvedValueOnce({
        ok: false,
        motivo: "DATOS_INCONSISTENTES",
        detalle: "La cantidad de personas afectadas no coincide con el total de familias.",
      });

      await expect(
        registrarFichaFibeService(
          EVENTO_ID,
          {
            folioFibe: "FIBE-2026-0100",
            familias: [{ id: "fam-1", integrantes: [{ sexo: "H", edad: 35 }] }],
          },
          USUARIO_ID
        )
      ).rejects.toThrow(DatosFichaFibeInconsistentesError);

      const detallesValido = DetallesEvaluacionSocialSchema.safeParse({
        familias: [
          {
            referencia: "Hogar 1",
            nucleoFamiliarTotal: 1,
            nivelCompromisoVivienda: "MODERADO",
            integrantes: [{ sexo: "H", edad: 38 }],
          },
        ],
        nivelCompromisoVivienda: "MODERADO",
      });
      expect(detallesValido.success).toBe(true);
    });

    it("valida los 7 fixtures de DETALLES_EVALUACION_SEED_H46 contra DetallesEvaluacionSocialSchema y parsearDetallesEvaluacionFila (BUG-H46-API-09)", () => {
      const claves = ["as1", "as2", "as3", "as4", "as5", "rt1", "rt4"] as const;

      for (const clave of claves) {
        const fixture = DETALLES_EVALUACION_SEED_H46[clave];
        const parsedSchema = DetallesEvaluacionSocialSchema.safeParse(fixture);
        expect(parsedSchema.success, `Fixture ${clave} debe cumplir DetallesEvaluacionSocialSchema`).toBe(
          true
        );

        const parsedFila = parsearDetallesEvaluacionFila(
          fixture as unknown as Record<string, unknown>
        );
        expect(parsedFila, `parsearDetallesEvaluacionFila(${clave}) no debe retornar null`).not.toBeNull();
        expect(parsedFila?.familias?.length).toBe(fixture.familias.length);

        for (const fam of parsedFila?.familias ?? []) {
          expect(fam.nucleoFamiliarTotal).toBeGreaterThanOrEqual(1);
          if (fam.integrantes && fam.integrantes.length > 0) {
            expect(fam.nucleoFamiliarTotal).toBe(fam.integrantes.length);
          }
        }
      }
    });

    it("hidrata defensivamente en parsearDetallesEvaluacionFila familias legadas con integrantes[] sin nucleoFamiliarTotal (BUG-H46-API-09)", () => {
      const jsonLegado = {
        familias: [
          {
            referencia: "Hogar Legado",
            nivelCompromisoVivienda: "MODERADO",
            integrantes: [
              { sexo: "H", edad: 70, clasificacionSenapred: "DAMNIFICADAS" },
              { sexo: "M", edad: 67, clasificacionSenapred: "DAMNIFICADAS" },
              { sexo: "M", edad: 12, clasificacionSenapred: "DAMNIFICADAS" },
            ],
          },
        ],
        nivelCompromisoVivienda: "MODERADO",
      };

      const resultado = parsearDetallesEvaluacionFila(jsonLegado);
      expect(resultado).not.toBeNull();
      expect(resultado?.familias).toHaveLength(1);
      expect(resultado?.familias?.[0]).toMatchObject({
        referencia: "Hogar Legado",
        nucleoFamiliarTotal: 3,
        cantidadNinos: 1,
        cantidadAdultosMayores: 2,
      });
    });

    it("acepta folio oficial con puntos (01.05.000001) y nivel NO_AFECTADA en RegistrarFichaFibeInputSchema", () => {
      const parsed = RegistrarFichaFibeInputSchema.parse({
        folioFibe: "01.05.000001",
        nivelDanoVivienda: "NO_AFECTADA",
      });
      expect(parsed.folioFibe).toBe("01.05.000001");
      expect(parsed.nivelDanoVivienda).toBe("NO_AFECTADA");
    });
  });
});

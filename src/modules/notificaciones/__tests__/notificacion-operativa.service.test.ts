import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { CrearNotificacionUsuarioSchema } from "../notificacion-operativa.schema";
import { crearNotificacionUsuarioService } from "../notificacion-operativa.service";
import * as repo from "../notificacion-operativa.repository";
import * as socketLib from "@/lib/socket";
import * as authGuard from "@/modules/seguridad/auth.guard";
import { POST } from "@/app/api/notificaciones/route";

vi.mock("@/lib/socket", () => ({
  emitirNotificacionOperativa: vi.fn(),
}));

vi.mock("@/modules/seguridad/auth.guard", () => ({
  extraerUsuarioId: vi.fn(),
}));

describe("notificacion-operativa (Centro de Notificaciones Unificado)", () => {
  const usuarioId = "11111111-1111-4111-8111-111111111111";

  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  describe("CrearNotificacionUsuarioSchema", () => {
    it("acepta payload válido y aplica valores por defecto", () => {
      const parsed = CrearNotificacionUsuarioSchema.safeParse({
        severidad: "success",
        titulo: "Operación exitosa",
        mensaje: "El recurso fue actualizado.",
        entidadTipo: "incidente",
        entidadId: "22222222-2222-4222-8222-222222222222",
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.severidad).toBe("success");
        expect(parsed.data.metadatos).toEqual({});
      }
    });

    it("rechaza título vacío, mensaje > 2000 chars, entidadId no UUID y metadatos > 8KB", () => {
      expect(
        CrearNotificacionUsuarioSchema.safeParse({
          severidad: "info",
          titulo: "   ",
          mensaje: "Válido",
        }).success
      ).toBe(false);

      expect(
        CrearNotificacionUsuarioSchema.safeParse({
          severidad: "info",
          titulo: "Título",
          mensaje: "x".repeat(2001),
        }).success
      ).toBe(false);

      expect(
        CrearNotificacionUsuarioSchema.safeParse({
          severidad: "info",
          titulo: "Título",
          mensaje: "Mensaje",
          entidadId: "no-es-uuid",
        }).success
      ).toBe(false);

      expect(
        CrearNotificacionUsuarioSchema.safeParse({
          severidad: "info",
          titulo: "Título",
          mensaje: "Mensaje",
          metadatos: { relleno: "a".repeat(9000) },
        }).success
      ).toBe(false);
    });
  });

  describe("crearNotificacionUsuarioService", () => {
    it("normaliza tipo/metadatos y emite por Socket.IO cuando es nueva", async () => {
      const notifMock = {
        id: "33333333-3333-4333-8333-333333333333",
        usuarioDestinoId: usuarioId,
        cuadranteId: null,
        tipo: "TOAST_WARNING",
        titulo: "Atención",
        mensaje: "Stock bajo el mínimo.",
        entidadTipo: null,
        entidadId: null,
        metadatos: { origen: "TOAST_WEB", severidad: "warning" },
        leida: false,
        leidaEn: null,
        creadoEn: "2026-12-31T15:00:00.000Z",
      };

      const repoSpy = vi
        .spyOn(repo, "crearNotificacionUsuarioRepo")
        .mockResolvedValue({ notificacion: notifMock, duplicada: false });
      const socketSpy = vi.spyOn(socketLib, "emitirNotificacionOperativa");

      const res = await crearNotificacionUsuarioService(usuarioId, {
        severidad: "warning",
        titulo: "Atención",
        mensaje: "Stock bajo el mínimo.",
        dedupKey: "stock-1",
        metadatos: { codeBadge: "REC-01" },
      });

      expect(repoSpy).toHaveBeenCalledWith(
        usuarioId,
        expect.objectContaining({
          tipo: "TOAST_WARNING",
          titulo: "Atención",
          mensaje: "Stock bajo el mínimo.",
          dedupKey: "stock-1",
          metadatos: expect.objectContaining({
            origen: "TOAST_WEB",
            severidad: "warning",
            dedupKey: "stock-1",
            codeBadge: "REC-01",
          }),
        })
      );
      expect(socketSpy).toHaveBeenCalledWith(usuarioId, notifMock);
      expect(res).toEqual({ data: notifMock, duplicada: false });
    });

    it("no re-emite por Socket.IO cuando la notificación fue deduplicada", async () => {
      const notifMock = {
        id: "44444444-4444-4444-8444-444444444444",
        usuarioDestinoId: usuarioId,
        cuadranteId: null,
        tipo: "TOAST_INFO",
        titulo: "Info",
        mensaje: "Repetida",
        entidadTipo: null,
        entidadId: null,
        metadatos: { origen: "TOAST_WEB", severidad: "info" },
        leida: false,
        leidaEn: null,
        creadoEn: "2026-12-31T15:00:00.000Z",
      };

      vi.spyOn(repo, "crearNotificacionUsuarioRepo").mockResolvedValue({
        notificacion: notifMock,
        duplicada: true,
      });
      const socketSpy = vi.spyOn(socketLib, "emitirNotificacionOperativa");

      const res = await crearNotificacionUsuarioService(usuarioId, {
        severidad: "info",
        titulo: "Info",
        mensaje: "Repetida",
        metadatos: {},
      });

      expect(socketSpy).not.toHaveBeenCalled();
      expect(res.duplicada).toBe(true);
    });
  });

  describe("POST /api/notificaciones", () => {
    it("retorna 401 si no hay sesión autenticada", async () => {
      vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValue(null);
      const req = new NextRequest("http://localhost:4001/api/notificaciones", {
        method: "POST",
        body: JSON.stringify({ severidad: "info", titulo: "T", mensaje: "M" }),
      });

      const res = await POST(req);
      expect(res.status).toBe(401);
    });

    it("retorna 400 si el payload es inválido", async () => {
      vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValue(usuarioId);
      const req = new NextRequest("http://localhost:4001/api/notificaciones", {
        method: "POST",
        body: JSON.stringify({ severidad: "info", titulo: "", mensaje: "" }),
      });

      const res = await POST(req);
      expect(res.status).toBe(400);
    });

    it("ignora usuarioDestinoId del body, usa usuario del JWT y retorna 201 o 200", async () => {
      vi.spyOn(authGuard, "extraerUsuarioId").mockResolvedValue(usuarioId);
      const notifMock = {
        id: "55555555-5555-4555-8555-555555555555",
        usuarioDestinoId: usuarioId,
        cuadranteId: null,
        tipo: "TOAST_SUCCESS",
        titulo: "Guardado",
        mensaje: "Cambios guardados.",
        entidadTipo: null,
        entidadId: null,
        metadatos: { origen: "TOAST_WEB", severidad: "success" },
        leida: false,
        leidaEn: null,
        creadoEn: "2026-12-31T15:00:00.000Z",
      };

      const repoSpy = vi
        .spyOn(repo, "crearNotificacionUsuarioRepo")
        .mockResolvedValueOnce({ notificacion: notifMock, duplicada: false })
        .mockResolvedValueOnce({ notificacion: notifMock, duplicada: true });

      const req1 = new NextRequest("http://localhost:4001/api/notificaciones", {
        method: "POST",
        body: JSON.stringify({
          usuarioDestinoId: "99999999-9999-4999-8999-999999999999",
          severidad: "success",
          titulo: "Guardado",
          mensaje: "Cambios guardados.",
        }),
      });
      const res1 = await POST(req1);
      expect(res1.status).toBe(201);
      expect(repoSpy).toHaveBeenNthCalledWith(
        1,
        usuarioId,
        expect.objectContaining({ titulo: "Guardado" })
      );

      const req2 = new NextRequest("http://localhost:4001/api/notificaciones", {
        method: "POST",
        body: JSON.stringify({
          severidad: "success",
          titulo: "Guardado",
          mensaje: "Cambios guardados.",
        }),
      });
      const res2 = await POST(req2);
      expect(res2.status).toBe(200);
    });
  });
});

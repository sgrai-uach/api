import { describe, it, expect } from "vitest";
import {
  ActualizarEventoAtpInputSchema,
  CrearEventoAtpInputSchema,
  ListarEventosAtpQuerySchema,
  NivelAlertaEventoAtpSchema,
  TipoAmenazaEventoAtpSchema,
} from "../evento-atp.schema";

const inputValido = {
  nombre: "Sistema Frontal Mayo 2026",
  descripcion:
    "Sistema frontal con precipitaciones intensas y vientos moderados a fuertes durante 48 horas.",
  tipoAmenaza: "METEOROLOGICA" as const,
  nivelAlerta: "AMARILLA" as const,
  fechaInicio: "2026-05-01T10:00",
  fechaTermino: "2026-05-03T18:00",
  delegacionIds: ["30000000-0000-4000-8000-000000000001"],
};

describe("Evento ATP - Esquema Zod (H61)", () => {
  it("debe aceptar un evento válido y aplicar delegaciones vacías por defecto", () => {
    const resultado = CrearEventoAtpInputSchema.safeParse(inputValido);

    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.nombre).toBe(inputValido.nombre);
      expect(resultado.data.delegacionIds).toHaveLength(1);
    }
  });

  it("debe aceptar alcance comunal cuando no se envían delegaciones", () => {
    const sinDelegaciones = { ...inputValido, delegacionIds: undefined };
    const resultado = CrearEventoAtpInputSchema.safeParse(sinDelegaciones);

    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.delegacionIds).toEqual([]);
    }
  });

  it("debe rechazar nombre vacío o demasiado corto", () => {
    const resultado = CrearEventoAtpInputSchema.safeParse({
      ...inputValido,
      nombre: "AB",
    });

    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues[0].path).toContain("nombre");
    }
  });

  it("debe rechazar un tipo de amenaza no homologado", () => {
    const resultado = CrearEventoAtpInputSchema.safeParse({
      ...inputValido,
      tipoAmenaza: "VOLCANICA",
    });

    expect(resultado.success).toBe(false);
    expect(TipoAmenazaEventoAtpSchema.safeParse("VOLCANICA").success).toBe(
      false
    );
  });

  it("debe rechazar un nivel de alerta no oficial", () => {
    const resultado = CrearEventoAtpInputSchema.safeParse({
      ...inputValido,
      nivelAlerta: "NARANJA",
    });

    expect(resultado.success).toBe(false);
    expect(NivelAlertaEventoAtpSchema.safeParse("NARANJA").success).toBe(false);
  });

  it("debe rechazar fecha_termino anterior a fecha_inicio", () => {
    const resultado = CrearEventoAtpInputSchema.safeParse({
      ...inputValido,
      fechaInicio: "2026-05-03T18:00",
      fechaTermino: "2026-05-01T10:00",
    });

    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      const issue = resultado.error.issues.find((i) =>
        i.path.includes("fechaTermino")
      );
      expect(issue?.message).toContain("mayor o igual");
    }
  });

  it("debe aceptar fecha_termino igual a fecha_inicio", () => {
    const resultado = CrearEventoAtpInputSchema.safeParse({
      ...inputValido,
      fechaInicio: "2026-05-01T10:00",
      fechaTermino: "2026-05-01T10:00",
    });

    expect(resultado.success).toBe(true);
  });

  it("debe rechazar delegaciones duplicadas", () => {
    const delegacionId = "30000000-0000-4000-8000-000000000001";
    const resultado = CrearEventoAtpInputSchema.safeParse({
      ...inputValido,
      delegacionIds: [delegacionId, delegacionId],
    });

    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(
        resultado.error.issues.some((i) => i.path.includes("delegacionIds"))
      ).toBe(true);
    }
  });

  it("debe rechazar un código manual con caracteres no permitidos", () => {
    const resultado = CrearEventoAtpInputSchema.safeParse({
      ...inputValido,
      codigo: "ATP 2026/0001",
    });

    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues[0].path).toContain("codigo");
    }
  });

  it("debe tratar el código vacío, en blanco o nulo como código omitido", () => {
    for (const codigo of ["", "   ", null]) {
      const resultado = CrearEventoAtpInputSchema.safeParse({
        ...inputValido,
        codigo,
      });

      expect(resultado.success).toBe(true);
      if (resultado.success) {
        expect(resultado.data.codigo).toBeUndefined();
      }
    }
  });

  it("debe rechazar textos arbitrarios como fecha y hora", () => {
    for (const fecha of ["abc 1", "2026", "1", "2026-05-01"]) {
      const resultado = CrearEventoAtpInputSchema.safeParse({
        ...inputValido,
        fechaInicio: fecha,
        fechaTermino: "2026-05-03T18:00",
      });

      expect(resultado.success).toBe(false);
      if (!resultado.success) {
        expect(
          resultado.error.issues.some((issue) =>
            issue.path.includes("fechaInicio")
          )
        ).toBe(true);
      }
    }
  });

  it("debe rechazar fechas calendario inexistentes sin rollover silencioso", () => {
    for (const fecha of [
      "2026-02-30T10:00",
      "2026-13-01T10:00",
      "2026-05-32T10:00",
      "2026-05-01T25:00",
      "2026-05-01T10:60",
      "2028-02-29T10:00",
    ]) {
      const resultado = CrearEventoAtpInputSchema.safeParse({
        ...inputValido,
        fechaInicio: fecha,
        fechaTermino: "2026-05-03T18:00",
      });

      expect(resultado.success).toBe(false);
    }
  });

  it("debe aceptar fechas ISO-8601 con segundos, milisegundos y zona horaria", () => {
    for (const fecha of [
      "2026-05-01T10:00",
      "2026-05-01T10:00:30",
      "2026-05-01T10:00:30.123Z",
      "2026-05-01T10:00:30+00:00",
      "2026-05-01T10:00-04:00",
    ]) {
      const resultado = CrearEventoAtpInputSchema.safeParse({
        ...inputValido,
        fechaInicio: fecha,
        fechaTermino: "2026-05-03T18:00",
      });

      expect(resultado.success).toBe(true);
    }
  });
});

describe("Evento ATP - Filtros de listado (H62)", () => {
  it("acepta estado TODOS, amenaza y rango de vigencia", () => {
    const resultado = ListarEventosAtpQuerySchema.safeParse({
      page: "1",
      limit: "20",
      estado: "TODOS",
      tipoAmenaza: "METEOROLOGICA",
      fechaDesde: "2026-05-01",
      fechaHasta: "2026-05-31",
      busqueda: "frontal",
    });

    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.estado).toBe("TODOS");
      expect(resultado.data.tipoAmenaza).toBe("METEOROLOGICA");
      expect(resultado.data.page).toBe(1);
      expect(resultado.data.limit).toBe(20);
    }
  });

  it("rechaza un rango de fechas invertido", () => {
    const resultado = ListarEventosAtpQuerySchema.safeParse({
      fechaDesde: "2026-06-01",
      fechaHasta: "2026-05-01",
    });

    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues.some((issue) =>
        issue.path.includes("fechaDesde")
      )).toBe(true);
    }
  });

  it("rechaza textos arbitrarios, fechas incompletas y calendarios inexistentes", () => {
    for (const fecha of [
      "no-es-fecha",
      "abc 1",
      "2026",
      "2026-05-01 10:00",
      "2026-02-30",
      "2026-13-01",
    ]) {
      const resultado = ListarEventosAtpQuerySchema.safeParse({
        fechaDesde: fecha,
      });

      expect(resultado.success).toBe(false);
    }
  });

  it("acepta un rango válido dentro del mismo día", () => {
    const resultado = ListarEventosAtpQuerySchema.safeParse({
      fechaDesde: "2026-05-01T12:00:00Z",
      fechaHasta: "2026-05-01",
    });

    expect(resultado.success).toBe(true);
  });

  it("normaliza fechas vacías a undefined", () => {
    const resultado = ListarEventosAtpQuerySchema.safeParse({
      fechaDesde: "",
      fechaHasta: "   ",
    });

    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.fechaDesde).toBeUndefined();
      expect(resultado.data.fechaHasta).toBeUndefined();
    }
  });

  it("trata estado, tipoAmenaza y delegacionId vacíos como filtros omitidos", () => {
    const resultado = ListarEventosAtpQuerySchema.safeParse({
      estado: "",
      tipoAmenaza: "   ",
      delegacionId: "",
    });

    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.estado).toBeUndefined();
      expect(resultado.data.tipoAmenaza).toBeUndefined();
      expect(resultado.data.delegacionId).toBeUndefined();
    }
  });
});

describe("Evento ATP - Esquema de edición Zod (H64)", () => {
  it("acepta una actualización parcial de datos", () => {
    const resultado = ActualizarEventoAtpInputSchema.safeParse({
      nombre: "Sistema Frontal Actualizado",
      nivelAlerta: "ROJA",
    });

    expect(resultado.success).toBe(true);
  });

  it("rechaza un cuerpo vacío", () => {
    const resultado = ActualizarEventoAtpInputSchema.safeParse({});
    expect(resultado.success).toBe(false);
  });

  it("rechaza el código como campo no editable", () => {
    const resultado = ActualizarEventoAtpInputSchema.safeParse({
      codigo: "ATP-2026-9999",
      nombre: "Intento de cambio de código",
    });

    expect(resultado.success).toBe(false);
  });

  it("exige fecha real de término al finalizar", () => {
    const resultado = ActualizarEventoAtpInputSchema.safeParse({
      estado: "FINALIZADO",
    });

    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues.some((issue) => issue.path.includes("fechaTermino"))).toBe(
        true
      );
    }
  });

  it("acepta el cierre con fecha real igual o posterior al inicio", () => {
    const resultado = ActualizarEventoAtpInputSchema.safeParse({
      fechaInicio: "2026-05-01T10:00",
      fechaTermino: "2026-05-01T10:00",
      estado: "FINALIZADO",
    });

    expect(resultado.success).toBe(true);
  });

  it("rechaza término anterior al inicio cuando ambas fechas vienen en el payload", () => {
    const resultado = ActualizarEventoAtpInputSchema.safeParse({
      fechaInicio: "2026-05-03T10:00",
      fechaTermino: "2026-05-01T10:00",
    });

    expect(resultado.success).toBe(false);
  });

  it("rechaza delegaciones duplicadas", () => {
    const id = "30000000-0000-4000-8000-000000000001";
    const resultado = ActualizarEventoAtpInputSchema.safeParse({
      delegacionIds: [id, id],
    });

    expect(resultado.success).toBe(false);
  });

  it("rechaza el estado CANCELADO en la edición", () => {
    const resultado = ActualizarEventoAtpInputSchema.safeParse({
      estado: "CANCELADO",
    });

    expect(resultado.success).toBe(false);
  });
});

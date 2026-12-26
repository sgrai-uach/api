import { describe, it, expect } from "vitest";
import { ListarAuditoriaQuerySchema } from "@/modules/sistema/auditoria.schema";
import { ListarEventosAtpQuerySchema } from "@/modules/eventos-atp/evento-atp.schema";
import { ListarPuntosCriticosQuerySchema } from "@/modules/eventos-atp/punto-critico.schema";
import { ListarRecursosQuerySchema } from "@/modules/recursos-y-personal/recurso.schema";
import { ListarCuadrillasQuerySchema } from "@/modules/recursos-y-personal/cuadrilla.schema";
import { ListarEventosAsistenciaSocialQuerySchema } from "@/modules/eventos-atp/asistencia-social.schema";
import { ListarPersonalQuerySchema } from "@/modules/recursos-y-personal/personal-listado.schema";
import { ListarAvisosQuerySchema } from "@/modules/incidentes/schema";
import { ListarEventosPrevencionQuerySchema } from "@/modules/eventos-atp/evento-prevencion.schema";
import { ListarIncidentesQuerySchema } from "@/modules/incidentes/incidente-kanban.schema";

describe("Contratos Zod de ordenamiento server-side (ordenarPor / orden)", () => {
  it("acepta campos whitelist y rechaza campos arbitrarios (prevención SQL injection)", () => {
    const casos = [
      { schema: ListarAuditoriaQuerySchema, valido: "severidad", invalido: "usuario_id; DROP TABLE" },
      { schema: ListarEventosAtpQuerySchema, valido: "nivelAlerta", invalido: "id_malicioso" },
      { schema: ListarPuntosCriticosQuerySchema, valido: "tipoRiesgo", invalido: "password" },
      { schema: ListarRecursosQuerySchema, valido: "cantidadDisponible", invalido: "costo" },
      { schema: ListarCuadrillasQuerySchema, valido: "nombre", invalido: "delegado" },
      { schema: ListarEventosAsistenciaSocialQuerySchema, valido: "personasAfectadas", invalido: "rut" },
      { schema: ListarPersonalQuerySchema, valido: "estadoOperativo", invalido: "clave_hash" },
      { schema: ListarAvisosQuerySchema, valido: "origenReporte", invalido: "ip" },
      { schema: ListarEventosPrevencionQuerySchema, valido: "prioridad", invalido: "sector" },
      { schema: ListarIncidentesQuerySchema, valido: "codigo", invalido: "informante" },
    ];

    for (const { schema, valido, invalido } of casos) {
      expect(schema.safeParse({ ordenarPor: valido, orden: "asc" }).success).toBe(true);
      expect(schema.safeParse({ ordenarPor: valido, orden: "desc" }).success).toBe(true);
      expect(schema.safeParse({ ordenarPor: invalido, orden: "asc" }).success).toBe(false);
      expect(schema.safeParse({ ordenarPor: valido, orden: "random" }).success).toBe(false);
    }
  });
});

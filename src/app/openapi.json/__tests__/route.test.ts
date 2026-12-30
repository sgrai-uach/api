import { describe, it, expect } from "vitest";
import { GET } from "../route";

describe("Endpoint GET /openapi.json", () => {
  it("debe retornar la especificación OpenAPI 3.0 con la ruta /api/recursos", async () => {
    const res = await GET();
    expect(res.status).toBe(200);

    const spec = await res.json();
    expect(spec.openapi).toBe("3.0.0");
    expect(spec.info.title).toContain("SGRAI API");
    expect(spec.info.version).toBe("0.14.0");

    // Esquemas de seguridad (BearerAuth)
    expect(spec.components.securitySchemes).toBeDefined();
    expect(spec.components.securitySchemes.BearerAuth).toBeDefined();
    expect(spec.components.securitySchemes.BearerAuth.type).toBe("http");
    expect(spec.components.securitySchemes.BearerAuth.scheme).toBe("bearer");
    expect(spec.components.securitySchemes.BearerAuth.bearerFormat).toBe("JWT");

    // Rutas de Geolocalización y Telemetría (HU-70)
    expect(spec.paths["/api/geolocalizacion/posiciones"]).toBeDefined();
    expect(spec.paths["/api/geolocalizacion/posiciones"].get).toBeDefined();
    expect(spec.paths["/api/geolocalizacion/posiciones"].get.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/geolocalizacion/posiciones"].get.responses["400"]).toBeDefined();
    expect(spec.paths["/api/geolocalizacion/posiciones"].get.responses["403"]).toBeDefined();
    expect(spec.components.schemas.TelemetriaPosicionPayload).toBeDefined();
    expect(spec.components.schemas.PosicionUnidadActiva).toBeDefined();
    expect(spec.components.schemas.PosicionesActivasResponse).toBeDefined();

    // Rutas de Patrullas Verificadoras (HU-16, HU-84, HU-85)
    expect(spec.paths["/api/patrullas"]).toBeDefined();
    expect(spec.paths["/api/patrullas"].get).toBeDefined();
    expect(spec.paths["/api/patrullas/{id}"]).toBeDefined();
    expect(spec.paths["/api/patrullas/{id}"].get).toBeDefined();
    expect(spec.paths["/api/patrullas/{id}"].patch).toBeDefined();
    expect(spec.paths["/api/patrullas/{id}"].put).toBeDefined();
    expect(spec.paths["/api/patrullas/{id}"].delete).toBeDefined();

    // Rutas de Cuadrillas Operativas (H79 / H81)
    expect(spec.paths["/api/cuadrillas"]).toBeDefined();
    expect(spec.paths["/api/cuadrillas"].get).toBeDefined();
    expect(spec.paths["/api/cuadrillas"].get.parameters).toBeDefined();
    expect(spec.paths["/api/cuadrillas"].post).toBeDefined();
    expect(spec.paths["/api/cuadrillas/{id}"]).toBeDefined();
    expect(spec.paths["/api/cuadrillas/{id}"].get).toBeDefined();
    expect(spec.paths["/api/cuadrillas/{id}"].put).toBeDefined();

    // Rutas de Puntos Críticos (Eventos ATP - HU-57 / HU-55 / HU-56)
    expect(spec.paths["/api/puntos-criticos"]).toBeDefined();
    expect(spec.paths["/api/puntos-criticos"].get).toBeDefined();
    expect(spec.paths["/api/puntos-criticos/{id}"]).toBeDefined();
    expect(spec.paths["/api/puntos-criticos/{id}"].delete).toBeDefined();

    // Rutas de Recuperación (Eventos ATP - HU-29, HU-32, HU-73)
    expect(spec.paths["/api/eventos-atp/recuperacion"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/recuperacion"].post).toBeDefined();
    expect(spec.paths["/api/eventos-atp/recuperacion"].get).toBeDefined();
    expect(spec.paths["/api/eventos-atp/recuperacion"].get.security).toEqual([{ BearerAuth: [] }]);
    expect(spec.paths["/api/eventos-atp/recuperacion/{id}"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/recuperacion/{id}"].get).toBeDefined();
    expect(spec.paths["/api/eventos-atp/recuperacion/{id}"].get.security).toEqual([{ BearerAuth: [] }]);
    expect(spec.paths["/api/eventos-atp/recuperacion/{id}/asignar"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/recuperacion/{id}/asignar"].post).toBeDefined();

    // Rutas de Eventos ATP - Creación (H61)
    expect(spec.paths["/api/eventos-atp"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp"].post).toBeDefined();
    expect(spec.paths["/api/eventos-atp"].post.responses["201"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp"].post.responses["400"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp"].post.responses["401"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp"].post.responses["403"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp"].post.responses["409"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp"].post.responses["500"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp"].post.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/misiones/{id}/rechazar"]?.post?.security).toEqual([
      { BearerAuth: [] },
    ]);

    // Rutas de Eventos ATP - Baja lógica (H63)
    expect(spec.paths["/api/eventos-atp/{id}"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}"].delete).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}"].delete.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/eventos-atp/{id}"].delete.parameters).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}"].delete.responses["200"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}"].delete.responses["400"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}"].delete.responses["401"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}"].delete.responses["403"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}"].delete.responses["404"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}"].delete.responses["409"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}"].delete.responses["500"]).toBeDefined();
    expect(spec.components.schemas.EliminarEventoAtpResponse).toBeDefined();
    expect(spec.components.schemas.EventoAtpConflictoEliminacion).toBeDefined();
    expect(
      spec.components.schemas.EventoAtpConflictoEliminacion.properties.codigo
        .enum
    ).toContain("EVENTO_ATP_CON_OPERACIONES_ACTIVAS");

    // HU-44: Validar constraints y respuestas 403/409 de POST /api/misiones/{id}/apoyo
    const apoyoPost = spec.paths["/api/misiones/{id}/apoyo"]?.post;
    expect(apoyoPost).toBeDefined();
    expect(apoyoPost?.responses["403"]?.description).toContain("Delegado de la Cuadrilla");
    expect(apoyoPost?.responses["409"]?.description).toContain("VERIFICACION");
    expect(apoyoPost?.responses["409"]?.description).toContain("RESUELTO");
    const apoyoSchema = spec.components?.schemas?.SolicitarApoyoMisionInput as {
      properties?: Record<string, { minLength?: number; maxLength?: number }>;
    };
    expect(apoyoSchema?.properties?.detalleApoyoRequerido?.minLength).toBe(5);
    expect(apoyoSchema?.properties?.detalleApoyoRequerido?.maxLength).toBe(1000);
    expect(apoyoSchema?.properties?.resumenTecnico?.minLength).toBe(5);
    expect(apoyoSchema?.properties?.resumenTecnico?.maxLength).toBe(1000);

    // Validar que todo esquema de seguridad referenciado exista en components.securitySchemes,
    // que ningún endpoint declare la cabecera heredada x-user-id como obligatoria,
    // y que toda operación protegida declare explícitamente BearerAuth
    const rutasPublicas = new Set([
      "GET /api/health",
      "POST /api/seguridad/login",
      "POST /api/seguridad/recuperar-contrasena",
      "POST /api/seguridad/restablecer-contrasena",
      "POST /api/incidentes/avisos",
      "GET /api/incidentes/avisos/seguimiento/{codigo}",
      "GET /api/incidentes/tipos",
      "GET /api/catalogos",
      "GET /api/cuadrantes/limites",
      "GET /api/geolocalizacion/geocodificar",
      "GET /api/geolocalizacion/geocodificar-inversa",
    ]);
    const esquemasDefinidos = new Set(Object.keys(spec.components.securitySchemes));
    for (const [pathKey, methods] of Object.entries(spec.paths) as Array<
      [
        string,
        Record<
          string,
          {
            security?: Array<Record<string, unknown>>;
            parameters?: Array<{ in?: string; name?: string; required?: boolean }>;
          }
        >,
      ]
    >) {
      for (const [method, op] of Object.entries(methods)) {
        const opKey = `${method.toUpperCase()} ${pathKey}`;
        if (!rutasPublicas.has(opKey)) {
          expect(op?.security, `Operación protegida sin security BearerAuth: ${opKey}`).toEqual([
            { BearerAuth: [] },
          ]);
        }
        if (op?.security) {
          for (const secObj of op.security) {
            for (const schemeName of Object.keys(secObj)) {
              expect(esquemasDefinidos.has(schemeName)).toBe(true);
            }
          }
        }
        for (const param of op?.parameters ?? []) {
          if (param.in === "header" && param.name?.toLowerCase() === "x-user-id") {
            expect(param.required).not.toBe(true);
          }
        }
      }
    }

    // HU-86: PATCH /api/incidentes/{id} con cuerpo obligatorio y esquemas de resolución
    const patchIncidente = spec.paths["/api/incidentes/{id}"]?.patch;
    expect(patchIncidente).toBeDefined();
    expect(patchIncidente?.security).toEqual([{ BearerAuth: [] }]);
    expect(patchIncidente?.requestBody?.required).toBe(true);
    expect(patchIncidente?.requestBody?.content?.["application/json"]?.schema).toEqual({
      $ref: "#/components/schemas/ResolverIncidenteInput",
    });
    for (const status of ["200", "400", "401", "403", "404", "409", "500"]) {
      expect(patchIncidente?.responses?.[status]).toBeDefined();
    }
    expect(spec.components.schemas.ResolverIncidenteInput).toBeDefined();
    expect(spec.components.schemas.ResolverIncidenteResponse).toBeDefined();
    expect(spec.components.schemas.ResolverIncidenteConflicto).toBeDefined();
    expect(spec.components.schemas.MisionResolucionEstado).toBeDefined();

    // Rutas de Recursos y Personal
    expect(spec.paths["/api/cuadrillas"]).toBeDefined();
    expect(spec.paths["/api/cuadrillas"].get).toBeDefined();
    expect(spec.paths["/api/cuadrillas"].get.parameters).toBeDefined();
    expect(spec.paths["/api/cuadrillas"].post).toBeDefined();
    expect(spec.paths["/api/recursos"]).toBeDefined();
    expect(spec.paths["/api/recursos"].post).toBeDefined();
    expect(spec.paths["/api/recursos"].get).toBeDefined();
    expect(spec.paths["/api/recursos/{id}"]).toBeDefined();
    expect(spec.paths["/api/recursos/{id}"].get).toBeDefined();
    expect(spec.paths["/api/recursos/{id}"].put).toBeDefined();
    expect(spec.paths["/api/recursos/{id}"].delete).toBeDefined();
    expect(spec.paths["/api/personal"]).toBeDefined();
    expect(spec.paths["/api/personal"].get).toBeDefined();

    // Rutas de Misiones
    expect(spec.paths["/api/misiones"]).toBeDefined();
    expect(spec.paths["/api/misiones"].get).toBeDefined();
    expect(spec.paths["/api/misiones"].post).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/aceptar"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/aceptar"].post).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/aceptar"].post.responses["200"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/aceptar"].post.responses["403"]).toBeDefined();
    const aceptarParams = spec.paths["/api/misiones/{id}/aceptar"].post.parameters ?? [];
    expect(
      aceptarParams.some(
        (p: { in?: string; name?: string }) => p.in === "header" && p.name === "x-user-id"
      )
    ).toBe(false);
    expect(spec.components.schemas.AceptarMisionResponse).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/llegada"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/llegada"].post).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/llegada"].post.responses["201"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/llegada"].post.responses["400"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/llegada"].post.responses["401"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/llegada"].post.responses["403"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/llegada"].post.responses["404"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/llegada"].post.responses["409"]).toBeDefined();

    // Ruta unificada de Rechazo de Misión (HU-41 Cuadrilla / HU-69 Patrulla)
    const postRechazar = spec.paths["/api/misiones/{id}/rechazar"]?.post;
    expect(postRechazar).toBeDefined();
    expect(postRechazar.responses["200"]).toBeDefined();
    expect(postRechazar.responses["400"]).toBeDefined();
    expect(postRechazar.responses["401"]).toBeDefined();
    expect(postRechazar.responses["403"]).toBeDefined();
    expect(postRechazar.responses["404"]).toBeDefined();
    expect(postRechazar.responses["409"]).toBeDefined();
    expect(postRechazar.responses["500"]).toBeDefined();
    expect(spec.components.schemas.RechazarMisionBody).toBeDefined();
    expect(spec.components.schemas.RechazarMisionResponse).toBeDefined();

    // Rutas de Terreno - Notificaciones y ACKs (HU-35)
    expect(spec.paths["/api/terreno/notificaciones/{id}/estado"]).toBeDefined();
    expect(spec.paths["/api/terreno/notificaciones/{id}/estado"].patch).toBeDefined();
    expect(spec.paths["/api/terreno/misiones/pendientes"]).toBeDefined();
    expect(spec.paths["/api/terreno/misiones/pendientes"].get).toBeDefined();

    // Rutas de Incidentes
    expect(spec.paths["/api/incidentes/kpis"]).toBeDefined();
    expect(spec.paths["/api/incidentes/kpis"].get).toBeDefined();
    expect(spec.paths["/api/incidentes/kpis"].get.summary).toBe(
      "Obtener contadores y KPIs de incidentes del día"
    );
    expect(spec.paths["/api/incidentes/manual"]).toBeDefined();
    expect(spec.paths["/api/incidentes/manual"].post).toBeDefined();
    expect(spec.paths["/api/incidentes/manual"].post.summary).toBe(
      "Ingreso manual de incidente (Call Center / Terreno)"
    );
    expect(spec.paths["/api/incidentes/verificar-duplicado"]).toBeDefined();
    expect(spec.paths["/api/incidentes/verificar-duplicado"].post).toBeDefined();
    expect(spec.paths["/api/incidentes/avisos"]).toBeDefined();
    expect(spec.paths["/api/incidentes/avisos"].post).toBeDefined();
    expect(
      spec.paths["/api/incidentes/avisos/seguimiento/{codigo}"]
    ).toBeDefined();
    expect(spec.paths["/api/incidentes/tipos"]).toBeDefined();
    expect(spec.paths["/api/incidentes"]).toBeDefined();
    expect(spec.paths["/api/incidentes"].get).toBeDefined();
    const paramsIncidentesGet = (spec.paths["/api/incidentes"].get.parameters ?? []).map(
      (p: { name?: string }) => p.name
    );
    expect(paramsIncidentesGet).toEqual(
      expect.arrayContaining(["vista", "fechaDesde", "fechaHasta", "cuadranteId", "estado", "prioridad", "busqueda"])
    );
    expect(spec.paths["/api/incidentes"].get.responses["403"].description).toContain(
      "incidentes:leer"
    );
    expect(spec.paths["/api/incidentes/{id}"]).toBeDefined();
    expect(spec.paths["/api/incidentes/{id}"].get).toBeDefined();
    expect(spec.paths["/api/incidentes/{id}"].get.responses["403"].description).toContain(
      "incidentes:leer"
    );

    // Rutas de Seguridad
    expect(spec.paths["/api/seguridad/login"]).toBeDefined();
    expect(spec.paths["/api/seguridad/login"].post).toBeDefined();
    expect(spec.paths["/api/seguridad/roles"]).toBeDefined();
    expect(spec.paths["/api/seguridad/roles/{id}"]).toBeDefined();
    expect(spec.paths["/api/seguridad/permisos"]).toBeDefined();
    expect(spec.paths["/api/seguridad/permisos"].get).toBeDefined();
    expect(spec.paths["/api/seguridad/roles/{id}/permisos"]).toBeDefined();
    expect(spec.paths["/api/seguridad/roles/{id}/permisos"].put).toBeDefined();
    expect(spec.paths["/api/seguridad/usuario-activo"]).toBeDefined();
    expect(spec.paths["/api/seguridad/usuario-activo"].get).toBeDefined();

    // Esquemas registrados en components/schemas (HU-9, HU-20, HU-21, HU-22)
    expect(spec.components.schemas.EliminarRecursoResponse).toBeDefined();
    expect(spec.components.schemas.MisionActivaCuadrilla).toBeDefined();
    expect(spec.components.schemas.MisionActivaIncidente).toBeDefined();
    expect(spec.components.schemas.CrearMisionVerificacionInput).toBeDefined();
    expect(spec.components.schemas.CrearMisionResponse).toBeDefined();
    expect(spec.components.schemas.AsignarCuadrillaMisionInput).toBeDefined();
    expect(spec.components.schemas.AsignarCuadrillaMisionResponse).toBeDefined();

    // Contrato unificado POST /api/misiones (HU-20 + HU-21 sin colisión)
    const postMisionesReqSchema =
      spec.paths["/api/misiones"].post.requestBody.content["application/json"].schema;
    const reqRefs = JSON.stringify(postMisionesReqSchema);
    expect(reqRefs).toContain("CrearMisionVerificacionInput");
    expect(reqRefs).toContain("AsignarCuadrillaMisionInput");

    const postMisionesResSchema =
      spec.paths["/api/misiones"].post.responses["201"].content["application/json"].schema;
    const resRefs = JSON.stringify(postMisionesResSchema);
    expect(resRefs).toContain("CrearMisionResponse");
    expect(resRefs).toContain("AsignarCuadrillaMisionResponse");

    // Rutas adicionales de Salud y Alias de Patrullas
    expect(spec.paths["/api/health"]?.get).toBeDefined();
    expect(spec.paths["/api/patrullas/{id}/estado"]?.patch).toBeDefined();

    // Coherencia de seguridad BearerAuth en endpoints protegidos
    expect(spec.paths["/api/recursos"].post.security).toEqual([{ BearerAuth: [] }]);
    expect(spec.paths["/api/seguridad/roles"].get.security).toEqual([{ BearerAuth: [] }]);
    expect(spec.paths["/api/incidentes"].get.security).toEqual([{ BearerAuth: [] }]);

    // Esquemas de Eventos ATP (H61)
    expect(spec.components.schemas.CrearEventoAtpInput).toBeDefined();
    expect(spec.components.schemas.EventoAtpResponse).toBeDefined();

    // Contrato de edición de eventos de prevención (H77)
    expect(spec.paths["/api/eventos-atp/prevencion/{id}"]?.patch).toBeDefined();
    expect(spec.paths["/api/eventos-atp/prevencion/{id}"].patch.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.components.schemas.EditarEventoPrevencionInput).toBeDefined();
    expect(spec.components.schemas.EditarEventoPrevencionResponse).toBeDefined();
    expect(spec.components.schemas.CrearEventoAtpResponse).toBeDefined();
    expect(
      spec.components.schemas.CrearEventoAtpInput.properties.codigo.type
    ).toBe("string");
    expect(
      spec.components.schemas.CrearEventoAtpInput.required ?? []
    ).not.toContain("codigo");

    // Rutas de Eventos ATP - Vinculación (H60)
    expect(spec.paths["/api/eventos-atp"].get).toBeDefined();
    expect(spec.paths["/api/eventos-atp"].get.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/eventos-atp/{id}"].get).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}"].get.security).toEqual([
      { BearerAuth: [] },
    ]);

    // Edición y cierre de Eventos ATP (H64)
    expect(spec.paths["/api/eventos-atp/{id}"].patch).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}"].patch.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/eventos-atp/{id}"].patch.responses["200"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}"].patch.responses["400"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}"].patch.responses["403"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}"].patch.responses["409"]).toBeDefined();
    expect(spec.components.schemas.ActualizarEventoAtpInput).toBeDefined();
    expect(spec.components.schemas.ActualizarEventoAtpResponse).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}/vinculos"].post).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}/vinculos"].post.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/eventos-atp/{id}/vinculos"].delete).toBeDefined();
    expect(
      spec.paths["/api/eventos-atp/{id}/vinculos"].delete.security
    ).toEqual([{ BearerAuth: [] }]);
    expect(spec.paths["/api/eventos-atp/prevencion"].get).toBeDefined();
    expect(spec.paths["/api/eventos-atp/prevencion"].get.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/eventos-atp/prevencion"].get.summary).toContain(
      "H76 / H34"
    );
    expect(
      spec.paths["/api/eventos-atp/prevencion"].get.responses["403"].description
    ).toContain("prevencion:eventos:leer");
    expect(
      spec.paths["/api/eventos-atp/prevencion"].get.responses["403"].description
    ).toContain("eventos_atp:vincular");
    expect(
      spec.paths["/api/eventos-atp/recuperacion"].get.parameters
    ).toBeDefined();
    expect(
      spec.paths["/api/eventos-atp/recuperacion"].get.responses["403"]
        .description
    ).toContain("eventos_atp:vincular");
    expect(
      spec.paths["/api/eventos-atp/recuperacion/{id}"].get.responses["403"]
        .description
    ).toContain("eventos_atp:vincular");
    expect(spec.paths["/api/misiones"].get.security).toEqual([
      { BearerAuth: [] },
    ]);
    const paramsMisionesGet = (
      spec.paths["/api/misiones"].get.parameters ?? []
    ).map((p: { name?: string }) => p.name);
    expect(paramsMisionesGet).toEqual(
      expect.arrayContaining(["estado", "fechaDesde", "fechaHasta", "ordenarPor"])
    );
    expect(spec.paths["/api/misiones"].get.responses["403"].description).toContain(
      "misiones:leer"
    );
    const schemaMisionesGet = JSON.stringify(
      spec.paths["/api/misiones"].get.responses["200"].content["application/json"].schema
    );
    expect(schemaMisionesGet).toContain("evaluadorNombre");
    expect(schemaMisionesGet).toContain("evaluadorId");
    expect(schemaMisionesGet).toContain("fechaCierre");
    expect(spec.paths["/api/eventos-atp/asistencia-social"].get.security).toEqual(
      [{ BearerAuth: [] }]
    );
    expect(
      spec.paths["/api/eventos-atp/asistencia-social"].post.security
    ).toEqual([{ BearerAuth: [] }]);
    expect(
      spec.paths["/api/eventos-atp/asistencia-social"].post.responses["404"]
    ).toBeDefined();
    expect(
      spec.paths["/api/eventos-atp/asistencia-social"].post.responses["409"]
    ).toBeDefined();

    // Rutas y contrato H62: listado filtrado y resumen de entidades
    expect(spec.paths["/api/eventos-atp/{id}/resumen"].get).toBeDefined();
    expect(spec.paths["/api/eventos-atp/{id}/resumen"].get.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(
      spec.components.schemas.ObtenerResumenEventoAtpResponse
    ).toBeDefined();

    const listadoAtpQuery = JSON.stringify(
      spec.paths["/api/eventos-atp"].get.parameters ?? []
    );
    expect(listadoAtpQuery).toContain("tipoAmenaza");
    expect(listadoAtpQuery).toContain("fechaDesde");
    expect(listadoAtpQuery).toContain("fechaHasta");

    const listadoAtpResponse = JSON.stringify(
      spec.paths["/api/eventos-atp"].get.responses["200"]
    );
    expect(listadoAtpResponse).toContain("totalPages");
    expect(listadoAtpResponse).toContain("totalVinculados");

    // Rutas de Misiones (HU-17 y HU-39)
    expect(spec.paths["/api/misiones/{id}"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}"].get).toBeDefined();
    expect(spec.paths["/api/misiones/{id}"].get.summary).toBe(
      "Consultar detalle completo de una misión operativa"
    );
    expect(spec.paths["/api/misiones/{id}"].get.security).toEqual([{ BearerAuth: [] }]);
    expect(spec.paths["/api/misiones/{id}"].get.responses["403"].description).toContain(
      "misiones:terreno:verificar"
    );
    expect(spec.paths["/api/misiones/{id}"].get.responses["403"].description).toContain(
      "misiones:terreno:ejecutar"
    );
    expect(spec.paths["/api/misiones/{id}"].get.responses["403"].description).toContain(
      "reportes:crear"
    );
    // BUG-H48-API-04 y BUG-H48-API-03: sin cabecera fantasma x-user-id/authorization y schemas registrados
    const misionDetalleParams = spec.paths["/api/misiones/{id}"].get.parameters ?? [];
    expect(
      misionDetalleParams.some(
        (p: { in?: string; name?: string }) =>
          p.in === "header" && ["x-user-id", "authorization"].includes((p.name ?? "").toLowerCase())
      )
    ).toBe(false);
    expect(spec.components.schemas.MisionDetalleCompleto).toBeDefined();
    expect(spec.components.schemas.MisionDetalleResponse).toBeDefined();
    expect(spec.components.schemas.MisionDetalleCompleto.properties.eventoPrevencion).toBeDefined();
    expect(spec.components.schemas.MisionDetalleCompleto.properties.eventoAtp).toBeDefined();
    expect(
      spec.components.schemas.MisionDetalleCompleto.properties.recuperacion.properties.nombre
    ).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/reporte"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/reporte"].post).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/reporte"].post.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/misiones/{id}/reporte"].post.responses["201"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/reporte"].post.responses["400"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/reporte"].post.responses["401"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/reporte"].post.responses["403"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/reporte"].post.responses["404"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/reporte"].post.responses["409"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/reporte"].post.responses["500"]).toBeDefined();
    expect(spec.components.schemas.CrearReporteVerificacionInput).toBeDefined();
    expect(spec.components.schemas.EnviarReporteVerificacionResponse).toBeDefined();

    // Rutas de Misiones (HU-68: Cierre de Misión de Cuadrilla)
    expect(spec.paths["/api/misiones/{id}/cerrar"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/cerrar"].post).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/cerrar"].post.responses["201"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/cerrar"].post.responses["400"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/cerrar"].post.responses["401"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/cerrar"].post.responses["403"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/cerrar"].post.responses["404"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/cerrar"].post.responses["409"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/cerrar"].post.responses["500"]).toBeDefined();
    expect(spec.components.schemas.CerrarMisionCuadrillaBody).toBeDefined();
    expect(spec.components.schemas.CerrarMisionCuadrillaResponse).toBeDefined();

    // Rutas de Personal (HU-12 y HU-13)
    expect(spec.paths["/api/personal"]).toBeDefined();
    expect(spec.paths["/api/personal"].get).toBeDefined();
    expect(spec.paths["/api/personal/{id}"]).toBeDefined();
    expect(spec.paths["/api/personal/{id}"].get).toBeDefined();
    expect(spec.paths["/api/personal/{id}"].patch).toBeDefined();
    expect(spec.paths["/api/personal/{id}"].delete).toBeDefined();
    expect(spec.paths["/api/personal/{id}"].delete.responses["200"]).toBeDefined();
    expect(spec.paths["/api/personal/{id}"].delete.responses["400"]).toBeDefined();
    expect(spec.paths["/api/personal/{id}"].delete.responses["401"]).toBeDefined();
    expect(spec.paths["/api/personal/{id}"].delete.responses["403"]).toBeDefined();
    expect(spec.paths["/api/personal/{id}"].delete.responses["404"]).toBeDefined();
    expect(spec.paths["/api/personal/{id}"].delete.responses["409"]).toBeDefined();
    expect(spec.paths["/api/personal/{id}"].delete.responses["500"]).toBeDefined();

    // Rutas de Eventos ATP - Prevención (HU-30)
    expect(spec.paths["/api/eventos-atp/prevencion"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/prevencion"].post).toBeDefined();
    expect(spec.paths["/api/eventos-atp/prevencion"].post.responses["201"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/prevencion"].post.responses["400"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/prevencion"].post.responses["401"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/prevencion"].post.responses["403"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/prevencion"].post.responses["404"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/prevencion"].post.responses["409"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/prevencion"].post.responses["500"]).toBeDefined();

    // Rutas y esquemas de Asistencia Social (H28 / H31 / detallesEvaluacion)
    expect(spec.components.schemas.FamiliaAfectadaSocial).toBeDefined();
    expect(spec.components.schemas.DetallesEvaluacionSocial).toBeDefined();
    expect(
      spec.components.schemas.CrearEventoAsistenciaSocialInput.properties.detallesEvaluacion
    ).toBeDefined();
    expect(
      spec.components.schemas.CrearEventoAsistenciaSocialInput.properties.asistenteSocialId
    ).toBeDefined();
    expect(
      spec.components.schemas.EventoAsistenciaSocialResponse.properties.detallesEvaluacion
    ).toBeDefined();
    expect(spec.paths["/api/eventos-atp/asistencia-social"].post.responses["404"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/asistencia-social"].post.responses["409"]).toBeDefined();

    // BUG-H31-API-04: PATCH /api/eventos-atp/asistencia-social/{id} con BearerAuth, sin x-user-id y esquemas registrados
    const patchAsistencia = spec.paths["/api/eventos-atp/asistencia-social/{id}"]?.patch;
    expect(patchAsistencia).toBeDefined();
    expect(patchAsistencia.security).toEqual([{ BearerAuth: [] }]);
    expect(patchAsistencia.requestBody?.required).toBe(true);
    const headerParams = (patchAsistencia.parameters ?? []).filter(
      (p: { in?: string; name?: string }) => p.in === "header"
    );
    expect(
      headerParams.some((p: { name?: string }) => p.name?.toLowerCase() === "x-user-id")
    ).toBe(false);
    expect(spec.components.schemas.AsignarAsistenteSocialInput).toBeDefined();
    expect(spec.components.schemas.AsignarAsistenteSocialResponse).toBeDefined();
    expect(
      spec.components.schemas.EventoAsistenciaSocialResponse.properties.asignadoPor
    ).toBeDefined();
    expect(
      spec.components.schemas.EventoAsistenciaSocialResponse.properties.asignadoEn
    ).toBeDefined();
    expect(JSON.stringify(spec)).not.toMatch(/dideco|albergue/i);

    // Rutas y esquemas de Derivación a Asistencia Social Post-Incidente (HU-25)
    expect(spec.paths["/api/incidentes/{id}/asistencia-social"]).toBeDefined();
    expect(spec.paths["/api/incidentes/{id}/asistencia-social"].post).toBeDefined();
    expect(spec.paths["/api/incidentes/{id}/asistencia-social"].post.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/incidentes/{id}/asistencia-social"].post.requestBody?.required).toBe(true);
    const paramsAsocPost = spec.paths["/api/incidentes/{id}/asistencia-social"].post.parameters ?? [];
    expect(
      paramsAsocPost.some(
        (p: { in?: string; name?: string }) =>
          p.in === "header" && p.name?.toLowerCase() === "x-user-id"
      )
    ).toBe(false);
    expect(spec.paths["/api/incidentes/{id}/asistencia-social"].post.responses["200"]).toBeDefined();
    expect(spec.paths["/api/incidentes/{id}/asistencia-social"].post.responses["201"]).toBeDefined();
    expect(spec.paths["/api/incidentes/{id}/asistencia-social"].post.responses["400"]).toBeDefined();
    expect(spec.paths["/api/incidentes/{id}/asistencia-social"].post.responses["401"]).toBeDefined();
    expect(spec.paths["/api/incidentes/{id}/asistencia-social"].post.responses["403"]).toBeDefined();
    expect(spec.paths["/api/incidentes/{id}/asistencia-social"].post.responses["404"]).toBeDefined();
    expect(spec.paths["/api/incidentes/{id}/asistencia-social"].post.responses["409"]).toBeDefined();
    expect(spec.paths["/api/incidentes/{id}/asistencia-social"].post.responses["500"]).toBeDefined();
    expect(spec.components.schemas.EventoAsistenciaSocialResumen).toBeDefined();
    expect(spec.components.schemas.DerivarAsistenciaSocialIncidenteInput).toBeDefined();
    expect(spec.components.schemas.HitoDerivacionSocial).toBeDefined();
    expect(spec.components.schemas.DerivarAsistenciaSocialIncidenteResponse).toBeDefined();
    // Rutas de Eventos ATP - Detalle, Edición y Asignación de Recursos a Prevención (H77 / HU-33)
    expect(spec.paths["/api/eventos-atp/prevencion/{id}"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/prevencion/{id}"].get).toBeDefined();
    expect(spec.paths["/api/eventos-atp/prevencion/{id}"].get.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/eventos-atp/prevencion/{id}"].patch).toBeDefined();
    expect(spec.paths["/api/eventos-atp/prevencion/{id}"].patch.security).toEqual([
      { BearerAuth: [] },
    ]);

    expect(spec.paths["/api/eventos-atp/prevencion/{id}/recursos"]).toBeDefined();
    expect(spec.paths["/api/eventos-atp/prevencion/{id}/recursos"].post).toBeDefined();
    expect(
      spec.paths["/api/eventos-atp/prevencion/{id}/recursos"].post.security
    ).toEqual([{ BearerAuth: [] }]);
    expect(
      spec.paths["/api/eventos-atp/prevencion/{id}/recursos"].post.responses["200"]
    ).toBeDefined();
    expect(
      spec.paths["/api/eventos-atp/prevencion/{id}/recursos"].post.responses["400"]
    ).toBeDefined();
    expect(
      spec.paths["/api/eventos-atp/prevencion/{id}/recursos"].post.responses["401"]
    ).toBeDefined();
    expect(
      spec.paths["/api/eventos-atp/prevencion/{id}/recursos"].post.responses["403"]
    ).toBeDefined();
    expect(
      spec.paths["/api/eventos-atp/prevencion/{id}/recursos"].post.responses["404"]
    ).toBeDefined();
    expect(
      spec.paths["/api/eventos-atp/prevencion/{id}/recursos"].post.responses["409"]
    ).toBeDefined();
    expect(
      spec.paths["/api/eventos-atp/prevencion/{id}/recursos"].post.responses["500"]
    ).toBeDefined();

    expect(spec.components.schemas.EventoPrevencionDetalleResponse).toBeDefined();
    expect(spec.components.schemas.AsignarRecursosPrevencionInput).toBeDefined();
    expect(spec.components.schemas.AsignarRecursosPrevencionResponse).toBeDefined();

    // Rutas y esquemas de Evidencia Multimedia (HU-43, BUG-H43-API-06)
    expect(spec.paths["/api/evidencia/adjuntos"]).toBeDefined();
    expect(spec.paths["/api/evidencia/adjuntos"].post).toBeDefined();
    expect(spec.paths["/api/evidencia/adjuntos"].post.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/evidencia/adjuntos"].post.responses["201"]).toBeDefined();
    expect(spec.paths["/api/evidencia/adjuntos"].post.responses["409"]).toBeDefined();
    expect(spec.paths["/api/evidencia/adjuntos"].post.responses["413"]).toBeDefined();
    expect(spec.paths["/api/evidencia/adjuntos"].post.responses["415"]).toBeDefined();
    expect(spec.paths["/api/evidencia/adjuntos"].get).toBeDefined();
    expect(spec.paths["/api/evidencia/adjuntos"].get.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.components.schemas.AdjuntoCreadoResponse).toBeDefined();
    expect(spec.components.schemas.ListarAdjuntosResponse).toBeDefined();

    // Ruta y esquemas de Timeline de Hitos de Misión (HU-23)
    expect(spec.paths["/api/misiones/{id}/hitos"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/hitos"].get).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/hitos"].get.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/misiones/{id}/hitos"].get.responses["200"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/hitos"].get.responses["400"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/hitos"].get.responses["401"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/hitos"].get.responses["403"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/hitos"].get.responses["404"]).toBeDefined();
    expect(spec.paths["/api/misiones/{id}/hitos"].get.responses["500"]).toBeDefined();
    expect(spec.components.schemas.RegistradoPorHito).toBeDefined();
    expect(spec.components.schemas.MisionHitoTimelineItem).toBeDefined();
    expect(spec.components.schemas.ListarHitosMisionResponse).toBeDefined();

    // Rutas y esquemas de Capas Cartográficas (HU-49)
    expect(spec.paths["/api/incidentes/mapa"]?.get).toBeDefined();
    expect(spec.paths["/api/incidentes/mapa"].get.security).toEqual([{ BearerAuth: [] }]);
    expect(spec.paths["/api/puntos-criticos/mapa"]?.get).toBeDefined();
    expect(spec.paths["/api/puntos-criticos/mapa"].get.security).toEqual([{ BearerAuth: [] }]);
    expect(spec.paths["/api/recursos/mapa"]?.get).toBeDefined();
    expect(spec.paths["/api/recursos/mapa"].get.security).toEqual([{ BearerAuth: [] }]);
    expect(spec.paths["/api/cuadrantes/limites"]?.get).toBeDefined();
    expect(spec.paths["/api/sistema/cuadrantes"]?.get).toBeDefined();
    expect(spec.paths["/api/sistema/cuadrantes"]?.post).toBeDefined();
    expect(spec.paths["/api/sistema/cuadrantes/{id}"]?.patch).toBeDefined();
    expect(spec.paths["/api/sistema/cuadrantes/{id}"]?.delete).toBeDefined();
    expect(spec.components.schemas.MapaCapaMeta).toBeDefined();
    expect(spec.components.schemas.IncidenteMapaItem).toBeDefined();
    expect(spec.components.schemas.PuntoCriticoMapaItem).toBeDefined();
    expect(spec.components.schemas.RecursoMapaItem).toBeDefined();
    expect(spec.components.schemas.CuadranteLimiteItem).toBeDefined();

    // Ruta y esquemas de Reportería y Analítica (H45: Dashboard Estadístico del Supervisor)
    expect(spec.paths["/api/dashboard/estadisticas"]).toBeDefined();
    expect(spec.paths["/api/dashboard/estadisticas"].get).toBeDefined();
    expect(spec.paths["/api/dashboard/estadisticas"].get.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/dashboard/estadisticas"].get.responses["200"]).toBeDefined();
    expect(spec.paths["/api/dashboard/estadisticas"].get.responses["400"]).toBeDefined();
    expect(spec.paths["/api/dashboard/estadisticas"].get.responses["401"]).toBeDefined();
    expect(spec.paths["/api/dashboard/estadisticas"].get.responses["403"]).toBeDefined();
    expect(spec.paths["/api/dashboard/estadisticas"].get.responses["500"]).toBeDefined();
    expect(spec.components.schemas.DashboardEstadisticasResponse).toBeDefined();
    expect(spec.components.schemas.DashboardKpis).toBeDefined();
    expect(spec.components.schemas.ResumenInventarioDashboard).toBeDefined();
    expect(spec.components.schemas.AlertaBajoStockItem).toBeDefined();
    expect(spec.components.schemas.IncidenteMensualItem).toBeDefined();
    expect(spec.components.schemas.TiempoCuadranteItem).toBeDefined();

    // Ruta y esquemas de Exportación Informe ALFA SENAPRED (H46)
    expect(spec.paths["/api/reportes/senapred/alfa37g"]).toBeDefined();
    expect(spec.paths["/api/reportes/senapred/alfa37g"].get).toBeDefined();
    expect(spec.paths["/api/reportes/senapred/alfa37g"].post).toBeDefined();
    expect(spec.paths["/api/reportes/senapred/alfa37g/borrador"]).toBeDefined();
    expect(spec.paths["/api/reportes/senapred/alfa37g/borrador"].get).toBeDefined();
    expect(spec.paths["/api/reportes/senapred/alfa37g"].get.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/reportes/senapred/alfa37g"].post.security).toEqual([
      { BearerAuth: [] },
    ]);
    expect(spec.paths["/api/reportes/senapred/alfa37g"].get.responses["200"]).toBeDefined();
    expect(spec.paths["/api/reportes/senapred/alfa37g"].get.responses["400"]).toBeDefined();
    expect(spec.paths["/api/reportes/senapred/alfa37g"].get.responses["401"]).toBeDefined();
    expect(spec.paths["/api/reportes/senapred/alfa37g"].get.responses["403"]).toBeDefined();
    expect(spec.paths["/api/reportes/senapred/alfa37g"].get.responses["404"]).toBeDefined();
    expect(spec.paths["/api/reportes/senapred/alfa37g"].get.responses["500"]).toBeDefined();
    expect(spec.components.schemas.FormatoSenapred).toBeDefined();
    expect(spec.components.schemas.FormatoSenapred.enum).toEqual(["pdf", "csv"]);
    expect(spec.components.schemas.TipoEventoSenapred).toBeDefined();
    expect(spec.components.schemas.BorradorInformeAlfaResponse).toBeDefined();
    expect(spec.components.schemas.EmitirInformeAlfaBody).toBeDefined();
    expect(spec.components.schemas.ExportarSenapredAlfa37gQuery).toBeDefined();
    expect(spec.components.schemas.IntegranteFamilia).toBeDefined();
    expect(spec.components.schemas.IntegranteFamilia.properties.edad.type).toBe("integer");
    expect(spec.components.schemas.IntegranteFamilia.properties.edad.nullable).toBeUndefined();
    expect(spec.components.schemas.RegistrarFichaFibeInput.properties.familias).toBeDefined();

    // H78: POST /api/eventos-atp/prevencion/{id}/cerrar
    const cerrarPrevencion = spec.paths["/api/eventos-atp/prevencion/{id}/cerrar"]?.post;
    expect(cerrarPrevencion).toBeDefined();
    expect(cerrarPrevencion?.security).toEqual([{ BearerAuth: [] }]);
    expect(cerrarPrevencion?.requestBody?.required).toBe(true);
    expect(
      cerrarPrevencion?.requestBody?.content?.["application/json"]?.schema
    ).toBeDefined();
    for (const status of ["200", "400", "401", "403", "404", "409", "500"]) {
      expect(cerrarPrevencion?.responses?.[status]).toBeDefined();
    }
    expect(spec.components.schemas.CerrarEventoPrevencionInput).toBeDefined();
    expect(spec.components.schemas.CerrarEventoPrevencionResponse).toBeDefined();
    expect(
      spec.components.schemas.CerrarEventoPrevencionResponse?.properties?.data?.properties
        ?.patrullasLiberadas
    ).toBeDefined();
  });
});


import { NextRequest, NextResponse } from "next/server";
import { ListarMisionesQuerySchema } from "@/modules/misiones/mision-listado.schema";
import { listarMisionesService } from "@/modules/misiones/mision-listado.service";
import { normalizarQueryParams } from "@/lib/shared/supervisor-filters.schema";
import {
  AsignarCuadrillaMisionInputSchema,
  CrearMisionVerificacionSchema,
} from "@/modules/misiones/mision.schema";
import {
  asignarCuadrillaMisionService,
  asignarPatrullaVerificacionService,
} from "@/modules/misiones/mision.service";
import { extraerUsuarioId, verificarAsignarMision } from "@/modules/seguridad/auth.guard";
import { verificarAlgunPermiso, verificarPermiso } from "@/modules/seguridad/auth.service";
import { seguridadService } from "@/modules/seguridad/service";
import {
  PERMISO_LEER_MISION,
  PERMISO_VERIFICAR_MISION_TERRENO,
  PERMISO_EJECUTAR_MISION_TERRENO,
  PERMISO_CREAR_REPORTE,
  evaluarCapacidadesTerreno,
} from "@/modules/seguridad/permisos.constants";
import {
  esActorRestringidoACuadrante,
  resolverCuadranteObligatorio,
  validarPertenenciaCuadrante,
} from "@/modules/seguridad/alcance-territorial.service";
import {
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  BadRequestError,
} from "@/modules/seguridad/errors";

/**
 * GET /api/misiones
 *
 * Listado paginado de misiones operativas del SGRAI para el Encargado.
 * Admite filtros multicriterio combinados con lógica conjuntiva (AND):
 * - estado: PLANIFICADA | DESPACHADA | EN_CURSO | COMPLETADA | CANCELADA | RECHAZADA
 * - tipoMision: VERIFICACION | ATENCION_CUADRILLA | PREVENCION | RECUPERACION | ASISTENCIA_SOCIAL
 * - prioridad: BAJA | MEDIA | ALTA | CRITICA
 * - cuadranteId: UUID de cuadrante territorial
 * - incidenteId: UUID de incidente asociado
 * - cuadrillaId: UUID de cuadrilla asignada
 * - patrullaId: UUID de patrulla verificadora asignada
 * - eventoAtpId: UUID de Evento ATP vinculado
 * - fechaDesde / fechaHasta: Rango inclusivo de fechas (YYYY-MM-DD, America/Santiago)
 * - busqueda: Búsqueda textual sobre código, título o descripción
 * - page, limit: Paginación estándar SGRAI
 */
export async function GET(request: NextRequest) {
  try {
    const usuarioId = await extraerUsuarioId(request);
    if (!usuarioId) {
      return NextResponse.json(
        { message: "Se requiere cabecera de autenticación Authorization: Bearer <token>." },
        { status: 401 }
      );
    }

    // Perfiles con misiones:leer (no soloTerreno) pueden consultar cualquier listado, incluido el
    // historial H24. Los perfiles exclusivamente de terreno solo acceden a la sincronización PWA
    // de su propia unidad y nunca al historial de misiones finalizadas.
    let esPerfilSoloTerreno = false;
    let actorLectura = null as Awaited<ReturnType<typeof verificarPermiso>> | null;
    try {
      actorLectura = await verificarPermiso(usuarioId, PERMISO_LEER_MISION);
      if (
        actorLectura?.permisos &&
        evaluarCapacidadesTerreno(actorLectura.permisos).soloTerreno
      ) {
        esPerfilSoloTerreno = true;
      }
    } catch (errorPermiso) {
      if (!(errorPermiso instanceof ForbiddenError)) {
        throw errorPermiso;
      }

      try {
        await verificarAlgunPermiso(usuarioId, [
          PERMISO_VERIFICAR_MISION_TERRENO,
          PERMISO_EJECUTAR_MISION_TERRENO,
          PERMISO_CREAR_REPORTE,
        ]);
      } catch (errorTerreno) {
        if (errorTerreno instanceof ForbiddenError) {
          throw errorPermiso;
        }
        throw errorTerreno;
      }
      esPerfilSoloTerreno = true;
    }

    const searchParams = request.nextUrl.searchParams;
    const queryRaw = normalizarQueryParams(searchParams);

    const validacion = ListarMisionesQuerySchema.safeParse(queryRaw);
    if (!validacion.success) {
      return NextResponse.json(
        {
          message: "Parámetros de consulta inválidos.",
          errors: validacion.error.issues.map((issue) => ({
            campo: issue.path.join("."),
            mensaje: issue.message,
          })),
        },
        { status: 400 }
      );
    }

    if (esPerfilSoloTerreno) {
      const solicitaHistorial =
        validacion.data.estado === "COMPLETADA" ||
        validacion.data.ordenarPor === "fechaCierre";

      if (solicitaHistorial) {
        throw new ForbiddenError("No cuenta con el permiso requerido: misiones:leer");
      }

      const { patrullaId, cuadrillaId } = validacion.data;
      if (!patrullaId && !cuadrillaId) {
        throw new ForbiddenError("No cuenta con el permiso requerido: misiones:leer");
      }

      const perfil = await seguridadService.obtenerUsuarioActivo(usuarioId);
      const unidadAutorizada =
        Boolean(perfil.unidadId) &&
        (!patrullaId || perfil.unidadId === patrullaId) &&
        (!cuadrillaId || perfil.unidadId === cuadrillaId);

      if (!unidadAutorizada) {
        throw new ForbiddenError(
          "No cuenta con autorización para consultar misiones de otra unidad operativa."
        );
      }

      const resultado = await listarMisionesService(validacion.data, {
        excluirCompletada: true,
      });
      return NextResponse.json(resultado, { status: 200 });
    }

    const cuadranteEfectivo = actorLectura
      ? await resolverCuadranteObligatorio(actorLectura, validacion.data.cuadranteId, {
          ruta: "/api/misiones",
          metodo: "GET",
        })
      : validacion.data.cuadranteId;

    const resultado = await listarMisionesService({
      ...validacion.data,
      ...(cuadranteEfectivo ? { cuadranteId: cuadranteEfectivo } : {}),
    });
    return NextResponse.json(resultado, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }
    console.error("Error en GET /api/misiones:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al consultar misiones." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/misiones
 *
 * Despacho y asignación de misión operativa a terreno:
 * 1. HU-20: Verificación primaria ICS con patrulla verificadora (tipo_mision = 'VERIFICACION').
 * 2. HU-21: Atención operativa con cuadrilla (tipo_mision = 'ATENCION_CUADRILLA') y liberación de patrulla previa.
 *
 * Flujo:
 * 1. Exige permiso RBAC 'misiones:asignar' (Encargado o Administrador) mediante JWT Bearer token validado.
 * 2. Parsea JSON del body.
 * 3. Si incluye cuadrillaId o tipoMision 'ATENCION_CUADRILLA', despacha cuadrilla (HU-21).
 *    De lo contrario, despacha patrulla verificadora (HU-20).
 * 4. Ejecuta transacción atómica y emite notificaciones WebSocket reactivas.
 */
export async function POST(request: NextRequest) {
  try {
    // 1. Validar RBAC 'misiones:asignar' mediante JWT estricto
    const usuarioAutenticado = await verificarAsignarMision(request);

    // 2. Parsear JSON del body
    let bodyRaw: Record<string, unknown>;
    try {
      bodyRaw = await request.json();
    } catch {
      return NextResponse.json(
        { message: "El cuerpo de la solicitud debe ser un formato JSON válido." },
        { status: 400 }
      );
    }

    // 3. Evaluar y despachar según tipo de asignación (Cuadrilla vs Patrulla Verificadora)
    if (bodyRaw && (bodyRaw.cuadrillaId || bodyRaw.tipoMision === "ATENCION_CUADRILLA")) {
      const validacion = AsignarCuadrillaMisionInputSchema.safeParse(bodyRaw);
      if (!validacion.success) {
        return NextResponse.json(
          {
            message: "Parámetros de entrada inválidos para asignar cuadrilla a la misión.",
            errors: validacion.error.issues.map((issue) => ({
              campo: issue.path.join("."),
              mensaje: issue.message,
            })),
          },
          { status: 400 }
        );
      }

      if (esActorRestringidoACuadrante(usuarioAutenticado)) {
        const { db } = await import("@/lib/db");
        const inc = await db
          .selectFrom("incidente")
          .select(["cuadrante_id", "estado"])
          .where("id", "=", validacion.data.incidenteId)
          .executeTakeFirst();
        if (inc) {
          await validarPertenenciaCuadrante(usuarioAutenticado, inc.cuadrante_id ?? null, "el incidente", {
            ruta: "/api/misiones",
            metodo: "POST",
            entidadId: validacion.data.incidenteId,
          });
          if (String(inc.estado).toUpperCase() === "REPORTADO") {
            throw new ForbiddenError(
              "No puede despachar cuadrillas a un incidente aún no derivado por el Encargado de Operaciones."
            );
          }
        }
        const cuad = await db
          .selectFrom("cuadrilla")
          .select("cuadrante_id")
          .where("id", "=", validacion.data.cuadrillaId)
          .executeTakeFirst();
        if (cuad) {
          await validarPertenenciaCuadrante(usuarioAutenticado, cuad.cuadrante_id ?? null, "la cuadrilla", {
            ruta: "/api/misiones",
            metodo: "POST",
            entidadId: validacion.data.cuadrillaId,
          });
        }
        if (validacion.data.recursosAdicionales && validacion.data.recursosAdicionales.length > 0) {
          for (const itemRec of validacion.data.recursosAdicionales) {
            const rec = await db
              .selectFrom("recurso")
              .select(["id", "cuadrante_id"])
              .where("id", "=", itemRec.recursoId)
              .executeTakeFirst();
            if (!rec) continue;
            const esPropio =
              Boolean(usuarioAutenticado.cuadranteId) &&
              rec.cuadrante_id === usuarioAutenticado.cuadranteId;
            if (esPropio && !itemRec.asignacionTemporalId) continue;

            let prestamoValido = null as { id: string } | undefined | null;
            if (usuarioAutenticado.cuadranteId) {
              let qPrestamo = db
                .selectFrom("asignacion_temporal_recurso")
                .select("id")
                .where("recurso_id", "=", itemRec.recursoId)
                .where("cuadrante_destino_id", "=", usuarioAutenticado.cuadranteId)
                .where("estado", "in", ["ACTIVA", "EN_CUADRILLA"]);
              if (itemRec.asignacionTemporalId) {
                qPrestamo = qPrestamo.where("id", "=", itemRec.asignacionTemporalId);
              } else {
                qPrestamo = qPrestamo.where("incidente_id", "=", validacion.data.incidenteId);
              }
              prestamoValido = await qPrestamo.executeTakeFirst();
            }
            if (!prestamoValido) {
              await validarPertenenciaCuadrante(
                usuarioAutenticado,
                rec.cuadrante_id ?? null,
                "el recurso adicional",
                {
                  ruta: "/api/misiones",
                  metodo: "POST",
                  entidadId: itemRec.recursoId,
                }
              );
            }
          }
        }
      }

      const resultado = await asignarCuadrillaMisionService(
        validacion.data,
        usuarioAutenticado.id
      );

      return NextResponse.json(resultado, { status: 201 });
    } else {
      const validacion = CrearMisionVerificacionSchema.safeParse(bodyRaw);
      if (!validacion.success) {
        return NextResponse.json(
          {
            message: "Datos de misión inválidos.",
            errors: validacion.error.issues.map((issue) => ({
              campo: issue.path.join("."),
              mensaje: issue.message,
            })),
          },
          { status: 400 }
        );
      }

      if (esActorRestringidoACuadrante(usuarioAutenticado)) {
        const { db } = await import("@/lib/db");
        const inc = await db
          .selectFrom("incidente")
          .select(["cuadrante_id", "estado"])
          .where("id", "=", validacion.data.incidenteId)
          .executeTakeFirst();
        if (inc) {
          await validarPertenenciaCuadrante(usuarioAutenticado, inc.cuadrante_id ?? null, "el incidente", {
            ruta: "/api/misiones",
            metodo: "POST",
            entidadId: validacion.data.incidenteId,
          });
          if (String(inc.estado).toUpperCase() === "REPORTADO") {
            throw new ForbiddenError(
              "No puede despachar patrullas a un incidente aún no derivado por el Encargado de Operaciones."
            );
          }
        }
        const pat = await db
          .selectFrom("patrulla_verificadora")
          .select("cuadrante_id")
          .where("id", "=", validacion.data.patrullaId)
          .executeTakeFirst();
        if (pat) {
          await validarPertenenciaCuadrante(usuarioAutenticado, pat.cuadrante_id ?? null, "la patrulla verificadora", {
            ruta: "/api/misiones",
            metodo: "POST",
            entidadId: validacion.data.patrullaId,
          });
        }
      }

      const resultado = await asignarPatrullaVerificacionService(
        validacion.data,
        usuarioAutenticado.id
      );

      return NextResponse.json(resultado, { status: 201 });
    }
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: error.message }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ message: error.message }, { status: 403 });
    }
    if (error instanceof NotFoundError) {
      return NextResponse.json({ message: error.message }, { status: 404 });
    }
    if (error instanceof ConflictError) {
      if (error.codigo) {
        return NextResponse.json(
          {
            statusCode: 409,
            error: "Conflict",
            codigo: error.codigo,
            message: error.message,
            detalles: error.detalles,
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ message: error.message }, { status: 409 });
    }
    if (error instanceof BadRequestError) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }

    console.error("Error en POST /api/misiones:", error);
    return NextResponse.json(
      { message: "Error interno del servidor al procesar la misión." },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { RegistrarEmpleadoSchema } from "@/modules/recursos-y-personal/schemas/registrar-empleado.schema";
import {
  registrarEmpleado,
  RutDuplicadoError,
  EmailDuplicadoError,
  RolNotFoundError,
  CuadranteNotFoundError,
  CuadranteReglaRolError,
} from "@/modules/recursos-y-personal/services/registrar-empleado.service";
import { EstadoOperativoInvalidoError } from "@/modules/recursos-y-personal/estado-operativo";
import { ListarPersonalQuerySchema } from "@/modules/recursos-y-personal/personal-listado.schema";
import { listarPersonalService } from "@/modules/recursos-y-personal/personal-listado.service";
import { rolTienePermisoRepo } from "@/modules/recursos-y-personal/personal-listado.repository";
import { extraerUsuarioId, verificarCrearPersonal, verificarAccesoPersonal } from "@/modules/seguridad/auth.guard";
import { obtenerIpCliente } from "@/lib/security/rate-limit";
import { verificarPermiso } from "@/modules/seguridad/auth.service";
import {
  PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE,
  PERMISO_LEER_ASISTENCIA_SOCIAL,
} from "@/modules/seguridad/permisos.constants";
import { resolverCuadranteObligatorio } from "@/modules/seguridad/alcance-territorial.service";
import { ForbiddenError, UnauthorizedError } from "@/modules/seguridad/errors";

/**
 * GET /api/personal
 *
 * Lista y busca empleados/usuarios para los selectores del frontend.
 * Soporta paginación estándar (page, limit) y filtros:
 * - rolCodigo / rol_codigo: código canónico del rol (ej. ASISTENTE_SOCIAL)
 * - q / busqueda: término de búsqueda (RUT, nombres, apellidos, email)
 * - solo_personal / soloPersonal: 'true' si solo se buscan usuarios con ficha operativa en 'personal'
 * - cuadrante_id / cuadranteId: UUID de cuadrante territorial
 * - rol_id / rolId: UUID de rol
 * - estadoOperativo: estado operativo (disponibilidad actual) del funcionario
 * - incluirInactivos: 'true' para incluir funcionarios dados de baja (activo = false)
 * - ordenar_por / ordenarPor: apellidos | nombres | rut
 * - orden: asc | desc
 *
 * Requiere sesión autenticada con permiso 'personal:leer', 'personal:gestionar' o
 * 'personal:crear' (o rol Administrador).
 *
 * Si se consulta por rol ASISTENTE_SOCIAL, además valida el permiso
 * 'asistencia_social:leer' (H26).
 */
export async function GET(request: NextRequest) {
  try {
    const actor = await verificarAccesoPersonal(request);

    const { searchParams } = new URL(request.url);
    const queryRaw = Object.fromEntries(searchParams.entries());

    const validacion = ListarPersonalQuerySchema.safeParse(queryRaw);
    if (!validacion.success) {
      return NextResponse.json(
        {
          message: "Parámetros de consulta inválidos",
          errors: validacion.error.issues.map((i) => ({
            campo: i.path.join("."),
            mensaje: i.message,
          })),
        },
        { status: 400 }
      );
    }

    const rolId = validacion.data.rolId ?? validacion.data.rol_id;
    const rolCodigo = validacion.data.rolCodigo ?? validacion.data.rol_codigo;
    const permisosSolicitados = (validacion.data.permiso ?? "")
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    const consultaAsistenciaSocial =
      permisosSolicitados.includes(PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE) ||
      (Boolean(rolId || rolCodigo) &&
        (await rolTienePermisoRepo({
          rolId,
          rolCodigo,
          permisoCodigo: PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE,
        })));
    if (consultaAsistenciaSocial) {
      const usuarioId = await extraerUsuarioId(request);

      if (!usuarioId) {
        return NextResponse.json(
          { message: "Se requiere autenticación válida (Bearer Token o cookie de sesión)." },
          { status: 401 }
        );
      }

      await verificarPermiso(usuarioId, PERMISO_LEER_ASISTENCIA_SOCIAL);
    }

    const cuadranteSolicitado =
      validacion.data.cuadranteId ?? validacion.data.cuadrante_id;
    const cuadranteEfectivo = await resolverCuadranteObligatorio(
      actor,
      cuadranteSolicitado,
      { ruta: "/api/personal", metodo: "GET" }
    );

    const resultado = await listarPersonalService({
      ...validacion.data,
      ...(cuadranteEfectivo
        ? { cuadranteId: cuadranteEfectivo, cuadrante_id: cuadranteEfectivo }
        : {}),
    });
    return NextResponse.json(resultado, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message, message: error.message }, { status: 401 });
    }

    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message, message: error.message }, { status: 403 });
    }

    console.error("Error al listar empleados:", error);
    return NextResponse.json(
      { error: "Error interno al obtener lista de empleados", message: "Error interno al obtener lista de empleados" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/personal
 *
 * Registra a un nuevo funcionario o empleado municipal en el sistema SGRAI (HU-10).
 * Persiste transaccionalmente en la tabla 'usuario' y opcionalmente en 'personal'
 * si desempeña labores operativas de terreno. Genera log de auditoría en 'log_cambios_usuarios'.
 *
 * Requiere sesión autenticada con perfil 'Administrador' (Bearer JWT).
 */
export async function POST(request: NextRequest) {
  try {
    const admin = await verificarCrearPersonal(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Cuerpo de solicitud inválido o JSON mal formado" },
        { status: 400 }
      );
    }

    const datosValidados = RegistrarEmpleadoSchema.parse(body);

    const empleadoCreado = await registrarEmpleado(datosValidados, admin.id, {
      ip: obtenerIpCliente(request),
      userAgent: request.headers.get("user-agent"),
    });

    return NextResponse.json(
      {
        mensaje: "Funcionario registrado exitosamente",
        data: empleadoCreado,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: "Datos de entrada inválidos",
          detalles: error.issues.map((i) => ({
            campo: i.path.join("."),
            mensaje: i.message,
          })),
        },
        { status: 422 }
      );
    }

    if (error instanceof RutDuplicadoError || error instanceof EmailDuplicadoError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }

    if (
      error instanceof RolNotFoundError ||
      error instanceof CuadranteNotFoundError ||
      error instanceof CuadranteReglaRolError
    ) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (error instanceof EstadoOperativoInvalidoError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }

    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }

    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }

    console.error("Error no controlado al registrar funcionario:", error);
    return NextResponse.json(
      { error: "Error interno del servidor al procesar el registro del funcionario" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exigirUsuarioId } from "@/modules/seguridad/auth.guard";
import { UnauthorizedError } from "@/modules/seguridad/errors";
import {
  esRolAdministrador,
  evaluarCapacidadesTerreno,
} from "@/modules/seguridad/permisos.constants";

/**
 * GET /api/catalogos
 *
 * Entrega los catálogos de referencia (roles, cuadrantes, especialidades y cargos).
 * Requiere autenticación JWT válida.
 */
export async function GET(request: NextRequest) {
  try {
    await exigirUsuarioId(request);

    const rolesRaw = await db
      .selectFrom("roles")
      .select(["id", "codigo", "nombre", "es_global as esGlobal"])
      .where("activo", "=", true)
      .orderBy("nombre", "asc")
      .execute();

    const rolPermisosRows = await db
      .selectFrom("rol_permiso")
      .innerJoin("permiso", "permiso.id", "rol_permiso.permiso_id")
      .select(["rol_permiso.rol_id", "permiso.codigo"])
      .execute();

    const permisosPorRol = new Map<string, string[]>();
    for (const row of rolPermisosRows) {
      const lista = permisosPorRol.get(row.rol_id) ?? [];
      lista.push(row.codigo);
      permisosPorRol.set(row.rol_id, lista);
    }

    const roles = rolesRaw.map((r) => {
      const esAdmin = esRolAdministrador(r.codigo, r.nombre);
      const permisos = permisosPorRol.get(r.id) ?? [];
      const capacidades = evaluarCapacidadesTerreno(permisos, esAdmin);
      return {
        ...r,
        esTerreno: capacidades.esFichaTerreno,
        puedeAccederTerreno: capacidades.puedeAccederTerreno,
      };
    });

    const cuadrantes = await db
      .selectFrom("cuadrantes")
      .select(["id", "codigo", "nombre", "color", "textura"])
      .where("activo", "=", true)
      .orderBy("nombre", "asc")
      .execute();

    const especialidades = await db
      .selectFrom("personal")
      .select("especialidad")
      .distinct()
      .where("especialidad", "is not", null)
      .where("especialidad", "!=", "")
      .orderBy("especialidad", "asc")
      .execute();

    const cargos = await db
      .selectFrom("personal")
      .select("cargo")
      .distinct()
      .where("cargo", "is not", null)
      .where("cargo", "!=", "")
      .orderBy("cargo", "asc")
      .execute();

    return NextResponse.json({
      data: {
        roles,
        cuadrantes,
        especialidades: especialidades.map((e) => e.especialidad!),
        cargos: cargos.map((c) => c.cargo!),
      },
    });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    console.error("Error al obtener catálogos:", error);
    return NextResponse.json(
      { error: "Error interno al cargar catálogos" },
      { status: 500 }
    );
  }
}

import { seguridadService } from "@/modules/seguridad/service";
import {
  PERMISO_CREAR_RECURSO,
  PERMISO_LEER_RECURSO,
  PERMISO_EDITAR_RECURSO,
  PERMISO_ELIMINAR_CUADRILLA,
  PERMISO_CREAR_CUADRILLA,
  PERMISO_EDITAR_CUADRILLA,
  PERMISO_LEER_CUADRILLA,
} from "@/modules/seguridad/permisos.constants";
import {
  resolverCuadranteObligatorio,
  validarPertenenciaCuadrante,
} from "@/modules/seguridad/alcance-territorial.service";
import {
  BadRequestError,
  NotFoundError,
  ConflictError,
} from "@/modules/seguridad/errors";
import {
  emitirCuadrillaCreada,
  emitirCuadrillaActualizada,
  emitirCuadrillaDesactivada,
} from "@/lib/socket";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import {
  buscarCuadrillaPorNombre,
  obtenerCuadrillaPorIdParaEdicion,
  obtenerCuadrillaDetalleUnitario,
  listarCuadrillasPaginadas,
  insertarCuadrillaConDelegado,
  verificarMisionesActivasCuadrilla,
  buscarCuadrillaPorNombreExcluyendoId,
  obtenerCuadrantePorId,
  obtenerUsuarioPorId,
  obtenerPersonalParaAsignacion,
  obtenerRecursosParaAsignacion,
  obtenerRecursosIndividualesAsignadosAOtrasCuadrillas,
  verificarDelegadoAsignadoAOtraCuadrilla,
  obtenerTrabajadoresAsignadosAOtrasCuadrillas,
  actualizarCuadrillaConDotacionTransaccional,
  desactivarCuadrillaTransaccional,
} from "./cuadrilla.repository";
import type {
  CrearCuadrillaInput,
  EditarCuadrillaInput,
  ListarCuadrillasQuery,
  CuadrillaResponse,
  ListarCuadrillasResponse,
  DesactivarCuadrillaResponse,
} from "./cuadrilla.schema";

const PERMISOS_LECTURA = [PERMISO_LEER_RECURSO, PERMISO_LEER_CUADRILLA, "recursos:gestionar"];

/**
 * Valida que el funcionario seleccionado como delegado posea el permiso `terreno:cuadrilla:delegable`.
 */
function validarPermisoDelegado(usuario: { puede_ser_delegado?: boolean; rol_codigo?: string | null }): void {
  if (!usuario.puede_ser_delegado) {
    throw new BadRequestError(
      `El funcionario designado como delegado no posee el permiso 'terreno:cuadrilla:delegable' (rol actual: '${usuario.rol_codigo ?? "desconocido"}').`
    );
  }
}

/**
 * Consulta el listado paginado de cuadrillas operativas aplicando filtros y control RBAC.
 */
export async function listarCuadrillas(
  query: ListarCuadrillasQuery,
  usuarioId: string | null | undefined
): Promise<ListarCuadrillasResponse> {
  // 1. Validar autorización RBAC (requiere recursos:leer, recursos:gestionar o Administrador)
  const actor = await seguridadService.validarAccesoAdministrador(usuarioId, PERMISOS_LECTURA);

  // 2. Normalizar parámetros de paginación y filtros (imponer cuadrante si es rol territorial)
  const pagina = query.pagina ?? query.page ?? 1;
  const limite = query.limite ?? query.limit ?? 10;
  const busqueda = query.busqueda ?? query.q;
  const cuadranteId = await resolverCuadranteObligatorio(actor, query.cuadranteId, {
    ruta: "/api/cuadrillas",
    metodo: "GET",
  });
  const estado = query.estado;

  // 3. Ejecutar consulta en repositorio
  const { cuadrillas, total } = await listarCuadrillasPaginadas({
    pagina,
    limite,
    busqueda,
    cuadranteId,
    estado,
    activo: query.activo,
    incluirInactivas: query.incluir_inactivas ?? query.incluirInactivas,
    ordenarPor: query.ordenarPor,
    orden: query.orden,
  });

  const totalPages = total > 0 ? Math.ceil(total / limite) : 0;
  const paginasTotales = Math.ceil(total / limite) || 1;

  // 4. Mapear datos al contrato de respuesta
  const data = cuadrillas.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    estado: c.estado,
    cuadrante: c.cuadrante_id
      ? {
          id: c.cuadrante_id,
          nombre: c.cuadrante_nombre ?? "Cuadrante General",
          codigo: c.cuadrante_codigo ?? null,
        }
      : c.cuadrante_nombre
      ? {
          id: null,
          nombre: c.cuadrante_nombre,
          codigo: c.cuadrante_codigo ?? null,
        }
      : null,
    delegado: c.delegado_id
      ? {
          id: c.delegado_id,
          nombre: c.delegado_nombre ?? "Delegado Operativo",
          email: c.delegado_email ?? "delegado@valdivia.cl",
          rut: c.delegado_rut ?? null,
        }
      : c.delegado_nombre
      ? {
          id: null,
          nombre: c.delegado_nombre,
          email: c.delegado_email ?? "",
          rut: c.delegado_rut ?? null,
        }
      : null,
    recursos: c.recursos.map((r) => ({
      id: r.id,
      recursoId: r.recurso_id,
      nombre: r.nombre,
      cantidadAsignada: r.cantidad_asignada,
      esIndividual: r.es_individual,
      descripcion: r.descripcion ?? null,
      detalles: r.detalles ?? null,
      especificaciones: r.detalles ?? null,
    })),
    trabajadores: c.trabajadores.map((t) => ({
      id: t.id,
      personalId: t.personal_id,
      usuarioId: t.usuario_id,
      nombre: t.nombre,
      rut: t.rut,
      cargo: t.cargo,
      especialidad: t.especialidad,
      telefono: t.telefono ?? null,
      asignadoEn:
        t.asignado_en instanceof Date
          ? t.asignado_en.toISOString()
          : String(t.asignado_en),
    })),
    totalRecursos: c.recursos.length,
    totalTrabajadores: c.trabajadores.length,
    activo: c.activo !== undefined ? c.activo : c.eliminado_en == null,
    creadoEn:
      c.creado_en instanceof Date ? c.creado_en.toISOString() : String(c.creado_en),
    eliminadoEn:
      c.eliminado_en instanceof Date
        ? c.eliminado_en.toISOString()
        : c.eliminado_en
        ? String(c.eliminado_en)
        : null,
    actualizadoEn:
      c.actualizado_en instanceof Date
        ? c.actualizado_en.toISOString()
        : c.actualizado_en
        ? String(c.actualizado_en)
        : null,
  }));

  return {
    message: "Listado de cuadrillas obtenido exitosamente",
    data,
    meta: {
      total,
      pagina,
      limite,
      paginasTotales,
      page: pagina,
      limit: limite,
      totalPages,
      hasNext: pagina < totalPages,
      hasPrev: pagina > 1,
    },
  };
}

/**
 * Consulta el detalle unitario consolidado de una cuadrilla por su UUID.
 */
export async function obtenerCuadrillaPorId(
  id: string,
  usuarioId: string | null | undefined
): Promise<CuadrillaResponse> {
  // 1. Validar autorización RBAC (requiere recursos:leer o Administrador)
  const actor = await seguridadService.validarAccesoAdministrador(usuarioId, PERMISOS_LECTURA);

  // 2. Obtener cuadrilla consolidada
  const cuadrilla = await obtenerCuadrillaDetalleUnitario(id);
  if (!cuadrilla) {
    throw new NotFoundError("La cuadrilla operativa especificada no existe.");
  }

  await validarPertenenciaCuadrante(actor, cuadrilla.cuadrante_id ?? null, "la cuadrilla", {
    ruta: `/api/cuadrillas/${id}`,
    metodo: "GET",
    entidadId: id,
  });

  // 3. Mapear a contrato estructurado de respuesta
  return {
    id: cuadrilla.id,
    nombre: cuadrilla.nombre,
    estado: cuadrilla.estado,
    activo: cuadrilla.activo !== undefined ? cuadrilla.activo : cuadrilla.eliminado_en == null,
    cuadrante: cuadrilla.cuadrante_id
      ? {
          id: cuadrilla.cuadrante_id,
          nombre: cuadrilla.cuadrante_nombre ?? "Cuadrante General",
          codigo: cuadrilla.cuadrante_codigo ?? null,
        }
      : cuadrilla.cuadrante_nombre
      ? {
          id: null,
          nombre: cuadrilla.cuadrante_nombre,
          codigo: cuadrilla.cuadrante_codigo ?? null,
        }
      : null,
    delegado: cuadrilla.delegado_id
      ? {
          id: cuadrilla.delegado_id,
          nombre: cuadrilla.delegado_nombre ?? "Delegado Operativo",
          email: cuadrilla.delegado_email ?? "delegado@valdivia.cl",
          rut: cuadrilla.delegado_rut ?? null,
        }
      : cuadrilla.delegado_nombre
      ? {
          id: null,
          nombre: cuadrilla.delegado_nombre,
          email: cuadrilla.delegado_email ?? "",
          rut: cuadrilla.delegado_rut ?? null,
        }
      : null,
    recursos: cuadrilla.recursos.map((r) => ({
      id: r.id,
      recursoId: r.recurso_id,
      nombre: r.nombre,
      cantidadAsignada: r.cantidad_asignada,
      esIndividual: r.es_individual,
      descripcion: r.descripcion ?? null,
      detalles: r.detalles ?? null,
      especificaciones: r.detalles ?? null,
    })),
    trabajadores: cuadrilla.trabajadores.map((t) => ({
      id: t.id,
      personalId: t.personal_id,
      usuarioId: t.usuario_id,
      nombre: t.nombre,
      rut: t.rut,
      cargo: t.cargo,
      especialidad: t.especialidad,
      telefono: t.telefono ?? null,
      asignadoEn:
        t.asignado_en instanceof Date
          ? t.asignado_en.toISOString()
          : String(t.asignado_en),
    })),
    totalRecursos: cuadrilla.recursos.length,
    totalTrabajadores: cuadrilla.trabajadores.length,
    misionActiva: cuadrilla.mision_activa
      ? {
          id: cuadrilla.mision_activa.id,
          codigo: cuadrilla.mision_activa.codigo,
          titulo: cuadrilla.mision_activa.titulo,
          tipoMision: cuadrilla.mision_activa.tipo_mision,
          estado: cuadrilla.mision_activa.estado,
          fechaDespacho:
            cuadrilla.mision_activa.fecha_despacho instanceof Date
              ? cuadrilla.mision_activa.fecha_despacho.toISOString()
              : cuadrilla.mision_activa.fecha_despacho
              ? String(cuadrilla.mision_activa.fecha_despacho)
              : null,
          tiempoTranscurridoMinutos: cuadrilla.mision_activa.fecha_despacho
            ? Math.max(
                0,
                Math.floor(
                  (Date.now() -
                    new Date(cuadrilla.mision_activa.fecha_despacho).getTime()) /
                    (1000 * 60)
                )
              )
            : null,
          incidente: cuadrilla.mision_activa.incidente
            ? {
                id: cuadrilla.mision_activa.incidente.id,
                codigo: cuadrilla.mision_activa.incidente.codigo,
                tipo: cuadrilla.mision_activa.incidente.tipo ?? null,
                direccion: cuadrilla.mision_activa.incidente.direccion ?? null,
                latitud: cuadrilla.mision_activa.incidente.latitud ?? null,
                longitud: cuadrilla.mision_activa.incidente.longitud ?? null,
              }
            : null,
        }
      : null,
    creadoEn:
      cuadrilla.creado_en instanceof Date
        ? cuadrilla.creado_en.toISOString()
        : String(cuadrilla.creado_en),
    actualizadoEn:
      cuadrilla.actualizado_en instanceof Date
        ? cuadrilla.actualizado_en.toISOString()
        : cuadrilla.actualizado_en
        ? String(cuadrilla.actualizado_en)
        : null,
    actualizadoPorId: cuadrilla.actualizado_por_id,
    creadoPorId: cuadrilla.creado_por_id,
    eliminadoEn:
      cuadrilla.eliminado_en instanceof Date
        ? cuadrilla.eliminado_en.toISOString()
        : cuadrilla.eliminado_en
        ? String(cuadrilla.eliminado_en)
        : null,
    eliminadoPorId: cuadrilla.eliminado_por_id ?? null,
  };
}

/**
 * Servicio para registrar una nueva cuadrilla operativa en el sistema (H79).
 */
export async function crearCuadrilla(
  input: CrearCuadrillaInput,
  usuarioId: string | null | undefined
): Promise<CuadrillaResponse> {
  // 1. Validar autorización RBAC (requiere permiso recursos:crear o Administrador)
  const usuarioAutenticado = await seguridadService.validarAccesoAdministrador(
    usuarioId,
    [PERMISO_CREAR_RECURSO, PERMISO_CREAR_CUADRILLA]
  );

  await validarPertenenciaCuadrante(
    usuarioAutenticado,
    input.cuadranteId,
    "el cuadrante para crear cuadrillas",
    { ruta: "/api/cuadrillas", metodo: "POST" }
  );

  // 2. Validar unicidad de nombre (insensible a mayúsculas y espacios superfluos)
  const cuadrillaDuplicada = await buscarCuadrillaPorNombre(input.nombre);
  if (cuadrillaDuplicada) {
    throw new ConflictError("Ya existe una cuadrilla operativa con el nombre ingresado.");
  }

  // 3. Validar existencia y vigencia de la cuadrante base
  const cuadrante = await obtenerCuadrantePorId(input.cuadranteId);
  if (!cuadrante) {
    throw new NotFoundError("El cuadrante municipal especificado no existe.");
  }
  if (cuadrante.activo === false) {
    throw new BadRequestError("El cuadrante municipal seleccionado se encuentra inactivo.");
  }

  // 4. Validar existencia y vigencia del usuario delegado
  const usuarioDelegado = await obtenerUsuarioPorId(input.usuarioDelegadoId);
  if (!usuarioDelegado) {
    throw new NotFoundError("El usuario designado como delegado de cuadrilla no existe.");
  }
  if (usuarioDelegado.activo === false) {
    throw new BadRequestError("El usuario designado como delegado de cuadrilla se encuentra inactivo.");
  }
  validarPermisoDelegado(usuarioDelegado);

  // 4.1. Regla ICS: el delegado no puede liderar ni integrar otra cuadrilla operativa activa
  const estadoDelegadoAlCrear = await verificarDelegadoAsignadoAOtraCuadrilla(
    input.usuarioDelegadoId,
    null
  );
  if (estadoDelegadoAlCrear.asignado) {
    throw new ConflictError(
      `El usuario designado como Delegado ya se encuentra asignado a otra cuadrilla operativa activa ('${estadoDelegadoAlCrear.cuadrillaNombre}').`
    );
  }

  // 5. Insertar cuadrilla y actualizar token_version del delegado atómicamente (sin mutar rol_id)
  const resultado = await insertarCuadrillaConDelegado({
    nombre: input.nombre,
    cuadranteId: input.cuadranteId,
    usuarioDelegadoId: input.usuarioDelegadoId,
    creadoPorId: usuarioAutenticado.id,
  });

  // 7. Mapear a la respuesta estructurada de dominio
  const respuesta: CuadrillaResponse = {
    id: resultado.id,
    nombre: resultado.nombre,
    estado: resultado.estado,
    cuadrante: resultado.cuadrante_id
      ? {
          id: resultado.cuadrante_id,
          nombre: resultado.cuadrante_nombre || "Cuadrante",
          codigo: resultado.cuadrante_codigo ?? null,
        }
      : null,
    delegado: {
      id: resultado.delegado_id || "00000000-0000-4000-8000-000000000005",
      nombre: resultado.delegado_nombre || "Delegado Operativo",
      email: resultado.delegado_email || "delegado@valdivia.cl",
      rut: resultado.delegado_rut ?? null,
    },
    recursos: [],
    trabajadores: [],
    totalRecursos: 0,
    totalTrabajadores: 0,
    misionActiva: null,
    creadoEn:
      resultado.creado_en instanceof Date
        ? resultado.creado_en.toISOString()
        : String(resultado.creado_en),
    actualizadoEn: null,
    creadoPorId: resultado.creado_por_id,
    actualizadoPorId: null,
  };

  // 8. Emitir evento WebSocket para sincronización en tiempo real
  try {
    emitirCuadrillaCreada(respuesta);
  } catch (error) {
    console.error("Error al emitir evento Socket.io cuadrilla:creada:", error);
  }

  await registrarAuditoriaSeguridad({
    evento: "CUADRILLA_CREADA",
    severidad: "INFO",
    modulo: "UNIDADES",
    accion: "CREAR",
    entidadTipo: "cuadrilla",
    entidadId: respuesta.id,
    entidadNombre: respuesta.nombre,
    resumen: `Cuadrilla operativa '${respuesta.nombre}' creada`,
    usuarioId: usuarioId ?? null,
    ruta: "/api/cuadrillas",
    metodo: "POST",
    codigoHttp: 201,
    detalle: {
      id: respuesta.id,
      nombre: respuesta.nombre,
      cuadranteId: respuesta.cuadrante?.id ?? null,
    },
  });

  return respuesta;
}

/**
 * Servicio para modificar datos, reasignar delegado y ajustar dotación de una cuadrilla (H81).
 */
export async function editarCuadrilla(
  id: string,
  input: EditarCuadrillaInput,
  usuarioId: string | null | undefined
): Promise<CuadrillaResponse> {
  // 1. Validar autorización RBAC (requiere permiso recursos:editar o Administrador)
  const usuarioAutenticado = await seguridadService.validarAccesoAdministrador(
    usuarioId,
    [PERMISO_EDITAR_RECURSO, PERMISO_EDITAR_CUADRILLA]
  );

  // 2. Obtener cuadrilla actual y validar existencia
  const cuadrillaActual = await obtenerCuadrillaPorIdParaEdicion(id);
  if (!cuadrillaActual) {
    throw new NotFoundError("La cuadrilla operativa especificada no existe.");
  }

  await validarPertenenciaCuadrante(
    usuarioAutenticado,
    cuadrillaActual.cuadrante_id ?? null,
    "la cuadrilla",
    { ruta: `/api/cuadrillas/${id}`, metodo: "PATCH", entidadId: id }
  );
  if (input.cuadranteId) {
    await validarPertenenciaCuadrante(
      usuarioAutenticado,
      input.cuadranteId,
      "el cuadrante destino",
      { ruta: `/api/cuadrillas/${id}`, metodo: "PATCH", entidadId: id }
    );
  }

  // 3. Regla de negocio crítica: Bloquear modificación si se encuentra EN_MISION, EN_TRANSITO o EN_OPERACION (409 Conflict)
  const estadoCuadrilla = String(cuadrillaActual.estado);
  if (
    estadoCuadrilla === "EN_MISION" ||
    estadoCuadrilla === "EN_TRANSITO" ||
    estadoCuadrilla === "EN_OPERACION"
  ) {
    throw new ConflictError(
      "No es posible modificar los datos ni la dotación de una cuadrilla que se encuentra actualmente en misión activa en terreno."
    );
  }

  // Comprobar misiones activas asociadas (doble capa de integridad operativa)
  const tieneMisionesActivas = await verificarMisionesActivasCuadrilla(id);
  if (tieneMisionesActivas) {
    throw new ConflictError(
      "No es posible modificar los datos ni la dotación de una cuadrilla que se encuentra actualmente en misión activa en terreno."
    );
  }

  // 4. Validar unicidad de nombre si fue modificado (insensible a mayúsculas y espacios)
  const nombreLimpio = input.nombre.trim();
  if (nombreLimpio.toLowerCase() !== cuadrillaActual.nombre.trim().toLowerCase()) {
    const cuadrillaDuplicada = await buscarCuadrillaPorNombreExcluyendoId(nombreLimpio, id);
    if (cuadrillaDuplicada) {
      throw new ConflictError("Ya existe otra cuadrilla operativa con el nombre ingresado.");
    }
  }

  // 5. Validar existencia y vigencia de la cuadrante base
  const cuadrante = await obtenerCuadrantePorId(input.cuadranteId);
  if (!cuadrante) {
    throw new NotFoundError("El cuadrante municipal especificado no existe.");
  }
  if (cuadrante.activo === false) {
    throw new BadRequestError("El cuadrante municipal seleccionado se encuentra inactivo.");
  }

  // 6. Validar existencia y vigencia del usuario delegado
  const usuarioDelegado = await obtenerUsuarioPorId(input.usuarioDelegadoId);
  if (!usuarioDelegado) {
    throw new NotFoundError("El usuario designado como delegado de cuadrilla no existe.");
  }
  if (usuarioDelegado.activo === false) {
    throw new BadRequestError("El usuario designado como delegado de cuadrilla se encuentra inactivo.");
  }
  validarPermisoDelegado(usuarioDelegado);

  // 8. Validaciones ICS de Dotación y Personal (BUG-H81-API-03)
  // 8.1 Verificar asignación multicuadrilla del Delegado
  const estadoDelegadoOtra = await verificarDelegadoAsignadoAOtraCuadrilla(input.usuarioDelegadoId, id);
  if (estadoDelegadoOtra.asignado) {
    throw new ConflictError(
      `El usuario designado como Delegado ya se encuentra asignado a otra cuadrilla operativa activa ('${estadoDelegadoOtra.cuadrillaNombre}').`
    );
  }

  // 8.2 Validar trabajadores operativos (personal)
  const personalIds = input.trabajadores.map((t) => t.personalId);
  const setPersonalIds = new Set(personalIds);
  if (setPersonalIds.size !== personalIds.length) {
    throw new BadRequestError("No se puede asignar repetidas veces al mismo funcionario en la cuadrilla.");
  }

  if (personalIds.length > 0) {
    const personalEncontrado = await obtenerPersonalParaAsignacion(personalIds);
    if (personalEncontrado.length !== personalIds.length) {
      const encontradosIds = new Set(personalEncontrado.map((p) => p.id));
      const faltantes = personalIds.filter((pid) => !encontradosIds.has(pid));
      throw new NotFoundError(
        `Uno o más funcionarios operativos no existen: ${faltantes.join(", ")}`
      );
    }

    // Regla ICS: Asignación dual (el delegado no puede figurar en la dotación de operarios bajo su propio mando)
    const delegadoPersonal = personalEncontrado.find((p) => p.usuario_id === input.usuarioDelegadoId);
    if (delegadoPersonal) {
      throw new BadRequestError(
        "El funcionario designado como Delegado no puede formar parte de la dotación de trabajadores de la cuadrilla."
      );
    }

    for (const p of personalEncontrado) {
      if (!p.usuario_activo) {
        throw new BadRequestError(`El funcionario '${p.nombre}' se encuentra inactivo en el sistema.`);
      }
      if (!p.disponible_terreno) {
        throw new BadRequestError(`El funcionario '${p.nombre}' no se encuentra habilitado para labores en terreno.`);
      }
      if (!(p as { puede_integrar_cuadrilla?: boolean }).puede_integrar_cuadrilla) {
        throw new BadRequestError(
          `El funcionario '${p.nombre}' no cuenta con el permiso 'terreno:cuadrilla:asignable' para integrar la dotación de la cuadrilla.`
        );
      }
      if (p.estado_operativo !== "disponible") {
        throw new BadRequestError(
          `El funcionario '${p.nombre}' no se encuentra disponible (estado operativo actual: '${p.estado_operativo}').`
        );
      }
    }

    // Regla ICS: Asignación multicuadrilla de trabajadores
    const trabajadoresEnOtras = await obtenerTrabajadoresAsignadosAOtrasCuadrillas(personalIds, id);
    if (trabajadoresEnOtras.length > 0) {
      throw new ConflictError(
        `El funcionario '${trabajadoresEnOtras[0].nombre}' ya se encuentra asignado a otra cuadrilla operativa activa ('${trabajadoresEnOtras[0].cuadrilla_nombre}').`
      );
    }
  }

  // 9. Validar recursos materiales, vehículos y maquinarias
  const recursoIds = input.recursos.map((r) => r.recursoId);
  const setRecursoIds = new Set(recursoIds);
  if (setRecursoIds.size !== recursoIds.length) {
    throw new BadRequestError("No se puede especificar el mismo recurso en múltiples líneas de la dotación.");
  }

  if (recursoIds.length > 0) {
    const recursosEncontrados = await obtenerRecursosParaAsignacion(recursoIds);
    if (recursosEncontrados.length !== recursoIds.length) {
      const encontradosIds = new Set(recursosEncontrados.map((r) => r.id));
      const faltantes = recursoIds.filter((rid) => !encontradosIds.has(rid));
      throw new NotFoundError(
        `Uno o más recursos logísticos solicitados no existen en el inventario: ${faltantes.join(", ")}`
      );
    }

    const mapaRecursosEncontrados = new Map(recursosEncontrados.map((r) => [r.id, r]));

    for (const item of input.recursos) {
      const recurso = mapaRecursosEncontrados.get(item.recursoId);
      if (!recurso) continue;

      if (recurso.estado !== "DISPONIBLE") {
        throw new BadRequestError(
          `El recurso '${recurso.nombre}' no se encuentra en estado DISPONIBLE (estado actual: ${recurso.estado}).`
        );
      }

      if (recurso.es_individual && item.cantidad > 1) {
        throw new BadRequestError(
          `El recurso individual o vehículo '${recurso.nombre}' solo admite una cantidad asignada de 1 unidad.`
        );
      }

      const enUso = Number(recurso.cantidad_en_uso ?? 0);
      const disponible = Number(recurso.cantidad_inventario) - enUso;

      if (item.cantidad > disponible) {
        throw new BadRequestError(
          `Stock insuficiente para el recurso '${recurso.nombre}' (solicitado: ${item.cantidad}, disponible en bodega: ${disponible}).`
        );
      }
    }

    // Verificar si algún recurso individual ya está asignado a otra cuadrilla activa
    const colisionesIndividuales = await obtenerRecursosIndividualesAsignadosAOtrasCuadrillas(
      recursoIds,
      id
    );

    if (colisionesIndividuales.length > 0) {
      throw new ConflictError(
        "El recurso individual ya se encuentra asignado a otra cuadrilla operativa."
      );
    }
  }

  // 10. Persistencia atómica de datos y dotación en Kysely
  const resultado = await actualizarCuadrillaConDotacionTransaccional({
    id,
    nombre: nombreLimpio,
    cuadranteId: input.cuadranteId,
    usuarioDelegadoId: input.usuarioDelegadoId,
    delegadoAnteriorId: cuadrillaActual.usuario_delegado_id,
    actualizadoPorId: usuarioAutenticado.id,
    recursos: input.recursos.map((r) => ({
      recursoId: r.recursoId,
      cantidad: r.cantidad,
    })),
    trabajadores: input.trabajadores.map((t) => ({
      personalId: t.personalId,
    })),
  });

  // 11. Mapear a formato estandarizado de respuesta
  const respuesta: CuadrillaResponse = {
    id: resultado.id,
    nombre: resultado.nombre,
    estado: resultado.estado,
    cuadrante: resultado.cuadrante_id
      ? {
          id: resultado.cuadrante_id,
          nombre: resultado.cuadrante_nombre || "Cuadrante",
          codigo: resultado.cuadrante_codigo ?? null,
        }
      : null,
    delegado: {
      id: resultado.delegado_id || "00000000-0000-4000-8000-000000000005",
      nombre: resultado.delegado_nombre || "Delegado Operativo",
      email: resultado.delegado_email || "delegado@valdivia.cl",
      rut: resultado.delegado_rut ?? null,
    },
    recursos: resultado.recursos.map((r) => ({
      id: r.id,
      recursoId: r.recurso_id,
      nombre: r.nombre,
      cantidadAsignada: r.cantidad_asignada,
      esIndividual: r.es_individual,
      descripcion: r.descripcion ?? null,
      detalles: r.detalles ?? null,
      especificaciones: r.detalles ?? null,
    })),
    trabajadores: resultado.trabajadores.map((t) => ({
      id: t.id,
      personalId: t.personal_id,
      usuarioId: t.usuario_id,
      nombre: t.nombre,
      rut: t.rut,
      cargo: t.cargo,
      especialidad: t.especialidad,
      telefono: t.telefono ?? null,
      asignadoEn:
        t.asignado_en instanceof Date
          ? t.asignado_en.toISOString()
          : String(t.asignado_en),
    })),
    totalRecursos: resultado.recursos.length,
    totalTrabajadores: resultado.trabajadores.length,
    misionActiva: null,
    creadoEn:
      resultado.creado_en instanceof Date
        ? resultado.creado_en.toISOString()
        : String(resultado.creado_en),
    actualizadoEn:
      resultado.actualizado_en instanceof Date
        ? resultado.actualizado_en.toISOString()
        : resultado.actualizado_en
        ? String(resultado.actualizado_en)
        : null,
    actualizadoPorId: resultado.actualizado_por_id,
    creadoPorId: resultado.creado_por_id,
  };

  // 12. Emitir evento WebSocket en tiempo real
  try {
    emitirCuadrillaActualizada(respuesta);
  } catch (error) {
    console.error("Error al emitir evento Socket.io cuadrilla:actualizada:", error);
  }

  await registrarAuditoriaSeguridad({
    evento: "CUADRILLA_ACTUALIZADA",
    severidad: "INFO",
    modulo: "UNIDADES",
    accion: "ACTUALIZAR",
    entidadTipo: "cuadrilla",
    entidadId: respuesta.id,
    entidadNombre: respuesta.nombre,
    resumen: `Cuadrilla operativa '${respuesta.nombre}' actualizada`,
    usuarioId: usuarioId ?? null,
    ruta: `/api/cuadrillas/${id}`,
    metodo: "PATCH",
    codigoHttp: 200,
    detalle: {
      id: respuesta.id,
      nombre: respuesta.nombre,
      estado: respuesta.estado,
    },
  });

  return respuesta;
}

/**
 * Desactiva mediante baja lógica una cuadrilla operativa liberando su dotación de recursos y brigadistas (H82).
 * 
 * Reglas de negocio:
 * 1. Requiere permiso específico 'cuadrillas:eliminar' o rol Administrador.
 * 2. Verifica la existencia de la cuadrilla y que se encuentre activa.
 * 3. Si posee misiones en estado PLANIFICADA, DESPACHADA o EN_CURSO, rechaza con 409 Conflict.
 * 4. Si se encuentra actualmente en estado EN_MISION, rechaza con 409 Conflict.
 * 5. Ejecuta baja lógica (activo = false, eliminado_en = CURRENT_TIMESTAMP), desvincula dotación histórica
 *    y revierte el rol del delegado a BRIGADISTA si no lidera otra cuadrilla activa.
 * 6. Emite evento en tiempo real cuadrilla:desactivada vía Socket.io.
 */
export async function desactivarCuadrilla(
  id: string,
  usuarioId: string | null | undefined
): Promise<DesactivarCuadrillaResponse> {
  // 1. Validar autorización RBAC (requiere permiso cuadrillas:eliminar o Administrador)
  const usuarioAutenticado = await seguridadService.validarAccesoAdministrador(
    usuarioId,
    [PERMISO_ELIMINAR_CUADRILLA]
  );

  // 2. Obtener cuadrilla actual y validar existencia
  const cuadrillaActual = await obtenerCuadrillaPorIdParaEdicion(id);
  if (!cuadrillaActual) {
    throw new NotFoundError("La cuadrilla operativa especificada no existe o ya fue desactivada.");
  }

  await validarPertenenciaCuadrante(
    usuarioAutenticado,
    cuadrillaActual.cuadrante_id ?? null,
    "la cuadrilla",
    { ruta: `/api/cuadrillas/${id}`, metodo: "DELETE", entidadId: id }
  );

  // 3. Regla crítica de negocio: Bloquear si se encuentra EN_MISION o tiene misiones activas (409 Conflict)
  const estadoCuadrilla = String(cuadrillaActual.estado);
  if (
    estadoCuadrilla === "EN_MISION" ||
    estadoCuadrilla === "EN_TRANSITO" ||
    estadoCuadrilla === "EN_OPERACION"
  ) {
    throw new ConflictError(
      "No es posible desactivar una cuadrilla que se encuentra actualmente en misión activa en terreno."
    );
  }

  const tieneMisionesActivas = await verificarMisionesActivasCuadrilla(id);
  if (tieneMisionesActivas) {
    throw new ConflictError(
      "No es posible desactivar la cuadrilla porque posee misiones activas en curso (PLANIFICADA, DESPACHADA o EN_CURSO)."
    );
  }

  // 4. Ejecutar desactivación transaccional con desvinculación histórica y bloqueo atómico (BUG-H82-API-05)
  let resultado;
  try {
    resultado = await desactivarCuadrillaTransaccional(
      id,
      usuarioAutenticado.id
    );
  } catch (error: unknown) {
    if (error instanceof ConflictError || error instanceof NotFoundError) {
      throw error;
    }
    const mensaje = error instanceof Error ? error.message : String(error);
    if (mensaje.startsWith("CONFLICT:")) {
      throw new ConflictError(mensaje.replace("CONFLICT:", ""));
    }
    if (mensaje.includes("no existe o ya fue desactivada")) {
      throw new NotFoundError(mensaje);
    }
    throw error;
  }

  // 6. Formatear respuesta de dominio
  const eliminadoEnStr =
    resultado.eliminadoEn instanceof Date
      ? resultado.eliminadoEn.toISOString()
      : String(resultado.eliminadoEn);

  const respuesta: DesactivarCuadrillaResponse = {
    message: "Cuadrilla operativa desactivada exitosamente",
    data: {
      id: resultado.id,
      nombre: resultado.nombre,
      activo: false,
      estado: resultado.estado,
      recursosDesvinculados: resultado.recursosDesvinculados,
      trabajadoresDesvinculados: resultado.trabajadoresDesvinculados,
      delegadoLiberado: resultado.delegadoLiberado,
      eliminadoEn: eliminadoEnStr,
      eliminadoPorId: resultado.eliminadoPorId,
    },
  };

  // 7. Emitir evento WebSocket para actualización en tiempo real
  try {
    emitirCuadrillaDesactivada(respuesta.data);
  } catch (error) {
    console.error("Error al emitir evento Socket.io cuadrilla:desactivada:", error);
  }

  await registrarAuditoriaSeguridad({
    evento: "CUADRILLA_DESACTIVADA",
    severidad: "WARN",
    modulo: "UNIDADES",
    accion: "DESACTIVAR",
    entidadTipo: "cuadrilla",
    entidadId: respuesta.data.id,
    entidadNombre: respuesta.data.nombre,
    resumen: `Cuadrilla operativa '${respuesta.data.nombre}' desactivada`,
    usuarioId: usuarioId ?? null,
    ruta: `/api/cuadrillas/${id}`,
    metodo: "DELETE",
    codigoHttp: 200,
    detalle: {
      id: respuesta.data.id,
      nombre: respuesta.data.nombre,
    },
  });

  return respuesta;
}


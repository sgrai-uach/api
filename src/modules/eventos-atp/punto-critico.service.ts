import { seguridadService } from "@/modules/seguridad/service";
import {
  resolverCuadranteObligatorio,
  validarPertenenciaCuadrante,
} from "@/modules/seguridad/alcance-territorial.service";
import {
  PERMISO_LISTAR_PUNTOS_CRITICOS,
  PERMISO_CREAR_PUNTO_CRITICO,
  PERMISO_EDITAR_PUNTO_CRITICO,
  PERMISO_ELIMINAR_PUNTO_CRITICO,
} from "@/modules/seguridad/permisos.constants";
import {
  NotFoundError,
  BadRequestError,
  ConflictError,
} from "@/modules/seguridad/errors";
import {
  emitirPuntoCriticoCreado,
  emitirPuntoCriticoActualizado,
  emitirPuntoCriticoEliminado,
} from "@/lib/socket";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import {
  listarPuntosCriticosPaginados,
  contarPuntosCriticos,
  obtenerPuntoCriticoPorId,
  obtenerPuntoCriticoDetallePorId,
  obtenerCuadrantePorId,
  determinarPrefijoPuntoCritico,
  generarSiguienteCodigoPuntoCritico,
  insertarPuntoCritico,
  verificarCuadranteExiste,
  verificarMisionesActivasPuntoCritico,
  marcarPuntoCriticoEliminado,
  actualizarPuntoCritico,
  type FiltrosListarPuntosCriticos,
  type FilaPuntoCriticoConCuadrante,
  type DatosCrearPuntoCritico,
  type DatosActualizarPuntoCritico,
} from "./punto-critico.repository";
import {
  ListarPuntosCriticosInput,
  ListarPuntosCriticosResponse,
  PuntoCriticoItemResponse,
  CrearPuntoCriticoInput,
  CrearPuntoCriticoBodySchema,
  ActualizarPuntoCriticoBody,
  PuntoCriticoDetalleResponse,
  EliminarPuntoCriticoResponse,
} from "./punto-critico.schema";

/**
 * Transforma un registro de la base de datos relacional al formato canónico del frontend.
 */
export function mapearFilaPuntoCritico(
  fila: FilaPuntoCriticoConCuadrante
): PuntoCriticoItemResponse {
  const activo = Boolean(fila.activo);

  return {
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre,
    descripcion: fila.descripcion ?? null,
    tipoRiesgo: fila.tipo_riesgo ?? null,
    prioridad: fila.prioridad || "MEDIA",
    activo,
    estadoTexto: activo ? "Activo" : "Inactivo",
    latitud: Number(fila.latitud),
    longitud: Number(fila.longitud),
    cuadrante: fila.cuadrante_id
      ? {
          id: fila.cuadrante_id,
          codigo: fila.cuadrante_codigo ?? "",
          nombre: fila.cuadrante_nombre ?? "",
        }
      : null,
    creadoEn:
      fila.creado_en instanceof Date
        ? fila.creado_en.toISOString()
        : new Date(fila.creado_en).toISOString(),
  };
}

/**
 * Transforma un registro de la base de datos relacional al formato detallado con auditoría.
 */
export function mapearFilaPuntoCriticoDetalle(
  fila: FilaPuntoCriticoConCuadrante
): PuntoCriticoDetalleResponse {
  const base = mapearFilaPuntoCritico(fila);

  return {
    ...base,
    creadoPorId: fila.creado_por_id ?? null,
    actualizadoEn: fila.actualizado_en
      ? fila.actualizado_en instanceof Date
        ? fila.actualizado_en.toISOString()
        : new Date(fila.actualizado_en).toISOString()
      : null,
    actualizadoPorId: fila.actualizado_por_id ?? null,
  };
}

/**
 * Consulta y entrega el listado paginado de puntos críticos del SGRAI.
 * Valida que el usuario solicitante cuente con perfil de Administrador activo.
 */
export async function listarPuntosCriticos(
  query: ListarPuntosCriticosInput,
  usuarioId?: string | null
): Promise<ListarPuntosCriticosResponse> {
  // 1. Control de Acceso RBAC: Requiere rol Administrador o permiso explícito puntos_criticos:leer
  const actor = await seguridadService.validarAccesoAdministrador(usuarioId, [
    PERMISO_LISTAR_PUNTOS_CRITICOS,
  ]);

  const cuadranteEfectivo = actor
    ? await resolverCuadranteObligatorio(actor, query.cuadranteId, {
        ruta: "/api/puntos-criticos",
        metodo: "GET",
      })
    : query.cuadranteId;

  const pagina = Number(query.pagina ?? 1) || 1;
  const limite = Number(query.limite ?? 10) || 10;

  const activo =
    typeof query.activo === "boolean"
      ? query.activo
      : query.activo === "true"
      ? true
      : query.activo === "false"
      ? false
      : undefined;

  const filtros: FiltrosListarPuntosCriticos = {
    cuadranteId: cuadranteEfectivo,
    activo,
    prioridad: query.prioridad,
    busqueda: query.busqueda,
    ordenarPor: query.ordenarPor,
    orden: query.orden,
  };

  // 2. Consulta paralela de datos y conteo total
  const [filas, total] = await Promise.all([
    listarPuntosCriticosPaginados(filtros, { pagina, limite }),
    contarPuntosCriticos(filtros),
  ]);

  const totalPaginas = limite > 0 ? Math.ceil(total / limite) : 0;
  const data = filas.map(mapearFilaPuntoCritico);

  return {
    data,
    meta: {
      total,
      pagina,
      limite,
      totalPaginas,
    },
  };
}

/**
 * Registra un nuevo punto crítico o sector vulnerable en el sistema (HU-58).
 * - Restringido exclusivamente al perfil Administrador con permiso puntos_criticos:crear.
 * - Genera automáticamente el código correlativo según la cuadrante territorial o general (PC-VAL-001, etc.).
 * - Persiste las coordenadas geográficas con PostGIS (EPSG:4326) y registra la auditoría del creador.
 * - Emite notificación reactiva vía Socket.io para actualización inmediata en mapas interactivos y salas operativas.
 */
export async function crearPuntoCritico(
  input: CrearPuntoCriticoInput,
  usuarioId?: string | null
): Promise<PuntoCriticoDetalleResponse> {
  // 1. Control de Acceso RBAC: Requiere rol Administrador con permiso puntos_criticos:crear
  const usuario = await seguridadService.validarAccesoAdministrador(usuarioId, [
    PERMISO_CREAR_PUNTO_CRITICO,
  ]);

  // Validar y normalizar datos de entrada con el esquema Zod
  const datosValidados = CrearPuntoCriticoBodySchema.parse(input);
  if (usuario) {
    await resolverCuadranteObligatorio(usuario, datosValidados.cuadranteId ?? null, {
      ruta: "/api/puntos-criticos",
      metodo: "POST",
    });
  }

  // 2. Validar existencia de la cuadrante territorial si se proporciona y obtener su código
  let prefijo = "PC-VAL";
  if (datosValidados.cuadranteId) {
    const cuadrante = await obtenerCuadrantePorId(datosValidados.cuadranteId);
    if (!cuadrante) {
      throw new BadRequestError(
        `El cuadrante territorial con ID '${datosValidados.cuadranteId}' no existe en el sistema.`
      );
    }
    prefijo = determinarPrefijoPuntoCritico(cuadrante.codigo);
  }

  // 3. Generar automáticamente código institucional único
  const codigo = await generarSiguienteCodigoPuntoCritico(prefijo);

  // 4. Preparar datos y persistir con PostGIS y auditoría
  const datosParaInsertar: DatosCrearPuntoCritico = {
    codigo,
    nombre: datosValidados.nombre,
    descripcion: datosValidados.descripcion,
    tipoRiesgo: datosValidados.tipoRiesgo,
    prioridad: datosValidados.prioridad,
    cuadranteId: datosValidados.cuadranteId,
    latitud: Number(datosValidados.latitud),
    longitud: Number(datosValidados.longitud),
  };

  const filaGuardada = await insertarPuntoCritico(datosParaInsertar, usuario.id);
  const respuesta = mapearFilaPuntoCriticoDetalle(filaGuardada);

  // 5. Notificar en tiempo real vía Socket.io al módulo cartográfico y salas operativas
  emitirPuntoCriticoCreado(respuesta as unknown as Record<string, unknown>);

  await registrarAuditoriaSeguridad({
    evento: "PUNTO_CRITICO_CREADO",
    severidad: "INFO",
    modulo: "OPERACIONES",
    accion: "CREAR",
    entidadTipo: "punto_critico",
    entidadId: respuesta.id,
    entidadNombre: `${respuesta.codigo} - ${respuesta.nombre}`,
    resumen: `Punto crítico '${respuesta.codigo}' (${respuesta.nombre}) registrado`,
    usuarioId: usuario.id,
    ruta: "/api/puntos-criticos",
    metodo: "POST",
    codigoHttp: 201,
    detalle: {
      id: respuesta.id,
      codigo: respuesta.codigo,
      nombre: respuesta.nombre,
      tipoRiesgo: respuesta.tipoRiesgo,
      prioridad: respuesta.prioridad,
    },
  });

  return respuesta;
}

/**
 * Obtiene el detalle de un punto crítico específico para precarga del formulario de edición.
 */
export async function obtenerDetallePuntoCritico(
  id: string,
  usuarioId?: string | null
): Promise<PuntoCriticoDetalleResponse> {
  // Control de Acceso RBAC: Requiere rol Administrador o permiso de lectura
  const actor = await seguridadService.validarAccesoAdministrador(usuarioId, [
    PERMISO_LISTAR_PUNTOS_CRITICOS,
  ]);

  const fila = await obtenerPuntoCriticoDetallePorId(id);
  if (!fila) {
    throw new NotFoundError(`Punto crítico con ID '${id}' no encontrado.`);
  }

  if (actor) {
    await validarPertenenciaCuadrante(actor, fila.cuadrante_id ?? null, "el punto crítico", {
      ruta: `/api/puntos-criticos/${id}`,
      metodo: "GET",
      entidadId: id,
    });
  }

  return mapearFilaPuntoCriticoDetalle(fila);
}

/**
 * Actualiza las características y coordenadas geográficas de un punto crítico (HU-55).
 * - Permite actualizar ubicación y características en cualquier momento, notificando a la central y patrullas vía Socket.io (Opción A).
 * - Garantiza inmutabilidad del código institucional y preserva el estado de vigencia activo.
 * - Registra auditoría y emite evento en tiempo real vía Socket.io para actualización cartográfica inmediata.
 */
export async function editarPuntoCritico(
  id: string,
  input: ActualizarPuntoCriticoBody,
  usuarioId?: string | null
): Promise<PuntoCriticoDetalleResponse> {
  // 1. Control de Acceso RBAC: Requiere rol Administrador con permiso puntos_criticos:editar
  const usuario = await seguridadService.validarAccesoAdministrador(usuarioId, [
    PERMISO_EDITAR_PUNTO_CRITICO,
  ]);

  // 2. Verificar existencia del punto crítico
  const puntoExistente = await obtenerPuntoCriticoDetallePorId(id);
  if (!puntoExistente) {
    throw new NotFoundError(`Punto crítico con ID '${id}' no encontrado.`);
  }

  if (usuario) {
    await validarPertenenciaCuadrante(usuario, puntoExistente.cuadrante_id ?? null, "el punto crítico", {
      ruta: `/api/puntos-criticos/${id}`,
      metodo: "PATCH",
      entidadId: id,
    });
    if (input.cuadranteId) {
      await resolverCuadranteObligatorio(usuario, input.cuadranteId, {
        ruta: `/api/puntos-criticos/${id}`,
        metodo: "PATCH",
      });
    }
  }

  // 3. Validar estado operativo (no se permite editar puntos inactivos)
  if (!puntoExistente.activo) {
    throw new ConflictError(
      `No es posible editar el punto crítico '${puntoExistente.nombre}' porque se encuentra desactivado del sistema.`
    );
  }

  // 4. Validar existencia de la cuadrante territorial si se proporciona
  if (input.cuadranteId) {
    const existeCuadrante = await verificarCuadranteExiste(input.cuadranteId);
    if (!existeCuadrante) {
      throw new BadRequestError(
        `El cuadrante territorial con ID '${input.cuadranteId}' no existe en el sistema.`
      );
    }
  }

  // 5. Preparar datos y actualizar en BD con PostGIS ST_SetSRID y auditoría (Opción A)
  const datosParaActualizar: DatosActualizarPuntoCritico = {
    nombre: input.nombre,
    descripcion: input.descripcion ?? null,
    tipoRiesgo: input.tipoRiesgo ?? null,
    prioridad: input.prioridad,
    cuadranteId: input.cuadranteId ?? null,
    latitud: Number(input.latitud),
    longitud: Number(input.longitud),
  };

  await actualizarPuntoCritico(id, datosParaActualizar, usuario.id);

  // 6. Consultar registro consolidado
  const puntoActualizado = await obtenerPuntoCriticoDetallePorId(id);
  const filaFinal = puntoActualizado ?? {
    ...puntoExistente,
    ...datosParaActualizar,
    actualizado_en: new Date(),
    actualizado_por_id: usuario.id,
  };

  const respuesta = mapearFilaPuntoCriticoDetalle(filaFinal);

  // 7. Notificar actualización inmediata en tiempo real vía Socket.io para el módulo cartográfico (Opción A)
  emitirPuntoCriticoActualizado(respuesta as unknown as Record<string, unknown>);

  await registrarAuditoriaSeguridad({
    evento: "PUNTO_CRITICO_ACTUALIZADO",
    severidad: "INFO",
    modulo: "OPERACIONES",
    accion: "ACTUALIZAR",
    entidadTipo: "punto_critico",
    entidadId: respuesta.id,
    entidadNombre: `${respuesta.codigo} - ${respuesta.nombre}`,
    resumen: `Punto crítico '${respuesta.codigo}' (${respuesta.nombre}) actualizado`,
    usuarioId: usuario.id,
    ruta: `/api/puntos-criticos/${id}`,
    metodo: "PATCH",
    codigoHttp: 200,
    detalle: {
      id: respuesta.id,
      codigo: respuesta.codigo,
      nombre: respuesta.nombre,
    },
  });

  return respuesta;
}

/**
 * Aplica el borrado lógico (soft delete) a un punto crítico garantizando la trazabilidad histórica (HU-56).
 * Bloquea la eliminación si existen misiones activas (PLANIFICADA, DESPACHADA, EN_CURSO) asociadas al punto.
 */
export async function eliminarPuntoCritico(
  id: string,
  usuarioId?: string | null
): Promise<EliminarPuntoCriticoResponse> {
  // 1. Control de Acceso RBAC: Requiere rol Administrador con permiso puntos_criticos:eliminar
  const usuario = await seguridadService.validarAccesoAdministrador(usuarioId, [
    PERMISO_ELIMINAR_PUNTO_CRITICO,
  ]);

  // 2. Verificar existencia del punto crítico
  const puntoExistente = await obtenerPuntoCriticoPorId(id);
  if (!puntoExistente) {
    throw new NotFoundError(`Punto crítico con ID '${id}' no encontrado.`);
  }

  if (usuario) {
    await validarPertenenciaCuadrante(usuario, puntoExistente.cuadrante_id ?? null, "el punto crítico", {
      ruta: `/api/puntos-criticos/${id}`,
      metodo: "DELETE",
      entidadId: id,
    });
  }

  // 3. Si ya se encuentra inactivo / eliminado lógicamente
  if (!puntoExistente.activo) {
    throw new ConflictError(
      `El punto crítico '${puntoExistente.nombre}' ya se encuentra desactivado del sistema.`
    );
  }

  // 4. Validar dependencias operativas activas (misiones preventivas o patrullas en curso/despachadas)
  const dependencias = await verificarMisionesActivasPuntoCritico(id);
  if (dependencias.tieneMisionesActivas) {
    const detalleMisiones =
      dependencias.codigos.length > 0
        ? ` (Misiones asociadas: ${dependencias.codigos.join(", ")})`
        : "";
    throw new ConflictError(
      `No es posible eliminar el punto crítico '${puntoExistente.nombre}' porque cuenta con ${dependencias.totalMisiones} misión(es) preventivas activas o patrullas asignadas en terreno${detalleMisiones}.`
    );
  }

  // 5. Aplicar borrado lógico con estampa de auditoría
  const resultado = await marcarPuntoCriticoEliminado(id, usuario.id);
  if (!resultado) {
    throw new NotFoundError(
      `Punto crítico con ID '${id}' no encontrado o no pudo ser desactivado.`
    );
  }

  const eliminadoEnStr =
    resultado.eliminado_en instanceof Date
      ? resultado.eliminado_en.toISOString()
      : typeof resultado.eliminado_en === "string"
      ? resultado.eliminado_en
      : new Date().toISOString();

  // 6. Emitir evento Socket.io para actualización reactiva en tiempo real del mapa y la tabla
  emitirPuntoCriticoEliminado({
    id: resultado.id,
    codigo: resultado.codigo,
    nombre: resultado.nombre,
    eliminadoPorId: usuario.id,
    eliminadoEn: eliminadoEnStr,
  });

  await registrarAuditoriaSeguridad({
    evento: "PUNTO_CRITICO_ELIMINADO",
    severidad: "WARN",
    modulo: "OPERACIONES",
    accion: "ELIMINAR",
    entidadTipo: "punto_critico",
    entidadId: resultado.id,
    entidadNombre: `${resultado.codigo} - ${resultado.nombre}`,
    resumen: `Punto crítico '${resultado.codigo}' (${resultado.nombre}) eliminado`,
    usuarioId: usuario.id,
    ruta: `/api/puntos-criticos/${id}`,
    metodo: "DELETE",
    codigoHttp: 200,
    detalle: {
      id: resultado.id,
      codigo: resultado.codigo,
      nombre: resultado.nombre,
    },
  });

  return {
    message: "Punto crítico desactivado exitosamente del sistema.",
    id: resultado.id,
    codigo: resultado.codigo,
    nombre: resultado.nombre,
    activo: false,
    eliminadoEn: eliminadoEnStr,
    eliminadoPorId: usuario.id,
  };
}

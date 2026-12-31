import {
  verificarAlgunPermiso,
  verificarPermiso,
} from "@/modules/seguridad/auth.service";
import {
  PERMISO_CREAR_RECURSO,
  PERMISO_EDITAR_RECURSO,
  PERMISO_ELIMINAR_RECURSO,
  PERMISO_LEER_MISION,
  PERMISO_VERIFICAR_MISION_TERRENO,
  evaluarCapacidadesTerreno,
} from "@/modules/seguridad/permisos.constants";
import {
  esUsuarioSoloTerreno,
  usuarioPerteneceAPatrulla,
} from "@/modules/seguridad/terreno-scope.service";
import {
  resolverCuadranteObligatorio,
  validarPertenenciaCuadrante,
} from "@/modules/seguridad/alcance-territorial.service";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  BadRequestError,
} from "@/modules/seguridad/errors";
import { buildPaginationMeta } from "@/lib/shared/pagination.schema";
import {
  notificarPatrullaActualizada,
  notificarPatrullaCreada,
  notificarPatrullaDesactivada,
  emitirRecursoActualizado,
} from "@/lib/socket";
import { detenerTelemetriaUnidadService } from "@/modules/geolocalizacion/telemetria.service";
import { registrarAuditoriaSeguridad } from "@/lib/logging/security-logger";
import {
  listarPatrullasRepo,
  obtenerPatrullaPorIdRepo,
  actualizarEstadoPatrullaRepo,
  buscarPatrullaPorCodigoRepo,
  obtenerVehiculoPorIdRepo,
  obtenerPersonalParaPatrullaRepo,
  obtenerCuadrantePorIdRepo,
  crearPatrullaTransaccionalRepo,
  modificarPatrullaTransaccionalRepo,
  verificarMisionesActivasPatrullaRepo,
  desactivarPatrullaTransaccionalRepo,
  type FilaPatrullaConsulta,
  type FilaIntegranteConsulta,
} from "./patrulla.repository";
import type {
  ListarPatrullasQuery,
  ListarPatrullasResponseDTO,
  PatrullaItemResponseDTO,
  PatrullaDetalleResponseDTO,
  ActualizarEstadoPatrullaInputDTO,
  ActualizarEstadoPatrullaResponseDTO,
  CrearPatrullaInputDTO,
  CrearPatrullaResponseDTO,
  ModificarPatrullaInputDTO,
  ModificarPatrullaResponseDTO,
  DesactivarPatrullaResponseDTO,
  IntegrantePatrullaDTO,
  VehiculoPatrullaDTO,
} from "./patrulla.schema";

function formatearIso(fecha: Date | string | null | undefined): string | null {
  if (!fecha) return null;
  return typeof fecha === "string" ? new Date(fecha).toISOString() : fecha.toISOString();
}

function mapearFilaAPatrullaDTO(
  fila: FilaPatrullaConsulta,
  integrantesRaw: FilaIntegranteConsulta[] = []
): PatrullaItemResponseDTO {
  const lider = fila.lider_id
    ? {
        id: fila.lider_id,
        nombre: fila.lider_nombre ?? "Sin nombre",
        email: fila.lider_email ?? "",
        telefono: fila.lider_telefono ?? null,
        rut: fila.lider_rut ?? null,
      }
    : null;

  const cuadrante = fila.cuadrante_id
    ? {
        id: fila.cuadrante_id,
        nombre: fila.cuadrante_nombre ?? "Cuadrante",
        codigo: fila.cuadrante_codigo ?? null,
      }
    : null;

  const vehiculo: VehiculoPatrullaDTO | null = fila.vehiculo_id
    ? {
        id: fila.vehiculo_id,
        nombre: fila.vehiculo_nombre ?? "Vehículo Institucional",
        detalles: (fila.vehiculo_detalles ?? {}) as Record<string, unknown>,
        estado: fila.vehiculo_estado ?? "ASIGNADO",
      }
    : null;

  const misionActiva = fila.mision_id
    ? {
        id: fila.mision_id,
        codigo: fila.mision_codigo ?? "",
        titulo: fila.mision_titulo ?? "",
        tipoMision: fila.mision_tipo ?? "VERIFICACION",
        estado: fila.mision_estado ?? "EN_CURSO",
        prioridad: fila.mision_prioridad ?? "MEDIA",
        incidenteId: fila.incidente_id ?? null,
        incidenteCodigo: fila.incidente_codigo ?? null,
        incidenteFolio: fila.incidente_folio ?? null,
        incidenteTipoAfectacion: fila.incidente_tipo_afectacion ?? null,
        incidenteDireccion: fila.incidente_direccion ?? null,
      }
    : null;

  const integrantes: IntegrantePatrullaDTO[] = integrantesRaw.map((it) => ({
    id: it.personal_id,
    usuarioId: it.usuario_id,
    nombre: it.nombre,
    email: it.email,
    telefono: it.telefono ?? null,
    rut: it.rut ?? null,
    cargo: it.cargo ?? null,
    especialidad: it.especialidad ?? null,
    rolEnPatrulla: it.rol_en_patrulla,
    estadoOperativo: it.estado_operativo,
  }));

  return {
    id: fila.patrulla_id,
    codigo: fila.patrulla_codigo ?? fila.patrulla_nombre,
    nombre: fila.patrulla_nombre,
    estado: fila.patrulla_estado,
    latitud: fila.patrulla_latitud !== null ? Number(fila.patrulla_latitud) : null,
    longitud: fila.patrulla_longitud !== null ? Number(fila.patrulla_longitud) : null,
    ultimaActualizacionUbicacion: formatearIso(fila.patrulla_ultima_actualizacion_ubicacion),
    cuadrante,
    vehiculo,
    lider,
    integrantes,
    misionActiva,
    creadoEn: formatearIso(fila.patrulla_creado_en) || new Date().toISOString(),
    actualizadoEn: formatearIso(fila.patrulla_actualizado_en) || new Date().toISOString(),
    activo: fila.patrulla_activo ?? true,
    eliminadoEn: formatearIso(fila.patrulla_eliminado_en),
    eliminadoPorId: fila.patrulla_eliminado_por_id ?? null,
  };
}

/**
 * Servicio para registrar una nueva patrulla verificadora.
 * Valida unicidad de código, existencia de cuadrante, disponibilidad del vehículo,
 * pertenencia al rol PATRULLA_VERIFICADORA y permiso RBAC 'recursos:crear'.
 */
export async function crearPatrullaService(
  input: CrearPatrullaInputDTO,
  usuarioId?: string | null
): Promise<CrearPatrullaResponseDTO> {
  // 1. Validar autorización RBAC (requiere permiso recursos:crear)
  const actor = await verificarPermiso(usuarioId, PERMISO_CREAR_RECURSO);
  await resolverCuadranteObligatorio(actor, input.cuadranteId, {
    ruta: "/api/patrullas",
    metodo: "POST",
  });

  // 2. Validar unicidad del código identificador
  const patrullaExistente = await buscarPatrullaPorCodigoRepo(input.codigo);
  if (patrullaExistente) {
    throw new ConflictError(
      `El código identificador '${input.codigo}' ya se encuentra registrado para otra patrulla verificadora.`
    );
  }

  // 3. Validar existencia de la cuadrante base
  const cuadrante = await obtenerCuadrantePorIdRepo(input.cuadranteId);
  if (!cuadrante) {
    throw new NotFoundError(
      `El cuadrante municipal con ID '${input.cuadranteId}' no existe o no se encuentra disponible.`
    );
  }

  // 4. Validar vehículo institucional asignado (si se especificó)
  let latitud: number | null = null;
  let longitud: number | null = null;

  if (input.vehiculoId) {
    const vehiculo = await obtenerVehiculoPorIdRepo(input.vehiculoId);
    if (!vehiculo) {
      throw new NotFoundError(
        `El vehículo institucional con ID '${input.vehiculoId}' no existe en el inventario.`
      );
    }

    if (!vehiculo.es_individual) {
      throw new BadRequestError(
        `El recurso '${vehiculo.nombre}' no es un recurso individual (vehículo o maquinaria serializada).`
      );
    }

    if (vehiculo.estado === "EN_MANTENCION" || vehiculo.estado === "NO_DISPONIBLE") {
      const estadoLegible = vehiculo.estado === "EN_MANTENCION" ? "En mantención" : "No disponible";
      throw new ConflictError(
        `El vehículo institucional '${vehiculo.nombre}' no se encuentra operativo para asignación (estado actual: ${estadoLegible}).`
      );
    }

    latitud = vehiculo.latitud !== null ? Number(vehiculo.latitud) : null;
    longitud = vehiculo.longitud !== null ? Number(vehiculo.longitud) : null;
  }

  // 5. Validar funcionarios asignados a la dotación
  const personalFilas = await obtenerPersonalParaPatrullaRepo(input.personalIds);
  if (personalFilas.length !== input.personalIds.length) {
    throw new BadRequestError(
      "Uno o más funcionarios especificados para la patrulla no existen o se encuentran inactivos."
    );
  }

  // Validar que tengan permiso terreno:patrulla:asignable
  const personalSinRol = personalFilas.filter(
    (p) => !Boolean((p as { tiene_permiso_patrulla?: boolean }).tiene_permiso_patrulla)
  );
  if (personalSinRol.length > 0) {
    throw new BadRequestError(
      `Los siguientes funcionarios no cuentan con el permiso 'terreno:patrulla:asignable': ${personalSinRol
        .map((p) => p.nombre)
        .join(", ")}.`
    );
  }

  // Validar disponibilidad operativa (se permite si está 'disponible' o 'en_patrulla' para asignación compartida)
  const personalNoDisponible = personalFilas.filter(
    (p) => p.estado_operativo !== "disponible" && p.estado_operativo !== "en_patrulla"
  );
  if (personalNoDisponible.length > 0) {
    throw new ConflictError(
      `Los siguientes funcionarios no se encuentran disponibles operativamente (en descanso, licencia o inactivos): ${personalNoDisponible
        .map((p) => p.nombre)
        .join(", ")}.`
    );
  }

  // Determinar usuario líder
  let usuarioLiderId = input.usuarioLiderId;
  if (usuarioLiderId) {
    const liderValido = personalFilas.find((p) => p.usuario_id === usuarioLiderId);
    if (!liderValido) {
      throw new BadRequestError(
        "El funcionario designado como líder debe pertenecer a la dotación asignada a la patrulla."
      );
    }
  } else {
    usuarioLiderId = personalFilas[0].usuario_id;
  }

  const nombreFinal =
    input.nombre && input.nombre.trim() !== ""
      ? input.nombre.trim()
      : input.codigo.trim().toUpperCase();

  // 6. Transacción atómica de creación
  const patrullaId = await crearPatrullaTransaccionalRepo({
    codigo: input.codigo,
    nombre: nombreFinal,
    cuadranteId: input.cuadranteId,
    vehiculoId: input.vehiculoId ?? null,
    usuarioLiderId,
    latitud,
    longitud,
    personalIds: input.personalIds,
    personalFilas: personalFilas.map((p) => ({
      personal_id: p.personal_id,
      usuario_id: p.usuario_id,
    })),
  });

  // 7. Recuperar la entidad recién creada con relaciones completas
  const detalleRecienCreado = await obtenerPatrullaPorIdRepo(patrullaId);
  if (!detalleRecienCreado) {
    throw new Error("Error interno al recuperar la patrulla verificadora recién creada.");
  }

  const data = mapearFilaAPatrullaDTO(
    detalleRecienCreado.fila,
    detalleRecienCreado.integrantes
  );

  // 8. Emitir evento Socket.io para visualización inmediata en Centro de Mando
  notificarPatrullaCreada({
    patrullaId: data.id,
    codigo: data.codigo,
    nombre: data.nombre,
    estado: data.estado,
    cuadranteId: data.cuadrante?.id ?? null,
    vehiculoId: data.vehiculo?.id ?? null,
    usuarioLiderId: data.lider?.id ?? null,
    creadoEn: data.creadoEn,
  });

  await registrarAuditoriaSeguridad({
    evento: "PATRULLA_CREADA",
    severidad: "INFO",
    modulo: "UNIDADES",
    accion: "CREAR",
    entidadTipo: "patrulla",
    entidadId: data.id,
    entidadNombre: data.nombre,
    resumen: `Patrulla verificadora '${data.nombre}' registrada`,
    usuarioId: usuarioId ?? null,
    ruta: "/api/patrullas",
    metodo: "POST",
    codigoHttp: 201,
    detalle: {
      id: data.id,
      nombre: data.nombre,
      cuadranteId: data.cuadrante?.id ?? null,
    },
  });

  return {
    message: "Patrulla verificadora registrada exitosamente.",
    data,
  };
}

/**
 * Servicio para listar patrullas verificadoras con paginación estricta y filtros multicriterio.
 * Requiere permiso RBAC 'misiones:leer' (Encargado, Administrador, Supervisor).
 */
export async function listarPatrullasService(
  filtros: ListarPatrullasQuery,
  usuarioId?: string | null
): Promise<ListarPatrullasResponseDTO> {
  // 1. Validar autorización RBAC e imponer alcance territorial o de unidad propia
  const actor = await verificarPermiso(usuarioId, PERMISO_LEER_MISION);
  const { soloTerreno } = evaluarCapacidadesTerreno(actor.permisos ?? []);

  if (soloTerreno) {
    const { total, filas, integrantesMap } = await listarPatrullasRepo({
      ...filtros,
    });
    const propias = [];
    for (const fila of filas) {
      if (await usuarioPerteneceAPatrulla(actor.id, fila.patrulla_id)) {
        propias.push(fila);
      }
    }
    const data: PatrullaItemResponseDTO[] = propias.map((fila) => {
      const integrantes = integrantesMap.get(fila.patrulla_id) || [];
      return mapearFilaAPatrullaDTO(fila, integrantes);
    });
    const page = filtros.page || 1;
    const limit = filtros.limit || 20;
    return {
      message: "Listado de patrullas verificadoras obtenido exitosamente.",
      data,
      meta: buildPaginationMeta(propias.length, page, limit),
    };
  }

  const cuadranteEfectivo = await resolverCuadranteObligatorio(
    actor,
    filtros.cuadranteId,
    { ruta: "/api/patrullas", metodo: "GET" }
  );

  // 2. Consultar repositorio
  const { total, filas, integrantesMap } = await listarPatrullasRepo({
    ...filtros,
    ...(cuadranteEfectivo ? { cuadranteId: cuadranteEfectivo } : {}),
  });

  // 3. Mapear entidades al contrato de presentación
  const data: PatrullaItemResponseDTO[] = filas.map((fila) => {
    const integrantes = integrantesMap.get(fila.patrulla_id) || [];
    return mapearFilaAPatrullaDTO(fila, integrantes);
  });

  const page = filtros.page || 1;
  const limit = filtros.limit || 20;
  const meta = buildPaginationMeta(total, page, limit);

  return {
    message: "Listado de patrullas verificadoras obtenido exitosamente.",
    data,
    meta,
  };
}

/**
 * Servicio para obtener el detalle estructurado de una patrulla verificadora.
 */
export async function obtenerDetallePatrullaService(
  id: string,
  usuarioId?: string | null
): Promise<PatrullaDetalleResponseDTO | null> {
  const actor = await verificarPermiso(usuarioId, PERMISO_LEER_MISION);

  const resultado = await obtenerPatrullaPorIdRepo(id);
  if (!resultado) {
    return null;
  }

  const { soloTerreno } = evaluarCapacidadesTerreno(actor.permisos ?? []);
  if (soloTerreno) {
    const pertenece = await usuarioPerteneceAPatrulla(actor.id, id);
    if (!pertenece) {
      await registrarAuditoriaSeguridad({
        evento: "ACCESO_DENEGADO_EXPEDIENTE",
        severidad: "WARN",
        usuarioId: actor.id,
        entidadTipo: "patrulla",
        entidadId: id,
        ruta: `/api/patrullas/${id}`,
        metodo: "GET",
        codigoHttp: 403,
        resumen: "Intento de acceso a detalle de patrulla ajena",
      });
      throw new ForbiddenError(
        "No tiene autorización para consultar el detalle de otra patrulla verificadora."
      );
    }
  }

  await validarPertenenciaCuadrante(
    actor,
    resultado.fila.cuadrante_id ?? null,
    "la patrulla verificadora",
    { ruta: `/api/patrullas/${id}`, metodo: "GET", entidadId: id }
  );

  const data = mapearFilaAPatrullaDTO(resultado.fila, resultado.integrantes);

  return {
    message: "Detalle de patrulla verificadora obtenido exitosamente.",
    data,
  };
}

/**
 * Servicio para actualizar el estado operativo de una patrulla verificadora y emitir Socket.io.
 */
export async function actualizarEstadoPatrullaService(
  id: string,
  input: ActualizarEstadoPatrullaInputDTO,
  usuarioId?: string | null
): Promise<ActualizarEstadoPatrullaResponseDTO | null> {
  const actor = await verificarAlgunPermiso(usuarioId, [
    PERMISO_VERIFICAR_MISION_TERRENO,
    PERMISO_EDITAR_RECURSO,
  ]);

  if (actor.id) {
    const { soloTerreno } = await esUsuarioSoloTerreno(actor.id);
    if (soloTerreno) {
      const pertenece = await usuarioPerteneceAPatrulla(actor.id, id);
      if (!pertenece) {
        throw new ForbiddenError(
          "No tiene autorización para modificar el estado operativo de otra patrulla."
        );
      }
    }
  }

  const existe = await obtenerPatrullaPorIdRepo(id);
  if (!existe || existe.fila.patrulla_activo === false || Boolean(existe.fila.patrulla_eliminado_en)) {
    return null;
  }

  await validarPertenenciaCuadrante(
    actor,
    existe.fila.cuadrante_id ?? null,
    "la patrulla verificadora",
    { ruta: `/api/patrullas/${id}/estado`, metodo: "PATCH", entidadId: id }
  );

  const actualizada = await actualizarEstadoPatrullaRepo(
    id,
    input.estado,
    input.latitud,
    input.longitud
  );

  if (!actualizada) {
    return null;
  }

  const detalleActualizado = await obtenerPatrullaPorIdRepo(id);
  if (!detalleActualizado) {
    return null;
  }

  const data = mapearFilaAPatrullaDTO(
    detalleActualizado.fila,
    detalleActualizado.integrantes
  );

  // Notificar cambio de estado en tiempo real vía WebSocket a la sala 'encargado' y 'supervisor'
  notificarPatrullaActualizada({
    patrullaId: data.id,
    nombre: data.nombre,
    estado: data.estado,
    cuadranteId: data.cuadrante?.id ?? null,
    usuarioLiderId: data.lider?.id ?? null,
    misionActivaId: data.misionActiva?.id ?? null,
    incidenteId: data.misionActiva?.incidenteId ?? null,
    actualizadoEn: data.actualizadoEn,
  });

  if (data.estado === "DISPONIBLE" || data.estado === "NO_DISPONIBLE") {
    await detenerTelemetriaUnidadService("PATRULLA", data.id, `ESTADO_${data.estado}`).catch(
      () => {}
    );
  }

  await registrarAuditoriaSeguridad({
    evento: "PATRULLA_ESTADO_ACTUALIZADO",
    severidad: "INFO",
    modulo: "UNIDADES",
    accion: "ACTUALIZAR",
    entidadTipo: "patrulla",
    entidadId: data.id,
    entidadNombre: data.nombre,
    resumen: `Estado operativo de patrulla '${data.nombre}' cambiado a '${data.estado}'`,
    usuarioId: actor.id,
    ruta: `/api/patrullas/${id}/estado`,
    metodo: "PATCH",
    codigoHttp: 200,
    detalle: {
      id: data.id,
      nombre: data.nombre,
      estado: data.estado,
    },
  });

  return {
    message: "Estado operativo de patrulla verificadora actualizado exitosamente.",
    data,
  };
}

/**
 * Servicio para modificar una patrulla verificadora registrada (HU-84).
 * Permite reasignar cuadrante base, vehículo institucional y dotación de funcionarios.
 * Bloquea modificaciones si la patrulla se encuentra en estado EN_VERIFICACION o con misión táctica activa (409 Conflict).
 * Requiere autorización RBAC: permiso 'recursos:editar' o perfil Administrador.
 */
export async function modificarPatrullaService(
  id: string,
  input: ModificarPatrullaInputDTO,
  usuarioId?: string | null
): Promise<ModificarPatrullaResponseDTO> {
  // 1. Validar autorización RBAC (requiere permiso recursos:editar o perfil Administrador)
  const actor = await verificarPermiso(usuarioId, PERMISO_EDITAR_RECURSO);

  // 2. Validar existencia de la patrulla
  const patrullaExistente = await obtenerPatrullaPorIdRepo(id);
  if (
    !patrullaExistente ||
    patrullaExistente.fila.patrulla_activo === false ||
    Boolean(patrullaExistente.fila.patrulla_eliminado_en)
  ) {
    throw new NotFoundError(
      `La patrulla verificadora con ID '${id}' no existe o ha sido eliminada.`
    );
  }

  await validarPertenenciaCuadrante(
    actor,
    patrullaExistente.fila.cuadrante_id ?? null,
    "la patrulla verificadora",
    { ruta: `/api/patrullas/${id}`, metodo: "PATCH", entidadId: id }
  );
  await resolverCuadranteObligatorio(actor, input.cuadranteId, {
    ruta: `/api/patrullas/${id}`,
    metodo: "PATCH",
  });

  // 3. Regla crítica de conflicto: si la patrulla se encuentra en EN_VERIFICACION o tiene misión activa
  if (
    patrullaExistente.fila.patrulla_estado === "EN_VERIFICACION" ||
    patrullaExistente.fila.mision_id !== null
  ) {
    throw new ConflictError(
      "No es posible modificar una patrulla verificadora que se encuentra en estado 'EN_VERIFICACION' o con una misión táctica activa en terreno."
    );
  }

  // 4. Validar existencia de la cuadrante base
  const cuadrante = await obtenerCuadrantePorIdRepo(input.cuadranteId);
  if (!cuadrante) {
    throw new NotFoundError(
      `El cuadrante municipal con ID '${input.cuadranteId}' no existe o no se encuentra disponible.`
    );
  }

  // 5. Validar vehículo institucional (si se especificó y si es diferente al que ya tiene)
  let vehiculoFinalId: string | null = patrullaExistente.fila.vehiculo_id;
  let latitud: number | null | undefined = undefined;
  let longitud: number | null | undefined = undefined;

  if (input.vehiculoId === null) {
    // Desasignación voluntaria del vehículo
    vehiculoFinalId = null;
    latitud = null;
    longitud = null;
  } else if (typeof input.vehiculoId === "string") {
    // Si es un vehículo distinto al actual, validar existencia y disponibilidad
    if (patrullaExistente.fila.vehiculo_id !== input.vehiculoId) {
      const vehiculo = await obtenerVehiculoPorIdRepo(input.vehiculoId);
      if (!vehiculo) {
        throw new NotFoundError(
          `El vehículo institucional con ID '${input.vehiculoId}' no existe en el inventario.`
        );
      }

      if (!vehiculo.es_individual) {
        throw new BadRequestError(
          `El recurso '${vehiculo.nombre}' no es un recurso individual (vehículo o maquinaria serializada).`
        );
      }

      if (vehiculo.estado === "EN_MANTENCION" || vehiculo.estado === "NO_DISPONIBLE") {
        const estadoLegible = vehiculo.estado === "EN_MANTENCION" ? "En mantención" : "No disponible";
        throw new ConflictError(
          `El vehículo institucional '${vehiculo.nombre}' no se encuentra operativo para asignación (estado actual: ${estadoLegible}).`
        );
      }

      vehiculoFinalId = input.vehiculoId;
      latitud = vehiculo.latitud !== null ? Number(vehiculo.latitud) : null;
      longitud = vehiculo.longitud !== null ? Number(vehiculo.longitud) : null;
    } else {
      // Mantiene el mismo vehículo actual
      vehiculoFinalId = input.vehiculoId;
    }
  } else {
    // input.vehiculoId === undefined: preservar el vehículo actual sin desasignarlo
    vehiculoFinalId = patrullaExistente.fila.vehiculo_id;
  }

  // 6. Validar funcionarios asignados a la dotación
  const personalFilas = await obtenerPersonalParaPatrullaRepo(input.personalIds);
  if (personalFilas.length !== input.personalIds.length) {
    throw new BadRequestError(
      "Uno o más funcionarios especificados para la patrulla no existen o se encuentran inactivos."
    );
  }

  // Validar permiso terreno:patrulla:asignable
  const personalSinRol = personalFilas.filter(
    (p) => !Boolean((p as { tiene_permiso_patrulla?: boolean }).tiene_permiso_patrulla)
  );
  if (personalSinRol.length > 0) {
    throw new BadRequestError(
      `Los siguientes funcionarios no cuentan con el permiso 'terreno:patrulla:asignable': ${personalSinRol
        .map((p) => p.nombre)
        .join(", ")}.`
    );
  }

  // Validar disponibilidad operativa de los integrantes NUEVOS (BUG-H84-API-03)
  const integrantesActualesIds = new Set(
    patrullaExistente.integrantes.map((i) => i.personal_id)
  );
  const nuevosIntegrantes = personalFilas.filter(
    (p) => !integrantesActualesIds.has(p.personal_id)
  );
  const noDisponibles = nuevosIntegrantes.filter(
    (p) => p.estado_operativo !== "disponible" && p.estado_operativo !== "en_patrulla"
  );
  if (noDisponibles.length > 0) {
    throw new ConflictError(
      `Los siguientes funcionarios no se encuentran disponibles operativamente (en descanso, licencia o inactivos): ${noDisponibles
        .map((p) => `${p.nombre} (${p.estado_operativo})`)
        .join(", ")}.`
    );
  }

  // Determinar usuario líder y personal líder (BUG-H84-API-01)
  let usuarioLiderId = input.usuarioLiderId;
  let personalLiderId: string | null = null;

  if (usuarioLiderId) {
    const liderValido = personalFilas.find((p) => p.usuario_id === usuarioLiderId);
    if (!liderValido) {
      throw new BadRequestError(
        "El funcionario designado como líder debe pertenecer a la dotación asignada a la patrulla."
      );
    }
    personalLiderId = liderValido.personal_id;
  } else {
    usuarioLiderId = personalFilas[0].usuario_id;
    personalLiderId = personalFilas[0].personal_id;
  }

  // 7. Modificación transaccional
  await modificarPatrullaTransaccionalRepo({
    id,
    nombre: input.nombre,
    cuadranteId: input.cuadranteId,
    vehiculoId: vehiculoFinalId,
    usuarioLiderId,
    personalLiderId,
    latitud,
    longitud,
    personalIds: input.personalIds,
  });

  // 8. Recuperar la entidad actualizada
  const detalleActualizado = await obtenerPatrullaPorIdRepo(id);
  if (!detalleActualizado) {
    throw new Error("Error interno al recuperar la patrulla verificadora actualizada.");
  }

  const data = mapearFilaAPatrullaDTO(
    detalleActualizado.fila,
    detalleActualizado.integrantes
  );

  // 9. Emitir evento Socket.io
  notificarPatrullaActualizada({
    patrullaId: data.id,
    nombre: data.nombre,
    estado: data.estado,
    cuadranteId: data.cuadrante?.id ?? null,
    usuarioLiderId: data.lider?.id ?? null,
    misionActivaId: data.misionActiva?.id ?? null,
    incidenteId: data.misionActiva?.incidenteId ?? null,
    actualizadoEn: data.actualizadoEn,
  });

  await registrarAuditoriaSeguridad({
    evento: "PATRULLA_ACTUALIZADA",
    severidad: "INFO",
    modulo: "UNIDADES",
    accion: "ACTUALIZAR",
    entidadTipo: "patrulla",
    entidadId: data.id,
    entidadNombre: data.nombre,
    resumen: `Patrulla verificadora '${data.nombre}' actualizada`,
    usuarioId: usuarioId ?? null,
    ruta: `/api/patrullas/${id}`,
    metodo: "PATCH",
    codigoHttp: 200,
    detalle: {
      id: data.id,
      nombre: data.nombre,
      estado: data.estado,
    },
  });

  return {
    message: "Patrulla verificadora modificada exitosamente.",
    data,
  };
}

/**
 * Servicio para desactivar mediante baja lógica una patrulla verificadora (HU-85).
 * - Valida autorización RBAC (requiere perfil Administrador o permiso 'recursos:eliminar').
 * - Verifica existencia de la patrulla y que no haya sido eliminada previamente (404 Not Found).
 * - Bloquea la acción con 409 Conflict si la patrulla se encuentra en estado 'EN_VERIFICACION' o con misiones activas.
 * - Ejecuta la transacción atómica de baja lógica liberando vehículo y dotación de personal a disponibilidad comunal.
 * - Emite notificaciones en tiempo real vía WebSocket a las salas pertinentes.
 */
export async function desactivarPatrullaService(
  id: string,
  usuarioId?: string | null
): Promise<DesactivarPatrullaResponseDTO> {
  // 1. Validar autorización RBAC (requiere permiso recursos:eliminar o perfil Administrador)
  const usuario = await verificarPermiso(usuarioId, PERMISO_ELIMINAR_RECURSO);

  // 2. Validar existencia de la patrulla
  const patrullaExistente = await obtenerPatrullaPorIdRepo(id);
  if (
    !patrullaExistente ||
    patrullaExistente.fila.patrulla_activo === false ||
    Boolean(patrullaExistente.fila.patrulla_eliminado_en)
  ) {
    throw new NotFoundError(
      `La patrulla verificadora con ID '${id}' no existe o ya ha sido desactivada.`
    );
  }

  await validarPertenenciaCuadrante(
    usuario,
    patrullaExistente.fila.cuadrante_id ?? null,
    "la patrulla verificadora",
    { ruta: `/api/patrullas/${id}`, metodo: "DELETE", entidadId: id }
  );

  // 3. Regla crítica de conflicto: estados en terreno (BUG-H85-API-01)
  const ESTADOS_PATRULLA_EN_TERRENO = [
    "EN_VERIFICACION",
    "EN_PREVENCION",
    "EN_RECUPERACION",
    "EN_MISION",
  ] as const;

  if (
    (ESTADOS_PATRULLA_EN_TERRENO as readonly string[]).includes(
      patrullaExistente.fila.patrulla_estado
    )
  ) {
    throw new ConflictError(
      `No es posible desactivar la patrulla verificadora '${patrullaExistente.fila.patrulla_nombre}' porque se encuentra actualmente en terreno en estado '${patrullaExistente.fila.patrulla_estado}'.`
    );
  }

  // 4. Regla crítica de conflicto: misiones tácticas activas
  const misionesActivas = await verificarMisionesActivasPatrullaRepo(id);
  if (misionesActivas.length > 0 || patrullaExistente.fila.mision_id !== null) {
    const codigosMisiones = misionesActivas.map((m) => m.codigo || m.titulo).join(", ");
    throw new ConflictError(
      `No es posible desactivar la patrulla verificadora '${patrullaExistente.fila.patrulla_nombre}' porque cuenta con misiones tácticas activas en curso (${codigosMisiones || "misión en terreno"}).`
    );
  }

  // 5. Ejecutar la desactivación transaccional con liberación de recursos y personal
  let resultado;
  try {
    resultado = await desactivarPatrullaTransaccionalRepo(id, usuario.id);
  } catch (error: unknown) {
    if (error instanceof ConflictError || error instanceof NotFoundError) {
      throw error;
    }
    const mensaje = error instanceof Error ? error.message : String(error);
    if (mensaje.startsWith("CONFLICT:")) {
      throw new ConflictError(mensaje.replace("CONFLICT:", ""));
    }
    if (mensaje.includes("no encontrada para dar de baja")) {
      throw new NotFoundError(mensaje);
    }
    throw error;
  }

  // 6. Notificar en tiempo real a las salas de Centro de Mando
  notificarPatrullaDesactivada({
    patrullaId: resultado.id,
    nombre: resultado.nombre,
    eliminadoPorId: resultado.eliminadoPorId,
    eliminadoEn: resultado.eliminadoEn,
  });

  // Notificar también cambio de estado para componentes que escuchan patrulla:actualizada
  notificarPatrullaActualizada({
    patrullaId: resultado.id,
    nombre: resultado.nombre,
    estado: resultado.estado,
    cuadranteId: null,
    usuarioLiderId: null,
    misionActivaId: null,
    incidenteId: null,
    actualizadoEn: resultado.eliminadoEn,
  });

  // Si se liberó un vehículo, notificar al inventario comunal
  if (resultado.vehiculoLiberadoId) {
    emitirRecursoActualizado({
      id: resultado.vehiculoLiberadoId,
      estado: "DISPONIBLE",
      cantidadEnUso: 0,
      actualizadoEn: resultado.eliminadoEn,
    });
  }

  await registrarAuditoriaSeguridad({
    evento: "PATRULLA_DESACTIVADA",
    severidad: "WARN",
    modulo: "UNIDADES",
    accion: "DESACTIVAR",
    entidadTipo: "patrulla",
    entidadId: resultado.id,
    entidadNombre: resultado.nombre,
    resumen: `Patrulla verificadora '${resultado.nombre}' desactivada`,
    usuarioId: usuarioId ?? null,
    ruta: `/api/patrullas/${id}`,
    metodo: "DELETE",
    codigoHttp: 200,
    detalle: {
      id: resultado.id,
      nombre: resultado.nombre,
    },
  });

  return {
    message: "Patrulla verificadora desactivada exitosamente.",
    data: resultado,
  };
}


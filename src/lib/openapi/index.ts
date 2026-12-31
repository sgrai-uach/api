import {
  OpenAPIRegistry,
  OpenApiGeneratorV3,
  extendZodWithOpenApi,
} from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

import {
  AdjuntoCreadoResponseSchema,
  ListarAdjuntosQuerySchema,
  ListarAdjuntosResponseSchema,
} from "@/modules/evidencia/evidencia.schema";

import {
  AvisoDetalleResponseSchema,
  AvisosPaginadosResponseSchema,
  CrearAvisoInputSchema,
  DescartarAvisoInputSchema,
  ListarAvisosQuerySchema,
  VerificarAvisoInputSchema,
} from "@/modules/incidentes/schema";

import {
  ActualizarPermisosRolInputSchema,
  ActualizarPermisosRolResponseSchema,
  ActualizarRolInputSchema,
  ActualizarRolResponseSchema,
  CrearRolInputSchema,
  CrearRolResponseSchema,
  EliminarRolResponseSchema,
  ListarPermisosResponseSchema,
  ListarRolesResponseSchema,
  LoginRequestSchema,
  LoginResponseSchema,
  MensajeGenericoResponseSchema,
  PermisoCatalogoItemSchema,
  RecuperarContrasenaRequestSchema,
  RestablecerContrasenaRequestSchema,
  RolDetalleResponseSchema,
  UsuarioActivoResponseSchema,
} from "@/modules/seguridad/schema";

import {
  ActualizarCuadranteInputSchema,
  ActualizarTipoAfectacionInputSchema,
  CrearCuadranteInputSchema,
  CrearTipoAfectacionInputSchema,
  CuadranteConfigResponseSchema,
  EliminarCuadranteResponseSchema,
  EliminarTipoAfectacionResponseSchema,
  ListarCuadrantesConfigResponseSchema,
  ListarTiposAfectacionConfigResponseSchema,
  SistemaInfoResponseSchema,
  TipoAfectacionConfigResponseSchema,
} from "@/modules/sistema/schema";

import {
  ExportarAuditoriaQuerySchema,
  FiltrosAuditoriaResponseSchema,
  ListarAuditoriaQuerySchema,
  ListarAuditoriaResponseSchema,
} from "@/modules/sistema/auditoria.schema";

import {
  CrearRecursoInputSchema,
  ActualizarRecursoInputSchema,
  RecursoResponseSchema,
  RecursoDetalleResponseSchema,
  RecursoIdParamSchema,
  ListarRecursosQuerySchema,
  ListarRecursosPaginadosResponseSchema,
  EliminarRecursoResponseSchema,
} from "@/modules/recursos-y-personal/recurso.schema";

import {
  CrearCuadrillaInputSchema,
  CrearCuadrillaResponseSchema,
  EditarCuadrillaInputSchema,
  EditarCuadrillaResponseSchema,
  ListarCuadrillasQuerySchema,
  ListarCuadrillasResponseSchema,
  DetalleCuadrillaResponseSchema,
  CuadrillaIdParamSchema,
  DesactivarCuadrillaResponseSchema,
  MisionActivaCuadrillaSchema,
  MisionActivaIncidenteSchema,
} from "@/modules/recursos-y-personal/cuadrilla.schema";

import {
  ListarPatrullasQuerySchema,
  ListarPatrullasResponseSchema,
  PatrullaItemResponseSchema,
  PatrullaDetalleResponseSchema,
  PatrullaIdParamSchema,
  ActualizarEstadoPatrullaInputSchema,
  ActualizarEstadoPatrullaResponseSchema,
  CrearPatrullaInputSchema,
  CrearPatrullaResponseSchema,
  ModificarPatrullaInputSchema,
  ModificarPatrullaResponseSchema,
  DesactivarPatrullaResponseSchema,
} from "@/modules/recursos-y-personal/patrulla.schema";

import {
  CrearMisionVerificacionSchema,
  CrearMisionResponseSchema,
  RechazarMisionBodySchema,
  RechazarMisionResponseSchema,
} from "@/modules/misiones/mision.schema";

import {
  NotificacionIdParamSchema,
  ActualizarEstadoNotificacionInputSchema,
  ActualizarEstadoNotificacionResponseSchema,
  ListarMisionesPendientesResponseSchema,
} from "@/modules/misiones/notificacion-mision.schema";

import {
  CrearAvisoIncidenteInputSchema,
  AvisoIncidenteResponseSchema,
  ConsultaSeguimientoResponseSchema,
  CrearIncidenteManualInputSchema,
  CrearIncidenteManualResponseSchema,
  VerificarDuplicadoInputSchema,
  VerificarDuplicadoResponseSchema,
  IncidenteResponseSchema,
} from "@/modules/incidentes/aviso-incidente.schema";

import {
  ListarIncidentesResponseSchema,
  IncidenteDetalleResponseSchema,
  ListarIncidentesQuerySchema,
} from "@/modules/incidentes/incidente-kanban.schema";

import {
  ResolverIncidenteInputSchema,
  ResolverIncidenteResponseSchema,
  ResolverIncidenteConflictoSchema,
  MisionResolucionEstadoSchema,
} from "@/modules/incidentes/resolucion-incidente.schema";

import {
  TipoIncidenteCatalogoItemSchema,
  ListarTiposIncidenteResponseSchema,
  ReclasificarTipologiaInputSchema,
  ReclasificarTipologiaResponseSchema,
  IncidenteReclasificadoResumenSchema,
  MisionHitoTipologiaSchema,
} from "@/modules/incidentes/tipologia.schema";

import {
  EvaluacionTerrenoInputSchema,
  CalcularPrioridadInputSchema,
  CalcularPrioridadResponseSchema,
  ActualizarPrioridadIncidenteInputSchema,
  ActualizarPrioridadIncidenteResponseSchema,
  ReporteEvaluacionTerrenoItemSchema,
  IncidentePrioridadActualizadaResumenSchema,
  MisionHitoPrioridadSchema,
} from "@/modules/incidentes/prioridad.schema";

import {
  IncidentesKpisQuerySchema,
  IncidentesKpisResponseSchema,
} from "@/modules/incidentes/incidente-kpi.schema";

import {
  ModificarEmpleadoSchema,
  EmpleadoConsolidadoSchema,
  ListarEmpleadosResponseSchema,
  ActualizarEmpleadoResponseSchema,
  CatalogosResponseSchema,
  DetalleEmpleadoResponseSchema,
  EliminarEmpleadoResponseSchema,
} from "@/modules/recursos-y-personal/schemas/modificar-empleado.schema";
import {
  RegistrarEmpleadoSchema,
  RegistrarEmpleadoResponseSchema,
} from "@/modules/recursos-y-personal/schemas/registrar-empleado.schema";

import {
  ListarPersonalQuerySchema,
  ListarPersonalResponseSchema,
  PersonalItemSchema,
} from "@/modules/recursos-y-personal/personal-listado.schema";

import {
  ListarMisionesQuerySchema,
  ListarMisionesResponseSchema,
  MisionItemSchema,
} from "@/modules/misiones/mision-listado.schema";

import {
  ListarPuntosCriticosQuerySchema,
  ListarPuntosCriticosResponseSchema,
  PuntoCriticoItemResponseSchema,
  CrearPuntoCriticoBodySchema,
  ActualizarPuntoCriticoBodySchema,
  PuntoCriticoDetalleResponseSchema,
  PuntoCriticoIdParamSchema,
  EliminarPuntoCriticoResponseSchema,
} from "@/modules/eventos-atp/punto-critico.schema";

import {
  CrearEventoRecuperacionInputSchema,
  CrearEventoRecuperacionResponseSchema,
  EditarEventoRecuperacionInputSchema,
  EditarEventoRecuperacionResponseSchema,
  EventoRecuperacionResponseSchema,
  ListarRecuperacionesQuerySchema,
  ListarRecuperacionesResponseSchema,
  OperativoRecuperacionItemSchema,
  AsignarRecursosRecuperacionInputSchema,
  AsignarRecursosRecuperacionResponseSchema,
  RecuperacionDetalleResponseSchema,
  RecuperacionIdParamSchema,
  CerrarRecuperacionInputSchema,
  CerrarRecuperacionResponseSchema,
} from "@/modules/eventos-atp/recuperacion.schema";

import {
  MisionDetalleCompletoSchema,
  MisionDetalleResponseSchema,
  MisionIdParamSchema,
  AceptarMisionInputSchema,
  MisionHitoRegistradoSchema,
  RegistradoPorHitoSchema,
  MisionHitoTimelineItemSchema,
  ListarHitosMisionResponseSchema,
  AceptarMisionResponseSchema,
  AsignarCuadrillaMisionInputSchema,
  AsignarCuadrillaMisionResponseSchema,
  ReportarCierreRecuperacionInputSchema,
  ReportarCierreRecuperacionResponseSchema,
  AdjuntoReporteInputSchema,
  CrearReporteVerificacionInputSchema,
  EnviarReporteVerificacionResponseSchema,
  MaterialConsumidoBodySchema,
  MaterialConsumidoDetalleSchema,
  CerrarMisionCuadrillaBodySchema,
  RecursoConsumidoActualizadoSchema,
  CerrarMisionCuadrillaResponseSchema,
  SolicitarApoyoMisionBodySchema,
  SolicitarApoyoMisionResponseSchema,
} from "@/modules/misiones/mision.schema";
import {
  ReportarLlegadaBodySchema,
  ReportarLlegadaResponseSchema,
} from "@/modules/misiones/mision-llegada.schema";

import {
  DashboardEstadisticasQuerySchema,
  DashboardKpisSchema,
  ResumenInventarioDashboardSchema,
  AlertaBajoStockItemSchema,
  IncidenteMensualItemSchema,
  IncidenteTipologiaItemSchema,
  TiempoCuadranteItemSchema,
  DashboardEstadisticasDataSchema,
  DashboardEstadisticasResponseSchema,
} from "@/modules/reporteria-y-analitica/dashboard-estadisticas.schema";
import {
  BorradorInformeAlfaDataSchema,
  BorradorInformeAlfaQuerySchema,
  BorradorInformeAlfaResponseSchema,
  DanoViviendasSenapredSchema,
  EmitirInformeAlfaBodySchema,
  ExportarSenapredAlfa37gQuerySchema,
  FilaAfectacionPersonasInputSchema,
  FilaAfectacionPersonasSchema,
  FormatoSenapredSchema,
  MatrizAfectacionPersonasInputSchema,
  MatrizAfectacionPersonasSchema,
  ReferenciaSgraiBorradorSchema,
  TipoEventoSenapredSchema,
} from "@/modules/reporteria-y-analitica/senapred-alfa37g.schema";

import {
  CrearEventoAsistenciaSocialInputSchema,
  ListarEventosAsistenciaSocialQuerySchema,
  EventoAsistenciaSocialResponseSchema,
  ListarEventosAsistenciaSocialResponseSchema,
  FinalizarCasoSocialInputSchema,
  FinalizarCasoSocialResponseSchema,
  EventoAsistenciaSocialIdParamSchema,
  AsignarAsistenteSocialInputSchema,
  AsignarAsistenteSocialResponseSchema,
  FamiliaAfectadaSocialSchema,
  DetallesEvaluacionSocialSchema,
  EventoAsistenciaSocialResumenSchema,
  IncidenteAsistenciaSocialParamSchema,
  DerivarAsistenciaSocialIncidenteInputSchema,
  HitoDerivacionSocialSchema,
  DerivarAsistenciaSocialIncidenteResponseSchema,
  RegistrarFichaFibeInputSchema,
  RegistrarFichaFibeResponseSchema,
} from "@/modules/eventos-atp/asistencia-social.schema";

import {
  AsignarRecursosPrevencionInputSchema,
  AsignarRecursosPrevencionResponseSchema,
  CerrarEventoPrevencionInputSchema,
  CerrarEventoPrevencionResponseSchema,
  CrearEventoPrevencionInputSchema,
  CrearEventoPrevencionResponseSchema,
  EditarEventoPrevencionInputSchema,
  EditarEventoPrevencionResponseSchema,
  EventoPrevencionDetalleResponseSchema,
  EventoPrevencionIdParamSchema,
  ListarEventosPrevencionQuerySchema,
  ListarEventosPrevencionResponseSchema,
} from "@/modules/eventos-atp/evento-prevencion.schema";

import {
  ActualizarEventoAtpInputSchema,
  ActualizarEventoAtpResponseSchema,
  CrearEventoAtpInputSchema,
  CrearEventoAtpResponseSchema,
  EliminarEventoAtpResponseSchema,
  EventoAtpConflictoEliminacionSchema,
  EventoAtpResponseSchema,
  ListarEventosAtpQuerySchema,
  ListarEventosAtpResponseSchema,
  ObtenerEventoAtpResponseSchema,
  ObtenerResumenEventoAtpResponseSchema,
  VincularEntidadesResponseSchema,
} from "@/modules/eventos-atp/evento-atp.schema";

import { VincularEntidadesInputSchema } from "@/modules/eventos-atp/vinculacion.schema";
import {
  TelemetriaPosicionPayloadSchema,
  PosicionUnidadActivaSchema,
  PosicionesActivasResponseSchema,
  ListarPosicionesQuerySchema,
  TelemetriaInactivaPayloadSchema,
  ActualizarUbicacionPersonalSchema,
  ActualizarUbicacionPersonalResponseSchema,
} from "@/modules/geolocalizacion/telemetria.schema";

import {
  MapaCapaMetaSchema,
  CuadranteResumenMapaSchema,
  MisionActivaMapaSchema,
} from "@/modules/geolocalizacion/mapa.schema";

import {
  ListarIncidentesMapaQuerySchema,
  IncidenteMapaItemSchema,
  ListarIncidentesMapaResponseSchema,
  IncidentesMapaGeoJsonResponseSchema,
} from "@/modules/incidentes/incidente-mapa.schema";

import {
  ListarRecursosTerrenoMapaQuerySchema,
  RecursosTerrenoMapaResponseSchema,
} from "@/modules/recursos-y-personal/terreno-mapa.schema";

import {
  ListarPuntosCriticosMapaQuerySchema,
  PuntoCriticoMapaItemSchema,
  ListarPuntosCriticosMapaResponseSchema,
} from "@/modules/eventos-atp/punto-critico-mapa.schema";

import {
  ListarRecursosMapaQuerySchema,
  RecursoMapaItemSchema,
  ListarRecursosMapaResponseSchema,
} from "@/modules/recursos-y-personal/recurso-mapa.schema";

import {
  ListarLimitesCuadrantesQuerySchema,
  CuadranteLimiteItemSchema,
  ListarLimitesCuadrantesResponseSchema,
} from "@/modules/geolocalizacion/cuadrante.schema";

import {
  GeocodificarDireccionQuerySchema,
  GeocodificarDireccionResponseSchema,
  GeocodificarInversaQuerySchema,
  GeocodificarInversaResponseSchema,
} from "@/modules/geolocalizacion/geocoding.schema";

import {
  CrearNotificacionUsuarioSchema,
  CrearNotificacionUsuarioResponseSchema,
  NotificacionOperativaItemSchema,
} from "@/modules/notificaciones/notificacion-operativa.schema";

extendZodWithOpenApi(z);

export const registry = new OpenAPIRegistry();

registry.registerComponent("securitySchemes", "BearerAuth", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "JWT",
  description: "Token JWT en cabecera Authorization: Bearer <token>",
});

// Registrar esquemas de Recursos y Personal
registry.register("CrearRecursoInput", CrearRecursoInputSchema);
registry.register("ActualizarRecursoInput", ActualizarRecursoInputSchema);
registry.register("RecursoResponse", RecursoResponseSchema);
registry.register("RecursoDetalleResponse", RecursoDetalleResponseSchema);
registry.register("EliminarRecursoResponse", EliminarRecursoResponseSchema);
registry.register("ListarRecursosPaginadosResponse", ListarRecursosPaginadosResponseSchema);
registry.register("ModificarEmpleadoInput", ModificarEmpleadoSchema);
registry.register("RegistrarEmpleadoInput", RegistrarEmpleadoSchema);
registry.register("RegistrarEmpleadoResponse", RegistrarEmpleadoResponseSchema);
registry.register("EmpleadoConsolidado", EmpleadoConsolidadoSchema);
registry.register("ListarEmpleadosResponse", ListarEmpleadosResponseSchema);
registry.register("ActualizarEmpleadoResponse", ActualizarEmpleadoResponseSchema);
registry.register("CatalogosResponse", CatalogosResponseSchema);
registry.register("ListarPersonalResponse", ListarPersonalResponseSchema);
registry.register("PersonalItem", PersonalItemSchema);
registry.register("ListarMisionesResponse", ListarMisionesResponseSchema);
registry.register("MisionItem", MisionItemSchema);
registry.register("DetalleEmpleadoResponse", DetalleEmpleadoResponseSchema);
registry.register("EliminarEmpleadoResponse", EliminarEmpleadoResponseSchema);

// Registrar esquemas de Cuadrillas Operativas (H80 / H79 / H81)
registry.register("CrearCuadrillaInput", CrearCuadrillaInputSchema);
registry.register("CrearCuadrillaResponse", CrearCuadrillaResponseSchema);
registry.register("EditarCuadrillaInput", EditarCuadrillaInputSchema);
registry.register("EditarCuadrillaResponse", EditarCuadrillaResponseSchema);
registry.register("DetalleCuadrillaResponse", DetalleCuadrillaResponseSchema);
registry.register("ListarCuadrillasQuery", ListarCuadrillasQuerySchema);
registry.register("ListarCuadrillasResponse", ListarCuadrillasResponseSchema);
registry.register("MisionActivaIncidente", MisionActivaIncidenteSchema);
registry.register("MisionActivaCuadrilla", MisionActivaCuadrillaSchema);


// Registrar esquemas de Seguridad
registry.register("ListarRolesResponse", ListarRolesResponseSchema);
registry.register("RolDetalleResponse", RolDetalleResponseSchema);
registry.register("PermisoCatalogoItem", PermisoCatalogoItemSchema);
registry.register("ListarPermisosResponse", ListarPermisosResponseSchema);
registry.register("ActualizarPermisosRolInput", ActualizarPermisosRolInputSchema);
registry.register("ActualizarPermisosRolResponse", ActualizarPermisosRolResponseSchema);
registry.register("UsuarioActivoResponse", UsuarioActivoResponseSchema);
registry.register("LoginRequest", LoginRequestSchema);
registry.register("LoginResponse", LoginResponseSchema);

// Registrar esquemas de Avisos Call Center
registry.register("AvisosPaginadosResponse", AvisosPaginadosResponseSchema);
registry.register("AvisoDetalleResponse", AvisoDetalleResponseSchema);
registry.register("CrearAvisoInput", CrearAvisoInputSchema);
registry.register("DescartarAvisoInput", DescartarAvisoInputSchema);
registry.register("VerificarAvisoInput", VerificarAvisoInputSchema);

// Registrar esquemas de Incidentes (Chatbot, Manual, Kanban)
registry.register("CrearAvisoIncidenteInput", CrearAvisoIncidenteInputSchema);
registry.register("AvisoIncidenteResponse", AvisoIncidenteResponseSchema);
registry.register("ConsultaSeguimientoResponse", ConsultaSeguimientoResponseSchema);
registry.register("ListarIncidentesResponse", ListarIncidentesResponseSchema);
registry.register("IncidenteDetalleResponse", IncidenteDetalleResponseSchema);
registry.register("CrearIncidenteManualInput", CrearIncidenteManualInputSchema);
registry.register("CrearIncidenteManualResponse", CrearIncidenteManualResponseSchema);
registry.register("VerificarDuplicadoInput", VerificarDuplicadoInputSchema);
registry.register("VerificarDuplicadoResponse", VerificarDuplicadoResponseSchema);
registry.register("IncidenteResponse", IncidenteResponseSchema);
registry.register("IncidentesKpisResponse", IncidentesKpisResponseSchema);
registry.register("EvaluacionTerrenoInput", EvaluacionTerrenoInputSchema);
registry.register("CalcularPrioridadInput", CalcularPrioridadInputSchema);
registry.register("CalcularPrioridadResponse", CalcularPrioridadResponseSchema);
registry.register("ActualizarPrioridadIncidenteInput", ActualizarPrioridadIncidenteInputSchema);
registry.register("ActualizarPrioridadIncidenteResponse", ActualizarPrioridadIncidenteResponseSchema);
registry.register("ReporteEvaluacionTerrenoItem", ReporteEvaluacionTerrenoItemSchema);
registry.register("IncidentePrioridadActualizadaResumen", IncidentePrioridadActualizadaResumenSchema);
registry.register("MisionHitoPrioridad", MisionHitoPrioridadSchema);
registry.register("AdjuntoReporteInput", AdjuntoReporteInputSchema);
registry.register("CrearReporteVerificacionInput", CrearReporteVerificacionInputSchema);
registry.register("EnviarReporteVerificacionResponse", EnviarReporteVerificacionResponseSchema);
registry.register("MaterialConsumidoBody", MaterialConsumidoBodySchema);
registry.register("MaterialConsumidoDetalle", MaterialConsumidoDetalleSchema);
registry.register("CerrarMisionCuadrillaBody", CerrarMisionCuadrillaBodySchema);
registry.register("RecursoConsumidoActualizado", RecursoConsumidoActualizadoSchema);
registry.register("CerrarMisionCuadrillaResponse", CerrarMisionCuadrillaResponseSchema);

// Registrar esquemas de Eventos ATP (Puntos Críticos y Asistencia Social)
registry.register("ListarPuntosCriticosResponse", ListarPuntosCriticosResponseSchema);
registry.register("PuntoCriticoItemResponse", PuntoCriticoItemResponseSchema);
registry.register("CrearPuntoCriticoBody", CrearPuntoCriticoBodySchema);
registry.register("ActualizarPuntoCriticoBody", ActualizarPuntoCriticoBodySchema);
registry.register("PuntoCriticoDetalleResponse", PuntoCriticoDetalleResponseSchema);
registry.register("EliminarPuntoCriticoResponse", EliminarPuntoCriticoResponseSchema);
registry.register("FamiliaAfectadaSocial", FamiliaAfectadaSocialSchema);
registry.register("DetallesEvaluacionSocial", DetallesEvaluacionSocialSchema);
registry.register("CrearEventoAsistenciaSocialInput", CrearEventoAsistenciaSocialInputSchema);
registry.register("EventoAsistenciaSocialResponse", EventoAsistenciaSocialResponseSchema);
registry.register("ListarEventosAsistenciaSocialResponse", ListarEventosAsistenciaSocialResponseSchema);
registry.register("AsignarAsistenteSocialInput", AsignarAsistenteSocialInputSchema);
registry.register("AsignarAsistenteSocialResponse", AsignarAsistenteSocialResponseSchema);
registry.register("EventoAsistenciaSocialResumen", EventoAsistenciaSocialResumenSchema);
registry.register("DerivarAsistenciaSocialIncidenteInput", DerivarAsistenciaSocialIncidenteInputSchema);
registry.register("HitoDerivacionSocial", HitoDerivacionSocialSchema);
registry.register("DerivarAsistenciaSocialIncidenteResponse", DerivarAsistenciaSocialIncidenteResponseSchema);
registry.register("CrearEventoAtpInput", CrearEventoAtpInputSchema);
registry.register("EventoAtpResponse", EventoAtpResponseSchema);
registry.register("CrearEventoAtpResponse", CrearEventoAtpResponseSchema);

// Registrar esquemas de Misiones (HU-20 / HU-21)
registry.register("CrearMisionVerificacionInput", CrearMisionVerificacionSchema);
registry.register("CrearMisionResponse", CrearMisionResponseSchema);
registry.register("AsignarCuadrillaMisionInput", AsignarCuadrillaMisionInputSchema);
registry.register("AsignarCuadrillaMisionResponse", AsignarCuadrillaMisionResponseSchema);

// Registrar esquemas de Geolocalización y Telemetría (HU-70)
registry.register("TelemetriaPosicionPayload", TelemetriaPosicionPayloadSchema);
registry.register("TelemetriaInactivaPayload", TelemetriaInactivaPayloadSchema);
registry.register("ListarPosicionesQuery", ListarPosicionesQuerySchema);
registry.register("PosicionUnidadActiva", PosicionUnidadActivaSchema);
registry.register("PosicionesActivasResponse", PosicionesActivasResponseSchema);
registry.register("MapaCapaMeta", MapaCapaMetaSchema);
registry.register("CuadranteResumenMapa", CuadranteResumenMapaSchema);
registry.register("MisionActivaMapa", MisionActivaMapaSchema);
registry.register("IncidenteMapaItem", IncidenteMapaItemSchema);
registry.register("ListarIncidentesMapaResponse", ListarIncidentesMapaResponseSchema);
registry.register("PuntoCriticoMapaItem", PuntoCriticoMapaItemSchema);
registry.register("ListarPuntosCriticosMapaResponse", ListarPuntosCriticosMapaResponseSchema);
registry.register("RecursoMapaItem", RecursoMapaItemSchema);
registry.register("ListarRecursosMapaResponse", ListarRecursosMapaResponseSchema);
registry.register("CuadranteLimiteItem", CuadranteLimiteItemSchema);
registry.register("ListarLimitesCuadrantesResponse", ListarLimitesCuadrantesResponseSchema);

// ==========================================
// RUTAS SISTEMA / SALUD
// ==========================================

registry.registerPath({
  method: "get",
  path: "/api/health",
  summary: "Verificar estado operativo de la API",
  description: "Endpoint de health check para monitoreo de disponibilidad y liveness probe.",
  tags: ["Sistema"],
  responses: {
    200: {
      description: "Servicio operativo",
      content: {
        "application/json": {
          schema: z.object({
            status: z.string().openapi({ example: "ok" }),
            timestamp: z.string().datetime(),
          }),
        },
      },
    },
  },
});

// ==========================================
// RUTAS RECURSOS Y PERSONAL
// ==========================================

// 1. POST /api/recursos (HU-6)
registry.registerPath({
  method: "post",
  path: "/api/recursos",
  description: "Crear un nuevo recurso en el inventario logístico del SGRAI.",
  summary: "Crear recurso",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      description: "Datos del nuevo recurso a registrar",
      content: {
        "application/json": {
          schema: CrearRecursoInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Recurso creado exitosamente",
      content: {
        "application/json": {
          schema: z.object({
            message: z.string(),
            data: RecursoResponseSchema,
          }),
        },
      },
    },
    400: { description: "Datos de entrada inválidos" },
    401: { description: "No autenticado / token Bearer ausente o inválido" },
    403: { description: "No cuenta con el permiso requerido: recursos:crear" },
    500: { description: "Error interno del servidor" },
  },
});

// 2. GET /api/recursos (HU-7 / HU-50)
registry.registerPath({
  method: "get",
  path: "/api/recursos",
  summary: "Listar recursos logísticos y verificar disponibilidad",
  description:
    "Retorna una lista paginada de los recursos registrados en el inventario, incluyendo estado de disponibilidad operativa, cantidades y cuadrante territorial asociada. Accesible por perfiles con permiso recursos:leer (Administrador, Encargado, Supervisor - HU-50).",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarRecursosQuerySchema,
  },
  responses: {
    200: {
      description: "Listado paginado de recursos de inventario",
      content: {
        "application/json": {
          schema: ListarRecursosPaginadosResponseSchema,
        },
      },
    },
    400: { description: "Parámetros de consulta inválidos" },
    401: { description: "No autenticado / token o cabecera de autenticación ausente" },
    403: { description: "Acceso denegado. Se requiere permiso recursos:leer o perfil Administrador" },
    500: { description: "Error interno del servidor" },
  },
});

// ==========================================
// RUTAS SEGURIDAD (AUTENTICACIÓN, ROLES Y PERMISOS)
// ==========================================

// POST /api/seguridad/login
registry.registerPath({
  method: "post",
  path: "/api/seguridad/login",
  summary: "Iniciar sesión institucional",
  description:
    "Autentica a un funcionario u operador mediante correo o RUT y contraseña. Valida hash bcrypt, vigencia de cuenta y política de bloqueo por reintentos antes de emitir el token JWT de sesión.",
  tags: ["Seguridad / Autenticación"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: LoginRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Inicio de sesión exitoso con token JWT y perfil de usuario retornado",
      content: {
        "application/json": {
          schema: LoginResponseSchema,
        },
      },
    },
    400: { description: "Datos de solicitud inválidos o campos obligatorios faltantes" },
    401: { description: "Credenciales inválidas. Identificador o contraseña errónea" },
    403: { description: "Cuenta deshabilitada o temporalmente bloqueada por múltiples intentos fallidos" },
    500: { description: "Error interno del servidor al procesar el inicio de sesión" },
  },
});

// POST /api/seguridad/recuperar-contrasena
registry.registerPath({
  method: "post",
  path: "/api/seguridad/recuperar-contrasena",
  summary: "Solicitar recuperación de contraseña",
  description:
    "Inicia el flujo de recuperación de credenciales mediante correo institucional (@valdivia.cl) o RUT chileno. Aplica protección estricta contra enumeración de cuentas respondiendo siempre 200 OK con un mensaje genérico.",
  tags: ["Seguridad / Autenticación"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: RecuperarContrasenaRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Respuesta genérica que previene la enumeración de cuentas en el sistema",
      content: {
        "application/json": {
          schema: MensajeGenericoResponseSchema,
        },
      },
    },
    400: { description: "Cuerpo de solicitud mal formado o identificador inválido" },
    500: { description: "Error interno del servidor al procesar la solicitud" },
  },
});

// POST /api/seguridad/restablecer-contrasena
registry.registerPath({
  method: "post",
  path: "/api/seguridad/restablecer-contrasena",
  summary: "Restablecer contraseña con token de recuperación",
  description:
    "Valida el token criptográfico efímero, actualiza la contraseña con hash seguro bcrypt (factor 10), invalida el token consumido y reinicia atómicamente los contadores de bloqueo (intentos_fallidos = 0, bloqueado_hasta = NULL).",
  tags: ["Seguridad / Autenticación"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: RestablecerContrasenaRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Contraseña actualizada exitosamente y cuenta desbloqueada",
      content: {
        "application/json": {
          schema: MensajeGenericoResponseSchema,
        },
      },
    },
    400: { description: "Token inválido, expirado, ya consumido o contraseña no cumple con políticas de seguridad" },
    500: { description: "Error interno del servidor al procesar el restablecimiento" },
  },
});

// 3. GET /api/seguridad/roles
registry.registerPath({
  method: "get",
  path: "/api/seguridad/roles",
  summary: "Listar perfiles y permisos actuales",
  description:
    "Retorna el listado completo de perfiles/roles registrados con sus respectivos permisos asignados y metadatos de auditoría.",
  tags: ["Seguridad / Roles y Permisos"],
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: "Listado completo de roles y permisos",
      content: {
        "application/json": {
          schema: ListarRolesResponseSchema,
        },
      },
    },
    401: { description: "Token de autenticación Bearer ausente o inválido" },
    403: { description: "Acceso denegado. Se requiere perfil de Administrador" },
  },
});

// 3b. POST /api/seguridad/roles
registry.registerPath({
  method: "post",
  path: "/api/seguridad/roles",
  summary: "Crear un nuevo rol personalizado",
  description:
    "Crea un nuevo perfil de usuario con sus permisos iniciales. Requiere permiso 'seguridad:roles:crear' o rol Administrador.",
  tags: ["Seguridad / Roles y Permisos"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": {
          schema: CrearRolInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Rol creado exitosamente",
      content: {
        "application/json": {
          schema: CrearRolResponseSchema,
        },
      },
    },
    400: { description: "Datos inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'seguridad:roles:crear'" },
    409: { description: "Ya existe un rol con el mismo nombre o código" },
  },
});

// 4b. DELETE /api/seguridad/roles/{id}
registry.registerPath({
  method: "delete",
  path: "/api/seguridad/roles/{id}",
  summary: "Eliminar un rol existente",
  description:
    "Elimina un rol del sistema (excepto el perfil Administrador o roles con usuarios asignados). Requiere permiso 'seguridad:roles:eliminar' o rol Administrador.",
  tags: ["Seguridad / Roles y Permisos"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del rol a eliminar"),
    }),
  },
  responses: {
    200: {
      description: "Rol eliminado exitosamente",
      content: {
        "application/json": {
          schema: EliminarRolResponseSchema,
        },
      },
    },
    400: { description: "UUID inválido" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'seguridad:roles:eliminar' o intento de eliminar Administrador" },
    404: { description: "Rol no encontrado" },
    409: { description: "El rol tiene usuarios asignados" },
  },
});

// 4c. PATCH /api/seguridad/roles/{id}
registry.registerPath({
  method: "patch",
  path: "/api/seguridad/roles/{id}",
  summary: "Actualizar alcance territorial de un rol personalizado",
  description:
    "Actualiza el atributo `esGlobal` de un rol personalizado (`esSistema = false`). Solo accesible por Administradores.",
  tags: ["Seguridad / Roles y Permisos"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del rol a actualizar"),
    }),
    body: {
      content: {
        "application/json": {
          schema: ActualizarRolInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Alcance territorial del rol actualizado exitosamente",
      content: {
        "application/json": {
          schema: ActualizarRolResponseSchema,
        },
      },
    },
    400: { description: "UUID o datos inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Solo un Administrador puede modificar el alcance, o el rol es del sistema" },
    404: { description: "Rol o cuadrante no encontrado" },
    409: { description: "El rol tiene usuarios sin cuadrante y falta cuadranteIdPorDefecto" },
  },
});

// Sistema / Configuración del Sistema
registry.registerPath({
  method: "get",
  path: "/api/sistema/info",
  summary: "Obtener información del sistema y estado de servicios",
  description:
    "Retorna versión, entorno, tiempo activo y estado de PostgreSQL y Redis. Requiere permiso 'sistema:configuracion:leer'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: "Información operativa del sistema",
      content: {
        "application/json": {
          schema: SistemaInfoResponseSchema,
        },
      },
    },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:configuracion:leer'" },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/sistema/tipos-afectacion",
  summary: "Listar catálogo completo de tipos de afectación",
  description:
    "Retorna todos los tipos de afectación (activos e inactivos) para su administración. Requiere permiso 'sistema:configuracion:leer'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: "Listado de tipos de afectación",
      content: {
        "application/json": {
          schema: ListarTiposAfectacionConfigResponseSchema,
        },
      },
    },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:configuracion:leer'" },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/sistema/tipos-afectacion",
  summary: "Crear tipo de afectación",
  description:
    "Agrega un nuevo tipo de afectación al catálogo oficial. Requiere permiso 'sistema:configuracion:editar'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": {
          schema: CrearTipoAfectacionInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Tipo de afectación creado",
      content: {
        "application/json": {
          schema: TipoAfectacionConfigResponseSchema,
        },
      },
    },
    400: { description: "Datos inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:configuracion:editar'" },
    409: { description: "Nombre duplicado" },
  },
});

registry.registerPath({
  method: "patch",
  path: "/api/sistema/tipos-afectacion/{id}",
  summary: "Actualizar tipo de afectación",
  description:
    "Modifica nombre, descripción o estado activo de un tipo de afectación. Requiere permiso 'sistema:configuracion:editar'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del tipo de afectación"),
    }),
    body: {
      content: {
        "application/json": {
          schema: ActualizarTipoAfectacionInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Tipo de afectación actualizado",
      content: {
        "application/json": {
          schema: TipoAfectacionConfigResponseSchema,
        },
      },
    },
    400: { description: "Datos o UUID inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:configuracion:editar'" },
    404: { description: "No encontrado" },
    409: { description: "Nombre duplicado" },
  },
});

registry.registerPath({
  method: "delete",
  path: "/api/sistema/tipos-afectacion/{id}",
  summary: "Eliminar tipo de afectación",
  description:
    "Elimina un tipo de afectación si no está asociado a incidentes registrados. Requiere permiso 'sistema:configuracion:editar'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del tipo de afectación"),
    }),
  },
  responses: {
    200: {
      description: "Tipo de afectación eliminado",
      content: {
        "application/json": {
          schema: EliminarTipoAfectacionResponseSchema,
        },
      },
    },
    400: { description: "UUID inválido" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:configuracion:editar'" },
    404: { description: "No encontrado" },
    409: { description: "El tipo de afectación está en uso por incidentes" },
  },
});

// 4. GET /api/seguridad/roles/{id}
registry.registerPath({
  method: "get",
  path: "/api/seguridad/roles/{id}",
  summary: "Obtener detalle de perfil y sus permisos",
  description:
    "Despliega claramente los permisos, módulos y acciones a los que tiene acceso un perfil específico.",
  tags: ["Seguridad / Roles y Permisos"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del rol/perfil a consultar"),
    }),
  },
  responses: {
    200: {
      description: "Detalle del perfil y sus permisos asignados",
      content: {
        "application/json": {
          schema: RolDetalleResponseSchema,
        },
      },
    },
    400: { description: "Identificador de rol no válido (debe ser UUID)" },
    401: { description: "Token de autenticación Bearer ausente o inválido" },
    403: { description: "Acceso denegado. Se requiere perfil de Administrador" },
    404: { description: "Perfil no encontrado" },
  },
});

// 5. GET /api/seguridad/permisos (HU-5)
registry.registerPath({
  method: "get",
  path: "/api/seguridad/permisos",
  summary: "Listar catálogo completo de permisos",
  description:
    "Retorna el catálogo completo de permisos registrados en la base de datos clasificados por módulo funcional.",
  tags: ["Seguridad / Roles y Permisos"],
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: "Catálogo completo de permisos clasificados por módulo",
      content: {
        "application/json": {
          schema: ListarPermisosResponseSchema,
        },
      },
    },
    401: { description: "Token de autenticación Bearer ausente o inválido" },
    403: { description: "Acceso denegado. Se requiere perfil de Administrador" },
  },
});

// 3b. POST /api/seguridad/roles
registry.registerPath({
  method: "post",
  path: "/api/seguridad/roles",
  summary: "Crear un nuevo rol personalizado",
  description:
    "Crea un nuevo perfil de usuario con sus permisos iniciales. Requiere permiso 'seguridad:roles:crear' o rol Administrador.",
  tags: ["Seguridad / Roles y Permisos"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": {
          schema: CrearRolInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Rol creado exitosamente",
      content: {
        "application/json": {
          schema: CrearRolResponseSchema,
        },
      },
    },
    400: { description: "Datos inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'seguridad:roles:crear'" },
    409: { description: "Ya existe un rol con el mismo nombre o código" },
  },
});

// 4b. DELETE /api/seguridad/roles/{id}
registry.registerPath({
  method: "delete",
  path: "/api/seguridad/roles/{id}",
  summary: "Eliminar un rol existente",
  description:
    "Elimina un rol del sistema (excepto el perfil Administrador o roles con usuarios asignados). Requiere permiso 'seguridad:roles:eliminar' o rol Administrador.",
  tags: ["Seguridad / Roles y Permisos"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del rol a eliminar"),
    }),
  },
  responses: {
    200: {
      description: "Rol eliminado exitosamente",
      content: {
        "application/json": {
          schema: EliminarRolResponseSchema,
        },
      },
    },
    400: { description: "UUID inválido" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'seguridad:roles:eliminar' o intento de eliminar Administrador" },
    404: { description: "Rol no encontrado" },
    409: { description: "El rol tiene usuarios asignados" },
  },
});

// 4c. PATCH /api/seguridad/roles/{id}
registry.registerPath({
  method: "patch",
  path: "/api/seguridad/roles/{id}",
  summary: "Actualizar alcance territorial de un rol personalizado",
  description:
    "Actualiza el atributo `esGlobal` de un rol personalizado (`esSistema = false`). Solo accesible por Administradores.",
  tags: ["Seguridad / Roles y Permisos"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del rol a actualizar"),
    }),
    body: {
      content: {
        "application/json": {
          schema: ActualizarRolInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Alcance territorial del rol actualizado exitosamente",
      content: {
        "application/json": {
          schema: ActualizarRolResponseSchema,
        },
      },
    },
    400: { description: "UUID o datos inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Solo un Administrador puede modificar el alcance, o el rol es del sistema" },
    404: { description: "Rol o cuadrante no encontrado" },
    409: { description: "El rol tiene usuarios sin cuadrante y falta cuadranteIdPorDefecto" },
  },
});

// Sistema / Configuración del Sistema
registry.registerPath({
  method: "get",
  path: "/api/sistema/info",
  summary: "Obtener información del sistema y estado de servicios",
  description:
    "Retorna versión, entorno, tiempo activo y estado de PostgreSQL y Redis. Requiere permiso 'sistema:configuracion:leer'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: "Información operativa del sistema",
      content: {
        "application/json": {
          schema: SistemaInfoResponseSchema,
        },
      },
    },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:configuracion:leer'" },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/sistema/tipos-afectacion",
  summary: "Listar catálogo completo de tipos de afectación",
  description:
    "Retorna todos los tipos de afectación (activos e inactivos) para su administración. Requiere permiso 'sistema:configuracion:leer'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: "Listado de tipos de afectación",
      content: {
        "application/json": {
          schema: ListarTiposAfectacionConfigResponseSchema,
        },
      },
    },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:configuracion:leer'" },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/sistema/tipos-afectacion",
  summary: "Crear tipo de afectación",
  description:
    "Agrega un nuevo tipo de afectación al catálogo oficial. Requiere permiso 'sistema:configuracion:editar'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": {
          schema: CrearTipoAfectacionInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Tipo de afectación creado",
      content: {
        "application/json": {
          schema: TipoAfectacionConfigResponseSchema,
        },
      },
    },
    400: { description: "Datos inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:configuracion:editar'" },
    409: { description: "Nombre duplicado" },
  },
});

registry.registerPath({
  method: "patch",
  path: "/api/sistema/tipos-afectacion/{id}",
  summary: "Actualizar tipo de afectación",
  description:
    "Modifica nombre, descripción o estado activo de un tipo de afectación. Requiere permiso 'sistema:configuracion:editar'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del tipo de afectación"),
    }),
    body: {
      content: {
        "application/json": {
          schema: ActualizarTipoAfectacionInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Tipo de afectación actualizado",
      content: {
        "application/json": {
          schema: TipoAfectacionConfigResponseSchema,
        },
      },
    },
    400: { description: "Datos o UUID inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:configuracion:editar'" },
    404: { description: "No encontrado" },
    409: { description: "Nombre duplicado" },
  },
});

registry.registerPath({
  method: "delete",
  path: "/api/sistema/tipos-afectacion/{id}",
  summary: "Eliminar tipo de afectación",
  description:
    "Elimina un tipo de afectación si no está asociado a incidentes registrados. Requiere permiso 'sistema:configuracion:editar'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del tipo de afectación"),
    }),
  },
  responses: {
    200: {
      description: "Tipo de afectación eliminado",
      content: {
        "application/json": {
          schema: EliminarTipoAfectacionResponseSchema,
        },
      },
    },
    400: { description: "UUID inválido" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:configuracion:editar'" },
    404: { description: "No encontrado" },
    409: { description: "El tipo de afectación está en uso por incidentes" },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/sistema/cuadrantes",
  summary: "Listar cuadrantes de configuración",
  description:
    "Lista todos los cuadrantes (activos e inactivos) con coordenadas exactas, color, textura y referencias. Requiere permiso 'sistema:configuracion:leer' o 'sistema:configuracion:editar'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: "Listado de cuadrantes del sistema",
      content: {
        "application/json": {
          schema: ListarCuadrantesConfigResponseSchema,
        },
      },
    },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:configuracion:leer'" },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/sistema/cuadrantes",
  summary: "Crear cuadrante",
  description:
    "Crea un nuevo cuadrante validando >= 4 coordenadas (sin límite máximo), color hexadecimal, textura y validez geométrica en PostGIS. Requiere permiso 'sistema:configuracion:editar'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": {
          schema: CrearCuadranteInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Cuadrante creado exitosamente",
      content: {
        "application/json": {
          schema: CuadranteConfigResponseSchema,
        },
      },
    },
    400: { description: "Datos o geometría inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:configuracion:editar'" },
    409: { description: "Código o nombre duplicado" },
  },
});

registry.registerPath({
  method: "patch",
  path: "/api/sistema/cuadrantes/{id}",
  summary: "Actualizar cuadrante",
  description:
    "Actualiza metadatos, color, textura, estado activo o coordenadas (>= 4) de un cuadrante. Requiere permiso 'sistema:configuracion:editar'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del cuadrante"),
    }),
    body: {
      content: {
        "application/json": {
          schema: ActualizarCuadranteInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Cuadrante actualizado",
      content: {
        "application/json": {
          schema: CuadranteConfigResponseSchema,
        },
      },
    },
    400: { description: "Datos, UUID o geometría inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:configuracion:editar'" },
    404: { description: "Cuadrante no encontrado" },
    409: { description: "Código o nombre duplicado" },
  },
});

registry.registerPath({
  method: "delete",
  path: "/api/sistema/cuadrantes/{id}",
  summary: "Eliminar cuadrante",
  description:
    "Elimina un cuadrante si no está referenciado por otros registros del sistema. Requiere permiso 'sistema:configuracion:editar'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del cuadrante"),
    }),
  },
  responses: {
    200: {
      description: "Cuadrante eliminado",
      content: {
        "application/json": {
          schema: EliminarCuadranteResponseSchema,
        },
      },
    },
    400: { description: "UUID inválido" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:configuracion:editar'" },
    404: { description: "Cuadrante no encontrado" },
    409: { description: "El cuadrante tiene registros asociados en el sistema" },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/sistema/auditoria",
  summary: "Listar eventos de auditoría del sistema",
  description:
    "Consulta paginada y filtrable del registro inmutable de auditoría de cambios y seguridad. Requiere permiso 'sistema:auditoria:leer' o perfil Administrador.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarAuditoriaQuerySchema,
  },
  responses: {
    200: {
      description: "Listado paginado de eventos de auditoría",
      content: {
        "application/json": {
          schema: ListarAuditoriaResponseSchema,
        },
      },
    },
    400: { description: "Parámetros de consulta inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:auditoria:leer'" },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/sistema/auditoria/filtros",
  summary: "Obtener opciones de filtros para auditoría del sistema",
  description:
    "Retorna catálogos de módulos, acciones, severidades, códigos de eventos y usuarios responsables. Requiere permiso 'sistema:auditoria:leer'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: "Opciones de filtros de auditoría",
      content: {
        "application/json": {
          schema: FiltrosAuditoriaResponseSchema,
        },
      },
    },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:auditoria:leer'" },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/sistema/auditoria/exportar",
  summary: "Exportar auditoría del sistema en formato CSV",
  description:
    "Descarga hasta 5.000 registros de auditoría filtrados en formato CSV UTF-8 protegido contra CSV Formula Injection. Requiere permiso 'sistema:auditoria:leer'.",
  tags: ["Sistema / Configuración"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ExportarAuditoriaQuerySchema,
  },
  responses: {
    200: {
      description: "Archivo CSV de auditoría",
      content: {
        "text/csv": {
          schema: z.string(),
        },
      },
    },
    400: { description: "Parámetros de exportación inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso 'sistema:auditoria:leer'" },
  },
});

// 6. PUT /api/seguridad/roles/{id}/permisos (HU-5)
registry.registerPath({
  method: "put",
  path: "/api/seguridad/roles/{id}/permisos",
  summary: "Actualizar permisos de un perfil",
  description:
    "Actualiza masiva y atómicamente los permisos asignados a un rol institucional específico mediante una lista de UUIDs.",
  tags: ["Seguridad / Roles y Permisos"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del rol/perfil a actualizar"),
    }),
    body: {
      description: "Lista de identificadores de permisos a asociar al perfil",
      content: {
        "application/json": {
          schema: ActualizarPermisosRolInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Permisos actualizados correctamente en la base de datos",
      content: {
        "application/json": {
          schema: ActualizarPermisosRolResponseSchema,
        },
      },
    },
    400: {
      description:
        "Identificador de rol no válido (debe ser UUID), payload inválido, permisos inexistentes o intento de revocar permiso crítico al Administrador",
    },
    401: { description: "Token de autenticación Bearer ausente o inválido" },
    403: { description: "Acceso denegado. Se requiere perfil de Administrador" },
    404: { description: "Perfil no encontrado" },
  },
});

// 7. GET /api/seguridad/usuario-activo (HU-5)
registry.registerPath({
  method: "get",
  path: "/api/seguridad/usuario-activo",
  summary: "Obtener usuario autenticado y permisos dinámicos",
  description:
    "Retorna los datos del usuario en sesión, su rol y la lista de todos los códigos de permisos asignados dinámicamente en tiempo real.",
  tags: ["Seguridad / Roles y Permisos"],
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: "Datos del usuario activo y sus permisos dinámicos obtenidos exitosamente",
      content: {
        "application/json": {
          schema: UsuarioActivoResponseSchema,
        },
      },
    },
    401: { description: "Token de autenticación Bearer ausente o usuario no registrado" },
    403: { description: "Acceso denegado o usuario inactivo en el sistema" },
    500: { description: "Error interno del servidor" },
  },
});

// ==========================================
// RUTAS AVISOS (CALL CENTER - HU-52)
// ==========================================

// 5. GET /api/incidentes/avisos
registry.registerPath({
  method: "get",
  path: "/api/incidentes/avisos",
  summary: "Listar avisos para Call Center con filtros multicriterio",
  description:
    "Retorna una lista paginada de avisos ordenados por mayor tiempo de espera calculando minutosEnEspera. Admite filtros combinados por cuadrante territorial, estado operativo, canal de origen y búsqueda textual libre. Requiere permiso incidentes:avisos:leer.",
  tags: ["Incidentes / Avisos"],
  security: [{ BearerAuth: [] }],
  request: {
    headers: z.object({
      authorization: z.string().describe("Token Bearer JWT de sesión"),
    }),
    query: ListarAvisosQuerySchema,
  },
  responses: {
    200: {
      description: "Listado paginado de avisos",
      content: {
        "application/json": {
          schema: AvisosPaginadosResponseSchema,
        },
      },
    },
    400: { description: "Parámetros de consulta inválidos" },
    401: { description: "No autenticado o token Bearer inválido/expirado" },
    403: { description: "Acceso denegado. Permiso 'incidentes:avisos:leer' requerido" },
    500: { description: "Error interno del servidor" },
  },
});

// 6. GET /api/incidentes/avisos/{id}
registry.registerPath({
  method: "get",
  path: "/api/incidentes/avisos/{id}",
  summary: "Obtener detalle completo de un aviso",
  description:
    "Retorna información detallada de un aviso incluyendo coordenadas, informante y evidencia multimedia adjunta.",
  tags: ["Incidentes / Avisos"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del aviso"),
    }),
  },
  responses: {
    200: {
      description: "Detalle del aviso encontrado",
      content: {
        "application/json": {
          schema: AvisoDetalleResponseSchema,
        },
      },
    },
    404: { description: "Aviso no encontrado" },
  },
});

// 7. POST y PATCH /api/incidentes/avisos/{id}/verificar
registry.registerPath({
  method: "post",
  path: "/api/incidentes/avisos/{id}/verificar",
  summary: "Verificar y promover aviso a incidente",
  description:
    "Transforma atómicamente un aviso preliminar en un incidente formal ICS con bloqueo pesimista. Requiere permiso incidentes:avisos:verificar. Admite POST y PATCH.",
  tags: ["Incidentes / Avisos"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del aviso a verificar"),
    }),
    headers: z.object({
      authorization: z.string().describe("Token Bearer JWT"),
    }),
    body: {
      content: {
        "application/json": {
          schema: VerificarAvisoInputSchema,
        },
      },
    },
  },
  responses: {
    200: { description: "Aviso verificado y promovido a incidente exitosamente" },
    400: { description: "Datos de entrada inválidos" },
    401: { description: "No autenticado o token Bearer inválido/expirado" },
    403: { description: "No cuenta con el permiso requerido: incidentes:avisos:verificar" },
    404: { description: "Aviso no encontrado" },
    409: { description: "El aviso ya fue verificado o descartado previamente" },
    500: { description: "Error interno del servidor" },
  },
});

// 8. POST y PATCH /api/incidentes/avisos/{id}/descartar
registry.registerPath({
  method: "post",
  path: "/api/incidentes/avisos/{id}/descartar",
  summary: "Descartar aviso motivado",
  description:
    "Descarta un aviso no procedente registrando la justificación obligatoria del operador. Requiere permiso incidentes:avisos:descartar. Admite POST y PATCH.",
  tags: ["Incidentes / Avisos"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del aviso"),
    }),
    headers: z.object({
      authorization: z.string().describe("Token Bearer JWT"),
    }),
    body: {
      content: {
        "application/json": {
          schema: DescartarAvisoInputSchema,
        },
      },
    },
  },
  responses: {
    200: { description: "Aviso descartado correctamente" },
    400: { description: "Justificación de descarte inválida o faltante" },
    401: { description: "No autenticado o token Bearer inválido/expirado" },
    403: { description: "No cuenta con el permiso requerido: incidentes:avisos:descartar" },
    404: { description: "Aviso no encontrado" },
    409: { description: "El aviso ya fue procesado previamente" },
    500: { description: "Error interno del servidor" },
  },
});

// ==========================================
// RUTAS INCIDENTES (CHATBOT, MANUAL, KANBAN)
// ==========================================

// 9. POST /api/incidentes/avisos (Chatbot informante)
registry.registerPath({
  method: "post",
  path: "/api/incidentes/avisos",
  description:
    "Permite al chatbot registrar un nuevo reporte de emergencia ciudadana con generación de código numérico de 8 dígitos y detección de duplicados.",
  summary: "Registrar aviso de incidente (Chatbot Informante)",
  tags: ["Incidentes"],
  request: {
    body: {
      description: "Datos consolidados del flujo conversacional del informante",
      content: {
        "application/json": {
          schema: CrearAvisoIncidenteInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Aviso de incidente registrado exitosamente como nuevo reporte",
      content: {
        "application/json": {
          schema: z.object({
            message: z.string(),
            data: AvisoIncidenteResponseSchema,
          }),
        },
      },
    },
    200: {
      description: "Reporte detectado como duplicado; se retorna el código de seguimiento existente",
      content: {
        "application/json": {
          schema: z.object({
            message: z.string(),
            data: AvisoIncidenteResponseSchema,
          }),
        },
      },
    },
    400: { description: "Datos de entrada inválidos" },
    500: { description: "Error interno del servidor" },
  },
});

// 10. POST /api/incidentes/manual (HU-53)
registry.registerPath({
  method: "post",
  path: "/api/incidentes/manual",
  description:
    "Permite a operadores de Call Center y funcionarios ingresar un incidente directamente en estado REPORTADO con autoverificación implícita.",
  summary: "Ingreso manual de incidente (Call Center / Terreno)",
  tags: ["Incidentes"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      description: "Datos del incidente ingresado manualmente",
      content: {
        "application/json": {
          schema: CrearIncidenteManualInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Incidente manual registrado exitosamente",
      content: {
        "application/json": {
          schema: CrearIncidenteManualResponseSchema,
        },
      },
    },
    400: { description: "Datos de entrada inválidos" },
    401: { description: "No autenticado / token Bearer ausente o inválido" },
    403: { description: "No cuenta con el permiso requerido: crear_incidente_manual" },
    409: { description: "Conflicto por duplicados cercanos" },
    500: { description: "Error interno del servidor" },
  },
});

// 11. POST /api/incidentes/verificar-duplicado (HU-53)
registry.registerPath({
  method: "post",
  path: "/api/incidentes/verificar-duplicado",
  description:
    "Permite al Call Center consultar incidentes cercanos activos en un radio espacial para alertar visualmente antes de enviar el formulario.",
  summary: "Consultar duplicados para ingreso manual",
  tags: ["Incidentes"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      description: "Parámetros de búsqueda espacial de incidentes cercanos",
      content: {
        "application/json": {
          schema: VerificarDuplicadoInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Consulta de duplicados completada exitosamente",
      content: {
        "application/json": {
          schema: VerificarDuplicadoResponseSchema,
        },
      },
    },
    400: { description: "Datos de entrada inválidos" },
    401: { description: "No autenticado / token Bearer ausente o inválido" },
    403: { description: "No cuenta con el permiso requerido: crear_incidente_manual" },
    500: { description: "Error interno del servidor" },
  },
});

// 12. GET /api/incidentes/avisos/seguimiento/{codigo}
registry.registerPath({
  method: "get",
  path: "/api/incidentes/avisos/seguimiento/{codigo}",
  description:
    "Permite al ciudadano informante consultar el estado de avance de su reporte mediante su código de seguimiento numérico.",
  summary: "Consultar seguimiento de aviso",
  tags: ["Incidentes"],
  request: {
    params: z.object({
      codigo: z.string().describe("Código de seguimiento numérico de 8 dígitos"),
    }),
  },
  responses: {
    200: {
      description: "Estado del aviso obtenido exitosamente",
      content: {
        "application/json": {
          schema: z.object({
            message: z.string(),
            data: ConsultaSeguimientoResponseSchema,
          }),
        },
      },
    },
    400: { description: "Código de seguimiento inválido o no proporcionado" },
    404: { description: "No se encontró ningún reporte con el código de seguimiento indicado" },
    500: { description: "Error interno del servidor" },
  },
});

// 13. GET /api/incidentes/tipos
registry.register("TipoIncidenteCatalogoItem", TipoIncidenteCatalogoItemSchema);
registry.register("ListarTiposIncidenteResponse", ListarTiposIncidenteResponseSchema);

registry.registerPath({
  method: "get",
  path: "/api/incidentes/tipos",
  description:
    "Retorna el listado de opciones de afectación válidas para poblar los botones de respuesta rápida en el chatbot, o el catálogo detallado de la tabla tipo_incidente si se envía ?catalogo=true o ?detallado=true.",
  summary: "Obtener catálogo de tipos de afectación",
  tags: ["Incidentes"],
  request: {
    query: z.object({
      catalogo: z
        .enum(["true", "false"])
        .optional()
        .describe("Si es 'true', retorna los registros completos de la tabla tipo_incidente"),
      detallado: z
        .enum(["true", "false"])
        .optional()
        .describe("Alias de catalogo=true; retorna los registros completos de tipo_incidente"),
    }),
  },
  responses: {
    200: {
      description: "Listado de tipos de afectación o catálogo detallado de tipos de incidente",
      content: {
        "application/json": {
          schema: z.union([
            z.object({
              message: z.string(),
              data: z.array(z.string()),
            }),
            ListarTiposIncidenteResponseSchema,
          ]),
        },
      },
    },
    500: { description: "Error interno del servidor" },
  },
});

// 14. GET /api/incidentes (Tablero Kanban Paginado - HU-15 / Supervisión Solo Lectura - H47 / Filtros H51)
registry.registerPath({
  method: "get",
  path: "/api/incidentes",
  description:
    "Retorna el listado paginado de incidentes registrados en el SGRAI con filtros opcionales homogéneos de supervisión H51 (cuadranteId, estado, fechaDesde, fechaHasta, eventoAtpId, busqueda; estándar H34). Admite vista=kanban (por defecto, tablero del Encargado) o vista=supervision (H47, prioriza estados activos EN_ATENCION → VERIFICANDO → REPORTADO sobre cerrados, ordena por fecha descendente y aplica ventana por defecto de 30 días para cerrados). Requiere permiso incidentes:kanban o incidentes:leer.",
  summary: "Listar incidentes paginados (Kanban Encargado, Supervisión H47 y Filtros H51)",
  tags: ["Incidentes"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarIncidentesQuerySchema,
  },
  responses: {
    200: {
      description: "Listado de incidentes y metadatos de paginación obtenidos exitosamente",
      content: {
        "application/json": {
          schema: ListarIncidentesResponseSchema,
        },
      },
    },
    400: { description: "Parámetros de consulta no válidos (incluye rango fechaDesde/fechaHasta inválido)" },
    401: { description: "No autenticado / token Bearer ausente o inválido" },
    403: { description: "No cuenta con ninguno de los permisos requeridos: incidentes:kanban o incidentes:leer" },
    500: { description: "Error interno del servidor" },
  },
});

// 15. GET /api/incidentes/{id} (Detalle de Incidente - HU-15 / Drawer Solo Lectura - H47)
registry.registerPath({
  method: "get",
  path: "/api/incidentes/{id}",
  description:
    "Obtiene la información exhaustiva de un incidente específico, incluyendo informante, cuadrante, misiones operativas, bitácora de hitos, reportes técnicos y recursos asociados. Requiere permiso incidentes:kanban o incidentes:leer. Para perfiles que solo poseen incidentes:leer (ej. SUPERVISOR), el RUT y teléfono del informante se entregan enmascarados y se omiten los metadatos telefónicos de Asterisk.",
  summary: "Consultar detalle completo de un incidente",
  tags: ["Incidentes"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("Identificador UUID del incidente"),
    }),
  },
  responses: {
    200: {
      description: "Detalle completo del incidente obtenido exitosamente",
      content: {
        "application/json": {
          schema: IncidenteDetalleResponseSchema,
        },
      },
    },
    400: { description: "Identificador de incidente no válido (debe ser UUID)" },
    401: { description: "No autenticado" },
    403: { description: "No autorizado / requiere permiso incidentes:kanban o incidentes:leer" },
    404: { description: "Incidente no encontrado" },
    500: { description: "Error interno del servidor" },
  },
});

// 15a. PATCH /api/incidentes/{id} (HU-86: Resolución formal del incidente)
registry.register("ResolverIncidenteInput", ResolverIncidenteInputSchema);
registry.register("ResolverIncidenteResponse", ResolverIncidenteResponseSchema);
registry.register("ResolverIncidenteConflicto", ResolverIncidenteConflictoSchema);
registry.register("MisionResolucionEstado", MisionResolucionEstadoSchema);

registry.registerPath({
  method: "patch",
  path: "/api/incidentes/{id}",
  summary: "Declarar formalmente un incidente como RESUELTO (HU-86)",
  description:
    "Permite al Encargado del Centro de Mando declarar formalmente un incidente como RESUELTO, cerrando su ciclo operativo. Requiere que el incidente se encuentre en estado EN_ATENCION, que tenga al menos una misión táctica registrada, que no mantenga misiones activas (PLANIFICADA, DESPACHADA, EN_CURSO) y que exista al menos una misión efectiva en estado COMPLETADA o CANCELADA. Las misiones históricas en estado terminal RECHAZADA no bloquean la resolución. Si no tiene misiones (INCIDENTE_SIN_MISIONES), existe alguna misión abierta (MISIONES_ABIERTAS) o todas sus misiones fueron rechazadas sin una efectiva cerrada (INCIDENTE_SIN_MISIONES_EFECTIVAS), responde 409 Conflict con el detalle correspondiente. Persiste atómicamente incidente.estado = 'RESUELTO' y fecha_cierre = CURRENT_TIMESTAMP, y emite el evento WebSocket 'incidente:actualizado' con nuevoEstado = 'RESUELTO' a las salas operativas del Centro de Mando y a las salas de las unidades asociadas. Requiere el permiso RBAC 'incidentes:kanban'.",
  tags: ["Incidentes"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("Identificador UUID del incidente"),
    }),
    body: {
      required: true,
      description: "Estado terminal al que se desea transicionar el incidente",
      content: {
        "application/json": {
          schema: ResolverIncidenteInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Incidente declarado RESUELTO exitosamente",
      content: {
        "application/json": {
          schema: ResolverIncidenteResponseSchema,
        },
      },
    },
    400: { description: "Identificador UUID o cuerpo de petición inválido" },
    401: { description: "No autenticado / token Bearer ausente o inválido" },
    403: { description: "No autorizado / falta permiso incidentes:kanban" },
    404: { description: "Incidente no encontrado" },
    409: {
      description:
        "Conflicto: el incidente no está EN_ATENCION, ya fue resuelto, no tiene misiones tácticas registradas, no registra misiones efectivas COMPLETADA/CANCELADA o existen misiones tácticas abiertas",
      content: {
        "application/json": {
          schema: ResolverIncidenteConflictoSchema,
        },
      },
    },
    500: { description: "Error interno del servidor" },
  },
});

// 15b. PATCH /api/incidentes/{id}/tipologia (HU-37: Reclasificación tipológica en terreno)
registry.register("ReclasificarTipologiaInput", ReclasificarTipologiaInputSchema);
registry.register("IncidenteReclasificadoResumen", IncidenteReclasificadoResumenSchema);
registry.register("MisionHitoTipologia", MisionHitoTipologiaSchema);
registry.register("ReclasificarTipologiaResponse", ReclasificarTipologiaResponseSchema);

registry.registerPath({
  method: "patch",
  path: "/api/incidentes/{id}/tipologia",
  summary: "Reclasificar tipología de incidente en terreno (HU-37)",
  description:
    "Permite a la patrulla verificadora reclasificar técnicamente la tipología del incidente tras la evaluación presencial en terreno, corrigiendo tipificaciones ciudadanas inexactas. Requiere que la misión asignada haya sido aceptada previamente (estado EN_CURSO) y justificación obligatoria del cambio. Actualiza atómicamente incidente.tipo_incidente_id y sincroniza incidente.tipo_afectacion, registra el hito en mision_hito ('Tipología reclasificada en terreno a: [Nombre del Tipo]. Justificación: [Motivo]') y emite el evento WebSocket 'incidente:actualizado' a la sala 'sala:encargados'. Requiere el permiso RBAC 'misiones:terreno:verificar'.",
  tags: ["Incidentes"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("Identificador UUID del incidente"),
    }),
    body: {
      description: "Datos requeridos para la reclasificación: nuevo tipo de incidente y justificación técnica",
      content: {
        "application/json": {
          schema: ReclasificarTipologiaInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Tipología del incidente reclasificada exitosamente en terreno",
      content: {
        "application/json": {
          schema: ReclasificarTipologiaResponseSchema,
        },
      },
    },
    400: { description: "Datos de entrada inválidos o tipo de incidente inactivo" },
    401: { description: "No autenticado" },
    403: { description: "No autorizado / falta permiso misiones:terreno:verificar o pertenece a otra patrulla" },
    404: { description: "Incidente, tipo de incidente o misión no encontrados" },
    409: { description: "Conflicto: la misión no ha sido aceptada todavía (debe encontrarse en estado EN_CURSO)" },
    500: { description: "Error interno del servidor" },
  },
});

// 16. GET /api/personal (Listar empleados/personal - H34 / H11 / H26)
registry.registerPath({
  method: "get",
  path: "/api/personal",
  description:
    "Lista y busca empleados y personal del SGRAI con filtros territoriales (cuadranteId), estado operativo (disponibilidad actual), cargo, especialidad, rol (rolId o rolCodigo, ej. ASISTENTE_SOCIAL) y búsqueda textual, con paginación estándar y cómputo de casos FIBE asignados (H26). La disponibilidad se expone siempre presente (reside en `usuario.estado_operativo`); `disponible_terreno` es `null` cuando el usuario no possui ficha de terreno.",
  summary: "Listar empleados y personal",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    headers: z.object({
      authorization: z.string().describe("Token Bearer JWT de sesión con permiso personal:leer, personal:gestionar o personal:crear"),
    }),
    query: ListarPersonalQuerySchema,
  },
  responses: {
    200: {
      description: "Lista paginada de empleados y personal obtenida exitosamente",
      content: {
        "application/json": {
          schema: ListarPersonalResponseSchema,
        },
      },
    },
    400: { description: "Parámetros de consulta inválidos" },
    401: { description: "No autenticado: token de sesión ausente o expirado" },
    403: {
      description:
        "Acceso denegado: requiere personal:leer, personal:gestionar o personal:crear; al consultar rol ASISTENTE_SOCIAL también requiere asistencia_social:leer",
    },
    500: { description: "Error interno del servidor" },
  },
});

// 17. POST /api/personal (HU-10: Registrar Nuevo Funcionario)
registry.registerPath({
  method: "post",
  path: "/api/personal",
  description:
    "Registra a un nuevo funcionario o empleado municipal en el sistema SGRAI, aprovisionando su cuenta institucional con su disponibilidad inicial (`usuario.estado_operativo`) y opcionalmente su ficha de terreno si su rol o funciones lo requieren.",
  summary: "Registrar nuevo funcionario",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    headers: z.object({
      authorization: z.string().describe("Token Bearer JWT de sesión con rol Administrador"),
    }),
    body: {
      description: "Datos personales, asignación institucional y credenciales del nuevo funcionario",
      content: {
        "application/json": {
          schema: RegistrarEmpleadoSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Funcionario registrado exitosamente",
      content: {
        "application/json": {
          schema: RegistrarEmpleadoResponseSchema,
        },
      },
    },
    400: { description: "Rol o cuadrante inexistente o datos de solicitud inválidos" },
    401: { description: "No autorizado: Token de sesión ausente o expirado" },
    403: { description: "Acceso denegado: Se requiere perfil de Administrador" },
    409: { description: "Conflicto: RUT o correo electrónico ya registrado en el sistema" },
    422: { description: "Error de validación de campos o RUT con dígito verificador inválido" },
    500: { description: "Error interno del servidor al procesar el registro" },
  },
});

// 17. PATCH /api/personal/{id} (HU-12: Modificar Empleado)
registry.registerPath({
  method: "patch",
  path: "/api/personal/{id}",
  description:
    "Modifica los datos de un empleado, actualizando concurrentemente la información general de usuario y la ficha operativa de personal.",
  summary: "Modificar empleado y ficha operativa",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del usuario o de la ficha de personal"),
    }),
    body: {
      description: "Datos a actualizar del empleado",
      content: {
        "application/json": {
          schema: ModificarEmpleadoSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Empleado actualizado exitosamente",
      content: {
        "application/json": {
          schema: ActualizarEmpleadoResponseSchema,
        },
      },
    },
    400: { description: "Rol o cuadrante inexistente o datos inválidos" },
    404: { description: "Empleado no encontrado" },
    409: { description: "Conflicto: Correo electrónico o RUT ya registrado" },
    422: { description: "Error de validación de campos" },
    500: { description: "Error interno del servidor" },
  },
});

// GET /api/personal/{id} (Obtener detalle de empleado)
registry.registerPath({
  method: "get",
  path: "/api/personal/{id}",
  description:
    "Consulta los datos detallados de un empleado por ID (usuario_id o personal_id). La disponibilidad (estado operativo) se obtiene de `usuario.estado_operativo`.",
  summary: "Obtener detalle de empleado",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    headers: z.object({
      authorization: z.string().describe("Token Bearer JWT de sesión con permiso personal:leer, personal:gestionar o personal:crear"),
    }),
    params: z.object({
      id: z.string().uuid().describe("UUID del usuario o de la ficha de personal"),
    }),
  },
  responses: {
    200: {
      description: "Detalle del empleado obtenido exitosamente",
      content: {
        "application/json": {
          schema: DetalleEmpleadoResponseSchema,
        },
      },
    },
    400: { description: "Identificador inválido (debe ser un UUID válido)" },
    401: { description: "No autenticado: token de sesión ausente o expirado" },
    403: { description: "Acceso denegado: requiere personal:leer, personal:gestionar o personal:crear" },
    404: { description: "Empleado no encontrado" },
    409: { description: "Conflicto con el recurso" },
    500: { description: "Error interno del servidor" },
  },
});

// DELETE /api/personal/{id} (HU-13: Baja Lógica de Empleado)
registry.registerPath({
  method: "delete",
  path: "/api/personal/{id}",
  description:
    "Ejecuta la baja lógica (soft-delete) de un empleado o funcionario en SGRAI, desactivando al usuario y marcando personal inactivo.",
  summary: "Baja lógica de empleado",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del usuario o de la ficha de personal"),
    }),
  },
  responses: {
    200: {
      description: "Empleado dado de baja exitosamente",
      content: {
        "application/json": {
          schema: EliminarEmpleadoResponseSchema,
        },
      },
    },
    400: { description: "Identificador inválido o solicitud incorrecta" },
    401: { description: "No autenticado o cabecera de autenticación ausente/inválida" },
    403: { description: "Acceso denegado: se requiere rol de Administrador" },
    404: { description: "Empleado no encontrado" },
    409: { description: "Conflicto: empleado en misión o patrulla activa" },
    500: { description: "Error interno del servidor" },
  },
});

// 18. GET /api/catalogos (Catálogos de roles, cuadrantes, cargos y especialidades)
registry.registerPath({
  method: "get",
  path: "/api/catalogos",
  description:
    "Retorna los catálogos de referencia activos (roles, cuadrantes, especialidades y cargos) para alimentar selectores en los frontends.",
  summary: "Obtener catálogos de referencia",
  tags: ["Recursos y Personal"],
  responses: {
    200: {
      description: "Catálogos de referencia obtenidos exitosamente",
      content: {
        "application/json": {
          schema: CatalogosResponseSchema,
        },
      },
    },
    500: { description: "Error interno del servidor" },
  },
});

// 19. GET /api/recursos/{id} (HU-8)
registry.registerPath({
  method: "get",
  path: "/api/recursos/{id}",
  summary: "Obtener detalle completo de un recurso logístico",
  description:
    "Retorna la información completa pre-cargada de un recurso (cantidades, disponibilidad operativa, cuadrante territorial y auditoría) para alimentar el formulario de edición. Accesible por perfil de Administrador.",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    params: RecursoIdParamSchema,
  },
  responses: {
    200: {
      description: "Detalle completo del recurso",
      content: {
        "application/json": {
          schema: RecursoDetalleResponseSchema,
        },
      },
    },
    400: {
      description: "Identificador de recurso inválido",
    },
    401: {
      description: "No autenticado / token Bearer ausente o inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere perfil de Administrador",
    },
    404: {
      description: "Recurso no encontrado",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

// 20. PUT /api/recursos/{id} (HU-8)
registry.registerPath({
  method: "put",
  path: "/api/recursos/{id}",
  summary: "Editar características de un recurso logístico",
  description:
    "Modifica inventario físico, ubicación geográfica, detalles técnicos y estado operativo del recurso. Notifica en tiempo real vía WebSockets (Socket.io) a las salas de Encargado y Supervisor. Mantiene inmutable el tipo de recurso (esIndividual).",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    params: RecursoIdParamSchema,
    body: {
      content: {
        "application/json": {
          schema: ActualizarRecursoInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Recurso actualizado exitosamente",
      content: {
        "application/json": {
          schema: z.object({
            message: z.string(),
            data: RecursoDetalleResponseSchema,
          }),
        },
      },
    },
    400: {
      description: "Datos de entrada inválidos o inventario menor a unidades en uso en terreno",
    },
    401: {
      description: "No autenticado / token Bearer ausente o inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere perfil de Administrador",
    },
    404: {
      description: "Recurso no encontrado",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

// 20. GET /api/misiones (H34 / H48 / H51 / H60: Listado de misiones para Encargado y Supervisor)
registry.registerPath({
  method: "get",
  path: "/api/misiones",
  summary: "Listar misiones operativas con filtros y paginación (H24 / H34 / H48 / H51 / H60)",
  description:
    "Retorna una lista paginada de misiones operativas del SGRAI para Encargado (H34), Supervisor en modo solo lectura (H48) y el historial de misiones finalizadas H24. Admite filtros homogéneos H51 por estado, tipo táctico, prioridad, cuadrante territorial efectiva, rango de fechas en zona America/Santiago, Evento ATP (H60) y búsqueda textual sanitizada sobre misión, incidente, evento/prevención, recuperación, Evento ATP y unidad ejecutora. Para el historial H24 (estado=COMPLETADA u ordenarPor=fechaCierre), fechaDesde/fechaHasta filtran sobre mision.fecha_cierre; en listados activos o generales filtran sobre mision.creado_en. Cada ítem incluye el funcionario evaluador del último informe técnico de terreno (mayor version_reporte). Requiere permiso `misiones:leer`. La compatibilidad PWA con permisos de terreno solo permite consultar misiones activas de la propia unidad mediante patrullaId o cuadrillaId, excluyendo COMPLETADA.",
  tags: ["Misiones"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarMisionesQuerySchema,
  },
  responses: {
    200: {
      description: "Listado de misiones y metadatos de paginación obtenidos exitosamente",
      content: {
        "application/json": {
          schema: ListarMisionesResponseSchema,
        },
      },
    },
    400: { description: "Parámetros de consulta inválidos (incluye rango fechaDesde/fechaHasta inválido)" },
    401: { description: "No autenticado o token ausente/inválido" },
    403: {
      description:
        "Permisos insuficientes. El listado general e historial requieren `misiones:leer`; las consultas PWA por unidad propia aceptan `misiones:terreno:verificar`, `misiones:terreno:ejecutar` o `reportes:crear`, pero nunca habilitan el historial COMPLETADA ni unidades ajenas.",
    },
    500: { description: "Error interno del servidor" },
  },
});

// POST /api/misiones (HU-20: Patrulla Verificadora | HU-21: Cuadrilla Operativa y liberación de patrulla)
registry.registerPath({
  method: "post",
  path: "/api/misiones",
  summary: "Despachar misión operativa a patrulla verificadora (HU-20) o cuadrilla operativa (HU-21)",
  description:
    "Crea y despacha una misión en estado DESPACHADA. Si recibe `patrullaId` (HU-20), despacha una patrulla verificadora disponible sobre un incidente REPORTADO (cambiando el incidente a VERIFICANDO y la patrulla a EN_VERIFICACION). Si recibe `cuadrillaId` o `tipoMision: 'ATENCION_CUADRILLA'` (HU-21 / HU-44), despacha una cuadrilla disponible sobre un incidente en REPORTADO, VERIFICANDO o EN_ATENCION (apoyo adicional con misión distinta), opcionalmente incorpora `recursosAdicionales` permanentes a la dotación activa de la cuadrilla en `cuadrilla_recurso`, desactiva alertas previas de apoyo satisfechas (regla A3) y aplica la Regla §3.2 ICS para relevar la patrulla verificadora previa si aún no estaba liberada.",
  tags: ["Misiones"],
  security: [{ BearerAuth: [] }],
  request: {
    headers: z.object({
      authorization: z.string().optional().describe("Token Bearer JWT de sesión"),
    }),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.union([CrearMisionVerificacionSchema, AsignarCuadrillaMisionInputSchema]),
        },
      },
    },
  },
  responses: {
    201: {
      description: "Misión despachada exitosamente (verificación por patrulla o atención por cuadrilla)",
      content: {
        "application/json": {
          schema: z.union([CrearMisionResponseSchema, AsignarCuadrillaMisionResponseSchema]),
        },
      },
    },
    400: {
      description: "Datos de entrada inválidos o formato JSON malformado",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    401: {
      description: "No autenticado / token ausente o inválido",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    403: {
      description: "Permisos insuficientes (requiere misiones:asignar)",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    404: {
      description: "Incidente, patrulla o cuadrilla no encontrados",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    409: {
      description:
        "Conflicto: la patrulla o cuadrilla no está disponible o el incidente no se encuentra en estado compatible",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    500: {
      description: "Error interno del servidor al procesar la misión",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
  },
});

// 21. DELETE /api/recursos/{id} (HU-9)
registry.registerPath({
  method: "delete",
  path: "/api/recursos/{id}",
  summary: "Eliminar recurso del inventario (borrado lógico)",
  description:
    "Aplica un borrado lógico (soft delete) a un recurso existente registrando fecha, hora y usuario responsable. Impide la eliminación con código 409 Conflict si el recurso está actualmente en uso en terreno o asignado a una misión activa / cuadrilla. Emite evento WebSocket 'recurso:eliminado' a los clientes conectados.",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    params: RecursoIdParamSchema,
  },
  responses: {
    200: {
      description: "Recurso eliminado exitosamente (baja lógica aplicada)",
      content: {
        "application/json": {
          schema: EliminarRecursoResponseSchema,
        },
      },
    },
    400: {
      description: "Identificador de recurso inválido",
    },
    401: {
      description: "No autenticado / token Bearer ausente o inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere perfil de Administrador",
    },
    404: {
      description: "Recurso no encontrado o ya dado de baja",
    },
    409: {
      description: "Conflicto operativo: el recurso está asignado a una misión activa o cuadrilla en terreno",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

// 22. GET /api/misiones/{id} (HU-17: Detalle Completo de Misión)
registry.register("RechazarMisionBody", RechazarMisionBodySchema);
registry.register("RechazarMisionResponse", RechazarMisionResponseSchema);
registry.register("AceptarMisionInput", AceptarMisionInputSchema);
registry.register("MisionHitoRegistrado", MisionHitoRegistradoSchema);
registry.register("AceptarMisionResponse", AceptarMisionResponseSchema);

registry.registerPath({
  method: "post",
  path: "/api/misiones/{id}/aceptar",
  summary: "Confirmar y aceptar misión asignada desde terreno (HU-36 / HU-40)",
  description:
    "Permite al Delegado de Cuadrilla (HU-40) o a la patrulla verificadora (HU-36) confirmar y aceptar la misión asignada desde su dispositivo móvil (PWA). Para cuadrillas (`ATENCION_CUADRILLA`, requiere permiso `misiones:terreno:ejecutar`): ejecuta una transacción atómica que (1) actualiza `mision.estado` de `DESPACHADA` a `EN_CURSO` fijando `fecha_inicio = CURRENT_TIMESTAMP`, (2) actualiza `cuadrilla.estado = 'EN_MISION'`, (3) actualiza `incidente.estado = 'EN_ATENCION'`, (4) registra el hito `'Asignación Aceptada por Cuadrilla'` (`MISION_ACEPTADA`) en `mision_hito`, y emite los eventos WebSocket `incidente:actualizado` y `mision:actualizada` hacia el Centro de Mando. Para patrullas verificadoras (`VERIFICACION`, requiere permiso `misiones:terreno:verificar`), mantiene `patrulla_verificadora.estado = 'EN_VERIFICACION'` e `incidente.estado = 'VERIFICANDO'` registrando `'Misión Aceptada por Patrulla'`.",
  tags: ["Misiones"],
  security: [{ BearerAuth: [] }],
  request: {
    headers: z.object({
      authorization: z.string().optional().describe("Token Bearer JWT de sesión de terreno (Delegado de Cuadrilla o Patrulla)"),
    }),
    params: z.object({
      id: MisionIdParamSchema,
    }),
    body: {
      required: false,
      description: "Coordenadas GPS opcionales al momento de confirmar la aceptación en la PWA",
      content: {
        "application/json": {
          schema: AceptarMisionInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Misión aceptada exitosamente y hito registrado en bitácora",
      content: {
        "application/json": {
          schema: AceptarMisionResponseSchema,
        },
      },
    },
    400: { description: "El identificador de la misión no es un UUID válido o las coordenadas son inválidas" },
    401: { description: "No autenticado o token de sesión inválido/expirado" },
    403: {
      description:
        "Acceso denegado. Se requiere el permiso 'misiones:terreno:ejecutar' (cuadrilla) o 'misiones:terreno:verificar' (patrulla) y pertenecer a la unidad asignada",
    },
    404: { description: "No se encontró ninguna misión con el identificador proporcionado" },
    409: {
      description:
        "Conflicto de estado: la misión no se encuentra en estado 'DESPACHADA' (ej. ya fue aceptada o cancelada), la unidad está dada de baja o el incidente está cerrado",
    },
    500: { description: "Error interno del servidor" },
  },
});
registry.register("ReportarCierreRecuperacionInput", ReportarCierreRecuperacionInputSchema);
registry.register("ReportarCierreRecuperacionResponse", ReportarCierreRecuperacionResponseSchema);
registry.registerPath({
  method: "post",
  path: "/api/misiones/{id}/reportar-cierre-recuperacion",
  summary: "Reportar cierre de operativo de recuperación desde terreno (Patrulla)",
  description:
    "Permite a la patrulla asignada a un operativo de recuperación en ejecución enviar el resumen de cierre y el detalle de insumos consumidos, dejando el operativo listo para confirmación formal en el Centro de Mando.",
  tags: ["Misiones"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: MisionIdParamSchema,
    }),
    body: {
      content: {
        "application/json": {
          schema: ReportarCierreRecuperacionInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Reporte de cierre registrado y notificado al Centro de Mando",
      content: {
        "application/json": {
          schema: ReportarCierreRecuperacionResponseSchema,
        },
      },
    },
    400: { description: "Datos inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Acceso denegado" },
    404: { description: "Misión no encontrada" },
    409: { description: "Conflicto de estado operativo" },
    500: { description: "Error interno del servidor" },
  },
});
registry.register("MisionDetalleCompleto", MisionDetalleCompletoSchema);
registry.register("MisionDetalleResponse", MisionDetalleResponseSchema);

registry.registerPath({
  method: "get",
  path: "/api/misiones/{id}",
  description:
    "Obtiene la información exhaustiva de una misión operativa específica, incluyendo el incidente asociado, punto de prevención, evento de prevención, operativo de recuperación, Evento ATP vinculado, la cuadrilla o patrulla asignada con sus recursos, la bitácora de tiempos y los reportes de terreno levantados con su evidencia multimedia.",
  summary: "Consultar detalle completo de una misión operativa",
  tags: ["Misiones"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: MisionIdParamSchema,
    }),
  },
  responses: {
    200: {
      description: "Detalle completo de la misión obtenido exitosamente",
      content: {
        "application/json": {
          schema: MisionDetalleResponseSchema,
        },
      },
    },
    400: { description: "El identificador de la misión proporcionado no es un UUID válido" },
    401: { description: "No autenticado / cabecera Authorization ausente o inválida" },
    403: {
      description:
        "No cuenta con ninguno de los permisos requeridos: misiones:leer, misiones:terreno:verificar, misiones:terreno:ejecutar o reportes:crear",
    },
    404: { description: "Misión no encontrada" },
    500: { description: "Error interno del servidor" },
  },
});

// 22b. GET /api/misiones/{id}/hitos (HU-23: Timeline Cronológico de Hitos de Misión)
registry.register("RegistradoPorHito", RegistradoPorHitoSchema);
registry.register("MisionHitoTimelineItem", MisionHitoTimelineItemSchema);
registry.register("ListarHitosMisionResponse", ListarHitosMisionResponseSchema);

registry.registerPath({
  method: "get",
  path: "/api/misiones/{id}/hitos",
  summary: "Listar hitos cronológicos de una misión operativa (HU-23)",
  description:
    "Consulta la trazabilidad cronológica de hitos persistidos en `mision_hito` para una misión específica, ordenados ascendentemente por `(creado_en ASC, id ASC)`, con fecha y hora local chilena (`America/Santiago`), funcionario responsable (`registradoPorId` / `registradoPor`) y coordenadas GPS opcionales para visualización en mapa. Requiere autenticación Bearer JWT y el permiso RBAC `misiones:leer`.",
  tags: ["Misiones"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: MisionIdParamSchema,
    }),
  },
  responses: {
    200: {
      description:
        "Hitos cronológicos obtenidos exitosamente (retorna `data: []` si la misión existe y aún no registra hitos)",
      content: {
        "application/json": {
          schema: ListarHitosMisionResponseSchema,
        },
      },
    },
    400: { description: "El identificador de la misión proporcionado no es un UUID válido" },
    401: { description: "No autenticado o cabecera Authorization Bearer ausente/inválida" },
    403: { description: "Acceso denegado. Se requiere el permiso RBAC 'misiones:leer'" },
    404: { description: "No se encontró ninguna misión con el identificador proporcionado" },
    500: { description: "Error interno del servidor" },
  },
});

// 22.b. POST /api/misiones/{id}/llegada (HU-42: Reporte de llegada a terreno por delegado de cuadrilla)
registry.registerPath({
  method: "post",
  path: "/api/misiones/{id}/llegada",
  summary: "Reportar llegada a terreno de la cuadrilla (HU-42)",
  description:
    "Permite al Delegado de cuadrilla reportar el arribo del equipo a terreno capturando coordenadas GPS y hora actual mediante Geolocation API. Registra el hito LLEGADA_TERRENO en mision_hito, transiciona la misión a EN_CURSO, fija fecha_inicio para el cálculo de tiempos de respuesta, actualiza la última ubicación del personal activo de la cuadrilla y emite el evento en tiempo real mision:hito_registrado hacia la línea de tiempo del Centro de Mando.",
  tags: ["Misiones"],
  security: [{ BearerAuth: [] }],
  request: {
    headers: z.object({
      authorization: z.string().optional().describe("Token Bearer JWT de sesión"),
    }),
    params: z.object({
      id: MisionIdParamSchema,
    }),
    body: {
      required: true,
      description: "Coordenadas geográficas GPS actuales y observaciones de terreno",
      content: {
        "application/json": {
          schema: ReportarLlegadaBodySchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Llegada a terreno reportada exitosamente e hito registrado",
      content: {
        "application/json": {
          schema: ReportarLlegadaResponseSchema,
        },
      },
    },
    400: {
      description: "Coordenadas inválidas, datos mal formados o misión sin cuadrilla",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    401: {
      description: "No autenticado o token ausente/inválido",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    403: {
      description:
        "Acceso denegado: se requiere permiso misiones:terreno:ejecutar y ser el delegado asignado",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    404: {
      description: "Misión no encontrada",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    409: {
      description:
        "Conflicto: la llegada ya fue reportada previamente o la misión/cuadrilla/incidente se encuentra en estado inválido",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    500: {
      description: "Error interno del servidor",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
  },
});

// 22. GET /api/incidentes/kpis (HU-18)
registry.registerPath({
  method: "get",
  path: "/api/incidentes/kpis",
  summary: "Obtener contadores y KPIs de incidentes del día",
  description:
    "Retorna los contadores numéricos consolidados de incidentes agrupados por los 5 estados canónicos (REPORTADO, VERIFICANDO, EN_ATENCION, NO_ABORDABLE, RESUELTO) para el día indicado o la fecha actual en Valdivia/Chile (America/Santiago). Admite filtrado opcional por cuadrante territorial.",
  tags: ["Incidentes"],
  security: [{ BearerAuth: [] }],
  request: {
    query: IncidentesKpisQuerySchema,
  },
  responses: {
    200: {
      description: "Contadores de incidentes del día obtenidos exitosamente",
      content: {
        "application/json": {
          schema: IncidentesKpisResponseSchema,
        },
      },
    },
    400: {
      description: "Parámetros de consulta inválidos",
    },
    401: {
      description: "No autenticado / token Bearer ausente o inválido",
    },
    403: {
      description: "Acceso denegado. Permiso insuficiente",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});


// ==========================================
// RUTAS EVENTOS ATP (PUNTOS CRÍTICOS Y PREVENCIÓN)
// ==========================================
registry.register("PuntoCriticoItem", PuntoCriticoItemResponseSchema);
registry.register("ListarPuntosCriticosResponse", ListarPuntosCriticosResponseSchema);
registry.register("EliminarPuntoCriticoResponse", EliminarPuntoCriticoResponseSchema);

// 23. GET /api/puntos-criticos (HU-57)
registry.registerPath({
  method: "get",
  path: "/api/puntos-criticos",
  summary: "Listar puntos críticos y sectores vulnerables",
  description:
    "Retorna la colección paginada de puntos críticos y sectores vulnerables monitoreados en Valdivia. Admite filtros por cuadrante, prioridad, estado activo y búsqueda textual. Requiere rol Administrador.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarPuntosCriticosQuerySchema,
  },
  responses: {
    200: {
      description: "Colección paginada de puntos críticos obtenida exitosamente",
      content: {
        "application/json": {
          schema: ListarPuntosCriticosResponseSchema,
        },
      },
    },
    400: {
      description: "Parámetros de consulta inválidos",
    },
    401: {
      description: "No autenticado. Se requiere cabecera de autenticación válida",
    },
    403: {
      description: "Acceso denegado. Se requiere perfil de Administrador con permiso puntos_criticos:leer",
    },
    500: {
      description: "Error interno del servidor al procesar la solicitud",
    },
  },
});

// 23. POST /api/puntos-criticos (HU-58)
registry.registerPath({
  method: "post",
  path: "/api/puntos-criticos",
  summary: "Crear nuevo punto crítico o sector vulnerable",
  description:
    "Registra un nuevo punto crítico o sector vulnerable con coordenadas PostGIS (EPSG:4326), autogenera su código correlativo institucional y emite notificación en tiempo real vía Socket.io. Requiere rol Administrador con permiso puntos_criticos:crear.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      description: "Datos requeridos para la creación del punto crítico",
      content: {
        "application/json": {
          schema: CrearPuntoCriticoBodySchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Punto crítico creado exitosamente",
      content: {
        "application/json": {
          schema: PuntoCriticoDetalleResponseSchema,
        },
      },
    },
    400: {
      description: "Datos de creación inválidos o cuadrante no encontrada",
    },
    401: {
      description: "No autenticado. Se requiere cabecera de autenticación válida",
    },
    403: {
      description: "Acceso denegado. Se requiere perfil de Administrador con permiso puntos_criticos:crear",
    },
    409: {
      description: "Conflicto por código duplicado",
    },
    500: {
      description: "Error interno del servidor al procesar la solicitud",
    },
  },
});

// 24. GET /api/puntos-criticos/{id} (HU-55)
registry.registerPath({
  method: "get",
  path: "/api/puntos-criticos/{id}",
  summary: "Obtener detalle de punto crítico para edición",
  description:
    "Retorna el detalle completo de un punto crítico específico con su cuadrante territorial y auditoría para precargar el formulario de edición. Requiere rol Administrador.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    params: PuntoCriticoIdParamSchema,
  },
  responses: {
    200: {
      description: "Detalle del punto crítico obtenido exitosamente",
      content: {
        "application/json": {
          schema: PuntoCriticoDetalleResponseSchema,
        },
      },
    },
    400: {
      description: "Identificador de punto crítico inválido",
    },
    401: {
      description: "No autenticado. Se requiere cabecera de autenticación válida",
    },
    403: {
      description: "Acceso denegado. Se requiere perfil de Administrador",
    },
    404: {
      description: "Punto crítico no encontrado",
    },
    500: {
      description: "Error interno del servidor al procesar la solicitud",
    },
  },
});

// 24. PUT /api/puntos-criticos/{id} (HU-55)
registry.registerPath({
  method: "put",
  path: "/api/puntos-criticos/{id}",
  summary: "Editar características y ubicación de un punto crítico",
  description:
    "Modifica los datos y la ubicación geográfica (PostGIS EPSG:4326) de un punto crítico comunal. El código institucional es inmutable. Permite actualizar la ubicación en cualquier momento y emite notificación reactiva vía Socket.io a la central, supervisores y cuadrillas/patrullas.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    params: PuntoCriticoIdParamSchema,
    body: {
      description: "Campos actualizables del punto crítico",
      content: {
        "application/json": {
          schema: ActualizarPuntoCriticoBodySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Punto crítico actualizado exitosamente",
      content: {
        "application/json": {
          schema: PuntoCriticoDetalleResponseSchema,
        },
      },
    },
    400: {
      description: "Parámetros de edición o formato inválidos",
    },
    401: {
      description: "No autenticado. Se requiere cabecera de autenticación válida",
    },
    403: {
      description: "Acceso denegado. Se requiere perfil de Administrador con permiso puntos_criticos:editar",
    },
    404: {
      description: "Punto crítico no encontrado",
    },
    409: {
      description: "Conflicto operativo: no es posible editar un punto crítico que se encuentra desactivado del sistema",
    },
    500: {
      description: "Error interno del servidor al procesar la solicitud",
    },
  },
});

// 25. DELETE /api/puntos-criticos/{id} (HU-56)
registry.registerPath({
  method: "delete",
  path: "/api/puntos-criticos/{id}",
  summary: "Desactivar punto crítico (borrado lógico)",
  description:
    "Aplica un borrado lógico (soft delete) a un punto crítico comunal registrando la fecha, hora y el identificador del usuario Administrador responsable. Impide la eliminación con código 409 Conflict si existen misiones preventivas activas (PLANIFICADA, DESPACHADA, EN_CURSO) o patrullas asignadas. Emite un evento en tiempo real vía Socket.io ('punto_critico:eliminado') para la actualización reactiva del mapa interactivo y la tabla.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    params: PuntoCriticoIdParamSchema,
    headers: z.object({
      authorization: z
        .string()
        .optional()
        .describe("Token Bearer JWT de sesión"),
    }),
  },
  responses: {
    200: {
      description: "Punto crítico desactivado exitosamente (baja lógica aplicada)",
      content: {
        "application/json": {
          schema: EliminarPuntoCriticoResponseSchema,
        },
      },
    },
    400: {
      description: "Identificador UUID de punto crítico inválido",
    },
    401: {
      description: "Cabecera de autenticación ausente o token no válido",
    },
    403: {
      description: "Acceso denegado. Se requiere perfil de Administrador con permiso puntos_criticos:eliminar",
    },
    404: {
      description: "Punto crítico no encontrado o ya dado de baja",
    },
    409: {
      description: "Conflicto operativo: existen misiones preventivas activas en curso o patrullas asignadas en el lugar",
    },
    500: {
      description: "Error interno del servidor al procesar la solicitud",
    },
  },
});

// ==========================================
// RUTAS EVENTOS ATP (RECUPERACIÓN Y PREVENCIÓN)
// ==========================================

// 26. POST /api/eventos-atp/recuperacion (HU-29)
registry.register("CrearEventoRecuperacionInput", CrearEventoRecuperacionInputSchema);
registry.register("EventoRecuperacion", EventoRecuperacionResponseSchema);
registry.register("CrearEventoRecuperacionResponse", CrearEventoRecuperacionResponseSchema);
registry.register("OperativoRecuperacionItem", OperativoRecuperacionItemSchema);
registry.register("ListarRecuperacionesResponse", ListarRecuperacionesResponseSchema);

registry.registerPath({
  method: "post",
  path: "/api/eventos-atp/recuperacion",
  summary: "Crear evento de recuperación y despachar patrulla con recursos logísticos (HU-29)",
  description:
    "Permite al Encargado de operaciones generar un nuevo evento territorial de recuperación, asignando una patrulla verificadora disponible y recursos de inventario para su entrega directa en terreno, sin requerir la existencia formal de un incidente previo.",
  tags: ["Eventos ATP / Recuperación"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      description: "Datos del evento de recuperación, sector geográfico, patrulla y recursos solicitados",
      content: {
        "application/json": {
          schema: CrearEventoRecuperacionInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Evento de recuperación registrado exitosamente y patrulla despachada",
      content: {
        "application/json": {
          schema: CrearEventoRecuperacionResponseSchema,
        },
      },
    },
    400: {
      description: "Datos de entrada inválidos o faltantes en el payload",
    },
    401: {
      description: "No autenticado / token Bearer ausente o inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'recuperacion:crear'",
    },
    404: {
      description: "Patrulla, recurso o Evento ATP no encontrado en el sistema",
    },
    409: {
      description:
        "Conflicto operativo: Patrulla no disponible, stock insuficiente en bodega o Evento ATP no está ACTIVO",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

// GET /api/eventos-atp/recuperacion (HU-73 / H34 / H60)
registry.registerPath({
  method: "get",
  path: "/api/eventos-atp/recuperacion",
  summary: "Listar operativos de recuperación post-desastre (H73 / H34)",
  description:
    "Retorna una lista paginada y filtrable de todos los operativos de recuperación registrados para seguimiento en el Centro de Incidentes bajo el estándar H34 (page, limit, total, totalPages), con soporte de filtro por Evento ATP (eventoAtpId) y desglose de insumos y recursos.",
  tags: ["Eventos ATP / Recuperación"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarRecuperacionesQuerySchema,
  },
  responses: {
    200: {
      description: "Listado de operativos de recuperación obtenido exitosamente",
      content: {
        "application/json": {
          schema: ListarRecuperacionesResponseSchema,
        },
      },
    },
    400: {
      description: "Parámetros de consulta o paginación inválidos",
    },
    401: {
      description: "No autenticado o token JWT inválido",
    },
    403: {
      description:
        "Acceso denegado. Se requiere permiso 'recuperacion:leer', 'misiones:leer', 'recuperacion:crear', 'misiones:asignar' o 'eventos_atp:vincular'",
    },
    500: {
      description: "Error interno del servidor al procesar la consulta",
    },
  },
});

// 27. GET /api/eventos-atp/recuperacion/{id} (HU-32 / HU-73 / HU-74 / H60)
registry.register("RecuperacionDetalleResponse", RecuperacionDetalleResponseSchema);

registry.registerPath({
  method: "get",
  path: "/api/eventos-atp/recuperacion/{id}",
  summary: "Obtener detalle completo de operativo de recuperación (HU-32 / HU-73 / HU-74)",
  description:
    "Retorna la información exhaustiva de un operativo de recuperación: recursos detallados asignados, eventoAtpId vinculado, misión táctica, patrulla en terreno, fecha estimada de término y la línea de tiempo unificada del historial.",
  tags: ["Eventos ATP / Recuperación"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: RecuperacionIdParamSchema,
    }),
  },
  responses: {
    200: {
      description: "Detalle del operativo de recuperación obtenido exitosamente",
      content: {
        "application/json": {
          schema: RecuperacionDetalleResponseSchema,
        },
      },
    },
    400: {
      description: "Identificador UUID de operativo inválido",
    },
    401: {
      description: "No autenticado / sesión ausente o expirada",
    },
    403: {
      description:
        "Acceso denegado. Se requiere permiso 'recuperacion:leer', 'misiones:leer', 'recuperacion:crear', 'misiones:asignar' o 'eventos_atp:vincular'",
    },
    404: {
      description: "Operativo de recuperación no encontrado",
    },
    500: {
      description: "Error interno del servidor al consultar el operativo",
    },
  },
});

// PATCH /api/eventos-atp/recuperacion/{id} (HU-74)
registry.register("EditarEventoRecuperacionInput", EditarEventoRecuperacionInputSchema);
registry.register("EditarEventoRecuperacionResponse", EditarEventoRecuperacionResponseSchema);

registry.registerPath({
  method: "patch",
  path: "/api/eventos-atp/recuperacion/{id}",
  summary: "Editar planificación de un operativo de recuperación activo (HU-74)",
  description:
    "Permite al Encargado modificar la descripción de tareas, fecha estimada de término, dotación de insumos/recursos y/o patrulla verificadora asignada a un operativo de recuperación activo. Bloquea la edición con 409 Conflict si el operativo está en estado COMPLETADA o CANCELADA, libera la patrulla anterior si no tiene otras misiones activas, registra auditoría (actualizado_en, actualizado_por_id) y hito de reasignación, sincroniza la descripción de la misión vinculada y emite eventos en tiempo real ('recuperacion:actualizada', 'recurso:actualizado', 'patrulla:actualizada', 'mision:asignada', 'mision:reasignada').",
  tags: ["Eventos ATP / Recuperación"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: RecuperacionIdParamSchema,
    }),
    body: {
      description: "Campos de planificación a actualizar (al menos uno requerido)",
      content: {
        "application/json": {
          schema: EditarEventoRecuperacionInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Planificación del operativo de recuperación actualizada exitosamente",
      content: {
        "application/json": {
          schema: EditarEventoRecuperacionResponseSchema,
        },
      },
    },
    400: {
      description: "Datos de entrada inválidos, UUID inválido o fecha estimada anterior a la creación",
    },
    401: {
      description: "No autenticado / token Bearer ausente o inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'recuperacion:crear', 'recuperacion:editar' o rol Encargado",
    },
    404: {
      description: "Operativo de recuperación, patrulla o recurso no encontrado",
    },
    409: {
      description: "Conflicto: operativo en estado COMPLETADA/CANCELADA, patrulla no disponible o stock insuficiente en bodega",
    },
    500: {
      description: "Error interno del servidor al procesar la edición del operativo",
    },
  },
});

// POST /api/eventos-atp/recuperacion/{id}/cerrar (HU-75)
registry.register("CerrarRecuperacionInput", CerrarRecuperacionInputSchema);
registry.register("CerrarRecuperacionResponse", CerrarRecuperacionResponseSchema);

registry.registerPath({
  method: "post",
  path: "/api/eventos-atp/recuperacion/{id}/cerrar",
  summary: "Concluir formalmente un operativo de recuperación en ejecución (HU-75)",
  description:
    "Decreta la conclusión formal de un operativo de recuperación en estado EN_EJECUCION. Transiciona atómicamente el operativo a COMPLETADA registrando el resumen de cierre, reintegra los remanentes no consumidos al inventario (cantidad_inventario), cierra la misión táctica asociada, libera la patrulla verificadora si no tiene otras misiones activas y emite 'recuperacion:actualizada', 'recurso:actualizado', 'patrulla:actualizada' y 'mision:actualizada'.",
  tags: ["Eventos ATP / Recuperación"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: RecuperacionIdParamSchema,
    }),
    body: {
      description: "Resumen formal de cierre y detalle opcional de unidades consumidas por recurso",
      content: {
        "application/json": {
          schema: CerrarRecuperacionInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Operativo de recuperación concluido exitosamente",
      content: {
        "application/json": {
          schema: CerrarRecuperacionResponseSchema,
        },
      },
    },
    400: {
      description: "Datos de entrada inválidos, UUID inválido o consumo reportado inválido",
    },
    401: {
      description: "No autenticado / sesión ausente o expirada",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'recuperacion:cerrar'",
    },
    404: {
      description: "Operativo de recuperación no encontrado",
    },
    409: {
      description: "Conflicto: el operativo no se encuentra en estado EN_EJECUCION",
    },
    500: {
      description: "Error interno del servidor al cerrar el operativo",
    },
  },
});

// 28. POST /api/eventos-atp/recuperacion/{id}/asignar (HU-32)
registry.register("AsignarRecursosRecuperacionInput", AsignarRecursosRecuperacionInputSchema);
registry.register("AsignarRecursosRecuperacionResponse", AsignarRecursosRecuperacionResponseSchema);

registry.registerPath({
  method: "post",
  path: "/api/eventos-atp/recuperacion/{id}/asignar",
  summary: "Asignar patrulla y recursos logísticos a evento de recuperación (HU-32)",
  description:
    "Permite al Encargado asignar una patrulla verificadora disponible y recursos de bodega con control transaccional estricto FOR UPDATE (§3.6), creando una misión táctica de recuperación y transicionando la patrulla a EN_RECUPERACION.",
  tags: ["Eventos ATP / Recuperación"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: RecuperacionIdParamSchema,
    }),
    body: {
      description: "Patrulla verificadora a despachar y listado de recursos logísticos solicitados",
      content: {
        "application/json": {
          schema: AsignarRecursosRecuperacionInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Patrulla y recursos logísticos asignados exitosamente al evento de recuperación",
      content: {
        "application/json": {
          schema: AsignarRecursosRecuperacionResponseSchema,
        },
      },
    },
    400: { description: "Datos de entrada inválidos o activo individual con cantidad distinta de 1" },
    401: { description: "No autenticado" },
    403: { description: "Acceso denegado. Se requiere permiso 'misiones:asignar'" },
    404: { description: "Evento de recuperación, patrulla o recurso no encontrado" },
    409: { description: "Conflicto operativo: Patrulla no disponible, activo individual en mantención/asignado, o sobregiro de stock a granel" },
    500: { description: "Error interno del servidor" },
  },
});

// ==========================================
// RUTAS ASISTENCIA SOCIAL (H28)
// ==========================================

// GET /api/eventos-atp/asistencia-social (H28 / H60)
registry.registerPath({
  method: "get",
  path: "/api/eventos-atp/asistencia-social",
  description:
    "Listar eventos de asistencia social para el panel de eventos pendientes para levantamiento de FIBE, con soporte de filtro por Evento ATP (eventoAtpId).",
  summary: "Listar eventos de asistencia social",
  tags: ["Eventos ATP - Asistencia Social"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarEventosAsistenciaSocialQuerySchema,
  },
  responses: {
    200: {
      description: "Listado paginado de eventos de asistencia social",
      content: {
        "application/json": {
          schema: ListarEventosAsistenciaSocialResponseSchema,
        },
      },
    },
    400: { description: "Parámetros de consulta inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Acceso denegado. Se requiere permiso 'asistencia_social:leer'" },
    500: { description: "Error interno del servidor" },
  },
});

// POST /api/eventos-atp/asistencia-social (H28 / H60)
registry.registerPath({
  method: "post",
  path: "/api/eventos-atp/asistencia-social",
  description:
    "Registrar un nuevo evento excepcional de asistencia social para levantamiento de FIBE sin vincular a un incidente previo, con vinculación opcional a un Evento ATP ACTIVO.",
  summary: "Crear evento de asistencia social",
  tags: ["Eventos ATP - Asistencia Social"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      description: "Datos del caso excepcional de vulnerabilidad y requerimiento de FIBE",
      content: {
        "application/json": {
          schema: CrearEventoAsistenciaSocialInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Evento de asistencia social registrado exitosamente",
      content: {
        "application/json": {
          schema: z.object({
            message: z.string(),
            data: EventoAsistenciaSocialResponseSchema,
          }),
        },
      },
    },
    400: { description: "Datos de entrada inválidos o campos obligatorios faltantes" },
    401: { description: "No autenticado" },
    403: { description: "Acceso denegado. Se requiere permiso 'asistencia_social:crear'" },
    404: { description: "Asistente social, cuadrante, incidente o Evento ATP especificado no encontrado" },
    409: {
      description:
        "El usuario seleccionado no posee rol ASISTENTE_SOCIAL disponible, el Evento ATP no está ACTIVO, o el incidente ya tiene un evento de asistencia social activo",
    },
    500: { description: "Error interno del servidor" },
  },
});

// PATCH /api/eventos-atp/asistencia-social/{id} (H31 / H72)
registry.register("FinalizarCasoSocialInput", FinalizarCasoSocialInputSchema);
registry.register("FinalizarCasoSocialResponse", FinalizarCasoSocialResponseSchema);

registry.registerPath({
  method: "patch",
  path: "/api/eventos-atp/asistencia-social/{id}",
  description:
    "Operación polivalente sobre un caso de asistencia social. Si el cuerpo incluye 'asistenteSocialId', asigna un asistente social disponible (rol ASISTENTE_SOCIAL) a un evento en estado PENDIENTE y lo transiciona atómicamente a ASIGNADO (H31 / H25). Si el cuerpo incluye 'estado: FINALIZADO', cierra formalmente un caso en estado EN_EVALUACION_FIBE, persistiendo la fecha de cierre y el dictamen final opcional (H72). Ambos flujos emiten el evento WebSocket asistencia_social:actualizada.",
  summary: "Asignar asistente social o finalizar caso de asistencia social",
  tags: ["Eventos ATP - Asistencia Social"],
  security: [{ BearerAuth: [] }],
  request: {

    params: EventoAsistenciaSocialIdParamSchema,
    body: {
      required: true,
      description:
        "UUID del asistente social disponible a asignar, o estado FINALIZADO con dictamen opcional para cerrar el caso. No se permite combinar ambos ni omitir ambos campos.",
      content: {
        "application/json": {
          schema: z.union([
            AsignarAsistenteSocialInputSchema,
            FinalizarCasoSocialInputSchema,
          ]),
        },
      },
    },
  },
  responses: {
    200: {
      description:
        "Asistente social asignado (estado ASIGNADO) o caso social finalizado (estado FINALIZADO)",
      content: {
        "application/json": {
          schema: z.union([
            AsignarAsistenteSocialResponseSchema,
            FinalizarCasoSocialResponseSchema,
          ]),
        },
      },
    },
    400: {
      description:
        "Identificador o cuerpo de solicitud inválido, cuerpo ambiguo o sin intención de cierre/asignación, o dictamen superior a 2000 caracteres",
    },
    401: {
      description: "No autenticado. Se requiere 'Authorization: Bearer <token>'.",
    },
    403: {
      description:
        "Acceso denegado. Se requiere permiso 'asistencia_social:crear' (asignación) o 'asistencia_social:fibe:gestionar' (cierre). En cierre, un Asistente Social solo puede finalizar casos asignados a su propio usuario.",
    },
    404: { description: "Evento, caso o usuario asistente social no encontrado" },
    409: {
      description:
        "Conflicto de estado: el evento no está en PENDIENTE, el asistente no está disponible, o el caso no está en EN_EVALUACION_FIBE (codigo ESTADO_NO_FINALIZABLE)",
    },
    500: { description: "Error interno del servidor" },
  },
});

// PATCH /api/eventos-atp/asistencia-social/{id}/fibe (HU-71)
registry.registerPath({
  method: "patch",
  path: "/api/eventos-atp/asistencia-social/{id}/fibe",
  description:
    "Registra o actualiza los datos oficiales recopilados en terreno de la Ficha Básica de Emergencia (FIBE) para un caso de asistencia social en estado ASIGNADO o EN_EVALUACION_FIBE, validando unicidad de folio_fibe, transicionando el estado a EN_EVALUACION_FIBE, registrando auditoría y emitiendo asistencia_social:actualizada vía WebSocket.",
  summary: "Registrar Ficha Básica de Emergencia (FIBE) en caso social (HU-71)",
  tags: ["Eventos ATP - Asistencia Social"],
  security: [{ BearerAuth: [] }],
  request: {
    params: EventoAsistenciaSocialIdParamSchema,
    body: {
      description:
        "Folio oficial FIBE obligatorio y datos confirmados de integrantes evaluados, daño en vivienda y observaciones sociales",
      content: {
        "application/json": {
          schema: RegistrarFichaFibeInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Ficha FIBE registrada exitosamente; evento actualizado a estado EN_EVALUACION_FIBE",
      content: {
        "application/json": {
          schema: RegistrarFichaFibeResponseSchema,
        },
      },
    },
    400: { description: "Identificador o datos de la Ficha FIBE inválidos" },
    401: { description: "No autenticado" },
    403: {
      description:
        "Acceso denegado. Se requiere permiso 'asistencia_social:fibe:gestionar' y estar asignado al caso (o rol Administrador)",
    },
    404: { description: "Evento de asistencia social no encontrado" },
    409: {
      description:
        "Conflicto de negocio: folio_fibe duplicado en el sistema o estado del evento inválido (debe estar en ASIGNADO o EN_EVALUACION_FIBE)",
    },
    500: { description: "Error interno del servidor" },
  },
});

// GET /api/eventos-atp/asistencia-social/{id}/fibe/pdf
registry.registerPath({
  method: "get",
  path: "/api/eventos-atp/asistencia-social/{id}/fibe/pdf",
  description:
    "Genera y descarga en formato PDF oficial (A4 Horizontal) la Ficha Básica de Emergencia (FIBE) registrada en el caso de asistencia social.",
  summary: "Descargar Ficha Básica de Emergencia (FIBE) en PDF",
  tags: ["Eventos ATP - Asistencia Social"],
  security: [{ BearerAuth: [] }],
  request: {
    params: EventoAsistenciaSocialIdParamSchema,
  },
  responses: {
    200: {
      description: "Documento PDF oficial de la Ficha Básica de Emergencia (FIBE)",
      headers: {
        "Content-Disposition": {
          description: "Nombre del archivo PDF descargado",
          schema: {
            type: "string",
            example: 'attachment; filename="ficha-fibe-01.05.000001-as-2026-0001.pdf"',
          },
        },
      },
      content: {
        "application/pdf": {
          schema: z.string().openapi({
            format: "binary",
            description: "Documento PDF oficial de la Ficha FIBE (A4 Horizontal)",
          }),
        },
      },
    },
    400: { description: "Identificador de evento de asistencia social inválido" },
    401: { description: "No autenticado" },
    403: {
      description:
        "Acceso denegado. Se requiere permiso 'asistencia_social:leer' y estar asignado al caso si es Asistente Social",
    },
    404: { description: "Evento de asistencia social no encontrado" },
    409: {
      description: "El caso social aún no cuenta con una Ficha FIBE registrada",
    },
    500: { description: "Error interno del servidor" },
  },
});

// POST /api/incidentes/{id}/asistencia-social (HU-25)
registry.registerPath({
  method: "post",
  path: "/api/incidentes/{id}/asistencia-social",
  description:
    "Deriva un incidente en estado RESUELTO con afectación a personas (personas_afectadas > 0) o marca social (requiere_asistencia_social = true) hacia Asistencia Social (DGRD / FIBE), creando o actualizando un registro en evento_asistencia_social en estado ASIGNADO, copiando contacto y dirección del incidente, registrando el hito DERIVACION_ASISTENCIA_SOCIAL en mision_hito y emitiendo asistencia_social:creada vía WebSocket.",
  summary: "Derivar incidente resuelto a Asistencia Social (FIBE / DGRD) (HU-25)",
  tags: ["Incidentes", "Eventos ATP - Asistencia Social"],
  security: [{ BearerAuth: [] }],
  request: {
    headers: z.object({
      authorization: z
        .string()
        .optional()
        .openapi({ description: "Token Bearer del usuario con permiso 'asistencia_social:crear'" }),
    }),
    params: IncidenteAsistenciaSocialParamSchema,
    body: {
      required: true,
      description:
        "UUID del asistente social disponible a asignar y observaciones/prioridad opcionales",
      content: {
        "application/json": {
          schema: DerivarAsistenciaSocialIncidenteInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description:
        "Evento de asistencia social previo en estado PENDIENTE o ASIGNADO actualizado y profesional asignado en estado ASIGNADO",
      content: {
        "application/json": {
          schema: DerivarAsistenciaSocialIncidenteResponseSchema,
        },
      },
    },
    201: {
      description:
        "Nuevo evento de asistencia social creado en estado ASIGNADO a partir del incidente resuelto",
      content: {
        "application/json": {
          schema: DerivarAsistenciaSocialIncidenteResponseSchema,
        },
      },
    },
    400: { description: "Identificador de incidente o cuerpo de solicitud inválido" },
    401: { description: "No autenticado" },
    403: { description: "Acceso denegado. Se requiere permiso 'asistencia_social:crear'" },
    404: { description: "Incidente o usuario asistente social no encontrado" },
    409: {
      description:
        "Incidente no está en estado RESUELTO, no registra afectación/marca social, el profesional no posee rol ASISTENTE_SOCIAL disponible o el evento social vinculado ya está en evaluación FIBE / finalizado",
    },
    500: { description: "Error interno del servidor" },
  },
});

// ==========================================
// RUTAS PREVENCIÓN (HU-30)
// ==========================================

// 27. POST /api/eventos-atp/prevencion (HU-30)
registry.register("CrearEventoPrevencionInput", CrearEventoPrevencionInputSchema);
registry.register("CrearEventoPrevencionResponse", CrearEventoPrevencionResponseSchema);

registry.registerPath({
  method: "post",
  path: "/api/eventos-atp/prevencion",
  summary: "Crear evento de prevención territorial y despachar misión (HU-30)",
  description:
    "Registra un nuevo evento preventivo georreferenciado sobre un punto crítico o coordenadas libres en una cuadrante de Valdivia, asigna recursos opcionales del inventario, despacha una misión operativa a una patrulla verificadora disponible (actualizando su estado a EN_PREVENCION) y emite notificaciones WebSocket en tiempo real.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": {
          schema: CrearEventoPrevencionInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Evento de prevención creado y patrulla despachada exitosamente",
      content: {
        "application/json": {
          schema: CrearEventoPrevencionResponseSchema,
        },
      },
    },
    400: {
      description: "Datos de entrada inválidos para el evento de prevención",
    },
    401: {
      description: "No autenticado o token de sesión inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'prevencion:eventos:crear'",
    },
    404: {
      description: "Patrulla, cuadrante, punto crítico, recurso o Evento ATP no encontrado",
    },
    409: {
      description:
        "Conflicto: la patrulla verificadora no está disponible, stock insuficiente o el Evento ATP no está ACTIVO",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

// 27b. GET /api/eventos-atp/prevencion (H76 / H60 / Estándar H34)
registry.register("ListarEventosPrevencionQuery", ListarEventosPrevencionQuerySchema);
registry.register("ListarEventosPrevencionResponse", ListarEventosPrevencionResponseSchema);

registry.registerPath({
  method: "get",
  path: "/api/eventos-atp/prevencion",
  summary: "Listar eventos y misiones de prevención con paginación y filtros (H76 / H34)",
  description:
    "Retorna el listado paginado de eventos de prevención desplegados en puntos críticos comunales bajo el estándar H34, incluyendo cuadrante, estado, eventoAtpId, misión, patrulla o cuadrilla a cargo, recursos asignados y detalle georreferenciado PostGIS del punto crítico. Permite filtrar por eventoAtpId (H60).",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarEventosPrevencionQuerySchema,
  },
  responses: {
    200: {
      description: "Listado paginado de eventos de prevención obtenido exitosamente",
      content: {
        "application/json": {
          schema: ListarEventosPrevencionResponseSchema,
        },
      },
    },
    400: {
      description: "Parámetros de consulta inválidos (cuadranteId, estado, eventoAtpId o paginación)",
    },
    401: {
      description: "No autenticado o token de sesión inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'prevencion:eventos:leer' o 'eventos_atp:vincular'",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

// 27c. PATCH /api/eventos-atp/prevencion/{id} (H77)
registry.register("EditarEventoPrevencionInput", EditarEventoPrevencionInputSchema);
registry.register("EditarEventoPrevencionResponse", EditarEventoPrevencionResponseSchema);

registry.registerPath({
  method: "patch",
  path: "/api/eventos-atp/prevencion/{id}",
  summary: "Editar planificación y recursos de un evento de prevención activo (H77)",
  description:
    "Permite modificar nombre, descripción de tareas, prioridad, fecha estimada de finalización y recursos materiales vinculados a un evento de prevención activo (PLANIFICADA o EN_EJECUCION). Bloquea con 409 Conflict si el evento está COMPLETADA, CANCELADA o inactivo. Registra auditoría (actualizado_en, actualizado_por_id) y sincroniza inventario y misión asociada.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    params: EventoPrevencionIdParamSchema,
    body: {
      content: {
        "application/json": {
          schema: EditarEventoPrevencionInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Evento de prevención actualizado exitosamente",
      content: {
        "application/json": {
          schema: EditarEventoPrevencionResponseSchema,
        },
      },
    },
    400: {
      description: "Identificador inválido o datos de entrada inválidos",
    },
    401: {
      description: "No autenticado o token de sesión inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'prevencion:eventos:crear'",
    },
    404: {
      description: "Evento de prevención o recurso no encontrado",
    },
    409: {
      description: "El evento está en estado COMPLETADA/CANCELADA/inactivo o no hay stock suficiente",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

// 27d. GET /api/eventos-atp/prevencion/{id} (HU-33)
registry.register("EventoPrevencionDetalleResponse", EventoPrevencionDetalleResponseSchema);

registry.registerPath({
  method: "get",
  path: "/api/eventos-atp/prevencion/{id}",
  summary: "Obtener detalle completo de un evento de prevención comunal (HU-33)",
  description:
    "Consulta el detalle integral de un evento de prevención activo, incluyendo punto crítico PostGIS asociado, cuadrante municipal, historial de misiones preventivas desplegadas y recursos logísticos asignados.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    params: EventoPrevencionIdParamSchema,
  },
  responses: {
    200: {
      description: "Detalle del evento de prevención obtenido exitosamente",
      content: {
        "application/json": {
          schema: EventoPrevencionDetalleResponseSchema,
        },
      },
    },
    400: {
      description: "Identificador de evento de prevención inválido",
    },
    401: {
      description: "No autenticado o token de sesión inválido",
    },
    403: {
      description:
        "Acceso denegado. Se requiere permiso 'prevencion:eventos:leer', 'prevencion:eventos:crear', 'misiones:leer', 'misiones:asignar' o 'misiones:terreno:verificar'",
    },
    404: {
      description: "Evento de prevención no encontrado",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

// 27e. POST /api/eventos-atp/prevencion/{id}/recursos (HU-33)
registry.register("AsignarRecursosPrevencionInput", AsignarRecursosPrevencionInputSchema);
registry.register("AsignarRecursosPrevencionResponse", AsignarRecursosPrevencionResponseSchema);

registry.registerPath({
  method: "post",
  path: "/api/eventos-atp/prevencion/{id}/recursos",
  summary: "Asignar patrulla y recursos logísticos a evento de prevención (HU-33)",
  description:
    "Permite al Encargado asignar una patrulla verificadora disponible y recursos logísticos del inventario con bloqueo transaccional FOR UPDATE (§3.6), creando una misión táctica con tipo_mision = 'PREVENCION', transicionando la patrulla a EN_PREVENCION y emitiendo eventos WebSocket prevencion:actualizada y recurso:actualizado.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    params: EventoPrevencionIdParamSchema,
    body: {
      description: "Patrulla verificadora a despachar y listado de insumos/activos solicitados",
      content: {
        "application/json": {
          schema: AsignarRecursosPrevencionInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Patrulla y recursos logísticos asignados exitosamente al evento de prevención",
      content: {
        "application/json": {
          schema: AsignarRecursosPrevencionResponseSchema,
        },
      },
    },
    400: {
      description: "Datos de entrada inválidos o activo individual con cantidad distinta de 1",
    },
    401: {
      description: "No autenticado o token de sesión inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'misiones:asignar'",
    },
    404: {
      description: "Evento de prevención, patrulla verificadora o recurso no encontrado",
    },
    409: {
      description:
        "Conflicto operativo: evento cerrado/inactivo, patrulla no disponible, activo individual en mantención/asignado/no disponible o stock insuficiente",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

// 27f. POST /api/eventos-atp/prevencion/{id}/cerrar (H78)
registry.register("CerrarEventoPrevencionInput", CerrarEventoPrevencionInputSchema);
registry.register("CerrarEventoPrevencionResponse", CerrarEventoPrevencionResponseSchema);

registry.registerPath({
  method: "post",
  path: "/api/eventos-atp/prevencion/{id}/cerrar",
  summary: "Finalizar la mitigación y declarar concluido un evento de prevención (H78)",
  description:
    "Declara concluido un evento de prevención en estado EN_EJECUCION. Transiciona atómicamente el evento a COMPLETADA registrando el resumen de obras concluidas, restituye las herramientas e insumos al inventario (activos individuales íntegros; recursos a granel descuentan solo lo consumido), cierra las misiones tácticas preventivas con el hito MITIGACION_CONCLUIDA, libera cuadrillas y patrullas a DISPONIBLE si no tienen otras misiones activas y emite 'prevencion:actualizada' (accion CERRADA), 'punto_critico:actualizado', 'recurso:actualizado', 'patrulla:actualizada', 'cuadrilla:actualizada' y 'mision:actualizada'.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    params: EventoPrevencionIdParamSchema,
    body: {
      required: true,
      description:
        "Resumen formal de obras concluidas y detalle opcional de unidades consumidas por recurso",
      content: {
        "application/json": {
          schema: CerrarEventoPrevencionInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Evento de prevención finalizado exitosamente",
      content: {
        "application/json": {
          schema: CerrarEventoPrevencionResponseSchema,
        },
      },
    },
    400: {
      description:
        "Datos de entrada inválidos, UUID inválido o consumo reportado inválido (negativo, duplicado o superior a lo asignado)",
    },
    401: {
      description: "No autenticado / sesión ausente o expirada",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'prevencion:eventos:cerrar'",
    },
    404: {
      description: "Evento de prevención no encontrado",
    },
    409: {
      description:
        "Conflicto: el evento no se encuentra en estado EN_EJECUCION o está desactivado",
    },
    500: {
      description: "Error interno del servidor al cerrar el evento de prevención",
    },
  },
});

// --- Módulo: Patrullas Verificadoras (Recursos y Personal - HU-16, HU-83, HU-84 & HU-85) ---
registry.register("PatrullaItemResponse", PatrullaItemResponseSchema);
registry.register("ListarPatrullasResponse", ListarPatrullasResponseSchema);
registry.register("PatrullaDetalleResponse", PatrullaDetalleResponseSchema);
registry.register("ActualizarEstadoPatrullaInput", ActualizarEstadoPatrullaInputSchema);
registry.register("ActualizarEstadoPatrullaResponse", ActualizarEstadoPatrullaResponseSchema);
registry.register("CrearPatrullaInput", CrearPatrullaInputSchema);
registry.register("CrearPatrullaResponse", CrearPatrullaResponseSchema);
registry.register("ModificarPatrullaInput", ModificarPatrullaInputSchema);
registry.register("ModificarPatrullaResponse", ModificarPatrullaResponseSchema);
registry.register("DesactivarPatrullaResponse", DesactivarPatrullaResponseSchema);

registry.registerPath({
  method: "post",
  path: "/api/patrullas",
  summary: "Dar de alta una nueva patrulla verificadora (HU-83)",
  description:
    "Registra una nueva patrulla verificadora en estado inicial canónico DISPONIBLE, validando la unicidad del código identificador, la existencia de la cuadrante base, la disponibilidad del vehículo institucional individual asignado y la adscripción de dotación de personal con rol PATRULLA_VERIFICADORA. Emite el evento en tiempo real 'patrulla:creada' para el Centro de Mando.",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": {
          schema: CrearPatrullaInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Patrulla verificadora registrada exitosamente",
      content: {
        "application/json": {
          schema: CrearPatrullaResponseSchema,
        },
      },
    },
    400: {
      description: "Datos de entrada inválidos, error de validación Zod o funcionarios sin rol PATRULLA_VERIFICADORA",
    },
    401: {
      description: "No autenticado o token de sesión inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere perfil Administrador o permiso 'recursos:crear'",
    },
    404: {
      description: "Cuadrante base o vehículo institucional no encontrado",
    },
    409: {
      description: "Conflicto por código identificador ya registrado o vehículo institucional no disponible",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/patrullas",
  summary: "Listar patrullas verificadoras con paginación y filtros operativos (HU-16)",
  description:
    "Retorna la dotación de patrullas verificadoras de terreno con su estado operativo en tiempo real, funcionario líder, funcionarios de terreno (integrantes), cuadrante adscrita y misión/incidente activo si se encuentra en terreno. Admite filtros por cuadranteId, estado y búsqueda textual.",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarPatrullasQuerySchema,
  },
  responses: {
    200: {
      description: "Listado de patrullas verificadoras obtenido exitosamente",
      content: {
        "application/json": {
          schema: ListarPatrullasResponseSchema,
        },
      },
    },
    400: {
      description: "Parámetros de consulta inválidos",
    },
    401: {
      description: "No autenticado o token de sesión inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'misiones:leer'",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/patrullas/{id}",
  summary: "Consultar detalle unitario de una patrulla verificadora",
  description:
    "Obtiene la ficha exhaustiva de una patrulla verificadora incluyendo su dotación de personal de terreno, líder asignado, misión activa y coordenadas.",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: PatrullaIdParamSchema,
    }),
  },
  responses: {
    200: {
      description: "Detalle de patrulla obtenido exitosamente",
      content: {
        "application/json": {
          schema: PatrullaDetalleResponseSchema,
        },
      },
    },
    400: {
      description: "Identificador de patrulla inválido",
    },
    401: {
      description: "No autenticado o token inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'misiones:leer'",
    },
    404: {
      description: "Patrulla verificadora no encontrada",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

registry.registerPath({
  method: "patch",
  path: "/api/patrullas/{id}",
  summary: "Actualizar estado operativo y/o geolocalización de una patrulla (HU-16)",
  description:
    "Modifica el estado operativo canónico (DISPONIBLE, EN_VERIFICACION, EN_PREVENCION, EN_RECUPERACION, EN_MISION, NO_DISPONIBLE) y/o las coordenadas de la patrulla, notificando en tiempo real a las salas WebSocket 'encargado' y 'supervisor'.",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: PatrullaIdParamSchema,
    }),
    body: {
      content: {
        "application/json": {
          schema: ActualizarEstadoPatrullaInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Estado de la patrulla actualizado exitosamente",
      content: {
        "application/json": {
          schema: ActualizarEstadoPatrullaResponseSchema,
        },
      },
    },
    400: {
      description: "Datos de entrada o identificador inválidos",
    },
    401: {
      description: "No autenticado o token inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'misiones:leer'",
    },
    404: {
      description: "Patrulla verificadora no encontrada",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

registry.registerPath({
  method: "patch",
  path: "/api/patrullas/{id}/estado",
  summary: "Actualizar estado operativo de una patrulla (alias directo)",
  description:
    "Alias directo hacia PATCH /api/patrullas/{id} para mutación de estado operativo y/o geolocalización de una patrulla verificadora.",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: PatrullaIdParamSchema,
    }),
    body: {
      content: {
        "application/json": {
          schema: ActualizarEstadoPatrullaInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Estado de la patrulla actualizado exitosamente",
      content: {
        "application/json": {
          schema: ActualizarEstadoPatrullaResponseSchema,
        },
      },
    },
    400: {
      description: "Datos de entrada o identificador inválidos",
    },
    401: {
      description: "No autenticado o token inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'misiones:leer'",
    },
    404: {
      description: "Patrulla verificadora no encontrada",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

registry.registerPath({
  method: "put",
  path: "/api/patrullas/{id}",
  summary: "Modificar patrulla verificadora registrada (HU-84)",
  description:
    "Modifica la cuadrante municipal base, vehículo institucional asignado y dotación de personal operativo adscrito a una patrulla verificadora. Bloquea con HTTP 409 Conflict si la patrulla se encuentra en estado EN_VERIFICACION o cuenta con una misión táctica activa en terreno.",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: PatrullaIdParamSchema,
    }),
    body: {
      content: {
        "application/json": {
          schema: ModificarPatrullaInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Patrulla verificadora modificada exitosamente",
      content: {
        "application/json": {
          schema: ModificarPatrullaResponseSchema,
        },
      },
    },
    400: {
      description: "Datos de entrada inválidos o funcionarios sin rol 'PATRULLA_VERIFICADORA'",
    },
    401: {
      description: "No autenticado o token ausente",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'recursos:editar'",
    },
    404: {
      description: "Patrulla, cuadrante o vehículo no encontrado",
    },
    409: {
      description:
        "Conflicto operativo: la patrulla está en estado EN_VERIFICACION o en misión activa, o el vehículo ya se encuentra asignado",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});
registry.registerPath({
  method: "delete",
  path: "/api/patrullas/{id}",
  summary: "Desactivar patrulla verificadora mediante baja lógica (HU-85)",
  description:
    "Desactiva una patrulla verificadora marcándola inactiva (eliminado_en), liberando de forma atómica su vehículo institucional y funcionarios de dotación a estado disponible. Bloquea con 409 Conflict si está desplegada en terreno o con misión activa.",
  tags: ["Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: PatrullaIdParamSchema,
    }),
  },
  responses: {
    200: {
      description: "Patrulla verificadora desactivada exitosamente y recursos liberados",
      content: {
        "application/json": {
          schema: DesactivarPatrullaResponseSchema,
        },
      },
    },
    400: {
      description: "Identificador de patrulla inválido",
    },
    401: {
      description: "No autenticado o token ausente",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'recursos:eliminar'",
    },
    404: {
      description: "Patrulla verificadora no encontrada",
    },
    409: {
      description:
        "Conflicto: la patrulla se encuentra en estado EN_VERIFICACION o posee misiones activas",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

// H80 / H79 / H81: Listar Cuadrillas Operativas Paginadas con Filtros (H34)
registry.registerPath({
  method: "get",
  path: "/api/cuadrillas",
  summary: "Listar cuadrillas operativas con paginación y filtros (H80 / H34)",
  description:
    "Retorna el listado paginado de cuadrillas operativas con soporte para filtros de texto (busqueda/q), cuadrante municipal (cuadranteId), estado operativo y vigencia bajo el estándar H34.",
  tags: ["Cuadrillas", "Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarCuadrillasQuerySchema,
  },
  responses: {
    200: {
      description: "Listado de cuadrillas obtenido exitosamente",
      content: {
        "application/json": {
          schema: ListarCuadrillasResponseSchema,
        },
      },
    },
    400: {
      description: "Parámetros de consulta inválidos",
    },
    401: {
      description: "No autenticado o token inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'recursos:leer' o rol Administrador",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

// H79: Alta de Cuadrilla Operativa
registry.registerPath({
  method: "post",
  path: "/api/cuadrillas",
  summary: "Dar de alta una nueva cuadrilla operativa (H79)",
  description:
    "Crea una nueva cuadrilla operativa municipal asignando nombre, cuadrante y líder delegado.",
  tags: ["Cuadrillas", "Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      description: "Datos requeridos para dar de alta la cuadrilla",
      content: {
        "application/json": {
          schema: CrearCuadrillaInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Cuadrilla operativa creada exitosamente",
      content: {
        "application/json": {
          schema: CrearCuadrillaResponseSchema,
        },
      },
    },
    400: {
      description: "Datos de entrada inválidos",
    },
    401: {
      description: "No autenticado o token inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'recursos:crear' o rol Administrador",
    },
    404: {
      description: "Cuadrante o usuario delegado no encontrado",
    },
    409: {
      description: "Conflicto: nombre de cuadrilla ya existe",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

// H81 / H79 / H22: Detalle Unitario de Cuadrilla
registry.registerPath({
  method: "get",
  path: "/api/cuadrillas/{id}",
  summary: "Obtener detalle unitario de una cuadrilla operativa (H81 / H79 / H22)",
  description:
    "Retorna la información detallada de una cuadrilla consolidando su cuadrante, delegado, nómina completa de integrantes (con RUT, cargo, especialidad y teléfono de contacto), recursos y herramientas con especificaciones técnicas, y detalle de la misión en ejecución con tiempo transcurrido e incidente asociado si se encuentra EN_MISION.",
  tags: ["Cuadrillas", "Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    params: CuadrillaIdParamSchema,
    headers: z.object({
      authorization: z.string().optional().describe("Token Bearer JWT de sesión"),
    }),
  },
  responses: {
    200: {
      description: "Detalle de cuadrilla operativa obtenido exitosamente",
      content: {
        "application/json": {
          schema: DetalleCuadrillaResponseSchema,
        },
      },
    },
    400: {
      description: "Identificador de cuadrilla inválido",
    },
    401: {
      description: "No autenticado o token inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'recursos:leer' o rol Administrador",
    },
    404: {
      description: "Cuadrilla no encontrada",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

// H81: Editar Cuadrilla Operativa y Dotación
registry.registerPath({
  method: "put",
  path: "/api/cuadrillas/{id}",
  summary: "Modificar datos de una cuadrilla, reasignar delegado y ajustar dotación (H81)",
  description:
    "Permite modificar el nombre, cuadrante municipal, delegado responsable y ajustar los trabajadores y recursos asignados a la cuadrilla. Bloquea con 409 Conflict si la cuadrilla está EN_MISION.",
  tags: ["Cuadrillas", "Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    params: CuadrillaIdParamSchema,
    body: {
      description: "Datos actualizados de la cuadrilla y dotación logística",
      content: {
        "application/json": {
          schema: EditarCuadrillaInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Cuadrilla operativa actualizada exitosamente con su dotación",
      content: {
        "application/json": {
          schema: EditarCuadrillaResponseSchema,
        },
      },
    },
    400: {
      description: "Parámetros o datos de entrada inválidos",
    },
    401: {
      description: "No autenticado o token inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'recursos:editar' o rol Administrador",
    },
    404: {
      description: "Cuadrilla, cuadrante, delegado, personal o recurso no encontrado",
    },
    409: {
      description: "Conflicto: cuadrilla en misión activa o nombre duplicado",
    },
    500: {
      description: "Error interno del servidor",
    },
  },
});

// H82: Desactivar Cuadrilla Operativa (Baja Lógica)
registry.registerPath({
  method: "delete",
  path: "/api/cuadrillas/{id}",
  summary: "Desactivar cuadrilla operativa mediante baja lógica (H82)",
  description:
    "Aplica baja lógica a una cuadrilla disuelta o retirada de servicio (activo = false, eliminado_en). Desvincula recursos y brigadistas al inventario central preservando trazabilidad histórica. Rechaza con 409 Conflict si posee misiones activas.",
  tags: ["Cuadrillas", "Recursos y Personal"],
  security: [{ BearerAuth: [] }],
  request: {
    params: CuadrillaIdParamSchema,
    headers: z.object({
      authorization: z.string().optional().describe("Token Bearer JWT de sesión"),
    }),
  },
  responses: {
    200: {
      description: "Cuadrilla operativa desactivada exitosamente",
      content: {
        "application/json": {
          schema: DesactivarCuadrillaResponseSchema,
        },
      },
    },
    400: {
      description: "Identificador de cuadrilla inválido",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    401: {
      description: "No autenticado o token inválido",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'cuadrillas:eliminar' o rol Administrador",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    404: {
      description: "Cuadrilla operativa no encontrada o ya desactivada",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    409: {
      description: "Conflicto: la cuadrilla se encuentra en misión activa o posee misiones en curso",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
    500: {
      description: "Error interno del servidor",
      content: { "application/json": { schema: MensajeGenericoResponseSchema } },
    },
  },
});

// PATCH /api/terreno/notificaciones/{id}/estado (HU-35: Confirmar acuse de recibo o lectura)
registry.registerPath({
  method: "patch",
  path: "/api/terreno/notificaciones/{id}/estado",
  summary: "Confirmar acuse de recibo o lectura de notificación de misión (HU-35)",
  description:
    "Registra de forma idempotente la confirmación técnica automática ('RECIBIDA') o la interacción operativa ('LEIDA') emitida por sgrai-pwa (patrullas verificadoras y cuadrillas operativas). Emite el evento WebSocket 'notificacion:trazabilidad_actualizada' hacia la Central de Operaciones. Requiere permiso 'misiones:terreno:verificar' o 'misiones:terreno:ejecutar' y pertenencia a la patrulla o cuadrilla destinataria (salvo rol Administrador).",
  tags: ["Misiones"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: NotificacionIdParamSchema,
    }),
    body: {
      content: {
        "application/json": {
          schema: ActualizarEstadoNotificacionInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Estado de notificación actualizado exitosamente de forma idempotente",
      content: {
        "application/json": {
          schema: ActualizarEstadoNotificacionResponseSchema,
        },
      },
    },
    400: {
      description: "Identificador no es UUID válido o cuerpo con estado distinto a 'RECIBIDA' o 'LEIDA'",
    },
    401: {
      description: "No autenticado o token ausente",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'misiones:terreno:verificar' o 'misiones:terreno:ejecutar' y pertenecer a la patrulla o cuadrilla asignada",
    },
    404: {
      description: "Notificación no encontrada",
    },
    500: {
      description: "Error interno del servidor al actualizar acuse de notificación",
    },
  },
});

// GET /api/terreno/misiones/pendientes (HU-35: Reconciliación offline de misiones asignadas)
registry.registerPath({
  method: "get",
  path: "/api/terreno/misiones/pendientes",
  summary: "Consultar órdenes de misión pendientes de acuse para terreno (HU-35)",
  description:
    "Consulta las misiones asignadas a la patrulla o cuadrilla del usuario autenticado cuyas notificaciones se encuentran en 'PENDIENTE_ENVIO' o 'ENVIADA'. Utilizado por sgrai-pwa al recuperar conectividad tras operar fuera de cobertura (Arquitectura Offline-First). Requiere permiso 'misiones:terreno:verificar' o 'misiones:terreno:ejecutar'.",
  tags: ["Misiones"],
  security: [{ BearerAuth: [] }],
  request: {
    query: z.object({
      patrullaId: z.string().uuid().optional(),
      cuadrillaId: z.string().uuid().optional(),
    }),
  },
  responses: {
    200: {
      description: "Listado de misiones pendientes obtenido exitosamente",
      content: {
        "application/json": {
          schema: ListarMisionesPendientesResponseSchema,
        },
      },
    },
    401: {
      description: "No autenticado o token ausente",
    },
    403: {
      description: "Acceso denegado. Se requiere permiso 'misiones:terreno:verificar' o 'misiones:terreno:ejecutar' y pertenecer a una patrulla o cuadrilla activa",
    },
    500: {
      description: "Error interno del servidor al consultar misiones pendientes",
    },
  },
});

// POST /api/misiones/{id}/rechazar (HU-41 Cuadrilla / HU-69 Patrulla)
registry.registerPath({
  method: "post",
  path: "/api/misiones/{id}/rechazar",
  summary: "Rechazar asignación de misión en terreno (HU-41 / HU-69)",
  description:
    "Permite al Delegado de cuadrilla (permiso 'misiones:terreno:ejecutar') o a una patrulla verificadora (permiso 'misiones:terreno:verificar') rechazar una misión asignada ingresando una justificación técnica obligatoria (mínimo 5 caracteres según Regla §3.3). Ejecuta una transacción atómica que: (1) actualiza mision.estado = 'RECHAZADA' y persiste justificacion_rechazo, (2) devuelve la cuadrilla/dotación o patrulla a DISPONIBLE, (3) retorna el incidente a VERIFICANDO o REPORTADO para reasignación, y (4) registra el hito 'RECHAZADA' en mision_hito. Emite la alerta WebSocket mision:rechazada hacia la sala encargado.",
  tags: ["Misiones"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: MisionIdParamSchema,
    }),
    body: {
      required: true,
      content: {
        "application/json": {
          schema: RechazarMisionBodySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description:
        "Misión rechazada exitosamente, unidad liberada e incidente retornado para reasignación",
      content: {
        "application/json": {
          schema: RechazarMisionResponseSchema,
        },
      },
    },
    400: {
      description:
        "Datos de entrada inválidos, justificación vacía o menor a 5 caracteres (Regla §3.3), o coordenadas WGS84 inválidas",
    },
    401: {
      description: "No autenticado, token ausente o usuario inactivo",
    },
    403: {
      description:
        "Acceso denegado. Se requiere permiso 'misiones:terreno:ejecutar' (cuadrilla) o 'misiones:terreno:verificar' (patrulla) y pertenecer a la unidad asignada (o rol Administrador)",
    },
    404: {
      description: "Misión no encontrada",
    },
    409: {
      description:
        "Conflicto: la misión ya fue rechazada, no está en estado DESPACHADA, o no tiene una unidad asignada compatible",
    },
    500: {
      description: "Error interno del servidor al procesar el rechazo de la misión",
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/evidencia/adjuntos",
  tags: ["Evidencia"],
  summary: "Subir evidencia multimedia (HU-43)",
  description:
    "Permite adjuntar fotografías (JPEG, PNG, WebP), videos (MP4, WebM, MOV) o documentos técnicos (PDF) de hasta 10 MB asociados a un incidente o reporte de terreno. Requiere permiso RBAC 'reportes:crear'.",
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      required: true,
      content: {
        "multipart/form-data": {
          schema: z.object({
            file: z.string().openapi({ format: "binary", description: "Archivo multimedia o PDF (máx. 10 MB)" }),
            incidente_id: z
              .string()
              .uuid()
              .optional()
              .openapi({ description: "UUID del incidente asociado (requerido si no se envía reporte_terreno_id)" }),
            reporte_terreno_id: z
              .string()
              .uuid()
              .optional()
              .openapi({ description: "UUID del reporte de terreno asociado (requerido si no se envía incidente_id)" }),
          }),
        },
      },
    },
  },
  responses: {
    201: {
      description: "Evidencia optimizada, almacenada y registrada exitosamente en la tabla adjunto",
      content: {
        "application/json": {
          schema: AdjuntoCreadoResponseSchema,
        },
      },
    },
    400: {
      description: "Solicitud inválida: falta el archivo, archivo vacío o no se envió incidente_id ni reporte_terreno_id",
    },
    401: {
      description: "No autenticado, token ausente o usuario inactivo",
    },
    403: {
      description: "Acceso denegado. Se requiere el permiso 'reportes:crear'",
    },
    404: {
      description: "El incidente_id o reporte_terreno_id especificado no existe",
    },
    409: {
      description: "Conflicto relacional (reporte_terreno_id e incidente_id no coinciden) o incidente en estado cerrado (RESUELTO / NO_ABORDABLE)",
    },
    413: {
      description: "El archivo supera el límite máximo permitido de 10 MB",
    },
    415: {
      description: "Tipo MIME o firma binaria (magic bytes) no permitida",
    },
    500: {
      description: "Error interno del servidor al almacenar la evidencia",
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/evidencia/adjuntos",
  tags: ["Evidencia"],
  summary: "Listar evidencia multimedia por incidente o reporte de terreno (HU-43)",
  description:
    "Retorna la lista cronológica de evidencias multimedia asociadas a un incidente o reporte de terreno.",
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarAdjuntosQuerySchema,
  },
  responses: {
    200: {
      description: "Listado de archivos adjuntos asociados",
      content: {
        "application/json": {
          schema: ListarAdjuntosResponseSchema,
        },
      },
    },
    400: {
      description: "Parámetros inválidos o falta incidente_id y reporte_terreno_id",
    },
    401: {
      description: "No autenticado o token JWT inválido",
    },
    403: {
      description: "Sin permisos suficientes para consultar evidencias",
    },
    500: {
      description: "Error interno del servidor al consultar evidencias",
    },
  },
});

// 28. POST /api/eventos-atp (H61)
registry.registerPath({
  method: "post",
  path: "/api/eventos-atp",
  summary: "Crear Evento de Alerta Temprana Preventiva (ATP)",
  description:
    "Registra el marco oficial de un Evento ATP, persiste su alcance territorial en evento_atp_cuadrante dentro de una sola transacción PostgreSQL y emite el evento WebSocket evento_atp:creado a las salas administrativas, operativas y del mapa. Requiere rol Administrador o el permiso eventos_atp:crear.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      description: "Datos requeridos para crear el Evento ATP",
      required: true,
      content: {
        "application/json": {
          schema: CrearEventoAtpInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Evento ATP creado exitosamente",
      content: {
        "application/json": {
          schema: CrearEventoAtpResponseSchema,
        },
      },
    },
    400: {
      description:
        "Datos inválidos, fechas inconsistentes o cuadrantes inexistentes",
    },
    401: {
      description: "No autenticado. Se requiere cabecera Authorization válida",
    },
    403: {
      description:
        "Acceso denegado. Se requiere rol Administrador o permiso eventos_atp:crear",
    },
    409: {
      description: "Conflicto por código de Evento ATP duplicado",
    },
    500: {
      description: "Error interno del servidor al procesar la solicitud",
    },
  },
});

// ==========================================
// RUTAS EVENTOS ATP - VINCULACIÓN (H60)
// ==========================================

registry.register("ListarEventosAtpResponse", ListarEventosAtpResponseSchema);
registry.register("ObtenerEventoAtpResponse", ObtenerEventoAtpResponseSchema);
registry.register("ActualizarEventoAtpInput", ActualizarEventoAtpInputSchema);
registry.register(
  "ActualizarEventoAtpResponse",
  ActualizarEventoAtpResponseSchema
);
registry.register(
  "EliminarEventoAtpResponse",
  EliminarEventoAtpResponseSchema
);
registry.register(
  "EventoAtpConflictoEliminacion",
  EventoAtpConflictoEliminacionSchema
);
registry.register(
  "ObtenerResumenEventoAtpResponse",
  ObtenerResumenEventoAtpResponseSchema
);
registry.register("VincularEntidadesInput", VincularEntidadesInputSchema);
registry.register("VincularEntidadesResponse", VincularEntidadesResponseSchema);
registry.register("ListarEventosPrevencionResponse", ListarEventosPrevencionResponseSchema);

// GET /api/eventos-atp (H60)
registry.registerPath({
  method: "get",
  path: "/api/eventos-atp",
  summary: "Listar Eventos ATP",
  description:
    "Lista los Eventos ATP con paginación, filtros por estado, tipo de amenaza, rango de vigencia, cuadrante y búsqueda textual. El filtro de fechas se aplica por superposición de vigencia. Devuelve 200 con data vacío y total 0 cuando no hay coincidencias. Requiere el permiso eventos_atp:leer, el permiso eventos_atp:vincular o el rol Administrador.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarEventosAtpQuerySchema,
  },
  responses: {
    200: {
      description:
        "Listado paginado de Eventos ATP. Arreglo vacío y total 0 si no hay coincidencias",
      content: {
        "application/json": { schema: ListarEventosAtpResponseSchema },
      },
    },
    400: { description: "Parámetros de consulta inválidos" },
    401: { description: "No autenticado" },
    403: {
      description:
        "Acceso denegado. Requiere permiso eventos_atp:leer, eventos_atp:vincular o rol Administrador",
    },
    500: { description: "Error interno del servidor" },
  },
});

// GET /api/eventos-atp/{id} (H60)
registry.registerPath({
  method: "get",
  path: "/api/eventos-atp/{id}",
  summary: "Detalle de Evento ATP",
  description:
    "Obtiene el detalle de un Evento ATP junto con las entidades vinculadas agrupadas por tipo (incidentes, prevención, recuperación y asistencia social). Requiere el permiso eventos_atp:leer, el permiso eventos_atp:vincular o el rol Administrador.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().openapi({ description: "UUID del Evento ATP" }),
    }),
  },
  responses: {
    200: {
      description: "Detalle del Evento ATP",
      content: {
        "application/json": { schema: ObtenerEventoAtpResponseSchema },
      },
    },
    400: { description: "Identificador inválido" },
    401: { description: "No autenticado" },
    403: {
      description:
        "Acceso denegado. Requiere permiso eventos_atp:leer, eventos_atp:vincular o rol Administrador",
    },
    404: { description: "Evento ATP no encontrado" },
    500: { description: "Error interno del servidor" },
  },
});

// PATCH /api/eventos-atp/{id} (H64)
registry.registerPath({
  method: "patch",
  path: "/api/eventos-atp/{id}",
  summary: "Editar Evento ATP y decretar su cierre oficial",
  description:
    "Actualiza parcial o totalmente los datos descriptivos, tipo de amenaza, nivel de alerta, fechas estimadas y cuadrantes de un Evento ATP ACTIVO. Permite la transición explícita ACTIVO -> FINALIZADO; al finalizar exige la fecha real de término y valida que sea igual o posterior a la fecha de inicio. Los eventos FINALIZADO o CANCELADO quedan en solo lectura. Registra auditoría (actualizado_en, actualizado_por_id), sincroniza evento_atp_cuadrante y emite evento_atp:actualizado a las salas admin, encargado, supervisor y mapa. Requiere el permiso eventos_atp:editar o rol Administrador.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().openapi({ description: "UUID del Evento ATP" }),
    }),
    body: {
      description:
        "Campos editables y/o transición a FINALIZADO con fecha real de término",
      required: true,
      content: {
        "application/json": {
          schema: ActualizarEventoAtpInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Evento ATP actualizado exitosamente",
      content: {
        "application/json": { schema: ActualizarEventoAtpResponseSchema },
      },
    },
    400: {
      description:
        "Identificador o cuerpo inválido, fechas inconsistentes, cuadrantes inexistentes o cierre sin fecha real",
    },
    401: { description: "No autenticado" },
    403: {
      description:
        "Acceso denegado. Requiere permiso eventos_atp:editar o rol Administrador",
    },
    404: { description: "Evento ATP no encontrado" },
    409: {
      description:
        "El Evento ATP no está ACTIVO y no admite edición; solo se permite la transición ACTIVO -> FINALIZADO",
    },
    500: { description: "Error interno del servidor" },
  },
});

// DELETE /api/eventos-atp/{id} (H63)
registry.registerPath({
  method: "delete",
  path: "/api/eventos-atp/{id}",
  summary: "Dar de baja lógicamente un Evento ATP",
  description:
    "Aplica la baja lógica de un Evento ATP registrado por error o ya no requerido. Requiere rol Administrador o el permiso eventos_atp:eliminar. Antes de modificar el registro valida, dentro de una transacción con bloqueo FOR UPDATE, que no existan operaciones activas vinculadas: incidentes distintos de RESUELTO y NO_ABORDABLE, eventos de prevención en PLANIFICADA o EN_EJECUCION, recuperaciones en PLANIFICADA o EN_EJECUCION, asistencias sociales en PENDIENTE, ASIGNADO o EN_EVALUACION_FIBE y misiones PLANIFICADA, DESPACHADA o EN_CURSO. Si existen operaciones activas responde 409 Conflict con el detalle estructurado de las entidades que impiden la baja. Los incidentes y operaciones ya cerrados no impiden la baja y conservan su evento_atp_id para auditoría y reportería SENAPRED. En caso exitoso aplica activo=false, eliminado_en=CURRENT_TIMESTAMP y eliminado_por_id y emite evento_atp:eliminado a las salas admin, administrador, encargado, sala:encargados y mapa.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().openapi({ description: "UUID del Evento ATP" }),
    }),
  },
  responses: {
    200: {
      description: "Evento ATP dado de baja lógicamente",
      content: {
        "application/json": { schema: EliminarEventoAtpResponseSchema },
      },
    },
    400: { description: "Identificador inválido" },
    401: { description: "No autenticado" },
    403: {
      description:
        "Acceso denegado. Requiere permiso eventos_atp:eliminar o rol Administrador",
    },
    404: { description: "Evento ATP no encontrado o ya eliminado" },
    409: {
      description:
        "El Evento ATP mantiene incidentes, prevenciones, recuperaciones o misiones activas vinculadas",
      content: {
        "application/json": { schema: EventoAtpConflictoEliminacionSchema },
      },
    },
    500: { description: "Error interno del servidor" },
  },
});

// GET /api/eventos-atp/{id}/resumen (H62)
registry.registerPath({
  method: "get",
  path: "/api/eventos-atp/{id}/resumen",
  summary: "Resumen de Evento ATP",
  description:
    "Obtiene los datos del Evento ATP y los contadores agregados de incidentes, eventos de prevención, operativos de recuperación y eventos de asistencia social. Diseñado para el drawer lateral del listado administrativo. Requiere el permiso eventos_atp:leer, el permiso eventos_atp:vincular o el rol Administrador.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().openapi({ description: "UUID del Evento ATP" }),
    }),
  },
  responses: {
    200: {
      description: "Resumen del Evento ATP con contadores por tipo de entidad",
      content: {
        "application/json": {
          schema: ObtenerResumenEventoAtpResponseSchema,
        },
      },
    },
    400: { description: "Identificador inválido" },
    401: { description: "No autenticado" },
    403: {
      description:
        "Acceso denegado. Requiere permiso eventos_atp:leer, eventos_atp:vincular o rol Administrador",
    },
    404: { description: "Evento ATP no encontrado" },
    500: { description: "Error interno del servidor" },
  },
});

// POST /api/eventos-atp/{id}/vinculos (H60)
registry.registerPath({
  method: "post",
  path: "/api/eventos-atp/{id}/vinculos",
  summary: "Vincular entidades a un Evento ATP",
  description:
    "Vincula en lote incidentes, eventos de prevención, operativos de recuperación y casos de asistencia social a un Evento ATP ACTIVO. Reasigna entidades que pertenecían a otro Evento ATP y las reporta en reasignadas. Emite evento_atp:vinculado a las salas encargado, sala:encargados, supervisor y mapa. Requiere el permiso eventos_atp:vincular.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().openapi({ description: "UUID del Evento ATP" }),
    }),
    body: {
      required: true,
      content: {
        "application/json": { schema: VincularEntidadesInputSchema },
      },
    },
  },
  responses: {
    200: {
      description: "Entidades vinculadas",
      content: {
        "application/json": { schema: VincularEntidadesResponseSchema },
      },
    },
    400: { description: "Solicitud inválida o sin entidades" },
    401: { description: "No autenticado" },
    403: {
      description: "Acceso denegado. Requiere permiso eventos_atp:vincular",
    },
    404: { description: "Evento ATP no encontrado" },
    409: { description: "El Evento ATP no está ACTIVO" },
    500: { description: "Error interno del servidor" },
  },
});

// DELETE /api/eventos-atp/{id}/vinculos (H60)
registry.registerPath({
  method: "delete",
  path: "/api/eventos-atp/{id}/vinculos",
  summary: "Desvincular entidades de un Evento ATP",
  description:
    "Establece evento_atp_id = NULL en las entidades indicadas sin eliminar sus registros. Solo desvincula registros que pertenecen al Evento ATP señalado y reporta el resto en noDesvinculadas. Emite evento_atp:vinculado con acción DESVINCULADO. Requiere el permiso eventos_atp:vincular.",
  tags: ["Eventos ATP"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().openapi({ description: "UUID del Evento ATP" }),
    }),
    body: {
      required: true,
      content: {
        "application/json": { schema: VincularEntidadesInputSchema },
      },
    },
  },
  responses: {
    200: {
      description: "Entidades desvinculadas",
      content: {
        "application/json": { schema: VincularEntidadesResponseSchema },
      },
    },
    400: { description: "Solicitud inválida o sin entidades" },
    401: { description: "No autenticado" },
    403: {
      description: "Acceso denegado. Requiere permiso eventos_atp:vincular",
    },
    404: { description: "Evento ATP no encontrado" },
    500: { description: "Error interno del servidor" },
  },
});

// POST /api/incidentes/{id}/prioridad/calcular (HU-38: Pre-cálculo de prioridad sugerida)
registry.registerPath({
  method: "post",
  path: "/api/incidentes/{id}/prioridad/calcular",
  summary: "Calcular prioridad sugerida del incidente según formulario de evaluación en terreno (HU-38)",
  description:
    "Calcula determinísticamente la prioridad_sugerida (BAJA, MEDIA, ALTA, CRITICA), el puntaje acumulado y los factores gatillantes a partir de los datos demográficos, vulnerabilidad (niños, adultos mayores, discapacitados, electrodependientes, mascotas), compromiso de vivienda y riesgos activos constatados por la patrulla verificadora. Requiere permiso 'misiones:terreno:verificar'.",
  tags: ["Incidentes", "Misiones"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del incidente a evaluar"),
    }),
    body: {
      description: "Datos del formulario de evaluación en terreno",
      content: {
        "application/json": {
          schema: CalcularPrioridadInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Prioridad sugerida calculada exitosamente",
      content: {
        "application/json": {
          schema: CalcularPrioridadResponseSchema,
        },
      },
    },
    400: { description: "Datos de entrada o UUID inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Sin permiso requerido: misiones:terreno:verificar" },
    404: { description: "Incidente no encontrado" },
    500: { description: "Error interno del servidor" },
  },
});

// PATCH /api/incidentes/{id}/prioridad (HU-38: Asignar o modificar prioridad y enviar reporte de evaluación en terreno)
registry.registerPath({
  method: "patch",
  path: "/api/incidentes/{id}/prioridad",
  summary: "Asignar o modificar la prioridad del incidente y emitir reporte de evaluación en terreno al Centro de Mando (HU-38)",
  description:
    "Permite a la patrulla verificadora confirmar o modificar la prioridad del incidente basándose en la evaluación técnica en terreno y la prioridad_sugerida por el sistema. Si la prioridad asignada difiere de la sugerida, exige justificacion_prioridad (mínimo 5 caracteres). Ejecuta en una transacción atómica: (1) inserta un nuevo reporte versionado en reporte_terreno (version_reporte = N + 1, preservando reportes anteriores), (2) actualiza incidente.prioridad, incidente.prioridad_sugerida e incidente.justificacion_prioridad, y (3) registra el hito PRIORIDAD_ASIGNADA o PRIORIDAD_RECTIFICADA en mision_hito. Emite los eventos WebSocket 'incidente:actualizado' y 'mision:actualizada' al Centro de Mando. Requiere permiso 'misiones:terreno:verificar' y misión en estado EN_CURSO.",
  tags: ["Incidentes", "Misiones"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().describe("UUID del incidente a priorizar"),
    }),
    body: {
      description: "Evaluación de terreno, prioridad seleccionada y justificación técnica",
      content: {
        "application/json": {
          schema: ActualizarPrioridadIncidenteInputSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Prioridad actualizada y reporte de evaluación emitido exitosamente",
      content: {
        "application/json": {
          schema: ActualizarPrioridadIncidenteResponseSchema,
        },
      },
    },
    400: {
      description:
        "Datos inválidos o cambio de prioridad sugerida sin justificación técnica de al menos 5 caracteres",
    },
    401: { description: "No autenticado" },
    403: {
      description:
        "Sin permiso 'misiones:terreno:verificar' o el usuario no pertenece a la patrulla asignada",
    },
    404: { description: "Incidente o misión no encontrada" },
    409: {
      description:
        "Conflicto: la misión no ha sido aceptada por la patrulla (debe estar en estado EN_CURSO)",
    },
    500: { description: "Error interno del servidor" },
  },
});

// POST /api/misiones/{id}/reporte (HU-39 / HU-86: Enviar informe técnico de verificación y cerrar misión)
registry.registerPath({
  method: "post",
  path: "/api/misiones/{id}/reporte",
  summary: "Enviar informe técnico de verificación en terreno y cerrar misión inicial de patrullaje (HU-39 / HU-86)",
  description:
    "Permite a la patrulla verificadora enviar el informe técnico consolidado de terreno con dictamen operativo ('REQUIERE_CUADRILLA' o 'NO_ABORDABLE'), resumen técnico (>= 10 caracteres), estado del terreno, estimación de personas damnificadas (rescatable desde el reporte previo de prioridad HU-38 y modificable), daños estimados, observaciones, indicador de Ficha FIBE (requiere_asistencia_social) y sección de evidencia multimedia (HU-43). Ejecuta una transacción atómica que: (1) persiste el reporte en reporte_terreno con evaluador_id = usuario.id, (2) cierra la misión (COMPLETADA con fecha_cierre), (3) libera la patrulla a DISPONIBLE, (4) si es NO_ABORDABLE (exige motivo_no_abordable >= 15 caracteres), transiciona el incidente a NO_ABORDABLE con fecha_cierre y motivo, o si solicita Ficha FIBE marca incidente.requiere_asistencia_social = true, y (5) registra el hito VERIFICACION_COMPLETADA en mision_hito. Emite eventos WebSocket 'mision:actualizada', 'incidente:actualizado' y 'patrulla:actualizada' / 'patrulla:liberada'. Requiere permiso RBAC 'reportes:crear'.",
  tags: ["Misiones", "Incidentes"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: MisionIdParamSchema,
    }),
    body: {
      description: "Informe técnico de verificación en terreno y dictamen de cierre",
      content: {
        "application/json": {
          schema: CrearReporteVerificacionInputSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Informe técnico registrado y misión de verificación cerrada exitosamente",
      content: {
        "application/json": {
          schema: EnviarReporteVerificacionResponseSchema,
        },
      },
    },
    400: {
      description:
        "Datos de entrada inválidos (ej. resumen_tecnico < 10 caracteres o dictamen NO_ABORDABLE sin motivo_no_abordable >= 15 caracteres)",
    },
    401: { description: "No autenticado o token inválido" },
    403: {
      description:
        "Sin permiso 'reportes:crear' o el usuario no pertenece a la patrulla asignada a la misión",
    },
    404: { description: "Misión no encontrada" },
    409: {
      description:
        "Conflicto: la misión no es de tipo VERIFICACION con patrulla asignada, no está en estado EN_CURSO, la patrulla no está activa en EN_VERIFICACION, el incidente asociado no está en REPORTADO/VERIFICANDO o un adjunto ya pertenece a otro reporte",
    },
    500: { description: "Error interno del servidor" },
  },
});

// POST /api/misiones/{id}/cerrar (HU-68: Informe técnico final y cierre de misión de cuadrilla)
registry.registerPath({
  method: "post",
  path: "/api/misiones/{id}/cerrar",
  summary: "Enviar informe técnico final y cerrar misión de cuadrilla en terreno (HU-68)",
  description:
    "Permite al Delegado de Cuadrilla completar y enviar el informe técnico final de resolución de la emergencia al culminar los trabajos. Ejecuta una transacción atómica que: (1) descuenta los materiales consumidos del inventario logístico (recurso y cuadrilla_recurso), (2) inserta el informe en reporte_terreno (tipo_reporte = 'REPORTE_CUADRILLA'), (3) actualiza mision.estado = 'COMPLETADA' con fecha_cierre = CURRENT_TIMESTAMP, (4) transiciona cuadrilla.estado = 'DISPONIBLE' y libera su dotación humana (si no posee otra misión activa), y (5) registra el hito MISION_COMPLETADA en mision_hito. El incidente no se cierra automáticamente y permanece en evaluación del Encargado (H86). Emite eventos WebSocket 'mision:actualizada' e 'incidente:actualizado' hacia las salas 'encargado' y 'mapa', además de 'cuadrilla:actualizada' y 'recurso:actualizado'. Requiere permiso RBAC 'misiones:terreno:ejecutar'.",
  tags: ["Misiones", "Incidentes"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: MisionIdParamSchema,
    }),
    body: {
      required: true,
      description: "Informe técnico final de faenas ejecutadas, materiales consumidos, horas hombre y evaluación del terreno",
      content: {
        "application/json": {
          schema: CerrarMisionCuadrillaBodySchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Informe técnico final registrado, misión cerrada y cuadrilla liberada exitosamente",
      content: {
        "application/json": {
          schema: CerrarMisionCuadrillaResponseSchema,
        },
      },
    },
    400: {
      description:
        "Datos de entrada inválidos (ej. resumen_faenas < 15 caracteres, horas_hombre <= 0, recurso_id duplicado o intento de consumir recurso individual/vehículo)",
    },
    401: { description: "No autenticado o token inválido" },
    403: {
      description:
        "Acceso denegado. Se requiere permiso 'misiones:terreno:ejecutar' y pertenecer a la cuadrilla asignada (o rol Administrador)",
    },
    404: { description: "Misión o recurso material indicado no encontrado" },
    409: {
      description:
        "Conflicto: la misión no está en estado EN_CURSO, no tiene cuadrilla asignada, o el stock del recurso consumido es insuficiente",
    },
    500: { description: "Error interno del servidor" },
  },
});

// GET /api/geolocalizacion/posiciones (HU-70 / HU-49: Consulta de posiciones activas y última persistida en terreno)
registry.registerPath({
  method: "get",
  path: "/api/geolocalizacion/posiciones",
  summary: "Obtener posiciones GPS de unidades en terreno (HU-70 / HU-49)",
  description:
    "Retorna las últimas posiciones GPS conocidas de patrullas y cuadrillas vigentes en Redis (TTL 300s). Cuando `incluirUltimaPersistida=true`, entrega las unidades activas desplegadas en terreno usando telemetría activa (`senalActiva: true`) o su última posición persistida en PostgreSQL (`senalActiva: false`). Requiere permiso 'geolocalizacion:mapa:leer' o 'misiones:leer' (o perfil Administrador).",
  tags: ["Geolocalizacion"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarPosicionesQuerySchema,
  },
  responses: {
    200: {
      description: "Posiciones activas obtenidas exitosamente",
      content: {
        "application/json": {
          schema: PosicionesActivasResponseSchema,
        },
      },
    },
    400: {
      description:
        "Parámetros de consulta inválidos (tipoUnidad, unidadId, incluirUltimaPersistida, bbox o cuadranteId)",
    },
    401: {
      description: "No autenticado, token inválido/expirado o usuario inactivo",
    },
    403: {
      description:
        "Acceso denegado. Se requiere permiso 'geolocalizacion:mapa:leer' o 'misiones:leer' (o perfil Administrador).",
    },
    500: {
      description: "Error interno del servidor al consultar posiciones activas",
    },
  },
});

// GET /api/geolocalizacion/geocodificar (Geocodificación directa acotada a Valdivia)
registry.registerPath({
  method: "get",
  path: "/api/geolocalizacion/geocodificar",
  summary: "Geocodificar dirección en Valdivia",
  description:
    "Resuelve una dirección textual dentro de la comuna de Valdivia a coordenadas WGS84 usando OpenStreetMap Nominatim (con caché Redis y respaldo controlado por sectores). Endpoint público con rate limit por IP.",
  tags: ["Geolocalizacion"],
  request: {
    query: GeocodificarDireccionQuerySchema,
  },
  responses: {
    200: {
      description: "Resultado de geocodificación obtenido exitosamente",
      content: {
        "application/json": {
          schema: GeocodificarDireccionResponseSchema,
        },
      },
    },
    400: {
      description: "Parámetro de dirección inválido",
    },
    429: {
      description: "Límite de consultas por IP excedido",
    },
    500: {
      description: "Error interno al geocodificar la dirección",
    },
  },
});

// GET /api/geolocalizacion/geocodificar-inversa (Geocodificación inversa acotada a Valdivia)
registry.registerPath({
  method: "get",
  path: "/api/geolocalizacion/geocodificar-inversa",
  summary: "Geocodificación inversa en Valdivia",
  description:
    "Resuelve coordenadas WGS84 a una dirección legible en Valdivia usando OpenStreetMap Nominatim (con caché Redis y respaldo por sector cercano). Endpoint público con rate limit por IP.",
  tags: ["Geolocalizacion"],
  request: {
    query: GeocodificarInversaQuerySchema,
  },
  responses: {
    200: {
      description: "Dirección resuelta exitosamente",
      content: {
        "application/json": {
          schema: GeocodificarInversaResponseSchema,
        },
      },
    },
    400: {
      description: "Coordenadas inválidas",
    },
    429: {
      description: "Límite de consultas por IP excedido",
    },
    500: {
      description: "Error interno al resolver la dirección",
    },
  },
});

// POST /api/misiones/{id}/apoyo (HU-44: Solicitar apoyo adicional en terreno)
registry.registerPath({
  method: "post",
  path: "/api/misiones/{id}/apoyo",
  summary: "Solicitar apoyo adicional en terreno (HU-44)",
  description:
    "Registra una solicitud estructurada de apoyo adicional en terreno sobre una misión EN_CURSO con cuadrilla operativa activa asignada (nunca misiones VERIFICACION ni incidentes terminales) y emite una alerta prioritaria en tiempo real hacia el Centro de Mando.",
  tags: ["Misiones"],
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().uuid().openapi({
        description: "Identificador UUID de la misión en terreno",
      }),
    }),
    body: {
      description: "Datos de solicitud de apoyo adicional en terreno",
      required: true,
      content: {
        "application/json": {
          schema: SolicitarApoyoMisionBodySchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Solicitud de apoyo adicional registrada y alertada al Centro de Mando exitosamente",
      content: {
        "application/json": {
          schema: SolicitarApoyoMisionResponseSchema,
        },
      },
    },
    400: {
      description:
        "Datos inválidos (ej. UUID inválido, JSON mal formado, o requiereApoyoAdicional = true sin detalleApoyoRequerido >= 5 caracteres)",
    },
    401: { description: "No autenticado. Se requiere token Bearer válido." },
    403: {
      description:
        "Acceso denegado. Se requiere el permiso 'reportes:crear' y ser el Delegado de la Cuadrilla asignada a la misión (o rol Administrador).",
    },
    404: { description: "Misión no encontrada." },
    409: {
      description:
        "Conflicto: la misión no está en estado EN_CURSO, corresponde a una misión VERIFICACION o sin cuadrilla operativa asignada, la cuadrilla está inactiva/eliminada, o el incidente asociado se encuentra en estado terminal (RESUELTO / NO_ABORDABLE).",
    },
    500: { description: "Error interno del servidor" },
  },
});

// GET /api/incidentes/mapa (HU-49 / H19: Capa cartográfica de incidentes activos sin PII)
registry.registerPath({
  method: "get",
  path: "/api/incidentes/mapa",
  summary: "Obtener capa cartográfica de incidentes activos (HU-49 / H19)",
  description:
    "Retorna los incidentes activos georreferenciados (REPORTADO, VERIFICANDO, EN_ATENCION) en solo lectura y sin datos personales del informante. Soporta filtros por bbox (GIST), cuadranteId, prioridad, estado, requiereAsistenciaSocial (FIBE), fechaDesde, fechaHasta, eventoAtpId y busqueda (6 criterios homogéneos H51; tope 2000), además de formato ('estandar' por defecto o 'geojson'). Requiere permiso 'geolocalizacion:mapa:leer' o 'incidentes:kanban'.",
  tags: ["Incidentes", "Geolocalizacion"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarIncidentesMapaQuerySchema,
  },
  responses: {
    200: {
      description: "Capa de incidentes activos obtenida exitosamente (estándar o GeoJSON)",
      content: {
        "application/json": {
          schema: z.union([
            ListarIncidentesMapaResponseSchema,
            IncidentesMapaGeoJsonResponseSchema,
          ]),
        },
      },
    },
    400: { description: "Parámetros de consulta inválidos (bbox, cuadranteId, estado, prioridad, rango de fechas o eventoAtpId)" },
    401: { description: "No autenticado o token inválido" },
    403: { description: "Acceso denegado. Requiere permiso 'geolocalizacion:mapa:leer' o 'incidentes:kanban'." },
    500: { description: "Error interno del servidor" },
  },
});

// GET /api/recursos/terreno/mapa (H19: Capa cartográfica de unidades en terreno en GeoJSON)
registry.registerPath({
  method: "get",
  path: "/api/recursos/terreno/mapa",
  summary: "Obtener unidades en terreno georreferenciadas en formato GeoJSON (H19)",
  description:
    "Retorna un FeatureCollection GeoJSON (EPSG:4326) con patrullas verificadoras, cuadrillas operativas y asistentes sociales en terreno fusionando personal.ultima_ubicacion, tablas de unidad y telemetría activa en Redis. Soporta filtros por tipoUnidad, cuadranteId, estado, soloUbicacionReciente y bbox. Requiere permiso 'geolocalizacion:mapa:leer' o 'incidentes:kanban'.",
  tags: ["Recursos y Personal", "Geolocalizacion"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarRecursosTerrenoMapaQuerySchema,
  },
  responses: {
    200: {
      description: "FeatureCollection GeoJSON de unidades en terreno obtenida exitosamente",
      content: {
        "application/json": {
          schema: RecursosTerrenoMapaResponseSchema,
        },
      },
    },
    400: { description: "Parámetros de consulta inválidos" },
    401: { description: "No autenticado" },
    403: { description: "Acceso denegado. Requiere permiso 'geolocalizacion:mapa:leer' o 'incidentes:kanban'." },
    500: { description: "Error interno del servidor" },
  },
});

// PATCH /api/personal/ubicacion (H19: Actualización puntual de ubicación en terreno)
registry.registerPath({
  method: "patch",
  path: "/api/personal/ubicacion",
  summary: "Actualizar última ubicación GPS del funcionario autenticado (H19)",
  description:
    "Actualiza personal.ultima_ubicacion (PostGIS EPSG:4326) y personal.ultima_actualizacion_ubicacion para el funcionario autenticado (ej. Asistente Social en terreno) y retransmite la posición a la sala WebSocket 'mapa'. Valida usuario activo (401), rol operativo + aptitud en terreno (403) y monotonicidad temporal (409).",
  tags: ["Recursos y Personal", "Geolocalizacion"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: ActualizarUbicacionPersonalSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Ubicación personal actualizada exitosamente",
      content: {
        "application/json": {
          schema: ActualizarUbicacionPersonalResponseSchema,
        },
      },
    },
    400: { description: "Coordenadas inválidas" },
    401: { description: "No autenticado o usuario inactivo" },
    403: { description: "Acceso denegado: rol no operativo o personal sin habilitación en terreno" },
    404: { description: "El usuario no posee ficha en personal" },
    409: { description: "Conflicto temporal: timestamp anterior a la última ubicación registrada" },
    500: { description: "Error interno del servidor" },
  },
});

// GET /api/puntos-criticos/mapa (HU-49: Capa cartográfica de puntos críticos activos)
registry.registerPath({
  method: "get",
  path: "/api/puntos-criticos/mapa",
  summary: "Obtener capa cartográfica de puntos críticos activos (HU-49)",
  description:
    "Retorna los puntos críticos comunales catastrados y activos (prevencion.activo = true) con nivel de prioridad de riesgo y conteo de misiones preventivas activas. Soporta filtros por bbox, cuadranteId y prioridad (tope 2000). Requiere permiso 'geolocalizacion:mapa:leer' o 'puntos_criticos:leer'.",
  tags: ["Eventos ATP", "Geolocalizacion"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarPuntosCriticosMapaQuerySchema,
  },
  responses: {
    200: {
      description: "Capa de puntos críticos activos obtenida exitosamente",
      content: {
        "application/json": {
          schema: ListarPuntosCriticosMapaResponseSchema,
        },
      },
    },
    400: { description: "Parámetros de consulta inválidos (bbox, cuadranteId o prioridad)" },
    401: { description: "No autenticado o token inválido" },
    403: { description: "Acceso denegado. Requiere permiso 'geolocalizacion:mapa:leer' o 'puntos_criticos:leer'." },
    500: { description: "Error interno del servidor" },
  },
});

// GET /api/recursos/mapa (HU-49: Capa cartográfica de recursos individuales disponibles)
registry.registerPath({
  method: "get",
  path: "/api/recursos/mapa",
  summary: "Obtener capa cartográfica de recursos individuales (HU-49)",
  description:
    "Retorna los recursos logísticos individuales (es_individual = true) georreferenciados, excluyendo NO_DISPONIBLE, ASIGNADO y recursos vinculados activamente a una cuadrilla. Requiere permiso 'geolocalizacion:mapa:leer' o 'recursos:leer'.",
  tags: ["Recursos y Personal", "Geolocalizacion"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ListarRecursosMapaQuerySchema,
  },
  responses: {
    200: {
      description: "Capa de recursos individuales obtenida exitosamente",
      content: {
        "application/json": {
          schema: ListarRecursosMapaResponseSchema,
        },
      },
    },
    400: { description: "Parámetros de consulta inválidos (bbox, cuadranteId o estado)" },
    401: { description: "No autenticado o token inválido" },
    403: { description: "Acceso denegado. Requiere permiso 'geolocalizacion:mapa:leer' o 'recursos:leer'." },
    500: { description: "Error interno del servidor" },
  },
});

// GET /api/cuadrantes/limites (Límites territoriales de los Cuadrantes activos)
registry.registerPath({
  method: "get",
  path: "/api/cuadrantes/limites",
  summary: "Obtener límites geográficos de cuadrantes",
  description:
    "Retorna los cuadrantes activos con su geometría GeoJSON en EPSG:4326, color y textura accesible. El conteo de incidentes activos solo se incluye si incluirConteoIncidentes=true y el usuario está autenticado con permiso operativo.",
  tags: ["Geolocalizacion"],
  request: {
    query: ListarLimitesCuadrantesQuerySchema,
  },
  responses: {
    200: {
      description: "Límites de cuadrantes obtenidos exitosamente",
      content: {
        "application/json": {
          schema: ListarLimitesCuadrantesResponseSchema,
        },
      },
    },
    400: { description: "Parámetro cuadranteId inválido" },
    500: { description: "Error interno del servidor" },
  },
});

// ==========================================
// RUTAS REPORTERÍA Y ANALÍTICA (H45)
// ==========================================
registry.register("DashboardEstadisticasQuery", DashboardEstadisticasQuerySchema);
registry.register("DashboardKpis", DashboardKpisSchema);
registry.register("ResumenInventarioDashboard", ResumenInventarioDashboardSchema);
registry.register("AlertaBajoStockItem", AlertaBajoStockItemSchema);
registry.register("IncidenteMensualItem", IncidenteMensualItemSchema);
registry.register("IncidenteTipologiaItem", IncidenteTipologiaItemSchema);
registry.register("TiempoCuadranteItem", TiempoCuadranteItemSchema);
registry.register("DashboardEstadisticasData", DashboardEstadisticasDataSchema);
registry.register("DashboardEstadisticasResponse", DashboardEstadisticasResponseSchema);

registry.registerPath({
  method: "get",
  path: "/api/dashboard/estadisticas",
  summary: "Obtener estadísticas agregadas del dashboard gerencial (H45)",
  description:
    "Retorna KPIs consolidados, nivel de consumo de inventario y alertas BAJO_STOCK, incidentes mensuales por estado y tipología, y tiempos promedio de respuesta y resolución por cuadrante municipal. Requiere permiso 'dashboard:estadisticas:leer'.",
  tags: ["Reportería y Analítica"],
  security: [{ BearerAuth: [] }],
  request: {
    query: DashboardEstadisticasQuerySchema,
  },
  responses: {
    200: {
      description: "Estadísticas del dashboard obtenidas exitosamente",
      content: {
        "application/json": {
          schema: DashboardEstadisticasResponseSchema,
        },
      },
    },
    400: {
      description: "Parámetros de consulta inválidos (rango > 366 días, fechas inválidas o UUID inválido)",
    },
    401: {
      description: "No autenticado / token Bearer ausente o inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere el permiso 'dashboard:estadisticas:leer'.",
    },
    500: {
      description: "Error interno del servidor al calcular estadísticas del dashboard",
    },
  },
});

// ==========================================
// RUTAS REPORTERÍA SENAPRED ALFA 37G (H46)
// ==========================================
registry.register("FormatoSenapred", FormatoSenapredSchema);
registry.register("TipoEventoSenapred", TipoEventoSenapredSchema);
registry.register("FilaAfectacionPersonasInput", FilaAfectacionPersonasInputSchema);
registry.register("FilaAfectacionPersonas", FilaAfectacionPersonasSchema);
registry.register("MatrizAfectacionPersonasInput", MatrizAfectacionPersonasInputSchema);
registry.register("MatrizAfectacionPersonas", MatrizAfectacionPersonasSchema);
registry.register("DanoViviendasSenapred", DanoViviendasSenapredSchema);
registry.register("ReferenciaSgraiBorrador", ReferenciaSgraiBorradorSchema);
registry.register("BorradorInformeAlfaQuery", BorradorInformeAlfaQuerySchema);
registry.register("BorradorInformeAlfaData", BorradorInformeAlfaDataSchema);
registry.register("BorradorInformeAlfaResponse", BorradorInformeAlfaResponseSchema);
registry.register("EmitirInformeAlfaBody", EmitirInformeAlfaBodySchema);
registry.register("ExportarSenapredAlfa37gQuery", ExportarSenapredAlfa37gQuerySchema);

registry.registerPath({
  method: "get",
  path: "/api/reportes/senapred/alfa37g/borrador",
  summary: "Obtener borrador prellenado del Informe ALFA oficial vinculado a Evento ATP (H46)",
  description:
    "Consolida los datos de un Evento ATP (incidentes, reportes de terreno, fichas FIBE H71, desglose sexo/edad, cuadrillas y recursos) y retorna el borrador editable de las 10 secciones del Informe ALFA oficial SENAPRED. Requiere permiso 'reportes:senapred:exportar'.",
  tags: ["Reportería y Analítica"],
  security: [{ BearerAuth: [] }],
  request: {
    query: BorradorInformeAlfaQuerySchema,
  },
  responses: {
    200: {
      description: "Borrador del Informe ALFA consolidado exitosamente",
      content: {
        "application/json": {
          schema: BorradorInformeAlfaResponseSchema,
        },
      },
    },
    400: {
      description: "Parámetros inválidos (falta eventoAtpId o rango de fechas inválido)",
    },
    401: {
      description: "No autenticado / token Bearer ausente o inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere el permiso 'reportes:senapred:exportar'.",
    },
    404: {
      description: "Evento ATP o cuadrante municipal no encontrada",
    },
    500: {
      description: "Error interno del servidor al consolidar el borrador del Informe ALFA",
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/reportes/senapred/alfa37g",
  summary: "Exportar Informe ALFA oficial SENAPRED vinculado a Evento ATP (H46)",
  description:
    "Genera y descarga el Informe ALFA oficial (PDF 1 página horizontal o CSV UTF-8) consolidando automáticamente el Evento ATP especificado. Registra auditoría persistente con correlativo anual. Requiere permiso 'reportes:senapred:exportar'.",
  tags: ["Reportería y Analítica"],
  security: [{ BearerAuth: [] }],
  request: {
    query: ExportarSenapredAlfa37gQuerySchema,
  },
  responses: {
    200: {
      description: "Informe ALFA oficial generado y descargado exitosamente",
      headers: z.object({
        "Content-Disposition": z.string().openapi({
          example: 'attachment; filename="informe-alfa-36-a-2026-atp-2026-0001.pdf"',
        }),
        "X-Reporte-Auditoria-Id": z.string().uuid().openapi({
          description: "UUID del registro persistente en auditoria_exportacion_reporte",
        }),
        "X-Reporte-Numero-Informe": z.string().openapi({
          description: "Número oficial correlativo emitido (ej. 36 A/2026)",
        }),
      }),
      content: {
        "application/pdf": {
          schema: z.string().openapi({
            format: "binary",
            description: "Documento PDF oficial del Informe ALFA (A4 Horizontal, 1 página)",
          }),
        },
        "text/csv": {
          schema: z.string().openapi({
            description: "Archivo CSV UTF-8 con BOM delimitado por punto y coma",
          }),
        },
      },
    },
    400: {
      description: "Parámetros inválidos (eventoAtpId ausente, fechas inválidas o formato inválido)",
    },
    401: {
      description: "No autenticado / token Bearer ausente o inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere el permiso 'reportes:senapred:exportar'.",
    },
    404: {
      description: "Evento ATP o cuadrante municipal no encontrada",
    },
    500: {
      description: "Error interno del servidor al generar el Informe ALFA oficial",
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/reportes/senapred/alfa37g",
  summary: "Emitir y descargar Informe ALFA oficial SENAPRED con datos revisados (H46)",
  description:
    "Emite y descarga el Informe ALFA oficial (PDF 1 página Landscape con logo SENAPRED o CSV UTF-8) utilizando las 10 secciones revisadas/completadas por el Supervisor, registrando auditoría persistente y correlativo anual. Requiere permiso 'reportes:senapred:exportar'.",
  tags: ["Reportería y Analítica"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": {
          schema: EmitirInformeAlfaBodySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Informe ALFA oficial emitido y descargado exitosamente",
      headers: z.object({
        "Content-Disposition": z.string().openapi({
          example: 'attachment; filename="informe-alfa-36-a-2026-atp-2026-0001.pdf"',
        }),
        "X-Reporte-Auditoria-Id": z.string().uuid().openapi({
          description: "UUID del registro persistente en auditoria_exportacion_reporte",
        }),
        "X-Reporte-Numero-Informe": z.string().openapi({
          description: "Número oficial correlativo emitido (ej. 36 A/2026)",
        }),
      }),
      content: {
        "application/pdf": {
          schema: z.string().openapi({
            format: "binary",
            description: "Documento PDF oficial del Informe ALFA (A4 Horizontal, 1 página)",
          }),
        },
        "text/csv": {
          schema: z.string().openapi({
            description: "Archivo CSV UTF-8 con BOM delimitado por punto y coma",
          }),
        },
      },
    },
    400: {
      description: "Datos del Informe ALFA inválidos",
    },
    401: {
      description: "No autenticado / token Bearer ausente o inválido",
    },
    403: {
      description: "Acceso denegado. Se requiere el permiso 'reportes:senapred:exportar'.",
    },
    404: {
      description: "Evento ATP o cuadrante municipal no encontrada",
    },
    500: {
      description: "Error interno del servidor al emitir el Informe ALFA oficial",
    },
  },
});

export function generarOpenAPISpec() {
  registrarEndpointsSolicitudesApoyoYNotificaciones();
  const generator = new OpenApiGeneratorV3(registry.definitions);

  return generator.generateDocument({
    openapi: "3.0.0",
    info: {
      version: "0.14.0",
      title: "SGRAI API",
      description:
        "Documentación técnica de la API del Sistema de Gestión de Recursos para Atención de Incidentes (SGRAI).",
    },
    servers: [{ url: "/" }, { url: "http://localhost:3000", description: "Servidor de desarrollo local" }],
  });
}

// Alias para compatibilidad de nomenclatura
export const generarOpenApiSpec = generarOpenAPISpec;

let endpointsApoyoRegistrados = false;
function registrarEndpointsSolicitudesApoyoYNotificaciones() {
  if (endpointsApoyoRegistrados) return;
  endpointsApoyoRegistrados = true;

  registry.registerPath({
    method: "get",
    path: "/api/solicitudes-apoyo",
    tags: ["Solicitudes de Apoyo"],
    security: [{ BearerAuth: [] }],
    summary: "Listar solicitudes de apoyo de recursos inter-cuadrante",
    description:
      "Permite listar solicitudes de apoyo. Roles globales ven todas; roles por cuadrante ven las propias como solicitante o cedente.",
    responses: {
      200: { description: "Listado paginado de solicitudes de apoyo." },
      401: { description: "No autenticado." },
      403: { description: "Sin permiso solicitudes_apoyo:leer." },
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/solicitudes-apoyo",
    tags: ["Solicitudes de Apoyo"],
    security: [{ BearerAuth: [] }],
    summary: "Crear solicitud de apoyo de recursos (sin elegir cuadrante origen)",
    responses: {
      201: { description: "Solicitud creada y notificada a gestores." },
      400: { description: "Datos inválidos." },
      403: { description: "Sin permiso solicitudes_apoyo:crear." },
      409: { description: "Incidente fuera de cuadrante o en estado no válido." },
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/solicitudes-apoyo/catalogo-recursos",
    tags: ["Solicitudes de Apoyo"],
    security: [{ BearerAuth: [] }],
    summary: "Catálogo de combinaciones clase/tipo de recursos sin exponer stock ajeno",
    responses: { 200: { description: "Catálogo clase/tipo obtenido." } },
  });

  registry.registerPath({
    method: "get",
    path: "/api/solicitudes-apoyo/{id}",
    tags: ["Solicitudes de Apoyo"],
    security: [{ BearerAuth: [] }],
    summary: "Detalle de solicitud de apoyo y asignaciones temporales",
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: {
      200: { description: "Detalle obtenido." },
      403: { description: "Sin autorización territorial." },
      404: { description: "No encontrada." },
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/solicitudes-apoyo/{id}/candidatos",
    tags: ["Solicitudes de Apoyo"],
    security: [{ BearerAuth: [] }],
    summary: "Evaluar cuadrantes candidatos (disponibilidad, carga activa y proximidad PostGIS)",
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: { 200: { description: "Candidatos por cuadrante obtenidos." } },
  });

  registry.registerPath({
    method: "post",
    path: "/api/solicitudes-apoyo/{id}/aprobar",
    tags: ["Solicitudes de Apoyo"],
    security: [{ BearerAuth: [] }],
    summary: "Aprobar solicitud y crear asignación(es) temporal(es)",
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: {
      200: { description: "Solicitud aprobada y ambos líderes notificados." },
      409: { description: "Stock insuficiente o solicitud no pendiente." },
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/solicitudes-apoyo/{id}/rechazar",
    tags: ["Solicitudes de Apoyo"],
    security: [{ BearerAuth: [] }],
    summary: "Rechazar solicitud registrando motivo obligatorio",
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: {
      200: { description: "Solicitud rechazada y solicitante notificado." },
      400: { description: "Motivo de rechazo inválido (< 10 caracteres)." },
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/solicitudes-apoyo/{id}/cerrar",
    tags: ["Solicitudes de Apoyo"],
    security: [{ BearerAuth: [] }],
    summary: "Cerrar solicitud/apoyo y retornar recursos no utilizados al cuadrante base",
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: {
      200: { description: "Solicitud cerrada y recursos liquidados/retornados." },
      409: { description: "Equipo retornable en misión activa de cuadrilla." },
    },
  });

  registry.register("CrearNotificacionUsuarioInput", CrearNotificacionUsuarioSchema);
  registry.register("NotificacionOperativaItem", NotificacionOperativaItemSchema);
  registry.register("CrearNotificacionUsuarioResponse", CrearNotificacionUsuarioResponseSchema);

  registry.registerPath({
    method: "get",
    path: "/api/notificaciones",
    tags: ["Notificaciones Operativas"],
    security: [{ BearerAuth: [] }],
    summary: "Listar notificaciones operativas del usuario autenticado",
    responses: { 200: { description: "Lista de notificaciones y contador de no leídas." } },
  });

  registry.registerPath({
    method: "post",
    path: "/api/notificaciones",
    tags: ["Notificaciones Operativas"],
    security: [{ BearerAuth: [] }],
    summary: "Registrar una notificación en el centro de notificaciones del usuario autenticado",
    request: {
      body: {
        required: true,
        content: {
          "application/json": { schema: CrearNotificacionUsuarioSchema },
        },
      },
    },
    responses: {
      200: {
        description: "Notificación deduplicada en ventana reciente.",
        content: {
          "application/json": { schema: CrearNotificacionUsuarioResponseSchema },
        },
      },
      201: {
        description: "Notificación creada y emitida al centro de notificaciones.",
        content: {
          "application/json": { schema: CrearNotificacionUsuarioResponseSchema },
        },
      },
      400: { description: "Datos de notificación inválidos." },
      401: { description: "No autenticado." },
      500: { description: "Error interno del servidor." },
    },
  });

  registry.registerPath({
    method: "patch",
    path: "/api/notificaciones/{id}/leer",
    tags: ["Notificaciones Operativas"],
    security: [{ BearerAuth: [] }],
    summary: "Marcar una notificación operativa como leída",
    request: { params: z.object({ id: z.string().uuid() }) },
    responses: { 200: { description: "Notificación marcada como leída." } },
  });

  registry.registerPath({
    method: "post",
    path: "/api/notificaciones/leer-todas",
    tags: ["Notificaciones Operativas"],
    security: [{ BearerAuth: [] }],
    summary: "Marcar todas las notificaciones del usuario como leídas",
    responses: { 200: { description: "Notificaciones marcadas como leídas." } },
  });
}


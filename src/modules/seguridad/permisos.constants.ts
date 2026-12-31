export const PERMISO_CREAR_RECURSO = "recursos:crear";
export const PERMISO_LEER_RECURSO = "recursos:leer";
export const PERMISO_EDITAR_RECURSO = "recursos:editar";
export const PERMISO_ELIMINAR_RECURSO = "recursos:eliminar";
export const PERMISO_LEER_ROLES = "seguridad:roles:leer";
export const PERMISO_GESTIONAR_ROLES = "seguridad:roles:gestionar";
export const PERMISO_CREAR_ROLES = "seguridad:roles:crear";
export const PERMISO_ELIMINAR_ROLES = "seguridad:roles:eliminar";
export const PERMISO_LEER_CONFIGURACION_SISTEMA = "sistema:configuracion:leer";
export const PERMISO_EDITAR_CONFIGURACION_SISTEMA = "sistema:configuracion:editar";
export const PERMISO_LEER_AUDITORIA_SISTEMA = "sistema:auditoria:leer";
export const PERMISO_KANBAN_INCIDENTES = "incidentes:kanban";
export const PERMISO_LEER_INCIDENTES = "incidentes:leer";
export const PERMISO_CREAR_INCIDENTE_MANUAL = "crear_incidente_manual";
export const PERMISO_LISTAR_AVISOS = "incidentes:avisos:leer";
export const PERMISO_LISTAR_PUNTOS_CRITICOS = "puntos_criticos:leer";
export const PERMISO_CREAR_PUNTO_CRITICO = "puntos_criticos:crear";
export const PERMISO_EDITAR_PUNTO_CRITICO = "puntos_criticos:editar";
export const PERMISO_ELIMINAR_PUNTO_CRITICO = "puntos_criticos:eliminar";
export const PERMISO_LEER_MISION = "misiones:leer";
export const PERMISO_ASIGNAR_MISION = "misiones:asignar";
export const PERMISO_CREAR_RECUPERACION = "recuperacion:crear";
export const PERMISO_LEER_RECUPERACION = "recuperacion:leer";
export const PERMISO_EDITAR_RECUPERACION = "recuperacion:editar";
export const PERMISO_CERRAR_RECUPERACION = "recuperacion:cerrar";
export const PERMISO_CREAR_ASISTENCIA_SOCIAL = "asistencia_social:crear";
export const PERMISO_LEER_ASISTENCIA_SOCIAL = "asistencia_social:leer";
export const PERMISO_GESTIONAR_FIBE = "asistencia_social:fibe:gestionar";
export const PERMISO_CREAR_EVENTO_PREVENCION = "prevencion:eventos:crear";
export const PERMISO_CERRAR_EVENTO_PREVENCION = "prevencion:eventos:cerrar";
export const PERMISO_CREAR_EVENTO_ATP = "eventos_atp:crear";
export const PERMISO_LEER_EVENTO_ATP = "eventos_atp:leer";
export const PERMISO_VINCULAR_EVENTO_ATP = "eventos_atp:vincular";
export const PERMISO_EDITAR_EVENTO_ATP = "eventos_atp:editar";
export const PERMISO_ELIMINAR_EVENTO_ATP = "eventos_atp:eliminar";
export const PERMISO_LEER_EVENTOS_PREVENCION = "prevencion:eventos:leer";
export const PERMISO_LEER_PERSONAL = "personal:leer";
export const PERMISO_CREAR_PERSONAL = "personal:crear";
export const PERMISO_EDITAR_PERSONAL = "personal:editar";
export const PERMISO_GESTIONAR_PERSONAL = "personal:gestionar";
export const PERMISO_ELIMINAR_CUADRILLA = "cuadrillas:eliminar";
export const PERMISO_CREAR_CUADRILLA = "cuadrillas:crear";
export const PERMISO_EDITAR_CUADRILLA = "cuadrillas:editar";
export const PERMISO_LEER_CUADRILLA = "cuadrillas:leer";
export const PERMISO_DERIVAR_CUADRANTE = "incidentes:derivar_cuadrante";
export const PERMISO_SOLICITUDES_APOYO_LEER = "solicitudes_apoyo:leer";
export const PERMISO_SOLICITUDES_APOYO_CREAR = "solicitudes_apoyo:crear";
export const PERMISO_SOLICITUDES_APOYO_GESTIONAR = "solicitudes_apoyo:gestionar";
export const PERMISO_VERIFICAR_MISION_TERRENO = "misiones:terreno:verificar";
export const PERMISO_EJECUTAR_MISION_TERRENO = "misiones:terreno:ejecutar";
export const PERMISO_CREAR_REPORTES = "reportes:crear";
export const PERMISO_CREAR_REPORTE = PERMISO_CREAR_REPORTES;
export const PERMISO_VER_MAPA = "geolocalizacion:mapa:leer";
export const PERMISO_DASHBOARD_ESTADISTICAS_LEER = "dashboard:estadisticas:leer";
export const PERMISO_REPORTES_SENAPRED_EXPORTAR = "reportes:senapred:exportar";
export const PERMISO_TERRENO_APP_ACCEDER = "terreno:app:acceder";
export const PERMISO_TERRENO_PATRULLA_ASIGNABLE = "terreno:patrulla:asignable";
export const PERMISO_TERRENO_CUADRILLA_ASIGNABLE = "terreno:cuadrilla:asignable";
export const PERMISO_TERRENO_CUADRILLA_DELEGABLE = "terreno:cuadrilla:delegable";
export const PERMISO_TERRENO_TELEMETRIA_TRANSMITIR = "terreno:telemetria:transmitir";
export const PERMISO_TERRENO_UNIDADES_SUPERVISAR = "terreno:unidades:supervisar";
export const PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE = "asistencia_social:asignable";

/**
 * Permisos exclusivos de terreno/elegibilidad que nunca se otorgan automáticamente
 * al rol Administrador mediante expansión wildcard.
 */
export const PERMISOS_EXCLUSIVOS_TERRENO_Y_ELEGIBILIDAD = new Set<string>([
  PERMISO_TERRENO_APP_ACCEDER,
  PERMISO_TERRENO_PATRULLA_ASIGNABLE,
  PERMISO_TERRENO_CUADRILLA_ASIGNABLE,
  PERMISO_TERRENO_CUADRILLA_DELEGABLE,
  PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE,
]);

/** Permisos que habilitan ficha operativa de terreno en `personal`. */
export const PERMISOS_FICHA_TERRENO = new Set<string>([
  PERMISO_TERRENO_APP_ACCEDER,
  PERMISO_TERRENO_PATRULLA_ASIGNABLE,
  PERMISO_TERRENO_CUADRILLA_ASIGNABLE,
  PERMISO_TERRENO_CUADRILLA_DELEGABLE,
  PERMISO_TERRENO_TELEMETRIA_TRANSMITIR,
  PERMISO_VERIFICAR_MISION_TERRENO,
  PERMISO_EJECUTAR_MISION_TERRENO,
  PERMISO_ASISTENCIA_SOCIAL_ASIGNABLE,
]);

/** Permisos que habilitan acceso a módulos de gestión/oficina en `sgrai-web`. */
export const PERMISOS_PORTAL_WEB = new Set<string>([
  PERMISO_LEER_ROLES,
  PERMISO_GESTIONAR_ROLES,
  PERMISO_CREAR_ROLES,
  PERMISO_ELIMINAR_ROLES,
  PERMISO_LEER_CONFIGURACION_SISTEMA,
  PERMISO_EDITAR_CONFIGURACION_SISTEMA,
  PERMISO_LEER_AUDITORIA_SISTEMA,
  PERMISO_KANBAN_INCIDENTES,
  PERMISO_LEER_INCIDENTES,
  PERMISO_CREAR_INCIDENTE_MANUAL,
  PERMISO_LISTAR_AVISOS,
  "incidentes:avisos:verificar",
  "incidentes:avisos:descartar",
  PERMISO_DERIVAR_CUADRANTE,
  PERMISO_LISTAR_PUNTOS_CRITICOS,
  PERMISO_CREAR_PUNTO_CRITICO,
  PERMISO_EDITAR_PUNTO_CRITICO,
  PERMISO_ELIMINAR_PUNTO_CRITICO,
  PERMISO_ASIGNAR_MISION,
  PERMISO_CREAR_RECUPERACION,
  PERMISO_LEER_RECUPERACION,
  PERMISO_EDITAR_RECUPERACION,
  PERMISO_CERRAR_RECUPERACION,
  PERMISO_CREAR_ASISTENCIA_SOCIAL,
  PERMISO_LEER_ASISTENCIA_SOCIAL,
  PERMISO_GESTIONAR_FIBE,
  PERMISO_CREAR_EVENTO_PREVENCION,
  PERMISO_CERRAR_EVENTO_PREVENCION,
  PERMISO_LEER_EVENTOS_PREVENCION,
  PERMISO_CREAR_EVENTO_ATP,
  PERMISO_LEER_EVENTO_ATP,
  PERMISO_VINCULAR_EVENTO_ATP,
  PERMISO_EDITAR_EVENTO_ATP,
  PERMISO_ELIMINAR_EVENTO_ATP,
  PERMISO_LEER_PERSONAL,
  PERMISO_CREAR_PERSONAL,
  PERMISO_EDITAR_PERSONAL,
  PERMISO_GESTIONAR_PERSONAL,
  PERMISO_CREAR_RECURSO,
  PERMISO_LEER_RECURSO,
  PERMISO_EDITAR_RECURSO,
  PERMISO_ELIMINAR_RECURSO,
  PERMISO_ELIMINAR_CUADRILLA,
  PERMISO_CREAR_CUADRILLA,
  PERMISO_EDITAR_CUADRILLA,
  PERMISO_LEER_CUADRILLA,
  PERMISO_SOLICITUDES_APOYO_LEER,
  PERMISO_SOLICITUDES_APOYO_CREAR,
  PERMISO_SOLICITUDES_APOYO_GESTIONAR,
  PERMISO_VER_MAPA,
  PERMISO_DASHBOARD_ESTADISTICAS_LEER,
  PERMISO_REPORTES_SENAPRED_EXPORTAR,
  PERMISO_TERRENO_UNIDADES_SUPERVISAR,
]);

/**
 * Evalúa si el conjunto de permisos habilita supervisión transversal de unidades
 * en terreno, misiones, evidencia, telemetría y casos FIBE de terceros.
 */
export function puedeSupervisarTerreno(permisos?: Iterable<string> | null): boolean {
  if (!permisos) return false;
  for (const p of permisos) {
    if (p === PERMISO_TERRENO_UNIDADES_SUPERVISAR) return true;
  }
  return false;
}

/**
 * @deprecated No usar para autorización ni bypass RBAC. Evaluar siempre por permisos explícitos.
 */
export function esRolAdministrador(
  rolCodigo?: string | null,
  rolNombre?: string | null
): boolean {
  const codigo = (rolCodigo ?? "").trim().toUpperCase();
  const nombre = (rolNombre ?? "").trim().toLowerCase();
  return codigo === "ADMIN" || codigo === "ADMINISTRADOR" || nombre === "administrador";
}

/**
 * Calcula el cierre transitivo de un conjunto de permisos sobre un grafo dirigido,
 * protegiéndose contra ciclos mediante un conjunto de visitados.
 */
export function expandirCierreTransitivoPermisos(
  iniciales: Iterable<string>,
  grafo: Map<string, string[]>
): string[] {
  const visitados = new Set<string>();
  const cola: string[] = [];

  for (const id of iniciales) {
    if (id && !visitados.has(id)) {
      visitados.add(id);
      cola.push(id);
    }
  }

  while (cola.length > 0) {
    const actual = cola.shift()!;
    const hijos = grafo.get(actual) ?? [];
    for (const hijo of hijos) {
      if (hijo && !visitados.has(hijo)) {
        visitados.add(hijo);
        cola.push(hijo);
      }
    }
  }

  return Array.from(visitados);
}

const PERMISOS_COMPARTIDOS_TERRENO = new Set<string>([
  PERMISO_LEER_RECURSO,
  PERMISO_SOLICITUDES_APOYO_LEER,
  PERMISO_SOLICITUDES_APOYO_CREAR,
]);

/**
 * Evalúa las capacidades de acceso web/terreno y ficha operativa a partir
 * de los permisos efectivos del usuario/rol.
 */
export function evaluarCapacidadesTerreno(
  permisos: Iterable<string>,
  _esAdmin = false
): {
  puedeAccederTerreno: boolean;
  puedeAccederWeb: boolean;
  soloTerreno: boolean;
  esFichaTerreno: boolean;
} {
  const set = new Set(permisos);
  const puedeAccederTerreno = set.has(PERMISO_TERRENO_APP_ACCEDER);
  const puedeAccederWeb = Array.from(set).some(
    (permiso) =>
      PERMISOS_PORTAL_WEB.has(permiso) &&
      !(puedeAccederTerreno && PERMISOS_COMPARTIDOS_TERRENO.has(permiso))
  );
  const soloTerreno = puedeAccederTerreno && !puedeAccederWeb;
  const esFichaTerreno = Array.from(set).some((permiso) =>
    PERMISOS_FICHA_TERRENO.has(permiso)
  );

  return {
    puedeAccederTerreno,
    puedeAccederWeb,
    soloTerreno,
    esFichaTerreno,
  };
}

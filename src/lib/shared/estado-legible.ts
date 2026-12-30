/**
 * Etiquetas legibles y humanización de enums operativos para mensajes,
 * descripciones y respuestas expuestas a usuarios finales.
 */

export const ETIQUETAS_ESTADO_LEGIBLE: Record<string, string> = {
  // Recursos y unidades
  DISPONIBLE: "Disponible",
  EN_VERIFICACION: "En verificación",
  EN_PREVENCION: "En prevención",
  EN_RECUPERACION: "En recuperación",
  EN_MISION: "En misión",
  NO_DISPONIBLE: "No disponible",
  EN_MANTENCION: "En mantención",
  BAJO_STOCK: "Bajo stock",
  ASIGNADO: "Asignado",
  EN_USO: "En uso",
  // Misiones y operativos
  PLANIFICADA: "Planificada",
  DESPACHADA: "Despachada",
  EN_CURSO: "En curso",
  EN_EJECUCION: "En ejecución",
  COMPLETADA: "Completada",
  FINALIZADA: "Finalizada",
  CERRADA: "Cerrada",
  CANCELADA: "Cancelada",
  RECHAZADA: "Rechazada",
  // Incidentes y avisos
  PENDIENTE_VERIFICACION: "Pendiente de revisión",
  NO_VERIFICADO: "Pendiente de revisión",
  REPORTADO: "Reportado",
  DERIVADO_CUADRANTE: "Derivado a Cuadrante",
  VERIFICANDO: "Verificando",
  EN_ATENCION: "En atención",
  RESUELTO: "Resuelto",
  NO_ABORDABLE: "No Abordable",
  // Estados de terreno
  INACCESIBLE: "Inaccesible",
  ESTABLE: "Estable",
  CONTROLADO: "Controlado",
  FINALIZADO: "Finalizado",
  REQUIERE_SEGUIMIENTO: "Requiere seguimiento",
  CRITICO: "Crítico",
  // Prioridades
  BAJA: "Baja",
  MEDIA: "Media",
  ALTA: "Alta",
  CRITICA: "Crítica",
  // Dictámenes
  REQUIERE_CUADRILLA: "Requiere cuadrilla",
  // Compromiso de vivienda
  SIN_DANO: "Sin daño",
  LEVE: "Daño leve",
  MODERADO: "Daño moderado",
  GRAVE_INHABITABLE: "Grave / Inhabitable",
  // Otros estados operativos
  PENDIENTE: "Pendiente",
  EN_EVALUACION_FIBE: "En evaluación FIBE",
  DESCARTADO: "Descartado",
  ACTIVO: "Activo",
  INACTIVO: "Inactivo",
};

function capitalizarFrase(texto: string): string {
  const limpio = texto.replace(/_/g, " ").trim().toLowerCase();
  if (!limpio) return "";
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

/**
 * Devuelve la etiqueta legible de un estado operativo. Si el código no está
 * en el diccionario, lo transforma de UPPER_SNAKE_CASE a frase capitalizada.
 */
export function formatearEstadoLegible(estado?: string | null): string {
  if (!estado || typeof estado !== "string") return "Desconocido";
  const normalizado = estado.trim().toUpperCase();
  if (!normalizado) return "Desconocido";
  return ETIQUETAS_ESTADO_LEGIBLE[normalizado] ?? capitalizarFrase(normalizado);
}

/**
 * Reemplaza tokens enum en mayúsculas conocidos dentro de textos libres
 * (descripciones de bitácora, mensajes de respuesta) por sus etiquetas legibles.
 */
export function humanizarTextoConEnums(texto: string): string {
  if (!texto) return texto;
  return texto.replace(/['"]?([A-Z]{2,}(?:_[A-Z0-9]+)*)['"]?/g, (match, token: string) => {
    const etiqueta = ETIQUETAS_ESTADO_LEGIBLE[token];
    return etiqueta ?? match;
  });
}

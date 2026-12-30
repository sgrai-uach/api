import {
  db,
  sql,
  resolverRol,
  resolverTipoIncidente,
  resolverUsuario,
  verificarEntornoSeedPermitido,
} from "./core";

interface EventoAuditoriaSeed {
  evento: string;
  severidad: "INFO" | "WARN" | "HIGH" | "CRITICAL";
  modulo:
    | "AUTENTICACION"
    | "ROLES_PERMISOS"
    | "CONFIGURACION"
    | "PERSONAL"
    | "RECURSOS"
    | "UNIDADES"
    | "OPERACIONES"
    | "REPORTES";
  accion: string;
  entidadTipo: string;
  entidadId: string;
  entidadNombre: string;
  resumen: string;
  usuarioId: string | null;
  ip: string;
  ruta: string;
  metodo: string;
  codigoHttp: number;
  horasAtras: number;
}

/**
 * Siembra eventos de auditoría estructurada (Migración 090) de forma idempotente
 * para poblar el panel de Auditoría del Sistema en Configuración.
 */
export async function sembrarAuditoriaSistema(): Promise<void> {
  console.log("🛡️  Sembrando eventos de auditoría estructurada del sistema (090)...");

  const [admin, encargado, supervisor, rolLider, tipoInundacion] = await Promise.all([
    resolverUsuario("admin@valdivia.cl"),
    resolverUsuario("encargado@valdivia.cl"),
    resolverUsuario("supervisor@valdivia.cl"),
    resolverRol("LIDER_CUADRANTE"),
    resolverTipoIncidente("Inundación"),
  ]);

  await sql`
    DELETE FROM auditoria_seguridad
    WHERE detalle_json->>'origenSeed' = 'auditoria-sistema'
  `.execute(db);

  const eventos: EventoAuditoriaSeed[] = [
    {
      evento: "LOGIN_EXITOSO",
      severidad: "INFO",
      modulo: "AUTENTICACION",
      accion: "LOGIN",
      entidadTipo: "usuario",
      entidadId: admin.id,
      entidadNombre: "admin@valdivia.cl",
      resumen: "Inicio de sesión exitoso de Administrador DGRD.",
      usuarioId: admin.id,
      ip: "127.0.0.1",
      ruta: "/api/seguridad/login",
      metodo: "POST",
      codigoHttp: 200,
      horasAtras: 120,
    },
    {
      evento: "LOGIN_FALLIDO",
      severidad: "WARN",
      modulo: "AUTENTICACION",
      accion: "LOGIN",
      entidadTipo: "usuario",
      entidadId: encargado.id,
      entidadNombre: "encargado@valdivia.cl",
      resumen: "Intento de inicio de sesión con contraseña incorrecta.",
      usuarioId: encargado.id,
      ip: "192.168.10.24",
      ruta: "/api/seguridad/login",
      metodo: "POST",
      codigoHttp: 401,
      horasAtras: 96,
    },
    {
      evento: "LOGIN_BLOQUEADO",
      severidad: "HIGH",
      modulo: "AUTENTICACION",
      accion: "BLOQUEO",
      entidadTipo: "usuario",
      entidadId: "cuenta-externa",
      entidadNombre: "intento.externo@valdivia.cl",
      resumen: "Bloqueo temporal por exceder límite de intentos fallidos de acceso.",
      usuarioId: null,
      ip: "198.51.100.45",
      ruta: "/api/seguridad/login",
      metodo: "POST",
      codigoHttp: 429,
      horasAtras: 72,
    },
    {
      evento: "ROL_CREADO",
      severidad: "INFO",
      modulo: "ROLES_PERMISOS",
      accion: "CREAR",
      entidadTipo: "rol",
      entidadId: rolLider.id,
      entidadNombre: "Líder de Cuadrante",
      resumen: "Creación del rol operativo Líder de Cuadrante para gestión territorial.",
      usuarioId: admin.id,
      ip: "127.0.0.1",
      ruta: "/api/seguridad/roles",
      metodo: "POST",
      codigoHttp: 201,
      horasAtras: 60,
    },
    {
      evento: "PERMISOS_ROL_ACTUALIZADOS",
      severidad: "WARN",
      modulo: "ROLES_PERMISOS",
      accion: "CAMBIAR_PERMISOS",
      entidadTipo: "rol",
      entidadId: "20000000-0000-4000-8000-000000000001",
      entidadNombre: "Administrador",
      resumen: "Asignación de permisos sistema:auditoria:leer y dashboard:estadisticas:leer.",
      usuarioId: admin.id,
      ip: "127.0.0.1",
      ruta: "/api/seguridad/roles/20000000-0000-4000-8000-000000000001/permisos",
      metodo: "PUT",
      codigoHttp: 200,
      horasAtras: 48,
    },
    {
      evento: "ACCESO_DENEGADO_RBAC",
      severidad: "HIGH",
      modulo: "ROLES_PERMISOS",
      accion: "DENEGADO",
      entidadTipo: "usuario",
      entidadId: encargado.id,
      entidadNombre: "encargado@valdivia.cl",
      resumen: "Acceso denegado a módulo de auditoría del sistema por falta de permiso.",
      usuarioId: encargado.id,
      ip: "192.168.10.18",
      ruta: "/api/sistema/auditoria",
      metodo: "GET",
      codigoHttp: 403,
      horasAtras: 36,
    },
    {
      evento: "CUADRANTE_ACTUALIZADO",
      severidad: "INFO",
      modulo: "CONFIGURACION",
      accion: "ACTUALIZAR",
      entidadTipo: "cuadrante",
      entidadId: "30000000-0000-4000-8000-000000000001",
      entidadNombre: "Cuadrante Norte",
      resumen: "Actualización de color y textura accesible del Cuadrante Norte.",
      usuarioId: admin.id,
      ip: "127.0.0.1",
      ruta: "/api/sistema/cuadrantes/30000000-0000-4000-8000-000000000001",
      metodo: "PATCH",
      codigoHttp: 200,
      horasAtras: 30,
    },
    {
      evento: "TIPO_AFECTACION_CREADO",
      severidad: "INFO",
      modulo: "CONFIGURACION",
      accion: "CREAR",
      entidadTipo: "tipo_afectacion",
      entidadId: tipoInundacion.id,
      entidadNombre: tipoInundacion.nombre,
      resumen: "Alta de tipo de afectación en catálogo de configuración del sistema.",
      usuarioId: admin.id,
      ip: "127.0.0.1",
      ruta: "/api/sistema/tipos-afectacion",
      metodo: "POST",
      codigoHttp: 201,
      horasAtras: 24,
    },
    {
      evento: "EMPLEADO_CREADO",
      severidad: "INFO",
      modulo: "PERSONAL",
      accion: "CREAR",
      entidadTipo: "usuario",
      entidadId: "d1000000-0000-4000-8000-000000000021",
      entidadNombre: "Rodrigo Cárdenas",
      resumen: "Registro de funcionario municipal asignado a Cuadrante Norte.",
      usuarioId: admin.id,
      ip: "127.0.0.1",
      ruta: "/api/personal",
      metodo: "POST",
      codigoHttp: 201,
      horasAtras: 18,
    },
    {
      evento: "RECURSO_ACTUALIZADO",
      severidad: "INFO",
      modulo: "RECURSOS",
      accion: "ACTUALIZAR",
      entidadTipo: "recurso",
      entidadId: "e1000000-0000-4000-8000-000000000001",
      entidadNombre: 'Motobomba Caudal 4"',
      resumen: "Actualización de stock y clasificación COGRID en inventario logístico.",
      usuarioId: encargado.id,
      ip: "127.0.0.1",
      ruta: "/api/recursos/e1000000-0000-4000-8000-000000000001",
      metodo: "PATCH",
      codigoHttp: 200,
      horasAtras: 12,
    },
    {
      evento: "CUADRILLA_ACTUALIZADA",
      severidad: "INFO",
      modulo: "UNIDADES",
      accion: "ACTUALIZAR",
      entidadTipo: "cuadrilla",
      entidadId: "c1000000-0000-4000-8000-000000000001",
      entidadNombre: "Cuadrilla Aguas Lluvias Alfa",
      resumen: "Actualización de dotación operativa de Cuadrilla Aguas Lluvias Alfa.",
      usuarioId: encargado.id,
      ip: "127.0.0.1",
      ruta: "/api/cuadrillas/c1000000-0000-4000-8000-000000000001",
      metodo: "PATCH",
      codigoHttp: 200,
      horasAtras: 6,
    },
    {
      evento: "EVENTO_ATP_CREADO",
      severidad: "INFO",
      modulo: "OPERACIONES",
      accion: "CREAR",
      entidadTipo: "evento_atp",
      entidadId: "7a620000-0000-4000-8000-000000000001",
      entidadNombre: "ATP-2026-9001",
      resumen: "Activación de Alerta Temprana Preventiva comunal por sistema frontal.",
      usuarioId: encargado.id,
      ip: "127.0.0.1",
      ruta: "/api/eventos-atp",
      metodo: "POST",
      codigoHttp: 201,
      horasAtras: 3,
    },
    {
      evento: "INFORME_SENAPRED_EXPORTADO",
      severidad: "INFO",
      modulo: "REPORTES",
      accion: "EXPORTAR",
      entidadTipo: "reporte_senapred",
      entidadId: "alfa-37g-export",
      entidadNombre: "Informe ALFA 37G (PDF)",
      resumen: "Exportación oficial de Informe ALFA 37G hacia SENAPRED.",
      usuarioId: supervisor.id,
      ip: "127.0.0.1",
      ruta: "/api/reportes/senapred/alfa37g",
      metodo: "POST",
      codigoHttp: 200,
      horasAtras: 1,
    },
  ];

  for (const item of eventos) {
    const creadoEn = new Date(Date.now() - item.horasAtras * 60 * 60 * 1000);
    const detalle = JSON.stringify({
      origenSeed: "auditoria-sistema",
      modulo: item.modulo,
      accion: item.accion,
    });

    await sql`
      INSERT INTO auditoria_seguridad (
        evento, severidad, modulo, accion,
        entidad_tipo, entidad_id, entidad_nombre, resumen,
        usuario_id, ip, user_agent, ruta, metodo, codigo_http,
        detalle_json, creado_en
      )
      VALUES (
        ${item.evento},
        ${item.severidad},
        ${item.modulo},
        ${item.accion},
        ${item.entidadTipo},
        ${item.entidadId},
        ${item.entidadNombre},
        ${item.resumen},
        ${item.usuarioId}::uuid,
        ${item.ip},
        'SGRAI-Seed/1.0',
        ${item.ruta},
        ${item.metodo},
        ${item.codigoHttp},
        ${detalle}::jsonb,
        ${creadoEn}
      )
    `.execute(db);
  }

  console.log(`   ✅ ${eventos.length} eventos de auditoría estructurada sembrados.`);
}

const EJECUTADO_DIRECTAMENTE =
  typeof require !== "undefined" &&
  typeof module !== "undefined" &&
  require.main === module;

if (EJECUTADO_DIRECTAMENTE || process.argv[1]?.includes("auditoria-sistema")) {
  verificarEntornoSeedPermitido(false);
  sembrarAuditoriaSistema()
    .then(async () => {
      await db.destroy();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("❌ Error en seed auditoria-sistema:", err);
      await db.destroy();
      process.exit(1);
    });
}

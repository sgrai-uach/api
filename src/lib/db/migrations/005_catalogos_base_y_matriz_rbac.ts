import { sql, type Kysely } from "kysely";

/**
 * Migración 005 — Catálogos estructurales del sistema y matriz RBAC v1.0.
 *
 * Incluye:
 * - 4 cuadrantes base (CUA_NORTE, CUA_SUR, CUA_COSTA, CUA_CALLE_CALLE)
 * - 9 roles institucionales del sistema (todos con es_sistema = true)
 * - 63 permisos, 44 implicaciones y 128 asignaciones rol_permiso (asignado_por_id = NULL)
 * - 11 tipos de incidente y 4 fuentes de incidente
 * - 0 usuarios (la provisión de cuentas vive exclusivamente en seeds y bootstrap-admin)
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. Cuadrantes base de Valdivia (4)
  await sql`
    INSERT INTO cuadrante (id, codigo, nombre, direccion, descripcion, color, textura, activo)
    VALUES
      ('30000000-0000-4000-8000-000000000004', 'CUA_CALLE_CALLE', 'Cuadrante Calle Calle', 'Collico, Valdivia', 'Jurisdicción y cobertura territorial eje fluvial e interior (Collico, Corvi)', '#D97706', 'DIAGONAL_IZQ', true),
      ('30000000-0000-4000-8000-000000000003', 'CUA_COSTA', 'Cuadrante Costa', 'Niebla, Valdivia', 'Jurisdicción y cobertura territorial zona costera (Niebla, Los Molinos, Corral)', '#0284C7', 'PUNTOS', true),
      ('30000000-0000-4000-8000-000000000001', 'CUA_NORTE', 'Cuadrante Norte', 'Las Ánimas, Valdivia', 'Jurisdicción y cobertura territorial norte de Valdivia (Las Ánimas, Cabo Blanco)', '#1B6F7D', 'DIAGONAL_DER', true),
      ('30000000-0000-4000-8000-000000000002', 'CUA_SUR', 'Cuadrante Sur', 'Angachilla, Valdivia', 'Jurisdicción y cobertura territorial sur de Valdivia (Angachilla, Guacamayo)', '#2E7D32', 'CUADRICULA', true)
    ON CONFLICT (codigo) DO UPDATE SET
      nombre = EXCLUDED.nombre,
      direccion = EXCLUDED.direccion,
      descripcion = EXCLUDED.descripcion,
      color = EXCLUDED.color,
      textura = EXCLUDED.textura,
      activo = EXCLUDED.activo;
  `.execute(db);

  // 2. Roles institucionales del sistema (9, todos es_sistema = true)
  await sql`
    INSERT INTO rol (id, codigo, nombre, descripcion, activo, es_sistema, es_global)
    VALUES
      ('20000000-0000-4000-8000-000000000001', 'ADMIN', 'Administrador', 'Acceso total y configuración del sistema', true, true, true),
      ('20000000-0000-4000-8000-000000000002', 'CALL_CENTER', 'Call Center', 'Recepción de avisos y despacho primario', true, true, true),
      ('20000000-0000-4000-8000-000000000003', 'ENCARGADO', 'Encargado de Operaciones', 'Gestión táctica de operaciones y misiones', true, true, true),
      ('20000000-0000-4000-8000-000000000010', 'SUPERVISOR', 'Encargado Comunal', 'Monitoreo gerencial, estadísticas, reportería SENAPRED', true, true, true),
      ('20000000-0000-4000-8000-000000000011', 'LIDER_CUADRANTE', 'Líder de Cuadrante', 'Responsable de recibir incidentes derivados a su cuadrante, despachar patrullas de preevaluación, asignar cuadrillas y gestionar las cuadrillas del cuadrante', true, true, false),
      ('20000000-0000-4000-8000-000000000004', 'PATRULLA_VERIFICADORA', 'Patrulla Verificadora', 'Evaluación y verificación en terreno', true, true, false),
      ('20000000-0000-4000-8000-000000000005', 'CAPATAZ_CUADRILLA', 'Capataz de Cuadrilla', 'Capataz operativo a cargo de una cuadrilla en terreno', true, true, false),
      ('20000000-0000-4000-8000-000000000009', 'BRIGADISTA', 'Brigadista', 'Miembro operativo ejecutor en terreno', true, true, false),
      ('20000000-0000-4000-8000-000000000006', 'ASISTENTE_SOCIAL', 'Asistente Social', 'Levantamiento de ficha FIBE y vulnerabilidad social', true, true, false)
    ON CONFLICT (codigo) DO UPDATE SET
      nombre = EXCLUDED.nombre,
      descripcion = EXCLUDED.descripcion,
      activo = EXCLUDED.activo,
      es_sistema = EXCLUDED.es_sistema,
      es_global = EXCLUDED.es_global;
  `.execute(db);

  // 3. Catálogo de permisos granulares (63)
  await sql`
    INSERT INTO permiso (id, codigo, nombre, descripcion, modulo)
    VALUES
      ('98c56ff0-aa33-49a8-8f40-be9a6c912871', 'asistencia_social:asignable', 'Elegible como Asistente Social', 'Permite asignar funcionarios de este rol a casos de Asistencia Social / FIBE, habilitar ficha de terreno y mostrarlos en el mapa operativo', 'Asistencia Social'),
      ('db1e60d1-9cad-4f7b-a4bb-ef687b900c3c', 'asistencia_social:crear', 'Crear Evento de Asistencia Social', 'Permite registrar eventos excepcionales de asistencia social y requerimientos para ficha FIBE', 'Eventos ATP'),
      ('10000000-0000-4000-8000-000000000047', 'asistencia_social:fibe:gestionar', 'Gestionar Ficha FIBE de Asistencia Social', 'Permite registrar y actualizar los datos oficiales de la Ficha Básica de Emergencia (FIBE) en casos de asistencia social', 'Eventos ATP'),
      ('10000000-0000-4000-8000-000000000019', 'asistencia_social:leer', 'Listar Eventos de Asistencia Social', 'Permite consultar el catálogo y panel de eventos pendientes de asistencia social', 'Eventos ATP'),
      ('10000000-0000-4000-8000-000000000002', 'crear_incidente_manual', 'Crear Incidente Manual', 'Permite el ingreso manual de incidentes desde Call Center o funcionarios', 'Incidentes'),
      ('6246c139-94c0-4493-863e-8cf354c3bba5', 'cuadrillas:crear', 'Crear Cuadrillas', 'Permite crear cuadrillas operativas con personal y recursos existentes', 'Recursos y Personal'),
      ('f47220d7-a075-4019-b575-22d5fd8b142e', 'cuadrillas:editar', 'Editar Cuadrillas', 'Permite editar cuadrillas operativas existentes', 'Recursos y Personal'),
      ('10000000-0000-4000-8000-000000000032', 'cuadrillas:eliminar', 'Desactivar Cuadrillas', 'Permite dar de baja lógica cuadrillas operativas y liberar dotación de recursos y personal', 'Recursos y Personal'),
      ('99925a83-368e-480d-a92b-897cf1c3623c', 'cuadrillas:leer', 'Listar Cuadrillas', 'Permite consultar las cuadrillas operativas', 'Recursos y Personal'),
      ('249e1ec5-59da-43e0-8424-6b856a0ee557', 'dashboard:estadisticas:leer', 'Visualizar Dashboard Estadístico de Gestión', 'Permite consultar métricas agregadas, tendencias mensuales de incidentes, consumo de inventario y tiempos operativos en el dashboard gerencial', 'Reportería y Analítica'),
      ('10000000-0000-4000-8000-000000000009', 'eventos_atp:crear', 'Crear Eventos ATP', 'Permite crear y gestionar Eventos de Alerta Temprana Preventiva (ATP) y sus entidades asociadas', 'Eventos ATP'),
      ('b74052d9-7b27-4aad-8868-e7f48f6ace25', 'eventos_atp:editar', 'Editar Eventos ATP', 'Permite modificar datos, nivel de alerta, fechas, cuadrantes y decretar el cierre oficial de un Evento de Alerta Temprana Preventiva', 'Eventos ATP'),
      ('2545260a-6fad-476c-8f7f-9606aa8ed6b1', 'eventos_atp:eliminar', 'Dar de baja Eventos ATP', 'Permite dar de baja lógicamente un Evento de Alerta Temprana Preventiva preservando su trazabilidad histórica y rechazando operaciones activas vinculadas', 'Eventos ATP'),
      ('54a94de1-4b99-44f3-a95f-08a1cb1f2ade', 'eventos_atp:leer', 'Consultar Eventos ATP', 'Permite consultar el listado, el detalle y el resumen de entidades de los Eventos de Alerta Temprana Preventiva', 'Eventos ATP'),
      ('af094251-286a-4fc3-aa7a-36c121cf315f', 'eventos_atp:vincular', 'Vincular entidades a Eventos ATP', 'Permite vincular y desvincular incidentes, eventos de prevención, operativos de recuperación y casos de asistencia social a un Evento ATP activo', 'Eventos ATP'),
      ('10000000-0000-4000-8000-000000000049', 'geolocalizacion:mapa:leer', 'Visualizar Mapa Operativo', 'Permite visualizar las capas cartográficas georreferenciadas de incidentes, puntos críticos, recursos, unidades en terreno y límites de cuadrantes.', 'Geolocalización'),
      ('10000000-0000-4000-8000-000000000007', 'incidentes:avisos:descartar', 'Descartar Avisos', 'Permite descartar avisos con justificación motivada', 'Incidentes'),
      ('10000000-0000-4000-8000-000000000005', 'incidentes:avisos:leer', 'Listar Bandeja de Avisos', 'Permite consultar los avisos pendientes en la bandeja de Call Center', 'Incidentes'),
      ('10000000-0000-4000-8000-000000000006', 'incidentes:avisos:verificar', 'Verificar Avisos', 'Permite verificar y promover un reporte a incidente formal ICS', 'Incidentes'),
      ('83af30ad-ac2f-4754-9d95-34d4c497562c', 'incidentes:derivar_cuadrante', 'Derivar Incidente a Cuadrante', 'Permite al Encargado de Operaciones derivar incidentes reportados al cuadrante correspondiente', 'Incidentes'),
      ('10000000-0000-4000-8000-000000000015', 'incidentes:kanban', 'Tablero Kanban de Incidentes', 'Permite visualizar y gestionar incidentes en el tablero Kanban', 'Incidentes'),
      ('10000000-0000-4000-8000-000000000063', 'incidentes:leer', 'Visualizar Listado de Incidentes', 'Permite consultar el listado paginado y detalle de incidentes comunales en modo solo lectura', 'Incidentes'),
      ('10000000-0000-4000-8000-000000000008', 'misiones:asignar', 'Asignar Misiones', 'Permite asignar misiones operativas a cuadrillas y patrullas', 'Misiones'),
      ('10000000-0000-4000-8000-000000000013', 'misiones:leer', 'Visualizar Detalle de Misiones', 'Permite consultar el detalle exhaustivo de misiones operativas, incidentes asociados y reportes de terreno', 'Misiones'),
      ('10000000-0000-4000-8000-000000000042', 'misiones:terreno:ejecutar', 'Ejecutar Misiones en Terreno', 'Permite al delegado de cuadrilla gestionar, rechazar o ejecutar misiones asignadas en terreno', 'Misiones'),
      ('10000000-0000-4000-8000-000000000036', 'misiones:terreno:verificar', 'Verificar y Aceptar Misiones en Terreno', 'Permite a la patrulla verificadora recibir, confirmar y gestionar notificaciones y misiones en terreno', 'Misiones'),
      ('10000000-0000-4000-8000-000000000023', 'personal:crear', 'Registrar Personal', 'Permite registrar nuevos funcionarios y sus fichas de terreno', 'Recursos y Personal'),
      ('10000000-0000-4000-8000-000000000024', 'personal:editar', 'Editar Personal', 'Permite modificar los datos institucionales y la disponibilidad de los funcionarios', 'Recursos y Personal'),
      ('10000000-0000-4000-8000-000000000025', 'personal:gestionar', 'Gestionar Personal', 'Permite dar de baja funcionarios y administrar completamente el módulo de personal', 'Recursos y Personal'),
      ('10000000-0000-4000-8000-000000000022', 'personal:leer', 'Listar Personal', 'Permite consultar el directorio de funcionarios y su disponibilidad operativa', 'Recursos y Personal'),
      ('10000000-0000-4000-8000-000000000100', 'prevencion:eventos:cerrar', 'Cerrar Evento de Prevención', 'Permite declarar concluido un evento de prevención en ejecución, restituir herramientas al inventario y liberar cuadrillas y patrullas', 'Eventos ATP'),
      ('10000000-0000-4000-8000-000000000021', 'prevencion:eventos:crear', 'Crear Evento de Prevención', 'Permite generar eventos de prevención, asignar recursos y despachar patrullas a puntos críticos sin requerir incidente previo', 'Eventos ATP'),
      ('10000000-0000-4000-8000-000000000046', 'prevencion:eventos:leer', 'Listar Eventos de Prevención', 'Permite consultar el listado paginado y detalle operativo de eventos y misiones preventivas desplegadas en puntos críticos', 'Eventos ATP'),
      ('10000000-0000-4000-8000-000000000018', 'puntos_criticos:crear', 'Crear Puntos Críticos', 'Permite registrar nuevos puntos críticos y sectores vulnerables en el mapa y catálogo comunal', 'Eventos ATP'),
      ('10000000-0000-4000-8000-000000000017', 'puntos_criticos:editar', 'Editar Puntos Críticos', 'Permite modificar características, factores de riesgo y coordenadas geográficas de puntos críticos existentes', 'Eventos ATP'),
      ('10000000-0000-4000-8000-000000000016', 'puntos_criticos:eliminar', 'Eliminar Puntos Críticos', 'Permite dar de baja lógica puntos críticos y sectores vulnerables del catálogo comunal', 'Eventos ATP'),
      ('03cdcd6e-473f-4301-98e0-f7fc4f4268bf', 'puntos_criticos:leer', 'Listar Puntos Críticos', 'Permite acceder al inventario y monitoreo territorial de puntos críticos en Valdivia', 'Eventos ATP'),
      ('10000000-0000-4000-8000-000000000081', 'recuperacion:cerrar', 'Cerrar Operativo de Recuperación', 'Permite decretar la conclusión formal de un operativo de recuperación en ejecución, reintegrar remanentes y liberar patrullas', 'Eventos ATP'),
      ('282ab687-38b3-4f79-a8c1-560bfb4d964c', 'recuperacion:crear', 'Crear Evento de Recuperación', 'Permite generar eventos de recuperación y despachar patrullas con recursos sin incidente formal previo', 'Eventos ATP'),
      ('10000000-0000-4000-8000-000000000045', 'recuperacion:editar', 'Editar Operativo de Recuperación', 'Permite modificar la descripción, fecha estimada de término y dotación de insumos de operativos de recuperación activos', 'Eventos ATP'),
      ('10000000-0000-4000-8000-000000000043', 'recuperacion:leer', 'Visualizar Operativos de Recuperación', 'Permite consultar el listado paginado y detalle de operativos de recuperación post-desastre', 'Eventos ATP'),
      ('10000000-0000-4000-8000-000000000001', 'recursos:crear', 'Crear Recursos', 'Permite crear nuevos recursos en el inventario logístico', 'Recursos y Personal'),
      ('10000000-0000-4000-8000-000000000011', 'recursos:editar', 'Editar Recursos', 'Permite modificar características, inventario y estado operativo de recursos existentes', 'Recursos y Personal'),
      ('10000000-0000-4000-8000-000000000012', 'recursos:eliminar', 'Eliminar Recursos', 'Permite dar de baja lógica recursos del inventario', 'Recursos y Personal'),
      ('10000000-0000-4000-8000-000000000010', 'recursos:leer', 'Listar Recursos', 'Permite consultar el listado del inventario logístico y verificar stock', 'Recursos y Personal'),
      ('10000000-0000-4000-8000-000000000039', 'reportes:crear', 'Crear Reportes Técnicos de Terreno', 'Permite a patrullas verificadoras y cuadrillas emitir informes técnicos de terreno y cerrar misiones operativas', 'Misiones'),
      ('4d47385c-743a-40e2-953a-42dfaa7800f5', 'reportes:senapred:exportar', 'Exportar Reporte Oficial SENAPRED (Informe Alfa 37G)', 'Permite generar y descargar el Informe Alfa 37G consolidado para SENAPRED con registro de auditoría', 'Reportería y Analítica'),
      ('71bf0abe-c89d-4208-9461-64e425421e73', 'seguridad:roles:crear', 'Crear Roles', 'Permite crear nuevos perfiles personalizados de usuario con sus permisos iniciales', 'Seguridad'),
      ('bc780463-06c5-4091-ab79-5165319ee483', 'seguridad:roles:eliminar', 'Eliminar Roles', 'Permite eliminar roles del sistema (excepto el perfil Administrador)', 'Seguridad'),
      ('10000000-0000-4000-8000-000000000004', 'seguridad:roles:gestionar', 'Gestionar Roles y Permisos', 'Permite asignar o revocar permisos a los perfiles del sistema', 'Seguridad'),
      ('10000000-0000-4000-8000-000000000003', 'seguridad:roles:leer', 'Visualizar Roles y Permisos', 'Permite consultar el listado y detalle de perfiles y sus permisos actuales', 'Seguridad'),
      ('d1f2376e-e724-4291-b040-e0584f144100', 'sistema:auditoria:leer', 'Ver Auditoría del Sistema', 'Permite consultar, filtrar y exportar el registro de auditoría de cambios y accesos en Configuración del Sistema', 'Sistema'),
      ('b91f24c6-5500-42d6-8bf4-98ba9e90fec6', 'sistema:configuracion:editar', 'Modificar Configuración del Sistema', 'Permite crear, editar y activar/desactivar tipos de afectación y cuadrantes en la configuración del sistema', 'Sistema'),
      ('59028569-e87f-44fc-b73e-7daaaffea572', 'sistema:configuracion:leer', 'Ver Configuración del Sistema', 'Permite acceder a la pestaña de Configuración del Sistema y consultar información del sistema, tipos de afectación y cuadrantes', 'Sistema'),
      ('9d9a97d1-0e0f-4634-be79-b82fa4f1cd13', 'solicitudes_apoyo:crear', 'Enviar solicitudes de apoyo', 'Permite generar solicitudes de apoyo de recursos para incidentes, cancelar solicitudes pendientes y registrar el cierre/devolución de apoyos de su cuadrante.', 'Solicitudes de Apoyo'),
      ('e91f18ba-61ae-49dd-9f8e-5e412b6b962c', 'solicitudes_apoyo:gestionar', 'Recibir y resolver solicitudes de apoyo', 'Permite recibir solicitudes entrantes en la bandeja centralizada, consultar disponibilidad, carga activa y proximidad en todos los cuadrantes, aprobar asignaciones temporales, rechazar con motivo y cerrar requerimientos. Recomendado para roles con Alcance Global.', 'Solicitudes de Apoyo'),
      ('0067d92e-75c5-4090-87b5-f84e9731295a', 'solicitudes_apoyo:leer', 'Consultar solicitudes de apoyo', 'Permite consultar solicitudes de apoyo y asignaciones temporales (acotado a su cuadrante en roles por cuadrante, o comunal en roles globales) y recibir notificaciones de préstamos/retornos de su cuadrante.', 'Solicitudes de Apoyo'),
      ('fd06fae4-20ab-4e01-b9ef-cf9fce0be29e', 'terreno:app:acceder', 'Acceder a la Aplicación de Terreno', 'Habilita el inicio de sesión y acceso operativo a la aplicación móvil de terreno (sgrai-pwa)', 'Terreno'),
      ('e01fbc5f-9da9-4641-bf70-f46c152adbde', 'terreno:cuadrilla:asignable', 'Asignable a Cuadrilla (Dotación)', 'Permite integrar la dotación operativa de una Cuadrilla, habilita ficha operativa de terreno y acceso a terreno', 'Terreno'),
      ('72260fee-8e83-4108-8801-212de0f55f1e', 'terreno:cuadrilla:delegable', 'Elegible como Delegado / Líder de Cuadrilla', 'Permite designar funcionarios de este rol como Delegado o Líder de Cuadrilla e incluye automáticamente permisos de ejecución de misiones, reportes y telemetría GPS', 'Terreno'),
      ('e3ee65e4-64dd-466a-a56b-5d7936fce98e', 'terreno:patrulla:asignable', 'Asignable a Patrulla Verificadora', 'Permite asignar funcionarios de este rol a una Patrulla Verificadora, habilita ficha operativa de terreno y acceso a terreno', 'Terreno'),
      ('1e908d24-adfc-4396-9db7-0230f6bfa841', 'terreno:telemetria:transmitir', 'Transmitir Telemetría GPS', 'Permite enviar coordenadas GPS en tiempo real desde terreno vía Socket.IO o REST', 'Terreno'),
      ('10000000-0000-4000-8000-000000000101', 'terreno:unidades:supervisar', 'Supervisar Unidades y Casos en Terreno', 'Permite supervisar y operar misiones, hitos, evidencia, telemetría y casos FIBE de cualquier unidad o profesional sin requerir asignación directa', 'Misiones')
    ON CONFLICT (codigo) DO UPDATE SET
      nombre = EXCLUDED.nombre,
      descripcion = EXCLUDED.descripcion,
      modulo = EXCLUDED.modulo;
  `.execute(db);

  // 4. Grafo de implicaciones de permisos (44)
  await sql`
    INSERT INTO permiso_implicacion (permiso_padre_id, permiso_hijo_id)
    SELECT p_padre.id, p_hijo.id
    FROM (
      VALUES
      ('asistencia_social:asignable', 'asistencia_social:leer'),
      ('asistencia_social:asignable', 'terreno:telemetria:transmitir'),
      ('asistencia_social:crear', 'asistencia_social:leer'),
      ('asistencia_social:fibe:gestionar', 'asistencia_social:leer'),
      ('cuadrillas:crear', 'cuadrillas:leer'),
      ('cuadrillas:editar', 'cuadrillas:leer'),
      ('cuadrillas:eliminar', 'cuadrillas:leer'),
      ('eventos_atp:crear', 'eventos_atp:leer'),
      ('eventos_atp:editar', 'eventos_atp:leer'),
      ('eventos_atp:eliminar', 'eventos_atp:leer'),
      ('eventos_atp:vincular', 'eventos_atp:leer'),
      ('misiones:terreno:ejecutar', 'misiones:leer'),
      ('misiones:terreno:verificar', 'misiones:leer'),
      ('personal:crear', 'personal:leer'),
      ('personal:editar', 'personal:leer'),
      ('personal:gestionar', 'personal:leer'),
      ('prevencion:eventos:cerrar', 'prevencion:eventos:leer'),
      ('prevencion:eventos:crear', 'prevencion:eventos:leer'),
      ('puntos_criticos:crear', 'puntos_criticos:leer'),
      ('puntos_criticos:editar', 'puntos_criticos:leer'),
      ('puntos_criticos:eliminar', 'puntos_criticos:leer'),
      ('recuperacion:cerrar', 'recuperacion:leer'),
      ('recuperacion:crear', 'recuperacion:leer'),
      ('recuperacion:editar', 'recuperacion:leer'),
      ('recursos:crear', 'recursos:leer'),
      ('recursos:editar', 'recursos:leer'),
      ('recursos:eliminar', 'recursos:leer'),
      ('seguridad:roles:crear', 'seguridad:roles:leer'),
      ('seguridad:roles:eliminar', 'seguridad:roles:leer'),
      ('seguridad:roles:gestionar', 'seguridad:roles:leer'),
      ('sistema:configuracion:editar', 'sistema:configuracion:leer'),
      ('solicitudes_apoyo:crear', 'solicitudes_apoyo:leer'),
      ('solicitudes_apoyo:gestionar', 'solicitudes_apoyo:leer'),
      ('terreno:cuadrilla:asignable', 'misiones:leer'),
      ('terreno:cuadrilla:asignable', 'terreno:app:acceder'),
      ('terreno:cuadrilla:delegable', 'misiones:terreno:ejecutar'),
      ('terreno:cuadrilla:delegable', 'reportes:crear'),
      ('terreno:cuadrilla:delegable', 'terreno:cuadrilla:asignable'),
      ('terreno:cuadrilla:delegable', 'terreno:telemetria:transmitir'),
      ('terreno:patrulla:asignable', 'misiones:leer'),
      ('terreno:patrulla:asignable', 'misiones:terreno:verificar'),
      ('terreno:patrulla:asignable', 'reportes:crear'),
      ('terreno:patrulla:asignable', 'terreno:app:acceder'),
      ('terreno:patrulla:asignable', 'terreno:telemetria:transmitir')
    ) AS rel(padre_codigo, hijo_codigo)
    INNER JOIN permiso p_padre ON p_padre.codigo = rel.padre_codigo
    INNER JOIN permiso p_hijo ON p_hijo.codigo = rel.hijo_codigo
    ON CONFLICT DO NOTHING;
  `.execute(db);

  // 5. Matriz rol_permiso inicial (127 asignaciones directas, asignado_por_id = NULL)
  await sql`
    INSERT INTO rol_permiso (rol_id, permiso_id)
    SELECT r.id, p.id
    FROM (
      VALUES
      ('ADMIN', 'asistencia_social:crear'),
      ('ADMIN', 'asistencia_social:fibe:gestionar'),
      ('ADMIN', 'asistencia_social:leer'),
      ('ADMIN', 'crear_incidente_manual'),
      ('ADMIN', 'cuadrillas:crear'),
      ('ADMIN', 'cuadrillas:editar'),
      ('ADMIN', 'cuadrillas:eliminar'),
      ('ADMIN', 'cuadrillas:leer'),
      ('ADMIN', 'dashboard:estadisticas:leer'),
      ('ADMIN', 'eventos_atp:crear'),
      ('ADMIN', 'eventos_atp:editar'),
      ('ADMIN', 'eventos_atp:eliminar'),
      ('ADMIN', 'eventos_atp:leer'),
      ('ADMIN', 'eventos_atp:vincular'),
      ('ADMIN', 'geolocalizacion:mapa:leer'),
      ('ADMIN', 'incidentes:avisos:descartar'),
      ('ADMIN', 'incidentes:avisos:leer'),
      ('ADMIN', 'incidentes:avisos:verificar'),
      ('ADMIN', 'incidentes:derivar_cuadrante'),
      ('ADMIN', 'incidentes:kanban'),
      ('ADMIN', 'incidentes:leer'),
      ('ADMIN', 'misiones:asignar'),
      ('ADMIN', 'misiones:leer'),
      ('ADMIN', 'misiones:terreno:ejecutar'),
      ('ADMIN', 'misiones:terreno:verificar'),
      ('ADMIN', 'personal:crear'),
      ('ADMIN', 'personal:editar'),
      ('ADMIN', 'personal:gestionar'),
      ('ADMIN', 'personal:leer'),
      ('ADMIN', 'prevencion:eventos:cerrar'),
      ('ADMIN', 'prevencion:eventos:crear'),
      ('ADMIN', 'prevencion:eventos:leer'),
      ('ADMIN', 'puntos_criticos:crear'),
      ('ADMIN', 'puntos_criticos:editar'),
      ('ADMIN', 'puntos_criticos:eliminar'),
      ('ADMIN', 'puntos_criticos:leer'),
      ('ADMIN', 'recuperacion:cerrar'),
      ('ADMIN', 'recuperacion:crear'),
      ('ADMIN', 'recuperacion:editar'),
      ('ADMIN', 'recuperacion:leer'),
      ('ADMIN', 'recursos:crear'),
      ('ADMIN', 'recursos:editar'),
      ('ADMIN', 'recursos:eliminar'),
      ('ADMIN', 'recursos:leer'),
      ('ADMIN', 'reportes:crear'),
      ('ADMIN', 'reportes:senapred:exportar'),
      ('ADMIN', 'seguridad:roles:crear'),
      ('ADMIN', 'seguridad:roles:eliminar'),
      ('ADMIN', 'seguridad:roles:gestionar'),
      ('ADMIN', 'seguridad:roles:leer'),
      ('ADMIN', 'sistema:auditoria:leer'),
      ('ADMIN', 'sistema:configuracion:editar'),
      ('ADMIN', 'sistema:configuracion:leer'),
      ('ADMIN', 'solicitudes_apoyo:crear'),
      ('ADMIN', 'solicitudes_apoyo:gestionar'),
      ('ADMIN', 'solicitudes_apoyo:leer'),
      ('ADMIN', 'terreno:unidades:supervisar'),
      ('ASISTENTE_SOCIAL', 'asistencia_social:asignable'),
      ('ASISTENTE_SOCIAL', 'asistencia_social:fibe:gestionar'),
      ('ASISTENTE_SOCIAL', 'asistencia_social:leer'),
      ('ASISTENTE_SOCIAL', 'terreno:telemetria:transmitir'),
      ('BRIGADISTA', 'misiones:leer'),
      ('BRIGADISTA', 'terreno:app:acceder'),
      ('BRIGADISTA', 'terreno:cuadrilla:asignable'),
      ('CALL_CENTER', 'crear_incidente_manual'),
      ('CALL_CENTER', 'incidentes:avisos:descartar'),
      ('CALL_CENTER', 'incidentes:avisos:leer'),
      ('CALL_CENTER', 'incidentes:avisos:verificar'),
      ('CAPATAZ_CUADRILLA', 'misiones:leer'),
      ('CAPATAZ_CUADRILLA', 'misiones:terreno:ejecutar'),
      ('CAPATAZ_CUADRILLA', 'recursos:leer'),
      ('CAPATAZ_CUADRILLA', 'reportes:crear'),
      ('CAPATAZ_CUADRILLA', 'terreno:app:acceder'),
      ('CAPATAZ_CUADRILLA', 'terreno:cuadrilla:asignable'),
      ('CAPATAZ_CUADRILLA', 'terreno:cuadrilla:delegable'),
      ('CAPATAZ_CUADRILLA', 'terreno:telemetria:transmitir'),
      ('ENCARGADO', 'asistencia_social:crear'),
      ('ENCARGADO', 'asistencia_social:fibe:gestionar'),
      ('ENCARGADO', 'asistencia_social:leer'),
      ('ENCARGADO', 'eventos_atp:leer'),
      ('ENCARGADO', 'eventos_atp:vincular'),
      ('ENCARGADO', 'geolocalizacion:mapa:leer'),
      ('ENCARGADO', 'incidentes:derivar_cuadrante'),
      ('ENCARGADO', 'incidentes:kanban'),
      ('ENCARGADO', 'misiones:asignar'),
      ('ENCARGADO', 'misiones:leer'),
      ('ENCARGADO', 'personal:leer'),
      ('ENCARGADO', 'prevencion:eventos:cerrar'),
      ('ENCARGADO', 'prevencion:eventos:crear'),
      ('ENCARGADO', 'prevencion:eventos:leer'),
      ('ENCARGADO', 'recuperacion:cerrar'),
      ('ENCARGADO', 'recuperacion:crear'),
      ('ENCARGADO', 'recuperacion:editar'),
      ('ENCARGADO', 'recuperacion:leer'),
      ('ENCARGADO', 'recursos:leer'),
      ('ENCARGADO', 'solicitudes_apoyo:gestionar'),
      ('ENCARGADO', 'solicitudes_apoyo:leer'),
      ('LIDER_CUADRANTE', 'cuadrillas:crear'),
      ('LIDER_CUADRANTE', 'cuadrillas:editar'),
      ('LIDER_CUADRANTE', 'cuadrillas:leer'),
      ('LIDER_CUADRANTE', 'geolocalizacion:mapa:leer'),
      ('LIDER_CUADRANTE', 'incidentes:kanban'),
      ('LIDER_CUADRANTE', 'incidentes:leer'),
      ('LIDER_CUADRANTE', 'misiones:asignar'),
      ('LIDER_CUADRANTE', 'misiones:leer'),
      ('LIDER_CUADRANTE', 'personal:leer'),
      ('LIDER_CUADRANTE', 'recuperacion:leer'),
      ('LIDER_CUADRANTE', 'recursos:leer'),
      ('LIDER_CUADRANTE', 'solicitudes_apoyo:crear'),
      ('LIDER_CUADRANTE', 'solicitudes_apoyo:leer'),
      ('PATRULLA_VERIFICADORA', 'misiones:leer'),
      ('PATRULLA_VERIFICADORA', 'misiones:terreno:verificar'),
      ('PATRULLA_VERIFICADORA', 'reportes:crear'),
      ('PATRULLA_VERIFICADORA', 'terreno:app:acceder'),
      ('PATRULLA_VERIFICADORA', 'terreno:patrulla:asignable'),
      ('PATRULLA_VERIFICADORA', 'terreno:telemetria:transmitir'),
      ('SUPERVISOR', 'asistencia_social:crear'),
      ('SUPERVISOR', 'asistencia_social:leer'),
      ('SUPERVISOR', 'dashboard:estadisticas:leer'),
      ('SUPERVISOR', 'eventos_atp:leer'),
      ('SUPERVISOR', 'geolocalizacion:mapa:leer'),
      ('SUPERVISOR', 'incidentes:leer'),
      ('SUPERVISOR', 'misiones:leer'),
      ('SUPERVISOR', 'prevencion:eventos:leer'),
      ('SUPERVISOR', 'recuperacion:leer'),
      ('SUPERVISOR', 'recursos:leer'),
      ('SUPERVISOR', 'reportes:senapred:exportar'),
      ('SUPERVISOR', 'solicitudes_apoyo:leer')
    ) AS asign(rol_codigo, permiso_codigo)
    INNER JOIN rol r ON r.codigo = asign.rol_codigo
    INNER JOIN permiso p ON p.codigo = asign.permiso_codigo
    ON CONFLICT DO NOTHING;
  `.execute(db);

  // 6. Garantizar clausura transitiva de implicaciones en rol_permiso
  await sql`
    WITH RECURSIVE clausura AS (
      SELECT permiso_padre_id, permiso_hijo_id
      FROM permiso_implicacion
      UNION
      SELECT c.permiso_padre_id, pi.permiso_hijo_id
      FROM clausura c
      INNER JOIN permiso_implicacion pi ON pi.permiso_padre_id = c.permiso_hijo_id
    )
    INSERT INTO rol_permiso (rol_id, permiso_id)
    SELECT DISTINCT rp.rol_id, c.permiso_hijo_id
    FROM rol_permiso rp
    INNER JOIN clausura c ON c.permiso_padre_id = rp.permiso_id
    ON CONFLICT DO NOTHING;
  `.execute(db);

  // 7. Tipos de incidente (11)
  await sql`
    INSERT INTO tipo_incidente (id, nombre, descripcion, activo)
    VALUES
      ('a0000000-0000-4000-8000-000000000001', 'Anegamiento', 'Acumulación de aguas lluvias en vías o propiedades', true),
      ('40000000-0000-4000-8000-000000000004', 'Anegamiento de calzada', 'Saturación de sumideros y acumulación de aguas lluvias en vías públicas', true),
      ('40000000-0000-4000-8000-000000000003', 'Caída de árbol', 'Obstrucción de vías o afectación a viviendas y tendido eléctrico por caída de árboles', true),
      ('a0000000-0000-4000-8000-000000000006', 'Corte de agua potable', 'Corte o rotura matriz en la red de agua potable', true),
      ('a0000000-0000-4000-8000-000000000003', 'Corte de energía', 'Interrupción del suministro eléctrico o peligro por cables caídos', true),
      ('a0000000-0000-4000-8000-000000000005', 'Daño estructural', 'Colapso parcial o daño grave en techumbre, muros o edificaciones', true),
      ('a0000000-0000-4000-8000-000000000004', 'Deslizamiento', 'Movimiento de laderas, socavón o remoción de terreno', true),
      ('40000000-0000-4000-8000-000000000002', 'Deslizamiento de tierra', 'Movimiento de masa de suelo o laderas en zonas de riesgo', true),
      ('40000000-0000-4000-8000-000000000005', 'Incendio estructural / forestal', 'Focos de fuego en estructuras o vegetación urbana/rural', true),
      ('40000000-0000-4000-8000-000000000001', 'Inundación', 'Acumulación desmedida de agua por crecida de ríos o lluvias torrenciales', true),
      ('40000000-0000-4000-8000-000000000006', 'Otro', 'Cualquier otro incidente que requiera atención de emergencia municipal', true)
    ON CONFLICT (nombre) DO UPDATE SET
      descripcion = EXCLUDED.descripcion,
      activo = EXCLUDED.activo;
  `.execute(db);

  // 8. Fuentes de incidente (4)
  await sql`
    INSERT INTO fuente_incidente (id, nombre, descripcion)
    VALUES
      ('50000000-0000-4000-8000-000000000001', 'CHATBOT', 'Reporte automático ingresado por ciudadano vía chatbot institucional'),
      ('50000000-0000-4000-8000-000000000003', 'FUNCIONARIO_TERRENO', 'Aviso registrado directamente por patrulla o funcionario en terreno'),
      ('50000000-0000-4000-8000-000000000002', 'LLAMADA_TELEFONICA', 'Ingreso manual por operador de Call Center telefónico'),
      ('50000000-0000-4000-8000-000000000004', 'SENAPRED', 'Derivación oficial de alerta temprana preventiva desde SENAPRED')
    ON CONFLICT (nombre) DO UPDATE SET
      descripcion = EXCLUDED.descripcion;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DELETE FROM rol_permiso;`.execute(db);
  await sql`DELETE FROM permiso_implicacion;`.execute(db);
  await sql`DELETE FROM permiso;`.execute(db);
  await sql`DELETE FROM rol;`.execute(db);
  await sql`DELETE FROM cuadrante;`.execute(db);
  await sql`DELETE FROM tipo_incidente;`.execute(db);
  await sql`DELETE FROM fuente_incidente;`.execute(db);
}

# Documentación del Modelo de Datos y Base de Datos (SGRAI-API)

Este documento es la **fuente de verdad técnica y arquitectónica** de la base de datos relacional del Sistema de Gestión de Recursos para Atención de Incidentes (**SGRAI**), Dirección de Gestión de Riesgos de Desastres de la Ilustre Municipalidad de Valdivia.

> [!NOTE]
> **Para Asistentes de IA y Desarrolladores:**
> Toda consulta, migración, repositorio o servicio que interactúe con la base de datos debe adherirse estrictamente a las convenciones, nombres de tablas, columnas, tipos de datos, claves foráneas y enumerados documentados aquí.

---

- **Auditoría de Exportaciones SENAPRED (H46 — Migraciones `101_supervisor_permiso_senapred_y_auditoria.ts` y `102_informe_alfa_senapred_oficial.ts`):** Tabla `auditoria_exportacion_reporte` que registra cada generación de Informe Alfa 37G (`tipo_reporte`, `formato` `PDF`/`CSV`, `usuario_id`, `fecha_desde`, `fecha_hasta`, `delegacion_id`, `evento_atp_id`, `filtros_aplicados`, `resumen_metricas`, `nombre_archivo`, `creado_en`), junto con el permiso RBAC `reportes:senapred:exportar` asignado a `SUPERVISOR` y `ADMIN`.

## 1. Arquitectura y Stack de Persistencia

- **Motor de Base de Datos:** PostgreSQL 16 con extensión espacial **PostGIS 3.4** (EPSG:4326 WGS 84).
- **Capa de Acceso a Datos (DAL):** **Kysely** (Query Builder con tipado estricto en TypeScript). **No se utiliza ORM** (evitar Prisma, TypeORM, etc.).
- **Convenciones de Nombres:**
  - **Tablas:** Nombres canónicos en **minúsculas, singular y snake_case** (ej. `incidente`, `aviso_incidente`, `usuario`, `recurso`, `mision`).
  - **Vistas de compatibilidad:** Existen vistas en plural (`usuarios`, `roles`, `permisos`, `incidentes`, etc.) creadas por retrocompatibilidad con queries legadas, pero **el código nuevo debe consultar las tablas canónicas en singular**.
  - **Columnas:** En `snake_case` (ej. `tipo_afectacion`, `direccion_texto`, `creado_en`, `codigo_seguimiento`).
  - **Identificadores (PK):** UUID v4 generados automáticamente mediante `gen_random_uuid()`.
  - **Campos temporales:** `creado_en` y `actualizado_en` de tipo `TIMESTAMPTZ` con valor por defecto `CURRENT_TIMESTAMP`.
  - **Campos geoespaciales:** Columnas escalares `latitud` y `longitud` (tipo `NUMERIC(10, 7)`), acompañadas por la columna espacial `ubicacion` de tipo `GEOMETRY(Point, 4326)` e indexadas mediante índices espaciales **GiST**.

---

## 2. Modelo Entidad-Relación Maestro y Arquitectura Conceptual

### 2.1 Diagrama Entidad-Relación Original (SGRAI)

La fuente de verdad arquitectónica del sistema es el **Diagrama Entidad-Relación Maestro** desarrollado en el diseño fundacional del SGRAI para la Dirección de Gestión de Riesgos de Desastres de la Municipalidad de Valdivia.

- **Diagrama Gráfico Oficial (PNG):** [`Diagrama Entidad-Relación - SGRAI.png`](./Diagrama%20Entidad-Relación%20-%20SGRAI.png)
- **Modelo Fuente Editable (Draw.io):** [`Diagrama Entidad-Relación - SGRAI.drawio.png`](./Diagrama%20Entidad-Relación%20-%20SGRAI.drawio.png)

![Diagrama Entidad-Relación Maestro SGRAI](./Diagrama%20Entidad-Relación%20-%20SGRAI.png)

### 2.2 Entidades Fundacionales del Modelo (Concebidas desde el Inicio)

A diferencia de un sistema administrativo tradicional, el SGRAI fue modelado desde el inicio para dar cobertura al ciclo completo de atención de emergencias comunales conforme al **Sistema de Comando de Incidentes (ICS)**: prevención, recepción y triage, verificación en terreno, intervención pesada, bitácora de misión y recuperación / asistencia social:

1. **Incidentes, Informantes y Factores de Riesgo:**
   - **`Incidente`:** Núcleo operacional formal de la emergencia. Maneja ciclo de vida ICS (`REPORTADO`, `VERIFICANDO`, `EN_ATENCION`, `NO_ABORDABLE`, `RESUELTO`).
   - **`Informante`:** Registro del ciudadano que reporta la emergencia.
   - **`Chatbot`:** Interfaz conversacional directa e interactiva con el informante para la captura de reportes georreferenciados.
   - **`Fuente del incidente` (`fuente_incidente`):** Canal oficial de ingreso (`CHATBOT`, `LLAMADA_TELEFONICA`, `FUNCIONARIO_TERRENO`, `SENAPRED`).
   - **`Tipo Incidente` (`tipo_incidente`):** Catálogo estandarizado de tipologías (Inundación, Caída de árbol, Deslizamiento, Daño estructural, etc.).
   - **`Factores de Riesgo (Niveles)`:** Factores de criticidad y riesgo agravante asociados al incidente o sector (riesgo eléctrico, anegamiento domiciliario, electrodependientes, adultos mayores aislados).
   - **`Aviso Incidente` (`aviso_incidente`):** Bandeja de entrada preliminar para filtrado, deduplicación geoespacial y triage por Call Center antes de promover a incidente formal.
   - **`Adjunto` (`adjunto`):** Evidencia multimedia (fotografías, audios, documentos) vinculada a avisos, incidentes o reportes de terreno.

2. **Eventos Mayores, Prevención y Mitigación:**
   - **`EventoATP`:** Macro-eventos adversos, temporales o climáticos mayores que agrupan o provocan múltiples incidentes y movilizan capacidades comunales a gran escala.
   - **`Prevención` (Puntos Críticos):** Zonas identificadas de alto riesgo recurrente (quebradas, esteros, colectores de aguas lluvia) donde se programan misiones periódicas de mitigación sin requerir un incidente previo.

3. **Operaciones Tácticas y Despliegue en Terreno:**
   - **`Misión`:** Orden táctica de trabajo despachada a unidades de terreno. Conecta prevención, verificación, intervención y recuperación.
   - **`Patrulla Verificadora`:** Unidad ágil de terreno para triage y evaluación preliminar (queda liberada al escalar a cuadrilla).
   - **`Cuadrilla`:** Unidad táctica pesada con brigadistas y operarios municipales para resolver y mitigar la emergencia.
   - **`Recurso`:** Maquinaria pesada, motobombas, herramientas y vehículos inventariados.
   - **`Cuadrilla Recurso` (`cuadrilla_recurso`):** Asignación temporal de equipamiento e insumos a una cuadrilla para una misión.
   - **`Log de Misión` (`log_mision`):** Bitácora cronológica inmutable de avances, estados, tiempos de respuesta e hitos de la misión en terreno.
   - **`Reporte Terreno` (`reporte_terreno`):** Informe técnico consolidado levantado por la patrulla o cuadrilla al término o repliegue de la misión.

4. **Recuperación y Asistencia Social:**
   - **`Recuperación` (ex: Asistencia Social):** Fase posterior al control del evento crítico para tareas de normalización, despeje de escombros y apoyo a damnificados.
   - **`Beneficio`:** Asignación y entrega de subsidios, materiales de construcción, techumbres, canastas o ayudas de emergencia articuladas con la DGRD (Dirección de Gestión del Riesgo de Desastres) mediante la Ficha Básica de Emergencia (FIBE).

5. **Organización, Seguridad y Notificaciones:**
   - **`Delegación`:** Sede territorial operativa (Norte, Sur, Costa, Calle Calle).
   - **`Usuario`:** Cuenta de acceso institucional con credenciales y rol RBAC.
   - **`Personal`:** Ficha técnica y funcional del trabajador municipal (especialidad, estado operativo).
   - **`Rol` / `Permiso` / `RolPermiso`:** Matriz de control de acceso basada en roles.
   - **`Log Cambios Usuarios`:** Registro de auditoría de modificaciones a cuentas de usuario.
   - **`Notificaciones`:** Sistema de alertas push y eventos WebSocket en tiempo real hacia usuarios, encargados y brigadistas.

### 2.3 Matriz de Trazabilidad: Modelo Conceptual Maestro vs. Tablas Físicas Implementadas (Kysely)

| Entidad Original (ERD Maestro) | Tabla Física Kysely | Estado de Implementación | Módulo de Dominio | Descripción / Rol en el Sistema |
|---|---|---|---|---|
| **Usuario** | `usuario` | Migración 001 | Seguridad | Cuenta de acceso, rol y credenciales. |
| **Rol** | `rol` | Migración 001 | Seguridad | Roles RBAC del sistema. |
| **Permisos** | `permiso` | Migración 001 | Seguridad | Facultades y permisos granulares. |
| **RolPermiso** | `rol_permiso` | Migración 001 | Seguridad | Pivote N:M entre roles y permisos. |
| **Delegación** | `delegacion` | Migración 001 | Organización | 4 delegaciones comunales de Valdivia. |
| **Personal** | `personal` | Migración 002 / 025 | Operaciones | Ficha **opcional** de perfil de terreno (1:0..1 con usuario). La disponibilidad vive en `usuario.estado_operativo` (H11). |
| *(Auditoría)* | `log_cambios_usuarios` | Migración 002 | Seguridad | Traza histórica de cambios a usuarios. |
| *(Recuperación Contraseña)* | `token_recuperacion_contrasena` | Migración 023 | Seguridad | Tokens efímeros (SHA-256) de un solo uso para restablecimiento autónomo (HU-65). |
| **Informante** | `informante` | Migración 003 | Incidentes | Ciudadanos que reportan incidentes. |
| **Fuente del incidente** | `fuente_incidente` | Migración 003 | Incidentes | Canales de ingreso estandarizados. |
| **Tipo Incidente** | `tipo_incidente` | Migración 003 | Incidentes | Catálogo de tipos de emergencia. |
| *(Triage Call Center)* | `aviso_incidente` | Migración 003 | Incidentes | Bandeja de avisos preliminares y detección de duplicados. |
| **Incidente** | `incidente` | Migración 004 / 094 | Incidentes | Registro central formal bajo metodología ICS. Índices multicriterio H51 (`idx_incidente_delegacion_estado_creado_en`, `idx_incidente_evento_atp_creado_en`) en Migración `094`. |
| **Adjunto** | `adjunto` | Migración 004 / 011 | Evidencia | Archivos y fotos vinculadas a avisos, incidentes o reportes de terreno. |
| **Recurso** | `recurso` | Migración 005 | Recursos | Maquinaria, motobombas y vehículos. |
| **Patrulla Verificadora** | `patrulla_verificadora`| Migración 006 | Operaciones | Unidades tácticas de evaluación preliminar. |
| **Cuadrilla** | `cuadrilla` | Migración 006 / 027 / 031 / 032 | Operaciones | Unidades tácticas operativas de intervención. |
| *(Asignación Logística)* | `cuadrilla_recurso` | Migración 006 / 032 | Recursos | Asignación N:M de recursos a cuadrillas con trazabilidad de desvinculación. |
| *(Dotación de Integrantes)* | `cuadrilla_personal` (vista `cuadrilla_integrante`) | Migración 031 / 032 / 042 | Operaciones | Asignación N:M de funcionarios a cuadrillas con índice de unicidad activa y auditoría. |
| **Prevención (Puntos Críticos)**| `prevencion` | Migración 006 / 012 / 015 / 016 | Eventos ATP | Puntos críticos, factores de riesgo, edición (HU-55) y borrado lógico (HU-56). |
| **Misión** | `mision` | Migración 006 / 093 / 094 | Operaciones | Despacho y seguimiento táctico en terreno. Permiso `misiones:leer` e índices multicriterio (`idx_mision_estado_creado_en`, Migración `094`). |
| **Reporte Terreno** | `reporte_terreno` | Migración 011 / 053 / 056 / 059 / 074 / 089 / 090 | Evidencia / Misiones | Informe técnico estructurado y evolución tras intervención de patrulla/cuadrilla. |
| **Notificaciones de Misión** | `notificaciones_mision` | Migración 061 / 091 | Misiones / Terreno | Trazabilidad de entrega y lectura en tiempo real para patrullas y cuadrillas. |
| **Recuperación** | `recuperacion` | Migración 017 / 043 / 045 / 082 / 085 / 086 | Eventos ATP / Recuperación | Eventos e intervenciones territoriales de recuperación (HU-29), listado/drawer (HU-73), edición/auditoría (HU-74) y cierre formal con reintegro de remanentes (`cerrado_por_id`, `recuperacion_recurso.cantidad_consumida`, `cantidad_devuelta`, `devuelto_en`, `descontado_de_uso` y permiso `recuperacion:cerrar`) (HU-75). |
| **Asistencia Social** | `evento_asistencia_social` | Migración 022 / 083 / 084 / 087 / 088 / 100 | Eventos ATP / Asistencia Social | Eventos excepcionales de vulnerabilidad social, derivaciones post-incidente resuelto (HU-25), requerimientos FIBE (HU-28), auditoría de asignación y cierre formal con dictamen (HU-72 / DGRD). |
| **Disponibilidad (enum)** | `estado_operativo` | Migración 002 / 025 | Operaciones | Enum de disponibilidad del funcionario (`disponible`, `en_mision`, `en_patrulla`, `descanso`, `licencia`, `inactivo`), normalizado a `usuario.estado_operativo` (H11). |
| **Permisos de Personal** | `permiso` / `rol_permiso` | Migración 030 | Seguridad | `personal:leer`, `personal:crear`, `personal:editar` y `personal:gestionar` (H11). |
| **Notificaciones de Misión** | `notificaciones_mision` | Migración 061 | Misiones / Terreno | Trazabilidad y máquina de estados auditable (`PENDIENTE_ENVIO`, `ENVIADA`, `RECIBIDA`, `LEIDA`) para órdenes de terreno (HU-35). |
| **EventoATP** | *`evento_atp`* | Hoja de Ruta (Roadmap) | Eventos ATP | Agrupación macro de incidentes / eventos climáticos mayores. |
| **Log de Misión** | *`log_mision`* | Hoja de Ruta (Roadmap) | Misiones | Bitácora cronológica detallada de hitos de misión. |
| **Beneficio** | *`beneficio`* | Hoja de Ruta (Roadmap) | Asistencia Social | Ayudas sociales entregadas a damnificados (FIBE / DGRD). |
| **Factores de Riesgo (Niveles)**| *`factor_riesgo`* | Hoja de Ruta (Roadmap) | Incidentes | Parámetros de evaluación de riesgo y severidad. |
| **Notificaciones** | *`notificacion`* | Hoja de Ruta (Roadmap) | Notificaciones | Registro de notificaciones push / WebSocket generadas. |

### 2.4 Diagrama Entidad-Relación Integral (Mermaid)

El siguiente diagrama refleja la arquitectura relacional activa y su articulación con los módulos en desarrollo:

```mermaid
erDiagram
    DELEGACION ||--o{ USUARIO : "pertenece_a"
    DELEGACION ||--o{ PERSONAL : "asignado_a"
    DELEGACION ||--o{ PATRULLA_VERIFICADORA : "opera_en"
    DELEGACION ||--o{ CUADRILLA : "opera_en"
    DELEGACION ||--o{ RECURSO : "almacenado_en"
    DELEGACION ||--o{ INCIDENTE : "ocurre_en"
    DELEGACION ||--o{ PREVENCION : "situa_en"

    ROL ||--o{ USUARIO : "asigna_rol"
    ROL ||--o{ ROL_PERMISO : "contiene"
    PERMISO ||--o{ ROL_PERMISO : "es_otorgado"
    USUARIO ||--o{ ROL_PERMISO : "asignado_por"

    USUARIO ||--o| PERSONAL : "perfil_terreno_opcional"
    USUARIO ||--o{ LOG_CAMBIOS_USUARIOS : "usuario_modificado"
    USUARIO ||--o{ LOG_CAMBIOS_USUARIOS : "modificado_por"
    USUARIO ||--o{ CUADRILLA : "usuario_delegado"
    USUARIO ||--o{ PATRULLA_VERIFICADORA : "usuario_lider"
    USUARIO ||--o{ MISION : "despachador_o_encargado"
    USUARIO ||--o{ RECURSO : "creado_por"
    USUARIO ||--o{ INCIDENTE : "operador_o_encargado"
    USUARIO ||--o{ AVISO_INCIDENTE : "operador_atencion"
    USUARIO ||--o{ NOTIFICACIONES : "recibe_alertas"

    INFORMANTE ||--o{ INCIDENTE : "declara"
    CHATBOT ||--o{ INFORMANTE : "interactua"
    TIPO_INCIDENTE ||--o{ INCIDENTE : "clasifica"
    FUENTE_INCIDENTE ||--o{ INCIDENTE : "canal_origen"
    INCIDENTE ||--o{ FACTORES_RIESGO : "posee_riesgos"

    AVISO_INCIDENTE ||--o| INCIDENTE : "promovido_a"
    AVISO_INCIDENTE ||--o{ AVISO_INCIDENTE : "duplicado_de"
    AVISO_INCIDENTE ||--o{ ADJUNTO : "contiene_adjuntos"
    INCIDENTE ||--o{ ADJUNTO : "evidencia_adjunta"

    INCIDENTE ||--o{ EVENTO_ATP : "provoca_o_deriva_en"
    INCIDENTE ||--o{ MISION : "origina_mision"
    PREVENCION ||--o{ MISION : "origina_mision_preventiva"

    PATRULLA_VERIFICADORA ||--o{ MISION : "ejecuta_verificacion"
    CUADRILLA ||--o{ MISION : "ejecuta_intervencion"
    CUADRILLA ||--o{ CUADRILLA_RECURSO : "utiliza"
    RECURSO ||--o{ CUADRILLA_RECURSO : "asignado_en"

    MISION ||--o{ LOG_MISION : "registra_bitacora"
    MISION ||--o{ REPORTE_TERRENO : "emite_informe"
    REPORTE_TERRENO ||--o{ ADJUNTO : "incluye_evidencia"
    MISION ||--o{ RECUPERACION : "deriva_recuperacion"
    RECUPERACION ||--o{ BENEFICIO : "asigna_ayuda_fibe"
    MISION ||--o{ NOTIFICACIONES : "despacha_notificacion"
```

---

## 3. Módulos de Dominio y Diccionario de Datos

### 3.1 Módulo: Seguridad y Organización

#### Tabla: `rol`
Almacena los roles del sistema de control de acceso basado en roles (RBAC).

| Columna | Tipo | Nulo | Por Defecto | Descripción |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador único del rol. |
| `codigo` | `VARCHAR(50)` | NO | — | Clave única del rol (ej. `ADMIN`, `CALL_CENTER`, `ENCARGADO`). Unique. |
| `nombre` | `VARCHAR(100)` | NO | — | Nombre legible (ej. `Administrador`, `Call Center`). Unique. |
| `descripcion` | `TEXT` | SÍ | `NULL` | Detalle de responsabilidades del rol. |
| `activo` | `BOOLEAN` | NO | `true` | Estado activo/inactivo. |
| `es_sistema` | `BOOLEAN` | NO | `false` | Indica si es un rol inmutable de fábrica del sistema. |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de creación. |
| `actualizado_en`| `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de última modificación. |

#### Tabla: `permiso`
Define las facultades granulares asignables a roles.

| Columna | Tipo | Nulo | Por Defecto | Descripción |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador único del permiso. |
| `codigo` | `VARCHAR(50)` | NO | — | Código canónico del permiso (ej. `incidentes:kanban`, `recursos:leer`). Unique. |
| `nombre` | `VARCHAR(100)` | NO | — | Nombre descriptivo del permiso. |
| `descripcion` | `TEXT` | SÍ | `NULL` | Explicación de la acción permitida. |
| `modulo` | `VARCHAR(50)` | NO | — | Módulo al que pertenece (`Seguridad`, `Incidentes`, `Misiones`, `Recursos y Personal`). |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de registro. |

#### Tabla: `rol_permiso`
Pivote N:M entre roles y permisos.

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `rol_id` | `UUID` | NO | — | FK a `rol.id` (ON DELETE CASCADE). |
| `permiso_id` | `UUID` | NO | — | FK a `permiso.id` (ON DELETE CASCADE). |
| `asignado_por_id`| `UUID` | SÍ | `NULL` | FK a `usuario.id` que otorgó el permiso. |
| `asignado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Momento de asignación. |
| **PK** | `(rol_id, permiso_id)` | | | Llave primaria compuesta. |

#### Tabla: `delegacion`
Representa las cuatro delegaciones territoriales de la Municipalidad de Valdivia.

| Columna | Tipo | Nulo | Por Defecto | Descripción |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador único de la delegación. |
| `codigo` | `VARCHAR(50)` | NO | — | Código canónico (`DEL_NORTE`, `DEL_SUR`, `DEL_COSTA`, `DEL_CALLE_CALLE`). Unique. |
| `nombre` | `VARCHAR(100)` | NO | — | Nombre institucional oficial. Unique. |
| `direccion` | `TEXT` | SÍ | `NULL` | Dirección física de la sede. |
| `descripcion` | `TEXT` | SÍ | `NULL` | Sectores o cuadrantes que abarca. |
| `limite` | `GEOMETRY(MultiPolygon, 4326)` | SÍ | `NULL` | Polígono límite territorial de la delegación con índice GIST `idx_delegacion_limite` y `CHECK (limite IS NULL OR ST_IsValid(limite))` (Migración 098 / HU-49). |
| `activo` | `BOOLEAN` | NO | `true` | Estado operativo de la delegación. |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de creación. |
| `actualizado_en`| `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de última modificación. |

#### Tabla: `usuario`
Cuentas de usuario de funcionarios y operadores municipales.

> **H11 — Disponibilidad operacional:** `usuario.estado_operativo` es la **fuente única de verdad**
> de la disponibilidad actual del funcionario y aplica a **todas** las cuentas del sistema
> (administrativos, call center, encargados y personal de terreno). `usuario.activo` modela la
> pertenencia y el acceso (baja lógica), y es un concepto distinto del estado operativo.

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador único del usuario. |
| `rut` | `VARCHAR(20)` | NO | — | Identificador fiscal chileno (RUT con guion y DV). Unique. |
| `nombres` | `VARCHAR(100)` | NO | — | Nombres de pila. |
| `apellidos` | `VARCHAR(100)` | NO | — | Apellidos paterno y materno. |
| `nombre` | `VARCHAR(255)` | SÍ | `NULL` | Nombre completo consolidado. |
| `email` | `VARCHAR(150)` | NO | — | Correo electrónico corporativo. Unique. |
| `telefono` | `VARCHAR(50)` | SÍ | `NULL` | Teléfono de contacto institucional o móvil. |
| `password_hash`| `VARCHAR(255)` | NO | `$2b$10$...` | Hash bcrypt de la contraseña (contraseña unificada para pruebas locales: `Valdivia2026!`). |
| `intentos_fallidos` | `INTEGER` | NO | `0` | Contador acumulativo de contraseñas erróneas consecutivas (protección contra ataques de fuerza bruta). |
| `bloqueado_hasta`| `TIMESTAMPTZ` | SÍ | `NULL` | Marca temporal de inhabilitación temporal tras 5 intentos fallidos (bloqueo por 15 minutos). |
| `rol_id` | `UUID` | NO | — | FK a `rol.id` (ON DELETE RESTRICT). |
| `delegacion_id`| `UUID` | SÍ | `NULL` | FK a `delegacion.id` (ON DELETE SET NULL). |
| `activo` | `BOOLEAN` | NO | `true` | Habilitación de acceso al sistema (baja lógica). **No es un estado operativo.** |
| `estado_operativo`| `estado_operativo` (ENUM) | NO | `'disponible'` | **Disponibilidad actual** (`disponible`, `en_mision`, `en_patrulla`, `descanso`, `licencia`, `inactivo`). Índice `idx_usuario_estado_operativo`. |
| `ultimo_acceso`| `TIMESTAMPTZ` | SÍ | `NULL` | Fecha y hora del último login exitoso. |
| `fecha_ingreso`| `DATE` | SÍ | `NULL` | Fecha de inicio de funciones. |
| `fecha_salida` | `DATE` | SÍ | `NULL` | Fecha de desvinculación o cese de funciones. |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de registro. |
| `actualizado_en`| `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de última actualización. |

#### Tabla: `personal`
Ficha técnica **opcional** del perfil de terreno (1:0..1 con `usuario`). Un funcionario
administrativo **no** posee ficha de terreno.

> **H11 — Separación de conceptos:** el estado operativo **no** reside en `personal`.
> `personal.disponible_terreno` es la **capacidad/aptitud** para salir a terreno, no un estado.

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador de la ficha de personal. |
| `usuario_id` | `UUID` | NO | — | FK a `usuario.id` (ON DELETE CASCADE). Unique 1:0..1. |
| `delegacion_id`| `UUID` | NO | — | FK a `delegacion.id` (ON DELETE RESTRICT). |
| `especialidad` | `VARCHAR(100)`| SÍ | `NULL` | Oficio/especialidad (motosierrista, electricista, etc.). |
| `cargo` | `VARCHAR(100)`| SÍ | `NULL` | Cargo funcional en la cuadrilla o delegación. |
| `disponible_terreno`| `BOOLEAN`| NO | `true` | **Capacidad/aptitud** para salir a emergencias. `NULL` en la API cuando el usuario no posee ficha de terreno. |
| `ultima_ubicacion` | `TEXT` | SÍ | `NULL` | Última referencia geográfica reportada. |
| `ultima_actualizacion_ubicacion`| `TIMESTAMPTZ` | SÍ | `NULL` | Timestamp del último reporte GPS. |
| `observaciones`| `TEXT` | SÍ | `NULL` | Notas operativas o de salud ocupacional. |
| `created_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de modificación. |

#### Tabla: `log_cambios_usuarios`
Auditoría estricta de cambios sobre las cuentas de usuario.

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador de la traza de auditoría. |
| `usuario_modificado_id` | `UUID` | NO | — | FK a `usuario.id` modificado (ON DELETE CASCADE). |
| `modificado_por_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` que ejecutó la modificación. |
| `campos_modificados` | `TEXT` | NO | — | Resumen o payload serializado de las diferencias. |
| `created_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Momento exacto del cambio. |

#### Tabla: `token_recuperacion_contrasena`
Tokens criptográficos efímeros de un solo uso para la recuperación autónoma de contraseñas de funcionarios (HU-65 / Migración 023).

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador único del token. |
| `usuario_id` | `UUID` | NO | — | FK a `usuario.id` (ON DELETE CASCADE). |
| `token_hash` | `VARCHAR(64)` | NO | — | Hash SHA-256 en formato hexadecimal del token efímero (Unique). Nunca se almacena el token en claro. |
| `expira_en` | `TIMESTAMPTZ` | NO | — | Momento límite de vigencia del token (máximo 30 minutos desde la emisión). Restricción `CHECK (expira_en > creado_en)`. |
| `usado_en` | `TIMESTAMPTZ` | SÍ | `NULL` | Momento en que el token fue consumido exitosamente o invalidado por una nueva solicitud. |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha y hora de generación de la solicitud de recuperación. |

*Índices:*
- `idx_token_rec_usuario_creado`: `(usuario_id, creado_en DESC)` para control de tasa (rate limiting) e invalidación atómica.
- `idx_token_rec_expira_en`: `(expira_en)` para optimización de depuración temporal y chequeos de vigencia.

---

### 3.2 Módulo: Incidentes, Avisos y Evidencia

#### Tabla: `informante`
Registro de ciudadanos que notifican situaciones de emergencia.

| Columna | Tipo | Nulo | Por Defecto | Descripción |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador único del informante. |
| `rut` | `VARCHAR(20)` | SÍ | `NULL` | RUT del informante si fue proporcionado. |
| `nombre` | `VARCHAR(150)`| SÍ | `NULL` | Nombre de pila o contacto. |
| `telefono` | `VARCHAR(50)` | SÍ | `NULL` | Teléfono para retorno de llamadas o WhatsApp. |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de primer registro. |

#### Tabla: `tipo_incidente`
Catálogo estandarizado de tipologías de emergencia municipal.

| Columna | Tipo | Nulo | Por Defecto | Descripción |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador único del tipo de incidente. |
| `nombre` | `VARCHAR(100)`| NO | — | Nombre oficial (ej. `Anegamiento`, `Caída de árbol`, `Inundación`, `Deslizamiento`). Unique. |
| `descripcion` | `TEXT` | SÍ | `NULL` | Protocolo breve de atención o alcance. |
| `activo` | `BOOLEAN` | NO | `true` | Habilitación en listas desplegables. |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de registro. |

#### Tabla: `fuente_incidente`
Canal de ingreso del reporte.

| Columna | Tipo | Nulo | Por Defecto | Descripción |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador del canal. |
| `nombre` | `VARCHAR(50)` | NO | — | Canal canónico (`CHATBOT`, `LLAMADA_TELEFONICA`, `FUNCIONARIO_TERRENO`, `SENAPRED`). Unique. |
| `descripcion` | `TEXT` | SÍ | `NULL` | Notas de integración del canal. |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de creación. |

#### Tabla: `aviso_incidente`
Bandeja de entrada de reportes ciudadanos antes de ser clasificados formalmente por el Call Center.

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador único del aviso. |
| `codigo_seguimiento` | `VARCHAR(50)` | NO | — | Código numérico de 8 dígitos entregado al informante. |
| `tipo_afectacion` | `VARCHAR(100)`| NO | — | Tipología descrita en el reporte inicial. |
| `descripcion` | `TEXT` | SÍ | `NULL` | Relato ciudadano de la situación. |
| `direccion_texto` | `TEXT` | NO | — | Dirección o punto de referencia en Valdivia. |
| `latitud` | `NUMERIC(10, 7)`| NO | — | Coordenada Y (WGS 84). |
| `longitud` | `NUMERIC(10, 7)`| NO | — | Coordenada X (WGS 84). |
| `ubicacion` | `GEOMETRY` | SÍ | — | Geometría PostGIS `Point(lng, lat)`. |
| `informante_nombre`| `VARCHAR(150)`| NO | — | Nombre del informante. |
| `informante_rut` | `VARCHAR(20)` | NO | — | RUT del informante. |
| `informante_telefono`| `VARCHAR(50)`| SÍ | `NULL` | Teléfono de contacto. |
| `origen_reporte` | `VARCHAR(50)` | NO | `'CHATBOT'` | Canal de origen (`WEB`, `CHATBOT`, `TELEFONO`). |
| `estado` | `VARCHAR(50)` | NO | `'PENDIENTE_VERIFICACION'` | Estado del aviso (`PENDIENTE_VERIFICACION`, `NO_VERIFICADO`, `VERIFICADO`, `DESCARTADO`). |
| `es_duplicado` | `BOOLEAN` | NO | `false` | Indica si coincide espacial/temporalmente con otro reporte. |
| `aviso_original_id`| `UUID` | SÍ | `NULL` | FK autorreferencial a `aviso_incidente.id` en caso de duplicidad. |
| `motivo_descarte` | `TEXT` | SÍ | `NULL` | Justificación obligatoria si el operador descarta el aviso. |
| `operador_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` (Operador que verificó o descartó). |
| `incidente_id` | `UUID` | SÍ | `NULL` | FK a `incidente.id` formal generado tras verificación. |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Momento de ingreso del reporte. |
| `actualizado_en`| `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Momento de última gestión. |

#### Tabla: `incidente`
Registro formal de incidente de emergencia gestionado bajo la metodología del Sistema de Comando de Incidentes (**ICS**).

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador único del incidente formal. |
| `codigo` | `VARCHAR(50)` | SÍ | — | Código oficial de incidente (ej. `INC-2026-8869`). Unique. |
| `folio` | `VARCHAR(50)` | SÍ | — | Folio único institucional correlativo. Unique. |
| `codigo_seguimiento` | `VARCHAR(50)` | SÍ | — | Código de 8 dígitos para seguimiento público ciudadano. |
| `informante_id` | `UUID` | SÍ | `NULL` | FK a `informante.id` (ON DELETE SET NULL). |
| `tipo_incidente_id` | `UUID` | SÍ | `NULL` | FK a `tipo_incidente.id` (ON DELETE SET NULL). |
| `aviso_id` | `UUID` | SÍ | `NULL` | FK a `aviso_incidente.id` de origen (ON DELETE SET NULL). |
| `delegacion_id` | `UUID` | SÍ | `NULL` | FK a `delegacion.id` territorial (ON DELETE SET NULL). |
| `fuente_incidente_id`| `UUID` | SÍ | `NULL` | FK a `fuente_incidente.id` (ON DELETE SET NULL). |
| `tipo_afectacion` | `VARCHAR(100)`| SÍ | — | Categoría textual de la afectación principal. |
| `descripcion` | `TEXT` | SÍ | `NULL` | Descripción operativa y técnica del incidente. |
| `direccion_texto` | `TEXT` | SÍ | — | Dirección estandarizada en la comuna. |
| `latitud` | `NUMERIC(10, 7)`| NO | — | Coordenada Y (latitud). |
| `longitud` | `NUMERIC(10, 7)`| NO | — | Coordenada X (longitud). |
| `ubicacion` | `GEOMETRY` | NO | — | Geometría PostGIS `Point(lng, lat)`, SRID 4326. Indexada con GiST. |
| `estado` | `VARCHAR(50)` | NO | `'REPORTADO'` | Estado canónico ICS (`REPORTADO`, `VERIFICANDO`, `EN_ATENCION`, `NO_ABORDABLE`, `RESUELTO`). |
| `prioridad` | `VARCHAR(20)` | NO | `'MEDIA'` | Severidad ICS (`BAJA`, `MEDIA`, `ALTA`, `CRITICA`). |
| `prioridad_sugerida` | `VARCHAR(20)` | SÍ | `NULL` | Prioridad sugerida preliminarmente por el sistema según evaluación de terreno (`BAJA`, `MEDIA`, `ALTA`, `CRITICA` - HU-38 / Migración 053). |
| `justificacion_prioridad` | `TEXT` | SÍ | `NULL` | Justificación técnica obligatoria cuando la patrulla modifica la prioridad sugerida en terreno (HU-38 / Migración 053). |
| `requiere_asistencia_social`| `BOOLEAN` | NO | `false` | Indica si requiere derivación a Asistente Social DGRD para Ficha FIBE. |
| `fecha_cierre` | `TIMESTAMPTZ` | SÍ | `NULL` | Marca temporal de cierre del incidente (ej. al declararse `NO_ABORDABLE` en HU-39 / Migración 056). |
| `motivo_no_abordable` | `TEXT` | SÍ | `NULL` | Justificación fundada (mín. 15 caracteres) cuando el incidente es declarado `NO_ABORDABLE` desde terreno (HU-39 / HU-86 / Migración 056). |
| `fuente_origen` | `VARCHAR(50)` | NO | `'CHATBOT'` | Canal original (`CHATBOT`, `LLAMADA_TELEFONICA`, `FUNCIONARIO_TERRENO`, `SENAPRED`). |
| `asterisk_call_id`| `VARCHAR(100)`| SÍ | `NULL` | Identificador de llamada telefónica IVR si aplica. |
| `asterisk_caller_phone`| `VARCHAR(30)`| SÍ | `NULL` | Número de teléfono entrante de la llamada IVR. |
| `creado_por_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` que creó o registró el caso. |
| `operador_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` operador responsable. |
| `encargado_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` encargado de operaciones asignado. |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de creación. |
| `actualizado_en`| `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de última actualización. |

#### Tabla: `adjunto`
Evidencia digital (fotos, audios, documentos) vinculada a avisos o incidentes.

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador del archivo adjunto. |
| `nombre_archivo`| `VARCHAR(255)`| NO | — | Nombre original del archivo en el cliente. |
| `url` | `TEXT` | NO | — | URL o ruta de almacenamiento del objeto/archivo. |
| `tipo_mime` | `VARCHAR(100)`| NO | — | Formato MIME (ej. `image/jpeg`, `audio/ogg`, `application/pdf`). |
| `tamano_bytes` | `BIGINT` | NO | — | Peso del archivo en bytes. |
| `aviso_id` | `UUID` | SÍ | `NULL` | FK a `aviso_incidente.id` (ON DELETE CASCADE). |
| `incidente_id` | `UUID` | SÍ | `NULL` | FK a `incidente.id` (ON DELETE SET NULL). |
| `reporte_terreno_id` | `UUID` | SÍ | `NULL` | FK a `reporte_terreno.id` (ON DELETE SET NULL). Vincula fotografías, videos o documentos al informe técnico de terreno (H24 / HU-43). |
| `sha256_hash` | `VARCHAR(64)` | SÍ | `NULL` | Huella SHA-256 del archivo para verificación de integridad (HU-43). |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de subida. |

*Relación H24:* un `reporte_terreno` puede tener múltiples `adjunto` (`1:N`). El Centro de Mando los consume desde `reportesTerreno[].adjuntos[]` y los muestra en la galería con visor previo.

---

### 3.3 Módulo: Operaciones, Logística y Terreno

#### Tabla: `recurso`
Inventario de equipamiento, vehículos y maquinaria disponible para emergencias.

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador del recurso logístico. |
| `nombre` | `VARCHAR(255)`| NO | — | Nombre del recurso (ej. `Motobomba 4 pulgadas`, `Camioneta 4x4`). |
| `es_individual` | `BOOLEAN` | NO | `false` | `true` si es maquinaria con patente/número de serie; `false` si es a granel. |
| `estado` | `VARCHAR(50)` | NO | `'DISPONIBLE'` | Estado (`DISPONIBLE`, `ASIGNADO`, `EN_MANTENCION`, `BAJO_STOCK`, `NO_DISPONIBLE`). |
| `cantidad_inventario`| `INTEGER` | NO | — | Stock total inventariado. |
| `cantidad_en_uso`| `INTEGER` | NO | `0` | Cantidad actualmente despachada en misiones. |
| `cantidad_minima`| `INTEGER` | NO | `0` | Umbral para alerta de bajo stock. |
| `latitud` | `NUMERIC(10, 7)`| NO | — | Coordenada Y de su base/almacén. |
| `longitud` | `NUMERIC(10, 7)`| NO | — | Coordenada X de su base/almacén. |
| `ubicacion` | `GEOMETRY` | SÍ | — | Geometría PostGIS del almacén o base. |
| `descripcion` | `TEXT` | SÍ | `NULL` | Especificaciones técnicas o marca/modelo. |
| `detalles` | `JSONB` | NO | `'{}'` | Metadatos adicionales (número de serie, ficha de mantención). |
| `delegacion_id` | `UUID` | SÍ | `NULL` | FK a `delegacion.id` donde se almacena el recurso. |
| `creado_por_id` | `UUID` | NO | — | FK a `usuario.id` responsable del inventario. |
| `actualizado_por_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` que modificó el recurso. |
| `eliminado_por_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` que ejecutó la baja lógica (HU-9). |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de alta en inventario. |
| `actualizado_en`| `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de actualización. |
| `eliminado_en` | `TIMESTAMPTZ` | SÍ | `NULL` | Fecha y hora de baja lógica / soft delete (HU-9). |

#### Tabla: `patrulla_verificadora`
Unidades tácticas ligeras de terreno destinadas a la verificación primaria del incidente.

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador de la patrulla verificadora. |
| `nombre` | `VARCHAR(100)`| NO | — | Nombre identificador (ej. `Patrulla Alfa 1`). |
| `estado` | `VARCHAR(50)` | NO | `'DISPONIBLE'` | Estado operativo (`DISPONIBLE`, `EN_VERIFICACION`, `NO_DISPONIBLE`). |
| `delegacion_id` | `UUID` | SÍ | `NULL` | FK a `delegacion.id` base. |
| `usuario_lider_id`| `UUID` | SÍ | `NULL` | FK a `usuario.id` líder de patrulla. |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de conformación. |

#### Tabla: `cuadrilla`
Cuadrillas operativas municipales pesadas de intervención en terreno.

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador de la cuadrilla. |
| `nombre` | `VARCHAR(100)`| NO | — | Nombre de la cuadrilla (ej. `Cuadrilla Vías y Calles`). |
| `estado` | `VARCHAR(50)` | NO | `'DISPONIBLE'` | Estado operativo (`DISPONIBLE`, `EN_MISION`, `NO_DISPONIBLE`). |
| `delegacion_id` | `UUID` | SÍ | `NULL` | FK a `delegacion.id` de adscripción. |
| `usuario_delegado_id`| `UUID` | SÍ | `NULL` | FK a `usuario.id` Delegado de Cuadrilla. |
| `latitud` | `DECIMAL(10, 7)` | SÍ | `NULL` | Última latitud persistida de la cuadrilla en terreno (Migración 099 / HU-49). |
| `longitud` | `DECIMAL(10, 7)` | SÍ | `NULL` | Última longitud persistida de la cuadrilla en terreno (Migración 099 / HU-49). |
| `ubicacion` | `GEOMETRY(Point, 4326)` | SÍ | `NULL` | Punto PostGIS de última posición con índice GIST `idx_cuadrilla_ubicacion` (Migración 099). |
| `ultima_actualizacion_ubicacion`| `TIMESTAMPTZ` | SÍ | `NULL` | Marca temporal de la última trama GPS persistida (throttle 60s). |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de registro. |

#### Tabla: `cuadrilla_recurso`
Asignación temporal de recursos a cuadrillas para ejecución de tareas (Migración 006 y 032).

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador de la asignación. |
| `cuadrilla_id` | `UUID` | NO | — | FK a `cuadrilla.id` (ON DELETE CASCADE). |
| `recurso_id` | `UUID` | NO | — | FK a `recurso.id` (ON DELETE RESTRICT). |
| `cantidad_asignada`| `INTEGER` | NO | `1` | Cantidad entregada a la cuadrilla. |
| `asignado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha y hora de despacho del recurso. |
| `activo` | `BOOLEAN` | NO | `true` | Indicador de asignación vigente. |
| `desvinculado_en` | `TIMESTAMPTZ` | SÍ | `NULL` | Fecha de devolución al inventario central. |

#### Tabla: `cuadrilla_personal` (y Vista `cuadrilla_integrante`)
Dotación humana operativa y asignación de funcionarios de terreno a cuadrillas (Migraciones 031, 032 y 042).

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador de la asignación de integrante. |
| `cuadrilla_id` | `UUID` | NO | — | FK a `cuadrilla.id` (ON DELETE CASCADE). |
| `personal_id` | `UUID` | NO | — | FK a `personal.id` (ON DELETE RESTRICT). |
| `asignado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de incorporación a la cuadrilla. |
| `activo` | `BOOLEAN` | NO | `true` | Estado activo de la asignación. |
| `desvinculado_en` | `TIMESTAMPTZ` | SÍ | `NULL` | Fecha de desvinculación o baja de la brigada. |

> **Nota:** La restricción de unicidad para asignaciones activas se asegura mediante el índice parcial `idx_cuadrilla_personal_activa (cuadrilla_id, personal_id) WHERE desvinculado_en IS NULL`. La vista `cuadrilla_integrante` provee compatibilidad directa sobre esta tabla.

#### Tabla: `prevencion`
Puntos críticos de mitigación y prevención geográfica comunal (Migraciones 006, 011 y 013).

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador del punto crítico preventivo. |
| `codigo` | `VARCHAR(20)` | NO | — | Código del punto crítico (ej. `PC-ANG-01`). Unique. |
| `nombre` | `VARCHAR(150)`| NO | — | Nombre descriptivo del punto de prevención o sector vulnerable. |
| `descripcion` | `TEXT` | SÍ | `NULL` | Detalle situacional y medidas mitigadoras a realizar. |
| `tipo_riesgo` | `VARCHAR(100)`| SÍ | `NULL` | Clasificación de la amenaza recurrente (Migración 011 / HU-57). |
| `prioridad` | `VARCHAR(20)` | NO | `'MEDIA'` | Gravedad/prioridad operativa (`BAJA`, `MEDIA`, `ALTA`, `CRITICA`) (Migración 011 / HU-57). |
| `latitud` | `NUMERIC(10, 7)`| NO | — | Coordenada Y (latitud EPSG:4326) del punto crítico. |
| `longitud` | `NUMERIC(10, 7)`| NO | — | Coordenada X (longitud EPSG:4326) del punto crítico. |
| `ubicacion` | `GEOMETRY` | SÍ | — | Geometría PostGIS Point. |
| `delegacion_id` | `UUID` | SÍ | `NULL` | FK a `delegacion.id` correspondiente. |
| `activo` | `BOOLEAN` | NO | `true` | Estado operativo de vigencia. Se actualiza a `false` en baja lógica (HU-56). |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de alta en el sistema. |
| `eliminado_en` | `TIMESTAMPTZ` | SÍ | `NULL` | Fecha y hora de baja lógica / soft delete (Migración 013 / HU-56). |
| `eliminado_por_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` que ejecutó la desactivación (Migración 013 / HU-56). |

#### Tabla: `mision`
Misiones tácticas despachadas a patrullas verificadoras o cuadrillas operativas.

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador único de la misión. |
| `codigo` | `VARCHAR(50)` | NO | — | Código oficial (ej. `MIS-2026-0001`). Unique. |
| `titulo` | `VARCHAR(150)`| NO | — | Título descriptivo de la orden operativa. |
| `descripcion` | `TEXT` | SÍ | `NULL` | Instrucciones detalladas de trabajo en terreno. |
| `tipo_mision` | `VARCHAR(50)` | NO | — | Tipo (`VERIFICACION`, `ATENCION_CUADRILLA`, `PREVENCION`, `RECUPERACION`, `ASISTENCIA_SOCIAL`). |
| `estado` | `VARCHAR(50)` | NO | `'PLANIFICADA'` | Estado (`PLANIFICADA`, `DESPACHADA`, `EN_CURSO`, `COMPLETADA`, `CANCELADA`, `RECHAZADA`). |
| `prioridad` | `VARCHAR(20)` | NO | `'MEDIA'` | Prioridad (`BAJA`, `MEDIA`, `ALTA`, `CRITICA`). |
| `justificacion_rechazo`| `TEXT`| SÍ | `NULL` | Justificación obligatoria si la cuadrilla rechaza la misión. |
| `incidente_id` | `UUID` | SÍ | `NULL` | FK a `incidente.id` (ON DELETE SET NULL). Nullable si es preventiva. |
| `prevencion_id` | `UUID` | SÍ | `NULL` | FK a `prevencion.id` (ON DELETE SET NULL). Nullable si responde a incidente. |
| `evento_prevencion_id` | `UUID` | SÍ | `NULL` | FK a `evento_prevencion.id` (ON DELETE SET NULL). Misión asociada a un evento preventivo programado (HU-30/HU-76). |
| `recuperacion_id` | `UUID` | SÍ | `NULL` | FK a `recuperacion.id` (ON DELETE SET NULL). Misión asociada a un operativo de recuperación (HU-29/HU-73). |
| `cuadrilla_id` | `UUID` | SÍ | `NULL` | FK a `cuadrilla.id` (ON DELETE SET NULL). |
| `patrulla_id` | `UUID` | SÍ | `NULL` | FK a `patrulla_verificadora.id` (ON DELETE SET NULL). |
| `encargado_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` Encargado supervisor. |
| `creado_por_id` | `UUID` | NO | — | FK a `usuario.id` que despachó la orden. |
| `fecha_inicio` | `TIMESTAMPTZ` | SÍ | `NULL` | Inicio de labores en terreno. |
| `fecha_cierre` | `TIMESTAMPTZ` | SÍ | `NULL` | Término o finalización de trabajos. |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de creación. |
| `actualizado_en`| `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de última actualización. |

#### Tabla: `mision_hito` (Bitácora de Hitos de Misión - HU-20 / HU-36 / HU-40 / HU-23 / Migraciones 028, 055 y 062)
Registro cronológico de hitos tácticos de la misión (planificación, despacho, aceptación por patrulla en terreno con `hito = 'MISION_ACEPTADA'` y `descripcion = 'Misión Aceptada por Patrulla'`, aceptación por delegado de cuadrilla con `hito = 'MISION_ACEPTADA'` y `descripcion = 'Asignación Aceptada por Cuadrilla'` en HU-40, llegada a terreno, reclasificación/prioridad, reportes parciales, apoyo adicional, rechazo y cierre).

| Columna | Tipo | Nullable | Default | Descripción / Restricciones |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Clave primaria única. |
| `mision_id` | `UUID` | NO | — | FK a `mision.id` (ON DELETE CASCADE). |
| `hito` | `VARCHAR(50)` | NO | — | Código canónico en `UPPER_SNAKE_CASE` (`PLANIFICACION`, `MISION_PLANIFICADA`, `DESPACHADA`, `PATRULLA_EN_TRANSITO`, `CUADRILLA_DESPACHADA`, `MISION_ACEPTADA`, `LLEGADA_TERRENO`, `REPORTE_PARCIAL`, `REPORTE_EMITIDO`, `REPORTE_TERRENO_REGISTRADO`, `TIPOLOGIA_RECLASIFICADA`, `TIPOLOGIA_CONFIRMADA`, `PRIORIDAD_ASIGNADA`, `PRIORIDAD_RECTIFICADA`, `EVALUACION_COMPLETADA`, `EVALUACION_FINALIZADA`, `VERIFICACION_COMPLETADA`, `VERIFICACION_FINALIZADA`, `RECHAZADA`, `REASIGNACION_PATRULLA`, `MISION_COMPLETADA`, `MISION_CERRADA`, `DERIVACION_ASISTENCIA_SOCIAL`, `REPORTE_CIERRE_RECUPERACION`, `OPERATIVO_CONCLUIDO`). |
| `descripcion` | `TEXT` | NO | — | Glosa descriptiva del hito (ej. `'Misión Aceptada por Patrulla'`). |
| `registrado_por_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` (ON DELETE SET NULL). Funcionario o líder de patrulla en sesión. |
| `latitud` | `DECIMAL(10, 7)` | SÍ | `NULL` | Coordenada Y opcional reportada desde terreno. |
| `longitud` | `DECIMAL(10, 7)` | SÍ | `NULL` | Coordenada X opcional reportada desde terreno. |
| `metadatos` | `JSONB` | SÍ | `NULL` | Metadatos estructurados del hito (ej. `{ tipoAnterior, tipoAnteriorId, tipoNuevo, tipoNuevoId, justificacion }` en `TIPOLOGIA_RECLASIFICADA`, Migración 055). |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Marca temporal del hito. |

*Índices:*
- `idx_mision_hito_mision_id`: `(mision_id)` (Migración 028).
- `idx_mision_hito_creado_en`: `(creado_en)` (Migración 028).
- `idx_mision_hito_mision_creado_id`: `(mision_id, creado_en ASC, id ASC)` para optimizar consultas cronológicas del timeline y desempatar inserciones concurrentes (Migración 062).

#### Tabla: `reporte_terreno` (Reporte Técnico de Terreno - HU-17 / Migración 011)
Informes técnicos y diagnósticos estructurados levantados por patrullas verificadoras o cuadrillas tras su intervención o evaluación en terreno. Admite múltiples reportes por misión (1:N) para reflejar su evolución temporal.

| Columna | Tipo | Nullable | Default | Descripción / Restricciones |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Clave primaria única. |
| `mision_id` | `UUID` | NO | — | FK a `mision.id` (ON DELETE CASCADE). Misión asociada. |
| `evaluador_id` | `UUID` | NO | — | FK a `usuario.id` (ON DELETE RESTRICT). Funcionario autor del informe. |
| `resumen_tecnico` | `TEXT` | NO | — | Diagnóstico y detalle técnico consolidado de la intervención. |
| `acciones_realizadas` | `TEXT` | SÍ | `NULL` | Maniobras operativas ejecutadas en terreno. |
| `requiere_apoyo_adicional` | `BOOLEAN` | NO | `false` | Indicador de necesidad de escalamiento de recursos. |
| `requiere_cuadrilla_adicional` | `BOOLEAN` | NO | `false` | Indica si el apoyo solicitado desde terreno requiere despachar una cuadrilla adicional con misión distinta (HU-44 / Migración 086). |
| `detalle_apoyo_requerido` | `TEXT` | SÍ | `NULL` | Detalle específico de recursos materiales o humanos adicionales solicitados desde terreno (HU-44 / Migración 085). |
| `danos_estimados` | `TEXT` | SÍ | `NULL` | Estimación descriptiva o cuantitativa de daños. |
| `observaciones` | `TEXT` | SÍ | `NULL` | Condiciones climáticas o notas de seguridad. |
| `personas_afectadas` | `INTEGER` | NO | `0` | Cantidad estimada de damnificados en el punto. |
| `estado_terreno` | `VARCHAR(50)` | NO | `'FINALIZADO'` | Estado operativo del reporte (`PRELIMINAR`, `EN_VERIFICACION`, `EN_PROCESO`, `FINALIZADO`, `CRITICO`, `ESTABLE`, `INACCESIBLE`, `CONTROLADO`). |
| `tipo_reporte` | `VARCHAR(40)` | NO | `'EVALUACION_PRIORIDAD'` | Clasificación del informe (`EVALUACION_PRIORIDAD` en HU-38, `VERIFICACION_CIERRE` en HU-39, `REPORTE_CUADRILLA` en HU-68, `SOLICITUD_APOYO` en HU-44). Migración 056 / 085. |
| `dictamen` | `VARCHAR(30)` | SÍ | `NULL` | Dictamen operativo de verificación (`REQUIERE_CUADRILLA` o `NO_ABORDABLE` - HU-39 / Migración 056). |
| `motivo_no_abordable` | `TEXT` | SÍ | `NULL` | Motivo técnico fundado cuando `dictamen = 'NO_ABORDABLE'` (mín. 15 caracteres - HU-39 / HU-86 / Migración 056). |
| `requiere_asistencia_social` | `BOOLEAN` | NO | `false` | Indicador de derivación a Asistente Social / Ficha FIBE capturado en el informe de verificación (HU-39 / Migración 056). |
| `version_reporte` | `INTEGER` | NO | `1` | Número correlativo de envío del reporte en la misión (`1` inicial, `2+` rectificaciones - HU-38 / Migración 053). |
| `es_rectificacion` | `BOOLEAN` | NO | `false` | `true` cuando el reporte es una modificación/reenvío posterior al primer reporte de evaluación (HU-38 / Migración 053). |
| `prioridad_sugerida` | `VARCHAR(20)` | SÍ | `NULL` | Prioridad sugerida por el sistema en el momento del envío de este reporte (`BAJA`, `MEDIA`, `ALTA`, `CRITICA`). |
| `prioridad_asignada` | `VARCHAR(20)` | SÍ | `NULL` | Prioridad confirmada o ajustada por la patrulla en este reporte (`BAJA`, `MEDIA`, `ALTA`, `CRITICA`). |
| `justificacion_prioridad` | `TEXT` | SÍ | `NULL` | Justificación técnica registrada en este reporte ante discrepancia con la prioridad sugerida. |
| `detalles_evaluacion` | `JSONB` | NO | `'{}'` | Desglose estructurado del formulario de evaluación en terreno (núcleo familiar, niños, adultos mayores, discapacitados, electrodependientes, mascotas, compromiso de vivienda, riesgos activos y puntaje). |
| `horas_hombre` | `NUMERIC(6, 2)` | SÍ | `NULL` | Horas hombre invertidas por la cuadrilla operativa en la resolución de la emergencia (`CHECK >= 0`, `chk_reporte_terreno_horas_hombre` - HU-68 / Migración 059). |
| `materiales_consumidos` | `JSONB` | NO | `'[]'` | Desglose de insumos y cantidades consumidas en la faena (`[{ recursoId, nombre, cantidad, unidad, observacion, stockAnterior, stockPosterior }]` - HU-68 / Migración 059). |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha y hora de emisión del informe. |
| `actualizado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Última modificación del informe. |

##### Estructura de datos del informe técnico de terreno (H24)

El contrato expuesto por `GET /api/misiones/{id}` transforma cada fila de `reporte_terreno` y sus `adjunto` al siguiente DTO:

```json
{
  "id": "e0000000-0000-4000-8000-000000000024",
  "misionId": "60000000-0000-4000-8000-000000000024",
  "tipoReporte": "VERIFICACION_CIERRE",
  "dictamen": "REQUIERE_CUADRILLA",
  "requiereAsistenciaSocial": true,
  "versionReporte": 1,
  "esRectificacion": false,
  "evaluador": {
    "id": "00000000-0000-4000-8000-000000000004",
    "nombre": "Carlos Gómez",
    "email": "carlos.gomez@valdivia.cl",
    "rut": "12.345.678-9"
  },
  "resumenTecnico": "Viviendas anegadas y familia con pérdida de enseres.",
  "accionesRealizadas": "Evacuación preventiva y contención de aguas.",
  "requiereApoyoAdicional": true,
  "requiereCuadrillaAdicional": false,
  "detalleApoyoRequerido": "Solicitud de apoyo social para FIBE.",
  "danosEstimados": "Dos viviendas con daño moderado.",
  "observaciones": "Acceso restringido por calle anegada.",
  "personasAfectadas": 4,
  "estadoTerreno": "CRITICO",
  "adjuntos": [
    {
      "id": "f0000000-0000-4000-8000-000000000024",
      "nombreArchivo": "informe_final.jpg",
      "url": "/uploads/evidencia/informe_final.jpg",
      "tipoMime": "image/jpeg",
      "tamanoBytes": 512000,
      "creadoEn": "2026-11-02T12:20:00.000Z"
    }
  ],
  "creadoEn": "2026-11-02T12:25:00.000Z",
  "actualizadoEn": "2026-11-02T12:25:00.000Z"
}
```

**Reglas de lectura para H24:**

- El listado `GET /api/misiones?estado=COMPLETADA` proyecta `evaluadorId` y `evaluadorNombre` desde el último `reporte_terreno` de la misión.
- `fechaDesde` y `fechaHasta` filtran por `mision.fecha_cierre` en zona `America/Santiago`.
- El detalle `GET /api/misiones/{id}` entrega todos los reportes (`reportesTerreno[]`) y sus adjuntos; el frontend selecciona el informe final (`VERIFICACION_CIERRE` o `REPORTE_CUADRILLA`) para la alerta de derivación social H25.
- La galería usa `adjuntos[].url` para imágenes, videos y PDFs con visor previo (lightbox).

#### Tabla: `notificaciones_mision` (Trazabilidad y ACKs de Terreno - HU-35 / Migraciones 061 y 087)
Almacena el ciclo de vida auditable de las notificaciones de despacho táctico emitidas tanto a patrullas verificadoras (`patrulla_id`) como a cuadrillas operativas (`cuadrilla_id`), gestionando los acuses de recibo técnicos automáticos (`RECIBIDA`) y los acuses de lectura operativa (`LEIDA`) para garantizar la trazabilidad ante situaciones de pérdida de cobertura (Offline-First).

| Columna | Tipo | Nulo | Por Defecto | Descripción / Restricciones |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Clave primaria única de la notificación. |
| `mision_id` | `UUID` | NO | — | FK a `mision.id` (ON DELETE CASCADE). Misión despachada. |
| `patrulla_id` | `UUID` | SÍ | `NULL` | FK a `patrulla_verificadora.id` (ON DELETE CASCADE). Patrulla destinataria (excluyente con `cuadrilla_id`). |
| `cuadrilla_id` | `UUID` | SÍ | `NULL` | FK a `cuadrilla.id` (ON DELETE CASCADE). Cuadrilla destinataria (Migración 087; excluyente con `patrulla_id`). |
| `estado` | `VARCHAR(30)` | NO | `'PENDIENTE_ENVIO'` | Estado del ciclo de vida (`PENDIENTE_ENVIO`, `ENVIADA`, `RECIBIDA`, `LEIDA`). |
| `intentos_envio` | `INTEGER` | NO | `0` | Contador acumulado de emisiones hacia la unidad en terreno. |
| `creada_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Marca temporal UTC de registro en base de datos. |
| `enviada_at` | `TIMESTAMPTZ` | SÍ | `NULL` | Marca temporal UTC de emisión hacia la sala Socket de la unidad. |
| `recibida_at` | `TIMESTAMPTZ` | SÍ | `NULL` | Marca temporal UTC del acuse de recibo técnico automático (ACK). |
| `leida_at` | `TIMESTAMPTZ` | SÍ | `NULL` | Marca temporal UTC de apertura o interacción con la notificación. |

*Restricción `CHECK`:* `chk_notificaciones_mision_destinatario` exige `(patrulla_id IS NOT NULL AND cuadrilla_id IS NULL) OR (patrulla_id IS NULL AND cuadrilla_id IS NOT NULL)`.

*Índices:*
- `idx_notificaciones_mision_patrulla_estado`: `(patrulla_id, estado)` para acelerar consultas de reconciliación offline de patrullas.
- `idx_notificaciones_mision_cuadrilla_estado`: `(cuadrilla_id, estado)` parcial (`WHERE cuadrilla_id IS NOT NULL`) para acelerar consultas de reconciliación offline de cuadrillas (Migración 087).
- `idx_notificaciones_mision_mision_id`: `(mision_id)` para trazabilidad directa desde el detalle de la misión.

---

### 3.4 Módulo: Eventos ATP y Asistencia Social

#### Tabla: `evento_asistencia_social` (Eventos Excepcionales y Requerimientos de FIBE - HU-28 / HU-25 / HU-72 / Migraciones 022, 083, 084, 087, 088 y 100)
Gestiona el levantamiento de casos excepcionales de vulnerabilidad social y la derivación de incidentes resueltos para la Ficha Básica de Emergencia (FIBE) en la DGRD, permitiendo su registro directo sin incidente previo o vinculado de manera única (índice único parcial `uq_evento_asistencia_social_incidente_activo` sobre `incidente_id` cuando `incidente_id IS NOT NULL AND eliminado_en IS NULL AND estado <> 'DESCARTADO'`, Migración `084`).

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador único del evento de asistencia social. |
| `codigo` | `VARCHAR(30)` | NO | — | Código institucional correlativo único (ej. `EAS-2026-0001`). Unique. |
| `descripcion` | `TEXT` | NO | — | Descripción detallada de la situación de vulnerabilidad y afectación del grupo familiar o persona. |
| `tipo_afectacion` | `VARCHAR(50)` | NO | — | Tipo de afectación prioritaria (`VIVIENDA_DESTRUIDA`, `PERDIDA_ENSERES`, `AISLAMIENTO_FAMILIAR`, `OTRO`). |
| `personas_afectadas` | `INTEGER` | NO | `0` | Cantidad de personas afectadas (CHECK >= 0). |
| `familias_afectadas` | `INTEGER` | NO | `0` | Cantidad de familias afectadas (CHECK >= 0). |
| `direccion_texto` | `VARCHAR(255)` | NO | — | Dirección física o referencia geográfica en la comuna de Valdivia. |
| `latitud` | `NUMERIC(10, 7)` | NO | — | Coordenada geográfica Y (latitud EPSG:4326). |
| `longitud` | `NUMERIC(10, 7)` | NO | — | Coordenada geográfica X (longitud EPSG:4326). |
| `ubicacion` | `GEOMETRY` | NO | — | Geometría PostGIS Point (SRID 4326). Indexada mediante índice GiST (`idx_evento_asistencia_social_ubicacion`). |
| `contacto_nombre` | `VARCHAR(150)` | SÍ | `NULL` | Nombre de contacto del jefe de hogar o persona afectada. |
| `contacto_telefono` | `VARCHAR(50)` | SÍ | `NULL` | Teléfono de contacto institucional o personal. |
| `contacto_rut` | `VARCHAR(20)` | SÍ | `NULL` | RUT de contacto del jefe de hogar o informante. |
| `prioridad` | `VARCHAR(20)` | NO | `'MEDIA'` | Prioridad o severidad asignada (`BAJA`, `MEDIA`, `ALTA`, `CRITICA`). |
| `estado` | `VARCHAR(30)` | NO | `'PENDIENTE'` | Estado operativo del caso (`PENDIENTE`, `ASIGNADO`, `EN_EVALUACION_FIBE`, `FINALIZADO`, `DESCARTADO`). |
| `fecha_cierre` | `TIMESTAMPTZ` | SÍ | `NULL` | Fecha y hora del cierre formal del caso (H72). Se completa al pasar a `FINALIZADO`. |
| `observaciones_cierre` | `TEXT` | SÍ | `NULL` | Resumen opcional del dictamen final registrado al cierre (H72). |
| `incidente_id` | `UUID` | SÍ | `NULL` | FK a `incidente.id` (ON DELETE SET NULL). Nullable si es generado de manera autónoma. |
| `delegacion_id` | `UUID` | SÍ | `NULL` | FK a `delegacion.id` territorial (ON DELETE SET NULL). |
| `asistente_social_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` (ON DELETE SET NULL). Profesional asistente social asignado al caso. |
| `detalles_evaluacion` | `JSONB` | SÍ | `NULL` | Desglose demográfico por familia (`familias[]`), totales de grupos vulnerables, compromiso de vivienda y daños estimados (homologado con H38/H39, Migración `083`). `NULL` indica modo de estimación aproximada sin desglose familiar. |
| `creado_por_id` | `UUID` | NO | — | FK a `usuario.id` (ON DELETE RESTRICT). Funcionario que ingresó el registro (Encargado o Administrador). |
| `asignado_por_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` (ON DELETE SET NULL). Funcionario que asignó el asistente social (Migración `087`). La asignación reserva al profesional con `usuario.estado_operativo = 'en_mision'` y la migración `088` reconcilia los registros históricos. |
| `asignado_en` | `TIMESTAMPTZ` | SÍ | `NULL` | Fecha y hora en que se asignó el asistente social (Migración `087`). |
| `actualizado_por_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` (ON DELETE SET NULL). Último funcionario que modificó el registro (Migración `087`). |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha y hora de creación del registro. |
| `actualizado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha y hora de última modificación. |
| `eliminado_en` | `TIMESTAMPTZ` | SÍ | `NULL` | Marca temporal para borrado lógico (soft delete). |
| `eliminado_por_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` (ON DELETE SET NULL) responsable de la baja lógica. |

#### Tabla: `evento_prevencion` (Eventos Programados de Prevención Comunal - HU-30 / H76 / H77)
Gestiona operativos y misiones preventivas sobre puntos críticos o sectores vulnerables sin requerir un incidente formal previo (Regla §3.4).

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador único del evento preventivo. |
| `codigo` | `VARCHAR(20)` | NO | — | Código institucional único (ej. `PREV-2026-0001`). Unique. |
| `nombre` | `VARCHAR(150)` | NO | — | Título descriptivo de la intervención preventiva. |
| `descripcion` | `TEXT` | NO | — | Tareas planificadas y medidas mitigadoras. |
| `prioridad` | `VARCHAR(20)` | NO | `'MEDIA'` | Prioridad (`BAJA`, `MEDIA`, `ALTA`, `CRITICA`). |
| `estado` | `VARCHAR(50)` | NO | `'PLANIFICADA'` | Estado operativo (`PLANIFICADA`, `EN_EJECUCION`, `COMPLETADA`, `CANCELADA`) con `CHECK` constraint de integridad (Migración 105 / H78). |
| `sector` | `VARCHAR(150)` | SÍ | `NULL` | Sector o población objetivo en Valdivia. |
| `direccion_texto` | `VARCHAR(255)` | SÍ | `NULL` | Dirección o punto de referencia. |
| `punto_critico_id` | `UUID` | SÍ | `NULL` | FK a `prevencion.id` (ON DELETE SET NULL). |
| `delegacion_id` | `UUID` | NO | — | FK a `delegacion.id` (ON DELETE RESTRICT). |
| `latitud` | `DECIMAL(10, 7)` | NO | — | Coordenada Y (WGS 84). |
| `longitud` | `DECIMAL(10, 7)` | NO | — | Coordenada X (WGS 84). |
| `ubicacion` | `GEOMETRY(Point, 4326)` | SÍ | `NULL` | Geometría espacial PostGIS indexada con GiST. |
| `fecha_estimada_fin` | `TIMESTAMPTZ` | SÍ | `NULL` | Fecha y hora estimada de finalización (Migración 081 / H77). |
| `fecha_cierre` | `TIMESTAMPTZ` | SÍ | `NULL` | Fecha y hora del cierre formal de la mitigación (Migración 105 / H78). |
| `observaciones_cierre` | `TEXT` | SÍ | `NULL` | Resumen formal de obras concluidas registrado al cierre (Migración 105 / H78). |
| `cerrado_por_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` (ON DELETE SET NULL) del usuario que declaró el cierre (Migración 105 / H78). |
| `creado_por_id` | `UUID` | NO | — | FK a `usuario.id` (ON DELETE RESTRICT). |
| `actualizado_por_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` (ON DELETE SET NULL) del último editor (Migración 081 / H77). |
| `activo` | `BOOLEAN` | NO | `true` | Estado operativo para borrado lógico (Migración 046 / H76). |
| `eliminado_en` | `TIMESTAMPTZ` | SÍ | `NULL` | Marca temporal de desactivación lógica (Migración 046 / H76). |
| `eliminado_por_id` | `UUID` | SÍ | `NULL` | FK a `usuario.id` que desactivó el evento (Migración 046 / H76). |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de creación. |
| `actualizado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha de última modificación. |

#### Tabla: `evento_prevencion_recurso` (Insumos y Activos Asignados a Prevención - HU-30 / HU-33 / Migraciones 021 y 060)
Registra los materiales e instrumentos del inventario logístico despachados hacia eventos preventivos comunales, vinculándolos a la misión táctica correspondiente.

| Columna | Tipo | Nulo | Por Defecto | Descripción / Relación |
|---|---|---|---|---|
| `id` | `UUID` | NO | `gen_random_uuid()` | Identificador único de la asignación. |
| `evento_prevencion_id` | `UUID` | NO | — | FK a `evento_prevencion.id` (ON DELETE CASCADE). |
| `recurso_id` | `UUID` | NO | — | FK a `recurso.id` (ON DELETE RESTRICT). |
| `mision_id` | `UUID` | SÍ | `NULL` | FK a `mision.id` (ON DELETE SET NULL). Vincula el recurso asignado con su misión preventiva específica (Migración 060 / HU-33). |
| `cantidad_asignada` | `INTEGER` | NO | — | Cantidad asignada (`CHECK (cantidad_asignada > 0)`). |
| `cantidad_consumida` | `INTEGER` | SÍ | `NULL` | Unidades consumidas en terreno al cierre (`CHECK (cantidad_consumida >= 0 AND cantidad_consumida <= cantidad_asignada)`, Migración 105 / H78). |
| `cantidad_devuelta` | `INTEGER` | SÍ | `NULL` | Unidades restituidas al inventario al cierre (`CHECK (cantidad_devuelta >= 0)`, Migración 105 / H78). |
| `devuelto_en` | `TIMESTAMPTZ` | SÍ | `NULL` | Fecha y hora de la restitución de la asignación (Migración 105 / H78). |
| `creado_en` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Fecha y hora de asignación. |

*Índices:*
- `idx_evento_prev_rec_evento`: `(evento_prevencion_id)`
- `idx_evento_prev_rec_recurso`: `(recurso_id)`
- `idx_evento_prevencion_recurso_mision`: `(mision_id)` (Migración 060)
- `idx_evento_prevencion_cerrado_por`: `(cerrado_por_id)` en `evento_prevencion` (Migración 105 / H78)

---

### 3.5 Entidades del Modelo Maestro en Hoja de Ruta (Roadmap de Persistencia)

Las siguientes entidades forman parte del diseño conceptual inicial del sistema (ver `Diagrama Entidad-Relación - SGRAI.png`) y se proyectan para su incorporación física en base de datos mediante futuras migraciones Kysely a medida que los módulos respectivos se desarrollen:

#### Entidad: `evento_atp` (Eventos ATP)
- **Propósito:** Agrupar incidentes, prevenciones, recuperaciones y asistencias sociales bajo un marco oficial de Alerta Temprana Preventiva comunal, eventos adversos mayores (temporales de viento y lluvia, desbordes fluviales, emergencias comunales) o planes preventivos territoriales.
- **Relaciones:** Relación 1:N con `incidente`, `evento_prevencion`, `recuperacion` y `evento_asistencia_social` mediante la columna `evento_atp_id`. El alcance territorial se modela en `evento_atp_delegacion`; las misiones se vinculan indirectamente mediante la entidad de origen.
- **Campos implementados:** `id` (UUID), `codigo` (`ATP-AAAA-####`, único), `nombre`, `descripcion`, `tipo_amenaza`, `nivel_alerta` (`VERDE`, `AMARILLA`, `ROJA`), `fecha_inicio`, `fecha_termino`, `estado` (`ACTIVO`, `FINALIZADO`, `CANCELADO`), `activo`, `eliminado_en`, `eliminado_por_id`, `creado_por_id`, `creado_en`, `actualizado_en`, `actualizado_por_id`.
- **Baja lógica (H63):** la migración `103_evento_atp_baja_logica.ts` agrega `activo`, `eliminado_en` y `eliminado_por_id`. La baja actualiza esos campos sin eliminar físicamente la fila ni los vínculos históricos. El permiso `eventos_atp:eliminar` se asigna al rol Administrador.
- **Edición y auditoría (H64):** la migración `104_evento_atp_edicion.ts` agrega `actualizado_por_id` (FK a `usuario.id`, `ON DELETE SET NULL`) y el permiso `eventos_atp:editar`, asignado al Administrador. El cierre oficial exige la fecha real de término y mantiene intactos los vínculos históricos.

#### Entidad: `log_mision` (Bitácora / Log de Misión)
- **Propósito:** Registro cronológico inmutable de hitos, cambios de estado y notas de terreno emitidas por la patrulla o cuadrilla durante el ciclo de vida de la misión.
- **Relaciones:** Relación N:1 con `mision` (una misión genera múltiples entradas de log), y N:1 con `usuario` (autor del registro).
- **Campos proyectados:** `id` (UUID), `mision_id` (FK a `mision`), `usuario_id` (FK a `usuario`), `estado_anterior`, `nuevo_estado`, `mensaje_bitacora`, `latitud`, `longitud`, `creado_en`.

#### Entidad: `recuperacion` (Puntos y Eventos de Recuperación)
- **Propósito:** Gestión de la fase posterior a la emergencia para labores de despeje de vías, remoción de escombros, sanitización y coordinación con la DGRD para asistencia social.
- **Relaciones:** Derivada desde `mision` (misiones de tipo `RECUPERACION`), relación 1:N con `beneficio`, vinculada a `delegacion`.
- **Campos proyectados:** `id` (UUID), `mision_id` (FK a `mision`), `delegacion_id` (FK a `delegacion`), `sector`, `estado` (`EN_EVALUACION`, `EN_EJECUCION`, `FINALIZADO`), `familias_afectadas`, `creado_en`.

#### Entidad: `beneficio` (Asistencia Social / Ayuda Humanitaria)
- **Propósito:** Registro y entrega de insumos, techumbres, canastas familiares o subsidios de arriendo a familias damnificadas tras el levantamiento de la Ficha Básica de Emergencia (FIBE).
- **Relaciones:** Relación N:1 con `recuperacion` o con `incidente` (cuando `requiere_asistencia_social = true`), relación N:1 con `usuario` (asistente social responsable).
- **Campos proyectados:** `id` (UUID), `recuperacion_id` (FK a `recuperacion`), `tipo_beneficio` (`TECHUMBRE`, `CANASTA_ALIMENTOS`, `COLCHONES_FRAZADAS`, `MATERIALES_CONSTRUCCION`), `cantidad`, `rut_beneficiario`, `nombre_beneficiario`, `direccion_entrega`, `entregado_en`.

#### Entidad: `factor_riesgo` (Factores de Riesgo y Criticidad)
- **Propósito:** Catálogo estructurado de agravantes que ponderan el nivel de urgencia del incidente (riesgo vital, electrocución, adultos mayores postrados, aislamiento geográfico).
- **Relaciones:** Relación N:M con `incidente`.
- **Campos proyectados:** `id` (UUID), `codigo`, `nombre`, `nivel_gravedad` (`LEVE`, `MODERADO`, `GRAVE`, `VITAL`), `activo`.

#### Entidad: `notificacion` (Sistema de Notificaciones y Alertas)
- **Propósito:** Auditoría y trazabilidad de notificaciones push, mensajes WhatsApp y alertas WebSocket dirigidas a usuarios, patrullas y cuadrillas.
- **Relaciones:** Relación N:1 con `usuario` destinatario, referencia opcional a `mision_id` o `incidente_id`.
- **Campos proyectados:** `id` (UUID), `usuario_id` (FK a `usuario`), `tipo_notificacion` (`ALERTA_MISION`, `CAMBIO_ESTADO`, `AVISO_CALL_CENTER`), `titulo`, `cuerpo`, `leida`, `creada_en`.

---

## 4. Enumerados y Constantes de Dominio

| Enumerado | Valores Válidos | Ubicación en Código |
|---|---|---|
| **EstadoIncidente** | `'REPORTADO'`, `'VERIFICANDO'`, `'EN_ATENCION'`, `'NO_ABORDABLE'`, `'RESUELTO'` | `src/modules/incidentes/incidente-kanban.schema.ts` |
| **PrioridadIncidente** | `'BAJA'`, `'MEDIA'`, `'ALTA'`, `'CRITICA'` | `src/modules/incidentes/incidente-kanban.schema.ts` |
| **EstadoAviso** | `'PENDIENTE_VERIFICACION'`, `'NO_VERIFICADO'`, `'VERIFICADO'`, `'DESCARTADO'` | `src/modules/incidentes/types.ts` |
| **OrigenReporte** | `'CHATBOT'`, `'LLAMADA_TELEFONICA'`, `'FUNCIONARIO_TERRENO'`, `'WEB'`, `'TELEFONO'` | `src/lib/db/types.ts` |
| **EstadoMision** | `'PLANIFICADA'`, `'DESPACHADA'`, `'EN_CURSO'`, `'COMPLETADA'`, `'CANCELADA'`, `'RECHAZADA'` | `src/lib/db/types.ts` |
| **TipoMision** | `'VERIFICACION'`, `'ATENCION_CUADRILLA'`, `'PREVENCION'`, `'RECUPERACION'`, `'ASISTENCIA_SOCIAL'` | `src/lib/db/types.ts` |
| **EstadoRecurso** | `'DISPONIBLE'`, `'ASIGNADO'`, `'EN_MANTENCION'`, `'BAJO_STOCK'`, `'NO_DISPONIBLE'` | `src/lib/db/types.ts` |
| **EstadoPatrulla** | `'DISPONIBLE'`, `'EN_VERIFICACION'`, `'EN_PREVENCION'`, `'EN_RECUPERACION'`, `'EN_MISION'`, `'NO_DISPONIBLE'` | `src/lib/db/types.ts` |
| **EstadoCuadrilla** | `'DISPONIBLE'`, `'EN_MISION'`, `'NO_DISPONIBLE'` | `src/lib/db/types.ts` |
| **EstadoOperativoPersonal** | `'disponible'`, `'en_mision'`, `'en_patrulla'`, `'descanso'`, `'licencia'`, `'inactivo'` | `src/lib/db/types.ts` |
| **EstadoEventoAsistenciaSocial** | `'PENDIENTE'`, `'ASIGNADO'`, `'EN_EVALUACION_FIBE'`, `'FINALIZADO'`, `'DESCARTADO'` | `src/lib/db/types.ts` |

---

## 5. Datos Semilla Predefinidos (Seeds Oficiales)

Para mantener la integridad referencial y permitir pruebas end-to-end homogéneas entre `sgrai-api`, `sgrai-web` y `sgrai-pwa`, se han sembrado los siguientes registros canónicos:

### 5.1 Roles RBAC (`rol`)
- `20000000-0000-4000-8000-000000000001` — `ADMIN` (Administrador)
- `20000000-0000-4000-8000-000000000002` — `CALL_CENTER` (Call Center)
- `20000000-0000-4000-8000-000000000003` — `ENCARGADO` (Encargado)
- `20000000-0000-4000-8000-000000000004` — `PATRULLA_VERIFICADORA` (Patrulla Verificadora)
- `20000000-0000-4000-8000-000000000005` — `DELEGADO_CUADRILLA` (Delegado de Cuadrilla)
- `20000000-0000-4000-8000-000000000006` — `ASISTENTE_SOCIAL` (Asistente Social)
- `20000000-0000-4000-8000-000000000007` — `INFORMANTE` (Informante)
- `20000000-0000-4000-8000-000000000008` — `OBSERVADOR` (Observador Sin Permisos)
- `20000000-0000-4000-8000-000000000009` — `BRIGADISTA` (Personal de Terreno / Brigadista)
- `20000000-0000-4000-8000-000000000010` — `SUPERVISOR` (Supervisor Estratégico)

### 5.2 Usuarios Predefinidos (`usuario`)
> **Nota de Seguridad en Entornos de Desarrollo/QA:** Todos los usuarios predefinidos cuentan con la contraseña estandarizada **`Valdivia2026!`**, correspondiente al hash bcrypt `$2b$10$dMlhpX4QFpPonWcTHVNo0usyfRLusunVKj6LsxLc9PaZ9JZkN5asm` sembrado en la migración `010_autenticacion_bloqueo_usuarios.ts`.

- `00000000-0000-4000-8000-000000000001` — `admin@valdivia.cl` (Administrador General, RUT: `11111111-1`)
- `00000000-0000-4000-8000-000000000002` — `callcenter@valdivia.cl` (Operador Call Center Genérico, RUT: `22222222-2`)
- `c1111111-1111-4111-8111-111111111111` — `carlos.miranda@valdivia.cl` (Carlos Miranda - Call Center Mesa 1, RUT: `14111111-1`)
- `c2222222-2222-4222-8222-222222222222` — `patricia.valenzuela@valdivia.cl` (Patricia Valenzuela - Call Center Mesa 2, RUT: `15222222-2`)
- `a0000000-0000-4000-8000-000000000001` — `operador.qa@valdivia.cl` (Operador QA Call Center, RUT: `99999999-9`)
- `00000000-0000-4000-8000-000000000003` — `encargado@valdivia.cl` (Encargado de Operaciones Centro de Mando, RUT: `33333333-3`)
- `00000000-0000-4000-8000-000000000010` — `supervisor@valdivia.cl` (Supervisor Estratégico, RUT: `44444444-4`)

### 5.3 Delegaciones Municipales (`delegacion`)
- `30000000-0000-4000-8000-000000000001` — `DEL_NORTE` (Delegación Municipal Norte)
- `30000000-0000-4000-8000-000000000002` — `DEL_SUR` (Delegación Municipal Sur)
- `30000000-0000-4000-8000-000000000003` — `DEL_COSTA` (Delegación Municipal Costa)
- `30000000-0000-4000-8000-000000000004` — `DEL_CALLE_CALLE` (Delegación Municipal Calle Calle)

### 5.4 Tipos de Incidente (`tipo_incidente`)
- `a0000000-0000-4000-8000-000000000001` — `Anegamiento`
- `a0000000-0000-4000-8000-000000000003` — `Corte de energía`
- `a0000000-0000-4000-8000-000000000004` — `Deslizamiento`
- `a0000000-0000-4000-8000-000000000005` — `Daño estructural`
- `a0000000-0000-4000-8000-000000000006` — `Corte de agua potable`
- `40000000-0000-4000-8000-000000000001` — `Inundación`
- `40000000-0000-4000-8000-000000000002` — `Deslizamiento de tierra`
- `40000000-0000-4000-8000-000000000003` — `Caída de árbol`
- `40000000-0000-4000-8000-000000000004` — `Anegamiento de calzada`
- `40000000-0000-4000-8000-000000000005` — `Incendio estructural / forestal`
- `40000000-0000-4000-8000-000000000006` — `Otro`

---

## 6. Reglas de Negocio con Impacto en Base de Datos

1. **Ciclo de Vida ICS en Mayúsculas Estrictas:**
   - La columna `incidente.estado` **siempre** debe persistirse en mayúsculas canónicas (`'REPORTADO'`, `'VERIFICANDO'`, `'EN_ATENCION'`, `'RESUELTO'`, `'NO_ABORDABLE'`). No usar minúsculas (`'Reportado'`), ya que los filtros SQL del Tablero Kanban comparan por igualdad exacta.
2. **Promoción Atómica Aviso → Incidente:**
   - La acción "Verificar y Enviar" del Call Center se ejecuta dentro de una transacción Kysely (`trx`).
   - Inserta el registro en `incidente`, actualiza `aviso_incidente.estado = 'VERIFICADO'`, asocia `aviso_incidente.incidente_id` y reasigna los registros existentes en `adjunto` actualizando `adjunto.incidente_id = nuevoIncidente.id`.
3. **Misiones sin Incidente Previo:**
   - En `mision`, la columna `incidente_id` es **nullable**.
   - Se pueden planificar y despachar misiones de tipo `PREVENCION` o `RECUPERACION` vinculadas a un punto crítico en `prevencion_id` sin necesidad de que exista un incidente formal reportado.
4. **Liberación de Patrulla Verificadora:**
   - La patrulla verificadora realiza el triage primario. Al escalar y despachar una cuadrilla operativa para la atención en terreno, la patrulla verificadora debe quedar liberada en el sistema (`patrulla_verificadora.estado = 'DISPONIBLE'`).
5. **Rechazo Justificado de Misiones:**
   - Si una cuadrilla rechaza una misión (`mision.estado = 'RECHAZADA'`), la columna `mision.justificacion_rechazo` es **estrictamente obligatoria** (no puede ser `NULL` ni string vacío).
6. **Manejo de Vulnerabilidad Social (FIBE / DGRD):**
   - La gestión social no contempla tablas ni módulos de derivación externa. La vulnerabilidad social se señaliza mediante el booleano `incidente.requiere_asistencia_social = true` a nivel de incidente, mediante la derivación post-cierre en `POST /api/incidentes/{id}/asistencia-social` (HU-25), o a través del registro autónomo directo en `evento_asistencia_social` (HU-28), derivando exclusivamente al levantamiento de la Ficha Básica de Emergencia (FIBE) y entrega de ayudas con la DGRD (Dirección de Gestión del Riesgo de Desastres).

---

## 7. Ejecución de Migraciones y Gestión de Esquema

### 7.1 Correr Migraciones
```bash
npm run db:migrate
```
El runner Kysely (`src/lib/db/migrator.ts`) detecta los archivos en `src/lib/db/migrations/` y los aplica en estricto orden correlativo (`001_...` a `105_evento_prevencion_cierre.ts`; los correlativos intermedios pueden estar reservados por otras historias del equipo).

La migración `081_evento_prevencion_edicion_auditoria.ts` incorpora `fecha_estimada_fin`, `actualizado_por_id` y el índice de auditoría de edición de eventos de prevención (HU-77). La migración `105_evento_prevencion_cierre.ts` (H78) agrega la auditoría de cierre en `evento_prevencion` (`fecha_cierre`, `observaciones_cierre`, `cerrado_por_id`), la trazabilidad de restitución en `evento_prevencion_recurso` (`cantidad_consumida`, `cantidad_devuelta`, `devuelto_en`), normaliza estados históricos `EN_CURSO` a `EN_EJECUCION`, registra el permiso `prevencion:eventos:cerrar` para Encargado y Administrador, y crea el índice `idx_evento_prevencion_cerrado_por`.

La migración `089_evento_atp_lectura.ts` incorpora el permiso `eventos_atp:leer` para Administrador, Encargado y Supervisor (H62). Las migraciones `097` a `099` registran el permiso `geolocalizacion:mapa:leer`, `delegacion.limite` y la última ubicación persistida en `cuadrilla` (HU-49). La migración `100_cierre_caso_social.ts` agrega `fecha_cierre`, `observaciones_cierre` y el permiso `asistencia_social:fibe:gestionar` para el cierre formal de casos sociales (HU-72). Las migraciones `101_supervisor_permiso_senapred_y_auditoria.ts` y `102_informe_alfa_senapred_oficial.ts` implementan el permiso `reportes:senapred:exportar`, la tabla `auditoria_exportacion_reporte` y el correlativo anual del Informe ALFA (H46). La migración `104_evento_atp_edicion.ts` agrega la auditoría de edición y el permiso `eventos_atp:editar` (H64).

> **Índices multicriterio H51 (Migración `094_indices_filtros_homogeneos_supervisor.ts`):** Crea de forma idempotente `idx_incidente_delegacion_estado_creado_en` (`incidente (delegacion_id, estado, creado_en DESC)`), `idx_incidente_evento_atp_creado_en` (`incidente (evento_atp_id, creado_en DESC) WHERE evento_atp_id IS NOT NULL`) e `idx_mision_estado_creado_en` (`mision (estado, creado_en DESC)`). Asimismo, la migración `063_permiso_incidentes_leer.ts` registra el permiso de solo lectura `incidentes:leer` para `SUPERVISOR` y `ADMIN`.

La migración `103_evento_atp_baja_logica.ts` agrega las columnas `activo`, `eliminado_en` y `eliminado_por_id` a `evento_atp` y crea el permiso `eventos_atp:eliminar` (H63).

Para cargar límites territoriales oficiales desde un GeoJSON `FeatureCollection` (EPSG:4326):
```bash
npm run db:limites -- <ruta-al-archivo.geojson>
```
Para desarrollo local exclusivamente (`NODE_ENV !== 'production'`), existen polígonos aproximados no oficiales en `scripts/seed/limites-delegaciones-dev.ts` ejecutables con `npm run seed:limites-dev` (o `--only=limites-dev`).

### 7.2 Sembrar Datos de Desarrollo y QA
```bash
npm run db:seed
```
Ejecuta el orquestador `scripts/seed/index.ts`, que siembra de forma idempotente:
- usuarios PATRULLA, personal, vehículos y patrullas verificadoras;
- incidentes, misiones, cuadrillas y recursos del tablero Kanban;
- incidentes y misiones adicionales en todos los estados operativos;
- puntos críticos de prevención y misión preventiva;
- eventos de recuperación, misiones e insumos asociados;
- eventos de prevención en puntos críticos (HU-76);
- fixtures QA de HU-21 (cuadrillas), HU-38 (prioridad en terreno), HU-41 (rechazo de misión), HU-72 (casos sociales FIBE), HU-73 (operativos de recuperación) y HU-74 (edición de operativos).

`npm run seed` se mantiene como alias del mismo orquestador.

Opciones útiles:
```bash
npm run db:seed -- --only=h38          # solo fixture HU-38
npm run db:seed -- --only=h41          # solo fixture HU-41
npm run db:seed -- --only=h72          # fixture de casos sociales FIBE (HU-72)
npm run db:seed -- --only=h73,h74      # fixtures de recuperación
npm run db:seed -- --only=h21,h38      # fixtures QA
npm run db:seed -- --skip=estados      # omitir un módulo
npm run db:seed -- --clean             # limpiar y recrear fixtures QA
```

Para el sembrador REST aleatorio (requiere la API levantada):
```bash
npm run seed:legacy -- 5 --promover
```

### 7.3 Reglas para Nuevas Migraciones
1. Crear un archivo numerado correlativamente en `src/lib/db/migrations/XXX_nombre_descriptivo.ts`.
2. Exportar funciones asíncronas `up(db: Kysely<unknown>): Promise<void>` y `down(db: Kysely<unknown>): Promise<void>`.
3. Utilizar el constructor de esquemas de Kysely (`db.schema.createTable(...)`, `db.schema.alterTable(...)`).
4. Si se agregan columnas o tablas nuevas, actualizar obligatoriamente la interfaz correspondiente en `src/lib/db/types.ts`.
5. Mantener la consistencia con las reglas y nombres de este documento.

---

## 8. Índices y Consultas Analíticas del Dashboard Estadístico (H45)

La migración **`095_supervisor_permisos_estadisticas.ts`** registra el permiso `dashboard:estadisticas:leer` para el rol `SUPERVISOR` y crea tres índices analíticos para mantener tiempos de respuesta inferiores a 500 ms en `GET /api/dashboard/estadisticas`:

- `idx_recurso_activos_delegacion_estado` sobre `recurso (delegacion_id, estado) WHERE eliminado_en IS NULL`: acelera el cálculo de consumo de inventario y alertas `BAJO_STOCK`.
- `idx_incidente_creado_en_delegacion_estado` sobre `incidente (creado_en DESC, delegacion_id, estado)`: acelera las agregaciones mensuales por estado y tipología (`LEFT JOIN tipo_incidente`) en zona `America/Santiago`.
- `idx_mision_incidente_estado_fechas` sobre `mision (incidente_id, estado, fecha_inicio, fecha_cierre) WHERE incidente_id IS NOT NULL`: acelera el cálculo por CTE (`incidente_tiempos`) de tiempos promedio de respuesta y resolución clasificados por delegación municipal.

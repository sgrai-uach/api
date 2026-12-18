# Anexo A — Ficha Técnica de Seguridad SGRAI (PCG-CIB-001 v4.2)

| Campo | Detalle |
|---|---|
| **Sistema** | Sistema de Gestión de Respuesta ante Incidentes (SGRAI) |
| **Versión de Protocolo** | PCG-CIB-001 v4.2 |
| **Repositorios** | `sgrai-api` (Backend/Socket.io), `sgrai-web` (Centro de Mando), `sgrai-pwa` (Aplicación de Terreno) |
| **Arquitectura de Red** | Reverse Proxy TLS (Caddy) -> `red_taller_software` (`sgrai-web:3000`, `sgrai-pwa:3002`, `sgrai-api:4001`) -> `sgrai_internal` (`internal: true`: PostgreSQL 16 + PostGIS, Redis 7, ClamAV) |
| **Autenticación** | JWT HS256 en cookie `sgrai_auth_token` (`HttpOnly; SameSite=Lax; Secure` en prod) + soporte `Authorization: Bearer` para clientes no-navegador; revocación inmediata vía `jti` y `token_version` |
| **Control de Acceso** | RBAC granular por rol/permiso + validación de propiedad/alcance en terreno (`terreno-scope.service.ts`) + rol DB mínimo privilegio (`sgrai_app`) |
| **Protección de Archivos** | Validación MIME/magic-bytes + antivirus ClamAV (`zINSTREAM`, modo *fail-closed* en producción) + descarga autenticada con `Content-Disposition: attachment` |
| **Hardening HTTP** | CSP, HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, CORS estricto por lista blanca |
| **Auditoría** | Tabla `eventos_auditoria_seguridad` en PostgreSQL y logger estructurado sin fuga de secretos ni PII |

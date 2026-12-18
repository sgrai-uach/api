# Política de Privacidad, Minimización y Retención de Datos (PCG-10A)

## 1. Principio de Minimización y Enmascaramiento de PII
- Los avisos ciudadanos y registros operativos contienen datos personales (nombre, RUT, teléfono, dirección) recolectados exclusivamente para la gestión municipal de emergencias.
- En listados operativos y consultas públicas de seguimiento (`/api/seguimiento/[codigo]`), los datos personales sensibles se entregan enmascarados o omitidos según el rol autenticado.
- En el cliente (`sgrai-web` y `sgrai-pwa`), los borradores de formularios se almacenan únicamente en `sessionStorage` con TTL máximo de 30 minutos o en IndexedDB con TTL de 24 horas y purga total al cerrar sesión (`logout`) o expirar el token (`401`).

## 2. Retención y Eliminación Segura
- **Sesiones revocadas y auditoría de seguridad:** Retención mínima de 180 días en `eventos_auditoria_seguridad`.
- **Respaldos de base de datos:** Retención rotativa de 14 días en disco local cifrado.
- **Evidencia multimedia:** Resguardada en volumen privado (`/app/uploads`) accesible solo mediante autenticación y validación de alcance.

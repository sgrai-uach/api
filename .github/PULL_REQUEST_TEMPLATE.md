## Resumen del Cambio
- Historia de Usuario / Ticket / Control PCG:
- Alcance (repositorios afectados):

## Checklist de Seguridad y Calidad (`PCG-CIB-001`)
- [ ] Validación de entradas con Zod y sin concatenación SQL insegura.
- [ ] Autorización RBAC por permiso y verificación de titularidad/cuadrante por expediente (`PCG-03`).
- [ ] Sin secretos, contraseñas ni PII en claro en código, logs o respuestas de error (`PCG-01` / `PCG-07`).
- [ ] Cobertura CSRF / cabeceras de seguridad / CSP preservada (`PCG-04` / `PCG-05`).
- [ ] Pruebas unitarias y de regresión ejecutadas (`npm test`, `npm run lint`, `npm run typecheck`, `npm run build`).
- [ ] Plan de reversión documentado (incluyendo `db:migrate:down -- --confirm` si hay migración).
- [ ] Commits firmados con GPG (`git commit -S`).

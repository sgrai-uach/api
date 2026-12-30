import { sql, type Kysely } from "kysely";
import {
  normalizarRutChileno,
  normalizarTelefonoChileno,
  validarRutChileno,
  validarTelefonoChileno,
} from "../../shared/chilean-formats";

/**
 * Migración 091: Estandariza de forma idempotente los RUT chilenos al formato canónico
 * 'XXXXXXXX-Y' (sin puntos, sin ceros a la izquierda, DV en mayúscula) y los teléfonos
 * chilenos al formato E.164 '+56XXXXXXXXX' en las tablas operativas del sistema.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. Tabla usuario (rut tiene restricción UNIQUE)
  const usuariosRes = await sql<{ id: string; rut: string | null; telefono: string | null }>`
    SELECT id, rut, telefono FROM usuario
  `.execute(db);

  const rutsOcupados = new Set<string>(
    usuariosRes.rows.map((u) => (u.rut ?? "").trim()).filter(Boolean)
  );

  for (const u of usuariosRes.rows) {
    let nuevoRut = u.rut;
    let nuevoTelefono = u.telefono;

    if (u.rut && validarRutChileno(u.rut)) {
      const candidato = normalizarRutChileno(u.rut);
      if (candidato !== u.rut && !rutsOcupados.has(candidato)) {
        rutsOcupados.delete(u.rut);
        rutsOcupados.add(candidato);
        nuevoRut = candidato;
      }
    }

    if (u.telefono && validarTelefonoChileno(u.telefono)) {
      const telNorm = normalizarTelefonoChileno(u.telefono);
      if (telNorm !== u.telefono) {
        nuevoTelefono = telNorm;
      }
    }

    if (nuevoRut !== u.rut || nuevoTelefono !== u.telefono) {
      await sql`
        UPDATE usuario
        SET rut = ${nuevoRut}, telefono = ${nuevoTelefono}
        WHERE id = ${u.id}::uuid
      `.execute(db);
    }
  }

  // 2. Tabla informante
  const informantesRes = await sql<{ id: string; rut: string | null; telefono: string | null }>`
    SELECT id, rut, telefono FROM informante
  `.execute(db);

  for (const inf of informantesRes.rows) {
    const nuevoRut =
      inf.rut && validarRutChileno(inf.rut) ? normalizarRutChileno(inf.rut) : inf.rut;
    const nuevoTelefono =
      inf.telefono && validarTelefonoChileno(inf.telefono)
        ? normalizarTelefonoChileno(inf.telefono)
        : inf.telefono;

    if (nuevoRut !== inf.rut || nuevoTelefono !== inf.telefono) {
      await sql`
        UPDATE informante
        SET rut = ${nuevoRut}, telefono = ${nuevoTelefono}
        WHERE id = ${inf.id}::uuid
      `.execute(db);
    }
  }

  // 3. Tabla aviso_incidente
  const avisosRes = await sql<{
    id: string;
    informante_rut: string | null;
    informante_telefono: string | null;
  }>`
    SELECT id, informante_rut, informante_telefono FROM aviso_incidente
  `.execute(db);

  for (const av of avisosRes.rows) {
    const nuevoRut =
      av.informante_rut && validarRutChileno(av.informante_rut)
        ? normalizarRutChileno(av.informante_rut)
        : av.informante_rut;
    const nuevoTelefono =
      av.informante_telefono && validarTelefonoChileno(av.informante_telefono)
        ? normalizarTelefonoChileno(av.informante_telefono)
        : av.informante_telefono;

    if (nuevoRut !== av.informante_rut || nuevoTelefono !== av.informante_telefono) {
      await sql`
        UPDATE aviso_incidente
        SET informante_rut = ${nuevoRut}, informante_telefono = ${nuevoTelefono}
        WHERE id = ${av.id}::uuid
      `.execute(db);
    }
  }

  // 4. Tabla evento_asistencia_social (columnas raíz + detalles_evaluacion.familias)
  const eventosAsRes = await sql<{
    id: string;
    contacto_rut: string | null;
    contacto_telefono: string | null;
    detalles_evaluacion: Record<string, unknown> | null;
  }>`
    SELECT id, contacto_rut, contacto_telefono, detalles_evaluacion
    FROM evento_asistencia_social
  `.execute(db);

  for (const ev of eventosAsRes.rows) {
    const nuevoRut =
      ev.contacto_rut && validarRutChileno(ev.contacto_rut)
        ? normalizarRutChileno(ev.contacto_rut)
        : ev.contacto_rut;
    const nuevoTelefono =
      ev.contacto_telefono && validarTelefonoChileno(ev.contacto_telefono)
        ? normalizarTelefonoChileno(ev.contacto_telefono)
        : ev.contacto_telefono;

    let detallesActualizados = ev.detalles_evaluacion;
    let cambioDetalles = false;

    if (
      detallesActualizados &&
      typeof detallesActualizados === "object" &&
      Array.isArray(detallesActualizados.familias)
    ) {
      const familiasNorm = detallesActualizados.familias.map((fam) => {
        if (!fam || typeof fam !== "object" || Array.isArray(fam)) return fam;
        const f = { ...(fam as Record<string, unknown>) };
        if (typeof f.contactoRut === "string" && validarRutChileno(f.contactoRut)) {
          const nr = normalizarRutChileno(f.contactoRut);
          if (nr !== f.contactoRut) {
            f.contactoRut = nr;
            cambioDetalles = true;
          }
        }
        if (
          typeof f.contactoTelefono === "string" &&
          validarTelefonoChileno(f.contactoTelefono)
        ) {
          const nt = normalizarTelefonoChileno(f.contactoTelefono);
          if (nt !== f.contactoTelefono) {
            f.contactoTelefono = nt;
            cambioDetalles = true;
          }
        }
        return f;
      });

      if (cambioDetalles) {
        detallesActualizados = { ...detallesActualizados, familias: familiasNorm };
      }
    }

    if (nuevoRut !== ev.contacto_rut || nuevoTelefono !== ev.contacto_telefono || cambioDetalles) {
      await sql`
        UPDATE evento_asistencia_social
        SET
          contacto_rut = ${nuevoRut},
          contacto_telefono = ${nuevoTelefono},
          detalles_evaluacion = ${cambioDetalles ? JSON.stringify(detallesActualizados) : sql`detalles_evaluacion`}::jsonb
        WHERE id = ${ev.id}::uuid
      `.execute(db);
    }
  }

  // 5. Tabla recuperacion
  const recRes = await sql<{ id: string; contacto_telefono: string | null }>`
    SELECT id, contacto_telefono FROM recuperacion
  `.execute(db);

  for (const rec of recRes.rows) {
    const nuevoTelefono =
      rec.contacto_telefono && validarTelefonoChileno(rec.contacto_telefono)
        ? normalizarTelefonoChileno(rec.contacto_telefono)
        : rec.contacto_telefono;

    if (nuevoTelefono !== rec.contacto_telefono) {
      await sql`
        UPDATE recuperacion
        SET contacto_telefono = ${nuevoTelefono}
        WHERE id = ${rec.id}::uuid
      `.execute(db);
    }
  }
}

export async function down(): Promise<void> {
  // Normalización de formato no destructiva; no requiere reversión.
}

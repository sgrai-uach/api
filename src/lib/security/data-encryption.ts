import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { obtenerClaveCifradoDatos } from "@/lib/config/env";

export interface EncryptedJsonEnvelope {
  __enc: "v1";
  alg: "aes-256-gcm";
  kid: string;
  iv: string;
  tag: string;
  ct: string;
}

const AES_GCM_ALGO = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;

export function esSobreCifrado(valor: unknown): valor is EncryptedJsonEnvelope {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) {
    return false;
  }
  const obj = valor as Record<string, unknown>;
  return (
    obj.__enc === "v1" &&
    obj.alg === AES_GCM_ALGO &&
    typeof obj.kid === "string" &&
    typeof obj.iv === "string" &&
    typeof obj.tag === "string" &&
    typeof obj.ct === "string"
  );
}

export function derivarKeyIdCorto(key: Buffer): string {
  return createHash("sha256").update(key).digest("hex").slice(0, 12);
}

/**
 * Cifra un objeto JSON usando AES-256-GCM con IV aleatorio de 96 bits y AAD contextual.
 * Si no hay DATA_ENCRYPTION_KEY configurada (solo desarrollo/tests), retorna el objeto original.
 */
export function cifrarJsonSensible(
  data: Record<string, unknown>,
  aad: string
): Record<string, unknown> | EncryptedJsonEnvelope {
  const config = obtenerClaveCifradoDatos();
  if (!config) {
    return data;
  }

  const iv = randomBytes(IV_LENGTH_BYTES);
  const cipher = createCipheriv(AES_GCM_ALGO, config.actual, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });
  cipher.setAAD(Buffer.from(aad, "utf8"));

  const plaintext = Buffer.from(JSON.stringify(data), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    __enc: "v1",
    alg: AES_GCM_ALGO,
    kid: config.kidActual,
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    ct: encrypted.toString("base64"),
  };
}

function intentarDescifrarConClave(
  envelope: EncryptedJsonEnvelope,
  key: Buffer,
  aad: string
): unknown {
  const iv = Buffer.from(envelope.iv, "base64");
  const tag = Buffer.from(envelope.tag, "base64");
  const ct = Buffer.from(envelope.ct, "base64");

  const decipher = createDecipheriv(AES_GCM_ALGO, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });
  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(ct), decipher.final()]);
  return JSON.parse(decrypted.toString("utf8")) as unknown;
}

/**
 * Descifra un sobre JSONB cifrado con AES-256-GCM soportando rotación de clave
 * (`DATA_ENCRYPTION_KEY` y `DATA_ENCRYPTION_KEY_PREVIOUS`) y lectura retrocompatible
 * de registros legacy en claro.
 */
export function descifrarJsonSensible<T = unknown>(raw: unknown, aad: string): T {
  let obj: unknown = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === "{}") {
      return null as T;
    }
    obj = JSON.parse(trimmed) as unknown;
  }

  if (!esSobreCifrado(obj)) {
    return obj as T;
  }

  const config = obtenerClaveCifradoDatos();
  if (!config) {
    throw new Error(
      "[SGRAI Crypto Error] Se encontró un registro cifrado pero DATA_ENCRYPTION_KEY no está configurada."
    );
  }

  const candidatas: Buffer[] = [];
  if (obj.kid === config.kidActual) {
    candidatas.push(config.actual);
    if (config.anterior) candidatas.push(config.anterior);
  } else if (config.anterior && obj.kid === config.kidAnterior) {
    candidatas.push(config.anterior, config.actual);
  } else {
    candidatas.push(config.actual);
    if (config.anterior) candidatas.push(config.anterior);
  }

  let ultimoError: unknown = null;
  for (const key of candidatas) {
    try {
      return intentarDescifrarConClave(obj, key, aad) as T;
    } catch (err) {
      ultimoError = err;
    }
  }

  throw new Error(
    `[SGRAI Crypto Error] No fue posible descifrar o verificar la integridad del dato sensible (${
      ultimoError instanceof Error ? ultimoError.message : "tag inválido"
    }).`
  );
}

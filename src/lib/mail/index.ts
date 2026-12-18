import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";

export interface EnviarEmailOpciones {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailSender {
  send(opciones: EnviarEmailOpciones): Promise<void>;
}

/**
 * Enmascara tokens de recuperación en el texto de correo antes de imprimirlo en consola de desarrollo.
 */
function enmascararTokensEnTexto(texto: string): string {
  if (process.env.MAIL_LOG_TOKENS_DEV === "true") {
    return texto;
  }
  return texto.replace(/([?&]token=)[^\s&]+/gi, "$1[REDACTED]");
}

/**
 * Adaptador de envío para entornos de desarrollo y pruebas locales.
 * Enmascara tokens sensibles en consola por defecto.
 */
export class ConsoleEmailSender implements EmailSender {
  async send(opciones: EnviarEmailOpciones): Promise<void> {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "[SGRAI Mail Error] ConsoleEmailSender está prohibido en producción. Configure MAIL_TRANSPORT=smtp."
      );
    }
    console.info("=================================================");
    console.info("📧 [SGRAI - CORREO SALIENTE (DEV)]");
    console.info(`Asunto       : ${opciones.subject}`);
    console.info("-------------------------------------------------");
    console.info(enmascararTokensEnTexto(opciones.text));
    console.info("=================================================");
  }
}

/**
 * Adaptador de envío para entornos con servidor SMTP real.
 */
export class SmtpEmailSender implements EmailSender {
  private transporter: Transporter;
  private from: string;

  constructor() {
    const host = process.env.SMTP_HOST || "localhost";
    const port = Number(process.env.SMTP_PORT || "1025");
    const secure = process.env.SMTP_SECURE === "true";
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    this.from =
      process.env.SMTP_FROM ||
      "Dirección de Gestión de Riesgos <no-reply@valdivia.cl>";

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: user && pass ? { user, pass } : undefined,
    });
  }

  async send(opciones: EnviarEmailOpciones): Promise<void> {
    await this.transporter.sendMail({
      from: this.from,
      to: opciones.to,
      subject: opciones.subject,
      text: opciones.text,
      html: opciones.html,
    });
  }
}

let senderInstance: EmailSender | null = null;

/**
 * Obtiene la instancia activa de EmailSender según la variable de entorno MAIL_TRANSPORT.
 * En producción exige MAIL_TRANSPORT=smtp.
 */
export function getEmailSender(): EmailSender {
  if (senderInstance) {
    return senderInstance;
  }

  const transportType = (process.env.MAIL_TRANSPORT || "console").toLowerCase();

  if (process.env.NODE_ENV === "production" && transportType !== "smtp") {
    throw new Error(
      "[SGRAI Mail Error] En producción MAIL_TRANSPORT debe ser 'smtp'."
    );
  }

  if (transportType === "smtp") {
    senderInstance = new SmtpEmailSender();
  } else {
    senderInstance = new ConsoleEmailSender();
  }

  return senderInstance;
}

/**
 * Permite inyectar un adaptador de prueba en suites de Vitest.
 */
export function setEmailSenderForTest(sender: EmailSender | null): void {
  senderInstance = sender;
}

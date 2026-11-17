import nodemailer, { type Transporter } from 'nodemailer';

// ---------------------------------------------------------------------------
// Envoi d'emails (SMTP générique : OVH, Gmail, Brevo…), configuré par variables d'environnement :
//   SMTP_HOST, SMTP_PORT (587), SMTP_SECURE ("true" pour le port 465), SMTP_USER, SMTP_PASS, SMTP_FROM
// Sans SMTP_HOST, aucun email ne part : l'appli continue de fonctionner (la facture reste dans l'onglet).
// En dev, docker-compose fournit Mailpit (interface sur http://localhost:8025).
// ---------------------------------------------------------------------------

let transporter: Transporter | null | undefined;

function getTransporter(): Transporter | null {
  if (transporter !== undefined) return transporter;
  const host = process.env.SMTP_HOST;
  if (!host) {
    console.warn('SMTP_HOST absent : les emails (factures) ne sont pas envoyés.');
    transporter = null;
    return null;
  }
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER;
  transporter = nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === 'true' || port === 465,
    ...(user ? { auth: { user, pass: process.env.SMTP_PASS ?? '' } } : {}),
  });
  return transporter;
}

export const mailConfigured = () => Boolean(process.env.SMTP_HOST);

// off : pas de SMTP ; capture : boîte de dev (Mailpit) — rien n'arrive dans une vraie boîte ; smtp : envoi réel
export type MailMode = 'off' | 'capture' | 'smtp';
export function mailMode(): MailMode {
  const host = process.env.SMTP_HOST?.trim().toLowerCase();
  if (!host) return 'off';
  return ['mailpit', 'localhost', '127.0.0.1', '::1'].includes(host) ? 'capture' : 'smtp';
}

export async function sendMail(mail: {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
  fromName?: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
}): Promise<void> {
  const t = getTransporter();
  if (!t) throw new Error("L'envoi d'emails n'est pas configuré (SMTP_HOST).");
  const address = process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@nutriapp.local';
  await t.sendMail({
    from: mail.fromName ? { name: mail.fromName, address } : address,
    to: mail.to,
    subject: mail.subject,
    text: mail.text,
    ...(mail.replyTo ? { replyTo: mail.replyTo } : {}),
    ...(mail.attachments ? { attachments: mail.attachments } : {}),
  });
}

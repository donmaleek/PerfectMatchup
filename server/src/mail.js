import nodemailer from 'nodemailer';
import { config } from './config.js';

const transport = config.smtp ? nodemailer.createTransport(config.smtp) : null;

/** Send an email. Without SMTP settings (local development) it is printed to the log instead. */
export async function sendMail(to, subject, text) {
  if (!transport) {
    if (process.env.NODE_ENV === 'production') console.warn('[mail] SMTP is not configured; email not sent to', to);
    else console.log(`[mail] to ${to}: ${subject}\n${text}`);
    return;
  }
  await transport.sendMail({ from: config.mailFrom, to, subject, text });
}

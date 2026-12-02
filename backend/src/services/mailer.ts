import nodemailer, { type Transporter } from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

let transporter: Transporter | null = null;

// created once, the first time an email is sent. returns null when SMTP isn't configured
function getTransporter(): Transporter | null {
  if (!process.env.SMTP_HOST) {
    return null;
  }
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465, // 465 uses TLS from the start, 587 upgrades with STARTTLS
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

export async function sendMail(message: MailMessage): Promise<void> {
  const smtp = getTransporter();

  if (!smtp) {
    // no email server while developing locally: print the email to the terminal instead.
    // this is never allowed outside development, because the email contains a reset link
    if (process.env.NODE_ENV !== 'development') {
      throw new Error('Email is not configured, set SMTP_HOST in .env');
    }
    process.stdout.write(
      `\n----- email (dev only, not sent) -----\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n--------------------------------------\n\n`
    );
    return;
  }

  try {
    await smtp.sendMail({ from: process.env.MAIL_FROM ?? process.env.SMTP_USER, ...message });
  } catch (err) {
    throw new Error('Failed to send email', { cause: err });
  }
}

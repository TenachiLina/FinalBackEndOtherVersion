import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';

/**
 * Sends plain-text emails, through one of (read from the environment):
 * - Brevo's HTTPS API: BREVO_API_KEY (works where SMTP ports are blocked,
 *   as on Render's free plan);
 * - any SMTP server: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS
 *   (e.g. Gmail with an app password).
 * MAIL_FROM is the sender address (default: SMTP_USER); MAIL_FROM_NAME its
 * name. With neither set up, sending is refused and the website falls back
 * to the manager's own email program.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  private get env() {
    const e = process.env;
    return {
      brevoKey: e.BREVO_API_KEY?.trim(),
      host: e.SMTP_HOST?.trim(),
      port: Number(e.SMTP_PORT) || 587,
      user: e.SMTP_USER?.trim(),
      pass: e.SMTP_PASS,
      from: (e.MAIL_FROM || e.SMTP_USER || '').trim(),
      fromName: e.MAIL_FROM_NAME?.trim() || 'InOuty',
    };
  }

  /** True when emails can be sent. */
  get available(): boolean {
    const env = this.env;
    return Boolean(env.from && (env.brevoKey || env.host));
  }

  async send(to: string, subject: string, text: string): Promise<void> {
    if (!this.available) {
      throw new ServiceUnavailableException(
        'Sending emails is not set up on the server',
      );
    }
    try {
      if (this.env.brevoKey) await this.sendWithBrevo(to, subject, text);
      else await this.sendWithSmtp(to, subject, text);
    } catch (err) {
      // The reason stays in the server log; the address is not logged
      this.logger.warn(`Email not sent: ${(err as Error).message}`);
      throw new BadGatewayException(
        'The email could not be sent. Try again later, or send the message another way.',
      );
    }
  }

  private async sendWithSmtp(to: string, subject: string, text: string) {
    const env = this.env;
    // Made for each email: a handful a day, and settings changes apply at once
    const smtp: Transporter = createTransport({
      host: env.host,
      port: env.port,
      secure: env.port === 465,
      auth: env.user ? { user: env.user, pass: env.pass } : undefined,
    });
    await smtp.sendMail({
      from: { name: env.fromName, address: env.from },
      to,
      subject,
      text,
    });
  }

  private async sendWithBrevo(to: string, subject: string, text: string) {
    const env = this.env;
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.brevoKey!,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: env.fromName, email: env.from },
        to: [{ email: to }],
        subject,
        textContent: text,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Brevo answered ${res.status}`);
  }
}

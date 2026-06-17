/**
 * Resend email provider abstraction.
 */

import { Resend } from "resend";

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  from?: string;
  replyTo?: string;
}

export class EmailProvider {
  private client: Resend;
  private defaultFrom: string;
  private defaultReplyTo?: string;

  constructor(apiKey: string, from: string, replyTo?: string) {
    this.client = new Resend(apiKey);
    this.defaultFrom = from;
    this.defaultReplyTo = replyTo;
  }

  async send(opts: EmailOptions): Promise<{ id: string }> {
    const { data, error } = await this.client.emails.send({
      from: opts.from || this.defaultFrom,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      replyTo: opts.replyTo || this.defaultReplyTo,
    });

    if (error) {
      throw new Error(`Email send failed: ${error.message}`);
    }

    return { id: data?.id ?? "" };
  }
}

import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { EnvService } from '../config/env.module';
import { maskEmail, type OtpPurpose } from './auth-utils';
import type { DevMessageEntry } from './sms.service';

const DEV_INBOX_LIMIT = 50;

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly devInbox: DevMessageEntry[] = [];
  private resendClient: Resend | null = null;
  private resendClientKey = '';

  constructor(private readonly env: EnvService) {}

  get provider(): string {
    return (this.env.get('EMAIL_PROVIDER') || 'mock').toLowerCase();
  }

  private resolveRawFrom(): string {
    const emailFrom = (this.env.get('EMAIL_FROM') || '').trim();
    if (emailFrom) return emailFrom;
    const legacyFrom = (this.env.get('EMAIL_FROM_ADDRESS') || '').trim();
    if (legacyFrom) return legacyFrom;
    if (this.provider === 'resend' && this.env.get('NODE_ENV') !== 'production') {
      return 'onboarding@resend.dev';
    }
    return '';
  }

  private formatFromHeader(): string {
    const raw = this.resolveRawFrom() || 'no-reply@swipto.local';
    if (raw.includes('<') && raw.includes('>')) {
      return raw;
    }
    const fromName = (this.env.get('EMAIL_FROM_NAME') || 'Swipto').trim();
    return `${fromName} <${raw}>`;
  }

  private getResendClient(): Resend {
    const apiKey = (this.env.get('RESEND_API_KEY') || '').trim();
    if (!apiKey) {
      throw new ServiceUnavailableException('Email delivery service is not configured.');
    }
    if (!this.resendClient || this.resendClientKey !== apiKey) {
      this.resendClient = new Resend(apiKey);
      this.resendClientKey = apiKey;
    }
    return this.resendClient;
  }

  get isConfigured(): boolean {
    const p = this.provider;
    if (p === 'smtp') {
      return Boolean(
        this.env.get('SMTP_HOST') &&
          this.env.get('SMTP_USER') &&
          this.env.get('SMTP_PASSWORD'),
      );
    }
    if (p === 'resend') {
      return Boolean(this.env.get('RESEND_API_KEY') && this.resolveRawFrom());
    }
    return this.env.get('NODE_ENV') !== 'production';
  }

  getDevInbox(): DevMessageEntry[] {
    if (this.env.get('NODE_ENV') === 'production') return [];
    return [...this.devInbox];
  }

  clearDevInbox(): void {
    this.devInbox.length = 0;
  }

  private recordDevMessage(entry: Omit<DevMessageEntry, 'id' | 'createdAt'>): void {
    if (this.env.get('NODE_ENV') === 'production') return;
    this.devInbox.unshift({
      ...entry,
      id: `email_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    });
    if (this.devInbox.length > DEV_INBOX_LIMIT) {
      this.devInbox.length = DEV_INBOX_LIMIT;
    }
  }

  private wrapTemplate(title: string, preheader: string, bodyHtml: string): string {
    const safeTitle = escapeHtml(title);
    const safePreheader = escapeHtml(preheader);
    return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle} — Swipto</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F7F8FA;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#161616;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
      ${safePreheader}
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7F8FA;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background-color:#FFFFFF;border:1px solid #E8E8E8;border-radius:16px;overflow:hidden;">
            <!-- Swipto Brand Header -->
            <tr>
              <td style="background-color:#008749;padding:20px 28px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="background-color:#FFD600;color:#006B39;font-size:18px;font-weight:900;line-height:1;width:36px;height:36px;text-align:center;vertical-align:middle;border-radius:10px;">
                      &#9889;
                    </td>
                    <td style="padding-left:12px;vertical-align:middle;">
                      <div style="font-size:24px;font-weight:800;color:#FFFFFF;letter-spacing:-0.4px;line-height:1.1;">swipto</div>
                      <div style="font-size:11px;font-weight:600;color:#EFFAF3;letter-spacing:0.3px;margin-top:2px;">Freshness delivered in minutes</div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <!-- Body -->
            <tr>
              <td style="padding:32px 28px 24px;">
                <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;font-weight:800;color:#161616;">
                  ${safeTitle}
                </h1>
                ${bodyHtml}
              </td>
            </tr>
            <!-- Security Notice & Footer -->
            <tr>
              <td style="padding:0 28px 28px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #E8E8E8;padding-top:16px;">
                  <tr>
                    <td style="font-size:12px;line-height:1.5;color:#737373;">
                      If you did not request this email, you can safely ignore it. Your account remains secure.<br />
                      <strong style="color:#525252;">Swipto Quick Commerce</strong> &bull; Automated transactional email, please do not reply.
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  }

  private async dispatch(input: {
    to: string;
    subject: string;
    html: string;
    text: string;
    purpose: string;
    otp?: string;
  }): Promise<{ delivered: boolean; provider: string }> {
    const provider = this.provider;
    const isProd = this.env.get('NODE_ENV') === 'production';
    const fromHeader = this.formatFromHeader();
    const masked = maskEmail(input.to);

    if (provider === 'mock') {
      if (isProd) {
        throw new ServiceUnavailableException(
          'Email provider is not configured for production delivery.',
        );
      }
      this.recordDevMessage({
        channel: 'EMAIL',
        to: input.to,
        maskedTo: masked,
        purpose: input.purpose,
        subject: input.subject,
        body: input.text,
        otp: input.otp,
      });
      this.logger.log(`[DEV MOCK EMAIL] Sent "${input.subject}" to ${masked}`);
      return { delivered: true, provider: 'mock' };
    }

    if (provider === 'smtp') {
      const host = this.env.get('SMTP_HOST');
      const user = this.env.get('SMTP_USER');
      const pass = this.env.get('SMTP_PASSWORD');
      if (!host || !user || !pass) {
        throw new ServiceUnavailableException('SMTP credentials are incomplete.');
      }
      try {
        const transporter = nodemailer.createTransport({
          host,
          port: this.env.get('SMTP_PORT') || 587,
          secure: Boolean(this.env.get('SMTP_SECURE')),
          auth: { user, pass },
        });
        await transporter.sendMail({
          from: fromHeader,
          to: input.to,
          subject: input.subject,
          text: input.text,
          html: input.html,
        });
        this.logger.log(`[SMTP] Delivered "${input.purpose}" email to ${masked}`);
        return { delivered: true, provider: 'smtp' };
      } catch (err) {
        this.logger.error(
          `[SMTP] Delivery failed for ${masked}: ${(err as Error)?.name || 'Error'}`,
        );
        throw new ServiceUnavailableException(
          'Unable to send email right now. Please try again shortly.',
        );
      }
    }

    if (provider === 'resend') {
      const rawFrom = this.resolveRawFrom();
      if (!rawFrom) {
        throw new ServiceUnavailableException(
          'Email sender address (EMAIL_FROM) is not configured.',
        );
      }
      const resend = this.getResendClient();
      try {
        const { data, error } = await resend.emails.send({
          from: fromHeader,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          text: input.text,
        });

        if (error) {
          const errName = error.name || 'resend_error';
          const errMsg = error.message || 'Provider rejected email request';
          // Never log API keys; log only masked target and sanitized provider error
          this.logger.error(`[RESEND] Failed (${errName}) for ${masked}: ${errMsg}`);

          if (/only send testing emails to your own email address/i.test(errMsg)) {
            throw new ServiceUnavailableException(
              'EMAIL_FROM is still using Resend\'s sandbox sender (onboarding@resend.dev), which only delivers to your own Resend account email. Set EMAIL_FROM to an address on your verified domain (e.g. no-reply@yourdomain.com).',
            );
          }
          if (/domain is not verified|verify a domain/i.test(errMsg)) {
            throw new ServiceUnavailableException(
              'Sender domain is not verified in Resend. Use onboarding@resend.dev for localhost testing.',
            );
          }
          throw new ServiceUnavailableException(
            'Unable to send email verification code right now. Please try again.',
          );
        }

        if (!data?.id) {
          this.logger.error(`[RESEND] No message id returned for ${masked}`);
          throw new ServiceUnavailableException(
            'Email provider did not confirm delivery. Please try again.',
          );
        }

        this.logger.log(`[RESEND] Delivered "${input.purpose}" email to ${masked} (id: ${data.id})`);
        return { delivered: true, provider: 'resend' };
      } catch (err) {
        if (err instanceof ServiceUnavailableException) throw err;
        this.logger.error(
          `[RESEND] Request error for ${masked}: ${(err as Error)?.name || 'NetworkError'}`,
        );
        throw new ServiceUnavailableException(
          'Unable to reach email delivery service. Please try again shortly.',
        );
      }
    }

    throw new ServiceUnavailableException(`Unsupported email provider: ${provider}`);
  }

  async sendOtp(input: {
    email: string;
    code: string;
    purpose: OtpPurpose;
    expiryMinutes: number;
  }) {
    const titleMap: Record<OtpPurpose, string> = {
      LOGIN: 'Login Verification Code',
      SIGNUP: 'Verify Your New Swipto Account',
      PASSWORD_RESET: 'Password Reset Verification Code',
      VERIFY_EMAIL: 'Verify Your Email Address',
      VERIFY_PHONE: 'Verification Code',
    };
    const introMap: Record<OtpPurpose, string> = {
      LOGIN: 'Use the 6-digit verification code below to log in to your Swipto account.',
      SIGNUP: 'Use the 6-digit verification code below to verify your new Swipto account.',
      PASSWORD_RESET: 'Use the 6-digit verification code below to reset your Swipto password.',
      VERIFY_EMAIL: 'Use the 6-digit verification code below to verify your email address on Swipto.',
      VERIFY_PHONE: 'Use the 6-digit verification code below to continue.',
    };
    const title = titleMap[input.purpose] || 'Verification Code';
    const intro = introMap[input.purpose] || 'Use the 6-digit verification code below.';
    const minutesLabel = input.expiryMinutes === 1 ? '1 minute' : `${input.expiryMinutes} minutes`;
    const safeCode = escapeHtml(input.code);

    const html = this.wrapTemplate(
      title,
      `Your Swipto verification code is ${input.code}. Expires in ${minutesLabel}.`,
      `
        <p style="margin:0 0 20px;font-size:15px;line-height:1.55;color:#525252;">
          ${escapeHtml(intro)}
        </p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;">
          <tr>
            <td align="center" style="background-color:#EFFAF3;border:2px solid #008749;border-radius:14px;padding:22px 16px;">
              <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#006B39;margin-bottom:8px;">
                Your 6-Digit OTP
              </div>
              <div style="font-size:36px;line-height:1.2;font-weight:800;letter-spacing:10px;color:#006B39;font-variant-numeric:tabular-nums;padding-left:10px;">
                ${safeCode}
              </div>
            </td>
          </tr>
        </table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;">
          <tr>
            <td style="background-color:#FFFBE6;border:1px solid #FFE58F;border-radius:10px;padding:12px 14px;font-size:13px;line-height:1.45;color:#525252;">
              <strong style="color:#161616;">&#9203; Expires in ${escapeHtml(minutesLabel)}:</strong>
              This code is valid for single use only and will expire automatically.
            </td>
          </tr>
        </table>
        <p style="margin:0;font-size:13px;line-height:1.5;color:#B91C1C;font-weight:600;">
          Never share your OTP with anyone. Swipto will never call, message, or email you asking for this code.
        </p>
      `,
    );

    const text = `${title} — Swipto\n\n${intro}\n\nYour 6-digit OTP: ${input.code}\nExpires in: ${minutesLabel} (single use only).\n\nSECURITY WARNING: Never share your OTP with anyone. Swipto will never ask for this code.`;

    return this.dispatch({
      to: input.email,
      subject: `${title} — Swipto`,
      html,
      text,
      purpose: input.purpose,
      otp: input.code,
    });
  }

  async sendPasswordChanged(email: string, name: string) {
    const firstName = escapeHtml((name || 'Customer').trim().split(/\s+/)[0]);
    const timestamp = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const html = this.wrapTemplate(
      'Password Reset Confirmation',
      'Your Swipto account password was just updated.',
      `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#525252;">
          Hi <strong style="color:#161616;">${firstName}</strong>, your Swipto account password was successfully updated on <strong style="color:#161616;">${escapeHtml(timestamp)} IST</strong>.
        </p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;">
          <tr>
            <td style="background-color:#EFFAF3;border:1px solid #C6EAD6;border-radius:10px;padding:12px 14px;font-size:13px;line-height:1.5;color:#006B39;">
              For your security, existing active sessions have been signed out. Please log in with your new password.
            </td>
          </tr>
        </table>
        <p style="margin:0;font-size:13px;line-height:1.5;color:#B91C1C;font-weight:600;">
          If you did not make this change, please contact Swipto Support immediately and reset your password.
        </p>
      `,
    );
    return this.dispatch({
      to: email,
      subject: 'Your Swipto password was changed',
      html,
      text: `Hi ${name || 'Customer'}, your Swipto password was updated on ${timestamp} IST. Existing active sessions were signed out. If this wasn't you, contact Swipto Support immediately.`,
      purpose: 'PASSWORD_CHANGED',
    });
  }

  async sendWelcome(email: string, name: string) {
    const firstName = escapeHtml((name || 'Customer').trim().split(/\s+/)[0]);
    const html = this.wrapTemplate(
      `Welcome to Swipto, ${firstName}!`,
      'Your Swipto account is ready for fast grocery delivery.',
      `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#525252;">
          Hi <strong style="color:#161616;">${firstName}</strong>, thank you for creating your Swipto account!
        </p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#525252;">
          Fresh groceries, rice &amp; grains, cooking essentials, snacks, and daily staples are now just minutes away from your doorstep.
        </p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px;">
          <tr>
            <td style="background-color:#EFFAF3;border-radius:12px;padding:14px 16px;font-size:13px;line-height:1.6;color:#006B39;">
              &#10003; <strong>Fast Delivery</strong> to your doorstep<br />
              &#10003; <strong>299+ Grocery Essentials</strong> across 12 categories<br />
              &#10003; <strong>Easy OTP &amp; Password Login</strong> anytime
            </td>
          </tr>
        </table>
      `,
    );
    return this.dispatch({
      to: email,
      subject: 'Welcome to Swipto!',
      html,
      text: `Hi ${name || 'Customer'}, welcome to Swipto! Your account is ready for fresh groceries and daily essentials delivered in minutes.`,
      purpose: 'WELCOME',
    });
  }

  async sendTestEmail(email: string) {
    const html = this.wrapTemplate(
      'Swipto Email Test',
      'Your Swipto Resend transactional email configuration is working.',
      `<p style="margin:0;font-size:14px;line-height:1.55;color:#525252;">Your Swipto transactional email configuration (<strong style="color:#006B39;">${escapeHtml(this.provider)}</strong>) is working properly.</p>`,
    );
    return this.dispatch({
      to: email,
      subject: 'Swipto Email Configuration Test',
      html,
      text: `Your Swipto transactional email configuration (${this.provider}) is working properly.`,
      purpose: 'TEST',
    });
  }
}

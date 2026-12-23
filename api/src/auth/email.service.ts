import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { EnvService } from '../config/env.module';
import { maskEmail, type OtpPurpose } from './auth-utils';
import type { DevMessageEntry } from './sms.service';

const DEV_INBOX_LIMIT = 50;

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly devInbox: DevMessageEntry[] = [];

  constructor(private readonly env: EnvService) {}

  get provider(): string {
    return this.env.get('EMAIL_PROVIDER') || 'mock';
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
      return Boolean(this.env.get('RESEND_API_KEY') && this.env.get('EMAIL_FROM_ADDRESS'));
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

  private wrapTemplate(title: string, bodyHtml: string): string {
    return `
      <div style="background:#F7F8FA;padding:24px;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#161616;">
        <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E8E8E8;border-radius:16px;overflow:hidden;">
          <div style="background:#EFFAF3;padding:20px 24px;border-bottom:1px solid #E8E8E8;display:flex;align-items:center;">
            <span style="display:inline-block;background:#008749;color:#FFD600;font-weight:800;border-radius:8px;padding:6px 10px;margin-right:10px;font-size:15px;">⚡</span>
            <span style="font-size:22px;font-weight:800;color:#006B39;letter-spacing:-0.3px;">swipto</span>
          </div>
          <div style="padding:28px 24px;">
            <h1 style="margin:0 0 12px;font-size:22px;color:#161616;">${title}</h1>
            ${bodyHtml}
            <hr style="border:none;border-top:1px solid #E8E8E8;margin:24px 0 16px;" />
            <p style="margin:0;font-size:12px;color:#737373;">
              If you did not request this email, you can safely ignore it. Never share your verification code with anyone.
            </p>
          </div>
        </div>
      </div>
    `;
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
    const fromName = this.env.get('EMAIL_FROM_NAME') || 'Swipto';
    const fromAddr = this.env.get('EMAIL_FROM_ADDRESS') || 'no-reply@swipto.local';

    if (provider === 'mock') {
      if (isProd) {
        throw new ServiceUnavailableException(
          'Email provider is not configured for production delivery.',
        );
      }
      this.recordDevMessage({
        channel: 'EMAIL',
        to: input.to,
        maskedTo: maskEmail(input.to),
        purpose: input.purpose,
        subject: input.subject,
        body: input.text,
        otp: input.otp,
      });
      this.logger.log(`[DEV MOCK EMAIL] Sent "${input.subject}" to ${maskEmail(input.to)}`);
      return { delivered: true, provider: 'mock' };
    }

    if (provider === 'smtp') {
      const host = this.env.get('SMTP_HOST');
      const user = this.env.get('SMTP_USER');
      const pass = this.env.get('SMTP_PASSWORD');
      if (!host || !user || !pass) {
        throw new ServiceUnavailableException('SMTP credentials are incomplete.');
      }
      const transporter = nodemailer.createTransport({
        host,
        port: this.env.get('SMTP_PORT') || 587,
        secure: Boolean(this.env.get('SMTP_SECURE')),
        auth: { user, pass },
      });
      await transporter.sendMail({
        from: `"${fromName}" <${fromAddr}>`,
        to: input.to,
        subject: input.subject,
        text: input.text,
        html: input.html,
      });
      return { delivered: true, provider: 'smtp' };
    }

    if (provider === 'resend') {
      const apiKey = this.env.get('RESEND_API_KEY');
      if (!apiKey || !this.env.get('EMAIL_FROM_ADDRESS')) {
        throw new ServiceUnavailableException('Resend API credentials are incomplete.');
      }
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${fromName} <${fromAddr}>`,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          text: input.text,
        }),
      });
      if (!resp.ok) {
        this.logger.error(`Resend email failed (${resp.status}) for ${maskEmail(input.to)}`);
        throw new ServiceUnavailableException('Unable to deliver email verification code.');
      }
      return { delivered: true, provider: 'resend' };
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
    const title = titleMap[input.purpose] || 'Verification Code';
    const html = this.wrapTemplate(
      title,
      `
        <p style="margin:0 0 16px;font-size:14px;color:#525252;">Use the 6-digit verification code below. This code expires in <strong>${input.expiryMinutes} minutes</strong>.</p>
        <div style="background:#EFFAF3;border:2px solid #008749;border-radius:12px;padding:18px;text-align:center;font-size:32px;font-weight:800;letter-spacing:8px;color:#006B39;">
          ${input.code}
        </div>
      `,
    );
    const text = `${title}: Your Swipto verification code is ${input.code}. Valid for ${input.expiryMinutes} minutes.`;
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
    const html = this.wrapTemplate(
      'Password Changed Successfully',
      `<p style="margin:0;font-size:14px;color:#525252;">Hi ${name}, your Swipto account password was just updated. Existing sessions were signed out for your security. If this wasn't you, please contact Swipto Support immediately.</p>`,
    );
    return this.dispatch({
      to: email,
      subject: 'Your Swipto password was changed',
      html,
      text: `Hi ${name}, your Swipto password was changed. Existing sessions were signed out.`,
      purpose: 'PASSWORD_CHANGED',
    });
  }

  async sendWelcome(email: string, name: string) {
    const html = this.wrapTemplate(
      'Welcome to Swipto!',
      `<p style="margin:0;font-size:14px;color:#525252;">Hi ${name}, your Swipto account is verified and ready. Enjoy fresh groceries and daily essentials delivered in minutes.</p>`,
    );
    return this.dispatch({
      to: email,
      subject: 'Welcome to Swipto!',
      html,
      text: `Hi ${name}, welcome to Swipto! Your account is ready.`,
      purpose: 'WELCOME',
    });
  }

  async sendTestEmail(email: string) {
    const html = this.wrapTemplate(
      'Swipto Email Test',
      `<p style="margin:0;font-size:14px;color:#525252;">Your Swipto transactional email configuration is working properly.</p>`,
    );
    return this.dispatch({
      to: email,
      subject: 'Swipto Email Configuration Test',
      html,
      text: 'Your Swipto transactional email configuration is working properly.',
      purpose: 'TEST',
    });
  }
}

import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { EnvService } from '../config/env.module';
import type { OtpPurpose } from './auth-utils';
import { maskPhone } from './auth-utils';

export interface DevMessageEntry {
  id: string;
  channel: 'SMS' | 'EMAIL';
  to: string;
  maskedTo: string;
  purpose: string;
  subject?: string;
  body: string;
  otp?: string;
  createdAt: string;
}

const DEV_INBOX_LIMIT = 50;

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private readonly devInbox: DevMessageEntry[] = [];

  constructor(private readonly env: EnvService) {}

  get provider(): string {
    return this.env.get('SMS_PROVIDER') || 'mock';
  }

  get isConfigured(): boolean {
    const p = this.provider;
    if (p === 'msg91') return Boolean(this.env.get('SMS_API_KEY'));
    if (p === '2factor') return Boolean(this.env.get('SMS_API_KEY'));
    if (p === 'twilio') {
      return Boolean(
        this.env.get('SMS_TWILIO_ACCOUNT_SID') &&
          this.env.get('SMS_TWILIO_AUTH_TOKEN') &&
          this.env.get('SMS_TWILIO_FROM'),
      );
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
      id: `sms_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    });
    if (this.devInbox.length > DEV_INBOX_LIMIT) {
      this.devInbox.length = DEV_INBOX_LIMIT;
    }
  }

  private templateIdForPurpose(purpose: OtpPurpose): string {
    if (purpose === 'SIGNUP') return this.env.get('SMS_SIGNUP_TEMPLATE_ID') || '';
    if (purpose === 'PASSWORD_RESET') return this.env.get('SMS_RESET_TEMPLATE_ID') || '';
    return this.env.get('SMS_LOGIN_TEMPLATE_ID') || '';
  }

  async sendOtp(input: {
    phone: string;
    code: string;
    purpose: OtpPurpose;
    expiryMinutes: number;
  }): Promise<{ delivered: boolean; provider: string }> {
    const provider = this.provider;
    const isProd = this.env.get('NODE_ENV') === 'production';
    const message = `Your Swipto verification code is ${input.code}. Valid for ${input.expiryMinutes} minutes. Do not share this code.`;

    if (provider === 'mock') {
      if (isProd) {
        throw new ServiceUnavailableException(
          'SMS provider is not configured for production delivery.',
        );
      }
      this.recordDevMessage({
        channel: 'SMS',
        to: input.phone,
        maskedTo: maskPhone(input.phone),
        purpose: input.purpose,
        body: message,
        otp: input.code,
      });
      this.logger.log(`[DEV MOCK SMS] Sent ${input.purpose} challenge to ${maskPhone(input.phone)}`);
      return { delivered: true, provider: 'mock' };
    }

    if (provider === 'msg91') {
      const apiKey = this.env.get('SMS_API_KEY');
      const templateId = this.templateIdForPurpose(input.purpose);
      if (!apiKey || !templateId) {
        throw new ServiceUnavailableException('MSG91 SMS credentials or template ID missing.');
      }
      const mobileDigits = input.phone.replace(/\D/g, '');
      const resp = await fetch(
        `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(templateId)}&mobile=${encodeURIComponent(mobileDigits)}&otp=${encodeURIComponent(input.code)}`,
        {
          method: 'POST',
          headers: { authkey: apiKey, 'Content-Type': 'application/json' },
        },
      );
      if (!resp.ok) {
        this.logger.error(`MSG91 delivery failed (${resp.status}) for ${maskPhone(input.phone)}`);
        throw new ServiceUnavailableException('Unable to deliver SMS verification code.');
      }
      return { delivered: true, provider: 'msg91' };
    }

    if (provider === '2factor') {
      const apiKey = this.env.get('SMS_API_KEY');
      if (!apiKey) {
        throw new ServiceUnavailableException('2Factor SMS API key is missing.');
      }
      const templateName = this.templateIdForPurpose(input.purpose);
      const mobileDigits = input.phone.replace(/\D/g, '');
      const path = templateName
        ? `https://2factor.in/API/V1/${encodeURIComponent(apiKey)}/SMS/${encodeURIComponent(mobileDigits)}/${encodeURIComponent(input.code)}/${encodeURIComponent(templateName)}`
        : `https://2factor.in/API/V1/${encodeURIComponent(apiKey)}/SMS/${encodeURIComponent(mobileDigits)}/${encodeURIComponent(input.code)}`;
      const resp = await fetch(path);
      if (!resp.ok) {
        this.logger.error(`2Factor delivery failed (${resp.status}) for ${maskPhone(input.phone)}`);
        throw new ServiceUnavailableException('Unable to deliver SMS verification code.');
      }
      return { delivered: true, provider: '2factor' };
    }

    if (provider === 'twilio') {
      const sid = this.env.get('SMS_TWILIO_ACCOUNT_SID');
      const token = this.env.get('SMS_TWILIO_AUTH_TOKEN');
      const from = this.env.get('SMS_TWILIO_FROM');
      if (!sid || !token || !from) {
        throw new ServiceUnavailableException('Twilio SMS credentials are incomplete.');
      }
      const auth = Buffer.from(`${sid}:${token}`).toString('base64');
      const body = new URLSearchParams({ To: input.phone, From: from, Body: message });
      const resp = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: body.toString(),
        },
      );
      if (!resp.ok) {
        this.logger.error(`Twilio delivery failed (${resp.status}) for ${maskPhone(input.phone)}`);
        throw new ServiceUnavailableException('Unable to deliver SMS verification code.');
      }
      return { delivered: true, provider: 'twilio' };
    }

    throw new ServiceUnavailableException(`Unsupported SMS provider: ${provider}`);
  }

  async sendTestSms(phone: string): Promise<{ delivered: boolean; provider: string }> {
    return this.sendOtp({
      phone,
      code: 'TEST00',
      purpose: 'LOGIN',
      expiryMinutes: 5,
    });
  }
}

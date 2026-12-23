import * as crypto from 'node:crypto';

export type OtpPurpose = 'LOGIN' | 'SIGNUP' | 'PASSWORD_RESET' | 'VERIFY_EMAIL' | 'VERIFY_PHONE';
export type ContactType = 'PHONE' | 'EMAIL';

/**
 * Normalizes Indian 10-digit mobile numbers or +91 numbers into consistent E.164 format (+91XXXXXXXXXX).
 */
export function normalizeIndianPhone(input: string): string | null {
  const digits = String(input || '').replace(/\D/g, '');
  let core = digits;
  if (digits.length === 12 && digits.startsWith('91')) {
    core = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    core = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(core)) return null;
  return `+91${core}`;
}

export function normalizeEmail(input: string): string | null {
  const trimmed = String(input || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return trimmed;
}

export function normalizeContact(
  input: string,
  hint?: 'mobile' | 'email' | 'PHONE' | 'EMAIL',
): { contactType: ContactType; contact: string } | null {
  const raw = String(input || '').trim();
  if (hint === 'email' || hint === 'EMAIL' || raw.includes('@')) {
    const email = normalizeEmail(raw);
    return email ? { contactType: 'EMAIL', contact: email } : null;
  }
  const phone = normalizeIndianPhone(raw);
  return phone ? { contactType: 'PHONE', contact: phone } : null;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const core = digits.length >= 10 ? digits.slice(-10) : digits.padEnd(10, 'X');
  return `+91 ${core.slice(0, 2)}XXX XX${core.slice(7, 10)}`;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export function maskContact(contactType: ContactType, contact: string): string {
  return contactType === 'EMAIL' ? maskEmail(contact) : maskPhone(contact);
}

/** Cryptographically secure 6-digit numeric OTP (never hardcoded like 123456). */
export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(code: string, secret: string, contact: string, purpose: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${purpose}:${contact}:${code}`)
    .digest('hex');
}

export function safeCompareHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    if (ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function validatePasswordPolicy(password: string): { valid: boolean; message?: string } {
  if (!password || password.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return { valid: false, message: 'Password must include both a letter and a number.' };
  }
  return { valid: true };
}

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'node:crypto';
import { UserRole } from '../shared/database';
import { USER_ROLES } from '../shared/constants';
import { PrismaService } from '../prisma/prisma.module';
import { EnvService } from '../config/env.module';
import { serializeUser } from '../common/serializers';
import type { AuthSessionDto, AuthSettingsDto, AuthTokensDto, UserDto } from '../shared/types';
import { SmsService } from './sms.service';
import { EmailService } from './email.service';
import {
  generateOtpCode,
  hashOtp,
  maskContact,
  normalizeContact,
  normalizeEmail,
  normalizeIndianPhone,
  safeCompareHex,
  sha256Hex,
  validatePasswordPolicy,
  type ContactType,
  type OtpPurpose,
} from './auth-utils';

const SHORT_SESSION_MS = 24 * 60 * 60 * 1000; // 1 day (Remember Me unchecked)
const LONG_SESSION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days (Remember Me checked)
const DEFAULT_SESSION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days (legacy default)
const ACTION_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly envService: EnvService,
    private readonly smsService: SmsService,
    private readonly emailService: EmailService,
  ) {}

  private get otpSecret(): string {
    return this.envService.get('OTP_HMAC_SECRET') || this.envService.get('JWT_SECRET');
  }

  private hashToken(token: string): string {
    return sha256Hex(token);
  }

  private async logSecurityEvent(input: {
    userId?: string | null;
    eventType: string;
    contactType?: string | null;
    maskedTarget?: string | null;
    success?: boolean;
    reason?: string | null;
    meta?: RequestMeta;
  }) {
    try {
      await this.prisma.authSecurityEvent?.create?.({
        data: {
          userId: input.userId ?? null,
          eventType: input.eventType,
          contactType: input.contactType ?? null,
          maskedTarget: input.maskedTarget ?? null,
          ipAddress: input.meta?.ipAddress ?? null,
          userAgent: input.meta?.userAgent?.slice(0, 240) ?? null,
          success: input.success ?? true,
          reason: input.reason ?? null,
        },
      });
    } catch {
      // Never block auth flow on telemetry write
    }
  }

  // ---- Auth Settings ----

  async getOrCreateAuthSettings(): Promise<AuthSettingsDto> {
    let row = await this.prisma.authSettings?.findUnique?.({ where: { key: 'default' } });
    if (!row && this.prisma.authSettings?.create) {
      row = await this.prisma.authSettings.create({ data: { key: 'default' } });
    }
    const envEmailOtpEnabled = this.envService.get('ENABLE_EMAIL_OTP');
    const emailOtpFlag =
      envEmailOtpEnabled === false ? false : (row?.enableEmailOtp ?? true);

    return {
      enableMobileOtp: row?.enableMobileOtp ?? true,
      enableEmailOtp: emailOtpFlag,
      enableMobilePassword: row?.enableMobilePassword ?? true,
      enableEmailPassword: row?.enableEmailPassword ?? true,
      enableRegistration: row?.enableRegistration ?? true,
      allowOptionalPassword: row?.allowOptionalPassword ?? true,
      enableGuestBrowsing: row?.enableGuestBrowsing ?? true,
      requireVerifiedMobileCheckout: row?.requireVerifiedMobileCheckout ?? false,
      otpExpirySeconds: row?.otpExpirySeconds ?? 300,
      otpResendCooldownSeconds: row?.otpResendCooldownSeconds ?? 30,
      otpMaxAttempts: row?.otpMaxAttempts ?? 5,
      otpRateLimitPerWindow: row?.otpRateLimitPerWindow ?? 5,
      smsProvider: this.smsService?.provider ?? row?.smsProvider ?? 'mock',
      smsSenderId: row?.smsSenderId ?? (this.envService.get('SMS_SENDER_ID') || null),
      smsLoginTemplateId:
        row?.smsLoginTemplateId ?? (this.envService.get('SMS_LOGIN_TEMPLATE_ID') || null),
      smsSignupTemplateId:
        row?.smsSignupTemplateId ?? (this.envService.get('SMS_SIGNUP_TEMPLATE_ID') || null),
      smsResetTemplateId:
        row?.smsResetTemplateId ?? (this.envService.get('SMS_RESET_TEMPLATE_ID') || null),
      smsConfigured: this.smsService?.isConfigured ?? false,
      emailProvider: this.emailService?.provider ?? row?.emailProvider ?? 'mock',
      emailFromName: row?.emailFromName ?? (this.envService.get('EMAIL_FROM_NAME') || 'Swipto'),
      emailFromAddress:
        row?.emailFromAddress ??
        (this.envService.get('EMAIL_FROM') ||
          this.envService.get('EMAIL_FROM_ADDRESS') ||
          null),
      emailConfigured: this.emailService?.isConfigured ?? false,
    };
  }

  async getPublicAuthConfig() {
    const s = await this.getOrCreateAuthSettings();
    return {
      enableMobileOtp: s.enableMobileOtp,
      enableEmailOtp: s.enableEmailOtp,
      enableMobilePassword: s.enableMobilePassword,
      enableEmailPassword: s.enableEmailPassword,
      enableRegistration: s.enableRegistration,
      allowOptionalPassword: s.allowOptionalPassword,
      enableGuestBrowsing: s.enableGuestBrowsing,
      requireVerifiedMobileCheckout: s.requireVerifiedMobileCheckout,
      otpExpirySeconds: s.otpExpirySeconds,
      otpResendCooldownSeconds: s.otpResendCooldownSeconds,
    };
  }

  async updateAuthSettings(patch: Partial<AuthSettingsDto>): Promise<AuthSettingsDto> {
    const cur = await this.getOrCreateAuthSettings();
    const next = {
      enableMobileOtp: patch.enableMobileOtp ?? cur.enableMobileOtp,
      enableEmailOtp: patch.enableEmailOtp ?? cur.enableEmailOtp,
      enableMobilePassword: patch.enableMobilePassword ?? cur.enableMobilePassword,
      enableEmailPassword: patch.enableEmailPassword ?? cur.enableEmailPassword,
    };
    if (
      !next.enableMobileOtp &&
      !next.enableEmailOtp &&
      !next.enableMobilePassword &&
      !next.enableEmailPassword
    ) {
      throw new BadRequestException(
        'Cannot disable all customer login methods. At least one login method must stay enabled.',
      );
    }

    const expiry = patch.otpExpirySeconds ?? cur.otpExpirySeconds;
    const cooldown = patch.otpResendCooldownSeconds ?? cur.otpResendCooldownSeconds;
    const maxAttempts = patch.otpMaxAttempts ?? cur.otpMaxAttempts;
    const rateLimit = patch.otpRateLimitPerWindow ?? cur.otpRateLimitPerWindow;

    await this.prisma.authSettings.upsert({
      where: { key: 'default' },
      create: { key: 'default', ...next },
      update: {
        ...next,
        ...(patch.enableRegistration !== undefined
          ? { enableRegistration: patch.enableRegistration }
          : {}),
        ...(patch.allowOptionalPassword !== undefined
          ? { allowOptionalPassword: patch.allowOptionalPassword }
          : {}),
        ...(patch.enableGuestBrowsing !== undefined
          ? { enableGuestBrowsing: patch.enableGuestBrowsing }
          : {}),
        ...(patch.requireVerifiedMobileCheckout !== undefined
          ? { requireVerifiedMobileCheckout: patch.requireVerifiedMobileCheckout }
          : {}),
        otpExpirySeconds: Math.min(900, Math.max(60, expiry)),
        otpResendCooldownSeconds: Math.min(180, Math.max(15, cooldown)),
        otpMaxAttempts: Math.min(10, Math.max(3, maxAttempts)),
        otpRateLimitPerWindow: Math.min(20, Math.max(2, rateLimit)),
        ...(patch.smsSenderId !== undefined ? { smsSenderId: patch.smsSenderId || null } : {}),
        ...(patch.smsLoginTemplateId !== undefined
          ? { smsLoginTemplateId: patch.smsLoginTemplateId || null }
          : {}),
        ...(patch.smsSignupTemplateId !== undefined
          ? { smsSignupTemplateId: patch.smsSignupTemplateId || null }
          : {}),
        ...(patch.smsResetTemplateId !== undefined
          ? { smsResetTemplateId: patch.smsResetTemplateId || null }
          : {}),
        ...(patch.emailFromName !== undefined ? { emailFromName: patch.emailFromName } : {}),
        ...(patch.emailFromAddress !== undefined
          ? { emailFromAddress: patch.emailFromAddress || null }
          : {}),
      },
    });
    return this.getOrCreateAuthSettings();
  }

  // ---- Token & Session Issuance ----

  private async issueTokensForUser(
    userId: string,
    email: string | null,
    role: string,
    options?: { rememberMe?: boolean; meta?: RequestMeta },
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    refreshMaxAgeMs: number;
  }> {
    const payload = { sub: userId, email, role };
    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.envService.get('JWT_SECRET'),
      expiresIn: this.envService.get('JWT_ACCESS_EXPIRES_IN') as JwtSignOptions['expiresIn'],
    });
    const rememberMe = options?.rememberMe;
    const refreshMaxAgeMs =
      rememberMe === undefined
        ? DEFAULT_SESSION_MS
        : rememberMe
          ? LONG_SESSION_MS
          : SHORT_SESSION_MS;
    const refreshExpiresIn =
      rememberMe === undefined
        ? (this.envService.get('JWT_REFRESH_EXPIRES_IN') as JwtSignOptions['expiresIn'])
        : rememberMe
          ? '30d'
          : '1d';

    const refreshToken = await this.jwtService.signAsync(
      { ...payload, jti: crypto.randomUUID() },
      {
        secret: this.envService.get('JWT_REFRESH_SECRET'),
        expiresIn: refreshExpiresIn,
      },
    );

    const expiresAt = new Date(Date.now() + refreshMaxAgeMs);
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: this.hashToken(refreshToken),
        rememberMe: rememberMe ?? true,
        userAgent: options?.meta?.userAgent?.slice(0, 240) ?? null,
        ipAddress: options?.meta?.ipAddress ?? null,
        lastUsedAt: new Date(),
        expiresAt,
      },
    });

    await this.prisma.user
      .update?.({
        where: { id: userId },
        data: { lastLoginAt: new Date() },
      })
      ?.catch?.(() => {});

    return { accessToken, refreshToken, refreshMaxAgeMs };
  }

  private async createActionToken(input: {
    purpose: 'SIGNUP_COMPLETE' | 'PASSWORD_RESET';
    contactType: ContactType;
    contact: string;
    userId?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<string> {
    const raw = crypto.randomBytes(32).toString('hex');
    await this.prisma.authActionToken.create({
      data: {
        tokenHash: sha256Hex(raw),
        purpose: input.purpose,
        contactType: input.contactType,
        contact: input.contact,
        userId: input.userId ?? null,
        expiresAt: new Date(Date.now() + ACTION_TOKEN_TTL_MS),
        metadata: (input.metadata ?? null) as never,
      },
    });
    return raw;
  }

  private async findUserByContact(contactType: ContactType, contact: string) {
    if (contactType === 'EMAIL') {
      return this.prisma.user.findUnique({
        where: { email: contact },
        include: { addresses: true, wishlistItems: true, deliveryProfile: true },
      });
    }
    // Check both +91XXXXXXXXXX and legacy raw 10-digit formats seamlessly
    const digits10 = contact.replace(/^\+91/, '');
    return this.prisma.user.findFirst({
      where: {
        OR: [{ phone: contact }, { phone: digits10 }],
      },
      include: { addresses: true, wishlistItems: true, deliveryProfile: true },
    });
  }

  // ---- Legacy + Unified Registration ----

  async registerDirectCustomer(
    input: {
      name: string;
      phone: string;
      email?: string | null;
      password: string;
      marketingConsent?: boolean;
    },
    meta?: RequestMeta,
  ): Promise<AuthTokensDto & { refreshMaxAgeMs: number }> {
    const cfg = await this.getOrCreateAuthSettings();
    if (!cfg.enableRegistration) {
      throw new ForbiddenException('New customer registration is currently disabled.');
    }

    const normPhone = normalizeIndianPhone(input.phone);
    if (!normPhone) {
      throw new BadRequestException('Please enter a valid 10-digit Indian mobile number.');
    }

    const rawEmail = input.email?.trim() || '';
    const normEmail = rawEmail ? normalizeEmail(rawEmail) : null;
    if (rawEmail && !normEmail) {
      throw new BadRequestException('Please enter a valid email address.');
    }

    const pwdCheck = validatePasswordPolicy(input.password);
    if (!pwdCheck.valid) {
      throw new BadRequestException(pwdCheck.message || 'Password does not meet security requirements.');
    }

    const digits10 = normPhone.replace(/^\+91/, '');
    const orClauses: Array<{ email?: string; phone?: string }> = [
      { phone: normPhone },
      { phone: digits10 },
    ];
    if (normEmail) {
      orClauses.push({ email: normEmail });
    }
    const existing = await this.prisma.user.findFirst({ where: { OR: orClauses } });
    if (existing) {
      if (normEmail && existing.email === normEmail) {
        throw new ConflictException('An account with this email address already exists. Please login.');
      }
      throw new ConflictException('An account with this mobile number already exists. Please login.');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const consent = Boolean(input.marketingConsent);

    const user = await this.prisma.user.create({
      data: {
        name: input.name.trim(),
        phone: normPhone,
        email: normEmail,
        passwordHash,
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
        passwordChangedAt: new Date(),
        marketingConsentAt: consent ? new Date() : null,
        role: UserRole.CUSTOMER,
        preferences: {
          create: {
            promoOffers: consent,
            whatsappEnabled: consent,
            emailEnabled: consent,
          },
        },
      },
      include: {
        addresses: true,
        wishlistItems: true,
        deliveryProfile: true,
      },
    });

    if (normEmail) {
      void this.emailService.sendWelcome(normEmail, user.name).catch(() => {});
    }

    await this.logSecurityEvent({
      userId: user.id,
      eventType: 'SIGNUP_DIRECT',
      contactType: 'PHONE',
      maskedTarget: maskContact('PHONE', normPhone),
      success: true,
      meta,
    });

    const tokens = await this.issueTokensForUser(user.id, user.email, user.role, {
      rememberMe: true,
      meta,
    });
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      refreshMaxAgeMs: tokens.refreshMaxAgeMs,
      user: serializeUser(user),
      isNewUser: true,
    };
  }

  async registerCustomer(input: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }): Promise<AuthTokensDto> {
    const normEmail = normalizeEmail(input.email);
    const normPhone = normalizeIndianPhone(input.phone) ?? input.phone.trim();
    if (!normEmail) throw new BadRequestException('Invalid email address');

    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email: normEmail }, { phone: normPhone }, { phone: input.phone.trim() }] },
    });
    if (existing) {
      throw new ConflictException('User already exists with this email or phone');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);

    // Public registration strictly enforces CUSTOMER role (prevents privilege escalation)
    const user = await this.prisma.user.create({
      data: {
        name: input.name.trim(),
        email: normEmail,
        phone: normPhone,
        passwordHash,
        role: UserRole.CUSTOMER,
      },
      include: {
        addresses: true,
        wishlistItems: true,
        deliveryProfile: true,
      },
    });

    const tokens = await this.issueTokensForUser(user.id, user.email, user.role);
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: serializeUser(user),
      isNewUser: true,
    };
  }

  // ---- Password Login (Email OR Mobile + Password, preserves Admin & Delivery Partner!) ----

  async login(
    input: {
      email?: string;
      phone?: string;
      identifier?: string;
      password: string;
      role?: string;
      rememberMe?: boolean;
    },
    meta?: RequestMeta,
  ): Promise<AuthTokensDto & { refreshMaxAgeMs?: number }> {
    const rawIdentifier = (input.identifier || input.email || input.phone || '').trim();
    if (!rawIdentifier || !input.password) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const normalized = normalizeContact(rawIdentifier);
    let user = null;

    if (normalized) {
      user = await this.findUserByContact(normalized.contactType, normalized.contact);
    } else if (rawIdentifier.includes('@')) {
      user = await this.prisma.user.findUnique({
        where: { email: rawIdentifier.toLowerCase() },
        include: { addresses: true, wishlistItems: true, deliveryProfile: true },
      });
    } else {
      user = await this.prisma.user.findFirst({
        where: { phone: rawIdentifier },
        include: { addresses: true, wishlistItems: true, deliveryProfile: true },
      });
    }

    if (!user || !user.isActive) {
      await this.logSecurityEvent({
        eventType: 'LOGIN_PASSWORD_FAILED',
        contactType: normalized?.contactType ?? null,
        maskedTarget: normalized ? maskContact(normalized.contactType, normalized.contact) : null,
        success: false,
        reason: user && !user.isActive ? 'ACCOUNT_SUSPENDED' : 'USER_NOT_FOUND',
        meta,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    if (input.role && user.role !== input.role) {
      throw new UnauthorizedException('Invalid credentials or role');
    }

    // Check admin-configured password login flags for CUSTOMERS only
    if (user.role === UserRole.CUSTOMER) {
      const settings = await this.getOrCreateAuthSettings();
      if (normalized?.contactType === 'PHONE' && !settings.enableMobilePassword) {
        throw new BadRequestException('Mobile password login is currently disabled. Please use OTP.');
      }
      if (normalized?.contactType === 'EMAIL' && !settings.enableEmailPassword) {
        throw new BadRequestException('Email password login is currently disabled. Please use OTP.');
      }
    }

    if (!user.passwordHash) {
      // Customer registered passwordlessly — guide generically without leaking account state externally
      throw new UnauthorizedException(
        'Password login is unavailable for this account. Please login with OTP or reset your password.',
      );
    }

    const isMatch = await bcrypt.compare(input.password, user.passwordHash);
    if (!isMatch) {
      await this.logSecurityEvent({
        userId: user.id,
        eventType: 'LOGIN_PASSWORD_FAILED',
        contactType: normalized?.contactType ?? null,
        maskedTarget: normalized ? maskContact(normalized.contactType, normalized.contact) : null,
        success: false,
        reason: 'WRONG_PASSWORD',
        meta,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    const tokens = await this.issueTokensForUser(user.id, user.email, user.role, {
      rememberMe: input.rememberMe,
      meta,
    });
    await this.logSecurityEvent({
      userId: user.id,
      eventType: 'LOGIN_PASSWORD_SUCCESS',
      contactType: normalized?.contactType ?? null,
      maskedTarget: normalized ? maskContact(normalized.contactType, normalized.contact) : null,
      success: true,
      meta,
    });
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      refreshMaxAgeMs: tokens.refreshMaxAgeMs,
      user: serializeUser(user),
    };
  }

  // ---- OTP Request / Resend / Verify (Unified Engine) ----

  async requestOtp(input: {
    identifier: string;
    contactType?: 'mobile' | 'email' | 'PHONE' | 'EMAIL';
    purpose: OtpPurpose;
    userId?: string | null;
    meta?: RequestMeta;
  }): Promise<{
    success: true;
    message: string;
    maskedContact: string;
    contactType: ContactType;
    expiresInSeconds: number;
    resendCooldownSeconds: number;
  }> {
    const parsed = normalizeContact(input.identifier, input.contactType);
    if (!parsed) {
      throw new BadRequestException(
        input.contactType === 'email' || input.contactType === 'EMAIL'
          ? 'Please enter a valid email address.'
          : 'Please enter a valid 10-digit Indian mobile number.',
      );
    }

    const settings = await this.getOrCreateAuthSettings();

    // Enforce admin toggles
    if (input.purpose === 'LOGIN') {
      if (parsed.contactType === 'PHONE' && !settings.enableMobileOtp) {
        throw new BadRequestException('Mobile OTP login is currently disabled.');
      }
      if (parsed.contactType === 'EMAIL' && !settings.enableEmailOtp) {
        throw new BadRequestException('Email OTP login is currently disabled.');
      }
    }
    if (input.purpose === 'SIGNUP' && !settings.enableRegistration) {
      throw new BadRequestException('New customer registration is currently paused.');
    }

    // Check cooldown on most recent active challenge
    const now = new Date();
    const lastChallenge = await this.prisma.otpChallenge.findFirst({
      where: {
        contact: parsed.contact,
        purpose: input.purpose,
        consumedAt: null,
        invalidatedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (lastChallenge && lastChallenge.resendAvailableAt > now) {
      const waitSec = Math.ceil((lastChallenge.resendAvailableAt.getTime() - now.getTime()) / 1000);
      throw new HttpException(
        `Please wait ${waitSec}s before requesting another OTP.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Rate limit per contact + purpose within 15m window
    const recentCount = await this.prisma.otpChallenge.count({
      where: {
        contact: parsed.contact,
        purpose: input.purpose,
        createdAt: { gte: new Date(Date.now() - RATE_LIMIT_WINDOW_MS) },
      },
    });
    if (recentCount >= settings.otpRateLimitPerWindow) {
      throw new HttpException(
        'Too many OTP requests. Please try again in a few minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Check whether to actually dispatch (avoid account enumeration for PASSWORD_RESET!)
    let shouldSend = true;
    let targetUserId: string | null = input.userId ?? null;
    if (input.purpose === 'PASSWORD_RESET') {
      const user = await this.findUserByContact(parsed.contactType, parsed.contact);
      if (!user || !user.isActive) {
        shouldSend = false;
      } else {
        targetUserId = user.id;
      }
    } else if (input.purpose === 'VERIFY_EMAIL' || input.purpose === 'VERIFY_PHONE') {
      const conflict = await this.findUserByContact(parsed.contactType, parsed.contact);
      if (conflict && conflict.id !== input.userId) {
        throw new ConflictException(
          `This ${parsed.contactType === 'EMAIL' ? 'email address' : 'mobile number'} is already linked to another account.`,
        );
      }
    }

    // Invalidate previous unconsumed challenges for same contact+purpose
    await this.prisma.otpChallenge.updateMany({
      where: {
        contact: parsed.contact,
        purpose: input.purpose,
        consumedAt: null,
        invalidatedAt: null,
      },
      data: { invalidatedAt: now },
    });

    const emailExpiryMin = this.envService.get('EMAIL_OTP_EXPIRY_MINUTES') || 5;
    const effectiveExpirySeconds =
      parsed.contactType === 'EMAIL'
        ? Math.max(60, emailExpiryMin * 60)
        : settings.otpExpirySeconds;

    const code = generateOtpCode();
    const codeHash = hashOtp(code, this.otpSecret, parsed.contact, input.purpose);
    const expiryMs = effectiveExpirySeconds * 1000;
    const cooldownMs = settings.otpResendCooldownSeconds * 1000;

    const challenge = await this.prisma.otpChallenge.create({
      data: {
        purpose: input.purpose,
        contactType: parsed.contactType,
        contact: parsed.contact,
        codeHash,
        attempts: 0,
        maxAttempts: settings.otpMaxAttempts,
        expiresAt: new Date(Date.now() + expiryMs),
        resendAvailableAt: new Date(Date.now() + cooldownMs),
        ipAddress: input.meta?.ipAddress ?? null,
        userAgent: input.meta?.userAgent?.slice(0, 240) ?? null,
        userId: targetUserId,
      },
    });

    if (shouldSend) {
      const expiryMinutes = Math.max(1, Math.round(effectiveExpirySeconds / 60));
      try {
        if (parsed.contactType === 'PHONE') {
          await this.smsService.sendOtp({
            phone: parsed.contact,
            code,
            purpose: input.purpose,
            expiryMinutes,
          });
        } else {
          await this.emailService.sendOtp({
            email: parsed.contact,
            code,
            purpose: input.purpose,
            expiryMinutes,
          });
        }
      } catch (err) {
        // Invalidate challenge immediately if provider rejects delivery so user isn't locked on cooldown
        await this.prisma.otpChallenge
          .update({
            where: { id: challenge.id },
            data: { invalidatedAt: new Date() },
          })
          .catch(() => {});
        await this.logSecurityEvent({
          userId: targetUserId,
          eventType: `OTP_DELIVERY_FAILED_${input.purpose}`,
          contactType: parsed.contactType,
          maskedTarget: maskContact(parsed.contactType, parsed.contact),
          success: false,
          reason: 'PROVIDER_ERROR',
          meta: input.meta,
        });
        throw err;
      }
    }

    const masked = maskContact(parsed.contactType, parsed.contact);
    await this.logSecurityEvent({
      userId: targetUserId,
      eventType: `OTP_REQUESTED_${input.purpose}`,
      contactType: parsed.contactType,
      maskedTarget: masked,
      success: true,
      meta: input.meta,
    });

    const message =
      input.purpose === 'PASSWORD_RESET'
        ? 'If an eligible account exists, a verification code will be sent.'
        : `A 6-digit verification code has been sent to ${masked}.`;

    return {
      success: true,
      message,
      maskedContact: masked,
      contactType: parsed.contactType,
      expiresInSeconds: effectiveExpirySeconds,
      resendCooldownSeconds: settings.otpResendCooldownSeconds,
    };
  }

  private async verifyChallengeInternal(input: {
    identifier: string;
    contactType?: 'mobile' | 'email' | 'PHONE' | 'EMAIL';
    purpose: OtpPurpose;
    code: string;
    meta?: RequestMeta;
  }) {
    const parsed = normalizeContact(input.identifier, input.contactType);
    if (!parsed) {
      throw new BadRequestException('Invalid contact identifier.');
    }
    const cleanCode = String(input.code || '').replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      throw new BadRequestException('Please enter all 6 digits of your OTP.');
    }

    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        contact: parsed.contact,
        purpose: input.purpose,
        consumedAt: null,
        invalidatedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!challenge) {
      throw new BadRequestException('No active OTP found. Please request a new verification code.');
    }
    if (challenge.expiresAt < new Date()) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { invalidatedAt: new Date() },
      });
      throw new BadRequestException('This OTP has expired. Please request a new code.');
    }
    if (challenge.attempts >= challenge.maxAttempts) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { invalidatedAt: new Date() },
      });
      throw new HttpException(
        'Maximum verification attempts exceeded. Please request a new OTP.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const expectedHash = hashOtp(cleanCode, this.otpSecret, parsed.contact, input.purpose);
    const match = safeCompareHex(challenge.codeHash, expectedHash);
    if (!match) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      await this.logSecurityEvent({
        userId: challenge.userId,
        eventType: `OTP_FAILED_${input.purpose}`,
        contactType: parsed.contactType,
        maskedTarget: maskContact(parsed.contactType, parsed.contact),
        success: false,
        reason: 'WRONG_OTP',
        meta: input.meta,
      });
      const remaining = Math.max(0, challenge.maxAttempts - (challenge.attempts + 1));
      throw new BadRequestException(
        remaining > 0
          ? `Incorrect OTP. ${remaining} attempt(s) remaining.`
          : 'Incorrect OTP. Maximum attempts reached; please request a new code.',
      );
    }

    // Consume atomically (single-use guarantee)
    const claimed = await this.prisma.otpChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (claimed.count === 0) {
      throw new BadRequestException('This OTP has already been used.');
    }

    return { parsed, challenge };
  }

  async verifyLoginOtp(input: {
    identifier: string;
    contactType?: 'mobile' | 'email' | 'PHONE' | 'EMAIL';
    code: string;
    rememberMe?: boolean;
    meta?: RequestMeta;
  }) {
    const { parsed } = await this.verifyChallengeInternal({
      identifier: input.identifier,
      contactType: input.contactType,
      purpose: 'LOGIN',
      code: input.code,
      meta: input.meta,
    });

    const user = await this.findUserByContact(parsed.contactType, parsed.contact);
    if (!user) {
      // Verified ownership of unregistered contact → offer seamless registration continuation!
      const registrationToken = await this.createActionToken({
        purpose: 'SIGNUP_COMPLETE',
        contactType: parsed.contactType,
        contact: parsed.contact,
      });
      return {
        needsRegistration: true,
        registrationToken,
        contactType: parsed.contactType,
        maskedContact: maskContact(parsed.contactType, parsed.contact),
      };
    }

    if (!user.isActive) {
      throw new ForbiddenException('Your account has been suspended. Please contact support.');
    }

    // Mark verified contact timestamp on verified OTP login
    const verifyPatch =
      parsed.contactType === 'EMAIL' && !user.emailVerifiedAt
        ? { emailVerifiedAt: new Date() }
        : parsed.contactType === 'PHONE' && !user.phoneVerifiedAt
          ? { phoneVerifiedAt: new Date() }
          : {};
    if (Object.keys(verifyPatch).length > 0) {
      await this.prisma.user.update({ where: { id: user.id }, data: verifyPatch });
    }

    const tokens = await this.issueTokensForUser(user.id, user.email, user.role, {
      rememberMe: input.rememberMe ?? true,
      meta: input.meta,
    });
    await this.logSecurityEvent({
      userId: user.id,
      eventType: 'LOGIN_OTP_SUCCESS',
      contactType: parsed.contactType,
      maskedTarget: maskContact(parsed.contactType, parsed.contact),
      success: true,
      meta: input.meta,
    });
    return {
      needsRegistration: false,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      refreshMaxAgeMs: tokens.refreshMaxAgeMs,
      user: serializeUser({ ...user, ...verifyPatch }),
      isNewUser: false,
    };
  }

  async verifySignupOtp(input: {
    identifier: string;
    contactType?: 'mobile' | 'email' | 'PHONE' | 'EMAIL';
    code: string;
    marketingConsent?: boolean;
    meta?: RequestMeta;
  }) {
    const { parsed } = await this.verifyChallengeInternal({
      identifier: input.identifier,
      contactType: input.contactType,
      purpose: 'SIGNUP',
      code: input.code,
      meta: input.meta,
    });

    const existing = await this.findUserByContact(parsed.contactType, parsed.contact);
    if (existing) {
      return {
        existingAccount: true,
        contactType: parsed.contactType,
        maskedContact: maskContact(parsed.contactType, parsed.contact),
        message: 'An account already exists with this contact. Please log in instead.',
      };
    }

    const registrationToken = await this.createActionToken({
      purpose: 'SIGNUP_COMPLETE',
      contactType: parsed.contactType,
      contact: parsed.contact,
      metadata: { marketingConsent: Boolean(input.marketingConsent) },
    });

    return {
      existingAccount: false,
      registrationToken,
      contactType: parsed.contactType,
      maskedContact: maskContact(parsed.contactType, parsed.contact),
    };
  }

  async completeRegistration(
    input: {
      registrationToken: string;
      name: string;
      email?: string | null;
      phone?: string | null;
      password?: string | null;
      marketingConsent?: boolean;
    },
    meta?: RequestMeta,
  ) {
    if (!input.registrationToken) {
      throw new BadRequestException('Verification token is required to complete signup.');
    }
    const tokenRow = await this.prisma.authActionToken.findUnique({
      where: { tokenHash: sha256Hex(input.registrationToken) },
    });
    if (!tokenRow || tokenRow.purpose !== 'SIGNUP_COMPLETE' || tokenRow.usedAt || tokenRow.expiresAt < new Date()) {
      throw new BadRequestException('Your registration verification has expired. Please verify again.');
    }

    const settings = await this.getOrCreateAuthSettings();
    const name = (input.name || '').trim();
    if (name.length < 2) {
      throw new BadRequestException('Please enter your full name.');
    }

    let finalEmail: string | null = null;
    let finalPhone: string | null = null;
    let emailVerifiedAt: Date | null = null;
    let phoneVerifiedAt: Date | null = null;

    if (tokenRow.contactType === 'PHONE') {
      finalPhone = tokenRow.contact;
      phoneVerifiedAt = new Date();
      if (input.email?.trim()) {
        const em = normalizeEmail(input.email);
        if (!em) throw new BadRequestException('Please enter a valid email address.');
        const conflict = await this.prisma.user.findUnique({ where: { email: em } });
        if (conflict) {
          throw new ConflictException('This email address is already linked to another account.');
        }
        finalEmail = em; // Unverified until customer verifies separately!
      }
    } else {
      finalEmail = tokenRow.contact;
      emailVerifiedAt = new Date();
      if (input.phone?.trim()) {
        const ph = normalizeIndianPhone(input.phone);
        if (!ph) throw new BadRequestException('Please enter a valid 10-digit Indian mobile number.');
        const conflict = await this.findUserByContact('PHONE', ph);
        if (conflict) {
          throw new ConflictException('This mobile number is already linked to another account.');
        }
        finalPhone = ph; // Unverified until customer verifies separately!
      }
    }

    // Re-check primary contact uniqueness (race condition guard)
    const primaryConflict = await this.findUserByContact(
      tokenRow.contactType as ContactType,
      tokenRow.contact,
    );
    if (primaryConflict) {
      throw new ConflictException('An account already exists with this contact. Please log in.');
    }

    let passwordHash: string | null = null;
    if (input.password) {
      const check = validatePasswordPolicy(input.password);
      if (!check.valid) throw new BadRequestException(check.message);
      passwordHash = await bcrypt.hash(input.password, 10);
    } else if (!settings.allowOptionalPassword) {
      throw new BadRequestException('A password is required to create your account.');
    }

    const tokenMeta = (tokenRow.metadata ?? {}) as { marketingConsent?: boolean };
    const consent = input.marketingConsent ?? tokenMeta.marketingConsent ?? false;

    const user = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.authActionToken.updateMany({
        where: { id: tokenRow.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new BadRequestException('This registration session was already completed.');
      }

      const created = await tx.user.create({
        data: {
          name,
          email: finalEmail,
          phone: finalPhone,
          passwordHash,
          emailVerifiedAt,
          phoneVerifiedAt,
          marketingConsentAt: consent ? new Date() : null,
          passwordChangedAt: passwordHash ? new Date() : null,
          role: UserRole.CUSTOMER,
        },
        include: { addresses: true, wishlistItems: true, deliveryProfile: true },
      });

      await tx.customerPreferences
        .upsert({
          where: { userId: created.id },
          create: { userId: created.id, promoOffers: consent, whatsappEnabled: consent },
          update: { promoOffers: consent, whatsappEnabled: consent },
        })
        .catch(() => {});

      return created;
    });

    if (finalEmail && emailVerifiedAt) {
      void this.emailService.sendWelcome(finalEmail, name).catch(() => {});
    }

    const tokens = await this.issueTokensForUser(user.id, user.email, user.role, {
      rememberMe: true,
      meta,
    });
    await this.logSecurityEvent({
      userId: user.id,
      eventType: 'REGISTER_COMPLETED',
      contactType: tokenRow.contactType,
      maskedTarget: maskContact(tokenRow.contactType as ContactType, tokenRow.contact),
      success: true,
      meta,
    });

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      refreshMaxAgeMs: tokens.refreshMaxAgeMs,
      user: serializeUser(user),
      isNewUser: true,
    };
  }

  // ---- Password Recovery ----

  async verifyForgotPasswordOtp(input: {
    identifier: string;
    contactType?: 'mobile' | 'email' | 'PHONE' | 'EMAIL';
    code: string;
    meta?: RequestMeta;
  }) {
    const { parsed, challenge } = await this.verifyChallengeInternal({
      identifier: input.identifier,
      contactType: input.contactType,
      purpose: 'PASSWORD_RESET',
      code: input.code,
      meta: input.meta,
    });

    const user = await this.findUserByContact(parsed.contactType, parsed.contact);
    if (!user || !user.isActive || (challenge.userId && user.id !== challenge.userId)) {
      throw new BadRequestException('Invalid or expired verification code.');
    }

    const resetToken = await this.createActionToken({
      purpose: 'PASSWORD_RESET',
      contactType: parsed.contactType,
      contact: parsed.contact,
      userId: user.id,
    });

    return {
      success: true,
      resetToken,
      maskedContact: maskContact(parsed.contactType, parsed.contact),
    };
  }

  async resetPasswordWithToken(input: {
    resetToken: string;
    newPassword: string;
    meta?: RequestMeta;
  }) {
    if (!input.resetToken) {
      throw new BadRequestException('Reset authorisation token is required.');
    }
    const check = validatePasswordPolicy(input.newPassword);
    if (!check.valid) throw new BadRequestException(check.message);

    const tokenRow = await this.prisma.authActionToken.findUnique({
      where: { tokenHash: sha256Hex(input.resetToken) },
    });
    if (
      !tokenRow ||
      tokenRow.purpose !== 'PASSWORD_RESET' ||
      tokenRow.usedAt ||
      tokenRow.expiresAt < new Date() ||
      !tokenRow.userId
    ) {
      throw new BadRequestException('Your password reset session has expired. Please start again.');
    }

    const passwordHash = await bcrypt.hash(input.newPassword, 10);
    const user = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.authActionToken.updateMany({
        where: { id: tokenRow.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new BadRequestException('This password reset link was already used.');
      }

      const updated = await tx.user.update({
        where: { id: tokenRow.userId! },
        data: { passwordHash, passwordChangedAt: new Date() },
      });

      // Revoke ALL existing refresh sessions so a fresh login is required
      await tx.refreshToken.updateMany({
        where: { userId: updated.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      return updated;
    });

    if (user.email) {
      void this.emailService.sendPasswordChanged(user.email, user.name).catch(() => {});
    }
    await this.logSecurityEvent({
      userId: user.id,
      eventType: 'PASSWORD_RESET_COMPLETED',
      contactType: tokenRow.contactType,
      maskedTarget: maskContact(tokenRow.contactType as ContactType, tokenRow.contact),
      success: true,
      meta: input.meta,
    });

    return { success: true, message: 'Password updated successfully. Please sign in again.' };
  }

  // ---- Authenticated Account Security ----

  async setPassword(userId: string, newPassword: string, meta?: RequestMeta) {
    const check = validatePasswordPolicy(newPassword);
    if (!check.valid) throw new BadRequestException(check.message);

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.passwordHash) {
      throw new BadRequestException('Password is already set. Use Change Password instead.');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash, passwordChangedAt: new Date() },
    });
    if (user.email) {
      void this.emailService.sendPasswordChanged(user.email, user.name).catch(() => {});
    }
    await this.logSecurityEvent({ userId, eventType: 'PASSWORD_SET', success: true, meta });
    return { success: true, user: await this.getMe(userId) };
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    meta?: RequestMeta,
  ) {
    const check = validatePasswordPolicy(newPassword);
    if (!check.valid) throw new BadRequestException(check.message);

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (!user.passwordHash) {
      throw new BadRequestException('No password is set yet. Use Set Password instead.');
    }
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash, passwordChangedAt: new Date() },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    if (user.email) {
      void this.emailService.sendPasswordChanged(user.email, user.name).catch(() => {});
    }
    await this.logSecurityEvent({ userId, eventType: 'PASSWORD_CHANGED', success: true, meta });
    return { success: true, message: 'Password changed. Please sign in again on other devices.' };
  }

  async confirmVerifyContact(
    userId: string,
    contactType: ContactType,
    identifier: string,
    code: string,
    meta?: RequestMeta,
  ) {
    const purpose: OtpPurpose = contactType === 'EMAIL' ? 'VERIFY_EMAIL' : 'VERIFY_PHONE';
    const { parsed } = await this.verifyChallengeInternal({
      identifier,
      contactType,
      purpose,
      code,
      meta,
    });

    const conflict = await this.findUserByContact(contactType, parsed.contact);
    if (conflict && conflict.id !== userId) {
      throw new ConflictException(
        `This ${contactType === 'EMAIL' ? 'email' : 'mobile number'} is already linked to another account.`,
      );
    }

    await this.prisma.user.update({
      where: { id: userId },
      data:
        contactType === 'EMAIL'
          ? { email: parsed.contact, emailVerifiedAt: new Date() }
          : { phone: parsed.contact, phoneVerifiedAt: new Date() },
    });

    await this.logSecurityEvent({
      userId,
      eventType: contactType === 'EMAIL' ? 'EMAIL_VERIFIED' : 'PHONE_VERIFIED',
      contactType,
      maskedTarget: maskContact(contactType, parsed.contact),
      success: true,
      meta,
    });
    return { success: true, user: await this.getMe(userId) };
  }

  // ---- Refresh / Sessions / Logout ----

  async refresh(refreshToken: string | undefined): Promise<AuthTokensDto & { refreshMaxAgeMs?: number }> {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }

    try {
      await this.jwtService.verifyAsync(refreshToken, {
        secret: this.envService.get('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const tokenHash = this.hashToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            addresses: true,
            wishlistItems: true,
            deliveryProfile: true,
          },
        },
      },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.isActive) {
      throw new UnauthorizedException('Refresh token is revoked or expired');
    }

    // Rotate refresh token atomically
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.issueTokensForUser(
      stored.user.id,
      stored.user.email,
      stored.user.role,
      { rememberMe: stored.rememberMe },
    );
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      refreshMaxAgeMs: tokens.refreshMaxAgeMs,
      user: serializeUser(stored.user),
    };
  }

  async logout(refreshToken?: string, userId?: string): Promise<void> {
    if (refreshToken) {
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash: this.hashToken(refreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } else if (userId) {
      await this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  }

  async logoutAll(userId: string): Promise<{ revokedCount: number }> {
    const res = await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.logSecurityEvent({ userId, eventType: 'LOGOUT_ALL', success: true });
    return { revokedCount: res.count };
  }

  async getActiveSessions(userId: string, currentRefreshToken?: string): Promise<AuthSessionDto[]> {
    const currentHash = currentRefreshToken ? this.hashToken(currentRefreshToken) : null;
    const rows = await this.prisma.refreshToken.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return rows.map((r) => ({
      id: r.id,
      rememberMe: r.rememberMe,
      userAgent: r.userAgent,
      ipAddress: r.ipAddress,
      lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      expiresAt: r.expiresAt.toISOString(),
      isCurrent: currentHash ? r.tokenHash === currentHash : false,
    }));
  }

  async getMe(userId: string): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] },
        wishlistItems: true,
        deliveryProfile: true,
      },
    });

    if (!user) {
      throw new BadRequestException('User not found');
    }
    return serializeUser(user);
  }
}

export { USER_ROLES };

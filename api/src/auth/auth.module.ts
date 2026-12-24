import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { USER_ROLES } from '../shared/constants';
import { refreshTokenSchema, registerSchema } from '../shared/validation';
import { PrismaService } from '../prisma/prisma.module';
import { EnvService } from '../config/env.module';
import { CurrentUser, Public, Roles, type AuthenticatedUser } from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthService, type RequestMeta } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { SmsService } from './sms.service';
import { EmailService } from './email.service';
import { normalizeEmail, normalizeIndianPhone } from './auth-utils';

const unifiedLoginSchema = z.object({
  email: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  identifier: z.string().trim().optional(),
  password: z.string().min(1, 'Password is required'),
  role: z.string().optional(),
  rememberMe: z.boolean().optional(),
});

const otpRequestSchema = z.object({
  identifier: z.string().trim().min(3),
  contactType: z.enum(['mobile', 'email', 'PHONE', 'EMAIL']).optional(),
  purpose: z.enum(['LOGIN', 'SIGNUP', 'PASSWORD_RESET', 'VERIFY_EMAIL', 'VERIFY_PHONE']).default('LOGIN'),
});

const otpVerifySchema = z.object({
  identifier: z.string().trim().min(3),
  contactType: z.enum(['mobile', 'email', 'PHONE', 'EMAIL']).optional(),
  code: z.string().trim().min(6).max(6),
  rememberMe: z.boolean().optional(),
  marketingConsent: z.boolean().optional(),
});

const directRegisterSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  phone: z.string().trim().min(10, 'Valid 10-digit mobile number is required').max(20),
  email: z.string().trim().max(180).optional().nullable(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(200),
  marketingConsent: z.boolean().optional(),
});

const completeRegisterSchema = z.object({
  registrationToken: z.string().min(16),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  password: z.string().optional().nullable(),
  marketingConsent: z.boolean().optional(),
});

const resetPasswordSchema = z.object({
  resetToken: z.string().min(16),
  newPassword: z.string().min(8).max(200),
});

const setPasswordSchema = z.object({
  newPassword: z.string().min(8).max(200),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(200),
});

const verifyContactSchema = z.object({
  step: z.enum(['request', 'confirm']),
  value: z.string().trim().min(3),
  code: z.string().trim().optional(),
});

const authSettingsPatchSchema = z.object({
  enableMobileOtp: z.boolean().optional(),
  enableEmailOtp: z.boolean().optional(),
  enableMobilePassword: z.boolean().optional(),
  enableEmailPassword: z.boolean().optional(),
  enableRegistration: z.boolean().optional(),
  allowOptionalPassword: z.boolean().optional(),
  enableGuestBrowsing: z.boolean().optional(),
  requireVerifiedMobileCheckout: z.boolean().optional(),
  otpExpirySeconds: z.number().int().min(60).max(900).optional(),
  otpResendCooldownSeconds: z.number().int().min(15).max(180).optional(),
  otpMaxAttempts: z.number().int().min(3).max(10).optional(),
  otpRateLimitPerWindow: z.number().int().min(2).max(20).optional(),
  smsSenderId: z.string().trim().max(40).optional().nullable(),
  smsLoginTemplateId: z.string().trim().max(80).optional().nullable(),
  smsSignupTemplateId: z.string().trim().max(80).optional().nullable(),
  smsResetTemplateId: z.string().trim().max(80).optional().nullable(),
  emailFromName: z.string().trim().min(1).max(80).optional(),
  emailFromAddress: z.string().trim().max(180).optional().nullable(),
});

function reqMeta(req: Request): RequestMeta {
  return {
    ipAddress: (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() || req.ip || null,
    userAgent: (req.headers['user-agent'] as string | undefined) ?? null,
  };
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly envService: EnvService,
    private readonly smsService: SmsService,
    private readonly emailService: EmailService,
  ) {}

  private setAuthCookies(
    res: Response,
    accessToken: string,
    refreshToken: string,
    refreshMaxAgeMs = 7 * 24 * 60 * 60 * 1000,
  ): void {
    const secure = this.envService.get('COOKIE_SECURE');
    const sameSite = secure ? 'none' : 'lax';
    res.cookie('swiftoo_access_token', accessToken, {
      httpOnly: true,
      secure,
      sameSite,
      maxAge: 15 * 60 * 1000,
      path: '/',
    });
    res.cookie('swiftoo_refresh_token', refreshToken, {
      httpOnly: true,
      secure,
      sameSite,
      maxAge: refreshMaxAgeMs,
      path: '/',
    });
  }

  private clearAuthCookies(res: Response): void {
    res.clearCookie('swiftoo_access_token', { path: '/' });
    res.clearCookie('swiftoo_refresh_token', { path: '/' });
  }

  @Public()
  @Get('config')
  @ApiOperation({ summary: 'Public non-sensitive customer authentication feature flags' })
  async config() {
    return { success: true, config: await this.authService.getPublicAuthConfig() };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register/direct')
  @ApiOperation({ summary: 'Direct one-step customer registration (contacts stay unverified until OTP verified)' })
  async registerDirect(
    @Body(new ZodValidationPipe(directRegisterSchema))
    body: z.infer<typeof directRegisterSchema>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.registerDirectCustomer(body, reqMeta(req));
    this.setAuthCookies(res, result.accessToken, result.refreshToken, result.refreshMaxAgeMs);
    return {
      success: true,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      user: result.user,
      isNewUser: true,
    };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  @ApiOperation({ summary: 'Legacy direct customer registration (CUSTOMER role enforced)' })
  async register(
    @Body(new ZodValidationPipe(registerSchema))
    body: { name: string; email: string; phone: string; password: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.registerCustomer(body);
    this.setAuthCookies(res, result.accessToken, result.refreshToken);
    return { success: true, ...result };
  }

  @Public()
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  @ApiOperation({ summary: 'Password login (email or phone) — preserves admin/partner/customer' })
  async login(
    @Body(new ZodValidationPipe(unifiedLoginSchema))
    body: z.infer<typeof unifiedLoginSchema>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(body, reqMeta(req));
    this.setAuthCookies(res, result.accessToken, result.refreshToken, result.refreshMaxAgeMs);
    return { success: true, accessToken: result.accessToken, refreshToken: result.refreshToken, user: result.user };
  }

  @Public()
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login/password')
  async loginPassword(
    @Body(new ZodValidationPipe(unifiedLoginSchema))
    body: z.infer<typeof unifiedLoginSchema>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.login(body, req, res);
  }

  // ---- OTP Endpoints ----

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('otp/request')
  async otpRequest(
    @Body(new ZodValidationPipe(otpRequestSchema)) body: z.infer<typeof otpRequestSchema>,
    @Req() req: Request,
  ) {
    return this.authService.requestOtp({
      identifier: body.identifier,
      contactType: body.contactType,
      purpose: body.purpose,
      meta: reqMeta(req),
    });
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('otp/resend')
  async otpResend(
    @Body(new ZodValidationPipe(otpRequestSchema)) body: z.infer<typeof otpRequestSchema>,
    @Req() req: Request,
  ) {
    return this.authService.requestOtp({
      identifier: body.identifier,
      contactType: body.contactType,
      purpose: body.purpose,
      meta: reqMeta(req),
    });
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('otp/verify')
  async otpVerify(
    @Body(new ZodValidationPipe(otpVerifySchema)) body: z.infer<typeof otpVerifySchema>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.verifyLoginOtp({
      identifier: body.identifier,
      contactType: body.contactType,
      code: body.code,
      rememberMe: body.rememberMe,
      meta: reqMeta(req),
    });
    if (!result.needsRegistration && result.accessToken && result.refreshToken) {
      this.setAuthCookies(res, result.accessToken, result.refreshToken, result.refreshMaxAgeMs);
    }
    return { success: true, ...result };
  }

  // ---- Signup OTP Flow ----

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register/request-otp')
  async registerRequestOtp(
    @Body(new ZodValidationPipe(otpRequestSchema.omit({ purpose: true })))
    body: { identifier: string; contactType?: 'mobile' | 'email' | 'PHONE' | 'EMAIL' },
    @Req() req: Request,
  ) {
    return this.authService.requestOtp({
      identifier: body.identifier,
      contactType: body.contactType,
      purpose: 'SIGNUP',
      meta: reqMeta(req),
    });
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('register/verify-otp')
  async registerVerifyOtp(
    @Body(new ZodValidationPipe(otpVerifySchema)) body: z.infer<typeof otpVerifySchema>,
    @Req() req: Request,
  ) {
    const result = await this.authService.verifySignupOtp({
      identifier: body.identifier,
      contactType: body.contactType,
      code: body.code,
      marketingConsent: body.marketingConsent,
      meta: reqMeta(req),
    });
    return { success: true, ...result };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register/complete')
  async registerComplete(
    @Body(new ZodValidationPipe(completeRegisterSchema))
    body: z.infer<typeof completeRegisterSchema>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.completeRegistration(body, reqMeta(req));
    this.setAuthCookies(res, result.accessToken, result.refreshToken, result.refreshMaxAgeMs);
    return {
      success: true,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      user: result.user,
      isNewUser: true,
    };
  }

  // ---- Forgot / Reset Password ----

  @Public()
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('forgot-password')
  async forgotPassword(
    @Body(new ZodValidationPipe(otpRequestSchema.omit({ purpose: true })))
    body: { identifier: string; contactType?: 'mobile' | 'email' | 'PHONE' | 'EMAIL' },
    @Req() req: Request,
  ) {
    return this.authService.requestOtp({
      identifier: body.identifier,
      contactType: body.contactType,
      purpose: 'PASSWORD_RESET',
      meta: reqMeta(req),
    });
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password/verify')
  async forgotPasswordVerify(
    @Body(new ZodValidationPipe(otpVerifySchema)) body: z.infer<typeof otpVerifySchema>,
    @Req() req: Request,
  ) {
    return this.authService.verifyForgotPasswordOtp({
      identifier: body.identifier,
      contactType: body.contactType,
      code: body.code,
      meta: reqMeta(req),
    });
  }

  @Public()
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  async resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) body: z.infer<typeof resetPasswordSchema>,
    @Req() req: Request,
  ) {
    return this.authService.resetPasswordWithToken({
      resetToken: body.resetToken,
      newPassword: body.newPassword,
      meta: reqMeta(req),
    });
  }

  // ---- Authenticated Account Security ----

  @Post('set-password')
  @ApiBearerAuth()
  async setPassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(setPasswordSchema)) body: z.infer<typeof setPasswordSchema>,
    @Req() req: Request,
  ) {
    return this.authService.setPassword(user.id, body.newPassword, reqMeta(req));
  }

  @Post('change-password')
  @ApiBearerAuth()
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) body: z.infer<typeof changePasswordSchema>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.authService.changePassword(
      user.id,
      body.currentPassword,
      body.newPassword,
      reqMeta(req),
    );
    this.clearAuthCookies(res);
    return out;
  }

  @Post('verify-email')
  @ApiBearerAuth()
  async verifyEmail(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(verifyContactSchema)) body: z.infer<typeof verifyContactSchema>,
    @Req() req: Request,
  ) {
    if (body.step === 'request') {
      return this.authService.requestOtp({
        identifier: body.value,
        contactType: 'EMAIL',
        purpose: 'VERIFY_EMAIL',
        userId: user.id,
        meta: reqMeta(req),
      });
    }
    if (!body.code) throw new BadRequestException('OTP code is required');
    return this.authService.confirmVerifyContact(user.id, 'EMAIL', body.value, body.code, reqMeta(req));
  }

  @Post('verify-phone')
  @ApiBearerAuth()
  async verifyPhone(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(verifyContactSchema)) body: z.infer<typeof verifyContactSchema>,
    @Req() req: Request,
  ) {
    if (body.step === 'request') {
      return this.authService.requestOtp({
        identifier: body.value,
        contactType: 'PHONE',
        purpose: 'VERIFY_PHONE',
        userId: user.id,
        meta: reqMeta(req),
      });
    }
    if (!body.code) throw new BadRequestException('OTP code is required');
    return this.authService.confirmVerifyContact(user.id, 'PHONE', body.value, body.code, reqMeta(req));
  }

  @Get('sessions')
  @ApiBearerAuth()
  async sessions(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    const cookies = req.cookies as Record<string, string> | undefined;
    return {
      success: true,
      sessions: await this.authService.getActiveSessions(user.id, cookies?.swiftoo_refresh_token),
    };
  }

  @HttpCode(HttpStatus.OK)
  @Post('logout-all')
  @ApiBearerAuth()
  async logoutAll(@CurrentUser() user: AuthenticatedUser, @Res({ passthrough: true }) res: Response) {
    const out = await this.authService.logoutAll(user.id);
    this.clearAuthCookies(res);
    return { success: true, ...out };
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  @ApiOperation({ summary: 'Rotate refresh token and issue new access token' })
  async refresh(
    @Body(new ZodValidationPipe(refreshTokenSchema)) body: { refreshToken?: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookies = req.cookies as Record<string, string> | undefined;
    const token = body.refreshToken || cookies?.swiftoo_refresh_token;
    const result = await this.authService.refresh(token);
    this.setAuthCookies(res, result.accessToken, result.refreshToken, result.refreshMaxAgeMs);
    return {
      success: true,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      user: result.user,
    };
  }

  @HttpCode(HttpStatus.OK)
  @Post('logout')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke refresh token and clear session cookies' })
  async logout(
    @Body() body: { refreshToken?: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const cookies = req.cookies as Record<string, string> | undefined;
    const token = body?.refreshToken || cookies?.swiftoo_refresh_token;
    await this.authService.logout(token, user.id);
    this.clearAuthCookies(res);
    return { success: true, message: 'Logged out successfully' };
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user profile' })
  async me(@CurrentUser() user: AuthenticatedUser) {
    const profile = await this.authService.getMe(user.id);
    return { success: true, user: profile };
  }

  // ---- Strictly Non-Production Development Inbox (404 in production!) ----

  @Public()
  @Get('dev-inbox')
  @ApiOperation({ summary: 'Non-production only local mock SMS/Email OTP inbox' })
  async devInbox() {
    if (this.envService.get('NODE_ENV') === 'production') {
      throw new NotFoundException();
    }
    return {
      success: true,
      messages: [...this.smsService.getDevInbox(), ...this.emailService.getDevInbox()].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      ),
    };
  }
}

@ApiTags('Admin Auth Settings')
@ApiBearerAuth()
@Controller('admin')
@Roles(USER_ROLES.ADMIN)
class AdminAuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly smsService: SmsService,
    private readonly emailService: EmailService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('auth-settings')
  async getSettings() {
    return { success: true, settings: await this.authService.getOrCreateAuthSettings() };
  }

  @Patch('auth-settings')
  async updateSettings(
    @Body(new ZodValidationPipe(authSettingsPatchSchema)) body: z.infer<typeof authSettingsPatchSchema>,
  ) {
    return { success: true, settings: await this.authService.updateAuthSettings(body) };
  }

  @Post('auth-settings/test-sms')
  async testSms(@Body() body: { phone: string }) {
    const phone = normalizeIndianPhone(body?.phone || '');
    if (!phone) throw new BadRequestException('Enter a valid 10-digit Indian mobile number.');
    return { success: true, ...(await this.smsService.sendTestSms(phone)) };
  }

  @Post('auth-settings/test-email')
  async testEmail(@Body() body: { email: string }) {
    const email = normalizeEmail(body?.email || '');
    if (!email) throw new BadRequestException('Enter a valid email address.');
    return { success: true, ...(await this.emailService.sendTestEmail(email)) };
  }

  @Post('customers/:id/revoke-sessions')
  async revokeCustomerSessions(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const out = await this.authService.logoutAll(id);
    await this.prisma.adminAuditLog
      .create({
        data: {
          adminId: admin.id,
          adminName: admin.name,
          action: 'CUSTOMER_SESSIONS_REVOKED',
          entityType: 'User',
          entityId: id,
          note: `Revoked ${out.revokedCount} active session(s)`,
        },
      })
      .catch(() => {});
    return { success: true, ...out };
  }

  @Post('customers/:id/send-reset')
  async sendCustomerReset(@Param('id') id: string) {
    const customer = await this.prisma.user.findUnique({ where: { id } });
    if (!customer) throw new NotFoundException('Customer not found');
    const target = customer.phone || customer.email;
    if (!target) throw new BadRequestException('Customer has no registered contact');
    return this.authService.requestOtp({
      identifier: target,
      contactType: customer.phone ? 'PHONE' : 'EMAIL',
      purpose: 'PASSWORD_RESET',
    });
  }
}

@Module({
  imports: [PassportModule, JwtModule.register({})],
  controllers: [AuthController, AdminAuthController],
  providers: [AuthService, JwtStrategy, SmsService, EmailService],
  exports: [AuthService, JwtModule, SmsService, EmailService],
})
export class AuthModule {}

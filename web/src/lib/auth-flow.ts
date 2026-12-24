export interface AuthFlowState {
  contactType: 'mobile' | 'email';
  contact: string;
  maskedContact?: string;
  registrationToken?: string;
  resetToken?: string;
  marketingConsent?: boolean;
  redirect?: string;
  flow?: 'existing' | 'new' | 'checkout';
  authOperation?: 'login' | 'signup';
  userName?: string;
}

const KEY = 'swipto_auth_flow_v1';

export function readAuthFlow(): AuthFlowState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AuthFlowState) : null;
  } catch {
    return null;
  }
}

export function writeAuthFlow(patch: Partial<AuthFlowState>): AuthFlowState {
  const cur = readAuthFlow() ?? { contactType: 'mobile', contact: '' };
  const next: AuthFlowState = { ...cur, ...patch };
  if (typeof window !== 'undefined') {
    window.sessionStorage.setItem(KEY, JSON.stringify(next));
  }
  return next;
}

export function clearAuthFlow(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(KEY);
}

export function maskIdentifierLocal(type: 'mobile' | 'email', contact: string): string {
  if (type === 'email' && contact.includes('@')) {
    const [u, d] = contact.split('@');
    return `${u.slice(0, Math.min(2, u.length))}***@${d}`;
  }
  const d = contact.replace(/\D/g, '').slice(-10);
  if (d.length < 10) return contact;
  return `+91 ${d.slice(0, 2)}XXX XX${d.slice(7, 10)}`;
}

export function sanitizeInternalRedirect(target?: string | null): string {
  if (!target || typeof target !== 'string') return '/';
  const trimmed = target.trim();
  if (trimmed === 'checkout') return '/checkout';
  if (trimmed === 'payment') return '/payment';
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  if (
    trimmed.startsWith('/login') ||
    trimmed.startsWith('/signup') ||
    trimmed.startsWith('/forgot-password') ||
    trimmed.startsWith('/reset-password') ||
    trimmed.startsWith('/auth/') ||
    trimmed.startsWith('/register')
  ) {
    return '/';
  }
  return trimmed;
}

export function isValidIndianMobile(digits: string): boolean {
  return /^[6-9]\d{9}$/.test(digits.replace(/\D/g, ''));
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

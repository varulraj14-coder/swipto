/**
 * SWIFTOO 2.0 Central Design System Tokens
 * Palette: Chalk & Tomato (#F8F5EF canvas, #B8381F primary) + Fresh Grocer Emerald (#0F7D45)
 * Typography: Bricolage Grotesque (display) + Figtree (body/UI) + Noto Sans Tamil fallback
 */

export const SWIFTOO_COLORS = {
  // Brand Core
  brandPrimary: '#B8381F',
  brandPrimaryHover: '#992D18',
  brandPrimaryActive: '#7D2312',
  brandBgLight: '#FBEAE6',
  brandSecondary: '#0F7D45',
  brandSecondaryBg: '#E6F4EC',
  brandAccent: '#D97706',
  brandAccentBg: '#FEF3C7',
  coralAccent: '#D94F38',

  // Surfaces & Backgrounds (Warm Chalk Editorial)
  mainBg: '#F8F5EF',
  bgCanvas: '#F8F5EF',
  surfaceWhite: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceSubtle: '#EDE7DC',
  surfaceMuted: '#F3EFE6',
  surfaceElevated: '#FFFFFF',

  // Borders
  cardBorder: '#E2DBD0',
  border: '#E2DBD0',
  borderStrong: '#C9BFB0',
  borderFocus: '#B8381F',

  // Text (WCAG 2.2 AA+)
  textPrimary: '#1F1B18',
  textSecondary: '#635B53',
  textMuted: '#787067',
  textOnBrand: '#FFFFFF',

  // Admin & Dark Surfaces
  darkBg: '#161412',
  navyDark: '#1F1B18',
  navyLight: '#2E2925',

  // Delivery Partner Outdoor Dark Mode
  deliveryBg: '#111417',
  deliveryCard: '#1B2026',
  deliveryCardElevated: '#242A32',
  deliveryBorder: '#303843',
  deliveryTextMuted: '#A1ACB8',

  // Semantic Status
  success: '#0F7D45',
  successBg: '#E6F4EC',
  warning: '#C25E00',
  warningBg: '#FFF3E0',
  danger: '#C62828',
  dangerBg: '#FDECEC',
  info: '#1D5E9A',
  infoBg: '#E8F2FC',
} as const;

export const SWIFTOO_TYPOGRAPHY = {
  fontFamilyDisplay: '"Bricolage Grotesque", "Figtree", "Noto Sans Tamil", system-ui, sans-serif',
  fontFamilySans: '"Figtree", "Noto Sans Tamil", "Noto Sans", system-ui, -apple-system, sans-serif',
  fontFamilyMono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  weights: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
    extrabold: '800',
    black: '900',
  },
  scale: {
    xs: { size: 12, lineHeight: 16 },
    sm: { size: 14, lineHeight: 20 },
    base: { size: 16, lineHeight: 24 },
    lg: { size: 18, lineHeight: 26 },
    xl: { size: 20, lineHeight: 28 },
    '2xl': { size: 24, lineHeight: 32 },
    '3xl': { size: 30, lineHeight: 36 },
    '4xl': { size: 36, lineHeight: 42 },
  },
} as const;

export const SWIFTOO_SPACING = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const SWIFTOO_RADII = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  full: 9999,
} as const;

export const SWIFTOO_ELEVATION = {
  none: 'none',
  sm: '0 1px 2px rgba(31, 27, 24, 0.05)',
  md: '0 4px 12px rgba(31, 27, 24, 0.07)',
  lg: '0 10px 28px rgba(31, 27, 24, 0.10)',
} as const;

export const SWIFTOO_MOTION = {
  fastMs: 120,
  normalMs: 200,
  slowMs: 320,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
} as const;

export const SWIFTOO_BREAKPOINTS = {
  xs: 360,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  '2xl': 1440,
} as const;

export const SWIFTOO_SIZING = {
  touchTargetMin: 44,
  riderTouchTargetMin: 48,
  headerHeight: 64,
  sidebarWidth: 256,
  sidebarCollapsedWidth: 72,
  containerMaxWidth: 1280,
} as const;

export const SWIFTOO_BRAND = {
  name: 'SWIFTOO',
  tagline: '10 MIN DELIVERY',
  adminSubtitle: 'OPERATIONS PORTAL',
  deliverySubtitle: 'DELIVERY PARTNER',
} as const;

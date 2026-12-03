export const brand = {
  indigo: '#26215C',
  indigoLight: '#A8A2E8',
  amber: '#FAC775',
  salmon: '#F0997B',
  rose: '#D4537E',
} as const;

export const neutral = {
  0: '#FFFFFF',
  50: '#F1EFE8',
  200: '#D3D1C7',
  500: '#888780',
  700: '#444441',
  900: '#111111',
} as const;

export const states = {
  success: '#1D9E75',
  warning: '#EF9F27',
  danger: '#E24B4A',
  info: '#534AB7',
} as const;

export const semantic = {
  background: 'var(--color-bg)',
  surface: 'var(--color-surface)',
  surfaceElevated: 'var(--color-surface-elevated)',
  text: {
    DEFAULT: 'var(--color-text)',
    secondary: 'var(--color-text-secondary)',
    muted: 'var(--color-text-muted)',
    inverse: 'var(--color-text-inverse)',
  },
  border: 'var(--color-border)',
  borderSubtle: 'var(--color-border-subtle)',
  focus: 'var(--color-focus)',
  accent: 'var(--color-accent)',
} as const;

export const radius = {
  sm: 'var(--radius-sm)',
  md: 'var(--radius-md)',
  lg: 'var(--radius-lg)',
  full: 'var(--radius-full)',
} as const;

export const spacingBase = {
  0: 'var(--space-0)',
  1: 'var(--space-1)',
  2: 'var(--space-2)',
  3: 'var(--space-3)',
  4: 'var(--space-4)',
  5: 'var(--space-5)',
  6: 'var(--space-6)',
  8: 'var(--space-8)',
  10: 'var(--space-10)',
  12: 'var(--space-12)',
} as const;

export const spacingSemantic = {
  micro: 'var(--space-micro)',
  tight: 'var(--space-tight)',
  comfort: 'var(--space-comfort)',
  base: 'var(--space-base)',
  flow: 'var(--space-flow)',
  group: 'var(--space-group)',
  section: 'var(--space-section)',
} as const;

export const spacing = {
  ...spacingBase,
  ...spacingSemantic,
} as const;

export const typography = {
  display: {
    fontSize: 'clamp(2rem, 4vw, 2.5rem)',
    lineHeight: '1.25',
    fontWeight: 600,
    letterSpacing: '-0.01em',
  },
  h1: {
    fontSize: 'clamp(1.5rem, 3vw, 2rem)',
    lineHeight: '1.333333',
    fontWeight: 600,
    letterSpacing: '-0.01em',
  },
  h2: {
    fontSize: 'clamp(1.25rem, 2.2vw, 1.5rem)',
    lineHeight: '1.4',
    fontWeight: 500,
    letterSpacing: '-0.01em',
  },
  h3: {
    fontSize: '1.125rem',
    lineHeight: '1.44',
    fontWeight: 500,
    letterSpacing: '-0.01em',
  },
  h4: {
    fontSize: '1rem',
    lineHeight: '1.5',
    fontWeight: 500,
    letterSpacing: '0em',
  },
  h5: {
    fontSize: '0.875rem',
    lineHeight: '1.43',
    fontWeight: 500,
    letterSpacing: '0.01em',
  },
  h6: {
    fontSize: '0.75rem',
    lineHeight: '1.33',
    fontWeight: 600,
    letterSpacing: '0.03em',
  },
  body: {
    fontSize: '1rem',
    lineHeight: '1.5',
    fontWeight: 400,
    letterSpacing: '0em',
  },
  bodySm: {
    fontSize: '0.875rem',
    lineHeight: '1.43',
    fontWeight: 400,
    letterSpacing: '0em',
  },
  caption: {
    fontSize: '0.75rem',
    lineHeight: '1.33',
    fontWeight: 500,
    letterSpacing: '0.02em',
  },
  label: {
    fontSize: '0.75rem',
    lineHeight: '1.33',
    fontWeight: 500,
    letterSpacing: '0.02em',
  },
  textLabel: {
    fontSize: '1rem',
    lineHeight: '1.25',
    fontWeight: 500,
    letterSpacing: '0em',
  },
  overline: {
    fontSize: '0.75rem',
    lineHeight: '1.33',
    fontWeight: 600,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
  },
} as const;

export type BrandToken = keyof typeof brand;
export type NeutralToken = keyof typeof neutral;
export type StateToken = keyof typeof states;
export type SpacingToken = keyof typeof spacing;
export type RadiusToken = keyof typeof radius;

export const insets = {
  sm: 'var(--inset-sm)',
  md: 'var(--inset-md)',
  lg: 'var(--inset-lg)',
  card: 'var(--inset-card)',
  inlineSm: 'var(--inset-inline-sm)',
  inlineMd: 'var(--inset-inline-md)',
  inlineLg: 'var(--inset-inline-lg)',
  blockSm: 'var(--inset-block-sm)',
  blockMd: 'var(--inset-block-md)',
  blockLg: 'var(--inset-block-lg)',
  comfortable: 'var(--inset-comfortable)',
} as const;

export const zIndex = {
  base: 'var(--z-base)',
  dropdown: 'var(--z-dropdown)',
  sticky: 'var(--z-sticky)',
  fixed: 'var(--z-fixed)',
  modalBackdrop: 'var(--z-modal-backdrop)',
  modal: 'var(--z-modal)',
  popover: 'var(--z-popover)',
  tooltip: 'var(--z-tooltip)',
  toast: 'var(--z-toast)',
} as const;

export const layout = {
  containerMaxWidth: 'var(--container-max-width)',
  containerPaddingX: 'var(--container-padding-x)',
  containerPaddingXMd: 'var(--container-padding-x-md)',
  sectionPaddingY: 'var(--section-padding-y)',
  sectionPaddingYLg: 'var(--section-padding-y-lg)',
} as const;

export const tokens = {
  brand,
  neutral,
  states,
  semantic,
  radius,
  spacing,
  spacingBase,
  spacingSemantic,
  insets,
  zIndex,
  layout,
  typography,
} as const;

import type { Config } from 'tailwindcss';

/**
 * Design tokens - PixPro Design System
 * Tokens are exposed as CSS custom properties in src/styles/design-system/_tokens.scss
 */
export default {
  darkMode: 'class',
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        // Semantic
        background: 'var(--color-bg)',
        surface: 'var(--color-surface)',
        text: {
          DEFAULT: 'var(--color-text)',
          muted: 'var(--color-text-muted)',
          secondary: 'var(--color-text-secondary)',
          inverse: 'var(--color-text-inverse)',
        },
        border: 'var(--color-border)',
        focus: 'var(--color-focus)',
        accent: 'var(--color-accent)',
        // Brand
        'brand-indigo': 'var(--brand-indigo)',
        'brand-indigo-light': 'var(--brand-indigo-light)',
        'brand-amber': 'var(--brand-amber)',
        'brand-salmon': 'var(--brand-salmon)',
        'brand-rose': 'var(--brand-rose)',
        // States
        success: 'var(--success)',
        warning: 'var(--warning)',
        danger: 'var(--danger)',
        info: 'var(--info)',
        // Neutrals
        neutral: {
          0: 'var(--neutral-0)',
          50: 'var(--neutral-50)',
          200: 'var(--neutral-200)',
          500: 'var(--neutral-500)',
          700: 'var(--neutral-700)',
          900: 'var(--neutral-900)',
        },
        // Legacy (compatibilidade com código existente)
        primary: {
          DEFAULT: 'var(--brand-indigo)',
          hover: 'var(--brand-indigo)',
        },
        secondary: 'var(--neutral-700)',
        error: 'var(--danger)',
      },
      fontSize: {
        h1: ['clamp(1.5rem, 3vw, 2rem)', { lineHeight: '1.333333', fontWeight: '600', letterSpacing: '-0.01em' }],
        h2: ['clamp(1.25rem, 2.2vw, 1.5rem)', { lineHeight: '1.4', fontWeight: '500', letterSpacing: '-0.01em' }],
        h3: ['1.125rem', { lineHeight: '1.44', fontWeight: '500', letterSpacing: '-0.01em' }],
        h4: ['1rem', { lineHeight: '1.5', fontWeight: '500', letterSpacing: '0em' }],
        body: ['1rem', { lineHeight: '1.5', fontWeight: '400', letterSpacing: '0em' }],
        small: ['0.875rem', { lineHeight: '1.43', fontWeight: '400', letterSpacing: '0em' }],
        caption: ['0.75rem', { lineHeight: '1.33', fontWeight: '500', letterSpacing: '0.02em' }],
      },
      spacing: {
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
        // Semânticos
        micro: 'var(--space-micro)',
        tight: 'var(--space-tight)',
        comfort: 'var(--space-comfort)',
        base: 'var(--space-base)',
        flow: 'var(--space-flow)',
        group: 'var(--space-group)',
        section: 'var(--space-section)',
        // Legacy
        'space-1': 'var(--space-1)',
        'space-2': 'var(--space-2)',
        'space-3': 'var(--space-3)',
        'space-4': 'var(--space-4)',
        'space-5': 'var(--space-5)',
        'space-6': 'var(--space-6)',
      },
      fontFamily: {
        sans: ['Poppins', 'Sora', 'Manrope', 'Helvetica Neue', 'sans-serif'],
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        full: 'var(--radius-full)',
      },
      zIndex: {
        base: 'var(--z-base)',
        dropdown: 'var(--z-dropdown)',
        sticky: 'var(--z-sticky)',
        fixed: 'var(--z-fixed)',
        'modal-backdrop': 'var(--z-modal-backdrop)',
        modal: 'var(--z-modal)',
        popover: 'var(--z-popover)',
        tooltip: 'var(--z-tooltip)',
        toast: 'var(--z-toast)',
      },
    },
  },
  plugins: [],
} satisfies Config;

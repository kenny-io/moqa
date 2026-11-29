import type { Config } from 'tailwindcss';
import plugin from 'tailwindcss/plugin';

/**
 * Single source of truth for the Tailwind theme.
 * `tailwind.config.js` was deleted: Tailwind 3.x resolves `.js` before `.ts`,
 * so the old `.js` file was silently shadowing this one.
 */
const config: Config = {
  darkMode: ['class'],
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      colors: {
        // Surfaces
        surface: 'hsl(var(--surface))',
        panel: 'hsl(var(--panel))',
        elevated: 'hsl(var(--elevated))',
        inset: 'hsl(var(--inset))',

        // Ink
        foreground: 'hsl(var(--foreground))',
        'muted-foreground': 'hsl(var(--muted-foreground))',
        'subtle-foreground': 'hsl(var(--subtle-foreground))',

        // Lines
        border: 'hsl(var(--border))',
        'border-strong': 'hsl(var(--border-strong))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',

        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          strong: 'hsl(var(--accent-strong))',
          soft: 'hsl(var(--accent-soft))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },

        // HTTP methods
        get: { DEFAULT: 'hsl(var(--get))', fg: 'hsl(var(--get-fg))' },
        post: { DEFAULT: 'hsl(var(--post))', fg: 'hsl(var(--post-fg))' },
        put: { DEFAULT: 'hsl(var(--put))', fg: 'hsl(var(--put-fg))' },
        patch: { DEFAULT: 'hsl(var(--patch))', fg: 'hsl(var(--patch-fg))' },
        delete: { DEFAULT: 'hsl(var(--delete))', fg: 'hsl(var(--delete-fg))' },

        // Response status families
        ok: { DEFAULT: 'hsl(var(--ok))', fg: 'hsl(var(--ok-fg))' },
        redirect: {
          DEFAULT: 'hsl(var(--redirect))',
          fg: 'hsl(var(--redirect-fg))',
        },
        warn: { DEFAULT: 'hsl(var(--warn))', fg: 'hsl(var(--warn-fg))' },
        danger: { DEFAULT: 'hsl(var(--danger))', fg: 'hsl(var(--danger-fg))' },

        // shadcn compatibility
        background: 'hsl(var(--surface))',
        card: {
          DEFAULT: 'hsl(var(--panel))',
          foreground: 'hsl(var(--foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--elevated))',
          foreground: 'hsl(var(--foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--inset))',
          foreground: 'hsl(var(--foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--inset))',
          foreground: 'hsl(var(--muted-foreground))',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
        panel: '14px',
      },
      boxShadow: {
        // Overlays only. Structure uses a border instead.
        overlay: 'var(--shadow-overlay)',
        popover: 'var(--shadow-popover)',
      },
      fontSize: {
        // Fixed rem scale, ratio ~1.14. Product UI, not fluid type.
        '2xs': ['0.6875rem', { lineHeight: '1rem', letterSpacing: '0.02em' }],
        xs: ['0.75rem', { lineHeight: '1.125rem' }],
        sm: ['0.8125rem', { lineHeight: '1.25rem' }],
        base: ['0.9375rem', { lineHeight: '1.5rem' }],
        lg: ['1.0625rem', { lineHeight: '1.625rem' }],
        xl: ['1.1875rem', { lineHeight: '1.75rem' }],
        '2xl': ['1.4375rem', { lineHeight: '1.875rem' }],
        '3xl': ['1.75rem', { lineHeight: '2.125rem' }],
        '4xl': ['2.125rem', { lineHeight: '2.375rem' }],
        '5xl': ['2.75rem', { lineHeight: '2.9375rem' }],
        '6xl': ['3.5rem', { lineHeight: '3.625rem' }],
        '7xl': ['4.25rem', { lineHeight: '4.375rem' }],
      },
      maxWidth: {
        prose: '68ch',
      },
      // Tailwind 3.3's opacity scale stops at steps of 5/10, so values such as
      // `disabled:opacity-45` or `bg-primary/88` silently compile to nothing.
      // Fill the scale in 5% steps, plus the 88 the primary hover uses.
      opacity: {
        15: '0.15',
        35: '0.35',
        45: '0.45',
        55: '0.55',
        65: '0.65',
        85: '0.85',
        88: '0.88',
      },
      transitionTimingFunction: {
        instrument: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
      },
    },
  },
  plugins: [
    require('tailwindcss-animate'),
    // `size-*` only ships in Tailwind 3.4+; this project is pinned to 3.3.3, where
    // the class silently compiles to nothing. Backfill it rather than bump the
    // dependency.
    plugin(({ matchUtilities, theme }) => {
      matchUtilities(
        { size: (value) => ({ width: value, height: value }) },
        { values: theme('spacing') }
      );
    }),
  ],
};

export default config;

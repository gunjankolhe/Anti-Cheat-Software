/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['"DM Sans"', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        surface: {
          DEFAULT: 'var(--surface)',
          low: 'var(--surface-low)',
          card: 'var(--surface-card)',
          hover: 'var(--surface-hover)',
        },
        background: 'var(--surface)',
        card: 'var(--surface-card)',
        fg: {
          DEFAULT: 'var(--text-primary)',
          muted: 'var(--text-muted)',
        },
        foreground: 'var(--text-primary)',
        muted: 'var(--text-muted)',
        hairline: 'var(--border)',
        border: 'var(--border)',
        primary: {
          DEFAULT: 'var(--primary)',
          fg: 'var(--primary-fg)',
          foreground: 'var(--primary-fg)',
        },
        secondary: {
          DEFAULT: 'var(--secondary)',
          fg: 'var(--secondary-fg)',
        },
        accent: {
          DEFAULT: 'var(--secondary)',
          foreground: 'var(--secondary-fg)',
        },
        success: {
          DEFAULT: 'var(--success)',
          container: 'var(--success-container)',
          text: 'var(--success-text)',
        },
        warning: {
          DEFAULT: 'var(--warning)',
          container: 'var(--warning-container)',
          text: 'var(--warning-text)',
        },
        error: {
          DEFAULT: 'var(--error)',
          container: 'var(--error-container)',
          text: 'var(--error-text)',
        },
      },
    },
  },
  plugins: [],
};

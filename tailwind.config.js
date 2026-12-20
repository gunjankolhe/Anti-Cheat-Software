/*
 * Subject: a college engineering quiz, sat under exam conditions.
 * Shape: the OMR answer sheet. The question palette is the sheet itself, bubbles filled as you answer.
 * Colour: black and white (header, main buttons, filled bubbles), with silver for the sheet and lines.
 * Lettering: IBM Plex, drawn for technical documents. Condensed for headings, Mono for codes and the clock.
 * Red, amber and green are reserved for meaning and always sit beside a word.
 */
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', '"Segoe UI"', 'sans-serif'],
        display: ['"IBM Plex Sans Condensed"', '"Arial Narrow"', '"Roboto Condensed"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'Consolas', 'monospace'],
      },
      fontSize: {
        xs: ['13px', '18px'],
      },
      borderRadius: {
        DEFAULT: '4px',
      },
      colors: {
        page: '#f6f6f6',
        surface: '#ffffff',
        ink: { DEFAULT: '#0d0d0d', hover: '#333333', soft: '#c4c4c4' },
        fg: '#141414',
        muted: '#5c5c5c',
        line: '#dedede',
        sheet: { DEFAULT: '#e8e8e8', line: '#cccccc', ink: '#474747' },
        good: '#1a6b45',
        warn: '#855000',
        bad: '#b3261e',
      },
    },
  },
  plugins: [],
};

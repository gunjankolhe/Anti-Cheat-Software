/*
 * Subject: a college engineering quiz, sat under exam conditions.
 * Shape: the OMR answer sheet. The question palette is the sheet itself, bubbles filled as you answer.
 * Lead: blue-black pen ink (header, main buttons, filled bubbles).
 * Spark: the pale pink stock OMR sheets are printed on, used only for the sheet.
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
        page: '#f3f5f8',
        surface: '#ffffff',
        ink: { DEFAULT: '#17233f', hover: '#26365c', soft: '#b9c3d8' },
        fg: '#1a2130',
        muted: '#566074',
        line: '#dce1e9',
        sheet: { DEFAULT: '#fdf0ef', line: '#eec6c4', ink: '#98323f' },
        good: '#1a6b45',
        warn: '#855000',
        bad: '#b3261e',
      },
    },
  },
  plugins: [],
};

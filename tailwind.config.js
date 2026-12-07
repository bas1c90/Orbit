/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"SF Pro Display"', 'Inter', '"Segoe UI"', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
      },
      colors: {
        bg: 'rgb(var(--bg) / <alpha-value>)',
        bg2: 'rgb(var(--bg2) / <alpha-value>)',
        card: 'rgb(var(--card) / <alpha-value>)',
        fill: 'rgb(var(--fill) / <alpha-value>)',
        sep: 'rgb(var(--sep) / <alpha-value>)',
        label: 'rgb(var(--label) / <alpha-value>)',
        label2: 'rgb(var(--label2) / <alpha-value>)',
        label3: 'rgb(var(--label3) / <alpha-value>)',
        accent: 'rgb(var(--accent) / <alpha-value>)',
        ios: {
          red: 'rgb(var(--red) / <alpha-value>)',
          orange: 'rgb(var(--orange) / <alpha-value>)',
          yellow: 'rgb(var(--yellow) / <alpha-value>)',
          green: 'rgb(var(--green) / <alpha-value>)',
          teal: 'rgb(var(--teal) / <alpha-value>)',
          blue: 'rgb(var(--blue) / <alpha-value>)',
          indigo: 'rgb(var(--indigo) / <alpha-value>)',
          purple: 'rgb(var(--purple) / <alpha-value>)',
          pink: 'rgb(var(--pink) / <alpha-value>)',
          gray: 'rgb(var(--gray) / <alpha-value>)',
        },
      },
      borderRadius: { card: '14px', sheet: '22px' },
      keyframes: {
        'sheet-in': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'pop-in': { from: { opacity: '0', transform: 'scale(.96)' }, to: { opacity: '1', transform: 'scale(1)' } },
        'slide-up': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
      },
      animation: {
        'sheet-in': 'sheet-in .32s cubic-bezier(.32,.72,0,1)',
        'fade-in': 'fade-in .2s ease-out',
        'pop-in': 'pop-in .22s cubic-bezier(.32,.72,0,1)',
        'slide-up': 'slide-up .28s cubic-bezier(.32,.72,0,1)',
      },
    },
  },
  plugins: [],
};

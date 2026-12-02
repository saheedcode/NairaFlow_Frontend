/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          400: '#34d399',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
        },
        ink: { DEFAULT: '#0b1437', 700: '#1e2a52', 500: '#4b5675', 400: '#6b7694' },
        royal: { DEFAULT: '#1d4ed8', 900: '#0b1f5c' },
      },
      fontFamily: { sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'] },
      boxShadow: {
        card: '0 20px 60px -20px rgba(11,20,55,.18)',
        soft: '0 8px 30px -12px rgba(11,20,55,.15)',
        glow: '0 10px 25px -8px rgba(5,150,105,.55)',
      },
    },
  },
  plugins: [],
}

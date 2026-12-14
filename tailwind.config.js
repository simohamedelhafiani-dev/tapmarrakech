/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#2B1A12',
        forest: '#4A2C1D',
        electric: '#4A2C1D',
        'electric-light': '#8A5226',
        emerald: '#4A2C1D',
        teal: '#8A5226',
        cyan: '#8A5226',
        nardo: '#686D76',
        cream: '#F4EBDD',
        onyx: '#2B1A12',
        surface: '#FBF7F0',
        'surface-2': '#EFE4D2',
        chocolat: '#4A2C1D',
        caramel: '#D9A066',
        'caramel-ink': '#8A5226',
        papier: '#FBF7F0',
        lin: '#E6D9C4',
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 24px 70px -20px rgba(74,44,29,.22)',
        luxury: '0 30px 90px -24px rgba(74,44,29,.28)',
        electric: '0 0 0 1px rgba(138,82,38,.24), 0 18px 50px -16px rgba(74,44,29,.18)',
        emerald: '0 0 0 1px rgba(138,82,38,.24), 0 18px 50px -16px rgba(74,44,29,.18)',
      },
      backgroundImage: {
        'electric-gradient': 'linear-gradient(135deg, #4A2C1D 0%, #8A5226 100%)',
        'emerald-gradient': 'linear-gradient(135deg, #4A2C1D 0%, #8A5226 100%)',
        'glass-gradient': 'linear-gradient(135deg, rgba(255,255,255,.7), rgba(255,255,255,.35))',
      },
      borderRadius: {
        luxury: '28px',
      },
    },
  },
  plugins: [],
};

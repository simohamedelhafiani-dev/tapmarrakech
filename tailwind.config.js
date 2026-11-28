/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#FFFFFF',
        forest: '#414E49',
        electric: '#00DFA5',
        'electric-light': '#00DFA5',
        emerald: '#00DFA5',
        teal: '#00DFA5',
        cyan: '#00B386',
        nardo: '#414E49',
        cream: '#17201C',
        onyx: '#060908',
        surface: '#17201C',
        'surface-2': '#343A40',
      },
      fontFamily: {
        display: ['Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 24px 70px rgba(0,0,0,0.42)',
        luxury: '0 30px 90px rgba(0,0,0,0.52)',
        electric: '0 0 0 1px rgba(0, 223, 165,.24), 0 18px 50px rgba(0, 223, 165,.12)',
        emerald: '0 0 0 1px rgba(0, 223, 165,.24), 0 18px 50px rgba(0, 223, 165,.12)',
      },
      backgroundImage: {
        'electric-gradient': 'linear-gradient(135deg, #00DFA5 0%, #00B386 100%)',
        'emerald-gradient': 'linear-gradient(135deg, #00DFA5 0%, #00B386 100%)',
        'glass-gradient': 'linear-gradient(135deg, rgba(255,255,255,.08), rgba(255,255,255,.025))',
      },
      borderRadius: {
        luxury: '28px',
      },
    },
  },
  plugins: [],
};

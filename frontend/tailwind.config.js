/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        kestrel: {
          ink: '#172820',
          forest: '#235b45',
          leaf: '#39785b',
          mist: '#edf4ef',
          canvas: '#f6f8f5',
          line: '#e4eae5',
          muted: '#718078',
          amber: '#e6a74b',
        },
      },
      boxShadow: {
        card: '0 8px 28px rgba(23, 40, 32, 0.06)',
        lift: '0 16px 38px rgba(23, 40, 32, 0.12)',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

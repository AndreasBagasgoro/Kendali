/** @type {import('tailwindcss').Config} */
module.exports = {
  // Aplikasi hanya punya mode terang; 'class' mencegah error NativeWind di browser.
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      // Warna dan huruf dari bagian "Tahap 1: keuangan inti 1" di FigCraft. Gradasi ada di src/components/gradients.tsx.
      colors: {
        ink: { DEFAULT: '#0F2544', soft: '#3A4C6E' },
        'on-blue': { DEFAULT: '#FFFFFF', soft: '#C9D9EE' },
        link: '#1F3C9A',
        danger: { DEFAULT: '#A3191F', soft: '#FDE9E8' },
        line: '#566B9B',
        income: '#14572E',
      },
      // Setiap ketebalan adalah file font sendiri, jadi jangan memakai font-bold bawaan.
      fontFamily: {
        regular: 'PlusJakartaSans_400Regular',
        strong: 'PlusJakartaSans_600SemiBold',
        display: 'PlusJakartaSans_700Bold',
      },
      fontSize: {
        amount: ['48px', { lineHeight: '56px', letterSpacing: '-0.96px' }],
        title: ['34px', { lineHeight: '40px', letterSpacing: '-0.34px' }],
        heading: ['19px', { lineHeight: '24px' }],
        body: ['16px', { lineHeight: '24px' }],
        note: ['14px', { lineHeight: '20px' }],
        tab: ['12px', { lineHeight: '16px' }],
      },
    },
  },
};

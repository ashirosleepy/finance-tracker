/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        // Quicksand / Nunito both support Vietnamese diacritics.
        display: ['Quicksand', 'Nunito', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Nunito', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        // Rose-crimson (kính đỏ hồng + váy caro) — main UI accent (buttons, nav, focus rings).
        // Cố ý hơi ngả hồng để không bị nhầm với màu "âm / chi" (red-500).
        brand: {
          50: '#fff1f5',
          100: '#ffdfe8',
          200: '#ffbfd2',
          300: '#ff8fb0',
          400: '#f85d8a',
          500: '#e63b6f',
          600: '#c82458',
          700: '#9e1745',
        },
        // Magenta-pink (màu mắt) — decorative accents, gradients.
        sakura: {
          50: '#fff4fa',
          100: '#ffe0f0',
          200: '#ffc2e0',
          300: '#ff94c8',
          400: '#f566ae',
          500: '#e03a94',
        },
        // Mint — "positive" (income, paid) so it never gets confused with red.
        mint: {
          50: '#effdf8',
          100: '#d3f9ec',
          400: '#4fd9ae',
          500: '#22bf92',
          600: '#12a07a',
        },
        // Silver-white (tóc) → near-black (áo) neutrals replace Tailwind's cool grey everywhere.
        slate: {
          50: '#faf7f9',
          100: '#f4eef2',
          200: '#e8dfe5',
          300: '#d3c7cf',
          400: '#948894',
          500: '#716675',
          600: '#574d5b',
          700: '#3e3642',
          800: '#2a232d',
          900: '#1a151d',
          950: '#100c13',
        },
      },
      boxShadow: {
        kawaii: '0 2px 0 rgba(230,59,111,0.10), 0 10px 28px -8px rgba(40,20,40,0.28)',
        glow: '0 0 0 3px rgba(248,93,138,0.25), 0 8px 24px -6px rgba(230,59,111,0.40)',
      },
      keyframes: {
        'petal-fall': {
          '0%': { transform: 'translate3d(0,-10vh,0) rotate(0deg)', opacity: '0' },
          '10%': { opacity: '0.9' },
          '100%': { transform: 'translate3d(var(--drift,60px),110vh,0) rotate(540deg)', opacity: '0' },
        },
        float: {
          '0%,100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-5px)' },
        },
        twinkle: {
          '0%,100%': { opacity: '0.25', transform: 'scale(0.8)' },
          '50%': { opacity: '1', transform: 'scale(1.15)' },
        },
        blink: {
          '0%,92%,100%': { transform: 'scaleY(1)' },
          '96%': { transform: 'scaleY(0.1)' },
        },
      },
      animation: {
        'petal-fall': 'petal-fall 14s linear infinite',
        float: 'float 3.2s ease-in-out infinite',
        twinkle: 'twinkle 2.4s ease-in-out infinite',
        blink: 'blink 4.5s infinite',
      },
      // Bumped one notch up from Tailwind's defaults so the whole app reads
      // larger — every existing text-xs / text-sm / text-base / ... class
      // in components picks this up automatically, on mobile and desktop.
      fontSize: {
        xs: ['0.8125rem', { lineHeight: '1.25rem' }],   // 13px (was 12px)
        sm: ['0.9375rem', { lineHeight: '1.5rem' }],     // 15px (was 14px)
        base: ['1.0625rem', { lineHeight: '1.6rem' }],   // 17px (was 16px)
        lg: ['1.1875rem', { lineHeight: '1.75rem' }],    // 19px (was 18px)
        xl: ['1.375rem', { lineHeight: '1.85rem' }],     // 22px (was 20px)
        '2xl': ['1.625rem', { lineHeight: '2.05rem' }],  // 26px (was 24px)
        '3xl': ['2rem', { lineHeight: '2.3rem' }],       // 32px (was 30px)
      },
    },
  },
  plugins: [],
}

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        // VT323 = font pixel/bitmap, có đủ dấu tiếng Việt.
        display: ['VT323', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
        sans: ['VT323', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      // Pixel-art: không bo góc ở bất kỳ đâu (rounded-* đều thành góc vuông).
      borderRadius: {
        none: '0',
        sm: '0',
        DEFAULT: '0',
        md: '0',
        lg: '0',
        xl: '0',
        '2xl': '0',
        '3xl': '0',
        full: '0',
      },
      colors: {
        // Đỏ san hô (khung cửa sổ) — màu chính của nút, nav, viền, focus.
        brand: {
          50: '#fff0f1',
          100: '#ffd9dc',
          200: '#ffb8bd',
          300: '#fb949b',
          400: '#f2707a',
          500: '#e0525e',
          600: '#c93a47',
          700: '#9e2634',
        },
        // Hồng đào — màu phụ cho nền ô, gradient, điểm nhấn.
        sakura: {
          50: '#fff4f5',
          100: '#ffe3e5',
          200: '#ffc8cc',
          300: '#ffabb1',
          400: '#f58d95',
          500: '#e8666f',
        },
        // Mint — "dương" (thu nhập, đã trả) để không lẫn với màu đỏ.
        mint: {
          50: '#effdf8',
          100: '#d3f9ec',
          400: '#4fd9ae',
          500: '#22bf92',
          600: '#12a07a',
        },
        // Xám than ấm (thanh tiêu đề đen) thay cho xám lạnh mặc định.
        slate: {
          50: '#fff8f8',
          100: '#fdeeee',
          200: '#f3dcdd',
          300: '#dcc4c6',
          400: '#a08c90',
          500: '#7a666b',
          600: '#5a4a4f',
          700: '#433d40',
          800: '#343034',
          900: '#262326',
          950: '#171517',
        },
      },
      // Bóng cứng kiểu pixel (không blur).
      boxShadow: {
        kawaii: '4px 4px 0 rgba(158,38,52,0.35)',
        glow: '4px 4px 0 #9e2634',
      },
      keyframes: {
        'petal-fall': {
          '0%': { transform: 'translate3d(0,-10vh,0)', opacity: '0' },
          '10%': { opacity: '1' },
          '100%': { transform: 'translate3d(var(--drift,60px),110vh,0)', opacity: '0' },
        },
        float: {
          '0%,100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-4px)' },
        },
        twinkle: {
          '0%,100%': { opacity: '0.3' },
          '50%': { opacity: '1' },
        },
        blink: {
          '0%,92%,100%': { transform: 'scaleY(1)' },
          '96%': { transform: 'scaleY(0.1)' },
        },
      },
      animation: {
        'petal-fall': 'petal-fall 14s steps(56) infinite',
        float: 'float 1.6s steps(2) infinite',
        twinkle: 'twinkle 1.6s steps(2) infinite',
        blink: 'blink 4.5s infinite',
      },
      // VT323 nhỏ hơn font thường nên nâng cỡ chữ lên ~1.2 lần để dễ đọc.
      fontSize: {
        xs: ['0.9375rem', { lineHeight: '1.15rem' }],   // 15px
        sm: ['1.0625rem', { lineHeight: '1.3rem' }],    // 17px
        base: ['1.25rem', { lineHeight: '1.5rem' }],    // 20px
        lg: ['1.4rem', { lineHeight: '1.7rem' }],       // 22px
        xl: ['1.65rem', { lineHeight: '1.9rem' }],      // 26px
        '2xl': ['2.1rem', { lineHeight: '2.3rem' }],    // 34px
        '3xl': ['2.6rem', { lineHeight: '2.8rem' }],    // 42px
      },
    },
  },
  plugins: [],
}

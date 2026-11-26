/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Warm Off-White Canvas & Gallery Surfaces
        canvas: {
          DEFAULT: '#F8F7F4',    // Warm linen / alabaster canvas
          sidebar: '#F4F1EA',    // Warm biscuit cream sidebar
          sidebarHover: '#EBE5DC',
          surface: '#FFFFFF',    // Pure crisp gallery white card
          subtle: '#F3EFE9',     // Soft warm stone container
          hover: '#ECE6DD',
          card: '#FAF8F5',       // Warm cream input & chat surface
        },
        // Fine Hairlines & Editorial Borders
        border: {
          DEFAULT: '#E5DFD5',
          focus: '#8C5E3C',
          subtle: '#EFEBE5',
          accent: '#D7CFC2',
        },
        // Brownish-Black Typography
        ink: {
          DEFAULT: '#1C1815',    // Deep brownish-black (dark roasted coffee bean)
          secondary: '#3D352E',  // Warm dark mocha graphite
          muted: '#665B52',      // Warm rich taupe ash
        },
        // Rich Espresso & Warm Brown Accents
        espresso: {
          DEFAULT: '#2B2118',    // Deep Roasted Espresso
          hover: '#3E3024',
          glow: 'rgba(43, 33, 24, 0.08)',
        },
        cognac: {
          DEFAULT: '#8C5E3C',    // Rich Cognac / Warm Leather
          hover: '#754C2E',
          subtle: '#F6F1EA',
        },
        // Earthy Semantic Accents
        forest: {
          DEFAULT: '#2A5C40',    // Forest Sage Moss
          bg: '#EBF3EE',
        },
        gold: {
          DEFAULT: '#945F18',    // Warm Burnished Gold
          bg: '#FAF3E6',
        },
        terra: {
          DEFAULT: '#9E3730',    // Terracotta Rust
          bg: '#FBEBE9',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        'sm':   '0 1px 3px rgba(35, 31, 28, 0.04)',
        'md':   '0 4px 16px rgba(35, 31, 28, 0.06)',
        'lg':   '0 12px 36px -8px rgba(35, 31, 28, 0.08)',
        'card': '0 1px 3px rgba(35, 25, 15, 0.03), 0 10px 30px -10px rgba(35, 25, 15, 0.05)',
        'espresso': '0 2px 8px rgba(43, 33, 24, 0.14)',
      },
      borderRadius: {
        'sm': '8px',
        'md': '12px',
        'lg': '16px',
        'xl': '20px',
      },
    },
  },
  plugins: [],
}

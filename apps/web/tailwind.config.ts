import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#0B3D91', dark: '#082B66', light: '#E8EFFB' },
        border: 'hsl(var(--border))', background: 'hsl(var(--background))', foreground: 'hsl(var(--foreground))',
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
      },
      fontFamily: { plate: ['"Arial Narrow"', 'Impact', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      keyframes: {
        rise: { from: { opacity: '0', transform: 'translateY(10px)' }, to: { opacity: '1', transform: 'none' } },
        fade: { from: { opacity: '0' }, to: { opacity: '1' } },
      },
      animation: { rise: 'rise .32s cubic-bezier(.2,.7,.2,1) both', fade: 'fade .18s ease-out both' },
    },
  },
  plugins: [],
} satisfies Config;

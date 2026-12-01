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
      keyframes: { rise: { from: { opacity: '0', transform: 'translateY(12px)' }, to: { opacity: '1', transform: 'none' } } },
      animation: { rise: 'rise .5s ease-out both' },
    },
  },
  plugins: [],
} satisfies Config;

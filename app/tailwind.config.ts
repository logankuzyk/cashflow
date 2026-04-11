import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: {
          primary: '#1A1A1A',
          card: '#242424',
          elevated: '#2E2E2E',
        },
        accent: {
          DEFAULT: '#03D47C',
          muted: 'rgba(3, 212, 124, 0.125)',
        },
        danger: '#FF6B6B',
        warning: '#FFB347',
        success: '#03D47C',
        border: '#333333',
        text: {
          primary: '#F5F5F5',
          secondary: '#A0A0A0',
          'on-accent': '#1A1A1A',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      borderRadius: {
        pill: '9999px',
      },
      maxWidth: {
        content: '1024px',
      },
    },
  },
  plugins: [],
};

export default config;

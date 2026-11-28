import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          DEFAULT: '#183D32',
          dark: '#112B23',
          light: '#235647',
        },
        ivory: {
          DEFAULT: '#F7F5EF',
          warm: '#EFECE3',
        },
        terracotta: {
          DEFAULT: '#D97757',
          dark: '#C06041',
        },
        sage: {
          DEFAULT: '#D8E2D9',
          light: '#EAF0EB',
        },
        charcoal: '#292F2C',
        muted: '#747B75',
        danger: {
          DEFAULT: '#B43C32',
          bg: '#FDF2F1',
        },
        warning: {
          DEFAULT: '#9A5B13',
          bg: '#FEF7EC',
        },
        success: {
          DEFAULT: '#1F5C43',
          bg: '#EDF5F1',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};

export default config;

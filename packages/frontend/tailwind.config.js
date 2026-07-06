/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        nexus: {
          bg: '#0a0a0f',
          'bg-secondary': '#0f0f1a',
          'bg-tertiary': '#13131f',
          surface: 'rgba(255,255,255,0.04)',
          border: 'rgba(99,102,241,0.2)',
          primary: '#6366f1',
          'primary-light': '#818cf8',
          accent: '#06b6d4',
          success: '#10b981',
          warning: '#f59e0b',
          danger: '#ef4444',
          'text-primary': '#f1f5f9',
          'text-secondary': '#cbd5e1',
          'text-muted': '#64748b',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      backgroundImage: {
        'gradient-primary': 'linear-gradient(135deg, #6366f1, #818cf8)',
        'gradient-accent': 'linear-gradient(135deg, #06b6d4, #0891b2)',
        'gradient-success': 'linear-gradient(135deg, #10b981, #059669)',
        'gradient-dark': 'linear-gradient(180deg, #0a0a0f 0%, #0f0f1a 100%)',
        'gradient-card': 'linear-gradient(135deg, rgba(99,102,241,0.1), rgba(6,182,212,0.05))',
      },
      boxShadow: {
        'neon': '0 0 20px rgba(99,102,241,0.3)',
        'neon-lg': '0 0 40px rgba(99,102,241,0.4)',
        'neon-cyan': '0 0 20px rgba(6,182,212,0.3)',
        'neon-success': '0 0 20px rgba(16,185,129,0.3)',
        'glass': '0 8px 32px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.05)',
        'card': '0 4px 24px rgba(0,0,0,0.3)',
        'card-hover': '0 8px 40px rgba(0,0,0,0.5), 0 0 20px rgba(99,102,241,0.15)',
      },
      animation: {
        'pulse-glow': 'pulse-glow 2s ease-in-out infinite',
        'float': 'float 6s ease-in-out infinite',
        'slide-in-right': 'slide-in-right 0.3s ease-out',
        'fade-in-up': 'fade-in-up 0.4s ease-out',
        'shimmer': 'shimmer 2s linear infinite',
      },
      keyframes: {
        'pulse-glow': {
          '0%, 100%': { boxShadow: '0 0 5px rgba(99,102,241,0.2)' },
          '50%': { boxShadow: '0 0 25px rgba(99,102,241,0.5), 0 0 50px rgba(99,102,241,0.2)' },
        },
        'float': {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        'slide-in-right': {
          'from': { transform: 'translateX(100%)', opacity: '0' },
          'to': { transform: 'translateX(0)', opacity: '1' },
        },
        'fade-in-up': {
          'from': { transform: 'translateY(20px)', opacity: '0' },
          'to': { transform: 'translateY(0)', opacity: '1' },
        },
        'shimmer': {
          'from': { backgroundPosition: '-200% 0' },
          'to': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  safelist: [
    'bg-nexus-primary', 'bg-nexus-accent', 'bg-nexus-success', 'bg-nexus-warning', 'bg-nexus-danger',
    'text-nexus-primary', 'text-nexus-accent', 'text-nexus-success', 'text-nexus-warning', 'text-nexus-danger',
    'border-nexus-primary', 'shadow-neon', 'shadow-neon-cyan', 'shadow-neon-success',
    { pattern: /bg-(red|green|blue|yellow|purple|cyan|indigo|emerald|amber)-(400|500|600|700|800|900)/ },
    { pattern: /text-(red|green|blue|yellow|purple|cyan|indigo|emerald|amber)-(400|500|600|700|800|900)/ },
    { pattern: /border-(red|green|blue|yellow|purple|cyan|indigo|emerald|amber)-(400|500|600|700|800|900)/ },
  ],
  plugins: [],
};

/** @type {import('tailwindcss').Config} */

// Les couleurs, arrondis, ombres et polices passent par des variables CSS (src/app/theme.css) :
// un thème visuel se change sans toucher aux composants.
const ramp = (name: string) =>
  Object.fromEntries(
    ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'].map((k) => [k, `rgb(var(--${name}-${k}) / <alpha-value>)`])
  );

module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        slate: ramp('slate'),
        emerald: ramp('emerald'),
        rose: ramp('rose'),
        amber: ramp('amber'),
        sky: ramp('sky'),
        blue: ramp('blue'),
        white: 'rgb(var(--white) / <alpha-value>)',
        black: 'rgb(var(--black) / <alpha-value>)',
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        DEFAULT: 'var(--radius)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
        '2xl': 'var(--radius-2xl)',
        full: 'var(--radius-full)',
      },
      fontFamily: {
        sans: ['var(--font-body)'],
        display: ['var(--font-display)'],
      },
      boxShadow: {
        lg: 'var(--shadow-lg)',
      },
    },
  },
  plugins: [],
};

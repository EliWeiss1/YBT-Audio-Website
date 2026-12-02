/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        // Frank Ruhl Libre via next/font (app/layout.tsx) — seasonal accents only.
        seasonal: ['var(--font-seasonal)', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
}

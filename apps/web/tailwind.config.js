/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: { sans: ['"Plus Jakarta Sans Variable"', "system-ui", "sans-serif"] },
      colors: {
        // Marka rengi: sıcak bakır/turuncu. Nötrler: "stone".
        brand: {
          50: "#fff7ed", 100: "#ffedd5", 200: "#fed7aa", 300: "#fdba74", 400: "#fb923c",
          500: "#f26b1d", 600: "#dc5310", 700: "#b63f0f", 800: "#913314", 900: "#762c14",
        },
        surface: { DEFAULT: "rgb(var(--surface) / <alpha-value>)", 2: "rgb(var(--surface-2) / <alpha-value>)", 3: "rgb(var(--surface-3) / <alpha-value>)" },
        ink: { DEFAULT: "rgb(var(--ink) / <alpha-value>)", soft: "rgb(var(--ink-soft) / <alpha-value>)", mute: "rgb(var(--ink-mute) / <alpha-value>)" },
        line: "rgb(var(--line) / <alpha-value>)",
      },
      borderRadius: { xl: "0.9rem", "2xl": "1.25rem" },
      boxShadow: { soft: "0 1px 2px rgb(0 0 0 / .04), 0 4px 16px -4px rgb(0 0 0 / .08)" },
      keyframes: { pop: { "0%": { transform: "scale(.96)", opacity: 0 }, "100%": { transform: "scale(1)", opacity: 1 } } },
      animation: { pop: "pop .14s ease-out" },
    },
  },
  plugins: [],
};

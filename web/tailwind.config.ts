import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        choir: {
          50: "#f5f3ff",
          100: "#ede9fe",
          200: "#ddd6fe",
          300: "#c4b5fd",
          400: "#a78bfa",
          500: "#8b5cf6",
          600: "#7c3aed",
          700: "#6d28d9",
          800: "#5b21b6",
          900: "#4c1d95",
          950: "#2e1065",
        },
        stage: {
          dark: "#0f0a1a",
          card: "#1a1229",
          border: "#2d2440",
        },
      },
      fontFamily: {
        display: ["Georgia", "serif"],
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      animation: {
        "pulse-soft": "pulse-soft 2s ease-in-out infinite",
        "fade-in": "fade-in 0.5s ease-out",
        "hero-reveal": "hero-reveal 4s cubic-bezier(0.22, 1, 0.36, 1) both",
        "countdown-pop": "countdown-pop 0.85s cubic-bezier(0.22, 1, 0.36, 1) both",
      },
      keyframes: {
        "pulse-soft": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.7" },
        },
        "countdown-pop": {
          "0%": { opacity: "0", transform: "scale(0.42)" },
          "32%": { opacity: "1", transform: "scale(1.12)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "hero-reveal": {
          "0%": {
            opacity: "0",
            transform: "scale(1.14)",
            clipPath: "inset(46% 38%)",
          },
          "100%": {
            opacity: "1",
            transform: "scale(1)",
            clipPath: "inset(0)",
          },
        },
      },
    },
  },
  plugins: [],
};

export default config;

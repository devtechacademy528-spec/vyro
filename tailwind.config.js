/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: "#0A0A0C",
        panel: "#121216",
        silver: { DEFAULT: "#E2E8F0", dim: "#94A3B8" },
        crimson: { DEFAULT: "#EF233C", deep: "#B3122A" },
      },
      fontFamily: {
        display: ["Unbounded", "IBM Plex Sans Arabic", "sans-serif"],
        body: ["IBM Plex Sans Arabic", "system-ui", "sans-serif"],
      },
      boxShadow: {
        glow: "0 0 24px rgba(239,35,60,.45)",
      },
    },
  },
  plugins: [],
};

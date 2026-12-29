/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          50: "#F4F6F9",
          100: "#E8ECF2",
          600: "#2C4263",
          700: "#1E314D",
          800: "#16263D",
          900: "#101E31",
        },
        tealbrand: {
          50: "#EFFAF7",
          100: "#D5F2EB",
          600: "#0D7A6C",
          700: "#0A6156",
        },
        amberbrand: {
          50: "#FFFBEB",
          100: "#FEF3C7",
          600: "#B45309",
          700: "#92400E",
        },
        coralbrand: {
          50: "#FEF2F2",
          100: "#FEE2E2",
          600: "#B91C1C",
          700: "#991B1B",
        },
        indigobrand: {
          50: "#EEF2FF",
          100: "#E0E7FF",
          600: "#3B4CCA",
          700: "#2F3DA8",
        },
      },
      fontFamily: {
        sans: ['"Inter"', "system-ui", "sans-serif"],
        display: ['"Plus Jakarta Sans"', '"Inter"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      boxShadow: {
        soft: "0 1px 3px rgba(16, 30, 49, 0.05), 0 1px 2px rgba(16, 30, 49, 0.03)",
        card: "0 4px 16px -4px rgba(16, 30, 49, 0.06), 0 1px 3px rgba(16, 30, 49, 0.04)",
        float: "0 12px 32px -8px rgba(16, 30, 49, 0.14)",
      },
    },
  },
  plugins: [],
};

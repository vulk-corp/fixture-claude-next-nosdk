import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Couleurs Super U Pilotage
        brand: {
          DEFAULT: "#0CBDB5",
          light: "#E6F9F8",
          dark: "#0A9E97",
          surface: "#F0FDFC",   // fond teinte brand (sections SidePanel etc.)
        },
        background: "#F4F6F8",
        "background-alt": "#FAFBFC", // fond alternatif pour headers de table
        surface: "#FFFFFF",
        border: "#E2E6EA",
        "text-primary": "#1A1D23",
        "text-muted": "#6B7280",
        "text-dim": "#9CA3AF",
        success: {
          DEFAULT: "#0BAF7C",
          light: "#ECFDF5",     // fond pour badges positifs
        },
        warning: "#F59E0B",
        danger: {
          DEFAULT: "#EF4444",
          light: "#FEF2F2",     // fond pour badges negatifs
        },
        info: {
          DEFAULT: "#3B82F6",
          light: "#EFF6FF",     // fond pour badges info/courte
        },
        "signal-long": {
          DEFAULT: "#F59E0B",   // ambre pour signaux longue duree
          light: "#FFFBEB",
        },
      },
      letterSpacing: {
        label: "0.07em",       // labels uppercase (headers de table, KPI labels)
        section: "0.09em",     // titres de section (SidePanel)
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;

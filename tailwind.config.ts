import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 950: "#061321", 900: "#0B1F33", 800: "#123552" },
        ink: "#102236",
        mist: "#F4F7FA",
        line: "#E4EAF0",
        blue: { 50: "#EEF6FF", 100: "#DCEEFF", 500: "#3D8BEA", 600: "#1769C2" },
      },
      boxShadow: {
        panel: "0 1px 2px rgba(13, 35, 58, .03), 0 8px 24px rgba(13, 35, 58, .04)",
      },
      borderRadius: { panel: "10px" },
    },
  },
};

export default config;

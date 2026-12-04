import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 950: "#080D12", 900: "#0D141B", 800: "#17232D" },
        ink: "#E8EEF3",
        muted: "#8A99A8",
        mist: "#0F171F",
        surface: "#141E27",
        surface2: "#192631",
        line: "#293744",
        blue: { 50: "#102A3A", 100: "#143A51", 500: "#4A9ACB", 600: "#67B6E5" },
        amber: { 50: "#2A2113", 100: "#4A3616", 400: "#F0A63A", 500: "#D9851E", 700: "#F3B257" },
      },
      boxShadow: {
        panel: "0 1px 2px rgba(13, 35, 58, .03), 0 8px 24px rgba(13, 35, 58, .04)",
      },
      borderRadius: { panel: "10px" },
    },
  },
};

export default config;

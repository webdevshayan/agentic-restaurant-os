import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: "#f7f6f3",
      },
      boxShadow: {
        card: "0 1px 2px rgba(28,25,23,0.06), 0 8px 24px rgba(28,25,23,0.06)",
      },
    },
  },
  plugins: [],
};

export default config;

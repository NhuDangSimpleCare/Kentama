import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        atelier: {
          950: "#0F161E",
          900: "#16202B",
          800: "#1E2C3A",
          700: "#2A3C4E",
        },
        washi: {
          50: "#FBF7F0",
          100: "#F4ECDC",
          200: "#E8DCC5",
          300: "#D5C3A3",
        },
        sumi: {
          900: "#17181C",
          700: "#343740",
          500: "#5C616E",
        },
        shu: {
          500: "#D63B2F",
          600: "#B82C22",
          700: "#942018",
        },
        kintsugi: {
          400: "#E8BA5A",
          500: "#D4A039",
          600: "#B38122",
        },
        matsu: {
          500: "#2E7D5B",
          600: "#226347",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;

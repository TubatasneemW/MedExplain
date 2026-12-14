/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Core palette — light editorial grey canvas, white surfaces, ink-black text
        canvas: "#E8E8E6",
        surface: "#FFFFFF",
        "surface-2": "#F2F2F0",
        "surface-3": "#EBEBE8",
        border: "#D9D9D4",
        "border-strong": "#B9B9B2",
        // Text — soft black ink
        ink: {
          DEFAULT: "#17150F",
          2: "#3D3A33",
          3: "#6E6A60",
          // surface scale (used as page bg / panels)
          950: "#E8E8E6",
          900: "#FFFFFF",
          800: "#F7F7F5",
          700: "#F2F2F0",
        },
        muted: "#8A867B",
        // Accent — signature red
        teal: {
          DEFAULT: "#F04438",
          light: "#FBE9E7",
          soft: "#F28B84",
          dark: "#C93329",
        },
        // Semantic — soft pastel surfaces, strong text
        rose: {
          pastel: "#FBE9E7",
          DEFAULT: "#E05A5A",
          soft: "#F4A0A0",
        },
        amber: {
          pastel: "#FBF1DF",
          DEFAULT: "#C47A12",
          soft: "#F6C67A",
        },
        sky: {
          pastel: "#E7F0FB",
          DEFAULT: "#2F6FD0",
          soft: "#93C5FD",
        },
        emerald: {
          pastel: "#E4F5EE",
          DEFAULT: "#0E9F83",
          soft: "#6EE7B7",
        },
        lavender: {
          pastel: "#F0ECFA",
          DEFAULT: "#6D54C9",
          soft: "#C4B5FD",
        },
        // Extended palette used across pages
        mint: {
          DEFAULT: "#F04438",
          soft: "#F28B84",
          light: "#FBE9E7",
          dark: "#C93329",
        },
        paper: "#17150F",
        mist: "#6E6A60",
        sky2: "#2F6FD0",
        amber2: "#C47A12",
        abnormal: "#E05A5A",
        normal: "#0E9F83",
        term: "#2F6FD0",
        finding: "#C47A12",
      },
      fontFamily: {
        display: ["Sora", "system-ui", "sans-serif"],
        body: ["Inter", "system-ui", "sans-serif"],
        serif: ["Instrument Serif", "Georgia", "serif"],
      },
      borderRadius: {
        xl2: "0.9rem",
        "2xl": "1rem",
        "3xl": "1.25rem",
      },
      boxShadow: {
        card: "0 1px 3px rgba(0,0,0,.06), 0 4px 16px rgba(0,0,0,.05)",
        "card-hover": "0 4px 20px rgba(0,0,0,.10)",
        glow: "0 0 0 3px rgba(13,155,130,.18)",
        float: "0 8px 32px -8px rgba(26,37,53,.18)",
      },
      backgroundImage: {
        "canvas-dots":
          "radial-gradient(circle, #CBD5E1 1px, transparent 1px)",
      },
      backgroundSize: {
        dots: "24px 24px",
      },
      keyframes: {
        floaty: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-8px)" } },
        shimmer: { "0%": { backgroundPosition: "0% 50%" }, "100%": { backgroundPosition: "200% 50%" } },
      },
      animation: {
        floaty: "floaty 13s ease-in-out infinite",
        shimmer: "shimmer 5s linear infinite",
      },
    },
  },
  plugins: [],
};

/** Brand palette lifted straight from theme.qss / the inline Qt
 * button styles (#00A99D teal, #1E2A3A navy sidebar) so the web app
 * reads as the same product, not a redesign. */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#00A99D",
          dark: "#00897F",
          darker: "#00695E",
        },
        navy: "#1E2A3A",
        surface: "#F1F4F8",
      },
    },
  },
  plugins: [],
};

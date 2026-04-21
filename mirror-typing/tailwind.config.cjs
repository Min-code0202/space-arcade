/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        deepsea: {
          900: "#021827",
          800: "#03223a",
          700: "#04304e"
        }
      }
    }
  },
  plugins: []
};

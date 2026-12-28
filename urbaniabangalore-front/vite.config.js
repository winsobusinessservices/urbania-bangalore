import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const NODE_API = process.env.VITE_NODE_API || "http://localhost:8083";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // FAQs, reviews and uploads always come from the Node API.
      "^/api/(faqs|reviews)": { target: NODE_API, changeOrigin: true },
      "/uploads": { target: NODE_API, changeOrigin: true },
      // Everything else now goes to the Node API too. For the old Java API run with VITE_API_TARGET=http://localhost:8082
      "/api": { target: process.env.VITE_API_TARGET || NODE_API, changeOrigin: true },
    },
  },
});

import { defineConfig } from "vite";

const apiTarget = process.env.PROMHUB_API_TARGET?.trim() || "http://localhost:3000";

export default defineConfig({
  server: {
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
});

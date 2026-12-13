import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// For local development with the API run `npx vercel dev` (serves /api/*).
export default defineConfig({
  plugins: [react()],
  build: { sourcemap: false, chunkSizeWarningLimit: 900 },
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({ command }) => ({
  plugins: [react()],
  // The deployable build always uses authenticated API storage.
  define:
    command === "build"
      ? { "import.meta.env.CADENCE_SOURCE": JSON.stringify("database") }
      : {},
}));

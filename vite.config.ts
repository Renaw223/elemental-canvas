import { defineConfig } from "vitest/config";

// base "./" makes every asset path relative. itch.io serves the game from a
// sub-path inside an iframe, so absolute paths ("/assets/...") would break.
export default defineConfig({
  base: "./",
  build: {
    target: "es2020",
    outDir: "dist",
  },
  server: {
    port: 5173,
  },
  test: {
    include: ["tests/**/*.test.ts"],
  },
});

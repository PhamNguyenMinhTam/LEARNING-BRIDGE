import { defineConfig } from "vitest/config";

export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: {
    include: ["{frontend/src,backend/test}/**/*.test.{ts,tsx}"],
  },
});

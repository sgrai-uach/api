import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    env: {
      JWT_SECRET: "vitest-ephemeral-signing-key-sgrai-2026-not-for-prod-use",
      DATABASE_URL: "postgresql://vitest:vitest@localhost:5432/sgrai_test",
      ANTIVIRUS_ENABLED: "false",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});

import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    // Integration tests use their own SQLite file, never the dev database.
    env: { DATABASE_URL: "file:./test.db", ANTHROPIC_API_KEY: "" },
    globalSetup: "./test/global-setup.ts",
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // `server-only` throws outside Next's server bundle; stub it for tests.
      "server-only": path.resolve(import.meta.dirname, "test/server-only-stub.ts"),
    },
  },
});

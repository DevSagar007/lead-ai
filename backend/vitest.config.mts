import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    env: { DATABASE_URL: "file:./test.db", ANTHROPIC_API_KEY: "" },
    globalSetup: "./test/global-setup.ts",
    // Test files share one SQLite file, so they run one at a time.
    fileParallelism: false,
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
});

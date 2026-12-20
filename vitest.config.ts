import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: { environment: "node" },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // `server-only` throws outside Next's server bundle; stub it for tests.
      "server-only": path.resolve(__dirname, "test/server-only-stub.ts"),
    },
  },
});

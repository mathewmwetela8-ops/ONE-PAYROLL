import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const testDb = process.env.TEST_DATABASE_URL ?? "postgres://onepayroll:onepayroll@localhost:5432/onepayroll_test";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./src/test/server-only.ts", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    fileParallelism: false,
    // Server code under test talks to the test database and never sends real messages.
    env: { DATABASE_URL: testDb, DELIVERY_MODE: "test" },
  },
});

import { defineConfig } from "vitest/config";
import dotenv from "dotenv";

// Load the TEST database settings. The tests never touch your development database.
const parsed = dotenv.config({ path: ".env.test" }).parsed || {};

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    env: parsed,
    globalSetup: ["./tests/setup/reset-test-db.js"],
    fileParallelism: false,     // test files share one database, so run them one at a time
    testTimeout: 20000
  }
});

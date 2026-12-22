import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: "test/global-setup.ts",
    // Route tests share one test database, so files run one at a time.
    fileParallelism: false,
  },
});

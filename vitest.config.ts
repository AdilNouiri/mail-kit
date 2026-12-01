import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    exclude: ["**/node_modules/**", "test/assumptions/**", "test/consumers/**"],
    maxWorkers: 4,
    globalSetup: ["test/studio/global-setup.ts"],
  },
});

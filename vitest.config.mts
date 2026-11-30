import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        resolve: {
          tsconfigPaths: true,
        },
        test: {
          name: "main",
          environment: "node",
          include: [
            "src/**/*.test.ts",
            "tests/unit/**/*.test.ts",
            "tests/integration/**/*.test.ts",
          ],
          exclude: ["**/node_modules/**", ".claude/**"],
          setupFiles: ["tests/setup/vitest.setup.ts"],
          clearMocks: true,
          mockReset: true,
          restoreMocks: true,
          testTimeout: 10000,
        },
      },
      "whisper_web",
    ],
  },
});

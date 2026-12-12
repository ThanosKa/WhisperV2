import { defineConfig } from "vitest/config";

const appProject = ({
  name,
  include,
}: {
  name: string;
  include: string[];
}) => ({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    name,
    environment: "node",
    include,
    exclude: ["**/node_modules/**", ".claude/**"],
    setupFiles: ["tests/setup/vitest.setup.ts"],
    clearMocks: true,
    mockReset: true,
    restoreMocks: true,
    testTimeout: 10000,
  },
});

export default defineConfig({
  test: {
    projects: [
      appProject({
        name: "main",
        include: ["src/**/*.test.ts", "tests/unit/**/*.test.ts"],
      }),
      appProject({
        name: "integration",
        include: ["tests/integration/**/*.test.ts"],
      }),
      "whisper_web",
      "packages/ui",
    ],
  },
});

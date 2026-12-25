import { execFileSync } from "node:child_process";
import { describe, expect, test } from "vitest";

describe("src/preload/channel-api.generated.ts", () => {
  test("matches what scripts/generate-preload.js builds from src/shared/ipc-channels.ts", () => {
    expect(() =>
      execFileSync(
        process.execPath,
        ["scripts/generate-preload.js", "--check"],
        {
          stdio: "pipe",
        },
      ),
    ).not.toThrow();
  });
});

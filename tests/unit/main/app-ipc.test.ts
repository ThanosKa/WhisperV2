import { describe, expect, test } from "vitest";
import { registerAppIpc } from "@/main/app-ipc";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "@/tests/support/from-renderer";

describe("registerAppIpc", () => {
  test("registers quit", () => {
    registerAppIpc({ quit: () => undefined });

    expect(channelsRegisteredWith("handle")).toEqual(["quit-application"]);
  });

  test("the quit button quits the app", async () => {
    let quits = 0;
    registerAppIpc({
      quit: () => {
        quits++;
      },
    });

    await fromRenderer({ method: "handle", channel: "quit-application" });

    expect(quits).toBe(1);
  });
});

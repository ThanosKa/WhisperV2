import { describe, expect, test } from "vitest";
import { registerAppIpc } from "@/main/app-ipc";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "@/tests/support/from-renderer";

describe("registerAppIpc", () => {
  test("registers quit", () => {
    registerAppIpc({ quit: () => undefined });

    expect(channelsRegisteredWith("handle")).toEqual(["app:quit-application"]);
  });

  test("the quit button quits the app", async () => {
    let quits = 0;
    registerAppIpc({
      quit: () => {
        quits++;
      },
    });

    await fromRenderer({ method: "handle", channel: "app:quit-application" });

    expect(quits).toBe(1);
  });
});

import { describe, expect, test } from "vitest";
import {
  resumeStranded,
  toastReducer,
  type ToastEvent,
  type ToastState,
} from "@/renderer/recovery-toast/recovery-toast-state";
import { SessionIdSchema } from "@/shared/session-id";

const session = {
  id: SessionIdSchema.parse("stranded-1"),
  title: "Planning",
  started_at: 1,
};

const resumeWith = async (
  handleAction: Parameters<typeof resumeStranded>[0]["handleAction"],
): Promise<ToastState> => {
  let state = toastReducer({ kind: "hidden" }, { kind: "show", session });
  const dispatch = (event: ToastEvent) => {
    state = toastReducer(state, event);
  };
  dispatch({ kind: "resumeStarted" });
  expect(state).toMatchObject({ kind: "shown", resuming: true });
  await resumeStranded({ sessionId: session.id, handleAction, dispatch });
  return state;
};

describe("resume on the recovery toast (B18)", () => {
  test("a resume that main refuses stops the spinner and keeps the toast", async () => {
    expect(
      await resumeWith(async () => ({ success: false, error: "No lease" })),
    ).toEqual({ kind: "shown", session, resuming: false });
  });

  test("a resume whose call to main fails stops the spinner and keeps the toast", async () => {
    expect(
      await resumeWith(async () => {
        throw new Error("No handler registered");
      }),
    ).toEqual({ kind: "shown", session, resuming: false });
  });

  test("a resume that succeeds fades the toast out", async () => {
    expect(await resumeWith(async () => ({ success: true }))).toMatchObject({
      kind: "fadingOut",
    });
  });
});

describe("the recovery toast while it fades", () => {
  const shown: ToastState = { kind: "shown", session, resuming: false };

  test("finalizing fades it out", () => {
    expect(toastReducer(shown, { kind: "finalized" }).kind).toBe("fadingOut");
  });

  test("a new session shows it again, and the old fade cannot hide it", () => {
    const fading = toastReducer(shown, { kind: "fadeOut" });
    const again = toastReducer(fading, { kind: "show", session });
    expect(again).toEqual(shown);
    expect(toastReducer(again, { kind: "fadedOut" })).toEqual(shown);
  });
});

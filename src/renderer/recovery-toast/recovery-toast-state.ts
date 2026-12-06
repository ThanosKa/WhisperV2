import type { EventArgs } from "@/shared/ipc-channels";
import type { ListenResult } from "@/shared/ipc-types";

type StrandedSession = EventArgs["recovery:show-toast"][0];

export type ToastState =
  | { kind: "hidden" }
  | { kind: "shown"; session: StrandedSession; resuming: boolean }
  | { kind: "fadingOut"; session: StrandedSession; resuming: boolean };

export type ToastEvent =
  | { kind: "show"; session: StrandedSession }
  | { kind: "fadeOut" }
  | { kind: "fadedOut" }
  | { kind: "resumeStarted" }
  | { kind: "resumeFailed" }
  | { kind: "finalized" };

export function toastReducer(state: ToastState, event: ToastEvent): ToastState {
  switch (event.kind) {
    case "show":
      return { kind: "shown", session: event.session, resuming: false };
    case "fadeOut":
      return state.kind === "hidden" ? state : { ...state, kind: "fadingOut" };
    case "fadedOut":
      return state.kind === "fadingOut" ? { kind: "hidden" } : state;
    case "resumeStarted":
      return state.kind === "shown" ? { ...state, resuming: true } : state;
    case "resumeFailed":
      return state.kind === "hidden" ? state : { ...state, resuming: false };
    case "finalized":
      return { kind: "hidden" };
  }
}

export async function resumeStranded({
  sessionId,
  handleAction,
  dispatch,
}: {
  sessionId: StrandedSession["id"];
  handleAction: (request: {
    action: "resume";
    sessionId: StrandedSession["id"];
  }) => Promise<ListenResult>;
  dispatch: (event: ToastEvent) => void;
}): Promise<void> {
  try {
    const result = await handleAction({ action: "resume", sessionId });
    dispatch(result.success ? { kind: "fadeOut" } : { kind: "resumeFailed" });
  } catch {
    dispatch({ kind: "resumeFailed" });
  }
}

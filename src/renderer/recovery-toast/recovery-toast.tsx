import { Button } from "@whisper/ui/components/button";
import { StatusIcon } from "@whisper/ui/components/status";
import { useReducer } from "react";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { ResetAfter } from "@/renderer/shared/reset-after";
import { resumeStranded, toastReducer } from "./recovery-toast-state";

const FADE_OUT_MS = 300;

export function RecoveryToast() {
  const [state, dispatch] = useReducer(toastReducer, { kind: "hidden" });

  useIpcEvent({
    channel: "recovery:show-toast",
    listener: (session) => dispatch({ kind: "show", session }),
  });

  if (state.kind === "hidden") return null;

  const fadingOut = state.kind === "fadingOut";

  const resume = async () => {
    if (state.kind !== "shown" || state.resuming) return;
    dispatch({ kind: "resumeStarted" });
    await resumeStranded({
      sessionId: state.session.id,
      handleAction: window.api.recovery.handleAction,
      dispatch,
    });
  };

  const finalize = () => {
    dispatch({ kind: "finalized" });
    window.api.recovery
      .handleAction({ action: "finalize", sessionId: state.session.id })
      .catch(() => undefined);
  };

  return (
    <div
      data-glass="solid"
      className={`flex h-full w-full flex-col justify-between rounded-2xl p-4 font-sans text-foreground ${fadingOut ? "animate-toast-out" : "animate-toast-in"}`}
    >
      {fadingOut && (
        <ResetAfter
          ms={FADE_OUT_MS}
          onElapsed={() => dispatch({ kind: "fadedOut" })}
        />
      )}
      <div className="flex items-center justify-between">
        <div className="flex min-w-0 flex-1 items-center">
          <span
            aria-hidden
            className="mr-2.5 size-2 shrink-0 animate-status-pulse rounded-full bg-warning"
          />
          <div className="min-w-0 flex-1">
            <div className="text-small leading-tight font-medium">
              Resume session?
            </div>
            <div className="mt-0.5 truncate text-caption text-muted-foreground">{`"${state.session.title || "Session"}"`}</div>
          </div>
        </div>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Dismiss"
          className="text-lead text-muted-foreground"
          onClick={() => dispatch({ kind: "fadeOut" })}
        >
          ×
        </Button>
      </div>
      <div className="flex justify-between gap-2">
        <Button
          size="sm"
          variant="secondary"
          aria-label="Resume"
          className="min-w-20"
          disabled={fadingOut || state.resuming}
          onClick={() => void resume()}
        >
          {state.resuming ? (
            <StatusIcon status="running" className="size-3.5" />
          ) : (
            "Resume"
          )}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="min-w-20"
          disabled={fadingOut}
          onClick={finalize}
        >
          Finalize
        </Button>
      </div>
    </div>
  );
}

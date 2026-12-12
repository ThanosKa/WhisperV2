import { useEffectEvent, useReducer, useState, type MouseEvent } from "react";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import { ResetAfter } from "@/renderer/shared/reset-after";
import { resumeStranded, toastReducer } from "./recovery-toast-state";

const FADE_OUT_MS = 300;
const RIPPLE_MS = 600;

type RippleSpot = { id: number; x: number; y: number; size: number };

function Ripple({
  spot,
  onDone,
}: {
  spot: RippleSpot;
  onDone: (id: number) => void;
}) {
  const done = useEffectEvent(() => onDone(spot.id));
  useMountEffect(() => {
    const timer = setTimeout(done, RIPPLE_MS);
    return () => clearTimeout(timer);
  });
  return (
    <span
      className="pointer-events-none absolute block animate-ripple rounded-circle bg-white-a50"
      style={{ width: spot.size, height: spot.size, left: spot.x, top: spot.y }}
    />
  );
}

const SPINNER_RING_DELAYS_S = [0, 0.6, 1.2, 1.8];

function ResumeSpinner() {
  return (
    <span className="relative flex h-4 w-4 items-center justify-center">
      {SPINNER_RING_DELAYS_S.map((delay) => (
        <span
          key={delay}
          className="absolute block animate-spinner-ring rounded-circle border-2 border-white-a90"
          style={{ animationDelay: `${delay}s` }}
        />
      ))}
    </span>
  );
}

const ACTION_BUTTON =
  "relative flex h-7 min-w-20 flex-none items-center justify-center overflow-hidden rounded-window border px-4 py-0 font-sans text-old-caption font-semibold uppercase tracking-[0.3px] cursor-pointer transition-all duration-(--transition-duration-old-fast) ease-css disabled:cursor-not-allowed disabled:opacity-60";

export function RecoveryToast() {
  const [state, dispatch] = useReducer(toastReducer, { kind: "hidden" });
  const [ripples, setRipples] = useState<RippleSpot[]>([]);

  useIpcEvent({
    channel: "recovery:show-toast",
    listener: (session) => dispatch({ kind: "show", session }),
  });

  if (state.kind === "hidden") return null;

  const fadingOut = state.kind === "fadingOut";

  const resume = async (event: MouseEvent<HTMLButtonElement>) => {
    if (state.kind !== "shown" || state.resuming) return;
    dispatch({ kind: "resumeStarted" });
    const rect = event.currentTarget.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const spot = {
      id: event.timeStamp,
      x: event.clientX - rect.left - size / 2,
      y: event.clientY - rect.top - size / 2,
      size,
    };
    setRipples((current) => [...current, spot]);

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

  const removeRipple = (id: number) =>
    setRipples((current) => current.filter((ripple) => ripple.id !== id));

  return (
    <div
      data-glass="solid"
      className={`box-border flex h-full w-full flex-col justify-between rounded-panel p-4 font-sans ${fadingOut ? "animate-toast-out" : "animate-toast-in"}`}
    >
      {fadingOut && (
        <ResetAfter
          ms={FADE_OUT_MS}
          onElapsed={() => dispatch({ kind: "fadedOut" })}
        />
      )}
      <div className="flex items-center justify-between">
        <div className="flex min-w-0 flex-1 items-center">
          <div className="mr-2.5 h-2 w-2 shrink-0 animate-status-pulse rounded-circle bg-old-warning" />
          <div className="min-w-0 flex-1">
            <div className="text-old-small font-medium leading-[1.2] text-white-a95">
              Resume session?
            </div>
            <div className="mt-0.5 truncate text-old-caption text-white-a50">{`"${state.session.title || "Session"}"`}</div>
          </div>
        </div>
        <button
          type="button"
          className="flex h-5.5 w-5.5 shrink-0 cursor-pointer items-center justify-center rounded-old-md border-none bg-white-a5 p-0 font-sans text-old-lead leading-none text-white-a40 transition-all duration-(--transition-duration-old-base) ease-css hover:bg-old-border hover:text-old-foreground"
          onClick={() => dispatch({ kind: "fadeOut" })}
        >
          ×
        </button>
      </div>
      <div className="flex justify-between gap-2">
        <button
          type="button"
          className={`${ACTION_BUTTON} border-white-a20 bg-old-border enabled:hover:border-white-a30 enabled:hover:bg-white-a20 ${state.resuming ? "text-white-a70" : "text-old-foreground"}`}
          disabled={fadingOut || state.resuming}
          onClick={(event) => void resume(event)}
        >
          {state.resuming ? <ResumeSpinner /> : "Resume"}
          {ripples.map((spot) => (
            <Ripple key={spot.id} spot={spot} onDone={removeRipple} />
          ))}
        </button>
        <button
          type="button"
          className={`${ACTION_BUTTON} border-white-a15 bg-transparent text-white-a70 enabled:hover:border-white-a25 enabled:hover:text-white-a90`}
          disabled={fadingOut}
          onClick={finalize}
        >
          Finalize
        </button>
      </div>
    </div>
  );
}

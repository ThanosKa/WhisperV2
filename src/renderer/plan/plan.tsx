import { useState } from "react";
import { openBuyCredits, openPricing } from "@/renderer/shared/external-links";
import { useCredits } from "@/renderer/shared/hooks/use-credits";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import {
  applyCurrentUser,
  applyUserState,
  loadingPlanState,
  planTexts,
  type PlanState,
} from "./plan-usage";

const WRAPPER =
  "relative box-border h-full min-h-15 w-full overflow-hidden rounded-panel border border-white-a25 bg-black-a90 shadow-popover backdrop-blur-[20px] " +
  "before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:rounded-panel before:bg-linear-[135deg,var(--border)_0%,var(--white-a5)_50%,var(--white-a0)_100%] before:content-['']";

const LINE = "m-0 text-caption leading-[1.3] text-white-a70";

const BUTTON =
  "plain-button focus-ring cursor-pointer rounded-sm border px-2.5 py-1 font-sans text-caption whitespace-nowrap text-foreground transition-[background-color] duration-(--transition-duration-fast) ease-css";
const BUTTON_PLAIN = `${BUTTON} border-border bg-white-a5 hover:bg-border`;
const BUTTON_PRIMARY = `${BUTTON} border-blue-500-a60 bg-blue-500-a50 font-semibold hover:bg-blue-500-a65`;

export function Plan() {
  const [state, setState] = useState<PlanState>(loadingPlanState);
  const credits = useCredits();

  useIpcEvent({
    channel: "auth:user-state-changed",
    listener: (userState) => setState(applyUserState({ userState })),
  });

  useMountEffect(() => {
    let cancelled = false;
    void window.api.auth.getCurrentUser().then((userState) => {
      if (cancelled) return;
      setState((current) => applyCurrentUser({ state: current, userState }));
    });
    return () => {
      cancelled = true;
    };
  });

  const texts = planTexts({ state, credits });

  return (
    <div
      className={WRAPPER}
      onMouseEnter={() => window.api.plan.cancelHide()}
      onMouseLeave={() => window.api.plan.hide()}
    >
      <div className="flex h-full flex-col px-4 py-3 font-helvetica-system text-foreground max-[320px]:px-3 max-[320px]:py-2.5">
        {texts.kind === "loading" ? (
          <div className={`${LINE} flex items-center gap-2`}>
            <div className="size-3 animate-spin rounded-circle border border-white-a30 border-t-white-a80" />
            <span>Loading…</span>
          </div>
        ) : (
          <>
            <p className="m-0 mb-1 text-body leading-[1.4] font-medium text-foreground tabular-nums">
              {texts.balance}
            </p>
            {texts.lines.map((line) => (
              <p
                key={line.label}
                className={`${LINE} mt-1 flex justify-between gap-2 tabular-nums`}
              >
                <span>
                  {line.label}
                  {line.note !== null && (
                    <span className="text-white-a50"> · {line.note}</span>
                  )}
                </span>
                <span>{line.amount}</span>
              </p>
            ))}
            <div className="mt-auto flex items-center gap-1.5 pt-2">
              {texts.plan !== null && (
                <span className={`${LINE} mr-auto`}>{texts.plan}</span>
              )}
              {texts.upgrade && (
                <button
                  type="button"
                  className={BUTTON_PLAIN}
                  onClick={openPricing}
                >
                  Upgrade
                </button>
              )}
              <button
                type="button"
                className={`${BUTTON_PRIMARY} ${texts.plan === null ? "ml-auto" : ""}`}
                onClick={openBuyCredits}
              >
                Buy Credits
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

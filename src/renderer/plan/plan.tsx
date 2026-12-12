import { StatusIcon } from "@whisper/ui/components/status";
import { useState } from "react";
import { BusyButton } from "@/renderer/shared/busy-button";
import { CreditsMeter } from "@/renderer/shared/credits-meter";
import {
  openBuyCreditsPage,
  openPricingPage,
} from "@/renderer/shared/external-links";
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
      data-glass="solid"
      className="flex h-full min-h-15 w-full flex-col overflow-hidden rounded-2xl px-4 py-3 font-sans text-foreground"
      onMouseEnter={() => window.api.plan.cancelHide()}
      onMouseLeave={() => window.api.plan.hide()}
    >
      {texts.kind === "loading" ? (
        <div className="flex items-center gap-2 text-caption text-muted-foreground">
          <StatusIcon status="running" className="size-3" />
          <span>Loading…</span>
        </div>
      ) : (
        <>
          <CreditsMeter usage={texts.usage} />
          <div className="mt-auto flex items-center gap-1.5 pt-2">
            {texts.plan !== null && (
              <span className="mr-auto text-caption whitespace-nowrap text-muted-foreground">
                {texts.plan}
              </span>
            )}
            {texts.upgrade && (
              <BusyButton
                size="sm"
                variant="secondary"
                action={openPricingPage}
              >
                Upgrade
              </BusyButton>
            )}
            <BusyButton
              size="sm"
              variant="primary"
              className={texts.plan === null ? "ml-auto" : undefined}
              action={openBuyCreditsPage}
            >
              Buy Credits
            </BusyButton>
          </div>
        </>
      )}
    </div>
  );
}

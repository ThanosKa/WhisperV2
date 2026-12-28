import type { AiSettingsStore } from "@/main/agent/ai-settings";
import type { AgentFailure, AgentFailureCode } from "@/shared/agent-contract";
import type { CreditsStore } from "./credits";

export const FOCUS_REFRESH_EVERY_MS = 30_000;

const STALE_AFTER: ReadonlySet<AgentFailureCode> = new Set([
  "out_of_credits",
  "model_not_allowed",
]);

export type AccountRefresh = ReturnType<typeof createAccountRefresh>;

export function createAccountRefresh({
  credits,
  aiSettings,
  now = Date.now,
}: {
  credits: Pick<CreditsStore, "refresh">;
  aiSettings: Pick<AiSettingsStore, "refresh">;
  now?: () => number;
}) {
  let lastRefresh = Number.NEGATIVE_INFINITY;

  const refresh = () => {
    lastRefresh = now();
    void credits.refresh();
    void aiSettings.refresh();
  };

  return {
    refresh,
    onWindowFocus: () => {
      if (now() - lastRefresh >= FOCUS_REFRESH_EVERY_MS) refresh();
    },
    afterFailure: ({ code }: AgentFailure) => {
      if (STALE_AFTER.has(code)) refresh();
    },
  };
}

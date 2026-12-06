import { useState } from "react";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import type { UserState } from "@/shared/ipc-types";
import { higherPlansUrl, type PlanName } from "@/shared/plan";

export function useHigherPlansUrl(): string | null {
  const [name, setName] = useState<PlanName | null>(null);
  const show = (userState: UserState) =>
    setName(userState.currentUser?.plan?.name ?? null);

  useIpcEvent({ channel: "auth:user-state-changed", listener: show });
  useMountEffect(() => {
    let cancelled = false;
    window.api.auth
      .getCurrentUser()
      .then((userState) => {
        if (!cancelled) show(userState);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  });

  return higherPlansUrl({ name, apiBaseUrl: window.api.env.API_BASE_URL });
}

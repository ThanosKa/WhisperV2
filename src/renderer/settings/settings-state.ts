import type { UserState } from "@/shared/ipc-types";
import { PLAN_LABELS, type Plan } from "@/shared/plan";

export type Account =
  | { kind: "signed-out" }
  | { kind: "signed-in"; email: string | undefined; plan: Plan | null };

export function accountOf({ userState }: { userState: UserState }): Account {
  if (!userState.isLoggedIn) return { kind: "signed-out" };
  return {
    kind: "signed-in",
    email: userState.currentUser?.email || undefined,
    plan: userState.currentUser?.plan ?? null,
  };
}

export function accountSummary({ account }: { account: Account }): {
  title: string;
  detail: string | null;
} {
  switch (account.kind) {
    case "signed-out":
      return { title: "Not logged in", detail: null };
    case "signed-in":
      return {
        title: account.email || "Logged in",
        detail: account.plan && PLAN_LABELS[account.plan.name],
      };
  }
}

export const accountInitial = ({
  account,
}: {
  account: Account;
}): string | null =>
  account.kind === "signed-in" && account.email
    ? (Array.from(account.email)[0] ?? null)
    : null;

export type UpdateStatus = "idle" | "ready" | "failed";

export type UpdateEvent =
  | "app:update-available"
  | "app:update-not-available"
  | "app:update-downloaded"
  | "app:update-error";

export function nextUpdateStatus({
  current,
  event,
}: {
  current: UpdateStatus;
  event: UpdateEvent;
}): UpdateStatus {
  switch (event) {
    case "app:update-available":
    case "app:update-not-available":
      return "idle";
    case "app:update-downloaded":
      return "ready";
    case "app:update-error":
      return current === "ready" ? "ready" : "failed";
  }
}

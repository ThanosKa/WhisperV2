import type { UserState } from "@/shared/ipc-types";
import type { Plan } from "@/shared/plan";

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

export function accountLabel({ account }: { account: Account }): string {
  switch (account.kind) {
    case "signed-out":
      return "Account: Not Logged In";
    case "signed-in":
      return `Account: ${account.email || "Logged In"}`;
  }
}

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

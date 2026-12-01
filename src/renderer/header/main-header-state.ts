import { z } from "zod";
import type { EventArgs } from "@/shared/ipc";
import type { UserState } from "@/shared/ipc-types";

const ListenStatusSchema = z.enum([
  "beforeSession",
  "inSession",
  "paused",
  "afterSession",
]);
export type ListenStatus = z.infer<typeof ListenStatusSchema>;

export function listenStatusOf({
  result,
}: {
  result: EventArgs["listen:changeSessionResult"][0];
}): ListenStatus {
  if (!result.success) return "beforeSession";
  const status = ListenStatusSchema.safeParse(result.nextStatus);
  return status.success ? status.data : "beforeSession";
}

export function listenButtonText({
  status,
}: {
  status: ListenStatus;
}): "Listen" | "Stop" | "Resume" | "Done" {
  switch (status) {
    case "beforeSession":
      return "Listen";
    case "inSession":
      return "Stop";
    case "paused":
      return "Resume";
    case "afterSession":
      return "Done";
  }
}

type SignedInUser = NonNullable<UserState["currentUser"]>;

export function planOf({ user }: { user: SignedInUser }): string {
  return user.plan || "free";
}

const PAID_PLAN_LABELS: Record<string, string> = {
  pro: "Pro plan",
  pro_plus: "Pro Plus plan",
  ultra: "Ultra plan",
};

export function planLabel({ plan }: { plan: string }): string {
  return PAID_PLAN_LABELS[plan.toLowerCase()] ?? "Upgrade to Pro";
}

export function planTooltip({
  plan,
  apiQuota,
}: {
  plan: string;
  apiQuota: SignedInUser["apiQuota"];
}): string {
  if (Object.hasOwn(PAID_PLAN_LABELS, plan.toLowerCase()))
    return "You have unlimited responses.";
  const remaining = apiQuota?.remaining;
  return typeof remaining === "number"
    ? `You have ${remaining} free responses left today.`
    : "Free plan: limited responses.";
}

const DEFAULT_API_BASE_URL = "https://www.app-whisper.com";

export function pricingUrl({
  plan,
  apiBaseUrl,
}: {
  plan: string;
  apiBaseUrl: string;
}): string | null {
  if (plan.toLowerCase() !== "free") return null;
  return `${(apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/$/, "")}/pricing`;
}

export type SttQuota =
  | { kind: "available" }
  | { kind: "exceeded"; resetAt: string | null };

export function sttQuotaOf({
  sttQuota,
}: {
  sttQuota: SignedInUser["sttQuota"];
}): SttQuota | undefined {
  if (!sttQuota) return undefined;
  const remaining = sttQuota.audioSecondsRemaining;
  if (typeof remaining !== "number" || remaining > 0)
    return { kind: "available" };
  const resetAt = sttQuota.resetAt;
  return {
    kind: "exceeded",
    resetAt: typeof resetAt === "string" && resetAt !== "" ? resetAt : null,
  };
}

export function countdownText({
  resetAt,
  now,
}: {
  resetAt: string | null;
  now: number;
}): string {
  if (!resetAt) return "Listen";
  const remaining = new Date(resetAt).getTime() - now;
  if (remaining <= 0) return "Listen";

  const seconds = Math.floor((remaining / 1000) % 60);
  const minutes = Math.floor((remaining / (1000 * 60)) % 60);
  const hours = Math.floor(remaining / (1000 * 60 * 60));
  return `${hours > 0 ? `${hours}hr:` : ""}${minutes}m:${seconds}s`;
}

export type ShortcutKey =
  | { kind: "text"; text: string }
  | { kind: "backslash" };

const KEY_SYMBOLS: Record<string, string> = {
  Cmd: "⌘",
  Command: "⌘",
  Ctrl: "Ctrl",
  Control: "Ctrl",
  Alt: "⌥",
  Option: "⌥",
  Shift: "⇧",
  Enter: "↵",
  Backspace: "⌫",
  Delete: "⌦",
  Tab: "⇥",
  Escape: "⎋",
  Up: "↑",
  Down: "↓",
  Left: "←",
  Right: "→",
};

export function headerShortcutKeys({
  accelerator,
  isMac,
}: {
  accelerator: string | undefined;
  isMac: boolean;
}): ShortcutKey[] {
  if (!accelerator) return [];
  return accelerator
    .replace("CommandOrControl", isMac ? "Cmd" : "Ctrl")
    .split("+")
    .map((key) =>
      key === "\\"
        ? { kind: "backslash" }
        : {
            kind: "text",
            text: (Object.hasOwn(KEY_SYMBOLS, key) && KEY_SYMBOLS[key]) || key,
          },
    );
}

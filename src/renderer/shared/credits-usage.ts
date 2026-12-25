import { creditsText, shortDate } from "@/renderer/shared/credits-text";
import type { CreditSource, Credits } from "@/shared/credits";
import {
  FREE_SIGNUP_CREDITS,
  PLAN_MONTHLY_CREDITS,
  type Plan,
} from "@/shared/plan";

export type UsageTone = "primary" | "warning" | "destructive";

export type CreditsUsage =
  | { kind: "unavailable" }
  | { kind: "balance"; balance: string }
  | {
      kind: "used";
      percent: number;
      label: string;
      caption: string | null;
      tone: UsageTone;
    };

const EXTRA_WORDS = {
  plan: "plan",
  pack: "pack",
  free: "free",
  gift: "gift",
} as const satisfies Record<CreditSource, string>;

const EXTRA_ORDER: CreditSource[] = ["pack", "free", "gift"];

const usedPercent = ({
  remaining,
  allowance,
}: {
  remaining: number;
  allowance: number;
}): number =>
  Math.min(
    100,
    Math.max(0, Math.floor(((allowance - remaining) * 100) / allowance)),
  );

const toneOf = ({
  percent,
  empty,
}: {
  percent: number;
  empty: boolean;
}): UsageTone =>
  empty || percent >= 100
    ? "destructive"
    : percent >= 80
      ? "warning"
      : "primary";

const andList = (words: string[]): string =>
  words.length <= 1
    ? words.join("")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

export function creditsUsage({
  plan,
  credits,
}: {
  plan: Plan | null;
  credits: Credits | null;
}): CreditsUsage {
  if (credits === null) return { kind: "unavailable" };
  if (plan === null)
    return { kind: "balance", balance: creditsText(credits.balance) };

  const pool: CreditSource = plan.name === "free" ? "free" : "plan";
  const poolGrants = credits.grants.filter((grant) => grant.source === pool);
  const remaining = poolGrants.reduce((sum, grant) => sum + grant.remaining, 0);
  const allowance =
    plan.name === "free"
      ? FREE_SIGNUP_CREDITS
      : PLAN_MONTHLY_CREDITS[plan.name];
  const percent = usedPercent({ remaining, allowance });
  const empty = credits.balance <= 0;

  const extras = EXTRA_ORDER.filter(
    (source) =>
      source !== pool &&
      credits.grants.some(
        (grant) => grant.source === source && grant.remaining > 0,
      ),
  ).map((source) => EXTRA_WORDS[source]);
  const renewsAt =
    pool === "plan"
      ? poolGrants.find((grant) => grant.expiresAt !== null)?.expiresAt
      : undefined;

  const caption = [
    empty ? "Out of Credits" : null,
    renewsAt ? `Renews ${shortDate(renewsAt)}` : null,
    extras.length > 0 ? `Plus ${andList(extras)} Credits` : null,
  ].filter((part) => part !== null);

  return {
    kind: "used",
    percent,
    label:
      pool === "plan"
        ? `${percent}% used this month`
        : `${percent}% of free Credits used`,
    caption: caption.length > 0 ? caption.join(" · ") : null,
    tone: toneOf({ percent, empty }),
  };
}

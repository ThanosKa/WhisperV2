import type { CreditSource, Credits } from "@/shared/credits";

export const creditsText = (amount: number): string =>
  `${amount.toLocaleString("en-US")} ${amount === 1 ? "Credit" : "Credits"}`;

export const balanceTooltip = ({
  credits,
}: {
  credits: Credits | null;
}): string =>
  credits === null
    ? "Your Credits balance is not available."
    : `You have ${creditsText(credits.balance)}.`;

export type CreditLine = { label: string; amount: string; note: string | null };

const SOURCE_LABELS = {
  plan: "Plan",
  pack: "Packs",
  free: "Free",
  gift: "Gift",
} as const satisfies Record<CreditSource, string>;

const SOURCE_ORDER: CreditSource[] = ["plan", "pack", "free", "gift"];

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function creditLines({ credits }: { credits: Credits }): CreditLine[] {
  return SOURCE_ORDER.flatMap((source) => {
    const grants = credits.grants.filter((grant) => grant.source === source);
    if (grants.length === 0) return [];
    const total = grants.reduce((sum, grant) => sum + grant.remaining, 0);
    const resetsAt = grants.find(
      (grant) => grant.expiresAt !== null,
    )?.expiresAt;
    return [
      {
        label: SOURCE_LABELS[source],
        amount: creditsText(total),
        note:
          source === "plan" && resetsAt !== undefined && resetsAt !== null
            ? `Resets ${shortDate(resetsAt)}`
            : null,
      },
    ];
  });
}

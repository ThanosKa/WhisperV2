import type { Credits } from "@/shared/credits";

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

export const shortDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

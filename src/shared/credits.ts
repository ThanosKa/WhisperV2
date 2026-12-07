import { z } from "zod";

export const CREDIT_SOURCES = ["plan", "pack", "free", "gift"] as const;
export type CreditSource = (typeof CREDIT_SOURCES)[number];

const CreditGrantSchema = z.object({
  source: z.enum(CREDIT_SOURCES),
  remaining: z.number(),
  expiresAt: z.string().nullable(),
});
export type CreditGrant = z.infer<typeof CreditGrantSchema>;

export const CreditsSchema = z.object({
  balance: z.number(),
  grants: z.array(CreditGrantSchema),
});
export type Credits = z.infer<typeof CreditsSchema>;

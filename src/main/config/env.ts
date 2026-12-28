import { z } from "zod";
import { DEFAULT_API_BASE_URL } from "@/shared/plan";

const EnvSchema = z.object({
  API_BASE_URL: z
    .url()
    .default(DEFAULT_API_BASE_URL)
    .transform((url) => url.replace(/\/$/, "")),
  SONIOX_WS_URL: z.url().optional(),
  NODE_ENV: z.enum(["development", "production", "test"]).optional(),
  ELECTRON_RENDERER_URL: z.url().optional(),
  SEND_ERROR_REPORTS_IN_DEV: z.stringbool().default(false),
});

export type Env = z.infer<typeof EnvSchema>;

const withoutEmptyValues = (source: Record<string, string | undefined>) =>
  Object.fromEntries(
    Object.entries(source).filter(
      ([, value]) => value !== undefined && value !== "",
    ),
  );

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = EnvSchema.safeParse(withoutEmptyValues(source));
  if (!result.success) {
    throw new Error(
      `Invalid environment, fix these variables in .env or the shell:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}

export const env = parseEnv(process.env);

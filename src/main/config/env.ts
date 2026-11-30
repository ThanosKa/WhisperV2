import { z } from "zod";

const DEFAULT_API_BASE_URL = "https://www.app-whisper.com";

const EnvSchema = z.object({
  API_BASE_URL: z
    .url()
    .default(DEFAULT_API_BASE_URL)
    .transform((url) => url.replace(/\/$/, "")),
  STT_RELAY_URL: z.url().optional(),
  NODE_ENV: z.enum(["development", "production", "test"]).optional(),
  OPENAI_TRANSCRIBE_LANG: z.string().optional(),
  // Set by `electron-vite dev` to its renderer dev server; the React windows load from it when set.
  ELECTRON_RENDERER_URL: z.url().optional(),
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

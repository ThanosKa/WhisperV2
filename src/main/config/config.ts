import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";

const log = logger.child({ module: "TuningConfig" });

export const USER_CONFIG_FILE = join(homedir(), ".whisper", "config.json");

const setting = <T extends NonNullable<unknown>>({
  key,
  schema,
  fallback,
}: {
  key: string;
  schema: z.ZodType<T>;
  fallback: NoInfer<T>;
}) =>
  schema
    .catch(({ issues }) => {
      log.warn(
        { key, issues: issues.map((issue) => issue.message) },
        "Ignoring invalid user config value",
      );
      return fallback;
    })
    .default(fallback);

const tuningSchema = z.object({
  sonioxWsUrl: setting({
    key: "sonioxWsUrl",
    schema: z.url(),
    fallback: "wss://stt-rt.soniox.com/transcribe-websocket",
  }),
  analysisStep: setting({
    key: "analysisStep",
    schema: z.number(),
    fallback: 1,
  }),
  maxUtteranceChars: setting({
    key: "maxUtteranceChars",
    schema: z.number(),
    fallback: 200,
  }),
  recapStep: setting({ key: "recapStep", schema: z.number(), fallback: 15 }),
  smartTrigger: setting({
    key: "smartTrigger",
    schema: z.object({
      enabled: z.boolean().optional(),
      minTokenCount: z.number().optional(),
      minCharCount: z.number().optional(),
      maxWaitUtterances: z.number().optional(),
    }),
    fallback: {
      enabled: true,
      minTokenCount: 12,
      minCharCount: 80,
      maxWaitUtterances: 6,
    },
  }),
  questionRound: setting({
    key: "questionRound",
    schema: z.object({
      minWords: z.number().default(4),
      minSecondsApart: z.number().default(10),
    }),
    fallback: { minWords: 4, minSecondsApart: 10 },
  }),
});

export type TuningConfig = z.output<typeof tuningSchema>;

export function tuningConfigFromUserConfig({
  userConfig,
}: {
  userConfig: unknown;
}): TuningConfig {
  const parsed = tuningSchema.safeParse(userConfig);
  return parsed.success ? parsed.data : tuningSchema.parse({});
}

export function readTuningConfig({ file }: { file: string }): TuningConfig {
  return tuningConfigFromUserConfig({ userConfig: readUserConfig({ file }) });
}

function readUserConfig({ file }: { file: string }): unknown {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (err) {
    if (!(err instanceof Error && "code" in err && err.code === "ENOENT"))
      log.warn({ file, error: errorMessage(err) }, "User config unreadable");
    return undefined;
  }
  try {
    const userConfig: unknown = JSON.parse(text);
    log.info({ file }, "User config loaded");
    return userConfig;
  } catch (err) {
    log.warn({ file, error: errorMessage(err) }, "User config is not JSON");
    return undefined;
  }
}

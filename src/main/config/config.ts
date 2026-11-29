import os from "os";
import path from "path";
import fs from "fs";
import { z } from "zod";
import { logger } from "@/main/logger/logger";
import { errorMessage } from "@/main/logger/errors";

const log = logger.child({ module: "Config" });

const SmartTriggerSchema = z.object({
  enabled: z.boolean().optional(),
  minTokenCount: z.number().optional(),
  minCharCount: z.number().optional(),
  maxWaitUtterances: z.number().optional(),
});

const SettingsSchema = z.object({
  sttRelayUrl: z.url(),
  analysisStep: z.number(),
  utteranceSilenceMs: z.number(),
  maxUtteranceChars: z.number(),
  recapStep: z.number(),
  smartTrigger: SmartTriggerSchema,
});

export type Settings = z.infer<typeof SettingsSchema>;

const DEFAULTS: Settings = {
  sttRelayUrl: "wss://websocket-production-395f.up.railway.app",
  analysisStep: 1,
  utteranceSilenceMs: 800,
  maxUtteranceChars: 200,
  recapStep: 15,
  smartTrigger: {
    enabled: true,
    minTokenCount: 12,
    minCharCount: 80,
    maxWaitUtterances: 6,
  },
};

export function settingsFromUserConfig({
  userConfig,
}: {
  userConfig: unknown;
}): Settings {
  const file = z.record(z.string(), z.unknown()).safeParse(userConfig);
  if (!file.success) return SettingsSchema.parse(DEFAULTS);

  const applied: Record<string, unknown> = {};
  for (const [key, schema] of Object.entries(SettingsSchema.shape)) {
    if (!(key in file.data)) continue;
    const value = schema.safeParse(file.data[key]);
    if (value.success) {
      applied[key] = value.data;
    } else {
      log.warn(
        { key, issues: z.prettifyError(value.error) },
        "Ignoring invalid user config value",
      );
    }
  }
  return SettingsSchema.parse({ ...DEFAULTS, ...applied });
}

class Config {
  private config: Settings;

  constructor() {
    this.config = settingsFromUserConfig({ userConfig: this.loadUserConfig() });
  }

  private loadUserConfig(): unknown {
    try {
      const userConfigPath = this.getUserConfigPath();
      if (!fs.existsSync(userConfigPath)) return undefined;
      const userConfig: unknown = JSON.parse(
        fs.readFileSync(userConfigPath, "utf-8"),
      );
      log.info({ userConfigPath }, "User config loaded");
      return userConfig;
    } catch (error) {
      log.warn({ error: errorMessage(error) }, "Failed to load user config");
      return undefined;
    }
  }

  private getUserConfigPath(): string {
    const configDir = path.join(os.homedir(), ".whisper");
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir, { recursive: true });
    }
    return path.join(configDir, "config.json");
  }

  get<K extends keyof Settings>(key: K): Settings[K] {
    return this.config[key];
  }

  set<K extends keyof Settings>({
    key,
    value,
  }: {
    key: K;
    value: Settings[K];
  }): void {
    this.config[key] = value;
  }
}

export const config = new Config();

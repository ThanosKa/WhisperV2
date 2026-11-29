import type Database from "better-sqlite3";
import { createAskRepository } from "@/main/ask/ask-repository";
import { createInsightsRepository } from "@/main/listen/summary/insights-repository";
import { createSttRepository } from "@/main/listen/stt/stt-repository";
import { createSummaryRepository } from "@/main/listen/summary/summary-repository";
import { createSettingsRepository } from "@/main/settings/settings-repository";
import { createPresetRepository } from "./repositories/preset";
import { createSessionRepository } from "./repositories/session";
import { createUserRepository } from "./repositories/user";

/** Every repository over one open database. The composition root builds them once at startup. */
export function createRepositories({ db }: { db: Database.Database }) {
  return {
    session: createSessionRepository({ db }),
    user: createUserRepository({ db }),
    preset: createPresetRepository({ db }),
    ask: createAskRepository({ db }),
    stt: createSttRepository({ db }),
    summary: {
      ...createSummaryRepository({ db }),
      ...createInsightsRepository({ db }),
    },
    settings: createSettingsRepository({ db }),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;

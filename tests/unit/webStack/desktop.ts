import { openDatabase } from "@/main/db/database";
import { createSessionRepository } from "@/main/db/repositories/session";
import {
  createUserRepository,
  type CloudPlan,
} from "@/main/db/repositories/user";
import { createPresetRepository } from "@/main/db/repositories/preset";
import { createAskRepository } from "@/main/ask/ask-repository";
import { createSttRepository } from "@/main/listen/stt/stt-repository";
import { createSummaryRepository } from "@/main/listen/summary/summary-repository";
import { createInsightsRepository } from "@/main/listen/summary/insights-repository";

type PresetNotice = {
  action: string;
  presetId: string;
  title?: string | null;
};

export function createDesktop() {
  const db = openDatabase({ path: ":memory:" });
  const repositories = {
    session: createSessionRepository({ db }),
    user: createUserRepository({ db }),
    preset: createPresetRepository({ db }),
    ask: createAskRepository({ db }),
    stt: createSttRepository({ db }),
    summary: {
      ...createSummaryRepository({ db }),
      ...createInsightsRepository({ db }),
    },
  };
  const signedIn: { id: string | null; cloud: CloudPlan | null } = {
    id: null,
    cloud: null,
  };
  const presetNotices: PresetNotice[] = [];

  const seedSession = ({
    id,
    uid,
    type,
    title,
    startedAt,
    endedAt = null,
  }: {
    id: string;
    uid: string;
    type: "ask" | "listen";
    title: string;
    startedAt: number | null;
    endedAt?: number | null;
  }) => {
    db.prepare(
      "INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).run(id, uid, title, type, startedAt, endedAt, startedAt);
  };

  const seedPreset = ({
    id,
    uid,
    title,
    isDefault,
  }: {
    id: string;
    uid: string;
    title: string;
    isDefault: boolean;
  }) => {
    db.prepare(
      "INSERT INTO prompt_presets (id, uid, title, prompt, is_default, created_at, sync_state, append_text) VALUES (?, ?, ?, ?, ?, ?, 'clean', '')",
    ).run(id, uid, title, `${title} prompt`, isDefault ? 1 : 0, 0);
  };

  const signIn = ({ uid, name }: { uid: string; name: string }) => {
    repositories.user.findOrCreate({
      uid,
      displayName: name,
      email: `${uid}@example.com`,
    });
    signedIn.id = uid;
  };

  return {
    repositories,
    signedIn,
    presetNotices,
    seedSession,
    seedPreset,
    signIn,
    close: () => db.close(),
  };
}

export type Desktop = ReturnType<typeof createDesktop>;

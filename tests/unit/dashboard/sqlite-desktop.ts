import { openDatabase } from "@/main/db/database";
import type { CurrentUser, UserProfile } from "@/main/auth/current-user";
import { createRepositories } from "@/main/db/create-repositories";

type PresetNotice = {
  action: string;
  presetId: string;
  title?: string | null;
};

export function createDesktop() {
  const db = openDatabase({ path: ":memory:" });
  const repositories = createRepositories({ db });
  let user: CurrentUser = { kind: "signedOut" };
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

  const signIn = ({
    uid,
    name,
    plan,
  }: { uid: string; name: string } & Pick<UserProfile, "plan">) => {
    const email = `${uid}@example.com`;
    user = {
      kind: "signedIn",
      profile: { uid, displayName: name, email, plan },
      sessionUuid: `session-${uid}`,
    };
  };

  return {
    repositories,
    currentUser: (): CurrentUser => user,
    signOut: () => {
      user = { kind: "signedOut" };
    },
    presetNotices,
    seedSession,
    signIn,
    breakTable: (table: "ai_messages" | "summaries") => {
      db.exec(`DROP TABLE ${table}`);
    },
    close: () => db.close(),
  };
}

export type Desktop = ReturnType<typeof createDesktop>;

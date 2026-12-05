import { nowSeconds } from "@/main/db/now-seconds";
import type { PresetChanges } from "@/main/db/repositories/preset";
import type { SessionRow } from "@/main/db/repositories/session";
import type { UserRow } from "@/main/db/repositories/user";
import type { WebAppDependencies } from "@/main/webStack/desktop-data";
import type { ResolvedPreset } from "@/shared/preset";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";
import type { FixtureState } from "../../../whisper_web/__tests__/support/fixture";

export type MemoryRepositories = WebAppDependencies["repositories"];

type SessionSeed = FixtureState["details"][string];

// In-memory stand-in for createRepositories({ db }). It returns the same shapes
// as the SQLite repositories, in the same order, so the real Hono routes run on it.
export function createMemoryRepositories({
  state,
  users,
}: {
  state: FixtureState;
  users: UserRow[];
}): MemoryRepositories {
  let sessions: SessionRow[] = state.sessions.map((s) => ({ ...s }));
  let details: Record<string, SessionSeed> = structuredClone(state.details);
  const userRows = new Map(users.map((u) => [u.uid, { ...u }]));
  const presets: ResolvedPreset[] = state.presets.map((p) => ({ ...p }));
  let created = 0;

  const getById = (id: string): SessionRow | undefined =>
    sessions.find((s) => s.id === id);

  const changeSession = (id: string, change: Partial<SessionRow>) => {
    const session = getById(id);
    if (!session) return { changes: 0 };
    Object.assign(session, change);
    return { changes: 1 };
  };

  const session: MemoryRepositories["session"] = {
    getById,
    create({ userId, type = "ask" }) {
      if (!userId) return null;
      created += 1;
      const id = SessionIdSchema.parse(`mem-session-${created}`);
      const now = nowSeconds();
      sessions.push({
        id,
        uid: userId,
        title: `Session #${created}`,
        session_type: type,
        started_at: now,
        ended_at: null,
        sync_state: null,
        updated_at: now,
      });
      return id;
    },
    getAllByUserId({ userId }) {
      if (!userId) return [];
      return sessions
        .filter((s) => s.uid === userId)
        .sort((a, b) => (b.started_at ?? 0) - (a.started_at ?? 0));
    },
    updateTitle: ({ id, title }) => changeSession(id, { title }),
    deleteWithRelatedData(id: SessionId) {
      sessions = sessions.filter((s) => s.id !== id);
      details = Object.fromEntries(
        Object.entries(details).filter(([key]) => key !== id),
      );
      return { success: true };
    },
    end: (id) =>
      changeSession(id, { ended_at: nowSeconds(), updated_at: nowSeconds() }),
    updateType: ({ id, type }) =>
      changeSession(id, { session_type: type, updated_at: nowSeconds() }),
    touch: (id) => changeSession(id, { updated_at: nowSeconds() }),
    getOrCreateActive({ userId, requestedType = "ask" }) {
      const active = sessions.find((s) => s.uid === userId && !s.ended_at);
      return active?.id ?? session.create({ userId, type: requestedType });
    },
    endAllActiveSessions({ userId }) {
      const open = sessions.filter((s) => s.uid === userId && !s.ended_at);
      open.forEach((s) => (s.ended_at = nowSeconds()));
      return { changes: open.length };
    },
    findLatestUnfinishedListen: ({ userId }) =>
      sessions
        .filter(
          (s) =>
            s.uid === userId && s.session_type === "listen" && !s.ended_at,
        )
        .sort((a, b) => (b.started_at ?? 0) - (a.started_at ?? 0))[0],
  };

  const user: MemoryRepositories["user"] = {
    getById: ({ userId }) => (userId ? userRows.get(userId) : null),
    findOrCreate(newUser) {
      if (!newUser || !newUser.uid) {
        throw new Error("User object and uid are required");
      }
      const row: UserRow = {
        uid: newUser.uid,
        display_name: newUser.displayName || "User",
        email: newUser.email || "no-email@example.com",
        created_at: userRows.get(newUser.uid)?.created_at ?? nowSeconds(),
        auto_update_enabled:
          userRows.get(newUser.uid)?.auto_update_enabled ?? null,
      };
      userRows.set(row.uid, row);
      return row;
    },
    update({ userId, displayName }) {
      const row = userId ? userRows.get(userId) : undefined;
      if (!row) return userId ? { changes: 0 } : null;
      row.display_name = displayName;
      return { changes: 1 };
    },
    deleteById({ userId }) {
      if (userId) {
        userRows.delete(userId);
        sessions = sessions.filter((s) => s.uid !== userId);
      }
      return { success: true };
    },
  };

  const visiblePresets = (userId: string | null) =>
    presets.filter((p) => p.is_default === 1 || (!!userId && p.uid === userId));

  const preset: MemoryRepositories["preset"] = {
    getPresets: ({ userId }) =>
      visiblePresets(userId).sort(
        (a, b) =>
          b.is_default - a.is_default ||
          (a.title < b.title ? -1 : a.title > b.title ? 1 : 0),
      ),
    getById: ({ id }) => presets.find((p) => p.id === id) ?? null,
    findUserPresetByTitle: ({ title, userId }) =>
      presets.find(
        (p) =>
          p.uid === userId &&
          p.is_default === 0 &&
          p.title.toLowerCase() === title.toLowerCase(),
      ) ?? null,
    update({ id, changes }: { id: string; changes: PresetChanges }) {
      const current = presets.find((p) => p.id === id);
      if (!current) throw new Error("Preset not found");
      if (
        current.is_default === 1 &&
        changes.prompt !== undefined &&
        changes.prompt !== current.prompt
      ) {
        throw new Error("Cannot modify prompt for default presets");
      }
      if (changes.title !== undefined) current.title = changes.title;
      if (changes.prompt !== undefined) current.prompt = changes.prompt;
      if (changes.append_text !== undefined) {
        current.append_text = changes.append_text ?? "";
      }
      current.sync_state = "dirty";
      return { changes: 1 };
    },
  };

  return {
    session,
    user,
    preset,
    ask: {
      getAllAiMessagesBySessionId: (id) => details[id]?.ai_messages ?? [],
    },
    stt: {
      getAllTranscriptsBySessionId: (id) => details[id]?.transcripts ?? [],
    },
    summary: {
      getSummaryBySessionId: (id) => details[id]?.summary ?? null,
      getAllInsightsBySessionId: () => [],
    },
  };
}

const boom = (name: string) => () => {
  throw new Error(`memory repositories: ${name} failed on purpose`);
};

// Every method throws, so each route answers its own 500.
export function createFailingRepositories(): MemoryRepositories {
  return {
    session: {
      getById: boom("session.getById"),
      create: boom("session.create"),
      getAllByUserId: boom("session.getAllByUserId"),
      updateTitle: boom("session.updateTitle"),
      deleteWithRelatedData: boom("session.deleteWithRelatedData"),
      end: boom("session.end"),
      updateType: boom("session.updateType"),
      touch: boom("session.touch"),
      getOrCreateActive: boom("session.getOrCreateActive"),
      endAllActiveSessions: boom("session.endAllActiveSessions"),
      findLatestUnfinishedListen: boom("session.findLatestUnfinishedListen"),
    },
    user: {
      getById: boom("user.getById"),
      findOrCreate: boom("user.findOrCreate"),
      update: boom("user.update"),
      deleteById: boom("user.deleteById"),
    },
    preset: {
      getPresets: boom("preset.getPresets"),
      getById: boom("preset.getById"),
      findUserPresetByTitle: boom("preset.findUserPresetByTitle"),
      update: boom("preset.update"),
    },
    ask: { getAllAiMessagesBySessionId: boom("ask.messages") },
    stt: { getAllTranscriptsBySessionId: boom("stt.transcripts") },
    summary: {
      getSummaryBySessionId: boom("summary.get"),
      getAllInsightsBySessionId: boom("summary.insights"),
    },
  };
}

// Signed in, but the data tables fail: the user row still reads, so the
// dashboard shows its pages and then meets the errors.
export function createFailingDataRepositories(
  working: MemoryRepositories,
): MemoryRepositories {
  const failing = createFailingRepositories();
  return { ...failing, user: working.user };
}

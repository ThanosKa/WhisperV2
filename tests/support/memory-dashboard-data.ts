import type {
  DashboardData,
  DashboardProfile,
  SessionDetails,
} from "@/main/webStack/dashboard-data";
import type { SessionRow } from "@/main/db/repositories/session";
import { DEFAULT_PRESETS } from "@/main/presets/default-presets";
import type { ResolvedPreset } from "@/shared/preset";

export type SessionContent = Omit<SessionDetails, "session">;

export type MemoryDesktop = {
  user: DashboardProfile | null;
  sessions: SessionRow[];
  content: Record<string, Partial<SessionContent>>;
  presets: ResolvedPreset[];
  appendTexts?: Record<string, Record<string, string>>;
};

const newestFirst = (a: SessionRow, b: SessionRow) =>
  (b.started_at ?? Number.NEGATIVE_INFINITY) -
  (a.started_at ?? Number.NEGATIVE_INFINITY);

const byDefaultThenTitle = (a: ResolvedPreset, b: ResolvedPreset) =>
  b.is_default - a.is_default ||
  (a.title < b.title ? -1 : a.title > b.title ? 1 : 0);

export const defaultPresetRows = (): ResolvedPreset[] =>
  DEFAULT_PRESETS.map(({ id, title, prompt }) => ({
    id,
    uid: "",
    title,
    prompt,
    is_default: 1,
    created_at: null,
    sync_state: null,
    append_text: "",
  }));

export function createMemoryDashboardData(
  desktop: MemoryDesktop,
): DashboardData {
  const defaults = () => desktop.presets.filter((p) => p.is_default === 1);
  const ownSession = (sessionId: string) =>
    desktop.sessions.find(
      (s) => s.id === sessionId && !!desktop.user && s.uid === desktop.user.uid,
    ) ?? null;

  const sessions = () =>
    desktop.user
      ? desktop.sessions
          .filter((s) => s.uid === desktop.user?.uid)
          .sort(newestFirst)
      : [];

  return {
    profile: () => desktop.user,
    sessions,
    questionCount: () =>
      sessions().reduce(
        (count, s) =>
          count +
          (desktop.content[s.id]?.ai_messages ?? []).filter(
            (m) => m.role === "user",
          ).length,
        0,
      ),
    meetingSummaries: () =>
      sessions()
        .filter((s) => s.session_type === "listen")
        .flatMap((s) => desktop.content[s.id]?.summary ?? []),
    sessionDetails: (sessionId) => {
      const session = ownSession(sessionId);
      if (!session) return null;
      const content = desktop.content[sessionId] ?? {};
      return {
        session,
        transcripts: content.transcripts ?? [],
        ai_messages: content.ai_messages ?? [],
        summary: content.summary ?? null,
        insights: session.ended_at ? null : (content.insights ?? []),
      };
    },
    presets: () => {
      const appended = desktop.user
        ? desktop.appendTexts?.[desktop.user.uid]
        : undefined;
      return defaults()
        .sort(byDefaultThenTitle)
        .map((p) => ({
          ...p,
          append_text: appended?.[p.id] ?? p.append_text,
        }));
    },
    renameSession: ({ sessionId, title }) => {
      const session = ownSession(sessionId);
      if (!session) return null;
      session.title = title;
      return { changes: 1 };
    },
    deleteSession: (sessionId) => {
      if (!ownSession(sessionId)) return null;
      desktop.sessions = desktop.sessions.filter((s) => s.id !== sessionId);
      delete desktop.content[sessionId];
      return { success: true };
    },
    updatePreset: ({ id, changes }) => {
      const preset = defaults().find((p) => p.id === id);
      if (!preset) throw new Error("Preset not found");
      if (changes.prompt !== undefined && changes.prompt !== preset.prompt) {
        throw new Error("Cannot modify prompt for default presets");
      }
      if (changes.append_text === undefined) return;
      if (!desktop.user) throw new Error("Not signed in");
      const { uid } = desktop.user;
      desktop.appendTexts = {
        ...desktop.appendTexts,
        [uid]: {
          ...desktop.appendTexts?.[uid],
          [id]: changes.append_text ?? "",
        },
      };
    },
  };
}

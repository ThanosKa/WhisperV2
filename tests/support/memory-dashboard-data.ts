import type {
  DashboardData,
  DashboardProfile,
} from "@/main/dashboard/dashboard-data";
import type { ConversationDetails } from "@/main/db/conversations";
import type { SessionRow } from "@/main/db/repositories/session";
import { DEFAULT_PRESETS } from "@/main/presets/default-presets";
import type { ResolvedPreset } from "@/shared/preset";
import type { SessionId } from "@/shared/session-id";

export type SessionContent = Omit<ConversationDetails, "session">;

export type MemoryDesktop = {
  user: DashboardProfile | null;
  sessions: SessionRow[];
  content: Record<string, Partial<SessionContent>>;
  appendTexts?: Record<string, Record<string, string>>;
  live?: SessionId | null;
};

const newestFirst = (a: SessionRow, b: SessionRow) =>
  (b.started_at ?? Number.NEGATIVE_INFINITY) -
  (a.started_at ?? Number.NEGATIVE_INFINITY);

export const defaultPresetRows = (): ResolvedPreset[] =>
  DEFAULT_PRESETS.map(({ id, title, prompt }) => ({
    id,
    title,
    prompt,
    append_text: "",
  }));

export function createMemoryDashboardData(
  desktop: MemoryDesktop,
): DashboardData {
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
    liveSessionId: () => desktop.live ?? null,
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
      return defaultPresetRows().map((p) => ({
        ...p,
        append_text: appended?.[p.id] ?? "",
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
      const preset = defaultPresetRows().find((p) => p.id === id);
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

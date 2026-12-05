import type {
  DashboardData,
  DashboardProfile,
  SessionDetails,
} from "@/main/webStack/dashboard-data";
import type { SessionRow } from "@/main/db/repositories/session";
import type { ResolvedPreset } from "@/shared/preset";

export type SessionContent = Omit<SessionDetails, "session">;

export type MemoryDesktop = {
  user: DashboardProfile | null;
  sessions: SessionRow[];
  content: Record<string, Partial<SessionContent>>;
  presets: ResolvedPreset[];
};

const newestFirst = (a: SessionRow, b: SessionRow) =>
  (b.started_at ?? Number.NEGATIVE_INFINITY) -
  (a.started_at ?? Number.NEGATIVE_INFINITY);

const byDefaultThenTitle = (a: ResolvedPreset, b: ResolvedPreset) =>
  b.is_default - a.is_default ||
  (a.title < b.title ? -1 : a.title > b.title ? 1 : 0);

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
    presets: () =>
      desktop.presets
        .filter(
          (p) =>
            p.is_default === 1 ||
            (!!desktop.user && p.uid === desktop.user.uid),
        )
        .sort(byDefaultThenTitle),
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
      const preset = desktop.presets.find((p) => p.id === id);
      if (!preset) throw new Error("Preset not found");
      if (preset.is_default === 1) {
        if (changes.prompt !== undefined && changes.prompt !== preset.prompt) {
          throw new Error("Cannot modify prompt for default presets");
        }
      } else if (!desktop.user || preset.uid !== desktop.user.uid) {
        throw new Error("Preset not found or permission denied.");
      }
      if (changes.title !== undefined) preset.title = changes.title;
      if (changes.prompt !== undefined) preset.prompt = changes.prompt;
      if (changes.append_text !== undefined) {
        preset.append_text = changes.append_text ?? "";
      }
      preset.sync_state = "dirty";
    },
  };
}

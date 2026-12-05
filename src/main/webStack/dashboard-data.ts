import type { AiMessageRow } from "@/main/ask/ask-repository";
import type { PresetChanges } from "@/main/db/repositories/preset";
import type { SessionRow } from "@/main/db/repositories/session";
import type { mergeCloudPlan, UserRow } from "@/main/db/repositories/user";
import type { TranscriptRow } from "@/main/listen/stt/stt-repository";
import type { Insight } from "@/main/listen/summary/insights-repository";
import type { SummaryRow } from "@/main/listen/summary/summary-repository";
import type { ResolvedPreset } from "@/shared/preset";
import type { SessionId } from "@/shared/session-id";

export type DashboardProfile = NonNullable<
  ReturnType<typeof mergeCloudPlan<UserRow>>
>;

export type SessionDetails = {
  session: SessionRow;
  transcripts: TranscriptRow[];
  ai_messages: AiMessageRow[];
  summary: SummaryRow | null;
  insights: Insight[] | null;
};

export type DashboardData = {
  profile: () => DashboardProfile | null;
  sessions: () => SessionRow[];
  questionCount: () => number;
  meetingSummaries: () => SummaryRow[];
  sessionDetails: (sessionId: SessionId) => SessionDetails | null;
  presets: () => ResolvedPreset[];
  renameSession: (rename: {
    sessionId: SessionId;
    title: string;
  }) => { changes: number } | null;
  deleteSession: (sessionId: SessionId) => { success: true } | null;
  updatePreset: (update: { id: string; changes: PresetChanges }) => void;
};

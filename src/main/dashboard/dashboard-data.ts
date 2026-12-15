import type { AiMessageRow } from "@/main/db/conversations";
import type { PresetChanges } from "@/main/db/repositories/preset";
import type { SessionRow } from "@/main/db/repositories/session";
import type { TranscriptRow } from "@/main/db/conversations";
import type { Insight } from "@/main/db/conversations";
import type { SummaryRow } from "@/main/db/conversations";
import type { ResolvedPreset } from "@/shared/preset";
import type { SessionId } from "@/shared/session-id";

export type DashboardProfile = {
  uid: string;
  display_name: string;
  email: string;
  plan: string | null;
};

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
  liveSessionId: () => SessionId | null;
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

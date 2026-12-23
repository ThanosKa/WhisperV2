import type { ConversationDetails, SummaryRow } from "@/main/db/conversations";
import type { PresetChanges } from "@/main/db/repositories/preset";
import type { SessionRow } from "@/main/db/repositories/session";
import type { ResolvedPreset } from "@/shared/preset";
import type { SessionId } from "@/shared/session-id";

export type DashboardProfile = {
  uid: string;
  display_name: string;
  email: string;
  plan: string | null;
};

export type DashboardData = {
  profile: () => DashboardProfile | null;
  sessions: () => SessionRow[];
  liveSessionId: () => SessionId | null;
  questionCount: () => number;
  meetingSummaries: () => SummaryRow[];
  sessionDetails: (sessionId: SessionId) => ConversationDetails | null;
  presets: () => ResolvedPreset[];
  renameSession: (rename: {
    sessionId: SessionId;
    title: string;
  }) => { changes: number } | null;
  deleteSession: (sessionId: SessionId) => { success: true } | null;
  updatePreset: (update: { id: string; changes: PresetChanges }) => void;
};

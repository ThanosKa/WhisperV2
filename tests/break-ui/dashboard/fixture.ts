import { createHash } from "node:crypto";
import type { DashboardProfile } from "@/main/dashboard/dashboard-data";
import type {
  AiMessageRow,
  Insight,
  SummaryRow,
  TranscriptRow,
} from "@/main/db/conversations";
import type { SessionRow } from "@/main/db/repositories/session";
import type { DefaultPresetId } from "@/main/presets/default-presets";
import type {
  MemoryDesktop,
  SessionContent,
} from "@/tests/support/memory-dashboard-data";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";
import {
  DEMO_CONVERSATIONS,
  manyConversations,
  ONE_CONVERSATION,
  WORST_CONVERSATIONS,
  type Conversation,
  type Summary,
  type Turn,
} from "./conversations";

export const DATA_SETS = ["demo", "worst", "empty", "one", "many"] as const;
export type DataSet = (typeof DATA_SETS)[number];

export const MODEL = "claude-sonnet-5-6";

export const SECONDS_PER_TURN = 60;
const SECONDS_TO_ANSWER = 5;
const SECONDS_PER_LINE = 8;

const CONVERSATIONS = {
  demo: () => DEMO_CONVERSATIONS,
  worst: () => WORST_CONVERSATIONS,
  empty: () => [],
  one: () => ONE_CONVERSATION,
  many: manyConversations,
} satisfies Record<DataSet, () => Conversation[]>;

const PROFILES = {
  demo: {
    display_name: "Jane Doe",
    email: "jane@acme.example.com",
    plan: "pro",
  },
  worst: {
    display_name: "Aleksandra Wiśniewska-Kowalczyk Montgomery III",
    email: "bartholomew.fitzgerald@northwind-industries-holdings.example.com",
    plan: "pro_plus",
  },
  empty: { display_name: "  ", email: "", plan: null },
  one: { display_name: "🦊 Fox", email: "jo@example.com", plan: "free" },
  many: {
    display_name: "نور الهدى عبد الرحمن",
    email: "noor@example.com",
    plan: "ultra",
  },
} satisfies Record<DataSet, Omit<DashboardProfile, "uid">>;

const LONGEST_PRESET_TEXT = 2_000;

const longestText = (): string => {
  const paragraph =
    "Role: account manager for Northwind Industries Holdings, the night shift included.\n\nWrite in short sentences. Never promise a date. Link to https://docs.example.com/organizations/northwind-industries-holdings/guides/seats/transfer?section=night-shift&version=2031-04-02 when someone asks about seats.\n\n- Greek customers get Greek answers: «Καλημέρα σας»\n- Say **no** politely\n\n";
  return paragraph
    .repeat(Math.ceil(LONGEST_PRESET_TEXT / paragraph.length))
    .slice(0, LONGEST_PRESET_TEXT - 1)
    .concat(".");
};

const PRESET_TEXTS = {
  demo: { meetings: "Role: product manager. Keep answers short." },
  worst: {
    "customer-support": `Role: ${"👩‍👩‍👧‍👦".repeat(12)} family support`,
    meetings: longestText(),
    recruiting: "الدور: مسؤولة توظيف. أجب باللغة العربية دائمًا.",
    sales:
      "https://docs.example.com/organizations/northwind-industries-holdings/guides/seats/transfer/night-shift",
    school: "Jo",
  },
  empty: {},
  one: { school: "x" },
  many: {},
} satisfies Record<DataSet, Partial<Record<DefaultPresetId, string>>>;

const idOf = ({ uid, key }: { uid: string; key: string }): string =>
  createHash("sha256")
    .update(JSON.stringify([uid, key]))
    .digest("hex")
    .slice(0, 32)
    .replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");

const messagesOf = ({
  turns,
  sessionId,
  from,
}: {
  turns: Turn[];
  sessionId: SessionId;
  from: number;
}): AiMessageRow[] =>
  turns.flatMap(({ question, answer }, index) => {
    const row = ({
      role,
      content,
      at,
    }: {
      role: "user" | "assistant";
      content: string;
      at: number;
    }): AiMessageRow => ({
      id: `${sessionId}-${index}-${role}`,
      session_id: sessionId,
      sent_at: at,
      role,
      content,
      tokens: null,
      model: MODEL,
      created_at: at,
    });
    const askedAt = from + index * SECONDS_PER_TURN;
    const asked = row({ role: "user", content: question, at: askedAt });
    if (answer.kind === "none") return [asked];
    return [
      asked,
      row({
        role: "assistant",
        content: answer.text,
        at: askedAt + SECONDS_TO_ANSWER,
      }),
    ];
  });

const summaryRow = ({
  summary,
  sessionId,
  at,
}: {
  summary: Summary;
  sessionId: SessionId;
  at: number;
}): SummaryRow => ({
  session_id: sessionId,
  generated_at: at,
  model: MODEL,
  text: summary.text,
  tldr: summary.tldr,
  bullet_json: JSON.stringify(summary.keyPoints),
  action_json: JSON.stringify(summary.actionItems),
  tokens_used: null,
  updated_at: at,
});

export type SeededConversation = {
  conversation: Conversation;
  session: SessionRow;
  content: SessionContent;
};

const seeded = ({
  conversation,
  uid,
  now,
}: {
  conversation: Conversation;
  uid: string;
  now: number;
}): SeededConversation => {
  const { key, title, secondsAgo } = conversation;
  const sessionId = SessionIdSchema.parse(idOf({ uid, key }));
  const from = now - secondsAgo;
  const session = ({ endedAt }: { endedAt: number | null }): SessionRow => ({
    id: sessionId,
    uid,
    title,
    session_type: conversation.kind,
    started_at: from,
    ended_at: endedAt,
    updated_at: endedAt ?? from,
  });

  switch (conversation.kind) {
    case "ask": {
      const { turns } = conversation;
      return {
        conversation,
        session: session({ endedAt: from + turns.length * SECONDS_PER_TURN }),
        content: {
          transcripts: [],
          ai_messages: messagesOf({ turns, sessionId, from }),
          summary: null,
          insights: null,
        },
      };
    }
    case "listen": {
      const { state, lines, questions, summary, insights } = conversation;
      const endedAt = state.kind === "ended" ? from + state.seconds : null;
      return {
        conversation,
        session: session({ endedAt }),
        content: {
          transcripts: lines.map(({ speaker, text }, index): TranscriptRow => {
            const at = from + index * SECONDS_PER_LINE;
            return {
              id: `${sessionId}-${index}`,
              session_id: sessionId,
              start_at: at,
              end_at: null,
              speaker,
              text,
              lang: null,
              created_at: at,
            };
          }),
          ai_messages: messagesOf({ turns: questions, sessionId, from }),
          summary:
            summary && summaryRow({ summary, sessionId, at: endedAt ?? from }),
          insights: insights.map((payload, round): Insight => ({
            id: `${sessionId}-${round}`,
            session_id: sessionId,
            analysis_round: round + 1,
            payload_json: JSON.stringify(payload),
            created_at: from,
            payload,
          })),
        },
      };
    }
    default: {
      const never: never = conversation;
      return never;
    }
  }
};

export type DashboardFixture = {
  user: DashboardProfile;
  conversations: SeededConversation[];
  presetTexts: Record<string, string>;
};

export const dashboardFixture = ({
  dataSet,
  uid,
  now,
}: {
  dataSet: DataSet;
  uid: string;
  now: number;
}): DashboardFixture => ({
  user: { uid, ...PROFILES[dataSet] },
  conversations: CONVERSATIONS[dataSet]().map((conversation) =>
    seeded({ conversation, uid, now }),
  ),
  presetTexts: PRESET_TEXTS[dataSet],
});

export const memoryDesktopOf = ({
  user,
  conversations,
  presetTexts,
}: DashboardFixture): MemoryDesktop => ({
  user,
  sessions: conversations.map(({ session }) => session),
  content: Object.fromEntries(
    conversations.map(({ session, content }) => [session.id, content]),
  ),
  appendTexts: { [user.uid]: presetTexts },
  live:
    conversations.find(
      ({ conversation }) =>
        conversation.kind === "listen" && conversation.state.kind === "live",
    )?.session.id ?? null,
});

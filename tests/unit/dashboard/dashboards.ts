import { randomUUID } from "node:crypto";
import { logger } from "@/main/logger/logger";
import { createCurrentUserData } from "@/main/dashboard/current-user-data";
import type { DashboardData } from "@/main/dashboard/dashboard-data";
import {
  AskRoleSchema,
  SpeakerSchema,
  type InsightPayload,
} from "@/main/db/conversations";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";
import {
  createMemoryDashboardData,
  type MemoryDesktop,
} from "@/tests/support/memory-dashboard-data";
import { createDesktop } from "./sqlite-desktop";

type SessionSeed = {
  id: string;
  uid: string;
  type: "ask" | "listen";
  title: string;
  startedAt: number | null;
  endedAt?: number | null;
};

export type DashboardDriver = {
  data: DashboardData;
  signIn: (user: { uid: string; name: string; plan?: string }) => void;
  signOut: () => void;
  seedSession: (session: SessionSeed) => void;
  addAiMessage: (m: {
    sessionId: string;
    role: string;
    content: string;
  }) => void;
  addTranscript: (t: {
    sessionId: string;
    speaker: string;
    text: string;
    at?: number;
  }) => void;
  setLive: (sessionId: string | null) => void;
  saveSummary: (s: {
    sessionId: string;
    tldr: string;
    text: string;
    bulletJson?: string;
    actionJson?: string;
  }) => void;
  saveInsight: (i: {
    sessionId: string;
    analysisRound: number;
    payload: InsightPayload;
  }) => void;
  close: () => void;
};

const sqliteDashboard = (): DashboardDriver => {
  const desktop = createDesktop();
  const { repositories } = desktop;
  let live: SessionId | null = null;
  return {
    data: createCurrentUserData({
      repositories,
      currentUser: desktop.currentUser,
      liveSessionId: () => live,
      log: logger,
    }),
    setLive: (sessionId) => {
      live = sessionId === null ? null : SessionIdSchema.parse(sessionId);
    },
    signIn: desktop.signIn,
    signOut: desktop.signOut,
    seedSession: desktop.seedSession,
    addAiMessage: ({ sessionId, role, content }) =>
      void repositories.conversations.record.askTurn({
        sessionId: SessionIdSchema.parse(sessionId),
        role: AskRoleSchema.parse(role),
        content,
      }),
    addTranscript: ({ sessionId, speaker, text, at }) => {
      if (at !== undefined) {
        desktop.seedTranscript({ sessionId, speaker, text, at });
        return;
      }
      repositories.conversations.record.transcript({
        sessionId: SessionIdSchema.parse(sessionId),
        stream: SpeakerSchema.parse(speaker) === "Me" ? "me" : "them",
        text,
      });
    },
    saveSummary: ({
      sessionId,
      tldr,
      text,
      bulletJson = "[]",
      actionJson = "[]",
    }) =>
      repositories.conversations.record.summary({
        sessionId: SessionIdSchema.parse(sessionId),
        tldr,
        text,
        bullet_json: bulletJson,
        action_json: actionJson,
      }),
    saveInsight: ({ sessionId, analysisRound, payload }) =>
      void repositories.conversations.record.insights({
        sessionId: SessionIdSchema.parse(sessionId),
        analysisRound,
        payload,
      }),
    close: desktop.close,
  };
};

const memoryDashboard = (): DashboardDriver => {
  const desktop: MemoryDesktop = {
    user: null,
    sessions: [],
    content: {},
    appendTexts: {},
  };
  let clock = 0;
  const tick = () => (clock += 1);
  const contentOf = (sessionId: string) => (desktop.content[sessionId] ??= {});
  return {
    data: createMemoryDashboardData(desktop),
    signIn: ({ uid, name, plan }) => {
      desktop.user = {
        uid,
        display_name: name,
        email: `${uid}@example.com`,
        plan: plan ?? null,
      };
    },
    signOut: () => {
      desktop.user = null;
    },
    seedSession: ({ id, uid, type, title, startedAt, endedAt = null }) => {
      desktop.sessions.push({
        id: SessionIdSchema.parse(id),
        uid,
        title,
        session_type: type,
        started_at: startedAt,
        ended_at: endedAt,
        updated_at: startedAt,
      });
    },
    addAiMessage: ({ sessionId, role, content }) => {
      const at = tick();
      const c = contentOf(sessionId);
      c.ai_messages = [
        ...(c.ai_messages ?? []),
        {
          id: randomUUID(),
          session_id: SessionIdSchema.parse(sessionId),
          sent_at: at,
          role,
          content,
          tokens: null,
          model: null,
          created_at: at,
        },
      ];
    },
    setLive: (sessionId) => {
      desktop.live =
        sessionId === null ? null : SessionIdSchema.parse(sessionId);
    },
    addTranscript: ({ sessionId, speaker, text, at = tick() }) => {
      const c = contentOf(sessionId);
      c.transcripts = [
        ...(c.transcripts ?? []),
        {
          id: randomUUID(),
          session_id: SessionIdSchema.parse(sessionId),
          start_at: at,
          end_at: at,
          speaker,
          text,
          lang: null,
          created_at: at,
        },
      ];
    },
    saveSummary: ({
      sessionId,
      tldr,
      text,
      bulletJson = "[]",
      actionJson = "[]",
    }) => {
      contentOf(sessionId).summary = {
        session_id: SessionIdSchema.parse(sessionId),
        generated_at: 0,
        model: null,
        text,
        tldr,
        bullet_json: bulletJson,
        action_json: actionJson,
        tokens_used: null,
        updated_at: 0,
      };
    },
    saveInsight: ({ sessionId, analysisRound, payload }) => {
      const c = contentOf(sessionId);
      c.insights = [
        ...(c.insights ?? []),
        {
          id: randomUUID(),
          session_id: SessionIdSchema.parse(sessionId),
          analysis_round: analysisRound,
          payload_json: JSON.stringify(payload),
          created_at: 0,
          payload,
        },
      ];
    },
    close: () => undefined,
  };
};

export const DASHBOARDS = [
  { name: "sqlite", create: sqliteDashboard },
  { name: "memory", create: memoryDashboard },
] as const;

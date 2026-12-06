import type { SessionRow } from "@/main/db/repositories/session";
import type { EventArgs } from "@/shared/ipc";
import type { SessionId } from "@/shared/session-id";
import type { TranscriptRow } from "./stt/stt-repository";
import type { Insight } from "./summary/insights-repository";

export type StrandedSession = {
  session: SessionRow;
  transcripts: TranscriptRow[];
  insights: Insight[];
};

export type ListenAction = "start" | "pause" | "resume" | "finish";

export type ListenSession =
  | { kind: "idle" }
  | { kind: "stranded"; stranded: StrandedSession }
  | { kind: "opening" }
  | {
      kind: "starting";
      sessionId: SessionId;
      resuming: StrandedSession | null;
    }
  | { kind: "listening"; sessionId: SessionId }
  | { kind: "paused"; sessionId: SessionId }
  | { kind: "finishing"; sessionId: SessionId }
  | { kind: "closing"; sessionId: SessionId };

export type ListenEvent =
  | { kind: "act"; action: ListenAction }
  | { kind: "found"; stranded: StrandedSession }
  | { kind: "resumeStranded"; sessionId: string }
  | { kind: "finalizeStranded"; sessionId: string }
  | { kind: "sessionOpened"; sessionId: SessionId }
  | { kind: "openFailed" }
  | { kind: "leaseStarted" }
  | { kind: "leaseRefused" }
  | { kind: "cancelled" }
  | { kind: "quotaExceeded"; resetAt: string }
  | { kind: "streamsClosed" }
  | { kind: "quit" };

type HeaderResult = EventArgs["listen:changeSessionResult"][0];
type WindowState = EventArgs["session-state-changed"][0];

export type ListenEffect =
  | { kind: "openSession" }
  | { kind: "restore"; stranded: StrandedSession }
  | { kind: "askLease" }
  | { kind: "closeLease" }
  | { kind: "capture"; status: "start" | "stop" }
  | { kind: "stopSystemAudio" }
  | { kind: "endSession"; sessionId: SessionId }
  | { kind: "summarize"; sessionId: SessionId }
  | { kind: "finalize"; sessionId: SessionId }
  | { kind: "showWindow"; visible: boolean }
  | { kind: "syncHistory" }
  | { kind: "replayInsights"; insights: Insight[] }
  | { kind: "tellWindow"; state: WindowState }
  | { kind: "tellHeader"; result: HeaderResult }
  | { kind: "tellQuota"; resetAt: string }
  | { kind: "offerStranded"; stranded: StrandedSession }
  | { kind: "resetConversation" };

export type Step = { session: ListenSession; effects: ListenEffect[] };

const idle: ListenSession = { kind: "idle" };

const header = (result: HeaderResult): ListenEffect => ({
  kind: "tellHeader",
  result,
});

const notStarted = header({ success: false, nextStatus: "beforeSession" });

const tellWindow = (state: WindowState): ListenEffect => ({
  kind: "tellWindow",
  state,
});

function stay(session: ListenSession): Step {
  switch (session.kind) {
    case "idle":
    case "stranded":
    case "closing":
      return { session, effects: [notStarted] };
    case "listening":
      return {
        session,
        effects: [header({ success: true, nextStatus: "inSession" })],
      };
    case "paused":
      return {
        session,
        effects: [header({ success: true, nextStatus: "paused" })],
      };
    case "opening":
    case "starting":
    case "finishing":
      return { session, effects: [] };
  }
}

type In<Kind extends ListenSession["kind"]> = Extract<
  ListenSession,
  { kind: Kind }
>;

function actListening({
  session,
  action,
}: {
  session: In<"listening">;
  action: ListenAction;
}): Step {
  switch (action) {
    case "start":
      return {
        session,
        effects: [
          { kind: "showWindow", visible: true },
          { kind: "syncHistory" },
          tellWindow({ isActive: true, mode: "start" }),
          header({ success: true, nextStatus: "inSession" }),
        ],
      };
    case "pause":
      return {
        session: { kind: "paused", sessionId: session.sessionId },
        effects: [
          { kind: "capture", status: "stop" },
          { kind: "stopSystemAudio" },
          tellWindow({ isActive: false, mode: "pause" }),
          header({ success: true, nextStatus: "paused" }),
        ],
      };
    case "resume":
      return stay(session);
    case "finish":
      return finish(session.sessionId);
  }
}

function actPaused({
  session,
  action,
}: {
  session: In<"paused">;
  action: ListenAction;
}): Step {
  switch (action) {
    case "start":
    case "pause":
      return stay(session);
    case "resume":
      return {
        session: { kind: "listening", sessionId: session.sessionId },
        effects: [
          { kind: "capture", status: "start" },
          tellWindow({ isActive: true, mode: "resume" }),
          header({ success: true, nextStatus: "inSession" }),
        ],
      };
    case "finish":
      return finish(session.sessionId);
  }
}

function act({
  session,
  action,
}: {
  session: ListenSession;
  action: ListenAction;
}): Step {
  switch (session.kind) {
    case "idle":
      return action === "start"
        ? { session: { kind: "opening" }, effects: [{ kind: "openSession" }] }
        : stay(session);
    case "stranded":
      return action === "start"
        ? {
            session,
            effects: [
              { kind: "offerStranded", stranded: session.stranded },
              notStarted,
            ],
          }
        : stay(session);
    case "opening":
    case "starting":
    case "finishing":
    case "closing":
      return stay(session);
    case "listening":
      return actListening({ session, action });
    case "paused":
      return actPaused({ session, action });
  }
}

const release: ListenEffect[] = [
  { kind: "capture", status: "stop" },
  { kind: "closeLease" },
];

const finish = (sessionId: SessionId): Step => ({
  session: { kind: "finishing", sessionId },
  effects: release,
});

const startFailed = (session: { resuming: StrandedSession | null }): Step => ({
  session: session.resuming
    ? { kind: "stranded", stranded: session.resuming }
    : idle,
  effects: [notStarted],
});

function afterRelease(
  session: In<"starting" | "listening" | "paused">,
): ListenSession {
  switch (session.kind) {
    case "starting":
      return session.resuming
        ? { kind: "stranded", stranded: session.resuming }
        : idle;
    case "listening":
    case "paused":
      return { kind: "closing", sessionId: session.sessionId };
  }
}

function leaseStarted(session: In<"starting">) {
  const listening: ListenSession = {
    kind: "listening",
    sessionId: session.sessionId,
  };
  if (!session.resuming)
    return {
      session: listening,
      effects: [
        { kind: "capture", status: "start" },
        { kind: "showWindow", visible: true },
        tellWindow({ isActive: true, mode: "start" }),
        header({ success: true, nextStatus: "inSession" }),
      ],
    } satisfies Step;
  return {
    session: listening,
    effects: [
      { kind: "replayInsights", insights: session.resuming.insights },
      { kind: "capture", status: "start" },
      tellWindow({ isActive: true, mode: "resume" }),
      { kind: "showWindow", visible: true },
      header({ success: true, nextStatus: "inSession" }),
    ],
  } satisfies Step;
}

function quotaExceeded({
  session,
  resetAt,
}: {
  session: In<"starting" | "listening" | "paused">;
  resetAt: string;
}): Step {
  return {
    session: afterRelease(session),
    effects: [
      ...release,
      { kind: "tellQuota", resetAt },
      header({
        success: false,
        nextStatus: "beforeSession",
        error: "STT_AUDIO_QUOTA_EXCEEDED",
      }),
      tellWindow({ isActive: false, mode: "quotaExceeded" }),
    ],
  };
}

function quit(session: ListenSession): Step {
  switch (session.kind) {
    case "idle":
    case "stranded":
      return { session, effects: release };
    case "opening":
    case "starting":
      return { session: idle, effects: [...release, notStarted] };
    case "listening":
    case "paused":
      return {
        session: { kind: "closing", sessionId: session.sessionId },
        effects: release,
      };
    case "finishing":
    case "closing":
      return { session, effects: [] };
  }
}

export function step({
  session,
  event,
}: {
  session: ListenSession;
  event: ListenEvent;
}): Step | null {
  switch (event.kind) {
    case "act":
      return act({ session, action: event.action });
    case "found":
      return session.kind === "idle"
        ? {
            session: { kind: "stranded", stranded: event.stranded },
            effects: [{ kind: "offerStranded", stranded: event.stranded }],
          }
        : null;
    case "resumeStranded":
      if (
        session.kind !== "stranded" ||
        session.stranded.session.id !== event.sessionId
      )
        return null;
      return {
        session: {
          kind: "starting",
          sessionId: session.stranded.session.id,
          resuming: session.stranded,
        },
        effects: [
          { kind: "restore", stranded: session.stranded },
          { kind: "askLease" },
        ],
      };
    case "finalizeStranded":
      if (
        session.kind !== "stranded" ||
        session.stranded.session.id !== event.sessionId
      )
        return null;
      return {
        session: idle,
        effects: [{ kind: "finalize", sessionId: session.stranded.session.id }],
      };
    case "sessionOpened":
      return session.kind === "opening"
        ? {
            session: {
              kind: "starting",
              sessionId: event.sessionId,
              resuming: null,
            },
            effects: [{ kind: "askLease" }],
          }
        : null;
    case "openFailed":
      return session.kind === "opening"
        ? { session: idle, effects: [notStarted] }
        : null;
    case "leaseStarted":
      return session.kind === "starting" ? leaseStarted(session) : null;
    case "leaseRefused":
    case "cancelled":
      return session.kind === "starting" ? startFailed(session) : null;
    case "quotaExceeded":
      switch (session.kind) {
        case "starting":
        case "listening":
        case "paused":
          return quotaExceeded({ session, resetAt: event.resetAt });
        case "idle":
        case "stranded":
        case "opening":
        case "finishing":
        case "closing":
          return null;
      }
    case "streamsClosed":
      if (session.kind === "closing") return { session: idle, effects: [] };
      return session.kind === "finishing"
        ? {
            session: idle,
            effects: [
              { kind: "endSession", sessionId: session.sessionId },
              { kind: "summarize", sessionId: session.sessionId },
              { kind: "showWindow", visible: false },
              tellWindow({ isActive: false, mode: "end" }),
              { kind: "resetConversation" },
              header({ success: true, nextStatus: "beforeSession" }),
            ],
          }
        : null;
    case "quit":
      return quit(session);
  }
}

export function sessionIdOf(session: ListenSession): SessionId | null {
  switch (session.kind) {
    case "starting":
    case "listening":
    case "paused":
    case "finishing":
    case "closing":
      return session.sessionId;
    case "idle":
    case "stranded":
    case "opening":
      return null;
  }
}
